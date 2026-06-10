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

function createKnowledgeBaseVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-evidence-writeback-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "rules.md"), `---
title: 渠道规则资料
tenantId: zhuoyi
projectId: channel_growth
domain: industrial_distribution
authorityLevel: A
---
# 背景
应当先确认行业赛道，再整理合作商分层规则。
需要补充行业公开资料作为旁证。`, "utf8");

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

test("task115 可以把 evidence_collect 结果回写成 DKB 候选项", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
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
  const candidatePool = await dkbAgent.buildDkbSourceCandidatePool({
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
  const semanticGrading = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePool.candidatePool
  });

  const result = await dkbAgent.buildDkbEvidenceWriteback({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticGrading.semanticGrading,
    evidenceTaskResult: {
      finalResponseJson: {
        evidence_summary: "需要补充行业公开资料作为旁证。",
        evidence_gaps: ["需要补充行业公开资料作为旁证。"],
        recommended_sources: ["行业协会官网", "企业官网"],
        verification_steps: ["核查公开来源", "整理引用段落"],
        dkb_writeback_plan: ["新增 source_document", "重新跑 semantic grading"],
        major_uncertainties: ["公开资料覆盖可能不足"]
      }
    }
  });

  assert.equal(result.evidenceWriteback.schemaVersion, "tad_os_dkb_evidence_writeback_v1");
  assert.ok(result.writebackSummary.itemCount > 0);
  assert.equal(result.evidenceWriteback.writebackItems[0].canAffectPack, false);
  assert.equal(result.evidenceWriteback.writebackItems[0].requiresHumanReview, true);
});

test("task115 evidence writeback 可以把对象型缺口整理成可读标题", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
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
  const candidatePool = await dkbAgent.buildDkbSourceCandidatePool({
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
  const semanticGrading = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePool.candidatePool
  });

  const result = await dkbAgent.buildDkbEvidenceWriteback({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticGrading.semanticGrading,
    evidenceTaskResult: {
      finalResponseJson: {
        evidence_summary: "需要补充行业公开资料作为旁证。",
        evidence_gaps: [
          {
            label: "需要补充行业公开资料作为旁证。",
            candidateId: "cand_rule_1",
            reason: "公开资料不足"
          }
        ],
        recommended_sources: ["行业协会官网"],
        verification_steps: ["核查公开来源"],
        dkb_writeback_plan: ["新增 source_document"],
        major_uncertainties: ["公开资料覆盖可能不足"]
      }
    }
  });

  assert.match(result.evidenceWriteback.writebackItems[0].title, /补充证据/u);
  assert.doesNotMatch(result.evidenceWriteback.writebackItems[0].title, /\[object Object\]/u);
  assert.equal(result.evidenceWriteback.writebackItems[0].reason, "公开资料不足");
});

test("task115 evidence writeback 在缺少核查步骤时会补出可执行核查任务", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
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
  const candidatePool = await dkbAgent.buildDkbSourceCandidatePool({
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
  const semanticGrading = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePool.candidatePool
  });

  const result = await dkbAgent.buildDkbEvidenceWriteback({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticGrading.semanticGrading,
    evidenceTaskResult: {
      finalResponseJson: {
        evidence_summary: "需要继续核查。",
        evidence_gaps: [
          {
            gap_type: "insufficient_evidence",
            count: 3,
            description: "三条候选缺少外部核查线索。"
          }
        ],
        recommended_sources: [
          "行业协会官网",
          "企业官网"
        ],
        dkb_writeback_plan: [
          "回写补证结果"
        ],
        major_uncertainties: [
          "仍需进一步核查"
        ]
      }
    }
  });

  assert.equal(result.writebackSummary.verificationStepCount, 1);
  const verificationTask = result.evidenceWriteback.writebackItems.find((item) => item.itemType === "candidate_verification_step");
  assert.ok(verificationTask);
  assert.ok(Array.isArray(verificationTask.queryHints));
  assert.ok(verificationTask.queryHints.length > 0);
});

