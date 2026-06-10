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

function createKnowledgeBaseVault(baseDir, options = {}) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-business-kb-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  const tenantId = options.tenantId || "zhuoyi";
  const projectId = options.projectId || "channel_growth";
  const domainId = options.domainId || "industrial_distribution";

  fs.writeFileSync(path.join(vaultDir, "notes", "rules.md"), `---
title: 渠道规则资料
tenantId: ${tenantId}
projectId: ${projectId}
domain: ${domainId}
authorityLevel: A
tags:
  - channel
  - rules
---
# 背景
重点渠道合作商资料必须保留来源和证据摘要。

## 规则候选
应当先确认行业赛道，再整理合作商分层规则。
不得把候选内容直接写入正式 Pack。

## 动作点
需要补充人工复核清单，并确认业务范围。`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "integration.md"), `---
title: 集成交付资料
tenantId: ${tenantId}
projectId: ${projectId}
domain: ${domainId}
authorityLevel: A
tags: [integration]
---
# 集成
需要建立审批流程，并把 CRM 系统里的合作商记录同步到审核平台，最终输出复核清单。`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "constraints.md"), `---
title: 约束资料
tenantId: ${tenantId}
projectId: ${projectId}
domain: ${domainId}
authorityLevel: B
tags: [constraints]
---
# 约束
必须保留 chunk 级追溯。
不能跳过人工复核。`, "utf8");

  if (options.extraDomainId) {
    fs.writeFileSync(path.join(vaultDir, "notes", "foreign.md"), `---
title: 混入资料
tenantId: ${tenantId}
projectId: ${projectId}
domain: ${options.extraDomainId}
authorityLevel: A
tags: [foreign]
---
# 混入
应当按另一条业务线处理该资料。`, "utf8");
  }

  return vaultDir;
}

function createScopeLightVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-business-kb-scope-light-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "rules.md"), `---
title: 安教规则资料
authorityLevel: B
tags:
  - safety
  - rules
---
# 规则
需要保留资料来源。
需要先补证据，再进入正式编译。`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "constraints.md"), `---
title: 安教约束资料
authorityLevel: B
tags: [constraints]
---
# 约束
不得跳过人工复核。
不得直接发布正式 Pack。`, "utf8");

  return vaultDir;
}

function createLifecycleFixture(options = {}) {
  const tenantId = options.tenantId || "zhuoyi";
  const projectId = options.projectId || "channel_growth";
  const domainId = options.domainId || "industrial_distribution";
  const collectionId = options.collectionId || `${projectId}__${domainId}`;
  const sourceSetId = options.sourceSetId || `${collectionId}__fixture`;
  const generatedAt = options.generatedAt || "2026-05-30T00:00:00.000Z";

  const sourceDocument = {
    sourceId: `src_fixture_${domainId}`,
    title: "生命周期资料",
    sourceType: "note",
    authorityLevel: "A",
    sourceAuthorityScore: 0.93,
    sourceAuthorityBand: "high",
    sourceAuthorityTier: "tier_1_authoritative",
    relativePath: "notes/lifecycle.md",
    originPath: `/fixtures/${domainId}/lifecycle.md`,
    tags: ["lifecycle"],
    checksum: `checksum_${domainId}`,
    rawText: "生命周期测试资料。",
    frontmatter: {
      tenantId,
      projectId,
      domain: domainId,
      collectionId,
      sourceSetId
    }
  };

  function createCandidate(candidateId, statement, extra = {}) {
    const chunkId = extra.chunkId || `chk_${candidateId}`;
    return {
      candidateId,
      statement,
      sourceId: sourceDocument.sourceId,
      chunkId,
      sourceType: "note",
      sourceAuthorityScore: 0.93,
      sourceAuthorityTier: "tier_1_authoritative",
      trustLevel: "medium",
      confidenceScore: 0.66,
      confidenceBand: "medium",
      reviewPriorityScore: 0.52,
      reviewPriorityBand: "medium",
      knowledgeObjectRefs: [],
      evidenceIds: [`ev_${candidateId}`],
      reasons: ["lifecycle fixture"],
      sourceRefs: [
        {
          sourceId: sourceDocument.sourceId,
          chunkId,
          originPath: sourceDocument.originPath,
          relativePath: sourceDocument.relativePath,
          titlePath: ["生命周期"],
          authorityLevel: "A",
          sourceAuthorityScore: 0.93,
          sourceAuthorityBand: "high",
          sourceAuthorityTier: "tier_1_authoritative",
          sourceRegistryRef: {
            registryEntryId: `src_reg_${candidateId}`,
            originRef: sourceDocument.originPath,
            versionKey: `v_${candidateId}`
          }
        }
      ],
      ...extra
    };
  }

  return {
    generatedAt,
    sourceOptions: {
      tenantId,
      projectId,
      domainId,
      collectionId,
      sourceSetId
    },
    sourceDocuments: [sourceDocument],
    candidatePool: {
      schemaVersion: "dkb_source_candidate_pool_v1",
      sourceSummary: {
        projectId
      },
      sourceDocuments: [sourceDocument],
      chunks: [{ chunkId: "chk_fixture_root" }],
      candidateEvidenceRefs: [{ evidenceId: "ev_fixture_root" }],
      reviewRequiredItems: [{ candidateId: "cand_review" }],
      reviewSelectionSummary: {
        totalCandidateCount: 3,
        skippedCandidateCount: 0,
        selectedCandidateCount: 3
      },
      knowledgeObjectCollections: {
        policy: [
          {
            objectId: "obj_policy_fixture",
            objectType: "policy",
            label: "生命周期策略"
          }
        ]
      },
      candidateFacts: [],
      candidateRules: [
        createCandidate("cand_review", "需要补证据后再进入正式编译。"),
        createCandidate("cand_verified", "证据核定后进入下一阶段审批。"),
        createCandidate("cand_rejected", "演示材料不得进入正式 Pack。")
      ],
      candidateActionPoints: [],
      candidateConstraints: []
    },
    semanticGrading: {
      schemaVersion: "pde_semantic_grading_v1",
      gradedCandidates: [
        createCandidate("cand_review", "需要补证据后再进入正式编译。", {
          candidateType: "rule",
          pdeClass: "business_rule_candidate",
          ruleStrength: "conditional_rule_candidate",
          evidenceStatus: "needs_more_evidence",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "needs_evidence",
          dpfEligibility: "not_eligible",
          recommendedDecision: "request_evidence_review"
        }),
        createCandidate("cand_verified", "证据核定后进入下一阶段审批。", {
          candidateType: "rule",
          pdeClass: "business_rule_candidate",
          ruleStrength: "conditional_rule_candidate",
          evidenceStatus: "supported",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "not_eligible",
          recommendedDecision: "continue_review"
        }),
        createCandidate("cand_rejected", "演示材料不得进入正式 Pack。", {
          candidateType: "rule",
          pdeClass: "reject_for_pack",
          ruleStrength: "hard_block",
          evidenceStatus: "supported",
          scopeStatus: "scope_clear",
          conflictStatus: "none",
          reviewLane: "reject_from_pack",
          dpfEligibility: "rejected",
          recommendedDecision: "reject_for_pack"
        })
      ],
      humanReviewQueue: [],
      humanReviewQueueSummary: {
        totalCandidateCount: 3,
        skippedCandidateCount: 0
      }
    }
  };
}

function findKnowledgeEntryByCandidateId(knowledgeBase, candidateId) {
  return Object.values(knowledgeBase.knowledgeCollections || {})
    .flatMap((entries) => Array.isArray(entries) ? entries : [])
    .find((entry) => entry.candidateId === candidateId);
}

function findEntryGovernanceItemByCandidateId(knowledgeBase, candidateId) {
  return (knowledgeBase.entryGovernanceLoop?.entryQueue || [])
    .find((entry) => entry.candidateId === candidateId);
}

function assertKnowledgeLifecycle(entry, expected) {
  assert.ok(entry);
  assert.ok(entry.knowledgeLifecycle);
  assert.equal(entry.knowledgeLifecycle.schemaVersion, "tad_os_dkb_knowledge_lifecycle_v1");
  assert.equal(entry.knowledgeLifecycle.state, expected.state);
  assert.equal(entry.knowledgeLifecycle.isCurrent, true);
  assert.equal(entry.knowledgeLifecycle.firstSeenAt, expected.generatedAt);
  assert.equal(entry.knowledgeLifecycle.lastSeenAt, expected.generatedAt);
  assert.deepEqual(entry.knowledgeLifecycle.adoptionReadiness.blockedBy, expected.blockedBy);
  assert.equal(entry.knowledgeLifecycle.adoptionReadiness.eligibleForPde, expected.eligibleForPde);
  assert.equal(entry.knowledgeLifecycle.adoptionReadiness.eligibleForDpf, expected.eligibleForDpf);
  assert.equal(entry.knowledgeLifecycle.sourceVersionRefs.length, 1);
  assert.equal(entry.knowledgeLifecycle.sourceVersionRefs[0].sourceId, entry.sourceId);
  assert.equal(entry.knowledgeLifecycle.sourceVersionRefs[0].chunkId, entry.chunkId);
}

function rewriteCandidateVersion(candidate, overrides = {}) {
  if (!candidate) {
    return;
  }
  if (overrides.sourceId) {
    candidate.sourceId = overrides.sourceId;
  }
  if (overrides.chunkId) {
    candidate.chunkId = overrides.chunkId;
  }
  if (Array.isArray(candidate.sourceRefs) && candidate.sourceRefs[0]) {
    if (overrides.sourceId) {
      candidate.sourceRefs[0].sourceId = overrides.sourceId;
    }
    if (overrides.chunkId) {
      candidate.sourceRefs[0].chunkId = overrides.chunkId;
    }
    if (overrides.originRef) {
      candidate.sourceRefs[0].originPath = overrides.originRef;
    }
    if (candidate.sourceRefs[0].sourceRegistryRef) {
      if (overrides.originRef) {
        candidate.sourceRefs[0].sourceRegistryRef.originRef = overrides.originRef;
      }
      if (overrides.versionKey) {
        candidate.sourceRefs[0].sourceRegistryRef.versionKey = overrides.versionKey;
      }
      if (overrides.registryEntryId) {
        candidate.sourceRefs[0].sourceRegistryRef.registryEntryId = overrides.registryEntryId;
      }
    }
  }
}

