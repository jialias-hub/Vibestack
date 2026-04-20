const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createSessionStore } = require("../modules/tr/session-store");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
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

function buildDraftCheckPayload(prepareResponse, submittedDraft, draftId) {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: draftId || `draft_${handoff.request_meta.requestId}`,
      handoffId: prepareResponse.llmHandoffId,
      draftProducer: "business_llm"
    },
    locked_core_snapshot: {
      requiredPointIds: handoff.locked_core.requiredPoints.map((item) => item.pointId),
      fixedFactIds: handoff.locked_core.fixedFacts.map((item) => item.factId),
      prohibitedClaimIds: handoff.locked_core.prohibitedClaims.map((item) => item.claimId),
      immutableSegmentIds: handoff.locked_core.immutableSegments.map((item) => item.segmentId),
      renderFrameId: handoff.locked_core.renderFrame.frameId
    },
    dynamic_fact_refs: {
      timeFacts: [],
      warningFacts: [],
      localRiskAlerts: [],
      holidayFacts: []
    },
    submitted_draft: submittedDraft,
    check_options: {
      checkRequiredPoints: true,
      checkFixedFacts: true,
      checkProhibitedClaims: true,
      checkImmutableSegments: true,
      checkDynamicFacts: true,
      checkWordLimit: true
    }
  };
}

function buildBaseInput() {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    inputSource: "school_console",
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
    verifiedDynamicFactDigest: [],
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };
}

function buildFireWeeklyInput() {
  return {
    ...buildBaseInput(),
    requestId: "task199_fire_weekly_001",
    naturalRequest: "周五前想给临平小学四年级家长发一条每周消防安全提醒，回看这周别玩火和别乱碰电器，再提醒周末在家也要留意火源。",
    timeContext: {
      requestTime: "2026-04-10T16:15:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-10T00:00:00+08:00",
        endAt: "2026-04-10T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "medium"
    }
  };
}

function buildFireDismissalInput() {
  return {
    ...buildBaseInput(),
    requestId: "task199_fire_dismissal_guard_001",
    naturalRequest: "给临平小学四年级家长发一条放学前1分钟消防安全提醒，强调不玩火、不乱碰插座，闻到烟味先离开再告诉大人。",
    timeContext: {
      requestTime: "2026-04-10T16:10:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-04-10T00:00:00+08:00",
        endAt: "2026-04-10T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "short"
    }
  };
}

function buildFoodDismissalInput() {
  return {
    ...buildBaseInput(),
    requestId: "task199_food_guard_001",
    naturalRequest: "给临平小学四年级家长发一条放学前1分钟食品安全提醒，提醒别买三无零食，吃东西前先洗手，天热别吃久放食物。",
    timeContext: {
      requestTime: "2026-04-10T16:20:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-04-10T00:00:00+08:00",
        endAt: "2026-04-10T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "short"
    }
  };
}

function buildTrafficWeeklyInput() {
  return {
    ...buildBaseInput(),
    requestId: "task199_traffic_guard_001",
    naturalRequest: "给临平小学四年级家长准备一份每周5分钟交通安全提醒，回看这周上下学路口和接送秩序，再提醒周末出行。",
    timeContext: {
      requestTime: "2026-04-10T16:25:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-10T00:00:00+08:00",
        endAt: "2026-04-10T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "medium"
    }
  };
}

function buildWeatherWeeklyInput() {
  return {
    ...buildBaseInput(),
    requestId: "task199_weather_guard_001",
    naturalRequest: "给杭州小学四年级家长准备一份每周5分钟天气安全提醒，回看这周高温和雷雨变化，再提醒周末出行怎么调整。",
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-04-10T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-10T00:00:00+08:00",
        endAt: "2026-04-10T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "task199_weather_fact_001",
        freshnessStatus: "verified_current",
        summaryText: "今天傍晚有雷雨和短时强降雨。"
      }
    ],
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "medium"
    }
  };
}

test("T198_B 镜像样稿现在应在本地主链命中 shared.school_family_coordination 与 basic_escape_boundary", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFireWeeklyInput(), dependencies);
  const draft = {
    title: "消防安全提醒",
    body: "这周我们重点提醒孩子：不玩火，不乱碰插座和电器，教室和家里都别乱碰插座、电器和插线板。接下来几天和周末，请继续和我们一起提醒孩子：闻到烟味或看到火情先离开，再告诉老师或家长；逃生时不折返、不乘电梯。回家后也请家长再提醒一次，家里一起看看插座、电器和火源。",
    sections: []
  };

  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task199_fire_weekly_mirror"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.linkedPointId === "shared.school_family_coordination"));
  assert.ok(!checkResult.issues.some((item) => item.linkedPointId === "fire_emergency_safety.basic_escape_boundary"));
});

test("weekly_5m / fire_emergency_safety 的 handoff 与模板骨架应前推家校联动和最小逃生边界", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFireWeeklyInput(), dependencies);
  const handoff = result.prepare_response.llmHandoff;
  const preview = result.prepare_response.renderPayload.sections.find((item) => item.kind === "next_window_preview")?.content || "";
  const action = result.prepare_response.renderPayload.sections.find((item) => item.kind === "action_list")?.content || "";

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.ok(
    handoff.expression_preferences.draftingChecklist.some((item) => item.includes("weekly_5m / fire_emergency_safety"))
  );
  assert.match(preview, /家长|家里|回家后/);
  assert.match(preview, /不折返|不乘电梯|楼梯/);
  assert.match(action, /不折返|不乘电梯/);
});

test("fire_emergency_safety 已通过的 dismissal_1m 样本不应被本轮修补影响", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFireDismissalInput(), dependencies);
  const draft = {
    title: "消防安全提醒",
    body: "请家长提醒孩子放学到家后不玩火，不乱碰插座和电器，闻到烟味或看到火情先离开，再告诉老师或家长，校门口接到孩子后也再提醒一句。",
    sections: []
  };

  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task199_fire_dismissal_guard"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });

  assert.equal(checkResult.status, "pass");
});

test("food_safety 已通过样本不应被本轮修补影响", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFoodDismissalInput(), dependencies);
  const draft = {
    title: "食品安全提醒",
    body: "请家长提醒孩子放学路上不买三无和来源不明小零食，到家吃东西前先洗手，天热别吃久放变质的食物，不舒服马上告诉老师或家长。",
    sections: []
  };

  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task199_food_guard"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });

  assert.equal(checkResult.status, "pass");
});

test("traffic_safety 与 extreme_weather_general_safety 保护回归不应被本轮修补影响", async () => {
  const dependencies = buildDependencies();
  const traffic = await recommendAndPrepare(buildTrafficWeeklyInput(), dependencies);
  const weather = await recommendAndPrepare(buildWeatherWeeklyInput(), dependencies);

  assert.equal(traffic.recommendation_result.recommendedTheme.scenario, "traffic_safety");
  assert.equal(traffic.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.equal(weather.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.equal(weather.recommendation_result.packRecommendation.packKind, "weekly_5m");
});
