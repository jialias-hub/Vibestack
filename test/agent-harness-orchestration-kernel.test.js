"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildAgentTaskWindow,
  buildDynamicAgentTaskWindow,
  buildAutonomousStageTaskQueue,
  buildFrontchainAgentTaskBus,
  buildStageTaskPayload,
  getAutonomousStageBatchConfig,
  getOrchestrationStages
} = require("../modules/agent-harness/core-kernel");
const {
  resolveAutonomousStageBatchBudget,
  resolveStageRoleExecutionPlan
} = require("../modules/agent-harness/core-kernel/orchestration");

test("orchestration kernel 会提供稳定的阶段顺序和自动批次策略", () => {
  const stages = getOrchestrationStages();
  assert.deepEqual(stages.map((item) => item.stageId), [
    "evidence_collect",
    "evidence_resolve",
    "conflict_review",
    "pack_synthesize",
    "cross_review"
  ]);
  assert.deepEqual(getAutonomousStageBatchConfig("evidence_resolve"), {
    batchSize: 4,
    maxRounds: 4,
    selectionPolicy: {
      scoreField: "salvagePriorityScore",
      targetRatio: 0.58,
      highPriorityThreshold: 0.76,
      baselineThreshold: 0.48
    }
  });
  assert.deepEqual(getAutonomousStageBatchConfig("conflict_review"), {
    batchSize: 6,
    maxRounds: 4,
    selectionPolicy: {
      scoreField: "salvagePriorityScore",
      targetRatio: 0.72,
      highPriorityThreshold: 0.7,
      baselineThreshold: 0.54
    }
  });
  assert.equal(getAutonomousStageBatchConfig("cross_review"), null);
});

test("orchestration kernel 会按队列规模放大 evidence_resolve 的自治预算", () => {
  const budget = resolveAutonomousStageBatchBudget("evidence_resolve", 120);
  assert.equal(budget.baseBatchSize, 4);
  assert.equal(budget.baseMaxRounds, 4);
  assert.equal(budget.batchSize > budget.baseBatchSize, true);
  assert.equal(budget.maxRounds >= budget.baseMaxRounds, true);
  assert.equal(budget.batchSize, 8);
  assert.equal(budget.maxRounds, 8);
  assert.equal(budget.maxProcessableCount, 64);
});

test("orchestration kernel 会按队列规模放大 conflict_review 的自治预算", () => {
  const budget = resolveAutonomousStageBatchBudget("conflict_review", 48);
  assert.equal(budget.baseBatchSize, 6);
  assert.equal(budget.baseMaxRounds, 4);
  assert.equal(budget.batchSize > budget.baseBatchSize, true);
  assert.equal(budget.maxRounds >= budget.baseMaxRounds, true);
  assert.equal(budget.maxProcessableCount, 40);
});

test("orchestration kernel 会吸收 DKB 调度画像并提升自治预算", () => {
  const budget = resolveAutonomousStageBatchBudget("evidence_resolve", 20, {
    schemaVersion: "tad_os_dkb_ingestion_scheduling_profile_v1",
    intakeScale: "large",
    reviewStrategy: "weighted_queue_first",
    recommendedBatchSize: 16,
    recommendedParallelSlots: 3,
    queuePressureScore: 0.83
  });
  assert.equal(budget.batchSize, 8);
  assert.equal(budget.maxRounds, 5);
  assert.equal(budget.schedulingProfileApplied, true);
  assert.deepEqual(budget.schedulingProfileSource, ["recommended_batch_size", "queue_pressure_high"]);
  assert.equal(budget.effectiveBatchSize, 8);
  assert.equal(budget.effectiveMaxRounds, 5);
});

test("orchestration kernel 会吸收 cycle execution steering 提升证据阶段自治预算", () => {
  const budget = resolveAutonomousStageBatchBudget("evidence_resolve", 20, null, {
    focusMode: "research_escalation",
    batchBudgetProfile: {
      batchSizeDelta: 1,
      maxRoundsDelta: 1
    }
  });
  assert.equal(budget.batchSize, 5);
  assert.equal(budget.maxRounds, 6);
  assert.equal(budget.schedulingProfileApplied, true);
  assert.deepEqual(
    budget.schedulingProfileSource,
    ["cycle_research_escalation_batch", "cycle_research_escalation_rounds"]
  );
});

test("autonomous queue 构建会把 cycle execution steering 预算写进队列摘要", () => {
  const queue = buildAutonomousStageTaskQueue(
    "evidence_resolve",
    {
      evidenceWriteback: {
        candidateTaskQueue: Array.from({ length: 20 }, (_, index) => ({
          queueItemId: `q_research_${index + 1}`,
          queueKind: "evidence_gap_resolution",
          candidateId: `cand_research_${index + 1}`,
          priority: index < 8 ? "P1" : "P2",
          reviewPriorityScore: 0.92 - (index * 0.01),
          confidenceScore: 0.36,
          statement: `需要补证的候选 ${index + 1}`,
          publicWebResearchAllowed: true,
          acquisitionMode: "public_web_first"
        }))
      }
    },
    null,
    null,
    {
      focusMode: "research_escalation",
      batchBudgetProfile: {
        batchSizeDelta: 1,
        maxRoundsDelta: 1
      }
    }
  );
  assert.equal(queue.selectionSummary?.budget?.batchSize, 5);
  assert.equal(queue.selectionSummary?.budget?.maxRounds, 6);
  assert.deepEqual(
    queue.selectionSummary?.budget?.schedulingProfileSource,
    ["cycle_research_escalation_batch", "cycle_research_escalation_rounds"]
  );
});

test("orchestration kernel 会基于写回队列裁出自动任务窗口", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q1",
          queueKind: "evidence_gap_resolution",
          publicWebResearchAllowed: true,
          statement: "核查公开规则"
        },
        {
          queueItemId: "q2",
          queueKind: "conflict_review",
          acquisitionMode: "local_compare_first",
          statement: "对比内部版本"
        },
        {
          queueItemId: "q3",
          queueKind: "boundary_clarification",
          acquisitionMode: "internal_definition_first",
          publicWebResearchAllowed: true,
          requiresInternalMaterial: true,
          statement: "澄清业务边界"
        }
      ]
    }
  });

  assert.equal(queue.length, 3);
  const window = buildAgentTaskWindow("evidence_resolve", queue, 0, 1, 2);
  assert.equal(window.stageId, "evidence_resolve");
  assert.equal(window.roundIndex, 1);
  assert.equal(window.roundCount, 2);
  assert.equal(window.batchItems.length, 1);
  assert.equal(window.batchItems[0].queueItemId, "q3");
  assert.equal(window.batchItems[0].automationDisposition, undefined);
});

