"use strict";

const path = require("node:path");

const { ingestObsidianMarkdownDirectory } = require("../connectors/obsidian-markdown-connector");
const {
  runSourceConnector,
  resolveConnectorIngestionPlan
} = require("../connectors/connector-registry");
const { buildKnowledgeChunks } = require("../normalization/knowledge-chunker");
const { createArkEmbeddingClient } = require("../embedding/ark-embedding-client");
const { buildKnowledgeIndex } = require("../indexes/vector-index");
const { retrieveEvidence } = require("../retrieval/rag-retriever");
const {
  buildSourceRegistry,
  buildEvidenceRegistry,
  createBatchId
} = require("../registry/source-registry");
const {
  loadRegistryState,
  persistRegistryState,
  writeJsonFile
} = require("../registry/persistence");
const { draftPackPrd, buildBoundaryAnswers } = require("./pack-prd-drafter");
const { draftPdeInputContract } = require("./pde-input-drafter");
const { buildDkbSourceCandidatePool } = require("./source-candidate-pool");
const { buildPdeSemanticGrading, buildPdeBuildStrategyDraft } = require("../../pde/pde-semantic-grading");
const { buildDkbBusinessKnowledgeBase } = require("./business-knowledge-base");
const { buildDpfPackPatchCandidate } = require("../../dpf/compiler/build-pack-patch-candidate");
const {
  buildBlueprintDirectivesCandidate,
  buildPackBlueprintCandidate,
  buildPackAssetGraphCandidate,
  buildPackAssetBundleCandidate,
  buildFormalPackDescriptorBundle,
  buildFormalPackRegistryIndex
} = require("../../dpa");
const { buildPackReviewEvaluation } = require("./pack-review-evaluation");
const { buildPackReviewWorkbenchViewModel } = require("./pack-review-workbench-view-model");

