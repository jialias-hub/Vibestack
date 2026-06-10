"use strict";

const crypto = require("node:crypto");

const { buildProjectGovernanceReviewActionContract } = require("./project-governance-review-action-contract");

function hashSnapshotPayload(value) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(value))
    .digest("hex")
    .slice(0, 16);
}

function buildLiveRows(rowActionDecisions = []) {
  return rowActionDecisions.map((item) => ({
    sampleId: item.sampleId,
    role: item.role,
    sourceKind: item.sourceKind,
    title: item.title,
    outputType: item.outputType,
    auditStatus: item.auditStatus,
    conclusionLevel: item.conclusionLevel,
    actionId: item.actionId,
    actionLabel: item.actionLabel,
    decisionGate: item.decisionGate,
    readyForHumanReview: item.readyForHumanReview,
    readyForTaskDispatch: item.readyForTaskDispatch,
    evidenceRefCount: item.evidenceRefCount,
    blockingCheckCount: Array.isArray(item.blockingChecks) ? item.blockingChecks.length : 0,
    sourcePath: item.sourcePath
  }));
}

function buildLiveSnapshotFromActionContract(actionContract, options = {}) {
  const generatedAt = options.generatedAt || actionContract.generatedAt || new Date().toISOString();
  const rows = buildLiveRows(actionContract.rowActionDecisions || []);
  const stablePayload = {
    overview: actionContract.overview,
    aggregateDecision: actionContract.aggregateDecision,
    actionQueues: actionContract.actionQueues,
    rows
  };
  const revision = hashSnapshotPayload(stablePayload);

  return {
    schemaVersion: "tad_os_governance_live_review_workbench_snapshot_v1",
    generatedBy: "Kepler",
    generatedAt,
    revision,
    sampleSource: options.sampleSource || "default_curated",
    refreshPolicy: {
      mode: "sse_with_polling_fallback",
      eventStreamPath: "/api/v0/dkb/governance-live-review-workbench/events",
      pollingPath: "/api/v0/dkb/governance-live-review-workbench",
      recommendedIntervalMs: options.recommendedIntervalMs || 5000,
      payloadShape: "light_snapshot"
    },
    boundary: {
      stage: "governance_live_review_workbench_buildtime",
      layers: ["DKB", "PDE", "DPF"],
      excludedLayers: ["PMA", "TR", "School runtime hotfix"],
      runtimeTouched: false,
      realtimeMode: "event_stream_or_polling_snapshot"
    },
    positioning: {
      currentUse: "internal_governance_dogfood",
      productizableUse: "customer_pack_review_workbench_after_account_and_permission_layer",
      note: "当前用于 TAD OS 内部治理审查，后续可包装成客户 Pack 的可信输出审查台。"
    },
    overview: actionContract.overview,
    aggregateDecision: actionContract.aggregateDecision,
    actionQueues: actionContract.actionQueues,
    rows,
    recommendedNextActions: actionContract.recommendedNextActions,
    sourceRefs: actionContract.sourceRefs
  };
}

async function buildProjectGovernanceLiveReviewWorkbench(options = {}) {
  const actionContract = options.actionContract || await buildProjectGovernanceReviewActionContract(options);
  return buildLiveSnapshotFromActionContract(actionContract, {
    generatedAt: options.generatedAt,
    recommendedIntervalMs: options.recommendedIntervalMs,
    sampleSource: options.sampleSource
  });
}

module.exports = {
  buildLiveSnapshotFromActionContract,
  buildProjectGovernanceLiveReviewWorkbench
};
