"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createDeploymentBoundAssistantLlmClient } = require("../modules/runtime-v2/deployment-assistant-client");

test("deployment assistant client 在标题花括号误判 JSON 时保留原始文本，不伪装成结构化对象", async () => {
  const client = createDeploymentBoundAssistantLlmClient({
    env: {
      TAD_OS_PROVIDER_BASE_URL: "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions",
      TAD_OS_PROVIDER_AUTH_MODE: "bearer",
      ARK_API_KEY: "test-key"
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          choices: [
            {
              message: {
                role: "assistant",
                content: "{上下学路上安全小提醒}\n小朋友们，先把最容易出危险的地方记好。"
              }
            }
          ]
        });
      }
    })
  });

  const result = await client.invokeJsonDetailed({
    messages: [
      { role: "system", content: "system" },
      { role: "user", content: "user" }
    ],
    config: {
      nodeId: "tr-v2.first_draft",
      provider: "openai-compatible",
      model: "demo-model",
      timeoutMs: 1000,
      maxTokens: 200
    }
  });

  assert.equal(result.routeMeta.ok, true);
  assert.equal(result.modelOutput, "{上下学路上安全小提醒}\n小朋友们，先把最容易出危险的地方记好。");
});
