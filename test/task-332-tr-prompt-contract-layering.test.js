"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");

function createRouteMeta(contentLength = 96) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs: 120,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null,
    responseStructureSummary: {
      responsePattern: "chat_completions"
    }
  };
}

function createRouterWithCapture({ modelOutput }) {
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
  audienceMode = "student_oral",
  deliveryMode = "oral_only",
  salutation = "同学们",
  audienceLabel = "二年级学生课堂口头提醒",
  theme = "traffic_safety",
  rawPromptLine = "写作口吻：面向学生课堂口头提醒。"
} = {}) {
  const base = {
    request_meta: {
      requestId: `req_332_${node}_${audienceMode}`,
      sessionId: `sess_332_${node}_${audienceMode}`,
      traceId: `trace_332_${node}_${audienceMode}`
    },
    locked_core: {
      requiredPoints: [
        {
          pointId: `${theme}.core_action`,
          compressedText: "补足当前主题的关键动作。"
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
      audience: {
        audienceMode,
        audienceLabel,
        salutation,
        gradeLabel: "小学二年级"
      },
      voice: {
        audienceMode,
        targetWordLimit: 180,
        audienceFacingLabel: audienceLabel,
        parentGroupToneGoal: audienceMode === "parent_group" ? "像老师在家长群同步提醒" : null
      },
      topic: {
        primaryTheme: theme,
        primaryThemeLabel: "交通安全提醒"
      },
      sceneBundle: {
        runtimeThemeId: theme,
        themeId: theme,
        audienceMode,
        deliveryMode,
        packKind: "dismissal_1m",
        sceneFocus: {
          primaryRiskScene: "放学路口通行"
        }
      }
    },
    expression_preferences: {
      targetWordLimit: 180,
      wordLimit: 180,
      packExpressionContract: {
        packKind: "dismissal_1m",
        audienceMode,
        targetAudience: audienceLabel,
        voice: {
          styleGoal: audienceMode === "parent_group" ? "家长群自然同步" : "课堂口头短句提醒"
        },
        positiveExamples: [
          audienceMode === "parent_group" ? "各位家长，放学路上请提醒孩子慢行。" : "同学们，放学路上先看再走。"
        ]
      },
      runtimeExecutionPlan: {
        executionTier: "short"
      }
    },
    pack_authoring_prompt: {
      packKind: "dismissal_1m",
      selectedTemplate: {
        templateId: "dismissal_test_template",
        promptLines: [
          rawPromptLine,
          "输出格式：字段仅限title/body/sections",
          "禁区：不要输出两版备选稿。"
        ]
      },
      resolvedContextSlots: {
        appellation: salutation,
        audienceLabel,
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
        repairPriority: ["先补必含点"],
        keepStable: ["theme", "audience_mode"]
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
      body: audienceMode === "parent_group" ? "各位家长，请提醒孩子注意路口。" : "同学们，放学路上注意安全。",
      sections: []
    },
    repair_instruction: {
      summary: "只补缺少的动作点。",
      lockedPackKind: "dismissal_1m",
      lockedDeliveryMode: deliveryMode,
      lockedAudienceMode: audienceMode,
      lockedTheme: theme,
      forbiddenThemeSwitch: true,
      forbiddenAudienceSwitch: true,
      repairTargetIssues: [
        {
          issueType: "missing_required_point",
          linkedPointId: `${theme}.core_action`,
          summary: "缺少关键动作。"
        }
      ],
      requiredPointsToRestore: [
        {
          pointId: `${theme}.core_action`,
          summary: "补足当前主题的关键动作。"
        }
      ],
      audienceBoundaryGuardrail: {
        mode: audienceMode,
        requiredTone: audienceMode === "parent_group" ? "家长群同步提醒" : "学生课堂口头提醒",
        repairHint: audienceMode === "parent_group" ? "保留家长群口吻。" : "不要补家长群口吻。",
        forbiddenPhrases: audienceMode === "parent_group"
          ? ["同学们", "课堂口头提醒"]
          : ["各位家长", "家长群", "请家长"]
      },
      requiredPointRepairPolicy: {
        onlyRestoreListedPoints: true,
        mustUsePointSummaries: true,
        doNotRewriteUnrelatedSections: true
      }
    }
  };
}

function extractTaskBrief(userPrompt) {
  const marker = "生成任务书：\n";
  const index = String(userPrompt || "").lastIndexOf(marker);
  assert.ok(index >= 0, "prompt 应包含生成任务书");
  return JSON.parse(userPrompt.slice(index + marker.length));
}

test("task_332 first_draft 使用六层 Prompt Contract，锁定项排在素材和参考前", async () => {
  const { router, calls } = createRouterWithCapture({
    modelOutput: {
      title: "{交通安全提醒}",
      body: "同学们，放学路上先看再走。",
      sections: []
    }
  });

  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildPayload()
  });

  const prompt = calls[0].messages[1].content;
  const taskBrief = extractTaskBrief(prompt);
  const lockedIndex = prompt.indexOf("\"locked_contract\"");
  const materialsIndex = prompt.indexOf("\"allowed_materials\"");
  const referenceIndex = prompt.indexOf("\"reference_only\"");

  assert.equal(taskBrief.promptContractVersion, "tr_prompt_contract_v1");
  assert.equal(taskBrief.schemaVersion, "tr_prompt_contract_v1.first_draft");
  assert.equal(taskBrief.locked_contract.audienceMode, "student_oral");
  assert.ok(lockedIndex >= 0 && lockedIndex < materialsIndex);
  assert.ok(materialsIndex >= 0 && materialsIndex < referenceIndex);
  assert.equal(result.routeMeta.promptStats.promptContractVersion, "tr_prompt_contract_v1");
  assert.equal(result.routeMeta.promptStats.lockedContract.audienceMode, "student_oral");
  assert.equal(result.routeMeta.promptStats.filteredTemplateSnapshotUsed, true);
  assert.equal(result.routeMeta.promptStats.referenceOnlyPresent, true);
});

test("task_332 student_oral repair 不回读未过滤家长群模板，并在受众切换时拦截", async () => {
  const { router, calls } = createRouterWithCapture({
    modelOutput: {
      title: "{交通安全提醒}",
      body: "各位家长，请家长继续看护孩子放学路上安全。",
      sections: []
    }
  });
  const payload = buildPayload({
    node: "repair",
    audienceMode: "student_announcement",
    deliveryMode: "oral_only",
    rawPromptLine: "写作口吻：各位家长，班主任发家长群。"
  });

  const result = await router.runNodeDetailed({
    nodeId: "tr.repair",
    payload
  });
  const prompt = calls[0].messages[1].content;
  const promptPayload = JSON.parse(prompt.slice(prompt.lastIndexOf("\nnode=tr.repair\n") + "\nnode=tr.repair\n".length));

  assert.equal(promptPayload.schemaVersion, "tr_prompt_contract_v1.repair");
  assert.equal(promptPayload.locked_contract.audienceMode, "student_oral");
  assert.equal(promptPayload.repair_scope.scopeRule, "只补 repairTargetIssues 和 requiredPointsToRestore，不重新套用未过滤模板。");
  assert.equal(promptPayload.allowed_materials.filteredTemplateSnapshot.source, "pack_authoring_prompt.filtered_for_execution");
  assert.doesNotMatch(prompt, /pack_authoring_prompt\.selectedTemplate\.promptLines/);
  assert.doesNotMatch(prompt, /班主任发家长群/);
  assert.equal(result.modelOutput, null);
  assert.equal(result.routeMeta.failureClass, "audience_switch_after_repair");
  assert.equal(result.routeMeta.promptStats.audienceSwitchGuard.triggered, true);
  assert.deepEqual(result.routeMeta.promptStats.audienceSwitchGuard.forbiddenHits, ["各位家长", "请家长"]);
});

test("task_332 parent_group repair 保留家长群口吻且不触发 student_oral 禁语", async () => {
  const { router } = createRouterWithCapture({
    modelOutput: {
      title: "{交通安全提醒}",
      body: "各位家长，放学路上请提醒孩子走斑马线。",
      sections: []
    }
  });
  const result = await router.runNodeDetailed({
    nodeId: "tr.repair",
    payload: buildPayload({
      node: "repair",
      audienceMode: "parent_group",
      deliveryMode: "parent_group_sync",
      salutation: "各位家长",
      audienceLabel: "二年级家长群",
      rawPromptLine: "写作口吻：各位家长，班主任发家长群。"
    })
  });

  assert.ok(result.modelOutput);
  assert.equal(result.routeMeta.failureClass, null);
  assert.equal(result.routeMeta.promptStats.lockedContract.audienceMode, "parent_group");
  assert.equal(result.routeMeta.promptStats.audienceSwitchGuard.triggered, false);
});
