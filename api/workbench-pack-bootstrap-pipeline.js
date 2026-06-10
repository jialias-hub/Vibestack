"use strict";

const path = require("node:path");

const {
  assertTrustedModelOutput,
  buildAgentTaskExecutionResult,
  buildWorkbenchAgentTaskResult,
  buildWorkbenchTaskExecution,
  resolveWorkbenchIntent
} = require("../modules/agent-harness/core-kernel");
const {
  createAgentHarnessAdapter,
  resolveAgentHarnessKind
} = require("../modules/agent-harness/adapter-registry");
const { writeJsonFile } = require("../modules/dkb/registry/persistence");

const STRUCTURAL_PDE_CLASSES = new Set([
  "business_rule_candidate",
  "constraint_candidate",
  "action_obligation_candidate",
  "validation_candidate"
]);

const STRUCTURAL_CANDIDATE_TYPES = new Set([
  "rule",
  "constraint",
  "action_point"
]);

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeId(value, fallback = "generic_pack_candidate") {
  const text = normalizeText(value || fallback)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return text || fallback;
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function clampScore(value, min = 0, max = 1) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return min;
  }
  if (numeric < min) {
    return min;
  }
  if (numeric > max) {
    return max;
  }
  return numeric;
}

function roundScore(value) {
  return Math.round(clampScore(value) * 10000) / 10000;
}

function buildScoreBand(score) {
  if (score >= 0.78) {
    return "high";
  }
  if (score >= 0.62) {
    return "medium";
  }
  return "low";
}

function hasStructuralPdeClass(candidate = {}) {
  return STRUCTURAL_PDE_CLASSES.has(normalizeText(candidate.pdeClass));
}

function hasStructuralCandidateType(candidate = {}) {
  return STRUCTURAL_CANDIDATE_TYPES.has(normalizeText(candidate.candidateType));
}

function buildStatementShapeSignals(statement = "") {
  const text = normalizeText(statement);
  return {
    length: text.length,
    isVeryShort: text.length > 0 && text.length < 12,
    isDateLike: /^\d{1,4}(?:[./-]\d{1,2})+(?:\s*[-~至到]\s*\d{1,4}(?:[./-]\d{1,2})+)?$/u.test(text),
    hasClauseDelimiter: /[，,；;：:。.!?]/u.test(text),
    hasListShape: /^([0-9一二三四五六七八九十]+[.)、]|P[0-9])/u.test(text),
    hasLineBreakShape: /<br|[\r\n]/iu.test(text)
  };
}

function isDropRecommendedCandidate(candidate = {}) {
  const pdeClass = normalizeText(candidate.pdeClass);
  const signals = buildStatementShapeSignals(candidate.statement);
  if (pdeClass === "non_pack_material" || pdeClass === "source_fact") {
    return true;
  }
  if (signals.isDateLike) {
    return true;
  }
  if (pdeClass === "prompt_hint_candidate" && signals.isVeryShort && !signals.hasClauseDelimiter && !signals.hasListShape) {
    return true;
  }
  return false;
}

function buildStructuralPotentialScore(candidate = {}) {
  const pdeClass = normalizeText(candidate.pdeClass);
  const candidateType = normalizeText(candidate.candidateType);
  const reviewLane = normalizeText(candidate.reviewLane);
  const shape = buildStatementShapeSignals(candidate.statement);
  const pdeClassWeight = {
    business_rule_candidate: 0.96,
    constraint_candidate: 0.9,
    action_obligation_candidate: 0.86,
    validation_candidate: 0.8,
    prompt_hint_candidate: 0.44,
    source_fact: 0.24,
    non_pack_material: 0.08
  }[pdeClass] ?? 0.3;
  const candidateTypeWeight = {
    rule: 0.92,
    constraint: 0.88,
    action_point: 0.84,
    fact: 0.28
  }[candidateType] ?? 0.3;
  const reviewLaneWeight = {
    needs_evidence: 0.86,
    conflict_review: 0.82,
    needs_boundary: 0.78
  }[reviewLane] ?? 0.4;
  const completenessBoost = shape.hasClauseDelimiter || shape.hasListShape || shape.hasLineBreakShape ? 0.08 : 0;
  const shortPenalty = shape.isVeryShort ? 0.18 : 0;
  const datePenalty = shape.isDateLike ? 0.38 : 0;

  return roundScore(
    0.24 * pdeClassWeight
      + 0.18 * candidateTypeWeight
      + 0.18 * clampScore(candidate.reviewPriorityScore)
      + 0.15 * clampScore(candidate.confidenceScore)
      + 0.1 * clampScore(candidate.sourceAuthorityScore)
      + 0.08 * clampScore(candidate.evidenceWeightScore)
      + 0.07 * reviewLaneWeight
      + completenessBoost
      - shortPenalty
      - datePenalty
  );
}

