"use strict";

const {
  buildTrustControlContract,
  buildModelGovernancePolicy,
  validateModelOutput
} = require("./model-governance");
const { buildExecutionGovernanceFeedback } = require("./governance-feedback");
const { normalizeTaskFinalResponseJson } = require("./governance-review");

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

function countTopLevelFields(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? Object.keys(value).length
    : null;
}

function buildAgentTaskExecutionResult({
  taskExecution = {},
  adapterRunResult = {}
} = {}) {
  const normalizedFinalResponseJson = normalizeTaskFinalResponseJson(
    taskExecution,
    adapterRunResult.finalResponseJson || null
  );
  const governancePolicy = buildModelGovernancePolicy(taskExecution);
  const trustControlContract = buildTrustControlContract(taskExecution);
  const outputValidation = validateModelOutput({
    taskExecution,
    finalResponseText: adapterRunResult.finalResponseText,
    finalResponseJson: normalizedFinalResponseJson
  });
  const governanceFeedback = buildExecutionGovernanceFeedback({
    taskType: normalizeText(taskExecution.taskType) || null,
    roleProfile: normalizeText(taskExecution.taskDefinition?.profile) || null,
    finalResponseJson: normalizedFinalResponseJson,
    governance: {
      policy: governancePolicy,
      outputValidation
    }
  }, taskExecution);
  return {
    schemaVersion: "tad_os_agent_task_execution_result_v1",
    ok: outputValidation.accepted,
    adapterKind: normalizeText(adapterRunResult.adapterKind) || null,
    executionHarness: adapterRunResult.executionHarness || null,
    taskType: normalizeText(taskExecution.taskType) || null,
    roleProfile: normalizeText(taskExecution.taskDefinition?.profile) || null,
    requestSummary: taskExecution.requestSummary || null,
    executionRequest: taskExecution.executionRequest || null,
    adapterRequest: adapterRunResult.adapterRequest || null,
    adapterResponse: adapterRunResult.adapterResponse || null,
    responseMeta: compactObject({
      model: normalizeText(adapterRunResult.adapterResponse?.model) || null,
      providerKind: normalizeText(
        adapterRunResult.adapterResponse?.providerKind
        || adapterRunResult.adapterResponse?.bindingDiagnostics?.resolvedBinding?.providerKind
        || adapterRunResult.adapterRequest?.model_config?.provider_kind
      ) || null,
      bindingAppliedScopes: Array.isArray(adapterRunResult.adapterResponse?.bindingDiagnostics?.appliedScopes)
        ? adapterRunResult.adapterResponse.bindingDiagnostics.appliedScopes
        : null,
      timeoutMs: Number.isFinite(Number(adapterRunResult.adapterResponse?.bindingDiagnostics?.timeoutMs))
        ? Number(adapterRunResult.adapterResponse.bindingDiagnostics.timeoutMs)
        : null,
      finalResponseTextLength: normalizeText(adapterRunResult.finalResponseText).length || null,
      outputTopLevelFieldCount: countTopLevelFields(normalizedFinalResponseJson)
    }),
    governance: {
      schemaVersion: "tad_os_agent_governance_result_v1",
      policy: governancePolicy,
      outputValidation,
      trustDecision: outputValidation.accepted ? "accepted" : "rejected"
    },
    governanceFeedback,
    trustControlContract,
    finalResponseText: normalizeText(adapterRunResult.finalResponseText) || null,
    finalResponseJson: normalizedFinalResponseJson
  };
}

function buildWorkbenchAgentTaskResult(executionResult = null) {
  return {
    schemaVersion: "tad_os_workbench_agent_task_result_v1",
    ok: true,
    requestSummary: executionResult?.requestSummary || null,
    executionHarness: executionResult?.executionHarness || null,
    agentRequest: executionResult?.adapterRequest || null,
    agentResponse: executionResult?.adapterResponse || null,
    trustControlContract: executionResult?.trustControlContract || null,
    finalResponseJson: executionResult?.finalResponseJson || null,
    executionResult
  };
}

function buildOrchestrationStageExecutionRecord({
  stageId,
  taskType,
  executionResult = null,
  roundResults = null,
  status = "completed"
} = {}) {
  return {
    stageId,
    taskType,
    requestSummary: executionResult?.requestSummary || null,
    executionHarness: executionResult?.executionHarness || null,
    agentResponse: executionResult?.adapterResponse || null,
    trustControlContract: executionResult?.trustControlContract || null,
    finalResponseJson: executionResult?.finalResponseJson || null,
    executionResult,
    roundResults,
    status
  };
}

module.exports = {
  buildAgentTaskExecutionResult,
  buildOrchestrationStageExecutionRecord,
  buildWorkbenchAgentTaskResult
};
