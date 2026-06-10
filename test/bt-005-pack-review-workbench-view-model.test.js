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

function createReviewSampleVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-bt005-review-"));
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

function createReviewEvaluationFixture() {
  return {
    schemaVersion: "pack_review_evaluation_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    reviewSummary: {
      candidateChangeCount: 2,
      blockedItemCount: 1,
      deferredItemCount: 3,
      approvalQueueCount: 2,
      evidenceReviewCount: 1,
      boundaryReviewCount: 1,
      conflictReviewCount: 1,
      evaluationSampleCount: 2
    },
    reviewDecision: {
      status: "blocked",
      canPublish: false,
      canEnterPublishCandidate: false,
      requiresHumanApproval: true,
      recommendedNextState: "human_review",
      reasons: [
        "存在被阻断的候选，当前不能进入发布候选阶段。",
        "本轮 Review / Evaluation 只做确定性建包期审查，不做发布。"
      ]
    },
    sourcePatchCandidateRef: {
      schemaVersion: "dpf_pack_patch_candidate_v1",
      generatedBy: "Kepler",
      generatedAt: new Date().toISOString(),
      patchCandidateSummary: {
        totalGradedCandidates: 6,
        candidateChangeCount: 2
      },
      candidateChangeCount: 2,
      trustLayerSummary: {
        sourceLayer: {
          sourceDocumentCount: 5,
          chunkCount: 8,
          authorityLevelDistribution: {
            A: 4,
            B: 1,
            C: 1
          },
          authorityScoreSummary: {
            max: 1,
            min: 0.4
          }
        },
        knowledgeLayer: {
          linkedCandidateCount: 2,
          linkedKnowledgeObjectRefCount: 3
        },
        semanticLayer: {
          gradedCandidateCount: 6,
          semanticAdvisoryCount: 2,
          readyForPdeReviewCount: 2,
          deferredReviewCount: 3
        },
        governanceLayer: {
          policyContextCount: 4,
          governanceResolutionCount: 5,
          governanceFinalRecommendationStatus: "needs_human_review",
          governedDecisionCount: 5,
          humanDecisionCandidateCount: 2,
          blockedDecisionCount: 1
        },
        compilationLayer: {
          candidateChangeCount: 2,
          targetPackAreaSuggestionCount: 2,
          semanticAdvisoryChangeCount: 2,
          knowledgeObjectLinkedChangeCount: 3
        }
      }
    },
    semanticAdvisorySummary: {
      advisoryCount: 2,
      advisedCandidateIds: ["cand_rule_001", "cand_evidence_001"]
    },
    approvalQueue: [
      {
        queueItemId: "approval_chg_rule_001",
        candidateId: "cand_rule_001",
        changeId: "chg_rule_001",
        sourceRefs: [{ sourceId: "src_rule", chunkId: "chk_rule" }],
        evidenceIds: ["ev_rule"],
        reason: "候选规则需要人工审批后才能继续。",
        requiredAction: "人工审批候选变更，不得自动生效。",
        semanticAdvisoryDigest: {
          candidateId: "cand_rule_001",
          reason: "该候选已限定在单一审批动作内，可保留为候选审查对象。",
          confidence: 0.84,
          reviewHints: ["优先核对审批节点"],
          suggestedPdeClass: "business_rule_candidate",
          suggestedScopeStatus: "scope_clear",
          suggestedConflictStatus: "none",
          suggestedEvidenceStatus: "sufficient_for_review"
        },
        canAffectPack: false
      }
    ],
    evidenceReviewItems: [
      {
        queueItemId: "evidence_deferred_evidence_001",
        candidateId: "cand_evidence_001",
        decisionId: "decision_evidence_001",
        sourceRefs: [{ sourceId: "src_evidence", chunkId: "chk_evidence" }],
        evidenceIds: ["ev_evidence"],
        reason: "当前候选还缺关键证据。",
        requiredAction: "补充更高优先级证据后再复核。",
        semanticAdvisoryDigest: {
          candidateId: "cand_evidence_001",
          reason: "该候选缺少关键佐证，优先进入补证复核。",
          confidence: 0.78,
          reviewHints: ["先补公开依据"],
          suggestedEvidenceStatus: "needs_additional_evidence"
        },
        canAffectPack: false
      }
    ],
    boundaryReviewItems: [
      {
        queueItemId: "boundary_deferred_boundary_001",
        candidateId: "cand_boundary_001",
        decisionId: "decision_boundary_001",
        sourceRefs: [{ sourceId: "src_boundary", chunkId: "chk_boundary" }],
        evidenceIds: ["ev_boundary"],
        reason: "当前候选的适用边界仍不清楚。",
        requiredAction: "先澄清适用范围和边界，再继续审查。",
        canAffectPack: false
      }
    ],
    conflictReviewItems: [
      {
        queueItemId: "conflict_deferred_conflict_001",
        candidateId: "cand_conflict_001",
        decisionId: "decision_conflict_001",
        sourceRefs: [{ sourceId: "src_conflict", chunkId: "chk_conflict" }],
        evidenceIds: ["ev_conflict"],
        reason: "当前候选与现有约束存在冲突。",
        requiredAction: "先做人工作冲突复核，再决定是否继续推进。",
        canAffectPack: false
      }
    ],
    blockedReleaseItems: [
      {
        queueItemId: "blocked_release_blocked_001",
        candidateId: "cand_rejected_001",
        decisionId: "decision_rejected_001",
        sourceRefs: [{ sourceId: "src_rejected", chunkId: "chk_rejected" }],
        evidenceIds: ["ev_rejected"],
        reason: "该候选试图直接写入正式 Pack，必须拒绝。",
        requiredAction: "先处理阻断项，再考虑是否重新进入候选审查。",
        canAffectPack: false
      }
    ],
    evaluationSamples: [
      {
        sampleId: "sample_businessRules",
        targetPackArea: "businessRules",
        candidateIds: ["cand_rule_001"],
        validationGoal: "验证 businessRules 区域的候选变更是否满足人工审批前提。",
        requiredBeforePublish: true
      },
      {
        sampleId: "sample_actionObligations",
        targetPackArea: "actionObligations",
        candidateIds: ["cand_action_001"],
        validationGoal: "验证 actionObligations 区域的候选变更是否满足人工审批前提。",
        requiredBeforePublish: true
      }
    ],
    publishReadiness: {
      status: "blocked",
      canPublish: false,
      canEnterPublishCandidate: false,
      requiresHumanApproval: true,
      pendingApprovalCount: 1,
      blockedReleaseCount: 1,
      pendingDeferredCount: 3,
      reason: "当前只完成建包期 Review / Evaluation，必须先经过人工审批与验证计划，不能直接进入发布。"
    },
    riskAssessment: {
      riskLevel: "high",
      reasons: [
        "存在被明确阻断的候选，当前发布候选阶段被阻断。",
        "存在冲突待审项，必须先完成冲突复核。"
      ],
      requiresHumanApproval: true,
      evaluatedDeterministically: true
    },
    safetyBoundary: {
      canPublish: false,
      canEnterPublishCandidate: false,
      canAffectPack: false,
      llmDecisionEnabled: false
    },
    diagnostics: {
      sourceMode: "review_evaluation",
      sourcePatchCandidateSchemaVersion: "dpf_pack_patch_candidate_v1",
      sourceBuildStrategySchemaVersion: "pde_build_strategy_draft_v1",
      candidateChangeCount: 2,
      blockedDecisionCount: 1,
      deferredDecisionCount: 3,
      semanticAdvisoryCount: 2,
      usesLlmDecision: false,
      runtimeTouched: false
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

test("BT-005 可以消费 pack_review_evaluation_v1", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const result = await agent.buildPackReviewWorkbenchViewModel({
    reviewEvaluation: createReviewEvaluationFixture()
  });

  assert.equal(result.viewModel.schemaVersion, "pack_review_workbench_view_model_v1");
  assert.equal(result.viewModel.sourceReviewEvaluationRef.schemaVersion, "pack_review_evaluation_v1");
});

test("BT-005 headline 能用人话表达当前状态", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const result = await agent.buildPackReviewWorkbenchViewModel({
    reviewEvaluation: createReviewEvaluationFixture()
  });

  assert.equal(result.headline.title, "当前不能发布 Pack");
  assert.equal(result.headline.statusLabel, "阻断中");
  assert.equal(result.headline.tone, "danger");
  assert.equal(result.headline.canPublish, false);
  assert.match(result.headline.summary, /阻断项|发布候选/u);
});

