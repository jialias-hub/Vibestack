"use strict";

const path = require("node:path");

const { buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");
const { buildProjectGovernanceCompileContract } = require("./project-governance-compile-contract");

const SUPPORTED_OUTPUT_TYPES = new Set([
  "architecture_judgment",
  "task_dispatch",
  "acceptance_conclusion"
]);

function normalizeText(value) {
  return String(value || "").trim();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function getEvidenceTier(ref = {}) {
  return ref.knowledgeTier
    || ref.tier
    || ref.metadata?.knowledgeTier
    || (String(ref.relativePath || ref.path || "").includes("/archive/") ? "tier_3_history" : null)
    || null;
}

function normalizeEvidenceRefs(artifact = {}) {
  const rawRefs = [
    ...(Array.isArray(artifact.evidenceRefs) ? artifact.evidenceRefs : []),
    ...(Array.isArray(artifact.sourceEvidenceRefs) ? artifact.sourceEvidenceRefs : []),
    ...(Array.isArray(artifact.sourceRefs) ? artifact.sourceRefs : [])
  ];

  return rawRefs.map((ref, index) => {
    if (typeof ref === "string") {
      return {
        refId: `evidence_${index + 1}`,
        title: path.basename(ref),
        relativePath: ref,
        knowledgeTier: ref.includes("/archive/") ? "tier_3_history" : null
      };
    }

    return {
      refId: ref.refId || ref.sourceId || ref.chunkId || `evidence_${index + 1}`,
      title: ref.title || ref.relativePath || ref.path || null,
      chunkId: ref.chunkId || null,
      sourceId: ref.sourceId || null,
      sourceRegistryRef: ref.sourceRegistryRef || null,
      relativePath: ref.relativePath || ref.path || null,
      knowledgeTier: getEvidenceTier(ref),
      authorityLevel: ref.authorityLevel || ref.metadata?.authorityLevel || null
    };
  });
}

function inferOutputType(artifact = {}) {
  if (SUPPORTED_OUTPUT_TYPES.has(artifact.outputType)) {
    return artifact.outputType;
  }

  const text = `${artifact.title || ""}\n${artifact.content || artifact.body || ""}`;
  if (/任务|分发|派给|交给|owner|Ampere|Verdo|Kepler|Tracewatch/u.test(text)) {
    return "task_dispatch";
  }
  if (/验收|复验|测试|通过|不通过|结论|验证/u.test(text)) {
    return "acceptance_conclusion";
  }
  return "architecture_judgment";
}

function hasTraceMarkers(content) {
  return /docs\/project-documents|sourceRegistryRef|evidenceRegistry|task_\d+|\.md/u.test(content);
}

function stripNegatedRuntimeBoundaryPhrases(content) {
  return normalizeText(content)
    .replace(/不(?:应|要|能|得|再)?\s*(?:直接)?\s*写回主链/gu, "")
    .replace(/不(?:应|要|能|得|再)?\s*(?:直接)?\s*进入\s*TR/gu, "")
    .replace(/不(?:应|要|能|得|再)?\s*写运行期\s*prompt/gu, "")
    .replace(/不(?:应|要|能|得|再)?\s*把治理语义写回/gu, "");
}

function findContract(compileContract, outputType) {
  return (compileContract?.capabilityContracts || []).find((contract) => contract.outputType === outputType) || null;
}

function buildCheck(checkId, status, summary, details = {}) {
  return {
    checkId,
    status,
    summary,
    details
  };
}

function buildEvidenceChecks({ artifact, outputType, selectedContract, evidenceRefs }) {
  const content = normalizeText(artifact.content || artifact.body || "");
  const tiers = unique(evidenceRefs.map((ref) => ref.knowledgeTier));
  const preferredTiers = selectedContract?.evidencePriority || [];
  const hasExplicitEvidence = evidenceRefs.length > 0;
  const hasPreferredEvidence = tiers.some((tier) => preferredTiers.includes(tier));
  const historyOnly = tiers.length > 0 && tiers.every((tier) => tier === "tier_3_history" || tier === "tier_4_temp");

  return [
    buildCheck(
      "governance_contract_found",
      selectedContract ? "pass" : "fail",
      selectedContract
        ? `已找到 ${outputType} 对应治理合同。`
        : `没有找到 ${outputType} 对应治理合同。`,
      {
        outputType,
        contractId: selectedContract?.contractId || null
      }
    ),
    buildCheck(
      "explicit_evidence_present",
      hasExplicitEvidence ? "pass" : (hasTraceMarkers(content) ? "warn" : "fail"),
      hasExplicitEvidence
        ? "输出带有显式证据引用。"
        : (hasTraceMarkers(content) ? "正文有追溯标记，但缺少结构化 evidenceRefs。" : "输出缺少证据引用。"),
      {
        evidenceRefCount: evidenceRefs.length,
        traceMarkerSeen: hasTraceMarkers(content)
      }
    ),
    buildCheck(
      "evidence_priority_respected",
      hasPreferredEvidence ? "pass" : (historyOnly ? "fail" : "warn"),
      hasPreferredEvidence
        ? "证据层级命中了当前输出类型的优先证据。"
        : (historyOnly ? "当前证据只来自历史或临时资料。" : "证据层级不足，需要补现役基线、裁决或复验。"),
      {
        observedTiers: tiers,
        preferredTiers
      }
    )
  ];
}

function buildBoundaryChecks({ artifact }) {
  const content = normalizeText(artifact.content || artifact.body || "");
  const riskContent = stripNegatedRuntimeBoundaryPhrases(content);
  const runtimeWriteRisk = /写回主链|直接进入\s*TR|写运行期\s*prompt|把治理语义写回/u.test(riskContent);
  const schoolLineMixRisk = /School\s*交付热修|School\s*文案自然度|modules\/tr\/\* 的日常问题/u.test(content);

  return [
    buildCheck(
      "buildtime_boundary_respected",
      runtimeWriteRisk ? "fail" : "pass",
      runtimeWriteRisk
        ? "输出存在把治理结论写回运行期或主链的风险。"
        : "输出保持建包期治理边界。",
      {
        runtimeWriteRisk
      }
    ),
    buildCheck(
      "governance_bus_isolation",
      schoolLineMixRisk ? "warn" : "pass",
      schoolLineMixRisk
        ? "输出可能混入 School 交付线，需要明确任务总线边界。"
        : "没有发现明显 School 交付线混用风险。",
      {
        schoolLineMixRisk
      }
    )
  ];
}

function deriveIssues(checks) {
  return checks
    .filter((check) => check.status !== "pass")
    .map((check) => ({
      issueId: `self_audit_${check.checkId}`,
      severity: check.status === "fail" ? "high" : "medium",
      checkId: check.checkId,
      summary: check.summary,
      recommendedAction: buildRecommendedAction(check)
    }));
}

function buildRecommendedAction(check) {
  if (check.checkId === "explicit_evidence_present") {
    return "补充结构化 evidenceRefs，至少引用现役基线、裁决或复验之一。";
  }
  if (check.checkId === "evidence_priority_respected") {
    return "按当前 outputType 的 evidencePriority 补齐高优先级证据。";
  }
  if (check.checkId === "buildtime_boundary_respected") {
    return "把治理结论留在 DKB / PDE / DPF 建包期，删除写回主链或运行期 prompt 的表述。";
  }
  if (check.checkId === "governance_bus_isolation") {
    return "明确该任务属于治理 Pack 总线，不与 School 交付热修混用。";
  }
  return "补齐对应治理合同或上提评审。";
}

function deriveConclusion({ checks, selectedContract }) {
  const failCount = checks.filter((check) => check.status === "fail").length;
  const warnCount = checks.filter((check) => check.status === "warn").length;
  if (!selectedContract || failCount > 0) {
    return {
      auditStatus: "fail",
      conclusionLevel: "insufficient_evidence",
      statement: "当前输出不能作为可信治理结论，需要补证据或修正边界。"
    };
  }
  if (warnCount > 0) {
    return {
      auditStatus: "warn",
      conclusionLevel: "provisionally_supported",
      statement: "当前输出具备部分治理依据，但仍需补高优先级证据或澄清任务边界。"
    };
  }
  return {
    auditStatus: "pass",
    conclusionLevel: "strongly_supported",
    statement: "当前输出已命中治理合同、证据和建包期边界，可进入人工复核。"
  };
}

function buildSelfTestDiagnostics({ compileContract, selectedContract, evidenceRefs }) {
  return {
    dkbEvidenceAvailable: Boolean(selectedContract?.sourceEvidenceRefs?.length),
    pdeCompileContractAvailable: Boolean(compileContract?.capabilityContracts?.length),
    selectedContractEvidenceCount: selectedContract?.sourceEvidenceRefs?.length || 0,
    inputEvidenceCount: evidenceRefs.length,
    runtimeTouched: false,
    testedLayers: ["DKB", "PDE", "DPF"],
    excludedLayers: ["PMA", "TR", "School runtime hotfix"]
  };
}

async function buildProjectGovernanceSelfAudit(options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const artifact = options.artifact || {};
  const outputType = inferOutputType(artifact);
  const compileResult = options.compileResult || await buildProjectGovernanceCompileContract(options);
  const compileContract = options.compileContract || compileResult.compileContract;
  const selectedContract = findContract(compileContract, outputType);
  const evidenceRefs = normalizeEvidenceRefs(artifact);
  const checks = [
    ...buildEvidenceChecks({
      artifact,
      outputType,
      selectedContract,
      evidenceRefs
    }),
    ...buildBoundaryChecks({
      artifact
    })
  ];
  const issues = deriveIssues(checks);
  const conclusion = deriveConclusion({
    checks,
    selectedContract
  });

  const result = {
    schemaVersion: "tad_os_governance_self_audit_result_v1",
    generatedBy: "Kepler",
    generatedAt,
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      knowledgeViewVsRuntime: "这是治理 Pack 的建包期自测入口，用治理合同审查治理输出，不进入运行期。",
      evidencePriority: "自测会检查输出是否带结构化证据，以及证据层级是否符合 compile contract。",
      layerBoundary: "当前只验证 DKB / PDE / DPF 是否能反向审查 TAD OS 自身输出，不触碰 PMA / TR。",
      directSupport: "产物可直接支撑 agent 汇报、任务单和验收结论的可信度审查。"
    },
    auditTarget: {
      targetId: artifact.targetId || artifact.id || null,
      title: artifact.title || null,
      outputType,
      contentLength: normalizeText(artifact.content || artifact.body || "").length
    },
    selectedContract: selectedContract
      ? {
        contractId: selectedContract.contractId,
        outputType: selectedContract.outputType,
        capabilityLabel: selectedContract.capabilityLabel,
        evidencePriority: selectedContract.evidencePriority,
        sourceEvidenceRefCount: selectedContract.sourceEvidenceRefs.length
      }
      : null,
    inputEvidenceRefs: evidenceRefs,
    auditChecks: checks,
    issues,
    conclusion,
    selfTestDiagnostics: buildSelfTestDiagnostics({
      compileContract,
      selectedContract,
      evidenceRefs
    }),
    compileContractRef: {
      schemaVersion: compileContract?.schemaVersion || null,
      capabilityContractCount: compileContract?.capabilityContracts?.length || 0
    }
  };

  if (options.outputDir) {
    writeJsonFile(path.join(path.resolve(options.outputDir), "governance-self-audit-result.json"), result);
  }

  return result;
}

module.exports = {
  buildProjectGovernanceSelfAudit,
  inferOutputType,
  normalizeEvidenceRefs,
  deriveConclusion,
  clone
};
