"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createApp } = require("../api/server");
const { buildRuntimeV2FormalPreparePayload } = require("../modules/runtime-v2/orchestrator");
const { renderModelFacingPrompt } = require("../modules/tr-v2/model-facing-prompt-renderer");
const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest
} = require("../packs/school-safety-v2");

const PROJECT_ROOT = path.join(__dirname, "..");
const OUT_JSON = path.join(PROJECT_ROOT, "test-results", "dismissal-1m-theme-real-sweep.json");
const OUT_REPORT = path.join(PROJECT_ROOT, "test-results", "dismissal-1m-theme-real-sweep.md");

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function invokeJson(server, method, targetPath, payload) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
      host: "127.0.0.1:4310"
    };

    const response = new EventEmitter();
    response.writeHead = (statusCode, headers) => {
      response.statusCode = statusCode;
      response.headers = headers;
    };
    response.end = (chunk) => {
      const text = chunk ? chunk.toString("utf8") : "";
      resolve({
        statusCode: response.statusCode,
        body: text ? JSON.parse(text) : null
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

function buildFactSnapshot(admittedFacts = []) {
  return {
    schemaVersion: "tad_os_fact_admission_snapshot_v2",
    admittedFacts,
    blockedFacts: [],
    factSources: ["provider:test.dismissal_1m_theme_real_sweep"],
    preferredFactSource: "provider:test.dismissal_1m_theme_real_sweep",
    decisionSource: "provider:test.dismissal_1m_theme_real_sweep"
  };
}

function buildWeatherFact({
  signals = ["rain", "slippery"],
  conditionText = "小雨"
} = {}) {
  return {
    factId: "school_safety.weather.current.dismissal_1m_theme_real_sweep",
    factType: "school_safety.weather.current_condition",
    admissionState: "ready",
    generationAllowed: true,
    attributes: {
      signals,
      severity: "moderate",
      conditionText
    },
    modelFacingSummary: `今天${conditionText}，路面有些湿滑。`
  };
}

function buildSamples() {
  return [
    {
      sampleId: "traffic_safety_rain_lower_primary",
      label: "交通安全-雨天-低年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_traffic_rain_lower_primary",
        scenarioId: "traffic_safety",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "lower_primary",
        contextFactAdmission: buildFactSnapshot([buildWeatherFact()])
      }
    },
    {
      sampleId: "anti_drowning_upper_primary",
      label: "防溺水-高年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_anti_drowning_upper_primary",
        scenarioId: "anti_drowning",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "upper_primary"
      }
    },
    {
      sampleId: "anti_bullying_upper_primary",
      label: "防欺凌-高年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_anti_bullying_upper_primary",
        scenarioId: "anti_bullying",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "upper_primary"
      }
    },
    {
      sampleId: "extreme_weather_upper_primary",
      label: "极端天气-高年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_extreme_weather_upper_primary",
        scenarioId: "extreme_weather_general_safety",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "upper_primary"
      }
    },
    {
      sampleId: "fire_emergency_upper_primary",
      label: "消防安全-高年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_fire_emergency_upper_primary",
        scenarioId: "fire_emergency_safety",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "upper_primary"
      }
    },
    {
      sampleId: "food_safety_upper_primary",
      label: "饮食安全-高年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_food_safety_upper_primary",
        scenarioId: "food_safety",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "upper_primary"
      }
    },
    {
      sampleId: "home_safety_lower_primary",
      label: "居家安全-低年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_home_safety_lower_primary",
        scenarioId: "home_safety",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "lower_primary"
      }
    },
    {
      sampleId: "network_safety_upper_primary",
      label: "网络安全-高年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_network_safety_upper_primary",
        scenarioId: "network_safety",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "upper_primary"
      }
    },
    {
      sampleId: "national_security_event_middle_school",
      label: "国家安全日-初中",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_national_security_event_middle_school",
        scenarioId: "traffic_safety",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "middle_school",
        timeContext: {
          requestTime: "2026-04-15T15:30:00+08:00"
        }
      }
    },
    {
      sampleId: "mental_health_middle_school",
      label: "心理健康-初中",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_mental_health_middle_school",
        scenarioId: "mental_health",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "middle_school"
      }
    },
    {
      sampleId: "activity_sports_upper_primary",
      label: "活动安全-高年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_activity_sports_upper_primary",
        scenarioId: "activity_sports_safety",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "upper_primary"
      }
    },
    {
      sampleId: "holiday_travel_upper_primary",
      label: "假期出行-高年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_holiday_travel_upper_primary",
        scenarioId: "holiday_travel_safety",
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "upper_primary"
      }
    },
    {
      sampleId: "multi_theme_traffic_anti_drowning_upper_primary",
      label: "多主题-交通+防溺水-高年级",
      request: {
        requestId: "dismissal_1m_theme_real_sweep_multi_theme_traffic_anti_drowning_upper_primary",
        scenarioId: "traffic_safety",
        selectedScenarioIds: ["traffic_safety", "anti_drowning"],
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        gradeBand: "upper_primary"
      }
    }
  ];
}

