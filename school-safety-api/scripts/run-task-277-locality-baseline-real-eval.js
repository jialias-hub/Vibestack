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
const reportBasename = "task-277-locality-baseline-real-validation";

const THEME_KEYWORDS = {
  traffic_safety: ["交通", "过马路", "路口", "接送", "车辆", "盲区", "出行", "校门口"],
  fire_emergency_safety: ["消防", "火源", "烟味", "插座", "插线板", "电器", "燃气", "火情"],
  home_safety: ["居家", "在家", "阳台", "窗边", "刀具", "药品", "窗户"],
  activity_sports_safety: ["课间", "活动", "运动", "打闹", "器材", "推挤", "跑跳"],
  anti_bullying: ["欺凌", "起哄", "排挤", "外号", "围观", "推搡", "不打人", "不骂人"],
  food_safety: ["食品", "零食", "饮食", "卫生", "变质", "洗手", "生冷"],
  anti_drowning: ["溺水", "水边", "河道", "池塘", "积水", "落水"],
  extreme_weather_general_safety: ["天气", "高温", "暴雨", "大风", "雷电", "预警"],
  holiday_travel_safety: ["假期", "周末", "出游", "景区", "旅途", "返校前", "出行"]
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
      sampleId: "T277_A_1m_3themes_hz_g2_generic",
      description: "1m / 3主题 / 杭州 / 小学二年级 / 家长群弱泛请求",
      expectedPackKind: "dismissal_1m",
      input: buildStructuredInput({
        requestId: "task277_a_001",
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
      sampleId: "T277_B_1m_4themes_hz_g2_expand",
      description: "1m / 4主题 / 杭州 / 小学二年级 / 家长群扩主题请求",
      expectedPackKind: "dismissal_1m",
      input: buildStructuredInput({
        requestId: "task277_b_001",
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
      sampleId: "T277_C_5m_5themes_hz_g2_weekly",
      description: "5m / 5主题 / 杭州 / 小学二年级 / 周提醒",
      expectedPackKind: "weekly_5m",
      input: buildStructuredInput({
        requestId: "task277_c_001",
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
      sampleId: "T277_D_30m_7themes_hz_g2_holiday",
      description: "30m / 7主题 / 杭州 / 小学二年级 / 假前提醒",
      expectedPackKind: "holiday_30m",
      input: buildStructuredInput({
        requestId: "task277_d_001",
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
      sampleId: "T277_E_fire_protection",
      description: "显式消防保护样本",
      expectedPackKind: "dismissal_1m",
      input: buildStructuredInput({
        requestId: "task277_e_001",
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
      sampleId: "T277_F_weather_holiday_explicit",
      description: "显式天气/假期样本",
      expectedPackKind: "holiday_30m",
      input: buildStructuredInput({
        requestId: "task277_f_001",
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

  const only = String(process.env.TASK277_SAMPLE_IDS || "").split(",").map((item) => item.trim()).filter(Boolean);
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
  const lines = normalizedText.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  if (lines.length >= 3 && lines[0] && lines[2] && lines[0] === lines[2] && /提醒/.test(lines[0])) {
    return true;
  }
  const reminderTitleCount = lines.filter((line) => /安全提醒|提醒/.test(line)).length;
  return reminderTitleCount >= 2 && /\n.*\n.*\n/.test(normalizedText);
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# 属地包降权后的真实链路复验");
  lines.push("");
  lines.push("## 结论");
  lines.push(`- 项目级结论：${summary.projectConclusion}`);
  lines.push(`- 最终分桶：${JSON.stringify(summary.bucketCounts)}`);
  lines.push(`- 真实 LLM：${summary.environment.llmConfigured ? "是" : "否"}（${summary.environment.modelProvider} / ${summary.environment.modelName}）`);
  lines.push("");
  lines.push("## 样本结果");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- recommendedTheme：${sample.recommendedTheme || "null"}`);
    lines.push(`- themeRecommendationPlan.themes：${JSON.stringify(sample.themeRecommendationPlanThemes)}`);
    lines.push(`- generationPlan：${JSON.stringify(sample.generationPlan)}`);
    lines.push(`- first_draft 是否非空：${sample.firstDraftNonEmpty ? "是" : "否"}`);
    lines.push(`- 正文里可见主题数：${sample.visibleThemeCount}`);
    lines.push(`- 正文里可见属地内容：${sample.localityVisible ? `是（${sample.localityHits.join("、")}` : "否"}${sample.localityVisible ? "）" : ""}`);
    lines.push(`- 是否仍出现上下两个提醒/双版本串接：${sample.doubleReminder ? "是" : "否"}`);
    lines.push(`- draft-check 问题类型：${sample.draftIssueTypes.length ? sample.draftIssueTypes.join("、") : "无"}`);
    lines.push(`- 最终分桶：${sample.deliveryBucket}`);
    lines.push("");
    lines.push("#### first_draft 实际正文");
    lines.push("```text");
    lines.push(sample.firstDraftText || "");
    lines.push("```");
    lines.push("");
    if (sample.finalText && sample.finalText !== sample.firstDraftText) {
      lines.push("#### finalText");
      lines.push("```text");
      lines.push(sample.finalText);
      lines.push("```");
      lines.push("");
    }
  }
  return `${lines.join("\n")}\n`;
}

async function runSample(sample, dependencies, healthProbe) {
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
  if (prepareResponse?.status === "ready" && prepareResponse?.llmHandoffId) {
    const handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
    if (handoffRecord) {
      tr = await runTrustedRuntimeMainChain({ handoffRecord, dependencies });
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

  return {
    sampleId: sample.sampleId,
    description: sample.description,
    frontendStructuredInput: sample.input.packInput.school,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    themeRecommendationPlanThemes,
    generationPlan: compiledRequestContext?.generationPlan || null,
    firstDraftNonEmpty: Boolean(firstDraftRouteMeta?.nonEmptyContent),
    firstDraftText,
    finalText,
    visibleThemes,
    visibleThemeCount: visibleThemes.length,
    localityGuidanceSummary: localitySummary,
    localityVisible: localityVisibility.visible,
    localityHits: localityVisibility.hits,
    doubleReminder: detectDoubleReminder(finalText || firstDraftText),
    draftIssueTypes: draftCheck?.issueTypes || [],
    deliveryBucket: finalBucket.bucket,
    deliveryBucketCode: finalBucket.bucketCode,
    deliveryBucketExplanation: finalBucket.explanation,
    weatherSource,
    decisionLayer: managedRequestCandidate?.managedBy?.decisionLayer || recommendation.primaryRecommendation?.decisionLayer || null,
    actualPackKind: managedRequestCandidate?.managedBy?.packKind || recommendation.packRecommendation?.packKind || null,
    routeMeta: {
      firstDraft: compactObject({
        httpStatus: firstDraftRouteMeta?.httpStatus ?? null,
        elapsedMs: firstDraftRouteMeta?.elapsedMs ?? null,
        nonEmptyContent: firstDraftRouteMeta?.nonEmptyContent ?? null,
        retryUsed: firstDraftRouteMeta?.retryUsed ?? false,
        recoveredByRetry: firstDraftRouteMeta?.recoveredByRetry ?? false,
        failureClass: firstDraftRouteMeta?.failureClass ?? null
      }),
      repair: compactObject({
        httpStatus: repairRouteMeta?.httpStatus ?? null,
        elapsedMs: repairRouteMeta?.elapsedMs ?? null,
        nonEmptyContent: repairRouteMeta?.nonEmptyContent ?? null,
        retryUsed: repairRouteMeta?.retryUsed ?? false,
        recoveredByRetry: repairRouteMeta?.recoveredByRetry ?? false,
        failureClass: repairRouteMeta?.failureClass ?? null
      })
    },
    checkpoints: {
      recommendedTheme: recommendation.recommendedTheme || null,
      primaryRecommendation: recommendation.primaryRecommendation || null,
      secondaryWatchlist: recommendation.secondaryWatchlist || [],
      themeRecommendationPlan: recommendation.themeRecommendationPlan || null,
      generationPlan: compiledRequestContext?.generationPlan || null,
      localityGuidanceSummary: localitySummary,
      localityGuidanceGuardrail: llmHandoff?.context_brief?.region?.localityGuidanceGuardrail || null
    }
  };
}

function buildProjectConclusion(samples) {
  const oneMinuteSamples = samples.filter((sample) => sample.actualPackKind === "dismissal_1m" && /T277_[AB]/.test(sample.sampleId));
  const oneMinuteAvoidedBullying = oneMinuteSamples.every((sample) => sample.recommendedTheme !== "anti_bullying");
  const oneMinuteMultiThemeVisible = oneMinuteSamples.some((sample) => sample.visibleThemeCount >= 2);
  const localityVisible = oneMinuteSamples.some((sample) => sample.localityVisible);
  const weeklyHolidayTimeout = samples
    .filter((sample) => ["weekly_5m", "holiday_30m"].includes(sample.actualPackKind))
    .every((sample) => sample.routeMeta.firstDraft.failureClass === "timeout" || sample.routeMeta.repair.failureClass === "timeout");

  if (oneMinuteAvoidedBullying && oneMinuteMultiThemeVisible && localityVisible && weeklyHolidayTimeout) {
    return "属地包降权后的方向已在真实输出中开始体现：1m 弱泛请求不再稳定主落 anti_bullying，多主题与属地提示开始进入正文，但 weekly_5m / holiday_30m 仍主要卡在 TR timeout。";
  }
  return "属地包降权后的方向已有部分体现，但真实链路仍同时存在推荐层偏转、TR 成稿串接和质检拦截，需要继续按失败层拆分处理。";
}

async function main() {
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const healthProbe = await runCheckSchoolWeatherProvider({
    districtCode: "330110",
    cityCode: "330100",
    provinceCode: "330000",
    countryCode: "CN"
  });

  const samples = [];
  for (const sample of buildSamples()) {
    console.error(`[task277] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, healthProbe);
    samples.push(result);
    console.error(`[task277] done ${sample.sampleId} bucket=${result.deliveryBucket} theme=${result.recommendedTheme || "null"}`);
  }

  const bucketCounts = samples.reduce((acc, sample) => {
    acc[sample.deliveryBucket] = (acc[sample.deliveryBucket] || 0) + 1;
    return acc;
  }, {});

  const summary = {
    generatedAt: new Date().toISOString(),
    environment: {
      llmConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL && process.env.SCHOOL_SAFETY_LLM_API_KEY && process.env.SCHOOL_SAFETY_LLM_MODEL),
      modelProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || "openai-compatible",
      modelName: process.env.SCHOOL_SAFETY_LLM_MODEL || "unknown",
      apiUrl: process.env.SCHOOL_SAFETY_LLM_API_URL ? "configured" : "missing",
      apiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || "")
    },
    healthProbe,
    samples,
    bucketCounts,
    projectConclusion: buildProjectConclusion(samples)
  };

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-属地包降权后真实链路复验-v1-task_277-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety 属地包降权后真实链路复验 v1\n\n${markdown}`, "utf8");

  process.stdout.write(`${JSON.stringify({
    projectConclusion: summary.projectConclusion,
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
