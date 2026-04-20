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

function normalizeProvinceName(name, normalization) {
  const aliases = (normalization && normalization.provinceAliases) || {};
  return aliases[name] || name;
}

function buildExistingCoverage(batchConfig, contract) {
  const profileMap = new Map(
    ensureArray(batchConfig && batchConfig.profiles).map((profile) => [profile.regionId, profile])
  );
  const provinceNames = new Set();
  const cityKeys = new Set();
  const provinceRegionIds = new Map();
  const cityRegionIds = new Map();

  for (const profile of ensureArray(batchConfig && batchConfig.profiles)) {
    const scope = profile.scope || {};
    let provinceName = scope.provinceName || null;
    let cursor = profile.parentRef ? profileMap.get(profile.parentRef) : null;

    while (!provinceName && cursor) {
      provinceName = (cursor.scope && cursor.scope.provinceName) || null;
      cursor = cursor.parentRef ? profileMap.get(cursor.parentRef) : null;
    }

    provinceName = normalizeProvinceName(provinceName, contract.normalization);

    if (profile.layer === "province" && provinceName) {
      provinceNames.add(provinceName);
      provinceRegionIds.set(provinceName, profile.regionId);
    }

    if (profile.layer === "city" && provinceName && scope.cityName) {
      const key = `${provinceName}::${scope.cityName}`;
      cityKeys.add(key);
      cityRegionIds.set(key, profile.regionId);
    }
  }

  return {
    provinceNames,
    cityKeys,
    provinceRegionIds,
    cityRegionIds
  };
}

function buildProvinceDemandMap(demandSignals, contract) {
  const demandMap = new Map();

  for (const item of ensureArray(demandSignals && demandSignals.combinedProvinceRank)) {
    const provinceName = normalizeProvinceName(item.provinceName, contract.normalization);
    demandMap.set(provinceName, {
      provinceName,
      sourceProvinceName: item.provinceName,
      combinedCompletedStudents: item.combinedCompletedStudents || 0,
      events: clone(item.events || {})
    });
  }

  return demandMap;
}

function pickTopCityByProvince(demandSignals, contract) {
  const cityMap = new Map();

  for (const item of ensureArray(demandSignals && demandSignals.combinedCityRank)) {
    const provinceName = normalizeProvinceName(item.provinceName, contract.normalization);

    if (!cityMap.has(provinceName)) {
      cityMap.set(provinceName, {
        provinceName,
        cityName: item.cityName,
        combinedCompletedStudents: item.combinedCompletedStudents || 0
      });
    }
  }

  return cityMap;
}

function buildProvinceCandidates(demandSignals, batchConfig, contract) {
  const coverage = buildExistingCoverage(batchConfig, contract);
  const provinceDemandMap = buildProvinceDemandMap(demandSignals, contract);
  const topCityByProvince = pickTopCityByProvince(demandSignals, contract);
  const excluded = new Set(ensureArray(contract.normalization && contract.normalization.excludedProvinceNames));
  const provinceBindings = contract.provinceBindings || {};
  const rules = contract.candidateRules || {};
  const rawCandidates = ensureArray(demandSignals && demandSignals.combinedProvinceRank)
    .map((item) => {
      const provinceName = normalizeProvinceName(item.provinceName, contract.normalization);
      return {
        provinceName,
        sourceProvinceName: item.provinceName,
        combinedCompletedStudents: item.combinedCompletedStudents || 0,
        events: clone(item.events || {})
      };
    })
    .filter((item) => !excluded.has(item.sourceProvinceName))
    .filter((item) => !coverage.provinceNames.has(item.provinceName))
    .filter((item) => item.combinedCompletedStudents >= (rules.minProvinceDemandScore || 0));

  const maxDemand = rawCandidates[0] ? rawCandidates[0].combinedCompletedStudents : 0;
  return rawCandidates.slice(0, rules.provinceTopN || rawCandidates.length).map((item, index) => {
    const binding = provinceBindings[item.provinceName] || null;
    const topCity = topCityByProvince.get(item.provinceName) || null;
    const normalizedScore = maxDemand > 0 ? item.combinedCompletedStudents / maxDemand : 0;
    const score = Math.round(normalizedScore * 70 + (topCity ? 20 : 0) + Object.keys(item.events).length * 5);
    const hasCodeBinding = Boolean(binding && binding.provinceCode);

    return {
      candidateId: hasCodeBinding ? `province:${binding.provinceCode}` : `province_name:${item.provinceName}`,
      layer: "province",
      rank: index + 1,
      provinceName: item.provinceName,
      sourceProvinceName: item.sourceProvinceName,
      canonicalRegionKey: hasCodeBinding ? `province:${binding.provinceCode}` : null,
      regionId: binding ? binding.regionId : null,
      displaySlug: binding ? binding.displaySlug : null,
      packId: binding ? binding.packId : null,
      specialRegionType: binding && binding.specialRegionType ? binding.specialRegionType : null,
      demandScore: item.combinedCompletedStudents,
      eventCount: Object.keys(item.events).length,
      events: item.events,
      topCityCandidate: topCity,
      officialSourceHints: clone(contract.officialSourceHints && contract.officialSourceHints.province),
      readiness: {
        hasCodeBinding,
        hasTopCityCandidate: Boolean(topCity)
      },
      candidateStatus: hasCodeBinding ? "candidate_ready" : "needs_code_binding",
      candidateScore: score,
      recommendedAction: hasCodeBinding
        ? "create_province_overlay_and_first_city"
        : "bind_province_code_then_create_overlay",
      draftProfile: {
        regionId: binding ? binding.regionId : null,
        packId: binding ? binding.packId : null,
        displayName: `${item.provinceName} Overlay Pack`,
        layer: "province",
        parentRef: "cn_base",
        status: "planned",
        scope: {
          countryCode: "CN",
          provinceCode: binding ? binding.provinceCode : null,
          provinceName: item.provinceName
        }
      }
    };
  });
}

