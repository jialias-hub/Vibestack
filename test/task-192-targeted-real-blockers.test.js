const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { prepareSession } = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const { createSessionStore } = require("../modules/tr/session-store");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");

const projectRoot = path.resolve(__dirname, "..");

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, relativePath), "utf8"));
}

function buildDependencies() {
  clearPackRegistryCache();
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

function buildDraftCheckPayload(prepareResponse, submittedDraft, draftId = "draft_task_192_001", draftProducer = "business_llm") {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId,
      handoffId: prepareResponse.llmHandoffId,
      draftProducer
    },
    locked_core_snapshot: {
      requiredPointIds: handoff.locked_core.requiredPoints.map((item) => item.pointId),
      fixedFactIds: handoff.locked_core.fixedFacts.map((item) => item.factId),
      prohibitedClaimIds: handoff.locked_core.prohibitedClaims.map((item) => item.claimId),
      immutableSegmentIds: handoff.locked_core.immutableSegments.map((item) => item.segmentId),
      renderFrameId: handoff.locked_core.renderFrame.frameId
    },
    dynamic_fact_refs: {
      timeFacts: [],
      warningFacts: [],
      localRiskAlerts: [],
      holidayFacts: []
    },
    submitted_draft: submittedDraft,
    check_options: {
      checkRequiredPoints: true,
      checkFixedFacts: true,
      checkProhibitedClaims: true,
      checkImmutableSegments: true,
      checkDynamicFacts: true,
      checkWordLimit: true
    }
  };
}

async function prepareFromRecommendationSample(sampleId) {
  const dependencies = buildDependencies();
  const report = readJson("test-results/task-191-school-smart-recommendation-fullchain-rerun.json");
  const sample = report.samples.find((item) => item.sampleId === sampleId);
  const recommendationBundle = await buildRecommendationResult(sample.request, dependencies);
  const candidate = buildManagedRequestCandidate(sample.request, recommendationBundle, dependencies);
  assert.equal(candidate.candidateStatus, "ready_candidate");
  const prepareResult = await prepareSession(candidate.managedRequest, dependencies);

  return {
    dependencies,
    sample,
    prepareResult
  };
}

test("T189_E 在当前主链中应把 dismissal_1m 的交通边界与 prompt 约束前推到主链", async () => {
  const { sample, prepareResult, dependencies } = await prepareFromRecommendationSample("T189_E_dismissal_order_330113");
  assert.equal(prepareResult.response.llmHandoff.request_meta.scenario, "traffic_safety");
  const actionList = prepareResult.response.renderPayload.sections.find((item) => item.kind === "action_list")?.content || "";
  assert.match(actionList, /过马路走斑马线|不抢行不横穿/);
  assert.match(actionList, /按约定接送点和路线走/);

  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {
          title: "交通安全提醒",
          body: "交通安全提醒：过马路走斑马线，不抢行不横穿；按约定接送点和路线走。校门口慢一点，更安全。"
        };
      }
    }
  });

  const firstDraftPayload = buildFirstDraftPayload(prepareResult.response);
  const failedCheck = runDraftCheck({
    request: buildDraftCheckPayload(prepareResult.response, sample.tr.firstDraft.draft, "draft_task_192_e_fail_001"),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId)
  });
  const repairPayload = {
    ...firstDraftPayload,
    request_meta: {
      ...firstDraftPayload.request_meta,
      draftProducer: "internal_llm_repair"
    },
    submitted_draft: sample.tr.firstDraft.draft,
    repair_instruction: failedCheck.repairInstruction
  };

  await router.runNode({ nodeId: "tr.first_draft", payload: firstDraftPayload });
  await router.runNode({ nodeId: "tr.repair", payload: repairPayload });

  assert.equal(prompts.length, 2);
  assert.match(prompts[0], /compiled_generation_task/);
  assert.match(prompts[0], /traffic_safety\.road_crossing_boundary/);
  assert.match(prompts[0], /selectedActionPoints/);
  assert.match(prompts[0], /actionPointSource/);
  assert.match(prompts[0], /naturalParagraphPlan/);
  assert.deepEqual(
    failedCheck.repairInstruction.locked_boundaries.requiredPoints.map((item) => item.pointId),
    [
      "traffic_safety.road_crossing_boundary",
      "traffic_safety.pickup_route_order"
    ]
  );
});

