const fs = require("node:fs");
const path = require("node:path");

const ALLOWED_LAYERS = ["national", "province", "city", "district"];
const PRIORITY_TIER_RANK = {
  P0: 0,
  P1: 1,
  P2: 2,
  P3: 3
};
const TRAFFIC_TIER_RANK = {
  national: 0,
  high: 1,
  medium: 2,
  low: 3
};
const CITY_ASSET_KEYS = [
  "cityPriorityProfileRefs",
  "cityFactBundleRefs",
  "cityTemplateDeltaRefs",
  "cityRegressionBundleRefs"
];
const DISTRICT_ASSET_KEYS = [
  "districtPriorityProfileRefs",
  "districtFactBundleRefs",
  "districtTemplateDeltaRefs",
  "districtRegressionBundleRefs"
];

function pickScopeCodes(scope) {
  if (!scope) {
    return {
      countryCode: null,
      provinceCode: null,
      cityCode: null,
      districtCode: null,
      schoolStage: null
    };
  }

  return {
    countryCode: scope.countryCode || null,
    provinceCode: scope.provinceCode || null,
    cityCode: scope.cityCode || null,
    districtCode: scope.districtCode || null,
    schoolStage: scope.schoolStage || null
  };
}

function buildIdentity(profile) {
  const scopeCodes = pickScopeCodes(profile.scope);
  let canonicalRegionKey = null;

  if (profile.layer === "national") {
    canonicalRegionKey = `national:${scopeCodes.countryCode || "CN"}`;
  } else if (profile.layer === "province") {
    canonicalRegionKey = `province:${scopeCodes.provinceCode}`;
  } else if (profile.layer === "city") {
    canonicalRegionKey = `city:${scopeCodes.cityCode}`;
  } else if (scopeCodes.schoolStage) {
    canonicalRegionKey = `district:${scopeCodes.districtCode}:${scopeCodes.schoolStage}`;
  } else {
    canonicalRegionKey = `district:${scopeCodes.districtCode}`;
  }

  return {
    schemaVersion: "school_safety_region_identity_v1",
    canonicalRegionKey,
    canonicalPackKey: `${canonicalRegionKey}:${profile.packId}`,
    legacyRegionId: profile.regionId,
    displaySlug: profile.regionId,
    scopeCodes
  };
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function buildProductionTemplates(layer, refs) {
  const normalizedRefs = refs || {};
  let recommendedWorkflow = "region_pack_general";

  if (layer === "province") {
    recommendedWorkflow = "province_to_first_city_and_first_district_v1";
  } else if (layer === "city") {
    recommendedWorkflow = "city_to_first_district_v1";
  } else if (layer === "district") {
    recommendedWorkflow = "district_patch_verification_v1";
  }

  return {
    layerTemplatesRef: normalizedRefs.layerTemplatesRef || null,
    bootstrapTemplatesRef: normalizedRefs.bootstrapTemplatesRef || null,
    acceptanceWritebackRef: normalizedRefs.acceptanceWritebackRef || null,
    recommendedWorkflow
  };
}

function buildAcceptanceOverrideMap(acceptanceWriteback) {
  const overrideMap = new Map();

  for (const item of ensureArray(acceptanceWriteback && acceptanceWriteback.verifiedOverrides)) {
    if (item && item.regionId) {
      overrideMap.set(item.regionId, clone(item));
    }
  }

  return overrideMap;
}

function buildDemandIndex(demandSignals) {
  const provinceMap = new Map();
  const cityMap = new Map();

  if (!demandSignals) {
    return { provinceMap, cityMap };
  }

  for (const item of ensureArray(demandSignals.combinedProvinceRank)) {
    provinceMap.set(item.provinceName, item);
  }

  for (const item of ensureArray(demandSignals.combinedCityRank)) {
    cityMap.set(`${item.provinceName}::${item.cityName}`, item);
  }

  return { provinceMap, cityMap };
}

function normalizeVerificationPlan(plan) {
  return {
    priorityTier: plan && plan.priorityTier ? plan.priorityTier : "P3",
    trafficTier: plan && plan.trafficTier ? plan.trafficTier : "low",
    rolloutMode: plan && plan.rolloutMode ? plan.rolloutMode : "controlled_validation",
    evidenceStatus: plan && plan.evidenceStatus ? plan.evidenceStatus : "awaiting_asset_collection",
    nextTask: plan && plan.nextTask ? plan.nextTask : null,
    blockers: ensureArray(plan && plan.blockers),
    upgradeGate: plan && plan.upgradeGate ? plan.upgradeGate : "需要完成官方依据绑定、回归样本和验收冻结后才可升级为 verified。"
  };
}

function resolveDemandScope(scope, chain) {
  const merged = {
    provinceName: scope && scope.provinceName ? scope.provinceName : null,
    cityName: scope && scope.cityName ? scope.cityName : null
  };

  for (const item of chain) {
    if (!merged.provinceName && item.scope && item.scope.provinceName) {
      merged.provinceName = item.scope.provinceName;
    }

    if (!merged.cityName && item.scope && item.scope.cityName) {
      merged.cityName = item.scope.cityName;
    }
  }

  return merged;
}

function enrichVerificationPlan(plan, demandSignals, scope, chain) {
  const enriched = clone(plan);
  const demandScope = resolveDemandScope(scope, chain);
  const provinceDemand =
    demandSignals &&
    demandScope.provinceName &&
    demandSignals.provinceMap.get(demandScope.provinceName);
  const cityDemand =
    demandSignals &&
    demandScope.provinceName &&
    demandScope.cityName &&
    demandSignals.cityMap.get(`${demandScope.provinceName}::${demandScope.cityName}`);

  enriched.demandSignals = {
    province: provinceDemand
      ? {
          provinceName: provinceDemand.provinceName,
          combinedCompletedStudents: provinceDemand.combinedCompletedStudents,
          events: provinceDemand.events
        }
      : null,
    city: cityDemand
      ? {
          provinceName: cityDemand.provinceName,
          cityName: cityDemand.cityName,
          combinedCompletedStudents: cityDemand.combinedCompletedStudents,
          events: cityDemand.events
        }
      : null
  };

  enriched.demandScore = cityDemand
    ? cityDemand.combinedCompletedStudents
    : provinceDemand
      ? provinceDemand.combinedCompletedStudents
      : 0;

  return enriched;
}

function validateProfile(profile, profileMap) {
  if (!profile.regionId) {
    throw new Error("missing_region_id");
  }

  if (!ALLOWED_LAYERS.includes(profile.layer)) {
    throw new Error(`invalid_layer:${profile.regionId}`);
  }

  if (profile.layer !== "national" && !profile.parentRef) {
    throw new Error(`missing_parent_ref:${profile.regionId}`);
  }

  if (profile.parentRef && !profileMap.has(profile.parentRef)) {
    throw new Error(`parent_not_found:${profile.regionId}`);
  }

  if (profile.layer === "province" && !(profile.scope && profile.scope.provinceCode)) {
    throw new Error(`missing_province_code:${profile.regionId}`);
  }

  if (profile.layer === "city" && !(profile.scope && profile.scope.cityCode)) {
    throw new Error(`missing_city_code:${profile.regionId}`);
  }

  if (profile.layer === "district" && !(profile.scope && profile.scope.districtCode)) {
    throw new Error(`missing_district_code:${profile.regionId}`);
  }

  if (profile.layer === "district") {
    const districtAssets = profile.districtAssets || {};
    const unknownKeys = Object.keys(districtAssets).filter(
      (key) => !DISTRICT_ASSET_KEYS.includes(key)
    );

    if (unknownKeys.length > 0) {
      throw new Error(`unknown_district_asset_keys:${profile.regionId}:${unknownKeys.join(",")}`);
    }
  }

  if (profile.layer === "city" && profile.cityAssets) {
    const unknownKeys = Object.keys(profile.cityAssets).filter(
      (key) => !CITY_ASSET_KEYS.includes(key)
    );

    if (unknownKeys.length > 0) {
      throw new Error(`unknown_city_asset_keys:${profile.regionId}:${unknownKeys.join(",")}`);
    }
  }
}

function getInheritanceChain(profile, profileMap) {
  const chain = [];
  const visited = new Set();
  let cursor = profile;

  while (cursor) {
    if (visited.has(cursor.regionId)) {
      throw new Error(`circular_parent_ref:${cursor.regionId}`);
    }

    visited.add(cursor.regionId);
    chain.unshift(cursor);
    cursor = cursor.parentRef ? profileMap.get(cursor.parentRef) : null;
  }

  return chain;
}

function buildConsumptionOrder(chain) {
  return chain.map((profile) => {
    if (profile.layer === "national") {
      return "national_base_pack";
    }

    if (profile.layer === "province") {
      return "province_overlay_pack";
    }

    if (profile.layer === "city") {
      return "city_pack";
    }

    return "district_delta_pack";
  });
}

function collectRefs(chain, key) {
  return chain.flatMap((profile) => ensureArray(profile.assets && profile.assets[key]));
}

function buildUpgradeQueue(compiledPacks) {
  return compiledPacks
    .filter((pack) => pack.status !== "verified")
    .map((pack) => ({
      regionId: pack.regionId,
      canonicalRegionKey: pack.identity.canonicalRegionKey,
      displayName: pack.displayName,
      layer: pack.layer,
      status: pack.status,
      priorityTier: pack.verificationPlan.priorityTier,
      trafficTier: pack.verificationPlan.trafficTier,
      demandScore: pack.verificationPlan.demandScore,
      rolloutMode: pack.verificationPlan.rolloutMode,
      evidenceStatus: pack.verificationPlan.evidenceStatus,
      productionTemplates: pack.productionTemplates,
      nextTask: pack.verificationPlan.nextTask,
      blockers: pack.verificationPlan.blockers,
      upgradeGate: pack.verificationPlan.upgradeGate
    }))
    .sort((left, right) => {
      const priorityDiff =
        (PRIORITY_TIER_RANK[left.priorityTier] ?? PRIORITY_TIER_RANK.P3) -
        (PRIORITY_TIER_RANK[right.priorityTier] ?? PRIORITY_TIER_RANK.P3);

      if (priorityDiff !== 0) {
        return priorityDiff;
      }

      const demandDiff = (right.demandScore || 0) - (left.demandScore || 0);

      if (demandDiff !== 0) {
        return demandDiff;
      }

      const trafficDiff =
        (TRAFFIC_TIER_RANK[left.trafficTier] ?? TRAFFIC_TIER_RANK.low) -
        (TRAFFIC_TIER_RANK[right.trafficTier] ?? TRAFFIC_TIER_RANK.low);

      if (trafficDiff !== 0) {
        return trafficDiff;
      }

      return left.regionId.localeCompare(right.regionId, "zh-CN");
    });
}

function compileProfile(profile, profileMap, defaults, demandIndex) {
  const chain = getInheritanceChain(profile, profileMap);
  const districtProfile = chain.findLast((item) => item.layer === "district") || null;
  const cityProfile = chain.findLast((item) => item.layer === "city") || null;
  const provinceProfile = chain.findLast((item) => item.layer === "province") || null;
  const nationalProfile = chain.find((item) => item.layer === "national") || null;
  const cityAssets = clone((cityProfile && cityProfile.cityAssets) || {});
  const districtAssets = clone((districtProfile && districtProfile.districtAssets) || {});
  const verificationPlan = enrichVerificationPlan(
    normalizeVerificationPlan(profile.verificationPlan),
    demandIndex,
    profile.scope,
    chain
  );

  return {
    schemaVersion: "school_safety_region_pack_compiled_v1",
    generatedAt: defaults.generatedAt,
    packId: profile.packId,
    regionId: profile.regionId,
    identity: buildIdentity(profile),
    displayName: profile.displayName,
    layer: profile.layer,
    scope: clone(profile.scope),
    status: profile.status,
    routing: clone(profile.routing || {}),
    inheritanceChain: chain.map((item) => ({
      regionId: item.regionId,
      layer: item.layer,
      packId: item.packId,
      displayName: item.displayName,
      status: item.status
    })),
    consumptionOrder: buildConsumptionOrder(chain),
    inheritedRefs: {
      nationalBasePack: nationalProfile ? nationalProfile.packId : null,
      provinceOverlayPack: provinceProfile ? provinceProfile.packId : null,
      cityPack: cityProfile ? cityProfile.packId : null,
      districtDeltaPack: districtProfile ? districtProfile.packId : null
    },
    inheritedAssets: {
      metaRuleRefs: collectRefs(chain, "metaRuleRefs"),
      guardrailRefs: collectRefs(chain, "guardrailRefs"),
      templateFrameRefs: collectRefs(chain, "templateFrameRefs"),
      dynamicFactWhitelistRefs: collectRefs(chain, "dynamicFactWhitelistRefs")
    },
    cityAssets,
    districtAssets,
    verificationPlan,
    productionTemplates: buildProductionTemplates(profile.layer, defaults.productionTemplateRefs),
    hardRules: clone(defaults.hardRules || []),
    notes: clone(profile.notes || [])
  };
}

function applyAcceptanceWriteback(compiledPack, overrideMap) {
  const override = overrideMap.get(compiledPack.regionId);

  if (!override) {
    return compiledPack;
  }

  const nextPack = clone(compiledPack);

  if (override.status) {
    nextPack.status = override.status;
  }

  if (override.verificationPlan) {
    nextPack.verificationPlan = {
      ...nextPack.verificationPlan,
      ...clone(override.verificationPlan)
    };
  }

  if (override.acceptance) {
    nextPack.acceptanceWriteback = clone(override.acceptance);
  }

  return nextPack;
}

function compileBatch(config) {
  const defaults = {
    generatedAt: new Date().toISOString(),
    productionTemplateRefs: clone((config.defaults && config.defaults.productionTemplateRefs) || {}),
    hardRules: ensureArray(config.defaults && config.defaults.hardRules)
  };
  const profiles = ensureArray(config.profiles);
  const demandIndex = buildDemandIndex(config.demandSignals);
  const acceptanceOverrideMap = buildAcceptanceOverrideMap(config.acceptanceWriteback);
  const profileMap = new Map();

  for (const profile of profiles) {
    if (profileMap.has(profile.regionId)) {
      throw new Error(`duplicate_region_id:${profile.regionId}`);
    }

    profileMap.set(profile.regionId, profile);
  }

  for (const profile of profiles) {
    validateProfile(profile, profileMap);
  }

  const compiledPacks = profiles
    .map((profile) => compileProfile(profile, profileMap, defaults, demandIndex))
    .map((pack) => applyAcceptanceWriteback(pack, acceptanceOverrideMap));
  const upgradeQueue = buildUpgradeQueue(compiledPacks);

  return {
    schemaVersion: "school_safety_region_pack_batch_output_v1",
    generatedAt: defaults.generatedAt,
    profileCount: profiles.length,
    packCount: compiledPacks.length,
    packs: compiledPacks,
    upgradeQueue
  };
}

function writeCompiledBatchFromConfig(config, outputDir) {
  const compiled = compileBatch(config);

  fs.mkdirSync(outputDir, { recursive: true });

  const index = {
    schemaVersion: compiled.schemaVersion,
    generatedAt: compiled.generatedAt,
    profileCount: compiled.profileCount,
    packCount: compiled.packCount,
    packs: compiled.packs.map((pack) => ({
      regionId: pack.regionId,
      canonicalRegionKey: pack.identity.canonicalRegionKey,
      displayName: pack.displayName,
      layer: pack.layer,
      status: pack.status,
      packId: pack.packId,
      fileName: `${pack.regionId}.json`
    }))
  };
  const queue = {
    schemaVersion: compiled.schemaVersion,
    generatedAt: compiled.generatedAt,
    queueCount: compiled.upgradeQueue.length,
    items: compiled.upgradeQueue
  };

  fs.writeFileSync(
    path.join(outputDir, "index.json"),
    `${JSON.stringify(index, null, 2)}\n`,
    "utf8"
  );
  fs.writeFileSync(
    path.join(outputDir, "upgrade-queue.json"),
    `${JSON.stringify(queue, null, 2)}\n`,
    "utf8"
  );

  for (const pack of compiled.packs) {
    fs.writeFileSync(
      path.join(outputDir, `${pack.regionId}.json`),
      `${JSON.stringify(pack, null, 2)}\n`,
      "utf8"
    );
  }

  return compiled;
}

function writeCompiledBatch(configPath, outputDir) {
  const config = readJson(configPath);
  return writeCompiledBatchFromConfig(config, outputDir);
}

module.exports = {
  compileBatch,
  writeCompiledBatch,
  writeCompiledBatchFromConfig
};
