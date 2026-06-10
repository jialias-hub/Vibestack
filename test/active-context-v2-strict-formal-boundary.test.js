"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { prepareExecutionRequestV2 } = require("../modules/pma-v2");
const {
  buildMainChainActiveContextInputs,
  buildActiveContextV2
} = require("../modules/active-context-v2");

function buildRequestInputContract() {
  return {
    schemaVersion: "tad_os_request_input_contract_test_v1",
    contractSource: "pack_request_contract",
    inputSlots: {
      businessGoal: {
        required: true,
        semanticKey: "business_goal"
      },
      scopeDescriptor: {
        required: true,
        semanticKey: "scope_descriptor"
      }
    },
    inputRefs: {
      outputTarget: {
        required: true,
        semanticKey: "output_target"
      }
    }
  };
}

function buildFormalRequest(overrides = {}) {
  return {
    requestId: "active_context_v2_strict_ready_001",
    inputSource: "sic_console",
    packId: "pack.sic.market",
    scenarioRef: "market_analysis",
    recipientProfileRef: "briefing",
    transportProfileRef: "briefing",
    deliveryProfileRef: "async_review",
    selectionIndex: [
      {
        candidateId: "route.market.analysis",
        packId: "pack.sic.market",
        scenarioRef: "market_analysis",
        recipientProfileRef: "briefing",
        transportProfileRef: "briefing",
        deliveryProfileRef: "async_review"
      }
    ],
    packVariantRef: "variant.market.v1",
    intentTargetRef: "intent.market.analysis",
    requestInputContract: buildRequestInputContract(),
    inputSlots: {
      businessGoal: {
        objective: "channel_expansion"
      },
      scopeDescriptor: {
        market: "oilfield_materials"
      }
    },
    inputRefs: {
      outputTarget: "target.briefing"
    },
    formalRuntimeInputs: {
      generationObligations: {
        schemaVersion: "tad_os_generation_obligations_v1",
        source: {
          sourceRef: "pack.generation",
          sourceSetId: "set_generation",
          version: "v1"
        },
        requiredCorePoints: [
          { pointId: "point_a", semanticLabel: "覆盖渠道结构" }
        ],
        outputContract: {
          format: "briefing"
        }
      },
      validationObligations: {
        schemaVersion: "tad_os_validation_obligations_v1",
        source: {
          sourceRef: "pack.validation",
          sourceSetId: "set_generation",
          version: "v1"
        },
        requiredPointIds: ["point_a"],
        blockingIssueTypes: ["missing_required_point"]
      },
      factRequirements: {
        schemaVersion: "tad_os_fact_requirements_v1",
        source: "pack_policy",
        policyId: "fact.policy",
        sourceSetId: "set_generation",
        requiredFactIds: ["fact_a"],
        requiredFactTypes: ["market_signal"],
        factBindingCount: 1
      },
      packRuntimePolicy: {
        policySource: "pack_policy",
        admissionState: "ready",
        promptAssemblyPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_prompt_assembly_policy_test_v1",
          policyId: "prompt.policy",
          sourceSetId: "set_generation",
          allowedCardSections: ["generation"],
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            systemMessage: "follow contract",
            sectionOrder: ["generation_obligations"]
          }
        },
        validationPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_validation_policy_test_v1",
          policyId: "validation.policy",
          sourceSetId: "set_generation",
          strictness: "delivery_ready",
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            messages: [{ role: "user", content: "check contract" }]
          }
        },
        repairPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_repair_policy_test_v1",
          policyId: "repair.policy",
          sourceSetId: "set_generation",
          mode: "restricted_partial",
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            messages: [{ role: "user", content: "repair contract" }]
          }
        },
        failurePolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_failure_policy_test_v1",
          policyId: "failure.policy",
          sourceSetId: "set_generation",
          providerFailureSource: "retainable_draft"
        },
        latencyProfile: {
          source: "pack_policy",
          schemaVersion: "tad_os_latency_profile_test_v1",
          policyId: "latency.policy",
          sourceSetId: "set_generation",
          targetP95Ms: 1800
        },
        syncRepairPolicy: {
          source: "pack_policy",
          schemaVersion: "tad_os_sync_repair_policy_test_v1",
          policyId: "sync_repair.policy",
          sourceSetId: "set_generation",
          enabled: true,
          allowedIssueClasses: ["blocking"],
          triggerPolicy: {
            statuses: ["fail"]
          }
        },
        runtimeStrategyPack: buildRuntimeStrategyPack({
          sourceSetId: "set_generation"
        }),
        deliveryDecision: {
          source: "pack_policy",
          schemaVersion: "tad_os_delivery_decision_test_v1",
          decisionId: "delivery.decision",
          sourceSetId: "set_generation",
          modelMessageContract: {
            source: "pack_policy",
            schemaVersion: "tad_os_model_message_contract_test_v1",
            messages: [{ role: "user", content: "finish contract" }]
          }
        }
      },
      factAdmissionSnapshot: {
        admittedFacts: [
          {
            factId: "fact_a",
            factType: "market_signal",
            generationAllowed: true,
            sourceType: "provider"
          }
        ],
        blockedFacts: [],
        factSources: ["provider:registry"],
        preferredFactSource: "provider:registry",
        decisionSource: "pma_v2"
      }
    },
    ...overrides
  };
}

