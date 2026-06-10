"use strict";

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
    ["合规", "资质", "审核", "证据", "规则"],
    ["复核", "流程", "清单", "验收", "补充"],
    ["业务", "资料", "项目", "行业", "场景"],
    ["限制", "约束", "不得", "冲突", "边界"]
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

function createMaturityVault(baseDir, options = {}) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-dkb-maturity-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  const tenantId = options.tenantId || "zhuoyi";
  const projectId = options.projectId || "enterprise_growth";
  const domainId = options.domainId || "channel_strategy";

  fs.writeFileSync(path.join(vaultDir, "notes", "rules.md"), `---
title: 渠道资料规则
tenantId: ${tenantId}
projectId: ${projectId}
domainId: ${domainId}
authorityLevel: A
tags:
  - rules
  - channel
---
# 规则
应当先确认资料来源，再整理企业客户分层规则。
所有结论都需要保留证据摘要和来源追溯。
不得把候选规则直接写入正式 Pack。`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "constraints.md"), `---
title: 交付边界
tenantId: ${tenantId}
projectId: ${projectId}
domainId: ${domainId}
authorityLevel: B
tags: [constraints]
---
# 约束
必须保留人工复核清单。
不能跳过证据补充。
需要在验收前完成边界确认。`, "utf8");

  return vaultDir;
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

test("task116 最小资料输入也能生成 DKB 成熟基线", async () => {
  const agent = createKeplerDkbAgent();
  const vaultDir = createMaturityVault(os.tmpdir());
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-dkb-maturity-output-"));

  const result = await agent.buildDkbMaturityBaseline({
    sourceRoot: vaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "enterprise_growth",
      domainId: "channel_strategy",
      collectionId: "enterprise_growth_channel_docs"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    },
    outputDir
  });

  assert.equal(result.baseline.schemaVersion, "tad_os_dkb_maturity_baseline_v1");
  assert.equal(result.summary.maturityLabel, "成熟前置链 DKB");
  assert.equal(result.baseline.sourceLayer.sourceDocumentCount, 2);
  assert.equal(result.baseline.knowledgeLayer.knowledgeScope.tenantId, "zhuoyi");
  assert.equal(result.baseline.retrievalLayer.retrievalStatus, "keyword_ready");
  assert.ok(result.baseline.productBridge.pdeDecision.trustLayerSummary);
  assert.equal(result.baseline.productBridge.pdeDecision.trustLayerSummary.sourceLayer.sourceDocumentCount, 2);
  assert.equal(result.baseline.productBridge.dpfCandidate.trustLayerSummary.compilationLayer.candidateChangeCount, 0);
  assert.equal(result.baseline.productBridge.dpfCandidate.sourceCandidateCompilationQueueCount, 0);
  assert.equal(result.baseline.productBridge.dpfCandidate.consumedDecisionCount, 0);
  assert.equal(result.baseline.productBridge.dpfCandidate.queueIntegrityPassed, true);
  assert.equal(result.baseline.productBridge.businessKnowledgeBase.prdBridgeReady, true);
  assert.equal(result.baseline.productBridge.dpaAssembly.compilationGateStatus, "blocked_by_dpf_patch_gate");
  assert.equal(result.baseline.productBridge.dpaAssembly.assetGraphNodeCount > 0, true);
  assert.equal(result.baseline.productBridge.dpaAssembly.assetGraphEdgeCount > 0, true);
  assert.equal(result.baseline.productBridge.deliveryContracts.formalAdmissionStatus, "blocked_for_registry_admission");
  assert.equal(result.baseline.productBridge.deliveryContracts.registryDescriptorCount, 0);
  assert.equal(result.baseline.productBridge.deliveryContracts.pendingGovernanceGateCount, 0);
  assert.equal(typeof result.baseline.productBridge.deliveryContracts.unboundBindingCount, "number");
  assert.equal(result.baseline.governanceLayer.humanReviewRequired, true);
  assert.equal(result.baseline.memoryAndStorage.persistenceMode, "file_backed");
  assert.equal(result.baseline.safetyBoundary.canEnterRuntimeMainline, false);
  assert.ok(result.baseline.nextBuildPhases.length >= 5);
  assert.ok(result.baseline.memoryAndStorage.persistedArtifacts.includes("dpa-pack-blueprint-candidate.json"));
  assert.ok(result.baseline.memoryAndStorage.persistedArtifacts.includes("dpa-delivery-contract-gate.json"));
  assert.equal(fs.existsSync(path.join(outputDir, "dkb-maturity-baseline.json")), true);
});

