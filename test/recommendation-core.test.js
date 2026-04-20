const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { createSessionStore } = require("../modules/tr/session-store");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function readExample(name) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", name), "utf8"));
}

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "test", "fixtures", name), "utf8"));
}

function findTask040Sample(sampleId) {
  const samples = readFixture("task-040-recommend-and-prepare-natural-samples.json");
  return samples.find((item) => item.sampleId === sampleId);
}

function findTask046Sample(sampleId) {
  const samples = readFixture("task-046-1530-natural-samples.json");
  return samples.find((item) => item.sampleId === sampleId);
}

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

test("推荐层应把明确涉水语义保守映射到 anti_drowning 并串到 prepare", async () => {
  const input = readExample("recommend-and-prepare-drowning.json");
  const result = await recommendAndPrepare(input, buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.deepEqual(result.managed_request_candidate.managedBy.dynamicFactRefs, ["tf_weather_now_demo_001"]);
  assert.equal(result.prepare_response.status, "ready");
});

test("推荐层应把防欺凌请求映射为 anti_bullying，并把年级信息透传进候选请求", async () => {
  const input = readExample("recommend-and-prepare-bullying.json");
  input.timeContext.durationMinutes = 5;
  const recommendationBundle = await buildRecommendationResult(input, buildDependencies());
  const candidate = buildManagedRequestCandidate(
    input,
    recommendationBundle,
    buildDependencies()
  );

  assert.equal(candidate.sourceRecommendationStatus, "recommended");
  assert.equal(candidate.managedRequest.intent.scenario, "anti_bullying");
  assert.match(candidate.managedRequest.requestContext.userProvidedFacts[0], /^grade_detail:grade_7$/);
  assert.equal(candidate.managedRequest.audience.gradeDetail, "grade_7");
  assert.equal(candidate.managedRequest.audience.gradeConsumptionBand, "junior_secondary");
  assert.equal(candidate.managedRequest.audience.ageBand, "12-13");
});

test("主题不明确时应返回 needs_clarification，而不是乱猜主题", async () => {
  const input = readExample("recommend-and-prepare-ambiguous.json");
  const recommendationBundle = await buildRecommendationResult(input, buildDependencies());
  const candidate = buildManagedRequestCandidate(
    input,
    recommendationBundle,
    buildDependencies()
  );

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "needs_clarification");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, null);
  assert.equal(candidate.candidateStatus, "needs_clarification");
  assert.equal(candidate.managedRequest, null);
});

test("未核验动态事实不得被写成推荐层强结论或透传为动态事实引用", async () => {
  const input = readExample("recommend-and-prepare-drowning.json");
  input.verifiedDynamicFactDigest = [
    {
      factType: "warning_status",
      factId: "tf_unverified_warning_demo_001",
      freshnessStatus: "pending_review",
      allowedExpressionScope: "warning_only",
      summaryText: "未核验预警线索"
    }
  ];

  const recommendationBundle = await buildRecommendationResult(input, buildDependencies());
  const candidate = buildManagedRequestCandidate(
    input,
    recommendationBundle,
    buildDependencies()
  );

  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.ok(!recommendationBundle.recommendation_result.recommendedTheme.reasonCodes.includes("verified_warning_status"));
  assert.deepEqual(candidate.managedBy.dynamicFactRefs, []);
  assert.deepEqual(candidate.managedRequest.timeContext.warningTags, []);
});

test("R1 明确涉水 + weather_now 仍应保守推荐到 anti_drowning", async () => {
  const sample = findTask040Sample("R1_clear_drowning_weather_ready");
  const recommendationBundle = await buildRecommendationResult(sample.request, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "recommended");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.ok(recommendationBundle.recommendation_result.primaryRecommendation);
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P1");
  assert.ok(
    recommendationBundle.recommendation_result.recommendedTheme.reasonCodes.includes("weather_now_heavy_rain_dominant_signal")
  );
});

test("R6 只有 temporary_notice + 泛化提醒时应保持 needs_clarification", async () => {
  const sample = findTask040Sample("R6_temporary_notice_generic_should_not_guess");
  const recommendationBundle = await buildRecommendationResult(sample.request, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "needs_clarification");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, null);
});

