const DYNAMIC_FACT_DETECTOR_SCHEMA_VERSION = "school_safety_dynamic_fact_detector_v0";

function matchesRegionSelector(selector, region) {
  if (!selector) {
    return true;
  }
  if (selector.countryCode && selector.countryCode !== region.countryCode) {
    return false;
  }
  if (selector.provinceCode && selector.provinceCode !== region.provinceCode) {
    return false;
  }
  if (selector.cityCode && selector.cityCode !== region.cityCode) {
    return false;
  }
  if (selector.districtCode && selector.districtCode !== region.districtCode) {
    return false;
  }
  return true;
}

function shouldMatchTimeFact(timeFact, extension) {
  if (timeFact.scenarioScope && !timeFact.scenarioScope.includes(extension.scenario.primary)) {
    return false;
  }
  if (timeFact.timeModeScope && !timeFact.timeModeScope.includes(extension.timeContext.timeMode)) {
    return false;
  }
  if (!matchesRegionSelector(timeFact.regionSelector, extension.region)) {
    return false;
  }
  if (timeFact.warningTags && timeFact.warningTags.length > 0) {
    return timeFact.warningTags.some((tag) => extension.timeContext.warningTags.includes(tag));
  }
  return true;
}

function buildCoverageKey(timeFact) {
  const selector = timeFact.regionSelector || {};
  const warningTags = (timeFact.warningTags || []).slice().sort().join(",");
  const discriminator = [
    timeFact.value?.warningType,
    timeFact.value?.noticeKind,
    timeFact.value?.incidentType,
    timeFact.value?.condition,
    timeFact.value?.label
  ].filter(Boolean).join("|");

  return [
    timeFact.factType,
    selector.countryCode || "",
    selector.provinceCode || "",
    selector.cityCode || "",
    selector.districtCode || "",
    warningTags,
    discriminator
  ].join("::");
}

function normalizeNetworkCheck(networkCheck) {
  return {
    required: Boolean(networkCheck?.required),
    performed: Boolean(networkCheck?.performed),
    checkedAt: networkCheck?.checkedAt || null
  };
}

function buildCandidate(timeFact, matchedQueryRequests) {
  return {
    ...timeFact,
    freshnessStatus: "pending_review",
    networkCheck: normalizeNetworkCheck(timeFact.networkCheck),
    detectionMeta: {
      schemaVersion: DYNAMIC_FACT_DETECTOR_SCHEMA_VERSION,
      detectorMode: "local_dynamic_fact_pack_probe",
      candidateOnly: true,
      candidateReasonCode: "local_pack_candidate_match",
      matchedQueryIds: matchedQueryRequests.map((item) => item.queryId),
      matchedTriggerIds: matchedQueryRequests.map((item) => item.triggerId),
      matchedRequestedFactTypes: matchedQueryRequests.flatMap((item) => item.requestedFactTypes || [])
    }
  };
}

function createDynamicFactDetector(options = {}) {
  const now = typeof options.now === "function" ? options.now : () => new Date().toISOString();

  return {
    detectCandidates({ extension, factQueryPlan, dynamicFactPack, existingTimeFacts = [] }) {
      const requestedFactTypes = Array.isArray(factQueryPlan?.requestedFactTypes)
        ? factQueryPlan.requestedFactTypes
        : [];
      const queryRequests = Array.isArray(factQueryPlan?.queryRequests)
        ? factQueryPlan.queryRequests
        : [];
      const dynamicFacts = Array.isArray(dynamicFactPack?.timeFacts)
        ? dynamicFactPack.timeFacts
        : [];

      if (requestedFactTypes.length === 0 || dynamicFacts.length === 0) {
        return {
          schemaVersion: DYNAMIC_FACT_DETECTOR_SCHEMA_VERSION,
          detectedAt: now(),
          summary: {
            candidateCount: 0,
            source: "dynamic_fact_pack",
            reasonCode: "no_requested_fact_types"
          },
          candidates: []
        };
      }

      const requestedSet = new Set(requestedFactTypes);
      const coverage = new Set(existingTimeFacts.map((item) => buildCoverageKey(item)));
      const candidates = [];

      for (const timeFact of dynamicFacts) {
        if (!requestedSet.has(timeFact.factType)) {
          continue;
        }
        if (!shouldMatchTimeFact(timeFact, extension)) {
          continue;
        }

        const matchedQueryRequests = queryRequests.filter((item) => (item.requestedFactTypes || []).includes(timeFact.factType));
        if (matchedQueryRequests.length === 0) {
          continue;
        }

        const coverageKey = buildCoverageKey(timeFact);
        if (coverage.has(coverageKey)) {
          continue;
        }

        coverage.add(coverageKey);
        candidates.push(buildCandidate(timeFact, matchedQueryRequests));
      }

      return {
        schemaVersion: DYNAMIC_FACT_DETECTOR_SCHEMA_VERSION,
        detectedAt: now(),
        summary: {
          candidateCount: candidates.length,
          source: "dynamic_fact_pack",
          reasonCode: candidates.length > 0 ? "candidates_detected" : "no_candidate_match"
        },
        candidates
      };
    }
  };
}

module.exports = {
  DYNAMIC_FACT_DETECTOR_SCHEMA_VERSION,
  createDynamicFactDetector
};
