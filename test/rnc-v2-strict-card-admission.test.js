"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildRuntimeExecutionBundleV2 } = require("../modules/rnc-v2");

const SOURCE_SET_ID = "test_rnc_strict_source_set";

function buildStructuredOutputContract(nodeName) {
  const responseSchema = nodeName === "draft_check"
    ? {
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
    : {
      type: "object",
      properties: {
        status: { type: "string" }
      },
      additionalProperties: true
    };

  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: `test.structured_output.${nodeName}`,
    sourceSetId: SOURCE_SET_ID,
    outputMode: "structured_json",
    responseFormat: "json_schema",
    responseSchema
  };
}

function buildRendererPolicy(policyId) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
    policyId,
    sourceSetId: SOURCE_SET_ID,
    rendererMode: "structured_task_brief",
    sectionTitleStyle: "plain",
    sectionSeparator: "\n\n",
    arraySeparator: "\n",
    requiredSections: ["formal"],
    sectionRenderers: [
      {
        sectionId: "formal",
        title: "Formal",
        text: "Follow the declared formal contract."
      }
    ]
  };
}

function buildNodeRuntimePolicy() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_node_runtime_policy_test_v1",
    policyId: "test.node_runtime",
    sourceSetId: SOURCE_SET_ID,
    firstDraft: {
      provider: "pack_provider",
      modelName: "first_draft_model",
      timeoutMs: 1200,
      maxTokens: 240,
      structuredOutput: buildStructuredOutputContract("first_draft")
    },
    draftCheck: {
      provider: "pack_provider",
      modelName: "draft_check_model",
      timeoutMs: 900,
      maxTokens: 160,
      structuredOutput: buildStructuredOutputContract("draft_check")
    },
    repair: {
      provider: "pack_provider",
      modelName: "repair_model",
      timeoutMs: 1000,
      maxTokens: 180,
      structuredOutput: buildStructuredOutputContract("repair")
    },
    finisher: {
      provider: "pack_provider",
      modelName: "finisher_model",
      timeoutMs: 800,
      maxTokens: 140,
      structuredOutput: buildStructuredOutputContract("finisher")
    }
  };
}

function buildRuntimeStrategyPack(overrides = {}) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_runtime_strategy_pack_test_v1",
    policyId: "test.runtime_strategy_pack",
    sourceSetId: SOURCE_SET_ID,
    nodeStrategies: {
      firstDraft: {
        source: "pack_policy",
        provider: "pack_provider",
        modelName: "first_draft_model",
        timeoutMs: 1200,
        maxTokens: 240,
        mode: "structured_generation",
        structuredOutput: buildStructuredOutputContract("first_draft")
      },
      draftCheck: {
        source: "pack_policy",
        provider: "pack_provider",
        modelName: "draft_check_model",
        timeoutMs: 900,
        maxTokens: 160,
        mode: "structured_validation",
        structuredOutput: buildStructuredOutputContract("draft_check")
      },
      repair: {
        source: "pack_policy",
        provider: "pack_provider",
        modelName: "repair_model",
        timeoutMs: 1000,
        maxTokens: 180,
        mode: "targeted_revision",
        maxRounds: 1,
        activationPolicy: {
          statuses: ["fail"],
          issueCountFields: ["blockingIssueCount"]
        },
        structuredOutput: buildStructuredOutputContract("repair")
      },
      finisher: {
        source: "pack_policy",
        provider: "pack_provider",
        modelName: "finisher_model",
        timeoutMs: 800,
        maxTokens: 140,
        mode: "deterministic_finalize",
        structuredOutput: buildStructuredOutputContract("finisher")
      }
    },
    guardrail: {
      source: "pack_policy",
      mode: "strict_block"
    },
    delivery: {
      source: "pack_policy",
      mode: "strict_block"
    },
    latency: {
      source: "pack_policy",
      profile: "standard"
    },
    latencyTargets: {
      source: "pack_policy",
      syncRepairBudgetMs: 6000
    },
    outputContract: {
      source: "pack_policy",
      mode: "strict_structured_output"
    },
    recovery: {
      source: "pack_policy",
      mode: "repair_before_block"
      ,
      repairEnabled: true,
      maxRepairRounds: 1
    },
    transitionPolicy: {
      source: "pack_policy",
      repairTriggerStatuses: ["fail"]
    },
    ...overrides
  };
}

