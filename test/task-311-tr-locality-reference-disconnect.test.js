"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack,
  loadDistrictDelta,
  loadDistrictFactBundle,
  loadCityPackAssets,
  loadDistrictPackAssets
} = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const {
  buildAttributionReport
} = require("../scripts/run-task-311-tr-locality-reference-attribution");

const PROJECT_ROOT = path.resolve(__dirname, "..");

function read(relativePath) {
  return fs.readFileSync(path.join(PROJECT_ROOT, relativePath), "utf8");
}

function readExample(relativePath) {
  return JSON.parse(read(relativePath));
}

function createDependencies(extra = {}) {
  return {
    ruleLibrary: loadRuleLibrary(PROJECT_ROOT, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(PROJECT_ROOT),
    timeFactSource: loadTimeFactSource(PROJECT_ROOT),
    dynamicFactPack: loadDynamicFactPack(PROJECT_ROOT),
    dynamicFactDetector: createDynamicFactDetector(),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null,
    ...extra
  };
}

function joinRenderedContent(response) {
  return (response.renderPayload?.sections || []).map((section) => section.content).join("\n");
}

test("task311 district-runtime 不再被 orchestrator / fact-resolver 成稿链引用", () => {
  const orchestratorSource = read("modules/tr/orchestrator.js");
  const factResolverSource = read("modules/tr/fact-resolver.js");
  const dashboardSource = read("modules/tr/dashboard-data.js");
  const districtRuntimeSource = read("modules/tr/district-runtime.js");

  assert.equal(orchestratorSource.includes("district-runtime"), false);
  assert.equal(factResolverSource.includes("district-runtime"), false);
  assert.equal(factResolverSource.includes("buildRetiredRegionalFactContext"), true);
  assert.equal(dashboardSource.includes("不参与成稿执行链"), true);
  assert.equal(districtRuntimeSource.includes("不再作为成稿权威来源"), true);
});

test("task311 旧属地包依赖注入后仍不能影响 renderPayload 正文", async () => {
  const result = await prepareSession(
    readExample("api/examples/regression-linping/prepare-linping-dismissal-1m.json"),
    createDependencies({
      districtDelta: loadDistrictDelta(PROJECT_ROOT),
      districtFactBundle: loadDistrictFactBundle(PROJECT_ROOT)
    })
  );
  const content = joinRenderedContent(result.response);
  const cityFactContext = result.debug.contracts.factBindingOutput.cityFactContext;
  const districtFactContext = result.debug.contracts.factBindingOutput.districtFactContext;

  assert.equal(result.response.status, "ready");
  assert.equal(result.debug.extension.policyContext.cityContext, null);
  assert.equal(result.debug.extension.policyContext.districtContext, null);
  assert.equal(result.debug.extension.policyContext.legacyLocalityRuntimeStatus.trustedForRuntime, false);
  assert.equal(result.debug.extension.policyContext.legacyLocalityRuntimeStatus.participatesInGeneration, false);
  assert.equal(cityFactContext.active, false);
  assert.equal(cityFactContext.trustedForRuntime, false);
  assert.equal(districtFactContext.active, false);
  assert.equal(districtFactContext.trustedForRuntime, false);
  assert.equal(content.includes("临平侧重"), false);
  assert.equal(content.includes("放学加点"), false);
  assert.equal(content.includes("城区交通秩序提醒"), false);
});

test("task311 城市层和区县层旧资产同时注入时，也不能补写正文", async () => {
  const result = await prepareSession(
    readExample("api/examples/regression-jiangbei/prepare-jiangbei-weekly-5m.json"),
    createDependencies({
      cityPackAssets: loadCityPackAssets(PROJECT_ROOT),
      districtPackAssets: loadDistrictPackAssets(PROJECT_ROOT)
    })
  );
  const content = joinRenderedContent(result.response);

  assert.equal(result.response.status, "ready");
  assert.equal(result.debug.extension.policyContext.cityContext, null);
  assert.equal(result.debug.extension.policyContext.districtContext, null);
  assert.equal(result.debug.contracts.factBindingOutput.cityFactContext.active, false);
  assert.equal(result.debug.contracts.factBindingOutput.districtFactContext.active, false);
  assert.equal(content.includes("宁波市共用"), false);
  assert.equal(content.includes("江北区补点"), false);
});

test("task311 归因报告应证明旧属地包不能影响正文", () => {
  const report = buildAttributionReport();

  assert.equal(report.summary.dashboardParticipatesInGeneration, false);
  assert.equal(report.summary.districtRuntimeParticipatesInGeneration, false);
  assert.equal(report.summary.factResolverOldLocalityAuthorityEnabled, false);
  assert.equal(report.summary.trOldLocalityPackCanAffectDraft, false);
  assert.equal(report.summary.requestTimeSelectionEnabled, false);
  assert.equal(report.summary.candidateSelectionMode, "disabled");
});
