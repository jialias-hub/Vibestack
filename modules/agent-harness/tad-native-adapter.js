"use strict";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function buildTadNativeAdapterRequest(taskExecution = {}) {
  const executionRequest = taskExecution.executionRequest || {};
  const requestSummary = taskExecution.requestSummary || {};
  return compactObject({
    schemaVersion: "tad_os_native_agent_execution_request_v1",
    taskType: normalizeText(taskExecution.taskType) || null,
    roleProfile: normalizeText(taskExecution.taskDefinition?.profile || executionRequest.roleProfile) || null,
    requestSummary,
    taskContract: taskExecution.taskContract || null,
    compiledContext: taskExecution.compiledContext || null,
    executionRequest: compactObject({
      roleProfile: normalizeText(executionRequest.roleProfile) || null,
      prompt: executionRequest.prompt || null,
      modelConfig: executionRequest.modelConfig || null,
      modelStrategy: executionRequest.modelStrategy || null,
      toolsets: executionRequest.toolsets || null,
      timeoutMs: Number.isFinite(Number(executionRequest.timeoutMs)) ? Number(executionRequest.timeoutMs) : null
    })
  });
}

function createTadNativeAgentHarnessAdapter({ client } = {}) {
  return {
    harnessKind: "tad_native",
    adapterKind: "tad_native",
    executorFamily: "native_executor",
    transport: "in_process",
    executionOwner: "tad_native_executor",
    canInjectToolsets: true,
    async getHealth() {
      if (!client || typeof client.getHealth !== "function") {
        throw new Error("missing_tad_native_client");
      }
      return client.getHealth();
    },
    async getProfiles() {
      if (!client || typeof client.getProfiles !== "function") {
        throw new Error("missing_tad_native_client");
      }
      return client.getProfiles();
    },
    async runTask(taskExecution = {}) {
      if (!client || typeof client.runTask !== "function") {
        throw new Error("missing_tad_native_client");
      }
      const adapterRequest = buildTadNativeAdapterRequest(taskExecution);
      const adapterResponse = await client.runTask(adapterRequest);
      return {
        adapterKind: "tad_native",
        adapterRequest,
        adapterResponse,
        finalResponseText: normalizeText(adapterResponse?.finalResponse) || null,
        finalResponseJson: adapterResponse?.finalResponseJson || null
      };
    }
  };
}

module.exports = {
  buildTadNativeAdapterRequest,
  createTadNativeAgentHarnessAdapter
};
