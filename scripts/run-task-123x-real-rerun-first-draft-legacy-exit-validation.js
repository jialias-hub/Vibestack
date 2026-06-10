"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const reportBasename = "task-123x-real-rerun-first-draft-legacy-exit-validation";
const rawOutputPath = path.join(reportDir, `${reportBasename}.raw.json`);
const summaryOutputPath = path.join(reportDir, `${reportBasename}.summary.json`);
const reportOutputPath = path.join(reportDir, `${reportBasename}.report.md`);
const baselineRawPath = path.join(reportDir, "task-108b-dismissal-1m-required-point-real-validation.raw.json");
const baselineSummaryPath = path.join(reportDir, "task-122c-real-checker-semantic-assist-validation.summary.json");
const apiBase = process.env.T123X_API_BASE || "http://127.0.0.1:4332";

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

function getContentLength(text) {
  return String(text || "").replace(/\s+/g, "").length;
}

function countParagraphs(draft) {
  const body = String(draft?.body || "").trim();
  if (!body) {
    return 0;
  }
  return body.split(/\n{2,}/).map((item) => item.trim()).filter(Boolean).length;
}

function findPatternHits(text, patterns) {
  const body = String(text || "");
  return unique(
    (patterns || [])
      .filter((pattern) => pattern instanceof RegExp && pattern.test(body))
      .map((pattern) => pattern.source)
  );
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
    messageCoreMeaning: messagePoint?.coreMeaning || null,
    messageRequiredEvidenceSlots: Array.isArray(messagePoint?.requiredEvidenceSlots)
      ? messagePoint.requiredEvidenceSlots.slice()
      : [],
    messageVisible: Boolean(messagePoint),
    messageHasEvidenceSlots: Array.isArray(messagePoint?.requiredEvidenceSlots) && messagePoint.requiredEvidenceSlots.length > 0,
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

  if (!visibility.messageVisible || !visibility.messageHasEvidenceSlots) {
    bucket = "obligation_shape_or_projection_gap";
  } else if (draftPresence.present) {
    bucket = "draft_present_but_checker_missed";
  } else if (visibility.messageMayBeIndirect) {
    bucket = "message_present_but_too_indirect";
  } else {
    bucket = "message_visible_but_draft_missing";
  }

  if (!inPromptProjection && validationRequiresPoint) {
    bucket = "obligation_shape_or_projection_gap";
  }

  return {
    issueId: issue.issueId || null,
    issueType: issue.issueType || null,
    linkedPointId: issue.linkedPointId || null,
    summary: issue.summary || null,
    bucket,
    visibility,
    draftPresence
  };
}

function analyzeStyleDrift(draftText) {
  const weekendWindowHits = findPatternHits(draftText, WEEKEND_WINDOW_PATTERNS);
  const homeWeekendExpansionHits = findPatternHits(draftText, HOME_WEEKEND_EXPANSION_PATTERNS);
  const mondaySeeYouHits = findPatternHits(draftText, MONDAY_SEE_YOU_PATTERNS);
  const parentHandoffHits = findPatternHits(draftText, PARENT_HANDOFF_PATTERNS);
  const weeklyRecapHits = findPatternHits(draftText, WEEKLY_RECAP_PATTERNS);

  return {
    weekendWindowStyleDrift: weekendWindowHits.length > 0,
    homeWeekendExpansionStyleDrift: homeWeekendExpansionHits.length > 0,
    mondaySeeYouStyleDrift: mondaySeeYouHits.length > 0,
    parentHandoffStyleDrift: parentHandoffHits.length > 0,
    weeklyRecapStyleDrift: weeklyRecapHits.length > 0,
    weekendWindowHits,
    homeWeekendExpansionHits,
    mondaySeeYouHits,
    parentHandoffHits,
    weeklyRecapHits
  };
}

