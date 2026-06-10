"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task_578 tr-v2 model message builder 不含业务特判分支", () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, "../modules/tr-v2/build-first-draft-model-message-contract.js"),
    "utf8"
  );

  assert.equal(/dismissal_1m|weekly_5m|holiday_30m|national_security|weather|放学前|家长|同学们/.test(source), false);
});
