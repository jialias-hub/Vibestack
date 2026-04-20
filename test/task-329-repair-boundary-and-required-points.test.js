"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
const { buildRepairInstruction } = require("../modules/tr/repair-instruction-builder");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { buildRepairSkipDiagnostic } = require("../modules/tr/orchestrator");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");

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

function createNextId() {
  let index = 0;
  return (prefix) => `${prefix}_${++index}`;
}

function createFetchStub(capturedRequests) {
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
                content: JSON.stringify({
                  title: "{修补稿}",
                  body: "这是按锁定边界完成的测试修补稿。",
                  sections: []
                })
              }
            }
          ]
        };
      }
    };
  };
}

function buildRepairPayload({
  packKind = "dismissal_1m",
  theme = "anti_drowning",
  audienceMode = "parent_group",
  deliveryMode = "parent_group_sync",
  salutation = "各位家长",
  audienceLabel = "小学二年级家长群",
  wordLimit = 200,
  requiredPoints,
  issues,
  repairStrategies,
  currentDraft = { title: "{安全提醒}", body: "请继续注意安全。" }
}) {
  const executionTier = packKind === "holiday_30m" ? "long" : (packKind === "weekly_5m" ? "medium" : "short");
  const repairStage = executionTier === "long"
    ? { stageId: "failed_point_patch", mode: "repair_patch_long", timeoutMs: 7800, maxTokens: 760 }
    : { stageId: "failed_point_patch", mode: "repair_patch", timeoutMs: 4500, maxTokens: 520 };
  const handoff = {
    request_meta: {
      requestId: `req_329_${packKind}_${theme}_${audienceMode}`,
      sessionId: `sess_329_${packKind}_${theme}_${audienceMode}`,
      traceId: `trace_329_${packKind}_${theme}_${audienceMode}`,
      draftId: `draft_329_${packKind}_${theme}_${audienceMode}`,
      handoffId: `handoff_329_${packKind}_${theme}_${audienceMode}`
    },
    locked_core: {
      requiredPoints,
      fixedFacts: [],
      prohibitedClaims: [],
      immutableSegments: [],
      renderFrame: {
        sectionKinds: ["body"],
        ruleRuntimeMeta: {
          packRuntime: {
            packKind
          }
        }
      }
    },
    context_brief: {
      packKindDecision: {
        resolvedPackKind: packKind
      },
      audience: {
        audienceMode,
        audienceLabel,
        salutation,
        gradeLabel: "小学二年级"
      },
      voice: {
        audienceMode,
        targetWordLimit: wordLimit,
        parentGroupToneGoal: audienceMode === "parent_group" ? "像老师在家长群同步提醒" : null
      },
      topic: {
        primaryTheme: theme
      },
      sceneBundle: {
        runtimeThemeId: theme,
        themeId: theme,
        audienceMode,
        deliveryMode,
        packKind,
        sceneFocus: {
          primaryRiskScene: theme === "anti_drowning" ? "临水风险" : "当前主场景"
        }
      }
    },
    expression_preferences: {
      targetWordLimit: wordLimit,
      wordLimit,
      packExpressionContract: {
        packKind,
        targetAudience: audienceLabel
      },
      runtimeExecutionPlan: {
        executionTier,
        nodeExecutionPlans: {
          repair: {
            executionTier,
            strategy: "focused_patch",
            stages: [repairStage]
          }
        }
      }
    },
    pack_authoring_prompt: {
      packKind,
      selectedTemplate: {
        templateId: `${packKind}_repair_template`,
        promptLines: [
          audienceMode === "student_oral" ? "请修成课堂口头提醒。" : "请修成家长群可直接发送的提醒。"
        ]
      },
      resolvedContextSlots: {
        appellation: salutation,
        audienceLabel,
        scene: "当前请求场景",
        currentDate: "2026-04-18",
        contentLength: wordLimit
      },
      outputFormatRules: {
        titleRequired: true,
        bodyRequired: true
      },
      repairStrategies
    },
    submitted_draft: currentDraft,
    dynamic_checked_facts: {}
  };
  const draftCheckRequest = {
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: handoff.request_meta.draftId
    }
  };

  return {
    ...handoff,
    repair_instruction: buildRepairInstruction({
      draftCheckRequest,
      issues,
      handoffRecord: { handoff },
      nextId: createNextId()
    })
  };
}

