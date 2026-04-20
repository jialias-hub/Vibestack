"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");
const {
  compileSchoolRequestContext
} = require("../packs/school-safety/request-compiler");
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

function buildStructuredInput({
  requestId,
  scene,
  tagCount = 3,
  contentLenth = 200,
  grade = "小学二年级",
  gradeDetail = "grade_2",
  schoolStage = "primary",
  currentTimeTag = "school_day"
}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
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
      districtCode: "330110",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-04-16T16:20:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag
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
        datetime: "2026年04月16日",
        prv: "浙江省",
        city: "杭州市",
        grade,
        scene,
        appellation: "各位家长",
        tagCount,
        contentLenth
      }
    }
  };
}

test("task306 DPF 应编出 scene bundle 单一运行时来源工件", () => {
  const artifacts = compileSchoolPackRequestArtifacts();

  assert.equal(artifacts.compiledSceneBundlePolicy.authority.runtimeAuthority, "compiledSceneBundlePolicy");
  assert.equal(
    artifacts.compiledSceneBundlePolicy.fieldAuthorities.draftCheckTargets,
    "compiledDraftCheckPolicyMatrix"
  );
  assert.equal(
    artifacts.compiledSceneBundlePolicy.deliveryModePolicy.byAudienceMode.parent_group_sync,
    "group_sync"
  );
  assert.ok(
    artifacts.compiledSceneBundlePolicy.singleRuntimeAuthorityChecks.some((item) => item.id === "no_pma_tr_parallel_decision")
  );
  assert.equal(
    artifacts.compiledSceneBundlePolicy.draftCheckTargetsByPackKind.dismissal_1m.sourceArtifact,
    "compiledDraftCheckPolicyMatrix"
  );
});

test("task306 request-compiler 应把天气、属地、日期节点编进 scene bundle", () => {
  const context = compileSchoolRequestContext(buildStructuredInput({
    requestId: "task306_scene_bundle_compiler_001",
    scene: "雷雨天气下的放学前家长群交通提醒"
  }));

  assert.equal(context.packKind, "dismissal_1m");
  assert.equal(context.deliveryMode, "group_sync");
  assert.equal(context.sceneBundle.sourceArtifact, "compiledSceneBundlePolicy");
  assert.equal(context.sceneBundle.runtimeAuthority, "compiledSceneBundlePolicy");
  assert.equal(context.sceneBundle.dateRole.role, "daily_dismissal_node");
  assert.equal(context.sceneBundle.weatherRole.role, "primary_or_core_enhancement");
  assert.equal(context.sceneBundle.localityRole.role, "city_visible_background");
  assert.equal(context.sceneBundle.deliveryMode, "group_sync");
  assert.ok(Array.isArray(context.sceneBundle.actionPoints));
  assert.ok(context.sceneBundle.actionPoints.length >= 1);
});

test("task306 PMA 与 TR 只消费同一份 scene bundle 编译结果", async () => {
  const result = await recommendAndPrepare(buildStructuredInput({
    requestId: "task306_scene_bundle_runtime_001",
    scene: "雷雨天气下的放学前家长群交通提醒"
  }), buildDependencies());

  const managedRequest = result.managed_request_candidate.managedRequest;
  const handoff = result.prepare_response.llmHandoff;

  assert.equal(managedRequest.requestContext.sceneBundle.runtimeAuthority, "compiledSceneBundlePolicy");
  assert.equal(managedRequest.requestContext.deliveryMode, managedRequest.requestContext.sceneBundle.deliveryMode);
  assert.equal(managedRequest.requestContext.audienceMode, managedRequest.requestContext.sceneBundle.audienceMode);

  assert.equal(
    handoff.expression_preferences.contractRuntimeSnapshot.sceneBundle.sourceArtifact,
    "compiledSceneBundlePolicy"
  );
  assert.equal(
    handoff.expression_preferences.contractRuntimeSnapshot.sceneBundle.fieldAuthorities.deliveryMode,
    "compiledSceneBundlePolicy.deliveryModePolicy"
  );
  assert.equal(handoff.context_brief.dynamicFacts.weatherRole, "primary");
  assert.equal(
    handoff.expression_preferences.contractRuntimeSnapshot.sceneBundle.weatherRole.source.artifact,
    "compiledSceneBundlePolicy"
  );
});

test("task306 应防止旧规则与新工件并存成两套执行规则", async () => {
  const result = await recommendAndPrepare(buildStructuredInput({
    requestId: "task306_single_authority_guard_001",
    scene: "放学前家长群交通提醒"
  }), buildDependencies());

  const managedRequest = result.managed_request_candidate.managedRequest;
  const handoff = result.prepare_response.llmHandoff;
  const sceneBundle = managedRequest.requestContext.sceneBundle;

  assert.equal(sceneBundle.legacyRuleMode, "source_material_or_compatibility_mapping");
  assert.ok(
    sceneBundle.singleRuntimeAuthorityChecks.some((item) => item.id === "no_prompt_draftcheck_parallel_1m_definition")
  );
  assert.equal(managedRequest.requestContext.draftCheckContract.contractSource.artifact, "compiledDraftCheckPolicyMatrix");
  assert.equal(sceneBundle.draftCheckTargets.sourceArtifact, "compiledDraftCheckPolicyMatrix");
  assert.equal(
    handoff.expression_preferences.contractRuntimeSnapshot.sceneBundle.runtimeAuthority,
    "compiledSceneBundlePolicy"
  );
});
