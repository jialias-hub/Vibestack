"use strict";

function uniqueStrings(values = []) {
  return Array.from(new Set((values || []).map((item) => String(item || "").trim()).filter(Boolean)));
}

function buildTrustSnapshot({
  trustState = "candidate_only",
  trustedSignals = [],
  openRisks = [],
  humanReviewRequired = true,
  canProceed = false,
  nextStage = null,
  proceedCondition = ""
} = {}) {
  return {
    trustState,
    trustedSignals: uniqueStrings(trustedSignals),
    openRisks: uniqueStrings(openRisks),
    humanReviewRequired,
    canProceed,
    nextStage: nextStage || null,
    proceedCondition: String(proceedCondition || "").trim()
  };
}

function buildKnowledgeBaseTrustSnapshot({
  knowledgeScope = null,
  knowledgeCollectionsSummary = {},
  governanceQueue = {},
  isolationBoundary = null
} = {}) {
  const candidateKnowledgeCount = (knowledgeCollectionsSummary.facts || 0)
    + (knowledgeCollectionsSummary.rules || 0)
    + (knowledgeCollectionsSummary.actionObligations || 0)
    + (knowledgeCollectionsSummary.constraints || 0);
  const evidenceGapCount = governanceQueue.evidenceGapCount || 0;
  const conflictCount = governanceQueue.conflictCount || 0;
  const boundaryQuestionCount = governanceQueue.boundaryQuestionCount || 0;
  const isolated = isolationBoundary?.isolated === true;
  const hasScopeIssue = knowledgeScope?.tenantId === "tenant_unassigned"
    || isolationBoundary?.sourceScopeSummary?.missingScopeEvidence === true
    || isolated !== true;
  const canProceed = isolated
    && hasScopeIssue === false
    && evidenceGapCount === 0
    && conflictCount === 0
    && boundaryQuestionCount === 0
    && candidateKnowledgeCount > 0;

  let trustState = "candidate_only";
  let nextStage = "human_knowledge_review";

  if (hasScopeIssue) {
    trustState = "blocked";
    nextStage = "dkb_scope_isolation_review";
  } else if (evidenceGapCount > 0) {
    trustState = "needs_evidence";
    nextStage = "dkb_evidence_resolution";
  } else if (conflictCount > 0) {
    trustState = "needs_conflict_review";
    nextStage = "dkb_conflict_review";
  } else if (boundaryQuestionCount > 0) {
    trustState = "needs_human_review";
    nextStage = "dkb_boundary_review";
  } else if (canProceed) {
    trustState = "ready_for_next_stage";
    nextStage = "pde_build_strategy_draft";
  }

  return buildTrustSnapshot({
    trustState,
    trustedSignals: [
      isolated ? "资料范围隔离已通过当前批次校验。" : null,
      candidateKnowledgeCount > 0 ? `已整理 ${candidateKnowledgeCount} 条可复用知识候选。` : null,
      `知识切片摘要已生成，facts=${knowledgeCollectionsSummary.facts || 0}，rules=${knowledgeCollectionsSummary.rules || 0}。`
    ],
    openRisks: [
      ...(isolationBoundary?.isolationIssues || []).map((item) => item.message),
      evidenceGapCount > 0 ? `仍有 ${evidenceGapCount} 条候选缺少充分证据。` : null,
      conflictCount > 0 ? `仍有 ${conflictCount} 组候选存在冲突。` : null,
      boundaryQuestionCount > 0 ? `仍有 ${boundaryQuestionCount} 条候选的适用范围未澄清。` : null
    ],
    humanReviewRequired: true,
    canProceed,
    nextStage,
    proceedCondition: canProceed
      ? "继续前需要保持人工复核，但当前批次已经具备进入 PDE build strategy draft 的最低可信条件。"
      : "必须先完成资料隔离、补证、冲突审查和范围澄清，才能把知识库继续送入后续编译。"
  });
}