const SUPPORTED_CONNECTOR_TYPES = [
  "obsidian_markdown",
  "obsidian_markdown_directory",
  "docx",
  "pdf",
  "document_directory",
  "webpage"
];

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function normalizeText(value) {
  return String(value || "").trim();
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

function normalizePackId(value, fallback = "generic_pack_candidate") {
  const text = normalizeText(value || fallback)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return text || fallback;
}

function resolveEmbeddingClient({
  embeddingOptions = {},
  providedEmbeddingClient = null,
  fetchFn = globalThis.fetch
}) {
  if (embeddingOptions.enabled === false) {
    return null;
  }
  if (embeddingOptions.client) {
    return embeddingOptions.client;
  }
  if (providedEmbeddingClient) {
    return providedEmbeddingClient;
  }
  if (embeddingOptions.enabled !== true) {
    return null;
  }
  return createArkEmbeddingClient({
    fetchFn,
    config: embeddingOptions.config || {}
  });
}

function buildScopeMetadata(sourceOptions = {}) {
  const scopeMetadata = {};
  const mappings = [
    ["tenantId", sourceOptions.tenantId || sourceOptions.tenant || null],
    ["projectId", sourceOptions.projectId || sourceOptions.project || null],
    ["domainId", sourceOptions.domainId || sourceOptions.domain || null],
    ["collectionId", sourceOptions.collectionId || sourceOptions.collection || null],
    ["sourceSetId", sourceOptions.sourceSetId || sourceOptions.sourceSet || null]
  ];

  for (const [key, value] of mappings) {
    if (value != null && String(value).trim()) {
      scopeMetadata[key] = String(value).trim();
    }
  }

  return scopeMetadata;
}

function countCandidates(candidatePool = {}) {
  return [
    ...(candidatePool.candidateFacts || []),
    ...(candidatePool.candidateRules || []),
    ...(candidatePool.candidateActionPoints || []),
    ...(candidatePool.candidateConstraints || [])
  ].length;
}

function buildBuildtimeRuntimeAssetRefs(packId = "generic_pack_candidate") {
  return {
    packProfile: `buildtime://candidate/${packId}/pack-profile.json`,
    qualityProfile: `buildtime://candidate/${packId}/quality-profile.json`,
    policyProfile: `buildtime://candidate/${packId}/policy-profile.json`,
    scenarioRegistry: `buildtime://candidate/${packId}/scenario-registry.json`,
    expressionContract: `buildtime://candidate/${packId}/expression-contract.json`,
    llmRoutingProfile: `buildtime://candidate/${packId}/llm-routing-profile.json`,
    evalProfile: `buildtime://candidate/${packId}/evaluation-profile.json`
  };
}

function buildBuildtimeDescriptorRegistryEntry(descriptorBundle = {}) {
  const packId = descriptorBundle?.packId || descriptorBundle?.formalPackDescriptor?.packId || "generic_pack_candidate";
  return {
    packId,
    descriptorBundleFile: descriptorBundle?.output?.filePath || `buildtime://candidate/${packId}-formal-pack-descriptor-bundle.json`,
    status: descriptorBundle?.formalPackDescriptor?.status || "ready"
  };
}

function buildDerivedPackCandidate(payload = {}, knowledgeBase = null) {
  const knowledgeScope = knowledgeBase?.knowledgeScope || {};
  const packId = payload.packCandidate?.packId
    || payload.packCandidate?.id
    || `${knowledgeScope.projectId || "project"}_${knowledgeScope.domainId || "domain"}_pack_candidate`;
  const packName = payload.packCandidate?.packName
    || payload.packCandidate?.name
    || knowledgeScope.collectionId
    || `${knowledgeScope.projectId || "project"} ${knowledgeScope.domainId || "domain"} pack candidate`;

  return {
    packId: normalizePackId(packId),
    packName: normalizeText(packName),
    domain: knowledgeScope.domainId || payload.packCandidate?.domain || "generic"
  };
}

function buildGovernanceQueueTags(entry = {}) {
  const tags = [];
  if (["insufficient", "needs_more_evidence"].includes(entry.evidenceStatus) || entry.reviewLane === "needs_evidence") {
    tags.push("insufficient_evidence");
  }
  if ((entry.conflictStatus && entry.conflictStatus !== "none") || entry.reviewLane === "conflict_review") {
    tags.push("conflict_possible");
  }
  if (entry.reviewLane === "needs_boundary" || entry.scopeStatus !== "scope_clear") {
    tags.push("boundary_unclear");
  }
  if (entry.pdeClass === "reject_for_pack" || entry.reviewLane === "reject_from_pack" || entry.dpfEligibility === "rejected") {
    tags.push("rejected_for_pack");
  }
  if (entry.requiresHumanReview === true) {
    tags.push("human_review_required");
  }
  return unique(tags);
}

function buildRuleLifecycleIndex(knowledgeBase = null) {
  const index = {};
  for (const collection of Object.values(knowledgeBase?.knowledgeCollections || {})) {
    for (const entry of Array.isArray(collection) ? collection : []) {
      const entryProfile = entry.entryProfile || {};
      const lifecycleRef = {
        sourceCandidateId: entry.candidateId || null,
        sourceCandidateStatus: entry.reviewLane || entry.knowledgeLifecycle?.state || null,
        knowledgeType: entryProfile.knowledgeType || entry.knowledgeType || null,
        candidateType: entryProfile.candidateType || entry.candidateType || null,
        expressionKind: entryProfile.expressionKind || null,
        trustState: entryProfile.trustState || null,
        certificationState: entryProfile.certificationState || null,
        lifecycleState: entry.knowledgeLifecycle?.state || null,
        adoptionReadinessState: entryProfile.adoptionReadinessState || null,
        adoptionStrategyState: entryProfile.adoptionStrategyState || entry.knowledgeLifecycle?.adoptionStrategy?.strategyState || null,
        registryPresenceStatus: entryProfile.registryPresenceStatus || entry.knowledgeLifecycle?.registryPresenceStatus || null,
        registryPresenceReason: entryProfile.registryPresenceReason || entry.knowledgeLifecycle?.registryPresenceReason || null,
        sourceAuthorityTier: entryProfile.sourceAuthorityTier || entry.sourceAuthorityTier || null,
        sourceAuthorityBand: entryProfile.sourceAuthorityBand || entry.sourceAuthorityBand || null,
        confidenceBand: entryProfile.confidenceBand || entry.confidenceBand || null,
        reviewPriorityBand: entryProfile.reviewPriorityBand || entry.reviewPriorityBand || null,
        evidenceWeightBand: entryProfile.evidenceWeightBand || entry.evidenceWeightBand || null,
        reviewRoutingHint: entryProfile.reviewRoutingHint || entry.reviewRoutingHint || null,
        consumerScopes: unique(entryProfile.consumerScopes || []),
        knowledgeKey: entry.knowledgeLifecycle?.knowledgeKey || null,
        knowledgeObjectRefs: (entry.knowledgeObjectRefs || [])
          .map((item) => normalizeText(item?.objectId || item?.id || item))
          .filter(Boolean),
        governanceQueueTags: buildGovernanceQueueTags(entry)
      };
      for (const sourceRef of entry.sourceRefs || []) {
        const chunkId = normalizeText(sourceRef?.chunkId || entry.chunkId);
        const sourceId = normalizeText(sourceRef?.sourceId || entry.sourceId);
        if (!chunkId || !sourceId) {
          continue;
        }
        index[`${chunkId}::${sourceId}`] = lifecycleRef;
      }
    }
  }
  return index;
}

function buildRuleGovernanceLoopIndex(knowledgeBase = null) {
  const entryQueueByCandidateId = new Map(
    (knowledgeBase?.entryGovernanceLoop?.entryQueue || [])
      .filter((item) => normalizeText(item?.candidateId))
      .map((item) => [item.candidateId, item])
  );
  const index = {};

  for (const collection of Object.values(knowledgeBase?.knowledgeCollections || {})) {
    for (const entry of Array.isArray(collection) ? collection : []) {
      const loopEntry = entryQueueByCandidateId.get(entry.candidateId);
      if (!loopEntry) {
        continue;
      }
      const entryProfile = entry.entryProfile || {};
      const governanceLoopRef = {
        entryId: loopEntry.entryId || null,
        candidateId: loopEntry.candidateId || null,
        knowledgeType: loopEntry.knowledgeType || null,
        candidateType: entryProfile.candidateType || entry.candidateType || null,
        expressionKind: loopEntry.expressionKind || null,
        trustState: loopEntry.trustState || null,
        certificationState: entryProfile.certificationState || null,
        lifecycleState: loopEntry.lifecycleState || null,
        adoptionReadinessState: entryProfile.adoptionReadinessState || null,
        adoptionStrategyState: entryProfile.adoptionStrategyState || entry.knowledgeLifecycle?.adoptionStrategy?.strategyState || null,
        registryPresenceStatus: entryProfile.registryPresenceStatus || entry.knowledgeLifecycle?.registryPresenceStatus || null,
        sourceAuthorityTier: entryProfile.sourceAuthorityTier || entry.sourceAuthorityTier || null,
        sourceAuthorityBand: entryProfile.sourceAuthorityBand || entry.sourceAuthorityBand || null,
        confidenceBand: entryProfile.confidenceBand || entry.confidenceBand || null,
        reviewPriorityBand: entryProfile.reviewPriorityBand || entry.reviewPriorityBand || null,
        evidenceWeightBand: entryProfile.evidenceWeightBand || entry.evidenceWeightBand || null,
        reviewRoutingHint: entryProfile.reviewRoutingHint || entry.reviewRoutingHint || null,
        currentStage: loopEntry.currentStage || null,
        loopState: loopEntry.loopState || null,
        nextAction: loopEntry.nextAction || null,
        nextActionOwner: loopEntry.nextActionOwner || null,
        automationDisposition: loopEntry.automationDisposition || null,
        automationAction: loopEntry.automationAction || null,
        eligibleForAutonomousLoop: loopEntry.eligibleForAutonomousLoop === true,
        needsHumanAfterAutomation: loopEntry.needsHumanAfterAutomation === true,
        queueKinds: unique(loopEntry.queueKinds || []),
        taskRefs: Array.isArray(loopEntry.taskRefs)
          ? loopEntry.taskRefs
            .map((item) => compactObject({
              taskId: normalizeText(item?.taskId) || null,
              queueItemId: normalizeText(item?.queueItemId) || null,
              queueKind: normalizeText(item?.queueKind) || null,
              taskType: normalizeText(item?.taskType) || null,
              taskState: normalizeText(item?.taskState) || null,
              nextActionOwner: normalizeText(item?.nextActionOwner) || null,
              queueSource: normalizeText(item?.queueSource) || null
            }))
            .filter((item) => item.taskId || item.queueItemId)
          : [],
        taskRefCount: Number(loopEntry.taskRefCount) || 0,
        sampleTaskRefs: Array.isArray(loopEntry.sampleTaskRefs)
          ? loopEntry.sampleTaskRefs
            .map((item) => compactObject({
              taskId: normalizeText(item?.taskId) || null,
              queueItemId: normalizeText(item?.queueItemId) || null,
              queueKind: normalizeText(item?.queueKind) || null,
              taskType: normalizeText(item?.taskType) || null,
              taskState: normalizeText(item?.taskState) || null
            }))
            .filter((item) => item.taskId || item.queueItemId)
          : [],
        taskTypeDistribution: loopEntry.taskTypeDistribution && typeof loopEntry.taskTypeDistribution === "object"
          ? { ...loopEntry.taskTypeDistribution }
          : summarizeDistribution((loopEntry.taskRefs || []).map((item) => item?.taskType)),
        taskStateDistribution: loopEntry.taskStateDistribution && typeof loopEntry.taskStateDistribution === "object"
          ? { ...loopEntry.taskStateDistribution }
          : summarizeDistribution((loopEntry.taskRefs || []).map((item) => item?.taskState)),
        taskNextActionOwnerDistribution:
          loopEntry.taskNextActionOwnerDistribution && typeof loopEntry.taskNextActionOwnerDistribution === "object"
            ? { ...loopEntry.taskNextActionOwnerDistribution }
            : summarizeDistribution((loopEntry.taskRefs || []).map((item) => item?.nextActionOwner)),
        taskQueueSourceDistribution:
          loopEntry.taskQueueSourceDistribution && typeof loopEntry.taskQueueSourceDistribution === "object"
            ? { ...loopEntry.taskQueueSourceDistribution }
            : summarizeDistribution((loopEntry.taskRefs || []).map((item) => item?.queueSource)),
        consumerScopes: unique(loopEntry.consumerScopes || []),
        evidenceResolution: loopEntry.evidenceResolution || null,
        conflictResolution: loopEntry.conflictResolution || null,
        requiresHumanDecision: loopEntry.requiresHumanDecision === true,
        priority: loopEntry.priority || null,
        projectionSource: normalizeText(loopEntry.projectionSource) || null,
        projectionVersion: normalizeText(loopEntry.projectionVersion) || null
      };

      for (const sourceRef of entry.sourceRefs || []) {
        const chunkId = normalizeText(sourceRef?.chunkId || entry.chunkId);
        const sourceId = normalizeText(sourceRef?.sourceId || entry.sourceId);
        if (!chunkId || !sourceId) {
          continue;
        }
        index[`${chunkId}::${sourceId}`] = governanceLoopRef;
      }
    }
  }

  return index;
}

function buildSourceLayer({
  sourceIntake = null,
  documents = [],
  connectorOutput = null,
  sourceRegistry = null,
  candidatePool = null,
  registryRoot = null
}) {
  return {
    sourceDocumentCount: documents.length,
    sourceTypes: unique((candidatePool?.sourceDocuments || []).map((item) => item.sourceType)),
    authorityLevels: unique((candidatePool?.sourceDocuments || []).map((item) => item.authorityLevel)),
    connector: {
      sourceIntakeType: sourceIntake?.connectorType || null,
      sourceIntakeMode: sourceIntake?.ingestionMode || null,
      activeConnectorType: connectorOutput?.connectorType || sourceIntake?.connectorType || "obsidian_markdown",
      supportedConnectorTypes: SUPPORTED_CONNECTOR_TYPES,
      convertedToVaultMarkdown: Boolean(connectorOutput?.output?.vaultRoot)
    },
    registry: {
      enabled: Boolean(registryRoot),
      registryRoot: registryRoot || null,
      schemaVersion: sourceRegistry?.schemaVersion || null,
      entryCount: sourceRegistry?.entryCount || 0,
      batchCount: sourceRegistry?.batchCount || 0,
      trackedOrigins: Object.keys(sourceRegistry?.latestByOriginRef || {}).length
    },
    ingestState: documents.length > 0 ? "ready" : "empty"
  };
}

function buildRetrievalLayer({
  index = null,
  retrievalResult = null,
  evidenceRegistry = null,
  embeddingRequested = false
}) {
  const keywordReady = Boolean(index?.modes?.keyword);
  const vectorReady = Boolean(index?.modes?.vector);
  const retrievalStatus = retrievalResult
    ? "query_verified"
    : vectorReady
      ? "vector_ready"
      : keywordReady
        ? "keyword_ready"
        : "not_ready";

  return {
    retrievalStatus,
    keywordIndex: {
      enabled: keywordReady,
      chunkCount: (index?.chunks || []).length
    },
    vectorIndex: {
      enabled: vectorReady,
      requested: embeddingRequested,
      provider: index?.embedding?.provider || null,
      model: index?.embedding?.model || null,
      vectorCount: index?.embedding?.vectorCount || 0
    },
    retrievalSnapshot: retrievalResult
      ? {
          query: retrievalResult.query,
          resultCount: retrievalResult.resultCount,
          topK: retrievalResult.topK,
          indexModes: retrievalResult.indexModes || {}
        }
      : null,
    evidenceRegistry: {
      schemaVersion: evidenceRegistry?.schemaVersion || null,
      entryCount: evidenceRegistry?.entryCount || 0,
      batchCount: evidenceRegistry?.batchCount || 0
    }
  };
}

function buildProductBridge({
  candidatePool = null,
  semanticGrading = null,
  buildStrategyDraft = null,
  knowledgeBase = null,
  patchCandidate = null,
  directiveCandidate = null,
  blueprintCandidate = null,
  assetGraphCandidate = null,
  assetBundleCandidate = null,
  descriptorBundle = null,
  registryIndex = null,
  deliveryContractGate = null,
  reviewEvaluation = null,
  reviewWorkbenchViewModel = null,
  pdeInputContract = null,
  packPrdDraft = null
}) {
  return {
    candidatePool: {
      candidateCount: countCandidates(candidatePool),
      reviewRequiredCount: (candidatePool?.reviewRequiredItems || []).length
    },
    semanticGrading: {
      gradedCandidateCount: (semanticGrading?.gradedCandidates || []).length,
      readyForPdeReviewCount: semanticGrading?.gradingSummary?.readyForPdeReviewCount || 0,
      eligibleAfterPdeReview: semanticGrading?.dpfReadiness?.eligibleAfterPdeReview || 0
    },
    pdeDecision: {
      candidateDecisionCount: (buildStrategyDraft?.candidateDecisions || []).length,
      policyContextCount: buildStrategyDraft?.policyContextSummary?.contextCount || 0,
      trustLayerSummary: buildStrategyDraft?.trustLayerSummary || null
    },
    businessKnowledgeBase: {
      isolated: knowledgeBase?.isolationBoundary?.isolated || false,
      knowledgeCollectionsSummary: knowledgeBase?.knowledgeCollectionsSummary || {},
      knowledgeObjectCount: knowledgeBase?.knowledgeObjectSummary?.totalObjects || 0,
      prdBridgeReady: knowledgeBase?.knowledgePipeline?.prdBridge?.readyForPrdDraft || false
    },
    pdeInputContract: pdeInputContract
      ? {
          schemaVersion: pdeInputContract.schemaVersion,
          taskCount: Object.values(pdeInputContract.pdeTasks || {}).reduce(
            (count, item) => count + (Array.isArray(item) ? item.length : 0),
            0
          )
        }
      : null,
    packPrdDraft: packPrdDraft
      ? {
          schemaVersion: packPrdDraft.schemaVersion,
          evidenceCount: packPrdDraft.knowledgeInputs?.evidenceCount || 0,
          packId: packPrdDraft.packCandidate?.packId || null
        }
      : null,
    dpfCandidate: {
      candidateChangeCount: (patchCandidate?.candidateChanges || []).length,
      sourceCandidateCompilationQueueCount:
        patchCandidate?.candidateCompilationIntake?.sourceQueueCounts?.candidateCompilationQueueCount || 0,
      consumedDecisionCount: patchCandidate?.candidateCompilationIntake?.consumedDecisionCount || 0,
      queueIntegrityPassed: patchCandidate?.candidateCompilationIntake?.queueIntegrityPassed === true,
      targetPackAreaSuggestionCount: (patchCandidate?.targetPackAreaSuggestions || []).length,
      sourceBuildStrategySchemaVersion: patchCandidate?.sourceBuildStrategyRef?.schemaVersion || null,
      trustLayerSummary: patchCandidate?.trustLayerSummary || null
    },
    dpaAssembly: {
      directiveCount: (directiveCandidate?.suggestedDirectives?.desiredDeliveryModes || []).length
        + (directiveCandidate?.suggestedDirectives?.desiredBindingTypes || []).length
        + (directiveCandidate?.suggestedDirectives?.targetSystems || []).length,
      compilationGateStatus: blueprintCandidate?.compilationGate?.status || null,
      assetFamilyCount: (blueprintCandidate?.assetFamilies || []).length,
      deliverySurfaceCount: (blueprintCandidate?.deliverySurfaces || []).length,
      bindingSlotCount: (blueprintCandidate?.bindingSlots || []).length,
      assetGraphNodeCount: (assetGraphCandidate?.graph?.nodes || []).length,
      assetGraphEdgeCount: (assetGraphCandidate?.graph?.edges || []).length,
      bundleBindingEntryCount: (assetBundleCandidate?.manifest?.bindingEntries || []).length,
      bundleDeliveryEntryCount: (assetBundleCandidate?.manifest?.deliveryEntries || []).length
    },
    deliveryContracts: {
      descriptorSchemaVersion: descriptorBundle?.schemaVersion || null,
      registryIndexSchemaVersion: registryIndex?.schemaVersion || null,
      formalAdmissionStatus: deliveryContractGate?.status || null,
      finalSynthesisStatus: deliveryContractGate?.finalSynthesisStatus || null,
      canEnterRegistryIndex: deliveryContractGate?.canEnterRegistryIndex === true,
      nodeBindingCount: descriptorBundle?.runtimeBindingSummary?.nodeBindingCount || 0,
      descriptorReady: Boolean(descriptorBundle?.formalPackDescriptor?.assetRefs?.packProfile),
      registryDescriptorCount: (registryIndex?.descriptors || []).length,
      pendingGovernanceGateCount: deliveryContractGate?.pendingGovernanceGateCount || 0,
      unboundBindingCount: deliveryContractGate?.unboundBindingCount || 0,
      blockedReason: deliveryContractGate?.blockedReason || null
    },
    reviewEvaluation: {
      status: reviewEvaluation?.reviewDecision?.status || null,
      pendingApprovalCount: reviewEvaluation?.publishReadiness?.pendingApprovalCount || 0,
      blockedReleaseCount: reviewEvaluation?.publishReadiness?.blockedReleaseCount || 0
    },
    workbenchViewModel: {
      headline: reviewWorkbenchViewModel?.headline?.title || null,
      priorityQueueCount: (reviewWorkbenchViewModel?.priorityQueue || []).length,
      actionGroupCount: (reviewWorkbenchViewModel?.actionGroups || []).length
    }
  };
}

function buildGovernanceLayer({
  knowledgeBase = null,
  semanticGrading = null,
  reviewEvaluation = null
}) {
  return {
    humanReviewRequired: true,
    knowledgeQueue: knowledgeBase?.governanceQueue || {},
    semanticQueue: {
      conflictFindingCount: (semanticGrading?.conflictFindings || []).length,
      evidenceGapCount: (semanticGrading?.evidenceGaps || []).length,
      boundaryQuestionCount: (semanticGrading?.boundaryQuestions || []).length,
      humanReviewQueueCount: (semanticGrading?.humanReviewQueue || []).length
    },
    reviewQueue: {
      approvalQueueCount: (reviewEvaluation?.approvalQueue || []).length,
      evidenceReviewCount: (reviewEvaluation?.evidenceReviewItems || []).length,
      boundaryReviewCount: (reviewEvaluation?.boundaryReviewItems || []).length,
      conflictReviewCount: (reviewEvaluation?.conflictReviewItems || []).length,
      blockedReleaseCount: (reviewEvaluation?.blockedReleaseItems || []).length
    }
  };
}

function buildMemoryAndStorage({
  registryRoot = null,
  outputDir = null,
  sourceRegistry = null,
  evidenceRegistry = null,
  descriptorBundle = null,
  registryIndex = null,
  reviewWorkbenchViewModel = null
}) {
  return {
    persistenceMode: registryRoot || outputDir ? "file_backed" : "ephemeral",
    registryRoot: registryRoot || null,
    outputDir: outputDir || null,
    persistedArtifacts: [
      sourceRegistry ? "source-registry.json" : null,
      evidenceRegistry ? "evidence-registry.json" : null,
      outputDir ? "dkb-source-candidate-pool.json" : null,
      outputDir ? "pde-semantic-grading.json" : null,
      outputDir ? "dkb-business-knowledge-base.json" : null,
      outputDir ? "dpf-pack-patch-candidate.json" : null,
      outputDir ? "dpa-blueprint-directives-candidate.json" : null,
      outputDir ? "dpa-pack-blueprint-candidate.json" : null,
      outputDir ? "dpa-pack-asset-graph-candidate.json" : null,
      outputDir ? "dpa-pack-asset-bundle-candidate.json" : null,
      outputDir ? "dpa-delivery-contract-gate.json" : null,
      descriptorBundle?.output?.filePath ? path.basename(descriptorBundle.output.filePath) : null,
      registryIndex?.output?.filePath ? path.basename(registryIndex.output.filePath) : null,
      outputDir ? "pack-review-evaluation.json" : null,
      outputDir && reviewWorkbenchViewModel ? "pack-review-workbench-view-model.json" : null,
      outputDir ? "dkb-maturity-baseline.json" : null
    ].filter(Boolean),
    sourceRegistryState: {
      entryCount: sourceRegistry?.entryCount || 0,
      batchCount: sourceRegistry?.batchCount || 0
    },
    evidenceRegistryState: {
      entryCount: evidenceRegistry?.entryCount || 0,
      batchCount: evidenceRegistry?.batchCount || 0
    }
  };
}

function buildCapabilityStatus({
  sourceLayer = null,
  retrievalLayer = null,
  productBridge = null,
  governanceLayer = null,
  memoryAndStorage = null
}) {
  return [
    {
      capabilityId: "source_ingestion",
      status: sourceLayer?.sourceDocumentCount > 0 ? "ready" : "missing",
      reason: sourceLayer?.sourceDocumentCount > 0
        ? "已经能把企业资料导入为统一 Markdown 知识源。"
        : "当前没有可验证的资料输入。"
    },
    {
      capabilityId: "connector_slot",
      status: (sourceLayer?.connector?.supportedConnectorTypes || []).length >= 4 ? "ready" : "partial",
      reason: "已支持 Obsidian Markdown、docx、目录级文档和网页导入。"
    },
    {
      capabilityId: "registry_persistence",
      status: sourceLayer?.registry?.enabled ? "ready" : "partial",
      reason: sourceLayer?.registry?.enabled
        ? "当前基线已接入来源注册与版本追踪。"
        : "当前这次运行没有启用文件持久化，只能视为临时态。"
    },
    {
      capabilityId: "keyword_rag",
      status: retrievalLayer?.keywordIndex?.enabled ? "ready" : "missing",
      reason: retrievalLayer?.keywordIndex?.enabled
        ? "关键词检索已就绪。"
        : "关键词检索还没有建立。"
    },
    {
      capabilityId: "vector_rag",
      status: retrievalLayer?.vectorIndex?.enabled
        ? "ready"
        : retrievalLayer?.vectorIndex?.requested
          ? "partial"
          : "partial",
      reason: retrievalLayer?.vectorIndex?.enabled
        ? "向量检索已真正建索引。"
        : "向量检索接口已预留，但当前运行没有得到有效 embedding 向量。"
    },
    {
      capabilityId: "business_knowledge_base",
      status: productBridge?.businessKnowledgeBase?.knowledgeCollectionsSummary ? "ready" : "missing",
      reason: "候选知识已经能整理成 tenant / project / domain 隔离的业务知识库。"
    },
    {
      capabilityId: "knowledge_object_layer",
      status: Number(productBridge?.businessKnowledgeBase?.knowledgeObjectCount || 0) > 0 ? "ready" : "partial",
      reason: Number(productBridge?.businessKnowledgeBase?.knowledgeObjectCount || 0) > 0
        ? "当前 DKB 已经能把资料进一步整理成通用知识对象，而不只是句子候选。"
        : "当前仍以句子候选为主，知识对象层还没有形成稳定输出。"
    },
    {
      capabilityId: "pde_bridge",
      status: productBridge?.semanticGrading?.gradedCandidateCount > 0 ? "ready" : "partial",
      reason: "DKB 候选池已经能进入 PDE 语义分级。"
    },
    {
      capabilityId: "dpf_bridge",
      status: productBridge?.dpfCandidate?.candidateChangeCount > 0 ? "ready" : "partial",
      reason: "PDE 审查结果已经能进入 DPF 候选编译层。"
    },
    {
      capabilityId: "dpa_bridge",
      status: productBridge?.dpaAssembly?.compilationGateStatus === "ready_for_blueprint_compilation"
        ? "ready"
        : productBridge?.dpaAssembly?.assetFamilyCount > 0
          ? "partial"
          : "partial",
      reason: productBridge?.dpaAssembly?.compilationGateStatus === "ready_for_blueprint_compilation"
        ? "候选变更已经能继续进入 Blueprint、资产图和资产包装配层。"
        : "DPA 装配层已经接上，但当前候选还没有稳定推进到完整 Blueprint 装配。"
    },
    {
      capabilityId: "delivery_contract_bundle",
      status: productBridge?.deliveryContracts?.descriptorReady
        && productBridge?.deliveryContracts?.registryDescriptorCount > 0
        ? "ready"
        : "partial",
      reason: productBridge?.deliveryContracts?.descriptorReady
        && productBridge?.deliveryContracts?.registryDescriptorCount > 0
        ? "已经能把装配结果整理成 formal descriptor 与 registry index。"
        : productBridge?.deliveryContracts?.blockedReason
          ? `formal descriptor 仍被阻断：${productBridge.deliveryContracts.blockedReason}`
          : "formal descriptor 与 registry index 还没有稳定形成。"
    },
    {
      capabilityId: "binding_contract_layer",
      status: productBridge?.dpaAssembly?.bindingSlotCount > 0 ? "ready" : "partial",
      reason: productBridge?.dpaAssembly?.bindingSlotCount > 0
        ? "已具备通用 binding slot 与 binding contract 结构。"
        : "绑定合同层还没有形成稳定输出。"
    },
    {
      capabilityId: "review_governance",
      status: governanceLayer?.reviewQueue?.approvalQueueCount >= 0 ? "ready" : "missing",
      reason: "已经具备证据、边界、冲突和审批队列的建包期治理能力。"
    },
    {
      capabilityId: "workbench_projection",
      status: productBridge?.workbenchViewModel?.actionGroupCount > 0 ? "ready" : "partial",
      reason: "已经能把审查对象翻译成前端可直接消费的工作台视图。"
    },
    {
      capabilityId: "external_agent_harness",
      status: "partial",
      reason: productBridge?.dpaAssembly?.bindingSlotCount > 0
        ? "当前前置链已能表达 agent harness 绑定槽位，但还没有独立的执行协议与权限模型。"
        : "当前 DKB 已能作为 build-time 输入底座，但还没有独立的通用 agent harness 插拔合同。"
    },
    {
      capabilityId: "enterprise_api_bridge",
      status: "partial",
      reason: productBridge?.dpaAssembly?.bindingSlotCount > 0
        ? "当前已能表达 external API 交付与绑定意图，但企业软件 API 级接入还需要单独的连接器与权限模型。"
        : "当前主要覆盖文档资料接入，企业软件 API 级接入还需要单独的连接器与权限模型。"
    },
    {
      capabilityId: "runtime_boundary",
      status: "ready",
      reason: "DKB 仍然严格停留在建包期，没有写回 runtime 主链。"
    },
    {
      capabilityId: "persistent_memory",
      status: memoryAndStorage?.persistenceMode === "file_backed" ? "ready" : "partial",
      reason: memoryAndStorage?.persistenceMode === "file_backed"
        ? "当前运行已具备可持续追溯的文件态知识与证据记录。"
        : "当前运行是临时态，适合试跑，不适合长期企业知识运营。"
    }
  ];
}

function buildMaturityGaps({
  sourceLayer = null,
  retrievalLayer = null,
  knowledgeBase = null,
  semanticGrading = null,
  productBridge = null,
  reviewEvaluation = null,
  memoryAndStorage = null
}) {
  const gaps = [];

  if (!sourceLayer?.registry?.enabled) {
    gaps.push({
      gapId: "missing_file_backed_registry",
      severity: "high",
      layer: "memory_and_storage",
      message: "当前没有启用 registryRoot 或 outputDir，企业级 DKB 还缺长期追溯与版本治理支点。",
      suggestedAction: "为每个 tenant / project 配置固定 registryRoot 与 outputDir。"
    });
  }

  if (!retrievalLayer?.vectorIndex?.enabled) {
    gaps.push({
      gapId: "vector_retrieval_not_active",
      severity: "medium",
      layer: "retrieval",
      message: "向量检索接口已经存在，但本次运行没有形成真实向量索引。",
      suggestedAction: "接入稳定 embedding 配置，并把向量索引与检索纳入标准建包流程。"
    });
  }

  if (!knowledgeBase?.isolationBoundary?.isolated) {
    gaps.push({
      gapId: "knowledge_scope_not_isolated",
      severity: "high",
      layer: "knowledge",
      message: "当前知识集没有通过 tenant / project / domain 的隔离检查，不能视为正式企业知识库。",
      suggestedAction: "先拆分混入资料，再重新生成知识库。"
    });
  }

  if ((semanticGrading?.evidenceGaps || []).length > 0) {
    gaps.push({
      gapId: "evidence_gaps_pending",
      severity: "medium",
      layer: "governance",
      message: `当前仍有 ${(semanticGrading.evidenceGaps || []).length} 个候选存在证据缺口。`,
      suggestedAction: "把补证据链接进 DKB 的自动治理阶段，而不是停在人工列表。"
    });
  }

  if ((semanticGrading?.conflictFindings || []).length > 0) {
    gaps.push({
      gapId: "conflict_findings_pending",
      severity: "medium",
      layer: "governance",
      message: `当前仍有 ${(semanticGrading.conflictFindings || []).length} 个候选存在冲突待审。`,
      suggestedAction: "补多角色冲突审查合同，让 agent 或人工可以在 DKB 审查层处理冲突。"
    });
  }

  if ((reviewEvaluation?.blockedReleaseItems || []).length > 0) {
    gaps.push({
      gapId: "blocked_release_items_present",
      severity: "high",
      layer: "product_bridge",
      message: `当前仍有 ${(reviewEvaluation.blockedReleaseItems || []).length} 个阻断项，说明建包结果还不能往下继续推进。`,
      suggestedAction: "先消除阻断项，再考虑把候选推进到更正式的建包阶段。"
    });
  }

  if (productBridge?.dpaAssembly?.compilationGateStatus !== "ready_for_blueprint_compilation") {
    gaps.push({
      gapId: "dpa_assembly_not_ready",
      severity: "medium",
      layer: "assembly",
      message: "当前候选还没有稳定进入 DPA Blueprint 装配状态。",
      suggestedAction: "先消除候选阻断项，再把 Blueprint、资产图和资产包纳入标准建包出口。"
    });
  }

  if (!productBridge?.deliveryContracts?.descriptorReady || productBridge?.deliveryContracts?.registryDescriptorCount === 0) {
    gaps.push({
      gapId: "delivery_contract_bundle_incomplete",
      severity: "medium",
      layer: "assembly",
      message: productBridge?.deliveryContracts?.blockedReason
        ? `formal descriptor 或 registry index 仍被阻断：${productBridge.deliveryContracts.blockedReason}`
        : "formal descriptor 或 registry index 还没有形成稳定交付合同。",
      suggestedAction: "把 DPA 的 descriptor 与 registry index 视为前置链标准出口，而不是临时附属产物。"
    });
  }

  if (memoryAndStorage?.persistenceMode !== "file_backed") {
    gaps.push({
      gapId: "memory_mode_ephemeral",
      severity: "medium",
      layer: "memory_and_storage",
      message: "当前知识状态还是临时内存态，不适合作为企业长期知识运营底座。",
      suggestedAction: "开启固定输出目录，并把 DKB 产物纳入项目级知识目录。"
    });
  }

  gaps.push({
    gapId: "agent_harness_contract_missing",
    severity: "medium",
    layer: "extension",
    message: "通用 agent harness 插拔合同还没有成为 DKB 正式对象的一部分。",
    suggestedAction: "补 agent harness skill / connector / review contract，让 DKB 成为多 agent 的公共知识底座。"
  });

  gaps.push({
    gapId: "enterprise_api_connector_missing",
    severity: "medium",
    layer: "extension",
    message: "企业软件 API 级连接器还没有形成统一接入层。",
    suggestedAction: "把 CRM、文档系统、IM、工单、内部 CMS 等 API 适配为标准 connector。"
  });

  return gaps;
}

function buildNextBuildPhases() {
  return [
    {
      phaseId: "phase_1_file_backed_dkb",
      status: "next",
      goal: "把 DKB 固定成 tenant / project 级文件态知识底座。"
    },
    {
      phaseId: "phase_2_active_retrieval",
      status: "next",
      goal: "把 embedding / hybrid retrieval / 补证据链接成标准能力，而不是可选试跑。"
    },
    {
      phaseId: "phase_3_conflict_and_evidence_governance",
      status: "next",
      goal: "把证据缺口与冲突审查做成 DKB 内建治理合同。"
    },
    {
      phaseId: "phase_4_dpa_delivery_contracts",
      status: "next",
      goal: "把 DPA 产物固定成 descriptor、registry、binding contract 的标准交付出口。"
    },
    {
      phaseId: "phase_5_agent_harness_plugability",
      status: "next",
      goal: "让 Hermes 或其他 agent harness 直接以 DKB 为共享知识底座建立、审查和优化 pack。"
    },
    {
      phaseId: "phase_6_enterprise_connector_ecosystem",
      status: "next",
      goal: "扩成企业软件 API、外部 CLI、技能插件和行业系统的通用接入层。"
    }
  ];
}

function buildDeliveryContractGate({
  assetBundleCandidate = null,
  descriptorBundle = null,
  registryIndex = null,
  blockedReason = null
} = {}) {
  const finalSynthesisReadiness = assetBundleCandidate?.bundleSummary?.finalSynthesisReadiness || null;
  const pendingGovernanceGateCount = Number(finalSynthesisReadiness?.pendingGovernanceGateCount || 0);
  const unboundBindingCount = Number(finalSynthesisReadiness?.unboundBindingCount || 0);
  const descriptorAdmission = descriptorBundle?.formalAdmissionSummary || null;

  return {
    status: descriptorAdmission?.status
      || (blockedReason ? "blocked_for_registry_admission" : null),
    finalSynthesisStatus: finalSynthesisReadiness?.status || null,
    canEnterRegistryIndex: descriptorAdmission?.canEnterRegistryIndex === true,
    pendingGovernanceGateCount,
    unboundBindingCount,
    registryDescriptorCount: (registryIndex?.descriptors || []).length,
    blockedReason: blockedReason || null
  };
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_dkb_maturity_baseline_only",
    canAffectPack: false,
    canPublishPack: false,
    canEnterRuntimeMainline: false,
    requiresHumanReview: true,
    forbiddenActions: [
      "不得直接改正式 Pack。",
      "不得把 DKB 候选直接注入运行期主链。",
      "不得跳过证据、边界和冲突审查。",
      "不得把建包期知识对象当成运行期强规则。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      maturityScope: "当前对象只评估 DKB 建包期成熟度，不进入 PMA、TR 或 runtime-v2。",
      productBoundary: "DKB 是可信知识中继层，不是运行时执行器。"
    }
  };
}

