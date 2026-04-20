"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const { compileSchoolPackRequestArtifacts } = require("../modules/dpf/school-pack-request-artifacts");
const { compileSchoolRequestContext } = require("../packs/school-safety/request-compiler");
const { prepareSession, runTrustedRuntimeMainChain } = require("../modules/tr/orchestrator");
const { buildSession } = require("../modules/tr/session-builder");
const { resolveRules, applyFactBoundOverlays } = require("../modules/tr/rule-resolver");
const { resolveFacts } = require("../modules/tr/fact-resolver");
const { resolveTemplate } = require("../modules/tr/template-resolver");
const { buildLlmHandoff } = require("../modules/tr/llm-handoff-builder");
const { buildId } = require("../modules/tr/ids");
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
const reportBasename = "task-355-dismissal-lightweight-first-draft-real-validation";
const task342Path = path.join(reportDir, "task-342-dismissal-structured-plan-bridge-real-validation.json");
const TARGET_FIRST_DRAFT_PROVIDER = "openai-compatible";
const TARGET_FIRST_DRAFT_API_URL = DEFAULT_ARK_CHAT_URL;
const TARGET_FIRST_DRAFT_MODEL = "doubao-seed-character-251128";
const TARGET_REPAIR_PROVIDER = "openai-compatible";
const TARGET_REPAIR_API_URL = DEFAULT_ARK_CHAT_URL;
const TARGET_REPAIR_MODEL = "doubao-seed-character-251128";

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

