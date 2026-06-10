"use strict";

const { buildFirstDraftPromptContract } = require("./build-first-draft-prompt-contract");
const {
  buildExecutableFirstDraftPromptPayload,
  buildDiagnosticsPayload,
  summarizeExecutablePromptPayload,
  summarizeDiagnosticsPayload
} = require("./build-first-draft-prompt-payload");
const {
  buildFirstDraftModelMessageContract,
  summarizeModelMessageContract
} = require("./build-first-draft-model-message-contract");
const {
  hasReadyStructuredOutputContract,
  hasReadyTextOutputContract,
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

function normalizeGeneratedDraft(value) {
  if (typeof value === "string" && value.trim().length > 0) {
    return compactObject({
      body: normalizeDraftText(value)
    });
  }
  if (!value || typeof value !== "object") {
    return null;
  }

  if (value.generatedDraft !== undefined) {
    return normalizeGeneratedDraft(value.generatedDraft);
  }
  if (value.draft !== undefined) {
    return normalizeGeneratedDraft(value.draft);
  }
  if (value.content !== undefined && typeof value.content === "string" && value.content.trim().length > 0) {
    return compactObject({
      body: normalizeDraftText(value.content)
    });
  }
  if (value.text !== undefined && typeof value.text === "string" && value.text.trim().length > 0) {
    return compactObject({
      body: normalizeDraftText(value.text)
    });
  }
  if (value.outputText !== undefined && typeof value.outputText === "string" && value.outputText.trim().length > 0) {
    return compactObject({
      body: normalizeDraftText(value.outputText)
    });
  }

  const sections = Array.isArray(value.sections)
    ? value.sections
    : [];
  const metadata = value.metadata && typeof value.metadata === "object"
    ? value.metadata
    : null;

  return compactObject({
    title: typeof value.title === "string" ? normalizeDraftText(value.title) : null,
    body: typeof value.body === "string" ? normalizeDraftText(value.body) : null,
    sections,
    metadata
  });
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readSchemaRequiredFields(structuredOutputContract = null) {
  return Array.isArray(structuredOutputContract?.responseSchema?.required)
    ? structuredOutputContract.responseSchema.required.filter((item) => typeof item === "string" && item.trim().length > 0)
    : [];
}

function canCoerceTextDraftAgainstContract(structuredOutputContract = null) {
  const requiredFields = new Set(readSchemaRequiredFields(structuredOutputContract));
  return structuredOutputContract?.providerOptions?.textCoercion?.mode === "brace_title_body_or_json_string"
    && structuredOutputContract?.outputMode === "structured_json"
    && structuredOutputContract?.responseFormat === "json_schema"
    && requiredFields.has("title")
    && requiredFields.has("body");
}

function cleanCoercedTitle(value = "") {
  let title = normalizeText(value).replace(/[，,]+$/u, "").trim();
  if (title.startsWith("{") && !title.endsWith("}")) {
    title = `${title}}`;
  }
  return title;
}

function tryParseJsonDraftString(text = "") {
  const raw = normalizeText(text);
  if (!raw.startsWith("{")) {
    return null;
  }

  const candidates = [raw];
  let trimmed = raw;
  while (trimmed.endsWith("}") && trimmed.slice(0, -1).trim().endsWith("}")) {
    trimmed = trimmed.slice(0, -1).trim();
    candidates.push(trimmed);
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      const normalized = normalizeGeneratedDraft(parsed);
      if (normalized?.body) {
        return normalized;
      }
    } catch {
      // Continue with a lenient extraction for common model stringification mistakes.
    }
  }

  const looseMatch = raw.match(/"title"\s*:\s*"([^"]+)"\s*,?\s*"body"\s*:\s*"([\s\S]*)"\s*\}*\s*$/u)
    || raw.match(/"title"\s*:\s*"([^"]+)"body"\s*:\s*"([\s\S]*)"\s*\}*\s*$/u);
  if (!looseMatch) {
    return null;
  }

  return compactObject({
    title: cleanCoercedTitle(looseMatch[1]),
    body: normalizeDraftText(looseMatch[2])
  });
}

function trySplitBraceTitleDraftText(text = "") {
  const normalized = normalizeText(text).replace(/\r\n/g, "\n");
  if (!normalized) {
    return null;
  }

  const lines = normalized.split("\n");
  const firstNonEmptyIndex = lines.findIndex((line) => line.trim().length > 0);
  if (firstNonEmptyIndex < 0) {
    return null;
  }

  const title = lines[firstNonEmptyIndex].trim();
  if (!/^\{[^{}]+\}$/u.test(title)) {
    return null;
  }

  const body = lines.slice(firstNonEmptyIndex + 1).join("\n").trim();
  if (!body) {
    return null;
  }

  return compactObject({
    title,
    body
  });
}

