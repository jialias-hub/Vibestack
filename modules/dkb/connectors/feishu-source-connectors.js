"use strict";

const {
  sha256,
  stableStringify,
  renderStructuredMarkdown,
  writeNormalizedMarkdownDocument,
  buildConnectorOutput
} = require("./normalized-source-artifacts");

function resolveFeishuClient(client, options = {}) {
  return options.client || client || null;
}

function resolveSourceLoader(client, connectorType) {
  if (!client) {
    return null;
  }
  if (connectorType === "feishu_doc_link") {
    return client.loadDocLink;
  }
  if (connectorType === "feishu_sheet_record") {
    return client.fetchSheetRecordBatch;
  }
  if (connectorType === "feishu_message_attachment") {
    return client.fetchMessageAttachmentBatch;
  }
  return null;
}

function normalizeCollectionItem(item = {}, fallbackIndex = 0, defaults = {}) {
  const itemId = String(item.itemId || item.recordId || item.attachmentId || item.documentId || `item_${fallbackIndex + 1}`).trim();
  const title = String(item.title || item.name || defaults.title || itemId).trim();
  return {
    itemId,
    title: title || itemId,
    summary: item.summary ? String(item.summary).trim() : null,
    markdownBody: item.markdownBody ? String(item.markdownBody) : null,
    textContent: item.textContent ? String(item.textContent) : null,
    fields: item.fields && typeof item.fields === "object" && !Array.isArray(item.fields)
      ? { ...item.fields }
      : {},
    evidence: item.evidence && typeof item.evidence === "object" && !Array.isArray(item.evidence)
      ? { ...item.evidence }
      : null,
    tags: Array.isArray(item.tags) ? item.tags.map((tag) => String(tag || "").trim()).filter(Boolean) : [],
    frontmatter: item.frontmatter && typeof item.frontmatter === "object" && !Array.isArray(item.frontmatter)
      ? { ...item.frontmatter }
      : {},
    originRef: String(item.originRef || "").trim() || null,
    updatedAt: item.updatedAt ? String(item.updatedAt).trim() : null,
    url: item.url ? String(item.url).trim() : null
  };
}

function buildFeishuOriginRef(connectorType, structuredPayload, item) {
  if (item.originRef) {
    return item.originRef;
  }
  if (connectorType === "feishu_doc_link") {
    return item.url || structuredPayload.url || `feishu://doc/${structuredPayload.docToken || structuredPayload.docId || item.itemId}`;
  }
  if (connectorType === "feishu_sheet_record") {
    return `feishu://sheet/${structuredPayload.appToken || structuredPayload.sheetToken || "sheet"}/${structuredPayload.tableId || "table"}/${item.itemId}`;
  }
  return `feishu://message/${structuredPayload.messageId || "message"}/${item.itemId}`;
}

async function importFeishuSourceIntoVaultMarkdown({
  sourceIntakeItem,
  connectorType,
  connectorId,
  outputRoot,
  options = {},
  client = null
}) {
  const resolvedClient = resolveFeishuClient(client, options);
  const loader = resolveSourceLoader(resolvedClient, connectorType);
  if (typeof loader !== "function") {
    throw new Error(`connectorType=${connectorType} 需要显式提供 Feishu client 能力。`);
  }

  const structuredPayload = sourceIntakeItem?.structuredPayload || {};
  const importedAt = new Date().toISOString();
  const usedNames = new Set();
  const generatedMarkdownFiles = [];
  const neutralKnowledgeObjects = [];
  let lastSyncCursor = sourceIntakeItem?.syncCursor || null;
  let pageToken = null;
  let pageIndex = 0;
  let vaultRoot = null;
  const seenPageTokens = new Set();

  while (true) {
    if (pageToken && seenPageTokens.has(pageToken)) {
      throw new Error(`connectorType=${connectorType} 检测到重复 pageToken，已中止执行。`);
    }
    if (pageToken) {
      seenPageTokens.add(pageToken);
    }

    const payload = await loader({
      sourceIntakeItem,
      connectorType,
      connectorId,
      structuredPayload,
      pageToken,
      pageIndex
    });
    if (!payload) {
      throw new Error(`connectorType=${connectorType} 未返回数据。`);
    }

    const items = Array.isArray(payload.items)
      ? payload.items
      : payload.document ? [payload.document] : [];

    for (let index = 0; index < items.length; index += 1) {
      const item = normalizeCollectionItem(items[index], neutralKnowledgeObjects.length + index, {
        title: structuredPayload.title || structuredPayload.documentTitle || null
      });
      const originRef = buildFeishuOriginRef(connectorType, structuredPayload, item);
      const checksum = sha256(stableStringify({
        itemId: item.itemId,
        summary: item.summary,
        markdownBody: item.markdownBody,
        textContent: item.textContent,
        fields: item.fields,
        evidence: item.evidence,
        updatedAt: item.updatedAt,
        url: item.url
      }));
      const markdownBody = item.markdownBody || renderStructuredMarkdown({
        title: item.title,
        summary: item.summary,
        body: item.textContent,
        fields: item.fields,
        evidence: item.evidence
      });
      const rendered = writeNormalizedMarkdownDocument({
        outputRoot,
        title: item.title,
        sourceType: connectorType,
        connectorId,
        originPath: originRef,
        originChecksum: checksum,
        importedAt,
        tags: ["external", "feishu", "imported", ...item.tags],
        frontmatter: {
          vendor: "feishu",
          sourceKind: connectorType,
          docId: structuredPayload.docId || structuredPayload.docToken || null,
          tableId: structuredPayload.tableId || null,
          messageId: structuredPayload.messageId || null,
          recordId: item.itemId,
          updatedAt: item.updatedAt,
          sourceUrl: item.url || structuredPayload.url || null,
          ...item.frontmatter
        },
        markdownBody,
        sourceKey: originRef,
        usedNames
      });
      vaultRoot = vaultRoot || rendered.vaultRoot;
      generatedMarkdownFiles.push(rendered.markdownPath);
      neutralKnowledgeObjects.push({
        sourceType: connectorType,
        originPath: originRef,
        originRef,
        originChecksum: checksum,
        importedAt,
        markdownPath: rendered.markdownPath,
        itemId: item.itemId
      });
    }

    lastSyncCursor = payload.syncCursor ?? lastSyncCursor;
    pageIndex += 1;
    if (!payload.nextPageToken) {
      break;
    }
    pageToken = String(payload.nextPageToken);
  }

  if (neutralKnowledgeObjects.length === 0) {
    throw new Error(`connectorType=${connectorType} 未生成任何资料条目。`);
  }

  return buildConnectorOutput({
    connectorId,
    connectorType,
    generatedAt: importedAt,
    input: {
      path: sourceIntakeItem.originRef,
      sourceType: connectorType,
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
      itemCount: neutralKnowledgeObjects.length,
      syncCursor: lastSyncCursor,
      pageCount: pageIndex
    }
  });
}

module.exports = {
  importFeishuSourceIntoVaultMarkdown
};
