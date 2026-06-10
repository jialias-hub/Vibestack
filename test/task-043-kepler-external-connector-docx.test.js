const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createKeplerDkbAgent } = require("../modules/dkb");
const { resolvePythonBin } = require("../modules/dkb/connectors/docx-connector");
const { readEmbeddingConfig } = require("../modules/dkb/embedding/ark-embedding-client");
const { createApp } = require("../api/server");

function createFakeEmbeddingClient() {
  const lexicons = [
    ["可信", "合规", "资质", "审核", "红线"],
    ["失败", "反例", "误导", "兜底"],
    ["主题", "规则", "策略", "Pack"],
    ["交付", "流程", "输入", "证据"]
  ];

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
          return lexicons.map((group) => group.reduce((count, token) => count + (source.includes(token) ? 1 : 0), 0));
        })
      };
    }
  };
}

function createMinimalDocx(baseDir, fileName = "connector-sample.docx") {
  const filePath = path.join(baseDir, fileName);
  const pythonBin = resolvePythonBin();
  const script = `
import sys
import zipfile

target = sys.argv[1]
document_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>工业可信内容 Pack 资料</w:t></w:r></w:p>
    <w:p><w:r><w:t>需要把外部 docx 材料正式导入 DKB，形成中性知识对象。</w:t></w:r></w:p>
    <w:p><w:r><w:t>失败样本：不要把检索结果直接作为请求期默认兜底。</w:t></w:r></w:p>
    <w:p><w:r><w:t>策略要求：PDE 只消费结构化输入契约和证据追溯。</w:t></w:r></w:p>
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
  execFileSync(pythonBin, ["-c", script, filePath], { stdio: "pipe" });
  return filePath;
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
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

test("task043 docx 应通过 connector slot 进入 DKB 全链路", async () => {
  const docxDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-docx-"));
  const docxPath = createMinimalDocx(docxDir);
  const originalChecksum = sha256File(docxPath);
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-docx-output-"));
  const agent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: docxPath,
    connector: {
      connectorId: "docx_v1",
      connectorType: "docx"
    },
    embedding: {
      enabled: true
    },
    query: "可信 合规 失败 策略",
    topK: 5,
    packCandidate: {
      packId: "industrial-trust-pack",
      packName: "工业可信内容 Pack",
      domain: "industrial"
    },
    outputDir
  });

  assert.equal(result.connectorOutput.schemaVersion, "tad_os_dkb_external_connector_output_v1");
  assert.equal(result.connectorOutput.connectorType, "docx");
  assert.equal(result.sourceIntake.schemaVersion, "tad_os_dkb_source_intake_item_v1");
  assert.equal(result.sourceIntake.connectorType, "docx");
  assert.equal(result.sourceIntake.sourceType, "local_document");
  assert.equal(result.connectorOutput.input.path, docxPath);
  assert.equal(result.connectorOutput.input.checksum, originalChecksum);
  assert.equal(result.documents.length, 1);
  assert.equal(result.documents[0].sourceType, "docx");
  assert.equal(result.documents[0].originPath, docxPath);
  assert.equal(result.documents[0].checksum, originalChecksum);
  assert.equal(result.documents[0].metadata.originalSourcePath, docxPath);
  assert.equal(result.documents[0].metadata.originalSourceChecksum, originalChecksum);
  assert.ok(result.chunks.length >= 1);
  assert.equal(result.retrievalResult.resultCount > 0, true);
  assert.equal(result.pdeInputContract.schemaVersion, "tad_os_pde_input_contract_v1");
  assert.equal(result.pdeInputContract.sourceDocuments[0].originPath, docxPath);
  assert.equal(result.pdeInputContract.sourceDocuments[0].checksum, originalChecksum);
  assert.equal(result.pdeInputContract.workbenchViews.evidence_trace_view[0].originPath, docxPath);
  assert.equal(result.pdeInputContract.workbenchViews.evidence_trace_view[0].checksum, originalChecksum);
  assert.equal(fs.existsSync(path.join(outputDir, "connector-output.json")), true);
  assert.equal(fs.existsSync(path.join(outputDir, "source-intake.json")), true);
});

test("task043 建包期 API 应支持 docx 外部导入", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-docx-api-"));
  const docxPath = createMinimalDocx(tempRoot, "api-docx-sample.docx");
  const server = createApp({
    dkbAgent: createKeplerDkbAgent({
      embeddingClient: createFakeEmbeddingClient()
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const importResponse = await invokeJson(server, "POST", "/api/v0/dkb/import-external", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), docxPath),
    connector: {
      connectorId: "docx_v1",
      connectorType: "docx"
    }
  });

  assert.equal(importResponse.statusCode, 200);
  assert.equal(importResponse.body.connectorOutput.connectorType, "docx");
  assert.equal(importResponse.body.documentCount >= 1, true);

  const contractResponse = await invokeJson(server, "POST", "/api/v0/dkb/pde-input-contract", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), docxPath),
    connector: {
      connectorId: "docx_v1",
      connectorType: "docx"
    },
    query: "可信 合规 失败 策略",
    packCandidate: {
      packId: "industrial-trust-pack",
      packName: "工业可信内容 Pack"
    }
  });

  assert.equal(contractResponse.statusCode, 200);
  assert.equal(contractResponse.body.pdeInputContract.schemaVersion, "tad_os_pde_input_contract_v1");
  assert.equal(contractResponse.body.pdeInputContract.sourceDocuments[0].sourceType, "docx");
});

test("task043 默认 embedding batchSize 应收敛到可接受上限", () => {
  const config = readEmbeddingConfig();
  assert.equal(config.batchSize <= 8, true);
});
