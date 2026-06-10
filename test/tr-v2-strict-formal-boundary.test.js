"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const trV2Root = path.join(projectRoot, "modules", "tr-v2");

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

  for (const filePath of listJavaScriptFiles(trV2Root)) {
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

  return offenders;
}

test("tr-v2 正式源码不允许读取 RNC bundle 夹带的 Active Context", () => {
  const offenders = findOffenders([
    /runtimeExecutionBundleV2\s*\?\.\s*activeContextV2/u,
    /runtimeExecutionBundleV2\s*\.\s*activeContextV2/u,
    /\bbundle\s*\?\.\s*activeContextV2/u,
    /\bbundle\s*\.\s*activeContextV2/u,
    /\bactiveBundle\s*\?\.\s*activeContextV2/u,
    /\bactiveBundle\s*\.\s*activeContextV2/u,
    /activeContextV2\s*\?\.\s*runtimePlan/u,
    /activeContextV2\s*\.\s*runtimePlan/u
  ]);

  assert.deepEqual(offenders, []);
});

test("tr-v2 正式源码不允许保留旧链标记、默认回填和业务语义", () => {
  const offenders = findOffenders([
    /\blegacy\b/iu,
    /\bfallback\b/iu,
    /\bcompat\b/iu,
    /\bcompatibility\b/iu,
    /\bshadow\b/iu,
    /\bruntime_default\b/iu,
    /\bactivePackRuntimeContext\b/u,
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

test("tr-v2 正式目录不允许保留旧 runtime snapshot 桥文件", () => {
  assert.equal(
    fs.existsSync(path.join(trV2Root, "build-contract-runtime-snapshot.js")),
    false
  );
});
