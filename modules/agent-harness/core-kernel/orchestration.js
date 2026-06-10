"use strict";

const { selectWeightedReviewItems } = require("../../dkb/product/scoring");

const ORCHESTRATION_STAGES = Object.freeze([
  {
    stageId: "evidence_collect",
    taskType: "evidence_collect",
    extraInstructions: "优先把证据缺口、冲突点、范围不清点整理成可回写 DKB 的结构化清单。"
  },
  {
    stageId: "evidence_resolve",
    taskType: "evidence_resolve",
    extraInstructions: "不要停在补证据建议，要把可联网核查的证据先推进一轮，并产出可供冲突裁决使用的证据输入。"
  },
  {
    stageId: "conflict_review",
    taskType: "conflict_review",
    extraInstructions: "严格区分真假冲突和边界问题，不要把所有分歧都当成冲突。"
  },
  {
    stageId: "pack_synthesize",
    taskType: "pack_synthesize",
    extraInstructions: "把前面两轮结果综合成 pack 初版建议，但不要越过人工审批。"
  },
  {
    stageId: "cross_review",
    taskType: "cross_review",
    extraInstructions: "对前面三轮结果做交叉复审，指出一致点、分歧点和最终建议。"
  }
]);

const AUTONOMOUS_STAGE_BATCH_CONFIG = Object.freeze({
  evidence_resolve: {
    batchSize: 4,
    maxRounds: 4,
    dynamicBudget: {
      maxBatchSize: 8,
      maxRounds: 8,
      maxProcessableCount: 64
    },
    selectionPolicy: {
      scoreField: "salvagePriorityScore",
      targetRatio: 0.58,
      highPriorityThreshold: 0.76,
      baselineThreshold: 0.48
    }
  },
  conflict_review: {
    batchSize: 6,
    maxRounds: 4,
    dynamicBudget: {
      maxBatchSize: 8,
      maxRounds: 5,
      maxProcessableCount: 40
    },
    selectionPolicy: {
      scoreField: "salvagePriorityScore",
      targetRatio: 0.72,
      highPriorityThreshold: 0.7,
      baselineThreshold: 0.54
    }
  }
});

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function shortenText(value, maxLength = 120) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}...`;
}

function compactList(items, maxItems = 6) {
  return Array.isArray(items) ? items.slice(0, maxItems) : [];
}

function projectList(items, projector, maxItems = 6) {
  return compactList(items, maxItems)
    .map((item) => projector(item))
    .filter((item) => item && Object.keys(item).length > 0);
}

function normalizePriorityRank(value) {
  const match = normalizeText(value).match(/^P(\d+)$/iu);
  if (!match) {
    return 99;
  }
  return Number.parseInt(match[1], 10);
}

function normalizeOptionalScore(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? Number(numeric.toFixed(4)) : null;
}

function readMaturityScore(item = {}) {
  return normalizeOptionalScore(item.maturityScore);
}

function readMaturityBand(item = {}) {
  return normalizeText(item.maturityBand);
}

function readPromotionClass(item = {}) {
  return normalizeText(item.promotionClass);
}

function readNextStageHint(item = {}) {
  return normalizeText(item.nextStageHint);
}

function readAutonomousSuitability(item = {}) {
  return normalizeText(item.autonomousSuitability);
}

function readLlmValueScore(item = {}) {
  return normalizeOptionalScore(item.llmValueScore);
}

function readLlmValueBand(item = {}) {
  return normalizeText(item.llmValueBand);
}

function readLlmDispatchHint(item = {}) {
  return normalizeText(item.llmDispatchHint);
}

function resolveMaturityBandRank(item = {}) {
  return {
    high: 0,
    medium: 1,
    low: 2
  }[readMaturityBand(item)] ?? 3;
}

function resolvePromotionClassRank(item = {}) {
  return {
    blocked: 0,
    verified_ready: 1,
    compiled_ready: 2,
    candidate_only: 3,
    rejected: 4
  }[readPromotionClass(item)] ?? 5;
}

function resolveAutonomousSuitabilityRank(item = {}) {
  return {
    autonomous_ready: 0,
    agent_resolution_candidate: 1,
    agent_prepare_then_human: 2,
    manual_queue_candidate: 3,
    human_only: 4,
    trace_only: 5
  }[readAutonomousSuitability(item)] ?? 6;
}

function resolveLlmValueBandRank(item = {}) {
  return {
    high: 0,
    medium: 1,
    low: 2
  }[readLlmValueBand(item)] ?? 3;
}

function resolveLlmDispatchHintRank(item = {}) {
  return {
    prioritize_llm_resolution: 0,
    neutral: 1,
    use_lightweight_validation_first: 2,
    defer_to_evidence_chain: 3
  }[readLlmDispatchHint(item)] ?? 4;
}

function resolveNextStageRank(stageId = "", item = {}) {
  const nextStageHint = readNextStageHint(item);
  if (!nextStageHint) {
    return 9;
  }
  if (stageId === "evidence_resolve") {
    return {
      evidence_resolution: 0,
      boundary_clarification: 1,
      conflict_review: 2,
      pde_review: 3,
      candidate_buffer: 4,
      human_decision: 5,
      rejected_trace: 6
    }[nextStageHint] ?? 8;
  }
  if (stageId === "conflict_review") {
    return {
      conflict_review: 0,
      boundary_clarification: 1,
      human_decision: 2,
      evidence_resolution: 3,
      pde_review: 4,
      rejected_trace: 5
    }[nextStageHint] ?? 8;
  }
  return 9;
}

function uniqueNormalizedList(values = [], maxItems = 8) {
  const output = [];
  const seen = new Set();
  for (const value of Array.isArray(values) ? values : [values]) {
    const normalized = normalizeText(value);
    if (!normalized) {
      continue;
    }
    const key = normalized.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    output.push(normalized);
    if (output.length >= maxItems) {
      break;
    }
  }
  return output;
}

function readRecentProgressSignals(item = {}) {
  return uniqueNormalizedList(item.recentProgressSignals, 6);
}

function readRecentProgressScore(item = {}) {
  return normalizeOptionalScore(item.recentProgressScore);
}

function normalizeQueueFingerprintText(value, maxLength = 160) {
  const normalized = normalizeText(value)
    .replace(/<br\s*\/?>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/[|"'`“”‘’()\[\]{}]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
  if (!normalized) {
    return "";
  }
  return normalized.length <= maxLength
    ? normalized
    : normalized.slice(0, maxLength);
}

function getIntentReviewFocus(workbenchIntent = null) {
  return Array.isArray(workbenchIntent?.reviewFocus)
    ? workbenchIntent.reviewFocus.map((item) => normalizeText(item)).filter(Boolean)
    : [];
}

function resolveQueueKindRank(queueKind, nextActionBias = null) {
  const normalizedQueueKind = normalizeText(queueKind);
  const normalizedBias = normalizeText(nextActionBias);
  const defaultRanks = {
    boundary_clarification: 0,
    evidence_gap_resolution: 1,
    conflict_review: 2
  };
  if (normalizedBias === "evidence_first") {
    return {
      evidence_gap_resolution: 0,
      conflict_review: 1,
      boundary_clarification: 2
    }[normalizedQueueKind] ?? 9;
  }
  if (normalizedBias === "conflict_first") {
    return {
      conflict_review: 0,
      boundary_clarification: 1,
      evidence_gap_resolution: 2
    }[normalizedQueueKind] ?? 9;
  }
  if (normalizedBias === "review_first") {
    return {
      boundary_clarification: 0,
      conflict_review: 1,
      evidence_gap_resolution: 2
    }[normalizedQueueKind] ?? 9;
  }
  if (normalizedBias === "synthesize_when_ready") {
    return {
      conflict_review: 0,
      evidence_gap_resolution: 1,
      boundary_clarification: 2
    }[normalizedQueueKind] ?? 9;
  }
  return defaultRanks[normalizedQueueKind] ?? 9;
}

function resolveSalvageBucketRank(item = {}) {
  const salvageBucket = normalizeText(item.salvageBucket);
  const shortlistRank = Number(item.shortlistRank);
  const bucketRank = {
    direct_compilation: 0,
    evidence_priority: 1,
    conflict_priority: 2,
    drop_recommended: 4
  }[salvageBucket];
  return compactObject({
    bucketRank: Number.isFinite(bucketRank) ? bucketRank : 3,
    shortlistRank: Number.isFinite(shortlistRank) && shortlistRank > 0 ? shortlistRank : 999
  });
}

function readSourceLineageHint(item = {}) {
  return item?.sourceLineageHint && typeof item.sourceLineageHint === "object"
    ? item.sourceLineageHint
    : {};
}

function normalizeScopeCoverageLevel(item = {}) {
  return normalizeText(readSourceLineageHint(item).scopeCoverageLevel);
}

function resolveSourceTrustWeight(item = {}) {
  return normalizeOptionalScore(
    readSourceLineageHint(item).sourceTrustWeight ?? item.sourceAuthorityScore
  );
}

function hasWeakScopeCoverage(item = {}) {
  const level = normalizeScopeCoverageLevel(item);
  return level === "none" || level === "partial";
}

function prefersRemotePublicResearchByLineage(item = {}) {
  const lineageHint = readSourceLineageHint(item);
  return item.publicWebResearchAllowed === true
    && lineageHint.containsRemoteSource === true
    && lineageHint.mixedSourceRisk !== true
    && normalizeText(lineageHint.primaryOriginType).startsWith("remote");
}

function prefersInternalEvidenceByLineage(item = {}) {
  const lineageHint = readSourceLineageHint(item);
  return item.requiresInternalMaterial === true
    && lineageHint.containsLocalSource === true
    && lineageHint.containsRemoteSource !== true;
}

function resolveSourceDispatchRank(item = {}) {
  const lineageHint = readSourceLineageHint(item);
  if (Object.keys(lineageHint).length === 0) {
    return null;
  }
  const queueKind = normalizeText(item.queueKind);
  if (prefersRemotePublicResearchByLineage(item) && hasWeakScopeCoverage(item) === false) {
    return 0;
  }
  if (prefersRemotePublicResearchByLineage(item)) {
    return 1;
  }
  if (queueKind === "conflict_review" && lineageHint.mixedSourceRisk === true) {
    return 2;
  }
  if (prefersInternalEvidenceByLineage(item) && hasWeakScopeCoverage(item) === false) {
    return 3;
  }
  if (hasWeakScopeCoverage(item)) {
    return 4;
  }
  return 5;
}

function determineQueueItemRoleHint(stageId, item = {}, workbenchIntent = null) {
  const queueKind = normalizeText(item.queueKind);
  const acquisitionMode = normalizeText(item.acquisitionMode);
  const nextActionOwner = normalizeText(item.nextActionOwner);
  const automationDisposition = normalizeText(item.automationDisposition);
  const automationAction = normalizeText(item.automationAction);
  const nextStageHint = readNextStageHint(item);
  const autonomousSuitability = readAutonomousSuitability(item);
  const llmDispatchHint = readLlmDispatchHint(item);
  const llmValueBand = readLlmValueBand(item);
  const reviewFocus = getIntentReviewFocus(workbenchIntent);
  const itemSignalText = [
    item.statement,
    item.reason,
    item.candidateType,
    item.queueKind,
    item.nextAction,
    item.nextActionOwner,
    item.automationAction
  ].map((entry) => normalizeText(entry)).filter(Boolean).join(" ");
  const boundaryFocusRequested = reviewFocus.some((entry) => entry.includes("边界") || entry.includes("范围"));
  const hasBoundarySignal = /边界|范围|定义|口径/iu.test(itemSignalText);
  const sourceLineageHint = readSourceLineageHint(item);
  const prefersPublicWebResearch = item.publicWebResearchAllowed === true
    && (
      prefersRemotePublicResearchByLineage(item)
      || sourceLineageHint.primaryConnectorType === "webpage"
      || sourceLineageHint.primaryOriginType === "remote_service"
      || sourceLineageHint.primaryOriginType === "remote_url"
      || sourceLineageHint.primaryConnectorType === "database_record_batch"
      || acquisitionMode.includes("public")
      || automationAction === "search_public_evidence"
      || nextActionOwner === "agent_autonomous"
    );
  const prefersInternalPreparation = nextActionOwner === "agent_prepare_then_human"
    || nextActionOwner === "human_only"
    || automationDisposition === "human_only"
    || item.needsHumanAfterAutomation === true
    || autonomousSuitability === "agent_prepare_then_human"
    || autonomousSuitability === "human_only";
  const prioritizeLlmResolution = llmDispatchHint === "prioritize_llm_resolution";
  const prioritizeLightweightValidation = llmDispatchHint === "use_lightweight_validation_first";
  const deferToEvidenceChain = llmDispatchHint === "defer_to_evidence_chain";
  const hasHighLlmValue = llmValueBand === "high";

  if (nextStageHint === "human_decision") {
    return "internal_evidence_analyst";
  }
  if (nextStageHint === "boundary_clarification") {
    return "boundary_analyst";
  }
  if (nextStageHint === "conflict_review") {
    return "conflict_arbiter";
  }
  if (
    nextStageHint === "evidence_resolution"
    && autonomousSuitability === "autonomous_ready"
    && item.publicWebResearchAllowed === true
  ) {
    return "web_evidence_researcher";
  }
  if (
    prioritizeLlmResolution
    && queueKind === "conflict_review"
  ) {
    return hasBoundarySignal ? "boundary_analyst" : "conflict_arbiter";
  }
  if (
    prioritizeLlmResolution
    && hasBoundarySignal
    && (queueKind === "boundary_clarification" || hasWeakScopeCoverage(item))
  ) {
    return "boundary_analyst";
  }
  if (
    prioritizeLlmResolution
    && hasHighLlmValue
    && prefersPublicWebResearch
  ) {
    return "web_evidence_researcher";
  }
  if (
    prioritizeLlmResolution
    && hasHighLlmValue
    && (prefersInternalEvidenceByLineage(item) || item.requiresInternalMaterial === true || acquisitionMode.includes("internal"))
  ) {
    return "internal_evidence_analyst";
  }
  if (
    prioritizeLightweightValidation
    && (prefersInternalEvidenceByLineage(item) || item.requiresInternalMaterial === true || acquisitionMode.includes("internal"))
  ) {
    return "internal_evidence_analyst";
  }
  if (
    deferToEvidenceChain
    && item.publicWebResearchAllowed === true
  ) {
    return "web_evidence_researcher";
  }

  if (stageId === "conflict_review" && hasBoundarySignal) {
    return "boundary_analyst";
  }
  if (
    sourceLineageHint.mixedSourceRisk === true
    && (hasBoundarySignal || hasWeakScopeCoverage(item))
    && (stageId === "conflict_review" || queueKind === "conflict_review" || queueKind === "boundary_clarification")
  ) {
    return "boundary_analyst";
  }
  if (stageId === "conflict_review" || queueKind === "conflict_review") {
    return "conflict_arbiter";
  }
  if (queueKind === "boundary_clarification" || (boundaryFocusRequested && hasBoundarySignal)) {
    return "boundary_analyst";
  }
  if (prefersInternalPreparation && (prefersInternalEvidenceByLineage(item) || item.requiresInternalMaterial === true || acquisitionMode.includes("internal"))) {
    return "internal_evidence_analyst";
  }
  if (prefersPublicWebResearch) {
    return "web_evidence_researcher";
  }
  if (prefersInternalEvidenceByLineage(item) || item.requiresInternalMaterial === true || acquisitionMode.includes("internal")) {
    return "internal_evidence_analyst";
  }
  if (item.publicWebResearchAllowed === true) {
    return "web_evidence_researcher";
  }
  return "evidence_analyst";
}

