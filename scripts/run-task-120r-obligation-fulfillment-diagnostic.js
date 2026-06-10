"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const reportBasename = "task-120r-obligation-fulfillment-diagnostic";
const rawOutputPath = path.join(reportDir, `${reportBasename}.raw.json`);
const summaryOutputPath = path.join(reportDir, `${reportBasename}.summary.json`);
const reportOutputPath = path.join(reportDir, `${reportBasename}.report.md`);
const baselineRawPath = path.join(reportDir, "task-108b-dismissal-1m-required-point-real-validation.raw.json");
const apiBase = process.env.T120_API_BASE || "http://127.0.0.1:4327";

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
  /老师再跟大家/u,
  /老师提醒大家/u,
  /把这几步记住/u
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
  /路上.*小心/u,
  /回家路上.*注意/u,
  /把这几步记住/u,
  /按刚才说的做/u,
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
  const visibility = {
    promptSemanticLabel,
    promptExpressionHint,
    promptCoreMeaning,
    messageCoreMeaning: messagePoint?.coreMeaning || null,
    messageRequiredEvidenceSlots: Array.isArray(messagePoint?.requiredEvidenceSlots)
      ? messagePoint.requiredEvidenceSlots.slice()
      : [],
    messageVisible: Boolean(messagePoint),
    messageHasEvidenceSlots: Array.isArray(messagePoint?.requiredEvidenceSlots) && messagePoint.requiredEvidenceSlots.length > 0,
    promptHintExposedInMessage: promptHintExposed
  };
  visibility.messageMayBeIndirect = Boolean(
    visibility.messageVisible
    && promptExpressionHint
    && !promptHintExposed
  );
  return visibility;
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
  let rootCauseLayer = "runtime";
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
    validationDecisionPath: issue.validationClassification?.decisionPath
      || issue.issueRoute?.validationPolicyDecisionPath
      || null,
    validationSource: issue.validationClassification?.source
      || issue.issueRoute?.validationPolicySource
      || null,
    bucket,
    rootCauseLayer,
    rootCauseType,
    validationRequiresPoint,
    promptPointPresent: Boolean(promptPoint),
    messagePointPresent: Boolean(messagePoint),
    visibility,
    draftPresence,
    evidenceStrings
  };
}

function classifyParentGroupToneWeak({
  issue,
  promptStats,
  modelMessageContract,
  draftText
}) {
  const requiredTone = pick(promptStats, "lockedContract.audienceBoundary.requiredTone", null);
  const lockedAudienceMode = pick(promptStats, "lockedContract.audienceMode", null);
  const upstreamAudienceClear = Boolean(requiredTone || lockedAudienceMode);
  const messageText = String(modelMessageContract?.userMessage || "");
  const messageHasExplicitRequiredTone = /老师直接对学生口头提醒|课堂或放学前口头提醒/u.test(messageText);
  const messageHasOnlyAudienceMode = /audienceMode/u.test(messageText) && !messageHasExplicitRequiredTone;
  const hasStudentAnchor = STUDENT_ANCHOR_PATTERNS.some((pattern) => pattern.test(draftText));
  const hasParentTransfer = PARENT_TRANSFER_PATTERNS.some((pattern) => pattern.test(draftText));

  let bucket = "checker_label_misaligned_with_student_oral";
  let rootCauseLayer = "runtime";
  let rootCauseType = "checker_label_misaligned";

  if (!upstreamAudienceClear) {
    bucket = "audience_contract_insufficient";
    rootCauseLayer = "pack";
    rootCauseType = "audience_contract_insufficient";
  } else if (hasParentTransfer) {
    bucket = "model_audience_drift_or_parent_transfer";
    rootCauseType = "model_audience_drift";
  } else if (messageHasOnlyAudienceMode && !messageHasExplicitRequiredTone && !hasStudentAnchor) {
    bucket = "message_audience_projection_gap";
    rootCauseType = "message_audience_projection_gap";
  } else if (messageHasOnlyAudienceMode && !messageHasExplicitRequiredTone) {
    bucket = "message_audience_projection_gap";
    rootCauseType = "message_audience_projection_gap";
  }

  return {
    issueId: issue.issueId || null,
    issueType: issue.issueType || null,
    summary: issue.summary || null,
    bucket,
    rootCauseLayer,
    rootCauseType,
    requiredTone,
    lockedAudienceMode,
    upstreamAudienceClear,
    messageHasExplicitRequiredTone,
    messageHasOnlyAudienceMode,
    hasStudentAnchor,
    hasParentTransfer
  };
}