test("T189_E 的当前交通主主题镜像稿在本地主链应可通过 behavior boundary", async () => {
  const { prepareResult, dependencies } = await prepareFromRecommendationSample("T189_E_dismissal_order_330113");
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(prepareResult.response, {
      title: "交通安全提醒",
      body: "请家长提醒孩子放学路上过马路走斑马线、不抢行不横穿，校门口按约定地点接送，不在车边追跑扎堆，回家后也再提醒一句。",
      sections: []
    }, "draft_task_192_e_pass_001"),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId)
  });

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.issueType === "behavior_boundary_missing"));
});

test("T189_H 应把当前主主题与短链路约束写进种子和 prompt", async () => {
  const { sample, prepareResult, dependencies } = await prepareFromRecommendationSample("T189_H_weather_plus_dismissal_330110");
  assert.equal(prepareResult.response.llmHandoff.request_meta.scenario, "traffic_safety");
  const actionList = prepareResult.response.renderPayload.sections.find((item) => item.kind === "action_list")?.content || "";
  assert.match(actionList, /过马路走斑马线|不抢行不横穿/);
  assert.match(actionList, /按约定接送点和路线走/);

  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {
          title: "交通安全提醒",
          body: "交通安全提醒：过马路走斑马线，不抢行不横穿；按约定接送点和路线走。天热也别着急，校门口慢一点更安全。"
        };
      }
    }
  });

  const firstDraftPayload = buildFirstDraftPayload(prepareResult.response);
  const failedCheck = runDraftCheck({
    request: buildDraftCheckPayload(prepareResult.response, sample.tr.firstDraft.draft, "draft_task_192_h_fail_001"),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId)
  });
  const repairPayload = {
    ...firstDraftPayload,
    request_meta: {
      ...firstDraftPayload.request_meta,
      draftProducer: "internal_llm_repair"
    },
    submitted_draft: sample.tr.firstDraft.draft,
    repair_instruction: failedCheck.repairInstruction
  };

  await router.runNode({ nodeId: "tr.first_draft", payload: firstDraftPayload });
  await router.runNode({ nodeId: "tr.repair", payload: repairPayload });

  assert.equal(prompts.length, 2);
  assert.match(prompts[0], /compiled_generation_task/);
  assert.match(prompts[0], /traffic_safety\.road_crossing_boundary/);
  assert.match(prompts[0], /selectedActionPoints/);
  assert.match(prompts[0], /actionPointSource/);
  assert.match(prompts[0], /naturalParagraphPlan/);
  assert.deepEqual(
    failedCheck.repairInstruction.locked_boundaries.requiredPoints.map((item) => item.pointId),
    [
      "traffic_safety.road_crossing_boundary",
      "traffic_safety.pickup_route_order"
    ]
  );
});

test("T189_H 的当前交通主主题镜像稿在本地主链应可通过", async () => {
  const { prepareResult, dependencies } = await prepareFromRecommendationSample("T189_H_weather_plus_dismissal_330110");
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(prepareResult.response, {
      title: "交通安全提醒",
      body: "请家长提醒孩子天气热也别图快，放学路上过马路走斑马线、不抢行不横穿，校门口按约定地点接送，别在车边追跑，回家后也再提醒一句。",
      sections: []
    }, "draft_task_192_h_pass_001"),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId)
  });

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.issueType === "theme_ladder_missing"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "missing_required_point"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "traffic_action_missing"));
});