function compareAutonomousQueueItems(left = {}, right = {}, workbenchIntent = null, stageId = "") {
  const nextActionBias = normalizeText(workbenchIntent?.nextActionBias);
  const nextStageDelta = resolveNextStageRank(stageId, left) - resolveNextStageRank(stageId, right);
  if (nextStageDelta !== 0) {
    return nextStageDelta;
  }
  const autonomyDelta = resolveAutonomousSuitabilityRank(left) - resolveAutonomousSuitabilityRank(right);
  if (autonomyDelta !== 0) {
    return autonomyDelta;
  }
  const promotionDelta = resolvePromotionClassRank(left) - resolvePromotionClassRank(right);
  if (promotionDelta !== 0) {
    return promotionDelta;
  }
  const maturityBandDelta = resolveMaturityBandRank(left) - resolveMaturityBandRank(right);
  if (maturityBandDelta !== 0) {
    return maturityBandDelta;
  }
  const leftMaturityScore = readMaturityScore(left) ?? 0;
  const rightMaturityScore = readMaturityScore(right) ?? 0;
  if (leftMaturityScore !== rightMaturityScore) {
    return rightMaturityScore - leftMaturityScore;
  }
  const leftRecentProgressScore = readRecentProgressScore(left) ?? 0;
  const rightRecentProgressScore = readRecentProgressScore(right) ?? 0;
  if (leftRecentProgressScore !== rightRecentProgressScore) {
    return rightRecentProgressScore - leftRecentProgressScore;
  }
  const leftRecentProgressSignalCount = readRecentProgressSignals(left).length;
  const rightRecentProgressSignalCount = readRecentProgressSignals(right).length;
  if (leftRecentProgressSignalCount !== rightRecentProgressSignalCount) {
    return rightRecentProgressSignalCount - leftRecentProgressSignalCount;
  }
  const llmDispatchDelta = resolveLlmDispatchHintRank(left) - resolveLlmDispatchHintRank(right);
  if (llmDispatchDelta !== 0) {
    return llmDispatchDelta;
  }
  const llmValueBandDelta = resolveLlmValueBandRank(left) - resolveLlmValueBandRank(right);
  if (llmValueBandDelta !== 0) {
    return llmValueBandDelta;
  }
  const leftLlmValueScore = readLlmValueScore(left) ?? 0;
  const rightLlmValueScore = readLlmValueScore(right) ?? 0;
  if (leftLlmValueScore !== rightLlmValueScore) {
    return rightLlmValueScore - leftLlmValueScore;
  }
  const leftSourceDispatchRank = resolveSourceDispatchRank(left);
  const rightSourceDispatchRank = resolveSourceDispatchRank(right);
  if (leftSourceDispatchRank !== null && rightSourceDispatchRank !== null && leftSourceDispatchRank !== rightSourceDispatchRank) {
    return leftSourceDispatchRank - rightSourceDispatchRank;
  }
  const queueKindDelta = resolveQueueKindRank(left.queueKind, nextActionBias)
    - resolveQueueKindRank(right.queueKind, nextActionBias);
  if (queueKindDelta !== 0) {
    return queueKindDelta;
  }
  const leftSalvageRank = resolveSalvageBucketRank(left);
  const rightSalvageRank = resolveSalvageBucketRank(right);
  if (leftSalvageRank.bucketRank !== rightSalvageRank.bucketRank) {
    return leftSalvageRank.bucketRank - rightSalvageRank.bucketRank;
  }
  const leftSalvageScore = normalizeOptionalScore(left.salvagePriorityScore) ?? 0;
  const rightSalvageScore = normalizeOptionalScore(right.salvagePriorityScore) ?? 0;
  if (leftSalvageScore !== rightSalvageScore) {
    return rightSalvageScore - leftSalvageScore;
  }
  if (leftSalvageRank.shortlistRank !== rightSalvageRank.shortlistRank) {
    return leftSalvageRank.shortlistRank - rightSalvageRank.shortlistRank;
  }
  const priorityDelta = normalizePriorityRank(left.priority) - normalizePriorityRank(right.priority);
  if (priorityDelta !== 0) {
    return priorityDelta;
  }
  const leftReviewPriorityScore = normalizeOptionalScore(left.reviewPriorityScore) ?? 0;
  const rightReviewPriorityScore = normalizeOptionalScore(right.reviewPriorityScore) ?? 0;
  if (leftReviewPriorityScore !== rightReviewPriorityScore) {
    return rightReviewPriorityScore - leftReviewPriorityScore;
  }
  const leftConfidenceScore = normalizeOptionalScore(left.confidenceScore) ?? 1;
  const rightConfidenceScore = normalizeOptionalScore(right.confidenceScore) ?? 1;
  if (leftConfidenceScore !== rightConfidenceScore) {
    return leftConfidenceScore - rightConfidenceScore;
  }
  const leftAuthorityScore = resolveSourceTrustWeight(left) ?? 1;
  const rightAuthorityScore = resolveSourceTrustWeight(right) ?? 1;
  if (leftAuthorityScore !== rightAuthorityScore) {
    return rightAuthorityScore - leftAuthorityScore;
  }
  const leftWeakScopePenalty = Number(hasWeakScopeCoverage(left));
  const rightWeakScopePenalty = Number(hasWeakScopeCoverage(right));
  if (leftWeakScopePenalty !== rightWeakScopePenalty) {
    return leftWeakScopePenalty - rightWeakScopePenalty;
  }
  const leftMixedRiskPenalty = Number(readSourceLineageHint(left).mixedSourceRisk === true);
  const rightMixedRiskPenalty = Number(readSourceLineageHint(right).mixedSourceRisk === true);
  if (leftMixedRiskPenalty !== rightMixedRiskPenalty) {
    return leftMixedRiskPenalty - rightMixedRiskPenalty;
  }
  const internalDelta = Number(right.requiresInternalMaterial === true) - Number(left.requiresInternalMaterial === true);
  if (internalDelta !== 0) {
    return internalDelta;
  }
  const webDelta = Number(right.publicWebResearchAllowed === true) - Number(left.publicWebResearchAllowed === true);
  if (webDelta !== 0) {
    return webDelta;
  }
  return normalizeText(left.queueItemId).localeCompare(normalizeText(right.queueItemId), "zh-Hans-CN");
}

function compareAutonomousQueueItemsWithPriorityMemory(
  left = {},
  right = {},
  workbenchIntent = null,
  stageId = "",
  dispatchMemory = null
) {
  const leftPriorityAction = readPrioritizedCandidateAction(left, dispatchMemory);
  const rightPriorityAction = readPrioritizedCandidateAction(right, dispatchMemory);
  const leftPriorityOrder = Number.isFinite(Number(leftPriorityAction?.rankOrder)) ? Number(leftPriorityAction.rankOrder) : null;
  const rightPriorityOrder = Number.isFinite(Number(rightPriorityAction?.rankOrder)) ? Number(rightPriorityAction.rankOrder) : null;
  const leftIsPrioritized = leftPriorityOrder !== null;
  const rightIsPrioritized = rightPriorityOrder !== null;
  if (leftIsPrioritized !== rightIsPrioritized) {
    return leftIsPrioritized ? -1 : 1;
  }
  if (leftIsPrioritized && rightIsPrioritized && leftPriorityOrder !== rightPriorityOrder) {
    return leftPriorityOrder - rightPriorityOrder;
  }
  const leftRankScore = normalizeOptionalScore(leftPriorityAction?.rankScore) ?? 0;
  const rightRankScore = normalizeOptionalScore(rightPriorityAction?.rankScore) ?? 0;
  if (leftRankScore !== rightRankScore) {
    return rightRankScore - leftRankScore;
  }
  return compareAutonomousQueueItems(left, right, workbenchIntent, stageId);
}

function mergeSourceLineageHint(items = []) {
  const containsRemoteSource = items.some((item) => readSourceLineageHint(item).containsRemoteSource === true);
  const containsLocalSource = items.some((item) => readSourceLineageHint(item).containsLocalSource === true);
  const sourceRefCount = items.reduce(
    (count, item) => count + (Number(readSourceLineageHint(item).sourceRefCount) || 0),
    0
  );
  const remoteSourceCount = items.reduce(
    (count, item) => count + (Number(readSourceLineageHint(item).remoteSourceCount) || 0),
    0
  );
  const localSourceCount = items.reduce(
    (count, item) => count + (Number(readSourceLineageHint(item).localSourceCount) || 0),
    0
  );
  const unknownSourceCount = items.reduce(
    (count, item) => count + (Number(readSourceLineageHint(item).unknownSourceCount) || 0),
    0
  );
  const scopeCoverageScore = mergeScoreByPolicy(
    items.map((item) => readSourceLineageHint(item).scopeCoverageScore),
    "min"
  );
  const sourceTrustWeight = mergeScoreByPolicy(
    items.map((item) => readSourceLineageHint(item).sourceTrustWeight),
    "max"
  );
  const primarySourceType = uniqueNormalizedList(
    items.map((item) => readSourceLineageHint(item).primarySourceType),
    2
  )[0] || null;
  const primaryConnectorType = uniqueNormalizedList(
    items.map((item) => readSourceLineageHint(item).primaryConnectorType),
    2
  )[0] || null;
  const primaryOriginType = uniqueNormalizedList(
    items.map((item) => readSourceLineageHint(item).primaryOriginType),
    2
  )[0] || null;
  const scopeCoverageLevels = uniqueNormalizedList(
    items.map((item) => readSourceLineageHint(item).scopeCoverageLevel),
    3
  );
  const scopeCoverageLevel = scopeCoverageLevels.includes("none")
    ? "none"
    : scopeCoverageLevels.includes("partial")
      ? "partial"
      : scopeCoverageLevels.includes("full")
        ? "full"
        : scopeCoverageLevels[0] || null;
  return compactObject({
    sourceRefCount: sourceRefCount || null,
    containsRemoteSource,
    containsLocalSource,
    remoteSourceCount: remoteSourceCount || (containsRemoteSource ? 1 : 0),
    localSourceCount: localSourceCount || (containsLocalSource ? 1 : 0),
    unknownSourceCount: unknownSourceCount || 0,
    primarySourceType,
    primaryConnectorType,
    primaryOriginType,
    mixedSourceRisk: items.some((item) => readSourceLineageHint(item).mixedSourceRisk === true),
    scopeCoverageLevel,
    scopeCoverageScore,
    sourceTrustWeight
  });
}

function compareAutonomousQueueItemsLegacyFallback(left = {}, right = {}) {
  const leftAuthorityScore = resolveSourceTrustWeight(left) ?? 1;
  const rightAuthorityScore = resolveSourceTrustWeight(right) ?? 1;
  if (leftAuthorityScore !== rightAuthorityScore) {
    return leftAuthorityScore - rightAuthorityScore;
  }
  return normalizeText(left.queueItemId).localeCompare(normalizeText(right.queueItemId), "zh-Hans-CN");
}

function sortAutonomousQueueItems(queueItems = [], workbenchIntent = null, stageId = "") {
  return [...queueItems].sort((left, right) => compareAutonomousQueueItems(left, right, workbenchIntent, stageId));
}

function buildAutonomousQueueCompressionKey(item = {}) {
  const queueKind = normalizeText(item.queueKind) || "queue";
  const candidateType = normalizeText(item.candidateType) || "candidate";
  const statementKey = normalizeQueueFingerprintText(
    item.statement
    || compactList(item.queryHints, 2).join(" ")
  );
  const reasonKey = normalizeQueueFingerprintText(item.reason);
  if (statementKey || reasonKey) {
    return [queueKind, candidateType, statementKey || "--", reasonKey || "--"].join("::");
  }
  const candidateId = normalizeText(item.candidateId);
  if (candidateId) {
    return [queueKind, candidateType, "candidate", candidateId].join("::");
  }
  return [queueKind, candidateType, "queue", normalizeText(item.queueItemId) || "unknown"].join("::");
}

function chooseRepresentativeQueueItem(current = null, candidate = {}, workbenchIntent = null, stageId = "") {
  if (!current) {
    return candidate;
  }
  return compareAutonomousQueueItems(current, candidate, workbenchIntent, stageId) <= 0
    ? current
    : candidate;
}

function chooseHigherPriorityLabel(left = null, right = null) {
  return normalizePriorityRank(left) <= normalizePriorityRank(right) ? left : right;
}

function mergeScoreByPolicy(values = [], mode = "max") {
  const normalizedValues = values
    .map((value) => normalizeOptionalScore(value))
    .filter((value) => value !== null);
  if (normalizedValues.length === 0) {
    return null;
  }
  return mode === "min"
    ? Math.min(...normalizedValues)
    : Math.max(...normalizedValues);
}

function mergeAutonomousQueueItems(items = [], workbenchIntent = null, stageId = "") {
  const representative = items.reduce(
    (current, item) => chooseRepresentativeQueueItem(current, item, workbenchIntent, stageId),
    null
  ) || {};
  const queueItemIds = uniqueNormalizedList(items.flatMap((item) => [
    item.queueItemId,
    ...(Array.isArray(item.queueItemIds) ? item.queueItemIds : [])
  ]), 16);
  const candidateIds = uniqueNormalizedList(items.flatMap((item) => [
    item.candidateId,
    ...(Array.isArray(item.candidateIds) ? item.candidateIds : [])
  ]), 16);
  const sourceIds = uniqueNormalizedList(items.flatMap((item) => [
    item.sourceId,
    ...(Array.isArray(item.sourceIds) ? item.sourceIds : [])
  ]), 12);
  const chunkIds = uniqueNormalizedList(items.flatMap((item) => [
    item.chunkId,
    ...(Array.isArray(item.chunkIds) ? item.chunkIds : [])
  ]), 12);
  const sourceLabels = uniqueNormalizedList(items.flatMap((item) => [
    item.sourceLabel,
    ...(Array.isArray(item.sourceLabels) ? item.sourceLabels : [])
  ]), 8);
  const queryHints = uniqueNormalizedList(items.flatMap((item) => item.queryHints || []), 8);
  const expectedEvidence = uniqueNormalizedList(items.flatMap((item) => item.expectedEvidence || []), 8);
  const mergedItemCount = items.length;
  const mergedReason = uniqueNormalizedList(items.map((item) => item.reason), 3).join("；");
  const sourceLineageHint = mergeSourceLineageHint(items);
  return {
    ...representative,
    queueItemId: queueItemIds[0] || normalizeText(representative.queueItemId) || null,
    queueItemIds,
    candidateId: candidateIds[0] || normalizeText(representative.candidateId) || null,
    candidateIds,
    sourceId: sourceIds[0] || normalizeText(representative.sourceId) || null,
    sourceIds,
    chunkId: chunkIds[0] || normalizeText(representative.chunkId) || null,
    chunkIds,
    sourceLabel: sourceLabels[0] || normalizeText(representative.sourceLabel) || null,
    sourceLabels,
    queryHints,
    expectedEvidence,
    mergedItemCount,
    mergedDuplicateCount: Math.max(0, mergedItemCount - 1),
    publicWebResearchAllowed: items.some((item) => item.publicWebResearchAllowed === true),
    requiresInternalMaterial: items.some((item) => item.requiresInternalMaterial === true),
    eligibleForAutonomousLoop: items.some((item) => item.eligibleForAutonomousLoop === true),
    needsHumanAfterAutomation: items.some((item) => item.needsHumanAfterAutomation === true),
    automationScore: mergeScoreByPolicy(items.map((item) => item.automationScore), "max"),
    llmValueScore: mergeScoreByPolicy(items.map((item) => item.llmValueScore), "max"),
    llmValueBand: readLlmValueBand(representative) || null,
    llmDispatchHint: readLlmDispatchHint(representative) || null,
    salvageBucket: normalizeText(representative.salvageBucket) || null,
    salvagePriorityScore: mergeScoreByPolicy(items.map((item) => item.salvagePriorityScore), "max"),
    salvagePriorityBand: normalizeText(representative.salvagePriorityBand) || null,
    salvageNextAction: normalizeText(representative.salvageNextAction) || null,
    shortlistedForSalvage: items.some((item) => item.shortlistedForSalvage === true),
    shortlistRank: Number.isFinite(Number(representative.shortlistRank)) ? Number(representative.shortlistRank) : null,
    reviewPriorityScore: mergeScoreByPolicy(items.map((item) => item.reviewPriorityScore), "max"),
    confidenceScore: mergeScoreByPolicy(items.map((item) => item.confidenceScore), "min"),
    sourceAuthorityScore: mergeScoreByPolicy(items.map((item) => item.sourceAuthorityScore), "min"),
    maturityScore: mergeScoreByPolicy(items.map((item) => item.maturityScore), "max"),
    maturityBand: readMaturityBand(representative) || null,
    promotionClass: readPromotionClass(representative) || null,
    nextStageHint: readNextStageHint(representative) || null,
    autonomousSuitability: readAutonomousSuitability(representative) || null,
    promotionReasonCodes: uniqueNormalizedList(items.flatMap((item) => item.promotionReasonCodes || []), 12),
    sourceLineageHint,
    priority: items.reduce(
      (current, item) => chooseHigherPriorityLabel(current, normalizeText(item.priority) || null),
      normalizeText(representative.priority) || null
    ),
    reason: mergedReason || normalizeText(representative.reason) || null
  };
}

function compressAutonomousQueueItems(queueItems = [], workbenchIntent = null, stageId = "") {
  const groups = new Map();
  for (const item of Array.isArray(queueItems) ? queueItems : []) {
    const key = buildAutonomousQueueCompressionKey(item);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(item);
  }
  const compressedQueue = Array.from(groups.values()).map((items) => mergeAutonomousQueueItems(items, workbenchIntent, stageId));
  const duplicateGroupCount = compressedQueue.filter((item) => Number(item.mergedItemCount || 1) > 1).length;
  return {
    compressedQueue,
    compressionSummary: {
      policyVersion: "autonomous_queue_compression_v1",
      inputItemCount: queueItems.length,
      outputItemCount: compressedQueue.length,
      collapsedItemCount: Math.max(0, queueItems.length - compressedQueue.length),
      duplicateGroupCount
    }
  };
}

function summarizeBatchRoleProfile(batchItems = []) {
  const counts = {};
  for (const item of batchItems) {
    const roleHint = normalizeText(item.roleHint);
    if (!roleHint) {
      continue;
    }
    counts[roleHint] = (counts[roleHint] || 0) + 1;
  }
  const dominantRole = Object.entries(counts)
    .sort((left, right) => right[1] - left[1])
    .map(([roleHint]) => roleHint)[0] || null;
  return {
    dominantRole,
    roleDistribution: counts
  };
}

