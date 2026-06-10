"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  normalizeFormalRuntimeInputs,
  buildPreparedRequestV2,
  compileRuntimePolicySummary,
  resolvePackCompilationInput
} = require("../modules/pma-v2");
const {
  buildActiveContextV2,
  buildMainChainActiveContextInputs
} = require("../modules/active-context-v2");

function buildReadySummary(name) {
  return {
    formalInputPresent: true,
    formalInputStatus: "ready",
    [`primary${name}Source`]: "pma_v2"
  };
}

function buildPreparedForFactRequirements(factRequirements) {
  return {
    schemaVersion: "tad_os_prepared_request_v2",
    requestId: "pma_ac_v2_fact_requirements_boundary",
    requestContext: {
      generationObligations: {
        source: {
          sourceRef: "generation.source",
          sourceSetId: "source_set.alpha"
        },
        requiredCorePoints: [{ pointId: "point_a" }]
      },
      validationObligations: {
        source: {
          sourceRef: "validation.source",
          sourceSetId: "source_set.alpha"
        },
        requiredPointIds: ["point_a"]
      },
      generationObligationSummary: buildReadySummary("GenerationObligationSummary"),
      validationObligationSummary: buildReadySummary("ValidationObligationSummary"),
      factAvailabilitySummary: buildReadySummary("FactAvailabilitySummary"),
      packRuntimePolicy: {
        policySource: "pack_policy",
        runtimeStrategyPack: {
          source: "pack_policy",
          schemaVersion: "tad_os_runtime_strategy_pack_test_v1",
          policyId: "runtime.strategy.fact_requirements",
          sourceSetId: "source_set.alpha",
          nodeStrategies: {
            firstDraft: {
              provider: "provider.alpha",
              modelName: "model.first_draft",
              timeoutMs: 900,
              maxTokens: 200
            },
            draftCheck: {
              provider: "provider.alpha",
              modelName: "model.draft_check",
              timeoutMs: 600,
              maxTokens: 120
            },
            repair: {
              provider: "provider.alpha",
              modelName: "model.repair",
              timeoutMs: 700,
              maxTokens: 140
            },
            finisher: {
              provider: "provider.alpha",
              modelName: "model.finisher",
              timeoutMs: 500,
              maxTokens: 100
            }
          },
          guardrail: { mode: "strict" },
          delivery: { mode: "strict_block" },
          latency: { profile: "fast" },
          outputContract: { mode: "structured_text" },
          recovery: { mode: "bounded_retry" }
        }
      },
      runtimePolicySummary: buildReadySummary("RuntimePolicySummary"),
      factRequirements,
      admittedFactSnapshot: {
        admittedFacts: [
          {
            factId: "fact_a",
            factType: "market_signal",
            generationAllowed: true,
            sourceType: "provider"
          }
        ],
        blockedFacts: [],
        factSources: ["provider.registry"],
        preferredFactSource: "provider.registry"
      }
    }
  };
}

test("PMA-v2 不接受 formalRuntimeInputs 顶层 conditionalObligationPolicy", () => {
  const formalRuntimeInputs = normalizeFormalRuntimeInputs({
    conditionalObligationPolicy: {
      policyId: "top_level_policy"
    },
    packRuntimePolicy: {
      policySource: "pack_policy",
      conditionalObligationPolicy: {
        source: "pack_policy",
        policyId: "policy.conditional",
        sourceSetId: "source_set.alpha"
      }
    }
  });
  const prepared = buildPreparedRequestV2({
    normalizedInput: {
      requestId: "pma_ac_v2_conditional_policy_boundary",
      formalInputPresent: true,
      formalInputStatus: "ready",
      formalRuntimeInputs
    }
  });

  assert.equal(Object.hasOwn(formalRuntimeInputs, "conditionalObligationPolicy"), false);
  assert.equal(Object.hasOwn(prepared.requestContext, "conditionalObligationPolicy"), false);
  assert.equal(
    prepared.requestContext.packRuntimePolicy.conditionalObligationPolicy.policyId,
    "policy.conditional"
  );
});

test("PMA-v2 对编译结果中的顶层 conditionalObligationPolicy 显式判无效", () => {
  const compilation = resolvePackCompilationInput({
    normalizedInput: {
      requestId: "pma_ac_v2_conditional_policy_invalid",
      formalInputStatus: "ready"
    },
    executionRoute: {
      routeStatus: "resolved",
      packId: "pack.alpha",
      scenarioRef: "scenario.primary",
      recipientProfileRef: "recipient.standard",
      transportProfileRef: "transport.standard",
      deliveryProfileRef: "delivery.review"
    },
    options: {
      packResolver() {
        return {
          packId: "pack.alpha",
          scenarioRef: "scenario.primary",
          recipientProfileRef: "recipient.standard",
          transportProfileRef: "transport.standard",
          deliveryProfileRef: "delivery.review"
        };
      },
      packCompiler() {
        return {
          formalRuntimeInputs: {
            conditionalObligationPolicy: {
              policyId: "top_level_policy"
            },
            packRuntimePolicy: {
              policySource: "pack_policy"
            }
          }
        };
      }
    }
  });

  assert.equal(compilation.status, "invalid_pack_compilation_output");
  assert.equal(
    compilation.diagnostics.reason,
    "forbidden_top_level_formal_runtime_input_field"
  );
  assert.deepEqual(compilation.diagnostics.forbiddenTopLevelFields, [
    "conditionalObligationPolicy"
  ]);
});

