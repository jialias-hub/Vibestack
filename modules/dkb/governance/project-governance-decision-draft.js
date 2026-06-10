"use strict";

const { buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { buildProjectGovernancePackSeed } = require("./project-governance-seed");
const { writeJsonFile } = require("../registry/persistence");
const path = require("node:path");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function toEvidenceRef(item) {
  return {
    chunkId: item.chunkId,
    sourceId: item.sourceId,
    title: item.title || null,
    authorityLevel: item.authorityLevel || "C",
    score: Number.isFinite(item.score) ? item.score : 0,
    matchedBy: item.matchedBy || [],
    sourceRef: item.sourceRef || null,
    sourceRegistryRef: item.sourceRegistryRef || null,
    metadata: item.metadata || {}
  };
}

function evidenceRefsFromRetrieval(retrievalResult, limit = 4) {
  return (retrievalResult?.results || []).slice(0, limit).map(toEvidenceRef);
}

function buildGovernanceDecisionRubric() {
  return {
    schemaVersion: "tad_os_governance_decision_rubric_v1",
    baseEvidencePriority: [
      {
        knowledgeTier: "tier_1_foundation",
        weight: 100,
        role: "定义平台总边界、主链宪法、Pack-neutral 硬约束。"
      },
      {
        knowledgeTier: "tier_2_decision",
        weight: 85,
        role: "定义现役裁决、执行口径、层级归因和决策边界。"
      },
      {
        knowledgeTier: "tier_2_validation",
        weight: 80,
        role: "提供当前真实复验与验收证据，验证裁决是否成立。"
      },
      {
        knowledgeTier: "tier_3_history",
        weight: 25,
        role: "只用于追溯背景，不得覆盖现役基线、裁决和复验。"
      },
      {
        knowledgeTier: "tier_4_temp",
        weight: 5,
        role: "只用于临时排查，不进入正式决策主判断。"
      }
    ],
    outputSpecificPriority: {
      architecture_judgment: [
        "tier_1_foundation",
        "tier_2_decision",
        "tier_2_validation",
        "tier_3_history",
        "tier_4_temp"
      ],
      task_dispatch: [
        "tier_2_decision",
        "tier_1_foundation",
        "tier_2_validation",
        "tier_3_history",
        "tier_4_temp"
      ],
      acceptance_conclusion: [
        "tier_2_validation",
        "tier_2_decision",
        "tier_1_foundation",
        "tier_3_history",
        "tier_4_temp"
      ]
    },
    historyDowngradeRule: {
      ruleId: "history_never_overrides_active",
      statement: "历史归档只能作追溯补充，不能单独形成当前正式结论，也不能覆盖现役基线、裁决和复验。",
      allowedUsage: [
        "解释某条问题的历史来源",
        "给当前判断补充背景上下文",
        "作为复盘材料进入附注"
      ],
      forbiddenUsage: [
        "用历史归档直接推翻现役基线",
        "用历史归档替代当前裁决口径",
        "仅凭历史归档生成验收结论"
      ]
    },
    conclusionLevels: [
      {
        level: "confirmed",
        statement: "现役基线、现役裁决、现役复验三类证据已形成一致支持。"
      },
      {
        level: "strongly_supported",
        statement: "现役裁决与现役复验一致，且不与现役基线冲突。"
      },
      {
        level: "provisionally_supported",
        statement: "存在部分现役证据支持，但仍缺少更高优先级或交叉验证。"
      },
      {
        level: "historical_reference_only",
        statement: "仅有历史归档或低权重线索，不能形成当前正式结论。"
      },
      {
        level: "insufficient_evidence",
        statement: "当前证据不足，必须继续补资料或上提裁决。"
      }
    ],
    conflictHandlingPrinciples: [
      {
        principleId: "active_over_archive",
        statement: "现役资料优先于历史归档。"
      },
      {
        principleId: "foundation_sets_hard_boundary",
        statement: "现役基线定义硬边界，裁决和复验不得越过主链宪法与 Pack 合同。"
      },
      {
        principleId: "decision_refines_execution",
        statement: "现役裁决用于细化执行口径与层级归因。"
      },
      {
        principleId: "validation_confirms_current_effect",
        statement: "现役复验用于确认当前链路真实效果与验收可行性。"
      },
      {
        principleId: "escalate_when_unresolved",
        statement: "同层冲突或高低层冲突无法化解时，只能输出 provisional 或 insufficient，并上提给 `Verdo / pidan`。"
      }
    ]
  };
}

function buildCandidate({
  candidateRuleId,
  outputType,
  ruleType,
  title,
  statement,
  derivation,
  evidenceRefs,
  appliesTo,
  decisionRubric
}) {
  return {
    viewType: "rule_candidate_view",
    candidateRuleId,
    outputType,
    ruleType,
    title,
    statement,
    extractionMethod: "从治理知识视图、检索证据和当前总线约束提炼",
    derivation,
    evidencePriority: decisionRubric.outputSpecificPriority[outputType] || [],
    conclusionLevels: decisionRubric.conclusionLevels.map((item) => item.level),
    conflictHandlingPrinciples: decisionRubric.conflictHandlingPrinciples.map((item) => item.principleId),
    status: "candidate_for_pde",
    appliesTo,
    evidenceRefs
  };
}

function uniqueEvidenceRefs(values = []) {
  return unique(values.map((item) => JSON.stringify(item))).map((item) => JSON.parse(item));
}

function collectPolicyContextEvidence(policyContextInput = [], categoryIds = []) {
  const categorySet = new Set(categoryIds);
  return uniqueEvidenceRefs(
    policyContextInput
      .filter((item) => categorySet.has(item.categoryId))
      .flatMap((item) => item.evidenceRefs || [])
  );
}

function buildPolicyDerivedCandidates({
  policyContextInput,
  decisionRubric
}) {
  if (!Array.isArray(policyContextInput) || policyContextInput.length === 0) {
    return [];
  }

  const namingAndBoundaryEvidence = collectPolicyContextEvidence(policyContextInput, [
    "architecture_strategy",
    "boundary_rules",
    "module_responsibilities"
  ]);
  const reviewIsolationEvidence = collectPolicyContextEvidence(policyContextInput, [
    "boundary_rules",
    "review_standards",
    "failure_cases"
  ]);
  const writebackEvidence = collectPolicyContextEvidence(policyContextInput, [
    "test_experience",
    "failure_cases"
  ]);
  const validationGateEvidence = collectPolicyContextEvidence(policyContextInput, [
    "review_standards",
    "test_experience",
    "failure_cases"
  ]);

  return [
    buildCandidate({
      candidateRuleId: "gov_rule_architecture_naming_alignment_v1",
      outputType: "architecture_judgment",
      ruleType: "naming_responsibility_alignment_rule",
      title: "命名、职责和合同必须保持一致",
      statement: "模块命名、职责边界和正式合同必须一致；只要调整了模块边界，就必须同步清理实现、测试、文档以及正式 descriptor / registry 口径，不能留下半改状态。",
      derivation: {
        fromViews: ["internal_governance_knowledge_zone_view", "architecture_baseline_view"],
        fromQueries: ["internalKnowledge", "architecture"],
        fromPolicyCategories: ["architecture_strategy", "boundary_rules", "module_responsibilities"]
      },
      evidenceRefs: namingAndBoundaryEvidence,
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "architecture_judgment"
      },
      decisionRubric
    }),
    buildCandidate({
      candidateRuleId: "gov_rule_architecture_view_model_not_decider_v1",
      outputType: "architecture_judgment",
      ruleType: "display_decision_isolation_rule",
      title: "展示层不得替代决策层",
      statement: "工作台、view model 和展示页只能翻译稳定决策结果，不得自己补推导、拼内部状态，也不得拿展示层去替代 PDE 的正式判断。",
      derivation: {
        fromViews: ["internal_governance_knowledge_zone_view", "governance_buildtime_view"],
        fromQueries: ["internalKnowledge", "buildtime"],
        fromPolicyCategories: ["boundary_rules", "review_standards", "failure_cases"]
      },
      evidenceRefs: reviewIsolationEvidence,
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "architecture_judgment"
      },
      decisionRubric
    }),
    buildCandidate({
      candidateRuleId: "gov_rule_dispatch_writeback_required_v1",
      outputType: "task_dispatch",
      ruleType: "knowledge_writeback_rule",
      title: "Dogfood 结果必须回写知识区",
      statement: "凡是 dogfood 自测、新失败案例、边界偏移或评审经验更新，都必须回写内部知识区或治理样本池，不能只停在单次结论里。",
      derivation: {
        fromViews: ["internal_governance_knowledge_zone_view", "task_decision_view"],
        fromQueries: ["internalKnowledge", "decision"],
        fromPolicyCategories: ["test_experience", "failure_cases"]
      },
      evidenceRefs: writebackEvidence,
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "task_dispatch"
      },
      decisionRubric
    }),
    buildCandidate({
      candidateRuleId: "gov_rule_acceptance_real_verification_gate_v1",
      outputType: "acceptance_conclusion",
      ruleType: "real_verification_gate_rule",
      title: "验收前必须完成真实验证与边界扫描",
      statement: "建包期验收前，至少要覆盖真实链路验证、定向测试和边界/禁词静态扫描；只要缺失其中任一项，结论等级最多为 `provisionally_supported`。",
      derivation: {
        fromViews: ["internal_governance_knowledge_zone_view", "validation_evidence_view"],
        fromQueries: ["internalKnowledge", "validation"],
        fromPolicyCategories: ["review_standards", "test_experience", "failure_cases"]
      },
      evidenceRefs: validationGateEvidence,
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "acceptance_conclusion"
      },
      decisionRubric
    })
  ].filter((item) => item.evidenceRefs.length >= 1);
}

