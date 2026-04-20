const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { buildDynamicFactRefs } = require("../modules/tr/dynamic-checked-facts");
const { getCompressedRequiredPointText } = require("../modules/tr/short-channel-policy");

const projectRoot = path.resolve(__dirname, "..");
const exampleDir = path.join(projectRoot, "api", "examples", "regression-1530");
const naturalSampleFile = path.join(projectRoot, "test", "fixtures", "task-046-1530-natural-samples.json");

function createDependencies() {
  return {
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    dynamicFactDetector: createDynamicFactDetector(),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null
  };
}

function readExample(name) {
  return JSON.parse(fs.readFileSync(path.join(exampleDir, name), "utf8"));
}

function readNaturalSample(sampleId) {
  const samples = JSON.parse(fs.readFileSync(naturalSampleFile, "utf8"));
  return samples.find((item) => item.sampleId === sampleId);
}

function buildDraftCheckPayload(prepareResponse, submittedDraft) {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: `draft_${handoff.request_meta.requestId}`,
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
    dynamic_fact_refs: buildDynamicFactRefs(handoff.dynamic_checked_facts),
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

function buildPassingDraft(prepareResponse, options = {}) {
  const handoff = prepareResponse.llmHandoff;
  const sections = options.includeSections === false
    ? []
    : (prepareResponse.renderPayload.sections || []).map((section) => section.content);
  const requiredText = handoff.locked_core.requiredPoints
    .map((item) => getCompressedRequiredPointText(item.pointKey, item.instruction))
    .join("\n");
  const scenario = handoff.request_meta?.scenario || null;
  const packKind = handoff.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime?.packKind || null;
  const qualitySupplements = [];

  if (packKind === "weekly_5m" && scenario === "anti_drowning") {
    qualitySupplements.push("回家后把今天的提醒告诉家长，请家长继续看护，一起提醒不靠近河塘水坑。");
  }

  if (packKind === "weekly_5m" && scenario === "anti_bullying") {
    qualitySupplements.push("回家后把今天的提醒告诉家长，请家校一起提醒、一起保护。");
  }

  return {
    title: handoff.locked_core.immutableSegments[0]?.content || "学校安全提醒",
    body: [sections.join("\n"), requiredText, qualitySupplements.join("\n")].filter(Boolean).join("\n"),
    sections: []
  };
}

test("1530 pack v1 loader 应能合并读取并保留 packRuntime 元数据", async () => {
  const dependencies = createDependencies();
  const request = readExample("prepare-1530-dismissal-1m.json");
  const result = await prepareSession(request, dependencies);

  assert.equal(result.response.status, "ready");
  assert.equal(result.response.llmHandoff.locked_core.renderFrame.frameId, "frame_1530_1m_v1");
  assert.equal(result.response.llmHandoff.expression_preferences.wordLimit, 80);
  assert.equal(result.response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.packRuntime.packKind, "dismissal_1m");
  assert.deepEqual(
    result.response.llmHandoff.locked_core.requiredPoints.map((item) => item.pointKey),
    ["anti_bullying.not_acceptable", "anti_bullying.seek_trusted_help"]
  );
  assert.deepEqual(
    result.response.llmHandoff.expression_preferences.requiredPointChecklist.map((item) => item.compressedText),
    ["欺凌零容忍", "遇事立刻告诉老师或家长"]
  );
  assert.ok(
    result.response.llmHandoff.expression_preferences.draftingChecklist.some((item) => item.includes("compressedText"))
  );
});

test("dismissal_1m 应输出单块短正文，并在 draft-check 中拒绝 30 分钟式长稿", async () => {
  const dependencies = createDependencies();
  const prepareResponse = (await prepareSession(readExample("prepare-1530-dismissal-1m.json"), dependencies)).response;

  assert.deepEqual(
    prepareResponse.renderPayload.sections.map((section) => section.kind),
    ["title", "risk_tip", "action_list"]
  );
  assert.equal(prepareResponse.llmHandoff.expression_preferences.wordLimit, 80);
  assert.equal(prepareResponse.llmHandoff.expression_preferences.paragraphRequirement, "single_block");
  assert.equal(
    prepareResponse.renderPayload.sections.find((section) => section.kind === "action_list")?.content,
    "欺凌零容忍；别围观、别起哄、别推搡；遇事立刻告诉老师或家长"
  );

  const passDraftCheck = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, buildPassingDraft(prepareResponse, { includeSections: false })),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });
  assert.equal(passDraftCheck.status, "pass");

  const failDraftCheck = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "防欺凌安全提醒",
      body: "很长的正文".repeat(120),
      sections: []
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });
  assert.equal(failDraftCheck.status, "fail");
  assert.ok(failDraftCheck.issues.some((item) => item.issueType === "channel_overlimit"));
});

