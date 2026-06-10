const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { execFileSync } = require("node:child_process");

const {
  ingestObsidianMarkdownDirectory,
  buildKnowledgeChunks,
  buildKnowledgeIndex,
  retrieveEvidence,
  draftPdeInputContract,
  buildSourceRegistry
} = require("../modules/dkb");
const { importDocxIntoVaultMarkdown, resolvePythonBin } = require("../modules/dkb/connectors/docx-connector");
const { importWebpagesIntoVaultMarkdown } = require("../modules/dkb/connectors/webpage-connector");
const { createKeplerDkbAgent } = require("../modules/dkb");
const { createApp } = require("../api/server");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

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
            Number(source.includes("合规")) + Number(source.includes("来源")) + Number(source.includes("证据")),
            Number(source.includes("网页")) + Number(source.includes("抓取")) + Number(source.includes("URL")),
            Number(source.includes("docx")) + Number(source.includes("导入")) + Number(source.includes("版本")),
            Number(source.includes("markdown")) + Number(source.includes("规则")) + Number(source.includes("PDE"))
          ];
        })
      };
    }
  };
}

function createMarkdownVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-registry-md-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });
  fs.writeFileSync(path.join(vaultDir, "notes", "source-a.md"), `---
title: Markdown 来源 A
sourceType: markdown
originPath: /source/markdown/a.md
originRef: knowledge://markdown/source-a
connectorType: native_markdown
---
# Markdown 来源 A
这是一条 markdown 规则资料，用于 PDE 输入。`, "utf8");
  return vaultDir;
}

function createLifecycleRankingVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-registry-lifecycle-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });
  const templates = [
    ["reactivated-source.md", "Reactived Source"],
    ["active-source.md", "Active Source"],
    ["missing-source.md", "Missing Source"],
    ["retired-source.md", "Retired Source"]
  ];

  for (const [fileName, title] of templates) {
    fs.writeFileSync(path.join(vaultDir, "notes", fileName), `---
title: ${title}
sourceType: markdown
connectorType: native_markdown
---
# ${title}
这是一条 markdown 规则 来源 PDE 资料，用于同相关度排序测试。`, "utf8");
  }

  return vaultDir;
}

function createMinimalDocx(baseDir, fileName = "registry-sample.docx", bodyText = "docx 导入版本 A，保留来源和版本。") {
  const filePath = path.join(baseDir, fileName);
  const pythonBin = resolvePythonBin();
  const script = `
import sys, zipfile
target = sys.argv[1]
text = sys.argv[2]
document_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Docx 来源</w:t></w:r></w:p>
    <w:p><w:r><w:t>{text}</w:t></w:r></w:p>
    <w:sectPr/>
  </w:body>
</w:document>
"""
content_types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>
"""
rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>
"""
with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as archive:
    archive.writestr("[Content_Types].xml", content_types)
    archive.writestr("_rels/.rels", rels)
    archive.writestr("word/document.xml", document_xml)
`;
  execFileSync(pythonBin, ["-c", script, filePath, bodyText], { stdio: "pipe" });
  return filePath;
}

async function startStaticWebServer() {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><html><head><title>网页来源</title></head><body><main><h1>网页来源</h1><p>网页抓取资料保留来源 URL 和抓取时间。</p></main></body></html>`);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    server,
    origin: `http://${address.address}:${address.port}/page`
  };
}

function invokeJson(server, method, targetPath, payload) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body)
    };
    const response = new EventEmitter();
    response.writeHead = (statusCode, headers) => {
      response.statusCode = statusCode;
      response.headers = headers;
    };
    response.end = (chunk) => {
      const text = chunk ? chunk.toString("utf8") : "";
      resolve({
        statusCode: response.statusCode,
        body: text ? JSON.parse(text) : null
      });
    };
    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

