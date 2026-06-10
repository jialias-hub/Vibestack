"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const SOURCE_INTAKE_SCHEMA_VERSION = "tad_os_dkb_source_intake_item_v1";

const ACTIVE_CONNECTOR_TYPES = new Set([
  "docx",
  "pdf",
  "document_directory",
  "webpage",
  "obsidian_markdown_directory",
  "database_record_batch",
  "feishu_message_attachment",
  "feishu_doc_link",
  "feishu_sheet_record",
  "dingtalk_message_attachment",
  "dingtalk_doc_link",
  "dingtalk_sheet_record"
]);

const PLANNED_CONNECTOR_TYPES = new Set([]);

function sha256(value) {
  return crypto.createHash("sha256").update(String(value || ""), "utf8").digest("hex");
}

function normalizeText(value) {
  const text = String(value || "").trim();
  return text || null;
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => normalizeText(item))
    .filter(Boolean);
}

function isHttpUrl(value) {
  return /^https?:\/\//iu.test(String(value || "").trim());
}

function normalizeSourceRootValue(sourceRoot) {
  if (Array.isArray(sourceRoot)) {
    return normalizeStringArray(sourceRoot);
  }
  return normalizeText(sourceRoot);
}

function inferConnectorType({ sourceRoot, connector = null }) {
  const explicitType = normalizeText(connector?.connectorType || connector?.type);
  if (explicitType) {
    return explicitType;
  }

  const normalizedSourceRoot = normalizeSourceRootValue(sourceRoot);
  if (Array.isArray(normalizedSourceRoot) && normalizedSourceRoot.length > 0 && normalizedSourceRoot.every(isHttpUrl)) {
    return "webpage";
  }

  if (typeof normalizedSourceRoot === "string" && isHttpUrl(normalizedSourceRoot)) {
    return "webpage";
  }

  if (typeof normalizedSourceRoot === "string" && normalizedSourceRoot.toLowerCase().endsWith(".docx")) {
    return "docx";
  }

  if (typeof normalizedSourceRoot === "string" && normalizedSourceRoot.toLowerCase().endsWith(".pdf")) {
    return "pdf";
  }

  if (typeof normalizedSourceRoot === "string") {
    const resolvedPath = path.resolve(normalizedSourceRoot);
    if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isDirectory()) {
      return "obsidian_markdown_directory";
    }
  }

  return "unknown";
}

function inferSourceType(connectorType) {
  switch (connectorType) {
    case "docx":
    case "pdf":
      return "local_document";
    case "document_directory":
    case "obsidian_markdown_directory":
      return "document_directory";
    case "webpage":
      return "webpage";
    case "database_record_batch":
      return "database_record_batch";
    case "feishu_message_attachment":
    case "feishu_doc_link":
    case "feishu_sheet_record":
      return "feishu_source";
    case "dingtalk_message_attachment":
    case "dingtalk_doc_link":
    case "dingtalk_sheet_record":
      return "dingtalk_source";
    default:
      return "unknown_source";
  }
}

function inferPayloadShape(connectorType, normalizedSourceRoot, connector = null) {
  if (connectorType === "docx" || connectorType === "pdf") {
    return "single_local_file";
  }
  if (connectorType === "document_directory" || connectorType === "obsidian_markdown_directory") {
    return "directory_root";
  }
  if (connectorType === "webpage") {
    const explicitUrls = normalizeStringArray(connector?.options?.urls || connector?.urls);
    if (explicitUrls.length > 1 || Array.isArray(normalizedSourceRoot)) {
      return "url_list";
    }
    return "single_url";
  }
  if (connectorType === "database_record_batch") {
    return "record_batch";
  }
  if (connectorType.startsWith("feishu_") || connectorType.startsWith("dingtalk_")) {
    return "remote_source_locator";
  }
  return "unknown_payload";
}

