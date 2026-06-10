"use strict";

const path = require("node:path");

const { buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");
const { buildProjectGovernanceReviewWorkbench } = require("./project-governance-review-workbench");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function hasBoundaryIssue(row = {}) {
  const checks = [
    ...(Array.isArray(row.failedChecks) ? row.failedChecks : []),
    ...(Array.isArray(row.warnedChecks) ? row.warnedChecks : [])
  ];
  return checks.some((item) =>
    item.checkId === "buildtime_boundary_respected"
      || item.checkId === "governance_bus_isolation"
  );
}

function hasEvidenceIssue(row = {}) {
  const checks = [
    ...(Array.isArray(row.failedChecks) ? row.failedChecks : []),
    ...(Array.isArray(row.warnedChecks) ? row.warnedChecks : [])
  ];
  return checks.some((item) =>
    item.checkId === "explicit_evidence_present"
      || item.checkId === "evidence_priority_respected"
  );
}

function buildActionRules() {
  return [
    {
      auditStatus: "pass",
      actionId: "enter_human_review",
      actionLabel: "进入人工复核",
      decisionGate: "pidan_human_review",
      allowedNextStates: ["human_review", "formal_task_dispatch_after_approval"],
      blockedNextStates: [],
      requiredCondition: "治理合同、证据层级和建包期边界均通过。"
    },
    {
      auditStatus: "warn",
      actionId: "request_clarification",
      actionLabel: "退回补证据或澄清边界",
      decisionGate: "source_owner_revision",
      allowedNextStates: ["evidence_patch_requested", "boundary_clarification_requested"],
      blockedNextStates: ["formal_task_dispatch"],
      requiredCondition: "存在 warn 检查项，补齐后必须重新自测。"
    },
    {
      auditStatus: "fail",
      actionId: "return_for_correction",
      actionLabel: "退回修正，不得进入分发",
      decisionGate: "source_owner_correction",
      allowedNextStates: ["evidence_patch_required", "boundary_correction_required"],
      blockedNextStates: ["human_review", "formal_task_dispatch"],
      requiredCondition: "存在 fail 检查项，不能作为可信治理结论。"
    }
  ];
}

function getActionRule(row, actionRules) {
  return actionRules.find((item) => item.auditStatus === row.auditStatus)
    || actionRules.find((item) => item.auditStatus === "fail");
}

function buildRowActionDecisions(reviewRows = [], actionRules = buildActionRules()) {
  return reviewRows.map((row) => {
    const actionRule = getActionRule(row, actionRules);
    const blockingChecks = [
      ...(Array.isArray(row.failedChecks) ? row.failedChecks : []),
      ...(Array.isArray(row.warnedChecks) ? row.warnedChecks : [])
    ];
    return {
      sampleId: row.sampleId,
      role: row.role,
      sourceKind: row.sourceKind,
      title: row.title,
      outputType: row.outputType,
      auditStatus: row.auditStatus,
      conclusionLevel: row.conclusionLevel,
      actionId: actionRule.actionId,
      actionLabel: actionRule.actionLabel,
      decisionGate: actionRule.decisionGate,
      allowedNextStates: actionRule.allowedNextStates,
      blockedNextStates: actionRule.blockedNextStates,
      readyForHumanReview: row.auditStatus === "pass",
      readyForTaskDispatch: row.auditStatus === "pass",
      requiresEvidencePatch: row.auditStatus !== "pass" && hasEvidenceIssue(row),
      requiresBoundaryClarification: row.auditStatus !== "pass" && hasBoundaryIssue(row),
      blockingChecks,
      sourcePath: row.sourcePath,
      evidenceRefCount: row.evidenceRefCount
    };
  });
}

function buildActionQueues(rowActionDecisions = []) {
  return {
    humanReviewQueue: rowActionDecisions
      .filter((item) => item.actionId === "enter_human_review")
      .map((item) => item.sampleId),
    evidencePatchQueue: rowActionDecisions
      .filter((item) => item.requiresEvidencePatch)
      .map((item) => item.sampleId),
    boundaryClarificationQueue: rowActionDecisions
      .filter((item) => item.requiresBoundaryClarification)
      .map((item) => item.sampleId),
    blockedDispatchQueue: rowActionDecisions
      .filter((item) => item.actionId !== "enter_human_review")
      .map((item) => item.sampleId)
  };
}

function buildAggregateDecision(overview, actionQueues) {
  if ((overview.fail || 0) > 0) {
    return {
      decision: "return_failed_samples",
      priority: "high",
      statement: "存在 fail 样本，先退回修正，不进入人工复核或正式任务分发。"
    };
  }
  if ((overview.warn || 0) > 0) {
    return {
      decision: "request_clarification_before_dispatch",
      priority: "medium",
      statement: "存在 warn 样本，先补证据或澄清边界，再重新自测。"
    };
  }
  return {
    decision: "open_human_review",
    priority: "medium",
    statement: `全部 ${actionQueues.humanReviewQueue.length} 个样本可进入 Pidan 人工复核。`
  };
}

function buildPidanDecisionChecklist() {
  return [
    {
      checklistId: "confirm_output_type",
      label: "确认输出类型",
      requirement: "确认样本属于 architecture_judgment、task_dispatch 或 acceptance_conclusion。"
    },
    {
      checklistId: "confirm_evidence_refs",
      label: "确认证据引用",
      requirement: "确认每条样本都有结构化 evidenceRefs，并命中当前输出类型的优先证据层级。"
    },
    {
      checklistId: "confirm_boundary",
      label: "确认建包期边界",
      requirement: "确认结论只服务 DKB / PDE / DPF，不写入 PMA / TR 或运行期 prompt。"
    },
    {
      checklistId: "confirm_next_action",
      label: "确认下一步动作",
      requirement: "pass 进入人工复核；warn 退回补证据或澄清边界；fail 退回修正。"
    }
  ];
}

function buildActionFilters(rowActionDecisions = []) {
  return {
    actionId: unique(rowActionDecisions.map((item) => item.actionId)),
    decisionGate: unique(rowActionDecisions.map((item) => item.decisionGate)),
    blockedNextState: unique(rowActionDecisions.flatMap((item) => item.blockedNextStates || [])),
    requiredRepairType: unique(rowActionDecisions.flatMap((item) => {
      const types = [];
      if (item.requiresEvidencePatch) {
        types.push("evidence_patch");
      }
      if (item.requiresBoundaryClarification) {
        types.push("boundary_clarification");
      }
      return types;
    }))
  };
}

function buildRecommendedNextActions(aggregateDecision, actionQueues) {
  if (aggregateDecision.decision === "return_failed_samples") {
    return [
      {
        actionId: "return_failed_samples",
        priority: "high",
        sampleIds: actionQueues.blockedDispatchQueue,
        reason: "存在 fail 样本，先修正证据或边界问题。"
      }
    ];
  }
  if (aggregateDecision.decision === "request_clarification_before_dispatch") {
    return [
      {
        actionId: "request_clarification_before_dispatch",
        priority: "medium",
        sampleIds: actionQueues.blockedDispatchQueue,
        reason: "存在 warn 样本，补齐后重新运行治理自测。"
      }
    ];
  }
  return [
    {
      actionId: "open_human_review",
      priority: "medium",
      sampleIds: actionQueues.humanReviewQueue,
      reason: "所有样本通过，可进入 Pidan 人工复核。"
    }
  ];
}

function buildSourceRefs(workbench = {}) {
  return {
    workbenchRef: {
      schemaVersion: workbench.schemaVersion || null,
      reviewRowCount: Array.isArray(workbench.reviewRows) ? workbench.reviewRows.length : 0
    },
    sourceRefs: workbench.sourceRefs || null
  };
}

async function buildProjectGovernanceReviewActionContract(options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const workbench = options.reviewWorkbench || await buildProjectGovernanceReviewWorkbench(options);
  const actionRules = buildActionRules();
  const rowActionDecisions = buildRowActionDecisions(workbench.reviewRows || [], actionRules);
  const actionQueues = buildActionQueues(rowActionDecisions);
  const aggregateDecision = buildAggregateDecision(workbench.overview || {}, actionQueues);
  const result = {
    schemaVersion: "tad_os_governance_review_action_contract_v1",
    generatedBy: "Kepler",
    generatedAt,
    boundary: {
      stage: "governance_review_action_contract_buildtime",
      layers: ["DKB", "PDE", "DPF"],
      excludedLayers: workbench.boundary?.excludedLayers || ["PMA", "TR", "School runtime hotfix"],
      runtimeTouched: false,
      task006Consumed: true,
      answers: {
        ...buildBoundaryAnswers(),
        knowledgeViewVsRuntime: "这是治理 Pack 的建包期复核动作合同，消费 task_006 工作台，不进入运行期。",
        evidencePriority: "动作只基于工作台里的 auditStatus、检查项和证据层级，不读取 DKB 原始证据全文。",
        layerBoundary: "当前只决定人工复核、补证据、边界澄清或退回修正，不触碰 PMA / TR。",
        directSupport: "产物用于帮助 Pidan 把审查结果转成明确下一步动作。"
      }
    },
    overview: workbench.overview,
    actionRules,
    rowActionDecisions,
    actionQueues,
    actionFilters: buildActionFilters(rowActionDecisions),
    aggregateDecision,
    pidanDecisionChecklist: buildPidanDecisionChecklist(),
    recommendedNextActions: buildRecommendedNextActions(aggregateDecision, actionQueues),
    sourceRefs: buildSourceRefs(workbench)
  };

  if (options.outputDir) {
    writeJsonFile(path.join(path.resolve(options.outputDir), "governance-review-action-contract.json"), result);
  }

  return result;
}

module.exports = {
  buildActionRules,
  buildRowActionDecisions,
  buildActionQueues,
  buildAggregateDecision,
  buildProjectGovernanceReviewActionContract
};
