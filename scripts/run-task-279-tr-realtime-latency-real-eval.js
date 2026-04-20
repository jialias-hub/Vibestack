"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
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
const reportBasename = "task-279-tr-realtime-latency-real-validation";
const baselinePath = path.join(reportDir, "task-277-locality-baseline-real-validation.json");

const THEME_KEYWORDS = {
  traffic_safety: ["交通", "过马路", "路口", "接送", "车辆", "盲区", "出行", "校门口", "斑马线"],
  fire_emergency_safety: ["消防", "火源", "烟味", "插座", "插线板", "电器", "燃气", "火情"],
  home_safety: ["居家", "在家", "阳台", "窗边", "刀具", "药品", "窗户", "门铃"],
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
      sampleId: "T279_A_1m_3themes_hz_g2_generic",
      baselineSampleId: "T277_A_1m_3themes_hz_g2_generic",
      description: "1m / 3主题 / 杭州 / 小学二年级 / 家长群弱泛请求",
      expectedPackKind: "dismissal_1m",
      input: buildStructuredInput({
        requestId: "task279_a_001",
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
      sampleId: "T279_B_1m_4themes_hz_g2_expand",
      baselineSampleId: "T277_B_1m_4themes_hz_g2_expand",
      description: "1m / 4主题 / 杭州 / 小学二年级 / 家长群扩主题请求",
      expectedPackKind: "dismissal_1m",
      input: buildStructuredInput({
        requestId: "task279_b_001",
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
      sampleId: "T279_C_5m_5themes_hz_g2_weekly",
      baselineSampleId: "T277_C_5m_5themes_hz_g2_weekly",
      description: "5m / 5主题 / 杭州 / 小学二年级 / 周提醒",
      expectedPackKind: "weekly_5m",
      input: buildStructuredInput({
        requestId: "task279_c_001",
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
      sampleId: "T279_D_30m_7themes_hz_g2_holiday",
      baselineSampleId: "T277_D_30m_7themes_hz_g2_holiday",
      description: "30m / 7主题 / 杭州 / 小学二年级 / 假前提醒",
      expectedPackKind: "holiday_30m",
      input: buildStructuredInput({
        requestId: "task279_d_001",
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
      sampleId: "T279_E_fire_protection",
      baselineSampleId: "T277_E_fire_protection",
      description: "显式消防保护样本",
      expectedPackKind: "dismissal_1m",
      input: buildStructuredInput({
        requestId: "task279_e_001",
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
      sampleId: "T279_F_weather_holiday_explicit",
      baselineSampleId: "T277_F_weather_holiday_explicit",
      description: "显式天气/假期样本",
      expectedPackKind: "holiday_30m",
      input: buildStructuredInput({
        requestId: "task279_f_001",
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

  const only = String(process.env.TASK279_SAMPLE_IDS || "").split(",").map((item) => item.trim()).filter(Boolean);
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
  const reminderTitleCount = lines.filter((line) => /安全提醒|提醒/.test(line)).length;
  if (reminderTitleCount >= 2) {
    return true;
  }
  return /[\n。；]\s*家长们[，,]/.test(normalizedText) && /(另一个版本|再给一版|备用版本)/.test(normalizedText);
}

function readBaselineSummary() {
  if (!fs.existsSync(baselinePath)) {
    return new Map();
  }
  const baseline = JSON.parse(fs.readFileSync(baselinePath, "utf8"));
  const map = new Map();
  for (const sample of baseline.samples || []) {
    const inferredFrontendElapsedMs = Number(sample?.routeMeta?.firstDraft?.elapsedMs || 0)
      + Number(sample?.routeMeta?.repair?.elapsedMs || 0);
    map.set(sample.sampleId, {
      sampleId: sample.sampleId,
      inferredFrontendElapsedMs: inferredFrontendElapsedMs > 0 ? inferredFrontendElapsedMs : null,
      recommendedTheme: sample.recommendedTheme || null,
      visibleThemeCount: Number(sample.visibleThemeCount || 0),
      doubleReminder: Boolean(sample.doubleReminder),
      localityVisible: Boolean(sample.localityVisible),
      routeMeta: sample.routeMeta || null
    });
  }
  return map;
}

function summarizeNodeRouteMeta(routeMeta) {
  if (!routeMeta) {
    return {
      httpStatus: null,
      nonEmptyContent: false,
      failureClass: "missing_execution",
      rawFailureClass: "missing_execution",
      mappedFailureClass: "missing_execution",
      errorName: null,
      errorMessage: null,
      elapsedMs: null,
      frontendElapsedMs: null,
      stagedExecutionUsed: false,
      stageCount: 0,
      stageSummaries: [],
      degradedToScaffold: false
    };
  }

  const mappedFailureClass = mapRouteFailureClass(routeMeta);
  return {
    httpStatus: routeMeta.httpStatus ?? null,
    nonEmptyContent: Boolean(routeMeta.nonEmptyContent),
    failureClass: mappedFailureClass,
    rawFailureClass: routeMeta.rawFailureClass || routeMeta.failureClass || null,
    mappedFailureClass,
    errorName: routeMeta.errorName || null,
    errorMessage: routeMeta.errorMessage || null,
    elapsedMs: routeMeta.elapsedMs ?? null,
    frontendElapsedMs: routeMeta.frontendTotalElapsedMs ?? routeMeta.totalElapsedMs ?? null,
    stagedExecutionUsed: Boolean(routeMeta.stagedExecutionUsed),
    stageCount: Number(routeMeta.stageCount || 0),
    stageSummaries: Array.isArray(routeMeta.stageSummaries) ? routeMeta.stageSummaries : [],
    degradedToScaffold: Boolean(routeMeta.degradedToScaffold),
    retryUsed: Boolean(routeMeta.retryUsed),
    recoveredByRetry: Boolean(routeMeta.recoveredByRetry),
    providerElapsedMs: routeMeta.providerElapsedMs ?? null,
    providerInvoked: routeMeta.providerInvoked ?? null,
    transportInvoked: routeMeta.transportInvoked ?? null,
    isConfigured: routeMeta.isConfigured ?? null,
    skipReason: routeMeta.skipReason || null,
    responseStructureSummary: routeMeta.responseStructureSummary || null
  };
}

function detectPrimaryFailure(sample) {
  const firstDraftFailure = sample.first_draft?.mappedFailureClass || sample.first_draft?.failureClass;
  const repairFailure = sample.repair?.mappedFailureClass || sample.repair?.failureClass;

  if (["config_missing", "llm_not_invoked", "execution_skipped"].includes(firstDraftFailure)
    || ["config_missing", "llm_not_invoked", "execution_skipped"].includes(repairFailure)) {
    return "执行链问题";
  }
  if (["provider_request_failed", "provider_request_error", "provider_server_error", "provider_quota_blocked"].includes(firstDraftFailure)
    || ["provider_request_failed", "provider_request_error", "provider_server_error", "provider_quota_blocked"].includes(repairFailure)) {
    return "provider调用问题";
  }

  if ((firstDraftFailure === "empty_content" || firstDraftFailure === "invalid_json" || firstDraftFailure === "response_parse_error")
    && (repairFailure === "empty_content" || repairFailure === "invalid_json" || repairFailure === "response_parse_error")
    && sample.first_draft?.providerInvoked === true
    && sample.repair?.providerInvoked === true
    && !sample.first_draft?.nonEmptyContent
    && !sample.repair?.nonEmptyContent) {
    return "执行空响应";
  }
  if (firstDraftFailure === "timeout" || repairFailure === "timeout") {
    return "实时性能";
  }
  if (sample.actualPackKind === "dismissal_1m" && sample.visibleThemeCount < Math.min(Number(sample.generationPlan?.requestedThemeCount || 1), 2)) {
    return "多主题展开";
  }
  if (sample.repair?.nonEmptyContent === false && sample.first_draft?.nonEmptyContent === true) {
    return "repair";
  }
  if (sample.draftCheck?.status === "fail") {
    return "内容质量";
  }
  if (sample.first_draft?.degradedToScaffold) {
    return "scaffold降级";
  }
  return "已进入受控输出";
}

async function runMinimalLlmProbe() {
  const client = new AssistantLlmClient();
  const result = await client.invokeJsonDetailed({
    messages: [
      {
        role: "user",
        content: "请只返回 JSON：{\"title\":\"探针\",\"body\":\"ok\",\"sections\":[]}"
      }
    ],
    config: {
      nodeId: "tr.first_draft",
      timeoutMs: 8000,
      maxTokens: 120
    }
  });

  const routeMeta = result?.routeMeta || null;
  const draftTextLength = routeMeta?.contentLength
    ?? String(draftToText(result?.modelOutput || null) || "").length
    ?? 0;

  return {
    providerInvoked: routeMeta?.providerInvoked ?? null,
    transportInvoked: routeMeta?.transportInvoked ?? null,
    isConfigured: routeMeta?.isConfigured ?? null,
    skipReason: routeMeta?.skipReason || null,
    httpStatus: routeMeta?.httpStatus ?? null,
    providerElapsedMs: routeMeta?.elapsedMs ?? null,
    contentLength: draftTextLength,
    model: process.env.SCHOOL_SAFETY_LLM_MODEL || "unknown",
    rawFailureClass: routeMeta?.rawFailureClass || routeMeta?.failureClass || null,
    mappedFailureClass: mapRouteFailureClass(routeMeta),
    errorName: routeMeta?.errorName || null,
    errorMessage: routeMeta?.errorMessage || null,
    responseStructureSummary: routeMeta?.responseStructureSummary || null
  };
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# TR 实时链路压缩后的真实前端时延与多主题显化复验");
  lines.push("");
  lines.push("## 结论");
  lines.push(`- 项目级结论：${summary.projectConclusion}`);
  lines.push(`- 当前主要问题：${summary.primaryProblem}`);
  lines.push(`- 最终分桶：${JSON.stringify(summary.bucketCounts)}`);
  lines.push(`- 真实 LLM：${summary.environment.llmConfigured ? "是" : "否"}（${summary.environment.modelProvider} / ${summary.environment.modelName}）`);
  lines.push(`- 同进程最小探针：providerInvoked=${summary.minimalProbe.providerInvoked}，httpStatus=${summary.minimalProbe.httpStatus}，mappedFailureClass=${summary.minimalProbe.mappedFailureClass}，contentLength=${summary.minimalProbe.contentLength}`);
  lines.push(`- 与 task_277 对比说明：task_277 未直接记录前端总耗时，本轮使用其 first_draft.elapsedMs + repair.elapsedMs 作为推定基线。`);
  lines.push("");
  lines.push("## 样本结果");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- recommendedTheme：${sample.recommendedTheme || "null"}`);
    lines.push(`- themeRecommendationPlan.themes：${JSON.stringify(sample.themeRecommendationPlan.themes)}`);
    lines.push(`- generationPlan：${JSON.stringify(sample.generationPlan)}`);
    lines.push(`- first_draft.providerInvoked：${sample.first_draft.providerInvoked}`);
    lines.push(`- first_draft.httpStatus：${sample.first_draft.httpStatus}`);
    lines.push(`- first_draft.rawFailureClass：${sample.first_draft.rawFailureClass}`);
    lines.push(`- first_draft.mappedFailureClass：${sample.first_draft.mappedFailureClass}`);
    lines.push(`- first_draft.error：${sample.first_draft.errorName || "null"} / ${sample.first_draft.errorMessage || "null"}`);
    lines.push(`- first_draft.responseStructureSummary：${JSON.stringify(sample.first_draft.responseStructureSummary)}`);
    lines.push(`- first_draft.nonEmptyContent：${sample.first_draft.nonEmptyContent ? "是" : "否"}`);
    lines.push(`- repair.providerInvoked：${sample.repair.providerInvoked}`);
    lines.push(`- repair.httpStatus：${sample.repair.httpStatus}`);
    lines.push(`- repair.rawFailureClass：${sample.repair.rawFailureClass}`);
    lines.push(`- repair.mappedFailureClass：${sample.repair.mappedFailureClass}`);
    lines.push(`- repair.error：${sample.repair.errorName || "null"} / ${sample.repair.errorMessage || "null"}`);
    lines.push(`- repair.responseStructureSummary：${JSON.stringify(sample.repair.responseStructureSummary)}`);
    lines.push(`- repair.nonEmptyContent：${sample.repair.nonEmptyContent ? "是" : "否"}`);
    lines.push(`- frontendElapsedMs：${sample.frontendElapsedMs}`);
    lines.push(`- stageCount：${JSON.stringify(sample.stageCount)}`);
    lines.push(`- stagedExecutionUsed：${JSON.stringify(sample.stagedExecutionUsed)}`);
    lines.push(`- degradedToScaffold：${JSON.stringify(sample.degradedToScaffold)}`);
    lines.push(`- 正文可见主题数：${sample.visibleThemeCount}`);
    lines.push(`- 正文可见主题：${sample.visibleThemes.join("、") || "无"}`);
    lines.push(`- 正文可见属地内容：${sample.localityVisible ? `是（${sample.localityHits.join("、")}）` : "否"}`);
    lines.push(`- 是否仍出现双版本串接：${sample.doubleReminder ? "是" : "否"}`);
    lines.push(`- draft-check：${sample.draftCheck?.status || "null"} / ${sample.draftCheck?.issueTypes?.join("、") || "无"}`);
    lines.push(`- 最终分桶：${sample.finalBucket.bucket}`);
    lines.push(`- 当前最早问题判断：${sample.primaryFailure}`);
    if (sample.comparisonToTask277) {
      lines.push(`- 相比 task_277 推定前端总耗时：${sample.comparisonToTask277.deltaMs > 0 ? "增加" : "下降"} ${Math.abs(sample.comparisonToTask277.deltaMs)} ms`);
    }
    lines.push(`- stageSummaries：${JSON.stringify(sample.stageSummaries)}`);
    lines.push("");
    lines.push("#### finalText");
    lines.push("```text");
    lines.push(sample.finalText || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

async function runSample(sample, dependencies, healthProbe, baselineMap) {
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
  let frontendElapsedMs = null;
  if (prepareResponse?.status === "ready" && prepareResponse?.llmHandoffId) {
    const handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
    if (handoffRecord) {
      const startedAt = Date.now();
      tr = await runTrustedRuntimeMainChain({ handoffRecord, dependencies });
      frontendElapsedMs = Date.now() - startedAt;
    }
  }

  const recommendation = recommendationBundle.recommendation_result || {};
  const firstDraft = tr?.firstDraft?.draft || null;
  const repairDraft = tr?.repair?.draft || null;
  const finalDraft = repairDraft || firstDraft || null;
  const firstDraftText = draftToText(firstDraft);
  const finalText = draftToText(finalDraft);
  const llmHandoff = prepareResponse?.llmHandoff || null;
  const themeRecommendationPlanThemes = extractThemeNames(
    recommendation.themeRecommendationPlan?.themes || compiledRequestContext?.themeRecommendationPlan?.themes || []
  );
  const visibleThemes = detectVisibleThemes(themeRecommendationPlanThemes, finalText || firstDraftText);
  const localitySummary = llmHandoff?.context_brief?.region?.localityGuidanceSummary || null;
  const localityVisibility = detectLocalityVisibility({ text: finalText || firstDraftText, localitySummary });
  const deliveryCandidate = summarizeDeliveryCandidate(tr?.deliveryCandidate || null);
  const finalBucket = deriveFinalBucket({ deliveryCandidate, managedRequestCandidate });
  const draftCheck = summarizeDraftCheck(tr?.repair?.draftCheck || tr?.firstDraft?.draftCheck || null);
  const firstDraftRouteMeta = tr?.firstDraft?.execution?.routeMeta || null;
  const repairRouteMeta = tr?.repair?.execution?.routeMeta || null;
  const weatherSource = prepareResponse?.timeFacts?.find((item) => item.factType === "weather_now" || item.factType === "warning_status")?.networkCheck?.sourceMode
    || healthProbe?.weatherNow?.sourceMode
    || "unavailable";

  const first_draft = summarizeNodeRouteMeta(firstDraftRouteMeta);
  const repair = summarizeNodeRouteMeta(repairRouteMeta);
  const baseline = baselineMap.get(sample.baselineSampleId) || null;
  const comparisonToTask277 = baseline?.inferredFrontendElapsedMs && Number(frontendElapsedMs)
    ? {
        baselineSampleId: sample.baselineSampleId,
        baselineInferredFrontendElapsedMs: baseline.inferredFrontendElapsedMs,
        currentFrontendElapsedMs: frontendElapsedMs,
        deltaMs: frontendElapsedMs - baseline.inferredFrontendElapsedMs,
        improved: frontendElapsedMs < baseline.inferredFrontendElapsedMs
      }
    : null;

  const result = {
    sampleId: sample.sampleId,
    baselineSampleId: sample.baselineSampleId,
    description: sample.description,
    frontendStructuredInput: sample.input.packInput.school,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    themeRecommendationPlan: {
      themes: themeRecommendationPlanThemes,
      desiredThemeCount: recommendation.themeRecommendationPlan?.desiredThemeCount
        || compiledRequestContext?.themeRecommendationPlan?.desiredThemeCount
        || null
    },
    generationPlan: compiledRequestContext?.generationPlan || null,
    first_draft,
    repair,
    frontendElapsedMs,
    stageSummaries: {
      first_draft: first_draft.stageSummaries,
      repair: repair.stageSummaries
    },
    stageCount: {
      first_draft: first_draft.stageCount,
      repair: repair.stageCount
    },
    stagedExecutionUsed: {
      first_draft: first_draft.stagedExecutionUsed,
      repair: repair.stagedExecutionUsed
    },
    degradedToScaffold: {
      first_draft: first_draft.degradedToScaffold,
      repair: repair.degradedToScaffold
    },
    firstDraftText,
    finalText,
    visibleThemes,
    visibleThemeCount: visibleThemes.length,
    localityGuidanceSummary: localitySummary,
    localityVisible: localityVisibility.visible,
    localityHits: localityVisibility.hits,
    doubleReminder: detectDoubleReminder(finalText || firstDraftText),
    draftCheck,
    finalBucket,
    weatherSource,
    decisionLayer: managedRequestCandidate?.managedBy?.decisionLayer || recommendation.primaryRecommendation?.decisionLayer || null,
    actualPackKind: managedRequestCandidate?.managedBy?.packKind || recommendation.packRecommendation?.packKind || null,
    checkpoints: {
      recommendedTheme: recommendation.recommendedTheme || null,
      primaryRecommendation: recommendation.primaryRecommendation || null,
      secondaryWatchlist: recommendation.secondaryWatchlist || [],
      themeRecommendationPlan: recommendation.themeRecommendationPlan || null,
      generationPlan: compiledRequestContext?.generationPlan || null,
      localityGuidanceSummary: localitySummary,
      localityGuidanceGuardrail: llmHandoff?.context_brief?.region?.localityGuidanceGuardrail || null,
      compiledRequestArtifacts: compiledRequestArtifacts ? {
        requestContext: compactObject({
          businessPromptTemplateSelection: compiledRequestArtifacts.requestContext?.businessPromptTemplateSelection || null,
          generationPlan: compiledRequestArtifacts.requestContext?.generationPlan || null
        })
      } : null
    },
    comparisonToTask277
  };

  result.primaryFailure = detectPrimaryFailure(result);
  return result;
}

function buildProjectConclusion(samples) {
  const oneMinuteSamples = samples.filter((sample) => sample.actualPackKind === "dismissal_1m" && /T279_[AB]/.test(sample.sampleId));
  const oneMinuteNoDoubleReminder = oneMinuteSamples.every((sample) => !sample.doubleReminder);
  const oneMinuteMultiThemeVisible = oneMinuteSamples.every((sample) => sample.visibleThemeCount >= 2);
  const oneMinuteLocalityVisible = oneMinuteSamples.every((sample) => sample.localityVisible);

  const longSamples = samples.filter((sample) => ["weekly_5m", "holiday_30m"].includes(sample.actualPackKind));
  const longElapsedImproved = longSamples.filter((sample) => sample.comparisonToTask277).every((sample) => sample.comparisonToTask277.improved);
  const longStillTimeoutDominant = longSamples.every((sample) => sample.primaryFailure === "实时性能");
  const longEmptyContentDominant = longSamples.every((sample) => sample.primaryFailure === "执行空响应");
  const longProviderCallDominant = longSamples.every((sample) => sample.primaryFailure === "provider调用问题");
  const longExecutionChainDominant = longSamples.every((sample) => sample.primaryFailure === "执行链问题");
  const longShiftedToQualityOrScaffold = longSamples.some((sample) => ["内容质量", "scaffold降级", "repair"].includes(sample.primaryFailure));

  const parts = [];
  parts.push(oneMinuteNoDoubleReminder
    ? "dismissal_1m 已不再出现双版本串接"
    : "dismissal_1m 仍有双版本串接残留");
  parts.push(oneMinuteMultiThemeVisible
    ? "tagCount=3/4 已开始真实显化多主题"
    : "tagCount=3/4 的多主题显化仍然不足");
  parts.push(oneMinuteLocalityVisible
    ? "属地内容继续保持可见"
    : "属地内容可见性仍不稳定");
  if (longElapsedImproved) {
    parts.push("weekly_5m / holiday_30m 的前端总耗时较 task_277 已明显下降");
  } else {
    parts.push("weekly_5m / holiday_30m 的前端总耗时尚未形成稳定下降");
  }
  if (longStillTimeoutDominant) {
    parts.push("当前主要阻断仍以 TR timeout 为主");
  } else if (longProviderCallDominant) {
    parts.push("当前主要阻断是 provider 调用失败，不应归因成真实模型空内容");
  } else if (longExecutionChainDominant) {
    parts.push("当前主要阻断是执行链未真正调用 provider，不应归因成真实模型空内容");
  } else if (longEmptyContentDominant) {
    parts.push("长文当前不再主要卡在 timeout，而是 first_draft / repair 很快返回 empty_content");
  } else if (longShiftedToQualityOrScaffold) {
    parts.push("长文失败已部分从统一 timeout 转向内容质量或 scaffold 降级");
  } else {
    parts.push("长文失败形态已开始分化");
  }
  return `${parts.join("，")}。`;
}

function determinePrimaryProblem(samples) {
  const counts = {
    "执行空响应": 0,
    "执行链问题": 0,
    "provider调用问题": 0,
    "实时性能": 0,
    "多主题展开": 0,
    "repair": 0,
    "内容质量": 0,
    "scaffold降级": 0,
    "已进入受控输出": 0
  };
  for (const sample of samples) {
    counts[sample.primaryFailure] = (counts[sample.primaryFailure] || 0) + 1;
  }
  return Object.entries(counts).sort((left, right) => right[1] - left[1])[0][0];
}

async function main() {
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const baselineMap = readBaselineSummary();
  const healthProbe = await runCheckSchoolWeatherProvider({
    districtCode: "330110",
    cityCode: "330100",
    provinceCode: "330000",
    countryCode: "CN"
  });
  const minimalProbe = await runMinimalLlmProbe();

  const samples = [];
  for (const sample of buildSamples()) {
    console.error(`[task279] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, healthProbe, baselineMap);
    samples.push(result);
    console.error(`[task279] done ${sample.sampleId} bucket=${result.finalBucket.bucket} theme=${result.recommendedTheme || "null"} frontendElapsedMs=${result.frontendElapsedMs ?? "null"}`);
  }

  const bucketCounts = samples.reduce((acc, sample) => {
    const bucket = sample.finalBucket.bucket;
    acc[bucket] = (acc[bucket] || 0) + 1;
    return acc;
  }, {});

  const summary = {
    taskId: "task_279",
    generatedAt: new Date().toISOString(),
    environment: {
      llmConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL && process.env.SCHOOL_SAFETY_LLM_API_KEY && process.env.SCHOOL_SAFETY_LLM_MODEL),
      modelProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || "openai-compatible",
      modelName: process.env.SCHOOL_SAFETY_LLM_MODEL || "unknown",
      apiUrl: process.env.SCHOOL_SAFETY_LLM_API_URL ? "configured" : "missing",
      apiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || "")
    },
    minimalProbe,
    healthProbe,
    baseline: {
      referenceTaskId: "task_277",
      path: baselinePath,
      note: "task_277 未直接记录前端总耗时，本轮对比使用其 first_draft.elapsedMs + repair.elapsedMs 作为推定基线。"
    },
    samples,
    bucketCounts,
    primaryProblem: determinePrimaryProblem(samples),
    projectConclusion: buildProjectConclusion(samples)
  };

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-TR实时链路压缩后真实前端时延与多主题显化复验-v1-task_279-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety TR 实时链路压缩后真实前端时延与多主题显化复验 v1\n\n${markdown}`, "utf8");

  process.stdout.write(`${JSON.stringify({
    taskId: summary.taskId,
    projectConclusion: summary.projectConclusion,
    primaryProblem: summary.primaryProblem,
    bucketCounts,
    outputPaths: { jsonPath, mdPath, docPath }
  }, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = {
  summarizeNodeRouteMeta,
  mapRouteFailureClass,
  runMinimalLlmProbe
};
