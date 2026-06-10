"use strict";

const {
  DELIVERY_MODE_LABELS,
  BINDING_TYPE_LABELS,
  ALLOWED_ASSET_FAMILY_TYPES,
  TARGET_PACK_AREA_TO_FAMILY
} = require("../catalogs/pack-catalog");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertArray(value, label) {
  assert(Array.isArray(value), `${label} 必须是数组。`);
}

function assertObject(value, label) {
  assert(isObject(value), `${label} 必须是对象。`);
}

function assertString(value, label) {
  assert(typeof value === "string" && value.trim().length > 0, `${label} 必须是非空字符串。`);
}

function assertBoolean(value, label) {
  assert(typeof value === "boolean", `${label} 必须是布尔值。`);
}

function assertNumber(value, label) {
  assert(typeof value === "number" && Number.isFinite(value), `${label} 必须是有限数字。`);
}

function assertNonNegativeInteger(value, label) {
  assert(Number.isInteger(value) && value >= 0, `${label} 必须是大于等于 0 的整数。`);
}

function assertLiteral(value, expected, label) {
  assert(value === expected, `${label} 必须等于 ${expected}。`);
}

function assertFinalSynthesisReadinessContract(readiness, label) {
  assertObject(readiness, label);
  assertString(readiness.status, `${label}.status`);
  assertBoolean(readiness.canEnterFinalSynthesisLoop, `${label}.canEnterFinalSynthesisLoop`);
  assertNonNegativeInteger(readiness.unresolvedEvidenceCount, `${label}.unresolvedEvidenceCount`);
  assertNonNegativeInteger(readiness.partiallyVerifiedCount, `${label}.partiallyVerifiedCount`);
  assertNonNegativeInteger(readiness.confirmedConflictCount, `${label}.confirmedConflictCount`);
  assertNonNegativeInteger(readiness.boundaryConflictCount, `${label}.boundaryConflictCount`);
  assertNonNegativeInteger(readiness.humanDecisionCount, `${label}.humanDecisionCount`);
  assertNonNegativeInteger(readiness.pendingGovernanceGateCount, `${label}.pendingGovernanceGateCount`);
  assertNonNegativeInteger(readiness.unboundBindingCount, `${label}.unboundBindingCount`);
  assertArray(readiness.blockingReasons, `${label}.blockingReasons`);
  for (const [index, reason] of readiness.blockingReasons.entries()) {
    assertString(reason, `${label}.blockingReasons[${index}]`);
  }
  const expectedStatus = readiness.canEnterFinalSynthesisLoop
    ? "candidate_ready_for_final_synthesis_loop"
    : "candidate_blocked_before_final_synthesis_loop";
  assert(readiness.status === expectedStatus, `${label}.status 必须与 canEnterFinalSynthesisLoop 一致。`);
  const totalBlockingCount = readiness.unresolvedEvidenceCount
    + readiness.partiallyVerifiedCount
    + readiness.confirmedConflictCount
    + readiness.boundaryConflictCount
    + readiness.humanDecisionCount
    + readiness.pendingGovernanceGateCount
    + readiness.unboundBindingCount;
  if (readiness.canEnterFinalSynthesisLoop) {
    assert(totalBlockingCount === 0, `${label} 已标记可进入最终综合建包，但仍存在阻断计数。`);
    assert(readiness.blockingReasons.length === 0, `${label} 已标记可进入最终综合建包，blockingReasons 必须为空。`);
  } else {
    assert(
      totalBlockingCount > 0 || readiness.blockingReasons.length > 0,
      `${label} 已标记阻断，但没有提供任何阻断依据。`
    );
    assert(readiness.blockingReasons.length > 0, `${label} 已标记阻断时必须提供 blockingReasons。`);
  }
}

function assertTrustSnapshot(snapshot, label) {
  assertObject(snapshot, `${label}.trustSnapshot`);
  assertString(snapshot.trustState, `${label}.trustSnapshot.trustState`);
  assertArray(snapshot.trustedSignals, `${label}.trustSnapshot.trustedSignals`);
  assertArray(snapshot.openRisks, `${label}.trustSnapshot.openRisks`);
  assert(typeof snapshot.humanReviewRequired === "boolean", `${label}.trustSnapshot.humanReviewRequired 必须是布尔值。`);
  assert(typeof snapshot.canProceed === "boolean", `${label}.trustSnapshot.canProceed 必须是布尔值。`);
  assert(snapshot.nextStage === null || typeof snapshot.nextStage === "string", `${label}.trustSnapshot.nextStage 必须是字符串或 null。`);
  assertString(snapshot.proceedCondition, `${label}.trustSnapshot.proceedCondition`);
}

function assertBoundaryFlags(boundary, label) {
  assertObject(boundary, `${label}.safetyBoundary`);
  assert(boundary.canAffectPack === false, `${label}.safetyBoundary.canAffectPack 必须为 false。`);
  assert(boundary.requiresHumanApproval === true, `${label}.safetyBoundary.requiresHumanApproval 必须为 true。`);
  assert(boundary.runtimeTouched === false, `${label}.safetyBoundary.runtimeTouched 必须为 false。`);
}

