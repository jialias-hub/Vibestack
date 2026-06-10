"use strict";

const { compactObject } = require("./local-utils");
const { buildFactAdmissionSourceSummary } = require("./build-fact-admission-source-snapshot");

const FACT_AVAILABILITY_SUMMARY_SCHEMA_VERSION = "tad_os_fact_availability_summary_v2";
const FACT_AVAILABILITY_SUMMARY_COMPILER_ROLE = "pma_v2_fact_availability_summary_compiler";

function compileFactAvailabilitySummary({
  admittedFactSnapshot = null,
  factAdmissionSourceSummary = null,
  source = "pma-v2.compile-fact-availability-summary"
} = {}) {
  const sourceSummary = factAdmissionSourceSummary
    || buildFactAdmissionSourceSummary({
      admittedFactSnapshot,
      source
    });
  const formalInputPresent = sourceSummary?.formalInputPresent === true;

  return compactObject({
    schemaVersion: FACT_AVAILABILITY_SUMMARY_SCHEMA_VERSION,
    compilerRole: FACT_AVAILABILITY_SUMMARY_COMPILER_ROLE,
    summarySource: "pma_v2",
    primaryFactAvailabilitySummarySource: "pma_v2",
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    sourceRef: sourceSummary?.sourceRef || null,
    sourceSetId: sourceSummary?.sourceSetId || null,
    sourceVersion: sourceSummary?.sourceVersion || null,
    preferredFactSource: sourceSummary?.preferredFactSource || null,
    admittedFactCount: sourceSummary?.admittedFactCount || 0,
    blockedFactCount: sourceSummary?.blockedFactCount || 0,
    providerFactCount: sourceSummary?.providerFactCount || 0,
    factSourceCount: sourceSummary?.factSourceCount || 0,
    shapeSummary: sourceSummary?.shapeSummary || null,
    factAdmissionSourceSummary: sourceSummary || null,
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
  FACT_AVAILABILITY_SUMMARY_SCHEMA_VERSION,
  FACT_AVAILABILITY_SUMMARY_COMPILER_ROLE,
  compileFactAvailabilitySummary
};
