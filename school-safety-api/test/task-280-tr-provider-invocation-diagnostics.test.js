"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
const {
  summarizeNodeRouteMeta,
  mapRouteFailureClass
} = require("../scripts/run-task-279-tr-realtime-latency-real-eval");

function createJsonResponse(data) {
  return {
    ok: true,
    status: 200,
    async json() {
      return data;
    }
  };
}

test("task_280: provider 未调用时不能归类为 empty_content", async () => {
  const client = new AssistantLlmClient({
    apiUrl: "",
    model: "test-model"
  });

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "生成首稿" }],
    config: { nodeId: "tr.first_draft" }
  });

  assert.equal(result.modelOutput, null);
  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(result.routeMeta.transportInvoked, false);
  assert.equal(result.routeMeta.isConfigured, false);
  assert.equal(result.routeMeta.skipReason, "config_missing");
  assert.equal(result.routeMeta.failureClass, "config_missing");
  assert.notEqual(result.routeMeta.failureClass, "empty_content");
});

test("task_280: httpStatus=null 且快速异常应归类为 provider 调用失败，不应归类为空内容", async () => {
  const client = new AssistantLlmClient(
    {
      apiUrl: "https://example.test/chat/completions",
      model: "test-model"
    },
    async () => {
      throw new TypeError("fetch failed");
    }
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "生成首稿" }],
    config: { nodeId: "tr.first_draft" }
  });

  assert.equal(result.modelOutput, null);
  assert.equal(result.routeMeta.providerInvoked, true);
  assert.equal(result.routeMeta.transportInvoked, true);
  assert.equal(result.routeMeta.httpStatus, null);
  assert.equal(result.routeMeta.failureClass, "provider_request_failed");
  assert.notEqual(result.routeMeta.failureClass, "empty_content");
});

test("task_280: 真实 provider 200 且空文本才允许归类为 empty_content", async () => {
  const client = new AssistantLlmClient(
    {
      apiUrl: "https://example.test/chat/completions",
      model: "test-model"
    },
    async () => createJsonResponse({
      choices: [
        {
          message: {
            content: ""
          }
        }
      ]
    })
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "生成首稿" }],
    config: { nodeId: "tr.first_draft" }
  });

  assert.equal(result.modelOutput, null);
  assert.equal(result.routeMeta.providerInvoked, true);
  assert.equal(result.routeMeta.httpStatus, 200);
  assert.equal(result.routeMeta.failureClass, "empty_content");
  assert.equal(result.routeMeta.contentLength, 0);
  assert.deepEqual(result.routeMeta.responseStructureSummary.topLevelKeys, ["choices"]);
});

test("task_280: task_279 脚本应保留真实 routeMeta 并映射旧误分类", () => {
  const oldMisclassifiedRouteMeta = {
    providerInvoked: false,
    transportInvoked: false,
    isConfigured: true,
    skipReason: "execution_skipped",
    httpStatus: null,
    elapsedMs: 1,
    failureClass: "empty_content",
    rawFailureClass: "empty_content",
    responseStructureSummary: null
  };

  assert.equal(mapRouteFailureClass(oldMisclassifiedRouteMeta), "execution_skipped");

  const summary = summarizeNodeRouteMeta(oldMisclassifiedRouteMeta);
  assert.equal(summary.failureClass, "execution_skipped");
  assert.equal(summary.rawFailureClass, "empty_content");
  assert.equal(summary.mappedFailureClass, "execution_skipped");
  assert.equal(summary.providerInvoked, false);
  assert.equal(summary.httpStatus, null);
});

test("task_280: 成功响应的 mappedFailureClass 应保持为空", () => {
  const successRouteMeta = {
    ok: true,
    providerInvoked: true,
    transportInvoked: true,
    httpStatus: 200,
    contentLength: 42,
    nonEmptyContent: true,
    failureClass: null
  };

  assert.equal(mapRouteFailureClass(successRouteMeta), null);

  const summary = summarizeNodeRouteMeta(successRouteMeta);
  assert.equal(summary.failureClass, null);
  assert.equal(summary.mappedFailureClass, null);
});
