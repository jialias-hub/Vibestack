const DEFAULT_V1_COMPILE_ORDER = [
  "official_meta_rules",
  "platform_guardrails",
  "regional_or_temporal_overlays",
  "time_triggers",
  "event_triggers",
  "fact_bound_overlays"
];

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function dedupeStrings(items) {
  return Array.from(new Set(ensureArray(items).filter(Boolean)));
}

function defaultEvidenceMeta() {
  return {
    sourceScope: null,
    sourceUrl: null,
    sourcePublishedAt: null,
    lastVerifiedAt: null,
    evidenceLevel: null
  };
}

function mapV0LayerToDirectory(rule) {
  if (rule.layer === "scenario_core") {
    return "official_meta_rules";
  }

  if (rule.layer === "risk_guardrail") {
    return "platform_guardrails";
  }

  return "regional_or_temporal_overlays";
}

function normalizeV0Rule(rule, ruleSetId, scenario) {
  return {
    assetId: rule.ruleId,
    entryId: rule.ruleId,
    scenario: scenario || rule.scenarioScope?.[0] || "shared",
    scenarioScopes: ensureArray(rule.scenarioScope),
    semanticLayer: mapV0LayerToDirectory(rule),
    entryType: "static_rule",
    summaryEffect: rule.outputs?.summaryEffect || "resolved",
    regionSelector: rule.regionSelector || null,
    audienceScope: rule.audienceScope || null,
    conditions: rule.conditions || { all: [], any: [], none: [] },
    outputs: {
      requiredPoints: ensureArray(rule.outputs?.requiredPoints),
      prohibitedClaims: ensureArray(rule.outputs?.prohibitedClaims),
      clarificationNeeds: ensureArray(rule.outputs?.clarificationNeeds)
    },
    resolverHints: rule.resolverHints || {},
    evidenceMeta: {
      ...defaultEvidenceMeta(),
      ...(rule.evidenceMeta || {})
    },
    sourceMode: "v0_compat",
    title: rule.title || null,
    originalRuleSetId: ruleSetId
  };
}

function normalizeV0Library(ruleLibrary) {
  const directories = {
    official_meta_rules: [],
    platform_guardrails: [],
    regional_or_temporal_overlays: [],
    time_triggers: [],
    event_triggers: [],
    fact_bound_overlays: []
  };

  for (const ruleSet of ensureArray(ruleLibrary.ruleSets)) {
    for (const rule of ensureArray(ruleSet.rules)) {
      const normalized = normalizeV0Rule(rule, ruleSet.ruleSetId, ruleSet.scenario);
      directories[normalized.semanticLayer].push(normalized);
    }
  }

  return {
    schemaVersion: ruleLibrary.schemaVersion,
    runtimeSchemaVersion: "school_safety_rule_runtime_asset_v1",
    sourceMode: "v0_compat",
    compileOrder: DEFAULT_V1_COMPILE_ORDER,
    dynamicTruthPolicy: {
      forbidStaticCurrentnessClaims: false,
      allowedDynamicCarriers: []
    },
    directories
  };
}

function buildPackRuntimeMeta(asset, packProfile) {
  if (!packProfile.isPackRuleSet) {
    return null;
  }

  return {
    isPackRuleAsset: true,
    packProfileId: packProfile.profileId || null,
    packSchemaVersion: packProfile.schemaVersion || null,
    supportedPackKinds: ensureArray(packProfile.supportedPackKinds),
    activationPolicy: packProfile.activationPolicy || null,
    activationConditions: asset.activationConditions || null,
    packKind: asset.packKind || null,
    requiredStructure: ensureArray(asset.requiredStructure),
    mappingHints: asset.mappingHints || {},
    title: asset.title || null
  };
}

