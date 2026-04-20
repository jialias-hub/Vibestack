const fs = require("node:fs");
const path = require("node:path");
const { mergeRuleLibraries, normalizeRuleLibrary } = require("./rule-asset-normalizer");
const { getPackRegistry, getPackRegistryIndexPath } = require("./pack-registry");

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function getManifestFilePath(projectRoot, options = {}) {
  const packRegistry = getPackRegistry(projectRoot, options);
  const packBundle = packRegistry.getActivePack(options.packId);
  return path.join(projectRoot, "modules/dpf/manifests", packRegistry.indexDocument.packs.find((item) => item.packId === packBundle.packId).manifestFile);
}

function getRegistryBundle(projectRoot, options = {}) {
  const packRegistry = getPackRegistry(projectRoot, options);
  const packBundle = packRegistry.getActivePack(options.packId);
  return {
    manifest: packBundle.manifest,
    registry: packBundle.registryDocument,
    capabilityMap: packBundle.capabilityRegistry.capabilities,
    resolveCapability: (capabilityId) => packBundle.capabilityRegistry.require(capabilityId),
    resolveAssetJson: (capabilityId) => packBundle.capabilityRegistry.resolveAssetJson(capabilityId),
    resolveImplementation: (capabilityId) => packBundle.capabilityRegistry.resolveImplementation(capabilityId),
    packProfile: packBundle.packProfile,
    scenarioRegistry: packBundle.scenarioRegistry,
    expressionContract: packBundle.expressionContract,
    qualityProfile: packBundle.qualityProfile,
    packPolicyProfile: packBundle.packPolicyProfile,
    llmRoutingProfile: packBundle.llmRoutingProfile,
    tracewatchEvalProfile: packBundle.tracewatchEvalProfile,
    templateProvider: packBundle.templateProvider,
    runtimeExtensions: packBundle.runtimeExtensions,
    skillRuntime: packBundle.skillRuntime,
    packRegistry
  };
}

function readRegionalAsset(projectRoot, capability) {
  const assetRef = capability.assetRef || {};
  return {
    cityPack: assetRef.cityPackPath ? readJsonFile(path.join(projectRoot, assetRef.cityPackPath)) : undefined,
    cityFactBundle: assetRef.cityFactBundlePath ? readJsonFile(path.join(projectRoot, assetRef.cityFactBundlePath)) : undefined,
    districtDelta: assetRef.districtDeltaPath ? readJsonFile(path.join(projectRoot, assetRef.districtDeltaPath)) : undefined,
    districtFactBundle: assetRef.districtFactBundlePath
      ? readJsonFile(path.join(projectRoot, assetRef.districtFactBundlePath))
      : undefined
  };
}

function loadRuleLibrary(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  const ruleLibraryRef = options.fileName
    ? null
    : (options.version && bundle.manifest.ruleLibrary.versionRefs?.[options.version])
      ? bundle.manifest.ruleLibrary.versionRefs[options.version]
      : bundle.manifest.ruleLibrary.defaultRef;
  const baseLibrary = normalizeRuleLibrary(
    options.fileName
      ? readJsonFile(path.join(projectRoot, "packs/school-safety/knowledge/rule-library", options.fileName))
      : bundle.resolveAssetJson(ruleLibraryRef)
  );
  const overlayRefs = options.includeDefaultOverlays === true
    ? (bundle.manifest.ruleLibrary.defaultOverlayRefs || [])
    : [];
  const explicitExtraFiles = options.extraFileNames || [];
  const overlayBaseNames = new Set(
    overlayRefs.map((capabilityId) => path.basename(bundle.resolveCapability(capabilityId).assetRef.path))
  );
  const extraLibraries = [
    ...overlayRefs.map((capabilityId) => bundle.resolveAssetJson(capabilityId)),
    ...explicitExtraFiles
      .filter((extraFileName) => !overlayBaseNames.has(extraFileName))
      .map((extraFileName) => readJsonFile(path.join(projectRoot, "packs/school-safety/knowledge/rule-library", extraFileName)))
  ].filter(Boolean);

  if (extraLibraries.length === 0) {
    return baseLibrary;
  }

  return mergeRuleLibraries([baseLibrary, ...extraLibraries]);
}

function loadFactSource(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return bundle.resolveAssetJson(bundle.manifest.assetRefs.factSource);
}

function loadTimeFactSource(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return bundle.resolveAssetJson(bundle.manifest.assetRefs.timeFactSource);
}

function loadDynamicFactPack(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return bundle.resolveAssetJson(bundle.manifest.assetRefs.dynamicFactPack);
}

function loadPolicyProfile(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return bundle.packPolicyProfile || {};
}

function loadScenarioRegistry(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return bundle.scenarioRegistry || {};
}

function loadExpressionContract(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return bundle.expressionContract || {};
}

function loadLlmRoutingProfile(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return bundle.llmRoutingProfile || {};
}

function loadTracewatchEvalProfile(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return bundle.tracewatchEvalProfile || {};
}

function loadSkillRuntime(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return bundle.skillRuntime || null;
}

function loadDistrictDelta(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  const capability = bundle.resolveCapability(bundle.manifest.regionalAssets.legacyDefaultDistrictRef);
  return readRegionalAsset(projectRoot, capability).districtDelta;
}

function loadDistrictFactBundle(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  const capability = bundle.resolveCapability(bundle.manifest.regionalAssets.legacyDefaultDistrictRef);
  return readRegionalAsset(projectRoot, capability).districtFactBundle;
}

function loadCityPackAssets(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return (bundle.manifest.regionalAssets.cityPackRefs || [])
    .map((capabilityId) => readRegionalAsset(projectRoot, bundle.resolveCapability(capabilityId)))
    .map((asset) => ({
      cityPack: asset.cityPack,
      cityFactBundle: asset.cityFactBundle
    }));
}

function loadDistrictPackAssets(projectRoot, options = {}) {
  const bundle = getRegistryBundle(projectRoot, options);
  return (bundle.manifest.regionalAssets.districtPackRefs || [])
    .map((capabilityId) => readRegionalAsset(projectRoot, bundle.resolveCapability(capabilityId)))
    .map((asset) => ({
      districtDelta: asset.districtDelta,
      districtFactBundle: asset.districtFactBundle
    }));
}

module.exports = {
  getRegistryBundle,
  getManifestFilePath,
  getPackRegistryIndexPath,
  loadPackManifest: (projectRoot, options = {}) => getRegistryBundle(projectRoot, options).manifest,
  loadCapabilityRegistry: (projectRoot, options = {}) => getRegistryBundle(projectRoot, options).registry,
  loadPackProfile: (projectRoot, options = {}) => getRegistryBundle(projectRoot, options).packProfile,
  loadPolicyProfile,
  loadScenarioRegistry,
  loadExpressionContract,
  loadLlmRoutingProfile,
  loadTracewatchEvalProfile,
  loadSkillRuntime,
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack,
  loadDistrictDelta,
  loadDistrictFactBundle,
  loadCityPackAssets,
  loadDistrictPackAssets
};
