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
  tagCount,
  contentLenth,
  scene = "学生校内外",
  grade = "小学一年级",
  prv = "浙江省",
  city = "杭州市",
  appellation = "同学们",
  intent = "smart_recommend",
  datetime = "2026年04月13日"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "tracewatch_console",
    datetime,
    prv,
    city,
    grade,
    scene,
    appellation,
    tagCount,
    contentLenth,
    intent
  };
}

async function runStructuredCase(caseInput) {
  return recommendAndPrepare(buildStructuredFrontendInput(caseInput), buildDependencies());
}

test("task246 3/200 真实前端字段应稳定落回 dismissal_1m 主干", async () => {
  const result = await runStructuredCase({
    requestId: "task246_dismissal_001",
    tagCount: 3,
    contentLenth: 200
  });

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.notEqual(result.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.managed_request_candidate.managedBy.packKind, "dismissal_1m");
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "dismissal_1m"
  );
  assert.match(result.managed_request_candidate.candidateStatus, /ready_candidate|partial_candidate/);
});

test("task246 5/500 真实前端字段应稳定落回 weekly_5m 主干", async () => {
  const result = await runStructuredCase({
    requestId: "task246_weekly_001",
    tagCount: 5,
    contentLenth: 500
  });

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.notEqual(result.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.equal(result.managed_request_candidate.managedBy.packKind, "weekly_5m");
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "weekly_5m"
  );
  assert.match(result.managed_request_candidate.candidateStatus, /ready_candidate|partial_candidate/);
});

test("task246 7/1000 真实前端字段应稳定落回 holiday_30m 主干", async () => {
  const result = await runStructuredCase({
    requestId: "task246_holiday_001",
    tagCount: 7,
    contentLenth: 1000
  });

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.notEqual(result.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "holiday_30m");
  assert.equal(result.managed_request_candidate.managedBy.packKind, "holiday_30m");
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "holiday_30m"
  );
  assert.match(result.managed_request_candidate.candidateStatus, /ready_candidate|partial_candidate/);
});

test("task246 显式消防保护样本不应被真实前端字段主干策略误伤", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task246_fire_001",
    tagCount: 3,
    contentLenth: 200,
    scene: "消防安全提醒"
  }), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.managed_request_candidate.managedBy.packKind, "dismissal_1m");
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "dismissal_1m"
  );
  assert.match(result.managed_request_candidate.candidateStatus, /ready_candidate|partial_candidate/);
});
