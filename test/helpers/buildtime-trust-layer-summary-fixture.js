"use strict";

function buildTrustLayerSummaryFixture(overrides = {}) {
  return {
    sourceLayer: {
      sourceDocumentCount: 0,
      chunkCount: 0,
      authorityLevelDistribution: {},
      authorityScoreSummary: null,
      ...(overrides.sourceLayer || {})
    },
    knowledgeLayer: {
      linkedCandidateCount: 0,
      linkedKnowledgeObjectRefCount: 0,
      ...(overrides.knowledgeLayer || {})
    },
    semanticLayer: {
      gradedCandidateCount: 0,
      semanticAdvisoryCount: 0,
      readyForPdeReviewCount: 0,
      deferredReviewCount: 0,
      ...(overrides.semanticLayer || {})
    },
    governanceLayer: {
      policyContextCount: 0,
      governanceResolutionCount: 0,
      governanceFinalRecommendationStatus: null,
      governedDecisionCount: 0,
      humanDecisionCandidateCount: 0,
      blockedDecisionCount: 0,
      ...(overrides.governanceLayer || {})
    },
    compilationLayer: {
      candidateChangeCount: 0,
      assetFamilyCount: 0,
      deliverySurfaceCount: 0,
      bindingSlotCount: 0,
      pendingGovernanceGateCount: 0,
      compilationGateStatus: null,
      canAutoAdvanceToFinalCompilation: false,
      ...(overrides.compilationLayer || {})
    }
  };
}

module.exports = {
  buildTrustLayerSummaryFixture
};
