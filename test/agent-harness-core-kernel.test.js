"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  assertTrustedModelOutput,
  buildAutonomousStageTaskQueue,
  buildAgentTaskExecutionResult,
  CONTEXT_ASSEMBLY_POLICY_VERSION,
  buildModelGovernancePolicy,
  buildWorkbenchTaskExecution,
  buildWorkbenchTaskContract,
  getContextAssemblyPolicy
} = require("../modules/agent-harness/core-kernel");
const {
  buildHermesAdapterRequest,
  buildTaskScopedHermesModelConfig,
  createHermesAgentHarnessAdapter
} = require("../modules/agent-harness/hermes-adapter");
const {
  buildExecutionHarnessDescriptor,
  createAgentHarnessAdapter
} = require("../modules/agent-harness/adapter-registry");

test("core kernel 会生成与执行器无关的任务执行对象", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_bootstrap",
    businessGoal: "建立通用企业可信 pack",
    businessConstraints: "不能动 runtime-v2",
    sourceMode: "local_directory",
    sourceRoot: "docs/generic-domain",
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      packCandidate: {
        packId: "generic_enterprise_pack",
        packName: "Generic Enterprise Pack",
        domain: "generic",
        sourceQuery: "建立通用企业可信 pack"
      },
      retrievalResult: {
        query: "建立通用企业可信 pack",
        sourceCount: 2,
        chunkCount: 4,
        resultCount: 4
      },
      sourceDocuments: [
        {
          sourceId: "src_1",
          sourceType: "markdown",
          authorityLevel: "A",
          title: "企业架构边界说明"
        }
      ],
      knowledgeChunks: [
        {
          chunkId: "chk_1",
          sourceId: "src_1",
          title: "前置链边界段落"
        }
      ],
      pdeTasks: {
        policyContextInput: [
          {
            contextId: "ctx_1",
            categoryId: "architecture_boundary",
            label: "前置链不能替代运行链",
            knowledgeTier: "tier_1_foundation",
            usageDirective: "用于 architecture_judgment",
            intendedOutputs: ["architecture_judgment"],
            evidenceRefs: [{ chunkId: "chk_1", sourceId: "src_1" }]
          }
        ]
      }
    }
  });

  assert.equal(taskExecution.taskType, "pack_bootstrap");
  assert.equal(taskExecution.taskContract.schemaVersion, "tad_os_workbench_task_contract_v1");
  assert.equal(taskExecution.compiledContext.schemaVersion, "tad_os_workbench_hermes_context_v5");
  assert.equal(taskExecution.executionRequest.roleProfile, "pack_bootstrap");
  assert.match(taskExecution.executionRequest.prompt.message, /\[TASK_PACKET\]/u);
  assert.match(taskExecution.executionRequest.prompt.message, /\[TASK_CONTRACT_JSON\]/u);
  assert.match(taskExecution.executionRequest.prompt.message, /\[MODEL_POLICY_JSON\]/u);
  assert.match(taskExecution.executionRequest.prompt.message, /\[WORKBENCH_CONTEXT_JSON\]/u);
  assert.match(taskExecution.executionRequest.prompt.message, /availableReadonlyTools/u);
  assert.match(taskExecution.executionRequest.prompt.message, /read_source_by_id/u);
  assert.deepEqual(taskExecution.requestSummary.allowedStageResults, buildWorkbenchTaskContract("pack_bootstrap").inputContract.allowedStageResults);
  assert.ok(Array.isArray(taskExecution.executionRequest.toolsets.readonly));
  assert.match(taskExecution.requestSummary.readonlyToolNames.join(","), /read_workbench_intent/u);
  assert.match(taskExecution.requestSummary.readonlyToolNames.join(","), /read_policy_context/u);
  assert.match(taskExecution.requestSummary.readonlyToolNames.join(","), /read_context_by_id/u);
  assert.match(taskExecution.requestSummary.readonlyToolNames.join(","), /read_source_by_id/u);
});

test("core kernel 会把治理循环摘要编进上下文并暴露给只读索引", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "conflict_review",
    businessGoal: "建立通用企业 pack",
    businessConstraints: "不能动主链",
    semanticGrading: {
      semanticGrading: {
        gradedCandidates: [
          {
            candidateId: "cand_1",
            statement: "规则一",
            reviewPriorityScore: 0.91,
            confidenceScore: 0.38,
            sourceAuthorityScore: 0.72
          }
        ]
      },
      gradingSummary: {
        totalCandidates: 1
      }
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      pdeTasks: {
        ruleStrategyInput: [
          {
            candidateRuleId: "rule_1",
            governanceLoopRef: {
              entryId: "entry_1",
              candidateId: "cand_1",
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
        ],
        policyContextInput: [
          {
            contextId: "ctx_1",
            categoryId: "governance_boundary",
            label: "命名与边界一致",
            intendedOutputs: ["architecture_judgment"],
            evidenceRefs: [{ sourceId: "src_1", chunkId: "chk_1" }]
          }
        ]
      }
    },
    buildStrategy: {
      candidateDecisions: [
        {
          decisionId: "decision_1",
          candidateId: "cand_1",
          governanceLoopRef: {
            entryId: "entry_1",
            candidateId: "cand_1",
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
    },
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "zhuoyi",
        projectId: "enterprise_pack_generic"
      },
      entryGovernanceLoop: {
        summary: {
          totalEntryCount: 1,
          activeEntryCount: 1,
          autonomousEntryCount: 1,
          stageDistribution: {
            evidence_resolution: 1
          }
        },
        entryQueue: [
          {
            entryId: "entry_1",
            candidateId: "cand_1",
            knowledgeType: "rule",
            currentStage: "evidence_resolution",
            loopState: "active",
            nextAction: "resolve_evidence",
            nextActionOwner: "agent_autonomous",
            eligibleForAutonomousLoop: true,
            needsHumanAfterAutomation: true,
            priority: "P1"
          }
        ]
      }
    },
    evidenceResolution: {
      verified_findings: [
        {
          finding_id: "finding_1",
          candidate_id: "cand_1",
          source_id: "src_1",
          chunk_id: "chk_1",
          summary: "已补证据"
        }
      ],
      conflict_inputs: [{ conflict_id: "conflict_1", candidate_ids: ["cand_1"] }]
    }
  });

  assert.equal(taskExecution.compiledContext.pdeInputContract.governanceLoopSummary.itemCount, 1);
  assert.equal(taskExecution.compiledContext.pdeInputContract.governanceLoopSummary.taskRefCount, 0);
  assert.equal(
    taskExecution.compiledContext.pdeInputContract.sampleRuleGovernanceLoopRefs[0].candidateId,
    "cand_1"
  );
  assert.equal(taskExecution.compiledContext.pdeInputContract.sampleRuleGovernanceLoopRefs[0].taskRefCount, 0);
  assert.equal(
    taskExecution.compiledContext.stageResults.strategy.sampleGovernanceLoopRefs[0].nextActionOwner,
    "agent_autonomous"
  );
  assert.equal(
    taskExecution.compiledContext.stageResults.knowledgeBase.entryGovernanceLoop.sampleEntryQueue[0].entryId,
    "entry_1"
  );
  assert.match(taskExecution.requestSummary.readonlyToolNames.join(","), /read_candidate_by_id/u);
  assert.match(taskExecution.requestSummary.readonlyToolNames.join(","), /read_knowledge_base_stage/u);
});

test("core kernel 会把统一调度画像写进 agent task bus 与提示上下文", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_synthesize",
    businessGoal: "综合当前可信输入形成业务包初版",
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "tenant_dispatch",
        projectId: "project_dispatch"
      }
    },
    evidenceWriteback: {
      evidenceWriteback: {
        candidateTaskQueueSummary: {
          totalItemCount: 2,
          evidenceGapItemCount: 2,
          publicResearchItemCount: 1,
          internalMaterialItemCount: 1,
          highLlmValueItemCount: 1,
          lowLlmValueItemCount: 1
        }
      }
    },
    packSynthesis: {
      pack_summary: "已有一条高价值补证候选正在推进。",
      pack_scope: ["业务规则"],
      rule_sets: [],
      tool_bindings: [],
      workflow_outline: [],
      approval_gates: [],
      unresolved_items: ["仍需确认高权威证据"],
      next_actions: ["继续推进高价值补证候选"]
    },
    agentTaskWindow: {
      stageId: "pack_synthesize",
      roundIndex: 1,
      roundCount: 3,
      batchSize: 1,
      dominantRoleHint: "web_evidence_researcher",
      queueSummary: {
        totalItemCount: 2,
        remainingItemCount: 1,
        roleDistribution: {
          web_evidence_researcher: 1
        },
        dispatchProfileSummary: {
          summarizedItemCount: 1,
          highLlmValueItemCount: 1,
          prioritizeLlmResolutionItemCount: 1,
          lightweightValidationFirstItemCount: 0,
          deferToEvidenceChainItemCount: 0,
          publicResearchPreferredItemCount: 1,
          internalMaterialPreferredItemCount: 0,
          mixedSourceRiskItemCount: 0,
          weakScopeCoverageItemCount: 0,
          dominantDispatchHint: "prioritize_llm_resolution",
          dominantNextStageHint: "evidence_resolution",
          dominantAutonomousSuitability: "agent_resolution_candidate",
          dominantAcquisitionMode: "public_web_first"
        }
        ,
        dispatchSummary: {
          mode: "dynamic_role_dispatch",
          targetRoleHint: "web_evidence_researcher",
          adaptiveParallelAction: "shrink_to_single_lane",
          parallelReason: "progress_concentrated_single_role",
          parallelSlotIndex: 1,
          parallelSlotCount: 1
        }
      },
      batchItems: [
        {
          taskId: "frontchain_evq_dispatch_1",
          taskType: "evidence_resolution_task",
          queueItemId: "evq_dispatch_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_dispatch_1",
          priority: "P1",
          acquisitionMode: "public_web_first",
          automationDisposition: "auto_execute",
          automationAction: "web_research",
          nextActionOwner: "agent_autonomous",
          authorityLevel: "A",
          reviewPriorityScore: 0.92,
          confidenceScore: 0.31,
          sourceAuthorityScore: 0.88,
          reviewPriorityBand: "critical",
          confidenceBand: "low",
          llmValueScore: 0.84,
          llmValueBand: "high",
          llmDispatchHint: "prioritize_llm_resolution",
          maturityScore: 0.83,
          maturityBand: "high",
          promotionClass: "blocked",
          nextStageHint: "evidence_resolution",
          autonomousSuitability: "agent_resolution_candidate",
          salvageBucket: "evidence_priority",
          salvagePriorityScore: 0.84,
          salvagePriorityBand: "high",
          shortlistedForSalvage: true,
          statement: "需要优先补充公开高权威证据",
          reason: "当前条目具备高模型判断价值",
          roleHint: "web_evidence_researcher",
          queryHints: ["补充公开高权威证据"],
          expectedEvidence: ["官网", "权威白皮书"],
          sourceLineageHint: {
            containsRemoteSource: true,
            containsLocalSource: false,
            primarySourceType: "public_document",
            primaryConnectorType: "webpage",
            primaryOriginType: "remote_url",
            mixedSourceRisk: false,
            scopeCoverageLevel: "full",
            sourceTrustWeight: 0.93
          },
          dispatchProfile: {
            llm: {
              valueScore: 0.84,
              valueBand: "high",
              dispatchHint: "prioritize_llm_resolution"
            },
            lifecycle: {
              maturityScore: 0.83,
              maturityBand: "high",
              promotionClass: "blocked",
              nextStageHint: "evidence_resolution",
              autonomousSuitability: "agent_resolution_candidate"
            },
            salvage: {
              bucket: "evidence_priority",
              priorityScore: 0.84,
              priorityBand: "high",
              shortlisted: true
            },
            review: {
              routingHint: "weighted_review",
              priorityScore: 0.92,
              confidenceScore: 0.31,
              authorityLevel: "A"
            },
            execution: {
              acquisitionMode: "public_web_first",
              automationDisposition: "auto_execute",
              nextActionOwner: "agent_autonomous"
            }
          }
        }
      ]
    },
    agentTaskBus: {
      schemaVersion: "tad_os_frontchain_agent_task_bus_v1",
      busId: "frontchain_bus_test_dispatch",
      stageId: "pack_synthesize",
      roundIndex: 1,
      roundCount: 3,
      dominantRoleHint: "web_evidence_researcher",
      summary: {
        activeTaskCount: 1,
        remainingTaskCount: 1
      },
      activeTasks: [
        {
          taskId: "frontchain_evq_dispatch_1",
          taskType: "evidence_resolution_task",
          stageId: "pack_synthesize",
          queueItemId: "evq_dispatch_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_dispatch_1",
          priority: "P1",
          taskState: "ready",
          nextActionOwner: "agent_autonomous",
          roleHint: "web_evidence_researcher",
          statement: "需要优先补充公开高权威证据",
          reason: "当前条目具备高模型判断价值",
          trustSignals: {
            evidenceStatus: "needs_more_evidence",
            confidenceScore: 0.31,
            reviewPriorityScore: 0.92
          },
          dispatchProfile: {
            llm: {
              valueScore: 0.84,
              valueBand: "high",
              dispatchHint: "prioritize_llm_resolution"
            },
            lifecycle: {
              maturityScore: 0.83,
              maturityBand: "high",
              promotionClass: "blocked",
              nextStageHint: "evidence_resolution",
              autonomousSuitability: "agent_resolution_candidate"
            },
            execution: {
              acquisitionMode: "public_web_first",
              automationDisposition: "auto_execute",
              nextActionOwner: "agent_autonomous"
            }
          },
          executionProfile: {
            acquisitionMode: "public_web_first",
            automationDisposition: "auto_execute",
            automationAction: "web_research"
          },
          queryHints: ["补充公开高权威证据"],
          expectedEvidence: ["官网", "权威白皮书"]
        }
      ]
    }
  });

  assert.equal(
    taskExecution.compiledContext.agentTaskBus.activeTasks[0].dispatchProfile.llm.valueBand,
    "high"
  );
  assert.equal(
    taskExecution.compiledContext.agentTaskBus.activeTasks[0].dispatchProfile.llm.dispatchHint,
    "prioritize_llm_resolution"
  );
  assert.equal(
    taskExecution.compiledContext.agentTaskBus.activeTasks[0].dispatchProfile.lifecycle.autonomousSuitability,
    "agent_resolution_candidate"
  );
  assert.equal(
    taskExecution.compiledContext.agentTaskBus.activeTasks[0].dispatchProfile.execution.acquisitionMode,
    "public_web_first"
  );
  assert.equal(
    taskExecution.requestSummary.autonomousQueueDominantDispatchHint,
    "prioritize_llm_resolution"
  );
  assert.equal(
    taskExecution.requestSummary.autonomousQueueHighLlmValueItemCount,
    1
  );
  assert.equal(
    taskExecution.requestSummary.autonomousQueuePublicResearchPreferredItemCount,
    1
  );
  assert.equal(
    taskExecution.requestSummary.autonomousQueueDispatchProfileSummary.dominantNextStageHint,
    "evidence_resolution"
  );
  assert.equal(taskExecution.requestSummary.autonomousQueueAdaptiveParallelAction, "shrink_to_single_lane");
  assert.equal(taskExecution.requestSummary.autonomousQueueParallelReason, "progress_concentrated_single_role");
  assert.match(taskExecution.executionRequest.prompt.message, /"dispatchProfile":/u);
  assert.match(taskExecution.executionRequest.prompt.message, /"dispatchProfileSummary":/u);
  assert.match(taskExecution.executionRequest.prompt.message, /"adaptiveParallelAction": "shrink_to_single_lane"/u);
  assert.match(taskExecution.executionRequest.prompt.message, /"dispatchHint": "prioritize_llm_resolution"/u);
  assert.match(taskExecution.executionRequest.prompt.message, /"valueBand": "high"/u);
});

