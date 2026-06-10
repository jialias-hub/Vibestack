"use strict";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined && item !== "")
  );
}

function toPositiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value || ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveCredentialValue({ value = null, envName = null, env = process.env }) {
  const directValue = normalizeText(value);
  if (directValue) {
    return directValue;
  }
  const resolvedEnvName = normalizeText(envName);
  if (!resolvedEnvName) {
    return "";
  }
  return normalizeText(env?.[resolvedEnvName]);
}

function normalizeHeaders(headers = null) {
  if (!headers || typeof headers !== "object" || Array.isArray(headers)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(headers)
      .map(([key, value]) => [String(key), String(value)])
      .filter(([, value]) => normalizeText(value))
  );
}

function resolveBridgeApiKey(binding = {}, env = process.env, fallbackEnvNames = []) {
  const apiKey = resolveCredentialValue({
    value: binding.apiKey || binding.token || null,
    envName: binding.apiKeyEnvName || binding.tokenEnvName || null,
    env
  });
  if (apiKey) {
    return apiKey;
  }
  for (const envName of fallbackEnvNames) {
    const value = normalizeText(env?.[envName]);
    if (value) {
      return value;
    }
  }
  return "";
}

function resolveDatabaseRecordBatchBinding(source = {}, env = process.env) {
  const enabled = source.enabled === false ? false : true;
  const baseUrl = normalizeText(
    source.baseUrl
    || env.TAD_OS_DKB_DATABASE_CONNECTOR_BASE_URL
  ).replace(/\/+$/u, "");
  if (!enabled || !baseUrl) {
    return null;
  }
  return compactObject({
    provider: "http_bridge",
    kind: "database_record_batch",
    baseUrl,
    fetchBatchPath: normalizeText(
      source.fetchBatchPath
      || env.TAD_OS_DKB_DATABASE_CONNECTOR_FETCH_BATCH_PATH
      || "/api/v1/database-record-batch/fetch"
    ),
    timeoutMs: toPositiveInteger(
      source.timeoutMs || env.TAD_OS_DKB_DATABASE_CONNECTOR_TIMEOUT_MS,
      20000
    ),
    apiKey: resolveBridgeApiKey(source, env, ["TAD_OS_DKB_DATABASE_CONNECTOR_API_KEY"]),
    headers: normalizeHeaders(source.headers),
    databaseType: normalizeText(source.databaseType || env.TAD_OS_DKB_DATABASE_CONNECTOR_DATABASE_TYPE) || null,
    authMode: normalizeText(source.authMode || env.TAD_OS_DKB_DATABASE_CONNECTOR_AUTH_MODE) || null
  });
}

function resolveFeishuConnectorBinding(source = {}, env = process.env) {
  const enabled = source.enabled === false ? false : true;
  const baseUrl = normalizeText(
    source.baseUrl
    || env.TAD_OS_DKB_FEISHU_CONNECTOR_BASE_URL
  ).replace(/\/+$/u, "");
  if (!enabled || !baseUrl) {
    return null;
  }
  return compactObject({
    provider: "http_bridge",
    kind: "feishu",
    baseUrl,
    loadDocPath: normalizeText(
      source.loadDocPath
      || env.TAD_OS_DKB_FEISHU_CONNECTOR_LOAD_DOC_PATH
      || "/api/v1/feishu/doc-link/load"
    ),
    fetchSheetRecordBatchPath: normalizeText(
      source.fetchSheetRecordBatchPath
      || env.TAD_OS_DKB_FEISHU_CONNECTOR_FETCH_SHEET_RECORD_BATCH_PATH
      || "/api/v1/feishu/sheet-records/fetch-batch"
    ),
    fetchMessageAttachmentBatchPath: normalizeText(
      source.fetchMessageAttachmentBatchPath
      || env.TAD_OS_DKB_FEISHU_CONNECTOR_FETCH_MESSAGE_ATTACHMENT_BATCH_PATH
      || "/api/v1/feishu/message-attachments/fetch-batch"
    ),
    timeoutMs: toPositiveInteger(
      source.timeoutMs || env.TAD_OS_DKB_FEISHU_CONNECTOR_TIMEOUT_MS,
      20000
    ),
    apiKey: resolveBridgeApiKey(source, env, ["TAD_OS_DKB_FEISHU_CONNECTOR_API_KEY"]),
    headers: normalizeHeaders(source.headers),
    appId: normalizeText(source.appId || env.TAD_OS_DKB_FEISHU_APP_ID) || null,
    appSecret: resolveCredentialValue({
      value: source.appSecret || null,
      envName: source.appSecretEnvName || "TAD_OS_DKB_FEISHU_APP_SECRET",
      env
    }) || null,
    tenantAccessToken: resolveCredentialValue({
      value: source.tenantAccessToken || null,
      envName: source.tenantAccessTokenEnvName || "TAD_OS_DKB_FEISHU_TENANT_ACCESS_TOKEN",
      env
    }) || null
  });
}

