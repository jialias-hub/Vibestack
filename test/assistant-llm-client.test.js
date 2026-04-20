const test = require("node:test");
const assert = require("node:assert/strict");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");

test("AssistantLlmClient 应把空 content 与超时都判为 null 兜底", async () => {
  const emptyContentClient = new AssistantLlmClient(
    {
      apiUrl: "https://example.test/llm",
      model: "test-model",
      timeoutMs: 50
    },
    async () => ({
      ok: true,
      async json() {
        return {
          choices: [
            {
              message: {
                content: ""
              }
            }
          ]
        };
      }
    })
  );

  const timeoutClient = new AssistantLlmClient(
    {
      apiUrl: "https://example.test/llm",
      model: "test-model",
      timeoutMs: 50
    },
    async () => {
      const error = new Error("The operation was aborted due to timeout");
      error.name = "TimeoutError";
      throw error;
    }
  );

  const emptyContentResult = await emptyContentClient.invokeJson({
    messages: [{ role: "user", content: "test" }]
  });
  const timeoutResult = await timeoutClient.invokeJson({
    messages: [{ role: "user", content: "test" }]
  });

  assert.equal(emptyContentResult, null);
  assert.equal(timeoutResult, null);
});

test("AssistantLlmClient 应把 provider 429 配额阻断识别为外部依赖失败，而不是内容失败", async () => {
  const quotaClient = new AssistantLlmClient(
    {
      apiUrl: "https://example.test/llm",
      model: "test-model",
      timeoutMs: 50
    },
    async () => ({
      ok: false,
      status: 429,
      async text() {
        return "{\"message\":\"Allocated quota exceeded\"}";
      }
    })
  );

  const result = await quotaClient.invokeJsonDetailed({
    messages: [{ role: "user", content: "test" }]
  });

  assert.equal(result.modelOutput, null);
  assert.equal(result.routeMeta.httpStatus, 429);
  assert.equal(result.routeMeta.failureClass, "provider_quota_blocked");
});

test("AssistantLlmClient 应支持 Ark Responses 请求与返回格式", async () => {
  let capturedBody = null;
  const client = new AssistantLlmClient(
    {
      provider: "ark-responses",
      apiUrl: "https://ark.cn-beijing.volces.com/api/v3/responses",
      apiKey: "test-key",
      model: "doubao-seed-2-0-pro-260215",
      timeoutMs: 50
    },
    async (_url, options) => {
      capturedBody = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            output: [
              {
                content: [
                  {
                    type: "output_text",
                    text: "{\"ok\":true,\"title\":\"测试\"}"
                  }
                ]
              }
            ]
          };
        }
      };
    }
  );

  const result = await client.invokeJson({
    messages: [
      { role: "system", content: "只输出 JSON" },
      { role: "user", content: "生成提醒" }
    ]
  });

  assert.equal(capturedBody.model, "doubao-seed-2-0-pro-260215");
  assert.equal(capturedBody.max_output_tokens, 1200);
  assert.equal(capturedBody.instructions, "只输出 JSON");
  assert.deepEqual(capturedBody.input, [
    {
      role: "user",
      content: [
        {
          type: "input_text",
          text: "生成提醒"
        }
      ]
    }
  ]);
  assert.deepEqual(result, {
    ok: true,
    title: "测试"
  });
});

test("AssistantLlmClient 应允许环境变量覆盖 Pack 路由 profile 的 provider，并对方舟 chat completions 省略 response_format", async () => {
  const previousEnv = {
    SCHOOL_SAFETY_LLM_PROVIDER: process.env.SCHOOL_SAFETY_LLM_PROVIDER,
    SCHOOL_SAFETY_LLM_API_URL: process.env.SCHOOL_SAFETY_LLM_API_URL,
    SCHOOL_SAFETY_LLM_MODEL: process.env.SCHOOL_SAFETY_LLM_MODEL,
    SCHOOL_SAFETY_LLM_API_KEY: process.env.SCHOOL_SAFETY_LLM_API_KEY,
    SCHOOL_SAFETY_LLM_AUTH_MODE: process.env.SCHOOL_SAFETY_LLM_AUTH_MODE,
    SCHOOL_SAFETY_LLM_RESPONSE_FORMAT: process.env.SCHOOL_SAFETY_LLM_RESPONSE_FORMAT
  };

  process.env.SCHOOL_SAFETY_LLM_PROVIDER = "openai-compatible";
  process.env.SCHOOL_SAFETY_LLM_API_URL = "https://ark.cn-beijing.volces.com/api/v3/chat/completions";
  process.env.SCHOOL_SAFETY_LLM_MODEL = "ep-20260415000632-9vwdr";
  process.env.SCHOOL_SAFETY_LLM_API_KEY = "env-key";
  process.env.SCHOOL_SAFETY_LLM_AUTH_MODE = "bearer";
  delete process.env.SCHOOL_SAFETY_LLM_RESPONSE_FORMAT;

  let capturedBody = null;
  const client = new AssistantLlmClient(
    {
      provider: "ark-responses",
      apiUrl: "https://ark.cn-beijing.volces.com/api/v3/responses",
      apiKey: "pack-profile-key",
      model: "doubao-seed-2-0-pro-260215"
    },
    async (_url, options) => {
      capturedBody = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            choices: [
              {
                message: {
                  content: "{\"ok\":true,\"title\":\"测试\"}"
                }
              }
            ]
          };
        }
      };
    }
  );

  try {
    const result = await client.invokeJson({
      messages: [{ role: "user", content: "生成提醒" }]
    });

    assert.equal(capturedBody.model, "ep-20260415000632-9vwdr");
    assert.ok(Array.isArray(capturedBody.messages));
    assert.equal(Object.prototype.hasOwnProperty.call(capturedBody, "response_format"), false);
    assert.deepEqual(result, {
      ok: true,
      title: "测试"
    });
  } finally {
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});
