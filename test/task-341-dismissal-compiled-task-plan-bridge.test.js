"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { REQUEST_SCHEMA_VERSION_V1 } = require("../modules/tr/contracts");
const { prepareSession } = require("../modules/tr/orchestrator");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { clearPackRegistryCache } = require("../modules/tr/pack-registry");
const {
  compileSchoolRequestContext
} = require("../packs/school-safety/request-compiler");

const projectRoot = path.resolve(__dirname, "..");

function buildStructuredInput({
  requestId,
  scene,
  targetAudience = "student",
  appellation = "同学们",
  currentTimeTag = "school_day"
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
      currentTimeTag
    },
    operatorPreferences: {
      channelPreference: targetAudience === "student" ? "student_oral" : "parent_group",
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

function createPrepareDependencies() {
  clearPackRegistryCache();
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

function buildManagedRequestWithoutCompiledTaskPlan(compiledContext, requestId) {
  return {
    schemaVersion: REQUEST_SCHEMA_VERSION_V1,
    requestId,
    caller: {
      callerId: "task_341_test",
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
      countryCode: compiledContext.prepareAdmission?.resolvedRegion?.countryCode || "CN",
      streetCode: null,
      campusCode: null
    },
    channel: {
      type: "broadcast",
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
      seasonalHints: [],
      specialConsiderations: [],
      selectedPack: compiledContext.selectedPack || "school-safety",
      packKind: compiledContext.packKind,
      riskPriority: compiledContext.riskPriority,
      dynamicSignals: compiledContext.dynamicSignals,
      timeWindow: compiledContext.timeWindow,
      audienceMode: compiledContext.audienceMode,
      deliveryMode: compiledContext.deliveryMode,
      sceneBundle: compiledContext.sceneBundle,
      defaultPrimarySceneCandidates: compiledContext.defaultPrimarySceneCandidates || [],
      secondaryWatchlist: [],
      themeRecommendationPlan: compiledContext.themeRecommendationPlan,
      generationPlan: compiledContext.generationPlan,
      draftCheckContract: compiledContext.draftCheckContract,
      productionFinisherPolicy: compiledContext.productionFinisherPolicy,
      productionReadinessPolicy: compiledContext.productionReadinessPolicy,
      primaryRecommendation: {
        scenario: compiledContext.sceneBundle?.themeId || "traffic_safety",
        signalType: "compiled_plan_test",
        urgency: "high",
        decisionLayer: "task_341_test"
      },
      recommendationBoundaryAudit: null,
      localityBaseline: null,
      historyContext: null,
      businessPromptTemplateSelection: compiledContext.businessPromptTemplateSelection,
      userProvidedFacts: ["grade_detail:grade_2"],
      prepareAdmission: compiledContext.prepareAdmission
    },
    preferences: {
      mustAvoid: [],
      preferredStructure: []
    }
  };
}

function buildFirstDraftPayload(prepareResponse) {
  const handoff = prepareResponse.llmHandoff;
  return {
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      handoffId: prepareResponse.llmHandoffId,
      draftProducer: "internal_llm"
    },
    locked_core: handoff.locked_core,
    context_brief: handoff.context_brief,
    pack_authoring_prompt: handoff.pack_authoring_prompt,
    dynamic_checked_facts: handoff.dynamic_checked_facts,
    expression_preferences: handoff.expression_preferences
  };
}

function createSuccessRouteMeta(contentLength = 80) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs: 88,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null
  };
}

function createRouterWithCapture(modelOutput = {
  title: "{交通安全提醒}",
  body: "同学们，放学前先把过路口、慢通行和不追跑这几件事记牢。",
  sections: []
}) {
  const calls = [];
  const router = createLlmNodeRouter({
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        calls.push({ messages, config });
        return {
          modelOutput,
          routeMeta: createSuccessRouteMeta(JSON.stringify(modelOutput).length)
        };
      }
    }
  });
  return { router, calls };
}

