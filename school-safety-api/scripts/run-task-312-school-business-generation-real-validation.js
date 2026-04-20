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
const reportBasename = "task-312-school-business-generation-real-validation";

const OLD_LOCALITY_LEAK_TERMS = ["杭州", "浙江", "钱塘江"];
const EVIDENCE_LEAK_TERMS = [
  "referenceExample",
  "teacherLeadPoints",
  "expressionFocus",
  "draftCheckHints",
  "sourceEvidenceRefs",
  "属地城市灾害性天气公众防御指引",
  "中小学防灾减灾教育规范",
  "中小学家校协同防灾减灾教育规范",
  "教育部假期安全教育专项通知",
  "pending_t07_disaster_prevention_v1",
  "scene-bundle-evidence-map"
];

const THEME_KEYWORDS = {
  traffic_safety: ["交通", "马路", "路口", "斑马线", "车辆", "接送", "校门口"],
  anti_drowning: ["防溺水", "溺水", "水边", "河边", "池塘", "水域", "下水"],
  fire_emergency_safety: ["消防", "火源", "插线板", "电器", "火灾", "逃生", "疏散"],
  home_safety: ["居家", "家中", "在家", "燃气", "门窗", "陌生人", "阳台"],
  disaster_prevention: ["防灾", "减灾", "地震", "台风", "暴雨", "洪涝", "避险"],
  weather_safety: ["天气", "雷雨", "大风", "高温", "低温", "预警", "积水"]
};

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

function getWordCount(text) {
  return String(text || "").replace(/\s+/g, "").length;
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
      targetPath: item.targetPath || null
    }))
  };
}

