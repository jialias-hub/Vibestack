"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function composeTerm(...parts) {
  return parts.join("");
}

test("task_763 active-context-v2 正式源码不再暴露旧兼容字段", () => {
  const filePath = path.join(process.cwd(), "modules", "active-context-v2", "index.js");
  const source = fs.readFileSync(filePath, "utf8");

  for (const pattern of [
    composeTerm("compat", "ibility"),
    composeTerm("lega", "cy"),
    "compiledGenerationTaskPlan",
    "packKind",
    "themeId",
    "audienceMode"
  ]) {
    assert.equal(source.includes(pattern), false, `仍命中禁止字段: ${pattern}`);
  }
});