function rewriteFixtureCandidateVersion(fixture, candidateId, overrides = {}) {
  const candidateGroups = [
    fixture.candidatePool.candidateFacts,
    fixture.candidatePool.candidateRules,
    fixture.candidatePool.candidateActionPoints,
    fixture.candidatePool.candidateConstraints,
    fixture.semanticGrading.gradedCandidates
  ];

  for (const group of candidateGroups) {
    for (const candidate of group || []) {
      if (candidate.candidateId === candidateId) {
        rewriteCandidateVersion(candidate, overrides);
      }
    }
  }
}

function removeFixtureCandidate(fixture, candidateId) {
  fixture.candidatePool.candidateFacts = (fixture.candidatePool.candidateFacts || [])
    .filter((candidate) => candidate.candidateId !== candidateId);
  fixture.candidatePool.candidateRules = (fixture.candidatePool.candidateRules || [])
    .filter((candidate) => candidate.candidateId !== candidateId);
  fixture.candidatePool.candidateActionPoints = (fixture.candidatePool.candidateActionPoints || [])
    .filter((candidate) => candidate.candidateId !== candidateId);
  fixture.candidatePool.candidateConstraints = (fixture.candidatePool.candidateConstraints || [])
    .filter((candidate) => candidate.candidateId !== candidateId);
  fixture.candidatePool.reviewRequiredItems = (fixture.candidatePool.reviewRequiredItems || [])
    .filter((item) => item.candidateId !== candidateId);
  fixture.semanticGrading.gradedCandidates = (fixture.semanticGrading.gradedCandidates || [])
    .filter((candidate) => candidate.candidateId !== candidateId);
}

function createSingleStatementVault(baseDir, options = {}) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-business-kb-single-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });
  const statement = options.statement || "合作资料必须保留来源编号。";

  fs.writeFileSync(path.join(vaultDir, "notes", "single.md"), `---
title: 单条资料
tenantId: ${options.tenantId || "zhuoyi"}
projectId: ${options.projectId || "single_project"}
domain: ${options.domainId || "single_domain"}
authorityLevel: ${options.authorityLevel || "A"}
tags: [single]
---
# 规则
${statement}`, "utf8");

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

