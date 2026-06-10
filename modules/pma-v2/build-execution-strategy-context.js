"use strict";

const { compactObject } = require("./local-utils");
const { buildNeutralContextProjection } = require("./build-neutral-context-projection");

function buildExecutionStrategyContext({ normalizedInput = {}, executionRoute = {} } = {}) {
  const neutralContextProjection = buildNeutralContextProjection({
    normalizedInput,
    executionRoute
  });

  return compactObject({
    schemaVersion: "tad_os_execution_strategy_context_v2",
    requestId: normalizedInput.requestId || null,
    packId: executionRoute.packId || null,
    packRef: executionRoute.packRef || null,
    scenarioRef: executionRoute.scenarioRef || null,
    routeStatus: executionRoute.routeStatus || null,
    requestInputContract: normalizedInput.requestInputContract || neutralContextProjection.requestInputs?.requestInputContract || null,
    inputSlots: normalizedInput.inputSlots || neutralContextProjection.requestInputs?.inputSlots || null,
    inputRefs: normalizedInput.inputRefs || neutralContextProjection.requestInputs?.inputRefs || null,
    packVariantRef: neutralContextProjection.routeRefs?.packVariantRef || null,
    intentTargetRef: neutralContextProjection.routeRefs?.intentTargetRef || null,
    routeContext: neutralContextProjection.routeContext || null,
    formalInputPresent: normalizedInput.formalInputPresent === true,
    formalInputStatus: normalizedInput.formalInputStatus || "missing_formal_input",
    packCompilationStatus: normalizedInput.packCompilationStatus || "missing_pack_compilation_input",
    packCompilationDiagnostics: normalizedInput.packCompilationDiagnostics || null,
    missingFormalInputs: normalizedInput.missingFormalInputs || [],
    invalidFormalInputs: normalizedInput.invalidFormalInputs || [],
    missingRouteInputs: normalizedInput.missingRouteInputs || [],
    invalidRouteInputs: normalizedInput.invalidRouteInputs || [],
    transportProfileRef: executionRoute.transportProfileRef || null,
    deliveryProfileRef: executionRoute.deliveryProfileRef || null,
    contextSource: "pma-v2.build-execution-strategy-context"
  });
}

module.exports = {
  buildExecutionStrategyContext
};
