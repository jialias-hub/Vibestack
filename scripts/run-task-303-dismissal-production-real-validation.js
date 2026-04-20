"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const { compileSchoolPackRequestArtifacts } = require("../modules/dpf/school-pack-request-artifacts");
const { compileSchoolRequestContext } = require("../packs/school-safety/request-compiler");
const { prepareSession, runTrustedRuntimeMainChain } = require("../modules/tr/orchestrator");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry } = require("../modules/tr/pack-registry");
const { createSchoolWeatherFactProvider } = require("../packs/school-safety/providers/school-weather-fact-provider");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { runTask290QwenProviderProbe } = require("./run-task-290-qwen-provider-probe");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const docDir = path.join(projectRoot, "docs", "project-documents");
const memoryPath = path.join(projectRoot, "docs", "roles", "00-项目总记忆", "memory.md");
const busPath = path.join(projectRoot, ".school-safety-agent-bus.json");
const reportBasename = "task-303-dismissal-production-real-validation";

const PRODUCTION_BLOCKING_ISSUES = new Set([
  "title_format_invalid",
  "opening_missing",
  "scenario_background_missing",
  "action_points_underdeveloped",
  "safety_closure_missing",
  "dismissal_content_too_thin",
  "missing_required_point",
  "traffic_action_missing",
  "dismissal_title_format_missing",
  "dismissal_forbidden_pattern_detected",
  "dismissal_topic_overexpanded",
  "action_point_limit_exceeded",
  "audience_mode_mismatch",
  "tone_fit_missing",
  "official_tone_detected",
  "template_label_tone_detected",
  "channel_soft_overlimit",
  "channel_overlimit",
  "prohibited_claim",
  "immutable_segment_changed",
  "dismissal_strict_immutable_changed"
]);

