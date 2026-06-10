"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildRuntimeV2FormalPreparePayload,
  buildRuntimeV2FormalPrepareView
} = require("../modules/runtime-v2");

test("task_756 runtime-v2 prepare 产出正式状态视图，不默认暴露内部上下文", () => {
  const payload = buildRuntimeV2FormalPreparePayload({
    request: {
      requestId: "task756_runtime_v2_public_prepare"
    }
  });
  const view = buildRuntimeV2FormalPrepareView(payload);

  assert.ok(view);
  assert.equal(view.schemaVersion, "runtime_v2_formal_prepare_view_v2");
  assert.equal(view.formalMainline.status, payload.formalMainlineStatus);

  for (const fieldName of [
    "activeContextV2",
    "runtimeExecutionBundleV2",
    "firstDraftInput",
    "firstDraftNodeResult"
  ]) {
    assert.equal(Object.hasOwn(payload, fieldName), false);
    assert.equal(Object.hasOwn(view, fieldName), false);
    assert.equal(Object.hasOwn(view.formalMainline, fieldName), false);
  }
});
