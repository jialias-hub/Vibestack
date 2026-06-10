"use strict";

const path = require("node:path");

const { buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");
const { buildProjectGovernanceRealSampleAudit } = require("./project-governance-real-sample-audit");
const { buildProjectGovernanceReviewWorkbench } = require("./project-governance-review-workbench");
const { buildProjectGovernanceReviewActionContract } = require("./project-governance-review-action-contract");
const { buildProjectGovernanceLiveReviewWorkbench } = require("./project-governance-live-review-workbench");
const { buildProjectGovernanceWorkbenchViewModel } = require("./project-governance-workbench-view-model");

function hasCheck(row = {}, checkIds = []) {
  const checks = [
    ...(Array.isArray(row.failedChecks) ? row.failedChecks : []),
    ...(Array.isArray(row.warnedChecks) ? row.warnedChecks : [])
  ];
  return checks.some((item) => checkIds.includes(item.checkId));
}

function createSampleNotFoundError(sampleId) {
  const error = new Error(`没有找到 sampleId=${sampleId} 对应的治理输出。`);
  error.code = "governance_workbench_sample_not_found";
  error.statusCode = 404;
  return error;
}

function buildJudgment({ header, rowActionDecision }) {
  const reviewGroup = header.reviewGroup;
  const canProceed = reviewGroup === "reviewable";
  let blockingLevel = "none";
  let summary = "这条输出当前可进入人工复核。";

  if (reviewGroup === "return_for_correction") {
    blockingLevel = "blocked";
    summary = "这条输出当前存在阻断项，必须先修正后再重新提交审查。";
  } else if (reviewGroup === "needs_boundary") {
    blockingLevel = "attention";
    summary = "这条输出的边界仍需澄清，处理完成后才能进入人工复核。";
  } else if (reviewGroup === "needs_evidence") {
    blockingLevel = "attention";
    summary = "这条输出还缺关键证据，补齐后才能进入人工复核。";
  }

  return {
    summary,
    canProceed,
    blockingLevel,
    humanReviewReady: Boolean(rowActionDecision?.readyForHumanReview),
    taskDispatchReady: Boolean(rowActionDecision?.readyForTaskDispatch)
  };
}

function buildReasonBlocks({ header, row, rowActionDecision, evidenceIds }) {
  const blocks = [];
  const evidenceIssue = hasCheck(row, ["explicit_evidence_present", "evidence_priority_respected"]);
  const boundaryIssue = hasCheck(row, ["buildtime_boundary_respected", "governance_bus_isolation"]);

  if (row.evidenceRefCount > 0 && !evidenceIssue) {
    blocks.push({
      label: "证据满足",
      tone: "positive",
      explanation: "这条输出带有结构化证据引用，并且已经命中当前判断所需的关键证据。",
      sourceCheckLabel: "证据检查",
      evidenceIds
    });
  } else if (evidenceIssue || row.evidenceRefCount === 0) {
    blocks.push({
      label: "证据待补",
      tone: "warning",
      explanation: row.evidenceRefCount > 0
        ? "这条输出已有部分证据，但关键证据层级还不够，需要补齐后再审。"
        : "这条输出还没有足够的结构化证据引用，当前不能直接支撑结论。",
      sourceCheckLabel: "证据检查",
      evidenceIds
    });
  }

  if (!boundaryIssue) {
    blocks.push({
      label: "边界满足",
      tone: "positive",
      explanation: "这条输出没有越过建包期治理边界，仍然只服务 DKB / PDE / DPF。",
      sourceCheckLabel: "边界检查",
      evidenceIds: []
    });
  } else {
    blocks.push({
      label: "边界待澄清",
      tone: "warning",
      explanation: "这条输出的适用边界还不够清楚，需要先澄清后才能进入下一步复核。",
      sourceCheckLabel: "边界检查",
      evidenceIds: []
    });
  }

  if (header.reviewGroup !== "reviewable") {
    blocks.push({
      label: "仍需处理",
      tone: header.reviewGroup === "return_for_correction" ? "critical" : "warning",
      explanation: header.reason,
      sourceCheckLabel: "下一步处理",
      evidenceIds
    });
  }

  return blocks;
}

function buildEvidenceCard(item, header) {
  return {
    evidenceId: item.evidenceId,
    title: item.title,
    sourceLabel: item.sourceLabel,
    authorityLabel: item.authorityLabel,
    path: item.path,
    supports: item.supports,
    whyRelevant: `这条证据直接支撑“${header.outputTypeLabel}”的当前判断。`
  };
}

function buildEvidenceTrail({ header, sampleEvidence }) {
  const allEvidence = sampleEvidence.map((item) => buildEvidenceCard(item, header));
  const primaryEvidence = allEvidence.slice(0, 3);
  const supportingEvidence = allEvidence.slice(3);
  const missingEvidence = [];

  if (header.reviewGroup === "needs_evidence" || header.reviewGroup === "return_for_correction") {
    missingEvidence.push({
      label: "缺关键证据",
      explanation: "当前还缺能直接支撑结论的关键证据，需要补齐后再重审。"
    });
  }

  if (header.reviewGroup === "needs_boundary" || header.reviewGroup === "return_for_correction") {
    missingEvidence.push({
      label: "边界说明待补",
      explanation: "需要补清楚这条输出只服务建包期治理，不应混入运行期或业务热修语义。"
    });
  }

  let evidenceHealthLabel = "关键证据已满足";
  if (header.reviewGroup === "needs_boundary") {
    evidenceHealthLabel = "证据可追溯，边界待澄清";
  } else if (header.reviewGroup === "needs_evidence") {
    evidenceHealthLabel = "关键证据待补齐";
  } else if (header.reviewGroup === "return_for_correction") {
    evidenceHealthLabel = "证据或边界存在阻断项";
  }

  return {
    primaryEvidence,
    supportingEvidence,
    missingEvidence,
    allEvidenceCount: allEvidence.length,
    evidenceHealthLabel
  };
}

function buildActionChecklist({ header, judgment }) {
  const list = [
    {
      label: "确认当前判断",
      ownerLabel: "Pidan",
      completionCriteria: judgment.canProceed
        ? "确认这条输出是否可以进入人工复核。"
        : "确认这条输出当前不能直接进入人工复核。",
      isRequired: true
    }
  ];

  if (header.reviewGroup === "reviewable") {
    list.push({
      label: "进入人工复核",
      ownerLabel: "Pidan",
      completionCriteria: "完成人工复核结论，并决定是否进入正式任务分发。",
      isRequired: true
    });
    return list;
  }

  if (header.reviewGroup === "needs_evidence" || header.reviewGroup === "return_for_correction") {
    list.push({
      label: "补充现役裁决或复验证据",
      ownerLabel: "输出作者",
      completionCriteria: "补齐结构化证据引用，并重新提交治理审查。",
      isRequired: true
    });
  }

  if (header.reviewGroup === "needs_boundary" || header.reviewGroup === "return_for_correction") {
    list.push({
      label: "澄清适用边界",
      ownerLabel: "输出作者",
      completionCriteria: "明确这条输出只服务建包期治理，不混入运行期或业务热修语义。",
      isRequired: true
    });
  }

  list.push({
    label: "修正后重新提交审查",
    ownerLabel: "输出作者",
    completionCriteria: "完成补证据或边界修正后，重新运行治理审查并再次查看详情。",
    isRequired: true
  });

  return list;
}

function buildTechnicalDiagnostics({ sampleId, liveSnapshot, row, rowActionDecision }) {
  return {
    collapsedByDefault: true,
    schemaVersion: liveSnapshot.schemaVersion || null,
    sampleSource: liveSnapshot.sampleSource || null,
    revision: liveSnapshot.revision || null,
    auditStatus: row.auditStatus || null,
    failedChecks: row.failedChecks || [],
    warnedChecks: row.warnedChecks || [],
    sourcePath: row.sourcePath || null,
    rawFieldHints: {
      actionId: rowActionDecision?.actionId || null,
      decisionGate: rowActionDecision?.decisionGate || null,
      allowedNextStates: rowActionDecision?.allowedNextStates || [],
      blockedNextStates: rowActionDecision?.blockedNextStates || [],
      knowledgeTier: row.evidenceTiers || [],
      sampleId,
      boundary: {
        excludedLayers: liveSnapshot.boundary?.excludedLayers || ["PMA", "TR", "School runtime hotfix"],
        runtimeTouched: false,
        answers: {
          ...buildBoundaryAnswers(),
          knowledgeViewVsRuntime: "这是治理详情页的展示专用建包期合同，不进入运行期。",
          layerBoundary: "当前只服务 DKB / PDE / DPF，不触碰 PMA / TR。"
        }
      }
    }
  };
}

async function buildProjectGovernanceWorkbenchDetailViewModel(options = {}) {
  const sampleId = options.sampleId;
  if (!sampleId) {
    const error = new Error("请求必须包含 sampleId。");
    error.code = "governance_workbench_sample_id_required";
    error.statusCode = 400;
    throw error;
  }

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
  const viewModel = options.viewModel || await buildProjectGovernanceWorkbenchViewModel({
    ...options,
    realSampleAuditResult,
    reviewWorkbench,
    actionContract,
    liveSnapshot
  });

  const output = (viewModel.outputs || []).find((item) => item.sampleId === sampleId);
  const row = (reviewWorkbench.reviewRows || []).find((item) => item.sampleId === sampleId);
  const rowActionDecision = (actionContract.rowActionDecisions || []).find((item) => item.sampleId === sampleId);
  const detailedAudit = (realSampleAuditResult.detailedAudits || []).find((item) => item.sampleId === sampleId);

  if (!output || !row || !rowActionDecision || !detailedAudit) {
    throw createSampleNotFoundError(sampleId);
  }

  const sampleEvidence = (viewModel.evidenceIndex || []).filter((item) => Array.isArray(item.usedBySampleIds) && item.usedBySampleIds.includes(sampleId));
  const evidenceIds = sampleEvidence.map((item) => item.evidenceId);
  const header = {
    title: output.title,
    sourceLabel: output.sourceLabel,
    sourceKindLabel: output.sourceKindLabel,
    outputTypeLabel: output.outputTypeLabel,
    reviewGroup: output.reviewGroup,
    statusLabel: output.statusLabel,
    statusTone: output.statusTone,
    reason: output.reason,
    nextAction: output.nextAction
  };
  const judgment = buildJudgment({
    header,
    rowActionDecision
  });
  const reasonBlocks = buildReasonBlocks({
    header,
    row,
    rowActionDecision,
    evidenceIds
  });
  const evidenceTrail = buildEvidenceTrail({
    header,
    sampleEvidence
  });
  const actionChecklist = buildActionChecklist({
    header,
    judgment
  });
  const technicalDiagnostics = buildTechnicalDiagnostics({
    sampleId,
    liveSnapshot,
    row,
    rowActionDecision
  });

  const result = {
    schemaVersion: "tad_os_governance_workbench_detail_view_model_v1",
    generatedBy: "Kepler",
    generatedAt,
    sampleId,
    header,
    judgment,
    reasonBlocks,
    evidenceTrail,
    actionChecklist,
    technicalDiagnostics
  };

  if (options.outputDir) {
    writeJsonFile(path.join(path.resolve(options.outputDir), `governance-workbench-detail-${sampleId}.json`), result);
  }

  return result;
}

module.exports = {
  buildProjectGovernanceWorkbenchDetailViewModel
};
