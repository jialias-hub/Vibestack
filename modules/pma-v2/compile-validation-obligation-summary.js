"use strict";

const { compactObject } = require("./local-utils");
const { compileGenerationObligationSummary } = require("./compile-generation-obligation-summary");

const VALIDATION_OBLIGATION_SUMMARY_SCHEMA_VERSION = "tad_os_validation_obligation_summary_v2";
const VALIDATION_OBLIGATION_SUMMARY_COMPILER_ROLE = "pma_v2_validation_obligation_summary_compiler";

function isMeaningfulValidationObligations(obligations = null) {
  if (!obligations || typeof obligations !== "object" || Array.isArray(obligations)) {
    return false;
  }

  return Boolean(
    (Array.isArray(obligations.requiredPointIds) && obligations.requiredPointIds.length > 0)
    || (Array.isArray(obligations.optionalPointIds) && obligations.optionalPointIds.length > 0)
    || (Array.isArray(obligations.blockingIssueTypes) && obligations.blockingIssueTypes.length > 0)
    || Number(obligations.formatRequirementCount || 0) > 0
    || Number(obligations.forbiddenRuleCount || 0) > 0
  );
}

function compileValidationObligationSummary({
  validationObligations = null,
  generationObligations = null,
  source = "pma-v2.compile-validation-obligation-summary"
} = {}) {
  const obligations = validationObligations && typeof validationObligations === "object"
    ? validationObligations
    : null;
  const generationSummary = compileGenerationObligationSummary({
    generationObligations,
    source
  });
  const blockingIssueTypes = Array.isArray(obligations?.blockingIssueTypes)
    ? obligations.blockingIssueTypes
    : [];
  const formalInputPresent = isMeaningfulValidationObligations(obligations);

  return compactObject({
    schemaVersion: VALIDATION_OBLIGATION_SUMMARY_SCHEMA_VERSION,
    compilerRole: VALIDATION_OBLIGATION_SUMMARY_COMPILER_ROLE,
    summarySource: "pma_v2",
    primaryValidationObligationSummarySource: "pma_v2",
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    sourceRef: obligations?.source?.sourceRef || null,
    sourceSetId: obligations?.source?.sourceSetId || null,
    sourceVersion: obligations?.source?.version || null,
    requiredPointIdCount: Array.isArray(obligations?.requiredPointIds)
      ? obligations.requiredPointIds.length
      : 0,
    optionalPointIdCount: Array.isArray(obligations?.optionalPointIds)
      ? obligations.optionalPointIds.length
      : 0,
    blockingIssueTypeCount: blockingIssueTypes.length,
    formatRequirementCount: obligations?.formatRequirementCount || 0,
    forbiddenRuleCount: obligations?.forbiddenRuleCount || 0,
    generationAlignment: {
      generationSummarySource: generationSummary?.primaryGenerationObligationSummarySource || null,
      generationSourceRef: generationSummary?.sourceRef || null,
      generationSourceSetId: generationSummary?.sourceSetId || null,
      sameSourceSetId: Boolean(
        obligations?.source?.sourceSetId
        && generationSummary?.sourceSetId
        && obligations.source.sourceSetId === generationSummary.sourceSetId
      )
    },
    sourceTrace: {
      primary: "pma_v2"
    },
    diagnostics: {
      source,
      blockingIssueTypeInputSource: formalInputPresent ? "validationObligations" : "missing_formal_input",
      noBusinessSpecificCompilerBranch: true
    }
  });
}

module.exports = {
  VALIDATION_OBLIGATION_SUMMARY_SCHEMA_VERSION,
  VALIDATION_OBLIGATION_SUMMARY_COMPILER_ROLE,
  compileValidationObligationSummary
};
