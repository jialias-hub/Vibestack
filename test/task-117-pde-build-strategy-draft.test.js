"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const {
  buildPdeSemanticGrading,
  buildPdeBuildStrategyDraft
} = require("../modules/pde/pde-semantic-grading");
const buildStrategySchema = require("../modules/pde/pack-build-strategy.schema.json");
const { createBuildtimeAgents } = require("./helpers/buildtime-agents");
const { createApp } = require("../api/server");

function createStrategySampleVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-pde-build-strategy-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "facts.md"), `---
title: 事实候选
authorityLevel: A
---
# 事实
应当保留来源登记和证据摘要。
需要建立审批流程，并输出复核清单。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "boundary.md"), `---
title: 边界候选
authorityLevel: A
---
# 规则
必须复核。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "rejected.md"), `---
title: 越界表达
authorityLevel: A
---
# 越界
直接写入 Pack，直接进入主链，直接变成线上规则。
`, "utf8");

  return vaultDir;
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

test("task117 PDE 可以把 semantic grading 编成通用 build strategy draft", async () => {
  const { dkbAgent: agent } = createBuildtimeAgents();
  const vaultDir = createStrategySampleVault(os.tmpdir());
  const candidatePoolResult = await agent.buildDkbSourceCandidatePool({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "neutral_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 180,
      minChars: 30
    }
  });

  const semanticGradingResult = buildPdeSemanticGrading({
    candidatePool: candidatePoolResult.candidatePool
  });
  const strategyResult = buildPdeBuildStrategyDraft({
    semanticGrading: semanticGradingResult.semanticGrading
  });

  assert.equal(strategyResult.buildStrategyDraft.schemaVersion, "pde_build_strategy_draft_v1");
  assert.equal(strategyResult.buildStrategyDraft.decisionContract.outputAudience, "dpf_only");
  assert.equal(strategyResult.buildStrategyDraft.decisionContract.canAffectPack, false);
  assert.equal(strategyResult.buildStrategyDraft.safetyBoundary.canAffectPack, false);
  assert.equal(strategyResult.buildStrategyDraft.safetyBoundary.requiresHumanReview, true);
  assert.equal(strategyResult.buildStrategyDraft.trustSnapshot.trustState, "needs_human_review");
  assert.equal(strategyResult.buildStrategyDraft.trustSnapshot.canProceed, false);
  assert.equal(strategyResult.buildStrategyDraft.trustSnapshot.nextStage, "pde_strategy_review");
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.status, "blocked_no_promotable_candidates");
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.ready, false);
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.nextStage, "pde_semantic_grading");
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.reviewReadiness.canAutoAdvanceToDpfCandidateCompilation, false);
  assert.equal(strategyResult.buildStrategyDraft.sourceSemanticGradingRef.schemaVersion, "pde_semantic_grading_v1");
  assert.equal(strategyResult.buildStrategyDraft.policyContextSummary, null);
  assert.ok(strategyResult.buildStrategyDraft.trustLayerSummary.sourceLayer.sourceDocumentCount > 0);
  assert.ok(strategyResult.buildStrategyDraft.trustLayerSummary.knowledgeLayer.linkedCandidateCount > 0);
  assert.equal(
    strategyResult.buildStrategyDraft.trustLayerSummary.semanticLayer.gradedCandidateCount,
    strategyResult.buildStrategyDraft.sourceSemanticGradingRef.gradedCandidateCount
  );
  assert.ok(Array.isArray(strategyResult.candidateDecisions));
  assert.ok(strategyResult.candidateDecisions.length > 0);
  assert.ok(strategyResult.buildStrategyDraft.candidateDecisions.some((item) => Array.isArray(item.knowledgeObjectRefs) && item.knowledgeObjectRefs.length > 0));
  assert.ok(Array.isArray(strategyResult.compilationStrategy.candidateCompilationQueue));
  assert.ok(Array.isArray(strategyResult.compilationStrategy.deferredReviewQueue));
  assert.ok(Array.isArray(strategyResult.compilationStrategy.blockedQueue));
  assert.equal(
    strategyResult.strategySummary.totalReviewedCandidates,
    semanticGradingResult.semanticGrading.gradedCandidates.length
  );

  for (const decision of strategyResult.candidateDecisions) {
    assert.equal(decision.canAffectPack, false);
    assert.equal(decision.requiresHumanReview, true);
    assert.ok(decision.targetPackAreaHint);
    assert.ok(decision.operationKind);
    assert.ok(decision.approvalStatus);
    assert.ok(Array.isArray(decision.reviewRequirements));
    assert.deepEqual(decision.policyContextRefs, []);
  }
});

