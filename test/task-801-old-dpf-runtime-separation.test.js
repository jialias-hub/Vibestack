"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task801 旧 dpf-vnext 删除后 runtime-v2 只读取新归属的 registry 资产", () => {
  const projectRoot = process.cwd();
  const packRegistrySource = fs.readFileSync(
    path.join(projectRoot, "modules/runtime-v2/pack-registry.js"),
    "utf8"
  );
  const descriptorBundle = JSON.parse(
    fs.readFileSync(
      path.join(projectRoot, "modules/dpa/pack-registry-assets/school-safety-formal-pack-descriptor-bundle-v1.json"),
      "utf8"
    )
  );

  assert.equal(fs.existsSync(path.join(projectRoot, "modules/dpf-vnext")), false);
  assert.equal(fs.existsSync(path.join(projectRoot, "modules/dpf")), true);
  assert.equal(packRegistrySource.includes("modules/dpf-vnext"), false);
  assert.equal(
    fs.existsSync(path.join(projectRoot, "modules/dpa/pack-registry-assets/dpa-formal-pack-registry-index-v1.json")),
    true
  );
  assert.equal(descriptorBundle.schemaVersion, "dpa_formal_pack_descriptor_bundle_v1");
  assert.ok(descriptorBundle.formalPackDescriptor?.nodeBindings);
  assert.equal("llmNodeBindings" in (descriptorBundle.formalPackDescriptor || {}), false);
  assert.equal(descriptorBundle.runtimeBindingSummary?.nodeBindingCount > 0, true);

  for (const capabilityId of [
    "asset.skill_manifest.mock_context_probe.v1",
    "asset.skill_manifest.external_tracewatch_probe.v1"
  ]) {
    const capability = (descriptorBundle.capabilityRegistry?.capabilities || []).find((item) => item.capabilityId === capabilityId);
    assert.ok(capability, `缺少 capability: ${capabilityId}`);
    assert.match(
      capability.assetRef?.path || "",
      /^modules\/runtime-v2\/skill-manifests\//u
    );
  }
});
