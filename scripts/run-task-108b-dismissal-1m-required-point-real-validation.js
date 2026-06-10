"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const baselineRawPath = path.join(
  reportDir,
  "task-107b-dismissal-1m-pack-rule-real-validation.raw.json"
);
const baselineSummaryPath = path.join(
  reportDir,
  "task-107b-dismissal-1m-pack-rule-real-validation.summary.json"
);
const reportBasename = "task-108b-dismissal-1m-required-point-real-validation";
const rawOutputPath = path.join(reportDir, `${reportBasename}.raw.json`);
const summaryOutputPath = path.join(reportDir, `${reportBasename}.summary.json`);
const reportOutputPath = path.join(reportDir, `${reportBasename}.report.md`);
const apiBase = "http://127.0.0.1:4310";

const TARGET_OPTIONAL_POINTS = [
  {
    themeId: "food_safety",
    pointId: "food_safety.no_unknown_food",
    label: "food_safety.no_unknown_food"
  },
  {
    themeId: "anti_drowning",
    pointId: "anti_drowning.seek_help_first",
    label: "anti_drowning.seek_help_first"
  },
  {
    themeId: "home_safety",
    pointId: "home_safety.high_place_boundary",
    label: "home_safety.high_place_boundary"
  },
  {
    themeId: "extreme_weather_general_safety",
    pointId: "extreme_weather_general_safety.check_weather_warning",
    label: "extreme_weather_general_safety.check_weather_warning"
  },
  {
    themeId: "fire_emergency_safety",
    pointId: "fire_emergency_safety.basic_escape_boundary",
    label: "fire_emergency_safety.basic_escape_boundary"
  }
];

const ALLOWED_HELP_PATTERNS = [
  /告诉老师或家长/u,
  /老师或家长/u,
  /爸爸妈妈/u,
  /身边大人/u,
  /可信大人/u,
  /大人求助/u
];

const DISALLOWED_AUDIENCE_PATTERNS = [
  /各位家长/u,
  /请家长配合/u,
  /家长监督/u,
  /家长陪同/u,
  /回家后也请家长继续提醒/u
];

const TITLE_ISSUE_TYPES = new Set([
  "dismissal_title_format_missing",
  "title_format_invalid"
]);

const FORBIDDEN_SECRET_MARKERS = [
  "apiKey",
  "api_key",
  "Authorization",
  "authorization",
  "providerCredentials",
  "provider_credentials"
];

