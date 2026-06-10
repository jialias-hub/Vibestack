"use strict";

const {
  buildWorkbenchTaskContract,
  getTaskDefinition
} = require("./task-contracts");
const { buildModelGovernancePolicy } = require("./model-governance");
const { buildGovernanceReviewDigest } = require("./governance-review");
const {
  buildPromptContextSourceContext,
  getContextAssemblyPolicy,
  CONTEXT_ASSEMBLY_POLICY_VERSION,
  shouldEmitSeparateGovernanceFeedbackSection
} = require("./context-assembler");

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function unique(values = []) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function shortenText(value, maxLength = 180) {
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

function projectMixedList(items, projector, maxItems = 6) {
  return compactList(items, maxItems)
    .map((item) => projector(item))
    .filter((item) => item && Object.keys(item).length > 0);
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
  if (entries.length === 0) {
    return null;
  }
  return Object.fromEntries(entries);
}

function normalizeLlmScopedBindings(value = null) {
  return normalizeLlmTaskBindings(value);
}

function buildLlmStrategyFromValue(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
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
  );

  if (taskBindings || stageBindings || focusBindings || roleBindings || defaultBinding) {
    return compactObject({
      defaultBinding,
      taskBindings,
      stageBindings,
      focusBindings,
      roleBindings
    });
  }

  const directBinding = normalizeLlmBinding(value);
  return directBinding
    ? {
      defaultBinding: directBinding
    }
    : null;
}

function denormalizeTaskBindingKey(value) {
  return normalizeText(value).toLowerCase();
}

function buildEnvTaskBindings(env = process.env) {
  const groupedBindings = new Map();
  const fieldMap = {
    PROVIDER_KIND: "providerKind",
    PROVIDER_BASE_URL: "providerBaseUrl",
    PROVIDER_API_KEY_ENV_NAME: "providerApiKeyEnvName",
    MODEL: "model",
    THINKING_TYPE: "thinkingType"
  };

  for (const [key, rawValue] of Object.entries(env || {})) {
    const match = key.match(/^TAD_OS_HERMES_(.+)_(PROVIDER_KIND|PROVIDER_BASE_URL|PROVIDER_API_KEY_ENV_NAME|MODEL|THINKING_TYPE)$/u);
    if (!match) {
      continue;
    }
    const taskBindingKey = denormalizeTaskBindingKey(match[1]);
    const fieldName = fieldMap[match[2]];
    const value = normalizeText(rawValue);
    if (!taskBindingKey || !fieldName || !value) {
      continue;
    }
    const current = groupedBindings.get(taskBindingKey) || {};
    current[fieldName] = value;
    groupedBindings.set(taskBindingKey, current);
  }

  if (groupedBindings.size === 0) {
    return null;
  }

  return compactObject(
    Object.fromEntries(
      Array.from(groupedBindings.entries())
        .map(([taskBindingKey, binding]) => [taskBindingKey, normalizeLlmBinding(binding)])
        .filter(([, binding]) => binding)
    )
  );
}

function normalizeLlmStrategy(payload = {}, env = process.env) {
  const explicitStrategy = buildLlmStrategyFromValue(payload.llmStrategy || payload.modelStrategy);
  const directBinding = buildLlmStrategyFromValue(payload.llmBinding || payload.modelConfig || payload.model_config);
  const envTaskBindings = buildEnvTaskBindings(env);
  const merged = compactObject({
    defaultBinding: directBinding?.defaultBinding || explicitStrategy?.defaultBinding || null,
    taskBindings: compactObject({
      ...(envTaskBindings || {}),
      ...(explicitStrategy?.taskBindings || {}),
      ...(directBinding?.taskBindings || {})
    }),
    stageBindings: compactObject({
      ...(explicitStrategy?.stageBindings || {}),
      ...(directBinding?.stageBindings || {})
    }),
    focusBindings: compactObject({
      ...(explicitStrategy?.focusBindings || {}),
      ...(directBinding?.focusBindings || {})
    }),
    roleBindings: compactObject({
      ...(explicitStrategy?.roleBindings || {}),
      ...(directBinding?.roleBindings || {})
    })
  });
  if (
    !merged.defaultBinding
    && (!merged.taskBindings || Object.keys(merged.taskBindings).length === 0)
    && (!merged.stageBindings || Object.keys(merged.stageBindings).length === 0)
    && (!merged.focusBindings || Object.keys(merged.focusBindings).length === 0)
    && (!merged.roleBindings || Object.keys(merged.roleBindings).length === 0)
  ) {
    return null;
  }
  return merged;
}

function resolveTaskLlmBinding(taskType, profile, llmStrategy = null) {
  if (!llmStrategy || typeof llmStrategy !== "object") {
    return {
      resolvedBinding: null,
      matchedTaskBindingKey: null,
      appliedScopes: []
    };
  }

  const taskBindings = llmStrategy.taskBindings || {};
  const matchedTaskBindingKey = normalizeText(taskType) && taskBindings[taskType]
    ? taskType
    : normalizeText(profile) && taskBindings[profile]
      ? profile
      : null;
  const taskScopedBinding = matchedTaskBindingKey ? taskBindings[matchedTaskBindingKey] : null;
  const resolvedBinding = compactObject({
    ...(llmStrategy.defaultBinding || {}),
    ...(taskScopedBinding || {})
  });

  return {
    resolvedBinding: Object.keys(resolvedBinding).length > 0 ? resolvedBinding : null,
    matchedTaskBindingKey,
    appliedScopes: [
      llmStrategy.defaultBinding ? "default" : null,
      taskScopedBinding ? `task:${matchedTaskBindingKey}` : null
    ].filter(Boolean)
  };
}

function summarizeLlmStrategy(llmStrategy = null, matchedTaskBindingKey = null) {
  if (!llmStrategy) {
    return null;
  }
  const taskBindingKeys = Object.keys(llmStrategy.taskBindings || {});
  const stageBindingKeys = Object.keys(llmStrategy.stageBindings || {});
  const focusBindingKeys = Object.keys(llmStrategy.focusBindings || {});
  const roleBindingKeys = Object.keys(llmStrategy.roleBindings || {});
  return compactObject({
    defaultBinding: llmStrategy.defaultBinding || null,
    taskBindingCount: taskBindingKeys.length,
    taskBindingKeys: taskBindingKeys.slice(0, 12),
    stageBindingCount: stageBindingKeys.length,
    stageBindingKeys: stageBindingKeys.slice(0, 12),
    focusBindingCount: focusBindingKeys.length,
    focusBindingKeys: focusBindingKeys.slice(0, 12),
    roleBindingCount: roleBindingKeys.length,
    roleBindingKeys: roleBindingKeys.slice(0, 12),
    matchedTaskBindingKey: matchedTaskBindingKey || null
  });
}

function firstNonEmptyString(...values) {
  for (const value of values) {
    const normalized = normalizeText(value);
    if (normalized) {
      return normalized;
    }
  }
  return "";
}

function summarizeSourceRoot(sourceRoot) {
  if (Array.isArray(sourceRoot)) {
    return sourceRoot.map((item) => normalizeText(item)).filter(Boolean);
  }
  return normalizeText(sourceRoot) || null;
}

function toNonNegativeInteger(value, fallback = null) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  const normalized = Math.trunc(numeric);
  return normalized >= 0 ? normalized : fallback;
}

function normalizeScopeLabels(values = [], maxItems = 8) {
  return unique(
    compactList(Array.isArray(values) ? values : [values], maxItems)
      .map((item) => normalizeText(item))
      .filter(Boolean)
  );
}

function normalizeContextAssemblyOverride(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return compactObject({
    historyCarryMode: normalizeText(value.historyCarryMode || value.history_carry_mode) || null,
    maxPromptQueueItems: toNonNegativeInteger(value.maxPromptQueueItems ?? value.max_prompt_queue_items, null),
    maxGovernanceFeedbackItems: toNonNegativeInteger(
      value.maxGovernanceFeedbackItems ?? value.max_governance_feedback_items,
      null
    ),
    maxExternalResearchItems: toNonNegativeInteger(
      value.maxExternalResearchItems ?? value.max_external_research_items,
      null
    ),
    maxExternalResearchFindingsPerItem: toNonNegativeInteger(
      value.maxExternalResearchFindingsPerItem ?? value.max_external_research_findings_per_item,
      null
    ),
    reason: normalizeText(value.reason) || null,
    appliedScopes: normalizeScopeLabels(value.appliedScopes || value.applied_scopes, 8)
  });
}

function sliceTrailingItems(items = [], limit = null) {
  if (!Array.isArray(items)) {
    return [];
  }
  if (!Number.isFinite(limit) || limit < 0) {
    return items;
  }
  if (limit === 0) {
    return [];
  }
  return items.slice(-limit);
}

function sliceLeadingItems(items = [], limit = null) {
  if (!Array.isArray(items)) {
    return [];
  }
  if (!Number.isFinite(limit) || limit < 0) {
    return items;
  }
  if (limit === 0) {
    return [];
  }
  return items.slice(0, limit);
}

function applyContextAssemblyOverride(context = {}, override = null) {
  const normalizedOverride = normalizeContextAssemblyOverride(override);
  if (!normalizedOverride) {
    return context;
  }

  const maxPromptQueueItems = normalizedOverride.maxPromptQueueItems;
  const maxGovernanceFeedbackItems = normalizedOverride.maxGovernanceFeedbackItems;
  const maxExternalResearchItems = normalizedOverride.maxExternalResearchItems;
  const maxExternalResearchFindingsPerItem = normalizedOverride.maxExternalResearchFindingsPerItem;

  return compactObject({
    ...context,
    governanceFeedback: Number.isFinite(maxGovernanceFeedbackItems)
      ? sliceTrailingItems(context.governanceFeedback || [], maxGovernanceFeedbackItems)
      : (context.governanceFeedback || null),
    agentTaskWindow: context.agentTaskWindow
      ? compactObject({
        ...context.agentTaskWindow,
        batchItems: Number.isFinite(maxPromptQueueItems)
          ? sliceLeadingItems(context.agentTaskWindow.batchItems || [], maxPromptQueueItems)
          : (context.agentTaskWindow.batchItems || null)
      })
      : null,
    agentTaskBus: context.agentTaskBus
      ? compactObject({
        ...context.agentTaskBus,
        activeTasks: Number.isFinite(maxPromptQueueItems)
          ? sliceLeadingItems(context.agentTaskBus.activeTasks || [], maxPromptQueueItems)
          : (context.agentTaskBus.activeTasks || null)
      })
      : null,
    externalResearch: context.externalResearch
      ? compactObject({
        ...context.externalResearch,
        items: Number.isFinite(maxExternalResearchItems)
          ? sliceLeadingItems(context.externalResearch.items || [], maxExternalResearchItems).map((item) => compactObject({
            ...item,
            findings: Number.isFinite(maxExternalResearchFindingsPerItem)
              ? sliceLeadingItems(item.findings || [], maxExternalResearchFindingsPerItem)
              : (item.findings || null)
          }))
          : (context.externalResearch.items || null)
      })
      : null
  });
}

function buildContextFocusRefs(context = {}) {
  const candidateIds = new Set();
  const queueItemIds = new Set();
  const sourceIds = new Set();
  const chunkIds = new Set();
  const conflictIds = new Set();

  const collectItem = (item = {}) => {
    const candidateId = normalizeText(item.candidateId || item.candidate_id);
    const queueItemId = normalizeText(item.queueItemId || item.queue_item_id);
    const sourceId = normalizeText(item.sourceId || item.source_id);
    const chunkId = normalizeText(item.chunkId || item.chunk_id);
    const conflictId = normalizeText(item.conflictId || item.conflict_id || item.boundaryConflictId || item.boundary_conflict_id);
    if (candidateId) {
      candidateIds.add(candidateId);
    }
    if (queueItemId) {
      queueItemIds.add(queueItemId);
    }
    if (sourceId) {
      sourceIds.add(sourceId);
    }
    if (chunkId) {
      chunkIds.add(chunkId);
    }
    if (conflictId) {
      conflictIds.add(conflictId);
    }
    for (const nestedCandidateId of compactList(item.candidateIds || item.candidate_ids, 8).map((entry) => normalizeText(entry)).filter(Boolean)) {
      candidateIds.add(nestedCandidateId);
    }
  };

  compactList(context.agentTaskWindow?.batchItems, 24).forEach(collectItem);
  compactList(context.agentTaskBus?.activeTasks, 24).forEach(collectItem);
  compactList(context.externalResearch?.items, 12).forEach(collectItem);

  return {
    candidateIds,
    queueItemIds,
    sourceIds,
    chunkIds,
    conflictIds,
    totalRefCount: candidateIds.size + queueItemIds.size + sourceIds.size + chunkIds.size + conflictIds.size
  };
}

function itemMatchesContextFocusRefs(item = {}, refs = null) {
  if (!refs || !item || typeof item !== "object") {
    return false;
  }
  const candidateId = normalizeText(item.candidateId || item.candidate_id);
  const queueItemId = normalizeText(item.queueItemId || item.queue_item_id);
  const sourceId = normalizeText(item.sourceId || item.source_id);
  const chunkId = normalizeText(item.chunkId || item.chunk_id);
  const conflictId = normalizeText(item.conflictId || item.conflict_id || item.boundaryConflictId || item.boundary_conflict_id);
  if (candidateId && refs.candidateIds.has(candidateId)) {
    return true;
  }
  if (queueItemId && refs.queueItemIds.has(queueItemId)) {
    return true;
  }
  if (sourceId && refs.sourceIds.has(sourceId)) {
    return true;
  }
  if (chunkId && refs.chunkIds.has(chunkId)) {
    return true;
  }
  if (conflictId && refs.conflictIds.has(conflictId)) {
    return true;
  }
  for (const nestedCandidateId of compactList(item.candidateIds || item.candidate_ids, 8).map((entry) => normalizeText(entry)).filter(Boolean)) {
    if (refs.candidateIds.has(nestedCandidateId)) {
      return true;
    }
  }
  return false;
}

function prioritizeContextRelevantItems(items = [], refs = null) {
  if (!Array.isArray(items) || items.length === 0 || !refs || refs.totalRefCount <= 0) {
    return Array.isArray(items) ? items : [];
  }
  const matched = [];
  const unmatched = [];
  for (const item of items) {
    if (itemMatchesContextFocusRefs(item, refs)) {
      matched.push(item);
    } else {
      unmatched.push(item);
    }
  }
  return [...matched, ...unmatched];
}

function slicePrioritizedRelevantItems(items = [], refs = null, limit = null, relevantOnly = false) {
  const prioritized = prioritizeContextRelevantItems(items, refs);
  const relevantItems = prioritized.filter((item) => itemMatchesContextFocusRefs(item, refs));
  const baseItems = relevantOnly && relevantItems.length > 0
    ? relevantItems
    : prioritized;
  if (!Number.isFinite(limit) || limit < 0) {
    return baseItems;
  }
  if (limit === 0) {
    return [];
  }
  if (relevantOnly && relevantItems.length > 0) {
    return relevantItems.slice(0, limit);
  }
  return baseItems.slice(0, limit);
}

function buildGovernanceFeedbackSelectionContext(context = {}) {
  const stageId = normalizeText(
    context.agentTaskWindow?.stageId
    || context.agentTaskBus?.stageId
    || context.externalResearch?.stageId
  ) || null;
  const queueKinds = new Set(
    [
      ...compactList(context.agentTaskWindow?.batchItems, 24).map((item) => normalizeText(item.queueKind)),
      ...compactList(context.agentTaskBus?.activeTasks, 24).map((item) => normalizeText(item.queueKind))
    ].filter(Boolean)
  );
  return {
    stageId,
    queueKinds
  };
}

function matchesGovernanceFeedbackStage(taskType = "", stageId = "") {
  const normalizedTaskType = normalizeText(taskType);
  const normalizedStageId = normalizeText(stageId);
  if (!normalizedTaskType || !normalizedStageId) {
    return false;
  }
  if (normalizedStageId === "evidence_resolve") {
    return ["evidence_collect", "evidence_resolve"].includes(normalizedTaskType);
  }
  if (normalizedStageId === "conflict_review") {
    return normalizedTaskType === "conflict_review";
  }
  if (normalizedStageId === "pack_synthesize") {
    return ["pack_synthesize", "cross_review"].includes(normalizedTaskType);
  }
  return normalizedTaskType === normalizedStageId;
}

function matchesGovernanceFeedbackQueueKinds(taskType = "", queueKinds = new Set()) {
  const normalizedTaskType = normalizeText(taskType);
  if (!normalizedTaskType || !(queueKinds instanceof Set) || queueKinds.size === 0) {
    return false;
  }
  if (queueKinds.has("evidence_gap_resolution")) {
    return ["evidence_collect", "evidence_resolve"].includes(normalizedTaskType);
  }
  if (queueKinds.has("boundary_clarification")) {
    return ["evidence_resolve", "conflict_review"].includes(normalizedTaskType);
  }
  if (queueKinds.has("conflict_review")) {
    return normalizedTaskType === "conflict_review";
  }
  return false;
}

function scoreGovernanceFeedbackItem(item = {}, refs = null, selectionContext = null) {
  const evidenceBacklinks = compactList(item.evidenceBacklinks || []);
  const priorityQueue = compactList(item.priorityQueue || []);
  const backlinkMatchCount = evidenceBacklinks.filter((entry) => itemMatchesContextFocusRefs(entry, refs)).length;
  const priorityMatchCount = priorityQueue.filter((entry) => itemMatchesContextFocusRefs(entry, refs)).length;
  const rejectedBoost = normalizeText(item.trustDecision) === "rejected" ? 20 : 0;
  const stageBoost = matchesGovernanceFeedbackStage(item.taskType, selectionContext?.stageId) ? 18 : 0;
  const queueBoost = matchesGovernanceFeedbackQueueKinds(item.taskType, selectionContext?.queueKinds) ? 12 : 0;
  return (backlinkMatchCount * 100) + (priorityMatchCount * 60) + rejectedBoost + stageBoost + queueBoost;
}

function prioritizeGovernanceFeedbackItems(items = [], refs = null, context = {}) {
  const feedbackItems = compactList(items);
  if (feedbackItems.length <= 1) {
    return feedbackItems;
  }
  const selectionContext = buildGovernanceFeedbackSelectionContext(context);
  return feedbackItems
    .map((item, index) => ({
      item,
      index,
      score: scoreGovernanceFeedbackItem(item, refs, selectionContext)
    }))
    .sort((left, right) => {
      if (left.score !== right.score) {
        return right.score - left.score;
      }
      return left.index - right.index;
    })
    .map((entry) => entry.item);
}

function applyContextFragmentSelection(context = {}, override = null) {
  const normalizedOverride = normalizeContextAssemblyOverride(override);
  if (!normalizedOverride) {
    return context;
  }
  const refs = buildContextFocusRefs(context);
  if (refs.totalRefCount <= 0) {
    return context;
  }

  const maxPromptQueueItems = normalizedOverride.maxPromptQueueItems;
  const maxExternalResearchItems = normalizedOverride.maxExternalResearchItems;

  const stageResults = context.stageResults || {};
  const nextPdeInputContract = context.pdeInputContract
    ? compactObject({
      ...context.pdeInputContract,
      sampleRuleGovernanceLoopRefs: slicePrioritizedRelevantItems(
        context.pdeInputContract.sampleRuleGovernanceLoopRefs || [],
        refs,
        maxPromptQueueItems,
        true
      )
    })
    : null;

  const nextPolicyContext = context.policyContext
    ? compactObject({
      ...context.policyContext,
      sampleDecisionRefs: slicePrioritizedRelevantItems(
        context.policyContext.sampleDecisionRefs || [],
        refs,
        maxPromptQueueItems,
        true
      ),
      samplePatchChangeRefs: slicePrioritizedRelevantItems(
        context.policyContext.samplePatchChangeRefs || [],
        refs,
        maxPromptQueueItems,
        true
      )
    })
    : null;

  const nextEvidenceWriteback = stageResults.evidenceWriteback
    ? compactObject({
      ...stageResults.evidenceWriteback,
      sampleWritebackItems: slicePrioritizedRelevantItems(
        stageResults.evidenceWriteback.sampleWritebackItems || [],
        refs,
        maxPromptQueueItems,
        true
      ),
      sampleCandidateTaskQueue: slicePrioritizedRelevantItems(
        stageResults.evidenceWriteback.sampleCandidateTaskQueue || [],
        refs,
        maxPromptQueueItems,
        true
      ),
      externalResearchSummary: stageResults.evidenceWriteback.externalResearchSummary
        ? compactObject({
          ...stageResults.evidenceWriteback.externalResearchSummary,
          recentItems: slicePrioritizedRelevantItems(
            stageResults.evidenceWriteback.externalResearchSummary.recentItems || [],
            refs,
            maxExternalResearchItems,
            true
          )
        })
        : null
    })
    : null;

  const nextEvidenceResolution = stageResults.evidenceResolution
    ? compactObject({
      ...stageResults.evidenceResolution,
      sampleVerifiedFindings: slicePrioritizedRelevantItems(
        stageResults.evidenceResolution.sampleVerifiedFindings || [],
        refs,
        maxPromptQueueItems,
        true
      ),
      sampleUnresolvedGaps: slicePrioritizedRelevantItems(
        stageResults.evidenceResolution.sampleUnresolvedGaps || [],
        refs,
        maxPromptQueueItems,
        true
      ),
      sampleConflictInputs: slicePrioritizedRelevantItems(
        stageResults.evidenceResolution.sampleConflictInputs || [],
        refs,
        maxPromptQueueItems,
        true
      ),
      sampleSourceCandidates: slicePrioritizedRelevantItems(
        stageResults.evidenceResolution.sampleSourceCandidates || [],
        refs,
        maxPromptQueueItems,
        true
      )
    })
    : null;

  const nextConflictReview = stageResults.conflictReview
    ? compactObject({
      ...stageResults.conflictReview,
      sampleConfirmedConflicts: slicePrioritizedRelevantItems(
        stageResults.conflictReview.sampleConfirmedConflicts || [],
        refs,
        maxPromptQueueItems,
        true
      ),
      sampleFalseConflicts: slicePrioritizedRelevantItems(
        stageResults.conflictReview.sampleFalseConflicts || [],
        refs,
        maxPromptQueueItems,
        true
      ),
      sampleBoundaryConflicts: slicePrioritizedRelevantItems(
        stageResults.conflictReview.sampleBoundaryConflicts || [],
        refs,
        maxPromptQueueItems,
        true
      )
    })
    : null;

  const nextKnowledgeBase = stageResults.knowledgeBase
    ? compactObject({
      ...stageResults.knowledgeBase,
      entryGovernanceLoop: stageResults.knowledgeBase.entryGovernanceLoop
        ? compactObject({
          ...stageResults.knowledgeBase.entryGovernanceLoop,
          sampleEntryQueue: slicePrioritizedRelevantItems(
            stageResults.knowledgeBase.entryGovernanceLoop.sampleEntryQueue || [],
            refs,
            maxPromptQueueItems,
            true
          )
        })
        : null
    })
    : null;

  const nextStrategy = stageResults.strategy
    ? compactObject({
      ...stageResults.strategy,
      candidateDecisions: slicePrioritizedRelevantItems(
        stageResults.strategy.candidateDecisions || [],
        refs,
        maxPromptQueueItems,
        true
      )
    })
    : null;

  const nextPatch = stageResults.patch
    ? compactObject({
      ...stageResults.patch,
      candidateChanges: slicePrioritizedRelevantItems(
        stageResults.patch.candidateChanges || [],
        refs,
        maxPromptQueueItems,
        true
      )
    })
    : null;

  const governanceFeedback = compactList(context.governanceFeedback || []);
  const prioritizedGovernanceFeedback = prioritizeGovernanceFeedbackItems(governanceFeedback, refs, context);

  return compactObject({
    ...context,
    pdeInputContract: nextPdeInputContract,
    policyContext: nextPolicyContext,
    governanceFeedback: prioritizedGovernanceFeedback,
    stageResults: compactObject({
      ...stageResults,
      strategy: nextStrategy,
      patch: nextPatch,
      knowledgeBase: nextKnowledgeBase,
      evidenceWriteback: nextEvidenceWriteback,
      evidenceResolution: nextEvidenceResolution,
      conflictReview: nextConflictReview
    })
  });
}

