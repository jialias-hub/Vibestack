"use strict";

const path = require("node:path");

const { writeJsonFile } = require("../../dkb/registry/persistence");
const { buildBoundaryAnswers } = require("../../dkb/product/pack-prd-drafter");
const {
  DELIVERY_MODE_LABELS,
  BINDING_TYPE_LABELS,
  FAMILY_TYPE_LABELS,
  TARGET_PACK_AREA_TO_FAMILY,
  ALLOWED_ASSET_FAMILY_TYPES,
  SYSTEM_TYPE_TO_BINDING_TYPE
} = require("../catalogs/pack-catalog");

const DELIVERY_MODE_RULES = [
  {
    mode: "structured_output",
    signalTerms: [
      { term: "结构化", regex: /结构化|json|字段|schema|固定格式|模板输出/u }
    ],
    familyTriggers: [
      "policy_asset",
      "validation_asset",
      "delivery_asset"
    ],
    baseScore: 1
  },
  {
    mode: "workflow_execution",
    signalTerms: [
      { term: "流程动作", regex: /工作流|workflow|审批流|流程引擎|工单系统|工单流转|工单派发|任务编排|自动执行|自动分派/u }
    ],
    requiresTextEvidence: true,
    familyTriggers: [
      "workflow_asset"
    ]
  },
  {
    mode: "tool_invocation",
    signalTerms: [
      { term: "工具调用", regex: /命令行|cli|shell|终端脚本|脚本执行|执行脚本|工具调用|编译命令|构建命令|导出命令/iu }
    ]
  },
  {
    mode: "external_api_delivery",
    signalTerms: [
      { term: "接口交付", regex: /接口对接|开放接口|webhook|回调地址|sdk|\bapi\b|http接口|rest接口|系统对接|crm系统|erp系统|saas接口/iu }
    ]
  },
  {
    mode: "knowledge_sync",
    signalTerms: [
      { term: "知识同步", regex: /知识库系统|知识库对接|文档库同步|向量索引|检索索引|embedding|rag|obsidian|notion|confluence/iu }
    ]
  },
  {
    mode: "file_bundle",
    signalTerms: [
      { term: "文件交付", regex: /文件包交付|交付压缩包|打包交付|附件包|导出(?:成|为)?(?:pdf|docx|xlsx|ppt|压缩包)|下载(?:pdf|docx|xlsx|ppt|压缩包)/iu }
    ]
  },
  {
    mode: "ui_block",
    signalTerms: [
      { term: "界面模块", regex: /界面|页面|工作台|表单|卡片|面板|仪表盘/u }
    ]
  },
  {
    mode: "event_emission",
    signalTerms: [
      { term: "事件通知", regex: /事件总线|event bus|消息队列|queue|topic|订阅主题|事件流|webhook事件|事件发布/iu }
    ]
  }
];

const BINDING_TYPE_RULES = [
  {
    bindingType: "llm_service",
    signalTerms: [
      { term: "模型服务", regex: /llm|大模型|模型服务|gpt|qwen|deepseek|claude|openai/u }
    ],
    intentTerms: [
      { term: "模型接入意图", regex: /接入|调用|配置|供应商|推理|模型接口|prompt|temperature|token|thinking|上下文窗口/u }
    ],
    negativeSignalTerms: [
      { term: "禁止模型裁决", regex: /llm不得|大模型不得|不得干预|禁止干预|不得参与裁决|禁止参与裁决|不得决定|禁止决定/u }
    ]
  },
  {
    bindingType: "cli_adapter",
    signalTerms: [
      { term: "命令行适配", regex: /命令行|cli|shell|终端脚本|脚本执行|执行脚本|编译命令|构建命令|导出命令/iu }
    ]
  },
  {
    bindingType: "skill_hook",
    signalTerms: [
      { term: "技能扩展", regex: /skill|插件|hook|扩展/u }
    ]
  },
  {
    bindingType: "agent_harness",
    signalTerms: [
      { term: "Agent 编排", regex: /agent|harness|hermes|多agent|代理编排/u }
    ]
  },
  {
    bindingType: "external_api",
    signalTerms: [
      { term: "外部接口", regex: /接口对接|开放接口|webhook|回调地址|sdk|\bapi\b|http接口|rest接口|crm系统|erp系统|saas接口/iu }
    ]
  },
  {
    bindingType: "workflow_runner",
    signalTerms: [
      { term: "流程执行器", regex: /流程引擎|workflow|审批流|工单系统|任务编排|编排引擎/iu }
    ]
  },
  {
    bindingType: "knowledge_connector",
    signalTerms: [
      { term: "知识连接", regex: /知识库系统|知识库对接|文档库同步|obsidian|notion|confluence|embedding|rag/iu }
    ]
  },
  {
    bindingType: "storage_connector",
    signalTerms: [
      { term: "存储连接", regex: /对象存储|文件仓库|制品库|artifact store|s3|minio|oss/iu }
    ]
  }
];

