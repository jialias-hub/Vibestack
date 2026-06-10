"use strict";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactList(items = []) {
  return Array.isArray(items) ? items.filter(Boolean) : [];
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function shortenText(value, maxLength = 140) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}...`;
}

function normalizeListEntries(items = [], maxItems = 6) {
  return compactList(items)
    .slice(0, maxItems)
    .map((item) => {
      if (typeof item === "string") {
        return shortenText(item, 140);
      }
      if (item && typeof item === "object") {
        return shortenText(
          item.summary
          || item.reason
          || item.label
          || item.title
          || item.statement
          || item.claim
          || JSON.stringify(item),
          140
        );
      }
      return "";
    })
    .filter(Boolean);
}

function normalizeMixedList(items = [], maxItems = 8) {
  return compactList(items, maxItems).map((item) => {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      return item;
    }
    return null;
  }).filter(Boolean);
}

function collectUnresolvedSignals(finalResponseJson = {}) {
  if (!finalResponseJson || typeof finalResponseJson !== "object" || Array.isArray(finalResponseJson)) {
    return [];
  }
  return [
    ...normalizeListEntries(finalResponseJson.unresolved_items),
    ...normalizeListEntries(finalResponseJson.unresolved_gaps),
    ...normalizeListEntries(finalResponseJson.open_questions),
    ...normalizeListEntries(finalResponseJson.release_blockers),
    ...normalizeListEntries(finalResponseJson.human_decisions_required),
    ...normalizeListEntries(finalResponseJson.missing_evidence),
    ...normalizeListEntries(finalResponseJson.major_uncertainties)
  ].slice(0, 10);
}

function collectCarryForwardActions(finalResponseJson = {}) {
  if (!finalResponseJson || typeof finalResponseJson !== "object" || Array.isArray(finalResponseJson)) {
    return [];
  }
  return [
    ...normalizeListEntries(finalResponseJson.next_actions),
    ...normalizeListEntries(finalResponseJson.followup_actions),
    ...normalizeListEntries(finalResponseJson.verification_steps),
    ...normalizeListEntries(finalResponseJson.arbitration_plan)
  ].slice(0, 10);
}

function inferPriorityLevel(backlink = {}) {
  const state = normalizeText(backlink.resolutionState);
  if (state === "needs_conflict_review" || state === "needs_evidence") {
    return "P1";
  }
  if (state === "needs_boundary_clarification" || state === "candidate_source") {
    return "P2";
  }
  if (state === "grounding_context") {
    return "P3";
  }
  return "P2";
}

function inferPriorityAction(backlink = {}) {
  const state = normalizeText(backlink.resolutionState);
  if (state === "needs_conflict_review") {
    return "先完成冲突裁决";
  }
  if (state === "needs_evidence") {
    return "先补关键证据";
  }
  if (state === "needs_boundary_clarification") {
    return "先澄清范围边界";
  }
  if (state === "candidate_source") {
    return "作为下一轮候选来源核查";
  }
  if (state === "verified") {
    return "作为已验证依据继续引用";
  }
  return "作为上下文依据继续判断";
}

function buildPriorityLabel(backlink = {}) {
  return shortenText(
    backlink.summary
    || backlink.label
    || backlink.nextAction
    || backlink.usageDirective
    || backlink.candidateId
    || backlink.conflictId
    || backlink.contextId
    || backlink.sourceId,
    120
  );
}

function buildPriorityQueue(evidenceBacklinks = []) {
  const priorityOrder = { P1: 0, P2: 1, P3: 2 };
  const items = compactList(evidenceBacklinks)
    .map((item) => compactObject({
      priority: inferPriorityLevel(item),
      evidenceKind: normalizeText(item.evidenceKind) || null,
      resolutionState: normalizeText(item.resolutionState) || null,
      candidateId: normalizeText(item.candidateId) || null,
      conflictId: normalizeText(item.conflictId) || null,
      gapId: normalizeText(item.gapId) || null,
      sourceId: normalizeText(item.sourceId) || null,
      chunkId: normalizeText(item.chunkId) || null,
      action: inferPriorityAction(item),
      label: buildPriorityLabel(item) || null
    }))
    .filter((item) => item.priority && (item.label || item.candidateId || item.conflictId || item.sourceId));

  const uniqueItems = [];
  const seen = new Set();
  for (const item of items) {
    const key = [
      item.evidenceKind,
      item.resolutionState,
      item.candidateId,
      item.conflictId,
      item.gapId,
      item.sourceId,
      item.chunkId,
      item.label
    ].join("|");
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    uniqueItems.push(item);
  }

  return uniqueItems
    .sort((left, right) => {
      const priorityDelta = (priorityOrder[left.priority] ?? 9) - (priorityOrder[right.priority] ?? 9);
      if (priorityDelta !== 0) {
        return priorityDelta;
      }
      return normalizeText(left.label).localeCompare(normalizeText(right.label), "zh-Hans-CN");
    })
    .slice(0, 8);
}

function collectEvidenceBacklinksFromPolicyContext(compiledContext = {}) {
  const sampleContexts = compiledContext.policyContext?.pdeInputSummary?.sampleContexts || [];
  return compactList(sampleContexts)
    .flatMap((item) => compactList(item.evidenceRefs).map((ref) => compactObject({
      evidenceKind: "policy_context",
      resolutionState: "grounding_context",
      contextId: normalizeText(item.contextId) || null,
      categoryId: normalizeText(item.categoryId) || null,
      chunkId: normalizeText(ref.chunkId) || null,
      sourceId: normalizeText(ref.sourceId) || null,
      usageDirective: shortenText(item.usageDirective, 120) || null
    })))
    .filter((item) => item.sourceId || item.chunkId)
    .slice(0, 8);
}

function collectEvidenceBacklinksFromFinalResponse(finalResponseJson = {}) {
  if (!finalResponseJson || typeof finalResponseJson !== "object" || Array.isArray(finalResponseJson)) {
    return [];
  }
  const verifiedBacklinks = normalizeMixedList(
    finalResponseJson.verified_findings || finalResponseJson.verifiedFindings
  ).map((item) => compactObject({
    evidenceKind: "verified_finding",
    resolutionState: "verified",
    findingId: normalizeText(item.finding_id || item.findingId) || null,
    candidateId: normalizeText(item.candidate_id || item.candidateId) || null,
    sourceId: normalizeText(item.source_id || item.sourceId) || null,
    chunkId: normalizeText(item.chunk_id || item.chunkId) || null,
    summary: shortenText(item.summary || item.statement || item.claim, 120) || null
  }));
  const unresolvedGapBacklinks = normalizeMixedList(
    finalResponseJson.unresolved_gaps || finalResponseJson.unresolvedGaps
  ).map((item) => compactObject({
    evidenceKind: "unresolved_gap",
    resolutionState: "needs_evidence",
    gapId: normalizeText(item.gap_id || item.gapId) || null,
    candidateId: normalizeText(item.candidate_id || item.candidateId) || null,
    sourceId: normalizeText(item.source_id || item.sourceId) || null,
    chunkId: normalizeText(item.chunk_id || item.chunkId) || null,
    summary: shortenText(item.reason || item.summary || item.label, 120) || null,
    nextAction: "先补证据，再决定是否进入正式规则。"
  }));
  const conflictInputBacklinks = normalizeMixedList(
    finalResponseJson.conflict_inputs || finalResponseJson.conflictInputs
  ).map((item) => compactObject({
    evidenceKind: "conflict_input",
    resolutionState: "needs_conflict_review",
    conflictId: normalizeText(item.conflict_id || item.conflictId) || null,
    candidateIds: compactList(item.candidate_ids || item.candidateIds).slice(0, 4),
    summary: shortenText(item.summary || item.reason || item.statement, 120) || null,
    nextAction: "优先做冲突裁决，不要把冲突项直接并入结论。"
  }));
  const sourceCandidates = normalizeMixedList(
    finalResponseJson.source_candidates || finalResponseJson.sourceCandidates
  ).map((item) => compactObject({
    evidenceKind: "source_candidate",
    resolutionState: "candidate_source",
    sourceId: normalizeText(item.source_id || item.sourceId) || null,
    chunkId: normalizeText(item.chunk_id || item.chunkId) || null,
    sourceType: normalizeText(item.source_type || item.sourceType) || null,
    url: shortenText(item.url, 140) || null,
    label: shortenText(item.label || item.title || item.summary, 120) || null
  }));

  return [
    ...unresolvedGapBacklinks,
    ...conflictInputBacklinks,
    ...verifiedBacklinks,
    ...sourceCandidates
  ].filter((item) => Object.keys(item).length > 2).slice(0, 8);
}

function collectEvidenceBacklinksFromStageResults(compiledContext = {}) {
  const stageResults = compiledContext.stageResults || {};
  const unresolvedGapBacklinks = compactList(stageResults.evidenceResolution?.sampleUnresolvedGaps)
    .map((item) => compactObject({
      evidenceKind: "unresolved_gap",
      resolutionState: "needs_evidence",
      gapId: normalizeText(item.gapId) || null,
      candidateId: normalizeText(item.candidateId) || null,
      sourceId: normalizeText(item.sourceId) || null,
      chunkId: normalizeText(item.chunkId) || null,
      summary: shortenText(item.reason, 120) || null,
      nextAction: "先补证据，再决定是否进入正式规则。"
    }))
    .filter((item) => item.sourceId || item.chunkId || item.candidateId);
  const conflictInputBacklinks = compactList(stageResults.evidenceResolution?.sampleConflictInputs)
    .map((item) => compactObject({
      evidenceKind: "conflict_input",
      resolutionState: "needs_conflict_review",
      conflictId: normalizeText(item.conflictId) || null,
      candidateIds: compactList(item.candidateIds).slice(0, 4),
      summary: shortenText(item.summary, 120) || null,
      nextAction: "优先做冲突裁决，不要把冲突项直接并入结论。"
    }))
    .filter((item) => item.conflictId || compactList(item.candidateIds).length > 0);
  const candidateBacklinks = compactList(stageResults.candidate?.sampleCandidates)
    .map((item) => compactObject({
      evidenceKind: "candidate",
      resolutionState: "candidate_only",
      candidateId: normalizeText(item.candidateId) || null,
      candidateType: normalizeText(item.candidateType) || null,
      sourceId: normalizeText(item.sourceId) || null,
      chunkId: normalizeText(item.chunkId) || null,
      label: shortenText(item.label, 120) || null
    }))
    .filter((item) => item.sourceId || item.chunkId);
  const queueBacklinks = compactList(stageResults.evidenceWriteback?.sampleCandidateTaskQueue)
    .map((item) => compactObject({
      evidenceKind: "candidate_task_queue",
      resolutionState: item.queueKind === "conflict_review"
        ? "needs_conflict_review"
        : item.queueKind === "boundary_clarification"
          ? "needs_boundary_clarification"
          : "needs_evidence",
      queueItemId: normalizeText(item.queueItemId) || null,
      candidateId: normalizeText(item.candidateId) || null,
      sourceId: normalizeText(item.sourceId) || null,
      chunkId: normalizeText(item.chunkId) || null,
      queryHints: compactList(item.queryHints).slice(0, 3),
      nextAction: item.queueKind === "conflict_review"
        ? "先做冲突对照，再给最终判断。"
        : "沿着 queryHints 继续补证据。"
    }))
    .filter((item) => item.sourceId || item.chunkId);
  const verifiedBacklinks = compactList(stageResults.evidenceResolution?.sampleVerifiedFindings)
    .map((item) => compactObject({
      evidenceKind: "verified_finding",
      resolutionState: "verified",
      candidateId: normalizeText(item.candidateId) || null,
      sourceId: normalizeText(item.sourceId) || null,
      chunkId: normalizeText(item.chunkId) || null,
      summary: shortenText(item.summary, 120) || null
    }))
    .filter((item) => item.sourceId || item.chunkId);
  const sourceCandidates = compactList(stageResults.evidenceResolution?.sampleSourceCandidates)
    .map((item) => compactObject({
      evidenceKind: "source_candidate",
      resolutionState: "candidate_source",
      sourceId: normalizeText(item.sourceId) || null,
      chunkId: normalizeText(item.chunkId) || null,
      sourceType: normalizeText(item.sourceType) || null,
      url: shortenText(item.url, 140) || null,
      label: shortenText(item.label, 120) || null
    }))
    .filter((item) => item.url || item.sourceId || item.chunkId);

  return [
    ...unresolvedGapBacklinks,
    ...conflictInputBacklinks,
    ...verifiedBacklinks,
    ...sourceCandidates,
    ...queueBacklinks,
    ...candidateBacklinks
  ].slice(0, 12);
}

function collectEvidenceBacklinks(executionResult = null, taskExecution = {}) {
  const compiledContext = taskExecution.compiledContext || {};
  return [
    ...collectEvidenceBacklinksFromFinalResponse(executionResult?.finalResponseJson || null),
    ...collectEvidenceBacklinksFromStageResults(compiledContext),
    ...collectEvidenceBacklinksFromPolicyContext(compiledContext)
  ].slice(0, 12);
}

function buildExecutionGovernanceFeedback(executionResult = null, taskExecution = {}) {
  const governance = executionResult?.governance || {};
  const validation = governance.outputValidation || {};
  const finalResponseJson = executionResult?.finalResponseJson || null;
  const accepted = validation.accepted === true;
  const missingFields = compactList(validation.missingTopLevelFields);
  const emptyFields = compactList(validation.emptyRequiredFields);
  const extraFields = compactList(validation.extraTopLevelFields);
  const unresolvedSignals = collectUnresolvedSignals(finalResponseJson);
  const carryForwardActions = collectCarryForwardActions(finalResponseJson);
  const evidenceBacklinks = collectEvidenceBacklinks(executionResult, taskExecution);
  const priorityQueue = buildPriorityQueue(evidenceBacklinks);

  return {
    schemaVersion: "tad_os_agent_governance_feedback_v1",
    taskType: normalizeText(executionResult?.taskType) || null,
    roleProfile: normalizeText(executionResult?.roleProfile) || null,
    trustDecision: accepted ? "accepted" : "rejected",
    feedbackSummary: accepted
      ? "当前输出通过合同校验，可继续进入下一轮判断，但仍需严格沿用现有上下文与未解决项。"
      : "当前输出未通过合同校验，下一轮必须先修正合同违例，再继续判断。",
    blockingIssues: [
      ...missingFields.map((field) => `缺少字段：${field}`),
      ...emptyFields.map((field) => `空字段：${field}`),
      ...extraFields.map((field) => `越界字段：${field}`)
    ],
    unresolvedSignals,
    carryForwardActions,
    evidenceBacklinks,
    priorityQueue,
    machineDirectives: compactObject({
      requiredTopLevelFields: governance.policy?.outputContract?.requiredTopLevelFields || [],
      forbidExtraTopLevelFields: governance.policy?.outputContract?.forbidExtraTopLevelFields === true,
      groundingMode: normalizeText(governance.policy?.groundingMode) || null,
      insufficientContextBehavior: normalizeText(governance.policy?.insufficientContextBehavior) || null
    }),
    nextAgentDirective: accepted
      ? "吸收未解决项与后续动作，继续在当前上下文内推进，不要新增事实来源假设。"
      : "严格修正字段合同问题，删除越界字段，补齐必填字段，不足信息必须保留未解决。"
  };
}

function buildGovernanceFeedbackChain(items = [], maxItems = 6) {
  return compactList(items)
    .map((item) => item?.governanceFeedback || item?.executionResult?.governanceFeedback || null)
    .filter(Boolean)
    .slice(-maxItems)
    .map((item) => compactObject({
      taskType: normalizeText(item.taskType) || null,
      roleProfile: normalizeText(item.roleProfile) || null,
      trustDecision: normalizeText(item.trustDecision) || null,
      feedbackSummary: shortenText(item.feedbackSummary, 180) || null,
      blockingIssues: compactList(item.blockingIssues).slice(0, 6),
      unresolvedSignals: compactList(item.unresolvedSignals).slice(0, 6),
      carryForwardActions: compactList(item.carryForwardActions).slice(0, 6),
      evidenceBacklinks: compactList(item.evidenceBacklinks).slice(0, 6),
      priorityQueue: compactList(item.priorityQueue).slice(0, 6),
      nextAgentDirective: shortenText(item.nextAgentDirective, 180) || null
    }));
}

module.exports = {
  buildExecutionGovernanceFeedback,
  buildGovernanceFeedbackChain
};
