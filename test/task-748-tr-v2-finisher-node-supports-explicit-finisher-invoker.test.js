"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { runFinisherNode } = require("../modules/tr-v2/run-finisher-node");

function structuredOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "task748.finisher.output",
    sourceSetId: "task748.finisher.source_set",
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
    finisherCard: {
      schemaVersion: "tad_os_finisher_card_v2",
      nodeId: "tr-v2.finisher",
      generationObligations: {
        schemaVersion: "tad_os_generation_obligations_test_v1",
        source: {
          sourceRef: "pack.generation",
          sourceSetId: "task748.finisher.source_set"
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
          sourceSetId: "task748.finisher.source_set"
        },
        requiredPointIds: ["point_food_origin"],
        blockingIssueTypes: ["missing_required_point"]
      },
      modelMessageContract: {
        source: "pack_policy",
        formalObligationConsumption: {
          sectionKeys: ["formal_obligations"]
        },
        messages: [{ role: "user", content: "formal_obligations={}" }]
      },
      structuredOutputContract: structuredOutputContract(),
      deliveryDecision: {
        source: "pack_policy",
        mode: "diagnostic_delivery"
      },
      failurePolicy: {
        source: "pack_policy"
      }
    }
  };
}

test("task_748 tr-v2 finisher 节点支持显式 finisherInvoker 并返回 execution result", async () => {
  const bundleV2 = buildBundleV2();
  let capturedInput = null;
  const currentDraft = {
    title: "{食品安全提醒}",
    body: "放学前提醒大家，吃东西前先洗手，再看清食品来源。",
    sections: []
  };
  const firstDraftExecutionResult = {
    status: "executed",
    generatedDraft: {
      title: "{食品安全提醒}",
      body: "放学前提醒大家，吃东西前先洗手。",
      sections: []
    }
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
  const repairExecutionResult = {
    status: "executed",
    repairedDraft: currentDraft
  };

  const result = await runFinisherNode({
    runtimeExecutionBundleV2: bundleV2,
    currentDraft,
    firstDraftExecutionResult,
    draftCheckExecutionResult,
    repairExecutionResult,
    finisherInvoker: async (input) => {
      capturedInput = input;
      return {
        modelOutput: {
          finalDraft: {
            title: "{食品安全提醒}",
            body: "放学前提醒大家，吃东西前先洗手，再看清食品来源，不买不明食品。",
            sections: [],
            channels: ["formal"]
          }
        },
        routeMeta: {
          ok: true,
          elapsedMs: 144
        },
        finisherRequest: {
          provider: "formal-mainline-finisher",
          modelName: "finisher-model",
          finisherMode: "diagnostic_delivery"
        }
      };
    }
  });

  assert.equal(result.status, "executed");
  assert.equal(result.cardPresent, true);
  assert.equal(result.finalDraft?.title, "{食品安全提醒}");
  assert.deepEqual(result.finalDraft?.channels, ["formal"]);
  assert.equal(result.finisherRequest?.provider, "formal-mainline-finisher");
  assert.equal(result.finisherResponse?.elapsedMs, 144);
  assert.equal(capturedInput?.nodeId, "tr-v2.finisher");
  assert.equal("runtimeExecutionBundleV2" in (capturedInput || {}), false);
  assert.equal(capturedInput?.nodeRuntimeConfig ?? null, null);
  assert.ok(capturedInput?.generationContract);
  assert.ok(capturedInput?.validationContract);
  assert.ok(capturedInput?.deliveryDecision);
  assert.deepEqual(capturedInput?.currentDraft, currentDraft);
  assert.deepEqual(capturedInput?.firstDraftExecutionResult, firstDraftExecutionResult);
  assert.deepEqual(capturedInput?.draftCheckExecutionResult, draftCheckExecutionResult);
  assert.deepEqual(capturedInput?.repairExecutionResult, repairExecutionResult);
});

test("task_748 tr-v2 finisher 拒绝把纯文本偷偷包装成 finalDraft", async () => {
  const result = await runFinisherNode({
    runtimeExecutionBundleV2: buildBundleV2(),
    currentDraft: {
      title: "{食品安全提醒}",
      body: "先洗手，再看清食品来源。",
      sections: []
    },
    finisherInvoker: async () => ({
      modelOutput: "{食品安全提醒}\n先洗手，再看清食品来源。",
      routeMeta: {
        ok: true,
        elapsedMs: 30
      }
    })
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_final_draft");
  assert.equal(result.failureReason, "invalid_final_draft_schema");
  assert.ok(result.missingContracts.includes("modelOutput.object"));
});

test("task_748 tr-v2 finisher 在 structured output 双来源冲突时直接失败", () => {
  const bundleV2 = buildBundleV2();
  bundleV2.finisherCard.nodeRuntimeConfig = {
    structuredOutput: {
      ...structuredOutputContract(),
      policyId: "task748.finisher.output.conflict"
    }
  };

  const result = runFinisherNode({
    runtimeExecutionBundleV2: bundleV2,
    currentDraft: {
      title: "{食品安全提醒}",
      body: "先洗手，再看清食品来源。",
      sections: []
    }
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "structured_output_contract_conflict");
  assert.equal(result.failureReason, "structured_output_contract_conflict");
});