test("task114 可以把候选池整理成通用业务知识库", async () => {
  const { dkbAgent: agent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const result = await agent.buildDkbBusinessKnowledgeBase({
    sourceRoot: vaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution",
      collectionId: "zhuoyi_channel_docs"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });

  assert.equal(result.knowledgeBase.schemaVersion, "tad_os_dkb_business_knowledge_base_v1");
  assert.equal(result.knowledgeScope.tenantId, "zhuoyi");
  assert.equal(result.knowledgeScope.projectId, "channel_growth");
  assert.equal(result.knowledgeScope.domainId, "industrial_distribution");
  assert.equal(result.knowledgeScope.collectionId, "zhuoyi_channel_docs");
  assert.equal(result.isolationBoundary.isolated, true);
  assert.ok(result.knowledgeCollectionsSummary.rules > 0);
  assert.ok(
    result.knowledgeCollectionsSummary.rules
    + result.knowledgeCollectionsSummary.actionObligations
    + result.knowledgeCollectionsSummary.constraints
    > 0
  );
  assert.equal(result.knowledgeBase.trustSnapshot.trustState, "needs_evidence");
  assert.equal(result.knowledgeBase.trustSnapshot.canProceed, false);
  assert.equal(result.knowledgeBase.trustSnapshot.nextStage, "dkb_evidence_resolution");
  assert.equal(result.knowledgeBase.safetyBoundary.canAffectPack, false);
  assert.equal(result.knowledgeBase.knowledgePipeline.prdBridge.readyForPrdDraft, true);
  assert.equal(result.knowledgeBase.ingestionSchedulingProfile.schemaVersion, "tad_os_dkb_ingestion_scheduling_profile_v1");
  assert.ok(["small", "medium", "large", "xlarge"].includes(result.knowledgeBase.ingestionSchedulingProfile.intakeScale));
  assert.ok(["full_pass", "batched_windowing", "segmented_windowing"].includes(result.knowledgeBase.ingestionSchedulingProfile.batchStrategy));
  assert.ok(["full_weighted_review", "weighted_queue_plus_sampled_review", "weighted_queue_first"].includes(result.knowledgeBase.ingestionSchedulingProfile.reviewStrategy));
  assert.equal(typeof result.knowledgeBase.ingestionSchedulingProfile.recommendedBatchSize, "number");
  assert.equal(typeof result.knowledgeBase.ingestionSchedulingProfile.recommendedParallelSlots, "number");
  assert.equal(typeof result.knowledgeBase.ingestionSchedulingProfile.queuePressureScore, "number");
  assert.equal(typeof result.knowledgeBase.sourceCatalog.authorityScoreSummary.avg, "number");
  assert.ok(result.knowledgeBase.reviewSelectionSummary.selectedCandidateCount > 0);
  assert.ok(result.knowledgeBase.governanceQueue.weightedReviewUniverseCount >= result.knowledgeBase.governanceQueue.reviewRequiredCount);
  assert.equal(typeof result.knowledgeBase.knowledgeCollections.rules[0].confidenceScore, "number");
  assert.equal(
    result.knowledgeBase.knowledgeCollections.rules[0].knowledgeLifecycle.schemaVersion,
    "tad_os_dkb_knowledge_lifecycle_v1"
  );
  assert.equal(result.knowledgeBase.knowledgeCollections.rules[0].knowledgeLifecycle.state, "candidate");
  assert.equal(
    result.knowledgeBase.knowledgeCollections.rules[0].knowledgeLifecycle.adoptionReadiness.eligibleForDpf,
    false
  );
  assert.equal(
    result.knowledgeBase.knowledgeCollections.rules[0].knowledgeLifecycle.sourceVersionRefs.length > 0,
    true
  );
  assert.ok(result.knowledgeBase.knowledgeObjectSummary.totalObjects > 0);
  assert.ok((result.knowledgeBase.knowledgeObjectCollections.process || []).length > 0);
  assert.ok((result.knowledgeBase.knowledgeObjectCollections.system || []).length > 0);
  assert.ok((result.knowledgeBase.knowledgeObjectCollections.artifact || []).length > 0);
  assert.equal(result.knowledgeBase.knowledgeCollections.rules[0].knowledgeObjectRefs instanceof Array, true);
  assert.ok(result.knowledgeBase.knowledgeCollections.rules[0].candidateStructure);
  assert.equal(typeof result.knowledgeBase.knowledgeCollections.rules[0].candidateStructure.hasStructuredBoundary, "boolean");
  assert.equal(
    result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.schemaVersion,
    "tad_os_dkb_entry_profile_v1"
  );
  assert.equal(result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.knowledgeType, "rules");
  assert.equal(result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.candidateType, "rule");
  assert.equal(result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.expressionKind, "human_language");
  assert.equal(result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.trustState, "unverified");
  assert.equal(result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.certificationState, "uncertified");
  assert.ok(["high", "medium", "low"].includes(result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.evidenceWeightBand));
  assert.ok(["force_review", "weighted_review", "sampled_review"].includes(result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.reviewRoutingHint));
  assert.ok(
    result.knowledgeBase.entryModelContract.adoptionReadinessStates.includes(
      result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.adoptionReadinessState
    )
  );
  assert.ok(
    result.knowledgeBase.entryModelContract.authorityTiers.includes(
      result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.sourceAuthorityTier
    )
  );
  assert.ok(
    result.knowledgeBase.entryModelContract.scoreBands.includes(
      result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.confidenceBand
    )
  );
  assert.ok(
    result.knowledgeBase.entryModelContract.reviewRoutingHints.includes(
      result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.reviewRoutingHint
    )
  );
  assert.equal(typeof result.knowledgeBase.knowledgeCollections.rules[0].sourceEvidenceProfile.evidenceWeightScore, "number");
  assert.ok(Array.isArray(result.knowledgeBase.knowledgeCollections.rules[0].sourceEvidenceProfile.sourceAuthoritySignals));
  assert.ok(result.knowledgeBase.knowledgeCollections.rules[0].entryProfile.consumerScopes.includes("human_readable"));
  assert.equal(result.knowledgeBase.entryModelContract.schemaVersion, "tad_os_dkb_entry_model_v1");
  assert.equal(result.knowledgeBase.entryModelSummary.totalEntryCount > 0, true);
  assert.equal(result.knowledgeBase.entryModelSummary.expressionKindDistribution.human_language > 0, true);
  assert.equal(result.knowledgeBase.entryGovernanceLoop.schemaVersion, "tad_os_dkb_entry_governance_loop_v1");
  assert.equal(
    result.knowledgeBase.entryGovernanceLoop.summary.totalEntryCount,
    Object.values(result.knowledgeBase.knowledgeCollections).reduce((count, items) => count + items.length, 0)
  );
  assert.equal(result.knowledgeBase.diagnostics.entryGovernanceActiveCount > 0, true);
  assert.equal(
    result.knowledgeBase.diagnostics.ingestionSchedulingIntakeScale,
    result.knowledgeBase.ingestionSchedulingProfile.intakeScale
  );
  assert.equal(
    result.knowledgeBase.diagnostics.ingestionSchedulingReviewStrategy,
    result.knowledgeBase.ingestionSchedulingProfile.reviewStrategy
  );
  assert.equal(
    result.knowledgeBase.knowledgeLifecycleSummary.totalKnowledgeEntries,
    Object.values(result.knowledgeBase.knowledgeCollections).reduce((count, items) => count + items.length, 0)
  );
  assert.equal(result.knowledgeBase.knowledgeLifecycleSummary.reviewRequiredCount > 0, true);
  assert.equal(result.knowledgeBase.knowledgeLifecycleSummary.rejectedCount > 0, true);
  assert.equal(result.knowledgeBase.sourceCatalog.sourceDocuments[0].declaredTenantId, "zhuoyi");
  assert.equal(result.knowledgeBase.sourceCatalog.sourceDocuments[0].declaredProjectId, "channel_growth");
  assert.equal(result.knowledgeBase.sourceCatalog.sourceDocuments[0].declaredDomain, "industrial_distribution");
});

test("task114 knowledgeLifecycle 与 knowledgeLifecycleSummary 必须严格映射状态并在治理补证后提升 verified_candidate", async () => {
  const { dkbAgent } = createBuildtimeAgents();
  const fixture = createLifecycleFixture();
  const result = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: fixture.candidatePool,
    semanticGrading: fixture.semanticGrading,
    sourceDocuments: fixture.sourceDocuments,
    sourceOptions: fixture.sourceOptions,
    batchId: "dkb_lifecycle_fixture_batch",
    generatedAt: fixture.generatedAt
  });

  const reviewEntry = findKnowledgeEntryByCandidateId(result.knowledgeBase, "cand_review");
  const candidateEntry = findKnowledgeEntryByCandidateId(result.knowledgeBase, "cand_verified");
  const rejectedEntry = findKnowledgeEntryByCandidateId(result.knowledgeBase, "cand_rejected");
  const generatedAt = result.knowledgeBase.generatedAt;

  assertKnowledgeLifecycle(reviewEntry, {
    state: "review_required",
    blockedBy: ["needs_evidence"],
    eligibleForPde: false,
    eligibleForDpf: false,
    generatedAt
  });
  assertKnowledgeLifecycle(candidateEntry, {
    state: "candidate",
    blockedBy: [],
    eligibleForPde: true,
    eligibleForDpf: false,
    generatedAt
  });
  assertKnowledgeLifecycle(rejectedEntry, {
    state: "rejected",
    blockedBy: ["rejected"],
    eligibleForPde: false,
    eligibleForDpf: false,
    generatedAt
  });

  assert.deepEqual(result.knowledgeLifecycleSummary, {
    totalKnowledgeEntries: 3,
    currentEntryCount: 3,
    candidateCount: 1,
    reviewRequiredCount: 1,
    verifiedCandidateCount: 0,
    compiledCandidateCount: 0,
    rejectedCount: 1,
    supersededCount: 0
  });
  assert.deepEqual(result.knowledgeBase.knowledgeLifecycleSummary, result.knowledgeLifecycleSummary);
  assert.deepEqual(result.knowledgeBase.entryModelSummary, {
    totalEntryCount: 3,
    knowledgeTypeDistribution: {
      rules: 2,
      rejected: 1
    },
    candidateTypeDistribution: {
      rule: 3
    },
    expressionKindDistribution: {
      human_language: 3
    },
    trustStateDistribution: {
      pending_verification: 1,
      unverified: 1,
      untrusted: 1
    },
    certificationStateDistribution: {
      pending_certification: 1,
      uncertified: 1,
      not_trustworthy: 1
    },
    lifecycleStateDistribution: {
      review_required: 1,
      candidate: 1,
      rejected: 1
    },
    adoptionReadinessDistribution: {
      evidence_resolution_required: 1,
      ready_for_pde: 1,
      trace_only: 1
    },
    adoptionStrategyDistribution: {
      hold_for_evidence: 1,
      prefer_pde_review: 1,
      trace_only: 1
    },
    registryPresenceDistribution: {
      active: 3
    },
    sourceAuthorityTierDistribution: {
      tier_1_authoritative: 3
    },
    sourceAuthorityBandDistribution: {},
    confidenceBandDistribution: {
      medium: 3
    },
    reviewPriorityBandDistribution: {
      medium: 3
    },
    evidenceWeightBandDistribution: {},
    reviewRoutingHintDistribution: {},
    maturityBandDistribution: {
      medium: 2,
      high: 1
    },
    promotionClassDistribution: {
      blocked: 1,
      candidate_only: 1,
      rejected: 1
    },
    nextStageHintDistribution: {
      evidence_resolution: 1,
      pde_review: 1,
      rejected_trace: 1
    },
    autonomousSuitabilityDistribution: {
      agent_resolution_candidate: 1,
      autonomous_ready: 1,
      trace_only: 1
    },
    consumerScopeDistribution: {
      trace_only: 3,
      human_readable: 3,
      agent_reasoning: 2
    }
  });
  assert.deepEqual(result.knowledgeBase.entryGovernanceLoop.summary, {
    totalEntryCount: 3,
    activeEntryCount: 1,
    readyEntryCount: 1,
    blockedEntryCount: 1,
    autonomousEntryCount: 0,
    preparatoryHumanEntryCount: 0,
    humanOnlyEntryCount: 0,
    taskLinkedEntryCount: 0,
    maturityBandDistribution: {
      medium: 2,
      high: 1
    },
    promotionClassDistribution: {
      blocked: 1,
      candidate_only: 1,
      rejected: 1
    },
    autonomousSuitabilityDistribution: {
      agent_resolution_candidate: 1,
      autonomous_ready: 1,
      trace_only: 1
    },
    taskTypeDistribution: {},
    taskStateDistribution: {},
    taskNextActionOwnerDistribution: {},
    taskQueueSourceDistribution: {},
    stageDistribution: {
      evidence_resolution: 1,
      ready_for_pde: 1,
      rejected: 1
    }
  });
  const reviewLoopItem = findEntryGovernanceItemByCandidateId(result.knowledgeBase, "cand_review");
  assert.deepEqual({
    entryId: reviewEntry.knowledgeId,
    candidateId: reviewLoopItem.candidateId,
    knowledgeType: reviewLoopItem.knowledgeType,
    expressionKind: reviewLoopItem.expressionKind,
    trustState: reviewLoopItem.trustState,
    lifecycleState: reviewLoopItem.lifecycleState,
    adoptionReadinessState: reviewLoopItem.adoptionReadinessState,
    adoptionStrategyState: reviewLoopItem.adoptionStrategyState,
    registryPresenceStatus: reviewLoopItem.registryPresenceStatus,
    currentStage: reviewLoopItem.currentStage,
    loopState: reviewLoopItem.loopState,
    nextAction: reviewLoopItem.nextAction,
    nextActionOwner: reviewLoopItem.nextActionOwner,
    eligibleForAutonomousLoop: reviewLoopItem.eligibleForAutonomousLoop,
    needsHumanAfterAutomation: reviewLoopItem.needsHumanAfterAutomation,
    queueKinds: reviewLoopItem.queueKinds,
    consumerScopes: reviewLoopItem.consumerScopes,
    requiresHumanDecision: reviewLoopItem.requiresHumanDecision,
    projectionSource: reviewLoopItem.projectionSource,
    projectionVersion: reviewLoopItem.projectionVersion,
    taskQueueCount: reviewLoopItem.taskQueueCount,
    queueItemRefs: reviewLoopItem.queueItemRefs,
    taskRefs: reviewLoopItem.taskRefs,
    taskRefCount: reviewLoopItem.taskRefCount,
    sampleTaskRefs: reviewLoopItem.sampleTaskRefs,
    taskTypeDistribution: reviewLoopItem.taskTypeDistribution,
    taskStateDistribution: reviewLoopItem.taskStateDistribution,
    taskNextActionOwnerDistribution: reviewLoopItem.taskNextActionOwnerDistribution,
    taskQueueSourceDistribution: reviewLoopItem.taskQueueSourceDistribution
  }, {
    entryId: reviewEntry.knowledgeId,
    candidateId: "cand_review",
    knowledgeType: "rules",
    expressionKind: "human_language",
    trustState: "pending_verification",
    lifecycleState: "review_required",
    adoptionReadinessState: "evidence_resolution_required",
    adoptionStrategyState: "hold_for_evidence",
    registryPresenceStatus: "active",
    currentStage: "evidence_resolution",
    loopState: "active",
    nextAction: "resolve_evidence",
    nextActionOwner: "queued_for_governance",
    eligibleForAutonomousLoop: false,
    needsHumanAfterAutomation: false,
    queueKinds: [],
    consumerScopes: ["trace_only", "human_readable", "agent_reasoning"],
    requiresHumanDecision: false,
    projectionSource: "entry_state_projection",
    projectionVersion: "task_projected_entry_governance_loop_v1",
    taskQueueCount: 0,
    queueItemRefs: [],
    taskRefs: [],
    taskRefCount: 0,
    sampleTaskRefs: [],
    taskTypeDistribution: {},
    taskStateDistribution: {},
    taskNextActionOwnerDistribution: {},
    taskQueueSourceDistribution: {}
  });
  assert.equal(typeof reviewLoopItem.maturityScore, "number");
  assert.equal(reviewLoopItem.maturityBand, "medium");
  assert.equal(reviewLoopItem.promotionClass, "blocked");
  assert.equal(reviewLoopItem.nextStageHint, "evidence_resolution");
  assert.equal(reviewLoopItem.autonomousSuitability, "agent_resolution_candidate");

  const candidateLoopItem = findEntryGovernanceItemByCandidateId(result.knowledgeBase, "cand_verified");
  assert.deepEqual({
    entryId: candidateEntry.knowledgeId,
    candidateId: candidateLoopItem.candidateId,
    knowledgeType: candidateLoopItem.knowledgeType,
    expressionKind: candidateLoopItem.expressionKind,
    trustState: candidateLoopItem.trustState,
    lifecycleState: candidateLoopItem.lifecycleState,
    adoptionReadinessState: candidateLoopItem.adoptionReadinessState,
    adoptionStrategyState: candidateLoopItem.adoptionStrategyState,
    registryPresenceStatus: candidateLoopItem.registryPresenceStatus,
    currentStage: candidateLoopItem.currentStage,
    loopState: candidateLoopItem.loopState,
    nextAction: candidateLoopItem.nextAction,
    nextActionOwner: candidateLoopItem.nextActionOwner,
    eligibleForAutonomousLoop: candidateLoopItem.eligibleForAutonomousLoop,
    needsHumanAfterAutomation: candidateLoopItem.needsHumanAfterAutomation,
    queueKinds: candidateLoopItem.queueKinds,
    consumerScopes: candidateLoopItem.consumerScopes,
    requiresHumanDecision: candidateLoopItem.requiresHumanDecision,
    projectionSource: candidateLoopItem.projectionSource,
    projectionVersion: candidateLoopItem.projectionVersion,
    taskQueueCount: candidateLoopItem.taskQueueCount,
    queueItemRefs: candidateLoopItem.queueItemRefs,
    taskRefs: candidateLoopItem.taskRefs,
    taskRefCount: candidateLoopItem.taskRefCount,
    sampleTaskRefs: candidateLoopItem.sampleTaskRefs,
    taskTypeDistribution: candidateLoopItem.taskTypeDistribution,
    taskStateDistribution: candidateLoopItem.taskStateDistribution,
    taskNextActionOwnerDistribution: candidateLoopItem.taskNextActionOwnerDistribution,
    taskQueueSourceDistribution: candidateLoopItem.taskQueueSourceDistribution
  }, {
    entryId: candidateEntry.knowledgeId,
    candidateId: "cand_verified",
    knowledgeType: "rules",
    expressionKind: "human_language",
    trustState: "unverified",
    lifecycleState: "candidate",
    adoptionReadinessState: "ready_for_pde",
    adoptionStrategyState: "prefer_pde_review",
    registryPresenceStatus: "active",
    currentStage: "ready_for_pde",
    loopState: "ready",
    nextAction: "advance_to_pde",
    nextActionOwner: "ready_for_pde",
    eligibleForAutonomousLoop: false,
    needsHumanAfterAutomation: false,
    queueKinds: [],
    consumerScopes: ["trace_only", "human_readable", "agent_reasoning"],
    requiresHumanDecision: false,
    projectionSource: "entry_state_projection",
    projectionVersion: "task_projected_entry_governance_loop_v1",
    taskQueueCount: 0,
    queueItemRefs: [],
    taskRefs: [],
    taskRefCount: 0,
    sampleTaskRefs: [],
    taskTypeDistribution: {},
    taskStateDistribution: {},
    taskNextActionOwnerDistribution: {},
    taskQueueSourceDistribution: {}
  });
  assert.equal(typeof candidateLoopItem.maturityScore, "number");
  assert.equal(candidateLoopItem.maturityBand, "high");
  assert.equal(candidateLoopItem.promotionClass, "candidate_only");
  assert.equal(candidateLoopItem.nextStageHint, "pde_review");
  assert.equal(candidateLoopItem.autonomousSuitability, "autonomous_ready");

  const rejectedLoopItem = findEntryGovernanceItemByCandidateId(result.knowledgeBase, "cand_rejected");
  assert.deepEqual({
    entryId: rejectedEntry.knowledgeId,
    candidateId: rejectedLoopItem.candidateId,
    knowledgeType: rejectedLoopItem.knowledgeType,
    expressionKind: rejectedLoopItem.expressionKind,
    trustState: rejectedLoopItem.trustState,
    lifecycleState: rejectedLoopItem.lifecycleState,
    adoptionReadinessState: rejectedLoopItem.adoptionReadinessState,
    adoptionStrategyState: rejectedLoopItem.adoptionStrategyState,
    registryPresenceStatus: rejectedLoopItem.registryPresenceStatus,
    currentStage: rejectedLoopItem.currentStage,
    loopState: rejectedLoopItem.loopState,
    nextAction: rejectedLoopItem.nextAction,
    nextActionOwner: rejectedLoopItem.nextActionOwner,
    eligibleForAutonomousLoop: rejectedLoopItem.eligibleForAutonomousLoop,
    needsHumanAfterAutomation: rejectedLoopItem.needsHumanAfterAutomation,
    queueKinds: rejectedLoopItem.queueKinds,
    consumerScopes: rejectedLoopItem.consumerScopes,
    requiresHumanDecision: rejectedLoopItem.requiresHumanDecision,
    projectionSource: rejectedLoopItem.projectionSource,
    projectionVersion: rejectedLoopItem.projectionVersion,
    taskQueueCount: rejectedLoopItem.taskQueueCount,
    queueItemRefs: rejectedLoopItem.queueItemRefs,
    taskRefs: rejectedLoopItem.taskRefs,
    taskRefCount: rejectedLoopItem.taskRefCount,
    sampleTaskRefs: rejectedLoopItem.sampleTaskRefs,
    taskTypeDistribution: rejectedLoopItem.taskTypeDistribution,
    taskStateDistribution: rejectedLoopItem.taskStateDistribution,
    taskNextActionOwnerDistribution: rejectedLoopItem.taskNextActionOwnerDistribution,
    taskQueueSourceDistribution: rejectedLoopItem.taskQueueSourceDistribution
  }, {
    entryId: rejectedEntry.knowledgeId,
    candidateId: "cand_rejected",
    knowledgeType: "rejected",
    expressionKind: "human_language",
    trustState: "untrusted",
    lifecycleState: "rejected",
    adoptionReadinessState: "trace_only",
    adoptionStrategyState: "trace_only",
    registryPresenceStatus: "active",
    currentStage: "rejected",
    loopState: "blocked",
    nextAction: "retain_for_trace_only",
    nextActionOwner: "blocked",
    eligibleForAutonomousLoop: false,
    needsHumanAfterAutomation: false,
    queueKinds: [],
    consumerScopes: ["trace_only", "human_readable"],
    requiresHumanDecision: false,
    projectionSource: "entry_state_projection",
    projectionVersion: "task_projected_entry_governance_loop_v1",
    taskQueueCount: 0,
    queueItemRefs: [],
    taskRefs: [],
    taskRefCount: 0,
    sampleTaskRefs: [],
    taskTypeDistribution: {},
    taskStateDistribution: {},
    taskNextActionOwnerDistribution: {},
    taskQueueSourceDistribution: {}
  });
  assert.equal(typeof rejectedLoopItem.maturityScore, "number");
  assert.equal(rejectedLoopItem.promotionClass, "rejected");
  assert.equal(rejectedLoopItem.nextStageHint, "rejected_trace");
  assert.equal(rejectedLoopItem.autonomousSuitability, "trace_only");
  assert.equal(result.knowledgeBase.knowledgeLifecycleRegistryView.schemaVersion, "tad_os_dkb_knowledge_lifecycle_registry_view_v1");
  assert.equal(result.knowledgeBase.knowledgeLifecycleRegistryView.activeEntries.length, 3);

  const resolved = await dkbAgent.buildDkbGovernanceResolutionZone({
    knowledgeBase: result.knowledgeBase,
    evidenceResolution: {
      verified_findings: [
        {
          finding_id: "finding_verified_candidate",
          candidate_id: "cand_verified",
          status: "verified",
          summary: "治理补证后已确认。"
        }
      ]
    }
  });

  const verifiedEntry = findKnowledgeEntryByCandidateId(resolved.knowledgeBase, "cand_verified");
  assertKnowledgeLifecycle(verifiedEntry, {
    state: "verified_candidate",
    blockedBy: [],
    eligibleForPde: true,
    eligibleForDpf: false,
    generatedAt
  });
  assert.deepEqual(resolved.knowledgeBase.knowledgeLifecycleSummary, {
    totalKnowledgeEntries: 3,
    currentEntryCount: 3,
    candidateCount: 0,
    reviewRequiredCount: 1,
    verifiedCandidateCount: 1,
    compiledCandidateCount: 0,
    rejectedCount: 1,
    supersededCount: 0
  });
  assert.deepEqual(resolved.knowledgeBase.entryModelSummary, {
    totalEntryCount: 3,
    knowledgeTypeDistribution: {
      rules: 2,
      rejected: 1
    },
    candidateTypeDistribution: {
      rule: 3
    },
    expressionKindDistribution: {
      human_language: 3
    },
    trustStateDistribution: {
      pending_verification: 1,
      verified: 1,
      untrusted: 1
    },
    certificationStateDistribution: {
      pending_certification: 1,
      certified: 1,
      not_trustworthy: 1
    },
    lifecycleStateDistribution: {
      review_required: 1,
      verified_candidate: 1,
      rejected: 1
    },
    adoptionReadinessDistribution: {
      evidence_resolution_required: 1,
      ready_for_pde: 1,
      trace_only: 1
    },
    adoptionStrategyDistribution: {
      hold_for_evidence: 1,
      prefer_pde_review: 1,
      trace_only: 1
    },
    registryPresenceDistribution: {
      active: 3
    },
    sourceAuthorityTierDistribution: {
      tier_1_authoritative: 3
    },
    sourceAuthorityBandDistribution: {},
    confidenceBandDistribution: {
      medium: 3
    },
    reviewPriorityBandDistribution: {
      medium: 3
    },
    evidenceWeightBandDistribution: {},
    reviewRoutingHintDistribution: {},
    maturityBandDistribution: {
      medium: 2,
      high: 1
    },
    promotionClassDistribution: {
      blocked: 1,
      verified_ready: 1,
      rejected: 1
    },
    nextStageHintDistribution: {
      evidence_resolution: 1,
      pde_review: 1,
      rejected_trace: 1
    },
    autonomousSuitabilityDistribution: {
      agent_resolution_candidate: 1,
      autonomous_ready: 1,
      trace_only: 1
    },
    consumerScopeDistribution: {
      trace_only: 3,
      human_readable: 3,
      agent_reasoning: 2
    }
  });
  assert.deepEqual(resolved.knowledgeBase.entryGovernanceLoop.summary, {
    totalEntryCount: 3,
    activeEntryCount: 1,
    readyEntryCount: 1,
    blockedEntryCount: 1,
    autonomousEntryCount: 0,
    preparatoryHumanEntryCount: 0,
    humanOnlyEntryCount: 0,
    taskLinkedEntryCount: 0,
    maturityBandDistribution: {
      medium: 2,
      high: 1
    },
    promotionClassDistribution: {
      blocked: 1,
      verified_ready: 1,
      rejected: 1
    },
    autonomousSuitabilityDistribution: {
      agent_resolution_candidate: 1,
      autonomous_ready: 1,
      trace_only: 1
    },
    taskTypeDistribution: {},
    taskStateDistribution: {},
    taskNextActionOwnerDistribution: {},
    taskQueueSourceDistribution: {},
    stageDistribution: {
      evidence_resolution: 1,
      ready_for_pde: 1,
      rejected: 1
    }
  });
  const resolvedVerifiedLoopItem = findEntryGovernanceItemByCandidateId(resolved.knowledgeBase, "cand_verified");
  assert.deepEqual({
    entryId: verifiedEntry.knowledgeId,
    candidateId: resolvedVerifiedLoopItem.candidateId,
    knowledgeType: resolvedVerifiedLoopItem.knowledgeType,
    expressionKind: resolvedVerifiedLoopItem.expressionKind,
    trustState: resolvedVerifiedLoopItem.trustState,
    lifecycleState: resolvedVerifiedLoopItem.lifecycleState,
    adoptionReadinessState: resolvedVerifiedLoopItem.adoptionReadinessState,
    adoptionStrategyState: resolvedVerifiedLoopItem.adoptionStrategyState,
    registryPresenceStatus: resolvedVerifiedLoopItem.registryPresenceStatus,
    currentStage: resolvedVerifiedLoopItem.currentStage,
    loopState: resolvedVerifiedLoopItem.loopState,
    nextAction: resolvedVerifiedLoopItem.nextAction,
    nextActionOwner: resolvedVerifiedLoopItem.nextActionOwner,
    eligibleForAutonomousLoop: resolvedVerifiedLoopItem.eligibleForAutonomousLoop,
    needsHumanAfterAutomation: resolvedVerifiedLoopItem.needsHumanAfterAutomation,
    queueKinds: resolvedVerifiedLoopItem.queueKinds,
    consumerScopes: resolvedVerifiedLoopItem.consumerScopes,
    evidenceResolution: resolvedVerifiedLoopItem.evidenceResolution,
    requiresHumanDecision: resolvedVerifiedLoopItem.requiresHumanDecision,
    projectionSource: resolvedVerifiedLoopItem.projectionSource,
    projectionVersion: resolvedVerifiedLoopItem.projectionVersion,
    taskQueueCount: resolvedVerifiedLoopItem.taskQueueCount,
    queueItemRefs: resolvedVerifiedLoopItem.queueItemRefs,
    taskRefs: resolvedVerifiedLoopItem.taskRefs,
    taskRefCount: resolvedVerifiedLoopItem.taskRefCount,
    sampleTaskRefs: resolvedVerifiedLoopItem.sampleTaskRefs,
    taskTypeDistribution: resolvedVerifiedLoopItem.taskTypeDistribution,
    taskStateDistribution: resolvedVerifiedLoopItem.taskStateDistribution,
    taskNextActionOwnerDistribution: resolvedVerifiedLoopItem.taskNextActionOwnerDistribution,
    taskQueueSourceDistribution: resolvedVerifiedLoopItem.taskQueueSourceDistribution
  }, {
    entryId: verifiedEntry.knowledgeId,
    candidateId: "cand_verified",
    knowledgeType: "rules",
    expressionKind: "human_language",
    trustState: "verified",
    lifecycleState: "verified_candidate",
    adoptionReadinessState: "ready_for_pde",
    adoptionStrategyState: "prefer_pde_review",
    registryPresenceStatus: "active",
    currentStage: "ready_for_pde",
    loopState: "ready",
    nextAction: "advance_to_pde",
    nextActionOwner: "ready_for_pde",
    eligibleForAutonomousLoop: false,
    needsHumanAfterAutomation: false,
    queueKinds: [],
    consumerScopes: ["trace_only", "human_readable", "agent_reasoning"],
    evidenceResolution: "verified",
    requiresHumanDecision: false,
    projectionSource: "entry_state_projection",
    projectionVersion: "task_projected_entry_governance_loop_v1",
    taskQueueCount: 0,
    queueItemRefs: [],
    taskRefs: [],
    taskRefCount: 0,
    sampleTaskRefs: [],
    taskTypeDistribution: {},
    taskStateDistribution: {},
    taskNextActionOwnerDistribution: {},
    taskQueueSourceDistribution: {}
  });
  assert.equal(typeof resolvedVerifiedLoopItem.maturityScore, "number");
  assert.equal(resolvedVerifiedLoopItem.maturityBand, "high");
  assert.equal(resolvedVerifiedLoopItem.promotionClass, "verified_ready");
  assert.equal(resolvedVerifiedLoopItem.nextStageHint, "pde_review");
  assert.equal(resolvedVerifiedLoopItem.autonomousSuitability, "autonomous_ready");
  assert.equal(resolved.knowledgeBase.diagnostics.entryGovernanceReadyCount, 1);
});