function buildCityCandidates(demandSignals, batchConfig, contract) {
  const coverage = buildExistingCoverage(batchConfig, contract);
  const provinceDemandMap = buildProvinceDemandMap(demandSignals, contract);
  const provinceCandidates = buildProvinceCandidates(demandSignals, batchConfig, contract);
  const provinceCandidateMap = new Map(provinceCandidates.map((item) => [item.provinceName, item]));
  const cityBindings = contract.cityBindings || {};
  const rules = contract.candidateRules || {};
  const cityPerProvinceCounter = new Map();
  const rawCandidates = ensureArray(demandSignals && demandSignals.combinedCityRank)
    .map((item) => {
      const provinceName = normalizeProvinceName(item.provinceName, contract.normalization);
      return {
        provinceName,
        sourceProvinceName: item.provinceName,
        cityName: item.cityName,
        combinedCompletedStudents: item.combinedCompletedStudents || 0,
        events: clone(item.events || {})
      };
    })
    .filter((item) => !coverage.cityKeys.has(`${item.provinceName}::${item.cityName}`))
    .filter((item) => item.combinedCompletedStudents >= (rules.minCityDemandScore || 0));

  const selected = [];
  for (const item of rawCandidates) {
    const currentCount = cityPerProvinceCounter.get(item.provinceName) || 0;
    if (currentCount >= (rules.maxCitiesPerProvince || Number.POSITIVE_INFINITY)) {
      continue;
    }
    selected.push(item);
    cityPerProvinceCounter.set(item.provinceName, currentCount + 1);
    if (selected.length >= (rules.cityTopN || rawCandidates.length)) {
      break;
    }
  }

  const maxDemand = selected[0] ? selected[0].combinedCompletedStudents : 0;
  return selected.map((item, index) => {
    const binding = cityBindings[`${item.provinceName}::${item.cityName}`] || null;
    const provinceDemand = provinceDemandMap.get(item.provinceName);
    const concentrationShare =
      provinceDemand && provinceDemand.combinedCompletedStudents > 0
        ? item.combinedCompletedStudents / provinceDemand.combinedCompletedStudents
        : 0;
    const parentExistingRegionId = coverage.provinceRegionIds.get(item.provinceName) || null;
    const parentCandidate = provinceCandidateMap.get(item.provinceName) || null;
    const hasCityCodeBinding = Boolean(binding && binding.cityCode);
    const hasFirstDistrictHint = Boolean(binding && binding.firstDistrictHint);
    const parentStatus = parentExistingRegionId
      ? "verified_existing_parent"
      : parentCandidate
        ? "candidate_parent_ready"
        : "missing_parent_candidate";
    const normalizedScore = maxDemand > 0 ? item.combinedCompletedStudents / maxDemand : 0;
    const score = Math.round(
      normalizedScore * 55 +
        concentrationShare * 25 +
        (parentExistingRegionId ? 15 : parentCandidate ? 10 : 0) +
        (hasFirstDistrictHint ? 5 : 0)
    );
    const candidateStatus =
      binding && binding.bindingStatus
        ? binding.bindingStatus
        : hasCityCodeBinding
          ? "candidate_ready"
          : "needs_code_binding";

    return {
      candidateId: hasCityCodeBinding ? `city:${binding.cityCode}` : `city_name:${item.provinceName}::${item.cityName}`,
      layer: "city",
      rank: index + 1,
      provinceName: item.provinceName,
      cityName: item.cityName,
      sourceProvinceName: item.sourceProvinceName,
      canonicalRegionKey: hasCityCodeBinding ? `city:${binding.cityCode}` : null,
      regionId: binding ? binding.regionId : null,
      displaySlug: binding ? binding.displaySlug : null,
      packId: binding ? binding.packId : null,
      specialRegionType: binding && binding.specialRegionType ? binding.specialRegionType : null,
      demandScore: item.combinedCompletedStudents,
      provinceDemandScore: provinceDemand ? provinceDemand.combinedCompletedStudents : 0,
      concentrationShare: Number(concentrationShare.toFixed(4)),
      eventCount: Object.keys(item.events).length,
      events: item.events,
      parentRef: parentExistingRegionId || (parentCandidate ? parentCandidate.regionId : null),
      parentStatus,
      officialSourceHints: clone(contract.officialSourceHints && contract.officialSourceHints.city),
      readiness: {
        hasParentBinding: Boolean(parentExistingRegionId || parentCandidate),
        hasCityCodeBinding,
        hasFirstDistrictHint
      },
      firstDistrictHint: binding && binding.firstDistrictHint ? clone(binding.firstDistrictHint) : null,
      candidateStatus,
      candidateScore: score,
      recommendedAction:
        candidateStatus === "candidate_ready" && hasFirstDistrictHint
          ? "bootstrap_city_assets_and_first_district"
          : candidateStatus === "candidate_ready"
            ? "create_city_assets_then_choose_first_district"
            : candidateStatus === "needs_district_strategy_review"
              ? "review_city_structure_then_select_first_district"
              : "bind_city_code_then_bootstrap",
      draftProfile: {
        regionId: binding ? binding.regionId : null,
        packId: binding ? binding.packId : null,
        displayName: `${item.cityName}市级 Pack`,
        layer: "city",
        parentRef: parentExistingRegionId || (parentCandidate ? parentCandidate.regionId : null),
        status: "planned",
        scope: {
          countryCode: "CN",
          provinceCode:
            (contract.provinceBindings[item.provinceName] &&
              contract.provinceBindings[item.provinceName].provinceCode) ||
            null,
          provinceName: item.provinceName,
          cityCode: binding && binding.cityCode ? binding.cityCode : null,
          cityName: item.cityName
        }
      }
    };
  });
}

