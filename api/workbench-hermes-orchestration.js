"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");

const {
  buildPipelineSummary,
  runWorkbenchPackBootstrapPipeline
} = require("./workbench-pack-bootstrap-pipeline");
const {
  assertTrustedModelOutput,
  buildAgentTaskExecutionResult,
  buildDynamicAgentTaskWindow,
  buildAutonomousStageTaskQueue,
  buildGovernanceFeedbackChain,
  buildOrchestrationStageExecutionRecord,
  buildStageTaskPayload,
  buildWorkbenchTaskExecution,
  resolveWorkbenchIntent,
  getAutonomousStageBatchConfig,
  getOrchestrationStages,
  resolveStageRoleExecutionPlan,
  resolveAutonomousStageBatchBudget
} = require("../modules/agent-harness/core-kernel");
const {
  createAgentHarnessAdapter,
  resolveAgentHarnessKind
} = require("../modules/agent-harness/adapter-registry");
const {
  buildSafeWebSearchBindingSummary,
  createWebSearchClient,
  normalizeWebSearchPolicy,
  resolveWebSearchBinding
} = require("../modules/agent-harness/web-search-client");

const ORCHESTRATION_PROGRESS_FILE_NAME = "hermes-orchestration-progress.json";
const ORCHESTRATION_REQUEST_FILE_NAME = "hermes-orchestration-request.json";
const ORCHESTRATION_EVENT_LOG_FILE_NAME = "hermes-orchestration-events.jsonl";
const STAGE_RESULT_FILE_PREFIX = "hermes-orchestration-stage-";
const ORCHESTRATION_ARTIFACT_FILE_NAMES = {
  knowledgeBase: "dkb-business-knowledge-base.json",
  governanceResolutionZone: "dkb-governance-resolution-zone.json",
  pdeInputContract: "pde-input-contract.json",
  candidate: "dkb-source-candidate-pool.json",
  semantic: "pde-semantic-grading.json",
  semanticAdvisories: "pde-semantic-advisories.json",
  postReviewSemantic: "pde-semantic-grading-post-review.json",
  strategy: "pde-build-strategy-draft.json",
  postReviewStrategy: "pde-build-strategy-draft-post-review.json",
  patch: "dpf-pack-patch-candidate.json",
  review: "pack-review-workbench-view-model.json",
  blueprint: "dpa-pack-blueprint-candidate.json",
  assetGraph: "dpa-pack-asset-graph-candidate.json",
  assetBundle: "dpa-pack-asset-bundle-candidate.json",
  evidenceWriteback: "dkb-evidence-writeback.json",
  frontchainTaskBus: "frontchain-agent-task-bus.json"
};

const AUTONOMOUS_PARALLEL_STAGE_POLICY = Object.freeze({
  evidence_resolve: {
    maxParallelLanes: 2,
    minBatchSize: 4,
    minQueueSize: 4,
    minSecondaryLaneItems: 2,
    maxDominantRoleShare: 0.78
  },
  conflict_review: {
    maxParallelLanes: 2,
    minBatchSize: 3,
    minQueueSize: 3,
    minSecondaryLaneItems: 1,
    maxDominantRoleShare: 0.84
  }
});

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function compactList(items = [], maxItems = Number.MAX_SAFE_INTEGER) {
  return (Array.isArray(items) ? items : []).filter(Boolean).slice(0, maxItems);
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

function clampUnitScore(value) {
  const score = Number(value);
  if (!Number.isFinite(score)) {
    return null;
  }
  if (score < 0) {
    return 0;
  }
  if (score > 1) {
    return 1;
  }
  return score;
}

function normalizeSemanticAdvisoryItem(item = {}) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return null;
  }
  const candidateId = normalizeText(item.candidateId || item.candidate_id);
  if (!candidateId) {
    return null;
  }
  const normalized = compactObject({
    candidateId,
    suggestedPdeClass: normalizeText(item.suggestedPdeClass || item.suggested_pde_class) || null,
    suggestedScopeStatus: normalizeText(item.suggestedScopeStatus || item.suggested_scope_status) || null,
    suggestedConflictStatus: normalizeText(item.suggestedConflictStatus || item.suggested_conflict_status) || null,
    suggestedEvidenceStatus: normalizeText(item.suggestedEvidenceStatus || item.suggested_evidence_status) || null,
    reason: normalizeText(item.reason || item.summary || item.note) || null,
    confidence: clampUnitScore(item.confidence ?? item.confidenceScore ?? item.confidence_score),
    reviewHints: compactList(item.reviewHints || item.review_hints, 8)
      .map((entry) => normalizeText(entry))
      .filter(Boolean)
  });
  if (
    !normalized.suggestedPdeClass
    && !normalized.suggestedScopeStatus
    && !normalized.suggestedConflictStatus
    && !normalized.suggestedEvidenceStatus
  ) {
    return null;
  }
  if (!normalized.reason) {
    return null;
  }
  return normalized;
}

function getSemanticAdvisoryCandidates(finalResponseJson = null) {
  if (!finalResponseJson || typeof finalResponseJson !== "object" || Array.isArray(finalResponseJson)) {
    return [];
  }
  return [
    finalResponseJson.semantic_advisories,
    finalResponseJson.semanticAdvisories,
    finalResponseJson.candidate_semantic_advisories,
    finalResponseJson.candidateSemanticAdvisories
  ].find(Array.isArray) || [];
}

function mergeSemanticAdvisoryRecords(records = []) {
  const byCandidateId = new Map();
  for (const record of compactList(records)) {
    const current = byCandidateId.get(record.candidateId);
    if (!current) {
      byCandidateId.set(record.candidateId, {
        ...record,
        reviewHints: compactList(record.reviewHints, 8)
      });
      continue;
    }
    for (const [fieldName, value] of Object.entries({
      suggestedPdeClass: record.suggestedPdeClass || null,
      suggestedScopeStatus: record.suggestedScopeStatus || null,
      suggestedConflictStatus: record.suggestedConflictStatus || null,
      suggestedEvidenceStatus: record.suggestedEvidenceStatus || null
    })) {
      if (!value) {
        continue;
      }
      if (current[fieldName] && current[fieldName] !== value) {
        throw new Error(`semantic_advisory_conflict:${record.candidateId}:${fieldName}`);
      }
      current[fieldName] = value;
    }
    current.reason = [current.reason, record.reason].filter(Boolean).join("；");
    current.confidence = Math.max(
      Number.isFinite(current.confidence) ? current.confidence : 0,
      Number.isFinite(record.confidence) ? record.confidence : 0
    ) || null;
    current.reviewHints = Array.from(new Set([
      ...compactList(current.reviewHints, 8),
      ...compactList(record.reviewHints, 8)
    ])).slice(0, 8);
  }
  return Array.from(byCandidateId.values());
}

function buildSemanticAdvisoriesFromStageResults(stageResults = []) {
  const collected = [];
  for (const stageResult of compactList(stageResults)) {
    const stageId = normalizeText(stageResult.stageId);
    const roleProfile = normalizeText(stageResult.agentResponse?.profile || stageResult.taskType);
    for (const item of getSemanticAdvisoryCandidates(stageResult.finalResponseJson || null)) {
      const normalized = normalizeSemanticAdvisoryItem(item);
      if (!normalized) {
        continue;
      }
      collected.push({
        ...normalized,
        reason: [normalized.reason, stageId ? `来源阶段:${stageId}` : "", roleProfile ? `角色:${roleProfile}` : ""]
          .filter(Boolean)
          .join(" | ")
      });
    }
  }
  return mergeSemanticAdvisoryRecords(collected);
}

function summarizeWorkbenchIntent(workbenchIntent = null) {
  if (!workbenchIntent || typeof workbenchIntent !== "object") {
    return null;
  }
  return compactObject({
    schemaVersion: normalizeText(workbenchIntent.schemaVersion) || null,
    businessGoal: normalizeText(workbenchIntent.businessGoal) || null,
    businessGoalSource: normalizeText(workbenchIntent.businessGoalResolution?.source) || null,
    businessConstraints: normalizeText(workbenchIntent.businessConstraints) || null,
    businessConstraintsSource: normalizeText(workbenchIntent.businessConstraintsResolution?.source) || null,
    reviewFocus: Array.isArray(workbenchIntent.reviewFocus) ? workbenchIntent.reviewFocus.slice(0, 5) : null,
    reviewFocusSource: normalizeText(workbenchIntent.reviewFocusResolution?.source) || null,
    nextActionBias: normalizeText(workbenchIntent.nextActionBias) || null,
    nextActionBiasSource: normalizeText(workbenchIntent.nextActionBiasResolution?.source) || null
  });
}

function normalizeLlmBinding(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return compactObject({
    providerKind: normalizeText(value.providerKind || value.provider_kind) || null,
    providerBaseUrl: normalizeText(value.providerBaseUrl || value.provider_base_url) || null,
    providerApiKeyEnvName: normalizeText(
      value.providerApiKeyEnvName
      || value.provider_api_key_env_name
      || value.providerApiKeyEnv
      || value.provider_api_key_env
    ) || null,
    model: normalizeText(value.model) || null,
    thinkingType: normalizeText(value.thinkingType || value.thinking_type) || null
  });
}

function normalizeLlmTaskBindings(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const entries = Object.entries(value)
    .map(([key, item]) => [normalizeText(key), normalizeLlmBinding(item)])
    .filter(([key, item]) => key && item && Object.keys(item).length > 0);
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

function normalizeLlmScopedBindings(value = null) {
  return normalizeLlmTaskBindings(value);
}

function normalizeLlmStrategy(value = null, fallbackBinding = null) {
  const baseBinding = normalizeLlmBinding(fallbackBinding);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return baseBinding ? { defaultBinding: baseBinding } : null;
  }
  const taskBindings = normalizeLlmTaskBindings(
    value.taskBindings
    || value.task_bindings
    || value.tasks
    || value.bindings
  );
  const stageBindings = normalizeLlmScopedBindings(
    value.stageBindings
    || value.stage_bindings
    || value.stages
  );
  const focusBindings = normalizeLlmScopedBindings(
    value.focusBindings
    || value.focus_bindings
    || value.focuses
  );
  const roleBindings = normalizeLlmScopedBindings(
    value.roleBindings
    || value.role_bindings
    || value.roles
  );
  const defaultBinding = normalizeLlmBinding(
    value.defaultBinding
    || value.default_binding
    || value.default
    || value.globalBinding
    || value.global_binding
    || value.global
    || value.llmBinding
    || value.modelConfig
    || value.model_config
  ) || baseBinding;
  const directBinding = normalizeLlmBinding(value);
  if (taskBindings || defaultBinding) {
    return compactObject({
      defaultBinding: defaultBinding || directBinding || null,
      taskBindings,
      stageBindings,
      focusBindings,
      roleBindings
    });
  }
  return directBinding
    ? { defaultBinding: directBinding }
    : null;
}

function summarizeEmbeddingOptions(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const config = value.config && typeof value.config === "object" && !Array.isArray(value.config)
    ? value.config
    : {};
  const batchSize = Number(value.batchSize);
  return compactObject({
    enabled: value.enabled ?? null,
    batchSize: Number.isFinite(batchSize) && batchSize > 0 ? batchSize : null,
    provider: normalizeText(value.provider || config.provider || config.providerKind || config.provider_kind) || null,
    model: normalizeText(value.model || config.model || config.modelName || config.model_name) || null
  });
}

function normalizeOutputDir(outputDir) {
  return normalizeText(outputDir);
}

