"use strict";

const {
  hasReadyStructuredOutputContract,
  validateStructuredOutputContract
} = require("./structured-output-contract-validator");
const { normalizeDraftText } = require("./local-utils");
const {
  hasWeakTitleQuality,
  readPreferredTitleCandidate,
  hasConfiguredWrappedTitle,
  requiresConfiguredTitleWrapper,
  stripConfiguredTitleWrapper,
  wrapConfiguredTitle
} = require("./title-quality-utils");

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

function looksLikeStructuredDraftEnvelope(value) {
  if (typeof value !== "string") {
    return false;
  }

  const text = value.trim();
  return text.startsWith("{")
    && text.endsWith("}")
    && (
      /"finalDraft"\s*:/.test(text)
      || (/"title"\s*:/.test(text) && /"body"\s*:/.test(text))
    );
}

function normalizeFinalDraft(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "string") {
    const text = normalizeDraftText(value);
    return text
      ? { body: text }
      : null;
  }

  if (!isPlainObject(value)) {
    return null;
  }

  if (value.finalDraft !== undefined) {
    return normalizeFinalDraft(value.finalDraft);
  }

  return cloneJson(value);
}

function normalizeFinalDraftAgainstContract(finalDraft = null, structuredOutputContract = null) {
  if (!isPlainObject(finalDraft)) {
    return finalDraft;
  }

  const normalized = cloneJson(finalDraft);

  if (typeof normalized.title === "string") {
    normalized.title = normalizeDraftText(normalized.title);
  }
  if (typeof normalized.body === "string") {
    normalized.body = normalizeDraftText(normalized.body);
  }

  return normalized;
}

function buildWrappedFinalModelOutput(invokerOutput = null) {
  const topLevelFinalDraft = isPlainObject(invokerOutput?.finalDraft)
    ? cloneJson(invokerOutput.finalDraft)
    : null;
  const modelOutput = isPlainObject(invokerOutput?.modelOutput)
    ? cloneJson(invokerOutput.modelOutput)
    : null;

  if (modelOutput && isPlainObject(modelOutput.finalDraft)) {
    return modelOutput;
  }
  if (topLevelFinalDraft) {
    return {
      finalDraft: topLevelFinalDraft
    };
  }
  return modelOutput;
}

function hasStructuredEnvelopeBody(finalDraft = null) {
  return looksLikeStructuredDraftEnvelope(finalDraft?.body);
}

function hasUsableFinalDraft(finalDraft = null) {
  return isPlainObject(finalDraft) && Object.keys(finalDraft).length > 0;
}

function buildFinisherContract(card = null) {
  const structuredOutputArtifacts = readStructuredOutputContractArtifacts(card);
  return compactObject({
    runtimeStrategyPack: card?.runtimeStrategyPack || null,
    nodeRuntimeConfig: card?.nodeRuntimeConfig || null,
    modelMessageContract: card?.modelMessageContract || null,
    structuredOutputContract: structuredOutputArtifacts.structuredOutputContract,
    generationObligations: card?.generationObligations || null,
    validationObligations: card?.validationObligations || null,
    diagnostics: card?.diagnostics || null
  });
}

function readNodeRuntimeConfig(card = null) {
  return isPlainObject(card?.nodeRuntimeConfig) ? card.nodeRuntimeConfig : null;
}

function readFinisherStrategy(card = null) {
  const nodeRuntimeConfig = readNodeRuntimeConfig(card);
  if (isPlainObject(nodeRuntimeConfig)) {
    return nodeRuntimeConfig;
  }
  return null;
}

function readFinisherMode(card = null) {
  const strategy = readFinisherStrategy(card);
  const mode = strategy?.mode || strategy?.executionMode;
  return typeof mode === "string" && mode.trim().length > 0
    ? mode.trim()
    : null;
}

function isDeterministicFinisher(card = null) {
  const mode = readFinisherMode(card);
  return mode === "deterministic" || mode === "deterministic_finalize";
}

function summarizeFinisherRequest(finisherRequest = null, finisherContract = null) {
  const source = finisherRequest && typeof finisherRequest === "object" ? finisherRequest : {};
  return compactObject({
    source: finisherRequest ? "invoker" : "tr_v2_finisher_contract",
    provider: source.provider || source.providerName || null,
    modelName: source.modelName || source.model || null,
    finisherMode: source.finisherMode
      || finisherContract?.nodeRuntimeConfig?.mode
      || finisherContract?.nodeRuntimeConfig?.executionMode
      || null,
    deliveryMode: source.deliveryMode || null
  });
}

