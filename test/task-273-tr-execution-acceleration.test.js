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
    dynamic_checked_facts: handoff.dynamic_checked_facts,
    expression_preferences: handoff.expression_preferences,
    render_payload: prepareResponse.renderPayload || null
  };
}

test("task_273: repair prompt 应明显轻于 first_draft，且显式带上 execution_plan", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const naturalSamples = readFixture("task-046-1530-natural-samples.json");
  const sample = naturalSamples.find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const prompts = [];

  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        prompts.push(messages[1].content);
        return {
          title: "安全提醒",
          body: "请继续提醒孩子注意边界，也请家长回家后再提醒一句。",
          sections: []
        };
      }
    }
  });

  const result = await prepareSession(sample.directRequest, createPrepareDependencies());
  const firstDraftPayload = buildFirstDraftPayload(result.response);
  const repairPayload = {
    ...firstDraftPayload,
    request_meta: {
      ...firstDraftPayload.request_meta,
      draftProducer: "internal_llm_repair"
    },
    submitted_draft: {
      title: "安全提醒",
      body: "这周主要提醒孩子不围观、不起哄，遇到情况先离开，再告诉老师或家长。回家后也请家长再提醒一次。",
      sections: []
    },
    repair_instruction: {
      summary: "补齐缺失动作并压缩长度。",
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

  await router.runNode({ nodeId: "tr.first_draft", payload: firstDraftPayload });
  await router.runNode({ nodeId: "tr.repair", payload: repairPayload });

  assert.equal(prompts.length, 3);
  const firstDraftExpandPrompt = prompts[1];
  const repairPrompt = prompts[2];

  assert.match(prompts[0], /execution_plan/);
  assert.match(firstDraftExpandPrompt, /execution_plan/);
  assert.match(repairPrompt, /execution_plan/);
  assert.ok(repairPrompt.length < firstDraftExpandPrompt.length);
  assert.ok(repairPrompt.length <= Math.floor(firstDraftExpandPrompt.length * 0.8));
  assert.match(repairPrompt, /repair 只能修补 repair_instruction 指定问题/);
});

test("task_273: TR 首稿 timeout 后应切轻量 retry，并记录可观测字段", async () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const naturalSamples = readFixture("task-046-1530-natural-samples.json");
  const sample = naturalSamples.find((item) => item.sampleId === "P3_holiday_30m_drowning");
  const attemptPrompts = [];
  let attempt = 0;

  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        attempt += 1;
        attemptPrompts.push({
          promptLength: messages[1].content.length,
          timeoutMs: config.timeoutMs,
          maxTokens: config.maxTokens
        });

        if (attempt === 1) {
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
            body: "这几天外出前先看天气和路况，靠近水边景区时一定有家长陪同，遇到突发情况先呼救找大人。",
            sections: []
          },
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 6200,
            contentLength: 52,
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
  assert.equal(routeResult.routeMeta.retryUsed, true);
  assert.equal(routeResult.routeMeta.recoveredByRetry, true);
  assert.equal(routeResult.routeMeta.attemptCount, 2);
  assert.equal(routeResult.routeMeta.attempts[0].failureClass, "timeout");
  assert.equal(routeResult.routeMeta.attempts[1].failureClass, null);
  assert.ok(routeResult.routeMeta.attempts[1].promptPayloadLength < routeResult.routeMeta.attempts[0].promptPayloadLength);
  assert.ok(routeResult.routeMeta.requestConfigSummary.timeoutMs >= routeResult.routeMeta.attempts[0].timeoutMs);
  assert.ok(routeResult.routeMeta.promptStats.promptPayloadLength > 0);
  assert.equal(routeResult.routeMeta.promptStats.mode, "retry_compact");
  assert.ok(attemptPrompts[1].promptLength < attemptPrompts[0].promptLength);
});