function toPositiveInteger(value, fallback = null) {
  const parsed = Number.parseInt(String(value || ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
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

function normalizeOptionalScore(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Number(clampUnit(numeric).toFixed(4)) : null;
}

function shortenText(value, maxLength = 120) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  if (!Number.isFinite(Number(maxLength)) || Number(maxLength) <= 0 || text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, Number(maxLength) - 1)).trim()}…`;
}

function mapReviewPriorityBand(score) {
  if (!Number.isFinite(score)) {
    return null;
  }
  if (score >= 0.82) {
    return "critical";
  }
  if (score >= 0.66) {
    return "high";
  }
  if (score >= 0.5) {
    return "medium";
  }
  return "low";
}

function mapPriorityFromScore(score, fallbackPriority = null) {
  if (!Number.isFinite(score)) {
    return normalizeText(fallbackPriority) || null;
  }
  if (score >= 0.76) {
    return "P1";
  }
  if (score >= 0.54) {
    return "P2";
  }
  return normalizeText(fallbackPriority) || "P3";
}

function resolveMaxCycleCount(payload = {}) {
  return toPositiveInteger(
    payload.maxCycleCount || payload.max_cycle_count || process.env.TAD_OS_HERMES_MAX_CYCLE_COUNT,
    3
  );
}

function isFinalOnlyStageOrder(stageOrder = []) {
  return Array.isArray(stageOrder)
    && stageOrder.length > 0
    && stageOrder.every((stageId) => stageId === "pack_synthesize" || stageId === "cross_review");
}

function shouldUseWebResearch(stageId, item = {}) {
  if (!["evidence_resolve", "conflict_review"].includes(normalizeText(stageId))) {
    return false;
  }
  if (normalizeText(item.acquisitionMode) === "local_compare_first") {
    return false;
  }
  if (item.publicWebResearchAllowed !== true) {
    return false;
  }
  const researchAttemptCount = Number(item.externalResearchAttemptCount || 0);
  const highAuthorityFindingCount = Number(item.externalResearchHighAuthorityFindingCount || 0);
  if (highAuthorityFindingCount > 0) {
    return false;
  }
  if (researchAttemptCount >= 2) {
    return false;
  }
  const queryHints = Array.isArray(item.queryHints)
    ? item.queryHints.map((entry) => normalizeText(entry)).filter(Boolean)
    : [];
  return queryHints.length > 0;
}

function summarizeExternalResearch(externalResearch = null) {
  if (!externalResearch || typeof externalResearch !== "object") {
    return null;
  }
  return compactObject({
    schemaVersion: externalResearch.schemaVersion || null,
    provider: externalResearch.provider || null,
    stageId: externalResearch.stageId || null,
    cycleIndex: externalResearch.cycleIndex ?? null,
    roundIndex: externalResearch.roundIndex ?? null,
    itemCount: externalResearch.itemCount ?? null,
    queryCount: externalResearch.queryCount ?? null
  });
}

function createConfiguredWebSearchClient(payload = {}) {
  const binding = resolveWebSearchBinding(compactObject({
    ...(payload.webSearchBinding || {}),
    searchPolicy: payload.webSearchPolicy || payload.web_search_policy || payload.webSearchBinding?.searchPolicy || null
  }), process.env);
  if (!binding) {
    return null;
  }
  return {
    client: createWebSearchClient(binding),
    binding,
    summary: buildSafeWebSearchBindingSummary(binding)
  };
}

function collectCandidateIdsFromValue(value, output = new Set()) {
  if (!value) {
    return output;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectCandidateIdsFromValue(item, output));
    return output;
  }
  if (typeof value === "object") {
    [
      value.candidateId,
      value.candidate_id,
      value.relatedCandidateId,
      value.related_candidate_id
    ].forEach((item) => {
      const normalized = normalizeText(item);
      if (normalized) {
        output.add(normalized);
      }
    });
    collectCandidateIdsFromValue(value.candidateIds, output);
    collectCandidateIdsFromValue(value.candidate_ids, output);
    return output;
  }
  return output;
}

function collectReferenceKeysFromValue(value, output = new Set()) {
  if (!value) {
    return output;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectReferenceKeysFromValue(item, output));
    return output;
  }
  if (typeof value === "object") {
    [
      value.queueItemId,
      value.queue_item_id,
      value.candidateId,
      value.candidate_id,
      value.candidateRef,
      value.candidate_ref,
      value.conflictId,
      value.conflict_id,
      value.conflictRef,
      value.conflict_ref,
      value.decisionId,
      value.decision_id,
      value.relatedCandidateId,
      value.related_candidate_id,
      value.relatedConflictId,
      value.related_conflict_id
    ].forEach((item) => {
      const normalized = normalizeText(item);
      if (normalized) {
        output.add(normalized);
      }
    });
    [
      value.queueItemIds,
      value.queue_item_ids,
      value.candidateIds,
      value.candidate_ids,
      value.conflictIds,
      value.conflict_ids,
      value.decisionIds,
      value.decision_ids,
      value.relatedCandidateIds,
      value.related_candidate_ids,
      value.relatedConflictIds,
      value.related_conflict_ids
    ].forEach((item) => collectReferenceKeysFromValue(item, output));
    return output;
  }
  const normalized = normalizeText(value);
  if (normalized) {
    output.add(normalized);
  }
  return output;
}

function buildQueueItemReferenceKeys(item = {}) {
  const output = new Set();
  collectReferenceKeysFromValue({
    queueItemId: item.queueItemId,
    queueItemIds: item.queueItemIds,
    candidateId: item.candidateId,
    candidateIds: item.candidateIds,
    conflictId: item.conflictId,
    decisionId: item.decisionId,
    relatedCandidateId: item.relatedCandidateId,
    relatedConflictId: item.relatedConflictId
  }, output);
  return output;
}

function buildProgressSignalScore(signals = []) {
  const normalizedSignals = uniqueNormalizedList(signals, 8);
  if (normalizedSignals.includes("high_authority_evidence_increased")) {
    return 0.88;
  }
  if (normalizedSignals.includes("conflict_scope_confirmed")) {
    return 0.82;
  }
  if (normalizedSignals.includes("boundary_scope_isolated")) {
    return 0.78;
  }
  if (normalizedSignals.includes("arbitration_path_defined")) {
    return 0.76;
  }
  if (normalizedSignals.includes("evidence_partially_verified")) {
    return 0.72;
  }
  if (normalizedSignals.includes("research_findings_collected")) {
    return 0.72;
  }
  if (normalizedSignals.includes("conflict_scope_prepared")) {
    return 0.68;
  }
  if (normalizedSignals.includes("human_gate_narrowed")) {
    return 0.64;
  }
  if (normalizedSignals.includes("research_coverage_expanded")) {
    return 0.58;
  }
  return null;
}

function appendProgressSignals(progressMap, referenceKeys = new Set(), signalNames = []) {
  if (!(progressMap instanceof Map) || !(referenceKeys instanceof Set) || referenceKeys.size === 0) {
    return;
  }
  const normalizedSignals = uniqueNormalizedList(signalNames, 6);
  if (normalizedSignals.length === 0) {
    return;
  }
  for (const referenceKey of referenceKeys) {
    const normalizedKey = normalizeText(referenceKey);
    if (!normalizedKey) {
      continue;
    }
    const existingSignals = progressMap.get(normalizedKey) || [];
    progressMap.set(
      normalizedKey,
      uniqueNormalizedList([...existingSignals, ...normalizedSignals], 8)
    );
  }
}

function appendProgressSignalsForItems(progressMap, items = [], signalNames = []) {
  for (const item of compactList(items, 48)) {
    appendProgressSignals(
      progressMap,
      collectReferenceKeysFromValue(item, new Set()),
      signalNames
    );
  }
}

function buildParallelDispatchReferenceKeys(item = {}) {
  const output = buildQueueItemReferenceKeys(item);
  collectReferenceKeysFromValue({
    sourceId: item.sourceId,
    sourceIds: item.sourceIds,
    chunkId: item.chunkId,
    chunkIds: item.chunkIds
  }, output);
  return output;
}

function queueItemMatchesReferenceKeys(item = {}, referenceKeys = new Set()) {
  if (!(referenceKeys instanceof Set) || referenceKeys.size === 0) {
    return false;
  }
  for (const key of buildQueueItemReferenceKeys(item)) {
    if (referenceKeys.has(key)) {
      return true;
    }
  }
  return false;
}

function queueItemMatchesDispatchReferenceKeys(item = {}, referenceKeys = new Set()) {
  if (!(referenceKeys instanceof Set) || referenceKeys.size === 0) {
    return false;
  }
  for (const key of buildParallelDispatchReferenceKeys(item)) {
    if (referenceKeys.has(key)) {
      return true;
    }
  }
  return false;
}

function isHumanOnlyAutonomousItem(item = {}) {
  return normalizeText(item.automationDisposition) === "human_only"
    && item.eligibleForAutonomousLoop !== true;
}

function isFullyResolvedFindingStatus(status) {
  return [
    "verified",
    "fully_verified",
    "sufficient_for_review",
    "resolved",
    "complete"
  ].includes(normalizeText(status));
}

function readOutputArray(finalResponseJson = {}, snakeCaseKey, camelCaseKey = null) {
  if (Array.isArray(finalResponseJson?.[snakeCaseKey])) {
    return finalResponseJson[snakeCaseKey];
  }
  if (camelCaseKey && Array.isArray(finalResponseJson?.[camelCaseKey])) {
    return finalResponseJson[camelCaseKey];
  }
  return [];
}

function collectEvidenceCarryForwardReferenceKeys(finalResponseJson = {}) {
  const carryForwardKeys = new Set();
  const resolvedKeys = new Set();

  const unresolvedGaps = readOutputArray(finalResponseJson, "unresolved_gaps", "unresolvedGaps");
  unresolvedGaps.forEach((item) => {
    collectReferenceKeysFromValue(item, carryForwardKeys);
  });

  const verifiedFindings = readOutputArray(finalResponseJson, "verified_findings", "verifiedFindings");
  verifiedFindings.forEach((item) => {
    const status = normalizeText(item?.status);
    const targetSet = isFullyResolvedFindingStatus(status) ? resolvedKeys : carryForwardKeys;
    collectReferenceKeysFromValue(item, targetSet);
  });

  const conflictInputs = finalResponseJson.conflict_inputs || finalResponseJson.conflictInputs || {};
  [
    conflictInputs.directly_processable_conflicts,
    conflictInputs.directlyProcessableConflicts,
    conflictInputs.pending_human_review_conflicts,
    conflictInputs.pendingHumanReviewConflicts,
    conflictInputs.pending_boundary_clarification,
    conflictInputs.pendingBoundaryClarification
  ].forEach((items) => collectReferenceKeysFromValue(items, carryForwardKeys));

  resolvedKeys.forEach((referenceKey) => {
    if (carryForwardKeys.has(referenceKey)) {
      carryForwardKeys.delete(referenceKey);
    }
  });
  return carryForwardKeys;
}

function collectConflictCarryForwardReferenceKeys(finalResponseJson = {}) {
  const carryForwardKeys = new Set();
  const resolvedKeys = new Set();

  readOutputArray(finalResponseJson, "false_conflicts", "falseConflicts")
    .forEach((item) => collectReferenceKeysFromValue(item, resolvedKeys));
  readOutputArray(finalResponseJson, "confirmed_conflicts", "confirmedConflicts")
    .forEach((item) => collectReferenceKeysFromValue(item, carryForwardKeys));
  readOutputArray(finalResponseJson, "boundary_conflicts", "boundaryConflicts")
    .forEach((item) => collectReferenceKeysFromValue(item, carryForwardKeys));
  readOutputArray(finalResponseJson, "human_decisions_required", "humanDecisionsRequired")
    .forEach((item) => collectReferenceKeysFromValue(item, carryForwardKeys));
  readOutputArray(finalResponseJson, "arbitration_plan", "arbitrationPlan")
    .forEach((item) => collectReferenceKeysFromValue(item, carryForwardKeys));

  resolvedKeys.forEach((referenceKey) => {
    if (carryForwardKeys.has(referenceKey)) {
      carryForwardKeys.delete(referenceKey);
    }
  });
  return carryForwardKeys;
}

function buildCarryForwardProgressSignalMap(stageId, finalResponseJson = null) {
  const normalizedStageId = normalizeText(stageId);
  if (!finalResponseJson || typeof finalResponseJson !== "object" || Array.isArray(finalResponseJson)) {
    return new Map();
  }
  const progressMap = new Map();

  if (normalizedStageId === "evidence_resolve") {
    const verifiedFindings = readOutputArray(finalResponseJson, "verified_findings", "verifiedFindings")
      .filter((item) => !isFullyResolvedFindingStatus(item?.status));
    appendProgressSignalsForItems(progressMap, verifiedFindings, ["evidence_partially_verified"]);

    const conflictInputs = finalResponseJson.conflict_inputs || finalResponseJson.conflictInputs || null;
    if (Array.isArray(conflictInputs)) {
      appendProgressSignalsForItems(progressMap, conflictInputs, ["conflict_scope_prepared"]);
    } else if (conflictInputs && typeof conflictInputs === "object") {
      appendProgressSignalsForItems(
        progressMap,
        [
          conflictInputs.directly_processable_conflicts,
          conflictInputs.directlyProcessableConflicts
        ].flat(),
        ["conflict_scope_prepared"]
      );
      appendProgressSignalsForItems(
        progressMap,
        [
          conflictInputs.pending_boundary_clarification,
          conflictInputs.pendingBoundaryClarification
        ].flat(),
        ["boundary_scope_isolated"]
      );
    }
  }

  if (normalizedStageId === "conflict_review") {
    appendProgressSignalsForItems(
      progressMap,
      readOutputArray(finalResponseJson, "confirmed_conflicts", "confirmedConflicts"),
      ["conflict_scope_confirmed"]
    );
    appendProgressSignalsForItems(
      progressMap,
      readOutputArray(finalResponseJson, "boundary_conflicts", "boundaryConflicts"),
      ["boundary_scope_isolated"]
    );
    appendProgressSignalsForItems(
      progressMap,
      readOutputArray(finalResponseJson, "arbitration_plan", "arbitrationPlan"),
      ["arbitration_path_defined"]
    );
    appendProgressSignalsForItems(
      progressMap,
      readOutputArray(finalResponseJson, "human_decisions_required", "humanDecisionsRequired"),
      ["human_gate_narrowed"]
    );
  }

  return progressMap;
}

function buildCarryForwardQueueItem(item = {}) {
  const recentProgressSignals = [];
  if (normalizeText(item.externalResearchStatus) === "researched") {
    recentProgressSignals.push("research_coverage_expanded");
  }
  if (Number(item.externalResearchFindingCount || 0) > 0) {
    recentProgressSignals.push("research_findings_collected");
  }
  if (Number(item.externalResearchHighAuthorityFindingCount || 0) > 0) {
    recentProgressSignals.push("high_authority_evidence_increased");
  }
  const normalizedRecentProgressSignals = uniqueNormalizedList([
    ...(Array.isArray(item.recentProgressSignals) ? item.recentProgressSignals : []),
    ...recentProgressSignals
  ], 6);
  const recentProgressScore = buildProgressSignalScore(normalizedRecentProgressSignals);
  const carryForwardRoundCount = Math.max(0, Number(item.carryForwardRoundCount || 0));
  const nextCarryForwardRoundCount = carryForwardRoundCount + 1;
  const reviewPriorityBoost = carryForwardRoundCount === 0
    ? 0.08
    : carryForwardRoundCount === 1
      ? 0.05
      : 0.02;
  const confidencePenalty = carryForwardRoundCount === 0
    ? 0.06
    : carryForwardRoundCount === 1
      ? 0.04
      : 0.02;
  const nextReviewPriorityScore = Number(
    Math.min(
      0.94,
      clampUnit((normalizeOptionalScore(item.reviewPriorityScore) ?? 0.52) + reviewPriorityBoost)
    ).toFixed(4)
  );
  const nextConfidenceScore = Number(
    clampUnit((normalizeOptionalScore(item.confidenceScore) ?? 0.5) - confidencePenalty).toFixed(4)
  );
  const carryForwardReason = `上一轮仍未解决，继续推进（第 ${nextCarryForwardRoundCount} 次回提）。`;
  return compactObject({
    queueItemId: normalizeText(item.queueItemId) || null,
    taskId: normalizeText(item.taskId) || null,
    taskType: normalizeText(item.taskType) || null,
    queueKind: normalizeText(item.queueKind) || null,
    candidateId: normalizeText(item.candidateId) || null,
    candidateType: normalizeText(item.candidateType) || null,
    priority: normalizeText(item.priority) || null,
    acquisitionMode: normalizeText(item.acquisitionMode) || null,
    publicWebResearchAllowed: item.publicWebResearchAllowed === true,
    requiresInternalMaterial: item.requiresInternalMaterial === true,
    automationDisposition: normalizeText(item.automationDisposition) || null,
    automationAction: normalizeText(item.automationAction) || null,
    eligibleForAutonomousLoop: item.eligibleForAutonomousLoop === true,
    needsHumanAfterAutomation: item.needsHumanAfterAutomation === true,
    nextActionOwner: normalizeText(item.nextActionOwner) || null,
    authorityLevel: normalizeText(item.authorityLevel) || null,
    sourceAuthorityScore: normalizeOptionalScore(item.sourceAuthorityScore),
    sourceType: normalizeText(item.sourceType) || null,
    salvageBucket: normalizeText(item.salvageBucket) || null,
    sourceLineageHint: item.sourceLineageHint && typeof item.sourceLineageHint === "object"
      ? compactObject({
        containsRemoteSource: item.sourceLineageHint.containsRemoteSource === true,
        containsLocalSource: item.sourceLineageHint.containsLocalSource === true,
        primarySourceType: normalizeText(item.sourceLineageHint.primarySourceType) || null,
        primaryConnectorType: normalizeText(item.sourceLineageHint.primaryConnectorType) || null,
        primaryOriginType: normalizeText(item.sourceLineageHint.primaryOriginType) || null,
        mixedSourceRisk: item.sourceLineageHint.mixedSourceRisk === true,
        scopeCoverageLevel: normalizeText(item.sourceLineageHint.scopeCoverageLevel) || null,
        scopeCoverageScore: normalizeOptionalScore(item.sourceLineageHint.scopeCoverageScore),
        sourceTrustWeight: normalizeOptionalScore(item.sourceLineageHint.sourceTrustWeight)
      })
      : null,
    sourceLabel: shortenText(item.sourceLabel, 72) || null,
    sourceId: normalizeText(item.sourceId) || null,
    chunkId: normalizeText(item.chunkId) || null,
    queryHints: compactList(item.queryHints, 6)
      .map((entry) => normalizeText(entry))
      .filter(Boolean),
    expectedEvidence: compactList(item.expectedEvidence, 6)
      .map((entry) => normalizeText(entry))
      .filter(Boolean),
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
    recentProgressScore: recentProgressScore ?? normalizeOptionalScore(item.recentProgressScore),
    recentProgressSignals: normalizedRecentProgressSignals,
    roleHint: normalizeText(item.roleHint || item.queueSummary?.dispatchSummary?.targetRoleHint) || null,
    statement: shortenText(item.statement, 40) || null,
    carryForwardRoundCount: nextCarryForwardRoundCount,
    reviewPriorityScore: nextReviewPriorityScore,
    reviewPriorityBand: mapReviewPriorityBand(nextReviewPriorityScore),
    confidenceScore: nextConfidenceScore,
    confidenceBand: nextConfidenceScore >= 0.8 ? "high" : nextConfidenceScore >= 0.58 ? "medium" : "low",
    priority: mapPriorityFromScore(nextReviewPriorityScore, item.priority),
    reason: carryForwardReason
  });
}

function summarizeAutonomousQueueState(queueItems = []) {
  const queue = compactList(queueItems, queueItems.length);
  const recentProgressSignals = uniqueNormalizedList(
    queue.flatMap((item) => Array.isArray(item.recentProgressSignals) ? item.recentProgressSignals : []),
    12
  );
  const recentProgressScores = queue
    .map((item) => normalizeOptionalScore(item.recentProgressScore))
    .filter((value) => value !== null);
  return compactObject({
    totalItemCount: queue.length,
    evidenceGapItemCount: queue.filter((item) => normalizeText(item.queueKind) === "evidence_gap_resolution").length,
    conflictItemCount: queue.filter((item) => normalizeText(item.queueKind) === "conflict_review").length,
    boundaryItemCount: queue.filter((item) => normalizeText(item.queueKind) === "boundary_clarification").length,
    publicResearchItemCount: queue.filter((item) => item.publicWebResearchAllowed === true).length,
    internalMaterialItemCount: queue.filter((item) => item.requiresInternalMaterial === true).length,
    duplicateReviewItemCount: queue.reduce(
      (count, item) => count + Math.max(0, Number(item.mergedDuplicateCount || 0)),
      0
    ),
    researchedItemCount: queue.filter((item) => normalizeText(item.externalResearchStatus) === "researched").length,
    progressReadyItemCount: recentProgressScores.length,
    maxRecentProgressScore: recentProgressScores.length > 0 ? Math.max(...recentProgressScores) : null,
    recentProgressSignals
  });
}

function queueItemBelongsToAutonomousStage(stageId = null, item = {}) {
  const normalizedStageId = normalizeText(stageId);
  const queueKind = normalizeText(item.queueKind);
  if (normalizedStageId === "evidence_resolve") {
    return queueKind === "evidence_gap_resolution" || queueKind === "boundary_clarification";
  }
  if (normalizedStageId === "conflict_review") {
    return queueKind === "conflict_review";
  }
  return false;
}

function syncEvidenceWritebackAutonomousQueueState(
  evidenceWritebackResult = null,
  queueItems = [],
  stageId = null,
  cycleIndex = null
) {
  const artifact = evidenceWritebackResult?.evidenceWriteback;
  if (!artifact || typeof artifact !== "object") {
    return evidenceWritebackResult;
  }
  const stageQueue = compactList(queueItems, queueItems.length).map((item) => ({ ...item }));
  const preservedQueue = compactList(artifact.candidateTaskQueue, Number.MAX_SAFE_INTEGER)
    .filter((item) => !queueItemBelongsToAutonomousStage(stageId, item))
    .map((item) => ({ ...item }));
  const queue = [...stageQueue, ...preservedQueue];
  const queueState = summarizeAutonomousQueueState(queue);
  artifact.candidateTaskQueue = queue;
  artifact.candidateTaskQueueSummary = compactObject({
    ...(artifact.candidateTaskQueueSummary || {}),
    ...queueState,
    lastAutonomousStageId: normalizeText(stageId) || null,
    lastAutonomousCycleIndex: Number.isFinite(Number(cycleIndex)) ? Number(cycleIndex) : null
  });
  artifact.writebackSummary = compactObject({
    ...(artifact.writebackSummary || {}),
    candidateTaskQueueCount: queue.length,
    candidateTaskQueueProgressReadyItemCount: queueState.progressReadyItemCount ?? 0,
    candidateTaskQueueMaxRecentProgressScore: queueState.maxRecentProgressScore ?? null
  });
  evidenceWritebackResult.writebackSummary = artifact.writebackSummary;
  return evidenceWritebackResult;
}

function buildParallelLaneGroups(queueItems = []) {
  const groups = new Map();
  for (const item of compactList(queueItems)) {
    const roleHint = resolveParallelLaneRoleHint(item);
    if (!groups.has(roleHint)) {
      groups.set(roleHint, []);
    }
    groups.get(roleHint).push(item);
  }
  return Array.from(groups.entries())
    .map(([roleHint, items]) => ({
      roleHint,
      itemCount: items.length,
      highLlmValueItemCount: items.filter((item) => readParallelLaneDispatchBand(item) === "high").length,
      prioritizeLlmResolutionItemCount: items.filter(
        (item) => readParallelLaneDispatchHint(item) === "prioritize_llm_resolution"
      ).length,
      publicResearchPreferredItemCount: items.filter(
        (item) => readParallelLanePublicResearchPreferred(item) === true
      ).length,
      internalMaterialPreferredItemCount: items.filter(
        (item) => readParallelLaneInternalMaterialPreferred(item) === true
      ).length,
      autonomousReadyItemCount: items.filter(
        (item) => readParallelLaneAutonomousSuitability(item) === "autonomous_ready"
      ).length,
      agentResolutionCandidateItemCount: items.filter(
        (item) => readParallelLaneAutonomousSuitability(item) === "agent_resolution_candidate"
      ).length,
      humanGateItemCount: items.filter((item) => readParallelLaneHumanGate(item) === true).length,
      highestLlmValueScore: items.reduce((maxScore, item) => {
        const score = readParallelLaneLlmValueScore(item);
        return score !== null && score > maxScore ? score : maxScore;
      }, 0),
      highestReviewPriorityScore: items.reduce((maxScore, item) => {
        const score = normalizeOptionalScore(item.reviewPriorityScore);
        return score !== null && score > maxScore ? score : maxScore;
      }, 0),
      topQueueRank: items
        .map((item) => Number(item.queueRank))
        .filter((value) => Number.isFinite(value))
        .sort((left, right) => left - right)[0] ?? null
    }))
    .map((lane) => ({
      ...lane,
      parallelOpportunityScore: computeParallelLaneOpportunityScore(lane)
    }))
    .sort((left, right) => {
      if (left.parallelOpportunityScore !== right.parallelOpportunityScore) {
        return right.parallelOpportunityScore - left.parallelOpportunityScore;
      }
      if (left.itemCount !== right.itemCount) {
        return right.itemCount - left.itemCount;
      }
      return (left.topQueueRank ?? 99) - (right.topQueueRank ?? 99);
    });
}

function resolveParallelLaneRoleHint(item = {}) {
  const explicitRoleHint = normalizeText(item.roleHint || item.queueSummary?.dispatchSummary?.targetRoleHint);
  if (explicitRoleHint) {
    return explicitRoleHint;
  }
  const queueKind = normalizeText(item.queueKind);
  const acquisitionMode = normalizeText(item.acquisitionMode);
  if (queueKind === "conflict_review") {
    return "conflict_arbiter";
  }
  if (queueKind === "boundary_clarification") {
    return "boundary_analyst";
  }
  if (item.publicWebResearchAllowed === true || acquisitionMode === "public_web_first") {
    return "web_evidence_researcher";
  }
  if (item.requiresInternalMaterial === true || acquisitionMode.includes("internal")) {
    return "internal_evidence_analyst";
  }
  return queueKind || "evidence_analyst";
}

function readParallelLaneDispatchHint(item = {}) {
  return normalizeText(item.dispatchProfile?.llm?.dispatchHint || item.llmDispatchHint);
}

function readParallelLaneDispatchBand(item = {}) {
  return normalizeText(item.dispatchProfile?.llm?.valueBand || item.llmValueBand);
}

function readParallelLaneLlmValueScore(item = {}) {
  const score = normalizeOptionalScore(item.dispatchProfile?.llm?.valueScore ?? item.llmValueScore);
  return score !== null ? score : null;
}

function readParallelLaneAutonomousSuitability(item = {}) {
  return normalizeText(item.dispatchProfile?.lifecycle?.autonomousSuitability || item.autonomousSuitability);
}

function readParallelLanePublicResearchPreferred(item = {}) {
  return item.dispatchProfile?.execution?.publicWebResearchAllowed === true
    || item.publicWebResearchAllowed === true;
}

function readParallelLaneInternalMaterialPreferred(item = {}) {
  return item.dispatchProfile?.execution?.requiresInternalMaterial === true
    || item.requiresInternalMaterial === true;
}

function readParallelLaneHumanGate(item = {}) {
  const nextActionOwner = normalizeText(item.dispatchProfile?.execution?.nextActionOwner || item.nextActionOwner);
  return nextActionOwner === "human_only"
    || nextActionOwner === "agent_prepare_then_human"
    || item.dispatchProfile?.execution?.needsHumanAfterAutomation === true
    || normalizeText(item.automationDisposition) === "human_only"
    || normalizeText(item.automationDisposition) === "auto_prepare_then_human";
}

function computeParallelLaneOpportunityScore(lane = {}) {
  const itemCount = Math.min(Number(lane.itemCount) || 0, 6);
  const highLlmValueItemCount = Math.min(Number(lane.highLlmValueItemCount) || 0, 6);
  const prioritizeLlmResolutionItemCount = Math.min(Number(lane.prioritizeLlmResolutionItemCount) || 0, 6);
  const publicResearchPreferredItemCount = Math.min(Number(lane.publicResearchPreferredItemCount) || 0, 6);
  const internalMaterialPreferredItemCount = Math.min(Number(lane.internalMaterialPreferredItemCount) || 0, 6);
  const autonomousReadyItemCount = Math.min(Number(lane.autonomousReadyItemCount) || 0, 6);
  const agentResolutionCandidateItemCount = Math.min(Number(lane.agentResolutionCandidateItemCount) || 0, 6);
  const humanGateItemCount = Math.min(Number(lane.humanGateItemCount) || 0, 6);
  const highestLlmValueScore = normalizeOptionalScore(lane.highestLlmValueScore) ?? 0;
  const highestReviewPriorityScore = normalizeOptionalScore(lane.highestReviewPriorityScore) ?? 0;
  const laneRole = normalizeText(lane.roleHint);

  let score = (
    highestReviewPriorityScore * 60
    + highestLlmValueScore * 30
    + itemCount * 6
    + autonomousReadyItemCount * 7
    + agentResolutionCandidateItemCount * 5
    + highLlmValueItemCount * 4
    + prioritizeLlmResolutionItemCount * 5
    - humanGateItemCount * 5
  );

  if (laneRole === "web_evidence_researcher") {
    score += publicResearchPreferredItemCount * 7;
  } else if (laneRole === "internal_evidence_analyst") {
    score += internalMaterialPreferredItemCount * 5;
  } else if (laneRole === "boundary_analyst") {
    score += prioritizeLlmResolutionItemCount * 3;
  } else if (laneRole === "conflict_arbiter") {
    score += highLlmValueItemCount * 2;
  }

  return Number(score.toFixed(4));
}

function normalizeIngestionSchedulingProfile(profile = null) {
  if (!profile || typeof profile !== "object") {
    return null;
  }
  const recommendedParallelSlots = Number(profile.recommendedParallelSlots);
  const recommendedBatchSize = Number(profile.recommendedBatchSize);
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

function summarizePriorRoundRoleProgress(priorRoundResults = []) {
  const rounds = compactList(priorRoundResults, Number.MAX_SAFE_INTEGER)
    .map((item) => ({
      roundIndex: Number.isFinite(Number(item.roundIndex)) ? Number(item.roundIndex) : null,
      parallelSlotIndex: Number.isFinite(Number(item.parallelSlotIndex)) ? Number(item.parallelSlotIndex) : null,
      dominantRoleHint: normalizeText(item.requestSummary?.dominantRoleHint || item.dominantRoleHint) || null,
      carryForwardProgressedItemCount: Number(item.carryForwardProgressedItemCount || 0),
      carryForwardProgressSignals: uniqueNormalizedList(item.carryForwardProgressSignals || [], 8)
    }))
    .filter((item) => item.dominantRoleHint);
  if (rounds.length === 0) {
    return null;
  }
  const latestRoundIndex = rounds
    .map((item) => item.roundIndex)
    .filter((value) => Number.isFinite(value))
    .sort((left, right) => right - left)[0] ?? null;
  const latestRoundSlots = latestRoundIndex !== null
    ? rounds.filter((item) => item.roundIndex === latestRoundIndex)
    : rounds;
  const progressedSlots = latestRoundSlots.filter((item) => {
    return item.carryForwardProgressedItemCount > 0 || item.carryForwardProgressSignals.length > 0;
  });
  const progressedRoleHints = Array.from(new Set(
    progressedSlots.map((item) => item.dominantRoleHint).filter(Boolean)
  ));
  const activeRoleHints = Array.from(new Set(
    latestRoundSlots.map((item) => item.dominantRoleHint).filter(Boolean)
  ));
  return compactObject({
    latestRoundIndex,
    slotCount: latestRoundSlots.length,
    activeRoleHints,
    progressedSlotCount: progressedSlots.length,
    progressedRoleHints,
    dominantProgressRoleHint: progressedRoleHints[0] || null
  });
}

function buildProgressGuidedTargetRoleHints(roleGroups = [], priorRoundProgress = null) {
  const baseRoleHints = compactList(roleGroups, 8)
    .map((item) => normalizeText(item.roleHint))
    .filter(Boolean);
  if (!priorRoundProgress || !Array.isArray(priorRoundProgress.progressedRoleHints)) {
    return baseRoleHints.slice(0, 4);
  }
  const progressedRoleHints = uniqueNormalizedList(priorRoundProgress.progressedRoleHints, 4);
  if (progressedRoleHints.length === 0) {
    return baseRoleHints.slice(0, 4);
  }
  const topOpportunityScore = normalizeOptionalScore(roleGroups[0]?.parallelOpportunityScore) ?? 0;
  const progressedEligibleRoleSet = new Set(
    compactList(roleGroups, 8)
      .filter((item) => (
        progressedRoleHints.includes(normalizeText(item.roleHint))
        && (normalizeOptionalScore(item.parallelOpportunityScore) ?? 0) >= (topOpportunityScore - 24)
      ))
      .map((item) => normalizeText(item.roleHint))
      .filter(Boolean)
  );
  if (progressedEligibleRoleSet.size === 0) {
    return baseRoleHints.slice(0, 4);
  }
  return [
    ...progressedRoleHints.filter((item) => progressedEligibleRoleSet.has(item)),
    ...baseRoleHints.filter((item) => !progressedEligibleRoleSet.has(item))
  ].slice(0, 4);
}

function applyAdaptiveParallelLanePlan(basePlan = {}, priorRoundResults = []) {
  const priorRoundProgress = summarizePriorRoundRoleProgress(priorRoundResults);
  const parallelLaneLimit = Number(basePlan.parallelLaneLimit || 1);
  const progressGuidedTargetRoleHints = buildProgressGuidedTargetRoleHints(
    Array.isArray(basePlan.roleGroups) ? basePlan.roleGroups : [],
    priorRoundProgress
  );
  if (!priorRoundProgress) {
    return {
      ...basePlan,
      targetRoleHints: Array.isArray(basePlan.targetRoleHints) ? basePlan.targetRoleHints : [],
      adaptiveParallelAction: "no_prior_round_progress"
    };
  }
  if (parallelLaneLimit <= 1) {
    return {
      ...basePlan,
      targetRoleHints: progressGuidedTargetRoleHints,
      priorRoundProgress,
      adaptiveParallelAction: "single_lane_hold"
    };
  }
  if (
    priorRoundProgress.slotCount >= 2
    && priorRoundProgress.progressedSlotCount > 0
    && priorRoundProgress.progressedRoleHints.length === 1
  ) {
    return {
      ...basePlan,
      parallelLaneLimit: 1,
      reason: "progress_concentrated_single_role",
      targetRoleHints: progressGuidedTargetRoleHints,
      adaptiveParallelAction: "shrink_to_single_lane",
      priorRoundProgress
    };
  }
  if (priorRoundProgress.progressedRoleHints.length >= 2) {
    return {
      ...basePlan,
      targetRoleHints: progressGuidedTargetRoleHints,
      adaptiveParallelAction: "hold_multi_lane",
      priorRoundProgress
    };
  }
  return {
    ...basePlan,
    targetRoleHints: progressGuidedTargetRoleHints,
    adaptiveParallelAction: "observe_more_rounds",
    priorRoundProgress
  };
}

function resolveAutonomousParallelLanePlan(
  stageId,
  queueItems = [],
  batchSize = 0,
  schedulingProfile = null,
  priorRoundResults = []
) {
  const normalizedStageId = normalizeText(stageId);
  const policy = AUTONOMOUS_PARALLEL_STAGE_POLICY[normalizedStageId];
  const normalizedBatchSize = Number(batchSize) || 0;
  const queueItemCount = compactList(queueItems).length;
  const roleGroups = buildParallelLaneGroups(queueItems);
  const dominantRole = roleGroups[0] || null;
  const secondaryRole = roleGroups[1] || null;
  const valuableRoleCount = roleGroups.filter((item) => item.parallelOpportunityScore >= 38).length;
  const dominantRoleShare = dominantRole && queueItemCount > 0
    ? Number((dominantRole.itemCount / queueItemCount).toFixed(4))
    : 1;
  const normalizedSchedulingProfile = normalizeIngestionSchedulingProfile(schedulingProfile);

  const basePlan = compactObject({
    policyVersion: "autonomous_parallel_lane_budget_v1",
    stageId: normalizedStageId || null,
    queueItemCount,
    batchSize: normalizedBatchSize,
    schedulingProfile: normalizedSchedulingProfile,
    distinctRoleCount: roleGroups.length,
    dominantRoleHint: dominantRole?.roleHint || null,
    dominantRoleShare,
    dominantRoleOpportunityScore: dominantRole?.parallelOpportunityScore ?? null,
    secondaryRoleHint: secondaryRole?.roleHint || null,
    secondaryRoleItemCount: secondaryRole?.itemCount ?? null,
    secondaryRoleOpportunityScore: secondaryRole?.parallelOpportunityScore ?? null,
    valuableRoleCount,
    roleGroups: roleGroups.slice(0, 6).map((item) => compactObject({
      roleHint: item.roleHint || null,
      itemCount: item.itemCount ?? null,
      parallelOpportunityScore: item.parallelOpportunityScore ?? null
    })),
    targetRoleHints: roleGroups.slice(0, 4).map((item) => item.roleHint)
  });

  if (!policy) {
    return applyAdaptiveParallelLanePlan({
      ...basePlan,
      parallelLaneLimit: 1,
      reason: "stage_not_parallelized"
    }, priorRoundResults);
  }
  if (normalizedBatchSize < policy.minBatchSize) {
    return applyAdaptiveParallelLanePlan({
      ...basePlan,
      parallelLaneLimit: 1,
      reason: "batch_below_minimum"
    }, priorRoundResults);
  }
  if (queueItemCount < policy.minQueueSize) {
    return applyAdaptiveParallelLanePlan({
      ...basePlan,
      parallelLaneLimit: 1,
      reason: "queue_below_minimum"
    }, priorRoundResults);
  }
  if (roleGroups.length < 2) {
    return applyAdaptiveParallelLanePlan({
      ...basePlan,
      parallelLaneLimit: 1,
      reason: "single_role_lane"
    }, priorRoundResults);
  }
  if ((secondaryRole?.itemCount || 0) < policy.minSecondaryLaneItems) {
    return applyAdaptiveParallelLanePlan({
      ...basePlan,
      parallelLaneLimit: 1,
      reason: "secondary_lane_too_thin"
    }, priorRoundResults);
  }
  if (dominantRoleShare > policy.maxDominantRoleShare) {
    return applyAdaptiveParallelLanePlan({
      ...basePlan,
      parallelLaneLimit: 1,
      reason: "dominant_lane_too_heavy"
    }, priorRoundResults);
  }
  const maxAllowedByBatch = Math.max(1, Math.floor(normalizedBatchSize / policy.minSecondaryLaneItems));
  const hintedParallelSlots = normalizedSchedulingProfile?.recommendedParallelSlots
    ? Math.max(1, normalizedSchedulingProfile.recommendedParallelSlots)
    : policy.maxParallelLanes;
  return applyAdaptiveParallelLanePlan({
    ...basePlan,
    hintedParallelSlots,
    parallelLaneLimit: Math.max(
      1,
      Math.min(policy.maxParallelLanes, hintedParallelSlots, roleGroups.length, maxAllowedByBatch, Math.max(1, valuableRoleCount))
    ),
    reason: "multi_lane_ready"
  }, priorRoundResults);
}

function resolveAutonomousParallelLaneLimit(stageId, queueItems = [], batchSize = 0) {
  return resolveAutonomousParallelLanePlan(stageId, queueItems, batchSize).parallelLaneLimit;
}

function collectPriorRoundDispatchMemory(priorRoundResults = []) {
  const recentHandledQueueItemIds = [];
  const recentHandledCandidateIds = [];
  const recentProgressSignals = [];
  for (const item of compactList(priorRoundResults)) {
    for (const queueItemId of compactList(
      item.recentHandledQueueItemIds || item.selectedQueueItemIds || item.queueItemIds,
      24
    )) {
      const normalized = normalizeText(queueItemId);
      if (normalized) {
        recentHandledQueueItemIds.push(normalized);
      }
    }
    for (const candidateId of compactList(
      item.recentHandledCandidateIds || item.selectedCandidateIds || item.candidateIds,
      24
    )) {
      const normalized = normalizeText(candidateId);
      if (normalized) {
        recentHandledCandidateIds.push(normalized);
      }
    }
    for (const signal of compactList(item.carryForwardProgressSignals, 12)) {
      const normalized = normalizeText(signal);
      if (normalized) {
        recentProgressSignals.push(normalized);
      }
    }
  }
  return {
    recentHandledQueueItemIds: Array.from(new Set(recentHandledQueueItemIds)).slice(-48),
    recentHandledCandidateIds: Array.from(new Set(recentHandledCandidateIds)).slice(-48),
    recentProgressSignals: uniqueNormalizedList(recentProgressSignals, 12)
  };
}

function buildParallelAgentTaskWindows({
  stageId,
  activeQueue = [],
  roundIndex = 0,
  roundCount = 1,
  batchSize = 8,
  schedulingProfile = null,
  priorRoundResults = [],
  workbenchIntent = null,
  executionSteering = null
} = {}) {
  const windows = [];
  const parallelLanePlan = resolveAutonomousParallelLanePlan(
    stageId,
    activeQueue,
    batchSize,
    schedulingProfile,
    priorRoundResults
  );
  const maxParallelLanes = parallelLanePlan.parallelLaneLimit;
  const targetRoleHints = Array.isArray(parallelLanePlan.targetRoleHints)
    ? parallelLanePlan.targetRoleHints
    : [];
  let remainingBatchSize = Number(batchSize) || 0;
  let dispatchQueue = Array.isArray(activeQueue) ? [...activeQueue] : [];
  const usedDispatchReferenceKeys = new Set();
  const baseRoleHistory = compactList(priorRoundResults)
    .map((item) => normalizeText(item.requestSummary?.dominantRoleHint))
    .filter(Boolean);
  const priorDispatchMemory = collectPriorRoundDispatchMemory(priorRoundResults);

  for (let slotIndex = 0; slotIndex < maxParallelLanes; slotIndex += 1) {
    if (dispatchQueue.length === 0 || remainingBatchSize <= 0) {
      break;
    }
    const filteredDispatchQueue = dispatchQueue.filter(
      (item) => !queueItemMatchesDispatchReferenceKeys(item, usedDispatchReferenceKeys)
    );
    if (filteredDispatchQueue.length === 0) {
      break;
    }
    const remainingLaneCount = maxParallelLanes - slotIndex;
    const slotBatchSize = Math.max(1, Math.ceil(remainingBatchSize / remainingLaneCount));
    const previousDominantRoleHint = windows[windows.length - 1]?.dominantRoleHint
      || baseRoleHistory[baseRoleHistory.length - 1]
      || null;
    const roleHistory = [...baseRoleHistory, ...windows.map((item) => normalizeText(item.dominantRoleHint)).filter(Boolean)];
    const agentTaskWindow = buildDynamicAgentTaskWindow(
      stageId,
      filteredDispatchQueue,
      {
        roundIndex,
        roundCount,
        batchSize: slotBatchSize,
        previousDominantRoleHint,
        roleHistory,
        preferredTargetRoleHint: normalizeText(targetRoleHints[slotIndex]) || null,
        recentHandledQueueItemIds: priorDispatchMemory.recentHandledQueueItemIds,
        recentHandledCandidateIds: priorDispatchMemory.recentHandledCandidateIds,
        recentProgressSignals: priorDispatchMemory.recentProgressSignals,
        prioritizedCandidateActions: Array.isArray(executionSteering?.prioritizedCandidateActions)
          ? executionSteering.prioritizedCandidateActions
          : []
      },
      workbenchIntent
    );
    if (!agentTaskWindow) {
      break;
    }
    windows.push({
      ...agentTaskWindow,
      parallelSlotIndex: slotIndex + 1
    });
    const selectedQueueItemIds = new Set(
      compactList(agentTaskWindow.batchItems)
        .map((item) => normalizeText(item.queueItemId))
        .filter(Boolean)
    );
    compactList(agentTaskWindow.batchItems).forEach((item) => {
      buildParallelDispatchReferenceKeys(item).forEach((key) => usedDispatchReferenceKeys.add(key));
    });
    dispatchQueue = dispatchQueue.filter((item) => !selectedQueueItemIds.has(normalizeText(item.queueItemId)));
    remainingBatchSize -= agentTaskWindow.batchItems.length;
  }

  const roundRoleSet = Array.from(new Set(
    windows.map((item) => normalizeText(item.dominantRoleHint)).filter(Boolean)
  ));
  return windows.map((item) => ({
    ...item,
    parallelSlotCount: windows.length,
    parallelLanePlan,
    queueSummary: {
      ...(item.queueSummary || {}),
      dispatchSummary: compactObject({
        ...(item.queueSummary?.dispatchSummary || {}),
        parallelSlotIndex: item.parallelSlotIndex || 1,
        parallelSlotCount: windows.length,
        dispatchCount: windows.length,
        roundRoleSet,
        adaptiveParallelAction: normalizeText(parallelLanePlan.adaptiveParallelAction) || null,
        parallelReason: normalizeText(parallelLanePlan.reason) || null
      })
    }
  }));
}

function buildNextAutonomousQueue({
  stageId,
  activeQueue = [],
  agentTaskWindow = null,
  finalResponseJson = null,
  workbenchIntent = null,
  schedulingProfile = null,
  executionSteering = null
} = {}) {
  const normalizedStageId = normalizeText(stageId);
  if (!finalResponseJson || !["evidence_resolve", "conflict_review"].includes(normalizedStageId)) {
    const processedItemIds = new Set(
      Array.isArray(agentTaskWindow?.batchItems)
        ? agentTaskWindow.batchItems.map((item) => normalizeText(item.queueItemId)).filter(Boolean)
        : []
    );
    const remainingQueue = (activeQueue || []).filter((item) => !processedItemIds.has(normalizeText(item.queueItemId)));
    const nextQueue = buildAutonomousStageTaskQueue(
      stageId,
      {
        evidenceWriteback: {
          candidateTaskQueue: remainingQueue
        }
      },
      workbenchIntent,
      schedulingProfile,
      executionSteering
    );
    return {
      nextQueue,
      carryForwardItems: []
    };
  }

  const processedItemIds = new Set(
    Array.isArray(agentTaskWindow?.batchItems)
      ? agentTaskWindow.batchItems.map((item) => normalizeText(item.queueItemId)).filter(Boolean)
      : []
  );
  const remainingQueue = (activeQueue || []).filter((item) => !processedItemIds.has(normalizeText(item.queueItemId)));
  const carryForwardItems = extractCarryForwardItemsFromAgentTaskWindow({
    stageId: normalizedStageId,
    agentTaskWindow,
    finalResponseJson
  });
  const nextQueue = buildAutonomousStageTaskQueue(
    stageId,
    {
      evidenceWriteback: {
        candidateTaskQueue: [...carryForwardItems, ...remainingQueue]
      }
      },
      workbenchIntent,
      schedulingProfile,
      executionSteering
    );
  return {
    nextQueue,
    carryForwardItems
  };
}

function extractCarryForwardItemsFromAgentTaskWindow({
  stageId,
  agentTaskWindow = null,
  finalResponseJson = null
} = {}) {
  const normalizedStageId = normalizeText(stageId);
  if (!finalResponseJson || !["evidence_resolve", "conflict_review"].includes(normalizedStageId)) {
    return [];
  }
  const carryForwardReferenceKeys = normalizedStageId === "evidence_resolve"
    ? collectEvidenceCarryForwardReferenceKeys(finalResponseJson)
    : collectConflictCarryForwardReferenceKeys(finalResponseJson);
  const carryForwardProgressSignalMap = buildCarryForwardProgressSignalMap(normalizedStageId, finalResponseJson);
  const carryForwardItems = [];
  const seenQueueItemIds = new Set();
  const batchItems = Array.isArray(agentTaskWindow?.batchItems) ? agentTaskWindow.batchItems : [];
  for (const item of batchItems) {
    const queueItemId = normalizeText(item.queueItemId);
    if (!queueItemId || seenQueueItemIds.has(queueItemId)) {
      continue;
    }
    if (!queueItemMatchesReferenceKeys(item, carryForwardReferenceKeys)) {
      continue;
    }
    if (isHumanOnlyAutonomousItem(item)) {
      continue;
    }
    const itemProgressSignals = [];
    for (const referenceKey of buildQueueItemReferenceKeys(item)) {
      for (const signalName of carryForwardProgressSignalMap.get(referenceKey) || []) {
        itemProgressSignals.push(signalName);
      }
    }
    carryForwardItems.push(buildCarryForwardQueueItem({
      ...item,
      recentProgressSignals: uniqueNormalizedList([
        ...(Array.isArray(item.recentProgressSignals) ? item.recentProgressSignals : []),
        ...itemProgressSignals
      ], 8)
    }));
    seenQueueItemIds.add(queueItemId);
  }
  return carryForwardItems;
}

function buildRoundNextAutonomousQueue({
  stageId,
  activeQueue = [],
  executedWindows = [],
  workbenchIntent = null,
  schedulingProfile = null,
  executionSteering = null
} = {}) {
  const processedItemIds = new Set();
  const carryForwardByQueueItemId = new Map();
  const carryForwardOrder = [];

  for (const executedWindow of compactList(executedWindows)) {
    const agentTaskWindow = executedWindow.agentTaskWindow || null;
    const finalResponseJson = executedWindow.executionResult?.finalResponseJson || null;
    compactList(agentTaskWindow?.batchItems)
      .map((item) => normalizeText(item.queueItemId))
      .filter(Boolean)
      .forEach((queueItemId) => processedItemIds.add(queueItemId));
    for (const carryForwardItem of extractCarryForwardItemsFromAgentTaskWindow({
      stageId,
      agentTaskWindow,
      finalResponseJson
    })) {
      const queueItemId = normalizeText(carryForwardItem.queueItemId);
      if (!queueItemId || carryForwardByQueueItemId.has(queueItemId)) {
        continue;
      }
      carryForwardByQueueItemId.set(queueItemId, carryForwardItem);
      carryForwardOrder.push(queueItemId);
    }
  }

  const remainingQueue = compactList(activeQueue).filter(
    (item) => !processedItemIds.has(normalizeText(item.queueItemId))
  );
  const carryForwardItems = carryForwardOrder
    .map((queueItemId) => carryForwardByQueueItemId.get(queueItemId))
    .filter(Boolean);
  const nextQueue = buildAutonomousStageTaskQueue(
    stageId,
    {
      evidenceWriteback: {
        candidateTaskQueue: [...carryForwardItems, ...remainingQueue]
      }
      },
      workbenchIntent,
      schedulingProfile,
      executionSteering
    );
  return {
    nextQueue,
    carryForwardItems
  };
}

async function collectExternalResearchForTaskWindows({
  stageId,
  cycleIndex,
  roundIndex,
  agentTaskWindows = [],
  webSearchClient,
  effectiveWebSearchBinding = null
} = {}) {
  const researchResults = await Promise.all(
    compactList(agentTaskWindows).map(async (agentTaskWindow) => ({
      agentTaskWindow,
      externalResearch: await collectExternalResearchForTaskWindow({
        stageId,
        cycleIndex,
        roundIndex,
        agentTaskWindow,
        webSearchClient,
        effectiveWebSearchBinding
      })
    }))
  );
  return researchResults;
}

function normalizeSearchText(value) {
  return normalizeText(value).toLowerCase();
}

function extractQueryTerms(...values) {
  const seen = new Set();
  const output = [];
  for (const value of values) {
    const normalized = normalizeText(value);
    if (!normalized) {
      continue;
    }
    const parts = normalized
      .split(/[\s,;，；。、“”"'`()【】\[\]{}<>|/\\:+\-_*=&!?]+/u)
      .map((item) => item.trim())
      .filter((item) => item.length >= 2);
    for (const part of parts) {
      const key = part.toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      output.push(part);
    }
    if (parts.length === 0 && normalized.length >= 2) {
      const key = normalized.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        output.push(normalized);
      }
    }
  }
  return output.slice(0, 12);
}

function uniqueNormalizedTexts(values = []) {
  const seen = new Set();
  const output = [];
  for (const value of values) {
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
  }
  return output;
}

function parsePipeTableCells(value = "") {
  return normalizeText(value)
    .replace(/^\|/u, "")
    .replace(/\|$/u, "")
    .split("|")
    .map((item) => normalizeText(item))
    .filter(Boolean);
}

function looksLikeStructuralColumnLabelText(value = "") {
  const normalized = normalizeText(value);
  if (!normalized || !/^\|.*\|$/u.test(normalized)) {
    return false;
  }
  const cells = parsePipeTableCells(normalized);
  if (cells.length < 2) {
    return false;
  }
  return cells.every((cell) => (
    cell.length <= 14
    && /[。！？!?]/u.test(cell) === false
    && /(?:必须|应当|不得|不能|需要|完成|覆盖|更新|提醒|教育|执行)/u.test(cell) === false
  ));
}

function normalizeSemanticResearchHint(value = "") {
  return normalizeText(value)
    .replace(/^\d+(?:\.\d+)*\s*/u, "")
    .replace(/^[一二三四五六七八九十]+[、.．]\s*/u, "")
    .trim();
}

function collectResearchHintCandidates(item = {}) {
  const output = [];
  for (const value of [
    ...(Array.isArray(item.queryHints) ? item.queryHints : []),
    item.statement,
    item.sourceLabel,
    item.reason
  ]) {
    const normalized = normalizeSemanticResearchHint(value);
    if (!normalized || looksLikeStructuralColumnLabelText(normalized)) {
      continue;
    }
    output.push(normalized);
  }
  return uniqueNormalizedTexts(output);
}

function simplifyResearchSubject(value) {
  const normalized = normalizeText(value)
    .replace(/[“”"'`()【】\[\]{}<>|/\\,:;；，。！？、]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  if (!normalized) {
    return "";
  }
  const softened = normalized
    .replace(/(不可忘|不可轻|不可忽视|不能忘|需警惕|要警惕|要注意|需注意|请注意|须注意|请重视|要重视|不容忽视|别大意|要牢记|记心间|记在心间)$/u, "")
    .replace(/\s+/gu, " ")
    .trim();
  if (!softened) {
    return "";
  }
  const segmentCandidates = softened
    .split(/[·•]|(?:\s{2,})|(?:\s-\s)|(?:\s—\s)|(?:\s–\s)/u)
    .map((entry) => entry.trim())
    .filter(Boolean);
  const bestSegment = segmentCandidates
    .sort((left, right) => {
      const leftScore = scoreResearchSubjectCandidate(left);
      const rightScore = scoreResearchSubjectCandidate(right);
      if (leftScore !== rightScore) {
        return rightScore - leftScore;
      }
      return left.length - right.length;
    })[0] || softened;
  return trimResearchSubject(bestSegment || softened);
}

function hasCjkText(value) {
  return /[\u3400-\u9fff\uf900-\ufaff]/u.test(normalizeText(value));
}

function textContainsAny(value, patterns = []) {
  const normalized = normalizeText(value);
  return patterns.some((pattern) => normalized.includes(pattern));
}

function scoreResearchSubjectCandidate(value = "") {
  const normalized = normalizeText(value);
  if (!normalized) {
    return Number.NEGATIVE_INFINITY;
  }
  const digitCount = (normalized.match(/\d/gu) || []).length;
  const alphaCount = (normalized.match(/[A-Za-z]/gu) || []).length;
  const cjkCount = (normalized.match(/[\u3400-\u9fff\uf900-\ufaff]/gu) || []).length;
  let score = 0;
  if (cjkCount > 0) {
    score += 6;
  }
  if (normalized.length >= 6 && normalized.length <= 28) {
    score += 8;
  } else if (normalized.length <= 40) {
    score += 4;
  } else if (normalized.length <= 60) {
    score += 1;
  } else {
    score -= Math.min(12, Math.floor((normalized.length - 60) / 8) + 2);
  }
  if (digitCount > Math.max(4, Math.floor(normalized.length * 0.18))) {
    score -= 4;
  }
  if (alphaCount > Math.max(8, Math.floor(normalized.length * 0.25))) {
    score -= 2;
  }
  if (/[|]/u.test(normalized)) {
    score -= 6;
  }
  return score;
}

function trimResearchSubject(value = "", maxLength = 40) {
  const normalized = normalizeText(value);
  if (!normalized) {
    return "";
  }
  if (normalized.length <= maxLength) {
    return normalized;
  }
  const shortened = normalized
    .slice(0, maxLength)
    .replace(/[^\u3400-\u9fffA-Za-z0-9]+$/u, "")
    .trim();
  return shortened || normalized.slice(0, maxLength).trim();
}

function buildResearchTargetTerms(item = {}) {
  const sourceTexts = uniqueNormalizedTexts([
    ...(Array.isArray(item.expectedEvidence) ? item.expectedEvidence : []),
    ...(Array.isArray(item.queryHints) ? item.queryHints : []),
    item.sourceLabel,
    item.reason,
    item.statement
  ]);
  const joined = sourceTexts.join(" ");
  const terms = [];
  const addTerm = (term) => {
    if (term && !terms.includes(term)) {
      terms.push(term);
    }
  };

  if (textContainsAny(joined, ["官网"])) {
    addTerm("官网");
  }
  if (textContainsAny(joined, ["官方"])) {
    addTerm("官方");
  }
  if (textContainsAny(joined, ["原文"])) {
    addTerm("原文");
  }
  if (textContainsAny(joined, ["指南"])) {
    addTerm("指南");
  }
  if (textContainsAny(joined, ["办法"])) {
    addTerm("办法");
  }
  if (textContainsAny(joined, ["标准"])) {
    addTerm("标准");
  }
  if (textContainsAny(joined, ["规范"])) {
    addTerm("规范");
  }
  if (textContainsAny(joined, ["白皮书"])) {
    addTerm("白皮书");
  }
  if (textContainsAny(joined, ["通知"])) {
    addTerm("通知");
  }
  if (textContainsAny(joined, ["政策"])) {
    addTerm("政策");
  }
  if (textContainsAny(joined, ["条例"])) {
    addTerm("条例");
  }
  if (textContainsAny(joined, ["合规"])) {
    addTerm("合规");
  }
  if (textContainsAny(joined, ["业务边界定义", "适用场景说明", "适用范围"])) {
    addTerm("适用范围");
    addTerm("适用场景");
  }
  if (textContainsAny(joined, ["覆盖对象", "适用对象"])) {
    addTerm("适用对象");
  }
  if (textContainsAny(joined, ["生效条件说明", "生效条件"])) {
    addTerm("生效条件");
  }
  if (textContainsAny(joined, ["主管部门", "教育主管部门"])) {
    addTerm("主管部门");
  }
  if (textContainsAny(joined, ["权威来源", "公开依据"])) {
    addTerm("官方要求");
  }

  if (terms.length === 0 && hasCjkText(item.statement || joined)) {
    if (normalizeText(item.acquisitionMode) === "public_web_first") {
      addTerm("官方");
    } else if (normalizeText(item.acquisitionMode) === "internal_definition_first") {
      addTerm("指南");
      addTerm("适用范围");
    }
  }

  return terms.slice(0, 4);
}

function buildResearchSiteFilters(item = {}) {
  const sourceTexts = uniqueNormalizedTexts([
    ...(Array.isArray(item.expectedEvidence) ? item.expectedEvidence : []),
    ...(Array.isArray(item.queryHints) ? item.queryHints : []),
    item.sourceLabel,
    item.reason,
    item.statement
  ]);
  const joined = sourceTexts.join(" ");
  if (!textContainsAny(joined, [
    "办法",
    "指南",
    "标准",
    "规范",
    "条例",
    "通知",
    "政策",
    "导则",
    "适用范围",
    "适用场景",
    "主管部门",
    "生效条件"
  ])) {
    return [];
  }
  return ["site:gov.cn", "site:edu.cn", "site:org.cn"];
}

function buildResearchPolicy(item = {}) {
  return normalizeWebSearchPolicy(
    item.searchPolicy
    || item.search_policy
    || item.webSearchPolicy
    || item.web_search_policy
    || null
  );
}

function buildPolicyAwareQueryTerms(policy = null) {
  if (!policy) {
    return {
      requiredTerms: [],
      siteFilters: []
    };
  }
  const requiredTerms = uniqueNormalizedTexts(policy.requiredTerms || []);
  const siteFilters = uniqueNormalizedTexts(policy.preferredSiteFilters || []);
  if (normalizeText(policy.jurisdiction) === "cn") {
    if (!requiredTerms.includes("中国")) {
      requiredTerms.push("中国");
    }
    if (!siteFilters.includes("site:gov.cn")) {
      siteFilters.push("site:gov.cn");
    }
    if (!siteFilters.includes("site:edu.cn")) {
      siteFilters.push("site:edu.cn");
    }
  }
  return {
    requiredTerms,
    siteFilters
  };
}

function scoreResearchQueryCandidate({
  query = "",
  subject = "",
  context = "",
  targetTerms = [],
  siteFilters = [],
  requiredTerms = []
} = {}) {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) {
    return Number.NEGATIVE_INFINITY;
  }
  let score = 0;
  if (subject && normalizedQuery.includes(subject)) {
    score += 4;
  }
  if (context && normalizedQuery.includes(context)) {
    score += 3;
  }
  for (const term of targetTerms) {
    if (normalizedQuery.includes(term)) {
      score += 2;
    }
  }
  for (const filter of siteFilters) {
    if (normalizedQuery.includes(filter)) {
      score += 2;
    }
  }
  if (siteFilters[0] && normalizedQuery.includes(siteFilters[0])) {
    score += 1;
  }
  for (const term of requiredTerms) {
    if (normalizedQuery.includes(term)) {
      score += 2;
    }
  }
  if (normalizedQuery.length <= Math.max(8, subject.length + 2) && targetTerms.length === 0 && siteFilters.length === 0) {
    score -= 2;
  }
  return score;
}