function tryCoerceNestedBodyDraft(normalizedDraft = null) {
  if (!normalizedDraft || typeof normalizedDraft !== "object") {
    return normalizedDraft;
  }

  if (typeof normalizedDraft.body !== "string" || !normalizeText(normalizedDraft.body).startsWith("{")) {
    return normalizedDraft;
  }

  const nestedDraft = tryParseJsonDraftString(normalizedDraft.body);
  if (!nestedDraft?.body) {
    return normalizedDraft;
  }

  return compactObject({
    ...normalizedDraft,
    title: normalizedDraft.title || nestedDraft.title || null,
    body: nestedDraft.body
  });
}

function normalizeGeneratedDraftForContract(value, structuredOutputContract = null) {
  const normalized = normalizeGeneratedDraft(value);
  if (!canCoerceTextDraftAgainstContract(structuredOutputContract)) {
    return normalized;
  }
  const nestedBodyCoerced = tryCoerceNestedBodyDraft(normalized);
  if (nestedBodyCoerced?.title && nestedBodyCoerced?.body) {
    return nestedBodyCoerced;
  }
  if (!nestedBodyCoerced?.body || nestedBodyCoerced.title) {
    return nestedBodyCoerced;
  }

  return tryParseJsonDraftString(nestedBodyCoerced.body)
    || trySplitBraceTitleDraftText(nestedBodyCoerced.body)
    || nestedBodyCoerced;
}

function summarizeProviderRequest(providerRequest = null, routeMeta = null) {
  const summarySource = providerRequest && typeof providerRequest === "object"
    ? providerRequest
    : (routeMeta?.requestConfigSummary && typeof routeMeta.requestConfigSummary === "object"
      ? routeMeta.requestConfigSummary
      : null);

  return compactObject({
    provider: summarySource?.provider || summarySource?.providerName || null,
    modelName: summarySource?.modelName || summarySource?.model || null,
    thinkingType: summarySource?.thinkingType || null,
    maxTokens: summarySource?.maxTokens || null,
    temperature: summarySource?.temperature || null,
    source: providerRequest ? "invoker" : (routeMeta?.requestConfigSummary ? "route_meta" : null)
  });
}

function summarizeModelRequest(modelRequest = null, modelMessageContract = null, executablePromptPayload = null) {
  const summarySource = modelRequest && typeof modelRequest === "object" ? modelRequest : null;
  const messages = Array.isArray(summarySource?.messages)
    ? summarySource.messages
    : (Array.isArray(modelMessageContract?.messages) ? modelMessageContract.messages : []);

  return compactObject({
    source: summarySource ? "invoker" : "tr_v2_model_message_contract",
    messageCount: messages.length,
    hasSystemMessage: messages.some((item) => item?.role === "system"),
    hasUserMessage: messages.some((item) => item?.role === "user"),
    payloadFieldCount: executablePromptPayload && typeof executablePromptPayload === "object"
      ? Object.keys(executablePromptPayload).length
      : 0
  });
}

function summarizeProviderResponse(providerResponse = null, routeMeta = null) {
  const summarySource = providerResponse && typeof providerResponse === "object" ? providerResponse : {};

  return compactObject({
    ok: routeMeta?.ok,
    httpStatus: routeMeta?.httpStatus ?? summarySource?.httpStatus ?? null,
    elapsedMs: routeMeta?.elapsedMs ?? summarySource?.elapsedMs ?? null,
    contentLength: routeMeta?.contentLength ?? summarySource?.contentLength ?? null,
    nonEmptyContent: routeMeta?.nonEmptyContent,
    providerInvoked: routeMeta?.providerInvoked,
    transportInvoked: routeMeta?.transportInvoked,
    failureClass: routeMeta?.mappedFailureClass || routeMeta?.failureClass || routeMeta?.rawFailureClass || null,
    rawFailureClass: routeMeta?.rawFailureClass || null,
    providerErrorCategory: routeMeta?.providerErrorCategory || null,
    providerErrorCode: routeMeta?.providerErrorCode || null
  });
}

