"use strict";

const path = require("node:path");

const { buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");
const { buildProjectGovernanceRealSampleAudit } = require("./project-governance-real-sample-audit");
const { buildProjectGovernanceReviewWorkbench } = require("./project-governance-review-workbench");
const { buildProjectGovernanceReviewActionContract } = require("./project-governance-review-action-contract");
const { buildProjectGovernanceLiveReviewWorkbench } = require("./project-governance-live-review-workbench");

const GROUP_ORDER = [
  "reviewable",
  "needs_evidence",
  "needs_boundary",
  "return_for_correction"
];

const RISK_PRIORITY = {
  return_for_correction: 4,
  needs_boundary: 3,
  needs_evidence: 2,
  reviewable: 1
};

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function mapOutputTypeLabel(outputType) {
  switch (outputType) {
    case "architecture_judgment":
      return "架构判断";
    case "task_dispatch":
      return "任务分发";
    case "acceptance_conclusion":
      return "验收结论";
    default:
      return "治理输出";
  }
}

function mapSourceKindLabel(sourceKind) {
  switch (sourceKind) {
    case "architecture_report":
      return "架构汇报";
    case "rule_decision":
      return "规则裁决";
    case "implementation_dispatch":
      return "实现任务";
    case "acceptance_validation":
      return "验收复验";
    default:
      return "治理样本";
  }
}

function mapAuthorityLabel(authorityLevel) {
  switch (authorityLevel) {
    case "A":
      return "高";
    case "B":
      return "中";
    case "C":
      return "一般";
    default:
      return "未标注";
  }
}

function mapEvidenceSourceLabel(relativePath) {
  const value = String(relativePath || "");
  if (value === ".tad-os-agent-bus.json") {
    return "主总线";
  }
  if (value === ".tad-os-governance-agent-bus.json") {
    return "治理总线";
  }
  if (value.startsWith("docs/project-documents/")) {
    return "项目文档";
  }
  if (value.startsWith("docs/roles/")) {
    return "角色记忆";
  }
  return path.basename(value || "unknown");
}

function resolveReviewGroup(rowActionDecision = {}) {
  if (rowActionDecision.actionId === "return_for_correction") {
    return "return_for_correction";
  }
  if (rowActionDecision.requiresBoundaryClarification) {
    return "needs_boundary";
  }
  if (rowActionDecision.requiresEvidencePatch) {
    return "needs_evidence";
  }
  return "reviewable";
}

function getGroupTone(group) {
  switch (group) {
    case "reviewable":
      return "ready";
    case "needs_evidence":
      return "attention";
    case "needs_boundary":
      return "attention";
    case "return_for_correction":
      return "critical";
    default:
      return "neutral";
  }
}

function getGroupLabel(group) {
  switch (group) {
    case "reviewable":
      return "可复核";
    case "needs_evidence":
      return "补证据";
    case "needs_boundary":
      return "澄清边界";
    case "return_for_correction":
      return "退回修正";
    default:
      return "待处理";
  }
}

function getGroupOwnerLabel(group) {
  switch (group) {
    case "reviewable":
      return "Pidan";
    case "needs_evidence":
      return "输出作者";
    case "needs_boundary":
      return "输出作者";
    case "return_for_correction":
      return "输出作者";
    default:
      return "输出作者";
  }
}

function getGroupSummary(group, count) {
  switch (group) {
    case "reviewable":
      return count > 0
        ? "这些输出已经具备复核条件，可以进入人工复核。"
        : "当前没有待人工复核的输出。";
    case "needs_evidence":
      return count > 0
        ? "这些输出还缺关键证据，需要补证据后再复核。"
        : "当前没有需要补证据的输出。";
    case "needs_boundary":
      return count > 0
        ? "这些输出需要先澄清边界，再进入下一步复核。"
        : "当前没有需要澄清边界的输出。";
    case "return_for_correction":
      return count > 0
        ? "这些输出存在阻断项，需要退回修正后再提交。"
        : "当前没有需要退回修正的输出。";
    default:
      return "当前没有待处理输出。";
  }
}

function buildRefreshView(liveSnapshot = {}) {
  return {
    label: "自动刷新",
    mode: "事件流优先，轮询兜底",
    recommendedIntervalMs: liveSnapshot.refreshPolicy?.recommendedIntervalMs || 5000
  };
}

function buildEvidenceUsage(realSampleAuditResult = {}) {
  const usageByEvidenceId = new Map();
  const usageBySampleId = new Map();

  for (const item of realSampleAuditResult.detailedAudits || []) {
    const sampleId = item.sampleId;
    const audit = item.audit || {};
    const auditTarget = audit.auditTarget || {};
    const refs = Array.isArray(audit.inputEvidenceRefs) ? audit.inputEvidenceRefs : [];
    usageBySampleId.set(sampleId, refs);
    for (const ref of refs) {
      const evidenceId = ref.refId || `${ref.relativePath || "unknown"}::${ref.title || "untitled"}`;
      const existing = usageByEvidenceId.get(evidenceId) || {
        evidenceId,
        title: ref.title || path.basename(ref.relativePath || "unknown"),
        sourceLabel: mapEvidenceSourceLabel(ref.relativePath),
        authorityLabel: mapAuthorityLabel(ref.authorityLevel),
        path: ref.relativePath || null,
        usedBySampleIds: [],
        supports: []
      };
      if (!existing.usedBySampleIds.includes(sampleId)) {
        existing.usedBySampleIds.push(sampleId);
      }
      const supportLabel = mapOutputTypeLabel(auditTarget.outputType);
      if (!existing.supports.includes(supportLabel)) {
        existing.supports.push(supportLabel);
      }
      usageByEvidenceId.set(evidenceId, existing);
    }
  }

  return {
    usageByEvidenceId,
    usageBySampleId
  };
}

function buildHeadline(overview = {}, actionGroupMap = {}) {
  const failCount = overview.fail || 0;
  const warnCount = overview.warn || 0;

  if (failCount > 0) {
    return {
      status: "blocked",
      label: "当前存在阻断项",
      reason: `有 ${failCount} 条输出需要先退回修正，暂时不能进入人工复核。`,
      primaryAction: {
        label: "查看待修正输出",
        targetGroup: "return_for_correction"
      },
      secondaryAction: {
        label: "查看风险焦点",
        targetPanel: "risk_focus"
      }
    };
  }

  if (warnCount > 0) {
    const boundaryCount = actionGroupMap.needs_boundary?.sampleIds.length || 0;
    const targetGroup = boundaryCount > 0 ? "needs_boundary" : "needs_evidence";
    return {
      status: "needs_attention",
      label: "当前需要补证据或澄清边界",
      reason: `有 ${warnCount} 条输出还不能直接进入人工复核，需要先处理待补项。`,
      primaryAction: {
        label: targetGroup === "needs_boundary" ? "查看待澄清输出" : "查看待补证据输出",
        targetGroup
      },
      secondaryAction: {
        label: "查看证据摘要",
        targetPanel: "evidence"
      }
    };
  }

  return {
    status: "ready",
    label: "当前可进入人工复核",
    reason: overview.total > 0
      ? `当前没有阻断项，${overview.total} 条输出都可进入人工复核。`
      : "当前没有阻断项。",
    primaryAction: {
      label: "查看可复核输出",
      targetGroup: "reviewable"
    },
    secondaryAction: {
      label: "查看证据摘要",
      targetPanel: "evidence"
    }
  };
}

function buildOutputReason(reviewGroup, rowActionDecision, evidenceRefs) {
  const evidenceCount = evidenceRefs.length;
  const needsEvidence = Boolean(rowActionDecision.requiresEvidencePatch);
  const needsBoundary = Boolean(rowActionDecision.requiresBoundaryClarification);

  if (reviewGroup === "return_for_correction") {
    if (needsEvidence && needsBoundary) {
      return "这条输出同时存在关键证据不足和边界问题，需要退回修正后再重审。";
    }
    if (needsBoundary) {
      return "这条输出存在明确边界问题，当前不能进入人工复核，需要先退回修正。";
    }
    if (needsEvidence || evidenceCount === 0) {
      return "这条输出缺少能支撑结论的关键证据，当前不能进入人工复核，需要先退回修正。";
    }
    return "这条输出存在阻断项，当前不能进入人工复核，需要先退回修正。";
  }

  if (reviewGroup === "needs_boundary") {
    return "这条输出已有可追溯依据，但建包期边界仍需澄清，处理后才能进入人工复核。";
  }

  if (reviewGroup === "needs_evidence") {
    return "这条输出已有部分依据，但还缺少当前结论所需的关键证据，需要补证据后再复核。";
  }

  return "这条输出已经补齐关键证据，且没有发现边界问题，可以进入人工复核。";
}

function buildNextAction(group) {
  switch (group) {
    case "reviewable":
      return {
        label: "进入人工复核",
        ownerLabel: "Pidan",
        completionCriteria: "确认输出类型、证据引用、适用边界和下一步动作。"
      };
    case "needs_evidence":
      return {
        label: "补证据后重审",
        ownerLabel: "输出作者",
        completionCriteria: "补齐结构化证据引用，并重新运行治理审查。"
      };
    case "needs_boundary":
      return {
        label: "澄清边界后重审",
        ownerLabel: "输出作者",
        completionCriteria: "明确只服务 DKB / PDE / DPF，再重新运行治理审查。"
      };
    default:
      return {
        label: "修正后重提",
        ownerLabel: "输出作者",
        completionCriteria: "修正阻断项后重新提交治理审查。"
      };
  }
}

function buildEvidenceDigest(group, evidenceRefs) {
  const primary = evidenceRefs[0] || null;
  let healthLabel = "证据待补充";
  if (group === "reviewable") {
    healthLabel = "关键证据已满足";
  } else if (group === "needs_boundary") {
    healthLabel = "证据可追溯，边界待澄清";
  } else if (group === "return_for_correction") {
    healthLabel = "当前证据或边界不足";
  }

  return {
    count: evidenceRefs.length,
    healthLabel,
    primaryEvidenceTitle: primary?.title || null
  };
}

function buildRiskFocus(outputs = []) {
  return outputs
    .filter((item) => item.reviewGroup !== "reviewable")
    .sort((left, right) => {
      const priorityDiff = (RISK_PRIORITY[right.reviewGroup] || 0) - (RISK_PRIORITY[left.reviewGroup] || 0);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return String(left.sampleId).localeCompare(String(right.sampleId), "zh-Hans-CN");
    })
    .slice(0, 3)
    .map((item) => ({
      sampleId: item.sampleId,
      severity: item.reviewGroup === "return_for_correction" ? "high" : "medium",
      label: item.statusLabel,
      reason: item.reason,
      nextActionLabel: item.nextAction.label,
      ownerLabel: item.nextAction.ownerLabel
    }));
}

function buildEvidenceSummary(outputs = [], evidenceUsage = {}, rowDecisionBySampleId = new Map()) {
  const sampleIds = outputs.map((item) => item.sampleId);
  const totalRefs = sampleIds.reduce((sum, sampleId) => {
    const refs = evidenceUsage.usageBySampleId?.get(sampleId) || [];
    return sum + refs.length;
  }, 0);
  const outputsWithEvidence = outputs.filter((item) => item.evidenceDigest.count > 0).length;
  const outputsMissingKeyEvidence = outputs.filter((item) => {
    const rowDecision = rowDecisionBySampleId.get(item.sampleId) || {};
    return Boolean(rowDecision.requiresEvidencePatch);
  }).length;

  let healthLabel = "证据待补强";
  let summaryText = "当前有输出需要继续补齐证据。";
  if (outputs.length === 0) {
    healthLabel = "暂无输出";
    summaryText = "当前没有待展示的治理输出。";
  } else if (outputsMissingKeyEvidence === 0) {
    healthLabel = "证据链完整";
    summaryText = `${outputsWithEvidence} 条输出均有结构化证据引用。`;
  } else if (outputsWithEvidence === 0) {
    healthLabel = "证据明显不足";
    summaryText = "当前没有输出具备可用的结构化证据引用。";
  } else {
    summaryText = `${outputsMissingKeyEvidence} 条输出还缺关键证据，需要补齐后再复核。`;
  }

  return {
    totalRefs,
    outputsWithEvidence,
    outputsMissingKeyEvidence,
    healthLabel,
    summaryText
  };
}

function buildEvidenceIndex(evidenceUsage = {}) {
  return Array.from(evidenceUsage.usageByEvidenceId?.values() || [])
    .sort((left, right) => String(left.title).localeCompare(String(right.title), "zh-Hans-CN"))
    .map((item) => ({
      evidenceId: item.evidenceId,
      title: item.title,
      sourceLabel: item.sourceLabel,
      authorityLabel: item.authorityLabel,
      path: item.path,
      usedBySampleIds: item.usedBySampleIds,
      supports: item.supports.join("、")
    }));
}

function buildActionGroups(outputs = []) {
  const grouped = new Map();
  for (const group of GROUP_ORDER) {
    const groupOutputs = outputs.filter((item) => item.reviewGroup === group);
    grouped.set(group, {
      group,
      label: getGroupLabel(group),
      tone: getGroupTone(group),
      count: groupOutputs.length,
      ownerLabel: getGroupOwnerLabel(group),
      summary: getGroupSummary(group, groupOutputs.length),
      sampleIds: groupOutputs.map((item) => item.sampleId)
    });
  }
  return grouped;
}

function buildTechnicalDiagnostics({
  liveSnapshot,
  reviewWorkbench,
  actionContract,
  outputs,
  rowBySampleId,
  rowDecisionBySampleId
}) {
  return {
    collapsedByDefault: true,
    snapshot: {
      schemaVersion: liveSnapshot.schemaVersion || null,
      revision: liveSnapshot.revision || null,
      sampleSource: liveSnapshot.sampleSource || null,
      refreshPolicy: liveSnapshot.refreshPolicy || null,
      boundary: {
        excludedLayers: liveSnapshot.boundary?.excludedLayers || ["PMA", "TR", "School runtime hotfix"],
        runtimeTouched: false,
        answers: {
          ...buildBoundaryAnswers(),
          knowledgeViewVsRuntime: "这是治理工作台的展示专用建包期合同，不进入运行期。",
          layerBoundary: "当前只服务 DKB / PDE / DPF，不触碰 PMA / TR。"
        }
      }
    },
    outputs: outputs.map((item) => {
      const row = rowBySampleId.get(item.sampleId) || {};
      const rowDecision = rowDecisionBySampleId.get(item.sampleId) || {};
      return {
        sampleId: item.sampleId,
        auditStatus: row.auditStatus || null,
        checkSummary: row.checkSummary || null,
        failedChecks: row.failedChecks || [],
        warnedChecks: row.warnedChecks || [],
        sourcePath: row.sourcePath || null,
        rawFieldHints: {
          actionId: rowDecision.actionId || null,
          decisionGate: rowDecision.decisionGate || null,
          allowedNextStates: rowDecision.allowedNextStates || [],
          blockedNextStates: rowDecision.blockedNextStates || [],
          knowledgeTier: row.evidenceTiers || []
        }
      };
    }),
    rawFieldHints: {
      internalFieldsHiddenFromHome: [
        "decisionGate",
        "allowedNextStates",
        "blockedNextStates",
        "checkId",
        "knowledgeTier"
      ],
      sourceSchemas: {
        liveSnapshot: liveSnapshot.schemaVersion || null,
        reviewWorkbench: reviewWorkbench.schemaVersion || null,
        reviewActionContract: actionContract.schemaVersion || null
      }
    }
  };
}

async function buildProjectGovernanceWorkbenchViewModel(options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const realSampleAuditResult = options.realSampleAuditResult || await buildProjectGovernanceRealSampleAudit(options);
  const reviewWorkbench = options.reviewWorkbench || await buildProjectGovernanceReviewWorkbench({
    ...options,
    realSampleAuditResult
  });
  const actionContract = options.actionContract || await buildProjectGovernanceReviewActionContract({
    ...options,
    reviewWorkbench
  });
  const liveSnapshot = options.liveSnapshot || await buildProjectGovernanceLiveReviewWorkbench({
    ...options,
    actionContract,
    sampleSource: realSampleAuditResult.auditScope?.sampleSource || options.sampleSource || "agent_bus"
  });

  const evidenceUsage = buildEvidenceUsage(realSampleAuditResult);
  const rowBySampleId = new Map((reviewWorkbench.reviewRows || []).map((row) => [row.sampleId, row]));
  const rowDecisionBySampleId = new Map((actionContract.rowActionDecisions || []).map((item) => [item.sampleId, item]));

  const outputs = (actionContract.rowActionDecisions || []).map((rowActionDecision) => {
    const row = rowBySampleId.get(rowActionDecision.sampleId) || {};
    const evidenceRefs = evidenceUsage.usageBySampleId.get(rowActionDecision.sampleId) || [];
    const reviewGroup = resolveReviewGroup(rowActionDecision);
    return {
      sampleId: rowActionDecision.sampleId,
      title: rowActionDecision.title || row.title || null,
      sourceLabel: rowActionDecision.role || row.role || "未知来源",
      sourceKindLabel: mapSourceKindLabel(rowActionDecision.sourceKind || row.sourceKind),
      outputTypeLabel: mapOutputTypeLabel(rowActionDecision.outputType || row.outputType),
      reviewGroup,
      statusLabel: getGroupLabel(reviewGroup),
      statusTone: getGroupTone(reviewGroup),
      reason: buildOutputReason(reviewGroup, rowActionDecision, evidenceRefs),
      nextAction: buildNextAction(reviewGroup),
      evidenceDigest: buildEvidenceDigest(reviewGroup, evidenceRefs),
      detailHref: `#/outputs/${rowActionDecision.sampleId}`,
      technicalRef: {
        diagnosticId: `diag:${rowActionDecision.sampleId}`,
        snapshotRevision: liveSnapshot.revision || null,
        sourcePath: row.sourcePath || rowActionDecision.sourcePath || null
      }
    };
  });

  const actionGroupMap = buildActionGroups(outputs);
  const headline = buildHeadline(reviewWorkbench.overview || {}, Object.fromEntries(actionGroupMap));
  const evidenceSummary = buildEvidenceSummary(outputs, evidenceUsage, rowDecisionBySampleId);
  const evidenceIndex = buildEvidenceIndex(evidenceUsage);
  const riskFocus = buildRiskFocus(outputs);
  const technicalDiagnostics = buildTechnicalDiagnostics({
    liveSnapshot,
    reviewWorkbench,
    actionContract,
    outputs,
    rowBySampleId,
    rowDecisionBySampleId
  });

  const result = {
    schemaVersion: "tad_os_governance_workbench_view_model_v1",
    generatedBy: "Kepler",
    generatedAt,
    revision: liveSnapshot.revision || null,
    refresh: buildRefreshView(liveSnapshot),
    headline,
    actionGroups: GROUP_ORDER.map((group) => actionGroupMap.get(group)),
    riskFocus,
    outputs,
    evidenceSummary,
    evidenceIndex,
    technicalDiagnostics
  };

  if (options.outputDir) {
    writeJsonFile(path.join(path.resolve(options.outputDir), "governance-workbench-view-model.json"), result);
  }

  return result;
}

module.exports = {
  buildProjectGovernanceWorkbenchViewModel
};
