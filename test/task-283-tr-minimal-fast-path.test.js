"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");

function createTimeoutRouteMeta(elapsedMs, contentLength = 0) {
  return {
    ok: false,
    httpStatus: null,
    elapsedMs,
    contentLength,
    nonEmptyContent: false,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: "timeout",
    mappedFailureClass: "timeout",
    rawFailureClass: "timeout",
    errorName: "AbortError",
    responseStructureSummary: null
  };
}

function createSuccessRouteMeta(contentLength = 48) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs: 1600,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null,
    responseStructureSummary: {
      topLevelKeys: ["choices"]
    }
  };
}

function buildFirstDraftPayload(packKind = "weekly_5m") {
  return {
    request_meta: {
      requestId: "req_283",
      sessionId: "sess_283",
      traceId: "trace_283",
      handoffId: "handoff_283",
      draftProducer: "internal_llm"
    },
    locked_core: {
      requiredPoints: [],
      immutableSegments: [],
      renderFrame: {
        sectionKinds: packKind === "dismissal_1m"
          ? []
          : ["weekly_recap", "next_window_preview"],
        ruleRuntimeMeta: {
          packRuntime: {
            packKind
          }
        }
      },
      fixedFacts: []
    },
    context_brief: {
      audience: {
        audienceLabel: "小学二年级家长群",
        gradeLabel: "小学二年级",
        salutation: "各位家长",
        gradeWritingCue: "短句，直接动作。"
      },
      timeWindow: {
        timeWindowLabel: "本周与周末"
      },
      topic: {
        primaryTheme: "campus_safety",
        plannedThemeCount: packKind === "dismissal_1m" ? 3 : 5,
        plannedThemeSummary: "围绕放学、周末和家校配合给出提醒。",
        themeRecommendationPlan: {
          desiredThemeCount: packKind === "dismissal_1m" ? 3 : 5,
          themes: [
            { scenario: "anti_bullying" },
            { scenario: "traffic_safety" },
            { scenario: "extreme_weather_general_safety" }
          ]
        }
      },
      region: {
        localityGuidanceSummary: "提醒围绕城市接送秩序和周边道路。"
      },
      voice: {
        audienceFacingLabel: "家长群提醒",
        parentGroupToneGoal: "自然、直接、像老师发群消息。",
        targetWordLimit: packKind === "dismissal_1m" ? 120 : 280
      }
    },
    pack_authoring_prompt: {
      packKind,
      selectedTemplate: {
        templateId: `template_${packKind}`,
        promptLines: [
          "业务原 Prompt 主干：给家长群发一条自然提醒。",
          "称呼：各位家长",
          "输出格式：标题可选，正文必须非空。"
        ]
      },
      resolvedContextSlots: {
        datetime: "今天",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学二年级",
        scene: packKind === "dismissal_1m" ? "放学前一句提醒" : "周提醒",
        appellation: "各位家长",
        audienceLabel: "小学二年级家长群",
        regionLabel: "杭州城区接送场景",
        contentLength: packKind === "dismissal_1m" ? 120 : 280,
        tagCount: packKind === "dismissal_1m" ? 3 : 5
      },
      outputFormatRules: {
        titleRequired: false,
        bodyRequired: true,
        sectionsAllowed: true,
        noExtraNotes: true
      }
    },
    expression_preferences: {
      wordLimit: packKind === "dismissal_1m" ? 120 : 280,
      targetWordLimit: packKind === "dismissal_1m" ? 120 : 280,
      packExpressionContract: {
        packKind,
        targetAudience: "小学二年级家长群",
        voice: {
          styleGoal: "家长群自然提醒"
        },
        lengthPolicy: {
          targetRange: packKind === "dismissal_1m" ? [70, 140] : [220, 320]
        }
      },
      runtimeExecutionPlan: {
        executionTier: packKind === "dismissal_1m" ? "short" : "medium",
        nodeExecutionPlans: {
          firstDraft: packKind === "dismissal_1m"
            ? {
                executionTier: "short",
                strategy: "single_pass",
                fallbackMode: "retry_compact",
                stages: [
                  {
                    stageId: "compose_direct",
                    mode: "short_direct",
                    timeoutMs: 5000,
                    maxTokens: 420
                  }
                ]
              }
            : {
                executionTier: "medium",
                strategy: "staged_outline_then_expand",
                fallbackMode: "retry_compact",
                stages: [
                  {
                    stageId: "outline_scaffold",
                    mode: "medium_outline",
                    timeoutMs: 3600,
                    maxTokens: 320
                  },
                  {
                    stageId: "body_expand",
                    mode: "medium_expand",
                    timeoutMs: 5200,
                    maxTokens: 520
                  }
                ]
              },
          repair: {
            executionTier: "medium",
            strategy: "focused_patch",
            fallbackMode: "retry_compact",
            stages: [
              {
                stageId: "failed_point_patch",
                mode: "repair_patch",
                timeoutMs: 3200,
                maxTokens: 360
              }
            ]
          }
        }
      }
    },
    dynamic_checked_facts: {
      timeFacts: []
    }
  };
}

function buildRepairPayload() {
  return {
    ...buildFirstDraftPayload("weekly_5m"),
    request_meta: {
      requestId: "req_283_repair",
      sessionId: "sess_283_repair",
      traceId: "trace_283_repair",
      handoffId: "handoff_283_repair",
      draftProducer: "internal_llm_repair"
    },
    submitted_draft: {
      title: "每周安全提醒",
      body: "请家长这周继续提醒孩子按顺序离校，路上不打闹。",
      sections: []
    },
    repair_instruction: {
      summary: "只补家长承接句。",
      failedChecks: [
        {
          issueType: "missing_required_point",
          linkedPointId: "shared.school_family_coordination",
          summary: "缺少家校协同。"
        }
      ]
    }
  };
}

