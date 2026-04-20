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
  gradeDetail = "grade_1",
  schoolStage = "primary",
  districtCode = "330110",
  currentTimeTag = "school_day",
  requestTime = "2026-04-16T16:10:00+08:00",
  lengthPreference = "short"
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

async function prepareTrafficDismissalWithStore(requestId, naturalRequest, overrides = {}) {
  const dependencies = buildDependencies(overrides);
  const result = await recommendAndPrepare(buildNaturalInput({
    requestId,
    naturalRequest
  }), dependencies);

  assert.equal(result.recommendation_result.recommendedTheme.scenario, "traffic_safety");
  assert.equal(result.recommendation_result.packRecommendation.packKind, "dismissal_1m");
  assert.ok(result.prepare_response?.llmHandoffId);

  return {
    dependencies,
    handoffRecord: disableProductionFinisherForRepairIsolation(
      dependencies.sessionStore.getHandoff(result.prepare_response.llmHandoffId)
    ),
    result
  };
}

function disableProductionFinisherForRepairIsolation(handoffRecord) {
  if (!handoffRecord?.handoff?.expression_preferences) {
    return handoffRecord;
  }

  handoffRecord.handoff.expression_preferences.productionFinisherPolicy = null;
  handoffRecord.handoff.expression_preferences.productionReadinessPolicy = null;
  if (handoffRecord.handoff.expression_preferences.contractRuntimeSnapshot) {
    handoffRecord.handoff.expression_preferences.contractRuntimeSnapshot.productionFinisherPolicy = null;
    handoffRecord.handoff.expression_preferences.contractRuntimeSnapshot.productionReadinessPolicy = null;
  }
  return handoffRecord;
}

