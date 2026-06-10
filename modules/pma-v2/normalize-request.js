"use strict";

const { compactObject, isPlainObject } = require("./local-utils");
const { buildNeutralContextProjection } = require("./build-neutral-context-projection");
const {
  buildBaseFormalInputAssessment,
  buildRouteAssessment,
  mergeFormalStatuses
} = require("./formal-status");
const {
  normalizeRequestInputContract,
  normalizeInputSlots,
  normalizeInputRefs,
  buildRequestShape
} = require("./request-input-contract");

function normalizeSelectionIndex(value = null) {
  if (!Array.isArray(value)) {
    return null;
  }

  const candidates = value
    .filter((item) => isPlainObject(item))
    .map((item) => ({ ...item }));

  return candidates.length > 0 ? candidates : null;
}

function buildSanitizedFormalInput(input = {}, options = {}) {
  const requestInputContract = normalizeRequestInputContract(input);
  const inputSlots = normalizeInputSlots(input, requestInputContract);
  const inputRefs = normalizeInputRefs(input, requestInputContract);

  return compactObject({
    requestId: input.requestId || null,
    packId: input.packId || null,
    scenarioRef: input.scenarioRef || null,
    recipientProfileRef: input.recipientProfileRef || null,
    transportProfileRef: input.transportProfileRef || null,
    deliveryProfileRef: input.deliveryProfileRef || null,
    packVariantRef: input.packVariantRef || null,
    intentTargetRef: input.intentTargetRef || null,
    requestInputContract,
    inputSlots,
    inputRefs,
    selectionIndex: normalizeSelectionIndex(options.selectionIndex)
  });
}

function normalizeInput(input = {}, options = {}) {
  const formalRequestInput = buildSanitizedFormalInput(input, options);
  const baseFormalInputAssessment = buildBaseFormalInputAssessment({
    requestInputContract: formalRequestInput.requestInputContract,
    inputSlots: formalRequestInput.inputSlots,
    inputRefs: formalRequestInput.inputRefs
  });

  const normalizedInput = {
    schemaVersion: "tad_os_pma_v2_normalized_input_v2",
    requestId: input.requestId || null,
    packId: input.packId || null,
    requestShape: buildRequestShape(baseFormalInputAssessment),
    formalInputPresent: baseFormalInputAssessment.formalInputPresent,
    formalInputStatus: baseFormalInputAssessment.formalInputStatus,
    missingFormalInputs: baseFormalInputAssessment.missingFormalInputs,
    invalidFormalInputs: baseFormalInputAssessment.invalidFormalInputs,
    requestInputContract: formalRequestInput.requestInputContract || null,
    inputSlots: formalRequestInput.inputSlots || null,
    inputRefs: formalRequestInput.inputRefs || null,
    readyInputSlots: baseFormalInputAssessment.readyInputSlots,
    readyInputRefs: baseFormalInputAssessment.readyInputRefs,
    slotStates: baseFormalInputAssessment.slotStates,
    refStates: baseFormalInputAssessment.refStates,
    formalRequestInput,
    source: "pma-v2.normalize-input"
  };
  const neutralContextProjection = buildNeutralContextProjection({
    normalizedInput
  });

  return {
    ...normalizedInput,
    routeRefs: neutralContextProjection.routeRefs || null,
    routeContext: neutralContextProjection.routeContext || null,
    requestInputs: neutralContextProjection.requestInputs || null
  };
}

function applyExecutionRouteToNormalizedInput(normalizedInput = {}, executionRoute = {}) {
  const baseFormalInputAssessment = buildBaseFormalInputAssessment({
    requestInputContract: normalizedInput.requestInputContract || null,
    inputSlots: normalizedInput.inputSlots || null,
    inputRefs: normalizedInput.inputRefs || null
  });
  const routeAssessment = buildRouteAssessment(executionRoute);
  const formalInputStatus = mergeFormalStatuses({
    baseFormalInputStatus: baseFormalInputAssessment.formalInputStatus,
    routeStatus: routeAssessment.routeStatus
  });
  const nextNormalizedInput = {
    ...normalizedInput,
    requestShape: buildRequestShape(baseFormalInputAssessment),
    formalInputPresent: formalInputStatus === "ready",
    formalInputStatus,
    missingFormalInputs: baseFormalInputAssessment.missingFormalInputs,
    invalidFormalInputs: baseFormalInputAssessment.invalidFormalInputs,
    missingRouteInputs: routeAssessment.missingRouteInputs,
    invalidRouteInputs: routeAssessment.invalidRouteInputs,
    requestInputContract: normalizedInput.requestInputContract || null,
    inputSlots: normalizedInput.inputSlots || null,
    inputRefs: normalizedInput.inputRefs || null,
    readyInputSlots: baseFormalInputAssessment.readyInputSlots,
    readyInputRefs: baseFormalInputAssessment.readyInputRefs,
    slotStates: baseFormalInputAssessment.slotStates,
    refStates: baseFormalInputAssessment.refStates
  };
  const neutralContextProjection = buildNeutralContextProjection({
    normalizedInput: nextNormalizedInput,
    executionRoute
  });

  return {
    ...nextNormalizedInput,
    routeRefs: neutralContextProjection.routeRefs || null,
    routeContext: neutralContextProjection.routeContext || null,
    requestInputs: neutralContextProjection.requestInputs || null
  };
}

module.exports = {
  normalizeInput,
  applyExecutionRouteToNormalizedInput
};
