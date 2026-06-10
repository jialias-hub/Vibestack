"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("runtime-v2 orchestrator 不再向 active-context-v2 传旧上下文或旁路正式对象", () => {
  const filePath = path.join(process.cwd(), "modules", "runtime-v2", "orchestrator.js");
  const source = fs.readFileSync(filePath, "utf8");
  const callMatch = source.match(/const activeContextV2 = buildActiveContextV2\(\{[\s\S]*?\n    \}\);/);

  assert.ok(callMatch, "未找到 buildActiveContextV2 调用片段");
  assert.doesNotMatch(callMatch[0], /activePackRuntimeContext/);
  assert.doesNotMatch(callMatch[0], /factAdmissionSnapshot/);
  assert.doesNotMatch(callMatch[0], /generationObligations/);
  assert.doesNotMatch(callMatch[0], /validationObligations/);
  assert.doesNotMatch(callMatch[0], /factRequirements/);
  assert.doesNotMatch(callMatch[0], /packRuntimePolicy/);
  assert.doesNotMatch(source, /buildMainChainActiveContextInputs\(/);
});