function buildSemanticGradingTrustSnapshot({
  gradingSummary = {},
  dpfReadiness = {},
  conflictFindings = [],
  evidenceGaps = [],
  boundaryQuestions = [],
  governanceResolutionRef = null
} = {}) {
  const evidenceGapCount = evidenceGaps.length;
  const conflictCount = conflictFindings.length;
  const boundaryQuestionCount = boundaryQuestions.length;
  const readyCandidateCount = dpfReadiness.eligibleAfterPdeReview || 0;
  const canProceed = readyCandidateCount > 0
    && evidenceGapCount === 0
    && conflictCount === 0
    && boundaryQuestionCount === 0;

  let trustState = "candidate_only";
  let nextStage = "human_semantic_review";

  if (evidenceGapCount > 0) {
    trustState = "needs_evidence";
    nextStage = "pde_evidence_resolution";
  } else if (conflictCount > 0) {
    trustState = "needs_conflict_review";
    nextStage = "pde_conflict_review";
  } else if (boundaryQuestionCount > 0) {
    trustState = "needs_human_review";
    nextStage = "pde_boundary_review";
  } else if (canProceed) {
    trustState = "ready_for_next_stage";
    nextStage = "pde_build_strategy_draft";
  } else if ((gradingSummary.totalCandidates || 0) === 0) {
    trustState = "blocked";
    nextStage = "dkb_source_candidate_pool";
  }

  return buildTrustSnapshot({
    trustState,
    trustedSignals: [
      `已完成 ${gradingSummary.totalCandidates || 0} 条候选的语义分级。`,
      readyCandidateCount > 0 ? `其中 ${readyCandidateCount} 条具备进入 DPF 候选编译的基础条件。` : null,
      governanceResolutionRef?.candidateResolutionCount
        ? `已吸收 ${governanceResolutionRef.candidateResolutionCount} 条治理决议用于二次分级。`
        : null
    ],
    openRisks: [
      evidenceGapCount > 0 ? `仍有 ${evidenceGapCount} 条候选需要补充证据。` : null,
      conflictCount > 0 ? `仍有 ${conflictCount} 条候选需要冲突审查。` : null,
      boundaryQuestionCount > 0 ? `仍有 ${boundaryQuestionCount} 条候选需要澄清适用范围。` : null,
      readyCandidateCount === 0 ? "当前没有可继续推进到 DPF 的候选。" : null
    ],
    humanReviewRequired: true,
    canProceed,
    nextStage,
    proceedCondition: canProceed
      ? "继续前仍需保留人工复核，但当前语义分级已经满足进入 PDE build strategy draft 的条件。"
      : "必须先把补证、冲突审查和范围澄清处理完，才能形成可信的后续编译输入。"
  });
}

function buildBuildStrategyTrustSnapshot({
  strategySummary = {},
  policyContextSummary = null
} = {}) {
  const candidateCompilationCount = strategySummary.candidateCompilationCount || 0;
  const deferredReviewCount = strategySummary.deferredReviewCount || 0;
  const blockedCount = strategySummary.blockedCount || 0;
  const canProceed = candidateCompilationCount > 0;

  let trustState = "candidate_only";
  let nextStage = "human_strategy_review";

  if (canProceed) {
    trustState = "ready_for_next_stage";
    nextStage = "dpf_pack_patch_candidate";
  } else if (deferredReviewCount > 0) {
    trustState = "needs_human_review";
    nextStage = "pde_strategy_review";
  } else if (blockedCount > 0 || (strategySummary.totalReviewedCandidates || 0) === 0) {
    trustState = "blocked";
    nextStage = "pde_semantic_grading";
  }

  return buildTrustSnapshot({
    trustState,
    trustedSignals: [
      `已形成 ${strategySummary.totalReviewedCandidates || 0} 条候选的 build strategy 决策草案。`,
      candidateCompilationCount > 0 ? `其中 ${candidateCompilationCount} 条可继续编译成 DPF patch candidate。` : null,
      policyContextSummary?.contextCount
        ? `已接入 ${policyContextSummary.contextCount} 条策略上下文用于决策追溯。`
        : null
    ],
    openRisks: [
      deferredReviewCount > 0 ? `仍有 ${deferredReviewCount} 条候选停留在待复核队列。` : null,
      blockedCount > 0 ? `仍有 ${blockedCount} 条候选被阻断，不能继续进入 DPF。` : null,
      candidateCompilationCount === 0 ? "当前没有可继续生成 patch candidate 的候选。" : null
    ],
    humanReviewRequired: true,
    canProceed,
    nextStage,
    proceedCondition: canProceed
      ? "继续前需要保留人工审批，但当前 build strategy draft 已具备进入 DPF patch candidate 的条件。"
      : "必须先把 deferred 和 blocked 候选重新审查清楚，才能进入 DPF。"
  });
}

