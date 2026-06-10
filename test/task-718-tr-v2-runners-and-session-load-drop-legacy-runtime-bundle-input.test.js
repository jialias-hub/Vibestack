"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task_718 tr-v2 运行节点与 session/load 层已移除 runtimeExecutionBundle 旧输入", () => {
  const cases = [
    {
      file: "../modules/tr-v2/run-first-draft-node.js",
      signature: /function runFirstDraftNode\(\{[\s\S]*runtimeExecutionBundleV2 = null[\s\S]*\} = \{\}\)/,
      forbidden: ["runtimeExecutionBundleV2 || runtimeExecutionBundle", "runtimeExecutionBundle = null"]
    },
    {
      file: "../modules/tr-v2/run-draft-check-node.js",
      signature: /function runDraftCheckNode\(\{[\s\S]*runtimeExecutionBundleV2 = null[\s\S]*\} = \{\}\)/,
      forbidden: ["runtimeExecutionBundleV2 || runtimeExecutionBundle", "runtimeExecutionBundle = null"]
    },
    {
      file: "../modules/tr-v2/run-repair-node.js",
      signature: /function runRepairNode\(\{[\s\S]*runtimeExecutionBundleV2 = null[\s\S]*\} = \{\}\)/,
      forbidden: ["runtimeExecutionBundleV2 || runtimeExecutionBundle", "runtimeExecutionBundle = null"]
    },
    {
      file: "../modules/tr-v2/run-finisher-node.js",
      signature: /function runFinisherNode\(\{[\s\S]*runtimeExecutionBundleV2 = null[\s\S]*\} = \{\}\)/,
      forbidden: ["runtimeExecutionBundleV2 || runtimeExecutionBundle", "runtimeExecutionBundle = null"]
    },
    {
      file: "../modules/tr-v2/prepare-runtime-session.js",
      signature: /function prepareRuntimeSession\(\{[\s\S]*runtimeExecutionBundleV2 = null[\s\S]*\} = \{\}\)/,
      forbidden: ["runtimeExecutionBundle = null", "runtimeExecutionBundle?.strategyEnvelope", "runtimeExecutionBundle?.sourceRefs"]
    },
    {
      file: "../modules/tr-v2/load-runtime-execution-bundle.js",
      signature: /function loadRuntimeExecutionBundle\(\{ runtimeExecutionBundleV2 = null \} = \{\}\)/,
      forbidden: ["runtimeExecutionBundle = null", "runtimeExecutionBundleV2 || runtimeExecutionBundle", "runtimeExecutionBundle: runtimeExecutionBundle"]
    }
  ];

  for (const item of cases) {
    const content = fs.readFileSync(path.resolve(__dirname, item.file), "utf8");
    assert.match(content, item.signature, item.file);
    for (const token of item.forbidden) {
      assert.equal(content.includes(token), false, `${item.file} 不应再包含 ${token}`);
    }
  }
});
