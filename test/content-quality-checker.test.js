const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { runDraftCheck } = require("../modules/tr/draft-checker");
const { runContentQualityCheck } = require("../modules/tr/content-quality-checker");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { prepareSession } = require("../modules/tr/orchestrator");
const { createSessionStore } = require("../modules/tr/session-store");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");

const projectRoot = path.resolve(__dirname, "..");

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "test", "fixtures", name), "utf8"));
}

function readExample(name) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", name), "utf8"));
}

function buildDependencies() {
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

function buildDraftCheckPayload(prepareResponse, submittedDraft) {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: "draft_quality_001",
      handoffId: prepareResponse.llmHandoffId,
      draftProducer: "business_llm"
    },
    locked_core_snapshot: {
      requiredPointIds: handoff.locked_core.requiredPoints.map((item) => item.pointId),
      fixedFactIds: handoff.locked_core.fixedFacts.map((item) => item.factId),
      prohibitedClaimIds: handoff.locked_core.prohibitedClaims.map((item) => item.claimId),
      immutableSegmentIds: handoff.locked_core.immutableSegments.map((item) => item.segmentId),
      renderFrameId: handoff.locked_core.renderFrame.frameId
    },
    dynamic_fact_refs: {
      timeFacts: [],
      warningFacts: [],
      localRiskAlerts: [],
      holidayFacts: []
    },
    submitted_draft: submittedDraft,
    check_options: {
      checkRequiredPoints: true,
      checkFixedFacts: true,
      checkProhibitedClaims: true,
      checkImmutableSegments: true,
      checkDynamicFacts: true,
      checkWordLimit: true
    }
  };
}

function createIssueIdGenerator() {
  let counter = 0;
  return (prefix) => `${prefix}_${++counter}`;
}

test("小学低段 weekly_5m 防欺凌稿若把高风险处置动作直接下发给孩子，draft-check 必须失败", async () => {
  const samples = readFixture("task-046-1530-natural-samples.json");
  const sample = samples.find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const input = JSON.parse(JSON.stringify(sample.recommendInput));
  const dependencies = buildDependencies();
  input.schoolContext.gradeDetail = "grade_1";
  input.schoolContext.schoolStage = "primary";
  input.naturalRequest = "给余杭小学一年级班主任准备一份每周5分钟防欺凌提醒提纲，先复盘这周常见起哄排挤，再提醒下周和周末要盯的点，口播就行。";

  const result = await recommendAndPrepare(input, dependencies);
  const draftCheckRequest = buildDraftCheckPayload(result.prepare_response, {
    title: "防欺凌安全提醒",
    body: "防欺凌安全提醒\n\n这周重点是：欺凌零容忍，先制止、先保护、再报告。本周发现个别起哄排挤现象，请同学们绝对不能参与。\n\n接下来几天要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观。",
    sections: []
  });

  const handoffRecord = dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId);
  const checkResult = runDraftCheck({ request: draftCheckRequest, handoffRecord });

  assert.equal(checkResult.status, "fail");
  assert.ok(checkResult.issues.some((item) => item.issueType === "audience_action_mismatch"));
  assert.ok(checkResult.issues.some((item) => item.issueType === "age_behavior_boundary_missing"));
  assert.ok(checkResult.issues.some((item) => item.issueType === "home_school_coordination_missing"));
});

test("初中段 weekly_5m 防欺凌稿补齐行为边界、求助渠道和家校协同后应允许通过内容质量校验", async () => {
  const samples = readFixture("task-046-1530-natural-samples.json");
  const sample = samples.find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const input = JSON.parse(JSON.stringify(sample.recommendInput));
  const dependencies = buildDependencies();
  input.schoolContext.gradeDetail = "grade_7";
  input.schoolContext.schoolStage = "middle";

  const result = await recommendAndPrepare(input, dependencies);
  const draftCheckRequest = buildDraftCheckPayload(result.prepare_response, {
    title: "防欺凌安全提醒",
    body: "防欺凌安全提醒\n\n这周重点还是要提醒孩子：欺凌零容忍，老师会先制止、先保护、再报告。\n\n接下来几天和周末都要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观；回家后也请家长再问一句、再提醒一句。\n\n排挤、孤立同学，辱骂、起外号、拍照羞辱，都是绝对不能做的。发现苗头及时报告老师，学校会先制止、先保护、再报告。",
    sections: []
  });

  const handoffRecord = dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId);
  const checkResult = runDraftCheck({ request: draftCheckRequest, handoffRecord });

  assert.equal(checkResult.status, "pass");
});

