"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { assertAssetBundleCandidateContract } = require("../validation/contract-validator");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value) {
  return String(value || "").trim();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value || null));
}

function ensureObject(value, label) {
  assert(isObject(value), `${label} 必须是对象。`);
  return value;
}

function ensureString(value, label) {
  const text = normalizeText(value);
  assert(text, `${label} 必须是非空字符串。`);
  return text;
}

function ensureBoolean(value, label) {
  assert(typeof value === "boolean", `${label} 必须是布尔值。`);
  return value;
}

function ensureArray(value, label) {
  assert(Array.isArray(value), `${label} 必须是数组。`);
  return value;
}

function ensureNonNegativeInteger(value, label) {
  const normalized = Number(value);
  assert(Number.isInteger(normalized) && normalized >= 0, `${label} 必须是大于等于 0 的整数。`);
  return normalized;
}

function ensureAssetRefMap(assetRefs = {}) {
  ensureObject(assetRefs, "formalPackDescriptor.assetRefs");
  const normalized = {};

  for (const [key, value] of Object.entries(assetRefs || {})) {
    const ref = normalizeText(value);
    assert(ref, `formalPackDescriptor.assetRefs.${key} 必须是非空字符串。`);
    normalized[key] = ref;
  }

  for (const requiredKey of ["packProfile", "qualityProfile", "policyProfile"]) {
    assert(normalized[requiredKey], `formalPackDescriptor.assetRefs.${requiredKey} 不能为空。`);
  }

  return normalized;
}

function ensureCapabilityEntries(capabilities = []) {
  ensureArray(capabilities, "capabilityRegistry.capabilities");
  return capabilities.map((capability, index) => {
    ensureObject(capability, `capabilityRegistry.capabilities[${index}]`);
    ensureString(capability.capabilityId, `capabilityRegistry.capabilities[${index}].capabilityId`);
    ensureString(capability.capabilityType, `capabilityRegistry.capabilities[${index}].capabilityType`);
    return clone(capability);
  });
}

function buildCapabilityIdSet(capabilities = []) {
  return new Set(capabilities.map((capability) => capability.capabilityId));
}

function assertAssetRefsCoveredByCapabilities(assetRefs = {}, capabilityIds = new Set()) {
  for (const [assetKey, assetRef] of Object.entries(assetRefs || {})) {
    assert(
      capabilityIds.has(assetRef),
      `formalPackDescriptor.assetRefs.${assetKey}(${assetRef}) 未在 capabilityRegistry.capabilities 中声明。`
    );
  }
}

function normalizeNodeBindings(nodeBindings = {}, { assetRefs = {}, capabilityIds = new Set() } = {}) {
  if (!isObject(nodeBindings)) {
    return {};
  }

  const declaredAssetRefs = new Set(Object.values(assetRefs || {}));
  const normalized = {};

  for (const [bindingKey, binding] of Object.entries(nodeBindings || {})) {
    ensureObject(binding, `formalPackDescriptor.nodeBindings.${bindingKey}`);
    normalized[bindingKey] = clone(binding);

    for (const [fieldKey, fieldValue] of Object.entries(binding || {})) {
      if (!fieldKey.endsWith("Ref")) {
        continue;
      }

      const refValue = ensureString(
        fieldValue,
        `formalPackDescriptor.nodeBindings.${bindingKey}.${fieldKey}`
      );

      if (fieldKey === "capabilityRef") {
        assert(
          capabilityIds.has(refValue),
          `formalPackDescriptor.nodeBindings.${bindingKey}.capabilityRef(${refValue}) 未在 capabilityRegistry.capabilities 中声明。`
        );
        continue;
      }

      assert(
        declaredAssetRefs.has(refValue),
        `formalPackDescriptor.nodeBindings.${bindingKey}.${fieldKey}(${refValue}) 必须引用 formalPackDescriptor.assetRefs 中已声明的资产。`
      );
      assert(
        capabilityIds.has(refValue),
        `formalPackDescriptor.nodeBindings.${bindingKey}.${fieldKey}(${refValue}) 未在 capabilityRegistry.capabilities 中声明。`
      );
    }
  }

  return normalized;
}

