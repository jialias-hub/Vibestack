"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createCapabilityRegistry } = require("./capability-registry");
const { createSkillRuntimeManager } = require("./skill-runtime");
const { setActivePackContext } = require("./pack-execution-context");

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

const registryCache = new Map();

function getPackRegistryIndexPath(projectRoot, options = {}) {
  return path.join(
    projectRoot,
    "modules/dpf/manifests",
    options.packRegistryIndexFileName || "pack-registry-index-v1.json"
  );
}

function resolveManifestFile(indexDocument, packId) {
  const entry = (indexDocument.packs || []).find((item) => item.packId === packId);
  if (!entry) {
    throw new Error(`未找到 packId 对应的 manifest：${packId}`);
  }
  return entry.manifestFile;
}

function buildPackBundle(projectRoot, indexDocument, packId) {
  const manifestFile = resolveManifestFile(indexDocument, packId);
  const manifest = readJsonFile(path.join(projectRoot, "modules/dpf/manifests", manifestFile));
  const registryDocument = readJsonFile(path.join(projectRoot, "modules/dpf/manifests", manifest.registryFile));
  const capabilityRegistry = createCapabilityRegistry({
    projectRoot,
    registryDocument
  });

  const packProfile = capabilityRegistry.resolveAssetJson(manifest.assetRefs.packProfile);
  const scenarioRegistry = manifest.assetRefs.scenarioRegistry
    ? capabilityRegistry.resolveAssetJson(manifest.assetRefs.scenarioRegistry)
    : {};
  const expressionContract = manifest.assetRefs.expressionContract
    ? capabilityRegistry.resolveAssetJson(manifest.assetRefs.expressionContract)
    : {};
  const qualityProfile = capabilityRegistry.resolveAssetJson(manifest.assetRefs.qualityProfile);
  const packPolicyProfile = manifest.assetRefs.policyProfile
    ? capabilityRegistry.resolveAssetJson(manifest.assetRefs.policyProfile)
    : (packProfile?.pde || null);
  const llmRoutingProfile = manifest.assetRefs.llmRoutingProfile
    ? capabilityRegistry.resolveAssetJson(manifest.assetRefs.llmRoutingProfile)
    : null;
  const tracewatchEvalProfile = manifest.assetRefs.tracewatchEvalProfile
    ? capabilityRegistry.resolveAssetJson(manifest.assetRefs.tracewatchEvalProfile)
    : null;

  const templateProviderId = manifest.capabilityRefs?.tr?.templateProvider || manifest.capabilityRefs?.templateProvider || null;
  const runtimePluginIds = manifest.capabilityRefs?.tr?.runtimePlugins
    || manifest.capabilityRefs?.runtimeExtensions
    || [];
  const templateProvider = templateProviderId
    ? capabilityRegistry.resolveImplementation(templateProviderId)
    : null;
  const runtimeExtensions = runtimePluginIds.map((capabilityId) => capabilityRegistry.resolveImplementation(capabilityId));
  const skillRuntime = createSkillRuntimeManager({
    capabilityRegistry,
    packManifest: manifest
  });

  const bundle = {
    packId,
    manifest,
    registryDocument,
    capabilityRegistry,
    packProfile,
    scenarioRegistry,
    expressionContract,
    qualityProfile,
    packPolicyProfile,
    llmRoutingProfile,
    tracewatchEvalProfile,
    templateProvider,
    runtimeExtensions,
    skillRuntime,
    ruleAssets: {
      defaultRef: manifest.ruleLibrary?.defaultRef || null,
      versionRefs: manifest.ruleLibrary?.versionRefs || {},
      overlayRefs: manifest.ruleLibrary?.defaultOverlayRefs || []
    },
    factAssets: {
      factSourceRef: manifest.assetRefs?.factSource || null,
      timeFactSourceRef: manifest.assetRefs?.timeFactSource || null,
      dynamicFactPackRef: manifest.assetRefs?.dynamicFactPack || null
    },
    packAssets: {
      scenarioRegistryRef: manifest.assetRefs?.scenarioRegistry || null,
      expressionContractRef: manifest.assetRefs?.expressionContract || null
    },
    runtimePluginRefs: runtimePluginIds.slice(),
    packPolicyProfileRef: manifest.assetRefs?.policyProfile || (manifest.assetRefs?.packProfile ? `${manifest.assetRefs.packProfile}#pde` : null),
    llmOverrideRefs: manifest.assetRefs?.llmRoutingProfile ? [manifest.assetRefs.llmRoutingProfile] : [],
    llmNodeBindings: manifest.llmNodeBindings || {},
    skillBindings: manifest.skillHooks || {},
    skillDeclarations: manifest.skills || [],
    getSkillStateSnapshot() {
      return skillRuntime.getStateSnapshot();
    },
    getSkillRuntimeGovernanceSnapshot() {
      return skillRuntime.getGovernanceSnapshot();
    },
    getSkillConflictLog() {
      return skillRuntime.getConflictLog();
    },
    getSkillCapabilityEntries() {
      return capabilityRegistry.getSkillCapabilities();
    }
  };

  setActivePackContext({
    manifest,
    registry: registryDocument,
    packProfile,
    scenarioRegistry,
    expressionContract,
    qualityProfile,
    packPolicyProfile,
    llmRoutingProfile,
    tracewatchEvalProfile,
    templateProvider,
    runtimeExtensions,
    skillRuntime
  });

  return bundle;
}

function getPackRegistry(projectRoot, options = {}) {
  const indexPath = getPackRegistryIndexPath(projectRoot, options);
  const cacheKey = `${indexPath}`;

  if (registryCache.has(cacheKey)) {
    return registryCache.get(cacheKey);
  }

  const indexDocument = readJsonFile(indexPath);
  const bundleCache = new Map();

  const packRegistry = {
    projectRoot,
    indexDocument,
    getDefaultPackId() {
      return indexDocument.defaultPackId;
    },
    getPack(packId = indexDocument.defaultPackId) {
      if (!bundleCache.has(packId)) {
        bundleCache.set(packId, buildPackBundle(projectRoot, indexDocument, packId));
      }
      return bundleCache.get(packId);
    },
    getActivePack(packId = indexDocument.defaultPackId) {
      return this.getPack(packId);
    }
  };

  registryCache.set(cacheKey, packRegistry);
  return packRegistry;
}

function clearPackRegistryCache() {
  registryCache.clear();
}

module.exports = {
  getPackRegistry,
  getPackRegistryIndexPath,
  clearPackRegistryCache
};