test("rnc-v2 只为具备正式合同的节点生成卡并准确汇总 bundleSummary", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      schemaVersion: "tad_os_active_context_v2",
      contextId: "active_context_v2:rnc_strict_partial",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: "rnc_strict_partial:source_set"
          },
          outputContract: {
            titleFormat: "plain_text"
          }
        },
        validationObligations: {
          source: {
            sourceSetId: "rnc_strict_partial:source_set"
          }
        },
        promptMaterialPlan: {
          schemaVersion: "tad_os_prompt_material_plan_v2",
          source: "pack_policy",
          policyId: "test.prompt_material.partial",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.first_draft.message.partial",
            sourceSetId: SOURCE_SET_ID,
            systemMessage: "follow contract",
            sectionOrder: ["generation_obligations"],
            rendererPolicy: buildRendererPolicy("test.first_draft_renderer")
          }
        },
        nodeRuntimePolicy: buildNodeRuntimePolicy(),
        runtimeStrategyPack: buildRuntimeStrategyPack(),
        validationPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_validation_policy_test_v1",
          policyId: "test.validation.partial",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.draft_check.message.partial",
            sourceSetId: SOURCE_SET_ID,
            formalObligationConsumption: {
              sectionKeys: ["validation_obligations"]
            },
            messages: [{ role: "user", content: "validation_obligations={}" }],
            rendererPolicy: buildRendererPolicy("test.draft_check_renderer")
          },
          strictness: "delivery_ready"
        }
      }
    }
  });

  assert.ok(bundleV2.firstDraftCard);
  assert.ok(bundleV2.draftCheckCard);
  assert.equal(bundleV2.repairCard, undefined);
  assert.equal(bundleV2.finisherCard, undefined);
  assert.equal(bundleV2.bundleSummary.bundlePresent, false);
  assert.equal(bundleV2.bundleSummary.cardCount, 2);
  assert.deepEqual(bundleV2.bundleSummary.cardNames, [
    "firstDraftCard",
    "draftCheckCard"
  ]);
  assert.deepEqual(bundleV2.bundleSummary.missingCardNames, [
    "repairCard",
    "finisherCard"
  ]);
});

test("rnc-v2 只有真实存在的合同来源才写入诊断字段", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      schemaVersion: "tad_os_active_context_v2",
      contextId: "active_context_v2:rnc_strict_sources",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: "rnc_strict_sources:source_set"
          },
          outputContract: {
            titleFormat: "plain_text"
          }
        },
        validationObligations: {
          source: {
            sourceSetId: "rnc_strict_sources:source_set"
          }
        },
        promptMaterialPlan: {
          schemaVersion: "tad_os_prompt_material_plan_v2",
          source: "pack_policy",
          policyId: "test.prompt_material.sources",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.first_draft.message.sources",
            sourceSetId: SOURCE_SET_ID,
            systemMessage: "follow contract",
            sectionOrder: ["generation_obligations"],
            rendererPolicy: buildRendererPolicy("test.first_draft_renderer")
          }
        },
        validationPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_validation_policy_test_v1",
          policyId: "test.validation.sources",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.draft_check.message.sources",
            sourceSetId: SOURCE_SET_ID,
            formalObligationConsumption: {
              sectionKeys: ["validation_obligations"]
            },
            messages: [{ role: "user", content: "validation_obligations={}" }],
            rendererPolicy: buildRendererPolicy("test.draft_check_renderer")
          },
          strictness: "delivery_ready"
        },
        nodeRuntimePolicy: buildNodeRuntimePolicy(),
        runtimeStrategyPack: buildRuntimeStrategyPack(),
        repairPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_repair_policy_test_v1",
          policyId: "test.repair.sources",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.repair.message.sources",
            sourceSetId: SOURCE_SET_ID,
            formalObligationConsumption: {
              sectionKeys: ["formal_obligations"]
            },
            messages: [{ role: "user", content: "formal_obligations={}" }],
            rendererPolicy: buildRendererPolicy("test.repair_renderer")
          },
          mode: "restricted_partial"
        },
        failurePolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_failure_policy_test_v1",
          policyId: "test.failure.sources",
          sourceSetId: SOURCE_SET_ID,
          providerFailureStatus: "retainable"
        },
        latencyProfile: {
          source: "pack_policy",
          schemaVersion: "tad_os_latency_profile_test_v1",
          policyId: "test.latency.sources",
          sourceSetId: SOURCE_SET_ID,
          syncRepairBudgetMs: 6000
        },
        syncRepairPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_sync_repair_policy_test_v1",
          policyId: "test.sync_repair.sources",
          sourceSetId: SOURCE_SET_ID,
          enabled: true
        },
        deliveryDecision: {
          source: "pack_policy",
          schemaVersion: "tad_os_delivery_decision_test_v1",
          decisionId: "test.delivery.sources",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.finisher.message.sources",
            sourceSetId: SOURCE_SET_ID,
            formalObligationConsumption: {
              sectionKeys: ["formal_obligations"]
            },
            messages: [{ role: "user", content: "formal_obligations={}" }],
            rendererPolicy: buildRendererPolicy("test.finisher_renderer")
          }
        }
      }
    }
  });

  assert.equal(
    bundleV2.firstDraftCard.promptContractSummary.promptMaterialSource,
    "pack_policy"
  );
  assert.equal(
    bundleV2.repairCard.diagnostics.repairPolicySource,
    "pack_policy"
  );
  assert.equal(
    bundleV2.repairCard.diagnostics.failurePolicySource,
    "pack_policy"
  );
  assert.equal(bundleV2.repairCard.diagnostics.runtimeStrategyPackSource, "pack_policy");
  assert.equal(bundleV2.repairCard.latencyProfile ?? null, null);
  assert.equal(bundleV2.repairCard.syncRepairPolicy ?? null, null);
});

