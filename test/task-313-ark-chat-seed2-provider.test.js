"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const {
  DEFAULT_ARK_CHAT_URL,
  DEFAULT_SEED2_LITE_MODEL,
  resolveProbeConfig,
  runTask313ArkChatSeed2ProviderProbe
} = require("../scripts/run-task-313-ark-chat-seed2-provider-probe");

const projectRoot = path.resolve(__dirname, "..");

function withEnv(overrides, fn) {
  const previous = {};
  for (const key of Object.keys(overrides)) {
    previous[key] = process.env[key];
    const value = overrides[key];
    if (value === null || value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const key of Object.keys(overrides)) {
        if (previous[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = previous[key];
        }
      }
    });
}

function buildFirstDraftPayload() {
  return {
    request_meta: {
      requestId: "req_313_fd",
      sessionId: "sess_313_fd",
      traceId: "trace_313_fd",
      handoffId: "handoff_313_fd",
      draftProducer: "internal_llm"
    },
    locked_core: {
      requiredPoints: [],
      immutableSegments: [],
      fixedFacts: [],
      renderFrame: {
        sectionKinds: [],
        ruleRuntimeMeta: {
          packRuntime: {
            packKind: "dismissal_1m"
          }
        }
      }
    },
    context_brief: {
      audience: {
        audienceLabel: "小学二年级家长群",
        gradeLabel: "小学二年级",
        salutation: "各位家长"
      },
      topic: {
        primaryTheme: "traffic_safety"
      },
      voice: {
        targetWordLimit: 120
      }
    },
    pack_authoring_prompt: {
      packKind: "dismissal_1m",
      selectedTemplate: {
        templateId: "dismissal_1m_prompt",
        promptLines: ["请生成家长群可发布的放学安全提醒。"]
      },
      resolvedContextSlots: {
        appellation: "各位家长",
        grade: "小学二年级",
        scene: "放学前一句提醒",
        contentLength: 120
      },
      outputFormatRules: {
        titleRequired: false,
        bodyRequired: true
      }
    },
    expression_preferences: {
      wordLimit: 120,
      targetWordLimit: 120,
      packExpressionContract: {
        packKind: "dismissal_1m",
        targetAudience: "小学二年级家长群"
      },
      runtimeExecutionPlan: {
        executionTier: "short",
        nodeExecutionPlans: {
          firstDraft: {
            executionTier: "short",
            strategy: "single_pass",
            fallbackMode: "retry_compact",
            stages: [
              {
                stageId: "compose_direct",
                mode: "short_direct",
                timeoutMs: 4000,
                maxTokens: 360
              }
            ]
          }
        }
      }
    },
    dynamic_checked_facts: {}
  };
}

function createChatFetchStub(capturedRequests) {
  return async (url, options = {}) => {
    const body = JSON.parse(String(options.body || "{}"));
    capturedRequests.push({
      url,
      headers: options.headers || {},
      body
    });

    return {
      ok: true,
      status: 200,
      async json() {
        return {
          choices: [
            {
              message: {
                content: "各位家长，放学接孩子请在约定地点等候，提醒孩子不追跑、不横穿马路，路上牵好手慢慢走。"
              }
            }
          ]
        };
      }
    };
  };
}

test("task_313 tr.first_draft 默认切到 Ark Chat Seed2 Lite", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const router = createLlmNodeRouter({ packBundle });
  const routeConfig = router.resolveNodeConfig("tr.first_draft");

  assert.equal(routeConfig.provider, "openai-compatible");
  assert.equal(routeConfig.apiUrl, DEFAULT_ARK_CHAT_URL);
  assert.equal(routeConfig.model, DEFAULT_SEED2_LITE_MODEL);
  assert.equal(routeConfig.authMode, "bearer");
  assert.equal(routeConfig.modelRoutingRole, "tr_realtime_model");
});