test("core kernel 支持在不改变任务合同的前提下切换动态角色", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_resolve",
    roleProfileOverride: "evidence_resolve_internal",
    roleProfileReason: "当前批次以内材料优先项为主。",
    businessGoal: "为工业渠道拓展建立可信 pack",
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "zhuoyi"
      }
    },
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "evq_internal_1"
        }
      ]
    }
  });

  assert.equal(taskExecution.taskType, "evidence_resolve");
  assert.equal(taskExecution.taskContract.profile, "evidence_resolve_internal");
  assert.equal(taskExecution.executionRequest.roleProfile, "evidence_resolve_internal");
  assert.equal(taskExecution.requestSummary.profile, "evidence_resolve_internal");
  assert.equal(taskExecution.requestSummary.baseProfile, "evidence_resolve");
  assert.equal(taskExecution.requestSummary.roleProfileSource, "dynamic_override");
  assert.equal(taskExecution.requestSummary.roleProfileReason, "当前批次以内材料优先项为主。");
  assert.match(taskExecution.executionRequest.prompt.message, /"roleProfile": "evidence_resolve_internal"/u);
});

test("core kernel 会把上下文装配策略版本和策略标识写入请求摘要", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "cross_review",
    businessGoal: "对当前多角色结果做交叉复审",
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "tenant_1"
      }
    },
    packSynthesis: {
      pack_summary: "已形成初版包"
    }
  });

  assert.equal(taskExecution.requestSummary.contextAssemblyPolicyVersion, CONTEXT_ASSEMBLY_POLICY_VERSION);
  assert.equal(taskExecution.requestSummary.contextAssemblyPolicyId, getContextAssemblyPolicy("cross_review").policyId);
  assert.equal(taskExecution.requestSummary.contextAssemblyHistoryCarryMode, "summary_only");
  assert.equal(taskExecution.requestSummary.contextAssemblyMaxPromptQueueItems, 4);
  assert.equal(taskExecution.requestSummary.contextAssemblyMaxGovernanceFeedbackItems, 3);
});

test("core kernel 会为不同阶段暴露稳定的上下文装配预算", () => {
  const evidenceResolveExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_resolve",
    businessGoal: "补足证据缺口",
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "tenant_1"
      }
    },
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "evq_1",
          queueKind: "evidence_gap_resolution"
        }
      ]
    }
  });
  const conflictReviewExecution = buildWorkbenchTaskExecution({
    taskType: "conflict_review",
    businessGoal: "裁决冲突",
    semanticGrading: {
      gradingSummary: {
        totalCandidates: 3
      }
    },
    evidenceResolution: {
      conflict_inputs: [
        {
          conflict_id: "conflict_1"
        }
      ]
    }
  });

  assert.equal(getContextAssemblyPolicy("evidence_resolve").historyCarryMode, "focused");
  assert.equal(getContextAssemblyPolicy("evidence_resolve").maxPromptQueueItems, 3);
  assert.equal(getContextAssemblyPolicy("conflict_review").historyCarryMode, "decision_only");
  assert.equal(getContextAssemblyPolicy("conflict_review").maxPromptQueueItems, 4);
  assert.equal(evidenceResolveExecution.requestSummary.contextAssemblyHistoryCarryMode, "focused");
  assert.equal(evidenceResolveExecution.requestSummary.contextAssemblyMaxPromptQueueItems, 3);
  assert.equal(evidenceResolveExecution.requestSummary.contextAssemblyMaxGovernanceFeedbackItems, 2);
  assert.equal(conflictReviewExecution.requestSummary.contextAssemblyHistoryCarryMode, "decision_only");
  assert.equal(conflictReviewExecution.requestSummary.contextAssemblyMaxPromptQueueItems, 4);
  assert.equal(conflictReviewExecution.requestSummary.contextAssemblyMaxGovernanceFeedbackItems, 1);
});

test("core kernel 会吸收动态上下文覆盖和附加模型作用域", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_resolve",
    businessGoal: "补足公开证据缺口",
    llmBinding: {
      providerKind: "openai-compatible",
      model: "doubao-seed-2.0-pro"
    },
    llmBindingAppliedScopes: ["stage:evidence_resolve", "focus:research_escalation"],
    contextAssemblyOverride: {
      historyCarryMode: "decision_only",
      maxPromptQueueItems: 2,
      maxGovernanceFeedbackItems: 2,
      maxExternalResearchItems: 1,
      maxExternalResearchFindingsPerItem: 1,
      appliedScopes: ["stage:evidence_resolve", "focus:research_escalation"],
      reason: "只保留当前补证批次和最近核查结果。"
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      pdeTasks: {
        policyContextInput: [
          {
            contextId: "ctx_focus_1",
            label: "相关政策上下文"
          }
        ]
      },
      sampleRuleGovernanceLoopRefs: [
        {
          candidateId: "cand_ignored_9",
          taskRefCount: 2
        },
        {
          candidateId: "cand_focus_1",
          taskRefCount: 3
        }
      ]
    },
    buildStrategy: {
      buildStrategyDraft: {
        policyContextSummary: {
          contextCount: 2
        }
      },
      candidateDecisions: [
        {
          decisionId: "decision_ignored_1",
          candidateId: "cand_ignored_9",
          policyContextRefs: [{ contextId: "ctx_ignored_1", label: "无关策略上下文" }]
        },
        {
          decisionId: "decision_focus_1",
          candidateId: "cand_focus_1",
          policyContextRefs: [{ contextId: "ctx_focus_1", label: "相关策略上下文" }]
        }
      ]
    },
    packPatch: {
      patchCandidate: {
        sourceBuildStrategyRef: {
          policyContextSummary: {
            contextCount: 2
          }
        }
      },
      candidateChanges: [
        {
          changeId: "change_ignored_1",
          candidateId: "cand_ignored_9",
          policyContextRefs: [{ contextId: "ctx_ignored_1", label: "无关变更上下文" }]
        },
        {
          changeId: "change_focus_1",
          candidateId: "cand_focus_1",
          policyContextRefs: [{ contextId: "ctx_focus_1", label: "相关变更上下文" }]
        }
      ]
    },
    governanceFeedback: [
      { feedbackSummary: "旧反馈 1", unresolvedSignals: ["a"] },
      {
        taskType: "evidence_resolve",
        feedbackSummary: "相关反馈",
        unresolvedSignals: ["需要继续处理当前补证候选"],
        evidenceBacklinks: [{ candidateId: "cand_focus_1", queueItemId: "q1" }]
      },
      {
        taskType: "pack_review",
        feedbackSummary: "无关反馈",
        unresolvedSignals: ["这是别的阶段遗留问题"]
      }
    ],
    agentTaskWindow: {
      stageId: "evidence_resolve",
      roundIndex: 2,
      roundCount: 4,
      dominantRoleHint: "web_evidence_researcher",
      batchItems: [
        { queueItemId: "q1", statement: "候选 1", reason: "补证 1" },
        { queueItemId: "q2", statement: "候选 2", reason: "补证 2" },
        { queueItemId: "q3", statement: "候选 3", reason: "补证 3" }
      ]
    },
    externalResearch: {
      provider: "searxng",
      items: [
        {
          queueItemId: "q1",
          findings: [
            { title: "证据 1-1", link: "https://a.example.com" },
            { title: "证据 1-2", link: "https://b.example.com" }
          ]
        },
        {
          queueItemId: "q2",
          findings: [
            { title: "证据 2-1", link: "https://c.example.com" }
          ]
        }
      ]
    },
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "tenant_1"
      }
    },
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "q9",
          candidateId: "cand_ignored_1",
          queueKind: "evidence_gap_resolution",
          statement: "无关候选 9"
        },
        {
          queueItemId: "q1",
          candidateId: "cand_focus_1",
          queueKind: "evidence_gap_resolution",
          statement: "相关候选 1"
        },
        {
          queueItemId: "q2",
          candidateId: "cand_focus_2",
          queueKind: "evidence_gap_resolution",
          statement: "相关候选 2"
        }
      ]
    }
  });

  assert.deepEqual(taskExecution.requestSummary.llmBindingAppliedScopes, [
    "default",
    "stage:evidence_resolve",
    "focus:research_escalation"
  ]);
  assert.equal(taskExecution.requestSummary.contextAssemblyOverrideApplied, true);
  assert.equal(taskExecution.requestSummary.contextAssemblyFragmentSelectionApplied, true);
  assert.ok(taskExecution.requestSummary.contextAssemblyRelevantReferenceCount >= 2);
  assert.equal(taskExecution.requestSummary.contextAssemblyEffectiveHistoryCarryMode, "decision_only");
  assert.equal(taskExecution.requestSummary.contextAssemblyEffectiveMaxPromptQueueItems, 2);
  assert.equal(taskExecution.requestSummary.contextAssemblyEffectiveMaxGovernanceFeedbackItems, 2);
  assert.equal(taskExecution.requestSummary.contextAssemblyEffectiveMaxExternalResearchItems, 1);
  assert.equal(taskExecution.requestSummary.contextAssemblyEffectiveMaxExternalResearchFindingsPerItem, 1);
  assert.match(taskExecution.executionRequest.prompt.message, /相关反馈/u);
  assert.match(taskExecution.executionRequest.prompt.message, /无关反馈/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /旧反馈 1/u);
  assert.match(taskExecution.executionRequest.prompt.message, /"queueItemId": "q1"/u);
  assert.match(taskExecution.executionRequest.prompt.message, /"queueItemId": "q2"/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /"queueItemId": "q3"/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /"queueItemId": "q9"/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /无关候选 9/u);
  assert.ok(
    taskExecution.executionRequest.prompt.message.indexOf("相关反馈")
    < taskExecution.executionRequest.prompt.message.indexOf("无关反馈")
  );
  assert.match(taskExecution.executionRequest.prompt.message, /read_external_research/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /"externalResearch"/u);
});

