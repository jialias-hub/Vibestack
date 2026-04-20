const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");

const projectRoot = path.resolve(__dirname, "..");

function createPrepareDependencies() {
  return {
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null,
    dynamicFactDetector: createDynamicFactDetector()
  };
}

function buildInput({
  requestId,
  naturalRequest,
  gradeDetail,
  schoolStage,
  currentTimeTag,
  requestTime,
  verifiedDynamicFactDigest
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    naturalRequest,
    schoolContext: {
      role: "teacher",
      schoolStage,
      gradeDetail,
      targetAudience: "parent",
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330113",
      regionPrecision: "district"
    },
    verifiedDynamicFactDigest: verifiedDynamicFactDigest || [],
    timeContext: {
      requestTime,
      timezone: "Asia/Shanghai",
      currentTimeTag,
      eventWindow: {
        startAt: `${requestTime.slice(0, 10)}T00:00:00+08:00`,
        endAt: `${requestTime.slice(0, 10)}T23:59:59+08:00`
      }
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "medium",
      mustAvoid: [],
      preferredThemes: []
    }
  };
}

async function captureTrPrompts(input) {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {};
      }
    }
  });

  const result = await recommendAndPrepare(input, createPrepareDependencies());
  const handoff = result.prepare_response.llmHandoff;

  await router.runNode({
    nodeId: "tr.first_draft",
    payload: handoff
  });
  await router.runNode({
    nodeId: "tr.repair",
    payload: handoff
  });

  const repairPrompt = prompts.pop();
  const firstDraftPrompt = prompts.pop();

  return {
    result,
    handoff,
    firstDraftPrompt,
    repairPrompt
  };
}

