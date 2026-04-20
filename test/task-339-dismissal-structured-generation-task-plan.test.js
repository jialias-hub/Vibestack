"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");
const {
  compileSchoolRequestContext
} = require("../packs/school-safety/request-compiler");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");

function buildStructuredInput({
  requestId,
  scene,
  tagCount = 3,
  contentLenth = 200,
  grade = "小学二年级",
  gradeDetail = "grade_2",
  schoolStage = "primary",
  targetAudience = "parent",
  appellation = "各位家长",
  currentTimeTag = "school_day"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    schoolContext: {
      role: "teacher",
      schoolStage,
      gradeDetail,
      targetAudience,
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-04-18T16:20:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag
    },
    operatorPreferences: {
      channelPreference: targetAudience === "student" ? "student_oral" : "parent_group",
      tonePreference: "warm",
      lengthPreference: "medium",
      mustAvoid: [],
      preferredThemes: []
    },
    packInput: {
      school: {
        datetime: "2026年04月18日",
        prv: "浙江省",
        city: "杭州市",
        grade,
        scene,
        appellation,
        tagCount,
        contentLenth
      }
    }
  };
}

function createSuccessRouteMeta(contentLength = 48) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs: 36,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null
  };
}

function createRouterWithCapture(modelOutput = { title: "{交通安全提醒}", body: "同学们，放学前把动作记牢。", sections: [] }) {
  const calls = [];
  const router = createLlmNodeRouter({
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        calls.push({ messages, config });
        return {
          modelOutput,
          routeMeta: createSuccessRouteMeta(JSON.stringify(modelOutput || {}).length)
        };
      }
    }
  });
  return { router, calls };
}

function extractTaskBrief(userPrompt) {
  const marker = "生成任务书：\n";
  const index = String(userPrompt || "").lastIndexOf(marker);
  assert.ok(index >= 0, "首稿 prompt 应包含生成任务书");
  return JSON.parse(userPrompt.slice(index + marker.length));
}

function buildFirstDraftPayloadFromContext(compiledContext, {
  audienceMode = "student_oral",
  oldPromptLine = "旧自然语言硬要求：tagCount=3 表示 3 个动作点，由模型自己决定动作点。",
  styleGoal = "老师直接对学生做短句口头提醒。"
} = {}) {
  return {
    request_meta: {
      requestId: "req_task_339",
      sessionId: "sess_task_339",
      traceId: "trace_task_339"
    },
    locked_core: {
      requiredPoints: [
        {
          pointId: "traffic_safety.road_crossing_boundary",
          compressedText: "过路口先停一停、看清再走。"
        }
      ],
      immutableSegments: [],
      fixedFacts: [],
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
        audienceLabel: audienceMode === "student_oral" ? "小学二年级学生口头提醒" : "小学二年级家长群",
        salutation: compiledContext.compiledGenerationTaskPlan?.appellation || null,
        gradeLabel: "小学二年级",
        gradeWritingCue: "低年级短句，动作要具体。"
      },
      topic: {
        primaryTheme: compiledContext.sceneBundle?.themeId || "traffic_safety",
        primaryThemeLabel: "交通安全提醒",
        requestedActionPointCount: compiledContext.generationPlan?.requestedActionPointCount || 3
      },
      sceneBundle: compiledContext.sceneBundle,
      compiledGenerationTaskPlan: compiledContext.compiledGenerationTaskPlan,
      voice: {
        audienceMode,
        audienceFacingLabel: audienceMode === "student_oral" ? "小学二年级学生口头提醒" : "小学二年级家长群",
        targetWordLimit: compiledContext.generationPlan?.effectiveContentLength || 200
      }
    },
    expression_preferences: {
      targetWordLimit: compiledContext.generationPlan?.effectiveContentLength || 200,
      wordLimit: compiledContext.generationPlan?.effectiveContentLength || 200,
      packExpressionContract: {
        packKind: "dismissal_1m",
        audienceMode,
        targetAudience: audienceMode === "student_oral" ? "给同学们口头提醒" : "给家长群同步",
        voice: {
          styleGoal
        },
        positiveExamples: [
          audienceMode === "student_oral"
            ? "同学们，放学路上先停一停、看一看。"
            : "各位家长，请提醒孩子按约定路线走。"
        ]
      },
      contractRuntimeSnapshot: {
        sceneBundle: compiledContext.sceneBundle,
        compiledGenerationTaskPlan: compiledContext.compiledGenerationTaskPlan
      },
      runtimeExecutionPlan: {
        executionTier: "short",
        generationPlan: compiledContext.generationPlan,
        compiledGenerationTaskPlan: compiledContext.compiledGenerationTaskPlan,
        nodeExecutionPlans: {
          firstDraft: {
            executionTier: "short",
            strategy: "single_pass",
            fallbackMode: "retry_compact",
            stages: [
              {
                stageId: "compose_direct",
                mode: "short_direct",
                timeoutMs: 4200,
                maxTokens: 360
              }
            ]
          }
        }
      }
    },
    pack_authoring_prompt: {
      packKind: "dismissal_1m",
      selectedTemplate: {
        templateId: "task_339_old_template",
        promptLines: [
          oldPromptLine,
          "旧自然语言硬要求：默认带家长群总纲。",
          "输出格式：字段仅限title/body/sections"
        ]
      },
      resolvedContextSlots: {
        appellation: compiledContext.compiledGenerationTaskPlan?.appellation || null,
        grade: "小学二年级",
        scene: "放学时段",
        currentDate: "2026-04-18",
        contentLength: compiledContext.generationPlan?.effectiveContentLength || 200
      },
      outputFormatRules: {
        titleRequired: true,
        bodyRequired: true,
        allowedFields: ["title", "body", "sections", "metadata"]
      }
    },
    dynamic_checked_facts: {}
  };
}