function normalizeFinalSynthesisReadiness(finalSynthesisReadiness = null, label = "finalSynthesisReadiness") {
  if (finalSynthesisReadiness == null) {
    return null;
  }

  ensureObject(finalSynthesisReadiness, label);
  const normalized = {
    status: ensureString(finalSynthesisReadiness.status, `${label}.status`),
    canEnterFinalSynthesisLoop: ensureBoolean(
      finalSynthesisReadiness.canEnterFinalSynthesisLoop,
      `${label}.canEnterFinalSynthesisLoop`
    ),
    unresolvedEvidenceCount: ensureNonNegativeInteger(
      finalSynthesisReadiness.unresolvedEvidenceCount || 0,
      `${label}.unresolvedEvidenceCount`
    ),
    partiallyVerifiedCount: ensureNonNegativeInteger(
      finalSynthesisReadiness.partiallyVerifiedCount || 0,
      `${label}.partiallyVerifiedCount`
    ),
    confirmedConflictCount: ensureNonNegativeInteger(
      finalSynthesisReadiness.confirmedConflictCount || 0,
      `${label}.confirmedConflictCount`
    ),
    boundaryConflictCount: ensureNonNegativeInteger(
      finalSynthesisReadiness.boundaryConflictCount || 0,
      `${label}.boundaryConflictCount`
    ),
    humanDecisionCount: ensureNonNegativeInteger(
      finalSynthesisReadiness.humanDecisionCount || 0,
      `${label}.humanDecisionCount`
    ),
    pendingGovernanceGateCount: ensureNonNegativeInteger(
      finalSynthesisReadiness.pendingGovernanceGateCount || 0,
      `${label}.pendingGovernanceGateCount`
    ),
    unboundBindingCount: ensureNonNegativeInteger(
      finalSynthesisReadiness.unboundBindingCount || 0,
      `${label}.unboundBindingCount`
    ),
    blockingReasons: ensureArray(finalSynthesisReadiness.blockingReasons || [], `${label}.blockingReasons`).map((item, index) => (
      ensureString(item, `${label}.blockingReasons[${index}]`)
    ))
  };

  const expectedStatus = normalized.canEnterFinalSynthesisLoop
    ? "candidate_ready_for_final_synthesis_loop"
    : "candidate_blocked_before_final_synthesis_loop";
  assert(normalized.status === expectedStatus, `${label}.status 与 canEnterFinalSynthesisLoop 不一致。`);

  const totalBlockingCount = normalized.unresolvedEvidenceCount
    + normalized.partiallyVerifiedCount
    + normalized.confirmedConflictCount
    + normalized.boundaryConflictCount
    + normalized.humanDecisionCount
    + normalized.pendingGovernanceGateCount
    + normalized.unboundBindingCount;

  if (normalized.canEnterFinalSynthesisLoop) {
    assert(totalBlockingCount === 0, `${label} 已标记可进入最终综合建包，但仍存在未清空的阻断计数。`);
    assert(normalized.blockingReasons.length === 0, `${label} 已标记可进入最终综合建包，blockingReasons 必须为空。`);
  } else {
    assert(
      totalBlockingCount > 0 || normalized.blockingReasons.length > 0,
      `${label} 已标记阻断，但没有提供任何阻断计数或 blockingReasons。`
    );
    assert(normalized.blockingReasons.length > 0, `${label} 已标记阻断时必须提供 blockingReasons。`);
  }

  return normalized;
}

