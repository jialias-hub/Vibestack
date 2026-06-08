"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  createDeploymentBoundAssistantLlmClient
} = require("../modules/runtime-v2/deployment-assistant-client");
const {
  createRuntimeV2Dependencies
} = require("../api/runtime-v2-routes");

function createTempBindingFile(lines) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tad-os-binding-"));
  const filePath = path.join(dir, "provider.env");
  fs.writeFileSync(filePath, `${lines.join("\n")}\n`, "utf8");
  return filePath;
}

test("runtime-v2 部署绑定 client 能把 pack 抽象策略解析为真实 DashScope OpenAI 兼容请求", async () => {
  const bindingFilePath = createTempBindingFile([
    "export DASHSCOPE_API_KEY='test-key'",
    "export TAD_OS_PROVIDER_BASE_URL='https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE='bearer'",
    "export TAD_OS_PROVIDER_KIND='openai-compatible'",
    "export TAD_OS_MODEL_FIRST_DRAFT='siliconflow/deepseek-v3.2'",
    "export TAD_OS_MODEL_DRAFT_CHECK='siliconflow/deepseek-v3.2'",
    "export TAD_OS_MODEL_REPAIR='siliconflow/deepseek-v3.2'",
    "export TAD_OS_MODEL_FINISHER='siliconflow/deepseek-v3.2'"
  ]);

  const calls = [];
  const client = createDeploymentBoundAssistantLlmClient({
    env: {},
    bindingFilePath,
    fetchImpl: async (url, options) => {
      calls.push({
        url,
        options: {
          ...options,
          headers: { ...options.headers },
          body: options.body
        }
      });
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    title: "测试标题",
                    body: "测试正文",
                    sections: []
                  })
                }
              }
            ],
            usage: {
              total_tokens: 123
            }
          });
        }
      };
    }
  });

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "你是谁" }],
    config: {
      nodeId: "tr-v2.first_draft",
      provider: "pack_declared_llm",
      modelName: "pack_declared_first_draft_model",
      timeoutMs: 4321,
      maxTokens: 222,
      thinkingType: "disabled",
      structuredOutput: {
        source: "pack_policy",
        responseFormat: "json_schema",
        responseSchema: {
          type: "object",
          required: ["title", "body"],
          properties: {
            title: { type: "string" },
            body: { type: "string" }
          }
        },
        strict: true,
        policyId: "pack.school_safety.v2.first_draft.output"
      }
    }
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions");
  assert.equal(calls[0].options.headers.authorization, "Bearer test-key");
  const requestBody = JSON.parse(calls[0].options.body);
  assert.equal(requestBody.model, "siliconflow/deepseek-v3.2");
  assert.equal(requestBody.max_tokens, 222);
  assert.equal(requestBody.extra_body.enable_thinking, false);
  assert.equal(requestBody.response_format.type, "json_schema");
  assert.equal(result.routeMeta.ok, true);
  assert.equal(result.routeMeta.requestConfigSummary.provider, "openai-compatible");
  assert.equal(result.routeMeta.requestConfigSummary.modelName, "siliconflow/deepseek-v3.2");
  assert.equal(result.modelOutput.body, "测试正文");
});

test("createRuntimeV2Dependencies 在未显式注入 assistant client 时自动创建部署绑定 client", () => {
  const bindingFilePath = createTempBindingFile([
    "export DASHSCOPE_API_KEY='test-key'",
    "export TAD_OS_PROVIDER_BASE_URL='https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE='bearer'",
    "export TAD_OS_PROVIDER_KIND='openai-compatible'",
    "export TAD_OS_MODEL_FIRST_DRAFT='siliconflow/deepseek-v3.2'",
    "export TAD_OS_MODEL_DRAFT_CHECK='siliconflow/deepseek-v3.2'",
    "export TAD_OS_MODEL_REPAIR='siliconflow/deepseek-v3.2'",
    "export TAD_OS_MODEL_FINISHER='siliconflow/deepseek-v3.2'"
  ]);

  const dependencies = createRuntimeV2Dependencies({
    responseContextTtlMs: 60000,
    env: {},
    providerBindingFilePath: bindingFilePath
  });

  assert.ok(dependencies.assistantLlmClient);
  assert.equal(typeof dependencies.assistantLlmClient.invokeJsonDetailed, "function");
});

