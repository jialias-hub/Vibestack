"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function composeTerm(...parts) {
  return parts.join("");
}

const RUNTIME_V2_DIR = path.resolve(__dirname, "../modules/runtime-v2");
const FORBIDDEN_PATTERN = new RegExp(
  [
    "\\brequest_meta\\b",
    "\\bfallback\\b",
    "\\bbridge\\b",
    "\\bhandoffId\\b",
    "\\bDEFAULT_HANDOFF_TTL_MS\\b",
    "\\bREQUEST_SCHEMA_VERSION_V0\\b",
    `\\b${composeTerm("sha", "dowed")}\\b`,
    "\\bDEFAULT_FAILURE_POLICY\\b",
    "\\bDEFAULT_RECOVERY_POLICY\\b",
    "\\bv0_compat\\b",
    "\\bruntime_rule_library_v0\\b",
    "\\bDEFAULT_TRUSTED_HOST_SUFFIXES\\b",
    "\\bSUPPORTED_FACT_TYPES\\b",
    "\\bdowngrade_to_static_notice\\b"
  ].join("|"),
  "u"
);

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

test("runtime-v2 全目录不再出现 request_meta、桥接残留与默认策略残留", () => {
  const offenders = collectFiles(RUNTIME_V2_DIR).filter((filePath) => {
    const source = fs.readFileSync(filePath, "utf8");
    return FORBIDDEN_PATTERN.test(source);
  });

  assert.deepEqual(offenders, []);
});
