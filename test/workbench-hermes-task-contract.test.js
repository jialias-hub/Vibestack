"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildWorkbenchAgentTaskRequest } = require("../api/workbench-hermes-task");
const { buildWorkbenchTaskContract } = require("../api/workbench-hermes-contract");

test("通用合同会为 conflict_review 生成稳定任务骨架", () => {
  const contract = buildWorkbenchTaskContract("conflict_review");

  assert.equal(contract.schemaVersion, "tad_os_workbench_task_contract_v1");
  assert.equal(contract.taskType, "conflict_review");
  assert.deepEqual(contract.inputContract.requiredStageResults, ["semantic", "evidenceResolution"]);
  assert.deepEqual(contract.outputContract.requiredTopLevelFields, [
    "conflict_summary",
    "confirmed_conflicts",
    "false_conflicts",
    "boundary_conflicts",
    "arbitration_plan",
    "human_decisions_required"
  ]);
  assert.deepEqual(contract.outputContract.optionalTopLevelFields, ["semantic_advisories"]);
});

test("通用合同会为 evidence_resolve 和 cross_review 暴露受控语义建议出口", () => {
  const evidenceResolveContract = buildWorkbenchTaskContract("evidence_resolve");
  const crossReviewContract = buildWorkbenchTaskContract("cross_review");

  assert.deepEqual(evidenceResolveContract.outputContract.optionalTopLevelFields, ["semantic_advisories"]);
  assert.deepEqual(crossReviewContract.outputContract.optionalTopLevelFields, ["semantic_advisories"]);
});

test("通用合同会为 pack_synthesize 和 pack_optimize 暴露受控语义建议出口", () => {
  const packSynthesizeContract = buildWorkbenchTaskContract("pack_synthesize");
  const packOptimizeContract = buildWorkbenchTaskContract("pack_optimize");

  assert.deepEqual(packSynthesizeContract.outputContract.optionalTopLevelFields, ["semantic_advisories"]);
  assert.deepEqual(packOptimizeContract.outputContract.optionalTopLevelFields, ["semantic_advisories"]);
});

