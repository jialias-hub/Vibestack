"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = "/Users/rick/.codex/worktrees/tad-os-runtime";

test("task_754 TR-v2 formal execution 不再调用 old TR 执行模块", () => {
  const files = [
    "modules/tr-v2/orchestrator.js",
    "modules/tr-v2/run-first-draft-node.js",
    "modules/tr-v2/run-draft-check-node.js",
    "modules/tr-v2/run-repair-node.js",
    "modules/tr-v2/run-finisher-node.js"
  ];
  const forbiddenTerms = [
    "require(\"../tr/",
    "require('../tr/",
    "executeTrustedRuntimeNode",
    "runDraftCheck(",
    "runRepairExecution(",
    "shouldApplyProductionFinisher(",
    "tryApplyProductionFinisher(",
    "buildDraftCheckRequestFromHandoff(",
    "buildRepairPayloadForMode(",
    "buildTrustedGuardrailDecision(",
    "buildDeliveryCandidateCheck(",
    "prefetchSemanticAssistRuntime(",
    "llm-node-router",
    "draft-checker",
    "repair-executor",
    "production-finisher"
  ];

  for (const relativeFile of files) {
    const source = fs.readFileSync(path.join(projectRoot, relativeFile), "utf8");
    for (const forbiddenTerm of forbiddenTerms) {
      assert.equal(
        source.includes(forbiddenTerm),
        false,
        `${relativeFile} 不应包含 old TR 执行依赖：${forbiddenTerm}`
      );
    }
  }
});