test("task115 evidence writeback 会生成候选级自主推进队列", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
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
  const candidatePool = await dkbAgent.buildDkbSourceCandidatePool({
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
  const semanticGrading = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePool.candidatePool
  });

  const result = await dkbAgent.buildDkbEvidenceWriteback({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticGrading.semanticGrading,
    evidenceTaskResult: {
      finalResponseJson: {
        evidence_summary: "需要继续核查。",
        evidence_gaps: ["需要公开资料旁证。"],
        recommended_sources: ["行业协会官网"],
        verification_steps: ["核查官网"],
        dkb_writeback_plan: ["回写补证结果"],
        major_uncertainties: ["仍需进一步核查"]
      }
    }
  });

  assert.ok(result.evidenceWriteback.candidateTaskQueueSummary.totalItemCount > 0);
  assert.ok(Array.isArray(result.evidenceWriteback.candidateTaskQueue));
  assert.ok(result.evidenceWriteback.candidateTaskQueue.length > 0);
  assert.equal(typeof result.evidenceWriteback.candidateTaskQueueSummary.autoExecutableItemCount, "number");
  assert.equal(typeof result.evidenceWriteback.candidateTaskQueueSummary.humanOnlyItemCount, "number");
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.some((item) => (
      item.queueKind === "evidence_gap_resolution"
      || item.queueKind === "conflict_review"
      || item.queueKind === "boundary_clarification"
    ))
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.automationDisposition === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.automationScore === "number")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.taskId === "string" && item.taskId.startsWith("frontchain_"))
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.taskType === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.taskState === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.nextActionOwner === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.maturityScore === "number")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.maturityBand === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.promotionClass === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.nextStageHint === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.autonomousSuitability === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.llmValueScore === "number")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.llmValueBand === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.llmDispatchHint === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => item.dispatchProfile && typeof item.dispatchProfile === "object")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.dispatchProfile.llm?.dispatchHint === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.dispatchProfile.lifecycle?.autonomousSuitability === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => Array.isArray(item.promotionReasonCodes))
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => item.sourceLineageHint && typeof item.sourceLineageHint === "object")
  );
  assert.equal(
    typeof result.evidenceWriteback.candidateTaskQueueSummary.localSourceItemCount,
    "number"
  );
  assert.equal(
    typeof result.evidenceWriteback.candidateTaskQueueSummary.remoteSourceItemCount,
    "number"
  );
  assert.equal(
    typeof result.evidenceWriteback.candidateTaskQueueSummary.weakScopeCoverageItemCount,
    "number"
  );
  assert.equal(
    typeof result.evidenceWriteback.candidateTaskQueueSummary.autonomousReadyItemCount,
    "number"
  );
  assert.equal(
    typeof result.evidenceWriteback.candidateTaskQueueSummary.agentResolutionCandidateCount,
    "number"
  );
  assert.equal(
    typeof result.evidenceWriteback.candidateTaskQueueSummary.highLlmValueItemCount,
    "number"
  );
  assert.equal(
    typeof result.evidenceWriteback.candidateTaskQueueSummary.lowLlmValueItemCount,
    "number"
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => typeof item.sourceLineageHint.scopeCoverageLevel === "string")
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => item.sourceLineageHint.containsLocalSource === true)
  );
  assert.ok(
    result.evidenceWriteback.candidateTaskQueue.every((item) => item.sourceLineageHint.scopeCoverageLevel === "full")
  );
});

