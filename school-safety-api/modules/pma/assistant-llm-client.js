"use strict";

function normalizeJsonText(content) {
  const text = String(content || "").trim();
  if (!text.startsWith("```")) {
    return text;
  }

  return text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function safeParseJson(content) {
  return safeParseJsonDetailed(content).value;
}

function safeParseJsonDetailed(content) {
  const candidates = buildJsonParseCandidates(content);
  for (const candidate of candidates) {
    try {
      return {
        value: JSON.parse(candidate.text),
        strategy: candidate.strategy
      };
    } catch (error) {
      continue;
    }
  }

  return {
    value: null,
    strategy: null
  };
}

function isArkResponsesProvider(provider) {
  return [
    "ark-responses",
    "volcengine-ark-responses",
    "doubao-responses"
  ].includes(String(provider || "").trim());
}

function readConfig(overrides = {}) {
  return {
    provider: overrides.provider || process.env.SCHOOL_SAFETY_LLM_PROVIDER || "openai-compatible",
    apiUrl: overrides.apiUrl || process.env.SCHOOL_SAFETY_LLM_API_URL || "",
    apiKey: overrides.apiKey || process.env.SCHOOL_SAFETY_LLM_API_KEY || "",
    model: overrides.model || process.env.SCHOOL_SAFETY_LLM_MODEL || "qwen3-max",
    authMode: overrides.authMode || process.env.SCHOOL_SAFETY_LLM_AUTH_MODE || "bearer",
    responseFormat: overrides.responseFormat || process.env.SCHOOL_SAFETY_LLM_RESPONSE_FORMAT || "auto",
    temperature: Number.isFinite(overrides.temperature) ? overrides.temperature : 0.1,
    timeoutMs: Number.isFinite(overrides.timeoutMs) ? overrides.timeoutMs : 12000,
    maxTokens: Number.isFinite(overrides.maxTokens) ? overrides.maxTokens : 1200
  };
}

function summarizeApiUrl(apiUrl) {
  const raw = String(apiUrl || "").trim();
  if (!raw) {
    return null;
  }

  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return raw.split("?")[0] || raw;
  }
}

function applyRuntimeEnvironmentOverrides(config = {}) {
  const resolved = {
    ...config,
    ...(process.env.SCHOOL_SAFETY_LLM_PROVIDER ? { provider: process.env.SCHOOL_SAFETY_LLM_PROVIDER } : {}),
    ...(process.env.SCHOOL_SAFETY_LLM_API_URL ? { apiUrl: process.env.SCHOOL_SAFETY_LLM_API_URL } : {}),
    ...(process.env.SCHOOL_SAFETY_LLM_API_KEY ? { apiKey: process.env.SCHOOL_SAFETY_LLM_API_KEY } : {}),
    ...(process.env.SCHOOL_SAFETY_LLM_MODEL ? { model: process.env.SCHOOL_SAFETY_LLM_MODEL } : {}),
    ...(process.env.SCHOOL_SAFETY_LLM_AUTH_MODE ? { authMode: process.env.SCHOOL_SAFETY_LLM_AUTH_MODE } : {}),
    ...(process.env.SCHOOL_SAFETY_LLM_RESPONSE_FORMAT ? { responseFormat: process.env.SCHOOL_SAFETY_LLM_RESPONSE_FORMAT } : {})
  };

  const preferNodeModelConfig = Boolean(config?.preferNodeModelConfig);
  if (!preferNodeModelConfig) {
    return resolved;
  }

  return {
    ...resolved,
    ...(config?.provider ? { provider: config.provider } : {}),
    ...(config?.apiUrl ? { apiUrl: config.apiUrl } : {}),
    ...(config?.apiKey ? { apiKey: config.apiKey } : {}),
    ...(config?.model ? { model: config.model } : {}),
    ...(config?.authMode ? { authMode: config.authMode } : {}),
    ...(config?.responseFormat ? { responseFormat: config.responseFormat } : {})
  };
}

