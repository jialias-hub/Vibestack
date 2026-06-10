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
const { buildBlueprintDirectivesCandidate } = require("../modules/dpa");

function createBlueprintSampleVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-dpf-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "knowledge.md"), `---
title: 企业知识资产
authorityLevel: A
---
# 事实
需要保留客户分层规则、产品适配条件和来源登记。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "workflow.md"), `---
title: 流程动作资产
authorityLevel: B
---
# 动作点
需要安排线索同步、工单分派和人工复核。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "validation.md"), `---
title: 验证资产
authorityLevel: A
---
# 校验
必须保留结构校验、审批校验和证据校验。
`, "utf8");

  return vaultDir;
}

function buildBlueprintDirectives() {
  return {
    packId: "enterprise_ops_pack_vnext",
    packLabel: "企业运营协同 Pack",
    domainKey: "enterprise_ops",
    problemStatement: "把企业知识、流程、验证和外部系统绑定整理成通用 Pack Blueprint。",
    desiredDeliveryModes: [
      "structured_output",
      "workflow_execution",
      "external_api_delivery",
      "file_bundle"
    ],
    desiredBindingTypes: [
      "cli_adapter",
      "skill_hook",
      "agent_harness",
      "external_api"
    ],
    targetSystems: [
      {
        systemId: "crm_system",
        systemType: "saas_api",
        role: "customer_sync"
      },
      {
        systemId: "ops_cli",
        systemType: "cli",
        role: "artifact_compile"
      },
      {
        systemId: "hermes_sidecar",
        systemType: "agent_harness",
        role: "analysis_executor"
      }
    ]
  };
}

function createGovernanceEmbeddingClient() {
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

function listJsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listJsFiles(fullPath));
      continue;
    }
    if (entry.isFile() && fullPath.endsWith(".js")) {
      results.push(fullPath);
    }
  }
  return results;
}

test("task112 当上游没有可推进 candidate changes 时，blueprint candidate 必须保持阻断态", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createBlueprintSampleVault(os.tmpdir());
  const result = await agent.buildDpaPackBlueprintCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "generic_pack_buildtime",
      intakePurpose: "pack_blueprint_compilation"
    },
    blueprintDirectives: buildBlueprintDirectives()
  });

  assert.equal(result.directiveCandidate.schemaVersion, "dpa_blueprint_directives_candidate_v1");
  assert.equal(result.blueprintCandidate.schemaVersion, "dpa_pack_blueprint_candidate_v1");
  assert.equal(result.blueprintCandidate.packIdentity.packId, "enterprise_ops_pack_vnext");
  assert.equal(result.blueprintCandidate.packIdentity.domainKey, "enterprise_ops");
  assert.equal(result.blueprintCandidate.compilationGate.status, "blocked_by_dpf_patch_gate");
  assert.equal(result.blueprintCandidate.compilationGate.ready, false);
  assert.equal(result.blueprintCandidate.compilationGate.promotableCandidateCount, 0);
  assert.ok(result.blueprintCandidate.compilationGate.reasons.some((item) => item.includes("candidate changes 为空")));
  assert.ok(result.blueprintCandidate.trustLayerSummary);
  assert.equal(result.blueprintCandidate.trustLayerSummary.compilationLayer.compilationGateStatus, "blocked_by_dpf_patch_gate");
  assert.equal(result.blueprintCandidate.trustSnapshot.trustState, "blocked");
  assert.equal(result.blueprintCandidate.trustSnapshot.canProceed, false);
  assert.equal(result.blueprintCandidate.trustSnapshot.nextStage, "pde_conflict_review");
  assert.ok(result.blueprintCandidate.blueprintDirectives.desiredBindingTypes.includes("agent_harness"));
  assert.equal(result.blueprintSummary.supportsNonTextOutputs, false);
  assert.equal(result.assetFamilies.length, 0);
  assert.equal(result.deliverySurfaces.length, 0);
  assert.equal(result.bindingSlots.length, 0);
  assert.equal(result.blueprintCandidate.safetyBoundary.canCompileRuntime, false);
  assert.equal(result.diagnostics.runtimeTouched, false);
});

test("task112 blueprint candidate 被阻断时，asset graph candidate 也必须停留在阻断态", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createBlueprintSampleVault(os.tmpdir());
  const blueprintResult = await agent.buildDpaPackBlueprintCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "generic_pack_buildtime",
      intakePurpose: "pack_blueprint_compilation"
    },
    blueprintDirectives: buildBlueprintDirectives()
  });

  const graphResult = await agent.buildDpaPackAssetGraphCandidate({
    blueprintCandidate: blueprintResult.blueprintCandidate
  });

  assert.equal(graphResult.assetGraphCandidate.schemaVersion, "dpa_pack_asset_graph_candidate_v1");
  assert.equal(graphResult.assetGraphCandidate.trustSnapshot.canProceed, false);
  assert.equal(graphResult.assetGraphCandidate.trustSnapshot.nextStage, "pde_conflict_review");
  assert.equal(graphResult.assetGraphCandidate.graphSummary.sourceBlueprintCompilationStatus, "blocked_by_dpf_patch_gate");
  assert.ok(graphResult.nodes.some((item) => item.nodeType === "pack_blueprint"));
  assert.ok(graphResult.nodes.some((item) => item.nodeType === "governance_gate"));
  assert.equal(graphResult.nodes.some((item) => item.nodeType === "asset_family"), false);
  assert.equal(graphResult.nodes.some((item) => item.nodeType === "binding_slot"), false);
  assert.equal(graphResult.edges.some((item) => item.relation === "requires_gate"), true);
  assert.equal(graphResult.graphSummary.runtimeTouched, false);
});

