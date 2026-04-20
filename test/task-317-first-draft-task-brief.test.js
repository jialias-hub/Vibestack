"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");

function createSuccessRouteMeta(contentLength = 64) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs: 42,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null,
    responseStructureSummary: {
      topLevelKeys: ["choices"],
      responsePattern: "chat_completions"
    }
  };
}

function createCapturingTransport(capturedCalls) {
  return {
    async invokeJsonDetailed({ messages, config }) {
      capturedCalls.push({ messages, config });
      return {
        modelOutput: {
          title: "{交通安全提醒}",
          body: "请提醒孩子放学路上按约定路线走，过路口先停一停、看一看，不追跑不横穿。",
          sections: [],
          metadata: {
            source: "test_stub"
          }
        },
        routeMeta: createSuccessRouteMeta()
      };
    }
  };
}

function extractTaskBrief(userPrompt) {
  const marker = "生成任务书：\n";
  const index = String(userPrompt || "").lastIndexOf(marker);
  assert.ok(index >= 0, "首稿 prompt 应包含生成任务书");
  return JSON.parse(userPrompt.slice(index + marker.length));
}

function buildFirstDraftPayload({
  audienceMode = "parent_group",
  stageMode = "short_direct",
  stageId = "compose_direct"
} = {}) {
  const contextBrief = {
    audience: {
      audienceLabel: "小学二年级家长群",
      gradeLabel: "小学二年级",
      salutation: audienceMode === "student_oral" ? "各位家长" : "同学们",
      gradeWritingCue: "低年级短句，动作要具体。",
      referenceExample: "REFERENCE_EXAMPLE_MARKER"
    },
    timeWindow: {
      timeWindowLabel: "放学前",
      reminderReason: "放学路口人多，接送要有秩序。"
    },
    topic: {
      primaryTheme: "traffic_safety",
      primaryThemeLabel: "交通安全提醒",
      requestedActionPointCount: 3,
      plannedThemeCount: 1,
      themeExecutionRule: "只围绕1个主风险场景展开，最多写3个马上可执行的动作点。"
    },
    voice: {
      audienceFacingLabel: "小学二年级家长群",
      parentGroupToneGoal: "像班主任在家长群同步提醒。",
      targetWordLimit: 120
    },
    output: {
      deliveryMode: "realtime_frontend"
    }
  };
  const sceneBundle = {
    runtimeThemeId: "traffic_safety",
    themeId: "traffic_safety",
    themeLabel: "交通安全提醒",
    audienceMode,
    audienceLabel: audienceMode === "student_oral" ? "小学二年级学生口头提醒" : "小学二年级家长群",
    primaryRiskScene: "放学路口接送秩序",
    sceneFocus: {
      coreRiskFocus: ["过路口", "接送点", "放学队伍"]
    },
    contentCandidates: {
      actionPoints: [
        "过马路走斑马线，先停下观察。",
        "不追跑不横穿。",
        "按约定地点接送。"
      ]
    },
    forbiddenExpressions: ["版本一", "版本二"]
  };

  return {
    request_meta: {
      requestId: "req_317_fd",
      sessionId: "sess_317_fd",
      traceId: "trace_317_fd",
      handoffId: "handoff_317_fd",
      draftProducer: "internal_llm"
    },
    locked_core: {
      requiredPoints: [
        {
          pointId: "traffic_safety.road_crossing_boundary",
          compressedText: "过路口先停下观察，不横穿。"
        }
      ],
      immutableSegments: [],
      fixedFacts: [],
      renderFrame: {
        sectionKinds: stageMode === "short_direct" ? [] : ["weekly_recap", "next_window_preview"],
        ruleRuntimeMeta: {
          packRuntime: {
            packKind: "dismissal_1m"
          }
        }
      }
    },
    expression_preferences: {
      wordLimit: 120,
      targetWordLimit: 120,
      draftCheckContract: {
        marker: "DRAFT_CHECK_CONTRACT_MARKER"
      },
      packExpressionContract: {
        packKind: "dismissal_1m",
        targetAudience: audienceMode === "student_oral" ? "给同学们课堂口述" : "给家长群同步",
        lengthPolicy: {
          targetRange: [120, 220]
        },
        voice: {
          styleGoal: "自然、清楚、可直接发布"
        },
        positiveExamples: [
          "REFERENCE_EXAMPLE_MARKER 请勿整段注入"
        ],
        bannedPatterns: ["制度通知腔"]
      },
      contractRuntimeSnapshot: {
        sceneBundle
      },
      runtimeExecutionPlan: {
        executionTier: "short",
        contextBrief,
        generationPlan: {
          packKind: "dismissal_1m",
          deliveryMode: "realtime_frontend",
          audienceMode,
          effectiveContentLength: 200,
          requestedActionPointCount: 3,
          primaryTheme: "traffic_safety",
          primaryThemeLabel: "交通安全提醒",
          primaryRiskScene: "放学路口接送秩序",
          forbiddenExpressions: ["不要写成两版"],
          styleReference: audienceMode === "student_oral" ? "短句口头提醒。" : "家长群自然提醒。"
        },
        auditContext: {
          marker: "FULL_RUNTIME_MARKER"
        },
        nodeExecutionPlans: {
          firstDraft: {
            executionTier: "short",
            strategy: "single_pass",
            fallbackMode: "retry_compact",
            stages: [
              {
                stageId,
                mode: stageMode,
                timeoutMs: 4000,
                maxTokens: 360
              }
            ]
          },
          repair: {
            executionTier: "short",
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
    render_payload: {
      marker: "RENDER_PAYLOAD_MARKER",
      sections: [
        {
          kind: "audit",
          content: "REFERENCE_EXAMPLE_MARKER"
        }
      ]
    },
    repair_instruction: {
      summary: "SHOULD_NOT_REACH_FIRST_DRAFT"
    },
    dynamic_checked_facts: {
      marker: "DYNAMIC_FACTS_MARKER"
    }
  };
}

function buildRepairPayload() {
  return {
    ...buildFirstDraftPayload(),
    request_meta: {
      requestId: "req_317_repair",
      sessionId: "sess_317_repair",
      traceId: "trace_317_repair",
      handoffId: "handoff_317_repair",
      draftProducer: "internal_llm_repair"
    },
    submitted_draft: {
      title: "{交通安全提醒}",
      body: "DRAFT_MARKER 请提醒孩子放学路上慢一点。",
      sections: []
    },
    repair_instruction: {
      summary: "REPAIR_MARKER 只补齐过路口动作。",
      failedChecks: [
        {
          issueType: "missing_required_point",
          summary: "缺少过路口动作。",
          linkedPointId: "traffic_safety.road_crossing_boundary"
        }
      ]
    }
  };
}

test("task_317 student_oral 首稿任务书不混入家长群主口径", async () => {
  const calls = [];
  const router = createLlmNodeRouter({
    transportClient: createCapturingTransport(calls)
  });

  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload({ audienceMode: "student_oral" })
  });

  assert.equal(calls.length, 1);
  const prompt = calls[0].messages[1].content;
  const taskBrief = extractTaskBrief(prompt);

  assert.equal(taskBrief.audience.mode, "student_oral");
  assert.doesNotMatch(prompt, /各位家长|家长群|家长监护/);
  assert.equal(taskBrief.wordBudget.target, 200);
  assert.equal(Object.prototype.hasOwnProperty.call(taskBrief.wordBudget, "targetRange"), false);
  assert.match(taskBrief.outputSchema.titleRule, /\{交通安全提醒\}/);
  assert.match(taskBrief.outputSchema.bodyRule, /body 不要重复标题|body 只写正文/);
  assert.equal(result.routeMeta.promptStats.lightweightFirstDraftTaskBrief, true);
  assert.equal(result.routeMeta.promptStats.audienceMode, "student_oral");
  assert.equal(result.routeMeta.promptStats.wordTarget, 200);
  assert.equal(result.routeMeta.stageSummaries[0].lightweightFirstDraftTaskBrief, true);
});

test("task_317 parent_group 首稿任务书不混入课堂口述主口径", async () => {
  const calls = [];
  const router = createLlmNodeRouter({
    transportClient: createCapturingTransport(calls)
  });

  await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload({ audienceMode: "parent_group" })
  });

  const prompt = calls[0].messages[1].content;
  const taskBrief = extractTaskBrief(prompt);

  assert.equal(taskBrief.audience.mode, "parent_group");
  assert.match(prompt, /生成任务书/);
  assert.doesNotMatch(prompt, /同学们|课堂口述|给同学们/);
  assert.equal(taskBrief.wordBudget.target, 200);
  assert.equal(String(prompt).includes("\"targetWordLimit\":120"), false);
  assert.equal(String(prompt).includes("\"targetRange\""), false);
});

