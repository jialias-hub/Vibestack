"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  prepareExecutionRequestV2,
  compileGenerationObligationSummary,
  compileValidationObligationSummary,
  compileRuntimePolicySummary,
  compileExpressionBoundarySummary,
  compileRevisionConstraintSummary,
  compileExecutionBudgetSummary,
  compileGenerationPlanSkeleton,
  buildFactAdmissionSourceSummary,
  compileFactAvailabilitySummary
} = require("../modules/pma-v2");

function buildFormalContract() {
  return {
    schemaVersion: "tad_os_pma_request_input_contract_test_v1",
    contractSource: "pack_request_contract",
    inputSlots: {
      businessGoal: {
        required: true,
        semanticKey: "business_goal"
      },
      scopeDescriptor: {
        required: true,
        semanticKey: "scope_descriptor"
      },
      scheduleDescriptor: {
        required: false,
        semanticKey: "schedule_descriptor"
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

function buildSelectionCandidate() {
  return {
    candidateId: "route.market.analysis",
    packId: "pack.sic.market",
    scenarioRef: "market_analysis",
    recipientProfileRef: "briefing",
    transportProfileRef: "briefing",
    deliveryProfileRef: "async_review"
  };
}

function buildFormalRuntimeInputs(overrides = {}) {
  return {
    generationObligations: {
      source: {
        sourceRef: "pack.generation",
        sourceSetId: "set_generation",
        version: "v1"
      },
      requiredCorePoints: [
        { pointId: "point_a" },
        { pointId: "point_b" }
      ],
      outputContract: {
        format: "briefing"
      }
    },
    validationObligations: {
      source: {
        sourceRef: "pack.validation",
        sourceSetId: "set_generation",
        version: "v1"
      },
      requiredPointIds: ["point_a", "point_b"],
      blockingIssueTypes: ["missing_required_point"]
    },
    packRuntimePolicy: buildPackRuntimePolicy(),
    packRuntimePolicyDiagnostics: {
      policyConsumers: ["tr_v2", "active_context_v2"],
      authorityReadPathSummary: {
        primary: "pack_runtime_policy"
      }
    },
    expressionBoundaryContract: {
      recipientBoundaryContract: {
        allowedHelpTargets: ["support_team"]
      }
    },
    repairRestrictionContract: {
      patchScope: "restricted_partial",
      forbidWholeRewrite: true
    },
    executionProfile: {
      profileMode: "multi_stage"
    },
    factAdmissionSnapshot: {
      admittedFacts: [
        {
          factId: "fact_a",
          factType: "market_signal"
        },
        {
          factId: "fact_b",
          factType: "market_signal"
        }
      ],
      blockedFacts: [
        {
          factId: "fact_c",
          factType: "outdated_reference"
        }
      ],
      factSources: ["provider:registry", "registry:manual"],
      preferredFactSource: "provider:registry"
    },
    ...overrides
  };
}

function buildRuntimeStrategyPack(overrides = {}) {
  const sourceSetId = "set_runtime_strategy";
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
    ...overrides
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
      sourceSetId: "set_runtime_strategy",
      allowedCardSections: ["generation"]
    },
    validationPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_validation_policy_test_v1",
      policyId: "validation.sample",
      sourceSetId: "set_runtime_strategy",
      strictness: "delivery_ready"
    },
    repairPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_repair_policy_test_v1",
      policyId: "repair.sample",
      sourceSetId: "set_runtime_strategy",
      maxRounds: 2
    },
    failurePolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_failure_policy_test_v1",
      policyId: "failure.sample",
      sourceSetId: "set_runtime_strategy"
    },
    deliveryDecision: {
      source: "pack_policy",
      schemaVersion: "tad_os_delivery_decision_test_v1",
      decisionId: "delivery.sample",
      sourceSetId: "set_runtime_strategy"
    },
    runtimeStrategyPack: buildRuntimeStrategyPack(),
    ...overrides
  };
}

function buildStrictOptions({ formalRuntimeInputs = buildFormalRuntimeInputs() } = {}) {
  return {
    selectionIndex: [buildSelectionCandidate()],
    packResolver(payload) {
      return {
        packId: payload.packId,
        scenarioRef: payload.scenarioRef,
        compileSourceRef: "pack.sic.market.runtime"
      };
    },
    packCompiler: {
      compileFormalRuntimeInputs(payload) {
        assert.equal(payload.resolvedPack.compileSourceRef, "pack.sic.market.runtime");
        return {
          formalRuntimeInputs
        };
      }
    }
  };
}