test("orchestration kernel 会在写回队列未覆盖时直接消费 governanceLoopRef 生成自治队列", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: []
    },
    semanticGrading: {
      semanticGrading: {
        gradedCandidates: [
          {
            candidateId: "cand_loop_1",
            candidateType: "rule",
            statement: "需要补公开证据后再推进。",
            sourceId: "src_loop_1",
            chunkId: "chk_loop_1",
            reviewPriorityScore: 0.91,
            reviewPriorityBand: "critical",
            confidenceScore: 0.36,
            confidenceBand: "low",
            sourceAuthorityScore: 0.58,
            authorityLevel: "B",
            sourceRefs: [
              {
                sourceId: "src_loop_1",
                chunkId: "chk_loop_1",
                title: "资料一"
              }
            ]
          }
        ]
      }
    },
    buildStrategy: {
      candidateDecisions: [
        {
          candidateId: "cand_loop_1",
          candidateType: "rule",
          authorityLevel: "B",
          statementDigest: "需要补公开证据后再推进。",
          reasons: ["当前治理循环要求继续补证据。"],
          sourceRefs: [
            {
              sourceId: "src_loop_1",
              chunkId: "chk_loop_1",
              title: "资料一"
            }
          ],
          governanceLoopRef: {
            entryId: "kb_entry_loop_1",
            candidateId: "cand_loop_1",
            maturityScore: 0.84,
            maturityBand: "high",
            promotionClass: "blocked",
            nextStageHint: "evidence_resolution",
            autonomousSuitability: "agent_resolution_candidate",
            promotionReasonCodes: ["needs_evidence", "high_authority_source"],
            currentStage: "evidence_resolution",
            loopState: "active",
            nextAction: "resolve_evidence",
            nextActionOwner: "agent_autonomous",
            automationDisposition: "auto_execute",
            automationAction: "search_public_evidence",
            eligibleForAutonomousLoop: true,
            needsHumanAfterAutomation: true,
            priority: "P1",
            queueKinds: ["evidence_gap_resolution"]
          }
        }
      ]
    }
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].queueItemId, "glq_cand_loop_1_evidence_gap_resolution");
  assert.equal(queue[0].queueKind, "evidence_gap_resolution");
  assert.equal(queue[0].candidateId, "cand_loop_1");
  assert.equal(queue[0].automationDisposition, "auto_execute");
  assert.equal(queue[0].automationAction, "search_public_evidence");
  assert.equal(queue[0].eligibleForAutonomousLoop, true);
  assert.equal(queue[0].needsHumanAfterAutomation, true);
  assert.equal(queue[0].maturityScore, 0.84);
  assert.equal(queue[0].maturityBand, "high");
  assert.equal(queue[0].promotionClass, "blocked");
  assert.equal(queue[0].nextStageHint, "evidence_resolution");
  assert.equal(queue[0].autonomousSuitability, "agent_resolution_candidate");
  assert.deepEqual(queue[0].promotionReasonCodes, ["needs_evidence", "high_authority_source"]);
  assert.equal(queue.selectionSummary.mode, "passthrough");
});

test("orchestration kernel 会优先读取 governanceLoopRef 里的 canonical task 投影信息", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: []
    },
    semanticGrading: {
      semanticGrading: {
        gradedCandidates: [
          {
            candidateId: "cand_loop_taskref_1",
            candidateType: "rule",
            statement: "需要先由 agent 整理内部定义，再交给人工确认。",
            sourceId: "src_loop_taskref_1",
            chunkId: "chk_loop_taskref_1"
          }
        ]
      }
    },
    buildStrategy: {
      candidateDecisions: [
        {
          candidateId: "cand_loop_taskref_1",
          candidateType: "rule",
          statementDigest: "需要先由 agent 整理内部定义，再交给人工确认。",
          governanceLoopRef: {
            entryId: "kb_entry_loop_taskref_1",
            candidateId: "cand_loop_taskref_1",
            currentStage: "boundary_clarification",
            loopState: "active",
            queueKinds: ["boundary_clarification"],
            taskRefs: [
              {
                taskId: "frontchain_evq_loop_taskref_1",
                queueItemId: "evq_loop_taskref_1",
                queueKind: "boundary_clarification",
                taskType: "boundary_clarification_task",
                taskState: "queued",
                nextActionOwner: "agent_prepare_then_human",
                queueSource: "candidate_task_queue"
              }
            ]
          }
        }
      ]
    }
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].queueKind, "boundary_clarification");
  assert.equal(queue[0].nextActionOwner, "agent_prepare_then_human");
  assert.equal(queue[0].eligibleForAutonomousLoop, true);
  assert.equal(queue[0].needsHumanAfterAutomation, true);
  assert.equal(queue[0].acquisitionMode, "internal_definition_first");
});

test("orchestration kernel 在 candidate 已有 canonical task 时不会再从 governanceLoopRef 为同 candidate 派生任务", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          taskId: "frontchain_evq_cand_dup_1",
          taskType: "evidence_resolution_task",
          taskState: "ready",
          queueItemId: "evq_cand_dup_1",
          queueSource: "candidate_task_queue",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_dup_1",
          priority: "P1",
          reviewPriorityScore: 0.92,
          confidenceScore: 0.34,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "以 canonical task 为准"
        }
      ]
    },
    semanticGrading: {
      semanticGrading: {
        gradedCandidates: [
          {
            candidateId: "cand_dup_1",
            candidateType: "rule",
            statement: "治理循环也想继续推进它",
            sourceId: "src_dup_1",
            chunkId: "chk_dup_1"
          }
        ]
      }
    },
    buildStrategy: {
      candidateDecisions: [
        {
          candidateId: "cand_dup_1",
          candidateType: "rule",
          statementDigest: "治理循环也想继续推进它",
          governanceLoopRef: {
            entryId: "kb_entry_dup_1",
            candidateId: "cand_dup_1",
            currentStage: "conflict_review",
            loopState: "active",
            nextAction: "review_conflict",
            nextActionOwner: "agent_autonomous",
            automationDisposition: "auto_execute",
            automationAction: "human_conflict_review",
            eligibleForAutonomousLoop: true,
            needsHumanAfterAutomation: true,
            priority: "P1",
            queueKinds: ["conflict_review"]
          }
        }
      ]
    }
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].queueItemId, "evq_cand_dup_1");
  assert.equal(queue[0].queueSource, "candidate_task_queue");
});

test("orchestration kernel 只会在阶段没有 canonical task 时才启用 governanceLoopRef 补位", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          taskId: "frontchain_evq_ready_1",
          taskType: "evidence_resolution_task",
          taskState: "queued",
          queueItemId: "evq_ready_1",
          queueSource: "candidate_task_queue",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_ready_1",
          priority: "P2",
          statement: "当前阶段已有 canonical evidence task"
        }
      ]
    },
    buildStrategy: {
      candidateDecisions: [
        {
          candidateId: "cand_missing_1",
          candidateType: "rule",
          statementDigest: "治理循环希望额外补一个边界项",
          governanceLoopRef: {
            entryId: "kb_entry_missing_1",
            candidateId: "cand_missing_1",
            currentStage: "boundary_clarification",
            loopState: "active",
            nextAction: "clarify_boundary",
            nextActionOwner: "agent_prepare_then_human",
            automationDisposition: "auto_prepare_then_human",
            automationAction: "clarify_boundary",
            eligibleForAutonomousLoop: true,
            needsHumanAfterAutomation: true,
            priority: "P1",
            queueKinds: ["boundary_clarification"]
          }
        }
      ]
    }
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].queueItemId, "evq_ready_1");
  assert.equal(queue.some((item) => item.queueItemId.startsWith("glq_")), false);
});

