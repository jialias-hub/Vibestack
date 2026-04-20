const fs = require("node:fs");
const path = require("node:path");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function mergeSourceHints(primaryHints, fallbackHints, contract) {
  const minHints = ((contract || {}).sourceHintPolicy || {}).minHintsPerDraft || 3;
  const merged = [...ensureArray(primaryHints), ...ensureArray(fallbackHints)]
    .map((item) => String(item || "").trim())
    .filter(Boolean);
  const deduped = [...new Set(merged)];
  return deduped.slice(0, Math.max(minHints, deduped.length));
}

function buildHintDrafts(hints, layer) {
  const channelMap = {
    province: "gov_province_portal",
    city: "gov_city_portal",
    district: "gov_district_portal"
  };

  return hints.map((hint, index) => ({
    hintId: `${layer}_hint_${index + 1}`,
    sourceClass: layer === "province" ? "official_province" : layer === "city" ? "official_city" : "official_district",
    suggestedOrg: hint,
    suggestedChannel: channelMap[layer] || "gov_portal",
    purpose: "fact_collection_draft_only"
  }));
}

function buildDraftStatus(candidateStatus, contract) {
  const statuses = (contract || {}).draftStatuses || {};
  return candidateStatus === "candidate_ready" ? statuses.ready || "draft_ready_for_collection" : statuses.review || "draft_needs_manual_review";
}

function buildFactBundleDraft(layer, placeholders, typePolicy, candidate, contract) {
  const factTypeMap = {
    province: typePolicy.provinceAllowedTypes || [],
    city: typePolicy.cityAllowedTypes || [],
    district: typePolicy.districtAllowedTypes || []
  };
  const allowedFactTypes = factTypeMap[layer] || [];

  return {
    schemaVersion: "school_safety_fact_bundle_draft_v1",
    layer,
    draftStatus: buildDraftStatus(candidate.candidateStatus, contract),
    scope: {
      canonicalRegionKey: candidate.canonicalRegionKey || null,
      regionId: candidate.regionId || null,
      provinceName: candidate.provinceName || null,
      cityName: candidate.cityName || null,
      districtName: candidate.districtName || null
    },
    allowedFactTypes,
    helperOnlySignals: [
      "dkb_demand_score",
      "event_heat_distribution"
    ],
    placeholderFacts: clone(placeholders),
    forbiddenInferences: clone((contract || {}).forbiddenInferences || [])
  };
}

function buildProvinceDrafts(candidateQueue, automationContract, draftContract) {
  const placeholders = (((draftContract || {}).placeholderTemplates || {}).province) || [];
  const typePolicy = (draftContract || {}).factTypePolicy || {};

  return ensureArray(candidateQueue.provinceCandidates).map((candidate) => {
    const hints = mergeSourceHints(
      candidate.officialSourceHints,
      (((automationContract || {}).officialSourceHints || {}).province),
      draftContract
    );

    return {
      draftId: `fact_draft_province_${candidate.regionId || candidate.rank}`,
      layer: "province",
      candidateId: candidate.candidateId,
      candidateStatus: candidate.candidateStatus,
      candidateScore: candidate.candidateScore || 0,
      demandScore: candidate.demandScore || 0,
      sourceHintsDraft: buildHintDrafts(hints, "province"),
      factBundleDraft: buildFactBundleDraft("province", placeholders, typePolicy, candidate, draftContract),
      nextAction:
        candidate.candidateStatus === "candidate_ready"
          ? "collect_official_province_sources_and_fill_placeholders"
          : "manual_binding_then_collect_sources"
    };
  });
}

