"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const projectRoot = path.resolve(__dirname, "..");
const logPath = process.env.T171A_PROBE_LOG_PATH
  || path.join(projectRoot, "test-results", "task-171a-runtime-probe.jsonl");
const WRAPPED = Symbol.for("task171a.runtimeProbeWrapped");

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function guessRequestId(value, depth = 0) {
  if (!value || depth > 3) {
    return null;
  }
  if (typeof value !== "object") {
    return null;
  }
  if (typeof value.requestId === "string" && value.requestId) {
    return value.requestId;
  }
  if (typeof value.request_id === "string" && value.request_id) {
    return value.request_id;
  }
  if (value.requestMeta) {
    const hit = guessRequestId(value.requestMeta, depth + 1);
    if (hit) {
      return hit;
    }
  }
  if (value.request_meta) {
    const hit = guessRequestId(value.request_meta, depth + 1);
    if (hit) {
      return hit;
    }
  }
  if (value.request) {
    const hit = guessRequestId(value.request, depth + 1);
    if (hit) {
      return hit;
    }
  }
  if (value.handoffRecord) {
    const hit = guessRequestId(value.handoffRecord, depth + 1);
    if (hit) {
      return hit;
    }
  }
  if (value.handoff) {
    const hit = guessRequestId(value.handoff, depth + 1);
    if (hit) {
      return hit;
    }
  }
  if (value.managedRequestV2) {
    const hit = guessRequestId(value.managedRequestV2, depth + 1);
    if (hit) {
      return hit;
    }
  }
  if (value.activeContextV2) {
    const hit = guessRequestId(value.activeContextV2, depth + 1);
    if (hit) {
      return hit;
    }
  }
  if (value.runtimeExecutionBundleV2?.activeContextV2) {
    const hit = guessRequestId(value.runtimeExecutionBundleV2.activeContextV2, depth + 1);
    if (hit) {
      return hit;
    }
  }
  for (const candidate of Object.values(value)) {
    const hit = guessRequestId(candidate, depth + 1);
    if (hit) {
      return hit;
    }
  }
  return null;
}

function writeProbeEvent(payload) {
  try {
    ensureDir(logPath);
    fs.appendFileSync(logPath, `${JSON.stringify(payload)}\n`, "utf8");
  } catch (error) {
    // 诊断脚本不能影响主服务。
  }
}

function wrapFunction(target, functionName, moduleLabel) {
  if (!target || typeof target[functionName] !== "function") {
    return;
  }
  const original = target[functionName];
  if (original[WRAPPED]) {
    return;
  }

  function wrappedFunction(...args) {
    const requestId = guessRequestId(args[0]) || guessRequestId(args[1]) || null;
    writeProbeEvent({
      schemaVersion: "task_171a_runtime_probe_event_v1",
      ts: new Date().toISOString(),
      pid: process.pid,
      module: moduleLabel,
      functionName,
      requestId
    });
    return original.apply(this, args);
  }

  wrappedFunction[WRAPPED] = true;
  target[functionName] = wrappedFunction;
}

const wrapTargets = new Map([
  [
    path.join(projectRoot, "modules/tr/orchestrator.js"),
    {
      label: "modules/tr/orchestrator.js",
      functions: ["prepareSession", "runTrustedRuntimeMainChain"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr/llm-handoff-builder.js"),
    {
      label: "modules/tr/llm-handoff-builder.js",
      functions: ["buildLlmHandoff"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr/draft-checker.js"),
    {
      label: "modules/tr/draft-checker.js",
      functions: ["runDraftCheck"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr/repair-executor.js"),
    {
      label: "modules/tr/repair-executor.js",
      functions: ["runRepairExecution"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr/production-finisher.js"),
    {
      label: "modules/tr/production-finisher.js",
      functions: ["shouldApplyProductionFinisher", "tryApplyProductionFinisher"]
    }
  ],
  [
    path.join(projectRoot, "modules/runtime-v2/orchestrator.js"),
    {
      label: "modules/runtime-v2/orchestrator.js",
      functions: ["buildRuntimeV2ShadowPreparePayload", "buildRuntimeV2FormalMainlinePrepare"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr-v2/orchestrator.js"),
    {
      label: "modules/tr-v2/orchestrator.js",
      functions: ["buildRuntimeV2ShadowChain", "runRuntimeV2FormalMainlineChain"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr-v2/prepare-runtime-session.js"),
    {
      label: "modules/tr-v2/prepare-runtime-session.js",
      functions: ["prepareRuntimeSession"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr-v2/load-runtime-execution-bundle.js"),
    {
      label: "modules/tr-v2/load-runtime-execution-bundle.js",
      functions: ["loadRuntimeExecutionBundle"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr-v2/run-first-draft-node.js"),
    {
      label: "modules/tr-v2/run-first-draft-node.js",
      functions: ["runFirstDraftNode"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr-v2/run-draft-check-node.js"),
    {
      label: "modules/tr-v2/run-draft-check-node.js",
      functions: ["runDraftCheckNode"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr-v2/run-repair-node.js"),
    {
      label: "modules/tr-v2/run-repair-node.js",
      functions: ["runRepairNode"]
    }
  ],
  [
    path.join(projectRoot, "modules/tr-v2/run-finisher-node.js"),
    {
      label: "modules/tr-v2/run-finisher-node.js",
      functions: ["runFinisherNode"]
    }
  ]
]);

const originalLoad = Module._load;

Module._load = function patchedLoad(request, parent, isMain) {
  const loaded = originalLoad.apply(this, arguments);

  try {
    const resolved = Module._resolveFilename(request, parent, isMain);
    const config = wrapTargets.get(resolved);
    if (config && loaded && typeof loaded === "object") {
      for (const functionName of config.functions) {
        wrapFunction(loaded, functionName, config.label);
      }
    }
  } catch (error) {
    // 忽略探针自身解析异常。
  }

  return loaded;
};

writeProbeEvent({
  schemaVersion: "task_171a_runtime_probe_boot_v1",
  ts: new Date().toISOString(),
  pid: process.pid,
  module: "preload",
  functionName: "boot",
  requestId: null
});
