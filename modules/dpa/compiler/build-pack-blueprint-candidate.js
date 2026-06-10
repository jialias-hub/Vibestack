"use strict";

const crypto = require("node:crypto");
const path = require("node:path");

const { writeJsonFile } = require("../../dkb/registry/persistence");
const { buildBoundaryAnswers } = require("../../dkb/product/pack-prd-drafter");
const { buildBlueprintTrustSnapshot } = require("../../dkb/product/trust-snapshot");
const { buildBlueprintDirectivesCandidate } = require("../directives/build-blueprint-directives-candidate");
const { buildBindingContract, listBindingRegistryEntries, REGISTRY_VERSION } = require("../contracts/binding-registry");
const {
  DELIVERY_MODE_LABELS,
  NON_TEXT_DELIVERY_MODES,
  BINDING_TYPE_LABELS,
  FAMILY_TYPE_LABELS,
  ALLOWED_ASSET_FAMILY_TYPES,
  SYSTEM_TYPE_TO_BINDING_TYPE,
  TARGET_PACK_AREA_TO_FAMILY
} = require("../catalogs/pack-catalog");
const { assertPatchCandidateContract } = require("../validation/contract-validator");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeId(value, fallback = "item") {
  const text = normalizeText(value || fallback)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return text || fallback;
}

function stableId(prefix, source) {
  return `${prefix}_${crypto.createHash("sha256").update(String(source || prefix)).digest("hex").slice(0, 12)}`;
}

function compactObject(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.entries(value).reduce((result, [key, item]) => {
    if (item !== null && item !== undefined) {
      result[key] = item;
    }
    return result;
  }, {});
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function normalizeAllowedArray(values = [], allowedValues = []) {
  const allowed = new Set(allowedValues);
  return unique((Array.isArray(values) ? values : [])
    .map((item) => normalizeText(item))
    .filter((item) => allowed.has(item)));
}

function normalizeTargetSystems(value = null, desiredBindingTypes = []) {
  const allowedBindingTypes = new Set(Object.keys(BINDING_TYPE_LABELS));
  return (Array.isArray(value) ? value : [])
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const systemType = normalizeText(item.systemType || item.type || null);
      const inferredBindingType = SYSTEM_TYPE_TO_BINDING_TYPE[systemType] || null;
      const supportedBindingTypes = normalizeAllowedArray(
        item.supportedBindingTypes || (inferredBindingType ? [inferredBindingType] : []),
        Object.keys(BINDING_TYPE_LABELS)
      ).filter((bindingType) => desiredBindingTypes.length === 0 || desiredBindingTypes.includes(bindingType));
      if (!normalizeText(item.systemId || item.systemRef || null)) {
        return null;
      }
      return compactObject({
        systemId: normalizeText(item.systemId || item.systemRef || null),
        systemType: systemType || "external_system",
        label: normalizeText(item.label || item.systemId || item.systemRef || null),
        role: normalizeText(item.role || item.purpose || null),
        supportedBindingTypes: supportedBindingTypes.length > 0
          ? supportedBindingTypes.filter((bindingType) => allowedBindingTypes.has(bindingType))
          : []
      });
    })
    .filter(Boolean);
}

function normalizeBlueprintDirectives(blueprintDirectives = {}) {
  const desiredDeliveryModes = normalizeAllowedArray(
    blueprintDirectives.desiredDeliveryModes,
    Object.keys(DELIVERY_MODE_LABELS)
  );
  const desiredBindingTypes = normalizeAllowedArray(
    blueprintDirectives.desiredBindingTypes,
    Object.keys(BINDING_TYPE_LABELS)
  );
  const requiredAssetFamilies = normalizeAllowedArray(
    blueprintDirectives.requiredAssetFamilies,
    ALLOWED_ASSET_FAMILY_TYPES
  );
  const targetSystems = normalizeTargetSystems(
    blueprintDirectives.targetSystems,
    desiredBindingTypes
  );

  return compactObject({
    packId: normalizeText(blueprintDirectives.packId || null),
    packLabel: normalizeText(blueprintDirectives.packLabel || blueprintDirectives.packName || null),
    domainKey: normalizeText(blueprintDirectives.domainKey || blueprintDirectives.domain || null),
    problemStatement: normalizeText(blueprintDirectives.problemStatement || blueprintDirectives.goal || null),
    desiredDeliveryModes,
    desiredBindingTypes,
    requiredAssetFamilies,
    targetSystems
  });
}