function assertFinalSynthesisReadinessMatchesBundleSummary(finalSynthesisReadiness = null, bundleSummary = {}) {
  if (finalSynthesisReadiness == null) {
    return null;
  }

  const normalized = normalizeFinalSynthesisReadiness(finalSynthesisReadiness, "bundleSummary.finalSynthesisReadiness");
  const governanceReadiness = bundleSummary.governanceReadiness || {};
  const expected = {
    unresolvedEvidenceCount: ensureNonNegativeInteger(governanceReadiness.unresolvedEvidenceCount || 0, "bundleSummary.governanceReadiness.unresolvedEvidenceCount"),
    partiallyVerifiedCount: ensureNonNegativeInteger(governanceReadiness.partiallyVerifiedCount || 0, "bundleSummary.governanceReadiness.partiallyVerifiedCount"),
    confirmedConflictCount: ensureNonNegativeInteger(governanceReadiness.confirmedConflictCount || 0, "bundleSummary.governanceReadiness.confirmedConflictCount"),
    boundaryConflictCount: ensureNonNegativeInteger(governanceReadiness.boundaryConflictCount || 0, "bundleSummary.governanceReadiness.boundaryConflictCount"),
    humanDecisionCount: ensureNonNegativeInteger(governanceReadiness.humanDecisionCount || 0, "bundleSummary.governanceReadiness.humanDecisionCount"),
    pendingGovernanceGateCount: ensureNonNegativeInteger(bundleSummary.pendingGovernanceGateCount || 0, "bundleSummary.pendingGovernanceGateCount"),
    unboundBindingCount: ensureNonNegativeInteger(bundleSummary.unboundBindingCount || 0, "bundleSummary.unboundBindingCount")
  };

  for (const [key, expectedValue] of Object.entries(expected)) {
    assert(
      normalized[key] === expectedValue,
      `bundleSummary.finalSynthesisReadiness.${key} 与 bundleSummary 不一致。`
    );
  }

  const expectedCanEnterFinalSynthesisLoop = ensureNonNegativeInteger(bundleSummary.candidateChangeCount || 0, "bundleSummary.candidateChangeCount") > 0
    && expected.unresolvedEvidenceCount === 0
    && expected.partiallyVerifiedCount === 0
    && expected.confirmedConflictCount === 0
    && expected.boundaryConflictCount === 0
    && expected.humanDecisionCount === 0
    && expected.pendingGovernanceGateCount === 0
    && expected.unboundBindingCount === 0;
  assert(
    normalized.canEnterFinalSynthesisLoop === expectedCanEnterFinalSynthesisLoop,
    "bundleSummary.finalSynthesisReadiness.canEnterFinalSynthesisLoop 与 bundleSummary 不一致。"
  );
  if (ensureNonNegativeInteger(bundleSummary.candidateChangeCount || 0, "bundleSummary.candidateChangeCount") === 0) {
    assert(
      normalized.blockingReasons.includes("当前没有 candidate change 可进入最终综合建包。"),
      "bundleSummary.candidateChangeCount 为 0 时，finalSynthesisReadiness 必须明确给出阻断原因。"
    );
  }

  return normalized;
}

