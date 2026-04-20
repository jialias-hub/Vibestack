const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

test("pack registry 应能按默认激活 Pack 统一返回 manifest、profile、quality、PDE 与 LLM refs", () => {
  clearPackRegistryCache();
  const packRegistry = getPackRegistry(projectRoot);
  const packBundle = packRegistry.getActivePack();

  assert.equal(packRegistry.getDefaultPackId(), "school_safety_default_pack");
  assert.equal(packBundle.packId, "school_safety_default_pack");
  assert.equal(packBundle.manifest.packId, "school_safety_default_pack");
  assert.equal(packBundle.packProfile.packId, "school_safety_default_pack");
  assert.equal(packBundle.packPolicyProfile.packId, "school_safety_default_pack");
  assert.equal(packBundle.llmRoutingProfile.packId, "school_safety_default_pack");
  assert.equal(packBundle.tracewatchEvalProfile.packId, "school_safety_default_pack");
  assert.equal(packBundle.scenarioRegistry.packId, "school_safety_default_pack");
  assert.equal(packBundle.expressionContract.packId, "school_safety_default_pack");
  assert.equal(packBundle.ruleAssets.defaultRef, "asset.rule_library.v0");
  assert.equal(packBundle.factAssets.factSourceRef, "asset.fact_source.v0");
  assert.equal(packBundle.packAssets.scenarioRegistryRef, "asset.scenario_registry.v1");
  assert.equal(packBundle.packAssets.expressionContractRef, "asset.expression_contract.v1");
  assert.ok(packBundle.runtimePluginRefs.includes("capability.tr.runtime_plugin.school_safety_1530"));
  assert.equal(packBundle.packPolicyProfileRef, "asset.policy_profile.v1");
  assert.deepEqual(packBundle.llmOverrideRefs, ["asset.llm_routing_profile.v1"]);
  assert.equal(packBundle.skillDeclarations[0].skillCapabilityRef, "capability.skill.mock_context_probe.v1");
  assert.equal(packBundle.skillDeclarations[1].skillCapabilityRef, "capability.skill.external_tracewatch_probe.v1");
  assert.equal(packBundle.skillRuntime.getHookBindings("pde.intent_normalizer").length, 0);
  assert.equal(packBundle.getSkillStateSnapshot().find((item) => item.capabilityRef === "capability.skill.mock_context_probe.v1")?.state, "disabled");
  assert.equal(packBundle.skillRuntime.getHookBindings("tracewatch.eval").some((item) => item.skillCapabilityRef === "capability.skill.external_tracewatch_probe.v1"), false);
  assert.equal(Array.isArray(packBundle.getSkillStateSnapshot()), true);
  assert.equal(packBundle.getSkillRuntimeGovernanceSnapshot().contracts.healthProbe.schemaVersion, "tad_skill_health_probe_contract_v1");
  assert.equal(packBundle.getSkillRuntimeGovernanceSnapshot().contracts.manualRelease.targetState, "disabled");
  assert.equal(Array.isArray(packBundle.getSkillCapabilityEntries()), true);
});
