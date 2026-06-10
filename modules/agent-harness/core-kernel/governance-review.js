"use strict";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function compactList(items = []) {
  return Array.isArray(items) ? items.filter(Boolean) : [];
}

function toFiniteNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function maxCount(...values) {
  return values.reduce((selected, current) => Math.max(selected, toFiniteNumber(current)), 0);
}

function buildGovernanceReviewDigest(compiledContext = {}) {
  if (compiledContext.governanceReview && typeof compiledContext.governanceReview === "object") {
    return compiledContext.governanceReview;
  }

  const stageResults = compiledContext.stageResults || {};
  const knowledgeQueue = stageResults.knowledgeBase?.governanceQueue || {};
  const writebackQueue = stageResults.evidenceWriteback?.candidateTaskQueueSummary || {};
  const evidenceResolution = stageResults.evidenceResolution || {};
  const conflictReview = stageResults.conflictReview || {};
  const assetBundleSummary = stageResults.assetBundle?.bundleSummary || {};
  const finalSynthesisReadiness = assetBundleSummary.finalSynthesisReadiness || {};

  const evidenceGapCount = maxCount(
    knowledgeQueue.evidenceGapCount,
    writebackQueue.evidenceGapItemCount,
    evidenceResolution.unresolvedGapCount,
    finalSynthesisReadiness.unresolvedEvidenceCount
  );
  const unresolvedConflictCount = maxCount(
    knowledgeQueue.conflictCount,
    writebackQueue.conflictItemCount
  );
  const confirmedConflictCount = maxCount(
    conflictReview.confirmedConflictCount,
    finalSynthesisReadiness.confirmedConflictCount
  );
  const boundaryQuestionCount = maxCount(
    knowledgeQueue.boundaryQuestionCount,
    writebackQueue.boundaryItemCount
  );
  const boundaryConflictCount = maxCount(
    conflictReview.boundaryConflictCount,
    finalSynthesisReadiness.boundaryConflictCount
  );
  const humanDecisionCount = maxCount(
    conflictReview.humanDecisionCount,
    finalSynthesisReadiness.humanDecisionCount
  );
  const unboundBindingCount = maxCount(
    assetBundleSummary.unboundBindingCount,
    finalSynthesisReadiness.unboundBindingCount
  );

  const needsEvidenceReview = evidenceGapCount > 0;
  const needsBoundaryReview = boundaryQuestionCount > 0 || boundaryConflictCount > 0;
  const needsIntegrationBindingReview = unboundBindingCount > 0;
  const needsHumanFinalReview = (
    needsEvidenceReview
    || needsBoundaryReview
    || unresolvedConflictCount > 0
    || confirmedConflictCount > 0
    || humanDecisionCount > 0
    || needsIntegrationBindingReview
  );

  const approvalGates = [
    {
      gate_id: "gate_evidence_review",
      label: "证据复核",
      status: needsEvidenceReview ? "pending" : "satisfied",
      requirement: "所有候选至少关联1份B级及以上权威来源，证据溯源链路完整可查",
      reason: needsEvidenceReview ? `仍有 ${evidenceGapCount} 条候选存在证据缺口。` : "当前未检测到证据缺口阻断。"
    },
    {
      gate_id: "gate_boundary_review",
      label: "边界复核",
      status: needsBoundaryReview ? "pending" : "satisfied",
      requirement: "所有候选适用范围明确，符合当前通用业务包定位",
      reason: needsBoundaryReview
        ? `仍有 ${Math.max(boundaryQuestionCount, boundaryConflictCount)} 条候选存在边界未明或边界冲突。`
        : "当前未检测到边界阻断。"
    },
    {
      gate_id: "gate_integration_binding_review",
      label: "绑定位复核",
      status: needsIntegrationBindingReview ? "pending" : "satisfied",
      requirement: "所有工具绑定位符合业务需求、无安全风险",
      reason: needsIntegrationBindingReview
        ? `仍有 ${unboundBindingCount} 个绑定位待确认。`
        : "当前没有未绑定执行面的阻断项。"
    },
    {
      gate_id: "gate_human_final_review",
      label: "最终人工审批",
      status: needsHumanFinalReview ? "pending" : "satisfied",
      requirement: "人工确认所有冲突裁决、边界定义、证据补充结果，批准候选变更进入正式编译流程",
      reason: needsHumanFinalReview
        ? "前置补证、边界澄清或冲突裁决尚未全部完成，不能进入正式编译。"
        : "当前候选已满足进入最终人工审批的前置条件。"
    }
  ];

  const unresolvedItems = [];
  if (evidenceGapCount > 0) {
    unresolvedItems.push({
      type: "evidence_gap",
      count: evidenceGapCount,
      description: `仍有 ${evidenceGapCount} 条候选缺少充分权威证据，证据链尚未闭合。`
    });
  }
  if (Math.max(unresolvedConflictCount, confirmedConflictCount) > 0) {
    unresolvedItems.push({
      type: "conflict_unresolved",
      count: Math.max(unresolvedConflictCount, confirmedConflictCount),
      description: `仍有 ${Math.max(unresolvedConflictCount, confirmedConflictCount)} 条候选处于冲突待裁决或冲突待复核状态。`
    });
  }
  if (Math.max(boundaryQuestionCount, boundaryConflictCount) > 0) {
    unresolvedItems.push({
      type: "boundary_undefined",
      count: Math.max(boundaryQuestionCount, boundaryConflictCount),
      description: `仍有 ${Math.max(boundaryQuestionCount, boundaryConflictCount)} 条候选的适用范围未澄清或存在边界冲突。`
    });
  }
  const pendingGateCount = approvalGates.filter((item) => item.status !== "satisfied").length;
  if (pendingGateCount > 0) {
    unresolvedItems.push({
      type: "governance_gate_pending",
      count: pendingGateCount,
      description: `仍有 ${pendingGateCount} 个治理门未通过，候选包暂不具备正式编译准入条件。`
    });
  }

  const recommendedNextActions = [];
  if (needsBoundaryReview) {
    recommendedNextActions.push({
      priority: "P1",
      action_id: "boundary_verification",
      content: `优先完成 ${Math.max(boundaryQuestionCount, boundaryConflictCount)} 条边界未明候选的适用范围核查，并提交人工审批。`
    });
  }
  if (needsEvidenceReview) {
    recommendedNextActions.push({
      priority: "P1",
      action_id: "evidence_supplement",
      content: `继续为 ${evidenceGapCount} 条缺证据候选补充 B 级及以上权威来源，闭合证据链。`
    });
  }
  if (Math.max(unresolvedConflictCount, confirmedConflictCount) > 0) {
    recommendedNextActions.push({
      priority: "P1",
      action_id: "conflict_verification",
      content: `继续推进 ${Math.max(unresolvedConflictCount, confirmedConflictCount)} 条冲突候选的采信裁决，并提交人工审批。`
    });
  }
  if (needsHumanFinalReview) {
    recommendedNextActions.push({
      priority: "P2",
      action_id: "consistency_verification",
      content: "在补证、边界澄清和冲突裁决完成后，执行全量一致性核验，再提交最终人工审批。"
    });
  }

  const blockerParts = [];
  if (needsEvidenceReview) {
    blockerParts.push(`证据缺口 ${evidenceGapCount}`);
  }
  if (Math.max(unresolvedConflictCount, confirmedConflictCount) > 0) {
    blockerParts.push(`冲突待裁决 ${Math.max(unresolvedConflictCount, confirmedConflictCount)}`);
  }
  if (needsBoundaryReview) {
    blockerParts.push(`边界待澄清 ${Math.max(boundaryQuestionCount, boundaryConflictCount)}`);
  }
  if (needsIntegrationBindingReview) {
    blockerParts.push(`绑定位待确认 ${unboundBindingCount}`);
  }

  return compactObject({
    summary: blockerParts.length > 0
      ? `当前候选包仍受 ${blockerParts.join("、")} 阻断。`
      : "当前候选包未检测到治理阻断，可继续进入最终人工审批。",
    evidenceGapCount,
    unresolvedConflictCount,
    confirmedConflictCount,
    boundaryQuestionCount,
    boundaryConflictCount,
    humanDecisionCount,
    unboundBindingCount,
    pendingGateCount,
    approvalGates,
    unresolvedItems,
    recommendedNextActions,
    canEnterFinalSynthesisLoop: finalSynthesisReadiness.canEnterFinalSynthesisLoop === true
  });
}

