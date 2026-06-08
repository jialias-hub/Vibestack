"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_BINDING_FILE_PATH = "/Users/rick/.codex/secrets/tad-os-runtime-provider.env";
const NODE_BINDING_SLOT_DEFINITIONS = [
  {
    slotKey: "first_draft",
    envSuffix: "FIRST_DRAFT",
    nodeIds: ["tr-v2.first_draft"],
    modelTokens: ["pack_declared_first_draft_model"]
  },
  {
    slotKey: "draft_check",
    envSuffix: "DRAFT_CHECK",
    nodeIds: ["tr-v2.draft_check"],
    modelTokens: ["pack_declared_draft_check_model"]
  },
  {
    slotKey: "repair",
    envSuffix: "REPAIR",
    nodeIds: ["tr-v2.repair"],
    modelTokens: ["pack_declared_repair_model"]
  },
  {
    slotKey: "finisher",
    envSuffix: "FINISHER",
    nodeIds: ["tr-v2.finisher"],
    modelTokens: ["pack_declared_finisher_model"]
  }
];
const NODE_BINDING_SLOT_BY_KEY = new Map(
  NODE_BINDING_SLOT_DEFINITIONS.map((item) => [item.slotKey, item])
);

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      return true;
    })
  );
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function parseMaybeQuotedValue(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) {
    return "";
  }
  if ((raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith("\"") && raw.endsWith("\""))) {
    return raw.slice(1, -1);
  }
  return raw;
}

function parseExportEnvFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return {};
  }

  const content = fs.readFileSync(filePath, "utf8");
  const result = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const normalized = trimmed.startsWith("export ")
      ? trimmed.slice("export ".length)
      : trimmed;
    const equalIndex = normalized.indexOf("=");
    if (equalIndex <= 0) {
      continue;
    }
    const key = normalized.slice(0, equalIndex).trim();
    const value = parseMaybeQuotedValue(normalized.slice(equalIndex + 1));
    if (key) {
      result[key] = value;
    }
  }
  return result;
}

function buildMergedEnv({
  env = process.env,
  bindingFilePath = DEFAULT_BINDING_FILE_PATH
} = {}) {
  return {
    ...parseExportEnvFile(bindingFilePath),
    ...(env || {})
  };
}

