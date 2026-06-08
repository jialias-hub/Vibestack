"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildRuntimeFailureSummary
} = require("../api/school-safety-runtime-workbench-routes");

test("school-safety-v2 workbench failureSummary 在最终可交付时优先返回 completed", () => {
  const result = buildRuntimeFailureSummary({
    chainResult: {
      runtimeV2Formal: {
        formalStatus: "completed",
        chain: {
          failureStage: "firstDraft",
          failureReason: "invalid_generated_draft_schema",
          nodeResults: {
            firstDraft: {
              status: "failed",
              failureClass: "invalid_generated_draft",
              failureReason: "invalid_generated_draft_schema"
            },
            repair: {
              status: "executed"
            }
          }
        }
      },
      finalGuardrailDecision: {
        allowed: true
      }
    }
  });

  assert.deepEqual(result, {
    phase: "completed",
    category: "completed",
    reason: "completed",
    failureStage: "firstDraft",
    failureReason: "invalid_generated_draft_schema"
  });
});

test("school-safety-v2 workbench failureSummary 在最终被拦截时仍返回真实失败阶段", () => {
  const result = buildRuntimeFailureSummary({
    chainResult: {
      runtimeV2Formal: {
        formalStatus: "failed",
        chain: {
          failureStage: "firstDraft",
          failureReason: "provider_timeout",
          nodeResults: {
            firstDraft: {
              status: "failed",
              failureClass: "provider_timeout",
              failureReason: "provider_timeout"
            }
          }
        }
      },
      finalGuardrailDecision: {
        allowed: false,
        decisionCode: "runtime_v2_not_completed"
      }
    }
  });

  assert.deepEqual(result, {
    phase: "firstDraft",
    category: "provider_timeout",
    reason: "provider_timeout",
    failureStage: "firstDraft",
    failureReason: "provider_timeout"
  });
});
