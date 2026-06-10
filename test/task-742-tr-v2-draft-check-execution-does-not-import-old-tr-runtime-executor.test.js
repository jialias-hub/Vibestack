"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task_742 tr-v2 draft-check execution 不导入旧 tr 执行器或上游构建职责，也不回流业务字段", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../modules/tr-v2/run-draft-check-node.js"),
    "utf8"
  );

  for (const forbidden of [
    "executeTrustedRuntimeNode",
    "llm-node-router",
    "../tr/",
    "prepareManagedRequestV2",
    "buildActiveContextV2",
    "buildRuntimeExecutionBundleV2",
    "dismissal_1m",
    "weekly_5m",
    "holiday_30m",
    "parent_group",
    "student_oral",
    "packKind",
    "themeId",
    "audienceMode"
  ]) {
    assert.equal(source.includes(forbidden), false, `${forbidden} should not appear in draft-check execution node`);
  }
});
