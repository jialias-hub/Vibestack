const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const {
  createKeplerDkbAgent,
  ingestObsidianMarkdownDirectory,
  buildKnowledgeChunks,
  buildKnowledgeIndex,
  retrieveEvidence,
  draftPdeInputContract,
  buildSourceRegistry
} = require("../modules/dkb");
const { createApp } = require("../api/server");
const pdeInputContractSchema = require("../modules/dkb/schemas/pde-input-contract-v1.schema.json");

function createFakeEmbeddingClient() {
  const lexicons = [
    ["合规", "资质", "审核", "证据", "禁用", "红线"],
    ["流程", "上线", "清单", "接入", "步骤"],
    ["失败", "反例", "坏例", "误导", "兜底"],
    ["主题", "规则", "策略", "受众", "场景"]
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

function createWorkbenchVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-pde-input-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "industrial-compliance.md"), `---
title: 工业合规 Pack 原料
tags:
  - industrial
  - compliance
authorityLevel: A
domain: industrial
topic: compliance_review
audience: sales_ops
timeWindow: launch_phase
riskPriority: high
---
# 背景
需要把产品资质、禁用表述、审核红线整理成 Pack 的建包输入。

## 规则要点
不得虚构资质，不得承诺未经验证的效果。
所有结论都需要保留来源链接和证据摘要。`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "theme-strategy.md"), `---
title: 主题策略参考
tags: [theme, strategy]
authorityLevel: B
domain: industrial
topic: launch_enablement
audience: implementation
timeWindow: onboarding
---
# 主题划分
不同阶段需要不同主题视图，避免把所有知识混成一个包。

## 策略要求
PDE 需要先判断哪些主题进入正式 build strategy。`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "failure-samples.md"), `---
title: 失败样本记录
tags: [failure, negative]
authorityLevel: B
domain: industrial
topic: compliance_review
---
# 失败样本
反例：把未验证的效果写成既定结论，会误导用户。

## 限制
不要把检索结果直接当成请求期默认兜底。`, "utf8");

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
    process.nextTick(() => {
      request.end(body);
    });
  });
}

test("task040 Markdown/Obsidian 输入应稳定生成 pde_input_contract", async () => {
  const vaultDir = createWorkbenchVault(os.tmpdir());
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-pde-output-"));
  const agent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "note"
    },
    embedding: {
      enabled: true
    },
    query: "合规 主题 失败 反例 策略",
    topK: 6,
    packCandidate: {
      packId: "industrial-trust-pack",
      packName: "工业可信内容 Pack",
      domain: "industrial"
    },
    outputDir
  });

  assert.equal(result.pdeInputContract.schemaVersion, "tad_os_pde_input_contract_v1");
  assert.equal(result.pdeInputContract.ownerLayer, "DKB");
  assert.equal(result.pdeInputContract.targetLayer, "PDE");
  assert.deepEqual(result.pdeInputContract.downstreamConsumers, ["PDE", "DPF"]);
  assert.ok(result.pdeInputContract.sourceDocuments.length >= 2);
  assert.ok(result.pdeInputContract.sourceDocuments.every((item) => item.checksum));
  assert.ok(result.pdeInputContract.knowledgeChunks.length >= 2);
  assert.equal(Array.isArray(result.pdeInputContract.retrievalResult.results), false);
  assert.ok(result.pdeInputContract.retrievalResult.sourceCount >= 1);
  assert.ok(result.pdeInputContract.retrievalResult.chunkCount >= 1);
  assert.ok(result.pdeInputContract.workbenchViews.theme_view.length >= 1);
  assert.ok(result.pdeInputContract.workbenchViews.rule_candidate_view.length >= 1);
  assert.ok(result.pdeInputContract.workbenchViews.failure_case_view.length >= 1);
  assert.ok(result.pdeInputContract.workbenchViews.evidence_trace_view.length >= 1);
  assert.ok(result.pdeInputContract.workbenchViews.evidence_trace_view[0].originPath);
  assert.ok(Array.isArray(result.pdeInputContract.pdeTasks.policyContextInput));
  assert.equal(result.pdeInputContract.pdeTasks.policyContextInput.length >= 3, true);
  assert.ok(result.pdeInputContract.pdeTasks.policyContextInput[0].contextId);
  assert.ok(result.pdeInputContract.pdeTasks.policyContextInput[0].categoryId);
  assert.ok(Array.isArray(result.pdeInputContract.pdeTasks.policyContextInput[0].intendedOutputs));
  assert.ok(Array.isArray(result.pdeInputContract.pdeTasks.policyContextInput[0].sourceRefs));
  assert.ok(Array.isArray(result.pdeInputContract.pdeTasks.policyContextInput[0].evidenceRefs));
  assert.equal("lifecycleRef" in result.pdeInputContract.pdeTasks.ruleStrategyInput[0], false);
  assert.equal(fs.existsSync(path.join(outputDir, "pde-input-contract.json")), true);
});

