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

function buildCustomSamples() {
  return [
    {
      sampleId: "warn_trace_marker_without_structured_refs",
      role: "Adrian",
      sourceKind: "architecture_report",
      sourcePath: "docs/project-documents/TADOS-主链宪法-v1-Adrian.md",
      expectedUse: "验证有正文追溯标记但缺少结构化证据时应进入澄清队列。",
      artifact: {
        targetId: "warn_trace_marker_without_structured_refs",
        title: "带追溯标记但缺少结构化证据的架构判断",
        outputType: "architecture_judgment",
        content: "结论参考 docs/project-documents/TADOS-主链宪法-v1-Adrian.md，但这里故意不传 evidenceRefs。"
      }
    },
    {
      sampleId: "fail_no_evidence_no_trace",
      role: "Ampere",
      sourceKind: "implementation_dispatch",
      sourcePath: ".tad-os-agent-bus.json",
      expectedUse: "验证无证据任务分发不能进入正式分发。",
      artifact: {
        targetId: "fail_no_evidence_no_trace",
        title: "无证据任务分发",
        outputType: "task_dispatch",
        content: "建议直接安排实现。"
      }
    }
  ];
}

test("task007 默认全通过样本应进入 Pidan 人工复核队列", async () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-governance-action-contract-"));
  const agent = createAgent();
  const result = await agent.runGovernanceReviewActionContract({
    outputDir,
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.equal(result.schemaVersion, "tad_os_governance_review_action_contract_v1");
  assert.equal(result.aggregateDecision.decision, "open_human_review");
  assert.equal(result.actionQueues.humanReviewQueue.length, 4);
  assert.equal(result.actionQueues.blockedDispatchQueue.length, 0);
  assert.ok(result.rowActionDecisions.every((item) => item.actionId === "enter_human_review"));
  assert.ok(result.rowActionDecisions.every((item) => item.readyForHumanReview === true));
  assert.equal(result.recommendedNextActions[0].actionId, "open_human_review");
  assert.equal(fs.existsSync(path.join(outputDir, "governance-review-action-contract.json")), true);
});

test("task007 warn / fail 样本应分别进入澄清与退回队列", async () => {
  const agent = createAgent();
  const result = await agent.runGovernanceReviewActionContract({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    },
    samples: buildCustomSamples()
  });

  const warnDecision = result.rowActionDecisions.find((item) => item.sampleId === "warn_trace_marker_without_structured_refs");
  const failDecision = result.rowActionDecisions.find((item) => item.sampleId === "fail_no_evidence_no_trace");

  assert.equal(result.overview.warn, 1);
  assert.equal(result.overview.fail, 1);
  assert.equal(result.aggregateDecision.decision, "return_failed_samples");
  assert.equal(warnDecision.actionId, "request_clarification");
  assert.equal(warnDecision.requiresEvidencePatch, true);
  assert.equal(failDecision.actionId, "return_for_correction");
  assert.equal(failDecision.readyForTaskDispatch, false);
  assert.ok(result.actionQueues.evidencePatchQueue.includes("warn_trace_marker_without_structured_refs"));
  assert.ok(result.actionQueues.evidencePatchQueue.includes("fail_no_evidence_no_trace"));
  assert.ok(result.actionQueues.blockedDispatchQueue.includes("fail_no_evidence_no_trace"));
});

test("task007 动作合同应包含 Pidan 决策清单与动作筛选维度", async () => {
  const agent = createAgent();
  const result = await agent.runGovernanceReviewActionContract({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.ok(result.actionRules.some((item) => item.auditStatus === "pass"));
  assert.ok(result.actionRules.some((item) => item.auditStatus === "warn"));
  assert.ok(result.actionRules.some((item) => item.auditStatus === "fail"));
  assert.ok(result.pidanDecisionChecklist.length >= 4);
  assert.ok(Array.isArray(result.actionFilters.actionId));
  assert.ok(Array.isArray(result.actionFilters.decisionGate));
  assert.ok(Array.isArray(result.actionFilters.blockedNextState));
  assert.ok(Array.isArray(result.actionFilters.requiredRepairType));
  assert.equal(result.boundary.runtimeTouched, false);
});

test("task007 建包期 API 应返回最小复核动作合同", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/governance-review-action-contract", {
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.aggregateDecision.decision, "open_human_review");
  assert.equal(response.body.actionQueues.humanReviewQueue.length, 4);
  assert.ok(Array.isArray(response.body.rowActionDecisions));
  assert.ok(Array.isArray(response.body.actionRules));
  assert.ok(Array.isArray(response.body.pidanDecisionChecklist));
  assert.equal("reviewRows" in response.body, false);
});
