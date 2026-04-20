const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { prepareSession } = require("../modules/tr/orchestrator");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");

const projectRoot = path.resolve(__dirname, "..");

function readExample(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", relativePath), "utf8"));
}

function readFixture(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "test", "fixtures", relativePath), "utf8"));
}

function createPrepareDependencies() {
  return {
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null,
    dynamicFactDetector: createDynamicFactDetector()
  };
}

function buildFirstDraftPayload(prepareResponse, draftProducer = "internal_llm") {
  const handoff = prepareResponse.llmHandoff;
  return {
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      handoffId: prepareResponse.llmHandoffId,
      draftProducer
    },
    locked_core: handoff.locked_core,
    dynamic_checked_facts: handoff.dynamic_checked_facts,
    expression_preferences: handoff.expression_preferences,
    render_payload: prepareResponse.renderPayload || null
  };
}

function buildContextBriefInput({
  requestId,
  naturalRequest,
  gradeDetail,
  schoolStage = "primary",
  currentTimeTag,
  verifiedDynamicFactDigest,
  operatorLengthPreference,
  requestTime
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    naturalRequest,
    schoolContext: {
      role: "teacher",
      schoolStage,
      gradeDetail,
      targetAudience: "parent",
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330113",
      regionPrecision: "district"
    },
    verifiedDynamicFactDigest,
    timeContext: {
      requestTime,
      timezone: "Asia/Shanghai",
      currentTimeTag,
      eventWindow: {
        startAt: `${requestTime.slice(0, 10)}T00:00:00+08:00`,
        endAt: `${requestTime.slice(0, 10)}T23:59:59+08:00`
      }
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: operatorLengthPreference,
      mustAvoid: [],
      preferredThemes: []
    }
  };
}

test("multi-node LLM routing 应按 experiment > pack > node > global 的优先级解析配置", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const router = createLlmNodeRouter({
    packBundle,
    globalDefault: {
      provider: "global-provider",
      model: "global-model"
    }
  });

  const defaultConfig = router.resolveNodeConfig("pde.intent_normalizer");
  const experimentConfig = router.resolveNodeConfig("pde.intent_normalizer", {
    experimentOverride: {
      model: "exp-model",
      temperature: 0.33
    }
  });

  assert.equal(defaultConfig.provider, "global-provider");
  assert.equal(defaultConfig.model, "global-model");
  assert.equal(defaultConfig.promptFragmentRef, "prompt.pde.intent_normalizer.school_safety");
  assert.equal(defaultConfig.maxTokens, 1200);
  assert.equal(defaultConfig.fallback, "return_null");

  assert.equal(experimentConfig.model, "exp-model");
  assert.equal(experimentConfig.temperature, 0.33);
  assert.equal(experimentConfig.promptFragmentRef, "prompt.pde.intent_normalizer.school_safety");
});

test("multi-node LLM routing 应支持 PDE 当前三节点与 TR/TraceWatch 预留节点的统一解析", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const transportClient = {
    async invokeJson({ messages, config }) {
      return {
        echoedModel: config.model,
        echoedFallback: config.fallback,
        userPrompt: messages[1].content
      };
    }
  };
  const router = createLlmNodeRouter({
    packBundle,
    transportClient
  });

  const expressionNodeConfig = router.resolveNodeConfig("pde.expression_planner");
  const tracewatchNodeConfig = router.resolveNodeConfig("tracewatch.eval");
  const skillBindings = router.resolveSkillBindings("pde.theme_arbiter");
  const result = await router.runNode({
    nodeId: "pde.theme_arbiter",
    payload: {
      allowedEnums: {
        themes: ["anti_bullying"]
      }
    },
    profile: packBundle.packPolicyProfile
  });

  assert.equal(expressionNodeConfig.promptFragmentRef, "prompt.pde.expression_planner.school_safety");
  assert.equal(tracewatchNodeConfig.promptFragmentRef, "prompt.tracewatch.eval.school_safety");
  assert.equal(tracewatchNodeConfig.fallback, "return_null");
  assert.equal(skillBindings.length, 0);
  assert.equal(result.echoedModel, "doubao-seed-2-0-pro-260215");
  assert.equal(result.echoedFallback, "return_null");
  assert.match(result.userPrompt, /School Safety/);
});