test("core kernel 会在 pack_review 提示里按当前候选收缩策略与治理引用", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_review",
    businessGoal: "评审当前通用 pack",
    llmBinding: {
      providerKind: "openai-compatible",
      model: "doubao-seed-2.0-pro"
    },
    llmBindingAppliedScopes: ["stage:pack_review", "focus:review_first"],
    contextAssemblyOverride: {
      historyCarryMode: "decision_only",
      maxPromptQueueItems: 2,
      maxGovernanceFeedbackItems: 2,
      appliedScopes: ["stage:pack_review", "focus:review_first"],
      reason: "只保留当前复核候选对应的策略与治理引用。"
    },
    agentTaskWindow: {
      stageId: "pack_review",
      roundIndex: 1,
      roundCount: 2,
      dominantRoleHint: "pack_reviewer",
      batchItems: [
        {
          queueItemId: "review_q_1",
          candidateId: "cand_focus_1",
          queueKind: "evidence_gap_resolution",
          statement: "需要复核的核心候选"
        },
        {
          queueItemId: "review_q_2",
          candidateId: "cand_focus_2",
          queueKind: "boundary_clarification",
          statement: "需要复核的次级候选"
        }
      ]
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      packCandidate: {
        packId: "generic_pack",
        packName: "Generic Pack",
        domain: "generic",
        sourceQuery: "评审当前通用 pack"
      },
      retrievalResult: {
        query: "评审当前通用 pack",
        resultCount: 2,
        sourceCount: 2,
        chunkCount: 2
      },
      pdeTasks: {
        policyContextInput: [
          {
            contextId: "ctx_focus_1",
            label: "相关政策上下文"
          }
        ],
        ruleStrategyInput: [
          {
            governanceLoopRef: {
              candidateId: "cand_ignored_9",
              taskRefCount: 2
            }
          },
          {
            governanceLoopRef: {
              candidateId: "cand_focus_1",
              taskRefCount: 3
            }
          }
        ]
      }
    },
    buildStrategy: {
      buildStrategyDraft: {
        policyContextSummary: {
          contextCount: 2
        }
      },
      candidateDecisions: [
        {
          decisionId: "decision_ignored_1",
          candidateId: "cand_ignored_9",
          policyContextRefs: [{ contextId: "ctx_ignored_1", label: "无关策略上下文" }]
        },
        {
          decisionId: "decision_focus_1",
          candidateId: "cand_focus_1",
          policyContextRefs: [{ contextId: "ctx_focus_1", label: "相关策略上下文" }]
        }
      ]
    },
    packPatch: {
      patchCandidate: {
        sourceBuildStrategyRef: {
          policyContextSummary: {
            contextCount: 2
          }
        }
      },
      candidateChanges: [
        {
          changeId: "change_ignored_1",
          candidateId: "cand_ignored_9",
          policyContextRefs: [{ contextId: "ctx_ignored_1", label: "无关变更上下文" }]
        },
        {
          changeId: "change_focus_1",
          candidateId: "cand_focus_1",
          policyContextRefs: [{ contextId: "ctx_focus_1", label: "相关变更上下文" }]
        }
      ]
    },
    governanceFeedback: [
      {
        taskType: "pack_review",
        feedbackSummary: "相关复核反馈",
        evidenceBacklinks: [{ candidateId: "cand_focus_1", queueItemId: "review_q_1" }]
      },
      {
        taskType: "evidence_collect",
        feedbackSummary: "无关早期反馈"
      }
    ],
    sourceCandidatePool: {
      candidateSummary: {
        totalCandidates: 2
      }
    }
  });

  const message = taskExecution.executionRequest.prompt.message;
  assert.equal(taskExecution.requestSummary.contextAssemblyOverrideApplied, true);
  assert.equal(taskExecution.requestSummary.contextAssemblyFragmentSelectionApplied, true);
  assert.match(message, /decision_focus_1/u);
  assert.doesNotMatch(message, /decision_ignored_1/u);
  assert.match(message, /change_focus_1/u);
  assert.doesNotMatch(message, /change_ignored_1/u);
  assert.match(message, /cand_focus_1/u);
  assert.doesNotMatch(message, /cand_ignored_9/u);
  assert.match(message, /相关复核反馈/u);
  assert.match(message, /无关早期反馈/u);
  assert.ok(
    message.indexOf("相关复核反馈") < message.indexOf("无关早期反馈")
  );
});

test("core kernel 在没显式业务目标时会从当前资料自动提炼建包意图", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_bootstrap",
    attachedDocuments: [
      {
        name: "industrial-channel-plan.md"
      }
    ],
    sourceMode: "local_directory",
    sourceRoot: "docs/generic-domain",
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      packCandidate: {
        packId: "generic_enterprise_pack",
        packName: "Industrial Channel Pack",
        domain: "generic",
        sourceQuery: "建立工业渠道拓展业务包"
      }
    }
  });

  assert.equal(taskExecution.requestSummary.businessGoal, "建立工业渠道拓展业务包");
  assert.equal(taskExecution.requestSummary.businessGoalSource, "context_seed");
  assert.equal(taskExecution.requestSummary.explicitBusinessGoal, null);
  assert.deepEqual(taskExecution.requestSummary.reviewFocus, []);
  assert.equal(taskExecution.requestSummary.nextActionBias, null);
  assert.equal(taskExecution.requestSummary.workbenchIntentSchemaVersion, "tad_os_workbench_intent_v1");
  assert.match(taskExecution.executionRequest.prompt.message, /"objective": "建立工业渠道拓展业务包"/u);
  assert.match(taskExecution.executionRequest.prompt.message, /"objectiveSource": "context_seed"/u);
});

test("core kernel 会生成模型治理策略并要求上下文内作答", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "conflict_review",
    businessGoal: "评审当前通用 pack",
    semanticGrading: {
      gradingSummary: { totalCandidates: 3 }
    },
    evidenceResolution: {
      conflict_inputs: [{ conflict_id: "conflict_1" }]
    }
  });
  const policy = buildModelGovernancePolicy(taskExecution);
  assert.equal(policy.schemaVersion, "tad_os_agent_governance_policy_v1");
  assert.equal(policy.groundingMode, "context_only");
  assert.equal(policy.insufficientContextBehavior, "keep_unresolved_and_do_not_invent");
  assert.deepEqual(policy.outputContract.requiredTopLevelFields, [
    "conflict_summary",
    "confirmed_conflicts",
    "false_conflicts",
    "boundary_conflicts",
    "arbitration_plan",
    "human_decisions_required"
  ]);
});

test("core kernel 会压缩证据队列里的重复项并保留聚合引用", () => {
  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue: [
        {
          queueItemId: "evq_dup_1",
          queueKind: "boundary_clarification",
          candidateId: "cand_dup_1",
          candidateType: "rule",
          priority: "P1",
          publicWebResearchAllowed: true,
          requiresInternalMaterial: true,
          reviewPriorityScore: 0.92,
          confidenceScore: 0.34,
          sourceAuthorityScore: 0.58,
          sourceLabel: "资料 A",
          sourceId: "src_a",
          chunkId: "chk_a",
          statement: "遵守规则，不擅自离队。",
          reason: "这条候选适用于哪个场景、对象或阶段？",
          queryHints: ["遵守规则，不擅自离队。", "资料 A"],
          expectedEvidence: ["业务边界定义"]
        },
        {
          queueItemId: "evq_dup_2",
          queueKind: "boundary_clarification",
          candidateId: "cand_dup_2",
          candidateType: "rule",
          priority: "P1",
          publicWebResearchAllowed: true,
          requiresInternalMaterial: true,
          reviewPriorityScore: 0.88,
          confidenceScore: 0.29,
          sourceAuthorityScore: 0.61,
          sourceLabel: "资料 B",
          sourceId: "src_b",
          chunkId: "chk_b",
          statement: "遵守规则，不擅自离队。",
          reason: "这条候选适用于哪个场景、对象或阶段？",
          queryHints: ["遵守规则，不擅自离队。", "资料 B"],
          expectedEvidence: ["适用场景说明"]
        },
        {
          queueItemId: "evq_unique_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_unique_1",
          candidateType: "constraint",
          priority: "P2",
          publicWebResearchAllowed: true,
          requiresInternalMaterial: false,
          reviewPriorityScore: 0.71,
          confidenceScore: 0.4,
          sourceAuthorityScore: 0.63,
          sourceLabel: "资料 C",
          sourceId: "src_c",
          chunkId: "chk_c",
          statement: "校园通行规则需要公开规范佐证。",
          reason: "需要公开权威来源补证据",
          queryHints: ["校园 通行 规范"],
          expectedEvidence: ["公开规范"]
        }
      ]
    }
  }, {
    reviewFocus: ["证据缺口", "边界澄清"]
  });

  assert.equal(queue.length, 2);
  assert.equal(queue.selectionSummary.compression.inputItemCount, 3);
  assert.equal(queue.selectionSummary.compression.outputItemCount, 2);
  assert.equal(queue.selectionSummary.compression.collapsedItemCount, 1);
  const mergedBoundaryItem = queue.find((item) => item.queueKind === "boundary_clarification");
  assert.ok(mergedBoundaryItem);
  assert.equal(mergedBoundaryItem.mergedItemCount, 2);
  assert.deepEqual(mergedBoundaryItem.queueItemIds, ["evq_dup_1", "evq_dup_2"]);
  assert.deepEqual(mergedBoundaryItem.candidateIds, ["cand_dup_1", "cand_dup_2"]);
  assert.deepEqual(mergedBoundaryItem.sourceIds, ["src_a", "src_b"]);
  assert.deepEqual(mergedBoundaryItem.queryHints, ["遵守规则，不擅自离队。", "资料 A", "资料 B"]);
  assert.deepEqual(mergedBoundaryItem.expectedEvidence, ["业务边界定义", "适用场景说明"]);
});

test("core kernel 面对超大证据队列时会保留 weighted 选择而不是整包放进本轮", () => {
  const candidateTaskQueue = Array.from({ length: 220 }, (_, index) => ({
    queueItemId: `evq_big_${index + 1}`,
    queueKind: index % 3 === 0 ? "boundary_clarification" : "evidence_gap_resolution",
    candidateId: `cand_big_${index + 1}`,
    candidateType: index % 2 === 0 ? "rule" : "constraint",
    priority: index < 30 ? "P1" : "P2",
    publicWebResearchAllowed: true,
    requiresInternalMaterial: index % 3 === 0,
    reviewPriorityScore: Number((0.95 - index * 0.0025).toFixed(4)),
    confidenceScore: Number((0.2 + (index % 20) * 0.02).toFixed(4)),
    sourceAuthorityScore: Number((0.5 + (index % 10) * 0.02).toFixed(4)),
    statement: `大队列候选 ${index + 1}`,
    reason: index % 3 === 0 ? "需要边界澄清" : "需要补证据"
  }));

  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue
    }
  }, {
    reviewFocus: ["证据缺口", "边界澄清"]
  });

  assert.ok(queue.length <= 64);
  assert.equal(queue.selectionSummary.mode, "weighted");
  assert.equal(queue.selectionSummary.maxProcessableCount, 64);
  assert.ok(queue.selectionSummary.skippedItemCount > 0);
});

test("core kernel 会把超大冲突队列收敛到更轻的 conflict_review 预算", () => {
  const candidateTaskQueue = Array.from({ length: 120 }, (_, index) => ({
    queueItemId: `confq_big_${index + 1}`,
    queueKind: "conflict_review",
    candidateId: `cand_conflict_${index + 1}`,
    candidateType: "rule",
    priority: index < 16 ? "P1" : "P2",
    publicWebResearchAllowed: true,
    requiresInternalMaterial: index % 5 === 0,
    reviewPriorityScore: Number((0.96 - index * 0.003).toFixed(4)),
    confidenceScore: Number((0.22 + (index % 12) * 0.03).toFixed(4)),
    sourceAuthorityScore: Number((0.55 + (index % 8) * 0.03).toFixed(4)),
    statement: `大队列冲突 ${index + 1}`,
    reason: "需要冲突裁决"
  }));

  const queue = buildAutonomousStageTaskQueue("conflict_review", {
    evidenceWriteback: {
      candidateTaskQueue
    }
  });

  assert.ok(queue.length <= 40);
  assert.equal(queue.selectionSummary.mode, "weighted");
  assert.equal(queue.selectionSummary.maxProcessableCount, 40);
  assert.ok(queue.selectionSummary.skippedItemCount > 0);
});

test("core kernel 会优先选择 salvage shortlist 中的高价值条目", () => {
  const candidateTaskQueue = [
    {
      queueItemId: "evq_salvage_1",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_salvage_1",
      candidateType: "rule",
      priority: "P2",
      salvageBucket: "evidence_priority",
      salvagePriorityScore: 0.94,
      salvagePriorityBand: "high",
      shortlistedForSalvage: true,
      reviewPriorityScore: 0.62,
      confidenceScore: 0.34,
      sourceAuthorityScore: 0.7,
      publicWebResearchAllowed: true,
      requiresInternalMaterial: false,
      statement: "高价值补证候选一",
      reason: "需要优先补证"
    },
    {
      queueItemId: "evq_salvage_2",
      queueKind: "evidence_gap_resolution",
      candidateId: "cand_salvage_2",
      candidateType: "rule",
      priority: "P2",
      salvageBucket: "evidence_priority",
      salvagePriorityScore: 0.91,
      salvagePriorityBand: "high",
      shortlistedForSalvage: true,
      reviewPriorityScore: 0.6,
      confidenceScore: 0.36,
      sourceAuthorityScore: 0.68,
      publicWebResearchAllowed: true,
      requiresInternalMaterial: false,
      statement: "高价值补证候选二",
      reason: "需要优先补证"
    },
    ...Array.from({ length: 180 }, (_unused, index) => ({
      queueItemId: `evq_generic_${index + 1}`,
      queueKind: "evidence_gap_resolution",
      candidateId: `cand_generic_${index + 1}`,
      candidateType: "rule",
      priority: "P2",
      salvagePriorityScore: 0.45 - index * 0.001,
      reviewPriorityScore: 0.88 - index * 0.002,
      confidenceScore: 0.42 + (index % 10) * 0.01,
      sourceAuthorityScore: 0.6,
      publicWebResearchAllowed: true,
      requiresInternalMaterial: false,
      statement: `普通补证候选 ${index + 1}`,
      reason: "需要补证"
    }))
  ];

  const queue = buildAutonomousStageTaskQueue("evidence_resolve", {
    evidenceWriteback: {
      candidateTaskQueue
    }
  });

  assert.equal(queue.selectionSummary.mode, "weighted");
  assert.equal(queue.selectionSummary.scoreField, "salvagePriorityScore");
  assert.equal(queue[0].candidateId, "cand_salvage_1");
  assert.equal(queue[1].candidateId, "cand_salvage_2");
  assert.equal(queue[0].shortlistedForSalvage, true);
  assert.equal(queue[1].shortlistedForSalvage, true);
});