function summarizeFinisherResponse(finisherResponse = null, routeMeta = null, finalDraft = null) {
  const source = finisherResponse && typeof finisherResponse === "object" ? finisherResponse : {};
  return compactObject({
    ok: routeMeta?.ok,
    elapsedMs: routeMeta?.elapsedMs ?? source.elapsedMs ?? null,
    httpStatus: routeMeta?.httpStatus ?? source.httpStatus ?? null,
    contentLength: routeMeta?.contentLength ?? source.contentLength ?? null,
    finalBodyPresent: typeof finalDraft?.body === "string" && finalDraft.body.length > 0,
    failureClass: routeMeta?.mappedFailureClass || routeMeta?.failureClass || routeMeta?.rawFailureClass || null,
    rawFailureClass: routeMeta?.rawFailureClass || null
  });
}

function buildMissingRuntimeExecutionBundleResult() {
  return {
    schemaVersion: "tad_os_tr_v2_finisher_execution_result_v1",
    nodeId: "tr-v2.finisher",
    status: "missing_runtime_execution_bundle_v2",
    cardPresent: false,
    policyPresent: false,
    deliveryDecision: null,
    finisherContract: null,
    inputSourceTrace: null,
    finisherRequest: null,
    finisherResponse: null,
    finalDraft: null,
    failureClass: "missing_runtime_execution_bundle_v2",
    failureReason: "missing_runtime_execution_bundle_v2",
    source: "tr-v2.run-finisher-node"
  };
}

function buildMissingCardResult() {
  return {
    ...buildMissingRuntimeExecutionBundleResult(),
    status: "missing_card",
    failureClass: "missing_card",
    failureReason: "missing_finisher_card"
  };
}

function buildBaseExecutionResult({ card }) {
  const deliveryDecision = card?.deliveryDecision || null;
  const runtimeStrategyPack = card?.runtimeStrategyPack || null;
  const nodeRuntimeConfig = card?.nodeRuntimeConfig || null;
  const structuredOutputArtifacts = readStructuredOutputContractArtifacts(card);
  const finisherContract = buildFinisherContract(card);
  const inputSourceTrace = compactObject({
    deliveryDecisionSource: deliveryDecision?.source || null,
    runtimeStrategyPackSource: runtimeStrategyPack?.source || null,
    nodeRuntimeConfigSource: nodeRuntimeConfig?.source || null,
    generationObligationSource: card?.generationObligations?.source || null,
    validationObligationSource: card?.validationObligations?.source || null
  });

  return {
    schemaVersion: "tad_os_tr_v2_finisher_execution_result_v1",
    nodeId: "tr-v2.finisher",
    status: "execution_not_configured",
    cardPresent: true,
    policyPresent: Boolean(
      nodeRuntimeConfig
      || runtimeStrategyPack
    ),
    structuredOutputContractConflict: structuredOutputArtifacts.structuredOutputContractConflict,
    deliveryDecision,
    runtimeStrategyPack,
    nodeRuntimeConfig,
    finisherContract,
    inputSourceTrace,
    finisherRequest: null,
    finisherResponse: null,
    finalDraft: null,
    failureClass: "execution_not_configured",
    failureReason: "missing_finisher_invoker",
    source: "tr-v2.run-finisher-node"
  };
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function requiresConfiguredWrappedTitle(finisherContract = null) {
  return requiresConfiguredTitleWrapper(finisherContract?.generationObligations || null);
}

function hasRequiredWrappedTitle(title = "", finisherContract = null) {
  return hasConfiguredWrappedTitle(title, finisherContract?.generationObligations || null);
}

function wrapRequiredTitle(title = "", finisherContract = null, alternateInner = "") {
  const generation = finisherContract?.generationObligations || null;
  const inner = stripConfiguredTitleWrapper(title, generation)
    || stripConfiguredTitleWrapper(alternateInner, generation);
  return inner ? wrapConfiguredTitle(inner, generation) : "";
}

function stripLeadingTitleFromBody(body = "", title = "") {
  const normalizedBody = normalizeDraftText(body);
  const normalizedTitle = normalizeDraftText(title);
  if (!normalizedBody || !normalizedTitle) {
    return normalizedBody;
  }

  const lines = normalizedBody.split("\n");
  const firstNonEmptyIndex = lines.findIndex((line) => line.trim().length > 0);
  if (firstNonEmptyIndex < 0) {
    return normalizedBody;
  }
  if (lines[firstNonEmptyIndex].trim() !== normalizedTitle) {
    return normalizedBody;
  }
  return normalizeDraftText(lines.slice(firstNonEmptyIndex + 1).join("\n"));
}

function normalizeDeterministicDraftValue(value) {
  if (typeof value === "string") {
    return normalizeDraftText(value);
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => normalizeDeterministicDraftValue(item))
      .filter((item) => item !== undefined);
  }

  if (!isPlainObject(value)) {
    return value;
  }

  return Object.entries(value).reduce((result, [key, item]) => {
    const normalized = normalizeDeterministicDraftValue(item);
    if (normalized !== undefined) {
      result[key] = normalized;
    }
    return result;
  }, {});
}