function buildPromptDiagnostics(request, support) {
  const formalPrepare = buildRuntimeV2FormalPreparePayload({
    request: buildSchoolSafetyV2FormalRequest(request),
    options: support,
    includeInternal: true
  });
  const firstDraftPrompt = formalPrepare?.firstDraftNodeResult?.modelMessageContract?.messages?.[1]?.content || "";
  const draftCheckRendererPolicy = JSON.stringify(
    formalPrepare?.runtimeExecutionBundleV2?.draftCheckCard?.modelMessageContract?.rendererPolicy || {}
  );
  const generation = formalPrepare?.runtimeExecutionBundleV2?.firstDraftCard?.generationObligations || {};

  return {
    firstDraftPromptChars: firstDraftPrompt.length,
    draftCheckRendererPolicyChars: draftCheckRendererPolicy.length,
    requiredCorePointCount: Array.isArray(generation.requiredCorePoints) ? generation.requiredCorePoints.length : 0,
    optionalSupportPointCount: Array.isArray(generation.optionalSupportPoints) ? generation.optionalSupportPoints.length : 0,
    selectedScenarioIds: Array.isArray(generation.selectedScenarioIds) ? generation.selectedScenarioIds.slice() : []
  };
}

function buildDraftCheckPromptDiagnostics(request, support, currentDraft = null) {
  if (!currentDraft || (typeof currentDraft !== "object")) {
    return null;
  }

  const formalPrepare = buildRuntimeV2FormalPreparePayload({
    request: buildSchoolSafetyV2FormalRequest(request),
    options: support,
    includeInternal: true
  });
  const runtimeExecutionBundleV2 = formalPrepare?.runtimeExecutionBundleV2 || null;
  const draftCheckCard = runtimeExecutionBundleV2?.draftCheckCard || null;
  const firstDraftCard = runtimeExecutionBundleV2?.firstDraftCard || null;

  if (!draftCheckCard?.modelMessageContract || !firstDraftCard?.generationObligations || !draftCheckCard?.validationObligations) {
    return null;
  }

  const rendered = renderModelFacingPrompt({
    modelMessagePolicy: draftCheckCard.modelMessageContract,
    modelFacingSections: {
      currentDraft,
      formalObligations: {
        generation: firstDraftCard.generationObligations,
        validation: draftCheckCard.validationObligations
      }
    }
  });

  const systemMessage = rendered?.systemMessage || "";
  const userMessage = rendered?.userMessage || "";
  const sectionStats = Array.isArray(rendered?.renderedSections)
    ? rendered.renderedSections.map((section) => {
      const title = typeof section?.title === "string" ? section.title : "";
      const content = typeof section?.content === "string" ? section.content : "";
      const text = [title, content].filter(Boolean).join("\n");
      return {
        sectionId: section?.sectionId || null,
        chars: text.length
      };
    })
    : [];

  return {
    status: rendered?.status || null,
    systemChars: systemMessage.length,
    userChars: userMessage.length,
    totalChars: systemMessage.length + userMessage.length,
    sectionStats
  };
}

function summarizeNodeExecution(execution = null, draftFieldName = null) {
  if (!execution || typeof execution !== "object") {
    return null;
  }
  const checkResult = execution.checkResult && typeof execution.checkResult === "object"
    ? compactObject({
      status: execution.checkResult.status || null,
      issueCount: execution.checkResult.issueCount ?? null,
      blockingIssueCount: execution.checkResult.blockingIssueCount ?? null,
      repairInstruction: execution.checkResult.repairInstruction || null,
      issues: Array.isArray(execution.checkResult.issues) ? execution.checkResult.issues.slice() : []
    })
    : null;

  return compactObject({
    nodeId: execution.nodeId || null,
    status: execution.status || null,
    failureClass: execution.failureClass || null,
    failureReason: execution.failureReason || null,
    routeElapsedMs: execution.providerResponse?.elapsedMs
      ?? execution.checkerResponse?.elapsedMs
      ?? execution.repairResponse?.elapsedMs
      ?? execution.finisherResponse?.elapsedMs
      ?? null,
    provider: execution.providerResponse?.requestConfigSummary?.provider
      || execution.checkerResponse?.requestConfigSummary?.provider
      || execution.repairResponse?.requestConfigSummary?.provider
      || null,
    modelName: execution.providerResponse?.requestConfigSummary?.modelName
      || execution.checkerResponse?.requestConfigSummary?.modelName
      || execution.repairResponse?.requestConfigSummary?.modelName
      || null,
    checkResult,
    draft: draftFieldName ? execution[draftFieldName] || null : null
  });
}

