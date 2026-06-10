"use strict";

const path = require("node:path");

const { sha256 } = require("../../dkb/normalization/markdown-frontmatter");
const { buildBoundaryAnswers } = require("../../dkb/product/pack-prd-drafter");
const { buildPatchCandidateTrustSnapshot } = require("../../dkb/product/trust-snapshot");
const { writeJsonFile } = require("../../dkb/registry/persistence");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value || null));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function shortenText(value, maxLength = 180) {
  const text = normalizeText(value);
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}…`;
}

function summarizeDistribution(values = []) {
  const distribution = {};
  for (const value of values || []) {
    const normalized = normalizeText(value);
    if (!normalized) {
      continue;
    }
    distribution[normalized] = (distribution[normalized] || 0) + 1;
  }
  return distribution;
}

function inferOriginType({ originPath = "", relativePath = "", connectorType = "" } = {}) {
  const normalizedOriginPath = normalizeText(originPath);
  const normalizedRelativePath = normalizeText(relativePath);
  const normalizedConnectorType = normalizeText(connectorType);
  if (/^https?:\/\//iu.test(normalizedOriginPath)) {
    return "remote_url";
  }
  if (
    normalizedConnectorType === "webpage"
    || normalizedConnectorType === "database_record_batch"
    || normalizedConnectorType.startsWith("feishu_")
    || normalizedConnectorType.startsWith("dingtalk_")
  ) {
    return "remote_service";
  }
  if (normalizedRelativePath) {
    return "local_directory";
  }
  if (normalizedOriginPath) {
    return "local_file";
  }
  return "unknown_origin";
}

function buildReferencedSourceLineageSummary(sourceRefs = []) {
  const referencedSourceIds = unique((sourceRefs || []).map((item) => normalizeText(item?.sourceId)).filter(Boolean));
  const referencedSourceTypeDistribution = {};
  const referencedConnectorTypeDistribution = {};
  const referencedOriginTypeDistribution = {};
  const referencedSampleOrigins = [];
  const seenSamples = new Set();
  let referencedRemoteSourceCount = 0;
  let referencedLocalSourceCount = 0;
  let referencedUnknownSourceCount = 0;

  for (const sourceRef of sourceRefs || []) {
    const sourceType = normalizeText(
      sourceRef?.sourceRegistryRef?.sourceType
        || sourceRef?.sourceType
        || null
    ) || "unknown";
    const connectorType = normalizeText(
      sourceRef?.sourceRegistryRef?.connectorType
        || sourceRef?.connectorType
        || null
    ) || "unknown";
    const originPath = normalizeText(
      sourceRef?.originPath
        || sourceRef?.sourceRegistryRef?.originRef
        || null
    );
    const relativePath = normalizeText(sourceRef?.relativePath || null);
    const sourceId = normalizeText(sourceRef?.sourceId || null);
    const originType = inferOriginType({ originPath, relativePath, connectorType });

    referencedSourceTypeDistribution[sourceType] = (referencedSourceTypeDistribution[sourceType] || 0) + 1;
    referencedConnectorTypeDistribution[connectorType] = (referencedConnectorTypeDistribution[connectorType] || 0) + 1;
    referencedOriginTypeDistribution[originType] = (referencedOriginTypeDistribution[originType] || 0) + 1;

    if (originType.startsWith("remote")) {
      referencedRemoteSourceCount += 1;
    } else if (originType.startsWith("local")) {
      referencedLocalSourceCount += 1;
    } else {
      referencedUnknownSourceCount += 1;
    }

    const sampleKey = originPath || `${sourceId || "unknown"}:${connectorType}`;
    if (sampleKey && !seenSamples.has(sampleKey) && referencedSampleOrigins.length < 3) {
      seenSamples.add(sampleKey);
      referencedSampleOrigins.push({
        sourceId: sourceId || null,
        originPath: originPath || null,
        sourceType,
        connectorType
      });
    }
  }

  return {
    referencedSourceCount: referencedSourceIds.length,
    referencedSourceIds,
    referencedSourceTypeDistribution,
    referencedConnectorTypeDistribution,
    referencedOriginTypeDistribution,
    referencedRemoteSourceCount,
    referencedLocalSourceCount,
    referencedUnknownSourceCount,
    referencedContainsRemoteSource: referencedRemoteSourceCount > 0,
    referencedMixedSourceTypes: Object.keys(referencedSourceTypeDistribution).length > 1,
    referencedMixedConnectorTypes: Object.keys(referencedConnectorTypeDistribution).length > 1,
    referencedSampleOrigins
  };
}

function buildProposedPatchShape(decision, targetPackArea) {
  return {
    patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1",
    targetPackArea,
    candidateClass: decision.pdeClass,
    suggestedEntryType: decision.candidateType,
    statementDigest: shortenText(decision.statementDigest, 140),
    executable: false
  };
}

function changeCanEnterCandidateChanges(decision) {
  return decision.canEnterCandidateCompilation === true && decision.blockedFromPack !== true;
}

function buildDecisionLookup(candidateDecisions = []) {
  const byDecisionId = new Map();
  const byCandidateId = new Map();

  for (const decision of candidateDecisions || []) {
    const decisionId = normalizeText(decision?.decisionId);
    const candidateId = normalizeText(decision?.candidateId);
    if (decisionId) {
      byDecisionId.set(decisionId, decision);
    }
    if (candidateId) {
      const current = byCandidateId.get(candidateId) || [];
      current.push(decision);
      byCandidateId.set(candidateId, current);
    }
  }

  return {
    byDecisionId,
    byCandidateId
  };
}

function resolveQueueDecision(queueItem = {}, decisionLookup = null) {
  const decisionId = normalizeText(queueItem?.decisionId);
  if (decisionId && decisionLookup?.byDecisionId?.has(decisionId)) {
    return decisionLookup.byDecisionId.get(decisionId);
  }

  const candidateId = normalizeText(queueItem?.candidateId);
  if (!candidateId) {
    return null;
  }

  const matches = decisionLookup?.byCandidateId?.get(candidateId) || [];
  if (matches.length === 1) {
    return matches[0];
  }

  return null;
}

function buildCandidateCompilationIntake(buildStrategyDraft = {}) {
  const candidateDecisions = Array.isArray(buildStrategyDraft?.candidateDecisions)
    ? buildStrategyDraft.candidateDecisions
    : [];
  const compilationStrategy = buildStrategyDraft?.compilationStrategy || {};
  const candidateCompilationQueue = Array.isArray(compilationStrategy.candidateCompilationQueue)
    ? compilationStrategy.candidateCompilationQueue
    : [];
  const deferredReviewQueue = Array.isArray(compilationStrategy.deferredReviewQueue)
    ? compilationStrategy.deferredReviewQueue
    : [];
  const blockedQueue = Array.isArray(compilationStrategy.blockedQueue)
    ? compilationStrategy.blockedQueue
    : [];
  const decisionLookup = buildDecisionLookup(candidateDecisions);
  const duplicateDecisionRefs = [];
  const duplicateCandidateRefs = [];
  const unresolvedQueueItems = [];
  const eligibleDecisionsOutsideQueue = [];
  const seenDecisionIds = new Set();
  const seenCandidateIds = new Set();
  const consumedSelections = [];

  for (const queueItem of candidateCompilationQueue) {
    const decisionId = normalizeText(queueItem?.decisionId);
    const candidateId = normalizeText(queueItem?.candidateId);
    if (decisionId) {
      if (seenDecisionIds.has(decisionId)) {
        duplicateDecisionRefs.push(decisionId);
      }
      seenDecisionIds.add(decisionId);
    }
    if (candidateId) {
      if (seenCandidateIds.has(candidateId)) {
        duplicateCandidateRefs.push(candidateId);
      }
      seenCandidateIds.add(candidateId);
    }

    const decision = resolveQueueDecision(queueItem, decisionLookup);
    if (!decision) {
      unresolvedQueueItems.push({
        decisionId: decisionId || null,
        candidateId: candidateId || null,
        approvalMode: normalizeText(queueItem?.approvalMode) || null,
        targetPackAreaHint: normalizeText(queueItem?.targetPackAreaHint) || null
      });
      continue;
    }

    consumedSelections.push({
      queueItem: {
        decisionId: decisionId || decision.decisionId || null,
        candidateId: candidateId || decision.candidateId || null,
        targetPackAreaHint: normalizeText(queueItem?.targetPackAreaHint) || decision.targetPackAreaHint || null,
        pdeClass: normalizeText(queueItem?.pdeClass) || decision.pdeClass || null,
        dpfEligibility: normalizeText(queueItem?.dpfEligibility) || decision.dpfEligibility || null,
        reviewLane: normalizeText(queueItem?.reviewLane) || decision.reviewLane || null,
        approvalMode: normalizeText(queueItem?.approvalMode) || null
      },
      decision
    });
  }

  const queuedDecisionIds = new Set(
    consumedSelections
      .map((item) => normalizeText(item.queueItem.decisionId || item.decision?.decisionId))
      .filter(Boolean)
  );
  for (const decision of candidateDecisions) {
    if (!changeCanEnterCandidateChanges(decision)) {
      continue;
    }
    const decisionId = normalizeText(decision?.decisionId);
    if (!decisionId || queuedDecisionIds.has(decisionId)) {
      continue;
    }
    eligibleDecisionsOutsideQueue.push({
      decisionId,
      candidateId: normalizeText(decision?.candidateId) || null
    });
  }

  const consumedSourceRefs = consumedSelections.flatMap((item) => item.decision?.sourceRefs || []);
  const sourceLineageSummary = {
    upstreamSourceLineageSummary: clone(buildStrategyDraft?.trustLayerSummary?.sourceLayer?.sourceLineageSummary || null),
    ...buildReferencedSourceLineageSummary(consumedSourceRefs)
  };

  return {
    schemaVersion: "tad_os_dpf_candidate_compilation_intake_v1",
    sourceCompilationGateStatus: buildStrategyDraft?.compilationGate?.status || null,
    sourceQueueCounts: {
      candidateCompilationQueueCount: candidateCompilationQueue.length,
      deferredReviewQueueCount: deferredReviewQueue.length,
      blockedQueueCount: blockedQueue.length
    },
    approvalModeDistribution: summarizeDistribution(
      consumedSelections.map((item) => item.queueItem.approvalMode)
    ),
    targetPackAreaHintDistribution: summarizeDistribution(
      consumedSelections.map((item) => item.queueItem.targetPackAreaHint)
    ),
    consumedDecisionCount: consumedSelections.length,
    unresolvedQueueItemCount: unresolvedQueueItems.length,
    duplicateDecisionRefCount: duplicateDecisionRefs.length,
    duplicateCandidateRefCount: duplicateCandidateRefs.length,
    eligibleDecisionOutsideQueueCount: eligibleDecisionsOutsideQueue.length,
    unresolvedQueueItems,
    duplicateDecisionRefs: unique(duplicateDecisionRefs),
    duplicateCandidateRefs: unique(duplicateCandidateRefs),
    eligibleDecisionsOutsideQueue,
    sourceLineageSummary,
    queueIntegrityPassed: (
      unresolvedQueueItems.length === 0
      && duplicateDecisionRefs.length === 0
      && duplicateCandidateRefs.length === 0
      && eligibleDecisionsOutsideQueue.length === 0
    ),
    consumedSelections
  };
}

function assertCompilationIntakeIntegrity(intake = null) {
  if (!intake) {
    throw new Error("buildDpfPackPatchCandidate 缺少 candidateCompilationIntake。");
  }
  if (intake.duplicateDecisionRefCount > 0 || intake.duplicateCandidateRefCount > 0) {
    throw new Error("buildDpfPackPatchCandidate 检测到 PDE candidateCompilationQueue 存在重复引用。");
  }
  if (intake.unresolvedQueueItemCount > 0) {
    throw new Error("buildDpfPackPatchCandidate 无法把 PDE candidateCompilationQueue 完整映射到 candidateDecisions。");
  }
  if (intake.eligibleDecisionOutsideQueueCount > 0) {
    throw new Error("buildDpfPackPatchCandidate 检测到 PDE candidateDecisions 与 candidateCompilationQueue 不一致。");
  }
}

function buildCandidateChange(decision, queueItem = null) {
  const targetPackArea = decision.targetPackAreaHint || "reviewOnly";
  return {
    changeId: `chg_${sha256(`${decision.candidateId}\n${decision.pdeClass}\n${targetPackArea}`).slice(0, 18)}`,
    candidateId: decision.candidateId,
    sourceCandidateType: decision.candidateType || null,
    pdeClass: decision.pdeClass,
    ruleStrength: decision.ruleStrength || null,
    reviewLane: decision.reviewLane,
    dpfEligibility: decision.dpfEligibility,
    operationKind: decision.operationKind,
    targetPackArea,
    proposedPatchShape: buildProposedPatchShape(decision, targetPackArea),
    governanceResolution: clone(decision.governanceResolution || null),
    governanceDecisionTrace: clone(decision.governanceDecisionTrace || null),
    semanticAdvisory: clone(decision.semanticAdvisory || null),
    knowledgeObjectRefs: clone(decision.knowledgeObjectRefs || []),
    policyContextRefs: decision.policyContextRefs || [],
    sourceRefs: decision.sourceRefs || [],
    evidenceIds: decision.evidenceIds || [],
    sourceCompilationQueueRef: queueItem
      ? {
          decisionId: queueItem.decisionId || null,
          candidateId: queueItem.candidateId || null,
          approvalMode: queueItem.approvalMode || null,
          targetPackAreaHint: queueItem.targetPackAreaHint || null
        }
      : null,
    approvalStatus: decision.approvalStatus,
    canAffectPack: false,
    isExecutablePatch: false,
    reasons: unique(decision.reasons || [])
  };
}

function buildTargetPackAreaSuggestions(candidateChanges = []) {
  const grouped = new Map();

  for (const change of candidateChanges) {
    if (["reviewOnly", "rejected"].includes(change.targetPackArea)) {
      continue;
    }
    const current = grouped.get(change.targetPackArea) || {
      targetPackArea: change.targetPackArea,
      candidateCount: 0,
      changeIds: [],
      operationKinds: [],
      reason: `这些候选更接近 ${change.targetPackArea} 区域，但当前仍然只能作为候选变更。`
    };
    current.candidateCount += 1;
    current.changeIds.push(change.changeId);
    current.operationKinds.push(change.operationKind);
    grouped.set(change.targetPackArea, current);
  }

  return Array.from(grouped.values()).map((item) => ({
    ...item,
    changeIds: unique(item.changeIds),
    operationKinds: unique(item.operationKinds)
  }));
}

function buildPatchCandidateSummary(buildStrategyDraft, candidateChanges) {
  const byArea = {};
  const byOperation = {};
  let semanticAdvisoryChangeCount = 0;
  let knowledgeObjectLinkedChangeCount = 0;

  for (const change of candidateChanges) {
    byArea[change.targetPackArea] = (byArea[change.targetPackArea] || 0) + 1;
    byOperation[change.operationKind] = (byOperation[change.operationKind] || 0) + 1;
    if (change.semanticAdvisory) {
      semanticAdvisoryChangeCount += 1;
    }
    if (Array.isArray(change.knowledgeObjectRefs) && change.knowledgeObjectRefs.length > 0) {
      knowledgeObjectLinkedChangeCount += 1;
    }
  }

  return {
    totalGradedCandidates: buildStrategyDraft?.strategySummary?.totalReviewedCandidates
      || (buildStrategyDraft?.candidateDecisions || []).length,
    candidateCompilationQueueCount: buildStrategyDraft?.compilationStrategy?.candidateCompilationQueue?.length || 0,
    candidateChangeCount: candidateChanges.length,
    targetPackAreaDistribution: byArea,
    operationKindDistribution: byOperation,
    semanticAdvisoryChangeCount,
    knowledgeObjectLinkedChangeCount
  };
}

function buildPatchTrustLayerSummary(buildStrategyDraft = {}, patchCandidateSummary = {}, compilationIntake = null) {
  const upstreamSourceLayer = clone(buildStrategyDraft.trustLayerSummary?.sourceLayer || null);
  const upstreamSourceLineageSummary = clone(upstreamSourceLayer?.sourceLineageSummary || null);
  const stageReferencedSourceLineageSummary = clone(compilationIntake?.sourceLineageSummary || null);
  return {
    sourceLayer: {
      ...(upstreamSourceLayer || {}),
      sourceLineageSummary: {
        ...(upstreamSourceLineageSummary || {}),
        stage: "dpf_pack_patch_candidate",
        stageReferencedSourceLineageSummary
      }
    },
    knowledgeLayer: clone(buildStrategyDraft.trustLayerSummary?.knowledgeLayer || null),
    semanticLayer: clone(buildStrategyDraft.trustLayerSummary?.semanticLayer || null),
    governanceLayer: clone(buildStrategyDraft.trustLayerSummary?.governanceLayer || null),
    compilationLayer: {
      sourceCandidateCompilationQueueCount: compilationIntake?.sourceQueueCounts?.candidateCompilationQueueCount || 0,
      consumedDecisionCount: compilationIntake?.consumedDecisionCount || 0,
      intakeIntegrityPassed: compilationIntake?.queueIntegrityPassed === true,
      candidateChangeCount: patchCandidateSummary.candidateChangeCount || 0,
      referencedSourceCount: compilationIntake?.sourceLineageSummary?.referencedSourceCount || 0,
      referencedContainsRemoteSource: compilationIntake?.sourceLineageSummary?.referencedContainsRemoteSource === true,
      targetPackAreaSuggestionCount: 0,
      semanticAdvisoryChangeCount: patchCandidateSummary.semanticAdvisoryChangeCount || 0,
      knowledgeObjectLinkedChangeCount: patchCandidateSummary.knowledgeObjectLinkedChangeCount || 0
    }
  };
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_dpf_patch_candidate_only",
    canGeneratePackPatch: false,
    canAffectPack: false,
    requiresHumanApproval: true,
    runtimeTouched: false,
    forbiddenActions: [
      "不得生成正式 packPatch。",
      "不得生成 compiledPack。",
      "不得修改任何正式 Pack 文件。",
      "不得让任何 candidateChanges 自动生效。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      dpfCandidateVsPatch: "当前对象只是 DPF patch candidate，不是正式 Pack patch。",
      reviewRequirement: "所有候选变更都必须等待人工审批和后续 Evaluation。",
      runtimeBoundary: "当前对象不进入请求期主链，也不影响 PMA 或 TR。"
    }
  };
}

function buildDiagnostics(buildStrategyDraft, candidateChanges, sourceMode) {
  return {
    sourceMode,
    sourceBuildStrategySchemaVersion: buildStrategyDraft?.schemaVersion || null,
    candidateDecisionCount: (buildStrategyDraft?.candidateDecisions || []).length,
    sourceCandidateCompilationQueueCount: buildStrategyDraft?.compilationStrategy?.candidateCompilationQueue?.length || 0,
    sourceDeferredReviewQueueCount: buildStrategyDraft?.compilationStrategy?.deferredReviewQueue?.length || 0,
    sourceBlockedQueueCount: buildStrategyDraft?.compilationStrategy?.blockedQueue?.length || 0,
    candidateChangeCount: candidateChanges.length,
    sourceCompilationGateStatus: buildStrategyDraft?.compilationGate?.status || null,
    semanticAdvisoryChangeCount: candidateChanges.filter((item) => item.semanticAdvisory).length,
    knowledgeObjectLinkedChangeCount: candidateChanges.filter((item) => Array.isArray(item.knowledgeObjectRefs) && item.knowledgeObjectRefs.length > 0).length,
    runtimeTouched: false
  };
}

function buildSourceBuildStrategyRef(buildStrategyDraft = {}) {
  const sourceCompilationStrategy = buildStrategyDraft.compilationStrategy || {};
  return {
    schemaVersion: buildStrategyDraft.schemaVersion || null,
    generatedBy: buildStrategyDraft.generatedBy || null,
    generatedAt: buildStrategyDraft.generatedAt || null,
    strategySummary: buildStrategyDraft.strategySummary || null,
    compilationStrategySummary: {
      candidateCompilationQueueCount: sourceCompilationStrategy.candidateCompilationQueue?.length || 0,
      deferredReviewQueueCount: sourceCompilationStrategy.deferredReviewQueue?.length || 0,
      blockedQueueCount: sourceCompilationStrategy.blockedQueue?.length || 0,
      dpfConsumptionHints: clone(sourceCompilationStrategy.dpfConsumptionHints || null)
    },
    compilationGate: clone(buildStrategyDraft.compilationGate || null),
    policyContextSummary: buildStrategyDraft.policyContextSummary || null,
    candidateDecisionCount: (buildStrategyDraft.candidateDecisions || []).length,
    semanticAdvisoryCount: buildStrategyDraft.sourceSemanticGradingRef?.semanticAdvisoryCount || 0,
    sourceLineageSummary: clone(buildStrategyDraft?.trustLayerSummary?.sourceLayer?.sourceLineageSummary || null),
    trustLayerSummary: clone(buildStrategyDraft.trustLayerSummary || null)
  };
}

function buildPatchCompilationGate(buildStrategyDraft = {}, candidateChanges = [], patchCandidateSummary = {}, compilationIntake = null) {
  const sourceCompilationGate = buildStrategyDraft.compilationGate || null;
  const candidateChangeCount = patchCandidateSummary.candidateChangeCount || candidateChanges.length || 0;
  const boundaryReviewCount = candidateChanges.filter((item) => item.approvalStatus === "requires_boundary_review").length;
  const conflictReviewCount = candidateChanges.filter((item) => item.approvalStatus === "requires_conflict_review").length;
  const humanApprovalCount = candidateChanges.filter((item) => item.approvalStatus === "requires_human_approval").length;
  const evidenceReviewCount = candidateChanges.filter((item) => item.approvalStatus === "requires_evidence_review").length;
  const unresolvedQueueItemCount = compilationIntake?.unresolvedQueueItemCount || 0;
  const duplicateDecisionRefCount = compilationIntake?.duplicateDecisionRefCount || 0;
  const duplicateCandidateRefCount = compilationIntake?.duplicateCandidateRefCount || 0;
  const eligibleDecisionOutsideQueueCount = compilationIntake?.eligibleDecisionOutsideQueueCount || 0;

  let status = "blocked_no_candidate_changes";
  let ready = false;
  let reason = "当前没有可进入 Blueprint 编译的 candidate changes。";
  let nextStage = "dpf_patch_review";

  if (
    unresolvedQueueItemCount > 0
    || duplicateDecisionRefCount > 0
    || duplicateCandidateRefCount > 0
    || eligibleDecisionOutsideQueueCount > 0
  ) {
    status = "blocked_by_source_queue_integrity";
    reason = "PDE -> DPF 的 candidate compilation queue 与决议对象不一致，当前不能继续编译。";
    nextStage = "pde_build_strategy_draft";
  } else if (candidateChangeCount > 0) {
    status = "ready_for_blueprint_compilation";
    ready = true;
    reason = "当前已形成 candidate changes，可以继续进入 Blueprint 编译。";
    nextStage = "dpa_pack_blueprint_candidate";
  } else if (sourceCompilationGate?.status) {
    status = sourceCompilationGate.status;
    reason = sourceCompilationGate.reason || reason;
    nextStage = sourceCompilationGate.nextStage || nextStage;
  }

  return {
    status,
    ready,
    reason,
    nextStage,
    proceedCondition: ready
      ? "可以进入 Blueprint 编译，但所有 candidate changes 仍然保持不可执行且必须继续人工审批。"
      : "必须先形成可进入 candidate change 的候选，或回到 PDE 继续处理 deferred / blocked 决议。",
    sourceCompilationGate: clone(sourceCompilationGate),
    reviewReadiness: {
      candidateChangeCount,
      evidenceReviewCount,
      boundaryReviewCount,
      conflictReviewCount,
      humanApprovalCount,
      unresolvedQueueItemCount,
      queueIntegrityPassed: compilationIntake?.queueIntegrityPassed === true,
      canAutoAdvanceToBlueprintCompilation: false
    },
    blockingReasons: unique([
      unresolvedQueueItemCount > 0 ? `存在 ${unresolvedQueueItemCount} 条 PDE queue 项无法映射到 DPF 决议输入。` : null,
      duplicateDecisionRefCount > 0 ? `PDE queue 中存在 ${duplicateDecisionRefCount} 个重复 decision 引用。` : null,
      duplicateCandidateRefCount > 0 ? `PDE queue 中存在 ${duplicateCandidateRefCount} 个重复 candidate 引用。` : null,
      eligibleDecisionOutsideQueueCount > 0 ? `存在 ${eligibleDecisionOutsideQueueCount} 条可编译决议没有进入 PDE candidate compilation queue。` : null,
      candidateChangeCount === 0 ? "当前 candidate changes 为空。" : null,
      evidenceReviewCount > 0 ? `仍有 ${evidenceReviewCount} 条候选变更需要补证据复核。` : null,
      boundaryReviewCount > 0 ? `仍有 ${boundaryReviewCount} 条候选变更需要边界复核。` : null,
      conflictReviewCount > 0 ? `仍有 ${conflictReviewCount} 条候选变更需要冲突复核。` : null,
      humanApprovalCount > 0 ? `仍有 ${humanApprovalCount} 条候选变更需要人工审批。` : null
    ])
  };
}

function buildDpfPackPatchCandidate({
  buildStrategyDraft,
  generatedAt = new Date().toISOString(),
  outputDir = null,
  sourceMode = "build_strategy_draft"
}) {
  if (!buildStrategyDraft || buildStrategyDraft.schemaVersion !== "pde_build_strategy_draft_v1") {
    throw new Error("buildDpfPackPatchCandidate 需要有效的 pde_build_strategy_draft_v1 输入。");
  }

  const compilationIntake = buildCandidateCompilationIntake(buildStrategyDraft);
  assertCompilationIntakeIntegrity(compilationIntake);
  const candidateChanges = compilationIntake.consumedSelections
    .map((item) => buildCandidateChange(item.decision, item.queueItem));
  const targetPackAreaSuggestions = buildTargetPackAreaSuggestions(candidateChanges);
  const patchCandidateSummary = buildPatchCandidateSummary(buildStrategyDraft, candidateChanges);
  const patchCompilationGate = buildPatchCompilationGate(
    buildStrategyDraft,
    candidateChanges,
    patchCandidateSummary,
    compilationIntake
  );
  const diagnostics = buildDiagnostics(
    buildStrategyDraft,
    candidateChanges,
    sourceMode
  );

  const patchCandidate = {
    schemaVersion: "dpf_pack_patch_candidate_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourceBuildStrategyRef: buildSourceBuildStrategyRef(buildStrategyDraft),
    candidateCompilationIntake: compilationIntake,
    patchCandidateSummary,
    patchCompilationGate,
    trustLayerSummary: buildPatchTrustLayerSummary(buildStrategyDraft, patchCandidateSummary, compilationIntake),
    candidateChanges,
    targetPackAreaSuggestions,
    trustSnapshot: buildPatchCandidateTrustSnapshot({
      patchCandidateSummary,
      targetPackAreaSuggestions,
      candidateChanges,
      patchCompilationGate
    }),
    safetyBoundary: buildSafetyBoundary(),
    diagnostics
  };

  patchCandidate.trustLayerSummary.compilationLayer.targetPackAreaSuggestionCount = targetPackAreaSuggestions.length;

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "dpf-pack-patch-candidate.json"), patchCandidate);
  }

  return {
    patchCandidate,
    patchCandidateSummary,
    candidateChanges,
    targetPackAreaSuggestions,
    diagnostics
  };
}

module.exports = {
  buildDpfPackPatchCandidate
};
