"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { prepareRuntimeSession } = require("../modules/tr-v2/prepare-runtime-session");
const { loadRuntimeExecutionBundle } = require("../modules/tr-v2/load-runtime-execution-bundle");

test("task_719 prepare/load 在缺少 runtimeExecutionBundleV2 时不会回退旧 runtimeExecutionBundle", () => {
  const retiredBundle = {
    bundleSummary: {
      bundlePresent: true,
      cardNames: ["firstDraftCard"],
      serializedSize: 128,
      profileMode: "node_card_primary"
    },
    strategyEnvelope: {
      packKind: "dismissal_1m"
    },
    sourceRefs: ["retired.runtimeExecutionBundle"]
  };
  const session = prepareRuntimeSession({
    managedRequestV2: {
      requestId: "task719_session_missing_v2",
      requestContext: {
        packKind: "dismissal_1m"
      }
    },
    activeContextV2: {
      packSelection: {
        packKind: "dismissal_1m",
        themeId: "food_safety",
        audienceMode: "student"
      }
    },
    runtimeExecutionBundle: retiredBundle
  });
  const loaded = loadRuntimeExecutionBundle({
    runtimeExecutionBundle: retiredBundle
  });

  assert.equal(session.runtimeExecutionBundlePresent, false);
  assert.equal(session.status, "missing_runtime_execution_bundle_v2");
  assert.deepEqual(session.sourceRefs, []);
  assert.equal(loaded.loaded, false);
  assert.equal(loaded.bundlePresent, false);
  assert.deepEqual(loaded.cardNames, []);
  assert.equal(loaded.profileMode, "missing_runtime_execution_bundle_v2");
  assert.equal(Object.prototype.hasOwnProperty.call(loaded, "runtimeExecutionBundle"), false);
});