function buildSummary({
  sourceLayer = null,
  retrievalLayer = null,
  productBridge = null,
  capabilityStatus = [],
  maturityGaps = []
}) {
  const readyCount = capabilityStatus.filter((item) => item.status === "ready").length;
  const partialCount = capabilityStatus.filter((item) => item.status === "partial").length;
  const missingCount = capabilityStatus.filter((item) => item.status === "missing").length;
  let maturityLabel = "基础未成型";

  if (readyCount >= 11 && missingCount === 0) {
    maturityLabel = "成熟前置链 DKB";
  } else if (readyCount >= 8) {
    maturityLabel = "可用前置链 DKB";
  }

  return {
    maturityLabel,
    sourceDocumentCount: sourceLayer?.sourceDocumentCount || 0,
    retrievalStatus: retrievalLayer?.retrievalStatus || "not_ready",
    candidateCount: productBridge?.candidatePool?.candidateCount || 0,
    gradedCandidateCount: productBridge?.semanticGrading?.gradedCandidateCount || 0,
    capabilityTotals: {
      ready: readyCount,
      partial: partialCount,
      missing: missingCount
    },
    openGapCount: maturityGaps.length
  };
}

async function buildDkbMaturityBaseline({
  sourceRoot,
  connector = null,
  registryRoot = null,
  sourceOptions = {},
  chunkStrategy = {},
  outputDir = null,
  batchId = null,
  query = null,
  filters = {},
  topK = 5,
  embedding = {},
  packCandidate = null,
  failureCases = [],
  fetchFn = globalThis.fetch,
  now = () => new Date(),
  embeddingClient = null,
  connectorClients = {}
}) {
  const generatedAt = now().toISOString();
  const activeBatchId = batchId || createBatchId("dkb_maturity");
  const resolvedRegistryRoot = registryRoot ? path.resolve(registryRoot) : outputDir ? path.resolve(outputDir) : null;
  const persistedState = loadRegistryState(resolvedRegistryRoot);
  const connectorExecution = await runSourceConnector({
    sourceRoot,
    connector,
    outputDir,
    fetchFn,
    sourceOptions,
    now,
    connectorClients
  });
  const sourceIntake = connectorExecution?.sourceIntakeItem || null;
  const connectorOutput = connectorExecution?.connectorOutput || null;
  const ingestionPlan = resolveConnectorIngestionPlan({
    sourceRoot,
    connectorOutput,
    sourceIntakeItem: sourceIntake
  });
  const ingestionRoots = ingestionPlan.ingestionRoots;
  const documents = ingestionRoots.flatMap((ingestionRoot) => ingestObsidianMarkdownDirectory({
    sourceRoot: ingestionRoot,
    sourceType: sourceOptions.sourceType || "note",
    authorityLevel: sourceOptions.authorityLevel || "C",
    tags: sourceOptions.tags || [],
    scopeMetadata: buildScopeMetadata(sourceOptions),
    ignoredDirs: sourceOptions.ignoredDirs || [],
    now
  }));
  const sourceRegistry = buildSourceRegistry(documents, {
    previousRegistry: persistedState.sourceRegistry,
    batchId: activeBatchId,
    generatedAt
  });
  const chunks = buildKnowledgeChunks({
    documents,
    chunkStrategy
  });
  const resolvedEmbeddingClient = resolveEmbeddingClient({
    embeddingOptions: embedding,
    providedEmbeddingClient: embeddingClient,
    fetchFn
  });
  const index = await buildKnowledgeIndex({
    chunks,
    embeddingClient: resolvedEmbeddingClient,
    embeddingBatchSize: embedding?.batchSize || null
  });
  const retrievalResult = query
    ? await retrieveEvidence({
        query,
        filters,
        topK,
        index,
        embeddingClient: resolvedEmbeddingClient,
        sourceRegistry
      })
    : null;
  const evidenceRegistry = retrievalResult
    ? buildEvidenceRegistry({
        retrievalResult,
        sourceRegistry,
        previousEvidenceRegistry: persistedState.evidenceRegistry,
        batchId: activeBatchId,
        generatedAt
      })
    : persistedState.evidenceRegistry || null;

  persistRegistryState({
    registryRoot: resolvedRegistryRoot,
    sourceRegistry,
    evidenceRegistry
  });

  const candidatePoolResult = buildDkbSourceCandidatePool({
    sourceDocuments: documents,
    knowledgeChunks: chunks,
    sourceRegistry,
    connectorOutput,
    batchId: activeBatchId,
    registryRoot: resolvedRegistryRoot,
    sourceOptions,
    generatedAt,
    outputDir
  });
  const semanticGradingResult = buildPdeSemanticGrading({
    candidatePool: candidatePoolResult.candidatePool,
    generatedAt,
    outputDir,
    sourceMode: "source_root"
  });
  const knowledgeBaseResult = buildDkbBusinessKnowledgeBase({
    candidatePool: candidatePoolResult.candidatePool,
    semanticGrading: semanticGradingResult.semanticGrading,
    sourceDocuments: documents,
    sourceRegistry,
    sourceOptions,
    batchId: activeBatchId,
    registryRoot: resolvedRegistryRoot,
    generatedAt,
    outputDir
  });
  let pdeInputContract = null;
  let packPrdDraft = null;
  if (retrievalResult) {
    const derivedPackCandidate = buildDerivedPackCandidate({
      packCandidate,
      query
    }, knowledgeBaseResult.knowledgeBase);
    const ruleLifecycleIndex = buildRuleLifecycleIndex(knowledgeBaseResult.knowledgeBase);
    const ruleGovernanceLoopIndex = buildRuleGovernanceLoopIndex(knowledgeBaseResult.knowledgeBase);
    pdeInputContract = draftPdeInputContract({
      packCandidate: derivedPackCandidate,
      sourceDocuments: documents,
      knowledgeChunks: chunks,
      retrievalResult,
      knowledgeBase: knowledgeBaseResult.knowledgeBase,
      sourceRegistry,
      evidenceRegistry,
      failureCases,
      ruleLifecycleIndex,
      ruleGovernanceLoopIndex,
      generatedAt
    });
    packPrdDraft = draftPackPrd({
      packCandidate: derivedPackCandidate,
      query,
      retrievalResult,
      pdeInputContract,
      generatedAt
    });
  }
  const buildStrategyDraftResult = buildPdeBuildStrategyDraft({
    semanticGrading: semanticGradingResult.semanticGrading,
    pdeInputContract,
    generatedAt,
    outputDir,
    sourceMode: "semantic_grading"
  });
  const patchCandidateResult = buildDpfPackPatchCandidate({
    buildStrategyDraft: buildStrategyDraftResult.buildStrategyDraft,
    generatedAt,
    outputDir,
    sourceMode: "build_strategy_draft"
  });
  const directiveCandidateResult = buildBlueprintDirectivesCandidate({
    candidatePool: candidatePoolResult.candidatePool,
    patchCandidate: patchCandidateResult.patchCandidate,
    sourceRoot,
    generatedAt,
    outputDir,
    sourceMode: "patch_candidate"
  });
  const blueprintCandidateResult = buildPackBlueprintCandidate({
    patchCandidate: patchCandidateResult.patchCandidate,
    candidatePool: candidatePoolResult.candidatePool,
    directiveCandidate: directiveCandidateResult.directiveCandidate,
    sourceRoot,
    generatedAt,
    outputDir,
    sourceMode: "patch_candidate"
  });
  const assetGraphCandidateResult = buildPackAssetGraphCandidate({
    blueprintCandidate: blueprintCandidateResult.blueprintCandidate,
    generatedAt,
    outputDir,
    sourceMode: "blueprint_candidate"
  });
  const assetBundleCandidateResult = buildPackAssetBundleCandidate({
    blueprintCandidate: blueprintCandidateResult.blueprintCandidate,
    assetGraphCandidate: assetGraphCandidateResult.assetGraphCandidate,
    generatedAt,
    outputDir,
    sourceMode: "asset_graph_candidate"
  });
  const descriptorPackId = blueprintCandidateResult.blueprintCandidate?.packIdentity?.packId
    || patchCandidateResult.patchCandidate?.packCandidate?.packId
    || "generic_pack_candidate";
  let descriptorBundleResult = null;
  let registryIndexResult = null;
  let deliveryContractBlockedReason = null;
  try {
    descriptorBundleResult = buildFormalPackDescriptorBundle({
      packId: descriptorPackId,
      assetBundleCandidate: assetBundleCandidateResult.assetBundleCandidate,
      runtimeAssetRefs: buildBuildtimeRuntimeAssetRefs(descriptorPackId),
      generatedAt,
      outputDir
    });
    registryIndexResult = buildFormalPackRegistryIndex({
      descriptors: [
        buildBuildtimeDescriptorRegistryEntry(descriptorBundleResult.descriptorBundle)
      ],
      generatedAt,
      outputDir
    });
  } catch (error) {
    deliveryContractBlockedReason = error.message;
  }
  const deliveryContractGate = buildDeliveryContractGate({
    assetBundleCandidate: assetBundleCandidateResult.assetBundleCandidate,
    descriptorBundle: descriptorBundleResult?.descriptorBundle || null,
    registryIndex: registryIndexResult?.registryIndex || null,
    blockedReason: deliveryContractBlockedReason
  });
  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "dpa-delivery-contract-gate.json"), deliveryContractGate);
  }
  const reviewEvaluationResult = buildPackReviewEvaluation({
    patchCandidate: patchCandidateResult.patchCandidate,
    buildStrategyDraft: buildStrategyDraftResult.buildStrategyDraft,
    generatedAt,
    outputDir,
    sourceMode: "semantic_grading"
  });
  const reviewWorkbenchViewModelResult = buildPackReviewWorkbenchViewModel({
    reviewEvaluation: reviewEvaluationResult.reviewEvaluation,
    generatedAt,
    outputDir,
    sourceMode: "review_evaluation"
  });
  if (outputDir && pdeInputContract && packPrdDraft) {
    writeJsonFile(path.join(path.resolve(outputDir), "pde-input-contract.json"), pdeInputContract);
    writeJsonFile(path.join(path.resolve(outputDir), "pack-prd-draft.json"), packPrdDraft);
  }

  const sourceLayer = buildSourceLayer({
    sourceIntake,
    documents,
    connectorOutput,
    sourceRegistry,
    candidatePool: candidatePoolResult.candidatePool,
    registryRoot: resolvedRegistryRoot
  });
  const retrievalLayer = buildRetrievalLayer({
    index,
    retrievalResult,
    evidenceRegistry,
    embeddingRequested: embedding?.enabled === true
  });
  const productBridge = buildProductBridge({
    candidatePool: candidatePoolResult.candidatePool,
    semanticGrading: semanticGradingResult.semanticGrading,
    buildStrategyDraft: buildStrategyDraftResult.buildStrategyDraft,
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    patchCandidate: patchCandidateResult.patchCandidate,
    directiveCandidate: directiveCandidateResult.directiveCandidate,
    blueprintCandidate: blueprintCandidateResult.blueprintCandidate,
    assetGraphCandidate: assetGraphCandidateResult.assetGraphCandidate,
    assetBundleCandidate: assetBundleCandidateResult.assetBundleCandidate,
    descriptorBundle: descriptorBundleResult?.descriptorBundle || null,
    registryIndex: registryIndexResult?.registryIndex || null,
    deliveryContractGate,
    reviewEvaluation: reviewEvaluationResult.reviewEvaluation,
    reviewWorkbenchViewModel: reviewWorkbenchViewModelResult.viewModel,
    pdeInputContract,
    packPrdDraft
  });
  const governanceLayer = buildGovernanceLayer({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticGradingResult.semanticGrading,
    reviewEvaluation: reviewEvaluationResult.reviewEvaluation
  });
  const memoryAndStorage = buildMemoryAndStorage({
    registryRoot: resolvedRegistryRoot,
    outputDir,
    sourceRegistry,
    evidenceRegistry,
    descriptorBundle: descriptorBundleResult?.descriptorBundle || null,
    registryIndex: registryIndexResult?.registryIndex || null,
    reviewWorkbenchViewModel: reviewWorkbenchViewModelResult.viewModel
  });
  const capabilityStatus = buildCapabilityStatus({
    sourceLayer,
    retrievalLayer,
    productBridge,
    governanceLayer,
    memoryAndStorage
  });
  const maturityGaps = buildMaturityGaps({
    sourceLayer,
    retrievalLayer,
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticGradingResult.semanticGrading,
    productBridge,
    reviewEvaluation: reviewEvaluationResult.reviewEvaluation,
    memoryAndStorage
  });
  const nextBuildPhases = buildNextBuildPhases();
  const summary = buildSummary({
    sourceLayer,
    retrievalLayer,
    productBridge,
    capabilityStatus,
    maturityGaps
  });

  const baseline = {
    schemaVersion: "tad_os_dkb_maturity_baseline_v1",
    generatedBy: "Kepler",
    generatedAt,
    summary,
    sourceLayer,
    knowledgeLayer: {
      knowledgeScope: knowledgeBaseResult.knowledgeScope,
      sourceCatalog: knowledgeBaseResult.sourceCatalog,
      knowledgeCollectionsSummary: knowledgeBaseResult.knowledgeCollectionsSummary,
      isolationBoundary: knowledgeBaseResult.isolationBoundary,
      knowledgePipeline: knowledgeBaseResult.knowledgeBase.knowledgePipeline
    },
    retrievalLayer,
    productBridge,
    governanceLayer,
    memoryAndStorage,
    capabilityStatus,
    maturityGaps,
    nextBuildPhases,
    safetyBoundary: buildSafetyBoundary(),
    diagnostics: {
      batchId: activeBatchId,
      registryRoot: resolvedRegistryRoot,
      outputDir: outputDir || null,
      sourceIntakeId: sourceIntake?.sourceIntakeId || null,
      sourceIntakeType: sourceIntake?.connectorType || null,
      retrievalQueryProvided: Boolean(query),
      runtimeTouched: false
    }
  };

  if (outputDir) {
    if (sourceIntake) {
      writeJsonFile(path.join(path.resolve(outputDir), "source-intake.json"), sourceIntake);
    }
    writeJsonFile(path.join(path.resolve(outputDir), "connector-ingestion-plan.json"), ingestionPlan);
    writeJsonFile(path.join(path.resolve(outputDir), "dkb-maturity-baseline.json"), baseline);
  }

  return {
    baseline,
    summary,
    capabilityStatus,
    maturityGaps,
    nextBuildPhases
  };
}

module.exports = {
  buildDkbMaturityBaseline
};
