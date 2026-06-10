"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createBuildtimeAgents } = require("./helpers/buildtime-agents");
const { createApp } = require("../api/server");
const patchCandidateSchema = require("../modules/dpf/schemas/dpf-pack-patch-candidate.schema.json");

function createCompilerSampleVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-dpf-candidate-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "action-obligation.md"), `---
title: 动作义务候选
authorityLevel: B
---
# 动作点
需要确认 required point 清单，并安排人工复核。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "low-authority.md"), `---
title: 低权威候选
authorityLevel: C
---
# 规则候选
应当保留来源引用。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "boundary.md"), `---
title: 边界不清候选
authorityLevel: A
---
# 规则候选
必须复核。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "conflict-rule.md"), `---
title: 冲突规则
authorityLevel: A
---
# 规则候选
必须保留来源登记和证据摘要。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "conflict-constraint.md"), `---
title: 冲突限制
authorityLevel: A
---
# 限制候选
不得保留来源登记和证据摘要。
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

function createDeferredSampleVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-dpf-deferred-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "low-authority.md"), `---
title: 低权威候选
authorityLevel: C
---
# 规则候选
应当保留来源引用。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "boundary.md"), `---
title: 边界不清候选
authorityLevel: A
---
# 规则候选
必须复核。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "conflict-rule.md"), `---
title: 冲突规则
authorityLevel: A
---
# 规则候选
必须保留来源登记和证据摘要。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "conflict-constraint.md"), `---
title: 冲突限制
authorityLevel: A
---
# 限制候选
不得保留来源登记和证据摘要。
`, "utf8");

  return vaultDir;
}

function createActionSampleVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-dpf-action-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "action-obligation.md"), `---
title: 动作义务候选
authorityLevel: B
---
# 动作点
需要确认 required point 清单，并安排人工复核。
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

test("task111 只有存在可推进候选时才会生成可继续推进的 patch candidate", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createCompilerSampleVault(os.tmpdir());
  const semanticGradingResult = await agent.buildPdeSemanticGrading({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "B",
      projectId: "school_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 160,
      minChars: 40
    }
  });

  const patchCandidateResult = await agent.buildDpfPackPatchCandidate({
    semanticGrading: semanticGradingResult.semanticGrading
  });

  assert.equal(patchCandidateResult.patchCandidate.schemaVersion, "dpf_pack_patch_candidate_v1");
  assert.equal(patchCandidateResult.patchCandidate.trustSnapshot.trustState, "blocked");
  assert.equal(patchCandidateResult.patchCandidate.trustSnapshot.canProceed, false);
  assert.equal(patchCandidateResult.patchCandidate.trustSnapshot.nextStage, "pde_evidence_resolution");
  assert.equal(patchCandidateResult.patchCandidate.patchCompilationGate.status, "blocked_by_evidence_review");
  assert.equal(patchCandidateResult.patchCandidate.patchCompilationGate.ready, false);
  assert.equal(patchCandidateResult.patchCandidate.patchCompilationGate.nextStage, "pde_evidence_resolution");
  assert.equal(patchCandidateResult.patchCandidate.patchCompilationGate.sourceCompilationGate.status, "blocked_by_evidence_review");
  assert.deepEqual(
    patchCandidateResult.patchCandidate.trustSnapshot.openRisks.slice(0, patchCandidateResult.patchCandidate.patchCompilationGate.blockingReasons.length),
    patchCandidateResult.patchCandidate.patchCompilationGate.blockingReasons
  );
  assert.ok(Array.isArray(patchCandidateResult.candidateChanges));
  assert.equal(patchCandidateResult.candidateChanges.length, 0);
});

test("task111 reject_for_pack 不得进入 candidateChanges", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createCompilerSampleVault(os.tmpdir());
  const patchCandidateResult = await agent.buildDpfPackPatchCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "B",
      projectId: "school_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 160,
      minChars: 40
    }
  });

  assert.equal(patchCandidateResult.candidateChanges.some((item) => item.pdeClass === "reject_for_pack"), false);
  assert.equal(patchCandidateResult.candidateChanges.some((item) => item.targetPackArea === "rejected"), false);
  assert.equal(
    patchCandidateResult.patchCandidate.patchCandidateSummary.candidateChangeCount
      <= patchCandidateResult.patchCandidate.patchCandidateSummary.totalGradedCandidates,
    true
  );
});

test("task111 needs_evidence / needs_boundary / conflict_review 都不得直接进入 candidateChanges", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const semanticGrading = {
    schemaVersion: "pde_semantic_grading_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    gradingSummary: {
      totalCandidates: 3
    },
    gradedCandidates: [
      {
        candidateId: "cand_needs_evidence",
        candidateType: "rule",
        statement: "应当保留来源引用。",
        sourceId: "src_1",
        chunkId: "chk_1",
        evidenceIds: ["ev_1"],
        authorityLevel: "C",
        trustLevel: "low",
        pdeClass: "business_rule_candidate",
        ruleStrength: "conditional_rule_candidate",
        evidenceStatus: "needs_more_evidence",
        scopeStatus: "scope_clear",
        conflictStatus: "none",
        reviewLane: "needs_evidence",
        dpfEligibility: "not_eligible",
        recommendedDecision: "collect_more_evidence",
        reasons: ["当前候选需要补充更多证据。"],
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      },
      {
        candidateId: "cand_needs_boundary",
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
        reasons: ["当前候选适用范围不够清楚。"],
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      },
      {
        candidateId: "cand_conflict_review",
        candidateType: "constraint",
        statement: "不得保留来源登记和证据摘要。",
        sourceId: "src_3",
        chunkId: "chk_3",
        evidenceIds: ["ev_3"],
        authorityLevel: "A",
        trustLevel: "high",
        pdeClass: "constraint_candidate",
        ruleStrength: "blocking_rule_candidate_needs_review",
        evidenceStatus: "sufficient_for_review",
        scopeStatus: "scope_conflict",
        conflictStatus: "contradiction_candidate",
        reviewLane: "conflict_review",
        dpfEligibility: "eligible_after_human_approval",
        recommendedDecision: "request_conflict_review",
        reasons: ["当前候选存在冲突，需要人工复核。"],
        canAffectPack: false,
        requiresHumanReview: true,
        sourceRefs: []
      }
    ]
  };
  const patchCandidateResult = await agent.buildDpfPackPatchCandidate({
    semanticGrading
  });

  assert.equal(patchCandidateResult.patchCandidate.sourceBuildStrategyRef.schemaVersion, "pde_build_strategy_draft_v1");
  assert.equal(patchCandidateResult.patchCandidate.sourceBuildStrategyRef.compilationGate.status, "blocked_by_evidence_review");
  assert.ok(patchCandidateResult.patchCandidate.sourceBuildStrategyRef.trustLayerSummary);
  assert.equal(
    patchCandidateResult.patchCandidate.trustLayerSummary.compilationLayer.candidateChangeCount,
    patchCandidateResult.patchCandidate.patchCandidateSummary.candidateChangeCount
  );
  assert.equal(patchCandidateResult.candidateChanges.some((item) => item.candidateId === "cand_needs_evidence"), false);
  assert.equal(patchCandidateResult.candidateChanges.some((item) => item.candidateId === "cand_needs_boundary"), false);
  assert.equal(patchCandidateResult.candidateChanges.some((item) => item.candidateId === "cand_conflict_review"), false);
  assert.equal(patchCandidateResult.patchCandidate.patchCompilationGate.ready, false);
  assert.equal(patchCandidateResult.patchCandidate.patchCompilationGate.sourceCompilationGate.reviewReadiness.boundaryReviewCount >= 1, true);
  assert.equal(patchCandidateResult.patchCandidate.patchCompilationGate.sourceCompilationGate.reviewReadiness.conflictReviewCount >= 1, true);
});

test("task111 action obligation 不会直接变 blocking required point", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createActionSampleVault(os.tmpdir());
  const buildStrategyResult = await agent.buildPdeBuildStrategyDraft({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "B",
      projectId: "school_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 160,
      minChars: 40
    }
  });
  const patchCandidateResult = await agent.buildDpfPackPatchCandidate({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "B",
      projectId: "school_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 160,
      minChars: 40
    }
  });

  const actionDecision = buildStrategyResult.candidateDecisions.find((item) => item.pdeClass === "action_obligation_candidate");
  assert.ok(actionDecision);
  assert.equal(actionDecision.targetPackAreaHint, "actionObligations");
  assert.equal(actionDecision.operationKind, "defer_candidate");
  assert.equal(actionDecision.blockedFromPack, false);
  assert.equal(actionDecision.reviewDisposition, "ready_for_pde_review");
  assert.equal(actionDecision.canEnterCandidateCompilation, false);
  assert.equal(patchCandidateResult.candidateChanges.some((item) => item.pdeClass === "action_obligation_candidate"), false);
});

test("task111 DPF patch candidate 会保留来自 PDE build strategy 的 policy context 追溯", async () => {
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
          canAffectPack: false,
          requiresHumanReview: true,
          sourceRefs: []
        }
      ]
    },
    pdeInputContract: governanceSeed.pdeInputContract
  })).buildStrategyDraft;

  const patchCandidateResult = await governanceAgent.buildDpfPackPatchCandidate({
    buildStrategyDraft
  });

  assert.equal(patchCandidateResult.patchCandidate.sourceBuildStrategyRef.policyContextSummary.contextCount >= 6, true);
  assert.ok(patchCandidateResult.candidateChanges.every((item) => Array.isArray(item.policyContextRefs)));
  assert.ok(patchCandidateResult.candidateChanges[0].policyContextRefs.length >= 1);
});

test("task111 DPF patch candidate 会继续透传治理决议追溯", async () => {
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
          dpfEligibility: "eligible_after_pde_review",
          recommendedDecision: "advance_to_pde_review",
          reasons: ["公开补证已完成，可作为 DPF 候选草案继续流转。"],
          governanceResolution: {
            evidenceResolution: "verified_with_public_evidence",
            conflictResolution: "false_conflict",
            requiresHumanDecision: false,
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
              humanDecisionRefs: [],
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

  const patchCandidateResult = await governanceAgent.buildDpfPackPatchCandidate({
    buildStrategyDraft
  });

  const governedChange = patchCandidateResult.candidateChanges[0];
  assert.equal(governedChange.governanceResolution.evidenceResolution, "verified_with_public_evidence");
  assert.equal(governedChange.governanceResolution.requiresHumanDecision, false);
  assert.equal(governedChange.governanceDecisionTrace.verifiedFindingCount, 1);
  assert.equal(governedChange.governanceDecisionTrace.humanDecisionCount, 0);
  assert.equal(governedChange.governanceDecisionTrace.externalResearchCount, 1);
  assert.equal(governedChange.governanceDecisionTrace.topAuthorityLevel, "A");
  assert.equal(governedChange.governanceDecisionTrace.topPublicEvidenceLinks[0].link, "https://example.com/policy");
});

test("task111 DPF patch candidate 会正式消费 PDE candidateCompilationQueue，并保留 intake 摘要", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();

  const result = await agent.buildDpfPackPatchCandidate({
    buildStrategyDraft: {
      schemaVersion: "pde_build_strategy_draft_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      strategySummary: {
        totalReviewedCandidates: 2,
        candidateCompilationCount: 2,
        deferredReviewCount: 1,
        blockedCount: 0
      },
      compilationGate: {
        status: "ready_for_dpf_candidate_compilation",
        ready: true,
        reason: "可以继续进入 DPF candidate 编译。",
        nextStage: "dpf_pack_patch_candidate"
      },
      sourceSemanticGradingRef: {
        semanticAdvisoryCount: 0
      },
      trustLayerSummary: {},
      candidateDecisions: [
        {
          decisionId: "decision_ready",
          candidateId: "cand_ready",
          candidateType: "rule",
          pdeClass: "business_rule_candidate",
          ruleStrength: "conditional_rule_candidate",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          operationKind: "add_candidate_rule",
          targetPackAreaHint: "businessRules",
          statementDigest: "可进入候选编译。",
          canEnterCandidateCompilation: true,
          blockedFromPack: false,
          approvalStatus: "requires_pde_review_confirmation",
          reasons: ["允许进入候选编译。"],
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: []
        },
        {
          decisionId: "decision_boundary",
          candidateId: "cand_boundary",
          candidateType: "constraint",
          pdeClass: "constraint_candidate",
          ruleStrength: "blocking_rule_candidate_needs_review",
          reviewLane: "needs_boundary",
          dpfEligibility: "eligible_after_human_approval",
          operationKind: "defer_candidate",
          targetPackAreaHint: "constraints",
          statementDigest: "进入候选编译，但保留边界复核。",
          canEnterCandidateCompilation: true,
          blockedFromPack: false,
          approvalStatus: "requires_boundary_review",
          reasons: ["需要边界复核。"],
          policyContextRefs: [],
          sourceRefs: [],
          evidenceIds: []
        }
      ],
      compilationStrategy: {
        candidateCompilationQueue: [
          {
            decisionId: "decision_ready",
            candidateId: "cand_ready",
            targetPackAreaHint: "businessRules",
            pdeClass: "business_rule_candidate",
            dpfEligibility: "eligible_after_pde_review",
            reviewLane: "ready_for_pde_review",
            approvalMode: "pde_review_before_candidate_promotion"
          },
          {
            decisionId: "decision_boundary",
            candidateId: "cand_boundary",
            targetPackAreaHint: "constraints",
            pdeClass: "constraint_candidate",
            dpfEligibility: "eligible_after_human_approval",
            reviewLane: "needs_boundary",
            approvalMode: "human_approval_before_candidate_promotion"
          }
        ],
        deferredReviewQueue: [
          {
            decisionId: "decision_boundary",
            candidateId: "cand_boundary",
            reviewDisposition: "needs_boundary_review"
          }
        ],
        blockedQueue: []
      }
    }
  });

  assert.equal(result.patchCandidate.candidateCompilationIntake.schemaVersion, "tad_os_dpf_candidate_compilation_intake_v1");
  assert.equal(result.patchCandidate.candidateCompilationIntake.consumedDecisionCount, 2);
  assert.equal(result.patchCandidate.candidateCompilationIntake.queueIntegrityPassed, true);
  assert.equal(result.patchCandidate.patchCandidateSummary.candidateCompilationQueueCount, 2);
  assert.equal(result.patchCandidate.patchCompilationGate.reviewReadiness.queueIntegrityPassed, true);
  assert.equal(result.patchCandidate.patchCompilationGate.reviewReadiness.unresolvedQueueItemCount, 0);
  assert.equal(result.patchCandidate.trustLayerSummary.compilationLayer.sourceCandidateCompilationQueueCount, 2);
  assert.equal(result.patchCandidate.trustLayerSummary.compilationLayer.consumedDecisionCount, 2);
  assert.equal(result.patchCandidate.trustLayerSummary.compilationLayer.intakeIntegrityPassed, true);
  assert.equal(result.candidateChanges[0].sourceCompilationQueueRef.decisionId, "decision_ready");
  assert.equal(result.candidateChanges[1].sourceCompilationQueueRef.approvalMode, "human_approval_before_candidate_promotion");
  assert.equal(result.patchCandidate.diagnostics.sourceCandidateCompilationQueueCount, 2);
});

test("task111 PDE candidateCompilationQueue 与 candidateDecisions 不一致时，DPF 会显式失败", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();

  await assert.rejects(
    agent.buildDpfPackPatchCandidate({
      buildStrategyDraft: {
        schemaVersion: "pde_build_strategy_draft_v1",
        generatedBy: "Kepler",
        generatedAt: new Date().toISOString(),
        strategySummary: {
          totalReviewedCandidates: 1,
          candidateCompilationCount: 1
        },
        compilationGate: {
          status: "ready_for_dpf_candidate_compilation",
          ready: true,
          reason: "可以继续进入 DPF candidate 编译。",
          nextStage: "dpf_pack_patch_candidate"
        },
        sourceSemanticGradingRef: {
          semanticAdvisoryCount: 0
        },
        trustLayerSummary: {},
        candidateDecisions: [
          {
            decisionId: "decision_ready",
            candidateId: "cand_ready",
            candidateType: "rule",
            pdeClass: "business_rule_candidate",
            ruleStrength: "conditional_rule_candidate",
            reviewLane: "ready_for_pde_review",
            dpfEligibility: "eligible_after_pde_review",
            operationKind: "add_candidate_rule",
            targetPackAreaHint: "businessRules",
            statementDigest: "可进入候选编译。",
            canEnterCandidateCompilation: true,
            blockedFromPack: false,
            approvalStatus: "requires_pde_review_confirmation",
            reasons: ["允许进入候选编译。"],
            policyContextRefs: [],
            sourceRefs: [],
            evidenceIds: []
          }
        ],
        compilationStrategy: {
          candidateCompilationQueue: [
            {
              decisionId: "decision_missing",
              candidateId: "cand_missing",
              targetPackAreaHint: "businessRules",
              approvalMode: "pde_review_before_candidate_promotion"
            }
          ],
          deferredReviewQueue: [],
          blockedQueue: []
        }
      }
    }),
    /candidateCompilationQueue 完整映射到 candidateDecisions/u
  );
});

test("task111 API 应返回轻量 patch candidate 结果", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-dpf-candidate-api-"));
  const vaultDir = createCompilerSampleVault(tempRoot);
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dpf/pack-patch-candidate", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "B",
      projectId: "school_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 160,
      minChars: 40
    }
  });

  assert.equal(response.statusCode, 200);
  assert.ok(response.body.patchCandidate);
  assert.ok(response.body.patchCandidateSummary);
  assert.ok(Array.isArray(response.body.candidateChanges));
  assert.ok(Array.isArray(response.body.targetPackAreaSuggestions));
  assert.ok(response.body.patchCandidate.sourceBuildStrategyRef);
  assert.ok(response.body.patchCandidate.safetyBoundary);
  assert.ok(response.body.diagnostics);
  assert.equal("riskAssessment" in response.body, false);
  assert.equal("approvalRequirements" in response.body, false);
  assert.equal("evaluationPlan" in response.body, false);
  assert.equal("blockedItems" in response.body, false);
  assert.equal("deferredItems" in response.body, false);
  assert.equal("compiledPack" in response.body.patchCandidate, false);
  assert.equal("packPatch" in response.body.patchCandidate, false);
  assert.equal(response.body.patchCandidate.sourceBuildStrategyRef.rawText, undefined);
  assert.ok(response.body.patchCandidate.trustSnapshot);
});

test("task111 DPF patch candidate schema 会正式锁定 intake 与 queue 引用字段", () => {
  assert.ok(patchCandidateSchema.required.includes("candidateCompilationIntake"));
  assert.ok(patchCandidateSchema.required.includes("patchCompilationGate"));
  assert.ok(
    patchCandidateSchema.properties.candidateCompilationIntake.required.includes("queueIntegrityPassed")
  );
  assert.ok(
    patchCandidateSchema.properties.patchCompilationGate.properties.reviewReadiness.required.includes("unresolvedQueueItemCount")
  );
  assert.ok(
    patchCandidateSchema.properties.patchCompilationGate.properties.reviewReadiness.required.includes("queueIntegrityPassed")
  );
  assert.equal(
    patchCandidateSchema.properties.candidateChanges.items.properties.sourceCompilationQueueRef.required.includes("approvalMode"),
    true
  );
});

test("task111 DPF patch candidate 模块不直接引用运行期主链路径", () => {
  const filePath = path.resolve(__dirname, "../modules/dkb/product/dpf-pack-patch-candidate.js");
  const fileContent = fs.readFileSync(filePath, "utf8");

  assert.equal(/modules\/pma\//u.test(fileContent), false);
  assert.equal(/modules\/tr\//u.test(fileContent), false);
  assert.equal(/packs\/school-safety\/request-compiler\.js/u.test(fileContent), false);
});

test("task111 DPF patch candidate 会透传来源谱系摘要", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();

  const result = await agent.buildDpfPackPatchCandidate({
    buildStrategyDraft: {
      schemaVersion: "pde_build_strategy_draft_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      strategySummary: {
        totalReviewedCandidates: 2,
        candidateCompilationCount: 2,
        deferredReviewCount: 0,
        blockedCount: 0,
        referenceOnlyCount: 0,
        targetPackAreaHintDistribution: {
          businessRules: 1,
          knowledgeBaseFacts: 1
        },
        reviewDispositionDistribution: {
          ready_for_pde_review: 2
        },
        candidateCompilationDispositionDistribution: {
          include_in_candidate_compilation: 2
        }
      },
      compilationGate: {
        status: "ready_for_dpf_candidate_compilation",
        ready: true,
        reason: "可以进入 DPF candidate 编译。",
        nextStage: "dpf_pack_patch_candidate"
      },
      sourceSemanticGradingRef: {
        schemaVersion: "pde_semantic_grading_v1",
        generatedBy: "Kepler",
        generatedAt: new Date().toISOString(),
        gradingSummary: {
          totalCandidates: 2
        },
        gradedCandidateCount: 2,
        semanticAdvisoryCount: 0,
        sourceLineageSummary: {
          sourceDocumentCount: 2,
          sourceTypeDistribution: {
            docx: 1,
            feishu_doc_link: 1
          },
          connectorTypeDistribution: {
            docx: 1,
            feishu_doc_link: 1
          },
          originTypeDistribution: {
            local_file: 1,
            remote_url: 1
          },
          remoteSourceCount: 1,
          localSourceCount: 1,
          unknownSourceCount: 0,
          containsRemoteSource: true,
          mixedSourceTypes: true,
          mixedConnectorTypes: true,
          declaredScopeCoverage: {
            tenantId: 2,
            projectId: 2,
            domainId: 2,
            collectionId: 1,
            sourceSetId: 0
          },
          declaredScopeValues: {
            tenantId: ["zhuoyi"],
            projectId: ["ops_pack"],
            domainId: ["industrial_distribution"],
            collectionId: ["feishu_docs"],
            sourceSetId: []
          },
          sampleOrigins: [
            {
              sourceId: "src_local",
              originPath: "/tmp/local-policy.docx",
              sourceType: "docx",
              connectorType: "docx"
            },
            {
              sourceId: "src_feishu",
              originPath: "https://feishu.example/docx/doc_001",
              sourceType: "feishu_doc_link",
              connectorType: "feishu_doc_link"
            }
          ]
        }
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
            sourceTypeDistribution: {
              docx: 1,
              feishu_doc_link: 1
            },
            connectorTypeDistribution: {
              docx: 1,
              feishu_doc_link: 1
            },
            originTypeDistribution: {
              local_file: 1,
              remote_url: 1
            },
            remoteSourceCount: 1,
            localSourceCount: 1,
            unknownSourceCount: 0,
            containsRemoteSource: true,
            mixedSourceTypes: true,
            mixedConnectorTypes: true,
            declaredScopeCoverage: {
              tenantId: 2,
              projectId: 2,
              domainId: 2,
              collectionId: 1,
              sourceSetId: 0
            },
            declaredScopeValues: {
              tenantId: ["zhuoyi"],
              projectId: ["ops_pack"],
              domainId: ["industrial_distribution"],
              collectionId: ["feishu_docs"],
              sourceSetId: []
            },
            sampleOrigins: []
          }
        },
        knowledgeLayer: {},
        semanticLayer: {},
        governanceLayer: {}
      },
      candidateDecisions: [
        {
          decisionId: "decision_local",
          candidateId: "cand_local",
          candidateType: "rule",
          pdeClass: "business_rule_candidate",
          ruleStrength: "strong_rule_candidate",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          operationKind: "add_candidate_rule",
          targetPackAreaHint: "businessRules",
          statementDigest: "本地规则候选",
          canEnterCandidateCompilation: true,
          blockedFromPack: false,
          approvalStatus: "requires_human_approval",
          reasons: ["允许进入候选编译。"],
          policyContextRefs: [],
          sourceRefs: [
            {
              sourceId: "src_local",
              originPath: "/tmp/local-policy.docx",
              relativePath: "local-policy.docx",
              sourceRegistryRef: {
                sourceType: "docx",
                connectorType: "docx",
                originRef: "/tmp/local-policy.docx"
              }
            }
          ],
          evidenceIds: ["ev_local"]
        },
        {
          decisionId: "decision_feishu",
          candidateId: "cand_feishu",
          candidateType: "fact",
          pdeClass: "source_fact",
          ruleStrength: "informational",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          operationKind: "add_candidate_fact",
          targetPackAreaHint: "knowledgeBaseFacts",
          statementDigest: "远程资料候选",
          canEnterCandidateCompilation: true,
          blockedFromPack: false,
          approvalStatus: "requires_human_approval",
          reasons: ["允许进入候选编译。"],
          policyContextRefs: [],
          sourceRefs: [
            {
              sourceId: "src_feishu",
              originPath: "https://feishu.example/docx/doc_001",
              sourceRegistryRef: {
                sourceType: "feishu_doc_link",
                connectorType: "feishu_doc_link",
                originRef: "https://feishu.example/docx/doc_001"
              }
            }
          ],
          evidenceIds: ["ev_feishu"]
        }
      ],
      compilationStrategy: {
        candidateCompilationQueue: [
          {
            decisionId: "decision_local",
            candidateId: "cand_local",
            targetPackAreaHint: "businessRules",
            approvalMode: "human_approval_before_candidate_promotion"
          },
          {
            decisionId: "decision_feishu",
            candidateId: "cand_feishu",
            targetPackAreaHint: "knowledgeBaseFacts",
            approvalMode: "human_approval_before_candidate_promotion"
          }
        ],
        deferredReviewQueue: [],
        blockedQueue: []
      }
    }
  });

  assert.equal(result.patchCandidate.sourceBuildStrategyRef.sourceLineageSummary.containsRemoteSource, true);
  assert.equal(result.patchCandidate.candidateCompilationIntake.sourceLineageSummary.referencedSourceCount, 2);
  assert.equal(
    result.patchCandidate.candidateCompilationIntake.sourceLineageSummary.referencedConnectorTypeDistribution.feishu_doc_link,
    1
  );
  assert.equal(result.patchCandidate.trustLayerSummary.sourceLayer.sourceLineageSummary.stage, "dpf_pack_patch_candidate");
  assert.equal(
    result.patchCandidate.trustLayerSummary.sourceLayer.sourceLineageSummary.stageReferencedSourceLineageSummary.referencedContainsRemoteSource,
    true
  );
  assert.equal(result.patchCandidate.trustLayerSummary.compilationLayer.referencedSourceCount, 2);
});
