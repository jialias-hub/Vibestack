"use strict";

function buildAdmittedFactSnapshot({ normalizedInput = {} } = {}) {
  const existing = normalizedInput.formalRuntimeInputs?.factAdmissionSnapshot || {};
  const admittedFacts = Array.isArray(existing.admittedFacts) ? existing.admittedFacts : [];
  const blockedFacts = Array.isArray(existing.blockedFacts) ? existing.blockedFacts : [];
  const factSources = Array.isArray(existing.factSources) ? existing.factSources : [];
  const preferredFactSource = typeof existing.preferredFactSource === "string" && existing.preferredFactSource.trim().length > 0
    ? existing.preferredFactSource
    : null;
  const formalInputPresent = admittedFacts.length > 0
    || blockedFacts.length > 0
    || factSources.length > 0
    || preferredFactSource != null;

  return {
    schemaVersion: "tad_os_fact_admission_snapshot_v2",
    requestId: normalizedInput.requestId || null,
    admittedFacts,
    blockedFacts,
    factSources,
    preferredFactSource,
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    decisionSource: "pma-v2.build-admitted-fact-snapshot"
  };
}

module.exports = {
  buildAdmittedFactSnapshot
};
