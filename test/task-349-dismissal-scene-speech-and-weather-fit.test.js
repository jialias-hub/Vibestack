"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { REQUEST_SCHEMA_VERSION_V1 } = require("../modules/tr/contracts");
const {
  prepareSession,
  buildDraftCheckRequestFromHandoff
} = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { clearPackRegistryCache, getPackRegistry } = require("../modules/tr/pack-registry");
const { tryApplyProductionFinisher } = require("../modules/tr/production-finisher");
const { compileSchoolRequestContext } = require("../packs/school-safety/request-compiler");

const projectRoot = path.resolve(__dirname, "..");

function buildStructuredInput({
  requestId,
  targetAudience = "student",
  appellation = "同学们",
  channelPreference = "student_oral",
  scene = "放学前给同学们口头讲一条交通安全提醒，重点是路口、斑马线、接送点和校门口秩序。"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_2",
      targetAudience,
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      regionPrecision: "city"
    },
    timeContext: {
      requestTime: "2026-04-18T16:20:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day"
    },
    operatorPreferences: {
      channelPreference,
      tonePreference: "warm",
      lengthPreference: "medium",
      mustAvoid: [],
      preferredThemes: []
    },
    packInput: {
      school: {
        datetime: "2026年04月18日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene,
        appellation,
        tagCount: 3,
        contentLength: 200
      }
    }
  };
}

function createDependencies(overrides = {}) {
  clearPackRegistryCache();
  const packRegistry = getPackRegistry(projectRoot);
  return {
    packRegistry,
    packBundle: packRegistry.getActivePack(),
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null,
    dynamicFactDetector: createDynamicFactDetector(),
    ...overrides
  };
}

function buildManagedRequest(compiledContext, requestId) {
  return {
    schemaVersion: REQUEST_SCHEMA_VERSION_V1,
    requestId,
    caller: {
      callerId: "task_349_test",
      callerType: "service"
    },
    intent: {
      scenario: compiledContext.sceneBundle?.themeId || "traffic_safety",
      goal: "generate_safety_notice",
      urgency: "high"
    },
    audience: {
      primaryGroup: compiledContext.prepareAdmission?.resolvedAudience || "student",
      schoolStage: compiledContext.audience?.schoolStage || "primary",
      gradeDetail: compiledContext.audience?.gradeDetail || "grade_2",
      gradeConsumptionBand: "primary_low",
      audienceDepth: "narrow",
      ageBand: "child"
    },
    region: {
      ...(compiledContext.prepareAdmission?.resolvedRegion || {}),
      countryCode: compiledContext.prepareAdmission?.resolvedRegion?.countryCode || "CN"
    },
    channel: {
      type: compiledContext.audienceMode === "parent_group" ? "parent_group" : "broadcast",
      lengthBudget: "short",
      tone: "warm"
    },
    timeContext: {
      requestTime: "2026-04-18T16:20:00+08:00",
      timeMode: "current_request",
      timezone: "Asia/Shanghai",
      warningTags: [],
      eventWindow: {
        startAt: null,
        endAt: null
      }
    },
    requestContext: {
      campusLocale: "urban",
      selectedPack: compiledContext.selectedPack || "school-safety",
      packKind: compiledContext.packKind,
      riskPriority: compiledContext.riskPriority,
      dynamicSignals: compiledContext.dynamicSignals,
      timeWindow: compiledContext.timeWindow,
      audienceMode: compiledContext.audienceMode,
      deliveryMode: compiledContext.deliveryMode,
      sceneBundle: compiledContext.sceneBundle,
      themeRecommendationPlan: compiledContext.themeRecommendationPlan,
      generationPlan: compiledContext.generationPlan,
      draftCheckContract: compiledContext.draftCheckContract,
      productionFinisherPolicy: compiledContext.productionFinisherPolicy,
      productionReadinessPolicy: compiledContext.productionReadinessPolicy,
      businessPromptTemplateSelection: compiledContext.businessPromptTemplateSelection,
      prepareAdmission: compiledContext.prepareAdmission,
      primaryRecommendation: {
        scenario: compiledContext.sceneBundle?.themeId || "traffic_safety",
        signalType: "compiled_plan_test",
        urgency: "high",
        decisionLayer: "task_349_test"
      }
    },
    preferences: {
      mustAvoid: [],
      preferredStructure: []
    }
  };
}

async function prepareHandoffFromCompiledInput(input, requestId) {
  const compiledContext = compileSchoolRequestContext(input);
  assert.equal(compiledContext.packKind, "dismissal_1m");
  assert.ok(compiledContext.compiledGenerationTaskPlan);
  const dependencies = createDependencies();
  const prepared = await prepareSession(buildManagedRequest(compiledContext, requestId), dependencies);
  assert.equal(prepared.response.status, "ready");
  const handoffRecord = dependencies.sessionStore.getHandoff(prepared.response.llmHandoffId);
  return { compiledContext, dependencies, handoffRecord };
}

function extractTaskBriefFromPrompt(prompt) {
  const text = String(prompt || "");
  const markerIndex = text.indexOf("生成任务书：");
  assert.notEqual(markerIndex, -1);
  const jsonStart = text.indexOf("{", markerIndex);
  assert.notEqual(jsonStart, -1);

  let depth = 0;
  let inString = false;
  let escaping = false;
  for (let index = jsonStart; index < text.length; index += 1) {
    const char = text[index];
    if (escaping) {
      escaping = false;
      continue;
    }
    if (char === "\\") {
      escaping = true;
      continue;
    }
    if (char === "\"") {
      inString = !inString;
      continue;
    }
    if (inString) {
      continue;
    }
    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return JSON.parse(text.slice(jsonStart, index + 1));
      }
    }
  }

  assert.fail("生成任务书 JSON 未闭合");
}

