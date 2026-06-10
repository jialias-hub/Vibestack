"use strict";

const { sha256 } = require("../normalization/markdown-frontmatter");

const { buildEntryProfile } = require("./knowledge-entry-model");
const { buildBlockedBy, buildEntryMaturityPolicy } = require("./entry-maturity-policy");

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeId(value, fallback = "item") {
  const text = normalizeText(value || fallback)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return text || fallback;
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function buildGovernanceResolutionMap(governanceResolutionZone = null) {
  if (!governanceResolutionZone || governanceResolutionZone.schemaVersion !== "tad_os_dkb_governance_resolution_zone_v1") {
    return new Map();
  }
  return new Map(
    (governanceResolutionZone.candidateResolutionIndex || [])
      .filter((item) => normalizeText(item?.candidateId))
      .map((item) => [item.candidateId, item])
  );
}

function buildStatementSemanticHandle(statement = "") {
  return normalizeText(statement)
    .toLowerCase()
    .replace(/应当|应该|必须|需要|要求|规则|规范|标准|不得|禁止|不允许|不能|不可|仅限|除非|请|务必/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim()
    .slice(0, 80);
}

function buildStatementSemanticHash(statement = "") {
  const normalizedStatement = normalizeText(statement)
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
  if (!normalizedStatement) {
    return "";
  }
  return sha256(normalizedStatement).slice(0, 16);
}

function buildScopeKey(knowledgeScope = null) {
  return [
    normalizeId(knowledgeScope?.tenantId || "tenant_unassigned", "tenant_unassigned"),
    normalizeId(knowledgeScope?.projectId || "project_unassigned", "project_unassigned"),
    normalizeId(knowledgeScope?.domainId || "domain_generic", "domain_generic"),
    normalizeId(knowledgeScope?.collectionId || "collection_default", "collection_default")
  ].join("__");
}

function buildKnowledgeKey(entry = {}, knowledgeScope = null) {
  const semanticSource = entry.statement || entry.label || entry.candidateId || "";
  const semanticHandle = buildStatementSemanticHandle(semanticSource);
  const semanticHash = buildStatementSemanticHash(semanticSource);
  return [
    buildScopeKey(knowledgeScope),
    normalizeId(entry.knowledgeType || "candidate", "candidate"),
    normalizeId(entry.candidateType || entry.pdeClass || "candidate", "candidate"),
    semanticHandle || normalizeId(entry.candidateId || "candidate", "candidate"),
    semanticHash || normalizeId(entry.candidateId || "candidate", "candidate")
  ].join("__");
}

function buildSourceVersionRefs(entry = {}) {
  return unique(
    (entry.sourceRefs || []).map((item) => {
      const registryRef = item?.sourceRegistryRef || null;
      return JSON.stringify({
        sourceId: normalizeText(item?.sourceId) || null,
        chunkId: normalizeText(item?.chunkId) || null,
        originRef: normalizeText(registryRef?.originRef) || null,
        versionKey: normalizeText(registryRef?.versionKey) || null,
        registryEntryId: normalizeText(registryRef?.registryEntryId) || null
      });
    })
  )
    .map((item) => JSON.parse(item))
    .filter((item) => item.sourceId || item.versionKey || item.originRef);
}

function resolveEntryMaturityPolicy(entry = {}, governanceResolution = null) {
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

function inferRegistryPresenceSnapshot(entry = {}) {
  return {
    status: normalizeText(entry.knowledgeLifecycle?.registryPresenceStatus || "active") || "active",
    reason: normalizeText(entry.knowledgeLifecycle?.registryPresenceReason) || null
  };
}

function inferAdoptionStrategy(entry = {}, governanceResolution = null, state = "candidate", maturityPolicy = null) {
  const resolvedMaturityPolicy = maturityPolicy || resolveEntryMaturityPolicy(entry, governanceResolution);
  const blockedBy = resolvedMaturityPolicy.blockedBy;
  const registryPresence = inferRegistryPresenceSnapshot(entry);

  if (registryPresence.status === "retired") {
    return {
      strategyState: "freeze_retired",
      nextAction: "freeze_and_require_revalidation",
      downstreamImpact: "exclude_from_active_compilation",
      reviewMode: "human_only",
      queueRouting: "retirement_review",
      canAutoAdvanceToPde: false,
      canAutoAdvanceToDpf: false,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: true,
      reason: "该条目已在生命周期注册表中正式退役，不能继续参与当前活跃编译。"
    };
  }
  if (registryPresence.status === "missing") {
    return {
      strategyState: "watch_missing",
      nextAction: "confirm_missing_before_reuse",
      downstreamImpact: "hold_from_new_compilation",
      reviewMode: "human_only",
      queueRouting: "missing_presence_review",
      canAutoAdvanceToPde: false,
      canAutoAdvanceToDpf: false,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: false,
      reason: "该条目当前批次缺席，需要先确认是资料暂缺还是业务已失效。"
    };
  }
  if (normalizeText(entry.knowledgeLifecycle?.registryPresenceReason) === "reactivated_from_retired") {
    return {
      strategyState: "revalidate_reactivated",
      nextAction: "revalidate_before_reuse",
      downstreamImpact: "hold_from_active_compilation",
      reviewMode: "agent_prepare_then_human",
      queueRouting: "reactivation_review",
      canAutoAdvanceToPde: false,
      canAutoAdvanceToDpf: false,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: true,
      reason: "该条目刚从退役状态重新激活，必须重新校验版本与适用边界。"
    };
  }
  if (state === "rejected") {
    return {
      strategyState: "trace_only",
      nextAction: "keep_for_trace",
      downstreamImpact: "exclude_from_compilation",
      reviewMode: "human_only",
      queueRouting: "rejected_trace",
      canAutoAdvanceToPde: false,
      canAutoAdvanceToDpf: false,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: false,
      reason: "该条目已经被拒绝，只保留追溯价值。"
    };
  }
  if (state === "compiled_candidate") {
    return {
      strategyState: "allow_dpf_candidate",
      nextAction: resolvedMaturityPolicy.nextStageHint === "dpf_candidate_compilation"
        ? "advance_to_dpf_candidate"
        : "wait_for_next_review",
      downstreamImpact: "candidate_compilation_allowed",
      reviewMode: resolvedMaturityPolicy.reviewModeHint,
      queueRouting: "dpf_candidate_ready",
      canAutoAdvanceToPde: true,
      canAutoAdvanceToDpf: true,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: false,
      reason: "该条目已经满足进入 DPF 候选编译的条件。"
    };
  }
  if (resolvedMaturityPolicy.eligibleForPde === true) {
    return {
      strategyState: "prefer_pde_review",
      nextAction: resolvedMaturityPolicy.nextStageHint === "pde_review"
        ? "advance_to_pde_review"
        : "wait_for_next_review",
      downstreamImpact: "pde_review_allowed",
      reviewMode: resolvedMaturityPolicy.reviewModeHint,
      queueRouting: "pde_review_ready",
      canAutoAdvanceToPde: true,
      canAutoAdvanceToDpf: false,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: false,
      reason: state === "verified_candidate"
        ? "该条目已具备更强证据，可优先进入 PDE 继续审查。"
        : "该条目已满足进入 PDE 继续审查的条件，可以继续自动推进。"
    };
  }
  if (blockedBy.includes("human_decision")) {
    return {
      strategyState: "hold_for_human_decision",
      nextAction: "request_human_decision",
      downstreamImpact: "hold_from_active_compilation",
      reviewMode: resolvedMaturityPolicy.reviewModeHint,
      queueRouting: "human_decision",
      canAutoAdvanceToPde: false,
      canAutoAdvanceToDpf: false,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: false,
      reason: "该条目依赖人工决策，不能由自动链路直接推进。"
    };
  }
  if (blockedBy.includes("conflict_review")) {
    return {
      strategyState: "hold_for_conflict",
      nextAction: "resolve_conflict",
      downstreamImpact: "hold_from_active_compilation",
      reviewMode: resolvedMaturityPolicy.reviewModeHint,
      queueRouting: "conflict_review",
      canAutoAdvanceToPde: false,
      canAutoAdvanceToDpf: false,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: false,
      reason: "该条目仍存在冲突，需要先完成冲突裁决。"
    };
  }
  if (blockedBy.includes("needs_boundary")) {
    return {
      strategyState: "hold_for_boundary",
      nextAction: "clarify_boundary",
      downstreamImpact: "hold_from_active_compilation",
      reviewMode: resolvedMaturityPolicy.reviewModeHint,
      queueRouting: "boundary_clarification",
      canAutoAdvanceToPde: false,
      canAutoAdvanceToDpf: false,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: false,
      reason: "该条目的边界尚未澄清，不能直接参与后续编排。"
    };
  }
  if (blockedBy.includes("needs_evidence")) {
    return {
      strategyState: "hold_for_evidence",
      nextAction: "collect_more_evidence",
      downstreamImpact: "hold_from_active_compilation",
      reviewMode: resolvedMaturityPolicy.reviewModeHint,
      queueRouting: "evidence_resolution",
      canAutoAdvanceToPde: false,
      canAutoAdvanceToDpf: false,
      shouldRemainVisibleInTrace: true,
      requiresVersionRefresh: false,
      reason: "该条目仍需补证或提升证据等级。"
    };
  }
  return {
    strategyState: state === "candidate" ? "candidate_buffer" : "trace_only",
    nextAction: state === "candidate" ? "wait_for_next_review" : "keep_for_trace",
    downstreamImpact: state === "candidate" ? "buffered_for_future_review" : "trace_only",
    reviewMode: resolvedMaturityPolicy.reviewModeHint,
    queueRouting: state === "candidate" ? "candidate_buffer" : "trace_only",
    canAutoAdvanceToPde: false,
    canAutoAdvanceToDpf: false,
    shouldRemainVisibleInTrace: true,
    requiresVersionRefresh: false,
    reason: state === "candidate"
      ? "该条目已经进入候选缓冲层，等待下一轮更明确的证据或治理输入。"
      : "该条目目前只保留追溯价值。"
  };
}

function inferLifecycleState(entry = {}, governanceResolution = null, maturityPolicy = null) {
  const resolvedMaturityPolicy = maturityPolicy || resolveEntryMaturityPolicy(entry, governanceResolution);
  return resolvedMaturityPolicy.lifecycleState;
}

function inferStateReason(entry = {}, governanceResolution = null, lifecycleState = "candidate") {
  if (lifecycleState === "rejected") {
    return "PDE 已明确拒绝该候选进入 Pack 相关知识链路。";
  }
  if (lifecycleState === "compiled_candidate") {
    return "当前候选已满足进入 DPF 编译候选层的前提，但还不是正式 Pack。";
  }
  if (lifecycleState === "verified_candidate") {
    return "治理补证已确认该候选具备更强证据，可作为更可信的知识候选继续流转。";
  }
  if (
    governanceResolution?.evidenceResolution === "unresolved_gap"
    || governanceResolution?.evidenceResolution === "partially_verified"
    || entry.reviewLane === "needs_evidence"
  ) {
    return "当前候选仍需补证或补更高等级证据。";
  }
  if (governanceResolution?.conflictResolution === "confirmed_conflict" || entry.reviewLane === "conflict_review") {
    return "当前候选仍存在冲突，需要继续审查。";
  }
  if (governanceResolution?.requiresHumanDecision === true || entry.dpfEligibility === "eligible_after_human_approval") {
    return "当前候选仍依赖人工审批，不能直接继续。";
  }
  if (entry.reviewLane === "needs_boundary" || entry.scopeStatus !== "scope_clear") {
    return "当前候选的适用边界还不清楚，需要澄清范围。";
  }
  if (entry.reviewLane === "ready_for_pde_review") {
    return "当前候选已满足进入 PDE 继续审查的条件，但还不是更高等级的可信候选。";
  }
  return "当前候选已进入知识库候选层，等待后续 PDE / DPF 决策。";
}

function buildKnowledgeLifecycle(entry = {}, knowledgeScope = null, governanceResolution = null, generatedAt = null) {
  const maturityPolicy = resolveEntryMaturityPolicy(entry, governanceResolution);
  const blockedBy = maturityPolicy.blockedBy;
  const state = inferLifecycleState(entry, governanceResolution, maturityPolicy);
  const adoptionStrategy = inferAdoptionStrategy(entry, governanceResolution, state, maturityPolicy);
  return {
    schemaVersion: "tad_os_dkb_knowledge_lifecycle_v1",
    knowledgeKey: buildKnowledgeKey(entry, knowledgeScope),
    state,
    stateReason: inferStateReason(entry, governanceResolution, state),
    sourceVersionRefs: buildSourceVersionRefs(entry),
    supersedesKnowledgeKey: null,
    supersededByKnowledgeKey: null,
    isCurrent: true,
    firstSeenAt: generatedAt || null,
    lastSeenAt: generatedAt || null,
    governanceProjection: governanceResolution ? {
      evidenceResolution: governanceResolution.evidenceResolution || null,
      conflictResolution: governanceResolution.conflictResolution || null,
      requiresHumanDecision: Boolean(governanceResolution.requiresHumanDecision),
      recommendedPdeAction: governanceResolution.recommendedPdeAction || null
    } : null,
    adoptionReadiness: {
      eligibleForPde: maturityPolicy.eligibleForPde,
      eligibleForDpf: maturityPolicy.eligibleForDpf,
      blockedBy
    },
    adoptionStrategy
  };
}

function refreshKnowledgeLifecycleStrategies(knowledgeCollections = {}) {
  return Object.fromEntries(
    Object.entries(knowledgeCollections || {}).map(([collectionKey, entries]) => [
      collectionKey,
      (Array.isArray(entries) ? entries : []).map((entry) => {
        const lifecycle = entry.knowledgeLifecycle || {};
        const governanceResolution = lifecycle.governanceProjection
          ? {
              evidenceResolution: lifecycle.governanceProjection.evidenceResolution || null,
              conflictResolution: lifecycle.governanceProjection.conflictResolution || null,
              requiresHumanDecision: lifecycle.governanceProjection.requiresHumanDecision === true,
              recommendedPdeAction: lifecycle.governanceProjection.recommendedPdeAction || null
            }
          : null;
        return {
          ...entry,
          knowledgeLifecycle: {
            ...lifecycle,
            adoptionStrategy: inferAdoptionStrategy(entry, governanceResolution, lifecycle.state || "candidate")
          }
        };
      })
    ])
  );
}

function buildKnowledgeLifecycleSummary(knowledgeCollections = {}) {
  const summary = {
    totalKnowledgeEntries: 0,
    currentEntryCount: 0,
    candidateCount: 0,
    reviewRequiredCount: 0,
    verifiedCandidateCount: 0,
    compiledCandidateCount: 0,
    rejectedCount: 0,
    supersededCount: 0
  };

  for (const entries of Object.values(knowledgeCollections || {})) {
    for (const entry of Array.isArray(entries) ? entries : []) {
      const lifecycle = entry.knowledgeLifecycle || {};
      summary.totalKnowledgeEntries += 1;
      if (lifecycle.isCurrent !== false) {
        summary.currentEntryCount += 1;
      }
      if (lifecycle.supersededByKnowledgeKey) {
        summary.supersededCount += 1;
      }
      if (lifecycle.state === "candidate") {
        summary.candidateCount += 1;
      }
      if (lifecycle.state === "review_required") {
        summary.reviewRequiredCount += 1;
      }
      if (lifecycle.state === "verified_candidate") {
        summary.verifiedCandidateCount += 1;
      }
      if (lifecycle.state === "compiled_candidate") {
        summary.compiledCandidateCount += 1;
      }
      if (lifecycle.state === "rejected") {
        summary.rejectedCount += 1;
      }
    }
  }

  return summary;
}

function attachKnowledgeLifecycle({
  knowledgeCollections = {},
  knowledgeScope = null,
  governanceResolutionZone = null,
  generatedAt = null
}) {
  const governanceResolutionMap = buildGovernanceResolutionMap(governanceResolutionZone);
  const nextCollections = Object.fromEntries(
    Object.entries(knowledgeCollections || {}).map(([collectionKey, entries]) => [
      collectionKey,
      (Array.isArray(entries) ? entries : []).map((entry) => {
        const governanceResolution = governanceResolutionMap.get(entry.candidateId) || null;
        const nextEntry = {
          ...entry,
          knowledgeLifecycle: buildKnowledgeLifecycle(entry, knowledgeScope, governanceResolution, generatedAt)
        };
        nextEntry.entryProfile = buildEntryProfile(nextEntry);
        return nextEntry;
      })
    ])
  );

  return nextCollections;
}

module.exports = {
  attachKnowledgeLifecycle,
  buildKnowledgeLifecycleSummary,
  refreshKnowledgeLifecycleStrategies
};
