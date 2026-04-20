"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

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
const {
  setActivePackContext,
  getActivePackContext
} = require("../modules/tr/pack-execution-context");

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

function buildInput({ requestId, naturalRequest, lengthPreference }) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId,
    inputSource: "school_console",
    naturalRequest,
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
      districtCode: "330110",
      regionPrecision: "district"
    },
    verifiedDynamicFactDigest: [],
    timeContext: {
      requestTime: "2026-04-14T10:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-14T00:00:00+08:00",
        endAt: "2026-04-14T23:59:59+08:00"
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

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test("task263 运行时应读取 prompts 目录中的 dismissal_1m 业务原 Prompt 资产", async () => {
  const result = await recommendAndPrepare(buildInput({
    requestId: "task263_dismissal_asset_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句校园安全提醒，语气自然一点，自动推荐合适主题。",
    lengthPreference: "short"
  }), buildDependencies());

  const asset = result.prepare_response.llmHandoff.pack_authoring_prompt.businessPromptAsset;
  const promptLines = result.prepare_response.llmHandoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n");

  assert.ok(asset.assetPath.endsWith("packs/school-safety/prompts/dismissal_1m.business-prompt.json"));
  assert.equal(asset.packKind, "dismissal_1m");
  assert.match(promptLines, /你是一位学校班主任，请给.*学生生成一条可直接发到家长群、也便于家长顺手转给孩子听的1分钟正式安全提醒/);
  assert.match(promptLines, /以下系统增强只允许填槽、补强和编排，不能改写上面的业务原 Prompt 主干/);
});

test("task263 dismissal_1m / weekly_5m / holiday_30m 三套原始主干都应可被运行时选中", async () => {
  const dependencies = buildDependencies();
  const dismissal = await recommendAndPrepare(buildInput({
    requestId: "task263_packkind_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句校园安全提醒，语气自然一点，自动推荐合适主题。",
    lengthPreference: "short"
  }), dependencies);
  const weekly = await recommendAndPrepare(buildInput({
    requestId: "task263_packkind_002",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一条周提醒，顺一下本周和周末要注意的校园安全点。",
    lengthPreference: "medium"
  }), dependencies);
  const holiday = await recommendAndPrepare(buildInput({
    requestId: "task263_packkind_003",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一段长一点的提醒，讲清这几天最该注意的风险。",
    lengthPreference: "long"
  }), dependencies);

  assert.equal(dismissal.prepare_response.llmHandoff.pack_authoring_prompt.businessPromptAsset.packKind, "dismissal_1m");
  assert.equal(weekly.prepare_response.llmHandoff.pack_authoring_prompt.businessPromptAsset.packKind, "weekly_5m");
  assert.equal(holiday.prepare_response.llmHandoff.pack_authoring_prompt.businessPromptAsset.packKind, "holiday_30m");
});

test("task263 pack_authoring_prompt 不应只剩 businessPromptBackboneSummary 转述句", async () => {
  const result = await recommendAndPrepare(buildInput({
    requestId: "task263_not_summary_only_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一条周提醒，顺一下本周和周末要注意的校园安全点。",
    lengthPreference: "medium"
  }), buildDependencies());

  const handoff = result.prepare_response.llmHandoff;
  const promptLines = handoff.pack_authoring_prompt.selectedTemplate.promptLines.join("\n");

  assert.ok(handoff.pack_authoring_prompt.resolvedContextSlots.businessPromptBackboneSummary);
  assert.match(promptLines, /你是一位学校班主任，请给.*学生生成一条可直接发到家长群的5分钟每周重点安全提醒/);
  assert.match(promptLines, /业务主干：/);
  assert.ok(handoff.pack_authoring_prompt.businessPromptAsset.promptText.includes("请给"));
});

test("task263 原始 Prompt 资产缺失时应明确失败，不能静默退回摘要主干", async () => {
  const dependencies = buildDependencies();
  const originalContext = getActivePackContext();
  const badPackBundle = {
    ...dependencies.packBundle,
    packProfile: clone(dependencies.packBundle.packProfile)
  };
  badPackBundle.packProfile.trAuthoringPrompt = clone(badPackBundle.packProfile.trAuthoringPrompt);
  badPackBundle.packProfile.trAuthoringPrompt.businessPromptAssets.dismissal_1m = "prompts/missing-dismissal_1m.business-prompt.json";

  setActivePackContext({
    manifest: badPackBundle.manifest,
    registry: badPackBundle.registryDocument,
    packProfile: badPackBundle.packProfile,
    scenarioRegistry: badPackBundle.scenarioRegistry,
    expressionContract: badPackBundle.expressionContract,
    qualityProfile: badPackBundle.qualityProfile,
    packPolicyProfile: badPackBundle.packPolicyProfile,
    llmRoutingProfile: badPackBundle.llmRoutingProfile,
    tracewatchEvalProfile: badPackBundle.tracewatchEvalProfile,
    templateProvider: badPackBundle.templateProvider,
    runtimeExtensions: badPackBundle.runtimeExtensions,
    skillRuntime: badPackBundle.skillRuntime
  });

  try {
    await assert.rejects(
      () => recommendAndPrepare(buildInput({
        requestId: "task263_missing_asset_001",
        naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句校园安全提醒，语气自然一点，自动推荐合适主题。",
        lengthPreference: "short"
      }), {
        ...dependencies,
        packBundle: badPackBundle
      }),
      /业务原 Prompt 资产不存在|缺少 .*业务原 Prompt 资产引用/
    );
  } finally {
    setActivePackContext(originalContext);
  }
});