test("rnc-v2 deterministic finisher 不强依赖 renderer 与 LLM 运行时字段", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      schemaVersion: "tad_os_active_context_v2",
      contextId: "active_context_v2:rnc_deterministic_finisher",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: SOURCE_SET_ID
          }
        },
        validationObligations: {
          source: {
            sourceSetId: SOURCE_SET_ID
          }
        },
        failurePolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_failure_policy_test_v1",
          policyId: "test.failure.deterministic_finisher",
          sourceSetId: SOURCE_SET_ID
        },
        nodeRuntimePolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_node_runtime_policy_test_v1",
          policyId: "test.node_runtime.deterministic_finisher",
          sourceSetId: SOURCE_SET_ID,
          finisher: {
            structuredOutput: buildStructuredOutputContract("finisher")
          }
        },
        runtimeStrategyPack: buildRuntimeStrategyPack({
          nodeStrategies: {
            finisher: {
              source: "pack_policy",
              mode: "deterministic",
              structuredOutput: buildStructuredOutputContract("finisher")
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
        }),
        deliveryDecision: {
          source: "pack_policy",
          schemaVersion: "tad_os_delivery_decision_v2",
          decisionId: "test.delivery.deterministic_finisher",
          sourceSetId: SOURCE_SET_ID
        }
      }
    }
  });

  assert.ok(bundleV2.finisherCard);
  assert.equal(bundleV2.finisherCard.nodeRuntimeConfig.mode, "deterministic");
  assert.equal(bundleV2.finisherCard.runtimeStrategyPack.delivery.mode, "strict_block");
  assert.equal(bundleV2.finisherCard.runtimeStrategyPack.guardrail.mode, "strict_post_finisher_check");
  assert.equal(bundleV2.finisherCard.finisherStrategy ?? null, null);
  assert.equal(bundleV2.finisherCard.deliveryPolicy ?? null, null);
  assert.equal(bundleV2.finisherCard.guardrailPolicy ?? null, null);
  assert.equal(bundleV2.finisherCard.modelMessageContract ?? null, null);
  assert.equal(bundleV2.bundleSummary.missingContracts.includes("finisherModelMessageContract"), false);
  assert.equal(bundleV2.bundleSummary.missingContracts.includes("runtimeStrategyPack.nodeStrategies.finisher.provider"), false);
});

