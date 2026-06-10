"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createApp } = require("../api/server");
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

function createFakeDkbAgent(callOrder) {
  return {
    async runBuildTimeKnowledgeChain() {
      return {
        pdeInputContract: {
          schemaVersion: "tad_os_pde_input_contract_v1",
          packCandidate: {
            packId: "enterprise_pack_initial",
            packName: "建立企业 pack 初版",
            domain: "generic",
            sourceQuery: "建立企业 pack 初版"
          },
          retrievalResult: {
            query: "建立企业 pack 初版",
            topK: 6,
            resultCount: 5,
            sourceCount: 2,
            chunkCount: 4,
            authorityLevelDistribution: { A: 3, B: 1 }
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
                label: "展示层不得替代决策层",
                knowledgeTier: "tier_1_foundation",
                usageDirective: "用于 task_dispatch",
                intendedOutputs: ["task_dispatch"],
                evidenceRefs: [{ chunkId: "chk_1", sourceId: "src_1" }]
              }
            ]
          }
        }
      };
    },
    async buildDkbSourceCandidatePool() {
      callOrder.push("candidate");
      return {
        candidatePool: [{ candidateId: "cand_1" }],
        sourceSummary: { headline: "候选源已生成" },
        candidateSummary: { total: 1, headline: "候选池摘要" },
        reviewRequiredCount: 1,
        diagnostics: { ok: true }
      };
    },
    async buildDkbBusinessKnowledgeBase() {
      callOrder.push("knowledgeBase");
      return {
        knowledgeBase: {
          schemaVersion: "tad_os_dkb_business_knowledge_base_v1",
          knowledgeScope: {
            tenantId: "zhuoyi",
            projectId: "generic_pack_bootstrap",
            domainId: "industrial_go_to_market",
            collectionId: "zhuoyi_business_materials",
            sourceSetId: "zhuoyi_business_materials_batch_a"
          },
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["知识库已完成当前整理。"],
            openRisks: [],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "pde_build_strategy_draft",
            proceedCondition: "可继续进入 PDE build strategy draft。"
          },
          ingestionSchedulingProfile: {
            schemaVersion: "tad_os_dkb_ingestion_scheduling_profile_v1",
            intakeScale: "medium",
            batchStrategy: "full_pass",
            reviewStrategy: "weighted_queue_plus_sampled_review",
            recommendedBatchSize: 12,
            recommendedParallelSlots: 2,
            queuePressureScore: 0.42
          }
        },
        knowledgeScope: {
          tenantId: "zhuoyi",
          projectId: "generic_pack_bootstrap",
          domainId: "industrial_go_to_market",
          collectionId: "zhuoyi_business_materials",
          sourceSetId: "zhuoyi_business_materials_batch_a"
        },
        knowledgeCollectionsSummary: {
          facts: 3,
          rules: 2
        },
        governanceQueue: {
          reviewRequiredCount: 1
        },
        isolationBoundary: {
          isolated: true,
          isolationIssues: []
        }
      };
    },
    async buildPdeSemanticGrading() {
      callOrder.push("semantic");
      return {
        semanticGrading: {
          gradedCandidates: [
            {
              candidateId: "cand_1",
              candidateType: "rule",
              statement: "所有结论都需要保留证据摘要和来源追溯。",
              sourceId: "src_1",
              sourceType: "markdown",
              authorityLevel: "A",
              sourceAuthorityScore: 0.92,
              sourceAuthorityTier: "tier_1_authoritative",
              confidenceScore: 0.88,
              evidenceWeightScore: 0.84,
              reviewPriorityScore: 0.91,
              pdeClass: "business_rule_candidate",
              reviewLane: "conflict_review",
              dpfEligibility: "eligible_after_human_approval",
              targetPackAreaHint: "businessRules",
              sourceRefs: [
                {
                  sourceId: "src_1",
                  originPath: "/tmp/rules.md",
                  relativePath: "notes/rules.md",
                  authorityLevel: "A",
                  sourceAuthorityTier: "tier_1_authoritative",
                  sourceRegistryRef: {
                    sourceType: "markdown"
                  }
                }
              ]
            }
          ],
          items: [{ id: "semantic_1" }],
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["语义分级已完成。"],
            openRisks: [],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "pde_build_strategy_draft",
            proceedCondition: "可继续进入 build strategy。"
          }
        },
        gradingSummary: { gradedCount: 1 },
        conflictFindings: [],
        evidenceGaps: [],
        humanReviewQueue: [],
        dpfReadiness: { status: "ready" }
      };
    },
    async buildPdeBuildStrategyDraft() {
      callOrder.push("strategy");
      return {
        buildStrategyDraft: {
          schemaVersion: "pde_build_strategy_draft_v1",
          sourceSemanticGradingRef: { ref: "semantic" },
          policyContextSummary: {
            contextCount: 1,
            contextIds: ["ctx_1"],
            coverageByIntendedOutput: { task_dispatch: 1 }
          },
          trustLayerSummary: {
            sourceLayer: {
              sourceDocumentCount: 2,
              chunkCount: 4
            },
            knowledgeLayer: {
              linkedCandidateCount: 1,
              linkedKnowledgeObjectRefCount: 1
            },
            semanticLayer: {
              gradedCandidateCount: 1,
              semanticAdvisoryCount: 1,
              readyForPdeReviewCount: 1,
              deferredReviewCount: 0
            },
            governanceLayer: {
              policyContextCount: 1,
              governanceResolutionCount: 1,
              governanceFinalRecommendationStatus: "ready_for_candidate_compilation",
              governedDecisionCount: 1,
              humanDecisionCandidateCount: 0,
              blockedDecisionCount: 0
            }
          },
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["策略草案已生成。"],
            openRisks: [],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "dpf_pack_patch_candidate",
            proceedCondition: "可继续进入 DPF patch candidate。"
          },
          safetyBoundary: {
            canAffectPack: false,
            requiresHumanReview: true
          }
        },
        strategySummary: {
          totalReviewedCandidates: 1,
          candidateCompilationCount: 1
        },
        candidateDecisions: [
          {
            decisionId: "decision_1",
            candidateId: "cand_1",
            pdeClass: "business_rule_candidate",
            operationKind: "add_candidate_rule",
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
          }
        ],
        compilationStrategy: {
          candidateCompilationQueue: [{ decisionId: "decision_1", candidateId: "cand_1" }],
          deferredReviewQueue: [],
          blockedQueue: []
        }
      };
    },
    async buildDpfPackPatchCandidate() {
      callOrder.push("patch");
      return {
        patchCandidate: {
          schemaVersion: "dpf_pack_patch_candidate_v1",
          sourceBuildStrategyRef: {
            ref: "strategy",
            policyContextSummary: {
              contextCount: 1,
              contextIds: ["ctx_1"],
              coverageByIntendedOutput: { task_dispatch: 1 }
            }
          },
          trustLayerSummary: {
            sourceLayer: {
              sourceDocumentCount: 2,
              chunkCount: 4
            },
            knowledgeLayer: {
              linkedCandidateCount: 1,
              linkedKnowledgeObjectRefCount: 1
            },
            semanticLayer: {
              gradedCandidateCount: 1,
              semanticAdvisoryCount: 1,
              readyForPdeReviewCount: 1,
              deferredReviewCount: 0
            },
            governanceLayer: {
              policyContextCount: 1,
              governanceResolutionCount: 1,
              governanceFinalRecommendationStatus: "ready_for_candidate_compilation",
              governedDecisionCount: 1,
              humanDecisionCandidateCount: 0,
              blockedDecisionCount: 0
            },
            compilationLayer: {
              candidateChangeCount: 1
            }
          },
          patchCandidateSummary: { candidateChangeCount: 1 },
          candidateChanges: [
            {
              changeId: "change_1",
              candidateId: "cand_1",
              targetPackArea: "reviewOnly",
              proposedPatchShape: { patchShapeVersion: "dpf_pack_patch_candidate_fragment_v1" },
              canAffectPack: false,
              isExecutablePatch: false,
              policyContextRefs: [
                {
                  contextId: "ctx_1",
                  categoryId: "governance_boundary",
                  label: "展示层不得替代决策层",
                  knowledgeTier: "tier_1_foundation",
                  usageDirective: "用于 task_dispatch",
                  matchedOutputs: ["task_dispatch"]
                }
              ],
              sourceRefs: [],
              evidenceIds: []
            }
          ],
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["候选变更已生成。"],
            openRisks: ["仍需人工审批。"],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "dpa_pack_blueprint_candidate",
            proceedCondition: "可继续进入 Blueprint。"
          },
          safetyBoundary: {
            canAffectPack: false,
            requiresHumanApproval: true,
            runtimeTouched: false
          }
        },
        candidateChanges: [
          {
            changeId: "change_1",
            candidateId: "cand_1",
            targetPackArea: "reviewOnly",
            approvalStatus: "candidate"
          }
        ],
        diagnostics: { ok: true }
      };
    },
    async buildPackReviewWorkbenchViewModel() {
      callOrder.push("review");
      return {
        viewModel: {
          schemaVersion: "pack_review_workbench_view_model_v1"
        },
        headline: {
          title: "当前结果需要人工复核后再继续"
        },
        actionGroups: [
          { actionGroupId: "approval_required", count: 1 }
        ],
        priorityQueue: [
          { queueItemId: "review_1", title: "先处理审批要求" }
        ],
        reviewSections: [
          { sectionId: "approval_required", items: [{ itemId: "approval_1" }] }
        ],
        publishReadinessCard: {
          readiness: "not_ready"
        },
        technicalDiagnostics: {
          sourceSchemaVersion: "pack_review_evaluation_v1"
        }
      };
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
    async buildDpaPackBlueprintCandidate() {
      callOrder.push("blueprint");
      return {
        directiveCandidate: { schemaVersion: "dpa_blueprint_directives_candidate_v1" },
        blueprintCandidate: {
          schemaVersion: "dpa_pack_blueprint_candidate_v1",
          sourcePatchCandidateRef: {
            schemaVersion: "dpf_pack_patch_candidate_v1",
            candidateChangeCount: 1,
            policyContextSummary: {
              contextCount: 1,
              contextIds: ["ctx_1"],
              coverageByIntendedOutput: { task_dispatch: 1 }
            }
          },
          compilationGate: { status: "ready_for_blueprint_compilation" },
          trustLayerSummary: {
            sourceLayer: {
              sourceDocumentCount: 2,
              chunkCount: 4
            },
            knowledgeLayer: {
              linkedCandidateCount: 1,
              linkedKnowledgeObjectRefCount: 1
            },
            semanticLayer: {
              gradedCandidateCount: 1,
              semanticAdvisoryCount: 1,
              readyForPdeReviewCount: 1,
              deferredReviewCount: 0
            },
            governanceLayer: {
              policyContextCount: 1,
              governanceResolutionCount: 1,
              governanceFinalRecommendationStatus: "ready_for_candidate_compilation",
              governedDecisionCount: 1,
              humanDecisionCandidateCount: 0,
              blockedDecisionCount: 0
            },
            compilationLayer: {
              candidateChangeCount: 1,
              compilationGateStatus: "ready_for_blueprint_compilation",
              canAutoAdvanceToFinalCompilation: false
            }
          },
          blueprintSummary: { supportsNonTextOutputs: true },
          blueprintDirectives: {
            desiredBindingTypes: ["agent_harness"]
          },
          bindingSlots: [
            {
              slotId: "slot_1",
              bindingType: "agent_harness",
              executable: false,
              compatibleDeliveryModes: ["workflow_execution"]
            }
          ],
          deliverySurfaces: [
            { surfaceId: "surface_1", mode: "workflow_execution", requiresBinding: true, executable: false }
          ],
          governanceGates: [
            {
              gateId: "gate_1",
              label: "人工审批",
              policyContextSummary: {
                contextCount: 1,
                contextIds: ["ctx_1"],
                coverageByIntendedOutput: { task_dispatch: 1 }
              }
            }
          ],
          candidateCollections: {
            candidateChangeRefs: [
              {
                changeId: "change_1",
                candidateId: "cand_1",
                targetPackArea: "reviewOnly",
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
          },
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["Blueprint 已完成结构整理。"],
            openRisks: ["仍需治理 gate 复核。"],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "dpa_pack_asset_graph_candidate",
            proceedCondition: "可继续进入 Asset Graph。"
          },
          safetyBoundary: {
            canAffectPack: false,
            requiresHumanApproval: true,
            runtimeTouched: false
          }
        },
        blueprintSummary: { supportsNonTextOutputs: true },
        compilationGate: { status: "ready_for_blueprint_compilation" },
        blueprintDirectives: {
          desiredBindingTypes: ["agent_harness"]
        },
        bindingSlots: [
          {
            slotId: "slot_1",
            bindingType: "agent_harness",
            executable: false,
            compatibleDeliveryModes: ["workflow_execution"]
          }
        ],
        deliverySurfaces: [
          { surfaceId: "surface_1", mode: "workflow_execution", requiresBinding: true, executable: false }
        ],
        governanceGates: [
          { gateId: "gate_1", label: "人工审批" }
        ]
      };
    },
    async buildDpaPackAssetGraphCandidate() {
      callOrder.push("assetGraph");
      return {
        assetGraphCandidate: {
          schemaVersion: "dpa_pack_asset_graph_candidate_v1",
          blueprintRef: { blueprintId: "blueprint_1" },
          graph: {
            nodes: [{ nodeId: "node_1" }],
            edges: [{ edgeId: "edge_1" }]
          },
          trustSnapshot: {
            trustState: "ready_for_next_stage",
            trustedSignals: ["资产图已生成。"],
            openRisks: [],
            humanReviewRequired: true,
            canProceed: true,
            nextStage: "dpa_pack_asset_bundle_candidate",
            proceedCondition: "可继续进入 Bundle。"
          },
          safetyBoundary: {
            canAffectPack: false,
            requiresHumanApproval: true,
            runtimeTouched: false
          }
        },
        graphSummary: {
          nodeCount: 1,
          edgeCount: 1,
          unmatchedBindingSurfaceCount: 0
        },
        nodes: [{ nodeId: "node_1", nodeType: "pack_blueprint" }],
        edges: [{ edgeId: "edge_1", relation: "contains_family" }],
        diagnostics: { ok: true }
      };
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
    },
    async buildDpaPackAssetBundleCandidate() {
      callOrder.push("assetBundle");
      return {
        assetBundleCandidate: {
          schemaVersion: "dpa_pack_asset_bundle_candidate_v1",
          manifest: {
            assetEntries: [{ assetId: "asset_1" }],
            bindingEntries: [{ bindingType: "agent_harness" }]
          },
          trustLayerSummary: {
            sourceLayer: {
              sourceDocumentCount: 2,
              chunkCount: 4
            },
            knowledgeLayer: {
              linkedCandidateCount: 1,
              linkedKnowledgeObjectRefCount: 1
            },
            semanticLayer: {
              gradedCandidateCount: 1,
              semanticAdvisoryCount: 1,
              readyForPdeReviewCount: 1,
              deferredReviewCount: 0
            },
            governanceLayer: {
              policyContextCount: 1,
              governanceResolutionCount: 1,
              governanceFinalRecommendationStatus: "needs_human_review",
              governedDecisionCount: 1,
              humanDecisionCandidateCount: 1,
              blockedDecisionCount: 0
            },
            compilationLayer: {
              candidateChangeCount: 1,
              compilationGateStatus: "ready_for_blueprint_compilation",
              canAutoAdvanceToFinalCompilation: false
            },
            deliveryLayer: {
              finalSynthesisStatus: "candidate_blocked_before_final_synthesis_loop",
              canEnterFinalSynthesisLoop: false
            }
          },
          trustSnapshot: {
            trustState: "candidate_only",
            trustedSignals: ["Bundle 候选已整理。"],
            openRisks: ["仍有未绑定项。", "仍需人工确认。"],
            humanReviewRequired: true,
            canProceed: false,
            nextStage: "human_bundle_review",
            proceedCondition: "需要人工审查后才能继续。"
          },
          reviewChecklist: {
            openBindings: [{ bindingType: "agent_harness" }],
            governanceGates: [
              {
                gateId: "gate_1",
                label: "人工审批",
                status: "required",
                policyContextSummary: {
                  contextCount: 1,
                  contextIds: ["ctx_1"],
                  coverageByIntendedOutput: { task_dispatch: 1 }
                }
              }
            ]
          }
        },
        bundleSummary: {
          assetEntryCount: 1,
          bindingEntryCount: 1,
          pendingGovernanceGateCount: 1,
          finalSynthesisReadiness: {
            status: "candidate_blocked_before_final_synthesis_loop",
            canEnterFinalSynthesisLoop: false,
            humanDecisionCount: 1,
            pendingGovernanceGateCount: 1,
            unboundBindingCount: 1
          }
        },
        diagnostics: { ok: true }
      };
    }
  };
}

