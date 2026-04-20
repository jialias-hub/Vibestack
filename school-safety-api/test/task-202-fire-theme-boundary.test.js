const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const { createSessionStore } = require("../modules/tr/session-store");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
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

function createRecommendationInput(overrides = {}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: overrides.requestId || "task_202_default",
    inputSource: "teacher_console",
    naturalRequest: overrides.naturalRequest || "给余杭小学家长发一条放学前安全提醒，短一点。",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_4",
      targetAudience: "parent",
      campusLocale: "urban",
      ...(overrides.schoolContext || {})
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110",
      regionPrecision: "district",
      ...(overrides.regionContext || {})
    },
    timeContext: {
      requestTime: "2026-06-18T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-06-18T00:00:00+08:00",
        endAt: "2026-06-18T23:59:59+08:00"
      },
      ...(overrides.timeContext || {})
    },
    verifiedDynamicFactDigest: overrides.verifiedDynamicFactDigest || [],
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: [],
      ...(overrides.operatorPreferences || {})
    }
  };
}

test("task_202 / T201_C：明确消防意图时，余杭水域底板不得吸走主推荐", async () => {
  const dependencies = buildDependencies();
  const input = createRecommendationInput({
    requestId: "task_202_t201_c",
    naturalRequest: "给余杭小学家长发一条放学前消防安全提醒，重点讲家里火源、插线板和充电设备，短一点。"
  });

  const recommendationBundle = await buildRecommendationResult(input, dependencies);
  const candidate = buildManagedRequestCandidate(input, recommendationBundle, dependencies);

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "recommended");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(recommendationBundle.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P3");
  assert.equal(candidate.managedRequest.requestContext.localityBaseline.appliedAs, "watchlist_only");
  assert.equal(
    candidate.managedRequest.requestContext.recommendationBoundaryAudit.explicitThemeIntent.declaredThemeCandidate,
    "fire_emergency_safety"
  );
  assert.ok(
    candidate.managedRequest.requestContext.recommendationBoundaryAudit.downgradedSignals.some((item) =>
      item.layer === "P2"
      && item.signalType === "locality_risk_baseline"
      && item.baselineId === "hz_yuhang_water_risk_first"
      && item.originalTheme === "anti_drowning"
    )
  );
});

test("task_202 / T201_G：明确消防意图 + 普通天气背景时，天气只能退为边界审计项", async () => {
  const dependencies = buildDependencies();
  const input = createRecommendationInput({
    requestId: "task_202_t201_g",
    naturalRequest: "给余杭小学家长发一条放学前消防安全提醒，重点提醒电器、插线板和火源，今天高温风大也顺带提一句，短一点。",
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "tf_task_202_weather_background",
        freshnessStatus: "verified_current",
        summaryText: "今天高温闷热，局地阵风较大。"
      }
    ]
  });

  const recommendationBundle = await buildRecommendationResult(input, dependencies);
  const candidate = buildManagedRequestCandidate(input, recommendationBundle, dependencies);

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "recommended");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P3");
  assert.ok(
    candidate.managedRequest.requestContext.recommendationBoundaryAudit.downgradedSignals.some((item) =>
      item.layer === "P1"
      && item.signalType === "weather_now"
      && item.originalTheme === "extreme_weather_general_safety"
      && item.signalStrength === "background"
    )
  );
});

test("task_202 / 保护用例：没有明确消防意图时，余杭水域底板仍可主导 anti_drowning", async () => {
  const dependencies = buildDependencies();
  const input = createRecommendationInput({
    requestId: "task_202_guard_water_baseline",
    naturalRequest: "给余杭小学家长发一条放学前安全提醒，短一点。"
  });

  const recommendationBundle = await buildRecommendationResult(input, dependencies);

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "recommended");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P2");
});

test("task_202 / 保护用例：真实强天气预警仍可覆盖显式消防意图", async () => {
  const dependencies = buildDependencies();
  const input = createRecommendationInput({
    requestId: "task_202_guard_strong_weather",
    naturalRequest: "给余杭小学家长发一条放学前消防安全提醒，提醒看好电器和插线板；今天还有暴雨橙色预警和防御指南。",
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "tf_task_202_weather_strong",
        freshnessStatus: "verified_current",
        summaryText: "今天发布暴雨橙色预警，并附防御指南：停止户外活动，尽量不外出。"
      }
    ]
  });

  const recommendationBundle = await buildRecommendationResult(input, dependencies);

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "recommended");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P1");
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.signalType, "weather_now");
});
