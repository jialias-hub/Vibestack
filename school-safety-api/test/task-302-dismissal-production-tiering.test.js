"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { buildDeliveryCandidateCheck } = require("../modules/tr/delivery-candidate-checker");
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
  requestTime = "2026-04-16T16:10:00+08:00"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    naturalRequest,
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_1",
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
    verifiedDynamicFactDigest: [],
    timeContext: {
      requestTime,
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: `${requestTime.slice(0, 10)}T00:00:00+08:00`,
        endAt: `${requestTime.slice(0, 10)}T23:59:59+08:00`
      }
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "short",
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
      draftId,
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

async function prepareTrafficDismissal(requestId, naturalRequest) {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildNaturalInput({
    requestId,
    naturalRequest
  }), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "traffic_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");

  return {
    dependencies,
    result,
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
  };
}

function runDismissalDraftCheck({ result, handoffRecord, draft, draftId }) {
  return runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, draft, draftId),
    handoffRecord
  });
}

function buildCandidate({ handoff, firstDraft, firstDraftCheck }) {
  return buildDeliveryCandidateCheck({
    handoff,
    firstDraftExecution: {
      routeMeta: {
        failureClass: null
      }
    },
    firstDraft,
    firstDraftCheck,
    repairExecution: null,
    repairedDraft: null,
    repairDraftCheck: null,
    finalGuardrailDecision: {
      allowed: firstDraftCheck.status === "pass"
    }
  });
}

test("task302 dismissal_1m 运行时长度合同应对齐到 120-220", async () => {
  const { result } = await prepareTrafficDismissal(
    "task302_length_contract_alignment",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，语气自然一点。"
  );

  assert.deepEqual(
    result.prepare_response.llmHandoff.expression_preferences.lengthPolicy.targetRange,
    [120, 220]
  );
});

test("task302 当前偏短版本仍可判 controlled_delivery，但不是 production_ready", async () => {
  const { result, handoffRecord } = await prepareTrafficDismissal(
    "task302_controlled_delivery_only",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，语气自然一点。"
  );

  const draft = {
    title: "交通安全提醒",
    body: "各位家长，今天放学前请继续提醒孩子：路口先停一停、看清再过街，校门口不要追跑，家长按约定地点接送，回家后再提醒一句。",
    sections: []
  };

  const checkResult = runDismissalDraftCheck({
    result,
    handoffRecord,
    draft,
    draftId: "draft_task_302_controlled"
  });

  assert.equal(checkResult.status, "pass");
  assert.ok(checkResult.issues.some((item) => item.issueType === "dismissal_content_too_thin"));
  assert.ok(checkResult.issues.some((item) => item.issueType === "title_format_invalid"));

  const candidate = buildCandidate({
    handoff: result.prepare_response.llmHandoff,
    firstDraft: draft,
    firstDraftCheck: checkResult
  });

  assert.equal(candidate.deliveryBucketCode, "controlled_delivery");
  assert.equal(candidate.deliveryTier, "controlled_delivery");
  assert.equal(candidate.productionReady, false);
});

test("task302 生产级 dismissal 样例应判 production_ready", async () => {
  const { result, handoffRecord } = await prepareTrafficDismissal(
    "task302_production_ready",
    "今天放学前给杭州市余杭区小学一年级家长群发一条家长群可直接发布的交通安全提醒。"
  );

  const draft = {
    title: "{交通安全提醒}",
    body: "各位家长，今天放学前校门口车多人多，也正是孩子最容易着急的时候，请大家继续帮孩子把交通边界记牢：路口先停一停、看清再过街，看到转弯车辆先让一让不抢行，家长按约定地点接送并提醒孩子跟紧大人不乱穿。回家后也请再问一句路上有没有守住这些动作，一起把平安到家守住。",
    sections: []
  };

  const checkResult = runDismissalDraftCheck({
    result,
    handoffRecord,
    draft,
    draftId: "draft_task_302_production"
  });

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.issueType === "dismissal_content_too_thin"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "title_format_invalid"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "opening_missing"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "scenario_background_missing"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "action_points_underdeveloped"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "safety_closure_missing"));

  const candidate = buildCandidate({
    handoff: result.prepare_response.llmHandoff,
    firstDraft: draft,
    firstDraftCheck: checkResult
  });

  assert.equal(candidate.deliveryTier, "production_ready");
  assert.equal(candidate.productionReady, true);
  assert.equal(candidate.deliveryBucketCode, "controlled_delivery");
});

test("task302 dismissal_1m 增加字数也不能回到多主题拼盘", async () => {
  const { result, handoffRecord } = await prepareTrafficDismissal(
    "task302_no_multi_theme_regression",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒。"
  );

  const draft = {
    title: "{安全提醒}",
    body: "各位家长，今天放学前请提醒孩子既要注意交通安全，也要防欺凌、防溺水和消防安全：路口看车，课间别起哄，周末远离河塘，在家别碰火源，大家一起把每一项都记牢，回家后再统一检查一遍。",
    sections: []
  };

  const checkResult = runDismissalDraftCheck({
    result,
    handoffRecord,
    draft,
    draftId: "draft_task_302_multi_theme"
  });

  assert.equal(checkResult.status, "fail");
  assert.ok(checkResult.issues.some((item) => item.issueType === "dismissal_topic_overexpanded"));
});

test("task302 dismissal Prompt 资产应明确不是一句话短信", () => {
  const promptAsset = JSON.parse(fs.readFileSync(
    path.join(projectRoot, "packs/school-safety/prompts/dismissal_1m.business-prompt.json"),
    "utf8"
  ));
  const promptText = promptAsset.promptLines.join("\n");

  assert.match(promptText, /1分钟提醒不是一句话短信/);
  assert.match(promptText, /120-220字/);
  assert.match(promptText, /3点分条/);
});
