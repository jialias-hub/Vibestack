"use strict";

const fs = require("node:fs");
const path = require("node:path");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function normalizeText(value) {
  return String(value || "").trim();
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value || null));
}

function normalizeBoolean(value) {
  return value === true;
}

function normalizeNonNegativeInteger(value) {
  const normalized = Number(value || 0);
  return Number.isInteger(normalized) && normalized >= 0 ? normalized : NaN;
}

function normalizeFinalSynthesisReadinessShape(finalSynthesisReadiness = null) {
  if (!isObject(finalSynthesisReadiness)) {
    return null;
  }

  return {
    status: normalizeText(finalSynthesisReadiness.status),
    canEnterFinalSynthesisLoop: finalSynthesisReadiness.canEnterFinalSynthesisLoop === true,
    unresolvedEvidenceCount: normalizeNonNegativeInteger(finalSynthesisReadiness.unresolvedEvidenceCount),
    partiallyVerifiedCount: normalizeNonNegativeInteger(finalSynthesisReadiness.partiallyVerifiedCount),
    confirmedConflictCount: normalizeNonNegativeInteger(finalSynthesisReadiness.confirmedConflictCount),
    boundaryConflictCount: normalizeNonNegativeInteger(finalSynthesisReadiness.boundaryConflictCount),
    humanDecisionCount: normalizeNonNegativeInteger(finalSynthesisReadiness.humanDecisionCount),
    pendingGovernanceGateCount: normalizeNonNegativeInteger(finalSynthesisReadiness.pendingGovernanceGateCount),
    unboundBindingCount: normalizeNonNegativeInteger(finalSynthesisReadiness.unboundBindingCount),
    blockingReasons: Array.isArray(finalSynthesisReadiness.blockingReasons)
      ? finalSynthesisReadiness.blockingReasons.map((item) => normalizeText(item)).filter(Boolean)
      : []
  };
}

function buildAdmissionAction({
  packStatus = "ready",
  finalSynthesisReadiness = null,
  nextStage = "",
  proceedCondition = ""
} = {}) {
  const normalizedPackStatus = normalizeText(packStatus) || "ready";
  const hasFinalSynthesisReadiness = isObject(finalSynthesisReadiness);
  const blockedByFinalSynthesis = isObject(finalSynthesisReadiness)
    && finalSynthesisReadiness.canEnterFinalSynthesisLoop !== true;

  if (normalizedPackStatus === "ready" && hasFinalSynthesisReadiness && blockedByFinalSynthesis === false) {
    return {
      status: "ready_for_registry_admission",
      canEnterRegistryIndex: true,
      nextStage: normalizeText(nextStage) || "dpa_formal_pack_registry_index",
      proceedCondition: normalizeText(proceedCondition)
        || "当前 formal descriptor 已满足 registry 准入条件，可以继续生成 formal registry index。"
    };
  }

  if (normalizeText(nextStage)) {
    return {
      status: "blocked_for_registry_admission",
      canEnterRegistryIndex: false,
      nextStage: normalizeText(nextStage),
      proceedCondition: normalizeText(proceedCondition)
        || "必须先完成上游阻断项，formal descriptor 才能进入 registry。"
    };
  }

  if (blockedByFinalSynthesis) {
    return {
      status: "blocked_for_registry_admission",
      canEnterRegistryIndex: false,
      nextStage: "human_bundle_review",
      proceedCondition: (finalSynthesisReadiness.blockingReasons || []).join("；")
        || "必须先完成 final synthesis readiness 里的阻断项，formal descriptor 才能进入 registry。"
    };
  }

  if (normalizedPackStatus === "ready" && hasFinalSynthesisReadiness === false) {
    return {
      status: "blocked_for_registry_admission",
      canEnterRegistryIndex: false,
      nextStage: "dpa_formal_descriptor_review",
      proceedCondition: "必须先补充 final synthesis readiness 或等价准入证明，formal descriptor 才能进入 registry。"
    };
  }

  return {
    status: "blocked_for_registry_admission",
    canEnterRegistryIndex: false,
    nextStage: "dpa_formal_descriptor_review",
    proceedCondition: `必须先把 formal descriptor 状态修正为 ready，当前状态为 ${normalizedPackStatus}。`
  };
}

