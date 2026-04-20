"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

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

function buildNaturalInput({
  requestId,
  naturalRequest,
  gradeDetail = "grade_1",
  schoolStage = "primary",
  districtCode = "330110",
  currentTimeTag = "school_day",
  requestTime = "2026-04-15T16:10:00+08:00",
  lengthPreference = "short"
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
    verifiedDynamicFactDigest: [],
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

function buildDraftCheckPayload(prepareResponse, submittedDraft, draftId = "draft_task_292_001") {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId,
      handoffId: prepareResponse.llmHandoffId,
      draftProducer: "business_llm"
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

function runDraftCheckForResult(result, dependencies, submittedDraft, draftId) {
  const handoffRecord = dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId);
  return runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, submittedDraft, draftId),
    handoffRecord
  });
}

async function prepareTrafficDismissal(requestId, naturalRequest) {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildNaturalInput({
    requestId,
    naturalRequest,
    lengthPreference: "short"
  }), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "traffic_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");

  return { dependencies, result };
}

test("task292 T291_A 类样本：交通动作语义达成可过", async () => {
  const { dependencies, result } = await prepareTrafficDismissal(
    "task292_t291_a_semantic_pass",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，语气自然一点。"
  );

  const contract = result.prepare_response.llmHandoff.expression_preferences.draftCheckContract;
  assert.equal(contract.packKind, "dismissal_1m");
  assert.equal(contract.scenario, "traffic_safety");

  const checkResult = runDraftCheckForResult(result, dependencies, {
    title: "交通安全提醒",
    body: "放学前请家长提醒孩子：路口先停一停、看清再过街，家长按约定地点接送，校门口慢一点、让一让，到家先报平安。",
    sections: []
  }, "draft_task_292_t291_a");

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.issueType === "missing_required_point"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "traffic_action_missing"));
});

test("task292 T291_B 类样本：多动作边界达成可过", async () => {
  const { dependencies, result } = await prepareTrafficDismissal(
    "task292_t291_b_multi_action_pass",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，顺带提醒校门口和接送秩序。"
  );

  const promptLines = result.prepare_response.llmHandoff.expression_preferences.draftingChecklist.join("\n");
  assert.match(promptLines, /semanticRequired 只要求语义达成/);
  assert.match(promptLines, /actionBoundaryRequired 必须直接写成可执行动作/);

  const checkResult = runDraftCheckForResult(result, dependencies, {
    title: "交通安全提醒",
    body: "请家长一起提醒：路口先停一停、看清再过街，接送按约定路线和地点走，校门口让一让、别着急，到家先报平安。",
    sections: []
  }, "draft_task_292_t291_b");

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.issueType === "missing_required_point"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "traffic_action_missing"));
});

test("task292 真正缺交通动作仍然失败", async () => {
  const { dependencies, result } = await prepareTrafficDismissal(
    "task292_traffic_missing_should_fail",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒。"
  );

  const checkResult = runDraftCheckForResult(result, dependencies, {
    title: "交通安全提醒",
    body: "交通安全提醒：放学路上注意安全，家长多提醒孩子，回家后再问一句。",
    sections: []
  }, "draft_task_292_fail_missing_action");

  assert.equal(checkResult.status, "fail");
  assert.ok(checkResult.issues.some((item) => item.issueType === "missing_required_point"));
  assert.ok(checkResult.issues.some((item) => item.issueType === "traffic_action_missing"));
});

test("task292 title 不再作为 dismissal_1m 的强锁定 immutable", async () => {
  const { dependencies, result } = await prepareTrafficDismissal(
    "task292_strict_immutable_keep",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，语气自然一点。"
  );

  const titleSegment = result.prepare_response.llmHandoff.locked_core.immutableSegments.find((item) => item.kind === "title");
  assert.equal(titleSegment, undefined);

  const checkResult = runDraftCheckForResult(result, dependencies, {
    title: "放学路上安全提醒",
    body: "放学前请家长提醒孩子：路口先停一停、看清再过街，家长按约定地点接送，校门口慢一点、让一让，到家先报平安。",
    sections: []
  }, "draft_task_292_immutable_changed");

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.issueType === "immutable_segment_changed"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "dismissal_strict_immutable_changed"));
});

test("task292 repair 只补失败项，不要求整段重写", async () => {
  const { dependencies, result } = await prepareTrafficDismissal(
    "task292_repair_local_fix_only",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒。"
  );

  const checkResult = runDraftCheckForResult(result, dependencies, {
    title: "交通安全提醒",
    body: "交通安全提醒：放学路上注意安全，家长记得提醒孩子。",
    sections: []
  }, "draft_task_292_repair_partial");

  assert.equal(checkResult.status, "fail");
  assert.ok(checkResult.repairInstruction);
  assert.ok(checkResult.repairInstruction.repairActions.some((action) => /只补过街或接送动作边界/.test(action.instruction)));
  assert.ok(checkResult.repairInstruction.repairActions.every((action) => !/整段重写/.test(action.instruction) || /不要整段重写/.test(action.instruction)));
  assert.ok(checkResult.repairInstruction.repairActions.every((action) => Array.isArray(action.mustKeep) && action.mustKeep.length === 0));
});
