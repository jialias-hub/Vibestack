"use strict";

const { compactObject } = require("./local-utils");

const GENERATION_OBLIGATION_SUMMARY_SCHEMA_VERSION = "tad_os_generation_obligation_summary_v2";
const GENERATION_OBLIGATION_SUMMARY_COMPILER_ROLE = "pma_v2_generation_obligation_summary_compiler";

function isMeaningfulGenerationObligations(obligations = null) {
  if (!obligations || typeof obligations !== "object" || Array.isArray(obligations)) {
    return false;
  }

  return Boolean(
    (Array.isArray(obligations.requiredCorePoints) && obligations.requiredCorePoints.length > 0)
    || (Array.isArray(obligations.optionalSupportPoints) && obligations.optionalSupportPoints.length > 0)
    || (Array.isArray(obligations.mergeablePointGroups) && obligations.mergeablePointGroups.length > 0)
    || obligations.maxActionClusters != null
    || obligations.openingRequirement != null
    || obligations.closureRequirement != null
    || (obligations.outputContract && typeof obligations.outputContract === "object" && !Array.isArray(obligations.outputContract) && Object.keys(obligations.outputContract).length > 0)
  );
}

function compileGenerationObligationSummary({
  generationObligations = null,
  source = "pma-v2.compile-generation-obligation-summary"
} = {}) {
  const obligations = generationObligations && typeof generationObligations === "object"
    ? generationObligations
    : null;
  const formalInputPresent = isMeaningfulGenerationObligations(obligations);

  return compactObject({
    schemaVersion: GENERATION_OBLIGATION_SUMMARY_SCHEMA_VERSION,
    compilerRole: GENERATION_OBLIGATION_SUMMARY_COMPILER_ROLE,
    summarySource: "pma_v2",
    primaryGenerationObligationSummarySource: "pma_v2",
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    sourceRef: obligations?.source?.sourceRef || null,
    sourceSetId: obligations?.source?.sourceSetId || null,
    sourceVersion: obligations?.source?.version || null,
    requiredCorePointCount: Array.isArray(obligations?.requiredCorePoints)
      ? obligations.requiredCorePoints.length
      : 0,
    optionalSupportPointCount: Array.isArray(obligations?.optionalSupportPoints)
      ? obligations.optionalSupportPoints.length
      : 0,
    mergeablePointGroupCount: Array.isArray(obligations?.mergeablePointGroups)
      ? obligations.mergeablePointGroups.length
      : 0,
    maxActionClusters: obligations?.maxActionClusters || null,
    openingRequirement: obligations?.openingRequirement || null,
    closureRequirement: obligations?.closureRequirement || null,
    outputContract: obligations?.outputContract || null,
    shapeDiagnostics: obligations?.shapeDiagnostics || null,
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
  GENERATION_OBLIGATION_SUMMARY_SCHEMA_VERSION,
  GENERATION_OBLIGATION_SUMMARY_COMPILER_ROLE,
  compileGenerationObligationSummary
};
