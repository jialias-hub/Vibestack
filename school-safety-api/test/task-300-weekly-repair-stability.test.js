"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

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
  gradeDetail = "grade_2",
  schoolStage = "primary",
  districtCode = "330110",
  currentTimeTag = "school_day",
  requestTime = "2026-04-16T16:10:00+08:00",
  lengthPreference = "medium"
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
      districtCode,
      regionPrecision: "district"
    },
    verifiedDynamicFactDigest: [],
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
      lengthPreference,
      mustAvoid: [],
      preferredThemes: []
    }
  };
}

async function prepareWeeklyHomeSafetyWithStore(requestId, naturalRequest, overrides = {}) {
  const dependencies = buildDependencies(overrides);
  const result = await recommendAndPrepare(buildNaturalInput({
    requestId,
    naturalRequest
  }), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "home_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.ok(result.prepare_response?.llmHandoffId);

  return {
    dependencies,
    handoffRecord: dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId),
    result
  };
}

function buildSuccessRouteMeta(contentLength = 60) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs: 1200,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null
  };
}

function buildTimeoutRouteMeta() {
  return {
    ok: false,
    httpStatus: null,
    elapsedMs: 4000,
    contentLength: 0,
    nonEmptyContent: false,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: "timeout",
    mappedFailureClass: "timeout",
    rawFailureClass: "timeout",
    errorName: "AbortError"
  };
}

function createRouterWithRounds(rounds) {
  const state = {
    firstDraftCalls: 0,
    repairCalls: 0
  };

  return {
    state,
    resolveNodeConfig(nodeId) {
      return {
        nodeId,
        provider: "test-provider",
        model: "test-model"
      };
    },
    async runNodeDetailed({ nodeId }) {
      if (nodeId === "tr.first_draft") {
        state.firstDraftCalls += 1;
        return {
          modelOutput: rounds.firstDraft.modelOutput,
          routeMeta: rounds.firstDraft.routeMeta
        };
      }

      if (nodeId === "tr.repair") {
        const response = rounds.repairs[state.repairCalls] || rounds.repairs[rounds.repairs.length - 1];
        state.repairCalls += 1;
        return {
          modelOutput: response.modelOutput,
          routeMeta: response.routeMeta
        };
      }

      throw new Error(`unexpected nodeId: ${nodeId}`);
    }
  };
}

test("task300：weekly_5m 缺本周复盘与家校提醒时，应优先本地补齐并进入受控交付", async () => {
  const { dependencies, handoffRecord } = await prepareWeeklyHomeSafetyWithStore(
    "task300_weekly_local_patch_pass",
    "给二年级家长群发一条每周5分钟居家安全提醒，回看本周窗边、高处和陌生人敲门边界，再提醒周末继续留意。"
  );

  const llmNodeRouter = createRouterWithRounds({
    firstDraft: {
      modelOutput: {
        title: "居家安全周提醒",
        body: "各位家长，周末在家和外出时，请注意不靠阳台窗边打闹，危险物品不乱碰，陌生人敲门先不开，电器不会用先找大人。",
        sections: []
      },
      routeMeta: buildSuccessRouteMeta(57)
    },
    repairs: [
      {
        modelOutput: {
          title: "不应进入 repair",
          body: "",
          sections: []
        },
        routeMeta: buildTimeoutRouteMeta()
      }
    ]
  });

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

  assert.equal(chainResult.deliveryDiagnostics.firstDraftCheckStatus, "fail");
  assert.equal(chainResult.deliveryDiagnostics.finalStatus, "passed");
  assert.equal(chainResult.deliveryDiagnostics.finalSource, "local_patch");
  assert.equal(chainResult.deliveryDiagnostics.repairStopReason, "passed");
  assert.equal(chainResult.deliveryDiagnostics.finalDeliveryBucket, "受控交付");
  assert.equal(chainResult.deliveryDiagnostics.localPatchSummary?.applied, true);
  assert.equal(chainResult.deliveryDiagnostics.localPatchSummary?.status, "pass");
  assert.equal(chainResult.deliveryDiagnostics.repairRoundCount, 1);
  assert.equal(chainResult.repair.execution?.routeMeta?.localPatchApplied, true);
  assert.equal(llmNodeRouter.state.repairCalls, 0);
  assert.match(chainResult.repair.draft.body, /这周|本周/);
  assert.match(chainResult.repair.draft.body, /周末|接下来几天/);
  assert.match(chainResult.repair.draft.body, /家长/);
});

test("task300：weekly_5m 本地补齐后仍缺核心 required point 时，应再调用 LLM repair 做局部补齐", async () => {
  const { dependencies, handoffRecord } = await prepareWeeklyHomeSafetyWithStore(
    "task300_weekly_local_patch_then_llm",
    "给二年级家长群发一条每周5分钟居家安全提醒，回看本周窗边、高处和陌生人敲门边界，再提醒周末继续留意。"
  );

  const llmNodeRouter = createRouterWithRounds({
    firstDraft: {
      modelOutput: {
        title: "居家安全周提醒",
        body: "各位家长，这周请多留意孩子居家安全。",
        sections: []
      },
      routeMeta: buildSuccessRouteMeta(20)
    },
    repairs: [
      {
        modelOutput: {
          title: "居家安全周提醒",
          body: [
            "这周我们重点提醒孩子注意居家安全：不靠阳台窗边玩耍，不攀爬高处，刀具、药品和清洁剂不乱碰不乱尝。",
            "接下来几天和周末，请继续提醒孩子独自在家不给陌生人开门，电器不会用先找家长，不乱按不乱拆。",
            "回家后也请家长再提醒一次，和孩子一起看看阳台窗边、危险物品、陌生人敲门和电器使用这些边界。"
          ].join("\n"),
          sections: []
        },
        routeMeta: buildSuccessRouteMeta(98)
      }
    ]
  });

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

  assert.equal(chainResult.deliveryDiagnostics.firstDraftCheckStatus, "fail");
  assert.equal(chainResult.deliveryDiagnostics.finalStatus, "passed");
  assert.equal(chainResult.deliveryDiagnostics.finalSource, "repair");
  assert.equal(chainResult.deliveryDiagnostics.finalDeliveryBucket, "受控交付");
  assert.equal(chainResult.deliveryDiagnostics.localPatchSummary?.applied, true);
  assert.equal(llmNodeRouter.state.repairCalls, 1);
  assert.equal(chainResult.deliveryDiagnostics.repairRoundCount, 1);
  assert.equal(chainResult.deliveryDiagnostics.repairChecks[0].status, "pass");
  assert.match(chainResult.repair.draft.body, /阳台窗边/);
  assert.match(chainResult.repair.draft.body, /接下来几天和周末/);
  assert.match(chainResult.repair.draft.body, /回家后也请家长再提醒一次/);
});
