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
  return {
    provider: "fake-test",
    model: "fake-dkb-embedding-v1",
    apiUrlSummary: "https://example.test/embeddings",
    batchSize: 8,
    async embedTexts(texts) {
      return {
        model: this.model,
        vectors: (Array.isArray(texts) ? texts : [texts]).map(() => [0, 0, 0, 0])
      };
    }
  };
}

function createAgent() {
  return createKeplerDkbAgent({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createFakeEmbeddingClient()
  });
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
      const contentType = String(response.headers?.["content-type"] || "");
      resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        text,
        body: text && /^application\/json/u.test(contentType) ? JSON.parse(text) : null
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

function assertNoInternalRootFields(body) {
  assert.equal("detailedAudits" in body, false);
  assert.equal("rowActionDecisions" in body, false);
  assert.equal("actionQueues" in body, false);
}

function assertNoInternalDisplayFields(displayObject) {
  const serialized = JSON.stringify(displayObject);
  assert.doesNotMatch(serialized, /decisionGate/u);
  assert.doesNotMatch(serialized, /checkId/u);
  assert.doesNotMatch(serialized, /knowledgeTier/u);
}

test("task016 首页 HTML 固化真实交互入口、详情容器和实时更新兜底", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/governance-workbench");

  assert.equal(response.statusCode, 200);
  assert.match(response.text, /TAD OS 治理审查工作台/u);
  assert.match(response.text, /id="homeView"/u);
  assert.match(response.text, /id="detailView"/u);
  assert.match(response.text, /class="output-card detail-entry"/u);
  assert.match(response.text, /data-sample-id/u);
  assert.match(response.text, /role="button"/u);
  assert.match(response.text, /tabindex="0"/u);
  assert.match(response.text, /返回工作台/u);
  assert.match(response.text, /返回输出列表/u);
  assert.match(response.text, /<details class="tech" id="technicalDetails">/u);
  assert.match(response.text, /<details class="tech" id="detailTechnicalDetails">/u);
  assert.doesNotMatch(response.text, /<details class="tech" id="technicalDetails" open/u);
  assert.doesNotMatch(response.text, /<details class="tech" id="detailTechnicalDetails" open/u);
  assert.match(response.text, /EventSource/u);
  assert.match(response.text, /governance-live-review-workbench\/events/u);
  assert.match(response.text, /setInterval\(loadViewModel, 5000\)/u);
  assert.match(response.text, /\/api\/v0\/dkb\/governance-workbench-view-model/u);
  assert.match(response.text, /\/api\/v0\/dkb\/governance-workbench-detail-view-model/u);
});

test("task016 首页 view model API 返回用户展示合同且隐藏内部审查结构", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/dkb/governance-workbench-view-model", {
    sampleSource: "agent_bus",
    embedding: {
      enabled: false
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_governance_workbench_view_model_v1");
  assert.ok(response.body.headline?.label);
  assert.ok(Array.isArray(response.body.outputs));
  assert.ok(response.body.outputs.length >= 1);
  assert.deepEqual(response.body.actionGroups.map((item) => item.group), [
    "reviewable",
    "needs_evidence",
    "needs_boundary",
    "return_for_correction"
  ]);
  assert.equal(response.body.technicalDiagnostics?.collapsedByDefault, true);
  assertNoInternalRootFields(response.body);
  assertNoInternalDisplayFields({
    headline: response.body.headline,
    actionGroups: response.body.actionGroups,
    outputs: response.body.outputs,
    evidenceSummary: response.body.evidenceSummary,
    evidenceIndex: response.body.evidenceIndex,
    riskFocus: response.body.riskFocus
  });
});

test("task016 详情 view model API 可由首页 sampleId 进入并保持主展示字段干净", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const home = await invoke(server, "POST", "/api/v0/dkb/governance-workbench-view-model", {
    sampleSource: "agent_bus",
    embedding: {
      enabled: false
    }
  });
  const sampleId = home.body.outputs[0].sampleId;
  const detail = await invoke(server, "POST", "/api/v0/dkb/governance-workbench-detail-view-model", {
    sampleId,
    sampleSource: "agent_bus",
    embedding: {
      enabled: false
    }
  });

  assert.equal(detail.statusCode, 200);
  assert.equal(detail.body.schemaVersion, "tad_os_governance_workbench_detail_view_model_v1");
  assert.equal(detail.body.sampleId, sampleId);
  assert.ok(detail.body.header);
  assert.ok(detail.body.judgment);
  assert.ok(Array.isArray(detail.body.reasonBlocks));
  assert.ok(detail.body.reasonBlocks.length >= 1);
  assert.ok(detail.body.evidenceTrail);
  assert.ok(Array.isArray(detail.body.actionChecklist));
  assert.ok(detail.body.actionChecklist.length >= 1);
  assert.equal(detail.body.technicalDiagnostics?.collapsedByDefault, true);
  assertNoInternalRootFields(detail.body);
  assertNoInternalDisplayFields({
    header: detail.body.header,
    judgment: detail.body.judgment,
    reasonBlocks: detail.body.reasonBlocks,
    evidenceTrail: detail.body.evidenceTrail,
    actionChecklist: detail.body.actionChecklist
  });
});

test("task016 详情 view model API 对不存在 sampleId 返回可理解错误", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/dkb/governance-workbench-detail-view-model", {
    sampleId: "missing_sample_for_task_016",
    sampleSource: "agent_bus",
    embedding: {
      enabled: false
    }
  });

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.error, "governance_workbench_sample_not_found");
  assert.match(JSON.stringify(response.body.details), /missing_sample_for_task_016|没有找到/u);
});

test("task016 HTML 静态源码不把内部字段放回主路径", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/governance-workbench");

  assert.equal(response.statusCode, 200);
  assert.doesNotMatch(response.text, /detailedAudits/u);
  assert.doesNotMatch(response.text, /rowActionDecisions/u);
  assert.doesNotMatch(response.text, /actionQueues/u);
  assert.doesNotMatch(response.text, /checkId/u);
  assert.doesNotMatch(response.text, /decisionGate/u);
  assert.doesNotMatch(response.text, /knowledgeTier/u);
  assert.doesNotMatch(response.text, /modules\/pma/u);
  assert.doesNotMatch(response.text, /modules\/tr/u);
});