function assertPatchCandidateContract(patchCandidate) {
  assertObject(patchCandidate, "patchCandidate");
  assertLiteral(patchCandidate.schemaVersion, "dpf_pack_patch_candidate_v1", "patchCandidate.schemaVersion");
  assertObject(patchCandidate.sourceBuildStrategyRef, "patchCandidate.sourceBuildStrategyRef");
  assertObject(patchCandidate.patchCandidateSummary, "patchCandidate.patchCandidateSummary");
  if (patchCandidate.patchCompilationGate !== undefined) {
    assertObject(patchCandidate.patchCompilationGate, "patchCandidate.patchCompilationGate");
    assertString(patchCandidate.patchCompilationGate.status, "patchCandidate.patchCompilationGate.status");
    assertBoolean(patchCandidate.patchCompilationGate.ready, "patchCandidate.patchCompilationGate.ready");
    assertArray(patchCandidate.patchCompilationGate.blockingReasons || [], "patchCandidate.patchCompilationGate.blockingReasons");
    assertObject(patchCandidate.patchCompilationGate.reviewReadiness || {}, "patchCandidate.patchCompilationGate.reviewReadiness");
    if ("queueIntegrityPassed" in (patchCandidate.patchCompilationGate.reviewReadiness || {})) {
      assertBoolean(
        patchCandidate.patchCompilationGate.reviewReadiness.queueIntegrityPassed,
        "patchCandidate.patchCompilationGate.reviewReadiness.queueIntegrityPassed"
      );
    }
  }
  if (patchCandidate.candidateCompilationIntake !== undefined) {
    assertObject(patchCandidate.candidateCompilationIntake, "patchCandidate.candidateCompilationIntake");
    assertBoolean(
      patchCandidate.candidateCompilationIntake.queueIntegrityPassed,
      "patchCandidate.candidateCompilationIntake.queueIntegrityPassed"
    );
  }
  assertArray(patchCandidate.candidateChanges, "patchCandidate.candidateChanges");
  assertTrustSnapshot(patchCandidate.trustSnapshot, "patchCandidate");
  assertBoundaryFlags(patchCandidate.safetyBoundary, "patchCandidate");

  for (const change of patchCandidate.candidateChanges) {
    assertObject(change, "patchCandidate.candidateChanges[*]");
    assertString(change.changeId, "patchCandidate.candidateChanges[*].changeId");
    assertString(change.candidateId, "patchCandidate.candidateChanges[*].candidateId");
    assert(
      TARGET_PACK_AREA_TO_FAMILY[change.targetPackArea] || change.targetPackArea === "reviewOnly",
      "patchCandidate.candidateChanges[*].targetPackArea 不在允许范围内。"
    );
    assertObject(change.proposedPatchShape, "patchCandidate.candidateChanges[*].proposedPatchShape");
    assertLiteral(change.proposedPatchShape.patchShapeVersion, "dpf_pack_patch_candidate_fragment_v1", "patchCandidate.candidateChanges[*].proposedPatchShape.patchShapeVersion");
    assert(change.canAffectPack === false, "patchCandidate.candidateChanges[*].canAffectPack 必须为 false。");
    assert(change.isExecutablePatch === false, "patchCandidate.candidateChanges[*].isExecutablePatch 必须为 false。");
    assertArray(change.policyContextRefs || [], "patchCandidate.candidateChanges[*].policyContextRefs");
    assertArray(change.sourceRefs || [], "patchCandidate.candidateChanges[*].sourceRefs");
    assertArray(change.evidenceIds || [], "patchCandidate.candidateChanges[*].evidenceIds");
    if (change.sourceCompilationQueueRef !== undefined && change.sourceCompilationQueueRef !== null) {
      assertObject(change.sourceCompilationQueueRef, "patchCandidate.candidateChanges[*].sourceCompilationQueueRef");
      assert(
        change.sourceCompilationQueueRef.decisionId === null || typeof change.sourceCompilationQueueRef.decisionId === "string",
        "patchCandidate.candidateChanges[*].sourceCompilationQueueRef.decisionId 必须是字符串或 null。"
      );
      assert(
        change.sourceCompilationQueueRef.candidateId === null || typeof change.sourceCompilationQueueRef.candidateId === "string",
        "patchCandidate.candidateChanges[*].sourceCompilationQueueRef.candidateId 必须是字符串或 null。"
      );
      assert(
        change.sourceCompilationQueueRef.approvalMode === null || typeof change.sourceCompilationQueueRef.approvalMode === "string",
        "patchCandidate.candidateChanges[*].sourceCompilationQueueRef.approvalMode 必须是字符串或 null。"
      );
    }
  }
}