test("BT-005 actionGroups 包含六类分组", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const result = await agent.buildPackReviewWorkbenchViewModel({
    reviewEvaluation: createReviewEvaluationFixture()
  });

  const groupIds = result.actionGroups.map((item) => item.groupId);
  assert.deepEqual(groupIds, [
    "approval_required",
    "evidence_required",
    "boundary_required",
    "conflict_required",
    "blocked_release",
    "evaluation_required"
  ]);
});

test("BT-005 reviewSections 不直接暴露内部对象", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const result = await agent.buildPackReviewWorkbenchViewModel({
    reviewEvaluation: createReviewEvaluationFixture()
  });

  assert.ok(result.reviewSections.length >= 5);
  for (const section of result.reviewSections) {
    for (const item of section.items) {
      assert.ok(item.title);
      assert.ok(item.statusLabel);
      assert.ok(item.reason);
      assert.ok(item.requiredAction);
      assert.ok(item.sourceDigest);
      assert.ok(item.evidenceDigest);
      assert.ok("semanticHint" in item);
      assert.equal(item.canAffectPack, false);
      assert.equal(item.sourceRefs, undefined);
      assert.equal(item.evidenceIds, undefined);
      assert.equal(item.approvalStatus, undefined);
      assert.equal(item.reviewLane, undefined);
    }
  }
});

