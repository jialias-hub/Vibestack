"use strict";

function normalizeText(value) {
  return String(value || "").trim();
}

function clampUnit(value, fallback = 0) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  if (numeric <= 0) {
    return 0;
  }
  if (numeric >= 1) {
    return 1;
  }
  return Number(numeric.toFixed(4));
}

function roundScore(value) {
  return Number(clampUnit(value).toFixed(4));
}

function resolveAuthorityLevelScore(authorityLevel) {
  const level = normalizeText(authorityLevel).toUpperCase();
  if (level === "A") {
    return 0.95;
  }
  if (level === "B") {
    return 0.8;
  }
  if (level === "C") {
    return 0.58;
  }
  return 0.36;
}

function resolveSourceTypeScore(sourceType) {
  const type = normalizeText(sourceType).toLowerCase();
  if (["pdf", "policy_pdf", "official_pdf"].includes(type)) {
    return 0.78;
  }
  if (["markdown", "md", "obsidian_markdown"].includes(type)) {
    return 0.72;
  }
  if (["docx", "document", "word"].includes(type)) {
    return 0.69;
  }
  if (["webpage", "html", "web"].includes(type)) {
    return 0.66;
  }
  if (["json", "yaml", "yml"].includes(type)) {
    return 0.62;
  }
  if (["txt", "text"].includes(type)) {
    return 0.52;
  }
  return 0.58;
}

function extractExplicitScore(document = {}) {
  const candidates = [
    document.authorityScore,
    document.sourceAuthorityScore,
    document.frontmatter?.authorityScore,
    document.frontmatter?.sourceAuthorityScore,
    document.metadata?.authorityScore,
    document.metadata?.sourceAuthorityScore
  ];
  for (const value of candidates) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) {
      return clampUnit(numeric);
    }
  }
  return null;
}

function buildTitleSignalProfile(document = {}) {
  const text = [
    document.title,
    document.relativePath,
    document.originPath,
    Array.isArray(document.tags) ? document.tags.join(" ") : "",
    document.frontmatter?.title,
    document.metadata?.title
  ].map((item) => normalizeText(item)).filter(Boolean).join(" ");
  const positiveMatched = /官网|官方|制度|政策|规范|标准|白皮书|蓝皮书|说明书|手册|合同|协议|验收|审批|资质|证书|专利|准则|指南/u.test(text);
  const negativeMatched = /草稿|draft|临时|示例|sample|备忘|纪要|聊天|note|notes|汇总|快照|截图/u.test(text);
  if (positiveMatched && !negativeMatched) {
    return {
      score: 0.88,
      signals: ["title_official_signal"]
    };
  }
  if (!positiveMatched && negativeMatched) {
    return {
      score: 0.34,
      signals: ["title_draft_signal"]
    };
  }
  if (positiveMatched && negativeMatched) {
    return {
      score: 0.58,
      signals: ["title_mixed_signal"]
    };
  }
  return {
    score: 0.56,
    signals: ["title_neutral_signal"]
  };
}

function mapSourceAuthorityTier(score) {
  if (score >= 0.84) {
    return "tier_1_authoritative";
  }
  if (score >= 0.68) {
    return "tier_2_reliable";
  }
  if (score >= 0.5) {
    return "tier_3_reference";
  }
  return "tier_4_weak";
}

function mapScoreBand(score) {
  if (score >= 0.8) {
    return "high";
  }
  if (score >= 0.58) {
    return "medium";
  }
  return "low";
}

function buildSourceAuthorityProfile(document = {}) {
  const authorityLevel = normalizeText(document.authorityLevel).toUpperCase() || "C";
  const explicitScore = extractExplicitScore(document);
  const authorityLevelScore = resolveAuthorityLevelScore(authorityLevel);
  const sourceTypeScore = resolveSourceTypeScore(document.sourceType);
  const titleSignal = buildTitleSignalProfile(document);
  const sourceAuthorityScore = explicitScore !== null
    ? explicitScore
    : roundScore(authorityLevelScore * 0.64 + sourceTypeScore * 0.2 + titleSignal.score * 0.16);
  const scoreBand = mapScoreBand(sourceAuthorityScore);
  return {
    authorityLevel,
    sourceAuthorityScore,
    sourceAuthorityBand: scoreBand,
    sourceAuthorityTier: mapSourceAuthorityTier(sourceAuthorityScore),
    authorityScoreInputs: {
      authorityLevelScore,
      sourceTypeScore,
      titleSignalScore: titleSignal.score,
      explicitScore
    },
    sourceAuthoritySignals: titleSignal.signals
  };
}

function buildStatementQualityScore(statement) {
  const text = normalizeText(statement);
  if (!text) {
    return 0.12;
  }
  if (text.length < 12) {
    return 0.24;
  }
  if (text.length <= 48) {
    return 0.84;
  }
  if (text.length <= 140) {
    return 0.9;
  }
  if (text.length <= 220) {
    return 0.78;
  }
  return 0.64;
}

function resolveCandidateImpactScore(candidateType) {
  const normalizedType = normalizeText(candidateType);
  if (normalizedType === "constraint") {
    return 0.92;
  }
  if (normalizedType === "rule") {
    return 0.86;
  }
  if (normalizedType === "action_point") {
    return 0.72;
  }
  return 0.5;
}

