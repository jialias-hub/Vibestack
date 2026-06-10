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
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-bt004-review-"));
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

function createPatchCandidateFixture() {
  return {
    schemaVersion: "dpf_pack_patch_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    patchCandidateSummary: {
      totalGradedCandidates: 6,
      candidateChangeCount: 2,
      targetPackAreaDistribution: {
        businessRules: 1,
        actionObligations: 1
      },
      operationKindDistribution: {
        add_candidate_rule: 1,
        add_candidate_action_obligation: 1
      }
    },
    candidateChanges: [
      {
        changeId: "chg_rule_001",
        candidateId: "cand_rule_001",
        sourceCandidateType: "rule",
        pdeClass: "business_rule_candidate",
        ruleStrength: "conditional_rule_candidate",
        reviewLane: "ready_for_pde_review",
        dpfEligibility: "eligible_after_human_approval",
        operationKind: "add_candidate_rule",
        targetPackArea: "businessRules",
        proposedPatchShape: {
          patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1",
          targetPackArea: "businessRules",
          executable: false
        },
        sourceRefs: [{ sourceId: "src_rule", chunkId: "chk_rule" }],
        evidenceIds: ["ev_rule"],
        semanticAdvisory: {
          candidateId: "cand_rule_001",
          reason: "该候选已限定在单一审批动作内，可保留为候选审查对象。",
          confidence: 0.84,
          reviewHints: ["优先核对审批节点"],
          suggestedPdeClass: "business_rule_candidate",
          suggestedScopeStatus: "scope_clear",
          suggestedConflictStatus: "none",
          suggestedEvidenceStatus: "sufficient_for_review"
        },
        approvalStatus: "requires_human_approval",
        canAffectPack: false,
        isExecutablePatch: false,
        reasons: ["候选规则需要人工审批后才能继续。"]
      },
      {
        changeId: "chg_action_001",
        candidateId: "cand_action_001",
        sourceCandidateType: "action_point",
        pdeClass: "action_obligation_candidate",
        ruleStrength: "conditional_rule_candidate",
        reviewLane: "ready_for_pde_review",
        dpfEligibility: "eligible_after_human_approval",
        operationKind: "add_candidate_action_obligation",
        targetPackArea: "actionObligations",
        proposedPatchShape: {
          patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1",
          targetPackArea: "actionObligations",
          executable: false
        },
        sourceRefs: [{ sourceId: "src_action", chunkId: "chk_action" }],
        evidenceIds: ["ev_action"],
        approvalStatus: "requires_human_approval",
        canAffectPack: false,
        isExecutablePatch: false,
        reasons: ["动作义务候选只能进入人工审批。"]
      }
    ],
    targetPackAreaSuggestions: [
      {
        targetPackArea: "businessRules",
        candidateCount: 1,
        changeIds: ["chg_rule_001"],
        operationKinds: ["add_candidate_rule"],
        reason: "这些候选更接近 businessRules 区域，但当前仍然只能作为候选变更。"
      },
      {
        targetPackArea: "actionObligations",
        candidateCount: 1,
        changeIds: ["chg_action_001"],
        operationKinds: ["add_candidate_action_obligation"],
        reason: "这些候选更接近 actionObligations 区域，但当前仍然只能作为候选变更。"
      }
    ],
    safetyBoundary: {
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false
    }
  };
}

