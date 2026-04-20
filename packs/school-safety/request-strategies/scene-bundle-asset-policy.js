"use strict";

const sceneBundleCore = require("../manual-rules/scene-bundle-core.v1.json");
const sceneBundleLocalityOverlay = require("../manual-rules/scene-bundle-locality-overlay.v1.json");
const sceneBundleEvidenceMap = require("../manual-rules/scene-bundle-evidence-map.v1.json");

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function getReadyBundleIds(core = {}) {
  return Array.isArray(core.readyBundles)
    ? core.readyBundles.map((item) => item.bundleId).filter(Boolean)
    : [];
}

function getPendingThemeCodes(core = {}) {
  return Array.isArray(core.pendingBundles)
    ? core.pendingBundles.map((item) => item.themeCode).filter(Boolean)
    : [];
}

function getSchoolSceneBundleAssetPolicy() {
  return {
    core: clone(sceneBundleCore),
    localityOverlay: clone(sceneBundleLocalityOverlay),
    evidenceMap: clone(sceneBundleEvidenceMap),
    candidateRuntimeGate: {
      requestTimeSelectionEnabled: false,
      defaultMode: "disabled",
      allowedModes: ["disabled", "simulation_only"],
      forbiddenModes: ["runtime_replace", "runtime_merge"],
      requiredBeforeRuntimeEnable: [
        "all_ready_themes_reviewed",
        "pending_themes_resolved_or_excluded",
        "locality_overlay_leak_check_passed",
        "evidence_body_leak_check_passed",
        "task_306_policy_parity_reviewed"
      ]
    },
    summary: {
      trustedForRuntime: false,
      readyBundleIds: getReadyBundleIds(sceneBundleCore),
      pendingThemeCodes: getPendingThemeCodes(sceneBundleCore),
      localityOverlayCount: Array.isArray(sceneBundleLocalityOverlay.overlays)
        ? sceneBundleLocalityOverlay.overlays.length
        : 0,
      evidenceEntryCount: Array.isArray(sceneBundleEvidenceMap.evidenceEntries)
        ? sceneBundleEvidenceMap.evidenceEntries.length
        : 0
    }
  };
}

module.exports = {
  getSchoolSceneBundleAssetPolicy
};
