"use strict";

const { compactObject } = require("./local-utils");
const { buildNeutralContextProjection } = require("./build-neutral-context-projection");
const {
  buildFactAdmissionSourceSummary
} = require("./build-fact-admission-source-snapshot");
const {
  compileFactAvailabilitySummary
} = require("./compile-fact-availability-summary");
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

function normalizeFormalRuntimeValue(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return Object.keys(value).length > 0 ? value : null;
}

function readFormalRuntimeInputs(inputEnvelope = {}) {
  const formalRuntimeInputs = inputEnvelope.formalRuntimeInputs && typeof inputEnvelope.formalRuntimeInputs === "object"
    ? inputEnvelope.formalRuntimeInputs
    : {};

  return {
    generationObligations: normalizeFormalRuntimeValue(formalRuntimeInputs.generationObligations),
    validationObligations: normalizeFormalRuntimeValue(formalRuntimeInputs.validationObligations),
    factRequirements: normalizeFormalRuntimeValue(formalRuntimeInputs.factRequirements),
    packRuntimePolicy: normalizeFormalRuntimeValue(formalRuntimeInputs.packRuntimePolicy),
    packRuntimePolicyDiagnostics: normalizeFormalRuntimeValue(formalRuntimeInputs.packRuntimePolicyDiagnostics),
    factAdmissionSnapshot: normalizeFormalRuntimeValue(formalRuntimeInputs.factAdmissionSnapshot),
    expressionBoundaryContract: normalizeFormalRuntimeValue(formalRuntimeInputs.expressionBoundaryContract),
    repairRestrictionContract: normalizeFormalRuntimeValue(formalRuntimeInputs.repairRestrictionContract),
    executionProfile: normalizeFormalRuntimeValue(formalRuntimeInputs.executionProfile)
  };
}

