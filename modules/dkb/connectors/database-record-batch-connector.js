"use strict";

const {
  sha256,
  stableStringify,
  renderStructuredMarkdown,
  writeNormalizedMarkdownDocument,
  buildConnectorOutput
} = require("./normalized-source-artifacts");

function resolveDatabaseClient(client, options = {}) {
  return options.client || client || null;
}

function normalizeRecord(record = {}, fallbackIndex = 0) {
  const recordId = String(record.recordId || record.id || `record_${fallbackIndex + 1}`).trim();
  const title = String(record.title || record.name || recordId).trim();
  return {
    recordId,
    title: title || recordId,
    summary: record.summary ? String(record.summary).trim() : null,
    markdownBody: record.markdownBody ? String(record.markdownBody) : null,
    textContent: record.textContent ? String(record.textContent) : null,
    fields: record.fields && typeof record.fields === "object" && !Array.isArray(record.fields)
      ? { ...record.fields }
      : {},
    evidence: record.evidence && typeof record.evidence === "object" && !Array.isArray(record.evidence)
      ? { ...record.evidence }
      : null,
    updatedAt: record.updatedAt ? String(record.updatedAt).trim() : null,
    tags: Array.isArray(record.tags) ? record.tags.map((item) => String(item || "").trim()).filter(Boolean) : [],
    frontmatter: record.frontmatter && typeof record.frontmatter === "object" && !Array.isArray(record.frontmatter)
      ? { ...record.frontmatter }
      : {},
    originRef: String(record.originRef || "").trim() || null
  };
}

async function importDatabaseRecordBatchIntoVaultMarkdown({
  sourceIntakeItem,
  connectorId = "database_record_batch_v1",
  outputRoot,
  options = {},
  client = null
}) {
  const resolvedClient = resolveDatabaseClient(client, options);
  if (!resolvedClient || typeof resolvedClient.fetchBatch !== "function") {
    throw new Error("database_record_batch connector 需要显式提供 client.fetchBatch 能力。");
  }

  const structuredPayload = sourceIntakeItem?.structuredPayload || {};
  const usedNames = new Set();
  const generatedMarkdownFiles = [];
  const neutralKnowledgeObjects = [];
  const importedAt = new Date().toISOString();
  let pageToken = null;
  let pageIndex = 0;
  let totalRecordCount = 0;
  let lastSyncCursor = sourceIntakeItem?.syncCursor || null;
  let vaultRoot = null;
  const seenPageTokens = new Set();

  while (true) {
    if (pageToken && seenPageTokens.has(pageToken)) {
      throw new Error("database_record_batch connector 检测到重复 pageToken，已中止执行。");
    }
    if (pageToken) {
      seenPageTokens.add(pageToken);
    }

    const batch = await resolvedClient.fetchBatch({
      sourceIntakeItem,
      connectorId,
      structuredPayload,
      pageToken,
      pageIndex
    });
    if (!batch || !Array.isArray(batch.records)) {
      throw new Error("database_record_batch client.fetchBatch 必须返回 records 数组。");
    }

    for (let index = 0; index < batch.records.length; index += 1) {
      const record = normalizeRecord(batch.records[index], totalRecordCount + index);
      const originRef = record.originRef || `database://${structuredPayload.datasetId || structuredPayload.table || "dataset"}/${record.recordId}`;
      const checksum = sha256(stableStringify({
        recordId: record.recordId,
        summary: record.summary,
        markdownBody: record.markdownBody,
        textContent: record.textContent,
        fields: record.fields,
        evidence: record.evidence,
        updatedAt: record.updatedAt
      }));
      const markdownBody = record.markdownBody || renderStructuredMarkdown({
        title: record.title,
        summary: record.summary,
        body: record.textContent,
        fields: record.fields,
        evidence: record.evidence
      });
      const rendered = writeNormalizedMarkdownDocument({
        outputRoot,
        title: record.title,
        sourceType: "database_record",
        connectorId,
        originPath: originRef,
        originChecksum: checksum,
        importedAt,
        tags: ["external", "database", "imported", ...record.tags],
        frontmatter: {
          datasetId: structuredPayload.datasetId || structuredPayload.table || null,
          recordId: record.recordId,
          updatedAt: record.updatedAt,
          ...record.frontmatter
        },
        markdownBody,
        sourceKey: originRef,
        usedNames
      });
      vaultRoot = vaultRoot || rendered.vaultRoot;
      generatedMarkdownFiles.push(rendered.markdownPath);
      neutralKnowledgeObjects.push({
        sourceType: "database_record",
        originPath: originRef,
        originRef,
        originChecksum: checksum,
        importedAt,
        markdownPath: rendered.markdownPath,
        recordId: record.recordId
      });
    }

    totalRecordCount += batch.records.length;
    lastSyncCursor = batch.syncCursor ?? lastSyncCursor;
    pageIndex += 1;
    if (!batch.nextPageToken) {
      break;
    }
    pageToken = String(batch.nextPageToken);
  }

  if (neutralKnowledgeObjects.length === 0) {
    throw new Error("database_record_batch connector 未返回任何记录。");
  }

  return buildConnectorOutput({
    connectorId,
    connectorType: "database_record_batch",
    generatedAt: importedAt,
    input: {
      path: sourceIntakeItem.originRef,
      sourceType: "database_record_batch",
      checksum: sha256(stableStringify({
        originRef: sourceIntakeItem.originRef,
        structuredPayload,
        syncCursor: sourceIntakeItem.syncCursor
      }))
    },
    vaultRoot,
    generatedMarkdownFiles,
    neutralKnowledgeObjects,
    outputMetadata: {
      importedRecordCount: totalRecordCount,
      syncCursor: lastSyncCursor,
      pageCount: pageIndex
    }
  });
}

module.exports = {
  importDatabaseRecordBatchIntoVaultMarkdown
};