function normalizeScopeFields(sourceOptions = {}, connector = null) {
  const rawScope = {
    tenantId: sourceOptions.tenantId || sourceOptions.tenant || connector?.tenantId || connector?.tenant || null,
    projectId: sourceOptions.projectId || sourceOptions.project || connector?.projectId || connector?.project || null,
    domainId: sourceOptions.domainId || sourceOptions.domain || connector?.domainId || connector?.domain || null,
    collectionId: sourceOptions.collectionId || sourceOptions.collection || connector?.collectionId || connector?.collection || null,
    sourceSetId: sourceOptions.sourceSetId || sourceOptions.sourceSet || connector?.sourceSetId || connector?.sourceSet || null
  };

  const normalized = {};
  for (const [key, value] of Object.entries(rawScope)) {
    const text = normalizeText(value);
    if (text) {
      normalized[key] = text;
    }
  }
  return normalized;
}

function normalizePermissionScope(connector = null) {
  if (!connector?.permissionScope || typeof connector.permissionScope !== "object" || Array.isArray(connector.permissionScope)) {
    return {};
  }

  return JSON.parse(JSON.stringify(connector.permissionScope));
}

function buildContentLocator({
  sourceRoot,
  connectorType,
  connector = null
}) {
  const normalizedSourceRoot = normalizeSourceRootValue(sourceRoot);

  if (connectorType === "webpage") {
    const urls = normalizeStringArray(connector?.options?.urls || connector?.urls);
    const resolvedUrls = urls.length > 0
      ? urls
      : Array.isArray(normalizedSourceRoot) ? normalizedSourceRoot : [normalizedSourceRoot].filter(Boolean);
    return {
      locatorType: resolvedUrls.length > 1 ? "url_list" : "url",
      url: resolvedUrls[0] || null,
      urls: resolvedUrls,
      referenceKey: resolvedUrls.join("\n")
    };
  }

  if (connectorType === "docx" || connectorType === "pdf") {
    const resolvedPath = typeof normalizedSourceRoot === "string" ? path.resolve(normalizedSourceRoot) : null;
    return {
      locatorType: "file_path",
      path: resolvedPath,
      referenceKey: resolvedPath
    };
  }

  if (connectorType === "document_directory" || connectorType === "obsidian_markdown_directory") {
    const resolvedRoot = typeof normalizedSourceRoot === "string" ? path.resolve(normalizedSourceRoot) : null;
    return {
      locatorType: "directory_path",
      rootPath: resolvedRoot,
      referenceKey: resolvedRoot
    };
  }

  if (connectorType === "database_record_batch") {
    return {
      locatorType: "database_locator",
      datasetId: normalizeText(connector?.structuredPayload?.datasetId || connector?.structuredPayload?.table),
      referenceKey: normalizeText(connector?.originRef || connector?.structuredPayload?.datasetId || connector?.structuredPayload?.table || normalizedSourceRoot)
    };
  }

  if (connectorType.startsWith("feishu_") || connectorType.startsWith("dingtalk_")) {
    return {
      locatorType: "remote_workspace_locator",
      url: normalizeText(connector?.structuredPayload?.url),
      documentId: normalizeText(connector?.structuredPayload?.docId || connector?.structuredPayload?.docToken || connector?.structuredPayload?.fileId),
      tableId: normalizeText(connector?.structuredPayload?.tableId),
      messageId: normalizeText(connector?.structuredPayload?.messageId),
      referenceKey: normalizeText(
        connector?.originRef
        || connector?.structuredPayload?.url
        || connector?.structuredPayload?.docId
        || connector?.structuredPayload?.docToken
        || connector?.structuredPayload?.fileId
        || connector?.structuredPayload?.tableId
        || connector?.structuredPayload?.messageId
        || normalizedSourceRoot
      )
    };
  }

  return {
    locatorType: "opaque_locator",
    referenceKey: normalizeText(connector?.originRef || connector?.contentLocator || normalizedSourceRoot)
  };
}

function normalizeStructuredPayload({
  sourceRoot,
  connectorType,
  connector = null
}) {
  const normalizedSourceRoot = normalizeSourceRootValue(sourceRoot);
  if (connectorType === "webpage") {
    const urls = normalizeStringArray(connector?.options?.urls || connector?.urls);
    const resolvedUrls = urls.length > 0
      ? urls
      : Array.isArray(normalizedSourceRoot) ? normalizedSourceRoot : [normalizedSourceRoot].filter(Boolean);
    return {
      urls: resolvedUrls
    };
  }

  if (connectorType === "docx" || connectorType === "pdf") {
    return {
      path: typeof normalizedSourceRoot === "string" ? path.resolve(normalizedSourceRoot) : null
    };
  }

  if (connectorType === "document_directory" || connectorType === "obsidian_markdown_directory") {
    return {
      rootPath: typeof normalizedSourceRoot === "string" ? path.resolve(normalizedSourceRoot) : null
    };
  }

  if (connector?.structuredPayload && typeof connector.structuredPayload === "object" && !Array.isArray(connector.structuredPayload)) {
    return JSON.parse(JSON.stringify(connector.structuredPayload));
  }

  return {
    sourceRoot: normalizedSourceRoot
  };
}