test("task114 knowledgeLifecycle 的 knowledgeKey 必须受 scope 约束，不能跨域复用", async () => {
  const { dkbAgent } = createBuildtimeAgents();
  const primaryFixture = createLifecycleFixture({
    domainId: "industrial_distribution"
  });
  const foreignFixture = createLifecycleFixture({
    domainId: "campus_safety"
  });

  const primaryResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: primaryFixture.candidatePool,
    semanticGrading: primaryFixture.semanticGrading,
    sourceDocuments: primaryFixture.sourceDocuments,
    sourceOptions: primaryFixture.sourceOptions,
    batchId: "dkb_scope_primary_batch",
    generatedAt: primaryFixture.generatedAt
  });
  const repeatedPrimaryResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: primaryFixture.candidatePool,
    semanticGrading: primaryFixture.semanticGrading,
    sourceDocuments: primaryFixture.sourceDocuments,
    sourceOptions: primaryFixture.sourceOptions,
    batchId: "dkb_scope_primary_batch_repeat",
    generatedAt: primaryFixture.generatedAt
  });
  const foreignResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: foreignFixture.candidatePool,
    semanticGrading: foreignFixture.semanticGrading,
    sourceDocuments: foreignFixture.sourceDocuments,
    sourceOptions: foreignFixture.sourceOptions,
    batchId: "dkb_scope_foreign_batch",
    generatedAt: foreignFixture.generatedAt
  });

  const primaryKey = findKnowledgeEntryByCandidateId(
    primaryResult.knowledgeBase,
    "cand_verified"
  ).knowledgeLifecycle.knowledgeKey;
  const repeatedPrimaryKey = findKnowledgeEntryByCandidateId(
    repeatedPrimaryResult.knowledgeBase,
    "cand_verified"
  ).knowledgeLifecycle.knowledgeKey;
  const foreignKey = findKnowledgeEntryByCandidateId(
    foreignResult.knowledgeBase,
    "cand_verified"
  ).knowledgeLifecycle.knowledgeKey;

  assert.equal(primaryKey, repeatedPrimaryKey);
  assert.notEqual(primaryKey, foreignKey);
});

