"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

const {
  buildTaskScopedModelBinding,
  createTadNativeClient,
  normalizeChatCompletionsUrl,
  resolveBindingAppliedScopes
} = require("../modules/agent-harness/tad-native-client");

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve(`http://127.0.0.1:${address.port}`);
    });
  });
}

function collectJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

test("tad_native client 会直接请求 openai-compatible 接口并解析 JSON 结果", async (t) => {
  let receivedHeaders = null;
  let receivedBody = null;
  const server = http.createServer(async (request, response) => {
    receivedHeaders = request.headers;
    receivedBody = await collectJson(request);
    response.writeHead(200, {
      "content-type": "application/json"
    });
    response.end(JSON.stringify({
      id: "chatcmpl_test",
      model: "doubao-seed-2.0-pro",
      choices: [
        {
          message: {
            content: "{\"business_summary\":\"native_ok\",\"next_actions\":[\"review\"]}"
          },
          finish_reason: "stop"
        }
      ],
      usage: {
        total_tokens: 123
      }
    }));
  });
  const baseUrl = await listen(server);
  t.after(() => server.close());

  const client = createTadNativeClient({
    env: {
      TAD_OS_NATIVE_PROVIDER_BASE_URL: baseUrl,
      TAD_OS_NATIVE_PROVIDER_KIND: "openai-compatible",
      TAD_OS_NATIVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY",
      ARK_API_KEY: "test-native-key"
    }
  });

  const result = await client.runTask({
    executionRequest: {
      prompt: {
        message: "[TASK_PACKET]\n{\"objective\":\"建立可信 pack\"}"
      }
    }
  });

  assert.equal(receivedHeaders.authorization, "Bearer test-native-key");
  assert.equal(receivedBody.model, "doubao-seed-2.0-pro");
  assert.equal(Array.isArray(receivedBody.messages), true);
  assert.match(receivedBody.messages[0].content, /建立可信 pack/u);
  assert.deepEqual(receivedBody.response_format, { type: "json_object" });
  assert.equal(result.model, "doubao-seed-2.0-pro");
  assert.equal(result.finalResponse, "{\"business_summary\":\"native_ok\",\"next_actions\":[\"review\"]}");
  assert.deepEqual(result.finalResponseJson, {
    business_summary: "native_ok",
    next_actions: ["review"]
  });
});

test("tad_native client 支持从内容数组里提取最终文本", async (t) => {
  const server = http.createServer(async (_request, response) => {
    response.writeHead(200, {
      "content-type": "application/json"
    });
    response.end(JSON.stringify({
      model: "doubao-seed-2.0-pro",
      choices: [
        {
          message: {
            content: [
              { type: "output_text", text: "{\"review_verdict\":\"candidate_only\"}" }
            ]
          }
        }
      ]
    }));
  });
  const baseUrl = await listen(server);
  t.after(() => server.close());

  const client = createTadNativeClient({
    env: {
      TAD_OS_NATIVE_PROVIDER_BASE_URL: `${baseUrl}/v1`,
      TAD_OS_NATIVE_PROVIDER_KIND: "openai-compatible",
      TAD_OS_NATIVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY",
      ARK_API_KEY: "test-native-key"
    }
  });

  const result = await client.runTask({
    executionRequest: {
      prompt: {
        message: "请输出 JSON"
      }
    }
  });

  assert.equal(result.finalResponse, "{\"review_verdict\":\"candidate_only\"}");
  assert.deepEqual(result.finalResponseJson, {
    review_verdict: "candidate_only"
  });
});

test("tad_native client 会明确暴露默认配置健康信息", async () => {
  const client = createTadNativeClient({
    env: {
      TAD_OS_NATIVE_PROVIDER_BASE_URL: "https://example.com/v1",
      TAD_OS_NATIVE_PROVIDER_KIND: "openai-compatible",
      TAD_OS_NATIVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY",
      ARK_API_KEY: "native-key"
    }
  });

  const health = await client.getHealth();
  const config = client.getConfig();

  assert.equal(health.service, "tad_os_native_executor");
  assert.equal(health.defaultModelConfigured, true);
  assert.equal(health.apiKeyConfigured, true);
  assert.equal(health.providerReady, true);
  assert.equal(health.supportsTaskScopedBinding, true);
  assert.equal(health.supportsReadonlyTools, true);
  assert.equal(config.defaultBinding.model, "doubao-seed-2.0-pro");
  assert.equal(config.supportsTaskScopedBinding, true);
  assert.equal(config.supportsReadonlyTools, true);
});