test("通用合同会把任务合同和任务级上下文一起注入通用执行请求", () => {
  const { agentRequest, requestSummary } = buildWorkbenchAgentTaskRequest({
    taskType: "conflict_review",
    businessGoal: "建立通用企业 pack",
    businessConstraints: "不能动主链",
    sourceMode: "local_directory",
    sourceRoot: "docs/business-materials",
    semanticGrading: {
      gradingSummary: { totalCandidates: 3 },
      conflictFindings: [{ findingId: "conflict_1", candidateId: "cand_1", conflictStatus: "possible_conflict" }]
    },
    knowledgeBase: {
      knowledgeScope: { tenantId: "zhuoyi", projectId: "enterprise_pack_generic" }
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      packCandidate: {
        packId: "enterprise_pack_generic",
        packName: "Enterprise Pack",
        domain: "generic",
        sourceQuery: "建立通用企业 pack"
      },
      retrievalResult: {
        query: "建立通用企业 pack",
        sourceCount: 3,
        chunkCount: 8,
        resultCount: 6,
        authorityLevelDistribution: { A: 4, B: 2 }
      },
      sourceDocuments: [
        { sourceId: "src_1", sourceType: "markdown", authorityLevel: "A" }
      ],
      knowledgeChunks: [
        { chunkId: "chk_1" }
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
            label: "命名与边界一致",
            knowledgeTier: "tier_1_foundation",
            usageDirective: "用于架构判断",
            intendedOutputs: ["architecture_judgment"],
            evidenceRefs: [{ chunkId: "chk_1", sourceId: "src_1" }]
          }
        ]
      }
    },
    buildStrategy: {
      buildStrategyDraft: {
        policyContextSummary: {
          contextCount: 1,
          contextIds: ["ctx_1"],
          coverageByIntendedOutput: { architecture_judgment: 1 }
        }
      },
      candidateDecisions: [
        {
          decisionId: "decision_1",
          candidateId: "cand_1",
          policyContextRefs: [
            {
              contextId: "ctx_1",
              categoryId: "governance_boundary",
              label: "命名与边界一致",
              knowledgeTier: "tier_1_foundation",
              usageDirective: "用于架构判断",
              matchedOutputs: ["architecture_judgment"]
            }
          ]
        }
      ]
    },
    evidenceResolution: {
      conflict_inputs: [{ conflict_id: "conflict_1", candidate_ids: ["cand_1"] }]
    },
    agentTaskWindow: {
      stageId: "conflict_review",
      roundIndex: 1,
      roundCount: 2,
      batchSize: 2,
      dominantRoleHint: "conflict_arbiter",
      queueSummary: {
        totalItemCount: 2,
        remainingItemCount: 0
      },
      batchItems: [
        {
          taskId: "frontchain_evq_conflict_1",
          taskType: "conflict_review_task",
          queueItemId: "evq_conflict_1",
          queueKind: "conflict_review",
          candidateId: "cand_1",
          priority: "P1",
          acquisitionMode: "public_web_first",
          automationDisposition: "auto_execute",
          automationAction: "web_conflict_verification",
          nextActionOwner: "agent_autonomous",
          authorityLevel: "A",
          sourceAuthorityScore: 0.92,
          confidenceScore: 0.46,
          reviewPriorityScore: 0.88,
          sourceLabel: "渠道手册",
          sourceId: "src_1",
          chunkId: "chk_1",
          statement: "渠道折扣上限存在冲突",
          reason: "两份资料口径不一致",
          roleHint: "conflict_arbiter",
          queryHints: ["渠道折扣上限 官方要求"],
          expectedEvidence: ["主管部门正式通知"]
        }
      ]
    },
    agentTaskBus: {
      schemaVersion: "tad_os_frontchain_agent_task_bus_v1",
      busId: "frontchain_bus_demo",
      stageId: "conflict_review",
      roundIndex: 1,
      roundCount: 2,
      dominantRoleHint: "conflict_arbiter",
      summary: {
        totalTaskCount: 2,
        activeTaskCount: 1,
        remainingTaskCount: 1
      },
      activeTasks: [
        {
          taskId: "frontchain_evq_conflict_1",
          taskType: "conflict_review_task",
          taskState: "ready",
          queueItemId: "evq_conflict_1",
          queueKind: "conflict_review",
          candidateId: "cand_1",
          entryId: "entry_1",
          entryStage: "conflict_review",
          entryLoopState: "active",
          priority: "P1",
          nextActionOwner: "agent_autonomous",
          roleHint: "conflict_arbiter",
          statement: "渠道折扣上限存在冲突",
          reason: "两份资料口径不一致",
          queryHints: ["渠道折扣上限 官方要求"],
          expectedEvidence: ["主管部门正式通知"]
        }
      ]
    },
    assetGraphCandidate: {
      graphSummary: { nodeCount: 20 }
    }
  });

  assert.equal(requestSummary.taskContractSchemaVersion, "tad_os_workbench_task_contract_v1");
  assert.match(agentRequest.message, /\[TASK_PACKET\]/u);
  assert.match(agentRequest.message, /\[TASK_CONTRACT_JSON\]/u);
  assert.match(agentRequest.message, /tad_os_workbench_task_contract_v1/u);
  assert.match(agentRequest.message, /outputContract/u);
  assert.match(agentRequest.message, /evidenceResolution/u);
  assert.match(agentRequest.message, /agentTaskBus/u);
  assert.match(agentRequest.message, /availableReadonlyTools/u);
  assert.match(agentRequest.message, /read_policy_context/u);
  assert.match(agentRequest.message, /read_decision_by_id/u);
  assert.match(agentRequest.message, /read_task_by_id/u);
  assert.match(agentRequest.message, /read_agent_task_bus/u);
  assert.equal(requestSummary.contextSchemaVersion, "tad_os_workbench_hermes_context_v5");
  assert.match(requestSummary.readonlyToolNames.join(","), /read_policy_context/u);
  assert.match(requestSummary.readonlyToolNames.join(","), /read_decision_by_id/u);
  assert.match(requestSummary.readonlyToolNames.join(","), /read_task_by_id/u);
  assert.equal(requestSummary.agentTaskBusId, "frontchain_bus_demo");
  assert.equal(requestSummary.agentTaskBusActiveTaskCount, 1);
  assert.doesNotMatch(agentRequest.message, /assetGraph/u);
});

test("通用合同会在缺少关键阶段输入时明确报错", () => {
  assert.throws(
    () => buildWorkbenchAgentTaskRequest({
      taskType: "conflict_review",
      businessGoal: "建立通用企业 pack",
      businessConstraints: "不能动主链",
      semanticGrading: {
        gradingSummary: { totalCandidates: 3 }
      }
    }),
    /missing_conflict_review_required_stage_results:evidenceResolution/u
  );
});