test("task112 DPA blueprint candidate 会保留来自 patch candidate 的 policy context 追溯", async () => {
  const { dkbAgent: governanceDkbAgent, frontchainAgent: governanceAgent } = createBuildtimeAgents({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createGovernanceEmbeddingClient()
  });
  const governanceSeed = await governanceDkbAgent.runGovernancePackSeed({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });
  const buildStrategyDraft = (await governanceAgent.buildPdeBuildStrategyDraft({
    semanticGrading: {
      schemaVersion: "pde_semantic_grading_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      gradingSummary: {
        totalCandidates: 1
      },
      gradedCandidates: [
        {
          candidateId: "cand_ready",
          candidateType: "fact",
          statement: "应当保留来源登记和证据摘要。",
          sourceId: "src_ready",
          chunkId: "chk_ready",
          evidenceIds: ["ev_ready"],
          authorityLevel: "A",
          trustLevel: "high",
          pdeClass: "source_fact",
          ruleStrength: "informational",
          evidenceStatus: "sufficient_for_review",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          recommendedDecision: "advance_to_pde_review",
          reasons: ["可进入后续候选编译。"],
          semanticAdvisory: {
            candidateId: "cand_ready",
            reason: "该候选已收敛到单一知识登记动作，可继续进入候选编译。",
            confidence: 0.88,
            reviewHints: ["保留知识对象追溯"],
            suggestedPdeClass: "source_fact",
            suggestedScopeStatus: "scope_clear",
            suggestedConflictStatus: "none",
            suggestedEvidenceStatus: "sufficient_for_review"
          },
          knowledgeObjectRefs: [
            { objectId: "ko_policy_register_1", collectionId: "policy_register" }
          ],
          canAffectPack: false,
          requiresHumanReview: true,
          sourceRefs: []
        }
      ]
    },
    pdeInputContract: governanceSeed.pdeInputContract
  })).buildStrategyDraft;
  const patchCandidate = (await governanceAgent.buildDpfPackPatchCandidate({
    buildStrategyDraft
  })).patchCandidate;

  const blueprintResult = await governanceAgent.buildDpaPackBlueprintCandidate({
    patchCandidate,
    blueprintDirectives: buildBlueprintDirectives()
  });

  assert.equal(blueprintResult.blueprintCandidate.sourcePatchCandidateRef.policyContextSummary.contextCount >= 6, true);
  assert.ok(blueprintResult.blueprintCandidate.sourcePatchCandidateRef.trustLayerSummary);
  assert.equal(
    blueprintResult.blueprintCandidate.sourcePatchCandidateRef.trustLayerSummary.compilationLayer.candidateChangeCount >= 1,
    true
  );
  assert.ok(blueprintResult.blueprintCandidate.trustLayerSummary);
  assert.ok(blueprintResult.blueprintCandidate.candidateCollections.candidateChangeRefs.every((item) => Array.isArray(item.policyContextRefs)));
  assert.ok(blueprintResult.blueprintCandidate.candidateCollections.candidateChangeRefs[0].policyContextRefs.length >= 1);
  assert.equal(
    blueprintResult.blueprintCandidate.candidateCollections.candidateChangeRefs[0].semanticAdvisory.reason,
    "该候选已收敛到单一知识登记动作，可继续进入候选编译。"
  );
  assert.equal(
    blueprintResult.blueprintCandidate.candidateCollections.candidateChangeRefs[0].knowledgeObjectRefs[0].objectId,
    "ko_policy_register_1"
  );
  assert.equal(blueprintResult.blueprintCandidate.governanceGates[0].policyContextSummary.contextCount >= 6, true);
});

test("task112 DPA asset graph candidate 会保留候选级 semantic review 摘要", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const blueprintCandidate = {
    schemaVersion: "dpa_pack_blueprint_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "patch_candidate",
    packIdentity: {
      packId: "ops_graph_pack",
      packLabel: "运营图谱 Pack",
      domainKey: "ops_graph",
      blueprintId: "blueprint_ops_graph",
      problemStatement: "验证 asset graph 是否保留候选级语义审查摘要。"
    },
    sourcePatchCandidateRef: {
      schemaVersion: "dpf_pack_patch_candidate_v1"
    },
    directiveCandidateRef: null,
    blueprintDirectives: buildBlueprintDirectives(),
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
        canAutoAdvanceToFinalCompilation: true,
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
          changeId: "chg_graph_1",
          candidateId: "cand_graph_1",
          targetPackArea: "knowledgeBaseFacts",
          approvalStatus: "requires_human_approval",
          governanceResolution: {
            evidenceResolution: "verified_with_public_evidence",
            conflictResolution: "none",
            requiresHumanDecision: false
          },
          governanceDecisionTrace: {
            topAuthorityLevel: "A"
          },
          semanticAdvisory: {
            candidateId: "cand_graph_1",
            reason: "该候选已限定为知识事实登记。",
            confidence: 0.91,
            suggestedPdeClass: "source_fact",
            suggestedScopeStatus: "scope_clear",
            suggestedConflictStatus: "none",
            suggestedEvidenceStatus: "sufficient_for_review"
          },
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: []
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
        semanticAdvisoryCount: 1,
        readyForPdeReviewCount: 1
      },
      governanceLayer: {
        governanceResolutionCount: 1,
        governanceFinalRecommendationStatus: "ready_for_candidate_compilation",
        governedDecisionCount: 1
      },
      compilationLayer: {
        candidateChangeCount: 1,
        compilationGateStatus: "ready_for_blueprint_compilation",
        canAutoAdvanceToFinalCompilation: true
      }
    }),
    trustSnapshot: {
      trustState: "ready_for_next_stage",
      trustedSignals: [],
      openRisks: [],
      humanReviewRequired: true,
      canProceed: true,
      nextStage: "dpa_pack_asset_graph_candidate",
      proceedCondition: "允许继续生成关系图。"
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

  const candidateNode = graphResult.nodes.find((item) => item.nodeId === "candidate_change:chg_graph_1");
  assert.equal(candidateNode.attributes.semanticReview.reason, "该候选已限定为知识事实登记。");
  assert.equal(candidateNode.attributes.semanticReview.suggestedPdeClass, "source_fact");
});

