"use strict";

const crypto = require("node:crypto");
const path = require("node:path");

const { writeJsonFile } = require("../../dkb/registry/persistence");
const { buildBoundaryAnswers } = require("../../dkb/product/pack-prd-drafter");
const { buildAssetBundleTrustSnapshot } = require("../../dkb/product/trust-snapshot");
const {
  assertBlueprintCandidateContract,
  assertAssetGraphCandidateContract,
  assertAssetBundleCandidateContract
} = require("../validation/contract-validator");

function stableId(prefix, source) {
  return `${prefix}_${crypto.createHash("sha256").update(String(source || prefix)).digest("hex").slice(0, 12)}`;
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function buildBundleIdentity(blueprintCandidate) {
  const packIdentity = blueprintCandidate.packIdentity || {};
  return {
    bundleId: stableId("bundle", `${packIdentity.blueprintId || "unknown"}\n${packIdentity.packId || "unknown"}`),
    packLabel: packIdentity.packLabel || packIdentity.packId || "Pack",
    bundleLabel: `${packIdentity.packLabel || packIdentity.packId || "Pack"} 资产 Bundle`,
    blueprintId: packIdentity.blueprintId || null,
    packId: packIdentity.packId || null,
    domainKey: packIdentity.domainKey || null
  };
}

function assertBlueprintAndAssetGraphIdentityMatch(blueprintCandidate, assetGraphCandidate) {
  const blueprintIdentity = blueprintCandidate?.packIdentity || {};
  const blueprintRef = assetGraphCandidate?.blueprintRef || {};
  const mismatches = [
    ["blueprintId", blueprintIdentity.blueprintId || null, blueprintRef.blueprintId || null],
    ["packId", blueprintIdentity.packId || null, blueprintRef.packId || null],
    ["domainKey", blueprintIdentity.domainKey || null, blueprintRef.domainKey || null]
  ].filter(([, leftValue, rightValue]) => leftValue !== rightValue);

  if (mismatches.length === 0) {
    return;
  }

  const mismatchSummary = mismatches
    .map(([field, leftValue, rightValue]) => `${field}:${leftValue || "null"}!=${rightValue || "null"}`)
    .join(";");
  throw new Error(`assetGraphCandidate.blueprintRef 与 blueprintCandidate.packIdentity 不一致，不能混合编译 Bundle。${mismatchSummary}`);
}

function buildAssetEntries(blueprintCandidate) {
  return (blueprintCandidate.assetFamilies || []).map((family) => ({
    entryId: stableId("asset_entry", family.familyId),
    familyId: family.familyId,
    familyType: family.familyType,
    label: family.label || family.familyType,
    sourceCandidateChangeIds: cloneJson(family.sourceCandidateChangeIds || []),
    targetPackAreas: cloneJson(family.targetPackAreas || []),
    reviewGateIds: [
      "gate_evidence_review",
      "gate_boundary_review",
      "gate_asset_graph_review"
    ]
  }));
}

function buildDeliveryEntries(blueprintCandidate) {
  const slots = blueprintCandidate.bindingSlots || [];
  return (blueprintCandidate.deliverySurfaces || []).map((surface) => ({
    entryId: stableId("delivery_entry", surface.surfaceId),
    surfaceId: surface.surfaceId,
    mode: surface.mode,
    label: surface.label || surface.mode,
    requiresBinding: surface.requiresBinding === true,
    compatibleBindingSlotIds: surface.requiresBinding === true
      ? slots
        .filter((slot) => (slot.compatibleDeliveryModes || []).includes(surface.mode))
        .map((slot) => slot.slotId)
      : []
  }));
}

function buildBindingEntries(blueprintCandidate) {
  return (blueprintCandidate.bindingSlots || []).map((slot) => ({
    entryId: stableId("binding_entry", slot.slotId),
    slotId: slot.slotId,
    bindingType: slot.bindingType,
    label: slot.label || slot.bindingType,
    targetSystemRef: slot.targetSystemRef || null,
    targetSystemType: slot.targetSystemType || null,
    targetSystemRole: slot.targetSystemRole || null,
    status: slot.status || null,
    compatibleDeliveryModes: cloneJson(slot.compatibleDeliveryModes || []),
    bindingContract: cloneJson(slot.bindingContract || null),
    reviewGateIds: [
      "gate_integration_binding_review"
    ]
  }));
}

function buildReviewChecklist(blueprintCandidate, bindingEntries = [], assetGraphCandidate = null) {
  const governanceReadiness = blueprintCandidate.compilationGate?.governanceReadiness || null;
  const sourceBlueprintCompilationStatus = blueprintCandidate.compilationGate?.status || null;
  const sourceBlueprintCompilationReady = blueprintCandidate.compilationGate?.status === "ready_for_blueprint_compilation";
  const sourceLineageSummary = cloneJson(blueprintCandidate?.sourcePatchCandidateRef?.sourceLineageSummary || null);
  const humanActionChecklist = [
    sourceBlueprintCompilationReady === false
      ? "先修复 Blueprint 编译门阻断，再决定是否继续综合建包。"
      : null,
    governanceReadiness?.unresolvedEvidenceCount > 0
      ? "先补齐仍未解决的证据缺口，再决定是否进入下一轮综合建包。"
      : null,
    governanceReadiness?.confirmedConflictCount > 0
      ? "先处理已确认冲突的候选，不能把冲突项带进后续正式交付链。"
      : null,
    governanceReadiness?.boundaryConflictCount > 0 || governanceReadiness?.humanDecisionCount > 0
      ? "先完成边界澄清和人工裁决，再决定候选是否保留。"
      : null,
    "确认 Blueprint 指令是否覆盖真实交付面。",
    "确认每个绑定位是否需要真实目标系统以及配置权限。",
    "确认候选变更是否已经经过人工审批与发布前验证。"
  ].filter(Boolean);
  return {
    governanceGates: (blueprintCandidate.governanceGates || []).map((gate) => ({
      gateId: gate.gateId,
      gateType: gate.gateType,
      label: gate.label,
      status: gate.gateId === "gate_asset_graph_review" && assetGraphCandidate
        ? "satisfied"
        : gate.status,
      blockingCandidateCount: gate.blockingCandidateCount ?? null,
      policyContextSummary: cloneJson(gate.policyContextSummary || null)
      })),
    governanceReadiness: cloneJson(governanceReadiness),
    sourceLineageSummary,
    sourceBlueprintCompilationStatus,
    sourceBlueprintCompilationReady,
    candidateTraceRefs: (blueprintCandidate.candidateCollections?.candidateChangeRefs || []).map((item) => ({
      changeId: item.changeId,
      candidateId: item.candidateId,
      targetPackArea: item.targetPackArea || null,
      semanticAdvisory: cloneJson(item.semanticAdvisory || null),
      governanceResolution: cloneJson(item.governanceResolution || null)
    })),
    openBindings: bindingEntries
      .filter((entry) => entry.status !== "bound")
      .map((entry) => ({
        slotId: entry.slotId,
        bindingType: entry.bindingType,
        targetSystemRef: entry.targetSystemRef || null,
        status: entry.status
      })),
    humanActionChecklist
  };
}

function buildFinalSynthesisReadiness(reviewChecklist = {}, bundleSummary = {}) {
  const governanceReadiness = reviewChecklist.governanceReadiness || {};
  const pendingGovernanceGateCount = (reviewChecklist.governanceGates || []).filter((item) => item.status !== "satisfied").length;
  const unboundBindingCount = (reviewChecklist.openBindings || []).length;
  const candidateChangeCount = Number(bundleSummary.candidateChangeCount || 0);
  const sourceBlueprintCompilationReady = reviewChecklist.sourceBlueprintCompilationReady === true;
  const sourceBlueprintCompilationStatus = reviewChecklist.sourceBlueprintCompilationStatus || null;
  const blockingReasons = [
    sourceBlueprintCompilationReady === false
      ? `Blueprint 编译门当前状态为 ${sourceBlueprintCompilationStatus || "unknown"}，当前不能进入最终综合建包。`
      : null,
    ...(Array.isArray(governanceReadiness.openReviewReasons) ? governanceReadiness.openReviewReasons : []),
    candidateChangeCount === 0 ? "当前没有 candidate change 可进入最终综合建包。" : null,
    pendingGovernanceGateCount > 0 ? `仍有 ${pendingGovernanceGateCount} 个治理 gate 未完成。` : null,
    unboundBindingCount > 0 ? `仍有 ${unboundBindingCount} 个绑定位未确认。` : null
  ].filter(Boolean);
  const canEnterFinalSynthesisLoop = sourceBlueprintCompilationReady && blockingReasons.length === 0 && candidateChangeCount > 0;

  return {
    status: canEnterFinalSynthesisLoop
      ? "candidate_ready_for_final_synthesis_loop"
      : "candidate_blocked_before_final_synthesis_loop",
    canEnterFinalSynthesisLoop,
    unresolvedEvidenceCount: governanceReadiness.unresolvedEvidenceCount || 0,
    partiallyVerifiedCount: governanceReadiness.partiallyVerifiedCount || 0,
    confirmedConflictCount: governanceReadiness.confirmedConflictCount || 0,
    boundaryConflictCount: governanceReadiness.boundaryConflictCount || 0,
    humanDecisionCount: governanceReadiness.humanDecisionCount || 0,
    pendingGovernanceGateCount,
    unboundBindingCount,
    blockingReasons
  };
}

function buildBundleSummary(blueprintCandidate, assetEntries, deliveryEntries, bindingEntries, reviewChecklist) {
  const summary = {
    assetEntryCount: assetEntries.length,
    deliveryEntryCount: deliveryEntries.length,
    bindingEntryCount: bindingEntries.length,
    unboundBindingCount: reviewChecklist.openBindings.length,
    governanceGateCount: reviewChecklist.governanceGates.length,
    pendingGovernanceGateCount: reviewChecklist.governanceGates.filter((item) => item.status !== "satisfied").length,
    candidateChangeCount: (blueprintCandidate.candidateCollections?.candidateChangeRefs || []).length,
    referencedSourceCount: Number(reviewChecklist.sourceLineageSummary?.referencedSourceCount || 0),
    referencedContainsRemoteSource: reviewChecklist.sourceLineageSummary?.referencedContainsRemoteSource === true,
    governanceReadiness: cloneJson(reviewChecklist.governanceReadiness || null),
    sourceBlueprintCompilationStatus: reviewChecklist.sourceBlueprintCompilationStatus || null,
    sourceBlueprintCompilationReady: reviewChecklist.sourceBlueprintCompilationReady === true,
    humanReviewItemCount: reviewChecklist.humanActionChecklist.length,
    runtimeTouched: false
  };
  summary.finalSynthesisReadiness = buildFinalSynthesisReadiness(reviewChecklist, summary);
  return summary;
}

function buildBundleTrustLayerSummary(blueprintCandidate, bundleSummary = {}) {
  const upstreamSourceLayer = cloneJson(blueprintCandidate?.trustLayerSummary?.sourceLayer || null);
  const upstreamSourceLineageSummary = cloneJson(upstreamSourceLayer?.sourceLineageSummary || null);
  const stageReferencedSourceLineageSummary = cloneJson(
    blueprintCandidate?.sourcePatchCandidateRef?.sourceLineageSummary || null
  );
  return {
    sourceLayer: {
      ...(upstreamSourceLayer || {}),
      sourceLineageSummary: {
        ...(upstreamSourceLineageSummary || {}),
        stage: "dpa_pack_asset_bundle_candidate",
        stageReferencedSourceLineageSummary
      }
    },
    knowledgeLayer: cloneJson(blueprintCandidate?.trustLayerSummary?.knowledgeLayer || null),
    semanticLayer: cloneJson(blueprintCandidate?.trustLayerSummary?.semanticLayer || null),
    governanceLayer: cloneJson(blueprintCandidate?.trustLayerSummary?.governanceLayer || null),
    compilationLayer: cloneJson(blueprintCandidate?.trustLayerSummary?.compilationLayer || null),
    deliveryLayer: {
      assetEntryCount: bundleSummary.assetEntryCount || 0,
      deliveryEntryCount: bundleSummary.deliveryEntryCount || 0,
      bindingEntryCount: bundleSummary.bindingEntryCount || 0,
      pendingGovernanceGateCount: bundleSummary.pendingGovernanceGateCount || 0,
      unboundBindingCount: bundleSummary.unboundBindingCount || 0,
      referencedSourceCount: bundleSummary.referencedSourceCount || 0,
      referencedContainsRemoteSource: bundleSummary.referencedContainsRemoteSource === true,
      finalSynthesisStatus: bundleSummary.finalSynthesisReadiness?.status || null,
      canEnterFinalSynthesisLoop: bundleSummary.finalSynthesisReadiness?.canEnterFinalSynthesisLoop === true
    }
  };
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_pack_asset_bundle_candidate_only",
    canPublish: false,
    canCompileRuntime: false,
    canAffectPack: false,
    requiresHumanApproval: true,
    runtimeTouched: false,
    forbiddenActions: [
      "不得把 Bundle 直接编译成运行期合同。",
      "不得自动执行 Bundle 里的绑定位。",
      "不得跳过人工审查。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      bundleBoundary: "当前 Bundle 只服务建包期审查与工作台展示。",
      executionBoundary: "Bundle 里的 bindingContract 只表达合同，不表达可执行调用。",
      publishBoundary: "Bundle 默认只能进入人工确认流程。"
    }
  };
}

