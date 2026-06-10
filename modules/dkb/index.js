"use strict";

const { createKeplerDkbAgent } = require("./agents/kepler-agent");
const { ingestObsidianMarkdownDirectory } = require("./connectors/obsidian-markdown-connector");
const { importDocxIntoVaultMarkdown } = require("./connectors/docx-connector");
const { importPdfIntoVaultMarkdown } = require("./connectors/pdf-connector");
const { importDocumentDirectoryIntoVaultMarkdown } = require("./connectors/document-directory-connector");
const { importWebpagesIntoVaultMarkdown } = require("./connectors/webpage-connector");
const {
  runExternalConnector,
  runSourceConnector,
  resolveSourceIntakeSpec,
  resolveConnectorIngestionPlan
} = require("./connectors/connector-registry");
const {
  resolveDatabaseRecordBatchBinding,
  resolveFeishuConnectorBinding,
  resolveDingTalkConnectorBinding,
  resolveDkbConnectorClientBindings,
  createDkbConnectorClients
} = require("./connectors/connector-clients");
const {
  normalizeSourceIntakeItem,
  validateSourceIntakeItem
} = require("./connectors/source-intake-contract");
const { parseMarkdownDocument, splitFrontmatter } = require("./normalization/markdown-frontmatter");
const { buildKnowledgeChunks } = require("./normalization/knowledge-chunker");
const { createArkEmbeddingClient, readEmbeddingConfig } = require("./embedding/ark-embedding-client");
const { buildKnowledgeIndex } = require("./indexes/vector-index");
const { retrieveEvidence } = require("./retrieval/rag-retriever");
const { buildSourceRegistry, buildEvidenceRegistry } = require("./registry/source-registry");
const { draftPackPrd } = require("./product/pack-prd-drafter");
const { draftPdeInputContract, buildWorkbenchViews } = require("./product/pde-input-drafter");
const { buildDkbSourceCandidatePool } = require("./product/source-candidate-pool");
const {
  buildDkbSourceScopeSuggestion,
  buildDkbBusinessKnowledgeBase,
  buildGovernanceResolutionZone,
  buildKnowledgeBaseWithGovernanceResolution
} = require("./product/business-knowledge-base");
const { buildDkbMaturityBaseline } = require("./product/dkb-maturity-baseline");
const {
  ingestProjectGovernanceSources,
  retrieveGovernanceEvidence,
  buildProjectGovernancePackSeed,
  buildArchitectureBaselineView,
  buildTaskDecisionView,
  buildValidationEvidenceView,
  buildGovernanceBuildtimeView
} = require("./governance/project-governance-seed");
const {
  buildGovernanceDecisionRubric,
  buildGovernanceRuleCandidateView,
  buildCompiledGovernancePackSeed,
  buildProjectGovernanceDecisionDraft
} = require("./governance/project-governance-decision-draft");
const {
  buildCandidateToContractMapping,
  buildGovernanceCompileContract,
  buildGovernanceReviewBundle,
  buildFormalPackDraftBundle,
  buildProjectGovernanceCompileContract
} = require("./governance/project-governance-compile-contract");
const {
  buildProjectGovernanceSelfAudit,
  inferOutputType,
  normalizeEvidenceRefs,
  deriveConclusion
} = require("./governance/project-governance-self-audit");
const {
  buildDefaultRealGovernanceSamples,
  buildProjectGovernanceRealSampleAudit,
  buildRealSampleAuditSummary
} = require("./governance/project-governance-real-sample-audit");
const {
  buildProjectGovernanceReviewWorkbench
} = require("./governance/project-governance-review-workbench");
const {
  buildActionRules,
  buildRowActionDecisions,
  buildActionQueues,
  buildAggregateDecision,
  buildProjectGovernanceReviewActionContract
} = require("./governance/project-governance-review-action-contract");
const {
  buildLiveSnapshotFromActionContract,
  buildProjectGovernanceLiveReviewWorkbench
} = require("./governance/project-governance-live-review-workbench");
const {
  buildProjectGovernanceWorkbenchViewModel
} = require("./governance/project-governance-workbench-view-model");
const {
  buildProjectGovernanceWorkbenchDetailViewModel
} = require("./governance/project-governance-workbench-detail-view-model");
const {
  buildGovernanceSamplesFromAgentBuses,
  buildSampleFromTask,
  inferOutputType: inferGovernanceSampleOutputType,
  inferEvidenceTier
} = require("./governance/project-governance-sample-pool");

// DKB 对外公开面只暴露知识层和治理层能力。
// PDE / DPF / DPA 的正式公开入口各自在各自模块，避免把 DKB 继续扩成前置链总出口。
module.exports = {
  createKeplerDkbAgent,
  ingestObsidianMarkdownDirectory,
  importDocxIntoVaultMarkdown,
  importPdfIntoVaultMarkdown,
  importDocumentDirectoryIntoVaultMarkdown,
  importWebpagesIntoVaultMarkdown,
  runExternalConnector,
  runSourceConnector,
  resolveSourceIntakeSpec,
  resolveConnectorIngestionPlan,
  resolveDatabaseRecordBatchBinding,
  resolveFeishuConnectorBinding,
  resolveDingTalkConnectorBinding,
  resolveDkbConnectorClientBindings,
  createDkbConnectorClients,
  normalizeSourceIntakeItem,
  validateSourceIntakeItem,
  parseMarkdownDocument,
  splitFrontmatter,
  buildKnowledgeChunks,
  createArkEmbeddingClient,
  readEmbeddingConfig,
  buildKnowledgeIndex,
  retrieveEvidence,
  buildSourceRegistry,
  buildEvidenceRegistry,
  ingestProjectGovernanceSources,
  retrieveGovernanceEvidence,
  buildProjectGovernancePackSeed,
  buildArchitectureBaselineView,
  buildTaskDecisionView,
  buildValidationEvidenceView,
  buildGovernanceBuildtimeView,
  buildGovernanceDecisionRubric,
  buildGovernanceRuleCandidateView,
  buildCompiledGovernancePackSeed,
  buildProjectGovernanceDecisionDraft,
  buildCandidateToContractMapping,
  buildGovernanceCompileContract,
  buildGovernanceReviewBundle,
  buildFormalPackDraftBundle,
  buildProjectGovernanceCompileContract,
  buildProjectGovernanceSelfAudit,
  inferOutputType,
  normalizeEvidenceRefs,
  deriveConclusion,
  buildDefaultRealGovernanceSamples,
  buildProjectGovernanceRealSampleAudit,
  buildRealSampleAuditSummary,
  buildProjectGovernanceReviewWorkbench,
  buildActionRules,
  buildRowActionDecisions,
  buildActionQueues,
  buildAggregateDecision,
  buildProjectGovernanceReviewActionContract,
  buildLiveSnapshotFromActionContract,
  buildProjectGovernanceLiveReviewWorkbench,
  buildProjectGovernanceWorkbenchViewModel,
  buildProjectGovernanceWorkbenchDetailViewModel,
  buildGovernanceSamplesFromAgentBuses,
  buildSampleFromTask,
  inferGovernanceSampleOutputType,
  inferEvidenceTier,
  draftPdeInputContract,
  buildWorkbenchViews,
  buildDkbSourceScopeSuggestion,
  buildDkbSourceCandidatePool,
  buildDkbBusinessKnowledgeBase,
  buildGovernanceResolutionZone,
  buildKnowledgeBaseWithGovernanceResolution,
  buildDkbMaturityBaseline,
  draftPackPrd
};