function buildPatchCandidateTrustSnapshot({
  patchCandidateSummary = {},
  targetPackAreaSuggestions = [],
  candidateChanges = [],
  patchCompilationGate = null
} = {}) {
  const candidateChangeCount = patchCandidateSummary.candidateChangeCount || 0;
  const canProceed = candidateChangeCount > 0;
  const reviewSensitiveChangeCount = (candidateChanges || []).filter((item) => (
    item.approvalStatus === "requires_boundary_review"
    || item.approvalStatus === "requires_conflict_review"
  )).length;
  const blockedNextStage = patchCompilationGate?.ready === false
    ? patchCompilationGate.nextStage || "dpf_patch_review"
    : "dpf_patch_review";
  const blockedProceedCondition = patchCompilationGate?.ready === false
    ? patchCompilationGate.proceedCondition || "至少需要形成一条可信的 candidate change，才能继续进入 DPA。"
    : "至少需要形成一条可信的 candidate change，才能继续进入 DPA。";
  const gateBlockingReasons = patchCompilationGate?.ready === false
    ? (patchCompilationGate.blockingReasons || [])
    : [];

  return buildTrustSnapshot({
    trustState: canProceed ? "ready_for_next_stage" : "blocked",
    trustedSignals: [
      candidateChangeCount > 0 ? `已生成 ${candidateChangeCount} 条候选变更。` : null,
      targetPackAreaSuggestions.length > 0 ? `已归纳 ${targetPackAreaSuggestions.length} 个目标 Pack 区域建议。` : null,
      `当前候选变更全部保持为不可执行草案。`
    ],
    openRisks: [
      ...gateBlockingReasons,
      reviewSensitiveChangeCount > 0 ? `其中 ${reviewSensitiveChangeCount} 条候选仍需要边界或冲突复核。` : null,
      candidateChangeCount === 0 ? "当前没有可继续进入 Blueprint 编译的 candidate changes。" : null,
      candidateChangeCount > 0 ? "所有候选变更仍需人工审批，不能直接影响正式 Pack。" : null
    ],
    humanReviewRequired: true,
    canProceed,
    nextStage: canProceed ? "dpa_pack_blueprint_candidate" : blockedNextStage,
    proceedCondition: canProceed
      ? "继续前必须保持人工审批要求，但当前 patch candidate 已满足进入 Blueprint 编译的最低条件。"
      : blockedProceedCondition
  });
}

function buildBlueprintTrustSnapshot({
  compilationGate = {},
  assetFamilies = [],
  deliverySurfaces = [],
  bindingSlots = [],
  governanceGates = [],
  candidateCollections = {}
} = {}) {
  const canProceed = compilationGate.status === "ready_for_blueprint_compilation";
  const unboundBindingCount = (bindingSlots || []).filter((item) => item.status !== "bound").length;
  const pendingGovernanceGateCount = (governanceGates || []).filter((item) => item.status !== "satisfied").length;
  const governanceReadiness = compilationGate.governanceReadiness || null;
  const blockedNextStage = compilationGate.sourcePatchNextStage || "dpa_blueprint_review";
  const blockedProceedCondition = compilationGate.sourcePatchProceedCondition
    || "必须先补足可推进候选，不能把空 Blueprint 伪装成可继续编译的结构。";

  return buildTrustSnapshot({
    trustState: canProceed ? "ready_for_next_stage" : "blocked",
    trustedSignals: [
      canProceed ? "Blueprint 编译门已打开。" : null,
      `已形成 ${assetFamilies.length} 个资产族、${deliverySurfaces.length} 个交付面、${bindingSlots.length} 个绑定位。`,
      (candidateCollections?.candidateChangeRefs || []).length > 0
        ? `Blueprint 已承接 ${(candidateCollections.candidateChangeRefs || []).length} 条候选变更引用。`
        : null
    ],
    openRisks: [
      ...(compilationGate.reasons || []),
      pendingGovernanceGateCount > 0 ? `仍有 ${pendingGovernanceGateCount} 个治理 gate 处于待审状态。` : null,
      governanceReadiness?.humanDecisionCount > 0 ? `仍有 ${governanceReadiness.humanDecisionCount} 条候选需要人工裁决。` : null,
      unboundBindingCount > 0 ? `仍有 ${unboundBindingCount} 个绑定位尚未确认目标接入关系。` : null
    ],
    humanReviewRequired: true,
    canProceed,
    nextStage: canProceed ? "dpa_pack_asset_graph_candidate" : blockedNextStage,
    proceedCondition: canProceed
      ? "可以继续生成 Asset Graph，但所有外部接入关系仍只停留在候选合同层。"
      : blockedProceedCondition
  });
}