function humanizeScopeToken(value) {
  const normalized = normalizeText(value)
    .replace(/[_-]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  return normalized ? shortenText(normalized, 60) : "";
}

function looksLikeActionGoal(value) {
  const normalized = normalizeText(value);
  if (!normalized) {
    return false;
  }
  return /建立|构建|搭建|生成|形成|编制|整理|审查|评审|补证据|核查|排查|裁决|优化|推进|复审|装配/iu.test(normalized);
}

function buildAttachedDocumentScopeHint(payload = {}) {
  const documentNames = Array.isArray(payload.attachedDocuments)
    ? payload.attachedDocuments
      .map((item) => humanizeScopeToken(item?.name))
      .filter(Boolean)
    : [];
  if (documentNames.length === 0) {
    return "";
  }
  if (documentNames.length === 1) {
    return documentNames[0];
  }
  return `${documentNames.slice(0, 2).join("、")}${documentNames.length > 2 ? ` 等 ${documentNames.length} 份资料` : ""}`;
}

function buildGoalScopeHints(payload = {}) {
  const knowledgeScope = payload.businessKnowledgeBase?.knowledgeScope
    || payload.businessKnowledgeBase?.knowledgeBase?.knowledgeScope
    || {};
  const pdePackCandidate = payload.pdeInputContract?.packCandidate || {};
  const sourceSummary = payload.sourceCandidatePool?.sourceSummary || {};
  const attachedDocumentHint = buildAttachedDocumentScopeHint(payload);
  return unique([
    humanizeScopeToken(pdePackCandidate.packName),
    humanizeScopeToken(knowledgeScope.projectId),
    humanizeScopeToken(knowledgeScope.domainId),
    humanizeScopeToken(sourceSummary.projectId),
    humanizeScopeToken(attachedDocumentHint)
  ]).slice(0, 3);
}

function buildTaskGoalTemplate(payload = {}, taskType = "pack_bootstrap") {
  if (taskType === "evidence_collect" || taskType === "evidence_resolve") {
    return "围绕当前资料完成补证据、来源核查和证据回写";
  }
  if (taskType === "conflict_review") {
    return "围绕当前资料完成冲突审查、真假冲突判断和裁决建议";
  }
  if (taskType === "pack_synthesize") {
    return "综合当前可信输入形成可审查的初版业务包";
  }
  if (taskType === "cross_review") {
    return "对当前多角色结果做交叉复审并给出最终建议";
  }
  if (taskType === "pack_review") {
    return "审查当前前置链结果并指出关键风险与下一步";
  }
  if (taskType === "pack_optimize") {
    return "基于当前前置链结果给出最小可执行优化";
  }

  const conflictCount = Array.isArray(payload.semanticGrading?.conflictFindings)
    ? payload.semanticGrading.conflictFindings.length
    : 0;
  const gapCount = Array.isArray(payload.semanticGrading?.evidenceGaps)
    ? payload.semanticGrading.evidenceGaps.length
    : 0;
  if (conflictCount > 0 || gapCount > 0 || payload.evidenceWriteback?.evidenceWriteback) {
    return "围绕当前资料完成补证据、冲突排查并推进到可审查的业务包候选";
  }
  return "基于当前资料建立可审查的初版业务包";
}

function resolveWorkbenchBusinessGoal(payload = {}, taskType = "pack_bootstrap") {
  const preResolvedGoal = normalizeText(
    payload.workbenchIntent?.businessGoal
    || payload.workbenchIntent?.goal
    || payload.businessGoalResolution?.businessGoal
    || payload.businessGoalResolution?.goal
    || payload.resolvedBusinessGoal
  );
  const preResolvedSource = normalizeText(
    payload.workbenchIntent?.businessGoalResolution?.source
    || payload.workbenchIntent?.source
    || payload.businessGoalResolution?.source
    || payload.businessGoalSource
  );
  if (preResolvedGoal) {
    return {
      businessGoal: preResolvedGoal,
      source: preResolvedSource || "resolved",
      scopeHints: buildGoalScopeHints(payload),
      seed: normalizeText(payload.businessGoalResolution?.seed) || null
    };
  }

  const explicitBusinessGoal = normalizeText(payload.businessGoal);
  if (explicitBusinessGoal) {
    return {
      businessGoal: explicitBusinessGoal,
      source: "explicit",
      scopeHints: buildGoalScopeHints(payload),
      seed: null
    };
  }

  const contextualSeed = firstNonEmptyString(
    payload.pdeInputContract?.packCandidate?.sourceQuery,
    payload.sourceCandidatePool?.sourceSummary?.intakePurpose
  );
  if (looksLikeActionGoal(contextualSeed)) {
    return {
      businessGoal: shortenText(contextualSeed, 180),
      source: "context_seed",
      scopeHints: buildGoalScopeHints(payload),
      seed: shortenText(contextualSeed, 120)
    };
  }

  const taskGoalTemplate = buildTaskGoalTemplate(payload, taskType);
  const scopeHints = buildGoalScopeHints(payload);
  const businessGoal = scopeHints.length > 0
    ? `${taskGoalTemplate}，范围聚焦在 ${scopeHints.join(" / ")}。`
    : `${taskGoalTemplate}。`;
  return {
    businessGoal,
    source: "inferred",
    scopeHints,
    seed: shortenText(contextualSeed, 120) || null
  };
}

function normalizeStringList(value, maxItems = 6) {
  if (Array.isArray(value)) {
    return compactList(
      value
        .map((item) => normalizeText(item))
        .filter(Boolean),
      maxItems
    );
  }
  if (typeof value === "string") {
    return compactList(
      value
        .split(/[;\n；]+/u)
        .map((item) => normalizeText(item))
        .filter(Boolean),
      maxItems
    );
  }
  return [];
}

function snapshotMentions(snapshot = null, pattern) {
  if (!snapshot || typeof snapshot !== "object") {
    return false;
  }
  const matcher = pattern instanceof RegExp ? pattern : new RegExp(normalizeText(pattern), "iu");
  const fields = [
    snapshot.nextStage,
    snapshot.proceedCondition,
    ...(Array.isArray(snapshot.openRisks) ? snapshot.openRisks : [])
  ];
  return fields.some((item) => matcher.test(normalizeText(item)));
}

function collectRawTrustSnapshots(payload = {}) {
  return [
    payload.knowledgeBase?.trustSnapshot || null,
    payload.semanticGrading?.semanticGrading?.trustSnapshot || null,
    payload.buildStrategy?.buildStrategyDraft?.trustSnapshot || null,
    payload.packPatch?.patchCandidate?.trustSnapshot || null,
    payload.blueprintCandidate?.blueprintCandidate?.trustSnapshot || payload.blueprintCandidate?.trustSnapshot || null,
    payload.assetGraphCandidate?.assetGraphCandidate?.trustSnapshot || payload.assetGraphCandidate?.trustSnapshot || null,
    payload.assetBundleCandidate?.assetBundleCandidate?.trustSnapshot || payload.assetBundleCandidate?.trustSnapshot || null,
    payload.trustContext?.pipelineCurrentTrustSnapshot || null,
    payload.trustContext?.knowledgeBase || null,
    payload.trustContext?.semantic || null,
    payload.trustContext?.strategy || null,
    payload.trustContext?.patch || null,
    payload.trustContext?.blueprint || null,
    payload.trustContext?.assetGraph || null,
    payload.trustContext?.assetBundle || null
  ].filter((item) => item && typeof item === "object");
}

function collectRawSafetyBoundaries(payload = {}) {
  return [
    payload.sourceCandidatePool?.candidatePool?.safetyBoundary || null,
    payload.knowledgeBase?.safetyBoundary || null,
    payload.semanticGrading?.semanticGrading?.safetyBoundary || null,
    payload.buildStrategy?.buildStrategyDraft?.safetyBoundary || null,
    payload.packPatch?.patchCandidate?.safetyBoundary || null,
    payload.evidenceWriteback?.safetyBoundary || null
  ].filter((item) => item && typeof item === "object");
}

function resolveWorkbenchBusinessConstraints(payload = {}) {
  const allowPreResolved = payload.forceRefreshIntent !== true;
  const preResolvedConstraints = normalizeText(
    payload.workbenchIntent?.businessConstraints
    || payload.businessConstraintsResolution?.businessConstraints
    || payload.businessConstraintsResolution?.constraints
  );
  const preResolvedSource = normalizeText(
    payload.workbenchIntent?.businessConstraintsResolution?.source
    || payload.businessConstraintsResolution?.source
  );
  const preResolvedSignals = normalizeStringList(
    payload.workbenchIntent?.businessConstraintsResolution?.signals
    || payload.businessConstraintsResolution?.signals
  );
  if (allowPreResolved && preResolvedConstraints) {
    return {
      businessConstraints: preResolvedConstraints,
      source: preResolvedSource || "resolved",
      signals: preResolvedSignals
    };
  }

  const explicitBusinessConstraints = normalizeText(payload.businessConstraints);
  if (explicitBusinessConstraints) {
    return {
      businessConstraints: explicitBusinessConstraints,
      source: "explicit",
      signals: []
    };
  }

  const constraints = [];
  const signals = [];
  const trustSnapshots = collectRawTrustSnapshots(payload);
  const safetyBoundaries = collectRawSafetyBoundaries(payload);
  const knowledgeIsolationBlocked = payload.knowledgeBase?.isolationBoundary?.isolated === false;
  const hasUnresolvedTrustRisk = trustSnapshots.some((snapshot) => (
    snapshot?.canProceed === false
    || snapshot?.humanReviewRequired === true
    || snapshotMentions(snapshot, /(evidence|conflict|boundary|review|审批|证据|冲突|边界)/iu)
  ));
  const requiresHumanApproval = safetyBoundaries.some((item) => item.requiresHumanApproval === true)
    || trustSnapshots.some((snapshot) => snapshot?.humanReviewRequired === true);
  const hasNonPublishBoundary = safetyBoundaries.some((item) => (
    item.canPublish === false
    || item.canAffectPack === false
    || item.canGeneratePackPatch === false
  ));
  const hasRuntimeBoundary = safetyBoundaries.some((item) => (
    item.runtimeTouched === false
    || item.canCompileRuntime === false
  ));

  if (knowledgeIsolationBlocked) {
    constraints.push("优先守住资料隔离和范围边界，混入内容不能进入业务包候选。");
    signals.push("knowledge_isolation");
  }
  if (hasRuntimeBoundary) {
    constraints.push("不要触碰运行链或编译动作，只在前置链内推进可信判断。");
    signals.push("frontchain_only");
  }
  if (hasNonPublishBoundary) {
    constraints.push("不要直接发布或改写正式包，只输出候选、审查结论和后续动作。");
    signals.push("candidate_only");
  }
  if (requiresHumanApproval) {
    constraints.push("不要越过人工审批，仍需人工确认的项必须明确保留。");
    signals.push("human_review_required");
  }
  if (hasUnresolvedTrustRisk) {
    constraints.push("证据缺口、冲突项和范围不清项未解决前，不要强行判定完成。");
    signals.push("keep_unresolved");
  }

  return {
    businessConstraints: unique(constraints).slice(0, 4).join("；"),
    source: constraints.length > 0 ? "inferred" : null,
    signals: unique(signals).slice(0, 6)
  };
}

function resolveWorkbenchReviewFocus(payload = {}) {
  const allowPreResolved = payload.forceRefreshIntent !== true;
  const preResolvedReviewFocus = normalizeStringList(
    payload.workbenchIntent?.reviewFocus
    || payload.reviewFocusResolution?.reviewFocus
    || payload.reviewFocusResolution?.focus
  );
  const preResolvedSource = normalizeText(
    payload.workbenchIntent?.reviewFocusResolution?.source
    || payload.reviewFocusResolution?.source
  );
  const preResolvedSignals = normalizeStringList(
    payload.workbenchIntent?.reviewFocusResolution?.signals
    || payload.reviewFocusResolution?.signals
  );
  if (allowPreResolved && preResolvedReviewFocus.length > 0) {
    return {
      reviewFocus: preResolvedReviewFocus,
      source: preResolvedSource || "resolved",
      signals: preResolvedSignals
    };
  }

  const explicitReviewFocus = normalizeStringList(payload.reviewFocus || payload.initialReviewFocus);
  if (explicitReviewFocus.length > 0) {
    return {
      reviewFocus: explicitReviewFocus,
      source: "explicit",
      signals: []
    };
  }

  const reviewFocus = [];
  const signals = [];
  const evidenceGapCount = Array.isArray(payload.semanticGrading?.evidenceGaps)
    ? payload.semanticGrading.evidenceGaps.length
    : Number(payload.evidenceWriteback?.candidateTaskQueueSummary?.evidenceGapItemCount || 0);
  const conflictCount = Array.isArray(payload.semanticGrading?.conflictFindings)
    ? payload.semanticGrading.conflictFindings.length
    : Number(payload.evidenceWriteback?.candidateTaskQueueSummary?.conflictItemCount || 0);
  const boundaryCount = Array.isArray(payload.semanticGrading?.boundaryQuestions)
    ? payload.semanticGrading.boundaryQuestions.length
    : Number(payload.evidenceWriteback?.candidateTaskQueueSummary?.boundaryItemCount || 0);
  const reviewPriorityCount = Array.isArray(payload.reviewWorkbench?.priorityQueue)
    ? payload.reviewWorkbench.priorityQueue.length
    : 0;
  const knowledgeIsolationBlocked = payload.knowledgeBase?.isolationBoundary?.isolated === false;
  const trustSnapshots = collectRawTrustSnapshots(payload);

  if (knowledgeIsolationBlocked || boundaryCount > 0 || trustSnapshots.some((snapshot) => snapshotMentions(snapshot, /(boundary|scope|边界|范围)/iu))) {
    reviewFocus.push("资料隔离与范围边界");
    signals.push("boundary");
  }
  if (evidenceGapCount > 0 || trustSnapshots.some((snapshot) => snapshotMentions(snapshot, /(evidence|证据)/iu))) {
    reviewFocus.push("证据缺口与来源核查");
    signals.push("evidence");
  }
  if (conflictCount > 0 || trustSnapshots.some((snapshot) => snapshotMentions(snapshot, /(conflict|冲突)/iu))) {
    reviewFocus.push("真假冲突与裁决条件");
    signals.push("conflict");
  }
  if (
    reviewPriorityCount > 0
    || trustSnapshots.some((snapshot) => snapshot?.humanReviewRequired === true)
    || trustSnapshots.some((snapshot) => snapshotMentions(snapshot, /(review|审批|复核)/iu))
  ) {
    reviewFocus.push("人工审批前置项与高优先级队列");
    signals.push("review");
  }
  if (
    Number(payload.packPatch?.patchCandidateSummary?.candidateChangeCount || 0) > 0
    || normalizeText(payload.blueprintCandidate?.compilationGate?.status) === "ready_for_blueprint_compilation"
  ) {
    reviewFocus.push("可综合建包项与当前阻断项");
    signals.push("synthesis");
  }

  return {
    reviewFocus: unique(reviewFocus).slice(0, 5),
    source: reviewFocus.length > 0 ? "inferred" : null,
    signals: unique(signals).slice(0, 6)
  };
}

function resolveWorkbenchNextActionBias(payload = {}, reviewFocusResolution = null) {
  const allowPreResolved = payload.forceRefreshIntent !== true;
  const preResolvedNextActionBias = normalizeText(
    payload.workbenchIntent?.nextActionBias
    || payload.nextActionBiasResolution?.nextActionBias
    || payload.nextActionBiasResolution?.bias
  );
  const preResolvedSource = normalizeText(
    payload.workbenchIntent?.nextActionBiasResolution?.source
    || payload.nextActionBiasResolution?.source
  );
  const preResolvedSignals = normalizeStringList(
    payload.workbenchIntent?.nextActionBiasResolution?.signals
    || payload.nextActionBiasResolution?.signals
  );
  if (allowPreResolved && preResolvedNextActionBias) {
    return {
      nextActionBias: preResolvedNextActionBias,
      source: preResolvedSource || "resolved",
      signals: preResolvedSignals
    };
  }

  const explicitNextActionBias = normalizeText(payload.nextActionBias);
  if (explicitNextActionBias) {
    return {
      nextActionBias: explicitNextActionBias,
      source: "explicit",
      signals: []
    };
  }

  const signals = normalizeStringList(reviewFocusResolution?.signals, 6);
  if (signals.includes("boundary")) {
    return {
      nextActionBias: "boundary_first",
      source: "inferred",
      signals: ["boundary"]
    };
  }
  if (signals.includes("evidence")) {
    return {
      nextActionBias: "evidence_first",
      source: "inferred",
      signals: ["evidence"]
    };
  }
  if (signals.includes("conflict")) {
    return {
      nextActionBias: "conflict_first",
      source: "inferred",
      signals: ["conflict"]
    };
  }
  if (signals.includes("review")) {
    return {
      nextActionBias: "review_first",
      source: "inferred",
      signals: ["review"]
    };
  }
  if (signals.includes("synthesis")) {
    return {
      nextActionBias: "synthesize_when_ready",
      source: "inferred",
      signals: ["synthesis"]
    };
  }
  return {
    nextActionBias: null,
    source: null,
    signals: []
  };
}

function describeNextActionBias(nextActionBias) {
  switch (normalizeText(nextActionBias)) {
    case "boundary_first":
      return "先处理资料隔离和范围边界，再继续后续判断。";
    case "evidence_first":
      return "先补证据和做来源核查，再进入后续裁决。";
    case "conflict_first":
      return "先做真假冲突判定，再决定是否综合建包。";
    case "review_first":
      return "先处理人工审批前置项和高优先级问题。";
    case "synthesize_when_ready":
      return "当前优先把可综合建包的输入整理完整，条件满足后再综合。";
    default:
      return "";
  }
}

function resolveWorkbenchIntent(payload = {}, taskType = "pack_bootstrap") {
  const businessGoalResolution = resolveWorkbenchBusinessGoal(payload, taskType);
  const businessConstraintsResolution = resolveWorkbenchBusinessConstraints(payload);
  const reviewFocusResolution = resolveWorkbenchReviewFocus(payload);
  const nextActionBiasResolution = resolveWorkbenchNextActionBias(payload, reviewFocusResolution);
  const explicitBusinessGoal = payload.explicitBusinessGoal !== undefined
    ? normalizeText(payload.explicitBusinessGoal)
    : payload.workbenchIntent?.explicitBusinessGoal !== undefined
      ? normalizeText(payload.workbenchIntent?.explicitBusinessGoal)
      : normalizeText(payload.businessGoal);
  const explicitBusinessConstraints = payload.explicitBusinessConstraints !== undefined
    ? normalizeText(payload.explicitBusinessConstraints)
    : payload.workbenchIntent?.explicitBusinessConstraints !== undefined
      ? normalizeText(payload.workbenchIntent?.explicitBusinessConstraints)
      : normalizeText(payload.businessConstraints);
  return {
    schemaVersion: "tad_os_workbench_intent_v1",
    businessGoal: businessGoalResolution.businessGoal || null,
    businessConstraints: businessConstraintsResolution.businessConstraints || null,
    reviewFocus: compactList(reviewFocusResolution.reviewFocus, 5),
    nextActionBias: nextActionBiasResolution.nextActionBias || null,
    explicitBusinessGoal: explicitBusinessGoal || null,
    explicitBusinessConstraints: explicitBusinessConstraints || null,
    businessGoalResolution: compactObject({
      source: businessGoalResolution.source || null,
      seed: businessGoalResolution.seed || null,
      scopeHints: compactList(businessGoalResolution.scopeHints, 3)
    }),
    businessConstraintsResolution: compactObject({
      source: businessConstraintsResolution.source || null,
      signals: compactList(businessConstraintsResolution.signals, 6)
    }),
    reviewFocusResolution: compactObject({
      source: reviewFocusResolution.source || null,
      signals: compactList(reviewFocusResolution.signals, 6)
    }),
    nextActionBiasResolution: compactObject({
      source: nextActionBiasResolution.source || null,
      signals: compactList(nextActionBiasResolution.signals, 6)
    })
  };
}

function summarizeDistribution(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return compactObject(
    Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => Number.isFinite(item) || typeof item === "boolean" || normalizeText(item))
        .slice(0, 12)
        .map(([key, item]) => [key, typeof item === "string" ? shortenText(item, 80) : item])
    )
  );
}

