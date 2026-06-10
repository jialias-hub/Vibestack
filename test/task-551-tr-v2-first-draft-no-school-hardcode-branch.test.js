"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task_551 tr-v2 first_draft builder 不写 School 专属分支", () => {
  const files = [
    "../modules/tr-v2/build-first-draft-prompt-contract.js",
    "../modules/tr-v2/run-first-draft-node.js"
  ];

  for (const relativePath of files) {
    const source = fs.readFileSync(path.resolve(__dirname, relativePath), "utf8");
    assert.equal(/dismissal_1m|weekly_5m|holiday_30m|放学前|家长|同学们/.test(source), false, `${relativePath} 不应包含 School 专属硬编码`);
  }
});
