"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createCapabilityRegistry } = require("./capability-registry");

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

const registryCache = new Map();

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function getPackRegistryAssetsRoot(projectRoot) {
  return path.join(projectRoot, "modules/dpa/pack-registry-assets");
}

function getPackRegistryIndexPath(projectRoot, options = {}) {
  return path.join(
    getPackRegistryAssetsRoot(projectRoot),
    options.packRegistryIndexFileName || "dpa-formal-pack-registry-index-v1.json"
  );
}

function resolveDescriptorBundleFile(indexDocument, packId) {
  assert(
    indexDocument?.schemaVersion === "dpa_formal_pack_registry_index_v1",
    "runtime-v2 只接受 dpa_formal_pack_registry_index_v1。"
  );
  const entry = (indexDocument.descriptors || []).find((item) => item.packId === packId);
  if (!entry) {
    throw new Error(`未找到 packId 对应的 formal descriptor：${packId}`);
  }
  return entry.descriptorBundleFile;
}

function requireNonEmptyPackId(packId) {
  if (typeof packId !== "string" || packId.trim().length === 0) {
    throw new Error("runtime-v2 getActivePack/getPack 必须显式提供 packId，禁止默认 Pack 静默替代。");
  }

  return packId.trim();
}

function derivePackRoot(capabilityRegistry, formalPackDescriptor) {
  const packProfileRef = formalPackDescriptor?.assetRefs?.packProfile || null;
  const packProfileCapability = packProfileRef ? capabilityRegistry.get(packProfileRef) : null;
  const packProfilePath = packProfileCapability?.assetRef?.path || null;

  if (!packProfilePath) {
    return null;
  }

  return path.dirname(path.dirname(packProfilePath));
}

function readStrictPackPolicyProfileRef(formalPackDescriptor) {
  const policyProfileRef = formalPackDescriptor.assetRefs?.policyProfile || null;
  if (!policyProfileRef) {
    throw new Error("runtime-v2 formal pack descriptor 缺少正式 assetRefs.policyProfile。");
  }
  return policyProfileRef;
}

function buildPackBundle(projectRoot, indexDocument, packId) {
  const assetsRoot = getPackRegistryAssetsRoot(projectRoot);
  const descriptorBundleFile = resolveDescriptorBundleFile(indexDocument, packId);
  const descriptorBundle = readJsonFile(path.join(assetsRoot, descriptorBundleFile));
  const formalPackDescriptor = descriptorBundle.formalPackDescriptor || {};
  assert(
    descriptorBundle?.schemaVersion === "dpa_formal_pack_descriptor_bundle_v1",
    "runtime-v2 只接受 dpa_formal_pack_descriptor_bundle_v1。"
  );
  const registryDocument = descriptorBundle.capabilityRegistry || {};
  assert(
    registryDocument?.schemaVersion === "tad_os_formal_capability_registry_v1",
    "runtime-v2 只接受 tad_os_formal_capability_registry_v1。"
  );
  const capabilityRegistry = createCapabilityRegistry({
    projectRoot,
    registryDocument
  });

  const packProfile = capabilityRegistry.resolveAssetJson(formalPackDescriptor.assetRefs.packProfile);
  const packPolicyProfileRef = readStrictPackPolicyProfileRef(formalPackDescriptor);
  const scenarioRegistry = formalPackDescriptor.assetRefs.scenarioRegistry
    ? capabilityRegistry.resolveAssetJson(formalPackDescriptor.assetRefs.scenarioRegistry)
    : {};
  const expressionContract = formalPackDescriptor.assetRefs.expressionContract
    ? capabilityRegistry.resolveAssetJson(formalPackDescriptor.assetRefs.expressionContract)
    : {};
  const qualityProfile = capabilityRegistry.resolveAssetJson(formalPackDescriptor.assetRefs.qualityProfile);
  const packPolicyProfile = capabilityRegistry.resolveAssetJson(packPolicyProfileRef);
  const llmRoutingProfile = formalPackDescriptor.assetRefs.llmRoutingProfile
    ? capabilityRegistry.resolveAssetJson(formalPackDescriptor.assetRefs.llmRoutingProfile)
    : null;
  const tracewatchEvalProfile = formalPackDescriptor.assetRefs.evalProfile || formalPackDescriptor.assetRefs.tracewatchEvalProfile
    ? capabilityRegistry.resolveAssetJson(formalPackDescriptor.assetRefs.evalProfile || formalPackDescriptor.assetRefs.tracewatchEvalProfile)
    : null;

  const packRoot = derivePackRoot(capabilityRegistry, formalPackDescriptor);

  const bundle = {
    packId,
    descriptorBundle,
    formalPackDescriptor,
    registryDocument,
    capabilityRegistry,
    packRoot,
    packProfile,
    scenarioRegistry,
    expressionContract,
    qualityProfile,
    packPolicyProfile,
    llmRoutingProfile,
    tracewatchEvalProfile,
    packAssets: {
      scenarioRegistryRef: formalPackDescriptor.assetRefs?.scenarioRegistry || null,
      expressionContractRef: formalPackDescriptor.assetRefs?.expressionContract || null
    },
    packPolicyProfileRef,
    llmOverrideRefs: formalPackDescriptor.assetRefs?.llmRoutingProfile ? [formalPackDescriptor.assetRefs.llmRoutingProfile] : [],
    nodeBindings: formalPackDescriptor.nodeBindings || {}
  };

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
    getPack(packId) {
      const strictPackId = requireNonEmptyPackId(packId);
      if (!bundleCache.has(strictPackId)) {
        bundleCache.set(strictPackId, buildPackBundle(projectRoot, indexDocument, strictPackId));
      }
      return bundleCache.get(strictPackId);
    },
    getActivePack(packId) {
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