function normalizeV1StaticAsset(asset, semanticLayer, packProfile) {
  return {
    assetId: asset.assetId || asset.ruleId,
    entryId: asset.ruleId || asset.assetId,
    scenario: asset.scenario || asset.scenarioScope?.[0] || "shared",
    scenarioScopes: ensureArray(asset.scenarioScope),
    semanticLayer,
    entryType: "static_rule",
    summaryEffect: asset.summaryEffect || "resolved",
    regionSelector: asset.regionSelector || null,
    audienceScope: asset.audienceScope || null,
    conditions: asset.conditions || { all: [], any: [], none: [] },
    outputs: {
      requiredPoints: ensureArray(asset.requiredPoints),
      prohibitedClaims: ensureArray(asset.prohibitedClaims),
      clarificationNeeds: ensureArray(asset.clarificationNeeds)
    },
    resolverHints: asset.resolverHints || {},
    lexicon: ensureArray(asset.lexicon),
    evidenceMeta: {
      ...defaultEvidenceMeta(),
      ...(asset.evidenceMeta || {})
    },
    sourceMode: "v1_asset_layout",
    overlayType: asset.overlayType || null,
    title: asset.title || null,
    packRuntimeMeta: buildPackRuntimeMeta(asset, packProfile)
  };
}

function normalizeV1Trigger(asset, semanticLayer, packProfile) {
  return {
    assetId: asset.assetId || asset.triggerId,
    entryId: asset.triggerId || asset.assetId,
    scenario: asset.scenario || asset.scenarioScope?.[0] || "shared",
    scenarioScopes: ensureArray(asset.scenarioScope),
    semanticLayer,
    entryType: semanticLayer === "time_triggers" ? "time_trigger" : "event_trigger",
    triggerType: asset.triggerType || (semanticLayer === "time_triggers" ? "time_trigger" : "event_trigger"),
    timeModeScope: ensureArray(asset.timeModeScope),
    eventCandidateTags: ensureArray(asset.eventCandidateTags),
    requiredFactTypes: ensureArray(asset.requiredFactTypes),
    notes: asset.notes || null,
    evidenceMeta: {
      ...defaultEvidenceMeta(),
      ...(asset.evidenceMeta || {})
    },
    sourceMode: "v1_asset_layout",
    title: asset.title || null,
    packRuntimeMeta: buildPackRuntimeMeta(asset, packProfile)
  };
}

function normalizeV1FactBoundOverlay(asset, packProfile) {
  return {
    assetId: asset.assetId || asset.overlayId,
    entryId: asset.overlayId || asset.assetId,
    scenario: asset.scenario || asset.scenarioScope?.[0] || "shared",
    scenarioScopes: ensureArray(asset.scenarioScope),
    semanticLayer: "fact_bound_overlays",
    entryType: "fact_bound_overlay",
    overlayType: asset.overlayType || "fact_bound_overlay",
    boundFactType: asset.boundFactType || null,
    allowedFreshnessStatuses: ensureArray(asset.allowedFreshnessStatuses),
    outputs: {
      requiredPoints: ensureArray(asset.requiredPoints),
      prohibitedClaims: ensureArray(asset.prohibitedClaims),
      clarificationNeeds: ensureArray(asset.clarificationNeeds)
    },
    notes: asset.notes || null,
    evidenceMeta: {
      ...defaultEvidenceMeta(),
      ...(asset.evidenceMeta || {})
    },
    sourceMode: "v1_asset_layout",
    title: asset.title || null,
    packRuntimeMeta: buildPackRuntimeMeta(asset, packProfile)
  };
}

