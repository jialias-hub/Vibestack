"use strict";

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

function buildHermesModelConfig(modelConfig = {}) {
  if (!modelConfig || typeof modelConfig !== "object" || Array.isArray(modelConfig)) {
    return null;
  }
  return compactObject({
    provider_kind: normalizeText(modelConfig.providerKind || modelConfig.provider_kind) || null,
    provider_base_url: normalizeText(modelConfig.providerBaseUrl || modelConfig.provider_base_url) || null,
    provider_api_key_env_name: normalizeText(
      modelConfig.providerApiKeyEnvName
      || modelConfig.provider_api_key_env_name
      || modelConfig.providerApiKeyEnv
      || modelConfig.provider_api_key_env
    ) || null,
    model: normalizeText(modelConfig.model) || null,
    thinking_type: normalizeText(modelConfig.thinkingType || modelConfig.thinking_type) || null
  });
}

function buildTaskScopedHermesModelConfig(executionRequest = {}, env = process.env) {
  const profile = normalizeEnvSegment(executionRequest.roleProfile);
  if (!profile) {
    return null;
  }
  const scoped = compactObject({
    provider_kind: normalizeText(env[`TAD_OS_HERMES_${profile}_PROVIDER_KIND`]) || null,
    provider_base_url: normalizeText(env[`TAD_OS_HERMES_${profile}_PROVIDER_BASE_URL`]) || null,
    provider_api_key_env_name: normalizeText(env[`TAD_OS_HERMES_${profile}_PROVIDER_API_KEY_ENV_NAME`]) || null,
    model: normalizeText(env[`TAD_OS_HERMES_${profile}_MODEL`]) || null,
    thinking_type: normalizeText(env[`TAD_OS_HERMES_${profile}_THINKING_TYPE`]) || null
  });
  return Object.keys(scoped).length > 0 ? scoped : null;
}

function mergeHermesModelConfig(executionRequest = {}, env = process.env) {
  const scopedDefaults = buildTaskScopedHermesModelConfig(executionRequest, env) || {};
  const explicitConfig = buildHermesModelConfig(executionRequest.modelConfig) || {};
  const merged = compactObject({
    ...scopedDefaults,
    ...explicitConfig
  });
  return Object.keys(merged).length > 0 ? merged : null;
}

function buildHermesAdapterRequest(executionRequest = {}, options = {}) {
  return compactObject({
    profile: normalizeText(executionRequest.roleProfile) || null,
    message: normalizeText(executionRequest.prompt?.message) || null,
    system_prompt_appendix: normalizeText(executionRequest.prompt?.appendix) || null,
    model_config: mergeHermesModelConfig(executionRequest, options.env || process.env),
    enabled_toolsets: Array.isArray(executionRequest.toolsets?.enabled)
      ? executionRequest.toolsets.enabled
      : null,
    disabled_toolsets: Array.isArray(executionRequest.toolsets?.disabled)
      ? executionRequest.toolsets.disabled
      : null
  });
}

function assertHermesAdapterResponse(adapterResponse = null) {
  if (!adapterResponse || typeof adapterResponse !== "object" || Array.isArray(adapterResponse)) {
    return;
  }

  const rawResult = adapterResponse.rawResult && typeof adapterResponse.rawResult === "object" && !Array.isArray(adapterResponse.rawResult)
    ? adapterResponse.rawResult
    : null;
  const upstreamError = normalizeText(
    rawResult?.error
    || adapterResponse.error
  );
  const failed = rawResult?.failed === true || adapterResponse.ok === false;

  if (!failed && !upstreamError) {
    return;
  }

  const error = new Error(`hermes_agent_failed:${upstreamError || "unknown_error"}`);
  error.statusCode = 502;
  error.adapterResponse = adapterResponse;
  throw error;
}

function createHermesAgentHarnessAdapter({ client } = {}) {
  return {
    harnessKind: "hermes",
    adapterKind: "hermes",
    executorFamily: "external_sidecar",
    transport: "http",
    executionOwner: "hermes_sidecar",
    canInjectToolsets: true,
    async getHealth() {
      if (!client || typeof client.getHealth !== "function") {
        throw new Error("missing_hermes_client");
      }
      return client.getHealth();
    },
    async getProfiles() {
      if (!client || typeof client.getProfiles !== "function") {
        throw new Error("missing_hermes_client");
      }
      return client.getProfiles();
    },
    async runTask(taskExecution = {}) {
      if (!client || typeof client.run !== "function") {
        throw new Error("missing_hermes_client");
      }
      const adapterRequest = buildHermesAdapterRequest(taskExecution.executionRequest || {});
      const requestedTimeoutMs = Number(taskExecution.executionRequest?.timeoutMs);
      const adapterResponse = await client.run(adapterRequest, Number.isFinite(requestedTimeoutMs) && requestedTimeoutMs > 0
        ? { timeoutMs: requestedTimeoutMs }
        : undefined);
      assertHermesAdapterResponse(adapterResponse);
      return {
        adapterKind: "hermes",
        adapterRequest,
        adapterResponse,
        finalResponseText: normalizeText(adapterResponse?.finalResponse) || null,
        finalResponseJson: parseJsonIfPossible(adapterResponse?.finalResponse)
      };
    }
  };
}

module.exports = {
  assertHermesAdapterResponse,
  buildHermesAdapterRequest,
  buildTaskScopedHermesModelConfig,
  createHermesAgentHarnessAdapter
};
