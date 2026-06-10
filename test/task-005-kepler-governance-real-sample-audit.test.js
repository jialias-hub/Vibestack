"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const {
  createKeplerDkbAgent,
  buildDefaultRealGovernanceSamples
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

function createAgent() {
  return createKeplerDkbAgent({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createFakeEmbeddingClient()
  });
}

test("task005 默认真实样本应覆盖 Adrian / Verdo / Ampere / Tracewatch", () => {
  const samples = buildDefaultRealGovernanceSamples();
  assert.deepEqual(samples.map((item) => item.role).sort(), [
    "Adrian",
    "Ampere",
    "Tracewatch",
    "Verdo"
  ]);
  assert.ok(samples.every((item) => item.artifact.evidenceRefs.length >= 2));
  assert.ok(samples.some((item) => item.artifact.outputType === "task_dispatch"));
  assert.ok(samples.some((item) => item.artifact.outputType === "architecture_judgment"));
  assert.ok(samples.some((item) => item.artifact.outputType === "acceptance_conclusion"));
});

test("task005 治理真实样本批审应全部命中合同与证据优先级", async () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-governance-real-samples-"));
  const agent = createAgent();
  const result = await agent.runGovernanceRealSampleAudit({
    outputDir,
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.equal(result.schemaVersion, "tad_os_governance_real_sample_audit_result_v1");
  assert.equal(result.summary.total, 4);
  assert.equal(result.summary.fail, 0);
  assert.equal(result.summary.warn, 0);
  assert.equal(result.summary.pass, 4);
  assert.equal(result.summary.readyForHumanReview, true);
  assert.deepEqual(result.summary.roleCoverage.sort(), [
    "Adrian",
    "Ampere",
    "Tracewatch",
    "Verdo"
  ]);
  assert.deepEqual(result.summary.outputTypeCoverage.sort(), [
    "acceptance_conclusion",
    "architecture_judgment",
    "task_dispatch"
  ]);
  assert.ok(result.sampleAudits.every((item) => item.runtimeTouched === false));
  assert.ok(result.sampleAudits.every((item) => item.evidenceRefCount >= 2));
  assert.equal(fs.existsSync(path.join(outputDir, "governance-real-sample-audit-result.json")), true);
});

test("task005 建包期 API 应返回真实样本批审摘要", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/governance-real-sample-audit", {
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.summary.total, 4);
  assert.equal(response.body.summary.fail, 0);
  assert.equal(response.body.summary.readyForHumanReview, true);
  assert.ok(response.body.sampleAudits.every((item) => item.conclusion.auditStatus === "pass"));
  assert.deepEqual(response.body.auditScope.excludedLayers, ["PMA", "TR", "School runtime hotfix"]);
});
