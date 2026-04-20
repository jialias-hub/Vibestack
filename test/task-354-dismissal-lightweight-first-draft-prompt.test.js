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
const LIGHTWEIGHT_ENV = "DISMISSAL_LIGHTWEIGHT_FIRST_DRAFT_ENABLED";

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
      callerId: "task_354_test",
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
        decisionLayer: "task_354_test"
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

function buildCheckRequest(handoffRecord, submittedDraft, draftId) {
  return buildDraftCheckRequestFromHandoff({
    handoffRecord,
    submittedDraft,
    draftId,
    draftProducer: "test"
  });
}

function withEnv(value, fn) {
  const previous = process.env[LIGHTWEIGHT_ENV];
  if (value === undefined) {
    delete process.env[LIGHTWEIGHT_ENV];
  } else {
    process.env[LIGHTWEIGHT_ENV] = value;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      if (previous === undefined) {
        delete process.env[LIGHTWEIGHT_ENV];
      } else {
        process.env[LIGHTWEIGHT_ENV] = previous;
      }
    });
}

test("task_354 能从 compiledGenerationTaskPlan 构造轻量业务提示词候选", () => {
  const compiledContext = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task354_compile_001"
  }));
  const candidate = compiledContext.compiledGenerationTaskPlan.lightweightFirstDraftPromptCandidate;

  assert.equal(candidate.schemaVersion, "school_safety_lightweight_first_draft_prompt_candidate_v1");
  assert.equal(candidate.enabledByDefault, false);
  assert.equal(candidate.runtimeEnableEnv, LIGHTWEIGHT_ENV);
  assert.equal(candidate.lockedTitle, "{交通安全提醒}");
  assert.match(candidate.prompt, /标题必须固定输出：\{交通安全提醒\}/);
  assert.match(candidate.prompt, /同学们/);
  assert.match(candidate.prompt, /小学二年级/);
  assert.match(candidate.prompt, /正文不超过200字/);
  assert.match(candidate.prompt, /正文不要出现日期/);
  assert.match(candidate.prompt, /不要写“总结：”“备注：”“字数：”/);
  assert.ok(candidate.actionPointSummaries.length >= 3);
  assert.ok(candidate.actionPointSummaries.every((item) => !Object.prototype.hasOwnProperty.call(item, "canonicalExpression")));
  assert.doesNotMatch(candidate.prompt, /过马路走斑马线，不抢行不横穿/);
});

test("task_354 默认不开启替换主链，first_draft 仍走 speechSkeleton", async () => withEnv(undefined, async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task354_default_001" }),
    "task354_managed_default_001"
  );
  let promptText = "";
  let requestConfig = null;
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        promptText = messages[1].content;
        requestConfig = config;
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

  assert.equal(result.routeMeta.promptStats.lightweightBusinessPromptCandidateAvailable, true);
  assert.equal(result.routeMeta.promptStats.lightweightBusinessPromptCandidateUsed, false);
  assert.equal(result.routeMeta.promptStats.firstDraftPromptMode, "speech_skeleton_mainline");
  assert.match(promptText, /speechSkeleton/);
  assert.match(promptText, /生成任务书/);
  assert.doesNotMatch(promptText, /Pack 生成的轻量首稿提示词/);
  assert.doesNotMatch(promptText, /lightweightFirstDraftPromptCandidate/);
  assert.notEqual(requestConfig.responseFormat, "text");
}));

test("task_354 开关打开时 dismissal_1m 走 lightweight candidate path", async () => withEnv("true", async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task354_enabled_001" }),
    "task354_managed_enabled_001"
  );
  let promptText = "";
  let requestConfig = null;
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        promptText = messages[1].content;
        requestConfig = config;
        return {
          modelOutput: "{交通安全提醒}\n同学们，放学后离校和经过校门口时，先稳住脚步，走到路口停一停、看清车辆和信号，再从斑马线上通过。大家按约定路线和接送点走，路上别追跑打闹，平平安安回家。",
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 50,
            contentLength: 90,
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

  assert.equal(result.routeMeta.promptStats.lightweightBusinessPromptCandidateUsed, true);
  assert.equal(result.routeMeta.promptStats.firstDraftPromptMode, "lightweight_business_prompt_candidate");
  assert.equal(requestConfig.responseFormat, "text");
  assert.match(promptText, /Pack 生成的轻量首稿提示词/);
  assert.match(promptText, /标题必须固定输出：\{交通安全提醒\}/);
  assert.match(promptText, /正文不要出现日期/);
  assert.doesNotMatch(promptText, /speechSkeleton/);
  assert.doesNotMatch(promptText, /生成任务书/);
}));

test("task_354 TR 只通用消费 Pack 短提示词，不硬编码业务短提示词正文", () => {
  const routerSource = fs.readFileSync(
    path.join(projectRoot, "modules/tr/llm-node-router.js"),
    "utf8"
  );

  assert.doesNotMatch(routerSource, /标题必须固定输出/);
  assert.doesNotMatch(routerSource, /正文不要出现日期，除非当前主题就是节日或纪念日/);
  assert.doesNotMatch(routerSource, /放学铃一响/);
});

test("task_354 draft-check 能拦截轻量候选路径的日期、标题、元信息和未编译事实", async () => {
  const { handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task354_guard_001" }),
    "task354_managed_guard_001"
  );

  const badDraft = {
    title: "交通安全提醒",
    body: "同学们，2026年4月18日放学要注意交通安全。总结：据报道某地发生事故，所以大家一定不要横穿马路。",
    sections: [],
    metadata: {
      firstDraftPromptMode: "lightweight_business_prompt_candidate",
      lightweightBusinessPromptCandidateUsed: true
    }
  };
  const check = runDraftCheck({
    request: buildCheckRequest(handoffRecord, badDraft, "task354_guard_check_001"),
    handoffRecord
  });

  const issueTypes = check.issues.map((item) => item.issueType);
  assert.ok(issueTypes.includes("lightweight_prompt_title_mismatch"));
  assert.ok(issueTypes.includes("lightweight_prompt_non_holiday_date_mentioned"));
  assert.ok(issueTypes.includes("lightweight_prompt_meta_marker_detected"));
  assert.ok(issueTypes.includes("lightweight_prompt_uncompiled_fact_or_topic_detected"));
  assert.ok(issueTypes.includes("missing_required_point") || issueTypes.includes("traffic_action_missing"));
});

test("task_354 speechSkeleton 主路径仍可正常使用", async () => withEnv(undefined, async () => {
  const { dependencies, handoffRecord } = await prepareHandoffFromCompiledInput(
    buildStructuredInput({ requestId: "task354_speech_001" }),
    "task354_managed_speech_001"
  );
  const llmNodeRouter = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed() {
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

  assert.equal(result.routeMeta.promptStats.speechSkeletonUsed, true);
  assert.equal(result.routeMeta.promptStats.lightweightBusinessPromptCandidateUsed, false);
}));