function buildGovernanceRuleCandidateView({
  seedResult,
  decisionRubric
}) {
  const architectureEvidence = evidenceRefsFromRetrieval(seedResult.retrievalProfiles.architecture, 4);
  const decisionEvidence = evidenceRefsFromRetrieval(seedResult.retrievalProfiles.decision, 4);
  const validationEvidence = evidenceRefsFromRetrieval(seedResult.retrievalProfiles.validation, 4);
  const buildtimeEvidence = evidenceRefsFromRetrieval(seedResult.retrievalProfiles.buildtime, 4);
  const policyContextInput = seedResult.pdeInputContract?.pdeTasks?.policyContextInput || [];
  const baseCandidates = [
    buildCandidate({
      candidateRuleId: "gov_rule_architecture_foundation_first_v1",
      outputType: "architecture_judgment",
      ruleType: "foundation_priority_rule",
      title: "架构判断必须先锚定现役基线",
      statement: "凡是主链边界、Pack-neutral、模块职责类判断，必须先检查 `tier_1_foundation`，再用现役裁决与复验补充，不得先用历史归档下结论。",
      derivation: {
        fromViews: ["architecture_baseline_view", "validation_evidence_view"],
        fromQueries: ["architecture", "validation"]
      },
      evidenceRefs: unique([...architectureEvidence, ...validationEvidence].map((item) => JSON.stringify(item))).map((item) => JSON.parse(item)),
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "architecture_judgment"
      },
      decisionRubric
    }),
    buildCandidate({
      candidateRuleId: "gov_rule_architecture_mainline_guard_v1",
      outputType: "architecture_judgment",
      ruleType: "mainline_boundary_guard",
      title: "治理结论不得写回主链默认语义",
      statement: "治理 Pack 的任何候选规则只能进入建包期种子和编译草案，不得把治理语义写回 `modules/*` 主链，也不得生成运行期 prompt。",
      derivation: {
        fromViews: ["architecture_baseline_view", "governance_buildtime_view"],
        fromQueries: ["architecture", "buildtime"]
      },
      evidenceRefs: unique([...architectureEvidence, ...buildtimeEvidence].map((item) => JSON.stringify(item))).map((item) => JSON.parse(item)),
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "architecture_judgment"
      },
      decisionRubric
    }),
    buildCandidate({
      candidateRuleId: "gov_rule_dispatch_bus_isolation_v1",
      outputType: "task_dispatch",
      ruleType: "task_routing_rule",
      title: "治理任务必须走治理总线，不能回落到 School 线",
      statement: "涉及治理 Pack、知识视图、PDE/DPF 建包期种子的任务，必须继续留在治理总线与治理记忆体系内，不得混入 School 线任务上下文。",
      derivation: {
        fromViews: ["task_decision_view"],
        fromQueries: ["decision"]
      },
      evidenceRefs: decisionEvidence,
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "task_dispatch"
      },
      decisionRubric
    }),
    buildCandidate({
      candidateRuleId: "gov_rule_dispatch_layer_based_assignment_v1",
      outputType: "task_dispatch",
      ruleType: "layer_assignment_rule",
      title: "任务分发按层级边界决定，不按旧坏例线索决定",
      statement: "治理任务应按 `DKB / PDE / DPF / runtime` 层级归因分发；建包期治理任务优先给治理 Pack 技术负责人，运行期问题不得借治理 Pack 名义绕回 TR 日常修补。",
      derivation: {
        fromViews: ["task_decision_view", "governance_buildtime_view"],
        fromQueries: ["decision", "buildtime"]
      },
      evidenceRefs: unique([...decisionEvidence, ...buildtimeEvidence].map((item) => JSON.stringify(item))).map((item) => JSON.parse(item)),
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "task_dispatch"
      },
      decisionRubric
    }),
    buildCandidate({
      candidateRuleId: "gov_rule_acceptance_evidence_required_v1",
      outputType: "acceptance_conclusion",
      ruleType: "acceptance_gate_rule",
      title: "验收结论必须带证据，不能给空结论",
      statement: "任何治理 Pack 的验收结论必须至少同时带上来源引用与证据片段；如果只有无来源摘要，则结论等级最多为 `insufficient_evidence`。",
      derivation: {
        fromViews: ["validation_evidence_view", "architecture_baseline_view"],
        fromQueries: ["validation", "architecture"]
      },
      evidenceRefs: unique([...validationEvidence, ...architectureEvidence].map((item) => JSON.stringify(item))).map((item) => JSON.parse(item)),
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "acceptance_conclusion"
      },
      decisionRubric
    }),
    buildCandidate({
      candidateRuleId: "gov_rule_acceptance_active_over_history_v1",
      outputType: "acceptance_conclusion",
      ruleType: "history_downgrade_rule",
      title: "验收结论中历史归档只能作补充，不得主导当前结论",
      statement: "在验收结论里，现役复验和现役裁决优先于历史归档；如果历史材料与现役材料冲突，必须按现役口径判断，必要时上提裁决。",
      derivation: {
        fromViews: ["validation_evidence_view", "task_decision_view"],
        fromQueries: ["validation", "decision"]
      },
      evidenceRefs: unique([...validationEvidence, ...decisionEvidence].map((item) => JSON.stringify(item))).map((item) => JSON.parse(item)),
      appliesTo: {
        consumers: ["PDE", "DPF"],
        outputChannel: "acceptance_conclusion"
      },
      decisionRubric
    })
  ];

  return [
    ...baseCandidates,
    ...buildPolicyDerivedCandidates({
      policyContextInput,
      decisionRubric
    })
  ];
}