function normalizeOriginRef(contentLocator, connector = null) {
  return normalizeText(connector?.originRef || contentLocator?.referenceKey);
}

function inferSupportStatus(connectorType) {
  if (ACTIVE_CONNECTOR_TYPES.has(connectorType)) {
    return "active";
  }
  if (PLANNED_CONNECTOR_TYPES.has(connectorType)) {
    return "planned";
  }
  return "unknown";
}

function validateSourceIntakeItem(sourceIntakeItem) {
  if (!sourceIntakeItem || typeof sourceIntakeItem !== "object" || Array.isArray(sourceIntakeItem)) {
    throw new Error("source intake item 必须是对象。");
  }
  if (sourceIntakeItem.schemaVersion !== SOURCE_INTAKE_SCHEMA_VERSION) {
    throw new Error("source intake item schemaVersion 不正确。");
  }
  if (!normalizeText(sourceIntakeItem.sourceIntakeId)) {
    throw new Error("source intake item 缺少 sourceIntakeId。");
  }
  if (!normalizeText(sourceIntakeItem.connectorType)) {
    throw new Error("source intake item 缺少 connectorType。");
  }
  if (!normalizeText(sourceIntakeItem.originRef)) {
    throw new Error("source intake item 缺少 originRef。");
  }
  if (!normalizeText(sourceIntakeItem.receivedAt)) {
    throw new Error("source intake item 缺少 receivedAt。");
  }
  if (!sourceIntakeItem.contentLocator || typeof sourceIntakeItem.contentLocator !== "object") {
    throw new Error("source intake item 缺少 contentLocator。");
  }
  return sourceIntakeItem;
}

function normalizeSourceIntakeItem({
  sourceRoot,
  connector = null,
  outputDir = null,
  sourceOptions = {},
  now = () => new Date()
}) {
  const connectorType = inferConnectorType({ sourceRoot, connector });
  const contentLocator = buildContentLocator({
    sourceRoot,
    connectorType,
    connector
  });
  const receivedAt = now().toISOString();
  const scopeFields = normalizeScopeFields(sourceOptions, connector);
  const sourceIntakeItem = {
    schemaVersion: SOURCE_INTAKE_SCHEMA_VERSION,
    sourceIntakeId: `src_intake_${sha256([
      connectorType,
      contentLocator.referenceKey || "",
      receivedAt
    ].join("\n")).slice(0, 20)}`,
    sourceType: inferSourceType(connectorType),
    connectorType,
    connectorInstanceId: normalizeText(connector?.connectorInstanceId || connector?.connectorId) || `${connectorType}_v1`,
    ...scopeFields,
    originRef: normalizeOriginRef(contentLocator, connector),
    contentLocator,
    versionKey: normalizeText(connector?.versionKey) || null,
    syncCursor: connector?.syncCursor ?? null,
    permissionScope: normalizePermissionScope(connector),
    payloadShape: inferPayloadShape(connectorType, normalizeSourceRootValue(sourceRoot), connector),
    structuredPayload: normalizeStructuredPayload({
      sourceRoot,
      connectorType,
      connector
    }),
    ingestionMode: normalizeText(connector?.ingestionMode) || "snapshot",
    receivedAt,
    outputRoot: outputDir ? path.resolve(outputDir) : null,
    supportStatus: inferSupportStatus(connectorType)
  };

  return validateSourceIntakeItem(sourceIntakeItem);
}

module.exports = {
  SOURCE_INTAKE_SCHEMA_VERSION,
  ACTIVE_CONNECTOR_TYPES,
  PLANNED_CONNECTOR_TYPES,
  isHttpUrl,
  inferConnectorType,
  normalizeSourceIntakeItem,
  validateSourceIntakeItem
};
