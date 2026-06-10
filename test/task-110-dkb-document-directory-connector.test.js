"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createKeplerDkbAgent } = require("../modules/dkb");
const { resolvePythonBin } = require("../modules/dkb/connectors/docx-connector");
const { createApp } = require("../api/server");

function createMinimalDocx(targetPath, paragraphs) {
  const pythonBin = resolvePythonBin();
  const xmlParagraphs = (paragraphs || [])
    .map((paragraph) => `<w:p><w:r><w:t>${paragraph}</w:t></w:r></w:p>`)
    .join("\n    ");
  const script = `
import sys
import zipfile

target = sys.argv[1]
document_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${xmlParagraphs}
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
  execFileSync(pythonBin, ["-c", script, targetPath], { stdio: "pipe" });
}

function createMinimalPdf(targetPath, lines) {
  const text = Array.isArray(lines) ? lines.join(" ") : String(lines || "sample pdf");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(`BT\n/F1 18 Tf\n36 96 Td\n(${text.replace(/[()\\]/gu, "\\$&")}) Tj\nET\n`, "utf8")} >>\nstream\nBT\n/F1 18 Tf\n36 96 Td\n(${text.replace(/[()\\]/gu, "\\$&")}) Tj\nET\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let index = 1; index < offsets.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  fs.writeFileSync(targetPath, pdf, "utf8");
}

function createSampleDocumentDirectory({ withScopeManifest = false, withMarkdown = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-document-directory-"));
  fs.mkdirSync(path.join(root, "nested"), { recursive: true });
  createMinimalDocx(path.join(root, "overview.docx"), [
    "业务资料总览",
    "所有候选规则都需要保留来源。",
    "不能直接改正式 Pack。"
  ]);
  createMinimalDocx(path.join(root, "nested", "constraints.docx"), [
    "约束补充",
    "需要人工复核。",
    "需要保留 chunk 级追溯。"
  ]);
  createMinimalPdf(path.join(root, "plan.pdf"), [
    "PDF appendix",
    "policy evidence review required"
  ]);
  if (withMarkdown) {
    fs.writeFileSync(path.join(root, "notes.md"), `---
title: 原生 markdown 说明
authorityLevel: A
---
# 原生补充
这份说明来自资料目录本身。
需要和导入文档一起进入知识链。
`, "utf8");
  }
  fs.writeFileSync(path.join(root, "auth.json"), "{\"token\":\"demo\"}", "utf8");
  if (withScopeManifest) {
    fs.writeFileSync(path.join(root, "tad.source-scope.json"), JSON.stringify({
      defaults: {
        tenantId: "zhuoyi",
        projectId: "channel_growth",
        domainId: "industrial_distribution",
        collectionId: "zhuoyi_channel_docs",
        sourceSetId: "zhuoyi_channel_docs_batch_a"
      }
    }, null, 2));
  }
  return root;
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

test("task110 文档目录应自动走目录 connector 并导入全部 docx", async () => {
  const agent = createKeplerDkbAgent();
  const sourceRoot = createSampleDocumentDirectory();
  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot,
    outputDir: fs.mkdtempSync(path.join(os.tmpdir(), "kepler-document-directory-output-"))
  });

  assert.equal(result.connectorOutput.connectorType, "document_directory");
  assert.equal(result.sourceIntake.schemaVersion, "tad_os_dkb_source_intake_item_v1");
  assert.equal(result.sourceIntake.connectorType, "document_directory");
  assert.equal(result.documents.length, 3);
  assert.equal(result.chunks.length > 0, true);
  assert.deepEqual(
    result.documents.map((document) => document.sourceType).sort(),
    ["docx", "docx", "pdf"]
  );
  assert.equal(result.connectorOutput.output.generatedMarkdownFiles.length, 3);
  assert.equal(result.connectorOutput.output.skippedFiles.length, 0);
});

test("task110 混合目录应同时摄入导入文档与原生 markdown", async () => {
  const agent = createKeplerDkbAgent();
  const sourceRoot = createSampleDocumentDirectory({ withMarkdown: true });
  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot,
    outputDir: fs.mkdtempSync(path.join(os.tmpdir(), "kepler-document-directory-mixed-output-"))
  });

  assert.equal(result.connectorOutput.connectorType, "document_directory");
  assert.equal(result.sourceIntake.connectorType, "document_directory");
  assert.equal(result.documents.length, 4);
  assert.deepEqual(
    result.documents.map((document) => document.sourceType).sort(),
    ["docx", "docx", "note", "pdf"]
  );
  assert.ok(
    result.documents.some((document) => document.title === "原生 markdown 说明")
  );
});

test("task110 source-candidate-pool API 应支持目录级 docx 批量导入", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const sourceRoot = createSampleDocumentDirectory();
  process.env.DKB_ALLOW_EXTERNAL_SOURCE_ROOTS = "1";
  const server = createApp({
    dkbAgent: createKeplerDkbAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => {
    delete process.env.DKB_ALLOW_EXTERNAL_SOURCE_ROOTS;
    server.close();
  });

  const response = await invokeJson(server, "POST", "/api/v0/dkb/source-candidate-pool", {
    sourceRoot
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.candidatePool.sourceDocuments.length, 3);
  assert.equal(response.body.candidatePool.chunks.length > 0, true);
  assert.equal(response.body.diagnostics.connectorType, "document_directory");
  assert.equal(response.body.diagnostics.connectorOutputSummary.importedFileCount, 3);
  assert.equal(response.body.diagnostics.connectorOutputSummary.generatedMarkdownFileCount, 3);
});

test("task110 文档目录应支持目录级 scope manifest 注入", async () => {
  const agent = createKeplerDkbAgent();
  const sourceRoot = createSampleDocumentDirectory({ withScopeManifest: true });
  const result = await agent.buildDkbBusinessKnowledgeBase({
    sourceRoot
  });

  assert.equal(result.knowledgeScope.tenantId, "zhuoyi");
  assert.equal(result.knowledgeScope.projectId, "channel_growth");
  assert.equal(result.knowledgeScope.domainId, "industrial_distribution");
  assert.equal(result.knowledgeScope.collectionId, "zhuoyi_channel_docs");
  assert.equal(result.knowledgeScope.sourceSetId, "zhuoyi_channel_docs_batch_a");
  assert.equal(result.isolationBoundary.isolated, true);
  assert.equal(result.knowledgeBase.sourceCatalog.sourceDocuments.every((item) => item.declaredTenantId === "zhuoyi"), true);
});