test("task117 PDE build strategy draft 可正式携带 policy context 引用，不改变原有审查逻辑", async () => {
  const { dkbAgent: governanceAgent } = createBuildtimeAgents({
    projectRoot: path.resolve(__dirname, ".."),
    embeddingClient: createGovernanceEmbeddingClient()
  });
  const governanceSeed = await governanceAgent.runGovernancePackSeed({
    packCandidate: {
      packId: "tados-project-governance",
      packName: "TADOS Project Governance"
    }
  });

  const semanticGrading = {
    schemaVersion: "pde_semantic_grading_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    gradingSummary: {
      totalCandidates: 3
    },
    gradedCandidates: [
      {
        candidateId: "cand_boundary",
        candidateType: "rule",
        statement: "必须先澄清适用范围再决定是否进入候选编译。",
        sourceId: "src_boundary",
        chunkId: "chk_boundary",
        evidenceIds: ["ev_boundary"],
        authorityLevel: "A",
        trustLevel: "high",
        pdeClass: "business_rule_candidate",
        ruleStrength: "conditional_rule_candidate",
        evidenceStatus: "sufficient_for_review",
        scopeStatus: "scope_missing",
        conflictStatus: "none",
        reviewLane: "needs_boundary",
        dpfEligibility: "eligible_after_human_approval",
        recommendedDecision: "clarify_scope",
        reasons: ["适用范围需要继续澄清。"],
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      },
      {
        candidateId: "cand_evidence",
        candidateType: "rule",
        statement: "当前证据不足，需要补充来源和复核。",
        sourceId: "src_evidence",
        chunkId: "chk_evidence",
        evidenceIds: [],
        authorityLevel: "C",
        trustLevel: "low",
        pdeClass: "prompt_hint_candidate",
        ruleStrength: "weak_hint",
        evidenceStatus: "insufficient",
        scopeStatus: "scope_clear",
        conflictStatus: "none",
        reviewLane: "needs_evidence",
        dpfEligibility: "not_eligible",
        recommendedDecision: "collect_more_evidence",
        reasons: ["当前候选证据不足。"],
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      },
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
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      }
    ]
  };

  const strategyResult = buildPdeBuildStrategyDraft({
    semanticGrading,
    pdeInputContract: governanceSeed.pdeInputContract
  });

  assert.equal(strategyResult.buildStrategyDraft.policyContextSummary.contextCount >= 6, true);
  assert.equal(strategyResult.buildStrategyDraft.trustLayerSummary.governanceLayer.policyContextCount >= 6, true);
  assert.ok(strategyResult.buildStrategyDraft.trustSnapshot.trustedSignals.some((item) => item.includes("策略上下文")));
  assert.ok(strategyResult.candidateDecisions.every((item) => Array.isArray(item.policyContextRefs)));

  const boundaryDecision = strategyResult.candidateDecisions.find((item) => item.candidateId === "cand_boundary");
  const evidenceDecision = strategyResult.candidateDecisions.find((item) => item.candidateId === "cand_evidence");
  const readyDecision = strategyResult.candidateDecisions.find((item) => item.candidateId === "cand_ready");

  assert.ok(boundaryDecision.policyContextRefs.some((item) => item.matchedOutputs.includes("architecture_judgment")));
  assert.ok(evidenceDecision.policyContextRefs.some((item) => item.matchedOutputs.includes("acceptance_conclusion")));
  assert.ok(readyDecision.policyContextRefs.some((item) => item.matchedOutputs.includes("task_dispatch")));
  assert.equal(boundaryDecision.reviewDisposition, "needs_boundary_review");
  assert.equal(evidenceDecision.reviewDisposition, "needs_evidence_review");
  assert.equal(readyDecision.reviewDisposition, "ready_for_pde_review");
});

test("task117 PDE build strategy draft 会把治理闭环语义转成轻量决议追溯", () => {
  const strategyResult = buildPdeBuildStrategyDraft({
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
          candidateType: "rule",
          statement: "应当保留来源登记和证据摘要。",
          sourceId: "src_governed",
          chunkId: "chk_governed",
          evidenceIds: ["ev_governed"],
          authorityLevel: "A",
          trustLevel: "high",
          pdeClass: "business_rule_candidate",
          ruleStrength: "conditional_rule_candidate",
          evidenceStatus: "sufficient_for_review",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_human_approval",
          recommendedDecision: "hold_for_human_approval",
          reasons: ["治理闭环已完成公开补证，但仍需人工裁决。"],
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
                  findingId: "finding_verified_1",
                  summary: "已补齐公开证据"
                }
              ],
              unresolvedGapRefs: [],
              confirmedConflictRefs: [],
              falseConflictRefs: [
                {
                  conflictId: "conflict_false_1",
                  summary: "已判定不是实质冲突"
                }
              ],
              boundaryConflictRefs: [],
              humanDecisionRefs: [
                {
                  decisionId: "decision_human_1",
                  summary: "需要人工确认业务适配边界"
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
  });

  const governedDecision = strategyResult.candidateDecisions[0];
  assert.equal(governedDecision.governanceResolution.evidenceResolution, "verified_with_public_evidence");
  assert.equal(governedDecision.governanceResolution.requiresHumanDecision, true);
  assert.equal(governedDecision.governanceResolution.externalEvidenceSummary.topAuthorityLevel, "A");
  assert.equal(governedDecision.governanceDecisionTrace.verifiedFindingCount, 1);
  assert.equal(governedDecision.governanceDecisionTrace.falseConflictCount, 1);
  assert.equal(governedDecision.governanceDecisionTrace.humanDecisionCount, 1);
  assert.equal(governedDecision.governanceDecisionTrace.externalResearchCount, 1);
  assert.equal(governedDecision.governanceDecisionTrace.topPublicEvidenceLinks[0].link, "https://example.com/policy");
  assert.ok(governedDecision.reviewRequirements.includes("public_evidence_verified"));
  assert.ok(governedDecision.reviewRequirements.includes("governance_human_decision_required"));
  assert.ok(governedDecision.decisionTags.includes("gov_evidence_verified_with_public_evidence"));
  assert.ok(governedDecision.decisionTags.includes("gov_human_decision_required"));
});