function buildDistrictBootstrapCandidates(cityCandidates, contract) {
  return cityCandidates
    .filter((item) => item.firstDistrictHint)
    .map((item, index) => ({
      candidateId: `district:${item.firstDistrictHint.districtCode}:primary`,
      layer: "district",
      rank: index + 1,
      basedOnCityCandidateId: item.candidateId,
      provinceName: item.provinceName,
      cityName: item.cityName,
      districtName: item.firstDistrictHint.districtName,
      canonicalRegionKey: `district:${item.firstDistrictHint.districtCode}:primary`,
      regionId: item.firstDistrictHint.regionId,
      displaySlug: item.firstDistrictHint.displaySlug,
      packId: item.firstDistrictHint.packId,
      officialSourceHints: clone(contract.officialSourceHints && contract.officialSourceHints.district),
      candidateStatus: "candidate_ready",
      recommendedAction: "bootstrap_first_district_delta_and_regression_bundle"
    }));
}

function compileDkbRegionCandidateQueue(input) {
  const demandSignals = input.demandSignals;
  const batchConfig = input.batchConfig;
  const contract = input.contract;
  const provinceCandidates = buildProvinceCandidates(demandSignals, batchConfig, contract);
  const cityCandidates = buildCityCandidates(demandSignals, batchConfig, contract);
  const districtBootstrapCandidates = buildDistrictBootstrapCandidates(cityCandidates, contract);
  const readyCount =
    provinceCandidates.filter((item) => item.candidateStatus === "candidate_ready").length +
    cityCandidates.filter((item) => item.candidateStatus === "candidate_ready").length +
    districtBootstrapCandidates.length;
  const needsManualReviewCount =
    provinceCandidates.filter((item) => item.candidateStatus !== "candidate_ready").length +
    cityCandidates.filter((item) => item.candidateStatus !== "candidate_ready").length;

  return {
    schemaVersion: "school_safety_dkb_region_candidate_queue_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      demandSignalsSchemaVersion: demandSignals.schemaVersion,
      batchInputSchemaVersion: batchConfig.schemaVersion,
      contractSchemaVersion: contract.schemaVersion
    },
    summary: {
      provinceCandidateCount: provinceCandidates.length,
      cityCandidateCount: cityCandidates.length,
      districtBootstrapCandidateCount: districtBootstrapCandidates.length,
      readyCount,
      needsManualReviewCount
    },
    hardRules: clone(contract.hardRules || []),
    provinceCandidates,
    cityCandidates,
    districtBootstrapCandidates
  };
}

function writeDkbRegionCandidateQueue(outputPath, input) {
  const compiled = compileDkbRegionCandidateQueue(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeDkbRegionCandidateQueueFromFiles(options) {
  return writeDkbRegionCandidateQueue(options.outputPath, {
    demandSignals: readJson(options.demandSignalsPath),
    batchConfig: readJson(options.batchConfigPath),
    contract: readJson(options.contractPath)
  });
}

module.exports = {
  compileDkbRegionCandidateQueue,
  writeDkbRegionCandidateQueue,
  writeDkbRegionCandidateQueueFromFiles
};
