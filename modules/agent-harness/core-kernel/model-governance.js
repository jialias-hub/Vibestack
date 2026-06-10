"use strict";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactList(items = []) {
  return Array.isArray(items) ? items.filter(Boolean) : [];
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

function normalizeLlmBinding(value = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return compactObject({
    providerKind: normalizeText(value.providerKind || value.provider_kind) || null,
    providerBaseUrl: normalizeText(value.providerBaseUrl || value.provider_base_url) || null,
    providerApiKeyEnvName: normalizeText(
      value.providerApiKeyEnvName
      || value.provider_api_key_env_name
      || value.providerApiKeyEnv
      || value.provider_api_key_env
    ) || null,
    model: normalizeText(value.model) || null,
    thinkingType: normalizeText(value.thinkingType || value.thinking_type) || null
  });
}

function countPolicyContextItems(compiledContext = {}) {
  const sampleContexts = compiledContext.policyContext?.sampleContexts;
  if (Array.isArray(sampleContexts)) {
    return sampleContexts.length;
  }
  return compiledContext.policyContext?.contextCount ?? null;
}

function countStageResultSections(compiledContext = {}) {
  return Object.keys(compiledContext.stageResults || {}).length;
}

function buildModelGovernancePolicy(taskExecution = {}) {
  const taskContract = taskExecution.taskContract || {};
  const compiledContext = taskExecution.compiledContext || {};
  return {
    schemaVersion: "tad_os_agent_governance_policy_v1",
    taskType: normalizeText(taskExecution.taskType) || null,
    roleProfile: normalizeText(taskExecution.taskDefinition?.profile) || null,
    outputMode: "strict_json_object_only",
    groundingMode: "context_only",
    insufficientContextBehavior: "keep_unresolved_and_do_not_invent",
    executionBoundary: taskContract.executionBoundary || null,
    outputContract: compactObject({
      requiredTopLevelFields: compactList(taskContract.outputContract?.requiredTopLevelFields),
      forbidExtraTopLevelFields: taskContract.outputContract?.forbidExtraTopLevelFields === true,
      summaryField: normalizeText(taskContract.outputContract?.summaryField) || null
    }),
    groundingRequirements: compactObject({
      requiredStageResults: compactList(taskContract.inputContract?.requiredStageResults),
      allowedStageResults: compactList(taskContract.inputContract?.allowedStageResults),
      requireBusinessGoal: taskContract.inputContract?.requireBusinessGoal === true,
      policyContextCount: countPolicyContextItems(compiledContext),
      availableStageResultSectionCount: countStageResultSections(compiledContext)
    }),
    controlDirectives: [
      "只允许基于当前上下文回答。",
      "信息不足时保留未解决项，不要自行补全事实。",
      "顶层字段必须严格遵守 outputContract。"
    ]
  };
}

function buildTrustControlContract(taskExecution = {}) {
  const taskContract = taskExecution.taskContract || {};
  const compiledContext = taskExecution.compiledContext || {};
  const requestSummary = taskExecution.requestSummary || {};
  const executionRequest = taskExecution.executionRequest || {};
  const executionBoundary = taskContract.executionBoundary || null;

  return {
    schemaVersion: "tad_os_agent_trust_control_contract_v1",
    taskType: normalizeText(taskExecution.taskType) || null,
    roleProfile: normalizeText(taskExecution.taskDefinition?.profile) || null,
    taskLabel: normalizeText(taskExecution.taskDefinition?.label) || null,
    trustObjective: "reduce_hallucination_and_keep_output_trustworthy",
    executionBoundary,
    groundingControl: compactObject({
      groundingMode: "context_only",
      insufficientContextBehavior: "keep_unresolved_and_do_not_invent",
      requiredStageResults: compactList(taskContract.inputContract?.requiredStageResults),
      allowedStageResults: compactList(taskContract.inputContract?.allowedStageResults),
      requireBusinessGoal: taskContract.inputContract?.requireBusinessGoal === true,
      policyContextCount: countPolicyContextItems(compiledContext),
      availableStageResultSectionCount: countStageResultSections(compiledContext)
    }),
    modelControl: compactObject({
      resolvedBinding: normalizeLlmBinding(requestSummary.llmBinding || executionRequest.modelConfig),
      appliedScopes: compactList(requestSummary.llmBindingAppliedScopes),
      strategy: requestSummary.llmStrategy || null,
      enabledToolsets: compactList(executionRequest.toolsets?.enabled),
      disabledToolsets: compactList(executionRequest.toolsets?.disabled)
    }),
    outputControl: compactObject({
      outputMode: "strict_json_object_only",
      requiredTopLevelFields: compactList(taskContract.outputContract?.requiredTopLevelFields),
      forbidExtraTopLevelFields: taskContract.outputContract?.forbidExtraTopLevelFields === true,
      summaryField: normalizeText(taskContract.outputContract?.summaryField) || null,
      validationGate: "reject_on_output_contract_violation"
    }),
    humanReviewControl: compactObject({
      requiresHumanReview: executionBoundary?.requiresHumanReview === true,
      canPublish: executionBoundary?.canPublish === true,
      canAffectPack: executionBoundary?.canAffectPack === true,
      runtimeTouched: executionBoundary?.runtimeTouched === true
    })
  };
}

function isPresentValue(value) {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === "string") {
    return value.trim().length > 0;
  }
  return true;
}

