"use strict";

const {
  buildWorkbenchTaskExecution,
  parseJsonIfPossible
} = require("../modules/agent-harness/core-kernel");
const { buildHermesAdapterRequest } = require("../modules/agent-harness/hermes-adapter");

function buildWorkbenchAgentTaskRequest(payload = {}) {
  const taskExecution = buildWorkbenchTaskExecution(payload);
  return {
    agentRequest: buildHermesAdapterRequest(taskExecution.executionRequest),
    requestSummary: taskExecution.requestSummary
  };
}

module.exports = {
  buildWorkbenchAgentTaskRequest,
  parseJsonIfPossible
};
