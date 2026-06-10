"use strict";

const fs = require("node:fs");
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
  buildProjectGovernancePackSeed,
  ingestProjectGovernanceSources,
  retrieveGovernanceEvidence
} = require("../governance/project-governance-seed");
const {
  buildProjectGovernanceDecisionDraft
} = require("../governance/project-governance-decision-draft");
const {
  buildProjectGovernanceCompileContract
} = require("../governance/project-governance-compile-contract");
const {
  buildProjectGovernanceSelfAudit
} = require("../governance/project-governance-self-audit");
const {
  buildProjectGovernanceRealSampleAudit
} = require("../governance/project-governance-real-sample-audit");
const {
  buildProjectGovernanceReviewWorkbench
} = require("../governance/project-governance-review-workbench");
const {
  buildProjectGovernanceReviewActionContract
} = require("../governance/project-governance-review-action-contract");
const {
  buildProjectGovernanceLiveReviewWorkbench
} = require("../governance/project-governance-live-review-workbench");
const {
  buildProjectGovernanceWorkbenchViewModel
} = require("../governance/project-governance-workbench-view-model");
const {
  buildProjectGovernanceWorkbenchDetailViewModel
} = require("../governance/project-governance-workbench-detail-view-model");
const {
  buildGovernanceSamplesFromAgentBuses
} = require("../governance/project-governance-sample-pool");
const { draftPackPrd, buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { draftPdeInputContract } = require("../product/pde-input-drafter");
const { buildDkbSourceCandidatePool: buildSourceCandidatePoolArtifact } = require("../product/source-candidate-pool");
const {
  buildDkbSourceScopeSuggestion: buildSourceScopeSuggestionArtifact,
  buildDkbBusinessKnowledgeBase: buildBusinessKnowledgeBaseArtifact,
  buildKnowledgeBaseWithGovernanceResolution: buildKnowledgeBaseWithGovernanceResolutionArtifact
} = require("../product/business-knowledge-base");
const { buildDkbMaturityBaseline: buildMaturityBaselineArtifact } = require("../product/dkb-maturity-baseline");
const { buildDkbEvidenceWriteback: buildEvidenceWritebackArtifact } = require("../../pde/evidence-writeback");
const {
  buildPdeSemanticGrading: buildPdeSemanticGradingArtifact
} = require("../../pde/pde-semantic-grading");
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
const {
  createDkbConnectorClients
} = require("../connectors/connector-clients");

function createKeplerDkbAgent(options = {}) {
  const now = options.now || (() => new Date());
  const embeddingClient = options.embeddingClient || null;
  const fetchFn = options.fetchFn || globalThis.fetch || null;
  const connectorClients = options.connectorClients || createDkbConnectorClients({
    bindings: options.connectorClientBindings || {},
    env: options.env || process.env,
    fetchFn
  });

  function resolveEmbeddingClient(embeddingOptions = {}) {
    if (embeddingOptions.enabled === false) {
      return null;
    }
    if (embeddingOptions.client) {
      return embeddingOptions.client;
    }
    if (embeddingClient) {
      return embeddingClient;
    }
    return createArkEmbeddingClient({
      fetchFn: fetchFn || globalThis.fetch,
      config: embeddingOptions.config || options.embeddingConfig || {}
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

  async function runBuildTimeKnowledgeChain(payload = {}) {
    const sourceRoot = payload.sourceRoot;
    const sourceOptions = payload.sourceOptions || {};
    const generatedAt = now().toISOString();
    const batchId = payload.batchId || createBatchId("dkb_run");
    const resolvedRegistryRoot = payload.registryRoot
      ? path.resolve(payload.registryRoot)
      : payload.outputDir ? path.resolve(payload.outputDir) : null;
    const persistedState = loadRegistryState(resolvedRegistryRoot);
    const connectorExecution = await runSourceConnector({
      sourceRoot,
      connector: payload.connector || null,
      outputDir: payload.outputDir || null,
      fetchFn,
      sourceOptions,
      now,
      connectorClients: payload.connectorClients || connectorClients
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
      batchId,
      generatedAt
    });
    const chunks = buildKnowledgeChunks({
      documents,
      chunkStrategy: payload.chunkStrategy || {}
    });
    const resolvedEmbeddingClient = resolveEmbeddingClient(payload.embedding || {
      enabled: Boolean(payload.query)
    });
    const index = await buildKnowledgeIndex({
      chunks,
      embeddingClient: resolvedEmbeddingClient,
      embeddingBatchSize: payload.embedding?.batchSize || null
    });
    const retrievalResult = payload.query
      ? await retrieveEvidence({
          query: payload.query,
          filters: payload.filters || {},
          topK: payload.topK || 5,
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
          batchId,
          generatedAt
        })
      : persistedState.evidenceRegistry || null;
    if (retrievalResult) {
      retrievalResult.evidenceRegistry = evidenceRegistry;
    }
    const pdeInputContract = payload.packCandidate && retrievalResult
      ? draftPdeInputContract({
          packCandidate: payload.packCandidate,
          sourceDocuments: documents,
          knowledgeChunks: chunks,
          retrievalResult,
          sourceRegistry,
          evidenceRegistry,
          failureCases: payload.failureCases || [],
          generatedAt
        })
      : null;
    const packPrdDraft = payload.packCandidate && retrievalResult
      ? draftPackPrd({
          packCandidate: payload.packCandidate,
          query: payload.query,
          retrievalResult,
          pdeInputContract,
          generatedAt
        })
      : null;

    const result = {
      schemaVersion: "tad_os_kepler_dkb_chain_result_v1",
      agent: {
        name: "Kepler",
        role: "前置建包链后端工程师",
        reportBackTo: "adrian"
      },
      boundaryAnswers: buildBoundaryAnswers(),
      dataFlow: [
        "source_intake_item",
        "Obsidian Markdown",
        "external_connector_slot",
        "source_document",
        "knowledge_chunk",
        "embedding/vector_index",
        "retrieval_result",
        "pde_input_contract",
        "pack_prd_draft",
        "PDE/DPF standard input"
      ],
      sourceIntake,
      connectorOutput,
      ingestionPlan,
      registryRoot: resolvedRegistryRoot,
      batchId,
      sourceRegistry,
      evidenceRegistry,
      documents,
      chunks,
      index,
      retrievalResult,
      pdeInputContract,
      packPrdDraft
    };

    if (payload.outputDir) {
      const outputDir = path.resolve(payload.outputDir);
      writeJsonFile(path.join(outputDir, "source-documents.json"), documents);
      writeJsonFile(path.join(outputDir, "source-registry.json"), sourceRegistry);
      if (sourceIntake) {
        writeJsonFile(path.join(outputDir, "source-intake.json"), sourceIntake);
      }
      if (connectorOutput) {
        writeJsonFile(path.join(outputDir, "connector-output.json"), connectorOutput);
      }
      writeJsonFile(path.join(outputDir, "connector-ingestion-plan.json"), ingestionPlan);
      writeJsonFile(path.join(outputDir, "knowledge-chunks.json"), chunks);
      writeJsonFile(path.join(outputDir, "knowledge-index.json"), index);
      if (retrievalResult) {
        writeJsonFile(path.join(outputDir, "retrieval-result.json"), retrievalResult);
        writeJsonFile(path.join(outputDir, "evidence-registry.json"), evidenceRegistry || null);
      }
      if (pdeInputContract) {
        writeJsonFile(path.join(outputDir, "pde-input-contract.json"), pdeInputContract);
      }
      if (packPrdDraft) {
        writeJsonFile(path.join(outputDir, "pack-prd-draft.json"), packPrdDraft);
      }
    }

    persistRegistryState({
      registryRoot: resolvedRegistryRoot,
      sourceRegistry,
      evidenceRegistry
    });

    return result;
  }

  async function buildDkbSourceCandidatePool(payload = {}) {
    const chainResult = await runBuildTimeKnowledgeChain({
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      embedding: {
        enabled: false
      },
      outputDir: payload.outputDir || null,
      batchId: payload.batchId || null
    });

    return buildSourceCandidatePoolArtifact({
      sourceDocuments: chainResult.documents,
      knowledgeChunks: chainResult.chunks,
      sourceRegistry: chainResult.sourceRegistry,
      connectorOutput: chainResult.connectorOutput,
      batchId: chainResult.batchId,
      registryRoot: chainResult.registryRoot,
      sourceOptions: payload.sourceOptions || {},
      generatedAt: now().toISOString(),
      outputDir: payload.outputDir || null
    });
  }

  async function buildDkbBusinessKnowledgeBase(payload = {}) {
    let chainResult = null;
    let candidatePool = payload.candidatePool || null;
    let semanticGrading = payload.semanticGrading || null;
    const generatedAt = payload.generatedAt || now().toISOString();

    if (!candidatePool) {
      chainResult = await runBuildTimeKnowledgeChain({
        sourceRoot: payload.sourceRoot,
        connector: payload.connector || null,
        registryRoot: payload.registryRoot || null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        embedding: {
          enabled: false
        },
        outputDir: payload.outputDir || null,
        batchId: payload.batchId || null
      });

      candidatePool = buildSourceCandidatePoolArtifact({
        sourceDocuments: chainResult.documents,
        knowledgeChunks: chainResult.chunks,
        sourceRegistry: chainResult.sourceRegistry,
        connectorOutput: chainResult.connectorOutput,
        batchId: chainResult.batchId,
        registryRoot: chainResult.registryRoot,
        sourceOptions: payload.sourceOptions || {},
        generatedAt: payload.generatedAt || chainResult.sourceRegistry?.generatedAt || now().toISOString(),
        outputDir: payload.outputDir || null
      }).candidatePool;
    }

    if (!semanticGrading) {
      semanticGrading = buildPdeSemanticGradingArtifact({
        candidatePool,
        generatedAt,
        outputDir: payload.outputDir || null,
        sourceMode: chainResult ? "source_root" : "candidate_pool"
      }).semanticGrading;
    }

    return buildBusinessKnowledgeBaseArtifact({
      candidatePool,
      semanticGrading,
      sourceDocuments: chainResult?.documents || payload.sourceDocuments || candidatePool.sourceDocuments || [],
      sourceRegistry: chainResult?.sourceRegistry || payload.sourceRegistry || null,
      sourceOptions: payload.sourceOptions || {},
      batchId: chainResult?.batchId || payload.batchId || candidatePool.diagnostics?.batchId || null,
      registryRoot: chainResult?.registryRoot || payload.registryRoot || null,
      generatedAt,
      outputDir: payload.outputDir || null
    });
  }

  async function buildDkbSourceScopeSuggestion(payload = {}) {
    const chainResult = await runBuildTimeKnowledgeChain({
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      embedding: {
        enabled: false
      },
      outputDir: payload.outputDir || null,
      batchId: payload.batchId || null
    });

    return buildSourceScopeSuggestionArtifact({
      sourceDocuments: chainResult.documents,
      sourceOptions: payload.sourceOptions || {},
      sourceSummary: {
        projectId: payload.sourceOptions?.projectId || payload.sourceOptions?.project || null
      },
      sourceRoot: payload.sourceRoot,
      attachedDocuments: payload.attachedDocuments || []
    });
  }

  async function buildDkbGovernanceResolutionZone(payload = {}) {
    let knowledgeBase = payload.knowledgeBase || null;

    if (!knowledgeBase) {
      knowledgeBase = (await buildDkbBusinessKnowledgeBase({
        sourceRoot: payload.sourceRoot,
        connector: payload.connector || null,
        registryRoot: payload.registryRoot || null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: payload.outputDir || null,
        batchId: payload.batchId || null
      })).knowledgeBase;
    }

    return buildKnowledgeBaseWithGovernanceResolutionArtifact({
      knowledgeBase,
      evidenceWriteback: payload.evidenceWriteback || null,
      evidenceResolution: payload.evidenceResolution || null,
      conflictReview: payload.conflictReview || null,
      crossReview: payload.crossReview || null,
      registryRoot: payload.registryRoot || null,
      batchId: payload.batchId || null,
      outputDir: payload.outputDir || null,
      generatedAt: now().toISOString()
    });
  }

  async function buildDkbMaturityBaseline(payload = {}) {
    return buildMaturityBaselineArtifact({
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      outputDir: payload.outputDir || null,
      batchId: payload.batchId || null,
      query: payload.query || null,
      filters: payload.filters || {},
      topK: payload.topK || 5,
      embedding: payload.embedding || {},
      packCandidate: payload.packCandidate || null,
      failureCases: payload.failureCases || [],
      fetchFn,
      now,
      embeddingClient: payload.embeddingClient || null
    });
  }

  async function buildDkbEvidenceWriteback(payload = {}) {
    let knowledgeBase = payload.knowledgeBase || null;
    let semanticGrading = payload.semanticGrading || null;

    if (!knowledgeBase || !semanticGrading) {
      const businessKnowledgeBaseResult = await buildDkbBusinessKnowledgeBase({
        sourceRoot: payload.sourceRoot,
        connector: payload.connector || null,
        registryRoot: payload.registryRoot || null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: payload.outputDir || null,
        batchId: payload.batchId || null
      });
      knowledgeBase = knowledgeBase || businessKnowledgeBaseResult.knowledgeBase;
      if (!semanticGrading) {
        const sourceCandidatePool = await buildDkbSourceCandidatePool({
          sourceRoot: payload.sourceRoot,
          connector: payload.connector || null,
          registryRoot: payload.registryRoot || null,
          sourceOptions: payload.sourceOptions || {},
          chunkStrategy: payload.chunkStrategy || {},
          outputDir: payload.outputDir || null,
          batchId: payload.batchId || null
        });
        semanticGrading = buildPdeSemanticGradingArtifact({
          candidatePool: sourceCandidatePool.candidatePool,
          generatedAt: now().toISOString(),
          outputDir: payload.outputDir || null,
          sourceMode: "source_root"
        }).semanticGrading;
      }
    }

    return buildEvidenceWritebackArtifact({
      knowledgeBase,
      semanticGrading,
      evidenceTaskResult: payload.evidenceTaskResult,
      batchId: payload.batchId || null,
      registryRoot: payload.registryRoot || null,
      outputDir: payload.outputDir || null,
      generatedAt: now().toISOString()
    });
  }

  async function runGovernancePackSeed(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernancePackSeed({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: true }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {}
    });
  }

  async function runGovernanceDecisionDraft(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernanceDecisionDraft({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: true }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {}
    });
  }

  async function runGovernanceCompileContract(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernanceCompileContract({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: true }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {}
    });
  }

  async function runGovernanceSelfAudit(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernanceSelfAudit({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: true }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {},
      artifact: payload.artifact || {}
    });
  }

  async function runGovernanceRealSampleAudit(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernanceRealSampleAudit({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: true }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {},
      samples: payload.samples || null,
      sampleSource: payload.sampleSource || null,
      maxSamples: payload.maxSamples || null
    });
  }

  async function runGovernanceReviewWorkbench(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernanceReviewWorkbench({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: true }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {},
      samples: payload.samples || null,
      sampleSource: payload.sampleSource || null,
      maxSamples: payload.maxSamples || null
    });
  }

  async function runGovernanceReviewActionContract(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernanceReviewActionContract({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: true }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {},
      samples: payload.samples || null,
      sampleSource: payload.sampleSource || null,
      maxSamples: payload.maxSamples || null
    });
  }

  async function runGovernanceLiveReviewWorkbench(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernanceLiveReviewWorkbench({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: false }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {},
      samples: payload.samples || null,
      sampleSource: payload.sampleSource || null,
      maxSamples: payload.maxSamples || null,
      recommendedIntervalMs: payload.recommendedIntervalMs || null
    });
  }

  async function runGovernanceWorkbenchViewModel(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernanceWorkbenchViewModel({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: false }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {},
      samples: payload.samples || null,
      sampleSource: payload.sampleSource || null,
      maxSamples: payload.maxSamples || null,
      recommendedIntervalMs: payload.recommendedIntervalMs || null
    });
  }

  async function runGovernanceWorkbenchDetailViewModel(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildProjectGovernanceWorkbenchDetailViewModel({
      projectRoot: resolvedProjectRoot,
      corpusPath: payload.corpusPath || path.join(resolvedProjectRoot, "docs/project-documents/dkb-seed/project-documents-corpus-v1.json"),
      internalKnowledgeZoneCorpusPath: payload.internalKnowledgeZoneCorpusPath || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json"),
      governanceMemoryPath: payload.governanceMemoryPath || path.join(resolvedProjectRoot, "docs/roles/01-治理Pack记忆/memory.md"),
      globalMemoryPath: payload.globalMemoryPath || path.join(resolvedProjectRoot, "docs/roles/00-项目总记忆/memory.md"),
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      embeddingClient: resolveEmbeddingClient(payload.embedding || { enabled: false }),
      outputDir: payload.outputDir || null,
      chunkStrategy: payload.chunkStrategy || {},
      packCandidate: payload.packCandidate || {},
      queries: payload.queries || {},
      samples: payload.samples || null,
      sampleSource: payload.sampleSource || null,
      maxSamples: payload.maxSamples || null,
      recommendedIntervalMs: payload.recommendedIntervalMs || null,
      sampleId: payload.sampleId || null
    });
  }

  function runGovernanceSamplePool(payload = {}) {
    const resolvedProjectRoot = path.resolve(options.projectRoot || payload.projectRoot || process.cwd());
    return buildGovernanceSamplesFromAgentBuses({
      projectRoot: resolvedProjectRoot,
      mainBusPath: payload.mainBusPath || path.join(resolvedProjectRoot, ".tad-os-agent-bus.json"),
      governanceBusPath: payload.governanceBusPath || path.join(resolvedProjectRoot, ".tad-os-governance-agent-bus.json"),
      maxSamples: payload.maxSamples || null,
      generatedAt: payload.generatedAt || null
    });
  }

  function buildOwnershipBoundary() {
    return {
      schemaVersion: "tad_os_kepler_ownership_boundary_v1",
      ownerModule: "dkb",
      ownerRole: "DKB 后端工程师",
      ownedStages: [
        "source_ingestion",
        "source_scope_suggestion",
        "source_candidate_pool",
        "business_knowledge_base",
        "governance_resolution_zone",
        "maturity_baseline",
        "governance_review"
      ],
      delegatedStages: [
        "pde_semantic_grading",
        "pde_build_strategy_draft",
        "dpf_pack_patch_candidate",
        "pack_review_evaluation",
        "pack_review_workbench_view_model",
        "dpa_blueprint_directives_candidate",
        "dpa_pack_blueprint_candidate",
        "dpa_pack_asset_graph_candidate",
        "dpa_pack_asset_bundle_candidate",
        "dpa_formal_pack_descriptor_bundle",
        "dpa_formal_pack_registry_index"
      ],
      boundaryRule: "Kepler 只拥有 DKB 和治理知识层职责；PDE、DPF、DPA 的编译与审查由前置链桥接器承接，不再挂在 DKB agent 上。"
    };
  }

  return {
    name: "Kepler",
    role: "DKB 后端工程师",
    reportBackTo: "adrian",
    ownershipBoundary: buildOwnershipBoundary(),
    answerBoundaryQuestions: buildBoundaryAnswers,
    ingestObsidianVault: ingestObsidianMarkdownDirectory,
    buildKnowledgeChunks,
    buildKnowledgeIndex,
    buildSourceRegistry,
    retrieveEvidence,
    retrieveGovernanceEvidence,
    ingestProjectGovernanceSources,
    runGovernancePackSeed,
    runGovernanceDecisionDraft,
    runGovernanceCompileContract,
    runGovernanceSelfAudit,
    runGovernanceRealSampleAudit,
    runGovernanceReviewWorkbench,
    runGovernanceReviewActionContract,
    runGovernanceLiveReviewWorkbench,
    runGovernanceWorkbenchViewModel,
    runGovernanceWorkbenchDetailViewModel,
    runGovernanceSamplePool,
    dkbSurface: {
      runBuildTimeKnowledgeChain,
      buildDkbSourceScopeSuggestion,
      buildDkbSourceCandidatePool,
      buildDkbBusinessKnowledgeBase,
      buildDkbGovernanceResolutionZone,
      buildDkbMaturityBaseline,
      buildDkbEvidenceWriteback
    },
    buildDkbSourceScopeSuggestion,
    buildDkbSourceCandidatePool,
    buildDkbBusinessKnowledgeBase,
    buildDkbGovernanceResolutionZone,
    buildDkbMaturityBaseline,
    buildDkbEvidenceWriteback,
    draftPdeInputContract,
    draftPackPrd,
    runBuildTimeKnowledgeChain
  };
}

module.exports = {
  createKeplerDkbAgent
};