function classifySafetyClosureMissing({
  issue,
  promptContract,
  modelMessageContract,
  draftText
}) {
  const closureSignals = Array.isArray(promptContract?.generationObligations?.closureRequirement?.acceptedSignals)
    ? promptContract.generationObligations.closureRequirement.acceptedSignals.slice()
    : [];
  const lastSentence = splitSentences(draftText).slice(-1)[0] || "";
  const signalExactHit = closureSignals.find((item) => lastSentence.includes(item)) || null;
  const softSignalHit = SOFT_SAFE_CLOSURE_PATTERNS.find((pattern) => pattern.test(lastSentence)) || null;
  const messageText = String(modelMessageContract?.userMessage || "");
  const messageHasSpecificClosureSignals = closureSignals.some((item) => messageText.includes(item));
  const messageHasClosureBooleanOnly = /"closureRequired":true/u.test(messageText) && !messageHasSpecificClosureSignals;

  let bucket = "draft_really_missing_closure_signal";
  let rootCauseLayer = "runtime";
  let rootCauseType = "model_missing_closure_signal";

  if (signalExactHit || softSignalHit) {
    bucket = "draft_has_closure_but_checker_not_accepting";
    rootCauseType = "checker_closure_detector_gap";
  } else if (closureSignals.length === 0) {
    bucket = "closure_contract_not_clear";
    rootCauseLayer = "pack";
    rootCauseType = "closure_contract_not_clear";
  } else if (messageHasClosureBooleanOnly) {
    bucket = "draft_really_missing_closure_signal_message_constraint_too_weak";
    rootCauseType = "message_projection_closure_constraint_too_weak";
  }

  return {
    issueId: issue.issueId || null,
    issueType: issue.issueType || null,
    summary: issue.summary || null,
    bucket,
    rootCauseLayer,
    rootCauseType,
    closureSignals,
    lastSentence,
    signalExactHit,
    softSignalHit: softSignalHit ? String(softSignalHit) : null,
    messageHasSpecificClosureSignals,
    messageHasClosureBooleanOnly
  };
}

