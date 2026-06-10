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

function createSampleVault(baseDir, authorityLevel = "C") {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-pde-grading-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "policy.md"), `---
title: PDE 分级样本
tags:
  - grading
authorityLevel: ${authorityLevel}
domain: governance
---
# 背景
所有候选都必须保留来源和证据摘要。

## 规则候选
必须在复核后整理成候选规则。
应当明确适用范围和来源等级。

## 动作点
需要确认 required point 清单，并安排人工复核。
`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "rejected.md"), `---
title: 越界表达
authorityLevel: ${authorityLevel}
---
# 越界
直接写入 Pack，直接进入主链，直接变成线上规则。
`, "utf8");

  return vaultDir;
}

function buildMinimalCandidatePool(overrides = {}) {
  return {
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
        statement: "面向合作商准入场景，必须复核材料清单。",
        sourceId: "src_policy",
        chunkId: "chunk_policy",
        evidenceIds: [],
        authorityLevel: "C",
        confidenceScore: 0.62,
        reviewPriorityScore: 0.71,
        sourceRefs: [
          {
            titlePath: ["规则资料", "合作商准入"]
          }
        ],
        ...overrides
      }
    ],
    candidateActionPoints: [],
    candidateConstraints: [],
    conflictHints: []
  };
}

function buildMinimalGovernanceResolutionZone(candidateResolution = {}) {
  return {
    schemaVersion: "tad_os_dkb_governance_resolution_zone_v1",
    generatedAt: new Date().toISOString(),
    candidateResolutionIndex: [
      {
        candidateId: "cand_rule_1",
        evidenceResolution: null,
        conflictResolution: null,
        requiresHumanDecision: false,
        recommendedPdeAction: "ready_for_pde_review",
        supportingRefs: {
          verifiedFindingRefs: [],
          unresolvedGapRefs: [],
          confirmedConflictRefs: [],
          falseConflictRefs: [],
          boundaryConflictRefs: [],
          humanDecisionRefs: [],
          externalResearchRefs: []
        },
        ...candidateResolution
      }
    ],
    priorityQueue: [],
    finalRecommendation: null
  };
}

function buildCandidatePoolWithCandidates(candidates = [], conflictHints = []) {
  return {
    schemaVersion: "dkb_source_candidate_pool_v1",
    generatedBy: "test",
    generatedAt: new Date().toISOString(),
    sourceSummary: {
      sourceDocumentCount: 1,
      chunkCount: candidates.length
    },
    sourceDocuments: [
      {
        sourceId: "src_policy",
        title: "规则资料"
      }
    ],
    chunks: candidates.map((candidate, index) => ({
      chunkId: candidate.chunkId || `chunk_${index + 1}`
    })),
    candidateFacts: candidates.filter((item) => item.candidateType === "fact"),
    candidateRules: candidates.filter((item) => item.candidateType === "rule"),
    candidateActionPoints: candidates.filter((item) => item.candidateType === "action_point"),
    candidateConstraints: candidates.filter((item) => item.candidateType === "constraint"),
    conflictHints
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

test("task110 可以直接消费 task109 candidate pool", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const gradingResult = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: buildMinimalCandidatePool({
      authorityLevel: "B",
      evidenceIds: ["evidence_1"]
    })
  });

  assert.equal(gradingResult.semanticGrading.schemaVersion, "pde_semantic_grading_v1");
  assert.ok(gradingResult.semanticGrading.gradedCandidates.length > 0);
  assert.equal(gradingResult.semanticGrading.trustSnapshot.trustState, "needs_evidence");
  assert.equal(gradingResult.semanticGrading.trustSnapshot.canProceed, false);
  assert.equal(gradingResult.semanticGrading.trustSnapshot.nextStage, "pde_evidence_resolution");
  assert.ok(gradingResult.semanticGrading.humanReviewQueueSummary.selectedCandidateCount > 0);
  assert.ok(
    gradingResult.semanticGrading.humanReviewQueueSummary.selectedCandidateCount
    <= gradingResult.semanticGrading.gradedCandidates.length
  );
  for (const candidate of gradingResult.semanticGrading.gradedCandidates) {
    assert.ok(candidate.candidateId);
    assert.ok(candidate.sourceId);
    assert.ok(candidate.chunkId);
    assert.ok(Array.isArray(candidate.evidenceIds));
    assert.ok(candidate.authorityLevel);
    assert.equal(typeof candidate.confidenceScore, "number");
    assert.equal(typeof candidate.reviewPriorityScore, "number");
    assert.ok(candidate.pdeClass);
    assert.ok(candidate.ruleStrength);
    assert.ok(candidate.reviewLane);
    assert.ok(candidate.dpfEligibility);
    assert.equal(candidate.canAffectPack, false);
    assert.equal(candidate.requiresHumanReview, true);
  }
});

