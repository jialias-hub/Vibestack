"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runTrustedRuntimeMainChain } = require("../modules/tr/orchestrator");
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

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const docDir = path.join(projectRoot, "docs", "project-documents");
const reportBasename = "task-262-multi-theme-plan-real-validation";

const THEME_KEYWORDS = {
  traffic_safety: ["交通", "过马路", "路口", "接送", "车辆", "盲区", "出行"],
  fire_emergency_safety: ["消防", "火源", "烟味", "插座", "插线板", "电器", "燃气", "火情"],
  home_safety: ["居家", "在家", "阳台", "窗边", "刀具", "药品", "陌生人", "独处"],
  activity_sports_safety: ["课间", "打闹", "器材", "活动", "运动", "推挤"],
  anti_bullying: ["欺凌", "起哄", "排挤", "外号", "围观", "推搡"],
  food_safety: ["食品", "零食", "饮食", "卫生", "变质", "洗手", "生冷"],
  anti_drowning: ["溺水", "水边", "河道", "池塘", "积水", "落水"],
  extreme_weather_general_safety: ["天气", "高温", "暴雨", "大风", "雷电", "预警"],
  holiday_travel_safety: ["假期", "周末", "出游", "景区", "旅途", "返校前", "出行"]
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
  return [
    normalized.title,
    normalized.body,
    ...normalized.sections.map((section) => (typeof section === "string" ? section : section.content || ""))
  ].filter(Boolean).join("\n");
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
      : [],
    repairInstruction: draftCheck.repairInstruction || null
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
    blockerClass: candidate.blockerClass || null,
    deliveryReadiness: candidate.deliveryReadiness || null,
    firstDraftNonEmpty: candidate.firstDraftNonEmpty ?? null,
    structureEstablished: candidate.structureEstablished ?? null,
    requiredPointsHit: candidate.requiredPointsHit ?? null,
    teacherGroupStyle: candidate.teacherGroupStyle ?? null,
    lengthStatus: candidate.lengthStatus || null,
    totalCount: Number.isFinite(candidate.totalCount) ? candidate.totalCount : 0,
    watchItems: Array.isArray(candidate.watchItems) ? candidate.watchItems : []
  };
}

function deriveFinalBucket({ deliveryCandidate, managedRequestCandidate }) {
  const deliveryBucket = deliveryCandidate?.deliveryBucket || managedRequestCandidate?.deliveryBucket || "暂不可交付";
  const deliveryBucketCode = deliveryCandidate?.deliveryBucketCode || managedRequestCandidate?.deliveryBucketCode || "not_ready";
  const deliveryBucketExplanation = deliveryCandidate?.deliveryBucketExplanation
    || managedRequestCandidate?.deliveryBucketExplanation
    || "当前仍未进入可交付候选。";
  return {
    bucket: deliveryBucket,
    bucketCode: deliveryBucketCode,
    explanation: deliveryBucketExplanation
  };
}

