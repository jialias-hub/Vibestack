"use strict";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function hasCjkText(value) {
  return /[\u3400-\u9fff\uf900-\ufaff]/u.test(normalizeText(value));
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function classifyWebSearchFetchError(provider, error, target = {}) {
  if (!error || typeof error !== "object") {
    return null;
  }
  if (error?.name === "AbortError") {
    return null;
  }
  const cause = error.cause && typeof error.cause === "object" ? error.cause : null;
  const code = normalizeText(cause?.code || error?.code).toUpperCase();
  const syscall = normalizeText(cause?.syscall || error?.syscall).toLowerCase();
  const address = normalizeText(cause?.address || error?.address);
  const port = Number.isFinite(Number(cause?.port || error?.port)) ? Number(cause?.port || error?.port) : null;
  const targetLabel = normalizeText(target.baseUrl)
    || [
      normalizeText(target.host),
      port !== null ? String(port) : ""
    ].filter(Boolean).join(":")
    || "unknown_target";

  if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "EHOSTUNREACH" || code === "ENETUNREACH") {
    return `${provider}_search_unreachable:${code.toLowerCase()}:${targetLabel}`;
  }
  if (code === "ETIMEDOUT" || code === "ECONNABORTED") {
    return `${provider}_search_connect_timeout:${code.toLowerCase()}:${targetLabel}`;
  }
  if (code === "ENOTFOUND") {
    return `${provider}_search_dns_failed:${code.toLowerCase()}:${targetLabel}`;
  }
  if (syscall === "connect" && address) {
    return `${provider}_search_connect_failed:${code.toLowerCase() || "unknown"}:${address}${port !== null ? `:${port}` : ""}`;
  }
  return null;
}

function toPositiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value || ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function uniqueNormalizedTexts(values = []) {
  return Array.from(new Set(
    (Array.isArray(values) ? values : [values])
      .map((item) => normalizeText(item))
      .filter(Boolean)
  ));
}

function normalizeWebSearchPolicy(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const jurisdiction = normalizeText(value.jurisdiction || value.region || value.localeRegion || value.locale_region).toLowerCase() || null;
  const sourceBias = normalizeText(value.sourceBias || value.source_bias).toLowerCase() || null;
  const strictJurisdiction = value.strictJurisdiction === true || value.strict_jurisdiction === true;
  const requiredTerms = uniqueNormalizedTexts(value.requiredTerms || value.required_terms);
  const preferredSiteFilters = uniqueNormalizedTexts(value.preferredSiteFilters || value.preferred_site_filters);
  const preferredDomainSuffixes = uniqueNormalizedTexts(value.preferredDomainSuffixes || value.preferred_domain_suffixes)
    .map((item) => item.toLowerCase());
  const blockedDomainPatterns = uniqueNormalizedTexts(value.blockedDomainPatterns || value.blocked_domain_patterns)
    .map((item) => item.toLowerCase());
  const normalized = compactObject({
    jurisdiction,
    sourceBias,
    strictJurisdiction: strictJurisdiction || null,
    requiredTerms: requiredTerms.length > 0 ? requiredTerms : null,
    preferredSiteFilters: preferredSiteFilters.length > 0 ? preferredSiteFilters : null,
    preferredDomainSuffixes: preferredDomainSuffixes.length > 0 ? preferredDomainSuffixes : null,
    blockedDomainPatterns: blockedDomainPatterns.length > 0 ? blockedDomainPatterns : null
  });
  return Object.keys(normalized).length > 0 ? normalized : null;
}

async function parseJsonResponse(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch (error) {
    throw new Error(`web_search_invalid_json:${error.message}`);
  }
}

const SEARXNG_ENGINE_POOL_PROFILES = Object.freeze({
  zh_cn_general: Object.freeze({
    profileId: "zh_cn_general",
    language: "zh-CN",
    engines: "baidu,sogou,360search"
  }),
  zh_cn_official: Object.freeze({
    profileId: "zh_cn_official",
    language: "zh-CN",
    engines: "baidu,sogou,360search"
  }),
  en_global_general: Object.freeze({
    profileId: "en_global_general",
    language: "en-US",
    engines: "bing,google,duckduckgo,mojeek"
  })
});