function mergeTargetSystems(extractedSystems = [], manualSystems = []) {
  const merged = new Map();

  for (const system of [...(extractedSystems || []), ...(manualSystems || [])]) {
    const systemId = normalizeText(system?.systemId || system?.systemRef || null);
    if (!systemId) {
      continue;
    }
    const existing = merged.get(systemId) || {
      systemId,
      systemType: null,
      label: null,
      role: null,
      supportedBindingTypes: []
    };
    merged.set(systemId, {
      systemId,
      systemType: normalizeText(system.systemType || existing.systemType || null),
      label: normalizeText(system.label || existing.label || systemId),
      role: normalizeText(system.role || existing.role || null),
      supportedBindingTypes: unique([
        ...(existing.supportedBindingTypes || []),
        ...((system.supportedBindingTypes || []).map((item) => normalizeText(item)).filter(Boolean))
      ])
    });
  }

  return Array.from(merged.values());
}

function mergeBlueprintDirectives(extractedDirectives = {}, manualBlueprintDirectives = {}) {
  const extracted = normalizeBlueprintDirectives(extractedDirectives);
  const manual = normalizeBlueprintDirectives(manualBlueprintDirectives);
  const targetSystems = mergeTargetSystems(extracted.targetSystems || [], manual.targetSystems || []);
  const desiredBindingTypes = unique([
    ...(extracted.desiredBindingTypes || []),
    ...(manual.desiredBindingTypes || []),
    ...targetSystems.flatMap((item) => item.supportedBindingTypes || [])
  ]);

  return normalizeBlueprintDirectives({
    packId: manual.packId || extracted.packId || null,
    packLabel: manual.packLabel || extracted.packLabel || null,
    domainKey: manual.domainKey || extracted.domainKey || null,
    problemStatement: manual.problemStatement || extracted.problemStatement || null,
    desiredDeliveryModes: unique([
      ...(extracted.desiredDeliveryModes || []),
      ...(manual.desiredDeliveryModes || [])
    ]),
    desiredBindingTypes,
    requiredAssetFamilies: unique([
      ...(extracted.requiredAssetFamilies || []),
      ...(manual.requiredAssetFamilies || [])
    ]),
    targetSystems
  });
}

function buildPackIdentity(patchCandidate, directives) {
  const packId = directives.packId || `pack_${normalizeId(directives.domainKey || "generic")}_${stableId("bp", patchCandidate.generatedAt).slice(-6)}`;
  const packLabel = directives.packLabel || "通用 Pack Blueprint";
  const domainKey = directives.domainKey || "generic_domain";
  const blueprintId = stableId("blueprint", `${packId}\n${domainKey}\n${patchCandidate.generatedAt || ""}`);
  return {
    packId,
    packLabel,
    domainKey,
    blueprintId,
    problemStatement: directives.problemStatement || "当前 Blueprint 由前置候选变更确定性整理而成，等待人工确认。"
  };
}

function buildCandidateCollections(patchCandidate) {
  return {
    candidateChangeRefs: (patchCandidate.candidateChanges || []).map((item) => ({
      changeId: item.changeId,
      candidateId: item.candidateId,
      targetPackArea: item.targetPackArea || null,
      operationKind: item.operationKind || null,
      approvalStatus: item.approvalStatus || null,
      governanceResolution: cloneJson(item.governanceResolution || null),
      governanceDecisionTrace: cloneJson(item.governanceDecisionTrace || null),
      semanticAdvisory: cloneJson(item.semanticAdvisory || null),
      knowledgeObjectRefs: cloneJson(item.knowledgeObjectRefs || []),
      policyContextRefs: cloneJson(item.policyContextRefs || []),
      sourceRefs: cloneJson(item.sourceRefs || []),
      evidenceIds: cloneJson(item.evidenceIds || [])
    })),
    policyContextSummary: cloneJson(patchCandidate.sourceBuildStrategyRef?.policyContextSummary || null),
    sourceLineageSummary: cloneJson(
      patchCandidate.candidateCompilationIntake?.sourceLineageSummary
        || patchCandidate.sourceBuildStrategyRef?.sourceLineageSummary
        || null
    )
  };
}

