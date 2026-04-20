const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { prepareSession } = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { buildDeliveryCandidateCheck } = require("../modules/tr/delivery-candidate-checker");
const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const { createSessionStore } = require("../modules/tr/session-store");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, relativePath), "utf8"));
}

function buildDependencies() {
  const packRegistry = getPackRegistry(projectRoot);
  const packBundle = packRegistry.getActivePack();

  return {
    packRegistry,
    packBundle,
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
      draftId: "draft_task_190_001",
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

test("仅长度低于 target range 且内容完整时，应降级为 allowed_with_length_warning 而不是内容阻断", () => {
  const result = buildDeliveryCandidateCheck({
    handoff: {
      expression_preferences: {
        lengthPolicy: {
          targetRange: [130, 220],
          softCeiling: 260,
          hardCeiling: 320
        }
      }
    },
    firstDraftExecution: {
      routeMeta: {
        ok: true
      }
    },
    firstDraft: {
      title: "防溺水安全提醒",
      body: "这周重点是不私自下水，远离河塘水坑。接下来几天要继续提醒：有人落水先呼救找大人，也请家长一起提醒。",
      sections: []
    },
    firstDraftCheck: {
      issues: []
    },
    repairExecution: null,
    repairedDraft: null,
    repairDraftCheck: null,
    finalGuardrailDecision: {
      allowed: true
    }
  });

  assert.equal(result.candidateStatus, "allowed_with_length_warning");
  assert.equal(result.deliveryReadiness, "allowed_with_length_warning");
  assert.deepEqual(result.watchItems, ["length_below_target_range"]);
  assert.equal(result.requiredPointsHit, true);
  assert.equal(result.structureEstablished, true);
});

test("dismissal_1m / anti_bullying 的短句边界表达应能通过 draft-check", async () => {
  const dependencies = buildDependencies();
  const samples = readJson("test/fixtures/task-046-1530-natural-samples.json");
  const sample = samples.find((item) => item.sampleId === "P1_dismissal_1m_bullying");
  const prepareResult = await prepareSession(sample.directRequest, dependencies);

  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(prepareResult.response, {
      title: "防欺凌安全提醒",
      body: "防欺凌安全提醒：欺凌零容忍，不围观、不起哄、不推搡；遇到情况先离开，立刻告诉老师或家长。",
      sections: []
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId)
  });

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.issueType === "behavior_boundary_missing"));
});

test("holiday_30m / anti_bullying 不应被涉水次要项冲散，且对象型 sections 应可自然命中 required points", async () => {
  const dependencies = buildDependencies();
  const request = readJson("api/examples/regression-1530/prepare-1530-holiday-30m.json");
  request.requestId = "req_task_190_holiday_bullying_001";
  request.intent.scenario = "anti_bullying";
  request.channel.type = "parent_group";
  request.region.districtCode = "330113";
  request.timeContext.requestTime = "2026-04-03T16:00:00+08:00";

  const prepareResult = await prepareSession(request, dependencies);
  const prepareResponse = prepareResult.response;
  const interactionBlock = prepareResponse.renderPayload.sections.find((item) => item.kind === "interaction_block")?.content || "";
  const topicExplanation = prepareResponse.renderPayload.sections.find((item) => item.kind === "topic_explanation")?.content || "";
  const familyCoordination = prepareResponse.renderPayload.sections.find((item) => item.kind === "family_coordination")?.content || "";

  assert.match(interactionBlock, /起哄|排挤|推搡/);
  assert.doesNotMatch(interactionBlock, /河塘|水坑/);
  assert.doesNotMatch(topicExplanation, /anti_drowning\.seasonal_high_risk_overlay/);
  assert.match(familyCoordination, /交往状态|情绪变化/);

  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(prepareResponse, {
      title: "防欺凌安全提醒",
      body: "各位家长好，假期临近，根据《中华人民共和国未成年人保护法》和《中小学幼儿园安全管理办法》，学校会把防欺凌重点讲清，也请家长持续配合并在群内完成回复确认。",
      sections: [
        {
          kind: "policy_anchor",
          content: "政策依据：中华人民共和国未成年人保护法；中小学幼儿园安全管理办法"
        },
        {
          kind: "topic_explanation",
          content: "课堂讲解：重点讲清欺凌零容忍，不围观、不起哄、不推搡；遇到情况先离开，立刻告诉老师或家长；不拍摄、不传播、不围观。"
        },
        {
          kind: "interaction_block",
          content: "互动问答：如果看到同学被起哄、排挤或推搡，该怎么办？要答出不围观、不起哄，先离开现场，再告诉老师或家长。"
        },
        {
          kind: "family_coordination",
          content: "家校协同：老师提醒和家长配合要同向发力，假期里继续关注孩子交往状态和情绪变化。"
        },
        {
          kind: "record_requirement",
          content: "台账留痕：请家长在班级群回复“已阅知”或完成回执确认，配合学校做好留痕记录。"
        }
      ]
    }),
    handoffRecord: dependencies.sessionStore.getHandoff(prepareResponse.llmHandoffId)
  });

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.issueType === "missing_required_point"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "behavior_boundary_missing"));
});

test("T189_G 模糊请求仍应保持 needs_clarification，不乱猜主题", async () => {
  const task189 = readJson("test-results/task-189-school-smart-recommendation-fullchain-real.json");
  const sample = task189.samples.find((item) => item.sampleId === "T189_G_ambiguous_330113");
  const dependencies = buildDependencies();

  const recommendationBundle = await buildRecommendationResult(sample.request, dependencies);
  const candidate = buildManagedRequestCandidate(
    sample.request,
    recommendationBundle,
    dependencies
  );

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "needs_clarification");
  assert.equal(candidate.candidateStatus, "needs_clarification");
  assert.match(recommendationBundle.recommendation_result.clarificationQuestion, /哪类校园安全提醒/);
});
