"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");
const {
  compileSchoolRequestContext
} = require("../packs/school-safety/request-compiler");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function buildDependencies() {
  const packRegistry = getPackRegistry(projectRoot);
  const packBundle = packRegistry.getActivePack();

  return {
    packRegistry,
    packBundle,
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null,
    dynamicFactDetector: createDynamicFactDetector()
  };
}

function buildSuzhouStructuredInput({
  requestId = "task315_suzhou_region_identity",
  targetAudience = "student"
} = {}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "tracewatch_console",
    datetime: "2026年04月17日",
    prv: "江苏省",
    city: "苏州市",
    grade: "小学二年级",
    scene: "放学前给同学们口头讲一条交通安全提醒，重点是校门口、路口和过马路。",
    appellation: "同学们",
    tagCount: 3,
    contentLenth: 200,
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_2",
      targetAudience,
      campusLocale: "urban"
    }
  };
}

test("task315 直接编译真实前端省市字段时，应补出 provinceCode 与 cityCode", () => {
  const context = compileSchoolRequestContext(buildSuzhouStructuredInput());

  assert.equal(context.prepareAdmission.resolvedRegion.provinceCode, "320000");
  assert.equal(context.prepareAdmission.resolvedRegion.cityCode, "320500");
  assert.equal(context.prepareAdmission.resolvedRegion.regionPrecision, "city");
  assert.equal(context.prepareAdmission.resolvedRegion.provinceName, "江苏省");
  assert.equal(context.prepareAdmission.resolvedRegion.cityName, "苏州市");
  assert.deepEqual(
    context.prepareAdmission.policy.hardRequiredFields,
    [
      "intent.scenario",
      "audience.primaryGroup",
      "audience.schoolStage",
      "region.provinceCode",
      "region.cityCode",
      "channel.type",
      "timeContext.requestTime"
    ]
  );
});

test("task315 真实前端样本在不恢复旧属地权威的情况下，应进入 prepare", async () => {
  const result = await recommendAndPrepare(
    buildSuzhouStructuredInput({
      requestId: "task315_prepare_ready"
    }),
    buildDependencies()
  );

  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.status, "ready");
  assert.equal(result.managed_request_candidate.managedRequest.region.provinceCode, "320000");
  assert.equal(result.managed_request_candidate.managedRequest.region.cityCode, "320500");
  assert.deepEqual(result.managed_request_candidate.missingFields, []);
});

test("task315 地区身份补齐后，旧属地运行时权威与新候选链状态不得变化", () => {
  const artifacts = compileSchoolPackRequestArtifacts({});

  assert.equal(artifacts.regionBindingIndex.provinceCodeByLabel["江苏省"], "320000");
  assert.equal(artifacts.regionBindingIndex.cityCodeByLabel["苏州市"], "320500");
  assert.equal(artifacts.regionBindingIndex.identityOnly, true);
  assert.equal(artifacts.regionBindingIndex.legacyLocalityRuntimeAuthorityEnabled, false);
  assert.equal(artifacts.compiledRetiredLocalityPackStatus.oldLocalityPackRuntimeAuthorityEnabled, false);
  assert.equal(artifacts.compiledSceneBundleCandidateLayers.requestTimeSelectionEnabled, false);
  assert.equal(artifacts.compiledSceneBundleCandidateLayers.candidateSelectionMode, "disabled");
  assert.ok(
    artifacts.regionBindingIndex.sourceArtifacts.supplementalIdentityCatalog.includes(
      "school-safety-jiangsu-suzhou-city-fact-bundle-v1-sample.json"
    )
  );
});
