"use strict";

const { compactObject, isPlainObject } = require("./local-utils");

const FORMAL_RUNTIME_INPUT_FIELDS = [
  "generationObligations",
  "validationObligations",
  "factRequirements",
  "packRuntimePolicy",
  "packRuntimePolicyDiagnostics",
  "factAdmissionSnapshot",
  "expressionBoundaryContract",
  "repairRestrictionContract",
  "executionProfile"
];
const FORBIDDEN_TOP_LEVEL_FORMAL_RUNTIME_INPUT_FIELDS = [
  "conditionalObligationPolicy"
];

function normalizeFormalRuntimeValue(value = null) {
  if (!isPlainObject(value)) {
    return null;
  }

  return Object.keys(value).length > 0 ? value : null;
}

function normalizeFormalRuntimeInputs(value = null) {
  if (!isPlainObject(value)) {
    return null;
  }

  const normalized = compactObject(FORMAL_RUNTIME_INPUT_FIELDS.reduce((result, fieldName) => {
    result[fieldName] = normalizeFormalRuntimeValue(value[fieldName]);
    return result;
  }, {}));

  return Object.keys(normalized).length > 0 ? normalized : null;
}

function listForbiddenTopLevelFormalRuntimeInputFields(value = null) {
  if (!isPlainObject(value)) {
    return [];
  }

  return FORBIDDEN_TOP_LEVEL_FORMAL_RUNTIME_INPUT_FIELDS.filter((fieldName) => (
    Object.prototype.hasOwnProperty.call(value, fieldName)
  ));
}

function callConfiguredProvider(provider, methodNames = [], payload = {}) {
  if (typeof provider === "function") {
    return provider(payload);
  }

  if (!isPlainObject(provider)) {
    return null;
  }

  const methodName = methodNames.find((name) => typeof provider[name] === "function");
  return methodName ? provider[methodName](payload) : null;
}

function readResolver(options = {}) {
  return options.packResolver || options.formalPackResolver || null;
}

function readCompiler(options = {}) {
  return options.packCompiler || options.formalRuntimeInputCompiler || null;
}

function isPromiseLike(value) {
  return Boolean(value && typeof value.then === "function");
}