test("task115 evidence writeback 会把 force_review 与重激活策略提升到更高优先级", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const registryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-evidence-writeback-reactivation-"));
  const candidatePool = await dkbAgent.buildDkbSourceCandidatePool({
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
  const baseSemanticGrading = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePool.candidatePool
  });
  const firstCandidateId = baseSemanticGrading.semanticGrading.gradedCandidates[0].candidateId;
  const targetCandidateId = baseSemanticGrading.semanticGrading.gradedCandidates[1]?.candidateId || firstCandidateId;

  const firstKnowledgeBase = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: candidatePool.candidatePool,
    semanticGrading: {
      ...baseSemanticGrading.semanticGrading,
      gradedCandidates: baseSemanticGrading.semanticGrading.gradedCandidates.filter((item) => item.candidateId === targetCandidateId)
    },
    sourceDocuments: candidatePool.candidatePool.sourceDocuments || [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    },
    registryRoot,
    batchId: "batch_1",
    generatedAt: "2026-06-01T00:00:00.000Z"
  });

  const secondKnowledgeBase = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: {
      ...candidatePool.candidatePool,
      candidateFacts: [],
      candidateRules: [],
      candidateActionPoints: [],
      candidateConstraints: []
    },
    semanticGrading: {
      schemaVersion: "pde_semantic_grading_v1",
      generatedBy: "Kepler",
      generatedAt: "2026-06-02T00:00:00.000Z",
      gradedCandidates: [],
      gradingSummary: { totalCandidates: 0 },
      evidenceGaps: [],
      conflictFindings: [],
      boundaryQuestions: []
    },
    sourceDocuments: [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    },
    registryRoot,
    batchId: "batch_2",
    generatedAt: "2026-06-02T00:00:00.000Z"
  });
  void firstKnowledgeBase;
  void secondKnowledgeBase;

  const thirdMissingKnowledgeBase = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: {
      ...candidatePool.candidatePool,
      candidateFacts: [],
      candidateRules: [],
      candidateActionPoints: [],
      candidateConstraints: []
    },
    semanticGrading: {
      schemaVersion: "pde_semantic_grading_v1",
      generatedBy: "Kepler",
      generatedAt: "2026-06-03T00:00:00.000Z",
      gradedCandidates: [],
      gradingSummary: { totalCandidates: 0 },
      evidenceGaps: [],
      conflictFindings: [],
      boundaryQuestions: []
    },
    sourceDocuments: [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    },
    registryRoot,
    batchId: "batch_3",
    generatedAt: "2026-06-03T00:00:00.000Z"
  });
  void thirdMissingKnowledgeBase;

  const semanticGrading = {
    ...baseSemanticGrading.semanticGrading,
    gradedCandidates: baseSemanticGrading.semanticGrading.gradedCandidates.map((item) => ({
      ...item,
      reviewRoutingHint: item.candidateId === targetCandidateId ? "force_review" : item.reviewRoutingHint
    }))
  };
  const reactivatedKnowledgeBase = await dkbAgent.buildDkbBusinessKnowledgeBase({
    candidatePool: candidatePool.candidatePool,
    semanticGrading,
    sourceDocuments: candidatePool.candidatePool.sourceDocuments || [],
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    },
    registryRoot,
    batchId: "batch_4",
    generatedAt: "2026-06-04T00:00:00.000Z"
  });

  const result = await dkbAgent.buildDkbEvidenceWriteback({
    knowledgeBase: reactivatedKnowledgeBase.knowledgeBase,
    semanticGrading: {
      ...semanticGrading,
      evidenceGaps: [{ candidateId: targetCandidateId, label: "需要补充更高权威证据。" }],
      conflictFindings: [],
      boundaryQuestions: []
    },
    evidenceTaskResult: {
      finalResponseJson: {
        evidence_summary: "需要继续核查。",
        evidence_gaps: ["需要补充更高权威证据。"],
        recommended_sources: ["行业协会官网"],
        verification_steps: ["核查官网"],
        dkb_writeback_plan: ["回写补证结果"]
      }
    }
  });

  const reactivatedEntry = Object.values(reactivatedKnowledgeBase.knowledgeBase.knowledgeCollections)
    .flatMap((items) => items)
    .find((item) => item.knowledgeLifecycle?.adoptionStrategy?.strategyState === "revalidate_reactivated");
  assert.ok(reactivatedEntry);

  const queueItem = result.evidenceWriteback.candidateTaskQueue.find((item) => item.candidateId === reactivatedEntry.candidateId);
  assert.ok(queueItem);
  assert.equal(queueItem.reviewRoutingHint, "force_review");
  assert.equal(queueItem.adoptionStrategyState, "revalidate_reactivated");
  assert.equal(queueItem.priority, "P1");
  assert.equal(queueItem.automationDisposition, "auto_prepare_then_human");
  assert.equal(result.evidenceWriteback.candidateTaskQueueSummary.forceReviewItemCount >= 1, true);
  assert.equal(result.evidenceWriteback.candidateTaskQueueSummary.reactivationReviewItemCount >= 1, true);
});

