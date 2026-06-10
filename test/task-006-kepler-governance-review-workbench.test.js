"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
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

test("task006 workbench overview 应与 task005 summary 一致", async () => {
  const packCandidate = {
    packId: "tados-project-governance",
    packName: "TADOS Project Governance"
  };
  const agent = createAgent();
  const realSampleAuditResult = await agent.runGovernanceRealSampleAudit({
    packCandidate
  });
  const result = await agent.runGovernanceReviewWorkbench({
    packCandidate
  });

  assert.equal(result.schemaVersion, "tad_os_governance_review_workbench_v1");
  assert.deepEqual(result.overview, {
    total: realSampleAuditResult.summary.total,
    pass: realSampleAuditResult.summary.pass,
    warn: realSampleAuditResult.summary.warn,
    fail: realSampleAuditResult.summary.fail,
    readyForHumanReview: realSampleAuditResult.summary.readyForHumanReview,
    roleCoverage: realSampleAuditResult.summary.roleCoverage,
    outputTypeCoverage: realSampleAuditResult.summary.outputTypeCoverage
  });
});

test("task006 reviewRows 应覆盖四个默认角色并保留最小审查字段", async () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-governance-review-workbench-"));
  const agent = createAgent();
  const result = await agent.runGovernanceReviewWorkbench({
    outputDir,
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.deepEqual(result.reviewRows.map((row) => row.role).sort(), [
    "Adrian",
    "Ampere",
    "Tracewatch",
    "Verdo"
  ]);
  assert.ok(result.reviewRows.every((row) => row.auditStatus));
  assert.ok(result.reviewRows.every((row) => row.conclusionLevel));
  assert.ok(result.reviewRows.every((row) => typeof row.evidenceRefCount === "number"));
  assert.ok(result.reviewRows.every((row) => row.sourcePath));
  assert.equal(fs.existsSync(path.join(outputDir, "governance-review-workbench.json")), true);
});

test("task006 evidenceColumns 不应包含正文全文，issueFilters 应具备最小筛选维度", async () => {
  const agent = createAgent();
  const result = await agent.runGovernanceReviewWorkbench({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.ok(result.evidenceColumns.length >= 4);
  assert.ok(result.evidenceColumns.every((column) => !Object.prototype.hasOwnProperty.call(column, "content")));
  assert.ok(result.evidenceColumns.every((column) => !Object.prototype.hasOwnProperty.call(column, "body")));
  assert.ok(result.evidenceColumns.every((column) => typeof column.relativePath === "string" || column.relativePath === null));
  assert.ok(Array.isArray(result.issueFilters.auditStatus));
  assert.ok(Array.isArray(result.issueFilters.role));
  assert.ok(Array.isArray(result.issueFilters.outputType));
  assert.ok(Array.isArray(result.issueFilters.checkId));
  assert.ok(Array.isArray(result.issueFilters.knowledgeTier));
  assert.equal(result.recommendedNextActions[0].actionId, "enter_human_review");
});

test("task006 建包期 API 应返回最小治理审查工作台对象", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/governance-review-workbench", {
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.overview.total, 4);
  assert.equal(response.body.overview.pass, 4);
  assert.ok(Array.isArray(response.body.reviewRows));
  assert.ok(Array.isArray(response.body.evidenceColumns));
  assert.ok(Array.isArray(response.body.issueFilters.auditStatus));
  assert.ok(Array.isArray(response.body.recommendedNextActions));
  assert.ok(response.body.sourceRefs.compileContractRef);
  assert.equal("detailedAudits" in response.body, false);
});
