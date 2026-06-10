"use strict";

const { sha256, normalizeTags } = require("./markdown-frontmatter");

const DEFAULT_MAX_CHARS = 800;
const DEFAULT_MIN_CHARS = 180;

function stripMarkdownSyntax(value) {
  return String(value || "")
    .replace(/```[\s\S]*?```/gu, (match) => match.replace(/```/gu, ""))
    .replace(/!\[([^\]]*)\]\([^)]+\)/gu, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/gu, "$1（$2）")
    .replace(/^#{1,6}\s+/gmu, "")
    .replace(/[*_`~>]/gu, "")
    .replace(/<!--[\s\S]*?-->/gu, "")
    .replace(/\r\n/gu, "\n")
    .replace(/[ \t]+\n/gu, "\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

function splitIntoSections(document) {
  const lines = String(document.rawText || "").split(/\r?\n/u);
  const sections = [];
  let currentPath = [document.title].filter(Boolean);
  let buffer = [];

  function flush() {
    const text = buffer.join("\n").trim();
    if (text) {
      sections.push({
        titlePath: currentPath.length ? currentPath.slice() : [document.title],
        markdown: text
      });
    }
    buffer = [];
  }

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/u);
    if (headingMatch) {
      flush();
      const depth = headingMatch[1].length;
      const title = headingMatch[2].trim();
      currentPath = currentPath.slice(0, Math.max(1, depth - 1));
      currentPath[depth - 1] = title;
      currentPath = currentPath.filter(Boolean);
      continue;
    }

    buffer.push(line);
  }

  flush();
  if (sections.length === 0 && String(document.rawText || "").trim()) {
    sections.push({
      titlePath: [document.title],
      markdown: document.rawText
    });
  }

  return sections;
}

function splitLongText(text, maxChars) {
  const source = String(text || "").trim();
  if (source.length <= maxChars) {
    return [source];
  }

  const sentences = source
    .split(/(?<=[。！？!?；;])\s*/u)
    .map((item) => item.trim())
    .filter(Boolean);
  const chunks = [];
  let current = "";

  for (const sentence of sentences.length ? sentences : [source]) {
    if (!current) {
      current = sentence;
      continue;
    }
    if ((current + sentence).length > maxChars) {
      chunks.push(current);
      current = sentence;
    } else {
      current = `${current}${sentence}`;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks.flatMap((chunk) => {
    if (chunk.length <= maxChars) {
      return [chunk];
    }

    const parts = [];
    for (let start = 0; start < chunk.length; start += maxChars) {
      parts.push(chunk.slice(start, start + maxChars));
    }
    return parts;
  });
}

function inferChunkType(text, document) {
  const explicit = document.frontmatter?.chunkType || document.frontmatter?.knowledgeType;
  if (explicit) {
    return String(explicit);
  }

  const source = String(text || "");
  if (/不得|禁止|不允许|must not|禁止项|红线/iu.test(source)) {
    return "restriction";
  }
  if (/规则|要求|应当|必须|required|policy/iu.test(source)) {
    return "rule";
  }
  if (/示例|案例|example|样例/iu.test(source)) {
    return "example";
  }
  if (/流程|步骤|process|procedure/iu.test(source)) {
    return "process";
  }
  if (/定义|术语|glossary|definition/iu.test(source)) {
    return "glossary";
  }
  return "knowledge";
}

function buildChunksForSection(document, section, options, startIndex) {
  const maxChars = Number(options.maxChars || DEFAULT_MAX_CHARS);
  const minChars = Number(options.minChars || DEFAULT_MIN_CHARS);
  const paragraphs = stripMarkdownSyntax(section.markdown)
    .split(/\n\s*\n/u)
    .map((item) => item.trim())
    .filter(Boolean)
    .flatMap((item) => splitLongText(item, maxChars));
  const chunks = [];
  let current = "";

  function flush() {
    const text = current.trim();
    if (!text) {
      current = "";
      return;
    }

    const chunkIndex = startIndex + chunks.length;
    chunks.push({
      schemaVersion: "tad_os_dkb_knowledge_chunk_v1",
      chunkId: `chk_${sha256(`${document.sourceId}:${chunkIndex}:${text}`).slice(0, 20)}`,
      sourceId: document.sourceId,
      title: document.title,
      titlePath: section.titlePath,
      text,
      summary: text.length > 140 ? `${text.slice(0, 140)}…` : text,
      tags: normalizeTags([document.tags || []]),
      chunkType: inferChunkType(text, document),
      authorityLevel: document.authorityLevel,
      sourceRef: {
        sourceId: document.sourceId,
        originPath: document.originPath,
        relativePath: document.relativePath,
        titlePath: section.titlePath
      },
      metadata: {
        ...(document.metadata || {}),
        sourceType: document.sourceType
      }
    });
    current = "";
  }

  for (const paragraph of paragraphs) {
    if (!current) {
      current = paragraph;
      continue;
    }

    if ((current.length + paragraph.length + 2) > maxChars && current.length >= minChars) {
      flush();
      current = paragraph;
    } else {
      current = `${current}\n\n${paragraph}`;
    }
  }

  flush();
  return chunks;
}

function buildKnowledgeChunks({
  documents,
  chunkStrategy = {}
}) {
  const chunks = [];
  for (const document of Array.isArray(documents) ? documents : []) {
    const sections = splitIntoSections(document);
    for (const section of sections) {
      chunks.push(...buildChunksForSection(document, section, chunkStrategy, chunks.length));
    }
  }
  return chunks;
}

module.exports = {
  buildKnowledgeChunks,
  splitIntoSections,
  stripMarkdownSyntax
};
