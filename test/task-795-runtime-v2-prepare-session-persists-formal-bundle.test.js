"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createSessionStore, prepareRuntimeV2Session } = require("../modules/runtime-v2");
const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest
} = require("../packs/school-safety-v2");

test("task_795 prepareRuntimeV2Session 会把正式 bundle 挂进 responseContext 供 main-chain 继续消费", async () => {
  const sessionStore = createSessionStore({
    responseContextTtlMs: 60_000
  });
  const support = createSchoolSafetyV2RuntimeSupport();
  const request = buildSchoolSafetyV2FormalRequest({
    requestId: "task_795_runtime_v2_prepare_context_bundle",
    scenarioId: "traffic_safety",
    selectedScenarioIds: ["traffic_safety"],
    packKind: "weekly_5m",
    recipientMode: "student_oral",
    gradeBand: "upper_primary",
    province: "浙江省",
    city: "杭州市",
    timeContext: {
      requestTime: "2026-05-15T16:30:00+08:00",
      timezone: "Asia/Shanghai"
    }
  });

  const result = await prepareRuntimeV2Session(request, {
    sessionStore,
    ...support
  });

  assert.equal(result.response.status, "ready");
  assert.equal(result.response.runtimeV2Formal.prepare.formalStatus, "prepared");

  const responseContextId = result.response.responseContextId;
  const stored = sessionStore.getResponseContext(responseContextId);

  assert.ok(stored);
  assert.equal(stored.prepareContext.runtimeV2FormalPrepare.formalStatus, "prepared");
  assert.equal(
    stored.prepareContext.runtimeV2FormalPrepare.runtimeExecutionBundleV2?.bundleSummary?.bundlePresent,
    true
  );
  assert.equal(
    stored.prepareContext.runtimeV2FormalPrepare.runtimeExecutionBundleV2?.firstDraftCard?.nodeId,
    "tr-v2.first_draft"
  );
});
