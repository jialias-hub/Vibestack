"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");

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
      requestId: "req_287_fd",
      sessionId: "sess_287_fd",
      traceId: "trace_287_fd",
      handoffId: "handoff_287_fd",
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
        primaryTheme: "campus_safety"
      },
      voice: {
        targetWordLimit: 120
      }
    },
    pack_authoring_prompt: {
      packKind: "dismissal_1m",
      selectedTemplate: {
        templateId: "dismissal_1m_prompt",
        promptLines: [
          "业务原 Prompt 主干：给家长群发一句提醒。"
        ]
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

function buildRepairPayload() {
  return {
    ...buildFirstDraftPayload(),
    request_meta: {
      requestId: "req_287_rp",
      sessionId: "sess_287_rp",
      traceId: "trace_287_rp",
      handoffId: "handoff_287_rp",
      draftProducer: "internal_llm_repair"
    },
    submitted_draft: {
      title: "提醒",
      body: "请家长接孩子时慢一点。"
    },
    repair_instruction: {
      summary: "只补一个家长承接句。",
      failedChecks: [
        {
          issueType: "missing_required_point",
          summary: "缺少家校协同。"
        }
      ]
    }
  };
}

function createFetchStub(capturedRequests) {
  return async (_url, options = {}) => {
    const body = JSON.parse(String(options.body || "{}"));
    const serializedMessages = JSON.stringify(body.messages || body.input || []);
    const nodeId = serializedMessages.includes("tr.first_draft")
      ? "tr.first_draft"
      : (serializedMessages.includes("tr.repair")
        ? "tr.repair"
        : (serializedMessages.includes("tr.semantic_assist") ? "tr.semantic_assist" : "unknown"));

    capturedRequests.push({
      url: _url,
      body,
      nodeId
    });

    const responsePayload = nodeId === "tr.first_draft" || nodeId === "tr.repair"
      ? {
          title: "提醒",
          body: "请家长接送时慢一点，回家后再提醒一次。",
          sections: []
        }
      : {
          semanticDecision: "match",
          confidence: 0.9
        };

    return {
      ok: true,
      status: 200,
      async json() {
        return {
          choices: [
            {
              message: {
                content: JSON.stringify(responsePayload)
              }
            }
          ]
        };
      }
    };
  };
}

test("task_287: tr.first_draft 默认应走实时首稿模型", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const router = createLlmNodeRouter({ packBundle });

  const routeConfig = router.resolveNodeConfig("tr.first_draft");
  assert.equal(routeConfig.provider, "openai-compatible");
  assert.equal(routeConfig.apiUrl, "https://ark.cn-beijing.volces.com/api/v3/chat/completions");
  assert.equal(routeConfig.model, "doubao-seed-2-0-lite-260215");
  assert.equal(routeConfig.modelRoutingRole, "tr_realtime_model");
});

test("task_287: tr.first_draft 可独立覆盖 provider/model/apiUrl，且 routeMeta 应记录实际模型", async () => {
  const capturedRequests = [];
  await withEnv({
    SCHOOL_SAFETY_LLM_PROVIDER: "ark-responses",
    SCHOOL_SAFETY_LLM_API_URL: "https://seed.example.test/api/v3/responses",
    SCHOOL_SAFETY_LLM_MODEL: "doubao-seed-2-0-pro-260215",
    TR_FIRST_DRAFT_MODEL_PROVIDER: "openai-compatible",
    TR_FIRST_DRAFT_MODEL_API_URL: "https://qwen.example.test/v1/chat/completions",
    TR_FIRST_DRAFT_MODEL_NAME: "qwen3-max"
  }, async () => {
    clearPackRegistryCache();
    const packBundle = getPackRegistry(projectRoot).getActivePack();
    const router = createLlmNodeRouter({
      packBundle,
      transportClient: new AssistantLlmClient({}, createFetchStub(capturedRequests))
    });

    const result = await router.runNodeDetailed({
      nodeId: "tr.first_draft",
      payload: buildFirstDraftPayload()
    });

    assert.equal(capturedRequests.length, 1);
    assert.equal(capturedRequests[0].url, "https://qwen.example.test/v1/chat/completions");
    assert.equal(capturedRequests[0].body.model, "qwen3-max");
    assert.equal(result.routeMeta.requestConfigSummary.provider, "openai-compatible");
    assert.equal(result.routeMeta.requestConfigSummary.apiUrlSummary, "https://qwen.example.test/v1/chat/completions");
    assert.equal(result.routeMeta.requestConfigSummary.modelName, "qwen3-max");
    assert.equal(result.routeMeta.requestConfigSummary.modelRoutingRole, "tr_realtime_model");
    assert.equal(result.routeMeta.stageSummaries[0].provider, "openai-compatible");
    assert.equal(result.routeMeta.stageSummaries[0].apiUrlSummary, "https://qwen.example.test/v1/chat/completions");
    assert.equal(result.routeMeta.stageSummaries[0].modelName, "qwen3-max");
  });
});

test("task_287: tr.repair 默认不受 first_draft 独立覆盖影响", async () => {
  const capturedRequests = [];
  await withEnv({
    SCHOOL_SAFETY_LLM_PROVIDER: "ark-responses",
    SCHOOL_SAFETY_LLM_API_URL: "https://seed.example.test/api/v3/responses",
    SCHOOL_SAFETY_LLM_MODEL: "doubao-seed-2-0-pro-260215",
    TR_FIRST_DRAFT_MODEL_PROVIDER: "openai-compatible",
    TR_FIRST_DRAFT_MODEL_API_URL: "https://qwen.example.test/v1/chat/completions",
    TR_FIRST_DRAFT_MODEL_NAME: "qwen3-max"
  }, async () => {
    clearPackRegistryCache();
    const packBundle = getPackRegistry(projectRoot).getActivePack();
    const router = createLlmNodeRouter({
      packBundle,
      transportClient: new AssistantLlmClient({}, createFetchStub(capturedRequests))
    });

    const result = await router.runNodeDetailed({
      nodeId: "tr.repair",
      payload: buildRepairPayload()
    });

    assert.equal(capturedRequests.length, 1);
    assert.equal(capturedRequests[0].url, "https://seed.example.test/api/v3/responses");
    assert.equal(capturedRequests[0].body.model, "doubao-seed-2-0-pro-260215");
    assert.equal(result.routeMeta.requestConfigSummary.provider, "ark-responses");
    assert.equal(result.routeMeta.requestConfigSummary.apiUrlSummary, "https://seed.example.test/api/v3/responses");
    assert.equal(result.routeMeta.requestConfigSummary.modelName, "doubao-seed-2-0-pro-260215");
  });
});

test("task_287: 其他结构化节点默认不受 first_draft 独立覆盖影响", async () => {
  const capturedRequests = [];
  await withEnv({
    SCHOOL_SAFETY_LLM_PROVIDER: "ark-responses",
    SCHOOL_SAFETY_LLM_API_URL: "https://seed.example.test/api/v3/responses",
    SCHOOL_SAFETY_LLM_MODEL: "doubao-seed-2-0-pro-260215",
    TR_FIRST_DRAFT_MODEL_PROVIDER: "openai-compatible",
    TR_FIRST_DRAFT_MODEL_API_URL: "https://qwen.example.test/v1/chat/completions",
    TR_FIRST_DRAFT_MODEL_NAME: "qwen3-max"
  }, async () => {
    clearPackRegistryCache();
    const packBundle = getPackRegistry(projectRoot).getActivePack();
    const router = createLlmNodeRouter({
      packBundle,
      transportClient: new AssistantLlmClient({}, createFetchStub(capturedRequests))
    });

    const result = await router.runNodeDetailed({
      nodeId: "tr.semantic_assist",
      payload: {
        point_requests: [
          {
            requiredPointId: "shared.school_family_coordination"
          }
        ]
      }
    });

    assert.equal(capturedRequests.length, 1);
    assert.equal(capturedRequests[0].url, "https://seed.example.test/api/v3/responses");
    assert.equal(capturedRequests[0].body.model, "doubao-seed-2-0-pro-260215");
    assert.equal(result.routeMeta.requestConfigSummary.provider, "ark-responses");
    assert.equal(result.routeMeta.requestConfigSummary.modelName, "doubao-seed-2-0-pro-260215");
  });
});
