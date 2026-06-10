"use strict";

const {
  TASK_CONTRACT_DEFINITIONS,
  buildWorkbenchTaskContract,
  getTaskDefinition
} = require("./task-contracts");
const {
  buildWorkbenchContext,
  buildWorkbenchTaskExecution,
  parseJsonIfPossible,
  resolveWorkbenchBusinessGoal,
  resolveWorkbenchIntent
} = require("./task-runner");
const {
  CONTEXT_ASSEMBLY_POLICY_VERSION,
  getContextAssemblyPolicy
} = require("./context-assembler");
const {
  assertTrustedModelOutput,
  buildTrustControlContract,
  buildModelGovernancePolicy,
  validateModelOutput
} = require("./model-governance");
const {
  buildExecutionGovernanceFeedback,
  buildGovernanceFeedbackChain
} = require("./governance-feedback");
const {
  buildAgentTaskExecutionResult,
  buildOrchestrationStageExecutionRecord,
  buildWorkbenchAgentTaskResult
} = require("./execution-result");
const {
  buildAgentTaskWindow,
  buildFrontchainAgentTaskBus,
  buildDynamicAgentTaskWindow,
  buildAutonomousStageTaskQueue,
  buildOrchestrationContext,
  buildStageTaskPayload,
  getAutonomousStageBatchConfig,
  getOrchestrationStages,
  resolveStageRoleExecutionPlan,
  resolveAutonomousStageBatchBudget
} = require("./orchestration");

module.exports = {
  TASK_CONTRACT_DEFINITIONS,
  CONTEXT_ASSEMBLY_POLICY_VERSION,
  assertTrustedModelOutput,
  buildAgentTaskExecutionResult,
  buildAgentTaskWindow,
  buildFrontchainAgentTaskBus,
  buildDynamicAgentTaskWindow,
  buildExecutionGovernanceFeedback,
  buildGovernanceFeedbackChain,
  buildAutonomousStageTaskQueue,
  buildModelGovernancePolicy,
  buildTrustControlContract,
  buildOrchestrationStageExecutionRecord,
  buildOrchestrationContext,
  buildStageTaskPayload,
  buildWorkbenchContext,
  buildWorkbenchAgentTaskResult,
  buildWorkbenchTaskContract,
  buildWorkbenchTaskExecution,
  getContextAssemblyPolicy,
  resolveWorkbenchBusinessGoal,
  resolveWorkbenchIntent,
  getAutonomousStageBatchConfig,
  getOrchestrationStages,
  resolveStageRoleExecutionPlan,
  resolveAutonomousStageBatchBudget,
  getTaskDefinition,
  parseJsonIfPossible,
  validateModelOutput
};
