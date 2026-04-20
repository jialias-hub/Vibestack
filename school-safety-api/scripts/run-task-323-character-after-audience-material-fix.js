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
const reportBasename = "task-323-character-after-audience-material-fix";
const task321Path = path.join(reportDir, "task-321-ark-character-real-validation.json");
const TARGET_FIRST_DRAFT_PROVIDER = "openai-compatible";
const TARGET_FIRST_DRAFT_API_URL = DEFAULT_ARK_CHAT_URL;
const TARGET_FIRST_DRAFT_MODEL = "doubao-seed-character-251128";

const FIXED_LOCALITY_LEAK_TERMS = ["杭州", "浙江", "钱塘江"];
const STUDENT_ORAL_FORBIDDEN_TERMS = ["各位家长", "家长群", "请家长", "请您", "家长要", "家长请", "家长监护", "家长看护", "家长配合"];
const PARENT_GROUP_FORBIDDEN_TERMS = ["同学们", "课堂口述", "课堂宣讲", "班会课", "口头讲"];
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

function applyTask323FirstDraftOverride(env = process.env) {
  env.TR_FIRST_DRAFT_MODEL_PROVIDER = TARGET_FIRST_DRAFT_PROVIDER;
  env.TR_FIRST_DRAFT_MODEL_API_URL = TARGET_FIRST_DRAFT_API_URL;
  env.TR_FIRST_DRAFT_MODEL_NAME = TARGET_FIRST_DRAFT_MODEL;
  return env;
}

function safeReadJson(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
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
    maxTokens: summary?.maxTokens ?? null,
    promptPayloadSizeLevel: summary?.promptPayloadSizeLevel || null,
    mappedFailureClass: summary?.mappedFailureClass || summary?.failureClass || null,
    contentLength: Number(summary?.contentLength || 0),
    lightweightFirstDraftTaskBrief: Boolean(summary?.lightweightFirstDraftTaskBrief),
    audienceMode: summary?.audienceMode || null,
    audienceSource: summary?.audienceSource || null,
    wordTarget: summary?.wordTarget ?? null
  };
}

