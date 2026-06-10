"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

function sha256(value) {
  return crypto.createHash("sha256").update(String(value || "")).digest("hex");
}

function sanitizeName(value) {
  return String(value || "webpage")
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .toLowerCase() || "webpage";
}

function escapeYaml(value) {
  return `"${String(value || "").replace(/\\/gu, "\\\\").replace(/"/gu, '\\"')}"`;
}

function escapeYamlArray(values) {
  return `[${(values || []).map((item) => escapeYaml(item)).join(", ")}]`;
}

function decodeHtmlEntities(value) {
  return String(value || "")
    .replace(/&nbsp;/gu, " ")
    .replace(/&amp;/gu, "&")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&#39;/gu, "'")
    .replace(/&#x27;/giu, "'")
    .replace(/&#x2f;/giu, "/")
    .replace(/&#(\d+);/gu, (_match, codePoint) => String.fromCodePoint(Number(codePoint)))
    .replace(/&#x([0-9a-f]+);/giu, (_match, codePoint) => String.fromCodePoint(parseInt(codePoint, 16)));
}

function stripHtmlToText(html) {
  const normalized = String(html || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/giu, " ")
    .replace(/<!--[\s\S]*?-->/gu, " ")
    .replace(/<(article|main|section|div|p|li|h1|h2|h3|h4|h5|h6|blockquote|tr)\b[^>]*>/giu, "\n")
    .replace(/<(br|\/p|\/li|\/div|\/section|\/article|\/main|\/h1|\/h2|\/h3|\/h4|\/h5|\/h6|\/blockquote|\/tr)\b[^>]*>/giu, "\n")
    .replace(/<[^>]+>/gu, " ");
  return decodeHtmlEntities(normalized)
    .split(/\n+/u)
    .map((item) => item.replace(/\s+/gu, " ").trim())
    .filter(Boolean);
}

function extractTitle(html, url) {
  const titleMatch = String(html || "").match(/<title\b[^>]*>([\s\S]*?)<\/title>/iu);
  if (titleMatch) {
    const title = decodeHtmlEntities(titleMatch[1]).replace(/\s+/gu, " ").trim();
    if (title) {
      return title;
    }
  }

  try {
    const parsed = new URL(url);
    return parsed.hostname;
  } catch {
    return "webpage";
  }
}

function buildFrontmatter({
  title,
  sourceUrl,
  checksum,
  fetchedAt,
  connectorId,
  outputMarkdownPath
}) {
  return [
    "---",
    `title: ${escapeYaml(title)}`,
    "sourceType: webpage",
    `connectorType: ${escapeYaml(connectorId)}`,
    `sourceUrl: ${escapeYaml(sourceUrl)}`,
    `originPath: ${escapeYaml(sourceUrl)}`,
    `originRef: ${escapeYaml(sourceUrl)}`,
    `originChecksum: ${escapeYaml(checksum)}`,
    `fetchedAt: ${escapeYaml(fetchedAt)}`,
    `importedAt: ${escapeYaml(fetchedAt)}`,
    `vaultPath: ${escapeYaml(outputMarkdownPath)}`,
    `tags: ${escapeYamlArray(["external", "webpage", "imported"])}`,
    "---"
  ].join("\n");
}

async function fetchWebpage(url, fetchFn) {
  const response = await fetchFn(url, {
    method: "GET",
    headers: {
      "User-Agent": "tad-os-dkb-webpage-connector/0.1"
    }
  });
  const html = await response.text();
  if (!response.ok) {
    throw new Error(`网页抓取失败 ${response.status}：${url}`);
  }
  return html;
}

function urlsFromInput(inputPath, options = {}) {
  const explicitUrls = Array.isArray(options.urls) ? options.urls : null;
  if (explicitUrls && explicitUrls.length > 0) {
    return explicitUrls.map((item) => String(item || "").trim()).filter(Boolean);
  }
  if (Array.isArray(inputPath)) {
    return inputPath.map((item) => String(item || "").trim()).filter(Boolean);
  }
  if (typeof inputPath === "string" && inputPath.trim()) {
    return [inputPath.trim()];
  }
  return [];
}

async function importWebpagesIntoVaultMarkdown({
  inputPath,
  outputRoot,
  connectorId = "webpage_v1",
  options = {},
  fetchFn = globalThis.fetch
}) {
  const urls = urlsFromInput(inputPath, options);
  if (urls.length === 0) {
    throw new Error("webpage connector 需要至少一个 URL。");
  }
  if (typeof fetchFn !== "function") {
    throw new Error("当前运行环境缺少 fetch，无法抓取网页。");
  }

  const vaultRoot = path.join(path.resolve(outputRoot || os.tmpdir()), "imported-vault");
  const notesRoot = path.join(vaultRoot, "notes");
  fs.mkdirSync(notesRoot, { recursive: true });

  const generatedMarkdownFiles = [];
  const neutralKnowledgeObjects = [];

  for (let index = 0; index < urls.length; index += 1) {
    const url = urls[index];
    const html = await fetchWebpage(url, fetchFn);
    const checksum = sha256(html);
    const fetchedAt = new Date().toISOString();
    const title = extractTitle(html, url);
    const paragraphs = stripHtmlToText(html);
    const markdownFileName = `${String(index + 1).padStart(2, "0")}_${sanitizeName(title)}.md`;
    const markdownPath = path.join(notesRoot, markdownFileName);
    const frontmatter = buildFrontmatter({
      title,
      sourceUrl: url,
      checksum,
      fetchedAt,
      connectorId,
      outputMarkdownPath: markdownPath
    });
    const markdownBody = [`# ${title}`, "", ...paragraphs].join("\n").trim();
    fs.writeFileSync(markdownPath, `${frontmatter}\n${markdownBody}\n`, "utf8");
    generatedMarkdownFiles.push(markdownPath);
    neutralKnowledgeObjects.push({
      sourceType: "webpage",
      sourceUrl: url,
      originPath: url,
      originRef: url,
      originChecksum: checksum,
      fetchedAt,
      markdownPath
    });
  }

  return {
    schemaVersion: "tad_os_dkb_external_connector_output_v1",
    connectorId,
    connectorType: "webpage",
    connectorOutputType: "vault_markdown",
    lifecycle: "build_time",
    generatedAt: new Date().toISOString(),
    input: {
      path: urls.length === 1 ? urls[0] : urls,
      sourceType: "webpage",
      checksum: sha256(urls.join("\n"))
    },
    output: {
      vaultRoot,
      generatedMarkdownFiles
    },
    neutralKnowledgeObjects
  };
}

module.exports = {
  importWebpagesIntoVaultMarkdown,
  decodeHtmlEntities,
  stripHtmlToText,
  extractTitle
};