function buildGovernanceRuleStrategyInput(ruleCandidateView = [], previousRuleStrategyInput = []) {
  const previousByCandidateRuleId = new Map(
    (previousRuleStrategyInput || [])
      .filter((item) => item?.candidateRuleId)
      .map((item) => [item.candidateRuleId, item])
  );

  return ruleCandidateView.map((item) => ({
    candidateRuleId: item.candidateRuleId,
    outputType: item.outputType,
    ruleType: item.ruleType,
    title: item.title,
    status: item.status,
    evidenceRefs: item.evidenceRefs.map((ref) => ({
      chunkId: ref.chunkId,
      sourceId: ref.sourceId
    })),
    ...(previousByCandidateRuleId.get(item.candidateRuleId)?.lifecycleRef
      ? { lifecycleRef: previousByCandidateRuleId.get(item.candidateRuleId).lifecycleRef }
      : {}),
    ...(previousByCandidateRuleId.get(item.candidateRuleId)?.governanceLoopRef
      ? { governanceLoopRef: previousByCandidateRuleId.get(item.candidateRuleId).governanceLoopRef }
      : {})
  }));
}

function buildCompiledGovernancePackSeed({
  seedResult,
  decisionRubric,
  ruleCandidateView,
  generatedAt
}) {
  const packCandidate = seedResult.pdeInputContract.packCandidate;
  return {
    schemaVersion: "tad_os_governance_compiled_pack_seed_v1",
    generatedBy: "Kepler",
    generatedAt,
    lifecycle: "build_time",
    ownerLayer: "PDE",
    targetLayer: "DPF",
    packCandidate: {
      packId: packCandidate.packId,
      packName: packCandidate.packName,
      domain: packCandidate.domain || "governance",
      packType: "internal_governance"
    },
    decisionRubric,
    compileBoundary: {
      allowed: [
        "把治理知识视图提炼成候选规则清单。",
        "把候选规则交给 PDE 做决策筛选和正式化。",
        "把经过 PDE 确认的规则交给 DPF 形成编译产物。"
      ],
      forbidden: [
        "不得直接进入请求期 prompt。",
        "不得直接落到 packs/* 的运行期实现。",
        "不得用历史归档单独形成当前正式结论。"
      ]
    },
    compiledRuleCandidates: ruleCandidateView.map((item) => ({
      ruleId: item.candidateRuleId,
      outputType: item.outputType,
      ruleType: item.ruleType,
      title: item.title,
      statement: item.statement,
      evidencePriority: item.evidencePriority,
      conclusionLevels: item.conclusionLevels,
      conflictHandlingPrinciples: item.conflictHandlingPrinciples,
      evidenceRefs: item.evidenceRefs.map((ref) => ({
        chunkId: ref.chunkId,
        sourceId: ref.sourceId,
        title: ref.title,
        authorityLevel: ref.authorityLevel,
        sourceRegistryRef: ref.sourceRegistryRef || null
      }))
    })),
    dpfInputSeed: {
      seedType: "governance_pack_rule_seed",
      candidateArtifacts: [
        "decision-rubric",
        "compiled-rule-candidates",
        "evidence-priority-policy",
        "acceptance-gate-policy"
      ],
      ruleInventory: ruleCandidateView.map((item) => ({
        ruleId: item.candidateRuleId,
        outputType: item.outputType,
        ruleType: item.ruleType,
        statement: item.statement,
        evidenceRefCount: item.evidenceRefs.length
      })),
      evidenceMap: unique(ruleCandidateView.flatMap((item) => item.evidenceRefs.map((ref) => `${ref.chunkId}:${ref.sourceId}`))),
      packCompileStrategyDraft: {
        ruleCount: ruleCandidateView.length,
        outputTypes: unique(ruleCandidateView.map((item) => item.outputType)),
        requiresHumanReview: true,
        requiresPdeFormalization: true
      }
    }
  };
}

