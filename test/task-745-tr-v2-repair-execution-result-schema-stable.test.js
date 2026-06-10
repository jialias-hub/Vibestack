"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { runRepairNode } = require("../modules/tr-v2/run-repair-node");

function structuredRepairOutputContract(requestId) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: `test.repair.structured_output.${requestId}`,
    sourceSetId: `source_set.${requestId}`,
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
            sections: { type: "array", items: { type: "object" } }
          },
          additionalProperties: true
        }
      },
      additionalProperties: true
    },
    strict: true
  };
}

function buildStrictRepairBundleV2(requestId) {
  const source = {
    sourceRef: `pack.test.${requestId}`,
    sourceSetId: `source_set.${requestId}`
  };

  return {
    schemaVersion: "tad_os_runtime_execution_bundle_v2",
    activeContextRef: `active_context_v2:${requestId}`,
    sourceRefs: [source.sourceRef],
    repairCard: {
      schemaVersion: "tad_os_repair_card_v2",
      nodeId: "tr-v2.repair",
      repairPolicy: {
        source: "pack_policy",
        maxRounds: 1
      },
      repairContract: {
        source: "pack_policy"
      },
      failurePolicy: {
        source: "pack_policy"
      },
      runtimeStrategyPack: {
        source: "pack_policy",
        schemaVersion: "tad_os_runtime_strategy_pack_v1",
        policyId: `test.repair.runtime_strategy_pack.${requestId}`,
        sourceSetId: `source_set.${requestId}`,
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
      generationObligations: {
        source
      },
      validationObligations: {
        source
      },
      structuredOutputContract: structuredRepairOutputContract(requestId),
      nodeRuntimeConfig: {
        syncRepairAllowed: true
      }
    }
  };
}

test("task_745 tr-v2 repair execution result schema 稳定", () => {
  const result = runRepairNode({
    runtimeExecutionBundleV2: buildStrictRepairBundleV2("task745_repair_schema")
  });

  for (const field of [
    "schemaVersion",
    "nodeId",
    "status",
    "cardPresent",
    "repairDecision",
    "repairContract",
    "inputSourceTrace",
    "repairRequest",
    "repairResponse",
    "repairedDraft",
    "draftCheck",
    "repairDraftCheck",
    "postRepairCheck",
    "checkResult",
    "failureClass",
    "failureReason",
    "source"
  ]) {
    assert.ok(Object.prototype.hasOwnProperty.call(result, field), `${field} should exist on repair execution result`);
  }

  assert.equal(result.schemaVersion, "tad_os_tr_v2_repair_execution_result_v1");
  assert.equal(result.nodeId, "tr-v2.repair");
  assert.equal(result.status, "execution_not_configured");
});

test("task_745 tr-v2 repair 接受合同声明的 repairedDraft 包装对象", async () => {
  const result = await runRepairNode({
    runtimeExecutionBundleV2: buildStrictRepairBundleV2("task745_repair_wrapped_draft"),
    repairInvoker: async () => ({
      modelOutput: {
        repairedDraft: {
          title: "{通用提醒}",
          body: "请记住这几条安全要求。",
          sections: []
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.repairedDraft.title, "{通用提醒}");
  assert.equal(result.repairedDraft.body, "请记住这几条安全要求。");
  assert.equal(result.draftCheck, null);
  assert.equal(result.repairDraftCheck, null);
  assert.equal(result.postRepairCheck, null);
  assert.equal(result.checkResult, null);
});

test("task_745 tr-v2 repair 保留 Pack 声明并返回的修复后清检结果", async () => {
  const bundle = buildStrictRepairBundleV2("task745_repair_clear_check_passthrough");
  bundle.repairCard.structuredOutputContract.responseSchema.properties.repairDraftCheck = {
    type: "object",
    required: ["checkResult"],
    properties: {
      checkResult: {
        type: "object",
        required: ["status", "issues"],
        properties: {
          status: { type: "string" },
          issues: { type: "array", items: { type: "object" } },
          blockingIssueCount: { type: "number" }
        },
        additionalProperties: true
      }
    },
    additionalProperties: true
  };

  const result = await runRepairNode({
    runtimeExecutionBundleV2: bundle,
    repairInvoker: async () => ({
      modelOutput: {
        repairedDraft: {
          title: "{通用提醒}",
          body: "请记住这几条安全要求。",
          sections: []
        },
        repairDraftCheck: {
          checkResult: {
            status: "pass",
            issues: [],
            blockingIssueCount: 0
          }
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.deepEqual(result.repairDraftCheck, {
    checkResult: {
      status: "pass",
      issues: [],
      issueCount: 0,
      blockingIssueCount: 0,
      repairInstruction: "",
      repairInstructionPresent: false
    }
  });
});

test("task_745 tr-v2 repair 会用 issue 明细归一化 repairDraftCheck 的阻断字段", async () => {
  const bundle = buildStrictRepairBundleV2("task745_repair_clear_check_normalized");
  bundle.repairCard.structuredOutputContract.responseSchema.properties.repairDraftCheck = {
    type: "object",
    required: ["checkResult"],
    properties: {
      checkResult: {
        type: "object",
        required: ["status", "issues"],
        properties: {
          status: { type: "string" },
          issues: { type: "array", items: { type: "object" } },
          issueCount: { type: "number" },
          blockingIssueCount: { type: "number" },
          repairInstruction: { type: "string" },
          repairInstructionPresent: { type: "boolean" }
        },
        additionalProperties: true
      }
    },
    additionalProperties: true
  };

  const result = await runRepairNode({
    runtimeExecutionBundleV2: bundle,
    repairInvoker: async () => ({
      modelOutput: {
        repairedDraft: {
          title: "{通用提醒}",
          body: "请记住这几条安全要求。"
        },
        repairDraftCheck: {
          checkResult: {
            status: "fail",
            issues: [
              {
                issueType: "missing_required_point",
                severity: "blocking",
                repairHint: "请把必要动作点补完整。"
              }
            ],
            issueCount: 0,
            blockingIssueCount: 0,
            repairInstruction: "1. 请把必要动作点补完整。",
            repairInstructionPresent: true
          }
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.repairDraftCheck.checkResult.issueCount, 1);
  assert.equal(result.repairDraftCheck.checkResult.blockingIssueCount, 1);
  assert.equal(result.repairDraftCheck.checkResult.issues[0].blocksDirectPass, true);
});

test("task_745 tr-v2 repair 在 repairedDraft 缺 title 时按合同失败，不从正文推断标题", async () => {
  const result = await runRepairNode({
    runtimeExecutionBundleV2: buildStrictRepairBundleV2("task745_repair_split_title_from_body"),
    repairInvoker: async () => ({
      modelOutput: {
        repairedDraft: {
          body: "上下学路上安全提醒\n小朋友们，先把最容易出危险的地方记住。\n过路口先看清再走。",
          sections: []
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_repaired_draft");
  assert.equal(result.failureReason, "invalid_repaired_draft_schema");
  assert.ok(result.missingContracts.includes("responseSchema.properties.repairedDraft.required.title"));
});

test("task_745 tr-v2 repair 在 title 为空字符串时不从正文拆分中文花括号标题首行", async () => {
  const result = await runRepairNode({
    runtimeExecutionBundleV2: buildStrictRepairBundleV2("task745_repair_split_braced_title_from_body"),
    repairInvoker: async () => ({
      modelOutput: {
        repairedDraft: {
          title: "",
          body: "{离水边远一点 出事会找人}\n小朋友们，看到水边先把脚步收住。\n有人落水先喊人。",
          sections: []
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.repairedDraft.title, "");
  assert.equal(result.repairedDraft.body, "{离水边远一点 出事会找人}\n小朋友们，看到水边先把脚步收住。\n有人落水先喊人。");
});

test("task_745 tr-v2 repair 在 title 为空字符串时不从正文拆分带标点的中文花括号标题首行", async () => {
  const result = await runRepairNode({
    runtimeExecutionBundleV2: buildStrictRepairBundleV2("task745_repair_split_braced_title_with_punctuation"),
    repairInvoker: async () => ({
      modelOutput: {
        repairedDraft: {
          title: "",
          body: "{当场安全提醒：心理健康部分}\n同学们，今天我们专门讲一下心理健康提醒。\n心里不舒服要早点说。",
          sections: []
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.repairedDraft.title, "");
  assert.equal(result.repairedDraft.body, "{当场安全提醒：心理健康部分}\n同学们，今天我们专门讲一下心理健康提醒。\n心里不舒服要早点说。");
});

test("task_745 tr-v2 repair 不把 title/body/sections 写死成唯一合法 draft 形态", async () => {
  const bundle = buildStrictRepairBundleV2("task745_repair_generic_shape");
  bundle.repairCard.structuredOutputContract.responseSchema.properties.repairedDraft = {
    type: "object",
    required: ["content"],
    properties: {
      content: { type: "string" }
    },
    additionalProperties: true
  };

  const result = await runRepairNode({
    runtimeExecutionBundleV2: bundle,
    repairInvoker: async () => ({
      modelOutput: {
        repairedDraft: {
          content: "请记住这几条安全要求。"
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.repairedDraft.content, "请记住这几条安全要求。");
});

test("task_745 tr-v2 repair 拒绝不符合 Pack repairedDraft 包装合同的裸正文", async () => {
  const result = await runRepairNode({
    runtimeExecutionBundleV2: buildStrictRepairBundleV2("task745_repair_reject_bare_body"),
    repairInvoker: async () => ({
      modelOutput: {
        title: "{通用提醒}",
        body: "请记住这几条安全要求。",
        sections: []
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_repaired_draft");
  assert.equal(result.failureReason, "invalid_repaired_draft_schema");
  assert.ok(result.missingContracts.includes("responseSchema.required.repairedDraft"));
});

test("task_745 tr-v2 repair 拒绝把纯文本偷偷包装成 repairedDraft", async () => {
  const result = await runRepairNode({
    runtimeExecutionBundleV2: buildStrictRepairBundleV2("task745_repair_reject_raw_text"),
    repairInvoker: async () => ({
      modelOutput: "{通用提醒}\n请记住这几条安全要求。",
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_repaired_draft");
  assert.equal(result.failureReason, "invalid_repaired_draft_schema");
  assert.ok(result.missingContracts.includes("modelOutput.object"));
});

test("task_745 tr-v2 repair 不把结构化包装 JSON 字符串当正文放行", async () => {
  const result = await runRepairNode({
    runtimeExecutionBundleV2: buildStrictRepairBundleV2("task745_repair_reject_json_body"),
    repairInvoker: async () => ({
      repairedDraft: {
        body: "{\"repairedDraft\":{\"title\":\"{通用提醒}\",\"body\":\"请记住这几条安全要求。\"}}}",
        sections: []
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_repaired_draft");
  assert.equal(result.failureReason, "invalid_repaired_draft_schema");
  assert.ok(result.missingContracts.includes("responseSchema.properties.repairedDraft.required.title"));
});
