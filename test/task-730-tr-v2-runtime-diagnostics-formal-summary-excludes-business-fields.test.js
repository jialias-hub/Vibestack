"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildRuntimeDiagnostics } = require("../modules/tr-v2/runtime-diagnostics");

test("task_730 formal diagnostics 只从卡片引用汇总选择信息", () => {
  const diagnostics = buildRuntimeDiagnostics({
    runtimeExecutionBundleV2: {
      activeContextRef: "active_context_v2:diagnostics",
      firstDraftCard: {
        packSelectionRef: "active_context_v2:diagnostics",
        requestAdaptationRef: "active_context_v2:diagnostics"
      },
      activeContextV2: {
        packSelection: {
          packId: "pack:forbidden",
          packKind: "forbidden_pack_kind",
          themeId: "forbidden_theme_id",
          audienceMode: "forbidden_audience_mode"
        },
        requestAdaptation: {
          packVariantRef: "variant:forbidden",
          intentTargetRef: "intent:forbidden",
          audienceTargetRef: "audience:forbidden"
        }
      },
      bundleSummary: {
        bundlePresent: true,
        serializedSize: 10
      }
    },
    nodeResults: {}
  });

  const formalSummary = diagnostics.formalMainline.compareSummary;
  assert.deepEqual(formalSummary.selectedPackRefs, {
    activeContextRef: "active_context_v2:diagnostics",
    packSelectionRef: "active_context_v2:diagnostics",
    requestAdaptationRef: "active_context_v2:diagnostics"
  });
  assert.equal(Object.hasOwn(formalSummary, "selectedPackTheme"), false);
  assert.equal(Object.hasOwn(formalSummary.selectedPackRefs, "packId"), false);
  assert.equal(Object.hasOwn(formalSummary.selectedPackRefs, "packKind"), false);
  assert.equal(Object.hasOwn(formalSummary.selectedPackRefs, "themeId"), false);
  assert.equal(Object.hasOwn(formalSummary.selectedPackRefs, "audienceMode"), false);
  assert.equal(JSON.stringify(diagnostics).includes("forbidden"), false);
});
