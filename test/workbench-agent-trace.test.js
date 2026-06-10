"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createApp } = require("../api/server");
const {
  ORCHESTRATION_EVENT_LOG_FILE_NAME,
  ORCHESTRATION_ARTIFACT_FILE_NAMES,
  ORCHESTRATION_PROGRESS_FILE_NAME,
  ORCHESTRATION_REQUEST_FILE_NAME
} = require("../api/workbench-hermes-orchestration");

function invoke(server, method, targetPath) {
  return new Promise((resolve, reject) => {
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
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
    process.nextTick(() => request.end());
  });
}

test("独立 agent trace 面板可以直接打开", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/agent-trace");

  assert.equal(response.statusCode, 200);
  assert.match(response.text, /Agent Trace Console/u);
  assert.match(response.text, /独立测试面板/u);
  assert.match(response.text, /可见判断轨迹/u);
  assert.match(response.text, /\/api\/v0\/agent-harness\/hermes\/orchestration-trace/u);
  assert.match(response.text, /\/api\/v0\/agent-harness\/hermes\/orchestration-trace\/events/u);
  assert.match(response.text, /outputDir/u);
  assert.match(response.text, /自动轮询/u);
  assert.match(response.text, /Raw Detail/u);
  assert.match(response.text, /embedding=/u);
  assert.match(response.text, /queueLeft=/u);
  assert.match(response.text, /治理候选/u);
  assert.match(response.text, /补证推进/u);
});

