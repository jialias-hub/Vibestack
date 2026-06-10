"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const { createApp } = require("../api/server");
const {
  buildCycleExecutionSteering,
  buildParallelAgentTaskWindows,
  buildStageAdaptiveLlmConfig,
  buildStageDynamicContextAssemblyOverride,
  buildStageSteeredWorkbenchIntent,
  resolveAutonomousParallelLanePlan,
  tuneWebSearchBindingForExecutionSteering
} = require("../api/workbench-hermes-orchestration");
const { createBoundFakeFrontchainAgent } = require("./helpers/fake-frontchain-agent");

function invoke(server, method, targetPath, payload = null) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
      host: "127.0.0.1"
    };

    const response = new EventEmitter();
    response.writeHead = (statusCode, headers) => {
      response.statusCode = statusCode;
      response.headers = headers;
    };
    response.end = (chunk) => {
      const text = chunk ? chunk.toString("utf8") : "";
      const contentType = response.headers?.["Content-Type"] || response.headers?.["content-type"] || "";
      resolve({
        statusCode: response.statusCode,
        text,
        body: text && contentType.includes("json") ? JSON.parse(text) : null
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

test("并行调度会避开同候选的跨槽重复派发并透出调度摘要", () => {
  const activeQueue = [
    {
      queueItemId: "q_boundary_shared",
      queueKind: "boundary_clarification",
      candidateId: "cand_shared",
      priority: "P1",
      reviewPriorityScore: 0.94,
      confidenceScore: 0.32,
      acquisitionMode: "internal_definition_first",
      requiresInternalMaterial: true,
      publicWebResearchAllowed: false,
      statement: "共享候选的边界澄清"
    },
    {
      queueItemId: "q_boundary_other",
      queueKind: "boundary_clarification",
      candidateId: "cand_boundary_other",
      priority: "P1",
      reviewPriorityScore: 0.9,
      confidenceScore: 0.38,
      acquisitionMode: "internal_definition_first",
      requiresInternalMaterial: true,
      publicWebResearchAllowed: false,
      statement: "独立边界候选"
    },
    {
      queueItemId: "q_web_shared",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_shared",
      priority: "P1",
      reviewPriorityScore: 0.88,
      confidenceScore: 0.28,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      statement: "共享候选的公开补证"
    },
    {
      queueItemId: "q_web_other",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_web_other",
      priority: "P1",
      reviewPriorityScore: 0.86,
      confidenceScore: 0.31,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      statement: "独立公开补证候选"
    }
  ];

  const lanePlan = resolveAutonomousParallelLanePlan("evidence_resolve", activeQueue, 4);
  assert.equal(lanePlan.parallelLaneLimit, 2);
  assert.equal(lanePlan.reason, "multi_lane_ready");

  const windows = buildParallelAgentTaskWindows({
    stageId: "evidence_resolve",
    activeQueue,
    roundIndex: 0,
    roundCount: 1,
    batchSize: 4,
    priorRoundResults: [],
    workbenchIntent: null
  });

  assert.equal(windows.length, 2);
  const selectedCandidateIds = windows.flatMap((window) => window.batchItems.map((item) => item.candidateId));
  assert.equal(new Set(selectedCandidateIds).size, selectedCandidateIds.length);
  assert.deepEqual(
    Array.from(new Set(windows[0].queueSummary.dispatchSummary.roundRoleSet)).sort(),
    ["boundary_analyst", "web_evidence_researcher"]
  );
  assert.equal(windows[0].queueSummary.dispatchSummary.parallelSlotCount, 2);
  assert.equal(windows[1].queueSummary.dispatchSummary.parallelSlotIndex, 2);
});

test("并行调度会尊重 DKB 调度画像给出的并发提示", () => {
  const activeQueue = [
    {
      queueItemId: "q_parallel_1",
      queueKind: "boundary_clarification",
      roleHint: "boundary_analyst",
      candidateId: "cand_parallel_1",
      priority: "P1",
      reviewPriorityScore: 0.94,
      confidenceScore: 0.32,
      statement: "边界核查"
    },
    {
      queueItemId: "q_parallel_2",
      queueKind: "evidence_gap_resolution",
      roleHint: "web_evidence_researcher",
      candidateId: "cand_parallel_2",
      priority: "P1",
      reviewPriorityScore: 0.9,
      confidenceScore: 0.28,
      statement: "公开补证"
    },
    {
      queueItemId: "q_parallel_3",
      queueKind: "evidence_gap_resolution",
      roleHint: "web_evidence_researcher",
      candidateId: "cand_parallel_3",
      priority: "P2",
      reviewPriorityScore: 0.86,
      confidenceScore: 0.34,
      statement: "公开补证二"
    },
    {
      queueItemId: "q_parallel_4",
      queueKind: "boundary_clarification",
      roleHint: "boundary_analyst",
      candidateId: "cand_parallel_4",
      priority: "P2",
      reviewPriorityScore: 0.84,
      confidenceScore: 0.36,
      statement: "边界核查二"
    }
  ];

  const lanePlan = resolveAutonomousParallelLanePlan("evidence_resolve", activeQueue, 4, {
    schemaVersion: "tad_os_dkb_ingestion_scheduling_profile_v1",
    intakeScale: "medium",
    reviewStrategy: "weighted_queue_plus_sampled_review",
    recommendedBatchSize: 12,
    recommendedParallelSlots: 1,
    queuePressureScore: 0.4
  });
  assert.equal(lanePlan.parallelLaneLimit, 1);
  assert.equal(lanePlan.hintedParallelSlots, 1);
  assert.equal(lanePlan.schedulingProfile.recommendedParallelSlots, 1);

  const windows = buildParallelAgentTaskWindows({
    stageId: "evidence_resolve",
    activeQueue,
    roundIndex: 0,
    roundCount: 1,
    batchSize: 4,
    schedulingProfile: {
      schemaVersion: "tad_os_dkb_ingestion_scheduling_profile_v1",
      intakeScale: "medium",
      reviewStrategy: "weighted_queue_plus_sampled_review",
      recommendedBatchSize: 12,
      recommendedParallelSlots: 1,
      queuePressureScore: 0.4
    },
    priorRoundResults: [],
    workbenchIntent: null
  });
  assert.equal(windows.length, 1);
  assert.equal(windows[0].parallelLanePlan.hintedParallelSlots, 1);
});

test("并行调度会把循环策略点名的候选优先派进窗口", () => {
  const activeQueue = [
    {
      queueItemId: "q_general_high_1",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_general_high_1",
      priority: "P1",
      reviewPriorityScore: 0.95,
      confidenceScore: 0.28,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      statement: "泛化排序下更靠前的条目"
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
      statement: "上一轮明确点名继续处理的条目"
    }
  ];

  const windows = buildParallelAgentTaskWindows({
    stageId: "evidence_resolve",
    activeQueue,
    roundIndex: 0,
    roundCount: 1,
    batchSize: 1,
    priorRoundResults: [],
    workbenchIntent: null,
    executionSteering: {
      prioritizedCandidateActions: [
        {
          candidateId: "cand_targeted_1",
          queueItemId: "q_targeted_1",
          suggestedActionId: "resolve_evidence_gaps",
          rankOrder: 1,
          rankScore: 0.93
        }
      ]
    }
  });

  assert.equal(windows.length, 1);
  assert.equal(windows[0].batchItems[0].queueItemId, "q_targeted_1");
  assert.equal(windows[0].queueSummary.dispatchSummary.prioritizedCandidateCount, 1);
});

test("并行调度会把高价值角色优先分配到并行槽位", () => {
  const activeQueue = [
    {
      queueItemId: "q_boundary_value_1",
      queueKind: "boundary_clarification",
      candidateId: "cand_boundary_value_1",
      priority: "P1",
      reviewPriorityScore: 0.91,
      confidenceScore: 0.29,
      acquisitionMode: "internal_definition_first",
      requiresInternalMaterial: true,
      statement: "边界澄清主项"
    },
    {
      queueItemId: "q_boundary_value_2",
      queueKind: "boundary_clarification",
      candidateId: "cand_boundary_value_2",
      priority: "P2",
      reviewPriorityScore: 0.82,
      confidenceScore: 0.34,
      acquisitionMode: "internal_definition_first",
      requiresInternalMaterial: true,
      statement: "边界澄清补项"
    },
    {
      queueItemId: "q_web_value_1",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_web_value_1",
      priority: "P1",
      reviewPriorityScore: 0.9,
      confidenceScore: 0.22,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      llmValueScore: 0.88,
      llmValueBand: "high",
      llmDispatchHint: "prioritize_llm_resolution",
      statement: "高价值公开补证主项"
    },
    {
      queueItemId: "q_web_value_2",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_web_value_2",
      priority: "P2",
      reviewPriorityScore: 0.84,
      confidenceScore: 0.27,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      llmValueScore: 0.79,
      llmValueBand: "high",
      llmDispatchHint: "prioritize_llm_resolution",
      statement: "高价值公开补证补项"
    }
  ];

  const lanePlan = resolveAutonomousParallelLanePlan("evidence_resolve", activeQueue, 4);
  assert.equal(lanePlan.parallelLaneLimit, 2);
  assert.deepEqual(lanePlan.targetRoleHints.slice(0, 2), [
    "web_evidence_researcher",
    "boundary_analyst"
  ]);

  const windows = buildParallelAgentTaskWindows({
    stageId: "evidence_resolve",
    activeQueue,
    roundIndex: 0,
    roundCount: 1,
    batchSize: 4,
    priorRoundResults: [],
    workbenchIntent: null
  });

  assert.equal(windows.length, 2);
  assert.equal(windows[0].dominantRoleHint, "web_evidence_researcher");
  assert.equal(
    windows[0].queueSummary.dispatchSummary.targetRoleHint,
    "web_evidence_researcher"
  );
  assert.deepEqual(
    windows.map((item) => item.dominantRoleHint).sort(),
    ["boundary_analyst", "web_evidence_researcher"]
  );
});

test("并行调度会把前一轮已处理候选作为跨轮记忆传给下一轮", () => {
  const activeQueue = [
    {
      queueItemId: "q_web_repeat_1",
      queueKind: "evidence_gap_resolution",
      roleHint: "web_evidence_researcher",
      candidateId: "cand_repeat_1",
      priority: "P1",
      reviewPriorityScore: 0.92,
      confidenceScore: 0.28,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      statement: "上一轮已经处理过的公开补证"
    },
    {
      queueItemId: "q_web_fresh_1",
      queueKind: "evidence_gap_resolution",
      roleHint: "web_evidence_researcher",
      candidateId: "cand_fresh_1",
      priority: "P1",
      reviewPriorityScore: 0.88,
      confidenceScore: 0.31,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      statement: "这一轮新的公开补证"
    }
  ];

  const windows = buildParallelAgentTaskWindows({
    stageId: "evidence_resolve",
    activeQueue,
    roundIndex: 1,
    roundCount: 3,
    batchSize: 1,
    priorRoundResults: [
      {
        requestSummary: {
          dominantRoleHint: "web_evidence_researcher"
        },
        selectedQueueItemIds: ["q_web_repeat_1"],
        selectedCandidateIds: ["cand_repeat_1"]
      }
    ],
    workbenchIntent: null
  });

  assert.equal(windows.length, 1);
  assert.equal(windows[0].batchItems[0].queueItemId, "q_web_fresh_1");
  assert.equal(windows[0].queueSummary.dispatchSummary.recentHandledQueueItemCount, 1);
  assert.equal(windows[0].queueSummary.dispatchSummary.recentHandledCandidateCount, 1);
});

test("并行调度会把前一轮净进展信号转成下一轮角色选择提示", () => {
  const activeQueue = [
    {
      queueItemId: "q_internal_progress_1",
      queueKind: "evidence_gap_resolution",
      roleHint: "internal_evidence_analyst",
      candidateId: "cand_internal_progress_1",
      priority: "P1",
      reviewPriorityScore: 0.99,
      reviewPriorityBand: "critical",
      confidenceScore: 0.22,
      maturityScore: 0.95,
      maturityBand: "high",
      nextStageHint: "human_decision",
      requiresInternalMaterial: true,
      nextActionOwner: "agent_prepare_then_human",
      automationDisposition: "auto_prepare_then_human",
      statement: "先整理内部制度证据"
    },
    {
      queueItemId: "q_web_progress_1",
      queueKind: "evidence_gap_resolution",
      roleHint: "web_evidence_researcher",
      candidateId: "cand_web_progress_1",
      priority: "P1",
      reviewPriorityScore: 0.65,
      confidenceScore: 0.31,
      publicWebResearchAllowed: true,
      nextActionOwner: "agent_autonomous",
      automationDisposition: "auto_execute",
      automationAction: "search_public_evidence",
      statement: "继续补高权威公开证据"
    }
  ];

  const baselineWindows = buildParallelAgentTaskWindows({
    stageId: "evidence_resolve",
    activeQueue,
    roundIndex: 1,
    roundCount: 3,
    batchSize: 1,
    priorRoundResults: [
      {
        requestSummary: {
          dominantRoleHint: "internal_evidence_analyst"
        }
      }
    ],
    workbenchIntent: null
  });
  assert.equal(baselineWindows[0].batchItems[0].queueItemId, "q_internal_progress_1");

  const progressGuidedWindows = buildParallelAgentTaskWindows({
    stageId: "evidence_resolve",
    activeQueue,
    roundIndex: 1,
    roundCount: 3,
    batchSize: 1,
    priorRoundResults: [
      {
        requestSummary: {
          dominantRoleHint: "internal_evidence_analyst"
        },
        carryForwardProgressSignals: ["high_authority_evidence_increased", "research_findings_collected"]
      }
    ],
    workbenchIntent: null
  });

  assert.equal(progressGuidedWindows.length, 1);
  assert.equal(progressGuidedWindows[0].batchItems[0].queueItemId, "q_web_progress_1");
  assert.equal(progressGuidedWindows[0].queueSummary.dispatchSummary.recentProgressRoleHint, "web_evidence_researcher");
  assert.equal(progressGuidedWindows[0].queueSummary.dispatchSummary.decisionReasonCode, "recent_progress_guided_shift");
});

test("并行调度会在净进展集中到单一角色时自动收缩槽位", () => {
  const activeQueue = [
    {
      queueItemId: "q_parallel_shrink_web_1",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_parallel_shrink_web_1",
      priority: "P1",
      reviewPriorityScore: 0.91,
      confidenceScore: 0.24,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      llmValueScore: 0.84,
      llmValueBand: "high",
      llmDispatchHint: "prioritize_llm_resolution",
      statement: "公开补证主项"
    },
    {
      queueItemId: "q_parallel_shrink_web_2",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_parallel_shrink_web_2",
      priority: "P2",
      reviewPriorityScore: 0.82,
      confidenceScore: 0.28,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      llmValueScore: 0.78,
      llmValueBand: "high",
      llmDispatchHint: "prioritize_llm_resolution",
      statement: "公开补证补项"
    },
    {
      queueItemId: "q_parallel_shrink_boundary_1",
      queueKind: "boundary_clarification",
      candidateId: "cand_parallel_shrink_boundary_1",
      priority: "P1",
      reviewPriorityScore: 0.88,
      confidenceScore: 0.31,
      acquisitionMode: "internal_definition_first",
      requiresInternalMaterial: true,
      statement: "边界澄清主项"
    },
    {
      queueItemId: "q_parallel_shrink_boundary_2",
      queueKind: "boundary_clarification",
      candidateId: "cand_parallel_shrink_boundary_2",
      priority: "P2",
      reviewPriorityScore: 0.81,
      confidenceScore: 0.35,
      acquisitionMode: "internal_definition_first",
      requiresInternalMaterial: true,
      statement: "边界澄清补项"
    }
  ];

  const lanePlan = resolveAutonomousParallelLanePlan(
    "evidence_resolve",
    activeQueue,
    4,
    null,
    [
      {
        roundIndex: 1,
        parallelSlotIndex: 1,
        requestSummary: {
          dominantRoleHint: "web_evidence_researcher"
        },
        carryForwardProgressedItemCount: 1,
        carryForwardProgressSignals: ["research_findings_collected"]
      },
      {
        roundIndex: 1,
        parallelSlotIndex: 2,
        requestSummary: {
          dominantRoleHint: "boundary_analyst"
        },
        carryForwardProgressedItemCount: 0,
        carryForwardProgressSignals: []
      }
    ]
  );

  assert.equal(lanePlan.parallelLaneLimit, 1);
  assert.equal(lanePlan.reason, "progress_concentrated_single_role");
  assert.equal(lanePlan.adaptiveParallelAction, "shrink_to_single_lane");
  assert.deepEqual(lanePlan.priorRoundProgress.progressedRoleHints, ["web_evidence_researcher"]);

  const windows = buildParallelAgentTaskWindows({
    stageId: "evidence_resolve",
    activeQueue,
    roundIndex: 1,
    roundCount: 3,
    batchSize: 4,
    priorRoundResults: [
      {
        roundIndex: 1,
        parallelSlotIndex: 1,
        requestSummary: {
          dominantRoleHint: "web_evidence_researcher"
        },
        carryForwardProgressedItemCount: 1,
        carryForwardProgressSignals: ["research_findings_collected"]
      },
      {
        roundIndex: 1,
        parallelSlotIndex: 2,
        requestSummary: {
          dominantRoleHint: "boundary_analyst"
        },
        carryForwardProgressedItemCount: 0,
        carryForwardProgressSignals: []
      }
    ],
    workbenchIntent: null
  });

  assert.equal(windows.length, 1);
  assert.equal(windows[0].parallelLanePlan.parallelLaneLimit, 1);
  assert.equal(windows[0].parallelLanePlan.reason, "progress_concentrated_single_role");
});

test("并行调度会在多角色仍保留时把上一轮有效推进角色提前", () => {
  const activeQueue = [
    {
      queueItemId: "q_progress_reorder_boundary_1",
      queueKind: "boundary_clarification",
      candidateId: "cand_progress_reorder_boundary_1",
      priority: "P1",
      reviewPriorityScore: 0.95,
      confidenceScore: 0.34,
      acquisitionMode: "internal_definition_first",
      requiresInternalMaterial: true,
      statement: "边界澄清主项"
    },
    {
      queueItemId: "q_progress_reorder_boundary_2",
      queueKind: "boundary_clarification",
      candidateId: "cand_progress_reorder_boundary_2",
      priority: "P2",
      reviewPriorityScore: 0.86,
      confidenceScore: 0.36,
      acquisitionMode: "internal_definition_first",
      requiresInternalMaterial: true,
      statement: "边界澄清补项"
    },
    {
      queueItemId: "q_progress_reorder_web_1",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_progress_reorder_web_1",
      priority: "P1",
      reviewPriorityScore: 0.78,
      confidenceScore: 0.29,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      llmValueScore: 0.58,
      llmValueBand: "high",
      llmDispatchHint: "prioritize_llm_resolution",
      statement: "公开补证主项"
    },
    {
      queueItemId: "q_progress_reorder_web_2",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_progress_reorder_web_2",
      priority: "P2",
      reviewPriorityScore: 0.74,
      confidenceScore: 0.31,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      llmValueScore: 0.51,
      llmValueBand: "medium",
      llmDispatchHint: "lightweight_validation_first",
      statement: "公开补证补项"
    }
  ];

  const baselinePlan = resolveAutonomousParallelLanePlan("evidence_resolve", activeQueue, 4);
  assert.deepEqual(baselinePlan.targetRoleHints.slice(0, 2), [
    "web_evidence_researcher",
    "boundary_analyst"
  ]);

  const progressGuidedPlan = resolveAutonomousParallelLanePlan(
    "evidence_resolve",
    activeQueue,
    4,
    null,
    [
      {
        roundIndex: 1,
        parallelSlotIndex: 1,
        requestSummary: {
          dominantRoleHint: "boundary_analyst"
        },
        carryForwardProgressedItemCount: 1,
        carryForwardProgressSignals: ["boundary_scope_isolated"]
      },
      {
        roundIndex: 1,
        parallelSlotIndex: 2,
        requestSummary: {
          dominantRoleHint: "web_evidence_researcher"
        },
        carryForwardProgressedItemCount: 1,
        carryForwardProgressSignals: ["research_findings_collected"]
      }
    ]
  );

  assert.equal(progressGuidedPlan.parallelLaneLimit, 2);
  assert.equal(progressGuidedPlan.adaptiveParallelAction, "hold_multi_lane");
  assert.deepEqual(progressGuidedPlan.targetRoleHints.slice(0, 2), [
    "boundary_analyst",
    "web_evidence_researcher"
  ]);

  const webFirstProgressPlan = resolveAutonomousParallelLanePlan(
    "evidence_resolve",
    activeQueue,
    4,
    null,
    [
      {
        roundIndex: 1,
        parallelSlotIndex: 1,
        requestSummary: {
          dominantRoleHint: "web_evidence_researcher"
        },
        carryForwardProgressedItemCount: 1,
        carryForwardProgressSignals: ["research_findings_collected"]
      },
      {
        roundIndex: 1,
        parallelSlotIndex: 2,
        requestSummary: {
          dominantRoleHint: "boundary_analyst"
        },
        carryForwardProgressedItemCount: 1,
        carryForwardProgressSignals: ["boundary_scope_isolated"]
      }
    ]
  );

  assert.equal(webFirstProgressPlan.parallelLaneLimit, 2);
  assert.equal(webFirstProgressPlan.adaptiveParallelAction, "hold_multi_lane");
  assert.deepEqual(webFirstProgressPlan.targetRoleHints.slice(0, 2), [
    "web_evidence_researcher",
    "boundary_analyst"
  ]);

  const windows = buildParallelAgentTaskWindows({
    stageId: "evidence_resolve",
    activeQueue,
    roundIndex: 1,
    roundCount: 3,
    batchSize: 4,
    priorRoundResults: [
      {
        roundIndex: 1,
        parallelSlotIndex: 1,
        requestSummary: {
          dominantRoleHint: "web_evidence_researcher"
        },
        carryForwardProgressedItemCount: 1,
        carryForwardProgressSignals: ["research_findings_collected"]
      },
      {
        roundIndex: 1,
        parallelSlotIndex: 2,
        requestSummary: {
          dominantRoleHint: "boundary_analyst"
        },
        carryForwardProgressedItemCount: 1,
        carryForwardProgressSignals: ["boundary_scope_isolated"]
      }
    ],
    workbenchIntent: null
  });

  assert.equal(windows.length, 2);
  assert.equal(windows[0].queueSummary.dispatchSummary.targetRoleHint, "web_evidence_researcher");
  assert.equal(windows[0].dominantRoleHint, "web_evidence_researcher");
});

test("cycle execution steering 会在补证停滞时切到 research escalation", () => {
  const steering = buildCycleExecutionSteering({
    cycleIndex: 2,
    orchestrationPlan: {
      stageOrder: ["evidence_resolve", "conflict_review"]
    },
    previousSnapshot: {
      pendingResearchQueueCount: 4,
      queueProgressReadyItemCount: 0,
      queueMaxRecentProgressScore: 0.42,
      candidateStalledAutoQueueCount: 2,
      recommendedCandidateActions: [
        {
          candidateId: "cand_priority_1",
          queueItemId: "q_priority_1",
          queueKind: "evidence_gap_resolution",
          suggestedActionId: "resolve_evidence_gaps",
          rankOrder: 1,
          rankScore: 0.92
        }
      ]
    },
    noProgressCycleStreak: 1,
    webSearchBinding: {
      provider: "searxng"
    }
  });

  assert.equal(steering.focusMode, "research_escalation");
  assert.equal(steering.nextActionBias, "evidence_first");
  assert.deepEqual(steering.reviewFocus, ["证据", "权威来源"]);
  assert.equal(steering.prioritizedCandidateActions[0].candidateId, "cand_priority_1");
  assert.equal(steering.prioritizedCandidateActions[0].queueItemId, "q_priority_1");

  const stageIntent = buildStageSteeredWorkbenchIntent({
    reviewFocus: ["边界"],
    nextActionBias: "review_first"
  }, steering, "evidence_resolve");
  assert.equal(stageIntent.nextActionBias, "evidence_first");
  assert.deepEqual(stageIntent.reviewFocus, ["边界", "证据", "权威来源"]);

  const tunedBinding = tuneWebSearchBindingForExecutionSteering({
    provider: "searxng",
    maxItemsPerRound: 4,
    maxQueriesPerItem: 2,
    resultsPerQuery: 3,
    maxFindingsPerItem: 8,
    maxQueriesPerRound: 8
  }, steering, "evidence_resolve");
  assert.equal(tunedBinding.maxItemsPerRound, 6);
  assert.equal(tunedBinding.maxQueriesPerItem, 3);
  assert.equal(tunedBinding.resultsPerQuery, 4);
  assert.equal(tunedBinding.maxQueriesPerRound, 18);
});

test("cycle execution steering 会在冲突收敛时缩搜索并聚焦 conflict first", () => {
  const steering = buildCycleExecutionSteering({
    cycleIndex: 3,
    orchestrationPlan: {
      stageOrder: ["conflict_review", "pack_synthesize"]
    },
    previousSnapshot: {
      conflictItemCount: 6,
      queueMaxRecentProgressScore: 0.78,
      queueRecentProgressSignals: ["conflict_scope_confirmed"]
    },
    noProgressCycleStreak: 0,
    webSearchBinding: {
      provider: "searxng"
    }
  });

  assert.equal(steering.focusMode, "conflict_convergence");
  assert.equal(steering.nextActionBias, "conflict_first");
  assert.deepEqual(steering.reviewFocus, ["冲突", "裁定"]);

  const tunedBinding = tuneWebSearchBindingForExecutionSteering({
    provider: "searxng",
    maxItemsPerRound: 4,
    maxQueriesPerItem: 2,
    resultsPerQuery: 3,
    maxFindingsPerItem: 8,
    maxQueriesPerRound: 8
  }, steering, "conflict_review");
  assert.equal(tunedBinding.maxItemsPerRound, 2);
  assert.equal(tunedBinding.maxQueriesPerItem, 1);
  assert.equal(tunedBinding.resultsPerQuery, 2);
  assert.equal(tunedBinding.maxQueriesPerRound, 2);
});

test("stage dynamic context assembly override 会按当前 focus 和角色压缩上下文", () => {
  const override = buildStageDynamicContextAssemblyOverride({
    stageId: "evidence_resolve",
    executionSteering: {
      focusMode: "research_escalation"
    },
    agentTaskWindow: {
      roundIndex: 2,
      dominantRoleHint: "web_evidence_researcher"
    }
  });

  assert.equal(override.historyCarryMode, "decision_only");
  assert.equal(override.maxPromptQueueItems, 2);
  assert.equal(override.maxGovernanceFeedbackItems, 1);
  assert.equal(override.maxExternalResearchItems, 2);
  assert.equal(override.maxExternalResearchFindingsPerItem, 2);
  assert.deepEqual(
    override.appliedScopes,
    ["stage:evidence_resolve", "focus:research_escalation", "role:web_evidence_researcher"]
  );
});

test("stage adaptive llm config 会按 stage focus role 叠加绑定", () => {
  const adaptiveConfig = buildStageAdaptiveLlmConfig({
    stageId: "evidence_resolve",
    llmStrategy: {
      defaultBinding: {
        providerKind: "openai-compatible",
        model: "doubao-seed-2.0-pro"
      },
      stageBindings: {
        evidence_resolve: {
          thinkingType: "enabled"
        }
      },
      focusBindings: {
        research_escalation: {
          providerBaseUrl: "https://ark.example.com"
        }
      },
      roleBindings: {
        web_evidence_researcher: {
          model: "doubao-seed-2.0-search"
        }
      }
    },
    executionSteering: {
      focusMode: "research_escalation"
    },
    agentTaskWindow: {
      dominantRoleHint: "web_evidence_researcher"
    }
  });

  assert.deepEqual(adaptiveConfig.llmBinding, {
    providerKind: "openai-compatible",
    providerBaseUrl: "https://ark.example.com",
    model: "doubao-seed-2.0-search",
    thinkingType: "enabled"
  });
  assert.deepEqual(
    adaptiveConfig.llmBindingAppliedScopes,
    ["stage:evidence_resolve", "focus:research_escalation", "role:web_evidence_researcher"]
  );
  assert.equal(adaptiveConfig.llmStrategy.stageBindings.evidence_resolve.thinkingType, "enabled");
});

function createFakeDkbAgent() {
  async function writeArtifact(outputDir, fileName, payload) {
    if (!outputDir) {
      return;
    }
    await fs.mkdir(outputDir, { recursive: true });
    await fs.writeFile(path.join(outputDir, fileName), JSON.stringify(payload, null, 2));
  }

  return {
    async runBuildTimeKnowledgeChain(options = {}) {
      const result = {
        pdeInputContract: {
          schemaVersion: "tad_os_pde_input_contract_v1",
          packCandidate: {
            packId: "channel_growth_pack",
            packName: "为工业渠道拓展建立可信 pack",
            domain: "generic",
            sourceQuery: "为工业渠道拓展建立可信 pack"
          },
          retrievalResult: {
            query: "为工业渠道拓展建立可信 pack",
            topK: 6,
            resultCount: 5,
            sourceCount: 3,
            chunkCount: 6,
            authorityLevelDistribution: { A: 4, B: 1 }
          },
          sourceDocuments: [
            { sourceId: "src1", sourceType: "markdown", authorityLevel: "A" }
          ],
          knowledgeChunks: [
            { chunkId: "chunk1" }
          ],
          workbenchViews: {
            theme_view: [{ themeId: "theme_1" }],
            rule_candidate_view: [{ candidateRuleId: "rule_1" }],
            failure_case_view: [],
            evidence_trace_view: [{ traceId: "trace_1" }]
          },
          pdeTasks: {
            themeStrategyInput: [{ themeId: "theme_1" }],
            ruleStrategyInput: [{ candidateRuleId: "rule_1" }],
            riskAndFailureInput: [],
            policyContextInput: [
              {
                contextId: "ctx_1",
                categoryId: "governance_boundary",
                label: "展示层不得替代决策层",
                knowledgeTier: "tier_1_foundation",
                usageDirective: "用于 task_dispatch",
                intendedOutputs: ["task_dispatch"],
                evidenceRefs: [{ chunkId: "chunk1", sourceId: "src1" }]
              },
              {
                contextId: "ctx_2",
                categoryId: "acceptance_boundary",
                label: "验收前必须真实验证与边界扫描",
                knowledgeTier: "tier_1_foundation",
                usageDirective: "用于 acceptance_conclusion",
                intendedOutputs: ["acceptance_conclusion"],
                evidenceRefs: [{ chunkId: "chunk1", sourceId: "src1" }]
              }
            ]
          }
        }
      };
      await writeArtifact(options.outputDir, "pde-input-contract.json", result.pdeInputContract);
      return result;
    },
    async buildDkbBusinessKnowledgeBase(options = {}) {
      const result = {
        knowledgeBase: {
          schemaVersion: "tad_os_dkb_business_knowledge_base_v1",
          knowledgeScope: {
            tenantId: "zhuoyi",
            projectId: "channel_growth",
            domainId: "industrial_distribution",
            collectionId: "zhuoyi_channel_docs",
            sourceSetId: "zhuoyi_channel_docs__batch_1"
          },
          knowledgeCollectionsSummary: {
            facts: 8,
            rules: 4,
            actionObligations: 3,
            constraints: 1
          },
          governanceQueue: {
            reviewRequiredCount: 3,
            humanReviewQueueCount: 2,
            evidenceGapCount: 2,
            conflictCount: 1,
            boundaryQuestionCount: 1
          },
          isolationBoundary: {
            isolated: true,
            isolationIssues: []
          },
          nextActions: [
            {
              actionId: "fill_evidence_gaps",
              priority: "P1",
              title: "补证据",
              reason: "还存在证据缺口。"
            }
          ],
          ingestionSchedulingProfile: {
            schemaVersion: "tad_os_dkb_ingestion_scheduling_profile_v1",
            intakeScale: "small",
            batchStrategy: "full_pass",
            reviewStrategy: "full_weighted_review",
            recommendedBatchSize: 8,
            recommendedParallelSlots: 2,
            queuePressureScore: 0.18
          },
          trustSnapshot: {
            trustState: "needs_evidence",
            trustedSignals: ["知识库候选已整理。"],
            openRisks: ["仍有证据缺口。", "仍有冲突待审。"],
            humanReviewRequired: true,
            canProceed: false,
            nextStage: "dkb_evidence_resolution",
            proceedCondition: "必须先补证据并处理冲突。"
          },
          safetyBoundary: {
            canAffectPack: false,
            requiresHumanReview: true
          }
        },
        knowledgeScope: {
          tenantId: "zhuoyi",
          projectId: "channel_growth",
          domainId: "industrial_distribution",
          collectionId: "zhuoyi_channel_docs",
          sourceSetId: "zhuoyi_channel_docs__batch_1"
        }
      };
      await writeArtifact(options.outputDir, "dkb-business-knowledge-base.json", result.knowledgeBase);
      return result;
    },
    async buildDkbGovernanceResolutionZone(options = {}) {
      const result = {
        knowledgeBase: {
          ...(options.knowledgeBase || {}),
          governanceResolutionZone: {
            schemaVersion: "tad_os_dkb_governance_resolution_zone_v1",
            generatedAt: new Date().toISOString(),
            resolutionSummary: {
              candidateResolutionCount: 2,
              verifiedCandidateCount: 1,
              unresolvedGapCandidateCount: 1,
              finalRecommendationStatus: "candidate_only"
            },
            candidateResolutionIndex: [
              {
                candidateId: "cand_rule_1",
                evidenceResolution: "verified",
                conflictResolution: "false_conflict",
                requiresHumanDecision: false,
                recommendedPdeAction: "ready_for_pde_review",
                supportingRefs: {
                  verifiedFindingRefs: [{ findingId: "finding_1" }],
                  unresolvedGapRefs: [],
                  confirmedConflictRefs: [],
                  falseConflictRefs: [{ conflictId: "conflict_1" }],
                  boundaryConflictRefs: [],
                  humanDecisionRefs: []
                }
              },
              {
                candidateId: "cand_action_1",
                evidenceResolution: "unresolved_gap",
                conflictResolution: null,
                requiresHumanDecision: true,
                recommendedPdeAction: "needs_evidence",
                supportingRefs: {
                  verifiedFindingRefs: [],
                  unresolvedGapRefs: [{ gapId: "gap_1" }],
                  confirmedConflictRefs: [],
                  falseConflictRefs: [],
                  boundaryConflictRefs: [],
                  humanDecisionRefs: [{ decisionId: "rule_scope" }]
                }
              }
            ],
            finalRecommendation: {
              status: "candidate_only",
              nextStep: "继续补证据并人工审批"
            }
          }
        },
        governanceResolutionZone: {
          schemaVersion: "tad_os_dkb_governance_resolution_zone_v1",
          generatedAt: new Date().toISOString(),
          resolutionSummary: {
            candidateResolutionCount: 2,
            verifiedCandidateCount: 1,
            unresolvedGapCandidateCount: 1,
            finalRecommendationStatus: "candidate_only"
          },
          candidateResolutionIndex: [
            {
              candidateId: "cand_rule_1",
              evidenceResolution: "verified",
              conflictResolution: "false_conflict",
              requiresHumanDecision: false,
              recommendedPdeAction: "ready_for_pde_review",
              supportingRefs: {
                verifiedFindingRefs: [{ findingId: "finding_1" }],
                unresolvedGapRefs: [],
                confirmedConflictRefs: [],
                falseConflictRefs: [{ conflictId: "conflict_1" }],
                boundaryConflictRefs: [],
                humanDecisionRefs: []
              }
            },
            {
              candidateId: "cand_action_1",
              evidenceResolution: "unresolved_gap",
              conflictResolution: null,
              requiresHumanDecision: true,
              recommendedPdeAction: "needs_evidence",
              supportingRefs: {
                verifiedFindingRefs: [],
                unresolvedGapRefs: [{ gapId: "gap_1" }],
                confirmedConflictRefs: [],
                falseConflictRefs: [],
                boundaryConflictRefs: [],
                humanDecisionRefs: [{ decisionId: "rule_scope" }]
              }
            }
          ],
          finalRecommendation: {
            status: "candidate_only",
            nextStep: "继续补证据并人工审批"
          }
        },
        resolutionSummary: {
          candidateResolutionCount: 2,
          verifiedCandidateCount: 1,
          unresolvedGapCandidateCount: 1,
          finalRecommendationStatus: "candidate_only"
        }
      };
      await writeArtifact(options.outputDir, "dkb-governance-resolution-zone.json", result.governanceResolutionZone);
      await writeArtifact(options.outputDir, "dkb-business-knowledge-base.json", result.knowledgeBase);
      return result;
    },
    async buildDkbEvidenceWriteback(options = {}) {
      const result = {
        evidenceWriteback: {
          schemaVersion: "tad_os_dkb_evidence_writeback_v1",
          knowledgeScope: {
            tenantId: "zhuoyi",
            projectId: "channel_growth",
            domainId: "industrial_distribution",
            collectionId: "zhuoyi_channel_docs",
            sourceSetId: "zhuoyi_channel_docs__batch_1"
          },
          writebackSummary: {
            itemCount: 2,
            evidenceGapCount: 1,
            recommendedSourceCount: 1
          },
          sourceEvidenceTask: {
            evidenceSummary: "需要继续补证据",
            recommendedSources: [
              { label: "行业协会官网", priority: "P1", sourceType: "official_site" }
            ],
            verificationSteps: [
              {
                label: "核查官网",
                priority: "P1",
                queryHints: ["行业协会官网 规则一"],
                expectedEvidence: ["官网原文"]
              }
            ],
            dkbWritebackPlan: [
              { label: "回写 source_document", fields: ["gapId"], status: "candidate" }
            ]
          },
          writebackItems: [
            {
              writebackItemId: "evw_1",
              itemType: "candidate_evidence_gap",
              status: "candidate",
              candidateId: "cand_rule_1",
              title: "为 cand_rule_1 补充证据"
            }
          ],
          safetyBoundary: {
            canAffectPack: false,
            requiresHumanReview: true
          }
        },
        writebackSummary: {
          itemCount: 2,
          evidenceGapCount: 1,
          recommendedSourceCount: 1
        },
        registry: null
      };
      await writeArtifact(options.outputDir, "dkb-evidence-writeback.json", result.evidenceWriteback);
      return result;
    },
    async buildDkbSourceCandidatePool(options = {}) {
      const result = {
        candidatePool: {
          schemaVersion: "dkb_source_candidate_pool_v1",
          sourceSummary: {
            sourceCount: 3,
            chunkCount: 9,
            projectId: "channel_growth",
            sourceTypes: ["docx"]
          },
          candidateSummary: {
            totalCandidates: 12,
            candidateFacts: 5,
            candidateRules: 4,
            candidateActionPoints: 2,
            candidateConstraints: 1
          },
          candidateFacts: [{ candidateId: "cand_fact_1", candidateType: "fact", statement: "事实一", sourceId: "src1", chunkId: "chunk1", authorityLevel: "A" }],
          candidateRules: [{ candidateId: "cand_rule_1", candidateType: "rule", statement: "规则一", sourceId: "src1", chunkId: "chunk2", authorityLevel: "A" }],
          candidateActionPoints: [{ candidateId: "cand_action_1", candidateType: "action_point", statement: "动作一", sourceId: "src2", chunkId: "chunk3", authorityLevel: "B" }],
          candidateConstraints: [{ candidateId: "cand_constraint_1", candidateType: "constraint", statement: "约束一", sourceId: "src3", chunkId: "chunk4", authorityLevel: "A" }],
          reviewRequiredItems: [{ candidateId: "cand_rule_1" }],
          candidateEvidenceRefs: [{ evidenceId: "ev1" }],
          chunks: [{ chunkId: "chunk1" }],
          diagnostics: { batchId: "batch_1" }
        },
        sourceSummary: { sourceCount: 3, chunkCount: 9, projectId: "channel_growth" },
        candidateSummary: { totalCandidates: 12 },
        reviewRequiredCount: 1,
        diagnostics: { ok: true }
      };
      await writeArtifact(options.outputDir, "dkb-source-candidate-pool.json", result);
      return result;
    },
    async buildPdeSemanticGrading(options = {}) {
      const semanticAdvisories = Array.isArray(options.semanticAdvisories) ? options.semanticAdvisories : [];
      const ruleAdvisory = semanticAdvisories.find((item) => item.candidateId === "cand_rule_1") || null;
      const result = {
        semanticGrading: {
          schemaVersion: "pde_semantic_grading_v1",
          gradedCandidates: [
            {
              candidateId: "cand_rule_1",
              candidateType: "rule",
              statement: "规则一",
              pdeClass: "business_rule_candidate",
              reviewLane: "ready_for_pde_review",
              dpfEligibility: "eligible_after_pde_review",
              authorityLevel: "A",
              sourceId: "src1",
              semanticAdvisory: ruleAdvisory,
              governanceResolution: options.governanceResolutionZone
                ? {
                  evidenceResolution: "verified",
                  conflictResolution: "false_conflict",
                  requiresHumanDecision: false,
                  recommendedPdeAction: "ready_for_pde_review",
                  supportingRefs: {
                    verifiedFindingRefs: [{ findingId: "finding_1" }]
                  }
                }
              : null
            }
          ],
          semanticAdvisoryRef: semanticAdvisories.length > 0
            ? {
              advisoryCount: semanticAdvisories.length,
              advisedCandidateIds: semanticAdvisories.map((item) => item.candidateId)
            }
            : null,
          governanceResolutionRef: options.governanceResolutionZone
            ? {
              schemaVersion: "tad_os_dkb_governance_resolution_zone_v1",
              generatedAt: new Date().toISOString(),
              candidateResolutionCount: 2,
              finalRecommendationStatus: "candidate_only"
            }
            : null,
          trustSnapshot: {
            trustState: options.governanceResolutionZone ? "needs_human_review" : "needs_evidence",
            trustedSignals: ["语义分级已生成。"],
            openRisks: options.governanceResolutionZone
              ? ["仍需人工确认剩余边界问题。"]
              : ["仍需补证据。", "仍需冲突审查。"],
            humanReviewRequired: true,
            canProceed: false,
            nextStage: options.governanceResolutionZone ? "pde_boundary_review" : "pde_evidence_resolution",
            proceedCondition: "需要先处理未完成治理项。"
          },
          safetyBoundary: { canAffectPack: false }
        },
        gradingSummary: {
          totalCandidates: 12,
          readyForPdeReviewCount: 8,
          rejectFromPackCount: 0
        },
        conflictFindings: [{ findingId: "conflict_1", candidateId: "cand_rule_1", conflictStatus: "possible_conflict", statement: "规则冲突" }],
        evidenceGaps: [{ gapId: "gap_1", candidateId: "cand_action_1", evidenceStatus: "needs_more_evidence", reason: "证据不足" }],
        boundaryQuestions: [{ questionId: "boundary_1", candidateId: "cand_rule_1", scopeStatus: "scope_missing", question: "适用范围?" }],
        humanReviewQueue: [{ reviewItemId: "review_1", candidateId: "cand_rule_1", reviewLane: "ready_for_pde_review", dpfEligibility: "eligible_after_pde_review", recommendedDecision: "advance_to_pde_review" }],
        dpfReadiness: { eligibleAfterPdeReview: 8 },
        diagnostics: {
          governanceResolutionCount: options.governanceResolutionZone ? 2 : 0,
          semanticAdvisoryCount: semanticAdvisories.length
        }
      };
      await writeArtifact(options.outputDir, options.governanceResolutionZone ? "pde-semantic-grading-post-review.json" : "pde-semantic-grading.json", result.semanticGrading);
      return result;
    },
    async buildPdeBuildStrategyDraft(options = {}) {
      const result = {
        buildStrategyDraft: {
          schemaVersion: "pde_build_strategy_draft_v1",
          sourceSemanticGradingRef: { schemaVersion: "pde_semantic_grading_v1" },
          policyContextSummary: {
            contextCount: 2,
            contextIds: ["ctx_1", "ctx_2"],
            coverageByIntendedOutput: { task_dispatch: 1, acceptance_conclusion: 1 }
          },
          strategySummary: {
            totalReviewedCandidates: 12,
            candidateCompilationCount: 6,
            deferredReviewCount: 2,
            blockedCount: 0
          },
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["策略草案已生成。"],
            openRisks: ["仍有待复核候选。"],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "dpf_pack_patch_candidate",
            proceedCondition: "可继续进入 DPF，但仍需保留人工复核。"
          },
          safetyBoundary: { canAffectPack: false, requiresHumanReview: true }
        },
        strategySummary: {
          totalReviewedCandidates: 12,
          candidateCompilationCount: 6,
          deferredReviewCount: 2,
          blockedCount: 0
        },
        candidateDecisions: [
          {
            decisionId: "decision_1",
            candidateId: "cand_rule_1",
            pdeClass: "business_rule_candidate",
            reviewLane: "ready_for_pde_review",
            dpfEligibility: "eligible_after_pde_review",
            operationKind: "add_candidate_rule",
            approvalStatus: "requires_human_approval",
            targetPackAreaHint: "businessRules",
            candidateCompilationDisposition: "include_in_candidate_compilation",
            reviewDisposition: "ready_for_pde_review",
            policyContextRefs: [
              {
                contextId: "ctx_1",
                categoryId: "governance_boundary",
                label: "展示层不得替代决策层",
                knowledgeTier: "tier_1_foundation",
                usageDirective: "用于 task_dispatch",
                matchedOutputs: ["task_dispatch"]
              }
            ]
          }
        ],
        compilationStrategy: {
          candidateCompilationQueue: [{ decisionId: "decision_1", candidateId: "cand_rule_1" }],
          deferredReviewQueue: [],
          blockedQueue: []
        }
      };
      await writeArtifact(options.outputDir, "pde-build-strategy-draft.json", result);
      return result;
    },
    async buildDpfPackPatchCandidate(options = {}) {
      const result = {
        patchCandidate: {
          sourceBuildStrategyRef: {
            schemaVersion: "pde_build_strategy_draft_v1",
            policyContextSummary: {
              contextCount: 2,
              contextIds: ["ctx_1", "ctx_2"],
              coverageByIntendedOutput: { task_dispatch: 1, acceptance_conclusion: 1 }
            }
          },
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["候选变更已整理。"],
            openRisks: ["仍需人工审批。"],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "dpa_pack_blueprint_candidate",
            proceedCondition: "可继续进入 Blueprint。"
          },
          safetyBoundary: { canAffectPack: false }
        },
        patchCandidateSummary: {
          totalGradedCandidates: 12,
          candidateChangeCount: 6,
          targetPackAreaDistribution: { businessRules: 4, actionObligations: 2 },
          operationKindDistribution: { add_candidate_rule: 4, add_candidate_action_obligation: 2 }
        },
        candidateChanges: [{
          changeId: "chg_1",
          candidateId: "cand_rule_1",
          pdeClass: "business_rule_candidate",
          reviewLane: "ready_for_pde_review",
          dpfEligibility: "eligible_after_pde_review",
          operationKind: "add_candidate_rule",
          targetPackArea: "businessRules",
          approvalStatus: "requires_human_approval",
          policyContextRefs: [
            {
              contextId: "ctx_1",
              categoryId: "governance_boundary",
              label: "展示层不得替代决策层",
              knowledgeTier: "tier_1_foundation",
              usageDirective: "用于 task_dispatch",
              matchedOutputs: ["task_dispatch"]
            }
          ]
        }],
        targetPackAreaSuggestions: [
          { targetPackArea: "businessRules", candidateCount: 4, operationKinds: ["add_candidate_rule"], reason: "这些候选更接近 businessRules 区域，但当前仍然只能作为候选变更。" }
        ]
      };
      await writeArtifact(options.outputDir, "dpf-pack-patch-candidate.json", result);
      return result;
    },
    async buildPackReviewWorkbenchViewModel(options = {}) {
      const result = {
        schemaVersion: "pack_review_workbench_view_model_v1",
        headline: {
          title: "当前结果需要人工复核后再继续",
          summary: "存在证据缺口与审批要求，仍处于候选态。"
        },
        actionGroups: [
          {
            groupId: "approval_required",
            title: "人工审批",
            actions: [{ actionId: "approval_1", label: "先做人工审批" }]
          }
        ],
        priorityQueue: [
          { queueItemId: "review_1", title: "先补证据再审批" }
        ],
        reviewSections: [
          { sectionId: "evidence_gaps", items: [{ itemId: "gap_1" }] }
        ],
        publishReadinessCard: {
          readiness: "not_ready"
        },
        technicalDiagnostics: {
          sourceSchemaVersion: "pack_review_evaluation_v1"
        }
      };
      await writeArtifact(options.outputDir, "pack-review-workbench-view-model.json", result);
      return result;
    },
    async buildPackReviewEvaluation() {
      return {
        reviewEvaluation: {
          schemaVersion: "pack_review_evaluation_v1"
        }
      };
    },
    async buildDpaBlueprintDirectivesCandidate() {
      return {
        directiveCandidate: {
          schemaVersion: "dpa_blueprint_directives_candidate_v1"
        },
        suggestedDirectives: {
          desiredBindingTypes: ["agent_harness"]
        },
        hintCollections: [],
        diagnostics: { ok: true }
      };
    },
    async buildDpaPackBlueprintCandidate(options = {}) {
      const result = {
        blueprintCandidate: {
          sourcePatchCandidateRef: {
            schemaVersion: "dpf_pack_patch_candidate_v1",
            candidateChangeCount: 1,
            policyContextSummary: {
              contextCount: 2,
              contextIds: ["ctx_1", "ctx_2"],
              coverageByIntendedOutput: { task_dispatch: 1, acceptance_conclusion: 1 }
            }
          },
          blueprintSummary: { assetFamilyCount: 2, deliverySurfaceCount: 1, bindingSlotCount: 1, governanceGateCount: 1, candidateChangeCount: 6, compilationStatus: "ready_for_blueprint_compilation", supportsNonTextOutputs: true, runtimeTouched: false },
          compilationGate: { status: "ready_for_blueprint_compilation", ready: true },
          blueprintDirectives: { desiredBindingTypes: ["agent_harness"] },
          bindingSlots: [{ slotId: "slot_1", bindingType: "agent_harness", compatibleDeliveryModes: ["workflow_execution"], executable: false, bindingContract: { executionBoundary: { requiresHumanApproval: true } } }],
          deliverySurfaces: [{ surfaceId: "surface_1", mode: "workflow_execution", requiresBinding: true, executable: false }],
          governanceGates: [{
            gateId: "gate_1",
            gateType: "approval",
            label: "人工审批",
            status: "required",
            required: true,
            policyContextSummary: {
              contextCount: 2,
              contextIds: ["ctx_1", "ctx_2"],
              coverageByIntendedOutput: { task_dispatch: 1, acceptance_conclusion: 1 }
            }
          }],
          candidateCollections: {
            candidateChangeRefs: [
              {
                changeId: "chg_1",
                candidateId: "cand_rule_1",
                targetPackArea: "businessRules",
                policyContextRefs: [
                  {
                    contextId: "ctx_1",
                    categoryId: "governance_boundary",
                    label: "展示层不得替代决策层",
                    knowledgeTier: "tier_1_foundation",
                    usageDirective: "用于 task_dispatch",
                    matchedOutputs: ["task_dispatch"]
                  }
                ]
              }
            ]
          }
          ,
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["Blueprint 已完成。"],
            openRisks: ["仍有治理 gate 待审。"],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "dpa_pack_asset_graph_candidate",
            proceedCondition: "可继续进入资产图。"
          }
        },
        blueprintSummary: { assetFamilyCount: 2, deliverySurfaceCount: 1, bindingSlotCount: 1, governanceGateCount: 1, candidateChangeCount: 6, compilationStatus: "ready_for_blueprint_compilation", supportsNonTextOutputs: true, runtimeTouched: false },
        compilationGate: { status: "ready_for_blueprint_compilation", ready: true },
        bindingSlots: [{ slotId: "slot_1", bindingType: "agent_harness", compatibleDeliveryModes: ["workflow_execution"], executable: false, bindingContract: { executionBoundary: { requiresHumanApproval: true } } }],
        deliverySurfaces: [{ surfaceId: "surface_1", mode: "workflow_execution", requiresBinding: true, executable: false }],
        governanceGates: [{
          gateId: "gate_1",
          gateType: "approval",
          label: "人工审批",
          status: "required",
          required: true,
          policyContextSummary: {
            contextCount: 2,
            contextIds: ["ctx_1", "ctx_2"],
            coverageByIntendedOutput: { task_dispatch: 1, acceptance_conclusion: 1 }
          }
        }]
      };
      await writeArtifact(options.outputDir, "dpa-pack-blueprint-candidate.json", result);
      return result;
    },
    async buildDpaPackAssetGraphCandidate(options = {}) {
      const result = {
        assetGraphCandidate: {
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["资产图已完成。"],
            openRisks: [],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "dpa_pack_asset_bundle_candidate",
            proceedCondition: "可继续进入 Bundle。"
          },
          safetyBoundary: { canAffectPack: false }
        },
        graphSummary: { nodeCount: 4, edgeCount: 3, unmatchedBindingSurfaceCount: 0, runtimeTouched: false },
        nodes: [{ nodeId: "node_1", nodeType: "pack_blueprint", label: "蓝图" }],
        edges: [{ edgeId: "edge_1", relation: "contains_family", fromNodeId: "node_1", toNodeId: "node_2" }],
        diagnostics: { sourceMode: "candidate_pool", sourceBlueprintId: "bp1", blueprintCompilationStatus: "ready_for_blueprint_compilation", runtimeTouched: false }
      };
      await writeArtifact(options.outputDir, "dpa-pack-asset-graph-candidate.json", result);
      return result;
    },
    async buildDpaPackAssetBundleCandidate(options = {}) {
      const result = {
        assetBundleCandidate: {
          trustSnapshot: {
            trustState: "candidate_only",
            trustedSignals: ["Bundle 候选已完成。"],
            openRisks: ["仍有未绑定项。", "仍需人工确认。"],
            humanReviewRequired: true,
            canProceed: false,
            nextStage: "human_bundle_review",
            proceedCondition: "必须人工确认后才能继续。"
          },
          manifest: { bindingEntries: [{ bindingType: "agent_harness", status: "open", targetSystemRef: { systemId: "hermes_sidecar", systemType: "agent_harness", label: "Hermes", role: "execution" } }] },
          reviewChecklist: {
            openBindings: [{ bindingType: "agent_harness", status: "open", targetSystemRef: { systemId: "hermes_sidecar", systemType: "agent_harness", label: "Hermes", role: "execution" } }],
            governanceGates: [{
              gateId: "gate_1",
              label: "人工审批",
              status: "required",
              policyContextSummary: {
                contextCount: 2,
                contextIds: ["ctx_1", "ctx_2"],
                coverageByIntendedOutput: { task_dispatch: 1, acceptance_conclusion: 1 }
              }
            }],
            humanActionChecklist: ["人工确认"]
          }
        },
        bundleSummary: { assetEntryCount: 2, deliveryEntryCount: 1, bindingEntryCount: 1, unboundBindingCount: 1, governanceGateCount: 1, candidateChangeCount: 6, humanReviewItemCount: 2, runtimeTouched: false }
      };
      await writeArtifact(options.outputDir, "dpa-pack-asset-bundle-candidate.json", result);
      return result;
    },
    async buildDpaFormalPackDescriptorBundle() {
      return {
        descriptorBundle: {
          schemaVersion: "dpa_formal_pack_descriptor_bundle_v1"
        },
        runtimeBindingSummary: {
          nodeBindingCount: 0
        }
      };
    },
    async buildDpaFormalPackRegistryIndex() {
      return {
        registryIndex: {
          schemaVersion: "dpa_formal_pack_registry_index_v1",
          descriptors: []
        }
      };
    }
  };
}