function summarizeSafetyBoundary(value = {}) {
  if (!value || typeof value !== "object") {
    return null;
  }
  return compactObject({
    lifecycle: normalizeText(value.lifecycle) || null,
    canAffectPack: value.canAffectPack,
    requiresHumanApproval: value.requiresHumanApproval,
    runtimeTouched: value.runtimeTouched,
    canPublish: value.canPublish,
    canCompileRuntime: value.canCompileRuntime,
    canGeneratePackPatch: value.canGeneratePackPatch
  });
}

function summarizeTrustSnapshot(value = null) {
  if (!value || typeof value !== "object") {
    return null;
  }
  return compactObject({
    trustState: normalizeText(value.trustState) || null,
    trustedSignals: compactList(value.trustedSignals, 6).map((item) => shortenText(item, 120)),
    openRisks: compactList(value.openRisks, 6).map((item) => shortenText(item, 120)),
    humanReviewRequired: value.humanReviewRequired,
    canProceed: value.canProceed,
    nextStage: normalizeText(value.nextStage) || null,
    proceedCondition: shortenText(value.proceedCondition, 180) || null
  });
}

function summarizeTargetSystemRef(value = null) {
  if (!value) {
    return null;
  }
  if (typeof value === "string") {
    return shortenText(value, 120) || null;
  }
  if (typeof value !== "object") {
    return null;
  }
  return compactObject({
    systemId: normalizeText(value.systemId) || null,
    systemType: normalizeText(value.systemType) || null,
    label: shortenText(value.label, 80) || null,
    role: normalizeText(value.role) || null
  });
}

function summarizePolicyContextSummary(value = null) {
  if (!value || typeof value !== "object") {
    return null;
  }
  return compactObject({
    contextCount: value.contextCount ?? null,
    contextIds: compactList(unique(value.contextIds), 8),
    coverageByIntendedOutput: summarizeDistribution(value.coverageByIntendedOutput)
  });
}

function summarizeDistribution(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value)
      .map(([key, count]) => [normalizeText(key), Number(count) || 0])
      .filter(([key, count]) => key && count > 0)
  );
}

function mergeDistributionCounts(target = {}, source = {}) {
  for (const [key, count] of Object.entries(source || {})) {
    const normalizedKey = normalizeText(key);
    const numericCount = Number(count) || 0;
    if (!normalizedKey || numericCount <= 0) {
      continue;
    }
    target[normalizedKey] = (target[normalizedKey] || 0) + numericCount;
  }
  return target;
}

function summarizeGovernanceLoopRef(value = null) {
  if (!value || typeof value !== "object") {
    return null;
  }
  return compactObject({
    entryId: normalizeText(value.entryId) || null,
    candidateId: normalizeText(value.candidateId) || null,
    currentStage: normalizeText(value.currentStage) || null,
    loopState: normalizeText(value.loopState) || null,
    nextAction: normalizeText(value.nextAction) || null,
    nextActionOwner: normalizeText(value.nextActionOwner) || null,
    automationDisposition: normalizeText(value.automationDisposition) || null,
    automationAction: normalizeText(value.automationAction) || null,
    eligibleForAutonomousLoop: value.eligibleForAutonomousLoop === true,
    needsHumanAfterAutomation: value.needsHumanAfterAutomation === true,
    queueKinds: compactList(value.queueKinds, 6),
    taskRefCount: Number(value.taskRefCount) || 0,
    sampleTaskRefs: projectList(
      value.sampleTaskRefs || value.taskRefs,
      (item) => compactObject({
        taskId: normalizeText(item?.taskId) || null,
        queueItemId: normalizeText(item?.queueItemId) || null,
        queueKind: normalizeText(item?.queueKind) || null,
        taskType: normalizeText(item?.taskType) || null,
        taskState: normalizeText(item?.taskState) || null
      }),
      3
    ),
    taskTypeDistribution: summarizeDistribution(value.taskTypeDistribution),
    taskStateDistribution: summarizeDistribution(value.taskStateDistribution),
    taskNextActionOwnerDistribution: summarizeDistribution(value.taskNextActionOwnerDistribution),
    taskQueueSourceDistribution: summarizeDistribution(value.taskQueueSourceDistribution),
    consumerScopes: compactList(value.consumerScopes, 6),
    evidenceResolution: normalizeText(value.evidenceResolution) || null,
    conflictResolution: normalizeText(value.conflictResolution) || null,
    requiresHumanDecision: value.requiresHumanDecision === true,
    priority: normalizeText(value.priority) || null,
    projectionSource: normalizeText(value.projectionSource) || null,
    projectionVersion: normalizeText(value.projectionVersion) || null
  });
}

function buildGovernanceLoopSummaryFromItems(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }
  const currentStageDistribution = {};
  const nextActionOwnerDistribution = {};
  const loopStateDistribution = {};
  const taskTypeDistribution = {};
  const taskStateDistribution = {};
  const taskNextActionOwnerDistribution = {};
  const taskQueueSourceDistribution = {};
  let taskRefCount = 0;

  for (const item of items) {
    const currentStage = normalizeText(item.currentStage) || "unknown";
    const nextActionOwner = normalizeText(item.nextActionOwner) || "unknown";
    const loopState = normalizeText(item.loopState) || "unknown";
    currentStageDistribution[currentStage] = (currentStageDistribution[currentStage] || 0) + 1;
    nextActionOwnerDistribution[nextActionOwner] = (nextActionOwnerDistribution[nextActionOwner] || 0) + 1;
    loopStateDistribution[loopState] = (loopStateDistribution[loopState] || 0) + 1;
    taskRefCount += Number(item.taskRefCount) || (Array.isArray(item.taskRefs) ? item.taskRefs.length : 0);
    for (const [taskType, count] of Object.entries(item.taskTypeDistribution || {})) {
      taskTypeDistribution[taskType] = (taskTypeDistribution[taskType] || 0) + count;
    }
    for (const [taskState, count] of Object.entries(item.taskStateDistribution || {})) {
      taskStateDistribution[taskState] = (taskStateDistribution[taskState] || 0) + count;
    }
    mergeDistributionCounts(taskNextActionOwnerDistribution, item.taskNextActionOwnerDistribution);
    mergeDistributionCounts(taskQueueSourceDistribution, item.taskQueueSourceDistribution);
  }

  return compactObject({
    itemCount: items.length,
    taskRefCount,
    currentStageDistribution: summarizeDistribution(currentStageDistribution),
    nextActionOwnerDistribution: summarizeDistribution(nextActionOwnerDistribution),
    loopStateDistribution: summarizeDistribution(loopStateDistribution),
    taskTypeDistribution: summarizeDistribution(taskTypeDistribution),
    taskStateDistribution: summarizeDistribution(taskStateDistribution),
    taskNextActionOwnerDistribution: summarizeDistribution(taskNextActionOwnerDistribution),
    taskQueueSourceDistribution: summarizeDistribution(taskQueueSourceDistribution)
  });
}

function projectPolicyContextRefs(items, maxItems = 4) {
  return projectList(
    items,
    (item) => compactObject({
      contextId: normalizeText(item.contextId) || null,
      categoryId: normalizeText(item.categoryId) || null,
      label: shortenText(item.label, 100) || null,
      knowledgeTier: normalizeText(item.knowledgeTier) || null,
      usageDirective: shortenText(item.usageDirective, 120) || null,
      matchedOutputs: compactList(item.matchedOutputs, 6)
    }),
    maxItems
  );
}

function projectEvidenceRefs(items, maxItems = 4) {
  return projectList(
    items,
    (item) => compactObject({
      chunkId: normalizeText(item.chunkId) || null,
      sourceId: normalizeText(item.sourceId) || null
    }),
    maxItems
  );
}

function buildPolicyContextInputSummary(policyContextInput = []) {
  if (!Array.isArray(policyContextInput) || policyContextInput.length === 0) {
    return null;
  }
  const coverageByIntendedOutput = {};
  const knowledgeTierDistribution = {};
  for (const item of policyContextInput) {
    const knowledgeTier = normalizeText(item.knowledgeTier) || "unknown";
    knowledgeTierDistribution[knowledgeTier] = (knowledgeTierDistribution[knowledgeTier] || 0) + 1;
    for (const output of item.intendedOutputs || []) {
      const key = normalizeText(output) || "unknown";
      coverageByIntendedOutput[key] = (coverageByIntendedOutput[key] || 0) + 1;
    }
  }
  return compactObject({
    contextCount: policyContextInput.length,
    contextIds: compactList(unique(policyContextInput.map((item) => item.contextId)), 8),
    coverageByIntendedOutput: summarizeDistribution(coverageByIntendedOutput),
    knowledgeTierDistribution: summarizeDistribution(knowledgeTierDistribution),
    sampleContexts: projectList(
      policyContextInput,
      (item) => compactObject({
        contextId: normalizeText(item.contextId) || null,
        categoryId: normalizeText(item.categoryId) || null,
        label: shortenText(item.label, 100) || null,
        knowledgeTier: normalizeText(item.knowledgeTier) || null,
        usageDirective: shortenText(item.usageDirective, 120) || null,
        intendedOutputs: compactList(item.intendedOutputs, 6),
        evidenceRefCount: Array.isArray(item.evidenceRefs) ? item.evidenceRefs.length : null,
        evidenceRefs: projectEvidenceRefs(item.evidenceRefs, 4)
      }),
      8
    )
  });
}

function extractCandidatePreviewItems(payload = {}) {
  if (Array.isArray(payload.candidatePool)) {
    return payload.candidatePool;
  }

  const nestedPool = payload.candidatePool || {};
  return [
    ...(nestedPool.candidateFacts || []),
    ...(nestedPool.candidateRules || []),
    ...(nestedPool.candidateActionPoints || []),
    ...(nestedPool.candidateConstraints || [])
  ];
}

function buildCandidateDigest(payload = {}) {
  if (!payload.sourceCandidatePool) {
    return {};
  }
  const previewItems = extractCandidatePreviewItems(payload.sourceCandidatePool);
  return compactObject({
    sourceSummary: compactObject({
      sourceCount: payload.sourceCandidatePool?.sourceSummary?.sourceCount ?? null,
      chunkCount: payload.sourceCandidatePool?.sourceSummary?.chunkCount ?? null,
      sourceTypes: compactList(payload.sourceCandidatePool?.sourceSummary?.sourceTypes, 8),
      authorityLevels: compactList(payload.sourceCandidatePool?.sourceSummary?.authorityLevels, 8),
      sourceTypeDistribution: summarizeDistribution(payload.sourceCandidatePool?.sourceSummary?.sourceTypeDistribution),
      authorityLevelDistribution: summarizeDistribution(payload.sourceCandidatePool?.sourceSummary?.authorityLevelDistribution),
      projectId: normalizeText(payload.sourceCandidatePool?.sourceSummary?.projectId) || null,
      intakePurpose: shortenText(payload.sourceCandidatePool?.sourceSummary?.intakePurpose, 160) || null
    }),
    candidateSummary: compactObject({
      totalCandidates: payload.sourceCandidatePool?.candidateSummary?.totalCandidates ?? null,
      candidateFacts: payload.sourceCandidatePool?.candidateSummary?.candidateFacts ?? null,
      candidateRules: payload.sourceCandidatePool?.candidateSummary?.candidateRules ?? null,
      candidateActionPoints: payload.sourceCandidatePool?.candidateSummary?.candidateActionPoints ?? null,
      candidateConstraints: payload.sourceCandidatePool?.candidateSummary?.candidateConstraints ?? null,
      candidateEvidenceRefs: payload.sourceCandidatePool?.candidateSummary?.candidateEvidenceRefs ?? null,
      reviewRequiredCount: payload.sourceCandidatePool?.candidateSummary?.reviewRequiredCount ?? null,
      statusDistribution: summarizeDistribution(payload.sourceCandidatePool?.candidateSummary?.statusDistribution),
      recommendedDestinationDistribution: summarizeDistribution(payload.sourceCandidatePool?.candidateSummary?.recommendedDestinationDistribution)
    }),
    reviewRequiredCount: payload.sourceCandidatePool?.reviewRequiredCount ?? null,
    sampleCandidates: projectList(
      previewItems,
      (item) => compactObject({
        candidateId: normalizeText(item.candidateId) || null,
        candidateType: normalizeText(item.candidateType) || null,
        label: shortenText(item.label || item.statement, 120) || null,
        status: normalizeText(item.status) || null,
        recommendedDestination: normalizeText(item.recommendedDestination) || null,
        authorityLevel: normalizeText(item.authorityLevel) || null,
        sourceId: normalizeText(item.sourceId) || null,
        chunkId: normalizeText(item.chunkId) || null
      }),
      8
    ),
    safetyBoundary: summarizeSafetyBoundary(payload.sourceCandidatePool?.candidatePool?.safetyBoundary)
  });
}

function buildSemanticDigest(payload = {}) {
  if (!payload.semanticGrading) {
    return {};
  }
  const gradedCandidates = payload.semanticGrading?.semanticGrading?.gradedCandidates || [];
  const candidateSalvageShortlist = payload.candidateSalvageShortlist || null;
  const sampleSalvageCandidates = [
    ...(candidateSalvageShortlist?.directCompilationCandidates || []),
    ...(candidateSalvageShortlist?.evidencePriorityCandidates || []),
    ...(candidateSalvageShortlist?.conflictPriorityCandidates || [])
  ];
  return compactObject({
    gradingSummary: compactObject({
      totalCandidates: payload.semanticGrading?.gradingSummary?.totalCandidates ?? null,
      readyForPdeReviewCount: payload.semanticGrading?.gradingSummary?.readyForPdeReviewCount ?? null,
      rejectFromPackCount: payload.semanticGrading?.gradingSummary?.rejectFromPackCount ?? null,
      pdeClassDistribution: summarizeDistribution(payload.semanticGrading?.gradingSummary?.pdeClassDistribution),
      reviewLaneDistribution: summarizeDistribution(payload.semanticGrading?.gradingSummary?.reviewLaneDistribution),
      dpfEligibilityDistribution: summarizeDistribution(payload.semanticGrading?.gradingSummary?.dpfEligibilityDistribution)
    }),
    dpfReadiness: compactObject({
      canProceedToDpfCandidateCompilation: payload.semanticGrading?.dpfReadiness?.canProceedToDpfCandidateCompilation,
      eligibleAfterPdeReview: payload.semanticGrading?.dpfReadiness?.eligibleAfterPdeReview ?? null,
      eligibleAfterHumanApproval: payload.semanticGrading?.dpfReadiness?.eligibleAfterHumanApproval ?? null,
      notEligible: payload.semanticGrading?.dpfReadiness?.notEligible ?? null,
      rejected: payload.semanticGrading?.dpfReadiness?.rejected ?? null,
      reason: shortenText(payload.semanticGrading?.dpfReadiness?.reason, 180) || null
    }),
    sampleGradedCandidates: projectList(
      gradedCandidates,
      (item) => compactObject({
        candidateId: normalizeText(item.candidateId) || null,
        candidateType: normalizeText(item.candidateType) || null,
        pdeClass: normalizeText(item.pdeClass) || null,
        reviewLane: normalizeText(item.reviewLane) || null,
        dpfEligibility: normalizeText(item.dpfEligibility) || null,
        authorityLevel: normalizeText(item.authorityLevel) || null,
        sourceId: normalizeText(item.sourceId) || null
      }),
      8
    ),
    conflictFindings: projectList(
      payload.semanticGrading?.conflictFindings,
      (item) => compactObject({
        findingId: normalizeText(item.findingId) || null,
        candidateId: normalizeText(item.candidateId) || null,
        conflictStatus: normalizeText(item.conflictStatus) || null,
        statement: shortenText(item.statement, 120) || null
      }),
      8
    ),
    evidenceGaps: projectList(
      payload.semanticGrading?.evidenceGaps,
      (item) => compactObject({
        gapId: normalizeText(item.gapId) || null,
        candidateId: normalizeText(item.candidateId) || null,
        evidenceStatus: normalizeText(item.evidenceStatus) || null,
        reason: shortenText(item.reason, 120) || null
      }),
      8
    ),
    boundaryQuestions: projectList(
      payload.semanticGrading?.boundaryQuestions,
      (item) => compactObject({
        questionId: normalizeText(item.questionId) || null,
        candidateId: normalizeText(item.candidateId) || null,
        scopeStatus: normalizeText(item.scopeStatus) || null,
        question: shortenText(item.question, 120) || null
      }),
      8
    ),
    humanReviewQueue: projectList(
      payload.semanticGrading?.humanReviewQueue,
      (item) => compactObject({
        reviewItemId: normalizeText(item.reviewItemId) || null,
        candidateId: normalizeText(item.candidateId) || null,
        reviewLane: normalizeText(item.reviewLane) || null,
        dpfEligibility: normalizeText(item.dpfEligibility) || null,
        recommendedDecision: normalizeText(item.recommendedDecision) || null
      }),
      8
    ),
    salvageSummary: candidateSalvageShortlist
      ? compactObject({
          directCompilationCount: candidateSalvageShortlist.summary?.directCompilationCount ?? null,
          structuralReviewCandidateCount: candidateSalvageShortlist.summary?.structuralReviewCandidateCount ?? null,
          evidencePriorityCount: candidateSalvageShortlist.summary?.evidencePriorityCount ?? null,
          conflictPriorityCount: candidateSalvageShortlist.summary?.conflictPriorityCount ?? null,
          dropRecommendedCount: candidateSalvageShortlist.summary?.dropRecommendedCount ?? null,
          topRecommendation: normalizeText(candidateSalvageShortlist.summary?.topRecommendation) || null,
          message: shortenText(candidateSalvageShortlist.summary?.message, 160) || null
        })
      : null,
    sampleSalvageCandidates: projectList(
      sampleSalvageCandidates,
      (item) => compactObject({
        candidateId: normalizeText(item.candidateId) || null,
        candidateType: normalizeText(item.candidateType) || null,
        pdeClass: normalizeText(item.pdeClass) || null,
        reviewLane: normalizeText(item.reviewLane) || null,
        nextAction: normalizeText(item.nextAction) || null,
        structuralPotentialBand: normalizeText(item.structuralPotentialBand) || null,
        structuralPotentialScore: Number.isFinite(Number(item.structuralPotentialScore))
          ? Number(item.structuralPotentialScore)
          : null,
        statement: shortenText(item.statement, 120) || null
      }),
      12
    ),
    trustSnapshot: summarizeTrustSnapshot(payload.semanticGrading?.semanticGrading?.trustSnapshot),
    safetyBoundary: summarizeSafetyBoundary(payload.semanticGrading?.semanticGrading?.safetyBoundary)
  });
}

