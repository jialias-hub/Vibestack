"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");

const projectRoot = path.resolve(__dirname, "..");
const CHARACTER_CHAT_URL = "https://ark.cn-beijing.volces.com/api/v3/chat/completions";
const CHARACTER_MODEL = "doubao-seed-character-251128";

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
      requestId: "req_325_fd",
      sessionId: "sess_325_fd",
      traceId: "trace_325_fd",
      handoffId: "handoff_325_fd",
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
        audienceMode: "parent_group",
        audienceLabel: "小学二年级家长群",
        gradeLabel: "小学二年级",
        salutation: "各位家长"
      },
      topic: {
        primaryTheme: "traffic_safety"
      },
      voice: {
        audienceMode: "parent_group",
        targetWordLimit: 120
      }
    },
    pack_authoring_prompt: {
      packKind: "dismissal_1m",
      selectedTemplate: {
        templateId: "dismissal_1m_prompt",
        promptLines: ["请生成家长群可直接发送的放学提醒。"]
      },
      resolvedContextSlots: {
        appellation: "各位家长",
        audienceLabel: "小学二年级家长群",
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
      requestId: "req_325_rp",
      sessionId: "sess_325_rp",
      traceId: "trace_325_rp",
      handoffId: "handoff_325_rp",
      draftProducer: "internal_llm_repair"
    },
    context_brief: {
      audience: {
        audienceMode: "student_oral",
        audienceLabel: "小学二年级学生课堂口头提醒",
        gradeLabel: "小学二年级",
        salutation: "同学们"
      },
      topic: {
        primaryTheme: "traffic_safety"
      },
      voice: {
        audienceMode: "student_oral",
        targetWordLimit: 160
      },
      sceneBundle: {
        audienceMode: "student_oral"
      }
    },
    pack_authoring_prompt: {
      packKind: "dismissal_1m",
      selectedTemplate: {
        templateId: "dismissal_1m_prompt",
        promptLines: ["请生成课堂口头提醒。"]
      },
      resolvedContextSlots: {
        appellation: "同学们",
        audienceLabel: "小学二年级学生课堂口头提醒",
        grade: "小学二年级",
        scene: "放学前课堂提醒",
        contentLength: 160
      },
      outputFormatRules: {
        titleRequired: true,
        bodyRequired: true
      },
      repairStrategies: {
        repairPriority: ["missing_required_point"],
        keepStable: ["single_theme"]
      }
    },
    expression_preferences: {
      wordLimit: 160,
      targetWordLimit: 160,
      packExpressionContract: {
        packKind: "dismissal_1m",
        targetAudience: "小学二年级学生课堂口头提醒"
      }
    },
    submitted_draft: {
      title: "{交通安全提醒}",
      body: "同学们，放学过马路要注意安全。"
    },
    repair_instruction: {
      summary: "只补过街动作边界和结尾收束，不重写未出错部分。",
      preferredOperations: ["append_required_point"],
      failedChecks: [
        {
          issueType: "missing_required_point",
          summary: "缺少过街动作边界。",
          linkedPointId: "traffic_safety.road_crossing_boundary",
          targetPath: "submitted_draft.body"
        }
      ]
    }
  };
}