function buildFormalRequest(overrides = {}) {
  return {
    requestId: "pma_v2_formal_boundary_001",
    inputSource: "sic_console",
    packId: "pack.sic.market",
    scenarioRef: "market_analysis",
    recipientProfileRef: "briefing",
    transportProfileRef: "briefing",
    deliveryProfileRef: "async_review",
    packVariantRef: "variant.market.v1",
    intentTargetRef: "intent.market.analysis",
    requestInputContract: buildFormalContract(),
    inputSlots: {
      businessGoal: {
        objective: "channel_expansion"
      },
      scopeDescriptor: {
        market: "oilfield_materials",
        geography: "cn_east"
      },
      scheduleDescriptor: {
        requestedAt: "2026-05-02T10:00:00+08:00"
      }
    },
    inputRefs: {
      outputTarget: "target.briefing"
    },
    ...overrides
  };
}

test("pma-v2 严格正式链只消费 contract/slots/refs，并且主对象不回流业务字段", () => {
  const prepared = prepareExecutionRequestV2(buildFormalRequest(), buildStrictOptions());

  assert.equal(prepared.normalizedInput.formalInputStatus, "ready");
  assert.deepEqual(prepared.normalizedInput.missingFormalInputs, []);
  assert.deepEqual(
    Object.keys(prepared.normalizedInput.inputSlots || {}).sort(),
    ["businessGoal", "scheduleDescriptor", "scopeDescriptor"]
  );
  assert.deepEqual(
    Object.keys(prepared.normalizedInput.inputRefs || {}).sort(),
    ["outputTarget"]
  );
  assert.equal(prepared.normalizedInput.routeContext.routeStatus, "resolved");
  assert.equal(prepared.normalizedInput.routeContext.selectedPackRef, "pack.sic.market");
  assert.equal(prepared.normalizedInput.routeContext.selectedScenarioRef, "market_analysis");
  assert.equal(prepared.normalizedInput.routeRefs.packVariantRef, "variant.market.v1");
  assert.equal(prepared.normalizedInput.routeRefs.intentTargetRef, "intent.market.analysis");

  for (const target of [
    prepared.normalizedInput,
    prepared.normalizedInput.formalRequestInput,
    prepared.inputProjection,
    prepared.executionStrategyContext,
    prepared.preparedRequestV2,
    prepared.preparedRequestV2.requestContext
  ]) {
    assert.equal("rawInput" in target, false);
    assert.equal("formalRuntimeInputs" in target, target === prepared.normalizedInput);
  }

  assert.equal(prepared.inputProjection.deliveryProfile.transportProfileRef, "briefing");
  assert.equal(prepared.inputProjection.deliveryProfile.deliveryProfileRef, "async_review");
  assert.equal(prepared.inputProjection.routeStatus, "resolved");
  assert.equal(prepared.inputProjection.requestInputContract.contractSource, "pack_request_contract");
  assert.equal(prepared.executionStrategyContext.formalInputStatus, "ready");
  assert.equal(prepared.preparedRequestV2.formalInputStatus, "ready");
  assert.equal(
    prepared.preparedRequestV2.requestContext.generationObligationSummary.primaryGenerationObligationSummarySource,
    "pma_v2"
  );
  assert.equal(
    prepared.preparedRequestV2.requestContext.factAvailabilitySummary.primaryFactAvailabilitySummarySource,
    "pma_v2"
  );
  assert.equal(
    prepared.preparedRequestV2.requestContext.runtimePolicySummary.primaryRuntimePolicySummarySource,
    "pma_v2"
  );
  assert.equal(
    prepared.preparedRequestV2.requestContext.generationPlanSkeleton.primaryGenerationPlanSkeletonSource,
    "pma_v2"
  );
  assert.equal(
    prepared.preparedRequestV2.requestContext.generationObligationSummary.sourceRef,
    "pack.generation"
  );
  assert.equal(
    prepared.preparedRequestV2.requestContext.factAdmissionSourceSummary.shapeSummary.structuredFactCount,
    3
  );
  assert.equal(
    "localityScopedFactCount" in prepared.preparedRequestV2.requestContext.factAdmissionSourceSummary.shapeSummary,
    false
  );
});

