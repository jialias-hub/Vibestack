"use strict";

const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const {
  sha256File,
  sanitizeName,
  buildExternalConnectorFrontmatter
} = require("./external-markdown-utils");

function resolvePythonBin() {
  const candidates = [
    process.env.DKB_CONNECTOR_PYTHON_BIN,
    process.env.WORKSPACE_PYTHON_BIN,
    process.env.CODEX_WORKSPACE_PYTHON,
    "python3",
    "python"
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ["-c", "print('ok')"], {
        stdio: ["ignore", "ignore", "ignore"]
      });
      return candidate;
    } catch (_error) {
      continue;
    }
  }

  throw new Error("未找到可用的 Python 解释器，无法解析 docx。");
}

function extractDocxText(inputPath) {
  const pythonBin = resolvePythonBin();
  const script = `
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

docx_path = sys.argv[1]
ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}

with zipfile.ZipFile(docx_path, "r") as archive:
    document_xml = archive.read("word/document.xml")

root = ET.fromstring(document_xml)
paragraphs = []
for paragraph in root.findall(".//w:p", ns):
    texts = []
    for node in paragraph.findall(".//w:t", ns):
        if node.text:
            texts.append(node.text)
    merged = "".join(texts).strip()
    if merged:
        merged = re.sub(r"\\s+", " ", merged)
        paragraphs.append(merged)

print(json.dumps({"paragraphs": paragraphs}, ensure_ascii=False))
`;
  const output = execFileSync(pythonBin, ["-c", script, inputPath], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024
  });
  const payload = JSON.parse(output);
  return Array.isArray(payload.paragraphs) ? payload.paragraphs : [];
}

function paragraphsToMarkdown(title, paragraphs) {
  const lines = [`# ${title}`];
  for (const paragraph of paragraphs) {
    lines.push("", paragraph);
  }
  return lines.join("\n").trim();
}

function importDocxIntoVaultMarkdown({
  inputPath,
  outputRoot,
  connectorId = "docx_v1",
  options = {}
}) {
  const resolvedInputPath = path.resolve(inputPath);
  if (!fs.existsSync(resolvedInputPath) || !fs.statSync(resolvedInputPath).isFile()) {
    throw new Error(`docx 输入文件不存在：${resolvedInputPath}`);
  }
  if (!resolvedInputPath.toLowerCase().endsWith(".docx")) {
    throw new Error(`docx connector 只接受 .docx 文件：${resolvedInputPath}`);
  }

  const paragraphs = extractDocxText(resolvedInputPath);
  const title = String(options.frontmatter?.title || options.title || path.basename(resolvedInputPath, ".docx")).trim() || "document";
  const originalChecksum = sha256File(resolvedInputPath);
  const importedAt = new Date().toISOString();
  const vaultRoot = path.join(path.resolve(outputRoot || os.tmpdir()), "imported-vault");
  const notesRoot = path.join(vaultRoot, "notes");
  fs.mkdirSync(notesRoot, { recursive: true });

  const markdownFileName = String(options.markdownFileName || `${sanitizeName(title)}.md`).trim() || `${sanitizeName(title)}.md`;
  const markdownPath = path.join(notesRoot, markdownFileName);
  const frontmatter = buildExternalConnectorFrontmatter({
    title,
    sourceType: "docx",
    originalPath: resolvedInputPath,
    originalChecksum,
    importedAt,
    connectorId,
    outputMarkdownPath: markdownPath,
    tags: ["external", "docx", "imported"],
    frontmatter: options.frontmatter || {}
  });
  const markdownBody = paragraphsToMarkdown(title, paragraphs);
  const markdownText = `${frontmatter}\n${markdownBody}\n`;
  fs.writeFileSync(markdownPath, markdownText, "utf8");

  return {
    schemaVersion: "tad_os_dkb_external_connector_output_v1",
    connectorId,
    connectorType: "docx",
    connectorOutputType: "vault_markdown",
    lifecycle: "build_time",
    generatedAt: importedAt,
    input: {
      path: resolvedInputPath,
      sourceType: "docx",
      checksum: originalChecksum
    },
    output: {
      vaultRoot,
      generatedMarkdownFiles: [markdownPath]
    },
    neutralKnowledgeObjects: [
      {
        sourceType: "docx",
        originPath: resolvedInputPath,
        originChecksum: originalChecksum,
        importedAt,
        markdownPath
      }
    ]
  };
}

module.exports = {
  importDocxIntoVaultMarkdown,
  extractDocxText,
  resolvePythonBin
};