test("BT-005 publishReadinessCard 永远 canPublish=false，evaluationPlanCard 只展示验证计划", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const result = await agent.buildPackReviewWorkbenchViewModel({
    reviewEvaluation: createReviewEvaluationFixture()
  });

  assert.equal(result.publishReadinessCard.canPublish, false);
  assert.equal(result.publishReadinessCard.canEnterPublishCandidate, false);
  assert.equal(result.evaluationPlanCard.title, "发布前验证计划");
  assert.equal(result.evaluationPlanCard.sampleCount, 2);
  assert.ok(result.evaluationPlanCard.samples.every((item) => item.requiredBeforePublish === true));
  assert.ok(result.evaluationPlanCard.samples.every((item) => !("candidateIds" in item)));
});

test("BT-005 展示 Pack 草案合同演进能力但不输出正式变更产物", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const result = await agent.buildPackReviewWorkbenchViewModel({
    reviewEvaluation: createReviewEvaluationFixture()
  });

  assert.ok(result.draftContractEvolutionCard);
  assert.deepEqual(result.draftContractEvolutionCard.supportedDraftSections, [
    "ruleDraft",
    "audienceProfileOverrides",
    "expressionPolicyDraft",
    "dynamicFactRequirementsDraft",
    "contextualContentDraft",
    "deliveryProfileDraft"
  ]);
  assert.equal(result.draftContractEvolutionCard.safetyBoundary.canAffectPack, false);
  assert.equal(result.draftContractEvolutionCard.safetyBoundary.requiresHumanReview, true);
  assert.equal(result.draftContractEvolutionCard.safetyBoundary.emitsPatchArtifact, false);
  assert.equal(result.draftContractEvolutionCard.safetyBoundary.emitsCompiledArtifact, false);
  assert.equal("packPatch" in result.viewModel, false);
  assert.equal("compiledPack" in result.viewModel, false);
});

test("BT-005 会把五层可信裁定摘要翻译成可读卡片", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const result = await agent.buildPackReviewWorkbenchViewModel({
    reviewEvaluation: createReviewEvaluationFixture()
  });

  assert.equal(result.trustLayerCard.title, "可信裁定结构");
  assert.match(result.trustLayerCard.summary, /5 份来源/u);
  assert.match(result.trustLayerCard.summary, /4 条治理上下文/u);
  assert.equal(result.trustLayerCard.layers.length, 5);
  assert.equal(result.trustLayerCard.layers[0].label, "来源层");
  assert.match(result.trustLayerCard.layers[0].summary, /8 个片段/u);
  assert.match(result.trustLayerCard.layers[3].summary, /2 条仍需人工裁决/u);
  assert.equal(result.trustLayerCard.canAffectPack, false);
});

test("BT-005 technicalDiagnostics 默认折叠，且本轮未接 LLM 决策", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const result = await agent.buildPackReviewWorkbenchViewModel({
    reviewEvaluation: createReviewEvaluationFixture()
  });

  assert.equal(result.technicalDiagnostics.collapsedByDefault, true);
  assert.equal(result.technicalDiagnostics.sourceSchemaVersion, "pack_review_evaluation_v1");
  assert.equal(result.technicalDiagnostics.diagnostics.usesLlmDecision, false);
  assert.equal(result.technicalDiagnostics.rawFieldHints.semanticAdvisorySummary.advisoryCount, 2);
  assert.equal(result.technicalDiagnostics.rawFieldHints.semanticTraceIndex.length, 2);
});

test("BT-005 API 应返回轻量 view model", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-bt005-api-"));
  const vaultDir = createReviewSampleVault(tempRoot);
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dpf/pack-review-workbench-view-model", {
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
  assert.ok(response.body.viewModel);
  assert.ok(response.body.headline);
  assert.ok(Array.isArray(response.body.actionGroups));
  assert.ok(Array.isArray(response.body.priorityQueue));
  assert.ok(Array.isArray(response.body.reviewSections));
  assert.ok(response.body.publishReadinessCard);
  assert.ok(response.body.evaluationPlanCard);
  assert.ok(response.body.riskCard);
  assert.ok(response.body.trustLayerCard);
  assert.ok(response.body.draftContractEvolutionCard);
  assert.ok(response.body.technicalDiagnostics);
  assert.equal(response.body.headline.canPublish, false);
  assert.equal("compiledPack" in response.body.viewModel, false);
  assert.equal("packPatch" in response.body.viewModel, false);
  assert.equal(response.body.reviewSections[0]?.items?.[0]?.sourceRefs, undefined);
  assert.equal(response.body.trustLayerCard.canAffectPack, false);
});

test("BT-005 模块不直接引用 PMA、TR 或 School Pack 请求期主链", () => {
  const filePath = path.resolve(__dirname, "../modules/dkb/product/pack-review-workbench-view-model.js");
  const fileContent = fs.readFileSync(filePath, "utf8");

  assert.equal(/modules\/pma\//u.test(fileContent), false);
  assert.equal(/modules\/tr\//u.test(fileContent), false);
  assert.equal(/packs\/school-safety\/request-compiler\.js/u.test(fileContent), false);
});
