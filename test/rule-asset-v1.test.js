const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");

const projectRoot = path.resolve(__dirname, "..");
const fixtureDir = path.join(projectRoot, "test", "fixtures");

function createDependencies(overrides = {}) {
  return {
    ruleLibrary: overrides.ruleLibrary || loadRuleLibrary(projectRoot),
    factSource: loadFactSource(projectRoot),
    timeFactSource: overrides.timeFactSource || loadTimeFactSource(projectRoot),
    dynamicFactPack: overrides.dynamicFactPack || loadDynamicFactPack(projectRoot),
    dynamicFactDetector: overrides.dynamicFactDetector || createDynamicFactDetector(),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: overrides.timeFactNetworkVerifier
  };
}

function findSample(sampleId) {
  return JSON.parse(
    fs.readFileSync(path.join(fixtureDir, "task-025-rule-asset-v1-dynamic-samples.json"), "utf8")
  ).find((item) => item.sampleId === sampleId);
}

test("loader 应保持 v0 默认兼容，并支持显式读取 rule-asset layout v1", () => {
  const v0RuleLibrary = loadRuleLibrary(projectRoot);
  const v1RuleLibrary = loadRuleLibrary(projectRoot, { version: "v1" });

  assert.equal(v0RuleLibrary.sourceMode, "v0_compat");
  assert.equal(v1RuleLibrary.sourceMode, "v1_asset_layout");
  assert.deepEqual(v1RuleLibrary.compileOrder, [
    "official_meta_rules",
    "platform_guardrails",
    "regional_or_temporal_overlays",
    "time_triggers",
    "event_triggers",
    "fact_bound_overlays"
  ]);
});

test("v0 兼容链路不应回退：旧规则库下当前季节叠加语义仍可命中", async () => {
  const dependencies = createDependencies();
  const request = JSON.parse(
    fs.readFileSync(path.join(projectRoot, "api", "examples", "prepare-v1-ready.json"), "utf8")
  );
  const result = await prepareSession(request, dependencies);

  assert.equal(result.response.status, "ready");
  assert.ok(
    result.response.llmHandoff.locked_core.requiredPoints.some(
      (item) => item.pointId === "anti_drowning.seasonal_high_risk_overlay"
    )
  );
});

test("v1 专项样本：动态时间语义不能再从静态规则直接命中，必须先 trigger 查询再等绑定", async () => {
  const dependencies = createDependencies({
    ruleLibrary: loadRuleLibrary(projectRoot, { version: "v1" })
  });
  const beforeWindow = findSample("R1_drowning_before_holiday_no_dynamic_overlay");
  const duringWindow = findSample("R2_drowning_during_holiday_overlay_activated");

  const beforeResult = await prepareSession(beforeWindow.request, dependencies);
  const duringResult = await prepareSession(duringWindow.request, dependencies);

  assert.equal(beforeResult.response.status, "ready");
  assert.ok(
    beforeResult.debug.contracts.ruleExecutionOutput.factQueryPlan.requestedFactTypes.includes("holiday_window")
  );
  assert.ok(
    beforeResult.response.timeFacts.some((item) => item.factType === "holiday_window" && item.freshnessStatus === "stale")
  );
  assert.ok(
    !beforeResult.response.llmHandoff.locked_core.requiredPoints.some(
      (item) => item.pointId === "anti_drowning.current_risk_window_overlay"
    )
  );
  assert.equal(
    beforeResult.response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.activatedFactBoundOverlays.length,
    0
  );

  assert.equal(duringResult.response.status, "ready");
  assert.ok(
    duringResult.response.timeFacts.some((item) => item.factType === "holiday_window" && item.freshnessStatus === "verified_current")
  );
  assert.ok(
    duringResult.response.llmHandoff.locked_core.requiredPoints.some(
      (item) => item.pointId === "anti_drowning.current_risk_window_overlay"
    )
  );
  assert.ok(
    duringResult.response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.activatedFactBoundOverlays.some(
      (item) => item.overlayId === "ss_overlay_ad_verified_season_window"
    )
  );
});

test("v1 专项样本：event_trigger 只触发查询，未核验 warning_status 不得进入强结论 overlay", async () => {
  const dependencies = createDependencies({
    ruleLibrary: loadRuleLibrary(projectRoot, { version: "v1" })
  });
  const sample = findSample("R3_warning_candidate_unverified_not_strong_conclusion");
  const result = await prepareSession(sample.request, dependencies);

  assert.equal(result.response.status, "ready");
  assert.ok(
    result.debug.contracts.ruleExecutionOutput.factQueryPlan.requestedFactTypes.includes("warning_status")
  );
  assert.ok(
    result.response.timeFacts.some((item) => item.factType === "warning_status" && item.freshnessStatus === "pending_review")
  );
  assert.ok(
    !result.response.llmHandoff.locked_core.prohibitedClaims.some(
      (item) => item.claimId === "shared.time.no_unverified_warning_as_current"
    )
  );
  assert.equal(
    result.response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.activatedFactBoundOverlays.length,
    0
  );
});
