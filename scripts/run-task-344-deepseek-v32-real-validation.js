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
const reportBasename = "task-344-deepseek-v32-real-validation";
const task342Path = path.join(reportDir, "task-342-dismissal-structured-plan-bridge-real-validation.json");
const TARGET_FIRST_DRAFT_PROVIDER = process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || "openai-compatible";
const TARGET_FIRST_DRAFT_API_URL = process.env.TR_FIRST_DRAFT_MODEL_API_URL || DEFAULT_ARK_CHAT_URL;
const TARGET_FIRST_DRAFT_MODEL = process.env.TR_FIRST_DRAFT_MODEL_NAME || "deepseek-v3.2";
const TARGET_REPAIR_PROVIDER = process.env.TR_REPAIR_MODEL_PROVIDER || "openai-compatible";
const TARGET_REPAIR_API_URL = process.env.TR_REPAIR_MODEL_API_URL || DEFAULT_ARK_CHAT_URL;
const TARGET_REPAIR_MODEL = process.env.TR_REPAIR_MODEL_NAME || "deepseek-v3.2";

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

function applyTask344RouteOverride(env = process.env) {
  env.TR_FIRST_DRAFT_MODEL_PROVIDER = TARGET_FIRST_DRAFT_PROVIDER;
  env.TR_FIRST_DRAFT_MODEL_API_URL = TARGET_FIRST_DRAFT_API_URL;
  env.TR_FIRST_DRAFT_MODEL_NAME = TARGET_FIRST_DRAFT_MODEL;
  env.TR_REPAIR_MODEL_PROVIDER = TARGET_REPAIR_PROVIDER;
  env.TR_REPAIR_MODEL_API_URL = TARGET_REPAIR_API_URL;
  env.TR_REPAIR_MODEL_NAME = TARGET_REPAIR_MODEL;
  if (!env.TR_FIRST_DRAFT_MODEL_API_KEY) {
    env.TR_FIRST_DRAFT_MODEL_API_KEY = env.ARK_API_KEY || env.SCHOOL_SAFETY_LLM_API_KEY || "";
  }
  env.TR_FIRST_DRAFT_MODEL_AUTH_MODE = "bearer";
  if (!env.TR_REPAIR_MODEL_API_KEY) {
    env.TR_REPAIR_MODEL_API_KEY = env.ARK_API_KEY || env.SCHOOL_SAFETY_LLM_API_KEY || "";
  }
  env.TR_REPAIR_MODEL_AUTH_MODE = "bearer";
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
    promptContractVersion: summary?.promptContractVersion || null,
    lockedContract: summary?.lockedContract || null,
    filteredTemplateSnapshotUsed: Boolean(summary?.filteredTemplateSnapshotUsed),
    referenceOnlyPresent: Boolean(summary?.referenceOnlyPresent),
    audienceSwitchGuard: summary?.audienceSwitchGuard || null,
    audienceModeMissing: Boolean(summary?.audienceModeMissing),
    audienceFallbackUsed: Boolean(summary?.audienceFallbackUsed),
    audienceMaterialDiagnostic: summary?.audienceMaterialDiagnostic || null,
    parentFacingTokenHitsInFirstDraftPrompt: Array.isArray(summary?.parentFacingTokenHitsInFirstDraftPrompt)
      ? summary.parentFacingTokenHitsInFirstDraftPrompt
      : [],
    parentFacingTokenHitsInRepairPrompt: Array.isArray(summary?.parentFacingTokenHitsInRepairPrompt)
      ? summary.parentFacingTokenHitsInRepairPrompt
      : [],
    parentFacingTokenHitPaths: Array.isArray(summary?.parentFacingTokenHitPaths) ? summary.parentFacingTokenHitPaths : [],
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
      promptContractVersion: promptStats.promptContractVersion || null,
      lockedContract: promptStats.lockedContract || null,
      allowedMaterialSources: Array.isArray(promptStats.allowedMaterialSources) ? promptStats.allowedMaterialSources : [],
      filteredTemplateSnapshotUsed: Boolean(promptStats.filteredTemplateSnapshotUsed),
      referenceOnlyPresent: Boolean(promptStats.referenceOnlyPresent),
      audienceSwitchGuard: promptStats.audienceSwitchGuard || routeMeta.audienceSwitchGuard || null,
      audienceModeMissing: Boolean(promptStats.audienceModeMissing),
      audienceFallbackUsed: Boolean(promptStats.audienceFallbackUsed),
      audienceMaterialDiagnostic: promptStats.audienceMaterialDiagnostic || null,
      parentFacingTokenHitsInFirstDraftPrompt: Array.isArray(promptStats.parentFacingTokenHitsInFirstDraftPrompt)
        ? promptStats.parentFacingTokenHitsInFirstDraftPrompt
        : [],
      parentFacingTokenHitsInRepairPrompt: Array.isArray(promptStats.parentFacingTokenHitsInRepairPrompt)
        ? promptStats.parentFacingTokenHitsInRepairPrompt
        : [],
      parentFacingTokenHitPaths: Array.isArray(promptStats.parentFacingTokenHitPaths) ? promptStats.parentFacingTokenHitPaths : [],
      audienceMode: promptStats.audienceMode || null,
      audienceSource: promptStats.audienceSource || null,
      wordTarget: promptStats.wordTarget ?? null,
      taskBriefSchemaVersion: promptStats.taskBriefSchemaVersion || null,
      repairIssueCount: Number(promptStats.repairIssueCount || 0),
      repairLinkedPointCount: Number(promptStats.repairLinkedPointCount || 0),
      repairPreferredOperationCount: Number(promptStats.repairPreferredOperationCount || 0),
      repairSummaryLength: Number(promptStats.repairSummaryLength || 0),
      repairInstructionHasLinkedPoints: Boolean(promptStats.repairInstructionHasLinkedPoints),
      repairInstructionLikelyGeneric: Boolean(promptStats.repairInstructionLikelyGeneric),
      businessPromptBackboneIncluded: Boolean(promptStats.businessPromptBackboneIncluded),
      parentToneGoalIncluded: Boolean(promptStats.parentToneGoalIncluded),
      fullRuntimePayloadInjected: Boolean(promptStats.fullRuntimePayloadInjected),
      lockedPackKind: promptStats.lockedPackKind || null,
      lockedDeliveryMode: promptStats.lockedDeliveryMode || null,
      lockedAudienceMode: promptStats.lockedAudienceMode || null,
      lockedTheme: promptStats.lockedTheme || null,
      repairTargetIssues: Array.isArray(promptStats.repairTargetIssues) ? promptStats.repairTargetIssues : [],
      requiredPointsToRestore: Array.isArray(promptStats.requiredPointsToRestore) ? promptStats.requiredPointsToRestore : [],
      requiredWeatherActions: Array.isArray(promptStats.requiredWeatherActions) ? promptStats.requiredWeatherActions : [],
      requiredSceneBoundary: promptStats.requiredSceneBoundary && typeof promptStats.requiredSceneBoundary === "object"
        ? promptStats.requiredSceneBoundary
        : null,
      forbiddenThemeSwitch: Boolean(promptStats.forbiddenThemeSwitch),
      forbiddenAudienceSwitch: Boolean(promptStats.forbiddenAudienceSwitch)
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
      provinceCode: "330000",
      cityCode: "330100",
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
    prv: "浙江省",
    city: "杭州市",
    grade: "小学二年级"
  };

  return [
    {
      sampleId: "S344_A",
      baselineSampleId: "S342_A",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "traffic_safety",
      description: "dismissal_1m + student_oral + 交通安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task344_a_traffic_student_oral",
        scene: "放学前给同学们口头讲一条交通安全提醒，重点是校门口、路口和过马路。",
        appellation: "同学们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S344_B",
      baselineSampleId: "S342_B",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "disaster_prevention",
      pendingThemeCode: "T07",
      description: "dismissal_1m + student_oral + 防灾减灾",
      input: buildStructuredInput({
        ...base,
        requestId: "task344_b_disaster_student_oral",
        scene: "放学前给同学们口头讲一条防灾减灾提醒，重点是雷雨、大风和地面积水时先避险再求助。",
        appellation: "同学们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S344_C",
      baselineSampleId: "S342_C",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "anti_drowning",
      description: "dismissal_1m + parent_group + 防溺水",
      input: buildStructuredInput({
        ...base,
        requestId: "task344_c_drowning_parent_group",
        scene: "放学前给家长群发一条防溺水提醒，重点是不私自去河边、水边和池塘玩，家长要看住离校后的活动范围。",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "parent_group"
      })
    },
    {
      sampleId: "S344_D",
      baselineSampleId: "S342_D",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "traffic_safety",
      description: "dismissal_1m + student_oral + 天气事实/属地 guidance 交通提醒",
      input: buildStructuredInput({
        ...base,
        requestId: "task344_d_weather_locality_student_oral",
        scene: "放学前给同学们口头讲一条雷雨天气下的交通提醒，重点是校门口、路口、积水边和回家路上慢一点、别抢别挤。",
        appellation: "同学们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S344_E",
      baselineSampleId: "S323_C",
      expectedPackKind: "weekly_5m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "fire_emergency_safety",
      description: "weekly_5m + student_oral + 消防安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task344_e_weekly_fire_student_oral",
        scene: "本周班会给同学们讲一条消防安全周提醒，回顾本周教室用电和周末居家火源风险。",
        appellation: "同学们",
        tagCount: 5,
        contentLenth: 500,
        audienceMode: "student_oral"
      })
    },
    {
      sampleId: "S344_F",
      baselineSampleId: "S323_D",
      expectedPackKind: "weekly_5m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "home_safety",
      description: "weekly_5m + parent_group + 居家安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task344_f_weekly_home_parent_group",
        scene: "给家长群发一条居家安全周提醒，顺一下本周和周末孩子在家用电、门窗和陌生人风险。",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500,
        audienceMode: "parent_group"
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
    titleLengthOk: firstLine.replace(/[{}]/g, "").length <= 15,
    rawThemeCodeLikely: /\{?[a-z]+_[a-z0-9_]+\}?/.test(firstLine)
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

function assessRepairQuality(sample, repairText, repairRoute, finalIssueTypes) {
  const visibleThemeIds = detectVisibleThemeIds(repairText);
  const repairAudience = assessAudience(repairText, sample.expectedAudienceMode);
  const repairTargetIssues = Array.isArray(repairRoute?.promptStats?.repairTargetIssues)
    ? repairRoute.promptStats.repairTargetIssues
    : [];
  const requiredPointsToRestore = Array.isArray(repairRoute?.promptStats?.requiredPointsToRestore)
    ? repairRoute.promptStats.requiredPointsToRestore
    : [];
  const requiredWeatherActions = Array.isArray(repairRoute?.promptStats?.requiredWeatherActions)
    ? repairRoute.promptStats.requiredWeatherActions
    : [];

  return {
    visibleThemeIds,
    repairAudience,
    repairTargetIssues,
    requiredPointsToRestore,
    requiredWeatherActions,
    requiredSceneBoundary: repairRoute?.promptStats?.requiredSceneBoundary || null,
    lockedPackKind: repairRoute?.promptStats?.lockedPackKind || null,
    lockedDeliveryMode: repairRoute?.promptStats?.lockedDeliveryMode || null,
    lockedAudienceMode: repairRoute?.promptStats?.lockedAudienceMode || null,
    lockedTheme: repairRoute?.promptStats?.lockedTheme || null,
    forbiddenThemeSwitch: Boolean(repairRoute?.promptStats?.forbiddenThemeSwitch),
    forbiddenAudienceSwitch: Boolean(repairRoute?.promptStats?.forbiddenAudienceSwitch),
    themeDriftDetected: Boolean(repairText)
      && sample.expectedTheme !== "disaster_prevention"
      && !visibleThemeIds.includes(sample.expectedTheme)
      && !(sample.expectedTheme === "anti_drowning" && visibleThemeIds.includes("weather_safety")),
    audienceDriftDetected: repairAudience.audienceMismatch,
    missingRequiredPointStillPresent: Array.isArray(finalIssueTypes) && finalIssueTypes.includes("missing_required_point"),
    weatherActionMissingStillPresent: Array.isArray(finalIssueTypes) && finalIssueTypes.includes("weather_action_missing")
  };
}

function assessPromptContract(sample, firstDraftRoute, repairRoute) {
  const firstStats = firstDraftRoute?.promptStats || {};
  const repairStats = repairRoute?.promptStats || {};
  const firstLocked = firstStats.lockedContract || {};
  const repairLocked = repairStats.lockedContract || {};
  const repairGuard = repairStats.audienceSwitchGuard || {};
  return {
    firstDraft: {
      promptContractVersion: firstStats.promptContractVersion || null,
      lockedContractPresent: Boolean(firstStats.lockedContract),
      lockedAudienceMode: firstLocked.audienceMode || null,
      lockedPackKind: firstLocked.packKind || firstStats.lockedPackKind || null,
      lockedTheme: firstLocked.themeId || firstLocked.primaryTheme || firstStats.lockedTheme || null,
      filteredTemplateSnapshotUsed: Boolean(firstStats.filteredTemplateSnapshotUsed),
      referenceOnlyPresent: Boolean(firstStats.referenceOnlyPresent),
      allowedMaterialSources: Array.isArray(firstStats.allowedMaterialSources) ? firstStats.allowedMaterialSources : [],
      audienceMatchesExpected: (firstLocked.audienceMode || firstStats.audienceMode || null) === sample.expectedAudienceMode
    },
    repair: {
      promptContractVersion: repairStats.promptContractVersion || null,
      lockedContractPresent: Boolean(repairStats.lockedContract),
      lockedAudienceMode: repairLocked.audienceMode || repairStats.lockedAudienceMode || null,
      lockedPackKind: repairLocked.packKind || repairStats.lockedPackKind || null,
      lockedTheme: repairLocked.themeId || repairLocked.primaryTheme || repairStats.lockedTheme || null,
      filteredTemplateSnapshotUsed: Boolean(repairStats.filteredTemplateSnapshotUsed),
      referenceOnlyPresent: Boolean(repairStats.referenceOnlyPresent),
      allowedMaterialSources: Array.isArray(repairStats.allowedMaterialSources) ? repairStats.allowedMaterialSources : [],
      repairScopePresent: Array.isArray(repairStats.repairTargetIssues)
        ? repairStats.repairTargetIssues.length > 0
        : false,
      audienceSwitchGuard: repairGuard,
      audienceSwitchAfterRepair: repairRoute?.mappedFailureClass === "audience_switch_after_repair"
        || repairGuard.reasonCode === "audience_switch_after_repair"
        || repairGuard.triggered === true,
      audienceMatchesExpected: (repairLocked.audienceMode || repairStats.audienceMode || null) === sample.expectedAudienceMode
        || (sample.expectedAudienceMode === "student_oral" && repairStats.lockedAudienceMode === "student_announcement")
        || (sample.expectedAudienceMode === "parent_group" && /parent|group/.test(String(repairStats.lockedAudienceMode || "")))
    },
    effective: Boolean(firstStats.promptContractVersion)
      && Boolean(firstStats.lockedContract)
      && Boolean(firstStats.filteredTemplateSnapshotUsed)
      && Boolean(firstStats.referenceOnlyPresent)
  };
}

function assessPromptNeutrality(sample, firstDraftRoute, repairRoute) {
  const firstStats = firstDraftRoute?.promptStats || {};
  const repairStats = repairRoute?.promptStats || {};
  const firstPromptHits = Array.isArray(firstStats.parentFacingTokenHitsInFirstDraftPrompt)
    ? firstStats.parentFacingTokenHitsInFirstDraftPrompt
    : [];
  const repairPromptHits = Array.isArray(repairStats.parentFacingTokenHitsInRepairPrompt)
    ? repairStats.parentFacingTokenHitsInRepairPrompt
    : [];
  return {
    expectedAudienceMode: sample.expectedAudienceMode,
    firstDraft: {
      audienceModeMissing: Boolean(firstStats.audienceModeMissing),
      audienceFallbackUsed: Boolean(firstStats.audienceFallbackUsed),
      audienceMaterialDiagnostic: firstStats.audienceMaterialDiagnostic || null,
      parentFacingTokenHitsInFirstDraftPrompt: firstPromptHits,
      parentFacingTokenHitPaths: Array.isArray(firstStats.parentFacingTokenHitPaths) ? firstStats.parentFacingTokenHitPaths : [],
      neutralForStudentOral: sample.expectedAudienceMode !== "student_oral" || firstPromptHits.length === 0
    },
    repair: {
      audienceModeMissing: Boolean(repairStats.audienceModeMissing),
      audienceFallbackUsed: Boolean(repairStats.audienceFallbackUsed),
      audienceMaterialDiagnostic: repairStats.audienceMaterialDiagnostic || null,
      parentFacingTokenHitsInRepairPrompt: repairPromptHits,
      parentFacingTokenHitPaths: Array.isArray(repairStats.parentFacingTokenHitPaths) ? repairStats.parentFacingTokenHitPaths : [],
      neutralForStudentOral: sample.expectedAudienceMode !== "student_oral"
        || repairRoute?.providerInvoked !== true
        || repairPromptHits.length === 0
    }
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

function buildBaselineMap(task342) {
  const map = new Map();
  for (const sample of task342?.samples || []) {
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
  const baselineFirstPromptHits = baseline.firstDraft?.route?.promptStats?.parentFacingTokenHitsInFirstDraftPrompt || [];
  const currentFirstPromptHits = sample.firstDraft?.route?.promptStats?.parentFacingTokenHitsInFirstDraftPrompt || [];
  const baselineRepairPromptHits = baseline.repair?.route?.promptStats?.parentFacingTokenHitsInRepairPrompt || [];
  const currentRepairPromptHits = sample.repair?.route?.promptStats?.parentFacingTokenHitsInRepairPrompt || [];
  return {
    baselineSampleId: sample.baselineSampleId,
    task342FirstDraftNonEmpty: Boolean(baselineFirst.nonEmptyContent),
    task344FirstDraftNonEmpty: Boolean(currentFirst.nonEmptyContent),
    firstDraftNonEmptyImproved: !baselineFirst.nonEmptyContent && currentFirst.nonEmptyContent,
    task342Timeout: baselineTimeout,
    task344Timeout: currentTimeout,
    timeoutImproved: baselineTimeout && !currentTimeout,
    task342ProviderElapsedMs: baselineFirst.providerElapsedMs ?? null,
    task344ProviderElapsedMs: currentFirst.providerElapsedMs ?? null,
    task342AudienceMismatch: Boolean(baseline.qualityChecks?.audience?.audienceMismatch),
    task344AudienceMismatch: Boolean(sample.qualityChecks?.audience?.audienceMismatch),
    audienceImproved: Boolean(baseline.qualityChecks?.audience?.audienceMismatch) && !sample.qualityChecks?.audience?.audienceMismatch,
    task342PromptAudienceMode: baseline.firstDraft?.route?.promptStats?.audienceMode || null,
    task344PromptAudienceMode: sample.firstDraft?.route?.promptStats?.audienceMode || null,
    promptAudienceImproved: baseline.firstDraft?.route?.promptStats?.audienceMode !== sample.expectedAudienceMode
      && sample.firstDraft?.route?.promptStats?.audienceMode === sample.expectedAudienceMode,
    task342FirstDraftForbiddenHits: baselineForbiddenHits,
    task344FirstDraftForbiddenHits: sample.qualityChecks?.firstDraftAudienceContamination?.forbiddenHits || null,
    firstDraftAudienceContaminationImproved: Array.isArray(baselineForbiddenHits)
      && baselineForbiddenHits.length > 0
      && sample.qualityChecks?.firstDraftAudienceContamination?.forbiddenHits?.length === 0,
    task342RepairInvoked: Boolean(baseline.repair?.route?.providerInvoked),
    task344RepairInvoked: Boolean(sample.repair?.route?.providerInvoked),
    task342RepairModel: baseline.repair?.route?.modelName || null,
    task344RepairModel: sample.repair?.route?.modelName || null,
    task342RepairFailure: baseline.repair?.route?.mappedFailureClass || null,
    task344RepairFailure: sample.repair?.route?.mappedFailureClass || null,
    repairTimeoutImproved: baseline.repair?.route?.mappedFailureClass === "timeout"
      && sample.repair?.route?.mappedFailureClass !== "timeout",
    repairNonEmptyImproved: !baseline.repair?.route?.nonEmptyContent
      && Boolean(sample.repair?.route?.nonEmptyContent),
    task342Bucket: baseline.delivery?.finalDeliveryBucket || null,
    task344Bucket: sample.delivery?.finalDeliveryBucket || null,
    bucketImproved: baseline.delivery?.finalDeliveryBucket !== "受控交付" && sample.delivery?.finalDeliveryBucket === "受控交付"
    ,
    task342ParentFacingTokenHitsInFirstDraftPrompt: baselineFirstPromptHits,
    task344ParentFacingTokenHitsInFirstDraftPrompt: currentFirstPromptHits,
    firstDraftPromptNeutralityImproved: Array.isArray(baselineFirstPromptHits)
      && baselineFirstPromptHits.length > 0
      && currentFirstPromptHits.length === 0,
    task342ParentFacingTokenHitsInRepairPrompt: baselineRepairPromptHits,
    task344ParentFacingTokenHitsInRepairPrompt: currentRepairPromptHits,
    repairPromptNeutralityImproved: Array.isArray(baselineRepairPromptHits)
      && baselineRepairPromptHits.length > 0
      && currentRepairPromptHits.length === 0,
    task342CompiledGenerationTaskPlanUsed: Boolean(baseline.structuredTaskPlan?.compiledGenerationTaskPlanUsed),
    task344CompiledGenerationTaskPlanUsed: Boolean(sample.structuredTaskPlan?.compiledGenerationTaskPlanUsed),
    compiledGenerationTaskPlanUsedImproved: !baseline.structuredTaskPlan?.compiledGenerationTaskPlanUsed
      && Boolean(sample.structuredTaskPlan?.compiledGenerationTaskPlanUsed),
    task342ActionPointExpressionMissingCount: Number(baseline.structuredTaskPlan?.actionPointExpressionMissingCount || 0),
    task344ActionPointExpressionMissingCount: Number(sample.structuredTaskPlan?.actionPointExpressionMissingCount || 0),
    actionPointExpressionImproved: Number(baseline.structuredTaskPlan?.actionPointExpressionMissingCount || 0) > 0
      && Number(sample.structuredTaskPlan?.actionPointExpressionMissingCount || 0) === 0,
    task342NaturalParagraphPlanUsed: Boolean(baseline.structuredTaskPlan?.naturalParagraphPlanUsed),
    task344NaturalParagraphPlanUsed: Boolean(sample.structuredTaskPlan?.naturalParagraphPlanUsed),
    naturalParagraphPlanImproved: !baseline.structuredTaskPlan?.naturalParagraphPlanUsed
      && Boolean(sample.structuredTaskPlan?.naturalParagraphPlanUsed)
  };
}

function summarizeCompiledGenerationTaskPlan(compiledPlan) {
  if (!compiledPlan || typeof compiledPlan !== "object") {
    return null;
  }
  return {
    schemaVersion: compiledPlan.schemaVersion || null,
    lockedPackKind: compiledPlan.lockedPackKind || null,
    lockedTheme: compiledPlan.lockedTheme || null,
    lockedAudienceMode: compiledPlan.lockedAudienceMode || null,
    actionPointCount: Number(compiledPlan.actionPointCount || 0),
    selectedActionPoints: Array.isArray(compiledPlan.selectedActionPoints)
      ? compiledPlan.selectedActionPoints.map((item) => ({
        pointId: item.pointId || null,
        themeId: item.themeId || null,
        expression: item.expression || item.compressedText || null,
        source: item.source || null
      }))
      : [],
    weatherActionPoints: Array.isArray(compiledPlan.weatherActionPoints)
      ? compiledPlan.weatherActionPoints.map((item) => ({
        pointId: item.pointId || null,
        expression: item.expression || item.compressedText || null,
        source: item.source || null
      }))
      : [],
    localityActionPoints: Array.isArray(compiledPlan.localityActionPoints)
      ? compiledPlan.localityActionPoints.map((item) => ({
        pointId: item.pointId || null,
        expression: item.expression || item.compressedText || null,
        source: item.source || null
      }))
      : [],
    actionPointSource: Array.isArray(compiledPlan.actionPointSource) ? compiledPlan.actionPointSource.slice() : [],
    appellation: compiledPlan.appellation || null,
    speakingContext: compiledPlan.speakingContext || null,
    naturalParagraphPlan: compiledPlan.naturalParagraphPlan || null,
    outputContract: compiledPlan.outputContract || null
  };
}

function assessStructuredTaskPlan(sample, compiledPlan, firstDraftRoute, repairRoute, finalText) {
  const promptStats = firstDraftRoute?.promptStats || {};
  const repairStats = repairRoute?.promptStats || {};
  const finalBody = String(finalText || "");
  const selectedActionPoints = Array.isArray(compiledPlan?.selectedActionPoints) ? compiledPlan.selectedActionPoints : [];
  const weatherActionPoints = Array.isArray(compiledPlan?.weatherActionPoints) ? compiledPlan.weatherActionPoints : [];
  const localityActionPoints = Array.isArray(compiledPlan?.localityActionPoints) ? compiledPlan.localityActionPoints : [];
  const actionTexts = [...selectedActionPoints, ...weatherActionPoints, ...localityActionPoints]
    .map((item) => String(item?.expression || item?.compressedText || "").trim())
    .filter(Boolean);
  const visiblePlannedActions = actionTexts.filter((text) => finalBody.includes(text));
  return {
    compiledGenerationTaskPlanPresent: Boolean(compiledPlan),
    compiledGenerationTaskPlanUsed: Boolean(promptStats.compiledGenerationTaskPlanUsed),
    selectedActionPointCount: Number(promptStats.selectedActionPointCount || 0),
    weatherActionPointCount: Number(promptStats.weatherActionPointCount || 0),
    localityActionPointCount: Number(promptStats.localityActionPointCount || 0),
    selectedActionPointsEnteredTaskBrief: Boolean(promptStats.selectedActionPointsEnteredTaskBrief),
    weatherActionPointsEnteredTaskBrief: Boolean(promptStats.weatherActionPointsEnteredTaskBrief),
    localityActionPointsEnteredTaskBrief: Boolean(promptStats.localityActionPointsEnteredTaskBrief),
    actionPointExpressionMissingCount: Number(promptStats.actionPointExpressionMissingCount || 0),
    naturalParagraphPlanUsed: Boolean(promptStats.naturalParagraphPlanUsed),
    actionPointSource: Array.isArray(promptStats.actionPointSource) ? promptStats.actionPointSource : [],
    allowedMaterialSources: Array.isArray(promptStats.allowedMaterialSources) ? promptStats.allowedMaterialSources : [],
    filteredTemplateSnapshotUsed: Boolean(promptStats.filteredTemplateSnapshotUsed),
    selectedActionPoints,
    weatherActionPoints,
    localityActionPoints,
    visiblePlannedActionCount: visiblePlannedActions.length,
    visiblePlannedActions,
    repairBreaksLockedAudience: Boolean(repairStats.lockedAudienceMode)
      && repairStats.lockedAudienceMode !== (compiledPlan?.lockedAudienceMode || null),
    repairBreaksLockedTheme: Boolean(repairStats.lockedTheme)
      && repairStats.lockedTheme !== (compiledPlan?.lockedTheme || null),
    repairBreaksLockedPackKind: Boolean(repairStats.lockedPackKind)
      && repairStats.lockedPackKind !== (compiledPlan?.lockedPackKind || null),
    finalTextLooksNaturalParagraph: !/\n\n|\n-|\n1[.、]|\n2[.、]|\n3[.、]/.test(finalBody) && finalBody.length > 0,
    studentOralParentFacingLeak: sample.expectedAudienceMode === "student_oral" && findHitTerms(finalBody, STUDENT_ORAL_FORBIDDEN_TERMS).length > 0,
    parentGroupToneKept: sample.expectedAudienceMode !== "parent_group" || /(家长|家长们|请家长|请您)/.test(finalBody)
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
  const compiledGenerationTaskPlan = handoffRecord?.handoff?.context_brief?.compiledGenerationTaskPlan
    || handoffRecord?.handoff?.expression_preferences?.runtimeExecutionPlan?.compiledGenerationTaskPlan
    || managedRequestCandidate?.managedRequest?.requestContext?.compiledGenerationTaskPlan
    || compiledContext.compiledGenerationTaskPlan
    || null;
  const generationPlan = handoffRecord?.handoff?.context_brief?.generationPlan
    || managedRequestCandidate?.managedRequest?.requestContext?.generationPlan
    || compiledContext.generationPlan
    || {};
  const managedSceneBundle = managedRequestCandidate?.managedRequest?.requestContext?.sceneBundle || null;
  const handoffSceneBundle = handoffRecord?.handoff?.context_brief?.sceneBundle || null;
  const textForAssessment = finalDraftText || firstDraftText;
  const recommendedTheme = recommendation.recommendedTheme?.scenario || null;
  const handoffThemeId = handoffSceneBundle?.themeId || managedSceneBundle?.themeId || null;
  const finalIssueTypes = deliveryDiagnostics?.finalIssueTypes || extractIssueTypes(repairDraftCheck || firstDraftCheck);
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
      sceneBundle: compiledContext.sceneBundle || null,
      compiledGenerationTaskPlan: summarizeCompiledGenerationTaskPlan(compiledContext.compiledGenerationTaskPlan)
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
      requestContextSceneBundle: managedSceneBundle,
      requestContextCompiledGenerationTaskPlan: summarizeCompiledGenerationTaskPlan(
        managedRequestCandidate?.managedRequest?.requestContext?.compiledGenerationTaskPlan
      )
    },
    handoff: {
      present: Boolean(handoffRecord),
      sceneBundle: handoffSceneBundle,
      compiledGenerationTaskPlan: summarizeCompiledGenerationTaskPlan(compiledGenerationTaskPlan),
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
      finalIssueTypes,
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
    repairQuality: assessRepairQuality(sample, repairDraftText, repairExecution, finalIssueTypes),
    structuredTaskPlan: assessStructuredTaskPlan(sample, compiledGenerationTaskPlan, firstDraftExecution, repairExecution, textForAssessment),
    promptContract: assessPromptContract(sample, firstDraftExecution, repairExecution),
    promptNeutrality: assessPromptNeutrality(sample, firstDraftExecution, repairExecution),
    diagnostics: {
      handoffThemeId,
      responsePattern: firstDraftExecution.responsePattern,
      repairSkipDiagnostic: chainResult?.deliveryDiagnostics?.repairSkipDiagnostic || chainResult?.repairSkipDiagnostic || null,
      blockedBeforeFirstDraft: managedRequestCandidate.candidateStatus !== "ready_candidate",
      blockReasons: Array.isArray(managedRequestCandidate.missingFields)
        ? managedRequestCandidate.missingFields.map((item) => item.reasonCode || item.fieldKey)
        : []
    }
  };
  result.task342Comparison = compareWithBaseline(result, baselineMap);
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
  const baselineComparisons = samples.map((sample) => sample.task342Comparison).filter(Boolean);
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
    timeoutImprovedVsTask340Count: baselineComparisons.filter((item) => item.timeoutImproved).length,
    nonEmptyImprovedVsTask340Count: baselineComparisons.filter((item) => item.firstDraftNonEmptyImproved).length,
    audienceImprovedVsTask340Count: baselineComparisons.filter((item) => item.audienceImproved).length,
    promptAudienceImprovedVsTask340Count: baselineComparisons.filter((item) => item.promptAudienceImproved).length,
    firstDraftAudienceContaminationImprovedVsTask340Count: baselineComparisons.filter((item) => item.firstDraftAudienceContaminationImproved).length,
    repairTimeoutImprovedVsTask340Count: baselineComparisons.filter((item) => item.repairTimeoutImproved).length,
    repairNonEmptyImprovedVsTask340Count: baselineComparisons.filter((item) => item.repairNonEmptyImproved).length,
    bucketImprovedVsTask340Count: baselineComparisons.filter((item) => item.bucketImproved).length,
    compiledGenerationTaskPlanUsedImprovedVsTask340Count: baselineComparisons.filter((item) => item.compiledGenerationTaskPlanUsedImproved).length,
    actionPointExpressionImprovedVsTask340Count: baselineComparisons.filter((item) => item.actionPointExpressionImproved).length,
    naturalParagraphPlanImprovedVsTask340Count: baselineComparisons.filter((item) => item.naturalParagraphPlanImproved).length,
    promptContractVersionCount: samples.filter((sample) => sample.promptContract.firstDraft.promptContractVersion === "tr_prompt_contract_v1").length,
    repairPromptContractVersionCount: samples.filter((sample) => sample.repair.route.providerInvoked !== true || sample.promptContract.repair.promptContractVersion === "tr_prompt_contract_v1").length,
    lockedContractCount: samples.filter((sample) => sample.promptContract.firstDraft.lockedContractPresent).length,
    repairLockedContractCount: samples.filter((sample) => sample.repair.route.providerInvoked !== true || sample.promptContract.repair.lockedContractPresent).length,
    filteredTemplateSnapshotCount: samples.filter((sample) => sample.promptContract.firstDraft.filteredTemplateSnapshotUsed).length,
    repairFilteredTemplateSnapshotCount: samples.filter((sample) => sample.repair.route.providerInvoked !== true || sample.promptContract.repair.filteredTemplateSnapshotUsed).length,
    referenceOnlyCount: samples.filter((sample) => sample.promptContract.firstDraft.referenceOnlyPresent).length,
    repairReferenceOnlyCount: samples.filter((sample) => sample.repair.route.providerInvoked !== true || sample.promptContract.repair.referenceOnlyPresent).length,
    audienceSwitchAfterRepairCount: samples.filter((sample) => sample.promptContract.repair.audienceSwitchAfterRepair).length,
    repairInvokedCount: samples.filter((sample) => sample.repair.route.providerInvoked === true).length,
    repairRouteMatchedCount: samples.filter((sample) => sample.repair.route.provider === TARGET_REPAIR_PROVIDER && sample.repair.route.apiUrlSummary === TARGET_REPAIR_API_URL && sample.repair.route.modelName === TARGET_REPAIR_MODEL).length,
    repairLegacyPathStableCount: samples.filter((sample) => sample.repair.usesLegacyPath === true).length,
    repairNonEmptyCount: samples.filter((sample) => sample.repair.route.nonEmptyContent).length,
    repairTimeoutCount: samples.filter((sample) => sample.repair.route.mappedFailureClass === "timeout").length,
    repairTimeoutSampleIds: samples.filter((sample) => sample.repair.route.mappedFailureClass === "timeout").map((sample) => sample.sampleId),
    repairNonEmptySampleIds: samples.filter((sample) => sample.repair.route.nonEmptyContent).map((sample) => sample.sampleId),
    repairThemeDriftCount: samples.filter((sample) => sample.repairQuality.themeDriftDetected).length,
    repairAudienceDriftCount: samples.filter((sample) => sample.repairQuality.audienceDriftDetected).length,
    missingRequiredPointStillPresentCount: samples.filter((sample) => sample.repairQuality.missingRequiredPointStillPresent).length,
    weatherActionMissingStillPresentCount: samples.filter((sample) => sample.repairQuality.weatherActionMissingStillPresent).length,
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
    rawThemeCodeTitleCount: samples.filter((sample) => sample.qualityChecks.title.rawThemeCodeLikely).length,
    studentOralFinalContaminationCount: samples
      .filter((sample) => sample.expectedAudienceMode === "student_oral")
      .filter((sample) => sample.qualityChecks.finalAudienceContamination.contaminationDetected).length,
    parentGroupToneKeptCount: samples
      .filter((sample) => sample.expectedAudienceMode === "parent_group")
      .filter((sample) => !sample.qualityChecks.finalAudienceContamination.contaminationDetected).length,
    compiledGenerationTaskPlanPresentCount: samples.filter((sample) => sample.structuredTaskPlan.compiledGenerationTaskPlanPresent).length,
    compiledGenerationTaskPlanUsedCount: samples.filter((sample) => sample.structuredTaskPlan.compiledGenerationTaskPlanUsed).length,
    selectedActionPointsEnteredTaskBriefCount: samples.filter((sample) => sample.structuredTaskPlan.selectedActionPointsEnteredTaskBrief).length,
    weatherActionPointsEnteredTaskBriefCount: samples.filter((sample) => sample.structuredTaskPlan.weatherActionPointsEnteredTaskBrief).length,
    localityActionPointsEnteredTaskBriefCount: samples.filter((sample) => sample.structuredTaskPlan.localityActionPointsEnteredTaskBrief).length,
    naturalParagraphPlanUsedCount: samples.filter((sample) => sample.structuredTaskPlan.naturalParagraphPlanUsed).length,
    zeroActionPointExpressionMissingCountSamples: samples.filter((sample) => sample.structuredTaskPlan.actionPointExpressionMissingCount === 0).length,
    actionPointExpressionMissingCountTotal: samples.reduce((sum, sample) => sum + Number(sample.structuredTaskPlan.actionPointExpressionMissingCount || 0), 0),
    visiblePlannedActionCountTotal: samples.reduce((sum, sample) => sum + Number(sample.structuredTaskPlan.visiblePlannedActionCount || 0), 0),
    repairBreaksStructuredPlanCount: samples.filter((sample) => sample.structuredTaskPlan.repairBreaksLockedAudience || sample.structuredTaskPlan.repairBreaksLockedTheme || sample.structuredTaskPlan.repairBreaksLockedPackKind).length,
    finalNaturalParagraphCount: samples.filter((sample) => sample.structuredTaskPlan.finalTextLooksNaturalParagraph).length,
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
    averageFirstDraftElapsedMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.firstDraft.route.providerElapsedMs || 0), 0) / Math.max(samples.length, 1)),
    averageTotalElapsedMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.firstDraft.route.frontendTotalElapsedMs || 0), 0) / Math.max(samples.length, 1))
  };
}