function assertGradeShape({
  handoff,
  firstDraftPrompt,
  repairPrompt,
  expectedPackKind,
  expectedAudience,
  expectedStructure,
  expectedActionCount,
  expectedReasonDepth,
  expectedParentCarry,
  expectedSelfConstraint
}) {
  assert.equal(handoff.context_brief.packKindDecision.resolvedPackKind, expectedPackKind);
  assert.equal(handoff.context_brief.audience.audienceLabel, expectedAudience);
  assert.equal(handoff.context_brief.audience.gradeExpressionStructure, expectedStructure);
  assert.equal(handoff.context_brief.audience.gradeActionSentenceCount, expectedActionCount);
  assert.equal(handoff.context_brief.audience.gradeReasonDepth, expectedReasonDepth);
  assert.equal(handoff.context_brief.audience.gradeParentCarryMode, expectedParentCarry);
  assert.equal(handoff.context_brief.audience.gradeSelfConstraintMode, expectedSelfConstraint);

  const promptLines = handoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n");
  assert.match(promptLines, new RegExp(expectedStructure.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(promptLines, new RegExp(expectedActionCount.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(promptLines, new RegExp(expectedReasonDepth.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(promptLines, new RegExp(expectedParentCarry.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(promptLines, new RegExp(expectedSelfConstraint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

  for (const prompt of [firstDraftPrompt, repairPrompt]) {
    assert.match(prompt, /学段正文骨架：/);
    assert.match(prompt, new RegExp(expectedStructure.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(prompt, new RegExp(expectedActionCount.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(prompt, new RegExp(expectedReasonDepth.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(prompt, new RegExp(expectedParentCarry.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(prompt, new RegExp(expectedSelfConstraint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
}

test("task_222 dismissal_1m 同主题同位形下 grade_2 与 grade_7 的正文骨架应可见差异", async () => {
  const grade2 = await captureTrPrompts(buildInput({
    requestId: "task222_dismissal_grade2_001",
    naturalRequest: "给二年级家长群发一条放学前交通安全提醒，简明自然地说清过马路和接送秩序。",
    gradeDetail: "grade_2",
    schoolStage: "primary",
    currentTimeTag: "放学前",
    requestTime: "2026-04-12T16:20:00+08:00"
  }));
  const grade7 = await captureTrPrompts(buildInput({
    requestId: "task222_dismissal_grade7_001",
    naturalRequest: "给七年级家长群发一条放学前交通安全提醒，简明自然地说清过马路和接送秩序。",
    gradeDetail: "grade_7",
    schoolStage: "middle",
    currentTimeTag: "放学前",
    requestTime: "2026-04-12T16:20:00+08:00"
  }));

  assert.equal(grade2.result.recommendation_result.recommendedTheme.scenario, grade7.result.recommendation_result.recommendedTheme.scenario);
  assertGradeShape({
    handoff: grade2.handoff,
    firstDraftPrompt: grade2.firstDraftPrompt,
    repairPrompt: grade2.repairPrompt,
    expectedPackKind: "dismissal_1m",
    expectedAudience: "二年级家长群",
    expectedStructure: "先点主风险，再给1句孩子一听就懂的行为边界，最后补1句家长看护或陪同承接",
    expectedActionCount: "1句直接动作",
    expectedReasonDepth: "少抽象原因，只保留1个轻量提醒理由",
    expectedParentCarry: "必须明确家长看护/陪同承接",
    expectedSelfConstraint: "不单列自我约束句，优先由家长承接带住"
  });
  assertGradeShape({
    handoff: grade7.handoff,
    firstDraftPrompt: grade7.firstDraftPrompt,
    repairPrompt: grade7.repairPrompt,
    expectedPackKind: "dismissal_1m",
    expectedAudience: "七年级家长群",
    expectedStructure: "先点主风险，再写2句边界或自我约束动作，可补1句原因，最后保留较轻的家长承接",
    expectedActionCount: "2句边界动作",
    expectedReasonDepth: "允许补1层原因或后果边界",
    expectedParentCarry: "家长承接保留但更轻，不抢主位",
    expectedSelfConstraint: "建议显式补1句自我约束"
  });

  assert.notEqual(grade2.firstDraftPrompt, grade7.firstDraftPrompt);
});

test("task_222 weekly_5m 同主题同位形下 grade_2 与 grade_7 的正文骨架应可见差异", async () => {
  const grade2 = await captureTrPrompts(buildInput({
    requestId: "task222_weekly_grade2_001",
    naturalRequest: "给二年级家长群发一条每周5分钟居家安全提醒，回看本周窗边、高处和陌生人敲门边界，再提醒周末继续留意。",
    gradeDetail: "grade_2",
    schoolStage: "primary",
    currentTimeTag: "周五",
    requestTime: "2026-04-17T15:30:00+08:00"
  }));
  const grade7 = await captureTrPrompts(buildInput({
    requestId: "task222_weekly_grade7_001",
    naturalRequest: "给七年级家长群发一条每周5分钟居家安全提醒，回看本周窗边、高处和陌生人敲门边界，再提醒周末继续留意。",
    gradeDetail: "grade_7",
    schoolStage: "middle",
    currentTimeTag: "周五",
    requestTime: "2026-04-17T15:30:00+08:00"
  }));

  assert.equal(grade2.result.recommendation_result.recommendedTheme.scenario, "home_safety");
  assert.equal(grade7.result.recommendation_result.recommendedTheme.scenario, "home_safety");
  assert.equal(grade2.handoff.context_brief.packKindDecision.resolvedPackKind, "weekly_5m");
  assert.equal(grade7.handoff.context_brief.packKindDecision.resolvedPackKind, "weekly_5m");
  assert.match(grade2.firstDraftPrompt, /必须明确家长看护\/陪同承接/);
  assert.match(grade7.firstDraftPrompt, /家长承接保留但更轻，不抢主位/);
  assert.match(grade2.repairPrompt, /保留当前学段表达差异，不要把不同年级修成同一套说法/);
  assert.match(grade7.repairPrompt, /repair 不得抹平 grade_2 \/ grade_7 的正文差异/);
  assert.notEqual(grade2.handoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n"), grade7.handoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n"));
});

test("task_222 holiday_30m 同主题同位形下 grade_2 与 grade_7 的正文骨架应可见差异", async () => {
  const grade2 = await captureTrPrompts(buildInput({
    requestId: "task222_holiday_grade2_001",
    naturalRequest: "给二年级家长群做一条假前出行安全专题提醒，讲清假期出行看护、路线秩序、天气避险和景区水边边界。",
    gradeDetail: "grade_2",
    schoolStage: "primary",
    currentTimeTag: "假前",
    requestTime: "2026-04-30T09:30:00+08:00"
  }));
  const grade7 = await captureTrPrompts(buildInput({
    requestId: "task222_holiday_grade7_001",
    naturalRequest: "给七年级家长群做一条假前出行安全专题提醒，讲清假期出行看护、路线秩序、天气避险和景区水边边界。",
    gradeDetail: "grade_7",
    schoolStage: "middle",
    currentTimeTag: "假前",
    requestTime: "2026-04-30T09:30:00+08:00"
  }));

  assert.equal(grade2.result.recommendation_result.recommendedTheme.scenario, "holiday_travel_safety");
  assert.equal(grade7.result.recommendation_result.recommendedTheme.scenario, "holiday_travel_safety");
  assert.equal(grade2.handoff.context_brief.packKindDecision.resolvedPackKind, "holiday_30m");
  assert.equal(grade7.handoff.context_brief.packKindDecision.resolvedPackKind, "holiday_30m");
  assert.match(grade2.firstDraftPrompt, /少抽象原因，只保留1个轻量提醒理由/);
  assert.match(grade7.firstDraftPrompt, /允许补1层原因或后果边界/);
  assert.match(grade2.repairPrompt, /学段正文骨架：先点主风险，再给1句孩子一听就懂的行为边界，最后补1句家长看护或陪同承接/);
  assert.match(grade7.repairPrompt, /学段正文骨架：先点主风险，再写2句边界或自我约束动作，可补1句原因，最后保留较轻的家长承接/);
});

test("task_222 学段差异增强不应回退弱泛请求、已核验天气与明确主题保护样本", async () => {
  const weatherResult = await recommendAndPrepare(
    buildInput({
      requestId: "task222_weather_guard_001",
      naturalRequest: "今天有高温和雷雨，给一条放学前安全提醒。",
      gradeDetail: "grade_2",
      schoolStage: "primary",
      currentTimeTag: "放学前",
      requestTime: "2026-04-12T16:20:00+08:00",
      verifiedDynamicFactDigest: [
        {
          factType: "weather_now",
          factId: "tf_weather_now_task222_001",
          freshnessStatus: "verified_current",
          summaryText: "今天有高温和雷雨。"
        }
      ]
    }),
    createPrepareDependencies()
  );

  const weakResult = await recommendAndPrepare(
    buildInput({
      requestId: "task222_weak_guard_001",
      naturalRequest: "来一条安全提醒。",
      gradeDetail: "grade_2",
      schoolStage: "primary",
      currentTimeTag: "当前",
      requestTime: "2026-04-12T16:20:00+08:00"
    }),
    createPrepareDependencies()
  );

  const fireResult = await recommendAndPrepare(
    buildInput({
      requestId: "task222_fire_guard_001",
      naturalRequest: "家里火源、插线板、充电设备要注意什么？",
      gradeDetail: "grade_7",
      schoolStage: "middle",
      currentTimeTag: "当前",
      requestTime: "2026-04-12T16:20:00+08:00"
    }),
    createPrepareDependencies()
  );

  assert.equal(weatherResult.recommendation_result.decisionStatus, "recommended");
  assert.ok(weatherResult.recommendation_result.packRecommendation.packKind);
  assert.equal(weakResult.recommendation_result.decisionStatus, "needs_clarification");
  assert.equal(fireResult.recommendation_result.recommendedTheme.scenario, "fire_emergency_safety");
});
