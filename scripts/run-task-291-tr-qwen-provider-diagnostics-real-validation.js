"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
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
const { createSchoolWeatherFactProvider } = require("../packs/school-safety-v2/providers/school-weather-fact-provider");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { runCheckSchoolWeatherProvider } = require("./check-school-weather-provider");
const { runTask290QwenProviderProbe } = require("./run-task-290-qwen-provider-probe");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const docDir = path.join(projectRoot, "docs", "project-documents");
const reportBasename = "task-291-tr-qwen-provider-diagnostics-real-validation";
const baseline289Path = path.join(reportDir, "task-289-tr-qwen-realtime-real-validation.json");

const THEME_KEYWORDS = {
  traffic_safety: ["交通", "过马路", "路口", "接送", "车辆", "盲区", "出行", "校门口", "斑马线"],
  fire_emergency_safety: ["消防", "火源", "烟味", "插座", "插线板", "电器", "燃气", "火情"],
  home_safety: ["居家", "在家", "阳台", "窗边", "刀具", "药品", "窗户", "门铃", "陌生人"],
  activity_sports_safety: ["课间", "活动", "运动", "打闹", "器材", "推挤", "跑跳"],
  anti_bullying: ["欺凌", "起哄", "排挤", "外号", "围观", "推搡", "不打人", "不骂人"],
  food_safety: ["食品", "零食", "饮食", "卫生", "变质", "洗手", "生冷"],
  anti_drowning: ["溺水", "水边", "河道", "池塘", "积水", "落水", "下水"],
  extreme_weather_general_safety: ["天气", "高温", "暴雨", "大风", "雷电", "预警", "积水", "雷雨"],
  holiday_travel_safety: ["假期", "周末", "出游", "景区", "旅途", "返校前", "出行", "路线"]
};

const LOW_GRADE_BEHAVIOR_KEYWORDS = [
  "走斑马线", "不抢行", "不横穿", "别推搡", "别挤", "等候", "牵好", "慢一点", "先离开", "告诉家长", "告诉老师"
];

const GUARDIAN_ROLE_KEYWORDS = ["接送", "提醒", "转告", "陪同", "看护", "等候", "照看", "留意"];
const LOCALITY_KEYWORDS = ["杭州", "浙江", "苏州", "江苏", "余杭", "临平", "校门口", "路口", "接送", "放学路上", "周边"];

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
      ? draft.sections.map((section) => {
        if (typeof section === "string") {
          return section.trim();
        }
        if (section && typeof section === "object") {
          return {
            kind: section.kind || null,
            content: String(section.content || "").trim()
          };
        }
        return String(section || "").trim();
      }).filter((section) => Boolean(typeof section === "string" ? section : section?.content))
      : []
  };
}

function draftToText(draft) {
  const normalized = normalizeDraft(draft);
  if (!normalized) {
    return "";
  }
  return [normalized.title, normalized.body, ...normalized.sections.map((section) => typeof section === "string" ? section : section.content || "")]
    .filter(Boolean)
    .join("\n");
}

function mapRouteFailureClass(routeMeta) {
  if (!routeMeta || typeof routeMeta !== "object") {
    return "missing_execution";
  }
  if (routeMeta.ok === true || routeMeta.nonEmptyContent === true) {
    return routeMeta.failureClass || null;
  }
  if (routeMeta.mappedFailureClass) {
    return routeMeta.mappedFailureClass;
  }
  if (routeMeta.isConfigured === false || routeMeta.skipReason === "config_missing") {
    return "config_missing";
  }
  if (routeMeta.transportInvoked === false) {
    return "execution_skipped";
  }
  if (routeMeta.providerInvoked === false) {
    return "llm_not_invoked";
  }
  if (routeMeta.httpStatus == null
    && Number(routeMeta.elapsedMs || 0) < 10
    && routeMeta.providerInvoked !== true
    && routeMeta.failureClass === "empty_content") {
    return "llm_not_invoked";
  }
  return routeMeta.failureClass || null;
}

