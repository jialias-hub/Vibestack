"use strict";

const CONTEXT_ASSEMBLY_POLICY_VERSION = "tad_os_context_assembly_policy_v1";

const EVIDENCE_WRITEBACK_MODE_CONFIGS = Object.freeze({
  default: Object.freeze({
    sampleQueueLimit: 12,
    sampleWritebackLimit: 8,
    recommendedSourceLimit: 6,
    verificationStepLimit: 6,
    dkbWritebackPlanLimit: 6,
    externalRecentItemLimit: 6
  }),
  focused: Object.freeze({
    sampleQueueLimit: 2,
    sampleWritebackLimit: 2,
    recommendedSourceLimit: 2,
    verificationStepLimit: 2,
    dkbWritebackPlanLimit: 2,
    externalRecentItemLimit: 2
  }),
  resolve_compact: Object.freeze({
    sampleQueueLimit: 1,
    sampleWritebackLimit: 0,
    recommendedSourceLimit: 1,
    verificationStepLimit: 0,
    dkbWritebackPlanLimit: 0,
    externalRecentItemLimit: 1
  }),
  pack_summary: Object.freeze({
    sampleQueueLimit: 3,
    sampleWritebackLimit: 3,
    recommendedSourceLimit: 6,
    verificationStepLimit: 6,
    dkbWritebackPlanLimit: 6,
    externalRecentItemLimit: 6
  }),
  conflict_review: Object.freeze({
    sampleQueueLimit: 0,
    sampleWritebackLimit: 0,
    recommendedSourceLimit: 2,
    verificationStepLimit: 0,
    dkbWritebackPlanLimit: 0,
    externalRecentItemLimit: 0
  })
});

const AGENT_TASK_WINDOW_MODE_CONFIGS = Object.freeze({
  full: Object.freeze({
    summaryOnlyStage: false,
    batchItemLimit: 12,
    queryHintLimit: 3,
    expectedEvidenceLimit: 3,
    includeQueueResearchCounts: true,
    includeFineGrainedScores: true,
    statementMaxLength: 100,
    reasonMaxLength: 100
  }),
  summary_only: Object.freeze({
    summaryOnlyStage: true,
    batchItemLimit: 4,
    queryHintLimit: 1,
    expectedEvidenceLimit: 1,
    includeQueueResearchCounts: false,
    includeFineGrainedScores: false,
    statementMaxLength: 56,
    reasonMaxLength: 48,
    includeRoleDistribution: false,
    includeDispatchRoleSet: false,
    includeBatchItemSourceRefs: false,
    includeBatchItemAutomationFields: false,
    includeBatchItemLineageFields: false
  }),
  summary_compact: Object.freeze({
    summaryOnlyStage: true,
    batchItemLimit: 3,
    queryHintLimit: 0,
    expectedEvidenceLimit: 0,
    includeQueueResearchCounts: false,
    includeFineGrainedScores: false,
    statementMaxLength: 40,
    reasonMaxLength: 36,
    includeRoleDistribution: false,
    includeDispatchRoleSet: false,
    includeBatchItemSourceRefs: false,
    includeBatchItemAutomationFields: false,
    includeBatchItemLineageFields: false
  })
});

const STAGE_RESULTS_MODE_BUILDERS = Object.freeze({
  default: buildDefaultStageResultsDigest,
  evidence: buildEvidenceStageResultsDigest,
  conflict_review: buildConflictReviewStageResultsDigest,
  pack_synthesize: buildPackSynthesizeStageResultsDigest,
  cross_review: buildCrossReviewStageResultsDigest
});

const TRUST_CONTEXT_MODE_BUILDERS = Object.freeze({
  full: buildFullTrustContextDigest,
  current_only: buildCurrentOnlyTrustContextDigest
});

const CONTEXT_ASSEMBLY_POLICIES = Object.freeze({
  default: createPolicy({
    policyId: "default",
    governanceFeedbackMaxItems: 4,
    evidenceWritebackMode: "default",
    stageResultsMode: "default",
    trustContextMode: "full",
    agentTaskWindowMode: "full",
    dropFields: [],
    separateGovernanceFeedbackSection: true,
    historyCarryMode: "full"
  }),
  evidence_collect: createPolicy({
    policyId: "evidence_collect",
    governanceFeedbackMaxItems: 2,
    evidenceWritebackMode: "focused",
    stageResultsMode: "evidence",
    trustContextMode: "current_only",
    agentTaskWindowMode: "summary_only",
    dropFields: [
      "pdeInputContract",
      "policyContext",
      "governanceReview",
      "orchestration",
      "externalResearch",
      "workbenchIntent",
      "businessGoalResolution",
      "businessConstraintsResolution",
      "reviewFocusResolution",
      "nextActionBiasResolution",
      "sourceRoot",
      "topK"
    ],
    separateGovernanceFeedbackSection: true,
    historyCarryMode: "focused"
  }),
  evidence_resolve: createPolicy({
    policyId: "evidence_resolve",
    governanceFeedbackMaxItems: 2,
    evidenceWritebackMode: "resolve_compact",
    stageResultsMode: "evidence",
    trustContextMode: "current_only",
    agentTaskWindowMode: "summary_compact",
    dropFields: [
      "pdeInputContract",
      "policyContext",
      "governanceReview",
      "orchestration",
      "externalResearch",
      "workbenchIntent",
      "businessGoalResolution",
      "businessConstraintsResolution",
      "reviewFocusResolution",
      "nextActionBiasResolution",
      "sourceRoot",
      "topK"
    ],
    separateGovernanceFeedbackSection: true,
    includeAgentTaskBus: false,
    historyCarryMode: "focused"
  }),
  conflict_review: createPolicy({
    policyId: "conflict_review",
    governanceFeedbackMaxItems: 1,
    evidenceWritebackMode: "conflict_review",
    stageResultsMode: "conflict_review",
    trustContextMode: "current_only",
    agentTaskWindowMode: "summary_only",
    dropFields: [
      "pdeInputContract",
      "policyContext",
      "governanceReview",
      "workbenchIntent",
      "businessGoalResolution",
      "businessConstraintsResolution",
      "reviewFocusResolution",
      "nextActionBiasResolution",
      "sourceRoot",
      "topK"
    ],
    separateGovernanceFeedbackSection: false,
    historyCarryMode: "decision_only"
  }),
  pack_synthesize: createPolicy({
    policyId: "pack_synthesize",
    governanceFeedbackMaxItems: 3,
    evidenceWritebackMode: "pack_summary",
    stageResultsMode: "pack_synthesize",
    trustContextMode: "current_only",
    agentTaskWindowMode: "full",
    dropFields: [],
    separateGovernanceFeedbackSection: true,
    historyCarryMode: "summary_only"
  }),
  cross_review: createPolicy({
    policyId: "cross_review",
    governanceFeedbackMaxItems: 3,
    evidenceWritebackMode: "pack_summary",
    stageResultsMode: "cross_review",
    trustContextMode: "current_only",
    agentTaskWindowMode: "summary_only",
    dropFields: [
      "pdeInputContract",
      "policyContext",
      "orchestration",
      "externalResearch",
      "workbenchIntent",
      "businessGoalResolution",
      "businessConstraintsResolution",
      "reviewFocusResolution",
      "nextActionBiasResolution",
      "sourceRoot",
      "topK"
    ],
    separateGovernanceFeedbackSection: true,
    historyCarryMode: "summary_only"
  })
});

