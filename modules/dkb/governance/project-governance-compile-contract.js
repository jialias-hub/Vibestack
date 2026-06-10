"use strict";

const path = require("node:path");

const { buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");
const { buildProjectGovernanceDecisionDraft } = require("./project-governance-decision-draft");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function groupBy(values, keyFn) {
  const grouped = new Map();
  for (const value of values || []) {
    const key = keyFn(value);
    const current = grouped.get(key) || [];
    current.push(value);
    grouped.set(key, current);
  }
  return grouped;
}

function dedupeEvidenceRefs(ruleCandidates = []) {
  const seen = new Set();
  const refs = [];
  for (const candidate of ruleCandidates) {
    for (const evidenceRef of candidate.evidenceRefs || []) {
      const key = `${evidenceRef.chunkId}:${evidenceRef.sourceId}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      refs.push({
        chunkId: evidenceRef.chunkId,
        sourceId: evidenceRef.sourceId,
        title: evidenceRef.title || null,
        authorityLevel: evidenceRef.authorityLevel || "C",
        sourceRegistryRef: evidenceRef.sourceRegistryRef || null
      });
    }
  }
  return refs;
}

function buildCapabilityDefinition(outputType) {
  if (outputType === "architecture_judgment") {
    return {
      label: "架构判断",
      description: "用于形成主链边界、Pack-neutral、模块职责类治理判断。",
      appliesTo: {
        reviewStage: "architecture_review",
        reviewers: ["pidan", "Verdo", "Kepler"]
      }
    };
  }
  if (outputType === "task_dispatch") {
    return {
      label: "任务分发",
      description: "用于形成治理任务分发、层级归因和责任归属规则。",
      appliesTo: {
        reviewStage: "task_dispatch_review",
        reviewers: ["pidan", "Kepler", "Adrian"]
      }
    };
  }
  return {
    label: "验收结论",
    description: "用于形成治理 Pack 的验收口径、证据门槛和结论等级规则。",
    appliesTo: {
      reviewStage: "acceptance_review",
      reviewers: ["pidan", "Tracewatch", "Kepler"]
    }
  };
}

function buildCandidateToContractMapping(ruleCandidateView = []) {
  return ruleCandidateView.map((item) => ({
    candidateRuleId: item.candidateRuleId,
    contractId: `gov_contract_${item.outputType}_v1`,
    outputType: item.outputType,
    mappingRule: "同一治理输出类型的候选规则合并到同一个 compile contract。",
    rationale: "先按治理能力分组，再按证据优先级与冲突原则形成可审核合同。"
  }));
}

function buildGovernanceCompileContract({
  decisionDraft,
  generatedAt
}) {
  const packCandidate = decisionDraft.pdeInputContract.packCandidate;
  const grouped = groupBy(decisionDraft.ruleCandidateView, (item) => item.outputType);
  const capabilityContracts = Array.from(grouped.entries()).map(([outputType, candidates]) => {
    const capability = buildCapabilityDefinition(outputType);
    const evidencePriority = decisionDraft.decisionRubric.outputSpecificPriority[outputType] || [];
    const conflictHandling = decisionDraft.decisionRubric.conflictHandlingPrinciples.map((item) => ({
      principleId: item.principleId,
      statement: item.statement
    }));
    return {
      contractId: `gov_contract_${outputType}_v1`,
      outputType,
      capabilityLabel: capability.label,
      description: capability.description,
      contractStatus: "candidate_for_review",
      appliesTo: capability.appliesTo,
      candidateRuleRefs: candidates.map((item) => ({
        candidateRuleId: item.candidateRuleId,
        ruleType: item.ruleType,
        title: item.title
      })),
      sourceEvidenceRefs: dedupeEvidenceRefs(candidates),
      evidencePriority,
      conflictHandling,
      conclusionLevels: decisionDraft.decisionRubric.conclusionLevels.map((item) => ({
        level: item.level,
        statement: item.statement
      })),
      historyDowngradeRule: decisionDraft.decisionRubric.historyDowngradeRule,
      scopeBoundary: {
        included: [
          "只服务内部治理 Pack 建包期评审。",
          "只生成可审核、可冻结、可编译的治理规则合同。"
        ],
        excluded: [
          "不进入请求期。",
          "不写入 modules/pma/*。",
          "不写入 modules/tr/*。",
          "不直接形成 packs/* 正式运行期实现。"
        ]
      }
    };
  });

  return {
    schemaVersion: "tad_os_governance_compile_contract_v1",
    generatedBy: "Kepler",
    generatedAt,
    lifecycle: "build_time",
    ownerLayer: "PDE",
    targetLayer: "DPF",
    packCandidate: {
      packId: packCandidate.packId,
      packName: packCandidate.packName,
      domain: packCandidate.domain || "governance"
    },
    candidateToContractMapping: buildCandidateToContractMapping(decisionDraft.ruleCandidateView),
    capabilityContracts
  };
}

function buildGovernanceReviewBundle({
  compileContract,
  decisionDraft
}) {
  const auditableRuleGroups = compileContract.capabilityContracts.map((contract) => ({
    groupId: `review_group_${contract.outputType}`,
    outputType: contract.outputType,
    title: `${contract.capabilityLabel}可审核规则组`,
    ruleCount: contract.candidateRuleRefs.length,
    evidenceCount: contract.sourceEvidenceRefs.length,
    priorityOrder: contract.evidencePriority,
    candidateRuleRefs: contract.candidateRuleRefs
  }));

  const conflictNotes = compileContract.capabilityContracts.map((contract) => ({
    contractId: contract.contractId,
    outputType: contract.outputType,
    notes: [
      "若现役基线与历史归档冲突，按现役基线处理。",
      "若现役裁决与现役复验冲突，先保留冲突状态并上提裁决，不得硬给 confirmed。",
      "若证据不足，则结论等级不得超过 provisionally_supported。"
    ],
    conflictHandling: contract.conflictHandling
  }));

  return {
    schemaVersion: "tad_os_governance_review_bundle_v1",
    generatedBy: "Kepler",
    generatedAt: decisionDraft.generatedAt,
    auditableRuleGroups,
    conflictNotes
  };
}

function buildFormalPackDraftBundle({
  decisionDraft,
  compileContract,
  reviewBundle,
  generatedAt
}) {
  const packCandidate = decisionDraft.pdeInputContract.packCandidate;
  return {
    schemaVersion: "tad_os_governance_pack_draft_bundle_v1",
    generatedBy: "Kepler",
    generatedAt,
    lifecycle: "build_time",
    ownerLayer: "DPF",
    reviewStatus: "candidate_for_formal_pack_review",
    packCandidate: {
      packId: packCandidate.packId,
      packName: packCandidate.packName,
      domain: packCandidate.domain || "governance",
      packType: "internal_governance"
    },
    compileContractRef: {
      schemaVersion: compileContract.schemaVersion,
      capabilityContractCount: compileContract.capabilityContracts.length
    },
    includedArtifacts: {
      decisionRubric: decisionDraft.decisionRubric,
      compiledGovernancePackSeed: decisionDraft.compiledGovernancePackSeed,
      reviewBundle
    },
    draftBundleSummary: {
      capabilityTypes: compileContract.capabilityContracts.map((item) => item.outputType),
      contractIds: compileContract.capabilityContracts.map((item) => item.contractId),
      candidateRuleCount: decisionDraft.ruleCandidateView.length,
      evidenceSourceCount: unique(
        compileContract.capabilityContracts.flatMap((item) =>
          item.sourceEvidenceRefs.map((ref) => `${ref.chunkId}:${ref.sourceId}`)
        )
      ).length
    },
    reviewChecklist: [
      "每条合同是否都带来源证据。",
      "优先级是否符合当前治理 rubric。",
      "冲突处理是否明确。",
      "适用范围是否清楚。",
      "是否仍然保持建包期边界。"
    ]
  };
}

async function buildProjectGovernanceCompileContract(options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const decisionDraft = options.decisionDraft || await buildProjectGovernanceDecisionDraft(options);
  const compileContract = buildGovernanceCompileContract({
    decisionDraft,
    generatedAt
  });
  const reviewBundle = buildGovernanceReviewBundle({
    compileContract,
    decisionDraft
  });
  const formalPackDraftBundle = buildFormalPackDraftBundle({
    decisionDraft,
    compileContract,
    reviewBundle,
    generatedAt
  });
  const pdeInputContract = clone(decisionDraft.pdeInputContract);
  pdeInputContract.compileContract = compileContract;
  pdeInputContract.formalPackDraftBundle = formalPackDraftBundle;

  const compiledGovernancePackSeed = clone(decisionDraft.compiledGovernancePackSeed);
  compiledGovernancePackSeed.compileContractRef = {
    schemaVersion: compileContract.schemaVersion,
    capabilityContractCount: compileContract.capabilityContracts.length
  };

  if (options.outputDir) {
    const resolvedOutputDir = path.resolve(options.outputDir);
    writeJsonFile(path.join(resolvedOutputDir, "governance-compile-contract.json"), compileContract);
    writeJsonFile(path.join(resolvedOutputDir, "governance-review-bundle.json"), reviewBundle);
    writeJsonFile(path.join(resolvedOutputDir, "governance-formal-pack-draft-bundle.json"), formalPackDraftBundle);
    writeJsonFile(path.join(resolvedOutputDir, "governance-pde-input-contract-v3.json"), pdeInputContract);
  }

  return {
    schemaVersion: "tad_os_governance_compile_contract_result_v1",
    generatedBy: "Kepler",
    generatedAt,
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      knowledgeViewVsRuntime: "这次是在把决策草案推进成 compile contract 和可审核 Pack 草案，仍然只在建包期。",
      evidencePriority: "每条合同都显式带证据优先级、来源证据和历史降权规则。",
      layerBoundary: "当前属于 PDE -> DPF 正式化，不进入 PMA / TR 或运行期。",
      directSupport: "产物已经可以支撑正式 Pack 草案评审和冻结前审查。"
    },
    compileContract,
    reviewBundle,
    formalPackDraftBundle,
    compiledGovernancePackSeed,
    pdeInputContract,
    decisionDraft
  };
}

module.exports = {
  buildCandidateToContractMapping,
  buildGovernanceCompileContract,
  buildGovernanceReviewBundle,
  buildFormalPackDraftBundle,
  buildProjectGovernanceCompileContract
};