test("task112 DPA blueprint candidate 会继续保留治理决议追溯", async () => {
  const { frontchainAgent: governanceAgent } = createBuildtimeAgents({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createGovernanceEmbeddingClient()
  });

  const buildStrategyDraft = (await governanceAgent.buildPdeBuildStrategyDraft({
    semanticGrading: {
      schemaVersion: "pde_semantic_grading_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      gradingSummary: {
        totalCandidates: 1
      },
      gradedCandidates: [
        {
          candidateId: "cand_governed",
          candidateType: "fact",
          statement: "应当保留来源登记和证据摘要。",
          sourceId: "src_governed",
          chunkId: "chk_governed",
          evidenceIds: ["ev_governed"],
          authorityLevel: "A",
          trustLevel: "high",
          pdeClass: "source_fact",
          ruleStrength: "informational",
          evidenceStatus: "sufficient_for_review",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_human_approval",
          recommendedDecision: "hold_for_human_approval",
          reasons: ["公开补证已完成，但仍要求人工裁决。"],
          governanceResolution: {
            evidenceResolution: "verified_with_public_evidence",
            conflictResolution: "false_conflict",
            requiresHumanDecision: true,
            recommendedPdeAction: "ready_for_pde_review",
            externalEvidenceSummary: {
              researchStatus: "researched",
              topAuthorityLevel: "A",
              topLinks: [
                {
                  title: "官网材料",
                  link: "https://example.com/policy",
                  authorityLevel: "A"
                }
              ]
            },
            supportingRefs: {
              verifiedFindingRefs: [
                {
                  findingId: "finding_verified_1"
                }
              ],
              unresolvedGapRefs: [],
              confirmedConflictRefs: [],
              falseConflictRefs: [],
              boundaryConflictRefs: [],
              humanDecisionRefs: [
                {
                  decisionId: "decision_human_1"
                }
              ],
              externalResearchRefs: [
                {
                  queueItemId: "research_1"
                }
              ]
            }
          },
          canAffectPack: false,
          requiresHumanReview: true,
          sourceRefs: []
        }
      ]
    }
  })).buildStrategyDraft;

  const patchCandidate = (await governanceAgent.buildDpfPackPatchCandidate({
    buildStrategyDraft
  })).patchCandidate;

  const blueprintResult = await governanceAgent.buildDpaPackBlueprintCandidate({
    patchCandidate,
    blueprintDirectives: buildBlueprintDirectives()
  });

  const governedRef = blueprintResult.blueprintCandidate.candidateCollections.candidateChangeRefs[0];
  assert.equal(governedRef.governanceResolution.evidenceResolution, "verified_with_public_evidence");
  assert.equal(governedRef.governanceResolution.requiresHumanDecision, true);
  assert.equal(governedRef.governanceDecisionTrace.verifiedFindingCount, 1);
  assert.equal(governedRef.governanceDecisionTrace.humanDecisionCount, 1);
  assert.equal(governedRef.governanceDecisionTrace.externalResearchCount, 1);
  assert.equal(governedRef.governanceDecisionTrace.topAuthorityLevel, "A");
  assert.equal(governedRef.governanceDecisionTrace.topPublicEvidenceLinks[0].link, "https://example.com/policy");
  assert.equal(blueprintResult.blueprintCandidate.compilationGate.governanceReadiness.humanDecisionCount, 1);
  assert.equal(blueprintResult.blueprintCandidate.compilationGate.governanceReadiness.canAutoAdvanceToFinalCompilation, false);
  assert.equal(
    blueprintResult.blueprintCandidate.governanceGates.find((item) => item.gateId === "gate_boundary_review").status,
    "pending"
  );
  assert.equal(
    blueprintResult.blueprintCandidate.governanceGates.find((item) => item.gateId === "gate_evidence_review").status,
    "satisfied"
  );
});

