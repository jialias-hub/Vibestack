"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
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
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function readFixture(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "test", "fixtures", relativePath), "utf8"));
}

function buildDependencies() {
  clearPackRegistryCache();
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

function buildStructuredInput({
  requestId,
  tagCount,
  contentLenth,
  scene = "学生校内外家长群提醒"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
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
      districtCode: "330113",
      regionPrecision: "district"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "medium",
      mustAvoid: [],
      preferredThemes: []
    },
    packInput: {
      school: {
        datetime: "2026年04月15日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene,
        appellation: "家长们",
        tagCount,
        contentLenth
      }
    }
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

test("task278 1m 非 JSON fallback 不应把两版提醒串进同一个 body", async () => {
  const client = new AssistantLlmClient(
    {
      apiUrl: "https://example.test/llm",
      model: "test-model",
      timeoutMs: 50
    },
    async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          choices: [
            {
              message: {
                content: [
                  "版本一：",
                  "家长们，今天放学前提醒三件事：过马路走斑马线；课间不推挤；到家先报平安。",
                  "",
                  "版本二：",
                  "家长们，今天也请继续提醒孩子不要围观起哄，遇到情况告诉老师。"
                ].join("\n")
              }
            }
          ]
        };
      }
    })
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "生成 1m 提醒" }],
    config: {
      nodeId: "tr.first_draft",
      singleParagraphFallback: true
    }
  });

  assert.equal(result.routeMeta.coercedDraftOutput, true);
  assert.match(result.modelOutput.body, /过马路走斑马线/);
  assert.match(result.modelOutput.body, /课间不推挤/);
  assert.match(result.modelOutput.body, /到家先报平安/);
  assert.doesNotMatch(result.modelOutput.body, /版本二/);
  assert.doesNotMatch(result.modelOutput.body, /围观起哄/);
});

test("task278 1m 多主题计划应在 TR 首稿提示中要求可见展开", async () => {
  const dependencies = buildDependencies();
  const result = await recommendAndPrepare(buildStructuredInput({
    requestId: "task278_dismissal_multi_theme_001",
    tagCount: 3,
    contentLenth: 200
  }), dependencies);
  const prompts = [];
  const router = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        prompts.push({
          content: messages[1].content,
          config
        });
        return {
          modelOutput: {
            title: "放学前安全提醒",
            body: "家长们，今天放学前请提醒孩子过马路走斑马线，课间不推挤，到家先报平安。",
            sections: []
          },
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: 1200,
            contentLength: 48,
            failureClass: null
          }
        };
      }
    }
  });

  const handoff = result.prepare_response.llmHandoff;
  assert.equal(handoff.context_brief.packKindDecision.resolvedPackKind, "dismissal_1m");
  assert.equal(handoff.context_brief.topic.plannedThemeCount, 1);
  assert.equal(handoff.context_brief.topic.requestedActionPointCount, 3);
  assert.match(handoff.context_brief.topic.themeExecutionRule, /只围绕1个主风险场景展开/);

  await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(result.prepare_response)
  });

  assert.equal(prompts.length, 1);
  assert.match(prompts[0].content, /compiled_generation_task/);
  assert.match(prompts[0].content, /selectedActionPoints/);
  assert.match(prompts[0].content, /naturalParagraphPlan/);
  assert.match(prompts[0].content, /actionPointSource/);
  assert.match(prompts[0].content, /不得输出两版备选稿/);
  assert.equal(prompts[0].config.singleParagraphFallback, true);
});

test("task278 5m 与 30m 应输出前端总耗时和更轻的阶段配置", async () => {
  clearPackRegistryCache();
  const dependencies = buildDependencies();
  const samples = readFixture("task-046-1530-natural-samples.json");
  const weeklySample = samples.find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const holidaySample = samples.find((item) => item.sampleId === "P3_holiday_30m_drowning");
  const captured = [];
  const router = createLlmNodeRouter({
    packBundle: dependencies.packBundle,
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        captured.push({
          promptLength: messages[1].content.length,
          timeoutMs: config.timeoutMs,
          maxTokens: config.maxTokens,
          promptMode: config.promptMode,
          stageId: config.stageId
        });
        return {
          modelOutput: {
            title: "安全提醒",
            body: "先按当前结构生成一版可继续校验的正文。",
            sections: []
          },
          routeMeta: {
            ok: true,
            httpStatus: 200,
            elapsedMs: config.stageId === "outline_scaffold" ? 900 : 1600,
            contentLength: 28,
            failureClass: null
          }
        };
      }
    }
  });

  const weeklyResult = await prepareSession(weeklySample.directRequest, dependencies);
  const weeklyRoute = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(weeklyResult.response)
  });
  const holidayResult = await prepareSession(holidaySample.directRequest, dependencies);
  const holidayRoute = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(holidayResult.response)
  });

  const weeklyAttempts = captured.slice(0, 2);
  const holidayAttempts = captured.slice(2, 4);

  assert.deepEqual(weeklyAttempts.map((item) => item.stageId), ["outline_scaffold", "body_expand"]);
  assert.ok(weeklyAttempts[0].timeoutMs <= 8000);
  assert.ok(weeklyAttempts[0].maxTokens <= 560);
  assert.ok(weeklyAttempts[1].timeoutMs <= 10000);
  assert.ok(weeklyAttempts[1].maxTokens <= 850);
  assert.ok(weeklyRoute.routeMeta.frontendTotalElapsedMs >= 0);
  assert.equal(weeklyRoute.routeMeta.providerElapsedMs, 2500);
  assert.equal(weeklyRoute.routeMeta.stageSummaries[0].elapsedMs, 900);
  assert.equal(weeklyRoute.routeMeta.stageSummaries[1].elapsedMs, 1600);

  assert.deepEqual(holidayAttempts.map((item) => item.stageId), ["outline_scaffold", "section_expand"]);
  assert.ok(holidayAttempts[0].timeoutMs <= 7500);
  assert.ok(holidayAttempts[0].maxTokens <= 620);
  assert.ok(holidayAttempts[1].timeoutMs <= 11000);
  assert.ok(holidayAttempts[1].maxTokens <= 1000);
  assert.ok(holidayRoute.routeMeta.frontendTotalElapsedMs >= 0);
  assert.equal(holidayRoute.routeMeta.providerElapsedMs, 2500);
  assert.equal(holidayRoute.routeMeta.stageSummaries[0].elapsedMs, 900);
  assert.equal(holidayRoute.routeMeta.stageSummaries[1].elapsedMs, 1600);
});
