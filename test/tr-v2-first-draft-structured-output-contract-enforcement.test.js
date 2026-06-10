"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { runFirstDraftNode } = require("../modules/tr-v2/run-first-draft-node");

function buildModelMessageContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_message_contract_test_v1",
    contractId: "tr_v2_first_draft.message",
    sourceSetId: "tr_v2_first_draft.source_set",
    systemMessage: "execute formal contract",
    formalObligationConsumption: {
      sectionKeys: ["generation_obligations", "output_contract"]
    },
    sectionOrder: ["generation_obligations", "output_contract"],
    rendererPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
      policyId: "tr_v2_first_draft.renderer",
      sourceSetId: "tr_v2_first_draft.source_set",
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
    policyId: "tr_v2_first_draft.output",
    sourceSetId: "tr_v2_first_draft.source_set",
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
        },
        metadata: {
          type: "object"
        }
      },
      additionalProperties: true
    }
  };
}

function buildPlainTextOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "tr_v2_first_draft.output.text",
    sourceSetId: "tr_v2_first_draft.source_set",
    outputMode: "plain_text",
    responseFormat: "text",
    strict: false
  };
}

function buildCoercibleTitleBodyOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "tr_v2_first_draft.output.coercible",
    sourceSetId: "tr_v2_first_draft.source_set",
    outputMode: "structured_json",
    responseFormat: "json_schema",
    providerOptions: {
      textCoercion: {
        mode: "brace_title_body_or_json_string"
      }
    },
    responseSchema: {
      type: "object",
      required: ["title", "body"],
      properties: {
        title: { type: "string", minLength: 1 },
        body: {
          type: "string",
          minLength: 1,
          pattern: "^(?!\\s*\\{)[\\s\\S]+$"
        }
      },
      additionalProperties: true
    }
  };
}

