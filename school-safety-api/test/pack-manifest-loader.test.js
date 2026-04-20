const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const {
  loadPackManifest,
  loadCapabilityRegistry,
  loadPackProfile,
  loadScenarioRegistry,
  loadExpressionContract,
  loadRuleLibrary,
  loadTimeFactSource,
  loadCityPackAssets,
  loadDistrictPackAssets
} = require("../modules/tr/loaders");
const { getCompressedRequiredPointText } = require("../modules/tr/short-channel-policy");
const { getSupportedScenarios, getSupportedIntentGoals } = require("../modules/tr/contracts");
const { getActivePackContext } = require("../modules/tr/pack-execution-context");

const projectRoot = path.resolve(__dirname, "..");

test("manifest 驱动加载应装载当前 Pack 资产、能力声明与运行时注入", () => {
  const manifest = loadPackManifest(projectRoot);
  const registry = loadCapabilityRegistry(projectRoot);
  const packProfile = loadPackProfile(projectRoot);
  const scenarioRegistry = loadScenarioRegistry(projectRoot);
  const expressionContract = loadExpressionContract(projectRoot);
  const ruleLibrary = loadRuleLibrary(projectRoot);
  const timeFactSource = loadTimeFactSource(projectRoot);
  const cityPackAssets = loadCityPackAssets(projectRoot);
  const districtPackAssets = loadDistrictPackAssets(projectRoot);
  const activePackContext = getActivePackContext();

  assert.equal(manifest.packId, "school_safety_default_pack");
  assert.equal(manifest.ruleLibrary.defaultRef, "asset.rule_library.v0");
  assert.equal(manifest.assetRefs.scenarioRegistry, "asset.scenario_registry.v1");
  assert.equal(manifest.assetRefs.expressionContract, "asset.expression_contract.v1");
  assert.ok((registry.capabilities || []).some((item) => item.capabilityId === "capability.template_provider.school_safety"));
  assert.ok((registry.capabilities || []).some((item) => item.capabilityId === "asset.scenario_registry.v1"));
  assert.ok((registry.capabilities || []).some((item) => item.capabilityId === "asset.expression_contract.v1"));
  assert.deepEqual(packProfile.supportedScenarios, [
    "anti_drowning",
    "anti_bullying",
    "traffic_safety",
    "extreme_weather_general_safety",
    "fire_emergency_safety",
    "food_safety",
    "home_safety",
    "holiday_travel_safety",
    "activity_sports_safety"
  ]);
  assert.equal(packProfile.scenarioRegistryRef, "asset.scenario_registry.v1");
  assert.equal(packProfile.expressionContractRef, "asset.expression_contract.v1");
  assert.equal(scenarioRegistry.schemaVersion, "school_safety_scenario_registry_v1");
  assert.equal(expressionContract.schemaVersion, "school_safety_1530_expression_contract_v1");
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "anti_drowning")?.maturity, "L4");
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "traffic_safety")?.maturity, "L3");
  assert.equal(
    scenarioRegistry.scenarios.find((item) => item.scenarioId === "extreme_weather_general_safety")?.maturity,
    "L3"
  );
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "fire_emergency_safety")?.maturity, "L3");
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "fire_emergency_safety")?.runtimeSupported, true);
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "food_safety")?.maturity, "L3");
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "food_safety")?.runtimeSupported, true);
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "home_safety")?.maturity, "L3");
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "home_safety")?.runtimeSupported, true);
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "holiday_travel_safety")?.maturity, "L3");
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "holiday_travel_safety")?.runtimeSupported, true);
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "activity_sports_safety")?.maturity, "L3");
  assert.equal(scenarioRegistry.scenarios.find((item) => item.scenarioId === "activity_sports_safety")?.runtimeSupported, true);
  assert.equal(
    expressionContract.contracts.dismissal_1m.voice.styleGoal,
    "像老师在家长群发的正式提醒，清楚自然、可直接发布，不像正式通知"
  );
  assert.ok(expressionContract.contracts.weekly_5m.bannedPatterns.includes("根据学校工作安排"));
  assert.equal(packProfile.trContextBrief.schemaVersion, "school_safety_tr_context_brief_v1");
  assert.equal(packProfile.trAuthoringPrompt.schemaVersion, "school_safety_tr_authoring_prompt_v1");
  assert.equal(packProfile.trContextBrief.gradeMappings.grade_2.gradeLabel, "二年级");
  assert.equal(packProfile.trContextBrief.timeWindowMappings.dismissal_window.timeWindowLabel, "放学前");
  assert.equal(packProfile.trContextBrief.defaultPackKindByTimeSlot.weekly_window, "weekly_5m");
  assert.equal(packProfile.trContextBrief.packKindProfiles.weekly_5m.targetWordLimit, 220);
  assert.equal(packProfile.trAuthoringPrompt.authoringPromptTemplates.dismissal_1m.slotSequence[0], "salutation");
  assert.ok(packProfile.trAuthoringPrompt.outputFormatRules.weekly_5m.forbiddenStyleHints.includes("本周复盘"));
  assert.ok(packProfile.trAuthoringPrompt.outputFormatRules.weekly_5m.bodyGuardrails.keepInMetadataOnly.includes("secondaryWatchlist"));
  assert.equal(packProfile.pde.themes.find((item) => item.theme === "holiday_travel_safety")?.defaultPackKind, "holiday_30m");
  assert.equal(packProfile.pde.themes.find((item) => item.theme === "activity_sports_safety")?.defaultPackKind, "dismissal_1m");
  assert.ok(packProfile.trAuthoringPrompt.repairStrategies.holiday_30m.repairPriority.includes("先补五段结构"));
  assert.ok(getSupportedScenarios().has("anti_drowning"));
  assert.ok(getSupportedIntentGoals().has("generate_safety_notice"));
  assert.equal(getCompressedRequiredPointText("anti_drowning.parent_guardianship", "fallback"), "家长假期看护不离人");
  assert.ok(ruleLibrary.compileOrder.includes("official_meta_rules"));
  assert.ok(String(timeFactSource.schemaVersion || "").startsWith("school_safety_time_fact_source_v1"));
  assert.ok(cityPackAssets.length >= 6);
  assert.ok(districtPackAssets.length >= 7);
  assert.equal(activePackContext.manifest.packId, "school_safety_default_pack");
  assert.ok(activePackContext.templateProvider);
  assert.ok(activePackContext.runtimeExtensions.length >= 1);
  assert.equal(activePackContext.scenarioRegistry.schemaVersion, "school_safety_scenario_registry_v1");
  assert.equal(activePackContext.expressionContract.schemaVersion, "school_safety_1530_expression_contract_v1");
});