function buildFormalAdmissionSummaryFromDescriptorBundle(descriptorBundle = {}) {
  const finalSynthesisReadiness = normalizeFinalSynthesisReadinessShape(
    descriptorBundle.formalAdmissionSummary?.finalSynthesisReadiness
    || descriptorBundle.formalPackDescriptor?.packExtensions?.finalSynthesisReadiness
    || null
  );
  const packStatus = normalizeText(
    descriptorBundle.formalAdmissionSummary?.packStatus
    || descriptorBundle.formalPackDescriptor?.status
    || "ready"
  ) || "ready";
  const admissionAction = buildAdmissionAction({
    packStatus,
    finalSynthesisReadiness,
    nextStage: descriptorBundle.formalAdmissionSummary?.nextStage,
    proceedCondition: descriptorBundle.formalAdmissionSummary?.proceedCondition
  });
  return {
    status: admissionAction.status,
    sourceType: normalizeText(descriptorBundle.formalAdmissionSummary?.sourceType || "descriptor_bundle") || "descriptor_bundle",
    packStatus,
    hasRequiredAssetRefs: descriptorBundle.formalAdmissionSummary?.hasRequiredAssetRefs !== false,
    nodeBindingCount: Number(
      descriptorBundle.formalAdmissionSummary?.nodeBindingCount
      ?? Object.keys(descriptorBundle.formalPackDescriptor?.nodeBindings || {}).length
    ),
    policyContextAttached: descriptorBundle.formalAdmissionSummary?.policyContextAttached === true
      || isObject(descriptorBundle.formalPackDescriptor?.packExtensions?.sourcePolicyContextSummary),
    finalSynthesisReadiness: clone(finalSynthesisReadiness),
    canEnterRegistryIndex: admissionAction.canEnterRegistryIndex,
    nextStage: admissionAction.nextStage,
    proceedCondition: admissionAction.proceedCondition
  };
}

function normalizeDescriptorEntry(item = {}, index) {
  const descriptorBundle = isObject(item.descriptorBundle) ? item.descriptorBundle : null;
  const packId = normalizeText(item.packId || descriptorBundle?.packId || descriptorBundle?.formalPackDescriptor?.packId);
  const descriptorBundleFile = normalizeText(item.descriptorBundleFile);
  const status = normalizeText(item.status || descriptorBundle?.formalPackDescriptor?.status) || "ready";
  const policyContextSummary = item.policyContextSummary
    || descriptorBundle?.formalPackDescriptor?.packExtensions?.sourcePolicyContextSummary
    || null;
  const descriptorBundleAdmissionSummary = descriptorBundle
    ? buildFormalAdmissionSummaryFromDescriptorBundle(descriptorBundle)
    : null;
  assert(
    descriptorBundle || item.formalAdmissionSummary,
    `descriptors[${index}] 必须提供 descriptorBundle 或 formalAdmissionSummary，不能只靠裸 status 进入 registry。`
  );
  const formalAdmissionSummary = clone(
    item.formalAdmissionSummary
    || descriptorBundle?.formalAdmissionSummary
    || (descriptorBundle ? buildFormalAdmissionSummaryFromDescriptorBundle(descriptorBundle) : {
      status: "blocked_for_registry_admission",
      sourceType: "descriptor_entry",
      packStatus: status,
      hasRequiredAssetRefs: true,
      nodeBindingCount: 0,
      policyContextAttached: Boolean(policyContextSummary),
      finalSynthesisReadiness: null,
      canEnterRegistryIndex: false,
      nextStage: "dpa_formal_descriptor_review",
      proceedCondition: "必须先补充 final synthesis readiness 或等价准入证明，formal descriptor 才能进入 registry。"
    })
  );

  assert(packId, `descriptors[${index}].packId 必须是非空字符串。`);
  assert(descriptorBundleFile, `descriptors[${index}].descriptorBundleFile 必须是非空字符串。`);
  assert(
    normalizeText(formalAdmissionSummary.packStatus || status) === status,
    `descriptors[${index}] 的 formalAdmissionSummary.packStatus 与 status 不一致。`
  );
  assert(
    normalizeText(formalAdmissionSummary.status) === "ready_for_registry_admission",
    `descriptors[${index}] 的 formalAdmissionSummary.status 必须为 ready_for_registry_admission。`
  );
  if (descriptorBundle) {
    const descriptorPackId = normalizeText(descriptorBundle.packId || descriptorBundle.formalPackDescriptor?.packId);
    assert(descriptorPackId === packId, `descriptors[${index}] 的 packId 与 descriptorBundle 不一致。`);
    const descriptorStatus = normalizeText(descriptorBundle.formalPackDescriptor?.status || formalAdmissionSummary.packStatus || "ready") || "ready";
    assert(descriptorStatus === status, `descriptors[${index}] 的 status 与 descriptorBundle 不一致。`);
    if (item.formalAdmissionSummary) {
      assert(
        normalizeText(formalAdmissionSummary.status) === normalizeText(descriptorBundleAdmissionSummary.status),
        `descriptors[${index}] 的 formalAdmissionSummary.status 与 descriptorBundle 不一致。`
      );
      assert(
        normalizeText(formalAdmissionSummary.packStatus) === normalizeText(descriptorBundleAdmissionSummary.packStatus),
        `descriptors[${index}] 的 formalAdmissionSummary.packStatus 与 descriptorBundle 不一致。`
      );
      assert(
        normalizeBoolean(formalAdmissionSummary.hasRequiredAssetRefs) === normalizeBoolean(descriptorBundleAdmissionSummary.hasRequiredAssetRefs),
        `descriptors[${index}] 的 formalAdmissionSummary.hasRequiredAssetRefs 与 descriptorBundle 不一致。`
      );
      assert(
        Number(formalAdmissionSummary.nodeBindingCount) === Number(descriptorBundleAdmissionSummary.nodeBindingCount),
        `descriptors[${index}] 的 formalAdmissionSummary.nodeBindingCount 与 descriptorBundle 不一致。`
      );
      assert(
        normalizeBoolean(formalAdmissionSummary.policyContextAttached) === normalizeBoolean(descriptorBundleAdmissionSummary.policyContextAttached),
        `descriptors[${index}] 的 formalAdmissionSummary.policyContextAttached 与 descriptorBundle 不一致。`
      );
      assert(
        normalizeBoolean(formalAdmissionSummary.canEnterRegistryIndex) === normalizeBoolean(descriptorBundleAdmissionSummary.canEnterRegistryIndex),
        `descriptors[${index}] 的 formalAdmissionSummary.canEnterRegistryIndex 与 descriptorBundle 不一致。`
      );
      assert(
        normalizeText(formalAdmissionSummary.nextStage) === normalizeText(descriptorBundleAdmissionSummary.nextStage),
        `descriptors[${index}] 的 formalAdmissionSummary.nextStage 与 descriptorBundle 不一致。`
      );
      assert(
        normalizeText(formalAdmissionSummary.proceedCondition) === normalizeText(descriptorBundleAdmissionSummary.proceedCondition),
        `descriptors[${index}] 的 formalAdmissionSummary.proceedCondition 与 descriptorBundle 不一致。`
      );
      const normalizedItemFinalSynthesisReadiness = normalizeFinalSynthesisReadinessShape(formalAdmissionSummary.finalSynthesisReadiness);
      const normalizedBundleFinalSynthesisReadiness = normalizeFinalSynthesisReadinessShape(descriptorBundleAdmissionSummary.finalSynthesisReadiness);
      assert(
        JSON.stringify(normalizedItemFinalSynthesisReadiness) === JSON.stringify(normalizedBundleFinalSynthesisReadiness),
        `descriptors[${index}] 的 formalAdmissionSummary.finalSynthesisReadiness 与 descriptorBundle 不一致。`
      );
    }
  }
  assert(formalAdmissionSummary && typeof formalAdmissionSummary === "object", `descriptors[${index}].formalAdmissionSummary 必须是对象。`);
  assert(formalAdmissionSummary.canEnterRegistryIndex === true, `descriptors[${index}] 尚未满足 registry 准入条件。`);
  assert(status === "ready", `descriptors[${index}] 的 status 必须为 ready 才能进入 registry。`);

  return {
    packId,
    descriptorBundleFile,
    status,
    policyContextSummary,
    formalAdmissionSummary
  };
}

