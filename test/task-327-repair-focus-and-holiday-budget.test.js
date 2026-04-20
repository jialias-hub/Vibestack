"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
const { buildRepairInstruction } = require("../modules/tr/repair-instruction-builder");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");
const CHARACTER_CHAT_URL = "https://ark.cn-beijing.volces.com/api/v3/chat/completions";
const CHARACTER_MODEL = "doubao-seed-character-251128";

function withEnv(overrides, fn) {
  const previous = {};
  for (const key of Object.keys(overrides)) {
    previous[key] = process.env[key];
    const value = overrides[key];
    if (value === null || value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const key of Object.keys(overrides)) {
        if (previous[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = previous[key];
        }
      }
    });
}

function buildDependencies() {
  const packRegistry = getPackRegistry(projectRoot);
  const packBundle = packRegistry.getActivePack();

  return {
    packRegistry,
    packBundle,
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

function buildStructuredFrontendInput({
  requestId,
  scene,
  grade = "小学二年级",
  prv = "江苏省",
  city = "苏州市",
  appellation = "各位家长",
  tagCount,
  contentLenth,
  targetAudience = "parent"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "tracewatch_console",
    datetime: "2026年04月18日",
    prv,
    city,
    grade,
    scene,
    appellation,
    tagCount,
    contentLenth,
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_2",
      targetAudience,
      campusLocale: "urban"
    }
  };
}

function createFetchStub(capturedRequests) {
  return async (url, options = {}) => {
    const body = JSON.parse(String(options.body || "{}"));
    capturedRequests.push({
      url,
      headers: options.headers || {},
      body
    });

    return {
      ok: true,
      status: 200,
      async json() {
        return {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "{安全提醒}",
                  body: "这是测试修补稿。",
                  sections: []
                })
              }
            }
          ]
        };
      }
    };
  };
}

function createNextId() {
  let index = 0;
  return (prefix) => `${prefix}_${++index}`;
}

function buildRepairPayload({
  packKind,
  theme,
  audienceMode,
  deliveryMode,
  salutation,
  audienceLabel,
  wordLimit,
  requiredPoints,
  issues,
  repairStrategies,
  sceneLabel,
  currentDraft
}) {
  const executionTier = packKind === "holiday_30m" ? "long" : (packKind === "weekly_5m" ? "medium" : "short");
  const repairStage = executionTier === "long"
    ? { stageId: "failed_point_patch", mode: "repair_patch_long", timeoutMs: 7800, maxTokens: 760 }
    : { stageId: "failed_point_patch", mode: "repair_patch", timeoutMs: 4500, maxTokens: 520 };

  const handoff = {
    request_meta: {
      requestId: `req_${packKind}_${theme}_${audienceMode}`,
      sessionId: `sess_${packKind}_${theme}_${audienceMode}`,
      traceId: `trace_${packKind}_${theme}_${audienceMode}`,
      draftId: `draft_${packKind}_${theme}_${audienceMode}`,
      handoffId: `handoff_${packKind}_${theme}_${audienceMode}`
    },
    locked_core: {
      requiredPoints,
      fixedFacts: [],
      prohibitedClaims: [],
      immutableSegments: [],
      renderFrame: {
        sectionKinds: packKind === "holiday_30m"
          ? ["policy_anchor", "theme_explain", "interactive_case", "home_school_coordination", "record_confirmation"]
          : ["body"],
        ruleRuntimeMeta: {
          packRuntime: {
            packKind
          }
        }
      }
    },
    context_brief: {
      packKindDecision: {
        resolvedPackKind: packKind
      },
      audience: {
        audienceMode,
        audienceLabel,
        salutation,
        gradeLabel: "小学二年级",
        gradeWritingCue: audienceMode === "student_oral" ? "短句直说" : "家长群自然说明",
        gradeActionGranularity: "具体动作",
        gradeToneIntensity: "温和但明确"
      },
      topic: {
        primaryTheme: theme
      },
      voice: {
        audienceMode,
        targetWordLimit: wordLimit,
        parentGroupToneGoal: audienceMode === "parent_group" ? "像老师在家长群同步提醒" : null,
        parentGroupToneGuardrail: audienceMode === "parent_group" ? "不要写成通知" : null
      },
      sceneBundle: {
        runtimeThemeId: theme,
        themeId: theme,
        audienceMode,
        deliveryMode,
        packKind,
        sceneFocus: {
          primaryRiskScene: sceneLabel
        }
      }
    },
    expression_preferences: {
      targetWordLimit: wordLimit,
      wordLimit,
      packExpressionContract: {
        packKind,
        targetAudience: audienceLabel,
        voice: {
          styleGoal: audienceMode === "student_oral" ? "像老师口头提醒" : "像老师在家长群解释提醒"
        },
        structure: packKind === "holiday_30m"
          ? ["政策或风险锚点", "主题讲解", "互动提问或案例", "家校协同", "留痕确认"]
          : ["主风险", "动作边界", "收束"],
        bannedPatterns: ["正式通知腔", "多版本串接"],
        runtimeExecutionPlan: null
      },
      runtimeExecutionPlan: {
        executionTier,
        nodeExecutionPlans: {
          repair: {
            executionTier,
            strategy: "focused_patch",
            stages: [repairStage]
          }
        }
      }
    },
    pack_authoring_prompt: {
      packKind,
      selectedTemplate: {
        templateId: `${packKind}_repair_template`,
        promptLines: [
          audienceMode === "student_oral" ? "请修成课堂口头提醒。" : "请修成家长群可直接发送的提醒。"
        ]
      },
      resolvedContextSlots: {
        appellation: salutation,
        audienceLabel,
        scene: sceneLabel,
        currentDate: "2026-04-18",
        regionLabel: "江苏省苏州市"
      },
      outputFormatRules: {
        titleRequired: true,
        bodyRequired: true
      },
      repairStrategies
    },
    submitted_draft: currentDraft,
    dynamic_checked_facts: {}
  };

  const draftCheckRequest = {
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: handoff.request_meta.draftId
    }
  };

  return {
    ...handoff,
    repair_instruction: buildRepairInstruction({
      draftCheckRequest,
      issues,
      handoffRecord: { handoff },
      nextId: createNextId()
    })
  };
}