test("normalizeChatCompletionsUrl 会自动补全 chat/completions 路径", () => {
  assert.equal(
    normalizeChatCompletionsUrl("https://example.com/v1"),
    "https://example.com/v1/chat/completions"
  );
  assert.equal(
    normalizeChatCompletionsUrl("https://example.com/v1/chat/completions"),
    "https://example.com/v1/chat/completions"
  );
});

test("tad_native client 支持按任务角色读取 scoped 模型绑定", async (t) => {
  let receivedBody = null;
  const server = http.createServer(async (request, response) => {
    receivedBody = await collectJson(request);
    response.writeHead(200, {
      "content-type": "application/json"
    });
    response.end(JSON.stringify({
      model: "doubao-seed-2.0-review",
      choices: [
        {
          message: {
            content: "{\"review_verdict\":\"task_scoped_ok\"}"
          }
        }
      ]
    }));
  });
  const baseUrl = await listen(server);
  t.after(() => server.close());

  const client = createTadNativeClient({
    env: {
      TAD_OS_NATIVE_PROVIDER_BASE_URL: "https://global.example/v1",
      TAD_OS_NATIVE_PROVIDER_KIND: "openai-compatible",
      TAD_OS_NATIVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY",
      TAD_OS_NATIVE_CROSS_REVIEW_PROVIDER_BASE_URL: baseUrl,
      TAD_OS_NATIVE_CROSS_REVIEW_MODEL: "doubao-seed-2.0-review",
      ARK_API_KEY: "test-native-key"
    }
  });

  const result = await client.runTask({
    executionRequest: {
      roleProfile: "cross_review",
      prompt: {
        message: "请输出交叉复审 JSON"
      }
    }
  });

  assert.equal(receivedBody.model, "doubao-seed-2.0-review");
  assert.deepEqual(result.bindingDiagnostics.appliedScopes, ["default_env", "task_scoped_env"]);
  assert.equal(result.bindingDiagnostics.resolvedBinding.model, "doubao-seed-2.0-review");
  assert.equal(result.bindingDiagnostics.roleProfile, "cross_review");
  assert.match(result.bindingDiagnostics.requestUrl, /chat\/completions/u);
});

test("显式请求绑定会覆盖 task scoped 绑定并留下诊断轨迹", async (t) => {
  let receivedBody = null;
  const server = http.createServer(async (request, response) => {
    receivedBody = await collectJson(request);
    response.writeHead(200, {
      "content-type": "application/json"
    });
    response.end(JSON.stringify({
      model: "doubao-seed-2.0-explicit",
      choices: [
        {
          message: {
            content: "{\"review_verdict\":\"explicit_ok\"}"
          }
        }
      ]
    }));
  });
  const baseUrl = await listen(server);
  t.after(() => server.close());

  const client = createTadNativeClient({
    env: {
      TAD_OS_NATIVE_PROVIDER_BASE_URL: "https://global.example/v1",
      TAD_OS_NATIVE_PROVIDER_KIND: "openai-compatible",
      TAD_OS_NATIVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY",
      TAD_OS_NATIVE_PACK_REVIEW_MODEL: "doubao-seed-2.0-review",
      ARK_API_KEY: "test-native-key"
    }
  });

  const result = await client.runTask({
    executionRequest: {
      roleProfile: "pack_review",
      modelConfig: {
        providerKind: "openai-compatible",
        providerBaseUrl: baseUrl,
        model: "doubao-seed-2.0-explicit"
      },
      prompt: {
        message: "请输出 JSON"
      }
    }
  });

  assert.equal(receivedBody.model, "doubao-seed-2.0-explicit");
  assert.deepEqual(result.bindingDiagnostics.appliedScopes, [
    "default_env",
    "task_scoped_env",
    "explicit_request"
  ]);
  assert.equal(result.bindingDiagnostics.resolvedBinding.model, "doubao-seed-2.0-explicit");
});