function summarizeCandidateSource(candidate = {}) {
  const sourceRef = Array.isArray(candidate.sourceRefs) && candidate.sourceRefs.length > 0
    ? candidate.sourceRefs[0]
    : null;
  return compactObject({
    sourceId: normalizeText(candidate.sourceId || sourceRef?.sourceId) || null,
    sourceType: normalizeText(candidate.sourceType || sourceRef?.sourceRegistryRef?.sourceType) || null,
    authorityLevel: normalizeText(candidate.authorityLevel || sourceRef?.authorityLevel) || null,
    sourceAuthorityTier: normalizeText(candidate.sourceAuthorityTier || sourceRef?.sourceAuthorityTier) || null,
    originPath: normalizeText(sourceRef?.originPath) || null,
    relativePath: normalizeText(sourceRef?.relativePath) || null
  });
}

function buildSalvageReasons(candidate = {}, structuralPotentialScore = 0) {
  const reasons = [];
  if (hasStructuralPdeClass(candidate)) {
    reasons.push(`PDE 已把它识别为 ${normalizeText(candidate.pdeClass)}。`);
  } else if (hasStructuralCandidateType(candidate)) {
    reasons.push(`候选类型属于 ${normalizeText(candidate.candidateType)}，仍可继续审查。`);
  }
  if (normalizeText(candidate.reviewLane) === "needs_evidence") {
    reasons.push("当前主要卡在补证据，不是先天无效。");
  } else if (normalizeText(candidate.reviewLane) === "conflict_review") {
    reasons.push("当前主要卡在冲突或优先级裁决，不是内容缺失。");
  }
  if (structuralPotentialScore >= 0.78) {
    reasons.push("它具备较强的结构化规则潜力。");
  } else if (structuralPotentialScore >= 0.62) {
    reasons.push("它具备中等结构化规则潜力，值得继续补证据。");
  }
  if (normalizeText(candidate.sourceAuthorityTier)) {
    reasons.push(`当前来源权重为 ${normalizeText(candidate.sourceAuthorityTier)}。`);
  }
  return reasons.slice(0, 4);
}

function buildNextAction(candidate = {}) {
  const reviewLane = normalizeText(candidate.reviewLane);
  if (reviewLane === "needs_evidence") {
    return "collect_authority_evidence";
  }
  if (reviewLane === "conflict_review") {
    return "resolve_priority_or_scope_conflict";
  }
  if (reviewLane === "needs_boundary") {
    return "clarify_boundary";
  }
  return "hold_for_manual_review";
}

function buildSalvageCandidateView(candidate = {}) {
  const structuralPotentialScore = buildStructuralPotentialScore(candidate);
  return compactObject({
    candidateId: normalizeText(candidate.candidateId) || null,
    candidateType: normalizeText(candidate.candidateType) || null,
    pdeClass: normalizeText(candidate.pdeClass) || null,
    reviewLane: normalizeText(candidate.reviewLane) || null,
    dpfEligibility: normalizeText(candidate.dpfEligibility) || null,
    targetPackAreaHint: normalizeText(candidate.targetPackAreaHint) || null,
    authorityLevel: normalizeText(candidate.authorityLevel) || null,
    sourceAuthorityTier: normalizeText(candidate.sourceAuthorityTier) || null,
    confidenceScore: roundScore(candidate.confidenceScore),
    evidenceWeightScore: roundScore(candidate.evidenceWeightScore),
    reviewPriorityScore: roundScore(candidate.reviewPriorityScore),
    structuralPotentialScore,
    structuralPotentialBand: buildScoreBand(structuralPotentialScore),
    nextAction: buildNextAction(candidate),
    statement: normalizeText(candidate.statement) || null,
    reasons: buildSalvageReasons(candidate, structuralPotentialScore),
    source: summarizeCandidateSource(candidate)
  });
}

function buildDirectCompilationCandidates({
  strategyResult = null,
  gradedCandidateMap = new Map()
} = {}) {
  const compilationStrategy = strategyResult?.compilationStrategy
    || strategyResult?.buildStrategyDraft?.compilationStrategy
    || null;
  const directQueue = Array.isArray(compilationStrategy?.candidateCompilationQueue)
    ? compilationStrategy.candidateCompilationQueue
    : [];
  return directQueue.map((item) => {
    const gradedCandidate = gradedCandidateMap.get(item.candidateId) || {};
    const view = buildSalvageCandidateView({
      ...gradedCandidate,
      candidateId: item.candidateId || gradedCandidate.candidateId,
      targetPackAreaHint: item.targetPackAreaHint || gradedCandidate.targetPackAreaHint
    });
    return compactObject({
      ...view,
      decisionId: normalizeText(item.decisionId) || null,
      operationKind: normalizeText(item.operationKind) || null,
      candidateCompilationDisposition: normalizeText(item.candidateCompilationDisposition) || "candidate_compilation_queue"
    });
  });
}

