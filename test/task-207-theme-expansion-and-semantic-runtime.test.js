const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { buildDeliveryCandidateCheck } = require("../modules/tr/delivery-candidate-checker");
const { prefetchSemanticAssistRuntime } = require("../modules/tr/draft-check-semantic-assist-runtime");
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

function draftFromRenderPayload(renderPayload, fallbackTitle = "学校安全提醒") {
  const sections = Array.isArray(renderPayload?.sections) ? renderPayload.sections : [];
  const title = sections.find((item) => item.kind === "title")?.content || fallbackTitle;
  const bodySections = sections.filter((item) => item.kind !== "title");
  return {
    title,
    body: bodySections.map((item) => item.content).filter(Boolean).join("。"),
    sections: bodySections.map((item) => ({ kind: item.kind, content: item.content }))
  };
}

function createSemanticHandoffRecord({
  scenario,
  packKind,
  requiredPoints
}) {
  const requiredPointItems = requiredPoints.map((pointId) => ({
    pointId,
    pointKey: pointId,
    instruction: `请补足 ${pointId} 的自然表达边界。`
  }));

  const handoff = {
    request_meta: {
      requestId: "task207_request_001",
      sessionId: "task207_session_001",
      traceId: "task207_trace_001",
      scenario,
      administrativeDivision: {
        districtCode: "330113"
      }
    },
    expression_preferences: {
      wordLimit: 220,
      audienceAdjustTag: []
    },
    dynamic_checked_facts: {},
    locked_core: {
      requiredPoints: requiredPointItems,
      fixedFacts: [],
      prohibitedClaims: [],
      immutableSegments: [],
      renderFrame: {
        frameId: `frame_${scenario}_${packKind}`,
        ruleRuntimeMeta: {
          packRuntime: {
            packKind,
            requiredStructure: []
          }
        }
      }
    }
  };

  return {
    handoffId: "task207_handoff_001",
    traceId: "task207_trace_001",
    handoff,
    prepareContext: {
      timeFacts: []
    }
  };
}