function createFakeHermesClient(callOrder) {
  let lastRunPayload = null;

  return {
    getConfig() {
      return {
        baseUrl: "http://127.0.0.1:8787",
        timeoutMs: 4000
      };
    },
    async getHealth() {
      return {
        ok: true,
        service: "tad_os_hermes_mvp",
        defaultModel: "doubao-seed-2.0-pro",
        modelKeyConfigured: true,
        hermesImportReady: true,
        profiles: []
      };
    },
    async run(payload) {
      callOrder.push("hermes");
      lastRunPayload = payload;
      return {
        ok: true,
        model: "doubao-seed-2.0-pro",
        finalResponse: JSON.stringify({
          business_summary: "ok",
          pack_scope: ["scope_a"],
          candidate_entities: ["entity_a"],
          candidate_tools: ["tool_a"],
          workflow_outline: ["step_a"],
          approval_gates: ["gate_a"],
          major_risks: ["risk_a"],
          next_actions: ["review"]
        }),
        rawResult: {
          final_response: "ok"
        },
        echoedMessage: payload.message
      };
    },
    getLastRunPayload() {
      return lastRunPayload;
    }
  };
}

function createFakeTadNativeClient(callOrder) {
  let lastRunTaskRequest = null;

  return {
    getConfig() {
      return {
        timeoutMs: 6200
      };
    },
    async runTask(request) {
      callOrder.push("tad_native");
      lastRunTaskRequest = request;
      return {
        finalResponse: JSON.stringify({
          business_summary: "ok_from_tad_native",
          pack_scope: ["scope_a"],
          candidate_entities: ["entity_a"],
          candidate_tools: ["tool_a"],
          workflow_outline: ["step_a"],
          approval_gates: ["gate_a"],
          major_risks: ["risk_a"],
          next_actions: ["review"]
        }),
        finalResponseJson: {
          business_summary: "ok_from_tad_native",
          pack_scope: ["scope_a"],
          candidate_entities: ["entity_a"],
          candidate_tools: ["tool_a"],
          workflow_outline: ["step_a"],
          approval_gates: ["gate_a"],
          major_risks: ["risk_a"],
          next_actions: ["review"]
        }
      };
    },
    getLastRunTaskRequest() {
      return lastRunTaskRequest;
    }
  };
}

