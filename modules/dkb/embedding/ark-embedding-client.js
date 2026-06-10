"use strict";

const DEFAULT_BASE_URL = "https://ark.cn-beijing.volces.com/api/coding/v3";
const DEFAULT_MODEL = "doubao-embedding-vision";

function trimTrailingSlash(value) {
  return String(value || "").replace(/\/+$/u, "");
}

function readEmbeddingConfig(overrides = {}) {
  return {
    provider: overrides.provider || process.env.DKB_EMBEDDING_PROVIDER || "volcengine-ark",
    baseUrl: overrides.baseUrl || process.env.DKB_EMBEDDING_BASE_URL || DEFAULT_BASE_URL,
    endpointPath: overrides.endpointPath || process.env.DKB_EMBEDDING_ENDPOINT_PATH || "/embeddings",
    apiUrl: overrides.apiUrl || process.env.DKB_EMBEDDING_API_URL || "",
    apiKey: overrides.apiKey || process.env.DKB_EMBEDDING_API_KEY || process.env.ARK_API_KEY || "",
    model: overrides.model || process.env.DKB_EMBEDDING_MODEL || DEFAULT_MODEL,
    timeoutMs: Number.isFinite(overrides.timeoutMs) ? overrides.timeoutMs : Number(process.env.DKB_EMBEDDING_TIMEOUT_MS || 20000),
    batchSize: Number.isFinite(overrides.batchSize) ? overrides.batchSize : Number(process.env.DKB_EMBEDDING_BATCH_SIZE || 8)
  };
}

function resolveEmbeddingApiUrl(config) {
  if (config.apiUrl) {
    return config.apiUrl;
  }
  const endpointPath = String(config.endpointPath || "/embeddings").startsWith("/")
    ? String(config.endpointPath || "/embeddings")
    : `/${config.endpointPath}`;
  return `${trimTrailingSlash(config.baseUrl || DEFAULT_BASE_URL)}${endpointPath}`;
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

function normalizeEmbeddingResponse(payload) {
  if (Array.isArray(payload?.data)) {
    return payload.data.map((item) => item.embedding).filter(Array.isArray);
  }
  if (Array.isArray(payload?.embeddings)) {
    return payload.embeddings.filter(Array.isArray);
  }
  if (Array.isArray(payload?.vectors)) {
    return payload.vectors.filter(Array.isArray);
  }
  return [];
}

function createArkEmbeddingClient(options = {}) {
  const config = readEmbeddingConfig(options.config || options);
  const fetchFn = options.fetchFn || globalThis.fetch;
  const apiUrl = resolveEmbeddingApiUrl(config);

  return {
    provider: config.provider,
    model: config.model,
    apiUrlSummary: summarizeApiUrl(apiUrl),
    batchSize: config.batchSize,
    isConfigured() {
      return Boolean(config.apiKey && fetchFn);
    },
    async embedTexts(texts) {
      const input = (Array.isArray(texts) ? texts : [texts]).map((item) => String(item || ""));
      if (!fetchFn) {
        throw new Error("当前 Node 运行时不支持 fetch，无法调用 embedding 服务。");
      }
      if (!config.apiKey) {
        throw new Error("缺少 DKB_EMBEDDING_API_KEY 或 ARK_API_KEY，无法调用 embedding 服务。");
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
      try {
        const response = await fetchFn(apiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.apiKey}`
          },
          body: JSON.stringify({
            model: config.model,
            input
          }),
          signal: controller.signal
        });
        const bodyText = await response.text();
        let payload = null;
        try {
          payload = bodyText ? JSON.parse(bodyText) : {};
        } catch (_error) {
          payload = null;
        }

        if (!response.ok) {
          const preview = bodyText.slice(0, 300);
          throw new Error(`embedding 服务返回 ${response.status}：${preview}`);
        }

        const vectors = normalizeEmbeddingResponse(payload);
        if (vectors.length !== input.length) {
          throw new Error(`embedding 返回数量不匹配：期望 ${input.length}，实际 ${vectors.length}。`);
        }

        return {
          model: config.model,
          vectors,
          usage: payload?.usage || null,
          providerMeta: {
            provider: config.provider,
            apiUrlSummary: summarizeApiUrl(apiUrl)
          }
        };
      } finally {
        clearTimeout(timeout);
      }
    }
  };
}

module.exports = {
  DEFAULT_BASE_URL,
  DEFAULT_MODEL,
  createArkEmbeddingClient,
  readEmbeddingConfig,
  resolveEmbeddingApiUrl,
  summarizeApiUrl
};