test("task117 PDE build strategy draft 会明确区分 candidate 编译队列、deferred 队列和 blocked 队列", () => {
  const semanticGrading = {
    schemaVersion: "pde_semantic_grading_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    gradingSummary: {
      totalCandidates: 4
    },
    gradedCandidates: [
      {
        candidateId: "cand_ready",
        candidateType: "fact",
        statement: "应当保留来源登记和证据摘要。",
        sourceId: "src_1",
        chunkId: "chk_1",
        evidenceIds: ["ev_1"],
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
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      },
      {
        candidateId: "cand_deferred",
        candidateType: "rule",
        statement: "必须复核。",
        sourceId: "src_2",
        chunkId: "chk_2",
        evidenceIds: ["ev_2"],
        authorityLevel: "A",
        trustLevel: "high",
        pdeClass: "business_rule_candidate",
        ruleStrength: "conditional_rule_candidate",
        evidenceStatus: "sufficient_for_review",
        scopeStatus: "scope_missing",
        conflictStatus: "none",
        reviewLane: "needs_boundary",
        dpfEligibility: "eligible_after_human_approval",
        recommendedDecision: "clarify_scope",
        reasons: ["适用范围需要继续澄清。"],
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      },
      {
        candidateId: "cand_blocked",
        candidateType: "rule",
        statement: "直接写入 Pack。",
        sourceId: "src_3",
        chunkId: "chk_3",
        evidenceIds: ["ev_3"],
        authorityLevel: "A",
        trustLevel: "high",
        pdeClass: "reject_for_pack",
        ruleStrength: "not_a_rule",
        evidenceStatus: "sufficient_for_review",
        scopeStatus: "scope_clear",
        conflictStatus: "none",
        reviewLane: "reject_from_pack",
        dpfEligibility: "rejected",
        recommendedDecision: "reject_candidate",
        reasons: ["越界表达不能进入 Pack。"],
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      },
      {
        candidateId: "cand_reference_only",
        candidateType: "rule",
        statement: "应当仅作参考。",
        sourceId: "src_4",
        chunkId: "chk_4",
        evidenceIds: [],
        authorityLevel: "C",
        trustLevel: "low",
        pdeClass: "prompt_hint_candidate",
        ruleStrength: "weak_hint",
        evidenceStatus: "insufficient",
        scopeStatus: "scope_clear",
        conflictStatus: "none",
        reviewLane: "needs_evidence",
        dpfEligibility: "not_eligible",
        recommendedDecision: "collect_more_evidence",
        reasons: ["当前候选证据不足。"],
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      }
    ]
  };

  const strategyResult = buildPdeBuildStrategyDraft({
    semanticGrading
  });

  const { candidateCompilationQueue, deferredReviewQueue, blockedQueue } = strategyResult.compilationStrategy;
  assert.deepEqual(candidateCompilationQueue.map((item) => item.candidateId).sort(), ["cand_ready"]);
  assert.deepEqual(deferredReviewQueue.map((item) => item.candidateId).sort(), ["cand_deferred", "cand_reference_only"]);
  assert.deepEqual(blockedQueue.map((item) => item.candidateId), ["cand_blocked"]);
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.status, "ready_for_dpf_candidate_compilation");
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.queueSummary.candidateCompilationCount, 1);
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.reviewReadiness.evidenceReviewCount, 1);
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.reviewReadiness.boundaryReviewCount, 1);
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.reviewReadiness.conflictReviewCount, 0);
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.reviewReadiness.humanApprovalRequiredCount, 1);

  const readyDecision = strategyResult.candidateDecisions.find((item) => item.candidateId === "cand_ready");
  const blockedDecision = strategyResult.candidateDecisions.find((item) => item.candidateId === "cand_blocked");
  const referenceDecision = strategyResult.candidateDecisions.find((item) => item.candidateId === "cand_reference_only");

  assert.equal(readyDecision.reviewDisposition, "ready_for_pde_review");
  assert.equal(readyDecision.operationKind, "add_candidate_fact");
  assert.equal(readyDecision.approvalStatus, "requires_human_approval");
  assert.equal(blockedDecision.blockedFromPack, true);
  assert.equal(blockedDecision.operationKind, "reject_candidate");
  assert.equal(referenceDecision.canEnterCandidateCompilation, false);
  assert.equal(referenceDecision.approvalStatus, "requires_evidence_review");
  assert.ok(referenceDecision.reviewRequirements.includes("evidence_review_required"));
});

