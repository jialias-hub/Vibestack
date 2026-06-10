"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task_731 tr-v2 formal path 不包含 pack gating 与具体业务分支", () => {
  const scanDirs = [
    path.join(__dirname, "../modules/tr-v2"),
    path.join(__dirname, "../modules/runtime-v2")
  ];
  const files = scanDirs.flatMap((dir) => readJavaScriptFiles(dir));
  const source = files.map((file) => fs.readFileSync(file, "utf8")).join("\n");

  for (const forbidden of [
    "dismissal_1m",
    "weekly_5m",
    "holiday_30m",
    "parent_group",
    "student_oral",
    "packKind",
    "themeId",
    "audienceMode"
  ]) {
    assert.equal(source.includes(forbidden), false, `${forbidden} should not appear in tr-v2/runtime-v2 formal path`);
  }
});

function readJavaScriptFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return readJavaScriptFiles(fullPath);
    }
    return entry.isFile() && entry.name.endsWith(".js") ? [fullPath] : [];
  });
}
