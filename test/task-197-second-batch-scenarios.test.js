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

function buildFireDismissalInput() {
  return {
    ...buildBaseInput(),
    requestId: "task197_fire_dismissal_001",
    naturalRequest: "给临平小学四年级家长发一条放学前1分钟消防安全提醒，强调不玩火、不乱碰插座，闻到烟味先离开再告诉大人。",
    timeContext: {
      requestTime: "2026-04-10T16:15:00+08:00",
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

function buildFireWeeklyInput() {
  return {
    ...buildBaseInput(),
    requestId: "task197_fire_weekly_001",
    naturalRequest: "给临平小学四年级家长准备一份每周5分钟消防安全提醒，回看这周不玩火和不乱碰电器，再提醒周末在家也要注意火源和烟味异常。",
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

function buildFoodDismissalInput() {
  return {
    ...buildBaseInput(),
    requestId: "task197_food_dismissal_001",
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

function buildFoodWeeklyInput() {
  return {
    ...buildBaseInput(),
    requestId: "task197_food_weekly_001",
    naturalRequest: "给临平小学四年级家长准备一份每周5分钟食品安全提醒，回看这周零食和洗手习惯，再提醒周末天热注意食物变质和孩子不舒服及时求助。",
    timeContext: {
      requestTime: "2026-04-10T16:20:00+08:00",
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

test("fire_emergency_safety 已进入智能推荐主链，并可走到 dismissal_1m prepare", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFireDismissalInput(), dependencies);

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.status, "ready");
  assert.equal(result.prepare_response.llmHandoff.request_meta.scenario, "fire_emergency_safety");
  assert.match(
    result.prepare_response.renderPayload.sections.find((item) => item.kind === "action_list")?.content || "",
    /玩火|插座|烟味|火情/
  );
});

test("fire_emergency_safety 的 dismissal_1m 可过 draft-check 并进入 delivery candidate", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFireDismissalInput(), dependencies);
  const draft = {
    title: "消防安全提醒",
    body: "请家长提醒孩子放学到家后不玩火，不乱碰插座和电器，闻到烟味或看到火情先离开，再告诉老师或家长，校门口接到孩子后也再提醒一句。",
    sections: []
  };
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task197_fire_001"),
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

test("fire_emergency_safety 已进入 weekly_5m 生成链，并保留周提醒自然结构", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFireWeeklyInput(), dependencies);
  const recap = result.prepare_response.renderPayload.sections.find((item) => item.kind === "weekly_recap")?.content || "";
  const preview = result.prepare_response.renderPayload.sections.find((item) => item.kind === "next_window_preview")?.content || "";

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.match(recap, /玩火|插座|电器/);
  assert.match(preview, /烟味|火情|离开|周末/);
});

test("food_safety 已进入智能推荐主链，并可走到 dismissal_1m prepare", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFoodDismissalInput(), dependencies);

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "food_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.status, "ready");
  assert.equal(result.prepare_response.llmHandoff.request_meta.scenario, "food_safety");
  assert.match(
    result.prepare_response.renderPayload.sections.find((item) => item.kind === "action_list")?.content || "",
    /三无|洗手|变质/
  );
});

test("food_safety 的 dismissal_1m 可过 draft-check 并进入 delivery candidate", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFoodDismissalInput(), dependencies);
  const draft = {
    title: "食品安全提醒",
    body: "请家长提醒孩子放学路上不买三无和来源不明小零食，到家吃东西前先洗手，天热别吃久放变质的食物，不舒服马上告诉老师或家长。",
    sections: []
  };
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task197_food_001"),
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

test("food_safety 已进入 weekly_5m 生成链，并保留周提醒自然结构", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFoodWeeklyInput(), dependencies);
  const recap = result.prepare_response.renderPayload.sections.find((item) => item.kind === "weekly_recap")?.content || "";
  const preview = result.prepare_response.renderPayload.sections.find((item) => item.kind === "next_window_preview")?.content || "";

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "food_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.match(recap, /三无|来源不明|洗手/);
  assert.match(preview, /变质|久放|不舒服|周末/);
});