test("Hermes adapter 会把通用执行请求映射成 Hermes sidecar 请求", async () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_review",
    businessGoal: "评审当前通用 pack",
    sourceCandidatePool: {
      candidateSummary: {
        totalCandidates: 2
      }
    }
  });

  const hermesRequest = buildHermesAdapterRequest(taskExecution.executionRequest);
  assert.equal(hermesRequest.profile, "pack_review");
  assert.match(hermesRequest.message, /Pack 评审/u);
  assert.deepEqual(hermesRequest.disabled_toolsets, ["browser"]);

  const adapter = createHermesAgentHarnessAdapter({
    client: {
      async run(payload) {
        return {
          model: "doubao-seed-2.0-pro",
          finalResponse: JSON.stringify({
            verdict: "needs_review",
            critical_findings: ["finding_a"],
            open_questions: [],
            suggested_changes: [],
            release_risks: ["risk_a"]
          }),
          echoedPayload: payload
        };
      }
    }
  });

  const executionResult = await adapter.runTask(taskExecution);
  assert.equal(executionResult.adapterKind, "hermes");
  assert.equal(executionResult.adapterRequest.profile, "pack_review");
  assert.equal(executionResult.adapterResponse.model, "doubao-seed-2.0-pro");
  assert.deepEqual(executionResult.finalResponseJson.verdict, "needs_review");
});

test("adapter registry 会把核心内核和执行 harness 的职责边界写入执行描述", async () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_review",
    businessGoal: "评审当前通用 pack",
    sourceCandidatePool: {
      candidateSummary: {
        totalCandidates: 2
      }
    }
  });
  const adapter = createAgentHarnessAdapter({
    harnessKind: "hermes",
    hermesClient: {
      async run() {
        return {
          model: "doubao-seed-2.0-pro",
          finalResponse: JSON.stringify({
            verdict: "needs_review",
            critical_findings: ["finding_a"],
            open_questions: [],
            suggested_changes: [],
            release_risks: ["risk_a"]
          })
        };
      }
    }
  });

  const adapterRunResult = await adapter.runTask(taskExecution);
  const executionResult = buildAgentTaskExecutionResult({
    taskExecution,
    adapterRunResult
  });

  assert.deepEqual(
    adapterRunResult.executionHarness,
    buildExecutionHarnessDescriptor(adapter, "hermes")
  );
  assert.equal(executionResult.executionHarness.kernelKind, "tad_core_agent_kernel");
  assert.equal(executionResult.executionHarness.harnessKind, "hermes");
  assert.equal(executionResult.executionHarness.executionOwner, "hermes_sidecar");
  assert.equal(executionResult.executionHarness.selectionMode, "adapter_registry");
});

test("adapter registry 可以显式切到 tad_native，且不会回退到 Hermes", async () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_review",
    businessGoal: "评审当前通用 pack",
    sourceCandidatePool: {
      candidateSummary: {
        totalCandidates: 2
      }
    }
  });
  let receivedRequest = null;
  const adapter = createAgentHarnessAdapter({
    harnessKind: "tad_native",
    tadNativeClient: {
      async runTask(request) {
        receivedRequest = request;
        return {
          finalResponse: JSON.stringify({
            verdict: "needs_review",
            critical_findings: ["finding_a"],
            open_questions: [],
            suggested_changes: [],
            release_risks: ["risk_a"]
          }),
          finalResponseJson: {
            verdict: "needs_review",
            critical_findings: ["finding_a"],
            open_questions: [],
            suggested_changes: [],
            release_risks: ["risk_a"]
          }
        };
      }
    }
  });

  const adapterRunResult = await adapter.runTask(taskExecution);
  const executionResult = buildAgentTaskExecutionResult({
    taskExecution,
    adapterRunResult
  });

  assert.equal(receivedRequest.schemaVersion, "tad_os_native_agent_execution_request_v1");
  assert.equal(receivedRequest.roleProfile, "pack_review");
  assert.ok(Array.isArray(receivedRequest.executionRequest.toolsets.readonly));
  assert.match(receivedRequest.executionRequest.toolsets.readonly.map((item) => item.name).join(","), /read_workbench_intent/u);
  assert.equal(adapterRunResult.executionHarness.harnessKind, "tad_native");
  assert.equal(executionResult.executionHarness.harnessKind, "tad_native");
  assert.equal(executionResult.executionHarness.executionOwner, "tad_native_executor");
  assert.equal(executionResult.adapterKind, "tad_native");
});

test("core kernel 会按任务上下文编出阶段级只读工具", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "conflict_review",
    businessGoal: "围绕当前资料完成冲突审查",
    semanticGrading: {
      gradingSummary: { totalCandidates: 3 },
      conflictFindings: [{ findingId: "conflict_1", candidateId: "cand_1", conflictStatus: "possible_conflict" }],
      evidenceGaps: [{ gapId: "gap_1", candidateId: "cand_2", reason: "需要补证据" }]
    },
    evidenceWriteback: {
      evidenceWriteback: {
        writebackSummary: { itemCount: 2 },
        candidateTaskQueueSummary: { totalItemCount: 2 },
        candidateTaskQueue: [{ queueItemId: "queue_1", candidateId: "cand_1", statement: "statement_1" }]
      }
    },
    evidenceResolution: {
      resolution_summary: "已完成第一轮补证据",
      conflict_inputs: [{ conflict_id: "conflict_1", candidate_ids: ["cand_1", "cand_2"] }]
    },
    buildStrategy: {
      candidateDecisions: [
        {
          decisionId: "decision_1",
          candidateId: "cand_1",
          reviewLane: "conflict_review",
          policyContextRefs: [{ contextId: "ctx_1" }]
        }
      ]
    },
    packPatch: {
      candidateChanges: [
        {
          changeId: "change_1",
          candidateId: "cand_1",
          targetPackArea: "rules",
          policyContextRefs: [{ contextId: "ctx_1" }]
        }
      ]
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      sourceDocuments: [
        {
          sourceId: "src_1",
          sourceType: "markdown",
          authorityLevel: "A",
          title: "边界手册"
        }
      ],
      knowledgeChunks: [
        {
          chunkId: "chk_1",
          sourceId: "src_1",
          title: "边界条目"
        }
      ],
      pdeTasks: {
        policyContextInput: [
          {
            contextId: "ctx_1",
            categoryId: "boundary",
            label: "不要越过人工审查",
            knowledgeTier: "tier_1",
            intendedOutputs: ["conflict_judgment"]
          }
        ]
      }
    }
  });

  const readonlyToolNames = taskExecution.executionRequest.toolsets.readonly.map((item) => item.name);
  assert.ok(readonlyToolNames.includes("read_workbench_intent"));
  assert.ok(readonlyToolNames.includes("read_policy_context"));
  assert.ok(readonlyToolNames.includes("read_semantic_stage"));
  assert.ok(readonlyToolNames.includes("read_evidence_writeback_stage"));
  assert.ok(readonlyToolNames.includes("read_evidence_resolution_stage"));
  assert.ok(readonlyToolNames.includes("read_candidate_by_id"));
  assert.ok(readonlyToolNames.includes("read_source_by_id"));
  assert.ok(readonlyToolNames.includes("read_context_by_id"));
  assert.ok(readonlyToolNames.includes("read_chunk_by_id"));
  assert.ok(readonlyToolNames.includes("read_queue_item_by_id"));
  assert.ok(readonlyToolNames.includes("read_decision_by_id"));
  assert.ok(readonlyToolNames.includes("read_change_by_id"));
  const evidenceResolutionTool = taskExecution.executionRequest.toolsets.readonly.find((item) => item.name === "read_evidence_resolution_stage");
  assert.equal(evidenceResolutionTool.staticResult.stageKey, "evidenceResolution");
  assert.match(JSON.stringify(evidenceResolutionTool.staticResult.stageResult), /第一轮补证据/u);
  const candidateLookupTool = taskExecution.executionRequest.toolsets.readonly.find((item) => item.name === "read_candidate_by_id");
  assert.equal(candidateLookupTool.lookupKey, "candidateId");
  assert.ok(candidateLookupTool.lookupIndex.cand_1);
  assert.match(JSON.stringify(candidateLookupTool.lookupIndex.cand_1), /strategy|semantic|patch|evidence/u);
  const sourceLookupTool = taskExecution.executionRequest.toolsets.readonly.find((item) => item.name === "read_source_by_id");
  assert.equal(sourceLookupTool.lookupKey, "sourceId");
  assert.ok(sourceLookupTool.lookupIndex.src_1);
  const contextLookupTool = taskExecution.executionRequest.toolsets.readonly.find((item) => item.name === "read_context_by_id");
  assert.equal(contextLookupTool.lookupKey, "contextId");
  assert.ok(contextLookupTool.lookupIndex.ctx_1);
  const chunkLookupTool = taskExecution.executionRequest.toolsets.readonly.find((item) => item.name === "read_chunk_by_id");
  assert.equal(chunkLookupTool.lookupKey, "chunkId");
  assert.ok(chunkLookupTool.lookupIndex.chk_1);
  const queueLookupTool = taskExecution.executionRequest.toolsets.readonly.find((item) => item.name === "read_queue_item_by_id");
  assert.equal(queueLookupTool.lookupKey, "queueItemId");
  assert.ok(queueLookupTool.lookupIndex.queue_1);
  const decisionLookupTool = taskExecution.executionRequest.toolsets.readonly.find((item) => item.name === "read_decision_by_id");
  assert.equal(decisionLookupTool.lookupKey, "decisionId");
  assert.ok(decisionLookupTool.lookupIndex.decision_1);
  const changeLookupTool = taskExecution.executionRequest.toolsets.readonly.find((item) => item.name === "read_change_by_id");
  assert.equal(changeLookupTool.lookupKey, "changeId");
  assert.ok(changeLookupTool.lookupIndex.change_1);
});

test("pack_synthesize 会把治理门状态编进上下文并对齐最终输出", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_synthesize",
    businessGoal: "建立可审查的通用业务包候选",
    knowledgeBase: {
      governanceQueue: {
        evidenceGapCount: 12,
        conflictCount: 7,
        boundaryQuestionCount: 5
      }
    },
    evidenceWriteback: {
      evidenceWriteback: {
        candidateTaskQueueSummary: {
          evidenceGapItemCount: 12,
          conflictItemCount: 7,
          boundaryItemCount: 5
        }
      }
    },
    evidenceResolution: {
      resolution_summary: "已完成第一轮补证据",
      unresolved_gaps: Array.from({ length: 12 }, (_, index) => ({ gap_id: `gap_${index}` }))
    },
    conflictReview: {
      conflict_summary: "仍有冲突待裁决",
      confirmed_conflicts: Array.from({ length: 3 }, (_, index) => ({ conflict_id: `conflict_${index}` })),
      boundary_conflicts: Array.from({ length: 2 }, (_, index) => ({ conflict_id: `boundary_${index}` })),
      human_decisions_required: [{ decisionId: "human_1" }]
    },
    assetBundleCandidate: {
      bundleSummary: {
        pendingGovernanceGateCount: 2,
        unboundBindingCount: 0,
        finalSynthesisReadiness: {
          unresolvedEvidenceCount: 12,
          confirmedConflictCount: 3,
          boundaryConflictCount: 2,
          humanDecisionCount: 1,
          pendingGovernanceGateCount: 2
        }
      },
      assetBundleCandidate: {
        reviewChecklist: {
          governanceGates: [
            { gateId: "gate_evidence_review", label: "证据复核", status: "satisfied" },
            { gateId: "gate_boundary_review", label: "边界复核", status: "satisfied" }
          ]
        }
      }
    }
  });

  assert.match(taskExecution.executionRequest.prompt.message, /governanceReview/u);
  assert.match(taskExecution.requestSummary.readonlyToolNames.join(","), /read_governance_review/u);

  const executionResult = buildAgentTaskExecutionResult({
    taskExecution,
    adapterRunResult: {
      finalResponseText: JSON.stringify({
        pack_summary: "候选包草案",
        pack_scope: {},
        rule_sets: {},
        tool_bindings: {},
        workflow_outline: [],
        approval_gates: [
          { gate_id: "gate_boundary_review", label: "边界复核", status: "satisfied" }
        ],
        unresolved_items: [],
        next_actions: []
      }),
      finalResponseJson: {
        pack_summary: "候选包草案",
        pack_scope: {},
        rule_sets: {},
        tool_bindings: {},
        workflow_outline: [],
        approval_gates: [
          { gate_id: "gate_boundary_review", label: "边界复核", status: "satisfied" }
        ],
        unresolved_items: [],
        next_actions: []
      }
    }
  });

  const boundaryGate = executionResult.finalResponseJson.approval_gates.find((item) => item.gate_id === "gate_boundary_review");
  const evidenceGate = executionResult.finalResponseJson.approval_gates.find((item) => item.gate_id === "gate_evidence_review");
  assert.equal(boundaryGate.status, "pending");
  assert.equal(evidenceGate.status, "pending");
  assert.ok(
    executionResult.finalResponseJson.unresolved_items.some((item) => item.type === "boundary_undefined" && item.count === 5)
  );
  assert.ok(
    executionResult.finalResponseJson.unresolved_items.some((item) => item.type === "evidence_gap" && item.count === 12)
  );
});