function createPolicy(config) {
  const governanceFeedbackMaxItems = Number.isFinite(Number(config.governanceFeedbackMaxItems))
    ? Number(config.governanceFeedbackMaxItems)
    : 4;
  return Object.freeze({
    policyId: config.policyId,
    governanceFeedbackMaxItems,
    evidenceWritebackMode: config.evidenceWritebackMode || "default",
    stageResultsMode: config.stageResultsMode || "default",
    trustContextMode: config.trustContextMode || "full",
    agentTaskWindowMode: config.agentTaskWindowMode || "full",
    dropFields: Array.isArray(config.dropFields) ? [...config.dropFields] : [],
    separateGovernanceFeedbackSection: config.separateGovernanceFeedbackSection === true,
    includeAgentTaskBus: config.includeAgentTaskBus !== false,
    historyCarryMode: config.historyCarryMode || "full",
    maxPromptQueueItems: resolvePolicyQueueLimit(config.agentTaskWindowMode || "full"),
    maxGovernanceFeedbackItems: governanceFeedbackMaxItems
  });
}

function resolvePolicyQueueLimit(agentTaskWindowMode) {
  const modeConfig = AGENT_TASK_WINDOW_MODE_CONFIGS[agentTaskWindowMode] || AGENT_TASK_WINDOW_MODE_CONFIGS.full;
  return modeConfig.batchItemLimit;
}

function resolveHelpers(helpers = {}) {
  return {
    compactList: typeof helpers.compactList === "function"
      ? helpers.compactList
      : ((items, maxItems = 6) => Array.isArray(items) ? items.slice(0, maxItems) : []),
    compactObject: typeof helpers.compactObject === "function"
      ? helpers.compactObject
      : ((value = {}) => Object.fromEntries(
        Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
      )),
    projectList: typeof helpers.projectList === "function"
      ? helpers.projectList
      : ((items, projector, maxItems = 6) => (
        Array.isArray(items) ? items.slice(0, maxItems) : []
      ).map((item) => projector(item)).filter(Boolean)),
    normalizeText: typeof helpers.normalizeText === "function"
      ? helpers.normalizeText
      : ((value) => typeof value === "string" ? value.trim() : ""),
    shortenText: typeof helpers.shortenText === "function"
      ? helpers.shortenText
      : ((value, maxLength = 120) => {
        const text = typeof value === "string" ? value.trim() : "";
        if (!text) {
          return "";
        }
        return text.length <= maxLength ? text : `${text.slice(0, maxLength)}...`;
      })
  };
}

function getContextAssemblyPolicy(taskType = "pack_bootstrap") {
  const normalizedTaskType = typeof taskType === "string" ? taskType.trim() : "";
  return CONTEXT_ASSEMBLY_POLICIES[normalizedTaskType] || CONTEXT_ASSEMBLY_POLICIES.default;
}

function getEvidenceWritebackModeConfig(taskType = "pack_bootstrap") {
  const mode = getContextAssemblyPolicy(taskType).evidenceWritebackMode;
  return EVIDENCE_WRITEBACK_MODE_CONFIGS[mode] || EVIDENCE_WRITEBACK_MODE_CONFIGS.default;
}

function getAgentTaskWindowModeConfig(taskType = "pack_bootstrap") {
  const mode = getContextAssemblyPolicy(taskType).agentTaskWindowMode;
  return AGENT_TASK_WINDOW_MODE_CONFIGS[mode] || AGENT_TASK_WINDOW_MODE_CONFIGS.full;
}

function buildPromptGovernanceFeedbackDigest(items = [], taskType = "pack_bootstrap", helpers = {}) {
  const { compactList, compactObject, projectList, normalizeText, shortenText } = resolveHelpers(helpers);
  const policy = getContextAssemblyPolicy(taskType);
  const maxItems = policy.governanceFeedbackMaxItems;
  const isEvidenceResolve = taskType === "evidence_resolve";
  const feedbackSummaryMaxLength = isEvidenceResolve ? 120 : 160;
  const unresolvedSignalLimit = isEvidenceResolve ? 2 : 3;
  const unresolvedSignalMaxLength = isEvidenceResolve ? 80 : 120;
  const carryForwardActionLimit = isEvidenceResolve ? 2 : 3;
  const carryForwardActionMaxLength = isEvidenceResolve ? 80 : 120;
  return projectList(
    Array.isArray(items) ? items.slice(-maxItems) : [],
    (item) => compactObject({
      taskType: normalizeText(item.taskType) || null,
      roleProfile: normalizeText(item.roleProfile) || null,
      trustDecision: normalizeText(item.trustDecision) || null,
      feedbackSummary: shortenText(item.feedbackSummary, feedbackSummaryMaxLength) || null,
      unresolvedSignals: compactList(item.unresolvedSignals, unresolvedSignalLimit)
        .map((entry) => shortenText(entry, unresolvedSignalMaxLength)),
      carryForwardActions: compactList(item.carryForwardActions, carryForwardActionLimit).map((entry) => {
        if (typeof entry === "string") {
          return shortenText(entry, carryForwardActionMaxLength);
        }
        return compactObject({
          actionId: normalizeText(entry?.actionId || entry?.action_id || entry?.stepId || entry?.step_id) || null,
          priority: normalizeText(entry?.priority) || null,
          content: shortenText(entry?.content || entry?.label || entry?.title, carryForwardActionMaxLength) || null,
          output: shortenText(entry?.output, 80) || null
        });
      }),
      evidenceBacklinkCount: Array.isArray(item.evidenceBacklinks) ? item.evidenceBacklinks.length : null,
      priorityQueueCount: Array.isArray(item.priorityQueue) ? item.priorityQueue.length : null,
      blockingIssueCount: Array.isArray(item.blockingIssues) ? item.blockingIssues.length : null,
      nextAgentDirective: shortenText(item.nextAgentDirective, 120) || null
    }),
    maxItems
  );
}

function buildPromptEvidenceWritebackDigest(stageResult = {}, taskType = "pack_bootstrap", helpers = {}) {
  if (!stageResult || typeof stageResult !== "object") {
    return {};
  }

  const mode = getContextAssemblyPolicy(taskType).evidenceWritebackMode;
  if (mode === "conflict_review") {
    return buildConflictReviewEvidenceWritebackDigest(stageResult, taskType, helpers);
  }
  return buildStandardEvidenceWritebackDigest(stageResult, taskType, helpers);
}

