"use strict";

const { createHermesAgentHarnessAdapter } = require("./hermes-adapter");
const { createTadNativeAgentHarnessAdapter } = require("./tad-native-adapter");

const DEFAULT_AGENT_HARNESS_KIND = "hermes";
const SUPPORTED_AGENT_HARNESS_KINDS = Object.freeze([
  DEFAULT_AGENT_HARNESS_KIND,
  "tad_native"
]);

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function resolveAgentHarnessKind(value = null) {
  const normalized = normalizeText(value).toLowerCase();
  if (normalized === "tad-native" || normalized === "native") {
    return "tad_native";
  }
  return normalized || DEFAULT_AGENT_HARNESS_KIND;
}

function buildExecutionHarnessDescriptor(adapter = {}, harnessKind = DEFAULT_AGENT_HARNESS_KIND) {
  return compactObject({
    schemaVersion: "tad_os_agent_harness_execution_v1",
    kernelKind: "tad_core_agent_kernel",
    kernelOwner: "tad_os",
    orchestrationOwner: "tad_core_agent_kernel",
    selectionMode: "adapter_registry",
    harnessKind: resolveAgentHarnessKind(harnessKind),
    adapterKind: normalizeText(adapter.adapterKind) || null,
    executorFamily: normalizeText(adapter.executorFamily) || null,
    transport: normalizeText(adapter.transport) || null,
    executionOwner: normalizeText(adapter.executionOwner) || null,
    canInjectToolsets: adapter.canInjectToolsets === true
  });
}

function wrapAdapter(adapter, harnessKind = DEFAULT_AGENT_HARNESS_KIND) {
  const executionHarness = buildExecutionHarnessDescriptor(adapter, harnessKind);
  return {
    ...adapter,
    harnessKind,
    executionHarness,
    async runTask(taskExecution = {}) {
      const result = await adapter.runTask(taskExecution);
      return {
        ...result,
        executionHarness
      };
    }
  };
}

function createAgentHarnessAdapter({
  harnessKind = DEFAULT_AGENT_HARNESS_KIND,
  hermesClient = null,
  tadNativeClient = null
} = {}) {
  const resolvedKind = resolveAgentHarnessKind(harnessKind);
  if (resolvedKind === "hermes") {
    return wrapAdapter(createHermesAgentHarnessAdapter({
      client: hermesClient
    }), resolvedKind);
  }
  if (resolvedKind === "tad_native") {
    return wrapAdapter(createTadNativeAgentHarnessAdapter({
      client: tadNativeClient
    }), resolvedKind);
  }
  throw new Error(`unsupported_agent_harness_kind:${resolvedKind}`);
}

module.exports = {
  DEFAULT_AGENT_HARNESS_KIND,
  SUPPORTED_AGENT_HARNESS_KINDS,
  buildExecutionHarnessDescriptor,
  createAgentHarnessAdapter,
  resolveAgentHarnessKind
};