function buildGovernanceReadinessSummary(candidateCollections = {}) {
  const refs = Array.isArray(candidateCollections.candidateChangeRefs)
    ? candidateCollections.candidateChangeRefs
    : [];
  const summary = {
    candidateCount: refs.length,
    verifiedWithPublicEvidenceCount: 0,
    partiallyVerifiedCount: 0,
    unresolvedEvidenceCount: 0,
    confirmedConflictCount: 0,
    boundaryConflictCount: 0,
    humanDecisionCount: 0,
    canAutoAdvanceToFinalCompilation: true,
    openReviewReasons: []
  };

  for (const ref of refs) {
    const governanceResolution = ref.governanceResolution || {};
    const approvalStatus = normalizeText(ref.approvalStatus || null);
    const hasExplicitEvidenceResolution = Boolean(governanceResolution.evidenceResolution);
    const hasExplicitConflictResolution = Boolean(governanceResolution.conflictResolution);
    if (governanceResolution.evidenceResolution === "verified_with_public_evidence") {
      summary.verifiedWithPublicEvidenceCount += 1;
    }
    if (governanceResolution.evidenceResolution === "partially_verified") {
      summary.partiallyVerifiedCount += 1;
      summary.canAutoAdvanceToFinalCompilation = false;
    }
    if (governanceResolution.evidenceResolution === "unresolved_gap") {
      summary.unresolvedEvidenceCount += 1;
      summary.canAutoAdvanceToFinalCompilation = false;
    }
    if (governanceResolution.conflictResolution === "confirmed_conflict") {
      summary.confirmedConflictCount += 1;
      summary.canAutoAdvanceToFinalCompilation = false;
    }
    if (governanceResolution.conflictResolution === "boundary_conflict") {
      summary.boundaryConflictCount += 1;
      summary.canAutoAdvanceToFinalCompilation = false;
    }
    if (governanceResolution.requiresHumanDecision === true) {
      summary.humanDecisionCount += 1;
      summary.canAutoAdvanceToFinalCompilation = false;
    }
    if (!hasExplicitEvidenceResolution && approvalStatus === "requires_evidence_review") {
      summary.unresolvedEvidenceCount += 1;
      summary.canAutoAdvanceToFinalCompilation = false;
    }
    if (!hasExplicitConflictResolution && approvalStatus === "requires_conflict_review") {
      summary.confirmedConflictCount += 1;
      summary.canAutoAdvanceToFinalCompilation = false;
    }
    if (!hasExplicitConflictResolution && approvalStatus === "requires_boundary_review") {
      summary.boundaryConflictCount += 1;
      summary.canAutoAdvanceToFinalCompilation = false;
    }
  }

  summary.openReviewReasons = [
    summary.unresolvedEvidenceCount > 0
      ? `仍有 ${summary.unresolvedEvidenceCount} 条候选存在未解决证据缺口。`
      : null,
    summary.partiallyVerifiedCount > 0
      ? `仍有 ${summary.partiallyVerifiedCount} 条候选只完成部分公开补证。`
      : null,
    summary.confirmedConflictCount > 0
      ? `仍有 ${summary.confirmedConflictCount} 条候选存在冲突待复核或已确认冲突。`
      : null,
    summary.boundaryConflictCount > 0
      ? `仍有 ${summary.boundaryConflictCount} 条候选存在边界冲突。`
      : null,
    summary.humanDecisionCount > 0
      ? `仍有 ${summary.humanDecisionCount} 条候选需要人工裁决。`
      : null
  ].filter(Boolean);

  return summary;
}