function createFakeHermesClient() {
  const calls = [];
  const byProfile = {
    evidence_collect: {
      evidence_summary: "已补充证据方案",
      evidence_gaps: ["gap_1"],
      recommended_sources: ["公开网页"],
      verification_steps: ["核查官网"],
      dkb_writeback_plan: ["回写 source_document"],
      major_uncertainties: ["仍需人工确认"]
    },
    evidence_resolve: {
      resolution_summary: "已推进第一轮联网核查",
      verified_findings: [{ finding_id: "finding_1", candidate_id: "cand_rule_1", status: "partially_verified", summary: "官网材料已找到一部分佐证" }],
      unresolved_gaps: [{ gap_id: "gap_1", candidate_id: "cand_action_1", reason: "还缺更高权威来源" }],
      conflict_inputs: [{ conflict_id: "conflict_1", candidate_ids: ["cand_rule_1"], summary: "可进入冲突审查" }],
      source_candidates: [{ source_type: "webpage", url: "https://example.com/evidence" }],
      followup_actions: ["继续补高权威证据"],
      semantic_advisories: [
        {
          candidate_id: "cand_rule_1",
          suggested_evidence_status: "needs_more_evidence",
          reason: "补证阶段认为当前只完成了部分公开佐证，仍要继续补高权威证据。",
          confidence: 0.74,
          review_hints: ["优先继续补证"]
        }
      ]
    },
    conflict_review: {
      conflict_summary: "已识别冲突",
      confirmed_conflicts: ["conflict_1"],
      false_conflicts: [],
      boundary_conflicts: [],
      arbitration_plan: ["人工裁决"],
      human_decisions_required: ["rule_scope"],
      semantic_advisories: [
        {
          candidate_id: "cand_rule_1",
          suggested_scope_status: "scope_clear",
          suggested_conflict_status: "none",
          reason: "冲突复审认为该条规则的范围已经可被限定，不再保留冲突标记。",
          confidence: 0.82,
          review_hints: ["继续人工审批"]
        }
      ]
    },
    pack_synthesize: {
      pack_summary: "已形成初版",
      pack_scope: ["渠道合作商筛选"],
      rule_sets: ["规则集A"],
      tool_bindings: ["hermes_sidecar"],
      workflow_outline: ["步骤1"],
      approval_gates: ["人工审批"],
      unresolved_items: ["gap_1"],
      next_actions: ["继续补证据"]
    },
    cross_review: {
      review_verdict: "可以继续，但不能直接发布",
      agreement_points: ["都要求人工审批"],
      disagreement_points: ["证据充分性判断仍有差异"],
      missing_evidence: ["gap_1"],
      release_blockers: ["未完成补证据"],
      semantic_advisories: [
        {
          candidate_id: "cand_rule_1",
          suggested_pde_class: "business_rule_candidate",
          reason: "交叉复审认为这条候选仍应留在业务规则候选层，不要提前提升为正式规则。",
          confidence: 0.77,
          review_hints: ["保持候选态"]
        }
      ],
      final_recommendation: {
        status: "candidate_only",
        nextStep: "继续补证据并人工审批"
      }
    }
  };
  function resolveProfilePayload(profile) {
    const normalized = String(profile || "").trim();
    const fallbackMap = {
      evidence_collect_web: "evidence_collect",
      evidence_collect_internal: "evidence_collect",
      evidence_collect_boundary: "evidence_collect",
      evidence_resolve_web: "evidence_resolve",
      evidence_resolve_internal: "evidence_resolve",
      evidence_resolve_boundary: "evidence_resolve",
      conflict_review_boundary: "conflict_review"
    };
    return byProfile[normalized] || byProfile[fallbackMap[normalized]] || {};
  }
  return {
    async run(payload) {
      calls.push(payload);
      return {
        ok: true,
        profile: payload.profile,
        model: "doubao-seed-2.0-pro",
        finalResponse: JSON.stringify(resolveProfilePayload(payload.profile)),
        rawResult: { final_response: "ok" }
      };
    },
    getCalls() {
      return calls;
    }
  };
}

