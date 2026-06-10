"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { runFinisherNode } = require("../modules/tr-v2/run-finisher-node");

function braceTitleWrapperPolicy() {
  return {
    required: true,
    left: "{",
    right: "}",
    label: "test_brace_title"
  };
}

function structuredOutputContract(requestId) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: `test.finisher.structured_output.${requestId}`,
    sourceSetId: `source_set.${requestId}`,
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

function buildBundleV2(requestId) {
  const source = {
    sourceRef: `pack.test.${requestId}`,
    sourceSetId: `source_set.${requestId}`
  };

  return {
    schemaVersion: "tad_os_runtime_execution_bundle_v2",
    activeContextRef: `active_context_v2:${requestId}`,
    sourceRefs: [source.sourceRef],
    finisherCard: {
      schemaVersion: "tad_os_finisher_card_v2",
      nodeId: "tr-v2.finisher",
      deliveryDecision: {
        source: "pack_policy",
        mode: "release_after_validation"
      },
      finisherPolicy: {
        source: "pack_policy",
        mode: "finalize"
      },
      readinessPolicy: {
        source: "pack_policy",
        mode: "ready"
      },
      generationObligations: {
        source
      },
      validationObligations: {
        source
      },
      structuredOutputContract: structuredOutputContract(requestId)
    }
  };
}

test("task_750 tr-v2 finisher execution result schema 稳定", () => {
  const result = runFinisherNode({
    runtimeExecutionBundleV2: buildBundleV2("task750_finisher_schema")
  });

  for (const field of [
    "schemaVersion",
    "nodeId",
    "status",
    "cardPresent",
    "policyPresent",
    "deliveryDecision",
    "finisherContract",
    "inputSourceTrace",
    "finisherRequest",
    "finisherResponse",
    "finalDraft",
    "failureClass",
    "failureReason",
    "source"
  ]) {
    assert.ok(Object.prototype.hasOwnProperty.call(result, field), `${field} should exist on finisher execution result`);
  }

  assert.equal(result.schemaVersion, "tad_os_tr_v2_finisher_execution_result_v1");
  assert.equal(result.nodeId, "tr-v2.finisher");
  assert.equal(result.status, "execution_not_configured");
});

