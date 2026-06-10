"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { runRepairNode } = require("../modules/tr-v2/run-repair-node");

function structuredOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "task743.repair.output",
    sourceSetId: "task743.repair.source_set",
    outputMode: "structured_json",
    responseFormat: "json_schema",
    responseSchema: {
      type: "object",
      required: ["repairedDraft"],
      properties: {
        repairedDraft: {
          type: "object",
          required: ["title", "body"],
          properties: {
            title: { type: "string" },
            body: { type: "string" },
            sections: { type: "array", items: { type: "object" } },
            channels: { type: "array", items: { type: "string" } }
          },
          additionalProperties: true
        }
      },
      additionalProperties: true
    },
    strict: true
  };
}

function buildBundleV2() {
  return {
    schemaVersion: "tad_os_runtime_execution_bundle_v2",
    repairCard: {
      schemaVersion: "tad_os_repair_card_v2",
      nodeId: "tr-v2.repair",
      generationObligations: {
        schemaVersion: "tad_os_generation_obligations_test_v1",
        source: {
          sourceRef: "pack.generation",
          sourceSetId: "task743.repair.source_set"
        },
        requiredCorePoints: [
          {
            pointId: "point_food_origin",
            coreMeaning: "不买来源不明食品"
          }
        ],
        outputContract: {
          titleFormat: "brace_theme_plain_text"
        }
      },
      validationObligations: {
        schemaVersion: "tad_os_validation_obligations_test_v1",
        source: {
          sourceRef: "pack.validation",
          sourceSetId: "task743.repair.source_set"
        },
        requiredPointIds: ["point_food_origin"],
        blockingIssueTypes: ["missing_required_point"]
      },
      repairPolicy: {
        source: "pack_policy",
        modelMessageContract: {
          source: "pack_policy",
          formalObligationConsumption: {
            sectionKeys: ["formal_obligations"]
          },
          messages: [{ role: "user", content: "formal_obligations={}" }]
        },
        maxRounds: 1
      },
      failurePolicy: {
        source: "pack_policy"
      },
      runtimeStrategyPack: {
        source: "pack_policy",
        schemaVersion: "tad_os_runtime_strategy_pack_v1",
        policyId: "task743.repair.strategy_pack",
        sourceSetId: "task743.repair.source_set",
        nodeStrategies: {
          repair: {
            source: "pack_policy",
            mode: "targeted_revision",
            maxRounds: 1
          }
        },
        recovery: {
          source: "pack_policy",
          repairEnabled: true,
          maxRepairRounds: 1
        },
        transitionPolicy: {
          source: "pack_policy",
          repairTriggerStatuses: ["fail"]
        },
        latencyTargets: {
          source: "pack_policy",
          syncRepairBudgetMs: 6000
        }
      },
      structuredOutputContract: structuredOutputContract(),
      nodeRuntimeConfig: {
        syncRepairAllowed: true
      }
    }
  };
}

test("task_743 tr-v2 repair 节点支持显式 repairInvoker 并返回 execution result", async () => {
  const bundleV2 = buildBundleV2();
  let capturedInput = null;
  const currentDraft = {
    title: "{食品安全提醒}",
    body: "放学前提醒大家，吃东西前先洗手。",
    sections: []
  };
  const firstDraftExecutionResult = {
    status: "executed",
    generatedDraft: currentDraft
  };
  const draftCheckExecutionResult = {
    status: "executed",
    checkResult: {
      status: "needs_repair",
      blockingIssueCount: 1,
      issues: [
        {
          issueType: "missing_required_point",
          blocksDirectPass: true
        }
      ]
    }
  };

  const result = await runRepairNode({
    runtimeExecutionBundleV2: bundleV2,
    currentDraft,
    firstDraftExecutionResult,
    draftCheckExecutionResult,
    repairInvoker: async (input) => {
      capturedInput = input;
      return {
        modelOutput: {
          repairedDraft: {
            title: "{食品安全提醒}",
            body: "放学前提醒大家，吃东西前先洗手，不买来源不明食品。",
            sections: [],
            channels: ["repair_lane"]
          }
        },
        routeMeta: {
          ok: true,
          elapsedMs: 132
        },
        repairRequest: {
          provider: "formal-mainline-repair",
          modelName: "repair-model",
          repairMode: "restricted_partial"
        }
      };
    }
  });

  assert.equal(result.status, "executed");
  assert.equal(result.cardPresent, true);
  assert.equal(result.repairedDraft?.title, "{食品安全提醒}");
  assert.deepEqual(result.repairedDraft?.channels, ["repair_lane"]);
  assert.equal(result.repairRequest?.provider, "formal-mainline-repair");
  assert.equal(result.repairResponse?.elapsedMs, 132);
  assert.equal(capturedInput?.nodeId, "tr-v2.repair");
  assert.equal("runtimeExecutionBundleV2" in (capturedInput || {}), false);
  assert.deepEqual(capturedInput?.nodeRuntimeConfig || null, {
    syncRepairAllowed: true
  });
  assert.ok(capturedInput?.generationContract);
  assert.ok(capturedInput?.validationContract);
  assert.ok(capturedInput?.repairDecision);
  assert.deepEqual(capturedInput?.currentDraft, currentDraft);
  assert.deepEqual(capturedInput?.firstDraftExecutionResult, firstDraftExecutionResult);
  assert.deepEqual(capturedInput?.draftCheckExecutionResult, draftCheckExecutionResult);
});

test("task_743 tr-v2 repair 在 structured output 双来源冲突时直接失败", () => {
  const bundleV2 = buildBundleV2();
  bundleV2.repairCard.nodeRuntimeConfig = {
    ...bundleV2.repairCard.nodeRuntimeConfig,
    structuredOutput: {
      ...structuredOutputContract(),
      policyId: "task743.repair.output.conflict"
    }
  };

  const result = runRepairNode({
    runtimeExecutionBundleV2: bundleV2
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "structured_output_contract_conflict");
  assert.equal(result.failureReason, "structured_output_contract_conflict");
});