function buildFormalPackRegistryIndex(options = {}) {
  const generatedAt = normalizeText(options.generatedAt) || new Date().toISOString();
  const outputDir = normalizeText(options.outputDir);
  const descriptors = Array.isArray(options.descriptors) ? options.descriptors : [];
  assert(descriptors.length > 0, "descriptors 必须至少包含 1 个可登记的 formal descriptor。");
  const normalizedDescriptors = descriptors.map((item, index) => normalizeDescriptorEntry(item, index));
  const seenPackIds = new Set();
  for (const [index, descriptor] of normalizedDescriptors.entries()) {
    assert(!seenPackIds.has(descriptor.packId), `descriptors[${index}] 的 packId(${descriptor.packId}) 重复登记。`);
    seenPackIds.add(descriptor.packId);
  }
  const readyDescriptorCount = normalizedDescriptors.filter((item) => item.formalAdmissionSummary.canEnterRegistryIndex === true).length;

  const indexDocument = {
    schemaVersion: "dpa_formal_pack_registry_index_v1",
    generatedAt,
    formalAdmissionSummary: {
      descriptorCount: normalizedDescriptors.length,
      readyDescriptorCount,
      blockedDescriptorCount: normalizedDescriptors.length - readyDescriptorCount,
      canPublishRegistry: normalizedDescriptors.length > 0 && readyDescriptorCount === normalizedDescriptors.length,
      nextStage: "dpa_registry_publish_review",
      proceedCondition: "当前所有 formal descriptor 都已满足 registry 准入条件，可以继续进入 registry 发布审查。"
    },
    descriptors: normalizedDescriptors
  };

  if (outputDir) {
    const resolvedOutputDir = path.resolve(outputDir);
    fs.mkdirSync(resolvedOutputDir, { recursive: true });
    const filePath = path.join(resolvedOutputDir, "dpa-formal-pack-registry-index-v1.json");
    fs.writeFileSync(filePath, `${JSON.stringify(indexDocument, null, 2)}\n`, "utf8");
    indexDocument.output = {
      outputDir: resolvedOutputDir,
      filePath
    };
  }

  return {
    registryIndex: indexDocument
  };
}

module.exports = {
  buildFormalPackRegistryIndex
};