test("tad_native client 支持只读工具调用一轮后回到最终 JSON", async (t) => {
  const receivedBodies = [];
  let requestCount = 0;
  const server = http.createServer(async (request, response) => {
    requestCount += 1;
    receivedBodies.push(await collectJson(request));
    response.writeHead(200, {
      "content-type": "application/json"
    });
    if (requestCount === 1) {
      response.end(JSON.stringify({
        model: "doubao-seed-2.0-pro",
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                {
                  id: "call_scope_1",
                  type: "function",
                  function: {
                    name: "lookup_scope",
                    arguments: "{\"topic\":\"资料范围\"}"
                  }
                }
              ]
            }
          }
        ]
      }));
      return;
    }
    response.end(JSON.stringify({
      model: "doubao-seed-2.0-pro",
      choices: [
        {
          message: {
            content: "{\"business_summary\":\"tool_round_ok\",\"next_actions\":[\"compile\"]}"
          }
        }
      ]
    }));
  });
  const baseUrl = await listen(server);
  t.after(() => server.close());

  const client = createTadNativeClient({
    env: {
      TAD_OS_NATIVE_PROVIDER_BASE_URL: baseUrl,
      TAD_OS_NATIVE_PROVIDER_KIND: "openai-compatible",
      TAD_OS_NATIVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY",
      ARK_API_KEY: "test-native-key"
    }
  });

  const result = await client.runTask({
    executionRequest: {
      prompt: {
        message: "请结合只读工具输出 JSON"
      },
      toolsets: {
        readonly: [
          {
            name: "lookup_scope",
            description: "读取资料范围摘要",
            inputSchema: {
              type: "object",
              properties: {
                topic: { type: "string" }
              },
              required: ["topic"]
            },
            staticResult: {
              scopeSummary: "当前资料只覆盖企业内部流程规则"
            }
          }
        ]
      }
    }
  });

  assert.equal(receivedBodies.length, 2);
  assert.equal(receivedBodies[0].tool_choice, "auto");
  assert.equal(receivedBodies[0].tools[0].function.name, "lookup_scope");
  assert.equal(receivedBodies[1].messages[2].role, "tool");
  assert.match(receivedBodies[1].messages[2].content, /企业内部流程规则/u);
  assert.deepEqual(result.bindingDiagnostics.declaredReadonlyTools, ["lookup_scope"]);
  assert.deepEqual(result.bindingDiagnostics.executedReadonlyTools, [
    {
      round: 1,
      name: "lookup_scope",
      toolCallId: "call_scope_1",
      arguments: {
        topic: "资料范围"
      }
    }
  ]);
  assert.deepEqual(result.finalResponseJson, {
    business_summary: "tool_round_ok",
    next_actions: ["compile"]
  });
});

