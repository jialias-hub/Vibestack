"use strict";

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");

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
    provider: env.TR_FIRST_DRAFT_MODEL_PROVIDER || env.SCHOOL_SAFETY_LLM_PROVIDER || "openai-compatible",
    apiUrl: env.TR_FIRST_DRAFT_MODEL_API_URL || env.SCHOOL_SAFETY_LLM_API_URL || "",
    apiKey: env.TR_FIRST_DRAFT_MODEL_API_KEY || env.SCHOOL_SAFETY_LLM_API_KEY || "",
    model: env.TR_FIRST_DRAFT_MODEL_NAME || env.SCHOOL_SAFETY_LLM_MODEL || "qwen3-max",
    authMode: env.TR_FIRST_DRAFT_MODEL_AUTH_MODE || env.SCHOOL_SAFETY_LLM_AUTH_MODE || "bearer",
    timeoutMs: Number(env.TR_FIRST_DRAFT_MODEL_TIMEOUT_MS || env.SCHOOL_SAFETY_LLM_TIMEOUT_MS || 12000),
    maxTokens: Number(env.TR_FIRST_DRAFT_MODEL_MAX_TOKENS || env.SCHOOL_SAFETY_LLM_MAX_TOKENS || 120)
  };
}

async function runTask290QwenProviderProbe(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || global.fetch;
  const messages = Array.isArray(options.messages) && options.messages.length > 0
    ? options.messages
    : [{ role: "user", content: "请只回复“收到”" }];
  const config = resolveProbeConfig(env);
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
    rawStatus: routeMeta.rawProviderStatus ?? responseSummary.rawStatus ?? null,
    rawMsg: routeMeta.rawProviderMsg ?? responseSummary.rawMsg ?? null,
    rawBodyKeys: routeMeta.rawBodyKeys || responseSummary.rawBodyKeys || [],
    contentLength: routeMeta.contentLength ?? 0,
    responsePattern: responseSummary.responsePattern || null,
    rawFailureClass: routeMeta.rawFailureClass ?? null,
    mappedFailureClass: routeMeta.mappedFailureClass ?? routeMeta.failureClass ?? null,
    providerErrorCode: routeMeta.providerErrorCode ?? responseSummary.providerErrorCode ?? null,
    providerErrorCategory: routeMeta.providerErrorCategory ?? responseSummary.providerErrorCategory ?? null
  };
}

async function main() {
  const output = await runTask290QwenProviderProbe();
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    const fallback = {
      provider: process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || process.env.SCHOOL_SAFETY_LLM_PROVIDER || null,
      apiUrlSummary: summarizeApiUrl(process.env.TR_FIRST_DRAFT_MODEL_API_URL || process.env.SCHOOL_SAFETY_LLM_API_URL || ""),
      model: process.env.TR_FIRST_DRAFT_MODEL_NAME || process.env.SCHOOL_SAFETY_LLM_MODEL || null,
      authMode: process.env.TR_FIRST_DRAFT_MODEL_AUTH_MODE || process.env.SCHOOL_SAFETY_LLM_AUTH_MODE || null,
      httpStatus: null,
      topLevelKeys: [],
      rawStatus: null,
      rawMsg: error?.message || "probe_failed",
      rawBodyKeys: [],
      contentLength: 0,
      responsePattern: "script_error",
      rawFailureClass: error?.name || "Error",
      mappedFailureClass: "provider_request_failed",
      providerErrorCode: null,
      providerErrorCategory: "provider_protocol_error"
    };
    process.stdout.write(`${JSON.stringify(fallback, null, 2)}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  runTask290QwenProviderProbe,
  resolveProbeConfig
};
