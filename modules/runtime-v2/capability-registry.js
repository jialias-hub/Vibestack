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

function assertRelativeFilePath(value, capabilityId) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`implementation capability 缺少 path：${capabilityId}`);
  }

  const normalized = value.trim();
  if (
    path.isAbsolute(normalized)
    || normalized.includes("..")
    || normalized.includes("*")
    || normalized.endsWith("/")
    || path.extname(normalized) !== ".js"
  ) {
    throw new Error(`implementation capability path 必须是仓库内精确 JS 文件：${capabilityId}`);
  }
}

function validateCapabilityBoundary(capability) {
  if (capability.capabilityType !== "implementation") {
    return;
  }

  assertRelativeFilePath(capability.implementation?.path, capability.capabilityId);

  if (capability.assetRef) {
    throw new Error(`implementation capability 不允许同时声明 assetRef：${capability.capabilityId}`);
  }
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
    validateCapabilityBoundary(capability);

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

  resolveAssetJson(capabilityId) {
    const capability = this.require(capabilityId);
    if (!capability.assetRef?.path) {
      throw new Error(`capability 未定义 assetRef.path：${capabilityId}`);
    }

    const filePayload = readJsonFile(path.join(this.projectRoot, capability.assetRef.path));
    return pickSelectorValue(filePayload, capability.assetRef.selector);
  }
}

function createCapabilityRegistry({ projectRoot, registryDocument }) {
  return new CapabilityRegistry({ projectRoot, registryDocument });
}

module.exports = {
  CapabilityRegistry,
  createCapabilityRegistry
};