function validateModelOutput({
  taskExecution = {},
  finalResponseText = "",
  finalResponseJson = null
} = {}) {
  const outputContract = taskExecution.taskContract?.outputContract || {};
  const requiredTopLevelFields = compactList(outputContract.requiredTopLevelFields);
  const optionalTopLevelFields = compactList(outputContract.optionalTopLevelFields);
  const allowedTopLevelFields = [...requiredTopLevelFields, ...optionalTopLevelFields];
  const forbidExtraTopLevelFields = outputContract.forbidExtraTopLevelFields === true;
  const normalizedText = normalizeText(finalResponseText);

  if (!normalizedText) {
    return {
      accepted: false,
      rejectionCode: "empty_model_output",
      reason: "模型没有返回可用内容。"
    };
  }

  if (!finalResponseJson || typeof finalResponseJson !== "object" || Array.isArray(finalResponseJson)) {
    return {
      accepted: false,
      rejectionCode: "non_json_object_output",
      reason: "模型输出不是合法 JSON 对象。"
    };
  }

  const missingTopLevelFields = requiredTopLevelFields.filter((field) => !(field in finalResponseJson));
  const emptyRequiredFields = requiredTopLevelFields.filter((field) => (field in finalResponseJson) && !isPresentValue(finalResponseJson[field]));
  const extraTopLevelFields = forbidExtraTopLevelFields
    ? Object.keys(finalResponseJson).filter((field) => !allowedTopLevelFields.includes(field))
    : [];

  const accepted = missingTopLevelFields.length === 0
    && emptyRequiredFields.length === 0
    && extraTopLevelFields.length === 0;

  return {
    accepted,
    rejectionCode: accepted ? null : "output_contract_violation",
    reason: accepted
      ? "模型输出通过合同校验。"
      : "模型输出未通过合同校验。",
    missingTopLevelFields,
    emptyRequiredFields,
    extraTopLevelFields
  };
}

function assertTrustedModelOutput(executionResult = null) {
  const validation = executionResult?.governance?.outputValidation || null;
  if (validation?.accepted) {
    return executionResult;
  }

  const details = [];
  if (validation?.rejectionCode) {
    details.push(validation.rejectionCode);
  }
  if (Array.isArray(validation?.missingTopLevelFields) && validation.missingTopLevelFields.length > 0) {
    details.push(`missing=${validation.missingTopLevelFields.join(",")}`);
  }
  if (Array.isArray(validation?.emptyRequiredFields) && validation.emptyRequiredFields.length > 0) {
    details.push(`empty=${validation.emptyRequiredFields.join(",")}`);
  }
  if (Array.isArray(validation?.extraTopLevelFields) && validation.extraTopLevelFields.length > 0) {
    details.push(`extra=${validation.extraTopLevelFields.join(",")}`);
  }

  const error = new Error(`agent_output_rejected:${details.join(":") || "unknown_reason"}`);
  error.statusCode = 502;
  error.validation = validation;
  throw error;
}

module.exports = {
  assertTrustedModelOutput,
  buildTrustControlContract,
  buildModelGovernancePolicy,
  validateModelOutput
};
