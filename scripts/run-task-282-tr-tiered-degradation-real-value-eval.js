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
const { createSchoolWeatherFactProvider } = require("../packs/school-safety/providers/school-weather-fact-provider");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { getCompiledSchoolRequestArtifacts } = require("../packs/school-safety/request-compiler");
const { runCheckSchoolWeatherProvider } = require("./check-school-weather-provider");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const docDir = path.join(projectRoot, "docs", "project-documents");
const reportBasename = "task-282-tr-tiered-degradation-real-value-validation";
const baseline279Path = path.join(reportDir, "task-279-tr-realtime-latency-real-validation.json");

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

const LOCALITY_HINT_KEYWORDS = [
  "校门口", "路口", "接送", "沿街", "周边", "人车", "放学路上", "小区门口", "电梯", "楼道", "转弯", "车辆盲区"
];

const LOW_GRADE_BEHAVIOR_KEYWORDS = [
  "走斑马线", "不抢行", "不横穿", "别推搡", "别挤", "等候", "牵好", "慢一点", "先离开", "告诉家长", "告诉老师"
];

const GUARDIAN_ROLE_KEYWORDS = ["接送", "提醒", "转告", "陪同", "看护", "等候", "照看", "留意"];
const SCENE_TIME_KEYWORDS = ["今天", "本周", "周末", "假前", "放学", "返校", "路上"];
const SAFETY_CLOSURE_KEYWORDS = ["平安", "安全", "一起", "配合", "照看", "看护", "顺利"];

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

function compactObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(Object.entries(value).filter(([, current]) => current !== undefined));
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

