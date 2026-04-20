"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { adaptFrontendPromptInput } = require("../modules/pma/frontend-prompt-adapter");
const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const {
  adaptSchoolFrontendInput,
  buildSchoolPackInputEnvelope,
  canAdaptSchoolFrontendInput
} = require("../packs/school-safety/request-adapter");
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

function buildLegacyStructuredInput(overrides = {}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task254_legacy_001",
    inputSource: "tracewatch_console",
    datetime: "2026年04月14日",
    prv: "浙江省",
    city: "杭州市",
    grade: "小学一年级",
    scene: "学生校内外",
    appellation: "家长们",
    tagCount: 3,
    contentLenth: 200,
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_1",
      targetAudience: "parent",
      campusLocale: "urban"
    },
    ...overrides
  };
}

function buildPackInputOnlyRequest(overrides = {}) {
  const legacy = buildLegacyStructuredInput();
  return {
    schemaVersion: legacy.schemaVersion,
    requestId: "task254_pack_only_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句校园安全提醒，自动推荐合适主题。",
    schoolContext: legacy.schoolContext,
    packInput: {
      school: {
        datetime: legacy.datetime,
        prv: legacy.prv,
        city: legacy.city,
        grade: legacy.grade,
        scene: legacy.scene,
        appellation: legacy.appellation,
        tagCount: legacy.tagCount,
        contentLenth: legacy.contentLenth
      }
    },
    ...overrides
  };
}

test("task254 School Pack 适配器应把旧前端字段整理进 packInput.school", () => {
  const input = buildLegacyStructuredInput();
  const enveloped = buildSchoolPackInputEnvelope(input);

  assert.equal(canAdaptSchoolFrontendInput(input), true);
  assert.equal(enveloped.packInput.school.grade, "小学一年级");
  assert.equal(enveloped.packInput.school.scene, "学生校内外");
  assert.equal(enveloped.packInput.school.tagCount, 3);
  assert.equal(enveloped.packInput.school.contentLenth, 200);
});

test("task254 PMA 兼容适配壳应委派到 School Pack 请求适配器", () => {
  const input = buildLegacyStructuredInput({
    requestId: "task254_adapter_delegate",
    scene: "周末前家长群提醒",
    tagCount: 5,
    contentLenth: 500
  });
  const pmaAdapted = adaptFrontendPromptInput(input);
  const packAdapted = adaptSchoolFrontendInput(input);

  assert.deepEqual(pmaAdapted, packAdapted);
  assert.equal(pmaAdapted.packInput.school.scene, "周末前家长群提醒");
  assert.equal(pmaAdapted.frontendPromptFields.packKindHint, "weekly_5m");
});

test("task254 recommendation engine 应接受仅含 packInput.school 的请求", async () => {
  const request = buildPackInputOnlyRequest();
  const bundle = await buildRecommendationResult(request, buildDependencies());

  assert.equal(bundle.adaptedInput.packInput.school.grade, "小学一年级");
  assert.equal(bundle.adaptedInput.frontendPromptFields.packKindHint, "dismissal_1m");
  assert.equal(bundle.adaptedInput.timeContext.scene, "学生校内外");
  assert.equal(bundle.recommendation_result.decisionStatus, "recommended");
});

test("task254 packInput.school-only 的 5/500 样本仍应锁定 weekly_5m", async () => {
  const request = buildPackInputOnlyRequest({
    requestId: "task254_pack_weekly",
    packInput: {
      school: {
        datetime: "2026年04月14日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene: "周末前家长群提醒",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500
      }
    }
  });
  const bundle = await buildRecommendationResult(request, buildDependencies());

  assert.equal(bundle.adaptedInput.frontendPromptFields.packKindHint, "weekly_5m");
  assert.equal(bundle.recommendation_result.packRecommendation.packKind, "weekly_5m");
});

test("task254 PMA 入口仍能走 School Pack 适配器", () => {
  const adapted = adaptFrontendPromptInput(buildPackInputOnlyRequest({
    requestId: "task254_bridge_path"
  }));

  assert.equal(adapted.packInput.school.city, "杭州市");
  assert.equal(adapted.audienceContext.gradeDetail, "grade_1");
});