function summarizeModelResponse(modelResponse = null, generatedDraft = null) {
  const summarySource = modelResponse && typeof modelResponse === "object"
    ? modelResponse
    : generatedDraft;

  return compactObject({
    titlePresent: typeof summarySource?.title === "string" && summarySource.title.trim().length > 0,
    bodyPresent: typeof summarySource?.body === "string" && summarySource.body.trim().length > 0,
    sectionsCount: Array.isArray(summarySource?.sections) ? summarySource.sections.length : 0,
    metadataPresent: Boolean(summarySource?.metadata && typeof summarySource.metadata === "object")
  });
}

function buildMissingRuntimeExecutionBundleResult() {
  return {
    schemaVersion: "tad_os_tr_v2_first_draft_execution_result_v1",
    nodeId: "tr-v2.first_draft",
    status: "missing_runtime_execution_bundle_v2",
    cardPresent: false,
    promptContract: null,
    executablePromptPayload: null,
    diagnosticsPayload: null,
    modelMessageContract: null,
    promptPayload: null,
    promptPayloadSummary: null,
    diagnosticsPayloadSummary: null,
    modelMessageSummary: null,
    inputSourceTrace: null,
    promptContractSummary: null,
    obligationSource: null,
    sourceSetId: null,
    sameObligationSource: false,
    generationObligationsConsumed: false,
    inputFieldCount: 0,
    firstDraftInputPrimarySource: "tr_v2_prompt_contract_primary",
    promptContractSource: null,
    upstreamDependencyPaths: [],
    promptPayloadUsesGenerationObligationsAsPrimary: false,
    messageUsesGenerationObligationsAsPrimary: false,
    messageUsesDiagnosticsAsPrimary: false,
    messageDuplicateConstraintCount: 0,
    messageAudienceProjectionSummary: null,
    messageClosureProjectionSummary: null,
    messageRequiredObligationStrengthSummary: null,
    messageConstraintStrengthDelta: null,
    providerRequest: null,
    modelRequest: null,
    providerResponse: null,
    modelResponse: null,
    generatedDraft: null,
    failureClass: "missing_runtime_execution_bundle_v2",
    failureReason: "missing_runtime_execution_bundle_v2",
    source: "tr-v2.run-first-draft-node"
  };
}

function buildCardMissingResult() {
  return {
    ...buildMissingRuntimeExecutionBundleResult(),
    status: "missing_card",
    cardPresent: false,
    failureClass: "missing_card",
    failureReason: "missing_first_draft_card"
  };
}

function buildPromptContractSummary({ promptContract, validationObligations, card, inputSourceTrace }) {
  return {
    contractMode: promptContract?.contractMode || null,
    obligationSource: promptContract?.obligationTrace?.obligationSource || card?.generationObligations?.source || null,
    sourceSetId: promptContract?.obligationTrace?.sourceSetId || null,
    promptMaterialSource: promptContract?.obligationTrace?.promptMaterialSource || null,
    factRequirementSource: card?.factRequirements?.source || null,
    generationRequiredCorePointCount: promptContract?.obligationTrace?.generationRequiredCorePointCount || 0,
    generationOptionalSupportPointCount: promptContract?.obligationTrace?.generationOptionalSupportPointCount || 0,
    generationObligationCount: promptContract?.obligationTrace?.generationObligationCount || 0,
    validationRequiredPointCount: Array.isArray(validationObligations?.requiredPointIds)
      ? validationObligations.requiredPointIds.length
      : 0,
    admittedFactCount: promptContract?.obligationTrace?.admittedFactCount || 0,
    sameObligationSource: promptContract?.obligationTrace?.sameObligationSource === true,
    usesNeutralSelectionRefs: inputSourceTrace?.usesNeutralSelectionRefs === true
  };
}