function resolveStageRoleExecutionPlan({
  stage = {},
  pipelineSummary = null,
  workbenchIntent = null,
  agentTaskWindow = null
} = {}) {
  const baseProfile = normalizeText(stage.taskType) || "pack_bootstrap";
  const stageId = normalizeText(stage.stageId) || baseProfile;
  const dominantRoleHint = normalizeText(agentTaskWindow?.dominantRoleHint) || null;

  if (stageId === "evidence_collect") {
    if (dominantRoleHint === "web_evidence_researcher") {
      return {
        profile: "evidence_collect_web",
        baseProfile,
        source: "agent_task_window_role_hint",
        reason: "当前批次以公开联网补证为主，切到 Web 证据整理角色，优先做权威来源检索、初筛和回写线索整理。"
      };
    }
    if (dominantRoleHint === "internal_evidence_analyst") {
      return {
        profile: "evidence_collect_internal",
        baseProfile,
        source: "agent_task_window_role_hint",
        reason: "当前批次以内部材料优先项为主，切到内部证据整理角色，避免重复做泛化外部检索。"
      };
    }
    if (dominantRoleHint === "boundary_analyst") {
      return {
        profile: "evidence_collect_boundary",
        baseProfile,
        source: "agent_task_window_role_hint",
        reason: "当前批次主要是边界澄清项，切到边界证据整理角色，优先缩小术语和适用范围。"
      };
    }
  }

  if (stageId === "evidence_resolve") {
    if (dominantRoleHint === "web_evidence_researcher") {
      return {
        profile: "evidence_resolve_web",
        baseProfile,
        source: "agent_task_window_role_hint",
        reason: "当前批次以公开联网核查为主，切到 Web 证据推进角色，优先补权威网页证据并形成可回写结论。"
      };
    }
    if (dominantRoleHint === "internal_evidence_analyst") {
      return {
        profile: "evidence_resolve_internal",
        baseProfile,
        source: "agent_task_window_role_hint",
        reason: "当前批次以内部材料核验为主，切到内部证据推进角色，优先消化内部资料与现有结构化线索。"
      };
    }
    if (dominantRoleHint === "boundary_analyst") {
      return {
        profile: "evidence_resolve_boundary",
        baseProfile,
        source: "agent_task_window_role_hint",
        reason: "当前批次主要是边界澄清项，切到边界核验角色，优先缩小定义和口径歧义。"
      };
    }
  }

  if (stageId === "conflict_review" && dominantRoleHint === "boundary_analyst") {
    return {
      profile: "conflict_review_boundary",
      baseProfile,
      source: "agent_task_window_role_hint",
      reason: "当前批次主要是边界型分歧，切到边界裁定角色，先拆开定义和适用范围，再判断是否是真冲突。"
    };
  }

  return {
    profile: baseProfile,
    baseProfile,
    source: "task_contract_default",
    reason: "当前没有触发角色切换信号，沿用该阶段的标准角色。"
  };
}

function queueItemHasWeightedScores(item = {}) {
  return normalizeOptionalScore(item.salvagePriorityScore) !== null
    || normalizeOptionalScore(item.reviewPriorityScore) !== null
    || normalizeOptionalScore(item.confidenceScore) !== null;
}

function resolveQueueItemCount(queueItemsOrCount = null) {
  if (Array.isArray(queueItemsOrCount)) {
    return queueItemsOrCount.length;
  }
  const queueItemCount = Number(queueItemsOrCount);
  return Number.isFinite(queueItemCount) && queueItemCount > 0
    ? Math.floor(queueItemCount)
    : 0;
}

function cloneStageBatchConfig(baseConfig = {}) {
  return {
    batchSize: Number(baseConfig.batchSize) || 8,
    maxRounds: Number(baseConfig.maxRounds) || 1,
    selectionPolicy: baseConfig.selectionPolicy ? { ...baseConfig.selectionPolicy } : null
  };
}

function normalizeSchedulingProfile(profile = null) {
  if (!profile || typeof profile !== "object") {
    return null;
  }
  const recommendedBatchSize = Number(profile.recommendedBatchSize);
  const recommendedParallelSlots = Number(profile.recommendedParallelSlots);
  const queuePressureScore = Number(profile.queuePressureScore);
  const normalizedProfile = compactObject({
    schemaVersion: normalizeText(profile.schemaVersion) || null,
    intakeScale: normalizeText(profile.intakeScale) || null,
    batchStrategy: normalizeText(profile.batchStrategy) || null,
    reviewStrategy: normalizeText(profile.reviewStrategy) || null,
    recommendedBatchSize: Number.isFinite(recommendedBatchSize) && recommendedBatchSize > 0
      ? Math.floor(recommendedBatchSize)
      : null,
    recommendedParallelSlots: Number.isFinite(recommendedParallelSlots) && recommendedParallelSlots > 0
      ? Math.floor(recommendedParallelSlots)
      : null,
    queuePressureScore: Number.isFinite(queuePressureScore)
      ? Number(queuePressureScore.toFixed(4))
      : null
  });
  return Object.keys(normalizedProfile).length > 0 ? normalizedProfile : null;
}

function resolveAutonomousStageBatchBudget(stageId, queueItemsOrCount = null, schedulingProfile = null, executionSteering = null) {
  const baseConfig = AUTONOMOUS_STAGE_BATCH_CONFIG[stageId];
  if (!baseConfig) {
    return null;
  }
  const queueItemCount = resolveQueueItemCount(queueItemsOrCount);
  const budget = cloneStageBatchConfig(baseConfig);
  const dynamicBudget = baseConfig.dynamicBudget || null;
  const baseBatchSize = budget.batchSize;
  const baseMaxRounds = budget.maxRounds;
  const baseProcessableCount = baseBatchSize * baseMaxRounds;
  const normalizedSchedulingProfile = normalizeSchedulingProfile(schedulingProfile);
  const maxBatchSize = Math.max(baseBatchSize, Number(dynamicBudget?.maxBatchSize) || baseBatchSize);
  const maxRoundsCap = Math.max(baseMaxRounds, Number(dynamicBudget?.maxRounds) || baseMaxRounds);
  const hardMaxProcessableCount = Math.max(
    baseProcessableCount,
    Number(dynamicBudget?.maxProcessableCount) || 0
  );

  let resolvedBatchSize = baseBatchSize;
  let resolvedMaxRounds = baseMaxRounds;
  let schedulingProfileApplied = false;
  let schedulingProfileSource = [];

  if (normalizedSchedulingProfile?.recommendedBatchSize) {
    const profileBatchSize = Math.max(
      baseBatchSize,
      Math.min(maxBatchSize, normalizedSchedulingProfile.recommendedBatchSize)
    );
    if (profileBatchSize > resolvedBatchSize) {
      resolvedBatchSize = profileBatchSize;
      schedulingProfileApplied = true;
      schedulingProfileSource.push("recommended_batch_size");
    }
  }

  if (normalizedSchedulingProfile?.queuePressureScore >= 0.72 && maxRoundsCap > resolvedMaxRounds) {
    resolvedMaxRounds = Math.max(resolvedMaxRounds, Math.min(maxRoundsCap, resolvedMaxRounds + 1));
    schedulingProfileApplied = true;
    schedulingProfileSource.push("queue_pressure_high");
  } else if (normalizedSchedulingProfile?.intakeScale === "xlarge" && maxRoundsCap > resolvedMaxRounds) {
    resolvedMaxRounds = Math.max(resolvedMaxRounds, Math.min(maxRoundsCap, resolvedMaxRounds + 1));
    schedulingProfileApplied = true;
    schedulingProfileSource.push("intake_scale_xlarge");
  }

  if (dynamicBudget && queueItemCount > (resolvedBatchSize * resolvedMaxRounds)) {
    const targetProcessableCount = Math.max(
      resolvedBatchSize * resolvedMaxRounds,
      Math.min(queueItemCount, maxBatchSize * maxRoundsCap, hardMaxProcessableCount)
    );
    resolvedMaxRounds = Math.max(
      resolvedMaxRounds,
      Math.min(maxRoundsCap, Math.ceil(targetProcessableCount / Math.max(1, resolvedBatchSize)))
    );
    resolvedBatchSize = Math.max(
      resolvedBatchSize,
      Math.min(maxBatchSize, Math.ceil(targetProcessableCount / Math.max(1, resolvedMaxRounds)))
    );
  }

  const steeringBatchBudgetProfile = executionSteering?.batchBudgetProfile && typeof executionSteering.batchBudgetProfile === "object"
    ? executionSteering.batchBudgetProfile
    : null;
  if (steeringBatchBudgetProfile) {
    const batchSizeDelta = Number(steeringBatchBudgetProfile.batchSizeDelta || 0);
    const maxRoundsDelta = Number(steeringBatchBudgetProfile.maxRoundsDelta || 0);
    if (batchSizeDelta > 0) {
      const steeringBatchSize = Math.min(maxBatchSize, resolvedBatchSize + batchSizeDelta);
      if (steeringBatchSize > resolvedBatchSize) {
        resolvedBatchSize = steeringBatchSize;
        schedulingProfileApplied = true;
        schedulingProfileSource.push(`cycle_${normalizeText(executionSteering.focusMode) || "execution"}_batch`);
      }
    }
    if (maxRoundsDelta > 0) {
      const steeringMaxRounds = Math.min(maxRoundsCap, resolvedMaxRounds + maxRoundsDelta);
      if (steeringMaxRounds > resolvedMaxRounds) {
        resolvedMaxRounds = steeringMaxRounds;
        schedulingProfileApplied = true;
        schedulingProfileSource.push(`cycle_${normalizeText(executionSteering.focusMode) || "execution"}_rounds`);
      }
    }
  }

  const resolvedProcessableCount = resolvedBatchSize * resolvedMaxRounds;
  return {
    ...budget,
    batchSize: resolvedBatchSize,
    maxRounds: resolvedMaxRounds,
    baseBatchSize,
    baseMaxRounds,
    queueItemCount,
    maxProcessableCount: resolvedProcessableCount,
    schedulingProfile: normalizedSchedulingProfile,
    schedulingProfileApplied,
    schedulingProfileSource: schedulingProfileSource.length > 0
      ? Array.from(new Set(schedulingProfileSource))
      : null,
    effectiveBatchSize: resolvedBatchSize,
    effectiveMaxRounds: resolvedMaxRounds
  };
}

function shouldMustReviewQueueItem(stageId, item = {}) {
  const queueKind = normalizeText(item.queueKind);
  const acquisitionMode = normalizeText(item.acquisitionMode);
  const reviewPriorityBand = normalizeText(item.reviewPriorityBand);
  if (reviewPriorityBand === "critical") {
    return true;
  }
  if (acquisitionMode === "local_compare_first") {
    return true;
  }
  if (item.requiresInternalMaterial === true && queueKind === "boundary_clarification") {
    return true;
  }
  if (stageId === "conflict_review" && queueKind === "conflict_review" && normalizePriorityRank(item.priority) <= 1) {
    return true;
  }
  return false;
}

function projectStageSelectionScore(item = {}, selectionPolicy = null) {
  if (!selectionPolicy || normalizeText(selectionPolicy.scoreField) !== "salvagePriorityScore") {
    return item;
  }
  const llmValueScore = readLlmValueScore(item);
  if (llmValueScore !== null) {
    const salvagePriorityScore = normalizeOptionalScore(item.salvagePriorityScore);
    if (salvagePriorityScore === null || llmValueScore > salvagePriorityScore) {
      return {
        ...item,
        salvagePriorityScore: llmValueScore,
        salvagePriorityBand: normalizeText(item.salvagePriorityBand || readLlmValueBand(item) || item.reviewPriorityBand) || null
      };
    }
  }
  if (normalizeOptionalScore(item.salvagePriorityScore) !== null) {
    return item;
  }
  const reviewPriorityScore = normalizeOptionalScore(item.reviewPriorityScore);
  if (reviewPriorityScore === null) {
    return item;
  }
  return {
    ...item,
    salvagePriorityScore: reviewPriorityScore,
    salvagePriorityBand: normalizeText(item.salvagePriorityBand || item.reviewPriorityBand) || null
  };
}

function buildAutonomousQueueSelection(stageId, queueItems = [], stageConfig = {}, workbenchIntent = null) {
  const sortedQueue = sortAutonomousQueueItems(queueItems, workbenchIntent, stageId);
  const batchSize = Number(stageConfig.batchSize) || 8;
  const maxRounds = Number(stageConfig.maxRounds) || 1;
  const maxProcessableCount = Number(stageConfig.maxProcessableCount) || (batchSize * maxRounds);
  const selectionPolicy = stageConfig.selectionPolicy || null;
  const stageSelectionQueue = sortedQueue.map((item) => projectStageSelectionScore(item, selectionPolicy));
  const canApplyWeightedSelection = Boolean(selectionPolicy)
    && sortedQueue.length > maxProcessableCount
    && stageSelectionQueue.some((item) => queueItemHasWeightedScores(item));

  if (!canApplyWeightedSelection) {
    return {
      selectedQueue: sortedQueue.slice(0, maxProcessableCount),
      selectionSummary: {
        policyVersion: "autonomous_queue_passthrough_v1",
        mode: "passthrough",
        totalItemCount: sortedQueue.length,
        selectedItemCount: Math.min(sortedQueue.length, maxProcessableCount),
        skippedItemCount: Math.max(0, sortedQueue.length - maxProcessableCount),
        overflowItemCount: Math.max(0, sortedQueue.length - maxProcessableCount),
        maxProcessableCount,
        budget: compactObject({
          batchSize,
          maxRounds,
          baseBatchSize: Number(stageConfig.baseBatchSize) || null,
          baseMaxRounds: Number(stageConfig.baseMaxRounds) || null,
          queueItemCount: Number(stageConfig.queueItemCount) || null,
          schedulingProfile: stageConfig.schedulingProfile || null,
          schedulingProfileApplied: stageConfig.schedulingProfileApplied === true,
          schedulingProfileSource: Array.isArray(stageConfig.schedulingProfileSource)
            ? stageConfig.schedulingProfileSource
            : null,
          effectiveBatchSize: Number(stageConfig.effectiveBatchSize) || null,
          effectiveMaxRounds: Number(stageConfig.effectiveMaxRounds) || null
        })
      }
    };
  }

  const weightedSelection = selectWeightedReviewItems(
    stageSelectionQueue.map((item) => ({
      ...item,
      mustReview: shouldMustReviewQueueItem(stageId, item)
    })),
    selectionPolicy
  );
  const selectedQueue = sortAutonomousQueueItems(weightedSelection.selectedItems, workbenchIntent, stageId)
    .slice(0, maxProcessableCount);

  return {
    selectedQueue,
    selectionSummary: {
      policyVersion: weightedSelection.policyVersion,
      mode: "weighted",
      scoreField: weightedSelection.scoreField,
      totalItemCount: weightedSelection.totalItemCount,
      targetCount: weightedSelection.targetCount,
      selectedItemCount: selectedQueue.length,
      skippedItemCount: Math.max(0, weightedSelection.totalItemCount - selectedQueue.length),
      overflowItemCount: Math.max(0, weightedSelection.selectedCount - selectedQueue.length),
      thresholds: weightedSelection.thresholds,
      maxProcessableCount,
      budget: compactObject({
        batchSize,
        maxRounds,
        baseBatchSize: Number(stageConfig.baseBatchSize) || null,
        baseMaxRounds: Number(stageConfig.baseMaxRounds) || null,
        queueItemCount: Number(stageConfig.queueItemCount) || null,
        schedulingProfile: stageConfig.schedulingProfile || null,
        schedulingProfileApplied: stageConfig.schedulingProfileApplied === true,
        schedulingProfileSource: Array.isArray(stageConfig.schedulingProfileSource)
          ? stageConfig.schedulingProfileSource
          : null,
        effectiveBatchSize: Number(stageConfig.effectiveBatchSize) || null,
        effectiveMaxRounds: Number(stageConfig.effectiveMaxRounds) || null
      })
    }
  };
}

function extractEvidenceWritebackQueueItems(queueSource = null) {
  if (Array.isArray(queueSource?.evidenceWriteback?.candidateTaskQueue)) {
    return queueSource.evidenceWriteback.candidateTaskQueue;
  }
  if (Array.isArray(queueSource?.candidateTaskQueue)) {
    return queueSource.candidateTaskQueue;
  }
  return [];
}

function getGovernanceLoopTaskRefs(governanceLoopRef = null) {
  return Array.isArray(governanceLoopRef?.taskRefs) ? governanceLoopRef.taskRefs : [];
}

function getGovernanceLoopPrimaryTaskRef(governanceLoopRef = null) {
  return getGovernanceLoopTaskRefs(governanceLoopRef)[0] || null;
}

function hasGovernanceLoopTaskOwner(governanceLoopRef = null, owner = "") {
  const normalizedOwner = normalizeText(owner);
  if (!normalizedOwner) {
    return false;
  }
  const distribution = governanceLoopRef?.taskNextActionOwnerDistribution || {};
  if (Number(distribution[normalizedOwner]) > 0) {
    return true;
  }
  return getGovernanceLoopTaskRefs(governanceLoopRef).some((item) => normalizeText(item?.nextActionOwner) === normalizedOwner);
}

function resolveGovernanceLoopQueueKind(governanceLoopRef = null) {
  const taskRefQueueKind = normalizeText(getGovernanceLoopPrimaryTaskRef(governanceLoopRef)?.queueKind);
  if (taskRefQueueKind) {
    return taskRefQueueKind;
  }
  const currentStage = normalizeText(governanceLoopRef?.currentStage);
  if (currentStage === "evidence_resolution") {
    return "evidence_gap_resolution";
  }
  if (currentStage === "boundary_clarification") {
    return "boundary_clarification";
  }
  if (currentStage === "conflict_review") {
    return "conflict_review";
  }
  return null;
}

function shouldIncludeGovernanceLoopQueueItem(stageId, governanceLoopRef = null) {
  const queueKind = resolveGovernanceLoopQueueKind(governanceLoopRef);
  if (!queueKind) {
    return false;
  }
  if (stageId === "evidence_resolve") {
    if (!["evidence_gap_resolution", "boundary_clarification", "conflict_review"].includes(queueKind)) {
      return false;
    }
  } else if (stageId === "conflict_review") {
    if (queueKind !== "conflict_review") {
      return false;
    }
  } else {
    return false;
  }

  const nextActionOwner = normalizeText(governanceLoopRef?.nextActionOwner);
  return governanceLoopRef?.eligibleForAutonomousLoop === true
    || hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_autonomous")
    || hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_prepare_then_human")
    || nextActionOwner === "agent_autonomous"
    || nextActionOwner === "agent_prepare_then_human";
}

function mapGovernanceLoopQueueAcquisitionMode(queueKind, governanceLoopRef = null) {
  if (queueKind === "evidence_gap_resolution") {
    return "public_web_first";
  }
  if (queueKind === "boundary_clarification") {
    return governanceLoopRef?.needsHumanAfterAutomation === true
      || hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_prepare_then_human")
      || hasGovernanceLoopTaskOwner(governanceLoopRef, "human_only")
      ? "internal_definition_first"
      : "local_compare_first";
  }
  if (queueKind === "conflict_review") {
    return "local_compare_first";
  }
  return "loop_directive";
}

