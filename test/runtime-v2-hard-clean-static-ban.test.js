"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const RUNTIME_V2_DIR = path.resolve(__dirname, "../modules/runtime-v2");
const FORBIDDEN_PATTERN = /school_safety|SCHOOL_SAFETY|schoolStage|gradeDetail|gradeConsumptionBand|audienceDepth|campusCode|campusLocale|anti_drowning|kindergarten|grade_(?:[1-9]|1[0-2])\b/u;

function collectFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(target));
      continue;
    }
    files.push(target);
  }

  return files;
}

test("runtime-v2 全目录不再出现 School 业务语义和命名", () => {
  const offenders = collectFiles(RUNTIME_V2_DIR).filter((filePath) => {
    const source = fs.readFileSync(filePath, "utf8");
    return FORBIDDEN_PATTERN.test(source);
  });

  assert.deepEqual(offenders, []);
});
