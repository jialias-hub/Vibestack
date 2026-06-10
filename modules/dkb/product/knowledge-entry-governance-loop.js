"use strict";

function normalizeText(value) {
  return String(value || "").trim();
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function summarizeDistribution(values = []) {
  const distribution = {};
  for (const value of values) {
    const normalized = normalizeText(value);
    if (!normalized) {
      continue;
    }
    distribution[normalized] = (distribution[normalized] || 0) + 1;
  }
  return distribution;
}

function mergeDistributions(target = {}, source = {}) {
  for (const [key, count] of Object.entries(source || {})) {
    const normalized = normalizeText(key);
    if (!normalized || !Number.isFinite(count) || count <= 0) {
      continue;
    }
    target[normalized] = (target[normalized] || 0) + count;
  }
  return target;
}

function projectTaskRefs(evidenceTasks = []) {
  return evidenceTasks.map((item) => compactObject({
    taskId: normalizeText(item?.taskId) || (item?.queueItemId ? `frontchain_${item.queueItemId}` : null),
    queueItemId: item?.queueItemId || null,
    queueKind: normalizeText(item?.queueKind) || null,
    taskType: normalizeText(item?.taskType) || null,
    taskState: normalizeText(item?.taskState) || null,
    nextActionOwner: normalizeText(item?.nextActionOwner) || null,
    queueSource: normalizeText(item?.queueSource) || null
  })).filter((item) => item.taskId || item.queueItemId);
}

function buildResolutionIndex(governanceResolutionZone = null) {
  return new Map(
    (governanceResolutionZone?.candidateResolutionIndex || [])
      .filter((item) => normalizeText(item?.candidateId))
      .map((item) => [item.candidateId, item])
  );
}

function buildPriorityQueueIndex(governanceResolutionZone = null) {
  return new Map(
    (governanceResolutionZone?.priorityQueue || [])
      .filter((item) => normalizeText(item?.candidateId))
      .map((item) => [item.candidateId, item])
  );
}

function buildEvidenceTaskIndex(evidenceWriteback = null) {
  const map = new Map();
  for (const item of evidenceWriteback?.candidateTaskQueue || []) {
    const candidateId = normalizeText(item?.candidateId);
    if (!candidateId) {
      continue;
    }
    const current = map.get(candidateId) || [];
    current.push(item);
    map.set(candidateId, current);
  }
  return map;
}

function inferLoopStage(entry = {}, resolution = null, evidenceTasks = []) {
  const adoptionStrategyState = normalizeText(entry.knowledgeLifecycle?.adoptionStrategy?.strategyState);
  const nextStageHint = normalizeText(entry.entryProfile?.nextStageHint);
  if (entry.entryProfile?.trustState === "untrusted" || entry.knowledgeLifecycle?.state === "rejected") {
    return "rejected";
  }
  if (adoptionStrategyState === "freeze_retired") {
    return "retired_review";
  }
  if (adoptionStrategyState === "watch_missing") {
    return "missing_presence_review";
  }
  if (adoptionStrategyState === "revalidate_reactivated") {
    return "reactivation_review";
  }
  if (resolution?.requiresHumanDecision === true) {
    return "human_decision";
  }
  if (
    resolution?.conflictResolution === "confirmed_conflict"
    || normalizeText(entry.reviewLane) === "conflict_review"
    || normalizeText(entry.conflictStatus) === "possible_duplicate"
    || evidenceTasks.some((item) => normalizeText(item.queueKind) === "conflict_review")
  ) {
    return "conflict_review";
  }
  if (
    resolution?.conflictResolution === "boundary_conflict"
    || normalizeText(entry.reviewLane) === "needs_boundary"
    || normalizeText(entry.scopeStatus) !== "scope_clear"
    || evidenceTasks.some((item) => normalizeText(item.queueKind) === "boundary_clarification")
  ) {
    return "boundary_clarification";
  }
  if (
    ["unresolved_gap", "partially_verified"].includes(normalizeText(resolution?.evidenceResolution))
    || normalizeText(entry.reviewLane) === "needs_evidence"
    || ["insufficient", "needs_more_evidence"].includes(normalizeText(entry.evidenceStatus))
    || evidenceTasks.some((item) => normalizeText(item.queueKind) === "evidence_gap_resolution")
  ) {
    return "evidence_resolution";
  }
  if (
    ["verified_candidate", "compiled_candidate"].includes(normalizeText(entry.knowledgeLifecycle?.state))
    || normalizeText(entry.reviewLane) === "ready_for_pde_review"
    || nextStageHint === "pde_review"
    || nextStageHint === "dpf_candidate_compilation"
  ) {
    return "ready_for_pde";
  }
  return "candidate_review";
}

function inferLoopState(stage = "candidate_review") {
  if (stage === "rejected") {
    return "blocked";
  }
  if (["retired_review", "missing_presence_review", "reactivation_review"].includes(stage)) {
    return "blocked";
  }
  if (stage === "ready_for_pde") {
    return "ready";
  }
  return "active";
}

function inferNextActionOwner(priorityItem = null, evidenceTasks = [], loopState = "active") {
  const autonomousSuitability = normalizeText(priorityItem?.autonomousSuitability || evidenceTasks[0]?.autonomousSuitability);
  if (loopState === "blocked") {
    return "blocked";
  }
  if (loopState === "ready") {
    return "ready_for_pde";
  }
  const automationDisposition = normalizeText(
    evidenceTasks[0]?.automationDisposition || priorityItem?.automationDisposition
  );
  if (automationDisposition === "auto_execute") {
    return "agent_autonomous";
  }
  if (automationDisposition === "auto_prepare_then_human") {
    return "agent_prepare_then_human";
  }
  if (automationDisposition === "human_only") {
    return "human_only";
  }
  if (autonomousSuitability === "human_only") {
    return "human_only";
  }
  if (autonomousSuitability === "agent_prepare_then_human") {
    return "agent_prepare_then_human";
  }
  if (autonomousSuitability === "agent_resolution_candidate" || autonomousSuitability === "autonomous_ready") {
    return "agent_autonomous";
  }
  return "queued_for_governance";
}

function inferNextAction(stage = "candidate_review") {
  if (stage === "rejected") {
    return "retain_for_trace_only";
  }
  if (stage === "retired_review") {
    return "freeze_and_require_revalidation";
  }
  if (stage === "missing_presence_review") {
    return "confirm_missing_before_reuse";
  }
  if (stage === "reactivation_review") {
    return "revalidate_before_reuse";
  }
  if (stage === "ready_for_pde") {
    return "advance_to_pde";
  }
  if (stage === "evidence_resolution") {
    return "resolve_evidence";
  }
  if (stage === "boundary_clarification") {
    return "clarify_boundary";
  }
  if (stage === "conflict_review") {
    return "review_conflict";
  }
  if (stage === "human_decision") {
    return "request_human_decision";
  }
  return "review_entry";
}

function buildEntryGovernanceLoop({
  knowledgeBase = null,
  governanceResolutionZone = null,
  evidenceWriteback = null
} = {}) {
  const resolutionIndex = buildResolutionIndex(governanceResolutionZone);
  const priorityIndex = buildPriorityQueueIndex(governanceResolutionZone);
  const evidenceTaskIndex = buildEvidenceTaskIndex(evidenceWriteback);
  const entryQueue = [];

  for (const entries of Object.values(knowledgeBase?.knowledgeCollections || {})) {
    for (const entry of Array.isArray(entries) ? entries : []) {
      const resolution = resolutionIndex.get(entry.candidateId) || null;
      const priorityItem = priorityIndex.get(entry.candidateId) || null;
      const evidenceTasks = evidenceTaskIndex.get(entry.candidateId) || [];
      const currentStage = inferLoopStage(entry, resolution, evidenceTasks);
      const loopState = inferLoopState(currentStage);
      const nextAction = inferNextAction(currentStage);
      const nextActionOwner = inferNextActionOwner(priorityItem, evidenceTasks, loopState);
      const taskRefs = projectTaskRefs(evidenceTasks);
      entryQueue.push(compactObject({
        entryId: entry.knowledgeId || null,
        candidateId: entry.candidateId || null,
        knowledgeType: entry.knowledgeType || null,
        expressionKind: entry.entryProfile?.expressionKind || null,
        trustState: entry.entryProfile?.trustState || null,
        lifecycleState: entry.knowledgeLifecycle?.state || null,
        adoptionReadinessState: entry.entryProfile?.adoptionReadinessState || null,
        adoptionStrategyState: entry.entryProfile?.adoptionStrategyState || null,
        maturityScore: entry.entryProfile?.maturityScore ?? null,
        maturityBand: entry.entryProfile?.maturityBand || null,
        promotionClass: entry.entryProfile?.promotionClass || null,
        nextStageHint: entry.entryProfile?.nextStageHint || null,
        autonomousSuitability: entry.entryProfile?.autonomousSuitability || null,
        registryPresenceStatus: entry.entryProfile?.registryPresenceStatus || null,
        currentStage,
        loopState,
        nextAction,
        nextActionOwner,
        automationDisposition: normalizeText(evidenceTasks[0]?.automationDisposition || priorityItem?.automationDisposition) || null,
        automationAction: normalizeText(evidenceTasks[0]?.automationAction || priorityItem?.automationAction) || null,
        eligibleForAutonomousLoop: evidenceTasks.some((item) => item.eligibleForAutonomousLoop === true)
          || priorityItem?.eligibleForAutonomousLoop === true,
        needsHumanAfterAutomation: evidenceTasks.some((item) => item.needsHumanAfterAutomation === true)
          || priorityItem?.needsHumanAfterAutomation === true,
        queueKinds: Array.from(new Set(evidenceTasks.map((item) => normalizeText(item.queueKind)).filter(Boolean))),
        consumerScopes: Array.isArray(entry.entryProfile?.consumerScopes)
          ? entry.entryProfile.consumerScopes.slice()
          : [],
        evidenceResolution: resolution?.evidenceResolution || null,
        conflictResolution: resolution?.conflictResolution || null,
        requiresHumanDecision: resolution?.requiresHumanDecision === true,
        priority: normalizeText(evidenceTasks[0]?.priority || priorityItem?.priority) || null,
        projectionSource: taskRefs.length > 0
          ? "candidate_task_queue_projection"
          : "entry_state_projection",
        projectionVersion: "task_projected_entry_governance_loop_v1",
        taskQueueCount: evidenceTasks.length,
        queueItemRefs: evidenceTasks.map((item) => item.queueItemId).filter(Boolean),
        taskRefs,
        taskRefCount: taskRefs.length,
        sampleTaskRefs: taskRefs.slice(0, 3),
        taskTypeDistribution: summarizeDistribution(taskRefs.map((item) => item.taskType)),
        taskStateDistribution: summarizeDistribution(taskRefs.map((item) => item.taskState)),
        taskNextActionOwnerDistribution: summarizeDistribution(taskRefs.map((item) => item.nextActionOwner)),
        taskQueueSourceDistribution: summarizeDistribution(taskRefs.map((item) => item.queueSource)),
        priorityQueueItemRef: priorityItem?.queueItemId || null
      }));
    }
  }

  const summary = {
    totalEntryCount: entryQueue.length,
    activeEntryCount: entryQueue.filter((item) => item.loopState === "active").length,
    readyEntryCount: entryQueue.filter((item) => item.loopState === "ready").length,
    blockedEntryCount: entryQueue.filter((item) => item.loopState === "blocked").length,
    autonomousEntryCount: entryQueue.filter((item) => item.nextActionOwner === "agent_autonomous").length,
    preparatoryHumanEntryCount: entryQueue.filter((item) => item.nextActionOwner === "agent_prepare_then_human").length,
    humanOnlyEntryCount: entryQueue.filter((item) => item.nextActionOwner === "human_only").length,
    taskLinkedEntryCount: entryQueue.filter((item) => Number(item.taskRefCount) > 0).length,
    maturityBandDistribution: summarizeDistribution(entryQueue.map((item) => item.maturityBand)),
    promotionClassDistribution: summarizeDistribution(entryQueue.map((item) => item.promotionClass)),
    autonomousSuitabilityDistribution: summarizeDistribution(entryQueue.map((item) => item.autonomousSuitability)),
    taskTypeDistribution: entryQueue.reduce((accumulator, item) => {
      for (const [taskType, count] of Object.entries(item.taskTypeDistribution || {})) {
        accumulator[taskType] = (accumulator[taskType] || 0) + count;
      }
      return accumulator;
    }, {}),
    taskStateDistribution: entryQueue.reduce((accumulator, item) => {
      for (const [taskState, count] of Object.entries(item.taskStateDistribution || {})) {
        accumulator[taskState] = (accumulator[taskState] || 0) + count;
      }
      return accumulator;
    }, {}),
    taskNextActionOwnerDistribution: entryQueue.reduce(
      (accumulator, item) => mergeDistributions(accumulator, item.taskNextActionOwnerDistribution),
      {}
    ),
    taskQueueSourceDistribution: entryQueue.reduce(
      (accumulator, item) => mergeDistributions(accumulator, item.taskQueueSourceDistribution),
      {}
    ),
    stageDistribution: entryQueue.reduce((accumulator, item) => {
      accumulator[item.currentStage] = (accumulator[item.currentStage] || 0) + 1;
      return accumulator;
    }, {})
  };

  return {
    schemaVersion: "tad_os_dkb_entry_governance_loop_v1",
    knowledgeScope: compactObject(knowledgeBase?.knowledgeScope || {}),
    summary,
    entryQueue
  };
}

module.exports = {
  buildEntryGovernanceLoop
};