function buildDependencies() {
  const packRegistry = getPackRegistry(projectRoot);
  const packBundle = packRegistry.getActivePack();
  const sessionStore = createSessionStore();
  const weatherFactProvider = packBundle.packProfile?.weatherFactProvider
    ? createSchoolWeatherFactProvider(packBundle.packProfile.weatherFactProvider, {
      env: process.env
    })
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
    timeFactNetworkVerifier: createTimeFactNetworkVerifier({
      weatherFactProvider
    })
  };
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
  contentLenth
}) {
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
      sampleId: "T262_A_3_200_primary_workday_hz",
      description: "3/200，小学低段，普通工作日，杭州",
      input: buildStructuredInput({
        requestId: "task262_a_001",
        datetime: "2026年04月14日",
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
      sampleId: "T262_B_5_500_primary_weekly_hz",
      description: "5/500，小学，周提醒，杭州",
      input: buildStructuredInput({
        requestId: "task262_b_001",
        datetime: "2026年04月18日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "本周家长群校园安全提醒",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500
      })
    },
    {
      sampleId: "T262_C_7_1000_primary_holiday_hz",
      description: "7/1000，假前长提醒，杭州",
      input: buildStructuredInput({
        requestId: "task262_c_001",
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
      sampleId: "T262_D_5_500_middle_weekly_hz",
      description: "同地区不同学段对照，初中七年级，周提醒，杭州",
      input: buildStructuredInput({
        requestId: "task262_d_001",
        datetime: "2026年04月18日",
        prv: "浙江省",
        city: "杭州市",
        grade: "初中七年级",
        scene: "本周家长群校园安全提醒",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500
      })
    },
    {
      sampleId: "T262_E_5_500_primary_weekly_suzhou",
      description: "同学段不同地区对照，小学二年级，周提醒，苏州",
      input: buildStructuredInput({
        requestId: "task262_e_001",
        datetime: "2026年04月18日",
        prv: "江苏省",
        city: "苏州市",
        grade: "小学二年级",
        scene: "本周家长群校园安全提醒",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500
      })
    },
    {
      sampleId: "T262_F_fire_guard_hz",
      description: "显式消防保护样本，杭州",
      input: buildStructuredInput({
        requestId: "task262_f_001",
        datetime: "2026年04月14日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "消防安全提醒",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200
      })
    }
  ];
}

function summarizeRecommendation(result) {
  return {
    decisionStatus: result?.decisionStatus || null,
    recommendedTheme: result?.recommendedTheme || null,
    packRecommendation: result?.packRecommendation || null,
    primaryRecommendation: result?.primaryRecommendation || null,
    secondaryWatchlist: result?.secondaryWatchlist || [],
    themeRecommendationPlan: result?.themeRecommendationPlan || null,
    needClarification: Boolean(result?.needClarification),
    clarificationQuestion: result?.clarificationQuestion || null
  };
}

function summarizePrepareResponse(prepareResponse) {
  if (!prepareResponse) {
    return null;
  }
  return {
    status: prepareResponse.status || null,
    llmHandoffId: prepareResponse.llmHandoffId || null,
    packKind: prepareResponse.llmHandoff?.expression_preferences?.packExpressionContract?.packKind || null,
    timeFacts: Array.isArray(prepareResponse.timeFacts)
      ? prepareResponse.timeFacts.map((timeFact) => ({
        factType: timeFact.factType || null,
        freshnessStatus: timeFact.freshnessStatus || null,
        sourceMode: timeFact.networkCheck?.sourceMode || "unavailable",
        sourceState: timeFact.networkCheck?.sourceState || "unavailable",
        reasonCode: timeFact.networkCheck?.reasonCode || null
      }))
      : []
  };
}

function detectVisibleThemes(planThemes, text) {
  const normalizedText = String(text || "");
  return (planThemes || []).filter((theme) => {
    const keywords = THEME_KEYWORDS[theme] || [];
    return keywords.some((keyword) => normalizedText.includes(keyword));
  });
}

function assessMultiThemeVisibility(themePlan, actualGeneratedText) {
  const planThemes = Array.isArray(themePlan?.themes) ? themePlan.themes : [];
  const visibleThemes = detectVisibleThemes(planThemes, actualGeneratedText);
  return {
    desiredThemeCount: themePlan?.desiredThemeCount || 0,
    plannedThemes: planThemes,
    visibleThemeCount: visibleThemes.length,
    visibleThemes,
    absorbedBySingleTheme: visibleThemes.length <= 1
  };
}

async function runSample(sample, dependencies, healthProbe) {
  const recommendationBundle = await recommendAndPrepare(sample.input, dependencies);
  const recommendation = summarizeRecommendation(recommendationBundle.recommendation_result);
  const managedRequestCandidate = recommendationBundle.managed_request_candidate || null;
  const prepareResponse = recommendationBundle.prepare_response || null;

  let tr = null;
  if (prepareResponse?.status === "ready" && prepareResponse?.llmHandoffId) {
    const handoffRecord = dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId);
    if (handoffRecord) {
      tr = await runTrustedRuntimeMainChain({
        handoffRecord,
        dependencies
      });
    }
  }

  const firstDraft = tr?.firstDraft?.draft || null;
  const repairDraft = tr?.repair?.draft || null;
  const deliveryCandidate = summarizeDeliveryCandidate(tr?.deliveryCandidate || null);
  const finalBucket = deriveFinalBucket({
    deliveryCandidate,
    managedRequestCandidate
  });
  const prepareSummary = summarizePrepareResponse(prepareResponse);
  const weatherSource = prepareSummary?.timeFacts?.find((item) => item.factType === "weather_now" || item.factType === "warning_status")?.sourceMode
    || healthProbe?.weatherNow?.sourceMode
    || "unavailable";
  const actualGeneratedText = tr
    ? draftToText(repairDraft || firstDraft)
    : "未生成：未进入 ready prepare 或 TR first_draft 未触发。";
  const multiThemeAssessment = assessMultiThemeVisibility(
    recommendation.themeRecommendationPlan,
    actualGeneratedText
  );

  return {
    sampleId: sample.sampleId,
    description: sample.description,
    frontendStructuredInput: sample.input.packInput.school,
    recommendation,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    packKind: managedRequestCandidate?.managedBy?.packKind
      || recommendation.packRecommendation?.packKind
      || null,
    decisionLayer: managedRequestCandidate?.managedBy?.decisionLayer
      || recommendation.primaryRecommendation?.decisionLayer
      || null,
    weatherSource,
    enteredFirstDraft: Boolean(tr?.firstDraft?.draft),
    prepare: prepareSummary,
    managedRequestCandidate: {
      candidateStatus: managedRequestCandidate?.candidateStatus || null,
      deliveryBucket: managedRequestCandidate?.deliveryBucket || null,
      deliveryBucketCode: managedRequestCandidate?.deliveryBucketCode || null,
      deliveryBucketExplanation: managedRequestCandidate?.deliveryBucketExplanation || null,
      managedBy: managedRequestCandidate?.managedBy || null,
      missingFields: managedRequestCandidate?.missingFields || [],
      packHint: managedRequestCandidate?.packHint || null
    },
    tr: tr
      ? {
        firstDraft: normalizeDraft(firstDraft),
        firstDraftText: draftToText(firstDraft),
        firstDraftCheck: summarizeDraftCheck(tr.firstDraft?.draftCheck || null),
        repairDraft: normalizeDraft(repairDraft),
        repairText: draftToText(repairDraft),
        repairDraftCheck: summarizeDraftCheck(tr.repair?.draftCheck || null),
        finalDraftText: draftToText(repairDraft || firstDraft),
        deliveryCandidate
      }
      : null,
    actualGeneratedText,
    draftCheck: summarizeDraftCheck(tr?.repair?.draftCheck || tr?.firstDraft?.draftCheck || null),
    quality: {
      status: tr ? (tr?.deliveryCandidate?.candidateStatus === "content_blocked" ? "fail" : "pass") : "not_run"
    },
    deliveryCandidate,
    deliveryBucket: finalBucket.bucket,
    deliveryBucketCode: finalBucket.bucketCode,
    deliveryBucketExplanation: finalBucket.explanation,
    finalBucket: finalBucket.bucket,
    multiThemeAssessment
  };
}

function buildProjectConclusion(samples) {
  const visibleMultiThemeCount = samples.filter((sample) => sample.multiThemeAssessment.visibleThemeCount > 1).length;
  const controlledOrDirectCount = samples.filter((sample) => ["受控交付", "可直接交付"].includes(sample.finalBucket)).length;
  if (visibleMultiThemeCount === 0 || controlledOrDirectCount === 0) {
    return "School Pack 多主题智能推荐计划已完成真实链路复验，但当前尚未形成明显的业务交付提升。";
  }
  return "School Pack 多主题智能推荐计划已完成真实链路复验，可判断是否已形成可感知的业务交付提升。";
}

function buildCoreAnswers(samplesById) {
  const a = samplesById.T262_A_3_200_primary_workday_hz;
  const b = samplesById.T262_B_5_500_primary_weekly_hz;
  const c = samplesById.T262_C_7_1000_primary_holiday_hz;
  const d = samplesById.T262_D_5_500_middle_weekly_hz;
  const e = samplesById.T262_E_5_500_primary_weekly_suzhou;
  const f = samplesById.T262_F_fire_guard_hz;
  return {
    dismissalMultiTheme: a?.multiThemeAssessment?.visibleThemeCount >= 3
      ? "是，dismissal_1m 正文已看出 3 个主题信号"
      : `否，dismissal_1m 正文仅看出 ${a?.multiThemeAssessment?.visibleThemeCount || 0} 个主题信号`,
    weeklyMultiTheme: b?.multiThemeAssessment?.visibleThemeCount >= 5
      ? "是，weekly_5m 正文已看出 5 个主题信号"
      : `否，weekly_5m 正文仅看出 ${b?.multiThemeAssessment?.visibleThemeCount || 0} 个主题信号`,
    holidayMultiTheme: c?.multiThemeAssessment?.visibleThemeCount >= 7
      ? "是，holiday_30m 正文已看出 7 个主题信号"
      : `否，holiday_30m 正文仅看出 ${c?.multiThemeAssessment?.visibleThemeCount || 0} 个主题信号`,
    singleThemeAbsorption: [a, b, c, d].some((sample) => sample?.multiThemeAssessment?.absorbedBySingleTheme)
      ? "是，当前仍存在被单一主题提醒吸走的情况"
      : "否，多主题已稳定进入最终正文",
    gradeDifference: b?.actualGeneratedText && d?.actualGeneratedText && b.actualGeneratedText !== d.actualGeneratedText
      ? "有一定差异，但是否足够显著需结合正文判断"
      : "当前学段差异不明显",
    localityDifference: e?.managedRequestCandidate?.candidateStatus === "partial_candidate"
      ? "异地区对照样本未进入 ready，当前无法证明正文层属地差异已稳定成立"
      : "已形成正文层属地差异",
    fireGuard: f?.recommendedTheme === "fire_emergency_safety"
      ? "是，显式消防主题保护仍稳定"
      : "否，显式消防保护样本出现偏移"
  };
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# School Pack 多主题智能推荐计划真实链路复验 v1");
  lines.push("");
  lines.push("## 结论先行");
  lines.push(`- 项目级结论：${summary.projectConclusion}`);
  lines.push(`- 样本分桶：${JSON.stringify(summary.bucketCounts)}`);
  lines.push(`- 天气来源：${JSON.stringify(summary.weatherSourceCounts)}`);
  lines.push(`- 真实 LLM 配置：${summary.environment.llmConfigured ? "是" : "否"}`);
  lines.push(`- Open-Meteo 健康探针：${summary.healthProbe.status || "unknown"}`);
  lines.push("");
  lines.push("## 核心问题回答");
  lines.push(`- dismissal_1m 是否真实出现 3 个主题信号：${summary.coreAnswers.dismissalMultiTheme}`);
  lines.push(`- weekly_5m 是否真实出现 5 个主题信号：${summary.coreAnswers.weeklyMultiTheme}`);
  lines.push(`- holiday_30m 是否真实出现 7 个主题信号：${summary.coreAnswers.holidayMultiTheme}`);
  lines.push(`- 最终成稿是否仍被单一主题吸走：${summary.coreAnswers.singleThemeAbsorption}`);
  lines.push(`- 学段差异：${summary.coreAnswers.gradeDifference}`);
  lines.push(`- 属地差异：${summary.coreAnswers.localityDifference}`);
  lines.push(`- 显式消防保护是否稳定：${summary.coreAnswers.fireGuard}`);
  lines.push("");
  lines.push("## 样本明细");

  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- 推荐主题：${sample.recommendedTheme || "null"}`);
    lines.push(`- packKind：${sample.packKind || "null"}`);
    lines.push(`- decisionLayer：${sample.decisionLayer || "null"}`);
    lines.push(`- weatherSource：${sample.weatherSource || "unavailable"}`);
    lines.push(`- 是否进入 TR first_draft：${sample.enteredFirstDraft ? "是" : "否"}`);
    lines.push(`- 计划主题数 / 正文可见主题数：${sample.multiThemeAssessment.desiredThemeCount} / ${sample.multiThemeAssessment.visibleThemeCount}`);
    lines.push(`- 计划主题：${sample.multiThemeAssessment.plannedThemes.join(", ") || "none"}`);
    lines.push(`- 正文可见主题：${sample.multiThemeAssessment.visibleThemes.join(", ") || "none"}`);
    lines.push(`- deliveryBucket / code / explanation：${sample.deliveryBucket} / ${sample.deliveryBucketCode} / ${sample.deliveryBucketExplanation}`);
    lines.push("");
    lines.push("#### 前端结构化输入");
    lines.push("```json");
    lines.push(JSON.stringify(sample.frontendStructuredInput, null, 2));
    lines.push("```");
    lines.push("");
    lines.push("#### 实际生成全文");
    lines.push("```text");
    lines.push(sample.actualGeneratedText || "");
    lines.push("```");
    lines.push("");
    lines.push("#### draft-check / quality / delivery candidate");
    lines.push("```json");
    lines.push(JSON.stringify({
      draftCheck: sample.draftCheck,
      quality: sample.quality,
      deliveryCandidate: sample.deliveryCandidate,
      enteredFirstDraft: sample.enteredFirstDraft,
      themeRecommendationPlan: sample.recommendation.themeRecommendationPlan,
      managedRequestCandidate: sample.managedRequestCandidate
    }, null, 2));
    lines.push("```");
    lines.push("");
  }

  return `${lines.join("\n")}\n`;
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
    samples.push(await runSample(sample, dependencies, healthProbe));
  }

  const bucketCounts = samples.reduce((acc, sample) => {
    acc[sample.finalBucket] = (acc[sample.finalBucket] || 0) + 1;
    return acc;
  }, {});
  const weatherSourceCounts = samples.reduce((acc, sample) => {
    acc[sample.weatherSource] = (acc[sample.weatherSource] || 0) + 1;
    return acc;
  }, {});

  const samplesById = Object.fromEntries(samples.map((sample) => [sample.sampleId, sample]));
  const summary = {
    generatedAt: new Date().toISOString(),
    environment: {
      llmConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL && process.env.SCHOOL_SAFETY_LLM_API_KEY && process.env.SCHOOL_SAFETY_LLM_MODEL),
      modelProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || "openai-compatible",
      modelName: process.env.SCHOOL_SAFETY_LLM_MODEL || "qwen3-max",
      apiUrl: process.env.SCHOOL_SAFETY_LLM_API_URL ? "configured" : "missing",
      apiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || ""),
      openMeteoPrimary: true
    },
    healthProbe,
    samples,
    bucketCounts,
    weatherSourceCounts,
    projectConclusion: buildProjectConclusion(samples),
    coreAnswers: buildCoreAnswers(samplesById)
  };

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(projectRoot, "docs/project-documents/archive/school-safety/SchoolSafety-多主题智能推荐计划真实链路复验-v1-task_262-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, markdown, "utf8");

  process.stdout.write(`${JSON.stringify({
    projectConclusion: summary.projectConclusion,
    bucketCounts,
    weatherSourceCounts,
    outputPaths: {
      jsonPath,
      mdPath,
      docPath
    }
  }, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
