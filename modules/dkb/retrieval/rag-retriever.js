"use strict";

const {
  cosineSimilarity,
  keywordScore,
  tokenize
} = require("../indexes/vector-index");
const {
  buildEvidenceRegistry,
  sourceRegistryRefForSourceId
} = require("../registry/source-registry");

const AUTHORITY_ORDER = {
  A: 4,
  B: 3,
  C: 2,
  D: 1
};

function toArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (value == null || value === "") {
    return [];
  }
  return [value];
}

function normalizeText(value) {
  return String(value || "").trim();
}

function includesAny(candidate, expectedValues) {
  const values = toArray(candidate).map((item) => normalizeText(item));
  return expectedValues.some((expected) => values.includes(normalizeText(expected)));
}

function chunkMatchesFilters(chunk, filters = {}) {
  if (!filters || typeof filters !== "object") {
    return true;
  }

  if (filters.sourceType && normalizeText(chunk.metadata?.sourceType) !== normalizeText(filters.sourceType)) {
    return false;
  }

  if (filters.authorityLevel && !toArray(filters.authorityLevel).includes(chunk.authorityLevel)) {
    return false;
  }

  if (filters.minAuthorityLevel) {
    const chunkRank = AUTHORITY_ORDER[chunk.authorityLevel] || 0;
    const minRank = AUTHORITY_ORDER[filters.minAuthorityLevel] || 0;
    if (chunkRank < minRank) {
      return false;
    }
  }

  if (Array.isArray(filters.tags) && filters.tags.length > 0) {
    const chunkTags = new Set(chunk.tags || []);
    if (!filters.tags.every((tag) => chunkTags.has(tag))) {
      return false;
    }
  }

  const genericFields = [
    "domain",
    "topic",
    "audience",
    "timeWindow",
    "riskPriority",
    "season",
    "localityTag"
  ];
  for (const field of genericFields) {
    if (filters[field] && !includesAny(chunk.metadata?.[field], toArray(filters[field]))) {
      return false;
    }
  }

  return true;
}

function truncateEvidence(text, maxChars = 420) {
  const source = String(text || "").trim();
  return source.length > maxChars ? `${source.slice(0, maxChars)}…` : source;
}

function buildEntryMaps(index) {
  return {
    chunksById: new Map((index.chunks || []).map((chunk) => [chunk.chunkId, chunk])),
    keywordById: new Map((index.keywordEntries || []).map((entry) => [entry.chunkId, entry])),
    vectorById: new Map((index.vectorEntries || []).map((entry) => [entry.chunkId, entry]))
  };
}

function buildLifecycleLookup(knowledgeLifecycleRegistryView = null) {
  const byChunkKey = new Map();
  const bySourceId = new Map();
  const lifecycleGroups = [
    ...(knowledgeLifecycleRegistryView?.activeEntries || []),
    ...(knowledgeLifecycleRegistryView?.missingEntries || []),
    ...(knowledgeLifecycleRegistryView?.retiredEntries || [])
  ];

  for (const entry of lifecycleGroups) {
    const lifecycleStatus = entry.currentPresenceStatus === "active" && Number(entry.reactivationCount || 0) > 0
      ? "reactivated"
      : entry.currentPresenceStatus;
    const record = {
      knowledgeKey: entry.knowledgeKey || null,
      lifecycleStatus,
      currentPresenceReason: entry.currentPresenceReason || null,
      missingBatchCount: Number(entry.missingBatchCount || 0),
      reactivationCount: Number(entry.reactivationCount || 0),
      lastReactivatedAt: entry.lastReactivatedAt || null
    };

    for (const ref of entry.currentSourceVersionRefs || []) {
      if (normalizeText(ref?.chunkId) && normalizeText(ref?.sourceId)) {
        byChunkKey.set(`${normalizeText(ref.chunkId)}::${normalizeText(ref.sourceId)}`, record);
      }
      if (normalizeText(ref?.sourceId) && !bySourceId.has(normalizeText(ref.sourceId))) {
        bySourceId.set(normalizeText(ref.sourceId), record);
      }
    }
  }

  return { byChunkKey, bySourceId };
}

function deriveLifecycleSignal(chunk = {}, lifecycleLookup = null) {
  if (!lifecycleLookup) {
    return null;
  }

  const directKey = `${normalizeText(chunk.chunkId)}::${normalizeText(chunk.sourceId)}`;
  return lifecycleLookup.byChunkKey.get(directKey)
    || lifecycleLookup.bySourceId.get(normalizeText(chunk.sourceId))
    || null;
}