test("core kernel 会在提示上下文里压缩详细列表并保留只读工具索引入口", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_resolve",
    businessGoal: "继续补证据",
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "tenant_1",
        projectId: "project_1"
      }
    },
    registryRoot: "/tmp/registry",
    outputDir: "/tmp/output",
    orchestration: {
      shouldNotAppear: true
    },
    agentTaskWindow: {
      stageId: "evidence_resolve",
      roundIndex: 1,
      roundCount: 3,
      batchItems: [
        {
          queueItemId: "queue_1",
          candidateId: "cand_1",
          statement: "statement_1"
        }
      ]
    },
    buildStrategy: {
      candidateDecisions: [
        {
          decisionId: "decision_1",
          candidateId: "cand_1",
          reviewLane: "evidence",
          policyContextRefs: [{ contextId: "ctx_1" }]
        }
      ]
    },
    packPatch: {
      candidateChanges: [
        {
          changeId: "change_1",
          candidateId: "cand_1",
          targetPackArea: "rules",
          policyContextRefs: [{ contextId: "ctx_1" }]
        }
      ]
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      sourceDocuments: [
        {
          sourceId: "src_1",
          sourceType: "markdown",
          authorityLevel: "A",
          title: "边界手册"
        }
      ],
      knowledgeChunks: [
        {
          chunkId: "chk_1",
          sourceId: "src_1",
          title: "边界条目"
        }
      ],
      pdeTasks: {
        policyContextInput: [
          {
            contextId: "ctx_1",
            categoryId: "boundary",
            label: "不要越过人工审查",
            knowledgeTier: "tier_1",
            intendedOutputs: ["evidence_resolution"],
            evidenceRefs: [{ chunkId: "chk_1", sourceId: "src_1" }]
          }
        ]
      }
    },
    evidenceWriteback: {
      evidenceWriteback: {
        candidateTaskQueueSummary: {
          totalItemCount: 4
        },
        candidateTaskQueue: [
          { queueItemId: "queue_1", candidateId: "cand_1", statement: "statement_1" },
          { queueItemId: "queue_2", candidateId: "cand_2", statement: "statement_2" },
          { queueItemId: "queue_3", candidateId: "cand_3", statement: "statement_3" },
          { queueItemId: "queue_4", candidateId: "cand_4", statement: "statement_4" }
        ]
      }
    }
  });

  assert.match(taskExecution.executionRequest.prompt.message, /availableReadonlyTools/u);
  assert.match(taskExecution.executionRequest.prompt.message, /read_candidate_by_id/u);
  assert.match(taskExecution.executionRequest.prompt.message, /read_queue_item_by_id/u);
  assert.match(taskExecution.executionRequest.prompt.message, /read_evidence_writeback_stage/u);
  assert.match(taskExecution.executionRequest.prompt.message, /read_knowledge_base_stage/u);
  assert.match(taskExecution.executionRequest.prompt.message, /queue_1/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /queue_2/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /queue_3/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /queue_4/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /"outputDir": "\/tmp\/output"/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /"registryRoot": "\/tmp\/registry"/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /shouldNotAppear/u);
});

test("Hermes adapter 会把执行请求里的 timeoutMs 透传给客户端", async () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_review",
    businessGoal: "评审当前通用 pack",
    sourceCandidatePool: {
      candidateSummary: {
        totalCandidates: 2
      }
    }
  });
  taskExecution.executionRequest.timeoutMs = 234000;

  let receivedOptions = null;
  const adapter = createHermesAgentHarnessAdapter({
    client: {
      async run(_payload, options) {
        receivedOptions = options;
        return {
          model: "doubao-seed-2.0-pro",
          finalResponse: JSON.stringify({
            verdict: "needs_review",
            critical_findings: ["finding_a"],
            open_questions: [],
            suggested_changes: [],
            release_risks: ["risk_a"]
          })
        };
      }
    }
  });

  await adapter.runTask(taskExecution);
  assert.deepEqual(receivedOptions, { timeoutMs: 234000 });
});

test("core kernel 可以识别包在 markdown 代码块里的 JSON 输出", async () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_review",
    businessGoal: "评审当前通用 pack",
    sourceCandidatePool: {
      candidateSummary: {
        totalCandidates: 2
      }
    }
  });

  const adapter = createHermesAgentHarnessAdapter({
    client: {
      async run() {
        return {
          model: "doubao-seed-2.0-pro",
          finalResponse: "```json\n{\"verdict\":\"needs_review\",\"critical_findings\":[\"finding_a\"],\"open_questions\":[],\"suggested_changes\":[],\"release_risks\":[\"risk_a\"]}\n```"
        };
      }
    }
  });

  const executionResult = await adapter.runTask(taskExecution);
  assert.equal(executionResult.finalResponseJson.verdict, "needs_review");
  assert.deepEqual(executionResult.finalResponseJson.release_risks, ["risk_a"]);
});

test("Hermes adapter 支持按任务类型注入默认模型绑定", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_resolve",
    businessGoal: "为企业 pack 补证据",
    knowledgeBase: {
      schemaVersion: "tad_os_dkb_business_knowledge_base_v1",
      knowledgeScope: {
        tenantId: "zhuoyi",
        projectId: "generic_project",
        domainId: "generic_domain",
        collectionId: "generic_collection",
        sourceSetId: "generic_source_set"
      }
    },
    evidenceWriteback: {
      schemaVersion: "tad_os_dkb_evidence_writeback_v1",
      knowledgeScope: {
        tenantId: "zhuoyi"
      }
    }
  });

  const scopedConfig = buildTaskScopedHermesModelConfig(taskExecution.executionRequest, {
    TAD_OS_HERMES_EVIDENCE_RESOLVE_MODEL: "doubao-seed-2.0-pro",
    TAD_OS_HERMES_EVIDENCE_RESOLVE_THINKING_TYPE: "enabled",
    TAD_OS_HERMES_EVIDENCE_RESOLVE_PROVIDER_KIND: "openai-compatible",
    TAD_OS_HERMES_EVIDENCE_RESOLVE_PROVIDER_BASE_URL: "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions",
    TAD_OS_HERMES_EVIDENCE_RESOLVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY"
  });

  assert.deepEqual(scopedConfig, {
    provider_kind: "openai-compatible",
    provider_base_url: "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions",
    provider_api_key_env_name: "ARK_API_KEY",
    model: "doubao-seed-2.0-pro",
    thinking_type: "enabled"
  });

  const hermesRequest = buildHermesAdapterRequest(taskExecution.executionRequest, {
    env: {
      TAD_OS_HERMES_EVIDENCE_RESOLVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_HERMES_EVIDENCE_RESOLVE_THINKING_TYPE: "enabled",
      TAD_OS_HERMES_EVIDENCE_RESOLVE_PROVIDER_KIND: "openai-compatible",
      TAD_OS_HERMES_EVIDENCE_RESOLVE_PROVIDER_BASE_URL: "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions",
      TAD_OS_HERMES_EVIDENCE_RESOLVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY"
    }
  });

  assert.deepEqual(hermesRequest.model_config, {
    provider_kind: "openai-compatible",
    provider_base_url: "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions",
    provider_api_key_env_name: "ARK_API_KEY",
    model: "doubao-seed-2.0-pro",
    thinking_type: "enabled"
  });
});

test("Hermes adapter 显式 llmBinding 会覆盖任务级默认模型绑定", () => {
  const hermesRequest = buildHermesAdapterRequest({
    roleProfile: "evidence_resolve",
    prompt: {
      message: "test"
    },
    modelConfig: {
      model: "custom-model",
      thinkingType: "disabled"
    }
  }, {
    env: {
      TAD_OS_HERMES_EVIDENCE_RESOLVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_HERMES_EVIDENCE_RESOLVE_THINKING_TYPE: "enabled",
      TAD_OS_HERMES_EVIDENCE_RESOLVE_PROVIDER_KIND: "openai-compatible"
    }
  });

  assert.deepEqual(hermesRequest.model_config, {
    provider_kind: "openai-compatible",
    model: "custom-model",
    thinking_type: "disabled"
  });
});

test("core kernel 支持统一模型策略并按任务角色解析生效配置", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "cross_review",
    businessGoal: "对通用 pack 做最终交叉复审",
    semanticGrading: {
      gradingSummary: { totalCandidates: 3 }
    },
    evidenceResolution: {
      resolution_summary: "已补证据"
    },
    conflictReview: {
      conflict_summary: "已审冲突"
    },
    packSynthesis: {
      pack_summary: "已综合建包"
    },
    llmStrategy: {
      defaultBinding: {
        providerKind: "openai-compatible",
        model: "doubao-seed-2.0-pro",
        thinkingType: "enabled"
      },
      taskBindings: {
        cross_review: {
          model: "doubao-seed-2.0-thinking-review",
          thinkingType: "disabled"
        }
      }
    }
  });

  assert.deepEqual(taskExecution.executionRequest.modelConfig, {
    providerKind: "openai-compatible",
    model: "doubao-seed-2.0-thinking-review",
    thinkingType: "disabled"
  });
  assert.deepEqual(taskExecution.requestSummary.llmBinding, {
    providerKind: "openai-compatible",
    model: "doubao-seed-2.0-thinking-review",
    thinkingType: "disabled"
  });
  assert.deepEqual(taskExecution.requestSummary.llmBindingAppliedScopes, [
    "default",
    "task:cross_review"
  ]);
  assert.equal(taskExecution.requestSummary.llmStrategy.matchedTaskBindingKey, "cross_review");
  assert.equal(taskExecution.executionRequest.modelStrategy.taskBindings.cross_review.model, "doubao-seed-2.0-thinking-review");
});

test("core kernel 会把环境里的任务级模型绑定并入统一模型策略", () => {
  const originalConflictReviewModel = process.env.TAD_OS_HERMES_CONFLICT_REVIEW_MODEL;
  const originalCrossReviewModel = process.env.TAD_OS_HERMES_CROSS_REVIEW_MODEL;

  process.env.TAD_OS_HERMES_CONFLICT_REVIEW_MODEL = "deepseek-v4-pro-260425";
  process.env.TAD_OS_HERMES_CROSS_REVIEW_MODEL = "deepseek-v4-pro-260425";

  try {
    const taskExecution = buildWorkbenchTaskExecution({
      taskType: "conflict_review",
      businessGoal: "对通用 pack 做冲突复核",
      semanticGrading: {
        gradingSummary: { totalCandidates: 3 }
      },
      evidenceWriteback: {
        evidenceSummary: "存在待核查冲突"
      },
      evidenceResolution: {
        resolution_summary: "已完成证据推进"
      },
      llmBinding: {
        providerKind: "openai-compatible",
        model: "doubao-seed-2.0-pro",
        thinkingType: "enabled"
      }
    });

    assert.deepEqual(taskExecution.executionRequest.modelConfig, {
      providerKind: "openai-compatible",
      model: "deepseek-v4-pro-260425",
      thinkingType: "enabled"
    });
    assert.deepEqual(taskExecution.requestSummary.llmBindingAppliedScopes, [
      "default",
      "task:conflict_review"
    ]);
    assert.equal(taskExecution.requestSummary.llmStrategy.matchedTaskBindingKey, "conflict_review");
    assert.equal(taskExecution.executionRequest.modelStrategy.taskBindings.conflict_review.model, "deepseek-v4-pro-260425");
    assert.equal(taskExecution.executionRequest.modelStrategy.taskBindings.cross_review.model, "deepseek-v4-pro-260425");
  } finally {
    if (originalConflictReviewModel === undefined) {
      delete process.env.TAD_OS_HERMES_CONFLICT_REVIEW_MODEL;
    } else {
      process.env.TAD_OS_HERMES_CONFLICT_REVIEW_MODEL = originalConflictReviewModel;
    }
    if (originalCrossReviewModel === undefined) {
      delete process.env.TAD_OS_HERMES_CROSS_REVIEW_MODEL;
    } else {
      process.env.TAD_OS_HERMES_CROSS_REVIEW_MODEL = originalCrossReviewModel;
    }
  }
});

