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
      body: "请继续提醒孩子注意边界，也请家长回家后再提醒一句。",
      sections: [
        {
          kind: "weekly_recap",
          content: "先提醒孩子不围观不起哄。"
        },
        {
          kind: "next_window_preview",
          content: "周末前再提醒一次。"
        }
      ]
    },
    repair_instruction: {
      summary: "补齐家长承接并压缩重复表达。",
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

test("task_275: handoff 应给 short / medium / long 三档执行计划", async () => {
  clearPackRegistryCache();
  const samples = readFixture("task-046-1530-natural-samples.json");
  const sampleMap = new Map(samples.map((item) => [item.sampleId, item]));

  const shortResult = await prepareSession(sampleMap.get("P1_dismissal_1m_bullying").directRequest, createPrepareDependencies());
  const mediumResult = await prepareSession(sampleMap.get("P2_weekly_5m_bullying").directRequest, createPrepareDependencies());
  const longResult = await prepareSession(sampleMap.get("P3_holiday_30m_drowning").directRequest, createPrepareDependencies());

  const shortPlan = shortResult.response.llmHandoff.expression_preferences.runtimeExecutionPlan;
  const mediumPlan = mediumResult.response.llmHandoff.expression_preferences.runtimeExecutionPlan;
  const longPlan = longResult.response.llmHandoff.expression_preferences.runtimeExecutionPlan;

  assert.equal(shortPlan.executionTier, "short");
  assert.equal(shortPlan.nodeExecutionPlans.firstDraft.strategy, "single_pass");
  assert.equal(shortPlan.nodeExecutionPlans.firstDraft.stages.length, 1);

  assert.equal(mediumPlan.executionTier, "medium");
  assert.equal(mediumPlan.nodeExecutionPlans.firstDraft.strategy, "staged_outline_then_expand");
  assert.deepEqual(
    mediumPlan.nodeExecutionPlans.firstDraft.stages.map((item) => item.stageId),
    ["outline_scaffold", "body_expand"]
  );

  assert.equal(longPlan.executionTier, "long");
  assert.equal(longPlan.nodeExecutionPlans.firstDraft.strategy, "staged_outline_then_expand");
  assert.deepEqual(
    longPlan.nodeExecutionPlans.firstDraft.stages.map((item) => item.stageId),
    ["outline_scaffold", "section_expand"]
  );
  assert.equal(longPlan.nodeExecutionPlans.repair.strategy, "focused_patch");
});

test("task_275: weekly_5m 首稿应按两阶段执行，而不是直接走 1m 同类负载", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const prompts = [];

  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        prompts.push({
          content: messages[1].content,
          timeoutMs: config.timeoutMs,
          maxTokens: config.maxTokens
        });

        if (prompts.length === 1) {
          return {
            modelOutput: {
              title: "每周安全提醒",
              body: "本周提醒先搭好结构。",
              sections: [
                { kind: "weekly_recap", content: "先回看本周重点。" },
                { kind: "next_window_preview", content: "再提醒接下来几天。" }
              ]
            },
            routeMeta: {
              ok: true,
              httpStatus: 200,
              elapsedMs: 1800,
              contentLength: 56,
              failureClass: null
            }
          };
        }

        return {
          modelOutput: {
            title: "每周安全提醒",
            body: "这周先继续提醒孩子不围观、不起哄，遇到情况先离开并告诉老师；接下来几天和周末前，也请家长回家后再追问一句，帮助孩子把边界动作记牢。",
            sections: []
          },
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 3600,
            contentLength: 88,
            failureClass: null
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

  assert.ok(routeResult.modelOutput);
  assert.equal(routeResult.routeMeta.executionTier, "medium");
  assert.equal(routeResult.routeMeta.stagedExecutionUsed, true);
  assert.equal(routeResult.routeMeta.stageCount, 2);
  assert.deepEqual(
    routeResult.routeMeta.attempts.map((item) => item.stageId),
    ["outline_scaffold", "body_expand"]
  );
  assert.deepEqual(
    routeResult.routeMeta.stageSummaries.map((item) => item.stageId),
    ["outline_scaffold", "body_expand"]
  );
  assert.match(prompts[0].content, /当前是首稿第一阶段，只先搭结构和段落骨架/);
  assert.match(prompts[1].content, /当前是首稿第二阶段，必须沿用 draft_scaffold 的结构/);
  assert.ok(prompts[0].content.length < prompts[1].content.length);
  assert.ok(prompts[0].maxTokens < prompts[1].maxTokens);
});

test("task_275: holiday_30m 首稿第二阶段超时后应切紧凑补救，并尽量保住非空正文", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P3_holiday_30m_drowning");
  const attemptModes = [];

  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed({ config }) {
        attemptModes.push(config.nodeId);
        const currentIndex = attemptModes.length;

        if (currentIndex === 1) {
          return {
            modelOutput: {
              title: "假期安全提醒",
              body: "先搭好长文结构。",
              sections: [
                { kind: "policy_anchor", content: "先点明假期风险。" },
                { kind: "topic_explanation", content: "再展开危险边界。" },
                { kind: "family_coordination", content: "补老师和家长一起提醒。" }
              ]
            },
            routeMeta: {
              ok: true,
              httpStatus: 200,
              elapsedMs: 2100,
              contentLength: 66,
              failureClass: null
            }
          };
        }

        if (currentIndex === 2) {
          return {
            modelOutput: null,
            routeMeta: {
              ok: false,
              httpStatus: null,
              elapsedMs: 15000,
              failureClass: "timeout"
            }
          };
        }

        return {
          modelOutput: {
            title: "假期安全提醒",
            body: "这几天请继续提醒孩子远离无人看护的河塘、水坑和陌生水域，外出前先看天气和路线，靠近水边景区时一定有家长陪同；如果遇到有人落水或危险情况，第一时间呼救并找附近大人帮助，不盲目下水。也请家长在出门前、返家后各再提醒一次，把危险边界讲清楚。",
            sections: []
          },
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 6800,
            contentLength: 138,
            failureClass: null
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

  assert.ok(routeResult.modelOutput);
  assert.equal(routeResult.routeMeta.executionTier, "long");
  assert.equal(routeResult.routeMeta.retryUsed, true);
  assert.equal(routeResult.routeMeta.recoveredByRetry, true);
  assert.equal(routeResult.routeMeta.attemptCount, 3);
  assert.deepEqual(
    routeResult.routeMeta.attempts.map((item) => item.stageId),
    ["outline_scaffold", "section_expand", "timeout_retry"]
  );
  assert.deepEqual(
    routeResult.routeMeta.attempts.map((item) => item.mode),
    ["long_outline", "long_expand", "retry_compact"]
  );
});

test("task_275: repair 应只围绕失败点修补，不再重复首稿级负载", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const prompts = [];

  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {
          title: "安全提醒",
          body: "这周也请家长回家后再提醒一次，帮助孩子把边界动作记牢。",
          sections: []
        };
      }
    }
  });

  const result = await prepareSession(sample.directRequest, createPrepareDependencies());
  const firstDraftPayload = buildFirstDraftPayload(result.response);
  const repairPayload = buildRepairPayload(firstDraftPayload);

  await router.runNode({ nodeId: "tr.first_draft", payload: firstDraftPayload });
  await router.runNode({ nodeId: "tr.repair", payload: repairPayload });

  assert.equal(prompts.length, 3);
  const firstDraftExpandPrompt = prompts[1];
  const repairPrompt = prompts[2];
  assert.ok(repairPrompt.length < firstDraftExpandPrompt.length);
  assert.match(repairPrompt, /本次 repair 只优先修这些失败点：shared\.school_family_coordination/);
});