test("1530 expression contract 应进入 1m / 5m / 30m 的 handoff 与首稿 prompt 约束", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const capturedPrompts = [];
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        capturedPrompts.push(messages[1].content);
        return {};
      }
    }
  });

  const samples = [
    {
      example: "regression-1530/prepare-1530-dismissal-1m.json",
      packKind: "dismissal_1m",
      expectedVoice: "像老师在家长群发的正式提醒，清楚自然、可直接发布，不像正式通知",
      expectedPhrase: "现将有关事项通知如下",
      expectedStructure: "称呼问候 -> 场景背景 -> 3个动作点 -> 1句家长配合 -> 1句安全收束",
      expectedMaturity: "L4"
    },
    {
      example: "regression-1530/prepare-1530-weekly-5m.json",
      packKind: "weekly_5m",
      expectedVoice: "像老师在家长群做每周小结和下周提醒，不像工作通知",
      expectedPhrase: "根据学校工作安排",
      expectedStructure: "回看本周重点 -> 提醒接下来几天或下周",
      expectedMaturity: "L4"
    },
    {
      example: "regression-1530/prepare-1530-holiday-30m.json",
      packKind: "holiday_30m",
      expectedVoice: "像老师给家长群的长文说明，讲清为什么、怎么做、遇到问题先做什么，语气稳而不官样",
      expectedPhrase: "为落实上级有关要求",
      expectedStructure: "政策或风险锚点 -> 主题讲解 -> 互动提问或案例",
      expectedMaturity: "L4"
    }
  ];

  for (const sample of samples) {
    const result = await prepareSession(readExample(sample.example), createPrepareDependencies());
    const handoff = result.response.llmHandoff;

    assert.equal(handoff.expression_preferences.packExpressionContract.packKind, sample.packKind);
    assert.equal(handoff.request_meta.generationSignals.scenarioMaturity, sample.expectedMaturity);
    assert.equal(handoff.expression_preferences.packExpressionContract.voice.styleGoal, sample.expectedVoice);
    assert.ok(handoff.expression_preferences.packExpressionContract.bannedPatterns.includes(sample.expectedPhrase));
    assert.match(
      handoff.expression_preferences.packExpressionContract.structure.join(" -> "),
      new RegExp(sample.expectedStructure.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    );
    assert.match(
      handoff.expression_preferences.draftingChecklist.join("\n"),
      /像老师在家长群发的正式提醒，清楚自然、可直接发布|像老师在家长群做每周小结和下周提醒|讲清为什么、怎么做、遇到问题先做什么/
    );

    await router.runNode({
      nodeId: "tr.first_draft",
      payload: handoff
    });
    await router.runNode({
      nodeId: "tr.repair",
      payload: handoff
    });

    const repairPrompt = capturedPrompts.pop();
    const firstDraftPrompt = capturedPrompts.pop();

    for (const prompt of [firstDraftPrompt, repairPrompt]) {
      assert.match(prompt, new RegExp(sample.expectedVoice.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(prompt, new RegExp(sample.expectedPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(prompt, new RegExp(sample.expectedStructure.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
  }
});

test("TR 情境编排层应把年级、日期、天气、默认位形与主次推荐写进 context_brief", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {};
      }
    }
  });

  const samples = [
    {
      requestId: "task208_context_brief_dismissal_001",
      naturalRequest: "给二年级家长群发一条今天放学前的交通安全提醒，简明自然地说清过马路和接送秩序，今天有阵雨也提醒一下。",
      gradeDetail: "grade_2",
      currentTimeTag: "放学前",
      requestTime: "2026-04-11T16:20:00+08:00",
      operatorLengthPreference: "short",
      verifiedDynamicFactDigest: [
        {
          factType: "weather_now",
          factId: "tf_weather_now_context_001",
          freshnessStatus: "verified_current",
          summaryText: "今天有阵雨。"
        }
      ],
      expectedPackKind: "dismissal_1m",
      expectedTimeWindow: "放学前",
      expectedAudience: "二年级家长群"
    },
    {
      requestId: "task208_context_brief_weekly_001",
      naturalRequest: "给三年级家长群发一条每周5分钟课间体育和集体活动安全提醒，回看本周不推挤、器材按要求使用，再提醒接下来几天体育课要听指令，天热雨天要调整活动。",
      gradeDetail: "grade_3",
      currentTimeTag: "周五",
      requestTime: "2026-04-11T15:50:00+08:00",
      operatorLengthPreference: "medium",
      verifiedDynamicFactDigest: [
        {
          factType: "weather_now",
          factId: "tf_weather_now_context_002",
          freshnessStatus: "verified_current",
          summaryText: "周末有阵雨。"
        }
      ],
      expectedPackKind: "weekly_5m",
      expectedTimeWindow: "每周重点 / 周末前",
      expectedAudience: "三年级家长群"
    }
  ];

  for (const sample of samples) {
    const result = await recommendAndPrepare(
      buildContextBriefInput(sample),
      createPrepareDependencies()
    );
    const handoff = result.prepare_response.llmHandoff;

    assert.ok(handoff.context_brief);
    assert.equal(handoff.context_brief.audience.gradeLabel, sample.gradeDetail === "grade_2" ? "二年级" : "三年级");
    assert.equal(handoff.context_brief.audience.audienceLabel, sample.expectedAudience);
    assert.equal(handoff.context_brief.timeWindow.timeWindowLabel, sample.expectedTimeWindow);
    assert.equal(handoff.context_brief.packKindDecision.resolvedPackKind, sample.expectedPackKind);
    assert.equal(handoff.context_brief.packKindDecision.defaultPackKindByTimeSlot, sample.expectedPackKind);
    assert.equal(handoff.context_brief.topic.primaryTheme, result.recommendation_result.recommendedTheme.scenario);
    assert.ok(Array.isArray(handoff.context_brief.dynamicFacts.warningTags));
    assert.ok(handoff.context_brief.output.titleRequired);
    assert.ok(handoff.context_brief.output.bodyRequired);
    assert.ok(handoff.context_brief.output.noExtraNotes);

    await router.runNode({
      nodeId: "tr.first_draft",
      payload: handoff
    });
    await router.runNode({
      nodeId: "tr.repair",
      payload: handoff
    });

    const repairPrompt = prompts.pop();
    const firstDraftPrompt = prompts.pop();

    for (const prompt of [firstDraftPrompt, repairPrompt]) {
      assert.match(prompt, /context_brief/);
      assert.match(prompt, new RegExp(sample.expectedAudience.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(prompt, new RegExp(sample.expectedTimeWindow.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(prompt, /主主题已由 context_brief 锁定/);
      assert.match(prompt, /长度预算优先服从 context_brief 的目标字数/);
    }
  }
});

test("School Pack 业务 prompt 资产应进入 1m / 5m / 30m 的 handoff 与首稿 / 修补 prompt", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {};
      }
    }
  });

  const samples = [
    {
      requestId: "task209_prompt_asset_dismissal_001",
      naturalRequest: "给二年级家长群发一条今天放学前的交通安全提醒，简明自然地说清过马路和接送秩序。",
      gradeDetail: "grade_2",
      currentTimeTag: "放学前",
      requestTime: "2026-04-11T16:20:00+08:00",
      expectedPackKind: "dismissal_1m",
      expectedPromptLine: "称呼：各位家长；对象：二年级家长群。",
      expectedFormatSnippets: [
        "长度预算：正文目标约180字；默认基线180字；默认位形：dismissal_1m。",
        "输出格式：字段仅限title/body/sections",
        "禁区：正式通知腔、栏目名、公文式套话",
        "最多1个sections"
      ]
    },
    {
      requestId: "task209_prompt_asset_weekly_001",
      naturalRequest: "给三年级家长群发一条每周5分钟居家安全提醒，回看本周高处、危险物品和不开门边界，再提醒接下来几天继续留意。",
      gradeDetail: "grade_3",
      currentTimeTag: "周五",
      requestTime: "2026-04-11T15:50:00+08:00",
      expectedPackKind: "weekly_5m",
      expectedPromptLine: "对象：三年级家长群。",
      expectedFormatSnippets: [
        "输出格式：字段仅限title/body/sections",
        "结构：回看本周重点 -> 接下来几天或周末提醒 -> 家长承接",
        "必显信号：回看本周重点、接下来几天或周末提醒、家长承接",
        "禁区：本周复盘、下周前瞻、家校协同、正式通知腔",
        "最多3个sections",
        "当前sectionKinds：",
        "默认位形：weekly_5m"
      ]
    },
    {
      requestId: "task209_prompt_asset_holiday_001",
      naturalRequest: "给四年级家长群做一条假前专题安全提醒，讲清假期出行、天气、景区和家校联动，语气稳一点。",
      gradeDetail: "grade_4",
      currentTimeTag: "假前",
      requestTime: "2026-04-18T09:00:00+08:00",
      expectedPackKind: "holiday_30m",
      expectedPromptLine: "时间情境：假前 / 节假日前；日期：2026-04-18；地区：省330000 / 市330100 / 区330113 / 校园环境urban。",
      expectedFormatSnippets: [
        "输出格式：字段仅限title/body/sections",
        "结构：政策或风险锚点 -> 主题讲解 -> 互动提问或案例 -> 家校协同 -> 留痕确认",
        "必显信号：政策或风险锚点、互动提问或案例、家校协同、留痕确认",
        "禁区：正式通知腔、栏目名、公文式套话",
        "最多5个sections",
        "当前sectionKinds：",
        "默认位形：holiday_30m"
      ]
    }
  ];

  for (const sample of samples) {
    const result = await recommendAndPrepare(
      buildContextBriefInput(sample),
      createPrepareDependencies()
    );
    const handoff = result.prepare_response.llmHandoff;

    assert.ok(handoff.pack_authoring_prompt);
    assert.equal(handoff.pack_authoring_prompt.packKind, sample.expectedPackKind);
    assert.ok(Array.isArray(handoff.pack_authoring_prompt.contextSlotSchema));
    assert.ok(handoff.pack_authoring_prompt.resolvedContextSlots);
    assert.ok(handoff.pack_authoring_prompt.selectedTemplate);
    assert.ok(handoff.pack_authoring_prompt.outputFormatRules);
    assert.ok(handoff.pack_authoring_prompt.repairStrategies);
    assert.match(handoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n"), new RegExp(sample.expectedPromptLine.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(handoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n"), /写作口吻|长度预算|输出格式/);
    assert.match(handoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n"), /禁止：/);
    assert.match(JSON.stringify(handoff.pack_authoring_prompt.outputFormatRules), /allowedFields/);
    assert.match(JSON.stringify(handoff.pack_authoring_prompt.repairStrategies), /repairPriority/);

    await router.runNode({
      nodeId: "tr.first_draft",
      payload: handoff
    });
    await router.runNode({
      nodeId: "tr.repair",
      payload: handoff
    });

    const repairPrompt = prompts.pop();
    const firstDraftPrompt = prompts.pop();
    const outlinePrompt = sample.expectedPackKind === "dismissal_1m" ? null : prompts.pop();
    const promptsToCheck = [firstDraftPrompt, repairPrompt, outlinePrompt].filter(Boolean);
    const firstDraftPromptsToCheck = [firstDraftPrompt, outlinePrompt].filter(Boolean);

    for (const prompt of promptsToCheck) {
      assert.match(prompt, /Prompt Contract|prompt_contract|promptContractVersion/);
      assert.match(prompt, /locked_contract/);
      assert.match(prompt, /allowed_materials/);
      assert.match(prompt, /output_contract/);
      if (sample.expectedPackKind === "dismissal_1m" && /node=tr\.first_draft/.test(prompt)) {
        assert.match(prompt, /compiled_generation_task/);
        assert.match(prompt, /selectedActionPoints/);
        assert.match(prompt, /naturalParagraphPlan/);
        assert.match(prompt, /actionPointSource/);
      } else {
        assert.match(prompt, /filteredTemplateSnapshot/);
        assert.match(prompt, /selectedTemplate/);
        assert.match(prompt, /outputFormatRules/);
        assert.match(prompt, /resolvedContextSlots/);
        assert.match(prompt, new RegExp(sample.expectedPromptLine.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      }
      assert.doesNotMatch(prompt, /必须先阅读 pack_authoring_prompt/);
      assert.doesNotMatch(prompt, /pack_authoring_prompt\.selectedTemplate\.promptLines/);
    }
    for (const prompt of firstDraftPromptsToCheck) {
      if (sample.expectedPackKind === "dismissal_1m" && /node=tr\.first_draft/.test(prompt)) {
        assert.match(prompt, /compiled_generation_task/);
        assert.match(prompt, /selectedActionPoints/);
        assert.match(prompt, /localityActionPoints/);
        assert.match(prompt, /outputContract/);
      } else {
        for (const snippet of sample.expectedFormatSnippets) {
          assert.match(prompt, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
        }
      }
    }
    assert.match(repairPrompt, /repair_scope/);
    assert.match(repairPrompt, /reference_only/);
  }
});

test("学段差异正文显化应在同主题同位形下拉开 grade_2 与 grade_7 的写作约束", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {};
      }
    }
  });

  const samples = [
    {
      requestId: "task217_grade2_traffic_001",
      naturalRequest: "给二年级家长群发一条放学前的交通安全提醒，简明自然地说清过马路和接送秩序。",
      gradeDetail: "grade_2",
      schoolStage: "primary",
      currentTimeTag: "放学前",
      requestTime: "2026-04-11T16:20:00+08:00",
      expectedAudience: "二年级家长群",
      expectedCue: "更偏短句和具体动作",
      expectedGranularity: "一个风险 + 一个动作 + 一句家长提醒",
      expectedTone: "短、直、轻提醒"
    },
    {
      requestId: "task217_grade7_traffic_001",
      naturalRequest: "给七年级家长群发一条放学前的交通安全提醒，简明自然地说清过马路和接送秩序。",
      gradeDetail: "grade_7",
      schoolStage: "middle",
      currentTimeTag: "放学前",
      requestTime: "2026-04-11T16:20:00+08:00",
      expectedAudience: "七年级家长群",
      expectedCue: "更适合初中段家长提醒",
      expectedGranularity: "一个风险 + 两个边界动作 + 一句自我约束提醒",
      expectedTone: "稳、完整、少口号"
    }
  ];

  const samplePrompts = [];

  for (const sample of samples) {
    const result = await recommendAndPrepare(
      buildContextBriefInput(sample),
      createPrepareDependencies()
    );
    const handoff = result.prepare_response.llmHandoff;

    assert.ok(handoff.context_brief);
    assert.equal(handoff.context_brief.audience.gradeLabel, sample.gradeDetail === "grade_2" ? "二年级" : "七年级");
    assert.equal(handoff.context_brief.audience.gradeWritingCue.includes(sample.expectedCue), true);
    assert.equal(handoff.context_brief.audience.gradeActionGranularity, sample.expectedGranularity);
    assert.equal(handoff.context_brief.audience.gradeToneIntensity, sample.expectedTone);

    await router.runNode({
      nodeId: "tr.first_draft",
      payload: handoff
    });
    await router.runNode({
      nodeId: "tr.repair",
      payload: handoff
    });

    const repairPrompt = prompts.pop();
    const firstDraftPrompt = prompts.pop();
    samplePrompts.push(firstDraftPrompt);

    for (const prompt of [firstDraftPrompt, repairPrompt]) {
      assert.match(prompt, /学段正文显化/);
      assert.match(prompt, new RegExp(sample.expectedCue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(prompt, new RegExp(sample.expectedGranularity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(prompt, new RegExp(sample.expectedTone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(prompt, new RegExp(sample.expectedAudience.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
  }

  assert.notEqual(samplePrompts[0], samplePrompts[1]);
});

test("学段差异正文显化不应破坏弱泛请求、已核验天气与明确主题保护样本", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const weatherResult = await recommendAndPrepare(
    buildContextBriefInput({
      requestId: "task217_weather_001",
      naturalRequest: "今天有高温和雷雨，给一条放学前安全提醒。",
      gradeDetail: "grade_2",
      schoolStage: "primary",
      currentTimeTag: "放学前",
      requestTime: "2026-04-11T16:20:00+08:00",
      verifiedDynamicFactDigest: [
        {
          factType: "weather_now",
          factId: "tf_weather_now_task217_001",
          freshnessStatus: "verified_current",
          summaryText: "今天有高温和雷雨。"
        }
      ]
    }),
    createPrepareDependencies()
  );

  const weakResult = await recommendAndPrepare(
    buildContextBriefInput({
      requestId: "task217_weak_001",
      naturalRequest: "来一条安全提醒。",
      gradeDetail: "grade_2",
      schoolStage: "primary",
      currentTimeTag: "当前",
      requestTime: "2026-04-11T16:20:00+08:00"
    }),
    createPrepareDependencies()
  );

  const fireResult = await recommendAndPrepare(
    buildContextBriefInput({
      requestId: "task217_fire_001",
      naturalRequest: "家里火源、插线板、充电设备要注意什么？",
      gradeDetail: "grade_2",
      schoolStage: "primary",
      currentTimeTag: "当前",
      requestTime: "2026-04-11T16:20:00+08:00"
    }),
    createPrepareDependencies()
  );

  assert.equal(weatherResult.recommendation_result.decisionStatus, "recommended");
  assert.ok(weatherResult.recommendation_result.packRecommendation.packKind);
  assert.equal(weakResult.recommendation_result.decisionStatus, "needs_clarification");
  assert.equal(fireResult.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.ok(packBundle);
});

test("weekly_5m recommend 首稿与修补提示应前置长度预算并禁止 body + sections 双写全文", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const naturalSamples = readFixture("task-046-1530-natural-samples.json");
  const sample = naturalSamples.find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {
          title: "防欺凌安全提醒",
          body: "这周重点是：欺凌零容忍。接下来几天要继续提醒遇事立刻告诉老师或家长。",
          sections: []
        };
      }
    }
  });

  const result = await recommendAndPrepare(sample.recommendInput, createPrepareDependencies());
  const payload = buildFirstDraftPayload(result.prepare_response);
  const repairPayload = {
    ...payload,
    request_meta: {
      ...payload.request_meta,
      draftProducer: "internal_llm_repair"
    },
    submitted_draft: {
      title: "防欺凌安全提醒",
      body: "这周重点是：欺凌零容忍。接下来几天要继续提醒遇事立刻告诉老师或家长。",
      sections: [
        "这周重点是：欺凌零容忍。",
        "接下来几天要继续提醒遇事立刻告诉老师或家长。"
      ]
    },
    repair_instruction: {
      summary: "只收长度，不重复全文。",
      preferredOperations: ["shorten_channel_length"],
      failedChecks: [
        {
          issueType: "channel_overlimit",
          summary: "当前草稿超出 220 字预算。"
        }
      ]
    }
  };

  await router.runNode({
    nodeId: "tr.first_draft",
    payload
  });
  await router.runNode({
    nodeId: "tr.repair",
    payload: repairPayload
  });

  assert.equal(result.prepare_response.llmHandoff.expression_preferences.targetWordLimit, 190);
  assert.equal(prompts.length, 3);

  for (const prompt of [prompts[1], prompts[2]]) {
    assert.match(prompt, /不得把完整周稿同时写进 body 和 sections|不要把完整正文同时写进 body 和 sections/);
    assert.match(prompt, /长度预算优先/);
    assert.match(prompt, /sections 只保留空数组或极短索引/);
    assert.match(prompt, /如果正文偏短|如果正文明显低于/);
    assert.ok(!prompt.includes("\"traceRefs\""));
    assert.ok(prompt.length < 12000);
  }
});

test("holiday_30m 首稿提示应强化非空 JSON 返回并减轻 prompt 负载", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const naturalSamples = readFixture("task-046-1530-natural-samples.json");
  const sample = naturalSamples.find((item) => item.sampleId === "P3_holiday_30m_drowning");
  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {
          title: "假期防溺水提醒",
          body: "先讲风险，再讲做法，再讲家校配合。",
          sections: []
        };
      }
    }
  });

  const prepareResult = await prepareSession(sample.directRequest, createPrepareDependencies());
  await router.runNode({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(prepareResult.response)
  });

  assert.equal(prompts.length, 2);
  assert.match(prompts[0], /当前是首稿第一阶段，只先搭结构和段落骨架/);
  assert.match(prompts[1], /当前是首稿第二阶段，必须沿用 draft_scaffold 的结构/);
  assert.match(prompts[1], /必须返回非空 JSON/);
  assert.match(prompts[1], /title、body、sections 至少一项非空/);
  assert.match(prompts[1], /首稿先求非空、结构成立、主点齐/);
  assert.match(prompts[1], /不要求一次写满全部讲解细节/);
  assert.match(prompts[1], /interaction_block 至少要落一条情景提问/);
  assert.match(prompts[1], /先呼救找大人\/老师\/家长，不盲目施救/);
  assert.match(prompts[1], /body 只保留总引导或短串联/);
  assert.ok(!prompts[1].includes("\"traceRefs\""));
  assert.ok(prompts[0].length < prompts[1].length);
  assert.ok(prompts[1].length < 10000);
});