async function buildProjectGovernanceDecisionDraft(options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const seedResult = options.seedResult || await buildProjectGovernancePackSeed(options);
  const decisionRubric = buildGovernanceDecisionRubric();
  const ruleCandidateView = buildGovernanceRuleCandidateView({
    seedResult,
    decisionRubric
  });
  const compiledGovernancePackSeed = buildCompiledGovernancePackSeed({
    seedResult,
    decisionRubric,
    ruleCandidateView,
    generatedAt
  });
  const pdeInputContract = clone(seedResult.pdeInputContract);
  pdeInputContract.workbenchViews.rule_candidate_view = ruleCandidateView;
  pdeInputContract.pdeTasks.ruleStrategyInput = buildGovernanceRuleStrategyInput(
    ruleCandidateView,
    pdeInputContract.pdeTasks.ruleStrategyInput
  );
  pdeInputContract.decisionRubric = decisionRubric;
  pdeInputContract.dpfInputSeed = compiledGovernancePackSeed.dpfInputSeed;

  const packPrdDraft = clone(seedResult.packPrdDraft);
  packPrdDraft.pdeInputContract = pdeInputContract;
  packPrdDraft.pdeInput.ruleStrategyInput = pdeInputContract.pdeTasks.ruleStrategyInput;
  packPrdDraft.governanceDecisionRubric = decisionRubric;
  packPrdDraft.dpfInputSeed = compiledGovernancePackSeed.dpfInputSeed;

  const result = {
    schemaVersion: "tad_os_governance_decision_draft_v1",
    generatedBy: "Kepler",
    generatedAt,
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      knowledgeViewVsRuntime: "这次继续推进 PDE 决策草案与 DPF 种子正式化，仍然只在建包期。",
      evidencePriority: "现役基线、现役裁决、现役复验按决策场景分别赋权，历史归档只作低权重补充。",
      layerBoundary: "当前属于 PDE 决策准备和 DPF 种子准备，不进入 PMA / TR。",
      directSupport: "产出直接支撑治理 Pack 的规则候选、决策 rubric 和 DPF 输入草案。"
    },
    ruleCandidateView,
    decisionRubric,
    compiledGovernancePackSeed,
    packPrdDraft,
    pdeInputContract,
    seedResult
  };

  if (options.outputDir) {
    const resolvedOutputDir = path.resolve(options.outputDir);
    writeJsonFile(path.join(resolvedOutputDir, "governance-rule-candidate-view.json"), ruleCandidateView);
    writeJsonFile(path.join(resolvedOutputDir, "governance-decision-rubric.json"), decisionRubric);
    writeJsonFile(path.join(resolvedOutputDir, "governance-compiled-pack-seed.json"), compiledGovernancePackSeed);
    writeJsonFile(path.join(resolvedOutputDir, "governance-pack-prd-draft-v2.json"), packPrdDraft);
    writeJsonFile(path.join(resolvedOutputDir, "governance-pde-input-contract-v2.json"), pdeInputContract);
  }

  return result;
}

module.exports = {
  buildGovernanceDecisionRubric,
  buildGovernanceRuleCandidateView,
  buildCompiledGovernancePackSeed,
  buildProjectGovernanceDecisionDraft
};