const TARGET_SYSTEM_RULES = [
  {
    systemId: "crm_system",
    systemType: "saas_api",
    label: "CRM 系统",
    role: "record_sync",
    supportedBindingTypes: [
      "external_api"
    ],
    signalTerms: [
      { term: "CRM", regex: /\bcrm\b|crm系统|salesforce|hubspot/iu }
    ]
  },
  {
    systemId: "erp_system",
    systemType: "saas_api",
    label: "ERP 系统",
    role: "order_sync",
    supportedBindingTypes: [
      "external_api"
    ],
    signalTerms: [
      { term: "ERP", regex: /\berp\b|erp系统|\bsap\b|sap系统/iu }
    ]
  },
  {
    systemId: "workflow_system",
    systemType: "workflow_runner",
    label: "流程系统",
    role: "workflow_dispatch",
    supportedBindingTypes: [
      "workflow_runner"
    ],
    signalTerms: [
      { term: "流程系统", regex: /流程引擎|workflow|审批流|工单系统|任务编排/iu }
    ]
  },
  {
    systemId: "knowledge_base_system",
    systemType: "knowledge_base",
    label: "知识库系统",
    role: "knowledge_sync",
    supportedBindingTypes: [
      "knowledge_connector"
    ],
    signalTerms: [
      { term: "知识库", regex: /知识库系统|知识库对接|obsidian|notion|confluence/iu }
    ]
  },
  {
    systemId: "storage_system",
    systemType: "storage",
    label: "存储系统",
    role: "artifact_store",
    supportedBindingTypes: [
      "storage_connector"
    ],
    signalTerms: [
      { term: "存储系统", regex: /对象存储|文件仓库|制品库|artifact store|s3|minio|oss/iu }
    ]
  },
  {
    systemId: "agent_harness_system",
    systemType: "agent_harness",
    label: "Agent Harness",
    role: "task_execution",
    supportedBindingTypes: [
      "agent_harness"
    ],
    signalTerms: [
      { term: "Agent Harness", regex: /hermes|agent harness|多agent|代理编排/iu }
    ]
  },
  {
    systemId: "cli_system",
    systemType: "cli",
    label: "CLI 工具链",
    role: "artifact_compile",
    supportedBindingTypes: [
      "cli_adapter"
    ],
    signalTerms: [
      { term: "CLI 工具链", regex: /命令行|cli|shell|终端脚本|脚本执行|执行脚本|编译命令|构建命令/iu }
    ]
  },
  {
    systemId: "llm_service_system",
    systemType: "llm_service",
    label: "LLM 服务",
    role: "model_generation",
    supportedBindingTypes: [
      "llm_service"
    ],
    signalTerms: [
      { term: "LLM 服务", regex: /\bllm\b|大模型|gpt|qwen|deepseek|claude|openai/iu }
    ],
    intentTerms: [
      { term: "模型接入意图", regex: /接入|调用|配置|供应商|推理|模型接口|prompt|temperature|token|thinking|上下文窗口/u }
    ],
    negativeSignalTerms: [
      { term: "禁止模型裁决", regex: /llm不得|大模型不得|不得干预|禁止干预|不得参与裁决|禁止参与裁决|不得决定|禁止决定/u }
    ]
  }
];

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeId(value, fallback = "item") {
  const text = normalizeText(value || fallback)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return text || fallback;
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function flattenCandidatePoolCandidates(candidatePool = {}) {
  if (!candidatePool || typeof candidatePool !== "object") {
    return [];
  }
  return [
    ...(candidatePool.candidateFacts || []),
    ...(candidatePool.candidateRules || []),
    ...(candidatePool.candidateActionPoints || []),
    ...(candidatePool.candidateConstraints || [])
  ];
}

function buildSignalCorpus({ candidatePool = null, patchCandidate = null } = {}) {
  const signals = [];

  for (const document of candidatePool?.sourceDocuments || []) {
    const text = [
      document.title,
      document.rawTextPreview
    ].filter(Boolean).join("\n");
    if (normalizeText(text)) {
      signals.push({
        signalId: document.sourceId,
        signalType: "source_document",
        text,
        sourceRefs: document.sourceRegistryRef ? [document.sourceRegistryRef] : [],
        candidateId: null
      });
    }
  }

  for (const candidate of flattenCandidatePoolCandidates(candidatePool)) {
    if (!normalizeText(candidate.statement || candidate.label)) {
      continue;
    }
    signals.push({
      signalId: candidate.candidateId,
      signalType: "candidate",
      text: [candidate.statement, candidate.label, candidate.reviewReason].filter(Boolean).join("\n"),
      sourceRefs: cloneJson(candidate.sourceRefs || []),
      candidateId: candidate.candidateId
    });
  }

  for (const change of patchCandidate?.candidateChanges || []) {
    const digest = normalizeText(change.proposedPatchShape?.statementDigest || null);
    if (!digest) {
      continue;
    }
    signals.push({
      signalId: change.changeId,
      signalType: "candidate_change",
      text: digest,
      sourceRefs: cloneJson(change.sourceRefs || []),
      candidateId: change.candidateId || null
    });
  }

  return signals;
}

function collectRuleMatches(signals = [], rule = {}) {
  const matchedTerms = new Set();
  const matchedIntentTerms = new Set();
  const sourceRefs = [];
  const candidateIds = new Set();
  let hitCount = 0;
  const signalTerms = Array.isArray(rule.signalTerms) ? rule.signalTerms : [];
  const intentTerms = Array.isArray(rule.intentTerms) ? rule.intentTerms : [];
  const negativeSignalTerms = Array.isArray(rule.negativeSignalTerms) ? rule.negativeSignalTerms : [];

  for (const signal of signals) {
    const text = normalizeText(signal.text);
    if (!text) {
      continue;
    }
    const positiveMatches = signalTerms.filter((termRule) => termRule.regex.test(text));
    if (positiveMatches.length === 0) {
      continue;
    }
    if (negativeSignalTerms.some((termRule) => termRule.regex.test(text))) {
      continue;
    }
    const intentMatches = intentTerms.filter((termRule) => termRule.regex.test(text));
    if (intentTerms.length > 0 && intentMatches.length === 0) {
      continue;
    }
    positiveMatches.forEach((termRule) => matchedTerms.add(termRule.term));
    intentMatches.forEach((termRule) => matchedIntentTerms.add(termRule.term));
    hitCount += 1;
    sourceRefs.push(...(signal.sourceRefs || []));
    if (signal.candidateId) {
      candidateIds.add(signal.candidateId);
    }
  }

  return {
    hitCount,
    matchedTerms: Array.from(matchedTerms),
    matchedIntentTerms: Array.from(matchedIntentTerms),
    sourceRefs: dedupeSourceRefs(sourceRefs),
    candidateIds: Array.from(candidateIds)
  };
}

function dedupeSourceRefs(sourceRefs = []) {
  const seen = new Map();
  for (const ref of sourceRefs) {
    const key = normalizeText(ref?.registryEntryId || ref?.sourceId || ref?.originPath || ref?.originRef || "");
    if (!key) {
      continue;
    }
    seen.set(key, ref);
  }
  return Array.from(seen.values());
}

function inferConfidence(score) {
  if (score >= 4) {
    return "high";
  }
  if (score >= 2) {
    return "medium";
  }
  return "low";
}

function buildAssetFamilyHints(patchCandidate = null, candidatePool = null) {
  const counts = new Map();

  for (const change of patchCandidate?.candidateChanges || []) {
    const mapping = TARGET_PACK_AREA_TO_FAMILY[change.targetPackArea];
    if (!mapping) {
      continue;
    }
    counts.set(mapping.familyType, (counts.get(mapping.familyType) || 0) + 1);
  }

  if (counts.size === 0 && candidatePool) {
    const candidateSets = [
      ["knowledge_asset", candidatePool.candidateFacts],
      ["policy_asset", candidatePool.candidateRules],
      ["workflow_asset", candidatePool.candidateActionPoints],
      ["guardrail_asset", candidatePool.candidateConstraints]
    ];
    for (const [familyType, items] of candidateSets) {
      if (Array.isArray(items) && items.length > 0) {
        counts.set(familyType, items.length);
      }
    }
  }

  return Array.from(counts.entries())
    .map(([familyType, count]) => ({
      familyType,
      label: FAMILY_TYPE_LABELS[familyType] || familyType,
      confidence: count >= 8 ? "high" : count >= 3 ? "medium" : "low",
      sourceCandidateChangeCount: count
    }))
    .filter((item) => ALLOWED_ASSET_FAMILY_TYPES.includes(item.familyType));
}

function buildDeliveryModeHints({
  signals = [],
  assetFamilyHints = [],
  patchCandidate = null
} = {}) {
  const familyTypes = new Set(assetFamilyHints.map((item) => item.familyType));
  const hints = [];

  for (const rule of DELIVERY_MODE_RULES) {
    const matches = collectRuleMatches(signals, rule);
    const hasTextEvidence = matches.hitCount > 0;
    if (rule.requiresTextEvidence === true && !hasTextEvidence) {
      continue;
    }
    const familyTriggerCount = (rule.familyTriggers || []).filter((familyType) => familyTypes.has(familyType)).length;
    const score = (rule.baseScore || 0) + matches.hitCount + familyTriggerCount;
    if (score <= 0) {
      continue;
    }
    hints.push({
      mode: rule.mode,
      label: DELIVERY_MODE_LABELS[rule.mode] || rule.mode,
      confidence: inferConfidence(score),
      reasons: unique([
        matches.hitCount > 0 ? `命中文本信号: ${matches.matchedTerms.join("、")}` : null,
        familyTriggerCount > 0 ? `命中资产族触发: ${(rule.familyTriggers || []).filter((familyType) => familyTypes.has(familyType)).join("、")}` : null
      ]),
      sourceCandidateIds: matches.candidateIds,
      sourceRefs: matches.sourceRefs
    });
  }

  if (hints.length === 0 && (patchCandidate?.candidateChanges || []).length > 0) {
    hints.push({
      mode: "structured_output",
      label: DELIVERY_MODE_LABELS.structured_output,
      confidence: "low",
      reasons: [
        "当前存在可审查候选变更，至少需要结构化审查载体。"
      ],
      sourceCandidateIds: [],
      sourceRefs: []
    });
  }

  return hints;
}

function buildBindingTypeHints({
  signals = [],
  deliveryModeHints = [],
  targetSystemHints = []
} = {}) {
  const deliveryModes = new Set(deliveryModeHints.map((item) => item.mode));
  const hints = [];
  const targetSystemBindingTypes = unique(targetSystemHints.flatMap((item) => item.supportedBindingTypes || []));

  for (const rule of BINDING_TYPE_RULES) {
    const matches = collectRuleMatches(signals, rule);
    const hasTextEvidence = matches.hitCount > 0;
    const hasTargetSystemEvidence = targetSystemBindingTypes.includes(rule.bindingType);
    if (!hasTextEvidence && !hasTargetSystemEvidence) {
      continue;
    }

    let score = matches.hitCount;
    if (rule.bindingType === "external_api" && deliveryModes.has("external_api_delivery")) {
      score += 1;
    }
    if (rule.bindingType === "workflow_runner" && deliveryModes.has("workflow_execution")) {
      score += 1;
    }
    if (rule.bindingType === "knowledge_connector" && deliveryModes.has("knowledge_sync")) {
      score += 1;
    }
    if (rule.bindingType === "storage_connector" && deliveryModes.has("file_bundle")) {
      score += 1;
    }
    if (rule.bindingType === "cli_adapter" && deliveryModes.has("tool_invocation")) {
      score += 1;
    }
    if (hasTargetSystemEvidence) {
      score += 1;
    }
    if (score <= 0) {
      continue;
    }
    hints.push({
      bindingType: rule.bindingType,
      label: BINDING_TYPE_LABELS[rule.bindingType] || rule.bindingType,
      confidence: inferConfidence(score),
      reasons: unique([
        matches.hitCount > 0 ? `命中文本信号: ${matches.matchedTerms.join("、")}` : null,
        matches.matchedIntentTerms.length > 0 ? `命中接入意图: ${matches.matchedIntentTerms.join("、")}` : null,
        targetSystemBindingTypes.includes(rule.bindingType) ? "存在匹配的目标系统线索。" : null,
        deliveryModes.has("external_api_delivery") && rule.bindingType === "external_api" ? "命中外部接口交付。" : null,
        deliveryModes.has("workflow_execution") && rule.bindingType === "workflow_runner" ? "命中流程执行交付。" : null,
        deliveryModes.has("knowledge_sync") && rule.bindingType === "knowledge_connector" ? "命中知识同步交付。" : null,
        deliveryModes.has("file_bundle") && rule.bindingType === "storage_connector" ? "命中文件包交付。" : null,
        deliveryModes.has("tool_invocation") && rule.bindingType === "cli_adapter" ? "命中工具调用交付。" : null
      ]),
      sourceCandidateIds: matches.candidateIds,
      sourceRefs: matches.sourceRefs
    });
  }

  return hints;
}

function buildTargetSystemHints(signals = []) {
  const hints = [];

  for (const rule of TARGET_SYSTEM_RULES) {
    const matches = collectRuleMatches(signals, rule);
    if (matches.hitCount <= 0) {
      continue;
    }
    hints.push({
      systemId: rule.systemId,
      systemType: rule.systemType,
      label: rule.label,
      role: rule.role,
      supportedBindingTypes: cloneJson(rule.supportedBindingTypes || []),
      confidence: inferConfidence(matches.hitCount + (rule.supportedBindingTypes || []).length),
      reasons: unique([
        `命中文本信号: ${matches.matchedTerms.join("、")}`,
        matches.matchedIntentTerms.length > 0 ? `命中接入意图: ${matches.matchedIntentTerms.join("、")}` : null
      ]),
      sourceCandidateIds: matches.candidateIds,
      sourceRefs: matches.sourceRefs
    });
  }

  return hints;
}

function deriveDomainKeyHint({
  candidatePool = null,
  sourceRoot = null
} = {}) {
  const projectId = normalizeText(candidatePool?.sourceSummary?.projectId || null);
  if (projectId) {
    return normalizeId(projectId, "generic_pack_domain");
  }
  const baseName = normalizeId(path.basename(sourceRoot || ""), "");
  if (baseName && !["pic", "docs", "notes", "data", "files"].includes(baseName)) {
    return baseName;
  }
  return "generic_pack_domain";
}

function buildPackIdentityHints({
  candidatePool = null,
  sourceRoot = null,
  assetFamilyHints = [],
  deliveryModeHints = []
} = {}) {
  const domainKeyHint = deriveDomainKeyHint({
    candidatePool,
    sourceRoot
  });
  const familyLabels = assetFamilyHints.slice(0, 4).map((item) => item.label);
  const deliveryLabels = deliveryModeHints.slice(0, 3).map((item) => item.label);
  return {
    domainKeyHint,
    packIdHint: `${domainKeyHint}_pack_vnext`,
    packLabelHint: domainKeyHint === "generic_pack_domain"
      ? "通用业务 Pack Blueprint"
      : `${domainKeyHint} Pack Blueprint`,
    problemStatementHint: [
      familyLabels.length > 0 ? `把资料中的${familyLabels.join("、")}` : "把资料中的知识与规则",
      deliveryLabels.length > 0 ? `整理成支持${deliveryLabels.join("、")}的通用 Pack Blueprint。` : "整理成可审查的通用 Pack Blueprint。"
    ].join("")
  };
}

function buildSuggestedDirectives({
  assetFamilyHints = [],
  deliveryModeHints = [],
  bindingTypeHints = [],
  targetSystemHints = [],
  packIdentityHints = {}
} = {}) {
  const desiredBindingTypes = unique([
    ...bindingTypeHints.map((item) => item.bindingType),
    ...targetSystemHints.flatMap((item) => item.supportedBindingTypes || []),
    ...targetSystemHints.map((item) => SYSTEM_TYPE_TO_BINDING_TYPE[item.systemType]).filter(Boolean)
  ]);

  return {
    packId: packIdentityHints.packIdHint,
    packLabel: packIdentityHints.packLabelHint,
    domainKey: packIdentityHints.domainKeyHint,
    problemStatement: packIdentityHints.problemStatementHint,
    desiredDeliveryModes: unique(deliveryModeHints.map((item) => item.mode)),
    desiredBindingTypes,
    requiredAssetFamilies: unique(assetFamilyHints.map((item) => item.familyType)),
    targetSystems: targetSystemHints.map((item) => ({
      systemId: item.systemId,
      systemType: item.systemType,
      label: item.label,
      role: item.role,
      supportedBindingTypes: cloneJson(item.supportedBindingTypes || [])
    }))
  };
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_blueprint_directives_candidate_only",
    canPublish: false,
    canCompileRuntime: false,
    canAffectPack: false,
    requiresHumanApproval: true,
    runtimeTouched: false,
    forbiddenActions: [
      "不得把自动提取结果直接当成正式 Pack 指令。",
      "不得自动接线任何企业系统。",
      "不得执行任何外部系统调用。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      directiveBoundary: "当前结果只表达建包期指令候选，不表达运行期配置。",
      extractionBoundary: "当前提取只基于资料与候选信号做确定性判断，不做模型自动决策。",
      publishBoundary: "所有提取结果都必须经过人工确认后才能继续进入后续编译。"
    }
  };
}

