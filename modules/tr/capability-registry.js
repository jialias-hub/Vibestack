"use strict";

const fs = require("node:fs");
const path = require("node:path");

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function pickSelectorValue(source, selector) {
  if (!selector) {
    return source;
  }

  const selectorParts = Array.isArray(selector)
    ? selector
    : String(selector).split(".").filter(Boolean);

  return selectorParts.reduce((current, part) => {
    if (current == null) {
      return undefined;
    }
    return current[part];
  }, source);
}

class CapabilityRegistry {
  constructor({ projectRoot, registryDocument }) {
    this.projectRoot = projectRoot;
    this.registryDocument = registryDocument || { capabilities: [] };
    this.capabilities = new Map();
    this.capabilitiesByKey = new Map();

    for (const capability of this.registryDocument.capabilities || []) {
      this.registerCapability(capability);
    }
  }

  registerCapability(capability) {
    if (!capability || !capability.capabilityId) {
      throw new Error("capability 必须包含 capabilityId");
    }

    this.capabilities.set(capability.capabilityId, capability);

    if (capability.capabilityKey) {
      if (!this.capabilitiesByKey.has(capability.capabilityKey)) {
        this.capabilitiesByKey.set(capability.capabilityKey, []);
      }
      this.capabilitiesByKey.get(capability.capabilityKey).push(capability);
    }

    return capability;
  }

  has(capabilityId) {
    return this.capabilities.has(capabilityId);
  }

  get(capabilityId) {
    return this.capabilities.get(capabilityId) || null;
  }

  require(capabilityId) {
    const capability = this.get(capabilityId);
    if (!capability) {
      throw new Error(`未找到 capability：${capabilityId}`);
    }
    return capability;
  }

  findByKey(capabilityKey) {
    return (this.capabilitiesByKey.get(capabilityKey) || []).slice();
  }

  listByType(capabilityType) {
    return Array.from(this.capabilities.values()).filter((capability) => capability.capabilityType === capabilityType);
  }

  getSkillCapabilities() {
    return this.listByType("skill").map((capability) => ({
      capabilityId: capability.capabilityId,
      capabilityKey: capability.capabilityKey || null,
      ownerLayer: capability.ownerLayer,
      implementationRef: capability.implementationRef || null,
      skillManifestRef: capability.skillManifestRef || null,
      status: capability.status || null,
      version: capability.version || null
    }));
  }

  resolveAssetJson(capabilityId) {
    const capability = this.require(capabilityId);
    if (!capability.assetRef?.path) {
      throw new Error(`capability 未定义 assetRef.path：${capabilityId}`);
    }

    const filePayload = readJsonFile(path.join(this.projectRoot, capability.assetRef.path));
    return pickSelectorValue(filePayload, capability.assetRef.selector);
  }

  resolveSkillManifest(capabilityId) {
    const capability = this.require(capabilityId);
    const skillManifestRef = capability.skillManifestRef || capability.assetRef?.skillManifestRef || null;
    if (!skillManifestRef) {
      throw new Error(`capability 未定义 skillManifestRef：${capabilityId}`);
    }

    return this.resolveAssetJson(skillManifestRef);
  }

  resolveImplementation(capabilityId) {
    const capability = this.require(capabilityId);
    if (!capability.implementationRef) {
      throw new Error(`capability 未定义 implementationRef：${capabilityId}`);
    }

    return require(path.join(this.projectRoot, capability.implementationRef));
  }
}

function createCapabilityRegistry({ projectRoot, registryDocument }) {
  return new CapabilityRegistry({ projectRoot, registryDocument });
}

module.exports = {
  CapabilityRegistry,
  createCapabilityRegistry
};