function buildStrategyDigest(payload = {}) {
  if (!payload.buildStrategy) {
    return {};
  }
  const governanceLoopRefs = compactList(
    (payload.buildStrategy?.candidateDecisions || [])
      .map((item) => summarizeGovernanceLoopRef(item.governanceLoopRef))
      .filter(Boolean),
    12
  );
  return compactObject({
    strategySummary: compactObject({
      totalReviewedCandidates: payload.buildStrategy?.strategySummary?.totalReviewedCandidates ?? null,
      candidateCompilationCount: payload.buildStrategy?.strategySummary?.candidateCompilationCount ?? null,
      deferredReviewCount: payload.buildStrategy?.strategySummary?.deferredReviewCount ?? null,
      blockedCount: payload.buildStrategy?.strategySummary?.blockedCount ?? null,
      referenceOnlyCount: payload.buildStrategy?.strategySummary?.referenceOnlyCount ?? null,
      targetPackAreaHintDistribution: summarizeDistribution(payload.buildStrategy?.strategySummary?.targetPackAreaHintDistribution),
      reviewDispositionDistribution: summarizeDistribution(payload.buildStrategy?.strategySummary?.reviewDispositionDistribution),
      candidateCompilationDispositionDistribution: summarizeDistribution(payload.buildStrategy?.strategySummary?.candidateCompilationDispositionDistribution)
    }),
    candidateDecisions: projectList(
      payload.buildStrategy?.candidateDecisions,
      (item) => compactObject({
        decisionId: normalizeText(item.decisionId) || null,
        candidateId: normalizeText(item.candidateId) || null,
        pdeClass: normalizeText(item.pdeClass) || null,
        reviewLane: normalizeText(item.reviewLane) || null,
        dpfEligibility: normalizeText(item.dpfEligibility) || null,
        operationKind: normalizeText(item.operationKind) || null,
        approvalStatus: normalizeText(item.approvalStatus) || null,
        targetPackAreaHint: normalizeText(item.targetPackAreaHint) || null,
        candidateCompilationDisposition: normalizeText(item.candidateCompilationDisposition) || null,
        reviewDisposition: normalizeText(item.reviewDisposition) || null,
        governanceLoopRef: summarizeGovernanceLoopRef(item.governanceLoopRef),
        policyContextRefs: projectPolicyContextRefs(item.policyContextRefs, 4)
      }),
      8
    ),
    policyContextSummary: summarizePolicyContextSummary(payload.buildStrategy?.buildStrategyDraft?.policyContextSummary),
    compilationStrategy: compactObject({
      candidateCompilationQueueCount: Array.isArray(payload.buildStrategy?.compilationStrategy?.candidateCompilationQueue)
        ? payload.buildStrategy.compilationStrategy.candidateCompilationQueue.length
        : null,
      deferredReviewQueueCount: Array.isArray(payload.buildStrategy?.compilationStrategy?.deferredReviewQueue)
        ? payload.buildStrategy.compilationStrategy.deferredReviewQueue.length
        : null,
      blockedQueueCount: Array.isArray(payload.buildStrategy?.compilationStrategy?.blockedQueue)
        ? payload.buildStrategy.compilationStrategy.blockedQueue.length
        : null
    }),
    governanceLoopSummary: buildGovernanceLoopSummaryFromItems(governanceLoopRefs),
    sampleGovernanceLoopRefs: governanceLoopRefs,
    trustSnapshot: summarizeTrustSnapshot(payload.buildStrategy?.buildStrategyDraft?.trustSnapshot),
    safetyBoundary: summarizeSafetyBoundary(payload.buildStrategy?.buildStrategyDraft?.safetyBoundary)
  });
}

function buildPatchDigest(payload = {}) {
  if (!payload.packPatch) {
    return {};
  }
  return compactObject({
    sourceBuildStrategyRef: compactObject({
      schemaVersion: normalizeText(payload.packPatch?.patchCandidate?.sourceBuildStrategyRef?.schemaVersion) || null,
      candidateDecisionCount: payload.packPatch?.patchCandidate?.sourceBuildStrategyRef?.candidateDecisionCount ?? null,
      policyContextSummary: summarizePolicyContextSummary(
        payload.packPatch?.patchCandidate?.sourceBuildStrategyRef?.policyContextSummary
      )
    }),
    patchCandidateSummary: compactObject({
      totalGradedCandidates: payload.packPatch?.patchCandidateSummary?.totalGradedCandidates ?? null,
      candidateChangeCount: payload.packPatch?.patchCandidateSummary?.candidateChangeCount ?? null,
      targetPackAreaDistribution: summarizeDistribution(payload.packPatch?.patchCandidateSummary?.targetPackAreaDistribution),
      operationKindDistribution: summarizeDistribution(payload.packPatch?.patchCandidateSummary?.operationKindDistribution)
    }),
    targetPackAreaSuggestions: projectList(
      payload.packPatch?.targetPackAreaSuggestions,
      (item) => compactObject({
        targetPackArea: normalizeText(item.targetPackArea) || null,
        candidateCount: item.candidateCount ?? null,
        operationKinds: compactList(item.operationKinds, 6),
        reason: shortenText(item.reason, 120) || null
      }),
      8
    ),
    candidateChanges: projectList(
      payload.packPatch?.candidateChanges,
      (item) => compactObject({
        changeId: normalizeText(item.changeId) || null,
        candidateId: normalizeText(item.candidateId) || null,
        sourceCandidateType: normalizeText(item.sourceCandidateType) || null,
        pdeClass: normalizeText(item.pdeClass) || null,
        reviewLane: normalizeText(item.reviewLane) || null,
        dpfEligibility: normalizeText(item.dpfEligibility) || null,
        operationKind: normalizeText(item.operationKind) || null,
        targetPackArea: normalizeText(item.targetPackArea) || null,
        approvalStatus: normalizeText(item.approvalStatus) || null,
        policyContextRefs: projectPolicyContextRefs(item.policyContextRefs, 4)
      }),
      8
    ),
    trustSnapshot: summarizeTrustSnapshot(payload.packPatch?.patchCandidate?.trustSnapshot),
    safetyBoundary: summarizeSafetyBoundary(payload.packPatch?.patchCandidate?.safetyBoundary)
  });
}

function buildReviewDigest(payload = {}) {
  if (!payload.reviewWorkbench) {
    return {};
  }
  return compactObject({
    headline: payload.reviewWorkbench?.headline || null,
    actionGroups: compactList(payload.reviewWorkbench?.actionGroups, 8),
    priorityQueue: compactList(payload.reviewWorkbench?.priorityQueue, 8),
    publishReadinessCard: payload.reviewWorkbench?.publishReadinessCard || null,
    evaluationPlanCard: payload.reviewWorkbench?.evaluationPlanCard || null,
    riskCard: payload.reviewWorkbench?.riskCard || null
  });
}

function buildKnowledgeBaseDigest(payload = {}) {
  const knowledgeBase = payload.knowledgeBase || null;
  if (!knowledgeBase) {
    return {};
  }
  const sampleEntryQueue = projectList(
    knowledgeBase.entryGovernanceLoop?.entryQueue,
    (item) => compactObject({
      entryId: normalizeText(item.entryId) || null,
      candidateId: normalizeText(item.candidateId) || null,
      knowledgeType: normalizeText(item.knowledgeType) || null,
      currentStage: normalizeText(item.currentStage) || null,
      loopState: normalizeText(item.loopState) || null,
      nextAction: normalizeText(item.nextAction) || null,
      nextActionOwner: normalizeText(item.nextActionOwner) || null,
      eligibleForAutonomousLoop: item.eligibleForAutonomousLoop === true,
      needsHumanAfterAutomation: item.needsHumanAfterAutomation === true,
      priority: normalizeText(item.priority) || null
    }),
    12
  );
  return compactObject({
    knowledgeScope: compactObject({
      tenantId: normalizeText(knowledgeBase.knowledgeScope?.tenantId) || null,
      projectId: normalizeText(knowledgeBase.knowledgeScope?.projectId) || null,
      domainId: normalizeText(knowledgeBase.knowledgeScope?.domainId) || null,
      collectionId: normalizeText(knowledgeBase.knowledgeScope?.collectionId) || null,
      sourceSetId: normalizeText(knowledgeBase.knowledgeScope?.sourceSetId) || null
    }),
    knowledgeCollectionsSummary: summarizeDistribution(knowledgeBase.knowledgeCollectionsSummary),
    governanceQueue: compactObject({
      reviewRequiredCount: knowledgeBase.governanceQueue?.reviewRequiredCount ?? null,
      weightedReviewUniverseCount: knowledgeBase.governanceQueue?.weightedReviewUniverseCount ?? null,
      weightedReviewSkippedCount: knowledgeBase.governanceQueue?.weightedReviewSkippedCount ?? null,
      humanReviewQueueCount: knowledgeBase.governanceQueue?.humanReviewQueueCount ?? null,
      weightedHumanReviewUniverseCount: knowledgeBase.governanceQueue?.weightedHumanReviewUniverseCount ?? null,
      weightedHumanReviewSkippedCount: knowledgeBase.governanceQueue?.weightedHumanReviewSkippedCount ?? null,
      evidenceGapCount: knowledgeBase.governanceQueue?.evidenceGapCount ?? null,
      conflictCount: knowledgeBase.governanceQueue?.conflictCount ?? null,
      boundaryQuestionCount: knowledgeBase.governanceQueue?.boundaryQuestionCount ?? null
    }),
    sourceCatalog: compactObject({
      sourceDocumentCount: knowledgeBase.sourceCatalog?.sourceDocumentCount ?? null,
      authorityLevelDistribution: summarizeDistribution(knowledgeBase.sourceCatalog?.authorityLevelDistribution),
      authorityScoreSummary: summarizeDistribution(knowledgeBase.sourceCatalog?.authorityScoreSummary)
    }),
    isolationBoundary: compactObject({
      isolated: knowledgeBase.isolationBoundary?.isolated,
      issueCount: Array.isArray(knowledgeBase.isolationBoundary?.isolationIssues)
        ? knowledgeBase.isolationBoundary.isolationIssues.length
        : null,
      issues: projectList(
        knowledgeBase.isolationBoundary?.isolationIssues,
        (item) => compactObject({
          issueId: normalizeText(item.issueId) || null,
          issueType: normalizeText(item.issueType) || null,
          field: normalizeText(item.field) || null,
          severity: normalizeText(item.severity) || null,
          message: shortenText(item.message, 120) || null
        }),
        8
      )
    }),
    nextActions: projectList(
      knowledgeBase.nextActions,
      (item) => compactObject({
        actionId: normalizeText(item.actionId) || null,
        priority: normalizeText(item.priority) || null,
        title: shortenText(item.title, 80) || null,
        reason: shortenText(item.reason, 120) || null
      }),
      8
    ),
    entryGovernanceLoop: compactObject({
      summary: compactObject({
        totalEntryCount: knowledgeBase.entryGovernanceLoop?.summary?.totalEntryCount ?? null,
        activeEntryCount: knowledgeBase.entryGovernanceLoop?.summary?.activeEntryCount ?? null,
        readyEntryCount: knowledgeBase.entryGovernanceLoop?.summary?.readyEntryCount ?? null,
        blockedEntryCount: knowledgeBase.entryGovernanceLoop?.summary?.blockedEntryCount ?? null,
        autonomousEntryCount: knowledgeBase.entryGovernanceLoop?.summary?.autonomousEntryCount ?? null,
        preparatoryHumanEntryCount: knowledgeBase.entryGovernanceLoop?.summary?.preparatoryHumanEntryCount ?? null,
        humanOnlyEntryCount: knowledgeBase.entryGovernanceLoop?.summary?.humanOnlyEntryCount ?? null,
        stageDistribution: summarizeDistribution(knowledgeBase.entryGovernanceLoop?.summary?.stageDistribution)
      }),
      sampleEntryQueue
    }),
    trustSnapshot: summarizeTrustSnapshot(knowledgeBase.trustSnapshot),
    safetyBoundary: summarizeSafetyBoundary(knowledgeBase.safetyBoundary)
  });
}

function buildOrchestrationDigest(payload = {}) {
  const orchestration = payload.orchestration || null;
  if (!orchestration) {
    return {};
  }
  return compactObject({
    orchestrationId: normalizeText(orchestration.orchestrationId) || null,
    stageOrder: compactList(orchestration.stageOrder, 10),
    completedStageCount: orchestration.completedStageCount ?? null,
    stageResults: projectList(
      orchestration.stageResults,
      (item) => compactObject({
        stageId: normalizeText(item.stageId) || null,
        taskType: normalizeText(item.taskType) || null,
        profile: normalizeText(item.profile) || null,
        model: normalizeText(item.model) || null,
        finalKeys: Array.isArray(item.finalKeys) ? item.finalKeys.slice(0, 10) : []
      }),
      10
    )
  });
}

function buildEvidenceWritebackDigest(payload = {}) {
  const evidenceWriteback = payload.evidenceWriteback || null;
  if (!evidenceWriteback) {
    return {};
  }
  const artifact = evidenceWriteback.evidenceWriteback || evidenceWriteback;
  return compactObject({
    knowledgeScope: compactObject({
      tenantId: normalizeText(artifact.knowledgeScope?.tenantId) || null,
      projectId: normalizeText(artifact.knowledgeScope?.projectId) || null,
      domainId: normalizeText(artifact.knowledgeScope?.domainId) || null,
      collectionId: normalizeText(artifact.knowledgeScope?.collectionId) || null,
      sourceSetId: normalizeText(artifact.knowledgeScope?.sourceSetId) || null
    }),
    writebackSummary: summarizeDistribution(artifact.writebackSummary),
    sampleWritebackItems: projectList(
      artifact.writebackItems,
      (item) => compactObject({
        writebackItemId: normalizeText(item.writebackItemId) || null,
        itemType: normalizeText(item.itemType) || null,
        status: normalizeText(item.status) || null,
        candidateId: normalizeText(item.candidateId) || null,
        title: shortenText(item.title, 100) || null,
        summary: shortenText(item.summary, 140) || null,
        gapType: normalizeText(item.gapType) || null,
        priority: normalizeText(item.priority) || null,
        queryHints: compactList(item.queryHints, 4).map((entry) => shortenText(entry, 80)),
        sourceType: normalizeText(item.sourceType) || null
      }),
      8
    ),
    sourceEvidenceTask: compactObject({
      evidenceSummary: shortenText(artifact.sourceEvidenceTask?.evidenceSummary, 180) || null,
      recommendedSources: projectList(
        artifact.sourceEvidenceTask?.recommendedSources,
        (item) => compactObject({
          label: shortenText(item.label, 100) || null,
          priority: normalizeText(item.priority) || null,
          sourceType: normalizeText(item.sourceType) || null
        }),
        6
      ),
      verificationSteps: projectList(
        artifact.sourceEvidenceTask?.verificationSteps,
        (item) => compactObject({
          label: shortenText(item.label, 100) || null,
          priority: normalizeText(item.priority) || null,
          gapType: normalizeText(item.gapType) || null,
          candidateIds: compactList(item.candidateIds, 6),
          queryHints: compactList(item.queryHints, 4).map((entry) => shortenText(entry, 80)),
          expectedEvidence: compactList(item.expectedEvidence, 4).map((entry) => shortenText(entry, 80))
        }),
        6
      ),
      dkbWritebackPlan: projectList(
        artifact.sourceEvidenceTask?.dkbWritebackPlan,
        (item) => compactObject({
          label: shortenText(item.label, 100) || null,
          fields: compactList(item.fields, 6),
          status: normalizeText(item.status) || null
        }),
        6
      )
    }),
    candidateTaskQueueSummary: compactObject({
      totalItemCount: artifact.candidateTaskQueueSummary?.totalItemCount ?? null,
      evidenceGapItemCount: artifact.candidateTaskQueueSummary?.evidenceGapItemCount ?? null,
      conflictItemCount: artifact.candidateTaskQueueSummary?.conflictItemCount ?? null,
      boundaryItemCount: artifact.candidateTaskQueueSummary?.boundaryItemCount ?? null,
      publicResearchItemCount: artifact.candidateTaskQueueSummary?.publicResearchItemCount ?? null,
      internalMaterialItemCount: artifact.candidateTaskQueueSummary?.internalMaterialItemCount ?? null,
      duplicateReviewItemCount: artifact.candidateTaskQueueSummary?.duplicateReviewItemCount ?? null,
      autoExecutableItemCount: artifact.candidateTaskQueueSummary?.autoExecutableItemCount ?? null,
      autoPreparatoryItemCount: artifact.candidateTaskQueueSummary?.autoPreparatoryItemCount ?? null,
      humanOnlyItemCount: artifact.candidateTaskQueueSummary?.humanOnlyItemCount ?? null,
      webResearchAutomationItemCount: artifact.candidateTaskQueueSummary?.webResearchAutomationItemCount ?? null,
      localCompareAutomationItemCount: artifact.candidateTaskQueueSummary?.localCompareAutomationItemCount ?? null,
      highAutomationItemCount: artifact.candidateTaskQueueSummary?.highAutomationItemCount ?? null,
      researchedItemCount: artifact.candidateTaskQueueSummary?.researchedItemCount ?? null,
      highPriorityItemCount: artifact.candidateTaskQueueSummary?.highPriorityItemCount ?? null,
      mediumPriorityItemCount: artifact.candidateTaskQueueSummary?.mediumPriorityItemCount ?? null
    }),
    sampleCandidateTaskQueue: projectList(
      artifact.candidateTaskQueue,
      (item) => compactObject({
        queueItemId: normalizeText(item.queueItemId) || null,
        queueKind: normalizeText(item.queueKind) || null,
        candidateId: normalizeText(item.candidateId) || null,
        priority: normalizeText(item.priority) || null,
        confidenceScore: Number.isFinite(Number(item.confidenceScore)) ? Number(item.confidenceScore) : null,
        reviewPriorityScore: Number.isFinite(Number(item.reviewPriorityScore)) ? Number(item.reviewPriorityScore) : null,
        acquisitionMode: normalizeText(item.acquisitionMode) || null,
        automationDisposition: normalizeText(item.automationDisposition) || null,
        automationAction: normalizeText(item.automationAction) || null,
        automationScore: Number.isFinite(Number(item.automationScore)) ? Number(item.automationScore) : null,
        automationTier: normalizeText(item.automationTier) || null,
        eligibleForAutonomousLoop: item.eligibleForAutonomousLoop === true,
        needsHumanAfterAutomation: item.needsHumanAfterAutomation === true,
        sourceId: normalizeText(item.sourceId) || null,
        chunkId: normalizeText(item.chunkId) || null,
        externalResearchStatus: normalizeText(item.externalResearchStatus) || null,
        externalResearchFindingCount: Number.isFinite(Number(item.externalResearchFindingCount))
          ? Number(item.externalResearchFindingCount)
          : null,
        externalResearchOfficialFindingCount: Number.isFinite(Number(item.externalResearchOfficialFindingCount))
          ? Number(item.externalResearchOfficialFindingCount)
          : null,
        externalResearchHighAuthorityFindingCount: Number.isFinite(Number(item.externalResearchHighAuthorityFindingCount))
          ? Number(item.externalResearchHighAuthorityFindingCount)
          : null,
        externalResearchTopAuthorityLevel: normalizeText(item.externalResearchTopAuthorityLevel) || null,
        externalResearchAttemptCount: Number.isFinite(Number(item.externalResearchAttemptCount))
          ? Number(item.externalResearchAttemptCount)
          : null,
        statement: shortenText(item.statement, 120) || null,
        reason: shortenText(item.reason, 120) || null,
        queryHints: compactList(item.queryHints, 4).map((entry) => shortenText(entry, 80))
      }),
      12
    ),
    externalResearchSummary: artifact.externalResearchWriteback
      ? compactObject({
        provider: normalizeText(artifact.externalResearchWriteback.provider) || null,
        roundCount: Number.isFinite(Number(artifact.externalResearchWriteback.roundCount))
          ? Number(artifact.externalResearchWriteback.roundCount)
          : null,
        itemCount: Number.isFinite(Number(artifact.externalResearchWriteback.itemCount))
          ? Number(artifact.externalResearchWriteback.itemCount)
          : null,
        queryCount: Number.isFinite(Number(artifact.externalResearchWriteback.queryCount))
          ? Number(artifact.externalResearchWriteback.queryCount)
          : null,
        findingCount: Number.isFinite(Number(artifact.externalResearchWriteback.findingCount))
          ? Number(artifact.externalResearchWriteback.findingCount)
          : null,
        officialFindingCount: Number.isFinite(Number(artifact.externalResearchWriteback.officialFindingCount))
          ? Number(artifact.externalResearchWriteback.officialFindingCount)
          : null,
        highAuthorityFindingCount: Number.isFinite(Number(artifact.externalResearchWriteback.highAuthorityFindingCount))
          ? Number(artifact.externalResearchWriteback.highAuthorityFindingCount)
          : null,
        topDomains: projectList(
          artifact.externalResearchWriteback.topDomains,
          (item) => compactObject({
            domain: normalizeText(item.domain) || null,
            count: Number.isFinite(Number(item.count)) ? Number(item.count) : null
          }),
          6
        ),
        recentItems: projectList(
          artifact.externalResearchWriteback.recentItems,
          (item) => compactObject({
            queueItemId: normalizeText(item.queueItemId) || null,
            candidateId: normalizeText(item.candidateId) || null,
            queryCount: Number.isFinite(Number(item.queryCount)) ? Number(item.queryCount) : null,
            findingCount: Number.isFinite(Number(item.findingCount)) ? Number(item.findingCount) : null,
            topAuthorityLevel: normalizeText(item.topAuthorityLevel) || null,
            findings: projectList(
              item.findings,
              (finding) => compactObject({
                title: shortenText(finding.title, 100) || null,
                link: normalizeText(finding.link) || null,
                authorityLevel: normalizeText(finding.authorityLevel) || null,
                sourceType: normalizeText(finding.sourceType) || null,
                overallScore: Number.isFinite(Number(finding.overallScore)) ? Number(finding.overallScore) : null
              }),
              3
            )
          }),
          6
        )
      })
      : null,
    safetyBoundary: summarizeSafetyBoundary(artifact.safetyBoundary)
  });
}