function buildDiagnostics(blueprintCandidate, assetGraphCandidate, bundleSummary, sourceMode) {
  return {
    sourceMode,
    sourceBlueprintSchemaVersion: blueprintCandidate?.schemaVersion || null,
    sourceAssetGraphSchemaVersion: assetGraphCandidate?.schemaVersion || null,
    sourceBlueprintId: blueprintCandidate?.packIdentity?.blueprintId || null,
    sourceBlueprintCompilationStatus: blueprintCandidate?.compilationGate?.status || null,
    bundleSummary: cloneJson(bundleSummary),
    usesLlmDecision: false,
    runtimeTouched: false
  };
}

function buildPackAssetBundleCandidate({
  blueprintCandidate,
  assetGraphCandidate,
  generatedAt = new Date().toISOString(),
  outputDir = null,
  sourceMode = "asset_graph_candidate"
}) {
  assertBlueprintCandidateContract(blueprintCandidate);
  assertAssetGraphCandidateContract(assetGraphCandidate);
  assertBlueprintAndAssetGraphIdentityMatch(blueprintCandidate, assetGraphCandidate);

  const bundleIdentity = buildBundleIdentity(blueprintCandidate);
  const assetEntries = buildAssetEntries(blueprintCandidate);
  const deliveryEntries = buildDeliveryEntries(blueprintCandidate);
  const bindingEntries = buildBindingEntries(blueprintCandidate);
  const reviewChecklist = buildReviewChecklist(blueprintCandidate, bindingEntries, assetGraphCandidate);
  const bundleSummary = buildBundleSummary(
    blueprintCandidate,
    assetEntries,
    deliveryEntries,
    bindingEntries,
    reviewChecklist
  );
  const diagnostics = buildDiagnostics(
    blueprintCandidate,
    assetGraphCandidate,
    bundleSummary,
    sourceMode
  );

  const assetBundleCandidate = {
    schemaVersion: "dpa_pack_asset_bundle_candidate_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourceMode,
    bundleIdentity,
    sourceArtifacts: {
      blueprintId: blueprintCandidate.packIdentity?.blueprintId || null,
      blueprintSchemaVersion: blueprintCandidate.schemaVersion,
      assetGraphSchemaVersion: assetGraphCandidate.schemaVersion
    },
    manifest: {
      assetEntries,
      deliveryEntries,
      bindingEntries
    },
    reviewChecklist,
    bundleSummary,
    trustLayerSummary: buildBundleTrustLayerSummary(blueprintCandidate, bundleSummary),
    trustSnapshot: buildAssetBundleTrustSnapshot({
      bundleSummary,
      blueprintCompilationGate: blueprintCandidate?.compilationGate || null
    }),
    safetyBoundary: buildSafetyBoundary(),
    diagnostics
  };

  assertAssetBundleCandidateContract(assetBundleCandidate);

  if (outputDir) {
    writeJsonFile(
      path.join(path.resolve(outputDir), "dpa-pack-asset-bundle-candidate.json"),
      assetBundleCandidate
    );
  }

  return {
    assetBundleCandidate,
    bundleSummary,
    diagnostics
  };
}

module.exports = {
  buildPackAssetBundleCandidate
};