test("task_327 holiday_30m repair 应使用独立预算，且不影响 weekly_5m", async () => {
  clearPackRegistryCache();
  const dependencies = buildDependencies();

  const holidayResult = await recommendAndPrepare(
    buildStructuredFrontendInput({
      requestId: "task327_holiday_budget",
      scene: "给家长群做一条假前安全专题提醒，重点讲防溺水、天气变化和家校协同。",
      appellation: "各位家长",
      tagCount: 7,
      contentLenth: 1000,
      targetAudience: "parent"
    }),
    dependencies
  );

  const weeklyResult = await recommendAndPrepare(
    buildStructuredFrontendInput({
      requestId: "task327_weekly_budget",
      scene: "给家长群做一条本周安全回看和周末提醒，带一条家校承接。",
      appellation: "各位家长",
      tagCount: 5,
      contentLenth: 500,
      targetAudience: "parent"
    }),
    dependencies
  );

  const holidayRepairPlan = holidayResult.prepare_response.llmHandoff.expression_preferences.runtimeExecutionPlan.nodeExecutionPlans.repair;
  const weeklyRepairPlan = weeklyResult.prepare_response.llmHandoff.expression_preferences.runtimeExecutionPlan.nodeExecutionPlans.repair;

  assert.equal(holidayRepairPlan.executionTier, "long");
  assert.equal(holidayRepairPlan.stages[0].mode, "repair_patch_long");
  assert.equal(holidayRepairPlan.stages[0].timeoutMs, 7800);
  assert.equal(holidayRepairPlan.stages[0].maxTokens, 760);
  assert.equal(weeklyRepairPlan.stages[0].timeoutMs, 4500);
  assert.equal(weeklyRepairPlan.stages[0].maxTokens, 520);
  assert.deepEqual(
    holidayResult.prepare_response.llmHandoff.pack_authoring_prompt.repairStrategies.keepStable,
    ["primary_theme", "delivery_mode", "weather_actions", "locality_guidance", "required_modules"]
  );
});