function buildAssetGraphTrustSnapshot({
  graphSummary = {},
  blueprintCompilationGate = null
} = {}) {
  const nodeCount = graphSummary.nodeCount || 0;
  const edgeCount = graphSummary.edgeCount || 0;
  const unmatchedBindingSurfaceCount = graphSummary.unmatchedBindingSurfaceCount || 0;
  const sourceBlueprintCompilationStatus = blueprintCompilationGate?.status || graphSummary.sourceBlueprintCompilationStatus || null;
  const sourceBlueprintReady = sourceBlueprintCompilationStatus === "ready_for_blueprint_compilation";
  const canProceed = sourceBlueprintReady && nodeCount > 0;
  const blockedNextStage = blueprintCompilationGate?.sourcePatchNextStage || "dpa_blueprint_review";
  const blockedProceedCondition = blueprintCompilationGate?.sourcePatchProceedCondition
    || "必须先让 Blueprint 编译门重新通过，才能继续进入 Bundle 组装。";

  return buildTrustSnapshot({
    trustState: sourceBlueprintReady === false
      ? "blocked"
      : nodeCount === 0
      ? "blocked"
      : unmatchedBindingSurfaceCount > 0
        ? "needs_human_review"
        : "ready_for_next_stage",
    trustedSignals: [
      sourceBlueprintReady ? "Blueprint 编译门已允许继续进入 Asset Graph 阶段。" : null,
      nodeCount > 0 ? `资产图已生成 ${nodeCount} 个节点和 ${edgeCount} 条关系。` : null,
      (graphSummary.bindingContractCount || 0) > 0 ? `已识别 ${graphSummary.bindingContractCount || 0} 个绑定位合同节点。` : null,
      (graphSummary.targetSystemCount || 0) > 0 ? `已映射 ${graphSummary.targetSystemCount || 0} 个目标系统节点。` : null
    ],
    openRisks: [
      sourceBlueprintReady === false ? "Blueprint 编译门尚未打开，当前 Asset Graph 不能继续进入 Bundle 组装。" : null,
      nodeCount === 0 ? "当前资产图为空，不能继续进入 Bundle 组装。" : null,
      unmatchedBindingSurfaceCount > 0 ? `仍有 ${unmatchedBindingSurfaceCount} 个交付面没有匹配到兼容绑定位。` : null
    ],
    humanReviewRequired: true,
    canProceed,
    nextStage: canProceed
      ? "dpa_pack_asset_bundle_candidate"
      : sourceBlueprintReady === false
        ? blockedNextStage
        : "dpa_asset_graph_review",
    proceedCondition: canProceed
      ? "可以继续整理 Bundle，但未匹配的交付面必须在人工审查中补齐。"
      : sourceBlueprintReady === false
        ? blockedProceedCondition
        : "至少需要形成非空资产图，才能继续进入 Bundle 组装。"
  });
}