const TASK_303_REQUIRED_ISSUES = [
  "title_format_invalid",
  "opening_missing",
  "scenario_background_missing",
  "action_points_underdeveloped",
  "safety_closure_missing",
  "dismissal_content_too_thin"
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function redactSecret(value) {
  const text = String(value || "");
  if (!text) {
    return "";
  }
  if (text.length <= 8) {
    return "***";
  }
  return `${text.slice(0, 4)}***${text.slice(-4)}`;
}

function unique(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function normalizeDraft(draft) {
  if (!draft || typeof draft !== "object") {
    return null;
  }
  return {
    title: String(draft.title || "").trim(),
    body: String(draft.body || "").trim(),
    sections: Array.isArray(draft.sections)
      ? draft.sections.map((item) => {
        if (typeof item === "string") {
          return item.trim();
        }
        return String(item?.content || "").trim();
      }).filter(Boolean)
      : []
  };
}

function draftToText(draft) {
  const normalized = normalizeDraft(draft);
  if (!normalized) {
    return "";
  }
  return [normalized.title, normalized.body, ...normalized.sections].filter(Boolean).join("\n");
}

function getWordCount(text) {
  return String(text || "").replace(/\s+/g, "").length;
}

function extractIssueTypes(checkResult) {
  return unique((checkResult?.issues || []).map((item) => item?.issueType));
}

function summarizeDraftCheck(checkResult) {
  if (!checkResult) {
    return null;
  }
  return {
    status: checkResult.status || null,
    issueCount: Number(checkResult.issueCount || 0),
    issueTypes: extractIssueTypes(checkResult),
    issues: (checkResult.issues || []).map((item) => ({
      issueId: item.issueId || null,
      issueType: item.issueType || null,
      severity: item.severity || null,
      summary: item.summary || null,
      linkedPointId: item.linkedPointId || null,
      linkedSegmentId: item.linkedSegmentId || null,
      linkedSegmentKind: item.linkedSegmentKind || null,
      targetPath: item.targetPath || null
    }))
  };
}

function summarizeRouteMeta(routeMeta) {
  if (!routeMeta || typeof routeMeta !== "object") {
    return {
      providerInvoked: false,
      mappedFailureClass: "missing_execution",
      providerErrorCategory: null,
      httpStatus: null,
      contentLength: 0,
      frontendTotalElapsedMs: null,
      providerElapsedMs: null,
      stageSummaries: []
    };
  }

  return {
    providerInvoked: routeMeta.providerInvoked ?? null,
    transportInvoked: routeMeta.transportInvoked ?? null,
    mappedFailureClass: routeMeta.mappedFailureClass || routeMeta.failureClass || null,
    providerErrorCategory: routeMeta.providerErrorCategory || routeMeta.responseStructureSummary?.providerErrorCategory || null,
    providerErrorCode: routeMeta.providerErrorCode || routeMeta.responseStructureSummary?.providerErrorCode || null,
    rawProviderStatus: routeMeta.rawProviderStatus || routeMeta.responseStructureSummary?.rawStatus || null,
    rawProviderMsg: routeMeta.rawProviderMsg || routeMeta.responseStructureSummary?.rawMsg || null,
    httpStatus: routeMeta.httpStatus ?? null,
    contentLength: Number(routeMeta.contentLength || 0),
    nonEmptyContent: Boolean(routeMeta.nonEmptyContent),
    frontendTotalElapsedMs: routeMeta.frontendTotalElapsedMs ?? routeMeta.totalElapsedMs ?? null,
    providerElapsedMs: routeMeta.providerElapsedMs ?? routeMeta.elapsedMs ?? null,
    retryUsed: Boolean(routeMeta.retryUsed),
    recoveredByRetry: Boolean(routeMeta.recoveredByRetry),
    requestConfigSummary: routeMeta.requestConfigSummary || null,
    provider: routeMeta.requestConfigSummary?.provider || null,
    apiUrlSummary: routeMeta.requestConfigSummary?.apiUrlSummary || null,
    modelName: routeMeta.requestConfigSummary?.modelName || routeMeta.requestConfigSummary?.model || null,
    modelRoutingRole: routeMeta.requestConfigSummary?.modelRoutingRole || null,
    stageSummaries: Array.isArray(routeMeta.stageSummaries) ? routeMeta.stageSummaries : []
  };
}

function summarizeDeliveryCandidate(candidate) {
  if (!candidate) {
    return null;
  }
  return {
    candidateStatus: candidate.candidateStatus || null,
    deliveryBucket: candidate.deliveryBucket || null,
    deliveryBucketCode: candidate.deliveryBucketCode || null,
    deliveryBucketExplanation: candidate.deliveryBucketExplanation || null,
    deliveryTier: candidate.deliveryTier || null,
    productionReady: Boolean(candidate.productionReady),
    deliveryTierExplanation: candidate.deliveryTierExplanation || null,
    lengthStatus: candidate.lengthStatus || null,
    totalCount: Number(candidate.totalCount || 0),
    watchItems: Array.isArray(candidate.watchItems) ? candidate.watchItems.slice() : [],
    structureEstablished: candidate.structureEstablished ?? null,
    requiredPointsHit: candidate.requiredPointsHit ?? null,
    teacherGroupStyle: candidate.teacherGroupStyle ?? null,
    firstDraftNonEmpty: candidate.firstDraftNonEmpty ?? null
  };
}

function buildDependencies() {
  const packRegistry = getPackRegistry(projectRoot);
  const packBundle = packRegistry.getActivePack();
  const sessionStore = createSessionStore();
  const weatherFactProvider = packBundle.packProfile?.weatherFactProvider
    ? createSchoolWeatherFactProvider(packBundle.packProfile.weatherFactProvider, { env: process.env })
    : null;

  return {
    packRegistry,
    packBundle,
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    sessionStore,
    dynamicFactDetector: createDynamicFactDetector(),
    weatherFactProvider,
    timeFactNetworkVerifier: createTimeFactNetworkVerifier({ weatherFactProvider })
  };
}

function inferGradeDetail(grade) {
  const text = String(grade || "");
  if (text.includes("一年级")) {
    return "grade_1";
  }
  if (text.includes("二年级")) {
    return "grade_2";
  }
  if (text.includes("三年级")) {
    return "grade_3";
  }
  if (text.includes("四年级")) {
    return "grade_4";
  }
  if (text.includes("五年级")) {
    return "grade_5";
  }
  if (text.includes("六年级")) {
    return "grade_6";
  }
  if (text.includes("七年级")) {
    return "grade_7";
  }
  return text.includes("初中") ? "grade_7" : "grade_2";
}

function buildStructuredInput({ requestId, datetime, prv, city, grade, scene, appellation, tagCount, contentLenth }) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    schoolContext: {
      role: "teacher",
      schoolStage: String(grade || "").includes("初中") ? "middle" : "primary",
      gradeDetail: inferGradeDetail(grade),
      targetAudience: String(appellation || "").includes("家长") ? "parent" : "student",
      campusLocale: "urban"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: contentLenth >= 900 ? "long" : contentLenth >= 450 ? "medium" : "short",
      mustAvoid: [],
      preferredThemes: []
    },
    packInput: {
      school: {
        datetime,
        prv,
        city,
        grade,
        scene,
        appellation,
        tagCount,
        contentLenth
      }
    }
  };
}

function buildSamples() {
  return [
    {
      sampleId: "T291_A",
      description: "dismissal_1m / 杭州 / 二年级 / tagCount=3",
      input: buildStructuredInput({
        requestId: "task303_a_001",
        datetime: "2026年04月16日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "学生校内外家长群提醒",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200
      })
    },
    {
      sampleId: "T291_B",
      description: "dismissal_1m / 杭州 / 二年级 / tagCount=4",
      input: buildStructuredInput({
        requestId: "task303_b_001",
        datetime: "2026年04月16日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "学生校内外家长群提醒",
        appellation: "家长们",
        tagCount: 4,
        contentLenth: 200
      })
    },
    {
      sampleId: "LOW_URBAN_NO_P0P1",
      description: "dismissal_1m / 小学低段 / 城区 / 无 P0P1 / tagCount=3",
      input: buildStructuredInput({
        requestId: "task303_low_urban_001",
        datetime: "2026年04月16日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "城区普通工作日放学前家长群提醒，无显式天气预警和突发风险",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200
      })
    },
    {
      sampleId: "HIGH_URBAN_NO_P0P1",
      description: "dismissal_1m / 小学高段 / 城区 / 无 P0P1 / tagCount=3",
      input: buildStructuredInput({
        requestId: "task303_high_urban_001",
        datetime: "2026年04月16日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学五年级",
        scene: "城区普通工作日放学前家长群提醒，无显式天气预警和突发风险",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200
      })
    }
  ];
}

