"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const sceneBundleCore = require("../packs/school-safety/manual-rules/scene-bundle-core.v1.json");
const sceneBundleLocalityOverlay = require("../packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json");
const sceneBundleEvidenceMap = require("../packs/school-safety/manual-rules/scene-bundle-evidence-map.v1.json");
const {
  loadSchoolRequestStrategySources
} = require("../packs/school-safety/request-strategies");
const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");

const FORBIDDEN_LOCALITY_TERMS = ["杭州", "浙江", "钱塘江", "苕溪"];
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
  const text = JSON.stringify(value);
  for (const term of FORBIDDEN_LOCALITY_TERMS) {
    assert.equal(text.includes(term), false, `${term} 不应进入资产正文`);
  }
}

test("task308 scene-bundle-core 不应包含固定属地词，且证据不进入正文候选", () => {
  assert.equal(sceneBundleCore.assetLayer, "scene-bundle-core");
  assert.equal(sceneBundleCore.trustedForRuntime, false);
  assertNoForbiddenLocalityTerms(sceneBundleCore.readyBundles);
  assertNoForbiddenLocalityTerms(sceneBundleCore.pendingBundles);

  for (const bundle of sceneBundleCore.readyBundles) {
    assert.ok(bundle.bundleId);
    assert.ok(bundle.themeCode);
    assert.equal(bundle.runtimeThemeStatus, "ready");
    assert.equal(bundle.runtimeThemeId, READY_RUNTIME_THEME_IDS.get(bundle.themeCode));
    assert.equal(DOUBAO_CONFLICT_IDS.has(bundle.runtimeThemeId), false);
    assert.ok(Array.isArray(bundle.contentCandidates.actionPoints));
    assert.ok(Array.isArray(bundle.contentCandidates.parentResponsibilityPoints));
    assert.ok(Array.isArray(bundle.contentCandidates.teacherLeadPoints));
    assert.equal(Object.prototype.hasOwnProperty.call(bundle.contentCandidates, "sourceEvidenceRefs"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(bundle, "referenceExample"), false);
    assert.ok(bundle.referenceOnlyFields.includes("teacherLeadPoints"));
    assert.ok(bundle.referenceOnlyFields.includes("draftCheckHints"));
  }
});

test("task308 locality overlay 只能使用属地占位，不能改写主题、packKind 或 deliveryMode", () => {
  assert.equal(sceneBundleLocalityOverlay.assetLayer, "scene-bundle-locality-overlay");
  assert.equal(sceneBundleLocalityOverlay.trustedForRuntime, false);
  const overlayRuntimeContent = sceneBundleLocalityOverlay.overlays.map((overlay) => ({
    ...overlay,
    forbiddenFixedLocalityTerms: []
  }));
  assertNoForbiddenLocalityTerms(overlayRuntimeContent);

  for (const overlay of sceneBundleLocalityOverlay.overlays) {
    assert.ok(Array.isArray(overlay.appliesToBundleIds));
    assert.ok(Array.isArray(overlay.localityRoles));
    assert.deepEqual(overlay.forbiddenFixedLocalityTerms, FORBIDDEN_LOCALITY_TERMS);
    assert.equal(overlay.citySpecificPlaceholderPolicy.mode, "placeholder_only");
    assert.equal(overlay.citySpecificPlaceholderPolicy.forbiddenDirectBinding, true);
    assert.ok(overlay.runtimeGuardrails === undefined);
  }

  assert.ok(
    sceneBundleLocalityOverlay.runtimeGuardrails.some((item) => item.includes("不得切换主题"))
  );
  assert.ok(
    sceneBundleLocalityOverlay.runtimeGuardrails.some((item) => item.includes("不得改写 packKind"))
  );
  assert.ok(
    sceneBundleLocalityOverlay.runtimeGuardrails.some((item) => item.includes("不得改写 deliveryMode"))
  );
});

test("task308 evidence map 只作证据关系，不进入生成正文", () => {
  assert.equal(sceneBundleEvidenceMap.assetLayer, "scene-bundle-evidence-map");
  assert.equal(sceneBundleEvidenceMap.trustedForRuntime, false);

  for (const entry of sceneBundleEvidenceMap.evidenceEntries) {
    assert.ok(entry.evidenceId);
    assert.ok(entry.evidenceScope);
    assert.equal(entry.mustNotAppearInGeneratedDraft, true);
    assert.match(entry.runtimeUsage, /trace_only/);
    assert.ok(Array.isArray(entry.sourceMaterialRefs));
  }

  assert.ok(
    sceneBundleEvidenceMap.evidenceEntries.some((entry) => entry.evidenceScope === "locality_overlay" && entry.isLocalitySpecific)
  );
});

test("task308 pending 主题不得被编译为 ready 可执行 bundle", () => {
  const artifacts = compileSchoolPackRequestArtifacts();
  const compiledLayers = artifacts.compiledSceneBundleAssetLayers;

  assert.equal(compiledLayers.runtimeStatus, "precompiled_assets_only");
  assert.equal(compiledLayers.authority.requestTimeSelectionEnabled, false);
  assert.equal(compiledLayers.authority.compileBoundary, "pack_and_dpf_only");
  assert.deepEqual(
    compiledLayers.pendingThemeCodes.sort(),
    ["T06", "T07", "T08", "T09"]
  );
  assert.ok(compiledLayers.pendingBundleIds.includes("pending_t06_network_safety_v1"));
  assert.ok(compiledLayers.pendingBundleIds.includes("pending_t07_disaster_prevention_v1"));
  assert.equal(
    compiledLayers.executableReadyBundles.some((bundle) => ["T06", "T07", "T08", "T09"].includes(bundle.themeCode)),
    false
  );
  assert.equal(
    compiledLayers.executableReadyBundles.some((bundle) => DOUBAO_CONFLICT_IDS.has(bundle.runtimeThemeId)),
    false
  );
});

test("task308 Pack 侧入口可读三层资产，但不破坏 task306 单一编译工件路径", () => {
  const strategies = loadSchoolRequestStrategySources();
  const artifacts = compileSchoolPackRequestArtifacts();

  assert.ok(strategies.sceneBundleAssets.core.readyBundles.length > 0);
  assert.ok(strategies.sceneBundleAssets.localityOverlay.overlays.length > 0);
  assert.ok(strategies.sceneBundleAssets.evidenceMap.evidenceEntries.length > 0);
  assert.equal(strategies.sceneBundleAssets.summary.trustedForRuntime, false);
  assert.equal(artifacts.compiledSceneBundlePolicy.authority.runtimeAuthority, "compiledSceneBundlePolicy");
  assert.equal(artifacts.compiledSceneBundlePolicy.fieldAuthorities.draftCheckTargets, "compiledDraftCheckPolicyMatrix");
  assert.equal(artifacts.compiledSceneBundleAssetLayers.authority.requestTimeSelectionEnabled, false);
});