function createFakeTadNativeClient() {
  const calls = [];
  const byProfile = {
    evidence_collect: {
      evidence_summary: "已补充证据方案",
      evidence_gaps: ["gap_1"],
      recommended_sources: ["公开网页"],
      verification_steps: ["核查官网"],
      dkb_writeback_plan: ["回写 source_document"],
      major_uncertainties: ["仍需人工确认"]
    },
    evidence_resolve: {
      resolution_summary: "已推进第一轮联网核查",
      verified_findings: [{ finding_id: "finding_1", candidate_id: "cand_rule_1", status: "partially_verified", summary: "官网材料已找到一部分佐证" }],
      unresolved_gaps: [{ gap_id: "gap_1", candidate_id: "cand_action_1", reason: "还缺更高权威来源" }],
      conflict_inputs: [{ conflict_id: "conflict_1", candidate_ids: ["cand_rule_1"], summary: "可进入冲突审查" }],
      source_candidates: [{ source_type: "webpage", url: "https://example.com/evidence" }],
      followup_actions: ["继续补高权威证据"],
      semantic_advisories: [
        {
          candidate_id: "cand_rule_1",
          suggested_evidence_status: "needs_more_evidence",
          reason: "补证阶段认为当前只完成了部分公开佐证，仍要继续补高权威证据。",
          confidence: 0.74,
          review_hints: ["优先继续补证"]
        }
      ]
    },
    conflict_review: {
      conflict_summary: "已识别冲突",
      confirmed_conflicts: ["conflict_1"],
      false_conflicts: [],
      boundary_conflicts: [],
      arbitration_plan: ["人工裁决"],
      human_decisions_required: ["rule_scope"],
      semantic_advisories: [
        {
          candidate_id: "cand_rule_1",
          suggested_scope_status: "scope_clear",
          suggested_conflict_status: "none",
          reason: "冲突复审认为该条规则的范围已经可被限定，不再保留冲突标记。",
          confidence: 0.82,
          review_hints: ["继续人工审批"]
        }
      ]
    },
    pack_synthesize: {
      pack_summary: "已形成初版",
      pack_scope: ["渠道合作商筛选"],
      rule_sets: ["规则集A"],
      tool_bindings: ["tad_native"],
      workflow_outline: ["步骤1"],
      approval_gates: ["人工审批"],
      unresolved_items: ["gap_1"],
      next_actions: ["继续补证据"]
    },
    cross_review: {
      review_verdict: "可以继续，但不能直接发布",
      agreement_points: ["都要求人工审批"],
      disagreement_points: ["证据充分性判断仍有差异"],
      missing_evidence: ["gap_1"],
      release_blockers: ["未完成补证据"],
      semantic_advisories: [
        {
          candidate_id: "cand_rule_1",
          suggested_pde_class: "business_rule_candidate",
          reason: "交叉复审认为这条候选仍应留在业务规则候选层，不要提前提升为正式规则。",
          confidence: 0.77,
          review_hints: ["保持候选态"]
        }
      ],
      final_recommendation: {
        status: "candidate_only",
        nextStep: "继续补证据并人工审批"
      }
    }
  };
  function resolveProfilePayload(profile) {
    const normalized = String(profile || "").trim();
    const fallbackMap = {
      evidence_collect_web: "evidence_collect",
      evidence_collect_internal: "evidence_collect",
      evidence_collect_boundary: "evidence_collect",
      evidence_resolve_web: "evidence_resolve",
      evidence_resolve_internal: "evidence_resolve",
      evidence_resolve_boundary: "evidence_resolve",
      conflict_review_boundary: "conflict_review"
    };
    return byProfile[normalized] || byProfile[fallbackMap[normalized]] || {};
  }
  return {
    getConfig() {
      return {
        timeoutMs: 4800
      };
    },
    async runTask(request) {
      calls.push(request);
      return {
        finalResponse: JSON.stringify(resolveProfilePayload(request.roleProfile)),
        finalResponseJson: resolveProfilePayload(request.roleProfile)
      };
    },
    getCalls() {
      return calls;
    }
  };
}

