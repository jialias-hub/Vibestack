"use strict";

const { mapScoreBand, roundScore } = require("./scoring");

function normalizeText(value) {
  return String(value || "").trim();
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function inferAuthorityRank({ authorityRank = null, authorityLevel = null, sourceAuthorityTier = null } = {}) {
  if (Number.isFinite(Number(authorityRank)) && Number(authorityRank) > 0) {
    return Number(authorityRank);
  }

  const tier = normalizeText(sourceAuthorityTier);
  if (tier === "tier_1_authoritative") {
    return 4;
  }
  if (tier === "tier_2_reliable") {
    return 3;
  }
  if (tier === "tier_3_reference") {
    return 2;
  }
  if (tier === "tier_4_weak") {
    return 1;
  }

  const level = normalizeText(authorityLevel).toUpperCase() || "C";
  if (level === "A") {
    return 4;
  }
  if (level === "B") {
    return 3;
  }
  if (level === "C") {
    return 2;
  }
  return 1;
}

function inferAuthorityScore(authorityRank = 1) {
  if (authorityRank >= 4) {
    return 0.95;
  }
  if (authorityRank >= 3) {
    return 0.82;
  }
  if (authorityRank >= 2) {
    return 0.58;
  }
  return 0.34;
}

function inferEvidenceScore(evidenceStatus = "") {
  switch (normalizeText(evidenceStatus)) {
    case "supported":
    case "sufficient_for_review":
      return 0.92;
    case "source_only":
      return 0.62;
    case "needs_more_evidence":
      return 0.34;
    case "insufficient":
      return 0.18;
    default:
      return 0.42;
  }
}

function inferScopeScore(scopeStatus = "") {
  switch (normalizeText(scopeStatus)) {
    case "scope_clear":
      return 0.9;
    case "scope_missing":
      return 0.38;
    case "scope_too_broad":
      return 0.26;
    case "scope_conflict":
      return 0.16;
    default:
      return 0.44;
  }
}

function inferConflictScore(conflictStatus = "") {
  switch (normalizeText(conflictStatus)) {
    case "none":
      return 0.92;
    case "possible_duplicate":
      return 0.56;
    case "possible_conflict":
      return 0.24;
    case "contradiction_candidate":
      return 0.12;
    default:
      return 0.32;
  }
}

function inferBoundaryScore(candidateStructure = null) {
  if (candidateStructure?.hasStructuredBoundary === true) {
    return 0.92;
  }
  if (candidateStructure?.hasExplicitScope === true) {
    return 0.78;
  }
  return 0.34;
}

function inferGovernanceScore(governanceResolution = null) {
  switch (normalizeText(governanceResolution?.evidenceResolution)) {
    case "verified_with_public_evidence":
      return 0.98;
    case "verified":
      return 0.9;
    case "partially_verified":
      return 0.6;
    case "unresolved_gap":
      return 0.22;
    default:
      return 0.5;
  }
}

function hasVerifiedGovernanceEvidence(governanceResolution = null) {
  return (
    governanceResolution?.evidenceResolution === "verified"
    || governanceResolution?.evidenceResolution === "verified_with_public_evidence"
  );
}

function buildBlockedBy({
  reviewLane = null,
  evidenceStatus = null,
  scopeStatus = null,
  conflictStatus = null,
  governanceResolution = null
} = {}) {
  const blockedBy = [];
  const hasGovernanceProjection = Boolean(governanceResolution);

  if (reviewLane === "reject_from_pack") {
    blockedBy.push("rejected");
  }
  if (
    (hasGovernanceProjection === false && (
      reviewLane === "needs_evidence"
      || ["insufficient", "needs_more_evidence"].includes(normalizeText(evidenceStatus))
    ))
    || governanceResolution?.evidenceResolution === "unresolved_gap"
    || governanceResolution?.evidenceResolution === "partially_verified"
  ) {
    blockedBy.push("needs_evidence");
  }
  if (
    (hasGovernanceProjection === false && (
      reviewLane === "needs_boundary"
      || normalizeText(scopeStatus) !== "scope_clear"
    ))
    || governanceResolution?.conflictResolution === "boundary_conflict"
  ) {
    blockedBy.push("needs_boundary");
  }
  if (
    (hasGovernanceProjection === false && (
      reviewLane === "conflict_review"
      || (normalizeText(conflictStatus) && normalizeText(conflictStatus) !== "none")
    ))
    || governanceResolution?.conflictResolution === "confirmed_conflict"
  ) {
    blockedBy.push("conflict_review");
  }
  if (governanceResolution?.requiresHumanDecision === true) {
    blockedBy.push("human_decision");
  }

  return unique(blockedBy);
}

function inferDpfEligibility({
  candidateType = null,
  ruleStrength = null,
  reviewLane = null,
  authorityRank = 1,
  candidateStructure = null,
  governanceResolution = null
} = {}) {
  const verifiedGovernance = hasVerifiedGovernanceEvidence(governanceResolution);
  const hasCompilationBoundary = (
    candidateStructure?.hasStructuredBoundary === true
    || candidateStructure?.hasExplicitScope === true
  );

  if (reviewLane === "reject_from_pack") {
    return "rejected";
  }

  let baseEligibility = "not_eligible";
  if (candidateType === "fact" && reviewLane === "ready_for_pde_review" && authorityRank >= 3) {
    baseEligibility = "eligible_after_pde_review";
  } else if (authorityRank <= 2) {
    baseEligibility = reviewLane === "needs_evidence" ? "not_eligible" : "eligible_after_human_approval";
  } else if (ruleStrength === "blocking_rule_candidate_needs_review") {
    baseEligibility = "eligible_after_human_approval";
  } else if (reviewLane === "ready_for_pde_review") {
    baseEligibility = verifiedGovernance && hasCompilationBoundary && authorityRank >= 3
      ? "eligible_after_pde_review"
      : "eligible_after_human_approval";
  } else if (reviewLane === "conflict_review" || reviewLane === "needs_boundary") {
    baseEligibility = "eligible_after_human_approval";
  }

  if (
    governanceResolution?.requiresHumanDecision === true
    && baseEligibility !== "rejected"
    && baseEligibility !== "not_eligible"
  ) {
    return "eligible_after_human_approval";
  }
  return baseEligibility;
}

function inferLifecycleState({ reviewLane = null, dpfEligibility = null, blockedBy = [], governanceResolution = null } = {}) {
  if (blockedBy.includes("rejected")) {
    return "rejected";
  }
  if (
    reviewLane === "ready_for_pde_review"
    && dpfEligibility === "eligible_after_pde_review"
    && blockedBy.length === 0
  ) {
    return "compiled_candidate";
  }
  if (
    hasVerifiedGovernanceEvidence(governanceResolution)
    && blockedBy.includes("conflict_review") === false
    && blockedBy.includes("needs_boundary") === false
    && blockedBy.includes("human_decision") === false
  ) {
    return "verified_candidate";
  }
  if (blockedBy.length > 0) {
    return "review_required";
  }
  return "candidate";
}

function inferPromotionClass(lifecycleState = "candidate") {
  if (lifecycleState === "rejected") {
    return "rejected";
  }
  if (lifecycleState === "compiled_candidate") {
    return "compiled_ready";
  }
  if (lifecycleState === "verified_candidate") {
    return "verified_ready";
  }
  if (lifecycleState === "review_required") {
    return "blocked";
  }
  return "candidate_only";
}

function canAdvanceToPdeReview({ reviewLane = null, blockedBy = [], lifecycleState = "candidate" } = {}) {
  return (
    lifecycleState !== "rejected"
    && normalizeText(reviewLane) === "ready_for_pde_review"
    && Array.isArray(blockedBy)
    && blockedBy.length === 0
  );
}

function inferReviewModeHint({ blockedBy = [], reviewRoutingHint = null, promotionClass = "candidate_only" } = {}) {
  if (promotionClass === "rejected" || blockedBy.includes("human_decision")) {
    return "human_only";
  }
  if (blockedBy.includes("conflict_review")) {
    return "force_review";
  }
  if (normalizeText(reviewRoutingHint) === "sampled_review" && promotionClass === "compiled_ready") {
    return "sampled_review";
  }
  return normalizeText(reviewRoutingHint) || "weighted_review";
}

function inferNextStageHint({ promotionClass = "candidate_only", blockedBy = [], eligibleForPde = false } = {}) {
  if (promotionClass === "rejected") {
    return "rejected_trace";
  }
  if (blockedBy.includes("human_decision")) {
    return "human_decision";
  }
  if (blockedBy.includes("conflict_review")) {
    return "conflict_review";
  }
  if (blockedBy.includes("needs_boundary")) {
    return "boundary_clarification";
  }
  if (blockedBy.includes("needs_evidence")) {
    return "evidence_resolution";
  }
  if (promotionClass === "compiled_ready") {
    return "dpf_candidate_compilation";
  }
  if (promotionClass === "verified_ready" || eligibleForPde) {
    return "pde_review";
  }
  return "candidate_buffer";
}

function inferAutonomousSuitability({ promotionClass = "candidate_only", blockedBy = [], eligibleForPde = false } = {}) {
  if (promotionClass === "rejected") {
    return "trace_only";
  }
  if (blockedBy.includes("human_decision")) {
    return "human_only";
  }
  if (blockedBy.includes("conflict_review")) {
    return "agent_prepare_then_human";
  }
  if (blockedBy.includes("needs_evidence") || blockedBy.includes("needs_boundary")) {
    return "agent_resolution_candidate";
  }
  if (promotionClass === "compiled_ready" || promotionClass === "verified_ready" || eligibleForPde) {
    return "autonomous_ready";
  }
  return "manual_queue_candidate";
}

function buildExplanationCodes({
  candidateType = null,
  authorityRank = 1,
  evidenceStatus = null,
  scopeStatus = null,
  conflictStatus = null,
  candidateStructure = null,
  governanceResolution = null,
  blockedBy = [],
  promotionClass = "candidate_only",
  eligibleForPde = false
} = {}) {
  const codes = [];

  if (promotionClass === "rejected") {
    codes.push("rejected_for_pack");
  }
  if (blockedBy.includes("needs_evidence")) {
    codes.push("needs_evidence");
  }
  if (blockedBy.includes("needs_boundary")) {
    codes.push("missing_boundary");
  }
  if (blockedBy.includes("conflict_review")) {
    codes.push("conflict_review_required");
  }
  if (blockedBy.includes("human_decision")) {
    codes.push("human_decision_required");
  }
  if (authorityRank >= 3) {
    codes.push("high_authority_source");
  } else {
    codes.push("low_authority_source");
  }
  if (hasVerifiedGovernanceEvidence(governanceResolution)) {
    codes.push("governance_verified_evidence");
  }
  if (normalizeText(evidenceStatus) === "source_only") {
    codes.push("source_only_evidence");
  }
  if (normalizeText(scopeStatus) === "scope_clear") {
    codes.push("scope_clear");
  }
  if (normalizeText(conflictStatus) === "none") {
    codes.push("conflict_clear");
  }
  if (candidateStructure?.hasStructuredBoundary === true) {
    codes.push("structured_boundary_ready");
  }
  if (eligibleForPde) {
    codes.push("pde_review_ready");
  }
  if (promotionClass === "compiled_ready" && candidateType === "fact") {
    codes.push("high_authority_fact_ready");
  }

  return unique(codes);
}

function buildEntryMaturityPolicy({
  candidateType = null,
  authorityRank = null,
  authorityLevel = null,
  sourceAuthorityTier = null,
  ruleStrength = null,
  reviewLane = null,
  evidenceStatus = null,
  scopeStatus = null,
  conflictStatus = null,
  candidateStructure = null,
  governanceResolution = null,
  reviewRoutingHint = null
} = {}) {
  const resolvedAuthorityRank = inferAuthorityRank({
    authorityRank,
    authorityLevel,
    sourceAuthorityTier
  });
  const blockedBy = buildBlockedBy({
    reviewLane,
    evidenceStatus,
    scopeStatus,
    conflictStatus,
    governanceResolution
  });
  const dpfEligibility = inferDpfEligibility({
    candidateType,
    ruleStrength,
    reviewLane,
    authorityRank: resolvedAuthorityRank,
    candidateStructure,
    governanceResolution
  });
  const lifecycleState = inferLifecycleState({
    reviewLane,
    dpfEligibility,
    blockedBy,
    governanceResolution
  });
  const promotionClass = inferPromotionClass(lifecycleState);
  const eligibleForPde = canAdvanceToPdeReview({
    reviewLane,
    blockedBy,
    lifecycleState
  });
  const eligibleForDpf = lifecycleState === "compiled_candidate";
  const reviewModeHint = inferReviewModeHint({
    blockedBy,
    reviewRoutingHint,
    promotionClass
  });
  const nextStageHint = inferNextStageHint({
    promotionClass,
    blockedBy,
    eligibleForPde
  });
  const autonomousSuitability = inferAutonomousSuitability({
    promotionClass,
    blockedBy,
    eligibleForPde
  });
  const explanationCodes = buildExplanationCodes({
    candidateType,
    authorityRank: resolvedAuthorityRank,
    evidenceStatus,
    scopeStatus,
    conflictStatus,
    candidateStructure,
    governanceResolution,
    blockedBy,
    promotionClass,
    eligibleForPde
  });

  const baseScore = (
    inferAuthorityScore(resolvedAuthorityRank) * 0.24
    + inferEvidenceScore(evidenceStatus) * 0.22
    + inferScopeScore(scopeStatus) * 0.14
    + inferConflictScore(conflictStatus) * 0.14
    + inferBoundaryScore(candidateStructure) * 0.1
    + inferGovernanceScore(governanceResolution) * 0.16
  );
  const promotionBonus = (
    promotionClass === "compiled_ready" ? 0.08
      : promotionClass === "verified_ready" ? 0.05
        : promotionClass === "candidate_only" ? 0.01
          : promotionClass === "rejected" ? -0.12
            : -0.05
  );
  const maturityScore = roundScore(baseScore + promotionBonus);
  const maturityBand = mapScoreBand(maturityScore);

  return {
    schemaVersion: "tad_os_entry_maturity_policy_v1",
    authorityRank: resolvedAuthorityRank,
    blockedBy,
    dpfEligibility,
    lifecycleState,
    promotionClass,
    maturityScore,
    maturityBand,
    reviewModeHint,
    nextStageHint,
    autonomousSuitability,
    explanationCodes,
    eligibleForPde,
    eligibleForDpf
  };
}

module.exports = {
  buildBlockedBy,
  buildEntryMaturityPolicy,
  inferAuthorityRank
};
