"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const API_SERVER_PATH = path.resolve(__dirname, "../api/server.js");
const RUNTIME_ROUTES_PATH = path.resolve(__dirname, "../api/runtime-v2-routes.js");
const BUILDTIME_ROUTES_PATH = path.resolve(__dirname, "../api/buildtime-routes.js");
const PLAYGROUND_VIEW_PATH = path.resolve(__dirname, "../api/playground-view.js");

function readSource(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function invokeJson(server, method, targetPath, payload) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body)
    };

    const response = new EventEmitter();
    response.writeHead = (statusCode, headers) => {
      response.statusCode = statusCode;
      response.headers = headers;
    };
    response.end = (chunk) => {
      const text = chunk ? chunk.toString("utf8") : "";
      const contentType = response.headers?.["Content-Type"] || response.headers?.["content-type"] || "";
      resolve({
        statusCode: response.statusCode,
        body: text && contentType.includes("json") ? JSON.parse(text) : null,
        text
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => {
      request.end(body);
    });
  });
}

test("API 请求期外围入口不得导入旧 PMA/TR/业务 provider", () => {
  const source = [
    readSource(API_SERVER_PATH),
    readSource(RUNTIME_ROUTES_PATH)
  ].join("\n");
  const forbiddenSnippets = [
    "../modules/pma/",
    "../modules/tr/",
    "../packs/school-safety-v2/providers/",
    "loadRuleLibrary",
    "loadFactSource",
    "loadTimeFactSource",
    "loadDynamicFactPack",
    "loadDistrictDelta",
    "loadDistrictFactBundle",
    "loadCityPackAssets",
    "loadDistrictPackAssets",
    "createDynamicFactDetector",
    "createTimeFactNetworkVerifier",
    "validatePrepareRequest",
    "validateDraftCheckRequest",
    "createLlmNodeRouter",
    "createRecommendationAdapter",
    "resolveAssistantLlmClient",
    "runDraftCheck",
    "prefetchSemanticAssistRuntime",
    "SCHOOL_SAFETY_API_PORT",
    "SCHOOL_SAFETY_API_HOST",
    "School Safety API",
    "./dashboard-view",
    "runtime_endpoint_retired"
  ];

  for (const snippet of forbiddenSnippets) {
    assert.equal(source.includes(snippet), false, `api/server.js 仍命中旧运行期片段: ${snippet}`);
  }
});

test("运行期 API 路由和建包期 API 路由互不导入", () => {
  const runtimeSource = readSource(RUNTIME_ROUTES_PATH);
  const buildtimeSource = readSource(BUILDTIME_ROUTES_PATH);

  assert.equal(runtimeSource.includes("../modules/dkb"), false);
  assert.equal(runtimeSource.includes("governance"), false);
  assert.equal(runtimeSource.includes("sourceRoot"), false);
  assert.equal(buildtimeSource.includes("../modules/runtime-v2"), false);
  assert.equal(buildtimeSource.includes("../modules/tr-v2"), false);
});

test("API 展示入口不得继续暴露业务产品标题", () => {
  const playgroundSource = readSource(PLAYGROUND_VIEW_PATH);

  assert.equal(playgroundSource.includes("School Safety"), false);
  assert.match(playgroundSource, /TAD OS Runtime 测试窗口/u);
});

test("建包期页面不被运行期 session 配置卡住，运行期入口仍必须显式配置", async (t) => {
  const { createApp, startServer } = require("../api/server");

  assert.equal(typeof startServer, "function");
  const serverWithoutRuntimeConfig = createApp();
  t.after(() => serverWithoutRuntimeConfig.close());

  const buildtimeResponse = await invokeJson(serverWithoutRuntimeConfig, "GET", "/pack-rule-workbench", null);
  assert.equal(buildtimeResponse.statusCode, 200);

  const runtimeResponse = await invokeJson(serverWithoutRuntimeConfig, "POST", "/api/v0/prepare", {});
  assert.equal(runtimeResponse.statusCode, 500);
  assert.equal(runtimeResponse.body.error, "runtime_v2_dependencies_not_configured");
  assert.match(runtimeResponse.body.details.join("\n"), /explicit positive responseContextTtlMs or sessionStore/u);

  assert.doesNotThrow(() => {
    const server = createApp({
      responseContextTtlMs: 1000
    });
    server.close();
  });
});

test("旧请求期端点不再挂在运行期 API 上", async (t) => {
  const { createApp } = require("../api/server");
  const server = createApp({
    responseContextTtlMs: 1000
  });
  t.after(() => server.close());

  for (const endpoint of [
    "/api/v0/recommend-and-prepare",
    "/api/v0/draft-check",
    "/dashboard",
    "/dashboard/document",
    "/api/v0/dashboard",
    "/api/v0/dashboard/document"
  ]) {
    const method = endpoint.includes("dashboard") ? "GET" : "POST";
    const response = await invokeJson(server, method, endpoint, {});

    assert.equal(response.statusCode, 404, `${endpoint} 不应再挂在运行期 API 上`);
    assert.equal(response.body.error, "not_found");
  }
});

test("正式 main-chain API 只从 responseContextId 启动", async (t) => {
  const { createApp } = require("../api/server");
  const server = createApp({
    responseContextTtlMs: 1000
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/run-main-chain", {});

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "missing_response_context_id");
});