test("自动建包链路会串起 DKB、DPF 与 Hermes", async (t) => {
  const callOrder = [];
  const sourceRoot = path.join(process.cwd(), "tmp", "workbench-pack-bootstrap-pipeline-test");
  fs.mkdirSync(sourceRoot, { recursive: true });
  const hermesClient = createFakeHermesClient(callOrder);
  const dkbAgent = createFakeDkbAgent(callOrder);
  const server = createApp({
    dkbAgent,
    frontchainAgent: createBoundFakeFrontchainAgent(dkbAgent),
    hermesClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/workbench/pack-bootstrap-pipeline", {
    sourceRoot,
    sourceMode: "local_directory",
    businessGoal: "建立企业 pack 初版",
    businessConstraints: "不能改主链",
    llmStrategy: {
      defaultBinding: {
        providerKind: "openai-compatible",
        thinkingType: "enabled"
      },
      taskBindings: {
        pack_bootstrap: {
          model: "doubao-seed-2.0-pro"
        }
      }
    },
    topK: 6
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_workbench_pack_bootstrap_pipeline_v1");
  assert.deepEqual(callOrder, [
    "candidate",
    "knowledgeBase",
    "semantic",
    "strategy",
    "patch",
    "review",
    "blueprint",
    "assetGraph",
    "assetBundle",
    "hermes"
  ]);
  assert.equal(response.body.stageResults.review.headline.title, "当前结果需要人工复核后再继续");
  assert.equal(response.body.pipelineSummary.reviewActionGroupCount, 1);
  assert.equal(response.body.pipelineSummary.reviewPriorityQueueCount, 1);
  assert.equal(response.body.pipelineSummary.knowledgeIsolationReady, true);
  assert.equal(response.body.pipelineSummary.knowledgeRuleCount, 2);
  assert.equal(response.body.pipelineSummary.knowledgeFactCount, 3);
  assert.equal(response.body.pipelineSummary.ingestionSchedulingProfile.schemaVersion, "tad_os_dkb_ingestion_scheduling_profile_v1");
  assert.equal(response.body.pipelineSummary.ingestionSchedulingProfile.intakeScale, "medium");
  assert.equal(response.body.pipelineSummary.ingestionSchedulingProfile.reviewStrategy, "weighted_queue_plus_sampled_review");
  assert.equal(response.body.pipelineSummary.ingestionSchedulingProfile.recommendedBatchSize, 12);
  assert.equal(response.body.pipelineSummary.ingestionSchedulingProfile.recommendedParallelSlots, 2);
  assert.equal(response.body.pipelineSummary.ingestionSchedulingProfile.queuePressureScore, 0.42);
  assert.equal(response.body.pipelineSummary.knowledgeScope.tenantId, "zhuoyi");
  assert.equal(response.body.pipelineSummary.candidateSalvageSummary.topRecommendation, "candidate_compilation_available");
  assert.equal(response.body.pipelineSummary.candidateSalvageSummary.directCompilationCount, 1);
  assert.equal(response.body.pipelineSummary.blueprintCompilationStatus, "ready_for_blueprint_compilation");
  assert.equal(response.body.pipelineSummary.assetBundleFinalSynthesisReadiness.canEnterFinalSynthesisLoop, false);
  assert.equal(response.body.pipelineSummary.assetBundlePendingGovernanceGateCount, 1);
  assert.equal(response.body.pipelineSummary.currentTrustStageKey, "assetBundle");
  assert.equal(response.body.pipelineSummary.currentTrustSnapshot.trustState, "candidate_only");
  assert.equal(response.body.pipelineSummary.currentTrustSnapshot.nextStage, "human_bundle_review");
  assert.equal(response.body.pipelineSummary.stageTrustSnapshots.patch.trustState, "ready_for_next_stage");
  assert.equal(response.body.pipelineSummary.latestTrustLayerStageKey, "assetBundle");
  assert.equal(response.body.pipelineSummary.stageTrustLayerSummaries.patch.policyContextCount, 1);
  assert.match(response.body.pipelineSummary.latestTrustLayerSummary.summary, /1 条候选变更/u);
  assert.equal(
    response.body.pipelineSummary.latestTrustLayerSummary.finalSynthesisStatus,
    "candidate_blocked_before_final_synthesis_loop"
  );
  assert.equal(response.body.pipelineSummary.runAgentHarness, true);
  assert.equal(response.body.pipelineSummary.executionHarnessKind, "hermes");
  assert.equal(response.body.pipelineSummary.executionAdapterKind, "hermes");
  assert.equal(response.body.pipelineSummary.executionOwner, "hermes_sidecar");
  assert.equal(response.body.pipelineSummary.executionModel, "doubao-seed-2.0-pro");
  assert.equal(response.body.pipelineSummary.hasFormalPdeInputContract, true);
  assert.equal(response.body.pipelineSummary.policyContextCount, 1);
  assert.equal(response.body.pipelineSummary.trustControlContract.schemaVersion, "tad_os_agent_trust_control_contract_v1");
  assert.equal(response.body.pipelineSummary.trustControlContract.modelControl.resolvedBinding.model, "doubao-seed-2.0-pro");
  assert.equal(response.body.stageResults.agentHarness.finalResponseJson.business_summary, "ok");
  assert.equal(response.body.stageResults.agentHarness.requestSummary.llmStrategy.matchedTaskBindingKey, "pack_bootstrap");
  assert.equal(response.body.stageResults.agentHarness.requestSummary.llmBinding.model, "doubao-seed-2.0-pro");
  assert.equal(response.body.stageResults.agentHarness.executionResult.schemaVersion, "tad_os_agent_task_execution_result_v1");
  assert.equal(response.body.stageResults.agentHarness.executionResult.adapterKind, "hermes");
  assert.equal(response.body.stageResults.agentHarness.executionResult.roleProfile, "pack_bootstrap");
  assert.equal(response.body.stageResults.agentHarness.executionResult.responseMeta.providerKind, "openai-compatible");
  assert.match(response.body.stageResults.agentHarness.executionResult.executionRequest.prompt.message, /trustContext/u);
  assert.match(response.body.stageResults.agentHarness.executionResult.executionRequest.prompt.message, /currentTrustStageKey/u);
  assert.equal(response.body.stageResults.pdeInputContract.schemaVersion, "tad_os_pde_input_contract_v1");
  assert.equal(response.body.stageResults.knowledgeBase.knowledgeBase.schemaVersion, "tad_os_dkb_business_knowledge_base_v1");
  assert.equal(response.body.stageResults.candidateSalvageShortlist.schemaVersion, "tad_os_frontchain_candidate_salvage_shortlist_v1");
  assert.equal(response.body.stageResults.candidateSalvageShortlist.summary.directCompilationCount, 1);
  assert.equal(response.body.stageResults.candidateSalvageShortlist.directCompilationCandidates.length, 1);
  assert.equal(response.body.businessKnowledgeBase.knowledgeScope.domainId, "industrial_go_to_market");
  assert.equal(response.body.blueprintCandidate.schemaVersion, "dpa_pack_blueprint_candidate_v1");
  assert.equal(response.body.assetGraphCandidate.schemaVersion, "dpa_pack_asset_graph_candidate_v1");
  assert.equal(response.body.assetBundleCandidate.schemaVersion, "dpa_pack_asset_bundle_candidate_v1");
  assert.match(response.body.stageResults.agentHarness.agentRequest.message, /"review"/u);
  assert.match(response.body.stageResults.agentHarness.agentRequest.message, /当前结果需要人工复核后再继续/u);
  assert.match(response.body.stageResults.agentHarness.agentRequest.message, /pdeInputContract/u);
  assert.match(response.body.stageResults.agentHarness.agentRequest.message, /policyContext/u);
  assert.match(response.body.stageResults.agentHarness.agentRequest.message, /task_dispatch/u);
  assert.match(response.body.stageResults.agentHarness.agentRequest.message, /assetGraph/u);
  assert.match(response.body.stageResults.agentHarness.agentRequest.message, /assetBundle/u);
  assert.match(response.body.stageResults.agentHarness.agentRequest.message, /sampleSalvageCandidates/u);
  assert.doesNotMatch(response.body.stageResults.agentHarness.agentRequest.message, /sourceDocuments/u);
  assert.doesNotMatch(response.body.stageResults.agentHarness.agentRequest.message, /bindingContract/u);
  assert.deepEqual(hermesClient.getLastRunPayload().model_config, {
    provider_kind: "openai-compatible",
    model: "doubao-seed-2.0-pro",
    thinking_type: "enabled"
  });
});

test("自动建包链路可显式切到 tad_native 执行 harness", async (t) => {
  const callOrder = [];
  const sourceRoot = path.join(process.cwd(), "tmp", "workbench-pack-bootstrap-pipeline-tad-native-test");
  fs.mkdirSync(sourceRoot, { recursive: true });
  const tadNativeClient = createFakeTadNativeClient(callOrder);
  const dkbAgent = createFakeDkbAgent(callOrder);
  const server = createApp({
    dkbAgent,
    frontchainAgent: createBoundFakeFrontchainAgent(dkbAgent),
    tadNativeClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/workbench/pack-bootstrap-pipeline", {
    sourceRoot,
    sourceMode: "local_directory",
    executionHarnessKind: "tad_native",
    businessGoal: "建立企业 pack 初版",
    businessConstraints: "不能改主链",
    topK: 6
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(callOrder, [
    "candidate",
    "knowledgeBase",
    "semantic",
    "strategy",
    "patch",
    "review",
    "blueprint",
    "assetGraph",
    "assetBundle",
    "tad_native"
  ]);
  assert.equal(response.body.stageResults.agentHarness.executionResult.adapterKind, "tad_native");
  assert.equal(response.body.stageResults.agentHarness.executionResult.executionHarness.harnessKind, "tad_native");
  assert.equal(response.body.pipelineSummary.executionHarnessKind, "tad_native");
  assert.equal(response.body.pipelineSummary.executionAdapterKind, "tad_native");
  assert.equal(response.body.pipelineSummary.executionOwner, "tad_native_executor");
  assert.equal(response.body.stageResults.agentHarness.finalResponseJson.business_summary, "ok_from_tad_native");

  const runTaskRequest = tadNativeClient.getLastRunTaskRequest();
  assert.equal(runTaskRequest.schemaVersion, "tad_os_native_agent_execution_request_v1");
  assert.equal(runTaskRequest.taskType, "pack_bootstrap");
  assert.equal(runTaskRequest.roleProfile, "pack_bootstrap");
  assert.match(runTaskRequest.executionRequest.prompt.message, /不能改主链/u);
});

test("自动建包链路在没显式业务目标时也会自动提炼意图并继续执行 Hermes", async (t) => {
  const callOrder = [];
  const sourceRoot = path.join(process.cwd(), "tmp", "workbench-pack-bootstrap-pipeline-auto-goal-test");
  fs.mkdirSync(sourceRoot, { recursive: true });
  const hermesClient = createFakeHermesClient(callOrder);
  const dkbAgent = createFakeDkbAgent(callOrder);
  const server = createApp({
    dkbAgent,
    frontchainAgent: createBoundFakeFrontchainAgent(dkbAgent),
    hermesClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/workbench/pack-bootstrap-pipeline", {
    sourceRoot,
    sourceMode: "local_directory",
    topK: 6
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(callOrder, [
    "candidate",
    "knowledgeBase",
    "semantic",
    "strategy",
    "patch",
    "review",
    "blueprint",
    "assetGraph",
    "assetBundle",
    "hermes"
  ]);
  assert.equal(response.body.pipelineSummary.businessGoal, "基于当前资料建立可审查的初版业务包。");
  assert.equal(response.body.pipelineSummary.businessGoalSource, "inferred");
  assert.ok(Array.isArray(response.body.pipelineSummary.reviewFocus));
  assert.ok(response.body.pipelineSummary.reviewFocus.length >= 1);
  assert.equal(response.body.pipelineSummary.nextActionBias, "review_first");
  assert.equal(response.body.pipelineSummary.workbenchIntent.schemaVersion, "tad_os_workbench_intent_v1");
  assert.equal(response.body.pipelineSummary.workbenchIntent.businessGoalResolution.source, "inferred");
  assert.equal(response.body.pipelineSummary.workbenchIntent.explicitBusinessGoal, null);
  assert.equal(response.body.stageResults.agentHarness.requestSummary.businessGoalSource, "inferred");
  assert.equal(response.body.stageResults.agentHarness.requestSummary.businessConstraintsSource, "inferred");
  assert.equal(response.body.stageResults.agentHarness.requestSummary.nextActionBias, "review_first");
  assert.equal(response.body.stageResults.agentHarness.requestSummary.workbenchIntentSchemaVersion, "tad_os_workbench_intent_v1");
  assert.match(
    response.body.stageResults.agentHarness.executionResult.executionRequest.prompt.message,
    /"objective": "基于当前资料建立可审查的初版业务包。"/u
  );
  assert.match(response.body.stageResults.agentHarness.executionResult.executionRequest.prompt.message, /\[TASK_PACKET\]/u);
  assert.match(
    response.body.stageResults.agentHarness.executionResult.executionRequest.prompt.message,
    /"reviewFocus": \[/u
  );
  assert.match(
    response.body.stageResults.agentHarness.executionResult.executionRequest.prompt.message,
    /"nextActionBias": "review_first"/u
  );
});

test("自动建包链路会把可救条目清单写入 outputDir", async (t) => {
  const callOrder = [];
  const sourceRoot = path.join(process.cwd(), "tmp", "workbench-pack-bootstrap-pipeline-output-artifact-test");
  const outputDir = path.join(process.cwd(), "tmp", "workbench-pack-bootstrap-pipeline-output-artifact-result");
  fs.mkdirSync(sourceRoot, { recursive: true });
  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });

  const hermesClient = createFakeHermesClient(callOrder);
  const dkbAgent = createFakeDkbAgent(callOrder);
  const server = createApp({
    dkbAgent,
    frontchainAgent: createBoundFakeFrontchainAgent(dkbAgent),
    hermesClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/workbench/pack-bootstrap-pipeline", {
    sourceRoot,
    outputDir,
    sourceMode: "local_directory",
    businessGoal: "建立企业 pack 初版",
    businessConstraints: "不能改主链",
    topK: 6
  });

  assert.equal(response.statusCode, 200);
  const artifact = JSON.parse(fs.readFileSync(path.join(outputDir, "candidate-salvage-shortlist.json"), "utf8"));
  assert.equal(artifact.schemaVersion, "tad_os_frontchain_candidate_salvage_shortlist_v1");
  assert.equal(artifact.summary.directCompilationCount, 1);
  assert.equal(artifact.directCompilationCandidates.length, 1);
  assert.equal(artifact.summary.topRecommendation, "candidate_compilation_available");
});
