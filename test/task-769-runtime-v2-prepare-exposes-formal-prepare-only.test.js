"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildRuntimeV2FormalPreparePayload } = require("../modules/runtime-v2");

test("task_769 runtime-v2 prepare 只输出正式 prepare 的公开字段", () => {
  const payload = buildRuntimeV2FormalPreparePayload({
    request: {
      requestId: "task769_runtime_v2_public_prepare"
    }
  });

  assert.ok(Object.hasOwn(payload, "formalStatus"));
  assert.ok(Object.hasOwn(payload, "preparedRequestV2Present"));
  assert.ok(Object.hasOwn(payload, "bundleSummaryV2"));
  assert.ok(!Object.hasOwn(payload, "activeContextV2"));
  assert.ok(!Object.hasOwn(payload, "runtimeExecutionBundleV2"));
  assert.ok(!Object.hasOwn(payload, "firstDraftInput"));
});
