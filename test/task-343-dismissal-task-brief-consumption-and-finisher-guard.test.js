"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { REQUEST_SCHEMA_VERSION_V1 } = require("../modules/tr/contracts");
const {
  prepareSession,
  buildDraftCheckRequestFromHandoff,
  runTrustedRuntimeMainChain
} = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { tryApplyProductionFinisher } = require("../modules/tr/production-finisher");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { clearPackRegistryCache, getPackRegistry } = require("../modules/tr/pack-registry");
const { compileSchoolRequestContext } = require("../packs/school-safety/request-compiler");

const projectRoot = path.resolve(__dirname, "..");

function buildStructuredInput({
  requestId,
  targetAudience = "student",
  appellation = "同学们",
  channelPreference = "student_oral",
  scene = "雷雨天气下的放学前给同学们口头讲一条交通安全提醒，重点是校门口、路口和过马路。"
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
        contentLenth: 200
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
      callerId: "task_343_test",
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
        decisionLayer: "task_343_test"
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
  assert.ok(compiledContext.compiledGenerationTaskPlan, "编译阶段应生成结构化任务书");
  const dependencies = createDependencies();
  const prepared = await prepareSession(buildManagedRequest(compiledContext, requestId), dependencies);
  assert.equal(prepared.response.status, "ready");
  const handoffRecord = dependencies.sessionStore.getHandoff(prepared.response.llmHandoffId);
  return { compiledContext, dependencies, prepared, handoffRecord };
}

function buildSuccessRouteMeta(contentLength = 120) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs: 80,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null
  };
}

function extractTaskBriefFromPrompt(prompt) {
  const text = String(prompt || "");
  const markerIndex = text.indexOf("生成任务书：");
  assert.notEqual(markerIndex, -1, "首稿 prompt 应包含生成任务书段落");
  const jsonStart = text.indexOf("{", markerIndex);
  assert.notEqual(jsonStart, -1, "生成任务书段落应包含 JSON 对象");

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

  assert.fail("生成任务书 JSON 未正确闭合");
}

test("task_343 dismissal_1m 主执行链 first_draft 应真实消费 compiledGenerationTaskPlan", async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task343_student_first_draft_001" }),
    "task343_managed_first_draft_001"
  );

  let firstDraftPrompt = "";
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages }) {
        if (!firstDraftPrompt) {
          firstDraftPrompt = messages[1].content;
        }
        const modelOutput = {
          title: "{交通安全提醒}",
          body: "同学们，放学路上先看路口和斑马线，不抢行不横穿；校门口慢一点，不追跑不挤车边；遇到雨天积水就绕开，平平安安回家。",
          sections: []
        };
        return {
          modelOutput,
          routeMeta: buildSuccessRouteMeta(JSON.stringify(modelOutput).length)
        };
      }
    }
  });

  const chainResult = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...dependencies,
      llmNodeRouter
    },
    requestMeta: {
      deliveryMode: "controlled"
    }
  });

  const promptStats = chainResult.firstDraft.execution.routeMeta.promptStats;
  assert.equal(promptStats.compiledGenerationTaskPlanUsed, true);
  assert.equal(promptStats.selectedActionPointsEnteredTaskBrief, true);
  assert.equal(promptStats.weatherActionPointsEnteredTaskBrief, true);
  assert.equal(promptStats.localityActionPointsEnteredTaskBrief, true);
  assert.equal(promptStats.naturalParagraphPlanUsed, true);
  assert.equal(promptStats.firstDraftTaskBriefParagraphPlanPresent, true);
  assert.ok(promptStats.firstDraftTaskBriefActionPointCount >= 3);
  assert.match(firstDraftPrompt, /compiled_generation_task/);
  assert.match(firstDraftPrompt, /selectedActionPoints/);
  assert.match(firstDraftPrompt, /weatherActionPoints/);
  assert.match(firstDraftPrompt, /localityActionPoints/);
  assert.match(firstDraftPrompt, /naturalParagraphPlan/);
  const taskBrief = extractTaskBriefFromPrompt(firstDraftPrompt);
  assert.equal(taskBrief.allowed_materials?.filteredTemplateSnapshot, undefined);
  assert.deepEqual(taskBrief.allowed_materials?.sources, ["compiled_generation_task"]);
  assert.equal(promptStats.filteredTemplateSnapshotUsed, false);
  assert.equal(promptStats.compiledGenerationTaskPlanBridgeSource, "pack_request_compiler_bridge");
});

test("task_343 production finisher 不得把 student_oral 改成家长群口吻", async () => {
  const { handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task343_student_finisher_001" }),
    "task343_managed_finisher_001"
  );
  const contaminatedDraft = {
    title: "交通安全提醒",
    body: "各位家长，同学们，过马路走斑马线。请家长提醒孩子按约定地点接送。",
    sections: []
  };
  const currentCheck = runDraftCheck({
    request: buildDraftCheckRequestFromHandoff({
      handoffRecord,
      submittedDraft: contaminatedDraft,
      draftId: "task343_student_finisher_draft_001",
      draftProducer: "test"
    }),
    handoffRecord
  });
  assert.notEqual(currentCheck.status, "pass");

  const result = tryApplyProductionFinisher({
    handoffRecord,
    currentDraft: contaminatedDraft,
    currentCheck
  });

  assert.ok(result, "finisher 应对标题或内容薄弱问题做局部整理");
  assert.equal(result.diagnostics.productionFinisherInputAudienceMode, "student_oral");
  assert.equal(result.diagnostics.productionFinisherOutputAudienceMode, "student_oral");
  assert.equal(result.diagnostics.productionFinisherAudienceDriftDetected, true);
  assert.doesNotMatch(result.draft.body, /各位家长|家长群|请家长|家长们|家长看护|家长监护/);
  assert.match(result.draft.body, /同学们/);
});

test("task_343 parent_group finisher 仍保留家长群口吻", async () => {
  const { handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({
      requestId: "task343_parent_finisher_001",
      targetAudience: "parent",
      appellation: "各位家长",
      channelPreference: "parent_group",
      scene: "放学前给家长群发一条交通安全提醒，重点是校门口、路口和接送秩序。"
    }),
    "task343_managed_parent_finisher_001"
  );
  const parentDraft = {
    title: "交通安全提醒",
    body: "各位家长，放学路上请提醒孩子过马路走斑马线。",
    sections: []
  };
  const currentCheck = runDraftCheck({
    request: buildDraftCheckRequestFromHandoff({
      handoffRecord,
      submittedDraft: parentDraft,
      draftId: "task343_parent_finisher_draft_001",
      draftProducer: "test"
    }),
    handoffRecord
  });

  const result = tryApplyProductionFinisher({
    handoffRecord,
    currentDraft: parentDraft,
    currentCheck
  });

  assert.ok(result);
  assert.equal(result.diagnostics.productionFinisherInputAudienceMode, "parent_group");
  assert.match(result.draft.body, /各位家长/);
  assert.doesNotMatch(result.draft.body, /^同学们/);
});