function buildRuntimeStrategyPack(overrides = {}) {
  const sourceSetId = overrides.sourceSetId || "set_runtime_strategy";
  return {
    schemaVersion: "tad_os_runtime_strategy_pack_test_v1",
    source: "pack_policy",
    policyId: "runtime.strategy.fast",
    sourceSetId,
    version: "1.0.0",
    nodeStrategies: {
      firstDraft: {
        mode: "fast_llm",
        provider: "provider.alpha",
        modelName: "model.first_draft",
        timeoutMs: 900,
        maxTokens: 220,
        structuredOutput: {
          source: "pack_policy",
          schemaVersion: "tad_os_structured_output_contract_test_v1",
          policyId: "runtime.strategy.fast.first_draft.structured_output",
          sourceSetId,
          outputMode: "structured_json",
          responseFormat: "json_schema",
          responseSchema: {
            type: "object",
            additionalProperties: true
          }
        }
      },
      draftCheck: {
        mode: "micro_llm",
        provider: "provider.alpha",
        modelName: "model.draft_check",
        timeoutMs: 500,
        maxTokens: 120,
        structuredOutput: {
          source: "pack_policy",
          schemaVersion: "tad_os_structured_output_contract_test_v1",
          policyId: "runtime.strategy.fast.draft_check.structured_output",
          sourceSetId,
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
            }
          }
        }
      },
      repair: {
        mode: "micro_patch_llm",
        provider: "provider.alpha",
        modelName: "model.repair",
        timeoutMs: 700,
        maxTokens: 160,
        structuredOutput: {
          source: "pack_policy",
          schemaVersion: "tad_os_structured_output_contract_test_v1",
          policyId: "runtime.strategy.fast.repair.structured_output",
          sourceSetId,
          outputMode: "structured_json",
          responseFormat: "json_schema",
          responseSchema: {
            type: "object",
            additionalProperties: true
          }
        }
      },
      finisher: {
        mode: "deterministic",
        structuredOutput: {
          source: "pack_policy",
          schemaVersion: "tad_os_structured_output_contract_test_v1",
          policyId: "runtime.strategy.fast.finisher.structured_output",
          sourceSetId,
          outputMode: "structured_json",
          responseFormat: "json_schema",
          responseSchema: {
            type: "object",
            additionalProperties: true
          }
        }
      }
    },
    guardrail: {
      mode: "balanced",
      strictness: "blocking",
      blockingIssueTypes: ["missing_required_point"],
      advisoryIssueTypes: ["tone_too_formal"],
      postFinisherCheckRequired: true
    },
    delivery: {
      mode: "strict_block",
      returnDiagnostics: true
    },
    latency: {
      profile: "fast",
      targetP95Ms: 4000,
      firstDraftBudgetMs: 1400,
      draftCheckBudgetMs: 700,
      repairBudgetMs: 900,
      finisherBudgetMs: 200,
      maxTotalRuntimeMs: 4800,
      maxRepairRounds: 2
    },
    outputContract: {
      mode: "structured_text",
      strictStructuredOutput: true,
      postFinisherValidationRequired: true,
      requireTitle: true,
      requireBody: true
    },
    recovery: {
      mode: "bounded_retry",
      onProviderFailure: "return_usable_if_available",
      onTimeout: "return_usable_if_available",
      onSchemaFailure: "retry_repair_once",
      maxRepairRounds: 2
    },
    ...overrides,
    sourceSetId
  };
}