function buildResearchQueriesForItem(item = {}, maxQueriesPerItem = 2) {
  const baseHints = collectResearchHintCandidates(item);
  const structuralStatement = looksLikeStructuralColumnLabelText(item.statement || "");
  const subjectCandidates = uniqueNormalizedTexts([
    !structuralStatement ? item.statement : "",
    ...baseHints,
    item.sourceLabel,
    item.reason
  ])
    .map((value) => simplifyResearchSubject(value))
    .filter(Boolean);
  const rankedSubjectCandidates = subjectCandidates
    .map((value) => ({
      value,
      score: scoreResearchSubjectCandidate(value)
    }))
    .sort((left, right) => {
      if (left.score !== right.score) {
        return right.score - left.score;
      }
      return left.value.length - right.value.length;
    });
  const subject = rankedSubjectCandidates[0]?.value || "";
  const context = rankedSubjectCandidates
    .map((entry) => entry.value)
    .find((entry) => entry && entry !== subject) || "";
  const targetTerms = buildResearchTargetTerms(item);
  const policy = buildResearchPolicy(item);
  const policyTerms = buildPolicyAwareQueryTerms(policy);
  const siteFilters = uniqueNormalizedTexts([
    ...policyTerms.siteFilters,
    ...buildResearchSiteFilters(item)
  ]);
  const topSiteFilters = siteFilters.slice(0, 2);
  const requiredTerms = policyTerms.requiredTerms;
  const generatedQueries = uniqueNormalizedTexts([
    subject,
    subject && targetTerms.length > 0 ? `${subject} ${targetTerms.join(" ")}` : "",
    subject && siteFilters.length > 0 && targetTerms.length > 0 ? `${subject} ${targetTerms.join(" ")} ${siteFilters[0]}` : "",
    ...topSiteFilters.map((filter) => subject ? `${subject} ${filter}` : ""),
    subject && requiredTerms.length > 0 ? `${subject} ${requiredTerms.join(" ")}` : "",
    ...topSiteFilters.map((filter) => (
      subject && requiredTerms.length > 0 ? `${subject} ${requiredTerms.join(" ")} ${filter}` : ""
    )),
    subject && targetTerms.length > 0 && requiredTerms.length > 0 ? `${subject} ${targetTerms.join(" ")} ${requiredTerms.join(" ")}` : "",
    context && subject ? `${context} ${subject}` : "",
    context && subject && targetTerms.length > 0 ? `${context} ${subject} ${targetTerms.join(" ")}` : "",
    context && subject && requiredTerms.length > 0 ? `${context} ${subject} ${requiredTerms.join(" ")}` : "",
    context && subject && siteFilters.length > 0 && targetTerms.length > 0
      ? `${context} ${subject} ${targetTerms.join(" ")} ${siteFilters[0]}`
      : "",
    ...topSiteFilters.map((filter) => (
      context && subject ? `${context} ${subject} ${filter}` : ""
    )),
    ...topSiteFilters.map((filter) => (
      context && subject && requiredTerms.length > 0 ? `${context} ${subject} ${requiredTerms.join(" ")} ${filter}` : ""
    )),
    context && targetTerms.length > 0 ? `${context} ${targetTerms.join(" ")}` : "",
    context && targetTerms.length > 0 && requiredTerms.length > 0 ? `${context} ${targetTerms.join(" ")} ${requiredTerms.join(" ")}` : "",
    ...baseHints
  ]);

  return generatedQueries
    .map((query) => ({
      query: trimResearchSubject(query, 72),
      score: scoreResearchQueryCandidate({
        query: trimResearchSubject(query, 72),
        subject,
        context,
        targetTerms,
        siteFilters,
        requiredTerms
      })
    }))
    .sort((left, right) => {
      const scoreDelta = right.score - left.score;
      if (scoreDelta !== 0) {
        return scoreDelta;
      }
      return left.query.length - right.query.length;
    })
    .map((entry) => entry.query)
    .slice(0, maxQueriesPerItem);
}

function resolveHostnameFromLink(link) {
  const normalized = normalizeText(link);
  if (!normalized) {
    return "";
  }
  try {
    return new URL(normalized).hostname.toLowerCase();
  } catch (_error) {
    return "";
  }
}

function classifyResearchFinding(finding = {}) {
  const link = normalizeText(finding.link);
  const host = resolveHostnameFromLink(link);
  const title = normalizeSearchText(finding.title);
  const snippet = normalizeSearchText(finding.snippet);
  const combined = `${title} ${snippet}`.trim();
  const isPdf = /\.pdf(?:$|\?)/iu.test(link);
  const isGov = /(^|\.)gov(\.[a-z]+)?$/u.test(host) || host.endsWith(".gov.cn");
  const isEdu = /(^|\.)edu(\.[a-z]+)?$/u.test(host) || host.endsWith(".edu.cn");
  const isOrg = /(^|\.)org(\.[a-z]+)?$/u.test(host) || host.endsWith(".org.cn");
  const isDocsLike = isPdf || /白皮书|标准|办法|报告|导则|规范|条例|官网|官方/u.test(combined);
  const isNewsLike = /新闻|快讯|媒体|资讯/u.test(combined)
    || /(news|finance|tech|article|press)/u.test(host);

  if (isGov) {
    return {
      authorityLevel: "A",
      sourceType: "public_authority",
      authorityScore: 1
    };
  }
  if (isEdu || isOrg) {
    return {
      authorityLevel: "B+",
      sourceType: "institutional_publication",
      authorityScore: 0.9
    };
  }
  if (isDocsLike) {
    return {
      authorityLevel: "B",
      sourceType: "official_or_documented_publication",
      authorityScore: 0.82
    };
  }
  if (isNewsLike) {
    return {
      authorityLevel: "C",
      sourceType: "news_media",
      authorityScore: 0.58
    };
  }
  return {
    authorityLevel: "C-",
    sourceType: "general_web",
    authorityScore: 0.46
  };
}

function isCnOfficialHost(host = "") {
  const normalized = normalizeText(host).toLowerCase();
  return normalized.endsWith(".gov.cn") || normalized.endsWith(".edu.cn") || normalized === "gov.cn" || normalized === "edu.cn";
}

function isForeignPublicAuthorityHost(host = "") {
  const normalized = normalizeText(host).toLowerCase();
  return (
    (/(^|\.)gov$/u.test(normalized) || /(^|\.)edu$/u.test(normalized))
    && !isCnOfficialHost(normalized)
  );
}

function scoreResearchFinding({
  finding = {},
  query = null,
  item = {},
  searchPolicy = null
} = {}) {
  const classification = classifyResearchFinding(finding);
  const host = resolveHostnameFromLink(finding.link);
  const haystack = normalizeSearchText([
    finding.title,
    finding.snippet,
    host
  ].filter(Boolean).join(" "));
  const queryTerms = extractQueryTerms(
    query,
    item.statement,
    item.reason,
    ...(Array.isArray(item.expectedEvidence) ? item.expectedEvidence : [])
  );
  const matchedTerms = queryTerms.filter((term) => haystack.includes(term.toLowerCase()));
  const relevanceScore = queryTerms.length > 0
    ? Math.min(1, matchedTerms.length / queryTerms.length)
    : 0;
  let policyScore = 0;
  const preferredDomainSuffixes = Array.isArray(searchPolicy?.preferredDomainSuffixes)
    ? searchPolicy.preferredDomainSuffixes
    : [];
  if (preferredDomainSuffixes.some((suffix) => host.endsWith(suffix))) {
    policyScore += 0.08;
  }
  if (
    normalizeText(searchPolicy?.jurisdiction) === "cn"
    && normalizeText(searchPolicy?.sourceBias) === "official_first"
    && isCnOfficialHost(host)
  ) {
    policyScore += 0.12;
  }
  if (
    normalizeText(searchPolicy?.jurisdiction) === "cn"
    && isForeignPublicAuthorityHost(host)
  ) {
    policyScore -= searchPolicy?.strictJurisdiction === true ? 0.28 : 0.14;
  }
  const overallScore = Number(Math.min(
    1,
    Math.max(0, (classification.authorityScore * 0.68) + (relevanceScore * 0.32) + policyScore)
  ).toFixed(4));
  return compactObject({
    domain: host || null,
    authorityLevel: classification.authorityLevel,
    sourceType: classification.sourceType,
    authorityScore: classification.authorityScore,
    relevanceScore: Number(relevanceScore.toFixed(4)),
    overallScore,
    matchedTerms: matchedTerms.slice(0, 6),
    isOfficial: classification.authorityLevel === "A" || classification.authorityLevel.startsWith("B")
  });
}

function rankAndProjectResearchFindings({
  findings = [],
  item = {},
  searchPolicy = null,
  maxFindings = 6
} = {}) {
  const deduped = [];
  const seenLinks = new Set();
  for (const entry of findings) {
    const link = normalizeText(entry.link);
    const key = link || `${normalizeText(entry.title)}::${normalizeText(entry.snippet)}`;
    if (!key || seenLinks.has(key)) {
      continue;
    }
    seenLinks.add(key);
    deduped.push(entry);
  }

  return deduped
    .map((entry) => {
      const scoring = scoreResearchFinding({
        finding: entry.finding,
        query: entry.query,
        item,
        searchPolicy
      });
      return compactObject({
        query: entry.query,
        title: normalizeText(entry.finding.title) || null,
        link: normalizeText(entry.finding.link) || null,
        snippet: normalizeText(entry.finding.snippet) || null,
        position: Number.isFinite(Number(entry.finding.position)) ? Number(entry.finding.position) : null,
        date: normalizeText(entry.finding.date) || null,
        engine: normalizeText(entry.finding.engine) || null,
        category: normalizeText(entry.finding.category) || null,
        ...scoring
      });
    })
    .sort((left, right) => {
      const scoreDelta = Number(right.overallScore || 0) - Number(left.overallScore || 0);
      if (scoreDelta !== 0) {
        return scoreDelta;
      }
      const authorityDelta = Number(right.authorityScore || 0) - Number(left.authorityScore || 0);
      if (authorityDelta !== 0) {
        return authorityDelta;
      }
      return Number(left.position || 999) - Number(right.position || 999);
    })
    .slice(0, maxFindings);
}

function buildExternalResearchSummary(items = []) {
  const authorityDistribution = {};
  const domainCount = new Map();
  let findingCount = 0;
  let officialFindingCount = 0;
  let highAuthorityFindingCount = 0;
  for (const item of items) {
    for (const finding of Array.isArray(item.findings) ? item.findings : []) {
      findingCount += 1;
      const authorityLevel = normalizeText(finding.authorityLevel) || "unknown";
      authorityDistribution[authorityLevel] = (authorityDistribution[authorityLevel] || 0) + 1;
      if (finding.isOfficial === true) {
        officialFindingCount += 1;
      }
      if (["A", "B+", "B"].includes(authorityLevel)) {
        highAuthorityFindingCount += 1;
      }
      const domain = normalizeText(finding.domain);
      if (domain) {
        domainCount.set(domain, (domainCount.get(domain) || 0) + 1);
      }
    }
  }
  return compactObject({
    findingCount,
    officialFindingCount,
    highAuthorityFindingCount,
    distinctDomainCount: domainCount.size,
    authorityDistribution: Object.keys(authorityDistribution).length > 0 ? authorityDistribution : null,
    topDomains: Array.from(domainCount.entries())
      .sort((left, right) => right[1] - left[1])
      .slice(0, 6)
      .map(([domain, count]) => ({ domain, count }))
  });
}

async function collectExternalResearchForTaskWindow({
  stageId,
  cycleIndex,
  roundIndex,
  agentTaskWindow,
  webSearchClient,
  effectiveWebSearchBinding = null
} = {}) {
  if (!webSearchClient?.client || !agentTaskWindow) {
    return null;
  }
  const activeBinding = effectiveWebSearchBinding && typeof effectiveWebSearchBinding === "object"
    ? effectiveWebSearchBinding
    : webSearchClient.binding;

  const eligibleItems = (agentTaskWindow.batchItems || [])
    .filter((item) => shouldUseWebResearch(stageId, item))
    .slice(0, activeBinding.maxItemsPerRound || 4);
  if (eligibleItems.length === 0) {
    return null;
  }

  const items = [];
  let queryCount = 0;
  const maxQueriesPerRound = Number(activeBinding.maxQueriesPerRound || 0) || Number.MAX_SAFE_INTEGER;
  for (const item of eligibleItems) {
    if (queryCount >= maxQueriesPerRound) {
      break;
    }
    const queries = buildResearchQueriesForItem(
      compactObject({
        ...item,
        searchPolicy: activeBinding.searchPolicy || null
      }),
      activeBinding.maxQueriesPerItem || 1
    );
    if (queries.length === 0) {
      continue;
    }

    const findings = [];
    for (const query of queries) {
      if (queryCount >= maxQueriesPerRound) {
        break;
      }
      queryCount += 1;
      const result = await webSearchClient.client.searchWeb({
        keywords: query,
        num: activeBinding.resultsPerQuery
      });
      for (const searchResult of Array.isArray(result.results) ? result.results : []) {
        findings.push({
          query,
          finding: searchResult
        });
      }
    }
    const rankedFindings = rankAndProjectResearchFindings({
      findings,
      item,
      searchPolicy: activeBinding.searchPolicy || null,
      maxFindings: activeBinding.maxFindingsPerItem || 6
    });
    const itemSummary = buildExternalResearchSummary([
      {
        findings: rankedFindings
      }
    ]);

    items.push(compactObject({
      queueItemId: item.queueItemId || null,
      candidateId: item.candidateId || null,
      acquisitionMode: item.acquisitionMode || null,
      sourceId: item.sourceId || null,
      chunkId: item.chunkId || null,
      statement: item.statement || null,
      query: findings[0]?.query || null,
      queryVariants: queries,
      queryCount: queries.length,
      findings: rankedFindings,
      findingCount: itemSummary.findingCount || 0,
      officialFindingCount: itemSummary.officialFindingCount || 0,
      highAuthorityFindingCount: itemSummary.highAuthorityFindingCount || 0,
      topAuthorityLevel: Array.isArray(rankedFindings) && rankedFindings[0]?.authorityLevel
        ? rankedFindings[0].authorityLevel
        : null
    }));
  }

  if (items.length === 0) {
    return null;
  }

  const summary = buildExternalResearchSummary(items);

  return {
    schemaVersion: "tad_os_external_research_digest_v1",
    provider: webSearchClient.summary.provider,
    executionBudget: compactObject({
      maxItemsPerRound: activeBinding.maxItemsPerRound || null,
      maxQueriesPerItem: activeBinding.maxQueriesPerItem || null,
      maxQueriesPerRound: activeBinding.maxQueriesPerRound || null,
      resultsPerQuery: activeBinding.resultsPerQuery || null,
      maxFindingsPerItem: activeBinding.maxFindingsPerItem || null
    }),
    stageId: normalizeText(stageId) || null,
    cycleIndex: Number.isFinite(Number(cycleIndex)) ? Number(cycleIndex) : null,
    roundIndex: Number.isFinite(Number(roundIndex)) ? Number(roundIndex) : null,
    itemCount: items.length,
    queryCount,
    findingCount: summary.findingCount || 0,
    officialFindingCount: summary.officialFindingCount || 0,
    highAuthorityFindingCount: summary.highAuthorityFindingCount || 0,
    distinctDomainCount: summary.distinctDomainCount || 0,
    authorityDistribution: summary.authorityDistribution || null,
    topDomains: summary.topDomains || null,
    items
  };
}

function mergeExternalResearchIntoEvidenceWritebackArtifact({
  evidenceWritebackResult,
  externalResearch,
  stageId,
  cycleIndex,
  roundIndex
} = {}) {
  if (!evidenceWritebackResult?.evidenceWriteback || !externalResearch?.items?.length) {
    return evidenceWritebackResult;
  }
  const artifact = evidenceWritebackResult.evidenceWriteback;
  const queue = Array.isArray(artifact.candidateTaskQueue) ? artifact.candidateTaskQueue : [];
  const queueById = new Map(
    queue.map((item) => [normalizeText(item.queueItemId), item]).filter(([key]) => key)
  );

  for (const researchItem of externalResearch.items) {
    const queueItem = queueById.get(normalizeText(researchItem.queueItemId));
    if (!queueItem) {
      continue;
    }
    queueItem.externalResearchStatus = "researched";
    queueItem.externalResearchProvider = externalResearch.provider || null;
    queueItem.externalResearchCycleIndex = externalResearch.cycleIndex ?? null;
    queueItem.externalResearchRoundIndex = externalResearch.roundIndex ?? null;
    queueItem.externalResearchAttemptCount = Number(queueItem.externalResearchAttemptCount || 0) + 1;
    queueItem.externalResearchFindingCount = researchItem.findingCount ?? 0;
    queueItem.externalResearchOfficialFindingCount = researchItem.officialFindingCount ?? 0;
    queueItem.externalResearchHighAuthorityFindingCount = researchItem.highAuthorityFindingCount ?? 0;
    queueItem.externalResearchTopAuthorityLevel = researchItem.topAuthorityLevel || null;
    queueItem.externalResearchTopLinks = Array.isArray(researchItem.findings)
      ? researchItem.findings.slice(0, 3).map((finding) => compactObject({
        title: finding.title || null,
        link: finding.link || null,
        authorityLevel: finding.authorityLevel || null,
        overallScore: finding.overallScore ?? null
      }))
      : [];
    queueItem.lastExternalResearchAt = new Date().toISOString();
  }

  const nextRoundCount = Number(artifact.externalResearchWriteback?.roundCount || 0) + 1;
  const includeRecentItems = nextRoundCount <= 1;
  artifact.externalResearchWriteback = compactObject({
    schemaVersion: "tad_os_external_research_writeback_v1",
    provider: externalResearch.provider || null,
    lastUpdatedAt: new Date().toISOString(),
    stageId: normalizeText(stageId) || null,
    cycleIndex: Number.isFinite(Number(cycleIndex)) ? Number(cycleIndex) : null,
    roundIndex: Number.isFinite(Number(roundIndex)) ? Number(roundIndex) : null,
    roundCount: nextRoundCount,
    itemCount: externalResearch.itemCount ?? 0,
    queryCount: externalResearch.queryCount ?? 0,
    findingCount: externalResearch.findingCount ?? 0,
    officialFindingCount: externalResearch.officialFindingCount ?? 0,
    highAuthorityFindingCount: externalResearch.highAuthorityFindingCount ?? 0,
    distinctDomainCount: externalResearch.distinctDomainCount ?? 0,
    authorityDistribution: externalResearch.authorityDistribution || null,
    topDomains: externalResearch.topDomains || null,
    recentItems: includeRecentItems && Array.isArray(externalResearch.items)
      ? externalResearch.items.slice(0, 8).map((item) => compactObject({
        queueItemId: item.queueItemId || null,
        candidateId: item.candidateId || null,
        queryCount: item.queryCount ?? null,
        findingCount: item.findingCount ?? null,
        topAuthorityLevel: item.topAuthorityLevel || null,
        findings: Array.isArray(item.findings)
          ? item.findings.slice(0, 3).map((finding) => compactObject({
            title: finding.title || null,
            link: finding.link || null,
            authorityLevel: finding.authorityLevel || null,
            sourceType: finding.sourceType || null,
            overallScore: finding.overallScore ?? null
          }))
          : null
      }))
      : null
  });
  artifact.writebackSummary = compactObject({
    ...(artifact.writebackSummary || {}),
    externalResearchRoundCount: artifact.externalResearchWriteback.roundCount,
    externalResearchItemCount: externalResearch.itemCount ?? 0,
    externalResearchQueryCount: externalResearch.queryCount ?? 0,
    externalResearchFindingCount: externalResearch.findingCount ?? 0,
    externalResearchOfficialFindingCount: externalResearch.officialFindingCount ?? 0,
    externalResearchHighAuthorityFindingCount: externalResearch.highAuthorityFindingCount ?? 0
  });
  artifact.candidateTaskQueueSummary = compactObject({
    ...(artifact.candidateTaskQueueSummary || {}),
    researchedItemCount: queue.filter((item) => normalizeText(item.externalResearchStatus) === "researched").length
  });

  evidenceWritebackResult.writebackSummary = artifact.writebackSummary;
  return evidenceWritebackResult;
}

function getStageResultFilePath(outputDir, stageId) {
  return path.join(outputDir, `${STAGE_RESULT_FILE_PREFIX}${stageId}.json`);
}

function toIsoString(value) {
  return Number.isFinite(value) ? new Date(value).toISOString() : null;
}

function computeDurationMs(startedAtMs, completedAtMs) {
  if (!Number.isFinite(startedAtMs) || !Number.isFinite(completedAtMs)) {
    return null;
  }
  return Math.max(0, completedAtMs - startedAtMs);
}

function normalizeTraceMeta(items = [], maxItems = 8) {
  return (Array.isArray(items) ? items : [])
    .map((item) => normalizeText(item))
    .filter(Boolean)
    .slice(0, maxItems);
}

function buildTraceEvent({
  kind,
  tone = "running",
  tag = null,
  title = null,
  summary = null,
  stageId = null,
  roundIndex = null,
  roleProfile = null,
  model = null,
  currentPhase = null,
  meta = [],
  detail = null,
  occurredAt = null
} = {}) {
  return compactObject({
    schemaVersion: "tad_os_agent_trace_event_v1",
    kind: normalizeText(kind) || null,
    tone: normalizeText(tone) || null,
    tag: normalizeText(tag) || normalizeText(kind).toUpperCase() || null,
    title: normalizeText(title) || null,
    summary: normalizeText(summary) || null,
    stageId: normalizeText(stageId) || null,
    roundIndex: Number.isFinite(Number(roundIndex)) ? Number(roundIndex) : null,
    roleProfile: normalizeText(roleProfile) || null,
    model: normalizeText(model) || null,
    currentPhase: normalizeText(currentPhase) || null,
    occurredAt: normalizeText(occurredAt) || new Date().toISOString(),
    meta: normalizeTraceMeta(meta),
    detail: detail && typeof detail === "object" ? detail : null
  });
}

function summarizeBatchItemsForTrace(batchItems = []) {
  return (Array.isArray(batchItems) ? batchItems : [])
    .slice(0, 6)
    .map((item) => compactObject({
      queueItemId: item.queueItemId || null,
      queueKind: item.queueKind || null,
      candidateId: item.candidateId || null,
      priority: item.priority || null,
      roleHint: item.roleHint || null,
      sourceId: item.sourceId || null,
      chunkId: item.chunkId || null,
      statement: item.statement || null,
      reason: item.reason || null,
      recentProgressScore: normalizeOptionalScore(item.recentProgressScore),
      recentProgressSignals: Array.isArray(item.recentProgressSignals)
        ? uniqueNormalizedList(item.recentProgressSignals, 4)
        : null,
      queryHints: Array.isArray(item.queryHints) ? item.queryHints.slice(0, 3) : null
    }));
}

function summarizeExecutionResultForTrace(executionResult = null) {
  if (!executionResult || typeof executionResult !== "object") {
    return null;
  }
  const output = executionResult.finalResponseJson || {};
  const requestSummary = executionResult.requestSummary || {};
  const governance = executionResult.governanceFeedback || {};
  return compactObject({
    roleProfile: requestSummary.profile || null,
    llmBinding: requestSummary.llmBinding || null,
    readonlyToolCount: requestSummary.readonlyToolCount ?? null,
    readonlyToolNames: Array.isArray(requestSummary.readonlyToolNames)
      ? requestSummary.readonlyToolNames.slice(0, 12)
      : null,
    trustDecision: governance.trustDecision || null,
    blockingIssueCount: Array.isArray(governance.blockingIssues) ? governance.blockingIssues.length : null,
    unresolvedSignalCount: Array.isArray(governance.unresolvedSignals) ? governance.unresolvedSignals.length : null,
    carryForwardActionCount: Array.isArray(governance.carryForwardActions) ? governance.carryForwardActions.length : null,
    outputKeys: output && typeof output === "object" ? Object.keys(output).slice(0, 12) : [],
    output
  });
}

async function appendOrchestrationTraceEvent(outputDir, event) {
  const normalizedOutputDir = normalizeOutputDir(outputDir);
  if (!normalizedOutputDir) {
    return null;
  }
  const traceEvent = buildTraceEvent(event);
  await fs.mkdir(normalizedOutputDir, { recursive: true });
  const filePath = path.join(normalizedOutputDir, ORCHESTRATION_EVENT_LOG_FILE_NAME);
  await fs.appendFile(filePath, `${JSON.stringify(traceEvent)}\n`, "utf8");
  return traceEvent;
}

function summarizeStageProgress(stageResult = {}) {
  return compactObject({
    stageId: stageResult.stageId || null,
    cycleIndex: Number.isFinite(Number(stageResult.cycleIndex)) ? Number(stageResult.cycleIndex) : null,
    taskType: stageResult.taskType || null,
    profile: stageResult.agentResponse?.profile || null,
    model: stageResult.agentResponse?.model || null,
    trustControlContract: stageResult.trustControlContract || null,
    status: stageResult.status || null,
    startedAt: stageResult.startedAt || null,
    completedAt: stageResult.completedAt || null,
    durationMs: stageResult.durationMs ?? null,
    roundCount: Array.isArray(stageResult.roundResults) ? stageResult.roundResults.length : null,
    finalKeys: stageResult.finalResponseJson && typeof stageResult.finalResponseJson === "object"
      ? Object.keys(stageResult.finalResponseJson).slice(0, 12)
      : []
  });
}

function buildOrchestrationExecutionSummary({
  stageOrder = [],
  stageResults = [],
  orchestrationStartedAtMs,
  orchestrationCompletedAtMs
} = {}) {
  const totalDurationMs = computeDurationMs(orchestrationStartedAtMs, orchestrationCompletedAtMs);
  const slowestStage = stageResults.reduce((selected, current) => {
    if (!current || !Number.isFinite(current.durationMs)) {
      return selected;
    }
    if (!selected || current.durationMs > selected.durationMs) {
      return summarizeStageProgress(current);
    }
    return selected;
  }, null);

  return compactObject({
    startedAt: toIsoString(orchestrationStartedAtMs),
    completedAt: toIsoString(orchestrationCompletedAtMs),
    totalDurationMs,
    totalStageCount: stageOrder.length,
    completedStageCount: stageResults.length,
    pendingStageCount: Math.max(0, stageOrder.length - stageResults.length),
    slowestStage,
    stageTimeline: stageResults.map((item) => summarizeStageProgress(item))
  });
}

function buildProgressSnapshot({
  orchestrationId,
  businessGoal,
  businessGoalSource = null,
  workbenchIntent = null,
  stageOrder = [],
  stageResults = [],
  pipelineSummary = null,
  evidenceWritebackResult = null,
  orchestrationStartedAtMs,
  orchestrationCompletedAtMs = null,
  status,
  currentPhase,
  currentStageId = null,
  failedStageId = null,
  errorMessage = null,
  cycleIndex = null,
  currentRound = null,
  loopDecision = null,
  cyclePlans = [],
  continueUntilBuildable = null,
  maxCycleCount = null,
  embedding = null,
  webSearchBinding = null
} = {}) {
  const latestCyclePlan = Array.isArray(cyclePlans) && cyclePlans.length > 0
    ? cyclePlans[cyclePlans.length - 1]
    : null;
  return compactObject({
    schemaVersion: "tad_os_workbench_hermes_orchestration_progress_v1",
    orchestrationId,
    status,
    businessGoal: normalizeText(businessGoal) || null,
    businessGoalSource: normalizeText(businessGoalSource) || null,
    workbenchIntent: summarizeWorkbenchIntent(workbenchIntent),
    stageOrder,
    currentPhase,
    currentStageId,
    failedStageId,
    errorMessage,
    cycleIndex,
    currentRound,
    loopDecision,
    latestCyclePlan: latestCyclePlan
      ? compactObject({
        cycleIndex: latestCyclePlan.cycleIndex ?? null,
        stageOrder: Array.isArray(latestCyclePlan.stageOrder) ? latestCyclePlan.stageOrder : null,
        executionSteering: latestCyclePlan.executionSteering || null,
        progressSignals: Array.isArray(latestCyclePlan.progressSignals) ? latestCyclePlan.progressSignals : null,
        progressScore: normalizeOptionalScore(latestCyclePlan.progressScore),
        progressClass: normalizeText(latestCyclePlan.progressClass) || null,
        noProgressCycleStreak: latestCyclePlan.noProgressCycleStreak ?? null,
        loopDecision: latestCyclePlan.loopDecision || null,
        postCycleSnapshot: latestCyclePlan.postCycleSnapshot || null
      })
      : null,
    continueUntilBuildable,
    maxCycleCount,
    embedding: summarizeEmbeddingOptions(embedding),
    webSearchBinding,
    pipelineSummary: pipelineSummary || null,
    evidenceWritebackSummary: evidenceWritebackResult?.writebackSummary || null,
    executionSummary: buildOrchestrationExecutionSummary({
      stageOrder,
      stageResults,
      orchestrationStartedAtMs,
      orchestrationCompletedAtMs: orchestrationCompletedAtMs || Date.now()
    })
  });
}

function buildStageSteeredWorkbenchIntent(baseIntent = null, executionSteering = null, stageId = "") {
  const normalizedStageId = normalizeText(stageId);
  if (!baseIntent || typeof baseIntent !== "object" || !executionSteering || typeof executionSteering !== "object") {
    return baseIntent || null;
  }
  const nextActionBias = normalizeText(executionSteering.nextActionBias);
  const reviewFocus = Array.isArray(baseIntent.reviewFocus) ? [...baseIntent.reviewFocus] : [];
  const steeringReviewFocus = Array.isArray(executionSteering.reviewFocus)
    ? executionSteering.reviewFocus.map((item) => normalizeText(item)).filter(Boolean)
    : [];
  const shouldApplyBias = (
    (normalizedStageId === "evidence_collect" || normalizedStageId === "evidence_resolve")
    && nextActionBias === "evidence_first"
  ) || (
    normalizedStageId === "conflict_review"
    && nextActionBias === "conflict_first"
  ) || (
    normalizedStageId === "pack_synthesize"
    && nextActionBias === "synthesize_when_ready"
  );
  return compactObject({
    ...baseIntent,
    nextActionBias: shouldApplyBias ? nextActionBias : (baseIntent.nextActionBias || null),
    reviewFocus: uniqueNormalizedList([
      ...reviewFocus,
      ...steeringReviewFocus
    ], 6)
  });
}