function buildConflictReviewEvidenceWritebackDigest(stageResult = {}, taskType = "pack_bootstrap", helpers = {}) {
  const { compactObject, normalizeText, projectList, shortenText } = resolveHelpers(helpers);
  const config = getEvidenceWritebackModeConfig(taskType);
  return compactObject({
    knowledgeScope: stageResult.knowledgeScope || null,
    writebackSummary: stageResult.writebackSummary || null,
    candidateTaskQueueSummary: stageResult.candidateTaskQueueSummary
      ? compactObject({
        totalItemCount: stageResult.candidateTaskQueueSummary.totalItemCount ?? null,
        conflictItemCount: stageResult.candidateTaskQueueSummary.conflictItemCount ?? null,
        boundaryItemCount: stageResult.candidateTaskQueueSummary.boundaryItemCount ?? null,
        publicResearchItemCount: stageResult.candidateTaskQueueSummary.publicResearchItemCount ?? null,
        internalMaterialItemCount: stageResult.candidateTaskQueueSummary.internalMaterialItemCount ?? null,
        humanOnlyItemCount: stageResult.candidateTaskQueueSummary.humanOnlyItemCount ?? null,
        highPriorityItemCount: stageResult.candidateTaskQueueSummary.highPriorityItemCount ?? null
      })
      : null,
    sourceEvidenceTask: stageResult.sourceEvidenceTask
      ? compactObject({
        evidenceSummary: shortenText(stageResult.sourceEvidenceTask.evidenceSummary, 140) || null,
        recommendedSources: projectList(
          stageResult.sourceEvidenceTask.recommendedSources,
          (item) => compactObject({
            label: shortenText(item.label, 90) || null,
            priority: normalizeText(item.priority) || null,
            sourceType: normalizeText(item.sourceType) || null
          }),
          config.recommendedSourceLimit
        )
      })
      : null,
    externalResearchSummary: stageResult.externalResearchSummary
      ? compactObject({
        provider: normalizeText(stageResult.externalResearchSummary.provider) || null,
        roundCount: asFiniteNumber(stageResult.externalResearchSummary.roundCount),
        itemCount: asFiniteNumber(stageResult.externalResearchSummary.itemCount),
        findingCount: asFiniteNumber(stageResult.externalResearchSummary.findingCount),
        highAuthorityFindingCount: asFiniteNumber(stageResult.externalResearchSummary.highAuthorityFindingCount)
      })
      : null,
    safetyBoundary: stageResult.safetyBoundary || null
  });
}

function buildStandardEvidenceWritebackDigest(stageResult = {}, taskType = "pack_bootstrap", helpers = {}) {
  const { compactObject, normalizeText, projectList, shortenText } = resolveHelpers(helpers);
  const config = getEvidenceWritebackModeConfig(taskType);
  const evidenceWritebackMode = getContextAssemblyPolicy(taskType).evidenceWritebackMode;
  const isCompactMode = evidenceWritebackMode === "focused" || evidenceWritebackMode === "resolve_compact";
  const isResolveCompactMode = evidenceWritebackMode === "resolve_compact";
  const evidenceSummaryMaxLength = isResolveCompactMode ? 88 : (isCompactMode ? 120 : 180);

  return compactObject({
    knowledgeScope: stageResult.knowledgeScope || null,
    writebackSummary: buildWritebackSummaryDigest(stageResult.writebackSummary, taskType),
    candidateTaskQueueSummary: buildCandidateTaskQueueSummaryDigest(stageResult.candidateTaskQueueSummary, taskType),
    sourceEvidenceTask: stageResult.sourceEvidenceTask
      ? compactObject({
        evidenceSummary: shortenText(stageResult.sourceEvidenceTask.evidenceSummary, evidenceSummaryMaxLength) || null,
        recommendedSources: projectList(
          stageResult.sourceEvidenceTask.recommendedSources,
          (item) => compactObject({
            label: shortenText(item.label, 90) || null,
            priority: normalizeText(item.priority) || null,
            sourceType: normalizeText(item.sourceType) || null
          }),
          config.recommendedSourceLimit
        ),
        verificationSteps: isCompactMode ? null : projectList(
          stageResult.sourceEvidenceTask.verificationSteps,
          (item) => compactObject({
            label: shortenText(item.label, 100) || null,
            priority: normalizeText(item.priority) || null,
            gapType: normalizeText(item.gapType) || null
          }),
          config.verificationStepLimit
        ),
        dkbWritebackPlan: isCompactMode ? null : projectList(
          stageResult.sourceEvidenceTask.dkbWritebackPlan,
          (item) => compactObject({
            label: shortenText(item.label, 100) || null,
            status: normalizeText(item.status) || null
          }),
          config.dkbWritebackPlanLimit
        )
      })
      : null,
    sampleWritebackItems: config.sampleWritebackLimit > 0 ? projectList(
      stageResult.sampleWritebackItems,
      (item) => compactObject({
        writebackItemId: normalizeText(item.writebackItemId) || null,
        itemType: normalizeText(item.itemType) || null,
        status: normalizeText(item.status) || null,
        candidateId: normalizeText(item.candidateId) || null,
        title: shortenText(item.title, 100) || null,
        summary: isCompactMode ? null : (shortenText(item.summary, 120) || null),
        gapType: isCompactMode ? null : (normalizeText(item.gapType) || null),
        priority: normalizeText(item.priority) || null
      }),
      config.sampleWritebackLimit
    ) : null,
    sampleCandidateTaskQueue: config.sampleQueueLimit > 0 ? projectList(
      stageResult.sampleCandidateTaskQueue,
      (item) => compactObject({
        queueItemId: normalizeText(item.queueItemId) || null,
        queueKind: isResolveCompactMode ? null : (normalizeText(item.queueKind) || null),
        candidateId: isResolveCompactMode ? null : (normalizeText(item.candidateId) || null),
        priority: isResolveCompactMode ? null : (normalizeText(item.priority) || null),
        acquisitionMode: isResolveCompactMode ? null : (normalizeText(item.acquisitionMode) || null),
        automationAction: isCompactMode ? null : (normalizeText(item.automationAction) || null),
        sourceId: isCompactMode ? null : (normalizeText(item.sourceId) || null),
        chunkId: isCompactMode ? null : (normalizeText(item.chunkId) || null),
        statement: shortenText(item.statement, isResolveCompactMode ? 56 : (isCompactMode ? 72 : 100)) || null,
        reason: isResolveCompactMode ? null : (shortenText(item.reason, isCompactMode ? 64 : 100) || null)
      }),
      config.sampleQueueLimit
    ) : null,
    externalResearchSummary: buildExternalResearchSummaryDigest(stageResult.externalResearchSummary, config, helpers),
    safetyBoundary: stageResult.safetyBoundary || null
  });
}