test("task115 evidence writeback 会把 salvage shortlist 信号写入候选队列", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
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
  const candidatePool = await dkbAgent.buildDkbSourceCandidatePool({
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
  const semanticGrading = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePool.candidatePool
  });

  const firstGapCandidateId = semanticGrading.semanticGrading.gradedCandidates?.[0]?.candidateId;
  assert.ok(firstGapCandidateId);

  const result = await dkbAgent.buildDkbEvidenceWriteback({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: {
      ...semanticGrading.semanticGrading,
      candidateSalvageShortlist: {
        schemaVersion: "tad_os_frontchain_candidate_salvage_shortlist_v1",
        summary: {
          topRecommendation: "evidence_resolution_first",
          directCompilationCount: 0,
          evidencePriorityCount: 1,
          conflictPriorityCount: 0,
          dropRecommendedCount: 0
        },
        directCompilationCandidates: [],
        evidencePriorityCandidates: [
          {
            candidateId: firstGapCandidateId,
            structuralPotentialScore: 0.93,
            structuralPotentialBand: "high",
            nextAction: "补充高权威证据",
            shortlistRank: 1
          }
        ],
        conflictPriorityCandidates: [],
        dropRecommendedCandidates: []
      }
    },
    evidenceTaskResult: {
      finalResponseJson: {
        evidence_summary: "优先补证据。",
        evidence_gaps: ["需要公开资料旁证。"],
        recommended_sources: ["行业协会官网"],
        verification_steps: ["核查官网"],
        dkb_writeback_plan: ["回写补证结果"]
      }
    }
  });

  const shortlistedItem = result.evidenceWriteback.candidateTaskQueue.find((item) => item.candidateId === firstGapCandidateId);
  assert.ok(shortlistedItem);
  assert.equal(shortlistedItem.shortlistedForSalvage, true);
  assert.equal(shortlistedItem.salvageBucket, "evidence_priority");
  assert.equal(shortlistedItem.salvagePriorityScore, 0.93);
  assert.equal(shortlistedItem.salvagePriorityBand, "high");
  assert.equal(shortlistedItem.salvageNextAction, "补充高权威证据");
  assert.equal(result.evidenceWriteback.candidateTaskQueueSummary.salvageShortlistedItemCount >= 1, true);
  assert.equal(result.evidenceWriteback.candidateTaskQueueSummary.salvageEvidencePriorityItemCount >= 1, true);
});