function buildFakeAppOverrides(dkbAgent, hermesClient, tadNativeClient = null) {
  return {
    dkbAgent,
    frontchainAgent: createBoundFakeFrontchainAgent(dkbAgent),
    hermesClient,
    tadNativeClient
  };
}

function createScopeBlockedDkbAgent() {
  const agent = createFakeDkbAgent();
  agent.buildDkbBusinessKnowledgeBase = async (options = {}) => {
    const result = {
      knowledgeBase: {
        schemaVersion: "tad_os_dkb_business_knowledge_base_v1",
        knowledgeScope: {
          tenantId: "zhuoyi",
          projectId: "channel_growth",
          domainId: "industrial_distribution",
          collectionId: "zhuoyi_channel_docs",
          sourceSetId: "zhuoyi_channel_docs__batch_blocked"
        },
        knowledgeCollectionsSummary: {
          facts: 4,
          rules: 2
        },
        governanceQueue: {
          reviewRequiredCount: 1,
          humanReviewQueueCount: 1,
          evidenceGapCount: 0,
          conflictCount: 0,
          boundaryQuestionCount: 0
        },
        isolationBoundary: {
          isolated: false,
          isolationIssues: [
            {
              issueId: "scope_mixed_domain",
              issueType: "mixed_scope",
              field: "domainId",
              severity: "high",
              message: "当前资料出现跨 domain 混入，不能继续。"
            }
          ]
        },
        nextActions: [
          {
            actionId: "split_mixed_sources",
            priority: "P0",
            title: "处理隔离问题",
            reason: "必须先拆分混入资料。"
          }
        ],
        trustSnapshot: {
          trustState: "blocked",
          trustedSignals: ["资料已完成初步整理。"],
          openRisks: ["存在跨 domain 混入。"],
          humanReviewRequired: true,
          canProceed: false,
          nextStage: "dkb_scope_isolation_review",
          proceedCondition: "必须先完成资料隔离，Hermes 不应继续推进后续审查。"
        },
        safetyBoundary: {
          canAffectPack: false,
          requiresHumanReview: true
        }
      },
      knowledgeScope: {
        tenantId: "zhuoyi",
        projectId: "channel_growth",
        domainId: "industrial_distribution",
        collectionId: "zhuoyi_channel_docs",
        sourceSetId: "zhuoyi_channel_docs__batch_blocked"
      },
      isolationBoundary: {
        isolated: false,
        isolationIssues: [
          {
            issueId: "scope_mixed_domain",
            issueType: "mixed_scope",
            field: "domainId",
            severity: "high",
            message: "当前资料出现跨 domain 混入，不能继续。"
          }
        ]
      }
    };
    await fs.mkdir(options.outputDir, { recursive: true });
    await fs.writeFile(path.join(options.outputDir, "dkb-business-knowledge-base.json"), JSON.stringify(result.knowledgeBase, null, 2));
    return result;
  };
  return agent;
}

async function createOrchestrationSourceRoot() {
  const localTmpRoot = path.join(process.cwd(), "tmp");
  await fs.mkdir(localTmpRoot, { recursive: true });
  const sourceRoot = await fs.mkdtemp(path.join(localTmpRoot, "tad-os-hermes-source-"));
  await fs.mkdir(path.join(sourceRoot, "notes"), { recursive: true });
  await fs.writeFile(
    path.join(sourceRoot, "notes", "source.md"),
    "# 业务资料\n\n用于 Hermes 编排测试。\n",
    "utf8"
  );
  return sourceRoot;
}

async function waitForProgressStatus(outputDir, expectedStatus, timeoutMs = 2000) {
  const progressPath = path.join(outputDir, "hermes-orchestration-progress.json");
  const deadline = Date.now() + timeoutMs;
  while (Date.now() <= deadline) {
    try {
      const progress = JSON.parse(await fs.readFile(progressPath, "utf8"));
      if (progress.status === expectedStatus) {
        return progress;
      }
    } catch (error) {
      if (!error || error.code !== "ENOENT") {
        throw error;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`progress_status_timeout:${expectedStatus}`);
}

test("Hermes 多角色编排会按顺序运行并返回交叉复审结果", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const server = createApp(buildFakeAppOverrides(dkbAgent, hermesClient));
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "不能动主链，正式发布前必须人工审批",
    llmBinding: {
      providerKind: "openai-compatible",
      providerBaseUrl: "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions",
      providerApiKeyEnvName: "ARK_API_KEY",
      model: "doubao-seed-2.0-pro",
      thinkingType: "enabled"
    },
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_workbench_hermes_pack_orchestration_v1");
  assert.deepEqual(response.body.orchestrationSummary.stageOrder, [
    "evidence_collect",
    "evidence_resolve",
    "conflict_review",
    "pack_synthesize",
    "cross_review"
  ]);
  assert.equal(response.body.orchestrationSummary.completedStageCount, 5);
  assert.equal(response.body.orchestrationSummary.pendingStageCount, 0);
  assert.equal(response.body.orchestrationSummary.orchestrationPlan.status, "ready");
  assert.deepEqual(response.body.orchestrationSummary.orchestrationPlan.stageOrder, [
    "evidence_collect",
    "evidence_resolve",
    "conflict_review",
    "pack_synthesize",
    "cross_review"
  ]);
  assert.ok(Array.isArray(response.body.workbenchIntent.reviewFocus));
  assert.ok(response.body.workbenchIntent.reviewFocus.length >= 1);
  assert.equal(response.body.workbenchIntent.nextActionBias, "boundary_first");
  assert.match(response.body.orchestrationSummary.orchestrationPlan.stages[0].planReason, /当前意图明确要求优先补证据/u);
  assert.equal(response.body.orchestrationSummary.pipelineCurrentTrustStageKey, "knowledgeBase");
  assert.equal(response.body.orchestrationSummary.pipelineCurrentTrustSnapshot.trustState, "needs_evidence");
  assert.equal(response.body.businessKnowledgeBase.knowledgeScope.tenantId, "zhuoyi");
  assert.equal(response.body.stageResults.pdeInputContract.schemaVersion, "tad_os_pde_input_contract_v1");
  assert.equal(response.body.orchestrationSummary.finalRecommendation.review_verdict, "可以继续，但不能直接发布");
  assert.equal(response.body.evidenceWriteback.schemaVersion, "tad_os_dkb_evidence_writeback_v1");
  assert.equal(
    response.body.governanceClosedLoop.governanceResolutionZone.schemaVersion,
    "tad_os_dkb_governance_resolution_zone_v1"
  );
  assert.equal(response.body.governanceClosedLoop.summary.semanticAdvisoryCount, 1);
  assert.equal(response.body.governanceClosedLoop.semanticAdvisories[0].candidateId, "cand_rule_1");
  assert.equal(
    response.body.governanceClosedLoop.semanticAdvisories[0].suggestedEvidenceStatus,
    "needs_more_evidence"
  );
  assert.equal(
    response.body.governanceClosedLoop.semanticAdvisories[0].suggestedConflictStatus,
    "none"
  );
  assert.equal(
    response.body.governanceClosedLoop.semanticAdvisories[0].suggestedScopeStatus,
    "scope_clear"
  );
  assert.equal(
    response.body.governanceClosedLoop.semanticAdvisories[0].suggestedPdeClass,
    "business_rule_candidate"
  );
  assert.equal(
    response.body.governanceClosedLoop.postReviewSemantic.governanceResolutionRef.schemaVersion,
    "tad_os_dkb_governance_resolution_zone_v1"
  );
  assert.equal(response.body.governanceClosedLoop.postReviewSemantic.semanticAdvisoryRef.advisoryCount, 1);
  assert.equal(
    response.body.governanceClosedLoop.postReviewSemantic.gradedCandidates[0].semanticAdvisory.suggestedScopeStatus,
    "scope_clear"
  );
  assert.equal(
    response.body.governanceClosedLoop.postReviewSemantic.gradedCandidates[0].semanticAdvisory.suggestedEvidenceStatus,
    "needs_more_evidence"
  );
  assert.equal(
    response.body.governanceClosedLoop.summary.verifiedCandidateCount,
    1
  );
  assert.ok(response.body.stageResults.evidenceWriteback.writebackSummary.itemCount > 0);
  assert.equal(
    response.body.stageResults.governanceClosedLoop.governanceResolutionZone.finalRecommendation.status,
    "candidate_only"
  );
  assert.ok(Number.isFinite(response.body.orchestrationSummary.executionSummary.totalDurationMs));
  assert.equal(response.body.orchestrationSummary.executionSummary.stageTimeline.length, 5);
  assert.ok(response.body.orchestrationSummary.executionSummary.stageTimeline.every((item) => item.status === "completed"));
  assert.ok(response.body.orchestrationSummary.executionSummary.stageTimeline.every((item) => Number.isFinite(item.durationMs)));
  assert.equal(response.body.progressArtifactPath, path.join(outputDir, "hermes-orchestration-progress.json"));

  const calls = hermesClient.getCalls();
  assert.deepEqual(calls.map((item) => item.profile), [
    "evidence_collect",
    "evidence_resolve",
    "conflict_review",
    "pack_synthesize",
    "cross_review"
  ]);
  assert.deepEqual(calls[0].model_config, {
    provider_kind: "openai-compatible",
    provider_base_url: "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions",
    provider_api_key_env_name: "ARK_API_KEY",
    model: "doubao-seed-2.0-pro",
    thinking_type: "enabled"
  });
  assert.equal(calls[0].enabled_toolsets, undefined);
  assert.deepEqual(calls[0].disabled_toolsets, ["browser"]);
  assert.deepEqual(calls[1].enabled_toolsets, ["browser"]);
  assert.match(calls[1].message, /evidenceWriteback/u);
  assert.match(calls[1].message, /sourceEvidenceTask/u);
  assert.match(calls[1].message, /recommendedSources/u);
  assert.match(calls[1].message, /writebackSummary/u);
  assert.doesNotMatch(calls[1].message, /candidateTaskQueueSummary/u);
  assert.doesNotMatch(calls[1].message, /verificationSteps/u);
  assert.match(calls[1].message, /trustContext/u);
  assert.match(calls[1].message, /currentTrustStageKey/u);
  assert.match(calls[1].message, /read_source_by_id/u);
  assert.doesNotMatch(calls[1].message, /read_context_by_id/u);
  assert.doesNotMatch(calls[1].message, /pdeInputContract/u);
  assert.doesNotMatch(calls[1].message, /policyContext/u);
  assert.match(calls[1].message, /当前阶段被选中的原因/u);
  assert.match(calls[2].message, /evidenceResolution/u);
  assert.match(calls[2].message, /read_decision_by_id/u);
  assert.match(calls[2].message, /read_context_by_id/u);
  assert.doesNotMatch(calls[2].message, /assetGraph/u);
  assert.doesNotMatch(calls[2].message, /assetBundle/u);
  assert.match(calls[3].message, /conflictReview/u);
  assert.match(calls[3].message, /"review":/u);
  assert.doesNotMatch(calls[3].message, /sampleCandidates/u);
  assert.match(calls[4].message, /conflictReview/u);
  assert.match(calls[4].message, /packSynthesis/u);
  assert.match(calls[4].message, /currentTrustStageKey/u);
  assert.match(calls[4].message, /governanceReview/u);
  assert.doesNotMatch(calls[4].message, /policyContext/u);
  assert.doesNotMatch(calls[4].message, /assetGraph/u);
  assert.doesNotMatch(calls[4].message, /orchestration/u);

  const progressSnapshot = JSON.parse(await fs.readFile(response.body.progressArtifactPath, "utf8"));
  const requestArtifact = JSON.parse(await fs.readFile(path.join(outputDir, "hermes-orchestration-request.json"), "utf8"));
  assert.equal(progressSnapshot.schemaVersion, "tad_os_workbench_hermes_orchestration_progress_v1");
  assert.equal(progressSnapshot.status, "completed");
  assert.equal(progressSnapshot.workbenchIntent.businessGoalSource, "explicit");
  assert.ok(Array.isArray(progressSnapshot.workbenchIntent.reviewFocus));
  assert.deepEqual(requestArtifact.embedding, { enabled: false });
  assert.deepEqual(progressSnapshot.embedding, { enabled: false });
  assert.deepEqual(response.body.orchestrationSummary.embedding, { enabled: false });
  assert.equal(requestArtifact.llmBinding.model, "doubao-seed-2.0-pro");
  assert.equal(requestArtifact.llmBinding.providerApiKeyEnvName, "ARK_API_KEY");
  assert.equal(requestArtifact.workbenchIntent.businessGoalSource, "explicit");
  assert.equal(requestArtifact.llmStrategy.defaultBinding.model, "doubao-seed-2.0-pro");
  assert.equal(response.body.orchestrationSummary.llmStrategy.defaultBinding.model, "doubao-seed-2.0-pro");
  assert.equal(response.body.workbenchIntent.businessGoalSource, "explicit");
  assert.equal(response.body.orchestrationSummary.stageModelBindings[0].llmBinding.model, "doubao-seed-2.0-pro");
  assert.equal(response.body.orchestrationSummary.trustControlContracts.length, 5);
  assert.equal(
    response.body.orchestrationSummary.trustControlContracts[0].trustControlContract.schemaVersion,
    "tad_os_agent_trust_control_contract_v1"
  );
  assert.equal(progressSnapshot.executionSummary.completedStageCount, 5);
  assert.equal(progressSnapshot.executionSummary.pendingStageCount, 0);
  assert.equal(progressSnapshot.executionSummary.stageTimeline.length, 5);
  assert.deepEqual(
    (await fs.readdir(outputDir)).filter((item) => item.startsWith("hermes-orchestration-stage-")).sort(),
    [
      "hermes-orchestration-stage-conflict_review.json",
      "hermes-orchestration-stage-cross_review.json",
      "hermes-orchestration-stage-evidence_collect.json",
      "hermes-orchestration-stage-evidence_resolve.json",
      "hermes-orchestration-stage-pack_synthesize.json"
    ]
  );
  const crossReviewStageArtifact = JSON.parse(
    await fs.readFile(path.join(outputDir, "hermes-orchestration-stage-cross_review.json"), "utf8")
  );
  assert.equal(crossReviewStageArtifact.trustControlContract.schemaVersion, "tad_os_agent_trust_control_contract_v1");
  assert.ok(await fs.readFile(path.join(outputDir, "dkb-governance-resolution-zone.json"), "utf8"));
  assert.ok(await fs.readFile(path.join(outputDir, "pde-semantic-grading-post-review.json"), "utf8"));
  assert.ok(await fs.readFile(path.join(outputDir, "pde-build-strategy-draft-post-review.json"), "utf8"));
});

test("多角色编排可显式切到 tad_native 执行 harness，且不会调用 Hermes", async (t) => {
  const tadNativeClient = createFakeTadNativeClient();
  const hermesClient = {
    async run() {
      throw new Error("hermes_should_not_be_called");
    }
  };
  const dkbAgent = createFakeDkbAgent();
  const server = createApp(buildFakeAppOverrides(dkbAgent, hermesClient, tadNativeClient));
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-native-orchestration-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    executionHarnessKind: "tad_native",
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "不能动主链，正式发布前必须人工审批",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.completedStageCount, 5);
  assert.equal(tadNativeClient.getCalls().length, 5);
  assert.equal(response.body.stageResults.orchestration[0].executionResult.adapterKind, "tad_native");
  assert.equal(response.body.stageResults.orchestration[0].executionResult.executionHarness.harnessKind, "tad_native");
  assert.equal(response.body.stageResults.orchestration.at(-1).executionResult.executionHarness.executionOwner, "tad_native_executor");
});

test("多角色编排显式选择 tad_native 但客户端不合格时会明确失败", async (t) => {
  const dkbAgent = createFakeDkbAgent();
  const hermesClient = createFakeHermesClient();
  const server = createApp(buildFakeAppOverrides(dkbAgent, hermesClient, {}));
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-native-orchestration-missing-client-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    executionHarnessKind: "tad_native",
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory"
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "workbench_hermes_pack_orchestration_failed");
  assert.match(response.body.details.join("\n"), /missing_tad_native_client/u);
  assert.equal(hermesClient.getCalls().length, 0);
});

test("多角色编排支持后台启动并用进度工件重建最终结果", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const server = createApp(buildFakeAppOverrides(dkbAgent, hermesClient));
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-async-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const startResponse = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    async: true
  });

  assert.equal(startResponse.statusCode, 202);
  assert.equal(startResponse.body.schemaVersion, "tad_os_workbench_hermes_orchestration_async_start_v1");
  assert.equal(startResponse.body.accepted, true);
  assert.equal(startResponse.body.outputDir, outputDir);
  assert.match(startResponse.body.progressEndpoint, /orchestration-progress/u);
  assert.match(startResponse.body.traceEndpoint, /orchestration-trace/u);

  const progressSnapshot = await waitForProgressStatus(outputDir, "completed");
  assert.deepEqual(progressSnapshot.embedding, { enabled: false });
  assert.equal(progressSnapshot.executionSummary.completedStageCount, 5);

  const resumeResponse = await invoke(server, "POST", "/api/v0/agent-harness/hermes/resume-pack-orchestration", {
    outputDir
  });

  assert.equal(resumeResponse.statusCode, 200);
  assert.equal(resumeResponse.body.orchestrationStatus, "completed");
  assert.equal(resumeResponse.body.resumeSummary.resumed, true);
  assert.equal(resumeResponse.body.orchestrationSummary.completedStageCount, 5);
  assert.deepEqual(resumeResponse.body.orchestrationSummary.embedding, { enabled: false });
});

test("多角色编排会保留显式 embedding 控制面且不泄露密钥", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createScopeBlockedDkbAgent();
  const server = createApp(buildFakeAppOverrides(dkbAgent, hermesClient));
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-embedding-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    embedding: {
      enabled: true,
      batchSize: 4,
      config: {
        provider: "ark",
        model: "doubao-embedding-large",
        apiKey: "secret-embedding-key"
      }
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationStatus, "blocked_preflight");
  assert.deepEqual(response.body.orchestrationSummary.embedding, {
    enabled: true,
    batchSize: 4,
    provider: "ark",
    model: "doubao-embedding-large"
  });

  const requestArtifactText = await fs.readFile(path.join(outputDir, "hermes-orchestration-request.json"), "utf8");
  const progressSnapshotText = await fs.readFile(path.join(outputDir, "hermes-orchestration-progress.json"), "utf8");
  const requestArtifact = JSON.parse(requestArtifactText);
  const progressSnapshot = JSON.parse(progressSnapshotText);
  assert.deepEqual(requestArtifact.embedding, response.body.orchestrationSummary.embedding);
  assert.deepEqual(progressSnapshot.embedding, response.body.orchestrationSummary.embedding);
  assert.doesNotMatch(requestArtifactText, /secret-embedding-key/u);
  assert.doesNotMatch(progressSnapshotText, /secret-embedding-key/u);
  assert.equal(hermesClient.getCalls().length, 0);
});

test("前置链可信状态阻断时 Hermes 编排会在 preflight 停止", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createScopeBlockedDkbAgent();
  const server = createApp(buildFakeAppOverrides(dkbAgent, hermesClient));
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-blocked-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory"
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationStatus, "blocked_preflight");
  assert.equal(response.body.orchestrationSummary.status, "blocked_preflight");
  assert.deepEqual(response.body.orchestrationSummary.stageOrder, []);
  assert.equal(response.body.orchestrationSummary.orchestrationPlan.status, "blocked_preflight");
  assert.equal(response.body.orchestrationSummary.orchestrationPlan.currentTrustStageKey, "knowledgeBase");
  assert.equal(response.body.orchestrationSummary.orchestrationPlan.currentTrustSnapshot.nextStage, "dkb_scope_isolation_review");
  assert.equal(hermesClient.getCalls().length, 0);

  const progressSnapshot = JSON.parse(await fs.readFile(response.body.progressArtifactPath, "utf8"));
  assert.equal(progressSnapshot.status, "blocked_preflight");
});

test("资料已隔离时不会因为过严的 scope 标记误拦证据编排", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildKnowledgeBase = dkbAgent.buildDkbBusinessKnowledgeBase;
  dkbAgent.buildDkbBusinessKnowledgeBase = async function buildIsolatedButNeedsEvidence(options = {}) {
    const result = await originalBuildKnowledgeBase.call(this, options);
    result.knowledgeBase.isolationBoundary = {
      isolated: true,
      isolationIssues: []
    };
    result.isolationBoundary = {
      isolated: true,
      isolationIssues: []
    };
    result.knowledgeBase.trustSnapshot = {
      trustState: "needs_evidence",
      trustedSignals: ["资料范围隔离已通过。"],
      openRisks: ["仍有证据缺口。", "仍有冲突待审。"],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "dkb_scope_isolation_review",
      proceedCondition: "需要继续补证据和冲突审查。"
    };
    return result;
  };

  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-isolated-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory"
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationStatus, "completed");
  assert.deepEqual(response.body.orchestrationSummary.stageOrder, [
    "evidence_collect",
    "evidence_resolve",
    "conflict_review",
    "pack_synthesize",
    "cross_review"
  ]);
});