test("R7 只有 ad_hoc_incident + 泛化提醒时应保持 manual_review", async () => {
  const sample = findTask040Sample("R7_ad_hoc_incident_generic_manual_review");
  const recommendationBundle = await buildRecommendationResult(sample.request, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "manual_review");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, null);
});

test("R8 只有 weather_now + 泛化校园安全提醒时，应优先落到 extreme_weather_general_safety 而不是 anti_drowning", async () => {
  const sample = findTask040Sample("R8_weather_only_generic_theme_risk");
  const recommendationBundle = await buildRecommendationResult(sample.request, buildDependencies());
  const candidate = buildManagedRequestCandidate(
    sample.request,
    recommendationBundle,
    buildDependencies()
  );

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "recommended");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.equal(recommendationBundle.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(candidate.candidateStatus, "ready_candidate");
  assert.equal(candidate.managedRequest.intent.scenario, "extreme_weather_general_safety");
});

test("P0 holiday_window 应稳定主导 holiday_30m，并把主推荐结构带进 managed request", async () => {
  const input = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "rec_task183_holiday_window_001",
    inputSource: "teacher_console",
    naturalRequest: "给临平小学家长准备一份清明假前 30 分钟安全专题提纲，要系统一点。",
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
        factId: "tf_holiday_window_test_001",
        freshnessStatus: "verified_current",
        summaryText: "当前已进入清明假前窗口。"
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

  const recommendationBundle = await buildRecommendationResult(input, buildDependencies());
  const candidate = buildManagedRequestCandidate(input, recommendationBundle, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "recommended");
  assert.equal(recommendationBundle.recommendation_result.packRecommendation.packKind, "holiday_30m");
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P0");
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.signalType, "holiday_window");
  assert.equal(candidate.managedRequest.timeContext.timeMode, "seasonal_campaign");
  assert.equal(candidate.managedRequest.requestContext.primaryRecommendation.signalType, "holiday_window");
});

test("同一区域 weather_now 的高温与雷雨应按中强分层输出不同主推荐，且高温不再被属地城市秩序底板吸到 anti_bullying", async () => {
  const heatInput = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "rec_task183_heat_001",
    inputSource: "teacher_console",
    naturalRequest: "今天临平气温很高，给小学家长发一条简短安全提醒。",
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
      requestTime: "2026-06-20T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-06-20T00:00:00+08:00",
        endAt: "2026-06-20T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "tf_weather_heat_test_001",
        freshnessStatus: "verified_current",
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
  const thunderInput = {
    ...heatInput,
    requestId: "rec_task183_storm_001",
    naturalRequest: "明天临平放学前雷雨明显，给小学家长发一条简短安全提醒。",
    timeContext: {
      ...heatInput.timeContext,
      requestTime: "2026-06-21T16:00:00+08:00",
      currentTimeTag: "放学前"
    },
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "tf_weather_storm_test_001",
        freshnessStatus: "verified_current",
        summaryText: "明天有雷雨和短时强降雨。"
      }
    ]
  };

  const heatResult = await buildRecommendationResult(heatInput, buildDependencies());
  const thunderResult = await buildRecommendationResult(thunderInput, buildDependencies());

  assert.equal(heatResult.recommendation_result.decisionStatus, "recommended");
  assert.equal(thunderResult.recommendation_result.decisionStatus, "recommended");
  assert.equal(heatResult.recommendation_result.primaryRecommendation.decisionLayer, "P3");
  assert.equal(heatResult.recommendation_result.primaryRecommendation.signalType, "general_scene_weather_context");
  assert.equal(thunderResult.recommendation_result.primaryRecommendation.decisionLayer, "P1");
  assert.notEqual(heatResult.recommendation_result.recommendedTheme.scenario, "anti_bullying");
  assert.notEqual(
    heatResult.recommendation_result.primaryRecommendation.packKind,
    thunderResult.recommendation_result.primaryRecommendation.packKind
  );
  assert.notEqual(
    heatResult.recommendation_result.primaryRecommendation.urgency,
    thunderResult.recommendation_result.primaryRecommendation.urgency
  );
});

