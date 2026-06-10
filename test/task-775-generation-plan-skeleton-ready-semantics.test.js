"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  compileGenerationPlanSkeleton
} = require("../modules/pma-v2/compile-generation-task-plan-skeleton");

function createReadySummary(fields = {}) {
  return {
    formalInputPresent: true,
    formalInputStatus: "ready",
    ...fields
  };
}

test("task_775 单个摘要 ready 时 generation plan skeleton 不能整体 ready", () => {
  const result = compileGenerationPlanSkeleton({
    factAvailabilitySummary: createReadySummary({
      preferredFactSource: "provider"
    })
  });

  assert.equal(result.formalInputPresent, false);
  assert.equal(result.formalInputStatus, "missing_formal_input");
  assert.equal(result.generationPlanSkeleton.formalInputPresent, false);
  assert.equal(result.generationPlanSkeleton.formalInputStatus, "missing_formal_input");
  assert.equal(result.generationPlanSkeleton.body.factAvailabilitySummary.preferredFactSource, "provider");
});

test("task_775 generation / validation / runtime 三个核心摘要 ready 时 skeleton 可整体 ready", () => {
  const result = compileGenerationPlanSkeleton({
    generationObligationSummary: createReadySummary({
      openingRequirement: { required: true },
      closureRequirement: { required: true },
      outputContract: {
        titleWrapperPolicy: {
          required: false
        }
      },
      requiredCorePointCount: 2
    }),
    validationObligationSummary: createReadySummary({
      requiredPointIdCount: 3
    }),
    runtimePolicySummary: createReadySummary({
      promptAssemblyPolicySummary: { mode: "node_card_primary" },
      validationPolicySummary: { strictness: "blocking" }
    })
  });

  assert.equal(result.formalInputPresent, true);
  assert.equal(result.formalInputStatus, "ready");
  assert.equal(result.generationPlanSkeleton.formalInputPresent, true);
  assert.equal(result.generationPlanSkeleton.formalInputStatus, "ready");
  assert.equal(result.generationPlanSkeleton.body.generationPointCount, 2);
  assert.equal(result.generationPlanSkeleton.body.validationPointCount, 3);
  assert.equal(result.generationPlanSkeleton.body.promptAssemblyPolicySummary.mode, "node_card_primary");
});

test("task_775 缺少核心摘要时即使其他增强摘要 ready 也仍为 missing_formal_input", () => {
  const result = compileGenerationPlanSkeleton({
    generationObligationSummary: createReadySummary({
      outputContract: {
        titleWrapperPolicy: {
          required: false
        }
      }
    }),
    runtimePolicySummary: createReadySummary({
      promptAssemblyPolicySummary: { mode: "node_card_primary" }
    }),
    factAvailabilitySummary: createReadySummary({
      preferredFactSource: "provider"
    }),
    expressionBoundarySummary: createReadySummary({
      audienceBoundarySummary: { allowedHelpTargetCount: 1 }
    }),
    revisionConstraintSummary: createReadySummary({
      patchScope: "targeted_patch_only"
    }),
    executionBudgetSummary: createReadySummary({
      profileMode: "standard"
    })
  });

  assert.equal(result.formalInputPresent, false);
  assert.equal(result.formalInputStatus, "missing_formal_input");
  assert.equal(result.generationPlanSkeleton.formalInputPresent, false);
  assert.equal(result.generationPlanSkeleton.formalInputStatus, "missing_formal_input");
  assert.equal(result.generationPlanSkeleton.body.outputContract.titleWrapperPolicy.required, false);
  assert.equal(Object.hasOwn(result.generationPlanSkeleton.body.outputContract, "titleFormat"), false);
  assert.equal(result.generationPlanSkeleton.body.validationPointCount, 0);
});