test("PMA-v2 runtime policy summary 完整汇总 runtimeStrategyPack 的节点配置", () => {
  const summary = compileRuntimePolicySummary({
    packRuntimePolicy: {
      runtimeStrategyPack: {
        source: "pack_policy",
        schemaVersion: "tad_os_runtime_strategy_pack_test_v1",
        policyId: "runtime.strategy.policy",
        sourceSetId: "source_set.alpha",
        nodeStrategies: {
          draftCheck: {
            provider: "provider.alpha",
            modelName: "model.draft_check",
            timeoutMs: 900,
            maxTokens: 160
          },
          finisher: {
            mode: "deterministic_finalize",
            provider: "provider.alpha",
            modelName: "model.finisher",
            timeoutMs: 800,
            maxTokens: 140
          }
        },
        guardrail: { mode: "strict" },
        delivery: { mode: "strict_block" },
        latency: { profile: "fast" },
        outputContract: { mode: "structured_text" },
        recovery: { mode: "bounded_retry" }
      }
    }
  });

  assert.equal(summary.formalInputPresent, true);
  assert.equal(summary.formalInputStatus, "ready");
  assert.equal(summary.runtimeStrategyPackSummary.nodeStrategiesSummary.draftCheck.modelName, "model.draft_check");
  assert.equal(summary.runtimeStrategyPackSummary.nodeStrategiesSummary.finisher.modelName, "model.finisher");
  assert.equal(summary.runtimeStrategyPackSummary.nodeStrategiesSummary.firstDraft ?? null, null);
  assert.equal(summary.runtimeStrategyPackSummary.nodeStrategiesSummary.repair ?? null, null);
});

test("AC-v2 拒绝 source 非 pack_policy 的 factRequirements 进入 runtimePlan", () => {
  const preparedRequestV2 = buildPreparedForFactRequirements({
    source: "external_policy",
    schemaVersion: "tad_os_fact_requirements_v1",
    policyId: "fact.policy",
    sourceSetId: "source_set.alpha",
    requiredFactIds: ["fact_a"]
  });
  const mainChainInputs = buildMainChainActiveContextInputs({ preparedRequestV2 });
  const activeContextV2 = buildActiveContextV2({ preparedRequestV2 });

  assert.equal(mainChainInputs.factRequirements, null);
  assert.equal(activeContextV2.runtimePlan ?? null, null);
  assert.ok(activeContextV2.missingFormalInputs.includes("factRequirements"));
});

test("AC-v2 拒绝只有 factBindingCount 或仅靠代理字段的 factRequirements 绑定", () => {
  const countOnlyPrepared = buildPreparedForFactRequirements({
    source: "pack_policy",
    schemaVersion: "tad_os_fact_requirements_v1",
    policyId: "fact.policy",
    sourceSetId: "source_set.alpha",
    factBindingCount: 1
  });
  const proxyOnlyPrepared = buildPreparedForFactRequirements({
    source: "pack_policy",
    schemaVersion: "tad_os_fact_requirements_v1",
    policyId: "fact.policy",
    sourceSetId: "source_set.alpha",
    factBindingCount: 1,
    factBindings: [
      {
        bindingRef: "binding.alpha",
        sourceSetId: "source_set.alpha"
      }
    ]
  });
  const bindingPrepared = buildPreparedForFactRequirements({
    source: "pack_policy",
    schemaVersion: "tad_os_fact_requirements_v1",
    policyId: "fact.policy",
    sourceSetId: "source_set.alpha",
    factBindingCount: 1,
    factBindings: [
      {
        bindingRef: "binding.alpha",
        sourceSetId: "source_set.alpha",
        factType: "market_signal"
      }
    ]
  });
  const foreignBindingPrepared = buildPreparedForFactRequirements({
    source: "pack_policy",
    schemaVersion: "tad_os_fact_requirements_v1",
    policyId: "fact.policy",
    sourceSetId: "source_set.alpha",
    factBindingCount: 1,
    factBindings: [
      {
        bindingRef: "binding.alpha",
        sourceSetId: "source_set.foreign",
        factType: "market_signal"
      }
    ]
  });
  const countOnlyContext = buildActiveContextV2({ preparedRequestV2: countOnlyPrepared });
  const proxyOnlyContext = buildActiveContextV2({ preparedRequestV2: proxyOnlyPrepared });
  const bindingContext = buildActiveContextV2({ preparedRequestV2: bindingPrepared });
  const foreignBindingContext = buildActiveContextV2({ preparedRequestV2: foreignBindingPrepared });

  assert.equal(countOnlyContext.runtimePlan ?? null, null);
  assert.ok(countOnlyContext.missingFormalInputs.includes("factRequirements"));
  assert.equal(proxyOnlyContext.runtimePlan ?? null, null);
  assert.ok(proxyOnlyContext.missingFormalInputs.includes("factRequirements"));
  assert.equal(bindingContext.runtimePlan.factRequirements.factBindingCount, 1);
  assert.deepEqual(bindingContext.runtimePlan.factRequirements.factBindings, [
    {
      bindingRef: "binding.alpha",
      sourceSetId: "source_set.alpha",
      factType: "market_signal"
    }
  ]);
  assert.equal(foreignBindingContext.runtimePlan ?? null, null);
  assert.ok(foreignBindingContext.missingFormalInputs.includes("factRequirements"));
});