function assertBlueprintCandidateContract(blueprintCandidate) {
  assertObject(blueprintCandidate, "blueprintCandidate");
  assertLiteral(blueprintCandidate.schemaVersion, "dpa_pack_blueprint_candidate_v1", "blueprintCandidate.schemaVersion");
  assertObject(blueprintCandidate.packIdentity, "blueprintCandidate.packIdentity");
  assertString(blueprintCandidate.packIdentity.packId, "blueprintCandidate.packIdentity.packId");
  assertString(blueprintCandidate.packIdentity.packLabel, "blueprintCandidate.packIdentity.packLabel");
  assertString(blueprintCandidate.packIdentity.domainKey, "blueprintCandidate.packIdentity.domainKey");
  assertString(blueprintCandidate.packIdentity.blueprintId, "blueprintCandidate.packIdentity.blueprintId");
  assertString(blueprintCandidate.packIdentity.problemStatement, "blueprintCandidate.packIdentity.problemStatement");
  assertObject(blueprintCandidate.sourcePatchCandidateRef, "blueprintCandidate.sourcePatchCandidateRef");
  assertObject(blueprintCandidate.blueprintDirectives, "blueprintCandidate.blueprintDirectives");
  assertArray(blueprintCandidate.assetFamilies, "blueprintCandidate.assetFamilies");
  assertArray(blueprintCandidate.deliverySurfaces, "blueprintCandidate.deliverySurfaces");
  assertArray(blueprintCandidate.bindingSlots, "blueprintCandidate.bindingSlots");
  assertArray(blueprintCandidate.governanceGates, "blueprintCandidate.governanceGates");
  assertObject(blueprintCandidate.candidateCollections, "blueprintCandidate.candidateCollections");
  assertObject(blueprintCandidate.trustLayerSummary, "blueprintCandidate.trustLayerSummary");
  assertTrustSnapshot(blueprintCandidate.trustSnapshot, "blueprintCandidate");
  assertBoundaryFlags(blueprintCandidate.safetyBoundary, "blueprintCandidate");

  for (const family of blueprintCandidate.assetFamilies) {
    assertObject(family, "blueprintCandidate.assetFamilies[*]");
    assert(ALLOWED_ASSET_FAMILY_TYPES.includes(family.familyType), "blueprintCandidate.assetFamilies[*].familyType 不在允许范围内。");
    assert(family.executable === false, "blueprintCandidate.assetFamilies[*].executable 必须为 false。");
  }

  for (const surface of blueprintCandidate.deliverySurfaces) {
    assertObject(surface, "blueprintCandidate.deliverySurfaces[*]");
    assert(DELIVERY_MODE_LABELS[surface.mode], "blueprintCandidate.deliverySurfaces[*].mode 不在允许范围内。");
    assert(surface.executable === false, "blueprintCandidate.deliverySurfaces[*].executable 必须为 false。");
  }

  for (const slot of blueprintCandidate.bindingSlots) {
    assertObject(slot, "blueprintCandidate.bindingSlots[*]");
    assert(BINDING_TYPE_LABELS[slot.bindingType], "blueprintCandidate.bindingSlots[*].bindingType 不在允许范围内。");
    assert(slot.executable === false, "blueprintCandidate.bindingSlots[*].executable 必须为 false。");
    assertArray(slot.compatibleDeliveryModes || [], "blueprintCandidate.bindingSlots[*].compatibleDeliveryModes");
    for (const mode of slot.compatibleDeliveryModes || []) {
      assert(DELIVERY_MODE_LABELS[mode], "blueprintCandidate.bindingSlots[*].compatibleDeliveryModes 出现未知 mode。");
    }
    assertObject(slot.bindingContract, "blueprintCandidate.bindingSlots[*].bindingContract");
    assertObject(slot.bindingContract.executionBoundary, "blueprintCandidate.bindingSlots[*].bindingContract.executionBoundary");
    assert(slot.bindingContract.executionBoundary.canExecute === false, "blueprintCandidate.bindingSlots[*].bindingContract.executionBoundary.canExecute 必须为 false。");
    assert(slot.bindingContract.executionBoundary.requiresHumanApproval === true, "blueprintCandidate.bindingSlots[*].bindingContract.executionBoundary.requiresHumanApproval 必须为 true。");
  }
}

function assertAssetGraphCandidateContract(assetGraphCandidate) {
  assertObject(assetGraphCandidate, "assetGraphCandidate");
  assertLiteral(assetGraphCandidate.schemaVersion, "dpa_pack_asset_graph_candidate_v1", "assetGraphCandidate.schemaVersion");
  assertObject(assetGraphCandidate.blueprintRef, "assetGraphCandidate.blueprintRef");
  assertString(assetGraphCandidate.blueprintRef.blueprintId, "assetGraphCandidate.blueprintRef.blueprintId");
  assertString(assetGraphCandidate.blueprintRef.packId, "assetGraphCandidate.blueprintRef.packId");
  assertString(assetGraphCandidate.blueprintRef.domainKey, "assetGraphCandidate.blueprintRef.domainKey");
  assertObject(assetGraphCandidate.graph, "assetGraphCandidate.graph");
  assertArray(assetGraphCandidate.graph.nodes, "assetGraphCandidate.graph.nodes");
  assertArray(assetGraphCandidate.graph.edges, "assetGraphCandidate.graph.edges");
  assertObject(assetGraphCandidate.graphSummary, "assetGraphCandidate.graphSummary");
  assertString(
    assetGraphCandidate.graphSummary.sourceBlueprintCompilationStatus,
    "assetGraphCandidate.graphSummary.sourceBlueprintCompilationStatus"
  );
  assertString(
    assetGraphCandidate.graphSummary.sourceBlueprintNextStage,
    "assetGraphCandidate.graphSummary.sourceBlueprintNextStage"
  );
  assertString(
    assetGraphCandidate.graphSummary.sourceBlueprintProceedCondition,
    "assetGraphCandidate.graphSummary.sourceBlueprintProceedCondition"
  );
  assertTrustSnapshot(assetGraphCandidate.trustSnapshot, "assetGraphCandidate");
  assertBoundaryFlags(assetGraphCandidate.safetyBoundary, "assetGraphCandidate");
  if (assetGraphCandidate.graphSummary.sourceBlueprintCompilationStatus !== "ready_for_blueprint_compilation") {
    assert(
      assetGraphCandidate.trustSnapshot.canProceed === false,
      "assetGraphCandidate 在 source blueprint compilation gate 未放行时不得继续进入 Bundle。"
    );
    assert(
      assetGraphCandidate.trustSnapshot.nextStage === assetGraphCandidate.graphSummary.sourceBlueprintNextStage,
      "assetGraphCandidate 在 source blueprint compilation gate 未放行时必须透传上游下一步动作。"
    );
    assert(
      assetGraphCandidate.trustSnapshot.proceedCondition === assetGraphCandidate.graphSummary.sourceBlueprintProceedCondition,
      "assetGraphCandidate 在 source blueprint compilation gate 未放行时必须透传上游继续条件。"
    );
  }
}