function buildEvidenceResolutionDigest(payload = {}) {
  const result = payload.evidenceResolution || null;
  if (!result || typeof result !== "object") {
    return {};
  }
  return compactObject({
    resolutionSummary: normalizeText(result.resolution_summary || result.resolutionSummary) || null,
    verifiedFindingCount: Array.isArray(result.verified_findings || result.verifiedFindings)
      ? (result.verified_findings || result.verifiedFindings).length
      : null,
    unresolvedGapCount: Array.isArray(result.unresolved_gaps || result.unresolvedGaps)
      ? (result.unresolved_gaps || result.unresolvedGaps).length
      : null,
    conflictInputCount: Array.isArray(result.conflict_inputs || result.conflictInputs)
      ? (result.conflict_inputs || result.conflictInputs).length
      : null,
    sourceCandidateCount: Array.isArray(result.source_candidates || result.sourceCandidates)
      ? (result.source_candidates || result.sourceCandidates).length
      : null,
    followupActionCount: Array.isArray(result.followup_actions || result.followupActions)
      ? (result.followup_actions || result.followupActions).length
      : null,
    sampleVerifiedFindings: projectMixedList(
      result.verified_findings || result.verifiedFindings,
      (item) => typeof item === "string"
        ? compactObject({ summary: shortenText(item, 120) || null })
        : compactObject({
          findingId: normalizeText(item.finding_id || item.findingId) || null,
          candidateId: normalizeText(item.candidate_id || item.candidateId) || null,
          status: normalizeText(item.status) || null,
          sourceId: normalizeText(item.source_id || item.sourceId) || null,
          chunkId: normalizeText(item.chunk_id || item.chunkId) || null,
          summary: shortenText(item.summary || item.statement || item.claim, 120) || null
        }),
      8
    ),
    sampleUnresolvedGaps: projectMixedList(
      result.unresolved_gaps || result.unresolvedGaps,
      (item) => typeof item === "string"
        ? compactObject({ reason: shortenText(item, 120) || null })
        : compactObject({
          gapId: normalizeText(item.gap_id || item.gapId) || null,
          candidateId: normalizeText(item.candidate_id || item.candidateId) || null,
          sourceId: normalizeText(item.source_id || item.sourceId) || null,
          chunkId: normalizeText(item.chunk_id || item.chunkId) || null,
          reason: shortenText(item.reason || item.summary || item.label, 120) || null
        }),
      8
    ),
    sampleConflictInputs: projectMixedList(
      result.conflict_inputs || result.conflictInputs,
      (item) => typeof item === "string"
        ? compactObject({ summary: shortenText(item, 120) || null })
        : compactObject({
          conflictId: normalizeText(item.conflict_id || item.conflictId) || null,
          candidateIds: compactList(item.candidate_ids || item.candidateIds, 6),
          summary: shortenText(item.summary || item.reason || item.statement, 120) || null
        }),
      8
    ),
    sampleSourceCandidates: projectMixedList(
      result.source_candidates || result.sourceCandidates,
      (item) => typeof item === "string"
        ? compactObject({ label: shortenText(item, 120) || null })
        : compactObject({
          sourceType: normalizeText(item.source_type || item.sourceType) || null,
          sourceId: normalizeText(item.source_id || item.sourceId) || null,
          chunkId: normalizeText(item.chunk_id || item.chunkId) || null,
          url: shortenText(item.url, 140) || null,
          label: shortenText(item.label || item.title || item.summary, 120) || null
        }),
      8
    )
  });
}

function buildConflictReviewDigest(payload = {}) {
  const result = payload.conflictReview || null;
  if (!result || typeof result !== "object") {
    return {};
  }
  return compactObject({
    conflictSummary: normalizeText(result.conflict_summary || result.conflictSummary) || null,
    confirmedConflictCount: Array.isArray(result.confirmed_conflicts || result.confirmedConflicts)
      ? (result.confirmed_conflicts || result.confirmedConflicts).length
      : null,
    falseConflictCount: Array.isArray(result.false_conflicts || result.falseConflicts)
      ? (result.false_conflicts || result.falseConflicts).length
      : null,
    boundaryConflictCount: Array.isArray(result.boundary_conflicts || result.boundaryConflicts)
      ? (result.boundary_conflicts || result.boundaryConflicts).length
      : null,
    humanDecisionCount: Array.isArray(result.human_decisions_required || result.humanDecisionsRequired)
      ? (result.human_decisions_required || result.humanDecisionsRequired).length
      : null,
    sampleConfirmedConflicts: projectMixedList(
      result.confirmed_conflicts || result.confirmedConflicts,
      (item) => typeof item === "string"
        ? compactObject({ summary: shortenText(item, 120) || null })
        : compactObject({
          conflictId: normalizeText(item.conflictId || item.conflict_id) || null,
          candidateIds: compactList(item.candidateIds || item.candidate_ids, 6),
          conflictType: normalizeText(item.conflictType || item.conflict_type) || null,
          summary: shortenText(item.conflictDesc || item.summary || item.reason, 120) || null
        }),
      8
    ),
    sampleFalseConflicts: projectMixedList(
      result.false_conflicts || result.falseConflicts,
      (item) => typeof item === "string"
        ? compactObject({ summary: shortenText(item, 120) || null })
        : compactObject({
          conflictId: normalizeText(item.conflictId || item.conflict_id) || null,
          candidateIds: compactList(item.candidateIds || item.candidate_ids, 6),
          summary: shortenText(item.summary || item.reason, 120) || null
        }),
      8
    ),
    sampleBoundaryConflicts: projectMixedList(
      result.boundary_conflicts || result.boundaryConflicts,
      (item) => typeof item === "string"
        ? compactObject({ summary: shortenText(item, 120) || null })
        : compactObject({
          conflictId: normalizeText(item.boundaryConflictId || item.conflictId || item.conflict_id) || null,
          candidateIds: compactList(item.candidateIds || item.candidate_ids, 6),
          involvedCandidateCount: item.involvedCandidateCount ?? item.candidateCount ?? null,
          summary: shortenText(item.conflictDesc || item.summary || item.reason, 120) || null
        }),
      8
    ),
    arbitrationPlan: projectMixedList(
      result.arbitration_plan || result.arbitrationPlan,
      (item) => typeof item === "string"
        ? compactObject({ action: shortenText(item, 120) || null })
        : compactObject({
          stepId: normalizeText(item.stepId || item.step_id) || null,
          priority: normalizeText(item.priority) || null,
          action: shortenText(item.action || item.summary || item.label, 120) || null
        }),
      8
    )
  });
}

function buildPackSynthesisDigest(payload = {}) {
  const result = payload.packSynthesis || null;
  if (!result || typeof result !== "object") {
    return {};
  }
  return compactObject({
    packSummary: normalizeText(result.pack_summary || result.packSummary) || null,
    packScope: compactList(result.pack_scope || result.packScope, 8),
    ruleSetCount: Array.isArray(result.rule_sets || result.ruleSets)
      ? (result.rule_sets || result.ruleSets).length
      : null,
    toolBindingCount: Array.isArray(result.tool_bindings || result.toolBindings)
      ? (result.tool_bindings || result.toolBindings).length
      : null,
    approvalGateCount: Array.isArray(result.approval_gates || result.approvalGates)
      ? (result.approval_gates || result.approvalGates).length
      : null,
    unresolvedItemCount: Array.isArray(result.unresolved_items || result.unresolvedItems)
      ? (result.unresolved_items || result.unresolvedItems).length
      : null,
    sampleRuleSets: projectMixedList(
      result.rule_sets || result.ruleSets,
      (item) => typeof item === "string"
        ? compactObject({ label: shortenText(item, 120) || null })
        : compactObject({
          ruleSetId: normalizeText(item.ruleSetId || item.rule_set_id) || null,
          label: shortenText(item.label || item.summary || item.name, 120) || null
        }),
      8
    ),
    sampleToolBindings: projectMixedList(
      result.tool_bindings || result.toolBindings,
      (item) => typeof item === "string"
        ? compactObject({ label: shortenText(item, 120) || null })
        : compactObject({
          bindingType: normalizeText(item.bindingType || item.binding_type) || null,
          target: shortenText(item.targetSystem || item.target || item.label, 120) || null
        }),
      8
    ),
    sampleNextActions: projectMixedList(
      result.next_actions || result.nextActions,
      (item) => typeof item === "string"
        ? compactObject({ action: shortenText(item, 120) || null })
        : compactObject({
          priority: normalizeText(item.priority) || null,
          action: shortenText(item.action || item.summary || item.label, 120) || null
        }),
      8
    )
  });
}

function buildPdeInputContractDigest(payload = {}) {
  const contract = payload.pdeInputContract || null;
  if (!contract || typeof contract !== "object") {
    return {};
  }
  const workbenchViews = contract.workbenchViews || {};
  const pdeTasks = contract.pdeTasks || {};
  const governanceLoopRefs = compactList(
    (pdeTasks.ruleStrategyInput || [])
      .map((item) => summarizeGovernanceLoopRef(item.governanceLoopRef))
      .filter(Boolean),
    12
  );
  return compactObject({
    schemaVersion: normalizeText(contract.schemaVersion) || null,
    packCandidate: compactObject({
      packId: normalizeText(contract.packCandidate?.packId) || null,
      packName: shortenText(contract.packCandidate?.packName, 100) || null,
      domain: normalizeText(contract.packCandidate?.domain) || null,
      sourceQuery: shortenText(contract.packCandidate?.sourceQuery, 120) || null
    }),
    retrievalSummary: compactObject({
      query: shortenText(contract.retrievalResult?.query, 120) || null,
      topK: contract.retrievalResult?.topK ?? null,
      resultCount: contract.retrievalResult?.resultCount ?? null,
      sourceCount: contract.retrievalResult?.sourceCount ?? null,
      chunkCount: contract.retrievalResult?.chunkCount ?? null,
      authorityLevelDistribution: summarizeDistribution(contract.retrievalResult?.authorityLevelDistribution)
    }),
    sourceSummary: compactObject({
      sourceDocumentCount: Array.isArray(contract.sourceDocuments) ? contract.sourceDocuments.length : null,
      knowledgeChunkCount: Array.isArray(contract.knowledgeChunks) ? contract.knowledgeChunks.length : null,
      sourceTypes: compactList(unique((contract.sourceDocuments || []).map((item) => item.sourceType)), 8),
      authorityLevels: compactList(unique((contract.sourceDocuments || []).map((item) => item.authorityLevel)), 8)
    }),
    sampleSourceDocuments: projectList(
      contract.sourceDocuments,
      (item) => compactObject({
        sourceId: normalizeText(item.sourceId) || null,
        sourceType: normalizeText(item.sourceType) || null,
        authorityLevel: normalizeText(item.authorityLevel) || null,
        title: shortenText(item.title || item.label || item.name, 100) || null
      }),
      8
    ),
    sampleKnowledgeChunks: projectList(
      contract.knowledgeChunks,
      (item) => compactObject({
        chunkId: normalizeText(item.chunkId) || null,
        sourceId: normalizeText(item.sourceId) || null,
        title: shortenText(item.title || item.label, 100) || null
      }),
      8
    ),
    workbenchViewSummary: compactObject({
      themeCount: Array.isArray(workbenchViews.theme_view) ? workbenchViews.theme_view.length : null,
      ruleCandidateCount: Array.isArray(workbenchViews.rule_candidate_view) ? workbenchViews.rule_candidate_view.length : null,
      failureCaseCount: Array.isArray(workbenchViews.failure_case_view) ? workbenchViews.failure_case_view.length : null,
      evidenceTraceCount: Array.isArray(workbenchViews.evidence_trace_view) ? workbenchViews.evidence_trace_view.length : null
    }),
    pdeTaskSummary: compactObject({
      themeStrategyInputCount: Array.isArray(pdeTasks.themeStrategyInput) ? pdeTasks.themeStrategyInput.length : null,
      ruleStrategyInputCount: Array.isArray(pdeTasks.ruleStrategyInput) ? pdeTasks.ruleStrategyInput.length : null,
      riskAndFailureInputCount: Array.isArray(pdeTasks.riskAndFailureInput) ? pdeTasks.riskAndFailureInput.length : null,
      policyContextInputCount: Array.isArray(pdeTasks.policyContextInput) ? pdeTasks.policyContextInput.length : null,
      governanceLoopRefCount: governanceLoopRefs.length
    }),
    policyContextSummary: buildPolicyContextInputSummary(pdeTasks.policyContextInput),
    governanceLoopSummary: buildGovernanceLoopSummaryFromItems(governanceLoopRefs),
    sampleRuleGovernanceLoopRefs: governanceLoopRefs
  });
}

function buildBlueprintDigest(payload = {}) {
  const result = payload.blueprintCandidate || null;
  if (!result) {
    return {};
  }
  return compactObject({
    sourcePatchCandidateRef: compactObject({
      schemaVersion: normalizeText(result.blueprintCandidate?.sourcePatchCandidateRef?.schemaVersion) || null,
      candidateChangeCount: result.blueprintCandidate?.sourcePatchCandidateRef?.candidateChangeCount ?? null,
      policyContextSummary: summarizePolicyContextSummary(
        result.blueprintCandidate?.sourcePatchCandidateRef?.policyContextSummary
      )
    }),
    blueprintSummary: compactObject({
      assetFamilyCount: result.blueprintSummary?.assetFamilyCount ?? null,
      deliverySurfaceCount: result.blueprintSummary?.deliverySurfaceCount ?? null,
      bindingSlotCount: result.blueprintSummary?.bindingSlotCount ?? null,
      governanceGateCount: result.blueprintSummary?.governanceGateCount ?? null,
      candidateChangeCount: result.blueprintSummary?.candidateChangeCount ?? null,
      supportsNonTextOutputs: result.blueprintSummary?.supportsNonTextOutputs,
      compilationStatus: normalizeText(result.blueprintSummary?.compilationStatus) || null,
      runtimeTouched: result.blueprintSummary?.runtimeTouched
    }),
    compilationGate: compactObject({
      status: normalizeText(result.compilationGate?.status) || null,
      ready: result.compilationGate?.ready,
      reason: shortenText(result.compilationGate?.reason, 160) || null,
      governanceReadiness: compactObject({
        unresolvedEvidenceCount: result.compilationGate?.governanceReadiness?.unresolvedEvidenceCount ?? null,
        partiallyVerifiedCount: result.compilationGate?.governanceReadiness?.partiallyVerifiedCount ?? null,
        confirmedConflictCount: result.compilationGate?.governanceReadiness?.confirmedConflictCount ?? null,
        boundaryConflictCount: result.compilationGate?.governanceReadiness?.boundaryConflictCount ?? null,
        humanDecisionCount: result.compilationGate?.governanceReadiness?.humanDecisionCount ?? null,
        canAutoAdvanceToFinalCompilation: result.compilationGate?.governanceReadiness?.canAutoAdvanceToFinalCompilation ?? null
      })
    }),
    blueprintDirectives: compactObject({
      desiredDeliveryModes: compactList(result.blueprintDirectives?.desiredDeliveryModes, 8),
      desiredBindingTypes: compactList(result.blueprintDirectives?.desiredBindingTypes, 8),
      requiredAssetFamilies: compactList(result.blueprintDirectives?.requiredAssetFamilies, 8),
      targetSystems: projectList(
        result.blueprintDirectives?.targetSystems,
        (item) => compactObject({
          systemId: normalizeText(item.systemId) || null,
          systemType: normalizeText(item.systemType) || null,
          label: shortenText(item.label, 80) || null,
          role: normalizeText(item.role) || null,
          supportedBindingTypes: compactList(item.supportedBindingTypes, 6)
        }),
        8
      )
    }),
    bindingSlots: projectList(
      result.bindingSlots,
      (item) => compactObject({
        slotId: normalizeText(item.slotId) || null,
        bindingType: normalizeText(item.bindingType) || null,
        compatibleDeliveryModes: compactList(item.compatibleDeliveryModes, 6),
        executable: item.executable,
        requiresHumanApproval: item.bindingContract?.executionBoundary?.requiresHumanApproval
      }),
      8
    ),
    deliverySurfaces: projectList(
      result.deliverySurfaces,
      (item) => compactObject({
        surfaceId: normalizeText(item.surfaceId) || null,
        mode: normalizeText(item.mode) || null,
        requiresBinding: item.requiresBinding,
        executable: item.executable
      }),
      8
    ),
    governanceGates: projectList(
      result.governanceGates,
      (item) => compactObject({
        gateId: normalizeText(item.gateId) || null,
        gateType: normalizeText(item.gateType) || null,
        label: shortenText(item.label, 80) || null,
        status: normalizeText(item.status) || null,
        required: item.required,
        policyContextSummary: summarizePolicyContextSummary(item.policyContextSummary)
      }),
      8
    ),
    candidateCollections: compactObject({
      candidateChangeRefCount: Array.isArray(result.blueprintCandidate?.candidateCollections?.candidateChangeRefs)
        ? result.blueprintCandidate.candidateCollections.candidateChangeRefs.length
        : null,
      sampleCandidateChangeRefs: projectList(
        result.blueprintCandidate?.candidateCollections?.candidateChangeRefs,
        (item) => compactObject({
          changeId: normalizeText(item.changeId) || null,
          candidateId: normalizeText(item.candidateId) || null,
          targetPackArea: normalizeText(item.targetPackArea) || null,
          governanceResolution: compactObject({
            evidenceResolution: normalizeText(item.governanceResolution?.evidenceResolution) || null,
            conflictResolution: normalizeText(item.governanceResolution?.conflictResolution) || null,
            requiresHumanDecision: item.governanceResolution?.requiresHumanDecision ?? null
          }),
          policyContextRefs: projectPolicyContextRefs(item.policyContextRefs, 4)
        }),
        8
      )
    }),
    trustSnapshot: summarizeTrustSnapshot(result.blueprintCandidate?.trustSnapshot),
    safetyBoundary: summarizeSafetyBoundary(result.blueprintCandidate?.safetyBoundary)
  });
}

function buildAssetGraphDigest(payload = {}) {
  const result = payload.assetGraphCandidate || null;
  if (!result) {
    return {};
  }
  const nodeTypeDistribution = {};
  for (const node of result.nodes || []) {
    const key = normalizeText(node.nodeType) || "unknown";
    nodeTypeDistribution[key] = (nodeTypeDistribution[key] || 0) + 1;
  }
  const edgeRelationDistribution = {};
  for (const edge of result.edges || []) {
    const key = normalizeText(edge.relation) || "unknown";
    edgeRelationDistribution[key] = (edgeRelationDistribution[key] || 0) + 1;
  }
  return compactObject({
    graphSummary: compactObject({
      nodeCount: result.graphSummary?.nodeCount ?? null,
      edgeCount: result.graphSummary?.edgeCount ?? null,
      unmatchedBindingSurfaceCount: result.graphSummary?.unmatchedBindingSurfaceCount ?? null,
      runtimeTouched: result.graphSummary?.runtimeTouched
    }),
    nodeTypeDistribution: summarizeDistribution(nodeTypeDistribution),
    edgeRelationDistribution: summarizeDistribution(edgeRelationDistribution),
    sampleNodes: projectList(
      result.nodes,
      (item) => compactObject({
        nodeId: normalizeText(item.nodeId) || null,
        nodeType: normalizeText(item.nodeType) || null,
        label: shortenText(item.label || item.assetFamilyKey || item.deliveryMode || item.bindingType, 100) || null
      }),
      10
    ),
    sampleEdges: projectList(
      result.edges,
      (item) => compactObject({
        edgeId: normalizeText(item.edgeId) || null,
        relation: normalizeText(item.relation) || null,
        fromNodeId: normalizeText(item.fromNodeId || item.from) || null,
        toNodeId: normalizeText(item.toNodeId || item.to) || null
      }),
      12
    ),
    diagnostics: compactObject({
      sourceMode: normalizeText(result.diagnostics?.sourceMode) || null,
      sourceBlueprintId: normalizeText(result.diagnostics?.sourceBlueprintId) || null,
      blueprintCompilationStatus: normalizeText(result.diagnostics?.blueprintCompilationStatus) || null,
      runtimeTouched: result.diagnostics?.runtimeTouched
    }),
    trustSnapshot: summarizeTrustSnapshot(result.assetGraphCandidate?.trustSnapshot),
    safetyBoundary: summarizeSafetyBoundary(result.assetGraphCandidate?.safetyBoundary)
  });
}

function buildAssetBundleDigest(payload = {}) {
  const result = payload.assetBundleCandidate || null;
  if (!result) {
    return {};
  }
  return compactObject({
    bundleSummary: compactObject({
      assetEntryCount: result.bundleSummary?.assetEntryCount ?? null,
      deliveryEntryCount: result.bundleSummary?.deliveryEntryCount ?? null,
      bindingEntryCount: result.bundleSummary?.bindingEntryCount ?? null,
      unboundBindingCount: result.bundleSummary?.unboundBindingCount ?? null,
      governanceGateCount: result.bundleSummary?.governanceGateCount ?? null,
      pendingGovernanceGateCount: result.bundleSummary?.pendingGovernanceGateCount ?? null,
      candidateChangeCount: result.bundleSummary?.candidateChangeCount ?? null,
      finalSynthesisReadiness: compactObject({
        status: normalizeText(result.bundleSummary?.finalSynthesisReadiness?.status) || null,
        canEnterFinalSynthesisLoop: result.bundleSummary?.finalSynthesisReadiness?.canEnterFinalSynthesisLoop ?? null,
        unresolvedEvidenceCount: result.bundleSummary?.finalSynthesisReadiness?.unresolvedEvidenceCount ?? null,
        partiallyVerifiedCount: result.bundleSummary?.finalSynthesisReadiness?.partiallyVerifiedCount ?? null,
        confirmedConflictCount: result.bundleSummary?.finalSynthesisReadiness?.confirmedConflictCount ?? null,
        boundaryConflictCount: result.bundleSummary?.finalSynthesisReadiness?.boundaryConflictCount ?? null,
        humanDecisionCount: result.bundleSummary?.finalSynthesisReadiness?.humanDecisionCount ?? null,
        pendingGovernanceGateCount: result.bundleSummary?.finalSynthesisReadiness?.pendingGovernanceGateCount ?? null,
        unboundBindingCount: result.bundleSummary?.finalSynthesisReadiness?.unboundBindingCount ?? null
      }),
      humanReviewItemCount: result.bundleSummary?.humanReviewItemCount ?? null,
      runtimeTouched: result.bundleSummary?.runtimeTouched
    }),
    bindingEntries: projectList(
      result.assetBundleCandidate?.manifest?.bindingEntries,
      (item) => compactObject({
        bindingType: normalizeText(item.bindingType) || null,
        status: normalizeText(item.status) || null,
        targetSystemRef: summarizeTargetSystemRef(item.targetSystemRef)
      }),
      8
    ),
    openBindings: projectList(
      result.assetBundleCandidate?.reviewChecklist?.openBindings,
      (item) => compactObject({
        bindingType: normalizeText(item.bindingType) || null,
        status: normalizeText(item.status) || null,
        targetSystemRef: summarizeTargetSystemRef(item.targetSystemRef)
      }),
      8
    ),
    governanceGates: projectList(
      result.assetBundleCandidate?.reviewChecklist?.governanceGates,
      (item) => compactObject({
        gateId: normalizeText(item.gateId) || null,
        label: shortenText(item.label, 80) || null,
        status: normalizeText(item.status) || null,
        policyContextSummary: summarizePolicyContextSummary(item.policyContextSummary)
      }),
      8
    ),
    humanActionChecklist: compactList(
      result.assetBundleCandidate?.reviewChecklist?.humanActionChecklist,
      8
    ).map((item) => shortenText(item, 120)),
    diagnostics: compactObject({
      sourceMode: normalizeText(result.diagnostics?.sourceMode) || null,
      runtimeTouched: result.diagnostics?.runtimeTouched
    }),
    trustSnapshot: summarizeTrustSnapshot(result.assetBundleCandidate?.trustSnapshot),
    safetyBoundary: summarizeSafetyBoundary(result.assetBundleCandidate?.safetyBoundary)
  });
}

