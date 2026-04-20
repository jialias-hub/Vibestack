"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { prepareSession } = require("../modules/tr/orchestrator");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { clearPackRegistryCache } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function readExample(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, relativePath), "utf8"));
}

function createPrepareDependencies() {
  clearPackRegistryCache();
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
  const response = prepareResponse?.response || prepareResponse || {};
  const handoff = response.llmHandoff;
  return {
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      handoffId: response.llmHandoffId,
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

function createSuccessRouteMeta(contentLength = 96) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs: 220,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null,
    responseStructureSummary: {
      topLevelKeys: ["choices"],
      responsePattern: "chat_completions"
    }
  };
}

function extractTaskBrief(userPrompt) {
  const marker = "生成任务书：\n";
  const index = String(userPrompt || "").lastIndexOf(marker);
  assert.ok(index >= 0, "首稿 prompt 应包含生成任务书");
  return JSON.parse(userPrompt.slice(index + marker.length));
}

function joinLines(lines) {
  return Array.isArray(lines) ? lines.filter(Boolean).join("\n") : "";
}

test("task_322 student_oral handoff 不再混入家长群素材", async () => {
  const request = readExample("api/examples/regression-1530/prepare-1530-weekly-5m.json");
  request.requestContext = {
    ...(request.requestContext || {}),
    audienceMode: "student_oral"
  };
  const prepareResponse = await prepareSession(request, createPrepareDependencies());
  const handoff = prepareResponse.response.llmHandoff;

  assert.equal(handoff.context_brief.audience.audienceMode, "student_oral");
  assert.equal(handoff.context_brief.voice.parentGroupToneGoal || null, null);
  assert.equal(handoff.context_brief.voice.parentGroupToneGuardrail || null, null);

  const selectedTemplateText = joinLines(handoff.pack_authoring_prompt.selectedTemplate.promptLines);
  const businessPromptText = joinLines(
    handoff.pack_authoring_prompt.selectedTemplate.businessPromptAsset?.promptLines
  );
  const positiveExample = handoff.expression_preferences.packExpressionContract.positiveExamples?.[0] || "";
  const targetAudience = handoff.expression_preferences.packExpressionContract.targetAudience || "";

  assert.doesNotMatch(selectedTemplateText, /家长群|各位家长|班主任发家长群|家长监护/);
  assert.doesNotMatch(businessPromptText, /家长群|各位家长|顺手转给孩子/);
  assert.doesNotMatch(targetAudience, /家长群|发给家长群|转给孩子/);
  assert.doesNotMatch(positiveExample, /家长群|各位家长/);
});

test("task_322 parent_group handoff 不再混入课堂口述素材", async () => {
  const request = readExample("api/examples/regression-1530/prepare-1530-weekly-5m.json");
  request.requestContext = {
    ...(request.requestContext || {}),
    audienceMode: "parent_group"
  };
  const prepareResponse = await prepareSession(request, createPrepareDependencies());
  const handoff = prepareResponse.response.llmHandoff;

  assert.equal(handoff.context_brief.audience.audienceMode, "parent_group");
  assert.ok(handoff.context_brief.voice.parentGroupToneGoal);

  const selectedTemplateText = joinLines(handoff.pack_authoring_prompt.selectedTemplate.promptLines);
  const businessPromptText = joinLines(
    handoff.pack_authoring_prompt.selectedTemplate.businessPromptAsset?.promptLines
  );
  const positiveExample = handoff.expression_preferences.packExpressionContract.positiveExamples?.[0] || "";
  const targetAudience = handoff.expression_preferences.packExpressionContract.targetAudience || "";

  assert.doesNotMatch(selectedTemplateText, /同学们|课堂口述|班会课/);
  assert.doesNotMatch(businessPromptText, /班会课口头宣讲|同学们/);
  assert.doesNotMatch(targetAudience, /课堂口述|班会课|面对学生/);
  assert.doesNotMatch(positiveExample, /同学们|班会课/);
});

test("task_322 tr.first_draft 最终 prompt 按受众模式隔离素材", async () => {
  const studentPrepare = await prepareSession(
    (() => {
      const request = readExample("api/examples/regression-1530/prepare-1530-weekly-5m.json");
      request.requestContext = {
        ...(request.requestContext || {}),
        audienceMode: "student_oral"
      };
      return request;
    })(),
    createPrepareDependencies()
  );
  const parentPrepare = await prepareSession(
    (() => {
      const request = readExample("api/examples/regression-1530/prepare-1530-weekly-5m.json");
      request.requestContext = {
        ...(request.requestContext || {}),
        audienceMode: "parent_group"
      };
      return request;
    })(),
    createPrepareDependencies()
  );
  const capturedCalls = [];
  const router = createLlmNodeRouter({
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        capturedCalls.push({ messages, config });
        return {
          modelOutput: {
            title: "{安全提醒}",
            body: "测试正文",
            sections: []
          },
          routeMeta: createSuccessRouteMeta()
        };
      }
    }
  });

  await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(studentPrepare)
  });

  const studentPrompt = capturedCalls[0].messages[1].content;
  capturedCalls.length = 0;
  const parentPayload = buildFirstDraftPayload(parentPrepare);
  parentPayload.context_brief.audience.audienceMode = "parent_group";
  parentPayload.context_brief.voice.audienceMode = "parent_group";
  parentPayload.context_brief.sceneBundle = {
    ...(parentPayload.context_brief.sceneBundle || {}),
    audienceMode: "parent_group"
  };
  parentPayload.expression_preferences.contractRuntimeSnapshot.sceneBundle = {
    ...(parentPayload.expression_preferences.contractRuntimeSnapshot.sceneBundle || {}),
    audienceMode: "parent_group"
  };
  parentPayload.expression_preferences.runtimeExecutionPlan.generationPlan = {
    ...(parentPayload.expression_preferences.runtimeExecutionPlan.generationPlan || {})
  };
  parentPayload.expression_preferences.runtimeExecutionPlan.contextBrief = {
    ...(parentPayload.expression_preferences.runtimeExecutionPlan.contextBrief || {}),
    audience: {
      ...(parentPayload.expression_preferences.runtimeExecutionPlan.contextBrief?.audience || {})
    },
    voice: {
      ...(parentPayload.expression_preferences.runtimeExecutionPlan.contextBrief?.voice || {})
    }
  };
  parentPayload.expression_preferences.runtimeExecutionPlan.generationPlan.audienceMode = "parent_group";
  parentPayload.expression_preferences.runtimeExecutionPlan.contextBrief.audience.audienceMode = "parent_group";
  parentPayload.expression_preferences.runtimeExecutionPlan.contextBrief.voice.audienceMode = "parent_group";

  await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: parentPayload
  });

  const parentPrompt = capturedCalls[0].messages[1].content;
  const studentTaskBrief = extractTaskBrief(studentPrompt);
  const parentTaskBrief = extractTaskBrief(parentPrompt);

  assert.equal(studentTaskBrief.audience.mode, "student_oral");
  assert.equal(parentTaskBrief.audience.mode, "parent_group");
  assert.doesNotMatch(studentPrompt, /各位家长|家长群|班主任发家长群|家长监护责任/);
  assert.doesNotMatch(parentPrompt, /同学们|课堂口述|班会课口头宣讲/);
  assert.ok(
    studentTaskBrief.compiledContextHints.every((item) => !/家长群口吻/.test(item)),
    "student_oral 的 compiledContextHints 不应再带家长群边界"
  );
});
