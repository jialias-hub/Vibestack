"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { prepareSession } = require("../modules/tr/orchestrator");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");

const projectRoot = path.resolve(__dirname, "..");

function readFixture(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "test", "fixtures", relativePath), "utf8"));
}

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

function buildFirstDraftPayload(prepareResponse, draftProducer = "internal_llm") {
  const handoff = prepareResponse.llmHandoff;
  return {
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      handoffId: prepareResponse.llmHandoffId,
      draftProducer
    },
    locked_core: handoff.locked_core,
    context_brief: handoff.context_brief,
    pack_authoring_prompt: handoff.pack_authoring_prompt,
    dynamic_checked_facts: handoff.dynamic_checked_facts,
    expression_preferences: handoff.expression_preferences,
    render_payload: prepareResponse.renderPayload || null
  };
}

function buildRepairPayload(firstDraftPayload) {
  return {
    ...firstDraftPayload,
    request_meta: {
      ...firstDraftPayload.request_meta,
      draftProducer: "internal_llm_repair"
    },
    submitted_draft: {
      title: "安全提醒",
      body: "这周也请家长回家后再提醒一次，帮助孩子把边界动作记牢。",
      sections: [
        {
          kind: "weekly_recap",
          content: "先回看本周重点。"
        }
      ]
    },
    repair_instruction: {
      summary: "只补家长承接和失败点，不重写整稿。",
      preferredOperations: ["append_required_point", "shorten_channel_length"],
      failedChecks: [
        {
          issueType: "missing_required_point",
          linkedPointId: "shared.school_family_coordination",
          summary: "缺少家校协同。"
        }
      ]
    }
  };
}

function createTimeoutRouteMeta(elapsedMs, contentLength = 0) {
  return {
    ok: false,
    httpStatus: null,
    elapsedMs,
    contentLength,
    nonEmptyContent: false,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: "timeout",
    mappedFailureClass: "timeout",
    rawFailureClass: "timeout",
    errorName: "AbortError",
    responseStructureSummary: null
  };
}

test("task_281: weekly_5m 首阶段成功且扩写失败时应保留 scaffold", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P2_weekly_5m_bullying");
  let callCount = 0;

  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed() {
        callCount += 1;

        if (callCount === 1) {
          return {
            modelOutput: {
              title: "每周安全提醒",
              body: "先给出一版可审骨架。",
              sections: [
                { kind: "weekly_recap", content: "先回看本周重点。" },
                { kind: "next_window_preview", content: "再提醒周末前要注意的边界。" }
              ]
            },
            routeMeta: {
              ok: true,
              httpStatus: 200,
              elapsedMs: 1800,
              contentLength: 48,
              nonEmptyContent: true,
              providerInvoked: true,
              transportInvoked: true,
              failureClass: null,
              mappedFailureClass: null,
              rawFailureClass: null
            }
          };
        }

        return {
          modelOutput: null,
          routeMeta: createTimeoutRouteMeta(callCount === 2 ? 6500 : 4800)
        };
      }
    }
  });

  const result = await prepareSession(sample.directRequest, createPrepareDependencies());
  const routeResult = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(result.response)
  });

  assert.equal(routeResult.routeMeta.retryUsed, true);
  assert.equal(routeResult.routeMeta.recoveredByRetry, false);
  assert.equal(routeResult.routeMeta.degradedToScaffold, true);
  assert.equal(routeResult.routeMeta.finalDeliveryLevel, "scaffold_draft");
  assert.equal(routeResult.modelOutput.title, "每周安全提醒");
  assert.match(routeResult.modelOutput.body, /可审骨架/);
  assert.deepEqual(
    routeResult.routeMeta.attempts.map((item) => item.stageId),
    ["outline_scaffold", "body_expand", "timeout_retry"]
  );
  assert.equal(routeResult.routeMeta.stageSummaries[0].finalDeliveryLevel, "scaffold_draft");
  assert.equal(routeResult.routeMeta.stageSummaries[1].mappedFailureClass, "timeout");
  assert.equal(routeResult.routeMeta.stageSummaries[1].providerInvoked, true);
  assert.equal(routeResult.routeMeta.stageSummaries[1].degradedToScaffold, false);
  assert.ok("timeoutMs" in routeResult.routeMeta.stageSummaries[1]);
  assert.ok("contentLength" in routeResult.routeMeta.stageSummaries[1]);
});