function createSemanticDraftCheckRequest(handoffRecord, submittedDraft) {
  const handoff = handoffRecord.handoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: "task207_semantic_draft_001",
      handoffId: handoffRecord.handoffId,
      draftProducer: "business_llm"
    },
    locked_core_snapshot: {
      requiredPointIds: handoff.locked_core.requiredPoints.map((item) => item.pointId),
      fixedFactIds: [],
      prohibitedClaimIds: [],
      immutableSegmentIds: [],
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

function buildHolidayWeeklyInput() {
  return {
    ...buildBaseInput(),
    requestId: "task207_holiday_weekly_001",
    naturalRequest: "给临平小学家长准备一份周五每周5分钟假期出行安全提醒，假前回看孩子外出看护和路线秩序，再提醒周末或假期出门前先看天气路线、景区水边和人多处别逗留冒险。",
    verifiedDynamicFactDigest: [],
    timeContext: {
      requestTime: "2026-04-17T16:10:00+08:00",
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

function buildHoliday30mInput() {
  return {
    ...buildBaseInput(),
    requestId: "task207_holiday_30m_001",
    naturalRequest: "给临平小学家长准备一节假前30分钟假期出行安全专题课，重点讲出行看护、交通秩序、出门前看天气和路线、景区水边及拥挤点边界，像老师发给家长群的课前提醒。",
    verifiedDynamicFactDigest: [
      {
        factType: "holiday_window",
        factId: "task207_holiday_window_002",
        freshnessStatus: "verified_current",
        summaryText: "清明假期临近，学生外出和返程活动增多。"
      },
      {
        factType: "weather_now",
        factId: "task207_weather_holiday_001",
        freshnessStatus: "verified_current",
        summaryText: "周末有阵雨和短时大风，出行前需关注天气变化。"
      }
    ],
    timeContext: {
      requestTime: "2026-04-17T15:50:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "假前",
      eventWindow: {
        startAt: "2026-04-17T00:00:00+08:00",
        endAt: "2026-04-17T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      ...buildBaseInput().operatorPreferences,
      lengthPreference: "long"
    }
  };
}

function buildSportsDismissalInput() {
  return {
    ...buildBaseInput(),
    requestId: "task207_sports_dismissal_001",
    naturalRequest: "给临平小学家长发一条放学前1分钟课间体育和集体活动安全提醒，重点说不推挤不猛冲、器材按老师要求使用，天气不好时活动要调整。",
    timeContext: {
      requestTime: "2026-04-17T16:15:00+08:00",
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

function buildSportsWeeklyInput() {
  return {
    ...buildBaseInput(),
    requestId: "task207_sports_weekly_001",
    naturalRequest: "给临平小学家长准备一份每周5分钟活动体育安全提醒，回看这周课间不推挤、器材按要求使用，再提醒接下来几天体育课和集体活动要听指令，天热雨天地滑时要调整活动。",
    timeContext: {
      requestTime: "2026-04-17T16:15:00+08:00",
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

test("task_207 / holiday_travel_safety 已进入 weekly_5m 主链", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildHolidayWeeklyInput(), dependencies);
  const recap = result.prepare_response.renderPayload.sections.find((item) => item.kind === "weekly_recap")?.content || "";
  const preview = result.prepare_response.renderPayload.sections.find((item) => item.kind === "next_window_preview")?.content || "";

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "holiday_travel_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.equal(result.prepare_response.status, "ready");
  assert.match(recap, /看护|集合点|路线|秩序/);
  assert.match(preview, /天气|景区|水边|冒险|家长/);
});

test("task_207 / holiday_travel_safety 已进入 holiday_30m 主链并可过 draft-check", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildHoliday30mInput(), dependencies);
  const draft = {
    title: "假期出行安全提醒",
    body: "各位家长，假前出行和游玩安排多，老师先把路线、天气和看护边界讲清，大家一起把孩子盯稳。",
    sections: [
      {
        kind: "policy_anchor",
        content: "政策依据：中华人民共和国未成年人保护法和中小学幼儿园安全管理办法都提醒我们，假期出行、景区和临水地点风险高发，家长和孩子都要提高警惕、多留意。"
      },
      {
        kind: "topic_explanation",
        content: "课堂讲解：假期出行孩子不离视线，提前约定集合点和联系人；上下车和进出站按顺序，不推不挤不抢行；景区、水边、拥挤点不逗留不冒险；出门前先看天气、路线和预警提示。"
      },
      {
        kind: "interaction_block",
        content: "互动问答：如果看到同伴想脱队去水边或人群拥挤处，该怎么办？先停下、马上回到集合点，再联系带队老师或家长求助。"
      },
      {
        kind: "family_coordination",
        content: "家校协同：老师会提前提醒，家长出行时要看护好路线、天气变化和景区边界，及时和孩子重复安全约定。"
      },
      {
        kind: "record_requirement",
        content: "记录确认：出发前请家长在群里简单回复已传达，方便我们完成留痕确认。"
      }
    ]
  };
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task207_holiday_30m"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "holiday_travel_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "holiday_30m");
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

test("task_207 / activity_sports_safety 已进入 dismissal_1m 主链并可过 draft-check", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildSportsDismissalInput(), dependencies);
  const draft = {
    title: "活动体育安全提醒",
    body: "请家长提醒孩子放学前后课间和集体活动不推挤、不猛冲、不起哄，器材按老师要求使用，不乱抢不逞强，体育课和集体活动按顺序、听指令，天热、雨天、地滑时减少危险活动，放假前讲安全，老师家长一起提醒，校门口和操场边都慢一点。",
    sections: []
  };
  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, "draft_task207_sports_1m"),
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  });

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "activity_sports_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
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

test("task_207 / activity_sports_safety 已进入 weekly_5m 主链", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildSportsWeeklyInput(), dependencies);
  const recap = result.prepare_response.renderPayload.sections.find((item) => item.kind === "weekly_recap")?.content || "";
  const preview = result.prepare_response.renderPayload.sections.find((item) => item.kind === "next_window_preview")?.content || "";

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "activity_sports_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.match(recap, /不推挤|器材|活动/);
  assert.match(preview, /听指令|天热|雨天|调整活动/);
});

test("task_207 / 新主题接入不误伤既有 traffic/extreme_weather/anti_drowning/fire/food/home 边界", async () => {
  const dependencies = buildDependencies();
  const cases = [
    {
      requestId: "task207_guard_fire",
      naturalRequest: "给临平小学家长发一条放学前1分钟消防安全提醒，重点说火源、烟味和先离开再告诉大人。",
      expectedTheme: "fire_emergency_safety"
    },
    {
      requestId: "task207_guard_food",
      naturalRequest: "给临平小学家长发一条放学前1分钟食品安全提醒，重点说三无零食、洗手和变质食物。",
      expectedTheme: "food_safety"
    },
    {
      requestId: "task207_guard_home",
      naturalRequest: "给临平小学家长发一条放学前1分钟居家安全提醒，重点说阳台窗边、刀具药品和陌生人敲门不开门。",
      expectedTheme: "home_safety"
    },
    {
      requestId: "task207_guard_traffic",
      naturalRequest: "给临平小学家长发一条放学前1分钟交通安全提醒，重点说斑马线、接送点和车辆盲区。",
      expectedTheme: "traffic_safety"
    },
    {
      requestId: "task207_guard_drowning",
      naturalRequest: "给临平小学家长发一条放学前1分钟防溺水提醒，重点说远离河塘水坑和先呼救找大人。",
      expectedTheme: "anti_drowning"
    },
    {
      requestId: "task207_guard_weather",
      naturalRequest: "给临平小学家长发一条放学前1分钟天气安全提醒，重点说高温雷雨天先看预警再调整接送。",
      expectedTheme: "extreme_weather_general_safety"
    }
  ];

  for (const item of cases) {
    const result = await recommendAndPrepare({
      ...buildBaseInput(),
      requestId: item.requestId,
      naturalRequest: item.naturalRequest,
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
    }, dependencies);

    assert.equal(result.recommendation_result.recommendedTheme.scenario, item.expectedTheme);
  }
});

test("task_207 / 真实语义辅助接线成功时，可为 home_safety.high_place_boundary 提供 semantic_assisted_pass", async () => {
  const handoffRecord = createSemanticHandoffRecord({
    scenario: "home_safety",
    packKind: "dismissal_1m",
    requiredPoints: ["home_safety.high_place_boundary"]
  });
  const request = createSemanticDraftCheckRequest(handoffRecord, {
    title: "居家提醒",
    body: "家里护栏边和飘窗旁不要探身，也别爬上高柜子玩。",
    sections: []
  });

  const runtime = await prefetchSemanticAssistRuntime({
    request,
    handoffRecord,
    semanticAssistProfile: buildDependencies().packBundle.packProfile.draftCheckSemanticAssist,
    llmNodeRouter: {
      async runNodeDetailed({ nodeId }) {
        assert.equal(nodeId, "tr.semantic_assist");
        return {
          modelOutput: {
            candidates: [
              {
                candidatePointId: "home_safety.high_place_boundary",
                semanticDecision: "match",
                confidence: 0.91,
                matchedAtoms: ["high_place_context", "boundary_action"],
                evidenceSpan: "护栏边和飘窗旁不要探身，也别爬上高柜子玩",
                riskFlags: []
              }
            ]
          },
          routeMeta: {
            provider: "stub"
          }
        };
      }
    }
  });
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: runtime.runner,
    semanticAssistProfile: buildDependencies().packBundle.packProfile.draftCheckSemanticAssist
  });

  assert.equal(runtime.status, "ready");
  assert.equal(result.status, "pass");
  assert.equal(result.semanticAssist[0].semanticOutcome, "semantic_assisted_pass");
});

test("task_207 / 真实语义辅助低置信时，只生成 repair hint，不直接通过", async () => {
  const dependencies = buildDependencies();
  const handoffRecord = createSemanticHandoffRecord({
    scenario: "holiday_travel_safety",
    packKind: "dismissal_1m",
    requiredPoints: ["holiday_travel_safety.high_risk_place_boundary"]
  });
  const request = createSemanticDraftCheckRequest(handoffRecord, {
    title: "提醒",
    body: "假期外出时别自己往前冲，先跟着大人走。",
    sections: []
  });
  const runtime = await prefetchSemanticAssistRuntime({
    request,
    handoffRecord,
    semanticAssistProfile: dependencies.packBundle.packProfile.draftCheckSemanticAssist,
    llmNodeRouter: {
      async runNodeDetailed() {
        return {
          modelOutput: {
            candidates: [
              {
                candidatePointId: "holiday_travel_safety.high_risk_place_boundary",
                semanticDecision: "match",
                confidence: 0.71,
                matchedAtoms: ["travel_high_risk_place"],
                evidenceSpan: "假期外出时别自己往前冲，先跟着大人走",
                riskFlags: []
              }
            ]
          },
          routeMeta: {
            provider: "stub"
          }
        };
      }
    }
  });
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: runtime.runner,
    semanticAssistProfile: dependencies.packBundle.packProfile.draftCheckSemanticAssist
  });

  assert.equal(result.status, "fail");
  assert.equal(result.semanticAssist[0].semanticOutcome, "semantic_uncertain_repair_hint");
  assert.equal(result.issues[0].semanticAssistOutcome, "semantic_uncertain_repair_hint");
  assert.match(result.issues[0].repairHint || "", /自然短句补清/);
});

