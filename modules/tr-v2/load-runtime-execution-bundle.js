"use strict";

function loadRuntimeExecutionBundle({ runtimeExecutionBundleV2 = null } = {}) {
  const activeBundle = runtimeExecutionBundleV2 || null;
  const bundleSummary = activeBundle?.bundleSummary || null;

  return {
    schemaVersion: "tad_os_tr_v2_loaded_execution_bundle_v1",
    loaded: Boolean(activeBundle),
    bundlePresent: Boolean(bundleSummary?.bundlePresent),
    cardNames: Array.isArray(bundleSummary?.cardNames) ? bundleSummary.cardNames : [],
    serializedSize: bundleSummary?.serializedSize || 0,
    profileMode: bundleSummary?.profileMode || "missing_runtime_execution_bundle_v2",
    runtimeExecutionBundleV2: runtimeExecutionBundleV2 || null,
    activeContextRefPresent: Boolean(activeBundle?.activeContextRef),
    activeContextRef: activeBundle?.activeContextRef || null,
    source: "tr-v2.load-runtime-execution-bundle"
  };
}

module.exports = {
  loadRuntimeExecutionBundle
};
