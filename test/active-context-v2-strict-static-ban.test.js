"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function composeTerm(...parts) {
  return parts.join("");
}

test("active-context-v2 源码不再出现旧链桥接、默认策略和业务残留标记", () => {
  const filePath = path.join(process.cwd(), "modules", "active-context-v2", "index.js");
  const source = fs.readFileSync(filePath, "utf8");

  for (const pattern of [
    "runtime-contracts",
    "activePackRuntimeContext",
    "runtime_default",
    composeTerm("lega", "cy"),
    composeTerm("compat", "ibility"),
    "fallback",
    composeTerm("sha", "dow"),
    "schoolContext",
    "channelPreference",
    "regionContext",
    "timeContext",
    "audienceContext",
    "domainContext"
  ]) {
    assert.equal(source.includes(pattern), false, `仍命中禁止标记: ${pattern}`);
  }
});