function prepareFormalRequest(request) {
  return prepareExecutionRequestV2(request, {
    selectionIndex: request.selectionIndex,
    packResolver({ packId, scenarioRef }) {
      return {
        packId,
        scenarioRef,
        packRef: packId
      };
    },
    packCompiler() {
      return {
        formalRuntimeInputs: request.formalRuntimeInputs || null
      };
    }
  });
}

test("active-context-v2 只从 preparedRequestV2.requestContext 正式对象构建 runtime plan", () => {
  const prepared = prepareFormalRequest(buildFormalRequest());
  const mainChainInputs = buildMainChainActiveContextInputs({
    preparedRequestV2: prepared.preparedRequestV2
  });
  const activeContextV2 = buildActiveContextV2({
    preparedRequestV2: prepared.preparedRequestV2,
    normalizedInput: prepared.normalizedInput,
    executionRoute: prepared.executionRoute,
    inputProjection: prepared.inputProjection
  });

  assert.equal(mainChainInputs.generationObligations.source.sourceRef, "pack.generation");
  assert.equal(mainChainInputs.validationObligations.source.sourceRef, "pack.validation");
  assert.equal(mainChainInputs.factRequirements.source, "pack_policy");
  assert.equal(mainChainInputs.packRuntimePolicy.policySource, "pack_policy");

  assert.equal(activeContextV2.formalInputStatus, "ready");
  assert.equal(activeContextV2.primarySourceTrace.formalInputsReady, true);
  assert.deepEqual(activeContextV2.primarySourceTrace.missingFormalInputs, []);
  assert.equal(activeContextV2.runtimePlan.generationObligations.source.sourceRef, "pack.generation");
  assert.deepEqual(activeContextV2.runtimePlan.validationObligations.requiredPointIds, ["point_a"]);
  assert.equal(activeContextV2.runtimePlan.promptMaterialPlan.source, "pack_policy");
  assert.deepEqual(activeContextV2.runtimePlan.promptMaterialPlan.allowedSections, ["generation"]);
  assert.equal(activeContextV2.runtimePlan.runtimeStrategyPack.source, "pack_policy");
  assert.equal(activeContextV2.runtimePlan.runtimeStrategyPack.nodeStrategies.firstDraft.modelName, "model.first_draft");
  assert.equal(activeContextV2.runtimePlan.nodeRuntimePolicy ?? null, null);
  assert.equal(activeContextV2.runtimePlan.factRequirements.source, "pack_policy");
  assert.equal(activeContextV2.runtimePlan.admittedFacts.admittedFacts.length, 1);
  assert.equal(activeContextV2.runtimePlan.deliveryDecision.source, "pack_policy");
  assert.deepEqual(
    activeContextV2.diagnostics.sourceRefs,
    [
      "preparedRequestV2.requestContext.generationObligations",
      "preparedRequestV2.requestContext.validationObligations",
      "preparedRequestV2.requestContext.packRuntimePolicy",
      "preparedRequestV2.requestContext.factRequirements",
      "preparedRequestV2.requestContext.admittedFactSnapshot"
    ]
  );
});

test("active-context-v2 仅有运行策略包时可直接进入 ready", () => {
  const request = buildFormalRequest();
  request.formalRuntimeInputs.packRuntimePolicy = {
    policySource: "pack_policy",
    admissionState: "ready",
    runtimeStrategyPack: buildRuntimeStrategyPack()
  };

  const prepared = prepareFormalRequest(request);
  const mainChainInputs = buildMainChainActiveContextInputs({
    preparedRequestV2: prepared.preparedRequestV2
  });
  const activeContextV2 = buildActiveContextV2({
    preparedRequestV2: prepared.preparedRequestV2,
    normalizedInput: prepared.normalizedInput,
    executionRoute: prepared.executionRoute,
    inputProjection: prepared.inputProjection
  });

  assert.equal(prepared.preparedRequestV2.requestContext.packRuntimePolicy.runtimeStrategyPack.source, "pack_policy");
  assert.equal(mainChainInputs.packRuntimePolicy.runtimeStrategyPack.source, "pack_policy");
  assert.equal(activeContextV2.formalInputStatus, "ready");
  assert.equal(activeContextV2.primarySourceTrace.runtimePolicyReadiness.preferredPolicyForm, "runtime_strategy_pack");
  assert.equal(activeContextV2.primarySourceTrace.runtimePolicyReadiness.groups.runtimeStrategyPack, true);
  assert.equal(activeContextV2.primarySourceTrace.runtimePolicyReadiness.groups["runtimeStrategyPack.nodeStrategies"], true);
  assert.equal(activeContextV2.runtimePlan.runtimeStrategyPack.source, "pack_policy");
  assert.equal(activeContextV2.diagnostics.policySourceSummary.runtimeStrategyPack, "pack_policy");
  assert.deepEqual(
    activeContextV2.missingFormalInputs,
    []
  );
});

