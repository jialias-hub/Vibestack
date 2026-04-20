"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { buildDeliveryCandidateCheck } = require("../modules/tr/delivery-candidate-checker");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { createSessionStore } = require("../modules/tr/session-store");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");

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

function buildDeliveryCandidate({ prepareResponse, draft, checkResult }) {
  return buildDeliveryCandidateCheck({
    handoff: prepareResponse.llmHandoff,
    firstDraftExecution: {
      routeMeta: {
        ok: true
      }
    },
    firstDraft: draft,
    firstDraftCheck: checkResult,
    repairExecution: null,
    repairedDraft: null,
    repairDraftCheck: null,
    finalGuardrailDecision: {
      allowed: true
    }
  });
}

function buildWeatherDigest(summaryText, value = {}) {
  return [
    {
      factType: "weather_now",
      factId: "task230_weather_now_001",
      freshnessStatus: "verified_current",
      summaryText,
      allowedExpressionScope: "weather_now",
      value
    }
  ];
}

function buildWarningDigest(summaryText) {
  return [
    {
      factType: "warning_status",
      factId: "task230_warning_001",
      freshnessStatus: "verified_current",
      summaryText,
      allowedExpressionScope: "warning_status"
    }
  ];
}

function buildDismissalWeatherInput() {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task230_dismissal_weather_001",
    inputSource: "school_console",
    naturalRequest: "今天放学前有雷雨，给家长发一条天气安全提醒，别太硬，直接按合适主题出一条。",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_2",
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
      requestTime: "2026-04-13T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "dismissal_window",
      eventWindow: {
        startAt: "2026-04-13T00:00:00+08:00",
        endAt: "2026-04-13T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: buildWeatherDigest(
      "今天傍晚有雷雨和短时强降雨，放学路上可能有积水。",
      {
        condition: "雷雨",
        shortText: "今天傍晚有雷雨和短时强降雨，放学路上可能有积水"
      }
    ),
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };
}

function buildWeeklyWeatherInput() {
  return {
    ...buildDismissalWeatherInput(),
    requestId: "task230_weekly_weather_001",
    naturalRequest: "这周天气变化有点多，给二年级家长群准备一条每周5分钟天气安全提醒，回看这周，再提醒接下来几天和周末。",
    timeContext: {
      requestTime: "2026-04-17T15:30:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-17T00:00:00+08:00",
        endAt: "2026-04-17T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: buildWeatherDigest(
      "这周有雷雨和短时强降雨，周末仍可能有大风。",
      {
        shortText: "这周有雷雨和短时强降雨，周末仍可能有大风"
      }
    ),
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "medium",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };
}

function buildHolidayWeatherInput() {
  return {
    ...buildDismissalWeatherInput(),
    requestId: "task230_holiday_weather_001",
    naturalRequest: "放假前想发一段长一点的提醒，讲清这几天最该注意的风险，天气和预警变化也一起说到。",
    timeContext: {
      requestTime: "2026-04-13T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "holiday_anchor_window",
      eventWindow: {
        startAt: "2026-04-13T00:00:00+08:00",
        endAt: "2026-04-13T23:59:59+08:00"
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

async function captureRepairPrompt(handoff) {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {};
      }
    }
  });

  await router.runNode({
    nodeId: "tr.repair",
    payload: {
      ...handoff,
      repair_instruction: {
        summary: "补齐天气主题 holiday_30m 的结构与必含点",
        preferredOperations: ["append_required_point"],
        failedChecks: [
          {
            issueType: "missing_required_point",
            summary: "补齐天气主题的居家动作和结构段"
          }
        ]
      }
    }
  });

  return prompts[0] || "";
}

test("task_230 已核验强天气 + 放学前 应保守收敛到天气主题与 dismissal_1m", async () => {
  const result = await recommendAndPrepare(buildDismissalWeatherInput(), buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.recommendation_result.primaryRecommendation.decisionLayer, "P1");
});

test("task_230 dismissal_1m 天气提醒可成稿并进入受控交付桶", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildDismissalWeatherInput(), dependencies);
  const draft = {
    title: "天气安全提醒",
    body: "请家长提醒孩子放学路上先看天气和预警，遇到雷雨和积水就绕开低洼处、不在树下停留，校门口接送慢一点，天气一变先和家长调整路线。",
    sections: []
  };

  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task230_dismissal_001"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });
  const deliveryCandidate = buildDeliveryCandidate({
    prepareResponse: result.prepare_response,
    draft,
    checkResult
  });

  assert.equal(checkResult.status, "pass");
  assert.notEqual(deliveryCandidate.candidateStatus, "content_blocked");
  assert.equal(deliveryCandidate.deliveryBucketCode, "controlled_delivery");
});