function resolveDingTalkConnectorBinding(source = {}, env = process.env) {
  const enabled = source.enabled === false ? false : true;
  const baseUrl = normalizeText(
    source.baseUrl
    || env.TAD_OS_DKB_DINGTALK_CONNECTOR_BASE_URL
  ).replace(/\/+$/u, "");
  if (!enabled || !baseUrl) {
    return null;
  }
  return compactObject({
    provider: "http_bridge",
    kind: "dingtalk",
    baseUrl,
    loadDocPath: normalizeText(
      source.loadDocPath
      || env.TAD_OS_DKB_DINGTALK_CONNECTOR_LOAD_DOC_PATH
      || "/api/v1/dingtalk/doc-link/load"
    ),
    fetchSheetRecordBatchPath: normalizeText(
      source.fetchSheetRecordBatchPath
      || env.TAD_OS_DKB_DINGTALK_CONNECTOR_FETCH_SHEET_RECORD_BATCH_PATH
      || "/api/v1/dingtalk/sheet-records/fetch-batch"
    ),
    fetchMessageAttachmentBatchPath: normalizeText(
      source.fetchMessageAttachmentBatchPath
      || env.TAD_OS_DKB_DINGTALK_CONNECTOR_FETCH_MESSAGE_ATTACHMENT_BATCH_PATH
      || "/api/v1/dingtalk/message-attachments/fetch-batch"
    ),
    timeoutMs: toPositiveInteger(
      source.timeoutMs || env.TAD_OS_DKB_DINGTALK_CONNECTOR_TIMEOUT_MS,
      20000
    ),
    apiKey: resolveBridgeApiKey(source, env, ["TAD_OS_DKB_DINGTALK_CONNECTOR_API_KEY"]),
    headers: normalizeHeaders(source.headers),
    appKey: normalizeText(source.appKey || env.TAD_OS_DKB_DINGTALK_APP_KEY) || null,
    appSecret: resolveCredentialValue({
      value: source.appSecret || null,
      envName: source.appSecretEnvName || "TAD_OS_DKB_DINGTALK_APP_SECRET",
      env
    }) || null,
    accessToken: resolveCredentialValue({
      value: source.accessToken || null,
      envName: source.accessTokenEnvName || "TAD_OS_DKB_DINGTALK_ACCESS_TOKEN",
      env
    }) || null
  });
}

function buildProviderBinding(binding = {}, keys = []) {
  const result = {};
  for (const key of keys) {
    if (normalizeText(binding[key])) {
      result[key] = binding[key];
    }
  }
  return result;
}

