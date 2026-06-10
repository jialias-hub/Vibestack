const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

const { createKeplerDkbAgent } = require("../modules/dkb");
const { createApp } = require("../api/server");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

function createFakeEmbeddingClient() {
  const lexicons = [
    ["网页", "可信", "合规", "证据", "来源"],
    ["失败", "反例", "兜底", "主链"],
    ["主题", "规则", "策略", "Pack"],
    ["抓取", "网页", "URL", "静态"]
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

async function startStaticWebServer() {
  const routes = {
    "/page-a": `<!doctype html>
      <html>
        <head><title>工业可信网页资料 A</title></head>
        <body>
          <main>
            <h1>工业可信网页资料 A</h1>
            <p>网页资料需要先进入 DKB，不能直接进入请求期主链。</p>
            <p>保留来源 URL、抓取时间、checksum 和证据追溯。</p>
          </main>
        </body>
      </html>`,
    "/page-b": `<!doctype html>
      <html>
        <head><title>工业可信网页资料 B</title></head>
        <body>
          <article>
            <h1>工业可信网页资料 B</h1>
            <p>失败样本：不要把网页检索结果直接当成主链默认兜底。</p>
            <p>PDE 只消费结构化输入，不消费网页原文 prompt。</p>
          </article>
        </body>
      </html>`
  };

  const server = http.createServer((request, response) => {
    const body = routes[request.url];
    if (!body) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("not found");
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(body);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const origin = `http://${address.address}:${address.port}`;
  return {
    server,
    origin
  };
}

test("task047 webpage 应通过 connector slot 进入 DKB 全链路", async (t) => {
  const { server, origin } = await startStaticWebServer();
  t.after(() => server.close());
  const agent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: `${origin}/page-a`,
    connector: {
      connectorId: "webpage_v1",
      connectorType: "webpage"
    },
    embedding: {
      enabled: true
    },
    query: "网页 可信 来源 证据 主链",
    topK: 5,
    packCandidate: {
      packId: "industrial-web-pack",
      packName: "工业网页 Pack",
      domain: "industrial"
    }
  });

  assert.equal(result.connectorOutput.connectorType, "webpage");
  assert.equal(result.sourceIntake.schemaVersion, "tad_os_dkb_source_intake_item_v1");
  assert.equal(result.sourceIntake.connectorType, "webpage");
  assert.equal(result.sourceIntake.payloadShape, "single_url");
  assert.equal(result.documents.length, 1);
  assert.equal(result.documents[0].sourceType, "webpage");
  assert.equal(result.documents[0].metadata.sourceUrl, `${origin}/page-a`);
  assert.equal(result.documents[0].originPath, `${origin}/page-a`);
  assert.ok(result.documents[0].metadata.fetchedAt);
  assert.ok(result.documents[0].checksum);
  assert.equal(result.retrievalResult.resultCount > 0, true);
  assert.equal(result.pdeInputContract.sourceDocuments[0].originPath, `${origin}/page-a`);
  assert.equal(result.pdeInputContract.workbenchViews.evidence_trace_view[0].originPath, `${origin}/page-a`);
});

test("task047 webpage connector 应支持多个 URL", async (t) => {
  const { server, origin } = await startStaticWebServer();
  t.after(() => server.close());
  const agent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: `${origin}/page-a`,
    connector: {
      connectorId: "webpage_v1",
      connectorType: "webpage",
      options: {
        urls: [`${origin}/page-a`, `${origin}/page-b`]
      }
    },
    embedding: {
      enabled: true
    },
    query: "失败样本 网页 主链 结构化输入",
    topK: 6,
    packCandidate: {
      packId: "industrial-web-pack",
      packName: "工业网页 Pack",
      domain: "industrial"
    }
  });

  assert.equal(Array.isArray(result.connectorOutput.input.path), true);
  assert.equal(result.sourceIntake.payloadShape, "url_list");
  assert.equal(result.connectorOutput.output.generatedMarkdownFiles.length, 2);
  assert.equal(result.documents.length, 2);
  assert.ok(result.retrievalResult.results.some((item) => item.sourceRef.originPath === `${origin}/page-b`));
});

test("task047 建包期 API 应支持 webpage 导入与 PDE 契约输出", async (t) => {
  const { server: sourceServer, origin } = await startStaticWebServer();
  t.after(() => sourceServer.close());
  const apiServer = createApp({
    dkbAgent: createKeplerDkbAgent({
      embeddingClient: createFakeEmbeddingClient()
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => apiServer.close());

  const importResponse = await invokeJson(apiServer, "POST", "/api/v0/dkb/import-external", {
    sourceRoot: `${origin}/page-a`,
    connector: {
      connectorId: "webpage_v1",
      connectorType: "webpage"
    }
  });

  assert.equal(importResponse.statusCode, 200);
  assert.equal(importResponse.body.connectorOutput.connectorType, "webpage");

  const contractResponse = await invokeJson(apiServer, "POST", "/api/v0/dkb/pde-input-contract", {
    sourceRoot: `${origin}/page-a`,
    connector: {
      connectorId: "webpage_v1",
      connectorType: "webpage"
    },
    query: "网页 可信 来源 结构化输入",
    packCandidate: {
      packId: "industrial-web-pack",
      packName: "工业网页 Pack"
    }
  });

  assert.equal(contractResponse.statusCode, 200);
  assert.equal(contractResponse.body.pdeInputContract.schemaVersion, "tad_os_pde_input_contract_v1");
  assert.equal(contractResponse.body.pdeInputContract.sourceDocuments[0].sourceType, "webpage");
  assert.equal(contractResponse.body.pdeInputContract.sourceDocuments[0].originPath, `${origin}/page-a`);
});
