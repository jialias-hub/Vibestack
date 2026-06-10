"use strict";

const { compactObject, isPlainObject } = require("./local-utils");
const { readFormalToken, summarizeReadyTokens } = require("./formal-token");
const { OPTIONAL_ROUTE_REF_FIELDS } = require("./pma-v2-constants");

function buildRouteRefs({
  normalizedInput = {},
  executionRoute = {}
} = {}) {
  const formalRequestInput = normalizedInput.formalRequestInput || {};
  const refTokens = {
    packVariantRef: readFormalToken(formalRequestInput, "packVariantRef"),
    intentTargetRef: readFormalToken(formalRequestInput, "intentTargetRef")
  };

  return compactObject({
    ...summarizeReadyTokens(OPTIONAL_ROUTE_REF_FIELDS, refTokens),
    packVariantRef: executionRoute?.packVariantRef || refTokens.packVariantRef.value || null,
    intentTargetRef: executionRoute?.intentTargetRef || refTokens.intentTargetRef.value || null
  });
}

function buildRouteRefDiagnostics(formalRequestInput = {}) {
  const refTokens = {
    packVariantRef: readFormalToken(formalRequestInput, "packVariantRef"),
    intentTargetRef: readFormalToken(formalRequestInput, "intentTargetRef")
  };

  const readyRefFields = OPTIONAL_ROUTE_REF_FIELDS.filter(
    (fieldName) => refTokens[fieldName]?.state === "ready"
  );
  const invalidRefFields = OPTIONAL_ROUTE_REF_FIELDS.filter(
    (fieldName) => refTokens[fieldName]?.state === "invalid"
  );

  return compactObject({
    sourceType: "formal_route_input",
    sourcePath: "formalRequestInput",
    readyRefFields,
    invalidRefFields
  });
}

function buildRequestInputProjection(normalizedInput = {}) {
  const requestInputContract = normalizedInput.requestInputContract || null;
  const inputSlots = isPlainObject(normalizedInput.inputSlots) ? normalizedInput.inputSlots : {};
  const inputRefs = isPlainObject(normalizedInput.inputRefs) ? normalizedInput.inputRefs : {};
  const slotStates = normalizedInput.slotStates || {};
  const refStates = normalizedInput.refStates || {};
  const readySlotNames = Object.keys(slotStates).filter((fieldName) => slotStates[fieldName]?.state === "ready");
  const missingRequiredSlotNames = Object.keys(slotStates).filter(
    (fieldName) => slotStates[fieldName]?.required === true && slotStates[fieldName]?.state !== "ready"
  );
  const readyRefNames = Object.keys(refStates).filter((fieldName) => refStates[fieldName]?.state === "ready");
  const invalidRefNames = Object.keys(refStates).filter((fieldName) => refStates[fieldName]?.state === "invalid");
  const missingRequiredRefNames = Object.keys(refStates).filter(
    (fieldName) => refStates[fieldName]?.required === true && refStates[fieldName]?.state === "missing"
  );

  return compactObject({
    requestInputContract,
    inputSlots: Object.keys(inputSlots).length > 0 ? inputSlots : null,
    inputRefs: Object.keys(inputRefs).length > 0 ? inputRefs : null,
    readyInputSlots: Object.keys(normalizedInput.readyInputSlots || {}).length > 0
      ? normalizedInput.readyInputSlots
      : null,
    readyInputRefs: Object.keys(normalizedInput.readyInputRefs || {}).length > 0
      ? normalizedInput.readyInputRefs
      : null,
    requestShape: normalizedInput.requestShape || null,
    requestInputSlotDiagnostics: {
      sourceType: "request_input_slots",
      sourcePath: "inputSlots",
      readySlotNames,
      missingRequiredSlotNames
    },
    requestInputRefDiagnostics: {
      sourceType: "request_input_refs",
      sourcePath: "inputRefs",
      readyRefFields: readyRefNames,
      invalidRefFields: invalidRefNames,
      missingRequiredRefFields: missingRequiredRefNames
    }
  });
}

function buildRouteContext({
  normalizedInput = {},
  executionRoute = {},
  routeRefs = {},
  requestInputs = {}
} = {}) {
  const routeStatus = executionRoute?.routeStatus || "route_not_attempted";
  const routeResolved = routeStatus === "resolved";

  return compactObject({
    routeSource: executionRoute?.routeSource || "pma_v2.formal_route",
    routeStatus,
    selectedPackRef: routeResolved
      ? (executionRoute?.packRef || executionRoute?.packId || null)
      : null,
    selectedScenarioRef: routeResolved
      ? (executionRoute?.scenarioRef || null)
      : null,
    recipientProfileRef: executionRoute?.recipientProfileRef || null,
    transportProfileRef: executionRoute?.transportProfileRef || null,
    deliveryProfileRef: executionRoute?.deliveryProfileRef || null,
    routeInputs: executionRoute?.routeInputs || null,
    routeDiagnostics: executionRoute?.routeDiagnostics || null,
    routeRefDiagnostics: buildRouteRefDiagnostics(normalizedInput.formalRequestInput || {}),
    requestInputSlotDiagnostics: requestInputs.requestInputSlotDiagnostics || null,
    requestInputRefDiagnostics: requestInputs.requestInputRefDiagnostics || null,
    ...routeRefs
  });
}

function buildNeutralContextProjection({
  normalizedInput = {},
  executionRoute = {}
} = {}) {
  const routeRefs = buildRouteRefs({
    normalizedInput,
    executionRoute
  });
  const requestInputs = buildRequestInputProjection(normalizedInput);
  const routeContext = buildRouteContext({
    normalizedInput,
    executionRoute,
    routeRefs,
    requestInputs
  });

  return {
    routeRefs,
    routeContext,
    requestInputs
  };
}

module.exports = {
  buildRouteRefs,
  buildRouteContext,
  buildNeutralContextProjection
};
