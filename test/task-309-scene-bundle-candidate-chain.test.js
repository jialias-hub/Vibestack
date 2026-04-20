"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");
const {
  selectSceneBundleCandidate
} = require("../packs/school-safety/request-strategies");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const FORBIDDEN_LOCALITY_TERMS = ["杭州", "浙江", "钱塘江", "苕溪"];
const PENDING_THEME_CODES = ["T06", "T07", "T08", "T09"];
const READY_RUNTIME_THEME_IDS = new Map([
  ["T01", "traffic_safety"],
  ["T02", "fire_emergency_safety"],
  ["T03", "anti_drowning"],
  ["T04", "anti_bullying"],
  ["T05", "food_safety"],
  ["T10", "home_safety"]
]);
const DOUBAO_CONFLICT_IDS = new Set([
  "fire_safety",
  "drowning_prevention",
  "bullying_prevention",
  "cyber_safety",
  "disaster_prevention",
  "national_security",
  "mental_health"
]);

function assertNoForbiddenLocalityTerms(value) {
  const text = JSON.stringify(value || {});
  for (const term of FORBIDDEN_LOCALITY_TERMS) {
    assert.equal(text.includes(term), false, `${term} 不应进入候选输出`);
  }
}

function readModuleTree(relativeDir) {
  const dir = path.join(PROJECT_ROOT, relativeDir);
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return readModuleTree(path.join(relativeDir, entry.name));
    }
    if (!entry.name.endsWith(".js")) {
      return [];
    }
    return [fs.readFileSync(absolutePath, "utf8")];
  });
}

test("task309 DPF 编译准备态候选层默认关闭，且不替换 task306 编译策略", () => {
  const artifacts = compileSchoolPackRequestArtifacts();
  const candidateLayers = artifacts.compiledSceneBundleCandidateLayers;

  assert.ok(candidateLayers);
  assert.equal(candidateLayers.schemaVersion, "school_scene_bundle_candidate_layers_v1");
  assert.equal(candidateLayers.requestTimeSelectionEnabled, false);
  assert.equal(candidateLayers.candidateSelectionMode, "disabled");
  assert.equal(candidateLayers.candidateRuntimeGate.requestTimeSelectionEnabled, false);
  assert.equal(candidateLayers.candidateRuntimeGate.defaultMode, "disabled");
  assert.ok(candidateLayers.candidateRuntimeGate.allowedModes.includes("simulation_only"));
  assert.ok(candidateLayers.candidateRuntimeGate.forbiddenModes.includes("runtime_replace"));
  assert.ok(candidateLayers.candidateRuntimeGate.forbiddenModes.includes("runtime_merge"));
  assert.equal(artifacts.compiledSceneBundlePolicy.authority.runtimeAuthority, "compiledSceneBundlePolicy");
  assert.equal(artifacts.compiledSceneBundlePolicy.fieldAuthorities.draftCheckTargets, "compiledDraftCheckPolicyMatrix");
});

test("task309 pending 主题只能进入 pendingBundles，不得进入 candidateBundles", () => {
  const { compiledSceneBundleCandidateLayers: candidateLayers } = compileSchoolPackRequestArtifacts();
  const candidateThemeCodes = new Set(candidateLayers.candidateBundles.map((bundle) => bundle.themeCode));
  const pendingThemeCodes = new Set(candidateLayers.pendingBundles.map((bundle) => bundle.themeCode));

  for (const themeCode of PENDING_THEME_CODES) {
    assert.equal(candidateThemeCodes.has(themeCode), false);
    assert.equal(pendingThemeCodes.has(themeCode), true);
    assert.equal(candidateLayers.pendingThemeCodes.includes(themeCode), true);
  }

  assert.equal(candidateLayers.readyBundleCount, candidateLayers.candidateBundles.length);
  assert.equal(candidateLayers.pendingBundleCount, candidateLayers.pendingBundles.length);
});

test("task309 ready 候选必须使用工程 runtimeThemeId，不能被豆包冲突 ID 覆盖", () => {
  const { compiledSceneBundleCandidateLayers: candidateLayers } = compileSchoolPackRequestArtifacts();

  for (const bundle of candidateLayers.candidateBundles) {
    assert.equal(bundle.runtimeThemeId, READY_RUNTIME_THEME_IDS.get(bundle.themeCode));
    assert.equal(DOUBAO_CONFLICT_IDS.has(bundle.runtimeThemeId), false);
    assert.equal(bundle.runtimeThemeStatus, "ready");
  }
});