test("rnc-v2 finisher card 直接消费 runtimeStrategyPack 的 delivery 与 guardrail", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      schemaVersion: "tad_os_active_context_v2",
      contextId: "active_context_v2:rnc_runtime_strategy_pack_finisher",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: SOURCE_SET_ID
          }
        },
        validationObligations: {
          source: {
            sourceSetId: SOURCE_SET_ID
          }
        },
        failurePolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_failure_policy_test_v1",
          policyId: "test.failure.runtime_strategy_pack_finisher",
          sourceSetId: SOURCE_SET_ID
        },
        runtimeStrategyPack: {
          source: "pack_policy",
          schemaVersion: "tad_os_runtime_strategy_pack_v1",
          policyId: "test.runtime_strategy_pack.finisher",
          sourceSetId: SOURCE_SET_ID,
          nodeStrategies: {
            finisher: {
              source: "pack_policy",
              mode: "deterministic",
              provider: "pack_provider",
              modelName: "finisher_model",
              timeoutMs: 800,
              maxTokens: 140,
              structuredOutput: buildStructuredOutputContract("finisher")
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
        },
        deliveryDecision: {
          source: "pack_policy",
          schemaVersion: "tad_os_delivery_decision_v2",
          decisionId: "test.delivery.runtime_strategy_pack_finisher",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.finisher.message.runtime_strategy_pack_finisher",
            sourceSetId: SOURCE_SET_ID,
            formalObligationConsumption: {
              sectionKeys: ["formal_obligations"]
            },
            messages: [{ role: "user", content: "formal_obligations={}" }],
            rendererPolicy: buildRendererPolicy("test.finisher_renderer.runtime_strategy_pack_finisher")
          }
        }
      }
    }
  });

  assert.ok(bundleV2.finisherCard);
  assert.equal(bundleV2.finisherCard.nodeRuntimeConfig.mode, "deterministic");
  assert.equal(bundleV2.finisherCard.runtimeStrategyPack.delivery.mode, "strict_block");
  assert.equal(bundleV2.finisherCard.runtimeStrategyPack.guardrail.mode, "strict_post_finisher_check");
  assert.equal(bundleV2.finisherCard.finisherStrategy ?? null, null);
  assert.equal(bundleV2.finisherCard.deliveryPolicy ?? null, null);
  assert.equal(bundleV2.finisherCard.guardrailPolicy ?? null, null);
});

test("rnc-v2 finisher card 忽略策略包里的旧别名字段，只认正式 runtimeStrategyPack 字段", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      schemaVersion: "tad_os_active_context_v2",
      contextId: "active_context_v2:rnc_runtime_strategy_pack_alias_ignored",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: SOURCE_SET_ID
          }
        },
        validationObligations: {
          source: {
            sourceSetId: SOURCE_SET_ID
          }
        },
        failurePolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_failure_policy_test_v1",
          policyId: "test.failure.runtime_strategy_pack_alias_ignored",
          sourceSetId: SOURCE_SET_ID
        },
        runtimeStrategyPack: {
          source: "pack_policy",
          schemaVersion: "tad_os_runtime_strategy_pack_v1",
          policyId: "test.runtime_strategy_pack.alias_ignored",
          sourceSetId: SOURCE_SET_ID,
          nodeStrategies: {
            finisher: {
              source: "pack_policy",
              mode: "deterministic",
              provider: "pack_provider",
              modelName: "finisher_model",
              timeoutMs: 800,
              maxTokens: 140,
              structuredOutput: buildStructuredOutputContract("finisher")
            }
          },
          finisherPolicy: {
            source: "pack_policy",
            mode: "llm_finalize"
          },
          delivery: {
            source: "pack_policy",
            mode: "strict_block"
          },
          deliveryPolicy: {
            source: "pack_policy",
            mode: "return_usable_with_diagnostics"
          },
          guardrail: {
            source: "pack_policy",
            mode: "strict_post_finisher_check"
          },
          guardrailPolicy: {
            source: "pack_policy",
            mode: "skip_post_finisher_check"
          }
        },
        deliveryDecision: {
          source: "pack_policy",
          schemaVersion: "tad_os_delivery_decision_v2",
          decisionId: "test.delivery.runtime_strategy_pack_alias_ignored",
          sourceSetId: SOURCE_SET_ID
        }
      }
    }
  });

  assert.ok(bundleV2.finisherCard);
  assert.equal(bundleV2.finisherCard.nodeRuntimeConfig.mode, "deterministic");
  assert.equal(bundleV2.finisherCard.runtimeStrategyPack.delivery.mode, "strict_block");
  assert.equal(bundleV2.finisherCard.runtimeStrategyPack.guardrail.mode, "strict_post_finisher_check");
  assert.equal(bundleV2.finisherCard.finisherStrategy ?? null, null);
  assert.equal(bundleV2.finisherCard.deliveryPolicy ?? null, null);
  assert.equal(bundleV2.finisherCard.guardrailPolicy ?? null, null);
});