function buildCandidateSalvageShortlist({
  semanticResult = null,
  strategyResult = null,
  outputDir = null
} = {}) {
  const gradedCandidates = Array.isArray(semanticResult?.semanticGrading?.gradedCandidates)
    ? semanticResult.semanticGrading.gradedCandidates
    : [];
  if (gradedCandidates.length === 0) {
    return null;
  }

  const gradedCandidateMap = new Map(
    gradedCandidates
      .filter((item) => normalizeText(item.candidateId))
      .map((item) => [item.candidateId, item])
  );
  const directCompilationCandidates = buildDirectCompilationCandidates({
    strategyResult,
    gradedCandidateMap
  });
  const directCompilationIdSet = new Set(
    directCompilationCandidates
      .map((item) => normalizeText(item.candidateId))
      .filter(Boolean)
  );

  const structuralReviewCandidates = gradedCandidates
    .filter((candidate) => !directCompilationIdSet.has(normalizeText(candidate.candidateId)))
    .filter((candidate) => hasStructuralPdeClass(candidate) || hasStructuralCandidateType(candidate))
    .filter((candidate) => !isDropRecommendedCandidate(candidate))
    .map(buildSalvageCandidateView)
    .sort((left, right) => {
      return right.structuralPotentialScore - left.structuralPotentialScore
        || right.reviewPriorityScore - left.reviewPriorityScore
        || right.confidenceScore - left.confidenceScore;
    });

  const evidencePriorityCandidates = structuralReviewCandidates
    .filter((candidate) => candidate.reviewLane === "needs_evidence")
    .slice(0, 12);
  const conflictPriorityCandidates = structuralReviewCandidates
    .filter((candidate) => candidate.reviewLane === "conflict_review" || candidate.reviewLane === "needs_boundary")
    .slice(0, 12);
  const dropRecommendedCandidates = gradedCandidates
    .filter((candidate) => isDropRecommendedCandidate(candidate))
    .map((candidate) => compactObject({
      candidateId: normalizeText(candidate.candidateId) || null,
      candidateType: normalizeText(candidate.candidateType) || null,
      pdeClass: normalizeText(candidate.pdeClass) || null,
      reviewLane: normalizeText(candidate.reviewLane) || null,
      confidenceScore: roundScore(candidate.confidenceScore),
      reviewPriorityScore: roundScore(candidate.reviewPriorityScore),
      statement: normalizeText(candidate.statement) || null,
      reason: normalizeText(candidate.pdeClass) === "non_pack_material"
        ? "已被语义层识别为非建包核心素材。"
        : buildStatementShapeSignals(candidate.statement).isDateLike
          ? "当前更像时间碎片，不适合作为 pack 基础条目。"
          : "当前更像提示句或标题句，优先级应低于结构化规则条目。"
    }))
    .slice(0, 12);

  const topRecommendation = directCompilationCandidates.length > 0
    ? "candidate_compilation_available"
    : evidencePriorityCandidates.length >= conflictPriorityCandidates.length
      ? "evidence_resolution_first"
      : "conflict_resolution_first";
  const candidateCompilationQueueCount = directCompilationCandidates.length;
  const summary = {
    totalCandidates: gradedCandidates.length,
    directCompilationCount: directCompilationCandidates.length,
    structuralReviewCandidateCount: structuralReviewCandidates.length,
    evidencePriorityCount: evidencePriorityCandidates.length,
    conflictPriorityCount: conflictPriorityCandidates.length,
    dropRecommendedCount: dropRecommendedCandidates.length,
    candidateCompilationQueueCount,
    topRecommendation,
    message: candidateCompilationQueueCount > 0
      ? `当前已有 ${candidateCompilationQueueCount} 条候选可以进入候选编译队列，其余优先处理高价值待审条目。`
      : `当前还没有可直接编译候选，建议先处理 ${evidencePriorityCandidates.length} 条补证据优先项与 ${conflictPriorityCandidates.length} 条冲突优先项。`
  };

  const artifact = {
    schemaVersion: "tad_os_frontchain_candidate_salvage_shortlist_v1",
    generatedAt: new Date().toISOString(),
    summary,
    selectionPolicy: {
      structuralPdeClasses: Array.from(STRUCTURAL_PDE_CLASSES),
      structuralCandidateTypes: Array.from(STRUCTURAL_CANDIDATE_TYPES),
      excludedSignals: [
        "non_pack_material",
        "source_fact",
        "date_like_fragment",
        "very_short_prompt_hint"
      ],
      rankingSignals: [
        "pde_class",
        "candidate_type",
        "review_priority_score",
        "confidence_score",
        "source_authority_score",
        "evidence_weight_score",
        "statement_shape"
      ]
    },
    directCompilationCandidates,
    evidencePriorityCandidates,
    conflictPriorityCandidates,
    dropRecommendedCandidates
  };

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "candidate-salvage-shortlist.json"), artifact);
  }

  return artifact;
}

