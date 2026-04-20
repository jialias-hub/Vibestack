"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { REQUEST_SCHEMA_VERSION_V1 } = require("../modules/tr/contracts");
const {
  prepareSession,
  buildDraftCheckRequestFromHandoff
} = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { buildRepairInstruction } = require("../modules/tr/repair-instruction-builder");
const { tryApplyProductionFinisher } = require("../modules/tr/production-finisher");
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
      callerId: "task_351_test",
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
        decisionLayer: "task_351_test"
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
  assert.ok(compiledContext.compiledGenerationTaskPlan);
  const dependencies = createDependencies();
  const prepared = await prepareSession(buildManagedRequest(compiledContext, requestId), dependencies);
  assert.equal(prepared.response.status, "ready");
  const handoffRecord = dependencies.sessionStore.getHandoff(prepared.response.llmHandoffId);
  return { compiledContext, dependencies, handoffRecord };
}

function extractTaskBriefFromPrompt(prompt) {
  const text = String(prompt || "");
  const markerIndex = text.indexOf("生成任务书：");
  assert.notEqual(markerIndex, -1);
  const jsonStart = text.indexOf("{", markerIndex);
  assert.notEqual(jsonStart, -1);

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

test("task_351 dismissal_1m 编译结果包含表达槽位 speechSkeleton", () => {
  const compiledContext = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task351_compile_001"
  }));
  const skeleton = compiledContext.compiledGenerationTaskPlan.speechSkeleton;

  assert.equal(skeleton.schemaVersion, "school_safety_speech_skeleton_v1");
  assert.ok(skeleton.addressing);
  assert.ok(skeleton.opening);
  assert.ok(skeleton.riskLeadIn);
  assert.ok(skeleton.actionDelivery);
  assert.ok(skeleton.closing);
  assert.equal(skeleton.opening.mustIncludeScene, true);
  assert.ok(skeleton.opening.mustAvoid.includes("把xx记牢"));
  assert.doesNotMatch(JSON.stringify(skeleton), /过马路走斑马线，不抢行不横穿/);
});

test("task_351 first_draft 以 speechSkeleton 为主骨架，模型可见层不暴露 canonicalExpression", async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task351_prompt_001" }),
    "task351_managed_prompt_001"
  );

  let promptText = "";
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages }) {
        promptText = messages[1].content;
        const modelOutput = {
          title: "{交通安全提醒}",
          body: "同学们，一会儿放学走到路口先别急，停一停、看清楚再从斑马线上过去；到了接送点按约定路线走，路上脚步稳一点，别追跑打闹。",
          sections: []
        };
        return {
          modelOutput,
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 50,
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

  assert.equal(taskBrief.compiled_generation_task.speechSkeleton.schemaVersion, "school_safety_speech_skeleton_v1");
  assert.match(promptText, /speechSkeleton 的槽位顺序/);
  assert.match(promptText, /先称谓，再进入眼前场景，再引出风险/);
  assert.doesNotMatch(promptText, /canonicalExpression/);
  assert.doesNotMatch(promptText, /过马路走斑马线，不抢行不横穿/);
  assert.equal(result.routeMeta.promptStats.speechSkeletonUsed, true);
  assert.equal(result.routeMeta.promptStats.sceneActionFlowUsed, true);
});

test("task_351 templateFillStyleDetected 能识别旧字段填空腔", async () => {
  const { handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task351_template_check_001" }),
    "task351_managed_template_check_001"
  );

  const templateDraft = {
    title: "{交通安全提醒}",
    body: "同学们，放学前把交通安全记牢。过马路走斑马线，不抢行不横穿。按约定接送点和路线走。请大家做到安全回家。",
    sections: []
  };
  const check = runDraftCheck({
    request: buildCheckRequest(handoffRecord, templateDraft, "task351_template_check_001"),
    handoffRecord
  });

  const issueTypes = check.issues.map((item) => item.issueType);
  assert.ok(issueTypes.includes("templateFillStyleDetected"));
  assert.ok(issueTypes.includes("mechanicalCanonicalCopyDetected"));
});

test("task_351 repair 与 finisher 不应把自然正文改回模板填空稿", async () => {
  const prepared = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task351_repair_finisher_001" }),
    "task351_managed_repair_finisher_001"
  );
  const naturalDraft = {
    title: "交通安全提醒",
    body: "同学们，一会儿放学走到路口先别急，停一停、看清楚再从斑马线上过去；到了接送点按约定路线走，路上脚步稳一点，别追跑打闹。",
    sections: []
  };
  const currentCheck = runDraftCheck({
    request: buildCheckRequest(prepared.handoffRecord, naturalDraft, "task351_finisher_check_001"),
    handoffRecord: prepared.handoffRecord
  });

  const templateIssue = {
    issueId: "issue_template_1",
    issueType: "templateFillStyleDetected",
    summary: "起手仍是模板填空腔。",
    targetPath: "submitted_draft.body"
  };
  const repairInstruction = buildRepairInstruction({
    draftCheckRequest: buildCheckRequest(prepared.handoffRecord, naturalDraft, "task351_repair_check_001"),
    issues: [templateIssue],
    handoffRecord: prepared.handoffRecord,
    nextId: (prefix) => `${prefix}_task351`
  });
  assert.equal(repairInstruction.repairActions[0].operation, "rewrite_speech_skeleton_slot");
  assert.match(repairInstruction.repairActions[0].instruction, /只修模板填空腔所在槽位/);
  assert.match(repairInstruction.repairActions[0].instruction, /不要整段重写成规则稿/);

  const finisherResult = tryApplyProductionFinisher({
    handoffRecord: prepared.handoffRecord,
    currentDraft: naturalDraft,
    currentCheck
  });

  assert.ok(finisherResult, "标题格式问题仍应允许 finisher 只修标题");
  assert.equal(finisherResult.draft.title, "{交通安全提醒}");
  assert.equal(finisherResult.draft.body, naturalDraft.body);
  assert.doesNotMatch(finisherResult.draft.body, /把.*记牢|请同步提醒|请大家做到/);
});

test("task_351 parent_group 正常输出不受 speechSkeleton 切换影响", async () => {
  const { compiledContext, dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({
      requestId: "task351_parent_001",
      targetAudience: "parent",
      appellation: "各位家长",
      channelPreference: "parent_group",
      scene: "放学前给家长群发一条交通安全提醒，重点是路口、接送点和校门口秩序。"
    }),
    "task351_managed_parent_001"
  );

  assert.equal(compiledContext.compiledGenerationTaskPlan.lockedAudienceMode, "parent_group");
  assert.equal(compiledContext.compiledGenerationTaskPlan.speechSkeleton.addressing.allowedForms[0], "各位家长");

  let promptText = "";
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages }) {
        promptText = messages[1].content;
        const modelOutput = {
          title: "{交通安全提醒}",
          body: "各位家长，今天放学接孩子时请在约定地点等候，提醒孩子过路口先看清、走斑马线，校门口人多车多时慢一点。",
          sections: []
        };
        return {
          modelOutput,
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 50,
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

  assert.match(promptText, /speechSkeleton/);
  assert.equal(result.routeMeta.promptStats.speechSkeletonUsed, true);
  assert.doesNotMatch(promptText, /同学们，放学前把/);
});
