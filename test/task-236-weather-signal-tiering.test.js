const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { adaptRecommendationInput, buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { runRecommendationKernel } = require("../modules/pma/recommendation-kernel");
const { loadPackProfile } = require("../modules/tr/loaders");

const projectRoot = path.resolve(__dirname, "..");
const schoolPackProfile = loadPackProfile(projectRoot);

function buildSchoolInput(overrides = {}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task236_default_request",
    inputSource: "teacher_console",
    naturalRequest: "给家长来一条安全提醒",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_4",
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
      requestTime: "2026-04-13T16:30:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    },
    ...overrides
  };
}

function buildKernelInput(overrides = {}) {
  return {
    schemaVersion: "pde_recommendation_kernel_input_v1",
    requestId: "task236_kernel_default",
    rawRequest: "给家长来一条安全提醒",
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110",
      regionPrecision: "district"
    },
    audienceContext: {
      schoolStage: "primary",
      gradeDetail: "grade_4",
      targetAudience: "parent"
    },
    timeContext: {
      datetime: "2026-04-13T16:30:00+08:00",
      scene: "school_day",
      season: "spring",
      memorialDay: null,
      timeSlot: "dismissal_window"
    },
    recommendationSignals: {
      strongSignals: [],
      weatherSignals: [],
      localityRiskBaseline: null,
      generalSceneSignals: [],
      explicitThemeIntent: null
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "short"
    },
    frontendPromptFields: {
      durationMinutes: 1,
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "short"
    },
    ...overrides
  };
}

test("task236 School Pack 天气 signal schema 应把强中弱三档写入 recommendationSignals", () => {
  const weakInput = buildSchoolInput({
    requestId: "task236_weather_tier_weak",
    naturalRequest: "给家长发一条放学前安全提醒",
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "task236_weather_fact_weak",
        freshnessStatus: "verified_current",
        summaryText: "今天多云到阴，气温平稳。"
      }
    ]
  });
  const mediumInput = buildSchoolInput({
    requestId: "task236_weather_tier_medium",
    naturalRequest: "给家长发一条放学前安全提醒",
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "task236_weather_fact_medium",
        freshnessStatus: "verified_current",
        summaryText: "今天高温闷热，放学路上注意防暑补水。"
      }
    ]
  });
  const strongInput = buildSchoolInput({
    requestId: "task236_weather_tier_strong",
    naturalRequest: "给家长发一条放学前安全提醒",
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "task236_weather_fact_strong",
        freshnessStatus: "verified_current",
        summaryText: "今日有暴雨蓝色预警，放学后暂停户外活动并注意避险指引。"
      }
    ]
  });

  const weakAdapted = adaptRecommendationInput(weakInput, { packPolicyProfile: schoolPackProfile });
  const mediumAdapted = adaptRecommendationInput(mediumInput, { packPolicyProfile: schoolPackProfile });
  const strongAdapted = adaptRecommendationInput(strongInput, { packPolicyProfile: schoolPackProfile });

  assert.equal(weakAdapted.recommendationSignals.weatherSignals[0].weatherStrengthTier, "weak");
  assert.equal(mediumAdapted.recommendationSignals.weatherSignals[0].weatherStrengthTier, "medium");
  assert.equal(strongAdapted.recommendationSignals.weatherSignals[0].weatherStrengthTier, "strong");
});

test("task236 强天气信号允许主导主题与位形闭合", async () => {
  const result = await runRecommendationKernel(buildKernelInput({
    requestId: "task236_strong_weather_primary",
    rawRequest: "给家长发一条放学前天气安全提醒",
    recommendationSignals: {
      strongSignals: [],
      weatherSignals: [
        {
          factType: "weather_now",
          factId: "task236_strong_weather_signal",
          summaryText: "暴雨蓝色预警，放学后暂停户外活动。",
          categories: ["heavy_rain"],
          isVerifiedSource: true,
          weatherStrengthTier: "strong",
          signalStrength: "strong",
          themeHints: ["extreme_weather_general_safety"],
          genericOnly: false
        }
      ],
      localityRiskBaseline: {
        primaryBaseline: {
          baselineId: "hz_yuhang_water_risk_first",
          priorityTheme: "anti_drowning",
          reasonCode: "district_water_risk_first",
          urgencyFloor: "medium_high",
          packKindHint: "dismissal_1m"
        },
        matchedBaselineIds: ["hz_yuhang_water_risk_first"],
        appliedFactors: ["district_waterfront_density"]
      },
      generalSceneSignals: [],
      explicitThemeIntent: null
    }
  }), { profile: schoolPackProfile });

  assert.equal(result.decisionStatus, "recommended");
  assert.equal(result.recommendedTheme, "extreme_weather_general_safety");
  assert.equal(result.recommendedPackKind, "dismissal_1m");
  assert.equal(result.primaryRecommendation.decisionLayer, "P1");
});