function buildCompilationGate(candidateCollections = {}, patchCandidate = null) {
  const promotableCount = (candidateCollections.candidateChangeRefs || []).length;
  const governanceReadiness = buildGovernanceReadinessSummary(candidateCollections);
  const sourcePatchCompilationGate = patchCandidate?.patchCompilationGate || null;
  const sourceCompilationIntake = patchCandidate?.candidateCompilationIntake || null;
  const sourceQueueIntegrityPassed = sourceCompilationIntake?.queueIntegrityPassed;
  let status = "blocked_no_promotable_candidates";
  let ready = false;
  let reasons = [];

  if (sourceQueueIntegrityPassed === false) {
    status = "blocked_by_dpf_queue_integrity";
    reasons = [
      ...(sourcePatchCompilationGate?.blockingReasons || []),
      "DPF candidate compilation intake 未通过完整性校验，当前不能继续进入 Blueprint 编排。"
    ];
  } else if (sourcePatchCompilationGate && sourcePatchCompilationGate.ready !== true) {
    status = "blocked_by_dpf_patch_gate";
    reasons = [
      ...(sourcePatchCompilationGate?.blockingReasons || []),
      sourcePatchCompilationGate.reason || "DPF patch gate 尚未放行，当前不能继续进入 Blueprint 编排。"
    ];
  } else if (promotableCount > 0) {
    status = "ready_for_blueprint_compilation";
    ready = true;
    reasons = governanceReadiness.openReviewReasons;
  } else {
    reasons = [
      "当前没有可推进 candidateChanges，不能继续把占位结构伪装成可执行 Blueprint。"
    ];
  }

  return {
    status,
    promotableCandidateCount: promotableCount,
    ready,
    sourcePatchGateStatus: sourcePatchCompilationGate?.status || null,
    sourcePatchNextStage: sourcePatchCompilationGate?.nextStage || null,
    sourcePatchProceedCondition: sourcePatchCompilationGate?.proceedCondition || null,
    sourceQueueIntegrityPassed: sourceQueueIntegrityPassed === true,
    governanceReadiness,
    reasons
  };
}

function createFamilyRecord(familyType) {
  return {
    familyId: stableId("family", familyType),
    familyType,
    label: FAMILY_TYPE_LABELS[familyType] || familyType,
    sourceCandidateChangeIds: [],
    targetPackAreas: [],
    requiredApproval: true,
    executable: false,
    lifecycle: "build_time_candidate_only"
  };
}

function buildAssetFamilies(patchCandidate, directives, compilationGate) {
  if (compilationGate.status !== "ready_for_blueprint_compilation") {
    return [];
  }

  const grouped = new Map();

  for (const change of patchCandidate.candidateChanges || []) {
    const mapping = TARGET_PACK_AREA_TO_FAMILY[change.targetPackArea];
    if (!mapping) {
      continue;
    }
    const current = grouped.get(mapping.familyType) || createFamilyRecord(mapping.familyType);
    current.sourceCandidateChangeIds.push(change.changeId);
    current.targetPackAreas.push(change.targetPackArea);
    grouped.set(mapping.familyType, current);
  }

  for (const familyType of directives.requiredAssetFamilies || []) {
    if (!grouped.has(familyType)) {
      grouped.set(familyType, createFamilyRecord(familyType));
    }
  }

  const integrationFamilies = new Set();
  for (const bindingType of directives.desiredBindingTypes || []) {
    if (bindingType === "skill_hook") {
      integrationFamilies.add("skill_asset");
      continue;
    }
    if (bindingType === "agent_harness") {
      integrationFamilies.add("agent_asset");
      continue;
    }
    integrationFamilies.add("integration_asset");
  }
  for (const deliveryMode of directives.desiredDeliveryModes || []) {
    if (["structured_output", "file_bundle", "ui_block", "event_emission"].includes(deliveryMode)) {
      integrationFamilies.add("delivery_asset");
    }
    if (["workflow_execution", "tool_invocation", "knowledge_sync", "external_api_delivery"].includes(deliveryMode)) {
      integrationFamilies.add("integration_asset");
    }
  }
  for (const familyType of integrationFamilies) {
    if (!grouped.has(familyType)) {
      grouped.set(familyType, createFamilyRecord(familyType));
    }
  }

  return Array.from(grouped.values()).map((item) => ({
    ...item,
    sourceCandidateChangeIds: unique(item.sourceCandidateChangeIds),
    targetPackAreas: unique(item.targetPackAreas)
  }));
}