test("前置链可信状态已就绪时 Hermes 编排会裁掉不必要阶段", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildKnowledgeBase = dkbAgent.buildDkbBusinessKnowledgeBase;
  const originalBuildSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  const originalBuildAssetBundle = frontchainAgent.buildDpaPackAssetBundleCandidate;

  dkbAgent.buildDkbBusinessKnowledgeBase = async function buildReadyKnowledgeBase(options = {}) {
    const result = await originalBuildKnowledgeBase.call(this, options);
    result.knowledgeBase.governanceQueue = {
      reviewRequiredCount: 0,
      humanReviewQueueCount: 0,
      evidenceGapCount: 0,
      conflictCount: 0,
      boundaryQuestionCount: 0
    };
    result.knowledgeBase.nextActions = [];
    result.knowledgeBase.trustSnapshot = {
      trustState: "ready_for_next_stage",
      trustedSignals: ["资料范围清晰。", "知识库候选已可继续使用。"],
      openRisks: [],
      humanReviewRequired: false,
      canProceed: true,
      nextStage: "pde_semantic_grading",
      proceedCondition: "可继续进入 PDE。"
    };
    return result;
  };

  frontchainAgent.buildPdeSemanticGrading = async function buildReadySemanticGrading(options = {}) {
    const result = await originalBuildSemanticGrading.call(this, options);
    result.semanticGrading.trustSnapshot = {
      trustState: "ready_for_next_stage",
      trustedSignals: ["语义分级已完成。"],
      openRisks: [],
      humanReviewRequired: false,
      canProceed: true,
      nextStage: "pde_build_strategy_draft",
      proceedCondition: "可继续进入策略草案。"
    };
    result.conflictFindings = [];
    result.evidenceGaps = [];
    result.boundaryQuestions = [];
    result.humanReviewQueue = [];
    return result;
  };

  frontchainAgent.buildDpaPackAssetBundleCandidate = async function buildReadyAssetBundle(options = {}) {
    const result = await originalBuildAssetBundle.call(this, options);
    result.assetBundleCandidate.trustSnapshot = {
      trustState: "ready_for_next_stage",
      trustedSignals: ["候选包结构已可综合审阅。"],
      openRisks: [],
      humanReviewRequired: false,
      canProceed: true,
      nextStage: null,
      proceedCondition: "可直接进入综合审查。"
    };
    result.assetBundleCandidate.reviewChecklist = {
      openBindings: [],
      governanceGates: [],
      humanActionChecklist: []
    };
    result.bundleSummary.humanReviewItemCount = 0;
    return result;
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-trimmed-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory"
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.orchestrationPlan.status, "ready");
  assert.deepEqual(response.body.orchestrationSummary.stageOrder, [
    "pack_synthesize",
    "cross_review"
  ]);
  assert.deepEqual(response.body.orchestrationSummary.orchestrationPlan.stageOrder, [
    "pack_synthesize",
    "cross_review"
  ]);

  const calls = hermesClient.getCalls();
  assert.deepEqual(calls.map((item) => item.profile), [
    "pack_synthesize",
    "cross_review"
  ]);
  assert.equal(response.body.orchestrationSummary.executionSummary.stageTimeline.length, 2);
});

test("多角色编排支持统一模型策略里的阶段级覆盖", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const server = createApp(buildFakeAppOverrides(dkbAgent, hermesClient));
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-strategy-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    llmStrategy: {
      defaultBinding: {
        providerKind: "openai-compatible",
        model: "doubao-seed-2.0-pro",
        thinkingType: "enabled"
      },
      taskBindings: {
        cross_review: {
          model: "doubao-seed-2.0-review",
          thinkingType: "disabled"
        }
      }
    }
  });

  assert.equal(response.statusCode, 200);
  const calls = hermesClient.getCalls();
  const crossReviewCall = calls.find((item) => item.profile === "cross_review");
  const evidenceCollectCall = calls.find((item) => item.profile === "evidence_collect");
  assert.deepEqual(evidenceCollectCall.model_config, {
    provider_kind: "openai-compatible",
    model: "doubao-seed-2.0-pro",
    thinking_type: "enabled"
  });
  assert.deepEqual(crossReviewCall.model_config, {
    provider_kind: "openai-compatible",
    model: "doubao-seed-2.0-review",
    thinking_type: "disabled"
  });
  assert.equal(
    response.body.orchestrationSummary.stageModelBindings.find((item) => item.stageId === "cross_review").llmBinding.model,
    "doubao-seed-2.0-review"
  );
  assert.deepEqual(
    response.body.orchestrationSummary.stageModelBindings.find((item) => item.stageId === "cross_review").llmBindingAppliedScopes,
    ["default", "task:cross_review"]
  );

  const requestArtifact = JSON.parse(await fs.readFile(path.join(outputDir, "hermes-orchestration-request.json"), "utf8"));
  assert.equal(requestArtifact.llmStrategy.taskBindings.cross_review.model, "doubao-seed-2.0-review");
});

test("多角色编排支持阶段 focus 角色三层叠加的模型策略", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildAdaptiveLlmEvidenceWriteback(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_adaptive_llm_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_adaptive_llm_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        statement: "需要公开权威来源补证",
        reason: "当前候选仍缺高权威公开证据",
        queryHints: ["工业渠道拓展 政策 官网", "工业渠道拓展 行业 协会"],
        expectedEvidence: ["官网原文", "行业协会说明"]
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 1,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 0,
      publicResearchItemCount: 1,
      internalMaterialItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 1;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 1;
    return result;
  };
  const server = createApp(buildFakeAppOverrides(dkbAgent, hermesClient));
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-adaptive-llm-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    llmStrategy: {
      defaultBinding: {
        providerKind: "openai-compatible",
        model: "doubao-seed-2.0-pro"
      },
      stageBindings: {
        evidence_resolve: {
          thinkingType: "enabled"
        }
      },
      focusBindings: {
        balanced: {
          providerBaseUrl: "https://ark.example.com"
        }
      },
      roleBindings: {
        internal_evidence_analyst: {
          model: "doubao-seed-2.0-search"
        },
        boundary_analyst: {
          model: "doubao-seed-2.0-search"
        },
        web_evidence_researcher: {
          model: "doubao-seed-2.0-search"
        }
      }
    }
  });

  assert.equal(response.statusCode, 200);
  const calls = hermesClient.getCalls();
  const adaptiveEvidenceCall = calls.find((item) => [
    "evidence_resolve_web",
    "evidence_resolve_internal",
    "evidence_resolve_boundary"
  ].includes(item.profile));
  assert.ok(adaptiveEvidenceCall);
  assert.deepEqual(adaptiveEvidenceCall.model_config, {
    provider_kind: "openai-compatible",
    provider_base_url: "https://ark.example.com",
    model: "doubao-seed-2.0-search",
    thinking_type: "enabled"
  });

  const evidenceStage = response.body.stageResults.orchestration.find((item) => item.stageId === "evidence_resolve");
  assert.ok(evidenceStage);
  assert.ok(
    evidenceStage.roundResults[0].requestSummary.llmBindingAppliedScopes.includes("default")
  );
  assert.ok(
    evidenceStage.roundResults[0].requestSummary.llmBindingAppliedScopes.includes("stage:evidence_resolve")
  );
  assert.ok(
    evidenceStage.roundResults[0].requestSummary.llmBindingAppliedScopes.includes("focus:balanced")
  );
  assert.ok(
    evidenceStage.roundResults[0].requestSummary.llmBindingAppliedScopes.some((item) => item.startsWith("role:"))
  );
  assert.equal(evidenceStage.roundResults[0].requestSummary.llmBinding.model, "doubao-seed-2.0-search");
  assert.equal(evidenceStage.roundResults[0].requestSummary.llmBinding.providerBaseUrl, "https://ark.example.com");
  assert.equal(evidenceStage.roundResults[0].requestSummary.llmBinding.thinkingType, "enabled");
});

test("多角色编排会把候选级任务按批次交给 Hermes 继续推进", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildQueuedEvidenceWriteback(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    const evidenceQueueItems = Array.from({ length: 9 }, (_unused, index) => ({
      queueItemId: `evq_e_${index + 1}`,
      queueKind: "evidence_gap_resolution",
      candidateId: `cand_rule_e_${index + 1}`,
      priority: "P1",
      salvageBucket: index < 2 ? "evidence_priority" : null,
      salvagePriorityScore: index === 0 ? 0.96 : index === 1 ? 0.91 : 0.44 - index * 0.01,
      salvagePriorityBand: index < 2 ? "high" : "medium",
      shortlistedForSalvage: index < 2,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      requiresInternalMaterial: false,
      statement: `规则${index + 1}公开网页佐证`,
      reason: "需要公开来源补证据",
      queryHints: [`规则${index + 1} 官网`, `规则${index + 1} 行业 白皮书`],
      expectedEvidence: ["企业官网"]
    }));
    const conflictQueueItems = Array.from({ length: 9 }, (_unused, index) => ({
      queueItemId: `evq_c_${index + 1}`,
      queueKind: "conflict_review",
      candidateId: `cand_rule_c_${index + 1}`,
      priority: "P1",
      salvageBucket: index === 0 ? "conflict_priority" : null,
      salvagePriorityScore: index === 0 ? 0.92 : 0.52 - index * 0.01,
      salvagePriorityBand: index === 0 ? "high" : "medium",
      shortlistedForSalvage: index === 0,
      acquisitionMode: index === 0 ? "local_compare_first" : "public_web_first",
      publicWebResearchAllowed: index !== 0,
      requiresInternalMaterial: false,
      statement: `规则冲突${index + 1}`,
      reason: index === 0 ? "需要先本地对比重复项" : "需要公开来源核对",
      queryHints: [`规则冲突${index + 1} 数据 对比`],
      expectedEvidence: [index === 0 ? "本地源文件比对" : "第三方权威数据"]
    }));
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 18,
      evidenceGapItemCount: 9,
      conflictItemCount: 9,
      boundaryItemCount: 0,
      publicResearchItemCount: 17,
      internalMaterialItemCount: 0,
      duplicateReviewItemCount: 1
    };
    result.evidenceWriteback.candidateTaskQueue = [...evidenceQueueItems, ...conflictQueueItems];
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 18;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 17;
    return result;
  };
  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-batch-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "不能动主链，正式发布前必须人工审批",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });

  assert.equal(response.statusCode, 200);
  const calls = hermesClient.getCalls();
  const evidenceResolveCalls = calls.filter((item) => ["evidence_resolve", "evidence_resolve_web"].includes(item.profile));
  const conflictReviewCalls = calls.filter((item) => ["conflict_review", "conflict_review_boundary"].includes(item.profile));
  assert.equal(evidenceResolveCalls.length, 3);
  assert.equal(conflictReviewCalls.length, 2);
  assert.match(evidenceResolveCalls[0].message, /agentTaskWindow/u);
  assert.match(evidenceResolveCalls[1].message, /\[GOVERNANCE_FEEDBACK_JSON\]/u);
  assert.match(evidenceResolveCalls[1].message, /evidenceBacklinkCount/u);
  assert.match(evidenceResolveCalls[1].message, /priorityQueueCount/u);
  assert.match(evidenceResolveCalls[1].message, /needs_evidence/u);
  assert.match(evidenceResolveCalls[1].message, /recommendedSources/u);
  assert.doesNotMatch(evidenceResolveCalls[0].message, /"salvagePriorityScore": 0.96/u);
  assert.doesNotMatch(evidenceResolveCalls[0].message, /"queryHints": \[/u);
  assert.match(conflictReviewCalls[0].message, /agentTaskWindow/u);
  assert.match(conflictReviewCalls[0].message, /"salvageBucket": "conflict_priority"/u);
  assert.match(evidenceResolveCalls[0].message, /read_source_by_id/u);
  assert.match(conflictReviewCalls[0].message, /read_context_by_id/u);
  assert.doesNotMatch(evidenceResolveCalls[0].message, /pdeInputContract/u);
  assert.doesNotMatch(evidenceResolveCalls[0].message, /"workbenchIntent"/u);
  assert.doesNotMatch(conflictReviewCalls[0].message, /policyContext/u);

  const evidenceStage = response.body.stageResults.orchestration.find((item) => item.stageId === "evidence_resolve");
  const conflictStage = response.body.stageResults.orchestration.find((item) => item.stageId === "conflict_review");
  assert.equal(evidenceStage.requestSummary.autonomousBatchMode, true);
  assert.equal(conflictStage.requestSummary.autonomousBatchMode, true);
  assert.equal(evidenceStage.requestSummary.autonomousQueueItemCount, 18);
  assert.equal(conflictStage.requestSummary.autonomousQueueItemCount, 9);
  assert.equal(evidenceStage.requestSummary.contextAssemblyHistoryCarryMode, "focused");
  assert.equal(evidenceStage.requestSummary.contextAssemblyMaxPromptQueueItems, 3);
  assert.equal(conflictStage.requestSummary.contextAssemblyHistoryCarryMode, "decision_only");
  assert.equal(conflictStage.requestSummary.contextAssemblyMaxPromptQueueItems, 4);
  assert.equal(evidenceStage.requestSummary.agentTaskWindowStageId, "evidence_resolve");
  assert.equal(conflictStage.requestSummary.agentTaskWindowStageId, "conflict_review");
  assert.ok(typeof evidenceStage.roundResults[0].requestSummary.dominantRoleHint === "string");
  assert.ok(evidenceStage.roundResults[0].requestSummary.roleDistribution);
  assert.equal(evidenceStage.roundResults.length, 3);
  assert.equal(conflictStage.roundResults.length, 2);
  assert.equal(evidenceStage.executionResult.schemaVersion, "tad_os_agent_task_execution_result_v1");
  assert.equal(conflictStage.executionResult.adapterKind, "hermes");
  assert.equal(evidenceStage.roundResults[0].executionResult.adapterKind, "hermes");
  assert.ok(Array.isArray(evidenceStage.executionResult.governanceFeedback.evidenceBacklinks));
  assert.ok(evidenceStage.executionResult.governanceFeedback.evidenceBacklinks.length >= 1);
  assert.equal(response.body.governanceClosedLoop.summary.finalRecommendationStatus, "candidate_only");
});

test("多角色编排会把上一轮明确未解决的候选重新提到下一轮前面", async (t) => {
  const calls = [];
  let evidenceResolveRound = 0;
  const hermesClient = {
    async run(payload) {
      calls.push(payload);
      if (["evidence_resolve", "evidence_resolve_web"].includes(payload.profile)) {
        evidenceResolveRound += 1;
      }
      const byProfile = {
        evidence_collect: {
          evidence_summary: "已补充证据方案",
          evidence_gaps: ["gap_1"],
          recommended_sources: ["公开网页"],
          verification_steps: ["核查官网"],
          dkb_writeback_plan: ["回写 source_document"],
          major_uncertainties: ["仍需人工确认"]
        },
        evidence_resolve: evidenceResolveRound === 1
          ? {
            resolution_summary: "第一轮只确认还有一个高优先级候选未解决",
            verified_findings: [],
            unresolved_gaps: [
              {
                gap_id: "gap_round_1",
                candidate_id: "cand_rule_e_1",
                reason: "高权威来源还没补齐"
              }
            ],
            conflict_inputs: [],
            source_candidates: [],
            followup_actions: ["继续优先推进 cand_rule_e_1"]
          }
          : {
            resolution_summary: "第二轮已把上一轮遗留项继续推进",
            verified_findings: [],
            unresolved_gaps: [],
            conflict_inputs: [],
            source_candidates: [],
            followup_actions: []
          },
        conflict_review: {
          conflict_summary: "无新增冲突",
          confirmed_conflicts: [],
          false_conflicts: [],
          boundary_conflicts: [],
          arbitration_plan: [],
          human_decisions_required: []
        },
        pack_synthesize: {
          pack_summary: "已形成初版",
          pack_scope: ["渠道合作商筛选"],
          rule_sets: ["规则集A"],
          tool_bindings: ["hermes_sidecar"],
          workflow_outline: ["步骤1"],
          approval_gates: ["人工审批"],
          unresolved_items: ["gap_round_1"],
          next_actions: ["继续补证据"]
        },
        cross_review: {
          review_verdict: "继续推进",
          agreement_points: ["未解决项已被提回前面"],
          disagreement_points: [],
          missing_evidence: ["gap_round_1"],
          release_blockers: [],
          final_recommendation: {
            status: "candidate_only",
            nextStep: "继续补证据并人工审批"
          }
        }
      };
      const fallbackMap = {
        evidence_resolve_web: "evidence_resolve"
      };
      return {
        ok: true,
        profile: payload.profile,
        model: "doubao-seed-2.0-pro",
        finalResponse: JSON.stringify(byProfile[payload.profile] || byProfile[fallbackMap[payload.profile]] || {}),
        rawResult: { final_response: "ok" }
      };
    },
    getCalls() {
      return calls;
    }
  };
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildQueuedEvidenceWriteback(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = Array.from({ length: 16 }, (_unused, index) => ({
      queueItemId: `evq_e_${index + 1}`,
      queueKind: "evidence_gap_resolution",
      candidateId: `cand_rule_e_${index + 1}`,
      priority: "P2",
      reviewPriorityScore: 0.86 - index * 0.02,
      confidenceScore: 0.42 + index * 0.01,
      acquisitionMode: "public_web_first",
      publicWebResearchAllowed: true,
      requiresInternalMaterial: false,
      statement: `规则${index + 1}公开网页佐证`,
      reason: "需要公开来源补证据",
      queryHints: [`规则${index + 1} 官网`],
      expectedEvidence: ["企业官网"]
    }));
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 16,
      evidenceGapItemCount: 16,
      conflictItemCount: 0,
      boundaryItemCount: 0,
      publicResearchItemCount: 16,
      internalMaterialItemCount: 0,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 16;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 16;
    return result;
  };
  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-carry-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "不能动主链，正式发布前必须人工审批",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });

  assert.equal(response.statusCode, 200);
  const evidenceResolveCalls = hermesClient.getCalls().filter(
    (item) => ["evidence_resolve", "evidence_resolve_web"].includes(item.profile)
  );
  assert.equal(evidenceResolveCalls.length >= 2, true);
  assert.match(
    evidenceResolveCalls[1].message,
    /"queueItemId": "evq_e_1"[\s\S]*"queueItemId": "evq_e_9"/u
  );
  assert.match(evidenceResolveCalls[1].message, /继续推进（第 1 次回提）/u);
  assert.doesNotMatch(evidenceResolveCalls[1].message, /"reviewPriorityScore": 0.94/u);
  assert.doesNotMatch(evidenceResolveCalls[1].message, /"queryHints": \[/u);
  assert.doesNotMatch(evidenceResolveCalls[1].message, /"expectedEvidence": \[/u);
  assert.match(
    evidenceResolveCalls[1].message,
    /"queueItemId": "evq_e_1"[\s\S]*?"reason": "上一轮仍未解决，继续推进（第 1 次回提）。"/u
  );

  const evidenceStage = response.body.stageResults.orchestration.find((item) => item.stageId === "evidence_resolve");
  assert.equal(evidenceStage.roundResults.length >= 2, true);
  assert.equal(evidenceStage.roundResults[0].carryForwardItemCount, 1);
  assert.equal(evidenceStage.roundResults.at(-1).carryForwardItemCount, 0);
});

test("continueUntilBuildable 会在治理回写后继续跑到最终建包轮", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildGovernanceResolutionZone = dkbAgent.buildDkbGovernanceResolutionZone;
  const originalBuildSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  const originalBuildAssetBundle = frontchainAgent.buildDpaPackAssetBundleCandidate;

  dkbAgent.buildDkbGovernanceResolutionZone = async function buildLoopReadyGovernance(options = {}) {
    const result = await originalBuildGovernanceResolutionZone.call(this, options);
    result.knowledgeBase.trustSnapshot = {
      trustState: "ready_for_next_stage",
      trustedSignals: ["治理回写后知识库可信状态已收敛。"],
      openRisks: [],
      humanReviewRequired: false,
      canProceed: true,
      nextStage: "pde_semantic_grading",
      proceedCondition: "可继续进入 PDE。"
    };
    return result;
  };

  frontchainAgent.buildPdeSemanticGrading = async function buildLoopReadySemantic(options = {}) {
    const result = await originalBuildSemanticGrading.call(this, options);
    if (options.governanceResolutionZone) {
      result.semanticGrading.trustSnapshot = {
        trustState: "ready_for_next_stage",
        trustedSignals: ["治理回写后语义分级已稳定。"],
        openRisks: [],
        humanReviewRequired: false,
        canProceed: true,
        nextStage: "pde_build_strategy_draft",
        proceedCondition: "可继续进入策略草案。"
      };
      result.conflictFindings = [];
      result.evidenceGaps = [];
      result.boundaryQuestions = [];
      result.humanReviewQueue = [];
    }
    return result;
  };

  frontchainAgent.buildDpaPackAssetBundleCandidate = async function buildLoopReadyBundle(options = {}) {
    const result = await originalBuildAssetBundle.call(this, options);
    result.assetBundleCandidate.trustSnapshot = {
      trustState: "ready_for_next_stage",
      trustedSignals: ["候选包已满足综合建包轮输入。"],
      openRisks: [],
      humanReviewRequired: false,
      canProceed: true,
      nextStage: null,
      proceedCondition: "可直接进入综合建包与交叉复审。"
    };
    result.assetBundleCandidate.reviewChecklist = {
      openBindings: [],
      governanceGates: [],
      humanActionChecklist: []
    };
    result.bundleSummary.humanReviewItemCount = 0;
    return result;
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-loop-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "先补证据，再自动推进到可综合建包为止",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    continueUntilBuildable: true,
    maxCycleCount: 3
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.continueUntilBuildable, true);
  assert.equal(response.body.orchestrationSummary.cycleCount, 2);
  assert.deepEqual(response.body.orchestrationSummary.cyclePlans[0].stageOrder, [
    "evidence_collect",
    "evidence_resolve",
    "conflict_review",
    "pack_synthesize",
    "cross_review"
  ]);
  assert.deepEqual(response.body.orchestrationSummary.cyclePlans[1].stageOrder, [
    "pack_synthesize",
    "cross_review"
  ]);
  assert.deepEqual(response.body.orchestrationSummary.stageOrder, [
    "evidence_collect",
    "evidence_resolve",
    "conflict_review",
    "pack_synthesize",
    "cross_review",
    "pack_synthesize",
    "cross_review"
  ]);
  assert.equal(response.body.pipelineSummary.currentTrustSnapshot.trustState, "ready_for_next_stage");
  assert.equal(response.body.pipelineSummary.ingestionSchedulingProfile.schemaVersion, "tad_os_dkb_ingestion_scheduling_profile_v1");
  assert.equal(response.body.pipelineSummary.ingestionSchedulingProfile.recommendedBatchSize, 8);
  assert.equal(response.body.pipelineSummary.ingestionSchedulingProfile.recommendedParallelSlots, 2);
  assert.equal(
    response.body.stageResults.orchestration.filter((item) => item.cycleIndex === 2).length,
    2
  );

  const calls = hermesClient.getCalls();
  assert.deepEqual(calls.map((item) => item.profile), [
    "evidence_collect",
    "evidence_resolve",
    "conflict_review",
    "pack_synthesize",
    "cross_review",
    "pack_synthesize",
    "cross_review"
  ]);
});