test("task114 knowledgeLifecycle 会在 registryRoot 下继承历史版本并标记 supersede 关系", async () => {
  const { dkbAgent } = createBuildtimeAgents();
  const registryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "dkb-knowledge-lineage-"));

  const firstFixture = createLifecycleFixture({
    generatedAt: "2026-05-30T00:00:00.000Z"
  });
  const firstResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: firstFixture.candidatePool,
    semanticGrading: firstFixture.semanticGrading,
    sourceDocuments: firstFixture.sourceDocuments,
    sourceOptions: firstFixture.sourceOptions,
    registryRoot,
    batchId: "batch_1",
    generatedAt: firstFixture.generatedAt
  });
  const firstEntry = findKnowledgeEntryByCandidateId(firstResult.knowledgeBase, "cand_verified");
  const firstVersionKey = firstEntry.knowledgeLifecycle.knowledgeVersionKey;

  assert.equal(firstEntry.knowledgeLifecycle.firstSeenAt, "2026-05-30T00:00:00.000Z");
  assert.equal(firstEntry.knowledgeLifecycle.knowledgeVersionFirstSeenAt, "2026-05-30T00:00:00.000Z");
  assert.equal(firstEntry.knowledgeLifecycle.supersedesKnowledgeVersionKey, null);
  assert.equal(firstEntry.knowledgeLifecycle.historicalVersionCount, 1);

  const secondFixture = createLifecycleFixture({
    generatedAt: "2026-05-31T00:00:00.000Z"
  });
  rewriteFixtureCandidateVersion(secondFixture, "cand_verified", {
    sourceId: "src_fixture_industrial_distribution_v2",
    chunkId: "chk_cand_verified_v2",
    versionKey: "v_cand_verified_v2",
    registryEntryId: "src_reg_cand_verified_v2",
    originRef: "/fixtures/industrial_distribution/lifecycle-v2.md"
  });
  const secondResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: secondFixture.candidatePool,
    semanticGrading: secondFixture.semanticGrading,
    sourceDocuments: secondFixture.sourceDocuments,
    sourceOptions: secondFixture.sourceOptions,
    registryRoot,
    batchId: "batch_2",
    generatedAt: secondFixture.generatedAt
  });
  const secondEntry = findKnowledgeEntryByCandidateId(secondResult.knowledgeBase, "cand_verified");

  assert.equal(secondEntry.knowledgeLifecycle.firstSeenAt, "2026-05-30T00:00:00.000Z");
  assert.equal(secondEntry.knowledgeLifecycle.lastSeenAt, "2026-05-31T00:00:00.000Z");
  assert.equal(secondEntry.knowledgeLifecycle.knowledgeVersionFirstSeenAt, "2026-05-31T00:00:00.000Z");
  assert.equal(secondEntry.knowledgeLifecycle.knowledgeVersionLastSeenAt, "2026-05-31T00:00:00.000Z");
  assert.notEqual(secondEntry.knowledgeLifecycle.knowledgeVersionKey, firstVersionKey);
  assert.equal(secondEntry.knowledgeLifecycle.supersedesKnowledgeVersionKey, firstVersionKey);
  assert.equal(secondEntry.knowledgeLifecycle.historicalVersionCount, 2);
  assert.equal(secondResult.knowledgeBase.diagnostics.knowledgeLifecycleRegistryEnabled, true);

  const persistedRegistry = JSON.parse(
    fs.readFileSync(path.join(registryRoot, "knowledge-lifecycle-registry.json"), "utf8")
  );
  const registryEntry = persistedRegistry.entriesByKnowledgeKey[firstEntry.knowledgeLifecycle.knowledgeKey];
  const previousVersion = registryEntry.versions.find((item) => item.knowledgeVersionKey === firstVersionKey);
  const currentVersion = registryEntry.versions.find(
    (item) => item.knowledgeVersionKey === secondEntry.knowledgeLifecycle.knowledgeVersionKey
  );

  assert.equal(persistedRegistry.schemaVersion, "tad_os_dkb_knowledge_lifecycle_registry_v1");
  assert.equal(registryEntry.currentKnowledgeVersionKey, secondEntry.knowledgeLifecycle.knowledgeVersionKey);
  assert.equal(previousVersion.isCurrent, false);
  assert.equal(previousVersion.supersededByKnowledgeVersionKey, secondEntry.knowledgeLifecycle.knowledgeVersionKey);
  assert.equal(currentVersion.isCurrent, true);
  assert.equal(currentVersion.supersedesKnowledgeVersionKey, firstVersionKey);
});