test("orchestration kernel 会把公开联网补证项路由到 Web 证据角色", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_web_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_web_1",
          priority: "P1",
          reviewPriorityScore: 0.93,
          confidenceScore: 0.31,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "需要补充公开权威网页证据"
        }
      ]
    }
  });
  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 0,
    roundCount: 1,
    batchSize: 1
  });
  const roleExecutionPlan = resolveStageRoleExecutionPlan({
    stage: {
      stageId: "evidence_resolve",
      taskType: "evidence_resolve"
    },
    agentTaskWindow
  });

  assert.equal(agentTaskWindow.batchItems[0].roleHint, "web_evidence_researcher");
  assert.equal(agentTaskWindow.dominantRoleHint, "web_evidence_researcher");
  assert.equal(roleExecutionPlan.profile, "evidence_resolve_web");
});

test("orchestration kernel 会优先处理成熟度更高且自治适配度更强的补证项", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_manual_low_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_manual_low_1",
          priority: "P1",
          reviewPriorityScore: 0.95,
          confidenceScore: 0.31,
          maturityScore: 0.52,
          maturityBand: "medium",
          promotionClass: "blocked",
          nextStageHint: "evidence_resolution",
          autonomousSuitability: "human_only",
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "human_only",
          automationDisposition: "human_only",
          statement: "需要人工兜住的补证项"
        },
        {
          queueItemId: "q_auto_high_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_auto_high_1",
          priority: "P1",
          reviewPriorityScore: 0.88,
          confidenceScore: 0.33,
          maturityScore: 0.86,
          maturityBand: "high",
          promotionClass: "blocked",
          nextStageHint: "evidence_resolution",
          autonomousSuitability: "agent_resolution_candidate",
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "可以自治推进的高成熟补证项"
        }
      ]
    }
  });

  assert.equal(queue[0].queueItemId, "q_auto_high_1");
});

test("orchestration kernel 会优先处理更值得继续投入 LLM 的补证项", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_light_first_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_light_first_1",
          priority: "P1",
          reviewPriorityScore: 0.88,
          confidenceScore: 0.32,
          maturityScore: 0.8,
          maturityBand: "high",
          promotionClass: "blocked",
          nextStageHint: "evidence_resolution",
          autonomousSuitability: "agent_resolution_candidate",
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          llmValueScore: 0.41,
          llmValueBand: "low",
          llmDispatchHint: "use_lightweight_validation_first",
          statement: "先走轻判断更划算的补证项"
        },
        {
          queueItemId: "q_llm_first_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_llm_first_1",
          priority: "P1",
          reviewPriorityScore: 0.88,
          confidenceScore: 0.32,
          maturityScore: 0.8,
          maturityBand: "high",
          promotionClass: "blocked",
          nextStageHint: "evidence_resolution",
          autonomousSuitability: "agent_resolution_candidate",
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          llmValueScore: 0.83,
          llmValueBand: "high",
          llmDispatchHint: "prioritize_llm_resolution",
          statement: "值得优先投入 LLM 的补证项"
        }
      ]
    }
  });

  assert.equal(queue[0].queueItemId, "q_llm_first_1");
  const taskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 0,
    roundCount: 1,
    batchSize: 1
  });
  assert.equal(taskWindow.batchItems[0].queueItemId, "q_llm_first_1");
  assert.equal(taskWindow.batchItems[0].llmDispatchHint, "prioritize_llm_resolution");
  assert.equal(taskWindow.batchItems[0].llmValueBand, "high");
});

test("orchestration kernel 会优先处理来源清晰的远程公开补证项", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_scope_weak_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_scope_weak_1",
          priority: "P1",
          reviewPriorityScore: 0.92,
          confidenceScore: 0.34,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          statement: "需要公开补证但来源边界不清",
          sourceLineageHint: {
            containsRemoteSource: true,
            primaryOriginType: "remote_service",
            primaryConnectorType: "webpage",
            mixedSourceRisk: false,
            scopeCoverageLevel: "partial",
            sourceTrustWeight: 0.95
          }
        },
        {
          queueItemId: "q_remote_clear_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_remote_clear_1",
          priority: "P1",
          reviewPriorityScore: 0.92,
          confidenceScore: 0.34,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          statement: "需要公开补证且来源边界清晰",
          sourceLineageHint: {
            containsRemoteSource: true,
            primaryOriginType: "remote_url",
            primaryConnectorType: "webpage",
            mixedSourceRisk: false,
            scopeCoverageLevel: "full",
            sourceTrustWeight: 0.81
          }
        }
      ]
    }
  });

  assert.equal(queue[0].queueItemId, "q_remote_clear_1");
  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 0,
    roundCount: 1,
    batchSize: 1
  });
  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_remote_clear_1");
  assert.equal(agentTaskWindow.batchItems[0].roleHint, "web_evidence_researcher");
  assert.equal(agentTaskWindow.batchItems[0].sourceLineageHint.scopeCoverageLevel, "full");
});

test("orchestration kernel 会把边界型冲突路由到边界裁定角色", () => {
  const queue = buildAutonomousStageTaskQueue("conflict_review", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_boundary_1",
          queueKind: "conflict_review",
          candidateId: "cand_boundary_1",
          priority: "P1",
          reviewPriorityScore: 0.88,
          confidenceScore: 0.42,
          acquisitionMode: "local_compare_first",
          publicWebResearchAllowed: false,
          statement: "当前候选在适用范围边界上存在分歧",
          reason: "边界口径还没有统一"
        }
      ]
    }
  });
  const agentTaskWindow = buildDynamicAgentTaskWindow("conflict_review", queue, {
    roundIndex: 0,
    roundCount: 1,
    batchSize: 1
  });
  const roleExecutionPlan = resolveStageRoleExecutionPlan({
    stage: {
      stageId: "conflict_review",
      taskType: "conflict_review"
    },
    agentTaskWindow
  });

  assert.equal(agentTaskWindow.batchItems[0].roleHint, "boundary_analyst");
  assert.equal(agentTaskWindow.dominantRoleHint, "boundary_analyst");
  assert.equal(roleExecutionPlan.profile, "conflict_review_boundary");
});