test("无 P0/P1 时，城市秩序属地底板应退为候选增强，其余高风险底板仍可按既有路径给出主推荐", async () => {
  const baseInput = {
    schemaVersion: "school_safety_recommendation_input_v0",
    inputSource: "teacher_console",
    timeContext: {
      requestTime: "2026-06-12T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-06-12T00:00:00+08:00",
        endAt: "2026-06-12T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    },
    verifiedDynamicFactDigest: []
  };
  const cases = [
    {
      requestId: "rec_task186_p2_urban_001",
      naturalRequest: "给小学家长做一条放学前常规安全提醒，简短一些。",
      regionContext: {
        countryCode: "CN",
        provinceCode: "330000",
        cityCode: "330100",
        districtCode: null,
        regionPrecision: "city"
      },
      schoolContext: {
        role: "teacher",
        schoolStage: "primary",
        gradeDetail: "grade_4",
        targetAudience: "parent",
        campusLocale: "urban",
        trafficExposure: "high",
        waterExposure: "low"
      },
      expectedTheme: "traffic_safety",
      expectedBaselineId: "generic_urban_order_baseline",
      expectedDecisionLayer: "P3"
    },
    {
      requestId: "rec_task186_p2_water_001",
      naturalRequest: "给小学家长做一条放学前常规安全提醒，简短一些。",
      regionContext: {
        countryCode: "CN",
        provinceCode: "330000",
        cityCode: "330100",
        districtCode: null,
        regionPrecision: "city"
      },
      schoolContext: {
        role: "teacher",
        schoolStage: "primary",
        gradeDetail: "grade_4",
        targetAudience: "parent",
        campusLocale: "suburban",
        waterExposure: "high",
        trafficExposure: "low"
      },
      expectedTheme: "anti_drowning",
      expectedBaselineId: "generic_waterside_exposure_baseline",
      expectedDecisionLayer: "P2"
    },
    {
      requestId: "rec_task186_p2_tourism_001",
      naturalRequest: "给小学家长做一条周末前常规安全提醒，简短一些。",
      regionContext: {
        countryCode: "CN",
        provinceCode: "330000",
        cityCode: "330100",
        districtCode: null,
        regionPrecision: "city"
      },
      timeContext: {
        requestTime: "2026-06-13T16:00:00+08:00",
        timezone: "Asia/Shanghai",
        currentTimeTag: "school_day",
        eventWindow: {
          startAt: "2026-06-13T00:00:00+08:00",
          endAt: "2026-06-13T23:59:59+08:00"
        }
      },
      schoolContext: {
        role: "teacher",
        schoolStage: "primary",
        gradeDetail: "grade_4",
        targetAudience: "parent",
        campusLocale: "coastal",
        waterExposure: "low",
        tourismOrCrowdExposure: "high"
      },
      expectedTheme: "anti_drowning",
      expectedBaselineId: "generic_tourism_weekend_baseline",
      expectedDecisionLayer: "P2"
    },
    {
      requestId: "rec_task186_p2_rural_001",
      naturalRequest: "给小学家长做一条放学前常规安全提醒，简短一些。",
      regionContext: {
        countryCode: "CN",
        provinceCode: "330000",
        cityCode: "330100",
        districtCode: null,
        regionPrecision: "city"
      },
      schoolContext: {
        role: "teacher",
        schoolStage: "primary",
        gradeDetail: "grade_4",
        targetAudience: "parent",
        campusLocale: "mixed",
        urbanicity: "rural",
        waterExposure: "low",
        trafficExposure: "low",
        tourismOrCrowdExposure: "low"
      },
      expectedTheme: "anti_drowning",
      expectedBaselineId: "generic_rural_guardianship_baseline",
      expectedDecisionLayer: "P2"
    }
  ];

  for (const item of cases) {
    const recommendationBundle = await buildRecommendationResult({
      ...baseInput,
      ...item,
      timeContext: item.timeContext || baseInput.timeContext
    }, buildDependencies());

    assert.equal(recommendationBundle.recommendation_result.decisionStatus, "recommended");
    assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, item.expectedTheme);
    assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, item.expectedDecisionLayer);

    if (item.expectedDecisionLayer === "P2") {
      assert.equal(
        recommendationBundle.recommendation_result.primaryRecommendation.sourceMeta.baselineId,
        item.expectedBaselineId
      );
    } else {
      const localityBaseline = recommendationBundle.inferred.recommendationSignals.localityRiskBaseline;
      assert.ok(localityBaseline.matchedBaselineIds.includes(item.expectedBaselineId));
      assert.equal(localityBaseline.primaryBaseline, null);
    }
  }
});

