"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  sanitizeName,
  buildExternalConnectorFrontmatter
} = require("./external-markdown-utils");

function sha256(value) {
  return crypto.createHash("sha256").update(String(value || ""), "utf8").digest("hex");
}

function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function ensureVaultRoots(outputRoot) {
  const vaultRoot = path.join(path.resolve(outputRoot || os.tmpdir()), "imported-vault");
  const notesRoot = path.join(vaultRoot, "notes");
  fs.mkdirSync(notesRoot, { recursive: true });
  return {
    vaultRoot,
    notesRoot
  };
}

function allocateMarkdownFileName(title, sourceKey, usedNames = new Set()) {
  const safeTitle = sanitizeName(title || "source");
  const suffix = sha256(sourceKey || safeTitle).slice(0, 8);
  let candidate = `${safeTitle}_${suffix}.md`;
  let counter = 2;
  while (usedNames.has(candidate)) {
    candidate = `${safeTitle}_${suffix}_${counter}.md`;
    counter += 1;
  }
  usedNames.add(candidate);
  return candidate;
}

function toPrettyJson(value) {
  return JSON.stringify(value, null, 2);
}

function renderSection(title, value, fencedAsJson = false) {
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) {
    return [];
  }

  if (fencedAsJson) {
    return [
      `## ${title}`,
      "",
      "```json",
      toPrettyJson(value),
      "```",
      ""
    ];
  }

  if (Array.isArray(value)) {
    return [
      `## ${title}`,
      "",
      ...value.map((item) => `- ${item}`),
      ""
    ];
  }

  return [
    `## ${title}`,
    "",
    String(value),
    ""
  ];
}

function renderStructuredMarkdown({
  title,
  summary = null,
  body = null,
  fields = null,
  evidence = null
}) {
  const lines = [`# ${title}`, ""];
  if (summary) {
    lines.push(summary, "");
  }
  if (body) {
    lines.push(String(body).trim(), "");
  }
  lines.push(...renderSection("结构化字段", fields, true));
  lines.push(...renderSection("证据补充", evidence, true));
  return lines.join("\n").trim();
}

function writeNormalizedMarkdownDocument({
  outputRoot,
  title,
  sourceType,
  connectorId,
  originPath,
  originChecksum,
  importedAt,
  tags = [],
  frontmatter = {},
  markdownBody,
  sourceKey,
  usedNames = new Set()
}) {
  const { vaultRoot, notesRoot } = ensureVaultRoots(outputRoot);
  const markdownFileName = allocateMarkdownFileName(title, sourceKey, usedNames);
  const markdownPath = path.join(notesRoot, markdownFileName);
  const frontmatterBlock = buildExternalConnectorFrontmatter({
    title,
    sourceType,
    connectorId,
    originalPath: originPath,
    originalChecksum: originChecksum,
    importedAt,
    outputMarkdownPath: markdownPath,
    tags,
    frontmatter
  });
  fs.writeFileSync(markdownPath, `${frontmatterBlock}\n${String(markdownBody || "").trim()}\n`, "utf8");
  return {
    vaultRoot,
    markdownPath
  };
}

function buildConnectorOutput({
  connectorId,
  connectorType,
  generatedAt,
  input,
  vaultRoot,
  generatedMarkdownFiles,
  neutralKnowledgeObjects,
  outputMetadata = {}
}) {
  return {
    schemaVersion: "tad_os_dkb_external_connector_output_v1",
    connectorId,
    connectorType,
    connectorOutputType: "vault_markdown",
    lifecycle: "build_time",
    generatedAt,
    input,
    output: {
      vaultRoot,
      generatedMarkdownFiles,
      ...outputMetadata
    },
    neutralKnowledgeObjects
  };
}

module.exports = {
  sha256,
  stableStringify,
  ensureVaultRoots,
  renderStructuredMarkdown,
  writeNormalizedMarkdownDocument,
  buildConnectorOutput
};
