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

function buildHomeDismissalInput() {
  return {
    ...buildBaseInput(),
    requestId: "task204_home_dismissal_001",
    naturalRequest: "给临平小学四年级家长发一条放学前1分钟居家安全提醒，重点说阳台窗边、高处、刀具药品和独自在家不给陌生人开门，像老师在群里提醒。",
    timeContext: {
      requestTime: "2026-04-17T16:20:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-04-17T00:00:00+08:00",
        endAt: "2026-04-17T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "short"
    }
  };
}

function buildHomeWeeklyInput() {
  return {
    ...buildBaseInput(),
    requestId: "task204_home_weekly_001",
    naturalRequest: "给临平小学四年级家长准备一份周五每周5分钟居家安全提醒，回看这周在家阳台窗边和刀具药品清洁剂边界，再提醒周末独自在家不给陌生人开门、家用电器不会用先找家长。",
    timeContext: {
      requestTime: "2026-04-17T16:20:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-17T00:00:00+08:00",
        endAt: "2026-04-17T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "medium"
    }
  };
}

function buildFireBoundaryInput() {
  return {
    ...buildBaseInput(),
    requestId: "task204_boundary_fire_001",
    naturalRequest: "给临平小学家长发一条放学前1分钟消防安全提醒，重点说烟味、火源、逃生和起火时先离开再告诉大人。",
    timeContext: {
      requestTime: "2026-04-17T16:30:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-04-17T00:00:00+08:00",
        endAt: "2026-04-17T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "short"
    }
  };
}

function buildFoodBoundaryInput() {
  return {
    ...buildBaseInput(),
    requestId: "task204_boundary_food_001",
    naturalRequest: "给临平小学家长发一条放学前1分钟食品安全提醒，重点说天气热别吃变质食物、注意饮食卫生和饭前洗手。",
    timeContext: {
      requestTime: "2026-04-17T16:30:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-04-17T00:00:00+08:00",
        endAt: "2026-04-17T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "short"
    }
  };
}

function buildTrafficBoundaryInput() {
  return {
    ...buildBaseInput(),
    requestId: "task204_boundary_traffic_001",
    naturalRequest: "给临平小学家长发一条放学前1分钟交通安全提醒，重点说过马路、上下学路上和接送秩序。",
    timeContext: {
      requestTime: "2026-04-17T16:30:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-04-17T00:00:00+08:00",
        endAt: "2026-04-17T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "short"
    }
  };
}

test("task_204 / 明确居家风险意图可进入 home_safety / dismissal_1m 主链", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildHomeDismissalInput(), dependencies);
  const actionText = result.prepare_response.renderPayload.sections.find((item) => item.kind === "action_list")?.content || "";

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "home_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.prepare_response.status, "ready");
  assert.equal(result.prepare_response.llmHandoff.request_meta.scenario, "home_safety");
  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.recommendationBoundaryAudit.explicitThemeIntent.declaredThemeCandidate,
    "home_safety"
  );
  assert.match(actionText, /阳台|窗边|高处/);
  assert.match(actionText, /刀具|药品|清洁剂/);
  assert.match(actionText, /陌生人|开门/);
  assert.match(actionText, /电器|家长|大人/);
});

test("task_204 / home_safety 的 dismissal_1m 可过 draft-check 并进入 delivery candidate", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildHomeDismissalInput(), dependencies);
  const draft = {
    title: "学校安全提醒",
    body: "请家长提醒孩子放学到家后不靠阳台窗边玩耍，不攀爬高处，刀具、药品、清洁剂不乱碰不乱尝，独自在家不给陌生人开门，电器不会用先找家长，不乱按不乱拆，放假前讲安全，老师家长一起提醒，校门口接到孩子后也再带一句。",
    sections: []
  };
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task204_home_001"),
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

test("task_204 / 周五家校提醒可进入 home_safety / weekly_5m，并保留自然周提醒结构", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildHomeWeeklyInput(), dependencies);
  const recap = result.prepare_response.renderPayload.sections.find((item) => item.kind === "weekly_recap")?.content || "";
  const preview = result.prepare_response.renderPayload.sections.find((item) => item.kind === "next_window_preview")?.content || "";
  const sectionKinds = result.prepare_response.renderPayload.sections.map((item) => item.kind);
  const draftingChecklist = result.prepare_response.llmHandoff.expression_preferences.draftingChecklist.join("\n");
  const requiredPointIds = result.prepare_response.llmHandoff.locked_core.requiredPoints.map((item) => item.pointId);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "home_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.deepEqual(sectionKinds, ["title", "weekly_recap", "next_window_preview", "action_list"]);
  assert.match(recap, /阳台|窗边|高处/);
  assert.match(recap, /刀具|药品|清洁剂/);
  assert.match(preview, /陌生人|开门/);
  assert.match(preview, /电器|家长/);
  assert.match(preview, /周末|接下来几天|回家后/);
  assert.ok(requiredPointIds.includes("home_safety.high_place_boundary"));
  assert.ok(requiredPointIds.includes("home_safety.dangerous_items_boundary"));
  assert.ok(requiredPointIds.includes("home_safety.stranger_door_boundary"));
  assert.ok(requiredPointIds.includes("home_safety.appliance_boundary"));
  assert.match(draftingChecklist, /weekly_5m \/ home_safety/);
});

test("task_204 / home_safety 的 weekly_5m 可过 draft-check 并进入 delivery candidate", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildHomeWeeklyInput(), dependencies);
  const draft = {
    title: "学校安全提醒",
    body: "这周在家里还是重点提醒孩子别靠阳台窗边玩耍，也别攀爬高处；刀具、药品、清洁剂要放好，孩子不乱碰不乱尝。接下来几天和周末继续提醒：独自在家不给陌生人开门，家用电器不会用先找家长，不乱按不乱拆。回家后也请家长再提醒一次，一起看看家里的高处和危险物品。",
    sections: []
  };
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task204_home_weekly_001"),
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

test("task_204 / 明确火源烟味逃生意图时仍进入 fire_emergency_safety", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFireBoundaryInput(), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
});

test("task_204 / 明确食品变质与饮食卫生意图时仍进入 food_safety", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildFoodBoundaryInput(), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "food_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
});

test("task_204 / 明确路途过马路接送意图时仍进入 traffic_safety", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildTrafficBoundaryInput(), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "traffic_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
});
