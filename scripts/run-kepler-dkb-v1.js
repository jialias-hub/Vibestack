"use strict";

const path = require("node:path");

const { createKeplerDkbAgent } = require("../modules/dkb");

function readArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0) {
    return null;
  }
  return process.argv[index + 1] || null;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

function isHttpUrl(value) {
  return /^https?:\/\//iu.test(String(value || "").trim());
}

async function main() {
  const sourceRoot = readArg("--source-root");
  const connector = readArg("--connector");
  const query = readArg("--query");
  const outputDir = readArg("--output-dir");
  const registryRoot = readArg("--registry-root");
  const packId = readArg("--pack-id");
  const packName = readArg("--pack-name");
  const domain = readArg("--domain");
  const useEmbedding = hasFlag("--use-embedding");

  if (!sourceRoot) {
    throw new Error("请通过 --source-root 提供 Obsidian 或 Markdown 目录。");
  }

  const agent = createKeplerDkbAgent();
  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: isHttpUrl(sourceRoot) ? sourceRoot : path.resolve(sourceRoot),
    connector: connector
      ? {
          connectorId: `${connector}_v1`,
          connectorType: connector
        }
      : null,
    sourceOptions: {
      sourceType: "note"
    },
    chunkStrategy: {
      maxChars: 700,
      minChars: 160
    },
    embedding: {
      enabled: useEmbedding
    },
    query,
    topK: 6,
    registryRoot: registryRoot ? path.resolve(registryRoot) : null,
    packCandidate: packId || packName
      ? {
          packId: packId || "pack_candidate",
          packName: packName || packId || "pack_candidate",
          domain: domain || "generic"
        }
      : null,
    outputDir: outputDir ? path.resolve(outputDir) : null
  });

  process.stdout.write(`${JSON.stringify({
    agent: result.agent,
    boundaryAnswers: result.boundaryAnswers,
    connectorOutput: result.connectorOutput || null,
    batchId: result.batchId,
    registryRoot: result.registryRoot,
    documentCount: result.documents.length,
    chunkCount: result.chunks.length,
    indexModes: result.index.modes,
    retrievalCount: result.retrievalResult?.resultCount || 0,
    outputDir: outputDir ? path.resolve(outputDir) : null
  }, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
