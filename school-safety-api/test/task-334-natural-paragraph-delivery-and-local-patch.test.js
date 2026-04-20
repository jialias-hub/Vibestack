"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const packProfile = require("../packs/school-safety/profiles/school-safety-pack-profile-v1.json");
const { buildRepairInstruction } = require("../modules/tr/repair-instruction-builder");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const {
  shouldApplyProductionFinisher,
  tryApplyProductionFinisher
} = require("../modules/tr/production-finisher");
const {
  getSchoolProductionFinisherPolicy
} = require("../packs/school-safety/request-strategies/production-finisher-policy");

function createNextId() {
  let index = 0;
  return (prefix) => `${prefix}_${++index}`;
}

function createRouterWithCapture(modelOutput) {
  const calls = [];
  const router = createLlmNodeRouter({
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        calls.push({ messages, config });
        return {
          modelOutput,
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 180,
            contentLength: JSON.stringify(modelOutput || {}).length,
            nonEmptyContent: true,
            providerInvoked: true,
            transportInvoked: true,
            failureClass: null,
            mappedFailureClass: null,
            rawFailureClass: null,
            responseStructureSummary: {
              responsePattern: "chat_completions"
            }
          }
        };
      }
    }
  });

  return { router, calls };
}

function buildFinisherHandoffRecord({
  audienceMode = "student_oral",
  salutation = "同学们"
} = {}) {
  const finisherBundle = getSchoolProductionFinisherPolicy();
  return {
    handoff: {
      request_meta: {
        scenario: "traffic_safety"
      },
      locked_core: {
        renderFrame: {
          ruleRuntimeMeta: {
            packRuntime: {
              packKind: "dismissal_1m"
            }
          }
        }
      },
      context_brief: {
        audience: {
          audienceMode,
          salutation,
          gradeConsumptionBand: "primary_low"
        },
        voice: {
          audienceMode
        }
      },
      expression_preferences: {
        runtimeExecutionPlan: {
          generationPlan: {
            requestedActionPointCount: 3
          }
        },
        contractRuntimeSnapshot: {
          productionFinisherPolicy: finisherBundle.finisherPoliciesByPackKind.dismissal_1m.scenarios.traffic_safety,
          productionReadinessPolicy: finisherBundle.readinessPoliciesByPackKind.dismissal_1m.scenarios.traffic_safety
        }
      }
    }
  };
}

function buildRepairPayload({
  audienceMode = "student_oral",
  deliveryMode = "oral_only",
  salutation = "同学们",
  body = "同学们，放学路上先看清车辆。\n\n校门口不要追跑、不要抢行。\n\n把安全动作记牢。",
  theme = "traffic_safety"
} = {}) {
  const handoff = {
    request_meta: {
      requestId: `req_334_${audienceMode}`,
      sessionId: `sess_334_${audienceMode}`,
      traceId: `trace_334_${audienceMode}`,
      draftId: `draft_334_${audienceMode}`
    },
    locked_core: {
      requiredPoints: [
        {
          pointId: `${theme}.core_action`,
          compressedText: "补足当前主题的关键动作。"
        }
      ],
      fixedFacts: [],
      prohibitedClaims: [],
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
      audience: {
        audienceMode,
        salutation,
        audienceLabel: audienceMode === "parent_group" ? "二年级家长群" : "二年级学生提醒"
      },
      voice: {
        audienceMode
      },
      topic: {
        primaryTheme: theme
      },
      sceneBundle: {
        runtimeThemeId: theme,
        audienceMode,
        deliveryMode,
        sceneFocus: {
          primaryRiskScene: "放学路口通行"
        }
      }
    },
    expression_preferences: {
      targetWordLimit: 180,
      wordLimit: 180
    },
    pack_authoring_prompt: {
      packKind: "dismissal_1m",
      selectedTemplate: {
        templateId: "dismissal_patch_template",
        promptLines: [
          audienceMode === "parent_group" ? "写作口吻：家长群自然提醒。" : "写作口吻：课堂口头提醒。",
          "输出格式：字段仅限title/body/sections"
        ]
      },
      resolvedContextSlots: {
        appellation: salutation,
        audienceLabel: audienceMode === "parent_group" ? "二年级家长群" : "二年级学生提醒",
        scene: "放学时段",
        currentDate: "2026-04-18",
        contentLength: 180
      },
      outputFormatRules: packProfile.trAuthoringPrompt.outputFormatRules.dismissal_1m,
      repairStrategies: packProfile.trAuthoringPrompt.repairStrategies.dismissal_1m
    },
    submitted_draft: {
      title: "{交通安全提醒}",
      body,
      sections: []
    },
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
      issues: [
        {
          issueId: "issue_missing_1",
          issueType: "missing_required_point",
          linkedPointId: `${theme}.core_action`,
          summary: "缺少关键动作点。",
          targetPath: "submitted_draft.body"
        }
      ],
      handoffRecord: { handoff },
      nextId: createNextId()
    })
  };
}

function extractRepairPromptPayload(content) {
  const marker = "\nnode=tr.repair\n";
  const index = String(content || "").lastIndexOf(marker);
  assert.ok(index >= 0, "repair prompt 应包含结构化 payload");
  return JSON.parse(content.slice(index + marker.length));
}

