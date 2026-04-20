"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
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

function buildDependencies() {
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

function buildInput({
  requestId,
  naturalRequest,
  gradeDetail = "grade_1",
  schoolStage = "primary",
  districtCode = "330110",
  currentTimeTag = "school_day",
  requestTime = "2026-04-13T10:00:00+08:00",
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

test("task240 一句提醒应优先按 dismissal_1m 的业务 Prompt 主干编译", async () => {
  const result = await recommendAndPrepare(buildInput({
    requestId: "task240_one_line_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句校园安全提醒，语气自然一点，自动推荐合适主题。",
    lengthPreference: "short"
  }), buildDependencies());

  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "dismissal_1m"
  );
  assert.ok(result.managed_request_candidate.managedRequest.requestContext.specialConsiderations.includes("pack_kind:dismissal_1m"));
  assert.equal(result.prepare_response.llmHandoff.pack_authoring_prompt.packKind, "dismissal_1m");
  assert.equal(result.prepare_response.llmHandoff.context_brief.packKindDecision.selectionMode, "business_prompt_backbone");
  assert.match(
    result.prepare_response.llmHandoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n"),
    /业务主干：这次先按 dismissal_1m 的业务 Prompt 主干组织请求/
  );
  assert.equal(
    result.prepare_response.llmHandoff.pack_authoring_prompt.resolvedContextSlots.primaryTheme,
    result.recommendation_result.recommendedTheme.scenario
  );
});

test("task240 周提醒应优先按 weekly_5m 的业务 Prompt 主干编译", async () => {
  const result = await recommendAndPrepare(buildInput({
    requestId: "task240_weekly_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一条周提醒，顺一下本周和周末要注意的校园安全点。",
    lengthPreference: "medium"
  }), buildDependencies());

  assert.equal(result.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(result.managed_request_candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    result.managed_request_candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "weekly_5m"
  );
  assert.ok(result.managed_request_candidate.managedRequest.requestContext.specialConsiderations.includes("pack_kind:weekly_5m"));
  assert.equal(result.prepare_response.llmHandoff.pack_authoring_prompt.packKind, "weekly_5m");
  assert.match(
    result.prepare_response.llmHandoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n"),
    /模板选择依据：前端原始请求更像每周提醒或周末前提醒/
  );
});

test("task240 长一点的提醒即使仍需澄清主题，也应先给出 holiday_30m 业务主干提示", async () => {
  const dependencies = buildDependencies();
  const input = buildInput({
    requestId: "task240_long_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一段长一点的提醒，讲清这几天最该注意的风险。",
    lengthPreference: "medium"
  });

  const recommendationBundle = await buildRecommendationResult(input, dependencies);
  const candidate = buildManagedRequestCandidate(input, recommendationBundle, dependencies);

  assert.match(candidate.candidateStatus, /ready_candidate|partial_candidate|needs_clarification/);
  assert.equal(candidate.packHint.packKind, "holiday_30m");
  assert.equal(candidate.packHint.packKindSource, "business_prompt_backbone");
  assert.equal(candidate.packHint.businessPromptTemplateSelection.requestedPackKind, "holiday_30m");
  assert.match(candidate.packHint.businessPromptTemplateSelection.selectionReason, /长提醒|长文/);
  if (candidate.managedRequest) {
    assert.ok(candidate.managedRequest.requestContext.specialConsiderations.includes("pack_kind:holiday_30m"));
  }
});

test("task240 recommendation 不应反向改写业务主干位形", async () => {
  const dependencies = buildDependencies();
  const input = buildInput({
    requestId: "task240_override_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句校园安全提醒，语气自然一点，自动推荐合适主题。",
    lengthPreference: "short"
  });
  const recommendationBundle = await buildRecommendationResult(input, dependencies);
  const tamperedBundle = JSON.parse(JSON.stringify(recommendationBundle));

  tamperedBundle.recommendation_result.packRecommendation.packKind = "weekly_5m";
  tamperedBundle.inferred.recommendedPackKind = "weekly_5m";

  const candidate = buildManagedRequestCandidate(input, tamperedBundle, dependencies);

  assert.equal(candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind, "dismissal_1m");
  assert.ok(candidate.managedRequest.requestContext.specialConsiderations.includes("pack_kind:dismissal_1m"));
  assert.ok(!candidate.managedRequest.requestContext.specialConsiderations.includes("pack_kind:weekly_5m"));
});

test("task240 recommendation 和上下文增强仍应进入 pack authoring prompt，不替代业务主干", async () => {
  const result = await recommendAndPrepare(buildInput({
    requestId: "task240_enrichment_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句校园安全提醒，语气自然一点，自动推荐合适主题。",
    lengthPreference: "short"
  }), buildDependencies());

  const handoff = result.prepare_response.llmHandoff;
  const promptLines = handoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n");

  assert.equal(handoff.context_brief.packKindDecision.resolvedPackKind, "dismissal_1m");
  assert.equal(handoff.context_brief.packKindDecision.selectionSource, "business_prompt_backbone");
  assert.ok(handoff.context_brief.topic.primaryTheme);
  assert.ok(handoff.pack_authoring_prompt.resolvedContextSlots.businessPromptBackboneSummary);
  assert.ok(handoff.pack_authoring_prompt.resolvedContextSlots.templateSelectionReason);
  assert.match(promptLines, /业务主干：/);
  assert.match(promptLines, /主主题优先级：/);
});