function deriveFinalSynthesisReadiness(assetBundleCandidate = {}) {
  const bundleSummary = assetBundleCandidate.bundleSummary || {};
  if (isObject(bundleSummary.finalSynthesisReadiness)) {
    return assertFinalSynthesisReadinessMatchesBundleSummary(bundleSummary.finalSynthesisReadiness, bundleSummary);
  }

  const candidateChangeCount = Number(bundleSummary.candidateChangeCount || 0);
  const pendingGovernanceGateCount = Number(bundleSummary.pendingGovernanceGateCount || 0);
  const unboundBindingCount = Number(bundleSummary.unboundBindingCount || 0);
  const unresolvedEvidenceCount = Number(bundleSummary.governanceReadiness?.unresolvedEvidenceCount || 0);
  const partiallyVerifiedCount = Number(bundleSummary.governanceReadiness?.partiallyVerifiedCount || 0);
  const confirmedConflictCount = Number(bundleSummary.governanceReadiness?.confirmedConflictCount || 0);
  const boundaryConflictCount = Number(bundleSummary.governanceReadiness?.boundaryConflictCount || 0);
  const humanDecisionCount = Number(bundleSummary.governanceReadiness?.humanDecisionCount || 0);
  const blockingReasons = [
    ...(Array.isArray(bundleSummary.governanceReadiness?.openReviewReasons) ? bundleSummary.governanceReadiness.openReviewReasons : []),
    candidateChangeCount === 0 ? "当前没有 candidate change 可进入最终综合建包。" : null,
    pendingGovernanceGateCount > 0 ? `仍有 ${pendingGovernanceGateCount} 个治理 gate 未完成。` : null,
    unboundBindingCount > 0 ? `仍有 ${unboundBindingCount} 个绑定位未确认。` : null
  ].filter(Boolean);
  const canEnterFinalSynthesisLoop = candidateChangeCount > 0
    && unresolvedEvidenceCount === 0
    && partiallyVerifiedCount === 0
    && confirmedConflictCount === 0
    && boundaryConflictCount === 0
    && humanDecisionCount === 0
    && pendingGovernanceGateCount === 0
    && unboundBindingCount === 0
    && blockingReasons.length === 0;

  return normalizeFinalSynthesisReadiness({
    status: canEnterFinalSynthesisLoop
      ? "candidate_ready_for_final_synthesis_loop"
      : "candidate_blocked_before_final_synthesis_loop",
    canEnterFinalSynthesisLoop,
    unresolvedEvidenceCount,
    partiallyVerifiedCount,
    confirmedConflictCount,
    boundaryConflictCount,
    humanDecisionCount,
    pendingGovernanceGateCount,
    unboundBindingCount,
    blockingReasons
  }, "bundleSummary.finalSynthesisReadiness");
}

function assertAssetBundleReadyForFormalization(assetBundleCandidate = {}) {
  const readiness = deriveFinalSynthesisReadiness(assetBundleCandidate);
  assert(
    readiness.canEnterFinalSynthesisLoop === true,
    `assetBundleCandidate 尚未满足 formal descriptor 准入条件：${(readiness.blockingReasons || []).join("；") || "缺少 final synthesis readiness"}`
  );
  return readiness;
}

function readSourcePolicyContextSummaryFromAssetBundle(assetBundleCandidate = {}) {
  const governanceGates = assetBundleCandidate.reviewChecklist?.governanceGates || [];
  for (const gate of governanceGates) {
    if (isObject(gate?.policyContextSummary)) {
      return clone(gate.policyContextSummary);
    }
  }
  return null;
}

function deriveFormalDescriptorFromAssetBundle(options = {}) {
  const assetBundleCandidate = ensureObject(options.assetBundleCandidate, "assetBundleCandidate");
  assertAssetBundleCandidateContract(assetBundleCandidate);
  const bundleIdentity = ensureObject(assetBundleCandidate.bundleIdentity, "assetBundleCandidate.bundleIdentity");
  const assetRefs = ensureAssetRefMap(options.runtimeAssetRefs || {});
  const sourcePolicyContextSummary = readSourcePolicyContextSummaryFromAssetBundle(assetBundleCandidate);
  const finalSynthesisReadiness = assertAssetBundleReadyForFormalization(assetBundleCandidate);

  return {
    packId: ensureString(options.packId || bundleIdentity.packId, "assetBundleCandidate.bundleIdentity.packId"),
    packLabel: normalizeText(options.packLabel)
      || ensureString(
        bundleIdentity.packLabel || bundleIdentity.packId || bundleIdentity.bundleLabel,
        "assetBundleCandidate.bundleIdentity.packLabel"
      ),
    domainKey: normalizeText(options.domainKey) || ensureString(bundleIdentity.domainKey || "generic", "assetBundleCandidate.bundleIdentity.domainKey"),
    version: ensureString(options.version || "1.0.0", "version"),
    status: ensureString(options.status || "ready", "status"),
    assetRefs,
    nodeBindings: isObject(options.nodeBindings) ? clone(options.nodeBindings) : {},
    packExtensions: {
      sourceBundleIdentity: clone(bundleIdentity),
      deliveryManifest: clone(assetBundleCandidate.manifest || {}),
      reviewChecklist: clone(assetBundleCandidate.reviewChecklist || {}),
      bundleSummary: clone(assetBundleCandidate.bundleSummary || {}),
      finalSynthesisReadiness,
      sourcePolicyContextSummary,
      sourceLineageSummary: clone(assetBundleCandidate.trustLayerSummary?.sourceLayer?.sourceLineageSummary || null),
      ...(isObject(options.packExtensions) ? clone(options.packExtensions) : {})
    }
  };
}

