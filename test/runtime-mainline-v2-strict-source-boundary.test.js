"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const moduleRoots = [
  "modules/pma-v2",
  "modules/active-context-v2",
  "modules/rnc-v2",
  "modules/runtime-v2",
  "modules/tr-v2"
].map((item) => path.join(projectRoot, item));

function listJavaScriptFiles(root) {
  const files = [];
  const queue = [root];

  while (queue.length > 0) {
    const current = queue.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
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

  return files.sort();
}

function findOffenders(patterns) {
  const offenders = [];

  for (const root of moduleRoots) {
    for (const filePath of listJavaScriptFiles(root)) {
      const source = fs.readFileSync(filePath, "utf8");
      const lines = source.split(/\r?\n/u);
      lines.forEach((line, index) => {
        for (const pattern of patterns) {
          if (pattern.test(line)) {
            offenders.push({
              file: path.relative(projectRoot, filePath),
              line: index + 1,
              pattern: pattern.source
            });
          }
        }
      });
    }
  }

  return offenders;
}

test("v2 正式运行链源码不允许旧链标记、默认回填和业务语义", () => {
  const offenders = findOffenders([
    /\blegacy\b/iu,
    /\bfallback\b/iu,
    /\bcompat\b/iu,
    /\bcompatibility\b/iu,
    /\bshadow\b/iu,
    /\bruntime_default\b/iu,
    /\bdefaultPack\b/u,
    /\bactivePackRuntimeContext\b/u,
    /\bsupportedPackKinds\b/u,
    /\bpackKind\b/u,
    /\bthemeId\b/u,
    /\baudienceMode\b/u,
    /\bschool\b/iu,
    /\bteacher\b/iu,
    /\bparent\b/iu,
    /\bstudent\b/iu,
    /\bholiday\b/iu,
    /\bdismissal\b/iu,
    /\btraffic\b/iu,
    /\bweather\b/iu,
    /\bweekend\b/iu,
    /\bweekly\b/iu,
    /\blocality\b/iu,
    /\bregion\b/iu,
    /\btimeContext\b/u,
    /\bcity\b/iu,
    /\bdistrict\b/iu,
    /\bprovince\b/iu,
    /\bofficialOutputChanged\b/u,
    /\bofficialFirstDraftExecution\b/u,
    /\bfirstDraftCard_proxy\b/u,
    /\bsummarizeOfficialModelFacingPayload\b/u,
    /\bsummarizeFirstDraftPayloadProxy\b/u,
    /\bcompiledGenerationTaskPlanBridgeSource\b/u,
    /\bmodelVisibleGeneration/u,
    /\btaskBriefSchemaVersion\b/u,
    /\bsceneBundle\b/u,
    /\bproductionFinisherPolicy\b/u,
    /\bproductionReadinessPolicy\b/u
  ]);

  assert.deepEqual(offenders, []);
});

test("v2 正式运行链源码不允许导入旧 PMA/TR 模块", () => {
  const offenders = findOffenders([
    /require\(["']\.\.\/pma\//u,
    /require\(["']\.\.\/tr\//u,
    /from\s+["']\.\.\/pma\//u,
    /from\s+["']\.\.\/tr\//u
  ]);

  assert.deepEqual(offenders, []);
});
