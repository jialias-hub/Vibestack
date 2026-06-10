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
const reportBasename = "task-264-business-prompt-asset-real-validation";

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
      sampleId: "T264_A_3_200_dismissal",
      description: "3/200，预期 dismissal_1m",
      expectedPackKind: "dismissal_1m",
      expectedAssetFile: "dismissal_1m.business-prompt.json",
      expectedPromptPattern: /你是一位学校老师，请给.*家长群写一条适合直接发群的安全提醒/,
      input: buildStructuredInput({
        requestId: "task264_a_001",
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
      sampleId: "T264_B_5_500_weekly",
      description: "5/500，预期 weekly_5m",
      expectedPackKind: "weekly_5m",
      expectedAssetFile: "weekly_5m.business-prompt.json",
      expectedPromptPattern: /你是一位学校老师，请给.*家长群写一条每周5分钟安全提醒/,
      input: buildStructuredInput({
        requestId: "task264_b_001",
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
      sampleId: "T264_C_7_1000_holiday",
      description: "7/1000，预期 holiday_30m",
      expectedPackKind: "holiday_30m",
      expectedAssetFile: "holiday_30m.business-prompt.json",
      expectedPromptPattern: /你是一位学校老师，请给.*家长群写一条假前专题安全提醒/,
      input: buildStructuredInput({
        requestId: "task264_c_001",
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
      sampleId: "T264_D_fire_guard",
      description: "显式消防保护样本",
      expectedPackKind: "dismissal_1m",
      expectedAssetFile: "dismissal_1m.business-prompt.json",
      expectedPromptPattern: /你是一位学校老师，请给.*家长群写一条适合直接发群的安全提醒/,
      input: buildStructuredInput({
        requestId: "task264_d_001",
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
    needClarification: Boolean(result?.needClarification),
    clarificationQuestion: result?.clarificationQuestion || null
  };
}

function evaluatePromptAsset(sample, packAuthoringPrompt) {
  const asset = packAuthoringPrompt?.businessPromptAsset || null;
  const promptLines = Array.isArray(packAuthoringPrompt?.selectedTemplate?.promptLines)
    ? packAuthoringPrompt.selectedTemplate.promptLines
    : [];
  const promptText = promptLines.join("\n");
  const summaryOnly = Boolean(packAuthoringPrompt?.resolvedContextSlots?.businessPromptBackboneSummary)
    && !asset;

  return {
    assetExists: Boolean(asset),
    assetPath: asset?.assetPath || null,
    assetId: asset?.assetId || null,
    assetPackKind: asset?.packKind || null,
    promptLinesCount: promptLines.length,
    promptLines,
    promptContainsExpectedBackbone: sample.expectedPromptPattern.test(promptText),
    promptContainsAssetBanner: promptText.includes("业务原 Prompt 主干（资产："),
    promptContainsSummaryField: promptText.includes("业务主干："),
    promptContainsGuardrailLine: promptText.includes("以下系统增强只允许填槽、补强和编排，不能改写上面的业务原 Prompt 主干。"),
    promptOnlySummaryReplacement: summaryOnly,
    assetFileMatched: String(asset?.assetPath || "").endsWith(sample.expectedAssetFile)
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
  const weatherSource = prepareResponse?.timeFacts?.find((item) => item.factType === "weather_now" || item.factType === "warning_status")?.networkCheck?.sourceMode
    || healthProbe?.weatherNow?.sourceMode
    || "unavailable";
  const packAuthoringPrompt = prepareResponse?.llmHandoff?.pack_authoring_prompt || null;

  return {
    sampleId: sample.sampleId,
    description: sample.description,
    expectedPackKind: sample.expectedPackKind,
    expectedAssetFile: sample.expectedAssetFile,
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
    promptAssetCheck: evaluatePromptAsset(sample, packAuthoringPrompt),
    prepare: {
      status: prepareResponse?.status || null,
      llmHandoffId: prepareResponse?.llmHandoffId || null,
      packKind: prepareResponse?.llmHandoff?.expression_preferences?.packExpressionContract?.packKind || null
    },
    managedRequestCandidate: {
      candidateStatus: managedRequestCandidate?.candidateStatus || null,
      deliveryBucket: managedRequestCandidate?.deliveryBucket || null,
      deliveryBucketCode: managedRequestCandidate?.deliveryBucketCode || null,
      deliveryBucketExplanation: managedRequestCandidate?.deliveryBucketExplanation || null,
      managedBy: managedRequestCandidate?.managedBy || null,
      missingFields: managedRequestCandidate?.missingFields || []
    },
    actualGeneratedText: tr
      ? draftToText(repairDraft || firstDraft)
      : "未生成：未进入 ready prepare 或 TR first_draft 未触发。",
    draftCheck: summarizeDraftCheck(tr?.repair?.draftCheck || tr?.firstDraft?.draftCheck || null),
    quality: {
      status: tr ? (tr?.deliveryCandidate?.candidateStatus === "content_blocked" ? "fail" : "pass") : "not_run"
    },
    deliveryCandidate,
    deliveryBucket: finalBucket.bucket,
    deliveryBucketCode: finalBucket.bucketCode,
    deliveryBucketExplanation: finalBucket.explanation
  };
}

function buildProjectConclusion(samples) {
  const allAssetStable = samples.every((sample) =>
    sample.promptAssetCheck.assetExists
    && sample.promptAssetCheck.assetFileMatched
    && sample.promptAssetCheck.promptContainsExpectedBackbone
    && sample.promptAssetCheck.promptContainsGuardrailLine
    && !sample.promptAssetCheck.promptOnlySummaryReplacement
    && sample.packKind === sample.expectedPackKind
  );
  return allAssetStable
    ? "业务原 Prompt 主干已在真实链路中稳定进入 pack_authoring_prompt，可确认不再只靠摘要替代。"
    : "业务原 Prompt 主干在真实链路中的进入仍不稳定，当前还不能确认已摆脱摘要替代。";
}

function buildCoreAnswers(samplesById) {
  const a = samplesById.T264_A_3_200_dismissal;
  const b = samplesById.T264_B_5_500_weekly;
  const c = samplesById.T264_C_7_1000_holiday;
  const d = samplesById.T264_D_fire_guard;
  return {
    dismissal: a?.promptAssetCheck?.assetFileMatched && a?.packKind === "dismissal_1m"
      ? "是，dismissal_1m 已稳定命中对应业务原 Prompt 资产"
      : "否，dismissal_1m 未稳定命中对应业务原 Prompt 资产",
    weekly: b?.promptAssetCheck?.assetFileMatched && b?.packKind === "weekly_5m"
      ? "是，weekly_5m 已稳定命中对应业务原 Prompt 资产"
      : "否，weekly_5m 未稳定命中对应业务原 Prompt 资产",
    holiday: c?.promptAssetCheck?.assetFileMatched && c?.packKind === "holiday_30m"
      ? "是，holiday_30m 已稳定命中对应业务原 Prompt 资产"
      : "否，holiday_30m 未稳定命中对应业务原 Prompt 资产",
    notSummaryOnly: [a, b, c, d].every((sample) =>
      sample?.promptAssetCheck?.assetExists
      && sample?.promptAssetCheck?.promptContainsExpectedBackbone
      && !sample?.promptAssetCheck?.promptOnlySummaryReplacement
    )
      ? "是，真实 handoff 已不再只剩摘要字段"
      : "否，仍有样本未能证明摆脱摘要替代",
    fireGuard: d?.recommendedTheme === "fire_emergency_safety"
      ? "是，显式消防主题保护仍稳定"
      : "否，显式消防保护样本出现偏移"
  };
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# School Pack 业务原 Prompt 主干真实链路复验 v1");
  lines.push("");
  lines.push("## 结论先行");
  lines.push(`- 项目级结论：${summary.projectConclusion}`);
  lines.push(`- 样本分桶：${JSON.stringify(summary.bucketCounts)}`);
  lines.push(`- 天气来源：${JSON.stringify(summary.weatherSourceCounts)}`);
  lines.push(`- 真实 LLM 配置：${summary.environment.llmConfigured ? "是" : "否"}`);
  lines.push("");
  lines.push("## 核心问题回答");
  lines.push(`- dismissal_1m 是否稳定命中主干资产：${summary.coreAnswers.dismissal}`);
  lines.push(`- weekly_5m 是否稳定命中主干资产：${summary.coreAnswers.weekly}`);
  lines.push(`- holiday_30m 是否稳定命中主干资产：${summary.coreAnswers.holiday}`);
  lines.push(`- pack_authoring_prompt 是否不再只剩摘要替代：${summary.coreAnswers.notSummaryOnly}`);
  lines.push(`- 显式消防保护是否稳定：${summary.coreAnswers.fireGuard}`);
  lines.push("");
  lines.push("## 样本明细");

  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- 推荐主题：${sample.recommendedTheme || "null"}`);
    lines.push(`- packKind / expected：${sample.packKind || "null"} / ${sample.expectedPackKind}`);
    lines.push(`- decisionLayer：${sample.decisionLayer || "null"}`);
    lines.push(`- weatherSource：${sample.weatherSource || "unavailable"}`);
    lines.push(`- 是否进入 TR first_draft：${sample.enteredFirstDraft ? "是" : "否"}`);
    lines.push(`- businessPromptAsset：${sample.promptAssetCheck.assetExists ? "存在" : "缺失"}`);
    lines.push(`- assetPath：${sample.promptAssetCheck.assetPath || "null"}`);
    lines.push(`- asset 命中预期文件：${sample.promptAssetCheck.assetFileMatched ? "是" : "否"}`);
    lines.push(`- promptLines 含原 Prompt 主干：${sample.promptAssetCheck.promptContainsExpectedBackbone ? "是" : "否"}`);
    lines.push(`- promptLines 含护栏句：${sample.promptAssetCheck.promptContainsGuardrailLine ? "是" : "否"}`);
    lines.push(`- 仅剩摘要替代：${sample.promptAssetCheck.promptOnlySummaryReplacement ? "是" : "否"}`);
    lines.push(`- deliveryBucket / code / explanation：${sample.deliveryBucket} / ${sample.deliveryBucketCode} / ${sample.deliveryBucketExplanation}`);
    lines.push("");
    lines.push("#### 前端结构化输入");
    lines.push("```json");
    lines.push(JSON.stringify(sample.frontendStructuredInput, null, 2));
    lines.push("```");
    lines.push("");
    lines.push("#### pack_authoring_prompt 摘要");
    lines.push("```json");
    lines.push(JSON.stringify(sample.promptAssetCheck, null, 2));
    lines.push("```");
    lines.push("");
    lines.push("#### 实际生成全文");
    lines.push("```text");
    lines.push(sample.actualGeneratedText || "");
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
    acc[sample.deliveryBucket] = (acc[sample.deliveryBucket] || 0) + 1;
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
      apiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || "")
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
  const docPath = path.join(projectRoot, "docs/project-documents/archive/school-safety/SchoolSafety-业务原Prompt主干真实链路复验-v1-task_264-TraceWatch.md");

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
