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

function buildStructuredInput({
  requestId,
  scene,
  tagCount,
  contentLenth,
  grade = "小学一年级",
  appellation = "家长们",
  datetime = "2026年04月14日",
  prv = "浙江省",
  city = "杭州市",
  schoolStage = "primary",
  gradeDetail = "grade_1",
  targetAudience = "parent"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    schoolContext: {
      role: "teacher",
      schoolStage,
      gradeDetail,
      targetAudience,
      campusLocale: "urban"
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
        datetime,
        prv,
        city,
        grade,
        scene,
        appellation,
        tagCount,
        contentLenth
      }
    }
  };
}

async function buildThemePlanResult(input) {
  const result = await buildRecommendationResult(input, buildDependencies());
  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.ok(result.recommendation_result.themeRecommendationPlan);
  return result;
}

test("task261 3/200 应生成 dismissal_1m 的单主场景计划和 3 个动作点", async () => {
  const result = await buildThemePlanResult(buildStructuredInput({
    requestId: "task261_dismissal_001",
    scene: "学生校内外家长群提醒",
    tagCount: 3,
    contentLenth: 200
  }));

  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.recommendation_result.themeRecommendationPlan.desiredThemeCount, 1);
  assert.equal(result.recommendation_result.themeRecommendationPlan.themes.length, 1);
  assert.equal(result.adaptedInput.packInput.school.compiledRequestContext.generationPlan.requestedActionPointCount, 3);
  assert.equal(result.recommendation_result.secondaryWatchlist.length, 0);
});

test("task261 5/500 应生成 weekly_5m 的 5 主题推荐计划", async () => {
  const result = await buildThemePlanResult(buildStructuredInput({
    requestId: "task261_weekly_001",
    scene: "本周家长群校园安全提醒",
    tagCount: 5,
    contentLenth: 500
  }));

  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.equal(result.recommendation_result.themeRecommendationPlan.desiredThemeCount, 5);
  assert.equal(result.recommendation_result.themeRecommendationPlan.themes.length, 5);
  assert.equal(result.recommendation_result.secondaryWatchlist.length, 4);
});

test("task261 7/1000 应生成 holiday_30m 的 7 主题推荐计划", async () => {
  const result = await buildThemePlanResult(buildStructuredInput({
    requestId: "task261_holiday_001",
    scene: "假前家长群长提醒",
    tagCount: 7,
    contentLenth: 1000
  }));

  assert.equal(result.recommendation_result.packRecommendation.packKind, "holiday_30m");
  assert.equal(result.recommendation_result.themeRecommendationPlan.desiredThemeCount, 7);
  assert.equal(result.recommendation_result.themeRecommendationPlan.themes.length, 7);
  assert.equal(result.recommendation_result.secondaryWatchlist.length, 6);
});

test("task261 泛请求不应稳定只落到单一 anti_bullying", async () => {
  const result = await buildThemePlanResult(buildStructuredInput({
    requestId: "task261_generic_multi_001",
    scene: "学生校内外",
    tagCount: 5,
    contentLenth: 500
  }));

  const themes = result.recommendation_result.themeRecommendationPlan.themes;
  assert.equal(themes.length, 5);
  assert.ok(new Set(themes).size > 1);
  assert.notDeepEqual(themes, ["anti_bullying"]);
  assert.ok(themes.some((theme) => theme !== "anti_bullying"));
});

test("task261 显式消防主题仍保持保护，不被多主题计划误伤", async () => {
  const result = await buildThemePlanResult(buildStructuredInput({
    requestId: "task261_fire_001",
    scene: "消防安全提醒",
    tagCount: 3,
    contentLenth: 200
  }));

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.themeRecommendationPlan.themes[0], "fire_emergency_safety");
  assert.equal(result.recommendation_result.themeRecommendationPlan.themes.length, 1);
  assert.equal(result.adaptedInput.packInput.school.compiledRequestContext.generationPlan.requestedActionPointCount, 3);
});