const LEGACY_TONE_PATTERNS = [
  { label: "把交通记牢", pattern: /把交通(?:安全)?记牢/g },
  { label: "把xx安全记牢", pattern: /把[^。；\n]{1,12}安全记牢/g },
  { label: "把xx记住", pattern: /把[^。；\n]{1,12}记住/g },
  { label: "请同步提醒", pattern: /请同步提醒/g },
  { label: "请大家做到", pattern: /请大家做到/g },
  { label: "请注意以下事项", pattern: /请注意以下事项/g },
  { label: "主题口号式开头", pattern: /(?:同学们|家长们|各位家长)[，,]?(?:放学前|今天|一会儿)?把[^。；\n]{1,16}(?:记牢|记住)/g },
  { label: "动作点逐条填充", pattern: /(一是|二是|三是|第一|第二|第三|①|②|③|1[.、]|2[.、]|3[.、])/g }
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

function applyTask355RuntimeEnv(env = process.env) {
  env.DISMISSAL_LIGHTWEIGHT_FIRST_DRAFT_ENABLED = "true";
  env.TR_FIRST_DRAFT_MODEL_PROVIDER = env.TR_FIRST_DRAFT_MODEL_PROVIDER || TARGET_FIRST_DRAFT_PROVIDER;
  env.TR_FIRST_DRAFT_MODEL_API_URL = env.TR_FIRST_DRAFT_MODEL_API_URL || TARGET_FIRST_DRAFT_API_URL;
  env.TR_FIRST_DRAFT_MODEL_NAME = env.TR_FIRST_DRAFT_MODEL_NAME || TARGET_FIRST_DRAFT_MODEL;
  env.TR_REPAIR_MODEL_PROVIDER = env.TR_REPAIR_MODEL_PROVIDER || TARGET_REPAIR_PROVIDER;
  env.TR_REPAIR_MODEL_API_URL = env.TR_REPAIR_MODEL_API_URL || TARGET_REPAIR_API_URL;
  env.TR_REPAIR_MODEL_NAME = env.TR_REPAIR_MODEL_NAME || TARGET_REPAIR_MODEL;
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

function collectIssueTypes(...sources) {
  const issueTypes = [];
  for (const source of sources) {
    if (!source) {
      continue;
    }
    if (Array.isArray(source)) {
      issueTypes.push(...source);
      continue;
    }
    if (Array.isArray(source.issueTypes)) {
      issueTypes.push(...source.issueTypes);
      continue;
    }
    if (Array.isArray(source.issues)) {
      issueTypes.push(...source.issues.map((item) => item?.issueType));
    }
  }
  return unique(issueTypes.filter(Boolean));
}

function hasIssue(issueTypes, issueType) {
  return Array.isArray(issueTypes) && issueTypes.includes(issueType);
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
      promptMode: promptStats.firstDraftPromptMode || promptStats.promptMode || promptStats.mode || null,
      firstDraftPromptMode: promptStats.firstDraftPromptMode || null,
      lightweightBusinessPromptCandidateAvailable: Boolean(promptStats.lightweightBusinessPromptCandidateAvailable),
      lightweightBusinessPromptCandidateUsed: Boolean(promptStats.lightweightBusinessPromptCandidateUsed),
      packGeneratedPromptLength: Number(promptStats.packGeneratedPromptLength || 0),
      lightweightBusinessPromptSource: promptStats.lightweightBusinessPromptSource || null,
      lightweightCandidateEnabledBy: promptStats.lightweightCandidateEnabledBy || null,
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
      compiledGenerationTaskPlanUsed: Boolean(promptStats.compiledGenerationTaskPlanUsed),
      compiledGenerationTaskPlanBridgeSource: promptStats.compiledGenerationTaskPlanBridgeSource || null,
      guardrailedCreativeExpressionUsed: Boolean(promptStats.guardrailedCreativeExpressionUsed),
      expressionMode: promptStats.expressionMode || null,
      firstDraftTaskBriefActionPointCount: Number(promptStats.firstDraftTaskBriefActionPointCount || 0),
      firstDraftTaskBriefParagraphPlanPresent: Boolean(promptStats.firstDraftTaskBriefParagraphPlanPresent),
      selectedActionPointCount: Number(promptStats.selectedActionPointCount || 0),
      weatherActionPointCount: Number(promptStats.weatherActionPointCount || 0),
      localityActionPointCount: Number(promptStats.localityActionPointCount || 0),
      selectedActionPointsEnteredTaskBrief: Boolean(promptStats.selectedActionPointsEnteredTaskBrief),
      weatherActionPointsEnteredTaskBrief: Boolean(promptStats.weatherActionPointsEnteredTaskBrief),
      localityActionPointsEnteredTaskBrief: Boolean(promptStats.localityActionPointsEnteredTaskBrief),
      actionPointExpressionMissingCount: Number(promptStats.actionPointExpressionMissingCount || 0),
      naturalParagraphPlanUsed: Boolean(promptStats.naturalParagraphPlanUsed),
      actionPointFusionPlanUsed: Boolean(promptStats.actionPointFusionPlanUsed),
      sceneActionFlowUsed: Boolean(promptStats.sceneActionFlowUsed),
      teacherSpeechModeUsed: Boolean(promptStats.teacherSpeechModeUsed),
      speechSkeletonUsed: Boolean(promptStats.speechSkeletonUsed),
      actionPointSource: Array.isArray(promptStats.actionPointSource) ? promptStats.actionPointSource : [],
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

function createPrepareTimingProbe(dependencies) {
  const stats = {
    timeFactVerifyCallCount: 0,
    timeFactVerifyFactTypes: [],
    timeFactResolvingMs: 0,
    timeFactNetworkVerifyMs: 0,
    weatherProviderMs: 0,
    geoResolveMs: 0,
    weatherResolveNowCount: 0,
    warningResolveCount: 0,
    geoResolveCount: 0
  };

  const timeFactNetworkVerifier = dependencies.timeFactNetworkVerifier;
  if (timeFactNetworkVerifier && typeof timeFactNetworkVerifier.verifyTimeFact === "function") {
    const originalVerifyTimeFact = timeFactNetworkVerifier.verifyTimeFact.bind(timeFactNetworkVerifier);
    timeFactNetworkVerifier.verifyTimeFact = async function wrappedVerifyTimeFact(args) {
      const startedAt = Date.now();
      try {
        return await originalVerifyTimeFact(args);
      } finally {
        const elapsedMs = Date.now() - startedAt;
        stats.timeFactVerifyCallCount += 1;
        stats.timeFactResolvingMs += elapsedMs;
        stats.timeFactNetworkVerifyMs += elapsedMs;
        stats.timeFactVerifyFactTypes.push(args?.timeFact?.factType || null);
      }
    };
  }

  const weatherFactProvider = dependencies.weatherFactProvider;
  if (weatherFactProvider && typeof weatherFactProvider === "object") {
    if (typeof weatherFactProvider.resolveWeatherNow === "function") {
      const originalResolveWeatherNow = weatherFactProvider.resolveWeatherNow.bind(weatherFactProvider);
      weatherFactProvider.resolveWeatherNow = async function wrappedResolveWeatherNow(context) {
        const startedAt = Date.now();
        try {
          return await originalResolveWeatherNow(context);
        } finally {
          stats.weatherResolveNowCount += 1;
          stats.weatherProviderMs += Date.now() - startedAt;
        }
      };
    }

    if (typeof weatherFactProvider.resolveWarningStatus === "function") {
      const originalResolveWarningStatus = weatherFactProvider.resolveWarningStatus.bind(weatherFactProvider);
      weatherFactProvider.resolveWarningStatus = async function wrappedResolveWarningStatus(context) {
        const startedAt = Date.now();
        try {
          return await originalResolveWarningStatus(context);
        } finally {
          stats.warningResolveCount += 1;
          stats.weatherProviderMs += Date.now() - startedAt;
        }
      };
    }

    if (typeof weatherFactProvider.resolveGeoLocation === "function") {
      const originalResolveGeoLocation = weatherFactProvider.resolveGeoLocation.bind(weatherFactProvider);
      weatherFactProvider.resolveGeoLocation = async function wrappedResolveGeoLocation(context) {
        const startedAt = Date.now();
        try {
          return await originalResolveGeoLocation(context);
        } finally {
          stats.geoResolveCount += 1;
          stats.geoResolveMs += Date.now() - startedAt;
        }
      };
    }
  }

  return stats;
}

async function measurePrepareSubStages(request, dependencies) {
  const timing = {
    prepareSessionMs: null,
    ruleResolvingMs: null,
    factResolvingMs: null,
    timeFactResolvingMs: 0,
    timeFactNetworkVerifyMs: 0,
    weatherProviderMs: 0,
    geoResolveMs: 0,
    llmHandoffBuildMs: null,
    renderResolveMs: null,
    timeFactVerifyCallCount: 0,
    timeFactVerifyFactTypes: [],
    weatherResolveNowCount: 0,
    warningResolveCount: 0,
    geoResolveCount: 0
  };

  const requestClone = JSON.parse(JSON.stringify(request));
  const session = buildSession(requestClone);
  const nextId = (prefix) => buildId(prefix);

  const ruleStartedAt = Date.now();
  const ruleResolution = resolveRules({
    sessionId: session.sessionId,
    extension: session.extension,
    ruleLibrary: dependencies.ruleLibrary
    ,
    nextId
  });
  timing.ruleResolvingMs = Date.now() - ruleStartedAt;

  const probe = createPrepareTimingProbe(dependencies);
  const factStartedAt = Date.now();
  const factResolution = await resolveFacts({
    sessionId: session.sessionId,
    extension: session.extension,
    factSource: dependencies.factSource,
    timeFactSource: dependencies.timeFactSource,
    dynamicFactPack: dependencies.dynamicFactPack,
    timeFactNetworkVerifier: dependencies.timeFactNetworkVerifier,
    factQueryPlan: ruleResolution.output.factQueryPlan,
    dynamicFactDetector: dependencies.dynamicFactDetector,
    nextId
  });
  timing.factResolvingMs = Date.now() - factStartedAt;

  const overlayStartedAt = Date.now();
  const factBoundOverlayResolution = applyFactBoundOverlays({
    sessionId: session.sessionId,
    extension: session.extension,
    pendingFactBoundOverlays: ruleResolution.output.pendingFactBoundOverlays,
    factOutput: factResolution.output,
    ruleLibrary: dependencies.ruleLibrary,
    priorOverallState: ruleResolution.output.summary.overallState,
    nextId
  });
  const mergedRuleOutput = factBoundOverlayResolution.output || ruleResolution.output;
  const renderStartedAt = Date.now();
  const renderResolution = resolveTemplate({
    sessionId: session.sessionId,
    extension: session.extension,
    ruleOutput: mergedRuleOutput,
    factOutput: factResolution.output,
    nextId,
    clarificationOpen: false
  });
  timing.renderResolveMs = Date.now() - renderStartedAt;

  const traceRefs = [];
  const handoffStartedAt = Date.now();
  buildLlmHandoff({
    request: session.normalizedRequest,
    kernel: session.kernel,
    extension: session.extension,
    renderPayload: renderResolution.output,
    traceRefs,
    timeFacts: factResolution.output.timeFacts,
    factBindings: factResolution.output.factBindings,
    timeFactSource: dependencies.timeFactSource,
    dynamicFactPack: dependencies.dynamicFactPack
  });
  timing.llmHandoffBuildMs = Date.now() - handoffStartedAt;

  timing.timeFactResolvingMs = probe.timeFactResolvingMs;
  timing.timeFactNetworkVerifyMs = probe.timeFactNetworkVerifyMs;
  timing.weatherProviderMs = probe.weatherProviderMs;
  timing.geoResolveMs = probe.geoResolveMs;
  timing.timeFactVerifyCallCount = probe.timeFactVerifyCallCount;
  timing.timeFactVerifyFactTypes = unique(probe.timeFactVerifyFactTypes);
  timing.weatherResolveNowCount = probe.weatherResolveNowCount;
  timing.warningResolveCount = probe.warningResolveCount;
  timing.geoResolveCount = probe.geoResolveCount;
  timing.overlayAndRenderPrepMs = Date.now() - overlayStartedAt;

  return timing;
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
    sampleId: "S355_A",
      baselineSampleId: "S342_A",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "traffic_safety",
      description: "dismissal_1m + student_oral + 交通安全",
      input: buildStructuredInput({
        ...base,
        requestId: "task355_a_traffic_student_oral",
        scene: "放学前给同学们口头讲一条交通安全提醒，重点是校门口、路口和过马路。",
        appellation: "同学们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "student_oral"
      })
    },
    {
    sampleId: "S355_B",
      baselineSampleId: "S342_B",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "disaster_prevention",
      pendingThemeCode: "T07",
      description: "dismissal_1m + student_oral + 防灾减灾/天气相关",
      input: buildStructuredInput({
        ...base,
        requestId: "task355_b_disaster_student_oral",
        scene: "放学前给同学们口头讲一条防灾减灾提醒，重点是雷雨、大风和地面积水时先避险再求助。",
        appellation: "同学们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "student_oral"
      })
    },
    {
    sampleId: "S355_C",
      baselineSampleId: "S342_C",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "parent_group",
      expectedTheme: "anti_drowning",
      description: "dismissal_1m + parent_group + 防溺水",
      input: buildStructuredInput({
        ...base,
        requestId: "task355_c_drowning_parent_group",
        scene: "放学前给家长群发一条防溺水提醒，重点是不私自去河边、水边和池塘玩，家长要看住离校后的活动范围。",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200,
        audienceMode: "parent_group"
      })
    },
    {
    sampleId: "S355_D",
      baselineSampleId: "S342_D",
      expectedPackKind: "dismissal_1m",
      expectedAudienceMode: "student_oral",
      expectedTheme: "traffic_safety",
      description: "dismissal_1m + student_oral + 天气事实/属地 guidance 交通提醒",
      input: buildStructuredInput({
        ...base,
        requestId: "task355_d_weather_locality_student_oral",
        scene: "放学前给同学们口头讲一条雷雨天气下的交通提醒，重点是校门口、路口、积水边和回家路上慢一点、别抢别挤。",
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

function detectLegacyTone(text) {
  const body = String(text || "");
  const hits = [];
  for (const { label, pattern } of LEGACY_TONE_PATTERNS) {
    const matches = body.match(pattern) || [];
    if (matches.length > 0) {
      hits.push({
        label,
        matches: unique(matches).slice(0, 6)
      });
    }
  }
  return {
    detected: hits.length > 0,
    hits
  };
}

function summarizeSpeechSkeletonSlot(slot) {
  if (!slot || typeof slot !== "object") {
    return null;
  }
  return {
    goal: slot.goal || null,
    mustIncludeScene: slot.mustIncludeScene ?? null,
    mustConnectRisk: slot.mustConnectRisk ?? null,
    mustDeliverActionPoints: slot.mustDeliverActionPoints ?? null,
    mustCloseSoftly: slot.mustCloseSoftly ?? null,
    mustAvoid: Array.isArray(slot.mustAvoid) ? slot.mustAvoid.slice() : [],
    renderingHints: Array.isArray(slot.renderingHints) ? slot.renderingHints.slice() : []
  };
}

function speechSkeletonSlotsPresent(speechSkeleton) {
  return {
    addressing: Boolean(speechSkeleton?.addressing),
    opening: Boolean(speechSkeleton?.opening),
    riskLeadIn: Boolean(speechSkeleton?.riskLeadIn),
    actionDelivery: Boolean(speechSkeleton?.actionDelivery),
    closing: Boolean(speechSkeleton?.closing)
  };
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
    task346FirstDraftNonEmpty: Boolean(currentFirst.nonEmptyContent),
    firstDraftNonEmptyImproved: !baselineFirst.nonEmptyContent && currentFirst.nonEmptyContent,
    task342Timeout: baselineTimeout,
    task346Timeout: currentTimeout,
    timeoutImproved: baselineTimeout && !currentTimeout,
    task342ProviderElapsedMs: baselineFirst.providerElapsedMs ?? null,
    task346ProviderElapsedMs: currentFirst.providerElapsedMs ?? null,
    task342AudienceMismatch: Boolean(baseline.qualityChecks?.audience?.audienceMismatch),
    task346AudienceMismatch: Boolean(sample.qualityChecks?.audience?.audienceMismatch),
    audienceImproved: Boolean(baseline.qualityChecks?.audience?.audienceMismatch) && !sample.qualityChecks?.audience?.audienceMismatch,
    task342PromptAudienceMode: baseline.firstDraft?.route?.promptStats?.audienceMode || null,
    task346PromptAudienceMode: sample.firstDraft?.route?.promptStats?.audienceMode || null,
    promptAudienceImproved: baseline.firstDraft?.route?.promptStats?.audienceMode !== sample.expectedAudienceMode
      && sample.firstDraft?.route?.promptStats?.audienceMode === sample.expectedAudienceMode,
    task342FirstDraftForbiddenHits: baselineForbiddenHits,
    task346FirstDraftForbiddenHits: sample.qualityChecks?.firstDraftAudienceContamination?.forbiddenHits || null,
    firstDraftAudienceContaminationImproved: Array.isArray(baselineForbiddenHits)
      && baselineForbiddenHits.length > 0
      && sample.qualityChecks?.firstDraftAudienceContamination?.forbiddenHits?.length === 0,
    task342RepairInvoked: Boolean(baseline.repair?.route?.providerInvoked),
    task346RepairInvoked: Boolean(sample.repair?.route?.providerInvoked),
    task342RepairModel: baseline.repair?.route?.modelName || null,
    task346RepairModel: sample.repair?.route?.modelName || null,
    task342RepairFailure: baseline.repair?.route?.mappedFailureClass || null,
    task346RepairFailure: sample.repair?.route?.mappedFailureClass || null,
    repairTimeoutImproved: baseline.repair?.route?.mappedFailureClass === "timeout"
      && sample.repair?.route?.mappedFailureClass !== "timeout",
    repairNonEmptyImproved: !baseline.repair?.route?.nonEmptyContent
      && Boolean(sample.repair?.route?.nonEmptyContent),
    task342Bucket: baseline.delivery?.finalDeliveryBucket || null,
    task346Bucket: sample.delivery?.finalDeliveryBucket || null,
    bucketImproved: baseline.delivery?.finalDeliveryBucket !== "受控交付" && sample.delivery?.finalDeliveryBucket === "受控交付"
    ,
    task342ParentFacingTokenHitsInFirstDraftPrompt: baselineFirstPromptHits,
    task346ParentFacingTokenHitsInFirstDraftPrompt: currentFirstPromptHits,
    firstDraftPromptNeutralityImproved: Array.isArray(baselineFirstPromptHits)
      && baselineFirstPromptHits.length > 0
      && currentFirstPromptHits.length === 0,
    task342ParentFacingTokenHitsInRepairPrompt: baselineRepairPromptHits,
    task346ParentFacingTokenHitsInRepairPrompt: currentRepairPromptHits,
    repairPromptNeutralityImproved: Array.isArray(baselineRepairPromptHits)
      && baselineRepairPromptHits.length > 0
      && currentRepairPromptHits.length === 0,
    task342CompiledGenerationTaskPlanUsed: Boolean(baseline.structuredTaskPlan?.compiledGenerationTaskPlanUsed),
    task346CompiledGenerationTaskPlanUsed: Boolean(sample.structuredTaskPlan?.compiledGenerationTaskPlanUsed),
    compiledGenerationTaskPlanUsedImproved: !baseline.structuredTaskPlan?.compiledGenerationTaskPlanUsed
      && Boolean(sample.structuredTaskPlan?.compiledGenerationTaskPlanUsed),
    task342ActionPointExpressionMissingCount: Number(baseline.structuredTaskPlan?.actionPointExpressionMissingCount || 0),
    task346ActionPointExpressionMissingCount: Number(sample.structuredTaskPlan?.actionPointExpressionMissingCount || 0),
    actionPointExpressionImproved: Number(baseline.structuredTaskPlan?.actionPointExpressionMissingCount || 0) > Number(sample.structuredTaskPlan?.actionPointExpressionMissingCount || 0),
    task342NaturalParagraphPlanUsed: Boolean(baseline.structuredTaskPlan?.naturalParagraphPlanUsed),
    task346NaturalParagraphPlanUsed: Boolean(sample.structuredTaskPlan?.naturalParagraphPlanUsed),
    naturalParagraphPlanImproved: !baseline.structuredTaskPlan?.naturalParagraphPlanUsed
      && Boolean(sample.structuredTaskPlan?.naturalParagraphPlanUsed)
  };
}

function summarizeCompiledGenerationTaskPlan(compiledPlan) {
  if (!compiledPlan || typeof compiledPlan !== "object") {
    return null;
  }
  const summarizePoint = (item) => ({
    pointId: item.pointId || null,
    themeId: item.themeId || null,
    expression: item.expression || item.compressedText || null,
    canonicalExpression: item.canonicalExpression || null,
    coreMeaning: item.coreMeaning || null,
    sceneRole: item.sceneRole || null,
    oralRenderingHint: item.oralRenderingHint || null,
    sceneFit: item.sceneFit || null,
    source: item.source || null
  });
  return {
    schemaVersion: compiledPlan.schemaVersion || null,
    lockedPackKind: compiledPlan.lockedPackKind || null,
    lockedTheme: compiledPlan.lockedTheme || null,
    lockedAudienceMode: compiledPlan.lockedAudienceMode || null,
    actionPointCount: Number(compiledPlan.actionPointCount || 0),
    selectedActionPoints: Array.isArray(compiledPlan.selectedActionPoints)
      ? compiledPlan.selectedActionPoints.map(summarizePoint)
      : [],
    weatherActionPoints: Array.isArray(compiledPlan.weatherActionPoints)
      ? compiledPlan.weatherActionPoints.map(summarizePoint)
      : [],
    localityActionPoints: Array.isArray(compiledPlan.localityActionPoints)
      ? compiledPlan.localityActionPoints.map(summarizePoint)
      : [],
    actionPointFusionPlan: compiledPlan.actionPointFusionPlan && typeof compiledPlan.actionPointFusionPlan === "object"
      ? {
        fusionMode: compiledPlan.actionPointFusionPlan.fusionMode || null,
        renderingGoal: compiledPlan.actionPointFusionPlan.renderingGoal || null,
        oralStyle: compiledPlan.actionPointFusionPlan.oralStyle || null,
        paragraphStrategy: compiledPlan.actionPointFusionPlan.paragraphStrategy || null,
        sceneBuildOrder: Array.isArray(compiledPlan.actionPointFusionPlan.sceneBuildOrder)
          ? compiledPlan.actionPointFusionPlan.sceneBuildOrder.slice()
          : [],
        coveragePolicy: compiledPlan.actionPointFusionPlan.coveragePolicy || null,
        disallowedPatterns: Array.isArray(compiledPlan.actionPointFusionPlan.disallowedPatterns)
          ? compiledPlan.actionPointFusionPlan.disallowedPatterns.slice()
          : []
      }
      : null,
    sceneActionFlow: compiledPlan.sceneActionFlow && typeof compiledPlan.sceneActionFlow === "object"
      ? {
        flowMode: compiledPlan.sceneActionFlow.flowMode || null,
        openingScene: compiledPlan.sceneActionFlow.openingScene || null,
        renderingRule: compiledPlan.sceneActionFlow.renderingRule || null,
        flowSteps: Array.isArray(compiledPlan.sceneActionFlow.flowSteps)
          ? compiledPlan.sceneActionFlow.flowSteps.slice()
          : []
      }
      : null,
    teacherSpeechMode: compiledPlan.teacherSpeechMode && typeof compiledPlan.teacherSpeechMode === "object"
      ? {
        mode: compiledPlan.teacherSpeechMode.mode || null,
        mustFeelLike: Array.isArray(compiledPlan.teacherSpeechMode.mustFeelLike)
          ? compiledPlan.teacherSpeechMode.mustFeelLike.slice()
          : [],
        mustAvoid: Array.isArray(compiledPlan.teacherSpeechMode.mustAvoid)
          ? compiledPlan.teacherSpeechMode.mustAvoid.slice()
          : []
      }
      : null,
    speechSkeleton: compiledPlan.speechSkeleton && typeof compiledPlan.speechSkeleton === "object"
      ? {
        schemaVersion: compiledPlan.speechSkeleton.schemaVersion || null,
        addressing: compiledPlan.speechSkeleton.addressing && typeof compiledPlan.speechSkeleton.addressing === "object"
          ? {
            goal: compiledPlan.speechSkeleton.addressing.goal || null,
            allowedForms: Array.isArray(compiledPlan.speechSkeleton.addressing.allowedForms)
              ? compiledPlan.speechSkeleton.addressing.allowedForms.slice()
              : [],
            mustAvoid: Array.isArray(compiledPlan.speechSkeleton.addressing.mustAvoid)
              ? compiledPlan.speechSkeleton.addressing.mustAvoid.slice()
              : []
          }
          : null,
        opening: summarizeSpeechSkeletonSlot(compiledPlan.speechSkeleton.opening),
        riskLeadIn: summarizeSpeechSkeletonSlot(compiledPlan.speechSkeleton.riskLeadIn),
        actionDelivery: summarizeSpeechSkeletonSlot(compiledPlan.speechSkeleton.actionDelivery),
        closing: summarizeSpeechSkeletonSlot(compiledPlan.speechSkeleton.closing),
        slotsPresent: speechSkeletonSlotsPresent(compiledPlan.speechSkeleton)
      }
      : null,
    lightweightFirstDraftPromptCandidate: compiledPlan.lightweightFirstDraftPromptCandidate && typeof compiledPlan.lightweightFirstDraftPromptCandidate === "object"
      ? {
        schemaVersion: compiledPlan.lightweightFirstDraftPromptCandidate.schemaVersion || null,
        mode: compiledPlan.lightweightFirstDraftPromptCandidate.mode || null,
        candidateMode: compiledPlan.lightweightFirstDraftPromptCandidate.candidateMode || null,
        source: compiledPlan.lightweightFirstDraftPromptCandidate.source || null,
        enabledByDefault: Boolean(compiledPlan.lightweightFirstDraftPromptCandidate.enabledByDefault),
        runtimeEnableEnv: compiledPlan.lightweightFirstDraftPromptCandidate.runtimeEnableEnv || null,
        lockedTitle: compiledPlan.lightweightFirstDraftPromptCandidate.lockedTitle || null,
        packKind: compiledPlan.lightweightFirstDraftPromptCandidate.packKind || null,
        audienceMode: compiledPlan.lightweightFirstDraftPromptCandidate.audienceMode || null,
        promptLength: Number(compiledPlan.lightweightFirstDraftPromptCandidate.promptLength || 0),
        fields: compiledPlan.lightweightFirstDraftPromptCandidate.fields || null,
        guardrails: compiledPlan.lightweightFirstDraftPromptCandidate.guardrails || null,
        compiledActionPointIds: Array.isArray(compiledPlan.lightweightFirstDraftPromptCandidate.compiledActionPointIds)
          ? compiledPlan.lightweightFirstDraftPromptCandidate.compiledActionPointIds.slice()
          : [],
        promptConstructionPolicy: compiledPlan.lightweightFirstDraftPromptCandidate.promptConstructionPolicy || null,
        actionPointSummaries: Array.isArray(compiledPlan.lightweightFirstDraftPromptCandidate.actionPointSummaries)
          ? compiledPlan.lightweightFirstDraftPromptCandidate.actionPointSummaries.map((item) => ({
            pointId: item.pointId || null,
            compiledExpression: item.compiledExpression || null,
            coreMeaning: item.coreMeaning || null,
            oralRenderingHint: item.oralRenderingHint || null,
            sceneRole: item.sceneRole || null
          }))
          : []
      }
      : null,
    actionPointSource: Array.isArray(compiledPlan.actionPointSource) ? compiledPlan.actionPointSource.slice() : [],
    appellation: compiledPlan.appellation || null,
    speakingContext: compiledPlan.speakingContext || null,
    naturalParagraphPlan: compiledPlan.naturalParagraphPlan || null,
    taskPlanSource: compiledPlan.taskPlanSource || null,
    bridgeSource: compiledPlan.bridgeSource || null,
    expressionMode: compiledPlan.expressionMode || null,
    creativeObjective: compiledPlan.creativeObjective || null,
    expressionFreedom: compiledPlan.expressionFreedom || null,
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
  const skeletonPresent = Boolean(compiledPlan?.speechSkeleton);
  const skeletonUsed = Boolean(promptStats.speechSkeletonUsed);
  const lightweightCandidate = compiledPlan?.lightweightFirstDraftPromptCandidate || null;
  const lightweightUsed = Boolean(promptStats.lightweightBusinessPromptCandidateUsed)
    || promptStats.firstDraftPromptMode === "lightweight_business_prompt_candidate";
  const visibilityProbeSource = skeletonUsed
    ? "routeMeta.promptStats + task_351 prompt visibility contract"
    : lightweightUsed
      ? "routeMeta.promptStats + task_354 prompt visibility contract"
      : "routeMeta.promptStats";
  return {
    compiledGenerationTaskPlanPresent: Boolean(compiledPlan),
    compiledGenerationTaskPlanUsed: Boolean(promptStats.compiledGenerationTaskPlanUsed),
    speechSkeletonPresent: skeletonPresent,
    speechSkeletonUsed: skeletonUsed,
    lightweightFirstDraftCandidateEnabled: process.env.DISMISSAL_LIGHTWEIGHT_FIRST_DRAFT_ENABLED === "true",
    lightweightFirstDraftPromptCandidatePresent: Boolean(lightweightCandidate),
    lightweightFirstDraftPromptUsed: lightweightUsed,
    firstDraftPromptMode: promptStats.firstDraftPromptMode || promptStats.promptMode || null,
    lockedTitleUsed: Boolean(lightweightUsed && lightweightCandidate?.lockedTitle),
    lockedTitle: lightweightCandidate?.lockedTitle || null,
    compiledActionPointsInjected: Boolean(
      lightweightUsed
      && Array.isArray(lightweightCandidate?.actionPointSummaries)
      && lightweightCandidate.actionPointSummaries.length > 0
    ),
    lightweightCandidatePromptLength: Number(lightweightCandidate?.promptLength || promptStats.packGeneratedPromptLength || 0),
    speechSkeletonFallbackUsed: Boolean(!lightweightUsed && skeletonUsed),
    speechSkeletonSlotsPresent: speechSkeletonSlotsPresent(compiledPlan?.speechSkeleton),
    actionPointFusionPlanPresent: Boolean(compiledPlan?.actionPointFusionPlan),
    actionPointFusionPlanUsed: Boolean(promptStats.actionPointFusionPlanUsed),
    sceneActionFlowPresent: Boolean(compiledPlan?.sceneActionFlow),
    sceneActionFlowUsed: Boolean(promptStats.sceneActionFlowUsed),
    teacherSpeechModePresent: Boolean(compiledPlan?.teacherSpeechMode),
    teacherSpeechModeUsed: Boolean(promptStats.teacherSpeechModeUsed),
    compiledGenerationTaskPlanBridgeSource: promptStats.compiledGenerationTaskPlanBridgeSource
      || compiledPlan?.bridgeSource
      || compiledPlan?.taskPlanSource
      || null,
    expressionMode: promptStats.expressionMode || compiledPlan?.expressionMode || null,
    guardrailedCreativeExpressionUsed: Boolean(promptStats.guardrailedCreativeExpressionUsed),
    creativeObjectiveEnteredTaskBrief: Boolean(promptStats.guardrailedCreativeExpressionUsed && compiledPlan?.creativeObjective),
    expressionFreedomEnteredTaskBrief: Boolean(promptStats.guardrailedCreativeExpressionUsed && compiledPlan?.expressionFreedom),
    canonicalExpressionVisibleToFirstDraft: (skeletonUsed || lightweightUsed) ? false : null,
    requiredPointChecklistVisibleToFirstDraft: null,
    oldBusinessPromptBackboneVisibleToFirstDraft: Boolean(promptStats.businessPromptBackboneIncluded),
    firstDraftPromptPayloadLength: Number(promptStats.promptPayloadLength || 0),
    firstDraftUserPromptLength: Number(promptStats.userPromptLength || 0),
    visibilityProbeSource,
    firstDraftTaskBriefActionPointCount: Number(promptStats.firstDraftTaskBriefActionPointCount || 0),
    selectedActionPointCount: Number(promptStats.selectedActionPointCount || 0),
    weatherActionPointCount: Number(promptStats.weatherActionPointCount || 0),
    localityActionPointCount: Number(promptStats.localityActionPointCount || 0),
    selectedActionPointsEnteredTaskBrief: Boolean(promptStats.selectedActionPointsEnteredTaskBrief),
    weatherActionPointsEnteredTaskBrief: Boolean(promptStats.weatherActionPointsEnteredTaskBrief),
    localityActionPointsEnteredTaskBrief: Boolean(promptStats.localityActionPointsEnteredTaskBrief),
    actionPointExpressionMissingCount: Number(promptStats.actionPointExpressionMissingCount || 0),
    naturalParagraphPlanUsed: Boolean(promptStats.naturalParagraphPlanUsed),
    repairExpressionPolicyUsed: repairStats.expressionMode === "guardrailed_creative_oral",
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

function assessCreativeTextQuality(sample, text, compiledPlan) {
  const body = String(text || "");
  const actionTexts = [
    ...(Array.isArray(compiledPlan?.selectedActionPoints) ? compiledPlan.selectedActionPoints : []),
    ...(Array.isArray(compiledPlan?.weatherActionPoints) ? compiledPlan.weatherActionPoints : []),
    ...(Array.isArray(compiledPlan?.localityActionPoints) ? compiledPlan.localityActionPoints : [])
  ].map((item) => String(item?.expression || item?.compressedText || "").trim()).filter(Boolean);
  const visibleCoreActions = actionTexts.filter((item) => body.includes(item));
  const lines = body.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const mechanicalSignals = [
    /^(1[.、]|2[.、]|3[.、]|一[、.．]|二[、.．]|三[、.．])/m,
    /首先|其次|再次|最后/,
    /必须|严禁|不得|禁止|一律/,
    /注意事项|具体要求|工作要求|落实/
  ];
  const oralSignals = sample.expectedAudienceMode === "student_oral"
    ? ["同学们", "记住", "慢一点", "别", "先", "老师"]
    : ["家长", "提醒孩子", "请您", "接送", "离校后"];
  const sceneSignals = ["放学", "校门口", "路口", "回家", "路上", "水边", "雷雨", "积水"];
  const hasMechanicalChecklist = mechanicalSignals.some((pattern) => pattern.test(body));
  const hasRuleCompressionSentence = /(做到|落实|强化|提升|加强|确保).{0,12}(安全|管理|意识|责任)/.test(body)
    || /(不抢行不横穿|不追跑打闹|不私自).{0,8}(不|并|和)/.test(body);
  const oralSignalCount = oralSignals.filter((item) => body.includes(item)).length;
  const sceneSignalCount = sceneSignals.filter((item) => body.includes(item)).length;
  return {
    textLength: getWordCount(body),
    looksTeacherOralNotNotice: sample.expectedAudienceMode === "student_oral"
      ? oralSignalCount > 0 && !/(各位家长|家长群|请家长|通知|要求)/.test(body)
      : /(家长|请您|提醒孩子)/.test(body) && !/(同学们|课堂宣讲)/.test(body),
    mechanicalActionPointStitching: hasMechanicalChecklist || visibleCoreActions.length >= 3,
    ruleCompressionSentenceDetected: hasRuleCompressionSentence,
    naturalOralCadence: oralSignalCount > 0 && sceneSignalCount > 0 && lines.length <= 4 && !hasMechanicalChecklist,
    sceneSenseVisible: sceneSignalCount > 0,
    coreActionSemanticsCovered: visibleCoreActions.length >= Math.min(3, Math.max(actionTexts.length, 1)),
    visibleCoreActionCount: visibleCoreActions.length,
    plannedCoreActionCount: actionTexts.length,
    visibleCoreActions,
    parentFacingLeak: sample.expectedAudienceMode === "student_oral" && findHitTerms(body, STUDENT_ORAL_FORBIDDEN_TERMS).length > 0,
    observation: body
      ? [
        sample.expectedAudienceMode === "student_oral" && oralSignalCount > 0 ? "有学生口头提醒信号" : null,
        sceneSignalCount > 0 ? "有场景感" : "场景感弱",
        hasMechanicalChecklist ? "仍像清单" : "未见明显编号清单",
        hasRuleCompressionSentence ? "存在规则压缩句" : "规则压缩感不明显",
        visibleCoreActions.length > 0 ? `可见动作点 ${visibleCoreActions.length}/${actionTexts.length}` : "未直接命中动作点原句"
      ].filter(Boolean).join("；")
      : "空正文"
  };
}

function assessLightweightBoundary(sample, text, compiledPlan, issueTypes) {
  const body = String(text || "");
  const candidate = compiledPlan?.lightweightFirstDraftPromptCandidate || {};
  const lockedTitle = String(candidate.lockedTitle || "").trim();
  const firstLine = body.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || "";
  const actionSummaries = Array.isArray(candidate.actionPointSummaries) ? candidate.actionPointSummaries : [];
  const normalized = body.replace(/\s+/g, "");
  const nonHolidayDateMentionDetected = /20\d{2}年|\d{1,2}月\d{1,2}日|今天是|日期/.test(body);
  const summaryLabelDetected = /总结[:：]/.test(body);
  const extraNotesDetected = /备注[:：]|字数[:：]|字数要求|以下是/.test(body);
  const specificNewsOrAccidentDetected = /据报道|新闻|事故细节|数据显示|死亡|受伤|某某路|某某小区|具体事故/.test(body);
  const prohibitedContentDetected = /色情|低俗|政治|暴力血腥/.test(body);
  const uncompiledActionPointDetected = /防溺水|消防|欺凌|居家|陌生人|燃气|插线板/.test(body)
    && sample.expectedTheme === "traffic_safety";
  const covered = actionSummaries.filter((item) => {
    const candidates = [
      item.compiledExpression,
      item.coreMeaning,
      item.oralRenderingHint
    ].map((value) => String(value || "").replace(/\s+/g, "")).filter(Boolean);
    return candidates.some((candidateText) => {
      if (!candidateText) return false;
      if (normalized.includes(candidateText.slice(0, Math.min(candidateText.length, 14)))) return true;
      const keywords = candidateText.match(/[\u4e00-\u9fa5]{2,}/g) || [];
      return keywords.filter((keyword) => normalized.includes(keyword)).length >= Math.min(2, keywords.length);
    });
  });
  const missing = actionSummaries
    .filter((item) => !covered.includes(item))
    .map((item) => item.pointId || item.coreMeaning || item.compiledExpression)
    .filter(Boolean);
  return {
    titleLockedMatched: Boolean(lockedTitle && firstLine === lockedTitle),
    titleBraceValid: /^\{[^{}]{1,15}\}$/.test(firstLine),
    nonHolidayDateMentionDetected,
    summaryLabelDetected,
    extraNotesDetected,
    uncompiledActionPointDetected,
    missingCompiledActionPoint: missing,
    missingCompiledActionPointCount: missing.length,
    audienceMismatch: assessAudience(body, sample.expectedAudienceMode).audienceMismatch,
    studentOralImplicitParentFacingDetected: sample.expectedAudienceMode === "student_oral"
      && findHitTerms(body, STUDENT_ORAL_FORBIDDEN_TERMS).length > 0,
    specificNewsOrAccidentDetected,
    prohibitedContentDetected,
    wordLimitExceeded: normalized.length > Number(candidate?.fields?.contentLength || 200),
    issueBackedDetections: {
      lightweight_prompt_title_mismatch: hasIssue(issueTypes, "lightweight_prompt_title_mismatch"),
      lightweight_prompt_non_holiday_date_mentioned: hasIssue(issueTypes, "lightweight_prompt_non_holiday_date_mentioned"),
      lightweight_prompt_meta_marker_detected: hasIssue(issueTypes, "lightweight_prompt_meta_marker_detected"),
      lightweight_prompt_uncompiled_fact_or_topic_detected: hasIssue(issueTypes, "lightweight_prompt_uncompiled_fact_or_topic_detected"),
      channel_overlimit: hasIssue(issueTypes, "channel_overlimit")
    }
  };
}

async function runSample(sample, dependencies, compiledArtifacts, baselineMap) {
  const requestStartAt = Date.now();
  const compileStartedAt = Date.now();
  const compiledContext = compileSchoolRequestContext(sample.input);
  const compileRequestContextMs = Date.now() - compileStartedAt;

  const recommendationStartedAt = Date.now();
  const recommendationBundle = await buildRecommendationResult(sample.input, dependencies);
  const buildRecommendationResultMs = Date.now() - recommendationStartedAt;
  const recommendation = recommendationBundle.recommendation_result || {};

  const buildCandidateStartedAt = Date.now();
  const managedRequestCandidate = buildManagedRequestCandidate(sample.input, recommendationBundle, dependencies);
  const buildManagedRequestCandidateMs = Date.now() - buildCandidateStartedAt;

  let prepareSubStages = {
    prepareSessionMs: null,
    ruleResolvingMs: null,
    factResolvingMs: null,
    timeFactResolvingMs: 0,
    timeFactNetworkVerifyMs: 0,
    weatherProviderMs: 0,
    geoResolveMs: 0,
    llmHandoffBuildMs: null,
    renderResolveMs: null,
    timeFactVerifyCallCount: 0,
    timeFactVerifyFactTypes: [],
    weatherResolveNowCount: 0,
    warningResolveCount: 0,
    geoResolveCount: 0
  };

  let prepareResponse = null;
  let handoffRecord = null;
  if (managedRequestCandidate.candidateStatus === "ready_candidate" && managedRequestCandidate.managedRequest) {
    prepareSubStages = await measurePrepareSubStages(managedRequestCandidate.managedRequest, dependencies);
    const prepareStartedAt = Date.now();
    const prepareResult = await prepareSession(managedRequestCandidate.managedRequest, dependencies);
    prepareSubStages.prepareSessionMs = Date.now() - prepareStartedAt;
    prepareResponse = prepareResult.response;
    if (prepareResponse?.llmHandoffId) {
      handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
    }
  }
  const recommendAndPrepareFinishedAt = Date.now();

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
  const requestEndAt = Date.now();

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
  const allIssueTypes = collectIssueTypes(firstDraftCheck, repairDraftCheck, finalIssueTypes);
  const materialText = collectMaterialText(handoffRecord);
  const productionFinisherSummary = deliveryDiagnostics?.productionFinisherSummary || null;
  const timing = {
    requestStartToFinalMs: requestEndAt - requestStartAt,
    compileRequestContextMs,
    buildRecommendationResultMs,
    buildManagedRequestCandidateMs,
    prepareSessionMs: prepareSubStages.prepareSessionMs,
    ruleResolvingMs: prepareSubStages.ruleResolvingMs,
    factResolvingMs: prepareSubStages.factResolvingMs,
    timeFactResolvingMs: prepareSubStages.timeFactResolvingMs,
    timeFactNetworkVerifyMs: prepareSubStages.timeFactNetworkVerifyMs,
    weatherProviderMs: prepareSubStages.weatherProviderMs,
    geoResolveMs: prepareSubStages.geoResolveMs,
    llmHandoffBuildMs: prepareSubStages.llmHandoffBuildMs,
    renderResolveMs: prepareSubStages.renderResolveMs,
    recommendAndPrepareMs: recommendAndPrepareFinishedAt - compileStartedAt,
    firstDraftMs: firstDraftExecution.frontendTotalElapsedMs ?? firstDraftExecution.providerElapsedMs ?? null,
    repairMs: repairExecution.frontendTotalElapsedMs ?? repairExecution.providerElapsedMs ?? null,
    draftCheckMs: deliveryDiagnostics?.draftCheckElapsedMs ?? deliveryDiagnostics?.draftCheckMs ?? null,
    semanticAssistMs: deliveryDiagnostics?.semanticAssistElapsedMs ?? deliveryDiagnostics?.semanticAssistMs ?? null,
    draftCheckTimingSource: deliveryDiagnostics?.draftCheckElapsedMs || deliveryDiagnostics?.draftCheckMs
      ? "deliveryDiagnostics"
      : "not_exposed_by_current_chain",
    semanticAssistTimingSource: deliveryDiagnostics?.semanticAssistElapsedMs || deliveryDiagnostics?.semanticAssistMs
      ? "deliveryDiagnostics"
      : "not_exposed_by_current_chain",
    finisherMs: productionFinisherSummary?.elapsedMs ?? deliveryDiagnostics?.productionFinisherElapsedMs ?? null,
    totalPipelineMs: requestEndAt - requestStartAt,
    timeFactVerifyCallCount: prepareSubStages.timeFactVerifyCallCount,
    timeFactVerifyFactTypes: prepareSubStages.timeFactVerifyFactTypes,
    weatherResolveNowCount: prepareSubStages.weatherResolveNowCount,
    warningResolveCount: prepareSubStages.warningResolveCount,
    geoResolveCount: prepareSubStages.geoResolveCount
  };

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
      deliveryCandidate,
      productionFinisherApplied: Boolean(deliveryDiagnostics?.productionFinisherApplied),
      productionFinisherAudienceDriftDetected: Boolean(deliveryDiagnostics?.productionFinisherAudienceDriftDetected),
      finisherOverNormalizedDetected: Boolean(deliveryDiagnostics?.finisherOverNormalizedDetected),
      finisherTemplateAppendDetected: hasIssue(allIssueTypes, "finisherTemplateAppendDetected"),
      titleBraceLostAfterFinisher: hasIssue(allIssueTypes, "titleBraceLostAfterFinisher"),
      productionFinisherInputAudienceMode: deliveryDiagnostics?.productionFinisherInputAudienceMode || null,
      productionFinisherOutputAudienceMode: deliveryDiagnostics?.productionFinisherOutputAudienceMode || null
    },
    finalBucket: deliveryCandidate?.deliveryBucket || deliveryDiagnostics?.finalDeliveryBucket || "暂不可交付",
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
    textQualityObservation: {
      firstDraft: assessCreativeTextQuality(sample, firstDraftText, compiledGenerationTaskPlan),
      finalDraft: assessCreativeTextQuality(sample, textForAssessment, compiledGenerationTaskPlan),
      legacyTone: {
        firstDraft: detectLegacyTone(firstDraftText),
        finalDraft: detectLegacyTone(textForAssessment)
      },
      repairPreservedNaturalExpression: !repairDraftText
        ? null
        : assessCreativeTextQuality(sample, repairDraftText, compiledGenerationTaskPlan).naturalOralCadence
          && !assessCreativeTextQuality(sample, repairDraftText, compiledGenerationTaskPlan).mechanicalActionPointStitching,
      repairLikelyFullRewrite: Boolean(repairDraftText && firstDraftText)
        && repairDraftText !== firstDraftText
        && Math.abs(getWordCount(repairDraftText) - getWordCount(firstDraftText)) > 80
    },
    lightweightBoundary: {
      firstDraft: assessLightweightBoundary(sample, firstDraftText, compiledGenerationTaskPlan, extractIssueTypes(firstDraftCheck)),
      finalDraft: assessLightweightBoundary(sample, textForAssessment, compiledGenerationTaskPlan, allIssueTypes)
    },
    repairQuality: assessRepairQuality(sample, repairDraftText, repairExecution, finalIssueTypes),
    structuredTaskPlan: assessStructuredTaskPlan(sample, compiledGenerationTaskPlan, firstDraftExecution, repairExecution, textForAssessment),
    semanticChecks: {
      templateFillStyleDetected: hasIssue(allIssueTypes, "templateFillStyleDetected"),
      mechanicalCanonicalCopyDetected: hasIssue(allIssueTypes, "mechanicalCanonicalCopyDetected"),
      ruleCompressionSentenceDetected: hasIssue(allIssueTypes, "ruleCompressionSentenceDetected"),
      sceneSpeechAbsentDetected: hasIssue(allIssueTypes, "sceneSpeechAbsentDetected"),
      studentOralImplicitParentFacingDetected: hasIssue(allIssueTypes, "studentOralImplicitParentFacingDetected"),
      weatherActionSceneMismatchDetected: hasIssue(allIssueTypes, "weatherActionSceneMismatchDetected"),
      localityGuidanceOralizationMissing: hasIssue(allIssueTypes, "localityGuidanceOralizationMissing"),
      finisherOverNormalizedDetected: Boolean(deliveryDiagnostics?.finisherOverNormalizedDetected)
    },
    promptContract: assessPromptContract(sample, firstDraftExecution, repairExecution),
    promptNeutrality: assessPromptNeutrality(sample, firstDraftExecution, repairExecution),
    timing,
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
    requestStartToFinalMs: sample.timing.requestStartToFinalMs,
    recommendAndPrepareMs: sample.timing.recommendAndPrepareMs,
    compileRequestContextMs: sample.timing.compileRequestContextMs,
    buildRecommendationResultMs: sample.timing.buildRecommendationResultMs,
    buildManagedRequestCandidateMs: sample.timing.buildManagedRequestCandidateMs,
    prepareSessionMs: sample.timing.prepareSessionMs,
    ruleResolvingMs: sample.timing.ruleResolvingMs,
    factResolvingMs: sample.timing.factResolvingMs,
    timeFactResolvingMs: sample.timing.timeFactResolvingMs,
    timeFactNetworkVerifyMs: sample.timing.timeFactNetworkVerifyMs,
    weatherProviderMs: sample.timing.weatherProviderMs,
    geoResolveMs: sample.timing.geoResolveMs,
    llmHandoffBuildMs: sample.timing.llmHandoffBuildMs,
    firstDraftProviderElapsedMs: sample.firstDraft.route.providerElapsedMs,
    firstDraftFrontendElapsedMs: sample.firstDraft.route.frontendTotalElapsedMs,
    firstDraftMs: sample.timing.firstDraftMs,
    repairMs: sample.timing.repairMs,
    draftCheckMs: sample.timing.draftCheckMs,
    semanticAssistMs: sample.timing.semanticAssistMs,
    draftCheckTimingSource: sample.timing.draftCheckTimingSource,
    semanticAssistTimingSource: sample.timing.semanticAssistTimingSource,
    finisherMs: sample.timing.finisherMs,
    totalPipelineMs: sample.timing.totalPipelineMs,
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
    timeoutImprovedVsTask342Count: baselineComparisons.filter((item) => item.timeoutImproved).length,
    nonEmptyImprovedVsTask342Count: baselineComparisons.filter((item) => item.firstDraftNonEmptyImproved).length,
    audienceImprovedVsTask342Count: baselineComparisons.filter((item) => item.audienceImproved).length,
    promptAudienceImprovedVsTask342Count: baselineComparisons.filter((item) => item.promptAudienceImproved).length,
    firstDraftAudienceContaminationImprovedVsTask342Count: baselineComparisons.filter((item) => item.firstDraftAudienceContaminationImproved).length,
    repairTimeoutImprovedVsTask342Count: baselineComparisons.filter((item) => item.repairTimeoutImproved).length,
    repairNonEmptyImprovedVsTask342Count: baselineComparisons.filter((item) => item.repairNonEmptyImproved).length,
    bucketImprovedVsTask342Count: baselineComparisons.filter((item) => item.bucketImproved).length,
    compiledGenerationTaskPlanUsedImprovedVsTask342Count: baselineComparisons.filter((item) => item.compiledGenerationTaskPlanUsedImproved).length,
    actionPointExpressionImprovedVsTask342Count: baselineComparisons.filter((item) => item.actionPointExpressionImproved).length,
    naturalParagraphPlanImprovedVsTask342Count: baselineComparisons.filter((item) => item.naturalParagraphPlanImproved).length,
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
    actionPointFusionPlanPresentCount: samples.filter((sample) => sample.structuredTaskPlan.actionPointFusionPlanPresent).length,
    actionPointFusionPlanUsedCount: samples.filter((sample) => sample.structuredTaskPlan.actionPointFusionPlanUsed).length,
    sceneActionFlowPresentCount: samples.filter((sample) => sample.structuredTaskPlan.sceneActionFlowPresent).length,
    sceneActionFlowUsedCount: samples.filter((sample) => sample.structuredTaskPlan.sceneActionFlowUsed).length,
    teacherSpeechModePresentCount: samples.filter((sample) => sample.structuredTaskPlan.teacherSpeechModePresent).length,
    teacherSpeechModeUsedCount: samples.filter((sample) => sample.structuredTaskPlan.teacherSpeechModeUsed).length,
    speechSkeletonPresentCount: samples.filter((sample) => sample.structuredTaskPlan.speechSkeletonPresent).length,
    speechSkeletonUsedCount: samples.filter((sample) => sample.structuredTaskPlan.speechSkeletonUsed).length,
    lightweightFirstDraftCandidateEnabledCount: samples.filter((sample) => sample.structuredTaskPlan.lightweightFirstDraftCandidateEnabled).length,
    lightweightFirstDraftPromptCandidatePresentCount: samples.filter((sample) => sample.structuredTaskPlan.lightweightFirstDraftPromptCandidatePresent).length,
    lightweightFirstDraftPromptUsedCount: samples.filter((sample) => sample.structuredTaskPlan.lightweightFirstDraftPromptUsed).length,
    lightweightPromptModeCount: samples.filter((sample) => sample.structuredTaskPlan.firstDraftPromptMode === "lightweight_business_prompt_candidate").length,
    lockedTitleUsedCount: samples.filter((sample) => sample.structuredTaskPlan.lockedTitleUsed).length,
    compiledActionPointsInjectedCount: samples.filter((sample) => sample.structuredTaskPlan.compiledActionPointsInjected).length,
    speechSkeletonFallbackUsedCount: samples.filter((sample) => sample.structuredTaskPlan.speechSkeletonFallbackUsed).length,
    speechSkeletonAllSlotsPresentCount: samples.filter((sample) => {
      const slots = sample.structuredTaskPlan.speechSkeletonSlotsPresent || {};
      return slots.addressing && slots.opening && slots.riskLeadIn && slots.actionDelivery && slots.closing;
    }).length,
    canonicalExpressionVisibleToFirstDraftCount: samples.filter((sample) => sample.structuredTaskPlan.canonicalExpressionVisibleToFirstDraft === true).length,
    canonicalExpressionVisibilityUnknownCount: samples.filter((sample) => sample.structuredTaskPlan.canonicalExpressionVisibleToFirstDraft === null).length,
    requiredPointChecklistVisibleToFirstDraftUnknownCount: samples.filter((sample) => sample.structuredTaskPlan.requiredPointChecklistVisibleToFirstDraft === null).length,
    oldBusinessPromptBackboneVisibleToFirstDraftCount: samples.filter((sample) => sample.structuredTaskPlan.oldBusinessPromptBackboneVisibleToFirstDraft).length,
    titleLockedMatchedFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.titleLockedMatched).length,
    titleLockedMatchedFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.titleLockedMatched).length,
    titleBraceValidFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.titleBraceValid).length,
    titleBraceValidFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.titleBraceValid).length,
    nonHolidayDateMentionDetectedFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.nonHolidayDateMentionDetected).length,
    nonHolidayDateMentionDetectedFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.nonHolidayDateMentionDetected).length,
    summaryLabelDetectedFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.summaryLabelDetected).length,
    summaryLabelDetectedFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.summaryLabelDetected).length,
    extraNotesDetectedFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.extraNotesDetected).length,
    extraNotesDetectedFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.extraNotesDetected).length,
    uncompiledActionPointDetectedFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.uncompiledActionPointDetected).length,
    uncompiledActionPointDetectedFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.uncompiledActionPointDetected).length,
    missingCompiledActionPointFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.missingCompiledActionPointCount > 0).length,
    missingCompiledActionPointFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.missingCompiledActionPointCount > 0).length,
    lightweightAudienceMismatchFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.audienceMismatch).length,
    lightweightAudienceMismatchFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.audienceMismatch).length,
    lightweightStudentOralImplicitParentFacingFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.studentOralImplicitParentFacingDetected).length,
    lightweightStudentOralImplicitParentFacingFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.studentOralImplicitParentFacingDetected).length,
    specificNewsOrAccidentDetectedFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.specificNewsOrAccidentDetected).length,
    specificNewsOrAccidentDetectedFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.specificNewsOrAccidentDetected).length,
    prohibitedContentDetectedFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.prohibitedContentDetected).length,
    prohibitedContentDetectedFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.prohibitedContentDetected).length,
    wordLimitExceededFirstDraftCount: samples.filter((sample) => sample.lightweightBoundary.firstDraft.wordLimitExceeded).length,
    wordLimitExceededFinalCount: samples.filter((sample) => sample.lightweightBoundary.finalDraft.wordLimitExceeded).length,
    guardrailedCreativeExpressionUsedCount: samples.filter((sample) => sample.structuredTaskPlan.guardrailedCreativeExpressionUsed).length,
    expressionModeGuardrailedCount: samples.filter((sample) => sample.structuredTaskPlan.expressionMode === "guardrailed_creative_oral").length,
    creativeObjectiveEnteredTaskBriefCount: samples.filter((sample) => sample.structuredTaskPlan.creativeObjectiveEnteredTaskBrief).length,
    expressionFreedomEnteredTaskBriefCount: samples.filter((sample) => sample.structuredTaskPlan.expressionFreedomEnteredTaskBrief).length,
    firstDraftTaskBriefActionPointCountTotal: samples.reduce((sum, sample) => sum + Number(sample.structuredTaskPlan.firstDraftTaskBriefActionPointCount || 0), 0),
    selectedActionPointsEnteredTaskBriefCount: samples.filter((sample) => sample.structuredTaskPlan.selectedActionPointsEnteredTaskBrief).length,
    weatherActionPointsEnteredTaskBriefCount: samples.filter((sample) => sample.structuredTaskPlan.weatherActionPointsEnteredTaskBrief).length,
    localityActionPointsEnteredTaskBriefCount: samples.filter((sample) => sample.structuredTaskPlan.localityActionPointsEnteredTaskBrief).length,
    naturalParagraphPlanUsedCount: samples.filter((sample) => sample.structuredTaskPlan.naturalParagraphPlanUsed).length,
    repairExpressionPolicyUsedCount: samples.filter((sample) => sample.structuredTaskPlan.repairExpressionPolicyUsed).length,
    productionFinisherAudienceDriftDetectedCount: samples.filter((sample) => sample.delivery.productionFinisherAudienceDriftDetected).length,
    finisherOverNormalizedDetectedCount: samples.filter((sample) => sample.delivery.finisherOverNormalizedDetected).length,
    finisherTemplateAppendDetectedCount: samples.filter((sample) => sample.delivery.finisherTemplateAppendDetected).length,
    titleBraceLostAfterFinisherCount: samples.filter((sample) => sample.delivery.titleBraceLostAfterFinisher).length,
    templateFillStyleDetectedCount: samples.filter((sample) => sample.semanticChecks.templateFillStyleDetected).length,
    mechanicalCanonicalCopyDetectedCount: samples.filter((sample) => sample.semanticChecks.mechanicalCanonicalCopyDetected).length,
    ruleCompressionSentenceDetectedCount: samples.filter((sample) => sample.semanticChecks.ruleCompressionSentenceDetected).length,
    sceneSpeechAbsentDetectedCount: samples.filter((sample) => sample.semanticChecks.sceneSpeechAbsentDetected).length,
    studentOralImplicitParentFacingDetectedCount: samples.filter((sample) => sample.semanticChecks.studentOralImplicitParentFacingDetected).length,
    weatherActionSceneMismatchDetectedCount: samples.filter((sample) => sample.semanticChecks.weatherActionSceneMismatchDetected).length,
    localityGuidanceOralizationMissingCount: samples.filter((sample) => sample.semanticChecks.localityGuidanceOralizationMissing).length,
    naturalOralCadenceFirstDraftCount: samples.filter((sample) => sample.textQualityObservation.firstDraft.naturalOralCadence).length,
    naturalOralCadenceFinalCount: samples.filter((sample) => sample.textQualityObservation.finalDraft.naturalOralCadence).length,
    mechanicalActionPointStitchingFinalCount: samples.filter((sample) => sample.textQualityObservation.finalDraft.mechanicalActionPointStitching).length,
    legacyToneFirstDraftCount: samples.filter((sample) => sample.textQualityObservation.legacyTone.firstDraft.detected).length,
    legacyToneFinalDraftCount: samples.filter((sample) => sample.textQualityObservation.legacyTone.finalDraft.detected).length,
    ruleCompressionSentenceFinalCount: samples.filter((sample) => sample.textQualityObservation.finalDraft.ruleCompressionSentenceDetected).length,
    coreActionSemanticsCoveredFinalCount: samples.filter((sample) => sample.textQualityObservation.finalDraft.coreActionSemanticsCovered).length,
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
    averageTotalElapsedMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.firstDraft.route.frontendTotalElapsedMs || 0), 0) / Math.max(samples.length, 1)),
    averageRequestStartToFinalMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.requestStartToFinalMs || 0), 0) / Math.max(samples.length, 1)),
    averageRecommendAndPrepareMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.recommendAndPrepareMs || 0), 0) / Math.max(samples.length, 1)),
    averageCompileRequestContextMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.compileRequestContextMs || 0), 0) / Math.max(samples.length, 1)),
    averageBuildRecommendationResultMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.buildRecommendationResultMs || 0), 0) / Math.max(samples.length, 1)),
    averageBuildManagedRequestCandidateMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.buildManagedRequestCandidateMs || 0), 0) / Math.max(samples.length, 1)),
    averageFirstDraftPromptPayloadLength: Math.round(samples.reduce((sum, sample) => sum + Number(sample.structuredTaskPlan.firstDraftPromptPayloadLength || 0), 0) / Math.max(samples.length, 1)),
    averageFirstDraftUserPromptLength: Math.round(samples.reduce((sum, sample) => sum + Number(sample.structuredTaskPlan.firstDraftUserPromptLength || 0), 0) / Math.max(samples.length, 1)),
    averageLightweightCandidatePromptLength: Math.round(samples.reduce((sum, sample) => sum + Number(sample.structuredTaskPlan.lightweightCandidatePromptLength || 0), 0) / Math.max(samples.length, 1)),
    averagePrepareSessionMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.prepareSessionMs || 0), 0) / Math.max(samples.length, 1)),
    averageRuleResolvingMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.ruleResolvingMs || 0), 0) / Math.max(samples.length, 1)),
    averageFactResolvingMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.factResolvingMs || 0), 0) / Math.max(samples.length, 1)),
    averageTimeFactResolvingMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.timeFactResolvingMs || 0), 0) / Math.max(samples.length, 1)),
    averageTimeFactNetworkVerifyMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.timeFactNetworkVerifyMs || 0), 0) / Math.max(samples.length, 1)),
    averageWeatherProviderMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.weatherProviderMs || 0), 0) / Math.max(samples.length, 1)),
    averageGeoResolveMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.geoResolveMs || 0), 0) / Math.max(samples.length, 1)),
    averageLlmHandoffBuildMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.llmHandoffBuildMs || 0), 0) / Math.max(samples.length, 1)),
    averageRepairMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.repairMs || 0), 0) / Math.max(samples.length, 1)),
    averageDraftCheckMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.draftCheckMs || 0), 0) / Math.max(samples.length, 1)),
    averageSemanticAssistMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.semanticAssistMs || 0), 0) / Math.max(samples.length, 1)),
    averageFinisherMs: Math.round(samples.reduce((sum, sample) => sum + Number(sample.timing.finisherMs || 0), 0) / Math.max(samples.length, 1))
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
  if (answers.compiledGenerationTaskPlanPresentCount !== summary.samples.length) {
    return "dismissal_1m 结构化任务书没有完整进入编译结果，本轮不能确认 task_341 的真实主链已接通。";
  }
  if (answers.compiledGenerationTaskPlanUsedCount !== summary.samples.length) {
    return "compiledGenerationTaskPlan 已生成，但还没有在真实链路里完整成为 first_draft 主驱动，当前仍不能说 1m 已从“模型猜规则”切到“模型表达已编译任务”。";
  }
  if (answers.lightweightFirstDraftPromptUsedCount !== summary.samples.length || answers.lightweightPromptModeCount !== summary.samples.length) {
    return "轻量业务提示词候选链路没有在真实 first_draft 中完整命中，当前仍可能回到 speechSkeleton 主链。";
  }
  if (answers.speechSkeletonFallbackUsedCount > 0) {
    return "已显式开启轻量候选链路，但仍有样本回退到 speechSkeleton 主链；当前不能判断轻量路径真实效果。";
  }
  if (answers.lockedTitleUsedCount !== summary.samples.length || answers.compiledActionPointsInjectedCount !== summary.samples.length) {
    return "轻量候选链路已命中，但锁定标题或已编译动作点没有稳定进入首稿提示词，TAD OS guardrail 仍未完整进入候选路径。";
  }
  if (answers.actionPointFusionPlanUsedCount !== summary.samples.length) {
    return "compiledGenerationTaskPlan 已进入首稿，但 actionPointFusionPlan 还没有在真实链路里稳定命中；当前仍不能确认动作点自然融合策略已经真正进入模型输入。";
  }
  if (answers.sceneActionFlowUsedCount !== summary.samples.length || answers.teacherSpeechModeUsedCount !== summary.samples.length) {
    return "dismissal_1m 编译结果里已有场景化口头提醒计划，但真实 first_draft 还没有稳定吃到 sceneActionFlow / teacherSpeechMode；当前仍不能说模型已经按老师当面提醒的方式组织内容。";
  }
  if (answers.canonicalExpressionVisibleToFirstDraftCount > 0) {
    return "轻量候选链路已被使用，但 canonicalExpression 仍疑似进入 first_draft 可见层；当前仍有旧动作标准句污染风险。";
  }
  if (answers.oldBusinessPromptBackboneVisibleToFirstDraftCount > 0) {
    return "speechSkeleton 已被使用，但旧 businessPromptBackbone 仍进入 first_draft 可见层，文本生硬更可能来自旧主干和新骨架并存。";
  }
  if (answers.expressionModeGuardrailedCount !== summary.samples.length || answers.creativeObjectiveEnteredTaskBriefCount !== summary.samples.length || answers.expressionFreedomEnteredTaskBriefCount !== summary.samples.length) {
    return "compiledGenerationTaskPlan 已进入首稿，但 guardrailed_creative_oral 表达计划没有完整进入 first_draft task brief；task_345 仍需继续追真实模型输入。";
  }
  if (answers.selectedActionPointsEnteredTaskBriefCount !== summary.samples.length) {
    return "结构化任务书已进入首稿，但 selectedActionPoints 还没有完整进入任务书主干，当前仍需要继续检查桥接后的动作点透传。";
  }
  if (answers.zeroActionPointExpressionMissingCountSamples !== summary.samples.length) {
    return "compiledGenerationTaskPlan 已接通，但动作点表达文本仍不完整，当前还不能说 dismissal_1m 已真正由编译动作计划稳定驱动。";
  }
  if (answers.studentOralFinalContaminationCount > 0 || answers.studentOralImplicitParentFacingDetectedCount > 0) {
    return "dismissal_1m 的结构化任务书和自然表达计划已进入首稿，但 student_oral 最终稿仍有家长群口吻残留；需要继续定位污染来自 first_draft、repair 还是 production finisher。";
  }
  if (
    answers.nonHolidayDateMentionDetectedFirstDraftCount > 0
    || answers.summaryLabelDetectedFirstDraftCount > 0
    || answers.extraNotesDetectedFirstDraftCount > 0
    || answers.specificNewsOrAccidentDetectedFirstDraftCount > 0
    || answers.prohibitedContentDetectedFirstDraftCount > 0
  ) {
    return "轻量候选首稿已命中，但仍出现日期、元信息、新闻事故或不适内容等边界问题，需要继续加强轻量提示词和 draft-check。";
  }
  if (answers.titleLockedMatchedFirstDraftCount < summary.samples.length || answers.titleBraceValidFirstDraftCount < summary.samples.length) {
    return "dismissal_1m 轻量业务提示词候选链路已真实命中，首稿非空和时延明显改善，且日期、元信息、受众和未编译主题边界稳定；当前主要问题是模型把标题与正文输出在同一行，导致标题锁定格式不稳，后链又可能出现标题括号丢失或重复标题。";
  }
  if (answers.titleBraceLostAfterFinisherCount > 0 || answers.repairBreaksStructuredPlanCount > 0) {
    return "dismissal_1m 轻量业务提示词候选链路已真实命中，首稿更短更快，但 repair / production finisher 仍会改坏标题或干扰轻量首稿结构，需要优先限制后链对标题和自然正文的改写。";
  }
  if (
    answers.sceneSpeechAbsentDetectedCount > 0
    || answers.finisherOverNormalizedDetectedCount > 0
    || answers.templateFillStyleDetectedCount > 0
    || answers.mechanicalCanonicalCopyDetectedCount > 0
    || answers.ruleCompressionSentenceDetectedCount > 0
    || answers.mechanicalActionPointStitchingFinalCount > 0
    || answers.legacyToneFinalDraftCount > 0
  ) {
    return "dismissal_1m 轻量业务提示词候选链路已真实命中，并使用 TAD OS 编译动作点与锁定标题，但最终文本仍存在填空题感、旧腔调、过度规整化或动作点拼接，距离真正自然的放学前口头提醒还有差距。";
  }
  if (answers.weatherActionSceneMismatchDetectedCount > 0 || answers.localityGuidanceOralizationMissingCount > 0) {
    return "dismissal_1m 的动作点自然融合已进入真实链路，但天气或属地 guidance 仍不够像能直接说出口的话，场景贴合度还不稳。";
  }
  if (answers.repairBreaksStructuredPlanCount > 0 || answers.productionFinisherAudienceDriftDetectedCount > 0) {
    return "dismissal_1m 的结构化任务书已真实进入首稿，但 repair 或 production finisher 仍会干扰自然表达计划；下一步应继续限制后链对已编译任务的改写。";
  }
  if (answers.controlledDeliveryCount >= summary.samples.length && answers.naturalOralCadenceFinalCount >= summary.samples.length - 1) {
    return "dismissal_1m 轻量业务提示词候选链路已在 TAD OS guardrail 内生成更自然的实时首稿，可评估作为实时 first_draft 候选路径继续推进。";
  }
  return "dismissal_1m 轻量业务提示词候选链路已真实进入首稿，但自然口语质量与交付稳定性仍需继续观察。";
}

