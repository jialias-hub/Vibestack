"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createCapabilityRegistry } = require("../modules/runtime-v2/capability-registry");

function buildRegistry(capability) {
  return createCapabilityRegistry({
    projectRoot: process.cwd(),
    registryDocument: {
      capabilities: [capability]
    }
  });
}

test("runtime-v2 implementation capability 必须指向仓库内精确 JS 文件", () => {
  for (const implementation of [
    { path: "/tmp/provider.js" },
    { path: "../provider.js" },
    { path: "packs/runtime/provider/" },
    { path: "packs/runtime/*.js" },
    { path: "packs/runtime/provider.json" }
  ]) {
    assert.throws(
      () => buildRegistry({
        capabilityId: `impl.boundary.${Math.random().toString(36).slice(2)}`,
        capabilityType: "implementation",
        implementation
      }),
      /精确 JS 文件/u
    );
  }

  const registry = buildRegistry({
    capabilityId: "impl.boundary.valid",
    capabilityType: "implementation",
    implementation: {
      path: "packs/runtime/provider.js"
    }
  });

  assert.equal(registry.has("impl.boundary.valid"), true);
});

test("runtime-v2 implementation capability 不能同时声明 assetRef", () => {
  assert.throws(
    () => buildRegistry({
      capabilityId: "impl.boundary.asset_ref",
      capabilityType: "implementation",
      implementation: {
        path: "packs/runtime/provider.js"
      },
      assetRef: {
        path: "packs/runtime/provider.json"
      }
    }),
    /不允许同时声明 assetRef/u
  );
});
