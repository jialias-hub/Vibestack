"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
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

function buildNaturalInput({
  requestId,
  naturalRequest,
  gradeDetail = "grade_1",
  schoolStage = "primary",
  districtCode = "330110",
  currentTimeTag = "school_day",
  requestTime = "2026-04-14T16:10:00+08:00",
  lengthPreference = "short"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    naturalRequest,
    schoolContext: {
      role: "teacher",
      schoolStage,
      gradeDetail,
      targetAudience: "parent",
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode,
      regionPrecision: "district"
    },
    verifiedDynamicFactDigest: [],
    timeContext: {
      requestTime,
      timezone: "Asia/Shanghai",
      currentTimeTag,
      eventWindow: {
        startAt: `${requestTime.slice(0, 10)}T00:00:00+08:00`,
        endAt: `${requestTime.slice(0, 10)}T23:59:59+08:00`
      }
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference,
      mustAvoid: [],
      preferredThemes: []
    }
  };
}

function buildStructuredFrontendInput({
  requestId,
  scene,
  grade = "小学一年级",
  prv = "浙江省",
  city = "杭州市",
  appellation = "家长们",
  tagCount,
  contentLenth,
  targetAudience = "parent"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "tracewatch_console",
    datetime: "2026年04月14日",
    prv,
    city,
    grade,
    scene,
    appellation,
    tagCount,
    contentLenth,
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_1",
      targetAudience,
      campusLocale: "urban"
    }
  };
}

function buildDraftCheckPayload(prepareResponse, submittedDraft) {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: "draft_task251_001",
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

function runDraftCheckForResult(result, dependencies, submittedDraft) {
  const handoffRecord = dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId);
  return runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, submittedDraft),
    handoffRecord
  });
}

test("task251 dismissal_1m 的旧式短句应不再触发 missing_required_point", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildNaturalInput({
    requestId: "task251_dismissal_legacy_required",
    naturalRequest: "今天放学前给杭州市余杭区小学一年级家长群发一句防欺凌提醒，语气自然一点。",
    lengthPreference: "short"
  }), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "anti_bullying");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");

  const checkResult = runDraftCheckForResult(result, dependencies, {
    title: "防欺凌安全提醒",
    body: "防欺凌安全提醒：别围观、别起哄、别推搡；遇到情况先离开，立刻告诉老师或家长。",
    sections: []
  });

  assert.ok(
    !checkResult.issues.some((item) => item.issueType === "missing_required_point"),
    "旧式短句别围观/先离开/告诉老师家长现在应能命中必含点"
  );
});

test("task251 dismissal_1m 的低年级边界稿应不再触发 age_behavior_boundary_missing", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildNaturalInput({
    requestId: "task251_dismissal_grade_boundary",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句防欺凌提醒，提醒孩子和家长都好理解一点。",
    lengthPreference: "short"
  }), dependencies);

  const promptLines = result.prepare_response.llmHandoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n");
  const repairHints = result.prepare_response.llmHandoff.pack_authoring_prompt.repairStrategies.fallbackInstructions.join("\n");

  assert.match(promptLines, /不打人、不推人、不骂人、不起外号/);
  assert.match(repairHints, /先离开，立刻告诉老师或家长/);

  const checkResult = runDraftCheckForResult(result, dependencies, {
    title: "防欺凌安全提醒",
    body: "防欺凌安全提醒：不打人、不推人、不骂人、不起外号，也别围观起哄；遇到情况先离开，立刻告诉老师或家长；回家后也请家长再问一句。",
    sections: []
  });

  assert.ok(!checkResult.issues.some((item) => item.issueType === "age_behavior_boundary_missing"));
});

test("task251 weekly_5m 的学校处置句应不再触发 audience_action_mismatch", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildNaturalInput({
    requestId: "task251_weekly_actor_boundary",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一条防欺凌周提醒，顺一下本周和周末要注意的点。",
    lengthPreference: "medium"
  }), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "anti_bullying");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.ok(
    result.prepare_response.renderPayload.sections
      .find((item) => item.kind === "weekly_recap")?.content.includes("老师会先制止、先保护、再报告")
  );

  const checkResult = runDraftCheckForResult(result, dependencies, {
    title: "防欺凌安全提醒",
    body: [
      "防欺凌安全提醒",
      "这周重点还是要提醒孩子：欺凌零容忍，老师会先制止、先保护、再报告。",
      "接下来几天和周末都要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观；回家后也请家长再问一句、再提醒一句。"
    ].join("\n\n"),
    sections: []
  });

  assert.ok(!checkResult.issues.some((item) => item.issueType === "audience_action_mismatch"));
});

test("task251 weekly_5m 的低年级周提醒应不再触发 age_behavior_boundary_missing", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildNaturalInput({
    requestId: "task251_weekly_grade_boundary",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一条防欺凌周提醒，语气自然一点，孩子也能听懂。",
    lengthPreference: "medium"
  }), dependencies);

  const repairHints = result.prepare_response.llmHandoff.pack_authoring_prompt.repairStrategies.fallbackInstructions.join("\n");
  assert.match(repairHints, /老师或学校会先制止、先保护、再报告/);
  assert.match(repairHints, /不打人、不推人、不骂人、不起外号/);

  const checkResult = runDraftCheckForResult(result, dependencies, {
    title: "防欺凌安全提醒",
    body: [
      "防欺凌安全提醒",
      "这周重点还是要提醒孩子：不打人、不推人、不骂人、不起外号，也别围观起哄；发现欺凌苗头，老师会先制止、先保护、再报告。",
      "接下来几天和周末都要继续提醒：遇到情况先离开，立刻告诉老师或家长，不拍不传不围观；回家后也请家长再问一句、再提醒一句。"
    ].join("\n\n"),
    sections: []
  });

  assert.ok(!checkResult.issues.some((item) => item.issueType === "age_behavior_boundary_missing"));
});

test("task251 holiday_30m 主干不应回退", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task251_holiday_guard",
    scene: "学生校内外",
    tagCount: 7,
    contentLenth: 1000
  }), dependencies);

  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.managed_request_candidate.managedBy.packKind, "holiday_30m");
  assert.equal(result.prepare_response.llmHandoff.pack_authoring_prompt.packKind, "holiday_30m");
});

test("task251 消防保护样本不应回退", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildStructuredFrontendInput({
    requestId: "task251_fire_guard",
    scene: "消防安全提醒，重点讲火源、插线板和电器边界",
    tagCount: 3,
    contentLenth: 200
  }), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.prepare_response.status, "ready");
});
