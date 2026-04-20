const { getSupportedScenariosSet, getSupportedIntentGoalsSet } = require("./pack-execution-context");
const REQUEST_SCHEMA_VERSION_V0 = "school_safety_request_contract_v0";
const REQUEST_SCHEMA_VERSION_V1 = "school_safety_request_contract_v1";
const RESPONSE_SCHEMA_VERSION = "school_safety_api_response_contract_v0";
const CLARIFICATION_SCHEMA_VERSION = "school_safety_clarification_contract_v0";
const RULE_INPUT_SCHEMA_VERSION = "school_safety_rule_execution_input_v0";
const RULE_OUTPUT_SCHEMA_VERSION = "school_safety_rule_execution_output_v0";
const FACT_INPUT_SCHEMA_VERSION = "school_safety_fact_binding_input_v0";
const FACT_OUTPUT_SCHEMA_VERSION = "school_safety_fact_binding_output_v0";
const RENDER_INPUT_SCHEMA_VERSION = "school_safety_render_payload_input_v0";
const RENDER_OUTPUT_SCHEMA_VERSION = "school_safety_render_payload_contract_v0";
const LLM_HANDOFF_SCHEMA_VERSION = "school_safety_llm_handoff_contract_v0";
const DRAFT_CHECK_SCHEMA_VERSION = "school_safety_draft_check_contract_v0";
const REPAIR_INSTRUCTION_SCHEMA_VERSION = "school_safety_repair_instruction_contract_v0";
const SKILL_HEALTH_PROBE_SCHEMA_VERSION = "tad_skill_health_probe_contract_v1";
const SKILL_MANUAL_RELEASE_SCHEMA_VERSION = "tad_skill_manual_release_contract_v1";
const SKILL_MANUAL_RELEASE_TARGET_STATE = "disabled";

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validatePrepareRequest(request) {
  const errors = [];

  if (!request || typeof request !== "object" || Array.isArray(request)) {
    return ["请求体必须是 JSON 对象。"];
  }

  if (![REQUEST_SCHEMA_VERSION_V0, REQUEST_SCHEMA_VERSION_V1].includes(request.schemaVersion)) {
    errors.push(`schemaVersion 必须为 ${REQUEST_SCHEMA_VERSION_V0} 或 ${REQUEST_SCHEMA_VERSION_V1}。`);
  }

  if (!request.requestId || typeof request.requestId !== "string") {
    errors.push("requestId 必须是非空字符串。");
  }

  if (!request.intent || typeof request.intent !== "object") {
    errors.push("intent 为必填对象。");
  } else {
    if (!request.intent.scenario || typeof request.intent.scenario !== "string") {
      errors.push("intent.scenario 为必填字符串。");
    }
    const supportedIntentGoals = getSupportedIntentGoalsSet();
    if (supportedIntentGoals.size > 0 && !supportedIntentGoals.has(request.intent.goal)) {
      errors.push(`intent.goal 当前未被激活 Pack 支持：${request.intent.goal}。`);
    }
  }

  if (!request.audience || typeof request.audience !== "object") {
    errors.push("audience 为必填对象。");
  }

  if (!request.region || typeof request.region !== "object") {
    errors.push("region 为必填对象。");
  } else if (request.region.countryCode !== "CN") {
    errors.push("region.countryCode 当前仅支持 CN。");
  }

  if (!request.channel || typeof request.channel !== "object") {
    errors.push("channel 为必填对象。");
  } else if (!request.channel.type || typeof request.channel.type !== "string") {
    errors.push("channel.type 为必填字符串。");
  }

  if (request.schemaVersion === REQUEST_SCHEMA_VERSION_V1) {
    if (!request.timeContext || typeof request.timeContext !== "object") {
      errors.push("request_contract_v1 必须提供 timeContext 对象。");
    } else {
      if (!request.timeContext.requestTime || typeof request.timeContext.requestTime !== "string") {
        errors.push("timeContext.requestTime 为必填 ISO-8601 字符串。");
      }
      if (!request.timeContext.timeMode || typeof request.timeContext.timeMode !== "string") {
        errors.push("timeContext.timeMode 为必填字符串。");
      }
      if (!request.timeContext.timezone || typeof request.timeContext.timezone !== "string") {
        errors.push("timeContext.timezone 为必填字符串。");
      }
      if (request.timeContext.warningTags && !Array.isArray(request.timeContext.warningTags)) {
        errors.push("timeContext.warningTags 必须是数组。");
      }
    }
  }

  return errors;
}

function validateDraftCheckRequest(request) {
  const errors = [];

  if (!request || typeof request !== "object" || Array.isArray(request)) {
    return ["请求体必须是 JSON 对象。"];
  }

  if (request.schemaVersion !== DRAFT_CHECK_SCHEMA_VERSION) {
    errors.push(`schemaVersion 必须为 ${DRAFT_CHECK_SCHEMA_VERSION}。`);
  }

  if (!request.request_meta || typeof request.request_meta !== "object") {
    errors.push("request_meta 为必填对象。");
  } else {
    for (const key of ["requestId", "sessionId", "traceId", "draftId", "handoffId"]) {
      if (!request.request_meta[key] || typeof request.request_meta[key] !== "string") {
        errors.push(`request_meta.${key} 为必填字符串。`);
      }
    }
  }

  if (!request.locked_core_snapshot || typeof request.locked_core_snapshot !== "object") {
    errors.push("locked_core_snapshot 为必填对象。");
  }

  if (!request.submitted_draft || typeof request.submitted_draft !== "object") {
    errors.push("submitted_draft 为必填对象。");
  } else if (!request.submitted_draft.body || typeof request.submitted_draft.body !== "string") {
    errors.push("submitted_draft.body 为必填字符串。");
  }

  if (!request.check_options || typeof request.check_options !== "object") {
    errors.push("check_options 为必填对象。");
  }

  return errors;
}