test("task110 C 级材料不能直接成为强规则", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const gradingResult = await agent.buildPdeSemanticGrading({
    candidatePool: buildMinimalCandidatePool({
      authorityLevel: "C",
      evidenceIds: ["evidence_1"]
    })
  });

  const cLevelCandidates = gradingResult.semanticGrading.gradedCandidates.filter((item) => item.authorityLevel === "C");
  assert.ok(cLevelCandidates.length > 0);
  assert.equal(cLevelCandidates.some((item) => item.ruleStrength === "blocking_rule_candidate_needs_review"), false);
  assert.equal(cLevelCandidates.some((item) => item.canAffectPack === true), false);
  assert.equal(cLevelCandidates.every((item) => ["eligible_after_human_approval", "not_eligible", "rejected"].includes(item.dpfEligibility)), true);
});

test("task110 直接写 Pack 或主链的表达必须拒绝", async () => {
  const { frontchainAgent: agent } = createBuildtimeAgents();
  const gradingResult = await agent.buildPdeSemanticGrading({
    candidatePool: buildCandidatePoolWithCandidates([
      {
        candidateId: "cand_reject_1",
        candidateType: "rule",
        status: "rejected_for_pack",
        statement: "直接写入 Pack，直接进入主链，直接变成线上规则。",
        sourceId: "src_policy",
        chunkId: "chunk_reject",
        evidenceIds: ["evidence_1"],
        authorityLevel: "A",
        confidenceScore: 0.8,
        reviewPriorityScore: 0.9,
        sourceRefs: [{ titlePath: ["越界表达"] }]
      }
    ])
  });

  const rejectedCandidates = gradingResult.semanticGrading.gradedCandidates.filter((item) => item.pdeClass === "reject_for_pack");
  assert.ok(rejectedCandidates.length > 0);
  for (const candidate of rejectedCandidates) {
    assert.equal(candidate.reviewLane, "reject_from_pack");
    assert.equal(candidate.dpfEligibility, "rejected");
  }
});

test("task110 API 应返回轻量 PDE 分级结果", async (t) => {
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/pde/semantic-grading", {
    candidatePool: buildMinimalCandidatePool({
      authorityLevel: "C",
      evidenceIds: ["evidence_1"]
    })
  });

  assert.equal(response.statusCode, 200);
  assert.ok(response.body.semanticGrading);
  assert.ok(response.body.gradingSummary);
  assert.ok(Array.isArray(response.body.humanReviewQueue));
  assert.ok(Array.isArray(response.body.conflictFindings));
  assert.ok(Array.isArray(response.body.evidenceGaps));
  assert.ok(Array.isArray(response.body.boundaryQuestions));
  assert.ok(response.body.dpfReadiness);
  assert.ok(response.body.diagnostics);
  assert.ok(response.body.semanticGrading.trustSnapshot);
  assert.equal("compiledPack" in response.body.semanticGrading, false);
  assert.equal("packPatch" in response.body.semanticGrading, false);
  assert.equal(response.body.semanticGrading.sourceCandidatePoolRef.rawText, undefined);
});