test("有 P0 时，P2 属地底板只能补充 audit，不得覆盖主推荐", async () => {
  const input = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "rec_task186_p0_guard_001",
    inputSource: "teacher_console",
    naturalRequest: "给临平小学家长准备一份清明假前 30 分钟安全专题提纲，要系统一点。",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_4",
      targetAudience: "parent",
      campusLocale: "urban",
      trafficExposure: "high"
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
        factId: "tf_task186_holiday_001",
        freshnessStatus: "verified_current",
        summaryText: "当前已进入清明假前窗口。"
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

  const recommendationBundle = await buildRecommendationResult(input, buildDependencies());
  const candidate = buildManagedRequestCandidate(input, recommendationBundle, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P0");
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.signalType, "holiday_window");
  assert.equal(candidate.managedRequest.requestContext.localityBaseline.appliedAs, "watchlist_only");
  assert.ok(candidate.managedRequest.requestContext.localityBaseline.baselineIds.includes("hz_linping_urban_order_baseline"));
  assert.ok(candidate.managedRequest.requestContext.localityBaseline.factors.includes("trafficExposure:high"));
});

test("有 P1 时，P2 属地底板只能补充 watchlist 与审计面，不得改主推荐", async () => {
  const input = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "rec_task186_p1_guard_001",
    inputSource: "teacher_console",
    naturalRequest: "今天临平放学前有雷雨和短时强降雨，给小学家长发一条简短安全提醒。",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_4",
      targetAudience: "parent",
      campusLocale: "urban",
      trafficExposure: "high"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330113",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-06-20T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-06-20T00:00:00+08:00",
        endAt: "2026-06-20T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "tf_task186_weather_001",
        freshnessStatus: "verified_current",
        summaryText: "今天放学前有雷雨和短时强降雨。"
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

  const recommendationBundle = await buildRecommendationResult(input, buildDependencies());
  const candidate = buildManagedRequestCandidate(input, recommendationBundle, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P1");
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.signalType, "weather_now");
  assert.equal(candidate.managedRequest.requestContext.localityBaseline.appliedAs, "watchlist_only");
  assert.ok(candidate.managedRequest.requestContext.localityBaseline.baselineIds.includes("hz_linping_urban_order_baseline"));
});

test("managed request 与审计面应透传 P2 命中的 baseline、portrait 与因子", async () => {
  const input = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "rec_task186_audit_001",
    inputSource: "teacher_console",
    naturalRequest: "给小学家长做一条放学前常规安全提醒，简短一些。",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_4",
      targetAudience: "parent",
      campusLocale: "suburban",
      waterExposure: "high",
      trafficExposure: "low"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: null,
      regionPrecision: "city"
    },
    timeContext: {
      requestTime: "2026-06-12T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-06-12T00:00:00+08:00",
        endAt: "2026-06-12T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [],
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };

  const recommendationBundle = await buildRecommendationResult(input, buildDependencies());
  const candidate = buildManagedRequestCandidate(input, recommendationBundle, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P2");
  assert.deepEqual(
    candidate.managedRequest.requestContext.localityBaseline.baselineIds,
    ["generic_waterside_exposure_baseline"]
  );
  assert.deepEqual(
    candidate.managedRequest.requestContext.localityBaseline.portraitIds,
    ["waterside_exposure_school"]
  );
  assert.equal(candidate.managedRequest.requestContext.localityBaseline.appliedAs, "primary");
  assert.ok(candidate.managedRequest.requestContext.localityBaseline.factors.includes("waterExposure:high"));
  assert.equal(
    candidate.managedBy.localityBaselineSource.primaryBaselineId,
    "generic_waterside_exposure_baseline"
  );
});