function assertAssetBundleCandidateContract(assetBundleCandidate) {
  assertObject(assetBundleCandidate, "assetBundleCandidate");
  assertLiteral(assetBundleCandidate.schemaVersion, "dpa_pack_asset_bundle_candidate_v1", "assetBundleCandidate.schemaVersion");
  assertString(assetBundleCandidate.generatedBy, "assetBundleCandidate.generatedBy");
  assertString(assetBundleCandidate.generatedAt, "assetBundleCandidate.generatedAt");
  assertObject(assetBundleCandidate.bundleIdentity, "assetBundleCandidate.bundleIdentity");
  assertString(assetBundleCandidate.bundleIdentity.bundleId, "assetBundleCandidate.bundleIdentity.bundleId");
  assertString(assetBundleCandidate.bundleIdentity.bundleLabel, "assetBundleCandidate.bundleIdentity.bundleLabel");
  assertString(assetBundleCandidate.bundleIdentity.packLabel, "assetBundleCandidate.bundleIdentity.packLabel");
  assertString(assetBundleCandidate.bundleIdentity.blueprintId, "assetBundleCandidate.bundleIdentity.blueprintId");
  assertString(assetBundleCandidate.bundleIdentity.packId, "assetBundleCandidate.bundleIdentity.packId");
  assertString(assetBundleCandidate.bundleIdentity.domainKey, "assetBundleCandidate.bundleIdentity.domainKey");
  assertObject(assetBundleCandidate.sourceArtifacts, "assetBundleCandidate.sourceArtifacts");
  assertString(assetBundleCandidate.sourceArtifacts.blueprintId, "assetBundleCandidate.sourceArtifacts.blueprintId");
  assertString(assetBundleCandidate.sourceArtifacts.blueprintSchemaVersion, "assetBundleCandidate.sourceArtifacts.blueprintSchemaVersion");
  assertString(assetBundleCandidate.sourceArtifacts.assetGraphSchemaVersion, "assetBundleCandidate.sourceArtifacts.assetGraphSchemaVersion");
  assertObject(assetBundleCandidate.manifest, "assetBundleCandidate.manifest");
  assertArray(assetBundleCandidate.manifest.assetEntries, "assetBundleCandidate.manifest.assetEntries");
  assertArray(assetBundleCandidate.manifest.deliveryEntries, "assetBundleCandidate.manifest.deliveryEntries");
  assertArray(assetBundleCandidate.manifest.bindingEntries, "assetBundleCandidate.manifest.bindingEntries");
  assertObject(assetBundleCandidate.reviewChecklist, "assetBundleCandidate.reviewChecklist");
  assertArray(assetBundleCandidate.reviewChecklist.governanceGates, "assetBundleCandidate.reviewChecklist.governanceGates");
  assertArray(assetBundleCandidate.reviewChecklist.candidateTraceRefs || [], "assetBundleCandidate.reviewChecklist.candidateTraceRefs");
  assertArray(assetBundleCandidate.reviewChecklist.openBindings, "assetBundleCandidate.reviewChecklist.openBindings");
  assertArray(assetBundleCandidate.reviewChecklist.humanActionChecklist, "assetBundleCandidate.reviewChecklist.humanActionChecklist");
  for (const [index, item] of assetBundleCandidate.reviewChecklist.humanActionChecklist.entries()) {
    assertString(item, `assetBundleCandidate.reviewChecklist.humanActionChecklist[${index}]`);
  }
  if (assetBundleCandidate.reviewChecklist.governanceReadiness !== null) {
    assertObject(assetBundleCandidate.reviewChecklist.governanceReadiness, "assetBundleCandidate.reviewChecklist.governanceReadiness");
  }
  assertObject(assetBundleCandidate.bundleSummary, "assetBundleCandidate.bundleSummary");
  assertObject(assetBundleCandidate.trustLayerSummary, "assetBundleCandidate.trustLayerSummary");
  assertNumber(assetBundleCandidate.bundleSummary.assetEntryCount, "assetBundleCandidate.bundleSummary.assetEntryCount");
  assertNumber(assetBundleCandidate.bundleSummary.deliveryEntryCount, "assetBundleCandidate.bundleSummary.deliveryEntryCount");
  assertNumber(assetBundleCandidate.bundleSummary.bindingEntryCount, "assetBundleCandidate.bundleSummary.bindingEntryCount");
  assertNumber(assetBundleCandidate.bundleSummary.unboundBindingCount, "assetBundleCandidate.bundleSummary.unboundBindingCount");
  assertNumber(assetBundleCandidate.bundleSummary.governanceGateCount, "assetBundleCandidate.bundleSummary.governanceGateCount");
  assertNumber(assetBundleCandidate.bundleSummary.pendingGovernanceGateCount, "assetBundleCandidate.bundleSummary.pendingGovernanceGateCount");
  assertNumber(assetBundleCandidate.bundleSummary.candidateChangeCount, "assetBundleCandidate.bundleSummary.candidateChangeCount");
  assertNumber(assetBundleCandidate.bundleSummary.humanReviewItemCount, "assetBundleCandidate.bundleSummary.humanReviewItemCount");
  assertBoolean(assetBundleCandidate.bundleSummary.runtimeTouched, "assetBundleCandidate.bundleSummary.runtimeTouched");
  assertString(
    assetBundleCandidate.bundleSummary.sourceBlueprintCompilationStatus,
    "assetBundleCandidate.bundleSummary.sourceBlueprintCompilationStatus"
  );
  assertBoolean(
    assetBundleCandidate.bundleSummary.sourceBlueprintCompilationReady,
    "assetBundleCandidate.bundleSummary.sourceBlueprintCompilationReady"
  );
  if (assetBundleCandidate.bundleSummary.governanceReadiness !== null) {
    assertObject(assetBundleCandidate.bundleSummary.governanceReadiness, "assetBundleCandidate.bundleSummary.governanceReadiness");
  }
  assertFinalSynthesisReadinessContract(
    assetBundleCandidate.bundleSummary.finalSynthesisReadiness,
    "assetBundleCandidate.bundleSummary.finalSynthesisReadiness"
  );
  assertTrustSnapshot(assetBundleCandidate.trustSnapshot, "assetBundleCandidate");
  assertObject(assetBundleCandidate.safetyBoundary, "assetBundleCandidate.safetyBoundary");
  assert(assetBundleCandidate.safetyBoundary.canPublish === false, "assetBundleCandidate.safetyBoundary.canPublish 必须为 false。");
  assert(assetBundleCandidate.safetyBoundary.canCompileRuntime === false, "assetBundleCandidate.safetyBoundary.canCompileRuntime 必须为 false。");
  assert(assetBundleCandidate.safetyBoundary.canAffectPack === false, "assetBundleCandidate.safetyBoundary.canAffectPack 必须为 false。");
  assert(assetBundleCandidate.safetyBoundary.requiresHumanApproval === true, "assetBundleCandidate.safetyBoundary.requiresHumanApproval 必须为 true。");
  assert(assetBundleCandidate.safetyBoundary.runtimeTouched === false, "assetBundleCandidate.safetyBoundary.runtimeTouched 必须为 false。");
  assertObject(assetBundleCandidate.diagnostics, "assetBundleCandidate.diagnostics");
  assert(
    assetBundleCandidate.bundleSummary.assetEntryCount === assetBundleCandidate.manifest.assetEntries.length,
    "assetBundleCandidate.bundleSummary.assetEntryCount 必须与 manifest.assetEntries.length 一致。"
  );
  assert(
    assetBundleCandidate.bundleSummary.deliveryEntryCount === assetBundleCandidate.manifest.deliveryEntries.length,
    "assetBundleCandidate.bundleSummary.deliveryEntryCount 必须与 manifest.deliveryEntries.length 一致。"
  );
  assert(
    assetBundleCandidate.bundleSummary.bindingEntryCount === assetBundleCandidate.manifest.bindingEntries.length,
    "assetBundleCandidate.bundleSummary.bindingEntryCount 必须与 manifest.bindingEntries.length 一致。"
  );
  assert(
    assetBundleCandidate.bundleSummary.unboundBindingCount === assetBundleCandidate.reviewChecklist.openBindings.length,
    "assetBundleCandidate.bundleSummary.unboundBindingCount 必须与 reviewChecklist.openBindings.length 一致。"
  );
  const pendingGovernanceGateCount = assetBundleCandidate.reviewChecklist.governanceGates.filter((item) => item.status !== "satisfied").length;
  assert(
    assetBundleCandidate.bundleSummary.governanceGateCount === assetBundleCandidate.reviewChecklist.governanceGates.length,
    "assetBundleCandidate.bundleSummary.governanceGateCount 必须与 reviewChecklist.governanceGates.length 一致。"
  );
  assert(
    assetBundleCandidate.bundleSummary.pendingGovernanceGateCount === pendingGovernanceGateCount,
    "assetBundleCandidate.bundleSummary.pendingGovernanceGateCount 必须与待完成 governance gate 数一致。"
  );
  assert(
    assetBundleCandidate.bundleSummary.humanReviewItemCount === assetBundleCandidate.reviewChecklist.humanActionChecklist.length,
    "assetBundleCandidate.bundleSummary.humanReviewItemCount 必须与 humanActionChecklist.length 一致。"
  );
  assert(
    assetBundleCandidate.bundleIdentity.blueprintId === assetBundleCandidate.sourceArtifacts.blueprintId,
    "assetBundleCandidate.bundleIdentity.blueprintId 必须与 sourceArtifacts.blueprintId 一致。"
  );
  if (assetBundleCandidate.reviewChecklist.governanceReadiness !== null
    && assetBundleCandidate.bundleSummary.governanceReadiness !== null) {
    assert(
      JSON.stringify(assetBundleCandidate.bundleSummary.governanceReadiness)
        === JSON.stringify(assetBundleCandidate.reviewChecklist.governanceReadiness),
      "assetBundleCandidate.bundleSummary.governanceReadiness 必须与 reviewChecklist.governanceReadiness 一致。"
    );
    const governanceReadiness = assetBundleCandidate.bundleSummary.governanceReadiness;
    const finalSynthesisReadiness = assetBundleCandidate.bundleSummary.finalSynthesisReadiness;
    assert(
      finalSynthesisReadiness.unresolvedEvidenceCount === (governanceReadiness.unresolvedEvidenceCount || 0),
      "assetBundleCandidate.bundleSummary.finalSynthesisReadiness.unresolvedEvidenceCount 必须与 governanceReadiness 一致。"
    );
    assert(
      finalSynthesisReadiness.partiallyVerifiedCount === (governanceReadiness.partiallyVerifiedCount || 0),
      "assetBundleCandidate.bundleSummary.finalSynthesisReadiness.partiallyVerifiedCount 必须与 governanceReadiness 一致。"
    );
    assert(
      finalSynthesisReadiness.confirmedConflictCount === (governanceReadiness.confirmedConflictCount || 0),
      "assetBundleCandidate.bundleSummary.finalSynthesisReadiness.confirmedConflictCount 必须与 governanceReadiness 一致。"
    );
    assert(
      finalSynthesisReadiness.boundaryConflictCount === (governanceReadiness.boundaryConflictCount || 0),
      "assetBundleCandidate.bundleSummary.finalSynthesisReadiness.boundaryConflictCount 必须与 governanceReadiness 一致。"
    );
    assert(
      finalSynthesisReadiness.humanDecisionCount === (governanceReadiness.humanDecisionCount || 0),
      "assetBundleCandidate.bundleSummary.finalSynthesisReadiness.humanDecisionCount 必须与 governanceReadiness 一致。"
    );
  }
  assert(
    assetBundleCandidate.bundleSummary.finalSynthesisReadiness.pendingGovernanceGateCount === assetBundleCandidate.bundleSummary.pendingGovernanceGateCount,
    "assetBundleCandidate.bundleSummary.finalSynthesisReadiness.pendingGovernanceGateCount 必须与 bundleSummary.pendingGovernanceGateCount 一致。"
  );
  assert(
    assetBundleCandidate.bundleSummary.finalSynthesisReadiness.unboundBindingCount === assetBundleCandidate.bundleSummary.unboundBindingCount,
    "assetBundleCandidate.bundleSummary.finalSynthesisReadiness.unboundBindingCount 必须与 bundleSummary.unboundBindingCount 一致。"
  );
  if (assetBundleCandidate.bundleSummary.candidateChangeCount === 0) {
    assert(
      assetBundleCandidate.bundleSummary.finalSynthesisReadiness.blockingReasons.includes("当前没有 candidate change 可进入最终综合建包。"),
      "assetBundleCandidate.bundleSummary.candidateChangeCount 为 0 时，finalSynthesisReadiness 必须包含明确阻断原因。"
    );
  }
  if (assetBundleCandidate.bundleSummary.sourceBlueprintCompilationReady !== true) {
    assert(
      assetBundleCandidate.bundleSummary.finalSynthesisReadiness.canEnterFinalSynthesisLoop === false,
      "assetBundleCandidate 在 source blueprint compilation gate 未放行时不得进入最终综合建包。"
    );
    assert(
      assetBundleCandidate.bundleSummary.finalSynthesisReadiness.blockingReasons.some((reason) => reason.includes("Blueprint 编译门当前状态")),
      "assetBundleCandidate 在 source blueprint compilation gate 未放行时必须给出明确阻断原因。"
    );
  }
}