function buildGovernanceLoopExpectedEvidence(queueKind, governanceLoopRef = null, decision = {}, semanticCandidate = {}) {
  const expectedEvidence = [];
  if (queueKind === "evidence_gap_resolution") {
    expectedEvidence.push("公开权威来源", "条目级证据回写");
  }
  if (queueKind === "boundary_clarification") {
    expectedEvidence.push("适用范围定义", "对象边界说明");
  }
  if (queueKind === "conflict_review") {
    expectedEvidence.push("冲突对照依据", "裁决说明");
  }
  if (normalizeText(governanceLoopRef?.evidenceResolution) === "unresolved_gap") {
    expectedEvidence.push("补齐缺失证据");
  }
  if (normalizeText(governanceLoopRef?.conflictResolution) === "boundary_conflict") {
    expectedEvidence.push("边界冲突澄清");
  }
  if (normalizeText(decision?.targetPackAreaHint)) {
    expectedEvidence.push(`影响区域:${decision.targetPackAreaHint}`);
  }
  if (normalizeText(semanticCandidate?.sourceAuthorityTier)) {
    expectedEvidence.push(`来源等级:${semanticCandidate.sourceAuthorityTier}`);
  }
  return uniqueNormalizedList(expectedEvidence, 6);
}

function buildGovernanceLoopSourceLineageHint(semanticCandidate = {}, sourceRef = {}) {
  const sourceLineageHint = semanticCandidate?.sourceLineageHint;
  if (sourceLineageHint && typeof sourceLineageHint === "object" && Object.keys(sourceLineageHint).length > 0) {
    return sourceLineageHint;
  }
  const connectorType = normalizeText(
    sourceRef?.sourceRegistryRef?.connectorType
      || sourceRef?.connectorType
      || null
  );
  const originPath = normalizeText(sourceRef?.originPath || sourceRef?.sourceRegistryRef?.originRef || null);
  const relativePath = normalizeText(sourceRef?.relativePath || null);
  const primaryOriginType = /^https?:\/\//iu.test(originPath)
    ? "remote_url"
    : connectorType.startsWith("feishu_") || connectorType.startsWith("dingtalk_") || connectorType === "database_record_batch" || connectorType === "webpage"
      ? "remote_service"
      : relativePath
        ? "local_directory"
        : originPath
          ? "local_file"
          : "unknown_origin";
  const containsRemoteSource = primaryOriginType.startsWith("remote");
  const containsLocalSource = primaryOriginType.startsWith("local");
  return compactObject({
    sourceRefCount: 1,
    containsRemoteSource,
    containsLocalSource,
    remoteSourceCount: containsRemoteSource ? 1 : 0,
    localSourceCount: containsLocalSource ? 1 : 0,
    unknownSourceCount: containsRemoteSource || containsLocalSource ? 0 : 1,
    primarySourceType: normalizeText(semanticCandidate?.sourceType || sourceRef?.sourceType) || null,
    primaryConnectorType: connectorType || null,
    primaryOriginType,
    mixedSourceRisk: false,
    scopeCoverageLevel: "unknown",
    scopeCoverageScore: null,
    sourceTrustWeight: normalizeOptionalScore(semanticCandidate?.sourceAuthorityScore)
  });
}

function buildGovernanceLoopDerivedQueueItems(stageId, queueSource = null) {
  const candidateDecisions = Array.isArray(queueSource?.buildStrategy?.candidateDecisions)
    ? queueSource.buildStrategy.candidateDecisions
    : Array.isArray(queueSource?.buildStrategy?.buildStrategyDraft?.candidateDecisions)
      ? queueSource.buildStrategy.buildStrategyDraft.candidateDecisions
      : [];
  const gradedCandidateMap = new Map(
    (queueSource?.semanticGrading?.semanticGrading?.gradedCandidates || queueSource?.semanticGrading?.gradedCandidates || [])
      .filter((item) => normalizeText(item?.candidateId))
      .map((item) => [item.candidateId, item])
  );
  const derivedItems = [];

  for (const decision of candidateDecisions) {
    const governanceLoopRef = decision?.governanceLoopRef;
    if (!shouldIncludeGovernanceLoopQueueItem(stageId, governanceLoopRef)) {
      continue;
    }
    const queueKind = resolveGovernanceLoopQueueKind(governanceLoopRef);
    const candidateId = normalizeText(decision?.candidateId || governanceLoopRef?.candidateId);
    const semanticCandidate = gradedCandidateMap.get(candidateId) || {};
    const sourceRef = Array.isArray(decision?.sourceRefs) && decision.sourceRefs[0]
      ? decision.sourceRefs[0]
      : Array.isArray(semanticCandidate?.sourceRefs) && semanticCandidate.sourceRefs[0]
        ? semanticCandidate.sourceRefs[0]
        : {};
    const statement = normalizeText(semanticCandidate?.statement || decision?.statementDigest);
    const nextAction = normalizeText(governanceLoopRef?.nextAction);
    const primaryTaskRef = getGovernanceLoopPrimaryTaskRef(governanceLoopRef);
    const nextActionOwner = normalizeText(primaryTaskRef?.nextActionOwner || governanceLoopRef?.nextActionOwner);
    const acquisitionMode = mapGovernanceLoopQueueAcquisitionMode(queueKind, governanceLoopRef);
    derivedItems.push(compactObject({
      queueItemId: `glq_${candidateId || normalizeText(governanceLoopRef?.entryId) || "unknown"}_${queueKind}`,
      taskId: buildFrontchainTaskId(
        `glq_${candidateId || normalizeText(governanceLoopRef?.entryId) || "unknown"}_${queueKind}`,
        queueKind,
        candidateId
      ),
      taskType: mapQueueKindToFrontchainTaskType(queueKind),
      taskState: normalizeText(governanceLoopRef?.loopState) === "ready" ? "ready" : "queued",
      queueKind,
      candidateId: candidateId || null,
      candidateType: normalizeText(decision?.candidateType || semanticCandidate?.candidateType) || null,
      priority: normalizeText(governanceLoopRef?.priority) || "P2",
      reviewPriorityScore: normalizeOptionalScore(semanticCandidate?.reviewPriorityScore),
      reviewPriorityBand: normalizeText(semanticCandidate?.reviewPriorityBand) || null,
      confidenceScore: normalizeOptionalScore(semanticCandidate?.confidenceScore),
      confidenceBand: normalizeText(semanticCandidate?.confidenceBand) || null,
      maturityScore: normalizeOptionalScore(governanceLoopRef?.maturityScore),
      maturityBand: normalizeText(governanceLoopRef?.maturityBand) || null,
      promotionClass: normalizeText(governanceLoopRef?.promotionClass) || null,
      nextStageHint: normalizeText(governanceLoopRef?.nextStageHint) || null,
      autonomousSuitability: normalizeText(governanceLoopRef?.autonomousSuitability) || null,
      promotionReasonCodes: uniqueNormalizedList(governanceLoopRef?.promotionReasonCodes || [], 8),
      sourceAuthorityScore: normalizeOptionalScore(semanticCandidate?.sourceAuthorityScore),
      authorityLevel: normalizeText(decision?.authorityLevel || semanticCandidate?.authorityLevel) || null,
      sourceType: normalizeText(semanticCandidate?.sourceType || sourceRef?.sourceType) || null,
      sourceLabel: shortenText(sourceRef?.title || sourceRef?.label || statement, 100) || null,
      sourceId: normalizeText(semanticCandidate?.sourceId || sourceRef?.sourceId) || null,
      chunkId: normalizeText(semanticCandidate?.chunkId || sourceRef?.chunkId) || null,
      statement: statement || null,
      reason: [nextAction, nextActionOwner].filter(Boolean).join(" / ") || "治理循环要求继续推进当前条目。",
      acquisitionMode,
      publicWebResearchAllowed: acquisitionMode === "public_web_first",
      requiresInternalMaterial: acquisitionMode !== "public_web_first",
      automationDisposition: normalizeText(governanceLoopRef?.automationDisposition) || null,
      automationAction: normalizeText(governanceLoopRef?.automationAction) || nextAction || null,
      eligibleForAutonomousLoop: governanceLoopRef?.eligibleForAutonomousLoop === true
        || hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_autonomous")
        || hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_prepare_then_human"),
      needsHumanAfterAutomation: governanceLoopRef?.needsHumanAfterAutomation === true
        || hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_prepare_then_human")
        || hasGovernanceLoopTaskOwner(governanceLoopRef, "human_only"),
      nextActionOwner: nextActionOwner || null,
      sourceLineageHint: buildGovernanceLoopSourceLineageHint(semanticCandidate, sourceRef),
      queryHints: uniqueNormalizedList([
        statement,
        nextAction,
        ...compactList(decision?.reasons, 3)
      ], 6),
      expectedEvidence: buildGovernanceLoopExpectedEvidence(queueKind, governanceLoopRef, decision, semanticCandidate),
      queueSource: "governance_loop"
    }));
  }

  return derivedItems;
}

function selectStageQueueItems(stageId, queueItems = []) {
  if (stageId === "evidence_resolve") {
    return queueItems.filter((item) => (
      item.queueKind === "evidence_gap_resolution"
      || item.queueKind === "conflict_review"
      || item.queueKind === "boundary_clarification"
    ));
  }
  if (stageId === "conflict_review") {
    return queueItems.filter((item) => item.queueKind === "conflict_review");
  }
  return [];
}

function getOrchestrationStages() {
  return ORCHESTRATION_STAGES.map((stage) => ({ ...stage }));
}

function getAutonomousStageBatchConfig(stageId) {
  const config = AUTONOMOUS_STAGE_BATCH_CONFIG[stageId];
  if (!config) {
    return null;
  }
  return cloneStageBatchConfig(config);
}

function summarizeOrchestrationStageResult(stageResult = {}) {
  return compactObject({
    stageId: stageResult.stageId || null,
    taskType: stageResult.taskType || null,
    profile: stageResult.agentResponse?.profile || null,
    model: stageResult.agentResponse?.model || null,
    finalKeys: stageResult.finalResponseJson && typeof stageResult.finalResponseJson === "object"
      ? Object.keys(stageResult.finalResponseJson).slice(0, 12)
      : []
  });
}

function buildOrchestrationContext({
  orchestrationId,
  stageOrder,
  stageResults
}) {
  return {
    orchestrationId,
    stageOrder,
    completedStageCount: stageResults.length,
    stageResults: stageResults.map((item) => summarizeOrchestrationStageResult(item))
  };
}

function buildStageTaskPayload({
  stage,
  payload,
  businessGoal,
  outputDir,
  pipelineResult,
  businessKnowledgeBaseResult,
  evidenceWritebackResult,
  stageResults,
  orchestrationStages,
  orchestrationId,
  agentTaskWindow = null,
  externalResearch = null,
  executionSteering = null
} = {}) {
  const orchestrationContext = buildOrchestrationContext({
    orchestrationId,
    stageOrder: orchestrationStages.map((item) => item.stageId),
    stageResults
  });
  const evidenceResolution = stageResults.find((item) => item.stageId === "evidence_resolve")?.finalResponseJson || null;
  const conflictReview = stageResults.find((item) => item.stageId === "conflict_review")?.finalResponseJson || null;
  const packSynthesis = stageResults.find((item) => item.stageId === "pack_synthesize")?.finalResponseJson || null;
  const roleExecutionPlan = resolveStageRoleExecutionPlan({
    stage,
    pipelineSummary: pipelineResult?.pipelineSummary || null,
    workbenchIntent: payload.workbenchIntent || null,
    agentTaskWindow
  });
  const trustContext = compactObject({
    pipelineCurrentTrustSnapshot: pipelineResult?.pipelineSummary?.currentTrustSnapshot || null,
    stageTrustSnapshots: pipelineResult?.pipelineSummary?.stageTrustSnapshots || null,
    knowledgeBase: businessKnowledgeBaseResult?.knowledgeBase?.trustSnapshot || null,
    semantic: pipelineResult?.stageResults?.semantic?.semanticGrading?.trustSnapshot || null,
    strategy: pipelineResult?.stageResults?.strategy?.buildStrategyDraft?.trustSnapshot || null,
    patch: pipelineResult?.stageResults?.patch?.patchCandidate?.trustSnapshot || null,
    blueprint: pipelineResult?.stageResults?.blueprint?.blueprintCandidate?.trustSnapshot || null,
    assetGraph: pipelineResult?.stageResults?.assetGraph?.assetGraphCandidate?.trustSnapshot || null,
    assetBundle: pipelineResult?.stageResults?.assetBundle?.assetBundleCandidate?.trustSnapshot || null
  });
  const agentTaskBus = buildFrontchainAgentTaskBus({
    stageId: stage.stageId,
    orchestrationId,
    agentTaskWindow,
    knowledgeBase: businessKnowledgeBaseResult?.knowledgeBase || null
  });
  return {
    taskType: stage.taskType,
    businessGoal,
    businessGoalResolution: payload.businessGoalResolution || null,
    workbenchIntent: payload.workbenchIntent || null,
    executionSteering: executionSteering || null,
    businessConstraints: payload.businessConstraints || "",
    extraInstructions: [
      payload.extraInstructions,
      stage.extraInstructions,
      executionSteering?.reason ? `当前循环执行策略：${executionSteering.reason}` : "",
      agentTaskWindow?.dominantRoleHint ? `当前批次角色侧重：${agentTaskWindow.dominantRoleHint}` : "",
      roleExecutionPlan?.reason ? `当前角色策略：${roleExecutionPlan.reason}` : "",
      stage.planReason ? `当前阶段被选中的原因：${stage.planReason}` : ""
    ].filter(Boolean).join("\n"),
    roleProfileOverride: roleExecutionPlan.profile,
    roleProfileReason: roleExecutionPlan.reason,
    llmBinding: payload.llmBinding || null,
    llmStrategy: payload.llmStrategy || null,
    llmBindingAppliedScopes: Array.isArray(payload.llmBindingAppliedScopes)
      ? payload.llmBindingAppliedScopes
      : null,
    contextAssemblyOverride: payload.contextAssemblyOverride || null,
    sourceMode: payload.sourceMode || null,
    sourceRoot: payload.sourceRoot,
    registryRoot: payload.registryRoot || null,
    outputDir,
    topK: payload.topK || null,
    pdeInputContract: pipelineResult.stageResults.pdeInputContract || null,
    sourceCandidatePool: pipelineResult.stageResults.candidate,
    semanticGrading: pipelineResult.stageResults.semantic,
    buildStrategy: pipelineResult.stageResults.strategy,
    packPatch: pipelineResult.stageResults.patch,
    reviewWorkbench: pipelineResult.stageResults.review || null,
    candidateSalvageShortlist: pipelineResult.stageResults.candidateSalvageShortlist || null,
    blueprintCandidate: pipelineResult.stageResults.blueprint,
    assetGraphCandidate: pipelineResult.stageResults.assetGraph,
    assetBundleCandidate: pipelineResult.stageResults.assetBundle,
    knowledgeBase: businessKnowledgeBaseResult.knowledgeBase,
    evidenceWriteback: evidenceWritebackResult?.evidenceWriteback || null,
    evidenceResolution,
    conflictReview,
    packSynthesis,
    trustContext,
    governanceFeedback: compactList(payload.governanceFeedback, 6),
    orchestration: orchestrationContext,
    agentTaskWindow,
    agentTaskBus,
    externalResearch,
    roleExecutionPlan
  };
}

function buildAutonomousStageTaskQueue(
  stageId,
  queueSource = null,
  workbenchIntent = null,
  schedulingProfile = null,
  executionSteering = null
) {
  const queueItems = extractEvidenceWritebackQueueItems(queueSource);
  const stageCanonicalQueueItems = selectStageQueueItems(stageId, queueItems);
  const mergedQueueItems = stageCanonicalQueueItems.length > 0
    ? queueItems
    : [...queueItems, ...buildGovernanceLoopDerivedQueueItems(stageId, queueSource)];
  const selectedQueueItems = selectStageQueueItems(stageId, mergedQueueItems);
  const compression = compressAutonomousQueueItems(selectedQueueItems, workbenchIntent, stageId);
  const compressedQueueItems = compression.compressedQueue;
  const stageConfig = getAutonomousStageBatchConfig(stageId)
    ? resolveAutonomousStageBatchBudget(stageId, compressedQueueItems, schedulingProfile, executionSteering)
    : null;
  if (!stageConfig) {
    const passthroughQueue = sortAutonomousQueueItems(compressedQueueItems, workbenchIntent, stageId);
    passthroughQueue.selectionSummary = {
      policyVersion: "autonomous_queue_passthrough_v1",
      mode: "passthrough",
      totalItemCount: compressedQueueItems.length,
      selectedItemCount: compressedQueueItems.length,
      skippedItemCount: 0,
      overflowItemCount: 0,
      maxProcessableCount: compressedQueueItems.length,
      compression: compression.compressionSummary
    };
    return passthroughQueue;
  }
  const selection = buildAutonomousQueueSelection(
    stageId,
    compressedQueueItems,
    stageConfig,
    workbenchIntent
  );
  const queueWithSelectionSummary = selection.selectedQueue.map((item, index) => ({
    ...item,
    queueRank: index + 1
  }));
  queueWithSelectionSummary.selectionSummary = {
    ...selection.selectionSummary,
    compression: compression.compressionSummary
  };
  return queueWithSelectionSummary;
}