test("task048B Source Registry 应识别混合来源与版本变化", async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-registry-"));
  const markdownVault = createMarkdownVault(tempRoot);
  const markdownDocs = ingestObsidianMarkdownDirectory({ sourceRoot: markdownVault, now: () => new Date("2026-04-22T00:00:00.000Z") });

  const docxPathA = createMinimalDocx(tempRoot, "sample-a.docx", "docx 导入版本 A，保留来源和版本。");
  const docxImportA = importDocxIntoVaultMarkdown({ inputPath: docxPathA, outputRoot: path.join(tempRoot, "docx-a") });
  const docxDocsA = ingestObsidianMarkdownDirectory({ sourceRoot: docxImportA.output.vaultRoot, now: () => new Date("2026-04-22T00:00:00.000Z") });

  const docxImportSame = importDocxIntoVaultMarkdown({ inputPath: docxPathA, outputRoot: path.join(tempRoot, "docx-same") });
  const docxDocsSame = ingestObsidianMarkdownDirectory({ sourceRoot: docxImportSame.output.vaultRoot, now: () => new Date("2026-04-22T00:00:00.000Z") });

  const docxPathB = createMinimalDocx(tempRoot, "sample-b.docx", "docx 导入版本 B，正文有变化。");
  const docxImportB = importDocxIntoVaultMarkdown({ inputPath: docxPathB, outputRoot: path.join(tempRoot, "docx-b"), options: { title: "sample-a" } });
  const docxDocsB = ingestObsidianMarkdownDirectory({ sourceRoot: docxImportB.output.vaultRoot, now: () => new Date("2026-04-22T00:00:00.000Z") });
  docxDocsB[0].metadata.originalSourcePath = docxDocsA[0].metadata.originalSourcePath;
  docxDocsB[0].metadata.originPath = docxDocsA[0].metadata.originPath;

  const { server, origin } = await startStaticWebServer();
  t.after(() => server.close());
  const webpageImport = await importWebpagesIntoVaultMarkdown({
    inputPath: origin,
    outputRoot: path.join(tempRoot, "webpage"),
    fetchFn: globalThis.fetch
  });
  const webpageDocs = ingestObsidianMarkdownDirectory({ sourceRoot: webpageImport.output.vaultRoot, now: () => new Date("2026-04-22T00:00:00.000Z") });

  const documents = [
    ...markdownDocs,
    ...docxDocsA,
    ...docxDocsSame,
    ...docxDocsB,
    ...webpageDocs
  ];
  const sourceRegistry = buildSourceRegistry(documents);

  assert.equal(sourceRegistry.schemaVersion, "tad_os_dkb_source_registry_v1");
  assert.equal(sourceRegistry.entryCount, documents.length);
  const docxEntries = sourceRegistry.entries.filter((item) => item.sourceType === "docx");
  assert.equal(docxEntries.length, 3);
  assert.ok(docxEntries.some((item) => item.versionStatus === "same_version"));
  assert.ok(docxEntries.some((item) => item.versionStatus === "new_version"));
  assert.ok(sourceRegistry.entries.some((item) => item.sourceType === "markdown"));
  assert.ok(sourceRegistry.entries.some((item) => item.sourceType === "webpage"));
});

test("task048B retrieval_result 与 pde_input_contract 应保留 registry 引用", async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-registry-evidence-"));
  const markdownVault = createMarkdownVault(tempRoot);
  const documents = ingestObsidianMarkdownDirectory({ sourceRoot: markdownVault });
  const sourceRegistry = buildSourceRegistry(documents);
  const chunks = buildKnowledgeChunks({ documents });
  const index = await buildKnowledgeIndex({
    chunks,
    embeddingClient: createFakeEmbeddingClient()
  });
  const retrievalResult = await retrieveEvidence({
    query: "markdown 规则 PDE 来源",
    topK: 3,
    index,
    embeddingClient: createFakeEmbeddingClient(),
    sourceRegistry
  });
  const pdeInputContract = draftPdeInputContract({
    packCandidate: {
      packId: "registry-pack",
      packName: "Registry Pack"
    },
    sourceDocuments: documents,
    knowledgeChunks: chunks,
    retrievalResult,
    sourceRegistry,
    evidenceRegistry: retrievalResult.evidenceRegistry
  });

  assert.ok(retrievalResult.sourceRegistryRefs.length >= 1);
  assert.ok(retrievalResult.results[0].sourceRegistryRef);
  assert.equal(retrievalResult.evidenceRegistry.entryCount, retrievalResult.resultCount);
  assert.equal(pdeInputContract.sourceRegistry.schemaVersion, "tad_os_dkb_source_registry_v1");
  assert.equal(pdeInputContract.evidenceRegistry.schemaVersion, "tad_os_dkb_evidence_registry_v1");
  assert.ok(pdeInputContract.sourceDocuments[0].sourceRegistryRef);
  assert.ok(pdeInputContract.workbenchViews.evidence_trace_view[0].sourceRegistryRef);
});