function readFormalChain(chainResult = null) {
  return chainResult?.runtimeV2Formal?.chain || null;
}

function readNodeResults(chainResult = null) {
  const formalChain = readFormalChain(chainResult);
  return formalChain?.formalMainline?.nodeResults || formalChain?.nodeResults || null;
}

function buildFailureSummary(chainResult = null) {
  const formalChain = readFormalChain(chainResult);
  const nodeResults = readNodeResults(chainResult);
  const finalGuardrail = chainResult?.finalGuardrailDecision || null;
  const failureStage = formalChain?.failureStage || formalChain?.formalMainline?.failureStage || finalGuardrail?.failureStage || null;
  const failureReason = formalChain?.failureReason || formalChain?.formalMainline?.failureReason || finalGuardrail?.failureReason || null;

  if (nodeResults?.firstDraft?.status === "failed") {
    return compactObject({
      phase: "firstDraft",
      category: nodeResults.firstDraft.failureClass || "first_draft_execution_failed",
      reason: nodeResults.firstDraft.failureReason || failureReason || "first_draft_execution_failed",
      failureStage,
      failureReason
    });
  }
  if (nodeResults?.draftCheck?.status === "failed") {
    return compactObject({
      phase: "draftCheck",
      category: nodeResults.draftCheck.failureClass || "draft_check_execution_failed",
      reason: nodeResults.draftCheck.failureReason || failureReason || "draft_check_execution_failed",
      failureStage,
      failureReason
    });
  }
  if (nodeResults?.repair?.status === "failed") {
    return compactObject({
      phase: "repair",
      category: nodeResults.repair.failureClass || "repair_execution_failed",
      reason: nodeResults.repair.failureReason || failureReason || "repair_execution_failed",
      failureStage,
      failureReason
    });
  }
  if (nodeResults?.postFinisherCheck?.status === "failed") {
    return compactObject({
      phase: "postFinisherCheck",
      category: nodeResults.postFinisherCheck.failureClass || "post_finisher_check_failed",
      reason: nodeResults.postFinisherCheck.failureReason || failureReason || "post_finisher_check_failed",
      failureStage,
      failureReason
    });
  }
  if (finalGuardrail?.allowed === false) {
    return compactObject({
      phase: "finalGuardrail",
      category: "final_guardrail_blocked",
      reason: finalGuardrail.failureReason || finalGuardrail.decisionCode || failureReason || "final_guardrail_blocked",
      failureStage,
      failureReason
    });
  }

  return compactObject({
    phase: "completed",
    category: "completed",
    reason: "completed",
    failureStage,
    failureReason
  });
}

