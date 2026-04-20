const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { runDraftCheck } = require("../modules/tr/draft-checker");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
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

function buildHandoffRecord({
  scenario = "home_safety",
  packKind = "dismissal_1m",
  requiredPoints = []
} = {}) {
  const requiredPointItems = requiredPoints.map((pointId) => ({
    pointId,
    pointKey: pointId,
    instruction: `请补足 ${pointId} 的自然表达边界。`
  }));

  const handoff = {
    request_meta: {
      requestId: "task206_request_001",
      sessionId: "task206_session_001",
      traceId: "task206_trace_001",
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
    handoffId: "task206_handoff_001",
    traceId: "task206_trace_001",
    handoff,
    prepareContext: {
      timeFacts: []
    }
  };
}

function buildDraftCheckRequest(handoffRecord, submittedDraft) {
  const handoff = handoffRecord.handoff;

  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: "task206_draft_001",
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

function createSemanticAssistRunner(resultMap, counter) {
  return (request) => {
    counter.count += 1;
    return resultMap[request.requiredPointId] || null;
  };
}

function buildRecommendationInput() {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    inputSource: "school_console",
    requestId: "task206_recommendation_boundary_001",
    naturalRequest: "给临平小学家长发一条放学前1分钟消防安全提醒，重点说火源、插线板和闻到烟味先离开再告诉大人。",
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
      preferredThemes: [],
      lengthPreference: "short"
    },
    timeContext: {
      requestTime: "2026-04-18T16:20:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "放学前",
      eventWindow: {
        startAt: "2026-04-18T00:00:00+08:00",
        endAt: "2026-04-18T23:59:59+08:00"
      }
    }
  };
}

test("task_206 / 正则未命中但语义应命中的 home_safety.high_place_boundary 可记为 semantic_assisted_pass", () => {
  buildDependencies();
  const handoffRecord = buildHandoffRecord({
    requiredPoints: ["home_safety.high_place_boundary"]
  });
  const request = buildDraftCheckRequest(handoffRecord, {
    title: "居家提醒",
    body: "家里临窗和护栏边不要凑过去，也别爬到柜子上。",
    sections: []
  });
  const counter = { count: 0 };
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: createSemanticAssistRunner({
      "home_safety.high_place_boundary": {
        candidatePointId: "home_safety.high_place_boundary",
        semanticDecision: "match",
        confidence: 0.91,
        matchedAtoms: ["high_place_context", "boundary_action"],
        evidenceSpan: "临窗和护栏边不要凑过去，也别爬到柜子上",
        riskFlags: []
      }
    }, counter)
  });

  assert.equal(counter.count, 1);
  assert.equal(result.status, "pass");
  assert.ok(!result.issues.some((item) => item.issueType === "missing_required_point"));
  assert.equal(result.semanticAssist[0].semanticOutcome, "semantic_assisted_pass");
});

test("task_206 / 正则未命中但语义应命中的 home_safety.stranger_door_boundary 可记为 semantic_assisted_pass", () => {
  buildDependencies();
  const handoffRecord = buildHandoffRecord({
    requiredPoints: ["home_safety.stranger_door_boundary"]
  });
  const request = buildDraftCheckRequest(handoffRecord, {
    title: "居家提醒",
    body: "一个人在家遇到不认识的人来访，先别应门，先给爸妈打电话确认。",
    sections: []
  });
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: () => ({
      candidatePointId: "home_safety.stranger_door_boundary",
      semanticDecision: "match",
      confidence: 0.92,
      matchedAtoms: ["stranger_visit_signal", "door_refusal_action"],
      evidenceSpan: "不认识的人来访，先别应门，先给爸妈打电话确认",
      riskFlags: []
    })
  });

  assert.equal(result.status, "pass");
  assert.equal(result.semanticAssist[0].semanticOutcome, "semantic_assisted_pass");
  assert.ok(!result.issues.some((item) => item.issueType === "missing_required_point"));
});

