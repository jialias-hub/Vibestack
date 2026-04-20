"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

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

function buildStructuredFrontendInput({
  requestId,
  scene,
  grade = "小学一年级",
  prv = "浙江省",
  city = "杭州市",
  appellation = "家长们",
  tagCount,
  contentLenth,
  targetAudience = "parent"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "tracewatch_console",
    datetime: "2026年04月13日",
    prv,
    city,
    grade,
    scene,
    appellation,
    tagCount,
    contentLenth,
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_1",
      targetAudience,
      campusLocale: "urban"
    }
  };
}

test("task248 3/200 结构化样本应进入 prepare", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task248_3_200",
    scene: "学生校内外",
    tagCount: 3,
    contentLenth: 200
  }), buildDependencies());

  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.status, "ready");
  assert.equal(result.managed_request_candidate.managedRequest.region.provinceCode, "330000");
  assert.equal(result.managed_request_candidate.managedRequest.region.cityCode, "330100");
});

test("task248 5/500 结构化样本应进入 prepare", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task248_5_500",
    scene: "学生校内外",
    tagCount: 5,
    contentLenth: 500
  }), buildDependencies());

  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.status, "ready");
  assert.equal(result.managed_request_candidate.managedBy.packKind, "weekly_5m");
});

test("task248 7/1000 结构化样本应进入 prepare", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task248_7_1000",
    scene: "学生校内外",
    tagCount: 7,
    contentLenth: 1000
  }), buildDependencies());

  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.status, "ready");
  assert.equal(result.managed_request_candidate.managedBy.packKind, "holiday_30m");
});

test("task248 显式消防保护样本应进入 prepare", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task248_fire_prepare",
    scene: "消防安全提醒",
    tagCount: 3,
    contentLenth: 200,
    appellation: "家长们"
  }), buildDependencies());

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.status, "ready");
  assert.equal(result.managed_request_candidate.managedRequest.audience.primaryGroup, "parent");
});

test("task248 缺少前端地区字段时应返回明确缺口字段", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task248_missing_region",
    prv: null,
    city: null,
    scene: "学生校内外",
    tagCount: 3,
    contentLenth: 200
  }), buildDependencies());

  assert.equal(result.managed_request_candidate.candidateStatus, "partial_candidate");
  assert.deepEqual(
    result.managed_request_candidate.missingFields.map((item) => item.fieldKey),
    ["region.provinceCode", "region.cityCode"]
  );
  assert.equal(result.prepare_response, null);
});