test("task_329 repair 应锁住防溺水主题，并把 requiredPointsToRestore 的点位和摘要带入 prompt", async () => {
  await withEnv({
    TR_REPAIR_MODEL_PROVIDER: "openai-compatible",
    TR_REPAIR_MODEL_API_URL: CHARACTER_CHAT_URL,
    TR_REPAIR_MODEL_NAME: CHARACTER_MODEL,
    TR_REPAIR_MODEL_API_KEY: "repair-character-key",
    TR_REPAIR_MODEL_AUTH_MODE: "bearer"
  }, async () => {
    clearPackRegistryCache();
    const packBundle = getPackRegistry(projectRoot).getActivePack();
    const capturedRequests = [];
    const router = createLlmNodeRouter({
      packBundle,
      transportClient: new AssistantLlmClient({}, createFetchStub(capturedRequests))
    });
    const payload = buildRepairPayload({
      theme: "anti_drowning",
      requiredPoints: [
        {
          pointId: "anti_drowning.no_private_water",
          compressedText: "不私自到河塘、水库、池塘边玩水。"
        },
        {
          pointId: "anti_drowning.seek_help_first",
          compressedText: "有人落水先呼救找大人，不盲目下水施救。"
        }
      ],
      issues: [
        {
          issueId: "issue_missing_1",
          issueType: "missing_required_point",
          linkedPointId: "anti_drowning.no_private_water",
          summary: "缺少不私自下水边界。",
          targetPath: "submitted_draft.body"
        }
      ],
      repairStrategies: {
        repairPriority: ["先补必含点", "再收紧主题"],
        keepStable: ["single_theme", "single_primary_scene", "audience_mode"],
        themeBoundaryGuardrails: [
          "repair 只能围绕 lockedTheme 补缺口，不得新增 lockedTheme 之外的安全主题。",
          "如果原稿已有主题外动作，只删除或压缩，不继续扩写。"
        ],
        audienceModeGuardrails: {
          parent_group: {
            requiredTone: "老师发给家长群的自然提醒",
            repairHint: "修补时保留家长群同步口吻。",
            forbiddenPhrases: ["同学们", "课堂口头提醒"]
          }
        },
        requiredPointRepairPolicy: {
          onlyRestoreListedPoints: true,
          mustUsePointSummaries: true,
          doNotRewriteUnrelatedSections: true,
          targetPointCoverage: "requiredPointsToRestore"
        },
        fallbackInstructions: ["不要把防溺水修成交通安全。"]
      }
    });

    const result = await router.runNodeDetailed({
      nodeId: "tr.repair",
      payload
    });
    const repairPromptText = JSON.stringify(capturedRequests[0].body.messages);

    assert.equal(result.routeMeta.promptStats.lockedTheme, "anti_drowning");
    assert.equal(result.routeMeta.promptStats.forbiddenThemeSwitch, true);
    assert.deepEqual(result.routeMeta.promptStats.requiredPointsToRestore, ["anti_drowning.no_private_water"]);
    assert.equal(result.routeMeta.promptStats.requiredPointRepairPolicy.onlyRestoreListedPoints, true);
    assert.ok(result.routeMeta.promptStats.themeBoundaryGuardrails.length >= 1);
    assert.match(repairPromptText, /当前锁定主主题：anti_drowning/);
    assert.match(repairPromptText, /当前主题外内容禁止补入/);
    assert.match(repairPromptText, /anti_drowning\.no_private_water=不私自到河塘、水库、池塘边玩水/);
    assert.match(repairPromptText, /只补 requiredPointsToRestore 点名的缺口/);
    assert.doesNotMatch(repairPromptText, /当前锁定主主题：traffic_safety/);
  });
});

