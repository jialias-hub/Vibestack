"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task_557 tr-v2 payload builder 不写 School 业务硬编码分支", () => {
  const files = [
    "../modules/tr-v2/build-first-draft-prompt-payload.js",
    "../modules/tr-v2/run-first-draft-node.js",
    "../modules/tr-v2/runtime-diagnostics.js"
  ];

  for (const relativePath of files) {
    const source = fs.readFileSync(path.resolve(__dirname, relativePath), "utf8");
    assert.equal(/dismissal_1m|weekly_5m|holiday_30m|放学前|家长|同学们|traffic_safety|food_safety/.test(source), false, `${relativePath} 不应包含业务语义硬编码`);
  }
});