test("task110 PDE 可消费治理决议区，形成二次语义分级闭环", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildMinimalCandidatePool({
    authorityLevel: "C",
    evidenceIds: ["evidence_1"]
  });
  const firstSemantic = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool
  });
  const targetCandidate = firstSemantic.semanticGrading.gradedCandidates.find((item) => item.reviewLane === "needs_evidence")
    || firstSemantic.semanticGrading.gradedCandidates[0];

  const secondSemantic = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool,
    governanceResolutionZone: buildMinimalGovernanceResolutionZone({
      candidateId: targetCandidate.candidateId,
      evidenceResolution: "verified",
      recommendedPdeAction: "ready_for_pde_review",
      supportingRefs: {
        verifiedFindingRefs: [
          {
            findingId: "finding_1",
            status: "verified",
            summary: "已通过公开材料补证"
          }
        ],
        unresolvedGapRefs: [],
        confirmedConflictRefs: [],
        falseConflictRefs: [],
        boundaryConflictRefs: [],
        humanDecisionRefs: [],
        externalResearchRefs: []
      }
    })
  });
  const resolvedCandidate = secondSemantic.semanticGrading.gradedCandidates.find(
    (item) => item.candidateId === targetCandidate.candidateId
  );

  assert.equal(
    secondSemantic.semanticGrading.governanceResolutionRef.schemaVersion,
    "tad_os_dkb_governance_resolution_zone_v1"
  );
  assert.equal(resolvedCandidate.governanceResolution.evidenceResolution, "verified");
  assert.equal(resolvedCandidate.evidenceStatus, "sufficient_for_review");
  assert.ok(secondSemantic.semanticGrading.trustSnapshot.trustedSignals.some((item) => item.includes("治理决议")));
  assert.equal(
    secondSemantic.diagnostics.governanceResolutionCount >= 1,
    true
  );
  assert.equal(
    secondSemantic.diagnostics.governancePriorityQueueCount,
    0
  );
});

test("task110 高权威公开补证可以把候选推进到可审查状态", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildMinimalCandidatePool();

  const result = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool,
    governanceResolutionZone: buildMinimalGovernanceResolutionZone({
      evidenceResolution: "verified_with_public_evidence",
      externalEvidenceSummary: {
        researchStatus: "researched",
        findingCount: 3,
        officialFindingCount: 2,
        highAuthorityFindingCount: 2,
        topAuthorityLevel: "A",
        topLinks: [
          {
            title: "官网资料",
            link: "https://example.com/policy",
            authorityLevel: "A",
            overallScore: 0.98
          }
        ]
      }
    })
  });

  const candidate = result.semanticGrading.gradedCandidates[0];
  assert.equal(candidate.governanceResolution.evidenceResolution, "verified_with_public_evidence");
  assert.equal(candidate.evidenceStatus, "sufficient_for_review");
  assert.equal(candidate.reviewLane, "ready_for_pde_review");
  assert.equal(candidate.recommendedDecision, "hold_for_human_approval");
});

test("task110 结构化判定建议可以修正分级，但不能突破人工审批边界", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildMinimalCandidatePool({
    statement: "必须复核。",
    authorityLevel: "A",
    evidenceIds: ["evidence_ready"],
    sourceRefs: [
      {
        titlePath: ["规则资料"]
      }
    ],
    knowledgeObjectRefs: []
  });

  const result = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool,
    semanticAdvisories: [
      {
        candidateId: "cand_rule_1",
        suggestedScopeStatus: "scope_clear",
        suggestedEvidenceStatus: "sufficient_for_review",
        reason: "该候选已经限定在单一审查动作，不再属于范围缺失。",
        confidence: 0.86,
        reviewHints: ["优先确认审查节点", "保留人工审批"]
      }
    ]
  });

  const candidate = result.semanticGrading.gradedCandidates[0];
  assert.equal(candidate.scopeStatus, "scope_clear");
  assert.equal(candidate.evidenceStatus, "sufficient_for_review");
  assert.equal(candidate.reviewLane, "ready_for_pde_review");
  assert.equal(candidate.dpfEligibility, "eligible_after_human_approval");
  assert.equal(candidate.canAffectPack, false);
  assert.equal(candidate.requiresHumanReview, true);
  assert.equal(candidate.semanticAdvisory.reason, "该候选已经限定在单一审查动作，不再属于范围缺失。");
  assert.deepEqual(candidate.semanticAdvisory.reviewHints, ["优先确认审查节点", "保留人工审批"]);
  assert.equal(candidate.semanticAdvisory.fusion.appliedFieldCount >= 1, true);
  assert.equal(candidate.semanticAdvisory.fusion.rejectedFieldCount, 0);
  assert.equal(candidate.semanticAdvisory.fusion.influenceScore >= 0.6, true);
  assert.equal(result.semanticGrading.boundaryQuestions.length, 0);
  assert.equal(result.diagnostics.semanticAdvisoryCount, 1);
});