function buildDiagnostics({
  candidatePool = null,
  patchCandidate = null,
  assetFamilyHints = [],
  deliveryModeHints = [],
  bindingTypeHints = [],
  targetSystemHints = [],
  signals = [],
  sourceMode = "patch_candidate"
} = {}) {
  return {
    sourceMode,
    sourceCandidatePoolSchemaVersion: candidatePool?.schemaVersion || null,
    sourcePatchCandidateSchemaVersion: patchCandidate?.schemaVersion || null,
    signalCorpusCount: signals.length,
    sourceDocumentCount: (candidatePool?.sourceDocuments || []).length,
    extractedAssetFamilyCount: assetFamilyHints.length,
    extractedDeliveryModeCount: deliveryModeHints.length,
    extractedBindingTypeCount: bindingTypeHints.length,
    extractedTargetSystemCount: targetSystemHints.length,
    usesLlmDecision: false,
    runtimeTouched: false
  };
}

function buildBlueprintDirectivesCandidate({
  candidatePool = null,
  patchCandidate = null,
  sourceRoot = null,
  generatedAt = new Date().toISOString(),
  outputDir = null,
  sourceMode = "patch_candidate"
}) {
  if (!candidatePool && !patchCandidate) {
    throw new Error("buildBlueprintDirectivesCandidate 至少需要 candidatePool 或 patchCandidate。");
  }

  const signals = buildSignalCorpus({
    candidatePool,
    patchCandidate
  });
  const assetFamilyHints = buildAssetFamilyHints(patchCandidate, candidatePool);
  const deliveryModeHints = buildDeliveryModeHints({
    signals,
    assetFamilyHints,
    patchCandidate
  });
  const targetSystemHints = buildTargetSystemHints(signals);
  const bindingTypeHints = buildBindingTypeHints({
    signals,
    deliveryModeHints,
    targetSystemHints
  });
  const packIdentityHints = buildPackIdentityHints({
    candidatePool,
    sourceRoot,
    assetFamilyHints,
    deliveryModeHints
  });
  const suggestedDirectives = buildSuggestedDirectives({
    assetFamilyHints,
    deliveryModeHints,
    bindingTypeHints,
    targetSystemHints,
    packIdentityHints
  });
  const diagnostics = buildDiagnostics({
    candidatePool,
    patchCandidate,
    assetFamilyHints,
    deliveryModeHints,
    bindingTypeHints,
    targetSystemHints,
    signals,
    sourceMode
  });

  const directiveCandidate = {
    schemaVersion: "dpa_blueprint_directives_candidate_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourceMode,
    packIdentityHints,
    suggestedDirectives,
    hintCollections: {
      assetFamilyHints,
      deliveryModeHints,
      bindingTypeHints,
      targetSystemHints
    },
    safetyBoundary: buildSafetyBoundary(),
    diagnostics
  };

  if (outputDir) {
    writeJsonFile(
      path.join(path.resolve(outputDir), "dpa-blueprint-directives-candidate.json"),
      directiveCandidate
    );
  }

  return {
    directiveCandidate,
    suggestedDirectives,
    hintCollections: directiveCandidate.hintCollections,
    diagnostics
  };
}

module.exports = {
  buildBlueprintDirectivesCandidate
};