function summarizeCandidateSalvageShortlist(shortlist = null) {
  if (!shortlist || typeof shortlist !== "object") {
    return null;
  }
  return compactObject({
    schemaVersion: shortlist.schemaVersion || null,
    directCompilationCount: shortlist.summary?.directCompilationCount ?? null,
    structuralReviewCandidateCount: shortlist.summary?.structuralReviewCandidateCount ?? null,
    evidencePriorityCount: shortlist.summary?.evidencePriorityCount ?? null,
    conflictPriorityCount: shortlist.summary?.conflictPriorityCount ?? null,
    dropRecommendedCount: shortlist.summary?.dropRecommendedCount ?? null,
    topRecommendation: normalizeText(shortlist.summary?.topRecommendation) || null,
    message: normalizeText(shortlist.summary?.message) || null
  });
}

function summarizeTrustSnapshot(snapshot = null) {
  if (!snapshot || typeof snapshot !== "object") {
    return null;
  }
  return compactObject({
    trustState: normalizeText(snapshot.trustState) || null,
    trustedSignals: Array.isArray(snapshot.trustedSignals) ? snapshot.trustedSignals.slice(0, 6) : null,
    openRisks: Array.isArray(snapshot.openRisks) ? snapshot.openRisks.slice(0, 6) : null,
    humanReviewRequired: snapshot.humanReviewRequired,
    canProceed: snapshot.canProceed,
    nextStage: normalizeText(snapshot.nextStage) || null,
    proceedCondition: normalizeText(snapshot.proceedCondition) || null
  });
}

function buildStageTrustSnapshots({
  knowledgeBaseResult = null,
  semanticResult = null,
  strategyResult = null,
  patchResult = null,
  blueprintResult = null,
  graphResult = null,
  bundleResult = null
} = {}) {
  return compactObject({
    knowledgeBase: summarizeTrustSnapshot(knowledgeBaseResult?.knowledgeBase?.trustSnapshot),
    semantic: summarizeTrustSnapshot(semanticResult?.semanticGrading?.trustSnapshot),
    strategy: summarizeTrustSnapshot(strategyResult?.buildStrategyDraft?.trustSnapshot),
    patch: summarizeTrustSnapshot(patchResult?.patchCandidate?.trustSnapshot),
    blueprint: summarizeTrustSnapshot(blueprintResult?.blueprintCandidate?.trustSnapshot),
    assetGraph: summarizeTrustSnapshot(graphResult?.assetGraphCandidate?.trustSnapshot),
    assetBundle: summarizeTrustSnapshot(bundleResult?.assetBundleCandidate?.trustSnapshot)
  });
}

function summarizeTrustLayerSummary(trustLayerSummary = null) {
  if (!trustLayerSummary || typeof trustLayerSummary !== "object") {
    return null;
  }
  const sourceDocumentCount = Number(trustLayerSummary.sourceLayer?.sourceDocumentCount || 0);
  const linkedCandidateCount = Number(trustLayerSummary.knowledgeLayer?.linkedCandidateCount || 0);
  const semanticAdvisoryCount = Number(trustLayerSummary.semanticLayer?.semanticAdvisoryCount || 0);
  const policyContextCount = Number(trustLayerSummary.governanceLayer?.policyContextCount || 0);
  const humanDecisionCandidateCount = Number(trustLayerSummary.governanceLayer?.humanDecisionCandidateCount || 0);
  const blockedDecisionCount = Number(trustLayerSummary.governanceLayer?.blockedDecisionCount || 0);
  const candidateChangeCount = Number(trustLayerSummary.compilationLayer?.candidateChangeCount || 0);
  const compilationGateStatus = normalizeText(trustLayerSummary.compilationLayer?.compilationGateStatus) || null;
  const finalSynthesisStatus = normalizeText(trustLayerSummary.deliveryLayer?.finalSynthesisStatus) || null;
  const summaryParts = [
    sourceDocumentCount > 0 ? `${sourceDocumentCount} 份来源` : null,
    linkedCandidateCount > 0 ? `${linkedCandidateCount} 条知识关联` : null,
    semanticAdvisoryCount > 0 ? `${semanticAdvisoryCount} 条结构化建议` : null,
    policyContextCount > 0 ? `${policyContextCount} 条治理上下文` : null,
    candidateChangeCount > 0 ? `${candidateChangeCount} 条候选变更` : null
  ].filter(Boolean);

  let dominantState = "candidate_only";
  if (blockedDecisionCount > 0) {
    dominantState = "governance_blocked";
  } else if (humanDecisionCandidateCount > 0) {
    dominantState = "needs_human_decision";
  } else if (finalSynthesisStatus) {
    dominantState = finalSynthesisStatus;
  } else if (compilationGateStatus) {
    dominantState = compilationGateStatus;
  }

  return compactObject({
    sourceDocumentCount,
    linkedCandidateCount,
    semanticAdvisoryCount,
    policyContextCount,
    humanDecisionCandidateCount,
    blockedDecisionCount,
    candidateChangeCount,
    compilationGateStatus,
    finalSynthesisStatus,
    dominantState,
    summary: summaryParts.length > 0
      ? `当前可信摘要主要建立在 ${summaryParts.join("、")} 之上。`
      : null
  });
}

