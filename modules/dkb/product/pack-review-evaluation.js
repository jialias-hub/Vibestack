"use strict";

const path = require("node:path");

const { buildBoundaryAnswers } = require("./pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function buildSemanticAdvisoryDigest(semanticAdvisory = null) {
  if (!semanticAdvisory || typeof semanticAdvisory !== "object") {
    return null;
  }
  return {
    candidateId: semanticAdvisory.candidateId || null,
    reason: semanticAdvisory.reason || null,
    confidence: semanticAdvisory.confidence ?? null,
    reviewHints: cloneJson(semanticAdvisory.reviewHints || []),
    suggestedPdeClass: semanticAdvisory.suggestedPdeClass || null,
    suggestedScopeStatus: semanticAdvisory.suggestedScopeStatus || null,
    suggestedConflictStatus: semanticAdvisory.suggestedConflictStatus || null,
    suggestedEvidenceStatus: semanticAdvisory.suggestedEvidenceStatus || null
  };
}

function buildSemanticAdvisorySummary(buildStrategyDraft = {}) {
  const advisoryMap = new Map();
  for (const decision of buildStrategyDraft.candidateDecisions || []) {
    const advisory = buildSemanticAdvisoryDigest(decision.semanticAdvisory || null);
    if (!advisory?.candidateId) {
      continue;
    }
    advisoryMap.set(advisory.candidateId, advisory);
  }
  return {
    advisoryCount: advisoryMap.size,
    advisedCandidateIds: Array.from(advisoryMap.keys())
  };
}

function buildDecisionMaps(buildStrategyDraft = {}) {
  const byCandidateId = new Map();
  for (const decision of buildStrategyDraft.candidateDecisions || []) {
    if (decision?.candidateId) {
      byCandidateId.set(decision.candidateId, decision);
    }
  }
  return { byCandidateId };
}

function collectBlockedDecisions(buildStrategyDraft = {}) {
  return (buildStrategyDraft.candidateDecisions || []).filter((decision) => (
    decision.blockedFromPack === true
    || decision.reviewDisposition === "rejected_from_pack"
  ));
}

function collectDeferredDecisionGroups(buildStrategyDraft = {}) {
  const deferred = {
    evidence: [],
    boundary: [],
    conflict: []
  };

  for (const decision of buildStrategyDraft.candidateDecisions || []) {
    if (decision.reviewDisposition === "needs_evidence_review") {
      deferred.evidence.push(decision);
    } else if (decision.reviewDisposition === "needs_boundary_review") {
      deferred.boundary.push(decision);
    } else if (decision.reviewDisposition === "needs_conflict_review") {
      deferred.conflict.push(decision);
    }
  }

  return deferred;
}

function reviewStatusFromInputs(blockedDecisions, deferredGroups, candidateChanges) {
  if (blockedDecisions.length > 0) {
    return "blocked";
  }
  if (deferredGroups.evidence.length > 0 || deferredGroups.boundary.length > 0 || deferredGroups.conflict.length > 0) {
    return "needs_review";
  }
  if (candidateChanges.length > 0) {
    return "needs_review";
  }
  return "needs_review";
}

function buildReviewDecision(blockedDecisions, deferredGroups, candidateChanges) {
  const status = reviewStatusFromInputs(blockedDecisions, deferredGroups, candidateChanges);
  const reasons = [];

  if (blockedDecisions.length > 0) {
    reasons.push("存在被明确拒绝进入 Pack 的候选，当前不能进入发布候选阶段。");
  }
  if (deferredGroups.evidence.length > 0 || deferredGroups.boundary.length > 0 || deferredGroups.conflict.length > 0) {
    reasons.push("仍有证据、边界或冲突待复核候选，不能跳过人工审查。");
  }
  if (candidateChanges.length > 0) {
    reasons.push("candidateChanges 只是候选编译结果，仍需人工审批和后续验证。");
  }
  reasons.push("本轮 Review / Evaluation 只做确定性建包期审查，不做发布。");

  return {
    status,
    canPublish: false,
    canEnterPublishCandidate: false,
    requiresHumanApproval: true,
    recommendedNextState: "human_review",
    reasons: unique(reasons)
  };
}