function buildSampleAnalysis(sample, prepareBody, chainBody, prepareStatus, chainStatus, prepareElapsedMs, chainElapsedMs) {
  const shadowChain = chainBody?.runtimeV2Shadow?.chain || null;
  const bundle = shadowChain?.nodeResults?.bundleLoad?.runtimeExecutionBundleV2
    || shadowChain?.nodeResults?.bundleLoad?.runtimeExecutionBundle
    || null;
  const firstDraftNode = shadowChain?.nodeResults?.firstDraft || {};
  const promptContract = firstDraftNode?.promptContract || null;
  const executablePromptPayload = firstDraftNode?.executablePromptPayload || null;
  const modelMessageContract = firstDraftNode?.modelMessageContract || null;
  const compareSummary = shadowChain?.diagnostics?.compareSummary || null;
  const firstDraft = chainBody?.firstDraft?.draft || null;
  const firstDraftText = draftToText(firstDraft);
  const issues = Array.isArray(chainBody?.firstDraft?.draftCheck?.issues)
    ? chainBody.firstDraft.draftCheck.issues
    : [];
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
      draftText: firstDraftText
    }));

  const parentGroupToneWeakDiagnostics = issues
    .filter((issue) => issue?.issueType === "parent_group_tone_weak")
    .map((issue) => classifyParentGroupToneWeak({
      issue,
      promptStats: chainBody?.firstDraft?.execution?.routeMeta?.promptStats || null,
      modelMessageContract,
      draftText: firstDraftText
    }));

  const safetyClosureDiagnostics = issues
    .filter((issue) => issue?.issueType === "safety_closure_missing")
    .map((issue) => classifySafetyClosureMissing({
      issue,
      promptContract,
      modelMessageContract,
      draftText: firstDraftText
    }));

  const prohibitedClaimIssues = issues
    .filter((issue) => issue?.issueType === "prohibited_claim")
    .map((issue) => ({
      issueId: issue.issueId || null,
      summary: issue.summary || null,
      validationDecisionPath: issue.validationClassification?.decisionPath
        || issue.issueRoute?.validationPolicyDecisionPath
        || null,
      targetPath: issue.targetPath || null
    }));

  return {
    requestId: sample.input.requestId,
    inputTheme: sample.inputTheme,
    grade: sample.grade,
    prepareStatus,
    chainStatus,
    prepareElapsedMs,
    chainElapsedMs,
    runtimeEvidence: {
      runtimeV2ShadowPreparePresent: Boolean(prepareBody?.runtimeV2Shadow?.prepare || prepareBody?.prepare_response?.runtimeV2Shadow?.prepare),
      runtimeV2ShadowChainPresent: Boolean(shadowChain),
      compareSummaryPresent: Boolean(compareSummary),
      modelMessageSummaryPresent: Boolean(compareSummary?.v2ModelMessageSummary || firstDraftNode?.modelMessageSummary),
      policySource: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.policySource", null),
      promptAssemblyExecutionSource: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.promptAssemblyExecutionSource", null),
      legacyCompatibilityPath: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.legacyCompatibilityPath", null),
      usedLegacyFallback: pick(chainBody, "firstDraft.execution.routeMeta.promptStats.usedLegacyFallback", null),
      officialOutputChanged: shadowChain?.officialOutputChanged === true
    },
    obligationEvidence: {
      sourceSetId: promptContract?.obligationTrace?.sourceSetId || null,
      sameObligationSource: promptContract?.obligationTrace?.sameObligationSource === true,
      generationRequiredCorePoints: Array.isArray(promptContract?.generationObligations?.requiredCorePoints)
        ? promptContract.generationObligations.requiredCorePoints
        : [],
      generationOptionalSupportPoints: Array.isArray(promptContract?.generationObligations?.optionalSupportPoints)
        ? promptContract.generationObligations.optionalSupportPoints
        : [],
      validationRequiredPointIds,
      executableGenerationObligations: executablePromptPayload?.generation_obligations || null,
      modelMessageGenerationObligations: modelMessageContract?.modelFacingSections?.generation_obligations || null
    },
    firstDraftEvidence: {
      draft: firstDraft,
      text: firstDraftText,
      draftCheckStatus: chainBody?.firstDraft?.draftCheck?.status || null,
      issues
    },
    deliveryEvidence: {
      finalStatus: chainBody?.deliveryDiagnostics?.finalStatus || null,
      finalIssueTypes,
      repairProviderInvoked: chainBody?.repair?.repairExecutionResult?.repairProviderInvoked
        ?? chainBody?.repair?.execution?.routeMeta?.providerInvoked
        ?? null,
      sameSignatureReason: chainBody?.repair?.sameSignatureReason || null,
      fallbackReason: chainBody?.repair?.fallbackReason || null
    },
    issueDiagnostics: {
      missingRequiredPointDiagnostics,
      parentGroupToneWeakDiagnostics,
      safetyClosureDiagnostics,
      prohibitedClaimIssues
    }
  };
}

