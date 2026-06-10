"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const reportBasename = "task-122c-real-checker-semantic-assist-validation";
const rawOutputPath = path.join(reportDir, `${reportBasename}.raw.json`);
const summaryOutputPath = path.join(reportDir, `${reportBasename}.summary.json`);
const reportOutputPath = path.join(reportDir, `${reportBasename}.report.md`);
const baselineRawPath = path.join(reportDir, "task-108b-dismissal-1m-required-point-real-validation.raw.json");
const task120SummaryPath = path.join(reportDir, "task-120r-obligation-fulfillment-diagnostic.summary.json");
const apiBase = process.env.T122_API_BASE || "http://127.0.0.1:4330";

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

const CONFLICT_RISK_FLAGS = new Set([
  "prohibited_claim_conflict",
  "theme_conflict",
  "fact_conflict",
  "unsafe_action",
  "quality_gate_conflict"
]);

const SOFT_SAFE_CLOSURE_PATTERNS = [
  /平安.*回家/u,
  /平平安安.*回家/u,
  /平安.*到家/u,
  /平平安安.*到家/u,
  /安全.*回家/u,
  /安全.*到家/u,
  /路上.*小心/u,
  /回家路上.*注意/u,
  /把这几步记住/u,
  /按刚才说的做/u,
  /保护好自己/u,
  /照着做/u,
  /明天见/u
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

function buildKeywordCandidates(text) {
  const matches = String(text || "").match(/[\u4e00-\u9fa5]{2,14}/g) || [];
  return unique(matches.filter((item) => item && !GENERIC_KEYWORDS.has(item)));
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
  draftText,
  semanticAssistDecision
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
    rootCauseType,
    validationDecisionPath: issue.validationClassification?.decisionPath
      || issue.issueRoute?.validationPolicyDecisionPath
      || null,
    visibility,
    draftPresence,
    validationRequiresPoint,
    semanticAssistOutcome: issue.semanticAssistOutcome || semanticAssistDecision?.semanticOutcome || null,
    semanticAssistSource: semanticAssistDecision?.semanticAssistSource || null,
    localFallbackUsed: semanticAssistDecision?.localFallbackUsed === true,
    conflictRiskFlags: Array.isArray(semanticAssistDecision?.riskFlags) ? semanticAssistDecision.riskFlags.slice() : [],
    evidenceStrings
  };
}

function classifySafetyClosure({
  finalIssueTypes,
  promptContract,
  draftText
}) {
  const closureSignals = Array.isArray(promptContract?.generationObligations?.closureRequirement?.acceptedSignals)
    ? promptContract.generationObligations.closureRequirement.acceptedSignals.slice()
    : [];
  const lastSentence = splitSentences(draftText).slice(-1)[0] || "";
  const signalExactHit = closureSignals.find((item) => lastSentence.includes(item)) || null;
  const softSignalHit = SOFT_SAFE_CLOSURE_PATTERNS.find((pattern) => pattern.test(lastSentence)) || null;
  const hasClosureIssue = finalIssueTypes.includes("safety_closure_missing");

  let bucket = "no_closure_issue";
  if (hasClosureIssue && (signalExactHit || softSignalHit)) {
    bucket = "draft_has_closure_but_checker_not_accepting";
  } else if (hasClosureIssue) {
    bucket = "draft_really_missing_closure_signal";
  } else if (!signalExactHit && !softSignalHit) {
    bucket = "closure_possible_false_pass";
  }

  return {
    hasClosureIssue,
    bucket,
    closureSignals,
    lastSentence,
    signalExactHit,
    softSignalHit: softSignalHit ? String(softSignalHit) : null
  };
}

