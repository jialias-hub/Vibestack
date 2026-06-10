"use strict";

function buildFormalPolicyConsumers(policySource = "unknown") {
  return Object.fromEntries(
    ["pma", "rnc", "tr", "checker", "repair", "finisher"].map((name) => [name, policySource])
  );
}

function pickFormalPolicyVersion(runtimeExecutionBundleV2 = null) {
  return runtimeExecutionBundleV2?.firstDraftCard?.runtimeStrategyPack?.schemaVersion
    || runtimeExecutionBundleV2?.draftCheckCard?.runtimeStrategyPack?.schemaVersion
    || runtimeExecutionBundleV2?.repairCard?.runtimeStrategyPack?.schemaVersion
    || runtimeExecutionBundleV2?.finisherCard?.runtimeStrategyPack?.schemaVersion
    || null;
}

function buildFormalPolicySourceSummary(runtimeExecutionBundleV2 = null) {
  return {
    runtimeStrategyPack: runtimeExecutionBundleV2?.firstDraftCard?.runtimeStrategyPack?.source
      || runtimeExecutionBundleV2?.draftCheckCard?.runtimeStrategyPack?.source
      || runtimeExecutionBundleV2?.repairCard?.runtimeStrategyPack?.source
      || runtimeExecutionBundleV2?.finisherCard?.runtimeStrategyPack?.source
      || null
  };
}

function buildFormalPolicyReadPaths(runtimeExecutionBundleV2 = null) {
  return [
    runtimeExecutionBundleV2?.firstDraftCard?.runtimeStrategyPack ? "runtimeExecutionBundleV2.firstDraftCard.runtimeStrategyPack" : null,
    runtimeExecutionBundleV2?.draftCheckCard?.runtimeStrategyPack ? "runtimeExecutionBundleV2.draftCheckCard.runtimeStrategyPack" : null,
    runtimeExecutionBundleV2?.repairCard?.runtimeStrategyPack ? "runtimeExecutionBundleV2.repairCard.runtimeStrategyPack" : null,
    runtimeExecutionBundleV2?.finisherCard?.runtimeStrategyPack ? "runtimeExecutionBundleV2.finisherCard.runtimeStrategyPack" : null
  ].filter(Boolean);
}

function buildFormalPackRuntimePolicyDiagnostics(runtimeExecutionBundleV2 = null) {
  const policySourceSummary = buildFormalPolicySourceSummary(runtimeExecutionBundleV2);
  const hasFormalPolicy = policySourceSummary.runtimeStrategyPack === "pack_policy";
  const policySource = hasFormalPolicy ? "pack_policy" : "missing_formal_policy";

  return {
    packRuntimePolicyVersion: pickFormalPolicyVersion(runtimeExecutionBundleV2),
    policySource,
    policyAdmissionState: hasFormalPolicy ? "ready" : "missing",
    packPolicyMissing: !hasFormalPolicy,
    policyMissingReason: hasFormalPolicy ? null : "runtime_execution_bundle_v2_main_chain_policy_missing",
    policyConsumers: buildFormalPolicyConsumers(policySource),
    primaryAuthoritySource: hasFormalPolicy ? "runtime_execution_bundle_v2_cards" : null,
    authorityReadMode: hasFormalPolicy ? "node_card_policy_projection" : null,
    authorityReadPathSummary: hasFormalPolicy ? buildFormalPolicyReadPaths(runtimeExecutionBundleV2) : [],
    mainChainRuntimePolicySummaryPresent: hasFormalPolicy,
    source: "tr-v2.runtime-diagnostics.formal-policy"
  };
}

