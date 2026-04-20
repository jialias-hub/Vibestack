"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
const { runTask290QwenProviderProbe } = require("../scripts/run-task-290-qwen-provider-probe");

function createJsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return data;
    }
  };
}

test("task_290: HTTP 200 + body.status=434 应识别为 provider 业务错误，而不是 empty_content", async () => {
  const client = new AssistantLlmClient(
    {
      provider: "openai-compatible",
      apiUrl: "https://apis.iflow.cn/v1/chat/completions",
      model: "qwen3-max"
    },
    async () => createJsonResponse({
      status: 434,
      msg: "model not available for current endpoint",
      body: {
        traceId: "trace_290_xxx",
        reason: "unsupported_model"
      }
    })
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "请只回复“收到”" }],
    config: { nodeId: "tr.first_draft", responseFormat: "text" }
  });

  assert.equal(result.modelOutput, null);
  assert.equal(result.routeMeta.httpStatus, 200);
  assert.equal(result.routeMeta.failureClass, "provider_business_error");
  assert.equal(result.routeMeta.rawFailureClass, "provider_business_error");
  assert.equal(result.routeMeta.mappedFailureClass, "provider_business_error");
  assert.equal(result.routeMeta.providerErrorCategory, "provider_business_error");
  assert.equal(result.routeMeta.providerErrorCode, "434");
  assert.equal(result.routeMeta.rawProviderStatus, 434);
  assert.equal(result.routeMeta.rawProviderMsg, "model not available for current endpoint");
  assert.notEqual(result.routeMeta.failureClass, "empty_content");
});

test("task_290: qwen 风格错误包应写入 responseStructureSummary 供后续真实复验读取", async () => {
  const client = new AssistantLlmClient(
    {
      provider: "openai-compatible",
      apiUrl: "https://apis.iflow.cn/v1/chat/completions",
      model: "qwen3-max"
    },
    async () => createJsonResponse({
      status: 434,
      msg: "signature invalid",
      body: {
        requestId: "req_290_xxx",
        detail: "bad signature"
      }
    })
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "请只回复“收到”" }],
    config: { nodeId: "tr.first_draft", responseFormat: "text" }
  });

  assert.equal(result.routeMeta.responseStructureSummary.rawStatus, 434);
  assert.equal(result.routeMeta.responseStructureSummary.rawMsg, "signature invalid");
  assert.deepEqual(result.routeMeta.responseStructureSummary.rawBodyKeys, ["requestId", "detail"]);
  assert.equal(result.routeMeta.responseStructureSummary.providerErrorCode, "434");
  assert.equal(result.routeMeta.responseStructureSummary.providerErrorCategory, "provider_business_error");
  assert.equal(result.routeMeta.responseStructureSummary.responsePattern, "business_error_envelope");
});

test("task_290: 最小探针脚本应输出脱敏后的 provider 诊断结构", async () => {
  const probe = await runTask290QwenProviderProbe({
    env: {
      TR_FIRST_DRAFT_MODEL_PROVIDER: "openai-compatible",
      TR_FIRST_DRAFT_MODEL_API_URL: "https://apis.iflow.cn/v1/chat/completions?token=secret",
      TR_FIRST_DRAFT_MODEL_NAME: "qwen3-max",
      TR_FIRST_DRAFT_MODEL_AUTH_MODE: "bearer",
      SCHOOL_SAFETY_LLM_API_KEY: "super-secret-key"
    },
    fetchImpl: async () => createJsonResponse({
      status: 434,
      msg: "token invalid",
      body: {
        requestId: "req_290_probe",
        detail: "bad token"
      }
    })
  });

  assert.equal(probe.provider, "openai-compatible");
  assert.equal(probe.apiUrlSummary, "https://apis.iflow.cn/v1/chat/completions");
  assert.equal(probe.model, "qwen3-max");
  assert.equal(probe.authMode, "bearer");
  assert.equal(probe.httpStatus, 200);
  assert.equal(probe.rawStatus, 434);
  assert.equal(probe.rawMsg, "token invalid");
  assert.deepEqual(probe.rawBodyKeys, ["requestId", "detail"]);
  assert.equal(probe.responsePattern, "business_error_envelope");
  assert.equal(probe.mappedFailureClass, "provider_business_error");
  assert.equal(probe.providerErrorCategory, "provider_business_error");
  assert.equal(probe.contentLength, 0);
});

test("task_290: 其他 provider 的原有成功解析不应被破坏", async () => {
  const client = new AssistantLlmClient(
    {
      provider: "ark-responses",
      apiUrl: "https://ark.cn-beijing.volces.com/api/v3/responses",
      model: "doubao-seed-2-0-pro-260215"
    },
    async () => createJsonResponse({
      output: [
        {
          content: [
            {
              type: "output_text",
              text: "{\"title\":\"提醒\",\"body\":\"请家长关注放学接送。\",\"sections\":[]}"
            }
          ]
        }
      ]
    })
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "生成提醒" }],
    config: { nodeId: "tr.first_draft" }
  });

  assert.equal(result.routeMeta.failureClass, null);
  assert.equal(result.routeMeta.responseStructureSummary.responsePattern, "responses_api");
  assert.equal(result.routeMeta.responseStructureSummary.providerErrorCategory, null);
  assert.deepEqual(result.modelOutput, {
    title: "提醒",
    body: "请家长关注放学接送。",
    sections: []
  });
});