test("小学低中高三档应归一化到 primary_lower / primary_middle / primary_upper，并透传 audience_depth", async () => {
  const lowerInput = readExample("recommend-and-prepare-drowning.json");
  const middleInput = JSON.parse(JSON.stringify(lowerInput));
  const upperInput = JSON.parse(JSON.stringify(lowerInput));

  lowerInput.requestId = "rec_grade_band_lower_001";
  lowerInput.schoolContext.gradeDetail = "grade_2";
  lowerInput.naturalRequest = "给余杭小学二年级家长发一条防溺水提醒，今天强降雨后不要去河道和积水点玩水，简短一点。";

  middleInput.requestId = "rec_grade_band_middle_001";
  middleInput.schoolContext.gradeDetail = "grade_3";
  middleInput.naturalRequest = "给余杭小学三年级家长发一条防溺水提醒，今天强降雨后不要去河道和积水点玩水，简短一点。";

  upperInput.requestId = "rec_grade_band_upper_001";
  upperInput.schoolContext.gradeDetail = "grade_5";
  upperInput.naturalRequest = "给余杭小学五年级家长发一条防溺水提醒，今天强降雨后不要去河道和积水点玩水，简短一点。";

  const lowerResult = await recommendAndPrepare(lowerInput, buildDependencies());
  const middleResult = await recommendAndPrepare(middleInput, buildDependencies());
  const upperResult = await recommendAndPrepare(upperInput, buildDependencies());

  assert.equal(lowerResult.managed_request_candidate.managedRequest.audience.gradeConsumptionBand, "primary_lower");
  assert.equal(middleResult.managed_request_candidate.managedRequest.audience.gradeConsumptionBand, "primary_middle");
  assert.equal(upperResult.managed_request_candidate.managedRequest.audience.gradeConsumptionBand, "primary_upper");
  assert.equal(middleResult.managed_request_candidate.managedRequest.audience.audienceDepth, "primary_middle_entry");
  assert.deepEqual(
    lowerResult.prepare_response.llmHandoff.expression_preferences.audienceAdjustTag,
    ["parent", "primary", "audience_depth:primary_lower_stable", "grade_band:primary_lower"]
  );
  assert.deepEqual(
    middleResult.prepare_response.llmHandoff.expression_preferences.audienceAdjustTag,
    ["parent", "primary", "audience_depth:primary_middle_entry", "grade_band:primary_middle"]
  );
  assert.deepEqual(
    upperResult.prepare_response.llmHandoff.expression_preferences.audienceAdjustTag,
    ["parent", "primary", "audience_depth:primary_upper_entry", "grade_band:primary_upper"]
  );
});