test("task309 模拟 selector 可选 ready 候选，但不会开启请求期选择", () => {
  const { compiledSceneBundleCandidateLayers: candidateLayers } = compileSchoolPackRequestArtifacts();
  const result = selectSceneBundleCandidate(
    {
      themeCode: "T01",
      runtimeThemeId: "traffic_safety",
      packKind: "dismissal_1m",
      deliveryMode: "parent_group",
      gradeBand: "primary_low",
      dateRole: "weekday_school_day",
      weatherRole: "ordinary_rain",
      localityRoles: ["dense_traffic_city"]
    },
    candidateLayers,
    { simulationMode: true }
  );

  assert.equal(result.enabled, false);
  assert.equal(result.simulationOnly, true);
  assert.ok(result.selectedBundle);
  assert.equal(result.selectedBundle.bundleId, "core_t01_traffic_general_v1");
  assert.equal(result.selectedBundle.themeCode, "T01");
  assert.deepEqual(result.guardrailHits, ["simulation_only_no_runtime_effect"]);
  assert.ok(result.evidenceRefs.includes("evidence_core_t01_normalized_catalog"));
});

test("task309 selector 对 pending 主题返回 pending reason，不降级到其他主题", () => {
  const { compiledSceneBundleCandidateLayers: candidateLayers } = compileSchoolPackRequestArtifacts();
  const result = selectSceneBundleCandidate(
    {
      themeCode: "T06",
      runtimeThemeId: "network_safety",
      packKind: "weekly_5m",
      deliveryMode: "parent_group",
      gradeBand: "primary_high",
      dateRole: "weekday_school_day",
      weatherRole: "ordinary_cloudy",
      localityRoles: ["dense_traffic_city"]
    },
    candidateLayers,
    { simulationMode: true }
  );

  assert.equal(result.selectedBundle, null);
  assert.equal(result.pendingReason, "theme_T06_pending");
  assert.ok(result.guardrailHits.includes("pending_theme_not_selectable"));
  assert.equal(result.matchedCandidates.length, 0);
});

test("task309 天气、日期、属地不能切换前端显式主题", () => {
  const { compiledSceneBundleCandidateLayers: candidateLayers } = compileSchoolPackRequestArtifacts();
  const result = selectSceneBundleCandidate(
    {
      themeCode: "T01",
      runtimeThemeId: "anti_drowning",
      packKind: "holiday_30m",
      deliveryMode: "parent_group",
      gradeBand: "primary_low",
      dateRole: "legal_holiday_window",
      weatherRole: "ordinary_hot",
      localityRoles: ["waterside_region"]
    },
    candidateLayers,
    { simulationMode: true }
  );

  assert.equal(result.selectedBundle, null);
  assert.equal(result.pendingReason, "no_candidate_matched");
  assert.ok(result.rejectedCandidates.some((item) => item.reason === "runtime_theme_id_mismatch"));
  assert.equal(result.matchedCandidates.length, 0);
});

test("task309 evidence 只进入 evidenceIndex，不进入正文候选", () => {
  const { compiledSceneBundleCandidateLayers: candidateLayers } = compileSchoolPackRequestArtifacts();

  assert.ok(candidateLayers.evidenceIndex.byBundleId.core_t01_traffic_general_v1.length > 0);
  for (const bundle of candidateLayers.candidateBundles) {
    assert.equal(Object.prototype.hasOwnProperty.call(bundle.contentCandidates, "sourceEvidenceRefs"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(bundle.contentCandidates, "evidenceRefs"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(bundle.contentCandidates, "teacherLeadPoints"), false);
    assert.ok(Array.isArray(bundle.referenceOnlyContent.teacherLeadPoints));
  }
});

test("task309 候选输出不包含固定属地词", () => {
  const { compiledSceneBundleCandidateLayers: candidateLayers } = compileSchoolPackRequestArtifacts();

  assertNoForbiddenLocalityTerms(candidateLayers.candidateBundles);
  assertNoForbiddenLocalityTerms(candidateLayers.pendingBundles);
});

test("task309 新候选链不写入 PMA/TR，保持模拟入口在 Pack 内部", () => {
  const pmaSources = readModuleTree("modules/pma").join("\n");
  const trSources = readModuleTree("modules/tr").join("\n");

  assert.equal(pmaSources.includes("scene-bundle-candidate-selector"), false);
  assert.equal(pmaSources.includes("compiledSceneBundleCandidateLayers"), false);
  assert.equal(trSources.includes("scene-bundle-candidate-selector"), false);
  assert.equal(trSources.includes("compiledSceneBundleCandidateLayers"), false);
});
