"use strict";

function prepareRuntimeSession({
  managedRequestV2 = null,
  activeContextV2 = null,
  runtimeExecutionBundleV2 = null
} = {}) {
  return {
    schemaVersion: "tad_os_tr_v2_runtime_session_v1",
    requestId: managedRequestV2?.requestId || null,
    runtimeExecutionBundlePresent: Boolean(runtimeExecutionBundleV2),
    sourceRefs: Array.isArray(runtimeExecutionBundleV2?.sourceRefs)
      ? runtimeExecutionBundleV2.sourceRefs
      : [],
    activeContextPresent: Boolean(activeContextV2),
    status: runtimeExecutionBundleV2 ? "prepared" : "missing_runtime_execution_bundle_v2",
    source: "tr-v2.prepare-runtime-session"
  };
}

module.exports = {
  prepareRuntimeSession
};