function extractTaskBrief(userPrompt) {
  const marker = "生成任务书：\n";
  const index = String(userPrompt || "").lastIndexOf(marker);
  assert.ok(index >= 0, "首稿 prompt 应包含生成任务书");
  return JSON.parse(userPrompt.slice(index + marker.length));
}

test("task_341 prepare/handoff 应桥接 compiledGenerationTaskPlan，并让 first_draft 真正消费结构化任务书", async () => {
  const compiledContext = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task341_student_bridge_001",
    scene: "雷雨天气下的放学前给同学们口头讲一条交通安全提醒，重点是校门口、路口和过马路。"
  }));
  assert.ok(compiledContext?.compiledGenerationTaskPlan, "编译阶段应先生成结构化任务书");

  const managedRequest = buildManagedRequestWithoutCompiledTaskPlan(
    compiledContext,
    "task341_managed_request_001"
  );
  assert.equal(managedRequest.requestContext.compiledGenerationTaskPlan, undefined);

  const dependencies = createPrepareDependencies();
  const prepared = await prepareSession(managedRequest, dependencies);
  assert.equal(prepared.response.status, "ready");

  const handoff = prepared.response.llmHandoff;
  assert.ok(handoff?.context_brief?.compiledGenerationTaskPlan, "handoff 应补回 compiledGenerationTaskPlan");
  assert.equal(handoff.context_brief.compiledGenerationTaskPlan.lockedAudienceMode, "student_oral");
  assert.ok(
    handoff.context_brief.compiledGenerationTaskPlan.selectedActionPoints.every((item) => typeof item.expression === "string" && item.expression.length > 0)
  );
  assert.ok(
    handoff.context_brief.compiledGenerationTaskPlan.localityActionPoints.every((item) => typeof item.expression === "string" && item.expression.length > 0)
  );
  assert.ok(
    handoff.context_brief.compiledGenerationTaskPlan.weatherActionPoints.every((item) => typeof item.expression === "string" && item.expression.length > 0)
  );

  const { router, calls } = createRouterWithCapture();
  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(prepared.response)
  });

  assert.equal(calls.length, 1);
  const taskBrief = extractTaskBrief(calls[0].messages[1].content);
  assert.ok(taskBrief.compiled_generation_task);
  assert.equal(taskBrief.compiled_generation_task.lockedAudienceMode, "student_oral");
  assert.ok(Array.isArray(taskBrief.compiled_generation_task.selectedActionPoints));
  assert.equal(taskBrief.compiled_generation_task.selectedActionPoints.length, 3);
  assert.ok(taskBrief.compiled_generation_task.selectedActionPoints.every((item) => typeof item.expression === "string" && item.expression.length > 0));
  assert.ok(taskBrief.compiled_generation_task.localityActionPoints.length >= 1);
  assert.ok(taskBrief.compiled_generation_task.localityActionPoints.every((item) => typeof item.expression === "string" && item.expression.length > 0));
  assert.ok(taskBrief.compiled_generation_task.weatherActionPoints.length >= 1);
  assert.ok(taskBrief.compiled_generation_task.weatherActionPoints.every((item) => typeof item.expression === "string" && item.expression.length > 0));
  assert.ok(taskBrief.compiled_generation_task.naturalParagraphPlan);
  assert.match(JSON.stringify(taskBrief.compiled_generation_task), /同学们/);
  assert.doesNotMatch(JSON.stringify(taskBrief.compiled_generation_task), /各位家长|家长群/);

  assert.equal(result.routeMeta.promptStats.compiledGenerationTaskPlanUsed, true);
  assert.equal(result.routeMeta.promptStats.selectedActionPointsEnteredTaskBrief, true);
  assert.equal(result.routeMeta.promptStats.weatherActionPointsEnteredTaskBrief, true);
  assert.equal(result.routeMeta.promptStats.localityActionPointsEnteredTaskBrief, true);
  assert.equal(result.routeMeta.promptStats.actionPointExpressionMissingCount, 0);
  assert.equal(result.routeMeta.promptStats.naturalParagraphPlanUsed, true);
});
