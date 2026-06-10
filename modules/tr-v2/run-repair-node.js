"use strict";

const {
  hasReadyStructuredOutputContract,
  validateStructuredOutputContract
} = require("./structured-output-contract-validator");
const { normalizeDraftText } = require("./local-utils");

function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "string") {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function isPromiseLike(value) {
  return Boolean(value) && typeof value.then === "function";
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function normalizeComparableText(value = "") {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim()
    : value;
}

function normalizeComparableValue(value) {
  if (typeof value === "string") {
    return normalizeComparableText(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeComparableValue(item));
  }

  if (!isPlainObject(value)) {
    return value;
  }

  return Object.keys(value)
    .sort()
    .reduce((result, key) => {
      result[key] = normalizeComparableValue(value[key]);
      return result;
    }, {});
}

function areComparableValuesEqual(left = null, right = null) {
  return JSON.stringify(normalizeComparableValue(left))
    === JSON.stringify(normalizeComparableValue(right));
}

function readStructuredOutputContractArtifacts(card = null) {
  const topLevelContract = isPlainObject(card?.structuredOutputContract)
    ? cloneJson(card.structuredOutputContract)
    : null;
  const projectedContract = isPlainObject(card?.nodeRuntimeConfig?.structuredOutput)
    ? cloneJson(card.nodeRuntimeConfig.structuredOutput)
    : null;
  const conflict = Boolean(topLevelContract)
    && Boolean(projectedContract)
    && !areComparableValuesEqual(topLevelContract, projectedContract);

  return {
    structuredOutputContract: topLevelContract || projectedContract || null,
    structuredOutputContractConflict: conflict
  };
}

function hasPresentValue(target, key) {
  return Object.prototype.hasOwnProperty.call(target || {}, key)
    && target[key] !== null
    && target[key] !== undefined;
}

function looksLikeCheckResult(value = null) {
  return isPlainObject(value)
    && (
      typeof value.status === "string"
      || Array.isArray(value.issues)
      || hasPresentValue(value, "repairInstruction")
      || Number.isFinite(Number(value.issueCount))
      || Number.isFinite(Number(value.blockingIssueCount))
    );
}

function normalizeIssue(item = {}) {
  if (!isPlainObject(item)) {
    return {};
  }

  const normalized = cloneJson(item);
  if (!normalized.linkedPointId && normalized.pointId) {
    normalized.linkedPointId = normalized.pointId;
  }
  if (typeof normalized.severity === "string") {
    normalized.severity = normalized.severity.trim();
  }
  if (typeof normalized.blocksDirectPass !== "boolean") {
    normalized.blocksDirectPass = normalized.severity === "blocking";
  }

  return normalized;
}

function normalizeCheckResult(value) {
  if (!isPlainObject(value)) {
    return null;
  }

  const issues = Array.isArray(value.issues)
    ? value.issues.map((item) => normalizeIssue(item)).filter((item) => Object.keys(item).length > 0)
    : [];

  const normalized = cloneJson(value);
  normalized.status = typeof value.status === "string" ? value.status : null;
  normalized.issueCount = issues.length;
  normalized.blockingIssueCount = issues.filter((item) => item?.blocksDirectPass === true).length;
  normalized.repairInstruction = hasPresentValue(value, "repairInstruction")
    ? cloneJson(value.repairInstruction)
    : "";
  normalized.repairInstructionPresent = value.repairInstructionPresent === true
    || hasPresentValue(value, "repairInstruction");
  normalized.issues = issues;

  return normalized;
}

function normalizeCheckExecution(value = null) {
  if (!isPlainObject(value)) {
    return null;
  }

  if (isPlainObject(value.checkResult)) {
    return {
      ...cloneJson(value),
      checkResult: normalizeCheckResult(value.checkResult)
    };
  }

  if (looksLikeCheckResult(value)) {
    return {
      checkResult: normalizeCheckResult(value)
    };
  }

  return null;
}

function looksLikeStructuredDraftEnvelope(value) {
  if (typeof value !== "string") {
    return false;
  }

  const text = value.trim();
  return text.startsWith("{")
    && text.endsWith("}")
    && (
      /"repairedDraft"\s*:/.test(text)
      || (/"title"\s*:/.test(text) && /"body"\s*:/.test(text))
    );
}

function readNodeRuntimeConfig(card = null) {
  return isPlainObject(card?.nodeRuntimeConfig) ? card.nodeRuntimeConfig : null;
}

function buildRepairDecision(card = null) {
  const nodeRuntimeConfig = readNodeRuntimeConfig(card);
  const activationPolicy = isPlainObject(nodeRuntimeConfig?.activationPolicy)
    ? cloneJson(nodeRuntimeConfig.activationPolicy)
    : null;
  const syncRepairAllowed = nodeRuntimeConfig?.syncRepairAllowed === true;
  const maxRepairRounds = Number.isFinite(Number(nodeRuntimeConfig?.maxRounds))
    ? Number(nodeRuntimeConfig.maxRounds)
    : (Number.isFinite(Number(nodeRuntimeConfig?.maxRepairRounds))
      ? Number(nodeRuntimeConfig.maxRepairRounds)
      : null);
  const syncRepairBudgetMs = Number.isFinite(Number(
    nodeRuntimeConfig?.syncRepairBudgetMs
    || nodeRuntimeConfig?.repairBudgetMs
    || nodeRuntimeConfig?.timeoutMs
  ))
    ? Number(
      nodeRuntimeConfig?.syncRepairBudgetMs
      || nodeRuntimeConfig?.repairBudgetMs
      || nodeRuntimeConfig?.timeoutMs
    )
    : null;
  const decisionSource = nodeRuntimeConfig?.source || null;

  return {
    policyDriven: Boolean(card),
    repairPolicySource: null,
    failurePolicySource: null,
    runtimeStrategyPackSource: null,
    nodeRuntimeConfigSource: decisionSource,
    latencyProfileSource: syncRepairBudgetMs !== null ? decisionSource : null,
    syncRepairDecisionSource: syncRepairAllowed ? decisionSource : null,
    syncRepairAllowed,
    localPatchFirst: typeof nodeRuntimeConfig?.localPatchFirst === "boolean"
      ? nodeRuntimeConfig.localPatchFirst
      : null,
    requireUnusableDraft: nodeRuntimeConfig?.requireUnusableDraft === true,
    maxRepairRounds,
    syncRepairBudgetMs,
    activationPolicy
  };
}

function normalizeRepairedDraft(value) {
  if (typeof value === "string") {
    const text = normalizeDraftText(value);
    return text ? { body: text } : null;
  }

  if (!isPlainObject(value)) {
    return null;
  }

  if (isPlainObject(value.repairedDraft)) {
    return normalizeRepairedDraft(value.repairedDraft);
  }

  return cloneJson(value);
}

function normalizeRepairedDraftAgainstContract(repairedDraft = null, structuredOutputContract = null) {
  if (!isPlainObject(repairedDraft)) {
    return repairedDraft;
  }

  const normalized = cloneJson(repairedDraft);

  if (typeof normalized.body === "string") {
    const bodyText = normalized.body.trim();
    if (looksLikeStructuredDraftEnvelope(bodyText)) {
      try {
        const parsedBody = JSON.parse(bodyText);
        const nestedDraft = isPlainObject(parsedBody?.repairedDraft)
          ? parsedBody.repairedDraft
          : parsedBody;
        if (isPlainObject(nestedDraft)) {
          if (typeof nestedDraft.title === "string" && nestedDraft.title.trim()) {
            normalized.title = nestedDraft.title;
          }
          if (typeof nestedDraft.body === "string" && nestedDraft.body.trim()) {
            normalized.body = nestedDraft.body;
          }
        }
      } catch {
        // 保留原 body，后续由合同校验兜底。
      }
    }
  }

  if (typeof normalized.title === "string") {
    normalized.title = normalizeDraftText(normalized.title);
  }
  if (typeof normalized.body === "string") {
    normalized.body = normalizeDraftText(normalized.body);
  }

  return normalized;
}

function buildWrappedRepairedModelOutput(invokerOutput = null) {
  const topLevelRepairedDraft = isPlainObject(invokerOutput?.repairedDraft)
    ? cloneJson(invokerOutput.repairedDraft)
    : null;
  const modelOutput = isPlainObject(invokerOutput?.modelOutput)
    ? cloneJson(invokerOutput.modelOutput)
    : null;

  if (modelOutput && isPlainObject(modelOutput.repairedDraft)) {
    return modelOutput;
  }
  if (topLevelRepairedDraft) {
    return {
      repairedDraft: topLevelRepairedDraft
    };
  }
  return modelOutput;
}

function extractRepairClearCheckArtifacts(modelOutput = null) {
  if (!isPlainObject(modelOutput)) {
    return {
      draftCheck: null,
      repairDraftCheck: null,
      postRepairCheck: null,
      checkResult: null
    };
  }

  return {
    draftCheck: normalizeCheckExecution(modelOutput.draftCheck),
    repairDraftCheck: normalizeCheckExecution(modelOutput.repairDraftCheck),
    postRepairCheck: normalizeCheckExecution(modelOutput.postRepairCheck),
    checkResult: normalizeCheckResult(modelOutput.checkResult)
  };
}

function hasUsableRepairedDraft(repairedDraft = null) {
  return isPlainObject(repairedDraft) && Object.keys(repairedDraft).length > 0;
}

function hasStructuredEnvelopeBody(repairedDraft = null) {
  return looksLikeStructuredDraftEnvelope(repairedDraft?.body);
}

function summarizeRepairRequest(repairRequest = null, repairContract = null, repairDecision = null) {
  const source = repairRequest && typeof repairRequest === "object" ? repairRequest : {};
  return compactObject({
    source: repairRequest ? "invoker" : "tr_v2_repair_contract",
    provider: source.provider || source.providerName || null,
    modelName: source.modelName || source.model || null,
    repairMode: source.repairMode || repairContract?.repairMode || repairContract?.mode || null,
    allowedPatchOperationCount: Array.isArray(repairContract?.allowedPatchOperations)
      ? repairContract.allowedPatchOperations.length
      : 0,
    syncRepairAllowed: repairDecision?.syncRepairAllowed === true
  });
}

function summarizeRepairResponse(repairResponse = null, routeMeta = null, repairedDraft = null) {
  const source = repairResponse && typeof repairResponse === "object" ? repairResponse : {};
  return compactObject({
    ok: routeMeta?.ok,
    elapsedMs: routeMeta?.elapsedMs ?? source.elapsedMs ?? null,
    httpStatus: routeMeta?.httpStatus ?? source.httpStatus ?? null,
    contentLength: routeMeta?.contentLength ?? source.contentLength ?? null,
    draftBodyPresent: typeof repairedDraft?.body === "string" && repairedDraft.body.length > 0,
    failureClass: routeMeta?.mappedFailureClass || routeMeta?.failureClass || routeMeta?.rawFailureClass || null,
    rawFailureClass: routeMeta?.rawFailureClass || null
  });
}

function buildMissingRuntimeExecutionBundleResult() {
  return {
    schemaVersion: "tad_os_tr_v2_repair_execution_result_v1",
    nodeId: "tr-v2.repair",
    status: "missing_runtime_execution_bundle_v2",
    cardPresent: false,
    allowedPatchOperationsPresent: false,
    emptyOutputProtectionPresent: false,
    repairDecision: buildRepairDecision(null),
    repairContract: null,
    inputSourceTrace: null,
    repairRequest: null,
    repairResponse: null,
    repairedDraft: null,
    draftCheck: null,
    repairDraftCheck: null,
    postRepairCheck: null,
    checkResult: null,
    failureClass: "missing_runtime_execution_bundle_v2",
    failureReason: "missing_runtime_execution_bundle_v2",
    source: "tr-v2.run-repair-node"
  };
}

function buildMissingCardResult() {
  return {
    ...buildMissingRuntimeExecutionBundleResult(),
    status: "missing_card",
    failureClass: "missing_card",
    failureReason: "missing_repair_card"
  };
}

function buildBaseExecutionResult({ card }) {
  const repairDecision = buildRepairDecision(card);
  const repairContract = card?.repairContract || null;
  const structuredOutputArtifacts = readStructuredOutputContractArtifacts(card);
  const structuredOutputContract = structuredOutputArtifacts.structuredOutputContract;
  const nodeRuntimeConfig = readNodeRuntimeConfig(card);
  const inputSourceTrace = compactObject({
    repairContractSource: repairContract?.source || null,
    repairExecutionMode: nodeRuntimeConfig?.mode || nodeRuntimeConfig?.executionMode || null,
    repairPolicySource: repairDecision.repairPolicySource,
    failurePolicySource: repairDecision.failurePolicySource,
    runtimeStrategyPackSource: repairDecision.runtimeStrategyPackSource,
    nodeRuntimeConfigSource: repairDecision.nodeRuntimeConfigSource,
    latencyProfileSource: repairDecision.latencyProfileSource,
    syncRepairDecisionSource: repairDecision.syncRepairDecisionSource,
    generationObligationSource: card?.generationObligations?.source || null,
    validationObligationSource: card?.validationObligations?.source || null
  });

  return {
    schemaVersion: "tad_os_tr_v2_repair_execution_result_v1",
    nodeId: "tr-v2.repair",
    status: "execution_not_configured",
    cardPresent: true,
    allowedPatchOperationsPresent: Array.isArray(card?.allowedPatchOperations)
      ? card.allowedPatchOperations.length > 0
      : Array.isArray(repairContract?.allowedPatchOperations)
        ? repairContract.allowedPatchOperations.length > 0
        : false,
    emptyOutputProtectionPresent: Boolean(card?.emptyOutputProtectionPolicy || card?.failurePolicy),
    repairDecision,
    repairContract,
    structuredOutputContract,
    structuredOutputContractConflict: structuredOutputArtifacts.structuredOutputContractConflict,
    inputSourceTrace,
    repairRequest: null,
    repairResponse: null,
    repairedDraft: null,
    draftCheck: null,
    repairDraftCheck: null,
    postRepairCheck: null,
    checkResult: null,
    failureClass: "execution_not_configured",
    failureReason: "missing_repair_invoker",
    source: "tr-v2.run-repair-node"
  };
}

function buildRepairInvokerInput({
  bundle,
  repairContract,
  repairDecision,
  inputSourceTrace,
  currentDraft,
  firstDraftExecutionResult,
  draftCheckExecutionResult
}) {
  return {
    nodeId: "tr-v2.repair",
    nodeRuntimeConfig: bundle?.repairCard?.nodeRuntimeConfig || null,
    generationContract: bundle?.repairCard?.generationObligations || null,
    validationContract: bundle?.repairCard?.validationObligations || null,
    repairContract,
    repairDecision,
    inputSourceTrace,
    currentDraft,
    firstDraftExecutionResult,
    draftCheckExecutionResult,
    source: "tr-v2.run-repair-node"
  };
}

function finalizeExecutionResult({ baseResult, invokerOutput }) {
  const routeMeta = invokerOutput?.routeMeta || null;
  const rawModelOutput = buildWrappedRepairedModelOutput(invokerOutput);
  const normalizedWrappedModelOutput = isPlainObject(rawModelOutput)
    ? compactObject({
      ...cloneJson(rawModelOutput),
      ...(Object.prototype.hasOwnProperty.call(rawModelOutput, "repairedDraft")
        ? {
          repairedDraft: normalizeRepairedDraftAgainstContract(
            normalizeRepairedDraft(rawModelOutput.repairedDraft),
            baseResult.structuredOutputContract || null
          )
        }
        : {})
    })
    : rawModelOutput;
  const schemaValidation = validateStructuredOutputContract({
    value: normalizedWrappedModelOutput,
    structuredOutputContract: baseResult.structuredOutputContract || null
  });
  const repairedDraft = normalizeRepairedDraftAgainstContract(
    normalizeRepairedDraft(normalizedWrappedModelOutput?.repairedDraft || null),
    baseResult.structuredOutputContract || null
  );
  const repairClearCheckArtifacts = extractRepairClearCheckArtifacts(normalizedWrappedModelOutput);
  const repairRequest = summarizeRepairRequest(
    invokerOutput?.repairRequest || null,
    baseResult.repairContract,
    baseResult.repairDecision
  );
  const repairResponse = summarizeRepairResponse(
    invokerOutput?.repairResponse || null,
    routeMeta,
    repairedDraft
  );

  if (routeMeta?.ok === false) {
    return {
      ...baseResult,
      status: "failed",
      repairRequest,
      repairResponse,
      repairedDraft,
      ...repairClearCheckArtifacts,
      failureClass: routeMeta?.mappedFailureClass || routeMeta?.failureClass || routeMeta?.rawFailureClass || "repair_request_failed",
      failureReason: invokerOutput?.failureReason
        || routeMeta?.errorMessage
        || routeMeta?.providerErrorCode
        || routeMeta?.rawFailureClass
        || "repair_request_failed"
    };
  }

  if (!schemaValidation.valid) {
    return {
      ...baseResult,
      status: "failed",
      repairRequest,
      repairResponse,
      repairedDraft,
      ...repairClearCheckArtifacts,
      failureClass: "invalid_repaired_draft",
      failureReason: "invalid_repaired_draft_schema",
      missingContracts: schemaValidation.missingContracts
    };
  }

  if (!repairedDraft) {
    return {
      ...baseResult,
      status: "failed",
      repairRequest,
      repairResponse,
      repairedDraft: null,
      ...repairClearCheckArtifacts,
      failureClass: "missing_repaired_draft",
      failureReason: "missing_repaired_draft"
    };
  }

  if (!hasUsableRepairedDraft(repairedDraft)) {
    return {
      ...baseResult,
      status: "failed",
      repairRequest,
      repairResponse,
      repairedDraft,
      ...repairClearCheckArtifacts,
      failureClass: "invalid_repaired_draft",
      failureReason: "invalid_repaired_draft_content_missing"
    };
  }

  if (hasStructuredEnvelopeBody(repairedDraft)) {
    return {
      ...baseResult,
      status: "failed",
      repairRequest,
      repairResponse,
      repairedDraft,
      ...repairClearCheckArtifacts,
      failureClass: "invalid_repaired_draft",
      failureReason: "invalid_repaired_draft_schema",
      missingContracts: ["responseSchema.properties.repairedDraft.required.title"]
    };
  }

  return {
    ...baseResult,
    status: "executed",
    repairRequest,
    repairResponse,
    repairedDraft,
    ...repairClearCheckArtifacts,
    failureClass: null,
    failureReason: null
  };
}

function buildInvokerFailureResult(baseResult, error) {
  return {
    ...baseResult,
    status: "failed",
    repairRequest: summarizeRepairRequest(null, baseResult.repairContract, baseResult.repairDecision),
    repairResponse: null,
    repairedDraft: null,
    draftCheck: null,
    repairDraftCheck: null,
    postRepairCheck: null,
    checkResult: null,
    failureClass: "repair_invocation_error",
    failureReason: error instanceof Error ? error.message : String(error || "repair_invocation_error")
  };
}

function runRepairNode({
  runtimeExecutionBundleV2 = null,
  repairInvoker = null,
  currentDraft = null,
  firstDraftExecutionResult = null,
  draftCheckExecutionResult = null
} = {}) {
  const bundle = runtimeExecutionBundleV2 || null;
  if (!bundle) {
    return buildMissingRuntimeExecutionBundleResult();
  }

  const card = bundle?.repairCard || null;
  if (!card) {
    return buildMissingCardResult();
  }

  const baseResult = buildBaseExecutionResult({ card });
  if (baseResult.structuredOutputContractConflict) {
    return {
      ...baseResult,
      status: "failed",
      failureClass: "structured_output_contract_conflict",
      failureReason: "structured_output_contract_conflict"
    };
  }
  if (!hasReadyStructuredOutputContract(baseResult.structuredOutputContract || null)) {
    return {
      ...baseResult,
      status: "failed",
      repairRequest: summarizeRepairRequest(null, baseResult.repairContract, baseResult.repairDecision),
      repairResponse: null,
      repairedDraft: null,
      draftCheck: null,
      repairDraftCheck: null,
      postRepairCheck: null,
      checkResult: null,
      failureClass: "missing_repaired_draft_output_contract",
      failureReason: "missing_repaired_draft_output_contract"
    };
  }
  const invoker = typeof repairInvoker === "function" ? repairInvoker : null;

  if (!invoker) {
    return baseResult;
  }

  const invokerInput = buildRepairInvokerInput({
    bundle,
    repairContract: baseResult.repairContract,
    repairDecision: baseResult.repairDecision,
    inputSourceTrace: baseResult.inputSourceTrace,
    currentDraft,
    firstDraftExecutionResult,
    draftCheckExecutionResult
  });

  try {
    const invokerOutput = invoker(invokerInput);
    if (isPromiseLike(invokerOutput)) {
      return invokerOutput
        .then((output) => finalizeExecutionResult({
          baseResult,
          invokerOutput: output
        }))
        .catch((error) => buildInvokerFailureResult(baseResult, error));
    }

    return finalizeExecutionResult({
      baseResult,
      invokerOutput
    });
  } catch (error) {
    return buildInvokerFailureResult(baseResult, error);
  }
}

module.exports = {
  runRepairNode
};