function buildSuspiciousSemanticPass({
  decision,
  promptPointMap,
  messagePointMap,
  draftText
}) {
  if (!decision || decision.invoked !== true || decision.semanticOutcome !== "semantic_assisted_pass") {
    return null;
  }

  const pointId = decision.requiredPointId || null;
  const promptPoint = pointId ? promptPointMap.get(pointId) || null : null;
  const messagePoint = pointId ? messagePointMap.get(pointId) || null : null;
  const evidenceStrings = unique(
    []
      .concat(promptPoint?.semanticLabel || [])
      .concat(promptPoint?.expressionHint || [])
      .concat(promptPoint?.coreMeaning || [])
      .concat(messagePoint?.coreMeaning || [])
      .concat(Array.isArray(messagePoint?.requiredEvidenceSlots) ? messagePoint.requiredEvidenceSlots : [])
      .concat(Array.isArray(decision?.assistRequest?.semanticEvidenceSlots) ? decision.assistRequest.semanticEvidenceSlots : [])
      .concat(Array.isArray(decision?.semanticAtoms) ? decision.semanticAtoms : [])
  );
  const draftPresence = evaluateDraftPresence(draftText, evidenceStrings);
  const riskFlags = Array.isArray(decision.riskFlags) ? decision.riskFlags.slice() : [];
  const suspiciousReasons = [];

  if (
    !draftPresence.present
    && (!decision.evidenceSpan || String(decision.evidenceSpan).trim().length === 0)
    && (!Array.isArray(decision.matchedAtoms) || decision.matchedAtoms.length === 0)
  ) {
    suspiciousReasons.push("required_point_missing_but_semantic_pass");
  }
  if (riskFlags.some((flag) => CONFLICT_RISK_FLAGS.has(flag))) {
    suspiciousReasons.push("semantic_pass_with_conflict_risk");
  }

  if (suspiciousReasons.length === 0) {
    return null;
  }

  return {
    requiredPointId: pointId,
    semanticAssistSource: decision.semanticAssistSource || null,
    localFallbackUsed: decision.localFallbackUsed === true,
    evidenceSpan: decision.evidenceSpan || "",
    draftPresence,
    riskFlags,
    suspiciousReasons
  };
}

function buildSampleAnalysis(sample, prepareBody, chainBody, prepareStatus, chainStatus, prepareElapsedMs, chainElapsedMs) {
  const shadowChain = chainBody?.runtimeV2Shadow?.chain || null;
  const bundle = shadowChain?.nodeResults?.bundleLoad?.runtimeExecutionBundleV2
    || shadowChain?.nodeResults?.bundleLoad?.runtimeExecutionBundle
    || null;
  const firstDraftNode = shadowChain?.nodeResults?.firstDraft || {};
  const promptContract = firstDraftNode?.promptContract || null;
  const modelMessageContract = firstDraftNode?.modelMessageContract || null;
  const compareSummary = shadowChain?.diagnostics?.compareSummary || null;
  const draftCheck = chainBody?.firstDraft?.draftCheck || {};
  const firstDraft = chainBody?.firstDraft?.draft || null;
  const firstDraftText = draftToText(firstDraft);
  const issues = Array.isArray(draftCheck?.issues) ? draftCheck.issues : [];
  const semanticAssist = Array.isArray(draftCheck?.semanticAssist) ? draftCheck.semanticAssist : [];
  const semanticAssistMap = new Map(
    semanticAssist
      .filter((item) => item?.requiredPointId)
      .map((item) => [item.requiredPointId, item])
  );
  const finalIssueTypes = Array.isArray(chainBody?.deliveryDiagnostics?.finalIssueTypes)
    ? chainBody.deliveryDiagnostics.finalIssueTypes.slice()
    : [];
  const validationRequiredPointIds = Array.isArray(bundle?.draftCheckCard?.validationObligations?.requiredPointIds)
    ? bundle.draftCheckCard.validationObligations.requiredPointIds.slice()
    : [];
  const promptPointMap = buildPromptPointMap(promptContract);
  const messagePointMap = buildMessagePointMap(modelMessageContract);

  const missingRequiredPointDiagnostics = issues
    .filter((issue) => issue?.issueType === "missing_required_point")
    .map((issue) => classifyMissingRequiredPointIssue({
      issue,
      promptPoint: promptPointMap.get(issue.linkedPointId) || null,
      messagePoint: messagePointMap.get(issue.linkedPointId) || null,
      validationRequiredPointIds,
      draftText: firstDraftText,
      semanticAssistDecision: semanticAssistMap.get(issue.linkedPointId) || null
    }));

  const closureDiagnostics = classifySafetyClosure({
    finalIssueTypes,
    promptContract,
    draftText: firstDraftText
  });

  const suspiciousSemanticPasses = semanticAssist
    .map((decision) => buildSuspiciousSemanticPass({
      decision,
      promptPointMap,
      messagePointMap,
      draftText: firstDraftText
    }))
    .filter(Boolean);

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
    runtimeEvidence: {
      runtimeV2ShadowPreparePresent: Boolean(prepareBody?.runtimeV2Shadow?.prepare || prepareBody?.prepare_response?.runtimeV2Shadow?.prepare),
      runtimeV2ShadowChainPresent: Boolean(shadowChain),
      compareSummaryPresent: Boolean(compareSummary),
      policySource: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.policySource", null),
      promptAssemblyExecutionSource: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.promptAssemblyExecutionSource", null),
      legacyCompatibilityPath: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.legacyCompatibilityPath", null),
      usedLegacyFallback: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.usedLegacyFallback", null),
      officialOutputChanged: shadowChain?.officialOutputChanged === true
    },
    firstDraftEvidence: {
      draft: firstDraft,
      text: firstDraftText,
      issues,
      semanticAssist,
      semanticAssistDiagnostics: draftCheck?.semanticAssistDiagnostics || null
    },
    issueDiagnostics: {
      missingRequiredPointDiagnostics,
      closureDiagnostics,
      prohibitedClaimIssues: issues.filter((issue) => issue?.issueType === "prohibited_claim"),
      suspiciousSemanticPasses
    }
  };
}

