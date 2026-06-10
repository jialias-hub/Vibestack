"use strict";

const DELIVERY_MODE_LABELS = {
  text_output: "文本输出",
  structured_output: "结构化输出",
  workflow_execution: "流程执行",
  tool_invocation: "工具调用",
  external_api_delivery: "外部 API 交付",
  knowledge_sync: "知识同步",
  file_bundle: "文件包交付",
  ui_block: "界面模块交付",
  event_emission: "事件发射"
};

const NON_TEXT_DELIVERY_MODES = [
  "structured_output",
  "workflow_execution",
  "tool_invocation",
  "external_api_delivery",
  "knowledge_sync",
  "file_bundle",
  "ui_block",
  "event_emission"
];

const BINDING_TYPE_LABELS = {
  llm_service: "LLM 服务",
  cli_adapter: "CLI 适配器",
  skill_hook: "Skill 挂钩",
  agent_harness: "Agent Harness",
  external_api: "外部 API",
  workflow_runner: "流程执行器",
  knowledge_connector: "知识连接器",
  storage_connector: "存储连接器"
};

const FAMILY_TYPE_LABELS = {
  knowledge_asset: "知识资产",
  policy_asset: "策略资产",
  workflow_asset: "流程资产",
  guardrail_asset: "边界资产",
  validation_asset: "验证资产",
  delivery_asset: "交付资产",
  integration_asset: "集成资产",
  skill_asset: "技能资产",
  agent_asset: "Agent 资产"
};

const ALLOWED_ASSET_FAMILY_TYPES = Object.keys(FAMILY_TYPE_LABELS);

const SYSTEM_TYPE_TO_BINDING_TYPE = {
  llm_service: "llm_service",
  cli: "cli_adapter",
  cli_tool: "cli_adapter",
  skill_registry: "skill_hook",
  agent_harness: "agent_harness",
  external_api: "external_api",
  saas_api: "external_api",
  workflow_runner: "workflow_runner",
  knowledge_base: "knowledge_connector",
  storage: "storage_connector"
};

const TARGET_PACK_AREA_TO_FAMILY = {
  knowledgeBaseFacts: {
    familyType: "knowledge_asset",
    label: FAMILY_TYPE_LABELS.knowledge_asset
  },
  businessRules: {
    familyType: "policy_asset",
    label: FAMILY_TYPE_LABELS.policy_asset
  },
  actionObligations: {
    familyType: "workflow_asset",
    label: FAMILY_TYPE_LABELS.workflow_asset
  },
  constraints: {
    familyType: "guardrail_asset",
    label: FAMILY_TYPE_LABELS.guardrail_asset
  },
  promptHints: {
    familyType: "delivery_asset",
    label: FAMILY_TYPE_LABELS.delivery_asset
  },
  validationHints: {
    familyType: "validation_asset",
    label: FAMILY_TYPE_LABELS.validation_asset
  }
};

module.exports = {
  DELIVERY_MODE_LABELS,
  NON_TEXT_DELIVERY_MODES,
  BINDING_TYPE_LABELS,
  FAMILY_TYPE_LABELS,
  ALLOWED_ASSET_FAMILY_TYPES,
  SYSTEM_TYPE_TO_BINDING_TYPE,
  TARGET_PACK_AREA_TO_FAMILY
};
