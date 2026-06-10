"use strict";

const { BINDING_TYPE_LABELS } = require("../catalogs/pack-catalog");

const REGISTRY_VERSION = "dpa_binding_registry_v1";

const BINDING_REGISTRY = {
  llm_service: {
    adapterCategory: "model_service",
    connectivityMode: "api_call",
    compatibleDeliveryModes: [
      "text_output",
      "structured_output",
      "ui_block"
    ],
    acceptedInputs: [
      "prompt_payload",
      "structured_generation_request",
      "tool_call_context"
    ],
    producedOutputs: [
      "text_response",
      "json_response",
      "reasoning_trace_ref"
    ],
    requiredConfigFields: [
      "provider",
      "model",
      "authRef"
    ],
    secretFields: [
      "authRef"
    ],
    acceptedTargetSystemTypes: [
      "llm_service"
    ],
    reviewFocus: [
      "模型权限",
      "成本预算",
      "结构化输出稳定性"
    ]
  },
  cli_adapter: {
    adapterCategory: "local_process_adapter",
    connectivityMode: "process_exec",
    compatibleDeliveryModes: [
      "tool_invocation",
      "workflow_execution",
      "file_bundle"
    ],
    acceptedInputs: [
      "argv_payload",
      "stdin_payload",
      "input_file_refs"
    ],
    producedOutputs: [
      "stdout_text",
      "stderr_text",
      "file_bundle_ref"
    ],
    requiredConfigFields: [
      "command",
      "workingDirectory"
    ],
    secretFields: [],
    acceptedTargetSystemTypes: [
      "cli",
      "cli_tool"
    ],
    reviewFocus: [
      "命令权限",
      "执行超时",
      "文件读写边界"
    ]
  },
  skill_hook: {
    adapterCategory: "local_skill_hook",
    connectivityMode: "in_process_call",
    compatibleDeliveryModes: [
      "tool_invocation",
      "workflow_execution",
      "ui_block"
    ],
    acceptedInputs: [
      "skill_request",
      "tool_context",
      "artifact_ref"
    ],
    producedOutputs: [
      "skill_result",
      "artifact_ref",
      "validation_note"
    ],
    requiredConfigFields: [
      "skillId"
    ],
    secretFields: [],
    acceptedTargetSystemTypes: [
      "skill_registry"
    ],
    reviewFocus: [
      "技能边界",
      "输入输出合同",
      "可审计性"
    ]
  },
  agent_harness: {
    adapterCategory: "agent_orchestrator",
    connectivityMode: "session_bridge",
    compatibleDeliveryModes: [
      "workflow_execution",
      "tool_invocation",
      "knowledge_sync",
      "file_bundle"
    ],
    acceptedInputs: [
      "task_brief",
      "knowledge_refs",
      "artifact_plan"
    ],
    producedOutputs: [
      "artifact_bundle",
      "execution_report",
      "review_trace"
    ],
    requiredConfigFields: [
      "harnessId",
      "executionMode"
    ],
    secretFields: [],
    acceptedTargetSystemTypes: [
      "agent_harness"
    ],
    reviewFocus: [
      "任务分派边界",
      "人工审批闸口",
      "执行痕迹留存"
    ]
  },
  external_api: {
    adapterCategory: "remote_api_connector",
    connectivityMode: "http_request",
    compatibleDeliveryModes: [
      "external_api_delivery",
      "workflow_execution",
      "knowledge_sync",
      "event_emission"
    ],
    acceptedInputs: [
      "structured_payload",
      "record_delta",
      "event_payload"
    ],
    producedOutputs: [
      "api_response",
      "acknowledgement",
      "external_record_ref"
    ],
    requiredConfigFields: [
      "endpoint",
      "authRef"
    ],
    secretFields: [
      "authRef"
    ],
    acceptedTargetSystemTypes: [
      "external_api",
      "saas_api"
    ],
    reviewFocus: [
      "接口权限",
      "幂等性",
      "速率限制"
    ]
  },
  workflow_runner: {
    adapterCategory: "workflow_engine_connector",
    connectivityMode: "workflow_dispatch",
    compatibleDeliveryModes: [
      "workflow_execution",
      "event_emission"
    ],
    acceptedInputs: [
      "workflow_spec",
      "step_payload",
      "approval_signal"
    ],
    producedOutputs: [
      "workflow_run_ref",
      "step_status",
      "review_ticket_ref"
    ],
    requiredConfigFields: [
      "runnerId",
      "workflowNamespace"
    ],
    secretFields: [],
    acceptedTargetSystemTypes: [
      "workflow_runner"
    ],
    reviewFocus: [
      "流程权限",
      "人工审批节点",
      "失败补偿策略"
    ]
  },
  knowledge_connector: {
    adapterCategory: "knowledge_store_connector",
    connectivityMode: "knowledge_sync",
    compatibleDeliveryModes: [
      "knowledge_sync",
      "structured_output"
    ],
    acceptedInputs: [
      "knowledge_entry",
      "document_delta",
      "indexing_request"
    ],
    producedOutputs: [
      "knowledge_ref",
      "index_status",
      "sync_report"
    ],
    requiredConfigFields: [
      "repositoryId"
    ],
    secretFields: [],
    acceptedTargetSystemTypes: [
      "knowledge_base"
    ],
    reviewFocus: [
      "知识源权限",
      "版本更新策略",
      "索引一致性"
    ]
  },
  storage_connector: {
    adapterCategory: "storage_service_connector",
    connectivityMode: "artifact_upload",
    compatibleDeliveryModes: [
      "file_bundle",
      "knowledge_sync"
    ],
    acceptedInputs: [
      "file_bundle_ref",
      "artifact_metadata"
    ],
    producedOutputs: [
      "storage_uri",
      "artifact_receipt"
    ],
    requiredConfigFields: [
      "bucket",
      "region"
    ],
    secretFields: [
      "authRef"
    ],
    acceptedTargetSystemTypes: [
      "storage"
    ],
    reviewFocus: [
      "存储权限",
      "生命周期策略",
      "敏感文件隔离"
    ]
  }
};

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function getBindingRegistryEntry(bindingType) {
  const entry = BINDING_REGISTRY[bindingType];
  if (!entry) {
    throw new Error(`未知 bindingType: ${bindingType}`);
  }
  return {
    bindingType,
    label: BINDING_TYPE_LABELS[bindingType] || bindingType,
    ...cloneJson(entry)
  };
}