async function requestJson({ fetchFn, url, method = "POST", headers = {}, payload, timeoutMs = 20000 }) {
  if (typeof fetchFn !== "function") {
    throw new Error("missing_fetch_for_connector_client");
  }

  const abortController = typeof AbortController === "function" ? new AbortController() : null;
  const timeoutId = abortController
    ? setTimeout(() => abortController.abort(new Error("connector_client_request_timeout")), timeoutMs)
    : null;

  try {
    const response = await fetchFn(url, {
      method,
      headers: {
        "content-type": "application/json",
        ...headers
      },
      body: payload == null ? undefined : JSON.stringify(payload),
      signal: abortController?.signal
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch (error) {
      throw new Error(`connector_client_invalid_json:${error.message}`);
    }
    if (response.ok) {
      return body;
    }
    const error = new Error(body?.error || `connector_client_http_${response.status}`);
    error.statusCode = response.status;
    error.responseBody = body;
    throw error;
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

function buildBridgeHeaders(binding = {}) {
  const headers = {
    ...normalizeHeaders(binding.headers)
  };
  if (normalizeText(binding.apiKey)) {
    headers.Authorization = `Bearer ${binding.apiKey}`;
  }
  return headers;
}

function createDatabaseRecordBatchHttpClient({ binding, fetchFn }) {
  if (!binding) {
    return null;
  }
  return {
    async fetchBatch(request) {
      return requestJson({
        fetchFn,
        url: `${binding.baseUrl}${binding.fetchBatchPath}`,
        headers: buildBridgeHeaders(binding),
        timeoutMs: binding.timeoutMs,
        payload: {
          ...request,
          providerBinding: buildProviderBinding(binding, [
            "databaseType",
            "authMode"
          ])
        }
      });
    }
  };
}

function createFeishuConnectorHttpClient({ binding, fetchFn }) {
  if (!binding) {
    return null;
  }
  const providerBinding = buildProviderBinding(binding, [
    "appId",
    "appSecret",
    "tenantAccessToken"
  ]);
  return {
    async loadDocLink(request) {
      return requestJson({
        fetchFn,
        url: `${binding.baseUrl}${binding.loadDocPath}`,
        headers: buildBridgeHeaders(binding),
        timeoutMs: binding.timeoutMs,
        payload: {
          ...request,
          providerBinding
        }
      });
    },
    async fetchSheetRecordBatch(request) {
      return requestJson({
        fetchFn,
        url: `${binding.baseUrl}${binding.fetchSheetRecordBatchPath}`,
        headers: buildBridgeHeaders(binding),
        timeoutMs: binding.timeoutMs,
        payload: {
          ...request,
          providerBinding
        }
      });
    },
    async fetchMessageAttachmentBatch(request) {
      return requestJson({
        fetchFn,
        url: `${binding.baseUrl}${binding.fetchMessageAttachmentBatchPath}`,
        headers: buildBridgeHeaders(binding),
        timeoutMs: binding.timeoutMs,
        payload: {
          ...request,
          providerBinding
        }
      });
    }
  };
}

function createDingTalkConnectorHttpClient({ binding, fetchFn }) {
  if (!binding) {
    return null;
  }
  const providerBinding = buildProviderBinding(binding, [
    "appKey",
    "appSecret",
    "accessToken"
  ]);
  return {
    async loadDocLink(request) {
      return requestJson({
        fetchFn,
        url: `${binding.baseUrl}${binding.loadDocPath}`,
        headers: buildBridgeHeaders(binding),
        timeoutMs: binding.timeoutMs,
        payload: {
          ...request,
          providerBinding
        }
      });
    },
    async fetchSheetRecordBatch(request) {
      return requestJson({
        fetchFn,
        url: `${binding.baseUrl}${binding.fetchSheetRecordBatchPath}`,
        headers: buildBridgeHeaders(binding),
        timeoutMs: binding.timeoutMs,
        payload: {
          ...request,
          providerBinding
        }
      });
    },
    async fetchMessageAttachmentBatch(request) {
      return requestJson({
        fetchFn,
        url: `${binding.baseUrl}${binding.fetchMessageAttachmentBatchPath}`,
        headers: buildBridgeHeaders(binding),
        timeoutMs: binding.timeoutMs,
        payload: {
          ...request,
          providerBinding
        }
      });
    }
  };
}

function resolveDkbConnectorClientBindings(bindings = {}, env = process.env) {
  const source = bindings && typeof bindings === "object" && !Array.isArray(bindings)
    ? bindings
    : {};
  return {
    databaseRecordBatch: resolveDatabaseRecordBatchBinding(source.databaseRecordBatch || source.database_record_batch || {}, env),
    feishu: resolveFeishuConnectorBinding(source.feishu || {}, env),
    dingtalk: resolveDingTalkConnectorBinding(source.dingtalk || {}, env)
  };
}

function createDkbConnectorClients({ bindings = {}, env = process.env, fetchFn = globalThis.fetch } = {}) {
  const resolvedBindings = resolveDkbConnectorClientBindings(bindings, env);
  return compactObject({
    databaseRecordBatch: createDatabaseRecordBatchHttpClient({
      binding: resolvedBindings.databaseRecordBatch,
      fetchFn
    }),
    feishu: createFeishuConnectorHttpClient({
      binding: resolvedBindings.feishu,
      fetchFn
    }),
    dingtalk: createDingTalkConnectorHttpClient({
      binding: resolvedBindings.dingtalk,
      fetchFn
    })
  });
}

module.exports = {
  resolveDatabaseRecordBatchBinding,
  resolveFeishuConnectorBinding,
  resolveDingTalkConnectorBinding,
  resolveDkbConnectorClientBindings,
  createDkbConnectorClients
};