function buildStageTrustLayerSummaries({
  strategyResult = null,
  patchResult = null,
  blueprintResult = null,
  bundleResult = null
} = {}) {
  return compactObject({
    strategy: summarizeTrustLayerSummary(strategyResult?.buildStrategyDraft?.trustLayerSummary || null),
    patch: summarizeTrustLayerSummary(patchResult?.patchCandidate?.trustLayerSummary || null),
    blueprint: summarizeTrustLayerSummary(blueprintResult?.blueprintCandidate?.trustLayerSummary || null),
    assetBundle: summarizeTrustLayerSummary(bundleResult?.assetBundleCandidate?.trustLayerSummary || null)
  });
}

function pickLatestTrustLayerSummary(stageTrustLayerSummaries = {}) {
  const stageOrder = ["strategy", "patch", "blueprint", "assetBundle"];
  let latest = null;
  for (const stageKey of stageOrder) {
    const summary = stageTrustLayerSummaries[stageKey];
    if (!summary) {
      continue;
    }
    latest = {
      stageKey,
      summary
    };
  }
  return latest;
}

function pickCurrentTrustStage(stageTrustSnapshots = {}) {
  const stageOrder = ["knowledgeBase", "semantic", "strategy", "patch", "blueprint", "assetGraph", "assetBundle"];
  let latestReady = null;
  for (const stageKey of stageOrder) {
    const snapshot = stageTrustSnapshots[stageKey];
    if (!snapshot) {
      continue;
    }
    latestReady = { stageKey, snapshot };
    if (snapshot.canProceed !== true || snapshot.trustState !== "ready_for_next_stage") {
      return latestReady;
    }
  }
  return latestReady;
}

function summarizeSourceRoot(sourceRoot) {
  if (Array.isArray(sourceRoot)) {
    return sourceRoot.map((item) => normalizeText(item)).filter(Boolean);
  }
  return normalizeText(sourceRoot) || null;
}

function buildWorkbenchPackCandidate(payload = {}) {
  const businessGoal = normalizeText(payload.businessGoal) || "generic_pack_candidate";
  const packId = normalizeId(payload.packId || payload.packName || businessGoal);
  return {
    packId,
    packName: normalizeText(payload.packName) || businessGoal,
    domain: normalizeText(payload.packDomain) || "generic",
    sourceQuery: businessGoal
  };
}

async function buildWorkbenchPdeInputContract({
  dkbAgent,
  payload = {}
} = {}) {
  if (!dkbAgent || typeof dkbAgent.runBuildTimeKnowledgeChain !== "function") {
    return null;
  }
  return (await dkbAgent.runBuildTimeKnowledgeChain({
    sourceRoot: payload.sourceRoot,
    connector: payload.connector || null,
    registryRoot: payload.registryRoot || null,
    sourceOptions: payload.sourceOptions || {},
    chunkStrategy: payload.chunkStrategy || {},
    embedding: payload.embedding || undefined,
    outputDir: payload.outputDir || null,
    batchId: payload.batchId || null,
    query: normalizeText(payload.businessGoal),
    topK: payload.topK || 6,
    packCandidate: buildWorkbenchPackCandidate(payload),
    failureCases: payload.failureCases || []
  })).pdeInputContract || null;
}