function buildProjectConclusion(summary) {
  const answers = summary.coreAnswers;
  if (!answers.candidateLayerDisabled) {
    return "新 scene bundle 候选链未保持关闭，本轮不能作为受控真实复验结论。";
  }
  if (answers.readyCandidateCount !== summary.samples.length || answers.handoffCount !== summary.samples.length) {
    return "DeepSeek v3.2 对照样本仍未全部进入 TR first_draft，当前应先追请求准入或 handoff 缺口。";
  }
  if (answers.firstDraftInvokedCount !== summary.samples.length) {
    return "仍有样本没有真正调用 DeepSeek v3.2 first_draft，当前不能判断模型可用性。";
  }
  if (answers.firstDraftRouteMatchedCount !== summary.samples.length) {
    return "DeepSeek v3.2 路由没有覆盖全部 first_draft 样本，本轮不能作为模型对照结论。";
  }
  const firstDraftProviderRequestErrors = summary.samples.filter((sample) => {
    const route = sample.firstDraft?.route || {};
    return route.mappedFailureClass === "provider_request_error" && route.httpStatus === 404;
  }).length;
  const repairProviderRequestErrors = summary.samples.filter((sample) => {
    const route = sample.repair?.route || {};
    return route.mappedFailureClass === "provider_request_error" && route.httpStatus === 404;
  }).length;
  const probeHttpStatus = summary.probe?.httpStatus;
  const repairProbeHttpStatus = summary.repairProbe?.httpStatus;
  if (
    firstDraftProviderRequestErrors === summary.samples.length ||
    probeHttpStatus === 404 ||
    repairProbeHttpStatus === 404
  ) {
    return `DeepSeek v3.2 在当前 Ark chat/completions 接入点未连通：探针/真实样本返回 HTTP 404，主要问题是模型名或 endpoint id 与 Ark 路由不匹配；本轮不能评价内容质量，也不适合作为 Character 默认替代。repair 真实调用 404 样本 ${repairProviderRequestErrors}/${summary.samples.length}。`;
  }
  if (answers.firstDraftTimeoutCount > 0 || answers.firstDraftNonEmptyCount !== summary.samples.length) {
    return "DeepSeek v3.2 未稳定恢复首稿：仍存在 timeout 或空首稿，当前不适合作为 Character 的默认替代。";
  }
  if (answers.repairTimeoutCount > 0) {
    return "DeepSeek v3.2 首稿可用，但 repair 仍存在 timeout，当前更适合作为 first_draft 候选，不宜直接替换 repair。";
  }
  const baselineControlled = summary.task342Baseline?.coreAnswers?.controlledDeliveryCount || 0;
  const baselineStudentPollution = summary.task342Baseline?.coreAnswers?.studentOralFinalContaminationCount ?? Infinity;
  if (answers.controlledDeliveryCount > baselineControlled && answers.studentOralFinalContaminationCount < baselineStudentPollution) {
    return "DeepSeek v3.2 在真实链路中首稿和 repair 均可用，并且相较 Character 同时改善受控交付和 student_oral 家长群污染，可进入下一阶段默认候选评估。";
  }
  if (answers.controlledDeliveryCount > baselineControlled) {
    return "DeepSeek v3.2 在真实链路中首稿和 repair 均可用，受控交付较 Character 提升，但仍需继续观察 student_oral 口吻和结构化任务书服从。";
  }
  if (answers.studentOralFinalContaminationCount < baselineStudentPollution) {
    return "DeepSeek v3.2 在真实链路中首稿和 repair 均可用，student_oral 家长群污染较 Character 下降，但交付率没有同步提升，暂适合作为对照候选继续观察。";
  }
  return "DeepSeek v3.2 在真实链路中可生成非空首稿和 repair，但相较 Character 未体现明确质量或交付提升，当前不建议直接替换默认模型。";
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# DeepSeek v3.2 首稿与 repair 真实对照测试");
  lines.push("");
  lines.push("## 总结");
  lines.push(`- 结论：${summary.projectConclusion}`);
  lines.push(`- 候选链开关：requestTimeSelectionEnabled=\`${summary.compiledCandidateLayerSnapshot.requestTimeSelectionEnabled}\`，candidateSelectionMode=\`${summary.compiledCandidateLayerSnapshot.candidateSelectionMode}\``);
  lines.push(`- readyCandidate：${summary.coreAnswers.readyCandidateCount}/${summary.samples.length}`);
  lines.push(`- handoff：${summary.coreAnswers.handoffCount}/${summary.samples.length}`);
  lines.push(`- firstDraftInvoked：${summary.coreAnswers.firstDraftInvokedCount}/${summary.samples.length}`);
  lines.push(`- compiledGenerationTaskPlan present：${summary.coreAnswers.compiledGenerationTaskPlanPresentCount}/${summary.samples.length}`);
  lines.push(`- compiledGenerationTaskPlan used：${summary.coreAnswers.compiledGenerationTaskPlanUsedCount}/${summary.samples.length}`);
  lines.push(`- selectedActionPoints 进入首稿任务书：${summary.coreAnswers.selectedActionPointsEnteredTaskBriefCount}/${summary.samples.length}`);
  lines.push(`- weatherActionPoints 进入首稿任务书：${summary.coreAnswers.weatherActionPointsEnteredTaskBriefCount}/${summary.samples.length}`);
  lines.push(`- localityActionPoints 进入首稿任务书：${summary.coreAnswers.localityActionPointsEnteredTaskBriefCount}/${summary.samples.length}`);
  lines.push(`- naturalParagraphPlanUsed：${summary.coreAnswers.naturalParagraphPlanUsedCount}/${summary.samples.length}`);
  lines.push(`- actionPointExpressionMissingCount=0：${summary.coreAnswers.zeroActionPointExpressionMissingCountSamples}/${summary.samples.length}`);
  lines.push(`- actionPointExpressionMissingCount 总量：${summary.coreAnswers.actionPointExpressionMissingCountTotal}`);
  lines.push(`- 可见已编译动作点总数：${summary.coreAnswers.visiblePlannedActionCountTotal}`);
  lines.push(`- finalNaturalParagraph：${summary.coreAnswers.finalNaturalParagraphCount}/${summary.samples.length}`);
  lines.push(`- firstDraftNonEmpty：${summary.coreAnswers.firstDraftNonEmptyCount}/${summary.samples.length}`);
  lines.push(`- firstDraft timeout：${summary.coreAnswers.firstDraftTimeoutCount}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 first_draft timeout 改善：${summary.coreAnswers.timeoutImprovedVsTask340Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 repair timeout 改善：${summary.coreAnswers.repairTimeoutImprovedVsTask340Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 repair 非空改善：${summary.coreAnswers.repairNonEmptyImprovedVsTask340Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 compiledGenerationTaskPlanUsed 改善：${summary.coreAnswers.compiledGenerationTaskPlanUsedImprovedVsTask340Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 actionPointExpression 改善：${summary.coreAnswers.actionPointExpressionImprovedVsTask340Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 naturalParagraphPlan 改善：${summary.coreAnswers.naturalParagraphPlanImprovedVsTask340Count}/${summary.samples.length}`);
  lines.push(`- 受众错位：${summary.coreAnswers.audienceMismatchCount}/${summary.samples.length}`);
  lines.push(`- prompt audience 不匹配：${summary.coreAnswers.promptAudienceModeMismatchCount}/${summary.samples.length}`);
  lines.push(`- repairInvoked：${summary.coreAnswers.repairInvokedCount}/${summary.samples.length}`);
  lines.push(`- repair 路由命中 DeepSeek v3.2：${summary.coreAnswers.repairRouteMatchedCount}/${summary.samples.length}`);
  lines.push(`- repairNonEmpty：${summary.coreAnswers.repairNonEmptyCount}/${summary.samples.length}`);
  lines.push(`- repair timeout：${summary.coreAnswers.repairTimeoutCount}/${summary.samples.length}`);
  lines.push(`- repair 主题漂移：${summary.coreAnswers.repairThemeDriftCount}/${summary.samples.length}`);
  lines.push(`- repair 受众漂移：${summary.coreAnswers.repairAudienceDriftCount}/${summary.samples.length}`);
  lines.push(`- repair/finisher 带偏结构化任务书：${summary.coreAnswers.repairBreaksStructuredPlanCount}/${summary.samples.length}`);
  lines.push(`- missing_required_point 仍存在：${summary.coreAnswers.missingRequiredPointStillPresentCount}/${summary.samples.length}`);
  lines.push(`- weather_action_missing 仍存在：${summary.coreAnswers.weatherActionMissingStillPresentCount}/${summary.samples.length}`);
  lines.push(`- 偏题疑似：${summary.coreAnswers.offTopicLikelyCount}/${summary.samples.length}`);
  lines.push(`- 固定属地词泄漏：${summary.coreAnswers.fixedLocalityLeakCount}/${summary.samples.length}`);
  lines.push(`- 证据文本泄漏：${summary.coreAnswers.evidenceLeakCount}/${summary.samples.length}`);
  lines.push(`- student_oral 最终家长群污染：${summary.coreAnswers.studentOralFinalContaminationCount}/3`);
  lines.push(`- parent_group 口吻保持：${summary.coreAnswers.parentGroupToneKeptCount}/1`);
  lines.push(`- 原始主题码标题：${summary.coreAnswers.rawThemeCodeTitleCount}/${summary.samples.length}`);
  lines.push(`- pending 主题自动切换：${summary.coreAnswers.pendingThemeAutoSwitchedCount}/${summary.samples.length}`);
  lines.push(`- dismissalStableCount：${summary.coreAnswers.dismissalStableCount}/${summary.coreAnswers.dismissalSampleCount}`);
  lines.push(`- 平均 first_draft providerElapsedMs：${summary.coreAnswers.averageFirstDraftElapsedMs}`);
  lines.push(`- 平均 first_draft frontendElapsedMs：${summary.coreAnswers.averageTotalElapsedMs}`);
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
    lines.push(`- compiledGenerationTaskPlan：\`${JSON.stringify(sample.handoff.compiledGenerationTaskPlan)}\``);
    lines.push(`- structuredTaskPlan：\`${JSON.stringify(sample.structuredTaskPlan)}\``);
    lines.push(`- promptContract：\`${JSON.stringify(sample.promptContract)}\``);
    lines.push(`- repair.route：\`${JSON.stringify(sample.repair.route)}\``);
    lines.push(`- repairQuality：\`${JSON.stringify(sample.repairQuality)}\``);
    lines.push(`- task342Comparison：\`${JSON.stringify(sample.task342Comparison)}\``);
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
    "## task_344 / TraceWatch：DeepSeek v3.2 首稿与 repair 真实对照测试 v1",
    "",
    `- 时间：${summary.generatedAt}`,
    "- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改 Pack 资产和 prompt；仅通过模型环境变量把 first_draft / repair 临时覆盖到 deepseek-v3.2。",
    `- 结论：${summary.projectConclusion}`,
    `- 核心结果：readyCandidate ${summary.coreAnswers.readyCandidateCount}/${summary.samples.length}，firstDraftNonEmpty ${summary.coreAnswers.firstDraftNonEmptyCount}/${summary.samples.length}，firstDraftTimeout ${summary.coreAnswers.firstDraftTimeoutCount}/${summary.samples.length}，repairNonEmpty ${summary.coreAnswers.repairNonEmptyCount}/${summary.samples.length}，repairTimeout ${summary.coreAnswers.repairTimeoutCount}/${summary.samples.length}，student_oral 最终家长群污染 ${summary.coreAnswers.studentOralFinalContaminationCount}，受控交付 ${summary.coreAnswers.controlledDeliveryCount}/${summary.samples.length}，平均首稿耗时 ${summary.coreAnswers.averageFirstDraftElapsedMs}ms。`,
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
  bus.lastTaskNumber = 344;
  bus.task_344 = {
    taskId: "task_344",
    title: "DeepSeek v3.2 首稿与 repair 真实对照测试 v1",
    status: "done",
    conclusion: summary.projectConclusion,
    summary: "临时把 School 真实链路中的 tr.first_draft 与 tr.repair 覆盖到 deepseek-v3.2，对照 task_342 Character 结果，验证首稿、repair、受众稳定性、主题保持和最终交付表现。",
    metrics: summary.coreAnswers,
    artifacts: [
      path.join(projectRoot, "scripts", "run-task-344-deepseek-v32-real-validation.js"),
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
  applyTask344RouteOverride(process.env);
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const compiledArtifacts = compileSchoolPackRequestArtifacts();
  const task342 = safeReadJson(task342Path, {});
  const baselineMap = buildBaselineMap(task342);
  const probe = await runTask313ArkChatSeed2ProviderProbe({ env: process.env });
  const repairProbe = await runTask313ArkChatSeed2ProviderProbe({
    env: {
      ...process.env,
      TR_FIRST_DRAFT_MODEL_PROVIDER: process.env.TR_REPAIR_MODEL_PROVIDER,
      TR_FIRST_DRAFT_MODEL_API_URL: process.env.TR_REPAIR_MODEL_API_URL,
      TR_FIRST_DRAFT_MODEL_NAME: process.env.TR_REPAIR_MODEL_NAME,
      TR_FIRST_DRAFT_MODEL_API_KEY: process.env.TR_REPAIR_MODEL_API_KEY,
      TR_FIRST_DRAFT_MODEL_AUTH_MODE: process.env.TR_REPAIR_MODEL_AUTH_MODE
    },
    messages: [
      {
        role: "system",
        content: "你是学校安全提醒修补节点。直接输出一小段修补后的中文正文，不要解释。"
      },
      {
        role: "user",
        content: "请把这句修成学生口头提醒：同学们，放学路上走斑马线，不追跑打闹。"
      }
    ]
  });
  const samples = [];

  for (const sample of buildSamples()) {
    console.error(`[task344] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, compiledArtifacts, baselineMap);
    samples.push(result);
    console.error(
      `[task344] done ${sample.sampleId} candidate=${result.managedRequest.candidateStatus} firstDraft=${result.firstDraft.route.mappedFailureClass || "ok"} repair=${result.repair.route.mappedFailureClass || "ok"} model=${result.firstDraft.route.modelName || "null"} bucket=${result.delivery.finalDeliveryBucket}`
    );
  }

  const summary = {
    taskId: "task_344",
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
      firstDraftApiKeyRedacted: redactSecret(process.env.TR_FIRST_DRAFT_MODEL_API_KEY || process.env.SCHOOL_SAFETY_LLM_API_KEY || ""),
      repairProvider: process.env.TR_REPAIR_MODEL_PROVIDER || "routing_profile_default",
      repairApiUrlConfigured: Boolean(process.env.TR_REPAIR_MODEL_API_URL),
      repairApiUrlSummary: process.env.TR_REPAIR_MODEL_API_URL || null,
      repairModel: process.env.TR_REPAIR_MODEL_NAME || null,
      repairApiKeyRedacted: redactSecret(process.env.TR_REPAIR_MODEL_API_KEY || process.env.SCHOOL_SAFETY_LLM_API_KEY || "")
    },
    sourceMaterialsReviewed: {
      task342Result: task342Path,
      task341Test: path.join(projectRoot, "test", "task-341-dismissal-compiled-task-plan-bridge.test.js"),
      task339Test: path.join(projectRoot, "test", "task-339-dismissal-structured-generation-task-plan.test.js"),
      requestCompiler: path.join(projectRoot, "packs", "school-safety", "request-compiler.js"),
      schoolPackRequestArtifacts: path.join(projectRoot, "modules", "dpf", "school-pack-request-artifacts.js"),
      llmNodeRouter: path.join(projectRoot, "modules", "tr", "llm-node-router.js"),
      llmHandoffBuilder: path.join(projectRoot, "modules", "tr", "llm-handoff-builder.js")
    },
    task342Baseline: {
      present: Boolean(task342?.samples?.length),
      coreAnswers: task342?.coreAnswers || null,
      projectConclusion: task342?.projectConclusion || null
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
    repairProbe: {
      provider: repairProbe.provider || null,
      apiUrlSummary: repairProbe.apiUrlSummary || null,
      modelName: repairProbe.model || null,
      providerInvoked: repairProbe.providerInvoked ?? null,
      transportInvoked: repairProbe.transportInvoked ?? null,
      httpStatus: repairProbe.httpStatus ?? null,
      responsePattern: repairProbe.responsePattern ?? null,
      contentLength: repairProbe.contentLength ?? 0,
      repairProbeNonEmpty: Boolean(repairProbe.firstDraftNonEmpty),
      rawFailureClass: repairProbe.rawFailureClass ?? null,
      mappedFailureClass: repairProbe.mappedFailureClass ?? null,
      providerErrorCategory: repairProbe.providerErrorCategory ?? null,
      providerErrorCode: repairProbe.providerErrorCode ?? null
    },
    compiledCandidateLayerSnapshot: buildCompiledSnapshot(compiledArtifacts),
    samples
  };

  summary.latencyDistribution = buildLatencyDistribution(samples);
  summary.coreAnswers = buildCoreAnswers(summary);
  summary.projectConclusion = buildProjectConclusion(summary);
  summary.completionStatement = "task_344 已完成 DeepSeek v3.2 首稿与 repair 真实对照测试，可判断它是否比 Character 更适合 School 的秒级首稿和秒级修补。";

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-DeepSeekV32真实模型对照测试-v1-task_344-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety DeepSeek v3.2 真实模型对照测试 v1\n\n${markdown}`, "utf8");
  updateMemory(summary, jsonPath, mdPath, docPath);
  updateBus(summary, jsonPath, mdPath, docPath);

  process.stdout.write(`${JSON.stringify({
    taskId: summary.taskId,
    probe: summary.probe,
    repairProbe: summary.repairProbe,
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