function createRouterWithRounds(rounds) {
  const state = {
    firstDraftCalls: 0,
    repairCalls: 0
  };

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
        state.firstDraftCalls += 1;
        const response = rounds.firstDraft;
        return {
          modelOutput: response.modelOutput,
          routeMeta: response.routeMeta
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

test("task294 T291_A 应进入 full_validation repair 并在通过后进入受控交付", async () => {
  const { dependencies, handoffRecord } = await prepareTrafficDismissalWithStore(
    "task294_t291_a_full_validation",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，语气自然一点。"
  );

  const llmNodeRouter = createRouterWithRounds({
    firstDraft: {
      modelOutput: {
        title: "交通提醒",
        body: "放学路上注意安全，家长多提醒孩子。",
        sections: []
      },
      routeMeta: buildSuccessRouteMeta(24)
    },
    repairs: [
      {
        modelOutput: {
          title: "交通安全提醒",
          body: "放学前请家长提醒孩子路口先停一停、看清再过街，校门口接送按约定地点和路线走，不在车边追跑，回家后也再提醒一句。",
          sections: []
        },
        routeMeta: buildSuccessRouteMeta(48)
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

  assert.equal(chainResult.deliveryDiagnostics.deliveryMode, "full_validation");
  assert.equal(chainResult.deliveryDiagnostics.firstDraftCheckStatus, "fail");
  assert.equal(chainResult.deliveryDiagnostics.repairRoundCount, 1);
  assert.equal(chainResult.deliveryDiagnostics.repairStopReason, "passed");
  assert.equal(chainResult.deliveryDiagnostics.finalStatus, "passed");
  assert.equal(chainResult.deliveryDiagnostics.finalDeliveryBucket, "受控交付");
  assert.equal(chainResult.deliveryDiagnostics.pipelineComplete, true);
  assert.equal(chainResult.deliveryDiagnostics.deliveryDecisionSource, "final_draft_check_passed");
  assert.equal(chainResult.deliveryDiagnostics.repairChecks[0].status, "pass");
  assert.ok(chainResult.deliveryDiagnostics.issueEvolution[0].issueTypes.includes("missing_required_point"));
});

test("task294 T291_B 达到最大 repair 轮次仍失败时应返回明确诊断", async () => {
  const restore = process.env.TR_MAX_REPAIR_ROUNDS;
  process.env.TR_MAX_REPAIR_ROUNDS = "3";

  try {
    const { dependencies, handoffRecord } = await prepareTrafficDismissalWithStore(
      "task294_t291_b_max_rounds",
      "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒，顺带提醒校门口和接送秩序。"
    );

    const llmNodeRouter = createRouterWithRounds({
      firstDraft: {
        modelOutput: {
          title: "交通提醒",
          body: "放学路上注意安全。",
          sections: []
        },
        routeMeta: buildSuccessRouteMeta(12)
      },
      repairs: [
        {
          modelOutput: {
            title: "交通提醒1",
            body: "放学路上注意安全，家长多留意一下孩子的情况，放学后尽快接回家并继续提醒守秩序。",
            sections: []
          },
          routeMeta: buildSuccessRouteMeta(22)
        },
        {
          modelOutput: {
            title: "交通提醒2",
            body: "放学路上还是要注意安全，家长也请继续提醒孩子按时回家，今晚到家后再问一句今天路上有没有着急抢行。",
            sections: []
          },
          routeMeta: buildSuccessRouteMeta(28)
        },
        {
          modelOutput: {
            title: "交通提醒3",
            body: "放学路上注意秩序，家长继续提醒孩子注意安全并及时回家，明天出门前也再提醒一次不要着急乱跑；到校门口时先停一下、看一下、等一下，家里今晚再把接送地点和回家路线重新说清楚。",
            sections: []
          },
          routeMeta: buildSuccessRouteMeta(26)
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

    assert.equal(chainResult.deliveryDiagnostics.repairRoundCount, 3);
    assert.equal(chainResult.deliveryDiagnostics.maxRepairRounds, 3);
    assert.equal(chainResult.deliveryDiagnostics.repairStopReason, "max_repair_rounds_reached");
    assert.equal(chainResult.deliveryDiagnostics.finalStatus, "max_repair_rounds_reached");
    assert.equal(chainResult.deliveryDiagnostics.finalDeliveryBucket, "暂不可交付");
    assert.equal(chainResult.deliveryDiagnostics.repairChecks.length, 3);
    assert.ok(chainResult.deliveryDiagnostics.finalIssueTypes.length > 0);
  } finally {
    if (restore === undefined) {
      delete process.env.TR_MAX_REPAIR_ROUNDS;
    } else {
      process.env.TR_MAX_REPAIR_ROUNDS = restore;
    }
  }
});

test("task294 repair 循环应被检测并停止", async () => {
  const { dependencies, handoffRecord } = await prepareTrafficDismissalWithStore(
    "task294_repair_loop_detected",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒。"
  );

  const repeatedDraft = {
    title: "交通提醒",
    body: "放学路上注意安全，家长记得提醒孩子。",
    sections: []
  };

  const llmNodeRouter = createRouterWithRounds({
    firstDraft: {
      modelOutput: repeatedDraft,
      routeMeta: buildSuccessRouteMeta(18)
    },
    repairs: [
      {
        modelOutput: repeatedDraft,
        routeMeta: buildSuccessRouteMeta(18)
      },
      {
        modelOutput: repeatedDraft,
        routeMeta: buildSuccessRouteMeta(18)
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

  assert.equal(chainResult.deliveryDiagnostics.repairStopReason, "repair_loop_detected");
  assert.equal(chainResult.deliveryDiagnostics.finalStatus, "repair_loop_detected");
  assert.equal(chainResult.deliveryDiagnostics.repairChecks.length, 2);
  assert.equal(chainResult.deliveryDiagnostics.repairChecks[1].draftDelta.sameSignature, true);
});

test("task294 provider 连续失败达到上限时应停止并明确归因", async () => {
  const { dependencies, handoffRecord } = await prepareTrafficDismissalWithStore(
    "task294_provider_failure_limit",
    "今天放学前给杭州市余杭区小学一年级家长群发一句交通安全提醒。"
  );

  const llmNodeRouter = createRouterWithRounds({
    firstDraft: {
      modelOutput: {
        title: "交通提醒",
        body: "放学路上注意安全。",
        sections: []
      },
      routeMeta: buildSuccessRouteMeta(12)
    },
    repairs: [
      {
        modelOutput: null,
        routeMeta: buildTimeoutRouteMeta()
      },
      {
        modelOutput: null,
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

  assert.equal(chainResult.deliveryDiagnostics.repairStopReason, "provider_failure_limit_reached");
  assert.equal(chainResult.deliveryDiagnostics.finalStatus, "provider_failure_limit_reached");
  assert.equal(chainResult.deliveryDiagnostics.repairChecks.length, 2);
  assert.equal(chainResult.deliveryDiagnostics.repairChecks[0].mappedFailureClass, "timeout");
  assert.equal(chainResult.deliveryDiagnostics.repairChecks[1].mappedFailureClass, "timeout");
});
