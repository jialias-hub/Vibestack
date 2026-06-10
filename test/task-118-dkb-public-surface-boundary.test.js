"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const dkb = require("../modules/dkb");
const {
  createFrontchainBuildtimeAgent
} = require("../api/frontchain-buildtime-agent");

test("task118 DKB 公开导出面不再把 PDE DPF DPA 当成自身出口", () => {
  for (const field of [
    "buildDkbEvidenceWriteback",
    "buildPdeSemanticGrading",
    "buildPdeBuildStrategyDraft",
    "buildDpfPackPatchCandidate",
    "buildFormalPackDescriptorBundle",
    "buildFormalPackRegistryIndex",
    "buildBlueprintDirectivesCandidate",
    "buildPackBlueprintCandidate",
    "buildPackAssetGraphCandidate",
    "buildPackAssetBundleCandidate",
    "normalizeBlueprintDirectives",
    "buildPackReviewEvaluation",
    "buildPackReviewWorkbenchViewModel",
    "EVIDENCE_WRITEBACK_REGISTRY_FILE_NAME"
  ]) {
    assert.equal(field in dkb, false, `DKB 公开面不应继续暴露 ${field}`);
  }
}
);

test("task118 Kepler 会明确声明自身所有权边界", () => {
  const agent = dkb.createKeplerDkbAgent();

  assert.equal(agent.role, "DKB 后端工程师");
  assert.equal(agent.ownershipBoundary.ownerModule, "dkb");
  assert.ok(agent.ownershipBoundary.ownedStages.includes("business_knowledge_base"));
  assert.ok(agent.ownershipBoundary.delegatedStages.includes("pde_semantic_grading"));
  assert.ok(agent.ownershipBoundary.delegatedStages.includes("dpa_pack_asset_bundle_candidate"));
  assert.equal(typeof agent.dkbSurface.buildDkbBusinessKnowledgeBase, "function");
  assert.equal("buildtimeBridgeSurface" in agent, false);
  assert.equal("buildPdeSemanticGrading" in agent, false);
  assert.equal("buildDpaPackAssetBundleCandidate" in agent, false);
});

test("task118 前置链编译能力由独立 bridge agent 承接", () => {
  const dkbAgent = dkb.createKeplerDkbAgent();
  const frontchainAgent = createFrontchainBuildtimeAgent({ dkbAgent });

  assert.equal(frontchainAgent.role, "前置链桥接编排器");
  assert.equal(frontchainAgent.ownershipBoundary.ownerModule, "frontchain_buildtime_bridge");
  assert.equal(typeof frontchainAgent.buildPdeSemanticGrading, "function");
  assert.equal(typeof frontchainAgent.buildDpfPackPatchCandidate, "function");
  assert.equal(typeof frontchainAgent.buildDpaPackAssetBundleCandidate, "function");
});
