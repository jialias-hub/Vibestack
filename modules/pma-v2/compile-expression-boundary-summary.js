"use strict";

const { compactObject } = require("./local-utils");

const EXPRESSION_BOUNDARY_SUMMARY_SCHEMA_VERSION = "tad_os_expression_boundary_summary_v2";
const EXPRESSION_BOUNDARY_SUMMARY_COMPILER_ROLE = "pma_v2_expression_boundary_summary_compiler";

function hasValues(value = null) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0);
}

function summarizeAudienceBoundary(audienceBoundary = null) {
  if (!audienceBoundary || typeof audienceBoundary !== "object") {
    return null;
  }
  return compactObject({
    allowedHelpTargetCount: Array.isArray(audienceBoundary.allowedHelpTargets)
      ? audienceBoundary.allowedHelpTargets.length
      : 0,
    forbiddenResponsibilityTransferCount: Array.isArray(audienceBoundary.forbiddenResponsibilityTransfers)
      ? audienceBoundary.forbiddenResponsibilityTransfers.length
      : 0
  });
}

function summarizeEmptyOutputProtection(emptyOutputProtectionPolicy = null) {
  if (!emptyOutputProtectionPolicy || typeof emptyOutputProtectionPolicy !== "object") {
    return null;
  }
  return compactObject({
    minBodyChars: emptyOutputProtectionPolicy?.minimumRetainableBodyLimit?.minBodyChars || null,
    minNonEmptySentences: emptyOutputProtectionPolicy?.minimumRetainableBodyLimit?.minNonEmptySentences || null,
    forbidFullBlankOnRepair: emptyOutputProtectionPolicy.forbidFullBlankOnRepair === true
  });
}

function isMeaningfulExpressionBoundaryContract(contract = null) {
  if (!contract || typeof contract !== "object" || Array.isArray(contract)) {
    return false;
  }

  const audienceBoundary = contract.audienceBoundaryContract;
  const emptyOutputProtectionPolicy = contract.emptyOutputProtectionPolicy;
  return Boolean(
    (audienceBoundary && typeof audienceBoundary === "object" && !Array.isArray(audienceBoundary) && (
      (Array.isArray(audienceBoundary.allowedHelpTargets) && audienceBoundary.allowedHelpTargets.length > 0)
      || (Array.isArray(audienceBoundary.forbiddenResponsibilityTransfers) && audienceBoundary.forbiddenResponsibilityTransfers.length > 0)
    ))
    || (emptyOutputProtectionPolicy && typeof emptyOutputProtectionPolicy === "object" && !Array.isArray(emptyOutputProtectionPolicy) && (
      emptyOutputProtectionPolicy?.minimumRetainableBodyLimit?.minBodyChars != null
      || emptyOutputProtectionPolicy?.minimumRetainableBodyLimit?.minNonEmptySentences != null
      || emptyOutputProtectionPolicy.forbidFullBlankOnRepair === true
    ))
    || (hasValues(contract.issueRouteMatrix) && Object.keys(contract.issueRouteMatrix).length > 0)
  );
}

function compileExpressionBoundarySummary({
  expressionBoundaryContract = null,
  source = "pma-v2.compile-expression-boundary-summary"
} = {}) {
  const contract = expressionBoundaryContract && typeof expressionBoundaryContract === "object"
    ? expressionBoundaryContract
    : null;
  const formalInputPresent = isMeaningfulExpressionBoundaryContract(contract);

  return compactObject({
    schemaVersion: EXPRESSION_BOUNDARY_SUMMARY_SCHEMA_VERSION,
    compilerRole: EXPRESSION_BOUNDARY_SUMMARY_COMPILER_ROLE,
    summarySource: "pma_v2",
    primaryExpressionBoundarySummarySource: "pma_v2",
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    audienceBoundarySummary: summarizeAudienceBoundary(contract?.audienceBoundaryContract || null),
    emptyOutputProtectionSummary: summarizeEmptyOutputProtection(contract?.emptyOutputProtectionPolicy || null),
    issueRouteMatrixSummary: compactObject({
      issueTypeCount: contract?.issueRouteMatrix && typeof contract.issueRouteMatrix === "object"
        ? Object.keys(contract.issueRouteMatrix).length
        : 0
    }),
    sourceTrace: {
      primary: "pma_v2"
    },
    diagnostics: {
      source,
      noBusinessSpecificCompilerBranch: true
    }
  });
}

module.exports = {
  EXPRESSION_BOUNDARY_SUMMARY_SCHEMA_VERSION,
  EXPRESSION_BOUNDARY_SUMMARY_COMPILER_ROLE,
  compileExpressionBoundarySummary
};
