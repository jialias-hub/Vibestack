const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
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

function buildInput({
  requestId,
  naturalRequest,
  gradeDetail,
  schoolStage = "primary",
  currentTimeTag,
  requestTime,
  verifiedDynamicFactDigest = [],
  lengthPreference = "short",
  districtCode = "330113"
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
      districtCode,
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
      lengthPreference,
      mustAvoid: [],
      preferredThemes: []
    }
  };
}

function createPromptCaptureRouter(prompts) {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  return createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {};
      }
    }
  });
}

async function captureDraftPrompts(handoff, prompts) {
  const router = createPromptCaptureRouter(prompts);
  await router.runNode({
    nodeId: "tr.first_draft",
    payload: handoff
  });
  await router.runNode({
    nodeId: "tr.repair",
    payload: handoff
  });

  return {
    repairPrompt: prompts.pop(),
    firstDraftPrompt: prompts.pop()
  };
}

test("task_237 同地区同主题下 grade_2 vs grade_7 的正文差异应更明显", async () => {
  const samples = [
    {
      requestId: "task237_grade2_traffic_001",
      naturalRequest: "给二年级家长群发一条今天放学前的交通安全提醒，简明自然地说清过马路和接送秩序。",
      gradeDetail: "grade_2",
      schoolStage: "primary",
      currentTimeTag: "放学前",
      requestTime: "2026-04-13T16:20:00+08:00",
      expectedSnippets: [
        "低年级正文优先短句和直接动作，不要堆抽象原因或制度口吻",
        "协同承接：必须明确家长看护/陪同承接",
        "家长群口吻目标：像老师在群里临时提醒一句"
      ]
    },
    {
      requestId: "task237_grade7_traffic_001",
      naturalRequest: "给七年级家长群发一条今天放学前的交通安全提醒，简明自然地说清过马路和接送秩序。",
      gradeDetail: "grade_7",
      schoolStage: "middle",
      currentTimeTag: "放学前",
      requestTime: "2026-04-13T16:20:00+08:00",
      expectedSnippets: [
        "七年级正文可以多一层原因和自我约束，但仍要保持当前受众模式",
        "协同承接：家长承接保留但更轻，不抢主位",
        "自我约束：建议显式补1句自我约束"
      ]
    }
  ];

  const promptPairs = [];

  for (const sample of samples) {
    const result = await recommendAndPrepare(buildInput(sample), createPrepareDependencies());
    assert.equal(result.recommendation_result.recommendedTheme.scenario, "traffic_safety");
    assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");

    const prompts = [];
    const pair = await captureDraftPrompts(result.prepare_response.llmHandoff, prompts);
    promptPairs.push(pair);

    for (const prompt of [pair.firstDraftPrompt, pair.repairPrompt]) {
      for (const snippet of sample.expectedSnippets) {
        assert.match(prompt, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      }
    }
  }

  assert.notEqual(promptPairs[0].firstDraftPrompt, promptPairs[1].firstDraftPrompt);
});

test("task_237 属地 guidance 应进入正文链路，但不允许编造具体地名", async () => {
  const result = await recommendAndPrepare(buildInput({
    requestId: "task237_locality_weather_001",
    naturalRequest: "给二年级家长群发一条今天放学前的天气安全提醒，先说雷雨和短时强降雨，再提醒接送和路上避开积水。",
    gradeDetail: "grade_2",
    currentTimeTag: "放学前",
    requestTime: "2026-04-13T16:30:00+08:00",
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "tf_task237_weather_strong_001",
        freshnessStatus: "verified_current",
        summaryText: "今天放学前有雷雨和短时强降雨。"
      }
    ]
  }), createPrepareDependencies());

  const handoff = result.prepare_response.llmHandoff;
  const renderText = result.prepare_response.renderPayload.sections.map((item) => item.content).join("\n");
  const prompts = [];
  const pair = await captureDraftPrompts(handoff, prompts);

  assert.match(handoff.context_brief.region.localityGuidanceSummary, /校门口|路口|接送/);
  assert.match(handoff.context_brief.region.localityGuidanceGuardrail, /不编造具体河流、道路、景区或小区名/);
  assert.match(pair.firstDraftPrompt, /属地正文 guidance：/);
  assert.match(pair.firstDraftPrompt, /属地 guidance 边界：/);
  assert.match(pair.repairPrompt, /repair 不得把已经形成的属地 guidance 抹成纯抽象句/);
  assert.match(renderText, /校门口|路口|接送/);
  assert.doesNotMatch(renderText, /滨江路|幸福河|中央公园|某某景区/);
});

