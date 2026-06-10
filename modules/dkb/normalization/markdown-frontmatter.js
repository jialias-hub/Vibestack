"use strict";

const path = require("node:path");
const crypto = require("node:crypto");

const FRONTMATTER_BOUNDARY = "---";

function sha256(value) {
  return crypto.createHash("sha256").update(String(value || "")).digest("hex");
}

function normalizePathForId(value) {
  return String(value || "").replace(/\\/g, "/");
}

function parseScalar(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }

  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
    return text.slice(1, -1);
  }

  if (text.startsWith("[") && text.endsWith("]")) {
    return text
      .slice(1, -1)
      .split(",")
      .map((item) => parseScalar(item))
      .filter((item) => item !== "");
  }

  if (text === "true") {
    return true;
  }
  if (text === "false") {
    return false;
  }
  if (/^-?\d+(?:\.\d+)?$/.test(text)) {
    return Number(text);
  }

  return text;
}

function parseFrontmatterBlock(block) {
  const result = {};
  const lines = String(block || "").split(/\r?\n/u);
  let currentArrayKey = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const arrayItemMatch = trimmed.match(/^-\s+(.+)$/u);
    if (arrayItemMatch && currentArrayKey) {
      result[currentArrayKey].push(parseScalar(arrayItemMatch[1]));
      continue;
    }

    const keyValueMatch = trimmed.match(/^([A-Za-z0-9_-]+):\s*(.*)$/u);
    if (!keyValueMatch) {
      currentArrayKey = null;
      continue;
    }

    const key = keyValueMatch[1];
    const rawValue = keyValueMatch[2];
    if (rawValue === "") {
      result[key] = [];
      currentArrayKey = key;
      continue;
    }

    result[key] = parseScalar(rawValue);
    currentArrayKey = null;
  }

  return result;
}

function splitFrontmatter(content) {
  const text = String(content || "").replace(/^\uFEFF/u, "");
  if (!text.startsWith(`${FRONTMATTER_BOUNDARY}\n`) && !text.startsWith(`${FRONTMATTER_BOUNDARY}\r\n`)) {
    return {
      frontmatter: {},
      body: text,
      rawFrontmatter: ""
    };
  }

  const lines = text.split(/\r?\n/u);
  let closingIndex = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index].trim() === FRONTMATTER_BOUNDARY) {
      closingIndex = index;
      break;
    }
  }

  if (closingIndex < 0) {
    return {
      frontmatter: {},
      body: text,
      rawFrontmatter: ""
    };
  }

  const rawFrontmatter = lines.slice(1, closingIndex).join("\n");
  return {
    frontmatter: parseFrontmatterBlock(rawFrontmatter),
    body: lines.slice(closingIndex + 1).join("\n"),
    rawFrontmatter
  };
}

function toArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === "string") {
    return value
      .split(/[,\s]+/u)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function extractInlineTags(markdownBody) {
  const tags = new Set();
  const text = String(markdownBody || "");
  const matches = text.matchAll(/(^|[\s(（])#([\p{L}\p{N}_/-]{2,})/gu);
  for (const match of matches) {
    tags.add(match[2]);
  }
  return Array.from(tags);
}

function normalizeTags(values) {
  const tags = new Set();
  for (const value of values.flatMap(toArray)) {
    const normalized = String(value || "")
      .trim()
      .replace(/^#/u, "");
    if (normalized) {
      tags.add(normalized);
    }
  }
  return Array.from(tags).sort();
}

function findFirstHeading(markdownBody) {
  const match = String(markdownBody || "").match(/^#\s+(.+)$/mu);
  return match ? match[1].trim() : "";
}

function pickMetadata(frontmatter, defaults = {}) {
  const metadata = {
    ...(defaults || {})
  };
  const keys = [
    "tenantId",
    "tenant",
    "projectId",
    "project",
    "domainId",
    "domain",
    "collectionId",
    "collection",
    "sourceSetId",
    "sourceSet",
    "topic",
    "audience",
    "timeWindow",
    "riskPriority",
    "season",
    "localityTag",
    "sourceUrl",
    "vendor",
    "sourceKind",
    "owner",
    "status",
    "connectorType",
    "originPath",
    "originChecksum",
    "originalSourcePath",
    "originalSourceChecksum",
    "importedAt",
    "vaultPath",
    "originRef",
    "fetchedAt",
    "docId",
    "docType",
    "datasetId",
    "recordId",
    "tableId",
    "messageId",
    "updatedAt",
    "knowledgeTier",
    "modulePrimary",
    "authorRole",
    "useCases",
    "governanceView",
    "priorityWeight"
  ];

  for (const key of keys) {
    if (frontmatter[key] != null && frontmatter[key] !== "") {
      metadata[key] = frontmatter[key];
    }
  }

  return metadata;
}

function parseMarkdownDocument({
  filePath,
  relativePath,
  content,
  defaults = {}
}) {
  const normalizedRelativePath = normalizePathForId(relativePath || path.basename(filePath || "note.md"));
  const checksum = sha256(content);
  const parsed = splitFrontmatter(content);
  const frontmatter = parsed.frontmatter;
  const body = parsed.body;
  const title = String(frontmatter.title || findFirstHeading(body) || path.basename(normalizedRelativePath, ".md")).trim();
  const sourceId = `src_${sha256(`${filePath || normalizedRelativePath}\n${normalizedRelativePath}`).slice(0, 16)}`;
  const resolvedOriginPath = String(frontmatter.originPath || frontmatter.originalSourcePath || filePath || normalizedRelativePath);
  const resolvedChecksum = String(frontmatter.originChecksum || frontmatter.originalSourceChecksum || checksum);
  const tags = normalizeTags([
    defaults.tags || [],
    frontmatter.tags || [],
    frontmatter.tag || [],
    extractInlineTags(body)
  ]);

  return {
    schemaVersion: "tad_os_dkb_source_document_v1",
    sourceId,
    title,
    sourceType: frontmatter.sourceType || defaults.sourceType || "markdown",
    authorityLevel: frontmatter.authorityLevel || frontmatter.authority || defaults.authorityLevel || "C",
    originPath: resolvedOriginPath,
    relativePath: normalizedRelativePath,
    tags,
    ingestedAt: frontmatter.importedAt || defaults.ingestedAt || new Date().toISOString(),
    checksum: resolvedChecksum,
    frontmatter,
    metadata: pickMetadata(frontmatter, defaults.scopeMetadata || {}),
    rawText: body
  };
}

module.exports = {
  parseFrontmatterBlock,
  parseMarkdownDocument,
  splitFrontmatter,
  normalizeTags,
  sha256
};