test("task040 PDE 输入契约可透传轻量 lifecycleRef", async () => {
  const vaultDir = createWorkbenchVault(os.tmpdir());
  const documents = ingestObsidianMarkdownDirectory({ sourceRoot: vaultDir });
  const sourceRegistry = buildSourceRegistry(documents);
  const knowledgeChunks = buildKnowledgeChunks({ documents });
  const index = await buildKnowledgeIndex({
    chunks: knowledgeChunks,
    embeddingClient: createFakeEmbeddingClient()
  });
  const retrievalResult = await retrieveEvidence({
    query: "合规 主题 失败 反例 策略",
    topK: 4,
    index,
    embeddingClient: createFakeEmbeddingClient(),
    sourceRegistry
  });

  const firstRule = retrievalResult.results.find((item) => item.chunkType === "knowledge" || item.chunkType === "restriction");
  assert.ok(firstRule);

  const pdeInputContract = draftPdeInputContract({
    packCandidate: {
      packId: "industrial-trust-pack",
      packName: "工业可信内容 Pack",
      domain: "industrial"
    },
    sourceDocuments: documents,
    knowledgeChunks,
    retrievalResult,
    sourceRegistry,
    evidenceRegistry: retrievalResult.evidenceRegistry,
    ruleLifecycleIndex: {
      [`${firstRule.chunkId}::${firstRule.sourceId}`]: {
        sourceCandidateId: "cand_rule_001",
        sourceCandidateStatus: "ready_for_pde_review",
        knowledgeType: "rules",
        candidateType: "rule",
        expressionKind: "human_language",
        trustState: "verified",
        certificationState: "certified",
        lifecycleState: "compiled_candidate",
        adoptionReadinessState: "ready_for_dpf_candidate",
        sourceAuthorityTier: "tier_1_authoritative",
        sourceAuthorityBand: "high",
        confidenceBand: "high",
        reviewPriorityBand: "medium",
        consumerScopes: ["trace_only", "human_readable", "agent_reasoning"],
        knowledgeKey: "fixture_rule_001",
        knowledgeObjectRefs: ["obj_rule_001"],
        governanceQueueTags: ["human_review_required"]
      }
    }
  });

  const lifecycleAwareRule = pdeInputContract.pdeTasks.ruleStrategyInput.find((item) => item.lifecycleRef);
  assert.ok(lifecycleAwareRule);
  assert.equal(lifecycleAwareRule.lifecycleRef.sourceCandidateId, "cand_rule_001");
  assert.equal(lifecycleAwareRule.lifecycleRef.lifecycleState, "compiled_candidate");
  assert.equal(lifecycleAwareRule.lifecycleRef.certificationState, "certified");
  assert.equal(lifecycleAwareRule.lifecycleRef.adoptionReadinessState, "ready_for_dpf_candidate");
  assert.equal(lifecycleAwareRule.lifecycleRef.sourceAuthorityTier, "tier_1_authoritative");
  assert.deepEqual(lifecycleAwareRule.lifecycleRef.consumerScopes, ["trace_only", "human_readable", "agent_reasoning"]);
  assert.deepEqual(lifecycleAwareRule.lifecycleRef.governanceQueueTags, ["human_review_required"]);
});