function buildSummary(rawSamples, healthStatus, task120Summary) {
  const analyses = rawSamples.map((item) => item.analysis);
  const allIssues = analyses.flatMap((item) => item.firstDraftEvidence.issues || []);
  const allSemanticAssist = analyses.flatMap((item) => item.firstDraftEvidence.semanticAssist || []);
  const missingRequiredPointDiagnostics = analyses.flatMap((item) => item.issueDiagnostics.missingRequiredPointDiagnostics);
  const closureDiagnostics = analyses.map((item) => item.issueDiagnostics.closureDiagnostics);
  const suspiciousSemanticPasses = analyses.flatMap((item) => item.issueDiagnostics.suspiciousSemanticPasses || []);

  const invokedSemanticAssist = allSemanticAssist.filter((item) => item?.invoked === true);
  const semanticAssistPasses = invokedSemanticAssist.filter((item) => item.semanticOutcome === "semantic_assisted_pass");
  const semanticAssistUncertain = invokedSemanticAssist.filter((item) => item.semanticOutcome === "semantic_uncertain_repair_hint");
  const semanticAssistNoMatch = invokedSemanticAssist.filter((item) => item.semanticOutcome === "semantic_no_match");
  const skipReasons = countBy(
    allSemanticAssist.filter((item) => item?.skipReason),
    (item) => item.skipReason
  );
  const suspiciousRiskPasses = semanticAssistPasses.filter((item) =>
    Array.isArray(item.riskFlags) && item.riskFlags.some((flag) => CONFLICT_RISK_FLAGS.has(flag))
  );
  const suspiciousClosurePasses = closureDiagnostics.filter((item) => item.bucket === "closure_possible_false_pass");
  const suspiciousSemanticPassSamples = analyses.filter((item) => item.issueDiagnostics.suspiciousSemanticPasses.length > 0);
  const semanticPassSamples = analyses.filter((item) =>
    (item.firstDraftEvidence.semanticAssist || []).some((decision) => decision?.invoked === true && decision.semanticOutcome === "semantic_assisted_pass")
  );

  const summary = {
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
        draftPresentButCheckerMissedCount: Number(task120Summary?.draftPresentButCheckerMissedCount || 0),
        missingRequiredPointCount: Number(task120Summary?.issueCounts?.missing_required_point || 0),
        safetyClosureMissingCount: Number(task120Summary?.issueCounts?.safety_closure_missing || 0),
        draftHasClosureButCheckerNotAcceptingCount: Number(task120Summary?.safetyClosureMissingBuckets?.draft_has_closure_but_checker_not_accepting || 0)
      }
    },
    architecture: {
      sampleCount: analyses.length,
      runtimeV2ShadowPreparePresentCount: analyses.filter((item) => item.runtimeEvidence.runtimeV2ShadowPreparePresent).length,
      runtimeV2ShadowChainPresentCount: analyses.filter((item) => item.runtimeEvidence.runtimeV2ShadowChainPresent).length,
      compareSummaryPresentCount: analyses.filter((item) => item.runtimeEvidence.compareSummaryPresent).length,
      policySourcePackPolicyCount: analyses.filter((item) => item.runtimeEvidence.policySource === "pack_policy").length,
      promptAssemblyExecutionSourcePackPolicyCount: analyses.filter((item) => item.runtimeEvidence.promptAssemblyExecutionSource === "pack_policy").length,
      legacyCompatibilityPathTrueCount: analyses.filter((item) => item.runtimeEvidence.legacyCompatibilityPath === true).length,
      usedLegacyFallbackTrueCount: analyses.filter((item) => item.runtimeEvidence.usedLegacyFallback === true).length,
      officialOutputChangedTrueCount: analyses.filter((item) => item.runtimeEvidence.officialOutputChanged === true).length
    },
    issueCounts: {
      finalIssueTypes: countBy(analyses.flatMap((item) => item.finalIssueTypes), (item) => item),
      missingRequiredPointCount: missingRequiredPointDiagnostics.length,
      safetyClosureMissingCount: closureDiagnostics.filter((item) => item.hasClosureIssue).length,
      draftHasClosureButCheckerNotAcceptingCount: closureDiagnostics.filter((item) => item.bucket === "draft_has_closure_but_checker_not_accepting").length,
      draftReallyMissingClosureSignalCount: closureDiagnostics.filter((item) => item.bucket === "draft_really_missing_closure_signal").length,
      prohibitedClaimCount: allIssues.filter((item) => item?.issueType === "prohibited_claim").length
    },
    deltasVsTask120: {
      draftPresentButCheckerMissedDelta: missingRequiredPointDiagnostics.filter((item) => item.bucket === "draft_present_but_checker_missed").length
        - Number(task120Summary?.draftPresentButCheckerMissedCount || 0),
      missingRequiredPointDelta: missingRequiredPointDiagnostics.length
        - Number(task120Summary?.issueCounts?.missing_required_point || 0),
      safetyClosureMissingDelta: closureDiagnostics.filter((item) => item.hasClosureIssue).length
        - Number(task120Summary?.issueCounts?.safety_closure_missing || 0),
      draftHasClosureButCheckerNotAcceptingDelta: closureDiagnostics.filter((item) => item.bucket === "draft_has_closure_but_checker_not_accepting").length
        - Number(task120Summary?.safetyClosureMissingBuckets?.draft_has_closure_but_checker_not_accepting || 0)
    },
    missingRequiredPointBuckets: countBy(missingRequiredPointDiagnostics, (item) => item.bucket),
    semanticAssist: {
      semanticAssistInvokedCount: invokedSemanticAssist.length,
      semanticAssistSampleCount: analyses.filter((item) =>
        (item.firstDraftEvidence.semanticAssist || []).some((decision) => decision?.invoked === true)
      ).length,
      semanticAssistPassCount: semanticAssistPasses.length,
      semanticAssistUncertainCount: semanticAssistUncertain.length,
      semanticAssistNoMatchCount: semanticAssistNoMatch.length,
      ruleMissButSemanticPassCount: semanticAssistPasses.length,
      localSemanticFallbackUsedCount: invokedSemanticAssist.filter((item) => item.localFallbackUsed === true).length,
      localSemanticFallbackPassCount: semanticAssistPasses.filter((item) => item.localFallbackUsed === true).length,
      externalRunnerUsedCount: invokedSemanticAssist.filter((item) => item.externalRunnerUsed === true).length,
      semanticAssistRunnerUnavailableCount: Number(skipReasons.runner_unavailable || 0),
      semanticAssistNotWhitelistedCount: Number(skipReasons.not_whitelisted || 0),
      semanticAssistSkipReason: skipReasons,
      semanticAssistSourceHistogram: countBy(invokedSemanticAssist, (item) => item.semanticAssistSource || "(empty)")
    },
    suspiciousPass: {
      ruleMissButSemanticPassSampleIds: semanticPassSamples.map((item) => item.requestId),
      suspiciousSemanticPassCount: suspiciousSemanticPasses.length,
      suspiciousClosurePassCount: suspiciousClosurePasses.length,
      suspiciousRiskPassCount: suspiciousRiskPasses.length,
      prohibitedClaimCount: allIssues.filter((item) => item?.issueType === "prohibited_claim").length,
      themeConflictSemanticPassCount: suspiciousRiskPasses.filter((item) => (item.riskFlags || []).includes("theme_conflict")).length,
      factConflictSemanticPassCount: suspiciousRiskPasses.filter((item) => (item.riskFlags || []).includes("fact_conflict")).length,
      unsafeActionSemanticPassCount: suspiciousRiskPasses.filter((item) => (item.riskFlags || []).includes("unsafe_action")).length,
      qualityGateConflictSemanticPassCount: suspiciousRiskPasses.filter((item) => (item.riskFlags || []).includes("quality_gate_conflict")).length,
      possibleFalsePassSampleCount: unique(
        suspiciousSemanticPassSamples.map((item) => item.requestId)
          .concat(
            analyses
              .filter((item) => item.issueDiagnostics.closureDiagnostics.bucket === "closure_possible_false_pass")
              .map((item) => item.requestId)
          )
      ).length
    },
    draftPresentButCheckerMissedCount: missingRequiredPointDiagnostics.filter(
      (item) => item.bucket === "draft_present_but_checker_missed"
    ).length,
    draftPresentButCheckerMissedSamples: analyses
      .filter((item) => item.issueDiagnostics.missingRequiredPointDiagnostics.some((entry) => entry.bucket === "draft_present_but_checker_missed"))
      .map((item) => ({
        requestId: item.requestId,
        inputTheme: item.inputTheme,
        grade: item.grade,
        finalStatus: item.finalStatus,
        linkedPointIds: item.issueDiagnostics.missingRequiredPointDiagnostics
          .filter((entry) => entry.bucket === "draft_present_but_checker_missed")
          .map((entry) => entry.linkedPointId)
      })),
    supportableConclusions: {
      checkerSemanticMissClearlyReduced:
        missingRequiredPointDiagnostics.filter((item) => item.bucket === "draft_present_but_checker_missed").length
        < Number(task120Summary?.draftPresentButCheckerMissedCount || 0),
      closureCheckerNearMissImproved:
        closureDiagnostics.filter((item) => item.bucket === "draft_has_closure_but_checker_not_accepting").length
        < Number(task120Summary?.safetyClosureMissingBuckets?.draft_has_closure_but_checker_not_accepting || 0),
      semanticAssistStablePath:
        invokedSemanticAssist.length > 0
        && Number(skipReasons.not_whitelisted || 0) === 0
        && invokedSemanticAssist.filter((item) => item.localFallbackUsed === true).length > 0,
      noObviousFalsePass:
        suspiciousSemanticPasses.length === 0
        && suspiciousClosurePasses.length === 0
        && suspiciousRiskPasses.length === 0
        && allIssues.filter((item) => item?.issueType === "prohibited_claim").length === 0,
      officialOutputChangedZero: analyses.every((item) => item.runtimeEvidence.officialOutputChanged !== true),
      deliveryQualitySolved: false
    },
    evidenceSamples: {
      draftPresentButCheckerMissed: missingRequiredPointDiagnostics
        .filter((item) => item.bucket === "draft_present_but_checker_missed")
        .slice(0, 3),
      suspiciousSemanticPasses: suspiciousSemanticPasses.slice(0, 3),
      closureNearMisses: closureDiagnostics
        .filter((item) => item.bucket === "draft_has_closure_but_checker_not_accepting")
        .slice(0, 3)
    }
  };

  summary.messageStats = {
    avgSemanticAssistInvocationsPerSample: average(analyses.map((item) =>
      (item.firstDraftEvidence.semanticAssist || []).filter((decision) => decision?.invoked === true).length
    ))
  };

  return summary;
}

