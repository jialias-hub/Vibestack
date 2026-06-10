"use strict";

function createBoundFakeFrontchainAgent(dkbAgent) {
  if (!dkbAgent) {
    throw new Error("missing_dkb_agent");
  }

  const requiredMethods = [
    "buildPdeSemanticGrading",
    "buildPdeBuildStrategyDraft",
    "buildDpfPackPatchCandidate",
    "buildPackReviewEvaluation",
    "buildPackReviewWorkbenchViewModel",
    "buildDpaBlueprintDirectivesCandidate",
    "buildDpaPackBlueprintCandidate",
    "buildDpaPackAssetGraphCandidate",
    "buildDpaPackAssetBundleCandidate",
    "buildDpaFormalPackDescriptorBundle",
    "buildDpaFormalPackRegistryIndex"
  ];

  for (const methodName of requiredMethods) {
    if (typeof dkbAgent[methodName] !== "function") {
      throw new Error(`missing_fake_frontchain_method:${methodName}`);
    }
  }

  return {
    name: "FrontchainBuildtimeBridge",
    role: "前置链桥接编排器",
    ownershipBoundary: {
      schemaVersion: "tad_os_frontchain_buildtime_bridge_boundary_v1",
      ownerModule: "frontchain_buildtime_bridge"
    },
    buildPdeSemanticGrading: dkbAgent.buildPdeSemanticGrading.bind(dkbAgent),
    buildPdeBuildStrategyDraft: dkbAgent.buildPdeBuildStrategyDraft.bind(dkbAgent),
    buildDpfPackPatchCandidate: dkbAgent.buildDpfPackPatchCandidate.bind(dkbAgent),
    buildPackReviewEvaluation: dkbAgent.buildPackReviewEvaluation.bind(dkbAgent),
    buildPackReviewWorkbenchViewModel: dkbAgent.buildPackReviewWorkbenchViewModel.bind(dkbAgent),
    buildDpaBlueprintDirectivesCandidate: dkbAgent.buildDpaBlueprintDirectivesCandidate.bind(dkbAgent),
    buildDpaPackBlueprintCandidate: dkbAgent.buildDpaPackBlueprintCandidate.bind(dkbAgent),
    buildDpaPackAssetGraphCandidate: dkbAgent.buildDpaPackAssetGraphCandidate.bind(dkbAgent),
    buildDpaPackAssetBundleCandidate: dkbAgent.buildDpaPackAssetBundleCandidate.bind(dkbAgent),
    buildDpaFormalPackDescriptorBundle: dkbAgent.buildDpaFormalPackDescriptorBundle.bind(dkbAgent),
    buildDpaFormalPackRegistryIndex: dkbAgent.buildDpaFormalPackRegistryIndex.bind(dkbAgent)
  };
}

module.exports = {
  createBoundFakeFrontchainAgent
};