test("task117 PDE build strategy draft 会保留结构化判定建议追溯", () => {
  const semanticGrading = buildPdeSemanticGrading({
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
          statement: "必须复核。",
          sourceId: "src_policy",
          chunkId: "chunk_policy",
          evidenceIds: ["ev_1"],
          authorityLevel: "A",
          confidenceScore: 0.68,
          reviewPriorityScore: 0.66,
          sourceRefs: [
            {
              titlePath: ["规则资料"]
            }
          ],
          knowledgeObjectRefs: []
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
        reason: "该候选仅描述单一审查动作，可进入候选编译前复核。",
        confidence: 0.88,
        reviewHints: ["优先校验审批节点"]
      }
    ]
  }).semanticGrading;

  const strategyResult = buildPdeBuildStrategyDraft({
    semanticGrading
  });

  const decision = strategyResult.candidateDecisions[0];
  assert.equal(decision.semanticAdvisory.reason, "该候选仅描述单一审查动作，可进入候选编译前复核。");
  assert.equal(decision.semanticAdvisory.suggestedScopeStatus, "scope_clear");
  assert.ok(decision.reviewRequirements.includes("semantic_advisory_attached"));
  assert.ok(decision.decisionTags.includes("semantic_advisory_present"));
  assert.equal(strategyResult.buildStrategyDraft.sourceSemanticGradingRef.semanticAdvisoryCount, 1);
  assert.equal(strategyResult.buildStrategyDraft.trustLayerSummary.semanticLayer.semanticAdvisoryCount, 1);
});