test("task040 PDE 输入契约可透传轻量 governanceLoopRef", async () => {
  const vaultDir = createWorkbenchVault(os.tmpdir());
  const documents = ingestObsidianMarkdownDirectory({ sourceRoot: vaultDir });
  const sourceRegistry = buildSourceRegistry(documents);
  const knowledgeChunks = buildKnowledgeChunks({ documents });
  const index = await buildKnowledgeIndex({
    chunks: knowledgeChunks,
    embeddingClient: createFakeEmbeddingClient()
  });
  const retrievalResult = await retrieveEvidence({
    query: "合规 主题 失败 反例 策略",
    topK: 4,
    index,
    embeddingClient: createFakeEmbeddingClient(),
    sourceRegistry
  });

  const firstRule = retrievalResult.results.find((item) => item.chunkType === "knowledge" || item.chunkType === "restriction");
  assert.ok(firstRule);

  const pdeInputContract = draftPdeInputContract({
    packCandidate: {
      packId: "industrial-trust-pack",
      packName: "工业可信内容 Pack",
      domain: "industrial"
    },
    sourceDocuments: documents,
    knowledgeChunks,
    retrievalResult,
    sourceRegistry,
    evidenceRegistry: retrievalResult.evidenceRegistry,
    ruleGovernanceLoopIndex: {
      [`${firstRule.chunkId}::${firstRule.sourceId}`]: {
        entryId: "kb_entry_001",
        candidateId: "cand_rule_001",
        knowledgeType: "rules",
        candidateType: "rule",
        expressionKind: "human_language",
        trustState: "verified",
        certificationState: "certified",
        lifecycleState: "verified_candidate",
        adoptionReadinessState: "ready_for_pde",
        sourceAuthorityTier: "tier_1_authoritative",
        sourceAuthorityBand: "high",
        confidenceBand: "high",
        reviewPriorityBand: "medium",
        currentStage: "ready_for_pde",
        loopState: "ready",
        nextAction: "advance_to_pde",
        nextActionOwner: "ready_for_pde",
        automationDisposition: null,
        automationAction: null,
        eligibleForAutonomousLoop: false,
        needsHumanAfterAutomation: false,
        queueKinds: ["evidence_gap_resolution"],
        taskRefs: [
          {
            taskId: "frontchain_evq_123",
            queueItemId: "evq_123",
            queueKind: "evidence_gap_resolution"
          }
        ],
        consumerScopes: ["trace_only", "human_readable", "agent_reasoning"],
        evidenceResolution: "verified",
        conflictResolution: "false_conflict",
        requiresHumanDecision: false,
        priority: "high"
      }
    }
  });

  const governanceLoopAwareRule = pdeInputContract.pdeTasks.ruleStrategyInput.find((item) => item.governanceLoopRef);
  assert.ok(governanceLoopAwareRule);
  assert.equal(governanceLoopAwareRule.governanceLoopRef.currentStage, "ready_for_pde");
  assert.equal(governanceLoopAwareRule.governanceLoopRef.loopState, "ready");
  assert.equal(governanceLoopAwareRule.governanceLoopRef.candidateType, "rule");
  assert.equal(governanceLoopAwareRule.governanceLoopRef.certificationState, "certified");
  assert.equal(governanceLoopAwareRule.governanceLoopRef.adoptionReadinessState, "ready_for_pde");
  assert.equal(governanceLoopAwareRule.governanceLoopRef.sourceAuthorityTier, "tier_1_authoritative");
  assert.deepEqual(governanceLoopAwareRule.governanceLoopRef.queueKinds, ["evidence_gap_resolution"]);
  assert.ok(Array.isArray(governanceLoopAwareRule.governanceLoopRef.taskRefs));
  assert.equal(governanceLoopAwareRule.governanceLoopRef.taskRefs[0].taskId, "frontchain_evq_123");
  assert.equal(governanceLoopAwareRule.governanceLoopRef.taskRefCount, 1);
  assert.deepEqual(governanceLoopAwareRule.governanceLoopRef.taskTypeDistribution, {});
  assert.deepEqual(governanceLoopAwareRule.governanceLoopRef.taskStateDistribution, {});
  assert.equal(governanceLoopAwareRule.governanceLoopRef.projectionSource, "candidate_task_queue_projection");
  assert.equal(governanceLoopAwareRule.governanceLoopRef.projectionVersion, "task_projected_governance_loop_v1");
});