test("task_317 首稿 prompt 不再整块注入运行态、审计态、修补态字段", async () => {
  const calls = [];
  const router = createLlmNodeRouter({
    transportClient: createCapturingTransport(calls)
  });

  await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload()
  });

  const prompt = calls[0].messages[1].content;
  const taskBrief = extractTaskBrief(prompt);

  assert.ok(taskBrief.requiredActionPlan.actionPoints.length > 0);
  assert.match(prompt, /不得输出两版备选稿/);
  assert.match(prompt, /只围绕1个主风险场景展开/);
  assert.match(prompt, /最多写3个马上可执行的动作点/);
  assert.doesNotMatch(prompt, /render_payload|repair_instruction|draftCheckContract|referenceExample/);
  assert.doesNotMatch(prompt, /REFERENCE_EXAMPLE_MARKER|FULL_RUNTIME_MARKER|RENDER_PAYLOAD_MARKER|SHOULD_NOT_REACH_FIRST_DRAFT/);
});

test("task_317 plain_text fast path 也使用同一份轻量任务书", async () => {
  const calls = [];
  const router = createLlmNodeRouter({
    transportClient: createCapturingTransport(calls)
  });

  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(),
    experimentOverride: {
      firstDraftFastPath: "plain_text"
    }
  });

  const prompt = calls[0].messages[1].content;
  const taskBrief = extractTaskBrief(prompt);

  assert.equal(calls[0].config.promptMode, "minimal_draft");
  assert.equal(calls[0].config.responseFormat, "text");
  assert.match(prompt, /可以用自然文本/);
  assert.equal(taskBrief.schemaVersion, "tr_prompt_contract_v1.first_draft");
  assert.equal(taskBrief.promptContractVersion, "tr_prompt_contract_v1");
  assert.equal(result.routeMeta.plainTextFastPathUsed, true);
  assert.equal(result.routeMeta.promptStats.lightweightFirstDraftTaskBrief, true);
});

test("task_317 repair 仍保留完整修补上下文", async () => {
  const calls = [];
  const router = createLlmNodeRouter({
    transportClient: createCapturingTransport(calls)
  });

  await router.runNodeDetailed({
    nodeId: "tr.repair",
    payload: buildRepairPayload()
  });

  const prompt = calls[0].messages[1].content;

  assert.match(prompt, /REPAIR_MARKER/);
  assert.match(prompt, /DRAFT_MARKER/);
  assert.match(prompt, /repair_instruction/);
  assert.equal(calls[0].config.promptMode, "repair_patch");
  assert.notEqual(calls[0].config.responseFormat, "text");
});

test("task_317 scene bundle 候选链仍默认关闭", () => {
  const artifacts = compileSchoolPackRequestArtifacts();
  assert.equal(artifacts.compiledSceneBundleCandidateLayers.requestTimeSelectionEnabled, false);
  assert.equal(artifacts.compiledSceneBundleCandidateLayers.candidateSelectionMode, "disabled");
});