test("continueUntilBuildable 在人工主导但仍允许重试时会跑到循环上限", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildGovernanceResolutionZone = dkbAgent.buildDkbGovernanceResolutionZone;
  const originalBuildSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  const originalBuildAssetBundle = frontchainAgent.buildDpaPackAssetBundleCandidate;

  dkbAgent.buildDkbGovernanceResolutionZone = async function buildHumanOnlyGovernance(options = {}) {
    const result = await originalBuildGovernanceResolutionZone.call(this, options);
    result.governanceResolutionZone.priorityQueue = [
      {
        queueItemId: "govq_human_only_1",
        priority: "P2",
        action: "先进入人工决策",
        requiresHumanDecision: true
      }
    ];
    result.governanceResolutionZone.resolutionSummary = {
      ...(result.governanceResolutionZone.resolutionSummary || {}),
      humanDecisionCandidateCount: 1,
      unresolvedGapCandidateCount: 1
    };
    return result;
  };

  frontchainAgent.buildPdeSemanticGrading = async function buildStalledSemantic(options = {}) {
    const result = await originalBuildSemanticGrading.call(this, options);
    if (options.governanceResolutionZone) {
      result.semanticGrading.trustSnapshot = {
        trustState: "needs_evidence",
        trustedSignals: ["治理回写后仍未形成新增可信推进。"],
        openRisks: ["仍需人工决策。"],
        humanReviewRequired: true,
        canProceed: false,
        nextStage: "dkb_evidence_resolution",
        proceedCondition: "仍需人工处理。"
      };
    }
    return result;
  };

  frontchainAgent.buildDpaPackAssetBundleCandidate = async function buildStalledBundle(options = {}) {
    const result = await originalBuildAssetBundle.call(this, options);
    result.assetBundleCandidate.trustSnapshot = {
      trustState: "needs_evidence",
      trustedSignals: ["候选包仍缺少新增可信推进信号。"],
      openRisks: ["仍需人工决策。"],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "evidence_resolve",
      proceedCondition: "不应进入最终综合建包轮。"
    };
    return result;
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-stall-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "一直跑到可建包，除非已经没有自动推进价值",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    continueUntilBuildable: true,
    maxCycleCount: 4
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.cycleCount, 4);
  assert.equal(response.body.orchestrationSummary.loopOutcome.reason, "max_cycle_reached");
  assert.equal(response.body.orchestrationSummary.loopOutcome.action, "stop");
  assert.ok(Array.isArray(response.body.orchestrationSummary.cyclePlans.at(-1).progressSignals));
});

test("continueUntilBuildable 在自动队列连续空转时会提前停止", async (t) => {
  const calls = [];
  const hermesClient = {
    async run(payload) {
      calls.push(payload);
      if (["evidence_resolve", "evidence_resolve_web"].includes(payload.profile)) {
        return {
          ok: true,
          profile: payload.profile,
          model: "doubao-seed-2.0-pro",
          finalResponse: JSON.stringify({
            resolution_summary: "当前轮仍未补到足够证据",
            verified_findings: [],
            unresolved_gaps: [
              {
                gap_id: "gap_stalled_1",
                candidate_id: "cand_stalled_1",
                reason: "仍缺高质量证据"
              }
            ],
            conflict_inputs: [],
            source_candidates: [],
            followup_actions: ["继续等待更高质量证据"]
          }),
          rawResult: { final_response: "ok" }
        };
      }
      return createFakeHermesClient().run(payload);
    }
  };
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  const originalBuildGovernanceResolutionZone = dkbAgent.buildDkbGovernanceResolutionZone;
  const originalBuildSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  const originalBuildAssetBundle = frontchainAgent.buildDpaPackAssetBundleCandidate;

  dkbAgent.buildDkbEvidenceWriteback = async function buildStalledAutoQueue(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_stalled_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_stalled_1",
        priority: "P1",
        acquisitionMode: "internal_material_first",
        publicWebResearchAllowed: false,
        requiresInternalMaterial: true,
        automationDisposition: "auto_prepare_then_human",
        statement: "长期缺证据条目",
        reason: "需要继续补证",
        expectedEvidence: ["高质量内部材料"]
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 1,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 0,
      publicResearchItemCount: 0,
      internalMaterialItemCount: 1,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 1;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 0;
    return result;
  };

  dkbAgent.buildDkbGovernanceResolutionZone = async function buildStalledGovernance(options = {}) {
    const result = await originalBuildGovernanceResolutionZone.call(this, options);
    result.governanceResolutionZone.resolutionSummary = {
      ...(result.governanceResolutionZone.resolutionSummary || {}),
      verifiedCandidateCount: 0,
      unresolvedGapCandidateCount: 1,
      humanDecisionCandidateCount: 0,
      finalRecommendationStatus: "candidate_only"
    };
    result.governanceResolutionZone.priorityQueue = [];
    return result;
  };

  frontchainAgent.buildPdeSemanticGrading = async function buildStalledSemantic(options = {}) {
    const result = await originalBuildSemanticGrading.call(this, options);
    if (options.governanceResolutionZone) {
      result.semanticGrading.trustSnapshot = {
        trustState: "needs_evidence",
        trustedSignals: ["当前自动循环还未拿到新的可信推进。"],
        openRisks: ["证据缺口持续存在。"],
        humanReviewRequired: true,
        canProceed: false,
        nextStage: "dkb_evidence_resolution",
        proceedCondition: "仍需继续治理。"
      };
    }
    return result;
  };

  frontchainAgent.buildDpaPackAssetBundleCandidate = async function buildStalledBundle(options = {}) {
    const result = await originalBuildAssetBundle.call(this, options);
    result.assetBundleCandidate.trustSnapshot = {
      trustState: "needs_evidence",
      trustedSignals: ["候选包仍未达到可继续状态。"],
      openRisks: ["证据缺口没有缩小。"],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "evidence_resolve",
      proceedCondition: "需要先解决证据缺口。"
    };
    return result;
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-autostall-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "自动循环没有新增进展时不要空转",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    continueUntilBuildable: true,
    maxCycleCount: 4
  });

  assert.equal(response.statusCode, 200);
  assert.equal(
    ["autonomous_queue_stalled", "autonomous_queue_exhausted"].includes(
      response.body.orchestrationSummary.loopOutcome.reason
    ),
    true
  );
  assert.equal(response.body.orchestrationSummary.loopOutcome.action, "stop");
  assert.equal(response.body.orchestrationSummary.cycleCount < 4, true);
});

test("continueUntilBuildable 在达到可建包候选态时会停止自动循环", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildGovernanceResolutionZone = dkbAgent.buildDkbGovernanceResolutionZone;
  const originalBuildSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  const originalBuildAssetBundle = frontchainAgent.buildDpaPackAssetBundleCandidate;

  dkbAgent.buildDkbGovernanceResolutionZone = async function buildReadyGovernance(options = {}) {
    const result = await originalBuildGovernanceResolutionZone.call(this, options);
    result.governanceResolutionZone.priorityQueue = [];
    result.governanceResolutionZone.resolutionSummary = {
      ...(result.governanceResolutionZone.resolutionSummary || {}),
      verifiedCandidateCount: 2,
      unresolvedGapCandidateCount: 0,
      confirmedConflictCandidateCount: 0,
      boundaryConflictCandidateCount: 0,
      humanDecisionCandidateCount: 0,
      finalRecommendationStatus: "candidate_only"
    };
    return result;
  };

  frontchainAgent.buildPdeSemanticGrading = async function buildReadySemantic(options = {}) {
    const result = await originalBuildSemanticGrading.call(this, options);
    if (options.governanceResolutionZone) {
      result.conflictFindings = [];
      result.evidenceGaps = [];
      result.boundaryQuestions = [];
      result.humanReviewQueue = [];
      result.semanticGrading.trustSnapshot = {
        trustState: "ready_for_next_stage",
        trustedSignals: ["治理结果已经收敛。"],
        openRisks: [],
        humanReviewRequired: false,
        canProceed: true,
        nextStage: "pde_build_strategy_draft",
        proceedCondition: "可以继续进入建包候选准备。"
      };
    }
    return result;
  };

  frontchainAgent.buildDpaPackAssetBundleCandidate = async function buildReadyBundle(options = {}) {
    const result = await originalBuildAssetBundle.call(this, options);
    result.assetBundleCandidate.trustSnapshot = {
      trustState: "ready_for_next_stage",
      trustedSignals: ["候选包已经达到综合建包候选态。"],
      openRisks: [],
      humanReviewRequired: false,
      canProceed: true,
      nextStage: null,
      proceedCondition: "已经可进入最终综合建包候选轮。"
    };
    result.assetBundleCandidate.reviewChecklist = {
      openBindings: [],
      governanceGates: [],
      humanActionChecklist: []
    };
    result.bundleSummary = {
      ...(result.bundleSummary || {}),
      unboundBindingCount: 0,
      pendingGovernanceGateCount: 0,
      humanReviewItemCount: 0,
      finalSynthesisReadiness: {
        status: "candidate_ready_for_final_synthesis_loop",
        canEnterFinalSynthesisLoop: true,
        unresolvedEvidenceCount: 0,
        partiallyVerifiedCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 0,
        humanDecisionCount: 0,
        pendingGovernanceGateCount: 0,
        unboundBindingCount: 0,
        blockingReasons: []
      }
    };
    return result;
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-buildable-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "达到可建包候选态时立刻停止自动循环",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    continueUntilBuildable: true,
    maxCycleCount: 4
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.cycleCount, 1);
  assert.equal(response.body.orchestrationSummary.loopOutcome.reason, "candidate_buildable_ready");
  assert.equal(response.body.orchestrationSummary.loopOutcome.action, "stop");
  assert.equal(
    response.body.orchestrationSummary.cyclePlans[0].postCycleSnapshot.bundleCanEnterFinalSynthesisLoop,
    true
  );
});

test("continueUntilBuildable 在只剩人工门时会停止自动循环", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildGovernanceResolutionZone = dkbAgent.buildDkbGovernanceResolutionZone;
  const originalBuildSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  const originalBuildAssetBundle = frontchainAgent.buildDpaPackAssetBundleCandidate;

  dkbAgent.buildDkbGovernanceResolutionZone = async function buildHumanGateGovernance(options = {}) {
    const result = await originalBuildGovernanceResolutionZone.call(this, options);
    result.governanceResolutionZone.priorityQueue = [];
    result.governanceResolutionZone.resolutionSummary = {
      ...(result.governanceResolutionZone.resolutionSummary || {}),
      verifiedCandidateCount: 2,
      unresolvedGapCandidateCount: 0,
      confirmedConflictCandidateCount: 0,
      boundaryConflictCandidateCount: 0,
      humanDecisionCandidateCount: 0,
      finalRecommendationStatus: "candidate_only"
    };
    return result;
  };

  frontchainAgent.buildPdeSemanticGrading = async function buildHumanGateSemantic(options = {}) {
    const result = await originalBuildSemanticGrading.call(this, options);
    if (options.governanceResolutionZone) {
      result.conflictFindings = [];
      result.evidenceGaps = [];
      result.boundaryQuestions = [];
      result.humanReviewQueue = [];
      result.semanticGrading.trustSnapshot = {
        trustState: "ready_for_next_stage",
        trustedSignals: ["自动治理部分已经完成。"],
        openRisks: ["只剩人工门。"],
        humanReviewRequired: true,
        canProceed: true,
        nextStage: "dpa_pack_asset_bundle_candidate",
        proceedCondition: "只剩人工审批和绑定确认。"
      };
    }
    return result;
  };

  frontchainAgent.buildDpaPackAssetBundleCandidate = async function buildHumanGateBundle(options = {}) {
    const result = await originalBuildAssetBundle.call(this, options);
    result.bundleSummary = {
      ...(result.bundleSummary || {}),
      finalSynthesisReadiness: {
        status: "candidate_blocked_before_final_synthesis_loop",
        canEnterFinalSynthesisLoop: false,
        unresolvedEvidenceCount: 0,
        partiallyVerifiedCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 0,
        humanDecisionCount: 0,
        pendingGovernanceGateCount: 1,
        unboundBindingCount: 1,
        blockingReasons: ["仍有人工审批 gate。", "仍有绑定位未确认。"]
      }
    };
    result.assetBundleCandidate.trustSnapshot = {
      trustState: "candidate_only",
      trustedSignals: ["自动阶段已完成，剩余人为确认。"],
      openRisks: ["仍有人工审批 gate。", "仍有绑定位未确认。"],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "human_bundle_review",
      proceedCondition: "只剩人工门，不应继续自动空转。"
    };
    return result;
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-human-gate-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "只剩人工门时立刻停止自动循环",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    continueUntilBuildable: true,
    maxCycleCount: 4
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.cycleCount, 1);
  assert.equal(response.body.orchestrationSummary.loopOutcome.reason, "human_gate_remaining");
  assert.equal(response.body.orchestrationSummary.loopOutcome.action, "stop");
});

test("continueUntilBuildable 在补证覆盖增加时不会误判为空转", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  const originalBuildGovernanceResolutionZone = dkbAgent.buildDkbGovernanceResolutionZone;
  const originalBuildSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  const originalBuildAssetBundle = frontchainAgent.buildDpaPackAssetBundleCandidate;
  let evidenceCallCount = 0;

  dkbAgent.buildDkbEvidenceWriteback = async function buildProgressingEvidence(options = {}) {
    evidenceCallCount += 1;
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_progress_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_progress_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        automationDisposition: "auto_loop",
        statement: "持续补证中的条目",
        reason: "仍需更高权威来源",
        queryHints: ["工业 渠道 规则 官网"],
        expectedEvidence: ["官网原文"],
        externalResearchHighAuthorityFindingCount: evidenceCallCount
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 1,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 0,
      publicResearchItemCount: 3,
      researchedItemCount: Math.min(evidenceCallCount, 2),
      internalMaterialItemCount: 0,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 1;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 1;
    return result;
  };

  dkbAgent.buildDkbGovernanceResolutionZone = async function buildProgressingGovernance(options = {}) {
    const result = await originalBuildGovernanceResolutionZone.call(this, options);
    result.governanceResolutionZone.priorityQueue = [];
    result.governanceResolutionZone.resolutionSummary = {
      ...(result.governanceResolutionZone.resolutionSummary || {}),
      verifiedCandidateCount: 1,
      unresolvedGapCandidateCount: 1,
      confirmedConflictCandidateCount: 0,
      boundaryConflictCandidateCount: 0,
      humanDecisionCandidateCount: 0,
      finalRecommendationStatus: "candidate_only"
    };
    return result;
  };

  frontchainAgent.buildPdeSemanticGrading = async function buildProgressingSemantic(options = {}) {
    const result = await originalBuildSemanticGrading.call(this, options);
    if (options.governanceResolutionZone) {
      result.conflictFindings = [];
      result.evidenceGaps = [{ gapId: "gap_progress_1", candidateId: "cand_progress_1", evidenceStatus: "needs_more_evidence" }];
      result.boundaryQuestions = [];
      result.humanReviewQueue = [];
      result.semanticGrading.trustSnapshot = {
        trustState: "needs_evidence",
        trustedSignals: ["本轮补证覆盖继续增加。"],
        openRisks: ["仍有证据缺口，但还在推进。"],
        humanReviewRequired: true,
        canProceed: false,
        nextStage: "dkb_evidence_resolution",
        proceedCondition: "应继续自动补证。"
      };
    }
    return result;
  };

  frontchainAgent.buildDpaPackAssetBundleCandidate = async function buildProgressingBundle(options = {}) {
    const result = await originalBuildAssetBundle.call(this, options);
    result.assetBundleCandidate.trustSnapshot = {
      trustState: "needs_evidence",
      trustedSignals: ["候选包仍未完成，但补证在推进。"],
      openRisks: ["仍需继续补证。"],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "evidence_resolve",
      proceedCondition: "不应误判成空转。"
    };
    return result;
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-progress-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "补证覆盖还在增加时继续自动推进",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    continueUntilBuildable: true,
    maxCycleCount: 2
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.cycleCount, 2);
  assert.equal(response.body.orchestrationSummary.cyclePlans[0].loopDecision.action, "continue");
  assert.equal(response.body.orchestrationSummary.cyclePlans[0].loopDecision.reason, "progress_detected");
  assert.equal(response.body.orchestrationSummary.cyclePlans[0].loopDecision.progressScore > 0, true);
  assert.equal(
    ["strong", "meaningful", "light"].includes(response.body.orchestrationSummary.cyclePlans[0].loopDecision.progressClass),
    true
  );
  assert.equal(response.body.orchestrationSummary.cyclePlans[0].progressSignals.length > 0, true);
  assert.ok(response.body.orchestrationSummary.cyclePlans[0].executionSteering);
  assert.ok(response.body.orchestrationSummary.cyclePlans[0].executionSteering.focusMode);
  const requestArtifact = JSON.parse(await fs.readFile(path.join(outputDir, "hermes-orchestration-request.json"), "utf8"));
  assert.ok(requestArtifact.cycleExecutionSteering);
  assert.equal(requestArtifact.cycleExecutionSteering.cycleIndex, 2);
});