test("orchestration kernel 会把高 LLM 价值的冲突项优先送到冲突裁定角色", () => {
  const queue = buildAutonomousStageTaskQueue("conflict_review", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_conflict_llm_1",
          queueKind: "conflict_review",
          candidateId: "cand_conflict_llm_1",
          priority: "P1",
          reviewPriorityScore: 0.89,
          confidenceScore: 0.41,
          acquisitionMode: "local_compare_first",
          publicWebResearchAllowed: false,
          llmValueScore: 0.86,
          llmValueBand: "high",
          llmDispatchHint: "prioritize_llm_resolution",
          statement: "两组规则在执行条件和结论上互相冲突，需要裁定。"
        },
        {
          queueItemId: "q_boundary_low_1",
          queueKind: "conflict_review",
          candidateId: "cand_boundary_low_1",
          priority: "P1",
          reviewPriorityScore: 0.89,
          confidenceScore: 0.41,
          acquisitionMode: "local_compare_first",
          publicWebResearchAllowed: false,
          llmValueScore: 0.38,
          llmValueBand: "low",
          llmDispatchHint: "use_lightweight_validation_first",
          statement: "当前口径在适用范围边界上还有一些歧义。"
        }
      ]
    }
  });
  const agentTaskWindow = buildDynamicAgentTaskWindow("conflict_review", queue, {
    roundIndex: 0,
    roundCount: 1,
    batchSize: 1
  });

  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_conflict_llm_1");
  assert.equal(agentTaskWindow.batchItems[0].roleHint, "conflict_arbiter");
  assert.equal(agentTaskWindow.dominantRoleHint, "conflict_arbiter");
  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.targetRoleHint, "conflict_arbiter");
});

test("orchestration kernel 会把混合来源冲突优先送到边界裁定 lane", () => {
  const queue = buildAutonomousStageTaskQueue("conflict_review", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_conflict_mixed_1",
          queueKind: "conflict_review",
          candidateId: "cand_conflict_mixed_1",
          priority: "P1",
          reviewPriorityScore: 0.78,
          confidenceScore: 0.41,
          acquisitionMode: "local_compare_first",
          publicWebResearchAllowed: false,
          statement: "公开资料与内部资料在适用范围上冲突",
          reason: "需要先判断是否属于边界差异",
          sourceLineageHint: {
            containsRemoteSource: true,
            containsLocalSource: true,
            primaryOriginType: "remote_service",
            primaryConnectorType: "webpage",
            mixedSourceRisk: true,
            scopeCoverageLevel: "partial",
            sourceTrustWeight: 0.62
          }
        }
      ]
    }
  });
  const agentTaskWindow = buildDynamicAgentTaskWindow("conflict_review", queue, {
    roundIndex: 0,
    roundCount: 1,
    batchSize: 1
  });

  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_conflict_mixed_1");
  assert.equal(agentTaskWindow.batchItems[0].roleHint, "boundary_analyst");
  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.targetRoleHint, "boundary_analyst");
});

test("orchestration kernel 会在 Web lane 连续主导后把轻判断优先的内部项切给内部证据角色", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_internal_llm_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_internal_llm_1",
          priority: "P1",
          reviewPriorityScore: 0.87,
          confidenceScore: 0.33,
          maturityScore: 0.8,
          maturityBand: "high",
          promotionClass: "blocked",
          nextStageHint: "evidence_resolution",
          autonomousSuitability: "agent_prepare_then_human",
          acquisitionMode: "internal_material_first",
          requiresInternalMaterial: true,
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_prepare_then_human",
          automationDisposition: "auto_prepare_then_human",
          llmValueScore: 0.44,
          llmValueBand: "low",
          llmDispatchHint: "use_lightweight_validation_first",
          statement: "先整理内部制度定义，再决定后续补证方向。"
        },
        {
          queueItemId: "q_web_llm_2",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_web_llm_2",
          priority: "P1",
          reviewPriorityScore: 0.79,
          confidenceScore: 0.33,
          maturityScore: 0.72,
          maturityBand: "medium",
          promotionClass: "blocked",
          nextStageHint: "evidence_resolution",
          autonomousSuitability: "agent_resolution_candidate",
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          llmValueScore: 0.42,
          llmValueBand: "low",
          llmDispatchHint: "neutral",
          statement: "需要补充公开资料旁证。"
        }
      ]
    }
  });
  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 1,
    roundCount: 2,
    batchSize: 1,
    previousDominantRoleHint: "web_evidence_researcher",
    roleHistory: ["web_evidence_researcher", "web_evidence_researcher"]
  });

  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_internal_llm_1");
  assert.equal(agentTaskWindow.batchItems[0].roleHint, "internal_evidence_analyst");
  assert.equal(agentTaskWindow.dominantRoleHint, "internal_evidence_analyst");
});

test("orchestration kernel 会在连续同角色后切换到下一条更合适的 lane", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_internal_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_internal_1",
          priority: "P1",
          reviewPriorityScore: 0.95,
          confidenceScore: 0.25,
          acquisitionMode: "internal_material_first",
          requiresInternalMaterial: true,
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_prepare_then_human",
          automationDisposition: "auto_prepare_then_human",
          statement: "优先整理内部材料"
        },
        {
          queueItemId: "q_web_2",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_web_2",
          priority: "P1",
          reviewPriorityScore: 0.91,
          confidenceScore: 0.32,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "补充公开网页证据"
        }
      ]
    }
  });
  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 1,
    roundCount: 2,
    batchSize: 1,
    previousDominantRoleHint: "internal_evidence_analyst",
    roleHistory: ["internal_evidence_analyst"]
  });

  assert.equal(agentTaskWindow.dominantRoleHint, "web_evidence_researcher");
  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.targetRoleHint, "web_evidence_researcher");
  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_web_2");
});

test("orchestration kernel 在 boundary lane 连续多轮主导后会让公开补证 lane 轮上来", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_boundary_1",
          queueKind: "boundary_clarification",
          candidateId: "cand_boundary_1",
          priority: "P1",
          reviewPriorityScore: 0.96,
          confidenceScore: 0.24,
          acquisitionMode: "internal_definition_first",
          requiresInternalMaterial: true,
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_prepare_then_human",
          automationDisposition: "auto_prepare_then_human",
          statement: "边界澄清一"
        },
        {
          queueItemId: "q_boundary_2",
          queueKind: "boundary_clarification",
          candidateId: "cand_boundary_2",
          priority: "P1",
          reviewPriorityScore: 0.94,
          confidenceScore: 0.26,
          acquisitionMode: "internal_definition_first",
          requiresInternalMaterial: true,
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_prepare_then_human",
          automationDisposition: "auto_prepare_then_human",
          statement: "边界澄清二"
        },
        {
          queueItemId: "q_web_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_web_1",
          priority: "P1",
          reviewPriorityScore: 0.86,
          confidenceScore: 0.31,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "公开补证一"
        }
      ]
    }
  });

  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 2,
    roundCount: 4,
    batchSize: 1,
    previousDominantRoleHint: "boundary_analyst",
    roleHistory: ["boundary_analyst", "boundary_analyst"]
  });

  assert.equal(agentTaskWindow.dominantRoleHint, "web_evidence_researcher");
  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.targetRoleHint, "web_evidence_researcher");
  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_web_1");
});