function deriveStageTrustSnapshots(payload = {}) {
  return compactObject({
    knowledgeBase: summarizeTrustSnapshot(payload.knowledgeBase?.trustSnapshot || payload.knowledgeBase?.knowledgeBase?.trustSnapshot),
    semantic: summarizeTrustSnapshot(payload.semanticGrading?.semanticGrading?.trustSnapshot),
    strategy: summarizeTrustSnapshot(payload.buildStrategy?.buildStrategyDraft?.trustSnapshot),
    patch: summarizeTrustSnapshot(payload.packPatch?.patchCandidate?.trustSnapshot),
    blueprint: summarizeTrustSnapshot(payload.blueprintCandidate?.blueprintCandidate?.trustSnapshot),
    assetGraph: summarizeTrustSnapshot(payload.assetGraphCandidate?.assetGraphCandidate?.trustSnapshot),
    assetBundle: summarizeTrustSnapshot(payload.assetBundleCandidate?.assetBundleCandidate?.trustSnapshot)
  });
}

function pickCurrentTrustStage(stageTrustSnapshots = {}) {
  const stageOrder = ["knowledgeBase", "semantic", "strategy", "patch", "blueprint", "assetGraph", "assetBundle"];
  let latestReady = null;
  for (const stageKey of stageOrder) {
    const snapshot = stageTrustSnapshots[stageKey];
    if (!snapshot) {
      continue;
    }
    latestReady = {
      stageKey,
      snapshot
    };
    if (snapshot.canProceed !== true || snapshot.trustState !== "ready_for_next_stage") {
      return {
        stageKey,
        snapshot
      };
    }
  }
  return latestReady;
}

function buildTrustContextDigest(payload = {}, taskType = "pack_bootstrap") {
  const stageTrustSnapshots = deriveStageTrustSnapshots(payload);
  const allowedKeys = TASK_STAGE_RESULT_KEYS[taskType] || Object.keys(stageTrustSnapshots);
  const filteredStageTrustSnapshots = compactObject(
    Object.fromEntries(
      Object.entries(stageTrustSnapshots).filter(([stageKey]) => allowedKeys.includes(stageKey))
    )
  );
  const currentTrustStage = pickCurrentTrustStage(stageTrustSnapshots);
  return compactObject({
    stageTrustSnapshots: filteredStageTrustSnapshots,
    currentTrustStageKey: currentTrustStage?.stageKey || null,
    currentTrustSnapshot: allowedKeys.includes(currentTrustStage?.stageKey)
      ? currentTrustStage?.snapshot || null
      : null
  });
}

function buildPolicyContextDigest(payload = {}) {
  const pdeInputContract = payload.pdeInputContract || null;
  const buildStrategy = payload.buildStrategy || null;
  const packPatch = payload.packPatch || null;
  const blueprintCandidate = payload.blueprintCandidate || null;
  const assetBundleCandidate = payload.assetBundleCandidate || null;
  const policyContextInput = pdeInputContract?.pdeTasks?.policyContextInput || [];
  return compactObject({
    pdeInputSummary: buildPolicyContextInputSummary(policyContextInput),
    buildStrategySummary: summarizePolicyContextSummary(buildStrategy?.buildStrategyDraft?.policyContextSummary),
    sampleDecisionRefs: projectList(
      buildStrategy?.candidateDecisions,
      (item) => compactObject({
        decisionId: normalizeText(item.decisionId) || null,
        candidateId: normalizeText(item.candidateId) || null,
        policyContextRefs: projectPolicyContextRefs(item.policyContextRefs, 4)
      }),
      6
    ),
    patchSummary: summarizePolicyContextSummary(packPatch?.patchCandidate?.sourceBuildStrategyRef?.policyContextSummary),
    samplePatchChangeRefs: projectList(
      packPatch?.candidateChanges,
      (item) => compactObject({
        changeId: normalizeText(item.changeId) || null,
        candidateId: normalizeText(item.candidateId) || null,
        policyContextRefs: projectPolicyContextRefs(item.policyContextRefs, 4)
      }),
      6
    ),
    blueprintSummary: summarizePolicyContextSummary(
      blueprintCandidate?.blueprintCandidate?.sourcePatchCandidateRef?.policyContextSummary
    ),
    governanceGateSummaries: projectList(
      assetBundleCandidate?.assetBundleCandidate?.reviewChecklist?.governanceGates
        || blueprintCandidate?.governanceGates,
      (item) => compactObject({
        gateId: normalizeText(item.gateId) || null,
        label: shortenText(item.label, 80) || null,
        policyContextSummary: summarizePolicyContextSummary(item.policyContextSummary)
      }),
      6
    )
  });
}

const TASK_STAGE_RESULT_KEYS = Object.freeze({
  pack_bootstrap: ["candidate", "semantic", "strategy", "patch", "review", "knowledgeBase", "blueprint", "assetGraph", "assetBundle"],
  pack_review: ["candidate", "semantic", "strategy", "patch", "knowledgeBase", "evidenceWriteback", "evidenceResolution", "conflictReview", "packSynthesis"],
  pack_optimize: ["strategy", "patch", "knowledgeBase", "evidenceResolution", "conflictReview", "packSynthesis", "blueprint", "assetGraph", "assetBundle"],
  evidence_collect: ["candidate", "semantic", "strategy", "knowledgeBase"],
  evidence_resolve: ["semantic", "strategy", "knowledgeBase", "evidenceWriteback"],
  conflict_review: ["semantic", "strategy", "knowledgeBase", "evidenceWriteback", "evidenceResolution"],
  pack_synthesize: ["strategy", "patch", "review", "knowledgeBase", "evidenceWriteback", "evidenceResolution", "conflictReview", "blueprint", "assetGraph", "assetBundle"],
  cross_review: ["knowledgeBase", "evidenceResolution", "conflictReview", "packSynthesis"]
});

const READONLY_STAGE_TOOL_METADATA = Object.freeze({
  candidate: {
    name: "read_candidate_stage",
    description: "读取 DKB 候选池摘要、样本候选和资料来源分布"
  },
  semantic: {
    name: "read_semantic_stage",
    description: "读取 PDE 语义分级、证据缺口、冲突和人工复核队列摘要"
  },
  strategy: {
    name: "read_strategy_stage",
    description: "读取 PDE 决策策略、候选裁决和策略上下文摘要"
  },
  patch: {
    name: "read_patch_stage",
    description: "读取 DPF 候选编译变更、目标区域和来源策略摘要"
  },
  review: {
    name: "read_review_stage",
    description: "读取 DPF 审查视图、优先队列和风险卡摘要"
  },
  knowledgeBase: {
    name: "read_knowledge_base_stage",
    description: "读取 DKB 知识域、隔离边界、治理队列和来源分级摘要"
  },
  evidenceWriteback: {
    name: "read_evidence_writeback_stage",
    description: "读取证据回写任务、补证据候选队列和核查计划摘要"
  },
  evidenceResolution: {
    name: "read_evidence_resolution_stage",
    description: "读取证据核查结论、未解决缺口和来源候选摘要"
  },
  conflictReview: {
    name: "read_conflict_review_stage",
    description: "读取冲突审查结论、真假冲突和裁决计划摘要"
  },
  packSynthesis: {
    name: "read_pack_synthesis_stage",
    description: "读取综合成包摘要、规则集合、工具绑定和未解决项"
  },
  blueprint: {
    name: "read_blueprint_stage",
    description: "读取蓝图编译候选、绑定位、交付面和治理门摘要"
  },
  assetGraph: {
    name: "read_asset_graph_stage",
    description: "读取资产关系图、节点边分布和未匹配绑定面摘要"
  },
  assetBundle: {
    name: "read_asset_bundle_stage",
    description: "读取资产清单、绑定条目、治理门和人工动作清单摘要"
  }
});

const TASK_READONLY_TOOL_NAMES = Object.freeze({
  evidence_collect: [
    "read_workbench_intent",
    "read_trust_context",
    "read_candidate_stage",
    "read_semantic_stage",
    "read_strategy_stage",
    "read_knowledge_base_stage",
    "read_candidate_by_id",
    "read_source_by_id",
    "read_chunk_by_id"
  ],
  evidence_resolve: [
    "read_workbench_intent",
    "read_trust_context",
    "read_agent_task_window",
    "read_agent_task_bus",
    "read_candidate_by_id",
    "read_source_by_id",
    "read_chunk_by_id",
    "read_queue_item_by_id",
    "read_evidence_writeback_stage",
    "read_knowledge_base_stage",
    "read_semantic_stage",
    "read_strategy_stage",
    "read_external_research"
  ]
});

function buildReadonlyToolInputSchema() {
  return {
    type: "object",
    properties: {
      focus: {
        type: "string",
        description: "可选，说明本次想查看的焦点。"
      }
    },
    additionalProperties: false
  };
}

function buildLookupReadonlyToolInputSchema(requiredKey, description) {
  return {
    type: "object",
    properties: compactObject({
      [requiredKey]: {
        type: "string",
        description: normalizeText(description) || `需要查询的 ${requiredKey}`
      },
      focus: {
        type: "string",
        description: "可选，说明本次想查看的焦点。"
      }
    }),
    required: [requiredKey],
    additionalProperties: false
  };
}

function canExposeReadonlyToolPayload(value) {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === "string") {
    return normalizeText(value).length > 0;
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === "object") {
    return Object.keys(value).length > 0;
  }
  return true;
}

function buildReadonlyToolDefinition(options = {}) {
  const name = normalizeText(options.name);
  const description = normalizeText(options.description) || `${name} 只读工具`;
  const staticResult = options.staticResult;
  const lookupKey = normalizeText(options.lookupKey);
  const lookupIndex = options.lookupIndex && typeof options.lookupIndex === "object" && !Array.isArray(options.lookupIndex)
    ? options.lookupIndex
    : null;
  if (!name) {
    return null;
  }
  if (!canExposeReadonlyToolPayload(staticResult) && !canExposeReadonlyToolPayload(lookupIndex)) {
    return null;
  }
  return {
    name,
    description,
    inputSchema: options.inputSchema || buildReadonlyToolInputSchema(),
    staticResult: canExposeReadonlyToolPayload(staticResult) ? staticResult : null,
    lookupKey: lookupKey || null,
    lookupIndex
  };
}

function appendLookupSection(lookupMap, lookupKey, section, payload) {
  const normalizedLookupKey = normalizeText(lookupKey);
  if (!normalizedLookupKey || !canExposeReadonlyToolPayload(payload)) {
    return;
  }
  if (!lookupMap[normalizedLookupKey]) {
    lookupMap[normalizedLookupKey] = {
      id: normalizedLookupKey,
      sections: []
    };
  }
  lookupMap[normalizedLookupKey].sections.push(compactObject({
    section: normalizeText(section) || null,
    payload
  }));
}

function finalizeLookupMap(lookupMap = {}, keyName) {
  return Object.fromEntries(
    Object.entries(lookupMap)
      .map(([lookupKey, item]) => [lookupKey, compactObject({
        [keyName]: lookupKey,
        sectionCount: Array.isArray(item.sections) ? item.sections.length : 0,
        sections: compactList(item.sections, 16)
      })])
      .filter(([, item]) => canExposeReadonlyToolPayload(item))
  );
}

function buildCandidateLookupIndex(context = {}) {
  const lookupMap = {};
  const stageResults = context.stageResults || {};
  for (const item of context.pdeInputContract?.sampleRuleGovernanceLoopRefs || []) {
    appendLookupSection(lookupMap, item.candidateId, "pdeInputContract.sampleRuleGovernanceLoopRefs", item);
  }
  for (const item of stageResults.candidate?.sampleCandidates || []) {
    appendLookupSection(lookupMap, item.candidateId, "candidate.sampleCandidates", item);
  }
  for (const item of stageResults.semantic?.sampleGradedCandidates || []) {
    appendLookupSection(lookupMap, item.candidateId, "semantic.sampleGradedCandidates", item);
  }
  for (const item of stageResults.semantic?.conflictFindings || []) {
    appendLookupSection(lookupMap, item.candidateId, "semantic.conflictFindings", item);
  }
  for (const item of stageResults.semantic?.evidenceGaps || []) {
    appendLookupSection(lookupMap, item.candidateId, "semantic.evidenceGaps", item);
  }
  for (const item of stageResults.semantic?.boundaryQuestions || []) {
    appendLookupSection(lookupMap, item.candidateId, "semantic.boundaryQuestions", item);
  }
  for (const item of stageResults.semantic?.humanReviewQueue || []) {
    appendLookupSection(lookupMap, item.candidateId, "semantic.humanReviewQueue", item);
  }
  for (const item of stageResults.strategy?.candidateDecisions || []) {
    appendLookupSection(lookupMap, item.candidateId, "strategy.candidateDecisions", item);
  }
  for (const item of stageResults.knowledgeBase?.entryGovernanceLoop?.sampleEntryQueue || []) {
    appendLookupSection(lookupMap, item.candidateId, "knowledgeBase.entryGovernanceLoop.sampleEntryQueue", item);
  }
  for (const item of stageResults.patch?.candidateChanges || []) {
    appendLookupSection(lookupMap, item.candidateId, "patch.candidateChanges", item);
  }
  for (const item of context.policyContext?.sampleDecisionRefs || []) {
    appendLookupSection(lookupMap, item.candidateId, "policyContext.sampleDecisionRefs", item);
  }
  for (const item of context.policyContext?.samplePatchChangeRefs || []) {
    appendLookupSection(lookupMap, item.candidateId, "policyContext.samplePatchChangeRefs", item);
  }
  for (const item of stageResults.evidenceWriteback?.sampleWritebackItems || []) {
    appendLookupSection(lookupMap, item.candidateId, "evidenceWriteback.sampleWritebackItems", item);
  }
  for (const item of stageResults.evidenceWriteback?.sampleCandidateTaskQueue || []) {
    appendLookupSection(lookupMap, item.candidateId, "evidenceWriteback.sampleCandidateTaskQueue", item);
  }
  for (const item of stageResults.evidenceResolution?.sampleVerifiedFindings || []) {
    appendLookupSection(lookupMap, item.candidateId, "evidenceResolution.sampleVerifiedFindings", item);
  }
  for (const item of stageResults.evidenceResolution?.sampleUnresolvedGaps || []) {
    appendLookupSection(lookupMap, item.candidateId, "evidenceResolution.sampleUnresolvedGaps", item);
  }
  return finalizeLookupMap(lookupMap, "candidateId");
}

function buildSourceLookupIndex(context = {}) {
  const lookupMap = {};
  const stageResults = context.stageResults || {};
  for (const item of context.pdeInputContract?.sampleSourceDocuments || []) {
    appendLookupSection(lookupMap, item.sourceId, "pdeInputContract.sampleSourceDocuments", item);
  }
  for (const item of context.pdeInputContract?.sampleKnowledgeChunks || []) {
    appendLookupSection(lookupMap, item.sourceId, "pdeInputContract.sampleKnowledgeChunks", item);
  }
  for (const item of context.pdeInputContract?.policyContextSummary?.sampleContexts || []) {
    for (const evidenceRef of item.evidenceRefs || []) {
      appendLookupSection(lookupMap, evidenceRef.sourceId, "pdeInputContract.policyContextEvidenceRefs", compactObject({
        contextId: item.contextId || null,
        evidenceRef
      }));
    }
  }
  for (const item of stageResults.candidate?.sampleCandidates || []) {
    appendLookupSection(lookupMap, item.sourceId, "candidate.sampleCandidates", item);
  }
  for (const item of stageResults.semantic?.sampleGradedCandidates || []) {
    appendLookupSection(lookupMap, item.sourceId, "semantic.sampleGradedCandidates", item);
  }
  for (const item of stageResults.evidenceWriteback?.sampleCandidateTaskQueue || []) {
    appendLookupSection(lookupMap, item.sourceId, "evidenceWriteback.sampleCandidateTaskQueue", item);
  }
  for (const item of stageResults.evidenceResolution?.sampleVerifiedFindings || []) {
    appendLookupSection(lookupMap, item.sourceId, "evidenceResolution.sampleVerifiedFindings", item);
  }
  for (const item of stageResults.evidenceResolution?.sampleUnresolvedGaps || []) {
    appendLookupSection(lookupMap, item.sourceId, "evidenceResolution.sampleUnresolvedGaps", item);
  }
  for (const item of stageResults.evidenceResolution?.sampleSourceCandidates || []) {
    appendLookupSection(lookupMap, item.sourceId, "evidenceResolution.sampleSourceCandidates", item);
  }
  return finalizeLookupMap(lookupMap, "sourceId");
}

function buildPolicyContextLookupIndex(context = {}) {
  const lookupMap = {};
  for (const item of context.pdeInputContract?.policyContextSummary?.sampleContexts || []) {
    appendLookupSection(lookupMap, item.contextId, "pdeInputContract.policyContextSummary.sampleContexts", item);
  }
  for (const item of context.policyContext?.sampleDecisionRefs || []) {
    for (const policyContextRef of item.policyContextRefs || []) {
      appendLookupSection(lookupMap, policyContextRef.contextId, "policyContext.sampleDecisionRefs", compactObject({
        decisionId: item.decisionId || null,
        candidateId: item.candidateId || null,
        policyContextRef
      }));
    }
  }
  for (const item of context.policyContext?.samplePatchChangeRefs || []) {
    for (const policyContextRef of item.policyContextRefs || []) {
      appendLookupSection(lookupMap, policyContextRef.contextId, "policyContext.samplePatchChangeRefs", compactObject({
        changeId: item.changeId || null,
        candidateId: item.candidateId || null,
        policyContextRef
      }));
    }
  }
  return finalizeLookupMap(lookupMap, "contextId");
}

function buildChunkLookupIndex(context = {}) {
  const lookupMap = {};
  const stageResults = context.stageResults || {};
  for (const item of context.pdeInputContract?.sampleKnowledgeChunks || []) {
    appendLookupSection(lookupMap, item.chunkId, "pdeInputContract.sampleKnowledgeChunks", item);
  }
  for (const item of context.pdeInputContract?.policyContextSummary?.sampleContexts || []) {
    for (const evidenceRef of item.evidenceRefs || []) {
      appendLookupSection(lookupMap, evidenceRef.chunkId, "pdeInputContract.policyContextEvidenceRefs", compactObject({
        contextId: item.contextId || null,
        evidenceRef
      }));
    }
  }
  for (const item of stageResults.candidate?.sampleCandidates || []) {
    appendLookupSection(lookupMap, item.chunkId, "candidate.sampleCandidates", item);
  }
  for (const item of stageResults.evidenceWriteback?.sampleCandidateTaskQueue || []) {
    appendLookupSection(lookupMap, item.chunkId, "evidenceWriteback.sampleCandidateTaskQueue", item);
  }
  for (const item of stageResults.evidenceResolution?.sampleVerifiedFindings || []) {
    appendLookupSection(lookupMap, item.chunkId, "evidenceResolution.sampleVerifiedFindings", item);
  }
  for (const item of stageResults.evidenceResolution?.sampleUnresolvedGaps || []) {
    appendLookupSection(lookupMap, item.chunkId, "evidenceResolution.sampleUnresolvedGaps", item);
  }
  return finalizeLookupMap(lookupMap, "chunkId");
}

function buildQueueItemLookupIndex(context = {}) {
  const lookupMap = {};
  const stageResults = context.stageResults || {};
  for (const item of context.agentTaskWindow?.batchItems || []) {
    appendLookupSection(lookupMap, item.queueItemId, "agentTaskWindow.batchItems", item);
  }
  for (const item of stageResults.evidenceWriteback?.sampleCandidateTaskQueue || []) {
    appendLookupSection(lookupMap, item.queueItemId, "evidenceWriteback.sampleCandidateTaskQueue", item);
  }
  for (const item of context.externalResearch?.items || []) {
    appendLookupSection(lookupMap, item.queueItemId, "externalResearch.items", item);
  }
  return finalizeLookupMap(lookupMap, "queueItemId");
}

