"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { runRuntimeV2FormalMainlineChain } = require("../modules/tr-v2/orchestrator");

function buildModelMessageContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_message_contract_test_v1",
    contractId: "tr_v2_short_circuit.message",
    sourceSetId: "tr_v2_short_circuit.source_set",
    systemMessage: "execute formal contract",
    formalObligationConsumption: {
      sectionKeys: ["generation_obligations", "output_contract"]
    },
    sectionOrder: ["generation_obligations", "output_contract"],
    rendererPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
      policyId: "tr_v2_short_circuit.renderer",
      sourceSetId: "tr_v2_short_circuit.source_set",
      rendererMode: "generic_task_brief",
      sectionTitleStyle: "plain",
      sectionSeparator: "\n\n",
      arraySeparator: "、",
      requiredSections: ["generation_obligations", "output_contract"],
      sectionRenderers: [
        {
          sectionId: "generation_obligations",
          title: "generation_obligations",
          itemPath: "generation_obligations.required",
          itemPrefix: "- ",
          itemFields: [
            { path: "coreMeaning" }
          ],
          itemTemplate: "{{coreMeaning}}"
        },
        {
          sectionId: "output_contract",
          title: "output_contract",
          path: "output_contract.titleInstruction"
        }
      ]
    }
  };
}

function buildStructuredOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "tr_v2_short_circuit.output",
    sourceSetId: "tr_v2_short_circuit.source_set",
    outputMode: "structured_json",
    responseFormat: "json_schema",
    responseSchema: {
      type: "object",
      required: ["title", "body", "sections"],
      properties: {
        title: { type: "string" },
        body: { type: "string" },
        sections: {
          type: "array",
          items: { type: "object" }
        }
      },
      additionalProperties: true
    }
  };
}

function buildCheckStructuredOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "tr_v2_short_circuit.check_output",
    sourceSetId: "tr_v2_short_circuit.source_set",
    outputMode: "structured_json",
    responseFormat: "json_schema",
    responseSchema: {
      type: "object",
      required: ["status", "issues"],
      properties: {
        status: {
          type: "string",
          enum: ["pass", "fail"]
        },
        issues: {
          type: "array",
          items: { type: "object" }
        }
      },
      additionalProperties: true
    }
  };
}