test("core kernel 会把执行器返回归一成统一执行结果合同", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_bootstrap",
    businessGoal: "建立通用企业可信 pack"
  });
  const executionResult = buildAgentTaskExecutionResult({
    taskExecution,
    adapterRunResult: {
      adapterKind: "hermes",
      adapterRequest: {
        profile: "pack_bootstrap"
      },
      adapterResponse: {
        model: "doubao-seed-2.0-pro",
        finalResponse: JSON.stringify({
          business_summary: "done",
          pack_scope: ["scope_a"],
          candidate_entities: ["entity_a"],
          candidate_tools: ["tool_a"],
          workflow_outline: ["step_a"],
          approval_gates: ["gate_a"],
          major_risks: ["risk_a"],
          next_actions: ["action_a"]
        })
      },
      finalResponseText: JSON.stringify({
        business_summary: "done",
        pack_scope: ["scope_a"],
        candidate_entities: ["entity_a"],
        candidate_tools: ["tool_a"],
        workflow_outline: ["step_a"],
        approval_gates: ["gate_a"],
        major_risks: ["risk_a"],
        next_actions: ["action_a"]
      }),
      finalResponseJson: {
        business_summary: "done",
        pack_scope: ["scope_a"],
        candidate_entities: ["entity_a"],
        candidate_tools: ["tool_a"],
        workflow_outline: ["step_a"],
        approval_gates: ["gate_a"],
        major_risks: ["risk_a"],
        next_actions: ["action_a"]
      }
    }
  });

  assert.equal(executionResult.schemaVersion, "tad_os_agent_task_execution_result_v1");
  assert.equal(executionResult.adapterKind, "hermes");
  assert.equal(executionResult.taskType, "pack_bootstrap");
  assert.equal(executionResult.roleProfile, "pack_bootstrap");
  assert.equal(executionResult.responseMeta.model, "doubao-seed-2.0-pro");
  assert.equal(executionResult.responseMeta.outputTopLevelFieldCount, 8);
  assert.deepEqual(executionResult.finalResponseJson.business_summary, "done");
  assert.equal(executionResult.governance.outputValidation.accepted, true);
  assert.equal(executionResult.governance.trustDecision, "accepted");
  assert.equal(executionResult.governanceFeedback.trustDecision, "accepted");
  assert.equal(executionResult.trustControlContract.schemaVersion, "tad_os_agent_trust_control_contract_v1");
  assert.equal(executionResult.trustControlContract.humanReviewControl.requiresHumanReview, true);
  assert.match(executionResult.governanceFeedback.nextAgentDirective, /继续在当前上下文内推进/u);
  assert.ok(Array.isArray(executionResult.governanceFeedback.evidenceBacklinks));
  assert.ok(Array.isArray(executionResult.governanceFeedback.priorityQueue));
});

test("core kernel 会拒绝不符合输出合同的模型结果", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_bootstrap",
    businessGoal: "建立通用企业可信 pack"
  });
  const executionResult = buildAgentTaskExecutionResult({
    taskExecution,
    adapterRunResult: {
      adapterKind: "hermes",
      adapterRequest: {
        profile: "pack_bootstrap"
      },
      adapterResponse: {
        model: "doubao-seed-2.0-pro",
        finalResponse: "{\"business_summary\":\"done\",\"extra_field\":\"bad\"}"
      },
      finalResponseText: "{\"business_summary\":\"done\",\"extra_field\":\"bad\"}",
      finalResponseJson: {
        business_summary: "done",
        extra_field: "bad"
      }
    }
  });

  assert.equal(executionResult.ok, false);
  assert.equal(executionResult.governance.outputValidation.accepted, false);
  assert.deepEqual(executionResult.governance.outputValidation.extraTopLevelFields, ["extra_field"]);
  assert.equal(executionResult.governanceFeedback.trustDecision, "rejected");
  assert.ok(executionResult.governanceFeedback.blockingIssues.includes("越界字段：extra_field"));
  assert.ok(executionResult.governanceFeedback.blockingIssues.includes("缺少字段：pack_scope"));
  assert.throws(
    () => assertTrustedModelOutput(executionResult),
    /agent_output_rejected:output_contract_violation/u
  );
});

test("Hermes adapter 会直接暴露上游模型调用失败原因", async () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_collect",
    businessGoal: "为企业 pack 补证据",
    semanticGrading: {
      gradingSummary: {
        totalCandidates: 2
      }
    },
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "zhuoyi"
      }
    }
  });

  const adapter = createHermesAgentHarnessAdapter({
    client: {
      async run() {
        return {
          model: "doubao-seed-2.0-pro",
          finalResponse: "{'failed': true}",
          rawResult: {
            failed: true,
            error: "Error code: 404 - invalid model"
          }
        };
      }
    }
  });

  await assert.rejects(
    () => adapter.runTask(taskExecution),
    /hermes_agent_failed:Error code: 404 - invalid model/u
  );
});

test("core kernel 会把治理反馈注入下一轮 agent 判断上下文", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_review",
    businessGoal: "评审当前通用 pack",
    sourceCandidatePool: {
      candidateSummary: {
        totalCandidates: 2
      }
    },
    governanceFeedback: [
      {
        taskType: "pack_bootstrap",
        roleProfile: "pack_bootstrap",
        trustDecision: "rejected",
        feedbackSummary: "上轮输出越界",
        blockingIssues: ["越界字段：extra_field"],
        unresolvedSignals: ["仍有证据缺口"],
        carryForwardActions: ["删除越界字段"],
        nextAgentDirective: "先修正字段合同，再继续判断。"
      }
    ]
  });

  assert.match(taskExecution.executionRequest.prompt.message, /\[GOVERNANCE_FEEDBACK_JSON\]/u);
  assert.match(taskExecution.executionRequest.prompt.message, /上轮输出越界/u);
  assert.match(taskExecution.executionRequest.prompt.message, /先修正字段合同/u);
});

test("core kernel 在证据推进提示正文里只保留治理反馈摘要而不塞回指大对象", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_resolve",
    businessGoal: "为企业规则补证据",
    knowledgeBase: {
      schemaVersion: "tad_os_dkb_business_knowledge_base_v1",
      knowledgeScope: {
        tenantId: "tenant_a"
      }
    },
    evidenceWriteback: {
      evidenceWriteback: {
        candidateTaskQueueSummary: {
          totalItemCount: 12
        }
      }
    },
    governanceFeedback: [
      {
        taskType: "pack_bootstrap",
        trustDecision: "accepted",
        feedbackSummary: "更早的一轮，后续提示里不需要继续展开。"
      },
      {
        taskType: "pack_review",
        trustDecision: "accepted",
        feedbackSummary: "中间这一轮会被保留下来。"
      },
      {
        taskType: "evidence_collect",
        roleProfile: "evidence_collect",
        trustDecision: "accepted",
        feedbackSummary: "上轮已识别一批证据缺口。",
        unresolvedSignals: [
          "仍有 12 条待补证据",
          "仍有 4 条边界待澄清"
        ],
        carryForwardActions: [
          {
            actionId: "action_1",
            priority: "P1",
            content: "继续联网核查公开来源",
            output: "证据映射表"
          }
        ],
        evidenceBacklinks: Array.from({ length: 10 }, (_, index) => ({
          candidateId: `cand_${index + 1}`,
          sourceId: `src_${index + 1}`
        })),
        priorityQueue: Array.from({ length: 8 }, (_, index) => ({
          candidateId: `cand_p_${index + 1}`
        })),
        nextAgentDirective: "继续推进当前批次。"
      }
    ]
  });

  assert.match(taskExecution.executionRequest.prompt.message, /\[GOVERNANCE_FEEDBACK_JSON\]/u);
  assert.match(taskExecution.executionRequest.prompt.message, /上轮已识别一批证据缺口/u);
  assert.match(taskExecution.executionRequest.prompt.message, /中间这一轮会被保留下来/u);
  assert.match(taskExecution.executionRequest.prompt.message, /evidenceBacklinkCount/u);
  assert.match(taskExecution.executionRequest.prompt.message, /priorityQueueCount/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /更早的一轮，后续提示里不需要继续展开/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /"evidenceBacklinks": \[/u);
  assert.doesNotMatch(taskExecution.executionRequest.prompt.message, /"priorityQueue": \[/u);
});

test("core kernel 会把补充执行要求直接写进主提示", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_resolve",
    businessGoal: "为企业规则补证据",
    extraInstructions: "当前阶段被选中的原因：仍有证据缺口，需要继续联网核查。",
    knowledgeBase: {
      schemaVersion: "tad_os_dkb_business_knowledge_base_v1",
      knowledgeScope: {
        tenantId: "tenant_a",
        projectId: "project_a",
        domainId: "domain_a",
        collectionId: "collection_a",
        sourceSetId: "source_set_a"
      }
    },
    evidenceWriteback: {
      schemaVersion: "tad_os_dkb_evidence_writeback_v1",
      knowledgeScope: {
        tenantId: "tenant_a"
      }
    }
  });

  assert.match(taskExecution.executionRequest.prompt.message, /\[TASK_PACKET\]/u);
  assert.match(
    taskExecution.executionRequest.prompt.message,
    /"extraInstructions": "当前阶段被选中的原因：仍有证据缺口，需要继续联网核查。"/u
  );
  assert.equal(taskExecution.executionRequest.prompt.appendix, undefined);
});

test("core kernel 会把 evidence_collect 收敛成任务整理提示而不是提前联网执行", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_collect",
    businessGoal: "为企业资料建立补证据任务清单",
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      sourceDocuments: Array.from({ length: 6 }, (_, index) => ({
        sourceId: `src_${index + 1}`,
        title: `资料 ${index + 1}`
      })),
      knowledgeChunks: Array.from({ length: 6 }, (_, index) => ({
        chunkId: `chk_${index + 1}`,
        sourceId: `src_${index + 1}`,
        title: `知识切片 ${index + 1}`
      })),
      pdeTasks: {
        policyContextInput: Array.from({ length: 6 }, (_, index) => ({
          contextId: `ctx_${index + 1}`,
          label: `上下文 ${index + 1}`
        }))
      }
    },
    semanticGrading: {
      gradingSummary: {
        totalCandidates: 176,
        reviewLaneDistribution: {
          needs_evidence: 59,
          conflict_review: 117
        }
      },
      trustSnapshot: {
        trustState: "needs_evidence",
        openRisks: ["仍有 176 条候选缺少充分证据。"]
      }
    },
    buildStrategy: {
      strategySummary: {
        totalReviewedCandidates: 176,
        deferredReviewCount: 176
      },
      compilationStrategy: {
        deferredReviewQueueCount: 176
      },
      trustSnapshot: {
        trustState: "candidate_only"
      }
    },
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "tenant_a",
        projectId: "project_a"
      },
      knowledgeCollectionsSummary: {
        facts: 89,
        rules: 4,
        actionObligations: 80,
        constraints: 3
      },
      governanceQueue: {
        evidenceGapCount: 176,
        conflictCount: 117,
        boundaryQuestionCount: 36
      },
      sourceCatalog: {
        sourceDocumentCount: 6
      },
      nextActions: [
        {
          actionId: "fill_evidence_gaps",
          title: "补充证据"
        }
      ],
      trustSnapshot: {
        trustState: "needs_evidence",
        trustedSignals: ["资料范围隔离已通过当前批次校验。"],
        openRisks: ["仍有 176 条候选缺少充分证据。"],
        canProceed: false
      }
    },
    governanceFeedback: [
      {
        taskType: "pack_review",
        trustDecision: "accepted",
        feedbackSummary: "继续缩小补证范围。"
      }
    ],
    externalResearch: {
      provider: "searxng",
      itemCount: 8,
      findingCount: 16
    }
  });

  const message = taskExecution.executionRequest.prompt.message;
  const readonlyToolNames = taskExecution.executionRequest.toolsets.readonly.map((item) => item.name);
  assert.deepEqual(readonlyToolNames, [
    "read_workbench_intent",
    "read_trust_context",
    "read_source_by_id",
    "read_chunk_by_id",
    "read_semantic_stage",
    "read_strategy_stage",
    "read_knowledge_base_stage"
  ]);
  assert.equal(taskExecution.executionRequest.toolsets.enabled, undefined);
  assert.deepEqual(taskExecution.executionRequest.toolsets.disabled, ["browser"]);
  assert.doesNotMatch(message, /"pdeInputContract":/u);
  assert.doesNotMatch(message, /"policyContext":/u);
  assert.doesNotMatch(message, /"governanceReview":/u);
  assert.doesNotMatch(message, /"externalResearch":/u);
});