test("task_230 weekly_5m 天气提醒可成稿并进入受控交付桶", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildWeeklyWeatherInput(), dependencies);
  const draft = {
    title: "天气安全提醒",
    body: "这周天气变化大，先提醒孩子：出门前先看天气和预警，雷雨暴雨大风时少在室外停留。接下来几天和周末如果天气还不稳，上下学和接送路上慢一点，避开积水、树下和临时搭建物；回家后也请家长再提醒孩子注意用电防雷、补水休息。老师和家长一起提醒，天气一变先调整接送和活动安排。",
    sections: []
  };

  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task230_weekly_001"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });
  const deliveryCandidate = buildDeliveryCandidate({
    prepareResponse: result.prepare_response,
    draft,
    checkResult
  });

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.equal(checkResult.status, "pass");
  assert.notEqual(deliveryCandidate.candidateStatus, "content_blocked");
  assert.equal(deliveryCandidate.deliveryBucketCode, "controlled_delivery");
});

test("task_230 holiday_30m 天气提醒的 renderPayload 与 repair prompt 应保住天气主线", async () => {
  const result = await recommendAndPrepare(buildHolidayWeatherInput(), buildDependencies());
  const renderText = result.prepare_response.renderPayload.sections.map((item) => item.content).join("\n");
  const repairPrompt = await captureRepairPrompt(result.prepare_response.llmHandoff);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "holiday_30m");
  assert.match(renderText, /天气和预警|天气|预警/);
  assert.match(renderText, /用电和防雷|用电防雷|补水休息/);
  assert.doesNotMatch(renderText, /河塘|水坑|景区|走散/);
  assert.match(repairPrompt, /天气安全 holiday_30m 必须围绕天气主线展开/);
  assert.match(repairPrompt, /不要写成防溺水\/景区\/走散拼盘/);
});

test("task_230 holiday_30m 天气提醒可过 draft-check 并进入受控交付桶", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildHolidayWeatherInput(), dependencies);
  const draft = {
    title: "天气安全提醒",
    body: "各位家长，放假前这几天天气变化快，老师先把天气风险和应对边界讲清，也请您和孩子一起记住。",
    sections: [
      {
        kind: "policy_anchor",
        content: "政策依据：中华人民共和国未成年人保护法和中小学幼儿园安全管理办法都提醒我们，雷雨、大风和积水风险增多，出行前后都要多看一眼天气和预警。"
      },
      {
        kind: "topic_explanation",
        content: "课堂讲解：出门前先看天气和预警，雷雨暴雨大风时减少户外逗留，不要在室外久留，上下学路上慢一点，避开积水和低洼处，在家注意用电和防雷，做到天气不稳先避险再出发。"
      },
      {
        kind: "interaction_block",
        content: "互动问答：如果看到同伴在雷雨天还想往积水边跑，该怎么办？先停一停、马上到安全处，再联系家长或老师调整路线。"
      },
      {
        kind: "family_coordination",
        content: "家校责任：老师会继续提醒，家长接送和出行时要一起看天气、看预警，及时调整路线，回家后也再提醒孩子用电防雷、补水休息。"
      },
      {
        kind: "record_requirement",
        content: "记录确认：今晚请家长在群里简单回复已传达，方便我们完成留痕确认。"
      }
    ]
  };

  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task230_holiday_001"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });
  const deliveryCandidate = buildDeliveryCandidate({
    prepareResponse: result.prepare_response,
    draft,
    checkResult
  });

  assert.equal(checkResult.status, "pass");
  assert.notEqual(deliveryCandidate.candidateStatus, "content_blocked");
  assert.equal(deliveryCandidate.deliveryBucketCode, "controlled_delivery");
});

test("task_230 warning fallback 保护样本不应回退", async () => {
  const result = await recommendAndPrepare({
    ...buildDismissalWeatherInput(),
    requestId: "task230_warning_verified_001",
    naturalRequest: "今天有预警，给家长发一条校园安全提醒，适合直接发群里。",
    verifiedDynamicFactDigest: buildWarningDigest("今天已发布雷电黄色预警，放学和外出前请注意。")
  }, buildDependencies());

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.ok(result.recommendation_result.packRecommendation.packKind);
});
