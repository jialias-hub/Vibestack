const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createKeplerDkbAgent } = require("../modules/dkb");
const { createApp } = require("../api/server");
const dkbInterfaceSchema = require("../modules/dkb/schemas/dkb-v1.interface.schema.json");

function createFakeEmbeddingClient() {
  const lexicons = [
    ["合规", "资质", "审核", "证据", "禁用", "红线"],
    ["流程", "上线", "清单", "接入", "步骤"],
    ["销售", "运营", "客户", "受众"],
    ["风险", "限制", "不得", "治理"]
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

function createSampleVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-dkb-v1-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "industrial-compliance.md"), `---
title: 工业合规 Pack 原料
tags:
  - industrial
  - compliance
authorityLevel: A
domain: industrial
topic: compliance_review
audience: sales_ops
timeWindow: launch_phase
---
# 背景
需要把产品资质、禁用表述、审核红线整理成 Pack 的建包输入。

## 规则要点
不得虚构资质，不得承诺未经验证的效果。
所有结论都需要保留来源链接和证据摘要。`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "delivery-process.md"), `---
title: 交付流程说明
tags: [process, onboarding]
authorityLevel: B
domain: industrial
topic: onboarding
audience: implementation
---
# 接入流程
上线前需要准备资料清单、审批流程和验收节点。

## 输出要求
形成可交给 PDE 和 DPF 的结构化输入。`, "utf8");

  return vaultDir;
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
    process.nextTick(() => {
      request.end(body);
    });
  });
}

test("task034 Kepler 应完成 DKB v1 最小闭环", async () => {
  const embeddingClient = createFakeEmbeddingClient();
  const vaultDir = createSampleVault(os.tmpdir());
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-dkb-output-"));
  const agent = createKeplerDkbAgent({
    embeddingClient
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "note"
    },
    chunkStrategy: {
      maxChars: 160,
      minChars: 60
    },
    embedding: {
      enabled: true
    },
    query: "合规 资质 审核 证据",
    topK: 3,
    packCandidate: {
      packId: "industrial-compliance-pack",
      packName: "工业合规 Pack",
      domain: "industrial"
    },
    outputDir
  });

  assert.equal(result.agent.name, "Kepler");
  assert.equal(result.boundaryAnswers.lifecycle, "建包期能力，不进入请求期实时主链。");
  assert.equal(result.documents.length, 2);
  assert.equal(result.documents[0].frontmatter.domain, "industrial");
  assert.ok(result.chunks.length >= 3);
  assert.equal(result.index.modes.keyword, true);
  assert.equal(result.index.modes.vector, true);
  assert.equal(result.retrievalResult.results[0].metadata.topic, "compliance_review");
  assert.ok(result.retrievalResult.results[0].matchedBy.includes("vector"));
  assert.equal(result.packPrdDraft.generatedBy, "Kepler");
  assert.equal(result.packPrdDraft.ownerLayer, "DKB");
  assert.deepEqual(result.packPrdDraft.targetConsumers, ["PDE", "DPF"]);
  assert.equal(fs.existsSync(path.join(outputDir, "pack-prd-draft.json")), true);
});

test("task034 DKB API 应返回 Kepler 的 PRD 草案结果", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-api-"));
  const vaultDir = createSampleVault(tempRoot);
  const server = createApp({
    dkbAgent: createKeplerDkbAgent({
      embeddingClient: createFakeEmbeddingClient()
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/pack-prd-draft", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    query: "合规 资质 风险 证据",
    packCandidate: {
      packId: "industrial-compliance-pack",
      packName: "工业合规 Pack"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.agent.name, "Kepler");
  assert.equal(response.body.packPrdDraft.schemaVersion, "tad_os_pack_prd_draft_v1");
  assert.equal(response.body.packPrdDraft.lifecycle, "build_time");
  assert.equal(response.body.retrievalResult.resultCount > 0, true);
});

test("task034 DKB v1 总接口会直接引用正式 PDE 输入契约", () => {
  assert.equal(Array.isArray(dkbInterfaceSchema.properties.pdeInputContract.allOf), true);
  assert.equal(
    dkbInterfaceSchema.properties.pdeInputContract.allOf[0].$ref,
    "./pde-input-contract-v1.schema.json"
  );
});