test("rnc-v2 节点卡运行参数与 structuredOutput 都优先采用 runtimeStrategyPack", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      schemaVersion: "tad_os_active_context_v2",
      contextId: "active_context_v2:rnc_runtime_strategy_pack_node_override",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: SOURCE_SET_ID
          },
          outputContract: {
            titleFormat: "plain_text"
          }
        },
        validationObligations: {
          source: {
            sourceSetId: SOURCE_SET_ID
          }
        },
        promptMaterialPlan: {
          schemaVersion: "tad_os_prompt_material_plan_v2",
          source: "pack_policy",
          policyId: "test.prompt_material.runtime_strategy_pack_override",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.first_draft.message.runtime_strategy_pack_override",
            sourceSetId: SOURCE_SET_ID,
            systemMessage: "follow contract",
            sectionOrder: ["generation_obligations"],
            rendererPolicy: buildRendererPolicy("test.first_draft_renderer.runtime_strategy_pack_override")
          }
        },
        validationPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_validation_policy_test_v1",
          policyId: "test.validation.runtime_strategy_pack_override",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.draft_check.message.runtime_strategy_pack_override",
            sourceSetId: SOURCE_SET_ID,
            formalObligationConsumption: {
              sectionKeys: ["validation_obligations"]
            },
            messages: [{ role: "user", content: "validation_obligations={}" }],
            rendererPolicy: buildRendererPolicy("test.draft_check_renderer.runtime_strategy_pack_override")
          },
          strictness: "delivery_ready"
        },
        repairPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_repair_policy_test_v1",
          policyId: "test.repair.runtime_strategy_pack_override",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.repair.message.runtime_strategy_pack_override",
            sourceSetId: SOURCE_SET_ID,
            messages: [{ role: "user", content: "repair={}" }],
            rendererPolicy: buildRendererPolicy("test.repair_renderer.runtime_strategy_pack_override")
          }
        },
        failurePolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_failure_policy_test_v1",
          policyId: "test.failure.runtime_strategy_pack_override",
          sourceSetId: SOURCE_SET_ID
        },
        latencyProfile: {
          source: "pack_policy",
          schemaVersion: "tad_os_latency_profile_test_v1",
          policyId: "test.latency.runtime_strategy_pack_override",
          sourceSetId: SOURCE_SET_ID,
          syncRepairBudgetMs: 6000
        },
        syncRepairPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_sync_repair_policy_test_v1",
          policyId: "test.sync_repair.runtime_strategy_pack_override",
          sourceSetId: SOURCE_SET_ID,
          enabled: true
        },
        deliveryDecision: {
          source: "pack_policy",
          schemaVersion: "tad_os_delivery_decision_v2",
          decisionId: "test.delivery.runtime_strategy_pack_override",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.finisher.message.runtime_strategy_pack_override",
            sourceSetId: SOURCE_SET_ID,
            formalObligationConsumption: {
              sectionKeys: ["formal_obligations"]
            },
            messages: [{ role: "user", content: "formal_obligations={}" }],
            rendererPolicy: buildRendererPolicy("test.finisher_renderer.runtime_strategy_pack_override")
          }
        },
        nodeRuntimePolicy: {
          ...buildNodeRuntimePolicy(),
          firstDraft: {
            ...buildNodeRuntimePolicy().firstDraft,
            provider: "retired_provider",
            modelName: "retired_first_draft_model",
            timeoutMs: 1200,
            maxTokens: 240,
            thinkingType: "retired_mode"
          }
        },
        runtimeStrategyPack: {
          ...buildRuntimeStrategyPack(),
          policyId: "test.runtime_strategy_pack.node_override",
          nodeStrategies: {
            ...buildRuntimeStrategyPack().nodeStrategies,
            firstDraft: {
              source: "pack_policy",
              provider: "strategy_provider",
              modelName: "strategy_first_draft_model",
              timeoutMs: 3200,
              maxTokens: 640,
              thinkingType: "disabled",
              mode: "structured_generation",
              structuredOutput: buildStructuredOutputContract("first_draft")
            }
          }
        }
      }
    }
  });

  assert.ok(bundleV2.firstDraftCard);
  assert.equal(bundleV2.firstDraftCard.nodeRuntimeConfig.provider, "strategy_provider");
  assert.equal(bundleV2.firstDraftCard.nodeRuntimeConfig.modelName, "strategy_first_draft_model");
  assert.equal(bundleV2.firstDraftCard.nodeRuntimeConfig.timeoutMs, 3200);
  assert.equal(bundleV2.firstDraftCard.nodeRuntimeConfig.maxTokens, 640);
  assert.equal(bundleV2.firstDraftCard.nodeRuntimeConfig.thinkingType, "disabled");
  assert.equal(bundleV2.firstDraftCard.nodeRuntimeConfig.mode, "structured_generation");
  assert.equal(bundleV2.firstDraftCard.nodeRuntimeConfig.runtimeStrategySource, "pack_policy");
  assert.deepEqual(
    Object.keys(bundleV2.firstDraftCard.nodeRuntimeConfig).sort(),
    [
      "maxTokens",
      "mode",
      "modelName",
      "provider",
      "runtimeStrategySource",
      "source",
      "structuredOutput",
      "thinkingType",
      "timeoutMs"
    ]
  );
  assert.equal(
    bundleV2.firstDraftCard.structuredOutputContract.policyId,
    "test.structured_output.first_draft"
  );
});