function buildApprovalQueue(candidateChanges = [], decisionMaps = { byCandidateId: new Map() }) {
  return candidateChanges.map((change) => {
    const decision = decisionMaps.byCandidateId.get(change.candidateId) || null;
    return {
      queueItemId: `approval_${change.changeId}`,
      candidateId: change.candidateId,
      changeId: change.changeId,
      sourceRefs: change.sourceRefs || [],
      evidenceIds: change.evidenceIds || [],
      reason: (decision?.reasons || change.reasons || [])[0] || "该候选变更需要人工审批。",
      requiredAction: "人工审批候选变更，不得自动生效。",
      semanticAdvisoryDigest: buildSemanticAdvisoryDigest(change.semanticAdvisory || decision?.semanticAdvisory || null),
      canAffectPack: false
    };
  });
}

function buildDeferredQueueItems(decisions = [], queueKind = "evidence") {
  const actionMap = {
    evidence: "补充更高优先级证据后再复核。",
    boundary: "先澄清适用范围和边界，再继续审查。",
    conflict: "先做人工作冲突复核，再决定是否继续推进。"
  };

  return decisions.map((decision) => ({
    queueItemId: `${queueKind}_${decision.decisionId}`,
    candidateId: decision.candidateId,
    decisionId: decision.decisionId,
    sourceRefs: decision.sourceRefs || [],
    evidenceIds: decision.evidenceIds || [],
    reason: (decision.reasons || [])[0] || "当前候选需要进入复核队列。",
    requiredAction: actionMap[queueKind],
    semanticAdvisoryDigest: buildSemanticAdvisoryDigest(decision.semanticAdvisory || null),
    canAffectPack: false
  }));
}

function buildBlockedReleaseItems(blockedDecisions = []) {
  return blockedDecisions.map((decision) => ({
    queueItemId: `blocked_release_${decision.decisionId}`,
    candidateId: decision.candidateId,
    decisionId: decision.decisionId,
    sourceRefs: decision.sourceRefs || [],
    evidenceIds: decision.evidenceIds || [],
    reason: (decision.reasons || [])[0] || "当前候选被阻断，不能进入发布候选阶段。",
    requiredAction: "先处理阻断项，再考虑是否重新进入候选审查。",
    semanticAdvisoryDigest: buildSemanticAdvisoryDigest(decision.semanticAdvisory || null),
    canAffectPack: false
  }));
}

function buildEvaluationSamples(candidateChanges = []) {
  const grouped = new Map();

  for (const change of candidateChanges) {
    const targetPackArea = change.targetPackArea || "reviewOnly";
    if (["reviewOnly", "rejected"].includes(targetPackArea)) {
      continue;
    }
    const current = grouped.get(targetPackArea) || {
      sampleId: `sample_${targetPackArea}`,
      targetPackArea,
      candidateIds: [],
      validationGoal: `验证 ${targetPackArea} 区域的候选变更是否满足人工审批前提。`,
      requiredBeforePublish: true
    };
    current.candidateIds.push(change.candidateId);
    grouped.set(targetPackArea, current);
  }

  return Array.from(grouped.values()).map((item) => ({
    ...item,
    candidateIds: unique(item.candidateIds)
  }));
}

function buildPublishReadiness(reviewDecision, approvalQueue, blockedReleaseItems, deferredGroups) {
  return {
    status: reviewDecision.status,
    canPublish: false,
    canEnterPublishCandidate: false,
    requiresHumanApproval: true,
    pendingApprovalCount: approvalQueue.length,
    blockedReleaseCount: blockedReleaseItems.length,
    pendingDeferredCount: deferredGroups.evidence.length + deferredGroups.boundary.length + deferredGroups.conflict.length,
    reason: "当前只完成建包期 Review / Evaluation，必须先经过人工审批与验证计划，不能直接进入发布。"
  };
}

