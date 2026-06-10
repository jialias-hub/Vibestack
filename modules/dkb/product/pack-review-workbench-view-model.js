"use strict";

const path = require("node:path");

const { buildBoundaryAnswers } = require("./pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");

const ACTION_GROUP_DEFS = [
  {
    groupId: "approval_required",
    label: "人工审批",
    tone: "warning",
    description: "这些候选已经形成待审变更，但仍然只能进入人工审批。",
    primaryAction: "查看待审批候选"
  },
  {
    groupId: "evidence_required",
    label: "补充证据",
    tone: "warning",
    description: "这些候选还缺关键证据，需要补齐后再继续复核。",
    primaryAction: "查看待补证据候选"
  },
  {
    groupId: "boundary_required",
    label: "澄清边界",
    tone: "warning",
    description: "这些候选的适用边界还不够清楚，需要先澄清边界。",
    primaryAction: "查看待澄清边界候选"
  },
  {
    groupId: "conflict_required",
    label: "冲突复核",
    tone: "danger",
    description: "这些候选存在冲突提示，需要先完成人工冲突复核。",
    primaryAction: "查看冲突候选"
  },
  {
    groupId: "blocked_release",
    label: "阻断项",
    tone: "danger",
    description: "这些候选当前明确阻断发布候选阶段，必须先处理。",
    primaryAction: "查看阻断项"
  },
  {
    groupId: "evaluation_required",
    label: "验证计划",
    tone: "neutral",
    description: "这些是发布前必须准备的验证计划，还不是运行期执行。",
    primaryAction: "查看验证计划"
  }
];

