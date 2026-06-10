"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { parseJsonIfPossible } = require("./core-kernel");

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function normalizeEnvSegment(value) {
  return normalizeText(value)
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .toUpperCase();
}

function toPositiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value || ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readSimpleEnvFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return {};
  }

  const source = fs.readFileSync(filePath, "utf8");
  const result = {};
  for (const rawLine of source.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    result[key] = value;
  }
  return result;
}

function resolveMergedEnv({ projectRoot, env = process.env } = {}) {
  const envFile = projectRoot ? path.resolve(projectRoot, ".env.tad-native") : null;
  return {
    ...readSimpleEnvFile(envFile),
    ...env
  };
}

function buildNormalizedModelBinding(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const normalized = compactObject({
    providerKind: normalizeText(value.providerKind || value.provider_kind) || null,
    providerBaseUrl: normalizeText(value.providerBaseUrl || value.provider_base_url) || null,
    providerApiKeyEnvName: normalizeText(
      value.providerApiKeyEnvName
      || value.provider_api_key_env_name
      || value.providerApiKeyEnv
      || value.provider_api_key_env
    ) || null,
    providerApiKey: normalizeText(
      value.providerApiKey
      || value.provider_api_key
    ) || null,
    model: normalizeText(value.model) || null,
    thinkingType: normalizeText(value.thinkingType || value.thinking_type) || null
  });
  return Object.keys(normalized).length > 0 ? normalized : null;
}

function buildDefaultModelBinding(mergedEnv = {}) {
  const normalized = compactObject({
    providerKind: normalizeText(mergedEnv.TAD_OS_NATIVE_PROVIDER_KIND) || null,
    providerBaseUrl: normalizeText(mergedEnv.TAD_OS_NATIVE_PROVIDER_BASE_URL) || null,
    providerApiKeyEnvName: normalizeText(mergedEnv.TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME) || null,
    model: normalizeText(mergedEnv.TAD_OS_NATIVE_MODEL) || null,
    thinkingType: normalizeText(mergedEnv.TAD_OS_NATIVE_THINKING_TYPE) || null
  });
  return Object.keys(normalized).length > 0 ? normalized : null;
}

function buildTaskScopedModelBinding(executionRequest = {}, mergedEnv = {}) {
  const profile = normalizeEnvSegment(executionRequest.roleProfile);
  if (!profile) {
    return null;
  }
  const normalized = compactObject({
    providerKind: normalizeText(mergedEnv[`TAD_OS_NATIVE_${profile}_PROVIDER_KIND`]) || null,
    providerBaseUrl: normalizeText(mergedEnv[`TAD_OS_NATIVE_${profile}_PROVIDER_BASE_URL`]) || null,
    providerApiKeyEnvName: normalizeText(mergedEnv[`TAD_OS_NATIVE_${profile}_PROVIDER_API_KEY_ENV_NAME`]) || null,
    model: normalizeText(mergedEnv[`TAD_OS_NATIVE_${profile}_MODEL`]) || null,
    thinkingType: normalizeText(mergedEnv[`TAD_OS_NATIVE_${profile}_THINKING_TYPE`]) || null
  });
  return Object.keys(normalized).length > 0 ? normalized : null;
}

function mergeModelBinding(defaultBinding = null, taskScopedBinding = null, explicitBinding = null) {
  const merged = compactObject({
    ...(defaultBinding || {}),
    ...(taskScopedBinding || {}),
    ...(explicitBinding || {})
  });
  return Object.keys(merged).length > 0 ? merged : null;
}

function resolveBindingAppliedScopes({
  defaultBinding = null,
  taskScopedBinding = null,
  explicitBinding = null
} = {}) {
  return [
    defaultBinding ? "default_env" : null,
    taskScopedBinding ? "task_scoped_env" : null,
    explicitBinding ? "explicit_request" : null
  ].filter(Boolean);
}

function buildPublicModelBinding(value = null) {
  const normalized = buildNormalizedModelBinding(value);
  if (!normalized) {
    return null;
  }
  const publicBinding = { ...normalized };
  delete publicBinding.providerApiKey;
  return publicBinding;
}

function normalizeChatCompletionsUrl(rawUrl) {
  const text = normalizeText(rawUrl);
  if (!text) {
    return "";
  }
  if (/\/chat\/completions\/?$/u.test(text)) {
    return text;
  }
  return `${text.replace(/\/+$/u, "")}/chat/completions`;
}

function extractAssistantTextFromContent(content) {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }
        if (item && typeof item === "object") {
          return normalizeText(item.text || item.content || item.value) || "";
        }
        return "";
      })
      .filter(Boolean)
      .join("\n")
      .trim();
  }
  if (content && typeof content === "object") {
    return normalizeText(content.text || content.content || content.value);
  }
  return "";
}

