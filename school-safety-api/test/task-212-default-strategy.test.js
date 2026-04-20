"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runRecommendationKernel } = require("../modules/pma/recommendation-kernel");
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

test("task212 弱泛请求应保守进入 needs_clarification", async () => {
  const input = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task212_weak_generic_001",
    inputSource: "teacher_console",
    naturalRequest: "来一条校园安全提醒",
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
      requestTime: "2026-04-11T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-11T00:00:00+08:00",
        endAt: "2026-04-11T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };

  const result = await buildRecommendationResult(input, buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "needs_clarification");
  assert.equal(result.recommendation_result.recommendedTheme?.scenario ?? null, null);
  assert.equal(result.recommendation_result.packRecommendation, null);
});

test("task212 假前泛请求应默认锁 holiday_30m 并闭合 holiday_travel_safety", async () => {
  const input = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task212_holiday_generic_001",
    inputSource: "teacher_console",
    naturalRequest: "给家长发一条假前安全提醒，简短一点。",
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
      districtCode: "330113",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-04-03T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-03T00:00:00+08:00",
        endAt: "2026-04-03T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [
      {
        factType: "holiday_window",
        factId: "task212_holiday_window_001",
        freshnessStatus: "verified_current",
        summaryText: "当前已进入假前窗口。"
      }
    ],
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "medium",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };

  const result = await buildRecommendationResult(input, buildDependencies());
  const candidate = buildManagedRequestCandidate(input, result, buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "holiday_travel_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "holiday_30m");
  assert.equal(candidate.candidateStatus, "ready_candidate");
  assert.equal(candidate.managedRequest.intent.scenario, "holiday_travel_safety");
  assert.equal(candidate.managedBy.packKind, "holiday_30m");
  assert.equal(candidate.packHint.packKind, "holiday_30m");
});

test("task212 未核验天气异常应保守进入 needs_clarification", async () => {
  const result = await runRecommendationKernel({
    schemaVersion: "pde_recommendation_kernel_input_v1",
    requestId: "task212_weather_unverified_001",
    rawRequest: "今天余杭天气不太好，给小学家长发一条校园安全提醒，简短一点。",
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
      datetime: "2026-04-11T16:00:00+08:00",
      scene: "school_day",
      season: "spring",
      memorialDay: null,
      timeSlot: "default"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "short"
    },
    recommendationSignals: {
      strongSignals: [],
      weatherSignals: [
        {
          factType: "weather_now",
          factId: "task212_weather_unverified_fact_001",
          summaryText: "今天天气不太好，需关注一般安全风险。",
          categories: ["high_temperature"],
          isVerifiedSource: false,
          themeHints: [],
          genericOnly: true
        }
      ],
      localityRiskBaseline: null,
      generalSceneSignals: []
    }
  }, { profile: buildDependencies().ruleLibrary });

  assert.equal(result.decisionStatus, "needs_clarification");
  assert.equal(result.recommendedTheme, null);
});

test("task212 推荐结果的正文保护规则应进入 handoff prompt", async () => {
  const input = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task212_prompt_guardrail_001",
    inputSource: "teacher_console",
    naturalRequest: "给小学家长做一条每周5分钟防欺凌提醒，口吻自然一点。",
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
      requestTime: "2026-04-11T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-11T00:00:00+08:00",
        endAt: "2026-04-11T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "medium",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };

  const result = await recommendAndPrepare(input, buildDependencies());
  const summary = result.prepare_response.llmHandoff.pack_authoring_prompt.resolvedContextSlots.outputFormatSummary;

  assert.ok(summary.includes("仅进metadata/slots/audit"));
  assert.ok(summary.includes("secondaryWatchlist"));
  assert.ok(summary.includes("recommendationBoundaryAudit"));
  assert.ok(summary.includes("公开求助电话"));
  assert.ok(summary.includes("正文只保留"));
});

test("task212 明确火源意图不应被一般天气或属地底板吸走", async () => {
  const input = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task212_fire_priority_001",
    inputSource: "teacher_console",
    naturalRequest: "给家长发一条消防安全提醒，家里火源、插线板、充电设备要注意，今天高温也先别乱碰电器。",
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
      requestTime: "2026-04-11T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-11T00:00:00+08:00",
        endAt: "2026-04-11T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "task212_fire_weather_fact_001",
        freshnessStatus: "verified_current",
        allowedExpressionScope: "risk_tip_only",
        summaryText: "今天高温闷热。"
      }
    ],
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };

  const result = await buildRecommendationResult(input, buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.ok(result.recommendation_result.primaryRecommendation);
});