function createBuildStrategyDraftFixture() {
  return {
    schemaVersion: "pde_build_strategy_draft_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    strategySummary: {
      totalReviewedCandidates: 6,
      candidateCompilationCount: 2,
      deferredReviewCount: 3,
      blockedCount: 1
    },
    sourceSemanticGradingRef: {
      schemaVersion: "pde_semantic_grading_v1",
      semanticAdvisoryCount: 2
    },
    candidateDecisions: [
      {
        decisionId: "decision_rule_001",
        candidateId: "cand_rule_001",
        pdeClass: "business_rule_candidate",
        authorityLevel: "C",
        reviewLane: "ready_for_pde_review",
        dpfEligibility: "eligible_after_human_approval",
        operationKind: "add_candidate_rule",
        targetPackAreaHint: "businessRules",
        candidateCompilationDisposition: "include_in_candidate_compilation",
        reviewDisposition: "ready_for_pde_review",
        sourceRefs: [{ sourceId: "src_rule", chunkId: "chk_rule" }],
        evidenceIds: ["ev_rule"],
        semanticAdvisory: {
          candidateId: "cand_rule_001",
          reason: "该候选已限定在单一审批动作内，可保留为候选审查对象。",
          confidence: 0.84,
          reviewHints: ["优先核对审批节点"],
          suggestedPdeClass: "business_rule_candidate",
          suggestedScopeStatus: "scope_clear",
          suggestedConflictStatus: "none",
          suggestedEvidenceStatus: "sufficient_for_review"
        },
        reasons: ["候选规则需要人工审批后才能继续。"]
      },
      {
        decisionId: "decision_action_001",
        candidateId: "cand_action_001",
        pdeClass: "action_obligation_candidate",
        authorityLevel: "B",
        reviewLane: "ready_for_pde_review",
        dpfEligibility: "eligible_after_human_approval",
        operationKind: "add_candidate_action_obligation",
        targetPackAreaHint: "actionObligations",
        candidateCompilationDisposition: "include_in_candidate_compilation",
        reviewDisposition: "ready_for_pde_review",
        sourceRefs: [{ sourceId: "src_action", chunkId: "chk_action" }],
        evidenceIds: ["ev_action"],
        reasons: ["动作义务候选只能进入人工审批。"]
      },
      {
        decisionId: "decision_evidence_001",
        candidateId: "cand_evidence_001",
        pdeClass: "business_rule_candidate",
        authorityLevel: "B",
        reviewLane: "needs_evidence",
        dpfEligibility: "not_eligible",
        operationKind: "add_candidate_rule",
        targetPackAreaHint: "businessRules",
        candidateCompilationDisposition: "exclude_from_candidate_compilation",
        reviewDisposition: "needs_evidence_review",
        sourceRefs: [{ sourceId: "src_evidence", chunkId: "chk_evidence" }],
        evidenceIds: ["ev_evidence"],
        semanticAdvisory: {
          candidateId: "cand_evidence_001",
          reason: "该候选缺少关键佐证，优先进入补证复核。",
          confidence: 0.78,
          reviewHints: ["先补公开依据"],
          suggestedEvidenceStatus: "needs_additional_evidence",
          suggestedConflictStatus: "none"
        },
        reasons: ["当前候选还缺关键证据。"]
      },
      {
        decisionId: "decision_boundary_001",
        candidateId: "cand_boundary_001",
        pdeClass: "constraint_candidate",
        authorityLevel: "A",
        reviewLane: "needs_boundary",
        dpfEligibility: "eligible_after_human_approval",
        operationKind: "add_candidate_constraint",
        targetPackAreaHint: "constraints",
        candidateCompilationDisposition: "exclude_from_candidate_compilation",
        reviewDisposition: "needs_boundary_review",
        sourceRefs: [{ sourceId: "src_boundary", chunkId: "chk_boundary" }],
        evidenceIds: ["ev_boundary"],
        reasons: ["当前候选的适用边界仍不清楚。"]
      },
      {
        decisionId: "decision_conflict_001",
        candidateId: "cand_conflict_001",
        pdeClass: "constraint_candidate",
        authorityLevel: "A",
        reviewLane: "conflict_review",
        dpfEligibility: "eligible_after_human_approval",
        operationKind: "add_candidate_constraint",
        targetPackAreaHint: "constraints",
        candidateCompilationDisposition: "exclude_from_candidate_compilation",
        reviewDisposition: "needs_conflict_review",
        sourceRefs: [{ sourceId: "src_conflict", chunkId: "chk_conflict" }],
        evidenceIds: ["ev_conflict"],
        reasons: ["当前候选与现有约束存在冲突。"]
      },
      {
        decisionId: "decision_rejected_001",
        candidateId: "cand_rejected_001",
        pdeClass: "reject_for_pack",
        authorityLevel: "A",
        reviewLane: "reject_from_pack",
        dpfEligibility: "rejected",
        operationKind: "reject_candidate",
        targetPackAreaHint: "rejected",
        candidateCompilationDisposition: "exclude_from_candidate_compilation",
        reviewDisposition: "rejected_from_pack",
        blockedFromPack: true,
        sourceRefs: [{ sourceId: "src_rejected", chunkId: "chk_rejected" }],
        evidenceIds: ["ev_rejected"],
        reasons: ["该候选试图直接写入正式 Pack，必须拒绝。"]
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

test("BT-004 可以消费 dpf_pack_patch_candidate_v1", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const vaultDir = createReviewSampleVault(os.tmpdir());
  const buildStrategyDraftResult = await agent.buildPdeBuildStrategyDraft({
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
    buildStrategyDraft: buildStrategyDraftResult.buildStrategyDraft
  });

  const reviewResult = await agent.buildPackReviewEvaluation({
    patchCandidate: patchCandidateResult.patchCandidate,
    buildStrategyDraft: buildStrategyDraftResult.buildStrategyDraft
  });

  assert.equal(reviewResult.reviewEvaluation.schemaVersion, "pack_review_evaluation_v1");
  assert.equal(reviewResult.reviewEvaluation.sourcePatchCandidateRef.schemaVersion, "dpf_pack_patch_candidate_v1");
  assert.equal(reviewResult.reviewDecision.canPublish, false);
  assert.equal(reviewResult.publishReadiness.canEnterPublishCandidate, false);
});

test("BT-004 buildStrategyDraft 中的 rejected_from_pack 会阻断发布候选阶段，且本轮永远不能发布", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const reviewResult = await agent.buildPackReviewEvaluation({
    patchCandidate: createPatchCandidateFixture(),
    buildStrategyDraft: createBuildStrategyDraftFixture()
  });

  assert.equal(reviewResult.reviewEvaluation.semanticAdvisorySummary.advisoryCount, 2);
  assert.equal(reviewResult.reviewEvaluation.sourceBuildStrategyRef.semanticAdvisorySummary.advisoryCount, 2);
  assert.equal(reviewResult.reviewDecision.status, "blocked");
  assert.equal(reviewResult.reviewDecision.canPublish, false);
  assert.equal(reviewResult.reviewDecision.canEnterPublishCandidate, false);
  assert.equal(reviewResult.reviewDecision.requiresHumanApproval, true);
  assert.equal(reviewResult.blockedReleaseItems.length, 1);
  assert.equal(reviewResult.blockedReleaseItems[0].candidateId, "cand_rejected_001");
  assert.equal(reviewResult.blockedReleaseItems[0].canAffectPack, false);
});

test("BT-004 buildStrategyDraft 的待复核决策会进入证据、边界、冲突队列，candidateChanges 会进入审批队列", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const reviewResult = await agent.buildPackReviewEvaluation({
    patchCandidate: createPatchCandidateFixture(),
    buildStrategyDraft: createBuildStrategyDraftFixture()
  });

  assert.equal(reviewResult.approvalQueue.length, 2);
  assert.equal(reviewResult.evidenceReviewItems.length, 1);
  assert.equal(reviewResult.boundaryReviewItems.length, 1);
  assert.equal(reviewResult.conflictReviewItems.length, 1);

  for (const item of reviewResult.approvalQueue) {
    assert.ok(item.candidateId);
    assert.ok(item.changeId);
    assert.ok(Array.isArray(item.sourceRefs));
    assert.ok(Array.isArray(item.evidenceIds));
    assert.ok(item.reason);
    assert.ok(item.requiredAction);
    assert.equal(item.canAffectPack, false);
  }

  assert.equal(reviewResult.approvalQueue[0].semanticAdvisoryDigest.suggestedScopeStatus, "scope_clear");
  assert.equal(reviewResult.evidenceReviewItems[0].semanticAdvisoryDigest.suggestedEvidenceStatus, "needs_additional_evidence");
  assert.equal(reviewResult.evidenceReviewItems[0].requiredAction.includes("补充"), true);
  assert.equal(reviewResult.boundaryReviewItems[0].requiredAction.includes("边界"), true);
  assert.equal(reviewResult.conflictReviewItems[0].requiredAction.includes("冲突"), true);
});