function resolveSearxngEnginePoolProfile(profileId) {
  const normalizedProfileId = normalizeText(profileId).toLowerCase();
  return normalizedProfileId ? (SEARXNG_ENGINE_POOL_PROFILES[normalizedProfileId] || null) : null;
}

function resolveWebSearchBinding(binding = null, env = process.env) {
  const source = binding && typeof binding === "object" && !Array.isArray(binding)
    ? binding
    : {};
  const provider = normalizeText(
    source.provider
    || source.kind
    || env.TAD_OS_WEB_SEARCH_PROVIDER
    || inferWebSearchProvider(source, env)
  ).toLowerCase();
  if (!provider) {
    return null;
  }
  if (provider === "iflow") {
    return resolveIflowWebSearchBinding(source, env);
  }
  if (provider === "searxng") {
    return resolveSearxngWebSearchBinding(source, env);
  }
  return null;
}

function inferWebSearchProvider(source = {}, env = process.env) {
  if (normalizeText(source.searchPath || source.engines || env.TAD_OS_SEARXNG_BASE_URL)) {
    return "searxng";
  }
  if (normalizeText(source.apiKey || source.token || env.TAD_OS_IFLOW_SEARCH_API_KEY)) {
    return "iflow";
  }
  return "";
}

function resolveIflowWebSearchBinding(source = {}, env = process.env) {
  const apiKey = normalizeText(
    source.apiKey
    || source.token
    || env.TAD_OS_IFLOW_SEARCH_API_KEY
  );
  const baseUrl = normalizeText(
    source.baseUrl
    || env.TAD_OS_IFLOW_SEARCH_BASE_URL
    || "https://platform.iflow.cn"
  ).replace(/\/+$/u, "");
  const maxQueriesPerItem = toPositiveInteger(
    source.maxQueriesPerItem || env.TAD_OS_IFLOW_SEARCH_MAX_QUERIES_PER_ITEM,
    1
  );
  const resultsPerQuery = toPositiveInteger(
    source.resultsPerQuery || env.TAD_OS_IFLOW_SEARCH_RESULTS_PER_QUERY,
    2
  );
  const maxItemsPerRound = toPositiveInteger(
    source.maxItemsPerRound || env.TAD_OS_IFLOW_SEARCH_MAX_ITEMS_PER_ROUND,
    4
  );
  const timeoutMs = toPositiveInteger(
    source.timeoutMs || env.TAD_OS_IFLOW_SEARCH_TIMEOUT_MS,
    15000
  );
  const maxFindingsPerItem = toPositiveInteger(
    source.maxFindingsPerItem || env.TAD_OS_IFLOW_SEARCH_MAX_FINDINGS_PER_ITEM,
    6
  );
  const maxQueriesPerRound = toPositiveInteger(
    source.maxQueriesPerRound || env.TAD_OS_IFLOW_SEARCH_MAX_QUERIES_PER_ROUND,
    Math.max(4, maxItemsPerRound * maxQueriesPerItem)
  );

  if (!apiKey) {
    throw new Error("missing_iflow_search_api_key");
  }

  return {
    provider: "iflow",
    baseUrl,
    apiKey,
    searchPolicy: normalizeWebSearchPolicy(source.searchPolicy || source.search_policy) || null,
    maxQueriesPerItem,
    resultsPerQuery,
    maxItemsPerRound,
    maxFindingsPerItem,
    maxQueriesPerRound,
    timeoutMs
  };
}