test("task117 PDE build strategy draft 会消费 ruleStrategyInput 里的 lifecycleRef 和 governanceLoopRef", () => {
  const strategyResult = buildPdeBuildStrategyDraft({
    semanticGrading: {
      schemaVersion: "pde_semantic_grading_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      gradingSummary: {
        totalCandidates: 1
      },
      gradedCandidates: [
        {
          candidateId: "cand_lifecycle_ready",
          candidateType: "rule",
          statement: "应当先完成证据来源登记。",
          sourceId: "src_lifecycle_ready",
          chunkId: "chk_lifecycle_ready",
          evidenceIds: ["ev_lifecycle_ready"],
          authorityLevel: "A",
          trustLevel: "high",
          pdeClass: "business_rule_candidate",
          ruleStrength: "conditional_rule_candidate",
          evidenceStatus: "sufficient_for_review",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          recommendedDecision: "advance_to_pde_review",
          reasons: ["生命周期已表明这是当前有效候选。"],
          canAffectPack: false,
          requiresHumanReview: true,
          sourceRefs: [
            {
              sourceId: "src_lifecycle_ready",
              chunkId: "chk_lifecycle_ready"
            }
          ]
        }
      ]
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      pdeTasks: {
        policyContextInput: [],
        ruleStrategyInput: [
          {
            candidateRuleId: "rule_lifecycle_ready",
            evidenceRefs: [
              {
                sourceId: "src_lifecycle_ready",
                chunkId: "chk_lifecycle_ready"
              }
            ],
            lifecycleRef: {
              sourceCandidateId: "cand_lifecycle_ready",
              sourceCandidateStatus: "ready_for_pde_review",
              knowledgeType: "rules",
              candidateType: "rule",
              expressionKind: "human_language",
              trustState: "verified",
              certificationState: "certified",
              lifecycleState: "compiled_candidate",
              adoptionReadinessState: "ready_for_dpf_candidate",
              adoptionStrategyState: "allow_dpf_candidate",
              registryPresenceStatus: "active",
              registryPresenceReason: "present_in_current_batch",
              sourceAuthorityTier: "tier_1_authoritative",
              sourceAuthorityBand: "high",
              confidenceBand: "high",
              reviewPriorityBand: "medium",
              evidenceWeightBand: "high",
              reviewRoutingHint: "sampled_review",
              consumerScopes: ["trace_only", "human_readable", "agent_reasoning"],
              knowledgeKey: "kb_lifecycle_ready",
              knowledgeObjectRefs: ["obj_lifecycle_ready"],
              governanceQueueTags: ["human_review_required"]
            },
            governanceLoopRef: {
              entryId: "kb_entry_lifecycle_ready",
              candidateId: "cand_lifecycle_ready",
              knowledgeType: "rules",
              candidateType: "rule",
              expressionKind: "human_language",
              trustState: "verified",
              certificationState: "certified",
              lifecycleState: "compiled_candidate",
              adoptionReadinessState: "ready_for_pde",
              adoptionStrategyState: "prefer_pde_review",
              registryPresenceStatus: "active",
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
              consumerScopes: ["trace_only", "human_readable", "agent_reasoning"],
              evidenceResolution: "verified",
              conflictResolution: "false_conflict",
              requiresHumanDecision: false,
              priority: "high"
            }
          }
        ]
      }
    }
  });

  const decision = strategyResult.candidateDecisions[0];
  assert.equal(decision.lifecycleRef.lifecycleState, "compiled_candidate");
  assert.equal(decision.lifecycleRef.certificationState, "certified");
  assert.equal(decision.lifecycleRef.adoptionReadinessState, "ready_for_dpf_candidate");
  assert.equal(decision.lifecycleRef.adoptionStrategyState, "allow_dpf_candidate");
  assert.equal(decision.lifecycleRef.registryPresenceStatus, "active");
  assert.equal(decision.lifecycleDecisionTrace.hasLifecycleInput, true);
  assert.equal(decision.lifecycleDecisionTrace.sourceAuthorityTier, "tier_1_authoritative");
  assert.equal(decision.lifecycleDecisionTrace.evidenceWeightBand, "high");
  assert.equal(decision.lifecycleDecisionTrace.reviewRoutingHint, "sampled_review");
  assert.equal(decision.lifecycleDecisionTrace.adoptionStrategyState, "allow_dpf_candidate");
  assert.equal(decision.lifecycleDecisionTrace.registryPresenceStatus, "active");
  assert.deepEqual(decision.lifecycleDecisionTrace.consumerScopes, ["trace_only", "human_readable", "agent_reasoning"]);
  assert.equal(decision.lifecycleDecisionTrace.knowledgeObjectRefCount, 1);
  assert.equal(decision.governanceLoopRef.currentStage, "ready_for_pde");
  assert.equal(decision.governanceLoopRef.certificationState, "certified");
  assert.equal(decision.governanceLoopRef.adoptionReadinessState, "ready_for_pde");
  assert.equal(decision.governanceLoopRef.adoptionStrategyState, "prefer_pde_review");
  assert.equal(decision.governanceLoopRef.registryPresenceStatus, "active");
  assert.equal(decision.governanceLoopRef.taskRefCount, 0);
  assert.deepEqual(decision.governanceLoopRef.taskTypeDistribution, {});
  assert.deepEqual(decision.governanceLoopRef.taskStateDistribution, {});
  assert.deepEqual(decision.governanceLoopRef.taskNextActionOwnerDistribution, {});
  assert.deepEqual(decision.governanceLoopRef.taskQueueSourceDistribution, {});
  assert.equal(decision.governanceLoopDecisionTrace.hasGovernanceLoopInput, true);
  assert.equal(decision.governanceLoopDecisionTrace.queueKindCount, 1);
  assert.equal(decision.governanceLoopDecisionTrace.taskRefCount, 0);
  assert.equal(decision.governanceLoopDecisionTrace.hasCanonicalTaskProjection, false);
  assert.ok(decision.decisionTags.includes("lifecycle_compiled_candidate"));
  assert.ok(decision.decisionTags.includes("lifecycle_queue_human_review_required"));
  assert.ok(decision.decisionTags.includes("lifecycle_certification_certified"));
  assert.ok(decision.decisionTags.includes("lifecycle_adoption_ready_for_dpf_candidate"));
  assert.ok(decision.decisionTags.includes("lifecycle_evidence_weight_high"));
  assert.ok(decision.decisionTags.includes("lifecycle_review_route_sampled_review"));
  assert.ok(decision.decisionTags.includes("lifecycle_strategy_allow_dpf_candidate"));
  assert.ok(decision.decisionTags.includes("lifecycle_presence_active"));
  assert.ok(decision.decisionTags.includes("loop_stage_ready_for_pde"));
  assert.ok(decision.reviewRequirements.includes("governance_loop_ready_for_pde"));
  assert.ok(decision.reviewRequirements.includes("lifecycle_ready_for_dpf_candidate"));
  assert.equal(decision.reviewDisposition, "ready_for_pde_review");
  assert.equal(decision.candidateCompilationDisposition, "include_in_candidate_compilation");
  assert.equal(decision.canAffectPack, false);
});