function buildBaseExecutionResult({ bundle, card, promptContract, executablePromptPayload, diagnosticsPayload, modelMessageContract }) {
  const generationObligations = card?.generationObligations || null;
  const validationObligations = bundle?.draftCheckCard?.validationObligations || null;
  const inputSourceTrace = modelMessageContract?.inputSourceTrace
    || executablePromptPayload?.inputSourceTrace
    || promptContract?.inputSourceTrace
    || null;
  const promptPayloadSummary = summarizeExecutablePromptPayload(executablePromptPayload);
  const diagnosticsPayloadSummary = summarizeDiagnosticsPayload(diagnosticsPayload);
  const modelMessageSummary = summarizeModelMessageContract(modelMessageContract);

  return {
    schemaVersion: "tad_os_tr_v2_first_draft_execution_result_v1",
    nodeId: "tr-v2.first_draft",
    status: "execution_not_configured",
    cardPresent: Boolean(card),
    promptContract,
    executablePromptPayload,
    diagnosticsPayload,
    modelMessageContract,
    promptPayload: executablePromptPayload,
    promptPayloadSummary,
    diagnosticsPayloadSummary,
    modelMessageSummary,
    inputSourceTrace,
    promptContractSummary: buildPromptContractSummary({
      promptContract,
      validationObligations,
      card,
      inputSourceTrace
    }),
    obligationSource: promptContract?.obligationTrace?.obligationSource || null,
    sourceSetId: promptContract?.obligationTrace?.sourceSetId || null,
    sameObligationSource: promptContract?.obligationTrace?.sameObligationSource === true,
    generationObligationsConsumed: Boolean(generationObligations?.source?.sourceSetId),
    inputFieldCount: card ? Object.keys(card).length : 0,
    firstDraftInputPrimarySource: inputSourceTrace?.firstDraftInputPrimarySource || "tr_v2_prompt_contract_primary",
    promptContractSource: inputSourceTrace?.promptContractSource || promptContract?.source || null,
    upstreamDependencyPaths: Array.isArray(inputSourceTrace?.upstreamDependencyPaths)
      ? inputSourceTrace.upstreamDependencyPaths
      : [],
    promptPayloadUsesGenerationObligationsAsPrimary: promptPayloadSummary?.promptPayloadUsesGenerationObligationsAsPrimary === true,
    messageUsesGenerationObligationsAsPrimary: modelMessageSummary?.messageUsesGenerationObligationsAsPrimary === true,
    messageUsesDiagnosticsAsPrimary: modelMessageSummary?.messageUsesDiagnosticsAsPrimary === true,
    messageDuplicateConstraintCount: modelMessageSummary?.duplicateConstraintCount || 0,
    messageAudienceProjectionSummary: modelMessageSummary?.messageAudienceProjectionSummary || null,
    messageClosureProjectionSummary: modelMessageSummary?.messageClosureProjectionSummary || null,
    messageRequiredObligationStrengthSummary: modelMessageSummary?.messageRequiredObligationStrengthSummary || null,
    messageConstraintStrengthDelta: modelMessageSummary?.messageConstraintStrengthDelta || null,
    providerRequest: null,
    modelRequest: null,
    providerResponse: null,
    modelResponse: null,
    generatedDraft: null,
    failureClass: "execution_not_configured",
    failureReason: "missing_provider_invoker",
    source: "tr-v2.run-first-draft-node"
  };
}

function buildInvokerInput({ bundle, promptContract, executablePromptPayload, modelMessageContract, inputSourceTrace }) {
  return {
    nodeId: "tr-v2.first_draft",
    nodeRuntimeConfig: bundle?.firstDraftCard?.nodeRuntimeConfig || null,
    promptContract,
    executablePromptPayload,
    modelMessageContract,
    inputSourceTrace,
    source: "tr-v2.run-first-draft-node"
  };
}

function finalizeExecutionResult({
  baseResult,
  invokerOutput,
  invokerInput,
  structuredOutputContract
}) {
  const routeMeta = invokerOutput?.routeMeta || null;
  const rawModelOutput = invokerOutput?.generatedDraft || invokerOutput?.modelOutput || null;
  const textOutputMode = hasReadyTextOutputContract(structuredOutputContract);
  const generatedDraft = normalizeGeneratedDraftForContract(
    rawModelOutput,
    structuredOutputContract
  );
  const schemaValidation = validateStructuredOutputContract({
    value: canCoerceTextDraftAgainstContract(structuredOutputContract)
      ? generatedDraft
      : rawModelOutput,
    structuredOutputContract
  });
  const providerRequest = summarizeProviderRequest(invokerOutput?.providerRequest || null, routeMeta);
  const modelRequest = summarizeModelRequest(
    invokerOutput?.modelRequest || null,
    invokerInput?.modelMessageContract || null,
    invokerInput?.executablePromptPayload || null
  );
  const providerResponse = summarizeProviderResponse(invokerOutput?.providerResponse || null, routeMeta);
  const modelResponse = summarizeModelResponse(invokerOutput?.modelResponse || null, generatedDraft);

  if (routeMeta?.ok === false) {
    return {
      ...baseResult,
      status: "failed",
      providerRequest,
      modelRequest,
      providerResponse,
      modelResponse,
      generatedDraft,
      failureClass: routeMeta?.mappedFailureClass || routeMeta?.failureClass || routeMeta?.rawFailureClass || "provider_request_failed",
      failureReason: invokerOutput?.failureReason
        || routeMeta?.errorMessage
        || routeMeta?.providerErrorCode
        || routeMeta?.rawFailureClass
        || "provider_request_failed"
    };
  }

  if (!textOutputMode && !schemaValidation.valid) {
    return {
      ...baseResult,
      status: "failed",
      providerRequest,
      modelRequest,
      providerResponse,
      modelResponse,
      generatedDraft,
      failureClass: "invalid_generated_draft",
      failureReason: "invalid_generated_draft_schema",
      missingContracts: schemaValidation.missingContracts
    };
  }

  if (!generatedDraft) {
    return {
      ...baseResult,
      status: "failed",
      providerRequest,
      modelRequest,
      providerResponse,
      modelResponse,
      generatedDraft: null,
      failureClass: "empty_model_output",
      failureReason: "missing_generated_draft"
    };
  }

  return {
    ...baseResult,
    status: "executed",
    providerRequest,
    modelRequest,
    providerResponse,
    modelResponse,
    generatedDraft,
    failureClass: null,
    failureReason: null
  };
}

