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
      callerId: "task_347_test",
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
        decisionLayer: "task_347_test"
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
  assert.ok(compiledContext.compiledGenerationTaskPlan, "编译阶段应生成 dismissal_1m 结构化任务书");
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

function buildCheckRequest(handoffRecord, submittedDraft, draftId) {
  return buildDraftCheckRequestFromHandoff({
    handoffRecord,
    submittedDraft,
    draftId,
    draftProducer: "test"
  });
}

test("task_347 compiledGenerationTaskPlan 包含 actionPointFusionPlan，动作点材料具备可表达字段", () => {
  const compiledContext = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task347_compiled_plan_001"
  }));
  const plan = compiledContext.compiledGenerationTaskPlan;

  assert.equal(plan.actionPointFusionPlan.fusionMode, "scene_narrative");
  assert.equal(plan.actionPointFusionPlan.renderingGoal, "turn_required_points_into_natural_teacher_talk");
  assert.equal(plan.actionPointFusionPlan.coveragePolicy.mustCoverCoreMeanings, true);
  assert.equal(plan.actionPointFusionPlan.coveragePolicy.mayMergeAdjacentPoints, true);

  assert.ok(plan.selectedActionPoints.length > 0);
  const firstActionPoint = plan.selectedActionPoints[0];
  assert.ok(firstActionPoint.coreMeaning);
  assert.ok(firstActionPoint.canonicalExpression);
  assert.ok(firstActionPoint.sceneRole);
  assert.ok(Array.isArray(firstActionPoint.sceneFit));
  assert.ok(firstActionPoint.oralRenderingHint);
});

test("task_347 first_draft task brief 可见 fusion plan，TR 不写死 School 具体句子", async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task347_prompt_001" }),
    "task347_managed_prompt_001"
  );

  let promptText = "";
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages }) {
        promptText = messages[1].content;
        const modelOutput = {
          title: "{交通安全提醒}",
          body: "同学们，走到路口别急，先停下来看清车，再从斑马线上过去。到了接送点按约定路线走，经过车边离远一点，平平安安回家。",
          sections: []
        };
        return {
          modelOutput,
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 60,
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
  const taskBrief = extractTaskBriefFromPrompt(promptText);

  assert.equal(taskBrief.compiled_generation_task.actionPointFusionPlan.fusionMode, "scene_narrative");
  assert.ok(taskBrief.compiled_generation_task.selectedActionPoints.every((item) => item.coreMeaning && item.sceneRole));
  assert.match(promptText, /不要逐条搬运标准动作句/);
  assert.match(promptText, /先建立当前场景，再把动作点融合成自然话语/);
  assert.equal(result.routeMeta.promptStats.actionPointFusionPlanUsed, true);

  const trSource = fs.readFileSync(path.join(projectRoot, "modules/tr/llm-node-router.js"), "utf8");
  assert.doesNotMatch(trSource, /同学们，走到路口别着急|如果放学路上经过水边、低洼处或人多的路口/);
});

test("task_347 机械 canonical expression 拼接、规则压缩句、隐性家长口吻与场景错配应被标记", async () => {
  const { handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task347_semantic_flags_001" }),
    "task347_managed_semantic_flags_001"
  );

  const mechanicalDraft = {
    title: "{交通安全提醒}",
    body: "过马路走斑马线，不抢行不横穿。按约定接送点和路线走。上下学路上不追跑打闹。",
    sections: []
  };
  const mechanicalCheck = runDraftCheck({
    request: buildCheckRequest(handoffRecord, mechanicalDraft, "task347_mechanical_001"),
    handoffRecord
  });
  assert.ok(mechanicalCheck.issues.some((item) => item.issueType === "mechanicalCanonicalCopyDetected"));

  const compressionDraft = {
    title: "{交通安全提醒}",
    body: "同学们，过街先看清，走斑马线，别抢行别横穿。",
    sections: []
  };
  const compressionCheck = runDraftCheck({
    request: buildCheckRequest(handoffRecord, compressionDraft, "task347_compression_001"),
    handoffRecord
  });
  assert.ok(compressionCheck.issues.some((item) => item.issueType === "ruleCompressionSentenceDetected"));

  const studentParentDriftDraft = {
    title: "{交通安全提醒}",
    body: "同学们，走到路口先停一停，看清再过。家长也要多提醒孩子，回家后再问一句。",
    sections: []
  };
  const studentParentDriftCheck = runDraftCheck({
    request: buildCheckRequest(handoffRecord, studentParentDriftDraft, "task347_parent_drift_001"),
    handoffRecord
  });
  assert.ok(studentParentDriftCheck.issues.some((item) => item.issueType === "studentOralImplicitParentFacingDetected"));

  const weatherMismatchDraft = {
    title: "{交通安全提醒}",
    body: "同学们，放学前提醒一句：回家后在家注意用电和防雷。",
    sections: []
  };
  const weatherMismatchCheck = runDraftCheck({
    request: buildCheckRequest(handoffRecord, weatherMismatchDraft, "task347_weather_mismatch_001"),
    handoffRecord
  });
  assert.ok(weatherMismatchCheck.issues.some((item) => item.issueType === "weatherActionSceneMismatchDetected"));

  const localityMismatchDraft = {
    title: "{交通安全提醒}",
    body: "同学们，在临水区域这些放学常走位置更要慢一点，不追跑、不扎堆。",
    sections: []
  };
  const localityMismatchCheck = runDraftCheck({
    request: buildCheckRequest(handoffRecord, localityMismatchDraft, "task347_locality_mismatch_001"),
    handoffRecord
  });
  assert.ok(localityMismatchCheck.issues.some((item) => item.issueType === "localityGuidanceOralizationMissing"));
});

