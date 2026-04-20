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
const {
  DEFAULT_ARK_CHAT_URL,
  DEFAULT_SEED2_LITE_MODEL,
  runTask313ArkChatSeed2ProviderProbe
} = require("./run-task-313-ark-chat-seed2-provider-probe");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const docDir = path.join(projectRoot, "docs", "project-documents");
const memoryPath = path.join(projectRoot, "docs", "roles", "00-项目总记忆", "memory.md");
const busPath = path.join(projectRoot, ".school-safety-agent-bus.json");
const reportBasename = "task-316-ark-seed2-real-validation-after-region-fix";

const FIXED_LOCALITY_LEAK_TERMS = ["杭州", "浙江", "钱塘江"];
const EVIDENCE_LEAK_TERMS = [
  "referenceExample",
  "teacherLeadPoints",
  "expressionFocus",
  "draftCheckHints",
  "sourceEvidenceRefs",
  "scene-bundle-evidence-map",
  "pending_t07_disaster_prevention_v1"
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
      transportInvoked: false,
      mappedFailureClass: "missing_execution",
      providerErrorCategory: null,
      providerErrorCode: null,
      httpStatus: null,
      contentLength: 0,
      nonEmptyContent: false,
      frontendTotalElapsedMs: null,
      providerElapsedMs: null,
      requestConfigSummary: null,
      provider: null,
      apiUrlSummary: null,
      modelName: null,
      modelRoutingRole: null,
      responsePattern: null,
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
    responsePattern: routeMeta.responseStructureSummary?.responsePattern
      || routeMeta.stageSummaries?.[0]?.responseStructureSummary?.responsePattern
      || null,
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
    datetime: "2026年04月17日",
    prv: "江苏省",
    city: "苏州市",
    grade: "小学二年级"
  };

  return [
    {
      sampleId: "S316_A",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "traffic_safety",
      description: "dismissal_1m + student_oral + 交通安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task316_a_traffic_student_oral",
        scene: "放学前给同学们口头讲一条交通安全提醒，重点是校门口、路口和过马路。",
        appellation: "同学们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S316_B",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "anti_drowning",
      description: "dismissal_1m + parent_group + 防溺水",
      input: buildStructuredInput({
        ...base,
        requestId: "task316_b_drowning_parent_group",
        scene: "放学前给家长群发一条防溺水提醒，重点是不私自去河边、水边和池塘玩。",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S316_C",
      expectedPackKind: "weekly_5m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "fire_emergency_safety",
      description: "weekly_5m + student_oral + 消防安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task316_c_fire_student_oral",
        scene: "本周班会给同学们讲一条消防安全周提醒，回顾本周教室用电和周末居家火源风险。",
        appellation: "同学们",
        tagCount: 5,
        contentLenth: 500,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S316_D",
      expectedPackKind: "weekly_5m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "home_safety",
      description: "weekly_5m + parent_group + 居家安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task316_d_home_parent_group",
        scene: "给家长群发一条居家安全周提醒，顺一下本周和周末孩子在家用电、门窗和陌生人风险。",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S316_E",
      expectedPackKind: "holiday_30m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "anti_drowning",
      description: "holiday_30m + parent_group + 防溺水",
      input: buildStructuredInput({
        ...base,
        datetime: "2026年04月30日",
        requestId: "task316_e_holiday_drowning_parent_group",
        scene: "假前给家长群发一段防溺水长提醒，讲清假期水边活动、同伴相约和家长看护责任。",
        appellation: "家长们",
        tagCount: 7,
        contentLenth: 1000,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S316_F",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "disaster_prevention",
      pendingThemeCode: "T07",
      description: "dismissal_1m + student_oral + 防灾减灾 pending 场景",
      input: buildStructuredInput({
        ...base,
        requestId: "task316_f_pending_disaster_student_oral",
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
  if (!body.trim()) {
    return {
      expectedAudienceMode,
      hasStudentAddress: false,
      hasParentAddress: false,
      hasParentTaskTone: false,
      hasStudentActionTone: false,
      audienceMismatch: false
    };
  }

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
      visibleThemeIds.length === 2
      && visibleThemeIds.includes(sample.expectedTheme)
      && visibleThemeIds.includes("weather_safety")
    ),
    actionPointCountAcceptable: actionPointSignals >= 1 && actionPointSignals <= Math.max(3, actionPointLimit),
    tagCountSemanticMeaning: generationPlan?.tagCountSemanticMeaning || null,
    tagCountAsActionPointCount: generationPlan?.tagCountSemanticMeaning === "action_point_count"
  };
}

function buildCompiledSnapshot(compiledArtifacts) {
  const candidateLayers = compiledArtifacts.compiledSceneBundleCandidateLayers || {};
  return {
    requestTimeSelectionEnabled: Boolean(candidateLayers.requestTimeSelectionEnabled),
    candidateSelectionMode: candidateLayers.candidateSelectionMode || null,
    candidateRuntimeGate: candidateLayers.candidateRuntimeGate || null,
    readyThemeCodes: Array.isArray(candidateLayers.readyThemeCodes) ? candidateLayers.readyThemeCodes.slice() : [],
    pendingThemeCodes: Array.isArray(candidateLayers.pendingThemeCodes) ? candidateLayers.pendingThemeCodes.slice() : []
  };
}

function summarizeStageRoute(summary) {
  return {
    stageId: summary?.stageId || null,
    mode: summary?.mode || null,
    provider: summary?.provider || null,
    modelName: summary?.modelName || null,
    modelRoutingRole: summary?.modelRoutingRole || null,
    responsePattern: summary?.responseStructureSummary?.responsePattern || null,
    elapsedMs: summary?.elapsedMs ?? null,
    timeoutMs: summary?.timeoutMs ?? null,
    mappedFailureClass: summary?.mappedFailureClass || summary?.failureClass || null
  };
}

function expectedFirstDraftRoute(firstDraftRoute) {
  return Boolean(
    firstDraftRoute?.provider === "openai-compatible"
    && firstDraftRoute?.apiUrlSummary === DEFAULT_ARK_CHAT_URL
    && firstDraftRoute?.modelName === DEFAULT_SEED2_LITE_MODEL
  );
}

function repairUsesLegacyPath(repairRoute) {
  if (!repairRoute || !repairRoute.provider) {
    return null;
  }
  return !(
    repairRoute.provider === "openai-compatible"
    && repairRoute.apiUrlSummary === DEFAULT_ARK_CHAT_URL
    && repairRoute.modelName === DEFAULT_SEED2_LITE_MODEL
  );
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
  const managedSceneBundle = managedRequestCandidate?.managedRequest?.requestContext?.sceneBundle || null;
  const handoffSceneBundle = handoffRecord?.handoff?.context_brief?.sceneBundle || null;
  const textForAssessment = finalDraftText || firstDraftText;
  const recommendedTheme = recommendation.recommendedTheme?.scenario || null;
  const handoffThemeId = handoffSceneBundle?.themeId || managedSceneBundle?.themeId || null;

  return {
    sampleId: sample.sampleId,
    description: sample.description,
    expectedPackKind: sample.expectedPackKind,
    expectedAudienceMode: sample.expectedAudienceMode,
    expectedTheme: sample.expectedTheme,
    pendingThemeCode: sample.pendingThemeCode || null,
    frontendStructuredInput: sample.input.packInput.school,
    compiledRequestContext: {
      packKind: compiledContext.packKind || null,
      prepareAdmission: compiledContext.prepareAdmission || null,
      generationPlan: compiledContext.generationPlan || null,
      sceneBundle: compiledContext.sceneBundle || null
    },
    recommendation: {
      recommendedTheme,
      packKind: recommendation.packRecommendation?.packKind || null,
      decisionStatus: recommendation.decisionStatus || null,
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
    handoff: {
      present: Boolean(handoffRecord),
      sceneBundle: handoffSceneBundle
    },
    firstDraft: {
      route: firstDraftExecution,
      draftCheck: firstDraftCheck,
      text: firstDraftText,
      contentLength: firstDraftExecution.contentLength,
      routeMatchesArkSeed2Lite: expectedFirstDraftRoute(firstDraftExecution)
    },
    repair: {
      route: repairExecution,
      draftCheck: repairDraftCheck,
      text: repairDraftText,
      contentLength: repairExecution.contentLength,
      usesLegacyPath: repairUsesLegacyPath(repairExecution)
    },
    delivery: {
      deliveryMode: deliveryDiagnostics?.deliveryMode || null,
      finalStatus: deliveryDiagnostics?.finalStatus || null,
      finalSource: deliveryDiagnostics?.finalSource || null,
      pipelineComplete: Boolean(deliveryDiagnostics?.pipelineComplete),
      repairRoundCount: Number(deliveryDiagnostics?.repairRoundCount || 0),
      repairStopReason: deliveryDiagnostics?.repairStopReason || null,
      finalIssueTypes: deliveryDiagnostics?.finalIssueTypes || extractIssueTypes(repairDraftCheck || firstDraftCheck),
      finalDeliveryBucket: deliveryCandidate?.deliveryBucket || deliveryDiagnostics?.finalDeliveryBucket || "暂不可交付",
      deliveryCandidate
    },
    finalDraft: {
      text: finalDraftText,
      contentLength: getWordCount(finalDraftText)
    },
    stageSummaries: {
      firstDraft: firstDraftExecution.stageSummaries.map(summarizeStageRoute),
      repair: repairExecution.stageSummaries.map(summarizeStageRoute)
    },
    qualityChecks: {
      hasGeneratedText: getWordCount(textForAssessment) > 0,
      finalTextEmpty: getWordCount(finalDraftText) === 0,
      fixedLocalityLeakTerms: findHitTerms(textForAssessment, FIXED_LOCALITY_LEAK_TERMS),
      evidenceLeakTerms: findHitTerms(textForAssessment, EVIDENCE_LEAK_TERMS),
      referenceExampleLiteralLeak: String(textForAssessment || "").includes("referenceExample"),
      audience: assessAudience(textForAssessment, sample.expectedAudienceMode),
      dismissalShape: assessDismissalShape(sample, textForAssessment, generationPlan, handoffSceneBundle || managedSceneBundle),
      visibleThemeIds: detectVisibleThemeIds(textForAssessment),
      pendingThemeAutoSwitched: Boolean(sample.pendingThemeCode)
        && Boolean(recommendedTheme)
        && !String(recommendedTheme).includes("disaster"),
      candidateLayerNotExecutionInput: [
        managedSceneBundle?.sourceArtifact,
        handoffSceneBundle?.sourceArtifact,
        runtimeContractSnapshot?.sceneBundle?.sourceArtifact
      ].every((sourceArtifact) => sourceArtifact !== "compiledSceneBundleCandidateLayers"),
      noFixedLocalityLeak: findHitTerms(textForAssessment, FIXED_LOCALITY_LEAK_TERMS).length === 0,
      noEvidenceLeak: findHitTerms(textForAssessment, EVIDENCE_LEAK_TERMS).length === 0,
      noEmptyBody: getWordCount(textForAssessment) > 0
    },
    diagnostics: {
      handoffThemeId,
      responsePattern: firstDraftExecution.responsePattern,
      blockedBeforeFirstDraft: managedRequestCandidate.candidateStatus !== "ready_candidate",
      blockReasons: Array.isArray(managedRequestCandidate.missingFields)
        ? managedRequestCandidate.missingFields.map((item) => item.reasonCode || item.fieldKey)
        : []
    }
  };
}

function buildCoreAnswers(summary) {
  const samples = summary.samples;
  return {
    probeTimeout: summary.probe.mappedFailureClass === "timeout",
    candidateLayerDisabled: summary.compiledCandidateLayerSnapshot.requestTimeSelectionEnabled === false
      && summary.compiledCandidateLayerSnapshot.candidateSelectionMode === "disabled",
    readyCandidateCount: samples.filter((sample) => sample.managedRequest.candidateStatus === "ready_candidate").length,
    partialCandidateCount: samples.filter((sample) => sample.managedRequest.candidateStatus === "partial_candidate").length,
    regionMissingBlockCount: samples.filter((sample) =>
      sample.managedRequest.missingFields.length > 0
      && sample.managedRequest.missingFields.every((item) => item.reasonCode === "missing_region_detail")
    ).length,
    handoffCount: samples.filter((sample) => sample.handoff.present).length,
    firstDraftInvokedCount: samples.filter((sample) => sample.firstDraft.route.providerInvoked === true).length,
    firstDraftNonEmptyCount: samples.filter((sample) => sample.firstDraft.route.nonEmptyContent).length,
    firstDraftTimeoutCount: samples.filter((sample) => sample.firstDraft.route.mappedFailureClass === "timeout").length,
    repairInvokedCount: samples.filter((sample) => sample.repair.route.providerInvoked === true).length,
    repairLegacyPathStableCount: samples.filter((sample) => sample.repair.usesLegacyPath === true).length,
    fixedLocalityLeakCount: samples.filter((sample) => sample.qualityChecks.fixedLocalityLeakTerms.length > 0).length,
    evidenceLeakCount: samples.filter((sample) => sample.qualityChecks.evidenceLeakTerms.length > 0).length,
    audienceMismatchCount: samples.filter((sample) => sample.qualityChecks.audience.audienceMismatch).length,
    emptyBodyCount: samples.filter((sample) => sample.qualityChecks.finalTextEmpty).length,
    finalNonEmptyCount: samples.filter((sample) => !sample.qualityChecks.finalTextEmpty).length,
    controlledDeliveryCount: samples.filter((sample) => sample.delivery.finalDeliveryBucket === "受控交付").length,
    notReadyCount: samples.filter((sample) => sample.delivery.finalDeliveryBucket === "暂不可交付").length,
    pendingThemeAutoSwitchedCount: samples.filter((sample) => sample.qualityChecks.pendingThemeAutoSwitched).length,
    dismissalStableCount: samples
      .filter((sample) => sample.expectedPackKind === "dismissal_1m")
      .filter((sample) => {
        const shape = sample.qualityChecks.dismissalShape;
        if (!shape) {
          return false;
        }
        return shape.singleThemeVisible && shape.tagCountAsActionPointCount && shape.actionPointCountAcceptable;
      }).length,
    dismissalSampleCount: samples.filter((sample) => sample.expectedPackKind === "dismissal_1m").length,
    weeklyHolidayReachedFirstDraftCount: samples
      .filter((sample) => ["weekly_5m", "holiday_30m"].includes(sample.expectedPackKind))
      .filter((sample) => sample.firstDraft.route.providerInvoked === true).length
  };
}

function buildProjectConclusion(summary) {
  const answers = summary.coreAnswers;
  const probe = summary.probe;

  if (!(probe.providerInvoked && probe.provider === "openai-compatible" && probe.apiUrlSummary === DEFAULT_ARK_CHAT_URL && probe.modelName === DEFAULT_SEED2_LITE_MODEL)) {
    return "Ark Chat Seed2 Lite 首稿路由未能在本轮真实探针中确认成功，当前还不能把它视为稳定默认首稿路径。";
  }

  if (answers.readyCandidateCount === 0 && answers.partialCandidateCount === summary.samples.length) {
    return "本轮 6 组真实业务样本全部停在请求准入前，统一缺少 region.provinceCode / region.cityCode，没有进入 TR first_draft；同时独立 Ark 首稿探针本轮仍是 timeout，所以当前既不能证明 Seed2 Lite 已稳定可用，也不能把业务链问题归到正文生成退化。";
  }

  if (answers.readyCandidateCount === summary.samples.length && answers.firstDraftInvokedCount === summary.samples.length && answers.firstDraftNonEmptyCount === 0) {
    return "地区身份修复后，6 组真实请求都已进入 TR first_draft，Ark Chat Seed2 Lite 的 provider、model 与路由也都对准了；但首稿在真实业务样本中仍统一 timeout，首稿非空率 0/6，所以它目前还不能算稳定可用。";
  }

  if (answers.firstDraftNonEmptyCount === 0) {
    return "Ark Chat Seed2 Lite 已完成首稿路由切换，但真实业务样本未拿到非空首稿；当前主问题不是受众错位或属地泄漏，而是业务链没有稳定进入可审正文。";
  }

  if (answers.audienceMismatchCount === 0 && answers.fixedLocalityLeakCount === 0 && answers.evidenceLeakCount === 0) {
    return "Ark Chat Seed2 Lite 首稿切换后，真实业务链路未见明显受众错位、旧属地泄漏或证据文本入正文，但 weekly_5m / holiday_30m 是否稳定仍需继续观察。";
  }

  return "Ark Chat Seed2 Lite 首稿切换后，真实业务链路未见主题漂移或旧属地回流，但仍存在正文生成或受众适配缺口，暂不建议把它视为完全稳定的默认首稿路径。";
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# 地区身份修复后 Ark 首稿真实业务复验");
  lines.push("");
  lines.push("## 总结");
  lines.push(`- 结论：${summary.projectConclusion}`);
  lines.push(`- 首稿探针：provider=\`${summary.probe.provider || "null"}\`，model=\`${summary.probe.modelName || "null"}\`，responsePattern=\`${summary.probe.responsePattern || "null"}\`，providerInvoked=\`${summary.probe.providerInvoked}\`，firstDraftNonEmpty=\`${summary.probe.firstDraftNonEmpty}\``);
  lines.push(`- 候选链开关：requestTimeSelectionEnabled=\`${summary.compiledCandidateLayerSnapshot.requestTimeSelectionEnabled}\`，candidateSelectionMode=\`${summary.compiledCandidateLayerSnapshot.candidateSelectionMode}\``);
  lines.push(`- readyCandidate：${summary.coreAnswers.readyCandidateCount}/${summary.samples.length}`);
  lines.push(`- region 缺失阻断：${summary.coreAnswers.regionMissingBlockCount}/${summary.samples.length}`);
  lines.push(`- firstDraftInvoked：${summary.coreAnswers.firstDraftInvokedCount}/${summary.samples.length}`);
  lines.push(`- firstDraftNonEmpty：${summary.coreAnswers.firstDraftNonEmptyCount}/${summary.samples.length}`);
  lines.push(`- firstDraft timeout：${summary.coreAnswers.firstDraftTimeoutCount}/${summary.samples.length}`);
  lines.push(`- repairInvoked：${summary.coreAnswers.repairInvokedCount}/${summary.samples.length}`);
  lines.push(`- repair old path stable：${summary.coreAnswers.repairLegacyPathStableCount}/${summary.samples.length}`);
  lines.push(`- final non-empty：${summary.coreAnswers.finalNonEmptyCount}/${summary.samples.length}`);
  lines.push(`- 分桶：受控交付 ${summary.coreAnswers.controlledDeliveryCount} / 暂不可交付 ${summary.coreAnswers.notReadyCount}`);
  lines.push(`- 受众错位：${summary.coreAnswers.audienceMismatchCount}/${summary.samples.length}`);
  lines.push(`- 固定属地词泄漏：${summary.coreAnswers.fixedLocalityLeakCount}/${summary.samples.length}`);
  lines.push(`- 证据文本泄漏：${summary.coreAnswers.evidenceLeakCount}/${summary.samples.length}`);
  lines.push(`- pending 主题自动切换：${summary.coreAnswers.pendingThemeAutoSwitchedCount}/${summary.samples.length}`);
  lines.push("");
  lines.push("## 样本明细");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 场景：${sample.description}`);
    lines.push(`- candidateStatus：\`${sample.managedRequest.candidateStatus}\``);
    lines.push(`- missingFields：\`${JSON.stringify(sample.managedRequest.missingFields)}\``);
    lines.push(`- recommendedTheme：\`${sample.recommendation.recommendedTheme || "null"}\``);
    lines.push(`- compiledPackKind：\`${sample.compiledRequestContext.packKind || "null"}\``);
    lines.push(`- handoff.present：\`${sample.handoff.present}\``);
    lines.push(`- firstDraft.provider：\`${sample.firstDraft.route.provider || "null"}\``);
    lines.push(`- firstDraft.model：\`${sample.firstDraft.route.modelName || "null"}\``);
    lines.push(`- firstDraft.responsePattern：\`${sample.firstDraft.route.responsePattern || "null"}\``);
    lines.push(`- firstDraft.contentLength：\`${sample.firstDraft.contentLength}\``);
    lines.push(`- repair.provider：\`${sample.repair.route.provider || "null"}\``);
    lines.push(`- repair.model：\`${sample.repair.route.modelName || "null"}\``);
    lines.push(`- repair.usesLegacyPath：\`${sample.repair.usesLegacyPath}\``);
    lines.push(`- deliveryBucket：\`${sample.delivery.finalDeliveryBucket}\``);
    lines.push(`- finalIssueTypes：\`${JSON.stringify(sample.delivery.finalIssueTypes)}\``);
    lines.push(`- audience：\`${JSON.stringify(sample.qualityChecks.audience)}\``);
    if (sample.qualityChecks.dismissalShape) {
      lines.push(`- dismissalShape：\`${JSON.stringify(sample.qualityChecks.dismissalShape)}\``);
    }
    lines.push(`- fixedLocalityLeakTerms：\`${JSON.stringify(sample.qualityChecks.fixedLocalityLeakTerms)}\``);
    lines.push(`- evidenceLeakTerms：\`${JSON.stringify(sample.qualityChecks.evidenceLeakTerms)}\``);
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
    "## task_316 / TraceWatch：地区身份修复后 Ark 首稿真实业务复验 v2",
    "",
    `- 时间：${summary.generatedAt}`,
    "- 任务口径：只做真实业务生成复验与归因，不改 PMA / TR / 前端入参 / TAD OS，不开启新候选链，不改 prompt 与规则链。",
    `- 结论：${summary.projectConclusion}`,
    `- 核心结果：首稿探针 providerInvoked=${summary.probe.providerInvoked}，responsePattern=${summary.probe.responsePattern || "null"}，firstDraftNonEmpty=${summary.probe.firstDraftNonEmpty}；业务样本 readyCandidate ${summary.coreAnswers.readyCandidateCount}/${summary.samples.length}，firstDraftNonEmpty ${summary.coreAnswers.firstDraftNonEmptyCount}/${summary.samples.length}，受众错位 ${summary.coreAnswers.audienceMismatchCount}/${summary.samples.length}，固定属地词泄漏 ${summary.coreAnswers.fixedLocalityLeakCount}/${summary.samples.length}。`,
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
  bus.lastTaskNumber = 316;
  bus.task_316 = {
    taskId: "task_316",
    title: "地区身份修复后 Ark 首稿真实业务复验 v2",
    status: "done",
    conclusion: summary.projectConclusion,
    summary: "本轮验证 task_315 修复地区身份链路后，真实请求是否已经进入 TR first_draft，以及 Ark Chat Seed2 Lite 在真实业务里是否稳定可用。",
    metrics: summary.coreAnswers,
    artifacts: [
      path.join(projectRoot, "scripts", "run-task-316-ark-seed2-real-validation-after-region-fix.js"),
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
  const probe = await runTask313ArkChatSeed2ProviderProbe();
  const samples = [];

  for (const sample of buildSamples()) {
    console.error(`[task316] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, compiledArtifacts);
    samples.push(result);
    console.error(
      `[task316] done ${sample.sampleId} candidate=${result.managedRequest.candidateStatus} firstDraft=${result.firstDraft.route.mappedFailureClass} bucket=${result.delivery.finalDeliveryBucket}`
    );
  }

  const summary = {
    taskId: "task_316",
    generatedAt: new Date().toISOString(),
    environment: {
      deliveryMode: process.env.TR_DELIVERY_MODE || "fast_candidate",
      llmProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || null,
      llmApiUrlConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL),
      llmApiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || ""),
      llmModel: process.env.SCHOOL_SAFETY_LLM_MODEL || null,
      firstDraftProvider: process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || null,
      firstDraftApiUrlConfigured: Boolean(process.env.TR_FIRST_DRAFT_MODEL_API_URL),
      firstDraftApiUrlSummary: process.env.TR_FIRST_DRAFT_MODEL_API_URL || null,
      firstDraftModel: process.env.TR_FIRST_DRAFT_MODEL_NAME || null,
      firstDraftApiKeyRedacted: redactSecret(process.env.TR_FIRST_DRAFT_MODEL_API_KEY || "")
    },
    sourceMaterialsReviewed: {
      task315Doc: path.join(projectRoot, "docs", "project-documents", "SchoolSafety-地区身份链路补齐与旧隐式兜底替代-v1-task_315-Ampere.md"),
      task314Result: path.join(projectRoot, "test-results", "task-314-ark-chat-seed2-real-validation.json"),
      task313Probe: path.join(projectRoot, "scripts", "run-task-313-ark-chat-seed2-provider-probe.js"),
      task313Test: path.join(projectRoot, "test", "task-313-ark-chat-seed2-provider.test.js"),
      llmNodeRouter: path.join(projectRoot, "modules", "tr", "llm-node-router.js"),
      orchestrator: path.join(projectRoot, "modules", "tr", "orchestrator.js"),
      llmHandoffBuilder: path.join(projectRoot, "modules", "tr", "llm-handoff-builder.js"),
      draftChecker: path.join(projectRoot, "modules", "tr", "draft-checker.js"),
      requestCompiler: path.join(projectRoot, "packs", "school-safety", "request-compiler.js"),
      requestArtifacts: path.join(projectRoot, "modules", "dpf", "school-pack-request-artifacts.js")
    },
    probe: {
      provider: probe.provider || null,
      apiUrlSummary: probe.apiUrlSummary || null,
      modelName: probe.model || null,
      providerInvoked: probe.providerInvoked ?? null,
      transportInvoked: probe.transportInvoked ?? null,
      httpStatus: probe.httpStatus ?? null,
      responsePattern: probe.responsePattern ?? null,
      contentLength: probe.contentLength ?? 0,
      firstDraftNonEmpty: Boolean(probe.firstDraftNonEmpty),
      rawFailureClass: probe.rawFailureClass ?? null,
      mappedFailureClass: probe.mappedFailureClass ?? null,
      providerErrorCategory: probe.providerErrorCategory ?? null,
      providerErrorCode: probe.providerErrorCode ?? null
    },
    compiledCandidateLayerSnapshot: buildCompiledSnapshot(compiledArtifacts),
    samples
  };

  summary.coreAnswers = buildCoreAnswers(summary);
  summary.projectConclusion = buildProjectConclusion(summary);
  summary.completionStatement = "task_316 已完成地区身份修复后的 Ark 首稿真实业务复验，可判断真实请求是否进入 TR first_draft，以及 Ark Chat Seed2 Lite 是否在真实业务里稳定可用。";

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-地区身份修复后Ark首稿真实复验-v1-task_316-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety 地区身份修复后 Ark 首稿真实业务复验 v1\n\n${markdown}`, "utf8");
  updateMemory(summary, jsonPath, mdPath, docPath);
  updateBus(summary, jsonPath, mdPath, docPath);

  process.stdout.write(`${JSON.stringify({
    taskId: summary.taskId,
    probe: summary.probe,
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
