"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { REQUEST_SCHEMA_VERSION_V1 } = require("../modules/tr/contracts");
const {
  prepareSession,
  buildDraftCheckRequestFromHandoff
} = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { clearPackRegistryCache, getPackRegistry } = require("../modules/tr/pack-registry");
const { compileSchoolRequestContext } = require("../packs/school-safety/request-compiler");

const projectRoot = path.resolve(__dirname, "..");

function buildStructuredInput({
  requestId,
  targetAudience = "student",
  appellation = "同学们",
  channelPreference = "student_oral",
  scene = "放学前给同学们口头讲一条交通安全提醒，重点是路口、斑马线、接送点和校门口秩序。"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_2",
      targetAudience,
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      regionPrecision: "city"
    },
    timeContext: {
      requestTime: "2026-04-18T16:20:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day"
    },
    operatorPreferences: {
      channelPreference,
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
        grade: "小学二年级",
        scene,
        appellation,
        tagCount: 3,
        contentLength: 200
      }
    }
  };
}

function createDependencies(overrides = {}) {
  clearPackRegistryCache();
  const packRegistry = getPackRegistry(projectRoot);
  return {
    packRegistry,
    packBundle: packRegistry.getActivePack(),
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null,
    dynamicFactDetector: createDynamicFactDetector(),
    ...overrides
  };
}

function buildManagedRequest(compiledContext, requestId) {
  return {
    schemaVersion: REQUEST_SCHEMA_VERSION_V1,
    requestId,
    caller: {
      callerId: "task_345_test",
      callerType: "service"
    },
    intent: {
      scenario: compiledContext.sceneBundle?.themeId || "traffic_safety",
      goal: "generate_safety_notice",
      urgency: "high"
    },
    audience: {
      primaryGroup: compiledContext.prepareAdmission?.resolvedAudience || "student",
      schoolStage: compiledContext.audience?.schoolStage || "primary",
      gradeDetail: compiledContext.audience?.gradeDetail || "grade_2",
      gradeConsumptionBand: "primary_low",
      audienceDepth: "narrow",
      ageBand: "child"
    },
    region: {
      ...(compiledContext.prepareAdmission?.resolvedRegion || {}),
      countryCode: compiledContext.prepareAdmission?.resolvedRegion?.countryCode || "CN"
    },
    channel: {
      type: compiledContext.audienceMode === "parent_group" ? "parent_group" : "broadcast",
      lengthBudget: "short",
      tone: "warm"
    },
    timeContext: {
      requestTime: "2026-04-18T16:20:00+08:00",
      timeMode: "current_request",
      timezone: "Asia/Shanghai",
      warningTags: [],
      eventWindow: {
        startAt: null,
        endAt: null
      }
    },
    requestContext: {
      campusLocale: "urban",
      selectedPack: compiledContext.selectedPack || "school-safety",
      packKind: compiledContext.packKind,
      riskPriority: compiledContext.riskPriority,
      dynamicSignals: compiledContext.dynamicSignals,
      timeWindow: compiledContext.timeWindow,
      audienceMode: compiledContext.audienceMode,
      deliveryMode: compiledContext.deliveryMode,
      sceneBundle: compiledContext.sceneBundle,
      themeRecommendationPlan: compiledContext.themeRecommendationPlan,
      generationPlan: compiledContext.generationPlan,
      draftCheckContract: compiledContext.draftCheckContract,
      productionFinisherPolicy: compiledContext.productionFinisherPolicy,
      productionReadinessPolicy: compiledContext.productionReadinessPolicy,
      businessPromptTemplateSelection: compiledContext.businessPromptTemplateSelection,
      prepareAdmission: compiledContext.prepareAdmission,
      primaryRecommendation: {
        scenario: compiledContext.sceneBundle?.themeId || "traffic_safety",
        signalType: "compiled_plan_test",
        urgency: "high",
        decisionLayer: "task_345_test"
      }
    },
    preferences: {
      mustAvoid: [],
      preferredStructure: []
    }
  };
}

async function prepareHandoffFromCompiledInput(input, requestId) {
  const compiledContext = compileSchoolRequestContext(input);
  assert.equal(compiledContext.packKind, "dismissal_1m");
  assert.ok(compiledContext.compiledGenerationTaskPlan, "编译阶段应生成结构化任务书");
  const dependencies = createDependencies();
  const prepared = await prepareSession(buildManagedRequest(compiledContext, requestId), dependencies);
  assert.equal(prepared.response.status, "ready");
  const handoffRecord = dependencies.sessionStore.getHandoff(prepared.response.llmHandoffId);
  return { compiledContext, dependencies, handoffRecord };
}