test("continueUntilBuildable 会在自动推进收益递减且仍未收敛时提升为人工确认", async (t) => {
  const hermesClient = createFakeHermesClient();
  const originalHermesRun = hermesClient.run;
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  const originalBuildGovernanceResolutionZone = dkbAgent.buildDkbGovernanceResolutionZone;
  const originalBuildSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  let evidenceCallCount = 0;

  hermesClient.run = async function runDecayingScenario(payload) {
    const response = await originalHermesRun.call(this, payload);
    if (payload?.profile === "evidence_resolve_internal" || payload?.profile === "evidence_resolve_boundary") {
      const finalResponseJson = {
        resolution_summary: "已提炼出局部定义，但自动推进收益继续走弱",
        verified_findings: [
          {
            finding_id: "finding_decay_partial_1",
            candidate_id: "cand_decay_1",
            status: "partially_verified",
            summary: "仅确认了局部边界语义，仍不足以完成自动裁定"
          }
        ],
        unresolved_gaps: [
          {
            gap_id: "gap_decay_1",
            candidate_id: "cand_decay_1",
            reason: "仍缺可直接裁定的正式定义与适用说明"
          }
        ],
        conflict_inputs: {
          directly_processable_conflicts: [],
          pending_boundary_clarification: [
            {
              candidate_id: "cand_decay_1",
              question: "该条目适用边界仍不清晰"
            }
          ]
        },
        source_candidates: [
          {
            source_type: "internal_material",
            source_label: "业务内部定义材料",
            rationale: "需要回到业务原始定义确认边界与适用条件"
          }
        ],
        followup_actions: ["停止继续自动回合，提升人工确认"],
        semantic_advisories: [
          {
            candidate_id: "cand_decay_1",
            suggested_evidence_status: "needs_human_judgement",
            reason: "自动推进已经提炼出部分信息，但边界与定义仍不足以继续自动处理。",
            confidence: 0.43,
            review_hints: ["转人工确认"]
          }
        ]
      };
      return {
        ...response,
        finalResponse: JSON.stringify(finalResponseJson),
        rawResult: { final_response: "ok" }
      };
    }
    return response;
  };

  dkbAgent.buildDkbEvidenceWriteback = async function buildDecayingEvidence(options = {}) {
    evidenceCallCount += 1;
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_decay_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_decay_1",
        priority: "P1",
        acquisitionMode: "internal_definition_first",
        publicWebResearchAllowed: false,
        requiresInternalMaterial: true,
        automationDisposition: "auto_loop",
        statement: "持续走弱的条目",
        reason: "仍需人工判断边界与定义",
        carryForwardRoundCount: 2 + evidenceCallCount,
        recentProgressScore: evidenceCallCount === 1 ? 0.39 : 0.28,
        recentProgressSignals: evidenceCallCount === 1
          ? ["boundary_scope_isolated", "evidence_partially_verified"]
          : ["boundary_scope_isolated"],
        externalResearchHighAuthorityFindingCount: 0
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 1,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 1,
      publicResearchItemCount: 0,
      researchedItemCount: 0,
      internalMaterialItemCount: 1,
      duplicateReviewItemCount: 0,
      progressReadyItemCount: 1,
      maxRecentProgressScore: evidenceCallCount === 1 ? 0.39 : 0.28,
      recentProgressSignals: evidenceCallCount === 1
        ? ["boundary_scope_isolated", "evidence_partially_verified"]
        : ["boundary_scope_isolated"]
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 1;
    return result;
  };

  dkbAgent.buildDkbGovernanceResolutionZone = async function buildDecayingGovernance(options = {}) {
    const result = await originalBuildGovernanceResolutionZone.call(this, options);
    result.governanceResolutionZone.priorityQueue = [];
    result.governanceResolutionZone.resolutionSummary = {
      ...(result.governanceResolutionZone.resolutionSummary || {}),
      verifiedCandidateCount: 0,
      unresolvedGapCandidateCount: 1,
      confirmedConflictCandidateCount: 0,
      boundaryConflictCandidateCount: 1,
      humanDecisionCandidateCount: 0,
      finalRecommendationStatus: "candidate_only"
    };
    return result;
  };

  frontchainAgent.buildPdeSemanticGrading = async function buildDecayingSemantic(options = {}) {
    const result = await originalBuildSemanticGrading.call(this, options);
    if (options.governanceResolutionZone) {
      result.conflictFindings = [];
      result.evidenceGaps = [{ gapId: "gap_decay_1", candidateId: "cand_decay_1", evidenceStatus: "needs_human_judgement" }];
      result.boundaryQuestions = [{ questionId: "boundary_decay_1", candidateId: "cand_decay_1", question: "边界仍不清晰" }];
      result.humanReviewQueue = [];
      result.semanticGrading.trustSnapshot = {
        trustState: "needs_evidence",
        trustedSignals: ["自动推进已提炼出局部信息。"],
        openRisks: ["边界仍然不清晰，自动推进收益走弱。"],
        humanReviewRequired: true,
        canProceed: false,
        nextStage: "dkb_evidence_resolution",
        proceedCondition: "应提升为人工确认。"
      };
    }
    return result;
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-human-escalate-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "自动推进收益走弱时不要空转，应明确提升人工确认",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    continueUntilBuildable: true,
    maxCycleCount: 3
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.loopOutcome.action, "stop");
  assert.equal(response.body.orchestrationSummary.loopOutcome.reason, "autonomous_progress_decay_escalate_human");
  assert.equal(response.body.orchestrationSummary.loopOutcome.explanation.actionOwner, "human_review");
  assert.equal(response.body.orchestrationSummary.loopOutcome.explanation.handoffMode, "human_review");
  assert.equal(response.body.orchestrationSummary.loopOutcome.explanation.shouldEscalateHuman, true);
  assert.match(response.body.orchestrationSummary.loopOutcome.explanation.summary, /自动推进已经没有继续投入的价值/u);
  assert.equal(response.body.orchestrationSummary.loopOutcome.explanation.unresolvedCounts.evidenceGapItemCount > 0, true);
  assert.ok(
    response.body.orchestrationSummary.loopOutcome.explanation.recommendedNextActions.some((item) => (
      item.actionId === "resolve_evidence_gaps" && item.owner === "autonomous_loop"
    ))
  );
  assert.ok(
    response.body.orchestrationSummary.loopOutcome.explanation.recommendedNextActions.some((item) => (
      item.actionId === "clarify_boundaries" && item.owner === "autonomous_loop"
    ))
  );
  assert.equal(
    response.body.orchestrationSummary.loopOutcome.explanation.recommendedNextActions[0].actionId,
    "resolve_evidence_gaps"
  );
  assert.equal(
    response.body.orchestrationSummary.loopOutcome.explanation.recommendedNextActions[0].rankOrder,
    1
  );
  assert.equal(
    response.body.orchestrationSummary.loopOutcome.explanation.recommendedCandidateActions[0].candidateId,
    "cand_decay_1"
  );
  assert.equal(
    response.body.orchestrationSummary.loopOutcome.explanation.recommendedCandidateActions[0].queueItemId,
    "evq_decay_1"
  );
  assert.equal(
    response.body.orchestrationSummary.loopOutcome.explanation.recommendedCandidateActions[0].owner,
    "autonomous_loop"
  );
  assert.equal(
    response.body.orchestrationSummary.loopOutcome.explanation.recommendedCandidateActions[0].suggestedActionId,
    "resolve_evidence_gaps"
  );
  assert.match(
    response.body.orchestrationSummary.loopOutcome.explanation.recommendedCandidateActions[0].whySelected,
    /已连续回提/u
  );
  assert.equal(response.body.orchestrationSummary.cycleCount >= 2, true);
});

test("未显式传 webSearchBinding 时会从环境变量自动启用联网补证", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildResearchQueue(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_env_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_rule_env_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        statement: "规则环境变量补证",
        reason: "需要公开来源补证据",
        queryHints: ["规则 环境变量 官网"],
        expectedEvidence: ["官网原文"]
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 1,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 0,
      publicResearchItemCount: 1,
      internalMaterialItemCount: 0,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 1;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 1;
    return result;
  };

  const originalFetch = global.fetch;
  const originalEnv = {
    provider: process.env.TAD_OS_WEB_SEARCH_PROVIDER,
    apiKey: process.env.TAD_OS_IFLOW_SEARCH_API_KEY,
    maxItems: process.env.TAD_OS_IFLOW_SEARCH_MAX_ITEMS_PER_ROUND,
    maxQueries: process.env.TAD_OS_IFLOW_SEARCH_MAX_QUERIES_PER_ITEM,
    resultsPerQuery: process.env.TAD_OS_IFLOW_SEARCH_RESULTS_PER_QUERY
  };
  delete process.env.TAD_OS_WEB_SEARCH_PROVIDER;
  process.env.TAD_OS_IFLOW_SEARCH_API_KEY = "env-secret-key";
  process.env.TAD_OS_IFLOW_SEARCH_MAX_ITEMS_PER_ROUND = "1";
  process.env.TAD_OS_IFLOW_SEARCH_MAX_QUERIES_PER_ITEM = "1";
  process.env.TAD_OS_IFLOW_SEARCH_RESULTS_PER_QUERY = "1";
  global.fetch = async () => ({
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify({
        success: true,
        data: {
          query: "规则 环境变量 官网",
          organic: [
            {
              title: "环境变量命中的官网",
              link: "https://example.com/env-rule",
              snippet: "这里有公开网页证据。",
              position: 1,
              date: "2026-05-27"
            }
          ]
        }
      });
    }
  });

  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-env-search-"));
  t.after(() => server.close());
  t.after(async () => {
    global.fetch = originalFetch;
    if (originalEnv.provider === undefined) {
      delete process.env.TAD_OS_WEB_SEARCH_PROVIDER;
    } else {
      process.env.TAD_OS_WEB_SEARCH_PROVIDER = originalEnv.provider;
    }
    if (originalEnv.apiKey === undefined) {
      delete process.env.TAD_OS_IFLOW_SEARCH_API_KEY;
    } else {
      process.env.TAD_OS_IFLOW_SEARCH_API_KEY = originalEnv.apiKey;
    }
    if (originalEnv.maxItems === undefined) {
      delete process.env.TAD_OS_IFLOW_SEARCH_MAX_ITEMS_PER_ROUND;
    } else {
      process.env.TAD_OS_IFLOW_SEARCH_MAX_ITEMS_PER_ROUND = originalEnv.maxItems;
    }
    if (originalEnv.maxQueries === undefined) {
      delete process.env.TAD_OS_IFLOW_SEARCH_MAX_QUERIES_PER_ITEM;
    } else {
      process.env.TAD_OS_IFLOW_SEARCH_MAX_QUERIES_PER_ITEM = originalEnv.maxQueries;
    }
    if (originalEnv.resultsPerQuery === undefined) {
      delete process.env.TAD_OS_IFLOW_SEARCH_RESULTS_PER_QUERY;
    } else {
      process.env.TAD_OS_IFLOW_SEARCH_RESULTS_PER_QUERY = originalEnv.resultsPerQuery;
    }
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory"
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.webSearchBinding.provider, "iflow");
  const evidenceResolveCall = hermesClient.getCalls().find((item) => ["evidence_resolve", "evidence_resolve_web"].includes(item.profile));
  assert.match(evidenceResolveCall.message, /externalResearch/u);
  assert.match(evidenceResolveCall.message, /"provider": "iflow"/u);
  assert.match(evidenceResolveCall.message, /"highAuthorityFindingCount": 1/u);
  assert.doesNotMatch(evidenceResolveCall.message, /env-secret-key/u);
});

test("同时存在 searxng 和 iflow 环境配置时默认优先走 searxng", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildResearchQueue(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_env_dual_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_rule_env_dual_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        statement: "规则双环境补证",
        reason: "需要公开来源补证据",
        queryHints: ["规则 双环境 官网"],
        expectedEvidence: ["官网原文"]
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 1,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 0,
      publicResearchItemCount: 1,
      internalMaterialItemCount: 0,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 1;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 1;
    return result;
  };

  const originalFetch = global.fetch;
  const originalEnv = {
    provider: process.env.TAD_OS_WEB_SEARCH_PROVIDER,
    iflowApiKey: process.env.TAD_OS_IFLOW_SEARCH_API_KEY,
    searxngBaseUrl: process.env.TAD_OS_SEARXNG_BASE_URL,
    searxngLanguage: process.env.TAD_OS_SEARXNG_LANGUAGE,
    searxngMaxItems: process.env.TAD_OS_SEARXNG_MAX_ITEMS_PER_ROUND,
    searxngMaxQueries: process.env.TAD_OS_SEARXNG_MAX_QUERIES_PER_ITEM,
    searxngResultsPerQuery: process.env.TAD_OS_SEARXNG_RESULTS_PER_QUERY
  };
  delete process.env.TAD_OS_WEB_SEARCH_PROVIDER;
  process.env.TAD_OS_IFLOW_SEARCH_API_KEY = "env-iflow-key";
  process.env.TAD_OS_SEARXNG_BASE_URL = "https://search.example.com";
  process.env.TAD_OS_SEARXNG_LANGUAGE = "zh-CN";
  process.env.TAD_OS_SEARXNG_MAX_ITEMS_PER_ROUND = "1";
  process.env.TAD_OS_SEARXNG_MAX_QUERIES_PER_ITEM = "1";
  process.env.TAD_OS_SEARXNG_RESULTS_PER_QUERY = "1";
  global.fetch = async (input, init = {}) => {
    assert.match(String(input), /https:\/\/search\.example\.com\/search\?/u);
    assert.equal(init.method, "GET");
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          query: "规则 双环境 官网",
          results: [
            {
              title: "双环境命中的 searxng 官网",
              url: "https://example.com/dual-env-rule",
              content: "这里有来自 searxng 的公开网页证据。",
              engine: "mock-engine",
              publishedDate: "2026-05-27"
            }
          ]
        });
      }
    };
  };

  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-env-dual-search-"));
  t.after(() => server.close());
  t.after(async () => {
    global.fetch = originalFetch;
    if (originalEnv.provider === undefined) {
      delete process.env.TAD_OS_WEB_SEARCH_PROVIDER;
    } else {
      process.env.TAD_OS_WEB_SEARCH_PROVIDER = originalEnv.provider;
    }
    if (originalEnv.iflowApiKey === undefined) {
      delete process.env.TAD_OS_IFLOW_SEARCH_API_KEY;
    } else {
      process.env.TAD_OS_IFLOW_SEARCH_API_KEY = originalEnv.iflowApiKey;
    }
    if (originalEnv.searxngBaseUrl === undefined) {
      delete process.env.TAD_OS_SEARXNG_BASE_URL;
    } else {
      process.env.TAD_OS_SEARXNG_BASE_URL = originalEnv.searxngBaseUrl;
    }
    if (originalEnv.searxngLanguage === undefined) {
      delete process.env.TAD_OS_SEARXNG_LANGUAGE;
    } else {
      process.env.TAD_OS_SEARXNG_LANGUAGE = originalEnv.searxngLanguage;
    }
    if (originalEnv.searxngMaxItems === undefined) {
      delete process.env.TAD_OS_SEARXNG_MAX_ITEMS_PER_ROUND;
    } else {
      process.env.TAD_OS_SEARXNG_MAX_ITEMS_PER_ROUND = originalEnv.searxngMaxItems;
    }
    if (originalEnv.searxngMaxQueries === undefined) {
      delete process.env.TAD_OS_SEARXNG_MAX_QUERIES_PER_ITEM;
    } else {
      process.env.TAD_OS_SEARXNG_MAX_QUERIES_PER_ITEM = originalEnv.searxngMaxQueries;
    }
    if (originalEnv.searxngResultsPerQuery === undefined) {
      delete process.env.TAD_OS_SEARXNG_RESULTS_PER_QUERY;
    } else {
      process.env.TAD_OS_SEARXNG_RESULTS_PER_QUERY = originalEnv.searxngResultsPerQuery;
    }
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory"
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.webSearchBinding.provider, "searxng");
  const evidenceResolveCall = hermesClient.getCalls().find((item) => ["evidence_resolve", "evidence_resolve_web"].includes(item.profile));
  assert.match(evidenceResolveCall.message, /externalResearch/u);
  assert.match(evidenceResolveCall.message, /"provider": "searxng"/u);
  assert.match(evidenceResolveCall.message, /"highAuthorityFindingCount": 1/u);
  assert.doesNotMatch(evidenceResolveCall.message, /env-iflow-key/u);
});

test("conflict_review 会回提冲突与边界项，并只把明确 human_only 留给人工", async (t) => {
  const calls = [];
  const hermesClient = {
    async run(payload) {
      calls.push(payload);
      if (["conflict_review", "conflict_review_boundary"].includes(payload.profile)) {
        const roundIndex = calls.filter((item) => ["conflict_review", "conflict_review_boundary"].includes(item.profile)).length;
        const finalResponse = roundIndex === 1
          ? {
            conflict_summary: "第一轮发现仍需继续处理的冲突和边界项",
            confirmed_conflicts: [
              {
                conflict_id: "conflict_auto_1",
                candidate_id: "cand_conflict_auto_1"
              }
            ],
            false_conflicts: [],
            boundary_conflicts: [
              {
                candidate_id: "cand_conflict_boundary_1",
                reason: "边界仍未清晰"
              }
            ],
            arbitration_plan: [
              {
                candidate_id: "cand_conflict_auto_1",
                action: "继续自动核查"
              }
            ],
            human_decisions_required: [
              {
                candidate_id: "cand_conflict_human_1",
                reason: "必须人工确认"
              }
            ]
          }
          : {
            conflict_summary: "第二轮已清空自动可推进冲突",
            confirmed_conflicts: [],
            false_conflicts: [
              {
                candidate_id: "cand_conflict_auto_1"
              },
              {
                candidate_id: "cand_conflict_boundary_1"
              }
            ],
            boundary_conflicts: [],
            arbitration_plan: [],
            human_decisions_required: []
          };
        return {
          ok: true,
          profile: payload.profile,
          model: "doubao-seed-2.0-pro",
          finalResponse: JSON.stringify(finalResponse),
          rawResult: { final_response: "ok" }
        };
      }
      return createFakeHermesClient().run(payload);
    },
    getCalls() {
      return calls;
    }
  };
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildConflictQueue(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "confq_auto_1",
        queueKind: "conflict_review",
        candidateId: "cand_conflict_auto_1",
        conflictId: "conflict_auto_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        automationDisposition: "auto_prepare_then_human",
        statement: "自动冲突 1",
        reason: "需要继续审查",
        queryHints: ["自动冲突 1 官网"],
        expectedEvidence: ["官网原文"]
      },
      {
        queueItemId: "confq_boundary_1",
        queueKind: "conflict_review",
        candidateId: "cand_conflict_boundary_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        automationDisposition: "auto_prepare_then_human",
        statement: "边界冲突 1",
        reason: "需要继续缩小边界",
        queryHints: ["边界冲突 1 官网"],
        expectedEvidence: ["官网原文"]
      },
      {
        queueItemId: "confq_human_1",
        queueKind: "conflict_review",
        candidateId: "cand_conflict_human_1",
        priority: "P1",
        acquisitionMode: "internal_material_first",
        publicWebResearchAllowed: false,
        requiresInternalMaterial: true,
        automationDisposition: "human_only",
        statement: "人工冲突 1",
        reason: "只允许人工决策",
        queryHints: [],
        expectedEvidence: ["内部会议结论"]
      },
      ...Array.from({ length: 6 }, (_unused, index) => ({
        queueItemId: `confq_rest_${index + 1}`,
        queueKind: "conflict_review",
        candidateId: `cand_conflict_rest_${index + 1}`,
        priority: "P2",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        automationDisposition: "auto_execute",
        statement: `剩余冲突 ${index + 1}`,
        reason: "待后续轮次处理",
        queryHints: [`剩余冲突 ${index + 1} 官网`],
        expectedEvidence: ["公开资料"]
      }))
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 9,
      evidenceGapItemCount: 0,
      conflictItemCount: 9,
      boundaryItemCount: 1,
      publicResearchItemCount: 8,
      internalMaterialItemCount: 1,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 9;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 8;
    return result;
  };

  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-conflict-carry-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory"
  });

  assert.equal(response.statusCode, 200);
  const conflictReviewCalls = calls.filter((item) => ["conflict_review", "conflict_review_boundary"].includes(item.profile));
  assert.equal(conflictReviewCalls.length >= 2, true);
  assert.ok(["conflict_review", "conflict_review_boundary"].includes(conflictReviewCalls[0].profile));
  const carryForwardCall = conflictReviewCalls.find((item) => /"queueItemId": "confq_auto_1"/u.test(item.message));
  assert.ok(carryForwardCall);

  const conflictStage = response.body.stageResults.orchestration.find((item) => item.stageId === "conflict_review");
  assert.equal(conflictStage.roundResults.length >= 2, true);
  assert.equal(conflictStage.roundResults[0].carryForwardItemCount >= 1, true);
  assert.equal(conflictStage.roundResults[0].carryForwardProgressedItemCount >= 1, true);
  assert.equal(
    conflictStage.roundResults[0].carryForwardProgressSignals.includes("conflict_scope_confirmed")
    || conflictStage.roundResults[0].carryForwardProgressSignals.includes("boundary_scope_isolated"),
    true
  );
  assert.equal(conflictStage.roundResults.at(-1).carryForwardItemCount, 0);
});

test("continueUntilBuildable 在仍有自动可推进治理队列时不会过早停止", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildGovernanceResolutionZone = dkbAgent.buildDkbGovernanceResolutionZone;
  const originalBuildSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  const originalBuildAssetBundle = frontchainAgent.buildDpaPackAssetBundleCandidate;

  dkbAgent.buildDkbGovernanceResolutionZone = async function buildAutoQueueGovernance(options = {}) {
    const result = await originalBuildGovernanceResolutionZone.call(this, options);
    result.governanceResolutionZone.priorityQueue = [
      {
        queueItemId: "govq_auto_1",
        priority: "P1",
        action: "继续自动补证据",
        automationDisposition: "auto_prepare_then_human",
        eligibleForAutonomousLoop: true,
        requiresHumanDecision: false
      }
    ];
    result.governanceResolutionZone.resolutionSummary = {
      ...(result.governanceResolutionZone.resolutionSummary || {}),
      humanDecisionCandidateCount: 0,
      unresolvedGapCandidateCount: 1
    };
    return result;
  };

  frontchainAgent.buildPdeSemanticGrading = async function buildStillNeedsEvidence(options = {}) {
    const result = await originalBuildSemanticGrading.call(this, options);
    if (options.governanceResolutionZone) {
      result.semanticGrading.trustSnapshot = {
        trustState: "needs_evidence",
        trustedSignals: ["治理回写后仍需继续自动推进。"],
        openRisks: ["自动可推进队列尚未清空。"],
        humanReviewRequired: true,
        canProceed: false,
        nextStage: "dkb_evidence_resolution",
        proceedCondition: "继续自动推进，不应过早停机。"
      };
    }
    return result;
  };

  frontchainAgent.buildDpaPackAssetBundleCandidate = async function buildStillBlockedBundle(options = {}) {
    const result = await originalBuildAssetBundle.call(this, options);
    result.assetBundleCandidate.trustSnapshot = {
      trustState: "needs_evidence",
      trustedSignals: ["候选包仍需自动治理推进。"],
      openRisks: ["自动可推进项尚未清空。"],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "evidence_resolve",
      proceedCondition: "应继续自动推进。"
    };
    return result;
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-auto-queue-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "一直跑到没有自动推进价值为止",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    continueUntilBuildable: true,
    maxCycleCount: 2
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.cycleCount, 2);
  assert.equal(response.body.orchestrationSummary.loopOutcome.reason, "max_cycle_reached");
  assert.equal(response.body.orchestrationSummary.cyclePlans[0].loopDecision.action, "continue");
  assert.notEqual(response.body.orchestrationSummary.cyclePlans[0].loopDecision.reason, "no_progress_action_exhausted");
});