function tuneWebSearchBindingForExecutionSteering(webSearchBinding = null, executionSteering = null, stageId = "") {
  if (!webSearchBinding || typeof webSearchBinding !== "object" || !executionSteering || typeof executionSteering !== "object") {
    return webSearchBinding || null;
  }
  const normalizedStageId = normalizeText(stageId);
  if (!["evidence_resolve", "conflict_review"].includes(normalizedStageId)) {
    return webSearchBinding;
  }
  const focusMode = normalizeText(executionSteering.focusMode);
  const baseMaxItemsPerRound = toPositiveInteger(webSearchBinding.maxItemsPerRound, 4);
  const baseMaxQueriesPerItem = toPositiveInteger(webSearchBinding.maxQueriesPerItem, 1);
  const baseResultsPerQuery = toPositiveInteger(webSearchBinding.resultsPerQuery, 2);
  const baseMaxFindingsPerItem = toPositiveInteger(webSearchBinding.maxFindingsPerItem, 6);
  const baseMaxQueriesPerRound = toPositiveInteger(
    webSearchBinding.maxQueriesPerRound,
    Math.max(baseMaxItemsPerRound * baseMaxQueriesPerItem, 4)
  );

  let maxItemsPerRound = baseMaxItemsPerRound;
  let maxQueriesPerItem = baseMaxQueriesPerItem;
  let resultsPerQuery = baseResultsPerQuery;
  let maxFindingsPerItem = baseMaxFindingsPerItem;
  let maxQueriesPerRound = baseMaxQueriesPerRound;

  if (normalizedStageId === "evidence_resolve" && focusMode === "research_escalation") {
    maxItemsPerRound = Math.min(6, baseMaxItemsPerRound + 2);
    maxQueriesPerItem = Math.min(3, baseMaxQueriesPerItem + 1);
    resultsPerQuery = Math.min(4, baseResultsPerQuery + 1);
    maxFindingsPerItem = Math.min(10, baseMaxFindingsPerItem + 2);
    maxQueriesPerRound = Math.max(baseMaxQueriesPerRound + 2, maxItemsPerRound * maxQueriesPerItem);
  } else if (normalizedStageId === "evidence_resolve" && focusMode === "research_closeout") {
    maxItemsPerRound = Math.min(baseMaxItemsPerRound, 3);
    maxQueriesPerItem = 1;
    resultsPerQuery = Math.min(baseResultsPerQuery, 2);
    maxFindingsPerItem = Math.min(baseMaxFindingsPerItem, 4);
    maxQueriesPerRound = Math.min(baseMaxQueriesPerRound, Math.max(3, maxItemsPerRound * maxQueriesPerItem));
  } else if (
    (normalizedStageId === "conflict_review" && focusMode === "conflict_convergence")
    || focusMode === "boundary_isolation"
  ) {
    maxItemsPerRound = Math.min(baseMaxItemsPerRound, 2);
    maxQueriesPerItem = 1;
    resultsPerQuery = Math.min(baseResultsPerQuery, 2);
    maxFindingsPerItem = Math.min(baseMaxFindingsPerItem, 4);
    maxQueriesPerRound = Math.min(baseMaxQueriesPerRound, Math.max(2, maxItemsPerRound * maxQueriesPerItem));
  }

  return compactObject({
    ...webSearchBinding,
    maxItemsPerRound,
    maxQueriesPerItem,
    resultsPerQuery,
    maxFindingsPerItem,
    maxQueriesPerRound
  });
}

function normalizeScopedLabels(values = [], maxItems = 8) {
  return uniqueNormalizedList(values, maxItems);
}

function buildStageDynamicContextAssemblyOverride({
  stageId = "",
  executionSteering = null,
  agentTaskWindow = null
} = {}) {
  const normalizedStageId = normalizeText(stageId);
  const focusMode = normalizeText(executionSteering?.focusMode);
  if (!normalizedStageId || !focusMode) {
    return null;
  }

  const roundIndex = Number.isFinite(Number(agentTaskWindow?.roundIndex))
    ? Number(agentTaskWindow.roundIndex)
    : null;
  const dominantRoleHint = normalizeText(agentTaskWindow?.dominantRoleHint) || null;

  let historyCarryMode = null;
  let maxPromptQueueItems = null;
  let maxGovernanceFeedbackItems = null;
  let maxExternalResearchItems = null;
  let maxExternalResearchFindingsPerItem = null;
  let reason = "";
  const appliedScopes = [];

  if (normalizedStageId === "evidence_resolve" && focusMode === "research_escalation") {
    historyCarryMode = roundIndex !== null && roundIndex >= 2 ? "decision_only" : "focused";
    maxPromptQueueItems = 2;
    maxGovernanceFeedbackItems = 1;
    maxExternalResearchItems = dominantRoleHint === "web_evidence_researcher" ? 2 : 1;
    maxExternalResearchFindingsPerItem = 2;
    reason = "补证升级阶段只保留当前批次、最近未解项和少量高权威外部证据。";
    appliedScopes.push(`stage:${normalizedStageId}`, `focus:${focusMode}`);
    if (dominantRoleHint) {
      appliedScopes.push(`role:${dominantRoleHint}`);
    }
  } else if (normalizedStageId === "evidence_resolve" && focusMode === "research_closeout") {
    historyCarryMode = "decision_only";
    maxPromptQueueItems = 2;
    maxGovernanceFeedbackItems = 1;
    maxExternalResearchItems = 1;
    maxExternalResearchFindingsPerItem = 1;
    reason = "补证收尾阶段优先确认已核实结论，不继续扩张外部材料。";
    appliedScopes.push(`stage:${normalizedStageId}`, `focus:${focusMode}`);
  } else if (normalizedStageId === "conflict_review" && focusMode === "conflict_convergence") {
    historyCarryMode = "decision_only";
    maxPromptQueueItems = 2;
    maxGovernanceFeedbackItems = 1;
    maxExternalResearchItems = 1;
    maxExternalResearchFindingsPerItem = 1;
    reason = "冲突收敛阶段只保留冲突裁决所需的关键差异和最新证据。";
    appliedScopes.push(`stage:${normalizedStageId}`, `focus:${focusMode}`);
  } else if (normalizedStageId === "conflict_review" && focusMode === "boundary_isolation") {
    historyCarryMode = "decision_only";
    maxPromptQueueItems = 2;
    maxGovernanceFeedbackItems = 1;
    maxExternalResearchItems = 0;
    maxExternalResearchFindingsPerItem = 0;
    reason = "边界隔离阶段不扩展联网材料，只聚焦边界划分和裁定条件。";
    appliedScopes.push(`stage:${normalizedStageId}`, `focus:${focusMode}`);
  } else if (["pack_synthesize", "cross_review"].includes(normalizedStageId) && focusMode === "finalization") {
    historyCarryMode = "summary_only";
    maxPromptQueueItems = 1;
    maxGovernanceFeedbackItems = 1;
    maxExternalResearchItems = 0;
    maxExternalResearchFindingsPerItem = 0;
    reason = "收尾阶段只保留最终判断、未决项和最小必要证据摘要。";
    appliedScopes.push(`stage:${normalizedStageId}`, `focus:${focusMode}`);
  } else {
    return null;
  }

  return compactObject({
    historyCarryMode,
    maxPromptQueueItems,
    maxGovernanceFeedbackItems,
    maxExternalResearchItems,
    maxExternalResearchFindingsPerItem,
    reason,
    appliedScopes: normalizeScopedLabels(appliedScopes, 6)
  });
}

function buildStageAdaptiveLlmConfig({
  stageId = "",
  llmBinding = null,
  llmStrategy = null,
  executionSteering = null,
  agentTaskWindow = null
} = {}) {
  const normalizedStrategy = normalizeLlmStrategy(llmStrategy, llmBinding);
  const baseBinding = normalizeLlmBinding(llmBinding) || normalizedStrategy?.defaultBinding || null;
  const normalizedStageId = normalizeText(stageId);
  const focusMode = normalizeText(executionSteering?.focusMode);
  const dominantRoleHint = normalizeText(agentTaskWindow?.dominantRoleHint);
  const appliedScopes = [];
  const bindingLayers = [];

  if (baseBinding) {
    bindingLayers.push(baseBinding);
  }
  const stageBinding = normalizedStageId ? normalizeLlmBinding(normalizedStrategy?.stageBindings?.[normalizedStageId]) : null;
  if (stageBinding) {
    bindingLayers.push(stageBinding);
    appliedScopes.push(`stage:${normalizedStageId}`);
  }
  const focusBinding = focusMode ? normalizeLlmBinding(normalizedStrategy?.focusBindings?.[focusMode]) : null;
  if (focusBinding) {
    bindingLayers.push(focusBinding);
    appliedScopes.push(`focus:${focusMode}`);
  }
  const roleBinding = dominantRoleHint ? normalizeLlmBinding(normalizedStrategy?.roleBindings?.[dominantRoleHint]) : null;
  if (roleBinding) {
    bindingLayers.push(roleBinding);
    appliedScopes.push(`role:${dominantRoleHint}`);
  }

  const effectiveBinding = bindingLayers.reduce(
    (accumulator, current) => compactObject({
      ...(accumulator || {}),
      ...(current || {})
    }),
    null
  );

  return {
    llmBinding: effectiveBinding,
    llmStrategy: normalizedStrategy,
    llmBindingAppliedScopes: normalizeScopedLabels(appliedScopes, 6)
  };
}

function buildCycleExecutionSteering({
  cycleIndex = null,
  orchestrationPlan = null,
  previousSnapshot = null,
  noProgressCycleStreak = 0,
  webSearchBinding = null
} = {}) {
  const stageOrder = Array.isArray(orchestrationPlan?.stageOrder) ? orchestrationPlan.stageOrder : [];
  const normalizedNoProgressCycleStreak = Number(noProgressCycleStreak) || 0;
  const pendingResearchQueueCount = Number(previousSnapshot?.pendingResearchQueueCount || previousSnapshot?.pendingResearchItemCount || 0);
  const conflictItemCount = Number(previousSnapshot?.conflictItemCount || 0);
  const boundaryItemCount = Number(previousSnapshot?.boundaryItemCount || 0);
  const queueProgressReadyItemCount = Number(previousSnapshot?.queueProgressReadyItemCount || 0);
  const queueMaxRecentProgressScore = normalizeOptionalScore(previousSnapshot?.queueMaxRecentProgressScore) ?? 0;
  const candidateStalledAutoQueueCount = Number(previousSnapshot?.candidateStalledAutoQueueCount || 0);
  const queueRecentProgressSignals = Array.isArray(previousSnapshot?.queueRecentProgressSignals)
    ? uniqueNormalizedList(previousSnapshot.queueRecentProgressSignals, 8)
    : [];
  const prioritizedCandidateActions = Array.isArray(previousSnapshot?.recommendedCandidateActions)
    ? previousSnapshot.recommendedCandidateActions
      .map((item) => compactObject({
        candidateId: normalizeText(item.candidateId) || null,
        queueItemId: normalizeText(item.queueItemId) || null,
        queueKind: normalizeText(item.queueKind) || null,
        owner: normalizeText(item.owner) || null,
        suggestedActionId: normalizeText(item.suggestedActionId) || null,
        rankOrder: Number.isFinite(Number(item.rankOrder)) ? Number(item.rankOrder) : null,
        rankScore: normalizeOptionalScore(item.rankScore)
      }))
      .filter((item) => item.candidateId || item.queueItemId)
      .slice(0, 5)
    : [];
  const webResearchEnabled = Boolean(webSearchBinding?.provider);

  let focusMode = "balanced";
  let nextActionBias = null;
  let reviewFocus = [];
  let searchBudgetProfile = null;
  let batchBudgetProfile = null;
  let reason = "当前循环没有触发额外执行换挡，沿用平衡策略推进。";

  const hasEvidenceStage = stageOrder.includes("evidence_resolve");
  const hasConflictStage = stageOrder.includes("conflict_review");
  const finalOnlyStageOrder = isFinalOnlyStageOrder(stageOrder);
  const conflictSignalsPresent = queueRecentProgressSignals.some(
    (item) => item.includes("conflict") || item.includes("arbitration")
  );

  if (finalOnlyStageOrder) {
    focusMode = "finalization";
    nextActionBias = "synthesize_when_ready";
    reviewFocus = ["综合", "发布前核查"];
    reason = "当前已经进入最终综合阶段，执行策略转为收敛和最终审查，不再扩散前置探索。";
  } else if (
    hasEvidenceStage
    && webResearchEnabled
    && pendingResearchQueueCount > 0
    && (
      normalizedNoProgressCycleStreak >= 1
      || candidateStalledAutoQueueCount > 0
      || (queueProgressReadyItemCount === 0 && queueMaxRecentProgressScore < 0.55)
    )
  ) {
    focusMode = "research_escalation";
    nextActionBias = "evidence_first";
    reviewFocus = ["证据", "权威来源"];
    searchBudgetProfile = {
      maxItemsPerRoundDelta: 2,
      maxQueriesPerItemDelta: 1,
      resultsPerQueryDelta: 1
    };
    batchBudgetProfile = {
      batchSizeDelta: 1,
      maxRoundsDelta: 1
    };
    reason = "当前仍有待补证据且上一轮净进展偏弱，自动放大补证搜索和自治处理预算，优先打通证据缺口。";
  } else if (
    hasConflictStage
    && conflictItemCount > 0
    && (
      normalizedNoProgressCycleStreak >= 1
      || conflictSignalsPresent
      || queueMaxRecentProgressScore >= 0.72
    )
  ) {
    focusMode = "conflict_convergence";
    nextActionBias = "conflict_first";
    reviewFocus = ["冲突", "裁定"];
    searchBudgetProfile = {
      maxItemsPerRoundCap: 2,
      maxQueriesPerItemCap: 1
    };
    batchBudgetProfile = {
      batchSizeDelta: 1,
      maxRoundsDelta: 0
    };
    reason = "当前循环已经进入冲突收敛区间，执行策略优先把冲突做成可裁定结果，而不是继续泛化补证。";
  } else if (boundaryItemCount > 0) {
    focusMode = "boundary_isolation";
    nextActionBias = "review_first";
    reviewFocus = ["边界", "范围"];
    searchBudgetProfile = {
      maxItemsPerRoundCap: 2,
      maxQueriesPerItemCap: 1
    };
    reason = "当前主要阻塞点是边界和范围歧义，执行策略优先缩小定义口径，避免无效扩搜。";
  } else if (hasEvidenceStage && webResearchEnabled && pendingResearchQueueCount > 0 && queueMaxRecentProgressScore >= 0.72) {
    focusMode = "research_closeout";
    nextActionBias = "evidence_first";
    reviewFocus = ["证据", "收敛"];
    searchBudgetProfile = {
      maxItemsPerRoundCap: 3,
      maxQueriesPerItemCap: 1
    };
    reason = "当前补证已经有明确进展，执行策略转为收敛式补证，避免继续放大查询噪声。";
  }

  return compactObject({
    schemaVersion: "tad_os_frontchain_cycle_execution_steering_v1",
    cycleIndex: Number.isFinite(Number(cycleIndex)) ? Number(cycleIndex) : null,
    focusMode,
    nextActionBias,
    reviewFocus,
    reason,
    noProgressCycleStreak: normalizedNoProgressCycleStreak,
    prioritizedCandidateActions,
    searchBudgetProfile,
    batchBudgetProfile
  });
}

async function persistProgressSnapshot(outputDir, snapshot) {
  const normalizedOutputDir = normalizeOutputDir(outputDir);
  if (!normalizedOutputDir) {
    return null;
  }
  await fs.mkdir(normalizedOutputDir, { recursive: true });
  const progressPath = path.join(normalizedOutputDir, ORCHESTRATION_PROGRESS_FILE_NAME);
  await writeJsonArtifactAtomically(progressPath, snapshot);
  return progressPath;
}

async function persistFailedOrchestrationProgress({
  outputDir,
  orchestrationId,
  businessGoal,
  businessGoalSource = null,
  workbenchIntent = null,
  stageOrder = [],
  stageResults = [],
  pipelineSummary = null,
  evidenceWritebackResult = null,
  orchestrationStartedAtMs,
  currentPhase = "orchestration",
  failedStageId = null,
  error = null,
  cycleIndex = null,
  continueUntilBuildable = null,
  maxCycleCount = null,
  embedding = null,
  webSearchBinding = null
} = {}) {
  return persistProgressSnapshot(outputDir, buildProgressSnapshot({
    orchestrationId,
    businessGoal,
    businessGoalSource,
    workbenchIntent,
    stageOrder,
    stageResults,
    pipelineSummary,
    evidenceWritebackResult,
    orchestrationStartedAtMs,
    orchestrationCompletedAtMs: Date.now(),
    status: "failed",
    currentPhase,
    failedStageId: failedStageId || currentPhase,
    errorMessage: normalizeText(error?.message) || "orchestration_failed",
    cycleIndex,
    continueUntilBuildable,
    maxCycleCount,
    embedding,
    webSearchBinding
  }));
}

async function persistOrchestrationRequest(outputDir, requestArtifact) {
  const normalizedOutputDir = normalizeOutputDir(outputDir);
  if (!normalizedOutputDir) {
    return null;
  }
  await fs.mkdir(normalizedOutputDir, { recursive: true });
  const requestPath = path.join(normalizedOutputDir, ORCHESTRATION_REQUEST_FILE_NAME);
  await writeJsonArtifactAtomically(requestPath, requestArtifact);
  return requestPath;
}