function summarizeApiUrl(apiUrl) {
  const raw = normalizeText(apiUrl);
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

function firstNonEmptyText(values = []) {
  for (const value of values) {
    const text = normalizeText(value);
    if (text) {
      return text;
    }
  }
  return null;
}

function buildNodeBindingConfig(mergedEnv = {}, slotDefinition = null) {
  if (!slotDefinition) {
    return {};
  }

  const suffix = slotDefinition.envSuffix;
  const providerKind = firstNonEmptyText([
    mergedEnv[`TAD_OS_PROVIDER_KIND_${suffix}`]
  ]);
  const providerBaseUrl = firstNonEmptyText([
    mergedEnv[`TAD_OS_PROVIDER_BASE_URL_${suffix}`]
  ]);
  const providerAuthMode = firstNonEmptyText([
    mergedEnv[`TAD_OS_PROVIDER_AUTH_MODE_${suffix}`]
  ]);
  const providerNativeApiKey = resolveProviderNativeApiKey({
    mergedEnv,
    providerKind,
    providerBaseUrl
  });
  return compactObject({
    providerKind,
    providerBaseUrl,
    providerAuthMode,
    providerApiKey: firstNonEmptyText([
      mergedEnv[`TAD_OS_PROVIDER_API_KEY_${suffix}`],
      mergedEnv[`TAD_OS_API_KEY_${suffix}`],
      providerNativeApiKey
    ]),
    modelName: firstNonEmptyText([
      mergedEnv[`TAD_OS_MODEL_${suffix}`]
    ])
  });
}

function resolveProviderNativeApiKey({
  mergedEnv = {},
  providerKind = null,
  providerBaseUrl = null
} = {}) {
  const normalizedProviderKind = firstNonEmptyText([
    providerKind,
    mergedEnv.TAD_OS_PROVIDER_KIND
  ]);
  const normalizedProviderBaseUrl = normalizeText(providerBaseUrl);
  if (normalizedProviderKind !== "openai-compatible" || !normalizedProviderBaseUrl) {
    return null;
  }

  if (shouldUseDashScopeExtraBody(normalizedProviderBaseUrl)) {
    return firstNonEmptyText([
      mergedEnv.DASHSCOPE_API_KEY
    ]);
  }

  if (normalizedProviderBaseUrl.includes("ark.cn-beijing.volces.com")) {
    return firstNonEmptyText([
      mergedEnv.ARK_API_KEY
    ]);
  }

  return null;
}

function resolveBindingSlotKey({ nodeId = null, modelNameToken = null } = {}) {
  const normalizedNodeId = normalizeText(nodeId);
  const normalizedModelToken = normalizeText(modelNameToken);

  for (const definition of NODE_BINDING_SLOT_DEFINITIONS) {
    if (definition.nodeIds.includes(normalizedNodeId)) {
      return definition.slotKey;
    }
    if (definition.modelTokens.includes(normalizedModelToken)) {
      return definition.slotKey;
    }
  }

  return null;
}

function resolveDeploymentBinding({
  env = process.env,
  bindingFilePath = DEFAULT_BINDING_FILE_PATH
} = {}) {
  const mergedEnv = buildMergedEnv({ env, bindingFilePath });
  const nodeBindings = Object.fromEntries(
    NODE_BINDING_SLOT_DEFINITIONS.map((definition) => [
      definition.slotKey,
      buildNodeBindingConfig(mergedEnv, definition)
    ])
  );
  return {
    bindingFilePath,
    env: mergedEnv,
    providerKind: normalizeText(mergedEnv.TAD_OS_PROVIDER_KIND) || null,
    providerBaseUrl: normalizeText(mergedEnv.TAD_OS_PROVIDER_BASE_URL) || null,
    providerAuthMode: normalizeText(mergedEnv.TAD_OS_PROVIDER_AUTH_MODE) || "bearer",
    providerApiKey: firstNonEmptyText([
      mergedEnv.TAD_OS_PROVIDER_API_KEY,
      mergedEnv.TAD_OS_API_KEY,
      mergedEnv.DASHSCOPE_API_KEY
    ]),
    modelMap: {
      pack_declared_first_draft_model: normalizeText(mergedEnv.TAD_OS_MODEL_FIRST_DRAFT) || null,
      pack_declared_draft_check_model: normalizeText(mergedEnv.TAD_OS_MODEL_DRAFT_CHECK) || null,
      pack_declared_repair_model: normalizeText(mergedEnv.TAD_OS_MODEL_REPAIR) || null,
      pack_declared_finisher_model: normalizeText(mergedEnv.TAD_OS_MODEL_FINISHER) || null
    },
    nodeBindings
  };
}

function resolvePackDeclaredProvider(providerName, binding = null, slotKey = null) {
  const rawProvider = normalizeText(providerName);
  if (!rawProvider) {
    return null;
  }
  if (rawProvider !== "pack_declared_llm") {
    return rawProvider;
  }
  return firstNonEmptyText([
    binding?.nodeBindings?.[slotKey]?.providerKind,
    binding?.providerKind
  ]);
}

function resolvePackDeclaredModel(modelName, binding = null, slotKey = null) {
  const rawModelName = normalizeText(modelName);
  if (!rawModelName) {
    return null;
  }
  if (slotKey && normalizeText(binding?.nodeBindings?.[slotKey]?.modelName)) {
    return normalizeText(binding.nodeBindings[slotKey].modelName);
  }
  if (binding?.modelMap?.[rawModelName]) {
    return binding.modelMap[rawModelName];
  }
  return rawModelName;
}

function resolveNodeDeploymentConfig(config = {}, binding = null) {
  const slotKey = resolveBindingSlotKey({
    nodeId: config?.nodeId,
    modelNameToken: config?.modelName || config?.model
  });
  const slotBinding = slotKey ? (binding?.nodeBindings?.[slotKey] || null) : null;
  const provider = resolvePackDeclaredProvider(config?.provider, binding, slotKey);
  const modelName = resolvePackDeclaredModel(config?.modelName || config?.model, binding, slotKey);
  const apiUrl = firstNonEmptyText([
    slotBinding?.providerBaseUrl,
    binding?.providerBaseUrl
  ]);
  const authMode = firstNonEmptyText([
    slotBinding?.providerAuthMode,
    binding?.providerAuthMode,
    "bearer"
  ]) || "bearer";
  const slotOverridesProviderBaseUrl =
    normalizeText(slotBinding?.providerBaseUrl).length > 0
    && normalizeText(slotBinding?.providerBaseUrl) !== normalizeText(binding?.providerBaseUrl);
  const apiKey = firstNonEmptyText([
    slotBinding?.providerApiKey,
    slotOverridesProviderBaseUrl ? null : binding?.providerApiKey
  ]);
  const bindingScope = slotBinding && Object.keys(slotBinding).length > 0
    ? `node:${slotKey}`
    : "default";

  return {
    slotKey,
    slotBinding,
    bindingScope,
    provider,
    modelName,
    apiUrl,
    authMode,
    apiKey
  };
}

function buildProviderResponseFormat(structuredOutput = null) {
  if (!isPlainObject(structuredOutput)) {
    return null;
  }
  if (structuredOutput.responseFormat === "json_schema" && isPlainObject(structuredOutput.responseSchema)) {
    return {
      type: "json_schema",
      json_schema: {
        name: String(structuredOutput.policyId || "tad_os_structured_output")
          .replace(/[^A-Za-z0-9_]+/g, "_")
          .slice(0, 64),
        strict: structuredOutput.strict === true,
        schema: structuredOutput.responseSchema
      }
    };
  }
  if (structuredOutput.responseFormat === "json_object") {
    return { type: "json_object" };
  }
  return null;
}

function extractJsonCandidate(text) {
  const raw = normalizeText(text);
  if (!raw) {
    return null;
  }
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  if (candidate.startsWith("{") && candidate.endsWith("}")) {
    return candidate;
  }
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return null;
}

function parseModelOutput(content, nodeId) {
  const jsonCandidate = extractJsonCandidate(content);
  if (jsonCandidate) {
    try {
      return JSON.parse(jsonCandidate);
    } catch {
      // 开头的标题花括号等文本有时会被误识别成 JSON 片段，解析失败后退回普通文本路径。
    }
  }
  const text = normalizeText(content);
  if (!text) {
    return null;
  }
  return text;
}

function classifyFetchError(error) {
  if (error?.name === "AbortError") {
    return {
      failureClass: "timeout",
      rawFailureClass: "AbortError",
      providerErrorCode: "AbortError"
    };
  }
  return {
    failureClass: "provider_request_failed",
    rawFailureClass: error?.name || "Error",
    providerErrorCode: error?.code || null
  };
}

function shouldUseDashScopeExtraBody(apiUrl = "") {
  const raw = normalizeText(apiUrl);
  if (!raw) {
    return false;
  }
  try {
    const parsed = new URL(raw);
    return parsed.hostname === "dashscope.aliyuncs.com";
  } catch {
    return raw.includes("dashscope.aliyuncs.com");
  }
}

function isArkCodingApiUrl(apiUrl = "") {
  const raw = normalizeText(apiUrl);
  if (!raw) {
    return false;
  }
  try {
    const parsed = new URL(raw);
    return parsed.hostname === "ark.cn-beijing.volces.com"
      && /\/api\/coding\/v\d+\/chat\/completions$/u.test(parsed.pathname);
  } catch {
    return raw.includes("ark.cn-beijing.volces.com/api/coding/");
  }
}

function buildEffectiveProviderResponseFormat({
  structuredOutput = null,
  apiUrl = null
} = {}) {
  const requestedResponseFormat = buildProviderResponseFormat(structuredOutput);
  if (!requestedResponseFormat) {
    return {
      requestedResponseFormat: null,
      appliedResponseFormat: null,
      omittedReason: null
    };
  }

  if (isArkCodingApiUrl(apiUrl)) {
    return {
      requestedResponseFormat,
      appliedResponseFormat: null,
      omittedReason: "provider_endpoint_does_not_support_response_format"
    };
  }

  return {
    requestedResponseFormat,
    appliedResponseFormat: requestedResponseFormat,
    omittedReason: null
  };
}

function buildThinkingPayload({
  thinkingType = null,
  apiUrl = null
} = {}) {
  const normalizedThinkingType = normalizeText(thinkingType).toLowerCase();
  if (!normalizedThinkingType) {
    return {};
  }

  if (shouldUseDashScopeExtraBody(apiUrl)) {
    return {
      extra_body: {
        enable_thinking: !["disabled", "none", "off"].includes(normalizedThinkingType)
      }
    };
  }

  return {
    thinking: {
      type: normalizedThinkingType
    }
  };
}

function createDeploymentBoundAssistantLlmClient({
  env = process.env,
  bindingFilePath = DEFAULT_BINDING_FILE_PATH,
  fetchImpl = globalThis.fetch
} = {}) {
  const binding = resolveDeploymentBinding({ env, bindingFilePath });

  return {
    async invokeJsonDetailed({ messages, config = {} }) {
      const started = Date.now();
      const deploymentConfig = resolveNodeDeploymentConfig(config, binding);
      const provider = deploymentConfig.provider;
      const modelName = deploymentConfig.modelName;
      const apiUrl = deploymentConfig.apiUrl;
      const apiKey = deploymentConfig.apiKey;
      const authMode = deploymentConfig.authMode || "bearer";
      const nodeId = normalizeText(config.nodeId) || null;
      const timeoutMs = Number(config.timeoutMs || 30000);
      const maxTokens = Number(config.maxTokens || 1200);
      const thinkingType = normalizeText(config.thinkingType || config.reasoningMode || config.thinking?.type) || null;
      const responseFormatDecision = buildEffectiveProviderResponseFormat({
        structuredOutput: config.structuredOutput || null,
        apiUrl
      });
      const responseFormat = responseFormatDecision.appliedResponseFormat;
      const requestConfigSummary = compactObject({
        provider,
        apiUrlSummary: summarizeApiUrl(apiUrl),
        modelName,
        timeoutMs,
        maxTokens,
        thinkingType,
        responseFormatType: responseFormatDecision.requestedResponseFormat?.type || null,
        responseFormatAppliedType: responseFormat?.type || null,
        responseFormatOmittedReason: responseFormatDecision.omittedReason || null,
        bindingScope: deploymentConfig.bindingScope,
        bindingSlotKey: deploymentConfig.slotKey,
        bindingFilePath
      });

      if (provider !== "openai-compatible" || !apiUrl || !apiKey || !modelName || typeof fetchImpl !== "function") {
        return {
          modelOutput: null,
          routeMeta: {
            ok: false,
            providerInvoked: false,
            failureClass: "config_missing",
            elapsedMs: Date.now() - started,
            requestConfigSummary
          }
        };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      let httpStatus = null;
      let contentLength = 0;

      try {
        const requestBody = {
          model: modelName,
          messages: Array.isArray(messages) ? messages : [],
          max_tokens: maxTokens,
          ...buildThinkingPayload({
            thinkingType,
            apiUrl
          })
        };
        if (responseFormat) {
          requestBody.response_format = responseFormat;
        }

        const response = await fetchImpl(apiUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: authMode === "bearer" ? `Bearer ${apiKey}` : apiKey
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal
        });
        httpStatus = response.status;
        const rawText = await response.text();
        contentLength = Buffer.byteLength(rawText || "");
        let data = null;
        try {
          data = rawText ? JSON.parse(rawText) : null;
        } catch {
          data = null;
        }

        if (!response.ok) {
          return {
            modelOutput: null,
            routeMeta: {
              ok: false,
              providerInvoked: true,
              httpStatus,
              elapsedMs: Date.now() - started,
              contentLength,
              failureClass: httpStatus === 401 || httpStatus === 403 ? "auth_error" : "provider_http_error",
              providerErrorCode: data?.error?.code || data?.code || String(httpStatus),
              requestConfigSummary
            }
          };
        }

        const content = data?.choices?.[0]?.message?.content
          || data?.choices?.[0]?.text
          || data?.output_text
          || data?.message?.content
          || "";
        return {
          modelOutput: parseModelOutput(content, nodeId),
          routeMeta: {
            ok: true,
            providerInvoked: true,
            httpStatus,
            elapsedMs: Date.now() - started,
            contentLength,
            failureClass: null,
            requestConfigSummary
          },
          usage: data?.usage || null
        };
      } catch (error) {
        return {
          modelOutput: null,
          routeMeta: {
            ok: false,
            providerInvoked: true,
            httpStatus,
            elapsedMs: Date.now() - started,
            contentLength,
            requestConfigSummary,
            ...classifyFetchError(error)
          }
        };
      } finally {
        clearTimeout(timeout);
      }
    }
  };
}

module.exports = {
  DEFAULT_BINDING_FILE_PATH,
  parseExportEnvFile,
  resolveDeploymentBinding,
  resolveBindingSlotKey,
  resolveNodeDeploymentConfig,
  createDeploymentBoundAssistantLlmClient
};