function projectAgentTaskWindowItems(stageId, batchItems = [], workbenchIntent = null) {
  return projectList(
    batchItems,
    (item) => compactObject({
      taskId: buildFrontchainTaskId(item),
      taskType: mapQueueKindToFrontchainTaskType(item.queueKind),
      queueItemId: normalizeText(item.queueItemId) || null,
      queueKind: normalizeText(item.queueKind) || null,
      candidateId: normalizeText(item.candidateId) || null,
      candidateType: normalizeText(item.candidateType) || null,
      priority: normalizeText(item.priority) || null,
      acquisitionMode: normalizeText(item.acquisitionMode) || null,
      publicWebResearchAllowed: item.publicWebResearchAllowed === true,
      requiresInternalMaterial: item.requiresInternalMaterial === true,
      automationDisposition: normalizeText(item.automationDisposition) || null,
      automationAction: normalizeText(item.automationAction) || null,
      automationScore: normalizeOptionalScore(item.automationScore),
      automationTier: normalizeText(item.automationTier) || null,
      eligibleForAutonomousLoop: item.eligibleForAutonomousLoop === true,
      needsHumanAfterAutomation: item.needsHumanAfterAutomation === true,
      llmValueScore: readLlmValueScore(item),
      llmValueBand: readLlmValueBand(item) || null,
      llmDispatchHint: readLlmDispatchHint(item) || null,
      dispatchProfile: item.dispatchProfile || buildTaskDispatchProfile(item),
      nextActionOwner: normalizeText(item.nextActionOwner) || null,
      authorityLevel: normalizeText(item.authorityLevel) || null,
      sourceAuthorityScore: normalizeOptionalScore(item.sourceAuthorityScore),
      sourceType: normalizeText(item.sourceType) || null,
      confidenceScore: normalizeOptionalScore(item.confidenceScore),
      confidenceBand: normalizeText(item.confidenceBand) || null,
      reviewPriorityScore: normalizeOptionalScore(item.reviewPriorityScore),
      reviewPriorityBand: normalizeText(item.reviewPriorityBand) || null,
      carryForwardRoundCount: Number.isFinite(Number(item.carryForwardRoundCount))
        ? Number(item.carryForwardRoundCount)
        : null,
      externalResearchStatus: normalizeText(item.externalResearchStatus) || null,
      externalResearchAttemptCount: Number.isFinite(Number(item.externalResearchAttemptCount))
        ? Number(item.externalResearchAttemptCount)
        : null,
      externalResearchFindingCount: Number.isFinite(Number(item.externalResearchFindingCount))
        ? Number(item.externalResearchFindingCount)
        : null,
      externalResearchHighAuthorityFindingCount: Number.isFinite(Number(item.externalResearchHighAuthorityFindingCount))
        ? Number(item.externalResearchHighAuthorityFindingCount)
        : null,
      recentProgressScore: readRecentProgressScore(item),
      recentProgressSignals: readRecentProgressSignals(item),
      maturityScore: readMaturityScore(item),
      maturityBand: readMaturityBand(item) || null,
      promotionClass: readPromotionClass(item) || null,
      nextStageHint: readNextStageHint(item) || null,
      autonomousSuitability: readAutonomousSuitability(item) || null,
      promotionReasonCodes: compactList(item.promotionReasonCodes, 6),
      salvageBucket: normalizeText(item.salvageBucket) || null,
      salvagePriorityScore: normalizeOptionalScore(item.salvagePriorityScore),
      salvagePriorityBand: normalizeText(item.salvagePriorityBand) || null,
      salvageNextAction: normalizeText(item.salvageNextAction) || null,
      shortlistedForSalvage: item.shortlistedForSalvage === true,
      sourceLineageHint: compactObject({
        containsRemoteSource: readSourceLineageHint(item).containsRemoteSource === true,
        containsLocalSource: readSourceLineageHint(item).containsLocalSource === true,
        primarySourceType: normalizeText(readSourceLineageHint(item).primarySourceType) || null,
        primaryConnectorType: normalizeText(readSourceLineageHint(item).primaryConnectorType) || null,
        primaryOriginType: normalizeText(readSourceLineageHint(item).primaryOriginType) || null,
        mixedSourceRisk: readSourceLineageHint(item).mixedSourceRisk === true,
        scopeCoverageLevel: normalizeText(readSourceLineageHint(item).scopeCoverageLevel) || null,
        scopeCoverageScore: normalizeOptionalScore(readSourceLineageHint(item).scopeCoverageScore),
        sourceTrustWeight: normalizeOptionalScore(readSourceLineageHint(item).sourceTrustWeight)
      }),
      sourceLabel: shortenText(item.sourceLabel, 100) || null,
      mergedItemCount: Number.isFinite(Number(item.mergedItemCount)) ? Number(item.mergedItemCount) : 1,
      mergedDuplicateCount: Number.isFinite(Number(item.mergedDuplicateCount)) ? Number(item.mergedDuplicateCount) : 0,
      sourceId: normalizeText(item.sourceId) || null,
      chunkId: normalizeText(item.chunkId) || null,
      queueRank: Number.isFinite(Number(item.queueRank)) ? Number(item.queueRank) : null,
      statement: shortenText(item.statement, 120) || null,
      reason: shortenText(item.reason, 120) || null,
      roleHint: determineQueueItemRoleHint(stageId, item, workbenchIntent),
      queryHints: compactList(item.queryHints, 4).map((entry) => shortenText(entry, 80)),
      expectedEvidence: compactList(item.expectedEvidence, 4).map((entry) => shortenText(entry, 80))
    }),
    16
  );
}

function mapQueueKindToFrontchainTaskType(queueKind) {
  const normalizedQueueKind = normalizeText(queueKind);
  if (normalizedQueueKind === "evidence_gap_resolution") {
    return "evidence_resolution_task";
  }
  if (normalizedQueueKind === "conflict_review") {
    return "conflict_review_task";
  }
  if (normalizedQueueKind === "boundary_clarification") {
    return "boundary_clarification_task";
  }
  return "frontchain_review_task";
}

function buildFrontchainTaskId(item = {}) {
  const queueItemId = normalizeText(item.queueItemId);
  if (queueItemId) {
    return `frontchain_${queueItemId}`;
  }
  const queueKind = normalizeText(item.queueKind) || "generic";
  const candidateId = normalizeText(item.candidateId) || "candidate";
  return `frontchain_${queueKind}_${candidateId}`;
}

function buildEntryGovernanceEntryMap(knowledgeBase = null) {
  const entryQueue = Array.isArray(knowledgeBase?.entryGovernanceLoop?.entryQueue)
    ? knowledgeBase.entryGovernanceLoop.entryQueue
    : Array.isArray(knowledgeBase?.entryGovernanceLoop?.sampleEntryQueue)
      ? knowledgeBase.entryGovernanceLoop.sampleEntryQueue
      : [];
  return new Map(
    entryQueue
      .map((item) => [normalizeText(item.candidateId), item])
      .filter(([candidateId]) => candidateId)
  );
}

function inferFrontchainTaskState(task = {}, entry = null) {
  const externalResearchStatus = normalizeText(task.externalResearchStatus);
  if (externalResearchStatus === "researched") {
    return task.needsHumanAfterAutomation === true
      ? "await_human_review"
      : "researched";
  }
  if (normalizeText(task.nextActionOwner) === "human_only" || normalizeText(entry?.nextActionOwner) === "human_only") {
    return "human_waiting";
  }
  if (task.eligibleForAutonomousLoop === true || normalizeText(entry?.nextActionOwner) === "agent_autonomous") {
    return "ready";
  }
  if (normalizeText(task.automationDisposition) === "auto_prepare_then_human") {
    return "preparing";
  }
  return "queued";
}

function buildTaskDispatchProfile(task = {}) {
  return compactObject({
    llm: compactObject({
      valueScore: readLlmValueScore(task),
      valueBand: readLlmValueBand(task) || null,
      dispatchHint: readLlmDispatchHint(task) || null
    }),
    lifecycle: compactObject({
      maturityScore: readMaturityScore(task),
      maturityBand: readMaturityBand(task) || null,
      promotionClass: readPromotionClass(task) || null,
      nextStageHint: readNextStageHint(task) || null,
      autonomousSuitability: readAutonomousSuitability(task) || null
    }),
    salvage: compactObject({
      bucket: normalizeText(task.salvageBucket) || null,
      priorityScore: normalizeOptionalScore(task.salvagePriorityScore),
      priorityBand: normalizeText(task.salvagePriorityBand) || null,
      nextAction: normalizeText(task.salvageNextAction) || null,
      shortlisted: task.shortlistedForSalvage === true
    }),
    review: compactObject({
      routingHint: normalizeText(task.reviewRoutingHint) || null,
      priorityScore: normalizeOptionalScore(task.reviewPriorityScore),
      priorityBand: normalizeText(task.reviewPriorityBand) || null,
      confidenceScore: normalizeOptionalScore(task.confidenceScore),
      confidenceBand: normalizeText(task.confidenceBand) || null,
      authorityLevel: normalizeText(task.authorityLevel) || null,
      sourceAuthorityScore: normalizeOptionalScore(task.sourceAuthorityScore)
    }),
    execution: compactObject({
      acquisitionMode: normalizeText(task.acquisitionMode) || null,
      automationDisposition: normalizeText(task.automationDisposition) || null,
      automationAction: normalizeText(task.automationAction) || null,
      nextActionOwner: normalizeText(task.nextActionOwner) || null,
      publicWebResearchAllowed: task.publicWebResearchAllowed === true,
      requiresInternalMaterial: task.requiresInternalMaterial === true,
      eligibleForAutonomousLoop: task.eligibleForAutonomousLoop === true,
      needsHumanAfterAutomation: task.needsHumanAfterAutomation === true
    }),
    trust: compactObject({
      evidenceStatus: normalizeText(task.evidenceStatus) || null,
      conflictStatus: normalizeText(task.conflictStatus) || null,
      scopeStatus: normalizeText(task.scopeStatus) || null,
      recentProgressScore: readRecentProgressScore(task),
      recentProgressSignals: readRecentProgressSignals(task)
    }),
    sourceLineage: compactObject({
      containsRemoteSource: readSourceLineageHint(task).containsRemoteSource === true,
      containsLocalSource: readSourceLineageHint(task).containsLocalSource === true,
      primarySourceType: normalizeText(readSourceLineageHint(task).primarySourceType) || null,
      primaryConnectorType: normalizeText(readSourceLineageHint(task).primaryConnectorType) || null,
      primaryOriginType: normalizeText(readSourceLineageHint(task).primaryOriginType) || null,
      mixedSourceRisk: readSourceLineageHint(task).mixedSourceRisk === true,
      scopeCoverageLevel: normalizeText(readSourceLineageHint(task).scopeCoverageLevel) || null,
      sourceTrustWeight: normalizeOptionalScore(readSourceLineageHint(task).sourceTrustWeight)
    })
  });
}

function resolveDominantSummaryValue(values = [], priorityOrder = {}) {
  const counts = new Map();
  for (const value of values) {
    const normalized = normalizeText(value);
    if (!normalized) {
      continue;
    }
    counts.set(normalized, (counts.get(normalized) || 0) + 1);
  }
  if (counts.size === 0) {
    return null;
  }
  return Array.from(counts.entries())
    .sort((left, right) => {
      if (left[1] !== right[1]) {
        return right[1] - left[1];
      }
      const leftRank = priorityOrder[left[0]] ?? 99;
      const rightRank = priorityOrder[right[0]] ?? 99;
      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }
      return left[0].localeCompare(right[0], "zh-Hans-CN");
    })[0][0];
}

function summarizeDispatchProfileQueue(queueItems = []) {
  const items = compactList(Array.isArray(queueItems) ? queueItems : [], queueItems.length || 0);
  if (items.length === 0) {
    return null;
  }
  const profiles = items.map((item) => item.dispatchProfile || buildTaskDispatchProfile(item));
  const dispatchHints = profiles.map((profile) => profile.llm?.dispatchHint);
  const nextStageHints = profiles.map((profile) => profile.lifecycle?.nextStageHint);
  const autonomousSuitabilities = profiles.map((profile) => profile.lifecycle?.autonomousSuitability);
  const acquisitionModes = profiles.map((profile) => profile.execution?.acquisitionMode);

  return compactObject({
    summarizedItemCount: items.length,
    highLlmValueItemCount: profiles.filter((profile) => normalizeText(profile.llm?.valueBand) === "high").length,
    prioritizeLlmResolutionItemCount: profiles.filter(
      (profile) => normalizeText(profile.llm?.dispatchHint) === "prioritize_llm_resolution"
    ).length,
    lightweightValidationFirstItemCount: profiles.filter(
      (profile) => normalizeText(profile.llm?.dispatchHint) === "use_lightweight_validation_first"
    ).length,
    deferToEvidenceChainItemCount: profiles.filter(
      (profile) => normalizeText(profile.llm?.dispatchHint) === "defer_to_evidence_chain"
    ).length,
    autonomousReadyItemCount: profiles.filter(
      (profile) => normalizeText(profile.lifecycle?.autonomousSuitability) === "autonomous_ready"
    ).length,
    agentResolutionCandidateItemCount: profiles.filter(
      (profile) => normalizeText(profile.lifecycle?.autonomousSuitability) === "agent_resolution_candidate"
    ).length,
    humanGateItemCount: profiles.filter((profile) => (
      ["agent_prepare_then_human", "manual_queue_candidate", "human_only"].includes(
        normalizeText(profile.lifecycle?.autonomousSuitability)
      )
      || normalizeText(profile.execution?.nextActionOwner) === "human_only"
      || normalizeText(profile.execution?.nextActionOwner) === "agent_prepare_then_human"
      || profile.execution?.needsHumanAfterAutomation === true
    )).length,
    publicResearchPreferredItemCount: profiles.filter(
      (profile) => profile.execution?.publicWebResearchAllowed === true
    ).length,
    internalMaterialPreferredItemCount: profiles.filter(
      (profile) => profile.execution?.requiresInternalMaterial === true
    ).length,
    mixedSourceRiskItemCount: profiles.filter(
      (profile) => profile.sourceLineage?.mixedSourceRisk === true
    ).length,
    weakScopeCoverageItemCount: profiles.filter((profile) => (
      ["none", "partial"].includes(normalizeText(profile.sourceLineage?.scopeCoverageLevel))
    )).length,
    dominantDispatchHint: resolveDominantSummaryValue(dispatchHints, {
      prioritize_llm_resolution: 0,
      defer_to_evidence_chain: 1,
      use_lightweight_validation_first: 2,
      neutral: 3
    }),
    dominantNextStageHint: resolveDominantSummaryValue(nextStageHints, {
      evidence_resolution: 0,
      conflict_review: 1,
      boundary_clarification: 2,
      pde_review: 3,
      human_decision: 4,
      candidate_buffer: 5,
      rejected_trace: 6
    }),
    dominantAutonomousSuitability: resolveDominantSummaryValue(autonomousSuitabilities, {
      autonomous_ready: 0,
      agent_resolution_candidate: 1,
      agent_prepare_then_human: 2,
      manual_queue_candidate: 3,
      human_only: 4,
      trace_only: 5
    }),
    dominantAcquisitionMode: resolveDominantSummaryValue(acquisitionModes, {
      public_web_first: 0,
      internal_material_first: 1,
      internal_definition_first: 2,
      local_compare_first: 3,
      mixed_research: 4,
      loop_directive: 5
    })
  });
}

function buildFrontchainAgentTaskRecord(task = {}, entry = null, stageId = null) {
  const dispatchProfile = buildTaskDispatchProfile(task);
  return compactObject({
    taskId: buildFrontchainTaskId(task),
    taskType: normalizeText(task.taskType) || mapQueueKindToFrontchainTaskType(task.queueKind),
    stageId: normalizeText(stageId || task.stageId) || null,
    queueItemId: normalizeText(task.queueItemId) || null,
    queueKind: normalizeText(task.queueKind) || null,
    candidateId: normalizeText(task.candidateId) || null,
    candidateType: normalizeText(task.candidateType) || null,
    entryId: normalizeText(entry?.entryId) || null,
    entryStage: normalizeText(entry?.currentStage) || null,
    entryLoopState: normalizeText(entry?.loopState) || null,
    priority: normalizeText(task.priority) || null,
    taskState: inferFrontchainTaskState(task, entry),
    nextActionOwner: normalizeText(task.nextActionOwner || entry?.nextActionOwner) || null,
    roleHint: normalizeText(task.roleHint) || null,
    statement: shortenText(task.statement, 120) || null,
    reason: shortenText(task.reason, 120) || null,
    sourceLabel: shortenText(task.sourceLabel, 100) || null,
    sourceId: normalizeText(task.sourceId) || null,
    chunkId: normalizeText(task.chunkId) || null,
    trustSignals: compactObject({
      evidenceStatus: dispatchProfile.trust?.evidenceStatus || null,
      conflictStatus: dispatchProfile.trust?.conflictStatus || null,
      scopeStatus: dispatchProfile.trust?.scopeStatus || null,
      authorityLevel: dispatchProfile.review?.authorityLevel || null,
      confidenceScore: dispatchProfile.review?.confidenceScore ?? null,
      reviewPriorityScore: dispatchProfile.review?.priorityScore ?? null,
      recentProgressScore: dispatchProfile.trust?.recentProgressScore ?? null,
      recentProgressSignals: dispatchProfile.trust?.recentProgressSignals || null,
      maturityScore: dispatchProfile.lifecycle?.maturityScore ?? null,
      maturityBand: dispatchProfile.lifecycle?.maturityBand || null,
      promotionClass: dispatchProfile.lifecycle?.promotionClass || null,
      nextStageHint: dispatchProfile.lifecycle?.nextStageHint || null,
      autonomousSuitability: dispatchProfile.lifecycle?.autonomousSuitability || null,
      salvageBucket: dispatchProfile.salvage?.bucket || null,
      salvagePriorityScore: dispatchProfile.salvage?.priorityScore ?? null,
      shortlistedForSalvage: dispatchProfile.salvage?.shortlisted === true
    }),
    executionProfile: compactObject({
      acquisitionMode: dispatchProfile.execution?.acquisitionMode || null,
      automationDisposition: dispatchProfile.execution?.automationDisposition || null,
      automationAction: dispatchProfile.execution?.automationAction || null,
      publicWebResearchAllowed: dispatchProfile.execution?.publicWebResearchAllowed === true,
      requiresInternalMaterial: dispatchProfile.execution?.requiresInternalMaterial === true,
      eligibleForAutonomousLoop: dispatchProfile.execution?.eligibleForAutonomousLoop === true,
      needsHumanAfterAutomation: dispatchProfile.execution?.needsHumanAfterAutomation === true
    }),
    sourceLineageHint: dispatchProfile.sourceLineage || null,
    dispatchProfile,
    queryHints: compactList(task.queryHints, 4),
    expectedEvidence: compactList(task.expectedEvidence, 4)
  });
}

