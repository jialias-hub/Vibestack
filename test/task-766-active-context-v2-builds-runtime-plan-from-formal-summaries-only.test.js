"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildMainChainActiveContextInputs,
  buildActiveContextV2
} = require("../modules/active-context-v2");

function buildFormalPolicy() {
  return {
    policySource: "test_pack_policy",
    runtimeStrategyPack: {
      source: "pack_policy",
      schemaVersion: "tad_os_runtime_strategy_pack_test_v1",
      policyId: "test.runtime_strategy_pack",
      sourceSetId: "gen:1",
      version: "v1",
      nodeStrategies: {
        firstDraft: {
          provider: "pack_provider",
          modelName: "first_draft_model",
          timeoutMs: 1200,
          maxTokens: 240
        },
        draftCheck: {
          provider: "pack_provider",
          modelName: "draft_check_model",
          timeoutMs: 900,
          maxTokens: 160
        },
        repair: {
          provider: "pack_provider",
          modelName: "repair_model",
          timeoutMs: 1000,
          maxTokens: 180
        },
        finisher: {
          mode: "deterministic_finalize"
        }
      },
      guardrail: {
        source: "pack_policy"
      },
      delivery: {
        source: "pack_policy"
      },
      latency: {
        source: "pack_policy"
      },
      outputContract: {
        source: "pack_policy"
      },
      recovery: {
        source: "pack_policy"
      }
    },
    validationPolicy: {
      blockingIssueTypes: ["required_point_missing"]
    },
    repairPolicy: {
      llmRepairAllowed: true
    },
    failurePolicy: {
      providerFailureSource: "provider_policy"
    },
    promptAssemblyPolicy: {
      visibilityPolicy: {
        allowedCardSections: ["generation"]
      }
    },
    latencyProfile: {
      targetP95Ms: 1800
    },
    syncRepairPolicy: {
      enabled: true,
      allowedIssueClasses: ["blocking"]
    }
  };
}

test("task_766 active-context-v2 只消费正式对象构建 runtime plan", () => {
  const preparedRequestV2 = {
    requestId: "task_766",
    formalInputStatus: "ready",
    requestContext: {
      generationObligations: {
        schemaVersion: "tad_os_generation_obligations_v1",
        source: {
          sourceRef: "test.generation",
          sourceSetId: "gen:1",
          version: "v1"
        },
        requiredCorePoints: [
          { pointId: "p1", semanticLabel: "保持秩序" }
        ],
        outputContract: {
          titleFormat: "plain"
        }
      },
      validationObligations: {
        schemaVersion: "tad_os_validation_obligations_v1",
        source: {
          sourceRef: "test.validation",
          sourceSetId: "gen:1",
          version: "v1"
        },
        requiredPointIds: ["p1"],
        blockingIssueTypes: ["required_point_missing"]
      },
      factRequirements: {
        schemaVersion: "tad_os_fact_requirements_v1",
        source: "pack_policy",
        policyId: "test.fact_requirements.policy",
        sourceSetId: "gen:1",
        requiredFactIds: ["f1"],
        requiredFactTypes: ["weather_now"],
        factBindings: [
          {
            factId: "f1",
            factType: "weather_now",
            sourceSetId: "gen:1"
          }
        ]
      },
      packRuntimePolicy: buildFormalPolicy(),
      admittedFactSnapshot: {
        schemaVersion: "tad_os_fact_admission_snapshot_v2",
        admittedFacts: [
          { factId: "f1", factType: "weather_now", generationAllowed: true }
        ],
        blockedFacts: [],
        factSources: ["provider:weather_now"],
        decisionSource: "test.fact_snapshot"
      },
      generationObligationSummary: {
        formalInputPresent: true,
        formalInputStatus: "ready",
        primaryGenerationObligationSummarySource: "pma_v2"
      },
      validationObligationSummary: {
        formalInputPresent: true,
        formalInputStatus: "ready",
        primaryValidationObligationSummarySource: "pma_v2"
      },
      runtimePolicySummary: {
        formalInputPresent: true,
        formalInputStatus: "ready",
        primaryRuntimePolicySummarySource: "pma_v2"
      },
      factAvailabilitySummary: {
        formalInputPresent: true,
        formalInputStatus: "ready",
        primaryFactAvailabilitySummarySource: "pma_v2",
        sourceRef: "test.fact_snapshot"
      }
    }
  };

  const mainChainInputs = buildMainChainActiveContextInputs({
    preparedRequestV2
  });
  const activeContextV2 = buildActiveContextV2({
    preparedRequestV2
  });

  assert.equal(mainChainInputs.generationObligations.source.sourceRef, "test.generation");
  assert.equal(mainChainInputs.validationObligations.source.sourceRef, "test.validation");
  assert.equal(mainChainInputs.factRequirements.policyId, "test.fact_requirements.policy");
  assert.equal(mainChainInputs.packRuntimePolicy.policySource, "test_pack_policy");
  assert.equal(
    activeContextV2.runtimePlan.generationObligations.source.sourceRef,
    "test.generation"
  );
  assert.deepEqual(
    activeContextV2.runtimePlan.validationObligations.blockingIssueTypes,
    ["required_point_missing"]
  );
  assert.equal(activeContextV2.runtimePlan.factRequirements.policyId, "test.fact_requirements.policy");
  assert.equal(activeContextV2.runtimePlan.admittedFacts.admittedFacts.length, 1);
  assert.equal(activeContextV2.primarySourceTrace.formalInputsReady, true);
  assert.equal("legacyPrimaryReadsUsed" in (activeContextV2.diagnostics || {}), false);
  assert.equal(
    Object.keys(activeContextV2.runtimePlan).includes("generationObligations"),
    true
  );
});
