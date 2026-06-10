"use strict";

const { normalizeFormalToken, readFormalToken, summarizeReadyTokens } = require("./formal-token");
const { compactObject, isPlainObject } = require("./local-utils");
const { OWNED_SUMMARY_FIELD_NAMES } = require("./pma-v2-constants");

function isReservedSummaryField(name) {
  return OWNED_SUMMARY_FIELD_NAMES.includes(name);
}

function normalizeInputDefinition(name, definition = {}, requiredWhenDeclared = false) {
  if (typeof name !== "string" || name.trim().length === 0) {
    return null;
  }

  const normalizedName = name.trim();
  if (isReservedSummaryField(normalizedName)) {
    return null;
  }

  const normalizedDefinition = isPlainObject(definition) ? definition : {};

  return compactObject({
    name: normalizedName,
    required: normalizedDefinition.required === true || requiredWhenDeclared === true,
    semanticKey: normalizeFormalToken(normalizedDefinition.semanticKey),
    sourceType: normalizeFormalToken(normalizedDefinition.sourceType),
    sourcePath: normalizeFormalToken(normalizedDefinition.sourcePath),
    valueType: normalizeFormalToken(normalizedDefinition.valueType)
  });
}

function normalizeDefinitionCollection(collection = null) {
  if (Array.isArray(collection)) {
    return collection.reduce((result, item) => {
      if (typeof item === "string") {
        const normalized = normalizeInputDefinition(item);
        if (normalized) {
          result[normalized.name] = normalized;
        }
        return result;
      }

      if (!isPlainObject(item)) {
        return result;
      }

      const normalized = normalizeInputDefinition(item.name, item, item.required === true);
      if (normalized) {
        result[normalized.name] = normalized;
      }
      return result;
    }, {});
  }

  if (isPlainObject(collection)) {
    return Object.entries(collection).reduce((result, [name, definition]) => {
      const normalized = normalizeInputDefinition(name, definition, definition?.required === true);
      if (normalized) {
        result[normalized.name] = normalized;
      }
      return result;
    }, {});
  }

  return {};
}

function normalizeRequestInputContract(input = {}) {
  const source = isPlainObject(input.requestInputContract) ? input.requestInputContract : null;
  if (!source) {
    return null;
  }

  return {
    schemaVersion: normalizeFormalToken(source.schemaVersion) || "tad_os_pma_v2_request_input_contract_v2",
    contractSource: normalizeFormalToken(source.contractSource) || "request_input_contract",
    inputSlots: normalizeDefinitionCollection(source.inputSlots || source.slots || null),
    inputRefs: normalizeDefinitionCollection(source.inputRefs || source.refs || null)
  };
}

function normalizeSlotValue(value) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value === "string") {
    return normalizeFormalToken(value);
  }

  if (Array.isArray(value)) {
    return value.length > 0 ? value.slice() : null;
  }

  if (isPlainObject(value)) {
    return Object.keys(value).length > 0 ? { ...value } : null;
  }

  return value;
}

function normalizeInputSlots(input = {}, requestInputContract = null) {
  const source = isPlainObject(input.inputSlots) ? input.inputSlots : {};
  const definitions = requestInputContract?.inputSlots || {};
  const normalized = Object.entries(source).reduce((result, [name, value]) => {
    if (!definitions[name] || isReservedSummaryField(name)) {
      return result;
    }

    const normalizedValue = normalizeSlotValue(value);
    if (normalizedValue === null) {
      return result;
    }

    result[name] = normalizedValue;
    return result;
  }, {});

  return Object.keys(normalized).length > 0 ? normalized : null;
}

function normalizeInputRefs(input = {}, requestInputContract = null) {
  const source = isPlainObject(input.inputRefs) ? input.inputRefs : {};
  const definitions = requestInputContract?.inputRefs || {};
  const normalized = Object.entries(source).reduce((result, [name, value]) => {
    if (!definitions[name] || isReservedSummaryField(name)) {
      return result;
    }

    const normalizedValue = normalizeFormalToken(value);
    if (!normalizedValue) {
      return result;
    }

    result[name] = normalizedValue;
    return result;
  }, {});

  return Object.keys(normalized).length > 0 ? normalized : null;
}

function isSlotValuePresent(value) {
  if (value === null || value === undefined) {
    return false;
  }

  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  if (Array.isArray(value)) {
    return value.length > 0;
  }

  if (isPlainObject(value)) {
    return Object.keys(value).length > 0;
  }

  return true;
}

function buildMissingContractAssessment() {
  return {
    contractPresent: false,
    formalInputPresent: false,
    formalInputStatus: "missing_formal_input",
    missingFormalInputs: ["requestInputContract"],
    invalidFormalInputs: [],
    slotStates: {},
    refStates: {},
    readyInputSlots: {},
    readyInputRefs: {},
    requiredSlotCount: 0,
    optionalSlotCount: 0,
    requiredRefCount: 0,
    optionalRefCount: 0
  };
}