function buildRiskAssessment(buildStrategyDraft, candidateChanges, blockedReleaseItems, deferredGroups) {
  const decisions = buildStrategyDraft?.candidateDecisions || [];
  const reasons = [];
  const hasLowAuthority = decisions.some((item) => String(item.authorityLevel || "").toUpperCase() === "C" || String(item.authorityLevel || "").toUpperCase() === "D");
  const hasActionObligation = candidateChanges.some((item) => item.targetPackArea === "actionObligations");

  let riskLevel = "medium";
  if (blockedReleaseItems.length > 0 || deferredGroups.conflict.length > 0) {
    riskLevel = "high";
  }

  if (blockedReleaseItems.length > 0) {
    reasons.push("存在被明确阻断的候选，当前发布候选阶段被阻断。");
  }
  if (deferredGroups.conflict.length > 0) {
    reasons.push("存在冲突待审项，必须先完成冲突复核。");
  }
  if (deferredGroups.evidence.length > 0) {
    reasons.push("存在证据待补项，当前候选不能视为稳定变更。");
  }
  if (deferredGroups.boundary.length > 0) {
    reasons.push("存在边界不清项，必须先明确适用范围。");
  }
  if (hasLowAuthority) {
    reasons.push("存在低权威来源候选，不能跳过人工审批。");
  }
  if (hasActionObligation) {
    reasons.push("存在 action obligation 候选，需要确认不会被误当成 blocking required point。");
  }

  return {
    riskLevel,
    reasons: unique(reasons),
    requiresHumanApproval: true,
    evaluatedDeterministically: true
  };
}

function buildReviewSummary({
  patchCandidate,
  blockedDecisions,
  deferredGroups,
  approvalQueue,
  evidenceReviewItems,
  boundaryReviewItems,
  conflictReviewItems,
  blockedReleaseItems,
  evaluationSamples
}) {
  return {
    candidateChangeCount: (patchCandidate.candidateChanges || []).length,
    blockedItemCount: blockedDecisions.length,
    deferredItemCount: deferredGroups.evidence.length + deferredGroups.boundary.length + deferredGroups.conflict.length,
    approvalQueueCount: approvalQueue.length,
    evidenceReviewCount: evidenceReviewItems.length,
    boundaryReviewCount: boundaryReviewItems.length,
    conflictReviewCount: conflictReviewItems.length,
    evaluationSampleCount: evaluationSamples.length,
    strategyDecisionCount: patchCandidate.sourceBuildStrategyRef?.candidateDecisionCount || null
  };
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_pack_review_evaluation_only",
    canPublish: false,
    canEnterPublishCandidate: false,
    canAffectPack: false,
    requiresHumanApproval: true,
    llmDecisionEnabled: false,
    forbiddenActions: [
      "不得生成 compiledPack。",
      "不得生成正式 packPatch。",
      "不得修改任何正式 Pack 文件。",
      "不得让任何候选自动 approved。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      reviewVsCandidate: "BT-004 负责把 DPF patch candidate 变成可审查、可复核、可验证对象，不做正式编译。",
      publishBoundary: "本轮永远不能发布 Pack，也不能进入自动发布候选阶段。",
      llmBoundary: "本轮不接入 LLM 决策，只保留确定性审查框架。"
    }
  };
}

function buildDiagnostics(patchCandidate, buildStrategyDraft, sourceMode) {
  const blockedDecisions = collectBlockedDecisions(buildStrategyDraft);
  const deferredGroups = collectDeferredDecisionGroups(buildStrategyDraft);
  const semanticAdvisorySummary = buildSemanticAdvisorySummary(buildStrategyDraft);
  return {
    sourceMode,
    sourcePatchCandidateSchemaVersion: patchCandidate?.schemaVersion || null,
    sourceBuildStrategySchemaVersion: buildStrategyDraft?.schemaVersion || null,
    candidateChangeCount: (patchCandidate?.candidateChanges || []).length,
    blockedDecisionCount: blockedDecisions.length,
    deferredDecisionCount: deferredGroups.evidence.length + deferredGroups.boundary.length + deferredGroups.conflict.length,
    semanticAdvisoryCount: semanticAdvisorySummary.advisoryCount,
    usesLlmDecision: false,
    runtimeTouched: false
  };
}

function buildSourcePatchCandidateRef(patchCandidate) {
  return {
    schemaVersion: patchCandidate.schemaVersion || null,
    generatedBy: patchCandidate.generatedBy || null,
    generatedAt: patchCandidate.generatedAt || null,
    patchCandidateSummary: patchCandidate.patchCandidateSummary || null,
    trustLayerSummary: cloneJson(patchCandidate.trustLayerSummary || null),
    candidateChangeCount: (patchCandidate.candidateChanges || []).length
  };
}