test("独立 agent trace 接口可以按 outputDir 读取真实工件", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-agent-trace-"));
  t.after(async () => {
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  await fs.writeFile(path.join(outputDir, ORCHESTRATION_REQUEST_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_request_v1",
    orchestrationId: "orch_trace_demo",
    businessGoal: "建立可信企业 pack",
    embedding: {
      enabled: true,
      batchSize: 4,
      provider: "ark",
      model: "doubao-embedding-large"
    },
    stageOrder: ["evidence_collect", "evidence_resolve"]
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_PROGRESS_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_progress_v1",
    orchestrationId: "orch_trace_demo",
    status: "running",
    currentStageId: "evidence_resolve",
    stageOrder: ["evidence_collect", "evidence_resolve"],
    embedding: {
      enabled: true,
      batchSize: 4,
      provider: "ark",
      model: "doubao-embedding-large"
    },
    currentRound: {
      stageId: "evidence_resolve",
      roundIndex: 2,
      maxRoundCount: 4,
      batchItemCount: 8,
      queueRemainingCount: 16,
      schedulingProfileApplied: true,
      effectiveBatchSize: 12,
      effectiveMaxRounds: 5,
      effectiveParallelSlots: 2
    },
    executionSummary: {
      startedAt: "2026-05-26T10:00:00.000Z",
      completedStageCount: 1,
      totalDurationMs: 12000
    }
  }, null, 2));
  await fs.writeFile(path.join(outputDir, "hermes-orchestration-stage-evidence_collect.json"), JSON.stringify({
    stageId: "evidence_collect",
    taskType: "evidence_collect",
    status: "completed",
    startedAt: "2026-05-26T10:00:01.000Z",
    completedAt: "2026-05-26T10:00:08.000Z",
    durationMs: 7000,
    agentResponse: {
      profile: "evidence_collect",
      model: "doubao-seed-2.0-pro"
    },
    finalResponseJson: {
      evidence_summary: "已整理第一轮证据缺口"
    }
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_EVENT_LOG_FILE_NAME), [
    JSON.stringify({
      schemaVersion: "tad_os_agent_trace_event_v1",
      kind: "orchestration_boot",
      tone: "ready",
      tag: "BOOT",
      title: "编排启动",
      summary: "目标：建立可信企业 pack",
      occurredAt: "2026-05-26T10:00:00.000Z"
    }),
    JSON.stringify({
      schemaVersion: "tad_os_agent_trace_event_v1",
      kind: "stage_enter",
      tone: "running",
      tag: "STAGE",
      stageId: "evidence_resolve",
      title: "进入阶段 evidence_resolve",
      summary: "原因：继续补证据",
      occurredAt: "2026-05-26T10:00:09.000Z"
    })
  ].join("\n") + "\n", "utf8");
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.frontchainTaskBus), JSON.stringify({
    schemaVersion: "tad_os_frontchain_agent_task_bus_v1",
    busId: "frontchain_bus_trace_demo",
    stageId: "evidence_resolve",
    roundIndex: 2,
    roundCount: 4,
    summary: {
      totalTaskCount: 16,
      activeTaskCount: 8,
      remainingTaskCount: 8
    },
    activeTasks: [
      {
        taskId: "frontchain_evq_1",
        taskType: "evidence_resolution_task",
        taskState: "ready",
        queueItemId: "evq_1",
        queueKind: "evidence_gap_resolution",
        candidateId: "cand_1",
        statement: "核查法规适用范围"
      }
    ]
  }, null, 2));

  const response = await invoke(
    server,
    "GET",
    "/api/v0/agent-harness/hermes/orchestration-trace?outputDir=" + encodeURIComponent(outputDir)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_workbench_hermes_orchestration_trace_v1");
  assert.equal(response.body.outputDir, outputDir);
  assert.equal(response.body.traceSummary.status, "running");
  assert.equal(response.body.traceSummary.currentStageId, "evidence_resolve");
  assert.equal(response.body.traceSummary.completedExecutionStageCount, 1);
  assert.equal(response.body.traceSummary.baseStageCount, 2);
  assert.equal(response.body.traceSummary.activeTaskCount, 8);
  assert.equal(response.body.traceSummary.schedulingProfileApplied, true);
  assert.equal(response.body.traceSummary.effectiveBatchSize, 12);
  assert.equal(response.body.traceSummary.effectiveMaxRounds, 5);
  assert.equal(response.body.traceSummary.effectiveParallelSlots, 2);
  assert.equal(response.body.requestArtifact.businessGoal, "建立可信企业 pack");
  assert.deepEqual(response.body.requestArtifact.embedding, {
    enabled: true,
    batchSize: 4,
    provider: "ark",
    model: "doubao-embedding-large"
  });
  assert.deepEqual(response.body.progressSnapshot.embedding, response.body.requestArtifact.embedding);
  assert.equal(response.body.progressSnapshot.currentRound.roundIndex, 2);
  assert.equal(response.body.progressSnapshot.currentRound.queueRemainingCount, 16);
  assert.deepEqual(response.body.stageOrder, ["evidence_collect", "evidence_resolve"]);
  assert.equal(response.body.stageResults.length, 1);
  assert.equal(response.body.stageResults[0].stageId, "evidence_collect");
  assert.equal(response.body.stageResults[0].finalResponseJson.evidence_summary, "已整理第一轮证据缺口");
  assert.equal(response.body.agentEvents.length, 2);
  assert.equal(response.body.agentEvents[0].kind, "orchestration_boot");
  assert.equal(response.body.traceSummary.eventCount, 2);
  assert.equal(response.body.frontchainTaskBus.busId, "frontchain_bus_trace_demo");
  assert.equal(response.body.frontchainTaskBus.activeTasks[0].taskId, "frontchain_evq_1");
});