function buildShortReminderShape(styleDrift, finalIssueTypes, contentLength, paragraphCount) {
  const issueSet = new Set(finalIssueTypes || []);
  const noLegacyWeeklyShape = !styleDrift.weekendWindowStyleDrift
    && !styleDrift.homeWeekendExpansionStyleDrift
    && !styleDrift.mondaySeeYouStyleDrift
    && !styleDrift.parentHandoffStyleDrift
    && !styleDrift.weeklyRecapStyleDrift;
  const noHardOverLimit = !issueSet.has("dismissal_length_budget_exceeded") && !issueSet.has("channel_overlimit");
  const shapePass = noLegacyWeeklyShape && noHardOverLimit && contentLength > 0 && contentLength <= 280 && paragraphCount >= 2 && paragraphCount <= 3;
  return {
    shapePass,
    noLegacyWeeklyShape,
    noHardOverLimit,
    contentLength,
    paragraphCount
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
  const finalIssueTypes = Array.isArray(chainBody?.deliveryDiagnostics?.finalIssueTypes)
    ? chainBody.deliveryDiagnostics.finalIssueTypes.slice()
    : [];
  const validationRequiredPointIds = Array.isArray(bundle?.draftCheckCard?.validationObligations?.requiredPointIds)
    ? bundle.draftCheckCard.validationObligations.requiredPointIds.slice()
    : [];
  const promptPointMap = buildPromptPointMap(promptContract);
  const messagePointMap = buildMessagePointMap(modelMessageContract);
  const promptStats = chainBody?.firstDraft?.execution?.routeMeta?.promptStats || {};
  const contentLength = getContentLength(firstDraftText);
  const paragraphCount = countParagraphs(firstDraft);
  const styleDrift = analyzeStyleDrift(firstDraftText);
  const shortReminderShape = buildShortReminderShape(styleDrift, finalIssueTypes, contentLength, paragraphCount);

  const missingRequiredPointDiagnostics = issues
    .filter((issue) => issue?.issueType === "missing_required_point")
    .map((issue) => classifyMissingRequiredPointIssue({
      issue,
      promptPoint: promptPointMap.get(issue.linkedPointId) || null,
      messagePoint: messagePointMap.get(issue.linkedPointId) || null,
      validationRequiredPointIds,
      draftText: firstDraftText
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
    runtimeEvidence: {
      runtimeV2ShadowPreparePresent: Boolean(prepareBody?.runtimeV2Shadow?.prepare || prepareBody?.prepare_response?.runtimeV2Shadow?.prepare),
      runtimeV2ShadowChainPresent: Boolean(shadowChain),
      compareSummaryPresent: Boolean(compareSummary),
      policySource: promptStats.policySource || null,
      promptAssemblyExecutionSource: promptStats.promptAssemblyExecutionSource || null,
      legacyCompatibilityPath: promptStats.legacyCompatibilityPath ?? null,
      usedLegacyFallback: promptStats.usedLegacyFallback ?? null,
      officialOutputChanged: shadowChain?.officialOutputChanged === true
    },
    exitDiagnostics: {
      legacyFirstDraftInfluencePresent: promptStats.legacyFirstDraftInfluencePresent === true,
      legacyReferenceMaterialUsed: promptStats.legacyReferenceMaterialUsed === true,
      packKindStyleDriftDetected: promptStats.packKindStyleDriftDetected === true,
      timeWindowStyleDriftDetected: promptStats.timeWindowStyleDriftDetected === true,
      sceneWindowStyleDriftDetected: promptStats.sceneWindowStyleDriftDetected === true,
      firstDraftGenerationSourceSummaryPresent: Boolean(promptStats.firstDraftGenerationSourceSummary),
      firstDraftGenerationSourceSummary: promptStats.firstDraftGenerationSourceSummary || null
    },
    firstDraftEvidence: {
      draft: firstDraft,
      text: firstDraftText,
      contentLength,
      paragraphCount,
      issues
    },
    styleDrift,
    shortReminderShape,
    issueDiagnostics: {
      missingRequiredPointDiagnostics
    }
  };
}

function buildSummary(rawSamples, healthStatus, baselineSummary) {
  const analyses = rawSamples.map((item) => item.analysis);
  const missingRequiredPointDiagnostics = analyses.flatMap((item) => item.issueDiagnostics.missingRequiredPointDiagnostics);
  const finalIssueTypes = analyses.flatMap((item) => item.finalIssueTypes || []);
  const styleHitSamples = analyses
    .filter((item) =>
      item.styleDrift.weekendWindowStyleDrift
      || item.styleDrift.homeWeekendExpansionStyleDrift
      || item.styleDrift.mondaySeeYouStyleDrift
      || item.styleDrift.parentHandoffStyleDrift
      || item.styleDrift.weeklyRecapStyleDrift
    )
    .map((item) => ({
      requestId: item.requestId,
      inputTheme: item.inputTheme,
      grade: item.grade,
      finalStatus: item.finalStatus,
      styleDrift: item.styleDrift,
      preview: splitSentences(item.firstDraftEvidence.text).slice(0, 3)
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
    baseline: {
      task122c: {
        missingRequiredPointCount: baselineSummary?.issueCounts?.missingRequiredPointCount ?? null,
        messageVisibleButDraftMissingCount: baselineSummary?.missingRequiredPointBuckets?.message_visible_but_draft_missing ?? 0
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
    exitDiagnosticsVisibility: {
      legacyFirstDraftInfluencePresentCount: analyses.filter((item) => item.exitDiagnostics.legacyFirstDraftInfluencePresent).length,
      legacyReferenceMaterialUsedCount: analyses.filter((item) => item.exitDiagnostics.legacyReferenceMaterialUsed).length,
      packKindStyleDriftDetectedCount: analyses.filter((item) => item.exitDiagnostics.packKindStyleDriftDetected).length,
      timeWindowStyleDriftDetectedCount: analyses.filter((item) => item.exitDiagnostics.timeWindowStyleDriftDetected).length,
      sceneWindowStyleDriftDetectedCount: analyses.filter((item) => item.exitDiagnostics.sceneWindowStyleDriftDetected).length,
      firstDraftGenerationSourceSummaryPresentCount: analyses.filter((item) => item.exitDiagnostics.firstDraftGenerationSourceSummaryPresent).length
    },
    styleDriftCounts: {
      weekendWindowStyleDriftCount: analyses.filter((item) => item.styleDrift.weekendWindowStyleDrift).length,
      homeWeekendExpansionStyleDriftCount: analyses.filter((item) => item.styleDrift.homeWeekendExpansionStyleDrift).length,
      mondaySeeYouStyleDriftCount: analyses.filter((item) => item.styleDrift.mondaySeeYouStyleDrift).length,
      parentHandoffStyleDriftCount: analyses.filter((item) => item.styleDrift.parentHandoffStyleDrift).length,
      weeklyRecapStyleDriftCount: analyses.filter((item) => item.styleDrift.weeklyRecapStyleDrift).length
    },
    lengthAndShape: {
      dismissalLengthBudgetExceededCount: analyses.filter((item) => item.finalIssueTypes.includes("dismissal_length_budget_exceeded")).length,
      channelOverlimitCount: analyses.filter((item) => item.finalIssueTypes.includes("channel_overlimit")).length,
      avgFirstDraftContentLength: average(analyses.map((item) => item.firstDraftEvidence.contentLength)),
      avgParagraphCount: average(analyses.map((item) => item.firstDraftEvidence.paragraphCount)),
      shortReminderShapePassCount: analyses.filter((item) => item.shortReminderShape.shapePass).length
    },
    issueCounts: {
      finalIssueTypes: countBy(finalIssueTypes, (item) => item),
      missingRequiredPointCount: missingRequiredPointDiagnostics.length,
      messageVisibleButDraftMissingCount: missingRequiredPointDiagnostics.filter(
        (item) => item.bucket === "message_visible_but_draft_missing"
      ).length,
      missingRequiredPointBuckets: countBy(missingRequiredPointDiagnostics, (item) => item.bucket)
    },
    deltasVsTask122c: {
      missingRequiredPointDelta:
        missingRequiredPointDiagnostics.length - Number(baselineSummary?.issueCounts?.missingRequiredPointCount || 0),
      messageVisibleButDraftMissingDelta:
        missingRequiredPointDiagnostics.filter((item) => item.bucket === "message_visible_but_draft_missing").length
        - Number(baselineSummary?.missingRequiredPointBuckets?.message_visible_but_draft_missing || 0)
    },
    supportableConclusions: {
      firstDraftLegacyExitBasicallyEstablished:
        analyses.length === 20
        && analyses.every((item) => item.runtimeEvidence.runtimeV2ShadowPreparePresent)
        && analyses.every((item) => item.runtimeEvidence.runtimeV2ShadowChainPresent)
        && analyses.every((item) => item.runtimeEvidence.compareSummaryPresent)
        && analyses.every((item) => item.runtimeEvidence.policySource === "pack_policy")
        && analyses.every((item) => item.runtimeEvidence.promptAssemblyExecutionSource === "pack_policy")
        && analyses.every((item) => item.runtimeEvidence.legacyCompatibilityPath !== true)
        && analyses.every((item) => item.runtimeEvidence.usedLegacyFallback !== true)
        && analyses.every((item) => item.runtimeEvidence.officialOutputChanged !== true)
        && analyses.every((item) => item.exitDiagnostics.firstDraftGenerationSourceSummaryPresent)
        && analyses.every((item) => item.exitDiagnostics.legacyReferenceMaterialUsed !== true)
        && analyses.every((item) => item.exitDiagnostics.packKindStyleDriftDetected !== true)
        && analyses.every((item) => item.exitDiagnostics.timeWindowStyleDriftDetected !== true)
        && analyses.every((item) => item.exitDiagnostics.sceneWindowStyleDriftDetected !== true)
        && analyses.filter((item) =>
          item.styleDrift.weekendWindowStyleDrift
          || item.styleDrift.homeWeekendExpansionStyleDrift
          || item.styleDrift.mondaySeeYouStyleDrift
          || item.styleDrift.parentHandoffStyleDrift
          || item.styleDrift.weeklyRecapStyleDrift
        ).length <= 2,
      obligationFulfillmentSolved: false
    },
    evidenceSamples: {
      styleDriftSamples: styleHitSamples.slice(0, 8),
      lengthOverrunSamples: analyses
        .filter((item) => item.finalIssueTypes.includes("dismissal_length_budget_exceeded") || item.finalIssueTypes.includes("channel_overlimit"))
        .map((item) => ({
          requestId: item.requestId,
          inputTheme: item.inputTheme,
          grade: item.grade,
          finalIssueTypes: item.finalIssueTypes,
          contentLength: item.firstDraftEvidence.contentLength,
          paragraphCount: item.firstDraftEvidence.paragraphCount,
          preview: splitSentences(item.firstDraftEvidence.text).slice(0, 3)
        }))
        .slice(0, 8)
    },
    sampleDigests: analyses.map((item) => ({
      requestId: item.requestId,
      inputTheme: item.inputTheme,
      grade: item.grade,
      finalStatus: item.finalStatus,
      finalIssueTypes: item.finalIssueTypes,
      contentLength: item.firstDraftEvidence.contentLength,
      paragraphCount: item.firstDraftEvidence.paragraphCount,
      legacyFirstDraftInfluencePresent: item.exitDiagnostics.legacyFirstDraftInfluencePresent,
      legacyReferenceMaterialUsed: item.exitDiagnostics.legacyReferenceMaterialUsed,
      packKindStyleDriftDetected: item.exitDiagnostics.packKindStyleDriftDetected,
      timeWindowStyleDriftDetected: item.exitDiagnostics.timeWindowStyleDriftDetected,
      sceneWindowStyleDriftDetected: item.exitDiagnostics.sceneWindowStyleDriftDetected,
      styleDrift: item.styleDrift,
      missingRequiredPointBuckets: item.issueDiagnostics.missingRequiredPointDiagnostics.map((entry) => entry.bucket)
    }))
  };

  return summary;
}

function buildReport(rawSamples, summary) {
  const lines = [];
  lines.push("# Task 123X real rerun：dismissal_1m first_draft 旧周稿式风格退出复验");
  lines.push("");
  lines.push(`- 运行时间：${summary.generatedAt}`);
  lines.push(`- 入口：POST ${apiBase}/api/v0/recommend-and-prepare + POST ${apiBase}/api/v0/run-main-chain`);
  lines.push("- 样本：沿用 task_108B 的 20 条 dismissal_1m 正式入口样本");
  lines.push("- 口径：只看正式 first_draft 的旧 weekly/holiday 风格退出，不把 checker 或 obligation 全量兑现混进这轮结论。");
  lines.push("");
  lines.push("## 1. 主链与退出诊断字段可见性");
  lines.push("");
  lines.push(`- runtimeV2Shadow.prepare：${summary.architecture.runtimeV2ShadowPreparePresentCount}/20`);
  lines.push(`- runtimeV2Shadow.chain：${summary.architecture.runtimeV2ShadowChainPresentCount}/20`);
  lines.push(`- compareSummary：${summary.architecture.compareSummaryPresentCount}/20`);
  lines.push(`- policySource=pack_policy：${summary.architecture.policySourcePackPolicyCount}/20`);
  lines.push(`- promptAssemblyExecutionSource=pack_policy：${summary.architecture.promptAssemblyExecutionSourcePackPolicyCount}/20`);
  lines.push(`- legacyCompatibilityPath=true：${summary.architecture.legacyCompatibilityPathTrueCount}/20`);
  lines.push(`- usedLegacyFallback=true：${summary.architecture.usedLegacyFallbackTrueCount}/20`);
  lines.push(`- officialOutputChanged=true：${summary.architecture.officialOutputChangedTrueCount}/20`);
  lines.push(`- legacyFirstDraftInfluencePresent：${summary.exitDiagnosticsVisibility.legacyFirstDraftInfluencePresentCount}/20`);
  lines.push(`- legacyReferenceMaterialUsed：${summary.exitDiagnosticsVisibility.legacyReferenceMaterialUsedCount}/20`);
  lines.push(`- packKindStyleDriftDetected：${summary.exitDiagnosticsVisibility.packKindStyleDriftDetectedCount}/20`);
  lines.push(`- timeWindowStyleDriftDetected：${summary.exitDiagnosticsVisibility.timeWindowStyleDriftDetectedCount}/20`);
  lines.push(`- sceneWindowStyleDriftDetected：${summary.exitDiagnosticsVisibility.sceneWindowStyleDriftDetectedCount}/20`);
  lines.push(`- firstDraftGenerationSourceSummary present：${summary.exitDiagnosticsVisibility.firstDraftGenerationSourceSummaryPresentCount}/20`);
  lines.push("");
  lines.push("## 2. dismissal_1m 是否仍会写成 weekly/holiday 风格");
  lines.push("");
  lines.push(`- weekendWindowStyleDriftCount：${summary.styleDriftCounts.weekendWindowStyleDriftCount}`);
  lines.push(`- homeWeekendExpansionStyleDriftCount：${summary.styleDriftCounts.homeWeekendExpansionStyleDriftCount}`);
  lines.push(`- mondaySeeYouStyleDriftCount：${summary.styleDriftCounts.mondaySeeYouStyleDriftCount}`);
  lines.push(`- parentHandoffStyleDriftCount：${summary.styleDriftCounts.parentHandoffStyleDriftCount}`);
  lines.push(`- weeklyRecapStyleDriftCount：${summary.styleDriftCounts.weeklyRecapStyleDriftCount}`);
  lines.push("");
  if (summary.evidenceSamples.styleDriftSamples.length === 0) {
    lines.push("- 本轮未命中正文级 weekly/holiday 风格漂移样本。");
  } else {
    lines.push("### 命中样本");
    lines.push("");
    for (const item of summary.evidenceSamples.styleDriftSamples) {
      lines.push(`- ${item.requestId} / ${item.inputTheme} / ${item.grade}`);
      lines.push(`  finalStatus=${item.finalStatus}`);
      lines.push(`  drift=${JSON.stringify(item.styleDrift)}`);
      lines.push(`  preview=${item.preview.join(" / ")}`);
    }
  }
  lines.push("");
  lines.push("## 3. 首稿长度与短提醒结构观察");
  lines.push("");
  lines.push(`- dismissal_length_budget_exceeded：${summary.lengthAndShape.dismissalLengthBudgetExceededCount}`);
  lines.push(`- channel_overlimit：${summary.lengthAndShape.channelOverlimitCount}`);
  lines.push(`- avgFirstDraftContentLength：${summary.lengthAndShape.avgFirstDraftContentLength}`);
  lines.push(`- avgParagraphCount：${summary.lengthAndShape.avgParagraphCount}`);
  lines.push(`- shortReminderShapePassCount：${summary.lengthAndShape.shortReminderShapePassCount}/20`);
  lines.push("");
  if (summary.evidenceSamples.lengthOverrunSamples.length > 0) {
    lines.push("### 超长或结构偏厚样本");
    lines.push("");
    for (const item of summary.evidenceSamples.lengthOverrunSamples) {
      lines.push(`- ${item.requestId} / ${item.inputTheme} / ${item.grade}`);
      lines.push(`  issues=${item.finalIssueTypes.join(", ")}`);
      lines.push(`  contentLength=${item.contentLength} / paragraphCount=${item.paragraphCount}`);
      lines.push(`  preview=${item.preview.join(" / ")}`);
    }
    lines.push("");
  }
  lines.push("## 4. missing_required_point 连带变化");
  lines.push("");
  lines.push(`- task_122C baseline missingRequiredPointCount：${summary.baseline.task122c.missingRequiredPointCount}`);
  lines.push(`- task_122C baseline messageVisibleButDraftMissingCount：${summary.baseline.task122c.messageVisibleButDraftMissingCount}`);
  lines.push(`- 本轮 missingRequiredPointCount：${summary.issueCounts.missingRequiredPointCount}`);
  lines.push(`- 本轮 messageVisibleButDraftMissingCount：${summary.issueCounts.messageVisibleButDraftMissingCount}`);
  lines.push(`- missingRequiredPointDelta：${summary.deltasVsTask122c.missingRequiredPointDelta}`);
  lines.push(`- messageVisibleButDraftMissingDelta：${summary.deltasVsTask122c.messageVisibleButDraftMissingDelta}`);
  lines.push(`- missingRequiredPointBuckets：${JSON.stringify(summary.issueCounts.missingRequiredPointBuckets)}`);
  lines.push("");
  lines.push("## 5. 这轮能支持什么，不能支持什么");
  lines.push("");
  lines.push(`- 支持“正式 first_draft 已基本退出旧周稿式组织方式”：${summary.supportableConclusions.firstDraftLegacyExitBasicallyEstablished ? "支持" : "不支持"}`);
  lines.push(`- 支持“obligation 兑现问题已经解决”：${summary.supportableConclusions.obligationFulfillmentSolved ? "支持" : "不支持"}`);
  lines.push("- 本轮解决的是：旧 first_draft 风格残留是否退出。");
  lines.push("- 本轮没承诺解决的是：checker semantic match、obligation 全量兑现、closure 全量通过。");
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
  const baselineSummary = readJson(baselineSummaryPath);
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
  }

  fs.writeFileSync(rawOutputPath, JSON.stringify(rawSamples, null, 2), "utf8");

  const summary = buildSummary(rawSamples, healthStatus, baselineSummary);
  fs.writeFileSync(summaryOutputPath, JSON.stringify(summary, null, 2), "utf8");

  const report = buildReport(rawSamples, summary);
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
    supportableConclusions: summary.supportableConclusions
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
