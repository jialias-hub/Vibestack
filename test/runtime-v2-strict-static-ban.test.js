"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function readTarget(fileName) {
  return fs.readFileSync(path.join(process.cwd(), "modules", "runtime-v2", fileName), "utf8");
}

function listRuntimeFiles() {
  const root = path.join(process.cwd(), "modules", "runtime-v2");
  return fs.readdirSync(root, { recursive: true })
    .map((entry) => String(entry))
    .filter((entry) => entry.endsWith(".js"));
}

test("runtime-v2 严格静态禁令：正式目录不得保留旧执行器和旧桥接口径", () => {
  const packRegistrySource = readTarget("pack-registry.js");
  const runtimeFiles = listRuntimeFiles();

  for (const removedFile of [
    "loaders.js",
    "skill-runtime.js",
    "runtime-execution-plan-policy-projection.js",
    path.join("prepare-core", "contracts.js"),
    path.join("prepare-core", "rule-resolver.js"),
    path.join("prepare-core", "fact-resolver.js"),
    path.join("prepare-core", "template-resolver.js"),
    path.join("prepare-core", "short-channel-policy.js"),
    path.join("prepare-core", "pack-execution-context.js")
  ]) {
    assert.equal(runtimeFiles.includes(removedFile), false, `runtime-v2 仍保留旧文件: ${removedFile}`);
  }

  for (const pattern of [
    "requestCompiler",
    "audienceMaterialPolicy",
    "templateProvider",
    "runtimeExtensions",
    "ruleLibrary",
    "defaultRef",
    "activePackContext"
  ]) {
    assert.equal(packRegistrySource.includes(pattern), false, `pack-registry 仍命中旧口径: ${pattern}`);
  }
});