test("task116 API 可返回带向量检索状态的 DKB 成熟基线", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-dkb-maturity-api-"));
  const vaultDir = createMaturityVault(tempRoot);
  const server = createApp({
    dkbAgent: createKeplerDkbAgent({
      embeddingClient: createFakeEmbeddingClient()
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/maturity-baseline", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "enterprise_growth",
      domainId: "channel_strategy",
      collectionId: "enterprise_growth_channel_docs"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    },
    query: "合规 证据 复核 边界",
    topK: 4,
    embedding: {
      enabled: true
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.baseline.schemaVersion, "tad_os_dkb_maturity_baseline_v1");
  assert.equal(response.body.summary.maturityLabel, "可用前置链 DKB");
  assert.equal(response.body.baseline.retrievalLayer.vectorIndex.enabled, true);
  assert.equal(response.body.baseline.retrievalLayer.retrievalSnapshot.query, "合规 证据 复核 边界");
  assert.ok(response.body.baseline.productBridge.pdeDecision.trustLayerSummary);
  assert.equal(response.body.baseline.productBridge.pdeDecision.policyContextCount >= 3, true);
  assert.ok(response.body.capabilityStatus.some((item) => item.capabilityId === "knowledge_object_layer" && item.status === "ready"));
  assert.ok(response.body.capabilityStatus.some((item) => item.capabilityId === "dpa_bridge" && item.status === "partial"));
  assert.ok(response.body.capabilityStatus.some((item) => item.capabilityId === "delivery_contract_bundle"));
  assert.ok(response.body.capabilityStatus.some((item) => item.capabilityId === "external_agent_harness"));
  assert.ok(response.body.maturityGaps.some((item) => item.gapId === "agent_harness_contract_missing"));
});

test("task116 成熟基线产出的 PDE 输入契约会附带规则生命周期引用", async () => {
  const agent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient()
  });
  const vaultDir = createMaturityVault(os.tmpdir());
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-dkb-maturity-lifecycle-"));

  await agent.buildDkbMaturityBaseline({
    sourceRoot: vaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "enterprise_growth",
      domainId: "channel_strategy",
      collectionId: "enterprise_growth_channel_docs"
    },
    query: "合规 证据 复核 边界",
    topK: 4,
    embedding: {
      enabled: true
    },
    outputDir
  });

  const pdeInputContract = JSON.parse(
    fs.readFileSync(path.join(outputDir, "pde-input-contract.json"), "utf8")
  );
  const buildStrategyDraft = JSON.parse(
    fs.readFileSync(path.join(outputDir, "pde-build-strategy-draft.json"), "utf8")
  );
  const lifecycleAwareRule = pdeInputContract.pdeTasks.ruleStrategyInput.find((item) => item.lifecycleRef);
  const governanceLoopAwareRule = pdeInputContract.pdeTasks.ruleStrategyInput.find((item) => item.governanceLoopRef);

  assert.ok(lifecycleAwareRule);
  assert.ok(lifecycleAwareRule.lifecycleRef.sourceCandidateId);
  assert.ok(lifecycleAwareRule.lifecycleRef.sourceCandidateStatus);
  assert.ok(lifecycleAwareRule.lifecycleRef.certificationState);
  assert.ok(lifecycleAwareRule.lifecycleRef.adoptionReadinessState);
  assert.ok(Object.prototype.hasOwnProperty.call(lifecycleAwareRule.lifecycleRef, "adoptionStrategyState"));
  assert.ok(Object.prototype.hasOwnProperty.call(lifecycleAwareRule.lifecycleRef, "registryPresenceStatus"));
  assert.ok(lifecycleAwareRule.lifecycleRef.sourceAuthorityTier);
  assert.ok(Array.isArray(lifecycleAwareRule.lifecycleRef.governanceQueueTags));
  assert.ok(governanceLoopAwareRule);
  assert.ok(governanceLoopAwareRule.governanceLoopRef.currentStage);
  assert.ok(governanceLoopAwareRule.governanceLoopRef.loopState);
  assert.ok(governanceLoopAwareRule.governanceLoopRef.certificationState);
  assert.ok(governanceLoopAwareRule.governanceLoopRef.adoptionReadinessState);
  assert.ok(Object.prototype.hasOwnProperty.call(governanceLoopAwareRule.governanceLoopRef, "adoptionStrategyState"));
  assert.ok(Object.prototype.hasOwnProperty.call(governanceLoopAwareRule.governanceLoopRef, "registryPresenceStatus"));
  assert.ok(governanceLoopAwareRule.governanceLoopRef.sourceAuthorityTier);
  assert.ok(Array.isArray(governanceLoopAwareRule.governanceLoopRef.taskRefs));
  assert.equal(typeof governanceLoopAwareRule.governanceLoopRef.taskRefCount, "number");
  assert.equal(Array.isArray(governanceLoopAwareRule.governanceLoopRef.sampleTaskRefs), true);
  assert.equal(typeof governanceLoopAwareRule.governanceLoopRef.taskTypeDistribution, "object");
  assert.equal(typeof governanceLoopAwareRule.governanceLoopRef.taskStateDistribution, "object");
  assert.ok(Array.isArray(governanceLoopAwareRule.governanceLoopRef.consumerScopes));
  assert.ok(buildStrategyDraft.policyContextSummary);
  assert.equal(
    buildStrategyDraft.policyContextSummary.contextCount,
    pdeInputContract.pdeTasks.policyContextInput.length
  );
  assert.ok(pdeInputContract.pdeTasks.policyContextInput.some((item) => item.contextId === "policy_context_knowledge_admission"));
  assert.ok(pdeInputContract.pdeTasks.policyContextInput.some((item) => item.contextId === "policy_context_compilation_readiness"));
  assert.ok(pdeInputContract.pdeTasks.policyContextInput.some((item) => item.contextId === "policy_context_governance_dispatch"));
  assert.ok(pdeInputContract.pdeTasks.policyContextInput.some((item) => item.contextId === "policy_context_traceability_scope"));
  assert.ok(buildStrategyDraft.candidateDecisions.every((item) => Array.isArray(item.policyContextRefs)));
});

test("task116 DKB 成熟基线模块不直接引用运行期主链路径", () => {
  const filePath = path.resolve(__dirname, "../modules/dkb/product/dkb-maturity-baseline.js");
  const fileContent = fs.readFileSync(filePath, "utf8");

  assert.equal(/modules\/pma\//u.test(fileContent), false);
  assert.equal(/modules\/tr\//u.test(fileContent), false);
  assert.equal(/modules\/runtime-v2\//u.test(fileContent), false);
});