function buildExternalResearchSummaryDigest(externalResearchSummary = null, config = EVIDENCE_WRITEBACK_MODE_CONFIGS.default, helpers = {}) {
  if (!externalResearchSummary || typeof externalResearchSummary !== "object") {
    return null;
  }
  const { compactObject, normalizeText, projectList } = resolveHelpers(helpers);
  const compactRecentItems = Number(config.externalRecentItemLimit || 0) <= 2;
  const roundCount = asFiniteNumber(externalResearchSummary.roundCount) || 0;
  const suppressRecentItems = compactRecentItems && roundCount >= 2;
  const topDomainLimit = suppressRecentItems
    ? 1
    : (Number(config.externalRecentItemLimit || 0) <= 1 ? 1 : (compactRecentItems ? 2 : 4));
  return compactObject({
    provider: normalizeText(externalResearchSummary.provider) || null,
    roundCount,
    itemCount: asFiniteNumber(externalResearchSummary.itemCount),
    queryCount: asFiniteNumber(externalResearchSummary.queryCount),
    findingCount: asFiniteNumber(externalResearchSummary.findingCount),
    highAuthorityFindingCount: asFiniteNumber(externalResearchSummary.highAuthorityFindingCount),
    topDomains: projectList(
      externalResearchSummary.topDomains,
      (item) => compactObject({
        domain: normalizeText(item.domain) || null,
        count: asFiniteNumber(item.count)
      }),
      topDomainLimit
    ),
    recentItems: !suppressRecentItems && Number(config.externalRecentItemLimit || 0) > 0 ? projectList(
      externalResearchSummary.recentItems,
      (item) => compactObject({
        queueItemId: normalizeText(item.queueItemId) || null,
        candidateId: Number(config.externalRecentItemLimit || 0) <= 1 ? null : (normalizeText(item.candidateId) || null),
        queryCount: asFiniteNumber(item.queryCount),
        findingCount: asFiniteNumber(item.findingCount),
        topAuthorityLevel: compactRecentItems ? null : (normalizeText(item.topAuthorityLevel) || null)
      }),
      config.externalRecentItemLimit
    ) : null
  });
}

function buildPromptStageResults(stageResults = {}, taskType = "pack_bootstrap", helpers = {}) {
  const { compactObject } = resolveHelpers(helpers);
  const mode = getContextAssemblyPolicy(taskType).stageResultsMode;
  const builder = STAGE_RESULTS_MODE_BUILDERS[mode] || STAGE_RESULTS_MODE_BUILDERS.default;
  const nextStageResults = compactObject({
    ...stageResults,
    evidenceWriteback: buildPromptEvidenceWritebackDigest(stageResults.evidenceWriteback, taskType, helpers)
  });
  return builder(nextStageResults, helpers);
}

function buildDefaultStageResultsDigest(stageResults = {}, helpers = {}) {
  const { compactObject } = resolveHelpers(helpers);
  return compactObject(stageResults);
}

function buildEvidenceStageResultsDigest(stageResults = {}, helpers = {}) {
  const { compactList, compactObject } = resolveHelpers(helpers);
  return compactObject({
    semantic: stageResults.semantic
      ? compactObject({
        gradingSummary: stageResults.semantic.gradingSummary || null,
        evidenceGapCount: stageResults.semantic.evidenceGapCount ?? null,
        conflictCount: stageResults.semantic.conflictCount ?? null,
        boundaryQuestionCount: stageResults.semantic.boundaryQuestionCount ?? null,
        trustSnapshot: buildTrustSnapshotDigest(stageResults.semantic.trustSnapshot, helpers),
        safetyBoundary: stageResults.semantic.safetyBoundary || null
      })
      : null,
    strategy: stageResults.strategy
      ? compactObject({
        strategySummary: stageResults.strategy.strategySummary || null,
        compilationStrategy: stageResults.strategy.compilationStrategy || null,
        trustSnapshot: buildTrustSnapshotDigest(stageResults.strategy.trustSnapshot, helpers),
        safetyBoundary: stageResults.strategy.safetyBoundary || null
      })
      : null,
    knowledgeBase: stageResults.knowledgeBase
      ? compactObject({
        knowledgeScope: stageResults.knowledgeBase.knowledgeScope || null,
        knowledgeCollectionsSummary: stageResults.knowledgeBase.knowledgeCollectionsSummary || null,
        governanceQueue: stageResults.knowledgeBase.governanceQueue || null,
        nextActions: compactList(stageResults.knowledgeBase.nextActions, 2).map((item) => compactObject({
          actionId: item?.actionId || item?.id || null,
          priority: item?.priority || null,
          title: item?.title || item?.label || null
        })),
        trustSnapshot: buildTrustSnapshotDigest(stageResults.knowledgeBase.trustSnapshot, helpers),
        safetyBoundary: stageResults.knowledgeBase.safetyBoundary || null
      })
      : null,
    evidenceWriteback: stageResults.evidenceWriteback || null
  });
}

function buildConflictReviewStageResultsDigest(stageResults = {}, helpers = {}) {
  const { compactList, compactObject } = resolveHelpers(helpers);
  return compactObject({
    semantic: stageResults.semantic
      ? compactObject({
        gradingSummary: stageResults.semantic.gradingSummary || null,
        conflictCount: stageResults.semantic.conflictCount ?? null,
        boundaryQuestionCount: stageResults.semantic.boundaryQuestionCount ?? null,
        trustSnapshot: stageResults.semantic.trustSnapshot || null,
        safetyBoundary: stageResults.semantic.safetyBoundary || null
      })
      : null,
    strategy: stageResults.strategy
      ? compactObject({
        strategySummary: stageResults.strategy.strategySummary || null,
        trustSnapshot: stageResults.strategy.trustSnapshot || null,
        safetyBoundary: stageResults.strategy.safetyBoundary || null
      })
      : null,
    knowledgeBase: stageResults.knowledgeBase
      ? compactObject({
        knowledgeScope: stageResults.knowledgeBase.knowledgeScope || null,
        knowledgeCollectionsSummary: stageResults.knowledgeBase.knowledgeCollectionsSummary || null,
        governanceQueue: stageResults.knowledgeBase.governanceQueue || null,
        trustSnapshot: stageResults.knowledgeBase.trustSnapshot || null,
        safetyBoundary: stageResults.knowledgeBase.safetyBoundary || null
      })
      : null,
    evidenceWriteback: stageResults.evidenceWriteback || null,
    evidenceResolution: stageResults.evidenceResolution
      ? compactObject({
        resolutionSummary: stageResults.evidenceResolution.resolutionSummary || null,
        verifiedFindingCount: stageResults.evidenceResolution.verifiedFindingCount ?? null,
        unresolvedGapCount: stageResults.evidenceResolution.unresolvedGapCount ?? null,
        conflictInputCount: stageResults.evidenceResolution.conflictInputCount ?? null,
        sampleConflictInputs: compactList(stageResults.evidenceResolution.sampleConflictInputs, 4)
      })
      : null
  });
}