test("core kernel 会为 evidence_resolve 把大上下文收缩成当前轮摘要", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_resolve",
    businessGoal: "为企业规则补证据",
    extraInstructions: "当前阶段被选中的原因：仍有证据缺口，需要继续联网核查。",
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      sourceDocuments: Array.from({ length: 6 }, (_, index) => ({
        sourceId: `src_${index + 1}`,
        title: `资料 ${index + 1}`
      })),
      knowledgeChunks: Array.from({ length: 6 }, (_, index) => ({
        chunkId: `chk_${index + 1}`,
        sourceId: `src_${index + 1}`,
        title: `知识切片 ${index + 1}`
      })),
      pdeTasks: {
        policyContextInput: Array.from({ length: 6 }, (_, index) => ({
          contextId: `ctx_${index + 1}`,
          label: `上下文 ${index + 1}`
        }))
      }
    },
    buildStrategy: {
      strategySummary: {
        totalReviewedCandidates: 32
      },
      candidateDecisions: Array.from({ length: 8 }, (_, index) => ({
        decisionId: `decision_${index + 1}`,
        candidateId: `cand_${index + 1}`
      }))
    },
    semanticGrading: {
      gradingSummary: {
        totalCandidates: 64
      },
      evidenceGaps: Array.from({ length: 8 }, (_, index) => ({
        gapId: `gap_${index + 1}`,
        candidateId: `cand_gap_${index + 1}`
      }))
    },
    knowledgeBase: {
      schemaVersion: "tad_os_dkb_business_knowledge_base_v1",
      knowledgeScope: {
        tenantId: "tenant_a",
        projectId: "project_a"
      },
      nextActions: [
        { actionId: "kb_1", title: "补充证据" }
      ]
    },
    evidenceWriteback: {
      evidenceWriteback: {
        writebackSummary: {
          candidateTaskQueueCount: 220
        },
        candidateTaskQueueSummary: {
          totalItemCount: 220,
          evidenceGapItemCount: 120
        },
        sourceEvidenceTask: {
          evidenceSummary: "这里是一段很长的证据摘要，用来验证提示正文是否只保留必要摘要。".repeat(6),
          recommendedSources: Array.from({ length: 6 }, (_, index) => ({
            label: `来源 ${index + 1}`,
            priority: "P1",
            sourceType: "official_policy"
          })),
          verificationSteps: Array.from({ length: 6 }, (_, index) => ({
            label: `核查步骤 ${index + 1}`,
            priority: "P1"
          })),
          dkbWritebackPlan: Array.from({ length: 6 }, (_, index) => ({
            label: `回写计划 ${index + 1}`
          }))
        },
        candidateTaskQueue: Array.from({ length: 24 }, (_, index) => ({
          queueItemId: `evq_${index + 1}`,
          queueKind: "evidence_gap_resolution",
          candidateId: `cand_${index + 1}`,
          sourceId: `src_${index + 1}`,
          chunkId: `chk_${index + 1}`,
          statement: `待补证据条目 ${index + 1}`,
          reason: `原因 ${index + 1}`,
          queryHints: [`查询 ${index + 1}`]
        }))
      }
    },
    governanceFeedback: [
      {
        taskType: "evidence_collect",
        trustDecision: "accepted",
        feedbackSummary: "继续推进"
      }
    ]
  });

  const message = taskExecution.executionRequest.prompt.message;
  assert.match(message, /\[GOVERNANCE_FEEDBACK_JSON\]/u);
  assert.match(message, /"candidateTaskQueueSummary"/u);
  assert.doesNotMatch(message, /"pdeInputContract":/u);
  assert.doesNotMatch(message, /"policyContext":/u);
  assert.doesNotMatch(message, /"governanceReview":/u);
  assert.doesNotMatch(message, /"agentTaskBus":/u);
  assert.doesNotMatch(message, /\[WORKBENCH_CONTEXT_JSON\][\s\S]*"governanceFeedback": \[/u);
  assert.doesNotMatch(message, /"queryHints": \[/u);
  assert.doesNotMatch(message, /"expectedEvidence": \[/u);
  assert.doesNotMatch(message, /"sampleWritebackItems": \[/u);
  assert.doesNotMatch(message, /"queryHints": \[/u);
  assert.equal((message.match(/"queueItemId": "evq_/gu) || []).length, 1);
  assert.doesNotMatch(message, /"reason":/u);
});

test("core kernel 会在 evidence_resolve 第二轮后把外部检索摘要压成纯计数", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "evidence_resolve",
    businessGoal: "继续补证据",
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "tenant_1",
        projectId: "project_1"
      }
    },
    evidenceWriteback: {
      evidenceWriteback: {
        writebackSummary: {
          candidateTaskQueueCount: 12,
          externalResearchRoundCount: 2,
          externalResearchQueryCount: 4,
          externalResearchFindingCount: 9,
          externalResearchHighAuthorityFindingCount: 3
        },
        candidateTaskQueueSummary: {
          totalItemCount: 12,
          evidenceGapItemCount: 12,
          publicResearchItemCount: 12,
          researchedItemCount: 8
        },
        externalResearchWriteback: {
          provider: "searxng",
          roundCount: 2,
          itemCount: 3,
          queryCount: 4,
          findingCount: 9,
          highAuthorityFindingCount: 3,
          topDomains: [
            { domain: "gov.cn", count: 4 },
            { domain: "example.com", count: 2 }
          ],
          recentItems: [
            {
              queueItemId: "evq_1",
              candidateId: "cand_recent_1",
              queryCount: 2,
              findingCount: 4,
              topAuthorityLevel: "A",
              findings: [
                {
                  title: "某官网公告",
                  link: "https://www.gov.cn/example",
                  authorityLevel: "A"
                }
              ]
            }
          ]
        },
        candidateTaskQueue: [
          {
            queueItemId: "evq_1",
            queueKind: "evidence_gap_resolution",
            candidateId: "cand_1",
            priority: "P1",
            acquisitionMode: "public_web_first",
            statement: "继续核查企业公开制度"
          }
        ]
      }
    },
    agentTaskWindow: {
      stageId: "evidence_resolve",
      roundIndex: 2,
      roundCount: 4,
      batchSize: 3,
      dominantRoleHint: "web_evidence_researcher",
      queueSummary: {
        totalItemCount: 12,
        remainingItemCount: 9
      },
      batchItems: [
        {
          queueItemId: "evq_1",
          queueKind: "evidence_gap_resolution",
          candidateId: "cand_1",
          priority: "P1",
          acquisitionMode: "public_web_first",
          statement: "继续核查企业公开制度"
        }
      ]
    }
  });

  const message = taskExecution.executionRequest.prompt.message;
  assert.match(message, /"provider": "searxng"/u);
  assert.match(message, /"roundCount": 2/u);
  assert.match(message, /"queryCount": 4/u);
  assert.match(message, /"findingCount": 9/u);
  assert.match(message, /"highAuthorityFindingCount": 3/u);
  assert.doesNotMatch(message, /\[WORKBENCH_CONTEXT_JSON\][\s\S]*"governanceFeedback": \[/u);
  assert.doesNotMatch(message, /"recentItems": \[/u);
  assert.doesNotMatch(message, /"candidateId": "cand_recent_1"/u);
  assert.equal((message.match(/"domain": /gu) || []).length, 1);
});

test("core kernel 会把 conflict_review 提示压成裁决必需上下文而不是重复塞整段历史", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "conflict_review",
    businessGoal: "围绕当前资料完成冲突裁决",
    semanticGrading: {
      semanticGrading: {
        trustSnapshot: {
          trustState: "needs_conflict_review",
          trustedSignals: ["已识别冲突候选。"],
          openRisks: ["仍有边界分歧。"],
          canProceed: false
        }
      },
      gradingSummary: { totalCandidates: 18 }
    },
    knowledgeBase: {
      knowledgeScope: {
        tenantId: "tenant_1",
        projectId: "project_1"
      },
      knowledgeCollectionsSummary: {
        facts: 20,
        rules: 12
      },
      governanceQueue: {
        conflictCount: 18,
        boundaryQuestionCount: 7
      },
      sourceCatalog: Array.from({ length: 10 }, (_, index) => ({
        sourceId: `src_${index + 1}`,
        title: `来源 ${index + 1}`
      })),
      trustSnapshot: {
        trustState: "needs_evidence",
        trustedSignals: ["知识库已整理。"],
        openRisks: ["仍需冲突审查。"],
        canProceed: false
      }
    },
    evidenceWriteback: {
      evidenceWriteback: {
        candidateTaskQueueSummary: {
          totalItemCount: 18,
          conflictItemCount: 18,
          publicResearchItemCount: 15,
          internalMaterialItemCount: 3,
          humanOnlyItemCount: 2
        },
        candidateTaskQueue: Array.from({ length: 6 }, (_, index) => ({
          queueItemId: `confq_${index + 1}`,
          queueKind: "conflict_review",
          candidateId: `cand_${index + 1}`,
          statement: `冲突项 ${index + 1}`,
          reason: `冲突原因 ${index + 1}`,
          queryHints: [`查询 ${index + 1}`]
        })),
        sourceEvidenceTask: {
          evidenceSummary: "需要结合公开来源与内部材料继续裁决。",
          recommendedSources: [
            { label: "教育部门官网", priority: "P1", sourceType: "official_site" }
          ]
        }
      }
    },
    evidenceResolution: {
      resolution_summary: "已完成补证据，整理出待裁决冲突。",
      verified_findings: Array.from({ length: 6 }, (_, index) => ({
        finding_id: `finding_${index + 1}`,
        candidate_id: `cand_v_${index + 1}`,
        summary: `已验证结论 ${index + 1}`
      })),
      unresolved_gaps: Array.from({ length: 6 }, (_, index) => ({
        gap_id: `gap_${index + 1}`,
        candidate_id: `cand_g_${index + 1}`,
        reason: `未解决缺口 ${index + 1}`
      })),
      conflict_inputs: Array.from({ length: 6 }, (_, index) => ({
        conflict_id: `conflict_${index + 1}`,
        candidate_ids: [`cand_${index + 1}`, `cand_alt_${index + 1}`],
        summary: `冲突摘要 ${index + 1}`
      }))
    },
    governanceFeedback: [
      {
        taskType: "evidence_resolve",
        trustDecision: "accepted",
        feedbackSummary: "上一轮已整理 6 个待裁决冲突。",
        unresolvedSignals: ["仍有边界待澄清"],
        carryForwardActions: [
          {
            actionId: "action_conflict_1",
            priority: "P1",
            content: "优先裁决高优先级冲突"
          }
        ]
      }
    ],
    agentTaskWindow: {
      stageId: "conflict_review",
      roundIndex: 2,
      roundCount: 5,
      batchSize: 6,
      dominantRoleHint: "conflict_arbiter",
      queueSummary: {
        totalItemCount: 18,
        remainingItemCount: 12,
        publicResearchItemCount: 15,
        internalMaterialItemCount: 3,
        roleDistribution: {
          conflict_arbiter: 6
        },
        selectionSummary: {
          mode: "weighted",
          selectedItemCount: 18,
          skippedItemCount: 0,
          maxProcessableCount: 40,
          compression: {
            inputItemCount: 18,
            outputItemCount: 18
          }
        }
      },
      batchItems: Array.from({ length: 6 }, (_, index) => ({
        queueItemId: `confq_${index + 1}`,
        queueKind: "conflict_review",
        candidateId: `cand_${index + 1}`,
        priority: "P1",
        acquisitionMode: "public_web_first",
        automationDisposition: "auto_prepare_then_human",
        authorityLevel: "B",
        reviewPriorityBand: "high",
        confidenceBand: "medium",
        sourceId: `src_${index + 1}`,
        chunkId: `chk_${index + 1}`,
        statement: `冲突项 ${index + 1}`,
        reason: `冲突原因 ${index + 1}`,
        roleHint: "conflict_arbiter",
        queryHints: [`查询 ${index + 1}`, `补充 ${index + 1}`, `延伸 ${index + 1}`],
        expectedEvidence: [`证据 ${index + 1}`, `官方口径 ${index + 1}`]
      }))
    }
  });

  const message = taskExecution.executionRequest.prompt.message;
  assert.doesNotMatch(message, /\[GOVERNANCE_FEEDBACK_JSON\]/u);
  assert.match(message, /"governanceFeedback": \[/u);
  assert.doesNotMatch(message, /"sourceCatalog":/u);
  assert.doesNotMatch(message, /"sampleCandidateTaskQueue":/u);
  assert.doesNotMatch(message, /"sampleVerifiedFindings":/u);
  assert.doesNotMatch(message, /"sampleUnresolvedGaps":/u);
  assert.doesNotMatch(message, /"stageTrustSnapshots":/u);
  assert.match(message, /"currentTrustStageKey":/u);
  assert.match(message, /"sampleConflictInputs": \[/u);
});

test("core kernel 会把 pack_synthesize 提示压成综合建包摘要而不是携带各阶段样本明细", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "pack_synthesize",
    businessGoal: "建立可审查的通用业务包候选",
    buildStrategy: {
      strategySummary: {
        totalReviewedCandidates: 50,
        candidateCompilationCount: 20
      },
      candidateDecisions: Array.from({ length: 6 }, (_, index) => ({
        decisionId: `decision_${index + 1}`,
        candidateId: `cand_${index + 1}`,
        targetPackAreaHint: "rules"
      })),
      compilationStrategy: {
        candidateCompilationQueue: [{ decisionId: "decision_1" }]
      }
    },
    packPatch: {
      patchCandidateSummary: {
        totalGradedCandidates: 50,
        candidateChangeCount: 20
      },
      candidateChanges: Array.from({ length: 6 }, (_, index) => ({
        changeId: `change_${index + 1}`,
        candidateId: `cand_${index + 1}`,
        targetPackArea: "rules"
      }))
    },
    reviewWorkbench: {
      headline: "仍需人工审批",
      actionGroups: Array.from({ length: 5 }, (_, index) => ({ id: `group_${index + 1}` })),
      priorityQueue: Array.from({ length: 5 }, (_, index) => ({ id: `priority_${index + 1}` })),
      publishReadinessCard: { status: "blocked" },
      evaluationPlanCard: { status: "planned" },
      riskCard: { status: "needs_attention" }
    },
    knowledgeBase: {
      knowledgeScope: { tenantId: "tenant_1" },
      governanceQueue: { evidenceGapCount: 12, conflictCount: 3 },
      trustSnapshot: { trustState: "needs_evidence", canProceed: false }
    },
    evidenceWriteback: {
      evidenceWriteback: {
        candidateTaskQueueSummary: {
          totalItemCount: 30,
          evidenceGapItemCount: 12,
          conflictItemCount: 3
        },
        candidateTaskQueue: Array.from({ length: 5 }, (_, index) => ({
          queueItemId: `queue_${index + 1}`,
          candidateId: `cand_${index + 1}`
        })),
        sourceEvidenceTask: {
          evidenceSummary: "仍需补证据",
          recommendedSources: [{ label: "官网", priority: "P1", sourceType: "official_site" }]
        }
      }
    },
    evidenceResolution: {
      resolution_summary: "已完成第一轮补证据",
      verified_findings: Array.from({ length: 5 }, (_, index) => ({ finding_id: `finding_${index + 1}` })),
      unresolved_gaps: Array.from({ length: 5 }, (_, index) => ({ gap_id: `gap_${index + 1}` })),
      conflict_inputs: Array.from({ length: 5 }, (_, index) => ({ conflict_id: `conflict_${index + 1}` })),
      source_candidates: Array.from({ length: 5 }, (_, index) => ({ source_id: `src_${index + 1}` })),
      followup_actions: Array.from({ length: 5 }, (_, index) => ({ step_id: `step_${index + 1}` }))
    },
    conflictReview: {
      conflict_summary: "仍有冲突待裁决",
      confirmed_conflicts: Array.from({ length: 5 }, (_, index) => ({ conflict_id: `conflict_${index + 1}` })),
      false_conflicts: Array.from({ length: 5 }, (_, index) => ({ conflict_id: `false_${index + 1}` })),
      boundary_conflicts: Array.from({ length: 5 }, (_, index) => ({ conflict_id: `boundary_${index + 1}` })),
      arbitration_plan: Array.from({ length: 5 }, (_, index) => ({ step_id: `arb_${index + 1}` }))
    },
    blueprintCandidate: {
      blueprintSummary: { assetFamilyCount: 3, compilationStatus: "ready_for_blueprint_compilation" },
      bindingSlots: Array.from({ length: 5 }, (_, index) => ({ slotId: `slot_${index + 1}` })),
      deliverySurfaces: Array.from({ length: 5 }, (_, index) => ({ surfaceId: `surface_${index + 1}` }))
    },
    assetGraphCandidate: {
      graphSummary: { nodeCount: 20, edgeCount: 30 },
      nodes: Array.from({ length: 6 }, (_, index) => ({ nodeId: `node_${index + 1}`, nodeType: "asset" })),
      edges: Array.from({ length: 6 }, (_, index) => ({ edgeId: `edge_${index + 1}`, relation: "maps_to" }))
    },
    assetBundleCandidate: {
      bundleSummary: {
        assetEntryCount: 10,
        pendingGovernanceGateCount: 2,
        finalSynthesisReadiness: {
          status: "candidate_blocked_before_final_synthesis_loop",
          unresolvedEvidenceCount: 12
        }
      },
      assetEntries: Array.from({ length: 5 }, (_, index) => ({ assetId: `asset_${index + 1}` }))
    }
  });

  const message = taskExecution.executionRequest.prompt.message;
  assert.match(message, /"governanceReview":/u);
  assert.match(message, /"actionGroupCount": 5/u);
  assert.match(message, /"priorityQueueCount": 5/u);
  assert.match(message, /"conflictSummary": "仍有冲突待裁决"/u);
  assert.doesNotMatch(message, /"candidateDecisions": \[/u);
  assert.doesNotMatch(message, /"candidateChanges": \[/u);
  assert.doesNotMatch(message, /"sampleCandidateTaskQueue": \[/u);
  assert.doesNotMatch(message, /"sampleVerifiedFindings": \[/u);
  assert.doesNotMatch(message, /"sampleConfirmedConflicts": \[/u);
  assert.doesNotMatch(message, /"bindingSlots": \[/u);
  assert.doesNotMatch(message, /"sampleNodes": \[/u);
  assert.doesNotMatch(message, /"stageTrustSnapshots":/u);
  assert.match(message, /"currentTrustStageKey":/u);
});

test("core kernel 会把 cross_review 提示压成交叉复审摘要而不是重复携带综合建包与流程细节", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "cross_review",
    businessGoal: "对当前多角色结果做交叉复审",
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      packCandidate: {
        packId: "generic_pack",
        packName: "Generic Pack",
        domain: "generic",
        sourceQuery: "建立可信业务包"
      },
      pdeTasks: {
        policyContextInput: [
          {
            contextId: "ctx_1",
            categoryId: "policy",
            label: "策略上下文 1",
            knowledgeTier: "tier_1_foundation"
          }
        ]
      }
    },
    knowledgeBase: {
      knowledgeScope: { tenantId: "tenant_1", projectId: "project_1" },
      governanceQueue: { evidenceGapCount: 12, conflictCount: 3, boundaryQuestionCount: 2 },
      trustSnapshot: { trustState: "needs_evidence", canProceed: false }
    },
    evidenceResolution: {
      resolution_summary: "已完成补证据第一轮",
      verified_findings: Array.from({ length: 6 }, (_, index) => ({ finding_id: `finding_${index + 1}` })),
      unresolved_gaps: Array.from({ length: 6 }, (_, index) => ({ gap_id: `gap_${index + 1}` })),
      conflict_inputs: Array.from({ length: 6 }, (_, index) => ({ conflict_id: `conflict_${index + 1}` })),
      followup_actions: Array.from({ length: 6 }, (_, index) => ({ step_id: `step_${index + 1}` }))
    },
    conflictReview: {
      conflict_summary: "仍有冲突待最终确认",
      confirmed_conflicts: Array.from({ length: 6 }, (_, index) => ({ conflict_id: `confirmed_${index + 1}` })),
      false_conflicts: Array.from({ length: 6 }, (_, index) => ({ conflict_id: `false_${index + 1}` })),
      boundary_conflicts: Array.from({ length: 6 }, (_, index) => ({ conflict_id: `boundary_${index + 1}` })),
      human_decisions_required: Array.from({ length: 6 }, (_, index) => ({ decision_id: `decision_${index + 1}` }))
    },
    packSynthesis: {
      pack_summary: "已形成可审查的初版业务包，但仍需人工审批。",
      pack_scope: Array.from({ length: 8 }, (_, index) => `scope_${index + 1}`),
      rule_sets: Array.from({ length: 8 }, (_, index) => ({ ruleSetId: `ruleset_${index + 1}`, label: `规则组 ${index + 1}` })),
      tool_bindings: Array.from({ length: 8 }, (_, index) => ({ bindingType: "api", targetSystem: `system_${index + 1}` })),
      approval_gates: Array.from({ length: 5 }, (_, index) => ({ gate_id: `gate_${index + 1}` })),
      unresolved_items: Array.from({ length: 5 }, (_, index) => ({ item_id: `item_${index + 1}` })),
      next_actions: Array.from({ length: 5 }, (_, index) => ({ priority: "P1", action: `后续动作 ${index + 1}` }))
    },
    governanceFeedback: [
      {
        taskType: "pack_synthesize",
        trustDecision: "accepted",
        feedbackSummary: "综合建包阶段已形成初版业务包。"
      }
    ],
    orchestration: {
      orchestrationId: "orch_1",
      stageOrder: ["evidence_collect", "evidence_resolve", "conflict_review", "pack_synthesize", "cross_review"],
      completedStageCount: 4,
      stageResults: [
        { stageId: "pack_synthesize", taskType: "pack_synthesize", profile: "pack_synthesize", model: "doubao", finalKeys: ["pack_summary"] }
      ]
    },
    externalResearch: {
      provider: "anysearch",
      findings: Array.from({ length: 5 }, (_, index) => ({ title: `搜索结果 ${index + 1}`, domain: `domain${index + 1}.com` }))
    },
    agentTaskWindow: {
      stageId: "cross_review",
      roundIndex: 0,
      roundCount: 1,
      batchSize: 4,
      dominantRoleHint: "reviewer",
      queueSummary: {
        totalItemCount: 4,
        remainingItemCount: 0,
        publicResearchItemCount: 2,
        internalMaterialItemCount: 2,
        roleDistribution: { reviewer: 4 },
        selectionSummary: {
          mode: "weighted",
          selectedItemCount: 4,
          skippedItemCount: 0,
          maxProcessableCount: 4
        }
      },
      batchItems: Array.from({ length: 4 }, (_, index) => ({
        queueItemId: `reviewq_${index + 1}`,
        queueKind: "cross_review",
        candidateId: `cand_${index + 1}`,
        priority: "P1",
        acquisitionMode: "context_only",
        automationDisposition: "auto_review",
        authorityLevel: "B",
        reviewPriorityScore: 0.9,
        confidenceScore: 0.8,
        sourceAuthorityScore: 0.7,
        reviewPriorityBand: "high",
        confidenceBand: "medium",
        sourceId: `src_${index + 1}`,
        chunkId: `chk_${index + 1}`,
        statement: `复审项 ${index + 1}`,
        reason: `复审原因 ${index + 1}`,
        roleHint: "reviewer",
        queryHints: [`查询 ${index + 1}`, `补充 ${index + 1}`],
        expectedEvidence: [`证据 ${index + 1}`, `口径 ${index + 1}`]
      }))
    }
  });

  const message = taskExecution.executionRequest.prompt.message;
  assert.match(message, /"packSummary": "已形成可审查的初版业务包/u);
  assert.match(message, /"approvalGateCount": 5/u);
  assert.match(message, /"unresolvedItemCount": 5/u);
  assert.match(message, /"sampleNextActions": \[/u);
  assert.doesNotMatch(message, /"sampleRuleSets": \[/u);
  assert.doesNotMatch(message, /"sampleToolBindings": \[/u);
  assert.doesNotMatch(message, /"policyContext":/u);
  assert.doesNotMatch(message, /"orchestration":/u);
  assert.doesNotMatch(message, /"externalResearch":/u);
  assert.doesNotMatch(message, /"stageTrustSnapshots":/u);
  assert.match(message, /"currentTrustStageKey":/u);
});

test("core kernel 会把证据回指压进治理反馈链", () => {
  const taskExecution = buildWorkbenchTaskExecution({
    taskType: "conflict_review",
    businessGoal: "评审当前通用 pack",
    semanticGrading: {
      gradingSummary: { totalCandidates: 3 }
    },
    evidenceResolution: {
      verified_findings: [
        {
          finding_id: "finding_1",
          candidate_id: "cand_rule_1",
          source_id: "src_verified_1",
          chunk_id: "chk_verified_1",
          summary: "已找到权威佐证"
        }
      ],
      unresolved_gaps: [
        {
          gap_id: "gap_1",
          candidate_id: "cand_action_1",
          source_id: "src_gap_1",
          chunk_id: "chk_gap_1",
          reason: "还缺更高权威来源"
        }
      ],
      conflict_inputs: [{ conflict_id: "conflict_1", candidate_ids: ["cand_rule_1"] }]
    },
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      packCandidate: {
        packId: "generic_enterprise_pack",
        packName: "Generic Enterprise Pack",
        domain: "generic",
        sourceQuery: "建立通用企业可信 pack"
      },
      pdeTasks: {
        policyContextInput: [
          {
            contextId: "ctx_1",
            categoryId: "architecture_boundary",
            label: "前置链不能替代运行链",
            knowledgeTier: "tier_1_foundation",
            usageDirective: "用于 architecture_judgment",
            intendedOutputs: ["architecture_judgment"],
            evidenceRefs: [{ chunkId: "chk_1", sourceId: "src_1" }]
          }
        ]
      }
    }
  });
  const executionResult = buildAgentTaskExecutionResult({
    taskExecution,
    adapterRunResult: {
      adapterKind: "hermes",
      adapterRequest: { profile: "conflict_review" },
      adapterResponse: {
        model: "doubao-seed-2.0-pro",
        finalResponse: JSON.stringify({
          conflict_summary: "已识别冲突",
          confirmed_conflicts: ["conflict_1"],
          false_conflicts: [],
          boundary_conflicts: [],
          arbitration_plan: ["人工裁决"],
          human_decisions_required: ["rule_scope"]
        })
      },
      finalResponseText: JSON.stringify({
        conflict_summary: "已识别冲突",
        confirmed_conflicts: ["conflict_1"],
        false_conflicts: [],
        boundary_conflicts: [],
        arbitration_plan: ["人工裁决"],
        human_decisions_required: ["rule_scope"]
      }),
      finalResponseJson: {
        conflict_summary: "已识别冲突",
        confirmed_conflicts: ["conflict_1"],
        false_conflicts: [],
        boundary_conflicts: [],
        arbitration_plan: ["人工裁决"],
        human_decisions_required: ["rule_scope"]
      }
    }
  });

  assert.ok(executionResult.governanceFeedback.evidenceBacklinks.some((item) => item.sourceId === "src_1"));
  assert.ok(executionResult.governanceFeedback.evidenceBacklinks.some((item) => item.chunkId === "chk_1"));
  assert.ok(
    executionResult.governanceFeedback.evidenceBacklinks.some(
      (item) => item.evidenceKind === "verified_finding" && item.resolutionState === "verified"
    )
  );
  assert.ok(
    executionResult.governanceFeedback.evidenceBacklinks.some(
      (item) => item.evidenceKind === "unresolved_gap" && item.resolutionState === "needs_evidence"
    )
  );
  assert.ok(
    executionResult.governanceFeedback.evidenceBacklinks.some(
      (item) => item.evidenceKind === "conflict_input" && item.resolutionState === "needs_conflict_review"
    )
  );
  assert.ok(
    executionResult.governanceFeedback.priorityQueue.some(
      (item) => item.priority === "P1" && item.resolutionState === "needs_evidence"
    )
  );
  assert.ok(
    executionResult.governanceFeedback.priorityQueue.some(
      (item) => item.priority === "P1" && item.resolutionState === "needs_conflict_review"
    )
  );
});
