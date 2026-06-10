"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function composeTerm(...parts) {
  return parts.join("");
}

function listJsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listJsFiles(fullPath));
      continue;
    }
    if (entry.isFile() && fullPath.endsWith(".js")) {
      results.push(fullPath);
    }
  }
  return results;
}

test("pma-v2 源码不再出现业务残留、兼容桥接与旧链依赖标记", () => {
  const baseDir = path.join(process.cwd(), "modules", "pma-v2");
  const source = listJsFiles(baseDir)
    .map((filePath) => fs.readFileSync(filePath, "utf8"))
    .join("\n");

  for (const pattern of [
    "schoolContext",
    "schoolStage",
    "gradeDetail",
    "campusLocale",
    "channelPreference",
    "deliveryTargetRef",
    "audienceTargetRef",
    "timeContext",
    "regionScope",
    "targetRegion",
    "providerResolvedRegion",
    "runtime-contracts",
    composeTerm("compat", "ibility"),
    "fallback",
    composeTerm("sha", "dow"),
    composeTerm("lega", "cy"),
    "audienceContext",
    "domainContext",
    "regionDecision"
  ]) {
    assert.equal(source.includes(pattern), false, `仍命中禁止标记: ${pattern}`);
  }
});
