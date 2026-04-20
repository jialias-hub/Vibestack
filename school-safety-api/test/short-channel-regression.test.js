const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { buildDynamicFactRefs } = require("../modules/tr/dynamic-checked-facts");

const projectRoot = path.resolve(__dirname, "..");
const fixturePath = path.join(projectRoot, "test", "fixtures", "task-016-natural-samples.json");
const fixtureSamples = JSON.parse(fs.readFileSync(fixturePath, "utf8"));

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

function findSample(sampleId) {
  return fixtureSamples.find((item) => item.sampleId === sampleId);
}

function buildDraftCheckPayload(prepareResponse, submittedDraft, draftId) {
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

test("S7 短广播渠道应收紧 immutable/fixedFacts，且旧失败首稿现在可通过 draft-check", async () => {
  const dependencies = createDependencies();
  const sample = findSample("S7_bullying_broadcast_ready");
  const prepareResponse = (await prepareSession(sample.request, dependencies)).response;

  assert.equal(prepareResponse.status, "ready");
  assert.equal(prepareResponse.llmHandoff.expression_preferences.compressionMode, "normal");
  assert.equal(prepareResponse.llmHandoff.locked_core.fixedFacts.length, 0);
  assert.deepEqual(
    prepareResponse.llmHandoff.locked_core.immutableSegments.map((item) => item.kind),
    ["title"]
  );
  assert.ok(prepareResponse.llmHandoff.locked_core.traceOnlyFacts.length >= 1);
  assert.ok(!prepareResponse.renderPayload.sections.some((section) => section.kind === "contact_block"));

  const draftCheckRequest = buildDraftCheckPayload(prepareResponse, {
    title: "防欺凌安全提醒",
    body: "欺凌行为不可接受，不得参与、起哄、围观或纵容；遇欺凌请立即向老师或可信成人求助；不传播、不转发羞辱性内容。公开应急求助路径：报警求助：110；火警：119；医疗救护：120；交通事故：122",
    sections: []
  }, "S7_bullying_broadcast_ready_draft_legacy_1");
  const handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
  const result = runDraftCheck({
    request: draftCheckRequest,
    handoffRecord
  });

  assert.equal(result.status, "pass");
  assert.equal(result.issueCount, 0);
});

test("S8 海报短渠道应保持标题强锁定、移出 contact_block，并允许极简稿通过", async () => {
  const dependencies = createDependencies();
  const sample = findSample("S8_drowning_poster_ready");
  const prepareResponse = (await prepareSession(sample.request, dependencies)).response;

  assert.equal(prepareResponse.status, "ready");
  assert.equal(prepareResponse.llmHandoff.expression_preferences.compressionMode, "extreme");
  assert.deepEqual(
    prepareResponse.llmHandoff.locked_core.immutableSegments.map((item) => item.kind),
    ["title"]
  );
  assert.equal(prepareResponse.llmHandoff.locked_core.fixedFacts.length, 0);
  assert.ok(prepareResponse.llmHandoff.locked_core.traceOnlyFacts.length >= 1);
  assert.ok(!prepareResponse.renderPayload.sections.some((section) => section.kind === "contact_block"));
  assert.deepEqual(
    prepareResponse.renderPayload.sections.map((section) => section.kind),
    ["title", "risk_tip", "action_list"]
  );

  const draftCheckRequest = buildDraftCheckPayload(prepareResponse, {
    title: "防溺水安全提醒",
    body: [
      "清明节涉水风险高",
      "不私自下水；远离野外危险水域；有人落水先呼救找大人"
    ].join("\n"),
    sections: []
  }, "S8_drowning_poster_ready_draft_short_pass");
  const handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
  const result = runDraftCheck({
    request: draftCheckRequest,
    handoffRecord
  });

  assert.equal(result.status, "pass");
  assert.equal(result.issueCount, 0);
});