test("task_347 finisher 模板化补写与标题花括号丢失会被标记，parent_group 正常家长同步不受影响", async () => {
  const studentPrepared = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task347_finisher_flags_001" }),
    "task347_managed_finisher_flags_001"
  );
  const studentDraft = {
    title: "交通安全提醒",
    body: "同学们，走到路口先停一停、看清再过街。把这几步记住，平平安安回家。",
    sections: []
  };
  const studentCheck = runDraftCheck({
    request: buildCheckRequest(studentPrepared.handoffRecord, studentDraft, "task347_finisher_detect_001"),
    handoffRecord: studentPrepared.handoffRecord
  });
  assert.ok(studentCheck.issues.some((item) => item.issueType === "finisherTemplateAppendDetected"));
  assert.ok(studentCheck.issues.some((item) => item.issueType === "titleBraceLostAfterFinisher"));

  const parentPrepared = await prepareHandoffFromCompiledInput(
    buildStructuredInput({
      requestId: "task347_parent_ok_001",
      targetAudience: "parent",
      appellation: "各位家长",
      channelPreference: "parent_group",
      scene: "放学前给家长群同步一条交通安全提醒，重点是路口、斑马线和接送点秩序。"
    }),
    "task347_managed_parent_ok_001"
  );
  const parentDraft = {
    title: "{交通安全提醒}",
    body: "各位家长，放学前请继续提醒孩子：路口先停一停、看清再过街，到接送点按约定路线走，校门口别追跑扎堆。",
    sections: []
  };
  const parentCheck = runDraftCheck({
    request: buildCheckRequest(parentPrepared.handoffRecord, parentDraft, "task347_parent_ok_check_001"),
    handoffRecord: parentPrepared.handoffRecord
  });
  assert.ok(!parentCheck.issues.some((item) => item.issueType === "studentOralImplicitParentFacingDetected"));
});

test("task_347 repair 继续局部修补，不把自然表达整段改回动作清单", async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task347_repair_001" }),
    "task347_managed_repair_001"
  );
  const partialNaturalDraft = {
    title: "{交通安全提醒}",
    body: "同学们，走到路口别急，先停下来看看车，绿灯亮了再从斑马线上过去。最后平安回家。",
    sections: []
  };
  const check = runDraftCheck({
    request: buildCheckRequest(handoffRecord, partialNaturalDraft, "task347_repair_partial_001"),
    handoffRecord
  });
  assert.equal(check.status, "fail");
  assert.ok(check.repairInstruction);
  assert.equal(check.repairInstruction.repairExpressionPolicy.preserveNaturalExpression, true);
  assert.equal(check.repairInstruction.repairExpressionPolicy.avoidMechanicalChecklist, true);

  let repairPrompt = "";
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages }) {
        repairPrompt = messages[1].content;
        const modelOutput = {
          title: partialNaturalDraft.title,
          body: `${partialNaturalDraft.body} 到了接送点按约定路线走，经过车边离远一点，别追跑扎堆。`,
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

  assert.match(repairPrompt, /只补 repairTargetIssues 和 requiredPointsToRestore/);
  assert.match(repairPrompt, /保留原稿已有自然表达/);
  assert.match(repairPrompt, /不把正文改回机械清单/);
  assert.ok(repairResult.routeMeta.promptStats.repairExpressionPolicy);
});