function buildPipelineSummary({
  payload = {},
  pdeInputContract = null,
  candidateResult = null,
  knowledgeBaseResult = null,
  semanticResult = null,
  strategyResult = null,
  patchResult = null,
  reviewResult = null,
  blueprintResult = null,
  graphResult = null,
  bundleResult = null,
  agentTaskResult = null,
  candidateSalvageShortlist = null
} = {}) {
  const stageTrustSnapshots = buildStageTrustSnapshots({
    knowledgeBaseResult,
    semanticResult,
    strategyResult,
    patchResult,
    blueprintResult,
    graphResult,
    bundleResult
  });
  const stageTrustLayerSummaries = buildStageTrustLayerSummaries({
    strategyResult,
    patchResult,
    blueprintResult,
    bundleResult
  });
  const currentTrustStage = pickCurrentTrustStage(stageTrustSnapshots);
  const latestTrustLayer = pickLatestTrustLayerSummary(stageTrustLayerSummaries);
  const workbenchIntent = payload.workbenchIntent || null;
  const executionResult = agentTaskResult?.executionResult || null;
  const executionHarness = executionResult?.executionHarness || null;
  const ingestionSchedulingProfile = knowledgeBaseResult?.knowledgeBase?.ingestionSchedulingProfile
    || knowledgeBaseResult?.ingestionSchedulingProfile
    || null;
  return compactObject({
    generatedAt: new Date().toISOString(),
    sourceMode: normalizeText(payload.sourceMode) || null,
    sourceRoot: summarizeSourceRoot(payload.sourceRoot),
    businessGoal: normalizeText(workbenchIntent?.businessGoal || payload.businessGoal) || null,
    businessGoalSource: normalizeText(workbenchIntent?.businessGoalResolution?.source) || null,
    businessConstraints: normalizeText(workbenchIntent?.businessConstraints || payload.businessConstraints) || null,
    businessConstraintsSource: normalizeText(workbenchIntent?.businessConstraintsResolution?.source) || null,
    reviewFocus: Array.isArray(workbenchIntent?.reviewFocus) ? workbenchIntent.reviewFocus.slice(0, 5) : null,
    reviewFocusSource: normalizeText(workbenchIntent?.reviewFocusResolution?.source) || null,
    nextActionBias: normalizeText(workbenchIntent?.nextActionBias) || null,
    nextActionBiasSource: normalizeText(workbenchIntent?.nextActionBiasResolution?.source) || null,
    workbenchIntent: workbenchIntent || null,
    runAgentHarness: agentTaskResult !== null,
    llmStrategy: agentTaskResult?.requestSummary?.llmStrategy
      || agentTaskResult?.executionResult?.requestSummary?.llmStrategy
      || null,
    resolvedLlmBinding: agentTaskResult?.requestSummary?.llmBinding
      || agentTaskResult?.executionResult?.requestSummary?.llmBinding
      || null,
    hasFormalPdeInputContract: Boolean(pdeInputContract),
    policyContextCount: Array.isArray(pdeInputContract?.pdeTasks?.policyContextInput)
      ? pdeInputContract.pdeTasks.policyContextInput.length
      : null,
    completedStageCount: [
      candidateResult,
      knowledgeBaseResult,
      semanticResult,
      strategyResult,
      patchResult,
      reviewResult,
      blueprintResult,
      graphResult,
      bundleResult,
      agentTaskResult
    ].filter(Boolean).length,
    stageOrder: [
      "candidate",
      "knowledge_base",
      "semantic",
      "strategy",
      "patch",
      "review",
      "blueprint",
      "asset_graph",
      "asset_bundle",
      agentTaskResult ? "agent_harness" : null
    ].filter(Boolean),
    reviewRequiredCount: candidateResult?.reviewRequiredCount ?? null,
    knowledgeScope: knowledgeBaseResult?.knowledgeScope || null,
    knowledgeIsolationReady: knowledgeBaseResult?.isolationBoundary?.isolated ?? null,
    knowledgeIsolationIssueCount: Array.isArray(knowledgeBaseResult?.isolationBoundary?.isolationIssues)
      ? knowledgeBaseResult.isolationBoundary.isolationIssues.length
      : null,
    ingestionSchedulingProfile: ingestionSchedulingProfile
      ? compactObject({
        schemaVersion: ingestionSchedulingProfile.schemaVersion || null,
        intakeScale: ingestionSchedulingProfile.intakeScale || null,
        batchStrategy: ingestionSchedulingProfile.batchStrategy || null,
        reviewStrategy: ingestionSchedulingProfile.reviewStrategy || null,
        recommendedBatchSize: Number(ingestionSchedulingProfile.recommendedBatchSize) || null,
        recommendedParallelSlots: Number(ingestionSchedulingProfile.recommendedParallelSlots) || null,
        queuePressureScore: Number.isFinite(Number(ingestionSchedulingProfile.queuePressureScore))
          ? Number(ingestionSchedulingProfile.queuePressureScore)
          : null
      })
      : null,
    knowledgeRuleCount: knowledgeBaseResult?.knowledgeCollectionsSummary?.rules ?? null,
    knowledgeFactCount: knowledgeBaseResult?.knowledgeCollectionsSummary?.facts ?? null,
    semanticConflictCount: Array.isArray(semanticResult?.conflictFindings)
      ? semanticResult.conflictFindings.length
      : null,
    strategyCandidateCompilationCount: strategyResult?.strategySummary?.candidateCompilationCount ?? null,
    candidateSalvageSummary: summarizeCandidateSalvageShortlist(candidateSalvageShortlist),
    patchCandidateChangeCount: Array.isArray(patchResult?.candidateChanges)
      ? patchResult.candidateChanges.length
      : null,
    reviewActionGroupCount: Array.isArray(reviewResult?.actionGroups)
      ? reviewResult.actionGroups.length
      : null,
    reviewPriorityQueueCount: Array.isArray(reviewResult?.priorityQueue)
      ? reviewResult.priorityQueue.length
      : null,
    blueprintCompilationStatus: blueprintResult?.compilationGate?.status || null,
    blueprintGovernanceReadiness: blueprintResult?.compilationGate?.governanceReadiness || null,
    blueprintBindingSlotCount: Array.isArray(blueprintResult?.bindingSlots)
      ? blueprintResult.bindingSlots.length
      : null,
    assetGraphNodeCount: graphResult?.graphSummary?.nodeCount ?? null,
    assetBundlePendingGovernanceGateCount: bundleResult?.bundleSummary?.pendingGovernanceGateCount ?? null,
    assetBundleFinalSynthesisReadiness: bundleResult?.bundleSummary?.finalSynthesisReadiness ?? null,
    assetBundleBindingEntryCount: Array.isArray(bundleResult?.assetBundleCandidate?.manifest?.bindingEntries)
      ? bundleResult.assetBundleCandidate.manifest.bindingEntries.length
      : null,
    stageTrustSnapshots,
    stageTrustLayerSummaries,
    currentTrustStageKey: currentTrustStage?.stageKey || null,
    currentTrustSnapshot: currentTrustStage?.snapshot || null,
    latestTrustLayerStageKey: latestTrustLayer?.stageKey || null,
    latestTrustLayerSummary: latestTrustLayer?.summary || null,
    executionHarnessKind: executionHarness?.harnessKind || null,
    executionAdapterKind: executionResult?.adapterKind || null,
    executionOwner: executionHarness?.executionOwner || null,
    executionModel: agentTaskResult?.agentResponse?.model || null,
    trustControlContract: agentTaskResult?.trustControlContract
      || agentTaskResult?.executionResult?.trustControlContract
      || null
  });
}