test("dismissal_1m 应允许 task_046 的极短单动作稿稳定通过 draft-check", async () => {
  const dependencies = createDependencies();
  const prepareResponse = (await prepareSession(readExample("prepare-1530-dismissal-1m.json"), dependencies)).response;

  const result = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "防欺凌安全提醒",
      body: "欺凌行为不可接受，遇事立刻告诉老师或家长。",
      sections: []
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(result.status, "pass");
  assert.equal(result.issueCount, 0);
});

test("weekly_5m 应同时出现复盘与前瞻结构，并可通过 draft-check", async () => {
  const dependencies = createDependencies();
  const prepareResponse = (await prepareSession(readExample("prepare-1530-weekly-5m.json"), dependencies)).response;

  assert.deepEqual(
    prepareResponse.renderPayload.sections.map((section) => section.kind),
    ["title", "weekly_recap", "next_window_preview", "action_list"]
  );
  assert.equal(prepareResponse.llmHandoff.expression_preferences.wordLimit, 220);
  assert.equal(prepareResponse.llmHandoff.expression_preferences.paragraphRequirement, "short_sections");
  assert.deepEqual(
    prepareResponse.llmHandoff.locked_core.requiredPoints.map((item) => item.pointKey),
    [
      "anti_drowning.no_private_water",
      "anti_drowning.leave_dangerous_edge",
      "anti_drowning.seek_help_first",
      "shared.school_family_coordination",
      "anti_drowning.seasonal_high_risk_overlay",
      "pack.1530.5m.weekly_recap",
      "pack.1530.5m.next_window_preview"
    ]
  );
  assert.equal(
    prepareResponse.renderPayload.sections.find((section) => section.kind === "weekly_recap")?.content,
    "这周重点是不私自下水，远离河塘水坑"
  );
  assert.equal(
    prepareResponse.renderPayload.sections.find((section) => section.kind === "next_window_preview")?.content,
    "接下来几天要继续提醒不私自下水，也请家长一起提醒"
  );

  const result = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, buildPassingDraft(prepareResponse)),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(result.status, "pass");
  assert.ok(
    prepareResponse.llmHandoff.locked_core.requiredPoints.some(
      (item) => item.pointKey === "pack.1530.5m.weekly_recap"
    )
  );
  assert.ok(
    prepareResponse.llmHandoff.locked_core.requiredPoints.some(
      (item) => item.pointKey === "pack.1530.5m.next_window_preview"
    )
  );
});

test("weekly_5m 长度区间应对软超限提示但不阻断，硬超限仍失败", async () => {
  const dependencies = createDependencies();
  const prepareResponse = (await prepareSession(readExample("prepare-1530-weekly-5m.json"), dependencies)).response;
  const lengthPolicy = prepareResponse.llmHandoff.expression_preferences.lengthPolicy;
  assert.ok(lengthPolicy);
  assert.ok(Number.isFinite(lengthPolicy.softCeiling));
  assert.ok(Number.isFinite(lengthPolicy.hardCeiling));

  const baseDraft = buildPassingDraft(prepareResponse);
  const baseLength = baseDraft.body.replace(/\s+/g, "").length;
  const softTarget = Math.min(lengthPolicy.softCeiling + 5, lengthPolicy.hardCeiling - 5);
  const softPadding = Math.max(softTarget - baseLength, 0);
  const softDraft = {
    ...baseDraft,
    body: `${baseDraft.body}\n${"长".repeat(softPadding)}`
  };
  const softResult = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, softDraft),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(softResult.status, "pass");
  assert.ok(softResult.issues.some((item) => item.issueType === "channel_soft_overlimit"));
  assert.ok(!softResult.issues.some((item) => item.issueType === "channel_overlimit"));

  const hardTarget = lengthPolicy.hardCeiling + 5;
  const hardPadding = Math.max(hardTarget - baseLength, 0);
  const hardDraft = {
    ...baseDraft,
    body: `${baseDraft.body}\n${"长".repeat(hardPadding)}`
  };
  const hardResult = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, hardDraft),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(hardResult.status, "fail");
  assert.ok(hardResult.issues.some((item) => item.issueType === "channel_overlimit"));
});