test("orchestration kernel 在主动切换目标 lane 后仍会用剩余槽位补回原高优先 lane", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_boundary_1",
          queueKind: "boundary_clarification",
          candidateId: "cand_boundary_1",
          priority: "P1",
          reviewPriorityScore: 0.96,
          confidenceScore: 0.24,
          acquisitionMode: "internal_definition_first",
          requiresInternalMaterial: true,
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_prepare_then_human",
          automationDisposition: "auto_prepare_then_human",
          statement: "边界澄清一"
        },
        {
          queueItemId: "q_boundary_2",
          queueKind: "boundary_clarification",
          candidateId: "cand_boundary_2",
          priority: "P1",
          reviewPriorityScore: 0.94,
          confidenceScore: 0.26,
          acquisitionMode: "internal_definition_first",
          requiresInternalMaterial: true,
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_prepare_then_human",
          automationDisposition: "auto_prepare_then_human",
          statement: "边界澄清二"
        },
        {
          queueItemId: "q_web_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_web_1",
          priority: "P1",
          reviewPriorityScore: 0.86,
          confidenceScore: 0.31,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "公开补证一"
        }
      ]
    }
  });

  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 2,
    roundCount: 4,
    batchSize: 2,
    previousDominantRoleHint: "boundary_analyst",
    roleHistory: ["boundary_analyst", "boundary_analyst"]
  });

  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.targetRoleHint, "web_evidence_researcher");
  assert.equal(
    ["repeat_pressure_high_value_rotation", "dispatch_score_role_shift"].includes(
      agentTaskWindow.queueSummary.dispatchSummary.decisionReasonCode
    ),
    true
  );
  assert.deepEqual(agentTaskWindow.batchItems.map((item) => item.queueItemId), ["q_web_1", "q_boundary_1"]);
});

test("orchestration kernel 在冲突复核后半轮次会从边界 lane 轮换到真正冲突裁定 lane", () => {
  const queue = buildAutonomousStageTaskQueue("conflict_review", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_conflict_boundary_1",
          queueKind: "conflict_review",
          candidateId: "cand_conflict_boundary_1",
          priority: "P1",
          reviewPriorityScore: 0.96,
          reviewPriorityBand: "critical",
          confidenceScore: 0.33,
          acquisitionMode: "local_compare_first",
          publicWebResearchAllowed: false,
          requiresInternalMaterial: true,
          nextActionOwner: "agent_prepare_then_human",
          automationDisposition: "auto_prepare_then_human",
          statement: "当前分歧主要集中在适用范围边界",
          reason: "边界定义仍然不统一",
          sourceLineageHint: {
            containsRemoteSource: true,
            containsLocalSource: true,
            primaryOriginType: "remote_service",
            primaryConnectorType: "webpage",
            mixedSourceRisk: true,
            scopeCoverageLevel: "partial",
            sourceTrustWeight: 0.66
          }
        },
        {
          queueItemId: "q_conflict_decision_1",
          queueKind: "conflict_review",
          candidateId: "cand_conflict_decision_1",
          priority: "P1",
          reviewPriorityScore: 0.72,
          confidenceScore: 0.29,
          maturityScore: 0.7,
          maturityBand: "medium",
          promotionClass: "blocked",
          nextStageHint: "conflict_review",
          autonomousSuitability: "autonomous_ready",
          acquisitionMode: "local_compare_first",
          publicWebResearchAllowed: false,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          statement: "证据已经够用，可以直接做冲突裁定",
          reason: "需要判断是否为真实冲突而不是边界差异"
        }
      ]
    }
  });

  const agentTaskWindow = buildDynamicAgentTaskWindow("conflict_review", queue, {
    roundIndex: 2,
    roundCount: 4,
    batchSize: 1,
    previousDominantRoleHint: "boundary_analyst",
    roleHistory: ["boundary_analyst", "boundary_analyst"]
  });

  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.targetRoleHint, "conflict_arbiter");
  assert.equal(
    ["repeat_pressure_high_value_rotation", "dispatch_score_role_shift"].includes(
      agentTaskWindow.queueSummary.dispatchSummary.decisionReasonCode
    ),
    true
  );
  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_conflict_decision_1");
  assert.equal(agentTaskWindow.batchItems[0].roleHint, "conflict_arbiter");
});

test("orchestration kernel 会在连续净进展走弱时主动切到另一条 lane", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_decay_web_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_decay_web_1",
          priority: "P1",
          reviewPriorityScore: 0.9,
          confidenceScore: 0.28,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "继续公开补证"
        },
        {
          queueItemId: "q_decay_web_2",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_decay_web_2",
          priority: "P2",
          reviewPriorityScore: 0.82,
          confidenceScore: 0.3,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "继续公开补证二"
        },
        {
          queueItemId: "q_decay_internal_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_decay_internal_1",
          priority: "P1",
          reviewPriorityScore: 0.86,
          confidenceScore: 0.35,
          acquisitionMode: "internal_definition_first",
          requiresInternalMaterial: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "check_internal_material",
          statement: "转向内部材料核查"
        }
      ]
    }
  });

  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 2,
    roundCount: 4,
    batchSize: 1,
    previousDominantRoleHint: "web_evidence_researcher",
    roleHistory: ["web_evidence_researcher", "web_evidence_researcher", "web_evidence_researcher"],
    priorRoundResults: [
      {
        roundIndex: 1,
        requestSummary: {
          dominantRoleHint: "web_evidence_researcher"
        },
        carryForwardProgressedItemCount: 2
      },
      {
        roundIndex: 2,
        requestSummary: {
          dominantRoleHint: "web_evidence_researcher"
        },
        carryForwardProgressedItemCount: 1
      }
    ]
  });

  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.targetRoleHint, "internal_evidence_analyst");
  assert.equal(
    ["progress_decay_rotation", "dispatch_score_role_shift"].includes(
      agentTaskWindow.queueSummary.dispatchSummary.decisionReasonCode
    ),
    true
  );
  assert.deepEqual(agentTaskWindow.queueSummary.dispatchSummary.decayingRoleHints, ["web_evidence_researcher"]);
  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_decay_internal_1");
});

test("orchestration kernel 会在跨轮记忆下优先跳过刚处理过的同候选项", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_web_repeat_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_repeat_1",
          priority: "P1",
          reviewPriorityScore: 0.92,
          confidenceScore: 0.28,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "刚处理过的公开补证项"
        },
        {
          queueItemId: "q_web_fresh_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_fresh_1",
          priority: "P1",
          reviewPriorityScore: 0.88,
          confidenceScore: 0.31,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "新的公开补证项"
        }
      ]
    }
  });

  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 1,
    roundCount: 3,
    batchSize: 1,
    previousDominantRoleHint: "web_evidence_researcher",
    roleHistory: ["web_evidence_researcher"],
    recentHandledQueueItemIds: ["q_web_repeat_1"],
    recentHandledCandidateIds: ["cand_repeat_1"]
  });

  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_web_fresh_1");
  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.recentHandledQueueItemCount, 1);
  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.recentHandledCandidateCount, 1);
});

test("orchestration kernel 会优先继续推进已经出现净进展的回提项", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_progressing_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_progressing_1",
          priority: "P1",
          reviewPriorityScore: 0.86,
          confidenceScore: 0.29,
          carryForwardRoundCount: 1,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          recentProgressScore: 0.88,
          recentProgressSignals: ["high_authority_evidence_increased"],
          statement: "已经搜到高权威线索但仍未闭环的条目"
        },
        {
          queueItemId: "q_stalled_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_stalled_1",
          priority: "P1",
          reviewPriorityScore: 0.9,
          confidenceScore: 0.29,
          carryForwardRoundCount: 1,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "重复处理但还没拿到有效进展的条目"
        }
      ]
    }
  });

  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 2,
    roundCount: 4,
    batchSize: 1,
    previousDominantRoleHint: "web_evidence_researcher",
    roleHistory: ["web_evidence_researcher", "web_evidence_researcher"]
  });

  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_progressing_1");
  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.laneSummaries[0].recentProgressItemCount > 0, true);
});