function summarizeFrontchainTaskBusTaskStates(tasks = []) {
  return compactList(tasks, tasks.length).reduce((accumulator, item) => {
    const taskState = normalizeText(item.taskState);
    if (!taskState) {
      return accumulator;
    }
    accumulator[taskState] = (accumulator[taskState] || 0) + 1;
    return accumulator;
  }, {});
}

function summarizeFrontchainTaskBusTaskTypes(tasks = []) {
  return compactList(tasks, tasks.length).reduce((accumulator, item) => {
    const taskType = normalizeText(item.taskType);
    if (!taskType) {
      return accumulator;
    }
    accumulator[taskType] = (accumulator[taskType] || 0) + 1;
    return accumulator;
  }, {});
}

function buildFrontchainAgentTaskBus({
  stageId,
  orchestrationId = null,
  agentTaskWindow = null,
  knowledgeBase = null
} = {}) {
  if (!agentTaskWindow || typeof agentTaskWindow !== "object") {
    return null;
  }
  const entryMap = buildEntryGovernanceEntryMap(knowledgeBase);
  const activeTasks = compactList(agentTaskWindow.batchItems, 24)
    .map((item) => buildFrontchainAgentTaskRecord(
      item,
      entryMap.get(normalizeText(item.candidateId)) || null,
      stageId || agentTaskWindow.stageId
    ))
    .filter((item) => item && item.taskId);
  if (activeTasks.length === 0) {
    return null;
  }
  return compactObject({
    schemaVersion: "tad_os_frontchain_agent_task_bus_v1",
    busId: [
      "frontchain_bus",
      normalizeText(orchestrationId) || null,
      normalizeText(stageId || agentTaskWindow.stageId) || null,
      Number.isFinite(Number(agentTaskWindow.roundIndex)) ? `r${Number(agentTaskWindow.roundIndex)}` : null,
      Number.isFinite(Number(agentTaskWindow.parallelSlotIndex)) ? `s${Number(agentTaskWindow.parallelSlotIndex)}` : null
    ].filter(Boolean).join("_"),
    stageId: normalizeText(stageId || agentTaskWindow.stageId) || null,
    roundIndex: Number.isFinite(Number(agentTaskWindow.roundIndex)) ? Number(agentTaskWindow.roundIndex) : null,
    roundCount: Number.isFinite(Number(agentTaskWindow.roundCount)) ? Number(agentTaskWindow.roundCount) : null,
    parallelSlotIndex: Number.isFinite(Number(agentTaskWindow.parallelSlotIndex))
      ? Number(agentTaskWindow.parallelSlotIndex)
      : null,
    parallelSlotCount: Number.isFinite(Number(agentTaskWindow.parallelSlotCount))
      ? Number(agentTaskWindow.parallelSlotCount)
      : null,
    dominantRoleHint: normalizeText(agentTaskWindow.dominantRoleHint) || null,
    summary: compactObject({
      totalTaskCount: agentTaskWindow.queueSummary?.totalItemCount ?? null,
      activeTaskCount: activeTasks.length,
      remainingTaskCount: agentTaskWindow.queueSummary?.remainingItemCount ?? null,
      publicResearchTaskCount: agentTaskWindow.queueSummary?.publicResearchItemCount ?? null,
      internalMaterialTaskCount: agentTaskWindow.queueSummary?.internalMaterialItemCount ?? null,
      autoExecutableTaskCount: agentTaskWindow.queueSummary?.autoExecutableItemCount ?? null,
      autoPreparatoryTaskCount: agentTaskWindow.queueSummary?.autoPreparatoryItemCount ?? null,
      humanOnlyTaskCount: agentTaskWindow.queueSummary?.humanOnlyItemCount ?? null,
      taskStateDistribution: summarizeFrontchainTaskBusTaskStates(activeTasks),
      taskTypeDistribution: summarizeFrontchainTaskBusTaskTypes(activeTasks),
      roleDistribution: agentTaskWindow.queueSummary?.roleDistribution || null,
      dispatchProfileSummary: agentTaskWindow.queueSummary?.dispatchProfileSummary || summarizeDispatchProfileQueue(activeTasks),
      selectionSummary: agentTaskWindow.queueSummary?.selectionSummary || null,
      dispatchSummary: agentTaskWindow.queueSummary?.dispatchSummary || null
    }),
    activeTasks
  });
}

function buildDispatchLaneGroups(stageId, queueItems = [], workbenchIntent = null, dispatchMemory = null) {
  const groups = new Map();
  for (const item of Array.isArray(queueItems) ? queueItems : []) {
    const roleHint = determineQueueItemRoleHint(stageId, item, workbenchIntent) || "evidence_analyst";
    if (!groups.has(roleHint)) {
      groups.set(roleHint, []);
    }
    groups.get(roleHint).push(item);
  }
  return Array.from(groups.entries()).map(([roleHint, items]) => {
    const reviewScores = items
      .map((item) => normalizeOptionalScore(item.reviewPriorityScore))
      .filter((value) => value !== null);
    const topQueueRank = items
      .map((item) => Number(item.queueRank))
      .filter((value) => Number.isFinite(value))
      .sort((left, right) => left - right)[0] || null;
    return {
      roleHint,
      items,
      itemCount: items.length,
      queueKinds: uniqueNormalizedList(items.map((item) => item.queueKind), 4),
      nextActionOwners: uniqueNormalizedList(items.map((item) => item.nextActionOwner), 4),
      topQueueRank,
      highestReviewPriorityScore: reviewScores.length > 0 ? Math.max(...reviewScores) : null,
      highestMaturityScore: items
        .map((item) => readMaturityScore(item))
        .filter((value) => value !== null)
        .sort((left, right) => right - left)[0] ?? null,
      criticalItemCount: items.filter((item) => normalizeText(item.reviewPriorityBand) === "critical").length,
      autonomousReadyItemCount: items.filter((item) => readAutonomousSuitability(item) === "autonomous_ready").length,
      agentResolutionCandidateCount: items.filter((item) => readAutonomousSuitability(item) === "agent_resolution_candidate").length,
      autonomousItemCount: items.filter((item) => normalizeText(item.nextActionOwner) === "agent_autonomous").length,
      preparatoryHumanItemCount: items.filter((item) => normalizeText(item.nextActionOwner) === "agent_prepare_then_human").length,
      humanOnlyItemCount: items.filter((item) => normalizeText(item.automationDisposition) === "human_only").length,
      publicResearchItemCount: items.filter((item) => item.publicWebResearchAllowed === true).length,
      internalMaterialItemCount: items.filter((item) => item.requiresInternalMaterial === true).length,
      remoteSourceItemCount: items.filter((item) => readSourceLineageHint(item).containsRemoteSource === true).length,
      weakScopeCoverageItemCount: items.filter((item) => hasWeakScopeCoverage(item)).length,
      mixedSourceRiskItemCount: items.filter((item) => readSourceLineageHint(item).mixedSourceRisk === true).length,
      recentHandledItemCount: items.filter((item) => wasRecentlyHandled(item, dispatchMemory)).length,
      recentProgressItemCount: items.filter((item) => readRecentProgressScore(item) !== null).length,
      highLlmValueItemCount: items.filter((item) => readLlmValueBand(item) === "high").length,
      lowLlmValueItemCount: items.filter((item) => readLlmValueBand(item) === "low").length,
      prioritizeLlmResolutionItemCount: items.filter((item) => readLlmDispatchHint(item) === "prioritize_llm_resolution").length,
      lightweightValidationFirstItemCount: items.filter((item) => readLlmDispatchHint(item) === "use_lightweight_validation_first").length,
      deferredToEvidenceChainItemCount: items.filter((item) => readLlmDispatchHint(item) === "defer_to_evidence_chain").length,
      highestLlmValueScore: items
        .map((item) => readLlmValueScore(item))
        .filter((value) => value !== null)
        .sort((left, right) => right - left)[0] ?? null,
      highestRecentProgressScore: items
        .map((item) => readRecentProgressScore(item))
        .filter((value) => value !== null)
        .sort((left, right) => right - left)[0] ?? null
    };
  });
}

function countTrailingRoleRepeats(roleHistory = [], roleHint = null) {
  const normalizedTarget = normalizeText(roleHint);
  if (!normalizedTarget) {
    return 0;
  }
  let count = 0;
  for (let index = roleHistory.length - 1; index >= 0; index -= 1) {
    if (normalizeText(roleHistory[index]) !== normalizedTarget) {
      break;
    }
    count += 1;
  }
  return count;
}

function normalizeRecentDispatchMemory(options = {}) {
  return {
    recentHandledQueueItemIds: new Set(
      compactList(options.recentHandledQueueItemIds, 48)
        .map((item) => normalizeText(item))
        .filter(Boolean)
    ),
    recentHandledCandidateIds: new Set(
      compactList(options.recentHandledCandidateIds, 48)
        .map((item) => normalizeText(item))
        .filter(Boolean)
    ),
    recentProgressSignals: uniqueNormalizedList(options.recentProgressSignals, 12),
    prioritizedCandidateIds: new Set(
      compactList(options.prioritizedCandidateActions, 16)
        .map((item) => normalizeText(item?.candidateId))
        .filter(Boolean)
    ),
    prioritizedQueueItemIds: new Set(
      compactList(options.prioritizedCandidateActions, 16)
        .map((item) => normalizeText(item?.queueItemId))
        .filter(Boolean)
    ),
    prioritizedCandidateActionMap: new Map(
      compactList(options.prioritizedCandidateActions, 16)
        .filter((item) => item && typeof item === "object")
        .map((item) => {
          const candidateId = normalizeText(item.candidateId);
          const queueItemId = normalizeText(item.queueItemId);
          const key = candidateId || queueItemId;
          return [
            key,
            compactObject({
              candidateId: candidateId || null,
              queueItemId: queueItemId || null,
              suggestedActionId: normalizeText(item.suggestedActionId) || null,
              rankOrder: Number.isFinite(Number(item.rankOrder)) ? Number(item.rankOrder) : null,
              rankScore: normalizeOptionalScore(item.rankScore)
            })
          ];
        })
        .filter(([key]) => key)
    )
  };
}

function readPrioritizedCandidateAction(item = {}, dispatchMemory = null) {
  if (!dispatchMemory || typeof dispatchMemory !== "object") {
    return null;
  }
  const candidateId = normalizeText(item.candidateId);
  const queueItemId = normalizeText(item.queueItemId);
  if (candidateId && dispatchMemory.prioritizedCandidateActionMap instanceof Map && dispatchMemory.prioritizedCandidateActionMap.has(candidateId)) {
    return dispatchMemory.prioritizedCandidateActionMap.get(candidateId);
  }
  if (queueItemId && dispatchMemory.prioritizedCandidateActionMap instanceof Map && dispatchMemory.prioritizedCandidateActionMap.has(queueItemId)) {
    return dispatchMemory.prioritizedCandidateActionMap.get(queueItemId);
  }
  return null;
}

function isPrioritizedCandidateItem(item = {}, dispatchMemory = null) {
  return Boolean(readPrioritizedCandidateAction(item, dispatchMemory));
}

function wasRecentlyHandled(item = {}, dispatchMemory = null) {
  if (!dispatchMemory) {
    return false;
  }
  if (Number(item.carryForwardRoundCount) > 0) {
    return false;
  }
  const queueItemId = normalizeText(item.queueItemId);
  const candidateId = normalizeText(item.candidateId);
  return (
    (queueItemId && dispatchMemory.recentHandledQueueItemIds.has(queueItemId))
    || (candidateId && dispatchMemory.recentHandledCandidateIds.has(candidateId))
  );
}

function resolveDispatchRoundProgress(roundIndex = 0, roundCount = 1) {
  const normalizedRoundIndex = Number(roundIndex);
  const normalizedRoundCount = Number(roundCount);
  if (!Number.isFinite(normalizedRoundIndex) || !Number.isFinite(normalizedRoundCount) || normalizedRoundCount <= 1) {
    return 0;
  }
  return Number(
    Math.max(0, Math.min(1, normalizedRoundIndex / Math.max(1, normalizedRoundCount - 1))).toFixed(4)
  );
}

function resolveRecentProgressRoleBias(signals = []) {
  const normalizedSignals = uniqueNormalizedList(signals, 12);
  const roleScoreMap = new Map();
  const signalRoleMap = {
    high_authority_evidence_increased: { roleHint: "web_evidence_researcher", score: 16 },
    evidence_partially_verified: { roleHint: "web_evidence_researcher", score: 12 },
    research_findings_collected: { roleHint: "web_evidence_researcher", score: 10 },
    research_coverage_expanded: { roleHint: "web_evidence_researcher", score: 8 },
    conflict_scope_confirmed: { roleHint: "conflict_arbiter", score: 15 },
    arbitration_path_defined: { roleHint: "conflict_arbiter", score: 13 },
    conflict_scope_prepared: { roleHint: "conflict_arbiter", score: 9 },
    boundary_scope_isolated: { roleHint: "boundary_analyst", score: 14 },
    human_gate_narrowed: { roleHint: "internal_evidence_analyst", score: 10 }
  };
  for (const signal of normalizedSignals) {
    const mapped = signalRoleMap[signal];
    if (mapped) {
      roleScoreMap.set(
        mapped.roleHint,
        Number(((roleScoreMap.get(mapped.roleHint) || 0) + mapped.score).toFixed(4))
      );
      continue;
    }
    if (signal.includes("research") || signal.includes("evidence")) {
      roleScoreMap.set(
        "web_evidence_researcher",
        Number(((roleScoreMap.get("web_evidence_researcher") || 0) + 6).toFixed(4))
      );
      continue;
    }
    if (signal.includes("arbitration") || signal.includes("conflict")) {
      roleScoreMap.set(
        "conflict_arbiter",
        Number(((roleScoreMap.get("conflict_arbiter") || 0) + 6).toFixed(4))
      );
      continue;
    }
    if (signal.includes("boundary") || signal.includes("scope")) {
      roleScoreMap.set(
        "boundary_analyst",
        Number(((roleScoreMap.get("boundary_analyst") || 0) + 5).toFixed(4))
      );
      continue;
    }
    if (signal.includes("human_gate") || signal.includes("internal")) {
      roleScoreMap.set(
        "internal_evidence_analyst",
        Number(((roleScoreMap.get("internal_evidence_analyst") || 0) + 5).toFixed(4))
      );
    }
  }
  const rankedRoleScores = Array.from(roleScoreMap.entries())
    .map(([roleHint, score]) => ({ roleHint, score: Number(score.toFixed(4)) }))
    .sort((left, right) => right.score - left.score);
  return {
    signals: normalizedSignals,
    dominantRoleHint: rankedRoleScores[0]?.roleHint || null,
    dominantRoleScore: rankedRoleScores[0]?.score ?? null,
    roleScores: rankedRoleScores
  };
}

