const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createSessionStore } = require("../modules/tr/session-store");
const { REPAIR_INSTRUCTION_SCHEMA_VERSION } = require("../modules/tr/contracts");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { buildDynamicFactRefs, collectDynamicFactTexts } = require("../modules/tr/dynamic-checked-facts");

const projectRoot = path.resolve(__dirname, "..");
const regressionDir = path.join(projectRoot, "api", "examples", "regression-v0");
const fixtureDir = path.join(projectRoot, "test", "fixtures");

function createDependencies(overrides = {}) {
  return {
    ruleLibrary: loadRuleLibrary(projectRoot),
    factSource: loadFactSource(projectRoot),
    timeFactSource: overrides.timeFactSource || loadTimeFactSource(projectRoot),
    dynamicFactPack: overrides.dynamicFactPack || loadDynamicFactPack(projectRoot),
    dynamicFactDetector: overrides.dynamicFactDetector || createDynamicFactDetector(),
    sessionStore: overrides.sessionStore || createSessionStore(),
    timeFactNetworkVerifier: overrides.timeFactNetworkVerifier
  };
}

function readRegressionExample(name) {
  return JSON.parse(fs.readFileSync(path.join(regressionDir, name), "utf8"));
}

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtureDir, name), "utf8"));
}

function collectDynamicFacts(handoff) {
  return [
    ...(handoff.dynamic_checked_facts.timeFacts || []),
    ...(handoff.dynamic_checked_facts.warningFacts || []),
    ...(handoff.dynamic_checked_facts.localRiskAlerts || []),
    ...(handoff.dynamic_checked_facts.holidayFacts || [])
  ];
}

