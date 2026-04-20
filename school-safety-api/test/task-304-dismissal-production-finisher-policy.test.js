"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const packProfile = require("../packs/school-safety/profiles/school-safety-pack-profile-v1.json");
const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");
const {
  compileSchoolRequestContext
} = require("../packs/school-safety/request-compiler");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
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

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function buildStructuredSchoolInput(overrides = {}) {
  return {
    requestId: "task304_request_001",
    naturalRequest: "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒。",
    packInput: {
      school: {
        datetime: "2026年04月16日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene: "余杭区小学放学前家长群交通提醒",
        appellation: "各位家长",
        tagCount: 3,
        contentLenth: 200
      }
    },
    ...overrides
  };
}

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

test("task304 DPF 应编译 production finisher 与 production readiness 工件", () => {
  const compiledArtifacts = compileSchoolPackRequestArtifacts({
    packProfile: clone(packProfile)
  });

  const finisherPolicy = compiledArtifacts.compiledProductionFinisherPolicy.dismissal_1m.scenarios.traffic_safety;
  const readinessPolicy = compiledArtifacts.compiledProductionReadinessPolicy.dismissal_1m.scenarios.traffic_safety;

  assert.equal(finisherPolicy.titlePolicy.mode, "brace_wrapped_dynamic_title");
  assert.equal(finisherPolicy.localFinisherTemplates.actionPointGroups.length, 3);
  assert.ok(readinessPolicy.blockingIssueTypes.includes("grade_expression_weak"));
  assert.ok(readinessPolicy.actionPointNormalizationPolicy.groupRules.length >= 3);
});

test("task304 request-compiler 应把 production finisher 相关策略放进编译上下文", () => {
  const compiledArtifacts = compileSchoolPackRequestArtifacts({
    packProfile: clone(packProfile)
  });

  const requestContext = compileSchoolRequestContext(buildStructuredSchoolInput({
    packInput: {
      school: {
        ...buildStructuredSchoolInput().packInput.school,
        compiledRequestArtifacts: compiledArtifacts
      }
    }
  }), {
    packProfile: clone(packProfile)
  });

  assert.equal(requestContext.packKind, "dismissal_1m");
  assert.equal(requestContext.productionFinisherPolicy.packKind, "dismissal_1m");
  assert.equal(requestContext.productionFinisherPolicy.scenario, "traffic_safety");
  assert.equal(requestContext.productionReadinessPolicy.packKind, "dismissal_1m");
  assert.equal(requestContext.productionReadinessPolicy.policySource.artifact, "compiledProductionReadinessPolicy");
});

test("task304 TR 应只消费编译后的 production finisher policy 完成 dismissal 生产级整理", async () => {
  const { dependencies, handoffRecord } = await prepareTrafficDismissal(
    "task304_production_finisher_runtime",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒。"
  );

  const routerState = {
    repairCalls: 0
  };

  const llmNodeRouter = {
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
          modelOutput: {
            title: "交通安全提醒",
            body: "放学路上注意交通安全，家长多提醒孩子。",
            sections: []
          },
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 60,
            contentLength: 20,
            nonEmptyContent: true,
            providerInvoked: true,
            transportInvoked: true,
            failureClass: null,
            mappedFailureClass: null,
            rawFailureClass: null
          }
        };
      }

      if (nodeId === "tr.repair") {
        routerState.repairCalls += 1;
        throw new Error("本用例不应进入 LLM repair。");
      }

      throw new Error(`未知节点：${nodeId}`);
    }
  };

  const chainResult = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...dependencies,
      llmNodeRouter
    },
    requestMeta: {
      deliveryMode: "full_validation"
    }
  });

  assert.equal(routerState.repairCalls, 0);
  assert.equal(chainResult.deliveryDiagnostics.productionFinisherApplied, true);
  assert.ok(chainResult.deliveryDiagnostics.productionFinisherTypes.includes("title_format_invalid"));
  assert.ok(chainResult.deliveryDiagnostics.productionFinisherTypes.includes("dismissal_content_too_thin"));
  assert.ok(chainResult.deliveryDiagnostics.productionFinisherTypes.includes("action_points_underdeveloped"));
  assert.ok(chainResult.deliveryDiagnostics.productionFinisherTypes.includes("parent_group_tone_weak"));
  assert.equal(chainResult.deliveryDiagnostics.postFinisherDraftCheckStatus, "pass");
  assert.equal(chainResult.deliveryDiagnostics.productionReadyAfterFinisher, true);
  assert.equal(chainResult.deliveryDiagnostics.finalSource, "production_finisher");
  assert.equal(chainResult.deliveryCandidate.deliveryTier, "production_ready");
  assert.equal(chainResult.deliveryCandidate.productionReady, true);
  assert.equal(chainResult.repair.execution.routeMeta.productionFinisherApplied, true);
  assert.match(chainResult.repair.draft.title, /^\{.+\}$/);
  assert.ok(String(chainResult.repair.draft.body || "").includes("各位家长"));
  assert.ok(String(chainResult.repair.draft.body || "").includes("跟紧大人"));
  assert.ok(String(chainResult.repair.draft.body || "").includes("一起把平安到家守住"));
  assert.ok(String(chainResult.repair.draft.body || "").replace(/\s+/g, "").length >= 120);
});