test("runtime-v2 部署绑定 client 支持按节点切换 provider 入口和模型", async () => {
  const bindingFilePath = createTempBindingFile([
    "export DASHSCOPE_API_KEY='dashscope-key'",
    "export TAD_OS_PROVIDER_BASE_URL='https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE='bearer'",
    "export TAD_OS_PROVIDER_KIND='openai-compatible'",
    "export TAD_OS_MODEL_FIRST_DRAFT='deepseek-v3'",
    "export TAD_OS_MODEL_DRAFT_CHECK='deepseek-v3'",
    "export TAD_OS_PROVIDER_BASE_URL_DRAFT_CHECK='https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE_DRAFT_CHECK='bearer'",
    "export TAD_OS_PROVIDER_KIND_DRAFT_CHECK='openai-compatible'",
    "export TAD_OS_PROVIDER_API_KEY_DRAFT_CHECK='ark-key'",
    "export TAD_OS_MODEL_DRAFT_CHECK='doubao-seed-2-0-lite-260215'"
  ]);

  const calls = [];
  const client = createDeploymentBoundAssistantLlmClient({
    env: {},
    bindingFilePath,
    fetchImpl: async (url, options) => {
      calls.push({
        url,
        options: {
          ...options,
          headers: { ...options.headers },
          body: options.body
        }
      });
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({ ok: true, url })
                }
              }
            ],
            usage: {
              total_tokens: 88
            }
          });
        }
      };
    }
  });

  const firstDraftResult = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "first draft" }],
    config: {
      nodeId: "tr-v2.first_draft",
      provider: "pack_declared_llm",
      modelName: "pack_declared_first_draft_model",
      timeoutMs: 3000,
      maxTokens: 200,
      thinkingType: "disabled"
    }
  });

  const draftCheckResult = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "draft check" }],
    config: {
      nodeId: "tr-v2.draft_check",
      provider: "pack_declared_llm",
      modelName: "pack_declared_draft_check_model",
      timeoutMs: 1800,
      maxTokens: 120,
      thinkingType: "disabled"
    }
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions");
  assert.equal(calls[0].options.headers.authorization, "Bearer dashscope-key");
  assert.equal(JSON.parse(calls[0].options.body).model, "deepseek-v3");
  assert.equal(
    firstDraftResult.routeMeta.requestConfigSummary.bindingScope,
    "node:first_draft"
  );
  assert.equal(
    firstDraftResult.routeMeta.requestConfigSummary.bindingSlotKey,
    "first_draft"
  );

  assert.equal(calls[1].url, "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions");
  assert.equal(calls[1].options.headers.authorization, "Bearer ark-key");
  assert.equal(JSON.parse(calls[1].options.body).model, "doubao-seed-2-0-lite-260215");
  assert.equal(
    draftCheckResult.routeMeta.requestConfigSummary.bindingScope,
    "node:draft_check"
  );
  assert.equal(
    draftCheckResult.routeMeta.requestConfigSummary.bindingSlotKey,
    "draft_check"
  );
});

test("runtime-v2 部署绑定 client 在节点切换到 Ark 时可回退读取 ARK_API_KEY", async () => {
  const bindingFilePath = createTempBindingFile([
    "export DASHSCOPE_API_KEY='dashscope-key'",
    "export TAD_OS_PROVIDER_BASE_URL='https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE='bearer'",
    "export TAD_OS_PROVIDER_KIND='openai-compatible'",
    "export TAD_OS_MODEL_FIRST_DRAFT='deepseek-v3'",
    "export TAD_OS_PROVIDER_BASE_URL_DRAFT_CHECK='https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE_DRAFT_CHECK='bearer'",
    "export TAD_OS_MODEL_DRAFT_CHECK='doubao-seed-2-0-lite-260215'"
  ]);

  const calls = [];
  const client = createDeploymentBoundAssistantLlmClient({
    env: {
      ARK_API_KEY: "ark-from-env"
    },
    bindingFilePath,
    fetchImpl: async (url, options) => {
      calls.push({
        url,
        options: {
          ...options,
          headers: { ...options.headers },
          body: options.body
        }
      });
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({ pass: true })
                }
              }
            ]
          });
        }
      };
    }
  });

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "draft check" }],
    config: {
      nodeId: "tr-v2.draft_check",
      provider: "pack_declared_llm",
      modelName: "pack_declared_draft_check_model",
      timeoutMs: 1800,
      maxTokens: 120,
      thinkingType: "disabled"
    }
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions");
  assert.equal(calls[0].options.headers.authorization, "Bearer ark-from-env");
  assert.equal(result.routeMeta.ok, true);
  assert.equal(result.routeMeta.requestConfigSummary.bindingScope, "node:draft_check");
});

test("runtime-v2 部署绑定 client 在 Ark coding 端点上自动跳过不支持的 response_format", async () => {
  const bindingFilePath = createTempBindingFile([
    "export ARK_API_KEY='ark-key'",
    "export TAD_OS_PROVIDER_BASE_URL='https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE='bearer'",
    "export TAD_OS_PROVIDER_KIND='openai-compatible'",
    "export TAD_OS_PROVIDER_BASE_URL_FIRST_DRAFT='https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE_FIRST_DRAFT='bearer'",
    "export TAD_OS_PROVIDER_KIND_FIRST_DRAFT='openai-compatible'",
    "export TAD_OS_PROVIDER_API_KEY_FIRST_DRAFT='ark-key'",
    "export TAD_OS_MODEL_FIRST_DRAFT='doubao-seed-2-0-lite-260215'"
  ]);

  const calls = [];
  const client = createDeploymentBoundAssistantLlmClient({
    env: {},
    bindingFilePath,
    fetchImpl: async (url, options) => {
      calls.push({
        url,
        options: {
          ...options,
          headers: { ...options.headers },
          body: options.body
        }
      });
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            choices: [
              {
                message: {
                  content: "{测试标题}\n测试正文"
                }
              }
            ]
          });
        }
      };
    }
  });

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "first draft" }],
    config: {
      nodeId: "tr-v2.first_draft",
      provider: "pack_declared_llm",
      modelName: "pack_declared_first_draft_model",
      timeoutMs: 3000,
      maxTokens: 200,
      thinkingType: "disabled",
      structuredOutput: {
        source: "pack_policy",
        responseFormat: "json_schema",
        responseSchema: {
          type: "object",
          required: ["title", "body"],
          properties: {
            title: { type: "string" },
            body: { type: "string" }
          }
        },
        strict: true,
        policyId: "pack.school_safety.v2.first_draft.output"
      }
    }
  });

  assert.equal(calls.length, 1);
  const requestBody = JSON.parse(calls[0].options.body);
  assert.equal("response_format" in requestBody, false);
  assert.equal(result.routeMeta.ok, true);
  assert.equal(result.routeMeta.requestConfigSummary.responseFormatType, "json_schema");
  assert.equal(
    Object.hasOwn(result.routeMeta.requestConfigSummary, "responseFormatAppliedType"),
    false
  );
  assert.equal(
    result.routeMeta.requestConfigSummary.responseFormatOmittedReason,
    "provider_endpoint_does_not_support_response_format"
  );
});