function assertFormalPackDescriptorBundleContract(descriptorBundle) {
  assertObject(descriptorBundle, "descriptorBundle");
  assertLiteral(
    descriptorBundle.schemaVersion,
    "dpa_formal_pack_descriptor_bundle_v1",
    "descriptorBundle.schemaVersion"
  );
  assertString(descriptorBundle.packId, "descriptorBundle.packId");
  assertObject(descriptorBundle.formalPackDescriptor, "descriptorBundle.formalPackDescriptor");
  assertObject(descriptorBundle.formalAdmissionSummary, "descriptorBundle.formalAdmissionSummary");
  assertString(descriptorBundle.formalPackDescriptor.packId, "descriptorBundle.formalPackDescriptor.packId");
  assertString(descriptorBundle.formalPackDescriptor.packLabel, "descriptorBundle.formalPackDescriptor.packLabel");
  assertString(descriptorBundle.formalPackDescriptor.domainKey, "descriptorBundle.formalPackDescriptor.domainKey");
  assertString(descriptorBundle.formalPackDescriptor.version, "descriptorBundle.formalPackDescriptor.version");
  assertString(descriptorBundle.formalPackDescriptor.status, "descriptorBundle.formalPackDescriptor.status");
  assertObject(descriptorBundle.formalPackDescriptor.assetRefs, "descriptorBundle.formalPackDescriptor.assetRefs");
  if ("nodeBindings" in descriptorBundle.formalPackDescriptor) {
    assertObject(descriptorBundle.formalPackDescriptor.nodeBindings, "descriptorBundle.formalPackDescriptor.nodeBindings");
  }
  if ("packExtensions" in descriptorBundle.formalPackDescriptor) {
    assertObject(descriptorBundle.formalPackDescriptor.packExtensions, "descriptorBundle.formalPackDescriptor.packExtensions");
  }
  assertString(
    descriptorBundle.formalPackDescriptor.assetRefs.packProfile,
    "descriptorBundle.formalPackDescriptor.assetRefs.packProfile"
  );
  assertString(
    descriptorBundle.formalPackDescriptor.assetRefs.qualityProfile,
    "descriptorBundle.formalPackDescriptor.assetRefs.qualityProfile"
  );
  assertString(
    descriptorBundle.formalPackDescriptor.assetRefs.policyProfile,
    "descriptorBundle.formalPackDescriptor.assetRefs.policyProfile"
  );
  assert(
    descriptorBundle.packId === descriptorBundle.formalPackDescriptor.packId,
    "descriptorBundle.packId 必须与 descriptorBundle.formalPackDescriptor.packId 一致。"
  );
  const actualNodeBindingCount = Object.keys(descriptorBundle.formalPackDescriptor.nodeBindings || {}).length;
  assertString(descriptorBundle.formalAdmissionSummary.status, "descriptorBundle.formalAdmissionSummary.status");
  assertString(descriptorBundle.formalAdmissionSummary.packStatus, "descriptorBundle.formalAdmissionSummary.packStatus");
  assertBoolean(descriptorBundle.formalAdmissionSummary.hasRequiredAssetRefs, "descriptorBundle.formalAdmissionSummary.hasRequiredAssetRefs");
  assertNumber(descriptorBundle.formalAdmissionSummary.nodeBindingCount, "descriptorBundle.formalAdmissionSummary.nodeBindingCount");
  assertBoolean(descriptorBundle.formalAdmissionSummary.policyContextAttached, "descriptorBundle.formalAdmissionSummary.policyContextAttached");
  assertBoolean(descriptorBundle.formalAdmissionSummary.canEnterRegistryIndex, "descriptorBundle.formalAdmissionSummary.canEnterRegistryIndex");
  assertString(descriptorBundle.formalAdmissionSummary.nextStage, "descriptorBundle.formalAdmissionSummary.nextStage");
  assertString(descriptorBundle.formalAdmissionSummary.proceedCondition, "descriptorBundle.formalAdmissionSummary.proceedCondition");
  assert(
    descriptorBundle.formalAdmissionSummary.packStatus === descriptorBundle.formalPackDescriptor.status,
    "descriptorBundle.formalAdmissionSummary.packStatus 必须与 descriptorBundle.formalPackDescriptor.status 一致。"
  );
  assert(
    descriptorBundle.formalAdmissionSummary.nodeBindingCount === actualNodeBindingCount,
    "descriptorBundle.formalAdmissionSummary.nodeBindingCount 必须与 formalPackDescriptor.nodeBindings 一致。"
  );
  if (descriptorBundle.formalAdmissionSummary.finalSynthesisReadiness !== null) {
    assertFinalSynthesisReadinessContract(
      descriptorBundle.formalAdmissionSummary.finalSynthesisReadiness,
      "descriptorBundle.formalAdmissionSummary.finalSynthesisReadiness"
    );
  }
  assertObject(descriptorBundle.capabilityRegistry, "descriptorBundle.capabilityRegistry");
  assertLiteral(
    descriptorBundle.capabilityRegistry.schemaVersion,
    "tad_os_formal_capability_registry_v1",
    "descriptorBundle.capabilityRegistry.schemaVersion"
  );
  assertArray(descriptorBundle.capabilityRegistry.capabilities, "descriptorBundle.capabilityRegistry.capabilities");
  const capabilityIds = new Set();
  for (const capability of descriptorBundle.capabilityRegistry.capabilities) {
    assertObject(capability, "descriptorBundle.capabilityRegistry.capabilities[*]");
    assertString(capability.capabilityId, "descriptorBundle.capabilityRegistry.capabilities[*].capabilityId");
    assertString(capability.capabilityType, "descriptorBundle.capabilityRegistry.capabilities[*].capabilityType");
    capabilityIds.add(capability.capabilityId);
  }
  for (const [assetKey, assetRef] of Object.entries(descriptorBundle.formalPackDescriptor.assetRefs || {})) {
    assert(
      capabilityIds.has(assetRef),
      `descriptorBundle.formalPackDescriptor.assetRefs.${assetKey} 必须在 capabilityRegistry.capabilities 中声明。`
    );
  }
  for (const [bindingKey, binding] of Object.entries(descriptorBundle.formalPackDescriptor.nodeBindings || {})) {
    assertObject(binding, `descriptorBundle.formalPackDescriptor.nodeBindings.${bindingKey}`);
    for (const [fieldKey, fieldValue] of Object.entries(binding || {})) {
      if (!fieldKey.endsWith("Ref")) {
        continue;
      }
      assertString(
        fieldValue,
        `descriptorBundle.formalPackDescriptor.nodeBindings.${bindingKey}.${fieldKey}`
      );
      if (fieldKey === "capabilityRef") {
        assert(
          capabilityIds.has(fieldValue),
          `descriptorBundle.formalPackDescriptor.nodeBindings.${bindingKey}.capabilityRef 必须在 capabilityRegistry.capabilities 中声明。`
        );
        continue;
      }
      assert(
        Object.values(descriptorBundle.formalPackDescriptor.assetRefs || {}).includes(fieldValue),
        `descriptorBundle.formalPackDescriptor.nodeBindings.${bindingKey}.${fieldKey} 必须引用 formalPackDescriptor.assetRefs 中已声明的资产。`
      );
      assert(
        capabilityIds.has(fieldValue),
        `descriptorBundle.formalPackDescriptor.nodeBindings.${bindingKey}.${fieldKey} 必须在 capabilityRegistry.capabilities 中声明。`
      );
    }
  }
  assertObject(descriptorBundle.runtimeBindingSummary, "descriptorBundle.runtimeBindingSummary");
  assertObject(descriptorBundle.runtimeBindingSummary.requiredAssetRefs, "descriptorBundle.runtimeBindingSummary.requiredAssetRefs");
  assertObject(descriptorBundle.runtimeBindingSummary.optionalAssetRefs, "descriptorBundle.runtimeBindingSummary.optionalAssetRefs");
  assertNumber(descriptorBundle.runtimeBindingSummary.nodeBindingCount, "descriptorBundle.runtimeBindingSummary.nodeBindingCount");
  assert(
    descriptorBundle.runtimeBindingSummary.requiredAssetRefs.packProfile === descriptorBundle.formalPackDescriptor.assetRefs.packProfile,
    "descriptorBundle.runtimeBindingSummary.requiredAssetRefs.packProfile 必须与 formalPackDescriptor.assetRefs.packProfile 一致。"
  );
  assert(
    descriptorBundle.runtimeBindingSummary.requiredAssetRefs.qualityProfile === descriptorBundle.formalPackDescriptor.assetRefs.qualityProfile,
    "descriptorBundle.runtimeBindingSummary.requiredAssetRefs.qualityProfile 必须与 formalPackDescriptor.assetRefs.qualityProfile 一致。"
  );
  assert(
    descriptorBundle.runtimeBindingSummary.requiredAssetRefs.policyProfile === descriptorBundle.formalPackDescriptor.assetRefs.policyProfile,
    "descriptorBundle.runtimeBindingSummary.requiredAssetRefs.policyProfile 必须与 formalPackDescriptor.assetRefs.policyProfile 一致。"
  );
  assert(
    descriptorBundle.runtimeBindingSummary.nodeBindingCount === actualNodeBindingCount,
    "descriptorBundle.runtimeBindingSummary.nodeBindingCount 必须与 formalPackDescriptor.nodeBindings 一致。"
  );
  if (descriptorBundle.formalPackDescriptor.packExtensions?.finalSynthesisReadiness !== null
    && descriptorBundle.formalPackDescriptor.packExtensions?.finalSynthesisReadiness !== undefined) {
    assertFinalSynthesisReadinessContract(
      descriptorBundle.formalPackDescriptor.packExtensions.finalSynthesisReadiness,
      "descriptorBundle.formalPackDescriptor.packExtensions.finalSynthesisReadiness"
    );
    assert(
      JSON.stringify(descriptorBundle.formalAdmissionSummary.finalSynthesisReadiness)
        === JSON.stringify(descriptorBundle.formalPackDescriptor.packExtensions.finalSynthesisReadiness),
      "descriptorBundle.formalAdmissionSummary.finalSynthesisReadiness 必须与 formalPackDescriptor.packExtensions.finalSynthesisReadiness 一致。"
    );
    assert(
      descriptorBundle.formalAdmissionSummary.canEnterRegistryIndex
        === (descriptorBundle.formalPackDescriptor.status === "ready"
          && descriptorBundle.formalPackDescriptor.packExtensions.finalSynthesisReadiness.canEnterFinalSynthesisLoop === true),
      "descriptorBundle.formalAdmissionSummary.canEnterRegistryIndex 必须与 finalSynthesisReadiness 一致。"
    );
  }
}