test("task_327 repair 应显式锁定主题、位形、受众与恢复点，避免主题修偏", async () => {
  await withEnv({
    TR_REPAIR_MODEL_PROVIDER: "openai-compatible",
    TR_REPAIR_MODEL_API_URL: CHARACTER_CHAT_URL,
    TR_REPAIR_MODEL_NAME: CHARACTER_MODEL,
    TR_REPAIR_MODEL_API_KEY: "repair-character-key",
    TR_REPAIR_MODEL_AUTH_MODE: "bearer"
  }, async () => {
    clearPackRegistryCache();
    const packBundle = getPackRegistry(projectRoot).getActivePack();
    const capturedRequests = [];
    const router = createLlmNodeRouter({
      packBundle,
      transportClient: new AssistantLlmClient({}, createFetchStub(capturedRequests))
    });

    const payload = buildRepairPayload({
      packKind: "holiday_30m",
      theme: "anti_drowning",
      audienceMode: "parent_group",
      deliveryMode: "parent_group_sync",
      salutation: "各位家长",
      audienceLabel: "小学二年级家长群",
      wordLimit: 1000,
      sceneLabel: "假前外出与临水风险提醒",
      requiredPoints: [
        { pointId: "anti_drowning.no_private_water", compressedText: "不私自去河边、水库、池塘边玩水。", canonicalText: "不私自去河边、水库、池塘边玩水。" },
        { pointId: "anti_drowning.seek_help_first", compressedText: "遇到有人落水先呼救，先找大人，不盲目下水。", canonicalText: "遇到有人落水先呼救，先找大人，不盲目下水。" },
        { pointId: "extreme_weather_general_safety.check_weather_warning", compressedText: "出门前先看天气和预警，遇到雷雨大风及时调整安排。", canonicalText: "出门前先看天气和预警，遇到雷雨大风及时调整安排。" }
      ],
      issues: [
        {
          issueId: "issue_1",
          issueType: "missing_required_point",
          summary: "缺少防溺水主动作点。",
          linkedPointId: "anti_drowning.no_private_water",
          targetPath: "submitted_draft.body"
        },
        {
          issueId: "issue_2",
          issueType: "weather_action_missing",
          summary: "缺少天气调整动作。",
          linkedPointId: "extreme_weather_general_safety.check_weather_warning",
          targetPath: "submitted_draft.body"
        }
      ],
      repairStrategies: {
        repairPriority: ["先补五段结构", "再补互动与家校", "最后去重复"],
        keepStable: ["primary_theme", "delivery_mode", "weather_actions", "required_modules"],
        fallbackInstructions: ["不要把防溺水修成交通安全。", "天气动作要补回，但不能抢主主题。"]
      },
      currentDraft: {
        title: "{假前安全提醒}",
        body: "各位家长，假前请继续提醒孩子注意安全。"
      }
    });

    const result = await router.runNodeDetailed({
      nodeId: "tr.repair",
      payload
    });

    const repairPromptText = JSON.stringify(capturedRequests[0].body.messages);
    assert.equal(result.routeMeta.promptStats.lockedPackKind, "holiday_30m");
    assert.equal(result.routeMeta.promptStats.lockedDeliveryMode, "parent_group_sync");
    assert.equal(result.routeMeta.promptStats.lockedAudienceMode, "parent_group");
    assert.equal(result.routeMeta.promptStats.lockedTheme, "anti_drowning");
    assert.deepEqual(result.routeMeta.promptStats.repairTargetIssues, ["missing_required_point", "weather_action_missing"]);
    assert.deepEqual(result.routeMeta.promptStats.requiredPointsToRestore, [
      "anti_drowning.no_private_water",
      "extreme_weather_general_safety.check_weather_warning"
    ]);
    assert.equal(result.routeMeta.promptStats.forbiddenThemeSwitch, true);
    assert.equal(result.routeMeta.promptStats.forbiddenAudienceSwitch, true);
    assert.equal(result.routeMeta.stageSummaries[0].lockedTheme, "anti_drowning");
    assert.deepEqual(result.routeMeta.stageSummaries[0].repairTargetIssues, ["missing_required_point", "weather_action_missing"]);
    assert.match(repairPromptText, /当前锁定主主题：anti_drowning/);
    assert.match(repairPromptText, /requiredPointsToRestore/);
    assert.match(repairPromptText, /requiredWeatherActions/);
    assert.match(repairPromptText, /keepStable：primary_theme、delivery_mode、weather_actions、required_modules/);
    assert.doesNotMatch(repairPromptText, /当前锁定主主题：traffic_safety/);
  });
});