test("task114 knowledgeLifecycle registry 会区分暂时缺席与正式退役", async () => {
  const { dkbAgent } = createBuildtimeAgents();
  const registryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "dkb-knowledge-retirement-"));

  const firstFixture = createLifecycleFixture({
    generatedAt: "2026-06-01T00:00:00.000Z"
  });
  const firstResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: firstFixture.candidatePool,
    semanticGrading: firstFixture.semanticGrading,
    sourceDocuments: firstFixture.sourceDocuments,
    sourceOptions: firstFixture.sourceOptions,
    registryRoot,
    batchId: "presence_batch_1",
    generatedAt: firstFixture.generatedAt
  });
  const trackedKnowledgeKey = findKnowledgeEntryByCandidateId(
    firstResult.knowledgeBase,
    "cand_verified"
  ).knowledgeLifecycle.knowledgeKey;

  const secondFixture = createLifecycleFixture({
    generatedAt: "2026-06-02T00:00:00.000Z"
  });
  removeFixtureCandidate(secondFixture, "cand_verified");
  const secondResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: secondFixture.candidatePool,
    semanticGrading: secondFixture.semanticGrading,
    sourceDocuments: secondFixture.sourceDocuments,
    sourceOptions: secondFixture.sourceOptions,
    registryRoot,
    batchId: "presence_batch_2",
    generatedAt: secondFixture.generatedAt
  });

  assert.equal(secondResult.knowledgeBase.knowledgeLifecycleRegistrySummary.missingCurrentVersionCount, 1);
  assert.equal(secondResult.knowledgeBase.knowledgeLifecycleRegistrySummary.retiredCurrentVersionCount, 0);
  assert.equal(secondResult.knowledgeBase.knowledgeLifecycleRegistryView.missingEntries.length, 1);
  assert.ok(secondResult.knowledgeBase.nextActions.some((item) => item.actionId === "confirm_missing_knowledge"));

  let persistedRegistry = JSON.parse(
    fs.readFileSync(path.join(registryRoot, "knowledge-lifecycle-registry.json"), "utf8")
  );
  let registryEntry = persistedRegistry.entriesByKnowledgeKey[trackedKnowledgeKey];
  assert.equal(registryEntry.currentPresenceStatus, "missing");
  assert.equal(registryEntry.currentPresenceReason, "missing_from_current_batch");
  assert.equal(registryEntry.absentSinceAt, "2026-06-02T00:00:00.000Z");
  assert.deepEqual(registryEntry.missingBatchIds, ["presence_batch_2"]);
  assert.equal(registryEntry.missingBatchCount, 1);

  const thirdFixture = createLifecycleFixture({
    generatedAt: "2026-06-03T00:00:00.000Z"
  });
  removeFixtureCandidate(thirdFixture, "cand_verified");
  const thirdResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: thirdFixture.candidatePool,
    semanticGrading: thirdFixture.semanticGrading,
    sourceDocuments: thirdFixture.sourceDocuments,
    sourceOptions: thirdFixture.sourceOptions,
    registryRoot,
    batchId: "presence_batch_3",
    generatedAt: thirdFixture.generatedAt
  });

  assert.equal(thirdResult.knowledgeBase.knowledgeLifecycleRegistrySummary.missingCurrentVersionCount, 0);
  assert.equal(thirdResult.knowledgeBase.knowledgeLifecycleRegistrySummary.retiredCurrentVersionCount, 1);
  assert.equal(thirdResult.knowledgeBase.diagnostics.knowledgeLifecycleRegistryRetiredCurrentVersionCount, 1);
  assert.equal(thirdResult.knowledgeBase.knowledgeLifecycleRegistryView.retiredEntries.length, 1);
  assert.ok(thirdResult.knowledgeBase.nextActions.some((item) => item.actionId === "review_retired_knowledge"));

  persistedRegistry = JSON.parse(
    fs.readFileSync(path.join(registryRoot, "knowledge-lifecycle-registry.json"), "utf8")
  );
  registryEntry = persistedRegistry.entriesByKnowledgeKey[trackedKnowledgeKey];
  assert.equal(registryEntry.currentPresenceStatus, "retired");
  assert.equal(registryEntry.currentPresenceReason, "missing_from_consecutive_batches");
  assert.equal(registryEntry.absentSinceAt, "2026-06-02T00:00:00.000Z");
  assert.deepEqual(registryEntry.missingBatchIds, ["presence_batch_2", "presence_batch_3"]);
  assert.equal(registryEntry.missingBatchCount, 2);
  assert.equal(
    registryEntry.versions.find((item) => item.isCurrent === true).retiredAt,
    "2026-06-03T00:00:00.000Z"
  );

  const fourthFixture = createLifecycleFixture({
    generatedAt: "2026-06-04T00:00:00.000Z"
  });
  const fourthResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: fourthFixture.candidatePool,
    semanticGrading: fourthFixture.semanticGrading,
    sourceDocuments: fourthFixture.sourceDocuments,
    sourceOptions: fourthFixture.sourceOptions,
    registryRoot,
    batchId: "presence_batch_4",
    generatedAt: fourthFixture.generatedAt
  });
  const reactivatedEntry = findKnowledgeEntryByCandidateId(
    fourthResult.knowledgeBase,
    "cand_verified"
  );

  assert.equal(reactivatedEntry.knowledgeLifecycle.registryPresenceStatus, "active");
  assert.equal(reactivatedEntry.knowledgeLifecycle.registryPresenceReason, "reactivated_from_retired");
  assert.equal(reactivatedEntry.knowledgeLifecycle.reactivationCount, 1);
  assert.equal(reactivatedEntry.knowledgeLifecycle.lastReactivatedAt, "2026-06-04T00:00:00.000Z");
  assert.equal(reactivatedEntry.knowledgeLifecycle.lastReactivatedFromStatus, "retired");
  assert.equal(reactivatedEntry.knowledgeLifecycle.adoptionStrategy.strategyState, "revalidate_reactivated");
  assert.equal(reactivatedEntry.entryProfile.adoptionStrategyState, "revalidate_reactivated");
  assert.equal(fourthResult.knowledgeBase.knowledgeLifecycleRegistrySummary.reactivatedEntryCount, 1);
  assert.equal(fourthResult.knowledgeBase.diagnostics.knowledgeLifecycleRegistryReactivatedEntryCount, 1);
  assert.equal(fourthResult.knowledgeBase.knowledgeLifecycleRegistryView.reactivatedEntries.length, 1);
  assert.ok(fourthResult.knowledgeBase.nextActions.some((item) => item.actionId === "review_reactivated_knowledge"));

  persistedRegistry = JSON.parse(
    fs.readFileSync(path.join(registryRoot, "knowledge-lifecycle-registry.json"), "utf8")
  );
  registryEntry = persistedRegistry.entriesByKnowledgeKey[trackedKnowledgeKey];
  assert.equal(registryEntry.currentPresenceStatus, "active");
  assert.equal(registryEntry.currentPresenceReason, "reactivated_from_retired");
  assert.equal(registryEntry.reactivationCount, 1);
  assert.equal(registryEntry.lastReactivatedAt, "2026-06-04T00:00:00.000Z");
  assert.equal(registryEntry.lastReactivatedFromStatus, "retired");
});

