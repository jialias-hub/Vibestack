"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  prepareExecutionRequestV2,
  resolveExecutionRoute,
  normalizeInput
} = require("../modules/pma-v2");

function buildRequestInputContract() {
  return {
    schemaVersion: "tad_os_pma_v2_request_input_contract_test_v1",
    contractSource: "pack_request_contract",
    inputSlots: {
      requestGoal: {
        required: true,
        semanticKey: "request_goal"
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

function buildFormalRuntimeInputs() {
  return {
    generationObligations: {
      source: {
        sourceRef: "pack.generation"
      },
      requiredCorePoints: [
        { pointId: "point_a" }
      ],
      outputContract: {
        format: "brief"
      }
    },
    validationObligations: {
      source: {
        sourceRef: "pack.validation"
      },
      requiredPointIds: ["point_a"],
      blockingIssueTypes: ["missing_required_point"]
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
  };
}

function buildSelectionCandidate(overrides = {}) {
  return {
    candidateId: "route.pack.alpha.scenario.primary",
    packId: "pack.alpha",
    scenarioRef: "scenario.primary",
    recipientProfileRef: "recipient.standard",
    transportProfileRef: "transport.standard",
    deliveryProfileRef: "delivery.review",
    ...overrides
  };
}

function buildRequest(overrides = {}) {
  return {
    requestId: "pma_v2_pack_route_compile_001",
    packId: "pack.alpha",
    scenarioRef: "scenario.primary",
    recipientProfileRef: "recipient.standard",
    transportProfileRef: "transport.standard",
    deliveryProfileRef: "delivery.review",
    requestInputContract: buildRequestInputContract(),
    inputSlots: {
      requestGoal: {
        intent: "produce_brief"
      }
    },
    inputRefs: {
      outputTarget: "target.brief"
    },
    ...overrides
  };
}

test("pma-v2 没有路由匹配证明时不能把字段校验结果当作 resolved", () => {
  const normalizedInput = normalizeInput(buildRequest({
    selectionIndex: [buildSelectionCandidate()]
  }));
  const executionRoute = resolveExecutionRoute(normalizedInput);
  const prepared = prepareExecutionRequestV2(buildRequest({
    selectionIndex: [buildSelectionCandidate()]
  }));

  assert.equal(executionRoute.routeStatus, "missing_route_matcher");
  assert.equal(executionRoute.routeMatcherStatus, "missing_route_matcher");
  assert.equal(executionRoute.packRef ?? null, null);
  assert.equal(prepared.normalizedInput.formalInputStatus, "missing_route_matcher");
  assert.equal(prepared.preparedRequestV2.formalInputStatus, "missing_route_matcher");
});

test("pma-v2 没有正式运行输入且没有显式 Pack 编译能力时显式失败", () => {
  const prepared = prepareExecutionRequestV2(buildRequest(), {
    selectionIndex: [buildSelectionCandidate()]
  });

  assert.equal(prepared.executionRoute.routeStatus, "resolved");
  assert.equal(prepared.normalizedInput.formalInputStatus, "missing_pack_compilation_input");
  assert.equal(prepared.normalizedInput.packCompilationStatus, "missing_pack_compilation_input");
  assert.equal(prepared.preparedRequestV2.formalInputStatus, "missing_pack_compilation_input");
  assert.equal(prepared.preparedRequestV2.packCompilationStatus, "missing_pack_compilation_input");
});

test("pma-v2 可以通过显式注入的 Pack 解析与编译能力生成正式运行输入", () => {
  const resolverCalls = [];
  const compilerCalls = [];
  const prepared = prepareExecutionRequestV2(
    buildRequest(),
    {
      selectionIndex: [buildSelectionCandidate()],
      packResolver(payload) {
        resolverCalls.push(payload);
        return {
          packRef: payload.packId,
          scenarioRef: payload.scenarioRef,
          compileSourceRef: "pack.alpha.source"
        };
      },
      packCompiler: {
        compileFormalRuntimeInputs(payload) {
          compilerCalls.push(payload);
          assert.equal(payload.resolvedPack.compileSourceRef, "pack.alpha.source");
          return {
            formalRuntimeInputs: buildFormalRuntimeInputs()
          };
        }
      }
    }
  );

  assert.equal(resolverCalls.length, 1);
  assert.equal(compilerCalls.length, 1);
  assert.equal(prepared.normalizedInput.formalInputStatus, "ready");
  assert.equal(prepared.normalizedInput.packCompilationStatus, "ready");
  assert.equal(prepared.preparedRequestV2.requestContext.generationObligations.source.sourceRef, "pack.generation");
  assert.equal(
    prepared.preparedRequestV2.requestContext.generationObligationSummary.primaryGenerationObligationSummarySource,
    "pma_v2"
  );
});

test("pma-v2 请求体夹带正式运行输入不能绕过 Pack 编译器", () => {
  const prepared = prepareExecutionRequestV2(buildRequest({
    formalRuntimeInputs: buildFormalRuntimeInputs()
  }), {
    selectionIndex: [buildSelectionCandidate()],
    packResolver(payload) {
      return {
        packId: payload.packId,
        scenarioRef: payload.scenarioRef
      };
    }
  });

  assert.equal(prepared.executionRoute.routeStatus, "resolved");
  assert.equal(prepared.normalizedInput.formalInputStatus, "missing_pack_compilation_input");
  assert.equal(prepared.normalizedInput.packCompilationStatus, "missing_pack_compilation_input");
  assert.equal(prepared.preparedRequestV2.requestContext.generationObligations ?? null, null);
  assert.equal("rawInput" in prepared.normalizedInput, false);
});

test("pma-v2 Pack resolver 返回与路由不一致的 Pack 归属时必须失败", () => {
  const compilerCalls = [];
  const prepared = prepareExecutionRequestV2(buildRequest(), {
    selectionIndex: [buildSelectionCandidate()],
    packResolver() {
      return {
        packId: "pack.other",
        scenarioRef: "scenario.primary"
      };
    },
    packCompiler: {
      compileFormalRuntimeInputs(payload) {
        compilerCalls.push(payload);
        return {
          formalRuntimeInputs: buildFormalRuntimeInputs()
        };
      }
    }
  });

  assert.equal(compilerCalls.length, 0);
  assert.equal(prepared.executionRoute.routeStatus, "resolved");
  assert.equal(prepared.normalizedInput.formalInputStatus, "invalid_pack_resolution");
  assert.equal(prepared.normalizedInput.packCompilationStatus, "invalid_pack_resolution");
  assert.equal(prepared.normalizedInput.packCompilationDiagnostics.reason, "resolver_route_ownership_mismatch");
});

test("pma-v2 Pack resolver 返回与路由不一致的 profile 归属时必须失败", () => {
  const compilerCalls = [];
  const prepared = prepareExecutionRequestV2(buildRequest(), {
    selectionIndex: [buildSelectionCandidate()],
    packResolver(payload) {
      return {
        packId: payload.packId,
        scenarioRef: payload.scenarioRef,
        recipientProfileRef: "recipient.other",
        transportProfileRef: payload.transportProfileRef,
        deliveryProfileRef: payload.deliveryProfileRef
      };
    },
    packCompiler: {
      compileFormalRuntimeInputs(payload) {
        compilerCalls.push(payload);
        return {
          formalRuntimeInputs: buildFormalRuntimeInputs()
        };
      }
    }
  });

  assert.equal(compilerCalls.length, 0);
  assert.equal(prepared.executionRoute.routeStatus, "resolved");
  assert.equal(prepared.normalizedInput.formalInputStatus, "invalid_pack_resolution");
  assert.equal(prepared.normalizedInput.packCompilationStatus, "invalid_pack_resolution");
  assert.equal(prepared.normalizedInput.packCompilationDiagnostics.reason, "resolver_route_ownership_mismatch");
  assert.equal(prepared.normalizedInput.packCompilationDiagnostics.routeRecipientProfileRef, "recipient.standard");
  assert.equal(prepared.normalizedInput.packCompilationDiagnostics.resolvedRecipientProfileRef, "recipient.other");
});

test("pma-v2 selectionIndex 无匹配和多匹配都必须失败", () => {
  const unmatched = resolveExecutionRoute(normalizeInput(buildRequest(), {
    selectionIndex: [
      buildSelectionCandidate({
        scenarioRef: "scenario.other"
      })
    ]
  }));
  const conflicted = resolveExecutionRoute(normalizeInput(buildRequest(), {
    selectionIndex: [
      buildSelectionCandidate({ candidateId: "route.a" }),
      buildSelectionCandidate({ candidateId: "route.b" })
    ]
  }));

  assert.equal(unmatched.routeStatus, "unmatched_route_input");
  assert.equal(unmatched.routeMatcherStatus, "no_matching_route_candidate");
  assert.equal(unmatched.packRef ?? null, null);
  assert.equal(conflicted.routeStatus, "conflicting_route_input");
  assert.equal(conflicted.routeMatcherStatus, "conflicting_route_candidates");
  assert.equal(conflicted.packRef ?? null, null);
});