test("多角色编排会把联网搜索摘要注入 Hermes 上下文且不泄露 key", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildResearchQueue(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_rule_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        statement: "规则一公开网页佐证",
        reason: "需要公开来源补证据",
        queryHints: ["规则一 官网"],
        expectedEvidence: ["官网原文"]
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 1,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 0,
      publicResearchItemCount: 1,
      internalMaterialItemCount: 0,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 1;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 1;
    return result;
  };

  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify({
        success: true,
        data: {
          query: "规则一 官网",
          organic: [
            {
              title: "权威网页",
              link: "https://example.com/rule",
              snippet: "这里有公开网页证据。",
              position: 1,
              date: "2026-05-25"
            }
          ]
        }
      });
    }
  });

  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-search-"));
  t.after(() => server.close());
  t.after(async () => {
    global.fetch = originalFetch;
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    webSearchBinding: {
      provider: "iflow",
      apiKey: "secret-test-key",
      maxItemsPerRound: 1,
      maxQueriesPerItem: 1,
      resultsPerQuery: 1
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.webSearchBinding.provider, "iflow");
  const evidenceResolveCall = hermesClient.getCalls().find((item) => ["evidence_resolve", "evidence_resolve_web"].includes(item.profile));
  assert.match(evidenceResolveCall.message, /externalResearch/u);
  assert.match(evidenceResolveCall.message, /权威网页/u);
  assert.doesNotMatch(evidenceResolveCall.message, /secret-test-key/u);

  const requestArtifactText = await fs.readFile(path.join(outputDir, "hermes-orchestration-request.json"), "utf8");
  assert.match(requestArtifactText, /"provider": "iflow"/u);
  assert.doesNotMatch(requestArtifactText, /secret-test-key/u);
});

test("searxng 搜索绑定会把公开检索结果注入 evidence_resolve 上下文", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildResearchQueue(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_rule_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        statement: "规则一公开网页佐证",
        reason: "需要公开来源补证据",
        queryHints: ["规则一 官网"],
        expectedEvidence: ["官网原文"]
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 1,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 0,
      publicResearchItemCount: 1,
      internalMaterialItemCount: 0,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 1;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 1;
    return result;
  };
  const originalFetch = global.fetch;
  let fetchCallCount = 0;
  global.fetch = async (input, init = {}) => {
    fetchCallCount += 1;
    const requestUrl = String(input);
    assert.match(requestUrl, /https:\/\/search\.example\.com\/search\?/u);
    assert.match(requestUrl, /format=json/u);
    assert.match(requestUrl, /language=zh-CN/u);
    assert.match(requestUrl, /engines=bing%2Cduckduckgo/u);
    assert.equal(init.method, "GET");
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          query: "规则一 官网",
          results: [
            {
              title: "SearXNG 命中的官网",
              url: "https://example.com/searxng-rule",
              content: "这里有来自 searxng 的公开网页证据。",
              engine: "bing",
              publishedDate: "2026-05-27"
            }
          ]
        });
      }
    };
  };

  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-searxng-"));
  t.after(() => server.close());
  t.after(async () => {
    global.fetch = originalFetch;
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    webSearchBinding: {
      provider: "searxng",
      baseUrl: "https://search.example.com",
      language: "zh-CN",
      engines: "bing,duckduckgo",
      maxItemsPerRound: 1,
      maxQueriesPerItem: 1,
      resultsPerQuery: 1
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.orchestrationSummary.webSearchBinding.provider, "searxng");
  assert.equal(response.body.orchestrationSummary.webSearchBinding.searchPath, "/search");
  assert.equal(fetchCallCount > 0, true);

  const requestArtifactText = await fs.readFile(path.join(outputDir, "hermes-orchestration-request.json"), "utf8");
  assert.match(requestArtifactText, /"provider": "searxng"/u);
  assert.match(requestArtifactText, /"searchPath": "\/search"/u);
  const eventLogText = await fs.readFile(path.join(outputDir, "hermes-orchestration-events.jsonl"), "utf8");
  assert.match(eventLogText, /"provider":"searxng"/u);
  assert.match(eventLogText, /SearXNG 命中的官网/u);
});

test("顶层 webSearchPolicy 会进入查询规划与编排摘要", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildPolicyAwareResearchQueue(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_policy_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_rule_policy_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        statement: "未成年人网络保护要求需核查。",
        reason: "需要中国主管部门公开通知补证",
        queryHints: ["未成年人网络保护要求需核查。"],
        expectedEvidence: ["主管部门公开通知"]
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 1,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 0,
      publicResearchItemCount: 1,
      internalMaterialItemCount: 0,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 1;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 1;
    return result;
  };

  const originalFetch = global.fetch;
  const capturedUrls = [];
  global.fetch = async (input) => {
    capturedUrls.push(String(input));
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          query: "未成年人网络保护要求需核查 教育部 公开通知 site:moe.gov.cn",
          results: [
            {
              title: "教育部公开通知",
              url: "https://www.moe.gov.cn/srcsite/A06/s3325/202605/t20260501_000001.html",
              content: "来自教育部官网的公开通知。",
              engine: "baidu",
              publishedDate: "2026-05-01"
            }
          ]
        });
      }
    };
  };

  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-policy-"));
  t.after(() => server.close());
  t.after(async () => {
    global.fetch = originalFetch;
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    webSearchBinding: {
      provider: "searxng",
      baseUrl: "https://search.example.com",
      language: "zh-CN",
      maxItemsPerRound: 1,
      maxQueriesPerItem: 2,
      maxQueriesPerRound: 2,
      resultsPerQuery: 1
    },
    webSearchPolicy: {
      jurisdiction: "cn",
      sourceBias: "official_first",
      requiredTerms: ["教育部", "公开通知"],
      preferredSiteFilters: ["site:moe.gov.cn"]
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(capturedUrls.length, 2);
  assert.equal(capturedUrls.some((entry) => /%E4%B8%AD%E5%9B%BD/u.test(entry)), true);
  assert.equal(capturedUrls.some((entry) => /site%3Amoe\.gov\.cn/u.test(entry)), true);
  assert.deepEqual(response.body.orchestrationSummary.webSearchBinding.searchPolicy, {
    jurisdiction: "cn",
    sourceBias: "official_first",
    requiredTerms: ["教育部", "公开通知"],
    preferredSiteFilters: ["site:moe.gov.cn"]
  });

  const requestArtifactText = await fs.readFile(path.join(outputDir, "hermes-orchestration-request.json"), "utf8");
  assert.match(requestArtifactText, /"searchPolicy"/u);
  assert.match(requestArtifactText, /"site:moe.gov.cn"/u);
  assert.match(requestArtifactText, /"教育部"/u);
});

test("批量联网补证会受查询预算约束并回写到 DKB 证据工件", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildBatchResearchQueue(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_batch_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_batch_1",
        priority: "P1",
        acquisitionMode: "public_web_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: false,
        statement: "行业标准制定规则",
        reason: "需要公开权威来源补证据",
        queryHints: ["行业标准管理办法", "行业标准 制定 官网"],
        expectedEvidence: ["官方办法", "官网原文"]
      },
      {
        queueItemId: "evq_batch_2",
        queueKind: "boundary_clarification",
        candidateId: "cand_batch_2",
        priority: "P1",
        acquisitionMode: "internal_material_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: true,
        statement: "渠道黑白名单规则",
        reason: "需要行业公开案例缩小边界歧义",
        queryHints: ["渠道 黑名单 官网", "渠道 合作 终止 合规"],
        expectedEvidence: ["企业官网制度", "行业公开案例"]
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 2,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 1,
      publicResearchItemCount: 2,
      internalMaterialItemCount: 1,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 2;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 2;
    return result;
  };

  const originalFetch = global.fetch;
  let fetchCallCount = 0;
  global.fetch = async (input) => {
    fetchCallCount += 1;
    const requestUrl = new URL(String(input));
    const query = requestUrl.searchParams.get("q");
    const titleMap = {
      "行业标准管理办法": "司法部 行业标准管理办法",
      "行业标准 制定 官网": "行业标准制定 官方解读",
      "渠道 黑名单 官网": "企业渠道黑名单管理制度"
    };
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          query,
          results: [
            {
              title: titleMap[query] || "公开资料",
              url: query === "行业标准管理办法"
                ? "https://www.moj.gov.cn/example"
                : query === "渠道 黑名单 官网"
                  ? "https://www.example.com/policy.pdf"
                  : "https://news.example.com/article",
              content: `${query} 的公开证据摘要`,
              engine: "mock-engine",
              publishedDate: "2026-05-27"
            }
          ]
        });
      }
    };
  };

  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-research-writeback-"));
  t.after(() => server.close());
  t.after(async () => {
    global.fetch = originalFetch;
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    webSearchBinding: {
      provider: "searxng",
      baseUrl: "https://search.example.com",
      language: "zh-CN",
      maxItemsPerRound: 2,
      maxQueriesPerItem: 2,
      maxQueriesPerRound: 3,
      resultsPerQuery: 2,
      maxFindingsPerItem: 4
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(fetchCallCount, 3);
  const evidenceWritebackArtifact = JSON.parse(
    await fs.readFile(path.join(outputDir, "dkb-evidence-writeback.json"), "utf8")
  );
  assert.equal(evidenceWritebackArtifact.externalResearchWriteback.provider, "searxng");
  assert.equal(evidenceWritebackArtifact.externalResearchWriteback.queryCount, 3);
  assert.equal(evidenceWritebackArtifact.externalResearchWriteback.itemCount, 2);
  assert.equal(
    Number(evidenceWritebackArtifact.writebackSummary.externalResearchHighAuthorityFindingCount || 0) > 0,
    true
  );
  assert.equal(
    evidenceWritebackArtifact.externalResearchWriteback.recentItems.some((item) => item.findingCount > 0),
    true
  );
});

test("内部优先和边界澄清队列在给了搜索绑定后也会进入 evidence_resolve", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const originalBuildDkbEvidenceWriteback = dkbAgent.buildDkbEvidenceWriteback;
  dkbAgent.buildDkbEvidenceWriteback = async function buildInternalResearchQueue(options = {}) {
    const result = await originalBuildDkbEvidenceWriteback.call(this, options);
    result.evidenceWriteback.candidateTaskQueue = [
      {
        queueItemId: "evq_internal_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_rule_1",
        priority: "P1",
        acquisitionMode: "internal_material_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: true,
        statement: "需要产品规格书和公开资料交叉核验",
        reason: "内部材料优先，但允许联网补充行业与官网佐证",
        queryHints: ["产品规格书 官网", "行业 白皮书 产品规格"],
        expectedEvidence: ["内部规格书", "官网原文", "第三方行业资料"]
      },
      {
        queueItemId: "evq_internal_2",
        queueKind: "boundary_clarification",
        candidateId: "cand_rule_2",
        priority: "P1",
        acquisitionMode: "internal_definition_first",
        publicWebResearchAllowed: true,
        requiresInternalMaterial: true,
        statement: "澄清销售渠道网络定义",
        reason: "术语口径需要内部定义，但可以先搜公开行业表达缩小歧义",
        queryHints: ["销售渠道网络 行业 定义"],
        expectedEvidence: ["内部术语定义", "行业公开表达"]
      }
    ];
    result.evidenceWriteback.candidateTaskQueueSummary = {
      totalItemCount: 2,
      evidenceGapItemCount: 1,
      conflictItemCount: 0,
      boundaryItemCount: 1,
      publicResearchItemCount: 2,
      internalMaterialItemCount: 2,
      duplicateReviewItemCount: 0
    };
    result.evidenceWriteback.writebackSummary.candidateTaskQueueCount = 2;
    result.evidenceWriteback.writebackSummary.publicResearchQueueCount = 2;
    return result;
  };

  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify({
        success: true,
        data: {
          query: "产品规格书 官网",
          organic: [
            {
              title: "公开规格说明",
              link: "https://example.com/spec",
              snippet: "公开规格说明与产品边界信息。",
              position: 1,
              date: "2026-05-25"
            }
          ]
        }
      });
    }
  });

  const server = createApp({
    ...buildFakeAppOverrides(dkbAgent, hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-internal-search-"));
  t.after(() => server.close());
  t.after(async () => {
    global.fetch = originalFetch;
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    webSearchBinding: {
      provider: "iflow",
      apiKey: "secret-test-key",
      maxItemsPerRound: 2,
      maxQueriesPerItem: 1,
      resultsPerQuery: 1
    }
  });

  assert.equal(response.statusCode, 200);
  const evidenceStage = response.body.stageResults.orchestration.find((item) => item.stageId === "evidence_resolve");
  assert.equal(evidenceStage.requestSummary.autonomousQueueItemCount, 2);
  assert.equal(evidenceStage.requestSummary.autonomousBatchMode, true);
  assert.ok(["boundary_analyst", "internal_evidence_analyst"].includes(evidenceStage.requestSummary.dominantRoleHint));
  assert.equal(evidenceStage.requestSummary.profile, "evidence_resolve_internal");
  assert.equal(evidenceStage.requestSummary.baseProfile, "evidence_resolve");
  assert.equal(evidenceStage.requestSummary.roleProfileSource, "dynamic_override");
  assert.equal(evidenceStage.requestSummary.agentTaskWindowStageId, "evidence_resolve");
  assert.ok(["boundary_analyst", "internal_evidence_analyst"].includes(
    evidenceStage.roundResults[0].requestSummary.dominantRoleHint
  ));
  const evidenceResolveCall = hermesClient.getCalls().find((item) => item.profile === "evidence_resolve_internal");
  assert.ok(evidenceResolveCall);
  assert.match(evidenceResolveCall.message, /boundary_clarification/u);
  assert.match(
    evidenceResolveCall.message,
    /当前批次角色侧重：(boundary_analyst|internal_evidence_analyst)/u
  );
  assert.match(evidenceResolveCall.message, /当前角色策略：当前批次以内部材料核验为主/u);
  assert.match(
    evidenceResolveCall.message,
    /"dominantRoleHint": "(boundary_analyst|internal_evidence_analyst)"/u
  );
  assert.match(evidenceResolveCall.message, /"roleHint": "internal_evidence_analyst"/u);
  assert.match(evidenceResolveCall.message, /"queueItemId": "evq_internal_1"/u);
  assert.match(evidenceResolveCall.message, /"queueItemId": "evq_internal_2"/u);
  assert.match(evidenceResolveCall.message, /externalResearch/u);
  assert.match(evidenceResolveCall.message, /"provider": "iflow"/u);
  assert.match(evidenceResolveCall.message, /"findingCount": 2/u);
  assert.doesNotMatch(evidenceResolveCall.message, /公开规格说明/u);
});

test("治理回写后的重编译失败时会写入 failed 进度而不是停留 running", async (t) => {
  const hermesClient = createFakeHermesClient();
  const dkbAgent = createFakeDkbAgent();
  const frontchainAgent = createBoundFakeFrontchainAgent(dkbAgent);
  const originalBuildPdeSemanticGrading = frontchainAgent.buildPdeSemanticGrading;
  frontchainAgent.buildPdeSemanticGrading = async function failAfterGovernance(options = {}) {
    if (options.governanceResolutionZone) {
      throw new Error("post_review_semantic_failed");
    }
    return originalBuildPdeSemanticGrading.call(this, options);
  };

  const server = createApp({
    dkbAgent,
    frontchainAgent,
    hermesClient
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-governance-fail-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "先补证据，再自动推进到可综合建包为止",
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    continueUntilBuildable: true,
    maxCycleCount: 3
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "workbench_hermes_pack_orchestration_failed");
  assert.match(response.body.details.join("\n"), /post_review_semantic_failed/u);

  const progressSnapshot = JSON.parse(await fs.readFile(path.join(outputDir, "hermes-orchestration-progress.json"), "utf8"));
  assert.equal(progressSnapshot.status, "failed");
  assert.equal(progressSnapshot.failedStageId, "governance_closed_loop");
  assert.equal(progressSnapshot.currentPhase, "governance_closed_loop");
  assert.match(progressSnapshot.errorMessage, /post_review_semantic_failed/u);
});

test("缺少显式业务目标时多角色编排会自动提炼建包意图并继续执行", async (t) => {
  const dkbAgent = createFakeDkbAgent();
  const hermesClient = createFakeHermesClient();
  const server = createApp(buildFakeAppOverrides(dkbAgent, hermesClient));
  const sourceRoot = await createOrchestrationSourceRoot();
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    sourceRoot
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.businessGoal, "基于当前资料建立可审查的初版业务包。");
  assert.equal(response.body.businessGoalSource, "inferred");
  assert.equal(response.body.workbenchIntent.businessGoalSource, "inferred");
  assert.ok(Array.isArray(response.body.workbenchIntent.reviewFocus));
  assert.equal(response.body.orchestrationStatus, "completed");
});

test("多角色编排在超时后会明确失败并写入进度快照", async (t) => {
  const hermesClient = {
    async run(payload) {
      if (payload.profile === "cross_review") {
        return new Promise(() => {});
      }
      return createFakeHermesClient().run(payload);
    },
    getConfig() {
      return { timeoutMs: 120000 };
    }
  };
  const server = createApp({
    ...buildFakeAppOverrides(createFakeDkbAgent(), hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-timeout-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "不能动主链，正式发布前必须人工审批",
    sourceRoot,
    outputDir,
    stageTimeoutMs: 10,
    sourceMode: "local_directory",
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });

  assert.equal(response.statusCode, 504);
  assert.equal(response.body.error, "workbench_hermes_pack_orchestration_failed");
  assert.match(response.body.details.join("\n"), /orchestration_stage_timeout:cross_review:10/u);

  const progressSnapshot = JSON.parse(await fs.readFile(path.join(outputDir, "hermes-orchestration-progress.json"), "utf8"));
  assert.equal(progressSnapshot.status, "failed");
  assert.equal(progressSnapshot.failedStageId, "cross_review");
  assert.match(progressSnapshot.errorMessage, /orchestration_stage_timeout:cross_review:10/u);
});

test("多角色编排失败后可以从 outputDir 继续跑未完成阶段", async (t) => {
  const calls = [];
  let crossReviewAttempts = 0;
  const hermesClient = {
    async run(payload) {
      calls.push(payload.profile);
      if (payload.profile === "cross_review") {
        crossReviewAttempts += 1;
        if (crossReviewAttempts === 1) {
          return new Promise(() => {});
        }
      }
      return createFakeHermesClient().run(payload);
    },
    getConfig() {
      return { timeoutMs: 120000 };
    }
  };
  const server = createApp({
    ...buildFakeAppOverrides(createFakeDkbAgent(), hermesClient)
  });
  const sourceRoot = await createOrchestrationSourceRoot();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-orchestration-resume-"));
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(sourceRoot, { recursive: true, force: true });
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  const failedResponse = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-pack-orchestration", {
    businessGoal: "为工业渠道拓展建立可信 pack",
    businessConstraints: "不能动主链，正式发布前必须人工审批",
    sourceRoot,
    outputDir,
    stageTimeoutMs: 10,
    sourceMode: "local_directory",
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });

  assert.equal(failedResponse.statusCode, 504);

  const resumeResponse = await invoke(server, "POST", "/api/v0/agent-harness/hermes/resume-pack-orchestration", {
    outputDir
  });

  assert.equal(resumeResponse.statusCode, 200);
  assert.equal(resumeResponse.body.resumeSummary.resumed, true);
  assert.equal(resumeResponse.body.resumeSummary.resumedFromStageId, "cross_review");
  assert.equal(resumeResponse.body.resumeSummary.previousCompletedStageCount, 4);
  assert.equal(resumeResponse.body.orchestrationSummary.completedStageCount, 5);
  assert.equal(resumeResponse.body.orchestrationSummary.finalRecommendation.review_verdict, "可以继续，但不能直接发布");
  assert.deepEqual(calls, [
    "evidence_collect",
    "evidence_resolve",
    "conflict_review",
    "pack_synthesize",
    "cross_review",
    "cross_review"
  ]);
});

test("可以读取多角色编排进度快照", async (t) => {
  const server = createApp();
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-hermes-progress-read-"));
  const progressArtifactPath = path.join(outputDir, "hermes-orchestration-progress.json");
  t.after(() => server.close());
  t.after(async () => {
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  await fs.writeFile(progressArtifactPath, JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_progress_v1",
    orchestrationId: "orch_1",
    status: "running",
    currentPhase: "orchestration",
    currentStageId: "conflict_review",
    executionSummary: {
      completedStageCount: 1,
      pendingStageCount: 3
    }
  }, null, 2));

  const response = await invoke(
    server,
    "GET",
    `/api/v0/agent-harness/hermes/orchestration-progress?outputDir=${encodeURIComponent(outputDir)}`
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_workbench_hermes_orchestration_progress_read_v1");
  assert.equal(response.body.progressArtifactPath, progressArtifactPath);
  assert.equal(response.body.progress.orchestrationId, "orch_1");
  assert.equal(response.body.progress.currentStageId, "conflict_review");
});
