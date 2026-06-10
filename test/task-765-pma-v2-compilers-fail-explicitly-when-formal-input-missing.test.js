"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  compileGenerationObligationSummary,
  compileValidationObligationSummary,
  compileRuntimePolicySummary,
  compileFactAdmissionSourceAvailabilitySummary,
  compileGenerationTaskPlanSkeleton
} = require("../modules/pma-v2");

test("task_765 pma-v2 编译器缺正式输入时显式返回 missing_formal_input", () => {
  const generationSummary = compileGenerationObligationSummary();
  const validationSummary = compileValidationObligationSummary();
  const runtimePolicySummary = compileRuntimePolicySummary();
  const factAdmissionSummary = compileFactAdmissionSourceAvailabilitySummary();
  const skeletonResult = compileGenerationTaskPlanSkeleton();

  for (const summary of [
    generationSummary,
    validationSummary,
    runtimePolicySummary,
    factAdmissionSummary,
    skeletonResult.generationTaskPlanSkeleton
  ]) {
    assert.equal(summary.formalInputPresent, false);
    assert.equal(summary.formalInputStatus, "missing_formal_input");
  }
});