function computeDispatchLaneOpportunityScore(stageId, lane = {}, options = {}) {
  const laneRole = normalizeText(lane.roleHint);
  const roundProgress = resolveDispatchRoundProgress(options.roundIndex, options.roundCount);
  const highestMaturityScore = normalizeOptionalScore(lane.highestMaturityScore) ?? 0.45;
  const highestLlmValueScore = normalizeOptionalScore(lane.highestLlmValueScore) ?? 0.35;
  const highestRecentProgressScore = normalizeOptionalScore(lane.highestRecentProgressScore) ?? 0;
  const cappedAutonomousReadyItemCount = Math.min(Number(lane.autonomousReadyItemCount) || 0, 6);
  const cappedAgentResolutionCandidateCount = Math.min(Number(lane.agentResolutionCandidateCount) || 0, 6);
  const cappedAutonomousItemCount = Math.min(Number(lane.autonomousItemCount) || 0, 6);
  const cappedPreparatoryHumanItemCount = Math.min(Number(lane.preparatoryHumanItemCount) || 0, 4);
  const cappedPublicResearchItemCount = Math.min(Number(lane.publicResearchItemCount) || 0, 6);
  const cappedInternalMaterialItemCount = Math.min(Number(lane.internalMaterialItemCount) || 0, 6);
  const cappedRemoteSourceItemCount = Math.min(Number(lane.remoteSourceItemCount) || 0, 4);
  const cappedWeakScopeCoverageItemCount = Math.min(Number(lane.weakScopeCoverageItemCount) || 0, 4);
  const cappedMixedSourceRiskItemCount = Math.min(Number(lane.mixedSourceRiskItemCount) || 0, 4);
  const cappedCriticalItemCount = Math.min(Number(lane.criticalItemCount) || 0, 4);
  const cappedHumanOnlyItemCount = Math.min(Number(lane.humanOnlyItemCount) || 0, 4);
  const cappedRecentProgressItemCount = Math.min(Number(lane.recentProgressItemCount) || 0, 6);
  const cappedHighLlmValueItemCount = Math.min(Number(lane.highLlmValueItemCount) || 0, 6);
  const cappedPrioritizeLlmResolutionItemCount = Math.min(Number(lane.prioritizeLlmResolutionItemCount) || 0, 6);
  const cappedLightweightValidationFirstItemCount = Math.min(Number(lane.lightweightValidationFirstItemCount) || 0, 6);
  const cappedDeferredToEvidenceChainItemCount = Math.min(Number(lane.deferredToEvidenceChainItemCount) || 0, 6);
  let score = (
    highestMaturityScore * 22
    + highestLlmValueScore * 16
    + highestRecentProgressScore * 20
    + cappedAutonomousReadyItemCount * 8
    + cappedAgentResolutionCandidateCount * 6
    + cappedAutonomousItemCount * 8
    + cappedPreparatoryHumanItemCount * 4
    + cappedRecentProgressItemCount * 5
    - cappedHumanOnlyItemCount * 6
  );

  if (laneRole === "web_evidence_researcher") {
    score += (
      cappedPublicResearchItemCount * 7
      + cappedRemoteSourceItemCount * 5
      + cappedPrioritizeLlmResolutionItemCount * 6
      + cappedDeferredToEvidenceChainItemCount * 4
      + cappedHighLlmValueItemCount * 3
    );
  } else if (laneRole === "internal_evidence_analyst") {
    score += (
      cappedInternalMaterialItemCount * 7
      + cappedPreparatoryHumanItemCount * 2
      + cappedLightweightValidationFirstItemCount * 9
    );
  } else if (laneRole === "boundary_analyst") {
    score += (
      cappedWeakScopeCoverageItemCount * 6
      + cappedMixedSourceRiskItemCount * 6
      + cappedPrioritizeLlmResolutionItemCount * 4
    );
  } else if (laneRole === "conflict_arbiter") {
    score += (
      cappedCriticalItemCount * 5
      + cappedMixedSourceRiskItemCount * 2
      + cappedPrioritizeLlmResolutionItemCount * 5
      + cappedHighLlmValueItemCount * 2
    );
  }

  if (stageId === "evidence_resolve") {
    if (laneRole === "web_evidence_researcher") {
      score += 8 + (roundProgress >= 0.5 ? 4 : 0);
    } else if (laneRole === "internal_evidence_analyst") {
      score += 3 + (cappedLightweightValidationFirstItemCount * 2);
    } else if (laneRole === "boundary_analyst") {
      score += cappedWeakScopeCoverageItemCount * 2;
    }
  }

  if (stageId === "conflict_review") {
    if (laneRole === "conflict_arbiter") {
      score += 10 + (roundProgress >= 0.5 ? 4 : 0);
    } else if (laneRole === "boundary_analyst") {
      score += cappedMixedSourceRiskItemCount * 2;
    }
  }

  const recentProgressRoleBias = options.recentProgressRoleBias || resolveRecentProgressRoleBias(options.recentProgressSignals);
  const roleBiasScore = recentProgressRoleBias.roleScores.find((item) => item.roleHint === laneRole)?.score || 0;
  if (roleBiasScore > 0) {
    score += Math.min(12, roleBiasScore * 0.5);
  }

  return Number(score.toFixed(4));
}

function computeDispatchLaneStallRisk(stageId, lane = {}) {
  const laneRole = normalizeText(lane.roleHint);
  const highestRecentProgressScore = normalizeOptionalScore(lane.highestRecentProgressScore) ?? 0;
  const highestLlmValueScore = normalizeOptionalScore(lane.highestLlmValueScore) ?? 0;
  const cappedHumanOnlyItemCount = Math.min(Number(lane.humanOnlyItemCount) || 0, 4);
  const cappedPreparatoryHumanItemCount = Math.min(Number(lane.preparatoryHumanItemCount) || 0, 4);
  const cappedWeakScopeCoverageItemCount = Math.min(Number(lane.weakScopeCoverageItemCount) || 0, 4);
  const cappedMixedSourceRiskItemCount = Math.min(Number(lane.mixedSourceRiskItemCount) || 0, 4);
  const cappedAutonomousReadyItemCount = Math.min(Number(lane.autonomousReadyItemCount) || 0, 6);
  const cappedAutonomousItemCount = Math.min(Number(lane.autonomousItemCount) || 0, 6);
  const cappedPublicResearchItemCount = Math.min(Number(lane.publicResearchItemCount) || 0, 6);
  const cappedRecentProgressItemCount = Math.min(Number(lane.recentProgressItemCount) || 0, 6);
  const cappedDeferredToEvidenceChainItemCount = Math.min(Number(lane.deferredToEvidenceChainItemCount) || 0, 6);

  let risk = (
    cappedHumanOnlyItemCount * 9
    + cappedPreparatoryHumanItemCount * 4
    + cappedWeakScopeCoverageItemCount * 3
    + cappedMixedSourceRiskItemCount * 2
    - cappedAutonomousReadyItemCount * 4
    - cappedAutonomousItemCount * 5
    - cappedRecentProgressItemCount * 4
    - highestLlmValueScore * 6
    - highestRecentProgressScore * 10
  );

  if (stageId === "evidence_resolve" && laneRole === "boundary_analyst") {
    risk += 6;
  }
  if (stageId === "evidence_resolve" && laneRole === "web_evidence_researcher") {
    risk -= (cappedPublicResearchItemCount * 2) + cappedDeferredToEvidenceChainItemCount;
  }
  if (stageId === "conflict_review" && laneRole === "boundary_analyst") {
    risk += cappedWeakScopeCoverageItemCount * 2;
  }

  return Number(risk.toFixed(4));
}

function summarizeRoleProgressTrend(roleHistory = [], priorRoundResults = []) {
  const normalizedRoleHistory = Array.isArray(roleHistory) ? roleHistory.map((item) => normalizeText(item)).filter(Boolean) : [];
  const rounds = compactList(priorRoundResults, Number.MAX_SAFE_INTEGER)
    .map((item) => ({
      roundIndex: Number.isFinite(Number(item.roundIndex)) ? Number(item.roundIndex) : null,
      dominantRoleHint: normalizeText(item.requestSummary?.dominantRoleHint || item.dominantRoleHint) || null,
      carryForwardProgressedItemCount: Number(item.carryForwardProgressedItemCount || 0)
    }))
    .filter((item) => item.dominantRoleHint);
  if (rounds.length === 0) {
    return {
      roleProgressTrendMap: new Map(),
      decayingRoleHints: []
    };
  }
  const groupedByRole = new Map();
  for (const item of rounds) {
    if (!groupedByRole.has(item.dominantRoleHint)) {
      groupedByRole.set(item.dominantRoleHint, []);
    }
    groupedByRole.get(item.dominantRoleHint).push(item);
  }
  const roleProgressTrendMap = new Map();
  const decayingRoleHints = [];
  for (const [roleHint, items] of groupedByRole.entries()) {
    const orderedItems = items
      .slice()
      .sort((left, right) => (left.roundIndex ?? 0) - (right.roundIndex ?? 0));
    const progressSeries = orderedItems.map((item) => item.carryForwardProgressedItemCount);
    const trailingRoleRepeats = countTrailingRoleRepeats(normalizedRoleHistory, roleHint);
    const progressDelta = progressSeries.length >= 2
      ? progressSeries[progressSeries.length - 1] - progressSeries[progressSeries.length - 2]
      : null;
    const latestProgressCount = progressSeries.length > 0
      ? progressSeries[progressSeries.length - 1]
      : 0;
    const isDecaying = trailingRoleRepeats >= 2
      && progressDelta !== null
      && progressDelta <= 0
      && latestProgressCount <= 1;
    const trendSummary = compactObject({
      trailingRoleRepeats,
      latestProgressCount,
      previousProgressCount: progressSeries.length >= 2 ? progressSeries[progressSeries.length - 2] : null,
      progressDelta,
      isDecaying
    });
    roleProgressTrendMap.set(roleHint, trendSummary);
    if (isDecaying) {
      decayingRoleHints.push(roleHint);
    }
  }
  return {
    roleProgressTrendMap,
    decayingRoleHints
  };
}

function computeDispatchLaneScore(stageId, lane = {}, options = {}) {
  const previousDominantRoleHint = normalizeText(options.previousDominantRoleHint);
  const roleHistory = Array.isArray(options.roleHistory) ? options.roleHistory : [];
  const roundProgress = resolveDispatchRoundProgress(options.roundIndex, options.roundCount);
  const roleRepeatCount = countTrailingRoleRepeats(roleHistory, lane.roleHint);
  const laneRole = normalizeText(lane.roleHint);
  const recentProgressRoleBias = options.recentProgressRoleBias || resolveRecentProgressRoleBias(options.recentProgressSignals);
  const cappedCriticalItemCount = Math.min(Number(lane.criticalItemCount) || 0, 4);
  const cappedAutonomousItemCount = Math.min(Number(lane.autonomousItemCount) || 0, 6);
  const cappedAutonomousReadyItemCount = Math.min(Number(lane.autonomousReadyItemCount) || 0, 6);
  const cappedAgentResolutionCandidateCount = Math.min(Number(lane.agentResolutionCandidateCount) || 0, 6);
  const cappedPreparatoryHumanItemCount = Math.min(Number(lane.preparatoryHumanItemCount) || 0, 4);
  const cappedItemCount = Math.min(Number(lane.itemCount) || 0, 8);
  const cappedPublicResearchItemCount = Math.min(Number(lane.publicResearchItemCount) || 0, 6);
  const cappedInternalMaterialItemCount = Math.min(Number(lane.internalMaterialItemCount) || 0, 6);
  const cappedRemoteSourceItemCount = Math.min(Number(lane.remoteSourceItemCount) || 0, 4);
  const cappedMixedSourceRiskItemCount = Math.min(Number(lane.mixedSourceRiskItemCount) || 0, 4);
  const cappedWeakScopeCoverageItemCount = Math.min(Number(lane.weakScopeCoverageItemCount) || 0, 4);
  const cappedRecentHandledItemCount = Math.min(Number(lane.recentHandledItemCount) || 0, 6);
  const cappedRecentProgressItemCount = Math.min(Number(lane.recentProgressItemCount) || 0, 6);
  const cappedHighLlmValueItemCount = Math.min(Number(lane.highLlmValueItemCount) || 0, 6);
  const cappedPrioritizeLlmResolutionItemCount = Math.min(Number(lane.prioritizeLlmResolutionItemCount) || 0, 6);
  const cappedLightweightValidationFirstItemCount = Math.min(Number(lane.lightweightValidationFirstItemCount) || 0, 6);
  const highestLlmValueScore = normalizeOptionalScore(lane.highestLlmValueScore) ?? 0;
  const highestRecentProgressScore = normalizeOptionalScore(lane.highestRecentProgressScore) ?? 0;
  const baseScore = (
    (normalizeOptionalScore(lane.highestReviewPriorityScore) ?? 0.45) * 100
    + (normalizeOptionalScore(lane.highestMaturityScore) ?? 0.45) * 24
    + highestLlmValueScore * 18
    + highestRecentProgressScore * 18
    + cappedCriticalItemCount * 14
    + cappedAutonomousReadyItemCount * 7
    + cappedAgentResolutionCandidateCount * 5
    + cappedAutonomousItemCount * 9
    + cappedPreparatoryHumanItemCount * 5
    + cappedRecentProgressItemCount * 5
    + cappedItemCount * 4
    + cappedPublicResearchItemCount * (laneRole === "web_evidence_researcher" ? 4 : 1)
    + cappedInternalMaterialItemCount * (laneRole === "internal_evidence_analyst" ? 4 : 1)
    + cappedRemoteSourceItemCount * (laneRole === "web_evidence_researcher" ? 3 : 0.5)
    + cappedHighLlmValueItemCount * (laneRole === "web_evidence_researcher" || laneRole === "conflict_arbiter" ? 3 : 1)
    + cappedPrioritizeLlmResolutionItemCount * (laneRole === "web_evidence_researcher" || laneRole === "conflict_arbiter" || laneRole === "boundary_analyst" ? 4 : 1)
    + cappedLightweightValidationFirstItemCount * (laneRole === "internal_evidence_analyst" ? 7 : 0.5)
    + cappedMixedSourceRiskItemCount * (laneRole === "boundary_analyst" || laneRole === "conflict_arbiter" ? 3 : -1)
    - ((Number.isFinite(lane.topQueueRank) ? lane.topQueueRank : 20) * 0.35)
    - (Math.min(Number(lane.humanOnlyItemCount) || 0, 4) * 6)
    - cappedWeakScopeCoverageItemCount * (laneRole === "boundary_analyst" ? -2 : 2)
    - cappedRecentHandledItemCount * 8
  );
  const hasAlternativeLane = Number(options.laneCount) > 1;
  const stageBoost = stageId === "conflict_review" && laneRole === "boundary_analyst"
    ? 8
    : stageId === "evidence_resolve" && laneRole === "web_evidence_researcher"
      ? 12
      : 0;
  const lateRoundBoost = roundProgress >= 0.66
    ? (
      stageId === "evidence_resolve" && laneRole === "web_evidence_researcher"
        ? 6
        : stageId === "conflict_review" && laneRole === "conflict_arbiter"
          ? 5
          : 0
    )
    : 0;
  const recentProgressRoleBoost = recentProgressRoleBias.roleScores.find((item) => item.roleHint === laneRole)?.score || 0;
  const roleProgressTrendMap = options.roleProgressTrendMap instanceof Map
    ? options.roleProgressTrendMap
    : new Map();
  const progressTrend = roleProgressTrendMap.get(laneRole) || null;
  const decayPenalty = progressTrend?.isDecaying === true
    ? Math.min(16, 8 + ((Number(progressTrend.trailingRoleRepeats) || 0) * 2))
    : 0;
  const repeatPenalty = hasAlternativeLane && previousDominantRoleHint === laneRole
    ? (18 + (roleRepeatCount * 6))
    : 0;
  return Number((baseScore + stageBoost + lateRoundBoost + recentProgressRoleBoost - repeatPenalty - decayPenalty).toFixed(4));
}

