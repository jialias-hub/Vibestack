"use strict";

const { compactObject } = require("./local-utils");

const EXECUTION_BUDGET_SUMMARY_SCHEMA_VERSION = "tad_os_execution_budget_summary_v2";
const EXECUTION_BUDGET_SUMMARY_COMPILER_ROLE = "pma_v2_execution_budget_summary_compiler";

function summarizeNodeProfile(profile = null) {
  if (!profile || typeof profile !== "object") {
    return null;
  }
  return compactObject({
    profileMode: profile.profileMode || null,
    outputContractPresent: Boolean(profile.outputContract),
    obligationContractPresent: Boolean(profile.obligationContract),
    repairScopePresent: Boolean(profile.repairScope),
    finalizationPolicyPresent: Boolean(profile.finisherPolicy)
  });
}

function isMeaningfulNodeProfile(profile = null) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    return false;
  }

  return Boolean(
    (typeof profile.profileMode === "string" && profile.profileMode.trim().length > 0)
    || (profile.outputContract && typeof profile.outputContract === "object" && !Array.isArray(profile.outputContract) && Object.keys(profile.outputContract).length > 0)
    || (profile.obligationContract && typeof profile.obligationContract === "object" && !Array.isArray(profile.obligationContract) && Object.keys(profile.obligationContract).length > 0)
    || (profile.repairScope && ((typeof profile.repairScope === "string" && profile.repairScope.trim().length > 0) || (typeof profile.repairScope === "object" && !Array.isArray(profile.repairScope) && Object.keys(profile.repairScope).length > 0)))
    || (profile.finisherPolicy && typeof profile.finisherPolicy === "object" && !Array.isArray(profile.finisherPolicy) && Object.keys(profile.finisherPolicy).length > 0)
  );
}

function isMeaningfulExecutionProfile(profile = null) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    return false;
  }

  return Boolean(
    (typeof profile.profileMode === "string" && profile.profileMode.trim().length > 0)
    || isMeaningfulNodeProfile(profile.firstDraftProfile)
    || isMeaningfulNodeProfile(profile.draftCheckProfile)
    || isMeaningfulNodeProfile(profile.repairProfile)
    || isMeaningfulNodeProfile(profile.finisherProfile)
  );
}

function compileExecutionBudgetSummary({
  executionProfile = null,
  source = "pma-v2.compile-execution-budget-summary"
} = {}) {
  const profile = executionProfile && typeof executionProfile === "object"
    ? executionProfile
    : null;
  const formalInputPresent = isMeaningfulExecutionProfile(profile);

  return compactObject({
    schemaVersion: EXECUTION_BUDGET_SUMMARY_SCHEMA_VERSION,
    compilerRole: EXECUTION_BUDGET_SUMMARY_COMPILER_ROLE,
    summarySource: "pma_v2",
    primaryExecutionBudgetSummarySource: "pma_v2",
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    profileMode: profile?.profileMode || null,
    firstDraftProfileSummary: summarizeNodeProfile(profile?.firstDraftProfile || null),
    draftCheckProfileSummary: summarizeNodeProfile(profile?.draftCheckProfile || null),
    repairProfileSummary: summarizeNodeProfile(profile?.repairProfile || null),
    finisherProfileSummary: summarizeNodeProfile(profile?.finisherProfile || null),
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
  EXECUTION_BUDGET_SUMMARY_SCHEMA_VERSION,
  EXECUTION_BUDGET_SUMMARY_COMPILER_ROLE,
  compileExecutionBudgetSummary
};
