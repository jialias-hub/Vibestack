const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { createKeplerDkbAgent } = require("../modules/dkb");
const {
  SOURCE_REGISTRY_FILE_NAME,
  EVIDENCE_REGISTRY_FILE_NAME
} = require("../modules/dkb/registry/persistence");

function createFakeEmbeddingClient() {
  return {
    provider: "fake-test",
    model: "fake-dkb-embedding-v1",
    apiUrlSummary: "https://example.test/embeddings",
    batchSize: 8,
    async embedTexts(texts) {
      return {
        model: this.model,
        vectors: (Array.isArray(texts) ? texts : [texts]).map((text) => {
          const source = String(text || "");
          return [
            Number(source.includes("规则")) + Number(source.includes("PDE")) + Number(source.includes("来源")),
            Number(source.includes("版本")) + Number(source.includes("变更")) + Number(source.includes("历史")),
            Number(source.includes("证据")) + Number(source.includes("追溯")) + Number(source.includes("registry")),
            Number(source.includes("工作台")) + Number(source.includes("契约")) + Number(source.includes("pack"))
          ];
        })
      };
    }
  };
}

function writeVaultNote(vaultRoot, bodyText) {
  const noteDir = path.join(vaultRoot, "notes");
  fs.mkdirSync(noteDir, { recursive: true });
  fs.writeFileSync(path.join(noteDir, "policy.md"), `---
title: 持久化测试来源
sourceType: markdown
originPath: /source/markdown/policy.md
originRef: knowledge://markdown/persistence-policy
connectorType: native_markdown
---
# 持久化测试来源
${bodyText}
`, "utf8");
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

test("task050b registry 持久化应支持跨批次版本识别与证据追溯", async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-registry-persistence-"));
  const vaultRoot = path.join(tempRoot, "vault");
  const registryRoot = path.join(tempRoot, "registry");
  const packCandidate = {
    packId: "registry-pack",
    packName: "Registry Pack"
  };
  const query = "规则 PDE 来源 证据";

  writeVaultNote(vaultRoot, "版本 A。用于第一次导入，保留来源和证据追溯。");

  const firstAgent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient(),
    now: () => new Date("2026-04-22T08:00:00.000Z")
  });
  const firstRun = await firstAgent.runBuildTimeKnowledgeChain({
    sourceRoot: vaultRoot,
    registryRoot,
    query,
    packCandidate
  });

  assert.equal(firstRun.registryRoot, path.resolve(registryRoot));
  assert.equal(firstRun.sourceRegistry.batchCount, 1);
  assert.equal(firstRun.sourceRegistry.entryCount, 1);
  assert.equal(firstRun.evidenceRegistry.batchCount, 1);
  assert.equal(firstRun.sourceRegistry.entries[0].versionStatus, "first_version");

  const sourceRegistryPath = path.join(registryRoot, SOURCE_REGISTRY_FILE_NAME);
  const evidenceRegistryPath = path.join(registryRoot, EVIDENCE_REGISTRY_FILE_NAME);
  assert.equal(fs.existsSync(sourceRegistryPath), true);
  assert.equal(fs.existsSync(evidenceRegistryPath), true);

  const secondAgent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient(),
    now: () => new Date("2026-04-22T09:00:00.000Z")
  });
  const secondRun = await secondAgent.runBuildTimeKnowledgeChain({
    sourceRoot: vaultRoot,
    registryRoot,
    query,
    packCandidate
  });

  assert.equal(secondRun.sourceRegistry.batchCount, 2);
  assert.equal(secondRun.sourceRegistry.entryCount, 2);
  assert.equal(secondRun.sourceRegistry.entries[1].versionStatus, "same_version");
  assert.equal(secondRun.sourceRegistry.importBatches[1].sameVersionSourceIds.length, 1);

  writeVaultNote(vaultRoot, "版本 B。正文已经变更，用于验证新版本链与历史复用。");

  const thirdAgent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient(),
    now: () => new Date("2026-04-22T10:00:00.000Z")
  });
  const thirdRun = await thirdAgent.runBuildTimeKnowledgeChain({
    sourceRoot: vaultRoot,
    registryRoot,
    query,
    packCandidate
  });

  const originRef = "knowledge://markdown/persistence-policy";
  assert.equal(thirdRun.sourceRegistry.batchCount, 3);
  assert.equal(thirdRun.sourceRegistry.entryCount, 3);
  assert.equal(thirdRun.sourceRegistry.entries[2].versionStatus, "new_version");
  assert.equal(thirdRun.sourceRegistry.versionChains[originRef].length, 2);
  assert.equal(thirdRun.sourceRegistry.latestByOriginRef[originRef].versionCount, 2);
  assert.equal(thirdRun.sourceRegistry.importBatches[2].newVersionKeys.length, 1);

  const fourthAgent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient(),
    now: () => new Date("2026-04-22T11:00:00.000Z")
  });
  const fourthRun = await fourthAgent.runBuildTimeKnowledgeChain({
    sourceRoot: vaultRoot,
    registryRoot,
    query,
    packCandidate
  });

  const persistedSourceRegistry = readJson(sourceRegistryPath);
  const persistedEvidenceRegistry = readJson(evidenceRegistryPath);
  const latestSourceRef = fourthRun.retrievalResult.results[0].sourceRegistryRef;
  const contractSourceRef = fourthRun.pdeInputContract.sourceDocuments[0].sourceRegistryRef;

  assert.equal(fourthRun.sourceRegistry.batchCount, 4);
  assert.equal(fourthRun.sourceRegistry.entryCount, 4);
  assert.equal(fourthRun.sourceRegistry.entries[3].versionStatus, "same_version");
  assert.equal(fourthRun.sourceRegistry.versionChains[originRef].length, 2);
  assert.equal(persistedSourceRegistry.batchCount, 4);
  assert.equal(persistedSourceRegistry.importBatches.length, 4);
  assert.equal(persistedSourceRegistry.latestByOriginRef[originRef].versionCount, 2);
  assert.equal(persistedEvidenceRegistry.batchCount, 4);
  assert.ok(persistedEvidenceRegistry.entries.length >= 1);
  assert.equal(latestSourceRef.originRef, originRef);
  assert.equal(contractSourceRef.originRef, originRef);
  assert.equal(fourthRun.pdeInputContract.evidenceRegistry.batchCount, 4);
  assert.ok(fourthRun.pdeInputContract.workbenchViews.evidence_trace_view[0].sourceRegistryRef);
});