test("pma-v2 缺正式 contract 输入时显式返回 missing_formal_input，summary 不做回填", () => {
  const prepared = prepareExecutionRequestV2({
    requestId: "pma_v2_missing_formal_001",
    packId: "pack.sic.market",
    scenarioRef: "market_analysis",
    recipientProfileRef: "briefing",
    transportProfileRef: "briefing",
    deliveryProfileRef: "async_review",
  }, buildStrictOptions());

  assert.equal(prepared.executionRoute.routeStatus, "resolved");
  assert.equal(prepared.normalizedInput.formalInputStatus, "missing_formal_input");
  assert.equal(prepared.executionStrategyContext.formalInputStatus, "missing_formal_input");
  assert.equal(prepared.preparedRequestV2.formalInputStatus, "missing_formal_input");
  assert.equal(prepared.inputProjection.formalInputStatus, "missing_formal_input");

  const generationSummary = compileGenerationObligationSummary({
    generationObligations: {
      schemaVersion: "only_schema_is_not_enough"
    }
  });
  const validationSummary = compileValidationObligationSummary({
    validationObligations: {
      schemaVersion: "only_schema_is_not_enough"
    }
  });
  const runtimePolicySummary = compileRuntimePolicySummary({
    packRuntimePolicy: {},
    packRuntimePolicyDiagnostics: {
      policySource: "should_not_backfill",
      admissionState: "should_not_backfill",
      authorityReadPathSummary: {
        primary: "should_not_backfill"
      }
    }
  });
  const expressionSummary = compileExpressionBoundarySummary({
    expressionBoundaryContract: {}
  });
  const revisionSummary = compileRevisionConstraintSummary({
    repairRestrictionContract: {}
  });
  const executionBudgetSummary = compileExecutionBudgetSummary({
    executionProfile: {}
  });
  const skeletonResult = compileGenerationPlanSkeleton({
    generationObligationSummary: {
      formalInputPresent: false,
      formalInputStatus: "missing_formal_input"
    },
    runtimePolicySummary: {
      formalInputPresent: false,
      formalInputStatus: "missing_formal_input"
    }
  });

  for (const summary of [
    generationSummary,
    validationSummary,
    runtimePolicySummary,
    expressionSummary,
    revisionSummary,
    executionBudgetSummary,
    skeletonResult.generationPlanSkeleton
  ]) {
    assert.equal(summary.formalInputStatus, "missing_formal_input");
  }

  assert.equal(runtimePolicySummary.policySource ?? null, null);
  assert.equal(runtimePolicySummary.admissionState ?? null, null);
  assert.equal(runtimePolicySummary.authorityTrace ?? null, null);
  assert.equal(skeletonResult.formalInputPresent, false);
});

test("pma-v2 runtime policy 只靠壳字段和薄节点参数时不应被判为 ready", () => {
  const runtimePolicySummary = compileRuntimePolicySummary({
    packRuntimePolicy: {
      policySource: "pack_policy",
      admissionState: "ready",
      validationPolicy: {
        strictness: "delivery_ready"
      },
      nodeRuntimePolicy: {
        firstDraft: {
          provider: "pack_provider",
          modelName: "first_draft_model",
          timeoutMs: 1200,
          maxTokens: 240
        }
      }
    },
    packRuntimePolicyDiagnostics: {
      policySource: "pack_policy",
      admissionState: "ready"
    }
  });

  assert.equal(runtimePolicySummary.formalInputPresent, false);
  assert.equal(runtimePolicySummary.formalInputStatus, "missing_formal_input");
  assert.equal(runtimePolicySummary.preferredPolicyForm, "runtime_strategy_pack");
  assert.equal(runtimePolicySummary.policySource ?? null, null);
  assert.equal(runtimePolicySummary.admissionState ?? null, null);
  assert.equal(runtimePolicySummary.policyConsumers ?? null, null);
  assert.equal(runtimePolicySummary.diagnostics.runtimeStrategyPackPresent, false);
  assert.equal(runtimePolicySummary.diagnostics.runtimeStrategyPackReady, false);
  assert.deepEqual(
    Object.keys(runtimePolicySummary.diagnostics).sort(),
    [
      "noBusinessSpecificCompilerBranch",
      "policyDiagnosticsPresent",
      "runtimeStrategyPackPreferred",
      "runtimeStrategyPackPresent",
      "runtimeStrategyPackReady",
      "source"
    ]
  );
});

test("pma-v2 runtimeStrategyPack 可作为正式 runtime policy 主输入且不公开旧形态诊断", () => {
  const runtimePolicySummary = compileRuntimePolicySummary({
    packRuntimePolicy: buildPackRuntimePolicy({
      validationPolicy: {
        source: "pack_policy",
        schemaVersion: "tad_os_validation_policy_test_v1",
        policyId: "validation.sample",
        sourceSetId: "set_runtime_strategy",
        strictness: "audit_only"
      }
    })
  });

  assert.equal(runtimePolicySummary.formalInputPresent, true);
  assert.equal(runtimePolicySummary.formalInputStatus, "ready");
  assert.equal(runtimePolicySummary.preferredPolicyForm, "runtime_strategy_pack");
  assert.equal(runtimePolicySummary.policySource, "pack_policy");
  assert.equal(runtimePolicySummary.runtimeStrategyPackSummary.nodeStrategiesSummary.firstDraft.mode, "fast_llm");
  assert.equal(
    runtimePolicySummary.runtimeStrategyPackSummary.deliverySummary.mode,
    "strict_block"
  );
  assert.equal(runtimePolicySummary.runtimeStrategyPackSummary.latencySummary.draftCheckBudgetMs, 700);
  assert.equal(runtimePolicySummary.diagnostics.runtimeStrategyPackPreferred, true);
  assert.equal(runtimePolicySummary.validationPolicySummary.strictness, "audit_only");
  assert.deepEqual(
    Object.keys(runtimePolicySummary.diagnostics).sort(),
    [
      "noBusinessSpecificCompilerBranch",
      "policyDiagnosticsPresent",
      "runtimeStrategyPackPreferred",
      "runtimeStrategyPackPresent",
      "runtimeStrategyPackReady",
      "source"
    ]
  );
});

