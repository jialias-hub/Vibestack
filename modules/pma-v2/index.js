"use strict";

const { normalizeInput, applyExecutionRouteToNormalizedInput } = require("./normalize-request");
const { resolveExecutionRoute } = require("./resolve-pack-selection");
const { buildInputProjectionV2 } = require("./build-request-adaptation");
const { buildExecutionStrategyContext } = require("./build-execution-strategy-context");
const { buildAdmittedFactSnapshot } = require("./build-fact-admission-snapshot");
const {
  buildFactAdmissionSourceSummary
} = require("./build-fact-admission-source-snapshot");
const { buildPreparedRequestV2 } = require("./build-managed-request-v2");
const {
  compileGenerationObligationSummary
} = require("./compile-generation-obligation-summary");
const {
  compileValidationObligationSummary
} = require("./compile-validation-obligation-summary");
const {
  compileRuntimePolicySummary
} = require("./compile-runtime-policy-summary");
const {
  compileFactAvailabilitySummary
} = require("./compile-fact-availability-summary");
const {
  compileExpressionBoundarySummary
} = require("./compile-expression-boundary-summary");
const {
  compileRevisionConstraintSummary
} = require("./compile-repair-restriction-summary");
const {
  compileExecutionBudgetSummary
} = require("./compile-execution-profile-summary");
const {
  compileGenerationPlanSkeleton
} = require("./compile-generation-task-plan-skeleton");
const {
  normalizeFormalRuntimeInputs,
  resolvePackCompilationInput,
  applyPackCompilationToNormalizedInput
} = require("./compile-pack-runtime-inputs");

function prepareExecutionRequestV2(input = {}, options = {}) {
  const initialNormalizedInput = normalizeInput(input, options);
  const executionRoute = resolveExecutionRoute(initialNormalizedInput, options);
  const routeNormalizedInput = applyExecutionRouteToNormalizedInput(initialNormalizedInput, executionRoute);
  const packCompilation = resolvePackCompilationInput({
    normalizedInput: routeNormalizedInput,
    executionRoute,
    options
  });
  const normalizedInput = applyPackCompilationToNormalizedInput(routeNormalizedInput, packCompilation);
  const inputProjection = buildInputProjectionV2(normalizedInput, executionRoute, options);
  const executionStrategyContext = buildExecutionStrategyContext({
    normalizedInput,
    executionRoute,
    options
  });
  const admittedFactSnapshot = buildAdmittedFactSnapshot({
    normalizedInput,
    executionStrategyContext,
    options
  });
  const preparedRequestV2 = buildPreparedRequestV2({
    normalizedInput,
    executionRoute,
    inputProjection,
    executionStrategyContext,
    options
  });

  return {
    normalizedInput,
    executionRoute,
    inputProjection,
    executionStrategyContext,
    admittedFactSnapshot,
    preparedRequestV2
  };
}

function compileFactAdmissionSourceAvailabilitySummary(input = {}) {
  return compileFactAvailabilitySummary(input);
}

function compileGenerationTaskPlanSkeleton(input = {}) {
  const result = compileGenerationPlanSkeleton(input);
  return {
    ...result,
    generationTaskPlanSkeleton: result.generationPlanSkeleton
  };
}

module.exports = {
  prepareExecutionRequestV2,
  normalizeInput,
  resolveExecutionRoute,
  buildInputProjectionV2,
  buildExecutionStrategyContext,
  buildAdmittedFactSnapshot,
  buildFactAdmissionSourceSummary,
  buildPreparedRequestV2,
  normalizeFormalRuntimeInputs,
  resolvePackCompilationInput,
  compileGenerationObligationSummary,
  compileValidationObligationSummary,
  compileRuntimePolicySummary,
  compileFactAvailabilitySummary,
  compileFactAdmissionSourceAvailabilitySummary,
  compileExpressionBoundarySummary,
  compileRevisionConstraintSummary,
  compileExecutionBudgetSummary,
  compileGenerationPlanSkeleton,
  compileGenerationTaskPlanSkeleton
};
