const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { buildDeliveryCandidateCheck } = require("../modules/tr/delivery-candidate-checker");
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

function buildTrafficDismissalInput() {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task195_traffic_dismissal_001",
    inputSource: "school_console",
    naturalRequest: "给临平小学四年级家长发一条放学前1分钟交通安全提醒，重点说校门口过马路和接送秩序，口吻像老师在群里发消息。",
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
      requestTime: "2026-04-10T16:10:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-04-10T00:00:00+08:00",
        endAt: "2026-04-10T23:59:59+08:00"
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
}

function buildTrafficWeeklyInput() {
  return {
    ...buildTrafficDismissalInput(),
    requestId: "task195_traffic_weekly_001",
    naturalRequest: "给临平小学四年级家长准备一份每周5分钟交通安全提醒，回看这周上下学路口和接送秩序，再提醒周末出行。",
    timeContext: {
      requestTime: "2026-04-10T16:10:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-10T00:00:00+08:00",
        endAt: "2026-04-10T23:59:59+08:00"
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
}

function buildWeatherDismissalInput() {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task195_weather_dismissal_001",
    inputSource: "school_console",
    naturalRequest: "今天放学前有雷雨，给杭州小学四年级家长发一条1分钟天气安全提醒，简短一点。",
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
      requestTime: "2026-04-10T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-04-10T00:00:00+08:00",
        endAt: "2026-04-10T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "task195_weather_fact_001",
        freshnessStatus: "verified_current",
        summaryText: "今天傍晚有雷雨和短时强降雨。"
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
}

function buildWeatherWeeklyInput() {
  return {
    ...buildWeatherDismissalInput(),
    requestId: "task195_weather_weekly_001",
    naturalRequest: "给杭州小学四年级家长准备一份每周5分钟天气安全提醒，回看这周高温和雷雨变化，再提醒周末出行怎么调整。",
    timeContext: {
      requestTime: "2026-04-10T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-10T00:00:00+08:00",
        endAt: "2026-04-10T23:59:59+08:00"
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
}

test("traffic_safety 已进入智能推荐主链，并可走到 dismissal_1m prepare", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildTrafficDismissalInput(), dependencies);

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "traffic_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.status, "ready");
  assert.equal(result.prepare_response.llmHandoff.request_meta.scenario, "traffic_safety");
  assert.equal(result.prepare_response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.packRuntime.packKind, "dismissal_1m");
  assert.match(
    result.prepare_response.renderPayload.sections.find((item) => item.kind === "action_list")?.content || "",
    /斑马线|接送/
  );
});

test("traffic_safety 的 dismissal_1m 短提醒可过 draft-check，并进入 delivery candidate", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildTrafficDismissalInput(), dependencies);
  const draft = {
    title: "交通安全提醒",
    body: "请家长提醒孩子放学路上过马路走斑马线、不抢行不横穿，校门口按约定地点接送，别在车边追跑扎堆，回家后也再提醒一句。",
    sections: []
  };
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task195_traffic_001"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });

  assert.equal(checkResult.status, "pass");

  const deliveryCandidate = buildDeliveryCandidateCheck({
    handoff: result.prepare_response.llmHandoff,
    firstDraftExecution: { routeMeta: { ok: true } },
    firstDraft: draft,
    firstDraftCheck: checkResult,
    repairExecution: null,
    repairedDraft: null,
    repairDraftCheck: null,
    finalGuardrailDecision: { allowed: true }
  });

  assert.ok(["delivery_test_candidate", "allowed_with_length_warning"].includes(deliveryCandidate.candidateStatus));
});

test("traffic_safety 已进入 weekly_5m 生成链，并保留周提醒自然结构", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildTrafficWeeklyInput(), dependencies);
  const sectionKinds = result.prepare_response.renderPayload.sections.map((item) => item.kind);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "traffic_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.deepEqual(sectionKinds, ["title", "weekly_recap", "next_window_preview", "action_list"]);
  assert.match(result.prepare_response.renderPayload.sections.find((item) => item.kind === "weekly_recap")?.content || "", /路上|斑马线|追跑/);
  assert.match(result.prepare_response.renderPayload.sections.find((item) => item.kind === "next_window_preview")?.content || "", /盲区|接送|周末/);
});

test("extreme_weather_general_safety 已进入智能推荐主链，并可走到 dismissal_1m prepare", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildWeatherDismissalInput(), dependencies);

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.equal(result.recommendation_result.primaryRecommendation.decisionLayer, "P1");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.llmHandoff.request_meta.scenario, "extreme_weather_general_safety");
  assert.match(
    result.prepare_response.renderPayload.sections.find((item) => item.kind === "action_list")?.content || "",
    /天气|预警|积水/
  );
});

test("extreme_weather_general_safety 的 dismissal_1m 动态天气提醒可过 draft-check", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildWeatherDismissalInput(), dependencies);
  const draft = {
    title: "天气安全提醒",
    body: "请家长提醒孩子放学路上先看天气和预警，遇到雷雨和积水就绕开低洼处、不在树下停留，校门口接送慢一点，天气一变先和家长调整路线。",
    sections: []
  };
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task195_weather_001"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });

  assert.equal(checkResult.status, "pass");
});

test("extreme_weather_general_safety 已进入 weekly_5m 生成链，并保持天气提醒独立于 anti_drowning", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildWeatherWeeklyInput(), dependencies);
  const recap = result.prepare_response.renderPayload.sections.find((item) => item.kind === "weekly_recap")?.content || "";
  const preview = result.prepare_response.renderPayload.sections.find((item) => item.kind === "next_window_preview")?.content || "";

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.match(recap, /天气|预警|高温|雷雨/);
  assert.match(preview, /积水|在家|防雷|周末/);
  assert.doesNotMatch(`${recap}\n${preview}`, /防溺水|私自下水|落水/);
});