function buildCompiledPolicySnapshot(compiledArtifacts, compiledContext, packKind) {
  return {
    compiledPackKindPolicy: compiledArtifacts.compiledPackKindPolicy?.[packKind] || null,
    compiledStructureModules: compiledArtifacts.compiledStructureModules?.[packKind] || null,
    compiledDraftCheckPolicyMatrix: compiledArtifacts.compiledDraftCheckPolicyMatrix?.contractsByPackKind?.[packKind] || null
  };
}

function includesAny(text, keywords) {
  const body = String(text || "");
  return (keywords || []).some((keyword) => keyword && body.includes(keyword));
}

function countActionPointSignals(text) {
  const body = String(text || "");
  const patterns = [
    /第一|一是|①|1[.、]/,
    /第二|二是|②|2[.、]/,
    /第三|三是|③|3[.、]/,
    /先[^。；;]{1,28}[。；;]/,
    /再[^。；;]{1,28}[。；;]/,
    /最后[^。；;]{1,32}[。；;]/,
    /不横穿|不抢行|不追跑|不逗留|不离队|不私自/,
    /看清|慢行|跟紧|按约定|约定地点|约定路线/
  ];
  return patterns.reduce((count, pattern) => count + (pattern.test(body) ? 1 : 0), 0);
}

function detectVisibleThemeIds(text) {
  const body = String(text || "");
  const themeKeywords = {
    traffic_safety: ["交通", "马路", "路口", "斑马线", "车辆", "接送", "校门口"],
    anti_bullying: ["欺凌", "同伴", "冲突", "嘲笑", "推搡"],
    anti_drowning: ["防溺水", "河道", "池塘", "水边", "游泳"],
    fire_safety: ["消防", "火源", "插线板", "电器", "火灾"],
    home_safety: ["居家", "在家", "门窗", "陌生人", "燃气"],
    weather_safety: ["天气", "降雨", "大风", "雷雨", "高温", "低温"]
  };
  return Object.entries(themeKeywords)
    .filter(([, keywords]) => keywords.some((keyword) => body.includes(keyword)))
    .map(([themeId]) => themeId);
}

function buildExpressionAssessment({ sample, title, body, finalText, generationPlan, deliveryCandidate, finalIssueTypes }) {
  const totalCount = getWordCount(finalText);
  const titleMatches = /^\{[^{}]{1,15}\}$/.test(String(title || "").trim());
  const hasOpening = includesAny(body, ["家长", "您好", "大家好", "提醒一下", "请您"]);
  const hasScenarioBackground = includesAny(body, ["放学", "离校", "接送", "校门口", "路口", "城区", "今天"]);
  const actionPointSignals = countActionPointSignals(body || finalText);
  const requestedActionPointCount = Number(generationPlan?.requestedActionPointCount || sample.input.packInput.school.tagCount || 0);
  const hasParentCooperation = includesAny(body, ["家长", "接送", "配合", "提醒孩子", "请您", "和孩子"]);
  const hasSafetyClosure = includesAny(String(body || "").slice(-50), ["安全", "平安", "放心", "顺利", "一起守护"]);
  const visibleThemeIds = detectVisibleThemeIds(finalText);
  const hasSinglePrimaryScene = visibleThemeIds.length <= 1 || (
    visibleThemeIds.length === 2 && visibleThemeIds.includes("traffic_safety") && visibleThemeIds.includes("weather_safety")
  );
  const contentLengthInTarget = totalCount >= 120 && totalCount <= 220;
  const actionPointCountOk = actionPointSignals >= Math.min(Math.max(requestedActionPointCount, 3), 4)
    || !finalIssueTypes.includes("action_points_underdeveloped");
  const tagCountAsActionPoints = generationPlan?.tagCountSemanticMeaning === "action_point_count"
    && Number(generationPlan?.requestedThemeCount || 0) === 1
    && Number(generationPlan?.requestedActionPointCount || 0) >= 3;

  return {
    titleMatchesDynamicPolicy: titleMatches,
    hasOpening,
    hasScenarioBackground,
    actionPointSignals,
    requestedActionPointCount,
    actionPointCountOk,
    hasParentCooperation,
    hasSafetyClosure,
    contentLength: totalCount,
    contentLengthInTarget,
    visibleThemeIds,
    hasSinglePrimaryScene,
    tagCountAsActionPoints,
    productionReadyByDeliveryCandidate: Boolean(deliveryCandidate?.productionReady)
  };
}