function buildRuntimeDiagnostics({
  runtimeExecutionBundleV2 = null,
  nodeResults = null
} = {}) {
  const formalBundle = runtimeExecutionBundleV2 || null;
  const formalBundleSummary = formalBundle?.bundleSummary || null;
  const firstDraftCard = formalBundle?.firstDraftCard || null;
  const firstDraftPromptContract = nodeResults?.firstDraft?.promptContract || null;
  const firstDraftPromptPayloadSummary = nodeResults?.firstDraft?.promptPayloadSummary || null;
  const firstDraftDiagnosticsPayloadSummary = nodeResults?.firstDraft?.diagnosticsPayloadSummary || null;
  const firstDraftModelMessageSummary = nodeResults?.firstDraft?.modelMessageSummary || null;
  const nodeStatuses = {
    firstDraft: nodeResults?.firstDraft?.status || null,
    draftCheck: nodeResults?.draftCheck?.status || null,
    repair: nodeResults?.repair?.status || null,
    finisher: nodeResults?.finisher?.status || null,
    postFinisherCheck: nodeResults?.postFinisherCheck?.status || null
  };

  return {
    schemaVersion: "tad_os_tr_v2_runtime_diagnostics_v3",
    bundlePresent: Boolean(formalBundleSummary?.bundlePresent),
    cardPresence: {
      firstDraftCardPresent: Boolean(formalBundle?.firstDraftCard),
      draftCheckCardPresent: Boolean(formalBundle?.draftCheckCard),
      repairCardPresent: Boolean(formalBundle?.repairCard),
      finisherCardPresent: Boolean(formalBundle?.finisherCard)
    },
    nodeStatuses,
    serializedSize: formalBundleSummary?.serializedSize || 0,
    formalMainline: {
      bundlePresent: Boolean(formalBundleSummary?.bundlePresent),
      serializedSize: formalBundleSummary?.serializedSize || 0,
      cardPresence: {
        firstDraftCardPresent: Boolean(formalBundle?.firstDraftCard),
        draftCheckCardPresent: Boolean(formalBundle?.draftCheckCard),
        repairCardPresent: Boolean(formalBundle?.repairCard),
        finisherCardPresent: Boolean(formalBundle?.finisherCard)
      },
      nodeStatuses,
      packRuntimePolicyDiagnostics: buildFormalPackRuntimePolicyDiagnostics(runtimeExecutionBundleV2),
      compareSummary: {
        selectedPackRefs: {
          activeContextRef: formalBundle?.activeContextRef || null,
          packSelectionRef: firstDraftCard?.packSelectionRef || null,
          requestAdaptationRef: firstDraftCard?.requestAdaptationRef || null
        },
        promptContractSummary: nodeResults?.firstDraft?.promptContractSummary || null,
        modelFacingPayloadSummary: firstDraftPromptPayloadSummary,
        modelMessageSummary: firstDraftModelMessageSummary,
        diagnosticsPayloadSummary: firstDraftDiagnosticsPayloadSummary,
        repairDecision: nodeResults?.repair?.repairDecision || null,
        deliveryDecision: nodeResults?.finisher?.deliveryDecision || null,
        factAdmissionSummary: {
          requiredFactCount: Array.isArray(firstDraftCard?.factRequirements?.requiredFactIds)
            ? firstDraftCard.factRequirements.requiredFactIds.length
            : 0,
          admittedFactCount: Array.isArray(firstDraftCard?.admittedFacts?.admittedFacts)
            ? firstDraftCard.admittedFacts.admittedFacts.length
            : 0
        },
        messageAudienceProjectionSummary: firstDraftModelMessageSummary?.messageAudienceProjectionSummary || null,
        messageClosureProjectionSummary: firstDraftModelMessageSummary?.messageClosureProjectionSummary || null,
        messageRequiredObligationStrengthSummary:
          firstDraftModelMessageSummary?.messageRequiredObligationStrengthSummary || null,
        messageConstraintStrengthDelta: firstDraftModelMessageSummary?.messageConstraintStrengthDelta || null
      }
    },
    source: "tr-v2.runtime-diagnostics"
  };
}

module.exports = {
  buildRuntimeDiagnostics
};