test("task114 混入其他业务域资料时必须给出隔离告警", async () => {
  const { dkbAgent: agent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir(), {
    extraDomainId: "campus_safety"
  });
  const result = await agent.buildDkbBusinessKnowledgeBase({
    sourceRoot: vaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });

  assert.equal(result.isolationBoundary.isolated, false);
  assert.ok(result.isolationBoundary.foreignDomainSourceIds.length > 0);
  assert.ok(result.nextActions.some((item) => item.actionId === "split_mixed_sources"));
  assert.equal(result.knowledgeBase.trustSnapshot.trustState, "blocked");
  assert.equal(result.knowledgeBase.trustSnapshot.nextStage, "dkb_scope_isolation_review");
});

test("task114 API 应暴露业务知识库摘要而不泄露原始 document 结构", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-business-kb-api-"));
  const vaultDir = createKnowledgeBaseVault(tempRoot);
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/business-knowledge-base", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution",
      collectionId: "zhuoyi_channel_docs"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });

  assert.equal(response.statusCode, 200);
  assert.ok(response.body.knowledgeBase);
  assert.equal(response.body.knowledgeBase.knowledgeScope.tenantId, "zhuoyi");
  assert.equal(response.body.knowledgeBase.sourceCatalog.sourceDocuments[0].declaredTenantId, "zhuoyi");
  assert.ok(response.body.knowledgeBase.knowledgeObjectSummary.totalObjects > 0);
  assert.equal(response.body.knowledgeBase.sourceCatalog.sourceDocuments[0].rawText, undefined);
  assert.equal(typeof response.body.governanceQueue.reviewRequiredCount, "number");
  assert.ok(Array.isArray(response.body.nextActions));
  assert.ok(response.body.knowledgeBase.trustSnapshot);
  assert.equal(typeof response.body.knowledgeBase.trustSnapshot.proceedCondition, "string");
});

test("task114 业务知识库可承载多 agent 回写后的治理决议区", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const candidatePoolResult = await dkbAgent.buildDkbSourceCandidatePool({
    sourceRoot: vaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });
  const semanticGradingResult = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePoolResult.candidatePool
  });
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: candidatePoolResult.candidatePool,
    semanticGrading: semanticGradingResult.semanticGrading,
    sourceDocuments: candidatePoolResult.candidatePool.sourceDocuments || [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });
  const targetCandidateId = knowledgeBaseResult.knowledgeBase.knowledgeCollections.rules[0].candidateId;

  const resolutionResult = await dkbAgent.buildDkbGovernanceResolutionZone({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    evidenceResolution: {
      verified_findings: [
        {
          finding_id: "finding_1",
          candidate_id: targetCandidateId,
          status: "verified",
          summary: "公开资料已补齐"
        }
      ]
    },
    conflictReview: {
      false_conflicts: [
        {
          conflict_id: "conflict_1",
          candidate_ids: [targetCandidateId],
          summary: "不是实际冲突"
        }
      ],
      human_decisions_required: [
        {
          decision_id: "decision_1",
          candidate_ids: [targetCandidateId],
          summary: "仍需人工确认适用范围"
        }
      ]
    },
    crossReview: {
      final_recommendation: {
        status: "candidate_only",
        nextStep: "进入下一轮 PDE 审查"
      }
    }
  });

  assert.equal(
    resolutionResult.knowledgeBase.governanceResolutionZone.schemaVersion,
    "tad_os_dkb_governance_resolution_zone_v1"
  );
  assert.equal(
    resolutionResult.governanceResolutionZone.resolutionSummary.verifiedCandidateCount,
    1
  );
  assert.equal(
    resolutionResult.governanceResolutionZone.candidateResolutionIndex[0].candidateId,
    targetCandidateId
  );
  assert.equal(
    resolutionResult.governanceResolutionZone.candidateResolutionIndex[0].evidenceResolution,
    "verified"
  );
  assert.equal(
    resolutionResult.governanceResolutionZone.candidateResolutionIndex[0].conflictResolution,
    "false_conflict"
  );
  const resolvedCandidate = Object.values(resolutionResult.knowledgeBase.knowledgeCollections)
    .flatMap((items) => items)
    .find((item) => item.candidateId === targetCandidateId);
  assert.equal(resolvedCandidate.knowledgeLifecycle.state, "review_required");
  assert.equal(
    resolvedCandidate.knowledgeLifecycle.governanceProjection.evidenceResolution,
    "verified"
  );
  assert.equal(
    resolvedCandidate.knowledgeLifecycle.governanceProjection.requiresHumanDecision,
    true
  );
  assert.ok(Array.isArray(resolutionResult.governanceResolutionZone.priorityQueue));
  assert.ok(resolutionResult.governanceResolutionZone.priorityQueue.length >= 1);
  assert.ok(
    resolutionResult.governanceResolutionZone.priorityQueue.every((item) => typeof item.automationDisposition === "string")
  );
  assert.ok(
    resolutionResult.governanceResolutionZone.priorityQueue.every((item) => typeof item.automationScore === "number")
  );
  assert.equal(
    resolutionResult.knowledgeBase.diagnostics.governancePriorityQueueCount >= 1,
    true
  );
});

test("task114 外部公开补证结果会进入治理区并保留来源字段", async () => {
  const { dkbAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const candidatePoolResult = await dkbAgent.buildDkbSourceCandidatePool({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: candidatePoolResult.candidatePool,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });
  const targetCandidateId = knowledgeBaseResult.knowledgeBase.knowledgeCollections.rules[0].candidateId;

  const resolutionResult = await dkbAgent.buildDkbGovernanceResolutionZone({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    evidenceWriteback: {
      schemaVersion: "tad_os_dkb_evidence_writeback_v1",
      candidateTaskQueue: [
        {
          queueItemId: "evq_1",
          queueKind: "evidence_gap_resolution",
          candidateId: targetCandidateId,
          sourceId: "src_policy",
          chunkId: "chunk_policy",
          publicWebResearchAllowed: true,
          externalResearchStatus: "researched",
          externalResearchAttemptCount: 1,
          externalResearchFindingCount: 3,
          externalResearchOfficialFindingCount: 2,
          externalResearchHighAuthorityFindingCount: 2,
          externalResearchTopAuthorityLevel: "A",
          externalResearchTopLinks: [
            {
              title: "官网说明",
              link: "https://example.com/policy",
              authorityLevel: "A",
              overallScore: 0.98
            }
          ]
        }
      ]
    },
    evidenceResolution: {
      verified_findings: [
        {
          finding_id: "finding_public_1",
          candidate_id: targetCandidateId,
          status: "partially_verified",
          source_id: "src_policy",
          chunk_id: "chunk_policy",
          source_type: "webpage",
          url: "https://example.com/policy",
          summary: "公开资料已找到一部分佐证"
        }
      ]
    }
  });

  const candidateResolution = resolutionResult.governanceResolutionZone.candidateResolutionIndex[0];
  assert.equal(candidateResolution.evidenceResolution, "verified_with_public_evidence");
  assert.equal(candidateResolution.externalEvidenceSummary.topAuthorityLevel, "A");
  assert.equal(candidateResolution.supportingRefs.verifiedFindingRefs[0].sourceId, "src_policy");
  assert.equal(candidateResolution.supportingRefs.verifiedFindingRefs[0].url, "https://example.com/policy");
  assert.equal(candidateResolution.supportingRefs.externalResearchRefs.length >= 1, true);
  assert.equal(
    resolutionResult.governanceResolutionZone.resolutionSummary.verifiedCandidateCount,
    1
  );
  assert.equal(
    resolutionResult.governanceResolutionZone.resolutionSummary.verifiedWithPublicEvidenceCandidateCount,
    1
  );
  const resolvedCandidate = Object.values(resolutionResult.knowledgeBase.knowledgeCollections)
    .flatMap((items) => items)
    .find((item) => item.candidateId === targetCandidateId);
  assert.equal(resolvedCandidate.knowledgeLifecycle.state, "verified_candidate");
  assert.equal(
    resolvedCandidate.knowledgeLifecycle.governanceProjection.evidenceResolution,
    "verified_with_public_evidence"
  );
});

test("task114 只传 candidatePool 时也必须保留文档范围元数据", async () => {
  const { dkbAgent: agent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const candidatePoolResult = await agent.buildDkbSourceCandidatePool({
    sourceRoot: vaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });

  const result = await agent.buildDkbBusinessKnowledgeBase({
    candidatePool: candidatePoolResult.candidatePool,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });

  assert.equal(result.isolationBoundary.isolated, true);
  assert.equal(result.knowledgeBase.sourceCatalog.sourceDocuments[0].declaredTenantId, "zhuoyi");
  assert.equal(result.knowledgeBase.knowledgeScope.documentScopeIndex.tenantIds.includes("zhuoyi"), true);
});

test("task114 显式批次范围可作为资料隔离证据，不应被 document 级 scope 缺失直接阻断", async () => {
  const { dkbAgent: agent } = createBuildtimeAgents();
  const vaultDir = createScopeLightVault(os.tmpdir());

  const result = await agent.buildDkbBusinessKnowledgeBase({
    sourceRoot: vaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "safety_ops",
      domainId: "safety_education",
      collectionId: "safety_ops_docs"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });

  assert.equal(result.knowledgeScope.tenantId, "zhuoyi");
  assert.equal(result.knowledgeScope.projectId, "safety_ops");
  assert.equal(result.knowledgeScope.domainId, "safety_education");
  assert.equal(result.isolationBoundary.isolated, true);
  assert.equal(result.isolationBoundary.sourceScopeSummary.hasExplicitBatchScopeEvidence, true);
  assert.equal(result.isolationBoundary.sourceScopeSummary.missingScopeEvidence, false);
  assert.notEqual(result.knowledgeBase.trustSnapshot.nextStage, "dkb_scope_isolation_review");
});

test("task114 不同 scope 下相同语义条目的 knowledgeKey 不能混在一起", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const leftVaultDir = createSingleStatementVault(os.tmpdir(), {
    tenantId: "zhuoyi",
    projectId: "scope_left",
    domainId: "domain_alpha"
  });
  const rightVaultDir = createSingleStatementVault(os.tmpdir(), {
    tenantId: "zhuoyi",
    projectId: "scope_left",
    domainId: "domain_beta"
  });

  const leftPool = await dkbAgent.buildDkbSourceCandidatePool({
    sourceRoot: leftVaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "scope_left",
      domainId: "domain_alpha"
    }
  });
  const rightPool = await dkbAgent.buildDkbSourceCandidatePool({
    sourceRoot: rightVaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "scope_left",
      domainId: "domain_beta"
    }
  });
  const leftGrading = await frontchainAgent.buildPdeSemanticGrading({ candidatePool: leftPool.candidatePool });
  const rightGrading = await frontchainAgent.buildPdeSemanticGrading({ candidatePool: rightPool.candidatePool });
  const leftKb = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: leftPool.candidatePool,
    semanticGrading: leftGrading.semanticGrading,
    sourceDocuments: leftPool.candidatePool.sourceDocuments || [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "scope_left",
      domainId: "domain_alpha"
    }
  });
  const rightKb = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: rightPool.candidatePool,
    semanticGrading: rightGrading.semanticGrading,
    sourceDocuments: rightPool.candidatePool.sourceDocuments || [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "scope_left",
      domainId: "domain_beta"
    }
  });

  const leftKey = leftKb.knowledgeBase.knowledgeCollections.rules[0].knowledgeLifecycle.knowledgeKey;
  const rightKey = rightKb.knowledgeBase.knowledgeCollections.rules[0].knowledgeLifecycle.knowledgeKey;

  assert.notEqual(leftKey, rightKey);
});

