"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  SEARXNG_ENGINE_POOL_PROFILES,
  classifyWebSearchFetchError,
  createIflowWebSearchClient,
  createSearxngWebSearchClient,
  filterSearchResultsByPolicy,
  normalizeWebSearchPolicy,
  resolveSearxngQueryPlan,
  resolveWebSearchBinding
} = require("../modules/agent-harness/web-search-client");

test("中文查询默认命中中文通用引擎池", () => {
  const plan = resolveSearxngQueryPlan({}, "校园 安全 最新 指南");
  assert.deepEqual(plan, {
    language: "zh-CN",
    engines: "baidu,sogou,360search",
    enginePoolProfile: "zh_cn_general"
  });
});

test("英文查询默认命中英文通用引擎池", () => {
  const plan = resolveSearxngQueryPlan({}, "OpenAI latest news");
  assert.deepEqual(plan, {
    language: "en-US",
    engines: "bing,google,duckduckgo,mojeek",
    enginePoolProfile: "en_global_general"
  });
});

test("显式 searxng 画像配置优先于查询自动推断", () => {
  const binding = resolveWebSearchBinding({
    provider: "searxng",
    baseUrl: "https://search.example.com",
    enginePoolProfile: "zh_cn_official"
  });
  assert.equal(binding.enginePoolProfile, "zh_cn_official");
  const plan = resolveSearxngQueryPlan(binding, "OpenAI latest news");
  assert.deepEqual(plan, {
    language: SEARXNG_ENGINE_POOL_PROFILES.zh_cn_official.language,
    engines: SEARXNG_ENGINE_POOL_PROFILES.zh_cn_official.engines,
    enginePoolProfile: "zh_cn_official"
  });
});

test("搜索策略会归一化成统一合同", () => {
  const normalized = normalizeWebSearchPolicy({
    region: "CN",
    source_bias: "official_first",
    strict_jurisdiction: true,
    required_terms: ["中国", " 中国 ", ""],
    preferred_site_filters: ["site:gov.cn", "site:gov.cn", "site:edu.cn"],
    preferred_domain_suffixes: [".gov.cn", ".EDU.CN"],
    blocked_domain_patterns: ["wikipedia.org", " reddit.com "]
  });

  assert.deepEqual(normalized, {
    jurisdiction: "cn",
    sourceBias: "official_first",
    strictJurisdiction: true,
    requiredTerms: ["中国"],
    preferredSiteFilters: ["site:gov.cn", "site:edu.cn"],
    preferredDomainSuffixes: [".gov.cn", ".edu.cn"],
    blockedDomainPatterns: ["wikipedia.org", "reddit.com"]
  });
});

test("搜索策略会过滤命中屏蔽域名的结果", () => {
  const results = filterSearchResultsByPolicy([
    { title: "保留结果", link: "https://www.moe.gov.cn/example" },
    { title: "屏蔽结果", link: "https://zh.wikipedia.org/wiki/demo" },
    { title: "也屏蔽", link: "https://www.reddit.com/r/demo" }
  ], {
    blockedDomainPatterns: ["wikipedia.org", "reddit.com"]
  });

  assert.deepEqual(results, [
    { title: "保留结果", link: "https://www.moe.gov.cn/example" }
  ]);
});

test("searxng 客户端会把中文查询路由到中文通用引擎池", async () => {
  let capturedUrl = null;
  const client = createSearxngWebSearchClient({
    provider: "searxng",
    baseUrl: "https://search.example.com",
    searchPath: "/search",
    timeoutMs: 1000,
    resultsPerQuery: 3
  }, {
    fetchFn: async (input) => {
      capturedUrl = String(input);
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            query: "校园 安全 最新 指南",
            results: [
              {
                title: "教育部发布《中小学幼儿园安全指南》",
                url: "https://www.moe.gov.cn/example",
                content: "权威中文结果",
                engine: "baidu"
              }
            ]
          });
        }
      };
    }
  });

  const result = await client.searchWeb({
    keywords: "校园 安全 最新 指南",
    num: 3
  });

  assert.match(capturedUrl, /language=zh-CN/u);
  assert.match(capturedUrl, /engines=baidu%2Csogou%2C360search/u);
  assert.equal(result.enginePoolProfile, "zh_cn_general");
  assert.equal(result.language, "zh-CN");
  assert.equal(result.engines, "baidu,sogou,360search");
  assert.equal(result.results[0].engine, "baidu");
});

test("iflow 绑定会保留搜索策略并过滤屏蔽域结果", async () => {
  const binding = resolveWebSearchBinding({
    provider: "iflow",
    apiKey: "test-key",
    searchPolicy: {
      jurisdiction: "cn",
      blockedDomainPatterns: ["wikipedia.org"]
    }
  });
  assert.deepEqual(binding.searchPolicy, {
    jurisdiction: "cn",
    blockedDomainPatterns: ["wikipedia.org"]
  });

  const client = createIflowWebSearchClient(binding, {
    fetchFn: async () => ({
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          success: true,
          data: {
            query: "校园安全 指南",
            organic: [
              {
                title: "教育部指南",
                link: "https://www.moe.gov.cn/doc",
                snippet: "官方结果",
                position: 1
              },
              {
                title: "维基结果",
                link: "https://zh.wikipedia.org/wiki/demo",
                snippet: "应被过滤",
                position: 2
              }
            ]
          }
        });
      }
    })
  });

  assert.deepEqual(client.binding.searchPolicy, {
    jurisdiction: "cn",
    blockedDomainPatterns: ["wikipedia.org"]
  });

  const result = await client.searchWeb({
    keywords: "校园安全 指南",
    num: 2
  });
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].title, "教育部指南");
});

test("fetch 连接失败会归一成明确的搜索服务不可达错误", () => {
  const classified = classifyWebSearchFetchError("searxng", {
    name: "TypeError",
    message: "fetch failed",
    cause: {
      code: "ECONNREFUSED",
      syscall: "connect",
      address: "127.0.0.1",
      port: 8890
    }
  }, {
    baseUrl: "http://127.0.0.1:8890"
  });

  assert.equal(classified, "searxng_search_unreachable:econnrefused:http://127.0.0.1:8890");
});

test("searxng 客户端在连接失败时会抛出明确错误类型", async () => {
  const client = createSearxngWebSearchClient({
    provider: "searxng",
    baseUrl: "http://127.0.0.1:8890",
    searchPath: "/search",
    timeoutMs: 1000,
    resultsPerQuery: 3
  }, {
    fetchFn: async () => {
      const error = new TypeError("fetch failed");
      error.cause = {
        code: "ECONNREFUSED",
        syscall: "connect",
        address: "127.0.0.1",
        port: 8890
      };
      throw error;
    }
  });

  await assert.rejects(
    () => client.searchWeb({ keywords: "环境管理", num: 2 }),
    /searxng_search_unreachable:econnrefused:http:\/\/127\.0\.0\.1:8890/u
  );
});