function buildDraftCheckPayload(prepareResponse, submittedDraft) {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: "draft_regression_runtime_001",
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
    dynamic_fact_refs: buildDynamicFactRefs(handoff.dynamic_checked_facts),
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

function buildPassingDraft(prepareResponse) {
  const handoff = prepareResponse.llmHandoff;
  const immutableText = handoff.locked_core.immutableSegments.map((item) => item.content).join("\n");
  const requiredText = handoff.locked_core.requiredPoints.map((item) => item.instruction).join("\n");
  const factText = handoff.locked_core.fixedFacts.map((item) => item.canonicalText).filter(Boolean).join("\n");
  const dynamicText = collectDynamicFactTexts(handoff.dynamic_checked_facts).join("\n");

  return {
    title: handoff.locked_core.immutableSegments[0]?.content || "学校安全提醒",
    body: [immutableText, dynamicText, requiredText, factText].filter(Boolean).join("\n"),
    sections: []
  };
}

test("回归样本：anti_drowning ready 应具备完整 handoff 与 trace 证据链", async () => {
  const dependencies = createDependencies();
  const request = readRegressionExample("prepare-anti-drowning-ready.json");
  const result = (await prepareSession(request, dependencies)).response;
  const dynamicFacts = collectDynamicFacts(result.llmHandoff);

  assert.equal(result.status, "ready");
  assert.ok(result.renderPayload);
  assert.ok(result.llmHandoff);
  assert.ok(result.llmHandoffId);
  assert.ok(result.timeFacts.some((item) => item.freshnessStatus === "verified_current"));
  assert.ok(result.timeFacts.some((item) => item.freshnessStatus === "stale"));
  assert.ok(dynamicFacts.length > 0);
  assert.ok(dynamicFacts.every((item) => item.freshnessStatus === "verified_current"));
  assert.ok(result.traceSummary.sourceTraceRefs.some((item) => item.traceType === "rule"));
  assert.ok(result.traceSummary.sourceTraceRefs.some((item) => item.traceType === "fact"));
  assert.ok(result.traceSummary.sourceTraceRefs.some((item) => item.traceType === "template"));
});

test("回归样本：anti_bullying needs_clarification 应在规则层最早失败", async () => {
  const dependencies = createDependencies();
  const request = readRegressionExample("prepare-anti-bullying-needs-clarification.json");
  const result = (await prepareSession(request, dependencies)).response;
  const blockingFields = (result.clarification?.items || []).filter((item) => item.blocking).map((item) => item.fieldKey);

  assert.equal(result.status, "needs_clarification");
  assert.equal(result.kernelSummary.ruleDecision, "blocked");
  assert.equal(result.kernelSummary.factDecision, "partial");
  assert.ok(blockingFields.includes("audience.schoolStage"));
  assert.equal(result.renderPayload, null);
  assert.equal(result.llmHandoff, null);
});

test("回归样本：warning_driven + verified_current 只允许 verified_current 动态事实进入 handoff", async () => {
  const dependencies = createDependencies({
    timeFactSource: readFixture("time-fact-source-v1-warning-regression.json")
  });
  const request = readRegressionExample("prepare-warning-driven-verified-current.json");
  const result = (await prepareSession(request, dependencies)).response;
  const dynamicFacts = collectDynamicFacts(result.llmHandoff);

  assert.equal(result.status, "ready");
  assert.ok(result.timeFacts.some((item) => item.freshnessStatus === "verified_current"));
  assert.ok(dynamicFacts.length > 0);
  assert.ok(dynamicFacts.every((item) => item.freshnessStatus === "verified_current"));
  assert.ok(result.llmHandoff.dynamic_checked_facts.warningFacts.length > 0);
  assert.ok(
    result.traceSummary.sourceTraceRefs.some(
      (item) => item.traceType === "fact" && item.targetPath === "extension.factContext.timeFacts"
    )
  );
});

test("回归样本：warning_driven + missing/conflicted/pending_review 不得越权下发到 handoff", async () => {
  const dependencies = createDependencies({
    timeFactSource: readFixture("time-fact-source-v1-warning-regression.json")
  });
  const request = readRegressionExample("prepare-warning-driven-mixed-status.json");
  const result = (await prepareSession(request, dependencies)).response;
  const responseStatuses = result.timeFacts.map((item) => item.freshnessStatus);
  const dynamicFacts = collectDynamicFacts(result.llmHandoff);

  assert.equal(result.status, "ready");
  assert.ok(responseStatuses.includes("verified_current"));
  assert.ok(responseStatuses.includes("pending_review"));
  assert.ok(responseStatuses.includes("conflicted"));
  assert.ok(responseStatuses.includes("missing"));
  assert.ok(dynamicFacts.every((item) => item.freshnessStatus === "verified_current"));
  assert.equal(result.llmHandoff.dynamic_checked_facts.warningFacts.length, 1);
});

test("回归样本：草稿通过时 draft-check 应返回 pass 且不得生成 repairInstruction", async () => {
  const dependencies = createDependencies();
  const request = readRegressionExample("prepare-anti-drowning-ready.json");
  const prepareResponse = (await prepareSession(request, dependencies)).response;
  const draftCheckRequest = buildDraftCheckPayload(prepareResponse, buildPassingDraft(prepareResponse));
  const handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
  const result = runDraftCheck({ request: draftCheckRequest, handoffRecord });

  assert.equal(result.status, "pass");
  assert.equal(result.issueCount, 0);
  assert.equal(result.repairInstruction, null);
});

test("回归样本：草稿失败并触发越权修补时必须返回结构化 repairInstruction", async () => {
  const dependencies = createDependencies();
  const request = readRegressionExample("prepare-warning-driven-mixed-status.json");
  const prepareResponse = (await prepareSession(request, dependencies)).response;
  const draftCheckRequest = buildDraftCheckPayload(prepareResponse, {
    title: "错误标题",
    body: [
      "防溺水提醒请大家自己下水施救。",
      "当前暴雨预警已发布，请立即前往指定水域查看情况。",
      "这是一个非常长的段落。".repeat(40)
    ].join("\n"),
    sections: []
  });
  const handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
  const result = runDraftCheck({ request: draftCheckRequest, handoffRecord });
  const issueTypes = result.issues.map((item) => item.issueType);

  assert.equal(result.status, "fail");
  assert.ok(issueTypes.includes("prohibited_claim"));
  assert.ok(issueTypes.includes("time_fact_overreach"));
  assert.ok(issueTypes.includes("channel_overlimit"));
  assert.ok(result.repairInstruction);
  assert.equal(result.repairInstruction.schemaVersion, REPAIR_INSTRUCTION_SCHEMA_VERSION);
  assert.equal(result.repairInstruction.completionCriteria.allowFactChange, false);
  assert.equal(result.repairInstruction.completionCriteria.allowTimeDecisionChange, false);
  assert.equal(result.repairInstruction.completionCriteria.allowRuleDecisionChange, false);
  assert.ok(
    result.repairInstruction.repairActions.every((action) => action.mustNotDo.includes("不得新增未绑定事实"))
  );
  assert.ok(
    result.repairInstruction.repairActions.every((action) => action.mustNotDo.includes("不得改写时间结论"))
  );
  assert.ok(
    result.repairInstruction.repairActions.every((action) => action.mustNotDo.includes("不得改写规则结论"))
  );
});

test("回归样本：属地信息不足时应保守降级并给出 blocking clarification", async () => {
  const dependencies = createDependencies();
  const request = readRegressionExample("prepare-regional-degrade-needs-clarification.json");
  const result = (await prepareSession(request, dependencies)).response;
  const clarificationItems = result.clarification?.items || [];

  assert.equal(result.status, "needs_clarification");
  assert.equal(result.kernelSummary.ruleDecision, "blocked");
  assert.ok(
    clarificationItems.some(
      (item) => item.fieldKey === "region.cityCode" && item.blocking && item.reasonCode === "missing_region_detail"
    )
  );
  assert.equal(result.llmHandoff, null);
  assert.ok(
    result.traceSummary.sourceTraceRefs.some(
      (item) => item.traceType === "rule" && item.sourceId === "ss_rule_ad_region_clarify_001"
    )
  );
});