function chooseDynamicDispatchTargetLane(stageId, lanesWithScore = [], options = {}) {
  if (!Array.isArray(lanesWithScore) || lanesWithScore.length === 0) {
    return null;
  }
  const previousDominantRoleHint = normalizeText(options.previousDominantRoleHint);
  const roleHistory = Array.isArray(options.roleHistory) ? options.roleHistory : [];
  const roundProgress = resolveDispatchRoundProgress(options.roundIndex, options.roundCount);
  const recentProgressRoleBias = options.recentProgressRoleBias || resolveRecentProgressRoleBias(options.recentProgressSignals);
  const roleProgressTrendMap = options.roleProgressTrendMap instanceof Map ? options.roleProgressTrendMap : new Map();
  const preferredTargetRoleHint = normalizeText(options.preferredTargetRoleHint);
  const enrichedLanes = lanesWithScore.map((lane) => ({
    ...lane,
    opportunityScore: computeDispatchLaneOpportunityScore(stageId, lane, options),
    stallRiskScore: computeDispatchLaneStallRisk(stageId, lane),
    progressDecayActive: roleProgressTrendMap.get(normalizeText(lane.roleHint))?.isDecaying === true,
    recentProgressRoleAffinityScore: normalizeOptionalScore(
      recentProgressRoleBias.roleScores.find((item) => item.roleHint === normalizeText(lane.roleHint))?.score
    ) ?? 0
  }));
  const primaryLane = enrichedLanes[0];
  const preferredLane = preferredTargetRoleHint
    ? enrichedLanes.find((lane) => normalizeText(lane.roleHint) === preferredTargetRoleHint)
    : null;
  const progressBiasedAlternativeLane = recentProgressRoleBias.dominantRoleHint
    ? enrichedLanes.find((lane) => normalizeText(lane.roleHint) === recentProgressRoleBias.dominantRoleHint)
    : null;
  if (
    preferredLane
    && primaryLane
    && normalizeText(preferredLane.roleHint) !== normalizeText(primaryLane.roleHint)
    && preferredLane.dispatchScore >= (primaryLane.dispatchScore - 10)
    && preferredLane.opportunityScore >= (primaryLane.opportunityScore - 8)
  ) {
    return {
      targetLane: preferredLane,
      decisionReasonCode: "parallel_target_role_guided_shift",
      decisionReason: "当前并行槽位已经给出目标角色偏好，且该角色的调度分与推进机会都足够接近，优先把本槽资源交给它。",
      enrichedLanes,
      recentProgressRoleBias
    };
  }
  if (!previousDominantRoleHint || lanesWithScore.length < 2) {
    if (
      progressBiasedAlternativeLane
      && normalizeText(progressBiasedAlternativeLane.roleHint) !== normalizeText(primaryLane.roleHint)
      && progressBiasedAlternativeLane.dispatchScore >= (primaryLane.dispatchScore - 10)
    ) {
      return {
        targetLane: progressBiasedAlternativeLane,
        decisionReasonCode: "recent_progress_guided_shift",
        decisionReason: "上一轮已经在特定角色上出现明确净进展，当前优先延续这条推进路径。",
        enrichedLanes,
        recentProgressRoleBias
      };
    }
    return {
      targetLane: primaryLane,
      decisionReasonCode: "dispatch_score_first",
      decisionReason: "当前还没有角色历史或只有一个可选 lane，直接按当前综合调度分最高的 lane 执行。",
      enrichedLanes,
      recentProgressRoleBias
    };
  }
  if (normalizeText(primaryLane.roleHint) !== previousDominantRoleHint) {
    if (
      progressBiasedAlternativeLane
      && normalizeText(progressBiasedAlternativeLane.roleHint) !== normalizeText(primaryLane.roleHint)
      && progressBiasedAlternativeLane.dispatchScore >= (primaryLane.dispatchScore - 8)
      && progressBiasedAlternativeLane.recentProgressRoleAffinityScore > primaryLane.recentProgressRoleAffinityScore
    ) {
      return {
        targetLane: progressBiasedAlternativeLane,
        decisionReasonCode: "recent_progress_guided_shift",
        decisionReason: "虽然综合调度分已经发生切换，但上一轮净进展更明确地指向另一角色，优先继续追击这条有效路径。",
        enrichedLanes,
        recentProgressRoleBias
      };
    }
    return {
      targetLane: primaryLane,
      decisionReasonCode: "dispatch_score_role_shift",
      decisionReason: "当前综合调度分最高的 lane 已经自然切换了角色，不需要额外强制轮换。",
      enrichedLanes,
      recentProgressRoleBias
    };
  }
  const roleRepeatCount = countTrailingRoleRepeats(roleHistory, previousDominantRoleHint);
  if (roleRepeatCount < 1) {
    if (
      progressBiasedAlternativeLane
      && normalizeText(progressBiasedAlternativeLane.roleHint) !== normalizeText(primaryLane.roleHint)
      && progressBiasedAlternativeLane.dispatchScore >= (primaryLane.dispatchScore - 8)
      && progressBiasedAlternativeLane.recentProgressRoleAffinityScore > primaryLane.recentProgressRoleAffinityScore
    ) {
      return {
        targetLane: progressBiasedAlternativeLane,
        decisionReasonCode: "recent_progress_guided_shift",
        decisionReason: "当前虽然还没有重复压力，但上一轮净进展已经给出更明确的推进方向，优先顺着有效方向继续。",
        enrichedLanes,
        recentProgressRoleBias
      };
    }
    return {
      targetLane: primaryLane,
      decisionReasonCode: "dispatch_score_hold",
      decisionReason: "当前角色还没有形成重复压力，继续沿用当前最高分 lane。",
      enrichedLanes,
      recentProgressRoleBias
    };
  }
  const alternativeLane = enrichedLanes.find((lane) => normalizeText(lane.roleHint) !== previousDominantRoleHint);
  if (!alternativeLane) {
    return {
      targetLane: primaryLane,
      decisionReasonCode: "dispatch_score_no_alternative",
      decisionReason: "当前没有可切换的备选 lane，继续处理当前最高分 lane。",
      enrichedLanes,
      recentProgressRoleBias
    };
  }

  const scoreGap = Number((primaryLane.dispatchScore - alternativeLane.dispatchScore).toFixed(4));
  const opportunityGap = Number((alternativeLane.opportunityScore - primaryLane.opportunityScore).toFixed(4));
  const stallRiskGap = Number((primaryLane.stallRiskScore - alternativeLane.stallRiskScore).toFixed(4));
  const lateRound = roundProgress >= 0.66;
  const canRotateByDecay = primaryLane.progressDecayActive === true
    && scoreGap <= 18
    && stallRiskGap >= 2
    && opportunityGap >= -4;
  const canRotateByOpportunity = roleRepeatCount >= 2
    && stallRiskGap >= 6
    && opportunityGap >= -2
    && scoreGap <= (lateRound ? 22 : 14);
  const canRotateByLateRoundClosure = lateRound
    && roleRepeatCount >= 1
    && stallRiskGap >= 8
    && opportunityGap >= 0
    && scoreGap <= 18;

  if (canRotateByDecay || canRotateByOpportunity || canRotateByLateRoundClosure) {
    return {
      targetLane: alternativeLane,
      decisionReasonCode: canRotateByDecay
        ? "progress_decay_rotation"
        : canRotateByLateRoundClosure
          ? "late_round_progress_rotation"
          : "repeat_pressure_high_value_rotation",
      decisionReason: canRotateByDecay
        ? "当前角色虽然仍在推进，但连续几轮的净进展已经开始走弱，优先把资源切给另一条仍有空间的 lane。"
        : canRotateByLateRoundClosure
          ? "当前已经进入后半轮次，继续停留在原角色的推进价值下降，切到更容易产出净进展的备选 lane。"
          : "当前角色已连续主导多轮，且备选 lane 的推进机会值更高、阻塞风险更低，因此主动轮换。",
      enrichedLanes,
      recentProgressRoleBias
    };
  }

  if (
    progressBiasedAlternativeLane
    && normalizeText(progressBiasedAlternativeLane.roleHint) !== normalizeText(primaryLane.roleHint)
    && progressBiasedAlternativeLane.dispatchScore >= (primaryLane.dispatchScore - 6)
    && progressBiasedAlternativeLane.recentProgressRoleAffinityScore > primaryLane.recentProgressRoleAffinityScore
  ) {
    return {
      targetLane: progressBiasedAlternativeLane,
      decisionReasonCode: "recent_progress_guided_shift",
      decisionReason: "当前分差已经不大，而上一轮净进展明确指向另一角色，切换到更有延续性的 lane。",
      enrichedLanes,
      recentProgressRoleBias
    };
  }

  return {
    targetLane: primaryLane,
    decisionReasonCode: "dispatch_score_hold_after_compare",
    decisionReason: "虽然存在备选 lane，但当前最高分 lane 仍明显更值得优先处理，继续保持当前角色。",
    enrichedLanes,
    recentProgressRoleBias
  };
}

function summarizeDispatchLanesForTrace(lanes = []) {
  return projectList(
    lanes,
    (lane) => compactObject({
      roleHint: normalizeText(lane.roleHint) || null,
      itemCount: lane.itemCount ?? null,
      queueKinds: compactList(lane.queueKinds, 4),
      nextActionOwners: compactList(lane.nextActionOwners, 4),
      topQueueRank: Number.isFinite(Number(lane.topQueueRank)) ? Number(lane.topQueueRank) : null,
      highestReviewPriorityScore: normalizeOptionalScore(lane.highestReviewPriorityScore),
      criticalItemCount: lane.criticalItemCount ?? null,
      autonomousItemCount: lane.autonomousItemCount ?? null,
      publicResearchItemCount: lane.publicResearchItemCount ?? null,
      internalMaterialItemCount: lane.internalMaterialItemCount ?? null,
      remoteSourceItemCount: lane.remoteSourceItemCount ?? null,
      weakScopeCoverageItemCount: lane.weakScopeCoverageItemCount ?? null,
      mixedSourceRiskItemCount: lane.mixedSourceRiskItemCount ?? null,
      recentHandledItemCount: lane.recentHandledItemCount ?? null,
      recentProgressItemCount: lane.recentProgressItemCount ?? null,
      highLlmValueItemCount: lane.highLlmValueItemCount ?? null,
      lowLlmValueItemCount: lane.lowLlmValueItemCount ?? null,
      prioritizeLlmResolutionItemCount: lane.prioritizeLlmResolutionItemCount ?? null,
      lightweightValidationFirstItemCount: lane.lightweightValidationFirstItemCount ?? null,
      deferredToEvidenceChainItemCount: lane.deferredToEvidenceChainItemCount ?? null,
      highestLlmValueScore: normalizeOptionalScore(lane.highestLlmValueScore),
      highestRecentProgressScore: normalizeOptionalScore(lane.highestRecentProgressScore),
      dispatchScore: normalizeOptionalScore(lane.dispatchScore),
      opportunityScore: normalizeOptionalScore(lane.opportunityScore),
      stallRiskScore: normalizeOptionalScore(lane.stallRiskScore)
    }),
    6
  );
}

function resolveDynamicDispatchPlan(stageId, queueItems = [], batchSize = 8, options = {}, workbenchIntent = null) {
  const dispatchMemory = normalizeRecentDispatchMemory(options);
  const recentProgressRoleBias = resolveRecentProgressRoleBias(dispatchMemory.recentProgressSignals);
  const roleProgressTrend = summarizeRoleProgressTrend(options.roleHistory, options.priorRoundResults);
  const lanes = buildDispatchLaneGroups(stageId, queueItems, workbenchIntent, dispatchMemory);
  if (lanes.length === 0) {
    return null;
  }
  const previousDominantRoleHint = normalizeText(options.previousDominantRoleHint) || null;
  const roleHistory = Array.isArray(options.roleHistory) ? options.roleHistory : [];
  const roundIndex = Number(options.roundIndex) || 0;
  const roundCount = Number(options.roundCount) || 1;
  const roundProgress = resolveDispatchRoundProgress(roundIndex, roundCount);
  const lanesWithScore = lanes.map((lane) => ({
    ...lane,
    dispatchScore: computeDispatchLaneScore(stageId, lane, {
      previousDominantRoleHint,
      roleHistory,
      laneCount: lanes.length,
      roundIndex,
      roundCount,
      recentProgressSignals: dispatchMemory.recentProgressSignals,
      recentProgressRoleBias,
      roleProgressTrendMap: roleProgressTrend.roleProgressTrendMap
    })
  })).sort((left, right) => {
    if (left.dispatchScore !== right.dispatchScore) {
      return right.dispatchScore - left.dispatchScore;
    }
    return (left.topQueueRank || 99) - (right.topQueueRank || 99);
  });
  const targetLaneDecision = chooseDynamicDispatchTargetLane(stageId, lanesWithScore, {
    previousDominantRoleHint,
    roleHistory,
    roundIndex,
    roundCount,
    recentProgressSignals: dispatchMemory.recentProgressSignals,
    recentProgressRoleBias,
    roleProgressTrendMap: roleProgressTrend.roleProgressTrendMap
  });
  const targetLane = targetLaneDecision?.targetLane;
  const enrichedLanes = Array.isArray(targetLaneDecision?.enrichedLanes)
    ? targetLaneDecision.enrichedLanes
    : lanesWithScore;
  if (!targetLane) {
    return null;
  }
  const targetLanePrioritizedItems = targetLane.items
    .filter((item) => isPrioritizedCandidateItem(item, dispatchMemory))
    .sort((left, right) => compareAutonomousQueueItemsWithPriorityMemory(left, right, workbenchIntent, stageId, dispatchMemory));
  const targetLaneRegularItems = targetLane.items
    .filter((item) => !isPrioritizedCandidateItem(item, dispatchMemory))
    .sort((left, right) => compareAutonomousQueueItemsWithPriorityMemory(left, right, workbenchIntent, stageId, dispatchMemory));
  const selectedQueueItemIds = new Set();
  const selectedItems = [];
  const targetLanePreferredItems = [
    ...targetLanePrioritizedItems.filter((item) => !wasRecentlyHandled(item, dispatchMemory)),
    ...targetLanePrioritizedItems.filter((item) => wasRecentlyHandled(item, dispatchMemory)),
    ...targetLaneRegularItems.filter((item) => !wasRecentlyHandled(item, dispatchMemory)),
    ...targetLaneRegularItems.filter((item) => wasRecentlyHandled(item, dispatchMemory))
  ];
  for (const item of targetLanePreferredItems) {
    const queueItemId = normalizeText(item.queueItemId);
    if (queueItemId) {
      selectedQueueItemIds.add(queueItemId);
    }
    selectedItems.push(item);
    if (selectedItems.length >= batchSize) {
      break;
    }
  }
  if (selectedItems.length < batchSize) {
    const backfillLanes = enrichedLanes.filter((lane) => normalizeText(lane.roleHint) !== normalizeText(targetLane.roleHint));
    for (const lane of backfillLanes) {
      const prioritizedLaneItems = lane.items
        .filter((item) => isPrioritizedCandidateItem(item, dispatchMemory))
        .sort((left, right) => compareAutonomousQueueItemsWithPriorityMemory(left, right, workbenchIntent, stageId, dispatchMemory));
      const regularLaneItems = lane.items
        .filter((item) => !isPrioritizedCandidateItem(item, dispatchMemory))
        .sort((left, right) => compareAutonomousQueueItemsWithPriorityMemory(left, right, workbenchIntent, stageId, dispatchMemory));
      const preferredBackfillItems = [
        ...prioritizedLaneItems.filter((item) => !wasRecentlyHandled(item, dispatchMemory)),
        ...prioritizedLaneItems.filter((item) => wasRecentlyHandled(item, dispatchMemory)),
        ...regularLaneItems.filter((item) => !wasRecentlyHandled(item, dispatchMemory)),
        ...regularLaneItems.filter((item) => wasRecentlyHandled(item, dispatchMemory))
      ];
      for (const item of preferredBackfillItems) {
        const queueItemId = normalizeText(item.queueItemId);
        if (queueItemId && selectedQueueItemIds.has(queueItemId)) {
          continue;
        }
        if (queueItemId) {
          selectedQueueItemIds.add(queueItemId);
        }
        selectedItems.push(item);
        if (selectedItems.length >= batchSize) {
          break;
        }
      }
      if (selectedItems.length >= batchSize) {
        break;
      }
    }
  }
  return {
    selectedItems,
    dispatchSummary: compactObject({
      policyVersion: "dynamic_role_lane_dispatch_v1",
      mode: "role_lane_dynamic_round_robin",
      previousDominantRoleHint,
      targetRoleHint: targetLane.roleHint,
      decisionReasonCode: normalizeText(targetLaneDecision?.decisionReasonCode) || null,
      decisionReason: normalizeText(targetLaneDecision?.decisionReason) || null,
      selectedItemCount: selectedItems.length,
      targetLaneItemCount: targetLane.itemCount,
      laneCount: enrichedLanes.length,
      roundProgress: roundProgress,
      recentHandledQueueItemCount: dispatchMemory.recentHandledQueueItemIds.size,
      recentHandledCandidateCount: dispatchMemory.recentHandledCandidateIds.size,
      prioritizedCandidateCount: dispatchMemory.prioritizedCandidateIds.size,
      recentProgressSignals: dispatchMemory.recentProgressSignals,
      recentProgressRoleHint: recentProgressRoleBias.dominantRoleHint,
      recentProgressRoleScore: recentProgressRoleBias.dominantRoleScore,
      decayingRoleHints: roleProgressTrend.decayingRoleHints,
      roleRepeatCount: countTrailingRoleRepeats(roleHistory, targetLane.roleHint),
      laneSummaries: summarizeDispatchLanesForTrace(enrichedLanes)
    })
  };
}

function buildAgentTaskWindow(stageId, queueItems = [], roundIndex = 0, batchSize = 8, roundCount = 1, workbenchIntent = null) {
  const startIndex = roundIndex * batchSize;
  const batchItems = queueItems.slice(startIndex, startIndex + batchSize);
  if (batchItems.length === 0) {
    return null;
  }
  const projectedBatchItems = projectAgentTaskWindowItems(stageId, batchItems, workbenchIntent);
  const batchRoleProfile = summarizeBatchRoleProfile(projectedBatchItems);
  return {
    stageId,
    roundIndex: roundIndex + 1,
    roundCount,
    batchSize,
    dominantRoleHint: batchRoleProfile.dominantRole,
    queueSummary: {
      totalItemCount: queueItems.length,
      remainingItemCount: Math.max(0, queueItems.length - (startIndex + batchItems.length)),
      publicResearchItemCount: queueItems.filter((item) => item.publicWebResearchAllowed).length,
      internalMaterialItemCount: queueItems.filter((item) => item.requiresInternalMaterial).length,
      autoExecutableItemCount: queueItems.filter((item) => normalizeText(item.automationDisposition) === "auto_execute").length,
      autoPreparatoryItemCount: queueItems.filter((item) => normalizeText(item.automationDisposition) === "auto_prepare_then_human").length,
      humanOnlyItemCount: queueItems.filter((item) => normalizeText(item.automationDisposition) === "human_only").length,
      roleDistribution: batchRoleProfile.roleDistribution,
      dispatchProfileSummary: summarizeDispatchProfileQueue(queueItems),
      selectionSummary: queueItems.selectionSummary || null
    },
    batchItems: projectedBatchItems
  };
}

function buildDynamicAgentTaskWindow(stageId, queueItems = [], options = {}, workbenchIntent = null) {
  const batchSize = Number(options.batchSize) || 8;
  const roundIndex = Number(options.roundIndex) || 0;
  const roundCount = Number(options.roundCount) || 1;
  const dispatchPlan = resolveDynamicDispatchPlan(stageId, queueItems, batchSize, options, workbenchIntent);
  if (!dispatchPlan || dispatchPlan.selectedItems.length === 0) {
    return null;
  }
  const projectedBatchItems = projectAgentTaskWindowItems(stageId, dispatchPlan.selectedItems, workbenchIntent);
  const batchRoleProfile = summarizeBatchRoleProfile(projectedBatchItems);
  return {
    stageId,
    roundIndex: roundIndex + 1,
    roundCount,
    batchSize,
    dominantRoleHint: batchRoleProfile.dominantRole,
    queueSummary: {
      totalItemCount: queueItems.length,
      remainingItemCount: Math.max(0, queueItems.length - projectedBatchItems.length),
      publicResearchItemCount: queueItems.filter((item) => item.publicWebResearchAllowed).length,
      internalMaterialItemCount: queueItems.filter((item) => item.requiresInternalMaterial).length,
      autoExecutableItemCount: queueItems.filter((item) => normalizeText(item.automationDisposition) === "auto_execute").length,
      autoPreparatoryItemCount: queueItems.filter((item) => normalizeText(item.automationDisposition) === "auto_prepare_then_human").length,
      humanOnlyItemCount: queueItems.filter((item) => normalizeText(item.automationDisposition) === "human_only").length,
      roleDistribution: batchRoleProfile.roleDistribution,
      dispatchProfileSummary: summarizeDispatchProfileQueue(queueItems),
      selectionSummary: queueItems.selectionSummary || null,
      dispatchSummary: dispatchPlan.dispatchSummary
    },
    batchItems: projectedBatchItems
  };
}

module.exports = {
  buildAgentTaskWindow,
  buildFrontchainAgentTaskBus,
  buildDynamicAgentTaskWindow,
  buildAutonomousStageTaskQueue,
  buildOrchestrationContext,
  buildStageTaskPayload,
  getAutonomousStageBatchConfig,
  getOrchestrationStages,
  resolveStageRoleExecutionPlan,
  resolveAutonomousStageBatchBudget
};