function buildDeliverySurfaces(directives, compilationGate) {
  if (compilationGate.status !== "ready_for_blueprint_compilation") {
    return [];
  }
  return (directives.desiredDeliveryModes || []).map((mode) => ({
    surfaceId: stableId("delivery", mode),
    mode,
    label: DELIVERY_MODE_LABELS[mode] || mode,
    requiresBinding: !["text_output", "structured_output", "file_bundle", "ui_block"].includes(mode),
    executable: false,
    lifecycle: "build_time_candidate_only"
  }));
}

function inferBindingTypesForSystem(system) {
  if (Array.isArray(system.supportedBindingTypes) && system.supportedBindingTypes.length > 0) {
    return system.supportedBindingTypes;
  }
  const inferred = SYSTEM_TYPE_TO_BINDING_TYPE[system.systemType] || null;
  return inferred ? [inferred] : [];
}

function buildBindingSlots(directives, deliverySurfaces, compilationGate) {
  if (compilationGate.status !== "ready_for_blueprint_compilation") {
    return [];
  }

  const slots = [];
  const seen = new Set();
  const desiredBindingTypes = directives.desiredBindingTypes || [];
  const availableDeliveryModes = deliverySurfaces.map((item) => item.mode);

  for (const system of directives.targetSystems || []) {
    for (const bindingType of inferBindingTypesForSystem(system)) {
      if (desiredBindingTypes.length > 0 && !desiredBindingTypes.includes(bindingType)) {
        continue;
      }
      const slotId = stableId("binding", `${bindingType}\n${system.systemId}`);
      const bindingContract = buildBindingContract({
        bindingType,
        targetSystemRef: system.systemId,
        targetSystemType: system.systemType || null,
        targetSystemRole: system.role || null,
        availableDeliveryModes
      });
      seen.add(`${bindingType}:${system.systemId}`);
      slots.push({
        slotId,
        bindingType,
        label: `${BINDING_TYPE_LABELS[bindingType] || bindingType} 绑定位`,
        targetSystemRef: system.systemId,
        targetSystemType: system.systemType || null,
        targetSystemRole: system.role || null,
        status: "unbound",
        lifecycle: "build_time_attachable",
        executable: false,
        compatibleDeliveryModes: cloneJson(bindingContract.compatibleDeliveryModes || []),
        bindingContract
      });
    }
  }

  for (const bindingType of desiredBindingTypes) {
    if (Array.from(seen).some((item) => item.startsWith(`${bindingType}:`))) {
      continue;
    }
    const bindingContract = buildBindingContract({
      bindingType,
      availableDeliveryModes
    });
    slots.push({
      slotId: stableId("binding", bindingType),
      bindingType,
      label: `${BINDING_TYPE_LABELS[bindingType] || bindingType} 绑定位`,
      targetSystemRef: null,
      targetSystemType: null,
      targetSystemRole: null,
      status: "unbound",
      lifecycle: "build_time_attachable",
      executable: false,
      compatibleDeliveryModes: cloneJson(bindingContract.compatibleDeliveryModes || []),
      bindingContract
    });
  }

  return slots;
}

function buildGovernanceGates(candidateCollections = {}, bindingSlots = []) {
  const policyContextSummary = candidateCollections.policyContextSummary || null;
  const governanceReadiness = buildGovernanceReadinessSummary(candidateCollections);
  const unboundBindingCount = (bindingSlots || []).filter((item) => item.status !== "bound").length;
  return [
    {
      gateId: "gate_evidence_review",
      gateType: "evidence_review",
      label: "证据复核",
      required: true,
      status: governanceReadiness.unresolvedEvidenceCount > 0 || governanceReadiness.partiallyVerifiedCount > 0
        ? "pending"
        : "satisfied",
      blocksDirectPublish: true,
      blockingCandidateCount: governanceReadiness.unresolvedEvidenceCount + governanceReadiness.partiallyVerifiedCount,
      policyContextSummary: cloneJson(policyContextSummary)
    },
    {
      gateId: "gate_boundary_review",
      gateType: "boundary_review",
      label: "边界复核",
      required: true,
      status: governanceReadiness.boundaryConflictCount > 0 || governanceReadiness.humanDecisionCount > 0
        ? "pending"
        : "satisfied",
      blocksDirectPublish: true,
      blockingCandidateCount: governanceReadiness.boundaryConflictCount + governanceReadiness.humanDecisionCount,
      policyContextSummary: cloneJson(policyContextSummary)
    },
    {
      gateId: "gate_integration_binding_review",
      gateType: "integration_binding_review",
      label: "绑定位复核",
      required: true,
      status: unboundBindingCount > 0 ? "pending" : "satisfied",
      blocksDirectPublish: true,
      blockingCandidateCount: unboundBindingCount,
      policyContextSummary: cloneJson(policyContextSummary)
    },
    {
      gateId: "gate_asset_graph_review",
      gateType: "asset_graph_review",
      label: "资产图复核",
      required: true,
      status: "pending",
      blocksDirectPublish: true,
      blockingCandidateCount: (candidateCollections.candidateChangeRefs || []).length,
      policyContextSummary: cloneJson(policyContextSummary)
    }
  ];
}