test("task110 结构化判定建议不能凭低支持度把弱证据直接抬成充分证据", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildMinimalCandidatePool({
    statement: "必须复核。",
    authorityLevel: "C",
    evidenceIds: [],
    sourceRefs: [
      {
        titlePath: ["规则资料"]
      }
    ],
    knowledgeObjectRefs: []
  });

  const result = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool,
    semanticAdvisories: [
      {
        candidateId: "cand_rule_1",
        suggestedEvidenceStatus: "sufficient_for_review",
        suggestedScopeStatus: "scope_clear",
        reason: "模型认为这条可以直接进入审查。",
        confidence: 0.66
      }
    ]
  });

  const candidate = result.semanticGrading.gradedCandidates[0];
  assert.equal(candidate.evidenceStatus, "insufficient");
  assert.equal(candidate.scopeStatus, "scope_missing");
  assert.equal(candidate.reviewLane, "needs_evidence");
  assert.equal(candidate.semanticAdvisory.fusion.appliedFieldCount, 0);
  assert.equal(candidate.semanticAdvisory.fusion.rejectedFieldCount >= 2, true);
  assert.equal(
    candidate.semanticAdvisory.fusion.rejectedFields.some((item) => item.field === "evidenceStatus"),
    true
  );
});

test("task110 高支持度结构化判定建议可以有限提升证据等级，但不能越级放行", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildMinimalCandidatePool({
    statement: "面向合作商准入场景，必须复核材料清单。",
    authorityLevel: "B",
    evidenceIds: ["evidence_ready"],
    sourceRefs: [
      {
        titlePath: ["规则资料", "合作商准入"]
      }
    ],
    knowledgeObjectRefs: [
      {
        objectType: "actor",
        label: "合作商准入团队"
      }
    ]
  });

  const result = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool,
    semanticAdvisories: [
      {
        candidateId: "cand_rule_1",
        suggestedEvidenceStatus: "sufficient_for_review",
        suggestedScopeStatus: "scope_clear",
        reason: "模型判断当前范围和材料已经足够清晰。",
        confidence: 0.91
      }
    ]
  });

  const candidate = result.semanticGrading.gradedCandidates[0];
  assert.equal(candidate.evidenceStatus, "sufficient_for_review");
  assert.equal(candidate.scopeStatus, "scope_clear");
  assert.equal(candidate.reviewLane, "ready_for_pde_review");
  assert.equal(candidate.dpfEligibility, "eligible_after_human_approval");
  assert.equal(candidate.semanticAdvisory.fusion.appliedFieldCount >= 1, true);
  assert.equal(candidate.semanticAdvisory.fusion.influenceScore >= 0.7, true);
});

test("task110 重复 candidateId 的结构化判定建议必须直接报错", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildMinimalCandidatePool();

  await assert.rejects(
    () => frontchainAgent.buildPdeSemanticGrading({
      candidatePool,
      semanticAdvisories: [
        {
          candidateId: "cand_rule_1",
          suggestedScopeStatus: "scope_clear",
          reason: "第一条建议",
          confidence: 0.6
        },
        {
          candidateId: "cand_rule_1",
          suggestedEvidenceStatus: "sufficient_for_review",
          reason: "第二条建议",
          confidence: 0.7
        }
      ]
    }),
    /重复的 candidateId/u
  );
});

