"use strict";

const { compactObject } = require("./local-utils");
const { readFormalToken, summarizeReadyTokens } = require("./formal-token");
const {
  REQUIRED_ROUTE_FIELDS,
  ROUTE_INPUT_TOKEN_FIELDS,
  OPTIONAL_ROUTE_REF_FIELDS
} = require("./pma-v2-constants");

function summarizeRouteInputs(routeTokens = {}) {
  return compactObject(summarizeReadyTokens(REQUIRED_ROUTE_FIELDS, routeTokens));
}

function deriveRouteStatus(routeTokens = {}) {
  const invalidFields = REQUIRED_ROUTE_FIELDS.filter(
    (fieldName) => routeTokens[fieldName]?.state === "invalid"
  );
  if (invalidFields.length > 0) {
    return "invalid_route_input";
  }

  const missingFields = REQUIRED_ROUTE_FIELDS.filter(
    (fieldName) => routeTokens[fieldName]?.state !== "ready"
  );
  if (missingFields.length > 0) {
    return "missing_route_input";
  }

  return "resolved";
}

function normalizeRouteCandidate(candidate = {}) {
  const tokenSource = {
    packId: candidate.packId || candidate.packRef,
    scenarioRef: candidate.scenarioRef,
    recipientProfileRef: candidate.recipientProfileRef,
    transportProfileRef: candidate.transportProfileRef,
    deliveryProfileRef: candidate.deliveryProfileRef
  };
  const tokenMap = {
    packId: readFormalToken(tokenSource, ROUTE_INPUT_TOKEN_FIELDS.packId),
    scenarioRef: readFormalToken(tokenSource, ROUTE_INPUT_TOKEN_FIELDS.scenarioRef),
    recipientProfileRef: readFormalToken(tokenSource, ROUTE_INPUT_TOKEN_FIELDS.recipientProfileRef),
    transportProfileRef: readFormalToken(tokenSource, ROUTE_INPUT_TOKEN_FIELDS.transportProfileRef),
    deliveryProfileRef: readFormalToken(tokenSource, ROUTE_INPUT_TOKEN_FIELDS.deliveryProfileRef)
  };
  const routeStatus = deriveRouteStatus(tokenMap);

  return compactObject({
    candidateId: candidate.candidateId || candidate.routeId || null,
    routeStatus,
    routeInputs: summarizeRouteInputs(tokenMap),
    confidence: Number.isFinite(Number(candidate.confidence)) ? Number(candidate.confidence) : null
  });
}

function buildRouteMatcherDecision({ formalRequestInput = {}, routeInputs = {} } = {}) {
  const selectionIndex = Array.isArray(formalRequestInput.selectionIndex)
    ? formalRequestInput.selectionIndex
    : null;
  if (!selectionIndex) {
    return {
      matcherStatus: "missing_route_matcher",
      selectedCandidate: null,
      candidateCount: 0,
      matchedCandidateCount: 0
    };
  }

  const normalizedCandidates = selectionIndex
    .map((candidate) => normalizeRouteCandidate(candidate))
    .filter((candidate) => candidate.routeStatus === "resolved");
  const matchedCandidates = normalizedCandidates.filter((candidate) => (
    REQUIRED_ROUTE_FIELDS.every((fieldName) => candidate.routeInputs?.[fieldName] === routeInputs[fieldName])
  ));

  if (matchedCandidates.length === 0) {
    return {
      matcherStatus: "no_matching_route_candidate",
      selectedCandidate: null,
      candidateCount: normalizedCandidates.length,
      matchedCandidateCount: 0
    };
  }

  if (matchedCandidates.length > 1) {
    return {
      matcherStatus: "conflicting_route_candidates",
      selectedCandidate: null,
      candidateCount: normalizedCandidates.length,
      matchedCandidateCount: matchedCandidates.length
    };
  }

  return {
    matcherStatus: "matched",
    selectedCandidate: matchedCandidates[0],
    candidateCount: normalizedCandidates.length,
    matchedCandidateCount: 1
  };
}

