"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PDFParse } = require("pdf-parse");

const {
  sha256File,
  sanitizeName,
  buildExternalConnectorFrontmatter
} = require("./external-markdown-utils");

function splitPdfTextIntoParagraphs(text) {
  const normalized = String(text || "")
    .replace(/\r\n/gu, "\n")
    .replace(/[ \t]+\n/gu, "\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();

  if (!normalized) {
    return [];
  }

  return normalized
    .split(/\n\s*\n/gu)
    .map((item) => item.replace(/\s+/gu, " ").trim())
    .filter(Boolean);
}

async function extractPdfText(inputPath) {
  const buffer = fs.readFileSync(inputPath);
  const parser = new PDFParse({ data: buffer });
  try {
    const payload = await parser.getText();
    return splitPdfTextIntoParagraphs(payload.text || "");
  } finally {
    await parser.destroy();
  }
}

function paragraphsToMarkdown(title, paragraphs) {
  const lines = [`# ${title}`];
  for (const paragraph of paragraphs) {
    lines.push("", paragraph);
  }
  return lines.join("\n").trim();
}

async function importPdfIntoVaultMarkdown({
  inputPath,
  outputRoot,
  connectorId = "pdf_v1",
  options = {}
}) {
  const resolvedInputPath = path.resolve(inputPath);
  if (!fs.existsSync(resolvedInputPath) || !fs.statSync(resolvedInputPath).isFile()) {
    throw new Error(`pdf 输入文件不存在：${resolvedInputPath}`);
  }
  if (!resolvedInputPath.toLowerCase().endsWith(".pdf")) {
    throw new Error(`pdf connector 只接受 .pdf 文件：${resolvedInputPath}`);
  }

  const paragraphs = await extractPdfText(resolvedInputPath);
  if (paragraphs.length === 0) {
    throw new Error(`pdf 未提取到可用文本：${resolvedInputPath}`);
  }

  const title = String(options.frontmatter?.title || options.title || path.basename(resolvedInputPath, ".pdf")).trim() || "document";
  const originalChecksum = sha256File(resolvedInputPath);
  const importedAt = new Date().toISOString();
  const vaultRoot = path.join(path.resolve(outputRoot || os.tmpdir()), "imported-vault");
  const notesRoot = path.join(vaultRoot, "notes");
  fs.mkdirSync(notesRoot, { recursive: true });

  const markdownFileName = String(options.markdownFileName || `${sanitizeName(title)}.md`).trim() || `${sanitizeName(title)}.md`;
  const markdownPath = path.join(notesRoot, markdownFileName);
  const frontmatter = buildExternalConnectorFrontmatter({
    title,
    sourceType: "pdf",
    connectorId,
    originalPath: resolvedInputPath,
    originalChecksum,
    importedAt,
    outputMarkdownPath: markdownPath,
    tags: ["external", "pdf", "imported"],
    frontmatter: options.frontmatter || {}
  });
  const markdownBody = paragraphsToMarkdown(title, paragraphs);
  const markdownText = `${frontmatter}\n${markdownBody}\n`;
  fs.writeFileSync(markdownPath, markdownText, "utf8");

  return {
    schemaVersion: "tad_os_dkb_external_connector_output_v1",
    connectorId,
    connectorType: "pdf",
    connectorOutputType: "vault_markdown",
    lifecycle: "build_time",
    generatedAt: importedAt,
    input: {
      path: resolvedInputPath,
      sourceType: "pdf",
      checksum: originalChecksum
    },
    output: {
      vaultRoot,
      generatedMarkdownFiles: [markdownPath]
    },
    neutralKnowledgeObjects: [
      {
        sourceType: "pdf",
        originPath: resolvedInputPath,
        originChecksum: originalChecksum,
        importedAt,
        markdownPath
      }
    ]
  };
}

module.exports = {
  importPdfIntoVaultMarkdown,
  extractPdfText,
  splitPdfTextIntoParagraphs
};
