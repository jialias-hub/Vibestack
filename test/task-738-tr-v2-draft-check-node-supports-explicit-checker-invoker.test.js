"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { runDraftCheckNode } = require("../modules/tr-v2/run-draft-check-node");

function structuredOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "task738.draft_check.output",
    sourceSetId: "task738_source_set",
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
          items: {
            type: "object",
            required: ["issueType", "blocksDirectPass", "repairHint"],
            properties: {
              issueType: { type: "string" },
              blocksDirectPass: { type: "boolean" },
              repairHint: { type: "string" }
            },
            additionalProperties: true
          }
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
    draftCheckCard: {
      schemaVersion: "tad_os_draft_check_card_v2",
      nodeId: "tr-v2.draft_check",
      generationObligations: {
        source: {
          sourceRef: "pack.generation",
          sourceSetId: "task738:set"
        },
        requiredCorePoints: [
          {
            pointId: "point_a",
            coreMeaning: "补上 point_a 对应的提醒句。"
          }
        ]
      },
      validationObligations: {
        source: {
          sourceRef: "pack.validation",
          sourceSetId: "task738:set"
        },
        requiredPointIds: ["point_a"]
      },
      validationPolicy: {
        source: "pack_policy",
        modelMessageContract: {
          source: "pack_policy",
          formalObligationConsumption: {
            sectionKeys: ["validation_obligations"]
          },
          messages: [{ role: "user", content: "validation_obligations={}" }]
        }
      },
      structuredOutputContract: structuredOutputContract()
    }
  };
}

test("task_738 tr-v2 draft-check 节点支持显式 checkerInvoker 并返回 execution result", async () => {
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

  const result = await runDraftCheckNode({
    runtimeExecutionBundleV2: bundleV2,
    currentDraft,
    firstDraftExecutionResult,
    checkerInvoker: async (input) => {
      capturedInput = input;
      return {
        checkResult: {
          status: "fail",
          issues: [
            {
              issueType: "missing_required_point",
              blocksDirectPass: true,
              repairHint: "补上 point_a 对应的提醒句。",
              source: "provider"
            }
          ],
          repairInstruction: {
            mode: "issue_scoped_patch",
            targetIssueTypes: ["missing_required_point"]
          }
        },
        routeMeta: {
          ok: true,
          elapsedMs: 123
        },
        checkerRequest: {
          checkerName: "formal-mainline-checker",
          checkMode: "policy_validation"
        }
      };
    }
  });

  assert.equal(result.status, "executed");
  assert.equal(result.cardPresent, true);
  assert.equal(result.checkResult?.status, "fail");
  assert.equal(result.checkResult?.issueCount, 1);
  assert.equal(result.checkResult?.issues?.[0]?.repairHint, "补上 point_a 对应的提醒句。");
  assert.deepEqual(result.checkResult?.repairInstruction, {
    mode: "issue_scoped_patch",
    targetIssueTypes: ["missing_required_point"]
  });
  assert.equal(result.checkerRequest?.checkerName, "formal-mainline-checker");
  assert.equal(result.checkerResponse?.elapsedMs, 123);
  assert.equal(capturedInput?.nodeId, "tr-v2.draft_check");
  assert.equal("runtimeExecutionBundleV2" in (capturedInput || {}), false);
  assert.ok(capturedInput?.generationContract);
  assert.ok(capturedInput?.validationContract);
  assert.ok(capturedInput?.checkContract);
  assert.deepEqual(capturedInput?.currentDraft, currentDraft);
  assert.deepEqual(capturedInput?.firstDraftExecutionResult, firstDraftExecutionResult);
  assert.equal(capturedInput?.nodeRuntimeConfig ?? null, null);
});

test("task_738 tr-v2 draft-check 在 structured output 双来源冲突时直接失败", () => {
  const bundleV2 = buildBundleV2();
  bundleV2.draftCheckCard.nodeRuntimeConfig = {
    structuredOutput: {
      ...structuredOutputContract(),
      policyId: "task738.draft_check.output.conflict"
    }
  };

  const result = runDraftCheckNode({
    runtimeExecutionBundleV2: bundleV2,
    currentDraft: {
      title: "{食品安全提醒}",
      body: "提醒大家洗手。"
    }
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "structured_output_contract_conflict");
  assert.equal(result.failureReason, "structured_output_contract_conflict");
});