function buildTaskLookupIndex(context = {}) {
  const lookupMap = {};
  for (const item of context.agentTaskBus?.activeTasks || []) {
    appendLookupSection(lookupMap, item.taskId, "agentTaskBus.activeTasks", item);
  }
  return finalizeLookupMap(lookupMap, "taskId");
}

function buildDecisionLookupIndex(context = {}) {
  const lookupMap = {};
  const stageResults = context.stageResults || {};
  for (const item of stageResults.strategy?.candidateDecisions || []) {
    appendLookupSection(lookupMap, item.decisionId, "strategy.candidateDecisions", item);
  }
  for (const item of context.policyContext?.sampleDecisionRefs || []) {
    appendLookupSection(lookupMap, item.decisionId, "policyContext.sampleDecisionRefs", item);
  }
  return finalizeLookupMap(lookupMap, "decisionId");
}

function buildChangeLookupIndex(context = {}) {
  const lookupMap = {};
  const stageResults = context.stageResults || {};
  for (const item of stageResults.patch?.candidateChanges || []) {
    appendLookupSection(lookupMap, item.changeId, "patch.candidateChanges", item);
  }
  for (const item of context.policyContext?.samplePatchChangeRefs || []) {
    appendLookupSection(lookupMap, item.changeId, "policyContext.samplePatchChangeRefs", item);
  }
  for (const item of stageResults.blueprint?.candidateCollections?.sampleCandidateChangeRefs || []) {
    appendLookupSection(lookupMap, item.changeId, "blueprint.candidateCollections.sampleCandidateChangeRefs", item);
  }
  return finalizeLookupMap(lookupMap, "changeId");
}

const TASK_PROMPT_CONTEXT_KEYS = Object.freeze({
  pack_bootstrap: [
    "schemaVersion",
    "businessGoal",
    "businessConstraints",
    "reviewFocus",
    "nextActionBias",
    "sourceMode",
    "sourceRoot",
    "topK",
    "workbenchIntent",
    "businessGoalResolution",
    "businessConstraintsResolution",
    "reviewFocusResolution",
    "nextActionBiasResolution",
    "agentTaskBus",
    "pdeInputContract",
    "policyContext",
    "trustContext",
    "governanceReview",
    "stageResults",
    "externalResearch",
    "availableReadonlyTools"
  ],
  pack_review: [
    "schemaVersion",
    "businessGoal",
    "businessConstraints",
    "reviewFocus",
    "nextActionBias",
    "sourceMode",
    "sourceRoot",
    "topK",
    "workbenchIntent",
    "businessGoalResolution",
    "businessConstraintsResolution",
    "reviewFocusResolution",
    "nextActionBiasResolution",
    "agentTaskWindow",
    "agentTaskBus",
    "pdeInputContract",
    "policyContext",
    "trustContext",
    "governanceReview",
    "stageResults",
    "externalResearch",
    "governanceFeedback",
    "availableReadonlyTools"
  ],
  pack_optimize: [
    "schemaVersion",
    "businessGoal",
    "businessConstraints",
    "reviewFocus",
    "nextActionBias",
    "sourceMode",
    "sourceRoot",
    "topK",
    "workbenchIntent",
    "businessGoalResolution",
    "businessConstraintsResolution",
    "reviewFocusResolution",
    "nextActionBiasResolution",
    "agentTaskWindow",
    "agentTaskBus",
    "policyContext",
    "trustContext",
    "governanceReview",
    "stageResults",
    "externalResearch",
    "governanceFeedback",
    "availableReadonlyTools"
  ],
  evidence_collect: [
    "schemaVersion",
    "businessGoal",
    "businessConstraints",
    "reviewFocus",
    "nextActionBias",
    "sourceMode",
    "agentTaskWindow",
    "agentTaskBus",
    "trustContext",
    "stageResults",
    "availableReadonlyTools"
  ],
  evidence_resolve: [
    "schemaVersion",
    "businessGoal",
    "businessConstraints",
    "reviewFocus",
    "nextActionBias",
    "sourceMode",
    "agentTaskWindow",
    "trustContext",
    "stageResults",
    "externalResearch",
    "governanceFeedback",
    "availableReadonlyTools"
  ],
  conflict_review: [
    "schemaVersion",
    "businessGoal",
    "businessConstraints",
    "reviewFocus",
    "nextActionBias",
    "sourceMode",
    "agentTaskWindow",
    "agentTaskBus",
    "trustContext",
    "stageResults",
    "externalResearch",
    "governanceFeedback",
    "availableReadonlyTools"
  ],
  pack_synthesize: [
    "schemaVersion",
    "businessGoal",
    "businessConstraints",
    "reviewFocus",
    "nextActionBias",
    "sourceMode",
    "sourceRoot",
    "topK",
    "workbenchIntent",
    "businessGoalResolution",
    "businessConstraintsResolution",
    "reviewFocusResolution",
    "nextActionBiasResolution",
    "agentTaskWindow",
    "agentTaskBus",
    "policyContext",
    "trustContext",
    "governanceReview",
    "stageResults",
    "externalResearch",
    "governanceFeedback",
    "availableReadonlyTools"
  ],
  cross_review: [
    "schemaVersion",
    "businessGoal",
    "businessConstraints",
    "reviewFocus",
    "nextActionBias",
    "agentTaskWindow",
    "agentTaskBus",
    "policyContext",
    "trustContext",
    "governanceReview",
    "stageResults",
    "orchestration",
    "externalResearch",
    "governanceFeedback",
    "availableReadonlyTools"
  ]
});

function pickPromptContextFields(context = {}, taskType = "pack_bootstrap") {
  const allowlist = TASK_PROMPT_CONTEXT_KEYS[taskType];
  if (!Array.isArray(allowlist) || allowlist.length === 0) {
    return context;
  }
  return compactObject(
    Object.fromEntries(
      allowlist.map((key) => [key, context[key]])
    )
  );
}

function buildPromptContext(value, depth = 0, path = []) {
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === "string") {
    return shortenText(value, 160);
  }
  if (typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    const currentKey = path[path.length - 1] || "";
    const maxItems = currentKey === "availableReadonlyTools"
      ? 12
      : depth === 0
        ? 6
        : 3;
    return compactList(value, maxItems).map((item) => buildPromptContext(item, depth + 1, path));
  }
  return compactObject(
    Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, buildPromptContext(item, depth + 1, [...path, key])])
    )
  );
}

function buildPromptReadonlyToolsDigest(readonlyTools = [], taskType = "pack_bootstrap") {
  const contextAssemblyPolicy = getContextAssemblyPolicy(taskType);
  const compactSummaryOnly = contextAssemblyPolicy.agentTaskWindowMode === "summary_only";
  return readonlyTools.map((item) => compactObject({
    name: item.name,
    description: compactSummaryOnly ? null : item.description,
    lookupKey: item.lookupKey || null
  }));
}

function buildWorkbenchReadonlyTools(context = {}, taskType = "pack_bootstrap") {
  const tools = [];
  const sharedToolCandidates = [
    buildReadonlyToolDefinition({
      name: "read_workbench_intent",
      description: "读取当前任务的业务目标、业务约束、复核重点和下一步偏向",
      staticResult: compactObject({
        workbenchIntent: context.workbenchIntent || null,
        businessGoal: context.businessGoal || null,
        businessConstraints: context.businessConstraints || null,
        reviewFocus: compactList(context.reviewFocus, 5),
        nextActionBias: context.nextActionBias || null
      })
    }),
    buildReadonlyToolDefinition({
      name: "read_policy_context",
      description: "读取策略上下文、证据引用和治理门摘要",
      staticResult: context.policyContext || null
    }),
    buildReadonlyToolDefinition({
      name: "read_trust_context",
      description: "读取当前可信状态、开放风险、可继续条件和阶段信号",
      staticResult: context.trustContext || null
    }),
    buildReadonlyToolDefinition({
      name: "read_governance_review",
      description: "读取当前治理门状态、阻断项和推荐动作摘要",
      staticResult: context.governanceReview || null
    }),
    buildReadonlyToolDefinition({
      name: "read_agent_task_window",
      description: "读取当前自动任务窗口、批次样本和评分摘要",
      staticResult: context.agentTaskWindow || null
    }),
    buildReadonlyToolDefinition({
      name: "read_agent_task_bus",
      description: "读取当前 frontchain task bus、任务摘要和活动 task 列表",
      staticResult: context.agentTaskBus || null
    }),
    buildReadonlyToolDefinition({
      name: "read_external_research",
      description: "读取联网检索摘要、外部发现和候选证据样本",
      staticResult: context.externalResearch || null
    })
  ].filter(Boolean);
  tools.push(...sharedToolCandidates);

  const candidateLookupIndex = buildCandidateLookupIndex(context);
  const sourceLookupIndex = buildSourceLookupIndex(context);
  const policyContextLookupIndex = buildPolicyContextLookupIndex(context);
  const chunkLookupIndex = buildChunkLookupIndex(context);
  const queueItemLookupIndex = buildQueueItemLookupIndex(context);
  const taskLookupIndex = buildTaskLookupIndex(context);
  const decisionLookupIndex = buildDecisionLookupIndex(context);
  const changeLookupIndex = buildChangeLookupIndex(context);
  tools.push(...[
    buildReadonlyToolDefinition({
      name: "read_candidate_by_id",
      description: "按 candidateId 精准读取该候选在各阶段里的判断、证据和变更轨迹",
      inputSchema: buildLookupReadonlyToolInputSchema("candidateId", "需要查询的 candidateId"),
      lookupKey: "candidateId",
      lookupIndex: candidateLookupIndex
    }),
    buildReadonlyToolDefinition({
      name: "read_source_by_id",
      description: "按 sourceId 精准读取该来源在资料、证据和候选链路里的摘要",
      inputSchema: buildLookupReadonlyToolInputSchema("sourceId", "需要查询的 sourceId"),
      lookupKey: "sourceId",
      lookupIndex: sourceLookupIndex
    }),
    buildReadonlyToolDefinition({
      name: "read_context_by_id",
      description: "按 contextId 精准读取该策略上下文的定义、引用点和关联候选",
      inputSchema: buildLookupReadonlyToolInputSchema("contextId", "需要查询的 contextId"),
      lookupKey: "contextId",
      lookupIndex: policyContextLookupIndex
    }),
    buildReadonlyToolDefinition({
      name: "read_chunk_by_id",
      description: "按 chunkId 精准读取知识切片在资料、证据和候选链路中的引用轨迹",
      inputSchema: buildLookupReadonlyToolInputSchema("chunkId", "需要查询的 chunkId"),
      lookupKey: "chunkId",
      lookupIndex: chunkLookupIndex
    }),
    buildReadonlyToolDefinition({
      name: "read_queue_item_by_id",
      description: "按 queueItemId 精准读取自动任务队列项、补证据任务和外部检索结果",
      inputSchema: buildLookupReadonlyToolInputSchema("queueItemId", "需要查询的 queueItemId"),
      lookupKey: "queueItemId",
      lookupIndex: queueItemLookupIndex
    }),
    buildReadonlyToolDefinition({
      name: "read_task_by_id",
      description: "按 taskId 精准读取当前 frontchain task 的状态、执行方式和证据需求",
      inputSchema: buildLookupReadonlyToolInputSchema("taskId", "需要查询的 taskId"),
      lookupKey: "taskId",
      lookupIndex: taskLookupIndex
    }),
    buildReadonlyToolDefinition({
      name: "read_decision_by_id",
      description: "按 decisionId 精准读取 PDE 决策项及其关联策略上下文",
      inputSchema: buildLookupReadonlyToolInputSchema("decisionId", "需要查询的 decisionId"),
      lookupKey: "decisionId",
      lookupIndex: decisionLookupIndex
    }),
    buildReadonlyToolDefinition({
      name: "read_change_by_id",
      description: "按 changeId 精准读取 DPF 变更项及其关联上下文和后续编译引用",
      inputSchema: buildLookupReadonlyToolInputSchema("changeId", "需要查询的 changeId"),
      lookupKey: "changeId",
      lookupIndex: changeLookupIndex
    })
  ].filter(Boolean));

  const stageResults = context.stageResults || {};
  const allowedStageKeys = TASK_STAGE_RESULT_KEYS[taskType] || Object.keys(stageResults);
  for (const stageKey of allowedStageKeys) {
    const metadata = READONLY_STAGE_TOOL_METADATA[stageKey];
    const stageResult = stageResults[stageKey];
    if (!metadata || !canExposeReadonlyToolPayload(stageResult)) {
      continue;
    }
    const definition = buildReadonlyToolDefinition({
      name: metadata.name,
      description: metadata.description,
      staticResult: compactObject({
        stageKey,
        stageResult
      })
    });
    if (definition) {
      tools.push(definition);
    }
  }
  const allowlist = TASK_READONLY_TOOL_NAMES[taskType];
  if (!Array.isArray(allowlist) || allowlist.length === 0) {
    return tools;
  }
  const allowedNames = new Set(allowlist);
  return tools.filter((item) => allowedNames.has(item.name));
}

function buildAllStageResultDigests(payload = {}) {
  return compactObject({
    candidate: buildCandidateDigest(payload),
    semantic: buildSemanticDigest(payload),
    strategy: buildStrategyDigest(payload),
    patch: buildPatchDigest(payload),
    review: buildReviewDigest(payload),
    knowledgeBase: buildKnowledgeBaseDigest(payload),
    evidenceWriteback: buildEvidenceWritebackDigest(payload),
    evidenceResolution: buildEvidenceResolutionDigest(payload),
    conflictReview: buildConflictReviewDigest(payload),
    packSynthesis: buildPackSynthesisDigest(payload),
    blueprint: buildBlueprintDigest(payload),
    assetGraph: buildAssetGraphDigest(payload),
    assetBundle: buildAssetBundleDigest(payload)
  });
}

function pickTaskStageResults(allStageResults = {}, taskType = "pack_bootstrap") {
  const allowedKeys = TASK_STAGE_RESULT_KEYS[taskType] || Object.keys(allStageResults);
  return compactObject(
    Object.fromEntries(
      allowedKeys
        .filter((key) => allStageResults[key] && Object.keys(allStageResults[key]).length > 0)
        .map((key) => [key, allStageResults[key]])
    )
  );
}

function buildWorkbenchContext(payload = {}, taskType = "pack_bootstrap") {
  const workbenchIntent = payload.workbenchIntent?.schemaVersion
    ? payload.workbenchIntent
    : resolveWorkbenchIntent(payload, taskType);
  const allStageResults = buildAllStageResultDigests(payload);
  const policyContext = buildPolicyContextDigest(payload);
  const trustContext = buildTrustContextDigest(payload, taskType);
  const governanceFeedback = Array.isArray(payload.governanceFeedback)
    ? payload.governanceFeedback.filter((item) => item && typeof item === "object").slice(-6)
    : [];
  const agentTaskWindow = payload.agentTaskWindow && typeof payload.agentTaskWindow === "object"
    ? compactObject({
      stageId: normalizeText(payload.agentTaskWindow.stageId) || null,
      roundIndex: Number.isFinite(Number(payload.agentTaskWindow.roundIndex))
        ? Number(payload.agentTaskWindow.roundIndex)
        : null,
      roundCount: Number.isFinite(Number(payload.agentTaskWindow.roundCount))
        ? Number(payload.agentTaskWindow.roundCount)
        : null,
      batchSize: Number.isFinite(Number(payload.agentTaskWindow.batchSize))
        ? Number(payload.agentTaskWindow.batchSize)
        : null,
      dominantRoleHint: normalizeText(payload.agentTaskWindow.dominantRoleHint) || null,
      queueSummary: payload.agentTaskWindow.queueSummary || null,
      batchItems: projectList(
        payload.agentTaskWindow.batchItems,
        (item) => compactObject({
          taskId: normalizeText(item.taskId) || null,
          taskType: normalizeText(item.taskType) || null,
          queueItemId: normalizeText(item.queueItemId) || null,
          queueKind: normalizeText(item.queueKind) || null,
          candidateId: normalizeText(item.candidateId) || null,
          candidateType: normalizeText(item.candidateType) || null,
          priority: normalizeText(item.priority) || null,
          acquisitionMode: normalizeText(item.acquisitionMode) || null,
          automationDisposition: normalizeText(item.automationDisposition) || null,
          automationAction: normalizeText(item.automationAction) || null,
          nextActionOwner: normalizeText(item.nextActionOwner) || null,
          authorityLevel: normalizeText(item.authorityLevel) || null,
          sourceAuthorityScore: Number.isFinite(Number(item.sourceAuthorityScore))
            ? Number(item.sourceAuthorityScore)
            : null,
          sourceType: normalizeText(item.sourceType) || null,
          confidenceScore: Number.isFinite(Number(item.confidenceScore))
            ? Number(item.confidenceScore)
            : null,
          confidenceBand: normalizeText(item.confidenceBand) || null,
          reviewPriorityScore: Number.isFinite(Number(item.reviewPriorityScore))
            ? Number(item.reviewPriorityScore)
            : null,
          reviewPriorityBand: normalizeText(item.reviewPriorityBand) || null,
          sourceLabel: shortenText(item.sourceLabel, 100) || null,
          sourceId: normalizeText(item.sourceId) || null,
          chunkId: normalizeText(item.chunkId) || null,
          queueRank: Number.isFinite(Number(item.queueRank))
            ? Number(item.queueRank)
            : null,
          statement: shortenText(item.statement, 120) || null,
          reason: shortenText(item.reason, 120) || null,
          roleHint: normalizeText(item.roleHint) || null,
          queryHints: compactList(item.queryHints, 4).map((entry) => shortenText(entry, 80)),
          expectedEvidence: compactList(item.expectedEvidence, 4).map((entry) => shortenText(entry, 80))
        }),
        16
      )
    })
    : null;
  const agentTaskBus = payload.agentTaskBus && typeof payload.agentTaskBus === "object"
    ? compactObject({
      schemaVersion: normalizeText(payload.agentTaskBus.schemaVersion) || null,
      busId: normalizeText(payload.agentTaskBus.busId) || null,
      stageId: normalizeText(payload.agentTaskBus.stageId) || null,
      roundIndex: Number.isFinite(Number(payload.agentTaskBus.roundIndex))
        ? Number(payload.agentTaskBus.roundIndex)
        : null,
      roundCount: Number.isFinite(Number(payload.agentTaskBus.roundCount))
        ? Number(payload.agentTaskBus.roundCount)
        : null,
      parallelSlotIndex: Number.isFinite(Number(payload.agentTaskBus.parallelSlotIndex))
        ? Number(payload.agentTaskBus.parallelSlotIndex)
        : null,
      parallelSlotCount: Number.isFinite(Number(payload.agentTaskBus.parallelSlotCount))
        ? Number(payload.agentTaskBus.parallelSlotCount)
        : null,
      dominantRoleHint: normalizeText(payload.agentTaskBus.dominantRoleHint) || null,
      summary: payload.agentTaskBus.summary || null,
      activeTasks: projectList(
        payload.agentTaskBus.activeTasks,
        (item) => compactObject({
          taskId: normalizeText(item.taskId) || null,
          taskType: normalizeText(item.taskType) || null,
          stageId: normalizeText(item.stageId) || null,
          queueItemId: normalizeText(item.queueItemId) || null,
          queueKind: normalizeText(item.queueKind) || null,
          candidateId: normalizeText(item.candidateId) || null,
          candidateType: normalizeText(item.candidateType) || null,
          entryId: normalizeText(item.entryId) || null,
          entryStage: normalizeText(item.entryStage) || null,
          entryLoopState: normalizeText(item.entryLoopState) || null,
          priority: normalizeText(item.priority) || null,
          taskState: normalizeText(item.taskState) || null,
          nextActionOwner: normalizeText(item.nextActionOwner) || null,
          roleHint: normalizeText(item.roleHint) || null,
          statement: shortenText(item.statement, 120) || null,
          reason: shortenText(item.reason, 120) || null,
          sourceLabel: shortenText(item.sourceLabel, 100) || null,
          sourceId: normalizeText(item.sourceId) || null,
          chunkId: normalizeText(item.chunkId) || null,
          trustSignals: item.trustSignals || null,
          dispatchProfile: item.dispatchProfile || null,
          executionProfile: item.executionProfile || null,
          queryHints: compactList(item.queryHints, 4).map((entry) => shortenText(entry, 80)),
          expectedEvidence: compactList(item.expectedEvidence, 4).map((entry) => shortenText(entry, 80))
        }),
        16
      )
    })
    : null;
  const externalResearch = payload.externalResearch && typeof payload.externalResearch === "object"
    ? compactObject({
      schemaVersion: normalizeText(payload.externalResearch.schemaVersion) || null,
      provider: normalizeText(payload.externalResearch.provider) || null,
      stageId: normalizeText(payload.externalResearch.stageId) || null,
      cycleIndex: Number.isFinite(Number(payload.externalResearch.cycleIndex))
        ? Number(payload.externalResearch.cycleIndex)
        : null,
      roundIndex: Number.isFinite(Number(payload.externalResearch.roundIndex))
        ? Number(payload.externalResearch.roundIndex)
        : null,
      itemCount: Number.isFinite(Number(payload.externalResearch.itemCount))
        ? Number(payload.externalResearch.itemCount)
        : null,
      queryCount: Number.isFinite(Number(payload.externalResearch.queryCount))
        ? Number(payload.externalResearch.queryCount)
        : null,
      findingCount: Number.isFinite(Number(payload.externalResearch.findingCount))
        ? Number(payload.externalResearch.findingCount)
        : null,
      officialFindingCount: Number.isFinite(Number(payload.externalResearch.officialFindingCount))
        ? Number(payload.externalResearch.officialFindingCount)
        : null,
      highAuthorityFindingCount: Number.isFinite(Number(payload.externalResearch.highAuthorityFindingCount))
        ? Number(payload.externalResearch.highAuthorityFindingCount)
        : null,
      distinctDomainCount: Number.isFinite(Number(payload.externalResearch.distinctDomainCount))
        ? Number(payload.externalResearch.distinctDomainCount)
        : null,
      items: projectList(
        payload.externalResearch.items,
        (item) => compactObject({
          queueItemId: normalizeText(item.queueItemId) || null,
          candidateId: normalizeText(item.candidateId) || null,
          acquisitionMode: normalizeText(item.acquisitionMode) || null,
          query: shortenText(item.query, 120) || null,
          queryCount: Number.isFinite(Number(item.queryCount)) ? Number(item.queryCount) : null,
          findingCount: Number.isFinite(Number(item.findingCount)) ? Number(item.findingCount) : null,
          officialFindingCount: Number.isFinite(Number(item.officialFindingCount))
            ? Number(item.officialFindingCount)
            : null,
          highAuthorityFindingCount: Number.isFinite(Number(item.highAuthorityFindingCount))
            ? Number(item.highAuthorityFindingCount)
            : null,
          topAuthorityLevel: normalizeText(item.topAuthorityLevel) || null,
          findings: projectList(
            item.findings,
            (finding) => compactObject({
              title: shortenText(finding.title, 100) || null,
              link: normalizeText(finding.link) || null,
              snippet: shortenText(finding.snippet, 140) || null,
              date: normalizeText(finding.date) || null,
              domain: normalizeText(finding.domain) || null,
              authorityLevel: normalizeText(finding.authorityLevel) || null,
              sourceType: normalizeText(finding.sourceType) || null,
              overallScore: Number.isFinite(Number(finding.overallScore)) ? Number(finding.overallScore) : null,
              matchedTerms: compactList(finding.matchedTerms, 4)
            }),
            3
          )
        }),
        8
      )
    })
    : null;
  return compactObject({
    schemaVersion: "tad_os_workbench_hermes_context_v5",
    businessGoal: workbenchIntent.businessGoal || null,
    businessConstraints: workbenchIntent.businessConstraints || null,
    reviewFocus: compactList(workbenchIntent.reviewFocus, 5),
    nextActionBias: workbenchIntent.nextActionBias || null,
    sourceMode: normalizeText(payload.sourceMode) || null,
    sourceRoot: summarizeSourceRoot(payload.sourceRoot),
    registryRoot: normalizeText(payload.registryRoot) || null,
    outputDir: normalizeText(payload.outputDir) || null,
    topK: Number.isFinite(Number(payload.topK)) && Number(payload.topK) > 0
      ? Number(payload.topK)
      : null,
    governanceFeedback,
    workbenchIntent,
    businessGoalResolution: workbenchIntent.businessGoalResolution || null,
    businessConstraintsResolution: workbenchIntent.businessConstraintsResolution || null,
    reviewFocusResolution: workbenchIntent.reviewFocusResolution || null,
    nextActionBiasResolution: workbenchIntent.nextActionBiasResolution || null,
    agentTaskWindow,
    agentTaskBus,
    pdeInputContract: buildPdeInputContractDigest(payload),
    policyContext,
    trustContext,
    governanceReview: buildGovernanceReviewDigest({
      stageResults: allStageResults,
      policyContext,
      trustContext
    }),
    stageResults: pickTaskStageResults(allStageResults, taskType),
    orchestration: buildOrchestrationDigest(payload),
    externalResearch
  });
}

