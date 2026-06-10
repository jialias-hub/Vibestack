"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");

function listJavaScriptFiles(relativeRoot) {
  const absoluteRoot = path.join(projectRoot, relativeRoot);
  const files = [];
  const queue = [absoluteRoot];

  while (queue.length > 0) {
    const current = queue.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const entryPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        queue.push(entryPath);
        continue;
      }
      if (entry.isFile() && entry.name.endsWith(".js")) {
        files.push(entryPath);
      }
    }
  }

  return files;
}

test("task_758 runtime-v2 与 tr-v2 正式源码不再 import old tr", () => {
  const targetFiles = [
    ...listJavaScriptFiles("modules/runtime-v2"),
    ...listJavaScriptFiles("modules/tr-v2")
  ];
  const offenders = [];

  for (const filePath of targetFiles) {
    const source = fs.readFileSync(filePath, "utf8");
    if (/modules\/tr\/|\.{2}\/tr\//u.test(source)) {
      offenders.push(path.relative(projectRoot, filePath));
    }
  }

  assert.deepEqual(offenders, []);

  const serverSource = fs.readFileSync(path.join(projectRoot, "api", "server.js"), "utf8");
  assert.equal(
    serverSource.includes('validatePrepareRequest } = require("../modules/tr/contracts")')
      || serverSource.includes('validatePrepareRequest } = require(\'../modules/tr/contracts\')'),
    false
  );
  assert.equal(
    serverSource.includes('require("../modules/tr/session-store")')
      || serverSource.includes("require('../modules/tr/session-store')"),
    false
  );
});
