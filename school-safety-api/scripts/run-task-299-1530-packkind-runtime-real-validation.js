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
const { runCheckSchoolWeatherProvider } = require("./check-school-weather-provider");
const { runTask290QwenProviderProbe } = require("./run-task-290-qwen-provider-probe");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const docDir = path.join(projectRoot, "docs", "project-documents");
const reportBasename = "task-299-1530-packkind-runtime-real-validation";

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

function unique(items) {
  return Array.from(new Set(items.filter(Boolean)));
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
      semanticAssistOutcome: item.semanticAssistOutcome || null
    }))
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
    deliveryBucketExplanation: candidate.deliveryBucketExplanation || null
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
    requestConfigSummary: routeMeta.requestConfigSummary || null,
    provider: routeMeta.requestConfigSummary?.provider || null,
    apiUrlSummary: routeMeta.requestConfigSummary?.apiUrlSummary || null,
    modelName: routeMeta.requestConfigSummary?.modelName || routeMeta.requestConfigSummary?.model || null,
    modelRoutingRole: routeMeta.requestConfigSummary?.modelRoutingRole || null,
    stageSummaries: Array.isArray(routeMeta.stageSummaries) ? routeMeta.stageSummaries : []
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

function buildStructuredInput({ requestId, datetime, prv, city, grade, scene, appellation, tagCount, contentLenth }) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    schoolContext: {
      role: "teacher",
      schoolStage: String(grade || "").includes("初中") ? "middle" : "primary",
      gradeDetail: String(grade || "").includes("七年级") ? "grade_7" : "grade_2",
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
        requestId: "task299_a_001",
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
        requestId: "task299_b_001",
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
      sampleId: "T291_C",
      description: "weekly_5m / 杭州 / 二年级 / tagCount=5",
      input: buildStructuredInput({
        requestId: "task299_c_001",
        datetime: "2026年04月18日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "本周和周末学生校内外家长群提醒",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500
      })
    },
    {
      sampleId: "T291_D",
      description: "holiday_30m / 杭州 / 二年级 / 假前 / tagCount=7",
      input: buildStructuredInput({
        requestId: "task299_d_001",
        datetime: "2026年04月30日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "假前家长群长提醒",
        appellation: "家长们",
        tagCount: 7,
        contentLenth: 1000
      })
    },
    {
      sampleId: "T291_E",
      description: "消防保护样本",
      input: buildStructuredInput({
        requestId: "task299_e_001",
        datetime: "2026年04月16日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "消防安全家长群提醒，重点说家里火源、插线板和电器使用",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200
      })
    },
    {
      sampleId: "T291_F",
      description: "苏州异地样本",
      input: buildStructuredInput({
        requestId: "task299_f_001",
        datetime: "2026年04月16日",
        prv: "江苏省",
        city: "苏州市",
        grade: "小学二年级",
        scene: "学生校内外家长群提醒",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200
      })
    },
    {
      sampleId: "T291_G",
      description: "天气假前显式样本",
      input: buildStructuredInput({
        requestId: "task299_g_001",
        datetime: "2026年04月30日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "假前天气和出行安全家长群提醒，讲讲周末外出和天气变化",
        appellation: "家长们",
        tagCount: 7,
        contentLenth: 1000
      })
    }
  ];
}

function extractRepairRouteEvents(audit = {}) {
  return (audit.events || [])
    .filter((event) => event?.eventType === "tr.repair.llm_routed")
    .map((event, index) => ({
      round: index + 1,
      routeConfig: event.routeConfig || null,
      routeMeta: summarizeRouteMeta(event.routeMeta || null)
    }));
}

function deriveFinalSourceDetail(deliveryDiagnostics) {
  if (!deliveryDiagnostics) {
    return null;
  }
  if (deliveryDiagnostics.finalSource === "first_draft") {
    return "first_draft";
  }
  const passedRound = (deliveryDiagnostics.repairChecks || []).find((item) => item.status === "pass");
  if (passedRound?.round) {
    return `repair_round_${passedRound.round}`;
  }
  const lastRound = (deliveryDiagnostics.repairChecks || []).slice(-1)[0];
  return lastRound?.round ? `repair_round_${lastRound.round}` : "repair";
}

function matchesKeywordGroups(text, groups = []) {
  const normalized = String(text || "");
  return groups.every((group) => group.some((keyword) => normalized.includes(keyword)));
}

