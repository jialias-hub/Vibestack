"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const reportBasename = "task-121r-real-projection-strengthening-validation";
const rawOutputPath = path.join(reportDir, `${reportBasename}.raw.json`);
const summaryOutputPath = path.join(reportDir, `${reportBasename}.summary.json`);
const reportOutputPath = path.join(reportDir, `${reportBasename}.report.md`);
const baselineRawPath = path.join(reportDir, "task-108b-dismissal-1m-required-point-real-validation.raw.json");
const task120SummaryPath = path.join(reportDir, "task-120r-obligation-fulfillment-diagnostic.summary.json");
const task119SummaryPath = path.join(reportDir, "task-119r-real-model-message-contract-validation.summary.json");
const apiBase = process.env.T121_API_BASE || "http://127.0.0.1:4328";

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

const STUDENT_ANCHOR_PATTERNS = [
  /同学们/u,
  /大家/u,
  /放学前/u,
  /今天放学/u,
  /一会儿放学/u,
  /老师/u
];

const PARENT_TRANSFER_PATTERNS = [
  /请家长/u,
  /家长配合/u,
  /家长监督/u,
  /家长提醒/u,
  /爸爸妈妈监督/u,
  /回家后.*家长/u,
  /回家后.*爸爸妈妈/u
];

const SOFT_SAFE_CLOSURE_PATTERNS = [
  /平安.*回家/u,
  /平平安安.*回家/u,
  /安全.*回家/u,
  /安全.*到家/u,
  /路上.*注意安全/u,
  /路上.*小心/u,
  /明天见/u,
  /下周见/u,
  /记住/u
];

const GENERIC_KEYWORDS = new Set([
  "一定",
  "一定要",
  "不要",
  "不能",
  "大家",
  "同学们",
  "老师",
  "家长",
  "大人",
  "可信大人",
  "可信成年人",
  "今天",
  "现在",
  "放学前",
  "放学后",
  "及时",
  "看到",
  "发现",
  "遇到",
  "时候",
  "内容",
  "信息",
  "事情",
  "记住",
  "做到",
  "安全",
  "危险",
  "提醒",
  "动作",
  "同伴",
  "身体",
  "自己"
]);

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