test("dismissal_1m 从推荐入口进入后不应退化成普通安全提醒", async () => {
  const sample = findTask046Sample("P1_dismissal_1m_bullying");
  const result = await recommendAndPrepare(sample.recommendInput, buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.ok(result.managed_request_candidate.managedRequest.requestContext.specialConsiderations.includes("regional_or_school_pack:1530"));
  assert.ok(result.managed_request_candidate.managedRequest.requestContext.specialConsiderations.includes("pack_kind:dismissal_1m"));
  assert.equal(result.managed_request_candidate.packHint.packKind, "dismissal_1m");
  assert.equal(result.prepare_response.llmHandoff.locked_core.renderFrame.frameId, "frame_1530_1m_v1");
  assert.equal(result.prepare_response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.packRuntime.packKind, "dismissal_1m");
});

test("weekly_5m 从推荐入口进入后仍要保留复盘加前瞻信号", async () => {
  const sample = findTask046Sample("P2_weekly_5m_bullying");
  const result = await recommendAndPrepare(sample.recommendInput, buildDependencies());
  const sectionKinds = result.prepare_response.renderPayload.sections.map((section) => section.kind);

  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.ok(result.managed_request_candidate.managedRequest.requestContext.specialConsiderations.includes("regional_or_school_pack:1530"));
  assert.ok(result.managed_request_candidate.managedRequest.requestContext.specialConsiderations.includes("pack_kind:weekly_5m"));
  assert.equal(result.prepare_response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.packRuntime.packKind, "weekly_5m");
  assert.ok(sectionKinds.includes("weekly_recap"));
  assert.ok(sectionKinds.includes("next_window_preview"));
});

test("P2_weekly_5m_bullying 推荐路径应收紧结构长度并保留全部 requiredPoints", async () => {
  const sample = findTask046Sample("P2_weekly_5m_bullying");
  const result = await recommendAndPrepare(sample.recommendInput, buildDependencies());
  const handoff = result.prepare_response.llmHandoff;
  const immutableKinds = handoff.locked_core.immutableSegments.map((segment) => segment.kind);

  assert.equal(handoff.expression_preferences.wordLimit, 220);
  assert.equal(handoff.expression_preferences.targetWordLimit, 190);
  assert.deepEqual(
    immutableKinds,
    ["weekly_recap", "next_window_preview"]
  );
  assert.deepEqual(
    handoff.locked_core.requiredPoints.map((item) => item.pointKey),
    [
      "anti_bullying.not_acceptable",
      "anti_bullying.seek_trusted_help",
      "anti_bullying.no_forwarding_humiliation",
      "shared.school_family_coordination",
      "anti_bullying.staff_intervene_and_protect",
      "pack.1530.5m.weekly_recap",
      "pack.1530.5m.next_window_preview"
    ]
  );
  assert.deepEqual(
    handoff.expression_preferences.requiredPointChecklist.map((item) => item.compressedText),
    [
      "欺凌零容忍",
      "遇事立刻告诉老师或家长",
      "不拍不传不围观",
      "老师家长一起提醒",
      "老师会先制止、先保护、再报告",
      "这周重点是",
      "接下来几天要继续提醒"
    ]
  );
  assert.ok(
    handoff.expression_preferences.draftingChecklist.some((item) => item.includes("必须逐条覆盖 requiredPointChecklist"))
  );
  assert.equal(
    result.prepare_response.renderPayload.sections.find((section) => section.kind === "weekly_recap")?.content,
    "这周重点还是要提醒孩子：欺凌零容忍，老师会先制止、先保护、再报告"
  );
  assert.equal(
    result.prepare_response.renderPayload.sections.find((section) => section.kind === "next_window_preview")?.content,
    "接下来几天和周末都要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观；回家后也请家长再问一句、再提醒一句"
  );
  assert.equal(
    result.prepare_response.renderPayload.sections.find((section) => section.kind === "action_list")?.content,
    "继续盯紧起哄排挤苗头"
  );
});

test("holiday_30m 从推荐入口进入后仍要保留课堂加家校加台账信号", async () => {
  const sample = findTask046Sample("P3_holiday_30m_drowning");
  const result = await recommendAndPrepare(sample.recommendInput, buildDependencies());
  const sectionKinds = result.prepare_response.renderPayload.sections.map((section) => section.kind);
  const requiredPointIds = result.prepare_response.llmHandoff.locked_core.requiredPoints.map((item) => item.pointId);

  assert.equal(result.recommendation_result.packRecommendation.packKind, "holiday_30m");
  assert.ok(result.managed_request_candidate.managedRequest.requestContext.specialConsiderations.includes("regional_or_school_pack:1530"));
  assert.ok(result.managed_request_candidate.managedRequest.requestContext.specialConsiderations.includes("pack_kind:holiday_30m"));
  assert.ok(result.managed_request_candidate.managedRequest.requestContext.seasonalHints.includes("water_risk_season_active"));
  assert.equal(result.prepare_response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.packRuntime.packKind, "holiday_30m");
  assert.ok(requiredPointIds.includes("anti_drowning.seasonal_high_risk_overlay"));
  assert.ok(sectionKinds.includes("topic_explanation"));
  assert.ok(sectionKinds.includes("family_coordination"));
  assert.ok(sectionKinds.includes("record_requirement"));
});