function buildRuntimeBindingSummary(formalPackDescriptor = {}) {
  const assetRefs = formalPackDescriptor.assetRefs || {};
  return {
    requiredAssetRefs: {
      packProfile: assetRefs.packProfile,
      qualityProfile: assetRefs.qualityProfile,
      policyProfile: assetRefs.policyProfile
    },
    optionalAssetRefs: {
      scenarioRegistry: assetRefs.scenarioRegistry || null,
      expressionContract: assetRefs.expressionContract || null,
      llmRoutingProfile: assetRefs.llmRoutingProfile || null,
      evalProfile: assetRefs.evalProfile || assetRefs.tracewatchEvalProfile || null
    },
    nodeBindingCount: Object.keys(formalPackDescriptor.nodeBindings || {}).length
  };
}

function deriveFormalAdmissionAction({
  packStatus = "ready",
  finalSynthesisReadiness = null,
  sourceBundleTrustSnapshot = null
} = {}) {
  const normalizedPackStatus = ensureString(packStatus || "ready", "formalAdmissionAction.packStatus");
  const hasFinalSynthesisReadiness = isObject(finalSynthesisReadiness);
  const blockedByFinalSynthesis = isObject(finalSynthesisReadiness)
    && finalSynthesisReadiness.canEnterFinalSynthesisLoop !== true;

  if (normalizedPackStatus === "ready" && hasFinalSynthesisReadiness && blockedByFinalSynthesis === false) {
    return {
      status: "ready_for_registry_admission",
      canEnterRegistryIndex: true,
      nextStage: "dpa_formal_pack_registry_index",
      proceedCondition: "当前 formal descriptor 已满足 registry 准入条件，可以继续生成 formal registry index。"
    };
  }

  if (isObject(sourceBundleTrustSnapshot)
    && ensureString(sourceBundleTrustSnapshot.nextStage || "human_bundle_review", "sourceBundleTrustSnapshot.nextStage")) {
    return {
      status: "blocked_for_registry_admission",
      canEnterRegistryIndex: false,
      nextStage: ensureString(sourceBundleTrustSnapshot.nextStage || "human_bundle_review", "sourceBundleTrustSnapshot.nextStage"),
      proceedCondition: normalizeText(sourceBundleTrustSnapshot.proceedCondition)
        || "必须先完成 Bundle 审查链上的阻断项，formal descriptor 才能进入 registry。"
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

function buildFormalAdmissionSummary({
  descriptor = {},
  sourcePolicyContextSummary = null,
  finalSynthesisReadiness = null,
  sourceType = "formal_descriptor_input",
  sourceBundleTrustSnapshot = null
} = {}) {
  const packStatus = ensureString(descriptor.status || "ready", "formalPackDescriptor.status");
  const normalizedFinalSynthesisReadiness = normalizeFinalSynthesisReadiness(
    finalSynthesisReadiness,
    "formalAdmissionSummary.finalSynthesisReadiness"
  );
  const admissionAction = deriveFormalAdmissionAction({
    packStatus,
    finalSynthesisReadiness: normalizedFinalSynthesisReadiness,
    sourceBundleTrustSnapshot
  });
  return {
    status: admissionAction.status,
    sourceType,
    packStatus,
    hasRequiredAssetRefs: true,
    nodeBindingCount: Object.keys(descriptor.nodeBindings || {}).length,
    policyContextAttached: isObject(sourcePolicyContextSummary),
    finalSynthesisReadiness: clone(normalizedFinalSynthesisReadiness || null),
    canEnterRegistryIndex: admissionAction.canEnterRegistryIndex,
    nextStage: admissionAction.nextStage,
    proceedCondition: admissionAction.proceedCondition
  };
}

function buildFormalPackDescriptorBundle(options = {}) {
  const resolvedFormalPackDescriptor = options.formalPackDescriptor
    ? ensureObject(options.formalPackDescriptor, "formalPackDescriptor")
    : deriveFormalDescriptorFromAssetBundle(options);
  const packId = ensureString(options.packId || resolvedFormalPackDescriptor?.packId, "packId");
  const descriptorPackId = ensureString(resolvedFormalPackDescriptor.packId || packId, "formalPackDescriptor.packId");
  assert(descriptorPackId === packId, "formalPackDescriptor.packId 与 descriptorBundle.packId 必须一致。");
  const capabilities = ensureCapabilityEntries(options.capabilityRegistry?.capabilities || options.capabilities || []);
  const capabilityIds = buildCapabilityIdSet(capabilities);
  const generatedAt = normalizeText(options.generatedAt) || new Date().toISOString();
  const outputDir = normalizeText(options.outputDir);
  const assetRefs = ensureAssetRefMap(resolvedFormalPackDescriptor.assetRefs || {});
  assertAssetRefsCoveredByCapabilities(assetRefs, capabilityIds);
  const descriptor = {
    packId: descriptorPackId,
    packLabel: ensureString(resolvedFormalPackDescriptor.packLabel || packId, "formalPackDescriptor.packLabel"),
    domainKey: ensureString(resolvedFormalPackDescriptor.domainKey || "generic", "formalPackDescriptor.domainKey"),
    version: ensureString(resolvedFormalPackDescriptor.version || "1.0.0", "formalPackDescriptor.version"),
    status: ensureString(resolvedFormalPackDescriptor.status || "ready", "formalPackDescriptor.status"),
    assetRefs,
    nodeBindings: normalizeNodeBindings(resolvedFormalPackDescriptor.nodeBindings, {
      assetRefs,
      capabilityIds
    }),
    packExtensions: isObject(resolvedFormalPackDescriptor.packExtensions)
      ? clone(resolvedFormalPackDescriptor.packExtensions)
      : {}
  };
  const sourcePolicyContextSummary = descriptor.packExtensions?.sourcePolicyContextSummary || null;
  const finalSynthesisReadiness = normalizeFinalSynthesisReadiness(
    descriptor.packExtensions?.finalSynthesisReadiness || null,
    "formalPackDescriptor.packExtensions.finalSynthesisReadiness"
  );
  descriptor.packExtensions.finalSynthesisReadiness = clone(finalSynthesisReadiness);
  const sourceBundleTrustSnapshot = options.assetBundleCandidate?.trustSnapshot || null;
  const formalAdmissionSummary = buildFormalAdmissionSummary({
    descriptor,
    sourcePolicyContextSummary,
    finalSynthesisReadiness,
    sourceType: options.assetBundleCandidate ? "asset_bundle_candidate" : "formal_descriptor_input",
    sourceBundleTrustSnapshot
  });

  const bundle = {
    schemaVersion: "dpa_formal_pack_descriptor_bundle_v1",
    packId,
    generatedAt,
    formalPackDescriptor: descriptor,
    formalAdmissionSummary,
    capabilityRegistry: {
      schemaVersion: "tad_os_formal_capability_registry_v1",
      capabilities
    },
    runtimeBindingSummary: buildRuntimeBindingSummary(descriptor)
  };

  if (outputDir) {
    const resolvedOutputDir = path.resolve(outputDir);
    fs.mkdirSync(resolvedOutputDir, { recursive: true });
    const filePath = path.join(resolvedOutputDir, `${packId}-formal-pack-descriptor-bundle.json`);
    fs.writeFileSync(filePath, `${JSON.stringify(bundle, null, 2)}\n`, "utf8");
    bundle.output = {
      outputDir: resolvedOutputDir,
      filePath
    };
  }

  return {
    descriptorBundle: bundle,
    runtimeBindingSummary: bundle.runtimeBindingSummary
  };
}

module.exports = {
  buildFormalPackDescriptorBundle
};
