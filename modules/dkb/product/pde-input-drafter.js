"use strict";

const { buildBoundaryAnswers } = require("./pack-prd-drafter");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function toArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (value == null || value === "") {
    return [];
  }
  return [value];
}

function normalizeText(value) {
  return String(value || "").trim();
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function normalizeId(value, fallback = "generic") {
  const text = normalizeText(value || fallback)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return text || fallback;
}

function buildEvidenceKey(chunkId, sourceId) {
  return `${normalizeText(chunkId)}::${normalizeText(sourceId)}`;
}

function resolveRuleLifecycleRef(ruleCandidateView = {}, ruleLifecycleIndex = null) {
  if (!ruleLifecycleIndex || typeof ruleLifecycleIndex !== "object") {
    return null;
  }

  for (const evidenceRef of ruleCandidateView.evidenceRefs || []) {
    const key = buildEvidenceKey(evidenceRef.chunkId, evidenceRef.sourceId);
    if (ruleLifecycleIndex[key]) {
      return ruleLifecycleIndex[key];
    }
  }

  return null;
}

function resolveRuleGovernanceLoopRef(ruleCandidateView = {}, ruleGovernanceLoopIndex = null) {
  if (!ruleGovernanceLoopIndex || typeof ruleGovernanceLoopIndex !== "object") {
    return null;
  }

  for (const evidenceRef of ruleCandidateView.evidenceRefs || []) {
    const key = buildEvidenceKey(evidenceRef.chunkId, evidenceRef.sourceId);
    if (ruleGovernanceLoopIndex[key]) {
      return ruleGovernanceLoopIndex[key];
    }
  }

  return null;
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

function normalizeGovernanceLoopTaskRefs(taskRefs = []) {
  return (Array.isArray(taskRefs) ? taskRefs : [])
    .map((item) => ({
      taskId: normalizeText(item?.taskId) || null,
      queueItemId: normalizeText(item?.queueItemId) || null,
      queueKind: normalizeText(item?.queueKind) || null,
      taskType: normalizeText(item?.taskType) || null,
      taskState: normalizeText(item?.taskState) || null,
      nextActionOwner: normalizeText(item?.nextActionOwner) || null,
      queueSource: normalizeText(item?.queueSource) || null
    }))
    .filter((item) => item.taskId || item.queueItemId);
}

function normalizeLifecycleRef(lifecycleRef = null) {
  if (!lifecycleRef || typeof lifecycleRef !== "object") {
    return null;
  }
  return compactObject({
    sourceCandidateId: lifecycleRef.sourceCandidateId || null,
    sourceCandidateStatus: lifecycleRef.sourceCandidateStatus || null,
    knowledgeType: lifecycleRef.knowledgeType || null,
    candidateType: lifecycleRef.candidateType || null,
    expressionKind: lifecycleRef.expressionKind || null,
    trustState: lifecycleRef.trustState || null,
    certificationState: lifecycleRef.certificationState || null,
    lifecycleState: lifecycleRef.lifecycleState || null,
    adoptionReadinessState: lifecycleRef.adoptionReadinessState || null,
    sourceAuthorityTier: lifecycleRef.sourceAuthorityTier || null,
    sourceAuthorityBand: lifecycleRef.sourceAuthorityBand || null,
    confidenceBand: lifecycleRef.confidenceBand || null,
    reviewPriorityBand: lifecycleRef.reviewPriorityBand || null,
    evidenceWeightBand: lifecycleRef.evidenceWeightBand || null,
    reviewRoutingHint: lifecycleRef.reviewRoutingHint || null,
    adoptionStrategyState: lifecycleRef.adoptionStrategyState || null,
    registryPresenceStatus: lifecycleRef.registryPresenceStatus || null,
    registryPresenceReason: lifecycleRef.registryPresenceReason || null,
    consumerScopes: unique(lifecycleRef.consumerScopes || []),
    knowledgeKey: lifecycleRef.knowledgeKey || null,
    knowledgeObjectRefs: unique(lifecycleRef.knowledgeObjectRefs || []),
    governanceQueueTags: unique(lifecycleRef.governanceQueueTags || [])
  });
}

function normalizeGovernanceLoopRef(governanceLoopRef = null) {
  if (!governanceLoopRef || typeof governanceLoopRef !== "object") {
    return null;
  }
  const taskRefs = normalizeGovernanceLoopTaskRefs(governanceLoopRef.taskRefs);
  const sampleTaskRefs = Array.isArray(governanceLoopRef.sampleTaskRefs) && governanceLoopRef.sampleTaskRefs.length > 0
    ? normalizeGovernanceLoopTaskRefs(governanceLoopRef.sampleTaskRefs)
    : taskRefs.slice(0, 3);
  return compactObject({
    entryId: governanceLoopRef.entryId || null,
    candidateId: governanceLoopRef.candidateId || null,
    knowledgeType: governanceLoopRef.knowledgeType || null,
    candidateType: governanceLoopRef.candidateType || null,
    expressionKind: governanceLoopRef.expressionKind || null,
    trustState: governanceLoopRef.trustState || null,
    certificationState: governanceLoopRef.certificationState || null,
    lifecycleState: governanceLoopRef.lifecycleState || null,
    adoptionReadinessState: governanceLoopRef.adoptionReadinessState || null,
    sourceAuthorityTier: governanceLoopRef.sourceAuthorityTier || null,
    sourceAuthorityBand: governanceLoopRef.sourceAuthorityBand || null,
    confidenceBand: governanceLoopRef.confidenceBand || null,
    reviewPriorityBand: governanceLoopRef.reviewPriorityBand || null,
    adoptionStrategyState: governanceLoopRef.adoptionStrategyState || null,
    registryPresenceStatus: governanceLoopRef.registryPresenceStatus || null,
    currentStage: governanceLoopRef.currentStage || null,
    loopState: governanceLoopRef.loopState || null,
    nextAction: governanceLoopRef.nextAction || null,
    nextActionOwner: governanceLoopRef.nextActionOwner || null,
    automationDisposition: governanceLoopRef.automationDisposition || null,
    automationAction: governanceLoopRef.automationAction || null,
    eligibleForAutonomousLoop: governanceLoopRef.eligibleForAutonomousLoop === true,
    needsHumanAfterAutomation: governanceLoopRef.needsHumanAfterAutomation === true,
    queueKinds: unique(governanceLoopRef.queueKinds || []),
    taskRefs,
    taskRefCount: Number(governanceLoopRef.taskRefCount) || taskRefs.length,
    sampleTaskRefs,
    taskTypeDistribution: governanceLoopRef.taskTypeDistribution && typeof governanceLoopRef.taskTypeDistribution === "object"
      ? { ...governanceLoopRef.taskTypeDistribution }
      : summarizeDistribution(taskRefs.map((item) => item.taskType)),
    taskStateDistribution: governanceLoopRef.taskStateDistribution && typeof governanceLoopRef.taskStateDistribution === "object"
      ? { ...governanceLoopRef.taskStateDistribution }
      : summarizeDistribution(taskRefs.map((item) => item.taskState)),
    taskNextActionOwnerDistribution:
      governanceLoopRef.taskNextActionOwnerDistribution && typeof governanceLoopRef.taskNextActionOwnerDistribution === "object"
        ? { ...governanceLoopRef.taskNextActionOwnerDistribution }
        : summarizeDistribution(taskRefs.map((item) => item.nextActionOwner)),
    taskQueueSourceDistribution:
      governanceLoopRef.taskQueueSourceDistribution && typeof governanceLoopRef.taskQueueSourceDistribution === "object"
        ? { ...governanceLoopRef.taskQueueSourceDistribution }
        : summarizeDistribution(taskRefs.map((item) => item.queueSource)),
    consumerScopes: unique(governanceLoopRef.consumerScopes || []),
    evidenceResolution: governanceLoopRef.evidenceResolution || null,
    conflictResolution: governanceLoopRef.conflictResolution || null,
    requiresHumanDecision: governanceLoopRef.requiresHumanDecision === true,
    priority: governanceLoopRef.priority || null,
    projectionSource: normalizeText(governanceLoopRef.projectionSource)
      || (taskRefs.length > 0 ? "candidate_task_queue_projection" : "entry_state_projection"),
    projectionVersion: normalizeText(governanceLoopRef.projectionVersion) || "task_projected_governance_loop_v1"
  });
}

function evidenceRefFromResult(item) {
  return {
    chunkId: item.chunkId,
    sourceId: item.sourceId,
    title: item.title || null,
    titlePath: item.titlePath || [],
    authorityLevel: item.authorityLevel || "C",
    score: Number.isFinite(item.score) ? item.score : 0,
    matchedBy: item.matchedBy || [],
    sourceRef: item.sourceRef || null,
    sourceRegistryRef: item.sourceRegistryRef || null
  };
}

function collectSourceRefs(sourceDocuments = [], retrievalResult = null, sourceRegistry = null) {
  const documentsById = new Map((sourceDocuments || []).map((document) => [document.sourceId, document]));
  const sourceIds = unique((retrievalResult?.results || []).map((item) => item.sourceId));

  return sourceIds.map((sourceId) => {
    const document = documentsById.get(sourceId);
    return {
      sourceId,
      title: document?.title || null,
      sourceType: document?.sourceType || null,
      authorityLevel: document?.authorityLevel || null,
      originPath: document?.originPath || null,
      relativePath: document?.relativePath || null,
      tags: document?.tags || [],
      checksum: document?.checksum || null,
      metadata: document?.metadata || {},
      sourceRegistryRef: sourceRegistry?.bySourceId?.[sourceId] || null
    };
  });
}

function collectChunkRefs(knowledgeChunks = [], retrievalResult = null) {
  const chunksById = new Map((knowledgeChunks || []).map((chunk) => [chunk.chunkId, chunk]));
  return (retrievalResult?.results || []).map((item) => {
    const chunk = chunksById.get(item.chunkId) || {};
    return {
      chunkId: item.chunkId,
      sourceId: item.sourceId,
      titlePath: item.titlePath || chunk.titlePath || [],
      chunkType: item.chunkType || chunk.chunkType || "knowledge",
      authorityLevel: item.authorityLevel || chunk.authorityLevel || "C",
      tags: item.tags || chunk.tags || [],
      metadata: item.metadata || chunk.metadata || {},
      evidenceText: item.evidenceText || chunk.summary || ""
    };
  });
}

function buildRetrievalSummary(retrievalResult = null) {
  const authorityLevelDistribution = {};
  const matchedByDistribution = {};
  const sourceIds = new Set();
  const chunkIds = new Set();
  let maxScore = 0;

  for (const item of retrievalResult?.results || []) {
    const authorityLevel = item.authorityLevel || "C";
    authorityLevelDistribution[authorityLevel] = (authorityLevelDistribution[authorityLevel] || 0) + 1;
    sourceIds.add(item.sourceId);
    chunkIds.add(item.chunkId);
    maxScore = Math.max(maxScore, Number(item.score) || 0);
    for (const matchedBy of item.matchedBy || []) {
      matchedByDistribution[matchedBy] = (matchedByDistribution[matchedBy] || 0) + 1;
    }
  }

  return {
    schemaVersion: retrievalResult?.schemaVersion || "tad_os_dkb_retrieval_result_v1",
    query: retrievalResult?.query || "",
    filters: retrievalResult?.filters || {},
    topK: retrievalResult?.topK || 0,
    resultCount: retrievalResult?.resultCount || 0,
    sourceCount: sourceIds.size,
    chunkCount: chunkIds.size,
    maxScore: Number(maxScore.toFixed(4)),
    authorityLevelDistribution,
    matchedByDistribution
  };
}

function buildThemeView(retrievalResult = null) {
  const grouped = new Map();
  for (const item of retrievalResult?.results || []) {
    const metadata = item.metadata || {};
    const themeId = normalizeId(metadata.topic || item.title || "general_theme", "general_theme");
    const current = grouped.get(themeId) || {
      viewType: "theme_view",
      themeId,
      label: normalizeText(metadata.topic || item.title || "general_theme"),
      domain: metadata.domain || "generic",
      evidenceRefs: [],
      candidateSignals: {
        audiences: [],
        timeWindows: [],
        riskPriorities: [],
        seasons: [],
        localityTags: [],
        tags: []
      },
      status: "candidate"
    };

    current.evidenceRefs.push(evidenceRefFromResult(item));
    current.candidateSignals.audiences.push(...toArray(metadata.audience));
    current.candidateSignals.timeWindows.push(...toArray(metadata.timeWindow));
    current.candidateSignals.riskPriorities.push(...toArray(metadata.riskPriority));
    current.candidateSignals.seasons.push(...toArray(metadata.season));
    current.candidateSignals.localityTags.push(...toArray(metadata.localityTag));
    current.candidateSignals.tags.push(...toArray(item.tags));
    grouped.set(themeId, current);
  }

  return Array.from(grouped.values()).map((view) => ({
    ...view,
    confidence: Number(Math.min(1, view.evidenceRefs.reduce((sum, item) => sum + item.score, 0) / Math.max(1, view.evidenceRefs.length)).toFixed(4)),
    candidateSignals: Object.fromEntries(
      Object.entries(view.candidateSignals).map(([key, values]) => [key, unique(values)])
    )
  }));
}

function inferRuleType(item) {
  const chunkType = normalizeText(item.chunkType);
  if (chunkType === "restriction") {
    return "restriction";
  }
  if (chunkType === "process") {
    return "process";
  }
  if (chunkType === "glossary") {
    return "definition";
  }
  if (/不得|禁止|不允许|红线/u.test(item.evidenceText || "")) {
    return "restriction";
  }
  if (/应当|必须|需要|要求|规则/u.test(item.evidenceText || "")) {
    return "requirement";
  }
  return "candidate_rule";
}

function buildRuleCandidateView(retrievalResult = null) {
  return (retrievalResult?.results || [])
    .filter((item) => ["rule", "restriction", "process", "knowledge"].includes(item.chunkType || "knowledge"))
    .map((item, index) => {
      const metadata = item.metadata || {};
      const ruleType = inferRuleType(item);
      return {
        viewType: "rule_candidate_view",
        candidateRuleId: `rule_${normalizeId(metadata.topic || item.title || "generic")}_${String(index + 1).padStart(3, "0")}`,
        ruleDomain: metadata.domain || "generic",
        ruleType,
        statement: item.evidenceText || "",
        status: "draft",
        confidence: Number(Math.min(1, item.score || 0).toFixed(4)),
        appliesTo: {
          topic: metadata.topic || null,
          audience: metadata.audience || null,
          timeWindow: metadata.timeWindow || null,
          riskPriority: metadata.riskPriority || null,
          season: metadata.season || null,
          localityTag: metadata.localityTag || null
        },
        evidenceRefs: [evidenceRefFromResult(item)]
      };
    });
}

function buildFailureCaseView({
  retrievalResult = null,
  failureCases = []
}) {
  const explicitCases = (failureCases || []).map((item, index) => ({
    viewType: "failure_case_view",
    failureCaseId: item.failureCaseId || `failure_case_${String(index + 1).padStart(3, "0")}`,
    label: item.label || item.title || `failure_case_${index + 1}`,
    failureType: item.failureType || item.type || "unknown",
    observedInput: item.observedInput || null,
    observedOutput: item.observedOutput || null,
    expectedBehavior: item.expectedBehavior || null,
    status: item.status || "candidate",
    evidenceRefs: item.evidenceRefs || []
  }));

  const inferredCases = (retrievalResult?.results || [])
    .filter((item) => item.chunkType === "restriction" || /失败|坏例|反例|不要|不得|禁止/u.test(item.evidenceText || ""))
    .map((item, index) => ({
      viewType: "failure_case_view",
      failureCaseId: `inferred_failure_${String(index + 1).padStart(3, "0")}`,
      label: item.title || `inferred_failure_${index + 1}`,
      failureType: item.chunkType === "restriction" ? "restricted_behavior" : "negative_example",
      observedInput: null,
      observedOutput: item.evidenceText || "",
      expectedBehavior: "由 PDE 判断是否需要转成 Pack 策略、验收规则或仅作为背景风险。",
      status: "inferred_from_evidence",
      evidenceRefs: [evidenceRefFromResult(item)]
    }));

  return [...explicitCases, ...inferredCases];
}

function buildEvidenceTraceView({
  sourceDocuments = [],
  knowledgeChunks = [],
  retrievalResult = null,
  sourceRegistry = null
}) {
  const documentsById = new Map((sourceDocuments || []).map((document) => [document.sourceId, document]));
  const chunksById = new Map((knowledgeChunks || []).map((chunk) => [chunk.chunkId, chunk]));

  return (retrievalResult?.results || []).map((item) => {
    const document = documentsById.get(item.sourceId) || {};
    const chunk = chunksById.get(item.chunkId) || {};
    return {
      viewType: "evidence_trace_view",
      traceId: `trace_${item.chunkId}`,
      sourceId: item.sourceId,
      chunkId: item.chunkId,
      sourceTitle: document.title || item.title || null,
      sourceType: document.sourceType || chunk.metadata?.sourceType || null,
      authorityLevel: item.authorityLevel || document.authorityLevel || "C",
      originPath: document.originPath || item.sourceRef?.originPath || null,
      relativePath: document.relativePath || item.sourceRef?.relativePath || null,
      checksum: document.checksum || null,
      sourceRegistryRef: item.sourceRegistryRef || sourceRegistry?.bySourceId?.[item.sourceId] || null,
      titlePath: item.titlePath || chunk.titlePath || [],
      retrieval: {
        query: retrievalResult?.query || "",
        score: item.score || 0,
        matchedBy: item.matchedBy || []
      },
      evidenceText: item.evidenceText || chunk.summary || "",
      metadata: item.metadata || chunk.metadata || {}
    };
  });
}

function buildPolicyContextSourceRefs(sourceRefs = [], fallbackKnowledgeTier = "operational") {
  const seen = new Set();
  const refs = [];
  for (const item of sourceRefs || []) {
    const sourceId = normalizeText(item?.sourceId);
    if (!sourceId || seen.has(sourceId)) {
      continue;
    }
    seen.add(sourceId);
    refs.push({
      docId: item?.docId || null,
      sourceId,
      title: item?.title || item?.sourceTitle || null,
      docType: item?.docType || item?.sourceType || null,
      knowledgeTier: item?.knowledgeTier || fallbackKnowledgeTier,
      sourceRegistryRef: item?.sourceRegistryRef || null
    });
  }
  return refs;
}

function buildPolicyContextEvidenceRefs(evidenceRefs = []) {
  return (evidenceRefs || [])
    .map((item) => compactObject({
      chunkId: item?.chunkId || null,
      sourceId: item?.sourceId || null,
      title: item?.title || item?.sourceTitle || null,
      authorityLevel: item?.authorityLevel || "C",
      score: Number.isFinite(item?.score) ? item.score : 0,
      matchedBy: Array.isArray(item?.matchedBy) ? item.matchedBy : [],
      sourceRef: item?.sourceRef || null,
      sourceRegistryRef: item?.sourceRegistryRef || null
    }))
    .filter((item) => item.chunkId || item.sourceId);
}

function flattenKnowledgeEntries(knowledgeBase = null) {
  return Object.values(knowledgeBase?.knowledgeCollections || {})
    .flatMap((items) => Array.isArray(items) ? items : []);
}

function buildPolicyContextLookup({
  sourceDocuments = [],
  workbenchViews = {}
} = {}) {
  const sourceIndex = new Map();
  const evidenceIndex = new Map();

  for (const document of sourceDocuments || []) {
    const sourceId = normalizeText(document?.sourceId);
    if (!sourceId) {
      continue;
    }
    sourceIndex.set(sourceId, {
      sourceId,
      title: document?.title || null,
      sourceType: document?.sourceType || null,
      authorityLevel: document?.authorityLevel || null,
      originPath: document?.originPath || null,
      relativePath: document?.relativePath || null,
      sourceRegistryRef: document?.sourceRegistryRef || null
    });
  }

  for (const item of workbenchViews?.evidence_trace_view || []) {
    const sourceId = normalizeText(item?.sourceId);
    if (sourceId) {
      const previous = sourceIndex.get(sourceId) || {};
      sourceIndex.set(sourceId, compactObject({
        sourceId,
        title: item?.sourceTitle || previous.title || null,
        sourceType: item?.sourceType || previous.sourceType || null,
        authorityLevel: item?.authorityLevel || previous.authorityLevel || null,
        originPath: item?.originPath || previous.originPath || null,
        relativePath: item?.relativePath || previous.relativePath || null,
        sourceRegistryRef: item?.sourceRegistryRef || previous.sourceRegistryRef || null
      }));
    }

    const chunkId = normalizeText(item?.chunkId);
    if (!chunkId || !sourceId) {
      continue;
    }
    evidenceIndex.set(buildEvidenceKey(chunkId, sourceId), {
      chunkId,
      sourceId,
      title: item?.sourceTitle || null,
      authorityLevel: item?.authorityLevel || null,
      score: Number.isFinite(item?.retrieval?.score) ? item.retrieval.score : 0,
      matchedBy: Array.isArray(item?.retrieval?.matchedBy) ? item.retrieval.matchedBy : [],
      sourceRef: compactObject({
        originPath: item?.originPath || null,
        relativePath: item?.relativePath || null
      }),
      sourceRegistryRef: item?.sourceRegistryRef || null
    });
  }

  return {
    sourceIndex,
    evidenceIndex
  };
}

function collectPolicyContextRefsFromEntries({
  entries = [],
  lookup = null,
  fallbackKnowledgeTier = "governance"
} = {}) {
  const sourceRefs = [];
  const evidenceRefs = [];

  for (const entry of entries || []) {
    for (const sourceRef of entry?.sourceRefs || []) {
      const sourceId = normalizeText(sourceRef?.sourceId || entry?.sourceId);
      const chunkId = normalizeText(sourceRef?.chunkId || entry?.chunkId);
      const sourceMeta = lookup?.sourceIndex?.get(sourceId) || null;
      const evidenceMeta = chunkId && sourceId
        ? lookup?.evidenceIndex?.get(buildEvidenceKey(chunkId, sourceId)) || null
        : null;

      if (sourceId) {
        sourceRefs.push(compactObject({
          sourceId,
          title: sourceMeta?.title || null,
          sourceTitle: sourceMeta?.title || evidenceMeta?.title || null,
          sourceType: sourceMeta?.sourceType || null,
          docType: sourceMeta?.sourceType || null,
          knowledgeTier: fallbackKnowledgeTier,
          sourceRegistryRef: sourceRef?.sourceRegistryRef || sourceMeta?.sourceRegistryRef || evidenceMeta?.sourceRegistryRef || null
        }));
      }

      if (chunkId || sourceId) {
        evidenceRefs.push(compactObject({
          chunkId: chunkId || null,
          sourceId: sourceId || null,
          title: evidenceMeta?.title || sourceMeta?.title || null,
          authorityLevel: sourceRef?.authorityLevel || evidenceMeta?.authorityLevel || sourceMeta?.authorityLevel || "C",
          score: Number.isFinite(sourceRef?.score)
            ? sourceRef.score
            : Number.isFinite(evidenceMeta?.score)
              ? evidenceMeta.score
              : 0,
          matchedBy: Array.isArray(sourceRef?.matchedBy)
            ? sourceRef.matchedBy
            : Array.isArray(evidenceMeta?.matchedBy)
              ? evidenceMeta.matchedBy
              : [],
          sourceRef: compactObject({
            originPath: sourceRef?.originPath || sourceMeta?.originPath || evidenceMeta?.sourceRef?.originPath || null,
            relativePath: sourceRef?.relativePath || sourceMeta?.relativePath || evidenceMeta?.sourceRef?.relativePath || null
          }),
          sourceRegistryRef: sourceRef?.sourceRegistryRef || evidenceMeta?.sourceRegistryRef || sourceMeta?.sourceRegistryRef || null
        }));
      }
    }
  }

  return {
    sourceRefs: buildPolicyContextSourceRefs(sourceRefs, fallbackKnowledgeTier),
    evidenceRefs: buildPolicyContextEvidenceRefs(evidenceRefs)
  };
}

function buildPolicyContextInputFromKnowledgeBase({
  knowledgeBase = null,
  sourceDocuments = [],
  workbenchViews = {}
} = {}) {
  const entries = flattenKnowledgeEntries(knowledgeBase);
  if (entries.length === 0) {
    return [];
  }

  const lookup = buildPolicyContextLookup({
    sourceDocuments,
    workbenchViews
  });
  const entryModelSummary = knowledgeBase?.entryModelSummary || {};
  const governanceQueue = knowledgeBase?.governanceQueue || {};
  const entryGovernanceSummary = knowledgeBase?.entryGovernanceLoop?.summary || {};
  const sourceCatalog = knowledgeBase?.sourceCatalog || {};
  const isolationBoundary = knowledgeBase?.isolationBoundary || {};
  const knowledgeObjectSummary = knowledgeBase?.knowledgeObjectSummary || {};
  const governanceLoopByCandidateId = new Map(
    (knowledgeBase?.entryGovernanceLoop?.entryQueue || [])
      .filter((item) => normalizeText(item?.candidateId))
      .map((item) => [item.candidateId, item])
  );

  const admittedEntries = entries.filter((entry) => entry?.entryProfile?.trustState !== "untrusted");
  const compilationEntries = entries.filter((entry) => (
    ["rule", "constraint", "action_point"].includes(entry?.candidateType)
    || (entry?.entryProfile?.consumerScopes || []).includes("pack_compilation")
  ));
  const governanceEntries = entries.filter((entry) => {
    const loopEntry = governanceLoopByCandidateId.get(entry?.candidateId) || null;
    return Boolean(loopEntry) && ["active", "ready", "blocked"].includes(loopEntry.loopState);
  });

  const contexts = [
    (() => {
      const refs = collectPolicyContextRefsFromEntries({
        entries: admittedEntries,
        lookup,
        fallbackKnowledgeTier: "governance"
      });
      return {
        contextId: "policy_context_knowledge_admission",
        contextType: "governance_policy",
        label: "知识准入与条目采信",
        categoryId: "knowledge_admission",
        knowledgeTier: "governance",
        intendedOutputs: ["architecture_judgment", "task_dispatch"],
        usageDirective: `优先采用已验证、已认证且允许进入人类或 agent 判断范围的条目；未认证或不可信条目只保留追溯用途。当前 verified=${entryModelSummary.trustStateDistribution?.verified || 0}，pending=${entryModelSummary.trustStateDistribution?.pending_verification || 0}，untrusted=${entryModelSummary.trustStateDistribution?.untrusted || 0}。`,
        sourceRefs: refs.sourceRefs,
        evidenceRefs: refs.evidenceRefs
      };
    })(),
    (() => {
      const refs = collectPolicyContextRefsFromEntries({
        entries: compilationEntries,
        lookup,
        fallbackKnowledgeTier: "governance"
      });
      return {
        contextId: "policy_context_compilation_readiness",
        contextType: "governance_policy",
        label: "候选编译就绪度",
        categoryId: "compilation_readiness",
        knowledgeTier: "governance",
        intendedOutputs: ["task_dispatch", "acceptance_conclusion"],
        usageDirective: `只有就绪度明确的规则、约束和动作义务候选才允许继续进入后续编排。当前 ready_for_pde=${entryModelSummary.adoptionReadinessDistribution?.ready_for_pde || 0}，ready_for_dpf_candidate=${entryModelSummary.adoptionReadinessDistribution?.ready_for_dpf_candidate || 0}，review_required=${entryModelSummary.adoptionReadinessDistribution?.review_required || 0}。`,
        sourceRefs: refs.sourceRefs,
        evidenceRefs: refs.evidenceRefs
      };
    })(),
    (() => {
      const refs = collectPolicyContextRefsFromEntries({
        entries: governanceEntries.length > 0 ? governanceEntries : admittedEntries,
        lookup,
        fallbackKnowledgeTier: "governance"
      });
      return {
        contextId: "policy_context_governance_dispatch",
        contextType: "governance_policy",
        label: "治理队列与处理顺序",
        categoryId: "governance_dispatch",
        knowledgeTier: "governance",
        intendedOutputs: ["task_dispatch", "acceptance_conclusion"],
        usageDirective: `补证、冲突审查、边界澄清和人工决议必须按治理状态推进，不能跳过队列直接继续。当前 evidenceGap=${governanceQueue.evidenceGapCount || 0}，conflict=${governanceQueue.conflictCount || 0}，boundary=${governanceQueue.boundaryQuestionCount || 0}，active=${entryGovernanceSummary.activeEntryCount || 0}，ready=${entryGovernanceSummary.readyEntryCount || 0}。`,
        sourceRefs: refs.sourceRefs,
        evidenceRefs: refs.evidenceRefs
      };
    })(),
    (() => {
      const refs = collectPolicyContextRefsFromEntries({
        entries: admittedEntries,
        lookup,
        fallbackKnowledgeTier: "governance"
      });
      return {
        contextId: "policy_context_traceability_scope",
        contextType: "reference_policy",
        label: "来源追溯与范围隔离",
        categoryId: "traceability_scope",
        knowledgeTier: "governance",
        intendedOutputs: ["architecture_judgment", "acceptance_conclusion"],
        usageDirective: `所有判断都必须保留来源追溯，并确认资料范围隔离成立。当前 isolated=${isolationBoundary.isolated === true ? "yes" : "no"}，sourceDocuments=${sourceCatalog.sourceDocumentCount || 0}，knowledgeObjects=${knowledgeObjectSummary.totalObjects || 0}。`,
        sourceRefs: refs.sourceRefs,
        evidenceRefs: refs.evidenceRefs
      };
    })()
  ];

  return contexts.filter((item) => item.sourceRefs.length > 0 || item.evidenceRefs.length > 0);
}

function buildPolicyContextInputFromWorkbenchViews(workbenchViews = {}) {
  const contexts = [];
  const themeViews = Array.isArray(workbenchViews.theme_view) ? workbenchViews.theme_view : [];
  const ruleViews = Array.isArray(workbenchViews.rule_candidate_view) ? workbenchViews.rule_candidate_view : [];
  const failureViews = Array.isArray(workbenchViews.failure_case_view) ? workbenchViews.failure_case_view : [];
  const evidenceTraceViews = Array.isArray(workbenchViews.evidence_trace_view) ? workbenchViews.evidence_trace_view : [];

  if (themeViews.length > 0) {
    contexts.push({
      contextId: "policy_context_theme_partitioning",
      contextType: "reference_policy",
      label: "主题切分与任务编排",
      categoryId: "theme_partitioning",
      knowledgeTier: "operational",
      intendedOutputs: ["architecture_judgment", "task_dispatch"],
      usageDirective: "用于约束主题切分、任务编排和候选分流，避免把所有材料混成单一路径。",
      sourceRefs: buildPolicyContextSourceRefs(
        themeViews.flatMap((item) => item.evidenceRefs || []).map((item) => ({
          sourceId: item.sourceId,
          title: item.title || null,
          sourceRegistryRef: item.sourceRegistryRef || null
        })),
        "operational"
      ),
      evidenceRefs: buildPolicyContextEvidenceRefs(themeViews.flatMap((item) => item.evidenceRefs || []))
    });
  }

  if (ruleViews.length > 0) {
    contexts.push({
      contextId: "policy_context_rule_constraints",
      contextType: "reference_policy",
      label: "规则边界与候选约束",
      categoryId: "rule_constraints",
      knowledgeTier: "operational",
      intendedOutputs: ["architecture_judgment", "task_dispatch", "acceptance_conclusion"],
      usageDirective: "用于约束规则候选的边界判断、编排顺序和是否允许继续进入后续候选编译。",
      sourceRefs: buildPolicyContextSourceRefs(
        ruleViews.flatMap((item) => item.evidenceRefs || []).map((item) => ({
          sourceId: item.sourceId,
          title: item.title || null,
          sourceRegistryRef: item.sourceRegistryRef || null
        })),
        "operational"
      ),
      evidenceRefs: buildPolicyContextEvidenceRefs(ruleViews.flatMap((item) => item.evidenceRefs || []))
    });
  }

  if (failureViews.length > 0) {
    contexts.push({
      contextId: "policy_context_failure_patterns",
      contextType: "reference_policy",
      label: "失败模式与验收反例",
      categoryId: "failure_patterns",
      knowledgeTier: "operational",
      intendedOutputs: ["acceptance_conclusion", "task_dispatch"],
      usageDirective: "用于识别反模式、失败样本和不应直接被采信的候选，给 PDE 提供验收与回退依据。",
      sourceRefs: buildPolicyContextSourceRefs(
        failureViews.flatMap((item) => item.evidenceRefs || []).map((item) => ({
          sourceId: item.sourceId,
          title: item.title || null,
          sourceRegistryRef: item.sourceRegistryRef || null
        })),
        "operational"
      ),
      evidenceRefs: buildPolicyContextEvidenceRefs(failureViews.flatMap((item) => item.evidenceRefs || []))
    });
  }

  if (evidenceTraceViews.length > 0) {
    contexts.push({
      contextId: "policy_context_evidence_traceability",
      contextType: "reference_policy",
      label: "证据追溯与资料采信",
      categoryId: "evidence_traceability",
      knowledgeTier: "operational",
      intendedOutputs: ["acceptance_conclusion"],
      usageDirective: "用于约束证据追溯、资料采信和补证优先级，不允许脱离来源直接下判断。",
      sourceRefs: buildPolicyContextSourceRefs(
        evidenceTraceViews.map((item) => ({
          sourceId: item.sourceId,
          sourceTitle: item.sourceTitle,
          sourceType: item.sourceType,
          sourceRegistryRef: item.sourceRegistryRef || null
        })),
        "operational"
      ),
      evidenceRefs: buildPolicyContextEvidenceRefs(evidenceTraceViews)
    });
  }

  return contexts.filter((item) => item.sourceRefs.length > 0 || item.evidenceRefs.length > 0);
}

function buildWorkbenchViews({
  sourceDocuments = [],
  knowledgeChunks = [],
  retrievalResult = null,
  failureCases = [],
  sourceRegistry = null,
  extraViews = null
}) {
  return {
    schemaVersion: "tad_os_dkb_workbench_views_v1",
    theme_view: buildThemeView(retrievalResult),
    rule_candidate_view: buildRuleCandidateView(retrievalResult),
    failure_case_view: buildFailureCaseView({ retrievalResult, failureCases }),
    evidence_trace_view: buildEvidenceTraceView({ sourceDocuments, knowledgeChunks, retrievalResult, sourceRegistry }),
    ...(extraViews || {})
  };
}

function draftPdeInputContract({
  packCandidate = {},
  sourceDocuments = [],
  knowledgeChunks = [],
  retrievalResult,
  knowledgeBase = null,
  sourceRegistry = null,
  evidenceRegistry = null,
  failureCases = [],
  ruleLifecycleIndex = null,
  ruleGovernanceLoopIndex = null,
  extraWorkbenchViews = null,
  extraPdeTasks = null,
  generatedAt = new Date().toISOString()
}) {
  const packId = packCandidate.packId || packCandidate.id || "pack_candidate";
  const packName = packCandidate.packName || packCandidate.name || packId;
  const workbenchViews = buildWorkbenchViews({
    sourceDocuments,
    knowledgeChunks,
    retrievalResult,
    failureCases,
    sourceRegistry,
    extraViews: extraWorkbenchViews
  });
  const knowledgeBasePolicyContextInput = knowledgeBase
    ? buildPolicyContextInputFromKnowledgeBase({
        knowledgeBase,
        sourceDocuments,
        workbenchViews
      })
    : [];
  const defaultPolicyContextInput = knowledgeBasePolicyContextInput.length > 0
    ? knowledgeBasePolicyContextInput
    : buildPolicyContextInputFromWorkbenchViews(workbenchViews);
  const policyContextInput = Array.isArray(extraPdeTasks?.policyContextInput)
    ? extraPdeTasks.policyContextInput
    : defaultPolicyContextInput;
  const pdeTasks = {
    themeStrategyInput: workbenchViews.theme_view.map((item) => ({
      themeId: item.themeId,
      label: item.label,
      domain: item.domain,
      evidenceRefs: item.evidenceRefs.map((ref) => ({ chunkId: ref.chunkId, sourceId: ref.sourceId }))
    })),
    ruleStrategyInput: workbenchViews.rule_candidate_view.map((item) => ({
      candidateRuleId: item.candidateRuleId,
      ruleDomain: item.ruleDomain,
      ruleType: item.ruleType,
      status: item.status,
      evidenceRefs: item.evidenceRefs.map((ref) => ({ chunkId: ref.chunkId, sourceId: ref.sourceId })),
      ...(resolveRuleLifecycleRef(item, ruleLifecycleIndex)
        ? { lifecycleRef: normalizeLifecycleRef(resolveRuleLifecycleRef(item, ruleLifecycleIndex)) }
        : {}),
      ...(resolveRuleGovernanceLoopRef(item, ruleGovernanceLoopIndex)
        ? { governanceLoopRef: normalizeGovernanceLoopRef(resolveRuleGovernanceLoopRef(item, ruleGovernanceLoopIndex)) }
        : {})
    })),
    riskAndFailureInput: workbenchViews.failure_case_view.map((item) => ({
      failureCaseId: item.failureCaseId,
      failureType: item.failureType,
      status: item.status,
      evidenceRefs: item.evidenceRefs.map((ref) => ({ chunkId: ref.chunkId, sourceId: ref.sourceId }))
    })),
    policyContextInput
  };

  for (const [taskKey, taskValue] of Object.entries(extraPdeTasks || {})) {
    if (taskKey === "policyContextInput") {
      continue;
    }
    if (Array.isArray(taskValue)) {
      pdeTasks[taskKey] = taskValue;
    }
  }

  return {
    schemaVersion: "tad_os_pde_input_contract_v1",
    generatedBy: "Kepler",
    generatedAt,
    lifecycle: "build_time",
    ownerLayer: "DKB",
    targetLayer: "PDE",
    downstreamConsumers: ["PDE", "DPF"],
    boundaryAnswers: buildBoundaryAnswers(),
    packCandidate: {
      packId,
      packName,
      domain: packCandidate.domain || workbenchViews.theme_view[0]?.domain || "generic",
      sourceQuery: retrievalResult?.query || packCandidate.sourceQuery || ""
    },
    sourceRegistry,
    evidenceRegistry: evidenceRegistry || retrievalResult?.evidenceRegistry || null,
    sourceDocuments: collectSourceRefs(sourceDocuments, retrievalResult, sourceRegistry),
    knowledgeChunks: collectChunkRefs(knowledgeChunks, retrievalResult),
    retrievalResult: buildRetrievalSummary(retrievalResult),
    workbenchViews,
    pdeTasks,
    contractBoundary: {
      allowed: [
        "PDE 可基于本契约生成 build strategy 草案。",
        "DPF 后续只能消费经过 PDE / 人工确认后的可编译策略。",
        "证据追溯视图可用于人工复核与 Pack 设计审查。"
      ],
      forbidden: [
        "不得把 retrievalResult 直接送入请求期生成链。",
        "不得把候选规则绕过 Pack Contract 变成运行时强规则。",
        "不得在通用 modules 主链中新增业务默认语义。"
      ]
    }
  };
}

module.exports = {
  draftPdeInputContract,
  buildWorkbenchViews,
  buildThemeView,
  buildRuleCandidateView,
  buildFailureCaseView,
  buildEvidenceTraceView,
  buildPolicyContextInputFromWorkbenchViews,
  buildPolicyContextInputFromKnowledgeBase
};