test("rnc-v2 缺少 runtimeStrategyPack 节点时单独报 strategy pack 缺失，不再伪装成 nodeRuntimePolicy 缺失", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      schemaVersion: "tad_os_active_context_v2",
      contextId: "active_context_v2:rnc_missing_strategy_pack_node",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: SOURCE_SET_ID
          },
          outputContract: {
            titleFormat: "plain_text"
          }
        },
        promptMaterialPlan: {
          schemaVersion: "tad_os_prompt_material_plan_v2",
          source: "pack_policy",
          policyId: "test.prompt_material.missing_strategy_pack",
          sourceSetId: SOURCE_SET_ID,
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            contractId: "test.first_draft.message.missing_strategy_pack",
            sourceSetId: SOURCE_SET_ID,
            systemMessage: "follow contract",
            sectionOrder: ["generation_obligations"],
            rendererPolicy: buildRendererPolicy("test.first_draft_renderer.missing_strategy_pack")
          }
        },
        nodeRuntimePolicy: buildNodeRuntimePolicy()
      }
    }
  });

  assert.equal(bundleV2.firstDraftCard, undefined);
  assert.ok(bundleV2.bundleSummary.missingContracts.includes("runtimeStrategyPack.nodeStrategies.firstDraft"));
  assert.equal(bundleV2.bundleSummary.missingContracts.includes("nodeRuntimePolicy.firstDraft"), false);
});