const PRIORITY_ORDER = [
  "blocked_release",
  "conflict_required",
  "boundary_required",
  "evidence_required",
  "approval_required",
  "evaluation_required"
];

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function shortenText(value, maxLength = 120) {
  const text = normalizeText(value);
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}…`;
}

function buildHeadline(reviewEvaluation) {
  const reviewDecision = reviewEvaluation.reviewDecision || {};
  const blockedCount = reviewEvaluation.blockedReleaseItems?.length || 0;
  const deferredCount = (reviewEvaluation.evidenceReviewItems?.length || 0)
    + (reviewEvaluation.boundaryReviewItems?.length || 0)
    + (reviewEvaluation.conflictReviewItems?.length || 0);
  const approvalCount = reviewEvaluation.approvalQueue?.length || 0;

  if (reviewDecision.status === "blocked") {
    return {
      title: "当前不能发布 Pack",
      statusLabel: "阻断中",
      tone: "danger",
      summary: blockedCount > 0
        ? `当前有 ${blockedCount} 个阻断项，必须先处理后才能继续进入发布候选前复核。`
        : "当前存在阻断项，不能继续进入发布候选前复核。",
      primaryNextAction: "先处理阻断项，再重新检查待复核候选。",
      canPublish: false
    };
  }

  return {
    title: "当前不能发布 Pack",
    statusLabel: "待人工复核",
    tone: "warning",
    summary: deferredCount > 0
      ? `当前仍有 ${deferredCount} 个待补证据、边界或冲突项，处理完成后再继续人工复核。`
      : approvalCount > 0
        ? `当前有 ${approvalCount} 个候选待人工审批，审批前仍不能发布。`
        : "当前还处于发布前复核阶段，仍不能发布 Pack。",
    primaryNextAction: deferredCount > 0
      ? "先处理待补证据、边界和冲突项。"
      : approvalCount > 0
        ? "先完成人工审批，再确认验证计划。"
        : "先检查审查结果和验证计划。",
    canPublish: false
  };
}

function buildActionGroups(reviewEvaluation) {
  const counts = {
    approval_required: reviewEvaluation.approvalQueue?.length || 0,
    evidence_required: reviewEvaluation.evidenceReviewItems?.length || 0,
    boundary_required: reviewEvaluation.boundaryReviewItems?.length || 0,
    conflict_required: reviewEvaluation.conflictReviewItems?.length || 0,
    blocked_release: reviewEvaluation.blockedReleaseItems?.length || 0,
    evaluation_required: reviewEvaluation.evaluationSamples?.length || 0
  };

  return ACTION_GROUP_DEFS.map((group) => ({
    groupId: group.groupId,
    label: group.label,
    count: counts[group.groupId] || 0,
    tone: group.tone,
    description: group.description,
    primaryAction: group.primaryAction
  }));
}

function getTargetPackAreaLabel(targetPackArea) {
  switch (targetPackArea) {
    case "knowledgeBaseFacts":
      return "知识事实";
    case "businessRules":
      return "业务规则";
    case "actionObligations":
      return "动作义务";
    case "constraints":
      return "约束条件";
    case "promptHints":
      return "提示建议";
    case "validationHints":
      return "校验提示";
    case "rejected":
      return "拒绝进入 Pack";
    default:
      return "待复核候选";
  }
}

function buildSourceDigest(sourceRefs = []) {
  if (!Array.isArray(sourceRefs) || sourceRefs.length === 0) {
    return "已保留候选来源登记，但当前没有可展示的来源摘要。";
  }
  const sourceCount = unique(sourceRefs.map((item) => item.sourceId)).length;
  const chunkCount = unique(sourceRefs.map((item) => item.chunkId)).length;
  return `涉及 ${sourceCount} 份来源、${chunkCount} 个片段，来源追溯已保留。`;
}

function buildEvidenceDigest(evidenceIds = []) {
  const count = Array.isArray(evidenceIds) ? evidenceIds.length : 0;
  if (count === 0) {
    return "当前没有结构化证据编号，需要人工补证据。";
  }
  return `当前关联 ${count} 条结构化证据引用。`;
}

function buildSemanticHint(semanticAdvisoryDigest = null) {
  if (!semanticAdvisoryDigest || typeof semanticAdvisoryDigest !== "object") {
    return null;
  }
  const statuses = [
    semanticAdvisoryDigest.suggestedPdeClass ? `建议分类：${semanticAdvisoryDigest.suggestedPdeClass}` : null,
    semanticAdvisoryDigest.suggestedScopeStatus ? `范围：${semanticAdvisoryDigest.suggestedScopeStatus}` : null,
    semanticAdvisoryDigest.suggestedConflictStatus ? `冲突：${semanticAdvisoryDigest.suggestedConflictStatus}` : null,
    semanticAdvisoryDigest.suggestedEvidenceStatus ? `证据：${semanticAdvisoryDigest.suggestedEvidenceStatus}` : null
  ].filter(Boolean);
  const reviewHints = Array.isArray(semanticAdvisoryDigest.reviewHints) ? semanticAdvisoryDigest.reviewHints : [];
  return {
    summary: shortenText(semanticAdvisoryDigest.reason || "当前候选存在结构化审查建议。", 96),
    confidence: semanticAdvisoryDigest.confidence ?? null,
    statusDigest: statuses,
    reviewHints: reviewHints.slice(0, 3)
  };
}

function buildSectionItem(item, options = {}) {
  const targetLabel = getTargetPackAreaLabel(options.targetPackArea || item.targetPackArea);
  const reason = shortenText(item.reason || item.reasons?.[0] || "当前候选需要继续复核。");
  return {
    itemId: item.queueItemId || item.deferredItemId || item.blockedItemId || item.changeId || item.candidateId,
    title: `${targetLabel}候选 ${item.candidateId}：${options.titleSuffix}`,
    statusLabel: options.statusLabel,
    reason,
    requiredAction: item.requiredAction || options.requiredAction,
    sourceDigest: buildSourceDigest(item.sourceRefs || []),
    evidenceDigest: buildEvidenceDigest(item.evidenceIds || []),
    semanticHint: buildSemanticHint(item.semanticAdvisoryDigest || null),
    canAffectPack: false
  };
}

function buildReviewSections(reviewEvaluation) {
  return [
    {
      sectionId: "approval_required",
      title: "人工审批",
      tone: "warning",
      items: (reviewEvaluation.approvalQueue || []).map((item) => buildSectionItem(item, {
        statusLabel: "待人工审批",
        titleSuffix: "需要人工审批",
        requiredAction: "人工审批候选变更，不得自动生效。"
      }))
    },
    {
      sectionId: "evidence_required",
      title: "补充证据",
      tone: "warning",
      items: (reviewEvaluation.evidenceReviewItems || []).map((item) => buildSectionItem(item, {
        statusLabel: "待补证据",
        titleSuffix: "需要补充证据",
        requiredAction: "补充更高优先级证据后再复核。"
      }))
    },
    {
      sectionId: "boundary_required",
      title: "澄清边界",
      tone: "warning",
      items: (reviewEvaluation.boundaryReviewItems || []).map((item) => buildSectionItem(item, {
        statusLabel: "待澄清边界",
        titleSuffix: "需要澄清边界",
        requiredAction: "先澄清适用范围和边界，再继续审查。"
      }))
    },
    {
      sectionId: "conflict_required",
      title: "冲突复核",
      tone: "danger",
      items: (reviewEvaluation.conflictReviewItems || []).map((item) => buildSectionItem(item, {
        statusLabel: "待冲突复核",
        titleSuffix: "需要冲突复核",
        requiredAction: "先做人工作冲突复核，再决定是否继续推进。"
      }))
    },
    {
      sectionId: "blocked_release",
      title: "阻断项",
      tone: "danger",
      items: (reviewEvaluation.blockedReleaseItems || []).map((item) => buildSectionItem(item, {
        targetPackArea: "rejected",
        statusLabel: "阻断发布",
        titleSuffix: "阻断发布候选阶段",
        requiredAction: "先处理阻断项，再考虑是否重新进入候选审查。"
      }))
    }
  ];
}

function buildPriorityQueue(actionGroups, reviewSections) {
  const sectionMap = new Map(reviewSections.map((section) => [section.sectionId, section]));
  const groupMap = new Map(actionGroups.map((group) => [group.groupId, group]));
  const queue = [];

  for (const groupId of PRIORITY_ORDER) {
    const group = groupMap.get(groupId);
    if (!group || group.count <= 0) {
      continue;
    }
    if (groupId === "evaluation_required") {
      queue.push({
        itemId: "priority_evaluation_required",
        title: "准备发布前验证计划",
        tone: group.tone,
        summary: "当前已有候选需要发布前验证计划，但这仍然不是运行期执行。",
        targetGroup: groupId
      });
      continue;
    }

    const firstItem = sectionMap.get(groupId)?.items?.[0];
    if (!firstItem) {
      continue;
    }
    queue.push({
      itemId: `priority_${firstItem.itemId}`,
      title: firstItem.title,
      tone: group.tone,
      summary: firstItem.reason,
      targetGroup: groupId
    });
  }

  return queue;
}

function buildPublishReadinessCard(reviewEvaluation) {
  const publishReadiness = reviewEvaluation.publishReadiness || {};
  const reviewDecision = reviewEvaluation.reviewDecision || {};
  const blockingReasons = unique([
    ...(reviewDecision.reasons || []),
    ...(reviewEvaluation.riskAssessment?.riskLevel === "high" ? reviewEvaluation.riskAssessment.reasons || [] : [])
  ]);

  const requiredNextActions = unique([
    ...(reviewEvaluation.blockedReleaseItems || []).map((item) => item.requiredAction),
    ...(reviewEvaluation.evidenceReviewItems || []).map((item) => item.requiredAction),
    ...(reviewEvaluation.boundaryReviewItems || []).map((item) => item.requiredAction),
    ...(reviewEvaluation.conflictReviewItems || []).map((item) => item.requiredAction),
    ...(reviewEvaluation.approvalQueue || []).map((item) => item.requiredAction)
  ]);

  return {
    title: "发布准备度",
    canPublish: false,
    canEnterPublishCandidate: false,
    summary: publishReadiness.reason || "当前仍处于建包期复核阶段，不能进入发布。",
    blockingReasons,
    requiredNextActions
  };
}

function buildEvaluationPlanCard(reviewEvaluation) {
  const samples = (reviewEvaluation.evaluationSamples || []).map((item) => ({
    sampleId: item.sampleId,
    targetPackAreaLabel: getTargetPackAreaLabel(item.targetPackArea),
    validationGoal: item.validationGoal,
    candidateCount: (item.candidateIds || []).length,
    requiredBeforePublish: item.requiredBeforePublish === true
  }));

  return {
    title: "发布前验证计划",
    sampleCount: samples.length,
    samples
  };
}

function buildRiskCard(reviewEvaluation) {
  const riskAssessment = reviewEvaluation.riskAssessment || {};
  const riskLevel = riskAssessment.riskLevel || "medium";
  return {
    title: "风险提示",
    riskLevel,
    tone: riskLevel === "high" ? "danger" : riskLevel === "medium" ? "warning" : "neutral",
    summary: riskLevel === "high"
      ? "当前存在高风险候选，必须先完成人工复核。"
      : riskLevel === "medium"
        ? "当前仍有中风险候选，需要先处理复核事项。"
        : "当前风险相对可控，但仍然不能自动发布。",
    reasons: unique(riskAssessment.reasons || [])
  };
}

function formatAuthorityDistribution(distribution = {}) {
  if (!distribution || typeof distribution !== "object" || Array.isArray(distribution)) {
    return "";
  }
  const parts = Object.entries(distribution)
    .filter(([, count]) => Number.isFinite(count) && count > 0)
    .map(([level, count]) => `${level} 级 ${count} 份`);
  return parts.join("、");
}

function buildTrustLayerSummaryText(layerId, layer = {}) {
  switch (layerId) {
    case "sourceLayer": {
      const documentCount = Number(layer.sourceDocumentCount || 0);
      const chunkCount = Number(layer.chunkCount || 0);
      const authorityDistribution = formatAuthorityDistribution(layer.authorityLevelDistribution);
      return documentCount > 0
        ? `已纳入 ${documentCount} 份来源、${chunkCount} 个片段${authorityDistribution ? `，其中 ${authorityDistribution}` : ""}。`
        : "当前还没有可确认的来源层计数。";
    }
    case "knowledgeLayer": {
      const linkedCandidateCount = Number(layer.linkedCandidateCount || 0);
      const linkedKnowledgeObjectRefCount = Number(layer.linkedKnowledgeObjectRefCount || 0);
      return linkedCandidateCount > 0
        ? `已有 ${linkedCandidateCount} 条候选与 ${linkedKnowledgeObjectRefCount} 个知识对象引用建立关系。`
        : "当前还没有形成明确的知识对象关联。";
    }
    case "semanticLayer": {
      const gradedCandidateCount = Number(layer.gradedCandidateCount || 0);
      const semanticAdvisoryCount = Number(layer.semanticAdvisoryCount || 0);
      const deferredReviewCount = Number(layer.deferredReviewCount || 0);
      return `已分级 ${gradedCandidateCount} 条候选，其中 ${semanticAdvisoryCount} 条带结构化审查建议，${deferredReviewCount} 条仍待继续复核。`;
    }
    case "governanceLayer": {
      const policyContextCount = Number(layer.policyContextCount || 0);
      const governedDecisionCount = Number(layer.governedDecisionCount || 0);
      const humanDecisionCandidateCount = Number(layer.humanDecisionCandidateCount || 0);
      const blockedDecisionCount = Number(layer.blockedDecisionCount || 0);
      return `当前挂接 ${policyContextCount} 条治理上下文，已形成 ${governedDecisionCount} 条治理决议，其中 ${humanDecisionCandidateCount} 条仍需人工裁决，${blockedDecisionCount} 条处于阻断状态。`;
    }
    case "compilationLayer": {
      const candidateChangeCount = Number(layer.candidateChangeCount || 0);
      const compilationGateStatus = normalizeText(layer.compilationGateStatus) || null;
      const finalSynthesisStatus = normalizeText(layer.finalSynthesisStatus) || null;
      if (finalSynthesisStatus) {
        return `当前 Bundle 已整理 ${candidateChangeCount} 条候选变更，最终综合状态为 ${finalSynthesisStatus}。`;
      }
      if (compilationGateStatus) {
        return `当前 Blueprint 已整理 ${candidateChangeCount} 条候选变更，编译门状态为 ${compilationGateStatus}。`;
      }
      return `当前 DPF 候选编译层已整理 ${candidateChangeCount} 条候选变更。`;
    }
    default:
      return "当前层已经保留结构化摘要。";
  }
}

function buildTrustLayerCard(reviewEvaluation) {
  const trustLayerSummary = reviewEvaluation.sourcePatchCandidateRef?.trustLayerSummary || null;
  if (!trustLayerSummary || typeof trustLayerSummary !== "object") {
    return null;
  }

  const layerDefs = [
    ["sourceLayer", "来源层"],
    ["knowledgeLayer", "知识层"],
    ["semanticLayer", "语义层"],
    ["governanceLayer", "治理层"],
    ["compilationLayer", "候选编译层"]
  ];

  const layers = layerDefs.map(([layerId, label]) => ({
    layerId,
    label,
    summary: buildTrustLayerSummaryText(layerId, trustLayerSummary[layerId] || {})
  }));

  const sourceDocumentCount = Number(trustLayerSummary.sourceLayer?.sourceDocumentCount || 0);
  const linkedCandidateCount = Number(trustLayerSummary.knowledgeLayer?.linkedCandidateCount || 0);
  const semanticAdvisoryCount = Number(trustLayerSummary.semanticLayer?.semanticAdvisoryCount || 0);
  const policyContextCount = Number(trustLayerSummary.governanceLayer?.policyContextCount || 0);
  const candidateChangeCount = Number(trustLayerSummary.compilationLayer?.candidateChangeCount || 0);
  const blockedDecisionCount = Number(trustLayerSummary.governanceLayer?.blockedDecisionCount || 0);
  const humanDecisionCandidateCount = Number(trustLayerSummary.governanceLayer?.humanDecisionCandidateCount || 0);

  let dominantRisk = "当前仍处于建包期候选审查阶段。";
  if (blockedDecisionCount > 0) {
    dominantRisk = `治理层还有 ${blockedDecisionCount} 条阻断决议，当前不能继续放大候选范围。`;
  } else if (humanDecisionCandidateCount > 0) {
    dominantRisk = `治理层还有 ${humanDecisionCandidateCount} 条候选需要人工裁决，当前不能直接自动推进。`;
  }

  return {
    title: "可信裁定结构",
    summary: `当前审查结论建立在 ${sourceDocumentCount} 份来源、${linkedCandidateCount} 条知识关联、${semanticAdvisoryCount} 条结构化建议、${policyContextCount} 条治理上下文和 ${candidateChangeCount} 条候选变更之上。`,
    dominantRisk,
    layers,
    canAffectPack: false
  };
}

function buildDraftContractEvolutionCard() {
  return {
    title: "Pack 草案合同演进",
    summary: "Review 工作台只展示可审查的草案段落，不能直接发布，也不能直接写入正式 Pack。",
    supportedDraftSections: [
      "ruleDraft",
      "audienceProfileOverrides",
      "expressionPolicyDraft",
      "dynamicFactRequirementsDraft",
      "contextualContentDraft",
      "deliveryProfileDraft"
    ],
    safetyBoundary: {
      canAffectPack: false,
      requiresHumanReview: true,
      canWritePackFile: false,
      canPublish: false,
      emitsPatchArtifact: false,
      emitsCompiledArtifact: false
    }
  };
}

function buildTechnicalDiagnostics(reviewEvaluation) {
  const semanticTraceIndex = [
    ...(reviewEvaluation.approvalQueue || []),
    ...(reviewEvaluation.evidenceReviewItems || []),
    ...(reviewEvaluation.boundaryReviewItems || []),
    ...(reviewEvaluation.conflictReviewItems || []),
    ...(reviewEvaluation.blockedReleaseItems || [])
  ]
    .filter((item) => item.semanticAdvisoryDigest)
    .map((item) => ({
      itemId: item.queueItemId || item.changeId || item.decisionId || item.candidateId,
      candidateId: item.candidateId || null,
      reason: item.semanticAdvisoryDigest.reason || null,
      confidence: item.semanticAdvisoryDigest.confidence ?? null,
      suggestedPdeClass: item.semanticAdvisoryDigest.suggestedPdeClass || null,
      suggestedScopeStatus: item.semanticAdvisoryDigest.suggestedScopeStatus || null,
      suggestedConflictStatus: item.semanticAdvisoryDigest.suggestedConflictStatus || null,
      suggestedEvidenceStatus: item.semanticAdvisoryDigest.suggestedEvidenceStatus || null
    }));
  return {
    collapsedByDefault: true,
    schemaVersion: "pack_review_workbench_view_model_v1",
    sourceSchemaVersion: reviewEvaluation.schemaVersion || null,
    diagnostics: reviewEvaluation.diagnostics || {},
    rawFieldHints: {
      reviewDecisionStatus: reviewEvaluation.reviewDecision?.status || null,
      sourceMode: reviewEvaluation.diagnostics?.sourceMode || null,
      queueCounts: {
        approval: reviewEvaluation.approvalQueue?.length || 0,
        evidence: reviewEvaluation.evidenceReviewItems?.length || 0,
        boundary: reviewEvaluation.boundaryReviewItems?.length || 0,
        conflict: reviewEvaluation.conflictReviewItems?.length || 0,
        blocked: reviewEvaluation.blockedReleaseItems?.length || 0
      },
      semanticAdvisorySummary: reviewEvaluation.semanticAdvisorySummary || null,
      semanticTraceIndex,
      boundary: {
        excludedLayers: ["PMA", "TR", "School Pack runtime"],
        runtimeTouched: false,
        answers: {
          ...buildBoundaryAnswers(),
          viewModelBoundary: "BT-005 只输出建包期展示合同，不输出运行期字段。",
          llmBoundary: "本轮未接入 LLM 决策，展示文案全部来自确定性审查结果。"
        }
      }
    }
  };
}

function buildPackReviewWorkbenchViewModel({
  reviewEvaluation,
  generatedAt = new Date().toISOString(),
  outputDir = null,
  sourceMode = "review_evaluation"
}) {
  if (!reviewEvaluation || reviewEvaluation.schemaVersion !== "pack_review_evaluation_v1") {
    throw new Error("buildPackReviewWorkbenchViewModel 需要有效的 pack_review_evaluation_v1 输入。");
  }

  const headline = buildHeadline(reviewEvaluation);
  const actionGroups = buildActionGroups(reviewEvaluation);
  const reviewSections = buildReviewSections(reviewEvaluation);
  const priorityQueue = buildPriorityQueue(actionGroups, reviewSections);
  const publishReadinessCard = buildPublishReadinessCard(reviewEvaluation);
  const evaluationPlanCard = buildEvaluationPlanCard(reviewEvaluation);
  const riskCard = buildRiskCard(reviewEvaluation);
  const trustLayerCard = buildTrustLayerCard(reviewEvaluation);
  const draftContractEvolutionCard = buildDraftContractEvolutionCard();
  const technicalDiagnostics = buildTechnicalDiagnostics(reviewEvaluation);

  const viewModel = {
    schemaVersion: "pack_review_workbench_view_model_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourceReviewEvaluationRef: {
      schemaVersion: reviewEvaluation.schemaVersion || null,
      generatedBy: reviewEvaluation.generatedBy || null,
      generatedAt: reviewEvaluation.generatedAt || null,
      reviewSummary: reviewEvaluation.reviewSummary || null,
      sourceMode
    },
    headline,
    actionGroups,
    priorityQueue,
    reviewSections,
    publishReadinessCard,
    evaluationPlanCard,
    riskCard,
    trustLayerCard,
    draftContractEvolutionCard,
    technicalDiagnostics
  };

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "pack-review-workbench-view-model.json"), viewModel);
  }

  return {
    viewModel,
    headline,
    actionGroups,
    priorityQueue,
    reviewSections,
    publishReadinessCard,
    evaluationPlanCard,
    riskCard,
    trustLayerCard,
    draftContractEvolutionCard,
    technicalDiagnostics
  };
}

module.exports = {
  buildPackReviewWorkbenchViewModel
};
