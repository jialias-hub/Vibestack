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

test("task003 三类治理能力应整理成明确 compile contract", async () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-governance-contract-"));
  const agent = createKeplerDkbAgent({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runGovernanceCompileContract({
    outputDir,
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  const contracts = result.compileContract.capabilityContracts;
  assert.equal(result.generatedBy, "Kepler");
  assert.equal(result.compileContract.schemaVersion, "tad_os_governance_compile_contract_v1");
  assert.deepEqual(contracts.map((item) => item.outputType).sort(), [
    "acceptance_conclusion",
    "architecture_judgment",
    "task_dispatch"
  ]);
  assert.ok(contracts.every((item) => item.sourceEvidenceRefs.length >= 1));
  assert.ok(contracts.every((item) => item.evidencePriority.length >= 1));
  assert.ok(contracts.every((item) => item.conflictHandling.length >= 1));
  assert.ok(contracts.every((item) => item.appliesTo.reviewStage));
  assert.equal(fs.existsSync(path.join(outputDir, "governance-compile-contract.json")), true);
});

test("task003 可审核 Pack 草案应保留候选到合同映射与冲突说明", async () => {
  const agent = createKeplerDkbAgent({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runGovernanceCompileContract({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.ok(result.compileContract.candidateToContractMapping.length >= 3);
  assert.ok(result.reviewBundle.auditableRuleGroups.length >= 3);
  assert.ok(result.reviewBundle.conflictNotes.length >= 3);
  assert.equal(result.formalPackDraftBundle.reviewStatus, "candidate_for_formal_pack_review");
  assert.ok(result.formalPackDraftBundle.reviewChecklist.length >= 4);
  assert.equal(result.pdeInputContract.compileContract.schemaVersion, "tad_os_governance_compile_contract_v1");
});

test("task003 建包期 API 应返回 compile contract 与可审核 Pack 草案", async (t) => {
  const server = createApp({
    dkbAgent: createKeplerDkbAgent({
      projectRoot: path.resolve(__dirname, ".."),
      embeddingClient: createFakeEmbeddingClient()
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/governance-compile-contract", {
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.compileContract.schemaVersion, "tad_os_governance_compile_contract_v1");
  assert.equal(response.body.formalPackDraftBundle.schemaVersion, "tad_os_governance_pack_draft_bundle_v1");
  assert.ok(response.body.compileContract.capabilityContracts.every((item) => item.sourceEvidenceRefs.length >= 1));
});