function normalizeV1Library(ruleLibrary) {
  const packProfile = {
    isPackRuleSet: ensureArray(ruleLibrary.compilerProfile?.supportedPackKinds).length > 0,
    profileId: ruleLibrary.compilerProfile?.profileId || null,
    schemaVersion: ruleLibrary.schemaVersion || null,
    supportedPackKinds: ensureArray(ruleLibrary.compilerProfile?.supportedPackKinds),
    activationPolicy: ruleLibrary.compilerProfile?.activationPolicy || null
  };
  const directories = {
    official_meta_rules: ensureArray(ruleLibrary.assetDirectories?.official_meta_rules).map((asset) => normalizeV1StaticAsset(asset, "official_meta_rules", packProfile)),
    platform_guardrails: ensureArray(ruleLibrary.assetDirectories?.platform_guardrails).map((asset) => normalizeV1StaticAsset(asset, "platform_guardrails", packProfile)),
    regional_or_temporal_overlays: ensureArray(ruleLibrary.assetDirectories?.regional_or_temporal_overlays).map((asset) => normalizeV1StaticAsset(asset, "regional_or_temporal_overlays", packProfile)),
    time_triggers: ensureArray(ruleLibrary.assetDirectories?.time_triggers).map((asset) => normalizeV1Trigger(asset, "time_triggers", packProfile)),
    event_triggers: ensureArray(ruleLibrary.assetDirectories?.event_triggers).map((asset) => normalizeV1Trigger(asset, "event_triggers", packProfile)),
    fact_bound_overlays: ensureArray(ruleLibrary.assetDirectories?.fact_bound_overlays).map((asset) => normalizeV1FactBoundOverlay(asset, packProfile))
  };

  return {
    schemaVersion: ruleLibrary.schemaVersion,
    runtimeSchemaVersion: "school_safety_rule_runtime_asset_v1",
    sourceMode: "v1_asset_layout",
    compileOrder: ensureArray(ruleLibrary.compilerProfile?.compileOrder).length > 0
      ? ruleLibrary.compilerProfile.compileOrder
      : DEFAULT_V1_COMPILE_ORDER,
    dynamicTruthPolicy: ruleLibrary.compilerProfile?.dynamicTruthPolicy || {
      forbidStaticCurrentnessClaims: true,
      allowedDynamicCarriers: ["time_trigger", "event_trigger", "fact_bound_overlay"]
    },
    directories
  };
}

function isNormalizedRuleLibrary(ruleLibrary) {
  return Boolean(ruleLibrary && ruleLibrary.runtimeSchemaVersion === "school_safety_rule_runtime_asset_v1");
}

function normalizeRuleLibrary(ruleLibrary) {
  if (isNormalizedRuleLibrary(ruleLibrary)) {
    return ruleLibrary;
  }

  if (ruleLibrary?.schemaVersion === "school_safety_rule_asset_layout_v1_sample") {
    return normalizeV1Library(ruleLibrary);
  }

  if (ruleLibrary?.schemaVersion === "school_safety_rule_library_v0_minimal") {
    return normalizeV0Library(ruleLibrary);
  }

  if (ruleLibrary?.assetDirectories) {
    return normalizeV1Library(ruleLibrary);
  }

  return normalizeV0Library(ruleLibrary || {});
}

function mergeRuleLibraries(ruleLibraries) {
  const normalizedLibraries = ensureArray(ruleLibraries)
    .filter(Boolean)
    .map((ruleLibrary) => normalizeRuleLibrary(ruleLibrary));

  if (normalizedLibraries.length === 0) {
    return normalizeV0Library({});
  }

  if (normalizedLibraries.length === 1) {
    return normalizedLibraries[0];
  }

  const directories = {};
  for (const layer of DEFAULT_V1_COMPILE_ORDER) {
    directories[layer] = normalizedLibraries.flatMap((library) => ensureArray(library.directories?.[layer]));
  }

  return {
    schemaVersion: normalizedLibraries.map((library) => library.schemaVersion).join("+"),
    runtimeSchemaVersion: "school_safety_rule_runtime_asset_v1",
    sourceMode: "merged_runtime_assets",
    compileOrder: dedupeStrings(normalizedLibraries.flatMap((library) => library.compileOrder || DEFAULT_V1_COMPILE_ORDER)),
    dynamicTruthPolicy: {
      forbidStaticCurrentnessClaims: normalizedLibraries.some(
        (library) => library.dynamicTruthPolicy?.forbidStaticCurrentnessClaims
      ),
      allowedDynamicCarriers: dedupeStrings(
        normalizedLibraries.flatMap((library) => library.dynamicTruthPolicy?.allowedDynamicCarriers || [])
      )
    },
    directories
  };
}

module.exports = {
  DEFAULT_V1_COMPILE_ORDER,
  mergeRuleLibraries,
  normalizeRuleLibrary
};
