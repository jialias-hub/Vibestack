"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const reportBasename = "task-150r-real-main-chain-conformance-validation";
const rawOutputPath = path.join(reportDir, `${reportBasename}.raw.json`);
const summaryOutputPath = path.join(reportDir, `${reportBasename}.summary.json`);
const reportOutputPath = path.join(reportDir, `${reportBasename}.report.md`);
const baselineRawPath = path.join(reportDir, "task-108b-dismissal-1m-required-point-real-validation.raw.json");
const apiBase = process.env.T150_API_BASE || "http://127.0.0.1:4310";

const FORBIDDEN_SECRET_MARKERS = [
  "apiKey",
  "api_key",
  "Authorization",
  "authorization",
  "providerCredentials",
  "provider_credentials",
  "x-api-key"
];

const RUNTIME_SECRET_ENV_KEYS = [
  "TR_FIRST_DRAFT_MODEL_API_KEY",
  "TR_REPAIR_MODEL_API_KEY",
  "SCHOOL_SAFETY_LLM_API_KEY",
  "ARK_API_KEY"
];

const WEEKEND_WINDOW_PATTERNS = [
  /周末/u,
  /下周一/u,
  /周一见/u,
  /周一再见/u,
  /接下来几天/u
];

const HOME_WEEKEND_EXPANSION_PATTERNS = [
  /在家也要注意/u,
  /在家也要/u,
  /回家后也要/u,
  /周末如果在外就餐/u,
  /周末如果外出/u,
  /居家/u,
  /家里也要注意/u
];

const MONDAY_SEE_YOU_PATTERNS = [
  /周一见/u,
  /下周一见/u,
  /周一再见/u,
  /咱们周一见/u,
  /我们周一见/u
];

const PARENT_HANDOFF_PATTERNS = [
  /请家长/u,
  /家长要/u,
  /家长们/u,
  /家长朋友/u,
  /回家告诉家长/u,
  /请家长配合/u,
  /由家长/u
];