test("task112 DPA blueprint candidate 会继承 PDE 待复核状态为治理阻断", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();

  const blueprintResult = await agent.buildDpaPackBlueprintCandidate({
    patchCandidate: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      sourceBuildStrategyRef: {
        schemaVersion: "pde_build_strategy_draft_v1",
        generatedBy: "Kepler",
        generatedAt: new Date().toISOString(),
        strategySummary: {
          totalReviewedCandidates: 3,
          candidateCompilationCount: 3
        },
        policyContextSummary: null,
        candidateDecisionCount: 3
      },
      patchCandidateSummary: {
        totalGradedCandidates: 3,
        candidateChangeCount: 3
      },
      candidateChanges: [
        {
          changeId: "chg_evidence",
          candidateId: "cand_evidence",
          sourceCandidateType: "rule",
          pdeClass: "business_rule_candidate",
          reviewLane: "needs_evidence",
          dpfEligibility: "eligible_after_human_approval",
          operationKind: "defer_candidate",
          targetPackArea: "businessRules",
          proposedPatchShape: {
            patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1",
            targetPackArea: "businessRules",
            candidateClass: "business_rule_candidate",
            suggestedEntryType: "rule",
            statementDigest: "需要补证据后再编译。",
            executable: false
          },
          governanceResolution: null,
          governanceDecisionTrace: null,
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: ["ev_evidence"],
          approvalStatus: "requires_evidence_review",
          canAffectPack: false,
          isExecutablePatch: false,
          reasons: ["证据不足。"]
        },
        {
          changeId: "chg_conflict",
          candidateId: "cand_conflict",
          sourceCandidateType: "rule",
          pdeClass: "business_rule_candidate",
          reviewLane: "conflict_review",
          dpfEligibility: "eligible_after_human_approval",
          operationKind: "defer_candidate",
          targetPackArea: "businessRules",
          proposedPatchShape: {
            patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1",
            targetPackArea: "businessRules",
            candidateClass: "business_rule_candidate",
            suggestedEntryType: "rule",
            statementDigest: "需要冲突复核后再编译。",
            executable: false
          },
          governanceResolution: null,
          governanceDecisionTrace: null,
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: ["ev_conflict"],
          approvalStatus: "requires_conflict_review",
          canAffectPack: false,
          isExecutablePatch: false,
          reasons: ["存在冲突。"]
        },
        {
          changeId: "chg_boundary",
          candidateId: "cand_boundary",
          sourceCandidateType: "constraint",
          pdeClass: "constraint_candidate",
          reviewLane: "needs_boundary",
          dpfEligibility: "eligible_after_human_approval",
          operationKind: "defer_candidate",
          targetPackArea: "constraints",
          proposedPatchShape: {
            patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1",
            targetPackArea: "constraints",
            candidateClass: "constraint_candidate",
            suggestedEntryType: "constraint",
            statementDigest: "需要边界复核后再编译。",
            executable: false
          },
          governanceResolution: null,
          governanceDecisionTrace: null,
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: ["ev_boundary"],
          approvalStatus: "requires_boundary_review",
          canAffectPack: false,
          isExecutablePatch: false,
          reasons: ["边界不清。"]
        }
      ],
      targetPackAreaSuggestions: [
        {
          targetPackArea: "businessRules",
          candidateCount: 2,
          changeIds: ["chg_evidence", "chg_conflict"],
          operationKinds: ["defer_candidate"],
          reason: "候选待复核。"
        },
        {
          targetPackArea: "constraints",
          candidateCount: 1,
          changeIds: ["chg_boundary"],
          operationKinds: ["defer_candidate"],
          reason: "候选待复核。"
        }
      ],
      trustSnapshot: {
        trustState: "candidate_only",
        trustedSignals: [],
        openRisks: [],
        humanReviewRequired: true,
        canProceed: true,
        nextStage: "dpa_pack_blueprint_candidate",
        proceedCondition: "仍可继续生成 Blueprint 候选，但必须保留治理阻断。"
      },
      safetyBoundary: {
        lifecycle: "build_time_dpf_patch_candidate_only",
        canGeneratePackPatch: false,
        canAffectPack: false,
        requiresHumanApproval: true,
        runtimeTouched: false,
        forbiddenActions: [],
        boundaryAnswers: {}
      },
      diagnostics: {
        sourceMode: "build_strategy_draft",
        sourceBuildStrategySchemaVersion: "pde_build_strategy_draft_v1",
        candidateDecisionCount: 3,
        candidateChangeCount: 3,
        runtimeTouched: false
      }
    },
    blueprintDirectives: buildBlueprintDirectives()
  });

  assert.equal(blueprintResult.blueprintCandidate.compilationGate.governanceReadiness.unresolvedEvidenceCount, 1);
  assert.equal(blueprintResult.blueprintCandidate.compilationGate.governanceReadiness.confirmedConflictCount, 1);
  assert.equal(blueprintResult.blueprintCandidate.compilationGate.governanceReadiness.boundaryConflictCount, 1);
  assert.equal(blueprintResult.blueprintCandidate.compilationGate.governanceReadiness.canAutoAdvanceToFinalCompilation, false);
  assert.ok(
    blueprintResult.blueprintCandidate.compilationGate.governanceReadiness.openReviewReasons.some((item) => item.includes("证据缺口"))
  );
  assert.ok(
    blueprintResult.blueprintCandidate.compilationGate.governanceReadiness.openReviewReasons.some((item) => item.includes("冲突待复核"))
  );
});