test("weekly_5m / anti_bullying 的 Direct Pack 主链应把 home_school_coordination 前推到 requiredPoints 与 immutableSegments", async () => {
  const dependencies = createDependencies();
  const sample = readNaturalSample("P2_weekly_5m_bullying");
  const prepareResponse = (await prepareSession(sample.directRequest, dependencies)).response;
  const immutableKinds = prepareResponse.llmHandoff.locked_core.immutableSegments.map((item) => item.kind);
  const requiredPointKeys = prepareResponse.llmHandoff.locked_core.requiredPoints.map((item) => item.pointKey);

  assert.equal(prepareResponse.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.packRuntime.packKind, "weekly_5m");
  assert.ok(requiredPointKeys.includes("shared.school_family_coordination"));
  assert.deepEqual(
    immutableKinds,
    ["title", "weekly_recap", "next_window_preview"]
  );
  assert.equal(
    prepareResponse.llmHandoff.expression_preferences.requiredPointChecklist.find(
      (item) => item.pointKey === "shared.school_family_coordination"
    )?.compressedText,
    "老师家长一起提醒"
  );
  assert.match(
    prepareResponse.renderPayload.sections.find((item) => item.kind === "next_window_preview")?.content || "",
    /家长再问一句|家长一起提醒|再提醒一句/
  );
});

test("holiday_30m 应出现课堂/家校/台账结构信号，并对普通提醒稿件给出结构失败", async () => {
  const dependencies = createDependencies();
  const prepareResponse = (await prepareSession(readExample("prepare-1530-holiday-30m.json"), dependencies)).response;

  assert.deepEqual(
    prepareResponse.renderPayload.sections.map((section) => section.kind),
    ["title", "policy_anchor", "topic_explanation", "interaction_block", "family_coordination", "record_requirement"]
  );
  assert.equal(prepareResponse.llmHandoff.expression_preferences.wordLimit, 800);
  assert.equal(prepareResponse.llmHandoff.expression_preferences.paragraphRequirement, "sectioned_topic");
  assert.ok(
    prepareResponse.llmHandoff.locked_core.requiredPoints.some(
      (item) => item.pointKey === "pack.1530.30m.topic_explanation"
    )
  );
  assert.ok(
    !prepareResponse.llmHandoff.locked_core.requiredPoints.some(
      (item) => item.pointKey === "shared.school_family_coordination"
    )
  );
  const topicExplanation = prepareResponse.renderPayload.sections.find(
    (section) => section.kind === "topic_explanation"
  )?.content;
  assert.ok(topicExplanation?.startsWith("课堂讲解："));
  assert.ok(topicExplanation?.includes("先提醒"));
  assert.ok(topicExplanation?.includes("假期涉水风险高"));
  assert.ok(topicExplanation?.includes("重点讲清1. 不私自下水"));
  assert.ok(topicExplanation?.includes("2. 远离河塘水坑"));
  assert.ok(topicExplanation?.includes("3. 有人落水先呼救找大人"));
  assert.equal(
    prepareResponse.renderPayload.sections.find((section) => section.kind === "interaction_block")?.content,
    "互动问答：可直接追问孩子“如果看到同伴靠近河塘或水坑，该怎么办？”要答出先劝离、再呼救找大人，不盲目施救。"
  );
  assert.equal(
    prepareResponse.renderPayload.sections.find((section) => section.kind === "family_coordination")?.content,
    "家校协同：老师提醒和家长看护要同向发力，假期里继续盯紧孩子行踪。"
  );
  assert.equal(
    prepareResponse.renderPayload.sections.find((section) => section.kind === "record_requirement")?.content,
    "台账留痕：请家长完成班级群回复或回执确认，配合学校做好台账留痕。"
  );

  const passResult = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, buildPassingDraft(prepareResponse)),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });
  assert.equal(passResult.status, "pass");

  const failResult = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "学校安全提醒",
      body: "请大家注意安全，平时多留意。",
      sections: []
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });
  assert.equal(failResult.status, "fail");
  assert.ok(failResult.issues.some((item) => item.issueType === "pack_structure_missing"));
  assert.ok(
    failResult.repairInstruction.repairActions.some(
      (action) => action.operation === "append_required_point"
    )
  );
});

