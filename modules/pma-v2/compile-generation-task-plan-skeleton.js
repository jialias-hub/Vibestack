"use strict";

const { compactObject } = require("./local-utils");

const GENERATION_PLAN_SKELETON_SCHEMA_VERSION = "tad_os_generation_plan_skeleton_v2";
const GENERATION_PLAN_SKELETON_COMPILER_ROLE = "pma_v2_generation_plan_skeleton_compiler";
const REQUIRED_READY_SUMMARY_NAMES = [
  "generationObligationSummary",
  "validationObligationSummary",
  "runtimePolicySummary"
];

function isReadySummary(summary = null) {
  return Boolean(
    summary
    && typeof summary === "object"
    && !Array.isArray(summary)
    && summary.formalInputPresent === true
    && summary.formalInputStatus === "ready"
  );
}

function buildSkeletonBody({
  generationObligationSummary = null,
  validationObligationSummary = null,
  runtimePolicySummary = null,
  factAvailabilitySummary = null,
  expressionBoundarySummary = null,
  revisionConstraintSummary = null,
  executionBudgetSummary = null
} = {}) {
  const readyGenerationSummary = isReadySummary(generationObligationSummary) ? generationObligationSummary : null;
  const readyValidationSummary = isReadySummary(validationObligationSummary) ? validationObligationSummary : null;
  const readyRuntimeSummary = isReadySummary(runtimePolicySummary) ? runtimePolicySummary : null;
  const readyFactAvailabilitySummary = isReadySummary(factAvailabilitySummary) ? factAvailabilitySummary : null;
  const readyExpressionSummary = isReadySummary(expressionBoundarySummary) ? expressionBoundarySummary : null;
  const readyRevisionSummary = isReadySummary(revisionConstraintSummary) ? revisionConstraintSummary : null;
  const readyExecutionSummary = isReadySummary(executionBudgetSummary) ? executionBudgetSummary : null;

  return compactObject({
    openingRequirement: readyGenerationSummary?.openingRequirement || null,
    closureRequirement: readyGenerationSummary?.closureRequirement || null,
    outputContract: readyGenerationSummary?.outputContract || null,
    promptAssemblyPolicySummary: readyRuntimeSummary?.promptAssemblyPolicySummary || null,
    validationPolicySummary: readyRuntimeSummary?.validationPolicySummary || null,
    factAvailabilitySummary: readyFactAvailabilitySummary,
    expressionBoundarySummary: readyExpressionSummary,
    revisionConstraintSummary: readyRevisionSummary,
    executionBudgetSummary: readyExecutionSummary,
    generationPointCount: readyGenerationSummary?.requiredCorePointCount || 0,
    validationPointCount: readyValidationSummary?.requiredPointIdCount || 0
  });
}

function hasRequiredReadySummaries(summarySet = {}) {
  return REQUIRED_READY_SUMMARY_NAMES.every((summaryName) => isReadySummary(summarySet[summaryName]));
}

function compileGenerationPlanSkeleton({
  generationObligationSummary = null,
  validationObligationSummary = null,
  runtimePolicySummary = null,
  factAvailabilitySummary = null,
  expressionBoundarySummary = null,
  revisionConstraintSummary = null,
  executionBudgetSummary = null,
  source = "pma-v2.compile-generation-plan-skeleton"
} = {}) {
  const formalInputPresent = hasRequiredReadySummaries({
    generationObligationSummary,
    validationObligationSummary,
    runtimePolicySummary,
    factAvailabilitySummary,
    expressionBoundarySummary,
    revisionConstraintSummary,
    executionBudgetSummary
  });

  const generationPlanSkeleton = compactObject({
    schemaVersion: GENERATION_PLAN_SKELETON_SCHEMA_VERSION,
    compilerRole: GENERATION_PLAN_SKELETON_COMPILER_ROLE,
    summarySource: "pma_v2",
    primaryGenerationPlanSkeletonSource: "pma_v2",
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    routeContext: null,
    body: buildSkeletonBody({
      generationObligationSummary,
      validationObligationSummary,
      runtimePolicySummary,
      factAvailabilitySummary,
      expressionBoundarySummary,
      revisionConstraintSummary,
      executionBudgetSummary
    }),
    sourceTrace: {
      primary: "pma_v2"
    },
    diagnostics: {
      source,
      noBusinessSpecificCompilerBranch: true
    }
  });

  return {
    generationPlanSkeleton,
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input"
  };
}

module.exports = {
  GENERATION_PLAN_SKELETON_SCHEMA_VERSION,
  GENERATION_PLAN_SKELETON_COMPILER_ROLE,
  compileGenerationPlanSkeleton
};