function buildDeterministicInvokerOutput({ baseResult, currentDraft = null }) {
  const normalizedDraft = isPlainObject(currentDraft)
    ? normalizeDeterministicDraftValue(currentDraft)
    : null;
  if (isPlainObject(normalizedDraft)) {
    const originalTitle = typeof normalizedDraft.title === "string"
      ? normalizeDraftText(normalizedDraft.title)
      : null;
    if (typeof normalizedDraft.title === "string") {
      if (requiresConfiguredWrappedTitle(baseResult.finisherContract)) {
        normalizedDraft.title = hasRequiredWrappedTitle(normalizedDraft.title, baseResult.finisherContract)
          ? normalizeDraftText(normalizedDraft.title)
          : (wrapRequiredTitle(normalizedDraft.title, baseResult.finisherContract) || normalizeDraftText(normalizedDraft.title));
      }
      if (hasWeakTitleQuality(normalizedDraft.title, baseResult.finisherContract?.generationObligations || null)) {
        const preferredTitle = readPreferredTitleCandidate(
          baseResult.finisherContract?.generationObligations || null,
          normalizedDraft.title
        );
        if (preferredTitle) {
          normalizedDraft.title = preferredTitle;
        }
      }
    }
    if (typeof normalizedDraft.body === "string" && typeof normalizedDraft.title === "string") {
      normalizedDraft.body = stripLeadingTitleFromBody(normalizedDraft.body, normalizedDraft.title);
      if (originalTitle && normalizedDraft.body === normalizeDraftText(currentDraft?.body || "")) {
        normalizedDraft.body = stripLeadingTitleFromBody(normalizedDraft.body, originalTitle);
      }
    }
  }

  return {
    modelOutput: {
      finalDraft: normalizedDraft
    },
    routeMeta: {
      ok: true,
      elapsedMs: 0,
      failureClass: null,
      mappedFailureClass: null,
      rawFailureClass: null
    },
    finisherRequest: {
      finisherMode: readFinisherMode({
        nodeRuntimeConfig: baseResult.nodeRuntimeConfig,
        runtimeStrategyPack: baseResult.runtimeStrategyPack
      }),
      provider: "deterministic",
      modelName: null,
      source: "tr-v2.finisher.deterministic"
    },
    finisherResponse: {
      elapsedMs: 0,
      deterministic: true
    },
    finalDraft: normalizedDraft,
    failureReason: normalizedDraft ? null : "missing_current_draft"
  };
}

function resolveCurrentDraft({
  currentDraft = null,
  firstDraftExecutionResult = null,
  repairExecutionResult = null
} = {}) {
  if (isPlainObject(currentDraft)) {
    return currentDraft;
  }

  if (repairExecutionResult?.status === "executed" && isPlainObject(repairExecutionResult?.repairedDraft)) {
    return repairExecutionResult.repairedDraft;
  }

  if (firstDraftExecutionResult?.status === "executed" && isPlainObject(firstDraftExecutionResult?.generatedDraft)) {
    return firstDraftExecutionResult.generatedDraft;
  }

  return null;
}

function buildFinisherInvokerInput({
  bundle,
  finisherContract,
  deliveryDecision,
  inputSourceTrace,
  currentDraft,
  firstDraftExecutionResult,
  draftCheckExecutionResult,
  repairExecutionResult
}) {
  return {
    nodeId: "tr-v2.finisher",
    nodeRuntimeConfig: bundle?.finisherCard?.nodeRuntimeConfig || null,
    generationContract: bundle?.finisherCard?.generationObligations || null,
    validationContract: bundle?.finisherCard?.validationObligations || null,
    finisherContract,
    deliveryDecision,
    inputSourceTrace,
    currentDraft,
    firstDraftExecutionResult,
    draftCheckExecutionResult,
    repairExecutionResult,
    source: "tr-v2.run-finisher-node"
  };
}

