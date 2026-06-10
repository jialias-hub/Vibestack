"use strict";

const { compactObject } = require("./local-utils");

const FACT_ADMISSION_SOURCE_SUMMARY_SCHEMA_VERSION = "tad_os_fact_admission_source_summary_v2";
const FACT_ADMISSION_SOURCE_SUMMARY_ROLE = "pma_v2_fact_admission_source_summary_builder";

function readFactArray(value) {
  return Array.isArray(value) ? value : [];
}

function countFactSources(factSources = [], prefix = "") {
  return factSources.filter((item) => typeof item === "string" && item.startsWith(`${prefix}:`)).length;
}

function classifyFactShape(facts = []) {
  const factTypes = new Set();
  let structuredFactCount = 0;

  for (const fact of facts) {
    const factType = String(fact?.factType || "").toLowerCase();
    if (factType) {
      factTypes.add(factType);
    }
    if (fact && typeof fact === "object" && !Array.isArray(fact) && Object.keys(fact).length > 0) {
      structuredFactCount += 1;
    }
  }

  return {
    uniqueFactTypeCount: factTypes.size,
    structuredFactCount
  };
}

function buildSourceSetId({
  sourceVersion = "unknown",
  sourceRef = "unknown",
  preferredFactSource = "none",
  admittedFactCount = 0,
  blockedFactCount = 0,
  providerFactCount = 0,
  sourceCount = 0
} = {}) {
  return [
    sourceVersion,
    sourceRef,
    preferredFactSource,
    admittedFactCount,
    blockedFactCount,
    providerFactCount,
    sourceCount
  ].join(":");
}

function buildFactAdmissionSourceSummary({
  admittedFactSnapshot = null,
  source = "pma-v2.build-fact-admission-source-summary"
} = {}) {
  const admittedFacts = readFactArray(admittedFactSnapshot?.admittedFacts);
  const blockedFacts = readFactArray(admittedFactSnapshot?.blockedFacts);
  const factSources = readFactArray(admittedFactSnapshot?.factSources);
  const preferredFactSource = typeof admittedFactSnapshot?.preferredFactSource === "string"
    && admittedFactSnapshot.preferredFactSource.trim().length > 0
    ? admittedFactSnapshot.preferredFactSource.trim()
    : null;
  const formalInputPresent = admittedFacts.length > 0
    || blockedFacts.length > 0
    || factSources.length > 0
    || preferredFactSource != null;
  const providerFactCount = countFactSources(factSources, "provider");
  const sourceRef = formalInputPresent ? "admittedFactSnapshot" : null;
  const sourceVersion = formalInputPresent
    ? (admittedFactSnapshot?.schemaVersion || "tad_os_fact_admission_snapshot_v2")
    : null;
  const sourceSetId = formalInputPresent
    ? buildSourceSetId({
      sourceVersion,
      sourceRef,
      preferredFactSource: preferredFactSource || "none",
      admittedFactCount: admittedFacts.length,
      blockedFactCount: blockedFacts.length,
      providerFactCount,
      sourceCount: factSources.length
    })
    : null;

  return compactObject({
    schemaVersion: FACT_ADMISSION_SOURCE_SUMMARY_SCHEMA_VERSION,
    compilerRole: FACT_ADMISSION_SOURCE_SUMMARY_ROLE,
    summarySource: "pma_v2",
    primaryFactAdmissionSourceSummarySource: "pma_v2",
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    sourceRef,
    sourceSetId,
    sourceVersion,
    preferredFactSource,
    admittedFactCount: admittedFacts.length,
    blockedFactCount: blockedFacts.length,
    factSourceCount: factSources.length,
    providerFactCount,
    shapeSummary: classifyFactShape([
      ...admittedFacts,
      ...blockedFacts
    ]),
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
  FACT_ADMISSION_SOURCE_SUMMARY_SCHEMA_VERSION,
  FACT_ADMISSION_SOURCE_SUMMARY_ROLE,
  buildFactAdmissionSourceSummary
};
