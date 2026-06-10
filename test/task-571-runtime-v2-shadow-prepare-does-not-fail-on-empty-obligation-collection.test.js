"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildRuntimeExecutionBundleV2 } = require("../modules/rnc-v2");

test("task_571 rnc-v2 在 obligation 不完整时不再制造空心卡", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      contextId: "active_context_v2:task571",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: "task571:source_set"
          },
          outputContract: {
            titleFormat: "plain_text"
          }
        },
        validationObligations: {
          source: {
            sourceSetId: "task571:source_set"
          }
        }
      }
    }
  });

  assert.equal(bundleV2.bundleSummary.bundlePresent, false);
  assert.equal(bundleV2.bundleSummary.cardCount, 0);
  assert.deepEqual(bundleV2.bundleSummary.cardNames, []);
  assert.deepEqual(bundleV2.bundleSummary.missingCardNames, [
    "firstDraftCard",
    "draftCheckCard",
    "repairCard",
    "finisherCard"
  ]);
  assert.equal(bundleV2.firstDraftCard, undefined);
  assert.equal(bundleV2.draftCheckCard, undefined);
  assert.equal(bundleV2.repairCard, undefined);
  assert.equal(bundleV2.finisherCard, undefined);
});

test("task_571 rnc-v2 不会伪造 generation 与 validation 已对齐", () => {
  const bundleV2 = buildRuntimeExecutionBundleV2({
    activeContextV2: {
      contextId: "active_context_v2:task571_alignment",
      formalInputPresent: true,
      formalInputStatus: "ready",
      runtimePlan: {
        generationObligations: {
          source: {},
          outputContract: {
            titleFormat: "plain_text"
          }
        },
        validationObligations: {
          source: {}
        },
        validationPolicy: {
          source: "pack_policy",
          strictness: "delivery_ready"
        }
      }
    }
  });

  assert.equal(bundleV2.draftCheckCard, undefined);
  assert.ok(bundleV2.bundleSummary.missingContracts.includes("alignedObligationSources"));
});