function extractRepairRouteEvents(audit) {
  const events = Array.isArray(audit?.events) ? audit.events : [];
  return events
    .filter((event) => event?.stage === "tr.repair" || event?.stageId === "tr.repair")
    .map((event) => ({
      stage: event.stage || event.stageId || null,
      elapsedMs: event.elapsedMs ?? null,
      mappedFailureClass: event.mappedFailureClass || event.failureClass || null,
      providerErrorCategory: event.providerErrorCategory || null,
      contentLength: event.contentLength ?? null
    }));
}

async function runSample(sample, dependencies, compiledArtifacts) {
  const compiledContext = compileSchoolRequestContext(sample.input);
  const recommendationBundle = await buildRecommendationResult(sample.input, dependencies);
  const recommendation = recommendationBundle.recommendation_result || {};
  const managedRequestCandidate = buildManagedRequestCandidate(sample.input, recommendationBundle, dependencies);

  let prepareResponse = null;
  let handoffRecord = null;
  if (managedRequestCandidate.candidateStatus === "ready_candidate" && managedRequestCandidate.managedRequest) {
    const prepareResult = await prepareSession(managedRequestCandidate.managedRequest, dependencies);
    prepareResponse = prepareResult.response;
    if (prepareResponse?.llmHandoffId) {
      handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
    }
  }

  let chainResult = null;
  if (handoffRecord) {
    chainResult = await runTrustedRuntimeMainChain({
      handoffRecord,
      dependencies: {
        ...dependencies,
        deliveryMode: process.env.TR_DELIVERY_MODE || "full_validation"
      },
      requestMeta: {
        requestId: handoffRecord.requestId,
        sessionId: handoffRecord.sessionId,
        traceId: handoffRecord.traceId,
        deliveryMode: process.env.TR_DELIVERY_MODE || "full_validation"
      }
    });
  }

  const firstDraft = chainResult?.firstDraft?.draft || null;
  const repairDraft = chainResult?.repair?.draft || null;
  const finalDraft = repairDraft || firstDraft || null;
  const normalizedFinalDraft = normalizeDraft(finalDraft) || { title: "", body: "", sections: [] };
  const firstDraftText = draftToText(firstDraft);
  const repairDraftText = draftToText(repairDraft);
  const finalDraftText = draftToText(finalDraft);
  const firstDraftExecution = summarizeRouteMeta(chainResult?.firstDraft?.execution?.routeMeta || null);
  const repairExecution = summarizeRouteMeta(chainResult?.repair?.execution?.routeMeta || null);
  const firstDraftCheck = summarizeDraftCheck(chainResult?.firstDraft?.draftCheck || null);
  const repairDraftCheck = summarizeDraftCheck(chainResult?.repair?.draftCheck || null);
  const deliveryDiagnostics = chainResult?.deliveryDiagnostics || null;
  const deliveryCandidate = summarizeDeliveryCandidate(chainResult?.deliveryCandidate || null);
  const runtimeContractSnapshot = deliveryDiagnostics?.runtimeContractSnapshot || null;
  const packKind = managedRequestCandidate?.managedBy?.packKind || recommendation.packRecommendation?.packKind || compiledContext.packKind || null;
  const compiledPolicySnapshot = buildCompiledPolicySnapshot(compiledArtifacts, compiledContext, packKind);
  const generationPlan = handoffRecord?.handoff?.context_brief?.generationPlan
    || managedRequestCandidate?.managedRequest?.requestContext?.generationPlan
    || compiledContext.generationPlan
    || {};
  const finalIssueTypes = deliveryDiagnostics?.finalIssueTypes || extractIssueTypes(repairDraftCheck || firstDraftCheck);
  const productionReadinessIssues = unique(finalIssueTypes.filter((issueType) => PRODUCTION_BLOCKING_ISSUES.has(issueType)));
  const task303ProductionIssues = unique(finalIssueTypes.filter((issueType) => TASK_303_REQUIRED_ISSUES.includes(issueType)));
  const qualityWarnings = unique([
    ...(deliveryCandidate?.watchItems || []),
    ...finalIssueTypes.filter((issueType) => !PRODUCTION_BLOCKING_ISSUES.has(issueType))
  ]);
  const expressionAssessment = buildExpressionAssessment({
    sample,
    title: normalizedFinalDraft.title,
    body: [normalizedFinalDraft.body, ...normalizedFinalDraft.sections].filter(Boolean).join("\n"),
    finalText: finalDraftText,
    generationPlan,
    deliveryCandidate,
    finalIssueTypes
  });

  return {
    sampleId: sample.sampleId,
    description: sample.description,
    frontendStructuredInput: sample.input.packInput.school,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    packKind,
    riskPriority: managedRequestCandidate?.managedBy?.riskPriority || compiledContext.riskPriority || null,
    defaultPrimarySceneCandidates: Array.isArray(managedRequestCandidate?.managedRequest?.requestContext?.defaultPrimarySceneCandidates)
      ? managedRequestCandidate.managedRequest.requestContext.defaultPrimarySceneCandidates.slice()
      : (compiledContext.defaultPrimarySceneCandidates || []),
    requestedActionPointCount: generationPlan.requestedActionPointCount || null,
    generationPlan,
    themeRecommendationPlan: handoffRecord?.handoff?.context_brief?.themeRecommendationPlan
      || managedRequestCandidate?.managedRequest?.requestContext?.themeRecommendationPlan
      || compiledContext.themeRecommendationPlan
      || null,
    compiledPackKindPolicy: compiledPolicySnapshot.compiledPackKindPolicy,
    compiledStructureModules: compiledPolicySnapshot.compiledStructureModules,
    compiledDraftCheckPolicyMatrix: compiledPolicySnapshot.compiledDraftCheckPolicyMatrix,
    runtimeContractSnapshot,
    draftCheckContract: runtimeContractSnapshot?.draftCheckContract || handoffRecord?.handoff?.expression_preferences?.draftCheckContract || compiledContext.draftCheckContract || null,
    deliveryMode: deliveryDiagnostics?.deliveryMode || null,
    finalStatus: deliveryDiagnostics?.finalStatus || null,
    finalSource: deliveryDiagnostics?.finalSource || null,
    pipelineComplete: Boolean(deliveryDiagnostics?.pipelineComplete),
    repairRoundCount: Number(deliveryDiagnostics?.repairRoundCount || 0),
    maxRepairRounds: Number(deliveryDiagnostics?.maxRepairRounds || 0),
    repairStopReason: deliveryDiagnostics?.repairStopReason || null,
    firstDraftCheckStatus: deliveryDiagnostics?.firstDraftCheckStatus || firstDraftCheck?.status || null,
    firstDraft: {
      contentLength: firstDraftExecution.contentLength,
      route: firstDraftExecution,
      draftCheck: firstDraftCheck,
      title: normalizeDraft(firstDraft)?.title || "",
      body: normalizeDraft(firstDraft)?.body || "",
      text: firstDraftText
    },
    repair: {
      contentLength: repairExecution.contentLength,
      route: repairExecution,
      draftCheck: repairDraftCheck,
      title: normalizeDraft(repairDraft)?.title || "",
      body: normalizeDraft(repairDraft)?.body || "",
      text: repairDraftText
    },
    finalDraft: {
      title: normalizedFinalDraft.title,
      body: normalizedFinalDraft.body,
      sections: normalizedFinalDraft.sections,
      text: finalDraftText
    },
    finalContentLength: getWordCount(finalDraftText),
    issueEvolution: deliveryDiagnostics?.issueEvolution || [],
    finalIssueTypes,
    qualityWarnings,
    productionReadinessIssues,
    task303ProductionIssues,
    deliveryBucket: deliveryCandidate?.deliveryBucket || deliveryDiagnostics?.finalDeliveryBucket || "暂不可交付",
    deliveryTier: deliveryCandidate?.deliveryTier || null,
    productionReady: Boolean(deliveryCandidate?.productionReady),
    finalDeliveryBucket: deliveryCandidate?.deliveryBucket || deliveryDiagnostics?.finalDeliveryBucket || "暂不可交付",
    deliveryCandidate,
    localPatchApplied: Boolean(deliveryDiagnostics?.localPatchSummary?.applied),
    localPatchTypes: Array.isArray(deliveryDiagnostics?.localPatchSummary?.appliedIssueTypes)
      ? deliveryDiagnostics.localPatchSummary.appliedIssueTypes.slice()
      : [],
    stageSummaries: {
      firstDraft: firstDraftExecution.stageSummaries,
      repair: repairExecution.stageSummaries,
      repairRounds: extractRepairRouteEvents(chainResult?.audit || {})
    },
    providerInvoked: {
      firstDraft: firstDraftExecution.providerInvoked,
      repair: repairExecution.providerInvoked
    },
    mappedFailureClass: {
      firstDraft: firstDraftExecution.mappedFailureClass,
      repair: repairExecution.mappedFailureClass
    },
    providerErrorCategory: {
      firstDraft: firstDraftExecution.providerErrorCategory,
      repair: repairExecution.providerErrorCategory
    },
    frontendTotalElapsedMs: {
      firstDraft: firstDraftExecution.frontendTotalElapsedMs,
      repair: repairExecution.frontendTotalElapsedMs
    },
    prepareSummary: {
      candidateStatus: managedRequestCandidate.candidateStatus,
      llmHandoffIdPresent: Boolean(prepareResponse?.llmHandoffId)
    },
    expressionAssessment
  };
}

