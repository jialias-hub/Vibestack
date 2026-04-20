"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const retiredLocalityManifest = require("../packs/school-safety/manual-rules/retired-locality-pack-manifest.v1.json");
const localityOverlay = require("../packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json");
const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");
const {
  loadSchoolRequestStrategySources
} = require("../packs/school-safety/request-strategies");
const {
  buildScanReport
} = require("../scripts/run-task-310-retired-locality-reference-scan");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const FORBIDDEN_LOCALITY_TERMS = ["杭州", "浙江", "钱塘江", "苕溪"];
const PENDING_THEME_CODES = ["T06", "T07", "T08", "T09"];

function assertNoForbiddenLocalityTerms(value) {
  const text = JSON.stringify(value || {});
  for (const term of FORBIDDEN_LOCALITY_TERMS) {
    assert.equal(text.includes(term), false, `${term} 不应进入 ready candidate`);
  }
}

function readTree(relativeDir) {
  const dir = path.join(PROJECT_ROOT, relativeDir);
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return readTree(path.join(relativeDir, entry.name));
    }
    if (!entry.name.endsWith(".js")) {
      return [];
    }
    return [fs.readFileSync(absolutePath, "utf8")];
  }).join("\n");
}

test("task310 旧属地包不再被 DPF 编译为运行时权威", () => {
  const artifacts = compileSchoolPackRequestArtifacts();
  const retiredStatus = artifacts.compiledRetiredLocalityPackStatus;

  assert.ok(retiredStatus);
  assert.equal(retiredStatus.trustedForRuntime, false);
  assert.equal(retiredStatus.oldLocalityPackRuntimeAuthorityEnabled, false);
  assert.equal(retiredStatus.compileAsRuntimeAuthority, false);
  assert.equal(retiredStatus.requestTimeSelectionEnabled, false);
  assert.equal(retiredStatus.candidateSelectionMode, "disabled");
  assert.equal(retiredStatus.supersededBy, "scene-bundle-locality-overlay.v1.json");
  assert.match(retiredStatus.newLocalityEnhancementAuthority, /scene-bundle-locality-overlay\.v1\.json$/);
});

test("task310 新属地增强唯一方向来自 scene-bundle-locality-overlay", () => {
  const strategies = loadSchoolRequestStrategySources();
  const artifacts = compileSchoolPackRequestArtifacts();
  const overlayIds = localityOverlay.overlays.map((item) => item.overlayId).sort();
  const compiledOverlayIds = Object.values(artifacts.compiledSceneBundleCandidateLayers.localityOverlayIndex.byBundleId)
    .flat()
    .map((item) => item.overlayId)
    .sort();

  assert.equal(strategies.sceneBundleAssets.localityOverlay.assetLayer, "scene-bundle-locality-overlay");
  assert.deepEqual(Array.from(new Set(compiledOverlayIds)).sort(), overlayIds);
  assert.equal(artifacts.compiledRetiredLocalityPackStatus.newLocalityEnhancementAuthority.endsWith("scene-bundle-locality-overlay.v1.json"), true);
});

test("task310 保留旧资料必须标记为非运行时权威并指向新 overlay", () => {
  assert.equal(retiredLocalityManifest.trustedForRuntime, false);
  assert.equal(retiredLocalityManifest.supersededBy, "scene-bundle-locality-overlay.v1.json");
  assert.equal(retiredLocalityManifest.runtimePolicy.oldLocalityPackRuntimeAuthorityEnabled, false);
  assert.equal(retiredLocalityManifest.runtimePolicy.compileAsRuntimeAuthority, false);

  for (const group of retiredLocalityManifest.retainedMaterialGroups) {
    assert.equal(group.trustedForRuntime, false);
    assert.equal(group.supersededBy, "scene-bundle-locality-overlay.v1.json");
    assert.ok(group.forbiddenUse.includes("runtime_authority"));
  }
});

test("task310 compiledSceneBundleCandidateLayers 仍默认关闭，pending 主题仍不可执行", () => {
  const { compiledSceneBundleCandidateLayers: candidateLayers } = compileSchoolPackRequestArtifacts();
  const candidateThemeCodes = new Set(candidateLayers.candidateBundles.map((bundle) => bundle.themeCode));

  assert.equal(candidateLayers.requestTimeSelectionEnabled, false);
  assert.equal(candidateLayers.candidateSelectionMode, "disabled");
  for (const themeCode of PENDING_THEME_CODES) {
    assert.equal(candidateLayers.pendingThemeCodes.includes(themeCode), true);
    assert.equal(candidateThemeCodes.has(themeCode), false);
  }
});

test("task310 TR/PMA 没有新增旧属地退役策略消费路径", () => {
  const pmaSources = readTree("modules/pma");
  const trSources = readTree("modules/tr");

  assert.equal(pmaSources.includes("retired-locality-pack-policy"), false);
  assert.equal(pmaSources.includes("compiledRetiredLocalityPackStatus"), false);
  assert.equal(trSources.includes("retired-locality-pack-policy"), false);
  assert.equal(trSources.includes("compiledRetiredLocalityPackStatus"), false);
});

test("task310 固定属地词不进入 ready candidate，证据不进入正文候选", () => {
  const { compiledSceneBundleCandidateLayers: candidateLayers } = compileSchoolPackRequestArtifacts();

  assertNoForbiddenLocalityTerms(candidateLayers.candidateBundles);
  for (const bundle of candidateLayers.candidateBundles) {
    assert.equal(Object.prototype.hasOwnProperty.call(bundle.contentCandidates, "sourceEvidenceRefs"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(bundle.contentCandidates, "evidenceRefs"), false);
  }
});

test("task310 扫描报告应阻止本轮直接删除旧属地资料，但允许 DPF 退役运行时权威", () => {
  const report = buildScanReport();

  assert.equal(report.summary.deletionSafeNow, false);
  assert.equal(report.summary.deletionDecision, "do_not_delete_legacy_locality_pack_files_in_task_310");
  assert.equal(report.summary.retirementDecision, "retain_with_trustedForRuntime_false_and_supersededBy_scene_bundle_locality_overlay");
  assert.equal(report.authorityCheck.oldLocalityPackRuntimeAuthorityEnabled, false);
  assert.equal(report.deletionGate.result, "blocked_for_deletion_but_retired_from_dpf_runtime_authority");
  assert.ok(report.summary.retainedLegacyFileCount > 0);
});

test("task310 .school-safety-agent-bus.json 必须保持合法 JSON", () => {
  const busPath = path.join(PROJECT_ROOT, ".school-safety-agent-bus.json");
  const parsed = JSON.parse(fs.readFileSync(busPath, "utf8"));

  assert.equal(parsed.project, "school-safety-api");
});
