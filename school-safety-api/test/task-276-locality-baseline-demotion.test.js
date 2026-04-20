"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function buildDependencies() {
  clearPackRegistryCache();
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

function buildStructuredInput({
  requestId,
  scene,
  tagCount,
  contentLenth,
  districtCode = "330113",
  cityCode = "330100"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_1",
      targetAudience: "parent",
      campusLocale: "urban",
      trafficExposure: "high"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode,
      districtCode,
      regionPrecision: districtCode ? "district" : "city"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "medium",
      mustAvoid: [],
      preferredThemes: []
    },
    packInput: {
      school: {
        datetime: "2026年04月15日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene,
        appellation: "家长们",
        tagCount,
        contentLenth
      }
    }
  };
}

test("task276 dismissal_1m 弱泛家长群请求不再稳定主落 anti_bullying", async () => {
  const result = await buildRecommendationResult(buildStructuredInput({
    requestId: "task276_dismissal_generic_001",
    scene: "学生校内外家长群提醒",
    tagCount: 3,
    contentLenth: 200
  }), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.recommendation_result.primaryRecommendation.decisionLayer, "P3");
  assert.notEqual(result.recommendation_result.recommendedTheme.scenario, "anti_bullying");
  assert.ok(result.inferred.recommendationSignals.localityRiskBaseline);
  assert.equal(result.inferred.recommendationSignals.localityRiskBaseline.primaryBaseline, null);
});

test("task276 tagCount=3 的 1m 智能提醒应按 1530 合同回到单主场景 + 动作点语义", async () => {
  const result = await buildRecommendationResult(buildStructuredInput({
    requestId: "task276_dismissal_plan_001",
    scene: "学生校内外家长群提醒",
    tagCount: 3,
    contentLenth: 200
  }), buildDependencies());

  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.recommendation_result.themeRecommendationPlan.themes.length, 1);
  assert.equal(result.recommendation_result.themeRecommendationPlan.desiredThemeCount, 1);
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "traffic_safety");
  assert.notDeepEqual(result.recommendation_result.themeRecommendationPlan.themes, ["anti_bullying"]);
  assert.ok(result.recommendation_result.themeRecommendationPlan.themes.includes("traffic_safety"));
});

test("task276 tagCount=4 扩主题样本不再被单主题强吸", async () => {
  const result = await buildRecommendationResult(buildStructuredInput({
    requestId: "task276_expand_generic_001",
    scene: "学生校内外家长群提醒",
    tagCount: 4,
    contentLenth: 360
  }), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.ok(result.recommendation_result.themeRecommendationPlan.themes.length >= 3);
  assert.ok(result.recommendation_result.themeRecommendationPlan.themes.some((theme) => theme !== "anti_bullying"));
  assert.notEqual(result.recommendation_result.themeRecommendationPlan.candidateThemePool[0], "anti_bullying");
  assert.ok(result.recommendation_result.themeRecommendationPlan.secondaryWatchlist.length >= 2);
});

test("task276 显式消防保护样本不回退", async () => {
  const result = await buildRecommendationResult(buildStructuredInput({
    requestId: "task276_fire_guard_001",
    scene: "消防安全提醒",
    tagCount: 3,
    contentLenth: 200
  }), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.themeRecommendationPlan.themes[0], "fire_emergency_safety");
});

test("task276 显式天气与假期强主题样本不回退", async () => {
  const weatherResult = await buildRecommendationResult(buildStructuredInput({
    requestId: "task276_weather_guard_001",
    scene: "天气安全提醒",
    tagCount: 3,
    contentLenth: 200
  }), buildDependencies());
  const holidayResult = await buildRecommendationResult(buildStructuredInput({
    requestId: "task276_holiday_guard_001",
    scene: "假前家长群长提醒",
    tagCount: 7,
    contentLenth: 1000
  }), buildDependencies());

  assert.equal(weatherResult.recommendation_result.decisionStatus, "recommended");
  assert.equal(weatherResult.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.equal(holidayResult.recommendation_result.decisionStatus, "recommended");
  assert.equal(holidayResult.recommendation_result.packRecommendation.packKind, "holiday_30m");
  assert.equal(holidayResult.recommendation_result.recommendedTheme.scenario, "holiday_travel_safety");
});
