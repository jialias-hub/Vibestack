"use strict";

const crypto = require("node:crypto");
const path = require("node:path");

const { writeJsonFile } = require("../../dkb/registry/persistence");
const { buildBoundaryAnswers } = require("../../dkb/product/pack-prd-drafter");
const { buildAssetGraphTrustSnapshot } = require("../../dkb/product/trust-snapshot");
const { assertBlueprintCandidateContract } = require("../validation/contract-validator");

function stableId(prefix, source) {
  return `${prefix}_${crypto.createHash("sha256").update(String(source || prefix)).digest("hex").slice(0, 12)}`;
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function buildSemanticReviewAttributes(semanticAdvisory = null) {
  if (!semanticAdvisory || typeof semanticAdvisory !== "object") {
    return null;
  }
  return {
    reason: semanticAdvisory.reason || null,
    confidence: semanticAdvisory.confidence ?? null,
    suggestedPdeClass: semanticAdvisory.suggestedPdeClass || null,
    suggestedScopeStatus: semanticAdvisory.suggestedScopeStatus || null,
    suggestedConflictStatus: semanticAdvisory.suggestedConflictStatus || null,
    suggestedEvidenceStatus: semanticAdvisory.suggestedEvidenceStatus || null
  };
}

function dedupeNodes(nodes = []) {
  const seen = new Map();
  for (const node of nodes) {
    if (node && node.nodeId) {
      seen.set(node.nodeId, node);
    }
  }
  return Array.from(seen.values());
}

function dedupeEdges(edges = []) {
  const seen = new Map();
  for (const edge of edges) {
    if (edge && edge.edgeId) {
      seen.set(edge.edgeId, edge);
    }
  }
  return Array.from(seen.values());
}

function pushEdge(edges, fromNodeId, toNodeId, relation) {
  if (!fromNodeId || !toNodeId || !relation) {
    return;
  }
  edges.push({
    edgeId: stableId("edge", `${fromNodeId}\n${relation}\n${toNodeId}`),
    fromNodeId,
    toNodeId,
    relation
  });
}

function buildGraphNodes(blueprintCandidate) {
  const nodes = [];
  const packIdentity = blueprintCandidate.packIdentity || {};

  nodes.push({
    nodeId: `blueprint:${packIdentity.blueprintId || "unknown"}`,
    nodeType: "pack_blueprint",
    label: packIdentity.packLabel || packIdentity.packId || "Pack Blueprint",
    attributes: {
      packId: packIdentity.packId || null,
      domainKey: packIdentity.domainKey || null,
      compilationStatus: blueprintCandidate.compilationGate?.status || null
    }
  });

  for (const family of blueprintCandidate.assetFamilies || []) {
    nodes.push({
      nodeId: `family:${family.familyId}`,
      nodeType: "asset_family",
      label: family.label || family.familyType,
      attributes: {
        familyType: family.familyType,
        targetPackAreas: cloneJson(family.targetPackAreas || []),
        candidateCount: Array.isArray(family.sourceCandidateChangeIds) ? family.sourceCandidateChangeIds.length : 0
      }
    });
  }

  for (const surface of blueprintCandidate.deliverySurfaces || []) {
    nodes.push({
      nodeId: `delivery:${surface.surfaceId}`,
      nodeType: "delivery_surface",
      label: surface.label || surface.mode,
      attributes: {
        mode: surface.mode,
        requiresBinding: surface.requiresBinding === true
      }
    });
  }

  for (const slot of blueprintCandidate.bindingSlots || []) {
    nodes.push({
      nodeId: `binding:${slot.slotId}`,
      nodeType: "binding_slot",
      label: slot.label || slot.bindingType,
      attributes: {
        bindingType: slot.bindingType,
        targetSystemRef: slot.targetSystemRef || null,
        status: slot.status || null,
        compatibleDeliveryModes: cloneJson(slot.compatibleDeliveryModes || [])
      }
    });
    if (slot.bindingContract) {
      nodes.push({
        nodeId: `binding_contract:${slot.slotId}`,
        nodeType: "binding_contract",
        label: `${slot.label || slot.bindingType} 合同`,
        attributes: {
          contractVersion: slot.bindingContract.contractVersion || null,
          registryVersion: slot.bindingContract.registryVersion || null,
          adapterCategory: slot.bindingContract.adapterCategory || null,
          connectivityMode: slot.bindingContract.connectivityMode || null
        }
      });
    }
    if (slot.targetSystemRef) {
      nodes.push({
        nodeId: `system:${slot.targetSystemRef}`,
        nodeType: "target_system",
        label: slot.targetSystemRef,
        attributes: {
          systemType: slot.targetSystemType || null,
          systemRole: slot.targetSystemRole || null
        }
      });
    }
  }

  for (const gate of blueprintCandidate.governanceGates || []) {
    nodes.push({
      nodeId: `gate:${gate.gateId}`,
      nodeType: "governance_gate",
      label: gate.label || gate.gateType,
      attributes: {
        gateType: gate.gateType,
        required: gate.required === true,
        status: gate.status || null
      }
    });
  }

  for (const ref of blueprintCandidate.candidateCollections?.candidateChangeRefs || []) {
    nodes.push({
      nodeId: `candidate_change:${ref.changeId}`,
      nodeType: "candidate_change",
      label: ref.candidateId || ref.changeId,
      attributes: {
        candidateId: ref.candidateId || null,
        targetPackArea: ref.targetPackArea || null,
        approvalStatus: ref.approvalStatus || null,
        evidenceResolution: ref.governanceResolution?.evidenceResolution || null,
        conflictResolution: ref.governanceResolution?.conflictResolution || null,
        requiresHumanDecision: ref.governanceResolution?.requiresHumanDecision === true,
        topAuthorityLevel: ref.governanceDecisionTrace?.topAuthorityLevel || null,
        semanticReview: buildSemanticReviewAttributes(ref.semanticAdvisory || null)
      }
    });
  }

  return dedupeNodes(nodes);
}

function buildGraphEdges(blueprintCandidate) {
  const edges = [];
  const rootNodeId = `blueprint:${blueprintCandidate.packIdentity?.blueprintId || "unknown"}`;

  for (const family of blueprintCandidate.assetFamilies || []) {
    const familyNodeId = `family:${family.familyId}`;
    pushEdge(edges, rootNodeId, familyNodeId, "contains_family");
    for (const changeId of family.sourceCandidateChangeIds || []) {
      pushEdge(edges, `candidate_change:${changeId}`, familyNodeId, "suggests_asset_family");
    }
    for (const gate of blueprintCandidate.governanceGates || []) {
      pushEdge(edges, familyNodeId, `gate:${gate.gateId}`, "protected_by");
    }
  }

  for (const surface of blueprintCandidate.deliverySurfaces || []) {
    const surfaceNodeId = `delivery:${surface.surfaceId}`;
    pushEdge(edges, rootNodeId, surfaceNodeId, "supports_delivery");
    if (surface.requiresBinding === true) {
      const compatibleSlots = (blueprintCandidate.bindingSlots || []).filter((slot) => {
        const compatibleModes = slot.compatibleDeliveryModes || slot.bindingContract?.compatibleDeliveryModes || [];
        return compatibleModes.includes(surface.mode);
      });
      if (compatibleSlots.length === 0) {
        pushEdge(edges, surfaceNodeId, "gate:gate_integration_binding_review", "awaiting_binding_slot");
      }
      for (const slot of compatibleSlots) {
        pushEdge(edges, surfaceNodeId, `binding:${slot.slotId}`, "requires_compatible_binding_slot");
      }
    }
  }

  for (const slot of blueprintCandidate.bindingSlots || []) {
    const slotNodeId = `binding:${slot.slotId}`;
    pushEdge(edges, rootNodeId, slotNodeId, "defines_binding_slot");
    if (slot.bindingContract) {
      pushEdge(edges, slotNodeId, `binding_contract:${slot.slotId}`, "constrained_by_contract");
    }
    if (slot.targetSystemRef) {
      pushEdge(edges, slotNodeId, `system:${slot.targetSystemRef}`, "targets_system");
    }
    pushEdge(edges, slotNodeId, "gate:gate_integration_binding_review", "reviewed_by");
  }

  for (const gate of blueprintCandidate.governanceGates || []) {
    pushEdge(edges, rootNodeId, `gate:${gate.gateId}`, "requires_gate");
  }

  for (const ref of blueprintCandidate.candidateCollections?.candidateChangeRefs || []) {
    const candidateNodeId = `candidate_change:${ref.changeId}`;
    const governanceResolution = ref.governanceResolution || {};
    if (["unresolved_gap", "partially_verified"].includes(governanceResolution.evidenceResolution)) {
      pushEdge(edges, candidateNodeId, "gate:gate_evidence_review", "awaits_governance_gate");
    }
    if (
      governanceResolution.conflictResolution === "boundary_conflict"
      || governanceResolution.conflictResolution === "confirmed_conflict"
      || governanceResolution.requiresHumanDecision === true
    ) {
      pushEdge(edges, candidateNodeId, "gate:gate_boundary_review", "awaits_governance_gate");
    }
  }

  return dedupeEdges(edges);
}

function buildGraphSummary(nodes = [], edges = [], blueprintCandidate = null) {
  const nodeTypeDistribution = {};
  const edgeRelationDistribution = {};

  for (const node of nodes) {
    nodeTypeDistribution[node.nodeType] = (nodeTypeDistribution[node.nodeType] || 0) + 1;
  }
  for (const edge of edges) {
    edgeRelationDistribution[edge.relation] = (edgeRelationDistribution[edge.relation] || 0) + 1;
  }

  const requiringBindingSurfaceCount = (blueprintCandidate?.deliverySurfaces || []).filter((item) => item.requiresBinding === true).length;
  const boundSurfaceCount = unique(edges.filter((edge) => edge.relation === "requires_compatible_binding_slot").map((edge) => edge.fromNodeId)).length;

  return {
    nodeCount: nodes.length,
    edgeCount: edges.length,
    nodeTypeDistribution,
    edgeRelationDistribution,
    sourceBlueprintCompilationStatus: blueprintCandidate?.compilationGate?.status || null,
    sourceBlueprintCompilationReady: blueprintCandidate?.compilationGate?.status === "ready_for_blueprint_compilation",
    sourceBlueprintNextStage: blueprintCandidate?.compilationGate?.sourcePatchNextStage || "dpa_blueprint_review",
    sourceBlueprintProceedCondition: blueprintCandidate?.compilationGate?.sourcePatchProceedCondition
      || "必须先让 Blueprint 编译门重新通过，才能继续进入 Bundle 组装。",
    targetSystemCount: (nodeTypeDistribution.target_system || 0),
    bindingContractCount: (nodeTypeDistribution.binding_contract || 0),
    requiringBindingSurfaceCount,
    boundSurfaceCount,
    unmatchedBindingSurfaceCount: Math.max(requiringBindingSurfaceCount - boundSurfaceCount, 0),
    runtimeTouched: false
  };
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_pack_asset_graph_candidate_only",
    canPublish: false,
    canCompileRuntime: false,
    canAffectPack: false,
    requiresHumanApproval: true,
    runtimeTouched: false,
    forbiddenActions: [
      "不得执行资产图里的任何绑定位。",
      "不得触发任何外部 CLI、skill、agent harness 或 external API。",
      "不得将资产图自动落为正式 Pack。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      graphBoundary: "本轮 Asset Graph 只表达建包期结构关系，不是运行图。",
      integrationBoundary: "所有 target system 只做静态图建模，不做真实接线或调用。",
      publishBoundary: "资产图默认只能进入人工审查。"
    }
  };
}