function buildAssetBundleTrustSnapshot({
  bundleSummary = {},
  blueprintCompilationGate = null
} = {}) {
  const assetEntryCount = bundleSummary.assetEntryCount || 0;
  const deliveryEntryCount = bundleSummary.deliveryEntryCount || 0;
  const bindingEntryCount = bundleSummary.bindingEntryCount || 0;
  const unboundBindingCount = bundleSummary.unboundBindingCount || 0;
  const pendingGovernanceGateCount = bundleSummary.pendingGovernanceGateCount || 0;
  const governanceReadiness = bundleSummary.governanceReadiness || null;
  const hasBundleBody = assetEntryCount > 0 || deliveryEntryCount > 0 || bindingEntryCount > 0;
  const sourceBlueprintCompilationReady = bundleSummary.sourceBlueprintCompilationReady === true;
  const sourceBlueprintCompilationStatus = bundleSummary.sourceBlueprintCompilationStatus || null;
  const blockedNextStage = blueprintCompilationGate?.sourcePatchNextStage || "dpa_blueprint_review";
  const blockedProceedCondition = blueprintCompilationGate?.sourcePatchProceedCondition
    || "必须先让 Blueprint 编译门通过，Bundle 才能作为后续正式综合建包的候选。";

  return buildTrustSnapshot({
    trustState: sourceBlueprintCompilationReady === false
      ? "blocked"
      : hasBundleBody ? "candidate_only" : "blocked",
    trustedSignals: [
      sourceBlueprintCompilationReady ? "Blueprint 编译门已放行到 Bundle 审查阶段。" : null,
      hasBundleBody
        ? `Bundle 已整理 ${assetEntryCount} 个资产项、${deliveryEntryCount} 个交付项和 ${bindingEntryCount} 个绑定项。`
        : null,
      (bundleSummary.candidateChangeCount || 0) > 0
        ? `Bundle 仍保留 ${bundleSummary.candidateChangeCount || 0} 条候选变更的编译痕迹。`
        : null
    ],
    openRisks: [
      sourceBlueprintCompilationReady === false
        ? `Blueprint 编译门当前状态为 ${sourceBlueprintCompilationStatus || "unknown"}，Bundle 不能继续进入正式综合建包。`
        : null,
      hasBundleBody === false ? "当前 Bundle 为空，不能作为可信交付候选。" : null,
      pendingGovernanceGateCount > 0 ? `仍有 ${pendingGovernanceGateCount} 个治理 gate 需要人工确认。` : null,
      governanceReadiness?.unresolvedEvidenceCount > 0 ? `仍有 ${governanceReadiness.unresolvedEvidenceCount} 条候选存在证据缺口。` : null,
      governanceReadiness?.confirmedConflictCount > 0 ? `仍有 ${governanceReadiness.confirmedConflictCount} 条候选存在冲突待决。` : null,
      governanceReadiness?.boundaryConflictCount > 0 ? `仍有 ${governanceReadiness.boundaryConflictCount} 条候选存在边界待决。` : null,
      governanceReadiness?.humanDecisionCount > 0 ? `仍有 ${governanceReadiness.humanDecisionCount} 条候选需要人工裁决。` : null,
      unboundBindingCount > 0 ? `仍有 ${unboundBindingCount} 个绑定项处于未确认状态。` : null,
      hasBundleBody ? "Bundle 仍是候选产物，只有在 final synthesis readiness 通过后，才能继续进入 formal descriptor 编译。": null
    ],
    humanReviewRequired: true,
    canProceed: false,
    nextStage: sourceBlueprintCompilationReady === false
      ? blockedNextStage
      : hasBundleBody ? "human_bundle_review" : "dpa_bundle_review",
    proceedCondition: sourceBlueprintCompilationReady === false
      ? blockedProceedCondition
      : hasBundleBody
      ? "只有在 final synthesis readiness、治理 gate、绑定确认和人工审查全部通过后，Bundle 才能继续进入 formal descriptor 编译。"
      : "必须先形成有效的 Bundle 内容，才能进入人工审查。"
  });
}

module.exports = {
  buildKnowledgeBaseTrustSnapshot,
  buildSemanticGradingTrustSnapshot,
  buildBuildStrategyTrustSnapshot,
  buildPatchCandidateTrustSnapshot,
  buildBlueprintTrustSnapshot,
  buildAssetGraphTrustSnapshot,
  buildAssetBundleTrustSnapshot
};