function buildPackSynthesizeStageResultsDigest(stageResults = {}, helpers = {}) {
  const { compactList, compactObject } = resolveHelpers(helpers);
  return compactObject({
    strategy: stageResults.strategy
      ? compactObject({
        strategySummary: stageResults.strategy.strategySummary || null,
        compilationStrategy: stageResults.strategy.compilationStrategy || null,
        trustSnapshot: stageResults.strategy.trustSnapshot || null,
        safetyBoundary: stageResults.strategy.safetyBoundary || null
      })
      : null,
    patch: stageResults.patch
      ? compactObject({
        sourceBuildStrategyRef: stageResults.patch.sourceBuildStrategyRef || null,
        patchCandidateSummary: stageResults.patch.patchCandidateSummary || null,
        trustSnapshot: stageResults.patch.trustSnapshot || null,
        safetyBoundary: stageResults.patch.safetyBoundary || null
      })
      : null,
    review: stageResults.review
      ? compactObject({
        headline: stageResults.review.headline || null,
        actionGroupCount: Array.isArray(stageResults.review.actionGroups)
          ? stageResults.review.actionGroups.length
          : null,
        priorityQueueCount: Array.isArray(stageResults.review.priorityQueue)
          ? stageResults.review.priorityQueue.length
          : null,
        publishReadinessCard: stageResults.review.publishReadinessCard || null,
        evaluationPlanCard: stageResults.review.evaluationPlanCard || null,
        riskCard: stageResults.review.riskCard || null
      })
      : null,
    knowledgeBase: stageResults.knowledgeBase
      ? compactObject({
        knowledgeScope: stageResults.knowledgeBase.knowledgeScope || null,
        knowledgeCollectionsSummary: stageResults.knowledgeBase.knowledgeCollectionsSummary || null,
        governanceQueue: stageResults.knowledgeBase.governanceQueue || null,
        trustSnapshot: stageResults.knowledgeBase.trustSnapshot || null,
        safetyBoundary: stageResults.knowledgeBase.safetyBoundary || null
      })
      : null,
    evidenceWriteback: stageResults.evidenceWriteback
      ? compactObject({
        knowledgeScope: stageResults.evidenceWriteback.knowledgeScope || null,
        writebackSummary: stageResults.evidenceWriteback.writebackSummary || null,
        candidateTaskQueueSummary: stageResults.evidenceWriteback.candidateTaskQueueSummary || null,
        sourceEvidenceTask: stageResults.evidenceWriteback.sourceEvidenceTask
          ? compactObject({
            evidenceSummary: stageResults.evidenceWriteback.sourceEvidenceTask.evidenceSummary || null,
            recommendedSources: compactList(
              stageResults.evidenceWriteback.sourceEvidenceTask.recommendedSources,
              2
            )
          })
          : null,
        externalResearchSummary: stageResults.evidenceWriteback.externalResearchSummary || null,
        safetyBoundary: stageResults.evidenceWriteback.safetyBoundary || null
      })
      : null,
    evidenceResolution: stageResults.evidenceResolution
      ? compactObject({
        resolutionSummary: stageResults.evidenceResolution.resolutionSummary || null,
        verifiedFindingCount: stageResults.evidenceResolution.verifiedFindingCount ?? null,
        unresolvedGapCount: stageResults.evidenceResolution.unresolvedGapCount ?? null,
        conflictInputCount: stageResults.evidenceResolution.conflictInputCount ?? null,
        sourceCandidateCount: stageResults.evidenceResolution.sourceCandidateCount ?? null,
        followupActionCount: stageResults.evidenceResolution.followupActionCount ?? null
      })
      : null,
    conflictReview: stageResults.conflictReview
      ? compactObject({
        conflictSummary: stageResults.conflictReview.conflictSummary || null,
        confirmedConflictCount: stageResults.conflictReview.confirmedConflictCount ?? null,
        falseConflictCount: stageResults.conflictReview.falseConflictCount ?? null,
        boundaryConflictCount: stageResults.conflictReview.boundaryConflictCount ?? null,
        humanDecisionCount: stageResults.conflictReview.humanDecisionCount ?? null
      })
      : null,
    blueprint: stageResults.blueprint
      ? compactObject({
        blueprintSummary: stageResults.blueprint.blueprintSummary || null,
        compilationGate: stageResults.blueprint.compilationGate || null,
        trustSnapshot: stageResults.blueprint.trustSnapshot || null,
        safetyBoundary: stageResults.blueprint.safetyBoundary || null
      })
      : null,
    assetGraph: stageResults.assetGraph
      ? compactObject({
        graphSummary: stageResults.assetGraph.graphSummary || null,
        nodeTypeDistribution: stageResults.assetGraph.nodeTypeDistribution || null,
        edgeRelationDistribution: stageResults.assetGraph.edgeRelationDistribution || null,
        diagnostics: stageResults.assetGraph.diagnostics || null,
        trustSnapshot: stageResults.assetGraph.trustSnapshot || null,
        safetyBoundary: stageResults.assetGraph.safetyBoundary || null
      })
      : null,
    assetBundle: stageResults.assetBundle
      ? compactObject({
        bundleSummary: stageResults.assetBundle.bundleSummary || null,
        trustSnapshot: stageResults.assetBundle.trustSnapshot || null,
        safetyBoundary: stageResults.assetBundle.safetyBoundary || null
      })
      : null
  });
}

function buildCrossReviewStageResultsDigest(stageResults = {}, helpers = {}) {
  const { compactList, compactObject } = resolveHelpers(helpers);
  return compactObject({
    knowledgeBase: stageResults.knowledgeBase
      ? compactObject({
        knowledgeScope: stageResults.knowledgeBase.knowledgeScope || null,
        governanceQueue: stageResults.knowledgeBase.governanceQueue || null,
        trustSnapshot: stageResults.knowledgeBase.trustSnapshot || null,
        safetyBoundary: stageResults.knowledgeBase.safetyBoundary || null
      })
      : null,
    evidenceResolution: stageResults.evidenceResolution
      ? compactObject({
        resolutionSummary: stageResults.evidenceResolution.resolutionSummary || null,
        verifiedFindingCount: stageResults.evidenceResolution.verifiedFindingCount ?? null,
        unresolvedGapCount: stageResults.evidenceResolution.unresolvedGapCount ?? null,
        conflictInputCount: stageResults.evidenceResolution.conflictInputCount ?? null,
        followupActionCount: stageResults.evidenceResolution.followupActionCount ?? null
      })
      : null,
    conflictReview: stageResults.conflictReview
      ? compactObject({
        conflictSummary: stageResults.conflictReview.conflictSummary || null,
        confirmedConflictCount: stageResults.conflictReview.confirmedConflictCount ?? null,
        falseConflictCount: stageResults.conflictReview.falseConflictCount ?? null,
        boundaryConflictCount: stageResults.conflictReview.boundaryConflictCount ?? null,
        humanDecisionCount: stageResults.conflictReview.humanDecisionCount ?? null
      })
      : null,
    packSynthesis: stageResults.packSynthesis
      ? compactObject({
        packSummary: stageResults.packSynthesis.packSummary || null,
        packScope: compactList(stageResults.packSynthesis.packScope, 5),
        ruleSetCount: stageResults.packSynthesis.ruleSetCount ?? null,
        toolBindingCount: stageResults.packSynthesis.toolBindingCount ?? null,
        approvalGateCount: stageResults.packSynthesis.approvalGateCount ?? null,
        unresolvedItemCount: stageResults.packSynthesis.unresolvedItemCount ?? null,
        sampleNextActions: compactList(stageResults.packSynthesis.sampleNextActions, 3)
      })
      : null
  });
}