test("active-context-v2 同时存在非正式旧字段时仍只投影 runtimeStrategyPack", () => {
  const request = buildFormalRequest();
  request.formalRuntimeInputs.packRuntimePolicy = {
    ...request.formalRuntimeInputs.packRuntimePolicy,
    runtimeStrategyPack: buildRuntimeStrategyPack(),
    validationPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_validation_policy_test_v1",
      policyId: "validation.sample",
      sourceSetId: "set_runtime_strategy",
      strictness: "delivery_ready"
    },
    nodeRuntimePolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_node_runtime_policy_test_v1",
      policyId: "node.sample",
      sourceSetId: "set_runtime_strategy",
      firstDraft: {
        provider: "provider.sample",
        modelName: "model.sample"
      }
    }
  };

  const prepared = prepareFormalRequest(request);
  const activeContextV2 = buildActiveContextV2({
    preparedRequestV2: prepared.preparedRequestV2,
    normalizedInput: prepared.normalizedInput,
    executionRoute: prepared.executionRoute,
    inputProjection: prepared.inputProjection
  });

  assert.equal(activeContextV2.formalInputStatus, "ready");
  assert.equal(activeContextV2.runtimePlan.runtimeStrategyPack.diagnostics.preferredPolicyForm, "runtime_strategy_pack");
  assert.equal(activeContextV2.runtimePlan.nodeRuntimePolicy ?? null, null);
  assert.deepEqual(
    Object.keys(activeContextV2.runtimePlan.runtimeStrategyPack.diagnostics).sort(),
    ["preferredPolicyForm"]
  );
});

test("active-context-v2 只有非正式旧策略块时不会把 runtime policy 判成 ready", () => {
  const request = buildFormalRequest();
  request.formalRuntimeInputs.packRuntimePolicy = {
    policySource: "pack_policy",
    admissionState: "ready",
    validationPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_validation_policy_test_v1",
      policyId: "validation.sample",
      sourceSetId: "set_runtime_strategy",
      strictness: "delivery_ready"
    },
    nodeRuntimePolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_node_runtime_policy_test_v1",
      policyId: "node.sample",
      sourceSetId: "set_runtime_strategy",
      firstDraft: {
        provider: "provider.sample",
        modelName: "model.sample"
      }
    }
  };

  const prepared = prepareFormalRequest(request);
  const mainChainInputs = buildMainChainActiveContextInputs({
    preparedRequestV2: prepared.preparedRequestV2
  });
  const activeContextV2 = buildActiveContextV2({
    preparedRequestV2: prepared.preparedRequestV2,
    normalizedInput: prepared.normalizedInput,
    executionRoute: prepared.executionRoute,
    inputProjection: prepared.inputProjection
  });

  assert.equal(prepared.preparedRequestV2.requestContext.runtimePolicySummary.preferredPolicyForm, "runtime_strategy_pack");
  assert.equal(prepared.preparedRequestV2.requestContext.runtimePolicySummary.formalInputStatus, "missing_formal_input");
  assert.equal(mainChainInputs.packRuntimePolicy ?? null, null);
  assert.equal(activeContextV2.formalInputStatus, "missing_formal_input");
  assert.equal(activeContextV2.primarySourceTrace.runtimePolicyReadiness.strategyPackPresent, false);
  assert.equal(activeContextV2.primarySourceTrace.runtimePolicyReadiness.groups.runtimeStrategyPack, false);
  assert.ok(activeContextV2.missingFormalInputs.includes("runtimePolicy"));
  assert.ok(activeContextV2.missingFormalInputs.includes("packRuntimePolicy.runtimeStrategyPack"));
  assert.equal(activeContextV2.runtimePlan ?? null, null);
});

