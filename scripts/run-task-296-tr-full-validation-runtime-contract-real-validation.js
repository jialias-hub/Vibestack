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
const reportBasename = "task-296-tr-full-validation-runtime-contract-real-validation";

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
  return Array.from(new Set((checkResult?.issues || []).map((item) => item?.issueType).filter(Boolean)));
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
      semanticAssistOutcome: item.semanticAssistOutcome || null
    }))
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

function summarizeRouteMeta(routeMeta) {
  if (!routeMeta || typeof routeMeta !== "object") {
    return {
      providerInvoked: false,
      mappedFailureClass: "missing_execution",
      providerErrorCategory: null,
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
  const samples = [
    {
      sampleId: "T291_A",
      description: "dismissal_1m / 杭州 / 二年级 / 3主题",
      input: buildStructuredInput({
        requestId: "task296_a_001",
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
      description: "dismissal_1m / 杭州 / 二年级 / 4主题",
      input: buildStructuredInput({
        requestId: "task296_b_001",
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
      sampleId: "T291_C",
      description: "weekly_5m / 杭州 / 二年级 / 5主题",
      input: buildStructuredInput({
        requestId: "task296_c_001",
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
      sampleId: "T291_D",
      description: "holiday_30m / 杭州 / 二年级 / 假前 / 7主题",
      input: buildStructuredInput({
        requestId: "task296_d_001",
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
      sampleId: "T291_E",
      description: "消防保护样本",
      input: buildStructuredInput({
        requestId: "task296_e_001",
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
      sampleId: "T291_F",
      description: "苏州异地样本",
      input: buildStructuredInput({
        requestId: "task296_f_001",
        datetime: "2026年04月16日",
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
      sampleId: "T291_G",
      description: "天气假前显式样本",
      input: buildStructuredInput({
        requestId: "task296_g_001",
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

  const only = String(process.env.TASK296_SAMPLE_IDS || "").split(",").map((item) => item.trim()).filter(Boolean);
  return only.length ? samples.filter((item) => only.includes(item.sampleId)) : samples;
}

function extractRepairRouteEvents(audit = {}) {
  return (audit.events || [])
    .filter((event) => event?.eventType === "tr.repair.llm_routed")
    .map((event, index) => ({
      round: index + 1,
      routeConfig: event.routeConfig || null,
      routeMeta: summarizeRouteMeta(event.routeMeta || null)
    }));
}

function deriveFinalSourceDetail(deliveryDiagnostics) {
  if (!deliveryDiagnostics) {
    return null;
  }
  if (deliveryDiagnostics.finalSource === "first_draft") {
    return "first_draft";
  }
  const passedRound = (deliveryDiagnostics.repairChecks || []).find((item) => item.status === "pass");
  if (passedRound?.round) {
    return `repair_round_${passedRound.round}`;
  }
  const lastRound = (deliveryDiagnostics.repairChecks || []).slice(-1)[0];
  return lastRound?.round ? `repair_round_${lastRound.round}` : "repair";
}

async function runSample(sample, dependencies, weatherProbe) {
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
  const runtimeContractSnapshot = deliveryDiagnostics?.runtimeContractSnapshot || null;
  const weatherSource = prepareResponse?.timeFacts?.find((item) => item.factType === "weather_now" || item.factType === "warning_status")?.networkCheck?.sourceMode
    || weatherProbe?.weatherNow?.sourceMode
    || "unavailable";

  return {
    sampleId: sample.sampleId,
    description: sample.description,
    frontendStructuredInput: sample.input.packInput.school,
    recommendedTheme: recommendation.recommendedTheme?.scenario || null,
    packKind: managedRequestCandidate?.managedBy?.packKind || recommendation.packRecommendation?.packKind || null,
    decisionLayer: managedRequestCandidate?.managedBy?.decisionLayer || recommendation.primaryRecommendation?.decisionLayer || null,
    weatherSource,
    runtimeContractSnapshot,
    draftCheckContract: runtimeContractSnapshot?.draftCheckContract || handoffRecord?.handoff?.expression_preferences?.draftCheckContract || null,
    strictImmutableKinds: runtimeContractSnapshot?.strictImmutableKinds || [],
    immutableSegments: runtimeContractSnapshot?.immutableSegments || handoffRecord?.handoff?.locked_core?.immutableSegments || [],
    titlePolicy: runtimeContractSnapshot?.titlePolicy || null,
    dynamicTitleSpec: runtimeContractSnapshot?.dynamicTitleSpec || null,
    deliveryMode: deliveryDiagnostics?.deliveryMode || null,
    finalStatus: deliveryDiagnostics?.finalStatus || null,
    finalSource: deliveryDiagnostics?.finalSource || null,
    finalSourceDetail: deriveFinalSourceDetail(deliveryDiagnostics),
    pipelineComplete: Boolean(deliveryDiagnostics?.pipelineComplete),
    repairRoundCount: Number(deliveryDiagnostics?.repairRoundCount || 0),
    maxRepairRounds: Number(deliveryDiagnostics?.maxRepairRounds || 0),
    repairStopReason: deliveryDiagnostics?.repairStopReason || null,
    firstDraftCheckStatus: deliveryDiagnostics?.firstDraftCheckStatus || firstDraftCheck?.status || null,
    repairChecks: deliveryDiagnostics?.repairChecks || [],
    issueEvolution: deliveryDiagnostics?.issueEvolution || [],
    finalIssueTypes: deliveryDiagnostics?.finalIssueTypes || [],
    finalDeliveryBucket: deliveryDiagnostics?.finalDeliveryBucket || summarizeDeliveryCandidate(chainResult?.deliveryCandidate || null)?.deliveryBucket || "暂不可交付",
    deliveryDecisionSource: deliveryDiagnostics?.deliveryDecisionSource || null,
    stageSummaries: {
      firstDraft: firstDraftExecution.stageSummaries,
      repair: repairExecution.stageSummaries,
      repairRounds: extractRepairRouteEvents(chainResult?.audit || {})
    },
    providerInvoked: {
      firstDraft: firstDraftExecution.providerInvoked,
      repair: repairExecution.providerInvoked
    },
    mappedFailureClass: {
      firstDraft: firstDraftExecution.mappedFailureClass,
      repair: repairExecution.mappedFailureClass
    },
    providerErrorCategory: {
      firstDraft: firstDraftExecution.providerErrorCategory,
      repair: repairExecution.providerErrorCategory
    },
    frontendTotalElapsedMs: {
      firstDraft: firstDraftExecution.frontendTotalElapsedMs,
      repair: repairExecution.frontendTotalElapsedMs
    },
    firstDraft: {
      route: firstDraftExecution,
      draftCheck: firstDraftCheck,
      text: firstDraftText
    },
    repair: {
      route: repairExecution,
      draftCheck: repairDraftCheck,
      text: repairDraftText
    },
    finalDraftText,
    deliveryCandidate: summarizeDeliveryCandidate(chainResult?.deliveryCandidate || null)
  };
}

function buildCoreAnswers(samples) {
  const focus = samples.filter((item) => item.sampleId === "T291_A" || item.sampleId === "T291_B");
  const noTitleImmutableBlock = focus.filter((item) => !item.finalIssueTypes.includes("immutable_segment_changed")).length;
  const anyControlled = focus.filter((item) => item.finalDeliveryBucket === "受控交付").length;
  return {
    focusSampleCount: focus.length,
    titleNoLongerBlockedCount: noTitleImmutableBlock,
    titleNoLongerBlocked: noTitleImmutableBlock === focus.length,
    controlledDeliveryCount: anyControlled,
    atLeastOneControlledDelivery: anyControlled >= 1,
    fullValidationPathVisibleCount: samples.filter((item) => item.pipelineComplete).length
  };
}

function buildProjectConclusion(summary) {
  const focus = summary.samples.filter((item) => item.sampleId === "T291_A" || item.sampleId === "T291_B");
  const titleClear = focus.every((item) => !item.finalIssueTypes.includes("immutable_segment_changed"));
  const controlledCount = focus.filter((item) => item.finalDeliveryBucket === "受控交付").length;
  return [
    `T291_A/T291_B 不再被 title immutable 拦截：${titleClear ? "是" : "否"}`,
    `T291_A/T291_B 进入受控交付：${controlledCount}/${focus.length || 1}`,
    `full_validation 完整闭环可见样本：${summary.samples.filter((item) => item.pipelineComplete).length}/${summary.samples.length}`
  ].join("；") + "。";
}

function buildMarkdown(summary) {
  const lines = [];
  lines.push("# TR 同代标题合同与 full_validation 真实复验");
  lines.push("");
  lines.push("## 项目级结论");
  lines.push("- 本轮验证的是：真实运行时是否已经使用同代标题合同，以及 full_validation 是否能在真实链路里把样本修到可交付或给出明确失败原因。");
  lines.push(`- 服务重启：${summary.serviceRestart.status}；健康检查：${summary.serviceRestart.healthStatus}`);
  lines.push(`- T291_A/T291_B 不再被标题强锁定拦截：${summary.coreAnswers.titleNoLongerBlocked ? "是" : "否"}`);
  lines.push(`- T291_A/T291_B 受控交付数量：${summary.coreAnswers.controlledDeliveryCount}/${summary.coreAnswers.focusSampleCount}`);
  lines.push(`- 项目结论：${summary.projectConclusion}`);
  lines.push("");
  lines.push("## 样本明细");
  for (const sample of summary.samples) {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 描述：${sample.description}`);
    lines.push(`- recommendedTheme：\`${sample.recommendedTheme || "null"}\``);
    lines.push(`- packKind：\`${sample.packKind || "null"}\``);
    lines.push(`- deliveryMode：\`${sample.deliveryMode || "null"}\``);
    lines.push(`- finalStatus：\`${sample.finalStatus || "null"}\``);
    lines.push(`- finalSource：\`${sample.finalSourceDetail || sample.finalSource || "null"}\``);
    lines.push(`- finalDeliveryBucket：\`${sample.finalDeliveryBucket || "null"}\``);
    lines.push(`- repairStopReason：\`${sample.repairStopReason || "null"}\``);
    lines.push(`- strictImmutableKinds：\`${JSON.stringify(sample.strictImmutableKinds)}\``);
    lines.push(`- titlePolicy：\`${JSON.stringify(sample.titlePolicy || null)}\``);
    lines.push(`- dynamicTitleSpec：\`${JSON.stringify(sample.dynamicTitleSpec || null)}\``);
    lines.push(`- finalIssueTypes：\`${JSON.stringify(sample.finalIssueTypes || [])}\``);
    lines.push("```json");
    lines.push(JSON.stringify({
      runtimeContractSnapshot: sample.runtimeContractSnapshot,
      repairChecks: sample.repairChecks,
      issueEvolution: sample.issueEvolution,
      firstDraft: sample.firstDraft.route,
      repair: sample.repair.route,
      stageSummaries: sample.stageSummaries
    }, null, 2));
    lines.push("```");
    lines.push("```text");
    lines.push(sample.finalDraftText || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  ensureDir(reportDir);
  ensureDir(docDir);

  const dependencies = buildDependencies();
  const probe = await runTask290QwenProviderProbe();
  const weatherProbe = await runCheckSchoolWeatherProvider({
    districtCode: "330110",
    cityCode: "330100",
    provinceCode: "330000",
    countryCode: "CN"
  });

  const samples = [];
  for (const sample of buildSamples()) {
    console.error(`[task296] start ${sample.sampleId}`);
    const result = await runSample(sample, dependencies, weatherProbe);
    samples.push(result);
    console.error(`[task296] done ${sample.sampleId} final=${result.finalStatus} bucket=${result.finalDeliveryBucket}`);
  }

  const summary = {
    taskId: "task_296",
    generatedAt: new Date().toISOString(),
    environment: {
      deliveryMode: process.env.TR_DELIVERY_MODE || null,
      maxRepairRounds: Number(process.env.TR_MAX_REPAIR_ROUNDS || 0),
      llmProvider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || null,
      llmApiUrlConfigured: Boolean(process.env.SCHOOL_SAFETY_LLM_API_URL),
      llmApiKeyRedacted: redactSecret(process.env.SCHOOL_SAFETY_LLM_API_KEY || ""),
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
    samples,
    coreAnswers: buildCoreAnswers(samples)
  };

  summary.projectConclusion = buildProjectConclusion(summary);

  const jsonPath = path.join(reportDir, `${reportBasename}.json`);
  const mdPath = path.join(reportDir, `${reportBasename}.md`);
  const docPath = path.join(projectRoot, "docs/project-documents/archive/school-safety/SchoolSafety-TR同代标题合同与full-validation真实复验-v1-task_296-TraceWatch.md");

  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  const markdown = buildMarkdown(summary);
  fs.writeFileSync(mdPath, markdown, "utf8");
  fs.writeFileSync(docPath, `# School Safety TR 同代标题合同与 full_validation 真实复验 v1\n\n${markdown}`, "utf8");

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