function createJsonResponse(data, capturedBodies) {
  return async (_url, options = {}) => {
    if (capturedBodies) {
      capturedBodies.push(JSON.parse(String(options.body || "{}")));
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return data;
      }
    };
  };
}

test("task_283: JSON 路径超时后，plain text fast path 应返回可审正文", async () => {
  const seenCalls = [];
  const router = createLlmNodeRouter({
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        seenCalls.push({
          messages,
          config
        });

        if (seenCalls.length === 1) {
          assert.match(messages[0].content, /只输出 JSON/);
          assert.notEqual(config.responseFormat, "text");
          return {
            modelOutput: null,
            routeMeta: createTimeoutRouteMeta(3605)
          };
        }

        assert.equal(config.promptMode, "minimal_draft");
        assert.equal(config.responseFormat, "text");
        assert.doesNotMatch(messages[0].content, /只输出 JSON/);
        assert.match(messages[1].content, /可以用自然文本/);
        return {
          modelOutput: {
            title: "",
            body: "各位家长，这周请继续提醒孩子放学后按约定路线回家，路上不追跑，遇到拥挤先慢一慢。",
            sections: []
          },
          routeMeta: createSuccessRouteMeta(46)
        };
      }
    }
  });

  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload("weekly_5m"),
    experimentOverride: {
      firstDraftFastPath: "plain_text_after_timeout"
    }
  });

  assert.equal(result.routeMeta.plainTextFastPathUsed, true);
  assert.equal(result.routeMeta.retryUsed, false);
  assert.equal(result.routeMeta.finalDeliveryLevel, "full_draft");
  assert.equal(result.routeMeta.stageSummaries.length, 2);
  assert.deepEqual(
    result.routeMeta.stageSummaries.map((item) => item.mode),
    ["medium_outline", "minimal_draft"]
  );
  assert.match(result.modelOutput.body, /按约定路线回家/);
});

test("task_283: plain text fast path 的非 JSON 文本应包装成 draft", async () => {
  const capturedBodies = [];
  const client = new AssistantLlmClient(
    {
      apiUrl: "https://example.test/chat/completions",
      model: "test-model"
    },
    createJsonResponse({
      choices: [
        {
          message: {
            content: "标题：周提醒\n各位家长，这周请提醒孩子放学后不逗留，路口慢一点，回家后一起再复盘一次。"
          }
        }
      ]
    }, capturedBodies)
  );

  const result = await client.invokeJsonDetailed({
    messages: [
      {
        role: "system",
        content: "你是一个受控成稿节点，优先快速返回非空可审正文。"
      },
      {
        role: "user",
        content: "请直接输出自然文本正文。"
      }
    ],
    config: {
      nodeId: "tr.first_draft",
      responseFormat: "text"
    }
  });

  assert.equal(capturedBodies.length, 1);
  assert.equal("response_format" in capturedBodies[0], false);
  assert.equal(result.routeMeta.failureClass, null);
  assert.equal(result.routeMeta.coercedDraftOutput, true);
  assert.equal(result.modelOutput.title, "周提醒");
  assert.match(result.modelOutput.body, /放学后不逗留/);
});

test("task_283: tr.repair 不应走 plain text fast path", async () => {
  const seenCalls = [];
  const router = createLlmNodeRouter({
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        seenCalls.push({ messages, config });
        assert.equal(config.promptMode, "repair_patch");
        assert.notEqual(config.responseFormat, "text");
        assert.match(messages[0].content, /只输出 JSON/);
        return {
          modelOutput: {
            title: "每周安全提醒",
            body: "请家长回家后再提醒孩子按顺序离校，不在路边打闹。",
            sections: []
          },
          routeMeta: createSuccessRouteMeta(38)
        };
      }
    }
  });

  const result = await router.runNodeDetailed({
    nodeId: "tr.repair",
    payload: buildRepairPayload(),
    experimentOverride: {
      firstDraftFastPath: "plain_text"
    }
  });

  assert.equal(seenCalls.length, 1);
  assert.equal(result.routeMeta.plainTextFastPathUsed, false);
  assert.equal(result.routeMeta.finalDeliveryLevel, "full_draft");
});

test("task_283: 其他结构化节点不应走 plain text fast path", async () => {
  const seenCalls = [];
  const router = createLlmNodeRouter({
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        seenCalls.push({ messages, config });
        assert.equal(config.promptMode, "short_direct");
        assert.notEqual(config.responseFormat, "text");
        assert.match(messages[0].content, /只输出 JSON/);
        return {
          modelOutput: {
            semanticDecision: "match",
            confidence: 0.95
          },
          routeMeta: createSuccessRouteMeta(24)
        };
      }
    }
  });

  const result = await router.runNodeDetailed({
    nodeId: "tr.semantic_assist",
    payload: {
      point_requests: [
        {
          requiredPointId: "shared.school_family_coordination"
        }
      ]
    },
    experimentOverride: {
      firstDraftFastPath: "plain_text"
    }
  });

  assert.equal(seenCalls.length, 1);
  assert.equal(result.modelOutput.semanticDecision, "match");
});