test("task115 evidence writeback 可以把汇总型对象结果展开为可执行任务", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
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
  const candidatePool = await dkbAgent.buildDkbSourceCandidatePool({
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
  const semanticGrading = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePool.candidatePool
  });

  const result = await dkbAgent.buildDkbEvidenceWriteback({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticGrading.semanticGrading,
    evidenceTaskResult: {
      finalResponseJson: {
        evidence_summary: "共有 309 个待补证据候选，需要先补证再继续。",
        evidence_gaps: [
          {
            gap_type: "insufficient_evidence",
            count: 309,
            description: "共有309个候选缺少高权威证据。"
          },
          {
            gap_type: "boundary_unclear",
            count: 12,
            description: "有12个候选的适用范围还不清楚。"
          }
        ],
        recommended_sources: [
          {
            source_type: "internal_high_authority",
            priority: "P1",
            description: "优先找盖章版业务材料。"
          }
        ],
        verification_steps: [
          {
            step: "P1",
            content: "先核查盖章版材料。"
          }
        ],
        dkb_writeback_plan: [
          {
            writeback_content: "结构化证据缺口清单",
            fields: ["gapId", "candidateId"],
            status: "候选状态"
          }
        ],
        major_uncertainties: [
          "高权威证据仍然不足。"
        ]
      }
    }
  });

  assert.equal(result.writebackSummary.evidenceGapCount, 2);
  assert.equal(result.writebackSummary.recommendedSourceCount, 1);
  assert.equal(result.writebackSummary.verificationStepCount, 1);
  assert.equal(result.writebackSummary.dkbWritebackPlanCount, 1);
  assert.ok(result.writebackSummary.itemCount >= 5);
  assert.match(
    JSON.stringify(result.evidenceWriteback.writebackItems),
    /共有309个候选缺少高权威证据|309项/u
  );
  assert.equal(result.evidenceWriteback.sourceEvidenceTask.recommendedSources[0].sourceType, "internal_high_authority");
  assert.equal(result.evidenceWriteback.sourceEvidenceTask.verificationSteps[0].priority, "P1");
  assert.deepEqual(result.evidenceWriteback.sourceEvidenceTask.dkbWritebackPlan[0].fields, ["gapId", "candidateId"]);
});

test("task115 evidence writeback 会写入 outputDir 和 registryRoot", async () => {
  const { dkbAgent, frontchainAgent } = createBuildtimeAgents();
  const vaultDir = createKnowledgeBaseVault(os.tmpdir());
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-evidence-writeback-out-"));
  const outputDir = path.join(tempRoot, "out");
  const registryRoot = path.join(tempRoot, "registry");
  const knowledgeBaseResult = await dkbAgent.buildDkbBusinessKnowledgeBase({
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
  const candidatePool = await dkbAgent.buildDkbSourceCandidatePool({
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
  const semanticGrading = await frontchainAgent.buildPdeSemanticGrading({
    candidatePool: candidatePool.candidatePool
  });

  const result = await dkbAgent.buildDkbEvidenceWriteback({
    knowledgeBase: knowledgeBaseResult.knowledgeBase,
    semanticGrading: semanticGrading.semanticGrading,
    evidenceTaskResult: {
      finalResponseJson: {
        evidence_summary: "补证据",
        evidence_gaps: ["gap_1"],
        recommended_sources: ["行业协会官网"],
        verification_steps: ["核查官网"],
        dkb_writeback_plan: ["新增 source_document"]
      }
    },
    outputDir,
    registryRoot
  });

  assert.ok(fs.existsSync(path.join(outputDir, "dkb-evidence-writeback.json")));
  assert.ok(fs.existsSync(path.join(registryRoot, "dkb-evidence-writeback-registry.json")));
  assert.ok(result.registry.entryCount >= result.writebackSummary.itemCount);
});

test("task115 API 应返回 evidence writeback 结果", async (t) => {
  const server = createApp({
    dkbAgent: createBuildtimeAgents().dkbAgent,
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const vaultDir = createKnowledgeBaseVault(path.resolve(__dirname, "..", "tmp"));
  const response = await invokeJson(server, "POST", "/api/v0/dkb/evidence-writeback", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    },
    evidenceTaskResult: {
      finalResponseJson: {
        evidence_summary: "补证据",
        evidence_gaps: ["gap_1"],
        recommended_sources: ["行业协会官网"],
        verification_steps: ["核查官网"],
        dkb_writeback_plan: ["新增 source_document"]
      }
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.evidenceWriteback.schemaVersion, "tad_os_dkb_evidence_writeback_v1");
  assert.equal(typeof response.body.writebackSummary.itemCount, "number");
});

test("task115 evidence writeback 模块不直接引用运行期主链路径", () => {
  const filePath = path.resolve(__dirname, "../modules/dkb/product/evidence-writeback.js");
  const fileContent = fs.readFileSync(filePath, "utf8");

  assert.equal(/modules\/pma\//u.test(fileContent), false);
  assert.equal(/modules\/tr\//u.test(fileContent), false);
  assert.equal(/modules\/runtime-v2\//u.test(fileContent), false);
});