function createFetchStub(capturedRequests) {
  return async (url, options = {}) => {
    const body = JSON.parse(String(options.body || "{}"));
    const serializedMessages = JSON.stringify(body.messages || body.input || []);
    const nodeId = serializedMessages.includes("node=tr.repair")
      ? "tr.repair"
      : (serializedMessages.includes("node=tr.first_draft") ? "tr.first_draft" : "unknown");

    capturedRequests.push({
      url,
      headers: options.headers || {},
      body,
      nodeId
    });

    const responsePayload = nodeId === "tr.repair"
      ? {
          title: "{交通安全提醒}",
          body: "同学们，放学过马路先停一停、看清车再走，不抢行不横穿。走路跟着老师或家长安排，一起平安到家。",
          sections: []
        }
      : {
          title: "{交通安全提醒}",
          body: "各位家长，放学接送请提醒孩子过街先停一停、看清车再走。",
          sections: []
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

test("task_325 tr.repair 应支持独立切到 Character，并记录 repair 路由诊断", async () => {
  const capturedRequests = [];

  await withEnv({
    SCHOOL_SAFETY_LLM_PROVIDER: "openai-compatible",
    SCHOOL_SAFETY_LLM_API_URL: "https://legacy.example.test/v1/chat/completions",
    SCHOOL_SAFETY_LLM_MODEL: "legacy-repair-model",
    SCHOOL_SAFETY_LLM_API_KEY: "legacy-key",
    TR_REPAIR_MODEL_PROVIDER: "openai-compatible",
    TR_REPAIR_MODEL_API_URL: CHARACTER_CHAT_URL,
    TR_REPAIR_MODEL_NAME: CHARACTER_MODEL,
    TR_REPAIR_MODEL_API_KEY: "repair-character-key",
    TR_REPAIR_MODEL_AUTH_MODE: "bearer"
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
    assert.equal(capturedRequests[0].nodeId, "tr.repair");
    assert.equal(capturedRequests[0].url, CHARACTER_CHAT_URL);
    assert.equal(capturedRequests[0].headers.Authorization, "Bearer repair-character-key");
    assert.equal(capturedRequests[0].body.model, CHARACTER_MODEL);
    assert.equal(result.routeMeta.requestConfigSummary.provider, "openai-compatible");
    assert.equal(result.routeMeta.requestConfigSummary.apiUrlSummary, CHARACTER_CHAT_URL);
    assert.equal(result.routeMeta.requestConfigSummary.modelName, CHARACTER_MODEL);
    assert.equal(result.routeMeta.requestConfigSummary.modelRoutingRole, "tr_repair_model");
    assert.equal(result.routeMeta.stageSummaries[0].provider, "openai-compatible");
    assert.equal(result.routeMeta.stageSummaries[0].apiUrlSummary, CHARACTER_CHAT_URL);
    assert.equal(result.routeMeta.stageSummaries[0].modelName, CHARACTER_MODEL);
    assert.equal(result.routeMeta.stageSummaries[0].modelRoutingRole, "tr_repair_model");
    assert.equal(result.routeMeta.promptStats.audienceMode, "student_oral");
    assert.ok([
      "scene_bundle.audienceMode",
      "context_brief.audience.audienceMode"
    ].includes(result.routeMeta.promptStats.audienceSource));
    assert.equal(result.routeMeta.promptStats.fullRuntimePayloadInjected, false);
    assert.equal(result.routeMeta.promptStats.repairIssueCount, 1);
    assert.equal(result.routeMeta.promptStats.repairLinkedPointCount, 1);
    assert.equal(result.routeMeta.promptStats.repairPreferredOperationCount, 1);
    assert.equal(result.routeMeta.promptStats.businessPromptBackboneIncluded, false);
    assert.equal(result.routeMeta.promptStats.parentToneGoalIncluded, false);
    assert.equal(result.routeMeta.promptStats.parentToneGuardrailIncluded, false);

    const repairPromptText = JSON.stringify(capturedRequests[0].body.messages);
    assert.ok(!repairPromptText.includes("家长群口吻目标："));
    assert.ok(!repairPromptText.includes("各位家长"));
  });
});

test("task_325 repair 覆盖不应影响 tr.first_draft 默认路由", async () => {
  const capturedRequests = [];

  await withEnv({
    SCHOOL_SAFETY_LLM_PROVIDER: "openai-compatible",
    SCHOOL_SAFETY_LLM_API_URL: "https://legacy.example.test/v1/chat/completions",
    SCHOOL_SAFETY_LLM_MODEL: "legacy-global-model",
    TR_REPAIR_MODEL_PROVIDER: "openai-compatible",
    TR_REPAIR_MODEL_API_URL: CHARACTER_CHAT_URL,
    TR_REPAIR_MODEL_NAME: CHARACTER_MODEL,
    TR_REPAIR_MODEL_API_KEY: "repair-character-key",
    TR_REPAIR_MODEL_AUTH_MODE: "bearer"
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
    assert.equal(capturedRequests[0].nodeId, "tr.first_draft");
    assert.equal(capturedRequests[0].url, CHARACTER_CHAT_URL);
    assert.equal(capturedRequests[0].body.model, "doubao-seed-2-0-lite-260215");
    assert.equal(result.routeMeta.requestConfigSummary.modelName, "doubao-seed-2-0-lite-260215");
    assert.equal(result.routeMeta.requestConfigSummary.modelRoutingRole, "tr_realtime_model");
    assert.notEqual(result.routeMeta.requestConfigSummary.modelName, CHARACTER_MODEL);
  });
});