test("task112 DPA blueprint candidate 会尊重 DPF patchCompilationGate，不会绕过上游准入", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();

  const blueprintResult = await agent.buildDpaPackBlueprintCandidate({
    patchCandidate: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      sourceBuildStrategyRef: {
        schemaVersion: "pde_build_strategy_draft_v1",
        generatedBy: "Kepler",
        generatedAt: new Date().toISOString(),
        strategySummary: {
          totalReviewedCandidates: 1,
          candidateCompilationCount: 1
        },
        trustLayerSummary: {},
        patchCandidateSummary: null,
        policyContextSummary: null
      },
      candidateCompilationIntake: {
        schemaVersion: "tad_os_dpf_candidate_compilation_intake_v1",
        sourceCompilationGateStatus: "ready_for_dpf_candidate_compilation",
        sourceQueueCounts: {
          candidateCompilationQueueCount: 1,
          deferredReviewQueueCount: 0,
          blockedQueueCount: 0
        },
        approvalModeDistribution: {
          human_approval_before_candidate_promotion: 1
        },
        targetPackAreaHintDistribution: {
          businessRules: 1
        },
        consumedDecisionCount: 1,
        unresolvedQueueItemCount: 1,
        duplicateDecisionRefCount: 0,
        duplicateCandidateRefCount: 0,
        eligibleDecisionOutsideQueueCount: 0,
        unresolvedQueueItems: [
          {
            decisionId: "decision_missing",
            candidateId: "cand_1"
          }
        ],
        duplicateDecisionRefs: [],
        duplicateCandidateRefs: [],
        eligibleDecisionsOutsideQueue: [],
        queueIntegrityPassed: false,
        consumedSelections: []
      },
      patchCandidateSummary: {
        totalGradedCandidates: 1,
        candidateCompilationQueueCount: 1,
        candidateChangeCount: 1,
        targetPackAreaDistribution: { businessRules: 1 },
        operationKindDistribution: { add_candidate_rule: 1 },
        semanticAdvisoryChangeCount: 0,
        knowledgeObjectLinkedChangeCount: 0
      },
      patchCompilationGate: {
        status: "blocked_by_source_queue_integrity",
        ready: false,
        reason: "PDE -> DPF candidate compilation queue 不一致。",
        nextStage: "pde_build_strategy_draft",
        proceedCondition: "必须先修正上游 queue。",
        sourceCompilationGate: {
          status: "ready_for_dpf_candidate_compilation"
        },
        reviewReadiness: {
          candidateChangeCount: 1,
          evidenceReviewCount: 0,
          boundaryReviewCount: 0,
          conflictReviewCount: 0,
          humanApprovalCount: 1,
          unresolvedQueueItemCount: 1,
          queueIntegrityPassed: false,
          canAutoAdvanceToBlueprintCompilation: false
        },
        blockingReasons: [
          "存在 1 条 PDE queue 项无法映射到 DPF 决议输入。"
        ]
      },
      trustLayerSummary: {
        sourceLayer: null,
        knowledgeLayer: null,
        semanticLayer: null,
        governanceLayer: null,
        compilationLayer: {
          candidateChangeCount: 1
        }
      },
      candidateChanges: [
        {
          changeId: "chg_1",
          candidateId: "cand_1",
          sourceCandidateType: "rule",
          pdeClass: "business_rule_candidate",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_human_approval",
          operationKind: "add_candidate_rule",
          targetPackArea: "businessRules",
          proposedPatchShape: {
            patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1",
            targetPackArea: "businessRules",
            candidateClass: "business_rule_candidate",
            suggestedEntryType: "rule",
            statementDigest: "候选本身不空，但上游 queue 有问题。",
            executable: false
          },
          approvalStatus: "requires_human_approval",
          canAffectPack: false,
          isExecutablePatch: false,
          reasons: ["等待人工审批。"],
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: [],
          sourceCompilationQueueRef: {
            decisionId: "decision_1",
            candidateId: "cand_1",
            approvalMode: "human_approval_before_candidate_promotion",
            targetPackAreaHint: "businessRules"
          }
        }
      ],
      targetPackAreaSuggestions: [
        {
          targetPackArea: "businessRules",
          candidateCount: 1,
          changeIds: ["chg_1"],
          operationKinds: ["add_candidate_rule"],
          reason: "候选待编排。"
        }
      ],
      trustSnapshot: {
        trustState: "blocked",
        trustedSignals: [],
        openRisks: [],
        humanReviewRequired: true,
        canProceed: false,
        nextStage: "pde_build_strategy_draft",
        proceedCondition: "上游 queue 有问题，不能继续。"
      },
      safetyBoundary: {
        lifecycle: "build_time_dpf_patch_candidate_only",
        canGeneratePackPatch: false,
        canAffectPack: false,
        requiresHumanApproval: true,
        runtimeTouched: false,
        forbiddenActions: [],
        boundaryAnswers: {}
      },
      diagnostics: {
        sourceMode: "build_strategy_draft",
        sourceBuildStrategySchemaVersion: "pde_build_strategy_draft_v1",
        candidateDecisionCount: 1,
        sourceCandidateCompilationQueueCount: 1,
        sourceDeferredReviewQueueCount: 0,
        sourceBlockedQueueCount: 0,
        candidateChangeCount: 1,
        sourceCompilationGateStatus: "ready_for_dpf_candidate_compilation",
        semanticAdvisoryChangeCount: 0,
        knowledgeObjectLinkedChangeCount: 0,
        runtimeTouched: false
      }
    },
    blueprintDirectives: buildBlueprintDirectives()
  });

  assert.equal(blueprintResult.blueprintCandidate.compilationGate.status, "blocked_by_dpf_queue_integrity");
  assert.equal(blueprintResult.blueprintCandidate.compilationGate.ready, false);
  assert.equal(blueprintResult.blueprintCandidate.compilationGate.sourcePatchGateStatus, "blocked_by_source_queue_integrity");
  assert.equal(blueprintResult.blueprintCandidate.compilationGate.sourceQueueIntegrityPassed, false);
  assert.equal(blueprintResult.blueprintCandidate.assetFamilies.length, 0);
  assert.equal(blueprintResult.blueprintCandidate.deliverySurfaces.length, 0);
  assert.equal(blueprintResult.blueprintCandidate.bindingSlots.length, 0);
  assert.equal(
    blueprintResult.blueprintCandidate.trustLayerSummary.compilationLayer.sourceQueueIntegrityPassed,
    false
  );
  assert.equal(
    blueprintResult.blueprintCandidate.diagnostics.sourcePatchCompilationGateStatus,
    "blocked_by_source_queue_integrity"
  );
});

