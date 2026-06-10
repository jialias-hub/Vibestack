"use strict";

const crypto = require("node:crypto");

function sha256(value) {
  return crypto.createHash("sha256").update(String(value || "")).digest("hex");
}

function normalizeText(value) {
  return String(value || "").trim();
}

function deriveOriginRef(document = {}) {
  const metadata = document.metadata || {};
  return normalizeText(
    metadata.originRef
      || metadata.sourceUrl
      || metadata.originalSourcePath
      || metadata.originPath
      || document.originPath
      || document.relativePath
      || document.sourceId
  );
}

function deriveImportedAt(document = {}) {
  const metadata = document.metadata || {};
  return normalizeText(metadata.importedAt || document.ingestedAt || "");
}

function deriveFetchedAt(document = {}) {
  const metadata = document.metadata || {};
  return normalizeText(metadata.fetchedAt || "");
}

function buildVersionKey(originRef, checksum) {
  return `v_${sha256(`${originRef}\n${checksum}`).slice(0, 20)}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value || null));
}

function createBatchId(prefix = "dkb_batch") {
  return `${prefix}_${sha256(`${Date.now()}\n${Math.random()}`).slice(0, 12)}`;
}

function createOriginChainMaps(previousRegistry = null) {
  const chainMap = new Map();
  const previousChains = previousRegistry?.versionChains || {};
  for (const [originRef, chain] of Object.entries(previousChains)) {
    chainMap.set(originRef, Array.isArray(chain) ? clone(chain) : []);
  }

  if (chainMap.size > 0) {
    return chainMap;
  }

  for (const entry of previousRegistry?.entries || []) {
    const originRef = normalizeText(entry.originRef);
    if (!originRef) {
      continue;
    }
    const chain = chainMap.get(originRef) || [];
    const existing = chain.find((item) => item.versionKey === entry.versionKey);
    if (existing) {
      existing.seenCount = Math.max(existing.seenCount || 1, 1);
      continue;
    }
    chain.push({
      sourceId: entry.sourceId,
      latestSourceId: entry.sourceId,
      checksum: entry.checksum,
      versionKey: entry.versionKey,
      versionOrdinal: entry.versionOrdinal,
      sourceType: entry.sourceType,
      connectorType: entry.connectorType,
      firstSeenAt: entry.importedAt || entry.fetchedAt || "",
      latestSeenAt: entry.importedAt || entry.fetchedAt || "",
      seenCount: 1
    });
    chainMap.set(originRef, chain.sort((left, right) => (left.versionOrdinal || 0) - (right.versionOrdinal || 0)));
  }

  return chainMap;
}

function buildLatestByOriginRef(versionChains = {}) {
  const latestByOriginRef = {};
  for (const [originRef, chain] of Object.entries(versionChains || {})) {
    const safeChain = Array.isArray(chain) ? chain : [];
    const latest = safeChain
      .slice()
      .sort((left, right) => (right.versionOrdinal || 0) - (left.versionOrdinal || 0))[0];
    if (!latest) {
      continue;
    }
    latestByOriginRef[originRef] = {
      originRef,
      latestVersionKey: latest.versionKey,
      latestSourceId: latest.latestSourceId || latest.sourceId,
      latestChecksum: latest.checksum,
      latestSeenAt: latest.latestSeenAt || latest.firstSeenAt || "",
      versionCount: safeChain.length
    };
  }
  return latestByOriginRef;
}

function buildSourceRegistry(documents = [], options = {}) {
  const previousRegistry = options.previousRegistry || null;
  const batchId = options.batchId || createBatchId("source_batch");
  const generatedAt = options.generatedAt || new Date().toISOString();
  const sourceRegistryEntries = Array.isArray(previousRegistry?.entries) ? clone(previousRegistry.entries) : [];
  const bySourceId = previousRegistry?.bySourceId ? { ...clone(previousRegistry.bySourceId) } : {};
  const byOriginRef = createOriginChainMaps(previousRegistry);
  const importBatches = Array.isArray(previousRegistry?.importBatches) ? clone(previousRegistry.importBatches) : [];
  const batchEntryIds = [];
  const batchSourceIds = [];
  const batchNewVersionKeys = [];
  const batchSameVersionSourceIds = [];

  for (const document of Array.isArray(documents) ? documents : []) {
    const originRef = deriveOriginRef(document);
    const checksum = normalizeText(document.checksum);
    const originPath = normalizeText(document.originPath || originRef);
    const sourceType = normalizeText(document.sourceType || document.metadata?.sourceType || "unknown");
    const connectorType = normalizeText(document.metadata?.connectorType || document.frontmatter?.connectorType || "");
    const importedAt = deriveImportedAt(document);
    const fetchedAt = deriveFetchedAt(document);
    const previousVersions = byOriginRef.get(originRef) || [];
    const sameVersion = previousVersions.find((item) => item.checksum === checksum);
    const versionKey = sameVersion?.versionKey || buildVersionKey(originRef, checksum);
    const versionStatus = sameVersion
      ? "same_version"
      : previousVersions.length > 0 ? "new_version" : "first_version";
    const versionOrdinal = sameVersion
      ? sameVersion.versionOrdinal
      : previousVersions.length + 1;
    const registryEntry = {
      registryEntryId: `src_reg_${sha256(`${originRef}\n${checksum}\n${document.sourceId}`).slice(0, 20)}`,
      sourceId: document.sourceId,
      sourceType,
      originPath,
      originRef,
      checksum,
      importedAt,
      fetchedAt,
      connectorType,
      versionKey,
      versionStatus,
      versionOrdinal,
      sameVersionAs: sameVersion?.sourceId || null
    };

    sourceRegistryEntries.push(registryEntry);
    batchEntryIds.push(registryEntry.registryEntryId);
    batchSourceIds.push(document.sourceId);
    bySourceId[document.sourceId] = {
      registryEntryId: registryEntry.registryEntryId,
      sourceId: registryEntry.sourceId,
      originRef: registryEntry.originRef,
      checksum: registryEntry.checksum,
      sourceType: registryEntry.sourceType,
      connectorType: registryEntry.connectorType,
      versionKey: registryEntry.versionKey,
      versionStatus: registryEntry.versionStatus,
      versionOrdinal: registryEntry.versionOrdinal
    };

    if (sameVersion) {
      sameVersion.latestSourceId = document.sourceId;
      sameVersion.latestSeenAt = importedAt || fetchedAt || generatedAt;
      sameVersion.seenCount = Number(sameVersion.seenCount || 1) + 1;
      batchSameVersionSourceIds.push(document.sourceId);
    } else {
      previousVersions.push({
        sourceId: document.sourceId,
        latestSourceId: document.sourceId,
        checksum,
        versionKey,
        versionOrdinal,
        sourceType,
        connectorType,
        firstSeenAt: importedAt || fetchedAt || generatedAt,
        latestSeenAt: importedAt || fetchedAt || generatedAt,
        seenCount: 1
      });
      previousVersions.sort((left, right) => (left.versionOrdinal || 0) - (right.versionOrdinal || 0));
      byOriginRef.set(originRef, previousVersions);
      batchNewVersionKeys.push(versionKey);
    }
  }

  importBatches.push({
    batchId,
    importedAt: generatedAt,
    sourceCount: batchSourceIds.length,
    sourceIds: batchSourceIds,
    newEntryIds: batchEntryIds,
    newVersionKeys: unique(batchNewVersionKeys),
    sameVersionSourceIds: unique(batchSameVersionSourceIds)
  });

  const versionChains = Object.fromEntries(Array.from(byOriginRef.entries()));

  return {
    schemaVersion: "tad_os_dkb_source_registry_v1",
    generatedAt,
    batchId,
    entryCount: sourceRegistryEntries.length,
    entries: sourceRegistryEntries,
    bySourceId,
    latestByOriginRef: buildLatestByOriginRef(versionChains),
    versionChains,
    importBatches,
    batchCount: importBatches.length
  };
}

function sourceRegistryRefForSourceId(sourceRegistry, sourceId) {
  return sourceRegistry?.bySourceId?.[sourceId] || null;
}

function buildEvidenceRegistry({
  retrievalResult = null,
  sourceRegistry = null,
  previousEvidenceRegistry = null,
  batchId = null,
  generatedAt = new Date().toISOString()
}) {
  const existingEntries = Array.isArray(previousEvidenceRegistry?.entries) ? clone(previousEvidenceRegistry.entries) : [];
  const existingByEvidenceId = new Map(existingEntries.map((entry) => [entry.evidenceId, entry]));
  const batchEvidenceIds = [];

  const newEntries = (retrievalResult?.results || []).map((item) => {
    const sourceRegistryRef = item.sourceRegistryRef || sourceRegistryRefForSourceId(sourceRegistry, item.sourceId);
    const entry = {
      evidenceId: `ev_${sha256(`${item.chunkId}\n${item.sourceId}\n${item.evidenceText || ""}`).slice(0, 20)}`,
      chunkId: item.chunkId,
      sourceId: item.sourceId,
      score: item.score || 0,
      matchedBy: item.matchedBy || [],
      sourceRegistryRef,
      sourceRef: item.sourceRef || null
    };
    batchEvidenceIds.push(entry.evidenceId);
    return entry;
  });

  for (const entry of newEntries) {
    if (!existingByEvidenceId.has(entry.evidenceId)) {
      existingEntries.push(entry);
      existingByEvidenceId.set(entry.evidenceId, entry);
    }
  }

  const importBatches = Array.isArray(previousEvidenceRegistry?.importBatches)
    ? clone(previousEvidenceRegistry.importBatches)
    : [];
  if (retrievalResult) {
    importBatches.push({
      batchId: batchId || createBatchId("evidence_batch"),
      generatedAt,
      query: retrievalResult.query || "",
      resultCount: retrievalResult.resultCount || 0,
      evidenceIds: unique(batchEvidenceIds),
      sourceIds: unique((retrievalResult.results || []).map((item) => item.sourceId))
    });
  }

  return {
    schemaVersion: "tad_os_dkb_evidence_registry_v1",
    generatedAt,
    batchId: batchId || null,
    entryCount: existingEntries.length,
    entries: existingEntries,
    importBatches,
    batchCount: importBatches.length
  };
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

module.exports = {
  buildSourceRegistry,
  buildEvidenceRegistry,
  sourceRegistryRefForSourceId,
  deriveOriginRef,
  buildVersionKey,
  createBatchId
};
