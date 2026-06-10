"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { sha256 } = require("../normalization/markdown-frontmatter");
const { writeJsonFile } = require("../registry/persistence");

const KNOWLEDGE_LIFECYCLE_REGISTRY_FILE_NAME = "knowledge-lifecycle-registry.json";
const RETIRE_AFTER_MISSING_BATCHES = 2;

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeId(value, fallback = "item") {
  const text = normalizeText(value || fallback)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return text || fallback;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function buildEmptyRegistry(generatedAt = null) {
  return {
    schemaVersion: "tad_os_dkb_knowledge_lifecycle_registry_v1",
    generatedAt: generatedAt || null,
    entriesByKnowledgeKey: {}
  };
}

function loadKnowledgeLifecycleRegistry(registryRoot, generatedAt = null) {
  if (!registryRoot) {
    return buildEmptyRegistry(generatedAt);
  }

  const filePath = path.join(path.resolve(registryRoot), KNOWLEDGE_LIFECYCLE_REGISTRY_FILE_NAME);
  try {
    if (!fs.existsSync(filePath)) {
      return buildEmptyRegistry(generatedAt);
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (parsed?.schemaVersion !== "tad_os_dkb_knowledge_lifecycle_registry_v1") {
      return buildEmptyRegistry(generatedAt);
    }
    return parsed;
  } catch (_error) {
    return buildEmptyRegistry(generatedAt);
  }
}

function persistKnowledgeLifecycleRegistry(registryRoot, registry) {
  if (!registryRoot || !registry) {
    return;
  }
  writeJsonFile(
    path.join(path.resolve(registryRoot), KNOWLEDGE_LIFECYCLE_REGISTRY_FILE_NAME),
    registry
  );
}

function buildSourceFingerprint(sourceVersionRefs = []) {
  const rows = (Array.isArray(sourceVersionRefs) ? sourceVersionRefs : [])
    .map((item) => [
      normalizeText(item?.sourceId),
      normalizeText(item?.chunkId),
      normalizeText(item?.versionKey),
      normalizeText(item?.originRef),
      normalizeText(item?.registryEntryId)
    ].join("::"))
    .filter(Boolean)
    .sort();
  return rows.join("\n");
}

function buildKnowledgeVersionKey(knowledgeLifecycle = {}) {
  const fingerprint = buildSourceFingerprint(knowledgeLifecycle.sourceVersionRefs || []);
  return `kver_${sha256(`${knowledgeLifecycle.knowledgeKey || "knowledge"}\n${fingerprint || "source_unknown"}`).slice(0, 24)}`;
}

function ensureRegistryEntry(registry, knowledgeKey, knowledgeScope = null, generatedAt = null) {
  const existing = registry.entriesByKnowledgeKey[knowledgeKey];
  if (existing) {
    return existing;
  }
  const created = {
    knowledgeKey,
    scopeKey: [
      normalizeId(knowledgeScope?.tenantId || "tenant_unassigned", "tenant_unassigned"),
      normalizeId(knowledgeScope?.projectId || "project_unassigned", "project_unassigned"),
      normalizeId(knowledgeScope?.domainId || "domain_generic", "domain_generic"),
      normalizeId(knowledgeScope?.collectionId || "collection_default", "collection_default")
    ].join("__"),
    firstSeenAt: generatedAt || null,
    lastSeenAt: generatedAt || null,
    currentPresenceStatus: "active",
    currentPresenceReason: "first_seen_in_current_batch",
    absentSinceAt: null,
    missingBatchIds: [],
    missingBatchCount: 0,
    reactivationCount: 0,
    lastReactivatedAt: null,
    lastReactivatedFromStatus: null,
    currentKnowledgeVersionKey: null,
    versions: []
  };
  registry.entriesByKnowledgeKey[knowledgeKey] = created;
  return created;
}

function summarizeRegistry(registry = null, registryRoot = null) {
  const entries = Object.values(registry?.entriesByKnowledgeKey || {});
  const currentVersionCount = entries.reduce(
    (count, item) => count + item.versions.filter((version) => version.isCurrent === true).length,
    0
  );
  const historicalVersionCount = entries.reduce(
    (count, item) => count + item.versions.length,
    0
  );
  const activeCurrentVersionCount = entries.filter((item) => item.currentPresenceStatus === "active").length;
  const missingCurrentVersionCount = entries.filter((item) => item.currentPresenceStatus === "missing").length;
  const retiredCurrentVersionCount = entries.filter((item) => item.currentPresenceStatus === "retired").length;
  const reactivatedEntryCount = entries.filter((item) => Number(item.reactivationCount || 0) > 0).length;
  return {
    enabled: Boolean(registryRoot),
    registryFileName: KNOWLEDGE_LIFECYCLE_REGISTRY_FILE_NAME,
    trackedKnowledgeKeyCount: entries.length,
    currentVersionCount,
    historicalVersionCount,
    activeCurrentVersionCount,
    missingCurrentVersionCount,
    retiredCurrentVersionCount,
    reactivatedEntryCount
  };
}

function buildRegistryScopeView(registry = null, scopeKey = null) {
  const entries = Object.values(registry?.entriesByKnowledgeKey || {})
    .filter((item) => item.scopeKey === scopeKey);

  function selectCurrentKnowledgeVersion(entry) {
    return entry.versions.find((version) => version.knowledgeVersionKey === entry.currentKnowledgeVersionKey)
      || entry.versions.find((version) => version.isCurrent === true)
      || null;
  }

  const normalizeEntry = (item) => {
    const currentVersion = selectCurrentKnowledgeVersion(item);
    return {
      knowledgeKey: item.knowledgeKey,
      currentPresenceStatus: item.currentPresenceStatus || null,
      currentPresenceReason: item.currentPresenceReason || null,
      firstSeenAt: item.firstSeenAt || null,
      lastSeenAt: item.lastSeenAt || null,
      absentSinceAt: item.absentSinceAt || null,
      missingBatchIds: Array.isArray(item.missingBatchIds) ? item.missingBatchIds.slice() : [],
      missingBatchCount: Number(item.missingBatchCount || 0),
      currentKnowledgeVersionKey: item.currentKnowledgeVersionKey || null,
      reactivationCount: Number(item.reactivationCount || 0),
      lastReactivatedAt: item.lastReactivatedAt || null,
      lastReactivatedFromStatus: item.lastReactivatedFromStatus || null,
      currentSourceVersionRefs: Array.isArray(currentVersion?.sourceVersionRefs)
        ? currentVersion.sourceVersionRefs.map((ref) => ({
          sourceId: ref?.sourceId || null,
          chunkId: ref?.chunkId || null,
          originRef: ref?.originRef || null,
          versionKey: ref?.versionKey || null,
          registryEntryId: ref?.registryEntryId || null
        }))
        : []
    };
  };

  const activeEntries = entries
    .filter((item) => item.currentPresenceStatus === "active")
    .map(normalizeEntry);
  const missingEntries = entries
    .filter((item) => item.currentPresenceStatus === "missing")
    .map(normalizeEntry)
    .sort((left, right) => Number(right.missingBatchCount || 0) - Number(left.missingBatchCount || 0));
  const retiredEntries = entries
    .filter((item) => item.currentPresenceStatus === "retired")
    .map(normalizeEntry)
    .sort((left, right) => String(right.absentSinceAt || "").localeCompare(String(left.absentSinceAt || "")));
  const reactivatedEntries = entries
    .filter((item) => Number(item.reactivationCount || 0) > 0)
    .map(normalizeEntry)
    .sort((left, right) => String(right.lastReactivatedAt || "").localeCompare(String(left.lastReactivatedAt || "")));

  return {
    schemaVersion: "tad_os_dkb_knowledge_lifecycle_registry_view_v1",
    scopeKey,
    activeEntries,
    missingEntries,
    retiredEntries,
    reactivatedEntries
  };
}

function applyKnowledgeLineage({
  knowledgeCollections = {},
  knowledgeScope = null,
  registryRoot = null,
  generatedAt = null,
  batchId = null
}) {
  const registry = loadKnowledgeLifecycleRegistry(registryRoot, generatedAt);
  const nextCollections = {};
  const seenKnowledgeKeys = new Set();
  const scopeKey = [
    normalizeId(knowledgeScope?.tenantId || "tenant_unassigned", "tenant_unassigned"),
    normalizeId(knowledgeScope?.projectId || "project_unassigned", "project_unassigned"),
    normalizeId(knowledgeScope?.domainId || "domain_generic", "domain_generic"),
    normalizeId(knowledgeScope?.collectionId || "collection_default", "collection_default")
  ].join("__");

  for (const [collectionKey, entries] of Object.entries(knowledgeCollections || {})) {
    nextCollections[collectionKey] = (Array.isArray(entries) ? entries : []).map((entry) => {
      const lifecycle = clone(entry.knowledgeLifecycle || {});
      const knowledgeKey = normalizeText(lifecycle.knowledgeKey);
      if (!knowledgeKey) {
        return entry;
      }
      seenKnowledgeKeys.add(knowledgeKey);

      const knowledgeVersionKey = buildKnowledgeVersionKey(lifecycle);
      const registryEntry = ensureRegistryEntry(registry, knowledgeKey, knowledgeScope, generatedAt);
      const existingVersion = registryEntry.versions.find((item) => item.knowledgeVersionKey === knowledgeVersionKey) || null;
      const currentVersion = registryEntry.currentKnowledgeVersionKey
        ? registryEntry.versions.find((item) => item.knowledgeVersionKey === registryEntry.currentKnowledgeVersionKey) || null
        : null;
      const previousPresenceStatus = registryEntry.currentPresenceStatus;
      const reactivated = previousPresenceStatus === "missing" || previousPresenceStatus === "retired";

      let activeVersion = existingVersion;
      if (!activeVersion) {
        activeVersion = {
          knowledgeVersionKey,
          firstSeenAt: generatedAt || null,
          lastSeenAt: generatedAt || null,
          sourceFingerprint: buildSourceFingerprint(lifecycle.sourceVersionRefs || []),
          sourceVersionRefs: clone(lifecycle.sourceVersionRefs || []),
          state: lifecycle.state || null,
          batchIds: batchId ? [batchId] : [],
          isCurrent: true,
          supersedesKnowledgeVersionKey: currentVersion?.knowledgeVersionKey || null,
          supersededByKnowledgeVersionKey: null,
          retiredAt: null,
          reactivatedAt: reactivated ? (generatedAt || null) : null,
          reactivatedFromStatus: reactivated ? previousPresenceStatus : null
        };
        if (currentVersion) {
          currentVersion.isCurrent = false;
          currentVersion.supersededByKnowledgeVersionKey = knowledgeVersionKey;
        }
        registryEntry.versions.push(activeVersion);
      } else {
        activeVersion.lastSeenAt = generatedAt || activeVersion.lastSeenAt || null;
        activeVersion.state = lifecycle.state || activeVersion.state || null;
        activeVersion.sourceVersionRefs = clone(lifecycle.sourceVersionRefs || []);
        activeVersion.sourceFingerprint = buildSourceFingerprint(lifecycle.sourceVersionRefs || []);
        activeVersion.isCurrent = true;
        activeVersion.reactivatedAt = reactivated ? (generatedAt || null) : (activeVersion.reactivatedAt || null);
        activeVersion.reactivatedFromStatus = reactivated
          ? previousPresenceStatus
          : (activeVersion.reactivatedFromStatus || null);
        if (batchId && !activeVersion.batchIds.includes(batchId)) {
          activeVersion.batchIds.push(batchId);
        }
        if (currentVersion && currentVersion.knowledgeVersionKey !== activeVersion.knowledgeVersionKey) {
          currentVersion.isCurrent = false;
        }
      }

      registryEntry.currentKnowledgeVersionKey = activeVersion.knowledgeVersionKey;
      registryEntry.firstSeenAt = registryEntry.firstSeenAt || generatedAt || null;
      registryEntry.lastSeenAt = generatedAt || registryEntry.lastSeenAt || null;
      registryEntry.currentPresenceStatus = "active";
      registryEntry.currentPresenceReason = reactivated
        ? `reactivated_from_${previousPresenceStatus}`
        : existingVersion
          ? "matched_existing_version_in_current_batch"
          : "present_in_current_batch";
      registryEntry.absentSinceAt = null;
      registryEntry.missingBatchIds = [];
      registryEntry.missingBatchCount = 0;
      if (reactivated) {
        registryEntry.reactivationCount = Number(registryEntry.reactivationCount || 0) + 1;
        registryEntry.lastReactivatedAt = generatedAt || registryEntry.lastReactivatedAt || null;
        registryEntry.lastReactivatedFromStatus = previousPresenceStatus;
      }
      registry.generatedAt = generatedAt || registry.generatedAt || null;
      activeVersion.retiredAt = null;

      return {
        ...entry,
        knowledgeLifecycle: {
          ...lifecycle,
          knowledgeVersionKey: activeVersion.knowledgeVersionKey,
          firstSeenAt: registryEntry.firstSeenAt,
          lastSeenAt: generatedAt || lifecycle.lastSeenAt || null,
          knowledgeVersionFirstSeenAt: activeVersion.firstSeenAt,
          knowledgeVersionLastSeenAt: activeVersion.lastSeenAt,
          supersedesKnowledgeVersionKey: activeVersion.supersedesKnowledgeVersionKey || null,
          supersededByKnowledgeVersionKey: activeVersion.supersededByKnowledgeVersionKey || null,
          isCurrent: true,
          historicalVersionCount: registryEntry.versions.length,
          registryPresenceStatus: registryEntry.currentPresenceStatus,
          registryPresenceReason: registryEntry.currentPresenceReason || null,
          reactivationCount: registryEntry.reactivationCount || 0,
          lastReactivatedAt: registryEntry.lastReactivatedAt || null,
          lastReactivatedFromStatus: registryEntry.lastReactivatedFromStatus || null
        }
      };
    });
  }

  for (const registryEntry of Object.values(registry.entriesByKnowledgeKey || {})) {
    if (registryEntry.scopeKey !== scopeKey) {
      continue;
    }
    if (seenKnowledgeKeys.has(registryEntry.knowledgeKey)) {
      continue;
    }
    const currentVersion = registryEntry.currentKnowledgeVersionKey
      ? registryEntry.versions.find((item) => item.knowledgeVersionKey === registryEntry.currentKnowledgeVersionKey) || null
      : null;
    if (!currentVersion) {
      continue;
    }

    registryEntry.lastSeenAt = registryEntry.lastSeenAt || null;
    registryEntry.absentSinceAt = registryEntry.absentSinceAt || generatedAt || null;
    if (batchId && !registryEntry.missingBatchIds.includes(batchId)) {
      registryEntry.missingBatchIds.push(batchId);
    }
    registryEntry.missingBatchCount = registryEntry.missingBatchIds.length;
    registryEntry.currentPresenceStatus = registryEntry.missingBatchCount >= RETIRE_AFTER_MISSING_BATCHES
      ? "retired"
      : "missing";
    registryEntry.currentPresenceReason = registryEntry.currentPresenceStatus === "retired"
      ? "missing_from_consecutive_batches"
      : "missing_from_current_batch";
    currentVersion.retiredAt = registryEntry.currentPresenceStatus === "retired"
      ? (generatedAt || currentVersion.retiredAt || null)
      : null;
  }

  persistKnowledgeLifecycleRegistry(registryRoot, registry);

  return {
    knowledgeCollections: nextCollections,
    knowledgeLifecycleRegistrySummary: summarizeRegistry(registry, registryRoot),
    knowledgeLifecycleRegistryView: buildRegistryScopeView(registry, scopeKey)
  };
}

module.exports = {
  KNOWLEDGE_LIFECYCLE_REGISTRY_FILE_NAME,
  applyKnowledgeLineage
};