test("active-context-v2 缺正式输入时不再接受外部 raw obligations 或 policy 注水", () => {
  const prepared = prepareFormalRequest({
    requestId: "active_context_v2_missing_001",
    packId: "pack.sic.market",
    scenarioRef: "market_analysis",
    recipientProfileRef: "briefing",
    transportProfileRef: "briefing",
    deliveryProfileRef: "async_review",
    selectionIndex: [
      {
        candidateId: "route.market.analysis",
        packId: "pack.sic.market",
        scenarioRef: "market_analysis",
        recipientProfileRef: "briefing",
        transportProfileRef: "briefing",
        deliveryProfileRef: "async_review"
      }
    ],
    requestInputContract: buildRequestInputContract(),
    inputSlots: {
      businessGoal: {
        objective: "channel_expansion"
      },
      scopeDescriptor: {
        market: "oilfield_materials"
      }
    },
    inputRefs: {
      outputTarget: "target.briefing"
    }
  });

  const activeContextV2 = buildActiveContextV2({
    preparedRequestV2: prepared.preparedRequestV2,
    normalizedInput: prepared.normalizedInput,
    executionRoute: prepared.executionRoute,
    inputProjection: prepared.inputProjection,
    generationObligations: {
      source: {
        sourceRef: "foreign.injected.generation"
      }
    },
    validationObligations: {
      source: {
        sourceRef: "foreign.injected.validation"
      }
    },
    factRequirements: {
      source: "foreign.injected.fact_requirements"
    },
    packRuntimePolicy: {
      policySource: "foreign.injected.policy"
    },
    admittedFactSnapshot: {
      admittedFacts: [
        { factId: "foreign_fact" }
      ]
    }
  });

  assert.equal(activeContextV2.formalInputStatus, "missing_formal_input");
  assert.equal(activeContextV2.primarySourceTrace.formalInputsReady, false);
  assert.deepEqual(
    activeContextV2.missingFormalInputs,
    ["generationObligations", "validationObligations", "runtimePolicy"]
  );
  assert.equal(activeContextV2.runtimePlan ?? null, null);
  assert.deepEqual(activeContextV2.diagnostics.sourceRefs, []);
  assert.equal(activeContextV2.diagnostics.policySourceSummary ?? null, null);
});

test("active-context-v2 只有未认证 factRequirements 时不会把它放进 runtime plan", () => {
  const prepared = prepareFormalRequest(buildFormalRequest({
    formalRuntimeInputs: {
      generationObligations: {
        schemaVersion: "tad_os_generation_obligations_v1",
        source: {
          sourceRef: "pack.generation",
          sourceSetId: "set_generation",
          version: "v1"
        },
        requiredCorePoints: [
          { pointId: "point_a", semanticLabel: "覆盖渠道结构" }
        ],
        outputContract: {
          format: "briefing"
        }
      },
      validationObligations: {
        schemaVersion: "tad_os_validation_obligations_v1",
        source: {
          sourceRef: "pack.validation",
          sourceSetId: "set_generation",
          version: "v1"
        },
        requiredPointIds: ["point_a"],
        blockingIssueTypes: ["missing_required_point"]
      },
      factRequirements: {
        schemaVersion: "foreign_fact_requirements",
        requiredFactIds: ["fact_a"],
        factBindingCount: 1,
        source: "foreign.injected.fact_requirements"
      },
      packRuntimePolicy: {
        policySource: "pack_policy",
        admissionState: "ready",
        promptAssemblyPolicy: {
          allowedCardSections: ["generation"]
        },
        validationPolicy: {
          strictness: "delivery_ready"
        }
      }
    }
  }));

  const mainChainInputs = buildMainChainActiveContextInputs({
    preparedRequestV2: prepared.preparedRequestV2
  });
  const activeContextV2 = buildActiveContextV2({
    preparedRequestV2: prepared.preparedRequestV2,
    normalizedInput: prepared.normalizedInput,
    executionRoute: prepared.executionRoute,
    inputProjection: prepared.inputProjection
  });

  assert.equal(mainChainInputs.factRequirements ?? null, null);
  assert.equal(activeContextV2.formalInputStatus, "missing_formal_input");
  assert.deepEqual(
    activeContextV2.missingFormalInputs,
    [
      "runtimePolicy",
      "factRequirements",
      "packRuntimePolicy.runtimeStrategyPack"
    ]
  );
  assert.equal(activeContextV2.runtimePlan ?? null, null);
  assert.deepEqual(
    activeContextV2.diagnostics.sourceRefs,
    [
      "preparedRequestV2.requestContext.generationObligations",
      "preparedRequestV2.requestContext.validationObligations"
    ]
  );
});