function computeLifecycleAdjustment(signal = null) {
  if (!signal) {
    return 0;
  }
  if (signal.lifecycleStatus === "retired") {
    return -0.12;
  }
  if (signal.lifecycleStatus === "missing") {
    return -Math.min(0.06, Number(signal.missingBatchCount || 0) * 0.02 || 0.02);
  }
  if (signal.lifecycleStatus === "reactivated") {
    return 0.04;
  }
  return 0;
}

function buildLifecycleHint(signal = null) {
  if (!signal) {
    return null;
  }
  if (signal.lifecycleStatus === "missing") {
    return "历史知识本批次未出现";
  }
  if (signal.lifecycleStatus === "retired") {
    return "历史知识已进入退役状态";
  }
  if (signal.lifecycleStatus === "reactivated") {
    return "历史知识近期重新出现";
  }
  return null;
}

async function retrieveEvidence({
  query,
  filters = {},
  topK = 5,
  index,
  embeddingClient = null,
  sourceRegistry = null,
  knowledgeLifecycleRegistryView = null
}) {
  const safeQuery = normalizeText(query);
  if (!safeQuery) {
    throw new Error("query 必须是非空字符串。");
  }
  if (!index || typeof index !== "object") {
    throw new Error("index 必须是 DKB 知识索引对象。");
  }

  const maps = buildEntryMaps(index);
  const lifecycleLookup = knowledgeLifecycleRegistryView
    ? buildLifecycleLookup(knowledgeLifecycleRegistryView)
    : null;
  const queryTokens = tokenize(safeQuery);
  let queryVector = null;
  if (embeddingClient && (index.vectorEntries || []).length > 0) {
    const response = await embeddingClient.embedTexts([safeQuery]);
    queryVector = response.vectors[0] || null;
  }

  const scored = [];
  for (const chunk of index.chunks || []) {
    if (!chunkMatchesFilters(chunk, filters)) {
      continue;
    }

    const keywordEntry = maps.keywordById.get(chunk.chunkId);
    const vectorEntry = maps.vectorById.get(chunk.chunkId);
    const kScore = keywordScore(queryTokens, keywordEntry?.tokens || []);
    const vScore = queryVector && vectorEntry?.vector ? Math.max(0, cosineSimilarity(queryVector, vectorEntry.vector)) : 0;
    const baseScore = queryVector ? (vScore * 0.7) + (kScore * 0.3) : kScore;
    const lifecycleSignal = deriveLifecycleSignal(chunk, lifecycleLookup);
    const retrievalPriorityAdjustment = computeLifecycleAdjustment(lifecycleSignal);
    const score = Math.max(0, baseScore + retrievalPriorityAdjustment);
    const matchedBy = [];
    if (kScore > 0) {
      matchedBy.push("keyword");
    }
    if (vScore > 0) {
      matchedBy.push("vector");
    }

    if (score > 0 || matchedBy.length > 0) {
      scored.push({
        chunk,
        score,
        baseScore,
        keywordScore: kScore,
        vectorScore: vScore,
        matchedBy,
        retrievalPriorityAdjustment,
        lifecycleSignal
      });
    }
  }

  scored.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    return right.baseScore - left.baseScore;
  });
  const results = scored.slice(0, Math.max(1, Number(topK || 5))).map((item) => ({
    chunkId: item.chunk.chunkId,
    sourceId: item.chunk.sourceId,
    title: item.chunk.title,
    titlePath: item.chunk.titlePath,
    score: Number(item.score.toFixed(6)),
    baseScore: Number(item.baseScore.toFixed(6)),
    retrievalPriorityAdjustment: Number(item.retrievalPriorityAdjustment.toFixed(6)),
    matchedBy: item.matchedBy,
    evidenceText: truncateEvidence(item.chunk.text),
    tags: item.chunk.tags || [],
    chunkType: item.chunk.chunkType,
    authorityLevel: item.chunk.authorityLevel,
    sourceRef: item.chunk.sourceRef,
    sourceRegistryRef: sourceRegistryRefForSourceId(sourceRegistry, item.chunk.sourceId),
    metadata: item.chunk.metadata || {},
    lifecycleStatus: item.lifecycleSignal?.lifecycleStatus || null,
    lifecycleHint: buildLifecycleHint(item.lifecycleSignal)
  }));

  const resultPayload = {
    schemaVersion: "tad_os_dkb_retrieval_result_v1",
    query: safeQuery,
    filters,
    topK: Math.max(1, Number(topK || 5)),
    indexModes: index.modes || {},
    sourceRegistryRefs: results
      .map((item) => item.sourceRegistryRef)
      .filter(Boolean),
    resultCount: results.length,
    results
  };
  resultPayload.evidenceRegistry = buildEvidenceRegistry({
    retrievalResult: resultPayload,
    sourceRegistry
  });

  return resultPayload;
}

module.exports = {
  retrieveEvidence,
  chunkMatchesFilters
};