function buildPromptTrustContextDigest(trustContext = null, taskType = "pack_bootstrap", helpers = {}) {
  if (!trustContext || typeof trustContext !== "object") {
    return null;
  }
  const mode = getContextAssemblyPolicy(taskType).trustContextMode;
  const builder = TRUST_CONTEXT_MODE_BUILDERS[mode] || TRUST_CONTEXT_MODE_BUILDERS.full;
  return builder(trustContext, helpers);
}

function buildCurrentOnlyTrustContextDigest(trustContext = null, helpers = {}) {
  const { compactObject, normalizeText } = resolveHelpers(helpers);
  return compactObject({
    currentTrustStageKey: normalizeText(trustContext.currentTrustStageKey) || null,
    currentTrustSnapshot: buildTrustSnapshotDigest(trustContext.currentTrustSnapshot, helpers)
  });
}

function buildFullTrustContextDigest(trustContext = null, helpers = {}) {
  const { compactObject } = resolveHelpers(helpers);
  return compactObject({
    stageTrustSnapshots: trustContext.stageTrustSnapshots || null,
    ...buildCurrentOnlyTrustContextDigest(trustContext, helpers)
  });
}

function buildPromptAgentTaskWindowDigest(agentTaskWindow = null, taskType = "pack_bootstrap", helpers = {}) {
  if (!agentTaskWindow || typeof agentTaskWindow !== "object") {
    return null;
  }

  const {
    compactList,
    compactObject,
    normalizeText,
    projectList,
    shortenText
  } = resolveHelpers(helpers);
  const modeConfig = getAgentTaskWindowModeConfig(taskType);

  return compactObject({
    stageId: normalizeText(agentTaskWindow.stageId) || null,
    roundIndex: asFiniteNumber(agentTaskWindow.roundIndex),
    roundCount: asFiniteNumber(agentTaskWindow.roundCount),
    batchSize: asFiniteNumber(agentTaskWindow.batchSize),
    parallelSlotIndex: asFiniteNumber(agentTaskWindow.parallelSlotIndex),
    parallelSlotCount: asFiniteNumber(agentTaskWindow.parallelSlotCount),
    dominantRoleHint: normalizeText(agentTaskWindow.dominantRoleHint) || null,
    queueSummary: agentTaskWindow.queueSummary
      ? compactObject({
        totalItemCount: agentTaskWindow.queueSummary.totalItemCount ?? null,
        remainingItemCount: agentTaskWindow.queueSummary.remainingItemCount ?? null,
        publicResearchItemCount: modeConfig.includeQueueResearchCounts
          ? (agentTaskWindow.queueSummary.publicResearchItemCount ?? null)
          : null,
        internalMaterialItemCount: modeConfig.includeQueueResearchCounts
          ? (agentTaskWindow.queueSummary.internalMaterialItemCount ?? null)
          : null,
        roleDistribution: modeConfig.includeRoleDistribution
          ? (agentTaskWindow.queueSummary.roleDistribution || null)
          : null,
        dispatchProfileSummary: agentTaskWindow.queueSummary.dispatchProfileSummary
          ? compactObject({
            summarizedItemCount: agentTaskWindow.queueSummary.dispatchProfileSummary.summarizedItemCount ?? null,
            highLlmValueItemCount: agentTaskWindow.queueSummary.dispatchProfileSummary.highLlmValueItemCount ?? null,
            prioritizeLlmResolutionItemCount: agentTaskWindow.queueSummary.dispatchProfileSummary.prioritizeLlmResolutionItemCount ?? null,
            lightweightValidationFirstItemCount: agentTaskWindow.queueSummary.dispatchProfileSummary.lightweightValidationFirstItemCount ?? null,
            deferToEvidenceChainItemCount: agentTaskWindow.queueSummary.dispatchProfileSummary.deferToEvidenceChainItemCount ?? null,
            publicResearchPreferredItemCount: agentTaskWindow.queueSummary.dispatchProfileSummary.publicResearchPreferredItemCount ?? null,
            internalMaterialPreferredItemCount: agentTaskWindow.queueSummary.dispatchProfileSummary.internalMaterialPreferredItemCount ?? null,
            mixedSourceRiskItemCount: agentTaskWindow.queueSummary.dispatchProfileSummary.mixedSourceRiskItemCount ?? null,
            weakScopeCoverageItemCount: agentTaskWindow.queueSummary.dispatchProfileSummary.weakScopeCoverageItemCount ?? null,
            dominantDispatchHint: normalizeText(agentTaskWindow.queueSummary.dispatchProfileSummary.dominantDispatchHint) || null,
            dominantNextStageHint: normalizeText(agentTaskWindow.queueSummary.dispatchProfileSummary.dominantNextStageHint) || null,
            dominantAutonomousSuitability: normalizeText(
              agentTaskWindow.queueSummary.dispatchProfileSummary.dominantAutonomousSuitability
            ) || null,
            dominantAcquisitionMode: normalizeText(
              agentTaskWindow.queueSummary.dispatchProfileSummary.dominantAcquisitionMode
            ) || null
          })
          : null,
        selectionSummary: agentTaskWindow.queueSummary.selectionSummary
          ? compactObject({
            mode: normalizeText(agentTaskWindow.queueSummary.selectionSummary.mode) || null,
            selectedItemCount: agentTaskWindow.queueSummary.selectionSummary.selectedItemCount ?? null,
            skippedItemCount: agentTaskWindow.queueSummary.selectionSummary.skippedItemCount ?? null,
            maxProcessableCount: agentTaskWindow.queueSummary.selectionSummary.maxProcessableCount ?? null
          })
          : null,
        dispatchSummary: agentTaskWindow.queueSummary.dispatchSummary
          ? compactObject({
            mode: normalizeText(agentTaskWindow.queueSummary.dispatchSummary.mode) || null,
            policyVersion: normalizeText(agentTaskWindow.queueSummary.dispatchSummary.policyVersion) || null,
            previousDominantRoleHint: normalizeText(agentTaskWindow.queueSummary.dispatchSummary.previousDominantRoleHint) || null,
            targetRoleHint: normalizeText(agentTaskWindow.queueSummary.dispatchSummary.targetRoleHint) || null,
            adaptiveParallelAction: normalizeText(
              agentTaskWindow.queueSummary.dispatchSummary.adaptiveParallelAction
            ) || null,
            parallelReason: normalizeText(agentTaskWindow.queueSummary.dispatchSummary.parallelReason) || null,
            selectedItemCount: agentTaskWindow.queueSummary.dispatchSummary.selectedItemCount ?? null,
            targetLaneItemCount: agentTaskWindow.queueSummary.dispatchSummary.targetLaneItemCount ?? null,
            laneCount: agentTaskWindow.queueSummary.dispatchSummary.laneCount ?? null,
            recentHandledQueueItemCount: agentTaskWindow.queueSummary.dispatchSummary.recentHandledQueueItemCount ?? null,
            recentHandledCandidateCount: agentTaskWindow.queueSummary.dispatchSummary.recentHandledCandidateCount ?? null,
            parallelSlotIndex: agentTaskWindow.queueSummary.dispatchSummary.parallelSlotIndex ?? null,
            parallelSlotCount: agentTaskWindow.queueSummary.dispatchSummary.parallelSlotCount ?? null,
            dispatchCount: agentTaskWindow.queueSummary.dispatchSummary.dispatchCount ?? null,
            roundRoleSet: modeConfig.includeDispatchRoleSet
              ? compactList(agentTaskWindow.queueSummary.dispatchSummary.roundRoleSet, 4)
              : null
          })
          : null
      })
      : null,
    batchItems: projectList(
      agentTaskWindow.batchItems,
      (item) => compactObject({
        taskId: normalizeText(item.taskId) || null,
        taskType: normalizeText(item.taskType) || null,
        queueItemId: normalizeText(item.queueItemId) || null,
        queueKind: normalizeText(item.queueKind) || null,
        candidateId: normalizeText(item.candidateId) || null,
        priority: normalizeText(item.priority) || null,
        acquisitionMode: normalizeText(item.acquisitionMode) || null,
        automationDisposition: modeConfig.includeBatchItemAutomationFields
          ? (normalizeText(item.automationDisposition) || null)
          : null,
        automationAction: modeConfig.includeBatchItemAutomationFields
          ? (normalizeText(item.automationAction) || null)
          : null,
        nextActionOwner: modeConfig.includeBatchItemAutomationFields
          ? (normalizeText(item.nextActionOwner) || null)
          : null,
        authorityLevel: normalizeText(item.authorityLevel) || null,
        reviewPriorityScore: modeConfig.includeFineGrainedScores
          ? asFiniteNumber(item.reviewPriorityScore)
          : null,
        salvagePriorityScore: modeConfig.includeFineGrainedScores
          ? asFiniteNumber(item.salvagePriorityScore)
          : null,
        confidenceScore: modeConfig.includeFineGrainedScores
          ? asFiniteNumber(item.confidenceScore)
          : null,
        sourceAuthorityScore: modeConfig.includeFineGrainedScores
          ? asFiniteNumber(item.sourceAuthorityScore)
          : null,
        salvageBucket: normalizeText(item.salvageBucket) || null,
        salvagePriorityBand: normalizeText(item.salvagePriorityBand) || null,
        salvageNextAction: normalizeText(item.salvageNextAction) || null,
        reviewPriorityBand: normalizeText(item.reviewPriorityBand) || null,
        confidenceBand: normalizeText(item.confidenceBand) || null,
        dispatchProfile: compactObject({
          llm: compactObject({
            valueBand: normalizeText(item.dispatchProfile?.llm?.valueBand || item.llmValueBand) || null,
            dispatchHint: normalizeText(item.dispatchProfile?.llm?.dispatchHint || item.llmDispatchHint) || null
          }),
          lifecycle: compactObject({
            nextStageHint: normalizeText(item.dispatchProfile?.lifecycle?.nextStageHint || item.nextStageHint) || null,
            autonomousSuitability: normalizeText(item.dispatchProfile?.lifecycle?.autonomousSuitability || item.autonomousSuitability) || null,
            promotionClass: normalizeText(item.dispatchProfile?.lifecycle?.promotionClass || item.promotionClass) || null
          }),
          execution: compactObject({
            acquisitionMode: normalizeText(item.dispatchProfile?.execution?.acquisitionMode || item.acquisitionMode) || null,
            automationDisposition: normalizeText(item.dispatchProfile?.execution?.automationDisposition || item.automationDisposition) || null,
            nextActionOwner: normalizeText(item.dispatchProfile?.execution?.nextActionOwner || item.nextActionOwner) || null
          })
        }),
        sourceId: modeConfig.includeBatchItemSourceRefs
          ? (normalizeText(item.sourceId) || null)
          : null,
        chunkId: modeConfig.includeBatchItemSourceRefs
          ? (normalizeText(item.chunkId) || null)
          : null,
        statement: shortenText(item.statement, modeConfig.statementMaxLength) || null,
        reason: shortenText(item.reason, modeConfig.reasonMaxLength) || null,
        roleHint: normalizeText(item.roleHint) || null,
        queryHints: compactList(item.queryHints, modeConfig.queryHintLimit).map((entry) => shortenText(entry, 60)),
        expectedEvidence: compactList(item.expectedEvidence, modeConfig.expectedEvidenceLimit).map((entry) => shortenText(entry, 60)),
        sourceLineageHint: modeConfig.includeBatchItemLineageFields ? (item.sourceLineageHint || null) : null
      }),
      modeConfig.batchItemLimit
    )
  });
}