function shouldAttachJsonResponseFormat(resolvedConfig = {}) {
  const responseFormat = String(resolvedConfig.responseFormat || "auto").trim().toLowerCase();
  if (["disabled", "off", "none", "text"].includes(responseFormat)) {
    return false;
  }
  if (["enabled", "force", "json", "json_object", "on"].includes(responseFormat)) {
    return true;
  }

  const apiUrl = String(resolvedConfig.apiUrl || "").trim().toLowerCase();
  const model = String(resolvedConfig.model || "").trim().toLowerCase();
  const isVolcengineChatCompletions = apiUrl.includes("volces.com/api/v3/chat/completions");
  const isArkEndpointModel = model.startsWith("ep-");

  if (isVolcengineChatCompletions || isArkEndpointModel) {
    return false;
  }

  return true;
}

function classifyFailureClass({
  httpStatus,
  rawBodyPreview,
  errorName,
  parsedContent,
  content,
  recoveredFromText,
  providerErrorCategory,
  providerInvoked,
  transportInvoked,
  isConfigured,
  skipReason
}) {
  const preview = String(rawBodyPreview || "");
  if (isConfigured === false || skipReason === "config_missing") {
    return "config_missing";
  }
  if (transportInvoked === false) {
    return "execution_skipped";
  }
  if (providerInvoked === false) {
    return "llm_not_invoked";
  }
  if (providerErrorCategory === "provider_business_error") {
    return "provider_business_error";
  }
  if (providerErrorCategory === "provider_protocol_error") {
    return "provider_protocol_error";
  }
  if (httpStatus === 429 && /quota|Allocated quota exceeded|Throttling/i.test(preview)) {
    return "provider_quota_blocked";
  }
  if (errorName === "AbortError" || errorName === "TimeoutError") {
    return "timeout";
  }
  if (errorName === "SyntaxError") {
    return "response_parse_error";
  }
  if (errorName) {
    return "provider_request_failed";
  }
  if (httpStatus && httpStatus >= 500) {
    return "provider_server_error";
  }
  if (httpStatus && httpStatus >= 400) {
    return "provider_request_error";
  }
  if (recoveredFromText) {
    return null;
  }
  if (!parsedContent && !String(content || "").trim()) {
    return "empty_content";
  }
  if (!parsedContent) {
    return "invalid_json";
  }
  return null;
}

function buildArkResponsesInput(messages) {
  return (Array.isArray(messages) ? messages : [])
    .filter((message) => message?.role !== "system" && message?.role !== "developer")
    .map((message) => {
      const role = message?.role === "assistant" ? "assistant" : "user";
      return {
        role,
        content: [
          {
            type: role === "assistant" ? "output_text" : "input_text",
            text: String(message?.content || "")
          }
        ]
      };
    });
}

function buildArkResponsesInstructions(messages) {
  return (Array.isArray(messages) ? messages : [])
    .filter((message) => message?.role === "system" || message?.role === "developer")
    .map((message) => String(message?.content || "").trim())
    .filter(Boolean)
    .join("\n\n");
}

function buildRequestBody(resolvedConfig, messages) {
  if (isArkResponsesProvider(resolvedConfig.provider)) {
    const instructions = buildArkResponsesInstructions(messages);
    return {
      model: resolvedConfig.model,
      temperature: resolvedConfig.temperature,
      max_output_tokens: resolvedConfig.maxTokens,
      ...(instructions ? { instructions } : {}),
      input: buildArkResponsesInput(messages)
    };
  }

  return {
    model: resolvedConfig.model,
    temperature: resolvedConfig.temperature,
    max_tokens: resolvedConfig.maxTokens,
    ...(shouldAttachJsonResponseFormat(resolvedConfig)
      ? {
          response_format: {
            type: "json_object"
          }
        }
      : {}),
    messages: Array.isArray(messages) ? messages : []
  };
}