function buildBundle({ structuredOutputContract = buildStructuredOutputContract() } = {}) {
  return {
    schemaVersion: "tad_os_runtime_execution_bundle_v2",
    firstDraftCard: {
      schemaVersion: "tad_os_first_draft_card_v2",
      nodeId: "tr-v2.first_draft",
      packSelectionRef: "active_context_v2:test",
      requestAdaptationRef: "active_context_v2:test",
      generationObligations: {
        source: {
          sourceSetId: "tr_v2_first_draft.source_set",
          sourceRef: "card.generation"
        },
        requiredCorePoints: [
          {
            pointId: "point.required",
            semanticLabel: "提醒先洗手"
          }
        ],
        optionalSupportPoints: [],
        outputContract: {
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
        source: "card.fact_requirements",
        requiredFactIds: ["fact:handwash"]
      },
      admittedFacts: {
        source: "card.admitted_facts",
        admittedFacts: [
          {
            factId: "fact:handwash",
            factType: "generic_fact",
            generationAllowed: true
          }
        ]
      },
      outputContract: {
        titleInstruction: "标题直接点明主题",
        targetLengthRange: [20, 40],
        maxActionPointCount: 1
      },
      structuredOutputContract
    },
    draftCheckCard: {
      schemaVersion: "tad_os_draft_check_card_v2",
      nodeId: "tr-v2.draft_check",
      validationObligations: {
        source: {
          sourceSetId: "tr_v2_first_draft.source_set",
          sourceRef: "card.validation"
        },
        requiredPointIds: ["point.required"]
      },
      validationPolicy: {
        source: "pack_policy",
        version: "validation-card"
      }
    },
    finisherCard: {
      schemaVersion: "tad_os_finisher_card_v2",
      nodeId: "tr-v2.finisher",
      deliveryDecision: {
        source: "pack_policy",
        schemaVersion: "delivery-card"
      }
    }
  };
}

test("tr-v2 first-draft 在 schema 合法时执行成功", async () => {
  const result = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle(),
    providerInvoker: async () => ({
      modelOutput: {
        title: "{食品安全提醒}",
        body: "同学们，吃东西前先洗手，不买来源不明的小食品。",
        sections: [],
        metadata: {
          lane: "formal"
        }
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.failureClass, null);
  assert.equal(result.failureReason, null);
  assert.equal(result.generatedDraft?.body.includes("先洗手"), true);
});

test("tr-v2 first-draft 在文本输出合同下允许 provider 直接返回自然正文", async () => {
  const result = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle({
      structuredOutputContract: buildPlainTextOutputContract()
    }),
    providerInvoker: async () => ({
      modelOutput: {
        body: "小朋友们，今天下雨路滑，过马路慢一点，别追跑打闹。",
        metadata: {
          adapterNote: "provider_returned_text_not_json"
        }
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 9
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.failureClass, null);
  assert.equal(result.generatedDraft?.body.includes("今天下雨路滑"), true);
});

test("tr-v2 first-draft 在文本输出合同下接受 generatedDraft 包装对象", async () => {
  const result = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle({
      structuredOutputContract: buildPlainTextOutputContract()
    }),
    providerInvoker: async () => ({
      modelOutput: {
        generatedDraft: {
          body: "小朋友们，先把最容易出危险的地方记住，过路口先看清再走。"
        }
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 8
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.failureClass, null);
  assert.equal(result.generatedDraft?.body.includes("最容易出危险"), true);
});

test("tr-v2 first-draft 在 schema 不合法时必须 failed", async () => {
  const result = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle(),
    providerInvoker: async () => ({
      modelOutput: {
        title: "{食品安全提醒}",
        sections: []
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_generated_draft");
  assert.equal(result.failureReason, "invalid_generated_draft_schema");
  assert.ok(result.missingContracts.includes("responseSchema.required.body"));
});

test("tr-v2 first-draft 在结构化合同下收到纯文本时必须 failed，不能偷偷包装成 draft", async () => {
  const result = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle(),
    providerInvoker: async () => ({
      modelOutput: "{路上安全记心上}\n小朋友们，过路口先看清再走。",
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "invalid_generated_draft");
  assert.equal(result.failureReason, "invalid_generated_draft_schema");
  assert.ok(result.missingContracts.includes("modelOutput.object"));
});

test("tr-v2 first-draft 仅在 pack 显式声明文本归一化时拆出 title/body", async () => {
  const plainTextResult = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle({
      structuredOutputContract: buildCoercibleTitleBodyOutputContract()
    }),
    providerInvoker: async () => ({
      modelOutput: "{路上安全记心上}\n小朋友们，过路口先看清再走。",
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 12
      }
    })
  });
  const jsonStringResult = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle({
      structuredOutputContract: buildCoercibleTitleBodyOutputContract()
    }),
    providerInvoker: async () => ({
      modelOutput: {
        body: "{\"title\":\"{食品安全提醒}\",\"body\":\"同学们，入口的东西先看清。\"}}"
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 12
      }
    })
  });

  assert.equal(plainTextResult.status, "executed");
  assert.equal(plainTextResult.generatedDraft.title, "{路上安全记心上}");
  assert.equal(plainTextResult.generatedDraft.body, "小朋友们，过路口先看清再走。");
  assert.equal(jsonStringResult.status, "executed");
  assert.equal(jsonStringResult.generatedDraft.title, "{食品安全提醒}");
  assert.equal(jsonStringResult.generatedDraft.body, "同学们，入口的东西先看清。");
});

test("tr-v2 first-draft 显式文本归一化可处理 title/body 半坏 JSON 字符串", async () => {
  const result = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle({
      structuredOutputContract: buildCoercibleTitleBodyOutputContract()
    }),
    providerInvoker: async () => ({
      modelOutput: {
        body: "{\"title\":\"{消防安全提醒},\"body\":\"同学们，打火机和火柴不能拿来玩。\"}}"
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.generatedDraft.title, "{消防安全提醒}");
  assert.equal(result.generatedDraft.body, "同学们，打火机和火柴不能拿来玩。");
});

test("tr-v2 first-draft 显式文本归一化可处理 title 正常但 body 被再次包成 JSON 字符串", async () => {
  const result = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle({
      structuredOutputContract: buildCoercibleTitleBodyOutputContract()
    }),
    providerInvoker: async () => ({
      modelOutput: {
        title: "{交通安全提醒}",
        body: "{\"body\":\"同学们，过路口先看清再走，别和车抢。\"}"
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.generatedDraft.title, "{交通安全提醒}");
  assert.equal(result.generatedDraft.body, "同学们，过路口先看清再走，别和车抢。");
});

test("tr-v2 first-draft 会把双重转义换行正规化回真实分段", async () => {
  const result = await runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle(),
    providerInvoker: async () => ({
      modelOutput: {
        title: "{周五安全提醒}",
        body: "第一段\\\\n\\\\n第二段",
        sections: []
      },
      routeMeta: {
        ok: true,
        httpStatus: 200,
        elapsedMs: 12
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.generatedDraft.title, "{周五安全提醒}");
  assert.equal(result.generatedDraft.body, "第一段\n\n第二段");
});

test("tr-v2 first-draft 缺少 structured output contract 时显式失败且不调用 provider", () => {
  let invoked = false;

  const result = runFirstDraftNode({
    runtimeExecutionBundleV2: buildBundle({
      structuredOutputContract: null
    }),
    providerInvoker() {
      invoked = true;
      return {
        modelOutput: {
          title: "{不会执行}",
          body: "不会执行",
          sections: []
        },
        routeMeta: {
          ok: true
        }
      };
    }
  });

  assert.equal(invoked, false);
  assert.equal(result.status, "failed");
  assert.equal(result.failureClass, "missing_generated_draft_output_contract");
  assert.equal(result.failureReason, "missing_generated_draft_output_contract");
});