function extractTaskBriefFromPrompt(prompt) {
  const text = String(prompt || "");
  const markerIndex = text.indexOf("生成任务书：");
  assert.notEqual(markerIndex, -1, "prompt 应包含生成任务书");
  const jsonStart = text.indexOf("{", markerIndex);
  assert.notEqual(jsonStart, -1, "生成任务书应包含 JSON");

  let depth = 0;
  let inString = false;
  let escaping = false;
  for (let index = jsonStart; index < text.length; index += 1) {
    const char = text[index];
    if (escaping) {
      escaping = false;
      continue;
    }
    if (char === "\\") {
      escaping = true;
      continue;
    }
    if (char === "\"") {
      inString = !inString;
      continue;
    }
    if (inString) {
      continue;
    }
    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return JSON.parse(text.slice(jsonStart, index + 1));
      }
    }
  }

  assert.fail("生成任务书 JSON 未闭合");
}

function assertLightweightExpressionPlan(plan) {
  const serialized = JSON.stringify(plan);
  assert.ok(serialized.length < 520, "表达计划应保持轻量，不能变成长篇 prompt 仓库");

  const strings = [];
  const visit = (value) => {
    if (typeof value === "string") {
      strings.push(value);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value && typeof value === "object") {
      Object.values(value).forEach(visit);
    }
  };
  visit(plan);
  assert.ok(strings.every((item) => item.length <= 48), "表达计划字段应使用短枚举或短字符串");
}

test("task_345 compiledGenerationTaskPlan 包含轻量 guardrailed creative expression 计划", () => {
  const context = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task345_compile_expression_001"
  }));
  const plan = context.compiledGenerationTaskPlan;

  assert.equal(plan.expressionMode, "guardrailed_creative_oral");
  assert.equal(plan.creativeObjective.qualityBar, "clear_memorable_teacher_talk");
  assert.equal(plan.creativeObjective.tone, "warm_direct");
  assert.equal(plan.creativeObjective.rhythm, "natural_with_light_cadence");
  assert.equal(plan.expressionFreedom.allowPolishing, true);
  assert.equal(plan.expressionFreedom.allowSceneBasedExpansion, true);
  assert.equal(plan.expressionFreedom.avoidMechanicalChecklist, true);
  assert.equal(plan.expressionFreedom.avoidRuleCompressionSentence, true);
  assertLightweightExpressionPlan({
    expressionMode: plan.expressionMode,
    creativeObjective: plan.creativeObjective,
    expressionFreedom: plan.expressionFreedom
  });
});

test("task_345 first_draft task brief 能看到表达计划，且 TR 不写死 School 示例话术", async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task345_prompt_expression_001" }),
    "task345_managed_prompt_expression_001"
  );

  let firstDraftPrompt = "";
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages }) {
        firstDraftPrompt = firstDraftPrompt || messages[1].content;
        const modelOutput = {
          title: "{交通安全提醒}",
          body: "同学们，走到路口别急，先停下来看看车，绿灯亮了再从斑马线上过去，不要图快横穿马路。到了接送点按约定路线走，别在校门口追跑扎堆，平平安安回家。",
          sections: []
        };
        return {
          modelOutput,
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 80,
            contentLength: JSON.stringify(modelOutput).length,
            nonEmptyContent: true,
            providerInvoked: true,
            transportInvoked: true
          }
        };
      }
    }
  });

  const result = await llmNodeRouter.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: handoffRecord.handoff
  });
  const taskBrief = extractTaskBriefFromPrompt(firstDraftPrompt);

  assert.equal(taskBrief.compiled_generation_task.expressionMode, "guardrailed_creative_oral");
  assert.equal(taskBrief.compiled_generation_task.expressionFreedom.avoidMechanicalChecklist, true);
  assert.equal(taskBrief.compiled_generation_task.expressionFreedom.avoidRuleCompressionSentence, true);
  assert.match(firstDraftPrompt, /不要求逐字照抄 action point expression/);
  assert.match(firstDraftPrompt, /避免机械清单化/);
  assert.equal(result.routeMeta.promptStats.guardrailedCreativeExpressionUsed, true);
  assert.equal(result.routeMeta.promptStats.expressionMode, "guardrailed_creative_oral");
  assert.doesNotMatch(firstDraftPrompt, /各位家长|家长群|请家长/);

  const trSource = fs.readFileSync(path.join(projectRoot, "modules/tr/llm-node-router.js"), "utf8");
  assert.doesNotMatch(trSource, /走到路口别着急|绿灯亮了再从斑马线上过去|不要图快横穿马路/);
});