async function writeJsonArtifactAtomically(filePath, payload) {
  const resolvedFilePath = normalizeText(filePath);
  if (!resolvedFilePath) {
    return null;
  }
  const tempFilePath = `${resolvedFilePath}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tempFilePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await fs.rename(tempFilePath, resolvedFilePath);
  return resolvedFilePath;
}

async function readJsonArtifact(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function readJsonLinesArtifact(filePath) {
  try {
    const source = await fs.readFile(filePath, "utf8");
    return source
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch (_error) {
          return null;
        }
      })
      .filter(Boolean);
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function readRequiredJsonArtifact(filePath, missingErrorMessage) {
  const result = await readJsonArtifact(filePath);
  if (!result) {
    throw new Error(missingErrorMessage);
  }
  return result;
}

async function persistStageResult(outputDir, stageResult) {
  const normalizedOutputDir = normalizeOutputDir(outputDir);
  if (!normalizedOutputDir || !stageResult?.stageId) {
    return null;
  }
  await fs.mkdir(normalizedOutputDir, { recursive: true });
  const filePath = getStageResultFilePath(normalizedOutputDir, stageResult.stageId);
  const serializableStageResult = compactObject({
    stageId: stageResult.stageId,
    cycleIndex: Number.isFinite(Number(stageResult.cycleIndex)) ? Number(stageResult.cycleIndex) : null,
    taskType: stageResult.taskType,
    requestSummary: stageResult.requestSummary || null,
    agentResponse: stageResult.agentResponse || null,
    trustControlContract: stageResult.trustControlContract || null,
    finalResponseJson: stageResult.finalResponseJson || null,
    roundResults: Array.isArray(stageResult.roundResults) ? stageResult.roundResults : null,
    status: stageResult.status || null,
    startedAt: stageResult.startedAt || null,
    completedAt: stageResult.completedAt || null,
    durationMs: stageResult.durationMs ?? null
  });
  await writeJsonArtifactAtomically(filePath, serializableStageResult);
  if (Number(stageResult.cycleIndex) > 1) {
    const cycleScopedFilePath = path.join(
      normalizedOutputDir,
      `${STAGE_RESULT_FILE_PREFIX}cycle-${stageResult.cycleIndex}-${stageResult.stageId}.json`
    );
    await writeJsonArtifactAtomically(cycleScopedFilePath, serializableStageResult);
  }
  return filePath;
}

async function persistNamedArtifact(outputDir, fileName, payload) {
  const normalizedOutputDir = normalizeOutputDir(outputDir);
  if (!normalizedOutputDir || !normalizeText(fileName)) {
    return null;
  }
  await fs.mkdir(normalizedOutputDir, { recursive: true });
  const filePath = path.join(normalizedOutputDir, fileName);
  await writeJsonArtifactAtomically(filePath, payload);
  return filePath;
}

function buildOrchestrationRequestArtifact({
  orchestrationId,
  payload = {},
  businessGoal = null,
  businessGoalSource = null,
  workbenchIntent = null,
  stageTimeoutMs,
  stageOrder = [],
  orchestrationPlan = null,
  cycleIndex = null,
  webSearchBinding = null,
  cycleExecutionSteering = null
} = {}) {
  return compactObject({
    schemaVersion: "tad_os_workbench_hermes_orchestration_request_v1",
    orchestrationId,
    cycleIndex,
    businessGoal: normalizeText(businessGoal || payload.businessGoal) || null,
    businessGoalSource: normalizeText(businessGoalSource) || null,
    businessConstraints: normalizeText(workbenchIntent?.businessConstraints || payload.businessConstraints) || null,
    workbenchIntent: summarizeWorkbenchIntent(workbenchIntent || payload.workbenchIntent || null),
    extraInstructions: normalizeText(payload.extraInstructions) || null,
    sourceMode: normalizeText(payload.sourceMode) || null,
    sourceRoot: payload.sourceRoot || null,
    connector: payload.connector || null,
    registryRoot: payload.registryRoot || null,
    outputDir: payload.outputDir || null,
    llmBinding: normalizeLlmBinding(payload.llmBinding || payload.modelConfig || payload.model_config),
    llmStrategy: normalizeLlmStrategy(
      payload.llmStrategy || payload.modelStrategy,
      payload.llmBinding || payload.modelConfig || payload.model_config
    ),
    topK: payload.topK ?? null,
    batchId: payload.batchId || null,
    sourceOptions: payload.sourceOptions || {},
    chunkStrategy: payload.chunkStrategy || {},
    blueprintDirectives: payload.blueprintDirectives || {},
    stageTimeoutMs,
    continueUntilBuildable: payload.continueUntilBuildable === true,
    maxCycleCount: resolveMaxCycleCount(payload),
    embedding: summarizeEmbeddingOptions(payload.embedding),
    webSearchBinding,
    cycleExecutionSteering,
    stageOrder,
    orchestrationPlan
  });
}

function resolveOrchestrationStagesByOrder(stageOrder = []) {
  const stageMap = new Map(getOrchestrationStages().map((item) => [item.stageId, item]));
  return (stageOrder || [])
    .map((stageId) => stageMap.get(stageId))
    .filter(Boolean)
    .map((item) => ({ ...item }));
}

function stageIdAlreadySelected(selectedStageIds = [], stageId) {
  return selectedStageIds.includes(stageId);
}

function addPlannedStage(selectedStageIds = [], stageReasons = {}, stageId, reason) {
  if (!stageId || stageIdAlreadySelected(selectedStageIds, stageId)) {
    return;
  }
  selectedStageIds.push(stageId);
  stageReasons[stageId] = normalizeText(reason) || null;
}

function includesStageSignal(snapshot = null, keyword) {
  const target = normalizeText(keyword);
  if (!target || !snapshot || typeof snapshot !== "object") {
    return false;
  }
  return normalizeText(snapshot.nextStage).includes(target)
    || normalizeText(snapshot.proceedCondition).includes(target)
    || (Array.isArray(snapshot.openRisks) && snapshot.openRisks.some((item) => normalizeText(item).includes(target)));
}

function buildTrustAwareOrchestrationPlan(pipelineSummary = null) {
  const stageTrustSnapshots = pipelineSummary?.stageTrustSnapshots || {};
  const workbenchIntent = pipelineSummary?.workbenchIntent || null;
  const currentTrustStageKey = normalizeText(pipelineSummary?.currentTrustStageKey) || null;
  const currentTrustSnapshot = pipelineSummary?.currentTrustSnapshot || null;
  const knowledgeTrustSnapshot = stageTrustSnapshots.knowledgeBase || null;
  const semanticTrustSnapshot = stageTrustSnapshots.semantic || null;
  const patchTrustSnapshot = stageTrustSnapshots.patch || null;
  const blueprintTrustSnapshot = stageTrustSnapshots.blueprint || null;
  const assetGraphTrustSnapshot = stageTrustSnapshots.assetGraph || null;
  const assetBundleTrustSnapshot = stageTrustSnapshots.assetBundle || null;
  const reviewFocus = Array.isArray(workbenchIntent?.reviewFocus) ? workbenchIntent.reviewFocus : [];
  const nextActionBias = normalizeText(workbenchIntent?.nextActionBias) || null;
  const reviewFocusText = reviewFocus.join("；");
  const biasWantsEvidence = nextActionBias === "evidence_first" || reviewFocusText.includes("证据");
  const biasWantsConflict = nextActionBias === "conflict_first" || reviewFocusText.includes("冲突");
  const biasWantsBoundary = nextActionBias === "boundary_first" || reviewFocusText.includes("边界") || reviewFocusText.includes("范围");
  const biasWantsSynthesis = nextActionBias === "synthesize_when_ready" || reviewFocusText.includes("综合");
  const blueprintGovernanceReadiness = pipelineSummary?.blueprintGovernanceReadiness || null;

  const knowledgeIsolationBlocked = pipelineSummary?.knowledgeIsolationReady === false
    || (
      normalizeText(currentTrustSnapshot?.nextStage) === "dkb_scope_isolation_review"
      && pipelineSummary?.knowledgeIsolationReady !== true
    );
  if (knowledgeIsolationBlocked) {
    return {
      status: "blocked_preflight",
      reason: normalizeText(currentTrustSnapshot?.proceedCondition)
        || "当前资料隔离或范围校验未通过，Hermes 不应继续推进后续审查。",
      currentTrustStageKey,
      currentTrustSnapshot,
      stageOrder: [],
      stages: []
    };
  }

  const selectedStageIds = [];
  const stageReasons = {};
  const needsEvidence = includesStageSignal(currentTrustSnapshot, "evidence")
    || includesStageSignal(knowledgeTrustSnapshot, "evidence")
    || includesStageSignal(semanticTrustSnapshot, "evidence")
    || Number(blueprintGovernanceReadiness?.unresolvedEvidenceCount || 0) > 0
    || Number(blueprintGovernanceReadiness?.partiallyVerifiedCount || 0) > 0
    || biasWantsEvidence;
  const needsConflict = includesStageSignal(currentTrustSnapshot, "conflict")
    || includesStageSignal(semanticTrustSnapshot, "conflict")
    || Number(pipelineSummary?.semanticConflictCount || 0) > 0
    || Number(blueprintGovernanceReadiness?.confirmedConflictCount || 0) > 0
    || biasWantsConflict;
  const needsBoundaryReview = includesStageSignal(currentTrustSnapshot, "boundary")
    || includesStageSignal(currentTrustSnapshot, "human_review")
    || includesStageSignal(knowledgeTrustSnapshot, "boundary")
    || includesStageSignal(semanticTrustSnapshot, "boundary")
    || Number(blueprintGovernanceReadiness?.boundaryConflictCount || 0) > 0
    || Number(blueprintGovernanceReadiness?.humanDecisionCount || 0) > 0
    || biasWantsBoundary;
  const hasSynthesisInputs = Number(pipelineSummary?.patchCandidateChangeCount || 0) > 0
    || normalizeText(pipelineSummary?.blueprintCompilationStatus) === "ready_for_blueprint_compilation"
    || patchTrustSnapshot?.canProceed === true
    || blueprintTrustSnapshot?.canProceed === true
    || assetGraphTrustSnapshot?.canProceed === true
    || assetBundleTrustSnapshot?.trustState === "candidate_only"
    || biasWantsSynthesis;

  if (needsEvidence) {
    addPlannedStage(
      selectedStageIds,
      stageReasons,
      "evidence_collect",
      biasWantsEvidence
        ? "当前意图明确要求优先补证据，所以先把证据缺口任务整理清楚。"
        : "当前可信状态显示仍有证据缺口，需要先把补证据任务整理清楚。"
    );
    addPlannedStage(
      selectedStageIds,
      stageReasons,
      "evidence_resolve",
      biasWantsEvidence
        ? "当前意图明确要求优先补证据，所以继续推进证据核查。"
        : "当前可信状态显示仍需推进补证据与联网核查。"
    );
  }

  if (needsConflict || needsBoundaryReview) {
    addPlannedStage(
      selectedStageIds,
      stageReasons,
      "conflict_review",
      needsConflict
        ? (biasWantsConflict
          ? "当前意图明确要求优先冲突审查，所以先做冲突裁决。"
          : "当前可信状态显示仍有冲突待审，需要优先做冲突裁决。")
        : "当前可信状态显示仍有边界或人工复核问题，需要先澄清适用范围。"
    );
  }

  if (hasSynthesisInputs) {
    addPlannedStage(
      selectedStageIds,
      stageReasons,
      "pack_synthesize",
      biasWantsSynthesis
        ? "当前意图明确要求尽快综合建包，所以先整理成候选包建议，但仍不能越过人工审批。"
        : "当前前置链已经具备候选编译输入，可以整理成候选包建议，但仍不能越过人工审批。"
    );
  }

  if (selectedStageIds.length > 0) {
    addPlannedStage(
      selectedStageIds,
      stageReasons,
      "cross_review",
      "需要对前面阶段的结果做一次交叉复审，给出当前可信结论和下一步建议。"
    );
  }

  const plannedStages = resolveOrchestrationStagesByOrder(selectedStageIds).map((stage) => ({
    ...stage,
    ...(() => {
      const rolePlan = resolveStageRoleExecutionPlan({
        stage,
        pipelineSummary,
        workbenchIntent
      });
      return {
        preferredRoleProfile: rolePlan.profile,
        preferredRoleSource: rolePlan.source,
        preferredRoleReason: rolePlan.reason
      };
    })(),
    planReason: stageReasons[stage.stageId] || null
  }));

  return {
    status: "ready",
    reason: normalizeText(currentTrustSnapshot?.proceedCondition)
      || "当前可信状态允许继续进入 Hermes 编排。",
    currentTrustStageKey,
    currentTrustSnapshot,
    stageOrder: plannedStages.map((item) => item.stageId),
    stages: plannedStages
  };
}

function resolveExecutionHarnessKindFromPayload(payload = {}) {
  return resolveAgentHarnessKind(payload.executionHarnessKind || payload.agentHarness?.kind);
}

function resolveExecutionHarnessClient({
  harnessKind,
  hermesClient = null,
  tadNativeClient = null
} = {}) {
  if (harnessKind === "hermes") {
    if (!hermesClient || typeof hermesClient.run !== "function") {
      throw new Error("missing_hermes_client");
    }
    return hermesClient;
  }
  if (harnessKind === "tad_native") {
    if (!tadNativeClient || typeof tadNativeClient.runTask !== "function") {
      throw new Error("missing_tad_native_client");
    }
    return tadNativeClient;
  }
  throw new Error(`unsupported_agent_harness_kind:${harnessKind}`);
}

function resolveExecutionHarnessStageTimeoutMs(executorClient, payload = {}) {
  const explicitTimeout = Number(payload.orchestrationStageTimeoutMs || payload.stageTimeoutMs);
  if (Number.isFinite(explicitTimeout) && explicitTimeout > 0) {
    return explicitTimeout;
  }
  const envTimeout = Number(process.env.TAD_OS_HERMES_ORCHESTRATION_STAGE_TIMEOUT_MS);
  if (Number.isFinite(envTimeout) && envTimeout > 0) {
    return envTimeout;
  }
  const clientTimeout = Number(executorClient?.getConfig?.()?.timeoutMs);
  if (Number.isFinite(clientTimeout) && clientTimeout > 0) {
    return clientTimeout;
  }
  return 120000;
}

async function runWithTimeout(taskPromise, timeoutMs, timeoutLabel) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return taskPromise;
  }

  let timeoutId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const error = new Error(`orchestration_stage_timeout:${timeoutLabel}:${timeoutMs}`);
      error.statusCode = 504;
      reject(error);
    }, timeoutMs);
  });

  try {
    return await Promise.race([taskPromise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

function uniqueByKey(items = [], keyBuilder) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (!item) {
      continue;
    }
    const key = keyBuilder(item);
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(item);
  }
  return result;
}

function mergeEvidenceResolutionRoundResults(roundResults = [], queueItems = []) {
  const finalJsons = roundResults.map((item) => item.finalResponseJson).filter((item) => item && typeof item === "object");
  const roundCount = new Set(roundResults.map((item) => Number(item.roundIndex)).filter(Number.isFinite)).size || roundResults.length;
  const verifiedFindings = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.verified_findings) ? item.verified_findings : []),
    (item) => JSON.stringify(item)
  );
  const unresolvedGaps = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.unresolved_gaps) ? item.unresolved_gaps : []),
    (item) => JSON.stringify(item)
  );
  const sourceCandidates = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.source_candidates) ? item.source_candidates : []),
    (item) => JSON.stringify(item)
  );
  const followupActions = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.followup_actions) ? item.followup_actions : []),
    (item) => JSON.stringify(item)
  );
  const directConflicts = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.conflict_inputs?.directly_processable_conflicts)
      ? item.conflict_inputs.directly_processable_conflicts
      : []),
    (item) => JSON.stringify(item)
  );
  const pendingHumanConflicts = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.conflict_inputs?.pending_human_review_conflicts)
      ? item.conflict_inputs.pending_human_review_conflicts
      : []),
    (item) => JSON.stringify(item)
  );
  const pendingBoundaryClarification = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.conflict_inputs?.pending_boundary_clarification)
      ? item.conflict_inputs.pending_boundary_clarification
      : []),
    (item) => JSON.stringify(item)
  );

  return {
    resolution_summary: `已完成 ${roundCount} 轮自动证据推进，累计处理 ${queueItems.length} 个候选级任务窗口项。已验证 ${verifiedFindings.length} 条，仍有未解决项需继续推进或等待内部材料。`,
    verified_findings: verifiedFindings,
    unresolved_gaps: unresolvedGaps,
    conflict_inputs: {
      directly_processable_conflicts: directConflicts,
      pending_human_review_conflicts: pendingHumanConflicts,
      pending_boundary_clarification: pendingBoundaryClarification
    },
    source_candidates: sourceCandidates,
    followup_actions: followupActions
  };
}

function mergeConflictReviewRoundResults(roundResults = [], queueItems = []) {
  const finalJsons = roundResults.map((item) => item.finalResponseJson).filter((item) => item && typeof item === "object");
  const roundCount = new Set(roundResults.map((item) => Number(item.roundIndex)).filter(Number.isFinite)).size || roundResults.length;
  const confirmedConflicts = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.confirmed_conflicts) ? item.confirmed_conflicts : []),
    (item) => JSON.stringify(item)
  );
  const falseConflicts = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.false_conflicts) ? item.false_conflicts : []),
    (item) => JSON.stringify(item)
  );
  const boundaryConflicts = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.boundary_conflicts) ? item.boundary_conflicts : []),
    (item) => JSON.stringify(item)
  );
  const arbitrationPlan = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.arbitration_plan) ? item.arbitration_plan : []),
    (item) => JSON.stringify(item)
  );
  const humanDecisionsRequired = uniqueByKey(
    finalJsons.flatMap((item) => Array.isArray(item.human_decisions_required) ? item.human_decisions_required : []),
    (item) => JSON.stringify(item)
  );

  return {
    conflict_summary: `已完成 ${roundCount} 轮自动冲突审查，累计处理 ${queueItems.length} 个冲突候选窗口项。已确认 ${confirmedConflicts.length} 组冲突，仍有部分冲突需要内部材料或人工裁决。`,
    confirmed_conflicts: confirmedConflicts,
    false_conflicts: falseConflicts,
    boundary_conflicts: boundaryConflicts,
    arbitration_plan: arbitrationPlan,
    human_decisions_required: humanDecisionsRequired
  };
}

function mergeAutonomousStageRoundResults(stageId, roundResults = [], queueItems = []) {
  if (stageId === "evidence_resolve") {
    return mergeEvidenceResolutionRoundResults(roundResults, queueItems);
  }
  if (stageId === "conflict_review") {
    return mergeConflictReviewRoundResults(roundResults, queueItems);
  }
  return roundResults[roundResults.length - 1]?.finalResponseJson || null;
}

function countDistinctAutonomousRounds(roundResults = []) {
  return new Set(roundResults.map((item) => Number(item.roundIndex)).filter(Number.isFinite)).size;
}

function buildPipelineStageResultsFromArtifacts(artifacts = {}) {
  return {
    pdeInputContract: artifacts.pdeInputContract,
    candidate: artifacts.candidate,
    semantic: artifacts.semantic,
    strategy: artifacts.strategy,
    patch: artifacts.patch,
    review: artifacts.review,
    blueprint: artifacts.blueprint,
    assetGraph: artifacts.assetGraph,
    assetBundle: artifacts.assetBundle
  };
}

function buildPipelineResultFromArtifacts(progressSnapshot = null, artifacts = {}) {
  return {
    pipelineSummary: progressSnapshot?.pipelineSummary || null,
    stageResults: buildPipelineStageResultsFromArtifacts(artifacts)
  };
}

function buildKnowledgeBaseResultFromArtifact(knowledgeBase = null) {
  return {
    knowledgeBase,
    knowledgeScope: knowledgeBase?.knowledgeScope || null
  };
}

function buildEvidenceWritebackResultFromArtifact(evidenceWriteback = null) {
  if (!evidenceWriteback) {
    return null;
  }
  return {
    evidenceWriteback,
    writebackSummary: evidenceWriteback.writebackSummary || null,
    registry: null
  };
}

function buildGovernanceClosedLoopResultFromArtifacts(artifacts = {}, fallbackKnowledgeBase = null) {
  if (!artifacts.governanceResolutionZone && !artifacts.postReviewSemantic && !artifacts.postReviewStrategy) {
    return null;
  }
  return {
    knowledgeBase: artifacts.knowledgeBase || fallbackKnowledgeBase || null,
    governanceResolutionZone: artifacts.governanceResolutionZone || null,
    semanticAdvisories: Array.isArray(artifacts.semanticAdvisories) ? artifacts.semanticAdvisories : [],
    postReviewSemantic: artifacts.postReviewSemantic || null,
    postReviewStrategy: artifacts.postReviewStrategy || null,
    postReviewSemanticResult: artifacts.postReviewSemantic
      ? { semanticGrading: artifacts.postReviewSemantic }
      : null,
    postReviewStrategyResult: artifacts.postReviewStrategy
      ? { buildStrategyDraft: artifacts.postReviewStrategy }
      : null
  };
}

async function buildGovernanceClosedLoopResult({
  dkbAgent,
  frontchainAgent,
  pipelineResult,
  businessKnowledgeBaseResult,
  evidenceWritebackResult,
  stageResults,
  outputDir
} = {}) {
  if (!dkbAgent || typeof dkbAgent.buildDkbGovernanceResolutionZone !== "function") {
    return null;
  }
  if (!frontchainAgent) {
    throw new Error("missing_frontchain_agent");
  }
  const evidenceResolution = stageResults.find((item) => item.stageId === "evidence_resolve")?.finalResponseJson || null;
  const conflictReview = stageResults.find((item) => item.stageId === "conflict_review")?.finalResponseJson || null;
  const crossReview = stageResults.find((item) => item.stageId === "cross_review")?.finalResponseJson || null;
  if (!evidenceResolution && !conflictReview && !crossReview) {
    return null;
  }
  const semanticAdvisories = buildSemanticAdvisoriesFromStageResults(stageResults);

  const governanceResolutionResult = await dkbAgent.buildDkbGovernanceResolutionZone({
    knowledgeBase: businessKnowledgeBaseResult.knowledgeBase,
    evidenceWriteback: evidenceWritebackResult?.evidenceWriteback || null,
    evidenceResolution,
    conflictReview,
    crossReview,
    outputDir
  });

  const postReviewSemanticResult = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: pipelineResult.stageResults.candidate?.candidatePool || null,
    governanceResolutionZone: governanceResolutionResult.governanceResolutionZone,
    semanticAdvisories
  });
  const postReviewStrategyResult = await frontchainAgent.buildPdeBuildStrategyDraft({
    semanticGrading: postReviewSemanticResult.semanticGrading,
    pdeInputContract: pipelineResult.stageResults.pdeInputContract || null
  });

  await persistNamedArtifact(
    outputDir,
    ORCHESTRATION_ARTIFACT_FILE_NAMES.semanticAdvisories,
    semanticAdvisories
  );
  await persistNamedArtifact(
    outputDir,
    ORCHESTRATION_ARTIFACT_FILE_NAMES.postReviewSemantic,
    postReviewSemanticResult.semanticGrading
  );
  await persistNamedArtifact(
    outputDir,
    ORCHESTRATION_ARTIFACT_FILE_NAMES.postReviewStrategy,
    postReviewStrategyResult.buildStrategyDraft
  );

  return {
    knowledgeBase: governanceResolutionResult.knowledgeBase,
    governanceResolutionZone: governanceResolutionResult.governanceResolutionZone,
    semanticAdvisories,
    postReviewSemantic: postReviewSemanticResult.semanticGrading,
    postReviewStrategy: postReviewStrategyResult.buildStrategyDraft,
    postReviewSemanticResult,
    postReviewStrategyResult
  };
}

async function rebuildPipelineFromGovernanceClosedLoop({
  dkbAgent,
  frontchainAgent,
  payload,
  pipelineResult,
  businessKnowledgeBaseResult,
  governanceClosedLoopResult,
  outputDir
} = {}) {
  if (!dkbAgent) {
    throw new Error("missing_dkb_agent");
  }
  if (!frontchainAgent) {
    throw new Error("missing_frontchain_agent");
  }
  if (!governanceClosedLoopResult?.postReviewSemanticResult || !governanceClosedLoopResult?.postReviewStrategyResult) {
    throw new Error("missing_governance_closed_loop_results");
  }

  const candidateResult = pipelineResult.stageResults.candidate;
  const pdeInputContract = pipelineResult.stageResults.pdeInputContract || null;
  const semanticResult = governanceClosedLoopResult.postReviewSemanticResult;
  const strategyResult = governanceClosedLoopResult.postReviewStrategyResult;
  const patchResult = await frontchainAgent.buildDpfPackPatchCandidate({
    buildStrategyDraft: strategyResult.buildStrategyDraft,
    outputDir
  });
  const reviewResult = await frontchainAgent.buildPackReviewWorkbenchViewModel({
    patchCandidate: patchResult.patchCandidate,
    buildStrategyDraft: strategyResult.buildStrategyDraft,
    outputDir
  });
  const blueprintResult = await frontchainAgent.buildDpaPackBlueprintCandidate({
    patchCandidate: patchResult.patchCandidate,
    candidatePool: candidateResult?.candidatePool || null,
    outputDir,
    blueprintDirectives: payload.blueprintDirectives || {}
  });
  const graphResult = await frontchainAgent.buildDpaPackAssetGraphCandidate({
    blueprintCandidate: blueprintResult.blueprintCandidate,
    outputDir
  });
  const bundleResult = await frontchainAgent.buildDpaPackAssetBundleCandidate({
    blueprintCandidate: blueprintResult.blueprintCandidate,
    assetGraphCandidate: graphResult.assetGraphCandidate,
    outputDir
  });
  const stageAwareIntent = resolveWorkbenchIntent({
    ...payload,
    forceRefreshIntent: true,
    pdeInputContract,
    sourceCandidatePool: candidateResult,
    knowledgeBase: businessKnowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticResult,
    buildStrategy: strategyResult,
    packPatch: patchResult,
    reviewWorkbench: reviewResult,
    blueprintCandidate: blueprintResult,
    assetGraphCandidate: graphResult,
    assetBundleCandidate: bundleResult
  }, "pack_bootstrap");
  const stageAwarePayload = {
    ...payload,
    businessGoal: stageAwareIntent.businessGoal || payload.businessGoal || null,
    businessConstraints: stageAwareIntent.businessConstraints || payload.businessConstraints || "",
    businessGoalResolution: stageAwareIntent.businessGoalResolution,
    workbenchIntent: stageAwareIntent
  };

  return {
    schemaVersion: "tad_os_workbench_pack_bootstrap_pipeline_v1",
    ok: true,
    pipelineSummary: buildPipelineSummary({
      payload: stageAwarePayload,
      pdeInputContract,
      candidateResult,
      knowledgeBaseResult: businessKnowledgeBaseResult,
      semanticResult,
      strategyResult,
      patchResult,
      reviewResult,
      blueprintResult,
      graphResult,
      bundleResult
    }),
    stageResults: {
      pdeInputContract,
      candidate: candidateResult,
      knowledgeBase: businessKnowledgeBaseResult,
      semantic: semanticResult,
      strategy: strategyResult,
      patch: patchResult,
      review: reviewResult,
      blueprint: blueprintResult,
      assetGraph: graphResult,
      assetBundle: bundleResult,
      hermes: null
    }
  };
}

function resolveTrustStageRank(stageKey = null) {
  const stageOrder = ["knowledgeBase", "semantic", "strategy", "patch", "blueprint", "assetGraph", "assetBundle"];
  const index = stageOrder.indexOf(normalizeText(stageKey));
  return index >= 0 ? index : -1;
}

function countAutoGovernanceQueueItems(priorityQueue = []) {
  return (Array.isArray(priorityQueue) ? priorityQueue : []).filter((item) => {
    return normalizeText(item.automationDisposition) !== "human_only"
      || item.eligibleForAutonomousLoop === true;
  }).length;
}

function countHumanOnlyQueueItems(queueItems = []) {
  return (Array.isArray(queueItems) ? queueItems : []).filter((item) => {
    return isHumanOnlyAutonomousItem(item);
  }).length;
}

function countPendingResearchQueueItems(queueItems = []) {
  return (Array.isArray(queueItems) ? queueItems : []).filter((item) => {
    return shouldUseWebResearch("evidence_resolve", item) || shouldUseWebResearch("conflict_review", item);
  }).length;
}

function isStalledAutonomousQueueItem(item = {}) {
  if (isHumanOnlyAutonomousItem(item)) {
    return false;
  }
  const carryForwardRoundCount = Math.max(0, Number(item.carryForwardRoundCount || 0));
  if (carryForwardRoundCount < 2) {
    return false;
  }
  const queueKind = normalizeText(item.queueKind);
  const canStillResearch = shouldUseWebResearch("evidence_resolve", item)
    || shouldUseWebResearch("conflict_review", item);
  if (canStillResearch) {
    return false;
  }
  if (queueKind === "evidence_gap_resolution") {
    return Number(item.externalResearchHighAuthorityFindingCount || 0) <= 0;
  }
  return true;
}

function countStalledAutonomousQueueItems(queueItems = []) {
  return (Array.isArray(queueItems) ? queueItems : []).filter((item) => {
    return isStalledAutonomousQueueItem(item);
  }).length;
}

function normalizePriorityRank(value) {
  const match = normalizeText(value).match(/^P(\d+)$/iu);
  if (!match) {
    return 99;
  }
  return Number.parseInt(match[1], 10);
}

function mapQueueKindToSuggestedActionId(queueKind = "") {
  const normalizedQueueKind = normalizeText(queueKind);
  if (normalizedQueueKind === "evidence_gap_resolution") {
    return "resolve_evidence_gaps";
  }
  if (normalizedQueueKind === "conflict_review") {
    return "review_conflicts";
  }
  if (normalizedQueueKind === "boundary_clarification") {
    return "clarify_boundaries";
  }
  return "manual_candidate_triage";
}

function mapQueueKindToSuggestedOwner(item = {}) {
  if (isHumanOnlyAutonomousItem(item)) {
    return "human_review";
  }
  const queueKind = normalizeText(item.queueKind);
  if (queueKind === "evidence_gap_resolution" || queueKind === "conflict_review" || queueKind === "boundary_clarification") {
    return "autonomous_loop";
  }
  return normalizeText(item.nextActionOwner) || "manual_triage";
}

function buildCandidateActionSelectionReason(item = {}, suggestedOwner = "", suggestedActionId = "") {
  const reasons = [];
  const reviewPriorityScore = normalizeOptionalScore(item.reviewPriorityScore);
  const confidenceScore = normalizeOptionalScore(item.confidenceScore);
  const recentProgressScore = normalizeOptionalScore(item.recentProgressScore);
  const carryForwardRoundCount = Math.max(0, Number(item.carryForwardRoundCount || 0));
  const highAuthorityFindingCount = Number(item.externalResearchHighAuthorityFindingCount || 0);
  const queueKind = normalizeText(item.queueKind);

  if (reviewPriorityScore !== null && reviewPriorityScore >= 0.84) {
    reasons.push("优先级高");
  }
  if (confidenceScore !== null && confidenceScore <= 0.42) {
    reasons.push("可信度仍低");
  }
  if (recentProgressScore !== null && recentProgressScore >= 0.62) {
    reasons.push("近期已有净进展");
  }
  if (carryForwardRoundCount >= 2) {
    reasons.push(`已连续回提 ${carryForwardRoundCount} 轮`);
  }
  if (highAuthorityFindingCount > 0) {
    reasons.push(`已拿到 ${highAuthorityFindingCount} 条高权威补证`);
  }
  if (item.publicWebResearchAllowed === true && item.requiresInternalMaterial !== true) {
    reasons.push("可直接联网推进");
  }
  if (item.requiresInternalMaterial === true) {
    reasons.push("依赖内部材料");
  }
  if (queueKind === "boundary_clarification") {
    reasons.push("定义仍需澄清");
  }
  if (queueKind === "conflict_review") {
    reasons.push("存在待裁定分歧");
  }
  if (suggestedOwner === "human_review") {
    reasons.push("更适合人工判断");
  }
  if (suggestedActionId === "manual_candidate_triage" && reasons.length === 0) {
    reasons.push("需要人工判断下一步");
  }
  return reasons.slice(0, 4).join("，");
}

function computeCandidateActionRankScore(item = {}) {
  const reviewPriorityScore = normalizeOptionalScore(item.reviewPriorityScore) ?? 0.5;
  const confidenceScore = normalizeOptionalScore(item.confidenceScore) ?? 0.5;
  const recentProgressScore = normalizeOptionalScore(item.recentProgressScore);
  const carryForwardRoundCount = Math.max(0, Number(item.carryForwardRoundCount || 0));
  const highAuthorityFindingCount = Number(item.externalResearchHighAuthorityFindingCount || 0);
  let score = reviewPriorityScore * 100;
  score += (1 - confidenceScore) * 26;
  score += Math.min(3, carryForwardRoundCount) * 8;
  score += Math.min(2, highAuthorityFindingCount) * 5;
  score += item.publicWebResearchAllowed === true ? 6 : 0;
  score += item.requiresInternalMaterial === true ? 4 : 0;
  score += recentProgressScore !== null ? recentProgressScore * 12 : 0;
  if (isHumanOnlyAutonomousItem(item)) {
    score += 10;
  }
  return Number(score.toFixed(2));
}

function buildRecommendedCandidateActions(queueItems = [], maxItems = 5) {
  return compactList(queueItems, Array.isArray(queueItems) ? queueItems.length : 0)
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const suggestedActionId = mapQueueKindToSuggestedActionId(item.queueKind);
      const owner = mapQueueKindToSuggestedOwner(item);
      const priority = normalizeText(item.priority) || mapPriorityFromScore(normalizeOptionalScore(item.reviewPriorityScore));
      const rankScore = computeCandidateActionRankScore(item);
      return compactObject({
        candidateId: normalizeText(item.candidateId) || null,
        queueItemId: normalizeText(item.queueItemId) || null,
        queueKind: normalizeText(item.queueKind) || null,
        title: shortenText(item.statement || item.reason, 48) || null,
        owner,
        priority,
        rankScore,
        suggestedActionId,
        whySelected: buildCandidateActionSelectionReason(item, owner, suggestedActionId),
        reviewPriorityScore: normalizeOptionalScore(item.reviewPriorityScore),
        confidenceScore: normalizeOptionalScore(item.confidenceScore),
        carryForwardRoundCount: Math.max(0, Number(item.carryForwardRoundCount || 0)),
        recentProgressScore: normalizeOptionalScore(item.recentProgressScore),
        publicWebResearchAllowed: item.publicWebResearchAllowed === true,
        requiresInternalMaterial: item.requiresInternalMaterial === true,
        externalResearchHighAuthorityFindingCount: Number.isFinite(Number(item.externalResearchHighAuthorityFindingCount))
          ? Number(item.externalResearchHighAuthorityFindingCount)
          : null
      });
    })
    .sort((left, right) => {
      const priorityDelta = normalizePriorityRank(left.priority) - normalizePriorityRank(right.priority);
      if (priorityDelta !== 0) {
        return priorityDelta;
      }
      const rankScoreDelta = Number(right.rankScore || 0) - Number(left.rankScore || 0);
      if (rankScoreDelta !== 0) {
        return rankScoreDelta;
      }
      return normalizeText(left.queueItemId).localeCompare(normalizeText(right.queueItemId), "zh-CN");
    })
    .slice(0, Math.max(1, Number(maxItems) || 5))
    .map((item, index) => compactObject({
      ...item,
      rankOrder: index + 1
    }));
}

function buildLoopClosureSnapshot({
  pipelineResult,
  evidenceWritebackResult,
  governanceClosedLoopResult,
  orchestrationPlan,
  cycleIndex = null,
  webSearchClient = null
} = {}) {
  const pipelineSummary = pipelineResult?.pipelineSummary || {};
  const trustSnapshot = pipelineSummary.currentTrustSnapshot || null;
  const queueSummary = evidenceWritebackResult?.evidenceWriteback?.candidateTaskQueueSummary || {};
  const candidateTaskQueue = Array.isArray(evidenceWritebackResult?.evidenceWriteback?.candidateTaskQueue)
    ? evidenceWritebackResult.evidenceWriteback.candidateTaskQueue
    : [];
  const externalResearchWriteback = evidenceWritebackResult?.evidenceWriteback?.externalResearchWriteback || null;
  const resolutionSummary = governanceClosedLoopResult?.governanceResolutionZone?.resolutionSummary || {};
  const priorityQueue = governanceClosedLoopResult?.governanceResolutionZone?.priorityQueue || [];
  const semanticAdvisories = Array.isArray(governanceClosedLoopResult?.semanticAdvisories)
    ? governanceClosedLoopResult.semanticAdvisories
    : [];
  const publicResearchItemCount = Number(queueSummary.publicResearchItemCount || 0);
  const researchedItemCount = Number(queueSummary.researchedItemCount || 0);
  const queueProgressReadyItemCount = Number(queueSummary.progressReadyItemCount || 0);
  const queueMaxRecentProgressScore = normalizeOptionalScore(queueSummary.maxRecentProgressScore);
  const queueRecentProgressSignals = Array.isArray(queueSummary.recentProgressSignals)
    ? uniqueNormalizedList(queueSummary.recentProgressSignals, 12)
    : [];
  const recommendedCandidateActions = buildRecommendedCandidateActions(candidateTaskQueue, 5);
  const blueprintGovernanceReadiness = pipelineSummary?.blueprintGovernanceReadiness || {};
  const assetBundleFinalSynthesisReadiness = pipelineSummary?.assetBundleFinalSynthesisReadiness || {};

  return compactObject({
    cycleIndex: Number.isFinite(Number(cycleIndex)) ? Number(cycleIndex) : null,
    status: normalizeText(orchestrationPlan?.status) || null,
    currentTrustStageKey: normalizeText(pipelineSummary.currentTrustStageKey) || null,
    currentTrustStageRank: resolveTrustStageRank(pipelineSummary.currentTrustStageKey),
    currentTrustState: normalizeText(trustSnapshot?.trustState) || null,
    currentTrustCanProceed: trustSnapshot?.canProceed === true,
    stageOrder: Array.isArray(orchestrationPlan?.stageOrder) ? orchestrationPlan.stageOrder : [],
    evidenceGapItemCount: Number(queueSummary.evidenceGapItemCount || 0),
    conflictItemCount: Number(queueSummary.conflictItemCount || 0),
    boundaryItemCount: Number(queueSummary.boundaryItemCount || 0),
    candidateQueueItemCount: candidateTaskQueue.length,
    candidateAutoQueueCount: countAutoGovernanceQueueItems(candidateTaskQueue),
    candidateStalledAutoQueueCount: countStalledAutonomousQueueItems(candidateTaskQueue),
    candidateHumanOnlyQueueCount: countHumanOnlyQueueItems(candidateTaskQueue),
    publicResearchItemCount,
    researchedItemCount,
    queueProgressReadyItemCount,
    queueMaxRecentProgressScore,
    queueRecentProgressSignals,
    recommendedCandidateActions,
    pendingResearchItemCount: Math.max(0, publicResearchItemCount - researchedItemCount),
    pendingResearchQueueCount: countPendingResearchQueueItems(candidateTaskQueue),
    externalResearchRoundCount: Number(externalResearchWriteback?.roundCount || 0),
    externalResearchFindingCount: Number(externalResearchWriteback?.findingCount || 0),
    externalResearchHighAuthorityFindingCount: Number(externalResearchWriteback?.highAuthorityFindingCount || 0),
    governanceCandidateResolutionCount: Number(resolutionSummary.candidateResolutionCount || 0),
    governanceVerifiedCandidateCount: Number(resolutionSummary.verifiedCandidateCount || 0),
    governanceUnresolvedGapCandidateCount: Number(resolutionSummary.unresolvedGapCandidateCount || 0),
    governanceConfirmedConflictCandidateCount: Number(resolutionSummary.confirmedConflictCandidateCount || 0),
    governanceBoundaryConflictCandidateCount: Number(resolutionSummary.boundaryConflictCandidateCount || 0),
    governanceHumanDecisionCandidateCount: Number(resolutionSummary.humanDecisionCandidateCount || 0),
    governancePriorityQueueCount: Array.isArray(priorityQueue) ? priorityQueue.length : 0,
    governanceAutoQueueCount: countAutoGovernanceQueueItems(priorityQueue),
    governanceFinalRecommendationStatus: normalizeText(resolutionSummary.finalRecommendationStatus) || null,
    semanticAdvisoryCount: semanticAdvisories.length,
    blueprintCompilationStatus: normalizeText(pipelineSummary?.blueprintCompilationStatus) || null,
    blueprintCompilationReady: normalizeText(pipelineSummary?.blueprintCompilationStatus) === "ready_for_blueprint_compilation",
    blueprintCanAutoAdvanceToFinalCompilation:
      blueprintGovernanceReadiness.canAutoAdvanceToFinalCompilation === true,
    blueprintUnresolvedEvidenceCount: Number(blueprintGovernanceReadiness.unresolvedEvidenceCount || 0),
    blueprintPartiallyVerifiedCount: Number(blueprintGovernanceReadiness.partiallyVerifiedCount || 0),
    blueprintConfirmedConflictCount: Number(blueprintGovernanceReadiness.confirmedConflictCount || 0),
    blueprintBoundaryConflictCount: Number(blueprintGovernanceReadiness.boundaryConflictCount || 0),
    blueprintHumanDecisionCount: Number(blueprintGovernanceReadiness.humanDecisionCount || 0),
    bundleFinalSynthesisStatus: normalizeText(assetBundleFinalSynthesisReadiness.status) || null,
    bundlePendingGovernanceGateCount: Number(assetBundleFinalSynthesisReadiness.pendingGovernanceGateCount || 0),
    bundleUnboundBindingCount: Number(assetBundleFinalSynthesisReadiness.unboundBindingCount || 0),
    bundleUnresolvedEvidenceCount: Number(assetBundleFinalSynthesisReadiness.unresolvedEvidenceCount || 0),
    bundlePartiallyVerifiedCount: Number(assetBundleFinalSynthesisReadiness.partiallyVerifiedCount || 0),
    bundleConfirmedConflictCount: Number(assetBundleFinalSynthesisReadiness.confirmedConflictCount || 0),
    bundleBoundaryConflictCount: Number(assetBundleFinalSynthesisReadiness.boundaryConflictCount || 0),
    bundleHumanDecisionCount: Number(assetBundleFinalSynthesisReadiness.humanDecisionCount || 0),
    bundleBlockingReasonCount: Array.isArray(assetBundleFinalSynthesisReadiness.blockingReasons)
      ? assetBundleFinalSynthesisReadiness.blockingReasons.length
      : 0,
    bundleCanEnterFinalSynthesisLoop: assetBundleFinalSynthesisReadiness.canEnterFinalSynthesisLoop === true,
    webResearchEnabled: Boolean(webSearchClient?.summary?.provider)
  });
}

function isBuildableCandidateSnapshot(snapshot = null) {
  if (!snapshot || typeof snapshot !== "object") {
    return false;
  }
  return snapshot.bundleCanEnterFinalSynthesisLoop === true
    && Number(snapshot.evidenceGapItemCount || 0) === 0
    && Number(snapshot.conflictItemCount || 0) === 0
    && Number(snapshot.boundaryItemCount || 0) === 0
    && Number(snapshot.governanceUnresolvedGapCandidateCount || 0) === 0
    && Number(snapshot.governanceConfirmedConflictCandidateCount || 0) === 0
    && Number(snapshot.governanceBoundaryConflictCandidateCount || 0) === 0
    && Number(snapshot.governanceHumanDecisionCandidateCount || 0) === 0
    && Number(snapshot.blueprintUnresolvedEvidenceCount || 0) === 0
    && Number(snapshot.blueprintPartiallyVerifiedCount || 0) === 0
    && Number(snapshot.blueprintConfirmedConflictCount || 0) === 0
    && Number(snapshot.blueprintBoundaryConflictCount || 0) === 0
    && Number(snapshot.blueprintHumanDecisionCount || 0) === 0
    && Number(snapshot.bundlePendingGovernanceGateCount || 0) === 0
    && Number(snapshot.bundleUnboundBindingCount || 0) === 0
    && Number(snapshot.bundleHumanDecisionCount || 0) === 0;
}

function hasHumanGateOnlyRemaining(snapshot = null) {
  if (!snapshot || typeof snapshot !== "object") {
    return false;
  }
  const hasAutoPathRemaining = Number(snapshot.pendingResearchQueueCount || 0) > 0
    || Number(snapshot.governanceAutoQueueCount || 0) > 0
    || Number(snapshot.candidateAutoQueueCount || 0) > 0
    || Number(snapshot.evidenceGapItemCount || 0) > 0
    || Number(snapshot.conflictItemCount || 0) > 0
    || Number(snapshot.boundaryItemCount || 0) > 0
    || Number(snapshot.governanceUnresolvedGapCandidateCount || 0) > 0
    || Number(snapshot.governanceConfirmedConflictCandidateCount || 0) > 0
    || Number(snapshot.governanceBoundaryConflictCandidateCount || 0) > 0
    || Number(snapshot.blueprintUnresolvedEvidenceCount || 0) > 0
    || Number(snapshot.blueprintPartiallyVerifiedCount || 0) > 0
    || Number(snapshot.blueprintConfirmedConflictCount || 0) > 0
    || Number(snapshot.blueprintBoundaryConflictCount || 0) > 0;
  if (hasAutoPathRemaining) {
    return false;
  }
  return Number(snapshot.governanceHumanDecisionCandidateCount || 0) > 0
    || Number(snapshot.blueprintHumanDecisionCount || 0) > 0
    || Number(snapshot.bundleHumanDecisionCount || 0) > 0
    || Number(snapshot.bundlePendingGovernanceGateCount || 0) > 0
    || Number(snapshot.bundleUnboundBindingCount || 0) > 0
    || Number(snapshot.candidateHumanOnlyQueueCount || 0) > 0;
}

function shouldEscalateAutonomousQueueToHuman({
  nextSnapshot = null,
  noProgressCycleStreak = 0
} = {}) {
  if (!nextSnapshot || typeof nextSnapshot !== "object") {
    return null;
  }
  const candidateAutoQueueCount = Number(nextSnapshot.candidateAutoQueueCount || 0);
  const candidateStalledAutoQueueCount = Number(nextSnapshot.candidateStalledAutoQueueCount || 0);
  const candidateHumanOnlyQueueCount = Number(nextSnapshot.candidateHumanOnlyQueueCount || 0);
  const governanceHumanDecisionCandidateCount = Number(nextSnapshot.governanceHumanDecisionCandidateCount || 0);
  const queueMaxRecentProgressScore = normalizeOptionalScore(nextSnapshot.queueMaxRecentProgressScore) ?? 0;
  const queueRecentProgressSignals = Array.isArray(nextSnapshot.queueRecentProgressSignals)
    ? uniqueNormalizedList(nextSnapshot.queueRecentProgressSignals, 12)
    : [];
  const evidenceGapItemCount = Number(nextSnapshot.evidenceGapItemCount || 0);
  const conflictItemCount = Number(nextSnapshot.conflictItemCount || 0);
  const boundaryItemCount = Number(nextSnapshot.boundaryItemCount || 0);
  const unresolvedAutoPressure = evidenceGapItemCount + conflictItemCount + boundaryItemCount;
  const normalizedNoProgressCycleStreak = Number(noProgressCycleStreak) || 0;
  const progressSignalsIndicatePriorWork = queueRecentProgressSignals.some((item) => {
    return item.includes("research")
      || item.includes("evidence")
      || item.includes("conflict")
      || item.includes("boundary")
      || item.includes("arbitration");
  });

  if (candidateHumanOnlyQueueCount > 0 || governanceHumanDecisionCandidateCount > 0) {
    return null;
  }
  const mostlyStalled = candidateStalledAutoQueueCount > 0
    && candidateStalledAutoQueueCount >= candidateAutoQueueCount;
  const weakResidualProgress = queueMaxRecentProgressScore > 0 && queueMaxRecentProgressScore < 0.42;
  const autonomousPathWentCold = candidateAutoQueueCount <= 0 || mostlyStalled;
  if (
    unresolvedAutoPressure > 0
    && autonomousPathWentCold
    && normalizedNoProgressCycleStreak >= 1
    && (weakResidualProgress || progressSignalsIndicatePriorWork)
  ) {
    return {
      escalate: true,
      reason: "autonomous_progress_decay_escalate_human"
    };
  }
  return null;
}

function buildLoopDecisionExplanation({
  reason = "",
  action = "",
  nextSnapshot = null,
  currentPlan = null,
  nextPlan = null,
  noProgressCycleStreak = 0,
  progress = null
} = {}) {
  const normalizedReason = normalizeText(reason) || "unknown";
  const normalizedAction = normalizeText(action) || null;
  const snapshot = nextSnapshot && typeof nextSnapshot === "object" ? nextSnapshot : {};
  const unresolvedCounts = compactObject({
    evidenceGapItemCount: Number(snapshot.evidenceGapItemCount || 0),
    conflictItemCount: Number(snapshot.conflictItemCount || 0),
    boundaryItemCount: Number(snapshot.boundaryItemCount || 0),
    governanceUnresolvedGapCandidateCount: Number(snapshot.governanceUnresolvedGapCandidateCount || 0),
    governanceConfirmedConflictCandidateCount: Number(snapshot.governanceConfirmedConflictCandidateCount || 0),
    governanceBoundaryConflictCandidateCount: Number(snapshot.governanceBoundaryConflictCandidateCount || 0),
    governanceHumanDecisionCandidateCount: Number(snapshot.governanceHumanDecisionCandidateCount || 0),
    bundlePendingGovernanceGateCount: Number(snapshot.bundlePendingGovernanceGateCount || 0),
    bundleUnboundBindingCount: Number(snapshot.bundleUnboundBindingCount || 0)
  });
  const autoCapacity = compactObject({
    candidateAutoQueueCount: Number(snapshot.candidateAutoQueueCount || 0),
    candidateStalledAutoQueueCount: Number(snapshot.candidateStalledAutoQueueCount || 0),
    governanceAutoQueueCount: Number(snapshot.governanceAutoQueueCount || 0),
    pendingResearchQueueCount: Number(snapshot.pendingResearchQueueCount || 0),
    webResearchEnabled: snapshot.webResearchEnabled === true,
    queueMaxRecentProgressScore: normalizeOptionalScore(snapshot.queueMaxRecentProgressScore),
    queueRecentProgressSignals: Array.isArray(snapshot.queueRecentProgressSignals)
      ? uniqueNormalizedList(snapshot.queueRecentProgressSignals, 8)
      : []
  });
  const recommendedCandidateActions = Array.isArray(snapshot.recommendedCandidateActions)
    ? snapshot.recommendedCandidateActions
    : [];
  const nextStageOrder = Array.isArray(nextPlan?.stageOrder)
    ? nextPlan.stageOrder
    : Array.isArray(currentPlan?.stageOrder)
      ? currentPlan.stageOrder
      : [];

  const recommendedNextActions = [];
  const pushRecommendedAction = (actionId, title, owner, priority, rankScore, condition = true) => {
    if (!condition) {
      return;
    }
    recommendedNextActions.push(compactObject({
      actionId: normalizeText(actionId) || null,
      title: normalizeText(title) || null,
      owner: normalizeText(owner) || null,
      priority: normalizeText(priority) || null,
      rankScore: Number.isFinite(Number(rankScore)) ? Number(rankScore) : null
    }));
  };

  const evidencePressure = Number(unresolvedCounts.evidenceGapItemCount || 0)
    + Number(unresolvedCounts.governanceUnresolvedGapCandidateCount || 0);
  const conflictPressure = Number(unresolvedCounts.conflictItemCount || 0)
    + Number(unresolvedCounts.governanceConfirmedConflictCandidateCount || 0);
  const boundaryPressure = Number(unresolvedCounts.boundaryItemCount || 0)
    + Number(unresolvedCounts.governanceBoundaryConflictCandidateCount || 0);
  const humanPressure = Number(unresolvedCounts.governanceHumanDecisionCandidateCount || 0)
    + Number(unresolvedCounts.bundlePendingGovernanceGateCount || 0)
    + Number(unresolvedCounts.bundleUnboundBindingCount || 0);
  const autonomousStrength = (
    Number(autoCapacity.candidateAutoQueueCount || 0)
    + Number(autoCapacity.governanceAutoQueueCount || 0)
    + Number(autoCapacity.pendingResearchQueueCount || 0)
  );
  const weakProgressPenalty = (normalizeOptionalScore(autoCapacity.queueMaxRecentProgressScore) ?? 0) < 0.42 ? 1.5 : 0;

  pushRecommendedAction(
    "resolve_evidence_gaps",
    "优先处理证据缺口",
    "autonomous_loop",
    "P1",
    evidencePressure * 10 + autonomousStrength * 2,
    Number(unresolvedCounts.evidenceGapItemCount || 0) > 0
  );
  pushRecommendedAction(
    "review_conflicts",
    "优先处理冲突裁定",
    "autonomous_loop",
    "P1",
    conflictPressure * 10 + autonomousStrength,
    Number(unresolvedCounts.conflictItemCount || 0) > 0
      || Number(unresolvedCounts.governanceConfirmedConflictCandidateCount || 0) > 0
  );
  pushRecommendedAction(
    "clarify_boundaries",
    "优先澄清适用范围与定义",
    "autonomous_loop",
    "P1",
    boundaryPressure * 11 + autonomousStrength + weakProgressPenalty,
    Number(unresolvedCounts.boundaryItemCount || 0) > 0
      || Number(unresolvedCounts.governanceBoundaryConflictCandidateCount || 0) > 0
  );
  pushRecommendedAction(
    "human_decision_review",
    "转人工确认剩余判断项",
    "human_review",
    "P0",
    humanPressure * 12 + (normalizedReason === "autonomous_progress_decay_escalate_human" ? 8 : 0),
    Number(unresolvedCounts.governanceHumanDecisionCandidateCount || 0) > 0
      || Number(unresolvedCounts.bundlePendingGovernanceGateCount || 0) > 0
      || Number(unresolvedCounts.bundleUnboundBindingCount || 0) > 0
  );
  pushRecommendedAction(
    "candidate_compile",
    "进入候选编译与综合阶段",
    "candidate_compilation",
    "P1",
    normalizedReason === "candidate_buildable_ready" ? 100 : 60,
    normalizedReason === "candidate_buildable_ready" || normalizedReason === "final_only_cycle_completed"
  );

  const explanation = {
    reasonCode: normalizedReason,
    actionOwner: null,
    handoffMode: null,
    summary: "",
    shouldEscalateHuman: false,
    unresolvedCounts,
    autoCapacity,
    nextSuggestedStageOrder: nextStageOrder,
    recommendedNextActions: recommendedNextActions
      .sort((left, right) => {
        const priorityRank = { P0: 0, P1: 1, P2: 2, P3: 3 };
        const leftPriority = priorityRank[normalizeText(left.priority)] ?? 9;
        const rightPriority = priorityRank[normalizeText(right.priority)] ?? 9;
        if (leftPriority !== rightPriority) {
          return leftPriority - rightPriority;
        }
        const scoreDelta = Number(right.rankScore || 0) - Number(left.rankScore || 0);
        if (scoreDelta !== 0) {
          return scoreDelta;
        }
        return normalizeText(left.actionId).localeCompare(normalizeText(right.actionId), "zh-CN");
      })
      .map((item, index) => compactObject({
        actionId: item.actionId,
        title: item.title,
        owner: item.owner,
        priority: item.priority,
        rankScore: item.rankScore,
        rankOrder: index + 1
      })),
    recommendedCandidateActions,
    noProgressCycleStreak: Number(noProgressCycleStreak) || 0,
    progressClass: normalizeText(progress?.progressClass) || null
  };

  if (normalizedReason === "progress_detected") {
    explanation.actionOwner = "autonomous_loop";
    explanation.handoffMode = "autonomous_continue";
    explanation.summary = "当前自动循环仍在产生有效推进，应继续自动处理。";
    return explanation;
  }
  if (normalizedReason === "pending_research_budget") {
    explanation.actionOwner = "autonomous_loop";
    explanation.handoffMode = "autonomous_continue";
    explanation.summary = "当前仍有待补证据可继续自动处理，应优先继续补证。";
    return explanation;
  }
  if (normalizedReason === "pending_governance_auto_queue") {
    explanation.actionOwner = "autonomous_loop";
    explanation.handoffMode = "autonomous_continue";
    explanation.summary = "当前仍有治理自动队列未完成，应继续自动治理。";
    return explanation;
  }
  if (normalizedReason === "pending_candidate_auto_queue") {
    explanation.actionOwner = "autonomous_loop";
    explanation.handoffMode = "autonomous_continue";
    explanation.summary = "当前仍有候选自动队列未完成，应继续自动处理当前候选。";
    return explanation;
  }
  if (normalizedReason === "pending_conflict_queue") {
    explanation.actionOwner = "autonomous_loop";
    explanation.handoffMode = "autonomous_continue";
    explanation.summary = "当前仍有冲突项可自动裁定，应继续自动冲突处理。";
    return explanation;
  }
  if (normalizedReason === "pending_evidence_queue") {
    explanation.actionOwner = "autonomous_loop";
    explanation.handoffMode = "autonomous_continue";
    explanation.summary = "当前仍有证据或范围问题可自动推进，应继续自动处理。";
    return explanation;
  }
  if (normalizedReason === "candidate_buildable_ready") {
    explanation.actionOwner = "candidate_compilation";
    explanation.handoffMode = "candidate_compilation";
    explanation.summary = "当前候选已达到可继续编译状态，可进入下一阶段。";
    return explanation;
  }
  if (normalizedReason === "human_gate_remaining") {
    explanation.actionOwner = "human_review";
    explanation.handoffMode = "human_review";
    explanation.summary = "自动阶段已完成，当前只剩人工确认事项。";
    explanation.shouldEscalateHuman = true;
    return explanation;
  }
  if (normalizedReason === "autonomous_progress_decay_escalate_human") {
    explanation.actionOwner = "human_review";
    explanation.handoffMode = "human_review";
    explanation.summary = "问题仍未解决，但自动推进已经没有继续投入的价值，应转人工确认。";
    explanation.shouldEscalateHuman = true;
    return explanation;
  }
  if (normalizedReason === "autonomous_queue_stalled") {
    explanation.actionOwner = "human_review";
    explanation.handoffMode = "human_review";
    explanation.summary = "自动队列持续卡住，继续自动循环不会带来新结果，应转人工处理。";
    explanation.shouldEscalateHuman = true;
    return explanation;
  }
  if (normalizedReason === "autonomous_queue_exhausted") {
    explanation.actionOwner = normalizedAction === "continue" ? "autonomous_loop" : "manual_triage";
    explanation.handoffMode = normalizedAction === "continue" ? "autonomous_continue" : "manual_triage";
    explanation.summary = "当前没有更多自动处理路径，但系统也没有形成新的自动推进结论。";
    return explanation;
  }
  if (normalizedReason === "max_cycle_reached") {
    explanation.actionOwner = "manual_triage";
    explanation.handoffMode = "manual_triage";
    explanation.summary = "自动循环已到本轮上限，需要人工判断是否继续下一轮。";
    explanation.shouldEscalateHuman = true;
    return explanation;
  }
  if (normalizedReason === "blocked_preflight") {
    explanation.actionOwner = "manual_triage";
    explanation.handoffMode = "manual_triage";
    explanation.summary = "前置检查未通过，当前不能继续自动编排。";
    explanation.shouldEscalateHuman = true;
    return explanation;
  }
  if (normalizedReason === "missing_governance_closed_loop") {
    explanation.actionOwner = "manual_triage";
    explanation.handoffMode = "manual_triage";
    explanation.summary = "治理闭环结果缺失，当前无法继续自动判断。";
    explanation.shouldEscalateHuman = true;
    return explanation;
  }
  if (normalizedReason === "final_only_cycle_completed") {
    explanation.actionOwner = "candidate_compilation";
    explanation.handoffMode = "candidate_compilation";
    explanation.summary = "最终综合轮已经完成，等待后续编译或人工确认。";
    return explanation;
  }

  explanation.actionOwner = normalizedAction === "continue" ? "autonomous_loop" : "manual_triage";
  explanation.handoffMode = normalizedAction === "continue" ? "autonomous_continue" : "manual_triage";
  explanation.summary = "当前循环已完成，但还需要结合未解决问题决定下一步。";
  return explanation;
}

function assessLoopProgress(previousSnapshot = null, nextSnapshot = null) {
  if (!previousSnapshot || !nextSnapshot) {
    return {
      hasProgress: true,
      signals: ["initial_cycle_baseline"],
      score: 1,
      progressClass: "baseline"
    };
  }
  const signals = [];
  let score = 0;
  if (Number(nextSnapshot.currentTrustStageRank || -1) > Number(previousSnapshot.currentTrustStageRank || -1)) {
    signals.push("trust_stage_advanced");
    score += 0.82;
  }
  if (nextSnapshot.currentTrustCanProceed === true && previousSnapshot.currentTrustCanProceed !== true) {
    signals.push("trust_gate_opened");
    score += 0.9;
  }
  if (
    nextSnapshot.currentTrustState === "ready_for_next_stage"
    && previousSnapshot.currentTrustState !== "ready_for_next_stage"
  ) {
    signals.push("trust_state_ready");
    score += 0.76;
  }
  if (Number(nextSnapshot.researchedItemCount || 0) > Number(previousSnapshot.researchedItemCount || 0)) {
    signals.push("research_coverage_expanded");
    score += 0.58;
  }
  if (
    Number(nextSnapshot.externalResearchHighAuthorityFindingCount || 0)
    > Number(previousSnapshot.externalResearchHighAuthorityFindingCount || 0)
  ) {
    signals.push("high_authority_evidence_increased");
    score += 0.88;
  }
  if (
    Number(nextSnapshot.queueProgressReadyItemCount || 0)
    > Number(previousSnapshot.queueProgressReadyItemCount || 0)
  ) {
    signals.push("queue_progress_ready_item_increased");
    score += 0.66;
  }
  if (
    (normalizeOptionalScore(nextSnapshot.queueMaxRecentProgressScore) ?? 0)
    > (normalizeOptionalScore(previousSnapshot.queueMaxRecentProgressScore) ?? 0)
  ) {
    signals.push("queue_progress_score_increased");
    score += Math.max(
      0,
      (normalizeOptionalScore(nextSnapshot.queueMaxRecentProgressScore) ?? 0)
      - (normalizeOptionalScore(previousSnapshot.queueMaxRecentProgressScore) ?? 0)
    );
  }
  if (
    uniqueNormalizedList(nextSnapshot.queueRecentProgressSignals, 12).length
    > uniqueNormalizedList(previousSnapshot.queueRecentProgressSignals, 12).length
  ) {
    signals.push("queue_progress_signal_expanded");
    score += 0.52;
  }
  if (
    Number(nextSnapshot.governanceVerifiedCandidateCount || 0)
    > Number(previousSnapshot.governanceVerifiedCandidateCount || 0)
  ) {
    signals.push("verified_candidate_count_increased");
    score += 0.8;
  }
  if (
    Number(nextSnapshot.governanceUnresolvedGapCandidateCount || 0)
    < Number(previousSnapshot.governanceUnresolvedGapCandidateCount || 0)
  ) {
    signals.push("unresolved_gap_reduced");
    score += 0.74;
  }
  if (
    Number(nextSnapshot.governancePriorityQueueCount || 0)
    < Number(previousSnapshot.governancePriorityQueueCount || 0)
  ) {
    signals.push("governance_queue_shrunk");
    score += 0.48;
  }
  if (
    Number(nextSnapshot.candidateQueueItemCount || 0)
    < Number(previousSnapshot.candidateQueueItemCount || 0)
  ) {
    signals.push("candidate_queue_shrunk");
    score += 0.44;
  }
  if (
    Number(nextSnapshot.candidateAutoQueueCount || 0)
    < Number(previousSnapshot.candidateAutoQueueCount || 0)
  ) {
    signals.push("candidate_auto_queue_shrunk");
    score += 0.42;
  }
  if (
    Number(nextSnapshot.pendingResearchQueueCount || 0)
    < Number(previousSnapshot.pendingResearchQueueCount || 0)
  ) {
    signals.push("pending_research_queue_shrunk");
    score += 0.48;
  }
  if (Number(nextSnapshot.evidenceGapItemCount || 0) < Number(previousSnapshot.evidenceGapItemCount || 0)) {
    signals.push("evidence_gap_queue_shrunk");
    score += 0.52;
  }
  if (Number(nextSnapshot.conflictItemCount || 0) < Number(previousSnapshot.conflictItemCount || 0)) {
    signals.push("conflict_queue_shrunk");
    score += 0.52;
  }
  if (
    Number(nextSnapshot.blueprintUnresolvedEvidenceCount || 0)
    < Number(previousSnapshot.blueprintUnresolvedEvidenceCount || 0)
  ) {
    signals.push("blueprint_evidence_blocker_reduced");
    score += 0.72;
  }
  if (
    Number(nextSnapshot.blueprintConfirmedConflictCount || 0)
    < Number(previousSnapshot.blueprintConfirmedConflictCount || 0)
  ) {
    signals.push("blueprint_conflict_blocker_reduced");
    score += 0.72;
  }
  if (
    Number(nextSnapshot.blueprintBoundaryConflictCount || 0)
    < Number(previousSnapshot.blueprintBoundaryConflictCount || 0)
  ) {
    signals.push("blueprint_boundary_blocker_reduced");
    score += 0.68;
  }
  if (
    Number(nextSnapshot.blueprintHumanDecisionCount || 0)
    < Number(previousSnapshot.blueprintHumanDecisionCount || 0)
  ) {
    signals.push("blueprint_human_decision_reduced");
    score += 0.64;
  }
  if (
    nextSnapshot.blueprintCompilationReady === true
    && previousSnapshot.blueprintCompilationReady !== true
  ) {
    signals.push("blueprint_compilation_gate_opened");
    score += 0.92;
  }
  if (
    nextSnapshot.blueprintCanAutoAdvanceToFinalCompilation === true
    && previousSnapshot.blueprintCanAutoAdvanceToFinalCompilation !== true
  ) {
    signals.push("blueprint_final_compilation_gate_opened");
    score += 0.96;
  }
  if (
    Number(nextSnapshot.bundlePendingGovernanceGateCount || 0)
    < Number(previousSnapshot.bundlePendingGovernanceGateCount || 0)
  ) {
    signals.push("bundle_governance_gate_reduced");
    score += 0.72;
  }
  if (
    Number(nextSnapshot.bundleUnboundBindingCount || 0)
    < Number(previousSnapshot.bundleUnboundBindingCount || 0)
  ) {
    signals.push("bundle_binding_blocker_reduced");
    score += 0.72;
  }
  if (
    Number(nextSnapshot.bundleBlockingReasonCount || 0)
    < Number(previousSnapshot.bundleBlockingReasonCount || 0)
  ) {
    signals.push("bundle_blocking_reason_reduced");
    score += 0.58;
  }
  if (
    nextSnapshot.bundleCanEnterFinalSynthesisLoop === true
    && previousSnapshot.bundleCanEnterFinalSynthesisLoop !== true
  ) {
    signals.push("bundle_final_synthesis_gate_opened");
    score += 1;
  }
  if (
    !isFinalOnlyStageOrder(previousSnapshot.stageOrder)
    && isFinalOnlyStageOrder(nextSnapshot.stageOrder)
    && (nextSnapshot.currentTrustCanProceed === true || nextSnapshot.currentTrustState === "ready_for_next_stage")
  ) {
    signals.push("shifted_to_final_only_cycle");
    score += 0.62;
  }

  const normalizedScore = Number(Math.max(0, Math.min(1, score)).toFixed(4));
  const progressClass = normalizedScore >= 0.85
    ? "strong"
    : normalizedScore >= 0.55
      ? "meaningful"
      : normalizedScore > 0
        ? "light"
        : "none";

  return {
    hasProgress: signals.length > 0,
    signals,
    score: normalizedScore,
    progressClass
  };
}

function decideNextLoopAction({
  continueUntilBuildable = false,
  currentCycleIndex = 1,
  maxCycleCount = 1,
  noProgressCycleStreak = 0,
  currentPlan = null,
  nextPlan = null,
  previousSnapshot = null,
  nextSnapshot = null,
  hasGovernanceClosedLoop = false
} = {}) {
  if (!continueUntilBuildable) {
    return { action: "stop", reason: "single_cycle_mode", status: "completed" };
  }
  if (!hasGovernanceClosedLoop) {
    return { action: "stop", reason: "missing_governance_closed_loop", status: "completed" };
  }

  const progress = assessLoopProgress(previousSnapshot, nextSnapshot);
  if (isBuildableCandidateSnapshot(nextSnapshot)) {
    return {
      action: "stop",
      reason: "candidate_buildable_ready",
      status: "completed",
      progressSignals: progress.signals,
      progressScore: progress.score,
      progressClass: progress.progressClass,
      explanation: buildLoopDecisionExplanation({
        reason: "candidate_buildable_ready",
        action: "stop",
        nextSnapshot,
        currentPlan,
        nextPlan,
        noProgressCycleStreak,
        progress
      })
    };
  }
  if (hasHumanGateOnlyRemaining(nextSnapshot)) {
    return {
      action: "stop",
      reason: "human_gate_remaining",
      status: "completed",
      progressSignals: progress.signals,
      progressScore: progress.score,
      progressClass: progress.progressClass,
      explanation: buildLoopDecisionExplanation({
        reason: "human_gate_remaining",
        action: "stop",
        nextSnapshot,
        currentPlan,
        nextPlan,
        noProgressCycleStreak,
        progress
      })
    };
  }
  if (currentCycleIndex >= maxCycleCount) {
    return {
      action: "stop",
      reason: "max_cycle_reached",
      status: "completed",
      progressSignals: progress.signals,
      progressScore: progress.score,
      progressClass: progress.progressClass,
      explanation: buildLoopDecisionExplanation({
        reason: "max_cycle_reached",
        action: "stop",
        nextSnapshot,
        currentPlan,
        nextPlan,
        noProgressCycleStreak,
        progress
      })
    };
  }
  if (!nextPlan || nextPlan.status !== "ready" || !Array.isArray(nextPlan.stageOrder) || nextPlan.stageOrder.length === 0) {
    return {
      action: "stop",
      reason: nextPlan?.status === "blocked_preflight" ? "next_cycle_blocked_preflight" : "no_actionable_next_cycle",
      status: "completed"
    };
  }

  if (progress.hasProgress) {
    return {
      action: "continue",
      reason: "progress_detected",
      status: "running",
      progressSignals: progress.signals,
      progressScore: progress.score,
      progressClass: progress.progressClass,
      explanation: buildLoopDecisionExplanation({
        reason: "progress_detected",
        action: "continue",
        nextSnapshot,
        currentPlan,
        nextPlan,
        noProgressCycleStreak,
        progress
      })
    };
  }

  const pendingResearchItemCount = Number(
    nextSnapshot?.pendingResearchQueueCount
    || nextSnapshot?.pendingResearchItemCount
    || 0
  );
  const autoGovernanceQueueCount = Number(nextSnapshot?.governanceAutoQueueCount || 0);
  const candidateAutoQueueCount = Number(nextSnapshot?.candidateAutoQueueCount || 0);
  const candidateStalledAutoQueueCount = Number(nextSnapshot?.candidateStalledAutoQueueCount || 0);
  const candidateHumanOnlyQueueCount = Number(nextSnapshot?.candidateHumanOnlyQueueCount || 0);
  const evidenceGapItemCount = Number(nextSnapshot?.evidenceGapItemCount || 0);
  const conflictItemCount = Number(nextSnapshot?.conflictItemCount || 0);
  const boundaryItemCount = Number(nextSnapshot?.boundaryItemCount || 0);
  const canStillAutoResearch = nextSnapshot?.webResearchEnabled === true && pendingResearchItemCount > 0;
  const governanceHumanDecisionCandidateCount = Number(nextSnapshot?.governanceHumanDecisionCandidateCount || 0);
  const stageOrder = Array.isArray(nextPlan?.stageOrder) ? nextPlan.stageOrder : [];
  const hasEvidenceStage = stageOrder.includes("evidence_resolve");
  const hasConflictStage = stageOrder.includes("conflict_review");
  const hasPendingEvidenceQueue = hasEvidenceStage && (evidenceGapItemCount > 0 || boundaryItemCount > 0);
  const hasPendingConflictQueue = hasConflictStage && conflictItemCount > 0;
  const autonomousQueueFullyStalled = currentCycleIndex >= 2
    && candidateAutoQueueCount > 0
    && autoGovernanceQueueCount === 0
    && !canStillAutoResearch
    && (
      candidateStalledAutoQueueCount >= candidateAutoQueueCount
      || noProgressCycleStreak >= 2
    );
  if (
    governanceHumanDecisionCandidateCount > 0
    && autoGovernanceQueueCount === 0
  ) {
    return {
      action: "stop",
      reason: "human_gate_remaining",
      status: "completed",
      progressSignals: progress.signals,
      progressScore: progress.score,
      progressClass: progress.progressClass,
      explanation: buildLoopDecisionExplanation({
        reason: "human_gate_remaining",
        action: "stop",
        nextSnapshot,
        currentPlan,
        nextPlan,
        noProgressCycleStreak,
        progress
      })
    };
  }
  const humanEscalationDecision = shouldEscalateAutonomousQueueToHuman({
    nextSnapshot,
    noProgressCycleStreak
  });
  if (humanEscalationDecision?.escalate === true) {
    return {
      action: "stop",
      reason: humanEscalationDecision.reason,
      status: "completed",
      progressSignals: progress.signals,
      progressScore: progress.score,
      progressClass: progress.progressClass,
      explanation: buildLoopDecisionExplanation({
        reason: humanEscalationDecision.reason,
        action: "stop",
        nextSnapshot,
        currentPlan,
        nextPlan,
        noProgressCycleStreak,
        progress
      })
    };
  }
  if (autonomousQueueFullyStalled) {
    return {
      action: "stop",
      reason: "autonomous_queue_stalled",
      status: "completed",
      progressSignals: progress.signals,
      progressScore: progress.score,
      progressClass: progress.progressClass,
      explanation: buildLoopDecisionExplanation({
        reason: "autonomous_queue_stalled",
        action: "stop",
        nextSnapshot,
        currentPlan,
        nextPlan,
        noProgressCycleStreak,
        progress
      })
    };
  }
  if (
    currentCycleIndex < maxCycleCount
    && (
      canStillAutoResearch
      || autoGovernanceQueueCount > 0
      || candidateAutoQueueCount > 0
      || hasPendingEvidenceQueue
      || hasPendingConflictQueue
    )
  ) {
    return {
      action: "continue",
      reason: canStillAutoResearch
        ? "pending_research_budget"
        : autoGovernanceQueueCount > 0
          ? "pending_governance_auto_queue"
          : candidateAutoQueueCount > 0
            ? "pending_candidate_auto_queue"
          : hasPendingConflictQueue
            ? "pending_conflict_queue"
            : "pending_evidence_queue",
      status: "running",
      progressSignals: progress.signals,
      progressScore: progress.score,
      progressClass: progress.progressClass,
      explanation: buildLoopDecisionExplanation({
        reason: canStillAutoResearch
          ? "pending_research_budget"
          : autoGovernanceQueueCount > 0
            ? "pending_governance_auto_queue"
            : candidateAutoQueueCount > 0
              ? "pending_candidate_auto_queue"
              : hasPendingConflictQueue
                ? "pending_conflict_queue"
                : "pending_evidence_queue",
        action: "continue",
        nextSnapshot,
        currentPlan,
        nextPlan,
        noProgressCycleStreak,
        progress
      })
    };
  }

  if (
    isFinalOnlyStageOrder(currentPlan?.stageOrder || [])
    && isFinalOnlyStageOrder(nextPlan?.stageOrder || [])
  ) {
    return { action: "stop", reason: "final_only_cycle_completed", status: "completed" };
  }

  if (
    candidateHumanOnlyQueueCount > 0
    || governanceHumanDecisionCandidateCount > 0
  ) {
    return {
      action: "stop",
      reason: "human_gate_remaining",
      status: "completed",
      progressSignals: progress.signals,
      progressScore: progress.score,
      progressClass: progress.progressClass,
      explanation: buildLoopDecisionExplanation({
        reason: "human_gate_remaining",
        action: "stop",
        nextSnapshot,
        currentPlan,
        nextPlan,
        noProgressCycleStreak,
        progress
      })
    };
  }

  return {
    action: "stop",
    reason: "autonomous_queue_exhausted",
    status: "completed",
    progressSignals: progress.signals,
    progressScore: progress.score,
    progressClass: progress.progressClass,
    explanation: buildLoopDecisionExplanation({
      reason: "autonomous_queue_exhausted",
      action: "stop",
      nextSnapshot,
      currentPlan,
      nextPlan,
      noProgressCycleStreak,
      progress
    })
  };
}

function buildOrchestrationResponse({
  orchestrationId,
  businessGoal,
  businessGoalSource = null,
  workbenchIntent = null,
  businessKnowledgeBaseResult,
  evidenceWritebackResult,
  pipelineResult,
  governanceClosedLoopResult = null,
  stageResults,
  stageOrder,
  orchestrationPlan = null,
  progressArtifactPath,
  orchestrationStartedAtMs,
  orchestrationCompletedAtMs,
  resumeSummary = null,
  orchestrationStatus = "completed",
  cyclePlans = [],
  loopOutcome = null,
  continueUntilBuildable = false,
  maxCycleCount = 1,
  embedding = null,
  webSearchBinding = null
} = {}) {
  const finalStage = stageResults[stageResults.length - 1] || null;
  return {
    schemaVersion: "tad_os_workbench_hermes_pack_orchestration_v1",
    ok: true,
    orchestrationStatus,
    orchestrationId,
    businessGoal,
    businessGoalSource,
    workbenchIntent: summarizeWorkbenchIntent(workbenchIntent),
    businessKnowledgeBase: governanceClosedLoopResult?.knowledgeBase || businessKnowledgeBaseResult.knowledgeBase,
    evidenceWriteback: evidenceWritebackResult?.evidenceWriteback || null,
    pipelineSummary: pipelineResult.pipelineSummary,
    governanceClosedLoop: governanceClosedLoopResult
      ? {
        knowledgeBase: governanceClosedLoopResult.knowledgeBase,
        governanceResolutionZone: governanceClosedLoopResult.governanceResolutionZone,
        semanticAdvisories: governanceClosedLoopResult.semanticAdvisories || [],
        postReviewSemantic: governanceClosedLoopResult.postReviewSemantic,
        postReviewStrategy: governanceClosedLoopResult.postReviewStrategy,
        summary: compactObject({
          candidateResolutionCount: governanceClosedLoopResult.governanceResolutionZone?.resolutionSummary?.candidateResolutionCount ?? null,
          verifiedCandidateCount: governanceClosedLoopResult.governanceResolutionZone?.resolutionSummary?.verifiedCandidateCount ?? null,
          unresolvedGapCandidateCount: governanceClosedLoopResult.governanceResolutionZone?.resolutionSummary?.unresolvedGapCandidateCount ?? null,
          finalRecommendationStatus: normalizeText(
            governanceClosedLoopResult.governanceResolutionZone?.resolutionSummary?.finalRecommendationStatus
          ) || null,
          semanticAdvisoryCount: Array.isArray(governanceClosedLoopResult.semanticAdvisories)
            ? governanceClosedLoopResult.semanticAdvisories.length
            : 0,
          refreshedReadyForPdeReviewCount: governanceClosedLoopResult.postReviewSemantic?.gradingSummary?.readyForPdeReviewCount ?? null
        })
      }
      : null,
    stageResults: {
      pdeInputContract: pipelineResult.stageResults.pdeInputContract,
      candidate: pipelineResult.stageResults.candidate,
      semantic: pipelineResult.stageResults.semantic,
      strategy: pipelineResult.stageResults.strategy,
      patch: pipelineResult.stageResults.patch,
      review: pipelineResult.stageResults.review,
      blueprint: pipelineResult.stageResults.blueprint,
      assetGraph: pipelineResult.stageResults.assetGraph,
      assetBundle: pipelineResult.stageResults.assetBundle,
      knowledgeBase: businessKnowledgeBaseResult,
      evidenceWriteback: evidenceWritebackResult,
      governanceClosedLoop: governanceClosedLoopResult,
      orchestration: stageResults
    },
    progressArtifactPath,
    resumeSummary,
    orchestrationSummary: compactObject({
      status: orchestrationStatus,
      cycleCount: cyclePlans.length || 1,
      cyclePlans,
      loopOutcome,
      continueUntilBuildable,
      maxCycleCount,
      embedding: summarizeEmbeddingOptions(embedding),
      webSearchBinding,
      stageOrder,
      orchestrationPlan,
      completedStageCount: stageResults.length,
      pendingStageCount: Math.max(0, stageOrder.length - stageResults.length),
      pipelineCurrentTrustStageKey: pipelineResult.pipelineSummary?.currentTrustStageKey || null,
      pipelineCurrentTrustSnapshot: pipelineResult.pipelineSummary?.currentTrustSnapshot || null,
      pipelineStageTrustSnapshots: pipelineResult.pipelineSummary?.stageTrustSnapshots || null,
      pipelineLatestTrustLayerStageKey: pipelineResult.pipelineSummary?.latestTrustLayerStageKey || null,
      pipelineLatestTrustLayerSummary: pipelineResult.pipelineSummary?.latestTrustLayerSummary || null,
      pipelineStageTrustLayerSummaries: pipelineResult.pipelineSummary?.stageTrustLayerSummaries || null,
      profileOrder: stageResults.map((item) => item.requestSummary?.profile || null).filter(Boolean),
      llmStrategy: stageResults[0]?.requestSummary?.llmStrategy || null,
      trustControlContracts: stageResults.map((item) => compactObject({
        stageId: item.stageId || null,
        profile: item.requestSummary?.profile || null,
        trustControlContract: item.trustControlContract || null
      })),
      stageModelBindings: stageResults.map((item) => compactObject({
        stageId: item.stageId || null,
        profile: item.requestSummary?.profile || null,
        llmBinding: item.requestSummary?.llmBinding || null,
        llmBindingAppliedScopes: item.requestSummary?.llmBindingAppliedScopes || null
      })),
      executionSummary: buildOrchestrationExecutionSummary({
        stageOrder,
        stageResults,
        orchestrationStartedAtMs,
        orchestrationCompletedAtMs
      }),
      finalRecommendation: finalStage?.finalResponseJson || null,
      evidenceWritebackItemCount: evidenceWritebackResult?.writebackSummary?.itemCount ?? null
    })
  };
}

async function runOrchestrationStageSequence({
  dkbAgent,
  tadNativeClient,
  hermesClient,
  payload,
  stageTimeoutMs,
  orchestrationId,
  outputDir,
  businessGoal,
  businessKnowledgeBaseResult,
  pipelineResult,
  stageResults,
  evidenceWritebackResult,
  startStageIndex,
  orchestrationStartedAtMs,
  orchestrationStages = getOrchestrationStages(),
  cycleIndex = 1,
  continueUntilBuildable = false,
  maxCycleCount = 1,
  webSearchClient = null,
  cycleExecutionSteering = null
} = {}) {
  const agentHarnessAdapter = createAgentHarnessAdapter({
    harnessKind: resolveExecutionHarnessKindFromPayload(payload),
    tadNativeClient,
    hermesClient
  });
  let progressArtifactPath = await persistProgressSnapshot(outputDir, buildProgressSnapshot({
    orchestrationId,
    businessGoal,
    businessGoalSource: payload.workbenchIntent?.businessGoalResolution?.source || null,
    workbenchIntent: payload.workbenchIntent || null,
    stageOrder: orchestrationStages.map((item) => item.stageId),
    stageResults,
    pipelineSummary: pipelineResult.pipelineSummary,
    evidenceWritebackResult,
    orchestrationStartedAtMs,
    status: "running",
    currentPhase: "orchestration",
    currentStageId: orchestrationStages[startStageIndex]?.stageId || null,
    cycleIndex,
    continueUntilBuildable,
    maxCycleCount,
    embedding: payload.embedding || null,
    webSearchBinding: webSearchClient?.summary || null
  }));
  await appendOrchestrationTraceEvent(outputDir, {
    kind: "orchestration_boot",
    tone: "ready",
    tag: "BOOT",
    title: "编排启动",
    summary: [
      `目标：${businessGoal || "未命名任务"}`,
      `阶段：${orchestrationStages.map((item) => item.stageId).join(" -> ") || "--"}`,
      payload.continueUntilBuildable === true ? "模式：持续推进直到可建包" : "模式：单轮编排"
    ].join("\n"),
    currentPhase: "orchestration",
    meta: [
      `topK=${payload.topK || "--"}`,
      `timeout=${stageTimeoutMs || "--"}`,
      summarizeEmbeddingOptions(payload.embedding)?.enabled === true ? "embedding=on" : "embedding=off",
      webSearchClient?.summary?.provider ? `webSearch=${webSearchClient.summary.provider}` : "webSearch=off"
    ],
    detail: compactObject({
      orchestrationId,
      businessGoal,
      workbenchIntent: summarizeWorkbenchIntent(payload.workbenchIntent || null),
      stageOrder: orchestrationStages.map((item) => item.stageId),
      llmBinding: normalizeLlmBinding(payload.llmBinding || payload.modelConfig || payload.model_config),
      llmStrategy: normalizeLlmStrategy(payload.llmStrategy || payload.modelStrategy)
    })
  });

  let activeStageId = null;
  try {
    for (const stage of orchestrationStages.slice(startStageIndex)) {
      activeStageId = stage.stageId;
      await appendOrchestrationTraceEvent(outputDir, {
        kind: "stage_enter",
        tone: "running",
        tag: "STAGE",
        title: `进入阶段 ${stage.stageId}`,
        stageId: stage.stageId,
        currentPhase: "orchestration",
        summary: [
          stage.planReason ? `原因：${stage.planReason}` : `阶段：${stage.stageId}`,
          payload.workbenchIntent?.nextActionBias ? `当前偏向：${payload.workbenchIntent.nextActionBias}` : ""
        ].filter(Boolean).join("\n"),
        meta: [
          `task=${stage.taskType}`,
          payload.workbenchIntent?.reviewFocus?.length ? `focus=${payload.workbenchIntent.reviewFocus.slice(0, 2).join(" / ")}` : null
        ],
        detail: compactObject({
          stage,
          currentTrustSnapshot: pipelineResult?.pipelineSummary?.currentTrustSnapshot || null,
          workbenchIntent: summarizeWorkbenchIntent(payload.workbenchIntent || null)
        })
      });
      progressArtifactPath = (await persistProgressSnapshot(outputDir, buildProgressSnapshot({
        orchestrationId,
        businessGoal,
        businessGoalSource: payload.workbenchIntent?.businessGoalResolution?.source || null,
        workbenchIntent: payload.workbenchIntent || null,
        stageOrder: orchestrationStages.map((item) => item.stageId),
        stageResults,
        pipelineSummary: pipelineResult.pipelineSummary,
        evidenceWritebackResult,
        orchestrationStartedAtMs,
        status: "running",
        currentPhase: "orchestration",
        currentStageId: stage.stageId,
        cycleIndex,
        continueUntilBuildable,
        maxCycleCount,
        embedding: payload.embedding || null,
        webSearchBinding: webSearchClient?.summary || null
      }))) || progressArtifactPath;

      const stageStartedAtMs = Date.now();
      const stageWorkbenchIntent = buildStageSteeredWorkbenchIntent(
        payload.workbenchIntent || null,
        cycleExecutionSteering,
        stage.stageId
      );
      const stageWebSearchBinding = tuneWebSearchBindingForExecutionSteering(
        webSearchClient?.binding || null,
        cycleExecutionSteering,
        stage.stageId
      );
      let requestSummary = null;
      let agentResponse = null;
      let finalResponseJson = null;
      let roundResults = null;
      let stageExecutionResult = null;
      const ingestionSchedulingProfile = pipelineResult?.pipelineSummary?.ingestionSchedulingProfile
        || businessKnowledgeBaseResult?.knowledgeBase?.ingestionSchedulingProfile
        || null;
      const autonomousBatchConfig = getAutonomousStageBatchConfig(stage.stageId);
      const autonomousQueue = autonomousBatchConfig
        ? buildAutonomousStageTaskQueue(stage.stageId, {
          evidenceWriteback: evidenceWritebackResult?.evidenceWriteback || null,
          buildStrategy: pipelineResult.stageResults.strategy || null,
          semanticGrading: pipelineResult.stageResults.semantic || null,
          knowledgeBase: businessKnowledgeBaseResult?.knowledgeBase || null
        }, stageWorkbenchIntent, ingestionSchedulingProfile, cycleExecutionSteering)
        : [];
      if (autonomousBatchConfig && autonomousQueue.length > 0) {
        roundResults = [];
        const initialQueueItemCount = autonomousQueue.length;
        let activeAutonomousQueue = autonomousQueue;
        for (let roundIndex = 0; ; roundIndex += 1) {
          if (activeAutonomousQueue.length === 0) {
            break;
          }
          const activeBudget = activeAutonomousQueue.selectionSummary?.budget
            || resolveAutonomousStageBatchBudget(
              stage.stageId,
              activeAutonomousQueue.length,
              ingestionSchedulingProfile,
              cycleExecutionSteering
            )
            || autonomousBatchConfig;
          const activeBatchSize = Number(activeBudget.batchSize || autonomousBatchConfig.batchSize || 8);
          const activeMaxRounds = Number(activeBudget.maxRounds || autonomousBatchConfig.maxRounds || 1);
          if (roundIndex >= activeMaxRounds) {
            break;
          }
          const projectedRoundCount = Math.min(
            activeMaxRounds,
            Math.max(1, roundIndex + Math.ceil(activeAutonomousQueue.length / activeBatchSize))
          );
          const agentTaskWindows = buildParallelAgentTaskWindows({
            stageId: stage.stageId,
            activeQueue: activeAutonomousQueue,
            roundIndex,
            roundCount: projectedRoundCount,
            batchSize: activeBatchSize,
            schedulingProfile: ingestionSchedulingProfile,
            priorRoundResults: roundResults,
            workbenchIntent: stageWorkbenchIntent,
            executionSteering: cycleExecutionSteering
          });
          if (agentTaskWindows.length === 0) {
            continue;
          }
          const totalBatchItemCount = agentTaskWindows.reduce(
            (sum, item) => sum + compactList(item.batchItems).length,
            0
          );
          const targetRoles = Array.from(new Set(
            agentTaskWindows
              .map((item) => normalizeText(item.queueSummary?.dispatchSummary?.targetRoleHint || item.dominantRoleHint))
              .filter(Boolean)
          ));
          await appendOrchestrationTraceEvent(outputDir, {
            kind: "round_plan",
            tone: "running",
            tag: "ROUND",
            title: `第 ${roundIndex + 1} 轮任务窗口已建立`,
            stageId: stage.stageId,
            roundIndex: roundIndex + 1,
            currentPhase: "orchestration",
            summary: [
              `本轮处理 ${totalBatchItemCount} 项，剩余 ${Math.max(0, activeAutonomousQueue.length - totalBatchItemCount)} 项`,
              targetRoles.length > 0 ? `角色侧重：${targetRoles.join(" / ")}` : "角色侧重：--",
              `并行槽位：${agentTaskWindows.length}`,
              activeBudget.schedulingProfileApplied ? `调度画像已生效：batch=${activeBatchSize} / rounds=${activeMaxRounds}` : ""
            ].join("\n"),
            meta: [
              `queue=${activeAutonomousQueue.length}`,
              `batch=${totalBatchItemCount}`,
              activeBudget.schedulingProfileApplied
                ? `sched=${compactList(activeBudget.schedulingProfileSource).join("+") || "profile"}`
                : null,
              agentTaskWindows[0]?.parallelLanePlan?.reason
                ? `parallel=${agentTaskWindows[0].parallelLanePlan.reason}`
                : null,
              agentTaskWindows[0]?.queueSummary?.dispatchSummary?.mode
                ? `dispatch=${agentTaskWindows[0].queueSummary.dispatchSummary.mode}`
                : null,
              agentTaskWindows[0]?.queueSummary?.selectionSummary?.mode
                ? `selection=${agentTaskWindows[0].queueSummary.selectionSummary.mode}`
                : null
            ],
            detail: compactObject({
              schedulingProfileApplied: Boolean(activeBudget.schedulingProfileApplied),
              schedulingProfileSource: activeBudget.schedulingProfileSource || null,
              effectiveBatchSize: activeBatchSize,
              effectiveMaxRounds: activeMaxRounds,
              effectiveParallelSlots: agentTaskWindows.length,
              schedulingProfile: ingestionSchedulingProfile,
              parallelLanePlan: agentTaskWindows[0]?.parallelLanePlan || null,
              agentTaskWindows,
              batchItems: agentTaskWindows.flatMap((item) => summarizeBatchItemsForTrace(item.batchItems)),
              selectionSummary: agentTaskWindows[0]?.queueSummary?.selectionSummary || null
            })
          });
          const currentRound = compactObject({
            stageId: stage.stageId,
            roundIndex: roundIndex + 1,
            maxRoundCount: activeMaxRounds,
            batchItemCount: totalBatchItemCount,
            queueItemCount: activeAutonomousQueue.length,
            queueRemainingCount: Math.max(0, activeAutonomousQueue.length - totalBatchItemCount),
            parallelSlotCount: agentTaskWindows.length,
            schedulingProfileApplied: Boolean(activeBudget.schedulingProfileApplied),
            schedulingProfileSource: activeBudget.schedulingProfileSource || null,
            effectiveBatchSize: activeBatchSize,
            effectiveMaxRounds: activeMaxRounds,
            effectiveParallelSlots: agentTaskWindows.length,
            roundRoleSet: targetRoles,
            dispatchMode: agentTaskWindows[0]?.queueSummary?.dispatchSummary?.mode || null
          });
          progressArtifactPath = (await persistProgressSnapshot(outputDir, buildProgressSnapshot({
            orchestrationId,
            businessGoal,
            businessGoalSource: payload.workbenchIntent?.businessGoalResolution?.source || null,
            workbenchIntent: payload.workbenchIntent || null,
            stageOrder: orchestrationStages.map((item) => item.stageId),
            stageResults,
            pipelineSummary: pipelineResult.pipelineSummary,
            evidenceWritebackResult,
            orchestrationStartedAtMs,
            status: "running",
            currentPhase: "orchestration",
            currentStageId: stage.stageId,
            cycleIndex,
            currentRound,
            loopDecision: null,
            cyclePlans: [],
            continueUntilBuildable,
            maxCycleCount,
            embedding: payload.embedding || null,
            webSearchBinding: webSearchClient?.summary || null
          }))) || progressArtifactPath;
          const preparedWindows = [];
          const researchedWindows = await collectExternalResearchForTaskWindows({
            stageId: stage.stageId,
            cycleIndex,
            roundIndex: roundIndex + 1,
            agentTaskWindows,
            webSearchClient,
            effectiveWebSearchBinding: stageWebSearchBinding
          });
          for (const researchedWindow of researchedWindows) {
            const agentTaskWindow = researchedWindow.agentTaskWindow;
            const externalResearch = researchedWindow.externalResearch;
            const stageContextAssemblyOverride = buildStageDynamicContextAssemblyOverride({
              stageId: stage.stageId,
              executionSteering: cycleExecutionSteering,
              agentTaskWindow
            });
            const stageAdaptiveLlmConfig = buildStageAdaptiveLlmConfig({
              stageId: stage.stageId,
              llmBinding: payload.llmBinding || payload.modelConfig || payload.model_config,
              llmStrategy: payload.llmStrategy || payload.modelStrategy,
              executionSteering: cycleExecutionSteering,
              agentTaskWindow
            });
            if (externalResearch) {
              evidenceWritebackResult = mergeExternalResearchIntoEvidenceWritebackArtifact({
                evidenceWritebackResult,
                externalResearch,
                stageId: stage.stageId,
                cycleIndex,
                roundIndex: roundIndex + 1
              });
              await persistNamedArtifact(
                outputDir,
                ORCHESTRATION_ARTIFACT_FILE_NAMES.evidenceWriteback,
                evidenceWritebackResult?.evidenceWriteback || null
              );
              await appendOrchestrationTraceEvent(outputDir, {
                kind: "external_research",
                tone: "running",
                tag: "SEARCH",
                title: `已整理外部核查输入${agentTaskWindow.parallelSlotCount > 1 ? `·槽位 ${agentTaskWindow.parallelSlotIndex}` : ""}`,
                stageId: stage.stageId,
                roundIndex: roundIndex + 1,
                currentPhase: "orchestration",
                summary: [
                  `查询 ${externalResearch.queryCount || 0} 次`,
                  `覆盖 ${externalResearch.itemCount || 0} 个任务项`,
                  `命中 ${externalResearch.findingCount || 0} 条结果，高权威 ${externalResearch.highAuthorityFindingCount || 0} 条`
                ].join("\n"),
                meta: [
                  externalResearch.provider ? `provider=${externalResearch.provider}` : null,
                  `queries=${externalResearch.queryCount || 0}`,
                  `items=${externalResearch.itemCount || 0}`,
                  `findings=${externalResearch.findingCount || 0}`,
                  `highAuthority=${externalResearch.highAuthorityFindingCount || 0}`
                ],
                detail: externalResearch
              });
            }
            const hermesPayload = buildStageTaskPayload({
              stage,
              payload: {
                ...payload,
                workbenchIntent: stageWorkbenchIntent,
                llmBinding: stageAdaptiveLlmConfig.llmBinding || payload.llmBinding || payload.modelConfig || payload.model_config,
                llmStrategy: stageAdaptiveLlmConfig.llmStrategy || payload.llmStrategy || payload.modelStrategy,
                llmBindingAppliedScopes: stageAdaptiveLlmConfig.llmBindingAppliedScopes || null,
                contextAssemblyOverride: stageContextAssemblyOverride,
                timeoutMs: stageTimeoutMs,
                governanceFeedback: buildGovernanceFeedbackChain([
                  ...stageResults,
                  ...roundResults
                ]),
                extraInstructions: [
                  payload.extraInstructions,
                  "当前只处理 agentTaskWindow 里的这一批候选，不要回到全局总报告。",
                  "优先给出这一批里已经核实、已经判定、仍未解决的具体项。"
                ].filter(Boolean).join("\n")
              },
              businessGoal,
              outputDir,
              pipelineResult,
              businessKnowledgeBaseResult,
              evidenceWritebackResult,
              stageResults,
              orchestrationStages,
              orchestrationId,
              agentTaskWindow,
              externalResearch,
              executionSteering: cycleExecutionSteering
            });
            await persistNamedArtifact(
              outputDir,
              ORCHESTRATION_ARTIFACT_FILE_NAMES.frontchainTaskBus,
              hermesPayload.agentTaskBus || null
            );
            const taskExecution = buildWorkbenchTaskExecution(hermesPayload);
            await appendOrchestrationTraceEvent(outputDir, {
              kind: "agent_dispatch",
              tone: "running",
              tag: "AGENT",
              title: `派发 ${taskExecution.taskDefinition?.profile || stage.taskType}${agentTaskWindow.parallelSlotCount > 1 ? `·槽位 ${agentTaskWindow.parallelSlotIndex}` : ""}`,
              stageId: stage.stageId,
              roundIndex: roundIndex + 1,
              roleProfile: taskExecution.requestSummary?.profile || null,
              model: taskExecution.requestSummary?.llmBinding?.model || null,
              currentPhase: "orchestration",
              summary: [
                taskExecution.requestSummary?.businessGoal ? `目标：${taskExecution.requestSummary.businessGoal}` : "",
                taskExecution.requestSummary?.reviewFocus?.length
                  ? `关注：${taskExecution.requestSummary.reviewFocus.slice(0, 3).join(" / ")}`
                  : "",
                taskExecution.requestSummary?.dominantRoleHint
                  ? `批次角色：${taskExecution.requestSummary.dominantRoleHint}`
                  : ""
              ].filter(Boolean).join("\n"),
              meta: [
                `tools=${taskExecution.requestSummary?.readonlyToolCount || 0}`,
                taskExecution.requestSummary?.llmBinding?.model ? `model=${taskExecution.requestSummary.llmBinding.model}` : null,
                taskExecution.requestSummary?.autonomousQueueSelectedCount !== null && taskExecution.requestSummary?.autonomousQueueSelectedCount !== undefined
                  ? `selected=${taskExecution.requestSummary.autonomousQueueSelectedCount}`
                  : null
              ],
              detail: compactObject({
                requestSummary: taskExecution.requestSummary,
                agentTaskWindow,
                externalResearch: summarizeExternalResearch(externalResearch)
              })
            });
            preparedWindows.push({
              agentTaskWindow,
              externalResearch,
              taskExecution
            });
          }
          const executedWindows = await Promise.all(
            preparedWindows.map(async (item) => {
              const adapterRunResult = await runWithTimeout(
                agentHarnessAdapter.runTask(item.taskExecution),
                stageTimeoutMs,
                `${stage.stageId}:round_${roundIndex + 1}:slot_${item.agentTaskWindow.parallelSlotIndex || 1}`
              );
              const executionResult = buildAgentTaskExecutionResult({
                taskExecution: item.taskExecution,
                adapterRunResult
              });
              assertTrustedModelOutput(executionResult);
              return {
                ...item,
                executionResult
              };
            })
          );
          const roundNextQueueState = buildRoundNextAutonomousQueue({
            stageId: stage.stageId,
            activeQueue: activeAutonomousQueue,
            executedWindows,
            workbenchIntent: stageWorkbenchIntent,
            schedulingProfile: ingestionSchedulingProfile,
            executionSteering: cycleExecutionSteering
          });
          const carryForwardQueueItemIds = new Set(
            compactList(roundNextQueueState.carryForwardItems)
              .map((entry) => normalizeText(entry.queueItemId))
              .filter(Boolean)
          );
          for (const item of executedWindows) {
            const { agentTaskWindow, executionResult } = item;
            const slotCarryForwardItems = compactList(agentTaskWindow.batchItems)
              .filter((batchItem) => carryForwardQueueItemIds.has(normalizeText(batchItem.queueItemId)))
              .map((batchItem) => (
                roundNextQueueState.carryForwardItems.find(
                  (entry) => normalizeText(entry.queueItemId) === normalizeText(batchItem.queueItemId)
                )
              ))
              .filter(Boolean);
            roundResults.push({
              roundIndex: roundIndex + 1,
              parallelSlotIndex: agentTaskWindow.parallelSlotIndex || 1,
              parallelSlotCount: agentTaskWindow.parallelSlotCount || 1,
              batchItemCount: agentTaskWindow.batchItems.length,
              queueRemainingCount: Math.max(
                0,
                activeAutonomousQueue.length - agentTaskWindow.batchItems.length
              ),
              recentHandledQueueItemIds: compactList(agentTaskWindow.batchItems)
                .map((batchItem) => normalizeText(batchItem.queueItemId))
                .filter(Boolean),
              recentHandledCandidateIds: compactList(agentTaskWindow.batchItems)
                .map((batchItem) => normalizeText(batchItem.candidateId))
                .filter(Boolean),
              carryForwardProgressedItemCount: compactList(slotCarryForwardItems)
                .filter((carryForwardItem) => normalizeOptionalScore(carryForwardItem.recentProgressScore) !== null)
                .length,
              carryForwardProgressSignals: uniqueNormalizedList(
                compactList(slotCarryForwardItems)
                  .flatMap((carryForwardItem) => carryForwardItem.recentProgressSignals || []),
                8
              ),
              requestSummary: executionResult.requestSummary,
              finalResponseJson: executionResult.finalResponseJson,
              executionResult
            });
            await appendOrchestrationTraceEvent(outputDir, {
              kind: "agent_result",
              tone: executionResult.governanceFeedback?.trustDecision === "accepted" ? "ready" : "warn",
              tag: "RESULT",
              title: `第 ${roundIndex + 1} 轮返回结果${agentTaskWindow.parallelSlotCount > 1 ? `·槽位 ${agentTaskWindow.parallelSlotIndex}` : ""}`,
              stageId: stage.stageId,
              roundIndex: roundIndex + 1,
              roleProfile: executionResult.requestSummary?.profile || null,
              model: executionResult.adapterResponse?.model || null,
              currentPhase: "orchestration",
              summary: [
                executionResult.governanceFeedback?.feedbackSummary || "已完成当前轮判断。",
                executionResult.governanceFeedback?.nextAgentDirective
                  ? `下一步：${executionResult.governanceFeedback.nextAgentDirective}`
                  : ""
              ].filter(Boolean).join("\n"),
              meta: [
                `trust=${executionResult.governanceFeedback?.trustDecision || "--"}`,
                Array.isArray(executionResult.governanceFeedback?.blockingIssues)
                  ? `blocking=${executionResult.governanceFeedback.blockingIssues.length}`
                  : null,
                Array.isArray(executionResult.governanceFeedback?.unresolvedSignals)
                  ? `unresolved=${executionResult.governanceFeedback.unresolvedSignals.length}`
                  : null
              ],
              detail: summarizeExecutionResultForTrace(executionResult)
            });
            roundResults[roundResults.length - 1].carryForwardItemCount = slotCarryForwardItems.length;
            await appendOrchestrationTraceEvent(outputDir, {
              kind: "round_queue_update",
              tone: slotCarryForwardItems.length > 0 ? "warn" : "ready",
              tag: "QUEUE",
              title: `第 ${roundIndex + 1} 轮队列已更新${agentTaskWindow.parallelSlotCount > 1 ? `·槽位 ${agentTaskWindow.parallelSlotIndex}` : ""}`,
              stageId: stage.stageId,
              roundIndex: roundIndex + 1,
              currentPhase: "orchestration",
              summary: [
                `待继续推进 ${roundNextQueueState.nextQueue.length} 项`,
                `本槽回提 ${slotCarryForwardItems.length} 项`,
                compactList(slotCarryForwardItems)
                  .some((carryForwardItem) => normalizeOptionalScore(carryForwardItem.recentProgressScore) !== null)
                  ? `净进展 ${compactList(slotCarryForwardItems).filter((carryForwardItem) => normalizeOptionalScore(carryForwardItem.recentProgressScore) !== null).length} 项`
                  : ""
              ].join("\n"),
              meta: [
                `nextQueue=${roundNextQueueState.nextQueue.length}`,
                `carryForward=${slotCarryForwardItems.length}`,
                compactList(slotCarryForwardItems)
                  .some((carryForwardItem) => normalizeOptionalScore(carryForwardItem.recentProgressScore) !== null)
                  ? `progressed=${compactList(slotCarryForwardItems).filter((carryForwardItem) => normalizeOptionalScore(carryForwardItem.recentProgressScore) !== null).length}`
                  : null,
                uniqueNormalizedList(
                  compactList(slotCarryForwardItems).flatMap((carryForwardItem) => carryForwardItem.recentProgressSignals || []),
                  3
                ).length > 0
                  ? `signals=${uniqueNormalizedList(
                    compactList(slotCarryForwardItems).flatMap((carryForwardItem) => carryForwardItem.recentProgressSignals || []),
                    3
                  ).join(",")}`
                  : null
              ],
              detail: compactObject({
                carryForwardItems: summarizeBatchItemsForTrace(slotCarryForwardItems),
                carryForwardProgressSignals: uniqueNormalizedList(
                  compactList(slotCarryForwardItems)
                    .flatMap((carryForwardItem) => carryForwardItem.recentProgressSignals || []),
                  8
                ),
                nextQueuePreview: summarizeBatchItemsForTrace(roundNextQueueState.nextQueue)
              })
            });
            requestSummary = executionResult.requestSummary;
            agentResponse = executionResult.adapterResponse;
            stageExecutionResult = executionResult;
          }
          activeAutonomousQueue = roundNextQueueState.nextQueue;
        }
        evidenceWritebackResult = syncEvidenceWritebackAutonomousQueueState(
          evidenceWritebackResult,
          activeAutonomousQueue,
          stage.stageId,
          cycleIndex
        );
        await persistNamedArtifact(
          outputDir,
          ORCHESTRATION_ARTIFACT_FILE_NAMES.evidenceWriteback,
          evidenceWritebackResult?.evidenceWriteback || null
        );
        finalResponseJson = mergeAutonomousStageRoundResults(stage.stageId, roundResults, autonomousQueue);
        if (requestSummary) {
          requestSummary = {
            ...requestSummary,
            autonomousBatchMode: true,
            roundCount: countDistinctAutonomousRounds(roundResults),
            dispatchCount: roundResults.length,
            autonomousQueueItemCount: autonomousQueue.length
          };
        }
        if (stageExecutionResult) {
          stageExecutionResult = {
            ...stageExecutionResult,
            requestSummary,
            finalResponseJson,
            responseMeta: {
              ...(stageExecutionResult.responseMeta || {}),
              outputTopLevelFieldCount: finalResponseJson && typeof finalResponseJson === "object"
                ? Object.keys(finalResponseJson).length
                : null
            }
          };
        }
      } else {
        const stageContextAssemblyOverride = buildStageDynamicContextAssemblyOverride({
          stageId: stage.stageId,
          executionSteering: cycleExecutionSteering,
          agentTaskWindow: null
        });
        const stageAdaptiveLlmConfig = buildStageAdaptiveLlmConfig({
          stageId: stage.stageId,
          llmBinding: payload.llmBinding || payload.modelConfig || payload.model_config,
          llmStrategy: payload.llmStrategy || payload.modelStrategy,
          executionSteering: cycleExecutionSteering,
          agentTaskWindow: null
        });
        const hermesPayload = buildStageTaskPayload({
          stage,
          payload: {
            ...payload,
            workbenchIntent: stageWorkbenchIntent,
            llmBinding: stageAdaptiveLlmConfig.llmBinding || payload.llmBinding || payload.modelConfig || payload.model_config,
            llmStrategy: stageAdaptiveLlmConfig.llmStrategy || payload.llmStrategy || payload.modelStrategy,
            llmBindingAppliedScopes: stageAdaptiveLlmConfig.llmBindingAppliedScopes || null,
            contextAssemblyOverride: stageContextAssemblyOverride,
            timeoutMs: stageTimeoutMs,
            governanceFeedback: buildGovernanceFeedbackChain(stageResults)
          },
          businessGoal,
          outputDir,
          pipelineResult,
          businessKnowledgeBaseResult,
          evidenceWritebackResult,
          stageResults,
          orchestrationStages,
          orchestrationId,
          externalResearch: null,
          executionSteering: cycleExecutionSteering
        });
        await persistNamedArtifact(
          outputDir,
          ORCHESTRATION_ARTIFACT_FILE_NAMES.frontchainTaskBus,
          hermesPayload.agentTaskBus || null
        );
        const taskExecution = buildWorkbenchTaskExecution(hermesPayload);
        await appendOrchestrationTraceEvent(outputDir, {
          kind: "agent_dispatch",
          tone: "running",
          tag: "AGENT",
          title: `派发 ${taskExecution.taskDefinition?.profile || stage.taskType}`,
          stageId: stage.stageId,
          roleProfile: taskExecution.requestSummary?.profile || null,
          model: taskExecution.requestSummary?.llmBinding?.model || null,
          currentPhase: "orchestration",
          summary: [
            taskExecution.requestSummary?.businessGoal ? `目标：${taskExecution.requestSummary.businessGoal}` : "",
            taskExecution.requestSummary?.reviewFocus?.length
              ? `关注：${taskExecution.requestSummary.reviewFocus.slice(0, 3).join(" / ")}`
              : ""
          ].filter(Boolean).join("\n"),
          meta: [
            `tools=${taskExecution.requestSummary?.readonlyToolCount || 0}`,
            taskExecution.requestSummary?.llmBinding?.model ? `model=${taskExecution.requestSummary.llmBinding.model}` : null
          ],
          detail: compactObject({
            requestSummary: taskExecution.requestSummary
          })
        });
        requestSummary = taskExecution.requestSummary;
        const adapterRunResult = await runWithTimeout(
          agentHarnessAdapter.runTask(taskExecution),
          stageTimeoutMs,
          stage.stageId
        );
        const executionResult = buildAgentTaskExecutionResult({
          taskExecution,
          adapterRunResult
        });
        assertTrustedModelOutput(executionResult);
        agentResponse = executionResult.adapterResponse;
        finalResponseJson = executionResult.finalResponseJson;
        requestSummary = executionResult.requestSummary;
        stageExecutionResult = executionResult;
        await appendOrchestrationTraceEvent(outputDir, {
          kind: "agent_result",
          tone: executionResult.governanceFeedback?.trustDecision === "accepted" ? "ready" : "warn",
          tag: "RESULT",
          title: "阶段返回结果",
          stageId: stage.stageId,
          roleProfile: executionResult.requestSummary?.profile || null,
          model: executionResult.adapterResponse?.model || null,
          currentPhase: "orchestration",
          summary: [
            executionResult.governanceFeedback?.feedbackSummary || "已完成当前阶段判断。",
            executionResult.governanceFeedback?.nextAgentDirective
              ? `下一步：${executionResult.governanceFeedback.nextAgentDirective}`
              : ""
          ].filter(Boolean).join("\n"),
          meta: [
            `trust=${executionResult.governanceFeedback?.trustDecision || "--"}`,
            Array.isArray(executionResult.governanceFeedback?.blockingIssues)
              ? `blocking=${executionResult.governanceFeedback.blockingIssues.length}`
              : null
          ],
          detail: summarizeExecutionResultForTrace(executionResult)
        });
      }
      let stageCompletedAtMs = Date.now();
      const stageResult = buildOrchestrationStageExecutionRecord({
        stageId: stage.stageId,
        taskType: stage.taskType,
        roundResults,
        status: "completed",
        executionResult: stageExecutionResult
      });
      stageResult.cycleIndex = cycleIndex;

      if (stage.stageId === "evidence_collect") {
        evidenceWritebackResult = await dkbAgent.buildDkbEvidenceWriteback({
          knowledgeBase: businessKnowledgeBaseResult.knowledgeBase,
          semanticGrading: pipelineResult.stageResults.semantic?.semanticGrading || null,
          evidenceTaskResult: stageResult,
          batchId: payload.batchId || null,
          registryRoot: payload.registryRoot || null,
          outputDir
        });
        stageCompletedAtMs = Date.now();
        await appendOrchestrationTraceEvent(outputDir, {
          kind: "evidence_writeback_ready",
          tone: "ready",
          tag: "WRITEBACK",
          title: "证据回写队列已生成",
          stageId: stage.stageId,
          currentPhase: "orchestration",
          summary: `已生成 ${evidenceWritebackResult?.evidenceWriteback?.candidateTaskQueueSummary?.totalItemCount || 0} 个待推进任务项`,
          meta: [
            `gap=${evidenceWritebackResult?.evidenceWriteback?.candidateTaskQueueSummary?.evidenceGapItemCount || 0}`,
            `conflict=${evidenceWritebackResult?.evidenceWriteback?.candidateTaskQueueSummary?.conflictItemCount || 0}`,
            `boundary=${evidenceWritebackResult?.evidenceWriteback?.candidateTaskQueueSummary?.boundaryItemCount || 0}`
          ],
          detail: evidenceWritebackResult?.evidenceWriteback || null
        });
      }

      stageResult.startedAt = toIsoString(stageStartedAtMs);
      stageResult.completedAt = toIsoString(stageCompletedAtMs);
      stageResult.durationMs = computeDurationMs(stageStartedAtMs, stageCompletedAtMs);
      stageResults.push(stageResult);
      await persistStageResult(outputDir, stageResult);
      await appendOrchestrationTraceEvent(outputDir, {
        kind: "stage_complete",
        tone: "ready",
        tag: "STAGE",
        title: `阶段 ${stage.stageId} 已完成`,
        stageId: stage.stageId,
        roleProfile: requestSummary?.profile || null,
        model: agentResponse?.model || null,
        currentPhase: "orchestration",
        summary: [
          `耗时：${stageResult.durationMs || 0}ms`,
          `输出字段：${Object.keys(finalResponseJson || {}).slice(0, 6).join(", ") || "--"}`
        ].join("\n"),
        meta: [
          `duration=${stageResult.durationMs || 0}ms`,
          Array.isArray(roundResults) ? `rounds=${roundResults.length}` : null
        ],
        detail: compactObject({
          requestSummary,
          finalResponseJson,
          stageResult: summarizeStageProgress(stageResult)
        })
      });
      progressArtifactPath = (await persistProgressSnapshot(outputDir, buildProgressSnapshot({
        orchestrationId,
        businessGoal,
        businessGoalSource: payload.workbenchIntent?.businessGoalResolution?.source || null,
        workbenchIntent: payload.workbenchIntent || null,
        stageOrder: orchestrationStages.map((item) => item.stageId),
        stageResults,
        pipelineSummary: pipelineResult.pipelineSummary,
        evidenceWritebackResult,
        orchestrationStartedAtMs,
        status: "running",
        currentPhase: "orchestration",
        currentStageId: null,
        cycleIndex,
        loopDecision: null,
        cyclePlans: [],
        continueUntilBuildable,
        maxCycleCount,
        embedding: payload.embedding || null,
        webSearchBinding: webSearchClient?.summary || null
      }))) || progressArtifactPath;
    }
  } catch (error) {
    await appendOrchestrationTraceEvent(outputDir, {
      kind: "orchestration_failed",
      tone: "error",
      tag: "FAIL",
      title: "编排中断",
      stageId: activeStageId,
      currentPhase: "orchestration",
      summary: normalizeText(error?.message) || "orchestration_failed",
      meta: [
        activeStageId ? `stage=${activeStageId}` : null
      ],
      detail: compactObject({
        message: normalizeText(error?.message) || null,
        stageResults: stageResults.map((item) => summarizeStageProgress(item))
      })
    });
    progressArtifactPath = (await persistProgressSnapshot(outputDir, buildProgressSnapshot({
      orchestrationId,
      businessGoal,
      businessGoalSource: payload.workbenchIntent?.businessGoalResolution?.source || null,
      workbenchIntent: payload.workbenchIntent || null,
      stageOrder: orchestrationStages.map((item) => item.stageId),
      stageResults,
      pipelineSummary: pipelineResult?.pipelineSummary || null,
      evidenceWritebackResult,
      orchestrationStartedAtMs,
      orchestrationCompletedAtMs: Date.now(),
      status: "failed",
      currentPhase: "orchestration",
      failedStageId: activeStageId,
      errorMessage: error.message,
      cycleIndex,
      loopDecision: null,
      cyclePlans: [],
      continueUntilBuildable,
      maxCycleCount,
      embedding: payload.embedding || null,
      webSearchBinding: webSearchClient?.summary || null
    }))) || progressArtifactPath;
    throw error;
  }

  await appendOrchestrationTraceEvent(outputDir, {
    kind: "orchestration_completed",
    tone: "ready",
    tag: "DONE",
    title: "编排完成",
    currentPhase: "orchestration",
    summary: [
      `已完成 ${stageResults.length} 个阶段`,
      `总耗时 ${Date.now() - orchestrationStartedAtMs}ms`
    ].join("\n"),
    meta: [
      `stages=${stageResults.length}`,
      `duration=${Date.now() - orchestrationStartedAtMs}ms`
    ],
    detail: compactObject({
      stageResults: stageResults.map((item) => summarizeStageProgress(item))
    })
  });

  return {
    stageResults,
    evidenceWritebackResult,
    progressArtifactPath
  };
}

async function loadOrchestrationResumeContext(outputDir) {
  const normalizedOutputDir = normalizeOutputDir(outputDir);
  if (!normalizedOutputDir) {
    throw new Error("missing_output_dir");
  }

  const requestArtifact = await readRequiredJsonArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_REQUEST_FILE_NAME),
    "missing_orchestration_request_artifact"
  );
  const progressSnapshot = await readRequiredJsonArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_PROGRESS_FILE_NAME),
    "missing_orchestration_progress_artifact"
  );
  const artifacts = {
    knowledgeBase: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.knowledgeBase),
      "missing_knowledge_base_artifact"
    ),
    pdeInputContract: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.pdeInputContract),
      "missing_pde_input_contract_artifact"
    ),
    candidate: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.candidate),
      "missing_candidate_artifact"
    ),
    semantic: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.semantic),
      "missing_semantic_artifact"
    ),
    strategy: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.strategy),
      "missing_strategy_artifact"
    ),
    patch: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.patch),
      "missing_patch_artifact"
    ),
    review: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.review),
      "missing_review_artifact"
    ),
    blueprint: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.blueprint),
      "missing_blueprint_artifact"
    ),
    assetGraph: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.assetGraph),
      "missing_asset_graph_artifact"
    ),
    assetBundle: await readRequiredJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.assetBundle),
      "missing_asset_bundle_artifact"
    ),
    evidenceWriteback: await readJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.evidenceWriteback)
    ),
    semanticAdvisories: await readJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.semanticAdvisories)
    ),
    governanceResolutionZone: await readJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.governanceResolutionZone)
    ),
    postReviewSemantic: await readJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.postReviewSemantic)
    ),
    postReviewStrategy: await readJsonArtifact(
      path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.postReviewStrategy)
    )
  };

  const orchestrationStages = getOrchestrationStages();
  const stageOrder = requestArtifact.stageOrder || orchestrationStages.map((item) => item.stageId);
  const completedStageResults = [];
  for (const stageId of stageOrder) {
    const stageResult = await readJsonArtifact(getStageResultFilePath(normalizedOutputDir, stageId));
    if (!stageResult) {
      break;
    }
    completedStageResults.push(stageResult);
  }

  const completedStageIds = new Set(completedStageResults.map((item) => item.stageId));
  let resumeStageId = normalizeText(progressSnapshot.failedStageId)
    || normalizeText(progressSnapshot.currentStageId)
    || stageOrder.find((stageId) => !completedStageIds.has(stageId))
    || null;

  if (!resumeStageId && ["completed", "blocked_preflight"].includes(progressSnapshot.status)) {
    return {
      normalizedOutputDir,
      requestArtifact,
      progressSnapshot,
      stageOrder,
      completedStageResults,
      resumeStageId: null,
      startStageIndex: stageOrder.length,
      businessKnowledgeBaseResult: buildKnowledgeBaseResultFromArtifact(artifacts.knowledgeBase),
      pipelineResult: buildPipelineResultFromArtifacts(progressSnapshot, artifacts),
      evidenceWritebackResult: buildEvidenceWritebackResultFromArtifact(artifacts.evidenceWriteback),
      governanceClosedLoopResult: buildGovernanceClosedLoopResultFromArtifacts(artifacts, artifacts.knowledgeBase)
    };
  }

  const startStageIndex = stageOrder.indexOf(resumeStageId);
  if (startStageIndex < 0) {
    throw new Error("invalid_resume_stage");
  }

  return {
    normalizedOutputDir,
    requestArtifact,
    progressSnapshot,
    stageOrder,
    completedStageResults: completedStageResults.slice(0, startStageIndex),
    resumeStageId,
    startStageIndex,
    businessKnowledgeBaseResult: buildKnowledgeBaseResultFromArtifact(artifacts.knowledgeBase),
    pipelineResult: buildPipelineResultFromArtifacts(progressSnapshot, artifacts),
    evidenceWritebackResult: buildEvidenceWritebackResultFromArtifact(artifacts.evidenceWriteback),
    governanceClosedLoopResult: buildGovernanceClosedLoopResultFromArtifacts(artifacts, artifacts.knowledgeBase)
  };
}

async function loadWorkbenchHermesOrchestrationTrace(outputDir) {
  const normalizedOutputDir = normalizeOutputDir(outputDir);
  if (!normalizedOutputDir) {
    throw new Error("missing_output_dir");
  }

  const requestArtifact = await readRequiredJsonArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_REQUEST_FILE_NAME),
    "missing_orchestration_request_artifact"
  );
  const progressSnapshot = await readRequiredJsonArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_PROGRESS_FILE_NAME),
    "missing_orchestration_progress_artifact"
  );

  const stageOrder = Array.isArray(requestArtifact.stageOrder) && requestArtifact.stageOrder.length > 0
    ? requestArtifact.stageOrder
    : Array.isArray(progressSnapshot.stageOrder) && progressSnapshot.stageOrder.length > 0
      ? progressSnapshot.stageOrder
      : getOrchestrationStages().map((item) => item.stageId);
  const evidenceWriteback = await readJsonArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.evidenceWriteback)
  );
  const semanticAdvisories = await readJsonArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.semanticAdvisories)
  );
  const governanceResolutionZone = await readJsonArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.governanceResolutionZone)
  );
  const postReviewSemantic = await readJsonArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.postReviewSemantic)
  );
  const frontchainTaskBus = await readJsonArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.frontchainTaskBus)
  );

  const stageResults = [];
  for (const stageId of stageOrder) {
    const stageResult = await readJsonArtifact(getStageResultFilePath(normalizedOutputDir, stageId));
    if (stageResult) {
      stageResults.push(stageResult);
    }
  }
  const agentEvents = await readJsonLinesArtifact(
    path.join(normalizedOutputDir, ORCHESTRATION_EVENT_LOG_FILE_NAME)
  );
  const governanceSummary = governanceResolutionZone?.resolutionSummary || {};
  const candidateTaskQueueSummary = evidenceWriteback?.candidateTaskQueueSummary || {};
  const externalResearchWriteback = evidenceWriteback?.externalResearchWriteback || {};
  const governanceSnapshot = compactObject({
    candidateResolutionCount: Number(governanceSummary.candidateResolutionCount || 0),
    verifiedCandidateCount: Number(governanceSummary.verifiedCandidateCount || 0),
    verifiedWithPublicEvidenceCandidateCount: Number(governanceSummary.verifiedWithPublicEvidenceCandidateCount || 0),
    partiallyVerifiedCandidateCount: Number(governanceSummary.partiallyVerifiedCandidateCount || 0),
    unresolvedGapCandidateCount: Number(governanceSummary.unresolvedGapCandidateCount || 0),
    confirmedConflictCandidateCount: Number(governanceSummary.confirmedConflictCandidateCount || 0),
    boundaryConflictCandidateCount: Number(governanceSummary.boundaryConflictCandidateCount || 0),
    humanDecisionCandidateCount: Number(governanceSummary.humanDecisionCandidateCount || 0),
    finalRecommendationStatus: normalizeText(governanceSummary.finalRecommendationStatus) || null,
    publicResearchItemCount: Number(candidateTaskQueueSummary.publicResearchItemCount || 0),
    researchedItemCount: Number(candidateTaskQueueSummary.researchedItemCount || 0),
    externalResearchFindingCount: Number(externalResearchWriteback.findingCount || 0),
    externalResearchHighAuthorityFindingCount: Number(externalResearchWriteback.highAuthorityFindingCount || 0),
    refreshedReadyForPdeReviewCount: Number(postReviewSemantic?.gradingSummary?.readyForPdeReviewCount || 0)
  });
  const loopDecision = progressSnapshot?.loopDecision && typeof progressSnapshot.loopDecision === "object"
    ? progressSnapshot.loopDecision
    : null;
  const latestCyclePlan = progressSnapshot?.latestCyclePlan && typeof progressSnapshot.latestCyclePlan === "object"
    ? progressSnapshot.latestCyclePlan
    : null;
  const loopDecisionSummary = compactObject({
    action: normalizeText(loopDecision?.action) || null,
    reason: normalizeText(loopDecision?.reason) || null,
    status: normalizeText(loopDecision?.status) || null,
    progressSignals: Array.isArray(loopDecision?.progressSignals) ? loopDecision.progressSignals : null,
    progressScore: normalizeOptionalScore(loopDecision?.progressScore),
    progressClass: normalizeText(loopDecision?.progressClass) || null,
    explanation: loopDecision?.explanation && typeof loopDecision.explanation === "object"
      ? loopDecision.explanation
      : null,
    noProgressCycleStreak: latestCyclePlan?.noProgressCycleStreak ?? null,
    stageOrder: Array.isArray(latestCyclePlan?.stageOrder) ? latestCyclePlan.stageOrder : null,
    postCycleSnapshot: latestCyclePlan?.postCycleSnapshot || null,
    currentRound: progressSnapshot?.currentRound || null
  });

  return {
    schemaVersion: "tad_os_workbench_hermes_orchestration_trace_v1",
    outputDir: normalizedOutputDir,
    progressArtifactPath: path.join(normalizedOutputDir, ORCHESTRATION_PROGRESS_FILE_NAME),
    requestArtifactPath: path.join(normalizedOutputDir, ORCHESTRATION_REQUEST_FILE_NAME),
    requestArtifact,
    progressSnapshot,
    evidenceWriteback,
    frontchainTaskBus,
    semanticAdvisories,
    governanceResolutionZone,
    postReviewSemantic,
    governanceSnapshot,
    loopDecisionSummary,
    stageOrder,
    stageResults,
    agentEvents,
    traceSummary: compactObject({
      orchestrationId: requestArtifact.orchestrationId || progressSnapshot.orchestrationId || null,
      status: progressSnapshot.status || null,
      currentStageId: progressSnapshot.currentStageId || null,
      failedStageId: progressSnapshot.failedStageId || null,
      completedStageCount: stageResults.length,
      totalStageCount: stageOrder.length,
      completedExecutionStageCount: progressSnapshot.executionSummary?.completedStageCount ?? stageResults.length,
      baseStageCount: stageOrder.length,
      totalDurationMs: progressSnapshot.executionSummary?.totalDurationMs ?? null,
      eventCount: agentEvents.length,
      activeTaskCount: frontchainTaskBus?.summary?.activeTaskCount ?? null,
      remainingTaskCount: frontchainTaskBus?.summary?.remainingTaskCount ?? null,
      loopAction: normalizeText(loopDecisionSummary.action) || null,
      loopReason: normalizeText(loopDecisionSummary.reason) || null,
      loopActionOwner: normalizeText(loopDecisionSummary.explanation?.actionOwner) || null,
      loopHandoffMode: normalizeText(loopDecisionSummary.explanation?.handoffMode) || null,
      loopShouldEscalateHuman: loopDecisionSummary.explanation?.shouldEscalateHuman === true,
      schedulingProfileApplied: progressSnapshot?.currentRound?.schedulingProfileApplied ?? null,
      effectiveBatchSize: progressSnapshot?.currentRound?.effectiveBatchSize ?? null,
      effectiveMaxRounds: progressSnapshot?.currentRound?.effectiveMaxRounds ?? null,
      effectiveParallelSlots: progressSnapshot?.currentRound?.effectiveParallelSlots ?? null,
      verifiedCandidateCount: governanceSnapshot.verifiedCandidateCount ?? null,
      partiallyVerifiedCandidateCount: governanceSnapshot.partiallyVerifiedCandidateCount ?? null,
      unresolvedGapCandidateCount: governanceSnapshot.unresolvedGapCandidateCount ?? null,
      refreshedReadyForPdeReviewCount: governanceSnapshot.refreshedReadyForPdeReviewCount ?? null
    })
  };
}

async function runWorkbenchHermesPackOrchestration({
  dkbAgent,
  frontchainAgent,
  tadNativeClient = null,
  hermesClient,
  payload = {}
} = {}) {
  if (!dkbAgent) {
    throw new Error("missing_dkb_agent");
  }
  if (!frontchainAgent) {
    throw new Error("missing_frontchain_agent");
  }
  const harnessKind = resolveExecutionHarnessKindFromPayload(payload);
  const executionHarnessClient = resolveExecutionHarnessClient({
    harnessKind,
    hermesClient,
    tadNativeClient
  });

  const workbenchIntent = resolveWorkbenchIntent(payload, "pack_bootstrap");
  const businessGoal = workbenchIntent.businessGoal || "";
  const businessGoalSource = workbenchIntent.businessGoalResolution?.source || null;
  if (!businessGoal) {
    throw new Error("missing_business_goal");
  }

  const orchestrationId = normalizeText(payload.orchestrationId) || `hermes_orchestration_${Date.now()}`;
  const outputDir = payload.outputDir || null;
  const stageTimeoutMs = resolveExecutionHarnessStageTimeoutMs(executionHarnessClient, payload);
  const continueUntilBuildable = payload.continueUntilBuildable === true;
  const maxCycleCount = resolveMaxCycleCount(payload);
  const webSearchClient = createConfiguredWebSearchClient(payload);
  const orchestrationStartedAtMs = Date.now();
  const resolvedPayload = {
    ...payload,
    businessGoal,
    businessConstraints: workbenchIntent.businessConstraints || payload.businessConstraints || "",
    businessGoalResolution: workbenchIntent.businessGoalResolution,
    workbenchIntent
  };

  const stageResults = [];
  let evidenceWritebackResult = null;
  let pipelineResult = null;
  let responsePipelineResult = null;
  let governanceClosedLoopResult = null;
  let activeWorkbenchIntent = workbenchIntent;
  const bootstrapStageOrder = getOrchestrationStages().map((item) => item.stageId);
  const cyclePlans = [];
  let currentCycleIndex = 1;
  let currentOrchestrationPlan = null;
  let finalReturnedStatus = "completed";
  let progressArtifactPath = null;
  let businessKnowledgeBaseResult = null;
  let loopOutcome = null;
  let noProgressCycleStreak = 0;

  try {
    await persistOrchestrationRequest(outputDir, buildOrchestrationRequestArtifact({
      orchestrationId,
      payload,
      businessGoal,
      businessGoalSource,
      workbenchIntent,
      stageTimeoutMs,
      stageOrder: bootstrapStageOrder,
      cycleIndex: 0,
      webSearchBinding: webSearchClient?.summary || null
    }));
    progressArtifactPath = await persistProgressSnapshot(outputDir, buildProgressSnapshot({
      orchestrationId,
      businessGoal,
      businessGoalSource,
      workbenchIntent,
      stageOrder: bootstrapStageOrder,
      stageResults,
      orchestrationStartedAtMs,
      status: "running",
      currentPhase: "build_business_knowledge_base",
      cycleIndex: 0,
      loopDecision: null,
      cyclePlans,
      continueUntilBuildable,
      maxCycleCount,
      embedding: payload.embedding || null,
      webSearchBinding: webSearchClient?.summary || null
    }));

    businessKnowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      outputDir,
      batchId: payload.batchId || null
    });

    progressArtifactPath = (await persistProgressSnapshot(outputDir, buildProgressSnapshot({
      orchestrationId,
      businessGoal,
      businessGoalSource,
      workbenchIntent,
      stageOrder: bootstrapStageOrder,
      stageResults,
      orchestrationStartedAtMs,
      status: "running",
      currentPhase: "bootstrap_pipeline",
      cycleIndex: 0,
      loopDecision: null,
      cyclePlans,
      continueUntilBuildable,
      maxCycleCount,
      embedding: payload.embedding || null,
      webSearchBinding: webSearchClient?.summary || null
    }))) || progressArtifactPath;

    pipelineResult = await runWorkbenchPackBootstrapPipeline({
      dkbAgent,
      frontchainAgent,
      tadNativeClient,
      hermesClient,
      payload: {
        ...resolvedPayload,
        connector: payload.connector || null,
        registryRoot: payload.registryRoot || null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir,
        blueprintDirectives: payload.blueprintDirectives || {},
        runHermes: false,
        batchId: payload.batchId || null,
        topK: payload.topK || null
      }
    });
    responsePipelineResult = pipelineResult;
    activeWorkbenchIntent = pipelineResult.pipelineSummary?.workbenchIntent || activeWorkbenchIntent;
    resolvedPayload.workbenchIntent = activeWorkbenchIntent;
    resolvedPayload.businessGoalResolution = activeWorkbenchIntent?.businessGoalResolution || resolvedPayload.businessGoalResolution;
    resolvedPayload.businessConstraints = activeWorkbenchIntent?.businessConstraints || resolvedPayload.businessConstraints || "";
    currentOrchestrationPlan = buildTrustAwareOrchestrationPlan(pipelineResult.pipelineSummary);
    let previousLoopSnapshot = buildLoopClosureSnapshot({
      pipelineResult,
      evidenceWritebackResult,
      governanceClosedLoopResult,
      orchestrationPlan: currentOrchestrationPlan,
      cycleIndex: 0,
      webSearchClient
    });

    while (true) {
      const currentCycleExecutionSteering = buildCycleExecutionSteering({
        cycleIndex: currentCycleIndex,
        orchestrationPlan: currentOrchestrationPlan,
        previousSnapshot: previousLoopSnapshot,
        noProgressCycleStreak,
        webSearchBinding: webSearchClient?.binding || null
      });
      const cyclePlanEntry = compactObject({
        cycleIndex: currentCycleIndex,
        status: currentOrchestrationPlan.status,
        reason: currentOrchestrationPlan.reason || null,
        currentTrustStageKey: currentOrchestrationPlan.currentTrustStageKey || null,
        stageOrder: currentOrchestrationPlan.stageOrder || [],
        executionSteering: currentCycleExecutionSteering,
        stageRolePlans: Array.isArray(currentOrchestrationPlan.stages)
          ? currentOrchestrationPlan.stages.map((stage) => compactObject({
            stageId: stage.stageId,
            preferredRoleProfile: stage.preferredRoleProfile || null,
            preferredRoleSource: stage.preferredRoleSource || null,
            preferredRoleReason: stage.preferredRoleReason || null
          }))
          : []
      });
      cyclePlans.push(cyclePlanEntry);
      await persistOrchestrationRequest(outputDir, buildOrchestrationRequestArtifact({
        orchestrationId,
        payload,
        businessGoal,
        businessGoalSource,
        workbenchIntent: activeWorkbenchIntent,
        stageTimeoutMs,
        stageOrder: currentOrchestrationPlan.stageOrder,
        orchestrationPlan: currentOrchestrationPlan,
        cycleIndex: currentCycleIndex,
        webSearchBinding: webSearchClient?.summary || null,
        cycleExecutionSteering: currentCycleExecutionSteering
      }));

      if (currentOrchestrationPlan.status === "blocked_preflight") {
        finalReturnedStatus = "blocked_preflight";
        responsePipelineResult = pipelineResult;
        loopOutcome = {
          action: "stop",
          reason: "blocked_preflight",
          status: "blocked_preflight",
          cycleIndex: currentCycleIndex
        };
        break;
      }

      const orchestrationRunResult = await runOrchestrationStageSequence({
        dkbAgent,
        tadNativeClient,
        hermesClient,
        payload: resolvedPayload,
        stageTimeoutMs,
        orchestrationId,
        outputDir,
        businessGoal,
        businessKnowledgeBaseResult,
        pipelineResult,
        stageResults,
        evidenceWritebackResult,
        startStageIndex: 0,
        orchestrationStartedAtMs,
        orchestrationStages: currentOrchestrationPlan.stages || [],
        cycleIndex: currentCycleIndex,
        continueUntilBuildable,
        maxCycleCount,
        webSearchClient,
        cycleExecutionSteering: currentCycleExecutionSteering
      });
      evidenceWritebackResult = orchestrationRunResult.evidenceWritebackResult;
      progressArtifactPath = orchestrationRunResult.progressArtifactPath || progressArtifactPath;

      const cycleStageResults = stageResults.filter((item) => Number(item.cycleIndex) === currentCycleIndex);
      governanceClosedLoopResult = await buildGovernanceClosedLoopResult({
        dkbAgent,
        frontchainAgent,
        pipelineResult,
        businessKnowledgeBaseResult,
        evidenceWritebackResult,
        stageResults: cycleStageResults,
        outputDir
      });

      if (!governanceClosedLoopResult) {
        responsePipelineResult = pipelineResult;
        loopOutcome = decideNextLoopAction({
          continueUntilBuildable,
          currentCycleIndex,
          maxCycleCount,
          noProgressCycleStreak,
          currentPlan: currentOrchestrationPlan,
          nextPlan: null,
          previousSnapshot: previousLoopSnapshot,
          nextSnapshot: previousLoopSnapshot,
          hasGovernanceClosedLoop: false
        });
        cyclePlanEntry.postCycleSnapshot = previousLoopSnapshot;
        cyclePlanEntry.loopDecision = loopOutcome;
        progressArtifactPath = (await persistProgressSnapshot(outputDir, buildProgressSnapshot({
          orchestrationId,
          businessGoal,
          businessGoalSource,
          workbenchIntent: activeWorkbenchIntent,
          stageOrder: stageResults.map((item) => item.stageId),
          stageResults,
          pipelineSummary: responsePipelineResult?.pipelineSummary || pipelineResult?.pipelineSummary || null,
          evidenceWritebackResult,
          orchestrationStartedAtMs,
          status: "running",
          currentPhase: "governance_closed_loop",
          cycleIndex: currentCycleIndex,
          loopDecision: loopOutcome,
          cyclePlans,
          continueUntilBuildable,
          maxCycleCount,
          embedding: payload.embedding || null,
          webSearchBinding: webSearchClient?.summary || null
        }))) || progressArtifactPath;
        break;
      }

      businessKnowledgeBaseResult = buildKnowledgeBaseResultFromArtifact(
        governanceClosedLoopResult.knowledgeBase || businessKnowledgeBaseResult.knowledgeBase
      );
      pipelineResult = await rebuildPipelineFromGovernanceClosedLoop({
        dkbAgent,
        frontchainAgent,
        payload: resolvedPayload,
        pipelineResult,
        businessKnowledgeBaseResult,
        governanceClosedLoopResult,
        outputDir
      });
      responsePipelineResult = pipelineResult;
      activeWorkbenchIntent = pipelineResult.pipelineSummary?.workbenchIntent || activeWorkbenchIntent;
      resolvedPayload.workbenchIntent = activeWorkbenchIntent;
      resolvedPayload.businessGoalResolution = activeWorkbenchIntent?.businessGoalResolution || resolvedPayload.businessGoalResolution;
      resolvedPayload.businessConstraints = activeWorkbenchIntent?.businessConstraints || resolvedPayload.businessConstraints || "";
      const nextOrchestrationPlan = buildTrustAwareOrchestrationPlan(pipelineResult.pipelineSummary);
      const nextLoopSnapshot = buildLoopClosureSnapshot({
        pipelineResult,
        evidenceWritebackResult,
        governanceClosedLoopResult,
        orchestrationPlan: nextOrchestrationPlan,
        cycleIndex: currentCycleIndex,
        webSearchClient
      });
      const progressAssessment = assessLoopProgress(previousLoopSnapshot, nextLoopSnapshot);
      noProgressCycleStreak = progressAssessment.hasProgress ? 0 : (noProgressCycleStreak + 1);
      loopOutcome = decideNextLoopAction({
        continueUntilBuildable,
        currentCycleIndex,
        maxCycleCount,
        noProgressCycleStreak,
        currentPlan: currentOrchestrationPlan,
        nextPlan: nextOrchestrationPlan,
        previousSnapshot: previousLoopSnapshot,
        nextSnapshot: nextLoopSnapshot,
        hasGovernanceClosedLoop: true
      });
      cyclePlanEntry.postCycleSnapshot = nextLoopSnapshot;
      cyclePlanEntry.progressSignals = progressAssessment.signals;
      cyclePlanEntry.progressScore = progressAssessment.score;
      cyclePlanEntry.progressClass = progressAssessment.progressClass;
      cyclePlanEntry.noProgressCycleStreak = noProgressCycleStreak;
      cyclePlanEntry.loopDecision = loopOutcome;
      progressArtifactPath = (await persistProgressSnapshot(outputDir, buildProgressSnapshot({
        orchestrationId,
        businessGoal,
        businessGoalSource,
        workbenchIntent: activeWorkbenchIntent,
        stageOrder: stageResults.map((item) => item.stageId),
        stageResults,
        pipelineSummary: responsePipelineResult?.pipelineSummary || pipelineResult?.pipelineSummary || null,
        evidenceWritebackResult,
        orchestrationStartedAtMs,
        status: loopOutcome.action === "continue" ? "running" : finalReturnedStatus,
        currentPhase: "governance_closed_loop",
        currentStageId: loopOutcome.action === "continue"
          ? nextOrchestrationPlan.stageOrder?.[0] || null
          : null,
        cycleIndex: currentCycleIndex,
        loopDecision: loopOutcome,
        cyclePlans,
        continueUntilBuildable,
        maxCycleCount,
        embedding: payload.embedding || null,
        webSearchBinding: webSearchClient?.summary || null
      }))) || progressArtifactPath;

      if (loopOutcome.action !== "continue") {
        break;
      }

      currentCycleIndex += 1;
      currentOrchestrationPlan = nextOrchestrationPlan;
      previousLoopSnapshot = nextLoopSnapshot;
    }

    const finalStageOrder = stageResults.map((item) => item.stageId);
    const orchestrationCompletedAtMs = Date.now();
    progressArtifactPath = (await persistProgressSnapshot(outputDir, buildProgressSnapshot({
      orchestrationId,
      businessGoal,
      businessGoalSource,
      workbenchIntent: activeWorkbenchIntent,
      stageOrder: finalStageOrder,
      stageResults,
      pipelineSummary: responsePipelineResult?.pipelineSummary || pipelineResult?.pipelineSummary || null,
      evidenceWritebackResult,
      orchestrationStartedAtMs,
      orchestrationCompletedAtMs,
      status: finalReturnedStatus,
      currentPhase: finalReturnedStatus,
      cycleIndex: currentCycleIndex,
      loopDecision: loopOutcome,
      cyclePlans,
      continueUntilBuildable,
      maxCycleCount,
      embedding: payload.embedding || null,
      webSearchBinding: webSearchClient?.summary || null,
      errorMessage: finalReturnedStatus === "blocked_preflight" ? currentOrchestrationPlan.reason : null
    }))) || progressArtifactPath;

    return buildOrchestrationResponse({
      orchestrationId,
      businessGoal,
      businessGoalSource,
      workbenchIntent: activeWorkbenchIntent,
      businessKnowledgeBaseResult,
      evidenceWritebackResult,
      pipelineResult: responsePipelineResult,
      governanceClosedLoopResult,
      stageResults,
      stageOrder: finalStageOrder,
      orchestrationPlan: currentOrchestrationPlan,
      progressArtifactPath,
      orchestrationStartedAtMs,
      orchestrationCompletedAtMs,
      orchestrationStatus: finalReturnedStatus,
      cyclePlans,
      loopOutcome,
      continueUntilBuildable,
      maxCycleCount,
      embedding: payload.embedding || null,
      webSearchBinding: webSearchClient?.summary || null,
      resumeSummary: {
        resumed: false,
        resumedFromStageId: null,
        previousCompletedStageCount: 0
      }
    });
  } catch (error) {
    const timeoutStageId = normalizeText(error?.message).startsWith("orchestration_stage_timeout:")
      ? normalizeText(error.message.split(":")[1])
      : null;
    await persistFailedOrchestrationProgress({
      outputDir,
      orchestrationId,
      businessGoal,
      businessGoalSource,
      workbenchIntent: activeWorkbenchIntent,
      stageOrder: currentOrchestrationPlan?.stageOrder || bootstrapStageOrder,
      stageResults,
      pipelineSummary: responsePipelineResult?.pipelineSummary || pipelineResult?.pipelineSummary || null,
      evidenceWritebackResult,
      orchestrationStartedAtMs,
      currentPhase: timeoutStageId
        ? "orchestration"
        : (stageResults.length > 0 ? "governance_closed_loop" : "bootstrap_pipeline"),
      failedStageId: timeoutStageId || (stageResults.length > 0 ? "governance_closed_loop" : "bootstrap_pipeline"),
      error,
      cycleIndex: currentCycleIndex,
      continueUntilBuildable,
      maxCycleCount,
      embedding: payload.embedding || null,
      webSearchBinding: webSearchClient?.summary || null
    });
    throw error;
  }
}

async function resumeWorkbenchHermesPackOrchestration({
  dkbAgent,
  frontchainAgent,
  tadNativeClient = null,
  hermesClient,
  payload = {}
} = {}) {
  if (!dkbAgent) {
    throw new Error("missing_dkb_agent");
  }
  if (!frontchainAgent) {
    throw new Error("missing_frontchain_agent");
  }
  const outputDir = normalizeOutputDir(payload.outputDir);
  if (!outputDir) {
    throw new Error("missing_output_dir");
  }

  const resumeContext = await loadOrchestrationResumeContext(outputDir);
  const harnessKind = resolveExecutionHarnessKindFromPayload({
    ...resumeContext.requestArtifact,
    ...payload
  });
  const executionHarnessClient = resolveExecutionHarnessClient({
    harnessKind,
    hermesClient,
    tadNativeClient
  });
  const resumeWorkbenchIntent = resumeContext.requestArtifact.workbenchIntent || null;
  const businessGoal = normalizeText(
    resumeWorkbenchIntent?.businessGoal || resumeContext.requestArtifact.businessGoal
  );
  const businessGoalSource = normalizeText(
    resumeWorkbenchIntent?.businessGoalSource || resumeContext.requestArtifact.businessGoalSource
  ) || null;
  const stageTimeoutMs = resolveExecutionHarnessStageTimeoutMs(executionHarnessClient, {
    ...resumeContext.requestArtifact,
    ...payload
  });
  const continueUntilBuildable = resumeContext.requestArtifact.continueUntilBuildable === true;
  const maxCycleCount = toPositiveInteger(resumeContext.requestArtifact.maxCycleCount, 3);
  const orchestrationId = normalizeText(resumeContext.requestArtifact.orchestrationId)
    || normalizeText(resumeContext.progressSnapshot.orchestrationId)
    || `hermes_orchestration_${Date.now()}`;

  if (!resumeContext.resumeStageId) {
    return buildOrchestrationResponse({
      orchestrationId,
      businessGoal,
      businessGoalSource,
      workbenchIntent: resumeWorkbenchIntent,
      businessKnowledgeBaseResult: resumeContext.businessKnowledgeBaseResult,
      evidenceWritebackResult: resumeContext.evidenceWritebackResult,
      pipelineResult: resumeContext.pipelineResult,
      governanceClosedLoopResult: resumeContext.governanceClosedLoopResult,
      stageResults: resumeContext.completedStageResults,
      stageOrder: resumeContext.stageOrder,
      orchestrationPlan: resumeContext.requestArtifact.orchestrationPlan || null,
      progressArtifactPath: path.join(outputDir, ORCHESTRATION_PROGRESS_FILE_NAME),
      orchestrationStartedAtMs: Date.parse(resumeContext.progressSnapshot.executionSummary?.startedAt || "") || Date.now(),
      orchestrationCompletedAtMs: Date.parse(resumeContext.progressSnapshot.executionSummary?.completedAt || "") || Date.now(),
      orchestrationStatus: resumeContext.progressSnapshot.status || "completed",
      continueUntilBuildable,
      maxCycleCount,
      embedding: resumeContext.requestArtifact.embedding || null,
      webSearchBinding: resumeContext.requestArtifact.webSearchBinding || null,
      resumeSummary: {
        resumed: true,
        resumedFromStageId: null,
        previousCompletedStageCount: resumeContext.completedStageResults.length
      }
    });
  }

  const mergedPayload = {
    ...resumeContext.requestArtifact,
    ...payload,
    outputDir,
    businessGoalResolution: {
      businessGoal,
      source: businessGoalSource
    },
    workbenchIntent: resolveWorkbenchIntent({
      ...resumeContext.requestArtifact,
      ...payload,
      businessGoal,
      businessConstraints: normalizeText(
        payload.businessConstraints
        || resumeWorkbenchIntent?.businessConstraints
        || resumeContext.requestArtifact.businessConstraints
      ) || "",
      workbenchIntent: resumeWorkbenchIntent
    }, "pack_bootstrap")
  };
  const orchestrationStages = resolveOrchestrationStagesByOrder(resumeContext.stageOrder);
  const orchestrationStartedAtMs = Date.parse(resumeContext.progressSnapshot.executionSummary?.startedAt || "") || Date.now();
  const stageResults = [...resumeContext.completedStageResults];
  try {
    const orchestrationRunResult = await runOrchestrationStageSequence({
      dkbAgent,
      tadNativeClient,
      hermesClient,
      payload: mergedPayload,
      stageTimeoutMs,
      orchestrationId,
      outputDir,
      businessGoal,
      businessKnowledgeBaseResult: resumeContext.businessKnowledgeBaseResult,
      pipelineResult: resumeContext.pipelineResult,
      stageResults,
      evidenceWritebackResult: resumeContext.evidenceWritebackResult,
      startStageIndex: resumeContext.startStageIndex,
      orchestrationStartedAtMs,
      orchestrationStages,
      cycleIndex: toPositiveInteger(resumeContext.requestArtifact.cycleIndex, 1),
      continueUntilBuildable,
      maxCycleCount,
      webSearchClient: null
    });
    const governanceClosedLoopResult = await buildGovernanceClosedLoopResult({
      dkbAgent,
      frontchainAgent,
      pipelineResult: resumeContext.pipelineResult,
      businessKnowledgeBaseResult: resumeContext.businessKnowledgeBaseResult,
      evidenceWritebackResult: orchestrationRunResult.evidenceWritebackResult,
      stageResults,
      outputDir
    });
    const orchestrationCompletedAtMs = Date.now();
    const progressArtifactPath = (await persistProgressSnapshot(outputDir, buildProgressSnapshot({
      orchestrationId,
      businessGoal,
      businessGoalSource,
      workbenchIntent: mergedPayload.workbenchIntent,
      stageOrder: resumeContext.stageOrder,
      stageResults,
      pipelineSummary: resumeContext.pipelineResult.pipelineSummary,
      evidenceWritebackResult: orchestrationRunResult.evidenceWritebackResult,
      orchestrationStartedAtMs,
      orchestrationCompletedAtMs,
      status: "completed",
      currentPhase: "completed",
      cycleIndex: toPositiveInteger(resumeContext.requestArtifact.cycleIndex, 1),
      continueUntilBuildable,
      maxCycleCount,
      embedding: resumeContext.requestArtifact.embedding || null,
      webSearchBinding: resumeContext.requestArtifact.webSearchBinding || null
    }))) || path.join(outputDir, ORCHESTRATION_PROGRESS_FILE_NAME);

    return buildOrchestrationResponse({
      orchestrationId,
      businessGoal,
      businessGoalSource,
      workbenchIntent: mergedPayload.workbenchIntent,
      businessKnowledgeBaseResult: resumeContext.businessKnowledgeBaseResult,
      evidenceWritebackResult: orchestrationRunResult.evidenceWritebackResult,
      pipelineResult: resumeContext.pipelineResult,
      governanceClosedLoopResult,
      stageResults,
      stageOrder: resumeContext.stageOrder,
      orchestrationPlan: resumeContext.requestArtifact.orchestrationPlan || null,
      progressArtifactPath,
      orchestrationStartedAtMs,
      orchestrationCompletedAtMs,
      orchestrationStatus: "completed",
      continueUntilBuildable,
      maxCycleCount,
      embedding: resumeContext.requestArtifact.embedding || null,
      webSearchBinding: resumeContext.requestArtifact.webSearchBinding || null,
      resumeSummary: {
        resumed: true,
        resumedFromStageId: resumeContext.resumeStageId,
        previousCompletedStageCount: resumeContext.completedStageResults.length
      }
    });
  } catch (error) {
    const timeoutStageId = normalizeText(error?.message).startsWith("orchestration_stage_timeout:")
      ? normalizeText(error.message.split(":")[1])
      : null;
    await persistFailedOrchestrationProgress({
      outputDir,
      orchestrationId,
      businessGoal,
      businessGoalSource,
      workbenchIntent: mergedPayload.workbenchIntent,
      stageOrder: resumeContext.stageOrder,
      stageResults,
      pipelineSummary: resumeContext.pipelineResult.pipelineSummary,
      evidenceWritebackResult: resumeContext.evidenceWritebackResult,
      orchestrationStartedAtMs,
      currentPhase: timeoutStageId ? "orchestration" : "governance_closed_loop",
      failedStageId: timeoutStageId || "governance_closed_loop",
      error,
      cycleIndex: toPositiveInteger(resumeContext.requestArtifact.cycleIndex, 1),
      continueUntilBuildable,
      maxCycleCount,
      embedding: resumeContext.requestArtifact.embedding || null,
      webSearchBinding: resumeContext.requestArtifact.webSearchBinding || null
    });
    throw error;
  }
}

module.exports = {
  ORCHESTRATION_ARTIFACT_FILE_NAMES,
  ORCHESTRATION_EVENT_LOG_FILE_NAME,
  ORCHESTRATION_PROGRESS_FILE_NAME,
  ORCHESTRATION_REQUEST_FILE_NAME,
  buildCycleExecutionSteering,
  buildStageAdaptiveLlmConfig,
  buildStageDynamicContextAssemblyOverride,
  buildResearchQueriesForItem,
  buildStageSteeredWorkbenchIntent,
  buildParallelAgentTaskWindows,
  loadWorkbenchHermesOrchestrationTrace,
  resolveAutonomousParallelLanePlan,
  resumeWorkbenchHermesPackOrchestration,
  runWorkbenchHermesPackOrchestration,
  tuneWebSearchBindingForExecutionSteering
};