function buildNativeRequestMessages(adapterRequest = {}) {
  const prompt = adapterRequest.executionRequest?.prompt || {};
  const message = normalizeText(prompt.message);
  const appendix = normalizeText(prompt.appendix);
  const content = [message, appendix].filter(Boolean).join("\n\n");
  if (!content) {
    throw new Error("missing_tad_native_prompt");
  }
  return [
    {
      role: "user",
      content
    }
  ];
}

function buildReadonlyToolDefinitions(toolsets = null) {
  const readonlyItems = Array.isArray(toolsets?.readonly) ? toolsets.readonly : [];
  return readonlyItems
    .map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return null;
      }
      const name = normalizeText(item.name);
      if (!name) {
        return null;
      }
      const description = normalizeText(item.description) || `${name} 只读工具`;
      const inputSchema = item.inputSchema && typeof item.inputSchema === "object" && !Array.isArray(item.inputSchema)
        ? item.inputSchema
        : {
            type: "object",
            additionalProperties: true
          };
      const staticResult = item.staticResult ?? item.result ?? null;
      const lookupKey = normalizeText(item.lookupKey || item.lookup_key) || null;
      const lookupIndex = item.lookupIndex && typeof item.lookupIndex === "object" && !Array.isArray(item.lookupIndex)
        ? item.lookupIndex
        : null;
      return {
        name,
        description,
        inputSchema,
        staticResult,
        lookupKey,
        lookupIndex
      };
    })
    .filter(Boolean);
}

function buildNativeReadonlyTools(toolDefinitions = []) {
  return toolDefinitions.map((item) => ({
    type: "function",
    function: {
      name: item.name,
      description: item.description,
      parameters: item.inputSchema
    }
  }));
}

function extractNativeToolCalls(rawResult = null) {
  const choice = Array.isArray(rawResult?.choices) ? rawResult.choices[0] : null;
  const toolCalls = Array.isArray(choice?.message?.tool_calls) ? choice.message.tool_calls : [];
  return toolCalls
    .map((item, index) => {
      const functionName = normalizeText(item?.function?.name);
      if (!functionName) {
        return null;
      }
      return {
        id: normalizeText(item.id) || `tool_call_${index + 1}`,
        type: normalizeText(item.type) || "function",
        function: {
          name: functionName,
          arguments: typeof item?.function?.arguments === "string"
            ? item.function.arguments
            : JSON.stringify(item?.function?.arguments ?? {})
        }
      };
    })
    .filter(Boolean);
}

function buildAssistantToolCallMessage(rawResult = null) {
  const toolCalls = extractNativeToolCalls(rawResult);
  if (toolCalls.length === 0) {
    return null;
  }
  return {
    role: "assistant",
    content: null,
    tool_calls: toolCalls
  };
}

function parseToolCallArguments(toolCall = {}) {
  const rawArguments = typeof toolCall.function?.arguments === "string"
    ? toolCall.function.arguments
    : "{}";
  const parsed = parseJsonIfPossible(rawArguments);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    return parsed;
  }
  return {};
}

function buildToolResultContent(result) {
  if (typeof result === "string") {
    return result;
  }
  return JSON.stringify(result ?? {});
}

function executeReadonlyToolCall(toolDefinitionMap = new Map(), toolCall = {}) {
  const toolName = normalizeText(toolCall.function?.name);
  const toolDefinition = toolDefinitionMap.get(toolName);
  if (!toolDefinition) {
    throw new Error(`unsupported_tad_native_readonly_tool:${toolName}`);
  }
  const parsedArguments = parseToolCallArguments(toolCall);
  if (toolDefinition.lookupKey && toolDefinition.lookupIndex) {
    const lookupValue = normalizeText(parsedArguments[toolDefinition.lookupKey]);
    if (!lookupValue) {
      throw new Error(`missing_tad_native_readonly_tool_argument:${toolName}:${toolDefinition.lookupKey}`);
    }
    return {
      toolName,
      toolCallId: normalizeText(toolCall.id) || null,
      arguments: parsedArguments,
      content: buildToolResultContent(
        toolDefinition.lookupIndex[lookupValue]
          || {
            found: false,
            lookupKey: toolDefinition.lookupKey,
            lookupValue,
            availableCount: Object.keys(toolDefinition.lookupIndex).length
          }
      )
    };
  }
  if (toolDefinition.staticResult === null || toolDefinition.staticResult === undefined) {
    throw new Error(`missing_tad_native_readonly_tool_result:${toolName}`);
  }
  return {
    toolName,
    toolCallId: normalizeText(toolCall.id) || null,
    arguments: parsedArguments,
    content: buildToolResultContent(toolDefinition.staticResult)
  };
}

