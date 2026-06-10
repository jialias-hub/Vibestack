"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const RUNTIME_V2_ROOT = path.join(process.cwd(), "modules", "runtime-v2");

function readRuntimeFile(fileName) {
  return fs.readFileSync(path.join(RUNTIME_V2_ROOT, fileName), "utf8");
}

function runtimeFileExists(fileName) {
  return fs.existsSync(path.join(RUNTIME_V2_ROOT, fileName));
}

test("runtime-v2 外围旧执行器文件已经从正式目录移除", () => {
  for (const removedFile of [
    "dynamic-fact-detector.js",
    "loaders.js",
    "runtime-execution-plan-policy-projection.js",
    "skill-runtime.js",
    path.join("prepare-core", "rule-asset-normalizer.js"),
    path.join("prepare-core", "rule-resolver.js"),
    path.join("prepare-core", "fact-resolver.js"),
    path.join("prepare-core", "session-builder.js"),
    path.join("prepare-core", "short-channel-policy.js"),
    path.join("prepare-core", "template-resolver.js")
  ]) {
    assert.equal(runtimeFileExists(removedFile), false, `runtime-v2 仍保留旧执行器: ${removedFile}`);
  }
});

test("runtime-v2 剩余文件不再暴露旧规则、旧模板、旧技能运行入口", () => {
  const source = [
    "index.js",
    "orchestrator.js",
    "pack-registry.js",
    "capability-registry.js",
    "session-store.js",
    "dynamic-fact-verification-executor.js",
    "formal-response-sanitizer.js"
  ].map(readRuntimeFile).join("\n");

  for (const pattern of [
    "prepare-core",
    "ruleLibrary",
    "templateProvider",
    "runtimeExtensions",
    "skillRuntime",
    "defaultRef",
    "activePackContext",
    "requestCompiler",
    "audienceMaterialPolicy",
    "ark.cn-beijing.volces.com",
    "doubao",
    "TR_FIRST_DRAFT_MODEL_API_KEY",
    "TR_REPAIR_MODEL_API_KEY",
    "ARK_API_KEY",
    "resolveImplementation",
    "resolveSkillManifest",
    "getSkillCapabilities",
    "implementationRef"
  ]) {
    assert.equal(source.includes(pattern), false, `runtime-v2 仍命中旧外围口径: ${pattern}`);
  }
});
