"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const {
  resolveAudienceMaterialMode,
  selectAudienceScopedValue
} = require("../packs/school-safety/runtime/audience-material-policy");

function createRouteMeta(contentLength = 80) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs: 80,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null
  };
}

function createRouterWithCapture(modelOutput = { title: "{交通安全提醒}", body: "同学们，放学路上先看再走。", sections: [] }) {
  const calls = [];
  const router = createLlmNodeRouter({
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        calls.push({ messages, config });
        return {
          modelOutput,
          routeMeta: createRouteMeta(JSON.stringify(modelOutput || {}).length)
        };
      }
    }
  });
  return { router, calls };
}

function buildPayload({
  node = "first_draft",
  includeAudience = true,
  audienceMode = "student_oral",
  deliveryMode = "oral_only",
  rawPromptLine = "写作口吻：各位家长，班主任发家长群。",
  salutation = "同学们",
  audienceLabel = "小学二年级学生口头提醒"
} = {}) {
  const audienceContext = includeAudience
    ? {
        audienceMode,
        audienceLabel,
        salutation,
        gradeLabel: "小学二年级",
        gradeExpressionStructure: "先点主风险，再写动作，最后承接",
        gradeActionSentenceCount: "1句动作",
        gradeReasonDepth: "轻解释",
        gradeParentCarryMode: "家长承接不应进入学生稿",
        gradeSelfConstraintMode: "提醒自己先看再走"
      }
    : {
        gradeLabel: "小学二年级"
      };
  const voiceContext = includeAudience
    ? {
        audienceMode,
        audienceFacingLabel: audienceLabel,
        targetWordLimit: 180,
        parentGroupToneGoal: "像老师在家长群同步提醒",
        parentGroupToneGuardrail: "不要写成正式通知"
      }
    : {
        targetWordLimit: 180
      };
  const sceneBundle = includeAudience
    ? {
        runtimeThemeId: "traffic_safety",
        themeId: "traffic_safety",
        audienceMode,
        deliveryMode,
        packKind: "dismissal_1m",
        sceneFocus: {
          primaryRiskScene: "放学路口通行"
        }
      }
    : {
        runtimeThemeId: "traffic_safety",
        themeId: "traffic_safety",
        deliveryMode,
        packKind: "dismissal_1m"
      };
  const packExpressionContract = {
    packKind: "dismissal_1m",
    voice: {
      styleGoal: audienceMode === "parent_group" ? "家长群自然同步" : "课堂口头短句提醒"
    },
    positiveExamples: [
      audienceMode === "parent_group"
        ? "各位家长，放学路上请提醒孩子慢行。"
        : "同学们，放学路上先看再走。"
    ]
  };
  if (includeAudience) {
    packExpressionContract.audienceMode = audienceMode;
    packExpressionContract.targetAudience = audienceLabel;
  }

  const base = {
    request_meta: {
      requestId: `req_336_${node}_${audienceMode}`,
      sessionId: `sess_336_${node}_${audienceMode}`,
      traceId: `trace_336_${node}_${audienceMode}`
    },
    locked_core: {
      requiredPoints: [
        {
          pointId: "traffic_safety.road_crossing_boundary",
          compressedText: "过街先停一停、看清再走。"
        }
      ],
      fixedFacts: [],
      immutableSegments: [],
      renderFrame: {
        sectionKinds: ["body"],
        ruleRuntimeMeta: {
          packRuntime: {
            packKind: "dismissal_1m"
          }
        }
      }
    },
    context_brief: {
      packKindDecision: {
        resolvedPackKind: "dismissal_1m"
      },
      audience: audienceContext,
      voice: voiceContext,
      topic: {
        primaryTheme: "traffic_safety",
        primaryThemeLabel: "交通安全提醒"
      },
      sceneBundle
    },
    expression_preferences: {
      targetWordLimit: 180,
      wordLimit: 180,
      packExpressionContract,
      runtimeExecutionPlan: {
        executionTier: "short"
      }
    },
    pack_authoring_prompt: {
      packKind: "dismissal_1m",
      selectedTemplate: {
        templateId: "task_336_template",
        promptLines: [
          rawPromptLine,
          "输出格式：字段仅限title/body/sections",
          "禁区：不要输出两版备选稿。"
        ]
      },
      resolvedContextSlots: includeAudience
        ? {
            appellation: salutation,
            audienceLabel,
            scene: "放学时段",
            currentDate: "2026-04-18",
            contentLength: 180
          }
        : {
            scene: "放学时段",
            currentDate: "2026-04-18",
            contentLength: 180
          },
      outputFormatRules: {
        titleRequired: true,
        bodyRequired: true,
        allowedFields: ["title", "body", "sections"]
      },
      repairStrategies: {
        repairPriority: ["只补问题点"],
        keepStable: ["theme", "audience_mode"],
        audienceModeGuardrails: {
          student_oral: {
            requiredTone: "老师直接对学生口头提醒",
            repairHint: "保持当前学生口头模式，不切换受众。",
            forbiddenPhrases: [
              "各位家长",
              "家长群",
              "请家长",
              "家长承接",
              "家长马上能做",
              "家长按约定地点接送"
            ]
          },
          oral_only: {
            requiredTone: "老师直接对学生口头提醒",
            repairHint: "保持当前学生口头模式，不切换受众。",
            forbiddenPhrases: [
              "各位家长",
              "家长群",
              "请家长",
              "家长承接",
              "家长马上能做",
              "家长按约定地点接送"
            ]
          },
          parent_group: {
            requiredTone: "老师发给家长群的自然提醒",
            repairHint: "保持当前家长群模式。",
            forbiddenPhrases: ["同学们", "课堂口头提醒"]
          }
        }
      }
    },
    dynamic_checked_facts: {}
  };

  if (node !== "repair") {
    return base;
  }

  return {
    ...base,
    submitted_draft: {
      title: "{交通安全提醒}",
      body: "同学们，放学路上注意安全。",
      sections: []
    },
    repair_instruction: {
      summary: "只补缺少的动作点。",
      lockedPackKind: "dismissal_1m",
      lockedDeliveryMode: deliveryMode,
      lockedAudienceMode: includeAudience ? audienceMode : null,
      lockedTheme: "traffic_safety",
      forbiddenThemeSwitch: true,
      forbiddenAudienceSwitch: true,
      repairTargetIssues: [
        {
          issueType: "missing_required_point",
          linkedPointId: "traffic_safety.road_crossing_boundary",
          summary: "缺少过街动作边界。"
        }
      ],
      requiredPointsToRestore: [
        {
          pointId: "traffic_safety.road_crossing_boundary",
          summary: "过街先停一停、看清再走。"
        }
      ],
      audienceBoundaryGuardrail: includeAudience
        ? {
            mode: audienceMode,
            requiredTone: "老师直接对学生口头提醒",
            repairHint: "保持当前学生口头模式，不切换受众。",
            forbiddenPhrases: [
              "各位家长",
              "家长群",
              "请家长",
              "家长承接",
              "家长马上能做",
              "家长按约定地点接送"
            ]
          }
        : null,
      requiredPointRepairPolicy: {
        onlyRestoreListedPoints: true,
        mustUsePointSummaries: true,
        doNotRewriteUnrelatedSections: true
      }
    }
  };
}

