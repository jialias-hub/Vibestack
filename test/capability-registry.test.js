const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

test("capability registry 应支持按能力键查找、按 capabilityId 解析与运行时注册", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const capabilityRegistry = packBundle.capabilityRegistry;

  const pdeNodes = capabilityRegistry.findByKey("pde.intent_normalizer");
  const trVariants = capabilityRegistry.resolveAssetJson("capability.tr.short_channel_variants.school_safety");
  const skillManifest = capabilityRegistry.resolveSkillManifest("capability.skill.mock_context_probe.v1");

  assert.equal(pdeNodes.length, 1);
  assert.equal(pdeNodes[0].implementationRef, "modules/pma/llm-intent-normalizer.js");
  assert.equal(trVariants["anti_drowning.parent_guardianship"][0], "家长假期看护不离人");
  assert.equal(skillManifest.skillId, "mock_context_probe");
  assert.ok(skillManifest.hookBindings["tr.repair"]);
  assert.equal(capabilityRegistry.getSkillCapabilities().some((item) => item.capabilityId === "capability.skill.mock_context_probe.v1"), true);
  assert.equal(capabilityRegistry.getSkillCapabilities().some((item) => item.capabilityId === "capability.skill.external_tracewatch_probe.v1"), true);

  capabilityRegistry.registerCapability({
    capabilityId: "capability.test.custom_probe",
    capabilityKey: "test.custom_probe",
    capabilityType: "probe",
    ownerLayer: "PDE",
    status: "active",
    version: "v1"
  });

  assert.equal(capabilityRegistry.get("capability.test.custom_probe").capabilityType, "probe");
  assert.equal(capabilityRegistry.findByKey("test.custom_probe").length, 1);
});