function assertFormalPackRegistryIndexContract(registryIndex) {
  assertObject(registryIndex, "registryIndex");
  assertLiteral(
    registryIndex.schemaVersion,
    "dpa_formal_pack_registry_index_v1",
    "registryIndex.schemaVersion"
  );
  assertObject(registryIndex.formalAdmissionSummary, "registryIndex.formalAdmissionSummary");
  assertArray(registryIndex.descriptors, "registryIndex.descriptors");
  assertNumber(registryIndex.formalAdmissionSummary.descriptorCount, "registryIndex.formalAdmissionSummary.descriptorCount");
  assertNumber(registryIndex.formalAdmissionSummary.readyDescriptorCount, "registryIndex.formalAdmissionSummary.readyDescriptorCount");
  assertNumber(registryIndex.formalAdmissionSummary.blockedDescriptorCount, "registryIndex.formalAdmissionSummary.blockedDescriptorCount");
  assertBoolean(registryIndex.formalAdmissionSummary.canPublishRegistry, "registryIndex.formalAdmissionSummary.canPublishRegistry");
  assertString(registryIndex.formalAdmissionSummary.nextStage, "registryIndex.formalAdmissionSummary.nextStage");
  assertString(registryIndex.formalAdmissionSummary.proceedCondition, "registryIndex.formalAdmissionSummary.proceedCondition");
  assert(
    registryIndex.formalAdmissionSummary.descriptorCount === registryIndex.descriptors.length,
    "registryIndex.formalAdmissionSummary.descriptorCount 必须与 descriptors.length 一致。"
  );
  const actualReadyDescriptorCount = registryIndex.descriptors.filter((item) => item.formalAdmissionSummary.canEnterRegistryIndex === true).length;
  assert(
    registryIndex.formalAdmissionSummary.readyDescriptorCount === actualReadyDescriptorCount,
    "registryIndex.formalAdmissionSummary.readyDescriptorCount 必须与实际 ready 条目数一致。"
  );
  assert(
    registryIndex.formalAdmissionSummary.blockedDescriptorCount === registryIndex.descriptors.length - actualReadyDescriptorCount,
    "registryIndex.formalAdmissionSummary.blockedDescriptorCount 必须与实际 blocked 条目数一致。"
  );
  assert(
    registryIndex.formalAdmissionSummary.canPublishRegistry === (registryIndex.descriptors.length > 0 && actualReadyDescriptorCount === registryIndex.descriptors.length),
    "registryIndex.formalAdmissionSummary.canPublishRegistry 必须与 descriptors 的实际准入状态一致。"
  );
  const seenPackIds = new Set();
  for (const descriptor of registryIndex.descriptors) {
    assertObject(descriptor, "registryIndex.descriptors[*]");
    assertString(descriptor.packId, "registryIndex.descriptors[*].packId");
    assertString(descriptor.descriptorBundleFile, "registryIndex.descriptors[*].descriptorBundleFile");
    assertString(descriptor.status, "registryIndex.descriptors[*].status");
    assert(!seenPackIds.has(descriptor.packId), "registryIndex.descriptors[*].packId 不得重复。");
    seenPackIds.add(descriptor.packId);
    if ("policyContextSummary" in descriptor && descriptor.policyContextSummary !== null) {
      assertObject(descriptor.policyContextSummary, "registryIndex.descriptors[*].policyContextSummary");
    }
    assertObject(descriptor.formalAdmissionSummary, "registryIndex.descriptors[*].formalAdmissionSummary");
    assertString(descriptor.formalAdmissionSummary.status, "registryIndex.descriptors[*].formalAdmissionSummary.status");
    assertString(descriptor.formalAdmissionSummary.packStatus, "registryIndex.descriptors[*].formalAdmissionSummary.packStatus");
    assertBoolean(descriptor.formalAdmissionSummary.hasRequiredAssetRefs, "registryIndex.descriptors[*].formalAdmissionSummary.hasRequiredAssetRefs");
    assertNumber(descriptor.formalAdmissionSummary.nodeBindingCount, "registryIndex.descriptors[*].formalAdmissionSummary.nodeBindingCount");
    assertBoolean(descriptor.formalAdmissionSummary.policyContextAttached, "registryIndex.descriptors[*].formalAdmissionSummary.policyContextAttached");
    assertBoolean(descriptor.formalAdmissionSummary.canEnterRegistryIndex, "registryIndex.descriptors[*].formalAdmissionSummary.canEnterRegistryIndex");
    assertString(descriptor.formalAdmissionSummary.nextStage, "registryIndex.descriptors[*].formalAdmissionSummary.nextStage");
    assertString(descriptor.formalAdmissionSummary.proceedCondition, "registryIndex.descriptors[*].formalAdmissionSummary.proceedCondition");
    if (descriptor.formalAdmissionSummary.finalSynthesisReadiness !== null) {
      assertFinalSynthesisReadinessContract(
        descriptor.formalAdmissionSummary.finalSynthesisReadiness,
        "registryIndex.descriptors[*].formalAdmissionSummary.finalSynthesisReadiness"
      );
    }
    assert(descriptor.status === "ready", "registryIndex.descriptors[*].status 必须为 ready。");
    assert(
      descriptor.formalAdmissionSummary.status === "ready_for_registry_admission",
      "registryIndex.descriptors[*].formalAdmissionSummary.status 必须为 ready_for_registry_admission。"
    );
    assert(
      descriptor.formalAdmissionSummary.packStatus === descriptor.status,
      "registryIndex.descriptors[*].formalAdmissionSummary.packStatus 必须与 descriptor.status 一致。"
    );
    assert(
      descriptor.formalAdmissionSummary.canEnterRegistryIndex === true,
      "registryIndex.descriptors[*].formalAdmissionSummary.canEnterRegistryIndex 必须为 true。"
    );
  }
}

module.exports = {
  assertPatchCandidateContract,
  assertBlueprintCandidateContract,
  assertAssetGraphCandidateContract,
  assertAssetBundleCandidateContract,
  assertFormalPackDescriptorBundleContract,
  assertFormalPackRegistryIndexContract
};
