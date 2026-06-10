"use strict";

const {
  buildPdeSemanticGrading,
  buildPdeBuildStrategyDraft
} = require("../modules/pde");
const {
  buildDpfPackPatchCandidate
} = require("../modules/dpf");
const {
  buildBlueprintDirectivesCandidate,
  buildPackBlueprintCandidate,
  buildPackAssetGraphCandidate,
  buildPackAssetBundleCandidate,
  buildFormalPackDescriptorBundle,
  buildFormalPackRegistryIndex
} = require("../modules/dpa");
const {
  buildPackReviewEvaluation
} = require("../modules/dkb/product/pack-review-evaluation");
const {
  buildPackReviewWorkbenchViewModel
} = require("../modules/dkb/product/pack-review-workbench-view-model");

function createFrontchainBuildtimeAgent({ dkbAgent, now = () => new Date() } = {}) {
  if (!dkbAgent) {
    throw new Error("missing_dkb_agent");
  }
  if (typeof dkbAgent.buildDkbSourceCandidatePool !== "function") {
    throw new Error("frontchain_buildtime_agent_missing_method:buildDkbSourceCandidatePool");
  }

  function buildGeneratedAt() {
    return now().toISOString();
  }

  function inferSourceMode(payload = {}, explicitBlueprint = false) {
    if (explicitBlueprint) {
      return "blueprint_candidate";
    }
    if (payload.patchCandidate) {
      return "patch_candidate";
    }
    if (payload.buildStrategyDraft) {
      return "build_strategy_draft";
    }
    if (payload.semanticGrading) {
      return "semantic_grading";
    }
    if (payload.candidatePool) {
      return "candidate_pool";
    }
    return "source_root";
  }

  async function resolveCandidatePool(payload = {}) {
    if (payload.candidatePool) {
      return payload.candidatePool;
    }
    return (await dkbAgent.buildDkbSourceCandidatePool({
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      outputDir: payload.outputDir || null,
      batchId: payload.batchId || null
    })).candidatePool;
  }

  async function runBuildPdeSemanticGrading(payload = {}) {
    const candidatePool = await resolveCandidatePool(payload);
    return buildPdeSemanticGrading({
      candidatePool,
      governanceResolutionZone: payload.governanceResolutionZone || null,
      semanticAdvisories: payload.semanticAdvisories || null,
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null,
      sourceMode: payload.candidatePool ? "candidate_pool" : "source_root"
    });
  }

  async function runBuildPdeBuildStrategyDraft(payload = {}) {
    const semanticGrading = payload.semanticGrading || (await runBuildPdeSemanticGrading({
      candidatePool: payload.candidatePool || null,
      governanceResolutionZone: payload.governanceResolutionZone || null,
      semanticAdvisories: payload.semanticAdvisories || null,
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      outputDir: payload.outputDir || null,
      batchId: payload.batchId || null
    })).semanticGrading;

    return buildPdeBuildStrategyDraft({
      semanticGrading,
      pdeInputContract: payload.pdeInputContract || null,
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null,
      sourceMode: payload.semanticGrading
        ? "semantic_grading"
        : payload.candidatePool ? "candidate_pool" : "source_root"
    });
  }

  async function runBuildDpfPackPatchCandidate(payload = {}) {
    const buildStrategyDraft = payload.buildStrategyDraft || (await runBuildPdeBuildStrategyDraft({
      semanticGrading: payload.semanticGrading || null,
      candidatePool: payload.candidatePool || null,
      governanceResolutionZone: payload.governanceResolutionZone || null,
      semanticAdvisories: payload.semanticAdvisories || null,
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      outputDir: payload.outputDir || null,
      batchId: payload.batchId || null
    })).buildStrategyDraft;

    return buildDpfPackPatchCandidate({
      buildStrategyDraft,
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null,
      sourceMode: payload.buildStrategyDraft
        ? "build_strategy_draft"
        : payload.semanticGrading
          ? "semantic_grading"
          : payload.candidatePool ? "candidate_pool" : "source_root"
    });
  }

  async function prepareCompilationInputs(payload = {}) {
    if (payload.patchCandidate) {
      return {
        candidatePool: payload.candidatePool || null,
        buildStrategyDraft: payload.buildStrategyDraft || null,
        semanticGrading: payload.semanticGrading || null,
        patchCandidate: payload.patchCandidate,
        sourceMode: inferSourceMode(payload)
      };
    }

    if (payload.buildStrategyDraft) {
      const patchCandidate = (await runBuildDpfPackPatchCandidate({
        buildStrategyDraft: payload.buildStrategyDraft,
        outputDir: payload.outputDir || null
      })).patchCandidate;
      return {
        candidatePool: payload.candidatePool || null,
        buildStrategyDraft: payload.buildStrategyDraft,
        semanticGrading: payload.semanticGrading || null,
        patchCandidate,
        sourceMode: inferSourceMode(payload)
      };
    }

    if (payload.semanticGrading) {
      const buildStrategyDraft = (await runBuildPdeBuildStrategyDraft({
        semanticGrading: payload.semanticGrading,
        outputDir: payload.outputDir || null
      })).buildStrategyDraft;
      const patchCandidate = (await runBuildDpfPackPatchCandidate({
        buildStrategyDraft,
        outputDir: payload.outputDir || null
      })).patchCandidate;
      return {
        candidatePool: payload.candidatePool || null,
        buildStrategyDraft,
        semanticGrading: payload.semanticGrading,
        patchCandidate,
        sourceMode: inferSourceMode(payload)
      };
    }

    const candidatePool = await resolveCandidatePool(payload);
    const semanticGrading = (await runBuildPdeSemanticGrading({
      candidatePool,
      semanticAdvisories: payload.semanticAdvisories || null,
      outputDir: payload.outputDir || null
    })).semanticGrading;
    const buildStrategyDraft = (await runBuildPdeBuildStrategyDraft({
      semanticGrading,
      outputDir: payload.outputDir || null
    })).buildStrategyDraft;
    const patchCandidate = (await runBuildDpfPackPatchCandidate({
      buildStrategyDraft,
      outputDir: payload.outputDir || null
    })).patchCandidate;

    return {
      candidatePool,
      buildStrategyDraft,
      semanticGrading,
      patchCandidate,
      sourceMode: "source_root"
    };
  }

  async function runBuildPackReviewEvaluation(payload = {}) {
    if (payload.patchCandidate && !payload.buildStrategyDraft) {
      throw new Error("显式提供 patchCandidate 时，必须同时提供对应的 buildStrategyDraft。");
    }

    const preparedInputs = payload.patchCandidate && payload.buildStrategyDraft
      ? {
          patchCandidate: payload.patchCandidate,
          buildStrategyDraft: payload.buildStrategyDraft
        }
      : await prepareCompilationInputs({
          patchCandidate: payload.patchCandidate || null,
          buildStrategyDraft: payload.buildStrategyDraft || null,
          semanticGrading: payload.semanticGrading || null,
          candidatePool: payload.candidatePool || null,
          sourceRoot: payload.sourceRoot,
          connector: payload.connector || null,
          registryRoot: payload.registryRoot || null,
          sourceOptions: payload.sourceOptions || {},
          chunkStrategy: payload.chunkStrategy || {},
          outputDir: payload.outputDir || null,
          batchId: payload.batchId || null
        });

    return buildPackReviewEvaluation({
      patchCandidate: preparedInputs.patchCandidate,
      buildStrategyDraft: preparedInputs.buildStrategyDraft,
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null,
      sourceMode: payload.patchCandidate
        ? "patch_candidate"
        : payload.buildStrategyDraft
          ? "build_strategy_draft"
          : payload.semanticGrading
            ? "semantic_grading"
            : payload.candidatePool
              ? "candidate_pool"
              : "source_root"
    });
  }

  async function runBuildPackReviewWorkbenchViewModel(payload = {}) {
    if (!payload.reviewEvaluation && payload.patchCandidate && !payload.buildStrategyDraft) {
      throw new Error("显式提供 patchCandidate 构建 review workbench 时，必须同时提供对应的 buildStrategyDraft。");
    }

    const reviewEvaluation = payload.reviewEvaluation || (await runBuildPackReviewEvaluation({
      patchCandidate: payload.patchCandidate || null,
      buildStrategyDraft: payload.buildStrategyDraft || null,
      semanticGrading: payload.semanticGrading || null,
      candidatePool: payload.candidatePool || null,
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      outputDir: payload.outputDir || null,
      batchId: payload.batchId || null
    })).reviewEvaluation;

    return buildPackReviewWorkbenchViewModel({
      reviewEvaluation,
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null,
      sourceMode: payload.reviewEvaluation
        ? "review_evaluation"
        : payload.patchCandidate
          ? "patch_candidate"
          : payload.buildStrategyDraft
            ? "build_strategy_draft"
            : payload.semanticGrading
              ? "semantic_grading"
              : payload.candidatePool
                ? "candidate_pool"
                : "source_root"
    });
  }

  async function runBuildDpaPackBlueprintCandidate(payload = {}) {
    const inputs = await prepareCompilationInputs(payload);
    return buildPackBlueprintCandidate({
      patchCandidate: inputs.patchCandidate,
      candidatePool: inputs.candidatePool,
      sourceRoot: payload.sourceRoot || null,
      blueprintDirectives: payload.blueprintDirectives || {},
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null,
      sourceMode: inputs.sourceMode
    });
  }

  async function runBuildDpaPackAssetGraphCandidate(payload = {}) {
    if (payload.blueprintCandidate) {
      return buildPackAssetGraphCandidate({
        blueprintCandidate: payload.blueprintCandidate,
        generatedAt: buildGeneratedAt(),
        outputDir: payload.outputDir || null,
        sourceMode: "blueprint_candidate"
      });
    }

    const inputs = await prepareCompilationInputs(payload);
    const blueprintCandidate = (await runBuildDpaPackBlueprintCandidate({
      patchCandidate: inputs.patchCandidate,
      candidatePool: inputs.candidatePool,
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      outputDir: payload.outputDir || null,
      batchId: payload.batchId || null,
      blueprintDirectives: payload.blueprintDirectives || {}
    })).blueprintCandidate;

    return buildPackAssetGraphCandidate({
      blueprintCandidate,
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null,
      sourceMode: inputs.sourceMode
    });
  }

  async function runBuildDpaBlueprintDirectivesCandidate(payload = {}) {
    const inputs = await prepareCompilationInputs(payload);
    return buildBlueprintDirectivesCandidate({
      candidatePool: inputs.candidatePool,
      patchCandidate: inputs.patchCandidate,
      sourceRoot: payload.sourceRoot || null,
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null,
      sourceMode: inputs.sourceMode
    });
  }

  async function runBuildDpaPackAssetBundleCandidate(payload = {}) {
    if (payload.blueprintCandidate && payload.assetGraphCandidate) {
      return buildPackAssetBundleCandidate({
        blueprintCandidate: payload.blueprintCandidate,
        assetGraphCandidate: payload.assetGraphCandidate,
        generatedAt: buildGeneratedAt(),
        outputDir: payload.outputDir || null,
        sourceMode: "asset_graph_candidate"
      });
    }

    if (payload.blueprintCandidate) {
      const assetGraphCandidate = (await runBuildDpaPackAssetGraphCandidate({
        blueprintCandidate: payload.blueprintCandidate,
        outputDir: payload.outputDir || null
      })).assetGraphCandidate;
      return buildPackAssetBundleCandidate({
        blueprintCandidate: payload.blueprintCandidate,
        assetGraphCandidate,
        generatedAt: buildGeneratedAt(),
        outputDir: payload.outputDir || null,
        sourceMode: "blueprint_candidate"
      });
    }

    const inputs = await prepareCompilationInputs(payload);
    const blueprintCandidate = (await runBuildDpaPackBlueprintCandidate({
      patchCandidate: inputs.patchCandidate,
      candidatePool: inputs.candidatePool,
      sourceRoot: payload.sourceRoot,
      connector: payload.connector || null,
      registryRoot: payload.registryRoot || null,
      sourceOptions: payload.sourceOptions || {},
      chunkStrategy: payload.chunkStrategy || {},
      outputDir: payload.outputDir || null,
      batchId: payload.batchId || null,
      blueprintDirectives: payload.blueprintDirectives || {}
    })).blueprintCandidate;
    const assetGraphCandidate = (await runBuildDpaPackAssetGraphCandidate({
      blueprintCandidate,
      outputDir: payload.outputDir || null
    })).assetGraphCandidate;

    return buildPackAssetBundleCandidate({
      blueprintCandidate,
      assetGraphCandidate,
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null,
      sourceMode: inputs.sourceMode
    });
  }

  async function runBuildDpaFormalPackDescriptorBundle(payload = {}) {
    return buildFormalPackDescriptorBundle({
      packId: payload.packId || payload.formalPackDescriptor?.packId,
      formalPackDescriptor: payload.formalPackDescriptor || null,
      assetBundleCandidate: payload.assetBundleCandidate || null,
      runtimeAssetRefs: payload.runtimeAssetRefs || null,
      packLabel: payload.packLabel || null,
      domainKey: payload.domainKey || null,
      version: payload.version || null,
      status: payload.status || null,
      nodeBindings: payload.nodeBindings || null,
      packExtensions: payload.packExtensions || null,
      capabilityRegistry: payload.capabilityRegistry || null,
      capabilities: payload.capabilities || null,
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null
    });
  }

  async function runBuildDpaFormalPackRegistryIndex(payload = {}) {
    return buildFormalPackRegistryIndex({
      descriptors: payload.descriptors || [],
      generatedAt: buildGeneratedAt(),
      outputDir: payload.outputDir || null
    });
  }

  return {
    name: "FrontchainBuildtimeBridge",
    role: "前置链桥接编排器",
    ownershipBoundary: {
      schemaVersion: "tad_os_frontchain_buildtime_bridge_boundary_v1",
      ownerModule: "frontchain_buildtime_bridge",
      ownedStages: [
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
      boundaryRule: "该对象只承接 DKB 之后的前置链编译与审查，不拥有 DKB 知识层本体职责。"
    },
    buildPdeSemanticGrading: runBuildPdeSemanticGrading,
    buildPdeBuildStrategyDraft: runBuildPdeBuildStrategyDraft,
    buildDpfPackPatchCandidate: runBuildDpfPackPatchCandidate,
    buildPackReviewEvaluation: runBuildPackReviewEvaluation,
    buildPackReviewWorkbenchViewModel: runBuildPackReviewWorkbenchViewModel,
    buildDpaBlueprintDirectivesCandidate: runBuildDpaBlueprintDirectivesCandidate,
    buildDpaPackBlueprintCandidate: runBuildDpaPackBlueprintCandidate,
    buildDpaPackAssetGraphCandidate: runBuildDpaPackAssetGraphCandidate,
    buildDpaPackAssetBundleCandidate: runBuildDpaPackAssetBundleCandidate,
    buildDpaFormalPackDescriptorBundle: runBuildDpaFormalPackDescriptorBundle,
    buildDpaFormalPackRegistryIndex: runBuildDpaFormalPackRegistryIndex
  };
}

module.exports = {
  createFrontchainBuildtimeAgent
};
