"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task_737 tr-v2 first-draft execution 不导入旧 tr runtime executor", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../modules/tr-v2/run-first-draft-node.js"),
    "utf8"
  );

  assert.equal(source.includes("executeTrustedRuntimeNode"), false);
  assert.equal(source.includes("llm-node-router"), false);
  assert.equal(source.includes("../tr/"), false);
});
