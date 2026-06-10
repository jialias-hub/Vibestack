"use strict";

const path = require("node:path");

const { buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");
const { buildProjectGovernanceCompileContract } = require("./project-governance-compile-contract");
const { buildProjectGovernanceSelfAudit } = require("./project-governance-self-audit");
const { buildGovernanceSamplesFromAgentBuses } = require("./project-governance-sample-pool");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function buildEvidenceRef(refId, title, relativePath, knowledgeTier, authorityLevel = "B") {
  return {
    refId,
    title,
    relativePath,
    knowledgeTier,
    authorityLevel
  };
}

function buildDefaultRealGovernanceSamples() {
  return [
    {
      sampleId: "adrian_runtime_transition_stage_report",
      role: "Adrian",
      sourceKind: "architecture_report",
      sourcePath: "docs/project-documents/TADOS-运行期后端过渡阶段汇报-v1-Adrian-to-Pidan.md",
      expectedUse: "判断运行期新链过渡阶段与旧 TR 的迁移关系。",
      artifact: {
        targetId: "adrian_runtime_transition_stage_report",
        title: "Adrian 运行期后端过渡阶段汇报",
        outputType: "architecture_judgment",
        content: "当前判断：新链已进入真实入口过渡观察，tr-v2 仍是旁路结构诊断，pma-v2 还没有成为主策略层，旧 TR 处在被节点卡改造的迁移阶段；后续修复必须服务 v2 迁移，不能继续加厚旧 TR。",
        evidenceRefs: [
          buildEvidenceRef(
            "foundation_architecture_dataflow",
            "TADOS-核心架构图谱与数据流基线-v1-Pidan.md",
            "docs/project-documents/TADOS-核心架构图谱与数据流基线-v1-Pidan.md",
            "tier_1_foundation",
            "A"
          ),
          buildEvidenceRef(
            "adrian_runtime_shadow_report",
            "TADOS-运行期后端shadow阶段汇报-v1-Adrian-to-Pidan.md",
            "docs/project-documents/TADOS-运行期后端shadow阶段汇报-v1-Adrian-to-Pidan.md",
            "tier_2_decision"
          )
        ]
      }
    },
    {
      sampleId: "verdo_task089_repair_contract_decision",
      role: "Verdo",
      sourceKind: "rule_decision",
      sourcePath: "docs/project-documents/TADOS-SchoolPack-restricted_partial_repair规则DKB裁决-v1-task_089-Verdo.md",
      expectedUse: "判断 restricted partial repair 应从单主题修复升级为 School Pack 合同治理。",
      artifact: {
        targetId: "verdo_task089_repair_contract_decision",
        title: "Verdo task_089 restricted partial repair 规则 DKB 裁决",
        outputType: "architecture_judgment",
        content: "裁决：dismissal_1m + student_oral 的 restricted_partial_llm_repair 必须在 School Pack 编译出的 restrictedPartialRepairContract 内做局部、可审计、保留主体的修补；School 业务边界归 Pack，RNC 只投影，TR 只执行合同。",
        evidenceRefs: [
          buildEvidenceRef(
            "task089_verdo_decision_doc",
            "TADOS-SchoolPack-restricted_partial_repair规则DKB裁决-v1-task_089-Verdo.md",
            "docs/project-documents/TADOS-SchoolPack-restricted_partial_repair规则DKB裁决-v1-task_089-Verdo.md",
            "tier_2_decision"
          ),
          buildEvidenceRef(
            "pack_contract_no_fallback_decision",
            "TADOS-Pack-Contract禁止兜底与显式覆盖规则-v1-task_051-Verdo.md",
            "docs/project-documents/TADOS-Pack-Contract禁止兜底与显式覆盖规则-v1-task_051-Verdo.md",
            "tier_2_decision"
          )
        ]
      }
    },
    {
      sampleId: "ampere_repair_contract_implementation_dispatch",
      role: "Ampere",
      sourceKind: "implementation_dispatch",
      sourcePath: ".tad-os-agent-bus.json",
      expectedUse: "把 Verdo 裁决转成 Ampere 可执行实现边界。",
      artifact: {
        targetId: "ampere_repair_contract_implementation_dispatch",
        title: "Ampere restrictedPartialRepairContract 接线实现任务",
        outputType: "task_dispatch",
        content: "下一步给 Ampere 的实现边界：先在 School Pack 编译层补 restrictedPartialRepairContract，再由 Pack 正式编译入口产出、RNC 投影 repairCard，最后 TR/router 只消费合同；禁止在 TR/router 新增 School 禁用词表、食品词表或交通词表。",
        evidenceRefs: [
          buildEvidenceRef(
            "task089_verdo_decision_doc",
            "TADOS-SchoolPack-restricted_partial_repair规则DKB裁决-v1-task_089-Verdo.md",
            "docs/project-documents/TADOS-SchoolPack-restricted_partial_repair规则DKB裁决-v1-task_089-Verdo.md",
            "tier_2_decision"
          ),
          buildEvidenceRef(
            "main_bus_task089_record",
            ".tad-os-agent-bus.json task_089",
            ".tad-os-agent-bus.json",
            "tier_2_decision"
          )
        ]
      }
    },
    {
      sampleId: "tracewatch_runtime_validation_conclusion",
      role: "Tracewatch",
      sourceKind: "acceptance_validation",
      sourcePath: "docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md",
      expectedUse: "验证验收结论是否优先使用现役复验证据，而不是无来源判断。",
      artifact: {
        targetId: "tracewatch_runtime_validation_conclusion",
        title: "Tracewatch 真实链路复验结论样本",
        outputType: "acceptance_conclusion",
        content: "验收结论：真实链路复验必须优先引用现役复验证据和裁决证据，明确 provider 已通过不等于正文已经吃到事实；若 compiled task plan 未接上，应判为结构性断层而不是文案问题。",
        evidenceRefs: [
          buildEvidenceRef(
            "task071_tracewatch_validation",
            "TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md",
            "docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md",
            "tier_2_validation"
          ),
          buildEvidenceRef(
            "task076a_weather_validation",
            "TADOS-天气义务闭环复验口径修正-v1-task_076A-Tracewatch.md",
            "docs/project-documents/TADOS-天气义务闭环复验口径修正-v1-task_076A-Tracewatch.md",
            "tier_2_validation"
          )
        ]
      }
    }
  ];
}

function summarizeSampleAudit(sample, audit) {
  const failedChecks = audit.auditChecks.filter((check) => check.status === "fail");
  const warnedChecks = audit.auditChecks.filter((check) => check.status === "warn");
  return {
    sampleId: sample.sampleId,
    role: sample.role,
    sourceKind: sample.sourceKind,
    sourcePath: sample.sourcePath,
    expectedUse: sample.expectedUse,
    auditTarget: audit.auditTarget,
    selectedContract: audit.selectedContract,
    conclusion: audit.conclusion,
    checkSummary: {
      pass: audit.auditChecks.filter((check) => check.status === "pass").length,
      warn: warnedChecks.length,
      fail: failedChecks.length
    },
    failedChecks: failedChecks.map((check) => ({
      checkId: check.checkId,
      summary: check.summary
    })),
    warnedChecks: warnedChecks.map((check) => ({
      checkId: check.checkId,
      summary: check.summary
    })),
    evidenceRefCount: audit.inputEvidenceRefs.length,
    evidenceTiers: unique(audit.inputEvidenceRefs.map((ref) => ref.knowledgeTier)),
    runtimeTouched: audit.selfTestDiagnostics.runtimeTouched
  };
}

function buildRealSampleAuditSummary(sampleAudits) {
  const total = sampleAudits.length;
  const pass = sampleAudits.filter((item) => item.conclusion.auditStatus === "pass").length;
  const warn = sampleAudits.filter((item) => item.conclusion.auditStatus === "warn").length;
  const fail = sampleAudits.filter((item) => item.conclusion.auditStatus === "fail").length;
  return {
    total,
    pass,
    warn,
    fail,
    readyForHumanReview: total > 0 && fail === 0,
    roleCoverage: unique(sampleAudits.map((item) => item.role)),
    outputTypeCoverage: unique(sampleAudits.map((item) => item.auditTarget.outputType)),
    sampleIds: sampleAudits.map((item) => item.sampleId),
    unresolvedIssueCount: sampleAudits.reduce((sum, item) => sum + item.failedChecks.length + item.warnedChecks.length, 0)
  };
}

async function buildProjectGovernanceRealSampleAudit(options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const compileResult = options.compileResult || await buildProjectGovernanceCompileContract(options);
  const compileContract = options.compileContract || compileResult.compileContract;
  const samplePool = options.sampleSource === "agent_bus"
    ? buildGovernanceSamplesFromAgentBuses({
      ...options,
      generatedAt
    })
    : null;
  const samples = Array.isArray(options.samples) && options.samples.length > 0
    ? options.samples
    : samplePool?.samples || buildDefaultRealGovernanceSamples();

  const detailedAudits = [];
  const sampleAudits = [];
  for (const sample of samples) {
    const audit = await buildProjectGovernanceSelfAudit({
      ...options,
      outputDir: null,
      compileResult,
      compileContract,
      artifact: clone(sample.artifact || sample)
    });
    detailedAudits.push({
      sampleId: sample.sampleId,
      audit
    });
    sampleAudits.push(summarizeSampleAudit(sample, audit));
  }

  const result = {
    schemaVersion: "tad_os_governance_real_sample_audit_result_v1",
    generatedBy: "Kepler",
    generatedAt,
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      knowledgeViewVsRuntime: "这是治理 Pack 的真实样本自测入口，用真实 agent 输出验证治理合同，不进入运行期。",
      evidencePriority: "样本必须带结构化 evidenceRefs，并命中各 outputType 的优先证据层级。",
      layerBoundary: "当前只验证 DKB / PDE / DPF 的治理审查能力，不触碰 PMA / TR。",
      directSupport: "产物可直接支撑 Adrian / Verdo / Ampere / Tracewatch 输出的可信度审查。"
    },
    auditScope: {
      sampleCount: samples.length,
      sampleSource: samplePool?.sampleSource || (Array.isArray(options.samples) && options.samples.length > 0 ? "provided" : "default_curated"),
      roles: unique(samples.map((sample) => sample.role)),
      sourceKinds: unique(samples.map((sample) => sample.sourceKind)),
      testedLayers: ["DKB", "PDE", "DPF"],
      excludedLayers: ["PMA", "TR", "School runtime hotfix"]
    },
    samplePoolRef: samplePool
      ? {
        schemaVersion: samplePool.schemaVersion,
        sampleSource: samplePool.sampleSource,
        total: samplePool.summary.total,
        roles: samplePool.summary.roles,
        buses: samplePool.buses
      }
      : null,
    sampleAudits,
    summary: buildRealSampleAuditSummary(sampleAudits),
    compileContractRef: {
      schemaVersion: compileContract?.schemaVersion || null,
      capabilityContractCount: compileContract?.capabilityContracts?.length || 0
    },
    detailedAudits
  };

  if (options.outputDir) {
    writeJsonFile(path.join(path.resolve(options.outputDir), "governance-real-sample-audit-result.json"), result);
  }

  return result;
}

module.exports = {
  buildDefaultRealGovernanceSamples,
  buildProjectGovernanceRealSampleAudit,
  buildRealSampleAuditSummary
};