test("task_345 自然渲染动作点可通过核心语义校验，漏核心语义仍会失败", async () => {
  const { handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task345_semantic_check_001" }),
    "task345_managed_semantic_check_001"
  );

  const naturalDraft = {
    title: "{交通安全提醒}",
    body: "同学们，走到路口别急，先停下来看看车，绿灯亮了再从斑马线上过去，不要横穿马路。\n\n到了接送点按约定路线走，不要追跑打闹；经过车边离远一点，平平安安回家。",
    sections: []
  };
  const passCheck = runDraftCheck({
    request: buildDraftCheckRequestFromHandoff({
      handoffRecord,
      submittedDraft: naturalDraft,
      draftId: "task345_natural_pass_draft_001",
      draftProducer: "test"
    }),
    handoffRecord
  });
  assert.ok(
    !passCheck.issues.some((issue) => issue.issueType === "missing_required_point" || issue.issueType === "traffic_action_missing"),
    `自然渲染不应因为未逐字照抄动作点而失败：${JSON.stringify(passCheck.issues)}`
  );

  const missingCoreDraft = {
    title: "{交通安全提醒}",
    body: "同学们，放学路上大家排好队，轻轻松松回家。",
    sections: []
  };
  const failCheck = runDraftCheck({
    request: buildDraftCheckRequestFromHandoff({
      handoffRecord,
      submittedDraft: missingCoreDraft,
      draftId: "task345_natural_fail_draft_001",
      draftProducer: "test"
    }),
    handoffRecord
  });
  assert.equal(failCheck.status, "fail");
  assert.ok(failCheck.issues.some((issue) => issue.issueType === "missing_required_point" || issue.issueType === "traffic_action_missing"));
});

test("task_345 repair 只补问题点，并保留自然表达而不是改回模板化清单", async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task345_repair_expression_001" }),
    "task345_managed_repair_expression_001"
  );
  const partialNaturalDraft = {
    title: "{交通安全提醒}",
    body: "同学们，走到路口别急，先停下来看看车，绿灯亮了再从斑马线上过去，不要图快横穿马路。最后平安回家。",
    sections: []
  };
  const check = runDraftCheck({
    request: buildDraftCheckRequestFromHandoff({
      handoffRecord,
      submittedDraft: partialNaturalDraft,
      draftId: "task345_repair_partial_draft_001",
      draftProducer: "test"
    }),
    handoffRecord
  });
  assert.equal(check.status, "fail");
  assert.ok(check.repairInstruction);
  assert.equal(check.repairInstruction.repairExpressionPolicy.expressionMode, "guardrailed_creative_oral");
  assert.equal(check.repairInstruction.repairExpressionPolicy.preserveNaturalExpression, true);
  assert.equal(check.repairInstruction.repairExpressionPolicy.avoidMechanicalChecklist, true);
  assert.ok(check.repairInstruction.requiredPointsToRestore.length > 0);

  let repairPrompt = "";
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages }) {
        repairPrompt = messages[1].content;
        const modelOutput = {
          title: partialNaturalDraft.title,
          body: `${partialNaturalDraft.body} 到了接送点按约定路线走，不在校门口追跑扎堆。`,
          sections: []
        };
        return {
          modelOutput,
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 90,
            contentLength: JSON.stringify(modelOutput).length,
            nonEmptyContent: true,
            providerInvoked: true,
            transportInvoked: true
          }
        };
      }
    }
  });

  const repairResult = await llmNodeRouter.runNodeDetailed({
    nodeId: "tr.repair",
    payload: {
      ...handoffRecord.handoff,
      submitted_draft: partialNaturalDraft,
      repair_instruction: check.repairInstruction
    }
  });
  assert.match(repairPrompt, /"repairExpressionPolicy"/);
  assert.match(repairPrompt, /"expressionMode":"guardrailed_creative_oral"/);
  assert.match(repairPrompt, /保留原稿已有自然表达/);
  assert.match(repairPrompt, /不把正文改回机械清单/);
  assert.match(repairPrompt, /不得整篇重写|只补点名问题|只补 repairTargetIssues|只补 requiredPointsToRestore/);
  assert.ok(repairResult.routeMeta.promptStats.repairExpressionPolicy);
  assert.doesNotMatch(repairPrompt, /各位家长|家长群|请家长/);
});