function buildLatencyDiagnosis(summary) {
  const answers = summary.coreAnswers;
  const primaryBottleneck = answers.averageRecommendAndPrepareMs >= Math.max(
    answers.averageFirstDraftElapsedMs,
    answers.averageRepairMs,
    answers.averageFinisherMs
  )
    ? "请求期 recommend + prepare"
    : "生成后链路";

  const timeFactHeavy = answers.averageTimeFactNetworkVerifyMs >= 3000
    || answers.averageWeatherProviderMs >= 3000
    || summary.samples.some((sample) => Number(sample.timing.timeFactVerifyCallCount || 0) >= 2);

  return {
    primaryBottleneck,
    directJudgment: primaryBottleneck === "请求期 recommend + prepare"
      ? "当前总时延最大头仍在请求期，主要不是 first_draft 或 repair，而是 prepare 前后的事实解析与联网核验。"
      : "当前总时延最大头已不在请求期，而在生成或修补阶段。",
    realtimeReadiness: answers.averageRequestStartToFinalMs <= 8000
      ? "已接近前端实时使用"
      : "距离前端实时使用仍有明显差距",
    nextPriority: timeFactHeavy
      ? "优先压缩时间事实联网核验与天气核验，先解决 prepare 阶段的串行等待。"
      : "优先压缩 prepareSession 内部事实解析与 handoff 构建，而不是继续盯 first_draft。",
    prepareMostlyBlockedByTimeFacts: timeFactHeavy
  };
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# dismissal_1m 轻量业务提示词候选链路真实复验");
  lines.push("");
  lines.push("## 总结");
  lines.push(`- 结论：${summary.projectConclusion}`);
  lines.push(`- 候选链开关：requestTimeSelectionEnabled=\`${summary.compiledCandidateLayerSnapshot.requestTimeSelectionEnabled}\`，candidateSelectionMode=\`${summary.compiledCandidateLayerSnapshot.candidateSelectionMode}\``);
  lines.push(`- readyCandidate：${summary.coreAnswers.readyCandidateCount}/${summary.samples.length}`);
  lines.push(`- handoff：${summary.coreAnswers.handoffCount}/${summary.samples.length}`);
  lines.push(`- firstDraftInvoked：${summary.coreAnswers.firstDraftInvokedCount}/${summary.samples.length}`);
  lines.push(`- compiledGenerationTaskPlan present：${summary.coreAnswers.compiledGenerationTaskPlanPresentCount}/${summary.samples.length}`);
  lines.push(`- compiledGenerationTaskPlan used：${summary.coreAnswers.compiledGenerationTaskPlanUsedCount}/${summary.samples.length}`);
  lines.push(`- actionPointFusionPlan present：${summary.coreAnswers.actionPointFusionPlanPresentCount}/${summary.samples.length}`);
  lines.push(`- actionPointFusionPlan used：${summary.coreAnswers.actionPointFusionPlanUsedCount}/${summary.samples.length}`);
  lines.push(`- sceneActionFlow present：${summary.coreAnswers.sceneActionFlowPresentCount}/${summary.samples.length}`);
  lines.push(`- sceneActionFlow used：${summary.coreAnswers.sceneActionFlowUsedCount}/${summary.samples.length}`);
  lines.push(`- teacherSpeechMode present：${summary.coreAnswers.teacherSpeechModePresentCount}/${summary.samples.length}`);
  lines.push(`- teacherSpeechMode used：${summary.coreAnswers.teacherSpeechModeUsedCount}/${summary.samples.length}`);
  lines.push(`- speechSkeleton present：${summary.coreAnswers.speechSkeletonPresentCount}/${summary.samples.length}`);
  lines.push(`- speechSkeleton used：${summary.coreAnswers.speechSkeletonUsedCount}/${summary.samples.length}`);
  lines.push(`- lightweightFirstDraftCandidateEnabled：${summary.coreAnswers.lightweightFirstDraftCandidateEnabledCount}/${summary.samples.length}`);
  lines.push(`- lightweightFirstDraftPromptCandidatePresent：${summary.coreAnswers.lightweightFirstDraftPromptCandidatePresentCount}/${summary.samples.length}`);
  lines.push(`- lightweightFirstDraftPromptUsed：${summary.coreAnswers.lightweightFirstDraftPromptUsedCount}/${summary.samples.length}`);
  lines.push(`- firstDraftPromptMode=lightweight_business_prompt_candidate：${summary.coreAnswers.lightweightPromptModeCount}/${summary.samples.length}`);
  lines.push(`- lockedTitleUsed：${summary.coreAnswers.lockedTitleUsedCount}/${summary.samples.length}`);
  lines.push(`- compiledActionPointsInjected：${summary.coreAnswers.compiledActionPointsInjectedCount}/${summary.samples.length}`);
  lines.push(`- speechSkeletonFallbackUsed：${summary.coreAnswers.speechSkeletonFallbackUsedCount}/${summary.samples.length}`);
  lines.push(`- speechSkeleton 五个槽位齐全：${summary.coreAnswers.speechSkeletonAllSlotsPresentCount}/${summary.samples.length}`);
  lines.push(`- canonicalExpression 可见层命中：${summary.coreAnswers.canonicalExpressionVisibleToFirstDraftCount}/${summary.samples.length}，未知：${summary.coreAnswers.canonicalExpressionVisibilityUnknownCount}/${summary.samples.length}`);
  lines.push(`- requiredPointChecklist 可见层未知：${summary.coreAnswers.requiredPointChecklistVisibleToFirstDraftUnknownCount}/${summary.samples.length}`);
  lines.push(`- oldBusinessPromptBackbone 可见层命中：${summary.coreAnswers.oldBusinessPromptBackboneVisibleToFirstDraftCount}/${summary.samples.length}`);
  lines.push(`- 平均 firstDraftPromptPayloadLength：${summary.coreAnswers.averageFirstDraftPromptPayloadLength}`);
  lines.push(`- 平均 firstDraftUserPromptLength：${summary.coreAnswers.averageFirstDraftUserPromptLength}`);
  lines.push(`- 平均 lightweightCandidatePromptLength：${summary.coreAnswers.averageLightweightCandidatePromptLength}`);
  lines.push(`- titleLockedMatched 首稿/最终：${summary.coreAnswers.titleLockedMatchedFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.titleLockedMatchedFinalCount}/${summary.samples.length}`);
  lines.push(`- titleBraceValid 首稿/最终：${summary.coreAnswers.titleBraceValidFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.titleBraceValidFinalCount}/${summary.samples.length}`);
  lines.push(`- nonHolidayDateMentionDetected 首稿/最终：${summary.coreAnswers.nonHolidayDateMentionDetectedFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.nonHolidayDateMentionDetectedFinalCount}/${summary.samples.length}`);
  lines.push(`- summaryLabelDetected 首稿/最终：${summary.coreAnswers.summaryLabelDetectedFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.summaryLabelDetectedFinalCount}/${summary.samples.length}`);
  lines.push(`- extraNotesDetected 首稿/最终：${summary.coreAnswers.extraNotesDetectedFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.extraNotesDetectedFinalCount}/${summary.samples.length}`);
  lines.push(`- uncompiledActionPointDetected 首稿/最终：${summary.coreAnswers.uncompiledActionPointDetectedFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.uncompiledActionPointDetectedFinalCount}/${summary.samples.length}`);
  lines.push(`- missingCompiledActionPoint 首稿/最终：${summary.coreAnswers.missingCompiledActionPointFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.missingCompiledActionPointFinalCount}/${summary.samples.length}`);
  lines.push(`- audienceMismatch 首稿/最终：${summary.coreAnswers.lightweightAudienceMismatchFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.lightweightAudienceMismatchFinalCount}/${summary.samples.length}`);
  lines.push(`- studentOralImplicitParentFacing 首稿/最终：${summary.coreAnswers.lightweightStudentOralImplicitParentFacingFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.lightweightStudentOralImplicitParentFacingFinalCount}/${summary.samples.length}`);
  lines.push(`- specificNewsOrAccidentDetected 首稿/最终：${summary.coreAnswers.specificNewsOrAccidentDetectedFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.specificNewsOrAccidentDetectedFinalCount}/${summary.samples.length}`);
  lines.push(`- prohibitedContentDetected 首稿/最终：${summary.coreAnswers.prohibitedContentDetectedFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.prohibitedContentDetectedFinalCount}/${summary.samples.length}`);
  lines.push(`- wordLimitExceeded 首稿/最终：${summary.coreAnswers.wordLimitExceededFirstDraftCount}/${summary.samples.length} / ${summary.coreAnswers.wordLimitExceededFinalCount}/${summary.samples.length}`);
  lines.push(`- expressionMode=guardrailed_creative_oral：${summary.coreAnswers.expressionModeGuardrailedCount}/${summary.samples.length}`);
  lines.push(`- creativeObjective 进入首稿任务书：${summary.coreAnswers.creativeObjectiveEnteredTaskBriefCount}/${summary.samples.length}`);
  lines.push(`- expressionFreedom 进入首稿任务书：${summary.coreAnswers.expressionFreedomEnteredTaskBriefCount}/${summary.samples.length}`);
  lines.push(`- firstDraftTaskBriefActionPointCount 总量：${summary.coreAnswers.firstDraftTaskBriefActionPointCountTotal}`);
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
  lines.push(`- 相比 task_342 first_draft timeout 改善：${summary.coreAnswers.timeoutImprovedVsTask342Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 repair timeout 改善：${summary.coreAnswers.repairTimeoutImprovedVsTask342Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 repair 非空改善：${summary.coreAnswers.repairNonEmptyImprovedVsTask342Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 compiledGenerationTaskPlanUsed 改善：${summary.coreAnswers.compiledGenerationTaskPlanUsedImprovedVsTask342Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 actionPointExpression 改善：${summary.coreAnswers.actionPointExpressionImprovedVsTask342Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_342 naturalParagraphPlan 改善：${summary.coreAnswers.naturalParagraphPlanImprovedVsTask342Count}/${summary.samples.length}`);
  lines.push(`- 受众错位：${summary.coreAnswers.audienceMismatchCount}/${summary.samples.length}`);
  lines.push(`- prompt audience 不匹配：${summary.coreAnswers.promptAudienceModeMismatchCount}/${summary.samples.length}`);
  lines.push(`- repairInvoked：${summary.coreAnswers.repairInvokedCount}/${summary.samples.length}`);
  lines.push(`- repair 路由命中 Character：${summary.coreAnswers.repairRouteMatchedCount}/${summary.samples.length}`);
  lines.push(`- repairNonEmpty：${summary.coreAnswers.repairNonEmptyCount}/${summary.samples.length}`);
  lines.push(`- repair timeout：${summary.coreAnswers.repairTimeoutCount}/${summary.samples.length}`);
  lines.push(`- repairExpressionPolicyUsed：${summary.coreAnswers.repairExpressionPolicyUsedCount}/${summary.samples.length}`);
  lines.push(`- repair 主题漂移：${summary.coreAnswers.repairThemeDriftCount}/${summary.samples.length}`);
  lines.push(`- repair 受众漂移：${summary.coreAnswers.repairAudienceDriftCount}/${summary.samples.length}`);
  lines.push(`- repair/finisher 带偏结构化任务书：${summary.coreAnswers.repairBreaksStructuredPlanCount}/${summary.samples.length}`);
  lines.push(`- sceneSpeechAbsentDetected：${summary.coreAnswers.sceneSpeechAbsentDetectedCount}/${summary.samples.length}`);
  lines.push(`- finisherOverNormalizedDetected：${summary.coreAnswers.finisherOverNormalizedDetectedCount}/${summary.samples.length}`);
  lines.push(`- finisherTemplateAppendDetected：${summary.coreAnswers.finisherTemplateAppendDetectedCount}/${summary.samples.length}`);
  lines.push(`- titleBraceLostAfterFinisher：${summary.coreAnswers.titleBraceLostAfterFinisherCount}/${summary.samples.length}`);
  lines.push(`- missing_required_point 仍存在：${summary.coreAnswers.missingRequiredPointStillPresentCount}/${summary.samples.length}`);
  lines.push(`- weather_action_missing 仍存在：${summary.coreAnswers.weatherActionMissingStillPresentCount}/${summary.samples.length}`);
  lines.push(`- templateFillStyleDetected：${summary.coreAnswers.templateFillStyleDetectedCount}/${summary.samples.length}`);
  lines.push(`- mechanicalCanonicalCopyDetected：${summary.coreAnswers.mechanicalCanonicalCopyDetectedCount}/${summary.samples.length}`);
  lines.push(`- ruleCompressionSentenceDetected：${summary.coreAnswers.ruleCompressionSentenceDetectedCount}/${summary.samples.length}`);
  lines.push(`- studentOralImplicitParentFacingDetected：${summary.coreAnswers.studentOralImplicitParentFacingDetectedCount}/${summary.samples.length}`);
  lines.push(`- weatherActionSceneMismatchDetected：${summary.coreAnswers.weatherActionSceneMismatchDetectedCount}/${summary.samples.length}`);
  lines.push(`- localityGuidanceOralizationMissing：${summary.coreAnswers.localityGuidanceOralizationMissingCount}/${summary.samples.length}`);
  lines.push(`- 偏题疑似：${summary.coreAnswers.offTopicLikelyCount}/${summary.samples.length}`);
  lines.push(`- 固定属地词泄漏：${summary.coreAnswers.fixedLocalityLeakCount}/${summary.samples.length}`);
  lines.push(`- 证据文本泄漏：${summary.coreAnswers.evidenceLeakCount}/${summary.samples.length}`);
  lines.push(`- student_oral 最终家长群污染：${summary.coreAnswers.studentOralFinalContaminationCount}/3`);
  lines.push(`- productionFinisherAudienceDriftDetected：${summary.coreAnswers.productionFinisherAudienceDriftDetectedCount}/${summary.samples.length}`);
  lines.push(`- 首稿自然口语感：${summary.coreAnswers.naturalOralCadenceFirstDraftCount}/${summary.samples.length}`);
  lines.push(`- 最终稿自然口语感：${summary.coreAnswers.naturalOralCadenceFinalCount}/${summary.samples.length}`);
  lines.push(`- 最终稿机械动作点拼接：${summary.coreAnswers.mechanicalActionPointStitchingFinalCount}/${summary.samples.length}`);
  lines.push(`- 首稿旧腔调命中：${summary.coreAnswers.legacyToneFirstDraftCount}/${summary.samples.length}`);
  lines.push(`- 最终稿旧腔调命中：${summary.coreAnswers.legacyToneFinalDraftCount}/${summary.samples.length}`);
  lines.push(`- 最终稿规则压缩句：${summary.coreAnswers.ruleCompressionSentenceFinalCount}/${summary.samples.length}`);
  lines.push(`- 最终稿核心动作语义覆盖：${summary.coreAnswers.coreActionSemanticsCoveredFinalCount}/${summary.samples.length}`);
  lines.push(`- parent_group 口吻保持：${summary.coreAnswers.parentGroupToneKeptCount}/1`);
  lines.push(`- 原始主题码标题：${summary.coreAnswers.rawThemeCodeTitleCount}/${summary.samples.length}`);
  lines.push(`- pending 主题自动切换：${summary.coreAnswers.pendingThemeAutoSwitchedCount}/${summary.samples.length}`);
  lines.push(`- dismissalStableCount：${summary.coreAnswers.dismissalStableCount}/${summary.coreAnswers.dismissalSampleCount}`);
  lines.push(`- 平均 first_draft providerElapsedMs：${summary.coreAnswers.averageFirstDraftElapsedMs}`);
  lines.push(`- 平均 first_draft frontendElapsedMs：${summary.coreAnswers.averageTotalElapsedMs}`);
  lines.push(`- 平均 requestStartToFinalMs：${summary.coreAnswers.averageRequestStartToFinalMs}`);
  lines.push(`- 平均 recommendAndPrepareMs：${summary.coreAnswers.averageRecommendAndPrepareMs}`);
  lines.push(`- 平均 compileRequestContextMs：${summary.coreAnswers.averageCompileRequestContextMs}`);
  lines.push(`- 平均 buildRecommendationResultMs：${summary.coreAnswers.averageBuildRecommendationResultMs}`);
  lines.push(`- 平均 buildManagedRequestCandidateMs：${summary.coreAnswers.averageBuildManagedRequestCandidateMs}`);
  lines.push(`- 平均 prepareSessionMs：${summary.coreAnswers.averagePrepareSessionMs}`);
  lines.push(`- 平均 ruleResolvingMs：${summary.coreAnswers.averageRuleResolvingMs}`);
  lines.push(`- 平均 factResolvingMs：${summary.coreAnswers.averageFactResolvingMs}`);
  lines.push(`- 平均 timeFactResolvingMs：${summary.coreAnswers.averageTimeFactResolvingMs}`);
  lines.push(`- 平均 timeFactNetworkVerifyMs：${summary.coreAnswers.averageTimeFactNetworkVerifyMs}`);
  lines.push(`- 平均 weatherProviderMs：${summary.coreAnswers.averageWeatherProviderMs}`);
  lines.push(`- 平均 geoResolveMs：${summary.coreAnswers.averageGeoResolveMs}`);
  lines.push(`- 平均 llmHandoffBuildMs：${summary.coreAnswers.averageLlmHandoffBuildMs}`);
  lines.push(`- 平均 repairMs：${summary.coreAnswers.averageRepairMs}`);
  lines.push(`- 平均 draftCheckMs：${summary.coreAnswers.averageDraftCheckMs}`);
  lines.push(`- 平均 semanticAssistMs：${summary.coreAnswers.averageSemanticAssistMs}`);
  lines.push(`- 平均 finisherMs：${summary.coreAnswers.averageFinisherMs}`);
  lines.push(`- 分桶：可直接交付 ${summary.coreAnswers.directDeliveryCount} / 受控交付 ${summary.coreAnswers.controlledDeliveryCount} / 暂不可交付 ${summary.coreAnswers.notReadyCount}`);
  lines.push("");
  lines.push("## 请求期时延拆解判断");
  lines.push(`- 直接判断：${summary.latencyDiagnosis.directJudgment}`);
  lines.push(`- 最大耗时段：${summary.latencyDiagnosis.primaryBottleneck}`);
  lines.push(`- 前端实时可用性：${summary.latencyDiagnosis.realtimeReadiness}`);
  lines.push(`- 优先优化建议：${summary.latencyDiagnosis.nextPriority}`);
  lines.push("");
  lines.push("## 耗时分布");
  for (const item of summary.latencyDistribution) {
    lines.push(`- ${item.sampleId}：nonEmpty=\`${item.firstDraftNonEmpty}\`，failure=\`${item.firstDraftMappedFailureClass || "null"}\`，requestStartToFinalMs=\`${item.requestStartToFinalMs}\`，recommendAndPrepareMs=\`${item.recommendAndPrepareMs}\`，compileRequestContextMs=\`${item.compileRequestContextMs}\`，buildRecommendationResultMs=\`${item.buildRecommendationResultMs}\`，buildManagedRequestCandidateMs=\`${item.buildManagedRequestCandidateMs}\`，prepareSessionMs=\`${item.prepareSessionMs}\`，ruleResolvingMs=\`${item.ruleResolvingMs}\`，factResolvingMs=\`${item.factResolvingMs}\`，timeFactResolvingMs=\`${item.timeFactResolvingMs}\`，timeFactNetworkVerifyMs=\`${item.timeFactNetworkVerifyMs}\`，weatherProviderMs=\`${item.weatherProviderMs}\`，geoResolveMs=\`${item.geoResolveMs}\`，llmHandoffBuildMs=\`${item.llmHandoffBuildMs}\`，firstDraftMs=\`${item.firstDraftMs}\`，repairMs=\`${item.repairMs}\`，draftCheckMs=\`${item.draftCheckMs}\`，semanticAssistMs=\`${item.semanticAssistMs}\`，finisherMs=\`${item.finisherMs}\`，totalPipelineMs=\`${item.totalPipelineMs}\`，stages=\`${JSON.stringify(item.stages)}\``);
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
    lines.push(`- lightweightBoundary：\`${JSON.stringify(sample.lightweightBoundary)}\``);
    lines.push(`- semanticChecks：\`${JSON.stringify(sample.semanticChecks)}\``);
    lines.push(`- 旧腔调命中：\`${JSON.stringify(sample.textQualityObservation.legacyTone)}\``);
    lines.push(`- timing：\`${JSON.stringify(sample.timing)}\``);
    lines.push(`- expressionMode：\`${sample.structuredTaskPlan.expressionMode || "null"}\``);
    lines.push(`- creativeObjectiveEnteredTaskBrief：\`${sample.structuredTaskPlan.creativeObjectiveEnteredTaskBrief}\``);
    lines.push(`- expressionFreedomEnteredTaskBrief：\`${sample.structuredTaskPlan.expressionFreedomEnteredTaskBrief}\``);
    lines.push(`- firstDraftTaskBriefActionPointCount：\`${sample.structuredTaskPlan.firstDraftTaskBriefActionPointCount}\``);
    lines.push(`- repairExpressionPolicyUsed：\`${sample.structuredTaskPlan.repairExpressionPolicyUsed}\``);
    lines.push(`- productionFinisherAudienceDriftDetected：\`${sample.delivery.productionFinisherAudienceDriftDetected}\``);
    lines.push(`- 文本质量观察：\`${JSON.stringify(sample.textQualityObservation)}\``);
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
    lines.push("- 首稿摘录：");
    lines.push("```text");
    lines.push(sample.firstDraft.text || "");
    lines.push("```");
    lines.push("- 最终稿摘录：");
    lines.push("```text");
    lines.push(sample.finalDraft.text || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

function updateMemory(summary, jsonPath, mdPath, docPath) {
  const block = [
    "",
    "## task_355 / TraceWatch：dismissal_1m 轻量业务提示词候选链路真实复验 v1",
    "",
    `- 时间：${summary.generatedAt}`,
    "- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。",
    `- 结论：${summary.projectConclusion}`,
    `- 核心结果：lightweightFirstDraftPromptUsed ${summary.coreAnswers.lightweightFirstDraftPromptUsedCount}/${summary.samples.length}，firstDraftPromptMode=lightweight_business_prompt_candidate ${summary.coreAnswers.lightweightPromptModeCount}/${summary.samples.length}，compiledGenerationTaskPlan used ${summary.coreAnswers.compiledGenerationTaskPlanUsedCount}/${summary.samples.length}，lockedTitleUsed ${summary.coreAnswers.lockedTitleUsedCount}/${summary.samples.length}，compiledActionPointsInjected ${summary.coreAnswers.compiledActionPointsInjectedCount}/${summary.samples.length}，speechSkeletonFallbackUsed ${summary.coreAnswers.speechSkeletonFallbackUsedCount}/${summary.samples.length}，canonicalExpression 可见层命中 ${summary.coreAnswers.canonicalExpressionVisibleToFirstDraftCount}/${summary.samples.length}，nonHolidayDateMention 首稿 ${summary.coreAnswers.nonHolidayDateMentionDetectedFirstDraftCount}/${summary.samples.length}，summaryLabel 首稿 ${summary.coreAnswers.summaryLabelDetectedFirstDraftCount}/${summary.samples.length}，templateFillStyleDetected ${summary.coreAnswers.templateFillStyleDetectedCount}/${summary.samples.length}，旧腔调最终稿命中 ${summary.coreAnswers.legacyToneFinalDraftCount}/${summary.samples.length}，首稿非空 ${summary.coreAnswers.firstDraftNonEmptyCount}/${summary.samples.length}，受控交付 ${summary.coreAnswers.controlledDeliveryCount}/${summary.samples.length}，平均 requestStartToFinalMs ${summary.coreAnswers.averageRequestStartToFinalMs}，平均 firstDraftUserPromptLength ${summary.coreAnswers.averageFirstDraftUserPromptLength}。`,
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
  bus.lastTaskNumber = 355;
  bus.task_355 = {
    taskId: "task_355",
    title: "dismissal_1m 轻量业务提示词候选链路真实复验 v1",
    status: "done",
    conclusion: summary.projectConclusion,
    summary: "复验 task_354 后真实业务链路，显式开启 dismissal_1m 轻量业务提示词候选路径，判断它是否在 TAD OS guardrail 内比 speechSkeleton 主链更适合实时首稿。",
    metrics: summary.coreAnswers,
    artifacts: [
      path.join(projectRoot, "scripts", "run-task-355-dismissal-lightweight-first-draft-real-validation.js"),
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
  applyTask355RuntimeEnv(process.env);
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const compiledArtifacts = compileSchoolPackRequestArtifacts();
  const task342 = safeReadJson(task342Path, {});
  const baselineMap = buildBaselineMap(task342);
  const probe = await runTask313ArkChatSeed2ProviderProbe({ env: process.env });
  const samples = [];

  for (const sample of buildSamples()) {
    console.error(`[task355] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, compiledArtifacts, baselineMap);
    samples.push(result);
    console.error(
      `[task355] done ${sample.sampleId} candidate=${result.managedRequest.candidateStatus} firstDraft=${result.firstDraft.route.mappedFailureClass || "ok"} repair=${result.repair.route.mappedFailureClass || "ok"} compiledPlanUsed=${result.structuredTaskPlan.compiledGenerationTaskPlanUsed} lightweightUsed=${result.structuredTaskPlan.lightweightFirstDraftPromptUsed} promptMode=${result.structuredTaskPlan.firstDraftPromptMode || "null"} speechSkeletonFallback=${result.structuredTaskPlan.speechSkeletonFallbackUsed} bucket=${result.delivery.finalDeliveryBucket}`
    );
  }

  const summary = {
    taskId: "task_355",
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
      task354Test: path.join(projectRoot, "test", "task-354-dismissal-lightweight-first-draft-prompt.test.js"),
      task351Test: path.join(projectRoot, "test", "task-351-dismissal-speech-skeleton.test.js"),
      task349Test: path.join(projectRoot, "test", "task-349-dismissal-scene-speech-and-weather-fit.test.js"),
      task345Test: path.join(projectRoot, "test", "task-345-dismissal-guardrailed-creative-expression.test.js"),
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
    compiledCandidateLayerSnapshot: buildCompiledSnapshot(compiledArtifacts),
    samples
  };

  summary.latencyDistribution = buildLatencyDistribution(samples);
  summary.coreAnswers = buildCoreAnswers(summary);
  summary.projectConclusion = buildProjectConclusion(summary);
  summary.latencyDiagnosis = buildLatencyDiagnosis(summary);
  summary.completionStatement = "task_355 已完成 dismissal_1m 轻量业务提示词候选链路真实复验，可判断候选路径是否在 TAD OS guardrail 内生成更短 prompt、更低时延、更自然的实时首稿。";

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-dismissal_1m轻量业务提示词真实复验-v1-task_355-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety dismissal_1m 轻量业务提示词候选链路真实复验 v1\n\n${markdown}`, "utf8");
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