test("rnc-v2 拒绝无 schema 的 active context 和非 pack policy 策略来源", () => {
  const buildContext = (overrides = {}) => ({
    schemaVersion: "tad_os_active_context_v2",
    contextId: "active_context_v2:rnc_strict_source_gate",
    formalInputPresent: true,
    formalInputStatus: "ready",
    runtimePlan: {
      generationObligations: {
        source: {
          sourceSetId: "rnc_strict_source_gate:source_set"
        }
      },
      validationObligations: {
        source: {
          sourceSetId: "rnc_strict_source_gate:source_set"
        }
      },
      promptMaterialPlan: {
        schemaVersion: "tad_os_prompt_material_plan_v2",
        source: "runtime_default",
        modelMessageContract: {
          source: "pack_policy",
          schemaVersion: "tad_os_model_message_contract_test_v1",
          formalObligationConsumption: {
            sectionKeys: ["generation_obligations"]
          },
          messages: [{ role: "user", content: "generation_obligations={}" }],
          rendererPolicy: buildRendererPolicy("test.first_draft_renderer")
        }
      },
      nodeRuntimePolicy: buildNodeRuntimePolicy(),
      validationPolicy: {
        source: "pack_policy",
        schemaVersion: "tad_os_validation_policy_test_v1",
        modelMessageContract: {
          source: "pack_policy",
          schemaVersion: "tad_os_model_message_contract_test_v1",
          formalObligationConsumption: {
            sectionKeys: ["validation_obligations"]
          },
          messages: [{ role: "user", content: "validation_obligations={}" }],
          rendererPolicy: buildRendererPolicy("test.draft_check_renderer")
        }
      },
      repairPolicy: {
        source: "pack_policy",
        schemaVersion: "tad_os_repair_policy_test_v1",
        modelMessageContract: {
          source: "pack_policy",
          schemaVersion: "tad_os_model_message_contract_test_v1",
          formalObligationConsumption: {
            sectionKeys: ["formal_obligations"]
          },
          messages: [{ role: "user", content: "formal_obligations={}" }],
          rendererPolicy: buildRendererPolicy("test.repair_renderer")
        }
      },
      failurePolicy: {
        source: "pack_policy",
        schemaVersion: "tad_os_failure_policy_test_v1"
      },
      latencyProfile: {
        source: "pack_policy",
        schemaVersion: "tad_os_latency_profile_test_v1"
      },
      syncRepairPolicy: {
        source: "pack_policy",
        schemaVersion: "tad_os_sync_repair_policy_test_v1"
      },
      deliveryDecision: {
        source: "pack_policy",
        schemaVersion: "tad_os_delivery_decision_test_v1",
        modelMessageContract: {
          source: "pack_policy",
          schemaVersion: "tad_os_model_message_contract_test_v1",
          formalObligationConsumption: {
            sectionKeys: ["formal_obligations"]
          },
          messages: [{ role: "user", content: "formal_obligations={}" }],
          rendererPolicy: buildRendererPolicy("test.finisher_renderer")
        }
      }
    },
    ...overrides
  });

  const nonPackPolicyBundle = buildRuntimeExecutionBundleV2({
    activeContextV2: buildContext()
  });
  assert.equal(nonPackPolicyBundle.firstDraftCard, undefined);
  assert.equal(nonPackPolicyBundle.bundleSummary.bundlePresent, false);
  assert.ok(nonPackPolicyBundle.bundleSummary.missingContracts.includes("promptMaterialPlan"));

  const noSchemaBundle = buildRuntimeExecutionBundleV2({
    activeContextV2: buildContext({
      schemaVersion: undefined
    })
  });
  assert.equal(noSchemaBundle.firstDraftCard, undefined);
  assert.equal(noSchemaBundle.bundleSummary.activeContextReady, false);
  assert.equal("activeContextV2" in noSchemaBundle, false);
});

test("rnc-v2 拒绝未声明可消费正式 obligation 通道的显式消息合同", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      schemaVersion: "tad_os_active_context_v2",
      contextId: "active_context_v2:rnc_strict_message_path",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: "rnc_strict_message_path:source_set"
          }
        },
        promptMaterialPlan: {
          schemaVersion: "tad_os_prompt_material_plan_v2",
          source: "pack_policy",
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            messages: [{ role: "user", content: "execute declared contract" }],
            rendererPolicy: buildRendererPolicy("test.first_draft_renderer")
          }
        },
        nodeRuntimePolicy: buildNodeRuntimePolicy()
      }
    }
  });

  assert.equal(bundleV2.firstDraftCard, undefined);
  assert.ok(bundleV2.bundleSummary.missingContracts.includes("firstDraftMessageContract"));
});

test("rnc-v2 拒绝不包含正式 obligation section 的 systemMessage 合同", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      schemaVersion: "tad_os_active_context_v2",
      contextId: "active_context_v2:rnc_strict_section_order",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: "rnc_strict_section_order:source_set"
          }
        },
        promptMaterialPlan: {
          schemaVersion: "tad_os_prompt_material_plan_v2",
          source: "pack_policy",
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            systemMessage: "execute declared contract",
            sectionOrder: ["locked_contract", "task_objective"],
            rendererPolicy: buildRendererPolicy("test.first_draft_renderer")
          }
        },
        nodeRuntimePolicy: buildNodeRuntimePolicy()
      }
    }
  });

  assert.equal(bundleV2.firstDraftCard, undefined);
  assert.ok(bundleV2.bundleSummary.missingContracts.includes("firstDraftMessageContract"));
});