test("task112 DPA asset graph candidate 会尊重 blueprint compilation gate，不会把被阻断 blueprint 继续推进到 Bundle", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const blueprintCandidate = {
    schemaVersion: "dpa_pack_blueprint_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "patch_candidate",
    packIdentity: {
      packId: "blocked_ops_pack",
      packLabel: "阻断编译 Pack",
      domainKey: "blocked_ops",
      blueprintId: "blueprint_blocked_ops",
      problemStatement: "验证 blueprint gate 阻断时 asset graph 不得继续推进。"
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
      candidateCompilationIntakeSummary: {
        schemaVersion: "tad_os_dpf_candidate_compilation_intake_v1",
        sourceCompilationGateStatus: "ready_for_dpf_candidate_compilation",
        consumedDecisionCount: 1,
        queueIntegrityPassed: false
      },
      patchCompilationGate: {
        status: "blocked_by_source_queue_integrity",
        ready: false,
        blockingReasons: ["DPF candidate compilation intake 未通过完整性校验。"],
        reviewReadiness: {
          queueIntegrityPassed: false,
          unresolvedQueueItemCount: 1
        }
      },
      trustLayerSummary: buildTrustLayerSummaryFixture(),
      policyContextSummary: null
    },
    directiveCandidateRef: null,
    blueprintDirectives: buildBlueprintDirectives(),
    compilationGate: {
      status: "blocked_by_dpf_queue_integrity",
      promotableCandidateCount: 1,
      ready: false,
      sourcePatchGateStatus: "blocked_by_source_queue_integrity",
      sourceQueueIntegrityPassed: false,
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
      reasons: ["DPF candidate compilation intake 未通过完整性校验，当前不能继续进入 Blueprint 编排。"]
    },
    assetFamilies: [],
    deliverySurfaces: [],
    bindingSlots: [],
    bindingRegistrySnapshot: [],
    governanceGates: [],
    candidateCollections: {
      candidateChangeRefs: [
        {
          changeId: "chg_blocked_1",
          candidateId: "cand_blocked_1",
          targetPackArea: "businessRules",
          operationKind: "add_candidate_rule",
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
          evidenceIds: ["ev_blocked_1"]
        }
      ],
      policyContextSummary: null
    },
    trustLayerSummary: buildTrustLayerSummaryFixture({
      compilationLayer: {
        candidateChangeCount: 1,
        compilationGateStatus: "blocked_by_dpf_queue_integrity",
        sourcePatchGateStatus: "blocked_by_source_queue_integrity",
        sourceQueueIntegrityPassed: false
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
      sourcePatchCompilationGateStatus: "blocked_by_source_queue_integrity",
      runtimeTouched: false
    }
  };

  const graphResult = await agent.buildDpaPackAssetGraphCandidate({
    blueprintCandidate
  });

  assert.equal(graphResult.assetGraphCandidate.graphSummary.sourceBlueprintCompilationStatus, "blocked_by_dpf_queue_integrity");
  assert.equal(graphResult.assetGraphCandidate.trustSnapshot.canProceed, false);
  assert.equal(graphResult.assetGraphCandidate.trustSnapshot.nextStage, "dpa_blueprint_review");
  assert.ok(
    graphResult.assetGraphCandidate.trustSnapshot.openRisks.some((item) => item.includes("Blueprint 编译门尚未打开"))
  );
});

test("task112 DPF build-time API 可返回 blueprint 与 asset graph candidate", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const vaultDir = createBlueprintSampleVault(projectTempRoot);
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const blueprintResponse = await invokeJson(server, "POST", "/api/v0/dpa/pack-blueprint-candidate", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "generic_pack_buildtime",
      intakePurpose: "pack_blueprint_compilation"
    },
    blueprintDirectives: buildBlueprintDirectives()
  });

  assert.equal(blueprintResponse.statusCode, 200);
  assert.equal(blueprintResponse.body.directiveCandidate.schemaVersion, "dpa_blueprint_directives_candidate_v1");
  assert.equal(blueprintResponse.body.blueprintCandidate.schemaVersion, "dpa_pack_blueprint_candidate_v1");
  assert.equal(Array.isArray(blueprintResponse.body.bindingSlots), true);
  assert.equal(blueprintResponse.body.bindingSlots.length, 0);
  assert.equal(blueprintResponse.body.compilationGate.status, "blocked_by_dpf_patch_gate");
  assert.ok(blueprintResponse.body.blueprintCandidate.trustSnapshot);

  const graphResponse = await invokeJson(server, "POST", "/api/v0/dpa/pack-asset-graph-candidate", {
    blueprintCandidate: blueprintResponse.body.blueprintCandidate
  });

  assert.equal(graphResponse.statusCode, 200);
  assert.equal(graphResponse.body.assetGraphCandidate.schemaVersion, "dpa_pack_asset_graph_candidate_v1");
  assert.equal(graphResponse.body.assetGraphCandidate.trustSnapshot.canProceed, false);
  assert.ok(graphResponse.body.assetGraphCandidate.trustSnapshot);
  assert.ok(graphResponse.body.nodes.some((item) => item.nodeType === "governance_gate"));
  assert.equal(graphResponse.body.nodes.some((item) => item.nodeType === "delivery_surface"), false);
  assert.equal(graphResponse.body.nodes.some((item) => item.nodeType === "binding_contract"), false);
});

test("task112 DPA 源码不依赖运行链和 school 专属实现", () => {
  const baseDir = path.join(process.cwd(), "modules", "dpa");
  const source = listJsFiles(baseDir)
    .map((filePath) => fs.readFileSync(filePath, "utf8"))
    .join("\n");

  for (const pattern of [
    "packs/school-safety-v2",
    "schoolContext",
    "schoolStage",
    "themeId",
    "audienceMode",
    "modules/pma-v2",
    "modules/active-context-v2",
    "modules/rnc-v2",
    "modules/tr-v2",
    "runtime-v2"
  ]) {
    assert.equal(source.includes(pattern), false, `仍命中禁止标记: ${pattern}`);
  }
});

test("task112 DPA 指令提取不会把资料格式词误判成文件包交付", async () => {
  const result = buildBlueprintDirectivesCandidate({
    candidatePool: {
      schemaVersion: "tad_os_dkb_source_candidate_pool_v1",
      sourceSummary: {
        projectId: "generic_pack_buildtime"
      },
      sourceDocuments: [
        {
          sourceId: "src_docx",
          title: "校园安全资料",
          rawTextPreview: "这里只说明校园安全内容，不涉及导出交付。",
          sourceType: "docx",
          tags: ["docx", "imported"]
        }
      ],
      candidateFacts: [
        {
          candidateId: "cand_fact_1",
          statement: "标题必须用大括号包裹。",
          label: "格式要求",
          sourceRefs: []
        }
      ],
      candidateRules: [],
      candidateActionPoints: [],
      candidateConstraints: []
    },
    sourceRoot: "/tmp/generic-pack-buildtime"
  });

  assert.equal(result.suggestedDirectives.desiredDeliveryModes.includes("file_bundle"), false);
});