test("task_329 repair 应按受众边界输出禁语诊断，student_oral 与 parent_group 不互相改写", async () => {
  await withEnv({
    TR_REPAIR_MODEL_PROVIDER: "openai-compatible",
    TR_REPAIR_MODEL_API_URL: CHARACTER_CHAT_URL,
    TR_REPAIR_MODEL_NAME: CHARACTER_MODEL,
    TR_REPAIR_MODEL_API_KEY: "repair-character-key",
    TR_REPAIR_MODEL_AUTH_MODE: "bearer"
  }, async () => {
    clearPackRegistryCache();
    const packBundle = getPackRegistry(projectRoot).getActivePack();
    const capturedRequests = [];
    const router = createLlmNodeRouter({
      packBundle,
      transportClient: new AssistantLlmClient({}, createFetchStub(capturedRequests))
    });
    const baseRequiredPoints = [
      {
        pointId: "traffic_safety.road_crossing_boundary",
        compressedText: "过街先停一停、看清再走。"
      }
    ];
    const baseIssues = [
      {
        issueId: "issue_missing_1",
        issueType: "missing_required_point",
        linkedPointId: "traffic_safety.road_crossing_boundary",
        summary: "缺少过街动作边界。",
        targetPath: "submitted_draft.body"
      }
    ];

    const studentPayload = buildRepairPayload({
      theme: "traffic_safety",
      audienceMode: "student_announcement",
      deliveryMode: "oral_only",
      salutation: "同学们",
      audienceLabel: "小学二年级学生口头提醒",
      requiredPoints: baseRequiredPoints,
      issues: baseIssues,
      repairStrategies: {
        repairPriority: ["先补必含点"],
        keepStable: ["single_theme", "audience_mode"],
        audienceModeGuardrails: {
          student_announcement: {
            requiredTone: "老师直接对学生口头提醒",
            repairHint: "修补时用学生可执行短句，不补家长群发布口径。",
            forbiddenPhrases: ["各位家长", "家长群", "请家长", "家长看护"]
          }
        },
        requiredPointRepairPolicy: {
          onlyRestoreListedPoints: true,
          mustUsePointSummaries: true,
          doNotRewriteUnrelatedSections: true,
          targetPointCoverage: "requiredPointsToRestore"
        }
      },
      currentDraft: {
        title: "{交通安全提醒}",
        body: "同学们，放学路上注意安全。"
      }
    });
    const parentPayload = buildRepairPayload({
      theme: "traffic_safety",
      audienceMode: "parent_group",
      deliveryMode: "parent_group_sync",
      salutation: "各位家长",
      audienceLabel: "小学二年级家长群",
      requiredPoints: baseRequiredPoints,
      issues: baseIssues,
      repairStrategies: {
        repairPriority: ["先补必含点"],
        keepStable: ["single_theme", "audience_mode"],
        audienceModeGuardrails: {
          parent_group: {
            requiredTone: "老师发给家长群的自然提醒",
            repairHint: "修补时保留家长群同步口吻，不改成课堂宣讲稿。",
            forbiddenPhrases: ["同学们", "课堂口头提醒", "请同学们"]
          }
        },
        requiredPointRepairPolicy: {
          onlyRestoreListedPoints: true,
          mustUsePointSummaries: true,
          doNotRewriteUnrelatedSections: true,
          targetPointCoverage: "requiredPointsToRestore"
        }
      }
    });

    const studentResult = await router.runNodeDetailed({ nodeId: "tr.repair", payload: studentPayload });
    const parentResult = await router.runNodeDetailed({ nodeId: "tr.repair", payload: parentPayload });
    const studentPromptText = JSON.stringify(capturedRequests[0].body.messages);
    const parentPromptText = JSON.stringify(capturedRequests[1].body.messages);

    assert.equal(studentResult.routeMeta.promptStats.lockedAudienceMode, "student_announcement");
    assert.equal(studentResult.routeMeta.promptStats.audienceBoundaryMode, "student_announcement");
    assert.deepEqual(studentResult.routeMeta.promptStats.audienceForbiddenPhrases, ["各位家长", "家长群", "请家长", "家长看护"]);
    assert.match(studentPromptText, /受众禁语：当前 Pack 已提供 4 条禁语/);
    assert.doesNotMatch(studentPromptText, /各位家长|家长群|请家长|家长看护/);
    assert.equal(studentResult.routeMeta.promptStats.parentToneGoalIncluded, false);
    assert.doesNotMatch(studentPromptText, /家长群口吻目标：/);

    assert.equal(parentResult.routeMeta.promptStats.lockedAudienceMode, "parent_group");
    assert.equal(parentResult.routeMeta.promptStats.audienceBoundaryMode, "parent_group");
    assert.deepEqual(parentResult.routeMeta.promptStats.audienceForbiddenPhrases, ["同学们", "课堂口头提醒", "请同学们"]);
    assert.match(parentPromptText, /受众禁语：当前 Pack 已提供 3 条禁语/);
  });
});

test("task_329 holiday_30m 未执行 repair 时应给出明确跳过诊断", () => {
  const diagnostic = buildRepairSkipDiagnostic({
    enableRepair: true,
    repairRoundCount: 0,
    repairStopReason: "unrepairable_policy_violation",
    checkResult: {
      status: "fail",
      repairInstruction: { request_meta: { repairRound: 1 } },
      issues: [
        { issueType: "missing_required_point" },
        { issueType: "prohibited_claim" },
        { issueType: "pack_structure_missing" }
      ]
    }
  });

  assert.equal(diagnostic.repairAttempted, false);
  assert.equal(diagnostic.repairInstructionPresent, true);
  assert.equal(diagnostic.skipReason, "unrepairable_policy_violation");
  assert.deepEqual(diagnostic.blockingIssueTypes, ["prohibited_claim"]);
  assert.deepEqual(diagnostic.firstDraftIssueTypes, [
    "missing_required_point",
    "pack_structure_missing",
    "prohibited_claim"
  ]);
});