function listBindingRegistryEntries(bindingTypes = []) {
  const keys = bindingTypes.length > 0 ? bindingTypes : Object.keys(BINDING_REGISTRY);
  return keys.map((bindingType) => getBindingRegistryEntry(bindingType));
}

function selectCompatibleDeliveryModes(entry, availableDeliveryModes = []) {
  const compatible = entry.compatibleDeliveryModes || [];
  if (availableDeliveryModes.length === 0) {
    return compatible;
  }
  const filtered = compatible.filter((mode) => availableDeliveryModes.includes(mode));
  return filtered.length > 0 ? filtered : compatible;
}

function buildBindingContract({
  bindingType,
  targetSystemRef = null,
  targetSystemType = null,
  targetSystemRole = null,
  availableDeliveryModes = []
}) {
  const entry = getBindingRegistryEntry(bindingType);
  return {
    contractVersion: "dpa_binding_contract_v1",
    registryVersion: REGISTRY_VERSION,
    bindingType,
    label: entry.label,
    adapterCategory: entry.adapterCategory,
    connectivityMode: entry.connectivityMode,
    targetSelectionMode: targetSystemRef ? "named_target_system" : "open_attachment_slot",
    compatibleDeliveryModes: selectCompatibleDeliveryModes(entry, availableDeliveryModes),
    interfaceContract: {
      acceptedInputs: cloneJson(entry.acceptedInputs || []),
      producedOutputs: cloneJson(entry.producedOutputs || []),
      acceptedTargetSystemTypes: cloneJson(entry.acceptedTargetSystemTypes || [])
    },
    attachRequirements: {
      requiredConfigFields: cloneJson(entry.requiredConfigFields || []),
      secretFields: cloneJson(entry.secretFields || []),
      requiredGateIds: [
        "gate_integration_binding_review"
      ],
      reviewFocus: cloneJson(entry.reviewFocus || [])
    },
    executionBoundary: {
      buildTimeOnly: true,
      canExecute: false,
      canPublish: false,
      requiresHumanApproval: true
    },
    targetSystemRef,
    targetSystemType,
    targetSystemRole
  };
}

module.exports = {
  REGISTRY_VERSION,
  getBindingRegistryEntry,
  listBindingRegistryEntries,
  buildBindingContract
};