function summarizeDraftCheck(draftCheck) {
  if (!draftCheck) {
    return null;
  }
  return {
    status: draftCheck.status || null,
    issueCount: Number.isFinite(draftCheck.issueCount) ? draftCheck.issueCount : 0,
    issueTypes: Array.isArray(draftCheck.issues)
      ? Array.from(new Set(draftCheck.issues.map((issue) => issue.issueType).filter(Boolean)))
      : []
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

function deriveFinalBucket({ deliveryCandidate, managedRequestCandidate }) {
  return {
    bucket: deliveryCandidate?.deliveryBucket || managedRequestCandidate?.deliveryBucket || "暂不可交付",
    bucketCode: deliveryCandidate?.deliveryBucketCode || managedRequestCandidate?.deliveryBucketCode || "not_ready",
    explanation: deliveryCandidate?.deliveryBucketExplanation || managedRequestCandidate?.deliveryBucketExplanation || "当前仍未进入可交付候选。"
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
    ruleLibrary: loadRuleLibrary(projectRoot, { extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"] }),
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
  const samples = [
    {
      sampleId: "T291_A_1m_3themes_hz_g2_generic",
      baseline289SampleId: "T289_A_1m_3themes_hz_g2_generic",
      description: "dismissal_1m / tagCount=3 / contentLenth=200 / 杭州 / 小学二年级 / 家长群",
      input: buildStructuredInput({
        requestId: "task291_a_001",
        datetime: "2026年04月15日",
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
      sampleId: "T291_B_1m_4themes_hz_g2_expand",
      baseline289SampleId: "T289_B_1m_4themes_hz_g2_expand",
      description: "dismissal_1m / tagCount=4 / contentLenth=200 / 杭州 / 小学二年级 / 家长群",
      input: buildStructuredInput({
        requestId: "task291_b_001",
        datetime: "2026年04月15日",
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
      sampleId: "T291_C_5m_5themes_hz_g2_weekly",
      baseline289SampleId: "T289_C_5m_5themes_hz_g2_weekly",
      description: "weekly_5m / tagCount=5 / contentLenth=500 / 杭州 / 小学二年级 / 家长群",
      input: buildStructuredInput({
        requestId: "task291_c_001",
        datetime: "2026年04月17日",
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
      sampleId: "T291_D_30m_7themes_hz_g2_holiday",
      baseline289SampleId: "T289_D_30m_7themes_hz_g2_holiday",
      description: "holiday_30m / tagCount=7 / contentLenth=1000 / 杭州 / 小学二年级 / 假前家长群",
      input: buildStructuredInput({
        requestId: "task291_d_001",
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
      sampleId: "T291_E_fire_protection",
      baseline289SampleId: "T289_E_fire_protection",
      description: "消防保护样本",
      input: buildStructuredInput({
        requestId: "task291_e_001",
        datetime: "2026年04月15日",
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
      sampleId: "T291_F_suzhou_remote",
      baseline289SampleId: "T289_F_suzhou_remote",
      description: "苏州异地样本 / dismissal_1m / tagCount=3 / contentLenth=200 / 小学二年级 / 家长群",
      input: buildStructuredInput({
        requestId: "task291_f_001",
        datetime: "2026年04月15日",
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
      sampleId: "T291_G_weather_holiday_explicit",
      baseline289SampleId: "T289_G_weather_holiday_explicit",
      description: "天气/假期显式样本",
      input: buildStructuredInput({
        requestId: "task291_g_001",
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

  const only = String(process.env.TASK291_SAMPLE_IDS || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (only.length) {
    return samples.filter((sample) => only.includes(sample.sampleId));
  }
  return samples;
}

function extractThemeNames(planThemes) {
  if (!Array.isArray(planThemes)) {
    return [];
  }
  return planThemes.map((item) => {
    if (typeof item === "string") {
      return item;
    }
    return item?.theme || item?.scenario || item?.name || null;
  }).filter(Boolean);
}

function detectVisibleThemes(planThemes, text) {
  const normalizedText = String(text || "");
  return extractThemeNames(planThemes).filter((theme) => {
    const keywords = THEME_KEYWORDS[theme] || [];
    return keywords.some((keyword) => normalizedText.includes(keyword));
  });
}

function readBaseline289() {
  if (!fs.existsSync(baseline289Path)) {
    return new Map();
  }
  const baseline = JSON.parse(fs.readFileSync(baseline289Path, "utf8"));
  const map = new Map();
  for (const sample of baseline.samples || []) {
    map.set(sample.sampleId, sample);
  }
  return map;
}

function countChineseLength(text) {
  return String(text || "").replace(/\s+/g, "").length;
}

function nearTargetLength(actual, target) {
  if (!target) {
    return false;
  }
  return actual <= target || actual <= Math.round(target * 1.15) || Math.abs(actual - target) <= 60;
}

function summarizeNodeRouteMeta(routeMeta) {
  if (!routeMeta) {
    return {
      providerInvoked: false,
      transportInvoked: false,
      mappedFailureClass: "missing_execution",
      errorName: null,
      contentLength: 0,
      stageSummaries: [],
      degradedToScaffold: false,
      finalDeliveryLevel: null,
      frontendTotalElapsedMs: null,
      providerElapsedMs: null,
      retryUsed: false,
      recoveredByRetry: false,
      httpStatus: null,
      nonEmptyContent: false,
      promptMode: null,
      stageId: null,
      promptPayloadLength: 0,
      requestBodyLength: 0,
      parseStrategy: null,
      coercedDraftOutput: false,
      rawProviderStatus: null,
      rawProviderMsg: null,
      providerErrorCode: null,
      providerErrorCategory: null,
      rawBodyKeys: [],
      responsePattern: null,
      plainTextFastPathUsed: false,
      responseStructureSummary: null,
      rawFailureClass: "missing_execution",
      failureClass: "missing_execution"
    };
  }

  const promptStats = routeMeta.promptStats || {};
  return {
    providerInvoked: routeMeta.providerInvoked ?? null,
    transportInvoked: routeMeta.transportInvoked ?? null,
    mappedFailureClass: mapRouteFailureClass(routeMeta),
    errorName: routeMeta.errorName || null,
    contentLength: Number(routeMeta.contentLength || 0),
    stageSummaries: Array.isArray(routeMeta.stageSummaries) ? routeMeta.stageSummaries : [],
    degradedToScaffold: Boolean(routeMeta.degradedToScaffold),
    finalDeliveryLevel: routeMeta.finalDeliveryLevel || null,
    frontendTotalElapsedMs: routeMeta.frontendTotalElapsedMs ?? routeMeta.totalElapsedMs ?? routeMeta.frontendElapsedMs ?? null,
    providerElapsedMs: routeMeta.providerElapsedMs ?? routeMeta.elapsedMs ?? null,
    retryUsed: Boolean(routeMeta.retryUsed),
    recoveredByRetry: Boolean(routeMeta.recoveredByRetry),
    httpStatus: routeMeta.httpStatus ?? null,
    nonEmptyContent: Boolean(routeMeta.nonEmptyContent),
    promptMode: promptStats.mode || routeMeta.promptMode || null,
    stageId: promptStats.stageId || routeMeta.stageId || null,
    promptPayloadLength: Number(promptStats.promptPayloadLength || 0),
    requestBodyLength: Number(routeMeta.requestBodyLength || 0),
    parseStrategy: routeMeta.parseStrategy || null,
    coercedDraftOutput: Boolean(routeMeta.coercedDraftOutput),
    rawProviderStatus: routeMeta.rawProviderStatus ?? routeMeta.responseStructureSummary?.rawStatus ?? null,
    rawProviderMsg: routeMeta.rawProviderMsg ?? routeMeta.responseStructureSummary?.rawMsg ?? null,
    providerErrorCode: routeMeta.providerErrorCode ?? routeMeta.responseStructureSummary?.providerErrorCode ?? null,
    providerErrorCategory: routeMeta.providerErrorCategory ?? routeMeta.responseStructureSummary?.providerErrorCategory ?? null,
    rawBodyKeys: routeMeta.rawBodyKeys || routeMeta.responseStructureSummary?.rawBodyKeys || [],
    responsePattern: routeMeta.responsePattern || routeMeta.responseStructureSummary?.responsePattern || null,
    requestConfigSummary: routeMeta.requestConfigSummary || null,
    provider: routeMeta.requestConfigSummary?.provider || null,
    apiUrlSummary: routeMeta.requestConfigSummary?.apiUrlSummary || null,
    modelName: routeMeta.requestConfigSummary?.modelName || routeMeta.requestConfigSummary?.model || null,
    modelRoutingRole: routeMeta.requestConfigSummary?.modelRoutingRole || null,
    plainTextFastPathUsed: Boolean(routeMeta.plainTextFastPathUsed)
      || (Array.isArray(routeMeta.stageSummaries) && routeMeta.stageSummaries.some((item) => item?.stageId === "plain_text_fast_path")),
    responseStructureSummary: routeMeta.responseStructureSummary || null,
    rawFailureClass: routeMeta.rawFailureClass || routeMeta.failureClass || null,
    failureClass: routeMeta.failureClass || null
  };
}

function buildDraftExample(firstDraft, firstDraftText, firstDraftRouteMeta) {
  if (!firstDraftRouteMeta.contentLength || !String(firstDraftText || "").trim()) {
    return null;
  }
  const normalized = normalizeDraft(firstDraft) || { title: "", body: "", sections: [] };
  return {
    title: normalized.title || "",
    body: normalized.body || "",
    rawTextPreview500: String(firstDraftText || "").slice(0, 500),
    wrappedFromPlainText: Boolean(firstDraftRouteMeta.coercedDraftOutput)
  };
}

function classifyResultBucket(sample) {
  const firstDraftFailure = sample.metrics?.mappedFailureClass?.firstDraft || null;
  const repairFailure = sample.metrics?.mappedFailureClass?.repair || null;
  const firstDraftProviderErrorCategory = sample.metrics?.firstDraft?.providerErrorCategory || null;
  const repairProviderErrorCategory = sample.metrics?.repair?.providerErrorCategory || null;

  if (sample.metrics?.firstDraft?.contentLength > 0) {
    return "首稿恢复";
  }
  if (firstDraftProviderErrorCategory === "provider_business_error"
    || repairProviderErrorCategory === "provider_business_error"
    || firstDraftFailure === "provider_business_error"
    || repairFailure === "provider_business_error") {
    return "provider_business_error";
  }
  if (firstDraftProviderErrorCategory === "provider_protocol_error"
    || repairProviderErrorCategory === "provider_protocol_error"
    || firstDraftFailure === "provider_protocol_error"
    || repairFailure === "provider_protocol_error") {
    return "provider_protocol_error";
  }
  if (firstDraftFailure === "timeout" || repairFailure === "timeout") {
    return "timeout";
  }
  return "仍不可诊断";
}

function initialQualityCheck({ firstDraftText, sample, plannedThemes, visibleThemes, recommendedTheme }) {
  const text = String(firstDraftText || "");
  const firstLine = text.split(/\n+/).map((line) => line.trim()).filter(Boolean)[0] || "";
  const localeTokens = [sample.input.packInput.school.prv, sample.input.packInput.school.city, ...LOCALITY_KEYWORDS].filter(Boolean);
  const localityHits = localeTokens.filter((token) => token && text.includes(token));
  const grade = String(sample.input.packInput.school.grade || "");
  const appellation = String(sample.input.packInput.school.appellation || "");
  const actualLength = countChineseLength(text);
  const targetLength = Number(sample.input.packInput.school.contentLenth || 0);
  const plannedThemeCount = plannedThemes.length;
  const visibleThemeCount = visibleThemes.length;

  const reflectsParentGroupScene = (
    text.includes(appellation)
    || /家长们|各位家长|请家长/.test(text)
  ) && GUARDIAN_ROLE_KEYWORDS.some((item) => text.includes(item));

  const reflectsGrade = text.includes(grade) || LOW_GRADE_BEHAVIOR_KEYWORDS.some((item) => text.includes(item));
  const reflectsTagCount = visibleThemeCount >= Math.min(Math.max(sample.input.packInput.school.tagCount - 1, 1), Math.max(plannedThemeCount, 1));
  const looksLikeDirectPrompt = visibleThemeCount <= 1
    && localityHits.length === 0
    && !reflectsGrade
    && !reflectsParentGroupScene
    && plannedThemeCount > 1
    && (!recommendedTheme || visibleThemes.every((theme) => theme === recommendedTheme));

  return {
    firstLineIsBracketedTopic: /^\{.+\}$/.test(firstLine),
    reflectsTagCount,
    visibleThemeCount,
    plannedThemeCount,
    reflectsContentLength: nearTargetLength(actualLength, targetLength),
    actualLength,
    targetLength,
    reflectsLocality: localityHits.length > 0,
    localityHits: Array.from(new Set(localityHits)),
    reflectsGrade,
    reflectsParentGroupScene,
    looksLikeDirectPrompt,
    canEnterNextRuleReinforcement: Boolean(text.trim())
  };
}

function classifyInitialOutcome({ firstDraftRouteMeta, repairRouteMeta, draftCheck }) {
  if (firstDraftRouteMeta.mappedFailureClass === "timeout" || repairRouteMeta.mappedFailureClass === "timeout") {
    return "仍为 timeout";
  }
  if (firstDraftRouteMeta.contentLength > 0 && draftCheck?.status) {
    return "首稿恢复且可审";
  }
  if (firstDraftRouteMeta.contentLength > 0) {
    return "首稿恢复但规则弱";
  }
  return "仍不可诊断";
}

function buildComparisonSummary(currentSample, baselineSample) {
  if (!baselineSample) {
    return null;
  }
  const baselineFirstDraftContentLength = Number(baselineSample.metrics?.firstDraft?.contentLength || 0);
  const baselineRepairContentLength = Number(baselineSample.metrics?.repair?.contentLength || 0);
  const baselineFirstDraftFailure = baselineSample.metrics?.firstDraft?.mappedFailureClass
    || baselineSample.metrics?.mappedFailureClass?.firstDraft
    || null;
  const baselineRepairFailure = baselineSample.metrics?.repair?.mappedFailureClass
    || baselineSample.metrics?.mappedFailureClass?.repair
    || null;
  const currentFirstDraftLength = Number(currentSample.metrics?.firstDraft?.contentLength || 0);
  const currentRepairLength = Number(currentSample.metrics?.repair?.contentLength || 0);
  const currentFirstDraftFailure = currentSample.metrics?.firstDraft?.mappedFailureClass || currentSample.metrics?.mappedFailureClass?.firstDraft || null;
  const currentRepairFailure = currentSample.metrics?.repair?.mappedFailureClass || currentSample.metrics?.mappedFailureClass?.repair || null;
  const currentFirstDraftElapsed = Number(currentSample.metrics?.providerElapsedMs?.firstDraft || 0);
  const baselineFirstDraftElapsed = Number(baselineSample.metrics?.providerElapsedMs?.firstDraft || baselineSample.metrics?.firstDraft?.elapsedMs || 0);
  const firstDraftRecovered = baselineFirstDraftContentLength === 0 && currentFirstDraftLength > 0;
  const repairRecovered = baselineRepairContentLength === 0 && currentRepairLength > 0;
  const timeoutReduced = (baselineFirstDraftFailure === "timeout" || baselineRepairFailure === "timeout")
    && !(currentFirstDraftFailure === "timeout" || currentRepairFailure === "timeout");
  const elapsedImproved = baselineFirstDraftElapsed > 0 && currentFirstDraftElapsed > 0 && currentFirstDraftElapsed < baselineFirstDraftElapsed * 0.75;
  const clearlyImproved = firstDraftRecovered || repairRecovered || timeoutReduced;
  return {
    referenceTaskId: "task_289",
    baselineSampleId: baselineSample.sampleId,
    baselineFirstDraftContentLength,
    baselineRepairContentLength,
    baselineFirstDraftFailure,
    baselineRepairFailure,
    baselineFirstDraftElapsedMs: baselineFirstDraftElapsed || null,
    currentFirstDraftContentLength: currentFirstDraftLength,
    currentRepairContentLength: currentRepairLength,
    currentFirstDraftFailure,
    currentRepairFailure,
    currentFirstDraftElapsedMs: currentFirstDraftElapsed || null,
    firstDraftRecoveredFromZero: firstDraftRecovered,
    repairRecoveredFromZero: repairRecovered,
    timeoutReduced,
    elapsedImproved,
    clearlyImproved,
    partialLatencyImprovementOnly: elapsedImproved && !clearlyImproved,
    noImprovement: !clearlyImproved && !elapsedImproved
  };
}

async function runSample(sample, dependencies, healthProbe, baseline289Map) {
  const recommendationBundle = await buildRecommendationResult(sample.input, dependencies);
  const adaptedInput = recommendationBundle.adaptedInput || null;
  const managedRequestCandidate = buildManagedRequestCandidate(sample.input, recommendationBundle, dependencies);

  let prepareResponse = null;
  if (managedRequestCandidate.candidateStatus === "ready_candidate" && managedRequestCandidate.managedRequest) {
    const prepareResult = await prepareSession(managedRequestCandidate.managedRequest, dependencies);
    prepareResponse = prepareResult.response;
  }

  let tr = null;
  let chainElapsedMs = null;
  if (prepareResponse?.status === "ready" && prepareResponse?.llmHandoffId) {
    const handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
    if (handoffRecord) {
      const startedAt = Date.now();
      tr = await runTrustedRuntimeMainChain({ handoffRecord, dependencies });
      chainElapsedMs = Date.now() - startedAt;
    }
  }

  const recommendation = recommendationBundle.recommendation_result || {};
  const themeRecommendationPlanThemes = extractThemeNames(recommendation.themeRecommendationPlan?.themes || []);
  const firstDraft = tr?.firstDraft?.draft || null;
  const repairDraft = tr?.repair?.draft || null;
  const firstDraftText = draftToText(firstDraft);
  const finalDraft = repairDraft || firstDraft || null;
  const finalText = draftToText(finalDraft);
  const firstDraftRouteMeta = summarizeNodeRouteMeta(tr?.firstDraft?.execution?.routeMeta || null);
  const repairRouteMeta = summarizeNodeRouteMeta(tr?.repair?.execution?.routeMeta || null);
  const draftCheck = summarizeDraftCheck(tr?.repair?.draftCheck || tr?.firstDraft?.draftCheck || null);
  const deliveryCandidate = summarizeDeliveryCandidate(tr?.deliveryCandidate || null);
  const finalBucket = deriveFinalBucket({ deliveryCandidate, managedRequestCandidate });
  const visibleThemes = detectVisibleThemes(themeRecommendationPlanThemes, firstDraftText || finalText);
  const qualityInitial = initialQualityCheck({
    firstDraftText,
    sample,
    plannedThemes: themeRecommendationPlanThemes,
    visibleThemes,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null
  });

  const weatherSource = prepareResponse?.timeFacts?.find((item) => item.factType === "weather_now" || item.factType === "warning_status")?.networkCheck?.sourceMode
    || healthProbe?.weatherNow?.sourceMode
    || "unavailable";

  const metrics = {
    providerInvoked: {
      firstDraft: firstDraftRouteMeta.providerInvoked,
      repair: repairRouteMeta.providerInvoked
    },
    transportInvoked: {
      firstDraft: firstDraftRouteMeta.transportInvoked,
      repair: repairRouteMeta.transportInvoked
    },
    mappedFailureClass: {
      firstDraft: firstDraftRouteMeta.mappedFailureClass,
      repair: repairRouteMeta.mappedFailureClass
    },
    errorName: {
      firstDraft: firstDraftRouteMeta.errorName,
      repair: repairRouteMeta.errorName
    },
    firstDraft: {
      httpStatus: firstDraftRouteMeta.httpStatus,
      contentLength: firstDraftRouteMeta.contentLength,
      nonEmptyContent: firstDraftRouteMeta.nonEmptyContent,
      retryUsed: firstDraftRouteMeta.retryUsed,
      recoveredByRetry: firstDraftRouteMeta.recoveredByRetry,
      promptPayloadLength: firstDraftRouteMeta.promptPayloadLength,
      requestBodyLength: firstDraftRouteMeta.requestBodyLength,
      elapsedMs: firstDraftRouteMeta.providerElapsedMs,
      requestConfigSummary: firstDraftRouteMeta.requestConfigSummary,
      provider: firstDraftRouteMeta.provider,
      apiUrlSummary: firstDraftRouteMeta.apiUrlSummary,
      modelName: firstDraftRouteMeta.modelName,
      modelRoutingRole: firstDraftRouteMeta.modelRoutingRole,
      rawProviderStatus: firstDraftRouteMeta.rawProviderStatus,
      rawProviderMsg: firstDraftRouteMeta.rawProviderMsg,
      providerErrorCode: firstDraftRouteMeta.providerErrorCode,
      providerErrorCategory: firstDraftRouteMeta.providerErrorCategory,
      rawBodyKeys: firstDraftRouteMeta.rawBodyKeys,
      responsePattern: firstDraftRouteMeta.responsePattern
    },
    repair: {
      httpStatus: repairRouteMeta.httpStatus,
      contentLength: repairRouteMeta.contentLength,
      nonEmptyContent: repairRouteMeta.nonEmptyContent,
      retryUsed: repairRouteMeta.retryUsed,
      recoveredByRetry: repairRouteMeta.recoveredByRetry,
      promptPayloadLength: repairRouteMeta.promptPayloadLength,
      requestBodyLength: repairRouteMeta.requestBodyLength,
      elapsedMs: repairRouteMeta.providerElapsedMs,
      requestConfigSummary: repairRouteMeta.requestConfigSummary,
      provider: repairRouteMeta.provider,
      apiUrlSummary: repairRouteMeta.apiUrlSummary,
      modelName: repairRouteMeta.modelName,
      modelRoutingRole: repairRouteMeta.modelRoutingRole,
      rawProviderStatus: repairRouteMeta.rawProviderStatus,
      rawProviderMsg: repairRouteMeta.rawProviderMsg,
      providerErrorCode: repairRouteMeta.providerErrorCode,
      providerErrorCategory: repairRouteMeta.providerErrorCategory,
      rawBodyKeys: repairRouteMeta.rawBodyKeys,
      responsePattern: repairRouteMeta.responsePattern
    },
    stageSummaries: {
      firstDraft: firstDraftRouteMeta.stageSummaries,
      repair: repairRouteMeta.stageSummaries
    },
    fastPathUsed: {
      firstDraft: firstDraftRouteMeta.plainTextFastPathUsed,
      repair: repairRouteMeta.plainTextFastPathUsed
    },
    promptMode: {
      firstDraft: firstDraftRouteMeta.promptMode,
      repair: repairRouteMeta.promptMode
    },
    stageId: {
      firstDraft: firstDraftRouteMeta.stageId,
      repair: repairRouteMeta.stageId
    },
    finalDeliveryLevel: {
      firstDraft: firstDraftRouteMeta.finalDeliveryLevel,
      repair: repairRouteMeta.finalDeliveryLevel
    },
    degradedToScaffold: {
      firstDraft: firstDraftRouteMeta.degradedToScaffold,
      repair: repairRouteMeta.degradedToScaffold
    },
    frontendTotalElapsedMs: {
      firstDraft: firstDraftRouteMeta.frontendTotalElapsedMs,
      repair: repairRouteMeta.frontendTotalElapsedMs,
      totalChainEstimate: chainElapsedMs
    },
    providerElapsedMs: {
      firstDraft: firstDraftRouteMeta.providerElapsedMs,
      repair: repairRouteMeta.providerElapsedMs
    },
    retryUsed: {
      firstDraft: firstDraftRouteMeta.retryUsed,
      repair: repairRouteMeta.retryUsed
    },
    recoveredByRetry: {
      firstDraft: firstDraftRouteMeta.recoveredByRetry,
      repair: repairRouteMeta.recoveredByRetry
    },
    coercedDraftOutput: {
      firstDraft: firstDraftRouteMeta.coercedDraftOutput,
      repair: repairRouteMeta.coercedDraftOutput
    },
    parseStrategy: {
      firstDraft: firstDraftRouteMeta.parseStrategy,
      repair: repairRouteMeta.parseStrategy
    },
    responseStructureSummary: {
      firstDraft: firstDraftRouteMeta.responseStructureSummary,
      repair: repairRouteMeta.responseStructureSummary
    }
  };

  const draftExample = buildDraftExample(firstDraft, firstDraftText, firstDraftRouteMeta);
  const initialOutcome = classifyInitialOutcome({ firstDraftRouteMeta, repairRouteMeta, draftCheck });

  const sampleResult = {
    sampleId: sample.sampleId,
    baseline289SampleId: sample.baseline289SampleId || null,
    description: sample.description,
    frontendStructuredInput: sample.input.packInput.school,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    actualPackKind: managedRequestCandidate?.managedBy?.packKind || recommendation.packRecommendation?.packKind || null,
    decisionLayer: managedRequestCandidate?.managedBy?.decisionLayer || recommendation.primaryRecommendation?.decisionLayer || null,
    weatherSource,
    metrics,
    draftExample,
    firstDraftText,
    finalText,
    draftCheck,
    deliveryCandidate,
    finalBucket,
    qualityInitial,
    initialOutcome,
    comparisonToTask289: buildComparisonSummary({
      metrics
    }, sample.baseline289SampleId ? baseline289Map.get(sample.baseline289SampleId) || null : null)
  };

  sampleResult.qwenRouteConfirmed = metrics.firstDraft.provider === "openai-compatible"
    && metrics.firstDraft.modelName === "qwen3-max"
    && metrics.firstDraft.modelRoutingRole === "tr_realtime_model";
  sampleResult.resultBucket = classifyResultBucket(sampleResult);
  sampleResult.comparisonBucket = classifyComparisonBucket(sampleResult);

  return sampleResult;
}

function classifyComparisonBucket(sample) {
  if (!sample.qwenRouteConfirmed && sample.metrics.firstDraft.providerInvoked) {
    return "仍不可诊断";
  }
  const comparison = sample.comparisonToTask289;
  if (!comparison) {
    return "仍不可诊断";
  }
  if (sample.metrics.firstDraft.contentLength > 0 && sample.draftCheck?.status && comparison.clearlyImproved) {
    return "明显优于 task_289";
  }
  if (comparison.clearlyImproved || comparison.partialLatencyImprovementOnly) {
    return "有改善但仍不可交付";
  }
  if (sample.metrics.mappedFailureClass.firstDraft === "missing_execution") {
    return "仍不可诊断";
  }
  return "无明显改善";
}

function buildProjectConclusion(samples) {
  const firstDraftNonEmptyCount = samples.filter((sample) => sample.metrics.firstDraft.contentLength > 0).length;
  const qwen434StillAppearsCount = samples.filter((sample) => sample.metrics.firstDraft.providerErrorCode === "434").length;
  const providerBusinessErrorCount = samples.filter((sample) => sample.resultBucket === "provider_business_error").length;
  const providerProtocolErrorCount = samples.filter((sample) => sample.resultBucket === "provider_protocol_error").length;
  const timeoutCount = samples.filter((sample) => sample.metrics.mappedFailureClass.firstDraft === "timeout" || sample.metrics.mappedFailureClass.repair === "timeout").length;
  const comparable = samples.filter((sample) => sample.comparisonToTask289);
  const recoveredFromZeroCount = comparable.filter((sample) => sample.comparisonToTask289.firstDraftRecoveredFromZero).length;
  const timeoutReducedCount = comparable.filter((sample) => sample.comparisonToTask289.timeoutReduced).length;
  const clearlyImprovedCount = comparable.filter((sample) => sample.comparisonToTask289.clearlyImproved).length;
  const noImprovementCount = comparable.filter((sample) => sample.comparisonToTask289.noImprovement).length;
  return [
    `首稿非空样本 ${firstDraftNonEmptyCount}/${samples.length}`,
    `仍返回 434 的样本 ${qwen434StillAppearsCount}/${samples.length}`,
    `provider_business_error 样本 ${providerBusinessErrorCount}/${samples.length}`,
    `provider_protocol_error 样本 ${providerProtocolErrorCount}/${samples.length}`,
    `仍出现 timeout 的样本 ${timeoutCount}/${samples.length}`,
    `相较 task_289 从 0 字恢复首稿的样本 ${recoveredFromZeroCount}/${comparable.length || 1}`,
    `相较 task_289 timeout 下降的样本 ${timeoutReducedCount}/${comparable.length || 1}`,
    `相较 task_289 明显改善 ${clearlyImprovedCount}/${comparable.length || 1}`,
    `相较 task_289 无改善 ${noImprovementCount}/${comparable.length || 1}`
  ].join("；") + "。";
}

function buildCoreAnswers(samples) {
  const firstDraftNonEmptyCount = samples.filter((sample) => sample.metrics.firstDraft.contentLength > 0).length;
  const timeoutCount = samples.filter((sample) => sample.metrics.mappedFailureClass.firstDraft === "timeout" || sample.metrics.mappedFailureClass.repair === "timeout").length;
  const fastPathUsedCount = samples.filter((sample) => sample.metrics.fastPathUsed.firstDraft).length;
  const wrappedCount = samples.filter((sample) => sample.metrics.coercedDraftOutput.firstDraft).length;
  const qwenRouteConfirmedCount = samples.filter((sample) => sample.qwenRouteConfirmed).length;
  const clearlyImprovedCount = samples.filter((sample) => sample.comparisonToTask289?.clearlyImproved).length;
  const noImprovementCount = samples.filter((sample) => sample.comparisonToTask289?.noImprovement).length;
  const auditableDraftCount = samples.filter((sample) => sample.metrics.firstDraft.contentLength > 0 && sample.draftCheck?.status).length;
  const qwen434Count = samples.filter((sample) => sample.qwenRouteConfirmed && sample.metrics.firstDraft.providerErrorCode === "434").length;
  const providerBusinessErrorCount = samples.filter((sample) => sample.resultBucket === "provider_business_error").length;
  const providerProtocolErrorCount = samples.filter((sample) => sample.resultBucket === "provider_protocol_error").length;
  const repairTimeoutCount = samples.filter((sample) => sample.metrics.mappedFailureClass.repair === "timeout").length;
  const qwen434StillAppears = qwen434Count > 0;

  let mainProblem = "仍不可诊断";
  if (providerBusinessErrorCount >= Math.ceil(samples.length / 2)) {
    mainProblem = "provider 业务错误";
  } else if (providerProtocolErrorCount >= Math.ceil(samples.length / 2)) {
    mainProblem = "endpoint / 协议不兼容";
  } else if (timeoutCount >= Math.ceil(samples.length / 2)) {
    mainProblem = "TR timeout";
  } else if (repairTimeoutCount >= Math.ceil(samples.length / 2)) {
    mainProblem = "repair 阶段仍然超时";
  }

  return {
    fastPathEnabled: process.env.TR_FIRST_DRAFT_FAST_PATH || null,
    qwen434StillAppears,
    providerBusinessErrorCount,
    providerProtocolErrorCount,
    firstDraftRecovered: firstDraftNonEmptyCount > 0,
    firstDraftNonEmptyCount,
    repairNonEmptyCount: samples.filter((sample) => sample.metrics.repair.contentLength > 0).length,
    timeoutLowerThanHalf: timeoutCount < Math.ceil(samples.length / 2),
    timeoutAffectedCount: timeoutCount,
    fastPathUsedCount,
    wrappedFromPlainTextCount: wrappedCount,
    qwenRouteConfirmedCount,
    auditableDraftCount,
    clearlyImprovedComparedToTask289Count: clearlyImprovedCount,
    noImprovementComparedToTask289Count: noImprovementCount,
    qwenSuitableForRealtimeCandidate: qwenRouteConfirmedCount > 0 && firstDraftNonEmptyCount >= Math.ceil(samples.length / 2),
    qwenResponsePattern: qwen434Count > 0
      ? `qwen 首稿 ${qwen434Count}/${samples.length} 样本返回 HTTP 200，但 body.status=434 且无正文`
      : "未观察到稳定的 qwen 特征返回形态",
    mainProblem
  };
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# qwen 434 诊断修复后真实复验");
  lines.push("");
  lines.push("## 项目级结论");
  lines.push("- task_291 已完成 qwen 434 诊断修复后的真实复验，并明确区分了 provider 业务错误、协议适配问题与真实首稿恢复情况。");
  lines.push(`- 最小探针：httpStatus=${summary.probe?.httpStatus ?? "null"}，rawProviderStatus=${summary.probe?.rawProviderStatus ?? "null"}，providerErrorCategory=${summary.probe?.providerErrorCategory ?? "null"}`);
  lines.push(`- qwen 路由确认：${summary.coreAnswers.qwenRouteConfirmedCount}/${summary.samples.length}`);
  lines.push(`- qwen 434 是否仍出现：${summary.coreAnswers.qwen434StillAppears ? "是" : "否"}`);
  lines.push(`- 首稿是否恢复非空：${summary.coreAnswers.firstDraftRecovered ? "是" : "否"}`);
  lines.push(`- repair 是否仍被 timeout 影响：${summary.coreAnswers.timeoutAffectedCount > 0 ? "是" : "否"}`);
  lines.push(`- 相比 task_289 明显改善：${summary.coreAnswers.clearlyImprovedComparedToTask289Count}/${summary.samples.length}`);
  lines.push(`- 相比 task_289 无改善：${summary.coreAnswers.noImprovementComparedToTask289Count}/${summary.samples.length}`);
  lines.push(`- 当前主要问题：${summary.coreAnswers.mainProblem}`);
  lines.push(`- 项目结论：${summary.projectConclusion}`);
  lines.push(`- qwen 首稿主要返回形态：${summary.coreAnswers.qwenResponsePattern || "unknown"}`);
  lines.push("");
  lines.push("## 最小探针");
  lines.push("```json");
  lines.push(JSON.stringify(summary.probe || {}, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 对照说明");
  lines.push("- 对照基线采用 `task_289` 的同类真实样本诊断结果，不额外重跑旧版 qwen 诊断脚本。");
  lines.push("");
  lines.push("## 样本明细");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- recommendedTheme：\`${sample.recommendedTheme || "null"}\``);
    lines.push(`- packKind：\`${sample.actualPackKind || "null"}\``);
    lines.push(`- weatherSource：\`${sample.weatherSource}\``);
    lines.push(`- qwenRouteConfirmed：\`${sample.qwenRouteConfirmed}\``);
    lines.push(`- 初判：${sample.initialOutcome}`);
    lines.push(`- 对照分桶：${sample.comparisonBucket}`);
    lines.push(`- 诊断分桶：${sample.resultBucket}`);
    lines.push(`- 最终分桶：\`${sample.finalBucket.bucket}\``);
    lines.push(`- draft-check：\`${sample.draftCheck?.status || "not_run"}\``);
    lines.push(`- quality 初判：\`${JSON.stringify(sample.qualityInitial)}\``);
    if (sample.draftExample) {
      lines.push(`- 纯文本包装：${sample.draftExample.wrappedFromPlainText ? "是" : "否"}`);
    }
    lines.push("");
    lines.push("#### 执行指标");
    lines.push("```json");
    lines.push(JSON.stringify(sample.metrics, null, 2));
    lines.push("```");
    lines.push("");
    if (sample.draftExample) {
      lines.push("#### 正文样例");
      lines.push("```json");
      lines.push(JSON.stringify(sample.draftExample, null, 2));
      lines.push("```");
      lines.push("");
    }
    lines.push("#### 实际正文");
    lines.push("```text");
    lines.push(sample.firstDraftText || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const baseline289Map = readBaseline289();
  const probe = await runTask290QwenProviderProbe();
  const healthProbe = await runCheckSchoolWeatherProvider({
    districtCode: "330110",
    cityCode: "330100",
    provinceCode: "330000",
    countryCode: "CN"
  });

  const samples = [];
  for (const sample of buildSamples()) {
    console.error(`[task291] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, healthProbe, baseline289Map);
    samples.push(result);
    console.error(`[task291] done ${sample.sampleId} firstDraft=${result.metrics.firstDraft.contentLength} bucket=${result.finalBucket.bucket}`);
  }

  const bucketCounts = samples.reduce((acc, sample) => {
    acc[sample.finalBucket.bucket] = (acc[sample.finalBucket.bucket] || 0) + 1;
    return acc;
  }, {});
  const outcomeCounts = samples.reduce((acc, sample) => {
    acc[sample.initialOutcome] = (acc[sample.initialOutcome] || 0) + 1;
    return acc;
  }, {});
  const resultBucketCounts = samples.reduce((acc, sample) => {
    acc[sample.resultBucket] = (acc[sample.resultBucket] || 0) + 1;
    return acc;
  }, {});

  const summary = {
    taskId: "task_291",
    generatedAt: new Date().toISOString(),
    environment: {
      llmConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL && process.env.SCHOOL_SAFETY_LLM_API_KEY && process.env.SCHOOL_SAFETY_LLM_MODEL),
      modelProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || "openai-compatible",
      modelName: process.env.SCHOOL_SAFETY_LLM_MODEL || "unknown",
      apiUrl: process.env.SCHOOL_SAFETY_LLM_API_URL ? "configured" : "missing",
      apiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || ""),
      fastPathMode: process.env.TR_FIRST_DRAFT_FAST_PATH || null,
      firstDraftModelOverride: {
        provider: process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || null,
        apiUrl: process.env.TR_FIRST_DRAFT_MODEL_API_URL ? "configured" : "missing",
        modelName: process.env.TR_FIRST_DRAFT_MODEL_NAME || null,
        authMode: process.env.TR_FIRST_DRAFT_MODEL_AUTH_MODE || null
      }
    },
    baseline: {
      referenceTaskId: "task_289",
      path: baseline289Path,
      note: "对照采用 task_289 的同类真实样本诊断摘要，不额外重跑旧配置。"
    },
    probe: {
      httpStatus: probe.httpStatus ?? null,
      topLevelKeys: probe.topLevelKeys || [],
      rawProviderStatus: probe.rawStatus ?? null,
      rawProviderMsg: probe.rawMsg ?? null,
      providerErrorCode: probe.providerErrorCode ?? null,
      providerErrorCategory: probe.providerErrorCategory ?? null,
      responsePattern: probe.responsePattern ?? null,
      contentLength: probe.contentLength ?? 0,
      provider: probe.provider ?? null,
      apiUrlSummary: probe.apiUrlSummary ?? null,
      modelName: probe.model ?? null
    },
    healthProbe,
    samples,
    bucketCounts,
    outcomeCounts,
    resultBucketCounts,
    coreAnswers: buildCoreAnswers(samples),
    projectConclusion: buildProjectConclusion(samples)
  };

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(projectRoot, "docs/project-documents/archive/school-safety/SchoolSafety-qwen434诊断修复后真实复验-v1-task_291-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety qwen 434 诊断修复后真实复验 v1\n\n${markdown}`, "utf8");

  process.stdout.write(`${JSON.stringify({
    taskId: summary.taskId,
    projectConclusion: summary.projectConclusion,
    coreAnswers: summary.coreAnswers,
    bucketCounts: summary.bucketCounts,
    outcomeCounts: summary.outcomeCounts,
    outputPaths: { jsonPath, mdPath, docPath }
  }, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