function buildCoreAnswers(samples) {
  const core = samples.filter((item) => ["T291_A", "T291_B"].includes(item.sampleId));
  const productionReadySamples = samples.filter((item) => item.productionReady);
  const coreProductionReady = core.filter((item) => item.productionReady);
  const coreNoMultiTheme = core.filter((item) => item.expressionAssessment?.hasSinglePrimaryScene);
  const coreActionPointSemantic = core.filter((item) => item.expressionAssessment?.tagCountAsActionPoints);
  const coreInTarget = core.filter((item) => item.expressionAssessment?.contentLengthInTarget);
  const coreHasFullStructure = core.filter((item) => {
    const assessment = item.expressionAssessment || {};
    return assessment.titleMatchesDynamicPolicy
      && assessment.hasOpening
      && assessment.hasScenarioBackground
      && assessment.actionPointCountOk
      && assessment.hasParentCooperation
      && assessment.hasSafetyClosure;
  });
  const allProductionIssues = unique(samples.flatMap((item) => item.productionReadinessIssues || []));
  const requiredProductionIssues = unique(samples.flatMap((item) => item.task303ProductionIssues || []));
  const firstDraftIssueTypes = unique(samples.flatMap((item) => item.firstDraft?.draftCheck?.issueTypes || []));
  const firstDraftNonEmptyCount = samples.filter((item) => Number(item.firstDraft?.contentLength || 0) > 0).length;
  const finalEmptyAfterRepairCount = samples.filter((item) => Number(item.firstDraft?.contentLength || 0) > 0 && Number(item.finalContentLength || 0) === 0).length;
  const repairProviderFailureCount = samples.filter((item) => {
    const failure = item.repair?.route?.mappedFailureClass || "";
    return failure === "provider_request_error" || failure === "provider_business_error" || failure === "timeout";
  }).length;

  return {
    productionReadyCount: productionReadySamples.length,
    controlledDeliveryCount: samples.filter((item) => item.deliveryBucket === "受控交付").length,
    unavailableCount: samples.filter((item) => item.deliveryBucket === "暂不可交付").length,
    coreProductionReadyCount: coreProductionReady.length,
    coreNoMultiThemeCount: coreNoMultiTheme.length,
    coreTagCountAsActionPointCount: coreActionPointSemantic.length,
    coreLengthInTargetCount: coreInTarget.length,
    coreFullStructureCount: coreHasFullStructure.length,
    t291AProductionReady: Boolean(samples.find((item) => item.sampleId === "T291_A")?.productionReady),
    t291BProductionReady: Boolean(samples.find((item) => item.sampleId === "T291_B")?.productionReady),
    t291AOrBProductionReady: coreProductionReady.length >= 1,
    t291ANoMultiTheme: Boolean(samples.find((item) => item.sampleId === "T291_A")?.expressionAssessment?.hasSinglePrimaryScene),
    t291BNoMultiTheme: Boolean(samples.find((item) => item.sampleId === "T291_B")?.expressionAssessment?.hasSinglePrimaryScene),
    firstDraftNonEmptyCount,
    finalEmptyAfterRepairCount,
    repairProviderFailureCount,
    firstDraftIssueTypes,
    allProductionIssues,
    requiredProductionIssues,
    remainingBlockingSummary: Object.fromEntries(allProductionIssues.map((issueType) => [
      issueType,
      samples.filter((item) => (item.productionReadinessIssues || []).includes(issueType)).map((item) => item.sampleId)
    ]))
  };
}