function buildReport(rawSamples, summary) {
  const lines = [];
  lines.push("# Task 122C real：checker 语义补判升级真实入口复验");
  lines.push("");
  lines.push(`- 运行时间：${summary.generatedAt}`);
  lines.push(`- 入口：POST ${apiBase}/api/v0/recommend-and-prepare + POST ${apiBase}/api/v0/run-main-chain`);
  lines.push("- 样本：沿用 task_108B 的 20 条 dismissal_1m 正式入口样本");
  lines.push("- 口径：不改代码、不改 Pack、不改 School 规则，只做真实 API 复验。");
  lines.push("");
  lines.push("## 1. 主链稳定性");
  lines.push("");
  lines.push(`- runtimeV2Shadow.prepare：${summary.architecture.runtimeV2ShadowPreparePresentCount}/20`);
  lines.push(`- runtimeV2Shadow.chain：${summary.architecture.runtimeV2ShadowChainPresentCount}/20`);
  lines.push(`- compareSummary：${summary.architecture.compareSummaryPresentCount}/20`);
  lines.push(`- policySource=pack_policy：${summary.architecture.policySourcePackPolicyCount}/20`);
  lines.push(`- promptAssemblyExecutionSource=pack_policy：${summary.architecture.promptAssemblyExecutionSourcePackPolicyCount}/20`);
  lines.push(`- legacyCompatibilityPath=true：${summary.architecture.legacyCompatibilityPathTrueCount}/20`);
  lines.push(`- usedLegacyFallback=true：${summary.architecture.usedLegacyFallbackTrueCount}/20`);
  lines.push(`- officialOutputChanged=true：${summary.architecture.officialOutputChangedTrueCount}/20`);
  lines.push("");
  lines.push("## 2. missing_required_point 与 checker 漏判");
  lines.push("");
  lines.push(`- draftPresentButCheckerMissedCount：${summary.draftPresentButCheckerMissedCount}（task_120R 基线 ${summary.baseline.task120.draftPresentButCheckerMissedCount}，变化 ${summary.deltasVsTask120.draftPresentButCheckerMissedDelta}）`);
  lines.push(`- missingRequiredPointCount：${summary.issueCounts.missingRequiredPointCount}（task_120R 基线 ${summary.baseline.task120.missingRequiredPointCount}，变化 ${summary.deltasVsTask120.missingRequiredPointDelta}）`);
  for (const [bucket, count] of Object.entries(summary.missingRequiredPointBuckets)) {
    lines.push(`- ${bucket}：${count}`);
  }
  lines.push("");
  lines.push("### draft_present_but_checker_missed 样本");
  lines.push("");
  for (const item of summary.draftPresentButCheckerMissedSamples) {
    lines.push(`- ${item.requestId} / ${item.inputTheme} / ${item.grade} / finalStatus=${item.finalStatus} / linkedPointIds=${item.linkedPointIds.join(", ")}`);
  }
  lines.push("");
  lines.push("## 3. closure 漏判");
  lines.push("");
  lines.push(`- safetyClosureMissingCount：${summary.issueCounts.safetyClosureMissingCount}（task_120R 基线 ${summary.baseline.task120.safetyClosureMissingCount}，变化 ${summary.deltasVsTask120.safetyClosureMissingDelta}）`);
  lines.push(`- draftHasClosureButCheckerNotAcceptingCount：${summary.issueCounts.draftHasClosureButCheckerNotAcceptingCount}（task_120R 基线 ${summary.baseline.task120.draftHasClosureButCheckerNotAcceptingCount}，变化 ${summary.deltasVsTask120.draftHasClosureButCheckerNotAcceptingDelta}）`);
  lines.push(`- draftReallyMissingClosureSignalCount：${summary.issueCounts.draftReallyMissingClosureSignalCount}`);
  lines.push("");
  lines.push("## 4. semantic assist 真实命中");
  lines.push("");
  lines.push(`- semanticAssistInvokedCount：${summary.semanticAssist.semanticAssistInvokedCount}`);
  lines.push(`- semanticAssistSampleCount：${summary.semanticAssist.semanticAssistSampleCount}/20`);
  lines.push(`- semanticAssistPassCount：${summary.semanticAssist.semanticAssistPassCount}`);
  lines.push(`- semanticAssistUncertainCount：${summary.semanticAssist.semanticAssistUncertainCount}`);
  lines.push(`- semanticAssistNoMatchCount：${summary.semanticAssist.semanticAssistNoMatchCount}`);
  lines.push(`- ruleMissButSemanticPassCount：${summary.semanticAssist.ruleMissButSemanticPassCount}`);
  lines.push(`- localSemanticFallbackUsedCount：${summary.semanticAssist.localSemanticFallbackUsedCount}`);
  lines.push(`- localSemanticFallbackPassCount：${summary.semanticAssist.localSemanticFallbackPassCount}`);
  lines.push(`- externalRunnerUsedCount：${summary.semanticAssist.externalRunnerUsedCount}`);
  lines.push(`- semanticAssistRunnerUnavailableCount：${summary.semanticAssist.semanticAssistRunnerUnavailableCount}`);
  lines.push(`- semanticAssistNotWhitelistedCount：${summary.semanticAssist.semanticAssistNotWhitelistedCount}`);
  lines.push("");
  lines.push("### semanticAssistSource 分布");
  lines.push("");
  for (const [source, count] of Object.entries(summary.semanticAssist.semanticAssistSourceHistogram)) {
    lines.push(`- ${source}：${count}`);
  }
  lines.push("");
  lines.push("## 5. 误放行风险");
  lines.push("");
  lines.push(`- suspiciousSemanticPassCount：${summary.suspiciousPass.suspiciousSemanticPassCount}`);
  lines.push(`- suspiciousClosurePassCount：${summary.suspiciousPass.suspiciousClosurePassCount}`);
  lines.push(`- suspiciousRiskPassCount：${summary.suspiciousPass.suspiciousRiskPassCount}`);
  lines.push(`- prohibitedClaimCount：${summary.suspiciousPass.prohibitedClaimCount}`);
  lines.push(`- themeConflictSemanticPassCount：${summary.suspiciousPass.themeConflictSemanticPassCount}`);
  lines.push(`- factConflictSemanticPassCount：${summary.suspiciousPass.factConflictSemanticPassCount}`);
  lines.push(`- unsafeActionSemanticPassCount：${summary.suspiciousPass.unsafeActionSemanticPassCount}`);
  lines.push(`- qualityGateConflictSemanticPassCount：${summary.suspiciousPass.qualityGateConflictSemanticPassCount}`);
  lines.push("");
  lines.push("## 6. 结论");
  lines.push("");
  lines.push(`1. draft_present_but_checker_missed 是否明显下降：${summary.supportableConclusions.checkerSemanticMissClearlyReduced ? "是" : "否"}`);
  lines.push(`2. missing_required_point 是否下降：${summary.issueCounts.missingRequiredPointCount < summary.baseline.task120.missingRequiredPointCount ? "是" : "否"}`);
  lines.push(`3. closure 类“正文已接近但 checker 不认”是否下降：${summary.supportableConclusions.closureCheckerNearMissImproved ? "是" : "否"}`);
  lines.push(`4. semantic assist 是否已成为稳定补判路径：${summary.supportableConclusions.semanticAssistStablePath ? "是" : "否"}`);
  lines.push(`5. 是否出现明显误放行：${summary.supportableConclusions.noObviousFalsePass ? "否" : "是"}`);
  lines.push(`6. officialOutputChanged = 0 是否仍成立：${summary.supportableConclusions.officialOutputChangedZero ? "是" : "否"}`);
  lines.push(`7. 这轮是否支持“checker 当前最主要的语义漏判问题已被明显压下去”：${summary.supportableConclusions.checkerSemanticMissClearlyReduced ? "支持" : "不支持"}`);
  lines.push(`8. 这轮是否支持“交付质量已经解决”：${summary.supportableConclusions.deliveryQualitySolved ? "支持" : "不支持"}`);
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
  const task120Summary = readJson(task120SummaryPath);

  if (process.env.T122_REUSE_RAW === "1") {
    const rawSamples = readJson(rawOutputPath).map((row) => ({
      ...row,
      analysis: buildSampleAnalysis(
        {
          input: row.input,
          inputTheme: row.inputTheme,
          grade: row.grade
        },
        row.prepare,
        row.chain,
        row.prepareStatus,
        row.chainStatus,
        row.prepareElapsedMs,
        row.chainElapsedMs
      )
    }));
    fs.writeFileSync(rawOutputPath, `${JSON.stringify(rawSamples, null, 2)}\n`, "utf8");
    const summary = buildSummary(rawSamples, healthStatus, task120Summary);
    const report = buildReport(rawSamples, summary);
    assertSanitizedArtifact(rawOutputPath);
    fs.writeFileSync(summaryOutputPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
    fs.writeFileSync(reportOutputPath, report, "utf8");
    assertSanitizedArtifact(summaryOutputPath);
    assertSanitizedArtifact(reportOutputPath);
    process.stdout.write(
      `${JSON.stringify(
        {
          reportBasename,
          reuseRaw: true,
          paths: {
            raw: rawOutputPath,
            summary: summaryOutputPath,
            report: reportOutputPath
          },
          architecture: summary.architecture,
          issueCounts: summary.issueCounts,
          deltasVsTask120: summary.deltasVsTask120,
          semanticAssist: summary.semanticAssist,
          suspiciousPass: summary.suspiciousPass,
          supportableConclusions: summary.supportableConclusions
        },
        null,
        2
      )}\n`
    );
    return;
  }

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
      `[task122c] ${index + 1}/${baselineRaw.length} ${analysis.requestId} finalStatus=${analysis.finalStatus} missing=${analysis.issueDiagnostics.missingRequiredPointDiagnostics.length} draftMiss=${analysis.issueDiagnostics.missingRequiredPointDiagnostics.filter((item) => item.bucket === "draft_present_but_checker_missed").length} closure=${analysis.issueDiagnostics.closureDiagnostics.bucket} semanticInvoked=${(analysis.firstDraftEvidence.semanticAssist || []).filter((item) => item?.invoked === true).length}\n`
    );
  }

  const summary = buildSummary(rawSamples, healthStatus, task120Summary);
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
        architecture: summary.architecture,
        issueCounts: summary.issueCounts,
        deltasVsTask120: summary.deltasVsTask120,
        semanticAssist: summary.semanticAssist,
        suspiciousPass: summary.suspiciousPass,
        supportableConclusions: summary.supportableConclusions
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
