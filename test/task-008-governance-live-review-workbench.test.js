"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const {
  createKeplerDkbAgent
} = require("../modules/dkb");
const { createApp } = require("../api/server");

function createFakeEmbeddingClient() {
  const lexicons = [
    ["主链", "边界", "宪法", "基线", "架构", "pack"],
    ["任务", "分发", "治理", "总线", "Kepler", "Verdo", "Ampere"],
    ["验收", "复验", "验证", "evidence", "Tracewatch"],
    ["DKB", "PDE", "DPF", "建包期", "治理", "workbench"]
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

function invoke(server, method, targetPath, payload = null) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
      "host": "127.0.0.1"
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
        headers: response.headers,
        text,
        body: response.headers?.["Content-Type"]?.includes("application/json") && text
          ? JSON.parse(text)
          : null
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

function createAgent() {
  return createKeplerDkbAgent({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createFakeEmbeddingClient()
  });
}

test("task008 live snapshot 应是轻量实时工作台快照", async () => {
  const agent = createAgent();
  const first = await agent.runGovernanceLiveReviewWorkbench({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    },
    generatedAt: "2026-04-26T00:00:00.000Z"
  });
  const second = await agent.runGovernanceLiveReviewWorkbench({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    },
    generatedAt: "2026-04-26T00:01:00.000Z"
  });

  assert.equal(first.schemaVersion, "tad_os_governance_live_review_workbench_snapshot_v1");
  assert.equal(first.refreshPolicy.mode, "sse_with_polling_fallback");
  assert.equal(first.positioning.currentUse, "internal_governance_dogfood");
  assert.equal(first.positioning.productizableUse, "customer_pack_review_workbench_after_account_and_permission_layer");
  assert.equal(first.rows.length, 4);
  assert.equal(first.overview.pass, 4);
  assert.equal(first.revision, second.revision);
  assert.equal("rowActionDecisions" in first, false);
  assert.equal("detailedAudits" in first, false);
});

test("task008 建包期 API 应返回 live snapshot", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/dkb/governance-live-review-workbench", {
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    },
    sampleSource: "default_curated",
    embedding: {
      enabled: false
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.refreshPolicy.eventStreamPath, "/api/v0/dkb/governance-live-review-workbench/events");
  assert.equal(response.body.overview.total, 4);
  assert.equal(response.body.aggregateDecision.decision, "open_human_review");
  assert.ok(Array.isArray(response.body.rows));
});

test("task008 页面应通过 EventSource 自动更新并提供轮询兜底", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/governance-workbench");

  assert.equal(response.statusCode, 200);
  assert.match(response.text, /EventSource/u);
  assert.match(response.text, /governance-live-review-workbench\/events/u);
  assert.match(response.text, /governance-live-review-workbench/u);
  assert.match(response.text, /内部先用它审查 agent 输出/u);
});