async function runSample(server, support, sample) {
  const promptDiagnostics = buildPromptDiagnostics(sample.request, support);
  const request = buildSchoolSafetyV2FormalRequest(sample.request);
  const prepareStartedAt = Date.now();
  const prepareResponse = await invokeJson(server, "POST", "/api/v0/prepare", request);
  const prepareElapsedMs = Date.now() - prepareStartedAt;
  const responseContextId = prepareResponse.body?.responseContextId || null;

  if (prepareResponse.body?.status !== "ready" || !responseContextId) {
    return {
      sampleId: sample.sampleId,
      label: sample.label,
      request: sample.request,
      promptDiagnostics,
      prepare: {
        status: prepareResponse.body?.status || "failed",
        formalStatus: prepareResponse.body?.runtimeV2Formal?.prepare?.formalStatus || null,
        elapsedMs: prepareElapsedMs,
        error: prepareResponse.body?.errors || []
      },
      chain: {
        status: "not_started"
      }
    };
  }

  const runMainChainStartedAt = Date.now();
  const mainChainResponse = await invokeJson(server, "POST", "/api/v0/run-main-chain", {
    responseContextId
  });
  const runMainChainElapsedMs = Date.now() - runMainChainStartedAt;
  const chain = mainChainResponse.body?.runtimeV2Formal?.chain || {};
  const finalDraft = mainChainResponse.body?.finalDraft?.draft || null;
  const firstDraftGenerated = chain?.nodeResults?.firstDraft?.generatedDraft || null;
  const draftCheckPromptDiagnostics = buildDraftCheckPromptDiagnostics(
    sample.request,
    support,
    firstDraftGenerated
  );
  const nodeResults = readNodeResults(mainChainResponse.body);
  const failureSummary = buildFailureSummary(mainChainResponse.body);

  return {
    sampleId: sample.sampleId,
    label: sample.label,
    request: sample.request,
    promptDiagnostics,
    draftCheckPromptDiagnostics,
    prepare: {
      status: prepareResponse.body?.status || null,
      formalStatus: prepareResponse.body?.runtimeV2Formal?.prepare?.formalStatus || null,
      elapsedMs: prepareElapsedMs
    },
    chain: {
      formalStatus: chain.formalStatus || null,
      draftCheckStatus: chain.draftCheck?.status || null,
      finalAllowed: mainChainResponse.body?.finalGuardrailDecision?.allowed === true,
      elapsedMs: runMainChainElapsedMs,
      totalElapsedMs: prepareElapsedMs + runMainChainElapsedMs,
      failureStage: failureSummary.failureStage || null,
      failureReason: failureSummary.failureReason || null
    },
    finalDraft,
    diagnostics: {
      failureSummary,
      firstDraftExecution: summarizeNodeExecution(mainChainResponse.body?.firstDraft?.execution || null, "generatedDraft"),
      draftCheck: mainChainResponse.body?.firstDraft?.draftCheck || null,
      draftCheckExecution: summarizeNodeExecution(nodeResults?.draftCheck || null),
      repair: compactObject({
        execution: summarizeNodeExecution(mainChainResponse.body?.repair?.execution || null, "repairedDraft"),
        draft: mainChainResponse.body?.repair?.draft || null,
        draftCheck: mainChainResponse.body?.repair?.draftCheck || null
      }),
      postFinisherCheck: summarizeNodeExecution(nodeResults?.postFinisherCheck || null),
      finalGuardrail: mainChainResponse.body?.finalGuardrailDecision || null
    }
  };
}

function buildSummary(results = []) {
  const completed = results.filter((item) => item.chain?.formalStatus === "completed");
  const totalElapsedValues = completed
    .map((item) => Number(item.chain?.totalElapsedMs))
    .filter((value) => Number.isFinite(value));
  const firstDraftPromptValues = results
    .map((item) => Number(item.promptDiagnostics?.firstDraftPromptChars))
    .filter((value) => Number.isFinite(value));
  const draftCheckPromptValues = results
    .map((item) => Number(item.draftCheckPromptDiagnostics?.totalChars))
    .filter((value) => Number.isFinite(value));
  const draftCheckRendererPolicyValues = results
    .map((item) => Number(item.promptDiagnostics?.draftCheckRendererPolicyChars))
    .filter((value) => Number.isFinite(value));
  const average = (values) => {
    if (!values.length) {
      return null;
    }
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  };

  return {
    generatedAt: new Date().toISOString(),
    sampleCount: results.length,
    completedCount: completed.length,
    failedCount: results.length - completed.length,
    finalAllowedCount: results.filter((item) => item.chain?.finalAllowed === true).length,
    averageTotalElapsedMs: average(totalElapsedValues),
    maxTotalElapsedMs: totalElapsedValues.length ? Math.max(...totalElapsedValues) : null,
    averageFirstDraftPromptChars: average(firstDraftPromptValues),
    averageDraftCheckPromptChars: average(draftCheckPromptValues),
    averageDraftCheckRendererPolicyChars: average(draftCheckRendererPolicyValues)
  };
}