test("task112 DPA 指令提取不会把禁止 LLM 干预的治理文本误判成模型绑定", async () => {
  const result = buildBlueprintDirectivesCandidate({
    candidatePool: {
      schemaVersion: "tad_os_dkb_source_candidate_pool_v1",
      sourceSummary: {
        projectId: "generic_pack_buildtime"
      },
      sourceDocuments: [
        {
          sourceId: "src_rule_1",
          title: "治理规则",
          rawTextPreview: "LLM不得干预前置优先级裁决，必须保持固定风险顺序。"
        }
      ],
      candidateFacts: [],
      candidateRules: [
        {
          candidateId: "cand_rule_1",
          statement: "LLM不得干预前置优先级裁决。",
          label: "治理红线",
          sourceRefs: []
        }
      ],
      candidateActionPoints: [],
      candidateConstraints: []
    },
    sourceRoot: "/tmp/generic-pack-buildtime"
  });

  assert.equal(result.suggestedDirectives.desiredBindingTypes.includes("llm_service"), false);
  assert.equal(
    result.suggestedDirectives.targetSystems.some((item) => item.systemId === "llm_service_system"),
    false
  );
});

test("task112 DPA 指令提取不会把泛流程措辞误判成工作流执行，但会保留显式流程系统线索", async () => {
  const genericResult = buildBlueprintDirectivesCandidate({
    candidatePool: {
      schemaVersion: "tad_os_dkb_source_candidate_pool_v1",
      sourceSummary: {
        projectId: "generic_pack_buildtime"
      },
      sourceDocuments: [],
      candidateFacts: [],
      candidateRules: [],
      candidateActionPoints: [
        {
          candidateId: "cand_action_1",
          statement: "制定安全教育计划并推进落实。",
          label: "推进动作",
          sourceRefs: []
        }
      ],
      candidateConstraints: []
    },
    sourceRoot: "/tmp/generic-pack-buildtime"
  });

  assert.equal(genericResult.suggestedDirectives.desiredDeliveryModes.includes("workflow_execution"), false);

  const explicitResult = buildBlueprintDirectivesCandidate({
    candidatePool: {
      schemaVersion: "tad_os_dkb_source_candidate_pool_v1",
      sourceSummary: {
        projectId: "generic_pack_buildtime"
      },
      sourceDocuments: [],
      candidateFacts: [],
      candidateRules: [],
      candidateActionPoints: [
        {
          candidateId: "cand_action_2",
          statement: "接入审批流引擎，自动分派复核工单。",
          label: "流程系统接入",
          sourceRefs: []
        }
      ],
      candidateConstraints: []
    },
    sourceRoot: "/tmp/generic-pack-buildtime"
  });

  assert.equal(explicitResult.suggestedDirectives.desiredDeliveryModes.includes("workflow_execution"), true);
});

