"use strict";

const { compactObject } = require("./local-utils");

const RUNTIME_POLICY_SUMMARY_SCHEMA_VERSION = "tad_os_runtime_policy_summary_v2";
const RUNTIME_POLICY_SUMMARY_COMPILER_ROLE = "pma_v2_runtime_policy_summary_compiler";
const RUNTIME_STRATEGY_PACK_IDENTITY_FIELDS = ["schemaVersion", "source", "policyId", "sourceSetId"];
const RUNTIME_STRATEGY_GROUP_NAMES = [
  "nodeStrategies",
  "guardrail",
  "delivery",
  "latency",
  "outputContract",
  "recovery"
];

function hasValues(value = null) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0);
}

function isPlainObject(value = null) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeNonEmptyString(value) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toPositiveNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function countItems(value = null) {
  return Array.isArray(value) ? value.length : 0;
}

function summarizePromptAssemblyPolicy(promptAssemblyPolicy = null) {
  if (!promptAssemblyPolicy || typeof promptAssemblyPolicy !== "object") {
    return null;
  }
  return compactObject({
    version: promptAssemblyPolicy.version || null,
    mode: promptAssemblyPolicy.mode || null,
    promptSourceMode: promptAssemblyPolicy.promptSourceMode || null,
    promptShape: promptAssemblyPolicy.promptShape || null
  });
}

function summarizeValidationPolicy(validationPolicy = null) {
  if (!validationPolicy || typeof validationPolicy !== "object") {
    return null;
  }
  return compactObject({
    version: validationPolicy.version || null,
    strictness: validationPolicy.strictness || null,
    blockingIssueTypeCount: Array.isArray(validationPolicy?.issuePolicy?.blockingIssueTypes)
      ? validationPolicy.issuePolicy.blockingIssueTypes.length
      : 0,
    softIssueTypeCount: Array.isArray(validationPolicy?.issuePolicy?.softIssueTypes)
      ? validationPolicy.issuePolicy.softIssueTypes.length
      : 0,
    repairableIssueTypeCount: Array.isArray(validationPolicy?.issuePolicy?.repairableIssueTypes)
      ? validationPolicy.issuePolicy.repairableIssueTypes.length
      : 0
  });
}

function summarizeRepairPolicy(repairPolicy = null) {
  if (!repairPolicy || typeof repairPolicy !== "object") {
    return null;
  }
  return compactObject({
    llmRepairAllowed: repairPolicy.llmRepairAllowed === true,
    declaredMode: repairPolicy.mode || repairPolicy.declaredMode || null,
    maxRounds: repairPolicy.maxRounds || null
  });
}

function summarizeFailurePolicy(failurePolicy = null) {
  if (!failurePolicy || typeof failurePolicy !== "object") {
    return null;
  }
  return compactObject({
    providerFailureSource: failurePolicy.providerFailureSource || null,
    emptyOutputSource: failurePolicy.emptyOutputSource || null,
    missingContractSource: failurePolicy.missingContractSource || null
  });
}

function summarizeFinisherPolicy(finisherPolicy = null) {
  if (!finisherPolicy || typeof finisherPolicy !== "object") {
    return null;
  }
  return compactObject({
    finisherSource: finisherPolicy.finisherSource || null,
    readinessSource: finisherPolicy.readinessSource || null
  });
}

function summarizeRuntimeStrategyNode(nodeStrategy = null) {
  if (!isPlainObject(nodeStrategy)) {
    return null;
  }

  return compactObject({
    mode: normalizeNonEmptyString(nodeStrategy.mode || nodeStrategy.executionMode),
    provider: normalizeNonEmptyString(nodeStrategy.provider),
    modelName: normalizeNonEmptyString(nodeStrategy.modelName),
    timeoutMs: toPositiveNumber(nodeStrategy.timeoutMs),
    maxTokens: toPositiveNumber(nodeStrategy.maxTokens),
    thinkingType: normalizeNonEmptyString(nodeStrategy.thinkingType || nodeStrategy.reasoningMode),
    outputMode: normalizeNonEmptyString(
      nodeStrategy.outputMode || nodeStrategy.structuredOutputMode || nodeStrategy.responseFormat
    )
  });
}

function summarizeRuntimeStrategyNodeGroup(nodeStrategies = null) {
  if (!isPlainObject(nodeStrategies)) {
    return null;
  }

  const summary = compactObject({
    firstDraft: summarizeRuntimeStrategyNode(nodeStrategies.firstDraft),
    draftCheck: summarizeRuntimeStrategyNode(nodeStrategies.draftCheck),
    repair: summarizeRuntimeStrategyNode(nodeStrategies.repair),
    finisher: summarizeRuntimeStrategyNode(nodeStrategies.finisher)
  });
  const configuredNodeCount = Object.keys(summary).length;

  return configuredNodeCount > 0
    ? compactObject({
      configuredNodeCount,
      ...summary
    })
    : null;
}

