"use strict";

const fs = require("node:fs");
const crypto = require("node:crypto");

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function sanitizeName(value) {
  return String(value || "document")
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .toLowerCase() || "document";
}

function escapeYaml(value) {
  return `"${String(value || "").replace(/\\/gu, "\\\\").replace(/"/gu, '\\"')}"`;
}

function renderFrontmatterValue(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => escapeYaml(item)).join(", ")}]`;
  }
  if (value === true) {
    return "true";
  }
  if (value === false) {
    return "false";
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return escapeYaml(value);
}

function buildExternalConnectorFrontmatter({
  title,
  sourceType,
  connectorId,
  originalPath,
  originalChecksum,
  importedAt,
  outputMarkdownPath,
  tags = [],
  frontmatter = {}
}) {
  const baseFrontmatter = {
    title,
    sourceType,
    connectorType: connectorId,
    originPath: originalPath,
    originalSourcePath: originalPath,
    originChecksum: originalChecksum,
    originalSourceChecksum: originalChecksum,
    importedAt,
    vaultPath: outputMarkdownPath,
    tags,
    ...frontmatter
  };

  const lines = ["---"];
  for (const [key, value] of Object.entries(baseFrontmatter)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    lines.push(`${key}: ${renderFrontmatterValue(value)}`);
  }
  lines.push("---");
  return lines.join("\n");
}

function buildLooseFrontmatter(frontmatter = {}) {
  const lines = ["---"];
  for (const [key, value] of Object.entries(frontmatter || {})) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    lines.push(`${key}: ${renderFrontmatterValue(value)}`);
  }
  lines.push("---");
  return lines.join("\n");
}

module.exports = {
  sha256File,
  sanitizeName,
  buildExternalConnectorFrontmatter,
  buildLooseFrontmatter
};
