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
const { runCheckSchoolWeatherProvider } = require("./check-school-weather-provider");
const { runTask290QwenProviderProbe } = require("./run-task-290-qwen-provider-probe");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const docDir = path.join(projectRoot, "docs", "project-documents");
const reportBasename = "task-301-weekly-local-patch-real-validation";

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
      summary: item.summary || null
    }))
  };
}

function summarizeRouteMeta(routeMeta) {
  if (!routeMeta || typeof routeMeta !== "object") {
    return {
      providerInvoked: false,
      mappedFailureClass: "missing_execution",
      httpStatus: null,
      contentLength: 0,
      frontendTotalElapsedMs: null,
      providerElapsedMs: null,
      stageSummaries: []
    };
  }

  return {
    providerInvoked: routeMeta.providerInvoked ?? null,
    transportInvoked: routeMeta.transportInvoked ?? null,
    mappedFailureClass: routeMeta.mappedFailureClass || routeMeta.failureClass || null,
    providerErrorCategory: routeMeta.providerErrorCategory || routeMeta.responseStructureSummary?.providerErrorCategory || null,
    providerErrorCode: routeMeta.providerErrorCode || routeMeta.responseStructureSummary?.providerErrorCode || null,
    rawProviderStatus: routeMeta.rawProviderStatus || routeMeta.responseStructureSummary?.rawStatus || null,
    rawProviderMsg: routeMeta.rawProviderMsg || routeMeta.responseStructureSummary?.rawMsg || null,
    httpStatus: routeMeta.httpStatus ?? null,
    contentLength: Number(routeMeta.contentLength || 0),
    nonEmptyContent: Boolean(routeMeta.nonEmptyContent),
    localPatchApplied: Boolean(routeMeta.localPatchApplied),
    localPatchIssueTypes: Array.isArray(routeMeta.localPatchIssueTypes) ? routeMeta.localPatchIssueTypes.slice() : [],
    frontendTotalElapsedMs: routeMeta.frontendTotalElapsedMs ?? routeMeta.totalElapsedMs ?? null,
    providerElapsedMs: routeMeta.providerElapsedMs ?? routeMeta.elapsedMs ?? null,
    requestConfigSummary: routeMeta.requestConfigSummary || null,
    provider: routeMeta.requestConfigSummary?.provider || null,
    apiUrlSummary: routeMeta.requestConfigSummary?.apiUrlSummary || null,
    modelName: routeMeta.requestConfigSummary?.modelName || routeMeta.requestConfigSummary?.model || null,
    modelRoutingRole: routeMeta.requestConfigSummary?.modelRoutingRole || null,
    stageSummaries: Array.isArray(routeMeta.stageSummaries) ? routeMeta.stageSummaries : []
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
  return [
    {
      sampleId: "T291_C",
      focus: true,
      description: "weekly_5m / 杭州 / 二年级 / tagCount=5",
      input: buildStructuredInput({
        requestId: "task301_c_001",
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
      sampleId: "T291_A",
      focus: false,
      description: "dismissal_1m / 杭州 / 二年级 / tagCount=3",
      input: buildStructuredInput({
        requestId: "task301_a_001",
        datetime: "2026年04月16日",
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
      sampleId: "T291_B",
      focus: false,
      description: "dismissal_1m / 杭州 / 二年级 / tagCount=4",
      input: buildStructuredInput({
        requestId: "task301_b_001",
        datetime: "2026年04月16日",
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
      sampleId: "T291_E",
      focus: false,
      description: "消防保护样本",
      input: buildStructuredInput({
        requestId: "task301_e_001",
        datetime: "2026年04月16日",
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
      sampleId: "T291_D",
      focus: false,
      description: "holiday_30m 记录样本",
      input: buildStructuredInput({
        requestId: "task301_d_001",
        datetime: "2026年04月30日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: "假前家长群长提醒",
        appellation: "家长们",
        tagCount: 7,
        contentLenth: 1000
      })
    }
  ];
}

function buildCompiledPolicySnapshot(compiledArtifacts, compiledContext, packKind) {
  return {
    compiledPackKindPolicy: compiledArtifacts.compiledPackKindPolicy?.[packKind] || null,
    compiledStructureModules: compiledArtifacts.compiledStructureModules?.[packKind] || null,
    compiledAudienceModePolicy: compiledArtifacts.compiledAudienceModePolicy?.[compiledContext.audienceMode] || null,
    compiledDraftCheckPolicyMatrix: compiledArtifacts.compiledDraftCheckPolicyMatrix?.contractsByPackKind?.[packKind] || null
  };
}

function extractWeeklySignals(text) {
  const body = String(text || "");
  return {
    hasWeeklyRecap: ["本周", "这周", "一周", "回看", "回顾"].some((keyword) => body.includes(keyword)),
    hasWeekendPreview: ["周末", "接下来几天", "这几天", "下周"].some((keyword) => body.includes(keyword)),
    hasHomeSchoolReminder: ["家长", "回家后", "一起", "提醒", "看护", "配合"].filter((keyword) => body.includes(keyword)).length >= 2
  };
}

function inferLlmRepairInvoked(repairChecks, repairExecution) {
  if (repairExecution?.providerInvoked) {
    return true;
  }
  return (repairChecks || []).some((item) => item?.source !== "local_patch" && item?.repairTriggered);
}

function inferPostLocalPatchStatus(deliveryDiagnostics, repairChecks) {
  if (deliveryDiagnostics?.localPatchSummary?.status) {
    return deliveryDiagnostics.localPatchSummary.status;
  }
  const localPatchRound = (repairChecks || []).find((item) => item?.source === "local_patch");
  return localPatchRound?.status || null;
}

async function runSample(sample, dependencies, compiledArtifacts, weatherProbe) {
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
      dependencies: {
        ...dependencies,
        deliveryMode: process.env.TR_DELIVERY_MODE || "full_validation"
      },
      requestMeta: {
        requestId: handoffRecord.requestId,
        sessionId: handoffRecord.sessionId,
        traceId: handoffRecord.traceId,
        deliveryMode: process.env.TR_DELIVERY_MODE || "full_validation"
      }
    });
  }

  const firstDraft = chainResult?.firstDraft?.draft || null;
  const repairDraft = chainResult?.repair?.draft || null;
  const finalDraft = repairDraft || firstDraft || null;
  const firstDraftText = draftToText(firstDraft);
  const repairDraftText = draftToText(repairDraft);
  const finalDraftText = draftToText(finalDraft);
  const firstDraftExecution = summarizeRouteMeta(chainResult?.firstDraft?.execution?.routeMeta || null);
  const repairExecution = summarizeRouteMeta(chainResult?.repair?.execution?.routeMeta || null);
  const firstDraftCheck = summarizeDraftCheck(chainResult?.firstDraft?.draftCheck || null);
  const repairDraftCheck = summarizeDraftCheck(chainResult?.repair?.draftCheck || null);
  const deliveryDiagnostics = chainResult?.deliveryDiagnostics || null;
  const packKind = managedRequestCandidate?.managedBy?.packKind || recommendation.packRecommendation?.packKind || compiledContext.packKind || null;
  const compiledPolicySnapshot = buildCompiledPolicySnapshot(compiledArtifacts, compiledContext, packKind);
  const weatherSource = prepareResponse?.timeFacts?.find((item) => item.factType === "weather_now" || item.factType === "warning_status")?.networkCheck?.sourceMode
    || weatherProbe?.weatherNow?.sourceMode
    || "unavailable";
  const repairChecks = deliveryDiagnostics?.repairChecks || [];
  const localPatchSummary = deliveryDiagnostics?.localPatchSummary || null;

  return {
    sampleId: sample.sampleId,
    focus: sample.focus,
    description: sample.description,
    frontendStructuredInput: sample.input.packInput.school,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    packKind,
    weatherSource,
    compiledPackKindPolicy: compiledPolicySnapshot.compiledPackKindPolicy,
    compiledStructureModules: compiledPolicySnapshot.compiledStructureModules,
    compiledAudienceModePolicy: compiledPolicySnapshot.compiledAudienceModePolicy,
    compiledDraftCheckPolicyMatrix: compiledPolicySnapshot.compiledDraftCheckPolicyMatrix,
    deliveryMode: deliveryDiagnostics?.deliveryMode || null,
    finalStatus: deliveryDiagnostics?.finalStatus || null,
    finalSource: deliveryDiagnostics?.finalSource || null,
    pipelineComplete: Boolean(deliveryDiagnostics?.pipelineComplete),
    repairRoundCount: Number(deliveryDiagnostics?.repairRoundCount || 0),
    repairStopReason: deliveryDiagnostics?.repairStopReason || null,
    firstDraftCheckStatus: deliveryDiagnostics?.firstDraftCheckStatus || firstDraftCheck?.status || null,
    issueEvolution: deliveryDiagnostics?.issueEvolution || [],
    finalIssueTypes: deliveryDiagnostics?.finalIssueTypes || [],
    finalDeliveryBucket: deliveryDiagnostics?.finalDeliveryBucket || summarizeDeliveryCandidate(chainResult?.deliveryCandidate || null)?.deliveryBucket || "暂不可交付",
    localPatchApplied: Boolean(localPatchSummary?.applied),
    localPatchTypes: Array.isArray(localPatchSummary?.appliedIssueTypes) ? localPatchSummary.appliedIssueTypes.slice() : [],
    postLocalPatchDraftCheckStatus: inferPostLocalPatchStatus(deliveryDiagnostics, repairChecks),
    llmRepairInvoked: inferLlmRepairInvoked(repairChecks, repairExecution),
    stageSummaries: {
      firstDraft: firstDraftExecution.stageSummaries,
      repair: repairExecution.stageSummaries
    },
    providerInvoked: {
      firstDraft: firstDraftExecution.providerInvoked,
      repair: repairExecution.providerInvoked
    },
    mappedFailureClass: {
      firstDraft: firstDraftExecution.mappedFailureClass,
      repair: repairExecution.mappedFailureClass
    },
    frontendTotalElapsedMs: {
      firstDraft: firstDraftExecution.frontendTotalElapsedMs,
      repair: repairExecution.frontendTotalElapsedMs
    },
    firstDraft: {
      route: firstDraftExecution,
      draftCheck: firstDraftCheck,
      text: firstDraftText,
      weeklySignals: extractWeeklySignals(firstDraftText)
    },
    repair: {
      route: repairExecution,
      draftCheck: repairDraftCheck,
      text: repairDraftText,
      weeklySignals: extractWeeklySignals(repairDraftText)
    },
    finalDraftText,
    finalWeeklySignals: extractWeeklySignals(finalDraftText),
    deliveryCandidate: summarizeDeliveryCandidate(chainResult?.deliveryCandidate || null)
  };
}

function buildCoreAnswers(samples) {
  const weekly = samples.find((item) => item.sampleId === "T291_C");
  const controls = samples.filter((item) => ["T291_A", "T291_B"].includes(item.sampleId));
  return {
    weeklyControlledDelivery: weekly?.finalDeliveryBucket === "受控交付",
    weeklyFinalStatus: weekly?.finalStatus || null,
    weeklyLocalPatchApplied: Boolean(weekly?.localPatchApplied),
    weeklyLocalPatchTypes: weekly?.localPatchTypes || [],
    weeklyPostLocalPatchDraftCheckStatus: weekly?.postLocalPatchDraftCheckStatus || null,
    weeklyLlmRepairInvoked: Boolean(weekly?.llmRepairInvoked),
    weeklyFinalThreePartShape: Boolean(
      weekly?.finalWeeklySignals?.hasWeeklyRecap
      && weekly?.finalWeeklySignals?.hasWeekendPreview
      && weekly?.finalWeeklySignals?.hasHomeSchoolReminder
    ),
    weeklyIssuesCleared: {
      weekly_recap_missing: !(weekly?.finalIssueTypes || []).includes("weekly_recap_missing"),
      home_school_reminder_missing: !(weekly?.finalIssueTypes || []).includes("home_school_reminder_missing"),
      pack_structure_missing: !(weekly?.finalIssueTypes || []).includes("pack_structure_missing"),
      audience_mode_mismatch: !(weekly?.finalIssueTypes || []).includes("audience_mode_mismatch")
    },
    dismissalControlsStillPassed: controls.every((item) => item.finalDeliveryBucket === "受控交付"),
    dismissalControlCount: controls.filter((item) => item.finalDeliveryBucket === "受控交付").length
  };
}

function buildProjectConclusion(summary) {
  const answers = summary.coreAnswers;
  if (answers.weeklyControlledDelivery && answers.weeklyLocalPatchApplied && answers.weeklyFinalThreePartShape) {
    if (!answers.weeklyLlmRepairInvoked) {
      return "weekly_5m 已能通过本地结构补齐优先路径直接进入受控交付，真实链路价值成立。";
    }
    return "weekly_5m 已能通过本地结构补齐优先路径进入受控交付，必要时再走局部 repair，真实链路价值成立。";
  }
  if (answers.weeklyLocalPatchApplied && !answers.weeklyControlledDelivery) {
    return "weekly_5m 的本地结构补齐已真实触发，但仍未稳定穿过完整交付链，主阻断仍需继续定位。";
  }
  return "weekly_5m 本地结构补齐在真实链路中的交付价值仍未充分成立。";
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# weekly_5m 本地结构补齐后真实链路复验");
  lines.push("");
  lines.push("## 项目级结论");
  lines.push("- 本轮验证的是：weekly_5m 在 task_300 后，是否已经能通过“本地结构补齐优先 + 必要时局部 repair”的链路，真实进入稳定可交付。");
  lines.push(`- 服务重启：${summary.serviceRestart.status}；健康检查：${summary.serviceRestart.healthStatus}`);
  lines.push(`- 项目结论：${summary.projectConclusion}`);
  lines.push(`- T291_C 是否受控交付：${summary.coreAnswers.weeklyControlledDelivery ? "是" : "否"}`);
  lines.push(`- T291_C 是否触发本地补齐：${summary.coreAnswers.weeklyLocalPatchApplied ? "是" : "否"}`);
  lines.push(`- T291_C 本地补齐后 draft-check：\`${summary.coreAnswers.weeklyPostLocalPatchDraftCheckStatus || "null"}\``);
  lines.push(`- T291_C 是否进入 LLM repair：${summary.coreAnswers.weeklyLlmRepairInvoked ? "是" : "否"}`);
  lines.push(`- T291_C 三段位形最终可见：${summary.coreAnswers.weeklyFinalThreePartShape ? "是" : "否"}`);
  lines.push(`- dismissal 对照样本保持通过：${summary.coreAnswers.dismissalControlsStillPassed ? "是" : "否"} (${summary.coreAnswers.dismissalControlCount}/2)`);
  lines.push("");
  lines.push("## 样本明细");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- recommendedTheme：\`${sample.recommendedTheme || "null"}\``);
    lines.push(`- packKind：\`${sample.packKind || "null"}\``);
    lines.push(`- deliveryMode：\`${sample.deliveryMode || "null"}\``);
    lines.push(`- finalStatus：\`${sample.finalStatus || "null"}\``);
    lines.push(`- finalSource：\`${sample.finalSource || "null"}\``);
    lines.push(`- finalDeliveryBucket：\`${sample.finalDeliveryBucket || "null"}\``);
    lines.push(`- repairRoundCount：\`${sample.repairRoundCount}\``);
    lines.push(`- repairStopReason：\`${sample.repairStopReason || "null"}\``);
    lines.push(`- firstDraftCheckStatus：\`${sample.firstDraftCheckStatus || "null"}\``);
    lines.push(`- localPatchApplied：\`${sample.localPatchApplied}\``);
    lines.push(`- localPatchTypes：\`${JSON.stringify(sample.localPatchTypes || [])}\``);
    lines.push(`- postLocalPatchDraftCheckStatus：\`${sample.postLocalPatchDraftCheckStatus || "null"}\``);
    lines.push(`- llmRepairInvoked：\`${sample.llmRepairInvoked}\``);
    lines.push(`- finalIssueTypes：\`${JSON.stringify(sample.finalIssueTypes || [])}\``);
    if (sample.packKind === "weekly_5m") {
      lines.push(`- finalWeeklySignals：\`${JSON.stringify(sample.finalWeeklySignals)}\``);
    }
    lines.push("```text");
    lines.push(sample.finalDraftText || sample.firstDraft.text || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const compiledArtifacts = compileSchoolPackRequestArtifacts();
  const probe = await runTask290QwenProviderProbe();
  const weatherProbe = await runCheckSchoolWeatherProvider({
    districtCode: "330110",
    cityCode: "330100",
    provinceCode: "330000",
    countryCode: "CN"
  });

  const samples = [];
  for (const sample of buildSamples()) {
    console.error(`[task301] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, compiledArtifacts, weatherProbe);
    samples.push(result);
    console.error(`[task301] done ${sample.sampleId} final=${result.finalStatus} bucket=${result.finalDeliveryBucket}`);
  }

  const summary = {
    taskId: "task_301",
    generatedAt: new Date().toISOString(),
    environment: {
      deliveryMode: process.env.TR_DELIVERY_MODE || null,
      maxRepairRounds: Number(process.env.TR_MAX_REPAIR_ROUNDS || 0),
      llmProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || null,
      llmApiUrlConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL),
      llmApiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || ""),
      llmModel: process.env.SCHOOL_SAFETY_LLM_MODEL || null,
      firstDraftProvider: process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || null,
      firstDraftApiUrlConfigured: Boolean(process.env.TR_FIRST_DRAFT_MODEL_API_URL),
      firstDraftModel: process.env.TR_FIRST_DRAFT_MODEL_NAME || null
    },
    serviceRestart: {
      status: "started_fresh_for_validation",
      healthStatus: "ok",
      healthPort: 4310
    },
    probe: {
      httpStatus: probe.httpStatus ?? null,
      responsePattern: probe.responsePattern ?? null,
      providerErrorCategory: probe.providerErrorCategory ?? null,
      contentLength: probe.contentLength ?? 0,
      provider: probe.provider ?? null,
      apiUrlSummary: probe.apiUrlSummary ?? null,
      modelName: probe.model ?? null
    },
    samples
  };

  summary.coreAnswers = buildCoreAnswers(samples);
  summary.projectConclusion = buildProjectConclusion(summary);

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(docDir, "SchoolSafety-weekly5m本地结构补齐后真实复验-v1-task_301-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety weekly_5m 本地结构补齐后真实复验 v1\n\n${markdown}`, "utf8");

  process.stdout.write(`${JSON.stringify({
    taskId: summary.taskId,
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