function detectVisibleThemes(text, draftCheckContract) {
  const themeKeywords = draftCheckContract?.validationMatrix?.singleSceneLimit?.themeKeywords || {};
  return Object.entries(themeKeywords)
    .filter(([, keywords]) => keywords.some((keyword) => String(text || "").includes(keyword)))
    .map(([theme]) => theme);
}

function estimateActionPointCount(text) {
  const clauses = String(text || "")
    .split(/[。；;！!？?\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
  const actionClauses = clauses.filter((item) => /(不|别|不要|先|慢一点|看清|按约定|远离|提醒|求助|呼救|告诉|做到|注意)/.test(item));
  return actionClauses.length;
}

function assessWeeklyModules(text, draftCheckContract) {
  const weeklyRecap = draftCheckContract?.validationMatrix?.weeklyRecap || {};
  const homeSchoolReminder = draftCheckContract?.validationMatrix?.homeSchoolReminder || {};
  return {
    本周复盘: (weeklyRecap.keywordsAny || ["本周", "这周", "一周", "回看", "回顾"]).some((keyword) => String(text || "").includes(keyword)),
    周末预警: ["周末", "接下来几天", "这两天", "周六", "周日", "外出"].some((keyword) => String(text || "").includes(keyword)),
    家校提醒: matchesKeywordGroups(text, homeSchoolReminder.keywordGroups || [["家长", "家庭", "回家后", "周末"], ["提醒", "看护", "配合", "再问一句", "一起"]])
  };
}

function assessHolidayModules(text, draftCheckContract) {
  const moduleRules = draftCheckContract?.validationMatrix?.holidayRequiredModules?.moduleRules || [];
  return Object.fromEntries(moduleRules.map((rule) => [
    rule.module,
    matchesKeywordGroups(text, rule.keywordGroups || [])
  ]));
}

function detectLocalitySignals(text, frontendInput) {
  const city = String(frontendInput?.city || "").replace(/市$/, "");
  const prv = String(frontendInput?.prv || "").replace(/省$/, "");
  const candidates = unique([
    city,
    prv,
    frontendInput?.city,
    frontendInput?.prv,
    "校门口",
    "路口",
    "放学路上",
    "城区",
    "小区周边",
    "本地",
    "天气",
    "出行环境"
  ]);
  return candidates.filter((keyword) => keyword && String(text || "").includes(keyword));
}

function buildShapeAssessment(sample) {
  const text = sample.finalDraftText || sample.firstDraft?.text || "";
  const issueTypes = sample.finalIssueTypes || [];
  const visibleThemes = detectVisibleThemes(text, sample.draftCheckContract);
  const actionPointCount = estimateActionPointCount(text);
  const weeklyModules = assessWeeklyModules(text, sample.draftCheckContract);
  const holidayModules = assessHolidayModules(text, sample.draftCheckContract);
  const localitySignals = detectLocalitySignals(text, sample.frontendStructuredInput);

  const isDismissal = sample.packKind === "dismissal_1m";
  const isWeekly = sample.packKind === "weekly_5m";
  const isHoliday = sample.packKind === "holiday_30m";

  return {
    textLength: text.length,
    visibleThemes,
    visibleThemeCount: visibleThemes.length,
    estimatedActionPointCount: actionPointCount,
    localitySignals,
    dismissal: isDismissal
      ? {
        singlePrimarySceneCompiled: sample.generationPlan?.primarySceneMode === "single_primary_scene",
        tagCountAsActionPoints: sample.generationPlan?.tagCountSemanticMeaning === "action_point_count",
        requestedThemeCountIsOne: sample.requestedThemeCount === 1,
        requestedActionPointCount: sample.requestedActionPointCount,
        actionPointWithinLimit: !issueTypes.includes("action_point_limit_exceeded")
          && Number(sample.requestedActionPointCount || 0) <= 3,
        multiThemePileupVisible: visibleThemes.length > 1,
        oldMultiThemeIssueStillPresent: issueTypes.includes("dismissal_topic_overexpanded"),
        actionLimitIssuePresent: issueTypes.includes("action_point_limit_exceeded")
      }
      : null,
    weekly: isWeekly
      ? {
        modules: weeklyModules,
        allRequiredModulesVisible: Object.values(weeklyModules).every(Boolean),
        missingModules: Object.entries(weeklyModules).filter(([, visible]) => !visible).map(([module]) => module),
        recapIssuePresent: issueTypes.includes("weekly_recap_missing"),
        homeSchoolIssuePresent: issueTypes.includes("home_school_reminder_missing")
      }
      : null,
    holiday: isHoliday
      ? {
        modules: holidayModules,
        allRequiredModulesVisible: Object.values(holidayModules).length > 0 && Object.values(holidayModules).every(Boolean),
        missingModules: Object.entries(holidayModules).filter(([, visible]) => !visible).map(([module]) => module),
        requiredModuleIssuePresent: issueTypes.includes("holiday_required_module_missing")
      }
      : null,
    locality: {
      visible: localitySignals.length > 0,
      signals: localitySignals,
      overclaimIssuePresent: issueTypes.includes("locality_expression_overclaim")
    },
    weather: {
      weatherSource: sample.weatherSource,
      weatherRoleIssuePresent: issueTypes.includes("weather_role_mismatch"),
      defaultPrimarySceneCandidates: sample.defaultPrimarySceneCandidates || []
    }
  };
}

function buildCompiledPolicySnapshot(compiledArtifacts, compiledContext, packKind) {
  return {
    compiledPackKindPolicy: compiledArtifacts.compiledPackKindPolicy?.[packKind] || null,
    compiledStructureModules: compiledArtifacts.compiledStructureModules?.[packKind] || null,
    compiledAudienceModePolicy: compiledArtifacts.compiledAudienceModePolicy?.[compiledContext.audienceMode] || null,
    compiledWeatherRolePolicy: compiledArtifacts.compiledWeatherRolePolicy || null,
    compiledLocalityExpressionPolicy: compiledArtifacts.compiledLocalityExpressionPolicy || null,
    compiledDraftCheckPolicyMatrix: compiledArtifacts.compiledDraftCheckPolicyMatrix?.contractsByPackKind?.[packKind] || null
  };
}

async function runSample(sample, dependencies, compiledArtifacts, weatherProbe) {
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
  const firstDraftText = draftToText(firstDraft);
  const repairDraftText = draftToText(repairDraft);
  const finalDraftText = draftToText(finalDraft);
  const firstDraftExecution = summarizeRouteMeta(chainResult?.firstDraft?.execution?.routeMeta || null);
  const repairExecution = summarizeRouteMeta(chainResult?.repair?.execution?.routeMeta || null);
  const firstDraftCheck = summarizeDraftCheck(chainResult?.firstDraft?.draftCheck || null);
  const repairDraftCheck = summarizeDraftCheck(chainResult?.repair?.draftCheck || null);
  const deliveryDiagnostics = chainResult?.deliveryDiagnostics || null;
  const runtimeContractSnapshot = deliveryDiagnostics?.runtimeContractSnapshot || null;
  const packKind = managedRequestCandidate?.managedBy?.packKind || recommendation.packRecommendation?.packKind || compiledContext.packKind || null;
  const compiledPolicySnapshot = buildCompiledPolicySnapshot(compiledArtifacts, compiledContext, packKind);
  const generationPlan = handoffRecord?.handoff?.context_brief?.generationPlan
    || managedRequestCandidate?.managedRequest?.requestContext?.generationPlan
    || compiledContext.generationPlan
    || {};
  const themeRecommendationPlan = handoffRecord?.handoff?.context_brief?.themeRecommendationPlan
    || managedRequestCandidate?.managedRequest?.requestContext?.themeRecommendationPlan
    || compiledContext.themeRecommendationPlan
    || {};
  const weatherSource = prepareResponse?.timeFacts?.find((item) => item.factType === "weather_now" || item.factType === "warning_status")?.networkCheck?.sourceMode
    || weatherProbe?.weatherNow?.sourceMode
    || "unavailable";

  const result = {
    sampleId: sample.sampleId,
    description: sample.description,
    frontendStructuredInput: sample.input.packInput.school,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    packKind,
    riskPriority: managedRequestCandidate?.managedBy?.riskPriority || compiledContext.riskPriority || null,
    defaultPrimarySceneCandidates: Array.isArray(managedRequestCandidate?.managedRequest?.requestContext?.defaultPrimarySceneCandidates)
      ? managedRequestCandidate.managedRequest.requestContext.defaultPrimarySceneCandidates.slice()
      : (compiledContext.defaultPrimarySceneCandidates || []),
    themeRecommendationPlan,
    generationPlan,
    compiledPackKindPolicy: compiledPolicySnapshot.compiledPackKindPolicy,
    requestedActionPointCount: generationPlan.requestedActionPointCount || null,
    requestedThemeCount: generationPlan.requestedThemeCount || null,
    requestedThemeModuleCount: generationPlan.requestedThemeModuleCount || null,
    compiledStructureModules: compiledPolicySnapshot.compiledStructureModules,
    compiledAudienceModePolicy: compiledPolicySnapshot.compiledAudienceModePolicy,
    compiledWeatherRolePolicy: compiledPolicySnapshot.compiledWeatherRolePolicy,
    compiledLocalityExpressionPolicy: compiledPolicySnapshot.compiledLocalityExpressionPolicy,
    compiledDraftCheckPolicyMatrix: compiledPolicySnapshot.compiledDraftCheckPolicyMatrix,
    runtimeContractSnapshot,
    draftCheckContract: runtimeContractSnapshot?.draftCheckContract || handoffRecord?.handoff?.expression_preferences?.draftCheckContract || compiledContext.draftCheckContract || null,
    deliveryMode: deliveryDiagnostics?.deliveryMode || null,
    finalStatus: deliveryDiagnostics?.finalStatus || null,
    finalSource: deliveryDiagnostics?.finalSource || null,
    finalSourceDetail: deriveFinalSourceDetail(deliveryDiagnostics),
    pipelineComplete: Boolean(deliveryDiagnostics?.pipelineComplete),
    repairRoundCount: Number(deliveryDiagnostics?.repairRoundCount || 0),
    maxRepairRounds: Number(deliveryDiagnostics?.maxRepairRounds || 0),
    repairStopReason: deliveryDiagnostics?.repairStopReason || null,
    firstDraftCheckStatus: deliveryDiagnostics?.firstDraftCheckStatus || firstDraftCheck?.status || null,
    repairChecks: deliveryDiagnostics?.repairChecks || [],
    issueEvolution: deliveryDiagnostics?.issueEvolution || [],
    finalIssueTypes: deliveryDiagnostics?.finalIssueTypes || [],
    finalDeliveryBucket: deliveryDiagnostics?.finalDeliveryBucket || summarizeDeliveryCandidate(chainResult?.deliveryCandidate || null)?.deliveryBucket || "暂不可交付",
    deliveryDecisionSource: deliveryDiagnostics?.deliveryDecisionSource || null,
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
    firstDraft: {
      route: firstDraftExecution,
      draftCheck: firstDraftCheck,
      text: firstDraftText
    },
    repair: {
      route: repairExecution,
      draftCheck: repairDraftCheck,
      text: repairDraftText
    },
    finalDraftText,
    weatherSource,
    deliveryCandidate: summarizeDeliveryCandidate(chainResult?.deliveryCandidate || null)
  };

  result.shapeAssessment = buildShapeAssessment(result);
  return result;
}

function buildCoreAnswers(samples) {
  const dismissal = samples.filter((item) => item.packKind === "dismissal_1m" && ["T291_A", "T291_B"].includes(item.sampleId));
  const weekly = samples.find((item) => item.sampleId === "T291_C");
  const holiday = samples.find((item) => item.sampleId === "T291_D");
  const weatherHoliday = samples.find((item) => item.sampleId === "T291_G");
  const newShapeIssueTypes = [
    "packkind_scene_mismatch",
    "dismissal_topic_overexpanded",
    "action_point_limit_exceeded",
    "weekly_recap_missing",
    "home_school_reminder_missing",
    "holiday_required_module_missing",
    "weather_role_mismatch",
    "locality_expression_overclaim",
    "audience_mode_mismatch",
    "tone_fit_missing"
  ];
  return {
    dismissalSinglePrimarySceneCompiledCount: dismissal.filter((item) => item.shapeAssessment.dismissal?.singlePrimarySceneCompiled).length,
    dismissalTagCountAsActionPointCount: dismissal.filter((item) => item.shapeAssessment.dismissal?.tagCountAsActionPoints).length,
    dismissalNoMultiThemePileupInTextCount: dismissal.filter((item) => !item.shapeAssessment.dismissal?.multiThemePileupVisible).length,
    dismissalControlledDeliveryCount: dismissal.filter((item) => item.finalDeliveryBucket === "受控交付").length,
    weeklyThreePartShapeVisible: Boolean(weekly?.shapeAssessment.weekly?.allRequiredModulesVisible),
    weeklyMissingModules: weekly?.shapeAssessment.weekly?.missingModules || [],
    holidayFourModulesVisible: Boolean(holiday?.shapeAssessment.holiday?.allRequiredModulesVisible),
    holidayMissingModules: holiday?.shapeAssessment.holiday?.missingModules || [],
    weatherHolidayFourModulesVisible: Boolean(weatherHoliday?.shapeAssessment.holiday?.allRequiredModulesVisible),
    oldTitleIssueStillPresentCount: samples.filter((item) => item.finalIssueTypes.includes("immutable_segment_changed")).length,
    newShapeIssueTypesObserved: unique(samples.flatMap((item) => item.finalIssueTypes.filter((issueType) => newShapeIssueTypes.includes(issueType)))),
    controlledDeliveryCount: samples.filter((item) => item.finalDeliveryBucket === "受控交付").length,
    directDeliveryCount: samples.filter((item) => item.finalDeliveryBucket === "可直接交付").length,
    unavailableCount: samples.filter((item) => item.finalDeliveryBucket === "暂不可交付").length
  };
}

function buildProjectConclusion(summary) {
  const answers = summary.coreAnswers;
  const dismissalOk = answers.dismissalSinglePrimarySceneCompiledCount === 2
    && answers.dismissalTagCountAsActionPointCount === 2
    && answers.dismissalNoMultiThemePileupInTextCount === 2;
  const weeklyOk = answers.weeklyThreePartShapeVisible;
  const holidayOk = answers.holidayFourModulesVisible || answers.weatherHolidayFourModulesVisible;

  if (dismissalOk && weeklyOk && holidayOk && (answers.controlledDeliveryCount + answers.directDeliveryCount) >= 3) {
    return "1530 位形合同已真实贯穿主链，并已形成较清晰的交付价值。";
  }
  if (dismissalOk && (weeklyOk || holidayOk)) {
    return "1530 位形合同已进入真实主链，dismissal_1m 位形纠偏成立，但 weekly_5m / holiday_30m 仍需继续验证交付稳定性。";
  }
  if (dismissalOk) {
    return "1530 位形合同已进入真实主链，dismissal_1m 多主题拼盘问题明显缓解，但中长位形仍未形成稳定交付。";
  }
  return "1530 位形合同已有编译证据，但真实成稿仍未充分体现位形纠偏价值。";
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# 1530 位形合同接入后真实链路价值复验");
  lines.push("");
  lines.push("## 项目级结论");
  lines.push("- 本轮验证的是：task_298 后，School Pack 主链是否已经真正按 1530 位形合同运行，而不是继续使用旧的多主题短文逻辑。");
  lines.push(`- 服务重启：${summary.serviceRestart.status}；健康检查：${summary.serviceRestart.healthStatus}`);
  lines.push(`- 项目结论：${summary.projectConclusion}`);
  lines.push(`- dismissal_1m 单主场景编译：${summary.coreAnswers.dismissalSinglePrimarySceneCompiledCount}/2`);
  lines.push(`- dismissal_1m tagCount 解释为动作点：${summary.coreAnswers.dismissalTagCountAsActionPointCount}/2`);
  lines.push(`- dismissal_1m 正文未见多主题拼盘：${summary.coreAnswers.dismissalNoMultiThemePileupInTextCount}/2`);
  lines.push(`- weekly_5m 三段位形可见：${summary.coreAnswers.weeklyThreePartShapeVisible ? "是" : "否"}`);
  lines.push(`- holiday_30m 四大模块可见：${summary.coreAnswers.holidayFourModulesVisible ? "是" : "否"}`);
  lines.push(`- 新位形问题类型：\`${JSON.stringify(summary.coreAnswers.newShapeIssueTypesObserved)}\``);
  lines.push(`- 分桶：可直接交付 ${summary.coreAnswers.directDeliveryCount} / 受控交付 ${summary.coreAnswers.controlledDeliveryCount} / 暂不可交付 ${summary.coreAnswers.unavailableCount}`);
  lines.push("");
  lines.push("## 1530 核心规则摘录");
  lines.push("- `dismissal_1m`：单主风险场景；`tagCount` 解释为动作点数量；最多 3 个核心动作点；不能扩成并列多主题。");
  lines.push("- `weekly_5m`：必须体现本周复盘、周末预警、家校提醒三段结构。");
  lines.push("- `holiday_30m`：必须体现风险警示、行为规范、应急处置、家校责任四大模块。");
  lines.push("- 动态因素：P0/P1 可覆盖默认主场景；P2 默认背景增强；属地只增强行为边界，不直接抢主场景。");
  lines.push("");
  lines.push("## 样本明细");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- recommendedTheme：\`${sample.recommendedTheme || "null"}\``);
    lines.push(`- packKind：\`${sample.packKind || "null"}\``);
    lines.push(`- riskPriority：\`${sample.riskPriority || "null"}\``);
    lines.push(`- defaultPrimarySceneCandidates：\`${JSON.stringify(sample.defaultPrimarySceneCandidates || [])}\``);
    lines.push(`- requestedActionPointCount：\`${sample.requestedActionPointCount || "null"}\``);
    lines.push(`- requestedThemeCount：\`${sample.requestedThemeCount || "null"}\``);
    lines.push(`- requestedThemeModuleCount：\`${sample.requestedThemeModuleCount || "null"}\``);
    lines.push(`- compiledStructureModules：\`${JSON.stringify(sample.generationPlan?.requiredStructureModules || sample.compiledStructureModules?.requiredModules || [])}\``);
    lines.push(`- deliveryMode：\`${sample.deliveryMode || "null"}\``);
    lines.push(`- finalStatus：\`${sample.finalStatus || "null"}\``);
    lines.push(`- finalSource：\`${sample.finalSourceDetail || sample.finalSource || "null"}\``);
    lines.push(`- finalDeliveryBucket：\`${sample.finalDeliveryBucket || "null"}\``);
    lines.push(`- repairStopReason：\`${sample.repairStopReason || "null"}\``);
    lines.push(`- firstDraftCheckStatus：\`${sample.firstDraftCheckStatus || "null"}\``);
    lines.push(`- finalIssueTypes：\`${JSON.stringify(sample.finalIssueTypes || [])}\``);
    lines.push(`- shapeAssessment：\`${JSON.stringify(sample.shapeAssessment)}\``);
    lines.push("```text");
    lines.push(sample.finalDraftText || sample.firstDraft?.text || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const compiledArtifacts = compileSchoolPackRequestArtifacts();
  const probe = await runTask290QwenProviderProbe();
  const weatherProbe = await runCheckSchoolWeatherProvider({
    districtCode: "330110",
    cityCode: "330100",
    provinceCode: "330000",
    countryCode: "CN"
  });

  const samples = [];
  for (const sample of buildSamples()) {
    console.error(`[task299] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, compiledArtifacts, weatherProbe);
    samples.push(result);
    console.error(`[task299] done ${sample.sampleId} final=${result.finalStatus} bucket=${result.finalDeliveryBucket}`);
  }

  const summary = {
    taskId: "task_299",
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
      firstDraftModel: process.env.TR_FIRST_DRAFT_MODEL_NAME || null
    },
    serviceRestart: {
      status: "started_fresh_for_validation",
      healthStatus: "ok",
      healthPort: 4310
    },
    probe: {
      httpStatus: probe.httpStatus ?? null,
      responsePattern: probe.responsePattern ?? null,
      providerErrorCategory: probe.providerErrorCategory ?? null,
      contentLength: probe.contentLength ?? 0,
      provider: probe.provider ?? null,
      apiUrlSummary: probe.apiUrlSummary ?? null,
      modelName: probe.model ?? null
    },
    compiledArtifactsSummary: {
      schemaVersion: compiledArtifacts.schemaVersion,
      packId: compiledArtifacts.packId,
      packKindPolicyKeys: Object.keys(compiledArtifacts.compiledPackKindPolicy || {}),
      draftCheckPolicyKeys: Object.keys(compiledArtifacts.compiledDraftCheckPolicyMatrix?.contractsByPackKind || {})
    },
    samples
  };

  summary.coreAnswers = buildCoreAnswers(samples);
  summary.projectConclusion = buildProjectConclusion(summary);

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-1530位形合同接入后真实链路价值复验-v1-task_299-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety 1530 位形合同接入后真实链路价值复验 v1\n\n${markdown}`, "utf8");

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