test("task117 lifecycleRef 会在 governanceLoopRef 缺席时约束 PDE 决议阶段", () => {
  const strategyResult = buildPdeBuildStrategyDraft({
    semanticGrading: {
      schemaVersion: "pde_semantic_grading_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      gradingSummary: {
        totalCandidates: 1
      },
      gradedCandidates: [
        {
          candidateId: "cand_lifecycle_conflict",
          candidateType: "rule",
          statement: "表面上像可推进，但 DKB 生命周期已标记为冲突待审。",
          sourceId: "src_lifecycle_conflict",
          chunkId: "chk_lifecycle_conflict",
          evidenceIds: ["ev_lifecycle_conflict"],
          authorityLevel: "A",
          trustLevel: "high",
          pdeClass: "business_rule_candidate",
          ruleStrength: "conditional_rule_candidate",
          evidenceStatus: "sufficient_for_review",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          recommendedDecision: "advance_to_pde_review",
          reasons: ["如果不看 lifecycle，会误以为可以直接进入候选编译。"],
          canAffectPack: false,
          requiresHumanReview: true,
          sourceRefs: [
            {
              sourceId: "src_lifecycle_conflict",
              chunkId: "chk_lifecycle_conflict"
            }
          ]
        }
      ]
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      pdeTasks: {
        policyContextInput: [],
        ruleStrategyInput: [
          {
            candidateRuleId: "rule_lifecycle_conflict",
            evidenceRefs: [
              {
                sourceId: "src_lifecycle_conflict",
                chunkId: "chk_lifecycle_conflict"
              }
            ],
            lifecycleRef: {
              sourceCandidateId: "cand_lifecycle_conflict",
              sourceCandidateStatus: "review_required",
              knowledgeType: "rules",
              candidateType: "rule",
              certificationState: "pending_certification",
              lifecycleState: "review_required",
              adoptionReadinessState: "conflict_review_required",
              sourceAuthorityTier: "tier_1_authoritative",
              confidenceBand: "high",
              reviewPriorityBand: "high",
              knowledgeKey: "kb_lifecycle_conflict",
              governanceQueueTags: ["conflict_possible"]
            }
          }
        ]
      }
    }
  });

  const decision = strategyResult.candidateDecisions[0];
  assert.equal(decision.reviewDisposition, "needs_conflict_review");
  assert.equal(decision.candidateCompilationDisposition, "exclude_from_candidate_compilation");
  assert.equal(decision.canEnterCandidateCompilation, false);
  assert.ok(decision.reviewRequirements.includes("conflict_review_required"));
  assert.ok(decision.reviewRequirements.includes("lifecycle_conflict_review_required"));
  assert.ok(decision.reviewRequirements.includes("certification_review_required"));
  assert.ok(decision.decisionTags.includes("lifecycle_adoption_conflict_review_required"));
  assert.ok(decision.decisionTags.includes("lifecycle_certification_pending_certification"));
});

test("task117 governanceLoopRef 会优先消费 canonical task 投影来判断自治与人工跟进", () => {
  const strategyResult = buildPdeBuildStrategyDraft({
    semanticGrading: {
      schemaVersion: "pde_semantic_grading_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      gradingSummary: {
        totalCandidates: 1
      },
      gradedCandidates: [
        {
          candidateId: "cand_task_projected",
          candidateType: "rule",
          statement: "需要先由 agent 补公开证据，再进入人工确认。",
          sourceId: "src_task_projected",
          chunkId: "chk_task_projected",
          evidenceIds: ["ev_task_projected"],
          authorityLevel: "B",
          trustLevel: "medium",
          pdeClass: "business_rule_candidate",
          ruleStrength: "conditional_rule_candidate",
          evidenceStatus: "sufficient_for_review",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          recommendedDecision: "advance_to_pde_review",
          reasons: ["静态语义看起来可推进，但需要按 task 投影先补证据。"],
          canAffectPack: false,
          requiresHumanReview: true,
          sourceRefs: [
            {
              sourceId: "src_task_projected",
              chunkId: "chk_task_projected"
            }
          ]
        }
      ]
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      pdeTasks: {
        policyContextInput: [],
        ruleStrategyInput: [
          {
            candidateRuleId: "rule_task_projected",
            evidenceRefs: [
              {
                sourceId: "src_task_projected",
                chunkId: "chk_task_projected"
              }
            ],
            governanceLoopRef: {
              entryId: "kb_entry_task_projected",
              candidateId: "cand_task_projected",
              currentStage: "evidence_resolution",
              loopState: "active",
              queueKinds: ["evidence_gap_resolution"],
              taskRefs: [
                {
                  taskId: "frontchain_evq_task_projected",
                  queueItemId: "evq_task_projected",
                  queueKind: "evidence_gap_resolution",
                  taskType: "evidence_resolution_task",
                  taskState: "queued",
                  nextActionOwner: "agent_prepare_then_human",
                  queueSource: "candidate_task_queue"
                }
              ]
            }
          }
        ]
      }
    }
  });

  const decision = strategyResult.candidateDecisions[0];
  assert.ok(decision.reviewRequirements.includes("autonomous_loop_available"));
  assert.ok(decision.reviewRequirements.includes("human_followup_after_autonomous_loop"));
  assert.ok(decision.reviewRequirements.includes("autonomous_preparation_before_human_review"));
  assert.equal(decision.governanceLoopDecisionTrace.taskRefCount, 1);
  assert.equal(decision.governanceLoopDecisionTrace.hasCanonicalTaskProjection, true);
  assert.deepEqual(decision.governanceLoopDecisionTrace.taskNextActionOwnerDistribution, {
    agent_prepare_then_human: 1
  });
  assert.deepEqual(decision.governanceLoopDecisionTrace.taskQueueSourceDistribution, {
    candidate_task_queue: 1
  });
});