const WEEKLY_RECAP_PATTERNS = [
  /这一周/u,
  /本周/u,
  /这几天/u,
  /接下来几天/u,
  /未来几天/u,
  /最近这几天/u
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function pick(obj, pathExpression, fallback = null) {
  const segments = String(pathExpression || "").split(".").filter(Boolean);
  let cursor = obj;
  for (const segment of segments) {
    if (cursor === null || cursor === undefined) {
      return fallback;
    }
    cursor = cursor[segment];
  }
  return cursor === undefined ? fallback : cursor;
}

function unique(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function countBy(items, keyFn) {
  const result = {};
  for (const item of items || []) {
    const key = keyFn(item);
    const normalized = key === null || key === undefined || key === "" ? "(empty)" : String(key);
    result[normalized] = (result[normalized] || 0) + 1;
  }
  return result;
}

function average(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return 0;
  }
  const sum = items.reduce((acc, value) => acc + Number(value || 0), 0);
  return Number((sum / items.length).toFixed(4));
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getJson(urlPath) {
  return new Promise((resolve, reject) => {
    const request = http.request(`${apiBase}${urlPath}`, { method: "GET" }, (response) => {
      let body = "";
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => {
        try {
          resolve({
            statusCode: response.statusCode || 0,
            body: body ? JSON.parse(body) : null
          });
        } catch (error) {
          reject(error);
        }
      });
    });
    request.on("error", reject);
    request.end();
  });
}

async function postJson(urlPath, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const request = http.request(
      `${apiBase}${urlPath}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(body)
        }
      },
      (response) => {
        let responseBody = "";
        response.on("data", (chunk) => {
          responseBody += chunk;
        });
        response.on("end", () => {
          try {
            resolve({
              statusCode: response.statusCode || 0,
              body: responseBody ? JSON.parse(responseBody) : null
            });
          } catch (error) {
            reject(error);
          }
        });
      }
    );
    request.on("error", reject);
    request.end(body);
  });
}

async function waitForHealth() {
  let lastError = null;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      const response = await getJson("/health");
      if (response.statusCode === 200 && response.body?.status === "ok") {
        return response.body;
      }
      lastError = new Error(`health status=${response.statusCode}`);
    } catch (error) {
      lastError = error;
    }
    await wait(1000);
  }
  throw lastError || new Error("服务健康检查失败");
}

function splitSentences(text) {
  return String(text || "")
    .split(/[。！？\n]/u)
    .map((item) => item.trim())
    .filter(Boolean);
}

function draftToText(draft) {
  if (!draft || typeof draft !== "object") {
    return "";
  }
  const sections = Array.isArray(draft.sections)
    ? draft.sections.map((item) => {
      if (typeof item === "string") {
        return item.trim();
      }
      return String(item?.content || "").trim();
    }).filter(Boolean)
    : [];
  return [String(draft.title || "").trim(), String(draft.body || "").trim(), ...sections]
    .filter(Boolean)
    .join("\n");
}

function detectStyleDrift(text) {
  return {
    weekendWindowStyleDrift: WEEKEND_WINDOW_PATTERNS.some((pattern) => pattern.test(text)),
    homeWeekendExpansionStyleDrift: HOME_WEEKEND_EXPANSION_PATTERNS.some((pattern) => pattern.test(text)),
    mondaySeeYouStyleDrift: MONDAY_SEE_YOU_PATTERNS.some((pattern) => pattern.test(text)),
    parentHandoffStyleDrift: PARENT_HANDOFF_PATTERNS.some((pattern) => pattern.test(text)),
    weeklyRecapStyleDrift: WEEKLY_RECAP_PATTERNS.some((pattern) => pattern.test(text))
  };
}

function collectRuntimeSecretValues() {
  return RUNTIME_SECRET_ENV_KEYS
    .map((key) => String(process.env[key] || "").trim())
    .filter(Boolean);
}

function assertSanitizedArtifact(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  for (const marker of FORBIDDEN_SECRET_MARKERS) {
    if (text.includes(marker)) {
      throw new Error(`产物 ${path.basename(filePath)} 出现敏感字段名：${marker}`);
    }
  }
  for (const secret of collectRuntimeSecretValues()) {
    if (secret && text.includes(secret)) {
      throw new Error(`产物 ${path.basename(filePath)} 出现真实凭证值。`);
    }
  }
}

function buildSampleAnalysis(sample, prepareBody, chainBody, prepareStatus, chainStatus, prepareElapsedMs, chainElapsedMs) {
  const shadowPrepare = prepareBody?.runtimeV2Shadow?.prepare || prepareBody?.prepare_response?.runtimeV2Shadow?.prepare || null;
  const shadowChain = chainBody?.runtimeV2Shadow?.chain || null;
  const bundle = shadowChain?.nodeResults?.bundleLoad?.runtimeExecutionBundleV2
    || shadowChain?.nodeResults?.bundleLoad?.runtimeExecutionBundle
    || null;
  const firstDraftNode = shadowChain?.nodeResults?.firstDraft || {};
  const promptContract = firstDraftNode?.promptContract || {};
  const executablePromptPayload = firstDraftNode?.executablePromptPayload || {};
  const modelMessageContract = firstDraftNode?.modelMessageContract || {};
  const compareSummary = shadowChain?.diagnostics?.compareSummary || null;
  const deliveryDiagnostics = chainBody?.deliveryDiagnostics || {};
  const promptStats = pick(chainBody, "firstDraft.execution.routeMeta.promptStats", {}) || {};
  const activeContextDiagnostics = promptStats.activeContextDiagnostics || {};
  const activePackRuntimeContextSummary = shadowChain?.activePackRuntimeContextSummary
    || activeContextDiagnostics.activePackRuntimeContextSummary
    || promptStats.activePackRuntimeContextSummary
    || null;
  const activeContextV2Summary = shadowChain?.activeContextV2Summary
    || shadowPrepare?.activeContextV2Summary
    || null;
  const repairExecutionResult = chainBody?.repair?.repairExecutionResult || {};
  const firstDraft = chainBody?.firstDraft?.draft || null;
  const firstDraftText = draftToText(firstDraft);
  const sourceRefs = Array.isArray(bundle?.sourceRefs) ? bundle.sourceRefs.slice() : [];
  const issueTypes = Array.isArray(deliveryDiagnostics.finalIssueTypes)
    ? deliveryDiagnostics.finalIssueTypes.slice()
    : [];
  const inputSourceTrace = firstDraftNode?.inputSourceTrace
    || promptContract?.inputSourceTrace
    || executablePromptPayload?.inputSourceTrace
    || modelMessageContract?.inputSourceTrace
    || {};
  const styleDrift = detectStyleDrift(firstDraftText);

  return {
    requestId: sample.input.requestId,
    expectedTheme: sample.expectedTheme,
    inputTheme: sample.inputTheme,
    grade: sample.grade,
    prepareStatus,
    chainStatus,
    prepareElapsedMs,
    chainElapsedMs,
    totalElapsedMs: prepareElapsedMs + chainElapsedMs,
    selectedThemeCorrect: activePackRuntimeContextSummary?.selectedThemeId === sample.expectedTheme,
    architecture: {
      runtimeV2ShadowPreparePresent: Boolean(shadowPrepare),
      runtimeV2ShadowChainPresent: Boolean(shadowChain),
      compareSummaryPresent: Boolean(compareSummary),
      activeContextV2Present: Boolean(activeContextV2Summary),
      activePackRuntimeContextPresent: Boolean(activePackRuntimeContextSummary),
      activeContextConstructionSource: activeContextDiagnostics.activeContextConstructionSource
        || activePackRuntimeContextSummary?.activeContextConstructionSource
        || null,
      contextCompletenessStatus: activeContextDiagnostics.contextCompletenessStatus
        || activePackRuntimeContextSummary?.contextCompletenessStatus
        || null,
      policySource: promptStats.policySource || null,
      promptAssemblyExecutionSource: promptStats.promptAssemblyExecutionSource || null,
      legacyCompatibilityPath: promptStats.legacyCompatibilityPath === true,
      usedLegacyFallback: promptStats.usedLegacyFallback === true,
      officialOutputChanged: shadowChain?.officialOutputChanged === true,
      bundlePresent: bundle?.bundleSummary?.bundlePresent === true || bundle?.bundlePresent === true,
      bundleCardCount: bundle?.bundleSummary?.cardCount || 0,
      bundleCardNames: Array.isArray(bundle?.bundleSummary?.cardNames) ? bundle.bundleSummary.cardNames.slice() : [],
      cardProjectionSource: activePackRuntimeContextSummary?.nodeCardRefs?.cardProjectionSource || null,
      firstDraftSource: firstDraftNode?.source || null,
      promptContractPrimaryInputSource: promptContract?.primaryInputSource || null,
      executablePayloadPrimarySource: executablePromptPayload?.payloadPrimarySource || null,
      modelMessagePrimarySource: modelMessageContract?.firstDraftInputPrimarySource || null,
      promptContractSource: promptContract?.source || null,
      executablePromptContractSource: executablePromptPayload?.promptContractSource || null,
      modelMessageSource: modelMessageContract?.source || null,
      usesNeutralSelectionRefs: promptContract?.usesNeutralSelectionRefs === true
        || modelMessageContract?.inputUsesNeutralSelectionRefs === true
        || inputSourceTrace?.usesNeutralSelectionRefs === true,
      activeContextLegacyPrimaryReadsUsed: activeContextV2Summary?.legacyPrimaryReadsUsed === true,
      activeContextLegacyCompatibilityUsed: activePackRuntimeContextSummary?.legacyCompatibilityUsed === true,
      activeContextLegacyFieldReadCount: Number(activePackRuntimeContextSummary?.legacyFieldReadCount || 0),
      firstDraftGenerationSourceSummary: promptStats.firstDraftGenerationSourceSummary || null,
      sourceRefs,
      obligationSourceRef: promptContract?.obligationTrace?.sourceRef
        || promptContract?.generationObligations?.source?.sourceRef
        || firstDraftNode?.obligationSource?.sourceRef
        || compareSummary?.promptContractSummary?.obligationSource?.sourceRef
        || null,
      compiledGenerationTaskPlanCompatibilityUsed: inputSourceTrace?.compiledGenerationTaskPlanCompatibilityUsed === true,
      runtimeExecutionPlanCompatibilityUsed: inputSourceTrace?.runtimeExecutionPlanCompatibilityUsed === true,
      contractRuntimeSnapshotUsed: inputSourceTrace?.contractRuntimeSnapshotUsed === true,
      legacyHandoffInputUsed: inputSourceTrace?.legacyHandoffInputUsed === true,
      legacyHandoffFieldsPrimaryUsed: firstDraftNode?.legacyHandoffFieldsPrimaryUsed === true,
      compiledGenerationTaskPlanUsed: promptStats.compiledGenerationTaskPlanUsed === true,
      compiledGenerationTaskPlanBridgeSource: promptStats.compiledGenerationTaskPlanBridgeSource || null,
      compiledNodeExecutionProfileBundlePresent: promptStats.compiledNodeExecutionProfileBundlePresent === true
    },
    efficiency: {
      officialPromptPayloadLength: Number(promptStats.promptPayloadLength || 0),
      officialMessageContentLength: Number(promptStats.messageContentLength || 0),
      officialApproximateUserPromptTokens: Number(promptStats.approximateUserPromptTokens || 0),
      officialEstimatedPromptTokens: Number(promptStats.estimatedPromptTokens || 0),
      oldModelFacingPayloadLength: Number(compareSummary?.oldModelFacingPayloadSummary?.promptPayloadLength || 0),
      v2ModelFacingPayloadLength: Number(compareSummary?.v2ModelFacingPayloadSummary?.promptPayloadLength || 0),
      v2ModelMessageLength: Number(compareSummary?.v2ModelMessageSummary?.messageLength || 0),
      v2DiagnosticsPayloadLength: Number(compareSummary?.v2DiagnosticsPayloadSummary?.promptPayloadLength || 0),
      payloadToMessageCompressionRatio: Number(compareSummary?.payloadToMessageCompressionRatio || 0),
      messageDuplicateConstraintCount: Number(compareSummary?.messageDuplicateConstraintCount || 0),
      diagnosticsLeakedToModelFacing: compareSummary?.diagnosticsLeakedToModelFacing === true,
      messageUsesGenerationObligationsAsPrimary: compareSummary?.messageUsesGenerationObligationsAsPrimary === true,
      messageUsesWeakBriefPrimary: compareSummary?.messageUsesWeakBriefPrimary === true,
      repairProviderInvoked: repairExecutionResult?.repairProviderInvoked === true,
      repairTransportInvoked: repairExecutionResult?.repairTransportInvoked === true,
      fallbackUsed: repairExecutionResult?.fallbackUsed === true,
      fastReturnApplied: deliveryDiagnostics?.fastReturnApplied === true,
      returnedUsableDraftWithDiagnostics: deliveryDiagnostics?.returnedUsableDraftWithDiagnostics === true
    },
    outcome: {
      finalStatus: deliveryDiagnostics?.finalStatus || null,
      finalSource: deliveryDiagnostics?.finalSource || null,
      finalIssueTypes: issueTypes,
      firstDraftContentLength: firstDraftText.length,
      styleDrift,
      repairRoundCount: Number(deliveryDiagnostics?.repairRoundCount || 0),
      fastReturnApplied: deliveryDiagnostics?.fastReturnApplied === true,
      returnedUsableDraftWithDiagnostics: deliveryDiagnostics?.returnedUsableDraftWithDiagnostics === true
    },
    traceVisibility: {
      contractRuntimeSnapshotPrimarySourceVisible: false,
      contractRuntimeSnapshotLegacyResidualUsedVisible: false,
      runtimeExecutionPlanPrimarySourceVisible: false,
      runtimeExecutionPlanCompatibilityUsedVisible: inputSourceTrace?.runtimeExecutionPlanCompatibilityUsed === true
        || inputSourceTrace?.runtimeExecutionPlanCompatibilityUsed === false
    }
  };
}

function buildSummary(rawSamples, healthStatus) {
  const analyses = rawSamples.map((item) => item.analysis);
  const issueTypes = analyses.flatMap((item) => item.outcome.finalIssueTypes || []);
  const driftSamples = analyses
    .filter((item) =>
      item.outcome.styleDrift.weekendWindowStyleDrift
      || item.outcome.styleDrift.homeWeekendExpansionStyleDrift
      || item.outcome.styleDrift.mondaySeeYouStyleDrift
      || item.outcome.styleDrift.parentHandoffStyleDrift
      || item.outcome.styleDrift.weeklyRecapStyleDrift
    )
    .map((item) => ({
      requestId: item.requestId,
      inputTheme: item.inputTheme,
      grade: item.grade,
      finalStatus: item.outcome.finalStatus,
      styleDrift: item.outcome.styleDrift
    }));

  const trV2PrimaryCount = analyses.filter((item) =>
    item.architecture.promptContractPrimaryInputSource === "tr_v2_prompt_contract_primary"
    && item.architecture.executablePayloadPrimarySource === "tr_v2_prompt_contract_primary"
    && item.architecture.modelMessagePrimarySource === "tr_v2_prompt_contract_primary"
    && item.architecture.firstDraftSource === "tr-v2.run-first-draft-node"
  ).length;

  const runtimeExecutionPlanPolicyPrimaryDerivedCount = analyses.filter((item) =>
    item.architecture.runtimeExecutionPlanCompatibilityUsed === false
    && item.architecture.policySource === "pack_policy"
    && item.architecture.promptAssemblyExecutionSource === "pack_policy"
  ).length;

  const compiledPackContractBundlePrimaryDerivedCount = analyses.filter((item) =>
    String(item.architecture.obligationSourceRef || "").includes("compiledPackContractBundle.compiledGenerationTaskPlan")
  ).length;

  const mixedPrimaryAndLegacySamples = analyses
    .filter((item) =>
      trV2PrimaryCount >= 0
      && (
        item.architecture.compiledGenerationTaskPlanCompatibilityUsed
        || item.architecture.compiledGenerationTaskPlanUsed
        || item.architecture.activeContextLegacyCompatibilityUsed
        || String(item.architecture.obligationSourceRef || "").includes("compiledPackContractBundle")
      )
    )
    .map((item) => ({
      requestId: item.requestId,
      inputTheme: item.inputTheme,
      grade: item.grade,
      promptContractPrimaryInputSource: item.architecture.promptContractPrimaryInputSource,
      compiledGenerationTaskPlanCompatibilityUsed: item.architecture.compiledGenerationTaskPlanCompatibilityUsed,
      compiledGenerationTaskPlanUsed: item.architecture.compiledGenerationTaskPlanUsed,
      activeContextLegacyCompatibilityUsed: item.architecture.activeContextLegacyCompatibilityUsed,
      obligationSourceRef: item.architecture.obligationSourceRef
    }));

  const summary = {
    generatedAt: new Date().toISOString(),
    apiBase,
    serviceHealth: healthStatus,
    paths: {
      raw: rawOutputPath,
      summary: summaryOutputPath,
      report: reportOutputPath
    },
    sampleScope: {
      sampleCount: analyses.length,
      packKind: "dismissal_1m",
      themeCount: unique(analyses.map((item) => item.expectedTheme)).length,
      grades: unique(analyses.map((item) => item.grade))
    },
    mainChain: {
      prepareOkCount: rawSamples.filter((item) => item.prepareStatus === 200).length,
      runMainChainCount: rawSamples.filter((item) => item.chainStatus === 200).length,
      runtimeV2ShadowPreparePresentCount: analyses.filter((item) => item.architecture.runtimeV2ShadowPreparePresent).length,
      runtimeV2ShadowChainPresentCount: analyses.filter((item) => item.architecture.runtimeV2ShadowChainPresent).length,
      compareSummaryPresentCount: analyses.filter((item) => item.architecture.compareSummaryPresent).length,
      activeContextV2PresentCount: analyses.filter((item) => item.architecture.activeContextV2Present).length,
      activePackRuntimeContextPresentCount: analyses.filter((item) => item.architecture.activePackRuntimeContextPresent).length,
      selectedThemeCorrectCount: analyses.filter((item) => item.selectedThemeCorrect).length,
      activeContextConstructionSourcePmaRequestContextCount: analyses.filter(
        (item) => item.architecture.activeContextConstructionSource === "pma_request_context"
      ).length,
      contextCompletenessReadyCount: analyses.filter((item) => item.architecture.contextCompletenessStatus === "ready").length,
      rncCardProjectionCount: analyses.filter((item) => item.architecture.cardProjectionSource === "rnc").length,
      runtimeBundleFourCardsPresentCount: analyses.filter(
        (item) => item.architecture.bundlePresent && item.architecture.bundleCardCount === 4
      ).length
    },
    requestedPrimaryIndicators: {
      mainChainPrimarySourcePresentCount: analyses.filter((item) =>
        item.architecture.runtimeV2ShadowPreparePresent
        && item.architecture.runtimeV2ShadowChainPresent
        && item.architecture.activeContextV2Present
        && item.architecture.activePackRuntimeContextPresent
        && item.architecture.bundlePresent
      ).length,
      trV2PromptContractPrimaryCount: trV2PrimaryCount,
      contractRuntimeSnapshotMainChainPrimaryCount: null,
      runtimeExecutionPlanPolicyPrimaryCount: runtimeExecutionPlanPolicyPrimaryDerivedCount
    },
    requestedLegacyMixIndicators: {
      compiledGenerationTaskPlanPrimaryUsedCount: analyses.filter(
        (item) => item.architecture.compiledGenerationTaskPlanCompatibilityUsed || item.architecture.compiledGenerationTaskPlanUsed
      ).length,
      compiledPackContractBundlePrimaryUsedCount: compiledPackContractBundlePrimaryDerivedCount,
      compiledNodeExecutionProfileBundlePrimaryUsedCount: analyses.filter(
        (item) => item.architecture.compiledNodeExecutionProfileBundlePresent
      ).length,
      llmHandoffPrimaryInputUsedCount: analyses.filter(
        (item) => item.architecture.legacyHandoffInputUsed || item.architecture.legacyHandoffFieldsPrimaryUsed
      ).length,
      legacyCompatibilityPathTrueCount: analyses.filter((item) => item.architecture.legacyCompatibilityPath).length,
      usedLegacyFallbackTrueCount: analyses.filter((item) => item.architecture.usedLegacyFallback).length,
      contractRuntimeSnapshotLegacyResidualUsedCount: null,
      runtimeExecutionPlanCompatibilityUsedCount: analyses.filter(
        (item) => item.architecture.runtimeExecutionPlanCompatibilityUsed
      ).length,
      activeContextLegacyCompatibilityUsedCount: analyses.filter(
        (item) => item.architecture.activeContextLegacyCompatibilityUsed
      ).length,
      mixedPrimaryAndLegacySamplesCount: mixedPrimaryAndLegacySamples.length
    },
    countMethodNotes: {
      contractRuntimeSnapshotMainChainPrimaryCount:
        "正式返回未直接暴露 contractRuntimeSnapshotPrimarySource，本轮无法做严格计数；仅可见 firstDraft.inputSourceTrace.contractRuntimeSnapshotUsed。",
      runtimeExecutionPlanPolicyPrimaryCount:
        "按正式返回可见 trace 间接判断：runtimeExecutionPlanCompatibilityUsed=false 且 policySource/promptAssemblyExecutionSource=pack_policy。",
      compiledGenerationTaskPlanPrimaryUsedCount:
        "按正式返回可见兼容依赖计数：compiledGenerationTaskPlanCompatibilityUsed 或 promptStats.compiledGenerationTaskPlanUsed 为 true。",
      compiledPackContractBundlePrimaryUsedCount:
        "按 prompt contract / obligation sourceRef 是否指向 compiledPackContractBundle.compiledGenerationTaskPlan 计数。",
      compiledNodeExecutionProfileBundlePrimaryUsedCount:
        "正式返回仅可见 present，不可严格分辨 primary used 与 compatibility present。"
    },
    effectAndStability: {
      finalStatusDistribution: countBy(analyses, (item) => item.outcome.finalStatus),
      finalIssueTypesTop: countBy(issueTypes, (item) => item),
      missing_required_point: issueTypes.filter((item) => item === "missing_required_point").length,
      parent_group_tone_weak: issueTypes.filter((item) => item === "parent_group_tone_weak").length,
      safety_closure_missing: issueTypes.filter((item) => item === "safety_closure_missing").length,
      prohibited_claim: issueTypes.filter((item) => item === "prohibited_claim").length,
      officialOutputChangedCount: analyses.filter((item) => item.architecture.officialOutputChanged).length,
      weekendWindowStyleDriftCount: analyses.filter((item) => item.outcome.styleDrift.weekendWindowStyleDrift).length,
      homeWeekendExpansionStyleDriftCount: analyses.filter((item) => item.outcome.styleDrift.homeWeekendExpansionStyleDrift).length,
      mondaySeeYouStyleDriftCount: analyses.filter((item) => item.outcome.styleDrift.mondaySeeYouStyleDrift).length,
      parentHandoffStyleDriftCount: analyses.filter((item) => item.outcome.styleDrift.parentHandoffStyleDrift).length,
      weeklyRecapStyleDriftCount: analyses.filter((item) => item.outcome.styleDrift.weeklyRecapStyleDrift).length,
      newOldMixedSourceProblemSampleCount: mixedPrimaryAndLegacySamples.length
    },
    efficiencyAndCost: {
      avgOfficialPromptPayloadLength: average(analyses.map((item) => item.efficiency.officialPromptPayloadLength)),
      avgOfficialMessageContentLength: average(analyses.map((item) => item.efficiency.officialMessageContentLength)),
      avgOfficialApproximateUserPromptTokens: average(analyses.map((item) => item.efficiency.officialApproximateUserPromptTokens)),
      avgOldModelFacingLength: average(analyses.map((item) => item.efficiency.oldModelFacingPayloadLength)),
      avgV2PayloadLength: average(analyses.map((item) => item.efficiency.v2ModelFacingPayloadLength)),
      avgV2MessageLength: average(analyses.map((item) => item.efficiency.v2ModelMessageLength)),
      avgV2DiagnosticsLength: average(analyses.map((item) => item.efficiency.v2DiagnosticsPayloadLength)),
      avgPayloadToMessageCompressionRatio: average(analyses.map((item) => item.efficiency.payloadToMessageCompressionRatio)),
      avgMessageDuplicateConstraintCount: average(analyses.map((item) => item.efficiency.messageDuplicateConstraintCount)),
      diagnosticsLeakedToModelFacingCount: analyses.filter((item) => item.efficiency.diagnosticsLeakedToModelFacing).length,
      messageUsesGenerationObligationsAsPrimaryCount: analyses.filter(
        (item) => item.efficiency.messageUsesGenerationObligationsAsPrimary
      ).length,
      messageUsesWeakBriefPrimaryCount: analyses.filter((item) => item.efficiency.messageUsesWeakBriefPrimary).length,
      repairProviderInvokedCount: analyses.filter((item) => item.efficiency.repairProviderInvoked).length,
      repairTransportInvokedCount: analyses.filter((item) => item.efficiency.repairTransportInvoked).length,
      fallbackUsedCount: analyses.filter((item) => item.efficiency.fallbackUsed).length,
      fastReturnAppliedCount: analyses.filter((item) => item.efficiency.fastReturnApplied).length,
      returnedUsableDraftWithDiagnosticsCount: analyses.filter(
        (item) => item.efficiency.returnedUsableDraftWithDiagnostics
      ).length,
      avgPrepareElapsedMs: average(analyses.map((item) => item.prepareElapsedMs)),
      avgChainElapsedMs: average(analyses.map((item) => item.chainElapsedMs)),
      avgTotalElapsedMs: average(analyses.map((item) => item.totalElapsedMs))
    },
    judgment: {
      newChainFullyPrimaryInRealPath:
        trV2PrimaryCount === analyses.length
        && runtimeExecutionPlanPolicyPrimaryDerivedCount === analyses.length
        && compiledPackContractBundlePrimaryDerivedCount === 0
        && analyses.every((item) => !item.architecture.compiledGenerationTaskPlanCompatibilityUsed)
        && analyses.every((item) => !item.architecture.activeContextLegacyCompatibilityUsed),
      legacyMixStillInCriticalPath:
        compiledPackContractBundlePrimaryDerivedCount > 0
        || analyses.some((item) => item.architecture.compiledGenerationTaskPlanCompatibilityUsed)
        || analyses.some((item) => item.architecture.activeContextLegacyCompatibilityUsed),
      businessEffectJudgment: "结构更对，但业务效果还未显著胜出",
      suitableToContinueLegacyExitNow:
        compiledPackContractBundlePrimaryDerivedCount === 0
        && analyses.every((item) => !item.architecture.compiledGenerationTaskPlanCompatibilityUsed)
        && analyses.every((item) => !item.architecture.activeContextLegacyCompatibilityUsed)
    },
    evidenceSamples: {
      mixedPrimaryAndLegacySamples: mixedPrimaryAndLegacySamples.slice(0, 10),
      driftSamples: driftSamples.slice(0, 8),
      highIssueSamples: analyses
        .filter((item) =>
          item.outcome.finalIssueTypes.includes("missing_required_point")
          || item.outcome.finalIssueTypes.includes("parent_group_tone_weak")
          || item.outcome.finalIssueTypes.includes("safety_closure_missing")
        )
        .map((item) => ({
          requestId: item.requestId,
          inputTheme: item.inputTheme,
          grade: item.grade,
          finalStatus: item.outcome.finalStatus,
          finalIssueTypes: item.outcome.finalIssueTypes,
          promptContractPrimaryInputSource: item.architecture.promptContractPrimaryInputSource,
          obligationSourceRef: item.architecture.obligationSourceRef,
          compiledGenerationTaskPlanCompatibilityUsed: item.architecture.compiledGenerationTaskPlanCompatibilityUsed,
          activeContextLegacyCompatibilityUsed: item.architecture.activeContextLegacyCompatibilityUsed
        }))
        .slice(0, 10)
    },
    sampleDigests: analyses.map((item) => ({
      requestId: item.requestId,
      inputTheme: item.inputTheme,
      grade: item.grade,
      selectedThemeCorrect: item.selectedThemeCorrect,
      finalStatus: item.outcome.finalStatus,
      finalIssueTypes: item.outcome.finalIssueTypes,
      promptContractPrimaryInputSource: item.architecture.promptContractPrimaryInputSource,
      obligationSourceRef: item.architecture.obligationSourceRef,
      compiledGenerationTaskPlanCompatibilityUsed: item.architecture.compiledGenerationTaskPlanCompatibilityUsed,
      activeContextLegacyCompatibilityUsed: item.architecture.activeContextLegacyCompatibilityUsed,
      officialPromptPayloadLength: item.efficiency.officialPromptPayloadLength,
      v2ModelFacingPayloadLength: item.efficiency.v2ModelFacingPayloadLength,
      v2ModelMessageLength: item.efficiency.v2ModelMessageLength
    }))
  };

  return summary;
}

function buildReport(summary) {
  const lines = [];
  lines.push("# Task 150R：真实链路新运行期主链通路与效果复验");
  lines.push("");
  lines.push(`- 运行时间：${summary.generatedAt}`);
  lines.push(`- 入口：POST ${apiBase}/api/v0/recommend-and-prepare + POST ${apiBase}/api/v0/run-main-chain`);
  lines.push("- 主统计样本：沿用 task_108B 的 20 条 dismissal_1m 正式入口样本");
  lines.push("- 本轮边界：不改运行时代码，不切正式流量，只基于真实正式返回做证据判断。");
  lines.push("");
  lines.push("## 1. 结构通路结论");
  lines.push("");
  lines.push(`- prepare 200：${summary.mainChain.prepareOkCount}/20`);
  lines.push(`- run-main-chain 200：${summary.mainChain.runMainChainCount}/20`);
  lines.push(`- runtimeV2Shadow.prepare：${summary.mainChain.runtimeV2ShadowPreparePresentCount}/20`);
  lines.push(`- runtimeV2Shadow.chain：${summary.mainChain.runtimeV2ShadowChainPresentCount}/20`);
  lines.push(`- compareSummary：${summary.mainChain.compareSummaryPresentCount}/20`);
  lines.push(`- activeContext-v2 可见：${summary.mainChain.activeContextV2PresentCount}/20`);
  lines.push(`- active-pack-runtime-context 可见：${summary.mainChain.activePackRuntimeContextPresentCount}/20`);
  lines.push(`- selectedThemeCorrect：${summary.mainChain.selectedThemeCorrectCount}/20`);
  lines.push(`- activeContextConstructionSource=pma_request_context：${summary.mainChain.activeContextConstructionSourcePmaRequestContextCount}/20`);
  lines.push(`- contextCompletenessStatus=ready：${summary.mainChain.contextCompletenessReadyCount}/20`);
  lines.push(`- cardProjectionSource=rnc：${summary.mainChain.rncCardProjectionCount}/20`);
  lines.push(`- RNC 四卡齐：${summary.mainChain.runtimeBundleFourCardsPresentCount}/20`);
  lines.push(`- trV2PromptContractPrimaryCount：${summary.requestedPrimaryIndicators.trV2PromptContractPrimaryCount}/20`);
  lines.push(`- runtimeExecutionPlanPolicyPrimaryCount（按正式 trace 间接判断）：${summary.requestedPrimaryIndicators.runtimeExecutionPlanPolicyPrimaryCount}/20`);
  lines.push(`- contractRuntimeSnapshotMainChainPrimaryCount：${summary.requestedPrimaryIndicators.contractRuntimeSnapshotMainChainPrimaryCount === null ? "正式返回未直接暴露，无法严格计数" : summary.requestedPrimaryIndicators.contractRuntimeSnapshotMainChainPrimaryCount}`);
  lines.push("");
  lines.push(`结论：${summary.judgment.newChainFullyPrimaryInRealPath ? "新链已经完整主导正式运行" : "新链结构已明显进入主链，但还不能说已经完整主导正式运行"}`);
  lines.push("");
  lines.push("## 2. 旧链掺杂结论");
  lines.push("");
  lines.push(`- compiledGenerationTaskPlanPrimaryUsedCount（按兼容依赖可见计数）：${summary.requestedLegacyMixIndicators.compiledGenerationTaskPlanPrimaryUsedCount}/20`);
  lines.push(`- compiledPackContractBundlePrimaryUsedCount（按 obligation sourceRef 计数）：${summary.requestedLegacyMixIndicators.compiledPackContractBundlePrimaryUsedCount}/20`);
  lines.push(`- compiledNodeExecutionProfileBundlePrimaryUsedCount（仅可见 present）：${summary.requestedLegacyMixIndicators.compiledNodeExecutionProfileBundlePrimaryUsedCount}/20`);
  lines.push(`- llmHandoffPrimaryInputUsedCount：${summary.requestedLegacyMixIndicators.llmHandoffPrimaryInputUsedCount}/20`);
  lines.push(`- activeContextLegacyCompatibilityUsedCount：${summary.requestedLegacyMixIndicators.activeContextLegacyCompatibilityUsedCount}/20`);
  lines.push(`- legacyCompatibilityPath=true：${summary.requestedLegacyMixIndicators.legacyCompatibilityPathTrueCount}/20`);
  lines.push(`- usedLegacyFallback=true：${summary.requestedLegacyMixIndicators.usedLegacyFallbackTrueCount}/20`);
  lines.push(`- runtimeExecutionPlanCompatibilityUsed=true：${summary.requestedLegacyMixIndicators.runtimeExecutionPlanCompatibilityUsedCount}/20`);
  lines.push(`- contractRuntimeSnapshotLegacyResidualUsedCount：${summary.requestedLegacyMixIndicators.contractRuntimeSnapshotLegacyResidualUsedCount === null ? "正式返回未直接暴露，无法严格计数" : summary.requestedLegacyMixIndicators.contractRuntimeSnapshotLegacyResidualUsedCount}`);
  lines.push(`- 新旧主来源混用样本：${summary.requestedLegacyMixIndicators.mixedPrimaryAndLegacySamplesCount}/20`);
  lines.push("");
  lines.push(`结论：${summary.judgment.legacyMixStillInCriticalPath ? "旧链仍在关键位置掺杂，主要在 generation task / compiled bundle / active context 兼容读取这一段。" : "旧链关键路径掺杂已基本退出。"}`);
  lines.push("");
  if (summary.evidenceSamples.mixedPrimaryAndLegacySamples.length > 0) {
    lines.push("### 混用样本摘录");
    lines.push("");
    for (const item of summary.evidenceSamples.mixedPrimaryAndLegacySamples) {
      lines.push(`- ${item.requestId} / ${item.inputTheme} / ${item.grade}`);
      lines.push(`  primary=${item.promptContractPrimaryInputSource}`);
      lines.push(`  compiledGenerationTaskPlanCompatibilityUsed=${item.compiledGenerationTaskPlanCompatibilityUsed}`);
      lines.push(`  compiledGenerationTaskPlanUsed=${item.compiledGenerationTaskPlanUsed}`);
      lines.push(`  activeContextLegacyCompatibilityUsed=${item.activeContextLegacyCompatibilityUsed}`);
      lines.push(`  obligationSourceRef=${item.obligationSourceRef}`);
    }
    lines.push("");
  }
  lines.push("## 3. 业务效果结论");
  lines.push("");
  lines.push(`- finalStatus 分布：${JSON.stringify(summary.effectAndStability.finalStatusDistribution)}`);
  lines.push(`- Top finalIssueTypes：${JSON.stringify(summary.effectAndStability.finalIssueTypesTop)}`);
  lines.push(`- missing_required_point：${summary.effectAndStability.missing_required_point}`);
  lines.push(`- parent_group_tone_weak：${summary.effectAndStability.parent_group_tone_weak}`);
  lines.push(`- safety_closure_missing：${summary.effectAndStability.safety_closure_missing}`);
  lines.push(`- prohibited_claim：${summary.effectAndStability.prohibited_claim}`);
  lines.push(`- officialOutputChanged=true：${summary.effectAndStability.officialOutputChangedCount}/20`);
  lines.push(`- weekend/timeWindow 漂移：${summary.effectAndStability.weekendWindowStyleDriftCount}/20`);
  lines.push(`- homeWeekendExpansionStyleDrift：${summary.effectAndStability.homeWeekendExpansionStyleDriftCount}/20`);
  lines.push(`- mondaySeeYouStyleDrift：${summary.effectAndStability.mondaySeeYouStyleDriftCount}/20`);
  lines.push(`- parentHandoffStyleDrift：${summary.effectAndStability.parentHandoffStyleDriftCount}/20`);
  lines.push(`- weeklyRecapStyleDrift：${summary.effectAndStability.weeklyRecapStyleDriftCount}/20`);
  lines.push("");
  lines.push(`结论：${summary.judgment.businessEffectJudgment}`);
  lines.push("");
  lines.push("## 4. 效率 / 成本 / 稳定性结论");
  lines.push("");
  lines.push(`- avgOfficialPromptPayloadLength：${summary.efficiencyAndCost.avgOfficialPromptPayloadLength}`);
  lines.push(`- avgOfficialMessageContentLength：${summary.efficiencyAndCost.avgOfficialMessageContentLength}`);
  lines.push(`- avgOfficialApproximateUserPromptTokens：${summary.efficiencyAndCost.avgOfficialApproximateUserPromptTokens}`);
  lines.push(`- avgOldModelFacingLength：${summary.efficiencyAndCost.avgOldModelFacingLength}`);
  lines.push(`- avgV2PayloadLength：${summary.efficiencyAndCost.avgV2PayloadLength}`);
  lines.push(`- avgV2MessageLength：${summary.efficiencyAndCost.avgV2MessageLength}`);
  lines.push(`- avgV2DiagnosticsLength：${summary.efficiencyAndCost.avgV2DiagnosticsLength}`);
  lines.push(`- avgPayloadToMessageCompressionRatio：${summary.efficiencyAndCost.avgPayloadToMessageCompressionRatio}`);
  lines.push(`- avgMessageDuplicateConstraintCount：${summary.efficiencyAndCost.avgMessageDuplicateConstraintCount}`);
  lines.push(`- diagnostics 泄漏到 model-facing：${summary.efficiencyAndCost.diagnosticsLeakedToModelFacingCount}/20`);
  lines.push(`- messageUsesGenerationObligationsAsPrimary：${summary.efficiencyAndCost.messageUsesGenerationObligationsAsPrimaryCount}/20`);
  lines.push(`- messageUsesWeakBriefPrimary：${summary.efficiencyAndCost.messageUsesWeakBriefPrimaryCount}/20`);
  lines.push(`- repairProviderInvoked：${summary.efficiencyAndCost.repairProviderInvokedCount}/20`);
  lines.push(`- fallbackUsed：${summary.efficiencyAndCost.fallbackUsedCount}/20`);
  lines.push(`- fastReturnApplied：${summary.efficiencyAndCost.fastReturnAppliedCount}/20`);
  lines.push(`- returnedUsableDraftWithDiagnostics：${summary.efficiencyAndCost.returnedUsableDraftWithDiagnosticsCount}/20`);
  lines.push(`- avgPrepareElapsedMs：${summary.efficiencyAndCost.avgPrepareElapsedMs}`);
  lines.push(`- avgChainElapsedMs：${summary.efficiencyAndCost.avgChainElapsedMs}`);
  lines.push(`- avgTotalElapsedMs：${summary.efficiencyAndCost.avgTotalElapsedMs}`);
  lines.push("");
  lines.push("## 5. 下一步建议");
  lines.push("");
  lines.push(`- 现在是否适合继续推进旧链退场：${summary.judgment.suitableToContinueLegacyExitNow ? "可以继续推进" : "不建议直接推进，还要先把关键兼容依赖拆干净"}`);
  lines.push("- 优先建议先补这几块：");
  lines.push("- 先把 first_draft 里的 compiledGenerationTaskPlan / compiledPackContractBundle 兼容依赖从主解释路径里拆掉，并让正式返回能直接暴露 snapshot / runtimeExecutionPlan 主来源 trace。");
  lines.push("- 再处理 activeContext 侧 legacyCompatibilityUsed=true 这一层，因为它说明正式链虽然没走 legacy fallback，但还在背着旧字段兼容读取。");
  lines.push("- 内容效果层面不要误判成已经解决。当前更像结构方向对了，但 obligation 兑现、audience 与 closure 仍然没有达到稳定可交付。");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

async function main() {
  ensureDir(reportDir);
  const healthStatus = await waitForHealth();
  const baselineRaw = readJson(baselineRawPath);
  const rawSamples = [];

  for (let index = 0; index < baselineRaw.length; index += 1) {
    const baselineSample = baselineRaw[index];
    const input = baselineSample.input;

    const prepareStartedAt = Date.now();
    const prepareResponse = await postJson("/api/v0/recommend-and-prepare", input);
    const prepareElapsedMs = Date.now() - prepareStartedAt;
    const prepareBody = prepareResponse.body;
    const handoffId = prepareBody?.prepare_response?.llmHandoffId || null;

    let chainResponse = { statusCode: null, body: null };
    let chainElapsedMs = 0;
    if (prepareResponse.statusCode === 200 && handoffId) {
      const chainPayload = {
        handoffId,
        requestMeta: {
          requestId: prepareBody.prepare_response?.requestId || null,
          sessionId: prepareBody.prepare_response?.sessionId || null,
          traceId: prepareBody.prepare_response?.llmHandoff?.request_meta?.traceId || null
        }
      };
      const chainStartedAt = Date.now();
      chainResponse = await postJson("/api/v0/run-main-chain", chainPayload);
      chainElapsedMs = Date.now() - chainStartedAt;
    }

    const analysis = buildSampleAnalysis(
      {
        input,
        inputTheme: baselineSample.inputTheme,
        expectedTheme: baselineSample.expectedTheme,
        grade: baselineSample.grade
      },
      prepareBody,
      chainResponse.body,
      prepareResponse.statusCode,
      chainResponse.statusCode,
      prepareElapsedMs,
      chainElapsedMs
    );

    rawSamples.push({
      sampleIndex: index,
      requestId: input.requestId,
      inputTheme: baselineSample.inputTheme,
      expectedTheme: baselineSample.expectedTheme,
      grade: baselineSample.grade,
      input,
      prepareStatus: prepareResponse.statusCode,
      prepareElapsedMs,
      prepare: prepareBody,
      chainStatus: chainResponse.statusCode,
      chainElapsedMs,
      chain: chainResponse.body,
      analysis
    });

    process.stdout.write(
      `[task150r] ${index + 1}/${baselineRaw.length} ${analysis.requestId} `
      + `finalStatus=${analysis.outcome.finalStatus} `
      + `themeOk=${analysis.selectedThemeCorrect} `
      + `trV2Primary=${analysis.architecture.modelMessagePrimarySource === "tr_v2_prompt_contract_primary"} `
      + `legacyMix=${analysis.architecture.compiledGenerationTaskPlanCompatibilityUsed || analysis.architecture.activeContextLegacyCompatibilityUsed}\n`
    );
  }

  fs.writeFileSync(rawOutputPath, JSON.stringify(rawSamples, null, 2), "utf8");

  const summary = buildSummary(rawSamples, healthStatus);
  fs.writeFileSync(summaryOutputPath, JSON.stringify(summary, null, 2), "utf8");

  const report = buildReport(summary);
  fs.writeFileSync(reportOutputPath, report, "utf8");

  assertSanitizedArtifact(rawOutputPath);
  assertSanitizedArtifact(summaryOutputPath);
  assertSanitizedArtifact(reportOutputPath);

  console.log(JSON.stringify({
    ok: true,
    apiBase,
    rawOutputPath,
    summaryOutputPath,
    reportOutputPath,
    sampleCount: rawSamples.length
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