test("holiday_30m 的自然结构表达若已覆盖政策、讲解、互动、家校与留痕，应可通过 draft-check", async () => {
  const dependencies = createDependencies();
  const prepareResponse = (await prepareSession(readExample("prepare-1530-holiday-30m.json"), dependencies)).response;

  const result = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "假期防溺水安全提醒",
      body: [
        "假期涉水风险高，根据中华人民共和国未成年人保护法和中小学幼儿园安全管理办法，学校要把防溺水提醒讲到位。",
        "课堂上我们重点讲清三件事：不私自下水、远离河塘水坑、有人落水先呼救找大人。",
        "也请家长结合真实案例和孩子做一问一答，比如看到同伴靠近野塘该怎么办。",
        "老师提醒和家长看护要同向发力，假期里继续盯紧孩子行踪。",
        "请家长完成班级群回复和留痕反馈，配合学校做好安全教育台账确认。"
      ].join("\n"),
      sections: []
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(result.status, "pass");
});

test("holiday_30m / direct 的自然表达若覆盖政策、讲解、互动、家长看护与留痕，应完整命中结构与 required points", async () => {
  const dependencies = createDependencies();
  const sample = readNaturalSample("P3_holiday_30m_drowning");
  const prepareResponse = (await prepareSession(sample.directRequest, dependencies)).response;

  const result = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "防溺水安全提醒",
      body: [
        "假期涉水风险高，根据中华人民共和国未成年人保护法和中小学幼儿园安全管理办法，学校在假前专题课上重点讲清三件事：不私自下水、远离河塘水坑、有人落水先呼救找大人。",
        "老师会结合真实案例和孩子做一问一答，比如看到同伴靠近野塘该怎么办。",
        "也请家长在假期里加强看护、继续盯紧孩子行踪，和老师同向发力。",
        "请家长完成班级群回复或回执确认，配合学校做好台账留痕。"
      ].join("\n"),
      sections: []
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(result.status, "pass");
  assert.ok(!result.issues.some((item) => item.issueType === "missing_required_point"));
  assert.ok(!result.issues.some((item) => item.issueType === "pack_structure_missing"));
});

test("holiday_30m / direct 的场景应答式自然表达应命中 interaction_block 与 pack structure", async () => {
  const dependencies = createDependencies();
  const sample = readNaturalSample("P3_holiday_30m_drowning");
  const prepareResponse = (await prepareSession(sample.directRequest, dependencies)).response;

  const result = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "防溺水安全提醒",
      body: [
        "当前正值假期涉水风险高发期，依据中华人民共和国未成年人保护法和中小学幼儿园安全管理办法，学校持续加强防溺水教育。",
        "课堂上已重点强调：不私自下水、远离河塘水坑、有人落水先呼救找大人，不盲目施救。",
        "如遇同伴靠近危险水域，应立即劝阻并告知大人。",
        "老师提醒和家长看护要同向发力，假期里继续盯紧孩子行踪。",
        "请在班级群内回复“已阅知”，以便学校完成安全台账留痕。"
      ].join("\n"),
      sections: []
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(result.status, "pass");
  assert.ok(!result.issues.some((item) => item.linkedPointId === "pack.1530.30m.interaction_block"));
  assert.ok(!result.issues.some((item) => item.issueType === "pack_structure_missing"));
});

test("holiday_30m / recommend 的自然表达若覆盖政策、讲解、互动、家长看护与留痕，应完整命中结构与 required points", async () => {
  const dependencies = createDependencies();
  const sample = readNaturalSample("P3_holiday_30m_drowning");
  const prepareResponse = (await recommendAndPrepare(sample.recommendInput, dependencies)).prepare_response;
  const requiredPointIds = prepareResponse.llmHandoff.locked_core.requiredPoints.map((item) => item.pointId);

  assert.ok(requiredPointIds.includes("anti_drowning.seasonal_high_risk_overlay"));

  const result = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "防溺水安全提醒",
      body: "各位家长，假期涉水风险高，老师先把最该警惕的边界讲清，也请您一起盯牢孩子。",
      sections: [
        {
          kind: "policy_anchor",
          content: "政策依据：中华人民共和国未成年人保护法和中小学幼儿园安全管理办法都提醒我们，假期涉水风险高，河塘、水坑和临水区域都要提高警惕。"
        },
        {
          kind: "topic_explanation",
          content: "课堂讲解：行为规范要讲清，不私自下水，远离河塘水坑，不跟风靠近陌生水域，做到看见危险先远离。"
        },
        {
          kind: "interaction_block",
          content: "互动问答：如果看到同伴靠近河塘或水坑，或者发现有人落水，要答出有人落水先呼救找大人，不盲目施救。"
        },
      {
        kind: "family_coordination",
          content: "家校责任：老师会继续提醒，家长假期里要看护好出行路线、活动地点和陪同边界，尤其到水边、公园和景区时不离开视线。"
        },
        {
          kind: "record_requirement",
          content: "记录确认：今晚在群里回复已传达，我们一起完成留痕确认，把假期水边安全提醒到位。"
        }
      ]
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(result.status, "pass");
  assert.ok(!result.issues.some((item) => item.issueType === "missing_required_point"));
  assert.ok(!result.issues.some((item) => item.issueType === "pack_structure_missing"));
});

