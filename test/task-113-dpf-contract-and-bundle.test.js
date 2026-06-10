"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createBuildtimeAgents } = require("./helpers/buildtime-agents");
const { buildTrustLayerSummaryFixture } = require("./helpers/buildtime-trust-layer-summary-fixture");
const { createApp } = require("../api/server");
const {
  assertAssetBundleCandidateContract,
  assertAssetGraphCandidateContract
} = require("../modules/dpa/validation/contract-validator");

function createSignalVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-dpf-signal-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "ops.md"), `---
title: 企业运营编排资料
authorityLevel: A
---
# 运营要求
需要建立审批流程、工单分派和人工复核节点。
需要把 CRM 系统里的客户记录通过 API 同步到流程系统。
需要把输出文档整理成清单和报告。
Hermes agent harness 负责拆解任务并生成审查报告。
CLI 脚本负责编译文件包和导出交付件。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "knowledge.md"), `---
title: 知识同步资料
authorityLevel: A
---
# 知识要求
需要把资料同步到知识库并维护索引。
Obsidian 资料库作为知识连接目标。
`, "utf8");

  return vaultDir;
}

function createSchoolLikeSignalVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-dpf-school-signal-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "school.md"), `---
title: 校园安全教育规则
authorityLevel: A
---
# 规则要求
放学前提醒内容必须同步至家长群。
规则更新后推荐引擎要实时同步，无需修改代码。
需要形成结构化校验清单，并接入 draft-check 审查。
要构建良好的班级安全氛围，不能出现泛化提醒。
`, "utf8");

  return vaultDir;
}

function buildCompatibilityDirectives() {
  return {
    packId: "ops_signal_pack_vnext",
    packLabel: "运营信号 Pack",
    domainKey: "ops_signal",
    problemStatement: "把资料里的流程、系统和交付位整理成可审查 Blueprint。",
    desiredDeliveryModes: [
      "workflow_execution",
      "external_api_delivery",
      "tool_invocation",
      "file_bundle"
    ],
    desiredBindingTypes: [
      "external_api",
      "workflow_runner",
      "cli_adapter",
      "agent_harness"
    ],
    targetSystems: [
      {
        systemId: "crm_system",
        systemType: "saas_api",
        role: "record_sync"
      },
      {
        systemId: "workflow_system",
        systemType: "workflow_runner",
        role: "workflow_dispatch"
      },
      {
        systemId: "cli_system",
        systemType: "cli",
        role: "artifact_compile"
      },
      {
        systemId: "hermes_sidecar",
        systemType: "agent_harness",
        role: "task_execution"
      }
    ]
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

test("task113 DPF 可自动提取 directives 并编译 bundle candidate", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createSignalVault(os.tmpdir());

  const directivesResult = await agent.buildDpaBlueprintDirectivesCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "ops_signal",
      intakePurpose: "pack_blueprint_compilation"
    }
  });

  assert.equal(directivesResult.directiveCandidate.schemaVersion, "dpa_blueprint_directives_candidate_v1");
  assert.ok(directivesResult.suggestedDirectives.desiredDeliveryModes.includes("workflow_execution"));
  assert.ok(directivesResult.suggestedDirectives.desiredDeliveryModes.includes("external_api_delivery"));
  assert.ok(directivesResult.suggestedDirectives.desiredBindingTypes.includes("external_api"));
  assert.ok(directivesResult.suggestedDirectives.desiredBindingTypes.includes("agent_harness"));

  const blueprintResult = await agent.buildDpaPackBlueprintCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "ops_signal",
      intakePurpose: "pack_blueprint_compilation"
    },
    blueprintDirectives: buildCompatibilityDirectives()
  });
  const bundleResult = await agent.buildDpaPackAssetBundleCandidate({
    blueprintCandidate: blueprintResult.blueprintCandidate
  });

  assertAssetBundleCandidateContract(bundleResult.assetBundleCandidate);
  assert.equal(bundleResult.assetBundleCandidate.schemaVersion, "dpa_pack_asset_bundle_candidate_v1");
  assert.equal(bundleResult.assetBundleCandidate.trustSnapshot.trustState, "candidate_only");
  assert.equal(bundleResult.assetBundleCandidate.trustSnapshot.canProceed, false);
  assert.equal(bundleResult.assetBundleCandidate.trustSnapshot.nextStage, "human_bundle_review");
  assert.equal(bundleResult.assetBundleCandidate.bundleIdentity.packLabel, "运营信号 Pack");
  assert.equal(bundleResult.assetBundleCandidate.bundleSummary.sourceBlueprintCompilationStatus, "ready_for_blueprint_compilation");
  assert.equal(bundleResult.assetBundleCandidate.bundleSummary.sourceBlueprintCompilationReady, true);
  assert.ok(bundleResult.assetBundleCandidate.trustLayerSummary);
  assert.equal(
    bundleResult.assetBundleCandidate.trustLayerSummary.deliveryLayer.finalSynthesisStatus,
    bundleResult.assetBundleCandidate.bundleSummary.finalSynthesisReadiness.status
  );
  assert.ok(bundleResult.assetBundleCandidate.manifest.bindingEntries.some((item) => item.bindingType === "external_api"));
  assert.ok(bundleResult.assetBundleCandidate.manifest.bindingEntries.some((item) => item.bindingType === "cli_adapter"));
  assert.ok(bundleResult.assetBundleCandidate.reviewChecklist.openBindings.length >= 1);
  assert.equal(bundleResult.assetBundleCandidate.reviewChecklist.governanceGates[0].policyContextSummary, null);
});

test("task113 学校类资料不会被泛化推断出 ERP 或 CLI 目标系统", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createSchoolLikeSignalVault(os.tmpdir());

  const directivesResult = await agent.buildDpaBlueprintDirectivesCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "school_like_signal",
      intakePurpose: "pack_blueprint_compilation"
    }
  });

  assert.equal(
    directivesResult.suggestedDirectives.desiredDeliveryModes.includes("external_api_delivery"),
    false
  );
  assert.equal(
    directivesResult.suggestedDirectives.desiredDeliveryModes.includes("tool_invocation"),
    false
  );
  assert.equal(
    directivesResult.suggestedDirectives.desiredDeliveryModes.includes("event_emission"),
    false
  );
  assert.equal(
    directivesResult.suggestedDirectives.desiredBindingTypes.includes("external_api"),
    false
  );
  assert.equal(
    directivesResult.suggestedDirectives.desiredBindingTypes.includes("cli_adapter"),
    false
  );
  assert.equal(
    (directivesResult.suggestedDirectives.targetSystems || []).some((item) => item.systemId === "erp_system"),
    false
  );
  assert.equal(
    (directivesResult.suggestedDirectives.targetSystems || []).some((item) => item.systemId === "cli_system"),
    false
  );
});

test("task113 DPA bundle candidate 会继承 blueprint governance gate 上的 policy context 摘要", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const blueprintCandidate = {
    schemaVersion: "dpa_pack_blueprint_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "patch_candidate",
    packIdentity: {
      packId: "ops_policy_pack",
      packLabel: "运营策略 Pack",
      domainKey: "ops_policy",
      blueprintId: "blueprint_ops_policy",
      problemStatement: "验证 governance gate 是否携带策略上下文摘要。"
    },
    sourcePatchCandidateRef: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      sourceMode: "build_strategy_draft",
      patchCandidateSummary: {
        totalGradedCandidates: 1,
        candidateChangeCount: 1,
        targetPackAreaDistribution: { knowledgeCards: 1 },
        operationKindDistribution: { add_candidate_fact: 1 }
      },
      policyContextSummary: {
        contextCount: 2,
        contextIds: ["policy_context_a", "policy_context_b"],
        coverageByIntendedOutput: { task_dispatch: 2 },
        sourceRefCount: 2,
        evidenceRefCount: 2
      }
    },
    directiveCandidateRef: null,
    blueprintDirectives: buildCompatibilityDirectives(),
    compilationGate: {
      status: "ready_for_blueprint_compilation",
      promotableCandidateCount: 1,
      ready: true,
      governanceReadiness: {
        candidateCount: 1,
        verifiedWithPublicEvidenceCount: 0,
        partiallyVerifiedCount: 0,
        unresolvedEvidenceCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 1,
        humanDecisionCount: 1,
        canAutoAdvanceToFinalCompilation: false,
        openReviewReasons: [
          "仍有 1 条候选存在边界冲突。",
          "仍有 1 条候选需要人工裁决。"
        ]
      },
      reasons: ["存在可推进候选。"]
    },
    assetFamilies: [
      {
        familyId: "family_knowledge",
        familyType: "knowledge_asset",
        label: "知识资产",
        sourceCandidateChangeIds: ["chg_1"],
        targetPackAreas: ["knowledgeCards"],
        requiredApproval: true,
        executable: false,
        lifecycle: "build_time_candidate_only"
      }
    ],
    deliverySurfaces: [
      {
        surfaceId: "delivery_file",
        mode: "file_bundle",
        label: "文件包",
        requiresBinding: false,
        executable: false,
        lifecycle: "build_time_candidate_only"
      }
    ],
    bindingSlots: [],
    bindingRegistrySnapshot: [],
    governanceGates: [
      {
        gateId: "gate_boundary_review",
        gateType: "boundary_review",
        label: "边界复核",
        required: true,
        status: "pending",
        blocksDirectPublish: true,
        blockingCandidateCount: 1,
        policyContextSummary: {
          contextCount: 2,
          contextIds: ["policy_context_a", "policy_context_b"],
          coverageByIntendedOutput: { task_dispatch: 2 },
          sourceRefCount: 2,
          evidenceRefCount: 2
        }
      }
    ],
    candidateCollections: {
      candidateChangeRefs: [
        {
          changeId: "chg_1",
          candidateId: "cand_1",
          targetPackArea: "knowledgeCards",
          operationKind: "add_candidate_fact",
          approvalStatus: "requires_human_approval",
          governanceResolution: {
            evidenceResolution: "verified",
            conflictResolution: "boundary_conflict",
            requiresHumanDecision: true
          },
          governanceDecisionTrace: {
            hasGovernanceInput: true,
            boundaryConflictCount: 1,
            humanDecisionCount: 1,
            topAuthorityLevel: "A"
          },
          semanticAdvisory: {
            candidateId: "cand_1",
            reason: "该候选保留为知识卡片候选，但仍需人工边界裁决。",
            confidence: 0.82,
            suggestedPdeClass: "source_fact",
            suggestedScopeStatus: "scope_clear",
            suggestedConflictStatus: "boundary_conflict",
            suggestedEvidenceStatus: "verified_with_public_evidence"
          },
          policyContextRefs: [
            {
              contextId: "policy_context_a",
              categoryId: "boundary_rules",
              label: "边界规则",
              knowledgeTier: "tier_1_foundation",
              usageDirective: "作为硬边界使用。",
              matchedOutputs: ["task_dispatch"]
            }
          ],
          sourceRefs: [],
          evidenceIds: ["ev_1"]
        }
      ],
      policyContextSummary: {
        contextCount: 2,
        contextIds: ["policy_context_a", "policy_context_b"],
        coverageByIntendedOutput: { task_dispatch: 2 },
        sourceRefCount: 2,
        evidenceRefCount: 2
      }
    },
    trustLayerSummary: buildTrustLayerSummaryFixture({
      sourceLayer: {
        sourceDocumentCount: 1,
        chunkCount: 1,
        authorityLevelDistribution: { A: 1 }
      },
      semanticLayer: {
        gradedCandidateCount: 1,
        semanticAdvisoryCount: 1,
        readyForPdeReviewCount: 1
      },
      governanceLayer: {
        policyContextCount: 2,
        governanceResolutionCount: 1,
        governanceFinalRecommendationStatus: "needs_human_review",
        governedDecisionCount: 1,
        humanDecisionCandidateCount: 1
      },
      compilationLayer: {
        candidateChangeCount: 1,
        assetFamilyCount: 1,
        deliverySurfaceCount: 1,
        pendingGovernanceGateCount: 1,
        compilationGateStatus: "ready_for_blueprint_compilation"
      }
    }),
    trustSnapshot: {
      trustState: "ready_for_next_stage",
      trustedSignals: ["Blueprint 编译门已打开。"],
      openRisks: ["仍有 1 个治理 gate 处于待审状态。"],
      humanReviewRequired: true,
      canProceed: true,
      nextStage: "dpa_pack_asset_graph_candidate",
      proceedCondition: "可以继续生成 Asset Graph，但所有外部接入关系仍只停留在候选合同层。"
    },
    safetyBoundary: {
      lifecycle: "build_time_pack_blueprint_candidate_only",
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false,
      forbiddenActions: [],
      boundaryAnswers: {}
    },
    diagnostics: {
      runtimeTouched: false
    }
  };

  const bundleResult = await agent.buildDpaPackAssetBundleCandidate({
    blueprintCandidate
  });

  assert.equal(bundleResult.assetBundleCandidate.reviewChecklist.governanceGates[0].policyContextSummary.contextCount, 2);
  assert.equal(bundleResult.assetBundleCandidate.reviewChecklist.governanceReadiness.humanDecisionCount, 1);
  assert.equal(bundleResult.assetBundleCandidate.reviewChecklist.candidateTraceRefs[0].candidateId, "cand_1");
  assert.equal(bundleResult.assetBundleCandidate.trustLayerSummary.governanceLayer.humanDecisionCandidateCount, 1);
  assert.equal(
    bundleResult.assetBundleCandidate.reviewChecklist.candidateTraceRefs[0].semanticAdvisory.reason,
    "该候选保留为知识卡片候选，但仍需人工边界裁决。"
  );
  assert.equal(bundleResult.bundleSummary.pendingGovernanceGateCount, 1);
  assert.equal(bundleResult.bundleSummary.finalSynthesisReadiness.canEnterFinalSynthesisLoop, false);
  assert.equal(bundleResult.bundleSummary.finalSynthesisReadiness.humanDecisionCount, 1);
  assert.ok(bundleResult.assetBundleCandidate.reviewChecklist.humanActionChecklist.some((item) => item.includes("人工裁决")));
});

test("task113 DPF 会拒绝伪造 patchCandidate", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();

  await assert.rejects(async () => {
    await agent.buildDpaPackBlueprintCandidate({
      patchCandidate: {
        schemaVersion: "dpf_pack_patch_candidate_v1",
        candidateChanges: []
      }
    });
  }, /sourceBuildStrategyRef|patchCandidateSummary|safetyBoundary/);
});

test("task113 零可推进候选会阻断 Blueprint 结构继续合成", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createSignalVault(os.tmpdir());
  const patchResult = await agent.buildDpfPackPatchCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "ops_signal",
      intakePurpose: "pack_blueprint_compilation"
    }
  });

  const blockedPatchCandidate = {
    ...patchResult.patchCandidate,
    patchCandidateSummary: {
      ...patchResult.patchCandidate.patchCandidateSummary,
      candidateChangeCount: 0
    },
    candidateChanges: []
  };

  const blueprintResult = await agent.buildDpaPackBlueprintCandidate({
    patchCandidate: blockedPatchCandidate,
    blueprintDirectives: buildCompatibilityDirectives()
  });

  assert.equal(blueprintResult.compilationGate.status, "blocked_no_promotable_candidates");
  assert.equal(blueprintResult.assetFamilies.length, 0);
  assert.equal(blueprintResult.deliverySurfaces.length, 0);
  assert.equal(blueprintResult.bindingSlots.length, 0);
});

test("task113 Asset Graph 只连接兼容的 delivery 与 binding", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createSignalVault(os.tmpdir());
  const blueprintResult = await agent.buildDpaPackBlueprintCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "ops_signal",
      intakePurpose: "pack_blueprint_compilation"
    },
    blueprintDirectives: buildCompatibilityDirectives()
  });
  const graphResult = await agent.buildDpaPackAssetGraphCandidate({
    blueprintCandidate: blueprintResult.blueprintCandidate
  });

  const apiSurfaceId = blueprintResult.deliverySurfaces.find((item) => item.mode === "external_api_delivery").surfaceId;
  const cliSlotId = blueprintResult.bindingSlots.find((item) => item.bindingType === "cli_adapter").slotId;
  const apiSlotId = blueprintResult.bindingSlots.find((item) => item.bindingType === "external_api").slotId;

  assert.equal(
    graphResult.edges.some((item) => item.fromNodeId === `delivery:${apiSurfaceId}` && item.toNodeId === `binding:${cliSlotId}`),
    false
  );
  assert.equal(
    graphResult.edges.some((item) => item.fromNodeId === `delivery:${apiSurfaceId}` && item.toNodeId === `binding:${apiSlotId}`),
    true
  );
  assert.equal(graphResult.nodes.some((item) => item.nodeType === "binding_contract"), true);
});

test("task113 Asset Graph 会把候选治理阻断关系表达成图关系", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const blueprintCandidate = {
    schemaVersion: "dpa_pack_blueprint_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "patch_candidate",
    packIdentity: {
      packId: "ops_policy_pack",
      packLabel: "运营策略 Pack",
      domainKey: "ops_policy",
      blueprintId: "blueprint_ops_policy",
      problemStatement: "验证治理阻断关系是否进入资产图。"
    },
    sourcePatchCandidateRef: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      sourceMode: "build_strategy_draft",
      patchCandidateSummary: {
        totalGradedCandidates: 1,
        candidateChangeCount: 1
      },
      policyContextSummary: null
    },
    directiveCandidateRef: null,
    blueprintDirectives: buildCompatibilityDirectives(),
    compilationGate: {
      status: "ready_for_blueprint_compilation",
      promotableCandidateCount: 1,
      ready: true,
      governanceReadiness: {
        candidateCount: 1,
        verifiedWithPublicEvidenceCount: 0,
        partiallyVerifiedCount: 1,
        unresolvedEvidenceCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 1,
        humanDecisionCount: 1,
        canAutoAdvanceToFinalCompilation: false,
        openReviewReasons: ["仍有 1 条候选只完成部分公开补证。", "仍有 1 条候选需要人工裁决。"]
      },
      reasons: ["仍有候选等待治理复核。"]
    },
    assetFamilies: [],
    deliverySurfaces: [],
    bindingSlots: [],
    bindingRegistrySnapshot: [],
    governanceGates: [
      {
        gateId: "gate_evidence_review",
        gateType: "evidence_review",
        label: "证据复核",
        required: true,
        status: "pending",
        blocksDirectPublish: true,
        blockingCandidateCount: 1,
        policyContextSummary: null
      },
      {
        gateId: "gate_boundary_review",
        gateType: "boundary_review",
        label: "边界复核",
        required: true,
        status: "pending",
        blocksDirectPublish: true,
        blockingCandidateCount: 1,
        policyContextSummary: null
      }
    ],
    candidateCollections: {
      candidateChangeRefs: [
        {
          changeId: "chg_1",
          candidateId: "cand_1",
          targetPackArea: "knowledgeCards",
          operationKind: "add_candidate_fact",
          approvalStatus: "requires_human_approval",
          governanceResolution: {
            evidenceResolution: "partially_verified",
            conflictResolution: "boundary_conflict",
            requiresHumanDecision: true
          },
          governanceDecisionTrace: {
            hasGovernanceInput: true,
            verifiedFindingCount: 1,
            boundaryConflictCount: 1,
            humanDecisionCount: 1,
            topAuthorityLevel: "A"
          },
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: ["ev_1"]
        }
      ],
      policyContextSummary: null
    },
    trustLayerSummary: buildTrustLayerSummaryFixture({
      sourceLayer: {
        sourceDocumentCount: 1,
        chunkCount: 1,
        authorityLevelDistribution: { A: 1 }
      },
      semanticLayer: {
        gradedCandidateCount: 1,
        readyForPdeReviewCount: 1
      },
      governanceLayer: {
        governanceResolutionCount: 1,
        governanceFinalRecommendationStatus: "needs_human_review",
        governedDecisionCount: 1,
        humanDecisionCandidateCount: 1
      },
      compilationLayer: {
        candidateChangeCount: 1,
        pendingGovernanceGateCount: 2,
        compilationGateStatus: "ready_for_blueprint_compilation"
      }
    }),
    trustSnapshot: {
      trustState: "ready_for_next_stage",
      trustedSignals: ["Blueprint 编译门已打开。"],
      openRisks: ["仍有治理复核待完成。"],
      humanReviewRequired: true,
      canProceed: true,
      nextStage: "dpa_pack_asset_graph_candidate",
      proceedCondition: "可以继续生成 Asset Graph。"
    },
    safetyBoundary: {
      lifecycle: "build_time_pack_blueprint_candidate_only",
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false,
      forbiddenActions: [],
      boundaryAnswers: {}
    },
    diagnostics: {
      runtimeTouched: false
    }
  };

  const graphResult = await agent.buildDpaPackAssetGraphCandidate({
    blueprintCandidate
  });

  const candidateNode = graphResult.nodes.find((item) => item.nodeId === "candidate_change:chg_1");
  assert.equal(candidateNode.attributes.evidenceResolution, "partially_verified");
  assert.equal(candidateNode.attributes.conflictResolution, "boundary_conflict");
  assert.equal(candidateNode.attributes.requiresHumanDecision, true);
  assert.equal(
    graphResult.edges.some((item) => item.fromNodeId === "candidate_change:chg_1" && item.toNodeId === "gate:gate_evidence_review"),
    true
  );
  assert.equal(
    graphResult.edges.some((item) => item.fromNodeId === "candidate_change:chg_1" && item.toNodeId === "gate:gate_boundary_review"),
    true
  );
});

test("task113 DPA bundle candidate 在没有 candidate change 时必须给出明确阻断原因", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const blueprintCandidate = {
    schemaVersion: "dpa_pack_blueprint_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "patch_candidate",
    packIdentity: {
      packId: "ops_empty_pack",
      packLabel: "空候选 Pack",
      domainKey: "ops_empty",
      blueprintId: "blueprint_ops_empty",
      problemStatement: "验证没有 candidate change 时的最终综合阻断说明。"
    },
    sourcePatchCandidateRef: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      sourceMode: "build_strategy_draft",
      patchCandidateSummary: {
        totalGradedCandidates: 0,
        candidateChangeCount: 0,
        targetPackAreaDistribution: {},
        operationKindDistribution: {}
      },
      policyContextSummary: null
    },
    directiveCandidateRef: null,
    blueprintDirectives: buildCompatibilityDirectives(),
    compilationGate: {
      status: "ready_for_blueprint_compilation",
      promotableCandidateCount: 0,
      ready: false,
      governanceReadiness: {
        candidateCount: 0,
        verifiedWithPublicEvidenceCount: 0,
        partiallyVerifiedCount: 0,
        unresolvedEvidenceCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 0,
        humanDecisionCount: 0,
        canAutoAdvanceToFinalCompilation: false,
        openReviewReasons: []
      },
      reasons: []
    },
    assetFamilies: [],
    deliverySurfaces: [],
    bindingSlots: [],
    bindingRegistrySnapshot: [],
    governanceGates: [],
    candidateCollections: {
      candidateChangeRefs: [],
      policyContextSummary: null
    },
    trustLayerSummary: buildTrustLayerSummaryFixture({
      compilationLayer: {
        candidateChangeCount: 0,
        compilationGateStatus: "ready_for_blueprint_compilation",
        canAutoAdvanceToFinalCompilation: false
      }
    }),
    trustSnapshot: {
      trustState: "candidate_only",
      trustedSignals: [],
      openRisks: [],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "human_bundle_review",
      proceedCondition: "需要人工确认"
    },
    safetyBoundary: {
      lifecycle: "build_time_pack_blueprint_candidate_only",
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false,
      forbiddenActions: [],
      boundaryAnswers: {}
    },
    diagnostics: {
      runtimeTouched: false
    }
  };
  const assetGraphCandidate = {
    schemaVersion: "dpa_pack_asset_graph_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "blueprint_candidate",
    blueprintRef: {
      blueprintId: "blueprint_ops_empty",
      blueprintSchemaVersion: "dpa_pack_blueprint_candidate_v1",
      packId: "ops_empty_pack",
      domainKey: "ops_empty"
    },
    graph: {
      nodes: [],
      edges: []
    },
    graphSummary: {
      nodeCount: 0,
      edgeCount: 0,
      nodeTypeDistribution: {},
      edgeRelationDistribution: {},
      sourceBlueprintCompilationStatus: "ready_for_blueprint_compilation",
      sourceBlueprintCompilationReady: true,
      sourceBlueprintNextStage: "dpa_pack_asset_bundle_candidate",
      sourceBlueprintProceedCondition: "可以继续进入 Bundle。",
      targetSystemCount: 0,
      bindingContractCount: 0,
      requiringBindingSurfaceCount: 0,
      boundSurfaceCount: 0,
      unmatchedBindingSurfaceCount: 0,
      runtimeTouched: false
    },
    trustSnapshot: {
      trustState: "candidate_only",
      trustedSignals: [],
      openRisks: [],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "human_bundle_review",
      proceedCondition: "需要人工确认"
    },
    safetyBoundary: {
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false
    },
    diagnostics: {
      sourceBlueprintCompilationStatus: "ready_for_blueprint_compilation",
      runtimeTouched: false
    }
  };

  const bundleResult = await agent.buildDpaPackAssetBundleCandidate({
    blueprintCandidate,
    assetGraphCandidate
  });

  assert.equal(bundleResult.assetBundleCandidate.bundleSummary.finalSynthesisReadiness.canEnterFinalSynthesisLoop, false);
  assert.ok(
    bundleResult.assetBundleCandidate.bundleSummary.finalSynthesisReadiness.blockingReasons.includes(
      "当前没有 candidate change 可进入最终综合建包。"
    )
  );
});

test("task113 DPA bundle candidate 会继承 blueprint compilation gate，不会把被阻断 blueprint 标成可进入最终综合建包", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const blueprintCandidate = {
    schemaVersion: "dpa_pack_blueprint_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "patch_candidate",
    packIdentity: {
      packId: "blocked_bundle_pack",
      packLabel: "阻断 Bundle Pack",
      domainKey: "blocked_bundle",
      blueprintId: "blueprint_blocked_bundle",
      problemStatement: "验证 blueprint gate 阻断会继续传导到 bundle final synthesis readiness。"
    },
    sourcePatchCandidateRef: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      sourceMode: "build_strategy_draft",
      patchCandidateSummary: {
        totalGradedCandidates: 1,
        candidateChangeCount: 1,
        targetPackAreaDistribution: { knowledgeCards: 1 },
        operationKindDistribution: { add_candidate_fact: 1 }
      },
      policyContextSummary: null
    },
    directiveCandidateRef: null,
    blueprintDirectives: buildCompatibilityDirectives(),
    compilationGate: {
      status: "blocked_by_dpf_patch_gate",
      promotableCandidateCount: 1,
      ready: false,
      governanceReadiness: {
        candidateCount: 1,
        verifiedWithPublicEvidenceCount: 1,
        partiallyVerifiedCount: 0,
        unresolvedEvidenceCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 0,
        humanDecisionCount: 0,
        canAutoAdvanceToFinalCompilation: false,
        openReviewReasons: []
      },
      reasons: ["DPF patch gate 尚未放行。"]
    },
    assetFamilies: [
      {
        familyId: "family_knowledge",
        familyType: "knowledge_asset",
        label: "知识资产",
        sourceCandidateChangeIds: ["chg_bundle_blocked"],
        targetPackAreas: ["knowledgeCards"],
        requiredApproval: true,
        executable: false,
        lifecycle: "build_time_candidate_only"
      }
    ],
    deliverySurfaces: [],
    bindingSlots: [],
    bindingRegistrySnapshot: [],
    governanceGates: [],
    candidateCollections: {
      candidateChangeRefs: [
        {
          changeId: "chg_bundle_blocked",
          candidateId: "cand_bundle_blocked",
          targetPackArea: "knowledgeCards",
          operationKind: "add_candidate_fact",
          approvalStatus: "requires_human_approval",
          governanceResolution: {
            evidenceResolution: "verified_with_public_evidence",
            conflictResolution: "no_conflict",
            requiresHumanDecision: false
          },
          governanceDecisionTrace: {
            hasGovernanceInput: true,
            topAuthorityLevel: "A"
          },
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: ["ev_bundle_blocked"]
        }
      ],
      policyContextSummary: null
    },
    trustLayerSummary: buildTrustLayerSummaryFixture({
      compilationLayer: {
        candidateChangeCount: 1,
        compilationGateStatus: "blocked_by_dpf_patch_gate"
      }
    }),
    trustSnapshot: {
      trustState: "blocked",
      trustedSignals: [],
      openRisks: ["Blueprint 编译门未打开。"],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "dpa_blueprint_review",
      proceedCondition: "必须先修复 blueprint gate。"
    },
    safetyBoundary: {
      lifecycle: "build_time_pack_blueprint_candidate_only",
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false,
      forbiddenActions: [],
      boundaryAnswers: {}
    },
    diagnostics: {
      runtimeTouched: false
    }
  };
  const assetGraphCandidate = {
    schemaVersion: "dpa_pack_asset_graph_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "blueprint_candidate",
    blueprintRef: {
      blueprintId: "blueprint_blocked_bundle",
      packId: "blocked_bundle_pack",
      domainKey: "blocked_bundle"
    },
    graph: {
      nodes: [
        {
          nodeId: "blueprint:blueprint_blocked_bundle",
          nodeType: "pack_blueprint",
          label: "阻断 Bundle Pack"
        }
      ],
      edges: []
    },
    graphSummary: {
      nodeCount: 1,
      edgeCount: 0,
      nodeTypeDistribution: { pack_blueprint: 1 },
      edgeRelationDistribution: {},
      sourceBlueprintCompilationStatus: "blocked_by_dpf_patch_gate",
      sourceBlueprintCompilationReady: false,
      sourceBlueprintNextStage: "dpa_blueprint_review",
      sourceBlueprintProceedCondition: "必须先修复 blueprint gate。",
      targetSystemCount: 0,
      bindingContractCount: 0,
      requiringBindingSurfaceCount: 0,
      boundSurfaceCount: 0,
      unmatchedBindingSurfaceCount: 0,
      runtimeTouched: false
    },
    trustSnapshot: {
      trustState: "blocked",
      trustedSignals: [],
      openRisks: ["Blueprint 编译门尚未打开。"],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "dpa_blueprint_review",
      proceedCondition: "必须先修复 blueprint gate。"
    },
    safetyBoundary: {
      lifecycle: "build_time_pack_asset_graph_candidate_only",
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false,
      forbiddenActions: [],
      boundaryAnswers: {}
    },
    diagnostics: {
      sourceBlueprintCompilationStatus: "blocked_by_dpf_patch_gate",
      runtimeTouched: false
    }
  };

  const bundleResult = await agent.buildDpaPackAssetBundleCandidate({
    blueprintCandidate,
    assetGraphCandidate
  });

  assert.equal(bundleResult.assetBundleCandidate.bundleSummary.sourceBlueprintCompilationStatus, "blocked_by_dpf_patch_gate");
  assert.equal(bundleResult.assetBundleCandidate.bundleSummary.sourceBlueprintCompilationReady, false);
  assert.equal(bundleResult.assetBundleCandidate.bundleSummary.finalSynthesisReadiness.canEnterFinalSynthesisLoop, false);
  assert.equal(bundleResult.assetBundleCandidate.trustSnapshot.nextStage, "dpa_blueprint_review");
  assert.ok(
    bundleResult.assetBundleCandidate.bundleSummary.finalSynthesisReadiness.blockingReasons.some((item) => item.includes("Blueprint 编译门当前状态"))
  );
});

test("task113 DPA bundle candidate 在已拿到真实 asset graph 时，不应让 asset_graph_review 永久阻断 final synthesis", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const blueprintCandidate = {
    schemaVersion: "dpa_pack_blueprint_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "patch_candidate",
    packIdentity: {
      packId: "ready_bundle_pack",
      packLabel: "Ready Bundle Pack",
      domainKey: "ready_bundle",
      blueprintId: "blueprint_ready_bundle",
      problemStatement: "验证 asset graph 已存在时，不应让 asset_graph_review 永久阻断。"
    },
    sourcePatchCandidateRef: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      sourceMode: "build_strategy_draft",
      patchCandidateSummary: {
        totalGradedCandidates: 1,
        candidateChangeCount: 1,
        targetPackAreaDistribution: { knowledgeCards: 1 },
        operationKindDistribution: { add_candidate_fact: 1 }
      },
      policyContextSummary: null
    },
    directiveCandidateRef: null,
    blueprintDirectives: {
      packId: "ready_bundle_pack",
      packLabel: "Ready Bundle Pack",
      domainKey: "ready_bundle",
      problemStatement: "验证 asset graph 已存在时，不应让 asset_graph_review 永久阻断。"
    },
    compilationGate: {
      status: "ready_for_blueprint_compilation",
      promotableCandidateCount: 1,
      ready: true,
      sourcePatchGateStatus: "ready_for_blueprint_compilation",
      sourceQueueIntegrityPassed: true,
      governanceReadiness: {
        candidateCount: 1,
        verifiedWithPublicEvidenceCount: 1,
        partiallyVerifiedCount: 0,
        unresolvedEvidenceCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 0,
        humanDecisionCount: 0,
        canAutoAdvanceToFinalCompilation: true,
        openReviewReasons: []
      },
      reasons: []
    },
    trustLayerSummary: buildTrustLayerSummaryFixture(),
    assetFamilies: [
      {
        familyId: "family_ready",
        familyType: "policy_asset",
        label: "策略资产",
        sourceCandidateChangeIds: ["chg_ready_1"],
        targetPackAreas: ["businessRules"],
        requiredApproval: true,
        executable: false,
        lifecycle: "build_time_candidate_only"
      }
    ],
    deliverySurfaces: [
      {
        surfaceId: "delivery_text",
        mode: "text_output",
        label: "文本输出",
        requiresBinding: false,
        executable: false,
        lifecycle: "build_time_candidate_only"
      }
    ],
    bindingSlots: [],
    governanceGates: [
      {
        gateId: "gate_evidence_review",
        gateType: "evidence_review",
        label: "证据复核",
        required: true,
        status: "satisfied",
        blocksDirectPublish: true,
        blockingCandidateCount: 0,
        policyContextSummary: null
      },
      {
        gateId: "gate_boundary_review",
        gateType: "boundary_review",
        label: "边界复核",
        required: true,
        status: "satisfied",
        blocksDirectPublish: true,
        blockingCandidateCount: 0,
        policyContextSummary: null
      },
      {
        gateId: "gate_integration_binding_review",
        gateType: "integration_binding_review",
        label: "绑定位复核",
        required: true,
        status: "satisfied",
        blocksDirectPublish: true,
        blockingCandidateCount: 0,
        policyContextSummary: null
      },
      {
        gateId: "gate_asset_graph_review",
        gateType: "asset_graph_review",
        label: "资产图复核",
        required: true,
        status: "pending",
        blocksDirectPublish: true,
        blockingCandidateCount: 1,
        policyContextSummary: null
      }
    ],
    candidateCollections: {
      candidateChangeRefs: [
        {
          changeId: "chg_ready_1",
          candidateId: "cand_ready_1",
          targetPackArea: "businessRules",
          operationKind: "add_candidate_fact",
          approvalStatus: "requires_human_approval",
          governanceResolution: {
            evidenceResolution: "verified_with_public_evidence",
            conflictResolution: null,
            requiresHumanDecision: false
          },
          governanceDecisionTrace: null,
          semanticAdvisory: null,
          knowledgeObjectRefs: [],
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: ["ev_ready_1"]
        }
      ],
      policyContextSummary: null
    },
    trustSnapshot: {
      trustState: "ready_for_next_stage",
      trustedSignals: ["Blueprint 编译门已打开。"],
      openRisks: [],
      humanReviewRequired: true,
      canProceed: true,
      nextStage: "dpa_pack_asset_graph_candidate",
      proceedCondition: "可以继续生成 Asset Graph。"
    },
    safetyBoundary: {
      lifecycle: "build_time_pack_blueprint_candidate_only",
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false,
      forbiddenActions: [],
      boundaryAnswers: {}
    },
    diagnostics: {
      runtimeTouched: false
    }
  };
  const assetGraphCandidate = {
    schemaVersion: "dpa_pack_asset_graph_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "blueprint_candidate",
    blueprintRef: {
      blueprintId: "blueprint_ready_bundle",
      packId: "ready_bundle_pack",
      domainKey: "ready_bundle"
    },
    graph: {
      nodes: [
        {
          nodeId: "blueprint:blueprint_ready_bundle",
          nodeType: "pack_blueprint",
          label: "Ready Bundle Pack"
        }
      ],
      edges: []
    },
    graphSummary: {
      nodeCount: 1,
      edgeCount: 0,
      nodeTypeDistribution: { pack_blueprint: 1 },
      edgeRelationDistribution: {},
      sourceBlueprintCompilationStatus: "ready_for_blueprint_compilation",
      sourceBlueprintCompilationReady: true,
      sourceBlueprintNextStage: "dpa_pack_asset_bundle_candidate",
      sourceBlueprintProceedCondition: "可以继续进入 Bundle。",
      targetSystemCount: 0,
      bindingContractCount: 0,
      requiringBindingSurfaceCount: 0,
      boundSurfaceCount: 0,
      unmatchedBindingSurfaceCount: 0,
      runtimeTouched: false
    },
    trustSnapshot: {
      trustState: "candidate_only",
      trustedSignals: [],
      openRisks: [],
      humanReviewRequired: true,
      canProceed: true,
      nextStage: "dpa_pack_asset_bundle_candidate",
      proceedCondition: "可以继续进入 Bundle。"
    },
    safetyBoundary: {
      lifecycle: "build_time_pack_asset_graph_candidate_only",
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false,
      forbiddenActions: [],
      boundaryAnswers: {}
    },
    diagnostics: {
      sourceBlueprintCompilationStatus: "ready_for_blueprint_compilation",
      runtimeTouched: false
    }
  };

  const bundleResult = await agent.buildDpaPackAssetBundleCandidate({
    blueprintCandidate,
    assetGraphCandidate
  });

  assert.equal(
    bundleResult.assetBundleCandidate.reviewChecklist.governanceGates.find((item) => item.gateId === "gate_asset_graph_review")?.status,
    "satisfied"
  );
  assert.equal(bundleResult.assetBundleCandidate.bundleSummary.pendingGovernanceGateCount, 0);
  assert.equal(bundleResult.assetBundleCandidate.bundleSummary.finalSynthesisReadiness.canEnterFinalSynthesisLoop, true);
});

test("task113 DPA bundle candidate 不得混合不同 blueprint 的 asset graph", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const blueprintCandidate = {
    schemaVersion: "dpa_pack_blueprint_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "patch_candidate",
    packIdentity: {
      packId: "ops_bundle_consistency_pack",
      packLabel: "一致性 Pack",
      domainKey: "ops_bundle_consistency",
      blueprintId: "blueprint_ops_bundle_consistency",
      problemStatement: "验证 bundle 不得混合不同 blueprint 的 graph。"
    },
    sourcePatchCandidateRef: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      sourceMode: "build_strategy_draft",
      patchCandidateSummary: {
        totalGradedCandidates: 1,
        candidateChangeCount: 1,
        targetPackAreaDistribution: { knowledgeCards: 1 },
        operationKindDistribution: { add_candidate_fact: 1 }
      },
      policyContextSummary: null
    },
    directiveCandidateRef: null,
    blueprintDirectives: buildCompatibilityDirectives(),
    compilationGate: {
      status: "ready_for_blueprint_compilation",
      promotableCandidateCount: 1,
      ready: true,
      governanceReadiness: {
        candidateCount: 1,
        verifiedWithPublicEvidenceCount: 1,
        partiallyVerifiedCount: 0,
        unresolvedEvidenceCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 0,
        humanDecisionCount: 0,
        canAutoAdvanceToFinalCompilation: false,
        openReviewReasons: []
      },
      reasons: []
    },
    assetFamilies: [],
    deliverySurfaces: [],
    bindingSlots: [],
    bindingRegistrySnapshot: [],
    governanceGates: [],
    candidateCollections: {
      candidateChangeRefs: [
        {
          changeId: "chg_consistency_1",
          candidateId: "cand_consistency_1",
          targetPackArea: "knowledgeCards",
          operationKind: "add_candidate_fact",
          approvalStatus: "requires_human_approval",
          governanceResolution: {
            evidenceResolution: "verified_with_public_evidence",
            conflictResolution: "no_conflict",
            requiresHumanDecision: false
          },
          governanceDecisionTrace: {
            hasGovernanceInput: true,
            topAuthorityLevel: "A"
          },
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: ["ev_consistency_1"]
        }
      ],
      policyContextSummary: null
    },
    trustLayerSummary: buildTrustLayerSummaryFixture({
      compilationLayer: {
        candidateChangeCount: 1,
        compilationGateStatus: "ready_for_blueprint_compilation"
      }
    }),
    trustSnapshot: {
      trustState: "ready_for_next_stage",
      trustedSignals: ["Blueprint 编译门已打开。"],
      openRisks: [],
      humanReviewRequired: true,
      canProceed: true,
      nextStage: "dpa_pack_asset_graph_candidate",
      proceedCondition: "可以继续生成 Asset Graph。"
    },
    safetyBoundary: {
      lifecycle: "build_time_pack_blueprint_candidate_only",
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false,
      forbiddenActions: [],
      boundaryAnswers: {}
    },
    diagnostics: {
      runtimeTouched: false
    }
  };
  const assetGraphCandidate = {
    schemaVersion: "dpa_pack_asset_graph_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "blueprint_candidate",
    blueprintRef: {
      blueprintId: "blueprint_other_pack",
      packId: "other_pack",
      domainKey: "other_domain"
    },
    graph: {
      nodes: [
        {
          nodeId: "blueprint:blueprint_other_pack",
          nodeType: "pack_blueprint",
          label: "其他图"
        }
      ],
      edges: []
    },
    graphSummary: {
      nodeCount: 1,
      edgeCount: 0,
      nodeTypeDistribution: { pack_blueprint: 1 },
      edgeRelationDistribution: {},
      sourceBlueprintCompilationStatus: "ready_for_blueprint_compilation",
      sourceBlueprintCompilationReady: true,
      sourceBlueprintNextStage: "dpa_pack_asset_bundle_candidate",
      sourceBlueprintProceedCondition: "可以继续进入 Bundle。",
      targetSystemCount: 0,
      bindingContractCount: 0,
      requiringBindingSurfaceCount: 0,
      boundSurfaceCount: 0,
      unmatchedBindingSurfaceCount: 0,
      runtimeTouched: false
    },
    trustSnapshot: {
      trustState: "ready_for_next_stage",
      trustedSignals: [],
      openRisks: [],
      humanReviewRequired: true,
      canProceed: true,
      nextStage: "dpa_pack_asset_bundle_candidate",
      proceedCondition: "可以继续生成 Bundle。"
    },
    safetyBoundary: {
      lifecycle: "build_time_pack_asset_graph_candidate_only",
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false,
      forbiddenActions: [],
      boundaryAnswers: {}
    },
    diagnostics: {
      sourceBlueprintCompilationStatus: "ready_for_blueprint_compilation",
      runtimeTouched: false
    }
  };

  await assert.rejects(async () => {
    await agent.buildDpaPackAssetBundleCandidate({
      blueprintCandidate,
      assetGraphCandidate
    });
  }, /blueprintRef.*packIdentity.*不能混合编译 Bundle/);
});

test("task113 Asset Graph contract 必须要求 blueprintRef 带齐 blueprintId、packId、domainKey", () => {
  assert.throws(() => assertAssetGraphCandidateContract({
    schemaVersion: "dpa_pack_asset_graph_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "blueprint_candidate",
    blueprintRef: {
      blueprintId: "blueprint_ops_runtime_pack"
    },
    graph: {
      nodes: [],
      edges: []
    },
    graphSummary: {
      sourceBlueprintCompilationStatus: "ready_for_blueprint_compilation",
      sourceBlueprintNextStage: "dpa_pack_asset_bundle_candidate",
      sourceBlueprintProceedCondition: "可以继续进入 Bundle。"
    },
    trustSnapshot: {
      trustState: "candidate_only",
      trustedSignals: [],
      openRisks: [],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "human_bundle_review",
      proceedCondition: "需要人工确认"
    },
    safetyBoundary: {
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false
    }
  }), /blueprintRef\.packId|blueprintRef\.domainKey/);
});

test("task113 DPA bundle contract validator 会拒绝被篡改的摘要计数", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createSignalVault(os.tmpdir());
  const blueprintResult = await agent.buildDpaPackBlueprintCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "ops_signal",
      intakePurpose: "pack_blueprint_compilation"
    },
    blueprintDirectives: buildCompatibilityDirectives()
  });
  const bundleResult = await agent.buildDpaPackAssetBundleCandidate({
    blueprintCandidate: blueprintResult.blueprintCandidate
  });
  bundleResult.assetBundleCandidate.bundleSummary.unboundBindingCount = 0;

  assert.throws(
    () => assertAssetBundleCandidateContract(bundleResult.assetBundleCandidate),
    /unboundBindingCount/
  );
});

test("task113 DPF 会保留上游知识对象与结构化判定建议追溯", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();

  const patchResult = await agent.buildDpfPackPatchCandidate({
    candidatePool: {
      schemaVersion: "dkb_source_candidate_pool_v1",
      generatedBy: "test",
      generatedAt: new Date().toISOString(),
      sourceSummary: {
        sourceDocumentCount: 1,
        chunkCount: 1
      },
      sourceDocuments: [
        {
          sourceId: "src_policy",
          title: "规则资料"
        }
      ],
      chunks: [
        {
          chunkId: "chunk_policy"
        }
      ],
      candidateFacts: [],
      candidateRules: [
        {
          candidateId: "cand_rule_1",
          candidateType: "rule",
          status: "candidate",
          statement: "面向审批场景，必须复核。",
          sourceId: "src_policy",
          chunkId: "chunk_policy",
          evidenceIds: ["ev_1"],
          authorityLevel: "A",
          confidenceScore: 0.72,
          reviewPriorityScore: 0.7,
          knowledgeObjectRefs: [
            {
              objectId: "obj_process_approval",
              label: "审批场景",
              objectType: "process"
            }
          ],
          sourceRefs: [
            {
              titlePath: ["规则资料", "审批场景"]
            }
          ]
        }
      ],
      candidateActionPoints: [],
      candidateConstraints: [],
      conflictHints: []
    },
    semanticAdvisories: [
      {
        candidateId: "cand_rule_1",
        suggestedScopeStatus: "scope_clear",
        suggestedEvidenceStatus: "sufficient_for_review",
        reason: "该候选已经被限定在审批场景内。",
        confidence: 0.84,
        reviewHints: ["保留人工复核"]
      }
    ]
  });

  assert.equal(patchResult.patchCandidate.sourceBuildStrategyRef.semanticAdvisoryCount, 1);
  assert.equal(patchResult.patchCandidate.patchCandidateSummary.semanticAdvisoryChangeCount, 1);
  assert.equal(patchResult.patchCandidate.patchCandidateSummary.knowledgeObjectLinkedChangeCount, 1);
  assert.equal(patchResult.diagnostics.semanticAdvisoryChangeCount, 1);
  assert.equal(patchResult.diagnostics.knowledgeObjectLinkedChangeCount, 1);
  assert.equal(patchResult.candidateChanges[0].semanticAdvisory.reason, "该候选已经被限定在审批场景内。");
  assert.equal(patchResult.candidateChanges[0].knowledgeObjectRefs[0].label, "审批场景");
});

test("task113 DPF API 可返回 directives 与 bundle candidate", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const vaultDir = createSignalVault(projectTempRoot);
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const directivesResponse = await invokeJson(server, "POST", "/api/v0/dpa/blueprint-directives-candidate", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "ops_signal",
      intakePurpose: "pack_blueprint_compilation"
    }
  });
  assert.equal(directivesResponse.statusCode, 200);
  assert.equal(directivesResponse.body.directiveCandidate.schemaVersion, "dpa_blueprint_directives_candidate_v1");

  const blueprintResponse = await invokeJson(server, "POST", "/api/v0/dpa/pack-blueprint-candidate", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "ops_signal",
      intakePurpose: "pack_blueprint_compilation"
    },
    blueprintDirectives: buildCompatibilityDirectives()
  });
  const graphResponse = await invokeJson(server, "POST", "/api/v0/dpa/pack-asset-graph-candidate", {
    blueprintCandidate: blueprintResponse.body.blueprintCandidate
  });
  const bundleResponse = await invokeJson(server, "POST", "/api/v0/dpa/pack-asset-bundle-candidate", {
    blueprintCandidate: blueprintResponse.body.blueprintCandidate,
    assetGraphCandidate: graphResponse.body.assetGraphCandidate
  });

  assert.equal(bundleResponse.statusCode, 200);
  assert.equal(bundleResponse.body.assetBundleCandidate.schemaVersion, "dpa_pack_asset_bundle_candidate_v1");
  assert.ok(bundleResponse.body.assetBundleCandidate.trustSnapshot);
  assert.ok(bundleResponse.body.bundleSummary.bindingEntryCount >= 2);
});