function buildBlueprintSummary({
  assetFamilies = [],
  deliverySurfaces = [],
  bindingSlots = [],
  governanceGates = [],
  candidateCollections = {},
  compilationGate = {}
} = {}) {
  const governanceReadiness = compilationGate.governanceReadiness || buildGovernanceReadinessSummary(candidateCollections);
  const sourceLineageSummary = candidateCollections?.sourceLineageSummary || {};
  return {
    assetFamilyCount: assetFamilies.length,
    deliverySurfaceCount: deliverySurfaces.length,
    bindingSlotCount: bindingSlots.length,
    governanceGateCount: governanceGates.length,
    pendingGovernanceGateCount: governanceGates.filter((item) => item.status !== "satisfied").length,
    candidateChangeCount: (candidateCollections.candidateChangeRefs || []).length,
    referencedSourceCount: Number(sourceLineageSummary.referencedSourceCount || 0),
    referencedContainsRemoteSource: sourceLineageSummary.referencedContainsRemoteSource === true,
    governanceReadiness: cloneJson(governanceReadiness),
    supportsNonTextOutputs: deliverySurfaces.some((item) => NON_TEXT_DELIVERY_MODES.includes(item.mode)),
    compilationStatus: compilationGate.status || null,
    runtimeTouched: false
  };
}

function buildBlueprintTrustLayerSummary(patchCandidate, blueprintSummary = {}, compilationGate = {}) {
  const upstreamSourceLayer = cloneJson(patchCandidate?.trustLayerSummary?.sourceLayer || null);
  const upstreamSourceLineageSummary = cloneJson(upstreamSourceLayer?.sourceLineageSummary || null);
  const stageReferencedSourceLineageSummary = cloneJson(
    patchCandidate?.candidateCompilationIntake?.sourceLineageSummary || null
  );
  return {
    sourceLayer: {
      ...(upstreamSourceLayer || {}),
      sourceLineageSummary: {
        ...(upstreamSourceLineageSummary || {}),
        stage: "dpa_pack_blueprint_candidate",
        stageReferencedSourceLineageSummary
      }
    },
    knowledgeLayer: cloneJson(patchCandidate?.trustLayerSummary?.knowledgeLayer || null),
    semanticLayer: cloneJson(patchCandidate?.trustLayerSummary?.semanticLayer || null),
    governanceLayer: cloneJson(patchCandidate?.trustLayerSummary?.governanceLayer || null),
    compilationLayer: {
      candidateChangeCount: blueprintSummary.candidateChangeCount || 0,
      referencedSourceCount: blueprintSummary.referencedSourceCount || 0,
      referencedContainsRemoteSource: blueprintSummary.referencedContainsRemoteSource === true,
      assetFamilyCount: blueprintSummary.assetFamilyCount || 0,
      deliverySurfaceCount: blueprintSummary.deliverySurfaceCount || 0,
      bindingSlotCount: blueprintSummary.bindingSlotCount || 0,
      pendingGovernanceGateCount: blueprintSummary.pendingGovernanceGateCount || 0,
      compilationGateStatus: compilationGate.status || null,
      sourcePatchGateStatus: compilationGate.sourcePatchGateStatus || null,
      sourceQueueIntegrityPassed: compilationGate.sourceQueueIntegrityPassed === true,
      canAutoAdvanceToFinalCompilation: compilationGate.governanceReadiness?.canAutoAdvanceToFinalCompilation === true
    }
  };
}

