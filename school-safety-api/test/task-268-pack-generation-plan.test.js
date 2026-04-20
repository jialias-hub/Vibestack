"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const {
  compileSchoolRequestContext
} = require("../packs/school-safety/request-compiler");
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
  tagCount,
  contentLenth,
  scene = "学生校内外"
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
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-04-14T10:00:00+08:00",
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
        datetime: "2026年04月14日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene,
        appellation: "同学们",
        tagCount,
        contentLenth
      }
    }
  };
}

test("task268 生成计划应按 1530 位形解释 tagCount 和正文预算", () => {
  const dismissalContext = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task268_generation_plan_001",
    tagCount: 4,
    contentLenth: 200
  }));
  const weeklyContext = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task268_generation_plan_002",
    tagCount: 6,
    contentLenth: 500,
    scene: "本周和周末学生校内外"
  }));

  assert.equal(dismissalContext.generationPlan.packKind, "dismissal_1m");
  assert.equal(dismissalContext.generationPlan.requestedThemeCount, 1);
  assert.equal(dismissalContext.generationPlan.requestedActionPointCount, 3);
  assert.equal(dismissalContext.generationPlan.effectiveContentLength, 200);
  assert.equal(dismissalContext.themeRecommendationPlan.desiredThemeCount, 1);

  assert.equal(weeklyContext.generationPlan.packKind, "weekly_5m");
  assert.equal(weeklyContext.generationPlan.requestedThemeCount, 5);
  assert.equal(weeklyContext.generationPlan.effectiveContentLength, 500);
  assert.equal(weeklyContext.themeRecommendationPlan.desiredThemeCount, 5);
  assert.deepEqual(
    weeklyContext.generationPlan.requiredStructureModules,
    ["本周复盘", "周末预警", "家校提醒"]
  );
});

test("task268 运行时 handoff 应把 1530 位形语义显式交给 TR", async () => {
  const result = await recommendAndPrepare(buildStructuredInput({
    requestId: "task268_handoff_001",
    tagCount: 4,
    contentLenth: 200
  }), buildDependencies());

  const handoff = result.prepare_response.llmHandoff;
  const promptLines = handoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n");

  assert.equal(handoff.context_brief.topic.plannedThemeCount, 1);
  assert.equal(handoff.context_brief.topic.requestedActionPointCount, 3);
  assert.match(handoff.context_brief.output.contentBudgetSummary, /200字/);
  assert.match(promptLines, /显式覆盖1个主题/);
  assert.match(promptLines, /只围绕1个主风险场景展开/);
  assert.match(promptLines, /最多写3个马上可执行的动作点/);
  assert.equal(
    handoff.pack_authoring_prompt.businessPromptAsset.slotValues.contentLength,
    200
  );
});