function resolveExecutionRoute(normalizedInput = {}) {
  const formalRequestInput = normalizedInput.formalRequestInput || {};
  const routeTokens = {
    packId: readFormalToken(formalRequestInput, ROUTE_INPUT_TOKEN_FIELDS.packId),
    scenarioRef: readFormalToken(formalRequestInput, ROUTE_INPUT_TOKEN_FIELDS.scenarioRef),
    recipientProfileRef: readFormalToken(formalRequestInput, ROUTE_INPUT_TOKEN_FIELDS.recipientProfileRef),
    transportProfileRef: readFormalToken(formalRequestInput, ROUTE_INPUT_TOKEN_FIELDS.transportProfileRef),
    deliveryProfileRef: readFormalToken(formalRequestInput, ROUTE_INPUT_TOKEN_FIELDS.deliveryProfileRef)
  };
  const routeRefTokens = {
    packVariantRef: readFormalToken(formalRequestInput, "packVariantRef"),
    intentTargetRef: readFormalToken(formalRequestInput, "intentTargetRef")
  };
  const routeStatus = deriveRouteStatus(routeTokens);
  const routeInputs = summarizeRouteInputs(routeTokens);
  const matcherDecision = routeStatus === "resolved"
    ? buildRouteMatcherDecision({ formalRequestInput, routeInputs })
    : {
      matcherStatus: "route_input_not_ready",
      selectedCandidate: null,
      candidateCount: 0,
      matchedCandidateCount: 0
    };
  const finalRouteStatus = routeStatus === "resolved" && matcherDecision.matcherStatus === "missing_route_matcher"
    ? "missing_route_matcher"
    : (routeStatus === "resolved" && matcherDecision.matcherStatus === "no_matching_route_candidate"
      ? "unmatched_route_input"
      : (routeStatus === "resolved" && matcherDecision.matcherStatus === "conflicting_route_candidates"
        ? "conflicting_route_input"
        : routeStatus));
  const missingFields = REQUIRED_ROUTE_FIELDS.filter(
    (fieldName) => routeTokens[fieldName]?.state === "missing"
  );
  const invalidFields = REQUIRED_ROUTE_FIELDS.filter(
    (fieldName) => routeTokens[fieldName]?.state === "invalid"
  );
  const resolved = finalRouteStatus === "resolved";

  return {
    schemaVersion: "tad_os_execution_route_v2",
    requestId: normalizedInput.requestId || null,
    packId: routeTokens.packId.value || null,
    scenarioRef: routeTokens.scenarioRef.value || null,
    recipientProfileRef: routeTokens.recipientProfileRef.value || null,
    transportProfileRef: routeTokens.transportProfileRef.value || null,
    deliveryProfileRef: routeTokens.deliveryProfileRef.value || null,
    routeSource: "pma_v2.formal_route",
    packVariantRef: routeRefTokens.packVariantRef.value || null,
    intentTargetRef: routeRefTokens.intentTargetRef.value || null,
    packRef: resolved ? routeTokens.packId.value : null,
    routeStatus: finalRouteStatus,
    routeMatcherStatus: matcherDecision.matcherStatus,
    selectedRouteCandidate: matcherDecision.selectedCandidate || null,
    routeInputs,
    routeDiagnostics: compactObject({
      sourceType: "formal_route_input",
      sourcePath: "normalizedInput.formalRequestInput",
      requestFormalInputStatus: normalizedInput.formalInputStatus || null,
      missingFields,
      invalidFields,
      readyFields: REQUIRED_ROUTE_FIELDS.filter((fieldName) => routeTokens[fieldName]?.state === "ready"),
      candidateCount: matcherDecision.candidateCount,
      matchedCandidateCount: matcherDecision.matchedCandidateCount
    }),
    routeTrace: compactObject({
      resolutionMode: matcherDecision.matcherStatus === "matched"
        ? "pack_selection_index_match"
        : "route_matcher_required",
      sourcePath: "normalizedInput.formalRequestInput",
      validatedFields: REQUIRED_ROUTE_FIELDS.filter((fieldName) => routeTokens[fieldName]?.state === "ready"),
      selectedRefFields: OPTIONAL_ROUTE_REF_FIELDS.filter(
        (fieldName) => routeRefTokens[fieldName]?.state === "ready"
      )
    })
  };
}

module.exports = {
  resolveExecutionRoute
};