function buildCheckRequest(handoffRecord, submittedDraft, draftId) {
  return buildDraftCheckRequestFromHandoff({
    handoffRecord,
    submittedDraft,
    draftId,
    draftProducer: "test"
  });
}

test("task_349 dismissal_1m 编译结果带有 sceneActionFlow，天气动作收紧到放学即时路途风险", () => {
  const compiledContext = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task349_weather_compile_001",
    scene: "放学前给同学们口头讲一条极端天气安全提醒，重点是雨天路口、积水、视线不清和听从老师安排。"
  }));

  assert.equal(compiledContext.packKind, "dismissal_1m");
  assert.equal(compiledContext.sceneBundle.themeId, "extreme_weather_general_safety");

  const plan = compiledContext.compiledGenerationTaskPlan;
  assert.equal(plan.sceneActionFlow.flowMode, "dismissal_route_sequence");
  assert.ok(Array.isArray(plan.sceneActionFlow.flowSteps));
  assert.ok(plan.sceneActionFlow.flowSteps.some((item) => item.includes("路口") || item.includes("接送点") || item.includes("慢")));
  assert.equal(plan.teacherSpeechMode.mode, "live_dismissal_reminder");

  const weatherText = JSON.stringify(plan.weatherActionPoints);
  const selectedText = JSON.stringify(plan.selectedActionPoints);
  assert.doesNotMatch(weatherText, /在家|回家后|到家后|用电|防雷|补水休息|假期|周末|专题课/);
  assert.doesNotMatch(selectedText, /在家|回家后|到家后|用电|防雷|补水休息|假期|周末|专题课/);
});

test("task_349 first_draft task brief 明确要求像老师当面提醒，并带 sceneActionFlow", async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task349_prompt_001" }),
    "task349_managed_prompt_001"
  );

  let promptText = "";
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages }) {
        promptText = messages[1].content;
        const modelOutput = {
          title: "{交通安全提醒}",
          body: "同学们，今天放学先把脚步稳住，走到路口停一停、看清楚再从斑马线上过去，到了接送点按约定路线走，路上别追跑打闹。",
          sections: []
        };
        return {
          modelOutput,
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 50,
            contentLength: JSON.stringify(modelOutput).length,
            nonEmptyContent: true,
            providerInvoked: true,
            transportInvoked: true
          }
        };
      }
    }
  });

  const result = await llmNodeRouter.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: handoffRecord.handoff
  });
  const taskBrief = extractTaskBriefFromPrompt(promptText);

  assert.equal(taskBrief.compiled_generation_task.teacherSpeechMode.mode, "live_dismissal_reminder");
  assert.equal(taskBrief.compiled_generation_task.sceneActionFlow.flowMode, "dismissal_route_sequence");
  assert.ok(taskBrief.compiled_generation_task.sceneActionFlow.flowSteps.length > 0);
  assert.match(promptText, /写成老师当面提醒，不要写成规则清单/);
  assert.match(promptText, /按 sceneActionFlow 的动作顺序组织内容/);
  assert.equal(result.routeMeta.promptStats.sceneActionFlowUsed, true);
  assert.equal(result.routeMeta.promptStats.teacherSpeechModeUsed, true);
});

test("task_349 规则清单式正文与缺少场景宣讲感的正文会被标记", async () => {
  const { handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task349_scene_check_001" }),
    "task349_managed_scene_check_001"
  );

  const flatDraft = {
    title: "{交通安全提醒}",
    body: "过马路走斑马线，不抢行不横穿。按约定接送点和路线走。上下学路上不追跑打闹。",
    sections: []
  };
  const check = runDraftCheck({
    request: buildCheckRequest(handoffRecord, flatDraft, "task349_scene_absent_001"),
    handoffRecord
  });

  assert.ok(check.issues.some((item) => item.issueType === "mechanicalCanonicalCopyDetected"));
  assert.ok(check.issues.some((item) => item.issueType === "sceneSpeechAbsentDetected"));
});

test("task_349 production finisher 不会把已有场景化口头提醒整理回规整通知稿", async () => {
  const prepared = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task349_finisher_001" }),
    "task349_managed_finisher_001"
  );
  const naturalDraft = {
    title: "交通安全提醒",
    body: "同学们，今天放学先把脚步稳住。走到路口别急，先停一停、看清楚再从斑马线上过去；到了接送点按约定路线走，经过车边离远一点，路上别追跑打闹。",
    sections: []
  };
  const currentCheck = runDraftCheck({
    request: buildCheckRequest(prepared.handoffRecord, naturalDraft, "task349_finisher_check_001"),
    handoffRecord: prepared.handoffRecord
  });

  const finisherResult = tryApplyProductionFinisher({
    handoffRecord: prepared.handoffRecord,
    currentDraft: naturalDraft,
    currentCheck
  });

  assert.ok(finisherResult, "标题格式问题仍应允许 finisher 介入");
  assert.equal(finisherResult.draft.title, "{交通安全提醒}");
  assert.equal(finisherResult.draft.body, naturalDraft.body);
  assert.equal(finisherResult.diagnostics.finisherOverNormalizedDetected, false);
  assert.doesNotMatch(finisherResult.draft.body, /把这几步记住|回家后也请再问一句、再提醒一句|家校协同/);
});

