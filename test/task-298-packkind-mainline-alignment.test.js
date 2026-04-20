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
  gradeDetail = "grade_1",
  schoolStage = "primary",
  requestTime = "2026-04-16T16:00:00+08:00",
  districtCode = "330110"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    schoolContext: {
      role: "teacher",
      schoolStage,
      gradeDetail,
      targetAudience: "parent",
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode,
      regionPrecision: "district"
    },
    timeContext: {
      requestTime,
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day"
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
        datetime: "2026年04月16日",
        prv: "浙江省",
        city: "杭州市",
        grade,
        scene,
        appellation: "家长们",
        tagCount,
        contentLenth
      }
    }
  };
}

test("task298 DPF 应编出 1530 主链所需稳定工件", () => {
  const artifacts = compileSchoolPackRequestArtifacts();

  assert.equal(artifacts.compiledPackKindPolicy.dismissal_1m.tagCountInterpretation.semanticMeaning, "action_point_count");
  assert.equal(artifacts.compiledPrimaryScenePolicy.dismissal_1m.primarySceneMode, "single_primary_scene");
  assert.ok(Array.isArray(artifacts.compiledStructureModules.holiday_30m.requiredModules));
  assert.ok(artifacts.compiledDraftCheckPolicyMatrix.contractsByPackKind.weekly_5m);
});

test("task298 dismissal_1m + tagCount=3 应解释为单主场景 + 最多 3 个动作点", () => {
  const context = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task298_dismissal_001",
    scene: "放学前家长群提醒",
    tagCount: 3,
    contentLenth: 200
  }));

  assert.equal(context.packKind, "dismissal_1m");
  assert.equal(context.generationPlan.tagCountSemanticMeaning, "action_point_count");
  assert.equal(context.generationPlan.requestedThemeCount, 1);
  assert.equal(context.generationPlan.requestedActionPointCount, 3);
  assert.equal(context.themeRecommendationPlan.desiredThemeCount, 1);
  assert.ok(context.defaultPrimarySceneCandidates.length > 0);
});

test("task298 weekly_5m + tagCount=5 应编出三段结构要求", () => {
  const context = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task298_weekly_001",
    scene: "本周和周末家长群提醒",
    tagCount: 5,
    contentLenth: 500
  }));

  assert.equal(context.packKind, "weekly_5m");
  assert.equal(context.generationPlan.tagCountSemanticMeaning, "theme_count");
  assert.equal(context.generationPlan.requestedThemeCount, 5);
  assert.deepEqual(
    context.generationPlan.requiredStructureModules,
    ["本周复盘", "周末预警", "家校提醒"]
  );
});

test("task298 holiday_30m + tagCount=7 应编出四大核心模块要求", () => {
  const context = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task298_holiday_001",
    scene: "假前家长群长提醒",
    tagCount: 7,
    contentLenth: 1000
  }));

  assert.equal(context.packKind, "holiday_30m");
  assert.equal(context.generationPlan.tagCountSemanticMeaning, "theme_module_count");
  assert.equal(context.generationPlan.requestedThemeModuleCount, 7);
  assert.deepEqual(
    context.generationPlan.requiredStructureModules,
    ["风险警示", "行为规范", "应急处置", "家校责任"]
  );
});

test("task298 强天气场景可进入默认主场景候选前列", () => {
  const context = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task298_weather_primary_001",
    scene: "雷雨天气放学前家长群提醒",
    tagCount: 3,
    contentLenth: 200
  }));

  assert.equal(context.packKind, "dismissal_1m");
  assert.equal(context.defaultPrimarySceneCandidates[0], "extreme_weather_general_safety");
});

test("task298 弱天气背景不应把 dismissal_1m 默认主场景固定改成天气", () => {
  const context = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task298_weather_background_001",
    scene: "今天有点热，放学前家长群提醒",
    tagCount: 3,
    contentLenth: 200
  }));

  assert.equal(context.packKind, "dismissal_1m");
  assert.notEqual(context.defaultPrimarySceneCandidates[0], "anti_bullying");
  assert.notEqual(context.defaultPrimarySceneCandidates[0], "extreme_weather_general_safety");
});

test("task298 不同年段的默认主场景候选池不再固定交通", async () => {
  const result = await buildRecommendationResult(buildStructuredInput({
    requestId: "task298_grade_pool_001",
    scene: "本周家长群提醒",
    tagCount: 5,
    contentLenth: 500,
    grade: "初中一年级",
    gradeDetail: "grade_7",
    schoolStage: "middle",
    districtCode: "330100"
  }), buildDependencies());

  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.equal(result.adaptedInput.packInput.school.compiledRequestContext.defaultPrimarySceneCandidates[0], "anti_bullying");
});

test("task298 TR 应优先消费编译后的 draft-check 合同", async () => {
  const result = await recommendAndPrepare(buildStructuredInput({
    requestId: "task298_handoff_contract_001",
    scene: "放学前家长群提醒",
    tagCount: 3,
    contentLenth: 200
  }), buildDependencies());

  const contract = result.prepare_response.llmHandoff.expression_preferences.draftCheckContract;
  assert.equal(contract.contractSource.artifact, "compiledDraftCheckPolicyMatrix");
  assert.equal(contract.packKind, "dismissal_1m");
  assert.ok(contract.validationMatrix.singleSceneLimit);
  assert.ok(contract.validationMatrix.actionPointLimit);
});