function buildPromptAgentTaskBusDigest(agentTaskBus = null, taskType = "pack_bootstrap", helpers = {}) {
  if (!agentTaskBus || typeof agentTaskBus !== "object") {
    return null;
  }
  const {
    compactList,
    compactObject,
    normalizeText,
    projectList,
    shortenText
  } = resolveHelpers(helpers);
  const modeConfig = getAgentTaskWindowModeConfig(taskType);
  return compactObject({
    schemaVersion: normalizeText(agentTaskBus.schemaVersion) || null,
    busId: normalizeText(agentTaskBus.busId) || null,
    stageId: normalizeText(agentTaskBus.stageId) || null,
    roundIndex: asFiniteNumber(agentTaskBus.roundIndex),
    roundCount: asFiniteNumber(agentTaskBus.roundCount),
    parallelSlotIndex: asFiniteNumber(agentTaskBus.parallelSlotIndex),
    parallelSlotCount: asFiniteNumber(agentTaskBus.parallelSlotCount),
    dominantRoleHint: normalizeText(agentTaskBus.dominantRoleHint) || null,
    summary: agentTaskBus.summary || null,
    activeTasks: projectList(
      agentTaskBus.activeTasks,
      (item) => compactObject({
        taskId: normalizeText(item.taskId) || null,
        taskType: normalizeText(item.taskType) || null,
        taskState: normalizeText(item.taskState) || null,
        queueItemId: normalizeText(item.queueItemId) || null,
        queueKind: normalizeText(item.queueKind) || null,
        candidateId: normalizeText(item.candidateId) || null,
        entryId: normalizeText(item.entryId) || null,
        entryStage: normalizeText(item.entryStage) || null,
        entryLoopState: normalizeText(item.entryLoopState) || null,
        priority: normalizeText(item.priority) || null,
        nextActionOwner: normalizeText(item.nextActionOwner) || null,
        roleHint: normalizeText(item.roleHint) || null,
        trustSignals: item.trustSignals || null,
        dispatchProfile: compactObject({
          llm: item.dispatchProfile?.llm || null,
          lifecycle: item.dispatchProfile?.lifecycle || null,
          salvage: item.dispatchProfile?.salvage || null,
          review: item.dispatchProfile?.review || null,
          execution: item.dispatchProfile?.execution || null
        }),
        statement: shortenText(item.statement, 100) || null,
        reason: shortenText(item.reason, 100) || null,
        queryHints: compactList(item.queryHints, modeConfig.queryHintLimit).map((entry) => shortenText(entry, 60)),
        expectedEvidence: compactList(item.expectedEvidence, modeConfig.expectedEvidenceLimit).map((entry) => shortenText(entry, 60))
      }),
      modeConfig.batchItemLimit
    )
  });
}