test("task048B retrieval_result 会按 lifecycle 信号调整排序但不隐藏退役知识", async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-registry-lifecycle-rank-"));
  const markdownVault = createLifecycleRankingVault(tempRoot);
  const documents = ingestObsidianMarkdownDirectory({ sourceRoot: markdownVault });
  const sourceRegistry = buildSourceRegistry(documents);
  const chunks = buildKnowledgeChunks({ documents });
  const index = await buildKnowledgeIndex({
    chunks,
    embeddingClient: createFakeEmbeddingClient()
  });

  const chunkByTitle = new Map(
    chunks.map((chunk) => [String(chunk.titlePath?.[0] || "").toLowerCase(), chunk])
  );
  const reactivatedChunk = chunkByTitle.get("reactived source");
  const activeChunk = chunkByTitle.get("active source");
  const missingChunk = chunkByTitle.get("missing source");
  const retiredChunk = chunkByTitle.get("retired source");

  const retrievalResult = await retrieveEvidence({
    query: "markdown 规则 PDE 来源",
    topK: 4,
    index,
    embeddingClient: createFakeEmbeddingClient(),
    sourceRegistry,
    knowledgeLifecycleRegistryView: {
      schemaVersion: "tad_os_dkb_knowledge_lifecycle_registry_view_v1",
      scopeKey: "fixture",
      activeEntries: [
        {
          knowledgeKey: "k_reactivated",
          currentPresenceStatus: "active",
          currentPresenceReason: "reactivated_in_current_batch",
          missingBatchCount: 0,
          reactivationCount: 1,
          lastReactivatedAt: "2026-05-30T00:00:00.000Z",
          currentSourceVersionRefs: [{
            sourceId: reactivatedChunk.sourceId,
            chunkId: reactivatedChunk.chunkId
          }]
        },
        {
          knowledgeKey: "k_active",
          currentPresenceStatus: "active",
          currentPresenceReason: "active_in_current_batch",
          missingBatchCount: 0,
          reactivationCount: 0,
          lastReactivatedAt: null,
          currentSourceVersionRefs: [{
            sourceId: activeChunk.sourceId,
            chunkId: activeChunk.chunkId
          }]
        }
      ],
      missingEntries: [
        {
          knowledgeKey: "k_missing",
          currentPresenceStatus: "missing",
          currentPresenceReason: "missing_in_current_batch",
          missingBatchCount: 1,
          reactivationCount: 0,
          lastReactivatedAt: null,
          currentSourceVersionRefs: [{
            sourceId: missingChunk.sourceId,
            chunkId: missingChunk.chunkId
          }]
        }
      ],
      retiredEntries: [
        {
          knowledgeKey: "k_retired",
          currentPresenceStatus: "retired",
          currentPresenceReason: "retired_after_missing_batches",
          missingBatchCount: 2,
          reactivationCount: 0,
          lastReactivatedAt: null,
          currentSourceVersionRefs: [{
            sourceId: retiredChunk.sourceId,
            chunkId: retiredChunk.chunkId
          }]
        }
      ],
      reactivatedEntries: []
    }
  });

  assert.deepEqual(
    retrievalResult.results.map((item) => item.lifecycleStatus),
    ["reactivated", "active", "missing", "retired"]
  );
  assert.equal(retrievalResult.results[0].lifecycleHint, "历史知识近期重新出现");
  assert.equal(retrievalResult.results[2].lifecycleHint, "历史知识本批次未出现");
  assert.equal(retrievalResult.results[3].lifecycleHint, "历史知识已进入退役状态");
  assert.equal(retrievalResult.results[3].retrievalPriorityAdjustment < 0, true);
  assert.equal(retrievalResult.results.some((item) => item.lifecycleStatus === "retired"), true);
});

test("task048B DKB API 相关输出应暴露 source registry", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-registry-api-"));
  const markdownVault = createMarkdownVault(tempRoot);
  const server = createApp({
    dkbAgent: createKeplerDkbAgent({
      embeddingClient: createFakeEmbeddingClient()
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const ingestResponse = await invokeJson(server, "POST", "/api/v0/dkb/ingest", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), markdownVault)
  });
  assert.equal(ingestResponse.statusCode, 200);
  assert.equal(ingestResponse.body.sourceRegistry.entryCount >= 1, true);

  const contractResponse = await invokeJson(server, "POST", "/api/v0/dkb/pde-input-contract", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), markdownVault),
    query: "markdown 规则 PDE 来源",
    packCandidate: {
      packId: "registry-pack",
      packName: "Registry Pack"
    }
  });
  assert.equal(contractResponse.statusCode, 200);
  assert.equal(contractResponse.body.sourceRegistry.schemaVersion, "tad_os_dkb_source_registry_v1");
  assert.equal(contractResponse.body.pdeInputContract.sourceRegistry.schemaVersion, "tad_os_dkb_source_registry_v1");
});