function buildInvokerFailureResult(baseResult, error) {
  return {
    ...baseResult,
    status: "failed",
    providerRequest: null,
    modelRequest: summarizeModelRequest(
      null,
      baseResult.modelMessageContract,
      baseResult.executablePromptPayload
    ),
    providerResponse: null,
    modelResponse: null,
    generatedDraft: null,
    failureClass: "provider_invocation_error",
    failureReason: error instanceof Error ? error.message : String(error || "provider_invocation_error")
  };
}

function runFirstDraftNode({
  runtimeExecutionBundleV2 = null,
  providerInvoker = null,
  modelInvoker = null
} = {}) {
  const bundle = runtimeExecutionBundleV2 || null;
  if (!bundle) {
    return buildMissingRuntimeExecutionBundleResult();
  }

  const card = bundle?.firstDraftCard || null;
  if (!card) {
    return buildCardMissingResult();
  }

  const promptContract = buildFirstDraftPromptContract({
    firstDraftCard: card,
    draftCheckCard: bundle?.draftCheckCard || null,
    finisherCard: bundle?.finisherCard || null
  });
  const executablePromptPayload = buildExecutableFirstDraftPromptPayload({
    promptContract
  });
  const diagnosticsPayload = buildDiagnosticsPayload({
    promptContract,
    executablePromptPayload
  });
  const modelMessageContract = buildFirstDraftModelMessageContract({
    executablePromptPayload
  });
  const structuredOutputContract = card?.structuredOutputContract || card?.nodeRuntimeConfig?.structuredOutput || null;
  const textOutputMode = hasReadyTextOutputContract(structuredOutputContract);
  const baseResult = buildBaseExecutionResult({
    bundle,
    card,
    promptContract,
    executablePromptPayload,
    diagnosticsPayload,
    modelMessageContract
  });
  if (modelMessageContract?.messageContractStatus !== "ready") {
    return {
      ...baseResult,
      status: "missing_model_message_contract",
      failureClass: "missing_model_message_contract",
      failureReason: "missing_first_draft_model_message_contract"
    };
  }
  if (!hasReadyStructuredOutputContract(structuredOutputContract) && !textOutputMode) {
    return {
      ...baseResult,
      status: "failed",
      providerRequest: null,
      modelRequest: summarizeModelRequest(
        null,
        modelMessageContract,
        executablePromptPayload
      ),
      providerResponse: null,
      modelResponse: null,
      generatedDraft: null,
      failureClass: "missing_generated_draft_output_contract",
      failureReason: "missing_generated_draft_output_contract"
    };
  }
  const invoker = typeof providerInvoker === "function"
    ? providerInvoker
    : (typeof modelInvoker === "function" ? modelInvoker : null);

  if (!invoker) {
    return baseResult;
  }

  const invokerInput = buildInvokerInput({
    bundle,
    promptContract,
    executablePromptPayload,
    modelMessageContract,
    inputSourceTrace: baseResult.inputSourceTrace
  });

  try {
    const invokerOutput = invoker(invokerInput);
    if (isPromiseLike(invokerOutput)) {
      return invokerOutput
        .then((output) => finalizeExecutionResult({
          baseResult,
          invokerOutput: output,
          invokerInput,
          structuredOutputContract
        }))
        .catch((error) => buildInvokerFailureResult(baseResult, error));
    }

    return finalizeExecutionResult({
      baseResult,
      invokerOutput,
      invokerInput,
      structuredOutputContract
    });
  } catch (error) {
    return buildInvokerFailureResult(baseResult, error);
  }
}

module.exports = {
  runFirstDraftNode
};