test("task117 governanceLoopRef 会优先约束 PDE 决议阶段与可编译性", () => {
  const strategyResult = buildPdeBuildStrategyDraft({
    semanticGrading: {
      schemaVersion: "pde_semantic_grading_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      gradingSummary: {
        totalCandidates: 1
      },
      gradedCandidates: [
        {
          candidateId: "cand_loop_blocked",
          candidateType: "rule",
          statement: "应当先补公开证据再继续推进。",
          sourceId: "src_loop_blocked",
          chunkId: "chk_loop_blocked",
          evidenceIds: ["ev_loop_blocked"],
          authorityLevel: "A",
          trustLevel: "high",
          pdeClass: "business_rule_candidate",
          ruleStrength: "conditional_rule_candidate",
          evidenceStatus: "sufficient_for_review",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          recommendedDecision: "advance_to_pde_review",
          reasons: ["静态分级看似可继续，但治理循环还没处理完。"],
          canAffectPack: false,
          requiresHumanReview: true,
          sourceRefs: [
            {
              sourceId: "src_loop_blocked",
              chunkId: "chk_loop_blocked"
            }
          ]
        }
      ]
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      pdeTasks: {
        policyContextInput: [],
        ruleStrategyInput: [
          {
            candidateRuleId: "rule_loop_blocked",
            evidenceRefs: [
              {
                sourceId: "src_loop_blocked",
                chunkId: "chk_loop_blocked"
              }
            ],
            governanceLoopRef: {
              entryId: "kb_entry_loop_blocked",
              candidateId: "cand_loop_blocked",
              knowledgeType: "rules",
              expressionKind: "human_language",
              trustState: "pending_verification",
              lifecycleState: "review_required",
              currentStage: "evidence_resolution",
              loopState: "active",
              nextAction: "resolve_evidence",
              nextActionOwner: "agent_autonomous",
              automationDisposition: "auto_execute",
              automationAction: "search_public_evidence",
              eligibleForAutonomousLoop: true,
              needsHumanAfterAutomation: true,
              queueKinds: ["evidence_gap_resolution"],
              consumerScopes: ["trace_only", "human_readable", "agent_reasoning"],
              evidenceResolution: "unresolved_gap",
              conflictResolution: null,
              requiresHumanDecision: false,
              priority: "critical"
            }
          }
        ]
      }
    }
  });

  const decision = strategyResult.candidateDecisions[0];
  assert.equal(decision.reviewDisposition, "needs_evidence_review");
  assert.equal(decision.candidateCompilationDisposition, "exclude_from_candidate_compilation");
  assert.equal(decision.canEnterCandidateCompilation, false);
  assert.ok(decision.reviewRequirements.includes("autonomous_loop_available"));
  assert.ok(decision.reviewRequirements.includes("human_followup_after_autonomous_loop"));
  assert.ok(decision.decisionTags.includes("loop_owner_agent_autonomous"));
  assert.equal(strategyResult.buildStrategyDraft.compilationGate.reviewReadiness.evidenceReviewCount, 1);
});

test("task117 PDE build strategy draft API 可直接暴露给前置工作台", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-pde-build-strategy-api-"));
  const vaultDir = createStrategySampleVault(tempRoot);
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/pde/build-strategy-draft", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "neutral_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.buildStrategyDraft.schemaVersion, "pde_build_strategy_draft_v1");
  assert.ok(Array.isArray(response.body.candidateDecisions));
  assert.ok(Array.isArray(response.body.compilationStrategy.candidateCompilationQueue));
});

test("task117 PDE build strategy draft API 会透传结构化判定建议", async (t) => {
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/pde/build-strategy-draft", {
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
          statement: "必须复核。",
          sourceId: "src_policy",
          chunkId: "chunk_policy",
          evidenceIds: ["ev_1"],
          authorityLevel: "A",
          confidenceScore: 0.68,
          reviewPriorityScore: 0.66,
          sourceRefs: [
            {
              titlePath: ["规则资料"]
            }
          ],
          knowledgeObjectRefs: []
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
        reason: "该候选范围已经明确。",
        confidence: 0.8
      }
    ]
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.buildStrategyDraft.sourceSemanticGradingRef.semanticAdvisoryCount, 1);
  assert.equal(response.body.buildStrategyDraft.trustLayerSummary.semanticLayer.semanticAdvisoryCount, 1);
  assert.equal(response.body.candidateDecisions[0].semanticAdvisory.reason, "该候选范围已经明确。");
});

test("task117 PDE build strategy draft schema 与实现输出保持一致", () => {
  assert.equal(buildStrategySchema.properties.schemaVersion.const, "pde_build_strategy_draft_v1");
  assert.equal(
    buildStrategySchema.properties.decisionContract.properties.contractVersion.const,
    "pde_candidate_review_decision_contract_v1"
  );
  assert.equal(
    buildStrategySchema.properties.compilationStrategy.properties.dpfConsumptionHints.properties.outputAudience.const,
    "dpf_only"
  );
  assert.equal(buildStrategySchema.required.includes("trustLayerSummary"), true);
  assert.equal(buildStrategySchema.required.includes("trustSnapshot"), true);
  assert.equal(buildStrategySchema.properties.trustSnapshot.required.includes("trustState"), true);
});

test("task117 PDE build strategy draft schema 保持 pack-neutral，不包含业务词", () => {
  const schemaText = fs.readFileSync(
    path.resolve(__dirname, "../modules/pde/pack-build-strategy.schema.json"),
    "utf8"
  );

  assert.equal(/school|weather|region|locality/iu.test(schemaText), false);
});

