"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { createRecommendationAdapter } = require("../modules/pma/recommendation-adapter");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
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
  appellation = "同学们",
  tagCount,
  contentLenth,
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
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_1",
      targetAudience: "parent",
      campusLocale: "urban"
    }
  };
}

test("task244 结构化前端输入契约应被推荐入口接受", () => {
  const dependencies = buildDependencies();
  const adapter = createRecommendationAdapter({ packBundle: dependencies.packBundle });
  const errors = adapter.validateInput(buildStructuredFrontendInput({
    requestId: "task244_validate_001",
    scene: "学生校内外",
    tagCount: 3,
    contentLenth: 200
  }));

  assert.deepEqual(errors, []);
});

test("task244 dismissal_1m 结构化输入应稳定锁定 dismissal_1m 主干", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task244_dismissal_001",
    scene: "学生校内外",
    tagCount: 3,
    contentLenth: 200
  }), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.notEqual(result.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.match(result.managed_request_candidate.candidateStatus, /ready_candidate|partial_candidate/);
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "dismissal_1m"
  );
  assert.equal(result.managed_request_candidate.managedBy.packKind, "dismissal_1m");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.ok(result.managed_request_candidate.managedRequest);
});

test("task244 weekly_5m 结构化输入应稳定锁定 weekly_5m 主干", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task244_weekly_001",
    scene: "学生校内外",
    tagCount: 5,
    contentLenth: 500
  }), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.notEqual(result.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.match(result.managed_request_candidate.candidateStatus, /ready_candidate|partial_candidate/);
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "weekly_5m"
  );
  assert.equal(result.managed_request_candidate.managedBy.packKind, "weekly_5m");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.ok(result.managed_request_candidate.managedRequest);
});

test("task244 holiday_30m 结构化输入应稳定锁定 holiday_30m 主干", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task244_holiday_001",
    scene: "学生校内外",
    tagCount: 7,
    contentLenth: 1000
  }), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.notEqual(result.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.match(result.managed_request_candidate.candidateStatus, /ready_candidate|partial_candidate/);
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "holiday_30m"
  );
  assert.equal(result.managed_request_candidate.managedBy.packKind, "holiday_30m");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "holiday_30m");
  assert.ok(result.managed_request_candidate.managedRequest);
});

test("task244 显式消防主题样本不应被结构化主干策略误伤", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task244_fire_001",
    scene: "消防安全提醒",
    tagCount: 3,
    contentLenth: 200
  }), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.match(result.managed_request_candidate.candidateStatus, /ready_candidate|partial_candidate/);
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(result.managed_request_candidate.managedBy.packKind, "dismissal_1m");
  assert.ok(result.managed_request_candidate.managedRequest);
});

test("task244 显式天气主题样本不应被结构化主干策略误伤", async () => {
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task244_weather_001",
    scene: "天气安全提醒",
    tagCount: 5,
    contentLenth: 500
  }), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.match(result.managed_request_candidate.candidateStatus, /ready_candidate|partial_candidate/);
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(result.managed_request_candidate.managedBy.packKind, "weekly_5m");
  assert.ok(result.managed_request_candidate.managedRequest);
});

test("task244 scene 应保持原始透传，不应被 currentTimeTag 覆盖", async () => {
  const input = buildStructuredFrontendInput({
    requestId: "task244_scene_001",
    scene: "周末前家长群提醒",
    tagCount: 5,
    contentLenth: 500
  });
  const recommendationBundle = await buildRecommendationResult(input, buildDependencies());
  const result = await recommendAndPrepare(input, buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(recommendationBundle.adaptedInput.timeContext.scene, "周末前家长群提醒");
  assert.notEqual(recommendationBundle.adaptedInput.timeContext.currentTimeTag, "周末前家长群提醒");
  assert.equal(result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind, "weekly_5m");
  assert.equal(result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.evidenceTerms.includes("scene:周末前家长群提醒"), true);
});