test("orchestration kernel 会优先处理执行策略明确点名的候选", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_general_high_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_general_high_1",
          priority: "P1",
          reviewPriorityScore: 0.95,
          confidenceScore: 0.28,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "泛化排序下会更靠前的条目"
        },
        {
          queueItemId: "q_targeted_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_targeted_1",
          priority: "P2",
          reviewPriorityScore: 0.62,
          confidenceScore: 0.31,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "上一轮已经明确点名优先继续推进的条目"
        }
      ]
    }
  });

  const agentTaskWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 1,
    roundCount: 3,
    batchSize: 1,
    previousDominantRoleHint: "web_evidence_researcher",
    roleHistory: ["web_evidence_researcher"],
    prioritizedCandidateActions: [
      {
        candidateId: "cand_targeted_1",
        queueItemId: "q_targeted_1",
        suggestedActionId: "resolve_evidence_gaps",
        rankOrder: 1,
        rankScore: 0.93
      }
    ]
  });

  assert.equal(agentTaskWindow.batchItems[0].queueItemId, "q_targeted_1");
  assert.equal(agentTaskWindow.queueSummary.dispatchSummary.prioritizedCandidateCount, 1);
});

test("orchestration kernel 会把上一轮公开补证进展转成下一轮角色偏好", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_internal_bias_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_internal_bias_1",
          priority: "P1",
          reviewPriorityScore: 0.99,
          reviewPriorityBand: "critical",
          confidenceScore: 0.22,
          maturityScore: 0.95,
          maturityBand: "high",
          nextStageHint: "human_decision",
          acquisitionMode: "internal_definition_first",
          requiresInternalMaterial: true,
          nextActionOwner: "agent_prepare_then_human",
          automationDisposition: "auto_prepare_then_human",
          statement: "先整理内部制度证据"
        },
        {
          queueItemId: "q_web_bias_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_web_bias_1",
          priority: "P1",
          reviewPriorityScore: 0.65,
          confidenceScore: 0.31,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          automationAction: "search_public_evidence",
          statement: "继续补高权威公开证据"
        }
      ]
    }
  });

  const baselineWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 1,
    roundCount: 3,
    batchSize: 1,
    previousDominantRoleHint: "internal_evidence_analyst",
    roleHistory: ["internal_evidence_analyst"]
  });
  assert.equal(baselineWindow.batchItems[0].queueItemId, "q_internal_bias_1");

  const progressGuidedWindow = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    roundIndex: 1,
    roundCount: 3,
    batchSize: 1,
    previousDominantRoleHint: "internal_evidence_analyst",
    roleHistory: ["internal_evidence_analyst"],
    recentProgressSignals: ["high_authority_evidence_increased", "research_findings_collected"]
  });

  assert.equal(progressGuidedWindow.batchItems[0].queueItemId, "q_web_bias_1");
  assert.equal(progressGuidedWindow.queueSummary.dispatchSummary.targetRoleHint, "web_evidence_researcher");
  assert.equal(progressGuidedWindow.queueSummary.dispatchSummary.recentProgressRoleHint, "web_evidence_researcher");
  assert.equal(progressGuidedWindow.queueSummary.dispatchSummary.decisionReasonCode, "recent_progress_guided_shift");
});

test("orchestration kernel 会把上一轮冲突裁定进展转成下一轮冲突角色偏好", () => {
  const queue = buildAutonomousStageTaskQueue("conflict_review", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q_conflict_boundary_bias_1",
          queueKind: "conflict_review",
          candidateId: "cand_conflict_boundary_bias_1",
          priority: "P1",
          reviewPriorityScore: 0.96,
          reviewPriorityBand: "critical",
          confidenceScore: 0.26,
          acquisitionMode: "local_compare_first",
          requiresInternalMaterial: true,
          nextActionOwner: "agent_prepare_then_human",
          automationDisposition: "auto_prepare_then_human",
          statement: "冲突集中在口径边界差异",
          reason: "边界解释仍不统一",
          sourceLineageHint: {
            containsRemoteSource: true,
            containsLocalSource: true,
            mixedSourceRisk: true,
            scopeCoverageLevel: "partial"
          }
        },
        {
          queueItemId: "q_conflict_decision_bias_1",
          queueKind: "conflict_review",
          candidateId: "cand_conflict_decision_bias_1",
          priority: "P1",
          reviewPriorityScore: 0.7,
          confidenceScore: 0.31,
          maturityScore: 0.72,
          maturityBand: "medium",
          promotionClass: "blocked",
          nextStageHint: "conflict_review",
          autonomousSuitability: "autonomous_ready",
          nextActionOwner: "agent_autonomous",
          automationDisposition: "auto_execute",
          statement: "证据基本齐了，可以进入正式冲突裁定"
        }
      ]
    }
  });

  const baselineWindow = buildDynamicAgentTaskWindow("conflict_review", queue, {
    roundIndex: 1,
    roundCount: 3,
    batchSize: 1,
    previousDominantRoleHint: "boundary_analyst",
    roleHistory: ["boundary_analyst"]
  });
  assert.equal(baselineWindow.batchItems[0].queueItemId, "q_conflict_boundary_bias_1");

  const progressGuidedWindow = buildDynamicAgentTaskWindow("conflict_review", queue, {
    roundIndex: 1,
    roundCount: 3,
    batchSize: 1,
    previousDominantRoleHint: "boundary_analyst",
    roleHistory: ["boundary_analyst"],
    recentProgressSignals: ["conflict_scope_confirmed", "arbitration_path_defined"]
  });

  assert.equal(progressGuidedWindow.batchItems[0].queueItemId, "q_conflict_decision_bias_1");
  assert.equal(progressGuidedWindow.queueSummary.dispatchSummary.targetRoleHint, "conflict_arbiter");
  assert.equal(progressGuidedWindow.queueSummary.dispatchSummary.recentProgressRoleHint, "conflict_arbiter");
  assert.equal(
    ["recent_progress_guided_shift", "dispatch_score_role_shift"].includes(
      progressGuidedWindow.queueSummary.dispatchSummary.decisionReasonCode
    ),
    true
  );
});

