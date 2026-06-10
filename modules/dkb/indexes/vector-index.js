"use strict";

const { sha256 } = require("../normalization/markdown-frontmatter");

function normalizeVector(vector) {
  return (Array.isArray(vector) ? vector : [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value));
}

function cosineSimilarity(left, right) {
  const a = normalizeVector(left);
  const b = normalizeVector(right);
  const length = Math.min(a.length, b.length);
  if (length === 0) {
    return 0;
  }

  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < length; index += 1) {
    dot += a[index] * b[index];
    leftNorm += a[index] * a[index];
    rightNorm += b[index] * b[index];
  }

  if (leftNorm === 0 || rightNorm === 0) {
    return 0;
  }

  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

function tokenize(text) {
  const source = String(text || "").toLowerCase();
  const tokens = new Set();
  const alnumParts = source.match(/[a-z0-9][a-z0-9_-]{1,}/gu) || [];
  for (const token of alnumParts) {
    tokens.add(token);
  }

  const cjk = (source.match(/[\p{Script=Han}]/gu) || []).join("");
  for (let index = 0; index < cjk.length; index += 1) {
    tokens.add(cjk[index]);
    if (index + 1 < cjk.length) {
      tokens.add(cjk.slice(index, index + 2));
    }
  }

  return Array.from(tokens);
}

function keywordScore(queryTokens, textTokens) {
  if (!queryTokens.length || !textTokens.length) {
    return 0;
  }

  const textTokenSet = new Set(textTokens);
  const matched = queryTokens.filter((token) => textTokenSet.has(token));
  return matched.length / Math.sqrt(queryTokens.length * textTokens.length);
}

async function embedInBatches(chunks, embeddingClient, batchSize) {
  if (!embeddingClient) {
    return [];
  }

  const entries = [];
  const size = Math.max(1, Number(batchSize || embeddingClient.batchSize || 8));
  for (let start = 0; start < chunks.length; start += size) {
    const batch = chunks.slice(start, start + size);
    const response = await embeddingClient.embedTexts(batch.map((chunk) => chunk.text));
    for (let index = 0; index < batch.length; index += 1) {
      const chunk = batch[index];
      entries.push({
        chunkId: chunk.chunkId,
        sourceId: chunk.sourceId,
        textHash: sha256(chunk.text).slice(0, 24),
        vector: normalizeVector(response.vectors[index])
      });
    }
  }
  return entries;
}

async function buildKnowledgeIndex({
  chunks,
  embeddingClient = null,
  embeddingBatchSize = null
}) {
  const safeChunks = Array.isArray(chunks) ? chunks : [];
  const vectorEntries = await embedInBatches(safeChunks, embeddingClient, embeddingBatchSize);
  return {
    schemaVersion: "tad_os_dkb_knowledge_index_v1",
    indexBuiltAt: new Date().toISOString(),
    modes: {
      keyword: true,
      vector: vectorEntries.length > 0
    },
    embedding: embeddingClient
      ? {
          provider: embeddingClient.provider || "unknown",
          model: embeddingClient.model || null,
          apiUrlSummary: embeddingClient.apiUrlSummary || null,
          vectorCount: vectorEntries.length
        }
      : {
          provider: null,
          model: null,
          apiUrlSummary: null,
          vectorCount: 0
        },
    chunks: safeChunks,
    keywordEntries: safeChunks.map((chunk) => ({
      chunkId: chunk.chunkId,
      sourceId: chunk.sourceId,
      tokens: tokenize([
        chunk.title,
        chunk.titlePath?.join(" "),
        chunk.tags?.join(" "),
        chunk.text
      ].filter(Boolean).join("\n"))
    })),
    vectorEntries
  };
}

module.exports = {
  buildKnowledgeIndex,
  cosineSimilarity,
  keywordScore,
  normalizeVector,
  tokenize
};