async function runWorkbenchPackBootstrapPipeline({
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

  const runHermes = payload.runHermes !== false;
  const workbenchIntent = resolveWorkbenchIntent(payload, "pack_bootstrap");
  const businessGoal = workbenchIntent.businessGoal || "";
  const resolvedPayload = {
    ...payload,
    businessGoal,
    explicitBusinessGoal: normalizeText(payload.businessGoal) || null,
    explicitBusinessConstraints: normalizeText(payload.businessConstraints) || null,
    businessConstraints: workbenchIntent.businessConstraints || payload.businessConstraints || "",
    businessGoalResolution: workbenchIntent.businessGoalResolution,
    workbenchIntent
  };
  if (runHermes && !businessGoal) {
    throw new Error("missing_business_goal");
  }

  const pdeInputContract = await buildWorkbenchPdeInputContract({
    dkbAgent,
    payload: resolvedPayload
  });

  const candidateResult = await dkbAgent.buildDkbSourceCandidatePool({
    sourceRoot: payload.sourceRoot,
    connector: payload.connector || null,
    registryRoot: payload.registryRoot || null,
    sourceOptions: payload.sourceOptions || {},
    chunkStrategy: payload.chunkStrategy || {},
    outputDir: payload.outputDir || null,
    batchId: payload.batchId || null
  });

  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: candidateResult.candidatePool,
    sourceRoot: payload.sourceRoot,
    connector: payload.connector || null,
    registryRoot: payload.registryRoot || null,
    sourceOptions: payload.sourceOptions || {},
    chunkStrategy: payload.chunkStrategy || {},
    outputDir: payload.outputDir || null,
    batchId: payload.batchId || null
  });

  const semanticResult = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidateResult.candidatePool,
    outputDir: payload.outputDir || null
  });

  const strategyResult = await frontchainAgent.buildPdeBuildStrategyDraft({
    semanticGrading: semanticResult.semanticGrading,
    pdeInputContract,
    outputDir: payload.outputDir || null
  });
  const candidateSalvageShortlist = buildCandidateSalvageShortlist({
    semanticResult,
    strategyResult,
    outputDir: payload.outputDir || null
  });

  const patchResult = await frontchainAgent.buildDpfPackPatchCandidate({
    buildStrategyDraft: strategyResult.buildStrategyDraft,
    outputDir: payload.outputDir || null
  });

  const reviewResult = await frontchainAgent.buildPackReviewWorkbenchViewModel({
    patchCandidate: patchResult.patchCandidate,
    buildStrategyDraft: strategyResult.buildStrategyDraft,
    outputDir: payload.outputDir || null
  });

  const blueprintResult = await frontchainAgent.buildDpaPackBlueprintCandidate({
    patchCandidate: patchResult.patchCandidate,
    candidatePool: candidateResult.candidatePool,
    outputDir: payload.outputDir || null,
    blueprintDirectives: payload.blueprintDirectives || {}
  });

  const graphResult = await frontchainAgent.buildDpaPackAssetGraphCandidate({
    blueprintCandidate: blueprintResult.blueprintCandidate,
    outputDir: payload.outputDir || null
  });

  const bundleResult = await frontchainAgent.buildDpaPackAssetBundleCandidate({
    blueprintCandidate: blueprintResult.blueprintCandidate,
    assetGraphCandidate: graphResult.assetGraphCandidate,
    outputDir: payload.outputDir || null
  });

  const stageAwareIntent = resolveWorkbenchIntent({
    ...resolvedPayload,
    forceRefreshIntent: true,
    pdeInputContract,
    sourceCandidatePool: candidateResult,
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticResult,
    buildStrategy: strategyResult,
    packPatch: patchResult,
    reviewWorkbench: reviewResult,
    blueprintCandidate: blueprintResult,
    assetGraphCandidate: graphResult,
    assetBundleCandidate: bundleResult
  }, "pack_bootstrap");
  const stageAwarePayload = {
    ...resolvedPayload,
    businessGoal: stageAwareIntent.businessGoal || businessGoal,
    businessConstraints: stageAwareIntent.businessConstraints || resolvedPayload.businessConstraints || "",
    businessGoalResolution: stageAwareIntent.businessGoalResolution,
    workbenchIntent: stageAwareIntent
  };

  let agentTaskResult = null;
  if (runHermes) {
    const agentHarnessAdapter = createAgentHarnessAdapter({
      harnessKind: resolveAgentHarnessKind(payload.executionHarnessKind || payload.agentHarness?.kind),
      tadNativeClient,
      hermesClient
    });
    const taskExecution = buildWorkbenchTaskExecution({
      taskType: "pack_bootstrap",
      ...stageAwarePayload,
      extraInstructions: payload.extraInstructions,
      llmBinding: payload.llmBinding || null,
      llmStrategy: payload.llmStrategy || null,
      sourceMode: payload.sourceMode,
      sourceRoot: payload.sourceRoot,
      registryRoot: payload.registryRoot,
      outputDir: payload.outputDir,
      topK: payload.topK,
      pdeInputContract,
      sourceCandidatePool: candidateResult,
      semanticGrading: semanticResult,
      buildStrategy: strategyResult,
      candidateSalvageShortlist,
      packPatch: patchResult,
      reviewWorkbench: reviewResult,
      blueprintCandidate: blueprintResult,
      assetGraphCandidate: graphResult,
      assetBundleCandidate: bundleResult
    });
    const adapterRunResult = await agentHarnessAdapter.runTask(taskExecution);
    const executionResult = buildAgentTaskExecutionResult({
      taskExecution,
      adapterRunResult
    });
    assertTrustedModelOutput(executionResult);
    agentTaskResult = buildWorkbenchAgentTaskResult(executionResult);
  }

  return {
    schemaVersion: "tad_os_workbench_pack_bootstrap_pipeline_v1",
    ok: true,
    pipelineSummary: buildPipelineSummary({
      payload: stageAwarePayload,
      pdeInputContract,
      candidateResult,
      knowledgeBaseResult,
      semanticResult,
      strategyResult,
      patchResult,
      reviewResult,
      blueprintResult,
      graphResult,
      bundleResult,
      agentTaskResult,
      candidateSalvageShortlist
    }),
    stageResults: {
      pdeInputContract,
      candidate: candidateResult,
      knowledgeBase: knowledgeBaseResult,
      semantic: semanticResult,
      strategy: strategyResult,
      candidateSalvageShortlist,
      patch: patchResult,
      review: reviewResult,
      blueprint: blueprintResult,
      assetGraph: graphResult,
      assetBundle: bundleResult,
      agentHarness: agentTaskResult
    }
  };
}

module.exports = {
  buildPipelineSummary,
  runWorkbenchPackBootstrapPipeline
};