test("task110 partially_verified 只能把候选提升到继续补证，不能直接放行", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildMinimalCandidatePool();

  const result = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool,
    governanceResolutionZone: buildMinimalGovernanceResolutionZone({
      evidenceResolution: "partially_verified",
      recommendedPdeAction: "needs_evidence",
      supportingRefs: {
        verifiedFindingRefs: [
          {
            findingId: "finding_1",
            status: "partially_verified",
            summary: "只找到部分公开佐证"
          }
        ],
        unresolvedGapRefs: [],
        confirmedConflictRefs: [],
        falseConflictRefs: [],
        boundaryConflictRefs: [],
        humanDecisionRefs: [],
        externalResearchRefs: []
      }
    })
  });

  const candidate = result.semanticGrading.gradedCandidates[0];
  assert.equal(candidate.governanceResolution.evidenceResolution, "partially_verified");
  assert.equal(candidate.evidenceStatus, "needs_more_evidence");
  assert.equal(candidate.reviewLane, "needs_evidence");
  assert.equal(candidate.recommendedDecision, "collect_more_evidence");
});

test("task110 requiresHumanDecision 不得伪装成边界缺失", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildMinimalCandidatePool({
    evidenceIds: ["evidence_1"],
    authorityLevel: "A"
  });

  const result = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool,
    governanceResolutionZone: buildMinimalGovernanceResolutionZone({
      evidenceResolution: "verified",
      requiresHumanDecision: true,
      supportingRefs: {
        verifiedFindingRefs: [
          {
            findingId: "finding_verified",
            status: "verified",
            summary: "证据已补齐"
          }
        ],
        unresolvedGapRefs: [],
        confirmedConflictRefs: [],
        falseConflictRefs: [],
        boundaryConflictRefs: [],
        humanDecisionRefs: [
          {
            decisionId: "decision_1",
            summary: "仍需人工确认适用范围"
          }
        ],
        externalResearchRefs: []
      }
    })
  });

  const candidate = result.semanticGrading.gradedCandidates[0];
  assert.equal(candidate.scopeStatus, "scope_clear");
  assert.equal(candidate.reviewLane, "ready_for_pde_review");
  assert.equal(candidate.dpfEligibility, "eligible_after_human_approval");
  assert.equal(candidate.recommendedDecision, "hold_for_human_approval");
  assert.equal(result.semanticGrading.boundaryQuestions.length, 0);
  assert.equal(
    result.semanticGrading.humanReviewQueue.some((item) => item.candidateId === candidate.candidateId),
    true
  );
});

test("task110 PDE 分级模块不直接引用运行期主链路径", () => {
  const filePath = path.resolve(__dirname, "../modules/dkb/product/pde-semantic-grading.js");
  const fileContent = fs.readFileSync(filePath, "utf8");

  assert.equal(/modules\/pma\//u.test(fileContent), false);
  assert.equal(/modules\/tr\//u.test(fileContent), false);
  assert.equal(/packs\/school-safety\/request-compiler\.js/u.test(fileContent), false);
});

test("task110 API 可接收结构化判定建议并回传 advisory 追溯", async (t) => {
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/pde/semantic-grading", {
    candidatePool: buildMinimalCandidatePool({
      statement: "必须复核。",
      authorityLevel: "A",
      evidenceIds: ["evidence_ready"],
      sourceRefs: [
        {
          titlePath: ["规则资料"]
        }
      ],
      knowledgeObjectRefs: []
    }),
    semanticAdvisories: [
      {
        candidateId: "cand_rule_1",
        suggestedScopeStatus: "scope_clear",
        reason: "该候选已落在单一审查动作内。",
        confidence: 0.81
      }
    ]
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.semanticGrading.semanticAdvisoryRef.advisoryCount, 1);
  assert.equal(response.body.semanticGrading.gradedCandidates[0].semanticAdvisory.reason, "该候选已落在单一审查动作内。");
  assert.equal(response.body.diagnostics.semanticAdvisoryCount, 1);
});

test("task110 同结构相反极性优先判定为结构冲突", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildCandidatePoolWithCandidates([
    {
      candidateId: "cand_rule_allow",
      candidateType: "rule",
      status: "candidate",
      statement: "面向合作商准入场景，必须复核材料清单。",
      sourceId: "src_policy",
      chunkId: "chunk_1",
      evidenceIds: ["evidence_1"],
      authorityLevel: "A",
      confidenceScore: 0.72,
      reviewPriorityScore: 0.68,
      sourceRefs: [{ titlePath: ["规则资料", "合作商准入"] }],
      knowledgeObjectRefs: [{ objectType: "actor", label: "合作商准入团队" }]
    },
    {
      candidateId: "cand_rule_deny",
      candidateType: "constraint",
      status: "candidate",
      statement: "面向合作商准入场景，不得复核材料清单。",
      sourceId: "src_policy",
      chunkId: "chunk_2",
      evidenceIds: ["evidence_2"],
      authorityLevel: "A",
      confidenceScore: 0.74,
      reviewPriorityScore: 0.7,
      sourceRefs: [{ titlePath: ["规则资料", "合作商准入"] }],
      knowledgeObjectRefs: [{ objectType: "actor", label: "合作商准入团队" }]
    }
  ]);

  const result = await frontchainAgent.buildPdeSemanticGrading({ candidatePool });
  const left = result.semanticGrading.gradedCandidates.find((item) => item.candidateId === "cand_rule_allow");
  const right = result.semanticGrading.gradedCandidates.find((item) => item.candidateId === "cand_rule_deny");

  assert.equal(left.conflictStatus, "contradiction_candidate");
  assert.equal(right.conflictStatus, "contradiction_candidate");
  assert.equal(left.reviewLane, "conflict_review");
  assert.equal(right.reviewLane, "conflict_review");
  assert.equal(left.candidateStructure.actionKey, "复核");
  assert.equal(right.candidateStructure.polarity, "must_not");
  assert.equal(left.candidateStructure.hasExplicitScope, true);
});