function resolveSearxngWebSearchBinding(source = {}, env = process.env) {
  const baseUrl = normalizeText(
    source.baseUrl
    || env.TAD_OS_SEARXNG_BASE_URL
  ).replace(/\/+$/u, "");
  if (!baseUrl) {
    throw new Error("missing_searxng_search_base_url");
  }

  const searchPath = normalizeText(
    source.searchPath
    || env.TAD_OS_SEARXNG_SEARCH_PATH
    || "/search"
  );
  const language = normalizeText(
    source.language
    || env.TAD_OS_SEARXNG_LANGUAGE
  );
  const categories = normalizeText(
    source.categories
    || env.TAD_OS_SEARXNG_CATEGORIES
  );
  const engines = normalizeText(
    source.engines
    || env.TAD_OS_SEARXNG_ENGINES
  );
  const enginePoolProfile = normalizeText(
    source.enginePoolProfile
    || source.engine_pool_profile
    || env.TAD_OS_SEARXNG_ENGINE_POOL_PROFILE
  ).toLowerCase();
  const maxQueriesPerItem = toPositiveInteger(
    source.maxQueriesPerItem || env.TAD_OS_SEARXNG_MAX_QUERIES_PER_ITEM,
    2
  );
  const resultsPerQuery = toPositiveInteger(
    source.resultsPerQuery || env.TAD_OS_SEARXNG_RESULTS_PER_QUERY,
    3
  );
  const maxItemsPerRound = toPositiveInteger(
    source.maxItemsPerRound || env.TAD_OS_SEARXNG_MAX_ITEMS_PER_ROUND,
    4
  );
  const timeoutMs = toPositiveInteger(
    source.timeoutMs || env.TAD_OS_SEARXNG_TIMEOUT_MS,
    15000
  );
  const maxFindingsPerItem = toPositiveInteger(
    source.maxFindingsPerItem || env.TAD_OS_SEARXNG_MAX_FINDINGS_PER_ITEM,
    8
  );
  const maxQueriesPerRound = toPositiveInteger(
    source.maxQueriesPerRound || env.TAD_OS_SEARXNG_MAX_QUERIES_PER_ROUND,
    Math.max(6, maxItemsPerRound * maxQueriesPerItem)
  );

  return compactObject({
    provider: "searxng",
    baseUrl,
    searchPath,
    language,
    searchPolicy: normalizeWebSearchPolicy(source.searchPolicy || source.search_policy) || null,
    categories: categories || null,
    engines: engines || null,
    enginePoolProfile: enginePoolProfile || null,
    maxQueriesPerItem,
    resultsPerQuery,
    maxItemsPerRound,
    maxFindingsPerItem,
    maxQueriesPerRound,
    timeoutMs
  });
}

function resolveSearxngQueryPlan(binding = {}, keywords = "") {
  const explicitLanguage = normalizeText(binding.language);
  const explicitEngines = normalizeText(binding.engines);
  const explicitProfile = resolveSearxngEnginePoolProfile(binding.enginePoolProfile);

  if (explicitLanguage || explicitEngines || explicitProfile) {
    return compactObject({
      language: explicitLanguage || explicitProfile?.language || "zh-CN",
      engines: explicitEngines || explicitProfile?.engines || null,
      enginePoolProfile: explicitProfile?.profileId || normalizeText(binding.enginePoolProfile) || null
    });
  }

  if (hasCjkText(keywords)) {
    const zhProfile = resolveSearxngEnginePoolProfile("zh_cn_general");
    return {
      language: zhProfile.language,
      engines: zhProfile.engines,
      enginePoolProfile: zhProfile.profileId
    };
  }

  const enProfile = resolveSearxngEnginePoolProfile("en_global_general");
  return {
    language: enProfile.language,
    engines: enProfile.engines,
    enginePoolProfile: enProfile.profileId
  };
}