function resolveApiKey(resolvedBinding = null, mergedEnv = {}) {
  const directKey = normalizeText(resolvedBinding?.providerApiKey);
  if (directKey) {
    return directKey;
  }
  const envName = normalizeText(resolvedBinding?.providerApiKeyEnvName);
  if (!envName) {
    throw new Error("missing_tad_native_provider_api_key_env_name");
  }
  const apiKey = normalizeText(mergedEnv[envName]);
  if (!apiKey) {
    throw new Error("missing_tad_native_provider_api_key");
  }
  return apiKey;
}

function buildNativeChatPayload(adapterRequest = {}, resolvedBinding = null, options = {}) {
  const model = normalizeText(resolvedBinding?.model);
  if (!model) {
    throw new Error("missing_tad_native_model");
  }
  const providerKind = normalizeText(resolvedBinding?.providerKind) || "openai-compatible";
  if (providerKind !== "openai-compatible") {
    throw new Error(`unsupported_tad_native_provider_kind:${providerKind}`);
  }

  const readonlyTools = Array.isArray(options.readonlyTools) ? options.readonlyTools : [];
  return compactObject({
    model,
    messages: Array.isArray(options.messages) && options.messages.length > 0
      ? options.messages
      : buildNativeRequestMessages(adapterRequest),
    tools: readonlyTools.length > 0 ? buildNativeReadonlyTools(readonlyTools) : null,
    tool_choice: readonlyTools.length > 0 ? "auto" : null,
    response_format: { type: "json_object" }
  });
}