function buildJsonParseCandidates(content) {
  const normalized = normalizeJsonText(content);
  const candidates = [];
  const seen = new Set();
  const pushCandidate = (strategy, text) => {
    const trimmed = String(text || "").trim();
    if (!trimmed || seen.has(trimmed)) {
      return;
    }
    seen.add(trimmed);
    candidates.push({ strategy, text: trimmed });
  };

  pushCandidate("direct", normalized);

  const fencedMatches = normalized.match(/```(?:json)?\s*[\s\S]*?\s*```/ig) || [];
  for (const match of fencedMatches) {
    pushCandidate("fenced_block", normalizeJsonText(match));
  }

  pushCandidate("balanced_object", findBalancedJsonCandidate(normalized, "{", "}"));
  pushCandidate("balanced_array", findBalancedJsonCandidate(normalized, "[", "]"));

  return candidates;
}

function findBalancedJsonCandidate(text, openChar, closeChar) {
  const source = String(text || "");
  for (let start = 0; start < source.length; start += 1) {
    if (source[start] !== openChar) {
      continue;
    }
    let depth = 0;
    let inString = false;
    let escaping = false;
    for (let index = start; index < source.length; index += 1) {
      const char = source[index];
      if (escaping) {
        escaping = false;
        continue;
      }
      if (char === "\\") {
        escaping = true;
        continue;
      }
      if (char === "\"") {
        inString = !inString;
        continue;
      }
      if (inString) {
        continue;
      }
      if (char === openChar) {
        depth += 1;
      } else if (char === closeChar) {
        depth -= 1;
        if (depth === 0) {
          return source.slice(start, index + 1);
        }
      }
    }
  }
  return "";
}

function uniqueStrings(items = []) {
  return Array.from(new Set(items.filter(Boolean)));
}

function readTextSegments(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) {
    return [];
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => readTextSegments(item, depth + 1));
  }

  if (typeof value !== "object") {
    return [];
  }

  return uniqueStrings([
    ...readTextSegments(value.output_text, depth + 1),
    ...readTextSegments(value.text, depth + 1),
    ...readTextSegments(value.value, depth + 1),
    ...readTextSegments(value.content, depth + 1),
    ...readTextSegments(value.message, depth + 1)
  ]);
}

function collectResponseTextCaptures(data, provider) {
  const captures = [];
  const appendCapture = (source, value) => {
    const segments = uniqueStrings(readTextSegments(value));
    if (segments.length === 0) {
      return;
    }
    captures.push({
      source,
      segments
    });
  };

  if (isArkResponsesProvider(provider)) {
    appendCapture("output_text", data?.output_text);
    appendCapture("response_output_text", data?.response?.output_text);
    appendCapture("output_content", data?.output);
    appendCapture("message_content", data?.message?.content);
  } else {
    appendCapture("choices_message_content", data?.choices?.[0]?.message?.content);
    appendCapture("message_content", data?.message?.content);
    appendCapture("output_text", data?.output_text);
  }

  return captures;
}

function extractResponseContent(data, provider) {
  const captures = collectResponseTextCaptures(data, provider);
  const text = uniqueStrings(captures.flatMap((item) => item.segments)).join("\n").trim();
  return {
    text,
    sources: uniqueStrings(captures.map((item) => item.source))
  };
}

function hasResponseContentContainer(data, provider) {
  if (!data || typeof data !== "object") {
    return false;
  }

  if (isArkResponsesProvider(provider)) {
    return Boolean(
      typeof data?.output_text === "string"
      || Array.isArray(data?.output)
      || data?.response?.output_text !== undefined
      || data?.message?.content !== undefined
    );
  }

  return Boolean(
    Array.isArray(data?.choices)
    || data?.message?.content !== undefined
    || data?.output_text !== undefined
  );
}

