"use strict";

const { buildEntryMaturityPolicy } = require("./entry-maturity-policy");

function normalizeText(value) {
  return String(value || "").trim();
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function inferExpressionKind(entry = {}) {
  if (["promptHints", "validationHints"].includes(entry.knowledgeType)) {
    return "agent_language";
  }
  return "human_language";
}

function inferTrustState(entry = {}) {
  const lifecycleState = entry.knowledgeLifecycle?.state || null;
  if (lifecycleState === "rejected") {
    return "untrusted";
  }
  if (lifecycleState === "compiled_candidate" || lifecycleState === "verified_candidate") {
    return "verified";
  }
  if (lifecycleState === "review_required") {
    return "pending_verification";
  }
  return "unverified";
}

function inferCertificationState(entry = {}) {
  const trustState = inferTrustState(entry);
  if (trustState === "verified") {
    return "certified";
  }
  if (trustState === "pending_verification") {
    return "pending_certification";
  }
  if (trustState === "untrusted") {
    return "not_trustworthy";
  }
  return "uncertified";
}

function inferConsumerScopes(entry = {}) {
  const scopes = ["trace_only"];
  const usableIn = Array.isArray(entry.usableIn) ? entry.usableIn : [];

  if (usableIn.includes("prd_candidate") || inferExpressionKind(entry) === "human_language") {
    scopes.push("human_readable");
  }
  if (usableIn.includes("pde_candidate") || inferExpressionKind(entry) === "agent_language") {
    scopes.push("agent_reasoning");
  }
  if (usableIn.includes("dpf_candidate_after_review")) {
    scopes.push("pack_compilation");
  }

  return unique(scopes);
}

function inferAdoptionReadinessState(entry = {}) {
  const lifecycleState = entry.knowledgeLifecycle?.state || null;
  const registryPresenceStatus = entry.knowledgeLifecycle?.registryPresenceStatus || null;
  const blockedBy = Array.isArray(entry.knowledgeLifecycle?.adoptionReadiness?.blockedBy)
    ? entry.knowledgeLifecycle.adoptionReadiness.blockedBy
    : [];
  const nextStageHint = normalizeText(entry.entryProfile?.nextStageHint);

  if (registryPresenceStatus === "retired") {
    return "trace_only";
  }
  if (lifecycleState === "rejected") {
    return "trace_only";
  }
  if (lifecycleState === "compiled_candidate") {
    return "ready_for_dpf_candidate";
  }
  if (lifecycleState === "verified_candidate") {
    return "ready_for_pde";
  }
  if (blockedBy.includes("human_decision")) {
    return "human_decision_required";
  }
  if (blockedBy.includes("conflict_review")) {
    return "conflict_review_required";
  }
  if (blockedBy.includes("needs_boundary")) {
    return "boundary_clarification_required";
  }
  if (blockedBy.includes("needs_evidence")) {
    return "evidence_resolution_required";
  }
  if (nextStageHint === "pde_review") {
    return "ready_for_pde";
  }
  if (lifecycleState === "candidate") {
    return "candidate_buffer";
  }
  return "review_required";
}

function inferAdoptionStrategyState(entry = {}) {
  return entry.knowledgeLifecycle?.adoptionStrategy?.strategyState || null;
}

function resolveEntryMaturityProfile(entry = {}) {
  const governanceResolution = entry.knowledgeLifecycle?.governanceProjection
    ? {
        evidenceResolution: entry.knowledgeLifecycle.governanceProjection.evidenceResolution || null,
        conflictResolution: entry.knowledgeLifecycle.governanceProjection.conflictResolution || null,
        requiresHumanDecision: entry.knowledgeLifecycle.governanceProjection.requiresHumanDecision === true
      }
    : null;

  return buildEntryMaturityPolicy({
    candidateType: entry.candidateType,
    authorityLevel: entry.authorityLevel,
    sourceAuthorityTier: entry.sourceAuthorityTier,
    ruleStrength: entry.ruleStrength,
    reviewLane: entry.reviewLane,
    evidenceStatus: entry.evidenceStatus,
    scopeStatus: entry.scopeStatus,
    conflictStatus: entry.conflictStatus,
    candidateStructure: entry.candidateStructure,
    governanceResolution,
    reviewRoutingHint: entry.reviewRoutingHint
  });
}

function buildEntryProfile(entry = {}) {
  const maturityProfile = resolveEntryMaturityProfile(entry);
  return {
    schemaVersion: "tad_os_dkb_entry_profile_v1",
    entryId: entry.knowledgeId || null,
    knowledgeType: entry.knowledgeType || null,
    candidateType: entry.candidateType || null,
    expressionKind: inferExpressionKind(entry),
    trustState: inferTrustState(entry),
    certificationState: inferCertificationState(entry),
    lifecycleState: entry.knowledgeLifecycle?.state || null,
    adoptionReadinessState: inferAdoptionReadinessState(entry),
    adoptionStrategyState: inferAdoptionStrategyState(entry),
    registryPresenceStatus: entry.knowledgeLifecycle?.registryPresenceStatus || null,
    registryPresenceReason: entry.knowledgeLifecycle?.registryPresenceReason || null,
    sourceAuthorityTier: entry.sourceAuthorityTier || null,
    sourceAuthorityBand: entry.sourceAuthorityBand || null,
    confidenceBand: entry.confidenceBand || null,
    reviewPriorityBand: entry.reviewPriorityBand || null,
    evidenceWeightBand: entry.evidenceWeightBand || null,
    reviewRoutingHint: entry.reviewRoutingHint || null,
    maturityScore: maturityProfile.maturityScore,
    maturityBand: maturityProfile.maturityBand,
    promotionClass: maturityProfile.promotionClass,
    nextStageHint: maturityProfile.nextStageHint,
    autonomousSuitability: maturityProfile.autonomousSuitability,
    promotionReasonCodes: maturityProfile.explanationCodes,
    consumerScopes: inferConsumerScopes(entry)
  };
}

function buildEntryModelContract() {
  return {
    schemaVersion: "tad_os_dkb_entry_model_v1",
    expressionKinds: ["human_language", "agent_language"],
    trustStates: ["verified", "pending_verification", "unverified", "untrusted"],
    certificationStates: ["certified", "pending_certification", "uncertified", "not_trustworthy"],
    lifecycleStates: [
      "candidate",
      "review_required",
      "verified_candidate",
      "compiled_candidate",
      "rejected"
    ],
    adoptionReadinessStates: [
      "trace_only",
      "candidate_buffer",
      "review_required",
      "evidence_resolution_required",
      "boundary_clarification_required",
      "conflict_review_required",
      "human_decision_required",
      "ready_for_pde",
      "ready_for_dpf_candidate"
    ],
    adoptionStrategyStates: [
      "trace_only",
      "candidate_buffer",
      "hold_for_evidence",
      "hold_for_boundary",
      "hold_for_conflict",
      "hold_for_human_decision",
      "prefer_pde_review",
      "allow_dpf_candidate",
      "watch_missing",
      "freeze_retired",
      "revalidate_reactivated"
    ],
    registryPresenceStatuses: ["active", "missing", "retired", null],
    authorityTiers: [
      "tier_1_authoritative",
      "tier_2_reliable",
      "tier_3_reference",
      "tier_4_weak"
    ],
    scoreBands: ["high", "medium", "low", null],
    reviewRoutingHints: ["force_review", "weighted_review", "sampled_review", null],
    promotionClasses: ["rejected", "blocked", "candidate_only", "verified_ready", "compiled_ready"],
    nextStageHints: [
      "rejected_trace",
      "human_decision",
      "conflict_review",
      "boundary_clarification",
      "evidence_resolution",
      "pde_review",
      "dpf_candidate_compilation",
      "candidate_buffer"
    ],
    autonomousSuitabilityStates: [
      "trace_only",
      "human_only",
      "agent_prepare_then_human",
      "agent_resolution_candidate",
      "autonomous_ready",
      "manual_queue_candidate"
    ],
    consumerScopes: ["human_readable", "agent_reasoning", "pack_compilation", "trace_only"]
  };
}

function buildEntryModelSummary(knowledgeCollections = {}) {
  const summary = {
    totalEntryCount: 0,
    knowledgeTypeDistribution: {},
    candidateTypeDistribution: {},
    expressionKindDistribution: {},
    trustStateDistribution: {},
    certificationStateDistribution: {},
    lifecycleStateDistribution: {},
    adoptionReadinessDistribution: {},
    adoptionStrategyDistribution: {},
    registryPresenceDistribution: {},
    sourceAuthorityTierDistribution: {},
    sourceAuthorityBandDistribution: {},
    confidenceBandDistribution: {},
    reviewPriorityBandDistribution: {},
    evidenceWeightBandDistribution: {},
    reviewRoutingHintDistribution: {},
    maturityBandDistribution: {},
    promotionClassDistribution: {},
    nextStageHintDistribution: {},
    autonomousSuitabilityDistribution: {},
    consumerScopeDistribution: {}
  };

  for (const entries of Object.values(knowledgeCollections || {})) {
    for (const entry of Array.isArray(entries) ? entries : []) {
      const profile = entry.entryProfile || buildEntryProfile(entry);
      summary.totalEntryCount += 1;
      if (profile.knowledgeType) {
        summary.knowledgeTypeDistribution[profile.knowledgeType] = (summary.knowledgeTypeDistribution[profile.knowledgeType] || 0) + 1;
      }
      if (profile.candidateType) {
        summary.candidateTypeDistribution[profile.candidateType] = (summary.candidateTypeDistribution[profile.candidateType] || 0) + 1;
      }
      summary.expressionKindDistribution[profile.expressionKind] = (summary.expressionKindDistribution[profile.expressionKind] || 0) + 1;
      summary.trustStateDistribution[profile.trustState] = (summary.trustStateDistribution[profile.trustState] || 0) + 1;
      summary.certificationStateDistribution[profile.certificationState] = (summary.certificationStateDistribution[profile.certificationState] || 0) + 1;
      if (profile.lifecycleState) {
        summary.lifecycleStateDistribution[profile.lifecycleState] = (summary.lifecycleStateDistribution[profile.lifecycleState] || 0) + 1;
      }
      if (profile.adoptionReadinessState) {
        summary.adoptionReadinessDistribution[profile.adoptionReadinessState] = (summary.adoptionReadinessDistribution[profile.adoptionReadinessState] || 0) + 1;
      }
      if (profile.adoptionStrategyState) {
        summary.adoptionStrategyDistribution[profile.adoptionStrategyState] = (summary.adoptionStrategyDistribution[profile.adoptionStrategyState] || 0) + 1;
      }
      if (profile.registryPresenceStatus) {
        summary.registryPresenceDistribution[profile.registryPresenceStatus] = (summary.registryPresenceDistribution[profile.registryPresenceStatus] || 0) + 1;
      }
      if (profile.sourceAuthorityTier) {
        summary.sourceAuthorityTierDistribution[profile.sourceAuthorityTier] = (summary.sourceAuthorityTierDistribution[profile.sourceAuthorityTier] || 0) + 1;
      }
      if (profile.sourceAuthorityBand) {
        summary.sourceAuthorityBandDistribution[profile.sourceAuthorityBand] = (summary.sourceAuthorityBandDistribution[profile.sourceAuthorityBand] || 0) + 1;
      }
      if (profile.confidenceBand) {
        summary.confidenceBandDistribution[profile.confidenceBand] = (summary.confidenceBandDistribution[profile.confidenceBand] || 0) + 1;
      }
      if (profile.reviewPriorityBand) {
        summary.reviewPriorityBandDistribution[profile.reviewPriorityBand] = (summary.reviewPriorityBandDistribution[profile.reviewPriorityBand] || 0) + 1;
      }
      if (profile.evidenceWeightBand) {
        summary.evidenceWeightBandDistribution[profile.evidenceWeightBand] = (summary.evidenceWeightBandDistribution[profile.evidenceWeightBand] || 0) + 1;
      }
      if (profile.reviewRoutingHint) {
        summary.reviewRoutingHintDistribution[profile.reviewRoutingHint] = (summary.reviewRoutingHintDistribution[profile.reviewRoutingHint] || 0) + 1;
      }
      if (profile.maturityBand) {
        summary.maturityBandDistribution[profile.maturityBand] = (summary.maturityBandDistribution[profile.maturityBand] || 0) + 1;
      }
      if (profile.promotionClass) {
        summary.promotionClassDistribution[profile.promotionClass] = (summary.promotionClassDistribution[profile.promotionClass] || 0) + 1;
      }
      if (profile.nextStageHint) {
        summary.nextStageHintDistribution[profile.nextStageHint] = (summary.nextStageHintDistribution[profile.nextStageHint] || 0) + 1;
      }
      if (profile.autonomousSuitability) {
        summary.autonomousSuitabilityDistribution[profile.autonomousSuitability] = (summary.autonomousSuitabilityDistribution[profile.autonomousSuitability] || 0) + 1;
      }
      for (const consumerScope of profile.consumerScopes || []) {
        summary.consumerScopeDistribution[consumerScope] = (summary.consumerScopeDistribution[consumerScope] || 0) + 1;
      }
    }
  }

  return summary;
}

function attachEntryProfiles(knowledgeCollections = {}) {
  return Object.fromEntries(
    Object.entries(knowledgeCollections || {}).map(([collectionKey, entries]) => [
      collectionKey,
      (Array.isArray(entries) ? entries : []).map((entry) => ({
        ...entry,
        entryProfile: buildEntryProfile(entry)
      }))
    ])
  );
}

module.exports = {
  attachEntryProfiles,
  buildEntryProfile,
  buildEntryModelContract,
  buildEntryModelSummary
};