test("task_313 TR_FIRST_DRAFT_MODEL_API_KEY 应覆盖 first_draft key", async () => {
  const capturedRequests = [];
  await withEnv({
    SCHOOL_SAFETY_LLM_API_KEY: "school-global-key",
    TR_FIRST_DRAFT_MODEL_PROVIDER: "openai-compatible",
    TR_FIRST_DRAFT_MODEL_API_URL: DEFAULT_ARK_CHAT_URL,
    TR_FIRST_DRAFT_MODEL_NAME: DEFAULT_SEED2_LITE_MODEL,
    TR_FIRST_DRAFT_MODEL_API_KEY: "ark-first-draft-key",
    TR_FIRST_DRAFT_MODEL_AUTH_MODE: "bearer",
    TR_FIRST_DRAFT_FAST_PATH: "plain_text"
  }, async () => {
    clearPackRegistryCache();
    const packBundle = getPackRegistry(projectRoot).getActivePack();
    const router = createLlmNodeRouter({
      packBundle,
      transportClient: new AssistantLlmClient({}, createChatFetchStub(capturedRequests))
    });

    const result = await router.runNodeDetailed({
      nodeId: "tr.first_draft",
      payload: buildFirstDraftPayload()
    });

    assert.equal(capturedRequests.length, 1);
    assert.equal(capturedRequests[0].url, DEFAULT_ARK_CHAT_URL);
    assert.equal(capturedRequests[0].headers.Authorization, "Bearer ark-first-draft-key");
    assert.equal(capturedRequests[0].body.model, DEFAULT_SEED2_LITE_MODEL);
    assert.ok(Array.isArray(capturedRequests[0].body.messages));
    assert.equal(Object.prototype.hasOwnProperty.call(capturedRequests[0].body, "input"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(capturedRequests[0].body, "instructions"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(capturedRequests[0].body, "response_format"), false);
    assert.equal(result.routeMeta.requestConfigSummary.provider, "openai-compatible");
    assert.equal(result.routeMeta.requestConfigSummary.apiUrlSummary, DEFAULT_ARK_CHAT_URL);
    assert.equal(result.routeMeta.requestConfigSummary.modelName, DEFAULT_SEED2_LITE_MODEL);
    assert.equal(result.routeMeta.stageSummaries[0].provider, "openai-compatible");
    assert.equal(result.routeMeta.stageSummaries[0].apiUrlSummary, DEFAULT_ARK_CHAT_URL);
    assert.equal(result.routeMeta.stageSummaries[0].modelName, DEFAULT_SEED2_LITE_MODEL);
    assert.equal(result.routeMeta.stageSummaries[0].responseStructureSummary.responsePattern, "chat_completions");
    assert.ok(String(result.modelOutput.body || "").length > 0);
  });
});

test("task_313 Ark Chat probe 应输出脱敏诊断并能包装非 JSON 首稿正文", async () => {
  const capturedRequests = [];
  const probe = await runTask313ArkChatSeed2ProviderProbe({
    env: {
      ARK_API_KEY: "ark-probe-key"
    },
    fetchImpl: createChatFetchStub(capturedRequests)
  });

  assert.equal(capturedRequests.length, 1);
  assert.equal(capturedRequests[0].headers.Authorization, "Bearer ark-probe-key");
  assert.equal(capturedRequests[0].body.model, DEFAULT_SEED2_LITE_MODEL);
  assert.ok(Array.isArray(capturedRequests[0].body.messages));
  assert.equal(Object.prototype.hasOwnProperty.call(capturedRequests[0].body, "input"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(capturedRequests[0].body, "instructions"), false);
  assert.equal(probe.provider, "openai-compatible");
  assert.equal(probe.apiUrlSummary, DEFAULT_ARK_CHAT_URL);
  assert.equal(probe.model, DEFAULT_SEED2_LITE_MODEL);
  assert.equal(probe.providerInvoked, true);
  assert.equal(probe.httpStatus, 200);
  assert.equal(probe.responsePattern, "chat_completions");
  assert.equal(probe.coercedDraftOutput, true);
  assert.equal(probe.firstDraftNonEmpty, true);
  assert.equal(probe.mappedFailureClass, null);
});

test("task_313 iflow qwen 仍可显式覆盖，但不再是 first_draft 唯一路径", () => withEnv({
  TR_FIRST_DRAFT_MODEL_PROVIDER: "openai-compatible",
  TR_FIRST_DRAFT_MODEL_API_URL: "https://apis.iflow.cn/v1/chat/completions",
  TR_FIRST_DRAFT_MODEL_NAME: "qwen3-max"
}, () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const router = createLlmNodeRouter({ packBundle });
  const routeConfig = router.resolveNodeConfig("tr.first_draft");

  assert.equal(routeConfig.provider, "openai-compatible");
  assert.equal(routeConfig.apiUrl, "https://apis.iflow.cn/v1/chat/completions");
  assert.equal(routeConfig.model, "qwen3-max");
  assert.notEqual(routeConfig.model, DEFAULT_SEED2_LITE_MODEL);
}));

test("task_313 ark-responses 仍保留为备选 provider", async () => {
  const capturedRequests = [];
  const client = new AssistantLlmClient({
    provider: "ark-responses",
    apiUrl: "https://ark.cn-beijing.volces.com/api/v3/responses",
    model: "doubao-seed-2-0-pro-260215",
    apiKey: "ark-response-key"
  }, async (url, options = {}) => {
    capturedRequests.push({
      url,
      headers: options.headers || {},
      body: JSON.parse(String(options.body || "{}"))
    });
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          output_text: "{\"title\":\"提醒\",\"body\":\"请家长关注放学接送。\",\"sections\":[]}"
        };
      }
    };
  });

  const result = await client.invokeJsonDetailed({
    messages: [
      { role: "system", content: "只输出 JSON" },
      { role: "user", content: "生成提醒" }
    ],
    config: {
      nodeId: "tr.first_draft",
      preferNodeModelConfig: true
    }
  });

  assert.equal(capturedRequests.length, 1);
  assert.equal(capturedRequests[0].headers.Authorization, "Bearer ark-response-key");
  assert.equal(capturedRequests[0].body.model, "doubao-seed-2-0-pro-260215");
  assert.ok(Array.isArray(capturedRequests[0].body.input));
  assert.equal(capturedRequests[0].body.instructions, "只输出 JSON");
  assert.equal(Object.prototype.hasOwnProperty.call(capturedRequests[0].body, "messages"), false);
  assert.equal(result.routeMeta.responseStructureSummary.responsePattern, "responses_api");
  assert.equal(result.modelOutput.body, "请家长关注放学接送。");
});

test("task_313 probe 配置应优先读取 TR_FIRST_DRAFT_MODEL_API_KEY，其次 ARK_API_KEY", () => {
  const firstDraftConfig = resolveProbeConfig({
    ARK_API_KEY: "ark-key",
    TR_FIRST_DRAFT_MODEL_API_KEY: "first-draft-key"
  });
  const arkConfig = resolveProbeConfig({
    ARK_API_KEY: "ark-key"
  });

  assert.equal(firstDraftConfig.apiKey, "first-draft-key");
  assert.equal(arkConfig.apiKey, "ark-key");
});
