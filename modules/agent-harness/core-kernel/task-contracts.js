"use strict";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactList(items = []) {
  return Array.isArray(items) ? items.filter(Boolean) : [];
}

const SHARED_EXECUTION_BOUNDARY = Object.freeze({
  lifecycle: "build_time_candidate_only",
  canAffectPack: false,
  canPublish: false,
  requiresHumanReview: true,
  runtimeTouched: false
});

const SHARED_GUARDRAILS = Object.freeze([
  "不要假设任何 school 业务语义。",
  "不要编造材料中没有的事实。",
  "不要直接改正式 pack。",
  "不要绕过人工审批。",
  "不要输出合同外的顶层字段。"
]);

const SHARED_COMMUNICATION_PROTOCOL = Object.freeze({
  schemaVersion: "tad_os_agent_comm_protocol_v1",
  mode: "structured_semantic_packet",
  promptEnvelope: {
    sectionOrder: [
      "TASK_PACKET",
      "EXECUTION_RULES",
      "TASK_CONTRACT_JSON",
      "MODEL_POLICY_JSON",
      "GOVERNANCE_FEEDBACK_JSON",
      "WORKBENCH_CONTEXT_JSON"
    ],
    style: "compact_machine_readable",
    naturalLanguageAllowed: "minimal"
  },
  responseEnvelope: {
    format: "json_object_only",
    proseAllowed: false,
    topLevelFieldsSource: "outputContract.requiredTopLevelFields"
  }
});

const TASK_CONTRACT_DEFINITIONS = Object.freeze({
  pack_bootstrap: {
    profile: "pack_bootstrap",
    label: "Pack 初版建立",
    requireAnyStageResult: false,
    requireBusinessGoal: true,
    instruction: "请给出一个企业 pack 的初版结构建议，重点是边界、对象、工具、审批点和输出类型。",
    enabledToolsets: [],
    disabledToolsets: ["browser"],
    allowedStageResults: ["candidate", "semantic", "strategy", "patch", "review", "knowledgeBase", "blueprint", "assetGraph", "assetBundle"],
    requiredStageResults: [],
    focus: ["业务目标", "对象边界", "工具边界", "审批点", "输出形态"],
    requiredTopLevelFields: [
      "business_summary",
      "pack_scope",
      "candidate_entities",
      "candidate_tools",
      "workflow_outline",
      "approval_gates",
      "major_risks",
      "next_actions"
    ]
  },
  pack_review: {
    profile: "pack_review",
    label: "Pack 评审",
    requireAnyStageResult: true,
    requireBusinessGoal: false,
    instruction: "请优先列出当前结果里最关键的问题、风险和需要人工确认的地方。",
    enabledToolsets: [],
    disabledToolsets: ["browser"],
    allowedStageResults: ["candidate", "semantic", "strategy", "patch", "knowledgeBase", "evidenceWriteback", "evidenceResolution", "conflictReview", "packSynthesis"],
    requiredStageResults: [],
    focus: ["结构问题", "规则冲突", "越权动作", "证据不足", "上线风险"],
    requiredTopLevelFields: [
      "verdict",
      "critical_findings",
      "open_questions",
      "suggested_changes",
      "release_risks"
    ]
  },
  pack_optimize: {
    profile: "pack_optimize",
    label: "Pack 优化",
    requireAnyStageResult: true,
    requireBusinessGoal: false,
    instruction: "请基于当前结果给出最小可执行优化，不要推倒重来。",
    enabledToolsets: [],
    disabledToolsets: ["browser"],
    allowedStageResults: ["strategy", "patch", "knowledgeBase", "evidenceResolution", "conflictReview", "packSynthesis", "blueprint", "assetGraph", "assetBundle"],
    requiredStageResults: [],
    focus: ["现在能改", "建议后改", "绝不能动", "最小 patch", "验证路径"],
    optionalTopLevelFields: [
      "semantic_advisories"
    ],
    requiredTopLevelFields: [
      "optimization_goal",
      "do_now",
      "do_later",
      "do_not_touch",
      "patch_suggestions",
      "validation_plan"
    ]
  },
  evidence_collect: {
    profile: "evidence_collect",
    label: "证据补充",
    requireAnyStageResult: true,
    requireBusinessGoal: true,
    instruction: "请围绕当前知识库和候选结果中的证据缺口、边界不清和外部核查需求，给出补证据方案和 DKB 回写计划。",
    enabledToolsets: [],
    disabledToolsets: ["browser"],
    allowedStageResults: ["candidate", "semantic", "strategy", "knowledgeBase"],
    requiredStageResults: ["semantic", "knowledgeBase"],
    focus: ["证据缺口", "来源优先级", "核查步骤", "DKB 回写", "主要不确定性"],
    requiredTopLevelFields: [
      "evidence_summary",
      "evidence_gaps",
      "recommended_sources",
      "verification_steps",
      "dkb_writeback_plan",
      "major_uncertainties"
    ]
  },
  evidence_resolve: {
    profile: "evidence_resolve",
    label: "证据推进",
    requireAnyStageResult: true,
    requireBusinessGoal: true,
    instruction: "请基于当前证据回写任务，优先执行 evidenceWriteback 里的核查任务和查询提示，联网补充和核查证据。不要只复述摘要，要明确查了什么、命中了什么来源、哪些缺口已经缩小、哪些仍未解决，并输出后续冲突裁决所需的结构化证据输入。",
    enabledToolsets: ["browser"],
    disabledToolsets: [],
    allowedStageResults: ["semantic", "strategy", "knowledgeBase", "evidenceWriteback"],
    requiredStageResults: ["knowledgeBase", "evidenceWriteback"],
    focus: ["核查任务", "来源命中", "已验证事实", "未解决缺口", "冲突输入"],
    optionalTopLevelFields: [
      "semantic_advisories"
    ],
    requiredTopLevelFields: [
      "resolution_summary",
      "verified_findings",
      "unresolved_gaps",
      "conflict_inputs",
      "source_candidates",
      "followup_actions"
    ]
  },
  conflict_review: {
    profile: "conflict_review",
    label: "冲突审查",
    requireAnyStageResult: true,
    requireBusinessGoal: true,
    instruction: "请围绕当前候选规则、约束和动作义务中的冲突点，给出真假冲突判断、裁决建议和必须人工决策的点。",
    enabledToolsets: ["browser"],
    disabledToolsets: [],
    allowedStageResults: ["semantic", "strategy", "knowledgeBase", "evidenceWriteback", "evidenceResolution"],
    requiredStageResults: ["semantic", "evidenceResolution"],
    focus: ["真假冲突", "重复冲突", "边界冲突", "裁决方案", "人工决策点"],
    optionalTopLevelFields: [
      "semantic_advisories"
    ],
    requiredTopLevelFields: [
      "conflict_summary",
      "confirmed_conflicts",
      "false_conflicts",
      "boundary_conflicts",
      "arbitration_plan",
      "human_decisions_required"
    ]
  },
  pack_synthesize: {
    profile: "pack_synthesize",
    label: "Pack 综合建立",
    requireAnyStageResult: true,
    requireBusinessGoal: true,
    instruction: "请综合当前已经具备的知识库、证据推进结果、冲突审查结果和建包结果，形成一个企业 pack 初版建议。若某些前序结果本轮并未产出，就明确按现有可信输入判断，不要假设它们已经完成。",
    enabledToolsets: [],
    disabledToolsets: ["browser"],
    allowedStageResults: ["strategy", "patch", "review", "knowledgeBase", "evidenceWriteback", "evidenceResolution", "conflictReview", "blueprint", "assetGraph", "assetBundle"],
    requiredStageResults: ["knowledgeBase"],
    focus: ["pack scope", "规则集合", "工具绑定", "审批门", "未解决项"],
    optionalTopLevelFields: [
      "semantic_advisories"
    ],
    requiredTopLevelFields: [
      "pack_summary",
      "pack_scope",
      "rule_sets",
      "tool_bindings",
      "workflow_outline",
      "approval_gates",
      "unresolved_items",
      "next_actions"
    ]
  },
  cross_review: {
    profile: "cross_review",
    label: "交叉复审",
    requireAnyStageResult: true,
    requireBusinessGoal: true,
    instruction: "请对多角色 agent 在当前轮次已经产出的结果做交叉复审。若 evidenceResolution、conflictReview、packSynthesis 中有缺失项，就基于现有结果指出覆盖范围、遗漏风险和最终建议，不要假设缺失阶段已经完成。",
    enabledToolsets: [],
    disabledToolsets: ["browser"],
    allowedStageResults: ["knowledgeBase", "evidenceResolution", "conflictReview", "packSynthesis"],
    requiredStageResults: [],
    focus: ["一致点", "分歧点", "缺失证据", "发布阻断点", "最终建议"],
    optionalTopLevelFields: [
      "semantic_advisories"
    ],
    requiredTopLevelFields: [
      "review_verdict",
      "agreement_points",
      "disagreement_points",
      "missing_evidence",
      "release_blockers",
      "final_recommendation"
    ]
  }
});