const RUNTIME_SECRET_ENV_KEYS = [
  "TR_FIRST_DRAFT_MODEL_API_KEY",
  "TR_REPAIR_MODEL_API_KEY",
  "SCHOOL_SAFETY_LLM_API_KEY",
  "ARK_API_KEY"
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function unique(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function countBy(items, keyFn) {
  const bucket = {};
  for (const item of items || []) {
    const key = keyFn(item);
    const normalized = key === null || key === undefined || key === "" ? "(empty)" : String(key);
    bucket[normalized] = (bucket[normalized] || 0) + 1;
  }
  return bucket;
}

function pick(obj, pathExpression, fallback = null) {
  const segments = pathExpression.split(".");
  let cursor = obj;
  for (const segment of segments) {
    if (cursor === null || cursor === undefined) {
      return fallback;
    }
    cursor = cursor[segment];
  }
  return cursor === undefined ? fallback : cursor;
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

function firstMatch(text, patterns) {
  for (const pattern of patterns) {
    const matched = String(text || "").match(pattern);
    if (matched) {
      return matched[0];
    }
  }
  return null;
}

function deepClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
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

function normalizeIssue(issue) {
  if (!issue || typeof issue !== "object") {
    return null;
  }
  return {
    issueId: issue.issueId || null,
    issueType: issue.issueType || null,
    severity: issue.severity || null,
    summary: issue.summary || null,
    linkedPointId: issue.linkedPointId || null,
    linkedSegmentId: issue.linkedSegmentId || null,
    validationClass: issue.validationClassification?.class || null,
    blocksDirectPass: issue.validationClassification?.blocksDirectPass === true
      || issue.issueRoute?.blocksDirectPass === true,
    decisionPath: issue.validationClassification?.decisionPath
      || issue.issueRoute?.validationPolicyDecisionPath
      || null,
    source: issue.validationClassification?.source
      || issue.issueRoute?.validationPolicySource
      || null
  };
}

function buildMissingRequiredPointDetails(issues, pointSets) {
  return issues
    .filter((issue) => issue?.issueType === "missing_required_point")
    .map((issue) => {
      const linkedPointId = issue.linkedPointId || null;
      return {
        issueType: issue.issueType,
        linkedPointId,
        summary: issue.summary || null,
        inRequiredCorePoints: Boolean(linkedPointId && pointSets.requiredCorePointIdSet.has(linkedPointId)),
        inOptionalSupportPoints: Boolean(linkedPointId && pointSets.optionalSupportPointIdSet.has(linkedPointId)),
        inBlockingRequiredPointIds: Boolean(linkedPointId && pointSets.blockingRequiredPointIdSet.has(linkedPointId)),
        inOptionalSupportPointIds: Boolean(linkedPointId && pointSets.optionalSupportObligationIdSet.has(linkedPointId)),
        inLockedCoreRequiredPoints: Boolean(linkedPointId && pointSets.lockedCoreRequiredPointIdSet.has(linkedPointId))
      };
    });
}

function buildPointSets(requiredCorePoints, optionalSupportPoints, effectiveContract, lockedCoreRequiredPoints) {
  return {
    requiredCorePointIds: (requiredCorePoints || []).map((item) => item.pointId).filter(Boolean),
    optionalSupportPointIds: (optionalSupportPoints || []).map((item) => item.pointId).filter(Boolean),
    blockingRequiredPointIds: Array.isArray(effectiveContract?.blockingRequiredPointIds)
      ? effectiveContract.blockingRequiredPointIds.filter(Boolean)
      : [],
    optionalSupportObligationIds: Array.isArray(effectiveContract?.optionalSupportPointIds)
      ? effectiveContract.optionalSupportPointIds.filter(Boolean)
      : [],
    lockedCoreRequiredPointIds: (lockedCoreRequiredPoints || []).map((item) => item.pointId).filter(Boolean)
  };
}

function buildPointSetIndexes(pointSets) {
  return {
    requiredCorePointIdSet: new Set(pointSets.requiredCorePointIds),
    optionalSupportPointIdSet: new Set(pointSets.optionalSupportPointIds),
    blockingRequiredPointIdSet: new Set(pointSets.blockingRequiredPointIds),
    optionalSupportObligationIdSet: new Set(pointSets.optionalSupportObligationIds),
    lockedCoreRequiredPointIdSet: new Set(pointSets.lockedCoreRequiredPointIds)
  };
}

function normalizeDraftShape(draft) {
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

function isBraceTitle(title) {
  return /^\{[^{}]+\}$/u.test(String(title || "").trim());
}

function summarizeSample(sample, prepareBody, chainBody, prepareStatus, chainStatus, prepareElapsedMs, chainElapsedMs) {
  const managedRequest = prepareBody?.managed_request_candidate?.managedRequest || null;
  const requestContext = managedRequest?.requestContext || null;
  const compiledRequestContext = requestContext?.packRuntime?.compiledRequestContext || null;
  const taskPlan = compiledRequestContext?.compiledGenerationTaskPlan || null;
  const effectiveContract = compiledRequestContext?.compiledPackContractBundle?.effectiveRequiredPointObligationContract
    || compiledRequestContext?.draftCheckContract?.effectiveRequiredPointObligationContract
    || compiledRequestContext?.draftCheckContract?.requiredPointObligationContract
    || null;
  const requiredCorePoints = Array.isArray(taskPlan?.requiredCorePoints) ? taskPlan.requiredCorePoints : [];
  const optionalSupportPoints = Array.isArray(taskPlan?.optionalSupportPoints) ? taskPlan.optionalSupportPoints : [];
  const lockedCoreRequiredPoints = Array.isArray(prepareBody?.prepare_response?.llmHandoff?.locked_core?.requiredPoints)
    ? prepareBody.prepare_response.llmHandoff.locked_core.requiredPoints
    : [];
  const pointSets = buildPointSets(requiredCorePoints, optionalSupportPoints, effectiveContract, lockedCoreRequiredPoints);
  const pointSetIndexes = buildPointSetIndexes(pointSets);

  const firstDraftCheck = chainBody?.firstDraft?.draftCheck || null;
  const firstDraftIssues = Array.isArray(firstDraftCheck?.issues)
    ? firstDraftCheck.issues.map(normalizeIssue).filter(Boolean)
    : [];
  const firstDraftIssueTypes = unique(firstDraftIssues.map((item) => item.issueType));
  const blockingIssues = firstDraftIssues.filter((item) => item.validationClass === "blocking" || item.blocksDirectPass);
  const softIssues = firstDraftIssues.filter((item) => !blockingIssues.includes(item));
  const blockingIssueTypes = unique(blockingIssues.map((item) => item.issueType));
  const softIssueTypes = unique(softIssues.map((item) => item.issueType));
  const missingRequiredPointDetails = buildMissingRequiredPointDetails(firstDraftIssues, pointSetIndexes);
  const selectedThemeId = prepareBody?.recommendation_result?.recommendedTheme?.scenario || null;
  const activeContextSummary = requestContext?.activePackRuntimeContextSummary || null;
  const promptStats = chainBody?.firstDraft?.execution?.routeMeta?.promptStats || null;
  const firstDraftDraft = normalizeDraftShape(chainBody?.firstDraft?.draft);
  const repairDraft = normalizeDraftShape(chainBody?.repair?.draft);
  const effectiveFinalDraft = repairDraft || firstDraftDraft;
  const firstDraftText = draftToText(firstDraftDraft);
  const finalDraftText = draftToText(effectiveFinalDraft);
  const allowedHelpMatch = firstMatch(firstDraftText, ALLOWED_HELP_PATTERNS)
    || firstMatch(finalDraftText, ALLOWED_HELP_PATTERNS);
  const disallowedAudienceMatch = firstMatch(firstDraftText, DISALLOWED_AUDIENCE_PATTERNS)
    || firstMatch(finalDraftText, DISALLOWED_AUDIENCE_PATTERNS);
  const firstDraftTitle = firstDraftDraft?.title || "";
  const finalDraftTitle = effectiveFinalDraft?.title || "";
  const titlePatchedLocally = Boolean(
    firstDraftTitle
    && finalDraftTitle
    && firstDraftTitle !== finalDraftTitle
    && !isBraceTitle(firstDraftTitle)
    && isBraceTitle(finalDraftTitle)
  );
  const localPatchSummary = chainBody?.deliveryDiagnostics?.localPatchSummary || null;
  const repairExecutionResult = chainBody?.repair?.repairExecutionResult || null;

  return {
    requestId: sample.input.requestId,
    inputTheme: sample.inputTheme,
    expectedTheme: sample.expectedTheme,
    grade: sample.grade,
    prepareStatus,
    prepareElapsedMs,
    chainStatus,
    chainElapsedMs,
    selectedThemeId,
    selectedThemeCorrect: selectedThemeId === sample.expectedTheme,
    unsupportedScenario: prepareBody?.prepare_response?.runtimeV2Shadow?.prepare?.failureReason === "unsupported_scenario",
    prepareBlocked: prepareBody?.prepare_response?.status !== "ready",
    enteredRunMainChain: chainStatus === 200,
    activeContextConstructionSource: activeContextSummary?.activeContextConstructionSource || null,
    contextCompletenessStatus: activeContextSummary?.contextCompletenessStatus || null,
    policySource: promptStats?.policySource
      || prepareBody?.prepare_response?.runtimeV2Shadow?.prepare?.bundleSummary?.policySource
      || null,
    promptAssemblyExecutionSource: promptStats?.promptAssemblyExecutionSource || null,
    legacyCompatibilityPath: promptStats?.legacyCompatibilityPath
      ?? requestContext?.packRuntimePolicyDiagnostics?.legacyCompatibilityPath
      ?? null,
    usedLegacyFallback: promptStats?.usedLegacyFallback
      ?? requestContext?.packRuntimePolicyDiagnostics?.usedLegacyFallback
      ?? null,
    officialOutputChanged: chainBody?.runtimeV2Shadow?.chain?.officialOutputChanged === true,
    promptPayloadLength: Number(promptStats?.promptPayloadLength || 0),
    userPromptLength: Number(promptStats?.userPromptLength || 0),
    firstDraftPassed: firstDraftCheck?.status === "pass",
    firstDraftIssueTypes,
    blockingIssueTypes,
    softIssueTypes,
    firstDraftIssues,
    missingRequiredPointDetails,
    requiredCorePoints: deepClone(requiredCorePoints),
    optionalSupportPoints: deepClone(optionalSupportPoints),
    effectiveRequiredPointObligationContract: effectiveContract ? {
      blockingRequiredPointIds: pointSets.blockingRequiredPointIds,
      optionalSupportPointIds: pointSets.optionalSupportObligationIds,
      factAdmittedOptionalPointIds: Array.isArray(effectiveContract.factAdmittedOptionalPointIds)
        ? effectiveContract.factAdmittedOptionalPointIds.filter(Boolean)
        : [],
      audienceScopedOptionalPointIds: Array.isArray(effectiveContract.audienceScopedOptionalPointIds)
        ? effectiveContract.audienceScopedOptionalPointIds.filter(Boolean)
        : []
    } : null,
    lockedCoreRequiredPoints: deepClone(lockedCoreRequiredPoints),
    lockedCoreRequiredPointIds: pointSets.lockedCoreRequiredPointIds,
    repairProviderInvoked: repairExecutionResult?.repairProviderInvoked
      ?? chainBody?.repair?.execution?.routeMeta?.providerInvoked
      ?? null,
    repairTransportInvoked: repairExecutionResult?.repairTransportInvoked
      ?? chainBody?.repair?.execution?.routeMeta?.transportInvoked
      ?? null,
    providerFailureClass: chainBody?.repair?.providerFailureClass || null,
    providerErrorCode: chainBody?.repair?.providerErrorCode || null,
    providerErrorMessageClass: chainBody?.repair?.providerErrorMessageClass || null,
    sameSignatureReason: chainBody?.repair?.sameSignatureReason || null,
    fallbackReason: chainBody?.repair?.fallbackReason || null,
    finalStatus: chainBody?.deliveryDiagnostics?.finalStatus || null,
    finalIssueTypes: Array.isArray(chainBody?.deliveryDiagnostics?.finalIssueTypes)
      ? chainBody.deliveryDiagnostics.finalIssueTypes.slice()
      : [],
    titleIssueTypes: firstDraftIssues
      .filter((issue) => TITLE_ISSUE_TYPES.has(issue.issueType))
      .map((issue) => issue.issueType),
    titleIssueBlocking: firstDraftIssues.some(
      (issue) => TITLE_ISSUE_TYPES.has(issue.issueType) && issue.validationClass === "blocking"
    ),
    firstDraftTitle,
    finalDraftTitle,
    titlePatchedLocally,
    localPatchSummary,
    allowedHelpMatch,
    disallowedAudienceMatch,
    firstDraftTextSnippet: firstDraftText.slice(0, 260),
    finalDraftTextSnippet: finalDraftText.slice(0, 260)
  };
}

function buildTargetOptionalPointSummary(sampleSummaries) {
  return TARGET_OPTIONAL_POINTS.map((target) => {
    const related = sampleSummaries.filter((sample) => sample.selectedThemeId === target.themeId);
    return {
      themeId: target.themeId,
      pointId: target.pointId,
      label: target.label,
      samples: related.map((sample) => {
        const coreIds = sample.requiredCorePoints.map((item) => item.pointId).filter(Boolean);
        const optionalIds = sample.optionalSupportPoints.map((item) => item.pointId).filter(Boolean);
        const missingLinked = sample.missingRequiredPointDetails
          .filter((item) => item.linkedPointId === target.pointId)
          .map((item) => ({
            linkedPointId: item.linkedPointId,
            inRequiredCorePoints: item.inRequiredCorePoints,
            inOptionalSupportPoints: item.inOptionalSupportPoints,
            inBlockingRequiredPointIds: item.inBlockingRequiredPointIds,
            inOptionalSupportPointIds: item.inOptionalSupportPointIds,
            inLockedCoreRequiredPoints: item.inLockedCoreRequiredPoints
          }));
        return {
          requestId: sample.requestId,
          grade: sample.grade,
          requiredCorePointIds: coreIds,
          optionalSupportPointIds: optionalIds,
          blockingRequiredPointIds: sample.effectiveRequiredPointObligationContract?.blockingRequiredPointIds || [],
          optionalSupportObligationPointIds: sample.effectiveRequiredPointObligationContract?.optionalSupportPointIds || [],
          missingRequiredPointHits: missingLinked
        };
      }),
      missingRequiredPointHitCount: related.reduce(
        (total, sample) => total + sample.missingRequiredPointDetails.filter((item) => item.linkedPointId === target.pointId).length,
        0
      )
    };
  });
}

function buildAllowedHelpSummary(sampleSummaries) {
  return sampleSummaries
    .filter((sample) => sample.allowedHelpMatch)
    .map((sample) => ({
      requestId: sample.requestId,
      selectedThemeId: sample.selectedThemeId,
      grade: sample.grade,
      matchedPhrase: sample.allowedHelpMatch,
      audienceModeMismatch: sample.blockingIssueTypes.includes("audience_mode_mismatch"),
      textSnippet: sample.firstDraftTextSnippet
    }));
}

function buildDisallowedAudienceSummary(sampleSummaries) {
  return sampleSummaries
    .filter((sample) => sample.disallowedAudienceMatch)
    .map((sample) => ({
      requestId: sample.requestId,
      selectedThemeId: sample.selectedThemeId,
      grade: sample.grade,
      matchedPhrase: sample.disallowedAudienceMatch,
      audienceModeMismatch: sample.blockingIssueTypes.includes("audience_mode_mismatch"),
      textSnippet: sample.firstDraftTextSnippet
    }));
}

function buildRemainingAudienceMismatchSummary(sampleSummaries) {
  return sampleSummaries
    .filter((sample) => sample.blockingIssueTypes.includes("audience_mode_mismatch"))
    .map((sample) => ({
      requestId: sample.requestId,
      selectedThemeId: sample.selectedThemeId,
      grade: sample.grade,
      allowedHelpMatch: sample.allowedHelpMatch,
      disallowedAudienceMatch: sample.disallowedAudienceMatch,
      firstDraftTitle: sample.firstDraftTitle,
      firstDraftTextSnippet: sample.firstDraftTextSnippet
    }));
}

function buildTitlePatchSummary(sampleSummaries) {
  return sampleSummaries
    .filter((sample) => sample.titlePatchedLocally || sample.titleIssueTypes.length > 0)
    .map((sample) => ({
      requestId: sample.requestId,
      selectedThemeId: sample.selectedThemeId,
      grade: sample.grade,
      firstDraftTitle: sample.firstDraftTitle,
      finalDraftTitle: sample.finalDraftTitle,
      titleIssueTypes: sample.titleIssueTypes,
      titleIssueBlocking: sample.titleIssueBlocking,
      repairProviderInvoked: sample.repairProviderInvoked,
      titlePatchedLocally: sample.titlePatchedLocally,
      localPatchSummary: sample.localPatchSummary
    }));
}

function buildBlockingBucket(sampleSummaries) {
  return sampleSummaries
    .filter((sample) => sample.firstDraftPassed === false)
    .map((sample) => ({
      requestId: sample.requestId,
      selectedThemeId: sample.selectedThemeId,
      grade: sample.grade,
      blockingIssueTypes: sample.blockingIssueTypes,
      linkedPointIds: sample.missingRequiredPointDetails.map((item) => item.linkedPointId).filter(Boolean),
      linkedPoints: sample.missingRequiredPointDetails,
      requiredCorePointIds: sample.requiredCorePoints.map((item) => item.pointId).filter(Boolean),
      optionalSupportPointIds: sample.optionalSupportPoints.map((item) => item.pointId).filter(Boolean),
      lockedCoreRequiredPointIds: sample.lockedCoreRequiredPointIds,
      promptPayloadLength: sample.promptPayloadLength,
      repairProviderInvoked: sample.repairProviderInvoked,
      finalStatus: sample.finalStatus
    }));
}

function buildMetrics(sampleSummaries) {
  const firstDraftPass = sampleSummaries.filter((sample) => sample.firstDraftPassed).length;
  const repairProviderInvoked = sampleSummaries.filter((sample) => sample.repairProviderInvoked === true).length;
  const missingRequiredPoint = sampleSummaries.filter(
    (sample) => sample.blockingIssueTypes.includes("missing_required_point")
  ).length;
  const audienceModeMismatch = sampleSummaries.filter(
    (sample) => sample.blockingIssueTypes.includes("audience_mode_mismatch")
  ).length;
  const dismissalTitleFormatMissingBlocking = sampleSummaries.filter(
    (sample) => sample.titleIssueBlocking
  ).length;
  const actionPointLimitExceeded = sampleSummaries.filter(
    (sample) => sample.blockingIssueTypes.includes("action_point_limit_exceeded")
  ).length;
  const promptPayloadLengthOver4200 = sampleSummaries.filter(
    (sample) => sample.promptPayloadLength > 4200
  ).length;

  return {
    total: sampleSummaries.length,
    unsupportedScenario: sampleSummaries.filter((sample) => sample.unsupportedScenario).length,
    prepareBlocked: sampleSummaries.filter((sample) => sample.prepareBlocked).length,
    runMainChain: sampleSummaries.filter((sample) => sample.enteredRunMainChain).length,
    selectedThemeCorrect: sampleSummaries.filter((sample) => sample.selectedThemeCorrect).length,
    policySourcePackPolicy: sampleSummaries.filter((sample) => sample.policySource === "pack_policy").length,
    promptAssemblyExecutionSourcePackPolicy: sampleSummaries.filter(
      (sample) => sample.promptAssemblyExecutionSource === "pack_policy"
    ).length,
    legacyCompatibilityPathTrue: sampleSummaries.filter((sample) => sample.legacyCompatibilityPath === true).length,
    usedLegacyFallbackTrue: sampleSummaries.filter((sample) => sample.usedLegacyFallback === true).length,
    officialOutputChangedTrue: sampleSummaries.filter((sample) => sample.officialOutputChanged === true).length,
    firstDraftPass,
    repairProviderInvoked,
    missingRequiredPoint,
    audienceModeMismatch,
    dismissalTitleFormatMissingBlocking,
    actionPointLimitExceeded,
    promptPayloadLengthOver4200
  };
}

function buildComparison(metrics, baselineSummary) {
  const baseline = {
    firstDraftPass: Number(baselineSummary?.pathMetrics?.firstDraftPass || 0),
    repairProviderInvoked: Number(baselineSummary?.pathMetrics?.repairProviderInvoked || 0),
    missingRequiredPoint: Number(baselineSummary?.focusIssueCounts?.missing_required_point || 0),
    audienceModeMismatch: Number(baselineSummary?.firstDraft?.blockingIssueTypes?.audience_mode_mismatch || 0),
    dismissalTitleFormatMissingBlocking: Number(baselineSummary?.firstDraft?.blockingIssueTypes?.dismissal_title_format_missing || 0),
    actionPointLimitExceeded: Number(baselineSummary?.focusIssueCounts?.action_point_limit_exceeded || 0)
  };

  return {
    baseline,
    current: {
      firstDraftPass: metrics.firstDraftPass,
      repairProviderInvoked: metrics.repairProviderInvoked,
      missingRequiredPoint: metrics.missingRequiredPoint,
      audienceModeMismatch: metrics.audienceModeMismatch,
      dismissalTitleFormatMissingBlocking: metrics.dismissalTitleFormatMissingBlocking,
      actionPointLimitExceeded: metrics.actionPointLimitExceeded
    },
    delta: {
      firstDraftPass: metrics.firstDraftPass - baseline.firstDraftPass,
      repairProviderInvoked: metrics.repairProviderInvoked - baseline.repairProviderInvoked,
      missingRequiredPoint: metrics.missingRequiredPoint - baseline.missingRequiredPoint,
      audienceModeMismatch: metrics.audienceModeMismatch - baseline.audienceModeMismatch,
      dismissalTitleFormatMissingBlocking: metrics.dismissalTitleFormatMissingBlocking - baseline.dismissalTitleFormatMissingBlocking,
      actionPointLimitExceeded: metrics.actionPointLimitExceeded - baseline.actionPointLimitExceeded
    }
  };
}

function buildSummary(rawSamples, healthStatus, baselineSummary) {
  const sampleSummaries = rawSamples.map((item) => item.analysis);
  const metrics = buildMetrics(sampleSummaries);
  const comparison = buildComparison(metrics, baselineSummary);
  const targetOptionalPoints = buildTargetOptionalPointSummary(sampleSummaries);
  const allowedHelpSummary = buildAllowedHelpSummary(sampleSummaries);
  const disallowedAudienceSummary = buildDisallowedAudienceSummary(sampleSummaries);
  const remainingAudienceMismatchSummary = buildRemainingAudienceMismatchSummary(sampleSummaries);
  const titlePatchSummary = buildTitlePatchSummary(sampleSummaries);
  const blockingBucket = buildBlockingBucket(sampleSummaries);

  return {
    generatedAt: new Date().toISOString(),
    apiBase,
    serviceHealth: healthStatus,
    paths: {
      raw: rawOutputPath,
      summary: summaryOutputPath,
      report: reportOutputPath
    },
    baselineTask107b: {
      firstDraftPass: comparison.baseline.firstDraftPass,
      repairProviderInvoked: comparison.baseline.repairProviderInvoked,
      missingRequiredPoint: comparison.baseline.missingRequiredPoint,
      audienceModeMismatch: comparison.baseline.audienceModeMismatch,
      dismissalTitleFormatMissingBlocking: comparison.baseline.dismissalTitleFormatMissingBlocking,
      actionPointLimitExceeded: comparison.baseline.actionPointLimitExceeded
    },
    metrics,
    comparison,
    focusValidation: {
      targetOptionalPoints,
      allowedHelpSummary,
      disallowedAudienceSummary,
      remainingAudienceMismatchSummary,
      titlePatchSummary
    },
    distributions: {
      policySource: countBy(sampleSummaries, (sample) => sample.policySource),
      promptAssemblyExecutionSource: countBy(sampleSummaries, (sample) => sample.promptAssemblyExecutionSource),
      activeContextConstructionSource: countBy(sampleSummaries, (sample) => sample.activeContextConstructionSource),
      contextCompletenessStatus: countBy(sampleSummaries, (sample) => sample.contextCompletenessStatus),
      finalStatus: countBy(sampleSummaries, (sample) => sample.finalStatus),
      blockingIssueTypes: countBy(
        sampleSummaries.flatMap((sample) => sample.blockingIssueTypes),
        (issueType) => issueType
      ),
      softIssueTypes: countBy(
        sampleSummaries.flatMap((sample) => sample.softIssueTypes),
        (issueType) => issueType
      ),
      repairProviderInvoked: countBy(sampleSummaries, (sample) => sample.repairProviderInvoked),
      promptPayloadLength: countBy(sampleSummaries, (sample) => sample.promptPayloadLength)
    },
    blockingBucket,
    targets: {
      architectureClean:
        metrics.unsupportedScenario === 0
        && metrics.prepareBlocked === 0
        && metrics.runMainChain === 20
        && metrics.selectedThemeCorrect === 20
        && metrics.policySourcePackPolicy === 20
        && metrics.promptAssemblyExecutionSourcePackPolicy === 20
        && metrics.legacyCompatibilityPathTrue === 0
        && metrics.usedLegacyFallbackTrue === 0
        && metrics.officialOutputChangedTrue === 0,
      firstDraftPassMet: metrics.firstDraftPass >= 16,
      repairProviderInvokedMet: metrics.repairProviderInvoked <= 4,
      missingRequiredPointMet: metrics.missingRequiredPoint <= 3,
      audienceModeMismatchMet: metrics.audienceModeMismatch <= 1,
      dismissalTitleBlockingMet: metrics.dismissalTitleFormatMissingBlocking === 0,
      actionPointLimitMet: metrics.actionPointLimitExceeded <= 3,
      promptPayloadBudgetMet: metrics.promptPayloadLengthOver4200 === 0
    }
  };
}

function buildReport(summary) {
  const lines = [];
  lines.push("# Task 108B dismissal_1m 必含点义务合同真实入口复验");
  lines.push("");
  lines.push(`- 运行时间：${summary.generatedAt}`);
  lines.push(`- 入口：POST ${apiBase}/api/v0/recommend-and-prepare + POST ${apiBase}/api/v0/run-main-chain`);
  lines.push("- 样本：沿用 task_107B 的 20 条真实 dismissal_1m 入口，输入保持一致");
  lines.push("- 口径：只走正式 API，不调用内联 runtime。");
  lines.push("");
  lines.push("## 1. 架构通路");
  lines.push("");
  lines.push(`- unsupported_scenario：${summary.metrics.unsupportedScenario}/20`);
  lines.push(`- prepare_blocked：${summary.metrics.prepareBlocked}/20`);
  lines.push(`- run-main-chain：${summary.metrics.runMainChain}/20`);
  lines.push(`- selectedThemeId 正确：${summary.metrics.selectedThemeCorrect}/20`);
  lines.push(`- policySource=pack_policy：${summary.metrics.policySourcePackPolicy}/20`);
  lines.push(`- promptAssemblyExecutionSource=pack_policy：${summary.metrics.promptAssemblyExecutionSourcePackPolicy}/20`);
  lines.push(`- legacyCompatibilityPath=true：${summary.metrics.legacyCompatibilityPathTrue}/20`);
  lines.push(`- usedLegacyFallback=true：${summary.metrics.usedLegacyFallbackTrue}/20`);
  lines.push(`- officialOutputChanged=true：${summary.metrics.officialOutputChangedTrue}/20`);
  lines.push(`- 结论：${summary.targets.architectureClean ? "架构通路仍然干净" : "架构通路存在回退或异常"}`);
  lines.push("");
  lines.push("## 2. 指标对比");
  lines.push("");
  lines.push("| 指标 | task_107B | task_108B | 目标 |");
  lines.push("|---|---:|---:|---:|");
  lines.push(`| firstDraft pass | ${summary.comparison.baseline.firstDraftPass} | ${summary.comparison.current.firstDraftPass} | >=16 |`);
  lines.push(`| repairProviderInvoked | ${summary.comparison.baseline.repairProviderInvoked} | ${summary.comparison.current.repairProviderInvoked} | <=4 |`);
  lines.push(`| missing_required_point | ${summary.comparison.baseline.missingRequiredPoint} | ${summary.comparison.current.missingRequiredPoint} | <=3 |`);
  lines.push(`| audience_mode_mismatch | ${summary.comparison.baseline.audienceModeMismatch} | ${summary.comparison.current.audienceModeMismatch} | <=1 |`);
  lines.push(`| dismissal_title_format_missing blocking | ${summary.comparison.baseline.dismissalTitleFormatMissingBlocking} | ${summary.comparison.current.dismissalTitleFormatMissingBlocking} | 0 |`);
  lines.push(`| action_point_limit_exceeded | ${summary.comparison.baseline.actionPointLimitExceeded} | ${summary.comparison.current.actionPointLimitExceeded} | <=3 |`);
  lines.push(`| promptPayloadLength > 4200 | 0 | ${summary.metrics.promptPayloadLengthOver4200} | 0 |`);
  lines.push("");
  lines.push("## 3. requiredCorePoints / optionalSupportPoints / obligation 合同");
  lines.push("");
  for (const item of summary.focusValidation.targetOptionalPoints) {
    lines.push(`### ${item.label}`);
    lines.push("");
    for (const sample of item.samples) {
      lines.push(`- ${sample.requestId} / ${sample.grade}：core=${sample.requiredCorePointIds.join(", ") || "(empty)"}；optional=${sample.optionalSupportPointIds.join(", ") || "(empty)"}；blocking=${sample.blockingRequiredPointIds.join(", ") || "(empty)"}；missing命中=${sample.missingRequiredPointHits.length}`);
    }
    lines.push(`- 总结：missing_required_point 命中 ${item.missingRequiredPointHitCount} 次。`);
    lines.push("");
  }
  lines.push("## 4. audience 边界");
  lines.push("");
  lines.push(`- audience_mode_mismatch：${summary.metrics.audienceModeMismatch}/20`);
  lines.push(`- 允许求助表达命中样本：${summary.focusValidation.allowedHelpSummary.length}`);
  for (const sample of summary.focusValidation.allowedHelpSummary) {
    lines.push(`- 允许表达：${sample.requestId} / ${sample.matchedPhrase} / audience mismatch=${sample.audienceModeMismatch}`);
  }
  lines.push(`- 家长受众转移表达命中样本：${summary.focusValidation.disallowedAudienceSummary.length}`);
  for (const sample of summary.focusValidation.disallowedAudienceSummary) {
    lines.push(`- 家长转移表达：${sample.requestId} / ${sample.matchedPhrase} / audience mismatch=${sample.audienceModeMismatch}`);
  }
  if (summary.focusValidation.remainingAudienceMismatchSummary.length > 0) {
    lines.push("- 仍残留的 audience mismatch：");
    for (const sample of summary.focusValidation.remainingAudienceMismatchSummary) {
      lines.push(`- ${sample.requestId} / ${sample.selectedThemeId} / ${sample.grade} / 允许表达=${sample.allowedHelpMatch || "(none)"} / 家长转移表达=${sample.disallowedAudienceMatch || "(none)"} / 片段=${sample.firstDraftTextSnippet}`);
    }
  }
  lines.push("");
  lines.push("## 5. 标题本地补丁");
  lines.push("");
  lines.push(`- blocking 标题问题：${summary.metrics.dismissalTitleFormatMissingBlocking}/20`);
  lines.push(`- 标题补丁观测样本：${summary.focusValidation.titlePatchSummary.length}`);
  for (const sample of summary.focusValidation.titlePatchSummary) {
    lines.push(`- ${sample.requestId} / first="${sample.firstDraftTitle}" / final="${sample.finalDraftTitle}" / titleBlocking=${sample.titleIssueBlocking} / repairProviderInvoked=${sample.repairProviderInvoked} / patched=${sample.titlePatchedLocally}`);
  }
  lines.push("");
  lines.push("## 6. 未达标失败桶");
  lines.push("");
  if (summary.blockingBucket.length === 0) {
    lines.push("- 本轮没有首稿 blocking 样本。");
  } else {
    for (const sample of summary.blockingBucket) {
      lines.push(`- ${sample.requestId} / ${sample.selectedThemeId} / ${sample.grade} / blocking=${sample.blockingIssueTypes.join(", ") || "(empty)"} / linkedPointIds=${sample.linkedPointIds.join(", ") || "(empty)"} / core=${sample.requiredCorePointIds.join(", ") || "(empty)"} / optional=${sample.optionalSupportPointIds.join(", ") || "(empty)"} / locked_core=${sample.lockedCoreRequiredPointIds.join(", ") || "(empty)"} / repair=${sample.repairProviderInvoked}`);
    }
  }
  lines.push("");
  lines.push("## 7. 结论");
  lines.push("");
  lines.push(`1. 架构通路是否仍干净：${summary.targets.architectureClean ? "是" : "否"}`);
  lines.push(`2. requiredCorePoints / optionalSupportPoints / obligation contract 是否真实对齐：${summary.focusValidation.targetOptionalPoints.every((item) => item.missingRequiredPointHitCount === 0) ? "对齐到位" : "仍有错位点"}`);
  lines.push(`3. missing_required_point 是否降到目标：${summary.targets.missingRequiredPointMet ? "是" : `否，当前 ${summary.metrics.missingRequiredPoint}/20`}`);
  lines.push(`4. audience_mode_mismatch 是否降到目标：${summary.targets.audienceModeMismatchMet ? "是" : `否，当前 ${summary.metrics.audienceModeMismatch}/20`}`);
  lines.push(`5. 标题本地补丁是否避免 LLM repair：${summary.targets.dismissalTitleBlockingMet ? "标题问题已不再作为 blocking" : "仍有标题 blocking 样本"}`);
  lines.push(`6. 首稿 pass 和 repair invoked 是否达标：${summary.targets.firstDraftPassMet && summary.targets.repairProviderInvokedMet ? "均达标" : `未同时达标，firstDraft pass=${summary.metrics.firstDraftPass}/20，repairProviderInvoked=${summary.metrics.repairProviderInvoked}/20`}`);
  lines.push(`7. 下一步只在 Pack 侧处理的失败桶：${summary.blockingBucket.length === 0 ? "暂无" : unique(summary.blockingBucket.flatMap((item) => item.blockingIssueTypes)).join(", ")}`);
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
    const sample = {
      inputTheme: baselineSample.inputTheme,
      expectedTheme: baselineSample.expectedTheme,
      grade: baselineSample.grade,
      input: baselineSample.input
    };

    const prepareStartedAt = Date.now();
    const prepareResponse = await postJson("/api/v0/recommend-and-prepare", sample.input);
    const prepareElapsedMs = Date.now() - prepareStartedAt;

    let chainResponse = { statusCode: null, body: null };
    let chainElapsedMs = 0;
    const prepareBody = prepareResponse.body;
    const handoffId = prepareBody?.prepare_response?.llmHandoffId || null;
    if (prepareResponse.statusCode === 200 && handoffId) {
      const runPayload = {
        handoffId,
        requestMeta: {
          requestId: prepareBody.prepare_response.requestId,
          sessionId: prepareBody.prepare_response.sessionId,
          traceId: prepareBody.prepare_response.llmHandoff?.request_meta?.traceId || null
        }
      };
      const chainStartedAt = Date.now();
      chainResponse = await postJson("/api/v0/run-main-chain", runPayload);
      chainElapsedMs = Date.now() - chainStartedAt;
    }

    const analysis = summarizeSample(
      sample,
      prepareBody,
      chainResponse.body,
      prepareResponse.statusCode,
      chainResponse.statusCode,
      prepareElapsedMs,
      chainElapsedMs
    );

    rawSamples.push({
      inputTheme: sample.inputTheme,
      expectedTheme: sample.expectedTheme,
      grade: sample.grade,
      input: sample.input,
      prepareStatus: prepareResponse.statusCode,
      prepareElapsedMs,
      prepare: prepareBody,
      chainStatus: chainResponse.statusCode,
      chainElapsedMs,
      chain: chainResponse.body,
      analysis
    });

    process.stderr.write(
      `[task108b] ${index + 1}/${baselineRaw.length} ${analysis.requestId} firstDraftPass=${analysis.firstDraftPassed} blocking=${analysis.blockingIssueTypes.join(",") || "(none)"} repair=${analysis.repairProviderInvoked}\n`
    );
  }

  const summary = buildSummary(rawSamples, healthStatus, baselineSummary);
  const report = buildReport(summary);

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
        metrics: summary.metrics,
        targets: summary.targets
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