function buildDiagnostics(blueprintCandidate, graphSummary, sourceMode) {
  return {
    sourceMode,
    sourceBlueprintSchemaVersion: blueprintCandidate?.schemaVersion || null,
    sourceBlueprintId: blueprintCandidate?.packIdentity?.blueprintId || null,
    sourceBlueprintCompilationStatus: blueprintCandidate?.compilationGate?.status || null,
    graphSummary: cloneJson(graphSummary),
    blueprintCompilationStatus: blueprintCandidate?.compilationGate?.status || null,
    usesLlmDecision: false,
    runtimeTouched: false
  };
}

function buildPackAssetGraphCandidate({
  blueprintCandidate,
  generatedAt = new Date().toISOString(),
  outputDir = null,
  sourceMode = "blueprint_candidate"
}) {
  assertBlueprintCandidateContract(blueprintCandidate);

  const nodes = buildGraphNodes(blueprintCandidate);
  const edges = buildGraphEdges(blueprintCandidate);
  const graphSummary = buildGraphSummary(nodes, edges, blueprintCandidate);
  const diagnostics = buildDiagnostics(blueprintCandidate, graphSummary, sourceMode);

  const assetGraphCandidate = {
    schemaVersion: "dpa_pack_asset_graph_candidate_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourceMode,
    blueprintRef: {
      blueprintId: blueprintCandidate.packIdentity?.blueprintId || null,
      packId: blueprintCandidate.packIdentity?.packId || null,
      domainKey: blueprintCandidate.packIdentity?.domainKey || null
    },
    graph: {
      nodes,
      edges
    },
    graphSummary,
    trustSnapshot: buildAssetGraphTrustSnapshot({
      graphSummary,
      blueprintCompilationGate: blueprintCandidate?.compilationGate || null
    }),
    safetyBoundary: buildSafetyBoundary(),
    diagnostics
  };

  if (outputDir) {
    writeJsonFile(
      path.join(path.resolve(outputDir), "dpa-pack-asset-graph-candidate.json"),
      assetGraphCandidate
    );
  }

  return {
    assetGraphCandidate,
    graphSummary,
    nodes,
    edges,
    diagnostics
  };
}

module.exports = {
  buildPackAssetGraphCandidate
};
