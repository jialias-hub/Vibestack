"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { parseMarkdownDocument } = require("../normalization/markdown-frontmatter");

const DEFAULT_IGNORED_DIRS = new Set([
  ".git",
  ".obsidian",
  "node_modules",
  ".trash",
  ".DS_Store"
]);

function listMarkdownFiles(sourceRoot, options = {}) {
  const root = path.resolve(sourceRoot);
  const ignoredDirs = new Set([
    ...DEFAULT_IGNORED_DIRS,
    ...(Array.isArray(options.ignoredDirs) ? options.ignoredDirs : [])
  ]);
  const files = [];

  function walk(directoryPath) {
    const entries = fs.readdirSync(directoryPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!ignoredDirs.has(entry.name)) {
          walk(path.join(directoryPath, entry.name));
        }
        continue;
      }

      if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        files.push(path.join(directoryPath, entry.name));
      }
    }
  }

  walk(root);
  return files.sort();
}

function ingestObsidianMarkdownDirectory({
  sourceRoot,
  sourceType = "note",
  authorityLevel = "C",
  tags = [],
  scopeMetadata = {},
  ignoredDirs = [],
  now = () => new Date()
}) {
  if (!sourceRoot || typeof sourceRoot !== "string") {
    throw new Error("sourceRoot 必须是非空字符串。");
  }

  const root = path.resolve(sourceRoot);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`sourceRoot 不存在或不是目录：${root}`);
  }

  const ingestedAt = now().toISOString();
  return listMarkdownFiles(root, { ignoredDirs }).map((filePath) => {
    const content = fs.readFileSync(filePath, "utf8");
    return parseMarkdownDocument({
      filePath,
      relativePath: path.relative(root, filePath),
      content,
      defaults: {
        sourceType,
        authorityLevel,
        tags,
        scopeMetadata,
        ingestedAt
      }
    });
  });
}

module.exports = {
  DEFAULT_IGNORED_DIRS,
  ingestObsidianMarkdownDirectory,
  listMarkdownFiles
};
