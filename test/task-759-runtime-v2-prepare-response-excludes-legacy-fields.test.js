"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildRuntimeV2FormalPreparePayload } = require("../modules/runtime-v2");

test("task_759 runtime-v2 prepare 响应不默认暴露内部执行材料", () => {
  const payload = buildRuntimeV2FormalPreparePayload({
    request: {
      requestId: "task759_runtime_v2_public_prepare"
    }
  });

  assert.equal(payload.formalStatus, "failed");
  assert.ok(!Object.hasOwn(payload, "activeContextV2"));
  assert.ok(!Object.hasOwn(payload, "runtimeExecutionBundleV2"));
  assert.ok(!Object.hasOwn(payload, "firstDraftInput"));
  assert.ok(!Object.hasOwn(payload, "firstDraftNodeResult"));
});
