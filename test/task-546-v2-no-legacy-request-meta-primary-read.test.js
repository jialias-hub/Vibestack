"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const v2Files = [
  "modules/pma-v2/index.js",
  "modules/pma-v2/normalize-request.js",
  "modules/pma-v2/resolve-pack-selection.js",
  "modules/pma-v2/build-request-adaptation.js",
  "modules/active-context-v2/index.js",
  "modules/rnc-v2/index.js",
  "modules/tr-v2/prepare-runtime-session.js",
  "modules/tr-v2/run-first-draft-node.js",
  "modules/tr-v2/run-draft-check-node.js",
  "modules/tr-v2/run-repair-node.js",
  "modules/tr-v2/run-finisher-node.js",
  "modules/tr-v2/runtime-diagnostics.js"
];

test("task_546 v2 主路径不把 request_meta 作为 primary source", () => {
  for (const relativePath of v2Files) {
    const absolutePath = path.resolve(__dirname, "..", relativePath);
    const content = fs.readFileSync(absolutePath, "utf8");
    assert.equal(/\brequest_meta\b/.test(content), false, `${relativePath} 不应读取 request_meta`);
  }
});
