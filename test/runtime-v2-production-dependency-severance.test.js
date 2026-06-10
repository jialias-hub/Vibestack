"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const PROJECT_ROOT = path.resolve(__dirname, "..");

function collectJsFiles(targetPath) {
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    return targetPath.endsWith(".js") ? [targetPath] : [];
  }

  return fs.readdirSync(targetPath, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      return collectJsFiles(entryPath);
    }
    return entry.name.endsWith(".js") ? [entryPath] : [];
  });
}

function read(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function relative(filePath) {
  return path.relative(PROJECT_ROOT, filePath);
}

const RUNTIME_PRODUCTION_TARGETS = [
  "api/server.js",
  "api/runtime-v2-routes.js",
  "api/playground-view.js",
  "api/http-utils.js",
  "modules/pma-v2",
  "modules/active-context-v2",
  "modules/rnc-v2",
  "modules/runtime-v2",
  "modules/tr-v2"
].map((item) => path.join(PROJECT_ROOT, item));

const FORBIDDEN_OLD_RUNTIME_DEPENDENCIES = [
  "../modules/pma/",
  "../modules/tr/",
  "modules/pma/",
  "modules/tr/",
  "../packs/school-safety",
  "packs/school-safety",
  "request-compiler",
  "request-adapter",
  "school-weather",
  "loadRuleLibrary",
  "loadFactSource",
  "loadTimeFactSource",
  "loadDynamicFactPack",
  "createDynamicFactDetector",
  "createTimeFactNetworkVerifier",
  "validatePrepareRequest",
  "validateDraftCheckRequest",
  "createLlmNodeRouter",
  "resolveAssistantLlmClient",
  "prefetchSemanticAssistRuntime"
];

test("运行期生产源码不再依赖旧 PMA/TR/School 请求期实现", () => {
  const offenders = [];
  for (const filePath of RUNTIME_PRODUCTION_TARGETS.flatMap(collectJsFiles)) {
    const source = read(filePath);
    for (const forbidden of FORBIDDEN_OLD_RUNTIME_DEPENDENCIES) {
      if (source.includes(forbidden)) {
        offenders.push(`${relative(filePath)} -> ${forbidden}`);
      }
    }
  }

  assert.deepEqual(offenders, []);
});

test("运行期路由不导入建包期和治理能力，建包期路由不导入运行期执行能力", () => {
  const runtimeRoute = read(path.join(PROJECT_ROOT, "api/runtime-v2-routes.js"));
  const buildtimeRoute = read(path.join(PROJECT_ROOT, "api/buildtime-routes.js"));

  for (const forbidden of [
    "../modules/dkb",
    "governance-workbench-view",
    "sourceRoot",
    "runBuildTimeKnowledgeChain"
  ]) {
    assert.equal(runtimeRoute.includes(forbidden), false, `runtime-v2 route 误导入建包期能力: ${forbidden}`);
  }

  for (const forbidden of [
    "../modules/runtime-v2",
    "../modules/tr-v2",
    "prepareRuntimeV2Session",
    "runRuntimeV2FormalMainChain",
    "createSessionStore"
  ]) {
    assert.equal(buildtimeRoute.includes(forbidden), false, `buildtime route 误导入运行期能力: ${forbidden}`);
  }
});

test("组合服务器只组合 v2 运行期路由和建包期路由，不直接持有旧运行依赖", () => {
  const serverSource = read(path.join(PROJECT_ROOT, "api/server.js"));

  assert.match(serverSource, /handleRuntimeV2Route/u);
  assert.match(serverSource, /handleBuildtimeRoute/u);
  assert.equal(serverSource.includes("../modules/dkb"), false);
  assert.equal(serverSource.includes("../modules/runtime-v2"), false);
  assert.equal(serverSource.includes("../modules/tr-v2"), false);
  assert.equal(serverSource.includes("../modules/pma/"), false);
  assert.equal(serverSource.includes("../modules/tr/"), false);
});
