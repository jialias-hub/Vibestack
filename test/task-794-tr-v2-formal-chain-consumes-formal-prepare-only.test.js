"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildRuntimeV2FormalChain } = require("../modules/tr-v2/orchestrator");

function buildBundle(summaryOverrides = {}) {
  return {
    schemaVersion: "tad_os_runtime_execution_bundle_v2",
    bundleSummary: {
      bundlePresent: true,
      cardNames: ["firstDraftCard"],
      serializedSize: 1,
      profileMode: "runtime_execution_bundle_v2_strict",
      ...summaryOverrides
    },
    firstDraftCard: {
      nodeId: "tr-v2.first_draft"
    }
  };
}

test("task_794 tr-v2 formal chain 不再从 prepareContext 阴影字段回填正式 bundle", () => {
  const chain = buildRuntimeV2FormalChain({
    sessionRecord: {
      prepareContext: {
        runtimeExecutionBundleV2: buildBundle(),
        runtimeV2FormalPrepare: {
          formalStatus: "failed",
          formalBundlePresent: false,
          formalMainlineStatus: "failed",
          formalMainlineFailureStage: "runtime_execution_bundle_v2",
          formalMainlineFailureReason: "missing_runtime_execution_bundle_v2",
          bundleSummaryV2: null,
          activeContextV2Summary: {
            requestId: "formal_only"
          },
          runtimeExecutionBundleV2: null,
          activeContextV2: null,
          preparedRequestV2: {
            requestId: "formal_only"
          }
        }
      }
    }
  });

  assert.equal(chain.formalStatus, "failed");
  assert.equal(chain.formalMainline.bundlePresent, false);
  assert.equal(chain.formalMainline.failureReason, "missing_runtime_execution_bundle_v2");
  assert.equal(chain.formalMainline.bundleSummaryV2 ?? null, null);
});

test("task_794 tr-v2 formal chain 摘要只读取 formalPrepare 正式视图", () => {
  const chain = buildRuntimeV2FormalChain({
    sessionRecord: {
      prepareContext: {
        activeContextV2: {
          summary: {
            requestId: "shadow_context"
          }
        },
        runtimeV2FormalPrepare: {
          formalStatus: "ready",
          formalBundlePresent: true,
          formalMainlineStatus: "prepared",
          bundleSummaryV2: {
            bundlePresent: true,
            serializedSize: 7
          },
          activeContextV2Summary: {
            requestId: "formal_context"
          },
          runtimeExecutionBundleV2: buildBundle({
            serializedSize: 7
          }),
          activeContextV2: {
            summary: {
              requestId: "formal_context"
            }
          },
          preparedRequestV2: {
            requestId: "formal_request"
          }
        }
      }
    }
  });

  assert.equal(chain.formalMainline.bundleSummaryV2.serializedSize, 7);
  assert.deepEqual(chain.formalMainline.activeContextV2Summary, {
    requestId: "formal_context"
  });
});
