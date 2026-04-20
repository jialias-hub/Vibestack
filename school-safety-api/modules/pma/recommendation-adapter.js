"use strict";

const { prepareSession } = require("../tr/orchestrator");
const { validateRecommendationInput } = require("./contracts");
const { buildRecommendationResult } = require("./recommendation-engine");
const { buildManagedRequestCandidate } = require("./managed-request-builder");

async function recommendAndPrepareWithPde(input, dependencies = {}) {
  const recommendationBundle = await buildRecommendationResult(input, dependencies);
  const recommendationResult = recommendationBundle.recommendation_result;
  const managedRequestCandidate = buildManagedRequestCandidate(
    input,
    recommendationBundle,
    dependencies
  );

  let prepareResponse = null;

  if (managedRequestCandidate.candidateStatus === "ready_candidate" && managedRequestCandidate.managedRequest) {
    const prepareResult = await prepareSession(managedRequestCandidate.managedRequest, dependencies);
    prepareResponse = prepareResult.response;
  }

  return {
    recommendation_result: recommendationResult,
    managed_request_candidate: managedRequestCandidate,
    prepare_response: prepareResponse
  };
}

function createRecommendationAdapter(defaultOptions = {}) {
  return {
    validateInput(input) {
      return validateRecommendationInput(input);
    },
    async recommendAndPrepare(input, dependencies = {}) {
      return recommendAndPrepareWithPde(input, {
        ...defaultOptions,
        ...dependencies
      });
    }
  };
}

module.exports = {
  createRecommendationAdapter,
  recommendAndPrepareWithPde
};