test("orchestration kernel 在当前预算可覆盖时不会为了 weighted 提前缩圈", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_1",
          priority: "P2",
          reviewPriorityScore: 0.91,
          confidenceScore: 0.32,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          statement: "高优先级证据缺口 1"
        },
        {
          queueItemId: "q2",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_2",
          priority: "P2",
          reviewPriorityScore: 0.82,
          confidenceScore: 0.4,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          statement: "高优先级证据缺口 2"
        },
        {
          queueItemId: "q3",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_3",
          priority: "P3",
          reviewPriorityScore: 0.61,
          confidenceScore: 0.5,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          statement: "中优先级证据缺口"
        },
        {
          queueItemId: "q4",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_4",
          priority: "P3",
          reviewPriorityScore: 0.22,
          confidenceScore: 0.88,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          statement: "低优先级证据缺口"
        },
        {
          queueItemId: "q5",
          queueKind: "boundary_clarification",
          candidateId: "cand_5",
          priority: "P2",
          reviewPriorityScore: 0.67,
          confidenceScore: 0.46,
          acquisitionMode: "internal_definition_first",
          requiresInternalMaterial: true,
          publicWebResearchAllowed: false,
          statement: "需要内部澄清边界"
        },
        {
          queueItemId: "q6",
          queueKind: "conflict_review",
          candidateId: "cand_6",
          priority: "P1",
          reviewPriorityScore: 0.48,
          confidenceScore: 0.52,
          acquisitionMode: "local_compare_first",
          publicWebResearchAllowed: false,
          statement: "必须先本地比对的冲突项"
        },
        {
          queueItemId: "q7",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_7",
          priority: "P3",
          reviewPriorityScore: 0.18,
          confidenceScore: 0.93,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          statement: "低优先级证据缺口 2"
        },
        {
          queueItemId: "q8",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_8",
          priority: "P3",
          reviewPriorityScore: 0.15,
          confidenceScore: 0.95,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          statement: "低优先级证据缺口 3"
        },
        {
          queueItemId: "q9",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_9",
          priority: "P3",
          reviewPriorityScore: 0.11,
          confidenceScore: 0.97,
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true,
          statement: "低优先级证据缺口 4"
        }
      ]
    }
  });

  assert.equal(queue.length, 9);
  assert.deepEqual(queue.map((item) => item.queueItemId).slice(0, 5), ["q5", "q1", "q2", "q3", "q4"]);
  assert.equal(queue.selectionSummary.mode, "passthrough");
  assert.equal(queue.selectionSummary.totalItemCount, 9);
  assert.equal(queue.selectionSummary.selectedItemCount, 9);
  assert.equal(queue.selectionSummary.skippedItemCount, 0);

  const window = buildAgentTaskWindow("evidence_resolve", queue, 0, 8, 1);
  assert.equal(window.batchItems[0].queueItemId, "q5");
  assert.equal(window.batchItems[0].reviewPriorityScore, 0.67);
  assert.equal(typeof window.batchItems[0].maturityScore, "number");
  assert.equal(Array.isArray(window.batchItems[0].promotionReasonCodes), true);
  assert.equal(window.batchItems[1].queueItemId, "q1");
  assert.equal(window.batchItems[4].queueItemId, "q4");
  assert.equal(window.batchItems[4].queueRank, 5);
  assert.equal(window.queueSummary.autoExecutableItemCount >= 0, true);
  assert.equal(window.queueSummary.selectionSummary.mode, "passthrough");
});

test("orchestration kernel 会让 evidence_resolve 大队列突破原来的 32 项上限", () => {
  const candidateTaskQueue = Array.from({ length: 40 }, (_, index) => ({
    queueItemId: `eq_${index + 1}`,
    queueKind: "evidence_gap_resolution",
    candidateId: `cand_eq_${index + 1}`,
    priority: "P2",
    reviewPriorityScore: 0.92,
    confidenceScore: 0.34,
    acquisitionMode: "public_web_first",
    publicWebResearchAllowed: true,
    statement: `大队列证据缺口 ${index + 1}`
  }));
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: { candidateTaskQueue }
  });

  assert.equal(queue.length, 40);
  assert.equal(queue.selectionSummary.maxProcessableCount >= 40, true);
  assert.equal(
    queue.selectionSummary.budget.batchSize > 8 || queue.selectionSummary.budget.maxRounds > 4,
    true
  );
  assert.equal(queue.selectionSummary.budget.maxRounds >= 4, true);
});

test("orchestration kernel 会把 DKB 调度画像挂到选中队列预算摘要上", () => {
  const candidateTaskQueue = Array.from({ length: 12 }, (_, index) => ({
    queueItemId: `sq_${index + 1}`,
    queueKind: "evidence_gap_resolution",
    candidateId: `cand_sq_${index + 1}`,
    priority: "P2",
    reviewPriorityScore: 0.86,
    confidenceScore: 0.41,
    acquisitionMode: "public_web_first",
    publicWebResearchAllowed: true,
    statement: `调度画像测试项 ${index + 1}`
  }));
  const queue = buildAutonomousStageTaskQueue(
    "evidence_resolve",
    {
      evidenceWriteback: { candidateTaskQueue }
    },
    null,
    {
      schemaVersion: "tad_os_dkb_ingestion_scheduling_profile_v1",
      intakeScale: "medium",
      reviewStrategy: "weighted_queue_plus_sampled_review",
      recommendedBatchSize: 12,
      recommendedParallelSlots: 2,
      queuePressureScore: 0.44
    }
  );

  assert.equal(queue.selectionSummary.budget.batchSize, 8);
  assert.equal(queue.selectionSummary.budget.schedulingProfileApplied, true);
  assert.deepEqual(queue.selectionSummary.budget.schedulingProfileSource, ["recommended_batch_size"]);
  assert.equal(queue.selectionSummary.budget.schedulingProfile.recommendedParallelSlots, 2);
});

test("orchestration kernel 会把统一调度摘要挂到 agent task window 与 agent task bus", () => {
  const candidateTaskQueue = [
    {
      queueItemId: "dp_1",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_dp_1",
      priority: "P1",
      reviewPriorityScore: 0.92,
      confidenceScore: 0.31,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      statement: "需要补充公开高权威证据",
      dispatchProfile: {
        llm: {
          valueScore: 0.86,
          valueBand: "high",
          dispatchHint: "prioritize_llm_resolution"
        },
        lifecycle: {
          nextStageHint: "evidence_resolution",
          autonomousSuitability: "agent_resolution_candidate"
        },
        execution: {
          acquisitionMode: "public_web_first",
          publicWebResearchAllowed: true
        },
        sourceLineage: {
          scopeCoverageLevel: "full"
        }
      }
    },
    {
      queueItemId: "dp_2",
      queueKind: "boundary_clarification",
      candidateId: "cand_dp_2",
      priority: "P2",
      reviewPriorityScore: 0.74,
      confidenceScore: 0.45,
      acquisitionMode: "internal_definition_first",
      requiresInternalMaterial: true,
      statement: "需要先澄清适用范围",
      dispatchProfile: {
        llm: {
          valueScore: 0.44,
          valueBand: "medium",
          dispatchHint: "use_lightweight_validation_first"
        },
        lifecycle: {
          nextStageHint: "boundary_clarification",
          autonomousSuitability: "agent_prepare_then_human"
        },
        execution: {
          acquisitionMode: "internal_definition_first",
          requiresInternalMaterial: true,
          nextActionOwner: "agent_prepare_then_human"
        },
        sourceLineage: {
          scopeCoverageLevel: "partial",
          mixedSourceRisk: true
        }
      }
    }
  ];

  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: { candidateTaskQueue }
  });
  const window = buildDynamicAgentTaskWindow("evidence_resolve", queue, {
    batchSize: 2,
    roundIndex: 0,
    roundCount: 1
  });
  const bus = buildFrontchainAgentTaskBus({
    stageId: "evidence_resolve",
    orchestrationId: "orch_dispatch_summary",
    agentTaskWindow: window,
    knowledgeBase: null
  });

  assert.equal(window.queueSummary.dispatchProfileSummary.summarizedItemCount, 2);
  assert.equal(window.queueSummary.dispatchProfileSummary.highLlmValueItemCount, 1);
  assert.equal(window.queueSummary.dispatchProfileSummary.prioritizeLlmResolutionItemCount, 1);
  assert.equal(window.queueSummary.dispatchProfileSummary.lightweightValidationFirstItemCount, 1);
  assert.equal(window.queueSummary.dispatchProfileSummary.publicResearchPreferredItemCount, 1);
  assert.equal(window.queueSummary.dispatchProfileSummary.internalMaterialPreferredItemCount, 1);
  assert.equal(window.queueSummary.dispatchProfileSummary.mixedSourceRiskItemCount, 1);
  assert.equal(window.queueSummary.dispatchProfileSummary.weakScopeCoverageItemCount, 1);
  assert.equal(window.queueSummary.dispatchProfileSummary.dominantDispatchHint, "prioritize_llm_resolution");
  assert.equal(window.queueSummary.dispatchProfileSummary.dominantNextStageHint, "evidence_resolution");
  assert.equal(bus.summary.dispatchProfileSummary.highLlmValueItemCount, 1);
  assert.equal(bus.summary.dispatchProfileSummary.dominantAcquisitionMode, "public_web_first");
});