test("task_339 dismissal_1m 应编出结构化生成任务书，并在编译阶段解释 tagCount", () => {
  const compiledArtifacts = compileSchoolPackRequestArtifacts();
  const context = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task339_compile_parent_001",
    scene: "雷雨天气下的放学前家长群交通提醒"
  }), {
    compiledRequestArtifacts: compiledArtifacts
  });

  const taskPlan = context.compiledGenerationTaskPlan;
  assert.ok(taskPlan);
  assert.equal(taskPlan.schemaVersion, "school_safety_compiled_generation_task_v1");
  assert.equal(taskPlan.lockedPackKind, "dismissal_1m");
  assert.equal(taskPlan.lockedTheme, "traffic_safety");
  assert.equal(taskPlan.lockedAudienceMode, "parent_group");
  assert.equal(taskPlan.outputContract.tagCountSemanticMeaning, "action_point_count");
  assert.equal(taskPlan.actionPointCount, 3);
  assert.equal(taskPlan.selectedActionPoints.length, 3);
  assert.ok(taskPlan.selectedActionPoints.every((item) => item.source === "compiledActionPointExpressionCatalog"));
  assert.ok(Array.isArray(taskPlan.actionPointSource));
  assert.ok(taskPlan.actionPointSource.includes("compiledActionPointExpressionCatalog"));
  assert.ok(taskPlan.weatherActionPoints.length >= 1);
  assert.ok(taskPlan.localityActionPoints.length >= 1);
  assert.equal(taskPlan.appellation, "各位家长");
  assert.match(taskPlan.speakingContext, /家长群/);
});

test("task_339 student_oral 任务书不含家长群默认材料，而是正向编译学生口头提醒", () => {
  const context = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task339_compile_student_001",
    scene: "放学前学生交通提醒",
    targetAudience: "student",
    appellation: "同学们"
  }));

  const taskPlan = context.compiledGenerationTaskPlan;
  assert.ok(taskPlan);
  assert.equal(taskPlan.lockedAudienceMode, "student_oral");
  assert.equal(taskPlan.appellation, "同学们");
  assert.match(taskPlan.speakingContext, /当面/);
  const serializedPlan = JSON.stringify(taskPlan);
  assert.doesNotMatch(serializedPlan, /各位家长/);
  assert.doesNotMatch(serializedPlan, /家长群/);
  assert.doesNotMatch(serializedPlan, /请家长/);
});

test("task_339 TR first_draft 应优先消费结构化任务书，不再把 dismissal_1m 旧自然语言硬要求当主驱动", async () => {
  const compiledContext = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task339_prompt_001",
    scene: "雷雨天气下的放学前学生交通提醒",
    targetAudience: "student",
    appellation: "同学们"
  }));
  const payload = buildFirstDraftPayloadFromContext(compiledContext, {
    audienceMode: "student_oral"
  });
  const { router, calls } = createRouterWithCapture();

  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload
  });

  assert.equal(calls.length, 1);
  const prompt = calls[0].messages.map((item) => item.content).join("\n");
  const taskBrief = extractTaskBrief(calls[0].messages[1].content);

  assert.ok(taskBrief.compiled_generation_task);
  assert.equal(taskBrief.compiled_generation_task.lockedAudienceMode, "student_oral");
  assert.equal(taskBrief.compiled_generation_task.selectedActionPoints.length, 3);
  assert.equal(result.routeMeta.promptStats.compiledGenerationTaskPlanUsed, true);
  assert.equal(result.routeMeta.promptStats.selectedActionPointCount, 3);
  assert.ok(result.routeMeta.promptStats.weatherActionPointCount >= 1);
  assert.ok(result.routeMeta.promptStats.localityActionPointCount >= 1);
  assert.ok(Array.isArray(result.routeMeta.promptStats.actionPointSource));
  assert.ok(result.routeMeta.promptStats.actionPointSource.includes("compiledActionPointExpressionCatalog"));
  assert.ok(Array.isArray(result.routeMeta.promptStats.allowedMaterialSources));
  assert.ok(result.routeMeta.promptStats.allowedMaterialSources.includes("compiled_generation_task"));
  assert.equal(result.routeMeta.promptStats.filteredTemplateSnapshotUsed, false);
  assert.match(prompt, /compiled_generation_task/);
  assert.doesNotMatch(prompt, /旧自然语言硬要求：tagCount=3 表示 3 个动作点/);
  assert.doesNotMatch(prompt, /默认带家长群总纲/);
});