function validateSkillHealthProbeRequest(request) {
  const errors = [];

  if (!request || typeof request !== "object" || Array.isArray(request)) {
    return ["请求体必须是 JSON 对象。"];
  }

  if (request.schemaVersion !== SKILL_HEALTH_PROBE_SCHEMA_VERSION) {
    errors.push(`schemaVersion 必须为 ${SKILL_HEALTH_PROBE_SCHEMA_VERSION}。`);
  }

  if (!request.request_meta || typeof request.request_meta !== "object") {
    errors.push("request_meta 为必填对象。");
  } else if (!isNonEmptyString(request.request_meta.requestId)) {
    errors.push("request_meta.requestId 为必填字符串。");
  }

  if (!request.target || typeof request.target !== "object") {
    errors.push("target 为必填对象。");
  } else {
    if (!isNonEmptyString(request.target.skillCapabilityRef)) {
      errors.push("target.skillCapabilityRef 为必填字符串。");
    }
    if (!isNonEmptyString(request.target.currentState)) {
      errors.push("target.currentState 为必填字符串。");
    }
    if (request.target.hookId != null && !isNonEmptyString(request.target.hookId)) {
      errors.push("target.hookId 为空时必须省略或传 null。");
    }
  }

  if (!request.probe || typeof request.probe !== "object") {
    errors.push("probe 为必填对象。");
  } else {
    if (!isNonEmptyString(request.probe.mode)) {
      errors.push("probe.mode 为必填字符串。");
    }
    if (!Number.isFinite(request.probe.timeoutMs) || request.probe.timeoutMs <= 0) {
      errors.push("probe.timeoutMs 必须是正数。");
    }
  }

  return errors;
}

function validateSkillManualReleaseRequest(request) {
  const errors = [];

  if (!request || typeof request !== "object" || Array.isArray(request)) {
    return ["请求体必须是 JSON 对象。"];
  }

  if (request.schemaVersion !== SKILL_MANUAL_RELEASE_SCHEMA_VERSION) {
    errors.push(`schemaVersion 必须为 ${SKILL_MANUAL_RELEASE_SCHEMA_VERSION}。`);
  }

  if (!request.request_meta || typeof request.request_meta !== "object") {
    errors.push("request_meta 为必填对象。");
  } else if (!isNonEmptyString(request.request_meta.requestId)) {
    errors.push("request_meta.requestId 为必填字符串。");
  }

  if (!request.target || typeof request.target !== "object") {
    errors.push("target 为必填对象。");
  } else {
    if (!isNonEmptyString(request.target.skillCapabilityRef)) {
      errors.push("target.skillCapabilityRef 为必填字符串。");
    }
    if (!isNonEmptyString(request.target.fromState)) {
      errors.push("target.fromState 为必填字符串。");
    }
    if (request.target.hookId != null && !isNonEmptyString(request.target.hookId)) {
      errors.push("target.hookId 为空时必须省略或传 null。");
    }
  }

  if (!request.release || typeof request.release !== "object") {
    errors.push("release 为必填对象。");
  } else {
    if (!isNonEmptyString(request.release.releaseKind)) {
      errors.push("release.releaseKind 为必填字符串。");
    }
    if (!isNonEmptyString(request.release.operatorId)) {
      errors.push("release.operatorId 为必填字符串。");
    }
    if (!isNonEmptyString(request.release.operatorReason)) {
      errors.push("release.operatorReason 为必填字符串。");
    }
    if (!isNonEmptyString(request.release.targetState)) {
      errors.push("release.targetState 为必填字符串。");
    } else if (request.release.targetState !== SKILL_MANUAL_RELEASE_TARGET_STATE) {
      errors.push(`release.targetState 当前仅允许为 ${SKILL_MANUAL_RELEASE_TARGET_STATE}。`);
    }
    if (request.release.dryRunPassed != null && typeof request.release.dryRunPassed !== "boolean") {
      errors.push("release.dryRunPassed 如提供，必须是布尔值。");
    }
  }

  return errors;
}

module.exports = {
  getSupportedScenarios: () => getSupportedScenariosSet(),
  getSupportedIntentGoals: () => getSupportedIntentGoalsSet(),
  REQUEST_SCHEMA_VERSION_V0,
  REQUEST_SCHEMA_VERSION_V1,
  RESPONSE_SCHEMA_VERSION,
  CLARIFICATION_SCHEMA_VERSION,
  RULE_INPUT_SCHEMA_VERSION,
  RULE_OUTPUT_SCHEMA_VERSION,
  FACT_INPUT_SCHEMA_VERSION,
  FACT_OUTPUT_SCHEMA_VERSION,
  RENDER_INPUT_SCHEMA_VERSION,
  RENDER_OUTPUT_SCHEMA_VERSION,
  LLM_HANDOFF_SCHEMA_VERSION,
  DRAFT_CHECK_SCHEMA_VERSION,
  REPAIR_INSTRUCTION_SCHEMA_VERSION,
  SKILL_HEALTH_PROBE_SCHEMA_VERSION,
  SKILL_MANUAL_RELEASE_SCHEMA_VERSION,
  SKILL_MANUAL_RELEASE_TARGET_STATE,
  validatePrepareRequest,
  validateDraftCheckRequest,
  validateSkillHealthProbeRequest,
  validateSkillManualReleaseRequest
};
