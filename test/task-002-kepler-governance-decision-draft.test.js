const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createKeplerDkbAgent } = require("../modules/dkb");
const { createApp } = require("../api/server");

function createFakeEmbeddingClient() {
  const lexicons = [
    ["主链", "边界", "宪法", "基线", "架构", "pack"],
    ["天气", "义务", "obligation", "repair", "裁决", "runtime"],
    ["复验", "验收", "验证", "evidence", "Tracewatch"],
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

test("task002 治理知识视图应能提炼出三类规则候选与 decision rubric", async () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-governance-decision-"));
  const agent = createKeplerDkbAgent({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runGovernanceDecisionDraft({
    outputDir,
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  const outputTypes = new Set(result.ruleCandidateView.map((item) => item.outputType));
  assert.equal(result.generatedBy, "Kepler");
  assert.deepEqual(Array.from(outputTypes).sort(), [
    "acceptance_conclusion",
    "architecture_judgment",
    "task_dispatch"
  ]);
  assert.ok(result.ruleCandidateView.every((item) => item.evidenceRefs.length >= 1));
  assert.ok(result.ruleCandidateView.every((item) => item.derivation.fromViews.length >= 1));
  assert.equal(result.decisionRubric.baseEvidencePriority[0].knowledgeTier, "tier_1_foundation");
  assert.equal(result.decisionRubric.outputSpecificPriority.acceptance_conclusion[0], "tier_2_validation");
  assert.equal(result.decisionRubric.historyDowngradeRule.ruleId, "history_never_overrides_active");
  assert.equal(result.pdeInputContract.workbenchViews.rule_candidate_view.length, result.ruleCandidateView.length);
  assert.equal(result.pdeInputContract.pdeTasks.policyContextInput.length >= 6, true);
  assert.ok(result.ruleCandidateView.some((item) => item.derivation.fromViews.includes("internal_governance_knowledge_zone_view")));
  assert.ok(result.ruleCandidateView.some((item) => item.candidateRuleId === "gov_rule_architecture_naming_alignment_v1"));
  assert.equal(result.compiledGovernancePackSeed.targetLayer, "DPF");
  assert.equal(result.compiledGovernancePackSeed.dpfInputSeed.seedType, "governance_pack_rule_seed");
  assert.equal(fs.existsSync(path.join(outputDir, "governance-compiled-pack-seed.json")), true);
});

test("task002 治理 Pack 的 DPF 种子草案应保留证据来源，不生成空结论", async () => {
  const agent = createKeplerDkbAgent({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runGovernanceDecisionDraft({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.ok(result.compiledGovernancePackSeed.compiledRuleCandidates.length >= 3);
  assert.ok(result.compiledGovernancePackSeed.compiledRuleCandidates.every((item) => item.evidenceRefs.length >= 1));
  assert.ok(result.compiledGovernancePackSeed.compiledRuleCandidates.every((item) => item.statement));
  assert.ok(result.compiledGovernancePackSeed.dpfInputSeed.ruleInventory.every((item) => item.evidenceRefCount >= 1));
  assert.ok(result.packPrdDraft.dpfInputSeed.packCompileStrategyDraft.requiresPdeFormalization);
});

test("task002 建包期 API 应返回治理决策草案与 DPF 种子", async (t) => {
  const server = createApp({
    dkbAgent: createKeplerDkbAgent({
      projectRoot: path.resolve(__dirname, ".."),
      embeddingClient: createFakeEmbeddingClient()
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/governance-decision-draft", {
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.generatedBy, "Kepler");
  assert.ok(response.body.ruleCandidateView.length >= 3);
  assert.equal(response.body.decisionRubric.schemaVersion, "tad_os_governance_decision_rubric_v1");
  assert.equal(response.body.compiledGovernancePackSeed.schemaVersion, "tad_os_governance_compiled_pack_seed_v1");
  assert.equal(response.body.pdeInputContract.workbenchViews.rule_candidate_view.length, response.body.ruleCandidateView.length);
  assert.ok(response.body.ruleCandidateView.some((item) => item.derivation.fromViews.includes("internal_governance_knowledge_zone_view")));
});