test("task_334 Pack contract 应定义自然段落交付与局部 patch 边界", () => {
  const dismissalRules = packProfile.trAuthoringPrompt.outputFormatRules.dismissal_1m;
  const weeklyRules = packProfile.trAuthoringPrompt.outputFormatRules.weekly_5m;
  const repairStrategies = packProfile.trAuthoringPrompt.repairStrategies.dismissal_1m;
  const finisherBundle = getSchoolProductionFinisherPolicy();
  const compiledFinisher = finisherBundle.finisherPoliciesByPackKind.dismissal_1m.scenarios.traffic_safety;

  assert.equal(dismissalRules.deliveryShape, "natural_paragraphs");
  assert.equal(dismissalRules.paragraphizationPolicy.allowHardNumbering, false);
  assert.equal(weeklyRules.paragraphizationPolicy.preferNaturalParagraphs, true);
  assert.equal(repairStrategies.repairPatchPolicy.patchScope, "issue_only");
  assert.equal(repairStrategies.repairPatchPolicy.allowFullRewrite, false);
  assert.equal(repairStrategies.finisherPatchPolicy.preserveUnflaggedParagraphs, true);
  assert.equal(compiledFinisher.paragraphizationPolicy.preferNaturalParagraphs, true);
  assert.equal(compiledFinisher.finisherPatchPolicy.allowFullRewrite, false);
});

test("task_334 production finisher 应把 student_oral 单段正文整理成自然段，并保持受众边界", () => {
  const handoffRecord = buildFinisherHandoffRecord({
    audienceMode: "student_oral",
    salutation: "同学们"
  });
  const currentDraft = {
    title: "交通安全提醒",
    body: "放学路上经过路口要先看车，不要着急往前冲。",
    sections: []
  };
  const currentCheck = {
    issues: [
      { issueType: "opening_missing" },
      { issueType: "dismissal_content_too_thin" },
      { issueType: "safety_closure_missing" },
      { issueType: "action_points_underdeveloped" }
    ]
  };

  assert.equal(shouldApplyProductionFinisher({ handoffRecord, currentDraft, currentCheck }), true);

  const result = tryApplyProductionFinisher({
    handoffRecord,
    currentDraft,
    currentCheck
  });

  assert.ok(result);
  assert.match(result.draft.body, /\n\s*\n/);
  assert.doesNotMatch(result.draft.body, /各位家长|请家长|家长群/);
  assert.match(result.draft.body, /同学们/);
  assert.match(result.draft.body, /不要着急往前冲/);
  assert.equal(result.draft.body.split(/\n\s*\n/).filter(Boolean).length >= 2, true);
});

test("task_334 production finisher 只补点名问题并保留未出错段落", () => {
  const handoffRecord = buildFinisherHandoffRecord({
    audienceMode: "parent_group",
    salutation: "各位家长"
  });
  const currentDraft = {
    title: "{交通安全提醒}",
    body: [
      "各位家长，放学前后校门口车多人多，请先提醒孩子看清再走。",
      "也请孩子在校门口不追跑、不抢行，过路口先停一停。"
    ].join("\n\n"),
    sections: []
  };
  const currentCheck = {
    issues: [
      { issueType: "safety_closure_missing" }
    ]
  };

  const result = tryApplyProductionFinisher({
    handoffRecord,
    currentDraft,
    currentCheck
  });

  assert.ok(result);
  assert.ok(result.draft.body.startsWith(currentDraft.body));
  assert.match(result.draft.body, /\n\s*\n/);
  assert.match(result.draft.body, /一起把平安到家守住|回家后也请再问一句/);
});

test("task_334 repair prompt contract 应携带局部 patch 策略与段落快照，且不把 student_oral 改成家长稿", async () => {
  const { router, calls } = createRouterWithCapture({
    title: "{交通安全提醒}",
    body: "同学们，放学路上先看清车辆。\n\n校门口不要追跑、不要抢行。\n\n把安全动作记牢。",
    sections: []
  });
  const payload = buildRepairPayload({
    audienceMode: "student_oral",
    deliveryMode: "oral_only",
    salutation: "同学们"
  });

  const result = await router.runNodeDetailed({
    nodeId: "tr.repair",
    payload
  });
  const prompt = calls[0].messages[1].content;
  const promptPayload = extractRepairPromptPayload(prompt);

  assert.equal(promptPayload.output_contract.deliveryShape, "natural_paragraphs");
  assert.equal(promptPayload.output_contract.paragraphizationPolicy.allowHardNumbering, false);
  assert.equal(promptPayload.repair_scope.repairPatchPolicy.patchScope, "issue_only");
  assert.equal(promptPayload.repair_scope.repairPatchPolicy.allowFullRewrite, false);
  assert.equal(promptPayload.repair_scope.submittedParagraphSnapshot.paragraphCount, 3);
  assert.match(prompt, /未被点名的自然段默认冻结|不得整篇重写/);
  assert.equal(result.routeMeta.promptStats.repairPatchPolicy.allowFullRewrite, false);
  assert.equal(result.routeMeta.promptStats.submittedParagraphCount, 3);
  assert.equal(result.routeMeta.failureClass, null);
  assert.ok(result.modelOutput);
});