test("task_207 / 真实语义辅助遇到主题冲突时不得通过", async () => {
  const dependencies = buildDependencies();
  const handoffRecord = createSemanticHandoffRecord({
    scenario: "activity_sports_safety",
    packKind: "dismissal_1m",
    requiredPoints: ["activity_sports_safety.no_push_and_crowd_boundary"]
  });
  const request = createSemanticDraftCheckRequest(handoffRecord, {
    title: "提醒",
    body: "人多的时候慢一点，别往危险水边凑。",
    sections: []
  });
  const runtime = await prefetchSemanticAssistRuntime({
    request,
    handoffRecord,
    semanticAssistProfile: dependencies.packBundle.packProfile.draftCheckSemanticAssist,
    llmNodeRouter: {
      async runNodeDetailed() {
        return {
          modelOutput: {
            candidates: [
              {
                candidatePointId: "activity_sports_safety.no_push_and_crowd_boundary",
                semanticDecision: "match",
                confidence: 0.93,
                matchedAtoms: ["activity_or_break_context", "no_push_or_crowd_boundary"],
                evidenceSpan: "人多的时候慢一点",
                riskFlags: ["theme_conflict"]
              }
            ]
          },
          routeMeta: {
            provider: "stub"
          }
        };
      }
    }
  });
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: runtime.runner,
    semanticAssistProfile: dependencies.packBundle.packProfile.draftCheckSemanticAssist
  });

  assert.equal(result.status, "fail");
  assert.equal(result.semanticAssist[0].semanticOutcome, "semantic_no_match");
  assert.equal(result.issues[0].issueType, "missing_required_point");
});

test("task_207 / 语义辅助 runner 不可用时安全降级，不阻断 draft-check 主链", async () => {
  const dependencies = buildDependencies();
  const handoffRecord = createSemanticHandoffRecord({
    scenario: "fire_emergency_safety",
    packKind: "dismissal_1m",
    requiredPoints: ["fire_emergency_safety.leave_and_report_first"]
  });
  const request = createSemanticDraftCheckRequest(handoffRecord, {
    title: "消防提醒",
    body: "看到异常先处理好再说。",
    sections: []
  });
  const runtime = await prefetchSemanticAssistRuntime({
    request,
    handoffRecord,
    semanticAssistProfile: dependencies.packBundle.packProfile.draftCheckSemanticAssist,
    llmNodeRouter: null
  });
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: runtime.runner,
    semanticAssistProfile: dependencies.packBundle.packProfile.draftCheckSemanticAssist
  });

  assert.equal(runtime.status, "degraded");
  assert.equal(runtime.reason, "router_unavailable");
  assert.equal(result.status, "fail");
  assert.equal(result.semanticAssist[0].skipReason, "runner_unavailable");
});