function buildStagePresence(context = {}) {
  const stageResults = context.stageResults || {};
  return {
    candidate: Boolean(stageResults.candidate && Object.keys(stageResults.candidate).length > 0),
    semantic: Boolean(stageResults.semantic && Object.keys(stageResults.semantic).length > 0),
    strategy: Boolean(stageResults.strategy && Object.keys(stageResults.strategy).length > 0),
    patch: Boolean(stageResults.patch && Object.keys(stageResults.patch).length > 0),
    knowledgeBase: Boolean(stageResults.knowledgeBase && Object.keys(stageResults.knowledgeBase).length > 0),
    evidenceWriteback: Boolean(stageResults.evidenceWriteback && Object.keys(stageResults.evidenceWriteback).length > 0),
    evidenceResolution: Boolean(stageResults.evidenceResolution && Object.keys(stageResults.evidenceResolution).length > 0),
    conflictReview: Boolean(stageResults.conflictReview && Object.keys(stageResults.conflictReview).length > 0),
    packSynthesis: Boolean(stageResults.packSynthesis && Object.keys(stageResults.packSynthesis).length > 0),
    blueprint: Boolean(stageResults.blueprint && Object.keys(stageResults.blueprint).length > 0),
    assetGraph: Boolean(stageResults.assetGraph && Object.keys(stageResults.assetGraph).length > 0),
    assetBundle: Boolean(stageResults.assetBundle && Object.keys(stageResults.assetBundle).length > 0),
    review: Boolean(stageResults.review && Object.keys(stageResults.review).length > 0)
  };
}

function parseJsonIfPossible(text) {
  const raw = normalizeText(text);
  if (!raw) {
    return null;
  }
  const normalized = raw.startsWith("```")
    ? raw
      .replace(/^```(?:json)?\s*/iu, "")
      .replace(/\s*```$/u, "")
      .trim()
    : raw;
  try {
    return JSON.parse(normalized);
  } catch (error) {
    return null;
  }
}

function buildWorkbenchTaskExecution(payload = {}) {
  const taskType = normalizeText(payload.taskType) || "pack_bootstrap";
  const taskConfig = getTaskDefinition(taskType);
  if (!taskConfig) {
    throw new Error(`unsupported_agent_task_type:${taskType}`);
  }
  const roleProfile = normalizeText(payload.roleProfileOverride) || taskConfig.profile;
  const roleToolsetsOverride = payload.toolsetsOverride && typeof payload.toolsetsOverride === "object" && !Array.isArray(payload.toolsetsOverride)
    ? payload.toolsetsOverride
    : null;

  const workbenchIntent = payload.workbenchIntent?.schemaVersion
    ? payload.workbenchIntent
    : resolveWorkbenchIntent(payload, taskType);
  const context = buildWorkbenchContext({
    ...payload,
    workbenchIntent
  }, taskType);
  const readonlyTools = buildWorkbenchReadonlyTools(context, taskType);
  const taskContract = buildWorkbenchTaskContract(taskType, {
    roleProfile
  });
  const stagePresence = buildStagePresence(context);
  const hasAnyStageResult = Object.values(stagePresence).some(Boolean);
  const governanceFeedback = Array.isArray(context.governanceFeedback) ? context.governanceFeedback : [];
  const businessGoal = workbenchIntent.businessGoal || "";
  const businessConstraints = normalizeText(workbenchIntent.businessConstraints);
  const reviewFocus = compactList(workbenchIntent.reviewFocus, 5);
  const nextActionBias = normalizeText(workbenchIntent.nextActionBias);
  const nextActionBiasDescription = describeNextActionBias(nextActionBias);
  const extraInstructions = normalizeText(payload.extraInstructions);
  const extraInstructionsBlock = extraInstructions
    ? extraInstructions
    : "";
  const llmStrategy = normalizeLlmStrategy(payload);
  const {
    resolvedBinding: llmBinding,
    matchedTaskBindingKey,
    appliedScopes: llmBindingAppliedScopes
  } = resolveTaskLlmBinding(taskType, roleProfile, llmStrategy);
  const llmBindingScopeExtras = normalizeScopeLabels(payload.llmBindingAppliedScopes || payload.llm_binding_applied_scopes, 8);
  const resolvedLlmBindingAppliedScopes = unique([
    ...(llmBindingAppliedScopes || []),
    ...llmBindingScopeExtras
  ]);
  const contextAssemblyPolicy = getContextAssemblyPolicy(taskType);
  const contextAssemblyOverride = normalizeContextAssemblyOverride(
    payload.contextAssemblyOverride || payload.context_assembly_override
  );
  const contextForPrompt = applyContextFragmentSelection(
    applyContextAssemblyOverride(context, contextAssemblyOverride),
    contextAssemblyOverride
  );
  const promptContextFocusRefs = buildContextFocusRefs(contextForPrompt);

  if (taskConfig.requireBusinessGoal && !businessGoal) {
    throw new Error("missing_business_goal");
  }
  if (taskConfig.requireAnyStageResult && !hasAnyStageResult) {
    throw new Error(`missing_${taskType}_context`);
  }
  if (!businessGoal && !businessConstraints && !context.sourceRoot && !hasAnyStageResult) {
    throw new Error("missing_workbench_context");
  }

  const missingRequiredStageResults = (taskContract.inputContract.requiredStageResults || [])
    .filter((stageKey) => !stagePresence[stageKey]);
  if (missingRequiredStageResults.length > 0) {
    throw new Error(`missing_${taskType}_required_stage_results:${missingRequiredStageResults.join(",")}`);
  }

  const taskPacket = compactObject({
    taskType,
    roleProfile,
    label: taskConfig.label,
    objective: businessGoal || null,
    objectiveSource: workbenchIntent.businessGoalResolution?.source || null,
    constraints: businessConstraints || null,
    constraintsSource: workbenchIntent.businessConstraintsResolution?.source || null,
    reviewFocus: reviewFocus.length > 0 ? reviewFocus : null,
    nextActionBias: nextActionBias || null,
    nextActionBiasDescription: nextActionBiasDescription || null,
    instruction: taskConfig.instruction,
    extraInstructions: extraInstructionsBlock || null
  });
  const executionRules = {
    mode: "structured_semantic_packet",
    contextPolicy: "context_only",
    prosePolicy: "minimal",
    outputPolicy: "json_only",
    forbidden: [
      "invent_facts",
      "school_specific_assumption",
      "formal_pack_mutation",
      "output_top_level_field_drift"
    ]
  };
  const modelPolicy = buildModelGovernancePolicy({
    taskType,
    taskDefinition: {
      profile: roleProfile,
      label: taskConfig.label
    },
    taskContract,
    compiledContext: contextForPrompt
  });
  const promptContext = buildPromptContext(compactObject({
    ...pickPromptContextFields(buildPromptContextSourceContext(contextForPrompt, taskType, {
      compactList,
      compactObject,
      normalizeText,
      projectList,
      shortenText
    }), taskType),
    availableReadonlyTools: buildPromptReadonlyToolsDigest(readonlyTools, taskType)
  }));
  const emitSeparateGovernanceFeedback = shouldEmitSeparateGovernanceFeedbackSection(taskType, promptContext);
  const promptContextForWorkbench = emitSeparateGovernanceFeedback
    ? compactObject({
      ...promptContext,
      governanceFeedback: null
    })
    : promptContext;
  const message = [
    "[TASK_PACKET]",
    JSON.stringify(taskPacket, null, 2),
    "[EXECUTION_RULES]",
    JSON.stringify(executionRules, null, 2),
    "[TASK_CONTRACT_JSON]",
    JSON.stringify(taskContract, null, 2),
    "[MODEL_POLICY_JSON]",
    JSON.stringify(modelPolicy, null, 2),
    emitSeparateGovernanceFeedback
      ? "[GOVERNANCE_FEEDBACK_JSON]"
      : "",
    emitSeparateGovernanceFeedback
      ? JSON.stringify(promptContext.governanceFeedback, null, 2)
      : "",
    "[WORKBENCH_CONTEXT_JSON]",
    JSON.stringify(promptContextForWorkbench, null, 2)
  ].filter(Boolean).join("\n");

  return {
    taskType,
    taskDefinition: {
      profile: roleProfile,
      label: taskConfig.label
    },
    taskContract,
    compiledContext: context,
    executionRequest: compactObject({
      roleProfile,
      prompt: compactObject({
        message
      }),
      modelConfig: llmBinding,
      modelStrategy: llmStrategy,
      toolsets: compactObject({
        enabled: Array.isArray(roleToolsetsOverride?.enabled)
          ? roleToolsetsOverride.enabled
          : (Array.isArray(taskConfig.enabledToolsets) ? taskConfig.enabledToolsets : null),
        disabled: Array.isArray(roleToolsetsOverride?.disabled)
          ? roleToolsetsOverride.disabled
          : (Array.isArray(taskConfig.disabledToolsets) ? taskConfig.disabledToolsets : null),
        readonly: readonlyTools
      })
    }),
    requestSummary: {
      taskType,
      profile: roleProfile,
      baseProfile: taskConfig.profile,
      roleProfileSource: normalizeText(payload.roleProfileOverride) ? "dynamic_override" : "task_contract_default",
      roleProfileReason: normalizeText(payload.roleProfileReason) || null,
      label: taskConfig.label,
      businessGoal: businessGoal || null,
      businessGoalSource: workbenchIntent.businessGoalResolution?.source || null,
      explicitBusinessGoal: workbenchIntent.explicitBusinessGoal || null,
      businessConstraints: businessConstraints || null,
      businessConstraintsSource: workbenchIntent.businessConstraintsResolution?.source || null,
      explicitBusinessConstraints: workbenchIntent.explicitBusinessConstraints || null,
      reviewFocus,
      reviewFocusSource: workbenchIntent.reviewFocusResolution?.source || null,
      nextActionBias: nextActionBias || null,
      nextActionBiasSource: workbenchIntent.nextActionBiasResolution?.source || null,
      executionSteeringFocusMode: normalizeText(payload.executionSteering?.focusMode) || null,
      executionSteeringReason: normalizeText(payload.executionSteering?.reason) || null,
      workbenchIntentSchemaVersion: workbenchIntent.schemaVersion,
      hasAnyStageResult,
      stagePresence,
      requiredStageResults: taskContract.inputContract.requiredStageResults,
      allowedStageResults: taskContract.inputContract.allowedStageResults,
      outputTopLevelFields: taskContract.outputContract.requiredTopLevelFields,
      communicationProtocol: taskContract.communicationProtocol || null,
      contextAssemblyPolicyVersion: CONTEXT_ASSEMBLY_POLICY_VERSION,
      contextAssemblyPolicyId: contextAssemblyPolicy.policyId,
      contextAssemblyHistoryCarryMode: contextAssemblyPolicy.historyCarryMode || null,
      contextAssemblyMaxPromptQueueItems: contextAssemblyPolicy.maxPromptQueueItems ?? null,
      contextAssemblyMaxGovernanceFeedbackItems: contextAssemblyPolicy.maxGovernanceFeedbackItems ?? null,
      contextAssemblyOverrideApplied: Boolean(contextAssemblyOverride),
      contextAssemblyOverrideReason: contextAssemblyOverride?.reason || null,
      contextAssemblyAppliedScopes: contextAssemblyOverride?.appliedScopes || null,
      contextAssemblyFragmentSelectionApplied: Boolean(contextAssemblyOverride && promptContextFocusRefs.totalRefCount > 0),
      contextAssemblyRelevantReferenceCount: promptContextFocusRefs.totalRefCount || 0,
      contextAssemblyEffectiveHistoryCarryMode: contextAssemblyOverride?.historyCarryMode || contextAssemblyPolicy.historyCarryMode || null,
      contextAssemblyEffectiveMaxPromptQueueItems: contextAssemblyOverride?.maxPromptQueueItems ?? contextAssemblyPolicy.maxPromptQueueItems ?? null,
      contextAssemblyEffectiveMaxGovernanceFeedbackItems: contextAssemblyOverride?.maxGovernanceFeedbackItems ?? contextAssemblyPolicy.maxGovernanceFeedbackItems ?? null,
      contextAssemblyEffectiveMaxExternalResearchItems: contextAssemblyOverride?.maxExternalResearchItems ?? null,
      contextAssemblyEffectiveMaxExternalResearchFindingsPerItem: contextAssemblyOverride?.maxExternalResearchFindingsPerItem ?? null,
      taskContractSchemaVersion: taskContract.schemaVersion,
      contextSchemaVersion: context.schemaVersion,
      promptContextSchemaVersion: promptContext.schemaVersion || context.schemaVersion,
      llmStrategy: summarizeLlmStrategy(llmStrategy, matchedTaskBindingKey),
      llmBinding,
      llmBindingAppliedScopes: resolvedLlmBindingAppliedScopes,
      messageCharCount: message.length,
      autonomousBatchMode: Boolean(context.agentTaskWindow),
      agentTaskWindowStageId: context.agentTaskWindow?.stageId || null,
      agentTaskBusId: context.agentTaskBus?.busId || null,
      agentTaskBusStageId: context.agentTaskBus?.stageId || null,
      agentTaskBusActiveTaskCount: context.agentTaskBus?.summary?.activeTaskCount ?? null,
      agentTaskBusRemainingTaskCount: context.agentTaskBus?.summary?.remainingTaskCount ?? null,
      agentTaskWindowRoundIndex: context.agentTaskWindow?.roundIndex ?? null,
      agentTaskWindowRoundCount: context.agentTaskWindow?.roundCount ?? null,
      dominantRoleHint: context.agentTaskWindow?.dominantRoleHint || null,
      roleDistribution: context.agentTaskWindow?.queueSummary?.roleDistribution || null,
      autonomousQueueDispatchProfileSummary: context.agentTaskWindow?.queueSummary?.dispatchProfileSummary || null,
      autonomousQueueDominantDispatchHint: context.agentTaskWindow?.queueSummary?.dispatchProfileSummary?.dominantDispatchHint || null,
      autonomousQueueDominantNextStageHint: context.agentTaskWindow?.queueSummary?.dispatchProfileSummary?.dominantNextStageHint || null,
      autonomousQueueHighLlmValueItemCount: context.agentTaskWindow?.queueSummary?.dispatchProfileSummary?.highLlmValueItemCount ?? null,
      autonomousQueuePrioritizeLlmResolutionItemCount: context.agentTaskWindow?.queueSummary?.dispatchProfileSummary?.prioritizeLlmResolutionItemCount ?? null,
      autonomousQueueLightweightValidationFirstItemCount: context.agentTaskWindow?.queueSummary?.dispatchProfileSummary?.lightweightValidationFirstItemCount ?? null,
      autonomousQueueDeferToEvidenceChainItemCount: context.agentTaskWindow?.queueSummary?.dispatchProfileSummary?.deferToEvidenceChainItemCount ?? null,
      autonomousQueuePublicResearchPreferredItemCount: context.agentTaskWindow?.queueSummary?.dispatchProfileSummary?.publicResearchPreferredItemCount ?? null,
      autonomousQueueInternalMaterialPreferredItemCount: context.agentTaskWindow?.queueSummary?.dispatchProfileSummary?.internalMaterialPreferredItemCount ?? null,
      autonomousQueueSelectionPolicyVersion: context.agentTaskWindow?.queueSummary?.selectionSummary?.policyVersion || null,
      autonomousQueueSelectionMode: context.agentTaskWindow?.queueSummary?.selectionSummary?.mode || null,
      autonomousQueueSelectedCount: context.agentTaskWindow?.queueSummary?.selectionSummary?.selectedItemCount ?? null,
      autonomousQueueSkippedCount: context.agentTaskWindow?.queueSummary?.selectionSummary?.skippedItemCount ?? null,
      autonomousQueueDispatchPolicyVersion: context.agentTaskWindow?.queueSummary?.dispatchSummary?.policyVersion || null,
      autonomousQueueDispatchMode: context.agentTaskWindow?.queueSummary?.dispatchSummary?.mode || null,
      autonomousQueueTargetRoleHint: context.agentTaskWindow?.queueSummary?.dispatchSummary?.targetRoleHint || null,
      autonomousQueuePreviousRoleHint: context.agentTaskWindow?.queueSummary?.dispatchSummary?.previousDominantRoleHint || null,
      autonomousQueueAdaptiveParallelAction: context.agentTaskWindow?.queueSummary?.dispatchSummary?.adaptiveParallelAction || null,
      autonomousQueueParallelReason: context.agentTaskWindow?.queueSummary?.dispatchSummary?.parallelReason || null,
      autonomousQueueRecentHandledQueueItemCount: context.agentTaskWindow?.queueSummary?.dispatchSummary?.recentHandledQueueItemCount ?? null,
      autonomousQueueRecentHandledCandidateCount: context.agentTaskWindow?.queueSummary?.dispatchSummary?.recentHandledCandidateCount ?? null,
      autonomousQueueParallelSlotIndex: context.agentTaskWindow?.queueSummary?.dispatchSummary?.parallelSlotIndex ?? null,
      autonomousQueueParallelSlotCount: context.agentTaskWindow?.queueSummary?.dispatchSummary?.parallelSlotCount ?? null,
      autonomousQueueDispatchCount: context.agentTaskWindow?.queueSummary?.dispatchSummary?.dispatchCount ?? null,
      autonomousQueueRoundRoleSet: Array.isArray(context.agentTaskWindow?.queueSummary?.dispatchSummary?.roundRoleSet)
        ? context.agentTaskWindow.queueSummary.dispatchSummary.roundRoleSet.slice(0, 4)
        : null,
      readonlyToolCount: readonlyTools.length,
      readonlyToolNames: readonlyTools.map((item) => item.name)
    }
  };
}

module.exports = {
  buildWorkbenchContext,
  buildWorkbenchTaskExecution,
  parseJsonIfPossible,
  resolveWorkbenchBusinessGoal,
  resolveWorkbenchIntent
};