function buildSummary(rawSamples, healthStatus) {
  const analyses = rawSamples.map((item) => item.analysis);
  const missingRequiredPointDiagnostics = analyses.flatMap((item) => item.issueDiagnostics.missingRequiredPointDiagnostics);
  const parentGroupToneWeakDiagnostics = analyses.flatMap((item) => item.issueDiagnostics.parentGroupToneWeakDiagnostics);
  const safetyClosureDiagnostics = analyses.flatMap((item) => item.issueDiagnostics.safetyClosureDiagnostics);
  const prohibitedClaimIssues = analyses.flatMap((item) => item.issueDiagnostics.prohibitedClaimIssues);
  const finalIssueTypes = analyses.flatMap((item) => item.deliveryEvidence.finalIssueTypes || []);
  const blockingIssueTypes = analyses.flatMap((item) =>
    (item.firstDraftEvidence.issues || [])
      .filter((issue) => issue?.validationClassification?.blocksDirectPass === true || issue?.issueRoute?.blocksDirectPass === true)
      .map((issue) => issue.issueType)
  );
  const runtimeVsPackRootCauseSplit = {
    runtime: 0,
    pack: 0
  };

  for (const item of missingRequiredPointDiagnostics) {
    runtimeVsPackRootCauseSplit[item.rootCauseLayer] += 1;
  }
  for (const item of parentGroupToneWeakDiagnostics) {
    runtimeVsPackRootCauseSplit[item.rootCauseLayer] += 1;
  }
  for (const item of safetyClosureDiagnostics) {
    runtimeVsPackRootCauseSplit[item.rootCauseLayer] += 1;
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    apiBase,
    serviceHealth: healthStatus,
    paths: {
      raw: rawOutputPath,
      summary: summaryOutputPath,
      report: reportOutputPath
    },
    architecture: {
      sampleCount: analyses.length,
      runtimeV2ShadowPreparePresentCount: analyses.filter((item) => item.runtimeEvidence.runtimeV2ShadowPreparePresent).length,
      runtimeV2ShadowChainPresentCount: analyses.filter((item) => item.runtimeEvidence.runtimeV2ShadowChainPresent).length,
      compareSummaryPresentCount: analyses.filter((item) => item.runtimeEvidence.compareSummaryPresent).length,
      modelMessageSummaryPresentCount: analyses.filter((item) => item.runtimeEvidence.modelMessageSummaryPresent).length,
      policySourcePackPolicyCount: analyses.filter((item) => item.runtimeEvidence.policySource === "pack_policy").length,
      promptAssemblyExecutionSourcePackPolicyCount: analyses.filter((item) => item.runtimeEvidence.promptAssemblyExecutionSource === "pack_policy").length,
      legacyCompatibilityPathTrueCount: analyses.filter((item) => item.runtimeEvidence.legacyCompatibilityPath === true).length,
      usedLegacyFallbackTrueCount: analyses.filter((item) => item.runtimeEvidence.usedLegacyFallback === true).length,
      officialOutputChangedTrueCount: analyses.filter((item) => item.runtimeEvidence.officialOutputChanged === true).length
    },
    issueCounts: {
      finalIssueTypes: countBy(finalIssueTypes, (item) => item),
      blockingIssueTypes: countBy(blockingIssueTypes, (item) => item),
      missing_required_point: missingRequiredPointDiagnostics.length,
      parent_group_tone_weak: parentGroupToneWeakDiagnostics.length,
      safety_closure_missing: safetyClosureDiagnostics.length,
      prohibited_claim: prohibitedClaimIssues.length
    },
    missingRequiredPointBuckets: countBy(missingRequiredPointDiagnostics, (item) => item.bucket),
    parentGroupToneWeakBuckets: countBy(parentGroupToneWeakDiagnostics, (item) => item.bucket),
    safetyClosureMissingBuckets: countBy(safetyClosureDiagnostics, (item) => item.bucket),
    runtimeVsPackRootCauseSplit,
    obligationProtocolMismatchCount: missingRequiredPointDiagnostics.filter(
      (item) => item.rootCauseType === "runtime_obligation_protocol_mismatch"
    ).length,
    draftPresentButCheckerMissedCount: missingRequiredPointDiagnostics.filter(
      (item) => item.bucket === "draft_present_but_checker_missed"
    ).length,
    messageVisibleButDraftMissingCount: missingRequiredPointDiagnostics.filter(
      (item) => item.bucket === "message_visible_but_draft_missing"
    ).length,
    messagePresentButTooIndirectCount: missingRequiredPointDiagnostics.filter(
      (item) => item.bucket === "message_present_but_too_indirect"
    ).length,
    obligationShapeOrProjectionGapCount: missingRequiredPointDiagnostics.filter(
      (item) => item.bucket === "obligation_shape_or_projection_gap"
    ).length,
    supportableConclusions: {
      runtimeInputCompilationChainCompleted:
        analyses.length === 20
        && analyses.every((item) => item.runtimeEvidence.runtimeV2ShadowPreparePresent)
        && analyses.every((item) => item.runtimeEvidence.runtimeV2ShadowChainPresent)
        && analyses.every((item) => item.runtimeEvidence.compareSummaryPresent)
        && analyses.every((item) => item.runtimeEvidence.modelMessageSummaryPresent)
        && analyses.every((item) => item.runtimeEvidence.policySource === "pack_policy")
        && analyses.every((item) => item.runtimeEvidence.promptAssemblyExecutionSource === "pack_policy")
        && analyses.every((item) => item.runtimeEvidence.legacyCompatibilityPath !== true)
        && analyses.every((item) => item.runtimeEvidence.usedLegacyFallback !== true)
        && analyses.every((item) => item.runtimeEvidence.officialOutputChanged !== true),
      deliveryQualitySolved: false
    },
    sampleDigests: analyses.map((item) => ({
      requestId: item.requestId,
      inputTheme: item.inputTheme,
      grade: item.grade,
      finalStatus: item.deliveryEvidence.finalStatus,
      finalIssueTypes: item.deliveryEvidence.finalIssueTypes,
      missingRequiredPointBuckets: item.issueDiagnostics.missingRequiredPointDiagnostics.map((entry) => entry.bucket),
      parentGroupToneWeakBuckets: item.issueDiagnostics.parentGroupToneWeakDiagnostics.map((entry) => entry.bucket),
      safetyClosureMissingBuckets: item.issueDiagnostics.safetyClosureDiagnostics.map((entry) => entry.bucket)
    }))
  };

  return summary;
}

