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

test("task001 治理知识视图应优先保留现役基线、裁决、复验证据", async () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-governance-seed-"));
  const projectRoot = path.resolve(__dirname, "..");
  const agent = createKeplerDkbAgent({
    projectRoot,
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runGovernancePackSeed({
    outputDir,
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.equal(result.generatedBy, "Kepler");
  assert.equal(result.boundaryAnswers.knowledgeViewVsRuntime, "这次输出是在补知识视图和建包期能力，不是补运行期能力。");
  assert.equal(result.corpus.internalKnowledgeEntryCount >= 6, true);
  assert.ok(result.requiredOutputs.architecture_baseline_view.items.length >= 3);
  assert.ok(result.requiredOutputs.architecture_baseline_view.items.every((item) => item.knowledgeTier === "tier_1_foundation"));
  assert.ok(result.requiredOutputs.task_decision_view.items.some((item) => item.docType === "治理任务总线" || item.knowledgeTier === "tier_2_decision"));
  assert.ok(result.requiredOutputs.validation_evidence_view.items.every((item) => item.knowledgeTier === "tier_2_validation"));
  assert.ok(result.requiredOutputs.governance_buildtime_view.items.some((item) => ["dkb", "pde", "governance", "pack"].includes(item.modulePrimary)));
  assert.equal(result.requiredOutputs.internal_governance_knowledge_zone_view.categoryCount >= 6, true);
  assert.ok(result.requiredOutputs.internal_governance_knowledge_zone_view.items.some((item) => item.docType === "模块职责"));
  assert.equal(result.requiredOutputs.pack_prd_draft.packCandidate.packId, "tados-project-governance");
  assert.equal(result.requiredOutputs.pde_input_contract_seed.packCandidate.packId, "tados-project-governance");
  assert.equal(result.requiredOutputs.pde_input_contract_seed.workbenchViews.internal_governance_knowledge_zone_view.categoryCount >= 6, true);
  assert.equal(result.requiredOutputs.pde_input_contract_seed.pdeTasks.policyContextInput.length >= 6, true);
  assert.ok(result.requiredOutputs.pde_input_contract_seed.pdeTasks.policyContextInput.every((item) => item.evidenceRefs.length >= 1));
  assert.ok(result.requiredOutputs.pde_input_contract_seed.workbenchViews.evidence_trace_view.length >= 1);
  assert.equal(fs.existsSync(path.join(outputDir, "governance-pack-prd-draft.json")), true);
  assert.equal(fs.existsSync(path.join(outputDir, "governance-pde-input-contract-seed.json")), true);
  assert.equal(fs.existsSync(path.join(outputDir, "internal-governance-knowledge-zone-view.json")), true);
});

test("task001 治理检索应让主链边界优先命中 foundation，让天气义务优先命中裁决与复验", async () => {
  const projectRoot = path.resolve(__dirname, "..");
  const agent = createKeplerDkbAgent({
    projectRoot,
    embeddingClient: createFakeEmbeddingClient()
  });
  const seed = await agent.runGovernancePackSeed();

  const boundaryTop = seed.retrievalProfiles.architecture.results[0];
  const obligationTopTwo = seed.retrievalProfiles.decision.results.slice(0, 2);
  const internalKnowledgeTop = seed.retrievalProfiles.internalKnowledge.results[0];

  assert.equal(boundaryTop.metadata.knowledgeTier, "tier_1_foundation");
  assert.equal(boundaryTop.metadata.status, "active");
  assert.ok(obligationTopTwo.every((item) => ["tier_2_decision", "tier_2_validation"].includes(item.metadata.knowledgeTier)));
  assert.ok(obligationTopTwo.every((item) => item.metadata.status === "active"));
  assert.equal(internalKnowledgeTop.metadata.sourceType, "internal_governance_knowledge");
});

test("task001 建包期 API 应返回治理知识视图与 Pack 种子", async (t) => {
  const server = createApp({
    dkbAgent: createKeplerDkbAgent({
      projectRoot: path.resolve(__dirname, ".."),
      embeddingClient: createFakeEmbeddingClient()
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/governance-pack-seed", {
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.generatedBy, "Kepler");
  assert.ok(response.body.requiredOutputs.architecture_baseline_view.items.length >= 1);
  assert.ok(response.body.requiredOutputs.internal_governance_knowledge_zone_view.items.length >= 6);
  assert.equal(response.body.requiredOutputs.pack_prd_draft.packCandidate.packId, "tados-project-governance");
  assert.equal(response.body.requiredOutputs.pde_input_contract_seed.schemaVersion, "tad_os_pde_input_contract_v1");
  assert.equal(response.body.requiredOutputs.pde_input_contract_seed.pdeTasks.policyContextInput.length >= 6, true);
  assert.ok(response.body.retrievalProfiles.internalKnowledge.results.length >= 1);
});