test("task_327 repair 应继续隔离 student_oral / parent_group 素材，并守住 dismissal_1m 单场景边界", async () => {
  await withEnv({
    TR_REPAIR_MODEL_PROVIDER: "openai-compatible",
    TR_REPAIR_MODEL_API_URL: CHARACTER_CHAT_URL,
    TR_REPAIR_MODEL_NAME: CHARACTER_MODEL,
    TR_REPAIR_MODEL_API_KEY: "repair-character-key",
    TR_REPAIR_MODEL_AUTH_MODE: "bearer"
  }, async () => {
    clearPackRegistryCache();
    const packBundle = getPackRegistry(projectRoot).getActivePack();
    const capturedRequests = [];
    const router = createLlmNodeRouter({
      packBundle,
      transportClient: new AssistantLlmClient({}, createFetchStub(capturedRequests))
    });

    const studentPayload = buildRepairPayload({
      packKind: "dismissal_1m",
      theme: "traffic_safety",
      audienceMode: "student_oral",
      deliveryMode: "student_oral",
      salutation: "同学们",
      audienceLabel: "小学二年级学生课堂口头提醒",
      wordLimit: 180,
      sceneLabel: "放学路口过街提醒",
      requiredPoints: [
        { pointId: "traffic_safety.road_crossing_boundary", compressedText: "过街先停一停、看清车再走。", canonicalText: "过街先停一停、看清车再走。" },
        { pointId: "traffic_safety.pickup_route_order", compressedText: "校门口和接送点不追跑、不抢行。", canonicalText: "校门口和接送点不追跑、不抢行。" },
        { pointId: "shared.school_family_coordination", compressedText: "回家后也请把今天的安全提醒告诉家长。", canonicalText: "回家后也请把今天的安全提醒告诉家长。" }
      ],
      issues: [
        {
          issueId: "issue_1",
          issueType: "missing_required_point",
          summary: "缺少过街动作边界。",
          linkedPointId: "traffic_safety.road_crossing_boundary",
          targetPath: "submitted_draft.body"
        }
      ],
      repairStrategies: {
        repairPriority: ["先补必含点", "再补动作边界", "最后收紧到可转发短句"],
        keepStable: ["single_theme", "single_primary_scene", "action_point_limit_1_3", "audience_mode"],
        fallbackInstructions: ["不要引入第二主题。"]
      },
      currentDraft: {
        title: "{交通安全提醒}",
        body: "同学们，放学路上注意安全。"
      }
    });

    const parentPayload = buildRepairPayload({
      packKind: "dismissal_1m",
      theme: "traffic_safety",
      audienceMode: "parent_group",
      deliveryMode: "parent_group_sync",
      salutation: "各位家长",
      audienceLabel: "小学二年级家长群",
      wordLimit: 180,
      sceneLabel: "放学接送提醒",
      requiredPoints: [
        { pointId: "traffic_safety.road_crossing_boundary", compressedText: "提醒孩子过街先停一停、看清车再走。", canonicalText: "提醒孩子过街先停一停、看清车再走。" },
        { pointId: "traffic_safety.pickup_route_order", compressedText: "接送时按约定地点等候，校门口不抢不挤。", canonicalText: "接送时按约定地点等候，校门口不抢不挤。" }
      ],
      issues: [
        {
          issueId: "issue_1",
          issueType: "missing_required_point",
          summary: "缺少接送秩序提醒。",
          linkedPointId: "traffic_safety.pickup_route_order",
          targetPath: "submitted_draft.body"
        }
      ],
      repairStrategies: {
        repairPriority: ["先补必含点", "再补动作边界", "最后收紧到可转发短句"],
        keepStable: ["single_theme", "single_primary_scene", "action_point_limit_1_3", "audience_mode"],
        fallbackInstructions: ["不要写成课堂口述稿。"]
      },
      currentDraft: {
        title: "{交通安全提醒}",
        body: "各位家长，放学接送请继续提醒孩子注意交通安全。"
      }
    });

    const studentResult = await router.runNodeDetailed({
      nodeId: "tr.repair",
      payload: studentPayload
    });
    const parentResult = await router.runNodeDetailed({
      nodeId: "tr.repair",
      payload: parentPayload
    });

    const studentPromptText = JSON.stringify(capturedRequests[0].body.messages);
    const parentPromptText = JSON.stringify(capturedRequests[1].body.messages);

    assert.equal(studentResult.routeMeta.promptStats.lockedPackKind, "dismissal_1m");
    assert.equal(studentResult.routeMeta.promptStats.lockedAudienceMode, "student_oral");
    assert.equal(studentResult.routeMeta.promptStats.lockedTheme, "traffic_safety");
    assert.equal(studentResult.routeMeta.promptStats.forbiddenAudienceSwitch, true);
    assert.ok(studentPayload.repair_instruction.requiredPointsToRestore.length <= 3);
    assert.match(studentPromptText, /keepStable：single_theme、single_primary_scene、action_point_limit_1_3、audience_mode/);
    assert.doesNotMatch(studentPromptText, /各位家长|家长群口吻目标：/);

    assert.equal(parentResult.routeMeta.promptStats.lockedAudienceMode, "parent_group");
    assert.equal(parentResult.routeMeta.promptStats.lockedTheme, "traffic_safety");
    assert.doesNotMatch(parentPromptText, /同学们|课堂口头提醒/);
  });
});