async function requestNativeChatCompletion({
  url,
  apiKey,
  payload,
  timeoutMs
} = {}) {
  const controller = new AbortController();
  const timeoutId = Number.isFinite(timeoutMs) && timeoutMs > 0
    ? setTimeout(() => controller.abort(new Error("tad_native_request_timeout")), timeoutMs)
    : null;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch (error) {
      throw new Error(`tad_native_invalid_json_response:${error.message}`);
    }
    if (!response.ok) {
      const message = normalizeText(body?.error?.message)
        || normalizeText(body?.message)
        || `tad_native_http_${response.status}`;
      const requestError = new Error(message);
      requestError.statusCode = response.status;
      requestError.responseBody = body;
      throw requestError;
    }
    return body;
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

function resolveNativeTimeoutMs(adapterRequest = {}, mergedEnv = {}) {
  const requestTimeoutMs = Number(adapterRequest.executionRequest?.timeoutMs);
  if (Number.isFinite(requestTimeoutMs) && requestTimeoutMs > 0) {
    return requestTimeoutMs;
  }
  return toPositiveInteger(mergedEnv.TAD_OS_NATIVE_CLIENT_TIMEOUT_MS, 120000);
}

function extractNativeFinalResponse(rawResult = null) {
  const choice = Array.isArray(rawResult?.choices) ? rawResult.choices[0] : null;
  const messageContent = choice?.message?.content ?? null;
  return extractAssistantTextFromContent(messageContent);
}

function createTadNativeClient({
  projectRoot = null,
  env = process.env
} = {}) {
  return {
    getConfig() {
      const mergedEnv = resolveMergedEnv({ projectRoot, env });
      return {
        timeoutMs: toPositiveInteger(mergedEnv.TAD_OS_NATIVE_CLIENT_TIMEOUT_MS, 120000),
        defaultBinding: buildDefaultModelBinding(mergedEnv),
        supportsTaskScopedBinding: true,
        supportsReadonlyTools: true
      };
    },
    async getHealth() {
      const mergedEnv = resolveMergedEnv({ projectRoot, env });
      const defaultBinding = buildDefaultModelBinding(mergedEnv);
      const apiKeyEnvName = normalizeText(defaultBinding?.providerApiKeyEnvName);
      return {
        ok: true,
        service: "tad_os_native_executor",
        defaultBinding,
        defaultModelConfigured: Boolean(normalizeText(defaultBinding?.model)),
        apiKeyConfigured: Boolean(apiKeyEnvName && normalizeText(mergedEnv[apiKeyEnvName])),
        providerReady: Boolean(normalizeText(defaultBinding?.providerBaseUrl)),
        supportsTaskScopedBinding: true,
        supportsReadonlyTools: true
      };
    },
    async getProfiles() {
      return {
        profiles: [
          { profile_id: "pack_bootstrap", label: "Pack 初版建立" },
          { profile_id: "pack_review", label: "Pack 评审" },
          { profile_id: "pack_optimize", label: "Pack 优化" },
          { profile_id: "evidence_collect", label: "证据收集" },
          { profile_id: "evidence_resolve", label: "证据核查" },
          { profile_id: "conflict_review", label: "冲突审查" },
          { profile_id: "pack_synthesize", label: "综合成包" },
          { profile_id: "cross_review", label: "交叉复审" }
        ]
      };
    },
    async runTask(adapterRequest = {}) {
      const mergedEnv = resolveMergedEnv({ projectRoot, env });
      const explicitBinding = buildNormalizedModelBinding(adapterRequest.executionRequest?.modelConfig);
      const defaultBinding = buildDefaultModelBinding(mergedEnv);
      const taskScopedBinding = buildTaskScopedModelBinding(adapterRequest.executionRequest || {}, mergedEnv);
      const resolvedBinding = mergeModelBinding(defaultBinding, taskScopedBinding, explicitBinding);
      if (!resolvedBinding) {
        throw new Error("missing_tad_native_model_binding");
      }
      const providerBaseUrl = normalizeChatCompletionsUrl(resolvedBinding.providerBaseUrl);
      if (!providerBaseUrl) {
        throw new Error("missing_tad_native_provider_base_url");
      }
      const apiKey = resolveApiKey(resolvedBinding, mergedEnv);
      const readonlyTools = buildReadonlyToolDefinitions(adapterRequest.executionRequest?.toolsets);
      const toolDefinitionMap = new Map(readonlyTools.map((item) => [item.name, item]));
      const messages = buildNativeRequestMessages(adapterRequest);
      const timeoutMs = resolveNativeTimeoutMs(adapterRequest, mergedEnv);
      const maxToolRounds = toPositiveInteger(mergedEnv.TAD_OS_NATIVE_TOOL_MAX_ROUNDS, 3);
      const bindingAppliedScopes = resolveBindingAppliedScopes({
        defaultBinding,
        taskScopedBinding,
        explicitBinding
      });
      const executedTools = [];
      let rawResult = null;
      for (let round = 0; round <= maxToolRounds; round += 1) {
        const payload = buildNativeChatPayload(adapterRequest, resolvedBinding, {
          messages,
          readonlyTools
        });
        rawResult = await requestNativeChatCompletion({
          url: providerBaseUrl,
          apiKey,
          payload,
          timeoutMs
        });
        const toolCalls = extractNativeToolCalls(rawResult);
        if (toolCalls.length === 0) {
          break;
        }
        if (round >= maxToolRounds) {
          throw new Error("tad_native_tool_round_limit_exceeded");
        }
        const assistantToolCallMessage = buildAssistantToolCallMessage(rawResult);
        if (assistantToolCallMessage) {
          messages.push(assistantToolCallMessage);
        }
        for (const toolCall of toolCalls) {
          const executedTool = executeReadonlyToolCall(toolDefinitionMap, toolCall);
          executedTools.push({
            round: round + 1,
            name: executedTool.toolName,
            toolCallId: executedTool.toolCallId,
            arguments: executedTool.arguments
          });
          messages.push({
            role: "tool",
            tool_call_id: executedTool.toolCallId,
            content: executedTool.content
          });
        }
      }
      const finalResponse = extractNativeFinalResponse(rawResult);
      if (!finalResponse) {
        throw new Error("missing_tad_native_final_response");
      }
      return {
        ok: true,
        model: normalizeText(rawResult?.model) || resolvedBinding.model,
        providerKind: resolvedBinding.providerKind || "openai-compatible",
        finalResponse,
        finalResponseJson: parseJsonIfPossible(finalResponse),
        bindingDiagnostics: {
          roleProfile: normalizeText(adapterRequest.executionRequest?.roleProfile) || null,
          resolvedBinding: buildPublicModelBinding(resolvedBinding),
          appliedScopes: bindingAppliedScopes,
          requestUrl: providerBaseUrl,
          timeoutMs,
          declaredReadonlyTools: readonlyTools.map((item) => item.name),
          executedReadonlyTools: executedTools
        },
        rawResult
      };
    }
  };
}

module.exports = {
  buildDefaultModelBinding,
  buildNativeChatPayload,
  buildNormalizedModelBinding,
  buildPublicModelBinding,
  buildTaskScopedModelBinding,
  createTadNativeClient,
  extractNativeFinalResponse,
  extractNativeToolCalls,
  normalizeChatCompletionsUrl,
  resolveBindingAppliedScopes,
  resolveApiKey,
  buildReadonlyToolDefinitions
};