function finalizeExecutionResult({ baseResult, invokerOutput }) {
  const routeMeta = invokerOutput?.routeMeta || null;
  const rawModelOutput = buildWrappedFinalModelOutput(invokerOutput);
  const normalizedWrappedModelOutput = isPlainObject(rawModelOutput)
    ? compactObject({
      ...cloneJson(rawModelOutput),
      ...(Object.prototype.hasOwnProperty.call(rawModelOutput, "finalDraft")
        ? {
          finalDraft: normalizeFinalDraftAgainstContract(
            normalizeFinalDraft(rawModelOutput.finalDraft),
            baseResult.finisherContract?.structuredOutputContract || null
          )
        }
        : {})
    })
    : rawModelOutput;
  const schemaValidation = validateStructuredOutputContract({
    value: normalizedWrappedModelOutput,
    structuredOutputContract: baseResult.finisherContract?.structuredOutputContract || null
  });
  const finalDraft = normalizeFinalDraftAgainstContract(
    normalizeFinalDraft(normalizedWrappedModelOutput?.finalDraft || null),
    baseResult.finisherContract?.structuredOutputContract || null
  );
  const finisherRequest = summarizeFinisherRequest(
    invokerOutput?.finisherRequest || null,
    baseResult.finisherContract
  );
  const finisherResponse = summarizeFinisherResponse(
    invokerOutput?.finisherResponse || null,
    routeMeta,
    finalDraft
  );

  if (routeMeta?.ok === false) {
    return {
      ...baseResult,
      status: "failed",
      finisherRequest,
      finisherResponse,
      finalDraft,
      failureClass: routeMeta?.mappedFailureClass || routeMeta?.failureClass || routeMeta?.rawFailureClass || "finisher_request_failed",
      failureReason: invokerOutput?.failureReason
        || routeMeta?.errorMessage
        || routeMeta?.providerErrorCode
        || routeMeta?.rawFailureClass
        || "finisher_request_failed"
    };
  }

  if (!schemaValidation.valid) {
    return {
      ...baseResult,
      status: "failed",
      finisherRequest,
      finisherResponse,
      finalDraft,
      failureClass: "invalid_final_draft",
      failureReason: "invalid_final_draft_schema",
      missingContracts: schemaValidation.missingContracts
    };
  }

  if (!finalDraft) {
    return {
      ...baseResult,
      status: "failed",
      finisherRequest,
      finisherResponse,
      finalDraft: null,
      failureClass: "missing_final_draft",
      failureReason: "missing_final_draft"
    };
  }

  if (hasStructuredEnvelopeBody(finalDraft)) {
    return {
      ...baseResult,
      status: "failed",
      finisherRequest,
      finisherResponse,
      finalDraft,
      failureClass: "invalid_final_draft",
      failureReason: "invalid_final_draft_structured_wrapper_body"
    };
  }

  if (!hasUsableFinalDraft(finalDraft)) {
    return {
      ...baseResult,
      status: "failed",
      finisherRequest,
      finisherResponse,
      finalDraft,
      failureClass: "invalid_final_draft",
      failureReason: "invalid_final_draft_content_missing"
    };
  }

  return {
    ...baseResult,
    status: "executed",
    finisherRequest,
    finisherResponse,
    finalDraft,
    failureClass: null,
    failureReason: null
  };
}

function buildInvokerFailureResult(baseResult, error) {
  return {
    ...baseResult,
    status: "failed",
    finisherRequest: summarizeFinisherRequest(null, baseResult.finisherContract),
    finisherResponse: null,
    finalDraft: null,
    failureClass: "finisher_invocation_error",
    failureReason: error instanceof Error ? error.message : String(error || "finisher_invocation_error")
  };
}

function runFinisherNode({
  runtimeExecutionBundleV2 = null,
  finisherInvoker = null,
  currentDraft = null,
  firstDraftExecutionResult = null,
  draftCheckExecutionResult = null,
  repairExecutionResult = null
} = {}) {
  const bundle = runtimeExecutionBundleV2 || null;
  if (!bundle) {
    return buildMissingRuntimeExecutionBundleResult();
  }

  const card = bundle?.finisherCard || null;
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
  const resolvedCurrentDraft = resolveCurrentDraft({
    currentDraft,
    firstDraftExecutionResult,
    repairExecutionResult
  });
  if (!hasReadyStructuredOutputContract(baseResult.finisherContract?.structuredOutputContract || null)) {
    return {
      ...baseResult,
      status: "failed",
      finisherRequest: summarizeFinisherRequest(null, baseResult.finisherContract),
      finisherResponse: null,
      finalDraft: null,
      failureClass: "missing_final_draft_output_contract",
      failureReason: "missing_final_draft_output_contract"
    };
  }
  const invoker = typeof finisherInvoker === "function" ? finisherInvoker : null;

  if (isDeterministicFinisher(card)) {
    return finalizeExecutionResult({
      baseResult,
      invokerOutput: buildDeterministicInvokerOutput({
        baseResult,
        currentDraft: resolvedCurrentDraft
      })
    });
  }

  if (!invoker) {
    return baseResult;
  }

  const invokerInput = buildFinisherInvokerInput({
    bundle,
    finisherContract: baseResult.finisherContract,
    deliveryDecision: baseResult.deliveryDecision,
    inputSourceTrace: baseResult.inputSourceTrace,
    currentDraft: resolvedCurrentDraft,
    firstDraftExecutionResult,
    draftCheckExecutionResult,
    repairExecutionResult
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
  runFinisherNode
};