function normalizePackSynthesisFinalResponseJson(finalResponseJson = null, governanceReview = null) {
  if (!finalResponseJson || typeof finalResponseJson !== "object" || Array.isArray(finalResponseJson)) {
    return finalResponseJson;
  }
  if (!governanceReview || typeof governanceReview !== "object") {
    return finalResponseJson;
  }

  return {
    ...finalResponseJson,
    approval_gates: compactList(governanceReview.approvalGates),
    unresolved_items: compactList(governanceReview.unresolvedItems),
    next_actions: Array.isArray(finalResponseJson.next_actions) && finalResponseJson.next_actions.length > 0
      ? finalResponseJson.next_actions
      : compactList(governanceReview.recommendedNextActions)
  };
}

function normalizeTaskFinalResponseJson(taskExecution = {}, finalResponseJson = null) {
  const taskType = normalizeText(taskExecution.taskType);
  if (taskType !== "pack_synthesize") {
    return finalResponseJson;
  }
  const governanceReview = buildGovernanceReviewDigest(taskExecution.compiledContext || {});
  return normalizePackSynthesisFinalResponseJson(finalResponseJson, governanceReview);
}

module.exports = {
  buildGovernanceReviewDigest,
  normalizePackSynthesisFinalResponseJson,
  normalizeTaskFinalResponseJson
};