function buildPreparedRequestV2({
  normalizedInput = {},
  executionRoute = null,
  inputProjection = null,
  executionStrategyContext = null
} = {}) {
  const formalRequestInput = normalizedInput.formalRequestInput || {};
  const formalRuntimeInputs = readFormalRuntimeInputs({
    formalRuntimeInputs: normalizedInput.formalRuntimeInputs || null
  });
  const neutralContextProjection = buildNeutralContextProjection({ normalizedInput, executionRoute });
  const routeRefs = compactObject({
    packVariantRef: normalizedInput.routeRefs?.packVariantRef
      || inputProjection?.packVariantRef
      || null,
    intentTargetRef: normalizedInput.routeRefs?.intentTargetRef
      || inputProjection?.intentTargetRef
      || null
  });
  const requestInputContract = normalizedInput.requestInputContract
    || inputProjection?.requestInputContract
    || formalRequestInput.requestInputContract
    || null;
  const inputSlots = normalizedInput.inputSlots
    || inputProjection?.inputSlots
    || formalRequestInput.inputSlots
    || null;
  const inputRefs = normalizedInput.inputRefs
    || inputProjection?.inputRefs
    || neutralContextProjection.requestInputs?.inputRefs
    || formalRequestInput.inputRefs
    || null;
  const admittedFactSnapshot = formalRuntimeInputs.factAdmissionSnapshot || null;
  const factAdmissionSourceSummary = admittedFactSnapshot
    ? buildFactAdmissionSourceSummary({
      admittedFactSnapshot
    })
    : null;
  const factAvailabilitySummary = admittedFactSnapshot
    ? compileFactAvailabilitySummary({
      admittedFactSnapshot,
      factAdmissionSourceSummary
    })
    : null;
  const generationObligationSummary = compileGenerationObligationSummary({
    generationObligations: formalRuntimeInputs.generationObligations
  });
  const validationObligationSummary = compileValidationObligationSummary({
    validationObligations: formalRuntimeInputs.validationObligations,
    generationObligations: formalRuntimeInputs.generationObligations
  });
  const runtimePolicySummary = compileRuntimePolicySummary({
    packRuntimePolicy: formalRuntimeInputs.packRuntimePolicy,
    packRuntimePolicyDiagnostics: formalRuntimeInputs.packRuntimePolicyDiagnostics,
    authoritySource: formalRuntimeInputs.packRuntimePolicyDiagnostics
  });
  const expressionBoundarySummary = compileExpressionBoundarySummary({
    expressionBoundaryContract: formalRuntimeInputs.expressionBoundaryContract
  });
  const revisionConstraintSummary = compileRevisionConstraintSummary({
    repairRestrictionContract: formalRuntimeInputs.repairRestrictionContract
  });
  const executionBudgetSummary = compileExecutionBudgetSummary({
    executionProfile: formalRuntimeInputs.executionProfile
  });
  const generationPlanSkeletonResult = compileGenerationPlanSkeleton({
    generationObligationSummary,
    validationObligationSummary,
    runtimePolicySummary,
    factAvailabilitySummary,
    expressionBoundarySummary,
    revisionConstraintSummary,
    executionBudgetSummary
  });
  const routeContext = inputProjection?.routeContext
    || normalizedInput.routeContext
    || neutralContextProjection.routeContext
    || null;

  return {
    schemaVersion: "tad_os_prepared_request_v2",
    requestId: normalizedInput.requestId || formalRequestInput.requestId || null,
    formalInputPresent: normalizedInput.formalInputPresent === true,
    formalInputStatus: normalizedInput.formalInputStatus || "missing_formal_input",
    packCompilationStatus: normalizedInput.packCompilationStatus || "missing_pack_compilation_input",
    packCompilationDiagnostics: normalizedInput.packCompilationDiagnostics || null,
    missingFormalInputs: normalizedInput.missingFormalInputs || [],
    invalidFormalInputs: normalizedInput.invalidFormalInputs || [],
    missingRouteInputs: normalizedInput.missingRouteInputs || [],
    invalidRouteInputs: normalizedInput.invalidRouteInputs || [],
    requestContext: {
      requestId: normalizedInput.requestId || formalRequestInput.requestId || null,
      executionRoute,
      inputProjection,
      executionStrategyContext,
      admittedFactSnapshot,
      generationObligations: formalRuntimeInputs.generationObligations,
      validationObligations: formalRuntimeInputs.validationObligations,
      factRequirements: formalRuntimeInputs.factRequirements,
      packRuntimePolicy: formalRuntimeInputs.packRuntimePolicy,
      packRuntimePolicyDiagnostics: formalRuntimeInputs.packRuntimePolicyDiagnostics,
      expressionBoundaryContract: formalRuntimeInputs.expressionBoundaryContract,
      repairRestrictionContract: formalRuntimeInputs.repairRestrictionContract,
      executionProfile: formalRuntimeInputs.executionProfile,
      generationObligationSummary,
      validationObligationSummary,
      runtimePolicySummary,
      factAdmissionSourceSummary,
      factAvailabilitySummary,
      expressionBoundarySummary,
      revisionConstraintSummary,
      executionBudgetSummary,
      generationPlanSkeleton: generationPlanSkeletonResult.generationPlanSkeleton,
      requestInputContract,
      inputSlots,
      inputRefs,
      packVariantRef: routeRefs?.packVariantRef || null,
      intentTargetRef: routeRefs?.intentTargetRef || null,
      routeContext
    },
    executionRoute,
    inputProjection,
    packId: executionRoute?.packId || normalizedInput.packId || null,
    requestInputContract,
    inputSlots,
    inputRefs,
    packVariantRef: routeRefs?.packVariantRef || null,
    intentTargetRef: routeRefs?.intentTargetRef || null,
    routeContext,
    packCompilationStatus: normalizedInput.packCompilationStatus || "missing_pack_compilation_input",
    packCompilationDiagnostics: normalizedInput.packCompilationDiagnostics || null,
    source: "pma-v2.build-prepared-request-v2"
  };
}

module.exports = {
  buildPreparedRequestV2
};
