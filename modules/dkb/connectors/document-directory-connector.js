"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

const { importDocxIntoVaultMarkdown } = require("./docx-connector");
const { importPdfIntoVaultMarkdown } = require("./pdf-connector");
const { DEFAULT_IGNORED_DIRS } = require("./obsidian-markdown-connector");

const DIRECTORY_SCOPE_MANIFEST_FILE_NAME = "tad.source-scope.json";
const SUPPORTED_EXTENSIONS = new Set([".docx", ".pdf"]);
const CANDIDATE_DOCUMENT_EXTENSIONS = new Set([
  ".doc",
  ".docx",
  ".pdf"
]);

function sanitizeName(value) {
  return String(value || "document")
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .toLowerCase() || "document";
}

function inspectDocumentDirectory(sourceRoot, options = {}) {
  const root = path.resolve(sourceRoot);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`文档目录不存在或不是目录：${root}`);
  }

  const ignoredDirs = new Set([
    ...DEFAULT_IGNORED_DIRS,
    ...(Array.isArray(options.ignoredDirs) ? options.ignoredDirs : [])
  ]);
  const supportedFiles = [];
  const unsupportedFiles = [];
  const markdownFiles = [];

  function walk(directoryPath) {
    const entries = fs.readdirSync(directoryPath, { withFileTypes: true });
    for (const entry of entries) {
      const entryPath = path.join(directoryPath, entry.name);
      if (entry.isDirectory()) {
        if (!ignoredDirs.has(entry.name)) {
          walk(entryPath);
        }
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const extension = path.extname(entry.name).toLowerCase();
      const relativePath = path.relative(root, entryPath);
      if (extension === ".md") {
        markdownFiles.push({
          path: entryPath,
          relativePath,
          extension
        });
        continue;
      }

      if (!CANDIDATE_DOCUMENT_EXTENSIONS.has(extension)) {
        continue;
      }

      const descriptor = {
        path: entryPath,
        relativePath,
        extension
      };
      if (SUPPORTED_EXTENSIONS.has(extension)) {
        supportedFiles.push(descriptor);
        continue;
      }

      unsupportedFiles.push({
        ...descriptor,
        reason: `当前目录 connector 暂不支持 ${extension} 导入。`
      });
    }
  }

  walk(root);
  supportedFiles.sort((left, right) => left.path.localeCompare(right.path));
  unsupportedFiles.sort((left, right) => left.path.localeCompare(right.path));
  markdownFiles.sort((left, right) => left.path.localeCompare(right.path));

  return {
    root,
    supportedFiles,
    unsupportedFiles,
    markdownFiles,
    hasAutoImportableDocuments: supportedFiles.length > 0
  };
}

function createMarkdownFileName(relativePath, usedNames = new Set()) {
  const extension = path.extname(relativePath);
  const stem = extension ? relativePath.slice(0, -extension.length) : relativePath;
  const safeStem = sanitizeName(stem);
  const suffix = crypto.createHash("sha1").update(relativePath).digest("hex").slice(0, 8);
  let candidate = `${safeStem}_${suffix}.md`;
  let counter = 2;
  while (usedNames.has(candidate)) {
    candidate = `${safeStem}_${suffix}_${counter}.md`;
    counter += 1;
  }
  usedNames.add(candidate);
  return candidate;
}

function computeDirectoryChecksum(neutralKnowledgeObjects) {
  const hash = crypto.createHash("sha256");
  for (const item of [...neutralKnowledgeObjects].sort((left, right) => left.originPath.localeCompare(right.originPath))) {
    hash.update(`${item.originPath}\t${item.originChecksum}\n`, "utf8");
  }
  return hash.digest("hex");
}

function normalizeManifestDocumentMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (!key || !item || typeof item !== "object" || Array.isArray(item)) {
      continue;
    }
    result[key.replace(/\\/gu, "/")] = { ...item };
  }
  return result;
}

function loadDirectoryScopeManifest(inputRoot, explicitManifestPath = null) {
  const manifestPath = explicitManifestPath
    ? path.resolve(explicitManifestPath)
    : path.join(inputRoot, DIRECTORY_SCOPE_MANIFEST_FILE_NAME);

  if (!fs.existsSync(manifestPath)) {
    return null;
  }

  const payload = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error(`目录 scope manifest 必须是对象：${manifestPath}`);
  }

  return {
    manifestPath,
    defaults: payload.defaults && typeof payload.defaults === "object" && !Array.isArray(payload.defaults)
      ? { ...payload.defaults }
      : {},
    documents: normalizeManifestDocumentMap(payload.documents)
  };
}

