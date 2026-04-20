"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { runTrustedRuntimeMainChain } = require("../modules/tr/orchestrator");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function buildDependencies(overrides = {}) {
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
    dynamicFactDetector: createDynamicFactDetector(),
    ...overrides
  };
}

function buildNaturalInput({
  requestId,
  naturalRequest,
  requestTime = "2026-04-16T16:10:00+08:00"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    naturalRequest,
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_1",
      targetAudience: "parent",
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110",
      regionPrecision: "district"
    },
    verifiedDynamicFactDigest: [],
    timeContext: {
      requestTime,
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: `${requestTime.slice(0, 10)}T00:00:00+08:00`,
        endAt: `${requestTime.slice(0, 10)}T23:59:59+08:00`
      }
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "short",
      mustAvoid: [],
      preferredThemes: []
    }
  };
}

async function prepareTrafficDismissal(requestId, naturalRequest, overrides = {}) {
  const dependencies = buildDependencies(overrides);
  const result = await recommendAndPrepare(buildNaturalInput({
    requestId,
    naturalRequest
  }), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "traffic_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");

  const handoffRecord = dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId);
  return { dependencies, result, handoffRecord };
}

function buildDraftCheckPayload(prepareResponse, submittedDraft, draftId = "draft_task_295_001") {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId,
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

function createPassThroughRouter(finalDraft) {
  return {
    resolveNodeConfig(nodeId) {
      return {
        nodeId,
        provider: "test-provider",
        model: "test-model"
      };
    },
    async runNodeDetailed({ nodeId }) {
      if (nodeId === "tr.first_draft") {
        return {
          modelOutput: finalDraft,
          routeMeta: {
            providerInvoked: true,
            httpStatus: 200,
            nonEmptyContent: true
          }
        };
      }

      if (nodeId === "tr.repair") {
        return {
          modelOutput: finalDraft,
          routeMeta: {
            providerInvoked: true,
            httpStatus: 200,
            nonEmptyContent: true
          }
        };
      }

      throw new Error(`未知节点：${nodeId}`);
    }
  };
}

test("task295 真实运行时 handoff 应下发动态标题合同，而不是标题强锁定", async () => {
  const { result } = await prepareTrafficDismissal(
    "task295_runtime_contract_snapshot",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，语气自然一点。"
  );

  const handoff = result.prepare_response.llmHandoff;
  const contract = handoff.expression_preferences.draftCheckContract;
  const snapshot = handoff.expression_preferences.contractRuntimeSnapshot;

  assert.equal(contract.packKind, "dismissal_1m");
  assert.equal(contract.scenario, "traffic_safety");
  assert.deepEqual(contract.strictImmutableKinds, []);
  assert.equal(contract.titlePolicy.mode, "dynamic_validation");
  assert.equal(contract.dynamicTitleSpec.maxLength, 14);
  assert.equal(contract.contractSource.artifact, "compiledDraftCheckPolicyMatrix");
  assert.ok(contract.validationMatrix.titleFormat);
  assert.ok(!handoff.locked_core.immutableSegments.some((item) => item.kind === "title"));
  assert.deepEqual(snapshot.strictImmutableKinds, []);
  assert.ok(!snapshot.immutableSegments.some((item) => item.kind === "title"));
});

test("task295 标题改写后，draft-check 不应再报 immutable title 问题", async () => {
  const { dependencies, result, handoffRecord } = await prepareTrafficDismissal(
    "task295_runtime_title_rewrite",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，语气自然一点。"
  );

  const checkResult = runDraftCheck({
    request: buildDraftCheckPayload(result.prepare_response, {
      title: "放学路上安全提醒",
      body: "放学前请家长提醒孩子：路口先停一停、看清再过街，家长按约定地点接送，校门口慢一点、让一让，到家先报平安。",
      sections: []
    }, "draft_task_295_title_rewrite"),
    handoffRecord
  });

  assert.equal(checkResult.status, "pass");
  assert.ok(!checkResult.issues.some((item) => item.issueType === "immutable_segment_changed"));
  assert.ok(!checkResult.issues.some((item) => item.issueType === "dismissal_strict_immutable_changed"));
  assert.ok(!checkResult.issues.some((item) => item.linkedSegmentKind === "title"));
});

test("task295 full_validation 诊断应输出同代运行时标题合同快照", async () => {
  const { dependencies, handoffRecord } = await prepareTrafficDismissal(
    "task295_full_validation_snapshot",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，语气自然一点。"
  );

  const chainResult = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...dependencies,
      llmNodeRouter: createPassThroughRouter({
        title: "放学路上安全提醒",
        body: "放学前请家长提醒孩子：路口先停一停、看清再过街，家长按约定地点接送，校门口慢一点、让一让，到家先报平安。",
        sections: []
      }),
      deliveryMode: "full_validation"
    },
    requestMeta: {
      requestId: handoffRecord.requestId,
      sessionId: handoffRecord.sessionId,
      traceId: handoffRecord.traceId,
      deliveryMode: "full_validation"
    }
  });

  const snapshot = chainResult.deliveryDiagnostics.runtimeContractSnapshot;
  assert.equal(chainResult.deliveryDiagnostics.deliveryMode, "full_validation");
  assert.equal(snapshot.draftCheckContract.packKind, "dismissal_1m");
  assert.deepEqual(snapshot.strictImmutableKinds, []);
  assert.equal(snapshot.titlePolicy.mode, "dynamic_validation");
  assert.ok(!snapshot.immutableSegments.some((item) => item.kind === "title"));
  assert.equal(chainResult.deliveryDiagnostics.finalStatus, "passed");
});
