"use strict";

const { compactObject } = require("./local-utils");

const REVISION_CONSTRAINT_SUMMARY_SCHEMA_VERSION = "tad_os_revision_constraint_summary_v2";
const REVISION_CONSTRAINT_SUMMARY_COMPILER_ROLE = "pma_v2_revision_constraint_summary_compiler";

function summarizePatchPolicy(contract = null) {
  if (!contract || typeof contract !== "object") {
    return null;
  }
  return compactObject({
    allowedPatchOperationCount: Array.isArray(contract.allowedPatchOperations)
      ? contract.allowedPatchOperations.length
      : 0,
    forbiddenPatchOperationCount: Array.isArray(contract.forbiddenPatchOperations)
      ? contract.forbiddenPatchOperations.length
      : 0,
    allowedHelpTargetCount: Array.isArray(contract.allowedHelpTargets)
      ? contract.allowedHelpTargets.length
      : 0,
    forbiddenResponsibilityTransferCount: Array.isArray(contract.forbiddenResponsibilityTransfers)
      ? contract.forbiddenResponsibilityTransfers.length
      : 0
  });
}

function isMeaningfulRepairRestrictionContract(contract = null) {
  if (!contract || typeof contract !== "object" || Array.isArray(contract)) {
    return false;
  }

  return Boolean(
    typeof contract.patchScope === "string" && contract.patchScope.trim().length > 0
    || typeof contract.repairContractCoverageStatus === "string" && contract.repairContractCoverageStatus.trim().length > 0
    || contract.preserveOpening === true
    || contract.preserveClosure === true
    || contract.forbidWholeRewrite === true
    || contract.forbidSummaryCompression === true
    || (Array.isArray(contract.allowedPatchOperations) && contract.allowedPatchOperations.length > 0)
    || (Array.isArray(contract.forbiddenPatchOperations) && contract.forbiddenPatchOperations.length > 0)
    || (Array.isArray(contract.allowedHelpTargets) && contract.allowedHelpTargets.length > 0)
    || (Array.isArray(contract.forbiddenResponsibilityTransfers) && contract.forbiddenResponsibilityTransfers.length > 0)
  );
}

function compileRevisionConstraintSummary({
  repairRestrictionContract = null,
  source = "pma-v2.compile-revision-constraint-summary"
} = {}) {
  const contract = repairRestrictionContract && typeof repairRestrictionContract === "object"
    ? repairRestrictionContract
    : null;
  const formalInputPresent = isMeaningfulRepairRestrictionContract(contract);

  return compactObject({
    schemaVersion: REVISION_CONSTRAINT_SUMMARY_SCHEMA_VERSION,
    compilerRole: REVISION_CONSTRAINT_SUMMARY_COMPILER_ROLE,
    summarySource: "pma_v2",
    primaryRevisionConstraintSummarySource: "pma_v2",
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    patchScope: contract?.patchScope || null,
    repairContractCoverageStatus: contract?.repairContractCoverageStatus || null,
    preserveOpening: contract?.preserveOpening === true,
    preserveClosure: contract?.preserveClosure === true,
    forbidWholeRewrite: contract?.forbidWholeRewrite === true,
    forbidSummaryCompression: contract?.forbidSummaryCompression === true,
    patchOperationSummary: summarizePatchPolicy(contract),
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
  REVISION_CONSTRAINT_SUMMARY_SCHEMA_VERSION,
  REVISION_CONSTRAINT_SUMMARY_COMPILER_ROLE,
  compileRevisionConstraintSummary
};
