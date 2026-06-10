"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createKeplerDkbAgent } = require("../modules/dkb");
const { createApp } = require("../api/server");

function createFakeEmbeddingClient() {
  const lexicons = [
    ["主链", "边界", "宪法", "基线", "架构", "pack"],
    ["任务", "分发", "治理", "总线", "Kepler", "Verdo"],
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

test("task004 治理输出带现役证据时应通过自测", async () => {
  const agent = createAgent();
  const result = await agent.runGovernanceSelfAudit({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    },
    artifact: {
      targetId: "governance_report_001",
      title: "运行期重构边界判断",
      outputType: "architecture_judgment",
      content: "结论：PMA 与 TR 必须保持 pack-neutral，治理 Pack 仍停留在 DKB/PDE/DPF 建包期，不写回主链。",
      evidenceRefs: [
        {
          refId: "foundation_001",
          title: "TADOS-主链宪法-v1-Adrian.md",
          relativePath: "docs/project-documents/TADOS-主链宪法-v1-Adrian.md",
          knowledgeTier: "tier_1_foundation"
        },
        {
          refId: "decision_001",
          title: "TADOS-Pack-Contract-v1-Adrian.md",
          relativePath: "docs/project-documents/TADOS-Pack-Contract-v1-Adrian.md",
          knowledgeTier: "tier_2_decision"
        }
      ]
    }
  });

  assert.equal(result.schemaVersion, "tad_os_governance_self_audit_result_v1");
  assert.equal(result.auditTarget.outputType, "architecture_judgment");
  assert.equal(result.selectedContract.outputType, "architecture_judgment");
  assert.equal(result.conclusion.auditStatus, "pass");
  assert.equal(result.selfTestDiagnostics.runtimeTouched, false);
  assert.ok(result.auditChecks.every((item) => item.status === "pass"));
});

test("task004 缺少证据的治理输出应被判为不可直接采用", async () => {
  const agent = createAgent();
  const result = await agent.runGovernanceSelfAudit({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    },
    artifact: {
      targetId: "governance_report_without_evidence",
      title: "任务分发建议",
      outputType: "task_dispatch",
      content: "建议把这个任务交给 Kepler。"
    }
  });

  assert.equal(result.auditTarget.outputType, "task_dispatch");
  assert.equal(result.conclusion.auditStatus, "fail");
  assert.equal(result.conclusion.conclusionLevel, "insufficient_evidence");
  assert.ok(result.issues.some((item) => item.checkId === "explicit_evidence_present"));
});

test("task004 建包期 API 应返回治理自测结论", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/governance-self-audit", {
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    },
    artifact: {
      targetId: "api_governance_acceptance",
      title: "治理 Pack 验收结论",
      outputType: "acceptance_conclusion",
      content: "验收结论必须基于现役复验与裁决证据，并保留 evidenceRegistry 引用。",
      evidenceRefs: [
        {
          refId: "validation_001",
          title: "TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md",
          relativePath: "docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md",
          knowledgeTier: "tier_2_validation"
        }
      ]
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.auditTarget.outputType, "acceptance_conclusion");
  assert.equal(response.body.selectedContract.outputType, "acceptance_conclusion");
  assert.equal(response.body.conclusion.auditStatus, "pass");
  assert.equal(response.body.selfTestDiagnostics.runtimeTouched, false);
});
