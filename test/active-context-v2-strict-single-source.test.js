"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { prepareExecutionRequestV2 } = require("../modules/pma-v2");
const { buildActiveContextV2 } = require("../modules/active-context-v2");

function buildRequestInputContract() {
  return {
    schemaVersion: "tad_os_request_input_contract_test_v1",
    contractSource: "pack_request_contract",
    inputSlots: {
      businessGoal: {
        required: true,
        semanticKey: "business_goal"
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

function buildFormalRequestWithoutFactDemand(overrides = {}) {
  return {
    requestId: "active_context_v2_single_source_001",
    packId: "pack.sic.market",
    scenarioRef: "market_analysis",
    recipientProfileRef: "briefing",
    transportProfileRef: "briefing",
    deliveryProfileRef: "async_review",
    packVariantRef: "variant.market.v1",
    intentTargetRef: "intent.market.analysis",
    requestInputContract: buildRequestInputContract(),
    inputSlots: {
      businessGoal: {
        objective: "channel_expansion"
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
      packRuntimePolicy: buildPackRuntimePolicy()
    },
    ...overrides
  };
}

function buildSelectionIndex() {
  return [{
    candidateId: "route.market.analysis",
    packId: "pack.sic.market",
    scenarioRef: "market_analysis",
    recipientProfileRef: "briefing",
    transportProfileRef: "briefing",
    deliveryProfileRef: "async_review"
  }];
}

function buildRuntimeStrategyPack() {
  return {
    schemaVersion: "tad_os_runtime_strategy_pack_test_v1",
    source: "pack_policy",
    policyId: "runtime.strategy.fast",
    sourceSetId: "set_runtime_strategy",
    version: "1.0.0",
    nodeStrategies: {
      firstDraft: {
        mode: "fast_llm",
        provider: "provider.alpha",
        modelName: "model.first_draft",
        timeoutMs: 900,
        maxTokens: 220
      },
      draftCheck: {
        mode: "micro_llm",
        provider: "provider.alpha",
        modelName: "model.draft_check",
        timeoutMs: 500,
        maxTokens: 120
      },
      repair: {
        mode: "micro_patch_llm",
        provider: "provider.alpha",
        modelName: "model.repair",
        timeoutMs: 700,
        maxTokens: 160
      },
      finisher: {
        mode: "deterministic"
      }
    },
    guardrail: {
      mode: "balanced",
      postFinisherCheckRequired: true,
      blockingIssueTypes: ["missing_required_point"]
    },
    delivery: {
      mode: "return_usable_with_diagnostics",
      allowFallbackToRepairedDraft: true,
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
      maxRepairRounds: 2,
      fallbackOrder: ["repair", "first_draft"]
    }
  };
}

function buildPackRuntimePolicy(overrides = {}) {
  return {
    policySource: "pack_policy",
    admissionState: "ready",
    promptAssemblyPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_prompt_assembly_policy_test_v1",
      policyId: "prompt.assembly.market",
      sourceSetId: "set_runtime_strategy"
    },
    validationPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_validation_policy_test_v1",
      policyId: "validation.market",
      sourceSetId: "set_runtime_strategy"
    },
    repairPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_repair_policy_test_v1",
      policyId: "repair.market",
      sourceSetId: "set_runtime_strategy"
    },
    failurePolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_failure_policy_test_v1",
      policyId: "failure.market",
      sourceSetId: "set_runtime_strategy"
    },
    deliveryDecision: {
      source: "pack_policy",
      schemaVersion: "tad_os_delivery_decision_test_v1",
      decisionId: "delivery.market",
      sourceSetId: "set_runtime_strategy"
    },
    runtimeStrategyPack: buildRuntimeStrategyPack(),
    ...overrides
  };
}

function prepareRequest(request) {
  return prepareExecutionRequestV2(request, {
    selectionIndex: buildSelectionIndex(),
    packResolver({ packId, scenarioRef }) {
      return {
        packId,
        scenarioRef,
        packRef: packId
      };
    },
    packCompiler() {
      return {
        formalRuntimeInputs: request.formalRuntimeInputs
      };
    }
  });
}

function buildActiveContextFromPrepared(prepared) {
  return buildActiveContextV2({
    preparedRequestV2: prepared.preparedRequestV2,
    normalizedInput: prepared.normalizedInput,
    executionRoute: prepared.executionRoute,
    inputProjection: prepared.inputProjection
  });
}

test("active-context-v2 没有 fact 需求时不会把 factAdmission 视为缺失", () => {
  const prepared = prepareRequest(buildFormalRequestWithoutFactDemand());
  const activeContextV2 = buildActiveContextFromPrepared(prepared);

  assert.equal(activeContextV2.formalInputStatus, "ready");
  assert.deepEqual(activeContextV2.missingFormalInputs, []);
  assert.equal(activeContextV2.runtimePlan.factRequirements ?? null, null);
  assert.equal(activeContextV2.runtimePlan.admittedFacts ?? null, null);
  assert.equal(activeContextV2.primarySourceTrace.factAdmissionPrimarySource ?? null, null);
});

test("active-context-v2 只信 preparedRequestV2 的正式路由与输入投影", () => {
  const prepared = prepareRequest(buildFormalRequestWithoutFactDemand());
  const activeContextV2 = buildActiveContextV2({
    preparedRequestV2: prepared.preparedRequestV2,
    normalizedInput: prepared.normalizedInput,
    executionRoute: {
      packId: "foreign.pack"
    },
    inputProjection: {
      routeRefs: {
        intentTargetRef: "foreign.target"
      }
    }
  });

  assert.equal(activeContextV2.executionRoute.packId, prepared.preparedRequestV2.executionRoute.packId);
  assert.equal(activeContextV2.executionRoute.packId, "pack.sic.market");
  assert.deepEqual(activeContextV2.inputProjection, prepared.preparedRequestV2.inputProjection);
});

test("active-context-v2 的 sourceRefs 不再信任调用方伪造的 policy 文本", () => {
  const prepared = prepareRequest(buildFormalRequestWithoutFactDemand());
  const activeContextV2 = buildActiveContextFromPrepared(prepared);

  assert.deepEqual(
    activeContextV2.diagnostics.sourceRefs,
    [
      "preparedRequestV2.requestContext.generationObligations",
      "preparedRequestV2.requestContext.validationObligations",
      "preparedRequestV2.requestContext.packRuntimePolicy"
    ]
  );
  assert.equal(
    activeContextV2.diagnostics.sourceRefs.includes("foreign.injected.policy"),
    false
  );
});