test("BT-004 evaluationSamples 只生成验证计划，不跑运行期", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const reviewResult = await agent.buildPackReviewEvaluation({
    patchCandidate: createPatchCandidateFixture(),
    buildStrategyDraft: createBuildStrategyDraftFixture()
  });

  assert.equal(reviewResult.evaluationSamples.length, 2);
  assert.ok(reviewResult.evaluationSamples.every((item) => item.requiredBeforePublish === true));
  assert.ok(reviewResult.evaluationSamples.every((item) => item.validationGoal));
  assert.ok(reviewResult.evaluationSamples.every((item) => !("runtimeExecution" in item)));
  assert.ok(reviewResult.evaluationSamples.some((item) => item.targetPackArea === "businessRules"));
  assert.ok(reviewResult.evaluationSamples.some((item) => item.targetPackArea === "actionObligations"));
});

test("BT-004 显式提供 patchCandidate 时必须同时提供 buildStrategyDraft", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  await assert.rejects(
    () => agent.buildPackReviewEvaluation({
      patchCandidate: createPatchCandidateFixture()
    }),
    /必须同时提供对应的 buildStrategyDraft/u
  );
});

test("BT-004 API 应返回轻量 review / evaluation 对象", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-bt004-api-"));
  const vaultDir = createReviewSampleVault(tempRoot);
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dpf/pack-review-evaluation", {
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
  assert.ok(response.body.reviewEvaluation);
  assert.ok(response.body.reviewSummary);
  assert.ok(response.body.reviewDecision);
  assert.ok(Array.isArray(response.body.approvalQueue));
  assert.ok(Array.isArray(response.body.evidenceReviewItems));
  assert.ok(Array.isArray(response.body.boundaryReviewItems));
  assert.ok(Array.isArray(response.body.conflictReviewItems));
  assert.ok(Array.isArray(response.body.blockedReleaseItems));
  assert.ok(Array.isArray(response.body.evaluationSamples));
  assert.ok(response.body.publishReadiness);
  assert.ok(response.body.diagnostics);
  assert.equal(response.body.reviewDecision.canPublish, false);
  assert.equal("compiledPack" in response.body.reviewEvaluation, false);
  assert.equal("packPatch" in response.body.reviewEvaluation, false);
  assert.equal(response.body.reviewEvaluation.sourcePatchCandidateRef.rawText, undefined);
});

test("BT-004 模块不直接引用 PMA、TR 或 School Pack 请求期主链", () => {
  const filePath = path.resolve(__dirname, "../modules/dkb/product/pack-review-evaluation.js");
  const fileContent = fs.readFileSync(filePath, "utf8");

  assert.equal(/modules\/pma\//u.test(fileContent), false);
  assert.equal(/modules\/tr\//u.test(fileContent), false);
  assert.equal(/packs\/school-safety\/request-compiler\.js/u.test(fileContent), false);
});