function buildBundle() {
  const source = {
    sourceRef: "pack.test.short_circuit",
    sourceSetId: "tr_v2_short_circuit.source_set"
  };

  return {
    schemaVersion: "tad_os_runtime_execution_bundle_v2",
    activeContextRef: "active_context_v2:test",
    sourceRefs: [source.sourceRef],
    firstDraftCard: {
      schemaVersion: "tad_os_first_draft_card_v2",
      nodeId: "tr-v2.first_draft",
      generationObligations: {
        source,
        requiredCorePoints: [
          {
            pointId: "point.required",
            semanticLabel: "提醒先洗手"
          }
        ],
        optionalSupportPoints: [],
        outputContract: {
          titleInstruction: "标题直接点明主题",
          targetLengthRange: [20, 40],
          maxActionPointCount: 1
        }
      },
      promptMaterialPlan: {
        source: "pack_policy",
        schemaVersion: "tad_os_prompt_material_plan_v2",
        modelMessageContract: buildModelMessageContract()
      },
      factRequirements: {
        source: "pack_policy",
        requiredFactIds: []
      },
      admittedFacts: {
        source: "pack_policy",
        admittedFacts: []
      },
      outputContract: {
        titleInstruction: "标题直接点明主题",
        targetLengthRange: [20, 40],
        maxActionPointCount: 1
      },
      structuredOutputContract: buildStructuredOutputContract()
    },
    repairCard: {
      schemaVersion: "tad_os_repair_card_v2",
      nodeId: "tr-v2.repair",
      nodeRuntimeConfig: {
        syncRepairAllowed: true,
        maxRounds: 2,
        activationPolicy: {
          statuses: ["fail"],
          issueCountFields: ["blockingIssueCount"],
          requiresRepairInstruction: false
        }
      },
      repairContract: {
        source: "pack_policy"
      },
      generationObligations: {
        source,
        requiredCorePoints: [
          {
            pointId: "point.required",
            semanticLabel: "提醒先洗手"
          }
        ],
        outputContract: {
          titleFormat: "brace_theme_plain_text"
        }
      },
      validationObligations: {
        source,
        requiredPointIds: ["point.required"]
      },
      structuredOutputContract: {
        source: "pack_policy",
        schemaVersion: "tad_os_structured_output_contract_test_v1",
        policyId: "tr_v2_short_circuit.repair_output",
        sourceSetId: source.sourceSetId,
        outputMode: "structured_json",
        responseFormat: "json_schema",
        responseSchema: {
          type: "object",
          required: ["repairedDraft", "repairDraftCheck"],
          properties: {
            repairedDraft: {
              type: "object",
              required: ["title", "body"],
              properties: {
                title: { type: "string" },
                body: { type: "string" }
              },
              additionalProperties: true
            },
            repairDraftCheck: {
              type: "object",
              required: ["checkResult"],
              properties: {
                checkResult: {
                  type: "object",
                  required: ["status", "issues"],
                  properties: {
                    status: { type: "string" },
                    issues: { type: "array", items: { type: "object" } }
                  },
                  additionalProperties: true
                }
              },
              additionalProperties: true
            }
          },
          additionalProperties: true
        }
      }
    },
    draftCheckCard: {
      schemaVersion: "tad_os_draft_check_card_v2",
      nodeId: "tr-v2.draft_check",
      generationObligations: {
        source,
        requiredCorePoints: [
          {
            pointId: "point.required",
            semanticLabel: "提醒先洗手"
          }
        ],
        optionalSupportPoints: [],
        outputContract: {
          titleInstruction: "标题直接点明主题",
          targetLengthRange: [20, 40],
          maxActionPointCount: 1
        }
      },
      validationObligations: {
        source,
        requiredPointIds: ["point.required"],
        requiredPoints: [
          {
            pointId: "point.required",
            coreMeaning: "提醒先洗手"
          }
        ]
      },
      validationPolicy: {
        source: "pack_policy",
        modelMessageContract: {
          source: "pack_policy",
          schemaVersion: "tad_os_model_message_contract_test_v1",
          contractId: "tr_v2_short_circuit.checker_message",
          sourceSetId: source.sourceSetId,
          systemMessage: "checker",
          formalObligationConsumption: {
            sectionKeys: ["current_draft"]
          },
          sectionOrder: ["current_draft"],
          rendererPolicy: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
            policyId: "tr_v2_short_circuit.checker_renderer",
            sourceSetId: source.sourceSetId,
            rendererMode: "generic_task_brief",
            sectionTitleStyle: "plain",
            sectionSeparator: "\n\n",
            arraySeparator: "、",
            requiredSections: ["current_draft"],
            sectionRenderers: [
              {
                sectionId: "current_draft",
                title: "current_draft",
                fields: [
                  { path: "currentDraft.body", label: "body" }
                ]
              }
            ]
          }
        }
      },
      structuredOutputContract: buildCheckStructuredOutputContract()
    },
    finisherCard: {
      schemaVersion: "tad_os_finisher_card_v2",
      nodeId: "tr-v2.finisher",
      deliveryDecision: {
        source: "pack_policy",
        mode: "release_after_validation"
      },
      structuredOutputContract: {
        source: "pack_policy",
        schemaVersion: "tad_os_structured_output_contract_test_v1",
        policyId: "tr_v2_short_circuit.finisher_output",
        sourceSetId: source.sourceSetId,
        outputMode: "structured_json",
        responseFormat: "json_schema",
        responseSchema: {
          type: "object",
          required: ["finalDraft"],
          properties: {
            finalDraft: {
              type: "object",
              required: ["title", "body"],
              properties: {
                title: { type: "string" },
                body: { type: "string" }
              },
              additionalProperties: true
            }
          },
          additionalProperties: true
        }
      }
    },
    runtimeStrategyPack: {
      source: "pack_policy",
      schemaVersion: "tad_os_runtime_strategy_pack_v1",
      policyId: "tr_v2_short_circuit.runtime_strategy_pack",
      sourceSetId: source.sourceSetId,
      recovery: {
        source: "pack_policy",
        onSchemaFailure: "retry_repair_once",
        maxRepairRounds: 2
      }
    }
  };
}

