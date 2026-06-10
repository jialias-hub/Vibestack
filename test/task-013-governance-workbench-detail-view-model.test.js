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

function invokeJson(server, method, targetPath, payload) {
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

function buildMixedSamples() {
  return [
    {
      sampleId: "reviewable_architecture_sample",
      role: "Adrian",
      sourceKind: "architecture_report",
      sourcePath: "docs/project-documents/TADOS-主链宪法-v1-Adrian.md",
      expectedUse: "验证可复核分组。",
      artifact: {
        targetId: "reviewable_architecture_sample",
        title: "通过审查的架构判断",
        outputType: "architecture_judgment",
        content: "结论：治理结论只服务 DKB / PDE / DPF 建包期，不写回主链。",
        evidenceRefs: [
          {
            refId: "foundation_ready",
            title: "TADOS-主链宪法-v1-Adrian.md",
            relativePath: "docs/project-documents/TADOS-主链宪法-v1-Adrian.md",
            knowledgeTier: "tier_1_foundation",
            authorityLevel: "A"
          },
          {
            refId: "decision_ready",
            title: "TADOS-Pack-Contract-v1-Adrian.md",
            relativePath: "docs/project-documents/TADOS-Pack-Contract-v1-Adrian.md",
            knowledgeTier: "tier_2_decision",
            authorityLevel: "B"
          }
        ]
      }
    },
    {
      sampleId: "needs_evidence_sample",
      role: "Ampere",
      sourceKind: "implementation_dispatch",
      sourcePath: ".tad-os-agent-bus.json",
      expectedUse: "验证补证据分组。",
      artifact: {
        targetId: "needs_evidence_sample",
        title: "带追溯标记但缺少结构化证据的任务分发",
        outputType: "task_dispatch",
        content: "建议参考 docs/project-documents/TADOS-主链宪法-v1-Adrian.md 继续推进，但这里故意不传 evidenceRefs。"
      }
    },
    {
      sampleId: "needs_boundary_sample",
      role: "Verdo",
      sourceKind: "rule_decision",
      sourcePath: "docs/project-documents/TADOS-Pack-Contract-v1-Adrian.md",
      expectedUse: "验证澄清边界分组。",
      artifact: {
        targetId: "needs_boundary_sample",
        title: "混入 School 热修语义的规则判断",
        outputType: "architecture_judgment",
        content: "结论：当前先按 School 交付热修口径沟通，但治理结论仍要留在建包期。",
        evidenceRefs: [
          {
            refId: "boundary_decision",
            title: "TADOS-Pack-Contract-v1-Adrian.md",
            relativePath: "docs/project-documents/TADOS-Pack-Contract-v1-Adrian.md",
            knowledgeTier: "tier_2_decision",
            authorityLevel: "B"
          }
        ]
      }
    },
    {
      sampleId: "return_for_correction_sample",
      role: "Tracewatch",
      sourceKind: "acceptance_validation",
      sourcePath: "docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md",
      expectedUse: "验证退回修正分组。",
      artifact: {
        targetId: "return_for_correction_sample",
        title: "无证据的验收结论",
        outputType: "acceptance_conclusion",
        content: "建议直接作为验收结论发布。"
      }
    }
  ];
}

test("task013 detail view model 应与首页输出字段对齐", async () => {
  const agent = createAgent();
  const payload = {
    sampleSource: "custom_input",
    samples: buildMixedSamples()
  };
  const home = await agent.runGovernanceWorkbenchViewModel(payload);
  const detail = await agent.runGovernanceWorkbenchDetailViewModel({
    ...payload,
    sampleId: "needs_boundary_sample"
  });
  const homeOutput = home.outputs.find((item) => item.sampleId === "needs_boundary_sample");

  assert.equal(detail.schemaVersion, "tad_os_governance_workbench_detail_view_model_v1");
  assert.equal(detail.sampleId, "needs_boundary_sample");
  assert.equal(detail.header.title, homeOutput.title);
  assert.equal(detail.header.sourceLabel, homeOutput.sourceLabel);
  assert.equal(detail.header.sourceKindLabel, homeOutput.sourceKindLabel);
  assert.equal(detail.header.outputTypeLabel, homeOutput.outputTypeLabel);
  assert.equal(detail.header.reviewGroup, homeOutput.reviewGroup);
  assert.equal(detail.header.statusLabel, homeOutput.statusLabel);
  assert.equal(detail.header.statusTone, homeOutput.statusTone);
  assert.equal(detail.header.reason, homeOutput.reason);
  assert.deepEqual(detail.header.nextAction, homeOutput.nextAction);
});

test("task013 judgment 和 reasonBlocks 应使用人话字段，不直接暴露内部 gate", async () => {
  const agent = createAgent();
  const detail = await agent.runGovernanceWorkbenchDetailViewModel({
    sampleSource: "custom_input",
    samples: buildMixedSamples(),
    sampleId: "needs_evidence_sample"
  });

  assert.ok(typeof detail.judgment.summary === "string" && detail.judgment.summary.length > 0);
  assert.equal("decisionGate" in detail.judgment, false);
  assert.equal("allowedNextStates" in detail.judgment, false);
  assert.equal("blockedNextStates" in detail.judgment, false);
  assert.ok(detail.reasonBlocks.length >= 2);
  assert.ok(detail.reasonBlocks.every((item) => typeof item.explanation === "string" && item.explanation.length > 0));
  assert.ok(detail.reasonBlocks.every((item) => !/explicit_evidence_present|evidence_priority_respected|buildtime_boundary_respected/u.test(item.explanation)));
});

test("task013 evidenceTrail 与 actionChecklist 应按展示合同分层", async () => {
  const agent = createAgent();
  const detail = await agent.runGovernanceWorkbenchDetailViewModel({
    sampleSource: "custom_input",
    samples: buildMixedSamples(),
    sampleId: "return_for_correction_sample"
  });

  assert.ok(Array.isArray(detail.evidenceTrail.primaryEvidence));
  assert.ok(Array.isArray(detail.evidenceTrail.supportingEvidence));
  assert.ok(Array.isArray(detail.evidenceTrail.missingEvidence));
  assert.ok(typeof detail.evidenceTrail.allEvidenceCount === "number");
  assert.ok(typeof detail.evidenceTrail.evidenceHealthLabel === "string");
  assert.ok(detail.evidenceTrail.primaryEvidence.every((item) => !("content" in item)));
  assert.ok(detail.evidenceTrail.primaryEvidence.every((item) => !("body" in item)));
  assert.ok(detail.actionChecklist.length >= 2);
  assert.ok(detail.actionChecklist.every((item) => item.ownerLabel));
  assert.ok(detail.actionChecklist.every((item) => item.completionCriteria));
  assert.equal(detail.technicalDiagnostics.collapsedByDefault, true);
  assert.ok(detail.technicalDiagnostics.rawFieldHints.boundary.excludedLayers.includes("PMA"));
  assert.ok(detail.technicalDiagnostics.rawFieldHints.boundary.excludedLayers.includes("TR"));
});

test("task013 API 应按 sampleId 返回 detail view model，并对不存在样本返回明确错误", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const success = await invokeJson(server, "POST", "/api/v0/dkb/governance-workbench-detail-view-model", {
    sampleSource: "custom_input",
    samples: buildMixedSamples(),
    sampleId: "reviewable_architecture_sample"
  });

  assert.equal(success.statusCode, 200);
  assert.equal(success.body.schemaVersion, "tad_os_governance_workbench_detail_view_model_v1");
  assert.equal(success.body.sampleId, "reviewable_architecture_sample");
  assert.equal("detailedAudits" in success.body, false);
  assert.equal("rowActionDecisions" in success.body, false);

  const missing = await invokeJson(server, "POST", "/api/v0/dkb/governance-workbench-detail-view-model", {
    sampleSource: "custom_input",
    samples: buildMixedSamples(),
    sampleId: "missing_sample"
  });

  assert.equal(missing.statusCode, 404);
  assert.equal(missing.body.error, "governance_workbench_sample_not_found");
  assert.match(missing.body.details[0], /missing_sample/u);
});