function summarizeRuntimeStrategyGuardrail(guardrail = null) {
  if (!isPlainObject(guardrail)) {
    return null;
  }

  return compactObject({
    mode: normalizeNonEmptyString(guardrail.mode),
    strictness: normalizeNonEmptyString(guardrail.strictness),
    blockOnFailure: guardrail.blockOnFailure === true,
    postFinisherCheckRequired: guardrail.postFinisherCheckRequired === true,
    blockingIssueTypeCount: countItems(
      guardrail.blockingIssueTypes || guardrail.blockingIssueClasses
    ),
    advisoryIssueTypeCount: countItems(
      guardrail.advisoryIssueTypes || guardrail.softIssueTypes || guardrail.softIssueClasses
    )
  });
}

function summarizeRuntimeStrategyDelivery(delivery = null) {
  if (!isPlainObject(delivery)) {
    return null;
  }

  return compactObject({
    mode: normalizeNonEmptyString(delivery.mode),
    finalReleaseMode: normalizeNonEmptyString(delivery.finalReleaseMode),
    returnDiagnostics: delivery.returnDiagnostics === true
  });
}

function summarizeRuntimeStrategyLatency(latency = null) {
  if (!isPlainObject(latency)) {
    return null;
  }

  return compactObject({
    profile: normalizeNonEmptyString(latency.profile),
    targetP95Ms: toPositiveNumber(latency.targetP95Ms),
    firstDraftBudgetMs: toPositiveNumber(latency.firstDraftBudgetMs),
    draftCheckBudgetMs: toPositiveNumber(latency.draftCheckBudgetMs || latency.validationBudgetMs),
    repairBudgetMs: toPositiveNumber(latency.repairBudgetMs || latency.syncRepairBudgetMs),
    finisherBudgetMs: toPositiveNumber(latency.finisherBudgetMs),
    maxTotalRuntimeMs: toPositiveNumber(latency.maxTotalRuntimeMs),
    maxRepairRounds: toPositiveNumber(latency.maxRepairRounds)
  });
}

function summarizeRuntimeStrategyOutputContract(outputContract = null) {
  if (!isPlainObject(outputContract)) {
    return null;
  }

  return compactObject({
    mode: normalizeNonEmptyString(outputContract.mode),
    strictStructuredOutput: outputContract.strictStructuredOutput === true || outputContract.strict === true,
    postFinisherValidationRequired: outputContract.postFinisherValidationRequired === true,
    requireTitle: outputContract.requireTitle === true,
    requireBody: outputContract.requireBody === true,
    allowMinimalRenderableDraft: outputContract.allowMinimalRenderableDraft === true
  });
}

function summarizeRuntimeStrategyRecovery(recovery = null) {
  if (!isPlainObject(recovery)) {
    return null;
  }

  return compactObject({
    mode: normalizeNonEmptyString(recovery.mode),
    onProviderFailure: normalizeNonEmptyString(recovery.onProviderFailure),
    onTimeout: normalizeNonEmptyString(recovery.onTimeout),
    onSchemaFailure: normalizeNonEmptyString(recovery.onSchemaFailure),
    maxRepairRounds: toPositiveNumber(recovery.maxRepairRounds)
  });
}

function summarizeRuntimeStrategyPack(runtimeStrategyPack = null) {
  if (!isPlainObject(runtimeStrategyPack)) {
    return null;
  }

  const nodeStrategiesSummary = summarizeRuntimeStrategyNodeGroup(runtimeStrategyPack.nodeStrategies);
  const guardrailSummary = summarizeRuntimeStrategyGuardrail(runtimeStrategyPack.guardrail);
  const deliverySummary = summarizeRuntimeStrategyDelivery(runtimeStrategyPack.delivery);
  const latencySummary = summarizeRuntimeStrategyLatency(runtimeStrategyPack.latency);
  const outputContractSummary = summarizeRuntimeStrategyOutputContract(runtimeStrategyPack.outputContract);
  const recoverySummary = summarizeRuntimeStrategyRecovery(runtimeStrategyPack.recovery);

  return compactObject({
    schemaVersion: normalizeNonEmptyString(runtimeStrategyPack.schemaVersion),
    source: normalizeNonEmptyString(runtimeStrategyPack.source),
    policyId: normalizeNonEmptyString(runtimeStrategyPack.policyId),
    sourceSetId: normalizeNonEmptyString(runtimeStrategyPack.sourceSetId),
    version: normalizeNonEmptyString(runtimeStrategyPack.version),
    nodeStrategiesSummary,
    guardrailSummary,
    deliverySummary,
    latencySummary,
    outputContractSummary,
    recoverySummary
  });
}

function hasCertifiedRuntimePolicyBlock(value = null, identityField = "policyId") {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  return typeof value.source === "string"
    && value.source.trim() === "pack_policy"
    && typeof value.schemaVersion === "string"
    && value.schemaVersion.trim().length > 0
    && typeof value.sourceSetId === "string"
    && value.sourceSetId.trim().length > 0
    && typeof value[identityField] === "string"
    && value[identityField].trim().length > 0;
}