function resolvePackCompilationInput({
  normalizedInput = {},
  executionRoute = {},
  options = {}
} = {}) {
  const packResolver = readResolver(options);
  const packCompiler = readCompiler(options);
  if (executionRoute.routeStatus !== "resolved") {
    return {
      status: "route_not_ready_for_pack_compilation",
      source: "pma_v2.explicit_pack_compilation",
      formalRuntimeInputs: null,
      diagnostics: {
        inputMode: "explicit_pack_compilation",
        routeStatus: executionRoute.routeStatus || "route_not_attempted"
      }
    };
  }

  const missingCapabilities = [
    packResolver ? null : "packResolver",
    packCompiler ? null : "packCompiler"
  ].filter(Boolean);

  if (missingCapabilities.length > 0) {
    return {
      status: "missing_pack_compilation_input",
      source: "pma_v2.explicit_pack_compilation",
      formalRuntimeInputs: null,
      diagnostics: {
        inputMode: "explicit_pack_compilation",
        missingCapabilities
      }
    };
  }

  const payload = {
    normalizedInput,
    executionRoute,
    routeInputs: executionRoute.routeInputs || null,
    selectedRouteCandidate: executionRoute.selectedRouteCandidate || null,
    packId: executionRoute.packId || null,
    scenarioRef: executionRoute.scenarioRef || null,
    recipientProfileRef: executionRoute.recipientProfileRef || null,
    transportProfileRef: executionRoute.transportProfileRef || null,
    deliveryProfileRef: executionRoute.deliveryProfileRef || null
  };
  const resolvedPack = callConfiguredProvider(
    packResolver,
    ["resolvePack", "resolve", "loadPack"],
    payload
  );

  if (isPromiseLike(resolvedPack)) {
    return {
      status: "invalid_pack_compilation_output",
      source: "pma_v2.explicit_pack_compilation",
      formalRuntimeInputs: null,
      diagnostics: {
        inputMode: "explicit_pack_compilation",
        reason: "promise_result_not_supported"
      }
    };
  }

  const resolverFormalRuntimeInputs = normalizeFormalRuntimeInputs(
    resolvedPack?.formalRuntimeInputs || resolvedPack?.runtimeInputs || null
  );

  if (resolverFormalRuntimeInputs) {
    return {
      status: "invalid_pack_resolution",
      source: "pma_v2.explicit_pack_compilation",
      formalRuntimeInputs: null,
      diagnostics: {
        inputMode: "explicit_pack_compilation",
        reason: "resolver_must_not_provide_formal_runtime_inputs",
        resolverUsed: true,
        compilerUsed: false
      }
    };
  }

  const resolvedPackId = resolvedPack?.packId || resolvedPack?.packRef || null;
  const resolvedScenarioRef = resolvedPack?.scenarioRef || null;
  const resolvedRecipientProfileRef = resolvedPack?.recipientProfileRef || null;
  const resolvedTransportProfileRef = resolvedPack?.transportProfileRef || null;
  const resolvedDeliveryProfileRef = resolvedPack?.deliveryProfileRef || null;
  const packOwnershipMismatch = (resolvedPackId && resolvedPackId !== executionRoute.packId)
    || (resolvedScenarioRef && resolvedScenarioRef !== executionRoute.scenarioRef)
    || (resolvedRecipientProfileRef && resolvedRecipientProfileRef !== executionRoute.recipientProfileRef)
    || (resolvedTransportProfileRef && resolvedTransportProfileRef !== executionRoute.transportProfileRef)
    || (resolvedDeliveryProfileRef && resolvedDeliveryProfileRef !== executionRoute.deliveryProfileRef);
  if (!isPlainObject(resolvedPack) || packOwnershipMismatch) {
    return {
      status: "invalid_pack_resolution",
      source: "pma_v2.explicit_pack_compilation",
      formalRuntimeInputs: null,
      diagnostics: {
        inputMode: "explicit_pack_compilation",
        reason: !isPlainObject(resolvedPack)
          ? "resolver_returned_no_pack"
          : "resolver_route_ownership_mismatch",
        resolverUsed: true,
        compilerUsed: false,
        routePackId: executionRoute.packId || null,
        resolvedPackId,
        routeScenarioRef: executionRoute.scenarioRef || null,
        resolvedScenarioRef,
        routeRecipientProfileRef: executionRoute.recipientProfileRef || null,
        resolvedRecipientProfileRef,
        routeTransportProfileRef: executionRoute.transportProfileRef || null,
        resolvedTransportProfileRef,
        routeDeliveryProfileRef: executionRoute.deliveryProfileRef || null,
        resolvedDeliveryProfileRef
      }
    };
  }

  const compiled = callConfiguredProvider(
    packCompiler,
    ["compileFormalRuntimeInputs", "compileRuntimeInputs", "compile"],
    {
      ...payload,
      resolvedPack: isPlainObject(resolvedPack) ? resolvedPack : null
    }
  );

  if (isPromiseLike(compiled)) {
    return {
      status: "invalid_pack_compilation_output",
      source: "pma_v2.explicit_pack_compilation",
      formalRuntimeInputs: null,
      diagnostics: {
        inputMode: "explicit_pack_compilation",
        reason: "promise_result_not_supported"
      }
    };
  }

  const rawCompiledFormalRuntimeInputs = isPlainObject(compiled?.formalRuntimeInputs)
    ? compiled.formalRuntimeInputs
    : (isPlainObject(compiled?.runtimeInputs)
      ? compiled.runtimeInputs
      : (isPlainObject(compiled) ? compiled : null));
  const forbiddenTopLevelFields = listForbiddenTopLevelFormalRuntimeInputFields(rawCompiledFormalRuntimeInputs);
  if (forbiddenTopLevelFields.length > 0) {
    return {
      status: "invalid_pack_compilation_output",
      source: "pma_v2.explicit_pack_compilation",
      formalRuntimeInputs: null,
      diagnostics: {
        inputMode: "explicit_pack_compilation",
        reason: "forbidden_top_level_formal_runtime_input_field",
        forbiddenTopLevelFields
      }
    };
  }

  const compiledFormalRuntimeInputs = normalizeFormalRuntimeInputs(
    compiled?.formalRuntimeInputs || compiled?.runtimeInputs || compiled || null
  );

  if (!compiledFormalRuntimeInputs) {
    return {
      status: "invalid_pack_compilation_output",
      source: "pma_v2.explicit_pack_compilation",
      formalRuntimeInputs: null,
      diagnostics: {
        inputMode: "explicit_pack_compilation",
        resolverUsed: Boolean(packResolver),
        compilerUsed: true
      }
    };
  }

  return {
    status: "ready",
    source: "pack_compiler_formal_runtime_inputs",
    formalRuntimeInputs: compiledFormalRuntimeInputs,
    diagnostics: {
      inputMode: "explicit_pack_compilation",
      resolverUsed: Boolean(packResolver),
      compilerUsed: true
    }
  };
}

function applyPackCompilationToNormalizedInput(normalizedInput = {}, packCompilation = {}) {
  const formalRuntimeInputs = normalizeFormalRuntimeInputs(packCompilation.formalRuntimeInputs);
  const packCompilationStatus = packCompilation.status || "missing_pack_compilation_input";
  const formalInputStatus = normalizedInput.formalInputStatus === "ready" && packCompilationStatus !== "ready"
    ? packCompilationStatus
    : normalizedInput.formalInputStatus;

  return {
    ...normalizedInput,
    formalInputPresent: formalInputStatus === "ready",
    formalInputStatus,
    packCompilationStatus,
    packCompilationDiagnostics: packCompilation.diagnostics || null,
    formalRuntimeInputs
  };
}

module.exports = {
  FORMAL_RUNTIME_INPUT_FIELDS,
  FORBIDDEN_TOP_LEVEL_FORMAL_RUNTIME_INPUT_FIELDS,
  normalizeFormalRuntimeInputs,
  listForbiddenTopLevelFormalRuntimeInputFields,
  resolvePackCompilationInput,
  applyPackCompilationToNormalizedInput
};
