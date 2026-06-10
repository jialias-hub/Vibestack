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

test("task011 view model 应生成前端展示合同并隐藏首页内部字段", async () => {
  const agent = createAgent();
  const result = await agent.runGovernanceWorkbenchViewModel({
    sampleSource: "custom_input",
    samples: buildMixedSamples()
  });

  assert.equal(result.schemaVersion, "tad_os_governance_workbench_view_model_v1");
  assert.equal(result.headline.status, "blocked");
  assert.ok(!/open_human_review|request_clarification_before_dispatch|return_failed_samples/u.test(JSON.stringify(result.headline)));
  assert.deepEqual(result.actionGroups.map((item) => item.group), [
    "reviewable",
    "needs_evidence",
    "needs_boundary",
    "return_for_correction"
  ]);
  assert.deepEqual(result.actionGroups.map((item) => item.label), [
    "可复核",
    "补证据",
    "澄清边界",
    "退回修正"
  ]);
  assert.ok(result.outputs.every((item) => typeof item.reason === "string" && item.reason.length > 0));
  assert.ok(result.outputs.every((item) => item.nextAction && item.nextAction.label));
  assert.ok(result.outputs.every((item) => item.evidenceDigest && typeof item.evidenceDigest.count === "number"));
  assert.ok(result.riskFocus.length <= 3);
  assert.equal(result.technicalDiagnostics.collapsedByDefault, true);

  const homeFields = JSON.stringify({
    headline: result.headline,
    actionGroups: result.actionGroups,
    riskFocus: result.riskFocus,
    outputs: result.outputs,
    evidenceSummary: result.evidenceSummary,
    evidenceIndex: result.evidenceIndex
  });
  assert.ok(!/checkId/u.test(homeFields));
  assert.ok(!/decisionGate/u.test(homeFields));
  assert.ok(!/knowledgeTier/u.test(homeFields));
});

test("task011 四类动作分组与证据摘要应按用户语言生成", async () => {
  const agent = createAgent();
  const result = await agent.runGovernanceWorkbenchViewModel({
    sampleSource: "custom_input",
    samples: buildMixedSamples()
  });

  const groupMap = new Map(result.actionGroups.map((item) => [item.group, item]));
  assert.equal(groupMap.get("reviewable").count, 1);
  assert.equal(groupMap.get("needs_evidence").count, 1);
  assert.equal(groupMap.get("needs_boundary").count, 1);
  assert.equal(groupMap.get("return_for_correction").count, 1);
  assert.match(groupMap.get("needs_evidence").summary, /补证据/u);
  assert.match(groupMap.get("needs_boundary").summary, /澄清边界/u);
  assert.equal(result.evidenceSummary.outputsWithEvidence, 2);
  assert.equal(result.evidenceSummary.outputsMissingKeyEvidence, 2);
  assert.ok(result.evidenceIndex.every((item) => !("content" in item)));
  assert.ok(result.evidenceIndex.every((item) => !("body" in item)));
});

test("task011 技术诊断应保留内部检查信息，但首页只展示轻量字段", async () => {
  const agent = createAgent();
  const result = await agent.runGovernanceWorkbenchViewModel({
    sampleSource: "custom_input",
    samples: buildMixedSamples()
  });

  assert.equal(result.technicalDiagnostics.snapshot.boundary.runtimeTouched, false);
  assert.ok(result.technicalDiagnostics.snapshot.boundary.excludedLayers.includes("PMA"));
  assert.ok(result.technicalDiagnostics.snapshot.boundary.excludedLayers.includes("TR"));
  assert.ok(result.technicalDiagnostics.outputs.some((item) => Array.isArray(item.failedChecks)));
  assert.ok(result.technicalDiagnostics.outputs.some((item) => Array.isArray(item.warnedChecks)));
  assert.ok(result.technicalDiagnostics.rawFieldHints.internalFieldsHiddenFromHome.includes("decisionGate"));
  assert.ok(result.technicalDiagnostics.rawFieldHints.internalFieldsHiddenFromHome.includes("checkId"));
});

test("task011 API 应返回轻量 view model，不返回 detailedAudits 或原始证据正文", async (t) => {
  const server = createApp({
    dkbAgent: createAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/governance-workbench-view-model", {
    maxSamples: 8,
    sampleSource: "agent_bus",
    embedding: {
      enabled: false
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_governance_workbench_view_model_v1");
  assert.equal("detailedAudits" in response.body, false);
  assert.equal("rowActionDecisions" in response.body, false);
  assert.equal("actionQueues" in response.body, false);
  assert.ok(Array.isArray(response.body.outputs));
  assert.ok(Array.isArray(response.body.actionGroups));
  assert.ok(Array.isArray(response.body.evidenceIndex));
  assert.ok(response.body.evidenceIndex.every((item) => !("content" in item)));
  assert.ok(response.body.evidenceIndex.every((item) => !("body" in item)));
});