test("小学低段防溺水稿若缺少不能下水和先呼救找大人，draft-check 必须失败", async () => {
  const request = JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", "prepare-v1-ready.json"), "utf8"));
  request.intent.scenario = "anti_drowning";
  request.audience.schoolStage = "primary";
  request.audience.gradeDetail = "grade_1";
  request.requestContext.specialConsiderations = ["regional_or_school_pack:1530", "pack_kind:weekly_5m"];
  request.preferences.preferredStructure = ["title", "weekly_recap", "next_window_preview"];
  request.channel.type = "broadcast";

  const { prepareSession } = require("../modules/tr/orchestrator");
  const dependencies = buildDependencies();
  const result = await prepareSession(request, dependencies);

  const draftCheckRequest = buildDraftCheckPayload(result.response, {
    title: "防溺水安全提醒",
    body: "防溺水安全提醒\n\n这周重点是：天气转热，周边玩耍风险增加。\n\n接下来几天要继续提醒：请大家提高警惕，注意安全。",
    sections: []
  });

  const handoffRecord = dependencies.sessionStore.getHandoff(result.response.llmHandoffId);
  const checkResult = runDraftCheck({ request: draftCheckRequest, handoffRecord });

  assert.equal(checkResult.status, "fail");
  assert.ok(checkResult.issues.some((item) => item.issueType === "behavior_boundary_missing"));
  assert.ok(checkResult.issues.some((item) => item.issueType === "help_channel_missing"));
});

test("小学高段防溺水稿补齐不能下水、危险水域和家长看护后应允许通过内容质量校验", async () => {
  const request = JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", "regression-1530", "prepare-1530-weekly-5m.json"), "utf8"));
  const { prepareSession } = require("../modules/tr/orchestrator");
  const dependencies = buildDependencies();
  request.intent.scenario = "anti_drowning";
  request.audience.schoolStage = "primary";
  request.audience.gradeDetail = "grade_5";

  const result = await prepareSession(request, dependencies);
  const draftCheckRequest = buildDraftCheckPayload(result.response, {
    title: "防溺水安全提醒",
    body: "防溺水安全提醒\n\n这周重点是不私自下水，远离河塘水坑和危险水域。假期涉水风险高，请提高警惕。\n\n接下来几天要继续提醒不私自下水，也请家长一起提醒。有人落水先呼救找大人，不靠近危险水边。回家后把今天的提醒告诉家长，请老师家长一起提醒。",
    sections: []
  });

  const handoffRecord = dependencies.sessionStore.getHandoff(result.response.llmHandoffId);
  const checkResult = runDraftCheck({ request: draftCheckRequest, handoffRecord });

  assert.equal(checkResult.status, "pass");
});

test("小学中段防欺凌稿缺少转发围观边界时，应命中更深年级分层质量拦截", async () => {
  const samples = readFixture("task-046-1530-natural-samples.json");
  const sample = samples.find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const input = JSON.parse(JSON.stringify(sample.recommendInput));
  const dependencies = buildDependencies();
  input.schoolContext.gradeDetail = "grade_3";
  input.schoolContext.schoolStage = "primary";

  const result = await recommendAndPrepare(input, dependencies);
  const draftCheckRequest = buildDraftCheckPayload(result.prepare_response, {
    title: "防欺凌安全提醒",
    body: "防欺凌安全提醒\n\n这周重点是：欺凌零容忍，排挤、辱骂、起外号都不可以。\n\n接下来几天要继续提醒：遇事马上告诉老师和家长。",
    sections: []
  });

  const handoffRecord = dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId);
  const checkResult = runDraftCheck({ request: draftCheckRequest, handoffRecord });

  assert.equal(checkResult.status, "fail");
  assert.ok(checkResult.issues.some((item) => item.issueType === "behavior_boundary_missing"));
});