function buildProjectConclusion(summary) {
  const answers = summary.coreAnswers;
  if (answers.t291AOrBProductionReady && answers.coreNoMultiThemeCount === 2 && answers.coreTagCountAsActionPointCount === 2) {
    return "dismissal_1m 已有真实样本达到 production_ready，且 T291_A / T291_B 未回退为多主题拼盘。";
  }
  if (answers.firstDraftNonEmptyCount === summary.samples.length && answers.finalEmptyAfterRepairCount === summary.samples.length) {
    return "qwen 首稿已恢复非空，但 full_validation 未形成可交付结果：首稿主要被标题格式、动作点上限和表达密度拦截，repair 未产出有效稿，最终 0/4 production_ready。";
  }
  if (answers.controlledDeliveryCount > 0 && answers.coreNoMultiThemeCount === 2) {
    return "dismissal_1m 仍主要停留在 controlled_delivery，但生产级阻断项已可解释，且单主风险场景保持稳定。";
  }
  return "dismissal_1m 生产级表达密度真实复验未通过，仍需继续处理正文结构或检查合同执行。";
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# dismissal_1m 生产级表达密度真实复验");
  lines.push("");
  lines.push("## 项目级结论");
  lines.push("- 本轮验证的是：dismissal_1m 是否已经从“位形正确的受控稿”升级为“家长群可正式发布的生产级 1 分钟提醒”。");
  lines.push(`- 项目结论：${summary.projectConclusion}`);
  lines.push(`- deliveryMode：\`${summary.environment.deliveryMode || "null"}\`；maxRepairRounds：\`${summary.environment.maxRepairRounds}\``);
  lines.push(`- qwen 探针：httpStatus=\`${summary.probe.httpStatus}\`，responsePattern=\`${summary.probe.responsePattern || "null"}\`，contentLength=\`${summary.probe.contentLength}\``);
  lines.push(`- 首稿非空：${summary.coreAnswers.firstDraftNonEmptyCount}/${summary.samples.length}；repair 后最终为空：${summary.coreAnswers.finalEmptyAfterRepairCount}/${summary.samples.length}`);
  lines.push(`- 首稿主要问题：\`${JSON.stringify(summary.coreAnswers.firstDraftIssueTypes)}\``);
  lines.push(`- production_ready：${summary.coreAnswers.productionReadyCount}/${summary.samples.length}；T291_A/T291_B：${summary.coreAnswers.coreProductionReadyCount}/2`);
  lines.push(`- T291_A/T291_B 未见多主题拼盘：${summary.coreAnswers.coreNoMultiThemeCount}/2`);
  lines.push(`- T291_A/T291_B tagCount 解释为动作点：${summary.coreAnswers.coreTagCountAsActionPointCount}/2`);
  lines.push(`- T291_A/T291_B 长度在 120-220 字：${summary.coreAnswers.coreLengthInTargetCount}/2`);
  lines.push(`- 仍存在的生产级诊断项：\`${JSON.stringify(summary.coreAnswers.allProductionIssues)}\``);
  lines.push("");
  lines.push("## 样本明细");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- recommendedTheme：\`${sample.recommendedTheme || "null"}\``);
    lines.push(`- packKind：\`${sample.packKind || "null"}\``);
    lines.push(`- requestedActionPointCount：\`${sample.requestedActionPointCount || "null"}\``);
    lines.push(`- defaultPrimarySceneCandidates：\`${JSON.stringify(sample.defaultPrimarySceneCandidates || [])}\``);
    lines.push(`- deliveryBucket：\`${sample.deliveryBucket || "null"}\``);
    lines.push(`- deliveryTier：\`${sample.deliveryTier || "null"}\``);
    lines.push(`- productionReady：\`${sample.productionReady}\``);
    lines.push(`- finalSource：\`${sample.finalSource || "null"}\``);
    lines.push(`- firstDraft.contentLength：\`${sample.firstDraft.contentLength}\``);
    lines.push(`- finalContentLength：\`${sample.finalContentLength}\``);
    lines.push(`- firstDraftCheckStatus：\`${sample.firstDraftCheckStatus || "null"}\``);
    lines.push(`- firstDraft.issueTypes：\`${JSON.stringify(sample.firstDraft.draftCheck?.issueTypes || [])}\``);
    lines.push(`- repairRoundCount：\`${sample.repairRoundCount}\``);
    lines.push(`- repair.mappedFailureClass：\`${sample.repair.route?.mappedFailureClass || "null"}\``);
    lines.push(`- localPatchApplied：\`${sample.localPatchApplied}\``);
    lines.push(`- finalIssueTypes：\`${JSON.stringify(sample.finalIssueTypes || [])}\``);
    lines.push(`- productionReadinessIssues：\`${JSON.stringify(sample.productionReadinessIssues || [])}\``);
    lines.push(`- 表达检查：\`${JSON.stringify(sample.expressionAssessment)}\``);
    lines.push("");
    lines.push("```text");
    lines.push(sample.finalDraft.text || sample.firstDraft.text || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

function updateMemory(summary, mdPath, jsonPath, docPath) {
  const block = [
    "",
    "## task_303 / TraceWatch：dismissal_1m 生产级表达密度真实复验 v1",
    "",
    `- 时间：${summary.generatedAt}`,
    "- 任务口径：真实复验 dismissal_1m 是否从 controlled_delivery 推进到 production_ready，本轮不验证 weekly_5m / holiday_30m。",
    `- 结论：${summary.projectConclusion}`,
    `- 核心结果：production_ready ${summary.coreAnswers.productionReadyCount}/${summary.samples.length}；T291_A/T291_B production_ready ${summary.coreAnswers.coreProductionReadyCount}/2；T291_A/T291_B 未见多主题拼盘 ${summary.coreAnswers.coreNoMultiThemeCount}/2。`,
    `- 仍存在的生产级诊断项：${JSON.stringify(summary.coreAnswers.allProductionIssues)}`,
    "- 产物：",
    `  - ${jsonPath}`,
    `  - ${mdPath}`,
    `  - ${docPath}`,
    ""
  ].join("\n");
  const existing = fs.existsSync(memoryPath) ? fs.readFileSync(memoryPath, "utf8") : "";
  const marker = "## task_303 / TraceWatch：dismissal_1m 生产级表达密度真实复验 v1";
  const markerIndex = existing.lastIndexOf(marker);
  const nextContent = markerIndex >= 0
    ? `${existing.slice(0, markerIndex).trimEnd()}\n${block}`
    : `${existing}${block}`;
  fs.writeFileSync(memoryPath, nextContent, "utf8");
}

function updateBus(summary, mdPath, jsonPath, docPath) {
  const bus = JSON.parse(fs.readFileSync(busPath, "utf8"));
  bus.lastTaskNumber = 303;
  bus.task_303 = {
    taskId: "task_303",
    title: "dismissal_1m 生产级表达密度真实复验 v1",
    status: "done",
    conclusion: summary.projectConclusion,
    summary: "本轮只验证 dismissal_1m 的真实生成与生产级表达密度，记录 productionReady、deliveryTier、生产级诊断项与真实正文。",
    metrics: {
      productionReadyCount: summary.coreAnswers.productionReadyCount,
      sampleCount: summary.samples.length,
      coreProductionReadyCount: summary.coreAnswers.coreProductionReadyCount,
      coreNoMultiThemeCount: summary.coreAnswers.coreNoMultiThemeCount,
      coreTagCountAsActionPointCount: summary.coreAnswers.coreTagCountAsActionPointCount,
      coreLengthInTargetCount: summary.coreAnswers.coreLengthInTargetCount,
      firstDraftNonEmptyCount: summary.coreAnswers.firstDraftNonEmptyCount,
      finalEmptyAfterRepairCount: summary.coreAnswers.finalEmptyAfterRepairCount,
      repairProviderFailureCount: summary.coreAnswers.repairProviderFailureCount,
      firstDraftIssueTypes: summary.coreAnswers.firstDraftIssueTypes,
      remainingProductionIssues: summary.coreAnswers.allProductionIssues
    },
    samples: Object.fromEntries(summary.samples.map((sample) => [
      sample.sampleId,
      {
        packKind: sample.packKind,
        recommendedTheme: sample.recommendedTheme,
        deliveryBucket: sample.deliveryBucket,
        deliveryTier: sample.deliveryTier,
        productionReady: sample.productionReady,
        finalSource: sample.finalSource,
        finalContentLength: sample.finalContentLength,
        finalIssueTypes: sample.finalIssueTypes,
        productionReadinessIssues: sample.productionReadinessIssues
      }
    ])),
    artifacts: [
      path.join(projectRoot, "scripts", "run-task-303-dismissal-production-real-validation.js"),
      jsonPath,
      mdPath,
      docPath,
      memoryPath,
      busPath
    ]
  };
  fs.writeFileSync(busPath, `${JSON.stringify(bus, null, 2)}\n`, "utf8");
}

async function main() {
  ensureDir(reportDir);
  ensureDir(docDir);

  process.env.TR_DELIVERY_MODE = process.env.TR_DELIVERY_MODE || "full_validation";
  process.env.TR_MAX_REPAIR_ROUNDS = process.env.TR_MAX_REPAIR_ROUNDS || "3";

  const dependencies = buildDependencies();
  const compiledArtifacts = compileSchoolPackRequestArtifacts();
  const probe = await runTask290QwenProviderProbe();
  const samples = [];

  for (const sample of buildSamples()) {
    console.error(`[task303] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, compiledArtifacts);
    samples.push(result);
    console.error(`[task303] done ${sample.sampleId} tier=${result.deliveryTier} productionReady=${result.productionReady}`);
  }

  const summary = {
    taskId: "task_303",
    generatedAt: new Date().toISOString(),
    environment: {
      deliveryMode: process.env.TR_DELIVERY_MODE || null,
      maxRepairRounds: Number(process.env.TR_MAX_REPAIR_ROUNDS || 0),
      llmProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || null,
      llmApiUrlConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL),
      llmApiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || ""),
      llmModel: process.env.SCHOOL_SAFETY_LLM_MODEL || null,
      firstDraftProvider: process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || null,
      firstDraftApiUrlConfigured: Boolean(process.env.TR_FIRST_DRAFT_MODEL_API_URL),
      firstDraftModel: process.env.TR_FIRST_DRAFT_MODEL_NAME || null,
      firstDraftAuthMode: process.env.TR_FIRST_DRAFT_MODEL_AUTH_MODE || null,
      firstDraftApiKeyConfigured: Boolean(process.env.TR_FIRST_DRAFT_MODEL_API_KEY)
    },
    serviceRestart: {
      status: process.env.TASK_303_SERVICE_RESTART_STATUS || "not_recorded_by_script",
      healthStatus: process.env.TASK_303_SERVICE_HEALTH_STATUS || "not_recorded_by_script",
      healthPort: 4310
    },
    probe: {
      httpStatus: probe.httpStatus ?? null,
      responsePattern: probe.responsePattern ?? null,
      providerErrorCategory: probe.providerErrorCategory ?? null,
      providerErrorCode: probe.providerErrorCode ?? null,
      contentLength: probe.contentLength ?? 0,
      provider: probe.provider ?? null,
      apiUrlSummary: probe.apiUrlSummary ?? null,
      modelName: probe.model ?? null
    },
    samples
  };

  summary.coreAnswers = buildCoreAnswers(samples);
  summary.projectConclusion = buildProjectConclusion(summary);
  summary.completionStatement = "本轮验证的是：dismissal_1m 是否已经从“位形正确的受控稿”升级为“家长群可正式发布的生产级 1 分钟提醒”。";

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-dismissal1m生产级表达密度真实复验-v1-task_303-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety dismissal_1m 生产级表达密度真实复验 v1\n\n${markdown}`, "utf8");
  updateMemory(summary, mdPath, jsonPath, docPath);
  updateBus(summary, mdPath, jsonPath, docPath);

  process.stdout.write(`${JSON.stringify({
    taskId: summary.taskId,
    coreAnswers: summary.coreAnswers,
    projectConclusion: summary.projectConclusion,
    outputPaths: { jsonPath, mdPath, docPath }
  }, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