function assertNoParentFacingTokens(promptText) {
  assert.doesNotMatch(promptText, /各位家长/);
  assert.doesNotMatch(promptText, /家长群/);
  assert.doesNotMatch(promptText, /请家长/);
  assert.doesNotMatch(promptText, /家长承接/);
  assert.doesNotMatch(promptText, /家长马上能做/);
  assert.doesNotMatch(promptText, /家长按约定地点接送/);
}

test("task_336 audience 缺失不会回退 parent_group，并在进入 LLM 前阻断", async () => {
  assert.equal(resolveAudienceMaterialMode(""), null);
  assert.equal(selectAudienceScopedValue(null, {
    parent_group: "家长群素材",
    student_oral: "学生口头素材"
  }, null), null);

  const { router, calls } = createRouterWithCapture();
  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildPayload({ includeAudience: false })
  });

  assert.equal(calls.length, 0);
  assert.equal(result.modelOutput, null);
  assert.equal(result.routeMeta.failureClass, "audience_material_mode_missing");
  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(result.routeMeta.promptStats.audienceModeMissing, true);
  assert.equal(result.routeMeta.promptStats.audienceFallbackUsed, false);
});

test("task_336 student_oral first_draft prompt 在模型输入阶段不含 parent-facing token", async () => {
  const { router, calls } = createRouterWithCapture();
  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildPayload()
  });

  const prompt = calls[0].messages.map((item) => item.content).join("\n");
  assert.equal(result.routeMeta.promptStats.lockedContract.audienceMode, "student_oral");
  assert.equal(result.routeMeta.promptStats.audienceModeMissing, false);
  assert.deepEqual(result.routeMeta.promptStats.parentFacingTokenHitsInFirstDraftPrompt || [], []);
  assertNoParentFacingTokens(prompt);
});

test("task_336 student_oral repair prompt 中性化，不默认补家长承接", async () => {
  const { router, calls } = createRouterWithCapture();
  const result = await router.runNodeDetailed({
    nodeId: "tr.repair",
    payload: buildPayload({ node: "repair" })
  });

  const prompt = calls[0].messages.map((item) => item.content).join("\n");
  assert.equal(result.routeMeta.promptStats.lockedContract.audienceMode, "student_oral");
  assert.equal(result.routeMeta.promptStats.audienceModeMissing, false);
  assert.deepEqual(result.routeMeta.promptStats.parentFacingTokenHitsInRepairPrompt || [], []);
  assertNoParentFacingTokens(prompt);
  assert.doesNotMatch(prompt, /优先补家长承接/);
  assert.match(prompt, /受众禁语：当前 Pack 已提供/);
});

test("task_336 parent_group prompt 仍可从 Pack 已过滤素材获得家长群语义", async () => {
  const { router, calls } = createRouterWithCapture({
    title: "{交通安全提醒}",
    body: "各位家长，放学路上请提醒孩子慢行。",
    sections: []
  });
  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildPayload({
      audienceMode: "parent_group",
      deliveryMode: "parent_group_sync",
      salutation: "各位家长",
      audienceLabel: "小学二年级家长群",
      rawPromptLine: "写作口吻：家长群自然同步。"
    })
  });

  const prompt = calls[0].messages.map((item) => item.content).join("\n");
  assert.equal(result.routeMeta.promptStats.lockedContract.audienceMode, "parent_group");
  assert.match(prompt, /家长群自然同步/);
  assert.equal(result.routeMeta.promptStats.audienceModeMissing, false);
});