function readProviderErrorEnvelope(data, provider) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }

  const nestedBody = data?.body && typeof data.body === "object" && !Array.isArray(data.body)
    ? data.body
    : null;
  const statusCandidates = [
    data?.status,
    nestedBody?.status,
    data?.error?.status,
    data?.code,
    nestedBody?.code
  ].filter((value) => value !== undefined && value !== null && value !== "");
  const rawStatus = statusCandidates[0] ?? null;
  const rawMsg = [
    data?.msg,
    data?.message,
    data?.error?.message,
    nestedBody?.msg,
    nestedBody?.message
  ].find((value) => typeof value === "string" && value.trim()) || null;
  const providerErrorCode = [
    data?.error?.code,
    data?.code,
    nestedBody?.code,
    Number.isFinite(Number(rawStatus)) ? String(rawStatus) : null
  ].find((value) => value !== undefined && value !== null && String(value).trim()) || null;
  const rawBodyKeys = nestedBody ? Object.keys(nestedBody).slice(0, 12) : [];
  const numericStatus = Number(rawStatus);
  const hasNumericStatus = Number.isFinite(numericStatus);
  const hasContentContainer = hasResponseContentContainer(data, provider);
  const looksLikeFailureStatus = hasNumericStatus
    ? ![0, 200].includes(numericStatus)
    : (typeof rawStatus === "string" && /^(?:error|failed|fail|invalid)$/i.test(rawStatus));
  const looksLikeErrorEnvelope = Boolean(
    looksLikeFailureStatus
    || rawMsg
    || providerErrorCode
    || rawBodyKeys.length > 0
  );

  if (!looksLikeErrorEnvelope || hasContentContainer) {
    return null;
  }

  const providerErrorCategory = looksLikeFailureStatus
    ? "provider_business_error"
    : "provider_protocol_error";

  return {
    rawProviderStatus: rawStatus,
    rawProviderMsg: rawMsg,
    rawBodyKeys,
    providerErrorCode,
    providerErrorCategory,
    rawBodyPreview: JSON.stringify({
      status: rawStatus,
      msg: rawMsg,
      code: providerErrorCode,
      bodyKeys: rawBodyKeys
    }).slice(0, 280)
  };
}

function detectValueKind(value) {
  if (Array.isArray(value)) {
    return "array";
  }
  if (value === null || value === undefined) {
    return "nullish";
  }
  return typeof value;
}

function buildResponseStructureSummary(data, provider) {
  const output = Array.isArray(data?.output) ? data.output : [];
  const outputContent = output.flatMap((item) => Array.isArray(item?.content) ? item.content : []);
  const providerError = readProviderErrorEnvelope(data, provider);
  let responsePattern = "unknown_json";

  if (providerError) {
    responsePattern = "business_error_envelope";
  } else if (isArkResponsesProvider(provider)) {
    responsePattern = output.length > 0 || typeof data?.output_text === "string"
      ? "responses_api"
      : "unknown_json";
  } else if (Array.isArray(data?.choices)) {
    responsePattern = "chat_completions";
  }

  return {
    provider: provider || null,
    topLevelKeys: Object.keys(data || {}).slice(0, 12),
    outputCount: output.length,
    outputTypes: uniqueStrings(output.map((item) => item?.type || null)).slice(0, 8),
    outputContentTypes: uniqueStrings(outputContent.map((item) => item?.type || null)).slice(0, 8),
    choicesCount: Array.isArray(data?.choices) ? data.choices.length : 0,
    hasOutputText: typeof data?.output_text === "string" && data.output_text.trim().length > 0,
    messageContentKind: detectValueKind(data?.message?.content),
    choiceMessageContentKind: detectValueKind(data?.choices?.[0]?.message?.content),
    responseStatus: data?.status || null,
    incompleteReason: data?.incomplete_details?.reason || null,
    rawStatus: providerError?.rawProviderStatus ?? data?.status ?? data?.body?.status ?? null,
    rawMsg: providerError?.rawProviderMsg ?? data?.msg ?? data?.message ?? data?.body?.msg ?? null,
    rawBodyKeys: providerError?.rawBodyKeys || (data?.body && typeof data.body === "object" && !Array.isArray(data.body)
      ? Object.keys(data.body).slice(0, 12)
      : []),
    providerErrorCode: providerError?.providerErrorCode || null,
    providerErrorCategory: providerError?.providerErrorCategory || null,
    responsePattern
  };
}

