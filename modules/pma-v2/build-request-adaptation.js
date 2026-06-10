"use strict";

const { compactObject } = require("./local-utils");
const { buildNeutralContextProjection } = require("./build-neutral-context-projection");

function buildDeliveryProfile(executionRoute = {}) {
  return compactObject({
    recipientProfileRef: executionRoute.recipientProfileRef || null,
    transportProfileRef: executionRoute.transportProfileRef || null,
    deliveryProfileRef: executionRoute.deliveryProfileRef || null,
    routeStatus: executionRoute.routeStatus || null
  });
}

function buildInputProjectionV2(normalizedInput = {}, executionRoute = {}) {
  const formalRequestInput = normalizedInput.formalRequestInput || {};
  const neutralContextProjection = buildNeutralContextProjection({
    normalizedInput,
    executionRoute
  });

  return compactObject({
    schemaVersion: "tad_os_input_projection_v2",
    requestId: normalizedInput.requestId || null,
    routeRefs: neutralContextProjection.routeRefs || null,
    deliveryProfile: buildDeliveryProfile(executionRoute),
    requestInputContract: normalizedInput.requestInputContract || formalRequestInput.requestInputContract || null,
    inputSlots: normalizedInput.inputSlots || formalRequestInput.inputSlots || null,
    inputRefs: normalizedInput.inputRefs || neutralContextProjection.requestInputs?.inputRefs || null,
    packVariantRef: neutralContextProjection.routeRefs?.packVariantRef || null,
    intentTargetRef: neutralContextProjection.routeRefs?.intentTargetRef || null,
    routeContext: neutralContextProjection.routeContext || null,
    routeStatus: executionRoute.routeStatus || null,
    routeDiagnostics: executionRoute.routeDiagnostics || null,
    formalInputStatus: normalizedInput.formalInputStatus || "missing_formal_input",
    packCompilationStatus: normalizedInput.packCompilationStatus || "missing_pack_compilation_input",
    packCompilationDiagnostics: normalizedInput.packCompilationDiagnostics || null,
    missingFormalInputs: normalizedInput.missingFormalInputs || [],
    invalidFormalInputs: normalizedInput.invalidFormalInputs || [],
    missingRouteInputs: normalizedInput.missingRouteInputs || [],
    invalidRouteInputs: normalizedInput.invalidRouteInputs || [],
    source: "pma-v2.build-input-projection"
  });
}

module.exports = {
  buildInputProjectionV2
};