test("task117 PDE build strategy draft 实现不直接引用 runtime、PMA、TR", () => {
  const filePath = path.resolve(__dirname, "../modules/pde/pde-semantic-grading.js");
  const fileContent = fs.readFileSync(filePath, "utf8");

  assert.equal(/modules\/runtime-v2\//u.test(fileContent), false);
  assert.equal(/modules\/pma\//u.test(fileContent), false);
  assert.equal(/modules\/tr-v2\//u.test(fileContent), false);
});

test("task117 PDE build strategy draft 会保留来源谱系摘要", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();

  const semanticGrading = (await agent.buildPdeSemanticGrading({
    candidatePool: {
      schemaVersion: "dkb_source_candidate_pool_v1",
      generatedBy: "test",
      generatedAt: new Date().toISOString(),
      sourceSummary: {
        sourceDocumentCount: 2,
        chunkCount: 2,
        authorityLevelDistribution: {
          A: 1,
          B: 1
        }
      },
      sourceDocuments: [
        {
          sourceId: "src_local_policy",
          title: "本地规则资料",
          sourceType: "docx",
          originPath: "/tmp/local-policy.docx",
          relativePath: "local-policy.docx",
          authorityLevel: "A",
          metadata: {
            connectorType: "docx",
            tenantId: "zhuoyi",
            projectId: "ops_pack",
            domainId: "industrial_distribution"
          }
        },
        {
          sourceId: "src_feishu_policy",
          title: "飞书业务手册",
          sourceType: "feishu_doc_link",
          originPath: "https://feishu.example/docx/doc_001",
          authorityLevel: "B",
          metadata: {
            connectorType: "feishu_doc_link",
            sourceUrl: "https://feishu.example/docx/doc_001",
            tenantId: "zhuoyi",
            projectId: "ops_pack",
            domainId: "industrial_distribution",
            collectionId: "feishu_docs"
          }
        }
      ],
      chunks: [
        {
          chunkId: "chunk_local"
        },
        {
          chunkId: "chunk_feishu"
        }
      ],
      candidateFacts: [],
      candidateRules: [
        {
          candidateId: "cand_local_rule",
          candidateType: "rule",
          status: "candidate",
          statement: "面向审批场景，必须复核材料清单。",
          sourceId: "src_local_policy",
          chunkId: "chunk_local",
          evidenceIds: ["ev_local"],
          authorityLevel: "A",
          confidenceScore: 0.72,
          reviewPriorityScore: 0.68,
          sourceRefs: [
            {
              sourceId: "src_local_policy",
              originPath: "/tmp/local-policy.docx",
              relativePath: "local-policy.docx",
              titlePath: ["本地规则资料", "审批场景"],
              sourceRegistryRef: {
                sourceType: "docx",
                connectorType: "docx",
                originRef: "/tmp/local-policy.docx"
              }
            }
          ],
          knowledgeObjectRefs: []
        },
        {
          candidateId: "cand_feishu_rule",
          candidateType: "rule",
          status: "candidate",
          statement: "面向对外交付场景，必须登记来源链接。",
          sourceId: "src_feishu_policy",
          chunkId: "chunk_feishu",
          evidenceIds: ["ev_feishu"],
          authorityLevel: "B",
          confidenceScore: 0.69,
          reviewPriorityScore: 0.67,
          sourceRefs: [
            {
              sourceId: "src_feishu_policy",
              originPath: "https://feishu.example/docx/doc_001",
              titlePath: ["飞书业务手册", "对外交付"],
              sourceRegistryRef: {
                sourceType: "feishu_doc_link",
                connectorType: "feishu_doc_link",
                originRef: "https://feishu.example/docx/doc_001"
              }
            }
          ],
          knowledgeObjectRefs: []
        }
      ],
      candidateActionPoints: [],
      candidateConstraints: [],
      conflictHints: []
    }
  })).semanticGrading;

  const strategyResult = await agent.buildPdeBuildStrategyDraft({
    semanticGrading
  });

  const sourceLineageSummary = strategyResult.buildStrategyDraft.trustLayerSummary.sourceLayer.sourceLineageSummary;
  assert.equal(strategyResult.buildStrategyDraft.sourceSemanticGradingRef.sourceLineageSummary.containsRemoteSource, true);
  assert.equal(sourceLineageSummary.sourceDocumentCount, 2);
  assert.equal(sourceLineageSummary.sourceTypeDistribution.docx, 1);
  assert.equal(sourceLineageSummary.sourceTypeDistribution.feishu_doc_link, 1);
  assert.equal(sourceLineageSummary.connectorTypeDistribution.docx, 1);
  assert.equal(sourceLineageSummary.connectorTypeDistribution.feishu_doc_link, 1);
  assert.equal(sourceLineageSummary.remoteSourceCount, 1);
  assert.equal(sourceLineageSummary.localSourceCount, 1);
  assert.equal(sourceLineageSummary.referencedSourceCount, 2);
  assert.equal(sourceLineageSummary.referencedConnectorTypeDistribution.feishu_doc_link, 1);
  assert.equal(sourceLineageSummary.declaredScopeCoverage.tenantId, 2);
  assert.deepEqual(sourceLineageSummary.declaredScopeValues.tenantId, ["zhuoyi"]);
});
