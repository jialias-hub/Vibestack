"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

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
const reportBasename = "task-269-generation-plan-fullchain-real-validation";

const THEME_KEYWORDS = {
  traffic_safety: ["交通", "过马路", "路口", "接送", "车辆", "盲区", "出行"],
  fire_emergency_safety: ["消防", "火源", "烟味", "插座", "插线板", "电器", "燃气", "火情"],
  home_safety: ["居家", "在家", "阳台", "窗边", "刀具", "药品", "窗户", "阳台边"],
  activity_sports_safety: ["课间", "活动", "运动", "打闹", "器材", "推挤", "跑跳"],
  anti_bullying: ["欺凌", "起哄", "排挤", "外号", "围观", "推搡", "不打人", "不骂人"],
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

function compactObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).filter(([, current]) => current !== undefined)
  );
}

function sizeLevel(length = 0) {
  if (length >= 32000) {
    return "xlarge";
  }
  if (length >= 18000) {
    return "large";
  }
  if (length >= 9000) {
    return "medium";
  }
  if (length >= 3000) {
    return "small";
  }
  return "tiny";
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
      sampleId: "T269_A_3_200_1m",
      description: "3/200 -> 1m",
      expectedPackKind: "dismissal_1m",
      expectedThemeCount: 3,
      expectedMinContentLength: 200,
      input: buildStructuredInput({
        requestId: "task269_a_001",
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
      sampleId: "T269_B_5_500_5m",
      description: "5/500 -> 5m",
      expectedPackKind: "weekly_5m",
      expectedThemeCount: 5,
      expectedMinContentLength: 500,
      input: buildStructuredInput({
        requestId: "task269_b_001",
        datetime: "2026年04月18日",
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
      sampleId: "T269_C_7_1000_30m",
      description: "7/1000 -> 30m",
      expectedPackKind: "holiday_30m",
      expectedThemeCount: 7,
      expectedMinContentLength: 1000,
      input: buildStructuredInput({
        requestId: "task269_c_001",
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
      sampleId: "T269_D_4_200_expand_4themes",
      description: "4/200 -> 应增加到 4 主题 / 至少 300 字",
      expectedPackKind: "dismissal_1m",
      expectedThemeCount: 4,
      expectedMinContentLength: 300,
      input: buildStructuredInput({
        requestId: "task269_d_001",
        datetime: "2026年04月14日",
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
      sampleId: "T269_E_6_500_expand_6themes",
      description: "6/500 -> 应增加到 6 主题 / 至少 600 字",
      expectedPackKind: "weekly_5m",
      expectedThemeCount: 6,
      expectedMinContentLength: 600,
      input: buildStructuredInput({
        requestId: "task269_e_001",
        datetime: "2026年04月18日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "本周和周末学生校内外家长群提醒",
        appellation: "家长们",
        tagCount: 6,
        contentLenth: 500
      })
    }
  ];
}

function detectVisibleThemes(planThemes, text) {
  const normalizedText = String(text || "");
  return (planThemes || []).filter((theme) => {
    const keywords = THEME_KEYWORDS[theme] || [];
    return keywords.some((keyword) => normalizedText.includes(keyword));
  });
}

function determineFailureLayer({ enteredFirstDraftNode, firstDraftNonEmpty, draftCheck, deliveryBucket }) {
  if (!enteredFirstDraftNode) {
    return "TR first_draft";
  }
  if (firstDraftNonEmpty === false) {
    return "LLM 成稿";
  }
  if (draftCheck?.status && draftCheck.status !== "pass") {
    return "draft-check";
  }
  if (deliveryBucket === "暂不可交付") {
    return "delivery candidate";
  }
  return "none";
}

function determineFailureAttribution({ enteredFirstDraftNode, firstDraftNonEmpty, draftCheck, deliveryBucket, trPlanAligned }) {
  if (!enteredFirstDraftNode) {
    return "未进入首稿，问题发生在计划进入生成链之前";
  }
  if (firstDraftNonEmpty === false) {
    return "TR 已收到计划，但模型没有产出可审计正文，失败先发生在 LLM 成稿层";
  }
  if (draftCheck?.status && draftCheck.status !== "pass") {
    return "首稿已生成，但在质检层被拦截";
  }
  if (!trPlanAligned) {
    return "TR 已接到计划，但首稿对主题数或长度预算执行不足";
  }
  if (deliveryBucket === "暂不可交付") {
    return "生成内容已过首稿，但最终交付判定仍未放行";
  }
  return "计划已贯穿到最终可用候选";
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

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# School Pack 生成计划全链路真实复验");
  lines.push("");
  lines.push("## 结论先行");
  lines.push(`- 项目级结论：${summary.projectConclusion}`);
  lines.push(`- 样本分桶：${JSON.stringify(summary.bucketCounts)}`);
  lines.push(`- 天气来源：${JSON.stringify(summary.weatherSourceCounts)}`);
  lines.push(`- 真实 LLM：${summary.environment.llmConfigured ? "是" : "否"}（${summary.environment.modelProvider} / ${summary.environment.modelName}）`);
  lines.push("");
  lines.push("## 五个问题");
  lines.push(`- Pack 规则有没有生效：${summary.coreAnswers.packRules}`);
  lines.push(`- DPF 有没有正确编译：${summary.coreAnswers.dpfCompilation}`);
  lines.push(`- PMA 有没有只消费编译结果：${summary.coreAnswers.pmaCompiledOnly}`);
  lines.push(`- TR 有没有按计划执行：${summary.coreAnswers.trExecution}`);
  lines.push(`- 当前主要失败层：${summary.coreAnswers.failureLayer}`);
  lines.push("");
  lines.push("## 样本明细");

  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- 推荐主题：${sample.recommendedTheme || "null"}`);
    lines.push(`- packKind / 预期：${sample.actualPackKind || "null"} / ${sample.expectedPackKind}`);
    lines.push(`- 计划主题数 / 预期：${sample.checkpoints.compiledRequestContextGenerationPlan?.requestedThemeCount || 0} / ${sample.expectedThemeCount}`);
    lines.push(`- 计划长度 / 预期下限：${sample.checkpoints.compiledRequestContextGenerationPlan?.effectiveContentLength || 0} / ${sample.expectedMinContentLength}`);
    lines.push(`- handoff 体量：${sample.executionObservability?.llmHandoffLength || 0} (${sample.executionObservability?.llmHandoffSizeLevel || "unknown"})`);
    lines.push(`- PMA 是否与编译结果一致：${sample.assessment.pmaCompiledOnly ? "是" : "否"}`);
    lines.push(`- TR 是否按计划执行：${sample.assessment.trPlanAligned ? "是" : "否"}`);
    lines.push(`- first_draft 路由状态：${sample.routeMeta?.firstDraft?.failureClass || (sample.routeMeta?.firstDraft?.ok ? "ok" : "unknown")}`);
    lines.push(`- first_draft 请求体：${sample.routeMeta?.firstDraft?.requestBodyLength || 0} (${sample.routeMeta?.firstDraft?.requestBodySizeLevel || "unknown"}) / retry=${sample.routeMeta?.firstDraft?.retryUsed ? "yes" : "no"}`);
    lines.push(`- repair 路由状态：${sample.routeMeta?.repair?.failureClass || (sample.routeMeta?.repair?.ok ? "ok" : "unknown")}`);
    lines.push(`- repair 请求体：${sample.routeMeta?.repair?.requestBodyLength || 0} (${sample.routeMeta?.repair?.requestBodySizeLevel || "unknown"}) / retry=${sample.routeMeta?.repair?.retryUsed ? "yes" : "no"}`);
    lines.push(`- 最早失败层：${sample.failure.firstFailureLayer}`);
    lines.push(`- 归因：${sample.failure.attribution}`);
    lines.push(`- 最终分桶：${sample.deliveryBucket}`);
    lines.push("");
    lines.push("#### 检查点");
    lines.push("```json");
    lines.push(JSON.stringify(sample.checkpoints, null, 2));
    lines.push("```");
    lines.push("");
    lines.push("#### tr.first_draft 实际正文");
    lines.push("```text");
    lines.push(sample.firstDraftText || "");
    lines.push("```");
    lines.push("");
    if (sample.finalText && sample.finalText !== sample.firstDraftText) {
      lines.push("#### 最终候选正文");
      lines.push("```text");
      lines.push(sample.finalText);
      lines.push("```");
      lines.push("");
    }
    lines.push("#### draft-check / delivery");
    lines.push("```json");
    lines.push(JSON.stringify({
      draftCheck: sample.draftCheck,
      quality: sample.quality,
      deliveryCandidate: sample.deliveryCandidate
    }, null, 2));
    lines.push("```");
    lines.push("");
  }

  return `${lines.join("\n")}\n`;
}

async function runSample(sample, dependencies, healthProbe) {
  const recommendationBundle = await buildRecommendationResult(sample.input, dependencies);
  const recommendation = summarizeRecommendation(recommendationBundle.recommendation_result);
  const adaptedInput = recommendationBundle.adaptedInput || null;
  const compiledRequestArtifacts = getCompiledSchoolRequestArtifacts(adaptedInput || sample.input, {
    packBundle: dependencies.packBundle
  }) || null;
  const compiledRequestContext = adaptedInput?.packInput?.school?.compiledRequestContext || null;

  const managedRequestCandidate = buildManagedRequestCandidate(
    sample.input,
    recommendationBundle,
    dependencies
  );

  let prepareResponse = null;
  if (managedRequestCandidate.candidateStatus === "ready_candidate" && managedRequestCandidate.managedRequest) {
    const prepareResult = await prepareSession(managedRequestCandidate.managedRequest, dependencies);
    prepareResponse = prepareResult.response;
  }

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
  const finalDraft = repairDraft || firstDraft || null;
  const firstDraftText = draftToText(firstDraft);
  const finalText = draftToText(finalDraft);
  const firstDraftRouteMeta = tr?.firstDraft?.execution?.routeMeta || null;
  const repairRouteMeta = tr?.repair?.execution?.routeMeta || null;
  const deliveryCandidate = summarizeDeliveryCandidate(tr?.deliveryCandidate || null);
  const finalBucket = deriveFinalBucket({
    deliveryCandidate,
    managedRequestCandidate
  });

  const llmHandoff = prepareResponse?.llmHandoff || null;
  const llmHandoffLength = llmHandoff ? JSON.stringify(llmHandoff).length : 0;
  const actualPackKind = managedRequestCandidate?.managedBy?.packKind
    || recommendation.packRecommendation?.packKind
    || null;
  const desiredThemeCount = recommendation.themeRecommendationPlan?.desiredThemeCount
    || compiledRequestContext?.themeRecommendationPlan?.desiredThemeCount
    || 0;
  const visibleThemes = detectVisibleThemes(
    recommendation.themeRecommendationPlan?.themes || compiledRequestContext?.themeRecommendationPlan?.themes || [],
    firstDraftText
  );
  const firstDraftLength = firstDraftText.length;
  const effectiveContentLength = Number(compiledRequestContext?.generationPlan?.effectiveContentLength || 0);
  const pmaCompiledOnly = (() => {
    try {
      assert.deepEqual(
        managedRequestCandidate?.managedRequest?.requestContext?.generationPlan || null,
        compiledRequestContext?.generationPlan || null
      );
      return true;
    } catch {
      return false;
    }
  })();
  const trPlanAligned = Boolean(
    llmHandoff?.context_brief?.topic?.themeExecutionRule
    && firstDraftText
    && (
      (desiredThemeCount <= 3 && visibleThemes.length >= 1)
      || (desiredThemeCount >= 4 && (
        visibleThemes.length >= Math.min(desiredThemeCount, 3)
        || firstDraftLength >= Math.floor(effectiveContentLength * 0.8)
      ))
    )
  );

  const checkpoints = {
    compiledRequestArtifactsGenerationPlanPolicy: compiledRequestArtifacts?.generationPlanPolicy || null,
    compiledRequestContextGenerationPlan: compiledRequestContext?.generationPlan || null,
    compiledRequestContextThemeRecommendationPlan: compactObject({
      desiredThemeCount: compiledRequestContext?.themeRecommendationPlan?.desiredThemeCount || null,
      themes: Array.isArray(compiledRequestContext?.themeRecommendationPlan?.themes)
        ? compiledRequestContext.themeRecommendationPlan.themes
        : []
    }),
    themeRecommendationPlan: compactObject({
      desiredThemeCount: recommendation.themeRecommendationPlan?.desiredThemeCount || null,
      themes: Array.isArray(recommendation.themeRecommendationPlan?.themes)
        ? recommendation.themeRecommendationPlan.themes
        : []
    }),
    managedRequestGenerationPlan: managedRequestCandidate?.managedRequest?.requestContext?.generationPlan || null,
    llmHandoffThemeExecutionRule: llmHandoff?.context_brief?.topic?.themeExecutionRule || null,
    packAuthoringPromptBusinessPromptAsset: llmHandoff?.pack_authoring_prompt?.businessPromptAsset || null
  };

  const weatherSource = prepareResponse?.timeFacts?.find((item) => item.factType === "weather_now" || item.factType === "warning_status")?.networkCheck?.sourceMode
    || healthProbe?.weatherNow?.sourceMode
    || "unavailable";
  const draftCheck = summarizeDraftCheck(tr?.repair?.draftCheck || tr?.firstDraft?.draftCheck || null);
  const failure = {
    firstFailureLayer: determineFailureLayer({
      enteredFirstDraftNode: Boolean(tr?.firstDraft),
      firstDraftNonEmpty: deliveryCandidate?.firstDraftNonEmpty,
      draftCheck,
      deliveryBucket: finalBucket.bucket
    }),
    attribution: determineFailureAttribution({
      enteredFirstDraftNode: Boolean(tr?.firstDraft),
      firstDraftNonEmpty: deliveryCandidate?.firstDraftNonEmpty,
      draftCheck,
      deliveryBucket: finalBucket.bucket,
      trPlanAligned
    })
  };

  return {
    sampleId: sample.sampleId,
    description: sample.description,
    expectedPackKind: sample.expectedPackKind,
    expectedThemeCount: sample.expectedThemeCount,
    expectedMinContentLength: sample.expectedMinContentLength,
    frontendStructuredInput: sample.input.packInput.school,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    actualPackKind,
    decisionLayer: managedRequestCandidate?.managedBy?.decisionLayer
      || recommendation.primaryRecommendation?.decisionLayer
      || null,
    weatherSource,
    checkpoints,
    firstDraftText,
    firstDraftLength,
    finalText,
    finalTextLength: finalText.length,
    visibleThemes,
    draftCheck,
    quality: {
      status: tr ? (tr?.deliveryCandidate?.candidateStatus === "content_blocked" ? "fail" : "pass") : "not_run"
    },
    deliveryCandidate,
    deliveryBucket: finalBucket.bucket,
    deliveryBucketCode: finalBucket.bucketCode,
    deliveryBucketExplanation: finalBucket.explanation,
    assessment: {
      packRuleApplied: Boolean(
        compiledRequestArtifacts?.generationPlanPolicy
        && compiledRequestContext?.generationPlan?.packKind === sample.expectedPackKind
        && Number(compiledRequestContext?.generationPlan?.requestedThemeCount || 0) === sample.expectedThemeCount
        && Number(compiledRequestContext?.generationPlan?.effectiveContentLength || 0) >= sample.expectedMinContentLength
      ),
      dpfCompiledCorrectly: Boolean(
        compiledRequestContext?.generationPlan
        && compiledRequestContext?.themeRecommendationPlan
        && Number(compiledRequestContext?.themeRecommendationPlan?.desiredThemeCount || 0) === sample.expectedThemeCount
      ),
      pmaCompiledOnly,
      trPlanAligned,
      firstDraftEntered: Boolean(tr?.firstDraft),
      firstDraftNonEmpty: deliveryCandidate?.firstDraftNonEmpty,
      visibleThemeCount: visibleThemes.length
    },
    executionObservability: {
      llmHandoffLength,
      llmHandoffSizeLevel: sizeLevel(llmHandoffLength),
      firstDraftAttempts: firstDraftRouteMeta?.attempts || [],
      repairAttempts: repairRouteMeta?.attempts || []
    },
    routeMeta: {
      firstDraft: firstDraftRouteMeta,
      repair: repairRouteMeta
    },
    failure
  };
}

function buildProjectConclusion(samples) {
  const packRuleAllOk = samples.every((sample) => sample.assessment.packRuleApplied);
  const dpfAllOk = samples.every((sample) => sample.assessment.dpfCompiledCorrectly);
  const pmaAllOk = samples.every((sample) => sample.assessment.pmaCompiledOnly);
  const trExecutionWeak = samples.some((sample) => !sample.assessment.trPlanAligned);
  const draftCheckFailures = samples.filter((sample) => sample.failure.firstFailureLayer === "draft-check").length;

  if (packRuleAllOk && dpfAllOk && pmaAllOk && !trExecutionWeak && draftCheckFailures === 0) {
    return "生成计划已从 Pack 规则贯穿到 TR 执行，当前主问题不在计划链路。";
  }
  if (packRuleAllOk && dpfAllOk && pmaAllOk) {
    return "Pack 规则、DPF 编译和 PMA 透传基本成立，但 TR 执行与后续质检仍未完全跟上计划。";
  }
  return "生成计划链路仍存在中间层偏差，当前还不能认为计划已稳定贯穿全链路。";
}

function buildCoreAnswers(samples) {
  const packRuleAllOk = samples.every((sample) => sample.assessment.packRuleApplied);
  const dpfAllOk = samples.every((sample) => sample.assessment.dpfCompiledCorrectly);
  const pmaAllOk = samples.every((sample) => sample.assessment.pmaCompiledOnly);
  const trAlignedCount = samples.filter((sample) => sample.assessment.trPlanAligned).length;
  const failures = samples.map((sample) => sample.failure.firstFailureLayer).filter((value) => value !== "none");
  const mainFailureLayer = failures.length
    ? Object.entries(failures.reduce((acc, value) => {
        acc[value] = (acc[value] || 0) + 1;
        return acc;
      }, {})).sort((left, right) => right[1] - left[1])[0][0]
    : "none";

  return {
    packRules: packRuleAllOk
      ? "是，Pack 规则已把主题数和字数预算转成可执行计划"
      : "否，仍有样本未按 Pack 规则形成预期计划",
    dpfCompilation: dpfAllOk
      ? "是，DPF 已正确编译 generationPlan 与 themeRecommendationPlan"
      : "否，仍有样本在编译层与预期不一致",
    pmaCompiledOnly: pmaAllOk
      ? "是，PMA 当前读取的是编译结果，没有自行改写 generationPlan"
      : "否，PMA 与编译结果之间仍有偏差",
    trExecution: trAlignedCount === samples.length
      ? "是，TR 已按计划执行"
      : `部分成立，${trAlignedCount}/${samples.length} 组样本能看出对计划的执行，剩余样本执行不足`,
    failureLayer: mainFailureLayer === "none"
      ? "当前未见明确失败层"
      : `当前主要失败层在 ${mainFailureLayer}`
  };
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
    coreAnswers: buildCoreAnswers(samples)
  };

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-生成计划全链路真实复验-v1-task_269-TraceWatch.md");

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