function buildPromptContextSourceContext(context = {}, taskType = "pack_bootstrap", helpers = {}) {
  const { compactObject } = resolveHelpers(helpers);
  const policy = getContextAssemblyPolicy(taskType);
  const dropFields = Object.fromEntries((policy.dropFields || []).map((key) => [key, null]));
  const promptStageResults = buildPromptStageResults(context.stageResults || {}, taskType, helpers);
  const promptGovernanceFeedback = buildPromptGovernanceFeedbackDigest(context.governanceFeedback || [], taskType, helpers);
  const promptTrustContext = buildPromptTrustContextDigest(context.trustContext || null, taskType, helpers);
  const promptAgentTaskWindow = buildPromptAgentTaskWindowDigest(context.agentTaskWindow || null, taskType, helpers);
  const promptAgentTaskBus = buildPromptAgentTaskBusDigest(context.agentTaskBus || null, taskType, helpers);

  return compactObject({
    ...context,
    ...dropFields,
    trustContext: policy.trustContextMode === "full" && !context.trustContext
      ? null
      : promptTrustContext,
    agentTaskWindow: context.agentTaskWindow ? promptAgentTaskWindow : context.agentTaskWindow,
    agentTaskBus: policy.includeAgentTaskBus
      ? (context.agentTaskBus ? promptAgentTaskBus : context.agentTaskBus)
      : null,
    stageResults: promptStageResults,
    governanceFeedback: promptGovernanceFeedback
  });
}

function shouldEmitSeparateGovernanceFeedbackSection(taskType = "pack_bootstrap", promptContext = {}) {
  const policy = getContextAssemblyPolicy(taskType);
  return policy.separateGovernanceFeedbackSection === true
    && Array.isArray(promptContext.governanceFeedback)
    && promptContext.governanceFeedback.length > 0;
}

function asFiniteNumber(value) {
  return Number.isFinite(Number(value)) ? Number(value) : null;
}

function buildWritebackSummaryDigest(summary = null, taskType = "pack_bootstrap") {
  if (!summary || typeof summary !== "object") {
    return null;
  }
  const { compactObject } = resolveHelpers();
  const mode = getContextAssemblyPolicy(taskType).evidenceWritebackMode;
  const isCompactMode = mode === "focused" || mode === "resolve_compact";
  if (!isCompactMode) {
    return summary;
  }
  return compactObject({
    itemCount: summary.itemCount ?? null,
    evidenceGapCount: summary.evidenceGapCount ?? null,
    candidateTaskQueueCount: summary.candidateTaskQueueCount ?? null,
    publicResearchQueueCount: summary.publicResearchQueueCount ?? null,
    externalResearchRoundCount: summary.externalResearchRoundCount ?? null,
    externalResearchQueryCount: summary.externalResearchQueryCount ?? null,
    externalResearchFindingCount: summary.externalResearchFindingCount ?? null,
    externalResearchHighAuthorityFindingCount: summary.externalResearchHighAuthorityFindingCount ?? null
  });
}

function buildCandidateTaskQueueSummaryDigest(summary = null, taskType = "pack_bootstrap") {
  if (!summary || typeof summary !== "object") {
    return null;
  }
  const { compactObject } = resolveHelpers();
  const mode = getContextAssemblyPolicy(taskType).evidenceWritebackMode;
  const isCompactMode = mode === "focused" || mode === "resolve_compact";
  if (!isCompactMode) {
    return summary;
  }
  return compactObject({
    totalItemCount: summary.totalItemCount ?? null,
    evidenceGapItemCount: summary.evidenceGapItemCount ?? null,
    conflictItemCount: summary.conflictItemCount ?? null,
    boundaryItemCount: summary.boundaryItemCount ?? null,
    publicResearchItemCount: summary.publicResearchItemCount ?? null,
    internalMaterialItemCount: summary.internalMaterialItemCount ?? null,
    researchedItemCount: summary.researchedItemCount ?? null
  });
}

function buildTrustSnapshotDigest(trustSnapshot = null, helpers = {}) {
  if (!trustSnapshot || typeof trustSnapshot !== "object") {
    return null;
  }
  const { compactList, compactObject, shortenText } = resolveHelpers(helpers);
  return compactObject({
    trustState: trustSnapshot.trustState || null,
    trustedSignals: compactList(trustSnapshot.trustedSignals, 2).map((item) => shortenText(item, 80)),
    openRisks: compactList(trustSnapshot.openRisks, 2).map((item) => shortenText(item, 80)),
    humanReviewRequired: trustSnapshot.humanReviewRequired ?? null,
    canProceed: trustSnapshot.canProceed ?? null,
    nextStage: trustSnapshot.nextStage || null,
    proceedCondition: shortenText(trustSnapshot.proceedCondition, 100) || null
  });
}

module.exports = {
  CONTEXT_ASSEMBLY_POLICY_VERSION,
  buildPromptContextSourceContext,
  buildPromptGovernanceFeedbackDigest,
  buildPromptEvidenceWritebackDigest,
  buildPromptStageResults,
  buildPromptTrustContextDigest,
  buildPromptAgentTaskBusDigest,
  buildPromptAgentTaskWindowDigest,
  getContextAssemblyPolicy,
  shouldEmitSeparateGovernanceFeedbackSection
};