test("task112 DPA blueprint candidate 会透传来源谱系摘要", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();

  const blueprintResult = await agent.buildDpaPackBlueprintCandidate({
    patchCandidate: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      sourceMode: "build_strategy_draft",
      sourceBuildStrategyRef: {
        schemaVersion: "pde_build_strategy_draft_v1",
        generatedBy: "Kepler",
        generatedAt: new Date().toISOString(),
        strategySummary: {
          totalReviewedCandidates: 2
        },
        compilationStrategySummary: {
          candidateCompilationQueueCount: 2,
          deferredReviewQueueCount: 0,
          blockedQueueCount: 0,
          dpfConsumptionHints: {
            outputAudience: "dpf_only"
          }
        },
        compilationGate: {
          status: "ready_for_dpf_candidate_compilation",
          ready: true,
          reason: "可以继续进入 DPF candidate 编译。",
          nextStage: "dpf_pack_patch_candidate"
        },
        policyContextSummary: null,
        candidateDecisionCount: 2,
        semanticAdvisoryCount: 0,
        sourceLineageSummary: {
          sourceDocumentCount: 2,
          containsRemoteSource: true
        },
        trustLayerSummary: {}
      },
      candidateCompilationIntake: {
        schemaVersion: "tad_os_dpf_candidate_compilation_intake_v1",
        sourceCompilationGateStatus: "ready_for_dpf_candidate_compilation",
        sourceQueueCounts: {
          candidateCompilationQueueCount: 2,
          deferredReviewQueueCount: 0,
          blockedQueueCount: 0
        },
        approvalModeDistribution: {
          human_approval_before_candidate_promotion: 2
        },
        targetPackAreaHintDistribution: {
          businessRules: 1,
          knowledgeBaseFacts: 1
        },
        consumedDecisionCount: 2,
        unresolvedQueueItemCount: 0,
        duplicateDecisionRefCount: 0,
        duplicateCandidateRefCount: 0,
        eligibleDecisionOutsideQueueCount: 0,
        unresolvedQueueItems: [],
        duplicateDecisionRefs: [],
        duplicateCandidateRefs: [],
        eligibleDecisionsOutsideQueue: [],
        sourceLineageSummary: {
          referencedSourceCount: 2,
          referencedSourceIds: ["src_local", "src_feishu"],
          referencedSourceTypeDistribution: {
            docx: 1,
            feishu_doc_link: 1
          },
          referencedConnectorTypeDistribution: {
            docx: 1,
            feishu_doc_link: 1
          },
          referencedOriginTypeDistribution: {
            local_file: 1,
            remote_url: 1
          },
          referencedRemoteSourceCount: 1,
          referencedLocalSourceCount: 1,
          referencedUnknownSourceCount: 0,
          referencedContainsRemoteSource: true,
          referencedMixedSourceTypes: true,
          referencedMixedConnectorTypes: true,
          referencedSampleOrigins: [
            {
              sourceId: "src_feishu",
              originPath: "https://feishu.example/docx/doc_001",
              sourceType: "feishu_doc_link",
              connectorType: "feishu_doc_link"
            }
          ]
        },
        queueIntegrityPassed: true,
        consumedSelections: []
      },
      patchCandidateSummary: {
        totalGradedCandidates: 2,
        candidateCompilationQueueCount: 2,
        candidateChangeCount: 2,
        targetPackAreaDistribution: {
          businessRules: 1,
          knowledgeBaseFacts: 1
        },
        operationKindDistribution: {
          add_candidate_rule: 1,
          add_candidate_fact: 1
        },
        semanticAdvisoryChangeCount: 0,
        knowledgeObjectLinkedChangeCount: 0
      },
      patchCompilationGate: {
        status: "ready_for_blueprint_compilation",
        ready: true,
        reason: "当前已形成 candidate changes，可以继续进入 Blueprint 编译。",
        nextStage: "dpa_pack_blueprint_candidate",
        proceedCondition: "可以进入 Blueprint 编译。",
        sourceCompilationGate: {
          status: "ready_for_dpf_candidate_compilation"
        },
        reviewReadiness: {
          candidateChangeCount: 2,
          evidenceReviewCount: 0,
          boundaryReviewCount: 0,
          conflictReviewCount: 0,
          humanApprovalCount: 2,
          unresolvedQueueItemCount: 0,
          queueIntegrityPassed: true,
          canAutoAdvanceToBlueprintCompilation: false
        },
        blockingReasons: ["仍有 2 条候选变更需要人工审批。"]
      },
      trustLayerSummary: {
        sourceLayer: {
          sourceDocumentCount: 2,
          chunkCount: 2,
          authorityLevelDistribution: {
            A: 1,
            B: 1
          },
          authorityScoreSummary: {
            average: 0.85
          },
          sourceLineageSummary: {
            sourceDocumentCount: 2,
            containsRemoteSource: true,
            stage: "dpf_pack_patch_candidate",
            stageReferencedSourceLineageSummary: {
              referencedSourceCount: 2,
              referencedContainsRemoteSource: true,
              referencedConnectorTypeDistribution: {
                docx: 1,
                feishu_doc_link: 1
              }
            }
          }
        },
        knowledgeLayer: {},
        semanticLayer: {},
        governanceLayer: {},
        compilationLayer: {
          candidateChangeCount: 2,
          referencedSourceCount: 2,
          referencedContainsRemoteSource: true
        }
      },
      candidateChanges: [
        {
          changeId: "chg_local",
          candidateId: "cand_local",
          sourceCandidateType: "rule",
          pdeClass: "business_rule_candidate",
          ruleStrength: "strong_rule_candidate",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          operationKind: "add_candidate_rule",
          targetPackArea: "businessRules",
          proposedPatchShape: {
            patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1",
            targetPackArea: "businessRules",
            candidateClass: "business_rule_candidate",
            statementDigest: "本地规则候选",
            executable: false
          },
          sourceRefs: [
            {
              sourceId: "src_local",
              originPath: "/tmp/local-policy.docx"
            }
          ],
          knowledgeObjectRefs: [],
          evidenceIds: ["ev_local"],
          approvalStatus: "requires_human_approval",
          canAffectPack: false,
          isExecutablePatch: false,
          reasons: ["允许进入候选编译。"]
        },
        {
          changeId: "chg_feishu",
          candidateId: "cand_feishu",
          sourceCandidateType: "fact",
          pdeClass: "source_fact",
          ruleStrength: "informational",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          operationKind: "add_candidate_fact",
          targetPackArea: "knowledgeBaseFacts",
          proposedPatchShape: {
            patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1",
            targetPackArea: "knowledgeBaseFacts",
            candidateClass: "source_fact",
            statementDigest: "远程资料候选",
            executable: false
          },
          sourceRefs: [
            {
              sourceId: "src_feishu",
              originPath: "https://feishu.example/docx/doc_001"
            }
          ],
          knowledgeObjectRefs: [],
          evidenceIds: ["ev_feishu"],
          approvalStatus: "requires_human_approval",
          canAffectPack: false,
          isExecutablePatch: false,
          reasons: ["允许进入候选编译。"]
        }
      ],
      targetPackAreaSuggestions: [],
      trustSnapshot: {
        trustState: "candidate_only",
        trustedSignals: [],
        openRisks: [],
        humanReviewRequired: true,
        canProceed: false,
        nextStage: "human_blueprint_review",
        proceedCondition: "需要人工审查"
      },
      safetyBoundary: {
        canAffectPack: false,
        requiresHumanApproval: true,
        runtimeTouched: false
      },
      diagnostics: {
        runtimeTouched: false
      }
    },
    blueprintDirectives: buildBlueprintDirectives()
  });

  assert.equal(
    blueprintResult.blueprintCandidate.sourcePatchCandidateRef.sourceLineageSummary.referencedContainsRemoteSource,
    true
  );
  assert.equal(
    blueprintResult.blueprintCandidate.candidateCollections.sourceLineageSummary.referencedConnectorTypeDistribution.feishu_doc_link,
    1
  );
  assert.equal(
    blueprintResult.blueprintCandidate.trustLayerSummary.sourceLayer.sourceLineageSummary.stage,
    "dpa_pack_blueprint_candidate"
  );
  assert.equal(
    blueprintResult.blueprintSummary.referencedContainsRemoteSource,
    true
  );
});