function buildSourcePatchCandidateRef(patchCandidate) {
  return {
    schemaVersion: patchCandidate.schemaVersion || null,
    generatedBy: patchCandidate.generatedBy || null,
    generatedAt: patchCandidate.generatedAt || null,
    sourceMode: patchCandidate.sourceMode || null,
    patchCandidateSummary: cloneJson(patchCandidate.patchCandidateSummary || null),
    candidateCompilationIntakeSummary: patchCandidate.candidateCompilationIntake
      ? {
          schemaVersion: patchCandidate.candidateCompilationIntake.schemaVersion || null,
          sourceCompilationGateStatus: patchCandidate.candidateCompilationIntake.sourceCompilationGateStatus || null,
          consumedDecisionCount: patchCandidate.candidateCompilationIntake.consumedDecisionCount || 0,
          queueIntegrityPassed: patchCandidate.candidateCompilationIntake.queueIntegrityPassed === true,
          sourceLineageSummary: cloneJson(patchCandidate.candidateCompilationIntake.sourceLineageSummary || null)
        }
      : null,
    patchCompilationGate: cloneJson(patchCandidate.patchCompilationGate || null),
    sourceLineageSummary: cloneJson(
      patchCandidate.candidateCompilationIntake?.sourceLineageSummary
        || patchCandidate.sourceBuildStrategyRef?.sourceLineageSummary
        || null
    ),
    trustLayerSummary: cloneJson(patchCandidate.trustLayerSummary || null),
    policyContextSummary: cloneJson(patchCandidate.sourceBuildStrategyRef?.policyContextSummary || null)
  };
}

function buildDirectiveCandidateRef(directiveCandidate) {
  return directiveCandidate
    ? {
        schemaVersion: directiveCandidate.schemaVersion || null,
        generatedAt: directiveCandidate.generatedAt || null,
        sourceMode: directiveCandidate.sourceMode || null,
        extractedDeliveryModeCount: (directiveCandidate.hintCollections?.deliveryModeHints || []).length,
        extractedBindingTypeCount: (directiveCandidate.hintCollections?.bindingTypeHints || []).length,
        extractedTargetSystemCount: (directiveCandidate.hintCollections?.targetSystemHints || []).length
      }
    : null;
}

function buildSafetyBoundary(compilationGate) {
  return {
    lifecycle: "build_time_pack_blueprint_candidate_only",
    canPublish: false,
    canCompileRuntime: false,
    canAffectPack: false,
    requiresHumanApproval: true,
    runtimeTouched: false,
    forbiddenActions: [
      "不得生成正式运行时 Pack。",
      "不得自动绑定任何外部系统。",
      "不得自动执行 CLI、skill、agent harness 或 external API。",
      "不得修改任何正式 Pack 文件。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      dpaBoundary: "本轮 DPA 只生成 Blueprint、Asset Graph、Bundle 与 formal descriptor 候选，不进入运行期执行。",
      integrationBoundary: "外部 CLI、skill、agent harness、external API 只保留绑定位与合同，不做真实执行。",
      publishBoundary: "所有产物默认 requiresHumanApproval=true，不能直接进入发布。",
      compilationBoundary: compilationGate.status === "ready_for_blueprint_compilation"
        ? "当前存在可推进候选，允许继续生成 Blueprint 候选。"
        : "当前没有可推进候选，只能停留在指令候选与审查阶段。"
    }
  };
}

function buildDiagnostics({
  patchCandidate = null,
  directiveCandidate = null,
  directives = null,
  summary = null,
  compilationGate = null,
  sourceMode = "patch_candidate"
} = {}) {
  return {
    sourceMode,
    sourcePatchCandidateSchemaVersion: patchCandidate?.schemaVersion || null,
    directiveCandidateSchemaVersion: directiveCandidate?.schemaVersion || null,
    directiveMergeStrategy: "manual_scalars_override_and_array_union",
    bindingRegistryVersion: REGISTRY_VERSION,
    directiveSummary: {
      desiredDeliveryModes: cloneJson(directives?.desiredDeliveryModes || []),
      desiredBindingTypes: cloneJson(directives?.desiredBindingTypes || []),
      targetSystemCount: Array.isArray(directives?.targetSystems) ? directives.targetSystems.length : 0
    },
    sourcePatchCompilationGateStatus: patchCandidate?.patchCompilationGate?.status || null,
    sourcePatchQueueIntegrityPassed: patchCandidate?.candidateCompilationIntake?.queueIntegrityPassed === true,
    compilationGate: cloneJson(compilationGate || null),
    blueprintSummary: cloneJson(summary || null),
    usesLlmDecision: false,
    runtimeTouched: false
  };
}