function buildSourceBuildStrategyRef(buildStrategyDraft) {
  const semanticAdvisorySummary = buildSemanticAdvisorySummary(buildStrategyDraft);
  return {
    schemaVersion: buildStrategyDraft.schemaVersion || null,
    generatedBy: buildStrategyDraft.generatedBy || null,
    generatedAt: buildStrategyDraft.generatedAt || null,
    strategySummary: buildStrategyDraft.strategySummary || null,
    candidateDecisionCount: (buildStrategyDraft.candidateDecisions || []).length,
    sourceSemanticGradingRef: cloneJson(buildStrategyDraft.sourceSemanticGradingRef || null),
    semanticAdvisorySummary
  };
}

function buildPackReviewEvaluation({
  patchCandidate,
  buildStrategyDraft,
  generatedAt = new Date().toISOString(),
  outputDir = null,
  sourceMode = "patch_candidate"
}) {
  if (!patchCandidate || patchCandidate.schemaVersion !== "dpf_pack_patch_candidate_v1") {
    throw new Error("buildPackReviewEvaluation 需要有效的 dpf_pack_patch_candidate_v1 输入。");
  }
  if (!buildStrategyDraft || buildStrategyDraft.schemaVersion !== "pde_build_strategy_draft_v1") {
    throw new Error("buildPackReviewEvaluation 需要有效的 pde_build_strategy_draft_v1 输入。");
  }

  const decisionMaps = buildDecisionMaps(buildStrategyDraft);
  const blockedDecisions = collectBlockedDecisions(buildStrategyDraft);
  const deferredGroups = collectDeferredDecisionGroups(buildStrategyDraft);
  const approvalQueue = buildApprovalQueue(patchCandidate.candidateChanges || [], decisionMaps);
  const evidenceReviewItems = buildDeferredQueueItems(deferredGroups.evidence, "evidence");
  const boundaryReviewItems = buildDeferredQueueItems(deferredGroups.boundary, "boundary");
  const conflictReviewItems = buildDeferredQueueItems(deferredGroups.conflict, "conflict");
  const blockedReleaseItems = buildBlockedReleaseItems(blockedDecisions);
  const evaluationSamples = buildEvaluationSamples(patchCandidate.candidateChanges || []);
  const reviewDecision = buildReviewDecision(
    blockedDecisions,
    deferredGroups,
    patchCandidate.candidateChanges || []
  );
  const reviewSummary = buildReviewSummary({
    patchCandidate,
    blockedDecisions,
    deferredGroups,
    approvalQueue,
    evidenceReviewItems,
    boundaryReviewItems,
    conflictReviewItems,
    blockedReleaseItems,
    evaluationSamples
  });
  const publishReadiness = buildPublishReadiness(
    reviewDecision,
    approvalQueue,
    blockedReleaseItems,
    deferredGroups
  );
  const riskAssessment = buildRiskAssessment(
    buildStrategyDraft,
    patchCandidate.candidateChanges || [],
    blockedReleaseItems,
    deferredGroups
  );
  const diagnostics = buildDiagnostics(patchCandidate, buildStrategyDraft, sourceMode);

  const reviewEvaluation = {
    schemaVersion: "pack_review_evaluation_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourcePatchCandidateRef: buildSourcePatchCandidateRef(patchCandidate),
    sourceBuildStrategyRef: buildSourceBuildStrategyRef(buildStrategyDraft),
    semanticAdvisorySummary: buildSemanticAdvisorySummary(buildStrategyDraft),
    reviewSummary,
    reviewDecision,
    approvalQueue,
    evidenceReviewItems,
    boundaryReviewItems,
    conflictReviewItems,
    blockedReleaseItems,
    evaluationSamples,
    publishReadiness,
    riskAssessment,
    safetyBoundary: buildSafetyBoundary(),
    diagnostics
  };

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "pack-review-evaluation.json"), reviewEvaluation);
  }

  return {
    reviewEvaluation,
    reviewSummary,
    reviewDecision,
    approvalQueue,
    evidenceReviewItems,
    boundaryReviewItems,
    conflictReviewItems,
    blockedReleaseItems,
    evaluationSamples,
    publishReadiness,
    riskAssessment,
    diagnostics
  };
}

module.exports = {
  buildPackReviewEvaluation
};