function getTaskDefinition(taskType = "pack_bootstrap") {
  const normalizedTaskType = normalizeText(taskType) || "pack_bootstrap";
  return TASK_CONTRACT_DEFINITIONS[normalizedTaskType] || null;
}

function buildWorkbenchTaskContract(taskType = "pack_bootstrap", options = {}) {
  const normalizedTaskType = normalizeText(taskType) || "pack_bootstrap";
  const definition = getTaskDefinition(normalizedTaskType);
  if (!definition) {
    throw new Error(`unsupported_agent_task_type:${normalizedTaskType}`);
  }
  const roleProfile = normalizeText(options.roleProfile) || definition.profile;

  return {
    schemaVersion: "tad_os_workbench_task_contract_v1",
    taskType: normalizedTaskType,
    profile: roleProfile,
    label: definition.label,
    instruction: definition.instruction,
    executionBoundary: { ...SHARED_EXECUTION_BOUNDARY },
    inputContract: {
      contextSchemaVersion: "tad_os_workbench_hermes_context_v5",
      requireBusinessGoal: definition.requireBusinessGoal,
      requireAnyStageResult: definition.requireAnyStageResult,
      allowedStageResults: compactList(definition.allowedStageResults),
      requiredStageResults: compactList(definition.requiredStageResults)
    },
    outputContract: {
      format: "json_object",
      forbidExtraTopLevelFields: true,
      requiredTopLevelFields: compactList(definition.requiredTopLevelFields),
      optionalTopLevelFields: compactList(definition.optionalTopLevelFields),
      summaryField: definition.requiredTopLevelFields[0] || null
    },
    communicationProtocol: { ...SHARED_COMMUNICATION_PROTOCOL },
    operatorGuidance: {
      focus: compactList(definition.focus)
    },
    guardrails: [...SHARED_GUARDRAILS]
  };
}

module.exports = {
  TASK_CONTRACT_DEFINITIONS,
  buildWorkbenchTaskContract,
  getTaskDefinition
};