function buildMarkdownReport(summary, results = []) {
  const lines = [];
  lines.push("# dismissal_1m 主题真实扫测");
  lines.push("");
  lines.push(`- 生成时间：${summary.generatedAt}`);
  lines.push(`- 样本数：${summary.sampleCount}`);
  lines.push(`- 完成数：${summary.completedCount}`);
  lines.push(`- 通过放行数：${summary.finalAllowedCount}`);
  lines.push(`- 平均总耗时：${summary.averageTotalElapsedMs ?? "null"}ms`);
  lines.push(`- 最长总耗时：${summary.maxTotalElapsedMs ?? "null"}ms`);
  lines.push(`- 平均 firstDraft prompt 长度：${summary.averageFirstDraftPromptChars ?? "null"} 字`);
  lines.push(`- 平均 draftCheck prompt 长度：${summary.averageDraftCheckPromptChars ?? "null"} 字`);
  lines.push(`- 平均 draftCheck rendererPolicy JSON 长度：${summary.averageDraftCheckRendererPolicyChars ?? "null"} 字`);
  lines.push("");

  for (const item of results) {
    lines.push(`## ${item.sampleId}`);
    lines.push("");
    lines.push(`- 标签：${item.label}`);
    lines.push(`- prepare：${item.prepare?.status || "null"} / ${item.prepare?.formalStatus || "null"}，${item.prepare?.elapsedMs ?? "null"}ms`);
    lines.push(`- chain：${item.chain?.formalStatus || item.chain?.status || "null"}，${item.chain?.elapsedMs ?? "null"}ms`);
    lines.push(`- finalAllowed：${item.chain?.finalAllowed === true ? "true" : "false"}`);
    if (item.chain?.failureStage || item.chain?.failureReason) {
      lines.push(`- failureStage：${item.chain?.failureStage || "null"}`);
      lines.push(`- failureReason：${item.chain?.failureReason || "null"}`);
    }
    lines.push(`- firstDraft prompt：${item.promptDiagnostics?.firstDraftPromptChars ?? "null"} 字`);
    lines.push(`- draftCheck prompt：${item.draftCheckPromptDiagnostics?.totalChars ?? "null"} 字`);
    lines.push(`- draftCheck rendererPolicy JSON：${item.promptDiagnostics?.draftCheckRendererPolicyChars ?? "null"} 字`);
    lines.push(`- requiredCorePoints：${item.promptDiagnostics?.requiredCorePointCount ?? "null"}`);
    lines.push(`- optionalSupportPoints：${item.promptDiagnostics?.optionalSupportPointCount ?? "null"}`);
    lines.push(`- selectedScenarioIds：${JSON.stringify(item.promptDiagnostics?.selectedScenarioIds || [])}`);
    if (Array.isArray(item.draftCheckPromptDiagnostics?.sectionStats) && item.draftCheckPromptDiagnostics.sectionStats.length > 0) {
      lines.push(`- draftCheck sections：${JSON.stringify(item.draftCheckPromptDiagnostics.sectionStats)}`);
    }
    lines.push("");

    if (item.finalDraft?.title || item.finalDraft?.body) {
      lines.push("```text");
      if (item.finalDraft.title) {
        lines.push(item.finalDraft.title);
      }
      if (item.finalDraft.body) {
        lines.push(item.finalDraft.body);
      }
      lines.push("```");
      lines.push("");
    } else if (item.diagnostics?.firstDraftExecution?.draft) {
      lines.push("```text");
      if (item.diagnostics.firstDraftExecution.draft.title) {
        lines.push(item.diagnostics.firstDraftExecution.draft.title);
      }
      if (item.diagnostics.firstDraftExecution.draft.body) {
        lines.push(item.diagnostics.firstDraftExecution.draft.body);
      }
      lines.push("```");
      lines.push("");
    } else if (Array.isArray(item.prepare?.error) && item.prepare.error.length > 0) {
      lines.push("```json");
      lines.push(JSON.stringify(item.prepare.error, null, 2));
      lines.push("```");
      lines.push("");
    }

    if (item.diagnostics) {
      lines.push("```json");
      lines.push(JSON.stringify(item.diagnostics, null, 2));
      lines.push("```");
      lines.push("");
    }
  }

  return `${lines.join("\n")}\n`;
}

async function main() {
  const support = createSchoolSafetyV2RuntimeSupport();
  const server = createApp({
    responseContextTtlMs: 120000,
    ...support
  });
  try {
    const samples = buildSamples();
    const results = [];
    for (const sample of samples) {
      process.stdout.write(`[dismissal-1m-sweep] running ${sample.sampleId}\n`);
      results.push(await runSample(server, support, sample));
    }
    const summary = buildSummary(results);
    const payload = {
      summary,
      results
    };
    fs.writeFileSync(OUT_JSON, `${JSON.stringify(payload, null, 2)}\n`);
    fs.writeFileSync(OUT_REPORT, buildMarkdownReport(summary, results));
    process.stdout.write(`[dismissal-1m-sweep] json=${OUT_JSON}\n`);
    process.stdout.write(`[dismissal-1m-sweep] report=${OUT_REPORT}\n`);
  } finally {
    server.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`[dismissal-1m-sweep] failed: ${error.stack || error.message || String(error)}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  main
};