test("task_750 tr-v2 finisher 接受合同声明的 finalDraft 包装对象", async () => {
  const result = await runFinisherNode({
    runtimeExecutionBundleV2: buildBundleV2("task750_finisher_wrapped_final_draft"),
    finisherInvoker: async () => ({
      modelOutput: {
        finalDraft: {
          title: "{通用提醒}",
          body: "请记住这几条安全要求。",
          sections: []
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.finalDraft.title, "{通用提醒}");
  assert.equal(result.finalDraft.body, "请记住这几条安全要求。");
});

test("task_750 tr-v2 finisher 会把明显弱化的标题后缀收掉，而不是继续带着弱标题过后置检查", async () => {
  const bundle = buildBundleV2("task750_finisher_title_quality_normalize");
  bundle.finisherCard.nodeRuntimeConfig = {
    source: "pack_policy",
    mode: "deterministic_finalize",
    executionMode: "deterministic_finalize"
  };
  bundle.finisherCard.generationObligations = {
    source: {
      sourceRef: "pack.test.task750_finisher_title_quality_normalize",
      sourceSetId: "source_set.task750_finisher_title_quality_normalize"
    },
    outputContract: {
      titleWrapperPolicy: braceTitleWrapperPolicy(),
      titleExample: "{假期前，先把最容易出险的地方看清}",
      titleQualityPolicy: {
        required: true,
        minInnerLength: 6,
        repairTrimSuffixes: ["提醒"],
        disallowedInnerSuffixes: [
          "安全提醒",
          "安全提示",
          "要点提醒",
          "重点提醒"
        ],
        preferredExamples: ["{假期前，先把最容易出险的地方看清}"]
      }
    }
  };

  const result = await runFinisherNode({
    runtimeExecutionBundleV2: bundle,
    currentDraft: {
      title: "{降雨天校园出行三类核心安全要点提醒}",
      body: "同学们，今天先把几个核心安全边界讲清楚。"
    }
  });

  assert.equal(result.status, "executed");
  assert.equal(result.finalDraft.title, "{降雨天校园出行三类核心安全要点}");
  assert.equal(result.finalDraft.body, "同学们，今天先把几个核心安全边界讲清楚。");
});

test("task_750 tr-v2 finisher 在 finalDraft 缺 title 时按合同失败，不从正文推断标题", async () => {
  const result = await runFinisherNode({
    runtimeExecutionBundleV2: buildBundleV2("task750_finisher_split_title_from_body"),
    finisherInvoker: async () => ({
      modelOutput: {
        finalDraft: {
          body: "上下学路上安全提醒\n小朋友们，先把最容易出危险的地方记住。\n过路口先看清再走。",
          sections: []
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_final_draft");
  assert.equal(result.failureReason, "invalid_final_draft_schema");
  assert.ok(result.missingContracts.includes("responseSchema.properties.finalDraft.required.title"));
});

test("task_750 tr-v2 finisher 在 title 为空字符串时不从正文拆分中文花括号标题首行", async () => {
  const result = await runFinisherNode({
    runtimeExecutionBundleV2: buildBundleV2("task750_finisher_split_braced_title_from_body"),
    finisherInvoker: async () => ({
      modelOutput: {
        finalDraft: {
          title: "",
          body: "{离水边远一点 出事会找人}\n小朋友们，看到水边先把脚步收住。\n有人落水先喊人。",
          sections: []
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.finalDraft.title, "");
  assert.equal(result.finalDraft.body, "{离水边远一点 出事会找人}\n小朋友们，看到水边先把脚步收住。\n有人落水先喊人。");
});

test("task_750 tr-v2 finisher 在 title 为空字符串时不从正文拆分带标点的中文花括号标题首行", async () => {
  const result = await runFinisherNode({
    runtimeExecutionBundleV2: buildBundleV2("task750_finisher_split_braced_title_with_punctuation"),
    finisherInvoker: async () => ({
      modelOutput: {
        finalDraft: {
          title: "",
          body: "{当场安全提醒：心理健康部分}\n同学们，今天我们专门讲一下心理健康提醒。\n心里不舒服要早点说。",
          sections: []
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.finalDraft.title, "");
  assert.equal(result.finalDraft.body, "{当场安全提醒：心理健康部分}\n同学们，今天我们专门讲一下心理健康提醒。\n心里不舒服要早点说。");
});

test("task_750 tr-v2 finisher 不把 title/body/sections 写死成唯一合法 finalDraft 形态", async () => {
  const bundle = buildBundleV2("task750_finisher_generic_shape");
  bundle.finisherCard.structuredOutputContract.responseSchema.properties.finalDraft = {
    type: "object",
    required: ["content"],
    properties: {
      content: { type: "string" }
    },
    additionalProperties: true
  };

  const result = await runFinisherNode({
    runtimeExecutionBundleV2: bundle,
    finisherInvoker: async () => ({
      modelOutput: {
        finalDraft: {
          content: "请记住这几条安全要求。"
        }
      },
      routeMeta: {
        ok: true,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.finalDraft.content, "请记住这几条安全要求。");
});

test("task_750 tr-v2 finisher 不把结构化包装 JSON 字符串当正文放行", async () => {
  const result = await runFinisherNode({
    runtimeExecutionBundleV2: buildBundleV2("task750_finisher_reject_json_body"),
    finisherInvoker: async () => ({
      finalDraft: {
        body: "{\"finalDraft\":{\"title\":\"{通用提醒}\",\"body\":\"请记住这几条安全要求。\"}}}",
        sections: []
      },
      routeMeta: {
        ok: true,
        elapsedMs: 10
      }
    })
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_final_draft");
  assert.equal(result.failureReason, "invalid_final_draft_schema");
  assert.ok(result.missingContracts.includes("responseSchema.properties.finalDraft.required.title"));
});

test("task_750 tr-v2 finisher 不再把 deliveryDraft 静默改名为 finalDraft", async () => {
  const result = await runFinisherNode({
    runtimeExecutionBundleV2: buildBundleV2("task750_finisher_reject_delivery_draft_alias"),
    finisherInvoker: async () => ({
      modelOutput: {
        deliveryDraft: {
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

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_final_draft");
  assert.equal(result.failureReason, "invalid_final_draft_schema");
  assert.ok(result.missingContracts.includes("responseSchema.required.finalDraft"));
});

test("task_750 tr-v2 deterministic finisher 在无 LLM invoker 时执行确定性整理", async () => {
  const bundle = buildBundleV2("task750_finisher_deterministic_mode");
  bundle.finisherCard.runtimeStrategyPack = {
    source: "pack_policy",
    schemaVersion: "tad_os_runtime_strategy_pack_v1",
    policyId: "test.runtime_strategy_pack.task750_finisher_deterministic_mode",
    sourceSetId: "source_set.task750_finisher_deterministic_mode",
    nodeStrategies: {
      finisher: {
        source: "pack_policy",
        mode: "deterministic"
      }
    },
    delivery: {
      source: "pack_policy",
      mode: "strict_block"
    },
    guardrail: {
      source: "pack_policy",
      mode: "strict_post_finisher_check"
    }
  };
  bundle.finisherCard.nodeRuntimeConfig = {
    source: "runtime_strategy_pack",
    runtimeStrategySource: "pack_policy",
    mode: "deterministic"
  };

  const result = await runFinisherNode({
    runtimeExecutionBundleV2: bundle,
    currentDraft: {
      title: "  {通用提醒}  ",
      body: "第一行\r\n\r\n\r\n第二行  ",
      sections: [
        {
          title: "  第一段  ",
          body: "  请记住安全要求。  "
        }
      ]
    }
  });

  assert.equal(result.status, "executed");
  assert.equal(result.finisherRequest?.finisherMode, "deterministic");
  assert.equal(result.finisherRequest?.provider, "deterministic");
  assert.equal(result.finalDraft?.title, "{通用提醒}");
  assert.equal(result.finalDraft?.body, "第一行\n\n第二行");
  assert.equal(result.finalDraft?.sections?.[0]?.title, "第一段");
  assert.equal(result.finalDraft?.sections?.[0]?.body, "请记住安全要求。");
});

test("task_750 tr-v2 deterministic finisher 会按输出合同补齐花括号标题并移除正文重复标题", async () => {
  const bundle = buildBundleV2("task750_finisher_deterministic_brace_title");
  bundle.finisherCard.runtimeStrategyPack = {
    source: "pack_policy",
    schemaVersion: "tad_os_runtime_strategy_pack_v1",
    policyId: "test.runtime_strategy_pack.task750_finisher_deterministic_brace_title",
    sourceSetId: "source_set.task750_finisher_deterministic_brace_title",
    nodeStrategies: {
      finisher: {
        source: "pack_policy",
        mode: "deterministic"
      }
    }
  };
  bundle.finisherCard.nodeRuntimeConfig = {
    source: "runtime_strategy_pack",
    runtimeStrategySource: "pack_policy",
    mode: "deterministic"
  };
  bundle.finisherCard.generationObligations = {
    source: {
      sourceRef: "pack.test.task750_finisher_deterministic_brace_title",
      sourceSetId: "source_set.task750_finisher_deterministic_brace_title"
    },
    outputContract: {
      titleWrapperPolicy: braceTitleWrapperPolicy()
    }
  };

  const result = await runFinisherNode({
    runtimeExecutionBundleV2: bundle,
    currentDraft: {
      title: "交通安全要记牢",
      body: "交通安全要记牢\n同学们，今天我们来讲交通安全。\n过路口先停一下，看清楚再走。"
    }
  });

  assert.equal(result.status, "executed");
  assert.equal(result.finalDraft?.title, "{交通安全要记牢}");
  assert.equal(
    result.finalDraft?.body,
    "同学们，今天我们来讲交通安全。\n过路口先停一下，看清楚再走。"
  );
});

test("task_750 tr-v2 deterministic finisher 不猜修坏掉的多层标题包裹", async () => {
  const bundle = buildBundleV2("task750_finisher_deterministic_brace_title");
  bundle.finisherCard.runtimeStrategyPack = {
    source: "pack_policy",
    schemaVersion: "tad_os_runtime_strategy_pack_v1",
    policyId: "test.runtime_strategy_pack.task750_finisher_deterministic_brace_title_nested",
    sourceSetId: "source_set.task750_finisher_deterministic_brace_title_nested",
    nodeStrategies: {
      finisher: {
        source: "pack_policy",
        mode: "deterministic"
      }
    }
  };
  bundle.finisherCard.nodeRuntimeConfig = {
    source: "runtime_strategy_pack",
    runtimeStrategySource: "pack_policy",
    mode: "deterministic"
  };
  bundle.finisherCard.generationObligations = {
    source: {
      sourceRef: "pack.test.task750_finisher_deterministic_brace_title_nested",
      sourceSetId: "source_set.task750_finisher_deterministic_brace_title_nested"
    },
    outputContract: {
      titleWrapperPolicy: braceTitleWrapperPolicy()
    }
  };

  const result = await runFinisherNode({
    runtimeExecutionBundleV2: bundle,
    currentDraft: {
      title: "{{交通安全要记牢}",
      body: "交通安全要记牢\n同学们，今天我们来讲交通安全。\n过路口先停一下，看清楚再走。"
    }
  });

  assert.equal(result.status, "executed");
  assert.equal(result.finalDraft?.title, "{{交通安全要记牢}");
});

test("task_750 tr-v2 finisher 拒绝不符合 Pack finalDraft 包装合同的裸正文", async () => {
  const result = await runFinisherNode({
    runtimeExecutionBundleV2: buildBundleV2("task750_finisher_reject_bare_body"),
    finisherInvoker: async () => ({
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
  assert.equal(result.failureClass, "invalid_final_draft");
  assert.equal(result.failureReason, "invalid_final_draft_schema");
  assert.ok(result.missingContracts.includes("responseSchema.required.finalDraft"));
});