test("独立 agent trace 接口会返回治理快照和 candidate 级补证状态", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-agent-trace-governance-"));
  t.after(async () => {
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  await fs.writeFile(path.join(outputDir, ORCHESTRATION_REQUEST_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_request_v1",
    orchestrationId: "orch_trace_governance",
    businessGoal: "建立可信企业 pack",
    stageOrder: ["evidence_collect", "evidence_resolve", "conflict_review"]
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_PROGRESS_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_progress_v1",
    orchestrationId: "orch_trace_governance",
    status: "running",
    currentStageId: "cross_review",
    stageOrder: ["evidence_collect", "evidence_resolve", "conflict_review"],
    executionSummary: {
      startedAt: "2026-05-26T10:00:00.000Z",
      totalDurationMs: 15000
    }
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_EVENT_LOG_FILE_NAME), "", "utf8");
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.evidenceWriteback), JSON.stringify({
    schemaVersion: "tad_os_dkb_evidence_writeback_v1",
    candidateTaskQueueSummary: {
      publicResearchItemCount: 4,
      researchedItemCount: 3
    },
    externalResearchWriteback: {
      findingCount: 7,
      highAuthorityFindingCount: 2
    }
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.governanceResolutionZone), JSON.stringify({
    schemaVersion: "tad_os_dkb_governance_resolution_zone_v1",
    resolutionSummary: {
      candidateResolutionCount: 2,
      verifiedCandidateCount: 1,
      verifiedWithPublicEvidenceCandidateCount: 1,
      partiallyVerifiedCandidateCount: 1,
      unresolvedGapCandidateCount: 0,
      humanDecisionCandidateCount: 1,
      finalRecommendationStatus: "candidate_only"
    },
    candidateResolutionIndex: [
      {
        candidateId: "cand_rule_1",
        evidenceResolution: "verified_with_public_evidence",
        conflictResolution: null,
        requiresHumanDecision: false,
        externalEvidenceSummary: {
          topAuthorityLevel: "A",
          findingCount: 3
        }
      },
      {
        candidateId: "cand_rule_2",
        evidenceResolution: "partially_verified",
        conflictResolution: null,
        requiresHumanDecision: true,
        externalEvidenceSummary: {
          topAuthorityLevel: "B",
          findingCount: 2
        }
      }
    ],
    priorityQueue: []
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_ARTIFACT_FILE_NAMES.postReviewSemantic), JSON.stringify({
    schemaVersion: "pde_semantic_grading_v1",
    gradingSummary: {
      readyForPdeReviewCount: 1
    }
  }, null, 2));

  const response = await invoke(
    server,
    "GET",
    "/api/v0/agent-harness/hermes/orchestration-trace?outputDir=" + encodeURIComponent(outputDir)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.governanceSnapshot.candidateResolutionCount, 2);
  assert.equal(response.body.governanceSnapshot.verifiedWithPublicEvidenceCandidateCount, 1);
  assert.equal(response.body.governanceSnapshot.partiallyVerifiedCandidateCount, 1);
  assert.equal(response.body.governanceSnapshot.researchedItemCount, 3);
  assert.equal(response.body.governanceSnapshot.refreshedReadyForPdeReviewCount, 1);
  assert.equal(response.body.governanceResolutionZone.candidateResolutionIndex[0].candidateId, "cand_rule_1");
});

test("独立 agent trace 接口会返回闭环决策摘要", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-agent-trace-loop-"));
  t.after(async () => {
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  await fs.writeFile(path.join(outputDir, ORCHESTRATION_REQUEST_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_request_v1",
    orchestrationId: "orch_trace_loop",
    businessGoal: "循环推进企业 pack",
    stageOrder: ["evidence_collect", "evidence_resolve", "conflict_review"]
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_PROGRESS_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_progress_v1",
    orchestrationId: "orch_trace_loop",
    status: "running",
    currentStageId: "evidence_resolve",
    cycleIndex: 2,
    loopDecision: {
      action: "continue",
      reason: "progress_detected",
      status: "running",
      progressSignals: ["research_coverage_expanded", "unresolved_gap_reduced"],
      progressScore: 0.74,
      progressClass: "meaningful",
      explanation: {
        actionOwner: "autonomous_loop",
        handoffMode: "autonomous_continue",
        shouldEscalateHuman: false,
        summary: "当前自动循环仍在产生有效推进，应继续自动处理。",
        recommendedNextActions: [
          {
            actionId: "resolve_evidence_gaps",
            title: "优先处理证据缺口",
            owner: "autonomous_loop",
            priority: "P1",
            rankScore: 14,
            rankOrder: 1
          }
        ],
        recommendedCandidateActions: [
          {
            candidateId: "cand_rule_trace_1",
            queueItemId: "evq_trace_1",
            queueKind: "evidence_gap_resolution",
            title: "优先补证的条目",
            owner: "autonomous_loop",
            priority: "P1",
            rankScore: 96.4,
            suggestedActionId: "resolve_evidence_gaps",
            whySelected: "优先级高，可信度仍低，可直接联网推进",
            rankOrder: 1
          }
        ]
      }
    },
    latestCyclePlan: {
      cycleIndex: 2,
      stageOrder: ["evidence_collect", "evidence_resolve", "conflict_review"],
      progressSignals: ["research_coverage_expanded", "unresolved_gap_reduced"],
      noProgressCycleStreak: 0,
      loopDecision: {
        action: "continue",
        reason: "progress_detected",
        status: "running",
        explanation: {
          actionOwner: "autonomous_loop",
          handoffMode: "autonomous_continue",
          shouldEscalateHuman: false,
          summary: "当前自动循环仍在产生有效推进，应继续自动处理。",
          recommendedNextActions: [
            {
              actionId: "resolve_evidence_gaps",
              title: "优先处理证据缺口",
              owner: "autonomous_loop",
              priority: "P1",
              rankScore: 14,
              rankOrder: 1
            }
          ],
          recommendedCandidateActions: [
            {
              candidateId: "cand_rule_trace_1",
              queueItemId: "evq_trace_1",
              queueKind: "evidence_gap_resolution",
              title: "优先补证的条目",
              owner: "autonomous_loop",
              priority: "P1",
              rankScore: 96.4,
              suggestedActionId: "resolve_evidence_gaps",
              whySelected: "优先级高，可信度仍低，可直接联网推进",
              rankOrder: 1
            }
          ]
        }
      },
      postCycleSnapshot: {
        governanceUnresolvedGapCandidateCount: 1,
        bundleCanEnterFinalSynthesisLoop: false
      }
    },
    executionSummary: {
      startedAt: "2026-05-26T10:00:00.000Z",
      totalDurationMs: 18000
    }
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_EVENT_LOG_FILE_NAME), "", "utf8");

  const response = await invoke(
    server,
    "GET",
    "/api/v0/agent-harness/hermes/orchestration-trace?outputDir=" + encodeURIComponent(outputDir)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.loopDecisionSummary.action, "continue");
  assert.equal(response.body.loopDecisionSummary.reason, "progress_detected");
  assert.equal(response.body.loopDecisionSummary.progressScore, 0.74);
  assert.equal(response.body.loopDecisionSummary.progressClass, "meaningful");
  assert.equal(response.body.loopDecisionSummary.explanation.actionOwner, "autonomous_loop");
  assert.equal(response.body.loopDecisionSummary.explanation.handoffMode, "autonomous_continue");
  assert.equal(response.body.loopDecisionSummary.explanation.shouldEscalateHuman, false);
  assert.equal(response.body.loopDecisionSummary.explanation.recommendedNextActions[0].actionId, "resolve_evidence_gaps");
  assert.equal(response.body.loopDecisionSummary.explanation.recommendedNextActions[0].rankOrder, 1);
  assert.equal(response.body.loopDecisionSummary.explanation.recommendedCandidateActions[0].candidateId, "cand_rule_trace_1");
  assert.equal(response.body.loopDecisionSummary.explanation.recommendedCandidateActions[0].suggestedActionId, "resolve_evidence_gaps");
  assert.equal(response.body.loopDecisionSummary.explanation.recommendedCandidateActions[0].rankOrder, 1);
  assert.deepEqual(response.body.loopDecisionSummary.progressSignals, [
    "research_coverage_expanded",
    "unresolved_gap_reduced"
  ]);
  assert.equal(response.body.traceSummary.loopAction, "continue");
  assert.equal(response.body.traceSummary.loopReason, "progress_detected");
  assert.equal(response.body.traceSummary.loopActionOwner, "autonomous_loop");
  assert.equal(response.body.traceSummary.loopHandoffMode, "autonomous_continue");
  assert.equal(response.body.traceSummary.loopShouldEscalateHuman, false);
});

test("独立 agent trace 接口会区分基础阶段数和循环执行阶段数", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-agent-trace-cycle-"));
  t.after(async () => {
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  await fs.writeFile(path.join(outputDir, ORCHESTRATION_REQUEST_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_request_v1",
    orchestrationId: "orch_trace_cycle",
    businessGoal: "循环推进企业 pack",
    stageOrder: ["evidence_collect", "evidence_resolve", "conflict_review", "pack_synthesize", "cross_review"]
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_PROGRESS_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_progress_v1",
    orchestrationId: "orch_trace_cycle",
    status: "running",
    currentStageId: "evidence_resolve",
    cycleIndex: 3,
    executionSummary: {
      startedAt: "2026-05-26T10:00:00.000Z",
      completedStageCount: 11,
      totalStageCount: 5,
      totalDurationMs: 64000
    }
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_EVENT_LOG_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_agent_trace_event_v1",
    kind: "orchestration_boot",
    tone: "ready",
    tag: "BOOT",
    summary: "目标：循环推进企业 pack",
    occurredAt: "2026-05-26T10:00:00.000Z"
  }) + "\n", "utf8");

  const response = await invoke(
    server,
    "GET",
    "/api/v0/agent-harness/hermes/orchestration-trace?outputDir=" + encodeURIComponent(outputDir)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.traceSummary.completedStageCount, 0);
  assert.equal(response.body.traceSummary.totalStageCount, 5);
  assert.equal(response.body.traceSummary.completedExecutionStageCount, 11);
  assert.equal(response.body.traceSummary.baseStageCount, 5);
});

test("独立 agent trace 实时流接口会推送 trace 快照", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "tad-os-agent-trace-sse-"));
  t.after(async () => {
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  await fs.writeFile(path.join(outputDir, ORCHESTRATION_REQUEST_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_request_v1",
    orchestrationId: "orch_trace_sse",
    businessGoal: "建立可信企业 pack",
    stageOrder: ["evidence_collect"]
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_PROGRESS_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_workbench_hermes_orchestration_progress_v1",
    orchestrationId: "orch_trace_sse",
    status: "running",
    currentStageId: "evidence_collect",
    stageOrder: ["evidence_collect"],
    executionSummary: {
      startedAt: "2026-05-26T10:00:00.000Z",
      totalDurationMs: 5000
    }
  }, null, 2));
  await fs.writeFile(path.join(outputDir, ORCHESTRATION_EVENT_LOG_FILE_NAME), JSON.stringify({
    schemaVersion: "tad_os_agent_trace_event_v1",
    kind: "orchestration_boot",
    tone: "ready",
    tag: "BOOT",
    summary: "目标：建立可信企业 pack",
    occurredAt: "2026-05-26T10:00:00.000Z"
  }) + "\n", "utf8");

  const request = new PassThrough();
  request.method = "GET";
  request.url = "/api/v0/agent-harness/hermes/orchestration-trace/events?outputDir=" + encodeURIComponent(outputDir) + "&intervalMs=800";
  request.headers = { host: "127.0.0.1" };

  let body = "";
  const response = new EventEmitter();
  response.writeHead = (statusCode, headers) => {
    response.statusCode = statusCode;
    response.headers = headers;
  };
  response.write = (chunk) => {
    body += chunk.toString("utf8");
  };
  response.end = (chunk) => {
    if (chunk) {
      body += chunk.toString("utf8");
    }
  };

  const handler = server.listeners("request")[0];
  const handlerPromise = Promise.resolve(handler(request, response));
  await new Promise((resolve) => setTimeout(resolve, 40));
  request.emit("close");
  await handlerPromise;

  assert.equal(response.statusCode, 200);
  assert.match(response.headers["Content-Type"] || response.headers["content-type"], /text\/event-stream/u);
  assert.match(body, /event: trace/u);
  assert.match(body, /orch_trace_sse/u);
  assert.match(body, /orchestration_boot/u);
});
