"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildRuntimeExecutionBundleV2 } = require("../modules/rnc-v2");
const { buildRuntimeV2FormalPreparePayload } = require("../modules/runtime-v2/orchestrator");
const { buildRuntimeV2FormalChainInvokers } = require("../modules/tr-v2/orchestrator");
const { runDraftCheckNode } = require("../modules/tr-v2/run-draft-check-node");
const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest
} = require("../packs/school-safety-v2");

function buildSchoolPrepare() {
  return buildRuntimeV2FormalPreparePayload({
    request: buildSchoolSafetyV2FormalRequest({
      requestId: "tr_v2_structured_output_contract",
      scenarioId: "traffic_safety",
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      gradeBand: "lower_primary"
    }),
    options: createSchoolSafetyV2RuntimeSupport(),
    includeInternal: true
  });
}

test("TR-v2：draftCheck 缺 Pack 结构化输出合同时 RNC 不生成检查卡", () => {
  const prepare = buildSchoolPrepare();
  const activeContextV2 = JSON.parse(JSON.stringify(prepare.activeContextV2));

  delete activeContextV2.runtimePlan.runtimeStrategyPack.nodeStrategies.draftCheck.structuredOutput;

  const bundle = buildRuntimeExecutionBundleV2({ activeContextV2 });

  assert.equal(bundle.draftCheckCard, undefined);
  assert.equal(bundle.bundleSummary.bundlePresent, false);
  assert.equal(
    bundle.bundleSummary.missingContracts.includes("runtimeStrategyPack.nodeStrategies.draftCheck.structuredOutput"),
    true
  );
});

test("TR-v2：hybrid draftCheck 仍把 Pack 结构化输出合同传给 provider，并能补齐最小通过结果", async () => {
  const prepare = buildSchoolPrepare();
  const observed = [];
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: {
        async invokeJsonDetailed({ messages, config }) {
          observed.push({ messages, config });
          return {
            routeMeta: {
              ok: true,
              httpStatus: 200,
              elapsedMs: 1,
              contentLength: 20
            },
            modelOutput: {
              issues: []
            }
          };
        }
      }
    }
  });

  const result = await runDraftCheckNode({
    runtimeExecutionBundleV2: prepare.runtimeExecutionBundleV2,
    currentDraft: {
      title: "{路上安全记心上}",
      body: "小朋友们，今天我们讲交通安全，先把过路口最重要的两件事记住。\n\n【先看清】\n过路口先看清再走，别和车抢。\n\n【走斑马线】\n过马路必须走斑马线，牵紧家长的手，绝对不独自横穿马路。\n\n照着刚才说的做，路上就更稳当。"
    },
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: {
        body: "小朋友们，今天我们讲交通安全，先把过路口最重要的两件事记住。\n\n【先看清】\n过路口先看清再走，别和车抢。\n\n【走斑马线】\n过马路必须走斑马线，牵紧家长的手，绝对不独自横穿马路。\n\n照着刚才说的做，路上就更稳当。"
      }
    },
    checkerInvoker: invokers.checkerInvoker
  });

  assert.equal(observed.length, 1);
  assert.equal(observed[0].config.nodeId, "tr-v2.draft_check");
  assert.equal(observed[0].config.structuredOutput.policySource, "pack_policy");
  assert.equal(observed[0].config.outputMode, "structured_json");
  assert.equal(observed[0].config.responseFormat, "json_schema");
  assert.deepEqual(observed[0].config.responseSchema.required, ["status", "issues"]);
  assert.deepEqual(observed[0].config.responseSchema.properties.status.enum, ["pass", "fail"]);
  assert.equal(result.status, "executed");
  assert.equal(result.checkResult.status, "pass");
  assert.deepEqual(result.checkResult.issues, []);
  assert.equal(result.checkResult.issueCount, 0);
  assert.equal(result.checkResult.blockingIssueCount, 0);
});