function normalizeText(text) {
  return String(text || "")
    .replace(/\s+/g, "")
    .replace(/[，。！？；：、“”"'‘’（）()【】\[\]{}<>《》—\-_,.?!:;\/\\]/g, "");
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

function splitSentences(text) {
  return String(text || "")
    .split(/[。！？\n]/u)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildKeywordCandidates(text) {
  const matches = String(text || "").match(/[\u4e00-\u9fa5]{2,14}/g) || [];
  return unique(
    matches.filter((item) => item && !GENERIC_KEYWORDS.has(item))
  );
}

function toBigrams(text) {
  const normalized = normalizeText(text);
  const grams = [];
  for (let index = 0; index < normalized.length - 1; index += 1) {
    grams.push(normalized.slice(index, index + 2));
  }
  return unique(grams.filter(Boolean));
}

function computeOverlapRatio(sourceText, targetText) {
  const source = toBigrams(sourceText);
  if (source.length === 0) {
    return 0;
  }
  const targetSet = new Set(toBigrams(targetText));
  const hitCount = source.filter((item) => targetSet.has(item)).length;
  return Number((hitCount / source.length).toFixed(4));
}

function evaluateDraftPresence(draftText, evidenceStrings) {
  const normalizedDraft = normalizeText(draftText);
  const evidence = unique((evidenceStrings || []).filter(Boolean));
  let exactMatch = false;
  let bestOverlapRatio = 0;
  const keywordHits = [];

  for (const item of evidence) {
    const normalizedItem = normalizeText(item);
    if (normalizedItem && normalizedDraft.includes(normalizedItem)) {
      exactMatch = true;
    }
    const overlapRatio = computeOverlapRatio(item, draftText);
    if (overlapRatio > bestOverlapRatio) {
      bestOverlapRatio = overlapRatio;
    }
    for (const keyword of buildKeywordCandidates(item)) {
      if (normalizedDraft.includes(normalizeText(keyword))) {
        keywordHits.push(keyword);
      }
    }
  }

  const dedupedKeywordHits = unique(keywordHits);
  const present = exactMatch
    || dedupedKeywordHits.length >= 2
    || bestOverlapRatio >= 0.3
    || (dedupedKeywordHits.length >= 1 && bestOverlapRatio >= 0.24);

  return {
    present,
    exactMatch,
    bestOverlapRatio,
    keywordHits: dedupedKeywordHits
  };
}

function buildPromptPointMap(promptContract) {
  const generation = promptContract?.generationObligations || {};
  const items = []
    .concat(Array.isArray(generation.requiredCorePoints) ? generation.requiredCorePoints : [])
    .concat(Array.isArray(generation.optionalSupportPoints) ? generation.optionalSupportPoints : []);
  const map = new Map();
  for (const item of items) {
    if (item?.pointId) {
      map.set(item.pointId, item);
    }
  }
  return map;
}

function buildMessagePointMap(modelMessageContract) {
  const generation = modelMessageContract?.modelFacingSections?.generation_obligations || {};
  const items = []
    .concat(Array.isArray(generation.required) ? generation.required : [])
    .concat(Array.isArray(generation.optional) ? generation.optional : []);
  const map = new Map();
  for (const item of items) {
    if (item?.pointId) {
      map.set(item.pointId, item);
    }
  }
  return map;
}

function describeMessageVisibility(promptPoint, messagePoint) {
  const messageEvidence = unique(
    []
      .concat(messagePoint?.coreMeaning || [])
      .concat(Array.isArray(messagePoint?.requiredEvidenceSlots) ? messagePoint.requiredEvidenceSlots : [])
  );
  const promptExpressionHint = promptPoint?.expressionHint || null;
  const promptSemanticLabel = promptPoint?.semanticLabel || null;
  const promptCoreMeaning = promptPoint?.coreMeaning || promptSemanticLabel || null;
  const promptHintExposed = promptExpressionHint
    ? messageEvidence.some((item) => {
      const normalizedItem = normalizeText(item);
      const normalizedHint = normalizeText(promptExpressionHint);
      return normalizedItem.includes(normalizedHint) || normalizedHint.includes(normalizedItem);
    })
    : false;

  return {
    promptSemanticLabel,
    promptExpressionHint,
    promptCoreMeaning,
    messageCoreMeaning: messagePoint?.coreMeaning || null,
    messageRequiredEvidenceSlots: Array.isArray(messagePoint?.requiredEvidenceSlots)
      ? messagePoint.requiredEvidenceSlots.slice()
      : [],
    messageVisible: Boolean(messagePoint),
    messageHasEvidenceSlots: Array.isArray(messagePoint?.requiredEvidenceSlots) && messagePoint.requiredEvidenceSlots.length > 0,
    promptHintExposedInMessage: promptHintExposed,
    messageMayBeIndirect: Boolean(messagePoint && promptExpressionHint && !promptHintExposed)
  };
}

function classifyMissingRequiredPointIssue({
  issue,
  promptPoint,
  messagePoint,
  validationRequiredPointIds,
  draftText
}) {
  const visibility = describeMessageVisibility(promptPoint, messagePoint);
  const evidenceStrings = unique(
    []
      .concat(promptPoint?.semanticLabel || [])
      .concat(promptPoint?.expressionHint || [])
      .concat(messagePoint?.coreMeaning || [])
      .concat(Array.isArray(messagePoint?.requiredEvidenceSlots) ? messagePoint.requiredEvidenceSlots : [])
  );
  const draftPresence = evaluateDraftPresence(draftText, evidenceStrings);
  const validationRequiresPoint = validationRequiredPointIds.includes(issue.linkedPointId);
  const inPromptProjection = Boolean(promptPoint);

  let bucket = "other_runtime_diagnostic_gap";
  let rootCauseType = "other_runtime_diagnostic_gap";

  if (!visibility.messageVisible || !visibility.messageHasEvidenceSlots) {
    bucket = "obligation_shape_or_projection_gap";
    rootCauseType = "message_projection_gap";
  } else if (draftPresence.present) {
    bucket = "draft_present_but_checker_missed";
    rootCauseType = "checker_semantic_match_gap";
  } else if (visibility.messageMayBeIndirect) {
    bucket = "message_present_but_too_indirect";
    rootCauseType = "message_projection_too_indirect";
  } else {
    bucket = "message_visible_but_draft_missing";
    rootCauseType = "model_execution_gap";
  }

  if (!inPromptProjection && validationRequiresPoint) {
    bucket = "obligation_shape_or_projection_gap";
    rootCauseType = "runtime_obligation_protocol_mismatch";
  }

  return {
    issueId: issue.issueId || null,
    issueType: issue.issueType || null,
    linkedPointId: issue.linkedPointId || null,
    summary: issue.summary || null,
    bucket,
    rootCauseLayer: "runtime",
    rootCauseType,
    visibility,
    draftPresence,
    validationRequiresPoint,
    validationDecisionPath: issue.validationClassification?.decisionPath
      || issue.issueRoute?.validationPolicyDecisionPath
      || null,
    evidenceStrings
  };
}

function classifyParentGroupToneWeak({
  issue,
  compareSummary,
  draftText,
  modelMessageContract
}) {
  const projectionSummary = compareSummary?.messageAudienceProjectionSummary || null;
  const strengthened = compareSummary?.messageConstraintStrengthDelta?.audienceProjectionStrengthened === true;
  const hasStudentAnchor = STUDENT_ANCHOR_PATTERNS.some((pattern) => pattern.test(draftText));
  const hasParentTransfer = PARENT_TRANSFER_PATTERNS.some((pattern) => pattern.test(draftText));
  const audienceContract = modelMessageContract?.modelFacingSections?.audience_execution_contract || {};

  let bucket = "audience_projection_still_incomplete";
  let rootCauseType = "audience_projection_still_incomplete";

  if (strengthened && hasParentTransfer) {
    bucket = "message_strengthened_but_model_still_parent_shifted";
    rootCauseType = "model_audience_drift";
  } else if (strengthened && hasStudentAnchor && !hasParentTransfer) {
    bucket = "message_strengthened_but_checker_still_flags";
    rootCauseType = "checker_semantic_or_style_gap";
  } else if (strengthened) {
    bucket = "message_strengthened_but_tone_still_weak";
    rootCauseType = "model_style_execution_gap";
  }

  return {
    issueId: issue.issueId || null,
    issueType: issue.issueType || null,
    summary: issue.summary || null,
    bucket,
    rootCauseLayer: "runtime",
    rootCauseType,
    strengthened,
    projectionSummary,
    audienceExecutionContract: audienceContract,
    hasStudentAnchor,
    hasParentTransfer
  };
}

function classifySafetyClosureMissing({
  issue,
  compareSummary,
  promptContract,
  draftText,
  modelMessageContract
}) {
  const strengthened = compareSummary?.messageConstraintStrengthDelta?.closureProjectionStrengthened === true;
  const closureSummary = compareSummary?.messageClosureProjectionSummary || null;
  const closureSignals = Array.isArray(promptContract?.generationObligations?.closureRequirement?.acceptedSignals)
    ? promptContract.generationObligations.closureRequirement.acceptedSignals.slice()
    : [];
  const lastSentence = splitSentences(draftText).slice(-1)[0] || "";
  const signalExactHit = closureSignals.find((item) => lastSentence.includes(item)) || null;
  const softSignalHit = SOFT_SAFE_CLOSURE_PATTERNS.find((pattern) => pattern.test(lastSentence)) || null;
  const closureExecutionContract = pick(modelMessageContract, "modelFacingSections.generation_boundaries.closureExecutionContract", {});

  let bucket = "draft_really_missing_closure_signal";
  let rootCauseType = "model_missing_closure_signal";

  if (signalExactHit || softSignalHit) {
    bucket = "draft_has_closure_but_checker_not_accepting";
    rootCauseType = "checker_closure_detector_gap";
  } else if (!strengthened) {
    bucket = "closure_projection_still_incomplete";
    rootCauseType = "closure_projection_still_incomplete";
  }

  return {
    issueId: issue.issueId || null,
    issueType: issue.issueType || null,
    summary: issue.summary || null,
    bucket,
    rootCauseLayer: "runtime",
    rootCauseType,
    strengthened,
    closureSummary,
    closureExecutionContract,
    lastSentence,
    signalExactHit,
    softSignalHit: softSignalHit ? String(softSignalHit) : null
  };
}

function buildSampleAnalysis(sample, prepareBody, chainBody, prepareStatus, chainStatus, prepareElapsedMs, chainElapsedMs) {
  const shadowChain = chainBody?.runtimeV2Shadow?.chain || null;
  const compareSummary = shadowChain?.diagnostics?.compareSummary || null;
  const firstDraftNode = shadowChain?.nodeResults?.firstDraft || {};
  const promptContract = firstDraftNode?.promptContract || null;
  const modelMessageContract = firstDraftNode?.modelMessageContract || null;
  const draftText = draftToText(chainBody?.firstDraft?.draft || null);
  const issues = Array.isArray(chainBody?.firstDraft?.draftCheck?.issues)
    ? chainBody.firstDraft.draftCheck.issues
    : [];
  const finalIssueTypes = Array.isArray(chainBody?.deliveryDiagnostics?.finalIssueTypes)
    ? chainBody.deliveryDiagnostics.finalIssueTypes.slice()
    : [];
  const validationRequiredPointIds = Array.isArray(
    pick(shadowChain, "nodeResults.bundleLoad.runtimeExecutionBundleV2.draftCheckCard.validationObligations.requiredPointIds", null)
      || pick(shadowChain, "nodeResults.bundleLoad.runtimeExecutionBundle.draftCheckCard.validationObligations.requiredPointIds", null)
  )
    ? (
      pick(shadowChain, "nodeResults.bundleLoad.runtimeExecutionBundleV2.draftCheckCard.validationObligations.requiredPointIds", null)
      || pick(shadowChain, "nodeResults.bundleLoad.runtimeExecutionBundle.draftCheckCard.validationObligations.requiredPointIds", null)
    ).slice()
    : [];

  const promptPointMap = buildPromptPointMap(promptContract);
  const messagePointMap = buildMessagePointMap(modelMessageContract);
  const modelMessageText = [
    String(modelMessageContract?.systemMessage || ""),
    String(modelMessageContract?.userMessage || "")
  ].join("\n");

  const missingRequiredPointDiagnostics = issues
    .filter((issue) => issue?.issueType === "missing_required_point")
    .map((issue) => classifyMissingRequiredPointIssue({
      issue,
      promptPoint: promptPointMap.get(issue.linkedPointId) || null,
      messagePoint: messagePointMap.get(issue.linkedPointId) || null,
      validationRequiredPointIds,
      draftText
    }));

  const parentGroupToneWeakDiagnostics = issues
    .filter((issue) => issue?.issueType === "parent_group_tone_weak")
    .map((issue) => classifyParentGroupToneWeak({
      issue,
      compareSummary,
      draftText,
      modelMessageContract
    }));

  const safetyClosureDiagnostics = issues
    .filter((issue) => issue?.issueType === "safety_closure_missing")
    .map((issue) => classifySafetyClosureMissing({
      issue,
      compareSummary,
      promptContract,
      draftText,
      modelMessageContract
    }));

  return {
    requestId: sample.input.requestId,
    inputTheme: sample.inputTheme,
    grade: sample.grade,
    prepareStatus,
    chainStatus,
    prepareElapsedMs,
    chainElapsedMs,
    finalStatus: chainBody?.deliveryDiagnostics?.finalStatus || null,
    finalIssueTypes,
    compareSummary,
    runtimeEvidence: {
      runtimeV2ShadowPreparePresent: Boolean(prepareBody?.runtimeV2Shadow?.prepare || prepareBody?.prepare_response?.runtimeV2Shadow?.prepare),
      runtimeV2ShadowChainPresent: Boolean(shadowChain),
      compareSummaryPresent: Boolean(compareSummary),
      v2ModelMessageSummaryPresent: Boolean(compareSummary?.v2ModelMessageSummary),
      policySource: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.policySource", null),
      promptAssemblyExecutionSource: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.promptAssemblyExecutionSource", null),
      legacyCompatibilityPath: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.legacyCompatibilityPath", null),
      usedLegacyFallback: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.usedLegacyFallback", null),
      officialOutputChanged: shadowChain?.officialOutputChanged === true
    },
    messageMetrics: {
      v2PayloadLength: Number(compareSummary?.v2ModelFacingPayloadSummary?.promptPayloadLength || 0),
      v2MessageLength: Number(compareSummary?.v2ModelMessageSummary?.messageLength || 0),
      payloadToMessageCompressionRatio: Number(compareSummary?.v2ModelMessageSummary?.payloadToMessageCompressionRatio || 0),
      payloadDuplicateConstraintCount: Number(compareSummary?.v2ModelFacingPayloadSummary?.duplicateConstraintCount || 0),
      messageDuplicateConstraintCount: Number(compareSummary?.messageDuplicateConstraintCount || compareSummary?.v2ModelMessageSummary?.duplicateConstraintCount || 0),
      messageShorterThanPayload: Number(compareSummary?.v2ModelMessageSummary?.messageLength || 0) < Number(compareSummary?.v2ModelFacingPayloadSummary?.promptPayloadLength || 0),
      messageLongerThanPayload: Number(compareSummary?.v2ModelMessageSummary?.messageLength || 0) > Number(compareSummary?.v2ModelFacingPayloadSummary?.promptPayloadLength || 0),
      diagnosticsLeakedToModelFacing: compareSummary?.diagnosticsLeakedToModelFacing === true,
      messageContainsValidationBoundarySummary: /validationBoundarySummary/u.test(modelMessageText),
      messageContainsPromptMaterialPlan: /promptMaterialPlan/u.test(modelMessageText),
      messageContainsExecutionTrace: /executionTrace/u.test(modelMessageText),
      messageContainsObligationProvenance: /obligationProvenance/u.test(modelMessageText),
      messageContainsCompareSummary: /compareSummary/u.test(modelMessageText),
      messageAudienceProjectionSummaryPresent: Boolean(compareSummary?.messageAudienceProjectionSummary),
      messageClosureProjectionSummaryPresent: Boolean(compareSummary?.messageClosureProjectionSummary),
      messageRequiredObligationStrengthSummaryPresent: Boolean(compareSummary?.messageRequiredObligationStrengthSummary),
      messageConstraintStrengthDelta: compareSummary?.messageConstraintStrengthDelta || null,
      messageAudienceProjectionSummary: compareSummary?.messageAudienceProjectionSummary || null,
      messageClosureProjectionSummary: compareSummary?.messageClosureProjectionSummary || null,
      messageRequiredObligationStrengthSummary: compareSummary?.messageRequiredObligationStrengthSummary || null
    },
    firstDraftEvidence: {
      draft: chainBody?.firstDraft?.draft || null,
      text: draftText,
      issues,
      modelMessageContract
    },
    issueDiagnostics: {
      missingRequiredPointDiagnostics,
      parentGroupToneWeakDiagnostics,
      safetyClosureDiagnostics
    }
  };
}

function buildSummary(rawSamples, healthStatus, task120Summary, task119Summary) {
  const analyses = rawSamples.map((item) => item.analysis);
  const parentGroupToneWeakCount = analyses.filter((item) => item.finalIssueTypes.includes("parent_group_tone_weak")).length;
  const safetyClosureMissingCount = analyses.filter((item) => item.finalIssueTypes.includes("safety_closure_missing")).length;
  const missingRequiredPointCount = analyses.flatMap((item) => item.issueDiagnostics.missingRequiredPointDiagnostics).length;
  const parentGroupToneWeakDiagnostics = analyses.flatMap((item) => item.issueDiagnostics.parentGroupToneWeakDiagnostics);
  const safetyClosureDiagnostics = analyses.flatMap((item) => item.issueDiagnostics.safetyClosureDiagnostics);
  const missingRequiredPointDiagnostics = analyses.flatMap((item) => item.issueDiagnostics.missingRequiredPointDiagnostics);

  const avgV2PayloadLength = average(analyses.map((item) => item.messageMetrics.v2PayloadLength));
  const avgV2MessageLength = average(analyses.map((item) => item.messageMetrics.v2MessageLength));
  const avgPayloadToMessageCompressionRatio = average(analyses.map((item) => item.messageMetrics.payloadToMessageCompressionRatio));
  const avgMessageDuplicateConstraintCount = average(analyses.map((item) => item.messageMetrics.messageDuplicateConstraintCount));

  return {
    generatedAt: new Date().toISOString(),
    apiBase,
    serviceHealth: healthStatus,
    paths: {
      raw: rawOutputPath,
      summary: summaryOutputPath,
      report: reportOutputPath
    },
    baseline: {
      task120: {
        parentGroupToneWeakCount: Number(task120Summary?.issueCounts?.parent_group_tone_weak || 0),
        safetyClosureMissingCount: Number(task120Summary?.issueCounts?.safety_closure_missing || 0),
        missingRequiredPointCount: Number(task120Summary?.issueCounts?.missing_required_point || 0),
        missingRequiredPointBuckets: task120Summary?.missingRequiredPointBuckets || {},
        parentGroupToneWeakBuckets: task120Summary?.parentGroupToneWeakBuckets || {},
        safetyClosureMissingBuckets: task120Summary?.safetyClosureMissingBuckets || {}
      },
      task119: {
        avgV2PayloadLength: Number(task119Summary?.lengthDistribution?.avgV2PayloadLength || 0),
        avgV2MessageLength: Number(task119Summary?.lengthDistribution?.avgV2MessageLength || 0),
        avgPayloadToMessageCompressionRatio: Number(task119Summary?.lengthDistribution?.avgPayloadToMessageCompressionRatio || 0),
        avgMessageDuplicateConstraintCount: Number(task119Summary?.duplicateConstraints?.avgMessageDuplicateConstraintCount || 0)
      }
    },
    issueCounts: {
      finalIssueTypes: countBy(analyses.flatMap((item) => item.finalIssueTypes), (item) => item),
      parentGroupToneWeakCount,
      safetyClosureMissingCount,
      missingRequiredPointCount
    },
    deltasVsTask120: {
      parentGroupToneWeakDelta: parentGroupToneWeakCount - Number(task120Summary?.issueCounts?.parent_group_tone_weak || 0),
      safetyClosureMissingDelta: safetyClosureMissingCount - Number(task120Summary?.issueCounts?.safety_closure_missing || 0),
      missingRequiredPointDelta: missingRequiredPointCount - Number(task120Summary?.issueCounts?.missing_required_point || 0)
    },
    remainingBuckets: {
      parentGroupToneWeakRemainingBuckets: countBy(parentGroupToneWeakDiagnostics, (item) => item.bucket),
      safetyClosureRemainingBuckets: countBy(safetyClosureDiagnostics, (item) => item.bucket),
      missingRequiredPointBuckets: countBy(missingRequiredPointDiagnostics, (item) => item.bucket)
    },
    messageMetrics: {
      v2ModelMessageSummaryPresentCount: analyses.filter((item) => item.messageMetrics.v2MessageLength > 0).length,
      avgV2PayloadLength,
      avgV2MessageLength,
      avgPayloadToMessageCompressionRatio,
      avgMessageDuplicateConstraintCount,
      messageShorterThanPayloadCount: analyses.filter((item) => item.messageMetrics.messageShorterThanPayload).length,
      messageLongerThanPayloadCount: analyses.filter((item) => item.messageMetrics.messageLongerThanPayload).length,
      messageDuplicateHigherThanPayloadCount: analyses.filter(
        (item) => item.messageMetrics.messageDuplicateConstraintCount > item.messageMetrics.payloadDuplicateConstraintCount
      ).length,
      deltaVsTask119: {
        avgV2PayloadLength: Number((avgV2PayloadLength - Number(task119Summary?.lengthDistribution?.avgV2PayloadLength || 0)).toFixed(4)),
        avgV2MessageLength: Number((avgV2MessageLength - Number(task119Summary?.lengthDistribution?.avgV2MessageLength || 0)).toFixed(4)),
        avgPayloadToMessageCompressionRatio: Number((avgPayloadToMessageCompressionRatio - Number(task119Summary?.lengthDistribution?.avgPayloadToMessageCompressionRatio || 0)).toFixed(4)),
        avgMessageDuplicateConstraintCount: Number((avgMessageDuplicateConstraintCount - Number(task119Summary?.duplicateConstraints?.avgMessageDuplicateConstraintCount || 0)).toFixed(4))
      }
    },
    diagnosticsLeak: {
      diagnosticsLeakedToModelFacingCount: analyses.filter((item) => item.messageMetrics.diagnosticsLeakedToModelFacing).length,
      messageContainsValidationBoundarySummaryCount: analyses.filter((item) => item.messageMetrics.messageContainsValidationBoundarySummary).length,
      messageContainsPromptMaterialPlanCount: analyses.filter((item) => item.messageMetrics.messageContainsPromptMaterialPlan).length,
      messageContainsExecutionTraceCount: analyses.filter((item) => item.messageMetrics.messageContainsExecutionTrace).length,
      messageContainsObligationProvenanceCount: analyses.filter((item) => item.messageMetrics.messageContainsObligationProvenance).length,
      messageContainsCompareSummaryCount: analyses.filter((item) => item.messageMetrics.messageContainsCompareSummary).length
    },
    chainStability: {
      officialOutputChangedTrue: analyses.filter((item) => item.runtimeEvidence.officialOutputChanged).length,
      promptAssemblyExecutionSourcePackPolicy: analyses.filter((item) => item.runtimeEvidence.promptAssemblyExecutionSource === "pack_policy").length,
      legacyCompatibilityPathTrue: analyses.filter((item) => item.runtimeEvidence.legacyCompatibilityPath === true).length,
      usedLegacyFallbackTrue: analyses.filter((item) => item.runtimeEvidence.usedLegacyFallback === true).length
    },
    projectionCoverage: {
      messageAudienceProjectionSummaryPresentCount: analyses.filter((item) => item.messageMetrics.messageAudienceProjectionSummaryPresent).length,
      messageClosureProjectionSummaryPresentCount: analyses.filter((item) => item.messageMetrics.messageClosureProjectionSummaryPresent).length,
      messageRequiredObligationStrengthSummaryPresentCount: analyses.filter((item) => item.messageMetrics.messageRequiredObligationStrengthSummaryPresent).length,
      messageConstraintStrengthDelta: {
        audienceProjectionStrengthenedTrueCount: analyses.filter((item) => item.messageMetrics.messageConstraintStrengthDelta?.audienceProjectionStrengthened === true).length,
        closureProjectionStrengthenedTrueCount: analyses.filter((item) => item.messageMetrics.messageConstraintStrengthDelta?.closureProjectionStrengthened === true).length,
        obligationProjectionStrengthenedTrueCount: analyses.filter((item) => item.messageMetrics.messageConstraintStrengthDelta?.obligationProjectionStrengthened === true).length
      }
    },
    verdict: {
      audienceProjectionStrengtheningEffective:
        parentGroupToneWeakCount < Number(task120Summary?.issueCounts?.parent_group_tone_weak || 0),
      closureProjectionStrengtheningEffective:
        safetyClosureMissingCount < Number(task120Summary?.issueCounts?.safety_closure_missing || 0),
      audienceClosureStrengtheningEffective:
        parentGroupToneWeakCount < Number(task120Summary?.issueCounts?.parent_group_tone_weak || 0)
        && safetyClosureMissingCount < Number(task120Summary?.issueCounts?.safety_closure_missing || 0),
      messageStillLightweight:
        analyses.filter((item) => item.messageMetrics.messageLongerThanPayload).length === 0
        && analyses.filter((item) => item.messageMetrics.messageDuplicateConstraintCount > item.messageMetrics.payloadDuplicateConstraintCount).length === 0,
      diagnosticsStillZeroLeak:
        analyses.filter((item) => item.messageMetrics.diagnosticsLeakedToModelFacing).length === 0
        && analyses.filter((item) => item.messageMetrics.messageContainsValidationBoundarySummary).length === 0
        && analyses.filter((item) => item.messageMetrics.messageContainsPromptMaterialPlan).length === 0
        && analyses.filter((item) => item.messageMetrics.messageContainsExecutionTrace).length === 0
        && analyses.filter((item) => item.messageMetrics.messageContainsObligationProvenance).length === 0
        && analyses.filter((item) => item.messageMetrics.messageContainsCompareSummary).length === 0,
      officialOutputChangedZero: analyses.filter((item) => item.runtimeEvidence.officialOutputChanged).length === 0,
      qualitySolved: false
    },
    evidenceSamples: {
      parentGroupToneWeak: parentGroupToneWeakDiagnostics.slice(0, 3).map((item) => {
        const sample = analyses.find((entry) => entry.requestId === rawSamples.find((row) =>
          row.analysis.issueDiagnostics.parentGroupToneWeakDiagnostics.includes(item)
        )?.analysis.requestId);
        return {
          requestId: sample?.requestId || null,
          inputTheme: sample?.inputTheme || null,
          grade: sample?.grade || null,
          bucket: item.bucket,
          audienceExecutionContract: item.audienceExecutionContract,
          projectionSummary: item.projectionSummary,
          draftSnippet: sample?.firstDraftEvidence?.text?.slice(0, 260) || ""
        };
      }),
      safetyClosureMissing: safetyClosureDiagnostics.slice(0, 3).map((item) => {
        const sample = analyses.find((entry) => entry.requestId === rawSamples.find((row) =>
          row.analysis.issueDiagnostics.safetyClosureDiagnostics.includes(item)
        )?.analysis.requestId);
        return {
          requestId: sample?.requestId || null,
          inputTheme: sample?.inputTheme || null,
          grade: sample?.grade || null,
          bucket: item.bucket,
          closureExecutionContract: item.closureExecutionContract,
          projectionSummary: item.closureSummary,
          lastSentence: item.lastSentence
        };
      })
    }
  };
}

function buildReport(rawSamples, summary) {
  const lines = [];
  lines.push("# Task 121R real：projection strengthening 真实正式入口复验");
  lines.push("");
  lines.push(`- 运行时间：${summary.generatedAt}`);
  lines.push(`- 入口：POST ${apiBase}/api/v0/recommend-and-prepare + POST ${apiBase}/api/v0/run-main-chain`);
  lines.push("- 样本：沿用 task_108B 的 20 条 dismissal_1m 正式入口样本");
  lines.push("- 口径：不改代码、不改 Pack、不改 checker、不改 repair，只做真实 API 复验。");
  lines.push("");
  lines.push("## 1. projection strengthening 是否进入真实入口");
  lines.push("");
  lines.push(`- messageAudienceProjectionSummaryPresentCount：${summary.projectionCoverage.messageAudienceProjectionSummaryPresentCount}/20`);
  lines.push(`- messageClosureProjectionSummaryPresentCount：${summary.projectionCoverage.messageClosureProjectionSummaryPresentCount}/20`);
  lines.push(`- messageRequiredObligationStrengthSummaryPresentCount：${summary.projectionCoverage.messageRequiredObligationStrengthSummaryPresentCount}/20`);
  lines.push(`- audienceProjectionStrengthenedTrueCount：${summary.projectionCoverage.messageConstraintStrengthDelta.audienceProjectionStrengthenedTrueCount}/20`);
  lines.push(`- closureProjectionStrengthenedTrueCount：${summary.projectionCoverage.messageConstraintStrengthDelta.closureProjectionStrengthenedTrueCount}/20`);
  lines.push(`- obligationProjectionStrengthenedTrueCount：${summary.projectionCoverage.messageConstraintStrengthDelta.obligationProjectionStrengthenedTrueCount}/20`);
  lines.push("");
  lines.push("## 2. parent_group_tone_weak 是否下降");
  lines.push("");
  lines.push(`- task_120R：${summary.baseline.task120.parentGroupToneWeakCount}`);
  lines.push(`- task_121R：${summary.issueCounts.parentGroupToneWeakCount}`);
  lines.push(`- 变化量：${summary.deltasVsTask120.parentGroupToneWeakDelta}`);
  for (const [bucket, count] of Object.entries(summary.remainingBuckets.parentGroupToneWeakRemainingBuckets)) {
    lines.push(`- ${bucket}：${count}`);
  }
  lines.push("");
  lines.push("### 证据样本");
  lines.push("");
  for (const item of summary.evidenceSamples.parentGroupToneWeak) {
    lines.push(`- ${item.requestId} / ${item.inputTheme} / ${item.grade} / bucket=${item.bucket}`);
    lines.push(`  audienceExecutionContract=${JSON.stringify(item.audienceExecutionContract)}`);
    lines.push(`  projectionSummary=${JSON.stringify(item.projectionSummary)}`);
    lines.push(`  draft=${item.draftSnippet}`);
  }
  lines.push("");
  lines.push("## 3. safety_closure_missing 是否下降");
  lines.push("");
  lines.push(`- task_120R：${summary.baseline.task120.safetyClosureMissingCount}`);
  lines.push(`- task_121R：${summary.issueCounts.safetyClosureMissingCount}`);
  lines.push(`- 变化量：${summary.deltasVsTask120.safetyClosureMissingDelta}`);
  for (const [bucket, count] of Object.entries(summary.remainingBuckets.safetyClosureRemainingBuckets)) {
    lines.push(`- ${bucket}：${count}`);
  }
  lines.push("");
  lines.push("### 证据样本");
  lines.push("");
  for (const item of summary.evidenceSamples.safetyClosureMissing) {
    lines.push(`- ${item.requestId} / ${item.inputTheme} / ${item.grade} / bucket=${item.bucket}`);
    lines.push(`  closureExecutionContract=${JSON.stringify(item.closureExecutionContract)}`);
    lines.push(`  projectionSummary=${JSON.stringify(item.projectionSummary)}`);
    lines.push(`  lastSentence=${item.lastSentence}`);
  }
  lines.push("");
  lines.push("## 4. missing_required_point 连带观察");
  lines.push("");
  lines.push(`- task_120R：${summary.baseline.task120.missingRequiredPointCount}`);
  lines.push(`- task_121R：${summary.issueCounts.missingRequiredPointCount}`);
  lines.push(`- 变化量：${summary.deltasVsTask120.missingRequiredPointDelta}`);
  for (const [bucket, count] of Object.entries(summary.remainingBuckets.missingRequiredPointBuckets)) {
    lines.push(`- ${bucket}：${count}`);
  }
  lines.push("");
  lines.push("## 5. message 长度与重复度");
  lines.push("");
  lines.push(`- avgV2PayloadLength：${summary.messageMetrics.avgV2PayloadLength}（task_119R 基线 ${summary.baseline.task119.avgV2PayloadLength}）`);
  lines.push(`- avgV2MessageLength：${summary.messageMetrics.avgV2MessageLength}（task_119R 基线 ${summary.baseline.task119.avgV2MessageLength}）`);
  lines.push(`- avgPayloadToMessageCompressionRatio：${summary.messageMetrics.avgPayloadToMessageCompressionRatio}（task_119R 基线 ${summary.baseline.task119.avgPayloadToMessageCompressionRatio}）`);
  lines.push(`- avgMessageDuplicateConstraintCount：${summary.messageMetrics.avgMessageDuplicateConstraintCount}（task_119R 基线 ${summary.baseline.task119.avgMessageDuplicateConstraintCount}）`);
  lines.push(`- messageShorterThanPayloadCount：${summary.messageMetrics.messageShorterThanPayloadCount}/20`);
  lines.push(`- messageLongerThanPayloadCount：${summary.messageMetrics.messageLongerThanPayloadCount}/20`);
  lines.push(`- messageDuplicateHigherThanPayloadCount：${summary.messageMetrics.messageDuplicateHigherThanPayloadCount}/20`);
  lines.push("");
  lines.push("## 6. diagnostics 泄漏与主链稳定性");
  lines.push("");
  lines.push(`- diagnosticsLeakedToModelFacingCount：${summary.diagnosticsLeak.diagnosticsLeakedToModelFacingCount}/20`);
  lines.push(`- messageContainsValidationBoundarySummaryCount：${summary.diagnosticsLeak.messageContainsValidationBoundarySummaryCount}/20`);
  lines.push(`- messageContainsPromptMaterialPlanCount：${summary.diagnosticsLeak.messageContainsPromptMaterialPlanCount}/20`);
  lines.push(`- messageContainsExecutionTraceCount：${summary.diagnosticsLeak.messageContainsExecutionTraceCount}/20`);
  lines.push(`- messageContainsObligationProvenanceCount：${summary.diagnosticsLeak.messageContainsObligationProvenanceCount}/20`);
  lines.push(`- messageContainsCompareSummaryCount：${summary.diagnosticsLeak.messageContainsCompareSummaryCount}/20`);
  lines.push(`- officialOutputChangedTrue：${summary.chainStability.officialOutputChangedTrue}/20`);
  lines.push(`- promptAssemblyExecutionSourcePackPolicy：${summary.chainStability.promptAssemblyExecutionSourcePackPolicy}/20`);
  lines.push(`- legacyCompatibilityPathTrue：${summary.chainStability.legacyCompatibilityPathTrue}/20`);
  lines.push(`- usedLegacyFallbackTrue：${summary.chainStability.usedLegacyFallbackTrue}/20`);
  lines.push("");
  lines.push("## 7. 结论");
  lines.push("");
  lines.push(`1. parent_group_tone_weak 是否明显下降：${summary.issueCounts.parentGroupToneWeakCount < summary.baseline.task120.parentGroupToneWeakCount ? "是" : "否"}`);
  lines.push(`2. safety_closure_missing 是否明显下降：${summary.issueCounts.safetyClosureMissingCount < summary.baseline.task120.safetyClosureMissingCount ? "是" : "否"}`);
  lines.push(`3. missing_required_point 是否有连带改善：${summary.issueCounts.missingRequiredPointCount < summary.baseline.task120.missingRequiredPointCount ? "有" : "没有明显变化"}`);
  lines.push(`4. strengthening 后 message 是否仍保持轻量、低重复：${summary.verdict.messageStillLightweight ? "是" : "否"}`);
  lines.push(`5. diagnostics 是否仍然零泄漏：${summary.verdict.diagnosticsStillZeroLeak ? "是" : "否"}`);
  lines.push(`6. officialOutputChanged = 0 是否仍成立：${summary.verdict.officialOutputChangedZero ? "是" : "否"}`);
  lines.push(`7. audience projection strengthening 是否在真实入口有效：${summary.verdict.audienceProjectionStrengtheningEffective ? "支持" : "不支持"}`);
  lines.push(`8. closure projection strengthening 是否在真实入口有效：${summary.verdict.closureProjectionStrengtheningEffective ? "支持" : "不支持"}`);
  lines.push(`9. 这轮是否支持“audience / closure projection strengthening 在真实入口整体有效”：${summary.verdict.audienceClosureStrengtheningEffective ? "支持" : "不支持"}`);
  lines.push(`10. 这轮是否支持“交付质量已经解决”：${summary.verdict.qualitySolved ? "支持" : "不支持"}`);
  lines.push("");
  return `${lines.join("\n")}\n`;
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

async function main() {
  ensureDir(reportDir);
  const healthStatus = await waitForHealth();
  const baselineRaw = readJson(baselineRawPath);
  const task120Summary = readJson(task120SummaryPath);
  const task119Summary = readJson(task119SummaryPath);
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
      const runPayload = {
        handoffId,
        requestMeta: {
          requestId: prepareBody.prepare_response?.requestId || null,
          sessionId: prepareBody.prepare_response?.sessionId || null,
          traceId: prepareBody.prepare_response?.llmHandoff?.request_meta?.traceId || null
        }
      };
      const chainStartedAt = Date.now();
      chainResponse = await postJson("/api/v0/run-main-chain", runPayload);
      chainElapsedMs = Date.now() - chainStartedAt;
    }

    const analysis = buildSampleAnalysis(
      {
        input,
        inputTheme: baselineSample.inputTheme,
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

    process.stderr.write(
      `[task121r] ${index + 1}/${baselineRaw.length} ${analysis.requestId} finalStatus=${analysis.finalStatus} parent=${analysis.finalIssueTypes.includes("parent_group_tone_weak")} closure=${analysis.finalIssueTypes.includes("safety_closure_missing")} missing=${analysis.issueDiagnostics.missingRequiredPointDiagnostics.length} audienceStrength=${analysis.messageMetrics.messageConstraintStrengthDelta?.audienceProjectionStrengthened === true} closureStrength=${analysis.messageMetrics.messageConstraintStrengthDelta?.closureProjectionStrengthened === true}\n`
    );
  }

  const summary = buildSummary(rawSamples, healthStatus, task120Summary, task119Summary);
  const report = buildReport(rawSamples, summary);

  fs.writeFileSync(rawOutputPath, `${JSON.stringify(rawSamples, null, 2)}\n`, "utf8");
  fs.writeFileSync(summaryOutputPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  fs.writeFileSync(reportOutputPath, report, "utf8");

  assertSanitizedArtifact(rawOutputPath);
  assertSanitizedArtifact(summaryOutputPath);
  assertSanitizedArtifact(reportOutputPath);

  process.stdout.write(
    `${JSON.stringify(
      {
        reportBasename,
        paths: {
          raw: rawOutputPath,
          summary: summaryOutputPath,
          report: reportOutputPath
        },
        issueCounts: summary.issueCounts,
        deltasVsTask120: summary.deltasVsTask120,
        messageMetrics: summary.messageMetrics,
        diagnosticsLeak: summary.diagnosticsLeak,
        projectionCoverage: summary.projectionCoverage,
        verdict: summary.verdict
      },
      null,
      2
    )}\n`
  );
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