function resolveStatusRiskScore(status) {
  const normalizedStatus = normalizeText(status);
  if (normalizedStatus === "rejected_for_pack") {
    return 0.96;
  }
  if (normalizedStatus === "conflict_possible") {
    return 0.9;
  }
  if (normalizedStatus === "insufficient_evidence") {
    return 0.84;
  }
  if (normalizedStatus === "review_required") {
    return 0.72;
  }
  if (normalizedStatus === "candidate_only") {
    return 0.52;
  }
  return 0.28;
}

function buildCandidateConfidenceProfile({
  candidateType,
  statement,
  authorityLevel,
  sourceAuthorityScore,
  evidenceRefCount = 0,
  sourceRefCount = 0,
  status,
  statementSignals = null,
  candidateSketchScore = null
} = {}) {
  const authorityScore = clampUnit(sourceAuthorityScore, resolveAuthorityLevelScore(authorityLevel));
  const statementQualityScore = buildStatementQualityScore(statement);
  const evidenceDensityScore = roundScore(Math.min(0.94, 0.34 + (Number(evidenceRefCount) || 0) * 0.2 + (Number(sourceRefCount) || 0) * 0.12));
  const normalizedSketchScore = clampUnit(candidateSketchScore, 0.5);
  const titlePenalty = statementSignals?.titleLike ? 0.08 : 0;
  const promotionalPenalty = statementSignals?.promotionalLike ? 0.1 : 0;
  const structuralBoost = statementSignals?.structuredDetail ? 0.03 : 0;
  const scopeBoost = Number(statementSignals?.scopeSignalCount || 0) > 0 ? 0.02 : 0;
  const typeRiskPenalty = {
    constraint: 0.08,
    rule: 0.05,
    action_point: 0.03,
    fact: 0
  }[normalizeText(candidateType)] ?? 0.04;
  const statusPenalty = {
    rejected_for_pack: 0.3,
    conflict_possible: 0.2,
    insufficient_evidence: 0.24,
    review_required: 0.14,
    candidate_only: 0.06,
    source_observed: 0
  }[normalizeText(status)] ?? 0.08;
  const confidenceScore = roundScore(
    authorityScore * 0.56
    + statementQualityScore * 0.22
    + evidenceDensityScore * 0.22
    + normalizedSketchScore * 0.08
    + structuralBoost
    + scopeBoost
    - typeRiskPenalty
    - statusPenalty
    - titlePenalty
    - promotionalPenalty
  );
  return {
    confidenceScore,
    confidenceBand: mapScoreBand(confidenceScore),
    confidenceInputs: {
      authorityScore,
      statementQualityScore,
      evidenceDensityScore,
      candidateSketchScore: normalizedSketchScore,
      structuralBoost,
      scopeBoost,
      typeRiskPenalty,
      statusPenalty,
      titlePenalty,
      promotionalPenalty
    }
  };
}

function buildCandidateReviewProfile({
  candidateType,
  statement,
  authorityLevel,
  sourceAuthorityScore,
  confidenceScore,
  status,
  statementSignals = null
} = {}) {
  const impactScore = resolveCandidateImpactScore(candidateType);
  const authorityRiskScore = roundScore(1 - clampUnit(sourceAuthorityScore, resolveAuthorityLevelScore(authorityLevel)));
  const statusRiskScore = resolveStatusRiskScore(status);
  const scopeSignalBoost = /所有|任何|全部|直接|上线|主链|正式规则/u.test(normalizeText(statement))
    ? 0.08
    : Number(statementSignals?.scopeSignalCount || 0) > 0
      ? 0.04
      : 0;
  const ambiguityBoost = statementSignals?.titleLike || statementSignals?.promotionalLike ? 0.06 : 0;
  const reviewPriorityScore = roundScore(
    (1 - clampUnit(confidenceScore)) * 0.38
    + impactScore * 0.34
    + statusRiskScore * 0.2
    + authorityRiskScore * 0.08
    + scopeSignalBoost
    + ambiguityBoost
  );
  let reviewPriorityBand = "low";
  if (reviewPriorityScore >= 0.82) {
    reviewPriorityBand = "critical";
  } else if (reviewPriorityScore >= 0.66) {
    reviewPriorityBand = "high";
  } else if (reviewPriorityScore >= 0.5) {
    reviewPriorityBand = "medium";
  }
  return {
    reviewPriorityScore,
    reviewPriorityBand,
    reviewPriorityInputs: {
      impactScore,
      authorityRiskScore,
      statusRiskScore,
      scopeSignalBoost,
      ambiguityBoost
    }
  };
}