test("pma-v2 非正式旧字段并存时若策略包不完整，仍不会放行", () => {
  const runtimePolicySummary = compileRuntimePolicySummary({
    packRuntimePolicy: buildPackRuntimePolicy({
      runtimeStrategyPack: buildRuntimeStrategyPack({
        recovery: null
      }),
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
    })
  });

  assert.equal(runtimePolicySummary.formalInputPresent, false);
  assert.equal(runtimePolicySummary.formalInputStatus, "missing_formal_input");
  assert.equal(runtimePolicySummary.preferredPolicyForm, "runtime_strategy_pack");
  assert.equal(runtimePolicySummary.diagnostics.runtimeStrategyPackPresent, true);
  assert.deepEqual(
    Object.keys(runtimePolicySummary.diagnostics).sort(),
    [
      "noBusinessSpecificCompilerBranch",
      "policyDiagnosticsPresent",
      "runtimeStrategyPackPreferred",
      "runtimeStrategyPackPresent",
      "runtimeStrategyPackReady",
      "source"
    ]
  );
});

test("pma-v2 路由输入非法时，主状态必须转成 invalid_route_input，非法路由 ref 不进入正式对象", () => {
  const prepared = prepareExecutionRequestV2(buildFormalRequest({
    scenarioRef: "bad theme",
    packVariantRef: "bad variant ref",
    intentTargetRef: "bad intent ref"
  }), buildStrictOptions());

  assert.equal(prepared.executionRoute.routeStatus, "invalid_route_input");
  assert.equal(prepared.normalizedInput.formalInputStatus, "invalid_route_input");
  assert.equal(prepared.executionStrategyContext.formalInputStatus, "invalid_route_input");
  assert.equal(prepared.preparedRequestV2.formalInputStatus, "invalid_route_input");
  assert.equal(prepared.inputProjection.routeContext.selectedPackRef ?? null, null);
  assert.equal(prepared.inputProjection.routeContext.selectedScenarioRef ?? null, null);
  assert.equal(prepared.normalizedInput.routeRefs?.packVariantRef ?? null, null);
  assert.equal(prepared.normalizedInput.routeRefs?.intentTargetRef ?? null, null);
  assert.deepEqual(
    prepared.inputProjection.routeContext.routeRefDiagnostics.invalidRefFields,
    ["packVariantRef", "intentTargetRef"]
  );
});

test("pma-v2 fact admission 三层对象对 preferredFactSource 的正式状态保持一致，并忽略外部 summary 伪注入", () => {
  const prepared = prepareExecutionRequestV2(buildFormalRequest({
    requestId: "pma_v2_fact_consistency_001",
    formalRuntimeInputs: {
      factAdmissionSnapshot: {
        preferredFactSource: "provider.weather"
      },
      factAvailabilitySummary: {
        primaryFactAvailabilitySummarySource: "foreign_injected"
      }
    }
  }), buildStrictOptions({
    formalRuntimeInputs: buildFormalRuntimeInputs({
      factAdmissionSnapshot: {
        preferredFactSource: "provider.weather"
      },
      factAvailabilitySummary: {
        primaryFactAvailabilitySummarySource: "foreign_injected"
      }
    })
  }));

  const sourceSummary = buildFactAdmissionSourceSummary({
    admittedFactSnapshot: prepared.admittedFactSnapshot
  });
  const availabilitySummary = compileFactAvailabilitySummary({
    admittedFactSnapshot: prepared.admittedFactSnapshot,
    factAdmissionSourceSummary: sourceSummary
  });

  assert.equal(prepared.admittedFactSnapshot.formalInputStatus, "ready");
  assert.equal(sourceSummary.formalInputStatus, "ready");
  assert.equal(availabilitySummary.formalInputStatus, "ready");
  assert.equal(sourceSummary.preferredFactSource, "provider.weather");
  assert.equal(availabilitySummary.preferredFactSource, "provider.weather");
  assert.equal(
    prepared.preparedRequestV2.requestContext.factAvailabilitySummary.primaryFactAvailabilitySummarySource,
    "pma_v2"
  );
});