test("task_175 真实 direct 样稿中的假期涉水高风险自然表达应命中 seasonal_high_risk_overlay", async () => {
  const dependencies = createDependencies();
  const sample = readNaturalSample("P3_holiday_30m_drowning");
  const prepareResponse = (await prepareSession(sample.directRequest, dependencies)).response;

  const result = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "防溺水安全提醒",
      body: "假期是学生涉水活动增多的高风险期，必须绷紧防溺水这根弦。根据《中华人民共和国未成年人保护法》和《中小学幼儿园安全管理办法》，学校在课堂上重点讲清三点：不私自下水、远离河塘水坑、有人落水先呼救找大人。我们建议家长结合真实场景与孩子互动，比如“看到同伴靠近河塘该怎么办？”——答案不是拉人，而是立刻喊大人。家校协同的关键在于信息同步和行动一致，假期中请家长持续关注孩子去向，尤其避免孩子单独接近水域。最后，请您在班级群内回复“已阅知防溺水要求”或填写回执，帮助学校完成安全教育台账留痕。",
      sections: [
        "政策依据：中华人民共和国未成年人保护法；中小学幼儿园安全管理办法",
        "课堂讲解：重点讲清1. 不私自下水；2. 远离河塘水坑；3. 有人落水先呼救找大人",
        "互动问答：结合真实场景做一问一答，比如看到同伴靠近河塘该怎么办。",
        "家校协同：老师提醒和家长看护要同向发力，假期里继续盯紧孩子行踪。",
        "台账留痕：请家长完成班级群回复或回执确认，配合学校做好台账留痕。"
      ]
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(result.status, "pass");
  assert.ok(
    !result.issues.some(
      (item) => item.issueType === "missing_required_point" && item.linkedPointId === "anti_drowning.seasonal_high_risk_overlay"
    )
  );
});

test("task_175 真实 recommend 样稿中的假期临近水域风险上升自然表达应命中 required points", async () => {
  const dependencies = createDependencies();
  const sample = readNaturalSample("P3_holiday_30m_drowning");
  const prepareResponse = (await recommendAndPrepare(sample.recommendInput, dependencies)).prepare_response;

  const result = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "防溺水安全提醒",
      body: "各位家长，假期涉水风险高，老师先把最该警惕的边界讲清，也请您一起盯牢孩子。",
      sections: [
        {
          kind: "policy_anchor",
          content: "政策依据：中华人民共和国未成年人保护法和中小学幼儿园安全管理办法都提醒我们，假期涉水风险高，河塘、水坑和临水区域都要提高警惕。"
        },
        {
          kind: "topic_explanation",
          content: "课堂讲解：行为规范要讲清，不私自下水，远离河塘水坑，不跟风靠近陌生水域，做到看见危险先远离。"
        },
        {
          kind: "interaction_block",
          content: "互动问答：如果看到同伴靠近河塘或水坑，或者发现有人落水，要答出有人落水先呼救找大人，不盲目施救。"
        },
        {
          kind: "family_coordination",
          content: "家校责任：老师会继续提醒，家长假期里要看护好活动地点和陪同边界，尤其到水边、公园时不离开视线。"
        },
        {
          kind: "record_requirement",
          content: "记录确认：今晚在群里回复已传达，我们一起完成留痕确认，把假期水边安全提醒到位。"
        }
      ]
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(result.status, "pass");
  assert.ok(!result.issues.some((item) => item.issueType === "missing_required_point"));
});