function buildPackBlueprintCandidate({
  patchCandidate,
  candidatePool = null,
  directiveCandidate = null,
  blueprintDirectives = {},
  sourceRoot = null,
  generatedAt = new Date().toISOString(),
  outputDir = null,
  sourceMode = "patch_candidate"
}) {
  assertPatchCandidateContract(patchCandidate);

  const resolvedDirectiveCandidateResult = directiveCandidate
    ? {
        directiveCandidate,
        suggestedDirectives: directiveCandidate.suggestedDirectives || {},
        hintCollections: directiveCandidate.hintCollections || {},
        diagnostics: directiveCandidate.diagnostics || {}
      }
    : buildBlueprintDirectivesCandidate({
        candidatePool,
        patchCandidate,
        sourceRoot,
        generatedAt,
        outputDir,
        sourceMode
      });
  const directives = mergeBlueprintDirectives(
    resolvedDirectiveCandidateResult.suggestedDirectives || {},
    blueprintDirectives || {}
  );
  const candidateCollections = buildCandidateCollections(patchCandidate);
  const compilationGate = buildCompilationGate(candidateCollections, patchCandidate);
  const packIdentity = buildPackIdentity(patchCandidate, directives);
  const assetFamilies = buildAssetFamilies(patchCandidate, directives, compilationGate);
  const deliverySurfaces = buildDeliverySurfaces(directives, compilationGate);
  const bindingSlots = buildBindingSlots(directives, deliverySurfaces, compilationGate);
  const governanceGates = buildGovernanceGates(candidateCollections, bindingSlots);
  const bindingRegistrySnapshot = listBindingRegistryEntries(unique(bindingSlots.map((item) => item.bindingType)));
  const blueprintSummary = buildBlueprintSummary({
    assetFamilies,
    deliverySurfaces,
    bindingSlots,
    governanceGates,
    candidateCollections,
    compilationGate
  });
  const diagnostics = buildDiagnostics({
    patchCandidate,
    directiveCandidate: resolvedDirectiveCandidateResult.directiveCandidate,
    directives,
    summary: blueprintSummary,
    compilationGate,
    sourceMode
  });

  const blueprintCandidate = {
    schemaVersion: "dpa_pack_blueprint_candidate_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourceMode,
    packIdentity,
    sourcePatchCandidateRef: buildSourcePatchCandidateRef(patchCandidate),
    directiveCandidateRef: buildDirectiveCandidateRef(resolvedDirectiveCandidateResult.directiveCandidate),
    blueprintDirectives: directives,
    compilationGate,
    trustLayerSummary: buildBlueprintTrustLayerSummary(patchCandidate, blueprintSummary, compilationGate),
    assetFamilies,
    deliverySurfaces,
    bindingSlots,
    bindingRegistrySnapshot,
    governanceGates,
    candidateCollections,
    trustSnapshot: buildBlueprintTrustSnapshot({
      compilationGate,
      assetFamilies,
      deliverySurfaces,
      bindingSlots,
      governanceGates,
      candidateCollections
    }),
    safetyBoundary: buildSafetyBoundary(compilationGate),
    diagnostics
  };

  if (outputDir) {
    writeJsonFile(
      path.join(path.resolve(outputDir), "dpa-pack-blueprint-candidate.json"),
      blueprintCandidate
    );
  }

  return {
    blueprintCandidate,
    directiveCandidate: resolvedDirectiveCandidateResult.directiveCandidate,
    blueprintDirectives: directives,
    compilationGate,
    blueprintSummary,
    assetFamilies,
    deliverySurfaces,
    bindingSlots,
    governanceGates,
    bindingRegistrySnapshot,
    diagnostics
  };
}

module.exports = {
  buildPackBlueprintCandidate,
  normalizeBlueprintDirectives
};
