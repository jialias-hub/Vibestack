"use strict";

const fs = require("node:fs");
const path = require("node:path");

const SOURCE_REGISTRY_FILE_NAME = "source-registry.json";
const EVIDENCE_REGISTRY_FILE_NAME = "evidence-registry.json";

function ensureDirectory(directoryPath) {
  fs.mkdirSync(directoryPath, { recursive: true });
}

function readJsonFileIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (_error) {
    return null;
  }
}

function writeJsonFile(filePath, payload) {
  ensureDirectory(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

function loadRegistryState(registryRoot) {
  if (!registryRoot) {
    return {
      sourceRegistry: null,
      evidenceRegistry: null
    };
  }

  const resolvedRoot = path.resolve(registryRoot);
  return {
    sourceRegistry: readJsonFileIfExists(path.join(resolvedRoot, SOURCE_REGISTRY_FILE_NAME)),
    evidenceRegistry: readJsonFileIfExists(path.join(resolvedRoot, EVIDENCE_REGISTRY_FILE_NAME))
  };
}

function persistRegistryState({
  registryRoot,
  sourceRegistry,
  evidenceRegistry
}) {
  if (!registryRoot) {
    return;
  }

  const resolvedRoot = path.resolve(registryRoot);
  ensureDirectory(resolvedRoot);

  if (sourceRegistry) {
    writeJsonFile(path.join(resolvedRoot, SOURCE_REGISTRY_FILE_NAME), sourceRegistry);
  }
  if (evidenceRegistry) {
    writeJsonFile(path.join(resolvedRoot, EVIDENCE_REGISTRY_FILE_NAME), evidenceRegistry);
  }
}

module.exports = {
  SOURCE_REGISTRY_FILE_NAME,
  EVIDENCE_REGISTRY_FILE_NAME,
  loadRegistryState,
  persistRegistryState,
  writeJsonFile
};
