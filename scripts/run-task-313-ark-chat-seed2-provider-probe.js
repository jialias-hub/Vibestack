"use strict";

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");

const DEFAULT_ARK_CHAT_URL = "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions";
const DEFAULT_SEED2_LITE_MODEL = "doubao-seed-2-0-lite-260215";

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

function resolveProbeConfig(env = process.env) {
  return {
    provider: env.TR_FIRST_DRAFT_MODEL_PROVIDER || "openai-compatible",
    apiUrl: env.TR_FIRST_DRAFT_MODEL_API_URL || DEFAULT_ARK_CHAT_URL,
    apiKey: env.TR_FIRST_DRAFT_MODEL_API_KEY || env.ARK_API_KEY || env.SCHOOL_SAFETY_LLM_API_KEY || "",
    model: env.TR_FIRST_DRAFT_MODEL_NAME || DEFAULT_SEED2_LITE_MODEL,
    authMode: env.TR_FIRST_DRAFT_MODEL_AUTH_MODE || "bearer",
    timeoutMs: Number(env.TR_FIRST_DRAFT_MODEL_TIMEOUT_MS || 12000),
    maxTokens: Number(env.TR_FIRST_DRAFT_MODEL_MAX_TOKENS || 240),
    responseFormat: "text",
    preferNodeModelConfig: true
  };
}

async function runTask313ArkChatSeed2ProviderProbe(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || global.fetch;
  const messages = Array.isArray(options.messages) && options.messages.length > 0
    ? options.messages
    : [
        {
          role: "system",
          content: "你是学校安全提醒首稿生成器。直接输出一小段中文正文，不要解释。"
        },
        {
          role: "user",
          content: "请生成一段不超过60字的家长群放学安全提醒。"
        }
      ];
  const config = resolveProbeConfig(env);
  if (!config.apiKey) {
    return {
      provider: config.provider,
      apiUrlSummary: summarizeApiUrl(config.apiUrl),
      model: config.model,
      authMode: config.authMode,
      providerInvoked: false,
      transportInvoked: false,
      isConfigured: false,
      skipReason: "config_missing",
      httpStatus: null,
      topLevelKeys: [],
      contentLength: 0,
      extractedTextSources: [],
      coercedDraftOutput: false,
      firstDraftNonEmpty: false,
      responsePattern: null,
      rawFailureClass: "config_missing",
      mappedFailureClass: "config_missing",
      providerErrorCode: null,
      providerErrorCategory: null,
      fallbackCandidate: null
    };
  }
  const client = new AssistantLlmClient(config, fetchImpl);
  const result = await client.invokeJsonDetailed({
    messages,
    config: {
      nodeId: "tr.first_draft",
      responseFormat: "text",
      preferNodeModelConfig: true
    }
  });

  const routeMeta = result?.routeMeta || {};
  const responseSummary = routeMeta.responseStructureSummary || {};
  const body = String(result?.modelOutput?.body || result?.modelOutput?.title || "").trim();

  return {
    provider: routeMeta.requestConfigSummary?.provider || config.provider || null,
    apiUrlSummary: routeMeta.requestConfigSummary?.apiUrlSummary || summarizeApiUrl(config.apiUrl),
    model: routeMeta.requestConfigSummary?.modelName || config.model || null,
    authMode: routeMeta.requestConfigSummary?.authMode || config.authMode || null,
    providerInvoked: routeMeta.providerInvoked ?? null,
    transportInvoked: routeMeta.transportInvoked ?? null,
    isConfigured: routeMeta.isConfigured ?? client.isConfigured(),
    httpStatus: routeMeta.httpStatus ?? null,
    topLevelKeys: responseSummary.topLevelKeys || [],
    contentLength: routeMeta.contentLength ?? 0,
    extractedTextSources: routeMeta.extractedTextSources || [],
    coercedDraftOutput: Boolean(routeMeta.coercedDraftOutput),
    firstDraftNonEmpty: body.length > 0,
    responsePattern: responseSummary.responsePattern || null,
    rawFailureClass: routeMeta.rawFailureClass ?? null,
    mappedFailureClass: routeMeta.mappedFailureClass ?? routeMeta.failureClass ?? null,
    providerErrorCode: routeMeta.providerErrorCode ?? responseSummary.providerErrorCode ?? null,
    providerErrorCategory: routeMeta.providerErrorCategory ?? responseSummary.providerErrorCategory ?? null,
    fallbackCandidate: routeMeta.failureClass ? "ark-responses" : null
  };
}

async function main() {
  const output = await runTask313ArkChatSeed2ProviderProbe();
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    const fallback = {
      provider: process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || "openai-compatible",
      apiUrlSummary: summarizeApiUrl(process.env.TR_FIRST_DRAFT_MODEL_API_URL || DEFAULT_ARK_CHAT_URL),
      model: process.env.TR_FIRST_DRAFT_MODEL_NAME || DEFAULT_SEED2_LITE_MODEL,
      authMode: process.env.TR_FIRST_DRAFT_MODEL_AUTH_MODE || "bearer",
      providerInvoked: null,
      transportInvoked: null,
      isConfigured: null,
      httpStatus: null,
      topLevelKeys: [],
      contentLength: 0,
      extractedTextSources: [],
      coercedDraftOutput: false,
      firstDraftNonEmpty: false,
      responsePattern: "script_error",
      rawFailureClass: error?.name || "Error",
      mappedFailureClass: "provider_request_failed",
      providerErrorCode: null,
      providerErrorCategory: "provider_protocol_error",
      fallbackCandidate: "ark-responses"
    };
    process.stdout.write(`${JSON.stringify(fallback, null, 2)}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  DEFAULT_ARK_CHAT_URL,
  DEFAULT_SEED2_LITE_MODEL,
  runTask313ArkChatSeed2ProviderProbe,
  resolveProbeConfig
};