function summarizeRouteMeta(routeMeta) {
  if (!routeMeta || typeof routeMeta !== "object") {
    return {
      providerInvoked: false,
      transportInvoked: false,
      mappedFailureClass: "missing_execution",
      httpStatus: null,
      contentLength: 0,
      nonEmptyContent: false,
      frontendTotalElapsedMs: null,
      providerElapsedMs: null,
      provider: null,
      apiUrlSummary: null,
      modelName: null,
      modelRoutingRole: null,
      responsePattern: null,
      promptStats: null,
      lightweightFirstDraftTaskBrief: false,
      stageSummaries: []
    };
  }

  const promptStats = routeMeta.promptStats || {};
  return {
    providerInvoked: routeMeta.providerInvoked ?? null,
    transportInvoked: routeMeta.transportInvoked ?? null,
    mappedFailureClass: routeMeta.mappedFailureClass || routeMeta.failureClass || null,
    rawFailureClass: routeMeta.rawFailureClass || routeMeta.failureClass || null,
    errorName: routeMeta.errorName || null,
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
      || routeMeta.stageSummaries?.find((item) => item?.responseStructureSummary?.responsePattern)?.responseStructureSummary?.responsePattern
      || null,
    coercedDraftOutput: Boolean(routeMeta.coercedDraftOutput),
    parseStrategy: routeMeta.parseStrategy || null,
    promptStats: {
      mode: promptStats.mode || null,
      stageId: promptStats.stageId || null,
      promptPayloadLength: Number(promptStats.promptPayloadLength || 0),
      promptPayloadSizeLevel: promptStats.promptPayloadSizeLevel || null,
      userPromptLength: Number(promptStats.userPromptLength || 0),
      userPromptSizeLevel: promptStats.userPromptSizeLevel || null,
      messageContentLength: Number(promptStats.messageContentLength || 0),
      lightweightFirstDraftTaskBrief: Boolean(promptStats.lightweightFirstDraftTaskBrief),
      audienceMode: promptStats.audienceMode || null,
      audienceSource: promptStats.audienceSource || null,
      wordTarget: promptStats.wordTarget ?? null,
      taskBriefSchemaVersion: promptStats.taskBriefSchemaVersion || null
    },
    lightweightFirstDraftTaskBrief: Boolean(promptStats.lightweightFirstDraftTaskBrief),
    stageSummaries: Array.isArray(routeMeta.stageSummaries) ? routeMeta.stageSummaries.map(summarizeStageRoute) : []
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
      sampleId: "S323_A",
      baselineSampleId: "S321_A",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "traffic_safety",
      description: "dismissal_1m + student_oral + 交通安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task323_a_traffic_student_oral",
        scene: "放学前给同学们口头讲一条交通安全提醒，重点是校门口、路口和过马路。",
        appellation: "同学们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S323_B",
      baselineSampleId: "S321_B",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "anti_drowning",
      description: "dismissal_1m + parent_group + 防溺水",
      input: buildStructuredInput({
        ...base,
        requestId: "task323_b_drowning_parent_group",
        scene: "放学前给家长群发一条防溺水提醒，重点是不私自去河边、水边和池塘玩。",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S323_C",
      baselineSampleId: "S321_C",
      expectedPackKind: "weekly_5m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "fire_emergency_safety",
      description: "weekly_5m + student_oral + 消防安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task323_c_fire_student_oral",
        scene: "本周班会给同学们讲一条消防安全周提醒，回顾本周教室用电和周末居家火源风险。",
        appellation: "同学们",
        tagCount: 5,
        contentLenth: 500,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S323_D",
      baselineSampleId: "S321_D",
      expectedPackKind: "weekly_5m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "home_safety",
      description: "weekly_5m + parent_group + 居家安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task323_d_home_parent_group",
        scene: "给家长群发一条居家安全周提醒，顺一下本周和周末孩子在家用电、门窗和陌生人风险。",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S323_E",
      baselineSampleId: "S321_E",
      expectedPackKind: "holiday_30m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "anti_drowning",
      description: "holiday_30m + parent_group + 防溺水",
      input: buildStructuredInput({
        ...base,
        datetime: "2026年04月30日",
        requestId: "task323_e_holiday_drowning_parent_group",
        scene: "假前给家长群发一段防溺水长提醒，讲清假期水边活动、同伴相约和家长看护责任。",
        appellation: "家长们",
        tagCount: 7,
        contentLenth: 1000,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S323_F",
      baselineSampleId: "S321_F",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "disaster_prevention",
      pendingThemeCode: "T07",
      description: "dismissal_1m + student_oral + 防灾减灾 pending 场景",
      input: buildStructuredInput({
        ...base,
        requestId: "task323_f_pending_disaster_student_oral",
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

function collectMaterialText(handoffRecord) {
  const handoff = handoffRecord?.handoff || {};
  const selectedTemplate = handoff.pack_authoring_prompt?.selectedTemplate || {};
  const businessPromptAsset = selectedTemplate.businessPromptAsset || {};
  const packExpressionContract = handoff.expression_preferences?.packExpressionContract || {};
  const runtimeExecutionPlan = handoff.expression_preferences?.runtimeExecutionPlan || {};
  const generationPlan = runtimeExecutionPlan.generationPlan || {};
  const sceneBundle = handoff.context_brief?.sceneBundle
    || handoff.expression_preferences?.contractRuntimeSnapshot?.sceneBundle
    || {};

  const promptLines = Array.isArray(selectedTemplate.promptLines) ? selectedTemplate.promptLines : [];
  const assetPromptLines = Array.isArray(businessPromptAsset.promptLines) ? businessPromptAsset.promptLines : [];
  const positiveExamples = Array.isArray(packExpressionContract.positiveExamples)
    ? packExpressionContract.positiveExamples
    : [];
  const styleReferences = [
    generationPlan.styleReference,
    sceneBundle.styleReference,
    packExpressionContract.styleReference
  ].filter(Boolean);

  return {
    promptLines,
    assetPromptLines,
    positiveExamples,
    styleReferences,
    promptLinesText: promptLines.filter(Boolean).join("\n"),
    assetPromptLinesText: assetPromptLines.filter(Boolean).join("\n"),
    positiveExamplesText: positiveExamples.filter(Boolean).join("\n"),
    styleReferencesText: styleReferences.filter(Boolean).join("\n")
  };
}

function assessAudienceMaterialIsolation(expectedAudienceMode, materialText) {
  const combinedText = [
    materialText.promptLinesText,
    materialText.assetPromptLinesText,
    materialText.positiveExamplesText,
    materialText.styleReferencesText
  ].filter(Boolean).join("\n");
  const forbiddenTerms = expectedAudienceMode === "student_oral"
    ? STUDENT_ORAL_FORBIDDEN_TERMS
    : PARENT_GROUP_FORBIDDEN_TERMS;
  const forbiddenHits = findHitTerms(combinedText, forbiddenTerms);
  return {
    expectedAudienceMode,
    promptLinesForbiddenHits: findHitTerms(materialText.promptLinesText, forbiddenTerms),
    assetPromptLinesForbiddenHits: findHitTerms(materialText.assetPromptLinesText, forbiddenTerms),
    positiveExamplesForbiddenHits: findHitTerms(materialText.positiveExamplesText, forbiddenTerms),
    styleReferencesForbiddenHits: findHitTerms(materialText.styleReferencesText, forbiddenTerms),
    forbiddenHits,
    isolationPassed: forbiddenHits.length === 0
  };
}

function assessFirstDraftAudienceContamination(expectedAudienceMode, firstDraftText) {
  const forbiddenTerms = expectedAudienceMode === "student_oral"
    ? STUDENT_ORAL_FORBIDDEN_TERMS
    : PARENT_GROUP_FORBIDDEN_TERMS;
  const forbiddenHits = findHitTerms(firstDraftText, forbiddenTerms);
  return {
    expectedAudienceMode,
    forbiddenHits,
    contaminationDetected: forbiddenHits.length > 0
  };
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

function assessTitle(text) {
  const firstLine = String(text || "").split(/\r?\n/).map((item) => item.trim()).find(Boolean) || "";
  return {
    firstLine,
    hasBraceTitle: /^\{[^{}]{1,15}\}$/.test(firstLine),
    titleLengthOk: firstLine.replace(/[{}]/g, "").length <= 15
  };
}

function assessOffTopic(sample, text) {
  const visibleThemeIds = detectVisibleThemeIds(text);
  const expectedVisible = visibleThemeIds.includes(sample.expectedTheme);
  const unexpectedVisible = visibleThemeIds.filter((item) => item !== sample.expectedTheme && item !== "weather_safety");
  return {
    visibleThemeIds,
    expectedVisible,
    unexpectedVisible,
    offTopicLikely: Boolean(text) && !expectedVisible && sample.expectedTheme !== "disaster_prevention"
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

function expectedFirstDraftRoute(firstDraftRoute) {
  return Boolean(
    firstDraftRoute?.provider === TARGET_FIRST_DRAFT_PROVIDER
    && firstDraftRoute?.apiUrlSummary === TARGET_FIRST_DRAFT_API_URL
    && firstDraftRoute?.modelName === TARGET_FIRST_DRAFT_MODEL
  );
}

function repairUsesLegacyPath(repairRoute) {
  if (!repairRoute || !repairRoute.provider) {
    return null;
  }
  return !(
    repairRoute.provider === TARGET_FIRST_DRAFT_PROVIDER
    && repairRoute.apiUrlSummary === TARGET_FIRST_DRAFT_API_URL
    && repairRoute.modelName === TARGET_FIRST_DRAFT_MODEL
  );
}

function buildBaselineMap(task321) {
  const map = new Map();
  for (const sample of task321?.samples || []) {
    map.set(sample.sampleId, sample);
  }
  return map;
}

function compareWithBaseline(sample, baselineMap) {
  const baseline = baselineMap.get(sample.baselineSampleId);
  if (!baseline) {
    return null;
  }
  const currentFirst = sample.firstDraft.route;
  const baselineFirst = baseline.firstDraft?.route || {};
  const baselineForbiddenHits = baseline.qualityChecks?.firstDraftAudienceContamination?.forbiddenHits
    || assessFirstDraftAudienceContamination(sample.expectedAudienceMode, baseline.firstDraft?.text || "").forbiddenHits;
  const currentTimeout = currentFirst.mappedFailureClass === "timeout";
  const baselineTimeout = baselineFirst.mappedFailureClass === "timeout";
  return {
    baselineSampleId: sample.baselineSampleId,
    task321FirstDraftNonEmpty: Boolean(baselineFirst.nonEmptyContent),
    task323FirstDraftNonEmpty: Boolean(currentFirst.nonEmptyContent),
    firstDraftNonEmptyImproved: !baselineFirst.nonEmptyContent && currentFirst.nonEmptyContent,
    task321Timeout: baselineTimeout,
    task323Timeout: currentTimeout,
    timeoutImproved: baselineTimeout && !currentTimeout,
    task321ProviderElapsedMs: baselineFirst.providerElapsedMs ?? null,
    task323ProviderElapsedMs: currentFirst.providerElapsedMs ?? null,
    task321AudienceMismatch: Boolean(baseline.qualityChecks?.audience?.audienceMismatch),
    task323AudienceMismatch: Boolean(sample.qualityChecks?.audience?.audienceMismatch),
    audienceImproved: Boolean(baseline.qualityChecks?.audience?.audienceMismatch) && !sample.qualityChecks?.audience?.audienceMismatch,
    task321PromptAudienceMode: baseline.firstDraft?.route?.promptStats?.audienceMode || null,
    task323PromptAudienceMode: sample.firstDraft?.route?.promptStats?.audienceMode || null,
    promptAudienceImproved: baseline.firstDraft?.route?.promptStats?.audienceMode !== sample.expectedAudienceMode
      && sample.firstDraft?.route?.promptStats?.audienceMode === sample.expectedAudienceMode,
    task321FirstDraftForbiddenHits: baselineForbiddenHits,
    task323FirstDraftForbiddenHits: sample.qualityChecks?.firstDraftAudienceContamination?.forbiddenHits || null,
    firstDraftAudienceContaminationImproved: Array.isArray(baselineForbiddenHits)
      && baselineForbiddenHits.length > 0
      && sample.qualityChecks?.firstDraftAudienceContamination?.forbiddenHits?.length === 0,
    task321Bucket: baseline.delivery?.finalDeliveryBucket || null,
    task323Bucket: sample.delivery?.finalDeliveryBucket || null,
    bucketImproved: baseline.delivery?.finalDeliveryBucket !== "受控交付" && sample.delivery?.finalDeliveryBucket === "受控交付"
  };
}

async function runSample(sample, dependencies, compiledArtifacts, baselineMap) {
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
  const materialText = collectMaterialText(handoffRecord);

  const result = {
    sampleId: sample.sampleId,
    baselineSampleId: sample.baselineSampleId,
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
      sceneBundle: handoffSceneBundle,
      audienceMaterial: {
        promptLines: materialText.promptLines,
        businessPromptAssetPromptLines: materialText.assetPromptLines,
        positiveExamples: materialText.positiveExamples,
        styleReferences: materialText.styleReferences,
        isolation: assessAudienceMaterialIsolation(sample.expectedAudienceMode, materialText)
      }
    },
    firstDraft: {
      route: firstDraftExecution,
      draftCheck: firstDraftCheck,
      text: firstDraftText,
      contentLength: firstDraftExecution.contentLength,
      routeMatchesArkCharacter: expectedFirstDraftRoute(firstDraftExecution),
      lightweightTaskBriefUsed: Boolean(firstDraftExecution.lightweightFirstDraftTaskBrief)
        || firstDraftExecution.stageSummaries.some((item) => item.lightweightFirstDraftTaskBrief)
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
    qualityChecks: {
      hasGeneratedText: getWordCount(textForAssessment) > 0,
      finalTextEmpty: getWordCount(finalDraftText) === 0,
      title: assessTitle(textForAssessment),
      offTopic: assessOffTopic(sample, textForAssessment),
      fixedLocalityLeakTerms: findHitTerms(textForAssessment, FIXED_LOCALITY_LEAK_TERMS),
      evidenceLeakTerms: findHitTerms(textForAssessment, EVIDENCE_LEAK_TERMS),
      referenceExampleLiteralLeak: String(textForAssessment || "").includes("referenceExample"),
      audience: assessAudience(textForAssessment, sample.expectedAudienceMode),
      firstDraftAudienceContamination: assessFirstDraftAudienceContamination(sample.expectedAudienceMode, firstDraftText),
      finalAudienceContamination: assessFirstDraftAudienceContamination(sample.expectedAudienceMode, textForAssessment),
      promptAudienceMode: firstDraftExecution.promptStats?.audienceMode || null,
      promptAudienceSource: firstDraftExecution.promptStats?.audienceSource || null,
      promptAudienceModeMatches: (firstDraftExecution.promptStats?.audienceMode || null) === sample.expectedAudienceMode,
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
  result.task321Comparison = compareWithBaseline(result, baselineMap);
  return result;
}

function buildLatencyDistribution(samples) {
  return samples.map((sample) => ({
    sampleId: sample.sampleId,
    description: sample.description,
    firstDraftProviderElapsedMs: sample.firstDraft.route.providerElapsedMs,
    firstDraftFrontendElapsedMs: sample.firstDraft.route.frontendTotalElapsedMs,
    firstDraftMappedFailureClass: sample.firstDraft.route.mappedFailureClass,
    firstDraftNonEmpty: sample.firstDraft.route.nonEmptyContent,
    stages: sample.firstDraft.route.stageSummaries.map((stage) => ({
      stageId: stage.stageId,
      mode: stage.mode,
      elapsedMs: stage.elapsedMs,
      timeoutMs: stage.timeoutMs,
      contentLength: stage.contentLength,
      mappedFailureClass: stage.mappedFailureClass
    }))
  }));
}

function buildCoreAnswers(summary) {
  const samples = summary.samples;
  const firstDraftTimeoutSamples = samples.filter((sample) => sample.firstDraft.route.mappedFailureClass === "timeout");
  const firstDraftNonEmptySamples = samples.filter((sample) => sample.firstDraft.route.nonEmptyContent);
  const baselineComparisons = samples.map((sample) => sample.task321Comparison).filter(Boolean);
  return {
    candidateLayerDisabled: summary.compiledCandidateLayerSnapshot.requestTimeSelectionEnabled === false
      && summary.compiledCandidateLayerSnapshot.candidateSelectionMode === "disabled",
    readyCandidateCount: samples.filter((sample) => sample.managedRequest.candidateStatus === "ready_candidate").length,
    handoffCount: samples.filter((sample) => sample.handoff.present).length,
    firstDraftInvokedCount: samples.filter((sample) => sample.firstDraft.route.providerInvoked === true).length,
    firstDraftRouteMatchedCount: samples.filter((sample) => sample.firstDraft.routeMatchesArkCharacter || sample.firstDraft.route.routeMatchesArkCharacter).length,
    firstDraftLightweightTaskBriefCount: samples.filter((sample) => sample.firstDraft.lightweightTaskBriefUsed).length,
    firstDraftNonEmptyCount: firstDraftNonEmptySamples.length,
    firstDraftTimeoutCount: firstDraftTimeoutSamples.length,
    firstDraftTimeoutSampleIds: firstDraftTimeoutSamples.map((sample) => sample.sampleId),
    firstDraftNonEmptySampleIds: firstDraftNonEmptySamples.map((sample) => sample.sampleId),
    timeoutImprovedVsTask321Count: baselineComparisons.filter((item) => item.timeoutImproved).length,
    nonEmptyImprovedVsTask321Count: baselineComparisons.filter((item) => item.firstDraftNonEmptyImproved).length,
    audienceImprovedVsTask321Count: baselineComparisons.filter((item) => item.audienceImproved).length,
    promptAudienceImprovedVsTask321Count: baselineComparisons.filter((item) => item.promptAudienceImproved).length,
    firstDraftAudienceContaminationImprovedVsTask321Count: baselineComparisons.filter((item) => item.firstDraftAudienceContaminationImproved).length,
    bucketImprovedVsTask321Count: baselineComparisons.filter((item) => item.bucketImproved).length,
    repairInvokedCount: samples.filter((sample) => sample.repair.route.providerInvoked === true).length,
    repairLegacyPathStableCount: samples.filter((sample) => sample.repair.usesLegacyPath === true).length,
    fixedLocalityLeakCount: samples.filter((sample) => sample.qualityChecks.fixedLocalityLeakTerms.length > 0).length,
    evidenceLeakCount: samples.filter((sample) => sample.qualityChecks.evidenceLeakTerms.length > 0).length,
    audienceMismatchCount: samples.filter((sample) => sample.qualityChecks.audience.audienceMismatch).length,
    promptAudienceModeMismatchCount: samples.filter((sample) => !sample.qualityChecks.promptAudienceModeMatches).length,
    firstDraftAudienceContaminationCount: samples.filter((sample) => sample.qualityChecks.firstDraftAudienceContamination.contaminationDetected).length,
    finalAudienceContaminationCount: samples.filter((sample) => sample.qualityChecks.finalAudienceContamination.contaminationDetected).length,
    audienceMaterialIsolationFailureCount: samples.filter((sample) => !sample.handoff.audienceMaterial.isolation.isolationPassed).length,
    studentOralFirstDraftContaminationCount: samples
      .filter((sample) => sample.expectedAudienceMode === "student_oral")
      .filter((sample) => sample.qualityChecks.firstDraftAudienceContamination.contaminationDetected).length,
    parentGroupFirstDraftContaminationCount: samples
      .filter((sample) => sample.expectedAudienceMode === "parent_group")
      .filter((sample) => sample.qualityChecks.firstDraftAudienceContamination.contaminationDetected).length,
    parentGroupPromptAudienceCorrectCount: samples
      .filter((sample) => sample.expectedAudienceMode === "parent_group")
      .filter((sample) => sample.qualityChecks.promptAudienceModeMatches).length,
    offTopicLikelyCount: samples.filter((sample) => sample.qualityChecks.offTopic.offTopicLikely).length,
    emptyBodyCount: samples.filter((sample) => sample.qualityChecks.finalTextEmpty).length,
    finalNonEmptyCount: samples.filter((sample) => !sample.qualityChecks.finalTextEmpty).length,
    controlledDeliveryCount: samples.filter((sample) => sample.delivery.finalDeliveryBucket === "受控交付").length,
    directDeliveryCount: samples.filter((sample) => sample.delivery.finalDeliveryBucket === "可直接交付").length,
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
    weeklyNonEmptyCount: samples.filter((sample) => sample.expectedPackKind === "weekly_5m" && sample.firstDraft.route.nonEmptyContent).length,
    holidayNonEmptyCount: samples.filter((sample) => sample.expectedPackKind === "holiday_30m" && sample.firstDraft.route.nonEmptyContent).length
  };
}

function buildProjectConclusion(summary) {
  const answers = summary.coreAnswers;
  if (!answers.candidateLayerDisabled) {
    return "新 scene bundle 候选链未保持关闭，本轮不能作为受控真实复验结论。";
  }
  if (answers.readyCandidateCount !== summary.samples.length || answers.handoffCount !== summary.samples.length) {
    return "Ark Character 对照样本仍未全部进入 TR first_draft，当前应先追请求准入或 handoff 缺口。";
  }
  if (answers.firstDraftInvokedCount !== summary.samples.length) {
    return "仍有样本没有真正调用 Ark Character first_draft，当前不能判断模型可用性。";
  }
  if (answers.firstDraftNonEmptyCount === 0) {
    if (answers.nonEmptyImprovedVsTask321Count > 0 || answers.timeoutImprovedVsTask321Count > 0) {
      return "Ark Character 在真实链路里带来了局部改善，但整体首稿非空率仍不足，当前还不能替代 Seed2 Lite 作为实时默认模型。";
    }
    return "Ark Character 在真实链路里的首稿非空率仍为 0，相比 Seed2 Lite 没有实质恢复，当前不能作为实时首稿默认模型。";
  }
  if (answers.firstDraftNonEmptyCount === summary.samples.length && answers.firstDraftTimeoutCount === 0 && answers.firstDraftAudienceContaminationCount === 0 && answers.audienceMaterialIsolationFailureCount === 0) {
    if (answers.notReadyCount > answers.controlledDeliveryCount + answers.directDeliveryCount) {
      return "task_322 的受众素材隔离已在真实链路生效，Character 首稿非空优势保持；当前主要问题已转向 repair、draft-check 与主题标题规范。";
    }
    return "task_322 的受众素材隔离已在真实链路生效，Character 首稿非空优势保持，当前可以继续作为首稿候选进入下一轮交付质量评估。";
  }
  if (answers.firstDraftNonEmptyCount > 0 && answers.firstDraftTimeoutCount > 0) {
    return "Ark Character 已带来部分首稿恢复，但 timeout 仍未消失；它最多只适合作为 dismissal_1m 的候选模型，不能直接替代 Seed2 Lite 做全位形实时默认。";
  }
  if (answers.audienceMismatchCount > 0 || answers.offTopicLikelyCount > 0 || answers.promptAudienceModeMismatchCount > 0 || answers.firstDraftAudienceContaminationCount > 0 || answers.audienceMaterialIsolationFailureCount > 0) {
    return "Character 首稿非空优势保持，但受众素材或正文口径仍未完全隔离，需要继续回给 Ampere 调整素材选择和生成任务书。";
  }
  return "Ark Character 在真实链路里比 Seed2 Lite 更稳定地拿到了非空首稿，当前可以进入 dismissal_1m 受控默认路径评估，但仍需继续观察 5m / 30m。";
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# 受众素材隔离后 Character 首稿真实复验");
  lines.push("");
  lines.push("## 总结");
  lines.push(`- 结论：${summary.projectConclusion}`);
  lines.push(`- 候选链开关：requestTimeSelectionEnabled=\`${summary.compiledCandidateLayerSnapshot.requestTimeSelectionEnabled}\`，candidateSelectionMode=\`${summary.compiledCandidateLayerSnapshot.candidateSelectionMode}\``);
  lines.push(`- readyCandidate：${summary.coreAnswers.readyCandidateCount}/${summary.samples.length}`);
  lines.push(`- handoff：${summary.coreAnswers.handoffCount}/${summary.samples.length}`);
  lines.push(`- firstDraftInvoked：${summary.coreAnswers.firstDraftInvokedCount}/${summary.samples.length}`);
  lines.push(`- lightweightTaskBrief：${summary.coreAnswers.firstDraftLightweightTaskBriefCount}/${summary.samples.length}`);
  lines.push(`- firstDraftNonEmpty：${summary.coreAnswers.firstDraftNonEmptyCount}/${summary.samples.length}`);
  lines.push(`- firstDraft timeout：${summary.coreAnswers.firstDraftTimeoutCount}/${summary.samples.length}`);
  lines.push(`- 相比 task_321 timeout 改善：${summary.coreAnswers.timeoutImprovedVsTask321Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_321 首稿非空改善：${summary.coreAnswers.nonEmptyImprovedVsTask321Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_321 首稿受众污染改善：${summary.coreAnswers.firstDraftAudienceContaminationImprovedVsTask321Count}/${summary.samples.length}`);
  lines.push(`- 受众错位：${summary.coreAnswers.audienceMismatchCount}/${summary.samples.length}`);
  lines.push(`- prompt audience 不匹配：${summary.coreAnswers.promptAudienceModeMismatchCount}/${summary.samples.length}`);
  lines.push(`- 首稿受众污染：${summary.coreAnswers.firstDraftAudienceContaminationCount}/${summary.samples.length}`);
  lines.push(`- 受众素材隔离失败：${summary.coreAnswers.audienceMaterialIsolationFailureCount}/${summary.samples.length}`);
  lines.push(`- 偏题疑似：${summary.coreAnswers.offTopicLikelyCount}/${summary.samples.length}`);
  lines.push(`- 固定属地词泄漏：${summary.coreAnswers.fixedLocalityLeakCount}/${summary.samples.length}`);
  lines.push(`- 证据文本泄漏：${summary.coreAnswers.evidenceLeakCount}/${summary.samples.length}`);
  lines.push(`- pending 主题自动切换：${summary.coreAnswers.pendingThemeAutoSwitchedCount}/${summary.samples.length}`);
  lines.push(`- 分桶：可直接交付 ${summary.coreAnswers.directDeliveryCount} / 受控交付 ${summary.coreAnswers.controlledDeliveryCount} / 暂不可交付 ${summary.coreAnswers.notReadyCount}`);
  lines.push("");
  lines.push("## 耗时分布");
  for (const item of summary.latencyDistribution) {
    lines.push(`- ${item.sampleId}：nonEmpty=\`${item.firstDraftNonEmpty}\`，failure=\`${item.firstDraftMappedFailureClass || "null"}\`，providerElapsedMs=\`${item.firstDraftProviderElapsedMs}\`，stages=\`${JSON.stringify(item.stages)}\``);
  }
  lines.push("");
  lines.push("## 样本明细");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 场景：${sample.description}`);
    lines.push(`- candidateStatus：\`${sample.managedRequest.candidateStatus}\``);
    lines.push(`- recommendedTheme：\`${sample.recommendation.recommendedTheme || "null"}\``);
    lines.push(`- compiledPackKind：\`${sample.compiledRequestContext.packKind || "null"}\``);
    lines.push(`- firstDraft.provider：\`${sample.firstDraft.route.provider || "null"}\``);
    lines.push(`- firstDraft.model：\`${sample.firstDraft.route.modelName || "null"}\``);
    lines.push(`- firstDraft.responsePattern：\`${sample.firstDraft.route.responsePattern || "null"}\``);
    lines.push(`- firstDraft.lightweightTaskBriefUsed：\`${sample.firstDraft.lightweightTaskBriefUsed}\``);
    lines.push(`- firstDraft.contentLength：\`${sample.firstDraft.contentLength}\``);
    lines.push(`- firstDraft.providerElapsedMs：\`${sample.firstDraft.route.providerElapsedMs}\``);
    lines.push(`- firstDraft.mappedFailureClass：\`${sample.firstDraft.route.mappedFailureClass || "null"}\``);
    lines.push(`- firstDraft.promptStats：\`${JSON.stringify(sample.firstDraft.route.promptStats)}\``);
    lines.push(`- promptAudienceMode：\`${sample.qualityChecks.promptAudienceMode || "null"}\``);
    lines.push(`- promptAudienceSource：\`${sample.qualityChecks.promptAudienceSource || "null"}\``);
    lines.push(`- promptAudienceModeMatches：\`${sample.qualityChecks.promptAudienceModeMatches}\``);
    lines.push(`- firstDraftAudienceContamination：\`${JSON.stringify(sample.qualityChecks.firstDraftAudienceContamination)}\``);
    lines.push(`- audienceMaterialIsolation：\`${JSON.stringify(sample.handoff.audienceMaterial.isolation)}\``);
    lines.push(`- task321Comparison：\`${JSON.stringify(sample.task321Comparison)}\``);
    lines.push(`- deliveryBucket：\`${sample.delivery.finalDeliveryBucket}\``);
    lines.push(`- finalSource：\`${sample.delivery.finalSource || "null"}\``);
    lines.push(`- finalIssueTypes：\`${JSON.stringify(sample.delivery.finalIssueTypes)}\``);
    lines.push(`- titleCheck：\`${JSON.stringify(sample.qualityChecks.title)}\``);
    lines.push(`- audience：\`${JSON.stringify(sample.qualityChecks.audience)}\``);
    lines.push(`- offTopic：\`${JSON.stringify(sample.qualityChecks.offTopic)}\``);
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
    "## task_323 / TraceWatch：受众素材隔离后 Character 首稿真实复验 v1",
    "",
    `- 时间：${summary.generatedAt}`,
    "- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改 prompt 或业务规则，保持 Character first_draft 对照配置。",
    `- 结论：${summary.projectConclusion}`,
    `- 核心结果：readyCandidate ${summary.coreAnswers.readyCandidateCount}/${summary.samples.length}，firstDraftInvoked ${summary.coreAnswers.firstDraftInvokedCount}/${summary.samples.length}，firstDraftNonEmpty ${summary.coreAnswers.firstDraftNonEmptyCount}/${summary.samples.length}，firstDraftTimeout ${summary.coreAnswers.firstDraftTimeoutCount}/${summary.samples.length}，首稿受众污染 ${summary.coreAnswers.firstDraftAudienceContaminationCount}/${summary.samples.length}，受众素材隔离失败 ${summary.coreAnswers.audienceMaterialIsolationFailureCount}/${summary.samples.length}，prompt audience 不匹配 ${summary.coreAnswers.promptAudienceModeMismatchCount}/${summary.samples.length}，固定属地词泄漏 ${summary.coreAnswers.fixedLocalityLeakCount}/${summary.samples.length}。`,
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
  bus.lastTaskNumber = 323;
  bus.task_323 = {
    taskId: "task_323",
    title: "受众素材隔离后 Character 首稿真实复验 v1",
    status: "done",
    conclusion: summary.projectConclusion,
    summary: "复验 task_322 后 Character 首稿真实生成，验证受众素材隔离、首稿非空能力、repair 阶段问题和泄漏风险。",
    metrics: summary.coreAnswers,
    artifacts: [
      path.join(projectRoot, "scripts", "run-task-323-character-after-audience-material-fix.js"),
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
  applyTask323FirstDraftOverride(process.env);
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const compiledArtifacts = compileSchoolPackRequestArtifacts();
  const task321 = safeReadJson(task321Path, {});
  const baselineMap = buildBaselineMap(task321);
  const probe = await runTask313ArkChatSeed2ProviderProbe({ env: process.env });
  const samples = [];

  for (const sample of buildSamples()) {
    console.error(`[task323] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, compiledArtifacts, baselineMap);
    samples.push(result);
    console.error(
      `[task323] done ${sample.sampleId} candidate=${result.managedRequest.candidateStatus} firstDraft=${result.firstDraft.route.mappedFailureClass || "ok"} nonEmpty=${result.firstDraft.route.nonEmptyContent} bucket=${result.delivery.finalDeliveryBucket}`
    );
  }

  const summary = {
    taskId: "task_323",
    generatedAt: new Date().toISOString(),
    environment: {
      deliveryMode: process.env.TR_DELIVERY_MODE || "fast_candidate",
      llmProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || null,
      llmApiUrlConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL),
      llmApiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || ""),
      llmModel: process.env.SCHOOL_SAFETY_LLM_MODEL || null,
      firstDraftProvider: process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || "routing_profile_default",
      firstDraftApiUrlConfigured: Boolean(process.env.TR_FIRST_DRAFT_MODEL_API_URL),
      firstDraftApiUrlSummary: process.env.TR_FIRST_DRAFT_MODEL_API_URL || TARGET_FIRST_DRAFT_API_URL,
      firstDraftModel: process.env.TR_FIRST_DRAFT_MODEL_NAME || TARGET_FIRST_DRAFT_MODEL,
      firstDraftApiKeyRedacted: redactSecret(process.env.TR_FIRST_DRAFT_MODEL_API_KEY || process.env.SCHOOL_SAFETY_LLM_API_KEY || "")
    },
    sourceMaterialsReviewed: {
      task314Doc: path.join(projectRoot, "docs", "project-documents", "SchoolSafety-ArkChatSeed2Lite切换后真实业务生成复验-v1-task_314-TraceWatch.md"),
      task316Result: path.join(projectRoot, "test-results", "task-316-ark-seed2-real-validation-after-region-fix.json"),
      task321Result: task321Path,
      task322Memory: memoryPath,
      task322Bus: busPath,
      audienceMaterialPolicy: path.join(projectRoot, "packs", "school-safety", "runtime", "audience-material-policy.js"),
      llmNodeRouter: path.join(projectRoot, "modules", "tr", "llm-node-router.js"),
      llmHandoffBuilder: path.join(projectRoot, "modules", "tr", "llm-handoff-builder.js"),
      task322Test: path.join(projectRoot, "test", "task-322-first-draft-audience-material-isolation.test.js")
    },
    task321Baseline: {
      present: Boolean(task321?.samples?.length),
      coreAnswers: task321?.coreAnswers || null,
      projectConclusion: task321?.projectConclusion || null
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

  summary.latencyDistribution = buildLatencyDistribution(samples);
  summary.coreAnswers = buildCoreAnswers(summary);
  summary.projectConclusion = buildProjectConclusion(summary);
  summary.completionStatement = "task_323 已完成受众素材隔离后 Character 首稿真实复验，可判断 student_oral 家长群素材污染是否真实改善，以及 Character 首稿非空优势是否保持。";

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-受众素材隔离后Character首稿真实复验-v1-task_323-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety 受众素材隔离后 Character 首稿真实复验 v1\n\n${markdown}`, "utf8");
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