test("task040 Pack PRD Draft 应携带 PDE 输入字段与证据追溯信息", async () => {
  const vaultDir = createWorkbenchVault(os.tmpdir());
  const agent = createKeplerDkbAgent({
    embeddingClient: createFakeEmbeddingClient()
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "note"
    },
    embedding: {
      enabled: true
    },
    query: "合规 策略 反例 证据",
    topK: 5,
    packCandidate: {
      packId: "industrial-trust-pack",
      packName: "工业可信内容 Pack",
      domain: "industrial"
    }
  });

  assert.equal(result.packPrdDraft.pdeInputContract.schemaVersion, "tad_os_pde_input_contract_v1");
  assert.equal(result.packPrdDraft.pdeInput.contractRef.packId, "industrial-trust-pack");
  assert.ok(result.packPrdDraft.pdeInput.themeStrategyInput.length >= 1);
  assert.ok(result.packPrdDraft.pdeInput.ruleStrategyInput.length >= 1);
  assert.equal(
    result.packPrdDraft.pdeInput.policyContextInput.length,
    result.pdeInputContract.pdeTasks.policyContextInput.length
  );
  assert.equal(result.packPrdDraft.pdeInput.policyContextInput.length >= 3, true);
  assert.ok(result.packPrdDraft.pdeInputContract.workbenchViews.evidence_trace_view[0].sourceId);
  assert.ok(result.packPrdDraft.pdeInputContract.workbenchViews.evidence_trace_view[0].metadata.domain);
});

test("task040 建包期 API 应返回 PDE 输入契约与工作台视图", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-pde-api-"));
  const vaultDir = createWorkbenchVault(tempRoot);
  const server = createApp({
    dkbAgent: createKeplerDkbAgent({
      embeddingClient: createFakeEmbeddingClient()
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/pde-input-contract", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    query: "合规 主题 失败 反例 策略",
    packCandidate: {
      packId: "industrial-trust-pack",
      packName: "工业可信内容 Pack"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.agent.name, "Kepler");
  assert.equal(response.body.pdeInputContract.schemaVersion, "tad_os_pde_input_contract_v1");
  assert.equal(response.body.workbenchViews.schemaVersion, "tad_os_dkb_workbench_views_v1");
  assert.ok(response.body.workbenchViews.theme_view.length >= 1);
  assert.ok(response.body.workbenchViews.evidence_trace_view.length >= 1);
});

test("task040 PDE 输入契约 schema 会正式锁定 task 与条目上下文字段", () => {
  assert.equal(pdeInputContractSchema.properties.schemaVersion.const, "tad_os_pde_input_contract_v1");
  assert.deepEqual(
    pdeInputContractSchema.properties.pdeTasks.required,
    ["themeStrategyInput", "ruleStrategyInput", "riskAndFailureInput", "policyContextInput"]
  );
  assert.equal(pdeInputContractSchema.$defs.themeStrategyInputItem.additionalProperties, false);
  assert.equal(pdeInputContractSchema.$defs.ruleStrategyInputItem.additionalProperties, false);
  assert.equal(pdeInputContractSchema.$defs.policyContextInputItem.additionalProperties, false);
  assert.equal(
    pdeInputContractSchema.$defs.ruleStrategyInputItem.properties.lifecycleRef.allOf[0].$ref,
    "#/$defs/lifecycleRef"
  );
  assert.equal(
    pdeInputContractSchema.$defs.ruleStrategyInputItem.properties.governanceLoopRef.allOf[0].$ref,
    "#/$defs/governanceLoopRef"
  );
  assert.ok(pdeInputContractSchema.$defs.lifecycleRef.required.includes("certificationState"));
  assert.ok(pdeInputContractSchema.$defs.lifecycleRef.required.includes("adoptionReadinessState"));
  assert.ok(pdeInputContractSchema.$defs.lifecycleRef.required.includes("sourceAuthorityTier"));
  assert.ok(pdeInputContractSchema.$defs.governanceLoopRef.required.includes("candidateType"));
  assert.ok(pdeInputContractSchema.$defs.governanceLoopRef.required.includes("certificationState"));
  assert.ok(pdeInputContractSchema.$defs.governanceLoopRef.required.includes("adoptionReadinessState"));
  assert.ok(pdeInputContractSchema.$defs.policyContextInputItem.required.includes("contextId"));
  assert.ok(pdeInputContractSchema.$defs.policyContextInputItem.required.includes("intendedOutputs"));
  assert.ok(pdeInputContractSchema.$defs.policyContextInputItem.required.includes("sourceRefs"));
  assert.ok(pdeInputContractSchema.$defs.policyContextInputItem.required.includes("evidenceRefs"));
});

test("task040 PDE 输入契约 schema 保持 pack-neutral，不包含业务词", () => {
  const schemaText = fs.readFileSync(
    path.resolve(__dirname, "../modules/dkb/schemas/pde-input-contract-v1.schema.json"),
    "utf8"
  );

  assert.equal(/school|weather|campus|student/iu.test(schemaText), false);
});