test("task114 同一 scope 下长前缀相同但后半段不同的条目不能共用 knowledgeKey", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const leftVaultDir = createSingleStatementVault(os.tmpdir(), {
    tenantId: "zhuoyi",
    projectId: "same_scope_hash",
    domainId: "same_scope_hash_domain",
    statement: "应当先确认企业资料范围和资料来源，再整理供应商白名单并保留审批记录，最终输出对接清单 A。"
  });
  const rightVaultDir = createSingleStatementVault(os.tmpdir(), {
    tenantId: "zhuoyi",
    projectId: "same_scope_hash",
    domainId: "same_scope_hash_domain",
    statement: "应当先确认企业资料范围和资料来源，再整理供应商白名单并保留审批记录，最终输出对接清单 B。"
  });

  const leftPool = await dkbAgent.buildDkbSourceCandidatePool({
    sourceRoot: leftVaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "same_scope_hash",
      domainId: "same_scope_hash_domain"
    }
  });
  const rightPool = await dkbAgent.buildDkbSourceCandidatePool({
    sourceRoot: rightVaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "same_scope_hash",
      domainId: "same_scope_hash_domain"
    }
  });
  const leftGrading = await frontchainAgent.buildPdeSemanticGrading({ candidatePool: leftPool.candidatePool });
  const rightGrading = await frontchainAgent.buildPdeSemanticGrading({ candidatePool: rightPool.candidatePool });
  const leftKb = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: leftPool.candidatePool,
    semanticGrading: leftGrading.semanticGrading,
    sourceDocuments: leftPool.candidatePool.sourceDocuments || [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "same_scope_hash",
      domainId: "same_scope_hash_domain"
    }
  });
  const rightKb = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: rightPool.candidatePool,
    semanticGrading: rightGrading.semanticGrading,
    sourceDocuments: rightPool.candidatePool.sourceDocuments || [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "same_scope_hash",
      domainId: "same_scope_hash_domain"
    }
  });

  const leftKey = leftKb.knowledgeBase.knowledgeCollections.rules[0].knowledgeLifecycle.knowledgeKey;
  const rightKey = rightKb.knowledgeBase.knowledgeCollections.rules[0].knowledgeLifecycle.knowledgeKey;

  assert.notEqual(leftKey, rightKey);
});

test("task114 语义顾问可把清晰事实候选提升为 compiled_candidate", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createSingleStatementVault(os.tmpdir(), {
    tenantId: "zhuoyi",
    projectId: "compiled_ready",
    domainId: "compiled_domain",
    statement: "合作商档案包括来源编号和证据摘要。"
  });
  const candidatePoolResult = await dkbAgent.buildDkbSourceCandidatePool({
    sourceRoot: vaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "compiled_ready",
      domainId: "compiled_domain"
    }
  });
  const factCandidate = candidatePoolResult.candidatePool.candidateFacts[0];
  const semanticGradingResult = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePoolResult.candidatePool,
    semanticAdvisories: [
      {
        candidateId: factCandidate.candidateId,
        suggestedConflictStatus: "none",
        suggestedEvidenceStatus: "sufficient_for_review",
        suggestedScopeStatus: "scope_clear",
        reason: "该事实候选来自 A 级单条资料，可直接按清晰事实进入下一阶段。"
      }
    ]
  });
  const result = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: candidatePoolResult.candidatePool,
    semanticGrading: semanticGradingResult.semanticGrading,
    sourceDocuments: candidatePoolResult.candidatePool.sourceDocuments || [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "compiled_ready",
      domainId: "compiled_domain"
    }
  });
  const compiledFact = result.knowledgeBase.knowledgeCollections.facts
    .find((item) => item.candidateId === factCandidate.candidateId);

  assert.equal(compiledFact.reviewLane, "ready_for_pde_review");
  assert.equal(compiledFact.dpfEligibility, "eligible_after_pde_review");
  assert.equal(compiledFact.knowledgeLifecycle.state, "compiled_candidate");
  assert.equal(compiledFact.knowledgeLifecycle.adoptionReadiness.eligibleForPde, true);
  assert.equal(compiledFact.knowledgeLifecycle.adoptionReadiness.eligibleForDpf, true);
  assert.equal(compiledFact.knowledgeLifecycle.adoptionStrategy.strategyState, "allow_dpf_candidate");
  assert.equal(compiledFact.entryProfile.adoptionStrategyState, "allow_dpf_candidate");
  assert.equal(result.knowledgeBase.knowledgeLifecycleSummary.compiledCandidateCount >= 1, true);
});

test("task114 低权威规则在治理补证后会提升为 verified_candidate", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createSingleStatementVault(os.tmpdir(), {
    tenantId: "zhuoyi",
    projectId: "verified_ready",
    domainId: "verified_domain",
    authorityLevel: "C"
  });
  const candidatePoolResult = await dkbAgent.buildDkbSourceCandidatePool({
    sourceRoot: vaultDir,
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "verified_ready",
      domainId: "verified_domain"
    }
  });
  const ruleCandidate = candidatePoolResult.candidatePool.candidateRules[0];
  const semanticGradingResult = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePoolResult.candidatePool,
    semanticAdvisories: [
      {
        candidateId: ruleCandidate.candidateId,
        suggestedConflictStatus: "none",
        suggestedEvidenceStatus: "source_only",
        suggestedScopeStatus: "scope_clear",
        reason: "该规则候选结构清晰，但来源权威不足，先作为待补证的低权威规则处理。"
      }
    ]
  });
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: candidatePoolResult.candidatePool,
    semanticGrading: semanticGradingResult.semanticGrading,
    sourceDocuments: candidatePoolResult.candidatePool.sourceDocuments || [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "verified_ready",
      domainId: "verified_domain"
    }
  });

  const beforeResolutionRule = knowledgeBaseResult.knowledgeBase.knowledgeCollections.rules
    .find((item) => item.candidateId === ruleCandidate.candidateId);
  assert.equal(beforeResolutionRule.knowledgeLifecycle.state, "candidate");
  assert.equal(beforeResolutionRule.dpfEligibility, "eligible_after_human_approval");

  const resolutionResult = await dkbAgent.buildDkbGovernanceResolutionZone({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    evidenceResolution: {
      verified_findings: [
        {
          finding_id: "verified_rule_1",
          candidate_id: ruleCandidate.candidateId,
          status: "verified_with_public_evidence",
          source_id: "src_public_rule",
          chunk_id: "chunk_public_rule",
          source_type: "webpage",
          url: "https://example.com/verified-rule",
          summary: "公开资料已完成补证"
        }
      ]
    },
    conflictReview: {
      false_conflicts: [
        {
          conflict_id: "verified_rule_conflict_1",
          candidate_ids: [ruleCandidate.candidateId],
          summary: "确认不是实际冲突"
        }
      ]
    }
  });

  const verifiedRule = Object.values(resolutionResult.knowledgeBase.knowledgeCollections)
    .flatMap((items) => items)
    .find((item) => item.candidateId === ruleCandidate.candidateId);

  assert.equal(verifiedRule.knowledgeLifecycle.state, "verified_candidate");
  assert.equal(
    verifiedRule.knowledgeLifecycle.governanceProjection.evidenceResolution,
    "verified_with_public_evidence"
  );
  assert.equal(
    resolutionResult.knowledgeBase.knowledgeLifecycleSummary.verifiedCandidateCount >= 1,
    true
  );
});

test("task114 业务知识库模块不直接引用运行期主链路径", () => {
  const filePath = path.resolve(__dirname, "../modules/dkb/product/business-knowledge-base.js");
  const fileContent = fs.readFileSync(filePath, "utf8");

  assert.equal(/modules\/pma\//u.test(fileContent), false);
  assert.equal(/modules\/tr\//u.test(fileContent), false);
  assert.equal(/modules\/runtime-v2\//u.test(fileContent), false);
});