test("TR-v2：draftCheck 会把 pass 最小返回补齐成正式结构化结果", async () => {
  const prepare = buildSchoolPrepare();
  const result = await runDraftCheckNode({
    runtimeExecutionBundleV2: prepare.runtimeExecutionBundleV2,
    currentDraft: {
      title: "学生上下学出行安全提醒",
      body: "同学们注意，过马路走斑马线，不追跑打闹，远离车辆盲区。"
    },
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: {
        body: "同学们注意，过马路走斑马线，不追跑打闹，远离车辆盲区。"
      }
    },
    checkerInvoker() {
      return {
        routeMeta: {
          ok: true,
          httpStatus: 200,
          elapsedMs: 1,
          contentLength: 20
        },
        checkResult: {
          status: "pass"
        }
      };
    }
  });

  assert.equal(result.status, "executed");
  assert.equal(result.checkResult.status, "pass");
  assert.deepEqual(result.checkResult.issues, []);
  assert.equal(result.checkResult.issueCount, 0);
  assert.equal(result.checkResult.blockingIssueCount, 0);
  assert.equal(result.checkResult.repairInstruction, "");
  assert.equal(result.checkResult.repairInstructionPresent, false);
});

test("TR-v2：draftCheck 归一化结果保留空 issues 数组用于合同观测", async () => {
  const prepare = buildSchoolPrepare();
  const result = await runDraftCheckNode({
    runtimeExecutionBundleV2: prepare.runtimeExecutionBundleV2,
    currentDraft: {
      title: "学生上下学出行安全提醒",
      body: "小朋友们，过马路走斑马线，不追跑打闹，远离车辆盲区。"
    },
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: {
        body: "小朋友们，过马路走斑马线，不追跑打闹，远离车辆盲区。"
      }
    },
    checkerInvoker() {
      return {
        routeMeta: {
          ok: true,
          httpStatus: 200,
          elapsedMs: 1,
          contentLength: 20
        },
        checkResult: {
          status: "pass",
          issues: [],
          issueCount: 0,
          blockingIssueCount: 0
        }
      };
    }
  });

  assert.equal(result.status, "executed");
  assert.deepEqual(result.checkResult.issues, []);
  assert.equal(Object.prototype.hasOwnProperty.call(result.checkResult, "issues"), true);
});

test("TR-v2：draftCheck 会用 issue 明细归一化阻断字段，避免模型计数自相矛盾", async () => {
  const prepare = buildSchoolPrepare();
  const result = await runDraftCheckNode({
    runtimeExecutionBundleV2: prepare.runtimeExecutionBundleV2,
    currentDraft: {
      title: "{安全提醒}",
      body: "同学们，今天我们说交通安全。"
    },
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: {
        body: "同学们，今天我们说交通安全。"
      }
    },
    checkerInvoker() {
      return {
        routeMeta: {
          ok: true,
          httpStatus: 200,
          elapsedMs: 1,
          contentLength: 20
        },
        checkResult: {
          status: "fail",
          issues: [
            {
              issueType: "missing_required_point",
              severity: "blocking",
              repairHint: "请把必要动作点补完整。"
            }
          ],
          issueCount: 0,
          blockingIssueCount: 0,
          repairInstruction: "1. 请把必要动作点补完整。",
          repairInstructionPresent: true
        }
      };
    }
  });

  assert.equal(result.status, "executed");
  assert.equal(result.checkResult.status, "fail");
  assert.equal(result.checkResult.issueCount, 1);
  assert.equal(result.checkResult.blockingIssueCount, 1);
  assert.equal(result.checkResult.issues[0].blocksDirectPass, true);
});

test("TR-v2：hybrid draftCheck 对 dismissal_1m 缺失【】段首提示也会阻断", async () => {
  const prepare = buildSchoolPrepare();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: {
        async invokeJsonDetailed() {
          return {
            routeMeta: {
              ok: true,
              httpStatus: 200,
              elapsedMs: 1,
              contentLength: 20
            },
            modelOutput: {
              issues: []
            }
          };
        }
      }
    }
  });
  const result = await runDraftCheckNode({
    runtimeExecutionBundleV2: prepare.runtimeExecutionBundleV2,
    currentDraft: {
      title: "{路上安全记心上}",
      body: "小朋友们，今天我们讲交通安全。过路口先看清再走，别和车抢。过马路必须走斑马线，牵紧家长的手，绝对不独自横穿马路。照着刚才说的做，路上就更稳当。"
    },
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: {
        body: "小朋友们，今天我们讲交通安全。过路口先看清再走，别和车抢。过马路必须走斑马线，牵紧家长的手，绝对不独自横穿马路。照着刚才说的做，路上就更稳当。"
      }
    },
    checkerInvoker: invokers.checkerInvoker
  });

  assert.equal(result.status, "executed");
  assert.equal(result.checkResult.status, "fail");
  assert.ok(result.checkResult.issues.some((item) => item.issueType === "action_points_underdeveloped"));
  assert.equal(result.checkerResponse?.semanticAssistUsed, true);
});