function buildCityDrafts(candidateQueue, automationContract, draftContract) {
  const placeholders = (((draftContract || {}).placeholderTemplates || {}).city) || [];
  const typePolicy = (draftContract || {}).factTypePolicy || {};

  return ensureArray(candidateQueue.cityCandidates).map((candidate) => {
    const hints = mergeSourceHints(
      candidate.officialSourceHints,
      (((automationContract || {}).officialSourceHints || {}).city),
      draftContract
    );

    return {
      draftId: `fact_draft_city_${candidate.regionId || candidate.rank}`,
      layer: "city",
      candidateId: candidate.candidateId,
      candidateStatus: candidate.candidateStatus,
      candidateScore: candidate.candidateScore || 0,
      demandScore: candidate.demandScore || 0,
      parentRef: candidate.parentRef || null,
      sourceHintsDraft: buildHintDrafts(hints, "city"),
      factBundleDraft: buildFactBundleDraft("city", placeholders, typePolicy, candidate, draftContract),
      nextAction:
        candidate.candidateStatus === "candidate_ready"
          ? "collect_city_notice_and_traffic_weather_sources"
          : "resolve_city_binding_or_strategy_then_collect_sources"
    };
  });
}

function buildDistrictDrafts(candidateQueue, automationContract, draftContract) {
  const placeholders = (((draftContract || {}).placeholderTemplates || {}).district) || [];
  const typePolicy = (draftContract || {}).factTypePolicy || {};

  return ensureArray(candidateQueue.districtBootstrapCandidates).map((candidate) => {
    const hints = mergeSourceHints(
      candidate.officialSourceHints,
      (((automationContract || {}).officialSourceHints || {}).district),
      draftContract
    );

    return {
      draftId: `fact_draft_district_${candidate.regionId || candidate.rank}`,
      layer: "district",
      candidateId: candidate.candidateId,
      candidateStatus: candidate.candidateStatus || "candidate_ready",
      demandScore: candidate.demandScore || 0,
      basedOnCityCandidateId: candidate.basedOnCityCandidateId || null,
      sourceHintsDraft: buildHintDrafts(hints, "district"),
      factBundleDraft: buildFactBundleDraft("district", placeholders, typePolicy, candidate, draftContract),
      nextAction: "collect_district_notice_and_school_perimeter_sources"
    };
  });
}

function compileRegionFactDraftBundle(input) {
  const candidateQueue = input.candidateQueue || {};
  const automationContract = input.automationContract || {};
  const draftContract = input.draftContract || {};
  const provinceFactDrafts = buildProvinceDrafts(candidateQueue, automationContract, draftContract);
  const cityFactDrafts = buildCityDrafts(candidateQueue, automationContract, draftContract);
  const districtFactDrafts = buildDistrictDrafts(candidateQueue, automationContract, draftContract);
  const allDrafts = [...provinceFactDrafts, ...cityFactDrafts, ...districtFactDrafts];
  const readyDraftCount = allDrafts.filter(
    (item) => item.factBundleDraft && item.factBundleDraft.draftStatus === "draft_ready_for_collection"
  ).length;
  const reviewDraftCount = allDrafts.length - readyDraftCount;

  return {
    schemaVersion: "school_safety_region_fact_draft_bundle_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      candidateQueueSchemaVersion: candidateQueue.schemaVersion || null,
      automationContractSchemaVersion: automationContract.schemaVersion || null,
      draftContractSchemaVersion: draftContract.schemaVersion || null
    },
    summary: {
      provinceDraftCount: provinceFactDrafts.length,
      cityDraftCount: cityFactDrafts.length,
      districtDraftCount: districtFactDrafts.length,
      totalDraftCount: allDrafts.length,
      readyDraftCount,
      reviewDraftCount
    },
    hardRules: [...new Set([...ensureArray(candidateQueue.hardRules), ...ensureArray(draftContract.hardRules)])],
    provinceFactDrafts,
    cityFactDrafts,
    districtFactDrafts
  };
}

function writeRegionFactDraftBundle(outputPath, input) {
  const compiled = compileRegionFactDraftBundle(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeRegionFactDraftBundleFromFiles(options) {
  return writeRegionFactDraftBundle(options.outputPath, {
    candidateQueue: readJson(options.candidateQueuePath),
    automationContract: readJson(options.automationContractPath),
    draftContract: readJson(options.draftContractPath)
  });
}

module.exports = {
  compileRegionFactDraftBundle,
  writeRegionFactDraftBundle,
  writeRegionFactDraftBundleFromFiles
};