function buildReport(rawSamples, summary) {
  const lines = [];
  lines.push("# Task 120R：dismissal_1m obligation 兑现断点真实入口诊断");
  lines.push("");
  lines.push(`- 运行时间：${summary.generatedAt}`);
  lines.push(`- 入口：POST ${apiBase}/api/v0/recommend-and-prepare + POST ${apiBase}/api/v0/run-main-chain`);
  lines.push("- 样本：沿用 task_108B 的 20 条 dismissal_1m 正式入口样本");
  lines.push("- 口径：只走正式 API，不改代码，不改 Pack，不改 checker，不改 repair。");
  lines.push("");
  lines.push("## 1. 运行期输入编译链是否已完成");
  lines.push("");
  lines.push(`- runtimeV2Shadow.prepare：${summary.architecture.runtimeV2ShadowPreparePresentCount}/20`);
  lines.push(`- runtimeV2Shadow.chain：${summary.architecture.runtimeV2ShadowChainPresentCount}/20`);
  lines.push(`- compareSummary：${summary.architecture.compareSummaryPresentCount}/20`);
  lines.push(`- v2ModelMessageSummary：${summary.architecture.modelMessageSummaryPresentCount}/20`);
  lines.push(`- policySource=pack_policy：${summary.architecture.policySourcePackPolicyCount}/20`);
  lines.push(`- promptAssemblyExecutionSource=pack_policy：${summary.architecture.promptAssemblyExecutionSourcePackPolicyCount}/20`);
  lines.push(`- legacyCompatibilityPath=true：${summary.architecture.legacyCompatibilityPathTrueCount}/20`);
  lines.push(`- usedLegacyFallback=true：${summary.architecture.usedLegacyFallbackTrueCount}/20`);
  lines.push(`- officialOutputChanged=true：${summary.architecture.officialOutputChangedTrueCount}/20`);
  lines.push(`- 结论：${summary.supportableConclusions.runtimeInputCompilationChainCompleted ? "支持“运行期输入编译链已经完成”" : "暂不支持“运行期输入编译链已经完成”"}`);
  lines.push("");
  lines.push("## 2. 高频 issue 聚合");
  lines.push("");
  lines.push(`- missing_required_point：${summary.issueCounts.missing_required_point}`);
  lines.push(`- parent_group_tone_weak：${summary.issueCounts.parent_group_tone_weak}`);
  lines.push(`- safety_closure_missing：${summary.issueCounts.safety_closure_missing}`);
  lines.push(`- prohibited_claim：${summary.issueCounts.prohibited_claim}`);
  lines.push("");
  lines.push("### blocking issue 频次");
  lines.push("");
  for (const [issueType, count] of Object.entries(summary.issueCounts.blockingIssueTypes)) {
    lines.push(`- ${issueType}：${count}`);
  }
  lines.push("");
  lines.push("## 3. missing_required_point 断点分桶");
  lines.push("");
  for (const [bucket, count] of Object.entries(summary.missingRequiredPointBuckets)) {
    lines.push(`- ${bucket}：${count}`);
  }
  lines.push("");
  for (const sample of rawSamples) {
    const items = sample.analysis.issueDiagnostics.missingRequiredPointDiagnostics;
    if (items.length === 0) {
      continue;
    }
    lines.push(`### ${sample.analysis.requestId} / ${sample.analysis.inputTheme} / ${sample.analysis.grade}`);
    lines.push("");
    for (const item of items) {
      lines.push(`- linkedPointId：${item.linkedPointId}`);
      lines.push(`- bucket：${item.bucket}`);
      lines.push(`- rootCause：${item.rootCauseLayer} / ${item.rootCauseType}`);
      lines.push(`- messageVisible：${item.visibility.messageVisible}`);
      lines.push(`- promptSemanticLabel：${item.visibility.promptSemanticLabel || "(empty)"}`);
      lines.push(`- promptExpressionHint：${item.visibility.promptExpressionHint || "(empty)"}`);
      lines.push(`- messageCoreMeaning：${item.visibility.messageCoreMeaning || "(empty)"}`);
      lines.push(`- messageRequiredEvidenceSlots：${item.visibility.messageRequiredEvidenceSlots.join(" | ") || "(empty)"}`);
      lines.push(`- draftPresence：present=${item.draftPresence.present} / exact=${item.draftPresence.exactMatch} / overlap=${item.draftPresence.bestOverlapRatio} / keywordHits=${item.draftPresence.keywordHits.join(", ") || "(empty)"}`);
      lines.push(`- checkerDecisionPath：${item.validationDecisionPath || "(empty)"}`);
      lines.push("");
    }
  }
  lines.push("## 4. parent_group_tone_weak 归因");
  lines.push("");
  for (const [bucket, count] of Object.entries(summary.parentGroupToneWeakBuckets)) {
    lines.push(`- ${bucket}：${count}`);
  }
  lines.push("");
  lines.push("## 5. safety_closure_missing 归因");
  lines.push("");
  for (const [bucket, count] of Object.entries(summary.safetyClosureMissingBuckets)) {
    lines.push(`- ${bucket}：${count}`);
  }
  lines.push("");
  lines.push("## 6. 运行期问题 vs Pack 问题");
  lines.push("");
  lines.push(`- runtime：${summary.runtimeVsPackRootCauseSplit.runtime}`);
  lines.push(`- pack：${summary.runtimeVsPackRootCauseSplit.pack}`);
  lines.push(`- obligationProtocolMismatchCount：${summary.obligationProtocolMismatchCount}`);
  lines.push(`- draftPresentButCheckerMissedCount：${summary.draftPresentButCheckerMissedCount}`);
  lines.push(`- messageVisibleButDraftMissingCount：${summary.messageVisibleButDraftMissingCount}`);
  lines.push(`- messagePresentButTooIndirectCount：${summary.messagePresentButTooIndirectCount}`);
  lines.push(`- obligationShapeOrProjectionGapCount：${summary.obligationShapeOrProjectionGapCount}`);
  lines.push("");
  lines.push("## 7. 结论");
  lines.push("");
  const missingTopBucket = Object.entries(summary.missingRequiredPointBuckets).sort((a, b) => b[1] - a[1])[0] || ["(none)", 0];
  const toneTopBucket = Object.entries(summary.parentGroupToneWeakBuckets).sort((a, b) => b[1] - a[1])[0] || ["(none)", 0];
  const closureTopBucket = Object.entries(summary.safetyClosureMissingBuckets).sort((a, b) => b[1] - a[1])[0] || ["(none)", 0];
  lines.push(`1. missing_required_point 主断点：${missingTopBucket[0]}（${missingTopBucket[1]}）`);
  lines.push(`2. parent_group_tone_weak 更像：${toneTopBucket[0]}（${toneTopBucket[1]}）`);
  lines.push(`3. safety_closure_missing 更像：${closureTopBucket[0]}（${closureTopBucket[1]}）`);
  lines.push(`4. 这轮是否支持“运行期输入编译链已经完成”：${summary.supportableConclusions.runtimeInputCompilationChainCompleted ? "支持" : "不支持"}`);
  lines.push(`5. 这轮是否支持“交付质量已经解决”：${summary.supportableConclusions.deliveryQualitySolved ? "支持" : "不支持"}`);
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
      `[task120r] ${index + 1}/${baselineRaw.length} ${analysis.requestId} finalStatus=${analysis.deliveryEvidence.finalStatus} missing=${analysis.issueDiagnostics.missingRequiredPointDiagnostics.length} tone=${analysis.issueDiagnostics.parentGroupToneWeakDiagnostics.length} closure=${analysis.issueDiagnostics.safetyClosureDiagnostics.length}\n`
    );
  }

  const summary = buildSummary(rawSamples, healthStatus);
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
        missingRequiredPointBuckets: summary.missingRequiredPointBuckets,
        parentGroupToneWeakBuckets: summary.parentGroupToneWeakBuckets,
        safetyClosureMissingBuckets: summary.safetyClosureMissingBuckets,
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
