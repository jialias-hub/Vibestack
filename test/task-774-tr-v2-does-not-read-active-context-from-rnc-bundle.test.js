"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task_774 tr-v2 不从 RNC bundle 旁路读取 activeContextV2", () => {
  const trV2Dir = path.resolve(__dirname, "../modules/tr-v2");
  const files = fs.readdirSync(trV2Dir)
    .filter((name) => name.endsWith(".js"))
    .map((name) => path.join(trV2Dir, name));
  const forbiddenTokens = [
    "runtimeExecutionBundleV2?.activeContextV2",
    "runtimeExecutionBundleV2.activeContextV2",
    "bundle?.activeContextV2",
    "bundle.activeContextV2",
    "activeBundle?.activeContextV2",
    "activeBundle.activeContextV2",
    "formalBundle?.activeContextV2",
    "formalBundle.activeContextV2"
  ];

  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    for (const token of forbiddenTokens) {
      assert.equal(source.includes(token), false, `${file} 不应包含 ${token}`);
    }
  }
});