function summarizeNodeRouteMeta(routeMeta) {
  if (!routeMeta) {
    return {
      providerInvoked: false,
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
      rawFailureClass: "missing_execution",
      failureClass: "missing_execution",
      errorMessage: null
    };
  }
  return {
    providerInvoked: routeMeta.providerInvoked ?? null,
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
    rawFailureClass: routeMeta.rawFailureClass || routeMeta.failureClass || null,
    failureClass: routeMeta.failureClass || null,
    errorMessage: routeMeta.errorMessage || null,
    responseStructureSummary: routeMeta.responseStructureSummary || null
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
      sampleId: "T282_A_1m_3themes_hz_g2_generic",
      baseline279SampleId: "T279_A_1m_3themes_hz_g2_generic",
      description: "dismissal_1m / tagCount=3 / contentLenth=200 / 杭州 / 小学二年级 / 家长群提醒",
      input: buildStructuredInput({
        requestId: "task282_a_001",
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
      sampleId: "T282_B_1m_4themes_hz_g2_expand",
      baseline279SampleId: "T279_B_1m_4themes_hz_g2_expand",
      description: "dismissal_1m / tagCount=4 / contentLenth=200 / 杭州 / 小学二年级 / 家长群提醒",
      input: buildStructuredInput({
        requestId: "task282_b_001",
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
      sampleId: "T282_C_5m_5themes_hz_g2_weekly",
      baseline279SampleId: "T279_C_5m_5themes_hz_g2_weekly",
      description: "weekly_5m / tagCount=5 / contentLenth=500 / 杭州 / 小学二年级 / 家长群提醒",
      input: buildStructuredInput({
        requestId: "task282_c_001",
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
      sampleId: "T282_D_30m_7themes_hz_g2_holiday",
      baseline279SampleId: "T279_D_30m_7themes_hz_g2_holiday",
      description: "holiday_30m / tagCount=7 / contentLenth=1000 / 杭州 / 小学二年级 / 假前家长群提醒",
      input: buildStructuredInput({
        requestId: "task282_d_001",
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
      sampleId: "T282_E_fire_protection",
      baseline279SampleId: "T279_E_fire_protection",
      description: "显式消防保护样本",
      input: buildStructuredInput({
        requestId: "task282_e_001",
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
      sampleId: "T282_F_weather_holiday_explicit",
      baseline279SampleId: "T279_F_weather_holiday_explicit",
      description: "显式天气/假期样本",
      input: buildStructuredInput({
        requestId: "task282_f_001",
        datetime: "2026年04月30日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "假前天气和出行安全家长群提醒，讲讲周末外出和天气变化",
        appellation: "家长们",
        tagCount: 7,
        contentLenth: 1000
      })
    },
    {
      sampleId: "T282_G_1m_3themes_suzhou_g2_generic",
      baseline279SampleId: null,
      description: "异地样本 / dismissal_1m / tagCount=3 / contentLenth=200 / 苏州 / 小学二年级 / 家长群提醒",
      input: buildStructuredInput({
        requestId: "task282_g_001",
        datetime: "2026年04月15日",
        prv: "江苏省",
        city: "苏州市",
        grade: "小学二年级",
        scene: "学生校内外家长群提醒",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200
      })
    }
  ];

  const only = String(process.env.TASK282_SAMPLE_IDS || "").split(",").map((item) => item.trim()).filter(Boolean);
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

function detectLocalityVisibility({ text, localitySummary }) {
  const normalizedText = String(text || "");
  const hits = new Set();
  for (const keyword of LOCALITY_HINT_KEYWORDS) {
    if (normalizedText.includes(keyword)) {
      hits.add(keyword);
    }
  }
  const summaryTokens = String(localitySummary || "")
    .split(/[，、；。：\s]/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2 && item.length <= 8);
  for (const token of summaryTokens) {
    if (normalizedText.includes(token)) {
      hits.add(token);
    }
  }
  return {
    visible: hits.size > 0,
    hits: Array.from(hits)
  };
}

function detectDoubleReminder(text) {
  const normalizedText = String(text || "").trim();
  if (!normalizedText) {
    return false;
  }
  if (/(版本一|版本二|方案一|方案二|备选一|备选二)/.test(normalizedText)) {
    return true;
  }
  const lines = normalizedText.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  if (lines.length >= 3 && lines[0] && lines[2] && lines[0] === lines[2] && /提醒/.test(lines[0])) {
    return true;
  }
  return lines.filter((line) => /安全提醒|提醒/.test(line)).length >= 2;
}

function readTask279Baseline() {
  if (!fs.existsSync(baseline279Path)) {
    return new Map();
  }
  const baseline = JSON.parse(fs.readFileSync(baseline279Path, "utf8"));
  const map = new Map();
  for (const sample of baseline.samples || []) {
    map.set(sample.sampleId, sample);
  }
  return map;
}

function getFirstLine(text) {
  return String(text || "").split(/\n+/).map((line) => line.trim()).filter(Boolean)[0] || "";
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

function evaluateFormatCompliance(finalText) {
  const firstLine = getFirstLine(finalText);
  const titleText = /^\{(.+)\}$/.test(firstLine) ? firstLine.replace(/^\{(.+)\}$/, "$1") : firstLine;
  return {
    firstLineIsBracketedTopic: /^\{.+\}$/.test(firstLine),
    topicLengthWithin15: countChineseLength(titleText) <= 15,
    noExtraExplanation: !/(备注|说明|注：|以上内容|供参考|生成要求|字数)/.test(String(finalText || ""))
  };
}

function evaluateBusinessPromptExecution({ finalText, frontendStructuredInput }) {
  const text = String(finalText || "");
  const scene = String(frontendStructuredInput.scene || "");
  const appellation = String(frontendStructuredInput.appellation || "");
  const grade = String(frontendStructuredInput.grade || "");
  const contentLength = Number(frontendStructuredInput.contentLenth || 0);
  const length = countChineseLength(text);
  return {
    usesDatetime: SCENE_TIME_KEYWORDS.some((item) => text.includes(item)),
    usesAppellation: text.includes(appellation) || /家长们|各位家长|请家长/.test(text),
    reflectsGrade: text.includes(grade) || LOW_GRADE_BEHAVIOR_KEYWORDS.some((item) => text.includes(item)),
    reflectsScene: scene.includes("家长群") ? /家长|接送|放学|周末|假前/.test(text) : scene.split(/[，、\s]/).some((item) => item && text.includes(item)),
    nearOrWithinContentLength: nearTargetLength(length, contentLength),
    hasSafetyClosure: SAFETY_CLOSURE_KEYWORDS.some((item) => String(text.split(/\n+/).slice(-1)[0] || text.slice(-20)).includes(item)),
    actualLength: length,
    targetLength: contentLength
  };
}

function evaluateMultiTheme({ plannedThemes, visibleThemes, recommendedTheme }) {
  const missingThemes = plannedThemes.filter((theme) => !visibleThemes.includes(theme));
  return {
    plannedThemeCount: plannedThemes.length,
    visibleThemeCount: visibleThemes.length,
    missingThemes,
    suckedByRecommendedThemeSingleTheme: plannedThemes.length > 1 && visibleThemes.length <= 1 && (!visibleThemes.length || visibleThemes.includes(recommendedTheme))
  };
}

function evaluateLocality({ finalText, frontendStructuredInput, localityVisible, localityHits, localitySummary, visibleThemes }) {
  const text = String(finalText || "");
  const basicAnchors = [frontendStructuredInput.prv, frontendStructuredInput.city, "杭州", "浙江", "临平", "毕节", "贵州"].filter(Boolean);
  const anchorHits = basicAnchors.filter((item) => text.includes(item));
  const localityRiskExpression = localityHits.length > 0 || /(校门口|路口|接送|放学路上|车辆盲区|沿街|周边)/.test(text);
  const timeWindowExpression = /今天|本周|周末|假前|放学/.test(text);
  return {
    basicLocalityAnchorVisible: anchorHits.length > 0 || localityHits.length > 0,
    anchorHits: Array.from(new Set([...anchorHits, ...localityHits])),
    localityRiskExpressionVisible: localityRiskExpression,
    regionThemeTimeWindowDifferenceVisible: localityVisible && localityRiskExpression && timeWindowExpression && visibleThemes.length > 0,
    nationallyGenericOnly: !localityVisible && anchorHits.length === 0 && !localitySummary
  };
}

function evaluateGradeAdaptation({ finalText, draftIssueTypes }) {
  const text = String(finalText || "");
  return {
    explicitlyFitsGrade2: /二年级|孩子|娃/.test(text) || LOW_GRADE_BEHAVIOR_KEYWORDS.some((item) => text.includes(item)),
    hasLowerGradeBehaviorBoundary: LOW_GRADE_BEHAVIOR_KEYWORDS.some((item) => text.includes(item)),
    avoidsAdultLikeAbstractness: !draftIssueTypes.includes("age_behavior_boundary_missing") && !draftIssueTypes.includes("audience_language_too_abstract")
  };
}

function evaluateParentGroupFit(finalText) {
  const text = String(finalText || "");
  return {
    speaksToParents: /家长们|各位家长|请家长/.test(text),
    includesGuardianResponsibility: GUARDIAN_ROLE_KEYWORDS.some((item) => text.includes(item)),
    notDirectlyTalkingOnlyToStudents: !/^同学们/.test(text.trim())
  };
}

function scoreTadOsValue({ formatCompliance, businessPromptExecution, multiTheme, localityPackage, gradeAdaptation, parentGroupFit, finalBucket, finalText }) {
  if (!String(finalText || "").trim()) {
    return {
      label: "不可交付",
      reason: "没有稳定拿到可审正文，当前还不能谈正文层价值。"
    };
  }

  let score = 0;
  if (formatCompliance.firstLineIsBracketedTopic && formatCompliance.topicLengthWithin15 && formatCompliance.noExtraExplanation) score += 2;
  if (businessPromptExecution.usesAppellation && businessPromptExecution.reflectsScene) score += 2;
  if (businessPromptExecution.reflectsGrade && businessPromptExecution.nearOrWithinContentLength && businessPromptExecution.hasSafetyClosure) score += 2;
  if (multiTheme.visibleThemeCount >= 2) score += 2;
  if (localityPackage.localityRiskExpressionVisible || localityPackage.basicLocalityAnchorVisible) score += 2;
  if (gradeAdaptation.hasLowerGradeBehaviorBoundary && gradeAdaptation.avoidsAdultLikeAbstractness) score += 1;
  if (parentGroupFit.speaksToParents && parentGroupFit.includesGuardianResponsibility && parentGroupFit.notDirectlyTalkingOnlyToStudents) score += 1;

  if (finalBucket.bucket === "可直接交付" || (finalBucket.bucket === "受控交付" && score >= 7 && !multiTheme.suckedByRecommendedThemeSingleTheme)) {
    return {
      label: "TAD OS 价值明显",
      reason: "正文已经不只是单一主题提醒，能看出业务 Prompt、场景约束和属地增强共同起作用。"
    };
  }
  if (score >= 4) {
    return {
      label: "TAD OS 价值部分体现",
      reason: "正文里能看到场景、属地或学段增强，但多主题和格式执行还不完整。"
    };
  }
  return {
    label: finalBucket.bucket === "暂不可交付" ? "不可交付" : "接近直连 Prompt",
    reason: finalBucket.bucket === "暂不可交付"
      ? "虽然部分链路信号可见，但正文还不足以支持业务交付。"
      : "正文更像单主题直接提示，Pack 计划和属地差异没有充分转成正文价值。"
  };
}

function buildSampleConclusion(sample) {
  const firstDraftTimeout = sample.metrics.firstDraft.mappedFailureClass === "timeout";
  const repairTimeout = sample.metrics.repair.mappedFailureClass === "timeout";
  if (firstDraftTimeout || repairTimeout) {
    return "TR timeout 仍有明显影响";
  }
  if (sample.quality.multiTheme.suckedByRecommendedThemeSingleTheme) {
    return "推荐计划已生成，但正文仍被 recommendedTheme 单主题吸走";
  }
  if (!sample.quality.localityPackage.localityRiskExpressionVisible) {
    return "属地资产还没有稳定进入正文";
  }
  if (!sample.quality.businessPromptExecution.reflectsScene || !sample.quality.businessPromptExecution.usesAppellation) {
    return "业务 Prompt 执行不足";
  }
  if (sample.draftCheck?.status === "fail") {
    return "正文已形成，但被 draft-check 拦截";
  }
  return "正文层价值已经可见";
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# TR 分层降级后真实链路价值复验");
  lines.push("");
  lines.push("## 项目级结论");
  lines.push(`- task_282 用真实链路验证 task_281 后的前端时延、非空率、分层降级，以及 Pack 资产是否真正转化为正文层价值。`);
  lines.push(`- timeout 是否下降：${summary.coreAnswers.timeoutDecreased ? "是" : "否"}`);
  lines.push(`- 首稿是否稳定非空：${summary.coreAnswers.firstDraftStableNonEmpty ? "是" : "否"}`);
  lines.push(`- TAD OS 是否明显优于业务自己直连 Prompt：${summary.coreAnswers.tadOsClearlyBetterThanDirectPrompt}`);
  lines.push(`- 当前主要问题：${summary.primaryProblem}`);
  lines.push(`- 分桶：${JSON.stringify(summary.bucketCounts)}`);
  lines.push("");
  lines.push("## 样本明细");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- recommendedTheme：\`${sample.recommendedTheme || "null"}\``);
    lines.push(`- plannedThemeCount / visibleThemeCount：\`${sample.quality.multiTheme.plannedThemeCount}\` / \`${sample.quality.multiTheme.visibleThemeCount}\``);
    lines.push(`- missingThemes：\`${JSON.stringify(sample.quality.multiTheme.missingThemes)}\``);
    lines.push(`- 属地正文可见：${sample.quality.localityPackage.localityRiskExpressionVisible ? "是" : "否"}`);
    lines.push(`- 价值判断：${sample.valueJudgment.label}`);
    lines.push(`- 判断依据：${sample.valueJudgment.reason}`);
    lines.push(`- 当前归因：${sample.sampleConclusion}`);
    lines.push(`- finalDeliveryLevel：\`${sample.metrics.finalDeliveryLevel.firstDraft || "null"}\` / \`${sample.metrics.finalDeliveryLevel.repair || "null"}\``);
    lines.push(`- degradedToScaffold：\`${JSON.stringify(sample.metrics.degradedToScaffold)}\``);
    lines.push(`- 最终分桶：\`${sample.finalBucket.bucket}\``);
    lines.push("");
    lines.push("#### 链路指标");
    lines.push("```json");
    lines.push(JSON.stringify(sample.metrics, null, 2));
    lines.push("```");
    lines.push("");
    lines.push("#### 正文质量标注");
    lines.push("```json");
    lines.push(JSON.stringify(sample.quality, null, 2));
    lines.push("```");
    lines.push("");
    lines.push("#### 实际正文");
    lines.push("```text");
    lines.push(sample.finalText || sample.firstDraftText || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

async function runSample(sample, dependencies, healthProbe, baseline279Map) {
  const recommendationBundle = await buildRecommendationResult(sample.input, dependencies);
  const adaptedInput = recommendationBundle.adaptedInput || null;
  const compiledRequestArtifacts = getCompiledSchoolRequestArtifacts(adaptedInput || sample.input, {
    packBundle: dependencies.packBundle
  }) || null;
  const compiledRequestContext = adaptedInput?.packInput?.school?.compiledRequestContext || null;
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
  const llmHandoff = prepareResponse?.llmHandoff || null;
  const firstDraft = tr?.firstDraft?.draft || null;
  const repairDraft = tr?.repair?.draft || null;
  const finalDraft = repairDraft || firstDraft || null;
  const firstDraftText = draftToText(firstDraft);
  const finalText = draftToText(finalDraft);
  const draftCheck = summarizeDraftCheck(tr?.repair?.draftCheck || tr?.firstDraft?.draftCheck || null);
  const deliveryCandidate = summarizeDeliveryCandidate(tr?.deliveryCandidate || null);
  const finalBucket = deriveFinalBucket({ deliveryCandidate, managedRequestCandidate });
  const weatherSource = prepareResponse?.timeFacts?.find((item) => item.factType === "weather_now" || item.factType === "warning_status")?.networkCheck?.sourceMode
    || healthProbe?.weatherNow?.sourceMode
    || "unavailable";

  const firstDraftRouteMeta = summarizeNodeRouteMeta(tr?.firstDraft?.execution?.routeMeta || null);
  const repairRouteMeta = summarizeNodeRouteMeta(tr?.repair?.execution?.routeMeta || null);
  const themeRecommendationPlanThemes = extractThemeNames(
    recommendation.themeRecommendationPlan?.themes || compiledRequestContext?.themeRecommendationPlan?.themes || []
  );
  const visibleThemes = detectVisibleThemes(themeRecommendationPlanThemes, finalText || firstDraftText);
  const localitySummary = llmHandoff?.context_brief?.region?.localityGuidanceSummary || null;
  const localityVisibility = detectLocalityVisibility({ text: finalText || firstDraftText, localitySummary });

  const quality = {
    formatCompliance: evaluateFormatCompliance(finalText || firstDraftText),
    businessPromptExecution: evaluateBusinessPromptExecution({
      finalText: finalText || firstDraftText,
      frontendStructuredInput: sample.input.packInput.school
    }),
    multiTheme: evaluateMultiTheme({
      plannedThemes: themeRecommendationPlanThemes,
      visibleThemes,
      recommendedTheme: recommendation.recommendedTheme?.scenario || null
    }),
    localityPackage: evaluateLocality({
      finalText: finalText || firstDraftText,
      frontendStructuredInput: sample.input.packInput.school,
      localityVisible: localityVisibility.visible,
      localityHits: localityVisibility.hits,
      localitySummary,
      visibleThemes
    }),
    gradeAdaptation: evaluateGradeAdaptation({
      finalText: finalText || firstDraftText,
      draftIssueTypes: draftCheck?.issueTypes || []
    }),
    parentGroupFit: evaluateParentGroupFit(finalText || firstDraftText)
  };

  const metrics = {
    providerInvoked: {
      firstDraft: firstDraftRouteMeta.providerInvoked,
      repair: repairRouteMeta.providerInvoked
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
      contentLength: firstDraftRouteMeta.contentLength,
      httpStatus: firstDraftRouteMeta.httpStatus,
      nonEmptyContent: firstDraftRouteMeta.nonEmptyContent,
      rawFailureClass: firstDraftRouteMeta.rawFailureClass,
      mappedFailureClass: firstDraftRouteMeta.mappedFailureClass,
      providerInvoked: firstDraftRouteMeta.providerInvoked,
      finalDeliveryLevel: firstDraftRouteMeta.finalDeliveryLevel
    },
    repair: {
      contentLength: repairRouteMeta.contentLength,
      httpStatus: repairRouteMeta.httpStatus,
      nonEmptyContent: repairRouteMeta.nonEmptyContent,
      rawFailureClass: repairRouteMeta.rawFailureClass,
      mappedFailureClass: repairRouteMeta.mappedFailureClass,
      providerInvoked: repairRouteMeta.providerInvoked,
      finalDeliveryLevel: repairRouteMeta.finalDeliveryLevel
    },
    stageSummaries: {
      firstDraft: firstDraftRouteMeta.stageSummaries,
      repair: repairRouteMeta.stageSummaries
    },
    degradedToScaffold: {
      firstDraft: firstDraftRouteMeta.degradedToScaffold,
      repair: repairRouteMeta.degradedToScaffold
    },
    finalDeliveryLevel: {
      firstDraft: firstDraftRouteMeta.finalDeliveryLevel,
      repair: repairRouteMeta.finalDeliveryLevel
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
    }
  };

  const baseline = sample.baseline279SampleId ? baseline279Map.get(sample.baseline279SampleId) || null : null;
  const comparisonToTask279 = baseline ? {
    baselineSampleId: sample.baseline279SampleId,
    baselineFirstDraftFailure: baseline.first_draft?.mappedFailureClass || baseline.first_draft?.failureClass || null,
    baselineRepairFailure: baseline.repair?.mappedFailureClass || baseline.repair?.failureClass || null,
    baselineFirstDraftNonEmpty: Boolean(baseline.first_draft?.nonEmptyContent),
    baselineRepairNonEmpty: Boolean(baseline.repair?.nonEmptyContent),
    baselineFrontendTotalElapsedMs: Number(baseline.first_draft?.frontendElapsedMs || 0) + Number(baseline.repair?.frontendElapsedMs || 0) || null,
    currentFrontendTotalElapsedMs: Number(metrics.frontendTotalElapsedMs.firstDraft || 0) + Number(metrics.frontendTotalElapsedMs.repair || 0) || metrics.frontendTotalElapsedMs.totalChainEstimate || null,
    timeoutDecreased: (baseline.first_draft?.mappedFailureClass === 'timeout' || baseline.repair?.mappedFailureClass === 'timeout')
      && !(metrics.mappedFailureClass.firstDraft === 'timeout' && metrics.mappedFailureClass.repair === 'timeout')
  } : null;

  const sampleResult = {
    sampleId: sample.sampleId,
    baseline279SampleId: sample.baseline279SampleId || null,
    description: sample.description,
    frontendStructuredInput: sample.input.packInput.school,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    actualPackKind: managedRequestCandidate?.managedBy?.packKind || recommendation.packRecommendation?.packKind || null,
    decisionLayer: managedRequestCandidate?.managedBy?.decisionLayer || recommendation.primaryRecommendation?.decisionLayer || null,
    packAuthoringPrompt: compactObject({
      businessPromptAsset: llmHandoff?.pack_authoring_prompt?.businessPromptAsset || null,
      selectedTemplate: llmHandoff?.pack_authoring_prompt?.selectedTemplate
        ? {
            promptLines: llmHandoff.pack_authoring_prompt.selectedTemplate.promptLines || []
          }
        : null
    }),
    themeRecommendationPlan: {
      desiredThemeCount: recommendation.themeRecommendationPlan?.desiredThemeCount || compiledRequestContext?.themeRecommendationPlan?.desiredThemeCount || null,
      themes: themeRecommendationPlanThemes
    },
    generationPlan: compiledRequestContext?.generationPlan || null,
    localityGuidanceSummary: localitySummary,
    weatherSource,
    metrics,
    quality,
    firstDraftText,
    finalText,
    draftCheck,
    finalBucket,
    visibleThemes,
    localityVisible: localityVisibility.visible,
    localityHits: localityVisibility.hits,
    doubleReminder: detectDoubleReminder(finalText || firstDraftText),
    checkpoints: {
      recommendedTheme: recommendation.recommendedTheme || null,
      primaryRecommendation: recommendation.primaryRecommendation || null,
      secondaryWatchlist: recommendation.secondaryWatchlist || [],
      compiledRequestArtifacts: compiledRequestArtifacts ? {
        businessPromptTemplateSelection: compiledRequestArtifacts.requestContext?.businessPromptTemplateSelection || null,
        generationPlan: compiledRequestArtifacts.requestContext?.generationPlan || null
      } : null
    },
    comparisonToTask279
  };

  sampleResult.valueJudgment = scoreTadOsValue({
    formatCompliance: quality.formatCompliance,
    businessPromptExecution: quality.businessPromptExecution,
    multiTheme: quality.multiTheme,
    localityPackage: quality.localityPackage,
    gradeAdaptation: quality.gradeAdaptation,
    parentGroupFit: quality.parentGroupFit,
    finalBucket,
    finalText: finalText || firstDraftText
  });
  sampleResult.sampleConclusion = buildSampleConclusion(sampleResult);
  return sampleResult;
}

function buildProjectConclusion(samples) {
  const matched = samples.filter((sample) => sample.comparisonToTask279);
  const timeoutImprovedCount = matched.filter((sample) => sample.comparisonToTask279.timeoutDecreased).length;
  const firstDraftNonEmptyCount = samples.filter((sample) => sample.metrics.firstDraft.nonEmptyContent || sample.metrics.firstDraft.contentLength > 0).length;
  const scaffoldOrUsableCount = samples.filter((sample) => {
    const levels = [sample.metrics.finalDeliveryLevel.firstDraft, sample.metrics.finalDeliveryLevel.repair].filter(Boolean);
    return levels.includes('scaffold_draft') || levels.includes('patch_failed_but_first_draft_usable') || levels.includes('full_draft');
  }).length;
  const valueCounts = samples.reduce((acc, sample) => {
    acc[sample.valueJudgment.label] = (acc[sample.valueJudgment.label] || 0) + 1;
    return acc;
  }, {});
  const parts = [];
  parts.push(`相较 task_279，${timeoutImprovedCount}/${matched.length || 1} 个对照样本的 timeout 形态有所下降或发生分化`);
  parts.push(`首稿非空样本为 ${firstDraftNonEmptyCount}/${samples.length}`);
  parts.push(`至少拿到可审正文或骨架层级的样本为 ${scaffoldOrUsableCount}/${samples.length}`);
  parts.push(`价值判断分布为 ${JSON.stringify(valueCounts)}`);
  return `${parts.join('；')}。`;
}

function determinePrimaryProblem(samples) {
  const counters = {
    timeout: 0,
    multiThemeNotVisible: 0,
    localityNotVisible: 0,
    businessPromptWeak: 0,
    draftCheckStrict: 0,
    repairIneffective: 0
  };
  for (const sample of samples) {
    if (sample.metrics.mappedFailureClass.firstDraft === 'timeout' || sample.metrics.mappedFailureClass.repair === 'timeout') counters.timeout += 1;
    if (sample.quality.multiTheme.plannedThemeCount > 1 && sample.quality.multiTheme.visibleThemeCount < 2) counters.multiThemeNotVisible += 1;
    if (!sample.quality.localityPackage.localityRiskExpressionVisible) counters.localityNotVisible += 1;
    if (!(sample.quality.businessPromptExecution.usesAppellation && sample.quality.businessPromptExecution.reflectsScene && sample.quality.businessPromptExecution.hasSafetyClosure)) counters.businessPromptWeak += 1;
    if (sample.draftCheck?.status === 'fail') counters.draftCheckStrict += 1;
    if (sample.metrics.firstDraft.contentLength > 0 && sample.metrics.repair.contentLength === 0 && sample.metrics.mappedFailureClass.repair) counters.repairIneffective += 1;
  }
  return Object.entries(counters).sort((a, b) => b[1] - a[1])[0][0];
}

function buildCoreAnswers(samples) {
  const matched = samples.filter((sample) => sample.comparisonToTask279);
  const timeoutDecreased = matched.filter((sample) => sample.comparisonToTask279.timeoutDecreased).length >= Math.ceil((matched.length || 1) / 2);
  const firstDraftStableNonEmpty = samples.filter((sample) => sample.metrics.firstDraft.contentLength > 0).length >= Math.ceil(samples.length / 2);
  const obviousCount = samples.filter((sample) => sample.valueJudgment.label === 'TAD OS 价值明显').length;
  const partialCount = samples.filter((sample) => sample.valueJudgment.label === 'TAD OS 价值部分体现').length;
  const directLikeCount = samples.filter((sample) => sample.valueJudgment.label === '接近直连 Prompt').length;
  let tadOsClearlyBetterThanDirectPrompt = '否';
  if (obviousCount >= 2 || (obviousCount + partialCount) >= Math.ceil(samples.length / 2)) {
    tadOsClearlyBetterThanDirectPrompt = '部分是，但还不稳定';
  }
  if (obviousCount >= Math.ceil(samples.length / 2)) {
    tadOsClearlyBetterThanDirectPrompt = '是';
  }
  if (directLikeCount >= Math.ceil(samples.length / 2)) {
    tadOsClearlyBetterThanDirectPrompt = '否，当前仍有大量样本接近直连 Prompt';
  }
  return {
    timeoutDecreased,
    firstDraftStableNonEmpty,
    tadOsClearlyBetterThanDirectPrompt
  };
}

function buildDocConclusion(primaryProblem) {
  const mapping = {
    timeout: '当前仍需继续修 TR，主要先解决中长样本 timeout 与 provider 耗时。',
    multiThemeNotVisible: '当前更需要重做 Pack -> TR 的成稿约束，把多主题计划真正压进正文。',
    localityNotVisible: '当前更需要回头调整属地包资产结构，让属地差异更容易进入正文。',
    businessPromptWeak: '当前更需要重做 Pack -> TR 的业务 Prompt 执行约束。',
    draftCheckStrict: '当前需要检查 draft-check 规则是否过严，是否压住了已有可审正文。',
    repairIneffective: '当前更需要优化 repair 的有效性，而不是继续堆新主题。'
  };
  return mapping[primaryProblem] || '当前问题仍需继续按真实链路拆分处理。';
}

async function main() {
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const baseline279Map = readTask279Baseline();
  const healthProbe = await runCheckSchoolWeatherProvider({
    districtCode: '330110',
    cityCode: '330100',
    provinceCode: '330000',
    countryCode: 'CN'
  });

  const samples = [];
  for (const sample of buildSamples()) {
    console.error(`[task282] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, healthProbe, baseline279Map);
    samples.push(result);
    console.error(`[task282] done ${sample.sampleId} bucket=${result.finalBucket.bucket} value=${result.valueJudgment.label}`);
  }

  const bucketCounts = samples.reduce((acc, sample) => {
    acc[sample.finalBucket.bucket] = (acc[sample.finalBucket.bucket] || 0) + 1;
    return acc;
  }, {});
  const primaryProblem = determinePrimaryProblem(samples);
  const coreAnswers = buildCoreAnswers(samples);
  const summary = {
    taskId: 'task_282',
    generatedAt: new Date().toISOString(),
    environment: {
      llmConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL && process.env.SCHOOL_SAFETY_LLM_API_KEY && process.env.SCHOOL_SAFETY_LLM_MODEL),
      modelProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || 'openai-compatible',
      modelName: process.env.SCHOOL_SAFETY_LLM_MODEL || 'unknown',
      apiUrl: process.env.SCHOOL_SAFETY_LLM_API_URL ? 'configured' : 'missing',
      apiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || '')
    },
    baseline: {
      referenceTaskId: 'task_279',
      path: baseline279Path
    },
    healthProbe,
    samples,
    bucketCounts,
    primaryProblem,
    coreAnswers,
    projectConclusion: buildProjectConclusion(samples),
    nextStepSuggestion: buildDocConclusion(primaryProblem)
  };

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, 'SchoolSafety-TR分层降级后真实链路价值复验-v1-task_282-TraceWatch.md');

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, 'utf8');
  fs.writeFileSync(docPath, `# School Safety TR 分层降级后真实链路价值复验 v1\n\n${markdown}\n## 下一步建议\n- ${summary.nextStepSuggestion}\n`, 'utf8');

  process.stdout.write(`${JSON.stringify({
    taskId: summary.taskId,
    projectConclusion: summary.projectConclusion,
    primaryProblem: summary.primaryProblem,
    coreAnswers: summary.coreAnswers,
    bucketCounts: summary.bucketCounts,
    outputPaths: { jsonPath, mdPath, docPath }
  }, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