test("tr-v2 主链在 firstDraft schema 失败时会转入 repair 并继续完成", async () => {
  let checkerInvoked = false;
  let repairInvoked = false;

  const result = await runRuntimeV2FormalMainlineChain({
    runtimeExecutionBundleV2: buildBundle(),
    providerInvoker: async () => ({
      modelOutput: {
        title: "{只有标题}"
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 11
      }
    }),
    checkerInvoker: async () => {
      checkerInvoked = true;
      return {
        checkResult: {
          status: "pass",
          issues: []
        },
        routeMeta: {
          ok: true,
          elapsedMs: 5
        }
      };
    },
    repairInvoker: async () => {
      repairInvoked = true;
      return {
        modelOutput: {
          repairedDraft: {
            title: "{食品安全提醒}",
            body: "同学们，吃东西前先洗手，不买来源不明的小食品。"
          },
          repairDraftCheck: {
            checkResult: {
              status: "pass",
              issues: []
            }
          }
        },
        routeMeta: {
          ok: true,
          httpStatus: 200,
          elapsedMs: 9
        }
      };
    },
    finisherInvoker: async () => ({
      modelOutput: {
        finalDraft: {
          title: "{食品安全提醒}",
          body: "同学们，吃东西前先洗手，不买来源不明的小食品。"
        }
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 8
      }
    })
  });

  assert.equal(checkerInvoked, true);
  assert.equal(repairInvoked, true);
  assert.equal(result.status, "completed");
  assert.equal(result.failureStage, null);
  assert.equal(result.failureReason, null);
  assert.equal(result.nodeResults.firstDraft.status, "failed");
  assert.equal(result.nodeResults.draftCheck.status, "executed");
  assert.equal(result.nodeResults.repair.status, "executed");
  assert.equal(result.nodeResults.finisher.status, "executed");
  assert.equal(result.nodeResults.finisher.finalDraft.title, "{食品安全提醒}");
});

test("tr-v2 主链在异步多轮 repair 下会继续修到 pass", async () => {
  let checkerInvoked = 0;
  let repairInvoked = 0;

  const result = await runRuntimeV2FormalMainlineChain({
    runtimeExecutionBundleV2: buildBundle(),
    providerInvoker: async () => ({
      modelOutput: {
        title: "{只有标题}"
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 11
      }
    }),
    checkerInvoker: async () => {
      checkerInvoked += 1;
      return {
        checkResult: {
          status: "pass",
          issues: []
        },
        routeMeta: {
          ok: true,
          elapsedMs: 5
        }
      };
    },
    repairInvoker: async () => {
      repairInvoked += 1;
      if (repairInvoked === 1) {
        return {
          modelOutput: {
            repairedDraft: {
              title: "{食品安全提醒}",
              body: "同学们，先洗手。"
            },
            repairDraftCheck: {
              status: "executed",
              checkResult: {
                status: "fail",
                issues: [
                  {
                    issueType: "missing_required_point",
                    severity: "blocking",
                    blocksDirectPass: true,
                    repairHint: "把不买来源不明的小食品补进去。"
                  }
                ]
              }
            }
          },
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 9
          }
        };
      }

      return {
        modelOutput: {
          repairedDraft: {
            title: "{食品安全提醒}",
            body: "同学们，吃东西前先洗手，不买来源不明的小食品。"
          },
          repairDraftCheck: {
            checkResult: {
              status: "pass",
              issues: []
            }
          }
        },
        routeMeta: {
          ok: true,
          httpStatus: 200,
          elapsedMs: 9
        }
      };
    },
    finisherInvoker: async () => ({
      modelOutput: {
        finalDraft: {
          title: "{食品安全提醒}",
          body: "同学们，吃东西前先洗手，不买来源不明的小食品。"
        }
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 8
      }
    })
  });

  assert.equal(repairInvoked, 2);
  assert.equal(checkerInvoked, 1);
  assert.equal(result.status, "completed");
  assert.equal(result.failureStage, null);
  assert.equal(result.nodeResults.repair.status, "executed");
  assert.equal(result.nodeResults.repair.repairRoundCount, 2);
  assert.equal(result.nodeResults.finisher.finalDraft.title, "{食品安全提醒}");
});