function buildDocumentImportOptions(file, manifest, usedNames, options = {}) {
  const relativePathKey = file.relativePath.replace(/\\/gu, "/");
  const manifestFrontmatter = {
    ...(manifest?.defaults || {}),
    ...(manifest?.documents?.[relativePathKey] || {})
  };

  return {
    ...(options || {}),
    title: manifestFrontmatter.title || path.basename(file.path, file.extension),
    markdownFileName: createMarkdownFileName(file.relativePath, usedNames),
    frontmatter: manifestFrontmatter
  };
}

async function importDocumentDirectoryIntoVaultMarkdown({
  inputPath,
  outputRoot,
  connectorId = "document_directory_v1",
  options = {}
}) {
  const resolvedInputPath = path.resolve(inputPath);
  const resolvedOutputRoot = path.resolve(outputRoot || fs.mkdtempSync(path.join(os.tmpdir(), "tad-os-dkb-docdir-")));
  const inspection = inspectDocumentDirectory(resolvedInputPath, options);
  if (inspection.supportedFiles.length === 0) {
    throw new Error(`目录中未找到可导入的文档：${resolvedInputPath}`);
  }

  const manifest = loadDirectoryScopeManifest(
    resolvedInputPath,
    typeof options.scopeManifestPath === "string" ? options.scopeManifestPath : null
  );
  const usedNames = new Set();
  const importedArtifacts = [];
  const skippedFiles = [...inspection.unsupportedFiles];
  for (const file of inspection.supportedFiles) {
    const importOptions = buildDocumentImportOptions(file, manifest, usedNames, options.docxOptions || {});
    let result = null;
    if (file.extension === ".docx") {
      result = importDocxIntoVaultMarkdown({
        inputPath: file.path,
        outputRoot: resolvedOutputRoot,
        connectorId,
        options: importOptions
      });
    } else if (file.extension === ".pdf") {
      try {
        result = await importPdfIntoVaultMarkdown({
          inputPath: file.path,
          outputRoot: resolvedOutputRoot,
          connectorId,
          options: buildDocumentImportOptions(file, manifest, usedNames, options.pdfOptions || {})
        });
      } catch (error) {
        skippedFiles.push({
          ...file,
          reason: error.message
        });
        continue;
      }
    }

    importedArtifacts.push({
      file,
      result
    });
  }

  const generatedAt = new Date().toISOString();
  const generatedMarkdownFiles = [];
  const neutralKnowledgeObjects = [];
  for (const item of importedArtifacts) {
    for (const markdownPath of item.result.output.generatedMarkdownFiles || []) {
      if (!generatedMarkdownFiles.includes(markdownPath)) {
        generatedMarkdownFiles.push(markdownPath);
      }
    }
    for (const knowledgeObject of item.result.neutralKnowledgeObjects || []) {
      neutralKnowledgeObjects.push({
        ...knowledgeObject,
        originRef: item.file.relativePath
      });
    }
  }

  const vaultRoot = importedArtifacts[0]?.result.output.vaultRoot
    || path.join(resolvedOutputRoot, "imported-vault");

  return {
    schemaVersion: "tad_os_dkb_external_connector_output_v1",
    connectorId,
    connectorType: "document_directory",
    connectorOutputType: "vault_markdown",
    lifecycle: "build_time",
    generatedAt,
    input: {
      path: resolvedInputPath,
      sourceType: "document_directory",
      checksum: computeDirectoryChecksum(neutralKnowledgeObjects),
      fileSummary: {
        importedCount: importedArtifacts.length,
        unsupportedCount: skippedFiles.length,
        markdownCount: inspection.markdownFiles.length
      }
    },
    output: {
      vaultRoot,
      generatedMarkdownFiles,
      importedFileCount: importedArtifacts.length,
      skippedFiles: skippedFiles.map((file) => ({
        path: file.path,
        relativePath: file.relativePath,
        extension: file.extension,
        reason: file.reason
      }))
    },
    manifest: manifest
      ? {
        path: manifest.manifestPath,
        defaultFieldCount: Object.keys(manifest.defaults).length,
        documentOverrideCount: Object.keys(manifest.documents).length
      }
      : null,
    neutralKnowledgeObjects
  };
}

module.exports = {
  inspectDocumentDirectory,
  loadDirectoryScopeManifest,
  importDocumentDirectoryIntoVaultMarkdown
};