test("orchestration kernel 会让 conflict_review 大队列突破原来的 24 项上限", () => {
  const candidateTaskQueue = Array.from({ length: 48 }, (_, index) => ({
    queueItemId: `cq_${index + 1}`,
    queueKind: "conflict_review",
    candidateId: `cand_cq_${index + 1}`,
    priority: "P1",
    reviewPriorityScore: 0.9,
    confidenceScore: 0.28,
    acquisitionMode: "local_compare_first",
    publicWebResearchAllowed: false,
    statement: `大队列冲突项 ${index + 1}`
  }));
  const queue = buildAutonomousStageTaskQueue("conflict_review", {
    evidenceWriteback: { candidateTaskQueue }
  });

  assert.equal(queue.length, 40);
  assert.equal(queue.selectionSummary.totalItemCount, 48);
  assert.equal(queue.selectionSummary.maxProcessableCount, 40);
  assert.equal(queue.selectionSummary.selectedItemCount, 40);
  assert.equal(queue.selectionSummary.skippedItemCount, 8);
  assert.equal(queue.selectionSummary.budget.batchSize > 6, true);
  assert.equal(queue.selectionSummary.budget.maxRounds >= 4, true);
});

test("orchestration kernel 会把阶段任务载荷编译成执行无关格式", () => {
  const stages = getOrchestrationStages();
  const payload = buildStageTaskPayload({
    stage: stages[1],
    payload: {
      businessConstraints: "不能动 runtime-v2",
      extraInstructions: "优先看公开资料",
      sourceMode: "local_directory",
      sourceRoot: "docs/domain",
      registryRoot: ".tad/registry",
      topK: 6
    },
    businessGoal: "建立通用企业 pack",
    outputDir: "/tmp/tad-os-demo",
    pipelineResult: {
      pipelineSummary: {
        currentTrustStageKey: "assetBundle",
        currentTrustSnapshot: {
          trustState: "candidate_only",
          nextStage: "human_bundle_review"
        },
        stageTrustSnapshots: {
          semantic: {
            trustState: "ready_for_next_stage",
            nextStage: "pde_build_strategy_draft"
          }
        }
      },
      stageResults: {
        pdeInputContract: { schemaVersion: "tad_os_pde_input_contract_v1" },
        candidate: { candidateSummary: { totalCandidates: 10 } },
        semantic: {
          gradingSummary: { totalCandidates: 10 },
          semanticGrading: {
            trustSnapshot: {
              trustState: "ready_for_next_stage",
              nextStage: "pde_build_strategy_draft"
            }
          }
        },
        strategy: {
          strategySummary: { totalReviewedCandidates: 10 },
          buildStrategyDraft: {
            trustSnapshot: {
              trustState: "ready_for_next_stage",
              nextStage: "dpf_pack_patch_candidate"
            }
          }
        },
        patch: {
          patchCandidateSummary: { candidateChangeCount: 4 },
          patchCandidate: {
            trustSnapshot: {
              trustState: "ready_for_next_stage",
              nextStage: "dpa_pack_blueprint_candidate"
            }
          }
        },
        review: { headline: { title: "需要人工复核" } },
        blueprint: {
          blueprintCandidate: {
            schemaVersion: "dpa_pack_blueprint_candidate_v1",
            trustSnapshot: {
              trustState: "ready_for_next_stage",
              nextStage: "dpa_pack_asset_graph_candidate"
            }
          }
        },
        assetGraph: {
          assetGraphCandidate: {
            graphSummary: { nodeCount: 8 },
            trustSnapshot: {
              trustState: "ready_for_next_stage",
              nextStage: "dpa_pack_asset_bundle_candidate"
            }
          }
        },
        assetBundle: {
          assetBundleCandidate: {
            manifest: { bindingEntries: [] },
            trustSnapshot: {
              trustState: "candidate_only",
              nextStage: "human_bundle_review"
            }
          }
        }
      }
    },
    businessKnowledgeBaseResult: {
      knowledgeBase: {
        knowledgeScope: { tenantId: "tenant_a", projectId: "project_a" },
        trustSnapshot: {
          trustState: "needs_evidence",
          nextStage: "dkb_evidence_resolution"
        }
      }
    },
    evidenceWritebackResult: {
      evidenceWriteback: {
        candidateTaskQueue: [{ queueItemId: "q1" }]
      }
    },
    stageResults: [
      {
        stageId: "evidence_collect",
        taskType: "evidence_collect",
        agentResponse: { profile: "evidence_collect", model: "demo" },
        finalResponseJson: { evidence_summary: "done" }
      }
    ],
    orchestrationStages: stages,
    orchestrationId: "orch_1",
    agentTaskWindow: {
      stageId: "evidence_resolve",
      roundIndex: 1,
      roundCount: 2,
      batchSize: 8,
      queueSummary: { totalItemCount: 12 },
      batchItems: [{ queueItemId: "q1" }]
    }
  });

  assert.equal(payload.taskType, "evidence_resolve");
  assert.equal(payload.businessGoal, "建立通用企业 pack");
  assert.equal(payload.knowledgeBase.knowledgeScope.projectId, "project_a");
  assert.equal(payload.orchestration.orchestrationId, "orch_1");
  assert.equal(payload.orchestration.stageOrder.length, 5);
  assert.equal(payload.trustContext.pipelineCurrentTrustSnapshot.nextStage, "human_bundle_review");
  assert.equal(payload.trustContext.semantic.nextStage, "pde_build_strategy_draft");
  assert.equal(payload.agentTaskWindow.batchItems[0].queueItemId, "q1");
});