test("task_237 天气主题在 1m / 5m / 30m 的正文骨架应明显不同，holiday_30m 不再偏制度稿", async () => {
  const samples = [
    {
      requestId: "task237_weather_dismissal_001",
      naturalRequest: "给二年级家长群发一条今天放学前的天气安全提醒，先说雷雨和短时强降雨，再提醒接送和路上避开积水。",
      gradeDetail: "grade_2",
      currentTimeTag: "放学前",
      requestTime: "2026-04-13T16:30:00+08:00",
      lengthPreference: "short",
      verifiedDynamicFactDigest: [
        {
          factType: "weather_now",
          factId: "tf_task237_weather_strong_002",
          freshnessStatus: "verified_current",
          summaryText: "今天放学前有雷雨和短时强降雨。"
        }
      ],
      expectedPackKind: "dismissal_1m",
      expectedPromptSnippet: "先点眼前天气变化，再给1到2个马上能做的动作",
      expectedRenderSnippet: "回家后也请家长再提醒一句"
    },
    {
      requestId: "task237_weather_weekly_001",
      naturalRequest: "给三年级家长群发一条每周5分钟雷雨大风天气安全提醒，回看这周天气变化，再提醒周末前怎么调整活动和接送。",
      gradeDetail: "grade_3",
      currentTimeTag: "周五",
      requestTime: "2026-04-17T15:50:00+08:00",
      lengthPreference: "medium",
      verifiedDynamicFactDigest: [
        {
          factType: "weather_now",
          factId: "tf_task237_weather_medium_001",
          freshnessStatus: "verified_current",
          summaryText: "这周天气变化明显，周末还有阵雨和大风。"
        }
      ],
      expectedPackKind: "weekly_5m",
      expectedPromptSnippet: "先回看这周天气变化，再提醒接下来几天或周末怎么调整活动、接送和外出",
      expectedRenderSnippet: "这周天气变化大"
    },
    {
      requestId: "task237_weather_holiday_001",
      naturalRequest: "给四年级家长群做一条假前30分钟天气安全提醒，讲清这几天天气变化、为什么要调整安排、家长怎么配合。",
      gradeDetail: "grade_4",
      currentTimeTag: "假前",
      requestTime: "2026-04-30T09:00:00+08:00",
      lengthPreference: "long",
      verifiedDynamicFactDigest: [
        {
          factType: "weather_now",
          factId: "tf_task237_weather_strong_003",
          freshnessStatus: "verified_current",
          summaryText: "假前这几天有雷雨、大风和明显降温。"
        }
      ],
      expectedPackKind: "holiday_30m",
      expectedPromptSnippet: "先讲假前天气背景和为什么要调整安排，再讲孩子怎么做、家长怎么配合、回家后继续怎么提醒",
      expectedRenderSnippet: "先把这几天天气变化和为什么要调整安排讲清"
    }
  ];

  for (const sample of samples) {
    const result = await recommendAndPrepare(buildInput(sample), createPrepareDependencies());
    const prompts = [];
    const pair = await captureDraftPrompts(result.prepare_response.llmHandoff, prompts);
    const renderText = result.prepare_response.renderPayload.sections.map((item) => item.content).join("\n");

    assert.equal(result.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
    assert.equal(result.recommendation_result.packRecommendation.packKind, sample.expectedPackKind);
    assert.match(pair.firstDraftPrompt, new RegExp(sample.expectedPromptSnippet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(renderText, new RegExp(sample.expectedRenderSnippet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

    if (sample.expectedPackKind === "holiday_30m") {
      assert.match(pair.firstDraftPrompt, /不要写成制度通知、落实方案或上级文件转发/);
      assert.match(pair.firstDraftPrompt, /政策和留痕只保留轻量锚点/);
      assert.match(pair.repairPrompt, /不要写成制度通知、上级要求转发或落实方案/);
      assert.match(renderText, /不用转成通知稿，直接把最要紧的几句提醒讲清就行/);
    }
  }
});

test("task_237 repair 后仍应保留学段差异与属地 guidance", async () => {
  const result = await recommendAndPrepare(buildInput({
    requestId: "task237_repair_preserve_001",
    naturalRequest: "给二年级家长群发一条今天放学前的天气安全提醒，先说雷雨和短时强降雨，再提醒接送和路上避开积水。",
    gradeDetail: "grade_2",
    currentTimeTag: "放学前",
    requestTime: "2026-04-13T16:30:00+08:00",
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "tf_task237_weather_strong_004",
        freshnessStatus: "verified_current",
        summaryText: "今天放学前有雷雨和短时强降雨。"
      }
    ]
  }), createPrepareDependencies());

  const prompts = [];
  const pair = await captureDraftPrompts(result.prepare_response.llmHandoff, prompts);

  assert.match(pair.repairPrompt, /低年级正文优先短句和直接动作，不要堆抽象原因或制度口吻/);
  assert.match(pair.repairPrompt, /属地正文 guidance：/);
  assert.match(pair.repairPrompt, /属地 guidance 边界：/);
  assert.match(pair.repairPrompt, /天气正文角色：/);
  assert.match(pair.repairPrompt, /repair 不得把已经形成的属地 guidance 抹成纯抽象句/);
  assert.match(pair.repairPrompt, /repair 不得抹平 grade_2 \/ grade_7 的正文差异/);
});