function isDraftGenerationNode(config = {}) {
  return ["tr.first_draft", "tr.repair"].includes(String(config?.nodeId || "").trim());
}

function normalizePlainDraftText(content) {
  return normalizeJsonText(content)
    .replace(/\r\n?/g, "\n")
    .replace(/^\s*```(?:text|markdown)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
}

function findDraftVariantMarkers(text) {
  const source = String(text || "");
  const markerRegex = /(?:^|\n)\s*(?:[-*•]\s*)?(?:版本|方案|备选|候选|草稿|改写稿?)\s*[一二三四五六七八九十\dA-Za-z]+[：:、.\-\s]+/g;
  const markers = [];
  let match = markerRegex.exec(source);
  while (match) {
    markers.push({
      start: match.index,
      end: markerRegex.lastIndex
    });
    match = markerRegex.exec(source);
  }
  return markers;
}

function splitDraftVariants(text) {
  const source = String(text || "").trim();
  const markers = findDraftVariantMarkers(source);
  if (markers.length === 0) {
    return [source].filter(Boolean);
  }

  return markers.map((marker, index) => {
    const nextStart = markers[index + 1]?.start ?? source.length;
    return source.slice(marker.end, nextStart).trim();
  }).filter(Boolean);
}

function stripDraftLineLabel(line) {
  return String(line || "")
    .replace(/^\s*(?:[-*•]\s*)?(?:标题|title)\s*[：:]\s*/i, "")
    .replace(/^\s*(?:[-*•]\s*)?(?:正文|body|内容|提醒正文)\s*[：:]\s*/i, "")
    .replace(/^\s*(?:[-*•]\s*)?(?:sections?|段落|结构)\s*[：:]\s*/i, "")
    .replace(/^\s*(?:[-*•]\s*)?(?:版本|方案|备选|候选|草稿|改写稿?)\s*[一二三四五六七八九十\dA-Za-z]+[：:、.\-\s]+/i, "")
    .trim();
}

function extractPlainDraftFields(text, config = {}) {
  const rawLines = String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const bodyLines = [];
  let title = "";

  for (const line of rawLines) {
    if (/^(?:以下|当然|好的|可以|这里是|下面是).{0,24}(?:版本|方案|提醒|草稿)/.test(line)) {
      continue;
    }
    if (/^(?:标题|title)\s*[：:]/i.test(line)) {
      title = stripDraftLineLabel(line);
      continue;
    }
    const cleaned = stripDraftLineLabel(line)
      .replace(/^\s*(?:\d+[.)、]|[一二三四五六七八九十]+[、.)]|[-*•])\s*/, "")
      .trim();
    if (cleaned) {
      bodyLines.push(cleaned);
    }
  }

  const singleParagraphFallback = Boolean(config?.singleParagraphFallback);
  const body = singleParagraphFallback && bodyLines.length <= 6
    ? bodyLines.join("；")
    : bodyLines.join("\n");

  return {
    title,
    body: body.trim(),
    sections: []
  };
}

function coerceSingleDraftText(content, config = {}) {
  const normalized = normalizePlainDraftText(content);
  if (!normalized) {
    return "";
  }

  const variants = splitDraftVariants(normalized);
  const selected = variants.find((item) => stripDraftLineLabel(item).length > 0) || normalized;
  return selected.trim();
}

function coerceDraftOutputFromText(content, config = {}) {
  const text = coerceSingleDraftText(content, config);
  if (!text || !isDraftGenerationNode(config)) {
    return null;
  }

  const draftFields = extractPlainDraftFields(text, config);
  if (draftFields.body || draftFields.title) {
    return draftFields;
  }

  return {
    title: "",
    body: text,
    sections: []
  };
}

function sizeLevel(length = 0) {
  if (length >= 32000) {
    return "xlarge";
  }
  if (length >= 18000) {
    return "large";
  }
  if (length >= 9000) {
    return "medium";
  }
  if (length >= 3000) {
    return "small";
  }
  return "tiny";
}

class AssistantLlmClient {
  constructor(config = {}, fetchImpl = global.fetch) {
    this.config = readConfig(config);
    this.fetchImpl = fetchImpl;
  }

  isConfigured(configOverride = {}) {
    const resolvedConfig = {
      ...this.config,
      ...(configOverride || {})
    };

    return Boolean(this.fetchImpl && resolvedConfig.apiUrl && resolvedConfig.model);
  }

  buildHeaders(configOverride = {}) {
    const resolvedConfig = {
      ...this.config,
      ...(configOverride || {})
    };
    const headers = {
      "Content-Type": "application/json"
    };

    if (resolvedConfig.apiKey) {
      if (resolvedConfig.authMode === "header") {
        headers["x-api-key"] = resolvedConfig.apiKey;
      } else {
        headers.Authorization = `Bearer ${resolvedConfig.apiKey}`;
      }
    }

    return headers;
  }

  async invokeJson({ messages, config = {} } = {}) {
    const detailed = await this.invokeJsonDetailed({ messages, config });
    return detailed.modelOutput;
  }

  async invokeJsonDetailed({ messages, config = {} } = {}) {
    const resolvedConfig = {
      ...this.config,
      ...(config || {})
    };
    const runtimeConfig = applyRuntimeEnvironmentOverrides(resolvedConfig);
    const startedAt = Date.now();
    const requestBody = JSON.stringify(buildRequestBody(runtimeConfig, messages));
    const requestBodyLength = requestBody.length;
    const requestBodySizeLevel = sizeLevel(requestBodyLength);
    const baseRouteMeta = {
      transportInvoked: false,
      providerInvoked: false,
      isConfigured: Boolean(this.fetchImpl && runtimeConfig.apiUrl && runtimeConfig.model),
      skipReason: null,
      httpStatus: null,
      elapsedMs: 0,
      requestBodyLength,
      requestBodySizeLevel,
      contentLength: 0,
      nonEmptyContent: false,
      responseStructureSummary: null
    };

    if (!baseRouteMeta.isConfigured) {
      const skipReason = this.fetchImpl ? "config_missing" : "transport_unavailable";
      const rawFailureClass = this.fetchImpl ? "not_configured" : "transport_unavailable";
      const failureClass = classifyFailureClass({
        transportInvoked: false,
        providerInvoked: false,
        isConfigured: false,
        skipReason
      });
      return {
        modelOutput: null,
        routeMeta: {
          ...baseRouteMeta,
          ok: false,
          skipReason,
          rawFailureClass,
          failureClass,
          mappedFailureClass: failureClass
        }
      };
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), runtimeConfig.timeoutMs)
      : null;

    try {
      baseRouteMeta.transportInvoked = true;
      baseRouteMeta.providerInvoked = true;
      const response = await this.fetchImpl(runtimeConfig.apiUrl, {
        method: "POST",
        headers: this.buildHeaders(runtimeConfig),
        signal: controller?.signal,
        body: requestBody
      });

      if (!response.ok) {
        const rawBodyPreview = typeof response.text === "function"
          ? String(await response.text()).slice(0, 280)
          : "";

        const failureClass = classifyFailureClass({
          httpStatus: response.status,
          rawBodyPreview,
          providerInvoked: true,
          transportInvoked: true,
          isConfigured: true
        });
        return {
          modelOutput: null,
          routeMeta: {
            ...baseRouteMeta,
            ok: false,
            httpStatus: response.status,
            elapsedMs: Date.now() - startedAt,
            rawBodyPreview,
            requestConfigSummary: {
              provider: runtimeConfig.provider || null,
              apiUrlSummary: summarizeApiUrl(runtimeConfig.apiUrl),
              model: runtimeConfig.model || null,
              modelName: runtimeConfig.model || null,
              authMode: runtimeConfig.authMode || null,
              timeoutMs: runtimeConfig.timeoutMs || null,
              maxTokens: runtimeConfig.maxTokens || null
            },
            rawFailureClass: failureClass,
            failureClass,
            mappedFailureClass: failureClass
          }
        };
      }

      const data = await response.json();
      const extraction = extractResponseContent(data, runtimeConfig.provider);
      const providerError = readProviderErrorEnvelope(data, runtimeConfig.provider);
      const parsedResult = safeParseJsonDetailed(extraction.text);
      const parsedContent = parsedResult.value;
      const coercedDraftOutput = parsedContent ? null : coerceDraftOutputFromText(extraction.text, runtimeConfig);
      const failureClass = classifyFailureClass({
        httpStatus: response.status,
        parsedContent,
        content: extraction.text,
        recoveredFromText: Boolean(coercedDraftOutput),
        providerErrorCategory: providerError?.providerErrorCategory || null,
        providerInvoked: true,
        transportInvoked: true,
        isConfigured: true
      });
      return {
        modelOutput: parsedContent || coercedDraftOutput,
        routeMeta: {
          ...baseRouteMeta,
          ok: true,
          httpStatus: response.status,
          elapsedMs: Date.now() - startedAt,
          contentLength: String(extraction.text || "").length,
          nonEmptyContent: Boolean(String(extraction.text || "").trim()),
          hasParsedContent: Boolean(parsedContent),
          parseStrategy: parsedResult.strategy,
          extractedTextSources: extraction.sources,
          coercedDraftOutput: Boolean(coercedDraftOutput),
          rawProviderStatus: providerError?.rawProviderStatus ?? null,
          rawProviderMsg: providerError?.rawProviderMsg ?? null,
          rawBodyPreview: providerError?.rawBodyPreview ?? null,
          rawBodyKeys: providerError?.rawBodyKeys || [],
          providerErrorCode: providerError?.providerErrorCode || null,
          providerErrorCategory: providerError?.providerErrorCategory || null,
          requestConfigSummary: {
            provider: runtimeConfig.provider || null,
            apiUrlSummary: summarizeApiUrl(runtimeConfig.apiUrl),
            model: runtimeConfig.model || null,
            modelName: runtimeConfig.model || null,
            authMode: runtimeConfig.authMode || null,
            timeoutMs: runtimeConfig.timeoutMs || null,
            maxTokens: runtimeConfig.maxTokens || null
          },
          responseStructureSummary: buildResponseStructureSummary(data, runtimeConfig.provider),
          rawFailureClass: failureClass,
          failureClass,
          mappedFailureClass: failureClass
        }
      };
    } catch (error) {
      const failureClass = classifyFailureClass({
        errorName: error?.name,
        providerInvoked: baseRouteMeta.providerInvoked,
        transportInvoked: baseRouteMeta.transportInvoked,
        isConfigured: baseRouteMeta.isConfigured,
        skipReason: baseRouteMeta.skipReason
      });
      return {
        modelOutput: null,
        routeMeta: {
          ...baseRouteMeta,
          ok: false,
          httpStatus: null,
          elapsedMs: Date.now() - startedAt,
          errorName: error?.name || "Error",
          errorMessage: error?.message || "",
          requestConfigSummary: {
            provider: runtimeConfig.provider || null,
            apiUrlSummary: summarizeApiUrl(runtimeConfig.apiUrl),
            model: runtimeConfig.model || null,
            modelName: runtimeConfig.model || null,
            authMode: runtimeConfig.authMode || null,
            timeoutMs: runtimeConfig.timeoutMs || null,
            maxTokens: runtimeConfig.maxTokens || null
          },
          rawFailureClass: failureClass,
          failureClass,
          mappedFailureClass: failureClass
        }
      };
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }
}

function resolveAssistantLlmClient(options = {}) {
  if (options.assistantLlmClient) {
    return options.assistantLlmClient;
  }

  return new AssistantLlmClient(options.assistantLlmConfig, options.fetchImpl);
}

module.exports = {
  AssistantLlmClient,
  resolveAssistantLlmClient
};