test("带历史重复与主题递进信号的草稿若复读旧文案，应被质量门槛拦截", async () => {
  const samples = readFixture("task-046-1530-natural-samples.json");
  const sample = samples.find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const input = JSON.parse(JSON.stringify(sample.recommendInput));
  const dependencies = buildDependencies();
  input.historyContext = {
    recentDrafts: [
      {
        scenario: "anti_bullying",
        packKind: "weekly_5m",
        title: "上周防欺凌提醒",
        body: "这周重点是：欺凌零容忍，先制止、先保护、再报告。接下来几天要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观。"
      },
      {
        scenario: "anti_bullying",
        packKind: "weekly_5m",
        title: "前次防欺凌提醒",
        body: "回家后把今天的提醒转告家长，请家校一起提醒、一起保护。"
      }
    ]
  };

  const result = await recommendAndPrepare(input, dependencies);
  const draftCheckRequest = buildDraftCheckPayload(result.prepare_response, {
    title: "防欺凌安全提醒",
    body: "这周重点是：欺凌零容忍，先制止、先保护、再报告。接下来几天要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观。",
    sections: []
  });

  const handoffRecord = dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId);
  const checkResult = runDraftCheck({ request: draftCheckRequest, handoffRecord });

  assert.equal(checkResult.status, "fail");
  assert.ok(checkResult.issues.some((item) => item.issueType === "history_dedup_missing"));
  assert.ok(checkResult.issues.some((item) => item.issueType === "theme_ladder_missing"));
});

test("weekly_5m 显性栏目名应被模板腔拦截，自然表达应可通过", async () => {
  const result = await prepareSession(readExample("regression-1530/prepare-1530-weekly-5m.json"), buildDependencies());
  const handoff = result.response.llmHandoff;

  const badIssues = runContentQualityCheck({
    handoff,
    text: "本周复盘：不私自下水，远离河边和池塘。下周前瞻：看到同伴靠近危险水域先喊停、先呼救。",
    nextId: createIssueIdGenerator()
  });
  const goodIssues = runContentQualityCheck({
    handoff,
    text: "这周重点是：不私自下水，远离河边和池塘。接下来几天要继续提醒：看到同伴靠近危险水域先喊停、先呼救。",
    nextId: createIssueIdGenerator()
  });

  assert.ok(badIssues.some((item) => item.issueType === "template_label_tone_detected"));
  assert.ok(!goodIssues.some((item) => item.issueType === "template_label_tone_detected"));
});

test("1530 expression contract 的公文腔拦截与家长群风格放行应覆盖 1m / 5m / 30m", async () => {
  const samples = [
    {
      example: "regression-1530/prepare-1530-dismissal-1m.json",
      badText: "现将有关事项通知如下，请各位家长认真学习并严格执行。",
      goodText: "放学前提醒：校门口人车多，请孩子按路队走，不推不跑。家长按时接，看到拥挤先停一停，平安到家后在群里报个到。"
    },
    {
      example: "regression-1530/prepare-1530-weekly-5m.json",
      badText: "根据学校工作安排，现将本周安全工作开展情况及下一步要求通知如下。",
      goodText: "这周重点是：不私自下水，远离河边和池塘。接下来几天要继续提醒：看到同伴靠近危险水域先喊停、先呼救，回家也请家长继续看护，家校一起提醒。"
    },
    {
      example: "regression-1530/prepare-1530-holiday-30m.json",
      badText: "为落实上级有关要求，现开展假期安全教育专题活动并通知如下，请严格遵照执行。",
      goodText: "假期前这次提醒，我们只和孩子讲三件事：不去危险水边，遇到情况先呼救找大人，回家后再和家长把外出路线说清楚。"
    }
  ];

  for (const sample of samples) {
    const result = await prepareSession(readExample(sample.example), buildDependencies());
    const handoff = result.response.llmHandoff;

    const badIssues = runContentQualityCheck({
      handoff,
      text: sample.badText,
      nextId: createIssueIdGenerator()
    });
    const goodIssues = runContentQualityCheck({
      handoff,
      text: sample.goodText,
      nextId: createIssueIdGenerator()
    });

    assert.ok(badIssues.some((item) => item.issueType === "official_tone_detected"));
    assert.equal(goodIssues.length, 0);
  }
});