test("task236 中天气信号只参与竞争，不自动压过 P2 属地底板", async () => {
  const result = await runRecommendationKernel(buildKernelInput({
    requestId: "task236_medium_weather_vs_p2",
    rawRequest: "给家长来一条安全提醒",
    recommendationSignals: {
      strongSignals: [],
      weatherSignals: [
        {
          factType: "weather_now",
          factId: "task236_medium_weather_signal",
          summaryText: "今天高温闷热，接送时注意防暑补水。",
          categories: ["high_temperature"],
          isVerifiedSource: true,
          weatherStrengthTier: "medium",
          signalStrength: "background",
          themeHints: ["extreme_weather_general_safety"],
          genericOnly: false
        }
      ],
      localityRiskBaseline: {
        primaryBaseline: {
          baselineId: "hz_yuhang_water_risk_first",
          priorityTheme: "anti_drowning",
          reasonCode: "district_water_risk_first",
          urgencyFloor: "medium_high",
          packKindHint: "dismissal_1m"
        },
        matchedBaselineIds: ["hz_yuhang_water_risk_first"],
        matchedPortraitIds: ["waterside_exposure_school"],
        appliedFactors: ["district_waterfront_density"]
      },
      generalSceneSignals: [],
      explicitThemeIntent: null
    }
  }), { profile: schoolPackProfile });

  assert.equal(result.decisionStatus, "recommended");
  assert.equal(result.recommendedTheme, "anti_drowning");
  assert.equal(result.primaryRecommendation.decisionLayer, "P2");
});

test("task236 弱天气信号只作背景，不主导 P3 一般场景", async () => {
  const result = await runRecommendationKernel(buildKernelInput({
    requestId: "task236_weak_weather_background",
    rawRequest: "给家长来一条放学前过马路提醒",
    recommendationSignals: {
      strongSignals: [],
      weatherSignals: [
        {
          factType: "weather_now",
          factId: "task236_weak_weather_signal",
          summaryText: "今天多云，气温平稳。",
          categories: [],
          isVerifiedSource: true,
          weatherStrengthTier: "weak",
          signalStrength: "background",
          themeHints: ["extreme_weather_general_safety"],
          genericOnly: true
        }
      ],
      localityRiskBaseline: null,
      generalSceneSignals: [
        {
          signalType: "traffic_keywords",
          themeHint: "traffic_safety",
          packKindHint: "dismissal_1m",
          reasonCode: "scene_traffic_keywords"
        }
      ],
      explicitThemeIntent: null
    }
  }), { profile: schoolPackProfile });

  assert.equal(result.decisionStatus, "recommended");
  assert.equal(result.recommendedTheme, "traffic_safety");
  assert.equal(result.recommendedPackKind, "dismissal_1m");
  assert.equal(result.primaryRecommendation.decisionLayer, "P3");
});

test("task236 现有 P0 强信号与 packKind 闭合不回退", async () => {
  const result = await buildRecommendationResult(buildSchoolInput({
    requestId: "task236_p0_packkind_protection",
    naturalRequest: "给家长发一条放学前天气安全提醒",
    verifiedDynamicFactDigest: [
      {
        factType: "warning_status",
        factId: "task236_warning_fact",
        freshnessStatus: "verified_current",
        summaryText: "当前有强对流天气预警。"
      },
      {
        factType: "weather_now",
        factId: "task236_weather_fact",
        freshnessStatus: "verified_current",
        summaryText: "今日有暴雨蓝色预警，放学后暂停户外活动。"
      }
    ]
  }), { packPolicyProfile: schoolPackProfile });

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.ok(result.recommendation_result.packRecommendation);
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.recommendation_result.primaryRecommendation.decisionLayer, "P0");
});
