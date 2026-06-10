"use strict";

const path = require("node:path");

const { buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");
const { buildProjectGovernanceRealSampleAudit } = require("./project-governance-real-sample-audit");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function normalizeRelativePath(value) {
  return typeof value === "string" ? value : null;
}

function buildBoundary(realSampleAuditResult) {
  return {
    stage: "governance_review_workbench_buildtime",
    layers: ["DKB", "PDE", "DPF"],
    excludedLayers: realSampleAuditResult?.auditScope?.excludedLayers || ["PMA", "TR", "School runtime hotfix"],
    runtimeTouched: false,
    task005Consumed: true,
    answers: {
      ...buildBoundaryAnswers(),
      knowledgeViewVsRuntime: "这是治理 Pack 的建包期审查工作台草案，消费 task_005 的真实样本批审结果，不进入运行期。",
      evidencePriority: "工作台只展示证据引用摘要和层级，不把 DKB 原始证据全文带入运行期。",
      layerBoundary: "当前只服务 DKB -> PDE -> DPF 的治理审查，不触碰 PMA / TR。",
      directSupport: "产物用于帮助 Pidan 快速筛选 agent 输出是否可进入人工复核。"
    }
  };
}

function buildOverview(summary = {}) {
  return {
    total: summary.total || 0,
    pass: summary.pass || 0,
    warn: summary.warn || 0,
    fail: summary.fail || 0,
    readyForHumanReview: Boolean(summary.readyForHumanReview),
    roleCoverage: Array.isArray(summary.roleCoverage) ? summary.roleCoverage : [],
    outputTypeCoverage: Array.isArray(summary.outputTypeCoverage) ? summary.outputTypeCoverage : []
  };
}

function buildReviewRows(sampleAudits = []) {
  return sampleAudits.map((sample) => ({
    sampleId: sample.sampleId,
    role: sample.role,
    sourceKind: sample.sourceKind,
    title: sample.auditTarget?.title || null,
    outputType: sample.auditTarget?.outputType || null,
    auditStatus: sample.conclusion?.auditStatus || null,
    conclusionLevel: sample.conclusion?.conclusionLevel || null,
    evidenceRefCount: sample.evidenceRefCount || 0,
    evidenceTiers: Array.isArray(sample.evidenceTiers) ? sample.evidenceTiers : [],
    failedChecks: Array.isArray(sample.failedChecks) ? sample.failedChecks : [],
    warnedChecks: Array.isArray(sample.warnedChecks) ? sample.warnedChecks : [],
    readyForHumanReview: sample.conclusion?.auditStatus === "pass",
    sourcePath: sample.sourcePath || null
  }));
}

function buildEvidenceColumns(detailedAudits = []) {
  const dedup = new Map();
  for (const item of detailedAudits) {
    const refs = item?.audit?.inputEvidenceRefs || [];
    for (const ref of refs) {
      const key = ref.refId || `${ref.relativePath || "unknown"}::${ref.title || "untitled"}`;
      if (!dedup.has(key)) {
        dedup.set(key, {
          refId: ref.refId || key,
          title: ref.title || path.basename(ref.relativePath || "unknown"),
          relativePath: normalizeRelativePath(ref.relativePath),
          knowledgeTier: ref.knowledgeTier || null,
          authorityLevel: ref.authorityLevel || null
        });
      }
    }
  }
  return Array.from(dedup.values());
}

function buildFilterEntries(values, sampleIdsByValue) {
  return Array.from(sampleIdsByValue.entries())
    .map(([value, sampleIds]) => ({
      value,
      count: sampleIds.length,
      sampleIds
    }))
    .sort((left, right) => String(left.value).localeCompare(String(right.value), "zh-Hans-CN"));
}

function buildIssueFilters(reviewRows = []) {
  const auditStatus = new Map();
  const role = new Map();
  const outputType = new Map();
  const checkId = new Map();
  const knowledgeTier = new Map();

  function add(map, key, sampleId) {
    if (!key) {
      return;
    }
    const list = map.get(key) || [];
    if (!list.includes(sampleId)) {
      list.push(sampleId);
    }
    map.set(key, list);
  }

  for (const row of reviewRows) {
    add(auditStatus, row.auditStatus, row.sampleId);
    add(role, row.role, row.sampleId);
    add(outputType, row.outputType, row.sampleId);
    for (const item of row.failedChecks || []) {
      add(checkId, item.checkId, row.sampleId);
    }
    for (const item of row.warnedChecks || []) {
      add(checkId, item.checkId, row.sampleId);
    }
    for (const tier of row.evidenceTiers || []) {
      add(knowledgeTier, tier, row.sampleId);
    }
  }

  return {
    auditStatus: buildFilterEntries(reviewRows.map((row) => row.auditStatus), auditStatus),
    role: buildFilterEntries(reviewRows.map((row) => row.role), role),
    outputType: buildFilterEntries(reviewRows.map((row) => row.outputType), outputType),
    checkId: buildFilterEntries([], checkId),
    knowledgeTier: buildFilterEntries([], knowledgeTier)
  };
}

function buildRecommendedNextActions(overview) {
  if (overview.fail > 0) {
    return [
      {
        actionId: "repair_evidence_or_boundary",
        priority: "high",
        reason: "存在 fail 样本，优先补证据或修正建包期边界。"
      }
    ];
  }
  if (overview.warn > 0) {
    return [
      {
        actionId: "promote_high_priority_evidence",
        priority: "medium",
        reason: "存在 warn 样本，优先补高优先级证据或澄清任务总线边界。"
      }
    ];
  }
  return [
    {
      actionId: "enter_human_review",
      priority: "medium",
      reason: "全部样本通过，可进入人工复核或转入正式任务分发。"
    }
  ];
}

function buildSourceRefs({ reviewRows, evidenceColumns, compileContractRef }) {
  return {
    sampleSources: unique(reviewRows.map((row) => row.sourcePath)).map((relativePath) => ({
      refId: `sample_source:${relativePath}`,
      relativePath,
      sourceKind: "sample_output"
    })),
    evidenceSources: evidenceColumns.map((column) => ({
      refId: column.refId,
      relativePath: column.relativePath,
      knowledgeTier: column.knowledgeTier,
      authorityLevel: column.authorityLevel
    })),
    compileContractRef: compileContractRef || null
  };
}

async function buildProjectGovernanceReviewWorkbench(options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const realSampleAuditResult = options.realSampleAuditResult || await buildProjectGovernanceRealSampleAudit(options);
  const overview = buildOverview(realSampleAuditResult.summary);
  const reviewRows = buildReviewRows(realSampleAuditResult.sampleAudits);
  const evidenceColumns = buildEvidenceColumns(realSampleAuditResult.detailedAudits);
  const issueFilters = buildIssueFilters(reviewRows);
  const recommendedNextActions = buildRecommendedNextActions(overview);
  const sourceRefs = buildSourceRefs({
    reviewRows,
    evidenceColumns,
    compileContractRef: realSampleAuditResult.compileContractRef
  });

  const result = {
    schemaVersion: "tad_os_governance_review_workbench_v1",
    generatedBy: "Kepler",
    generatedAt,
    boundary: buildBoundary(realSampleAuditResult),
    overview,
    reviewRows,
    evidenceColumns,
    issueFilters,
    recommendedNextActions,
    sourceRefs
  };

  if (options.outputDir) {
    writeJsonFile(path.join(path.resolve(options.outputDir), "governance-review-workbench.json"), result);
  }

  return result;
}

module.exports = {
  buildProjectGovernanceReviewWorkbench
};