function createIflowWebSearchClient(binding = {}, options = {}) {
  const fetchFn = options.fetchFn || globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new Error("missing_fetch_for_iflow_search");
  }

  return {
    provider: "iflow",
    binding: compactObject({
      provider: "iflow",
      baseUrl: binding.baseUrl,
      searchPolicy: binding.searchPolicy || null,
      maxQueriesPerItem: binding.maxQueriesPerItem,
      resultsPerQuery: binding.resultsPerQuery,
      maxItemsPerRound: binding.maxItemsPerRound,
      maxFindingsPerItem: binding.maxFindingsPerItem,
      maxQueriesPerRound: binding.maxQueriesPerRound,
      timeoutMs: binding.timeoutMs
    }),
    async searchWeb({ keywords, num }) {
      const normalizedKeywords = normalizeText(keywords);
      if (!normalizedKeywords) {
        throw new Error("missing_search_keywords");
      }
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      let timeoutId = null;
      if (controller && Number.isFinite(binding.timeoutMs) && binding.timeoutMs > 0) {
        timeoutId = setTimeout(() => controller.abort(), binding.timeoutMs);
      }
      try {
        const response = await fetchFn(`${binding.baseUrl}/api/search/webSearch`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${binding.apiKey}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            keywords: normalizedKeywords,
            num: toPositiveInteger(num, binding.resultsPerQuery || 2)
          }),
          signal: controller?.signal
        });
        const body = await parseJsonResponse(response);
        if (!response.ok) {
          throw new Error(`iflow_search_http_${response.status}:${normalizeText(body?.message || body?.errorMsg || body?.errorCode) || "request_failed"}`);
        }
        if (body?.success !== true) {
          throw new Error(`iflow_search_failed:${normalizeText(body?.message || body?.errorMsg || body?.errorCode) || "request_failed"}`);
        }
        const organic = filterSearchResultsByPolicy(
          Array.isArray(body?.data?.organic) ? body.data.organic : [],
          binding.searchPolicy
        );
        return {
          provider: "iflow",
          query: normalizeText(body?.data?.query) || normalizedKeywords,
          results: organic.map((item) => compactObject({
            title: normalizeText(item?.title) || null,
            link: normalizeText(item?.link) || null,
            snippet: normalizeText(item?.snippet) || null,
            position: Number.isFinite(Number(item?.position)) ? Number(item.position) : null,
            date: normalizeText(item?.date) || null
          }))
        };
      } catch (error) {
        if (error?.name === "AbortError") {
          throw new Error(`iflow_search_timeout:${binding.timeoutMs}`);
        }
        const classified = classifyWebSearchFetchError("iflow", error, {
          baseUrl: binding.baseUrl
        });
        if (classified) {
          throw new Error(classified);
        }
        throw error;
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      }
    }
  };
}

function resolveHostnameFromLink(link) {
  const normalized = normalizeText(link);
  if (!normalized) {
    return "";
  }
  try {
    return new URL(normalized).hostname.toLowerCase();
  } catch (_error) {
    return "";
  }
}

function hostMatchesBlockedPattern(host, pattern) {
  const normalizedHost = normalizeText(host).toLowerCase();
  const normalizedPattern = normalizeText(pattern).toLowerCase();
  if (!normalizedHost || !normalizedPattern) {
    return false;
  }
  return normalizedHost === normalizedPattern
    || normalizedHost.endsWith(`.${normalizedPattern}`)
    || normalizedHost.includes(normalizedPattern);
}

function filterSearchResultsByPolicy(results = [], policy = null) {
  if (!policy || !Array.isArray(results) || results.length === 0) {
    return Array.isArray(results) ? results : [];
  }
  const blockedDomainPatterns = Array.isArray(policy.blockedDomainPatterns)
    ? policy.blockedDomainPatterns
    : [];
  if (blockedDomainPatterns.length === 0) {
    return results;
  }
  return results.filter((item) => {
    const host = resolveHostnameFromLink(item?.url || item?.link);
    return blockedDomainPatterns.every((pattern) => !hostMatchesBlockedPattern(host, pattern));
  });
}