test("task_206 / 低置信或缺原子时只生成 repair hint，不记为 pass", () => {
  buildDependencies();
  const handoffRecord = buildHandoffRecord({
    requiredPoints: ["home_safety.high_place_boundary"]
  });
  const request = buildDraftCheckRequest(handoffRecord, {
    title: "居家提醒",
    body: "家里临窗和护栏边不要凑过去，也别爬到柜子上。",
    sections: []
  });
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: () => ({
      candidatePointId: "home_safety.high_place_boundary",
      semanticDecision: "match",
      confidence: 0.72,
      matchedAtoms: ["high_place_context"],
      evidenceSpan: "临窗和护栏边不要凑过去",
      riskFlags: []
    })
  });

  assert.equal(result.status, "fail");
  const missingIssue = result.issues.find((item) => item.issueType === "missing_required_point");
  assert.ok(missingIssue);
  assert.equal(missingIssue.semanticAssistOutcome, "semantic_uncertain_repair_hint");
  assert.match(missingIssue.repairHint, /home_safety\.high_place_boundary/);
  assert.ok(result.repairInstruction.repairActions[0].instruction.includes("home_safety.high_place_boundary"));
});

test("task_206 / 出现禁区或主题冲突时不得记为语义通过", () => {
  buildDependencies();
  const handoffRecord = buildHandoffRecord({
    requiredPoints: ["home_safety.high_place_boundary"]
  });
  const request = buildDraftCheckRequest(handoffRecord, {
    title: "居家提醒",
    body: "家里临窗和护栏边不要凑过去，也别爬到柜子上。",
    sections: []
  });
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: () => ({
      candidatePointId: "home_safety.high_place_boundary",
      semanticDecision: "match",
      confidence: 0.95,
      matchedAtoms: ["high_place_context", "boundary_action"],
      evidenceSpan: "临窗和护栏边不要凑过去，也别爬到柜子上",
      riskFlags: ["theme_conflict"]
    })
  });

  assert.equal(result.status, "fail");
  assert.equal(result.semanticAssist[0].semanticOutcome, "semantic_no_match");
  assert.ok(result.issues.some((item) => item.issueType === "missing_required_point"));
});

test("task_206 / 未在白名单内的 required point 不调用语义辅助", () => {
  buildDependencies();
  const handoffRecord = buildHandoffRecord({
    requiredPoints: ["home_safety.dangerous_items_boundary"]
  });
  const request = buildDraftCheckRequest(handoffRecord, {
    title: "居家提醒",
    body: "尖锐用品和家里清洁液要放稳一点，别拿来玩。",
    sections: []
  });
  const counter = { count: 0 };
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: createSemanticAssistRunner({}, counter)
  });

  assert.equal(counter.count, 0);
  assert.equal(result.semanticAssist[0].skipReason, "not_whitelisted");
  assert.equal(result.status, "fail");
});

test("task_206 / 已被规则命中的 required point 不调用语义辅助", () => {
  buildDependencies();
  const handoffRecord = buildHandoffRecord({
    requiredPoints: ["home_safety.high_place_boundary"]
  });
  const request = buildDraftCheckRequest(handoffRecord, {
    title: "居家提醒",
    body: "阳台窗边不打闹、不探身、不攀爬。",
    sections: []
  });
  const counter = { count: 0 };
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: createSemanticAssistRunner({}, counter)
  });

  assert.equal(counter.count, 0);
  assert.equal(result.status, "pass");
  assert.equal(result.semanticAssist[0].skipReason, "rule_hit");
});

test("task_206 / quality gate 仍不可被语义辅助绕过", () => {
  buildDependencies();
  const handoffRecord = buildHandoffRecord({
    requiredPoints: ["home_safety.high_place_boundary"]
  });
  const request = buildDraftCheckRequest(handoffRecord, {
    title: "居家提醒",
    body: "现将有关事项通知如下：家里临窗和护栏边不要凑过去，也别爬到柜子上。",
    sections: []
  });
  const result = runDraftCheck({
    request,
    handoffRecord,
    semanticAssistRunner: () => ({
      candidatePointId: "home_safety.high_place_boundary",
      semanticDecision: "match",
      confidence: 0.91,
      matchedAtoms: ["high_place_context", "boundary_action"],
      evidenceSpan: "临窗和护栏边不要凑过去，也别爬到柜子上",
      riskFlags: []
    })
  });

  assert.equal(result.status, "fail");
  assert.ok(result.issues.some((item) => item.issueType === "official_tone_detected"));
  assert.ok(result.semanticAssist.some((item) => item.semanticOutcome === "semantic_assisted_pass"));
});

test("task_206 / P0-P3 推荐主裁决不受 draft-check 语义辅助接线影响", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildRecommendationInput(), {
    ...dependencies,
    semanticAssistRunner: () => {
      throw new Error("推荐主链不应调用 draft-check 语义辅助");
    }
  });

  assert.equal(result.recommendation_result.decisionStatus, "recommended");
  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
});