function hasCertifiedRuntimeStrategyPack(runtimeStrategyPack = null) {
  if (!isPlainObject(runtimeStrategyPack)) {
    return false;
  }

  const summary = summarizeRuntimeStrategyPack(runtimeStrategyPack);
  const hasIdentity = RUNTIME_STRATEGY_PACK_IDENTITY_FIELDS.every((field) => {
    return normalizeNonEmptyString(summary?.[field]) !== null;
  });
  if (!hasIdentity) {
    return false;
  }

  return RUNTIME_STRATEGY_GROUP_NAMES.every((groupName) => hasValues(summary?.[`${groupName}Summary`]));
}

function hasCertifiedPolicyBlock(value = null) {
  return hasCertifiedRuntimePolicyBlock(value, "policyId");
}

function hasCertifiedDecisionBlock(value = null) {
  return hasCertifiedRuntimePolicyBlock(value, "decisionId");
}

function hasCertifiedFormalRuntimePolicySurface(policy = null) {
  return hasCertifiedRuntimeStrategyPack(policy?.runtimeStrategyPack);
}

function resolveRuntimePolicyMode(policy = null) {
  const runtimeStrategyPackPresent = isPlainObject(policy?.runtimeStrategyPack);
  const strategyPackReady = runtimeStrategyPackPresent
    ? hasCertifiedRuntimeStrategyPack(policy.runtimeStrategyPack)
    : false;
  return {
    preferredPolicyForm: "runtime_strategy_pack",
    formalInputPresent: hasCertifiedFormalRuntimePolicySurface(policy),
    strategyPackPresent: runtimeStrategyPackPresent,
    strategyPackReady
  };
}

function compileRuntimePolicySummary({
  packRuntimePolicy = null,
  packRuntimePolicyDiagnostics = null,
  authoritySource = null,
  source = "pma-v2.compile-runtime-policy-summary"
} = {}) {
  const policy = packRuntimePolicy && typeof packRuntimePolicy === "object"
    ? packRuntimePolicy
    : null;
  const diagnostics = packRuntimePolicyDiagnostics && typeof packRuntimePolicyDiagnostics === "object"
    ? packRuntimePolicyDiagnostics
    : null;
  const runtimePolicyMode = resolveRuntimePolicyMode(policy);
  const formalInputPresent = runtimePolicyMode.formalInputPresent;
  const promptAssemblyPolicySummary = summarizePromptAssemblyPolicy(policy?.promptAssemblyPolicy);
  const validationPolicySummary = summarizeValidationPolicy(policy?.validationPolicy);
  const repairPolicySummary = summarizeRepairPolicy(policy?.repairPolicy);
  const failurePolicySummary = summarizeFailurePolicy(policy?.failurePolicy);
  const finisherPolicySummary = summarizeFinisherPolicy(policy?.finisherPolicy);
  const runtimeStrategyPackSummary = summarizeRuntimeStrategyPack(policy?.runtimeStrategyPack);

  return compactObject({
    schemaVersion: RUNTIME_POLICY_SUMMARY_SCHEMA_VERSION,
    compilerRole: RUNTIME_POLICY_SUMMARY_COMPILER_ROLE,
    summarySource: "pma_v2",
    primaryRuntimePolicySummarySource: "pma_v2",
    formalInputPresent,
    formalInputStatus: formalInputPresent ? "ready" : "missing_formal_input",
    policySource: formalInputPresent
      ? (normalizeNonEmptyString(policy?.policySource) || normalizeNonEmptyString(policy?.runtimeStrategyPack?.source))
      : null,
    policyConsumers: formalInputPresent && Array.isArray(diagnostics?.policyConsumers)
      ? diagnostics.policyConsumers
      : null,
    admissionState: formalInputPresent ? (policy?.admissionState || null) : null,
    preferredPolicyForm: runtimePolicyMode.preferredPolicyForm,
    runtimeStrategyPackSummary,
    promptAssemblyPolicySummary,
    validationPolicySummary,
    repairPolicySummary,
    failurePolicySummary,
    finisherPolicySummary,
    authorityTrace: hasValues(authoritySource) ? authoritySource.authorityReadPathSummary || null : null,
    sourceTrace: {
      primary: "pma_v2",
      preferredPolicyForm: runtimePolicyMode.preferredPolicyForm
    },
    diagnostics: {
      source,
      policyDiagnosticsPresent: hasValues(diagnostics),
      runtimeStrategyPackPresent: runtimePolicyMode.strategyPackPresent === true,
      runtimeStrategyPackPreferred: true,
      runtimeStrategyPackReady: runtimePolicyMode.strategyPackReady === true,
      noBusinessSpecificCompilerBranch: true
    }
  });
}

module.exports = {
  RUNTIME_POLICY_SUMMARY_SCHEMA_VERSION,
  RUNTIME_POLICY_SUMMARY_COMPILER_ROLE,
  compileRuntimePolicySummary
};