function createSearxngWebSearchClient(binding = {}, options = {}) {
  const fetchFn = options.fetchFn || globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new Error("missing_fetch_for_searxng_search");
  }

  return {
    provider: "searxng",
    binding: compactObject({
      provider: "searxng",
      baseUrl: binding.baseUrl,
      searchPath: binding.searchPath,
      language: binding.language,
      searchPolicy: binding.searchPolicy || null,
      categories: binding.categories,
      engines: binding.engines,
      enginePoolProfile: binding.enginePoolProfile,
      maxQueriesPerItem: binding.maxQueriesPerItem,
      resultsPerQuery: binding.resultsPerQuery,
      maxItemsPerRound: binding.maxItemsPerRound,
      maxFindingsPerItem: binding.maxFindingsPerItem,
      maxQueriesPerRound: binding.maxQueriesPerRound,
      timeoutMs: binding.timeoutMs
    }),
    async searchWeb({ keywords, num }) {
      const normalizedKeywords = normalizeText(keywords);
      if (!normalizedKeywords) {
        throw new Error("missing_search_keywords");
      }
      const queryPlan = resolveSearxngQueryPlan(binding, normalizedKeywords);
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      let timeoutId = null;
      if (controller && Number.isFinite(binding.timeoutMs) && binding.timeoutMs > 0) {
        timeoutId = setTimeout(() => controller.abort(), binding.timeoutMs);
      }
      try {
        const searchUrl = new URL(`${binding.baseUrl}${binding.searchPath || "/search"}`);
        searchUrl.searchParams.set("q", normalizedKeywords);
        searchUrl.searchParams.set("format", "json");
        searchUrl.searchParams.set("language", normalizeText(queryPlan.language) || "zh-CN");
        searchUrl.searchParams.set(
          "pageno",
          String(toPositiveInteger(1, 1))
        );
        searchUrl.searchParams.set(
          "results",
          String(toPositiveInteger(num, binding.resultsPerQuery || 3))
        );
        if (normalizeText(binding.categories)) {
          searchUrl.searchParams.set("categories", normalizeText(binding.categories));
        }
        if (normalizeText(queryPlan.engines)) {
          searchUrl.searchParams.set("engines", normalizeText(queryPlan.engines));
        }

        const response = await fetchFn(searchUrl, {
          method: "GET",
          headers: {
            Accept: "application/json"
          },
          signal: controller?.signal
        });
        const body = await parseJsonResponse(response);
        if (!response.ok) {
          throw new Error(`searxng_search_http_${response.status}:${normalizeText(body?.error || body?.message) || "request_failed"}`);
        }
        const results = filterSearchResultsByPolicy(
          Array.isArray(body?.results) ? body.results : [],
          binding.searchPolicy
        );
        return {
          provider: "searxng",
          query: normalizeText(body?.query) || normalizedKeywords,
          enginePoolProfile: queryPlan.enginePoolProfile || null,
          language: queryPlan.language || null,
          engines: queryPlan.engines || null,
          results: results.map((item, index) => compactObject({
            title: normalizeText(item?.title) || null,
            link: normalizeText(item?.url || item?.link) || null,
            snippet: normalizeText(item?.content || item?.snippet) || null,
            position: Number.isFinite(Number(item?.position))
              ? Number(item.position)
              : index + 1,
            engine: normalizeText(item?.engine) || null,
            category: normalizeText(item?.category) || null,
            date: normalizeText(item?.publishedDate || item?.published_date) || null
          }))
        };
      } catch (error) {
        if (error?.name === "AbortError") {
          throw new Error(`searxng_search_timeout:${binding.timeoutMs}`);
        }
        const classified = classifyWebSearchFetchError("searxng", error, {
          baseUrl: binding.baseUrl
        });
        if (classified) {
          throw new Error(classified);
        }
        throw error;
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      }
    }
  };
}

function createWebSearchClient(binding = {}, options = {}) {
  const provider = normalizeText(binding.provider).toLowerCase();
  if (provider === "iflow") {
    return createIflowWebSearchClient(binding, options);
  }
  if (provider === "searxng") {
    return createSearxngWebSearchClient(binding, options);
  }
  throw new Error(`unsupported_web_search_provider:${provider || "unknown"}`);
}

function buildSafeWebSearchBindingSummary(binding = null) {
  if (!binding) {
    return null;
  }
  return compactObject({
    provider: normalizeText(binding.provider) || null,
    baseUrl: normalizeText(binding.baseUrl) || null,
    searchPath: normalizeText(binding.searchPath) || null,
    language: normalizeText(binding.language) || null,
    searchPolicy: binding.searchPolicy || null,
    categories: normalizeText(binding.categories) || null,
    engines: normalizeText(binding.engines) || null,
    enginePoolProfile: normalizeText(binding.enginePoolProfile) || null,
    maxQueriesPerItem: binding.maxQueriesPerItem ?? null,
    resultsPerQuery: binding.resultsPerQuery ?? null,
    maxItemsPerRound: binding.maxItemsPerRound ?? null,
    maxFindingsPerItem: binding.maxFindingsPerItem ?? null,
    maxQueriesPerRound: binding.maxQueriesPerRound ?? null,
    timeoutMs: binding.timeoutMs ?? null
  });
}

module.exports = {
  SEARXNG_ENGINE_POOL_PROFILES,
  buildSafeWebSearchBindingSummary,
  classifyWebSearchFetchError,
  createSearxngWebSearchClient,
  createWebSearchClient,
  createIflowWebSearchClient,
  filterSearchResultsByPolicy,
  normalizeWebSearchPolicy,
  resolveSearxngEnginePoolProfile,
  resolveSearxngQueryPlan,
  resolveWebSearchBinding
};