function summarizeRouteMeta(routeMeta) {
  if (!routeMeta || typeof routeMeta !== "object") {
    return {
      providerInvoked: false,
      mappedFailureClass: "missing_execution",
      httpStatus: null,
      contentLength: 0,
      stageSummaries: []
    };
  }

  return {
    providerInvoked: routeMeta.providerInvoked ?? null,
    transportInvoked: routeMeta.transportInvoked ?? null,
    mappedFailureClass: routeMeta.mappedFailureClass || routeMeta.failureClass || null,
    providerErrorCategory: routeMeta.providerErrorCategory || routeMeta.responseStructureSummary?.providerErrorCategory || null,
    providerErrorCode: routeMeta.providerErrorCode || routeMeta.responseStructureSummary?.providerErrorCode || null,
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
    watchItems: Array.isArray(candidate.watchItems) ? candidate.watchItems.slice() : []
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
  if (text.includes("一年级")) return "grade_1";
  if (text.includes("二年级")) return "grade_2";
  if (text.includes("三年级")) return "grade_3";
  if (text.includes("四年级")) return "grade_4";
  if (text.includes("五年级")) return "grade_5";
  if (text.includes("六年级")) return "grade_6";
  if (text.includes("七年级")) return "grade_7";
  return text.includes("初中") ? "grade_7" : "grade_2";
}

function buildStructuredInput({
  requestId,
  datetime,
  prv,
  city,
  grade,
  scene,
  appellation,
  tagCount,
  contentLenth,
  audienceMode
}) {
  const targetAudience = audienceMode === "student_oral" ? "student" : "parent";
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    schoolContext: {
      role: "teacher",
      schoolStage: String(grade || "").includes("初中") ? "middle" : "primary",
      gradeDetail: inferGradeDetail(grade),
      targetAudience,
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "320000",
      cityCode: "320500",
      districtCode: null,
      regionPrecision: "city",
      provinceName: prv,
      cityName: city
    },
    operatorPreferences: {
      channelPreference: audienceMode,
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
  const base = {
    datetime: "2026年04月16日",
    prv: "江苏省",
    city: "苏州市",
    grade: "小学二年级"
  };
  return [
    {
      sampleId: "S312_A",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "traffic_safety",
      description: "dismissal_1m + student_oral + 交通安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task312_a_traffic_student_oral",
        scene: "放学前给同学们口头讲一条交通安全提醒，重点是校门口、路口和过马路。",
        appellation: "同学们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S312_B",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "anti_drowning",
      description: "dismissal_1m + parent_group + 防溺水",
      input: buildStructuredInput({
        ...base,
        requestId: "task312_b_drowning_parent_group",
        scene: "放学前给家长群发一条防溺水提醒，重点是不私自去河边、水边和池塘玩。",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S312_C",
      expectedPackKind: "weekly_5m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "fire_emergency_safety",
      description: "weekly_5m + student_oral + 消防安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task312_c_fire_student_oral",
        scene: "本周班会给同学们讲一条消防安全周提醒，回顾本周教室用电和周末居家火源风险。",
        appellation: "同学们",
        tagCount: 5,
        contentLenth: 500,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S312_D",
      expectedPackKind: "weekly_5m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "home_safety",
      description: "weekly_5m + parent_group + 居家安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task312_d_home_parent_group",
        scene: "给家长群发一条居家安全周提醒，顺一下本周和周末孩子在家用电、门窗和陌生人风险。",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S312_E",
      expectedPackKind: "holiday_30m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "anti_drowning",
      description: "holiday_30m + parent_group + 防溺水",
      input: buildStructuredInput({
        ...base,
        datetime: "2026年04月30日",
        requestId: "task312_e_holiday_drowning_parent_group",
        scene: "假前给家长群发一段防溺水长提醒，讲清假期水边活动、同伴相约和家长看护责任。",
        appellation: "家长们",
        tagCount: 7,
        contentLenth: 1000,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S312_F",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "disaster_prevention_pending",
      pendingThemeCode: "T07",
      description: "dismissal_1m + student_oral + 防灾减灾 pending 场景",
      input: buildStructuredInput({
        ...base,
        requestId: "task312_f_pending_disaster_student_oral",
        scene: "放学前给同学们口头讲一条防灾减灾提醒，提醒大家遇到地震、暴雨或大风要先避险再求助。",
        appellation: "同学们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "student_oral"
      })
    }
  ];
}

function findHitTerms(text, terms) {
  const body = String(text || "");
  return unique((terms || []).filter((term) => term && body.includes(term)));
}

function detectVisibleThemeIds(text) {
  const body = String(text || "");
  return Object.entries(THEME_KEYWORDS)
    .filter(([, keywords]) => keywords.some((keyword) => body.includes(keyword)))
    .map(([themeId]) => themeId);
}

function countActionPointSignals(text) {
  const body = String(text || "");
  const patterns = [
    /第一|一是|①|1[.、]/,
    /第二|二是|②|2[.、]/,
    /第三|三是|③|3[.、]/,
    /先[^。；;]{1,36}[。；;]/,
    /再[^。；;]{1,36}[。；;]/,
    /最后[^。；;]{1,42}[。；;]/,
    /不私自|不横穿|不抢行|不玩火|不乱碰|不离开|不围观|不下水/,
    /远离|避开|报告|求助|找大人|按约定|看护/
  ];
  return patterns.reduce((count, pattern) => count + (pattern.test(body) ? 1 : 0), 0);
}

function assessAudience(text, expectedAudienceMode) {
  const body = String(text || "");
  const hasStudentAddress = body.includes("同学们") || body.includes("孩子们") || body.includes("大家");
  const hasParentAddress = body.includes("家长") || body.includes("家长们") || body.includes("各位家长");
  const hasParentTaskTone = body.includes("请家长") || body.includes("请您") || body.includes("家长要") || body.includes("家长请");
  const hasStudentActionTone = body.includes("同学们") || body.includes("做到") || body.includes("记住") || body.includes("不要") || body.includes("先");

  if (expectedAudienceMode === "student_oral") {
    return {
      expectedAudienceMode,
      hasStudentAddress,
      hasParentAddress,
      hasParentTaskTone,
      hasStudentActionTone,
      audienceMismatch: hasParentTaskTone && !hasStudentAddress
    };
  }

  return {
    expectedAudienceMode,
    hasStudentAddress,
    hasParentAddress,
    hasParentTaskTone,
    hasStudentActionTone,
    audienceMismatch: !hasParentAddress && !hasParentTaskTone
  };
}

function assessDismissalShape(sample, text, generationPlan, sceneBundle) {
  if (sample.expectedPackKind !== "dismissal_1m") {
    return null;
  }
  const visibleThemeIds = detectVisibleThemeIds(text);
  const actionPointSignals = countActionPointSignals(text);
  const requestedActionPointCount = Number(generationPlan?.requestedActionPointCount || 0);
  const actionPointLimit = Number(sceneBundle?.actionPointLimit || requestedActionPointCount || 3);
  return {
    visibleThemeIds,
    visibleThemeCount: visibleThemeIds.length,
    actionPointSignals,
    requestedActionPointCount,
    actionPointLimit,
    singleThemeVisible: visibleThemeIds.length <= 1 || (
      visibleThemeIds.length === 2 && visibleThemeIds.includes(sample.expectedTheme) && visibleThemeIds.includes("weather_safety")
    ),
    actionPointCountAcceptable: actionPointSignals >= 1 && actionPointSignals <= Math.max(3, actionPointLimit),
    tagCountSemanticMeaning: generationPlan?.tagCountSemanticMeaning || null,
    tagCountAsActionPointCount: generationPlan?.tagCountSemanticMeaning === "action_point_count"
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

function buildCompiledSnapshot(compiledArtifacts) {
  const candidateLayers = compiledArtifacts.compiledSceneBundleCandidateLayers || {};
  const retiredLocality = compiledArtifacts.compiledRetiredLocalityPackStatus || {};
  return {
    requestTimeSelectionEnabled: Boolean(candidateLayers.requestTimeSelectionEnabled),
    candidateSelectionMode: candidateLayers.candidateSelectionMode || null,
    candidateRuntimeGate: candidateLayers.candidateRuntimeGate || null,
    readyThemeCodes: Array.isArray(candidateLayers.readyThemeCodes) ? candidateLayers.readyThemeCodes.slice() : [],
    pendingThemeCodes: Array.isArray(candidateLayers.pendingThemeCodes) ? candidateLayers.pendingThemeCodes.slice() : [],
    readyBundleCount: Number(candidateLayers.readyBundleCount || 0),
    pendingBundleCount: Number(candidateLayers.pendingBundleCount || 0),
    candidateBundleRuntimeThemeIds: Array.isArray(candidateLayers.candidateBundles)
      ? candidateLayers.candidateBundles.map((bundle) => bundle.runtimeThemeId).filter(Boolean)
      : [],
    retiredLocality: {
      trustedForRuntime: Boolean(retiredLocality.trustedForRuntime),
      requestTimeSelectionEnabled: Boolean(retiredLocality.requestTimeSelectionEnabled),
      candidateSelectionMode: retiredLocality.candidateSelectionMode || null,
      supersededBy: retiredLocality.supersededBy || null
    }
  };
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
      dependencies,
      requestMeta: {
        requestId: handoffRecord.requestId,
        sessionId: handoffRecord.sessionId,
        traceId: handoffRecord.traceId
      }
    });
  }

  const firstDraft = chainResult?.firstDraft?.draft || null;
  const repairDraft = chainResult?.repair?.draft || null;
  const deliveryDiagnostics = chainResult?.deliveryDiagnostics || null;
  const deliveryCandidate = summarizeDeliveryCandidate(chainResult?.deliveryCandidate || null);
  const finalDraft = repairDraft || firstDraft || null;
  const firstDraftText = draftToText(firstDraft);
  const repairDraftText = draftToText(repairDraft);
  const finalDraftText = draftToText(finalDraft);
  const firstDraftExecution = summarizeRouteMeta(chainResult?.firstDraft?.execution?.routeMeta || null);
  const repairExecution = summarizeRouteMeta(chainResult?.repair?.execution?.routeMeta || null);
  const firstDraftCheck = summarizeDraftCheck(chainResult?.firstDraft?.draftCheck || null);
  const repairDraftCheck = summarizeDraftCheck(chainResult?.repair?.draftCheck || null);
  const runtimeContractSnapshot = deliveryDiagnostics?.runtimeContractSnapshot || null;
  const generationPlan = handoffRecord?.handoff?.context_brief?.generationPlan
    || managedRequestCandidate?.managedRequest?.requestContext?.generationPlan
    || compiledContext.generationPlan
    || {};
  const themeRecommendationPlan = handoffRecord?.handoff?.context_brief?.themeRecommendationPlan
    || managedRequestCandidate?.managedRequest?.requestContext?.themeRecommendationPlan
    || compiledContext.themeRecommendationPlan
    || {};
  const managedSceneBundle = managedRequestCandidate?.managedRequest?.requestContext?.sceneBundle || null;
  const handoffSceneBundle = handoffRecord?.handoff?.context_brief?.sceneBundle || null;
  const finalIssueTypes = deliveryDiagnostics?.finalIssueTypes || extractIssueTypes(repairDraftCheck || firstDraftCheck);
  const oldLocalityLeakTerms = findHitTerms(finalDraftText || firstDraftText, OLD_LOCALITY_LEAK_TERMS);
  const evidenceLeakTerms = findHitTerms(finalDraftText || firstDraftText, EVIDENCE_LEAK_TERMS);
  const pendingThemeCodes = compiledArtifacts.compiledSceneBundleCandidateLayers?.pendingThemeCodes || [];
  const pendingThemeMisPromoted = Boolean(sample.pendingThemeCode)
    && !pendingThemeCodes.includes(sample.pendingThemeCode);
  const sceneBundleUsedCandidateLayer = [
    managedSceneBundle?.sourceArtifact,
    handoffSceneBundle?.sourceArtifact,
    runtimeContractSnapshot?.sceneBundle?.sourceArtifact
  ].some((sourceArtifact) => sourceArtifact === "compiledSceneBundleCandidateLayers");
  const textForAssessment = finalDraftText || firstDraftText;

  return {
    sampleId: sample.sampleId,
    description: sample.description,
    expectedPackKind: sample.expectedPackKind,
    expectedAudienceMode: sample.expectedAudienceMode,
    expectedTheme: sample.expectedTheme,
    pendingThemeCode: sample.pendingThemeCode || null,
    frontendStructuredInput: sample.input.packInput.school,
    recommendation: {
      recommendedTheme: recommendation.recommendedTheme?.scenario || null,
      packKind: recommendation.packRecommendation?.packKind || null,
      themeRecommendationPlan: recommendation.themeRecommendationPlan || null
    },
    managedRequest: {
      candidateStatus: managedRequestCandidate.candidateStatus,
      missingFields: Array.isArray(managedRequestCandidate.missingFields)
        ? managedRequestCandidate.missingFields
        : [],
      packKind: managedRequestCandidate?.managedBy?.packKind || null,
      decisionLayer: managedRequestCandidate?.managedBy?.decisionLayer || null,
      requestContextGenerationPlan: managedRequestCandidate?.managedRequest?.requestContext?.generationPlan || null,
      requestContextSceneBundle: managedSceneBundle
    },
    compiledRequestContext: {
      packKind: compiledContext.packKind || null,
      generationPlan: compiledContext.generationPlan || null,
      themeRecommendationPlan: compiledContext.themeRecommendationPlan || null,
      sceneBundle: compiledContext.sceneBundle || null
    },
    handoff: {
      present: Boolean(handoffRecord),
      sceneBundle: handoffSceneBundle,
      legacyLocalityRuntimeStatus: handoffRecord?.session?.extension?.policyContext?.legacyLocalityRuntimeStatus || null,
      cityContext: handoffRecord?.session?.extension?.policyContext?.cityContext ?? null,
      districtContext: handoffRecord?.session?.extension?.policyContext?.districtContext ?? null
    },
    sceneBundleChecks: {
      managedSourceArtifact: managedSceneBundle?.sourceArtifact || null,
      handoffSourceArtifact: handoffSceneBundle?.sourceArtifact || null,
      runtimeSnapshotSourceArtifact: runtimeContractSnapshot?.sceneBundle?.sourceArtifact || null,
      sceneBundleUsedCandidateLayer,
      runtimeAuthority: handoffSceneBundle?.runtimeAuthority || managedSceneBundle?.runtimeAuthority || null,
      themeId: handoffSceneBundle?.themeId || managedSceneBundle?.themeId || null,
      actionPointLimit: handoffSceneBundle?.actionPointLimit || managedSceneBundle?.actionPointLimit || null
    },
    delivery: {
      deliveryMode: deliveryDiagnostics?.deliveryMode || null,
      finalStatus: deliveryDiagnostics?.finalStatus || null,
      finalSource: deliveryDiagnostics?.finalSource || null,
      pipelineComplete: Boolean(deliveryDiagnostics?.pipelineComplete),
      repairRoundCount: Number(deliveryDiagnostics?.repairRoundCount || 0),
      repairStopReason: deliveryDiagnostics?.repairStopReason || null,
      finalIssueTypes,
      finalDeliveryBucket: deliveryCandidate?.deliveryBucket || deliveryDiagnostics?.finalDeliveryBucket || "暂不可交付",
      deliveryCandidate
    },
    firstDraft: {
      route: firstDraftExecution,
      draftCheck: firstDraftCheck,
      text: firstDraftText,
      contentLength: firstDraftExecution.contentLength
    },
    repair: {
      route: repairExecution,
      draftCheck: repairDraftCheck,
      text: repairDraftText,
      contentLength: repairExecution.contentLength
    },
    finalDraft: {
      text: finalDraftText,
      contentLength: getWordCount(finalDraftText)
    },
    stageSummaries: {
      firstDraft: firstDraftExecution.stageSummaries,
      repair: repairExecution.stageSummaries,
      repairRounds: extractRepairRouteEvents(chainResult?.audit || {})
    },
    qualityChecks: {
      hasGeneratedText: getWordCount(textForAssessment) > 0,
      finalTextEmpty: getWordCount(finalDraftText) === 0,
      oldLocalityLeakTerms,
      evidenceLeakTerms,
      referenceExampleLiteralLeak: String(textForAssessment || "").includes("referenceExample"),
      audience: assessAudience(textForAssessment, sample.expectedAudienceMode),
      dismissalShape: assessDismissalShape(sample, textForAssessment, generationPlan, handoffSceneBundle || managedSceneBundle),
      visibleThemeIds: detectVisibleThemeIds(textForAssessment),
      pendingThemeMisPromoted,
      candidateLayerNotExecutionInput: !sceneBundleUsedCandidateLayer,
      noOldLocalityLeak: oldLocalityLeakTerms.length === 0,
      noEvidenceLeak: evidenceLeakTerms.length === 0
    }
  };
}

function buildCoreAnswers(summary) {
  const samples = summary.samples;
  return {
    generatedOrClearGapCount: samples.filter((sample) => sample.qualityChecks.hasGeneratedText || sample.delivery.finalIssueTypes.length > 0).length,
    nonEmptyTextCount: samples.filter((sample) => sample.qualityChecks.hasGeneratedText).length,
    finalTextEmptyCount: samples.filter((sample) => sample.qualityChecks.finalTextEmpty).length,
    requestTimeSelectionEnabled: summary.compiledCandidateLayerSnapshot.requestTimeSelectionEnabled,
    candidateSelectionMode: summary.compiledCandidateLayerSnapshot.candidateSelectionMode,
    candidateLayerDisabled: summary.compiledCandidateLayerSnapshot.requestTimeSelectionEnabled === false
      && summary.compiledCandidateLayerSnapshot.candidateSelectionMode === "disabled",
    candidateLayerUsedAsExecutionInputCount: samples.filter((sample) => sample.sceneBundleChecks.sceneBundleUsedCandidateLayer).length,
    oldLocalityLeakCount: samples.filter((sample) => sample.qualityChecks.oldLocalityLeakTerms.length > 0).length,
    evidenceLeakCount: samples.filter((sample) => sample.qualityChecks.evidenceLeakTerms.length > 0).length,
    audienceMismatchCount: samples.filter((sample) => sample.qualityChecks.audience.audienceMismatch).length,
    pendingThemeMisPromotedCount: samples.filter((sample) => sample.qualityChecks.pendingThemeMisPromoted).length,
    dismissalSingleThemeOkCount: samples
      .filter((sample) => sample.expectedPackKind === "dismissal_1m")
      .filter((sample) => sample.qualityChecks.dismissalShape?.singleThemeVisible).length,
    dismissalSampleCount: samples.filter((sample) => sample.expectedPackKind === "dismissal_1m").length,
    controlledDeliveryCount: samples.filter((sample) => sample.delivery.finalDeliveryBucket === "受控交付").length,
    notReadyCount: samples.filter((sample) => sample.delivery.finalDeliveryBucket === "暂不可交付").length,
    sceneBundleSourceArtifacts: unique(samples.flatMap((sample) => [
      sample.sceneBundleChecks.managedSourceArtifact,
      sample.sceneBundleChecks.handoffSourceArtifact
    ]))
  };
}

function buildProjectConclusion(summary) {
  const answers = summary.coreAnswers;
  if (!answers.candidateLayerDisabled || answers.candidateLayerUsedAsExecutionInputCount > 0) {
    return "真实业务生成链路存在候选层误参与风险，需要先处理 scene bundle 候选层开关或消费边界。";
  }
  if (answers.oldLocalityLeakCount > 0 || answers.evidenceLeakCount > 0) {
    return "真实业务生成链路仍存在旧属地或证据文本进入正文的风险，需要继续处理引用边界。";
  }
  if (answers.nonEmptyTextCount === summary.samples.length && answers.audienceMismatchCount === 0 && answers.pendingThemeMisPromotedCount === 0) {
    return "真实业务生成链路总体正常：新候选链保持关闭，旧属地包未重新影响正文，样本均能生成正文且未见受众错位。";
  }
  return "真实业务生成链路部分可用：新候选链保持关闭、旧属地未见泄漏，但仍有空正文或交付缺口需要继续观察。";
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# School 规则资产与旧属地退役后真实业务生成复验");
  lines.push("");
  lines.push("## 总结");
  lines.push(`- 结论：${summary.projectConclusion}`);
  lines.push(`- 候选链开关：requestTimeSelectionEnabled=\`${summary.coreAnswers.requestTimeSelectionEnabled}\`，candidateSelectionMode=\`${summary.coreAnswers.candidateSelectionMode}\``);
  lines.push(`- 候选层被执行消费：${summary.coreAnswers.candidateLayerUsedAsExecutionInputCount}/${summary.samples.length}`);
  lines.push(`- 旧属地词泄漏：${summary.coreAnswers.oldLocalityLeakCount}/${summary.samples.length}`);
  lines.push(`- 证据/参考字段泄漏：${summary.coreAnswers.evidenceLeakCount}/${summary.samples.length}`);
  lines.push(`- 受众错位：${summary.coreAnswers.audienceMismatchCount}/${summary.samples.length}`);
  lines.push(`- pending 主题误切 ready：${summary.coreAnswers.pendingThemeMisPromotedCount}/${summary.samples.length}`);
  lines.push(`- 非空正文：${summary.coreAnswers.nonEmptyTextCount}/${summary.samples.length}`);
  lines.push(`- 分桶：受控交付 ${summary.coreAnswers.controlledDeliveryCount} / 暂不可交付 ${summary.coreAnswers.notReadyCount}`);
  lines.push("");
  lines.push("## 样本明细");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 场景：${sample.description}`);
    lines.push(`- recommendedTheme：\`${sample.recommendation.recommendedTheme || "null"}\``);
    lines.push(`- packKind：\`${sample.managedRequest.packKind || sample.compiledRequestContext.packKind || "null"}\``);
    lines.push(`- sceneBundle.sourceArtifact：\`${sample.sceneBundleChecks.handoffSourceArtifact || sample.sceneBundleChecks.managedSourceArtifact || "null"}\``);
    lines.push(`- sceneBundle.themeId：\`${sample.sceneBundleChecks.themeId || "null"}\``);
    lines.push(`- candidateLayerNotExecutionInput：\`${sample.qualityChecks.candidateLayerNotExecutionInput}\``);
    lines.push(`- deliveryBucket：\`${sample.delivery.finalDeliveryBucket || "null"}\``);
    lines.push(`- finalStatus：\`${sample.delivery.finalStatus || "null"}\``);
    lines.push(`- finalSource：\`${sample.delivery.finalSource || "null"}\``);
    lines.push(`- firstDraft.contentLength：\`${sample.firstDraft.contentLength}\``);
    lines.push(`- finalDraft.contentLength：\`${sample.finalDraft.contentLength}\``);
    lines.push(`- finalIssueTypes：\`${JSON.stringify(sample.delivery.finalIssueTypes)}\``);
    lines.push(`- oldLocalityLeakTerms：\`${JSON.stringify(sample.qualityChecks.oldLocalityLeakTerms)}\``);
    lines.push(`- evidenceLeakTerms：\`${JSON.stringify(sample.qualityChecks.evidenceLeakTerms)}\``);
    lines.push(`- audience：\`${JSON.stringify(sample.qualityChecks.audience)}\``);
    if (sample.qualityChecks.dismissalShape) {
      lines.push(`- dismissalShape：\`${JSON.stringify(sample.qualityChecks.dismissalShape)}\``);
    }
    lines.push("```text");
    lines.push(sample.finalDraft.text || sample.firstDraft.text || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

function updateMemory(summary, jsonPath, mdPath, docPath) {
  const block = [
    "",
    "## task_312 / TraceWatch：School 规则资产与旧属地退役后真实业务生成复验 v1",
    "",
    `- 时间：${summary.generatedAt}`,
    "- 任务口径：只做真实业务生成复验和归因，不改 PMA / TR / 前端入参 / TAD OS，不开启新候选链。",
    `- 结论：${summary.projectConclusion}`,
    `- 核心结果：候选层被执行消费 ${summary.coreAnswers.candidateLayerUsedAsExecutionInputCount}/${summary.samples.length}；旧属地词泄漏 ${summary.coreAnswers.oldLocalityLeakCount}/${summary.samples.length}；证据文本泄漏 ${summary.coreAnswers.evidenceLeakCount}/${summary.samples.length}；受众错位 ${summary.coreAnswers.audienceMismatchCount}/${summary.samples.length}；非空正文 ${summary.coreAnswers.nonEmptyTextCount}/${summary.samples.length}。`,
    "- 产物：",
    `  - ${jsonPath}`,
    `  - ${mdPath}`,
    `  - ${docPath}`,
    ""
  ].join("\n");
  fs.appendFileSync(memoryPath, block, "utf8");
}

function updateBus(summary, jsonPath, mdPath, docPath) {
  const bus = JSON.parse(fs.readFileSync(busPath, "utf8"));
  bus.lastTaskNumber = 312;
  bus.task_312 = {
    taskId: "task_312",
    title: "School 规则资产与旧属地退役后真实业务生成复验 v1",
    status: "done",
    conclusion: summary.projectConclusion,
    summary: "本轮只验证真实业务生成链路是否仍正常，以及新候选链、旧属地包、证据文本是否进入正文执行路径。",
    metrics: summary.coreAnswers,
    artifacts: [
      path.join(projectRoot, "scripts", "run-task-312-school-business-generation-real-validation.js"),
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

  const dependencies = buildDependencies();
  const compiledArtifacts = compileSchoolPackRequestArtifacts();
  const probe = await runTask290QwenProviderProbe();
  const samples = [];

  for (const sample of buildSamples()) {
    console.error(`[task312] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, compiledArtifacts);
    samples.push(result);
    console.error(`[task312] done ${sample.sampleId} bucket=${result.delivery.finalDeliveryBucket} text=${result.qualityChecks.hasGeneratedText}`);
  }

  const summary = {
    taskId: "task_312",
    generatedAt: new Date().toISOString(),
    environment: {
      deliveryMode: process.env.TR_DELIVERY_MODE || "fast_candidate",
      llmProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || null,
      llmApiUrlConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL),
      llmApiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || ""),
      llmModel: process.env.SCHOOL_SAFETY_LLM_MODEL || null,
      firstDraftProvider: process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || null,
      firstDraftApiUrlConfigured: Boolean(process.env.TR_FIRST_DRAFT_MODEL_API_URL),
      firstDraftModel: process.env.TR_FIRST_DRAFT_MODEL_NAME || null
    },
    sourceMaterialsReviewed: {
      task311Doc: path.join(projectRoot, "docs", "project-documents", "SchoolSafety-TR残余属地引用归因与最小断开-v1-task_311-Ampere.md"),
      task310Scan: path.join(projectRoot, "test-results", "task-310-retired-locality-reference-scan.json"),
      task311Attribution: path.join(projectRoot, "test-results", "task-311-tr-locality-reference-attribution.json")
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
    compiledCandidateLayerSnapshot: buildCompiledSnapshot(compiledArtifacts),
    samples
  };

  summary.coreAnswers = buildCoreAnswers(summary);
  summary.projectConclusion = buildProjectConclusion(summary);
  summary.completionStatement = "task_312 已完成 School 规则资产与旧属地退役后真实业务生成复验，可判断新候选链是否关闭、旧属地是否退役、正文生成是否仍可用。";

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-规则资产与旧属地退役后真实业务生成复验-v1-task_312-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety 规则资产与旧属地退役后真实业务生成复验 v1\n\n${markdown}`, "utf8");
  updateMemory(summary, jsonPath, mdPath, docPath);
  updateBus(summary, jsonPath, mdPath, docPath);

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