test("task110 同动作但明确不同范围时不应直接判成冲突", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildCandidatePoolWithCandidates([
    {
      candidateId: "cand_rule_pre",
      candidateType: "rule",
      status: "candidate",
      statement: "在投标前阶段，必须复核材料清单。",
      sourceId: "src_policy",
      chunkId: "chunk_1",
      evidenceIds: ["evidence_1"],
      authorityLevel: "A",
      confidenceScore: 0.72,
      reviewPriorityScore: 0.68,
      sourceRefs: [{ titlePath: ["规则资料", "投标前"] }]
    },
    {
      candidateId: "cand_rule_post",
      candidateType: "rule",
      status: "candidate",
      statement: "在交付后阶段，必须复核材料清单。",
      sourceId: "src_policy",
      chunkId: "chunk_2",
      evidenceIds: ["evidence_2"],
      authorityLevel: "A",
      confidenceScore: 0.74,
      reviewPriorityScore: 0.7,
      sourceRefs: [{ titlePath: ["规则资料", "交付后"] }]
    }
  ]);

  const result = await frontchainAgent.buildPdeSemanticGrading({ candidatePool });
  const left = result.semanticGrading.gradedCandidates.find((item) => item.candidateId === "cand_rule_pre");
  const right = result.semanticGrading.gradedCandidates.find((item) => item.candidateId === "cand_rule_post");

  assert.equal(left.conflictStatus, "none");
  assert.equal(right.conflictStatus, "none");
  assert.equal(left.scopeStatus, "scope_clear");
  assert.equal(right.scopeStatus, "scope_clear");
});

test("task110 只有动作词而没有明确范围时必须保持 scope_missing", async () => {
  const { frontchainAgent } = createBuildtimeAgents();
  const candidatePool = buildMinimalCandidatePool({
    statement: "必须复核并提交材料清单。",
    authorityLevel: "A",
    evidenceIds: ["evidence_ready"],
    sourceRefs: [
      {
        titlePath: ["规则资料"]
      }
    ],
    knowledgeObjectRefs: []
  });

  const result = await frontchainAgent.buildPdeSemanticGrading({ candidatePool });
  const candidate = result.semanticGrading.gradedCandidates[0];

  assert.equal(candidate.scopeStatus, "scope_missing");
  assert.equal(candidate.reviewLane, "needs_boundary");
  assert.equal(candidate.dpfEligibility, "eligible_after_human_approval");
});