test("task_281: holiday_30m repair 超时但 first_draft 可用时应标记 patch_failed_but_first_draft_usable", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P3_holiday_30m_drowning");

  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed() {
        return {
          modelOutput: null,
          routeMeta: createTimeoutRouteMeta(5200)
        };
      }
    }
  });

  const result = await prepareSession(sample.directRequest, createPrepareDependencies());
  const repairPayload = buildRepairPayload(buildFirstDraftPayload(result.response));
  const routeResult = await router.runNodeDetailed({
    nodeId: "tr.repair",
    payload: repairPayload
  });

  assert.equal(routeResult.modelOutput, null);
  assert.equal(routeResult.routeMeta.retryUsed, false);
  assert.equal(routeResult.routeMeta.finalDeliveryLevel, "patch_failed_but_first_draft_usable");
  assert.equal(routeResult.routeMeta.degradedToScaffold, false);
  assert.equal(routeResult.routeMeta.attemptCount, 1);
  assert.equal(routeResult.routeMeta.stageSummaries[0].mappedFailureClass, "timeout");
});

test("task_281: dismissal_1m 不应退化，仍走 single_pass 并输出 full_draft", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P1_dismissal_1m_bullying");

  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed() {
        return {
          modelOutput: {
            title: "放学前提醒",
            body: "请家长提醒孩子不围观不起哄，放学路上不追跑，回家后再报个平安。",
            sections: []
          },
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 1600,
            contentLength: 42,
            nonEmptyContent: true,
            providerInvoked: true,
            transportInvoked: true,
            failureClass: null,
            mappedFailureClass: null,
            rawFailureClass: null
          }
        };
      }
    }
  });

  const result = await prepareSession(sample.directRequest, createPrepareDependencies());
  const routeResult = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(result.response)
  });

  assert.equal(routeResult.routeMeta.stagedExecutionUsed, false);
  assert.equal(routeResult.routeMeta.stageCount, 1);
  assert.equal(routeResult.routeMeta.finalDeliveryLevel, "full_draft");
  assert.equal(routeResult.routeMeta.degradedToScaffold, false);
  assert.equal(routeResult.routeMeta.attempts[0].stageId, "compose_direct");
});

test("task_281: provider timeout 与分层降级应同时可见，不应混成 empty_content", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P3_holiday_30m_drowning");
  let callCount = 0;

  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed() {
        callCount += 1;
        if (callCount === 1) {
          return {
            modelOutput: {
              title: "假前安全提醒",
              body: "先产出可审骨架。",
              sections: [
                { kind: "policy_anchor", content: "先点明假前风险。" },
                { kind: "topic_explanation", content: "再展开重点边界。" }
              ]
            },
            routeMeta: {
              ok: true,
              httpStatus: 200,
              elapsedMs: 2200,
              contentLength: 40,
              nonEmptyContent: true,
              providerInvoked: true,
              transportInvoked: true,
              failureClass: null,
              mappedFailureClass: null,
              rawFailureClass: null
            }
          };
        }
        return {
          modelOutput: null,
          routeMeta: createTimeoutRouteMeta(7000)
        };
      }
    }
  });

  const result = await prepareSession(sample.directRequest, createPrepareDependencies());
  const routeResult = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(result.response)
  });

  assert.equal(routeResult.routeMeta.finalDeliveryLevel, "scaffold_draft");
  assert.equal(routeResult.routeMeta.degradedToScaffold, true);
  assert.equal(routeResult.routeMeta.failureClass, null);
  assert.equal(routeResult.routeMeta.stageSummaries[1].mappedFailureClass, "timeout");
  assert.notEqual(routeResult.routeMeta.stageSummaries[1].mappedFailureClass, "empty_content");
  assert.equal(routeResult.routeMeta.stageSummaries[0].httpStatus, 200);
  assert.equal(routeResult.routeMeta.stageSummaries[1].httpStatus, null);
});