function buildEvidenceWeightProfile({
  sourceAuthorityScore,
  confidenceScore,
  reviewPriorityScore
} = {}) {
  const normalizedSourceAuthorityScore = clampUnit(sourceAuthorityScore, 0.58);
  const normalizedConfidenceScore = clampUnit(confidenceScore, 0.5);
  const normalizedReviewPriorityScore = clampUnit(reviewPriorityScore, 0.5);
  const evidenceWeightScore = roundScore(
    normalizedSourceAuthorityScore * 0.48
    + normalizedConfidenceScore * 0.34
    + (1 - normalizedReviewPriorityScore) * 0.18
  );
  const evidenceWeightBand = mapScoreBand(evidenceWeightScore);
  const reviewRoutingHint = evidenceWeightScore < 0.46
    ? "force_review"
    : evidenceWeightScore < 0.68
      ? "weighted_review"
      : "sampled_review";

  return {
    evidenceWeightScore,
    evidenceWeightBand,
    reviewRoutingHint,
    evidenceWeightInputs: {
      sourceAuthorityScore: normalizedSourceAuthorityScore,
      confidenceScore: normalizedConfidenceScore,
      reviewPriorityScore: normalizedReviewPriorityScore
    }
  };
}

function summarizeScoreList(values = []) {
  const numericValues = (values || []).map((item) => Number(item)).filter((item) => Number.isFinite(item));
  if (numericValues.length === 0) {
    return {
      count: 0,
      avg: null,
      min: null,
      max: null
    };
  }
  const sum = numericValues.reduce((accumulator, value) => accumulator + value, 0);
  return {
    count: numericValues.length,
    avg: roundScore(sum / numericValues.length),
    min: roundScore(Math.min(...numericValues)),
    max: roundScore(Math.max(...numericValues))
  };
}

function compareWeightedItems(left = {}, right = {}, scoreField = "reviewPriorityScore") {
  const leftScore = Number(left?.[scoreField]) || 0;
  const rightScore = Number(right?.[scoreField]) || 0;
  if (leftScore !== rightScore) {
    return rightScore - leftScore;
  }
  const leftConfidence = Number(left?.confidenceScore) || 0;
  const rightConfidence = Number(right?.confidenceScore) || 0;
  if (leftConfidence !== rightConfidence) {
    return leftConfidence - rightConfidence;
  }
  return normalizeText(left?.candidateId || left?.reviewItemId).localeCompare(
    normalizeText(right?.candidateId || right?.reviewItemId),
    "zh-Hans-CN"
  );
}

function selectWeightedReviewItems(items = [], options = {}) {
  const totalItemCount = Array.isArray(items) ? items.length : 0;
  if (totalItemCount === 0) {
    return {
      policyVersion: "weighted_review_selection_v1",
      scoreField: options.scoreField || "reviewPriorityScore",
      totalItemCount: 0,
      selectedCount: 0,
      skippedCount: 0,
      targetCount: 0,
      selectedItems: [],
      selectedIds: [],
      thresholds: {
        highPriority: options.highPriorityThreshold ?? 0.78,
        baseline: options.baselineThreshold ?? 0.56
      }
    };
  }

  const scoreField = options.scoreField || "reviewPriorityScore";
  const targetRatio = Number.isFinite(Number(options.targetRatio)) ? Number(options.targetRatio) : 0.55;
  const targetCount = Math.max(1, Math.min(
    totalItemCount,
    Math.round(totalItemCount * targetRatio)
  ));
  const highPriorityThreshold = Number.isFinite(Number(options.highPriorityThreshold))
    ? Number(options.highPriorityThreshold)
    : 0.78;
  const baselineThreshold = Number.isFinite(Number(options.baselineThreshold))
    ? Number(options.baselineThreshold)
    : 0.56;
  const sortedItems = [...items].sort((left, right) => compareWeightedItems(left, right, scoreField));
  const selectedItems = [];
  const selectedIdSet = new Set();

  for (const item of sortedItems) {
    const score = Number(item?.[scoreField]) || 0;
    if (item?.mustReview === true || score >= highPriorityThreshold) {
      selectedItems.push(item);
      selectedIdSet.add(item.candidateId || item.reviewItemId);
    }
  }

  for (const item of sortedItems) {
    if (selectedItems.length >= targetCount) {
      break;
    }
    const itemId = item.candidateId || item.reviewItemId;
    if (selectedIdSet.has(itemId)) {
      continue;
    }
    const score = Number(item?.[scoreField]) || 0;
    if (score >= baselineThreshold || selectedItems.length === 0) {
      selectedItems.push(item);
      selectedIdSet.add(itemId);
    }
  }

  const selectedIds = selectedItems.map((item) => item.candidateId || item.reviewItemId).filter(Boolean);
  return {
    policyVersion: "weighted_review_selection_v1",
    scoreField,
    totalItemCount,
    selectedCount: selectedItems.length,
    skippedCount: Math.max(0, totalItemCount - selectedItems.length),
    targetCount,
    selectedItems,
    selectedIds,
    thresholds: {
      highPriority: highPriorityThreshold,
      baseline: baselineThreshold
    }
  };
}

module.exports = {
  buildCandidateConfidenceProfile,
  buildEvidenceWeightProfile,
  buildCandidateReviewProfile,
  buildSourceAuthorityProfile,
  clampUnit,
  compareWeightedItems,
  mapScoreBand,
  resolveAuthorityLevelScore,
  resolveSourceTypeScore,
  roundScore,
  selectWeightedReviewItems,
  summarizeScoreList
};