function buildRequestInputAssessment({
  requestInputContract = null,
  inputSlots = null,
  inputRefs = null
} = {}) {
  if (!isPlainObject(requestInputContract)) {
    return buildMissingContractAssessment();
  }

  const slotDefinitions = requestInputContract.inputSlots || {};
  const refDefinitions = requestInputContract.inputRefs || {};
  const normalizedInputSlots = isPlainObject(inputSlots) ? inputSlots : {};
  const normalizedInputRefs = isPlainObject(inputRefs) ? inputRefs : {};
  const slotStates = {};
  const refStates = {};
  const missingFormalInputs = [];
  const invalidFormalInputs = [];

  Object.values(slotDefinitions).forEach((definition) => {
    const value = normalizedInputSlots[definition.name];
    const state = isSlotValuePresent(value) ? "ready" : "missing";
    slotStates[definition.name] = {
      fieldName: definition.name,
      value: state === "ready" ? value : null,
      state,
      required: definition.required === true,
      semanticKey: definition.semanticKey || null,
      sourcePath: definition.sourcePath || null
    };

    if (definition.required === true && state !== "ready") {
      missingFormalInputs.push(definition.name);
    }
  });

  Object.values(refDefinitions).forEach((definition) => {
    const refState = readFormalToken(normalizedInputRefs, definition.name);
    refStates[definition.name] = {
      ...refState,
      required: definition.required === true,
      semanticKey: definition.semanticKey || null,
      sourcePath: definition.sourcePath || null
    };

    if (definition.required !== true) {
      return;
    }

    if (refState.state === "missing") {
      missingFormalInputs.push(definition.name);
    }

    if (refState.state === "invalid") {
      invalidFormalInputs.push(definition.name);
    }
  });

  const formalInputStatus = invalidFormalInputs.length > 0
    ? "invalid_formal_input"
    : (missingFormalInputs.length > 0 ? "missing_formal_input" : "ready");

  return {
    contractPresent: true,
    formalInputPresent: formalInputStatus === "ready",
    formalInputStatus,
    missingFormalInputs,
    invalidFormalInputs,
    slotStates,
    refStates,
    readyInputSlots: Object.keys(slotStates).reduce((result, name) => {
      if (slotStates[name]?.state === "ready") {
        result[name] = slotStates[name].value;
      }
      return result;
    }, {}),
    readyInputRefs: summarizeReadyTokens(Object.keys(refStates), refStates),
    requiredSlotCount: Object.values(slotDefinitions).filter((definition) => definition.required === true).length,
    optionalSlotCount: Object.values(slotDefinitions).filter((definition) => definition.required !== true).length,
    requiredRefCount: Object.values(refDefinitions).filter((definition) => definition.required === true).length,
    optionalRefCount: Object.values(refDefinitions).filter((definition) => definition.required !== true).length
  };
}

function findInputDefinitionBySemanticKey(definitions = {}, semanticKey, preferredNames = []) {
  const normalizedSemanticKey = normalizeFormalToken(semanticKey);
  if (normalizedSemanticKey) {
    const matched = Object.values(definitions).find((definition) => definition.semanticKey === normalizedSemanticKey);
    if (matched) {
      return matched;
    }
  }

  return preferredNames
    .map((name) => definitions[name])
    .find(Boolean) || null;
}

function resolveReadyInputSlotValue({
  requestInputContract = null,
  readyInputSlots = null
} = {}, semanticKey, preferredNames = []) {
  const definition = findInputDefinitionBySemanticKey(
    requestInputContract?.inputSlots || {},
    semanticKey,
    preferredNames
  );
  if (!definition) {
    return null;
  }

  return isPlainObject(readyInputSlots) || Array.isArray(readyInputSlots)
    ? readyInputSlots[definition.name] ?? null
    : null;
}

function resolveReadyInputRefValue({
  requestInputContract = null,
  readyInputRefs = null
} = {}, semanticKey, preferredNames = []) {
  const definition = findInputDefinitionBySemanticKey(
    requestInputContract?.inputRefs || {},
    semanticKey,
    preferredNames
  );
  if (!definition) {
    return null;
  }

  return isPlainObject(readyInputRefs) ? readyInputRefs[definition.name] || null : null;
}

function buildRequestShape(assessment = {}) {
  return compactObject({
    contractPresent: assessment.contractPresent === true,
    declaredSlotCount: Object.keys(assessment.slotStates || {}).length,
    declaredRefCount: Object.keys(assessment.refStates || {}).length,
    requiredSlotCount: assessment.requiredSlotCount || 0,
    requiredRefCount: assessment.requiredRefCount || 0,
    readySlotCount: Object.keys(assessment.readyInputSlots || {}).length,
    readyRefCount: Object.keys(assessment.readyInputRefs || {}).length
  });
}

module.exports = {
  isPlainObject,
  normalizeRequestInputContract,
  normalizeInputSlots,
  normalizeInputRefs,
  buildRequestInputAssessment,
  findInputDefinitionBySemanticKey,
  resolveReadyInputSlotValue,
  resolveReadyInputRefValue,
  buildRequestShape
};