test("tad_native client 支持按 candidateId 查询只读索引工具", async (t) => {
  const receivedBodies = [];
  let requestCount = 0;
  const server = http.createServer(async (request, response) => {
    requestCount += 1;
    receivedBodies.push(await collectJson(request));
    response.writeHead(200, {
      "content-type": "application/json"
    });
    if (requestCount === 1) {
      response.end(JSON.stringify({
        model: "doubao-seed-2.0-pro",
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                {
                  id: "call_candidate_1",
                  type: "function",
                  function: {
                    name: "read_candidate_by_id",
                    arguments: "{\"candidateId\":\"cand_1\",\"focus\":\"冲突与证据\"}"
                  }
                }
              ]
            }
          }
        ]
      }));
      return;
    }
    response.end(JSON.stringify({
      model: "doubao-seed-2.0-pro",
      choices: [
        {
          message: {
            content: "{\"business_summary\":\"candidate_lookup_ok\",\"next_actions\":[\"review_conflict\"]}"
          }
        }
      ]
    }));
  });
  const baseUrl = await listen(server);
  t.after(() => server.close());

  const client = createTadNativeClient({
    env: {
      TAD_OS_NATIVE_PROVIDER_BASE_URL: baseUrl,
      TAD_OS_NATIVE_PROVIDER_KIND: "openai-compatible",
      TAD_OS_NATIVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY",
      ARK_API_KEY: "test-native-key"
    }
  });

  const result = await client.runTask({
    executionRequest: {
      prompt: {
        message: "请按候选轨迹输出 JSON"
      },
      toolsets: {
        readonly: [
          {
            name: "read_candidate_by_id",
            description: "按 candidateId 查询候选轨迹",
            inputSchema: {
              type: "object",
              properties: {
                candidateId: { type: "string" },
                focus: { type: "string" }
              },
              required: ["candidateId"],
              additionalProperties: false
            },
            lookupKey: "candidateId",
            lookupIndex: {
              cand_1: {
                candidateId: "cand_1",
                sectionCount: 2,
                sections: [
                  {
                    section: "semantic.conflictFindings",
                    payload: {
                      candidateId: "cand_1",
                      conflictStatus: "possible_conflict"
                    }
                  },
                  {
                    section: "evidenceResolution.sampleVerifiedFindings",
                    payload: {
                      candidateId: "cand_1",
                      summary: "已有补证据"
                    }
                  }
                ]
              }
            }
          }
        ]
      }
    }
  });

  assert.equal(receivedBodies.length, 2);
  assert.equal(receivedBodies[1].messages[2].role, "tool");
  assert.match(receivedBodies[1].messages[2].content, /possible_conflict/u);
  assert.match(receivedBodies[1].messages[2].content, /已有补证据/u);
  assert.deepEqual(result.bindingDiagnostics.executedReadonlyTools, [
    {
      round: 1,
      name: "read_candidate_by_id",
      toolCallId: "call_candidate_1",
      arguments: {
        candidateId: "cand_1",
        focus: "冲突与证据"
      }
    }
  ]);
  assert.deepEqual(result.finalResponseJson, {
    business_summary: "candidate_lookup_ok",
    next_actions: ["review_conflict"]
  });
});

test("tad_native client 遇到未声明的只读工具调用会明确失败", async (t) => {
  const server = http.createServer(async (_request, response) => {
    response.writeHead(200, {
      "content-type": "application/json"
    });
    response.end(JSON.stringify({
      model: "doubao-seed-2.0-pro",
      choices: [
        {
          message: {
            content: null,
            tool_calls: [
              {
                id: "call_missing_1",
                type: "function",
                function: {
                  name: "unknown_lookup",
                  arguments: "{\"topic\":\"资料范围\"}"
                }
              }
            ]
          }
        }
      ]
    }));
  });
  const baseUrl = await listen(server);
  t.after(() => server.close());

  const client = createTadNativeClient({
    env: {
      TAD_OS_NATIVE_PROVIDER_BASE_URL: baseUrl,
      TAD_OS_NATIVE_PROVIDER_KIND: "openai-compatible",
      TAD_OS_NATIVE_MODEL: "doubao-seed-2.0-pro",
      TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME: "ARK_API_KEY",
      ARK_API_KEY: "test-native-key"
    }
  });

  await assert.rejects(
    () => client.runTask({
      executionRequest: {
        prompt: {
          message: "请输出 JSON"
        },
        toolsets: {
          readonly: [
            {
              name: "lookup_scope",
              description: "读取资料范围摘要",
              staticResult: {
                scopeSummary: "当前资料只覆盖企业内部流程规则"
              }
            }
          ]
        }
      }
    }),
    /unsupported_tad_native_readonly_tool:unknown_lookup/u
  );
});

test("buildTaskScopedModelBinding 和 resolveBindingAppliedScopes 会返回轻量诊断信息", () => {
  const scopedBinding = buildTaskScopedModelBinding({
    roleProfile: "pack_bootstrap"
  }, {
    TAD_OS_NATIVE_PACK_BOOTSTRAP_PROVIDER_KIND: "openai-compatible",
    TAD_OS_NATIVE_PACK_BOOTSTRAP_MODEL: "doubao-seed-2.0-pro"
  });
  const appliedScopes = resolveBindingAppliedScopes({
    defaultBinding: { model: "global" },
    taskScopedBinding: scopedBinding,
    explicitBinding: { model: "explicit" }
  });

  assert.deepEqual(scopedBinding, {
    providerKind: "openai-compatible",
    model: "doubao-seed-2.0-pro"
  });
  assert.deepEqual(appliedScopes, [
    "default_env",
    "task_scoped_env",
    "explicit_request"
  ]);
});
