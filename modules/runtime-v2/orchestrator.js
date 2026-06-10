"use strict";

const crypto = require("node:crypto");
const { prepareExecutionRequestV2 } = require("../pma-v2");
const {
  buildActiveContextV2,
  summarizeActiveContextV2
} = require("../active-context-v2");
const { buildRuntimeExecutionBundleV2 } = require("../rnc-v2");
const {
  buildFormalFirstDraftInput
} = require("../tr-v2/orchestrator");
const { runFirstDraftNode } = require("../tr-v2/run-first-draft-node");

const RESPONSE_SCHEMA_VERSION = "runtime_prepare_response_v2";

function normalizeStringList(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function createRuntimeId(prefix, runtimeIdFactory = null) {
  if (typeof runtimeIdFactory === "function") {
    const generatedId = runtimeIdFactory(prefix);
    if (typeof generatedId !== "string" || generatedId.trim().length === 0) {
      throw new Error("runtime_id_factory_returned_empty_id");
    }
    return generatedId.trim();
  }

  return `${prefix}_${crypto.randomUUID()}`;
}

function createResponseContextId() {
  return `response_context_${crypto.randomUUID()}`;
}

function buildFormalPrepareFailureResult({
  stage,
  reason,
  activeContextV2 = null,
  runtimeExecutionBundleV2 = null
} = {}) {
  return {
    formalMainlineStatus: "failed",
    formalMainlineFailureStage: stage || "formal_mainline_prepare",
    formalMainlineFailureReason: reason || "formal_mainline_prepare_failed",
    activeContextV2,
    activeContextV2Summary: summarizeActiveContextV2(activeContextV2),
    firstDraftNodeResult: null,
    firstDraftInput: null,
    runtimeExecutionBundleV2,
    bundleSummaryV2: runtimeExecutionBundleV2?.bundleSummary || null
  };
}

function buildActiveContextFailureReason(activeContextV2 = null) {
  const missingFormalInputs = normalizeStringList(activeContextV2?.missingFormalInputs);
  if (missingFormalInputs.length > 0) {
    return `active_context_v2_missing_formal_inputs:${missingFormalInputs.join(",")}`;
  }

  if (typeof activeContextV2?.formalInputStatus === "string" && activeContextV2.formalInputStatus.trim().length > 0) {
    return `active_context_v2_${activeContextV2.formalInputStatus.trim()}`;
  }

  return "active_context_v2_not_ready";
}

function buildRuntimeExecutionBundleFailureReason(bundleSummaryV2 = null) {
  const missingCardNames = normalizeStringList(bundleSummaryV2?.missingCardNames);
  const missingContracts = normalizeStringList(bundleSummaryV2?.missingContracts);
  const failureParts = [];

  if (missingCardNames.length > 0) {
    failureParts.push(`missing_cards=${missingCardNames.join(",")}`);
  }

  if (missingContracts.length > 0) {
    failureParts.push(`missing_contracts=${missingContracts.join(",")}`);
  }

  if (failureParts.length > 0) {
    return `runtime_execution_bundle_v2_incomplete:${failureParts.join(";")}`;
  }

  return "runtime_execution_bundle_v2_not_ready";
}

function sanitizeBundleSummary(bundleSummaryV2 = null) {
  if (!bundleSummaryV2 || typeof bundleSummaryV2 !== "object") {
    return null;
  }

  return {
    bundlePresent: bundleSummaryV2.bundlePresent === true,
    activeContextReady: bundleSummaryV2.activeContextReady === true,
    activeContextRef: bundleSummaryV2.activeContextRef || null,
    formalInputStatus: bundleSummaryV2.formalInputStatus || null,
    cardCount: Number.isFinite(Number(bundleSummaryV2.cardCount))
      ? Number(bundleSummaryV2.cardCount)
      : 0,
    cardNames: normalizeStringList(bundleSummaryV2.cardNames),
    missingCardNames: normalizeStringList(bundleSummaryV2.missingCardNames),
    missingContracts: normalizeStringList(bundleSummaryV2.missingContracts)
  };
}

function buildPreparedRequestSummary(preparedRequestV2 = null) {
  if (!preparedRequestV2 || typeof preparedRequestV2 !== "object") {
    return null;
  }

  return {
    requestId: preparedRequestV2.requestId || null,
    formalInputStatus: preparedRequestV2.formalInputStatus || null,
    packId: preparedRequestV2.packId || null,
    routeStatus: preparedRequestV2.executionRoute?.routeStatus || null
  };
}

function buildRuntimeV2FormalPrepareView(formalPrepare = null) {
  if (!formalPrepare || typeof formalPrepare !== "object") {
    return null;
  }

  const formalMainlineStatus = formalPrepare.formalMainlineStatus || "not_started";
  const bundleSummaryV2 = sanitizeBundleSummary(formalPrepare.bundleSummaryV2);

  return {
    schemaVersion: "runtime_v2_formal_prepare_view_v2",
    formalStatus: formalPrepare.formalStatus || null,
    preparedRequestV2Present: formalPrepare.preparedRequestV2Present === true,
    executionRoutePresent: formalPrepare.executionRoutePresent === true,
    inputProjectionPresent: formalPrepare.inputProjectionPresent === true,
    preparedRequestSummary: formalPrepare.preparedRequestSummary || null,
    activeContextV2Summary: formalPrepare.activeContextV2Summary || null,
    formalMainlineStatus,
    formalMainlineFailureStage: formalPrepare.formalMainlineFailureStage || null,
    formalMainlineFailureReason: formalPrepare.formalMainlineFailureReason || null,
    formalMainline: {
      status: formalMainlineStatus,
      failureStage: formalPrepare.formalMainlineFailureStage || null,
      failureReason: formalPrepare.formalMainlineFailureReason || null,
      bundlePresent: formalPrepare.formalBundlePresent === true,
      bundleSummaryV2
    },
    failureStage: formalPrepare.failureStage || null,
    failureReason: formalPrepare.failureReason || null
  };
}

function buildPublicPreparePayload({
  preparedV2 = null,
  preparedRequestV2 = null,
  formalMainlinePrepare = null
} = {}) {
  const formalPrepared = formalMainlinePrepare?.formalMainlineStatus === "prepared";
  const preparedRequestSummary = buildPreparedRequestSummary(preparedRequestV2);

  return {
    formalStatus: formalPrepared ? "prepared" : "failed",
    preparedRequestV2Present: Boolean(preparedRequestV2),
    executionRoutePresent: Boolean(preparedV2?.executionRoute),
    inputProjectionPresent: Boolean(preparedV2?.inputProjection),
    preparedRequestSummary,
    activeContextV2Summary: formalMainlinePrepare?.activeContextV2Summary || null,
    formalMainlineStatus: formalMainlinePrepare?.formalMainlineStatus || "failed",
    formalMainlineFailureStage: formalMainlinePrepare?.formalMainlineFailureStage || null,
    formalMainlineFailureReason: formalMainlinePrepare?.formalMainlineFailureReason || null,
    formalBundlePresent: Boolean(formalMainlinePrepare?.bundleSummaryV2?.bundlePresent),
    bundleSummaryV2: sanitizeBundleSummary(formalMainlinePrepare?.bundleSummaryV2 || null),
    failureStage: formalPrepared ? null : formalMainlinePrepare?.formalMainlineFailureStage || "formal_mainline_prepare",
    failureReason: formalPrepared ? null : formalMainlinePrepare?.formalMainlineFailureReason || "formal_mainline_prepare_failed"
  };
}

function attachInternalPrepareState(payload = {}, {
  preparedV2 = null,
  preparedRequestV2 = null,
  formalMainlinePrepare = null
} = {}) {
  return {
    ...payload,
    preparedRequestV2: preparedRequestV2 || null,
    executionRoute: preparedV2?.executionRoute || null,
    inputProjection: preparedV2?.inputProjection || null,
    activeContextV2: formalMainlinePrepare?.activeContextV2 || null,
    activeContextDiagnostics: formalMainlinePrepare?.activeContextV2?.diagnostics || null,
    runtimeExecutionBundleV2: formalMainlinePrepare?.runtimeExecutionBundleV2 || null,
    firstDraftNodeResult: formalMainlinePrepare?.firstDraftNodeResult || null,
    firstDraftInput: formalMainlinePrepare?.firstDraftInput || null
  };
}

function buildRuntimeV2FormalMainlinePrepare({
  preparedV2 = null,
  preparedRequestV2 = null
} = {}) {
  try {
    const activeContextV2 = buildActiveContextV2({
      preparedRequestV2,
      normalizedInput: preparedV2?.normalizedInput || null,
      executionRoute: preparedV2?.executionRoute || null,
      inputProjection: preparedV2?.inputProjection || null
    });
    const runtimeExecutionBundleV2 = buildRuntimeExecutionBundleV2({
      activeContextV2
    });
    const bundleSummaryV2 = runtimeExecutionBundleV2?.bundleSummary || null;
    const activeContextReady = activeContextV2?.formalInputPresent === true
      && activeContextV2?.formalInputStatus === "ready";
    const bundleReady = bundleSummaryV2?.bundlePresent === true;
    const missingCardNames = normalizeStringList(bundleSummaryV2?.missingCardNames);
    const missingContracts = normalizeStringList(bundleSummaryV2?.missingContracts);

    if (!activeContextReady) {
      return buildFormalPrepareFailureResult({
        stage: "active_context_v2",
        reason: buildActiveContextFailureReason(activeContextV2),
        activeContextV2,
        runtimeExecutionBundleV2
      });
    }

    if (!bundleReady || missingCardNames.length > 0 || missingContracts.length > 0) {
      return buildFormalPrepareFailureResult({
        stage: "runtime_execution_bundle_v2",
        reason: buildRuntimeExecutionBundleFailureReason(bundleSummaryV2),
        activeContextV2,
        runtimeExecutionBundleV2
      });
    }

    const firstDraftNodeResult = runFirstDraftNode({
      runtimeExecutionBundleV2,
      activeContextV2
    });

    return {
      formalMainlineStatus: "prepared",
      formalMainlineFailureStage: null,
      formalMainlineFailureReason: null,
      activeContextV2,
      activeContextV2Summary: summarizeActiveContextV2(activeContextV2),
      firstDraftNodeResult,
      firstDraftInput: buildFormalFirstDraftInput(firstDraftNodeResult),
      runtimeExecutionBundleV2,
      bundleSummaryV2
    };
  } catch (error) {
    return {
      formalMainlineStatus: "failed",
      formalMainlineFailureStage: "formal_mainline_prepare",
      formalMainlineFailureReason: error instanceof Error ? error.message : String(error || "formal_mainline_prepare_failed"),
      activeContextV2: null,
      activeContextV2Summary: null,
      firstDraftNodeResult: null,
      firstDraftInput: null,
      runtimeExecutionBundleV2: null,
      bundleSummaryV2: null
    };
  }
}

function buildRuntimeV2FormalPreparePayload({ request, includeInternal = false, options = {} } = {}) {
  const preparedV2 = prepareExecutionRequestV2(request || {}, options);
  const preparedRequestV2 = preparedV2?.preparedRequestV2 || null;
  const formalMainlinePrepare = buildRuntimeV2FormalMainlinePrepare({
    preparedV2,
    preparedRequestV2
  });
  const publicPayload = buildPublicPreparePayload({
    preparedV2,
    preparedRequestV2,
    formalMainlinePrepare
  });

  return includeInternal
    ? attachInternalPrepareState(publicPayload, {
      preparedV2,
      preparedRequestV2,
      formalMainlinePrepare
    })
    : publicPayload;
}

function savePrepareResponseContext(sessionStore, record) {
  if (!sessionStore) {
    throw new Error("missing_session_store");
  }

  if (typeof sessionStore.saveResponseContext === "function") {
    return sessionStore.saveResponseContext(record);
  }

  throw new Error("session_store_missing_save_method");
}

async function prepareRuntimeV2Session(request, dependencies = {}) {
  const runtimeV2FormalPrepare = buildRuntimeV2FormalPreparePayload({
    request,
    includeInternal: true,
    options: {
      packResolver: dependencies.packResolver || dependencies.formalPackResolver || null,
      formalPackResolver: dependencies.formalPackResolver || dependencies.packResolver || null,
      packCompiler: dependencies.packCompiler || dependencies.formalRuntimeInputCompiler || null,
      formalRuntimeInputCompiler: dependencies.formalRuntimeInputCompiler || dependencies.packCompiler || null,
      selectionIndex: dependencies.selectionIndex || dependencies.routeSelectionIndex || dependencies.packSelectionIndex || null,
      routeSelectionIndex: dependencies.routeSelectionIndex || dependencies.selectionIndex || null,
      packSelectionIndex: dependencies.packSelectionIndex || dependencies.selectionIndex || null
    }
  });
  const prepared = runtimeV2FormalPrepare.formalStatus === "prepared";
  const publicPrepareView = buildRuntimeV2FormalPrepareView(runtimeV2FormalPrepare);
  const requestId = request?.requestId || runtimeV2FormalPrepare.preparedRequestSummary?.requestId || null;
  const sessionId = dependencies.sessionId || createRuntimeId("runtime_v2_session", dependencies.runtimeIdFactory);
  const traceId = dependencies.traceId || createRuntimeId("runtime_v2_trace", dependencies.runtimeIdFactory);
  const responseContextId = prepared ? createResponseContextId() : null;

  if (prepared) {
    savePrepareResponseContext(dependencies.sessionStore, {
      responseContextId,
      sessionId,
      requestId,
      traceId,
      prepareContext: {
        preparedRequestV2: runtimeV2FormalPrepare.preparedRequestV2 || null,
        activeContextV2: runtimeV2FormalPrepare.activeContextV2 || null,
        runtimeExecutionBundleV2: runtimeV2FormalPrepare.runtimeExecutionBundleV2 || null,
        runtimeV2FormalPrepare
      }
    });
  }

  return {
    response: {
      schemaVersion: RESPONSE_SCHEMA_VERSION,
      requestId,
      sessionId,
      status: prepared ? "ready" : "failed",
      runtimeV2Formal: {
        prepare: publicPrepareView
      },
      responseContextId,
      traceSummary: {
        lastEventId: traceId,
        sourceTraceRefs: []
      },
      errors: prepared
        ? []
        : [{
          code: runtimeV2FormalPrepare.failureStage || "formal_prepare_failed",
          source: "runtime_v2_prepare",
          message: runtimeV2FormalPrepare.failureReason || "runtime-v2 formal prepare failed"
        }]
    },
    debug: dependencies.includeInternalPrepareDebug === true ? {
      runtimeV2Formal: {
        prepare: runtimeV2FormalPrepare
      }
    } : null
  };
}

module.exports = {
  prepareRuntimeV2Session,
  buildRuntimeV2FormalMainlinePrepare,
  buildRuntimeV2FormalPreparePayload,
  buildRuntimeV2FormalPrepareView
};
