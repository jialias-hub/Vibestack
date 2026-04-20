"use strict";

const { getActivePackProfile } = require("./pack-execution-context");

const CONFLICT_RISK_FLAGS = new Set([
  "prohibited_claim_conflict",
  "theme_conflict",
  "fact_conflict",
  "unsafe_action",
  "quality_gate_conflict"
]);

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeProfile(profile) {
  const resolvedProfile = profile || getActivePackProfile()?.draftCheckSemanticAssist || {};
  const pointConfigs = Array.isArray(resolvedProfile.pointConfigs)
    ? resolvedProfile.pointConfigs
    : [];

  return {
    schemaVersion: resolvedProfile.schemaVersion || null,
    pointConfigs
  };
}

function getPointConfig(profile, requiredPointId) {
  return normalizeProfile(profile).pointConfigs.find((item) => item.requiredPointId === requiredPointId) || null;
}

function normalizeCandidate(candidate, requiredPointId) {
  const safeCandidate = candidate && typeof candidate === "object" ? candidate : {};
  const confidence = Number(safeCandidate.confidence);

  return {
    candidatePointId: safeCandidate.candidatePointId || null,
    semanticDecision: safeCandidate.semanticDecision || "no_match",
    confidence: Number.isFinite(confidence) ? confidence : 0,
    matchedAtoms: ensureArray(safeCandidate.matchedAtoms).filter(Boolean),
    evidenceSpan: typeof safeCandidate.evidenceSpan === "string" ? safeCandidate.evidenceSpan : "",
    riskFlags: ensureArray(safeCandidate.riskFlags).filter(Boolean),
    requiredPointId
  };
}

function buildRepairHint({ point, config, missingAtoms }) {
  const atomHint = missingAtoms.length > 0
    ? `当前还缺语义原子：${missingAtoms.join("、")}。`
    : "";
  const pointHint = point?.instruction || point?.pointKey || point?.pointId;

  return `请用自然短句补清 ${point.pointId} 对应边界：${pointHint}。${atomHint}不得新增未绑定事实，也不得触碰禁止表达。`;
}

function buildRequest({ point, text, handoff, config }) {
  const packRuntime = handoff?.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime || null;

  return {
    requiredPointId: point.pointId,
    pointInstruction: point.instruction || "",
    semanticAtoms: ensureArray(config.semanticAtoms),
    confidenceThreshold: config.confidenceThreshold,
    text,
    context: {
      scenario: handoff?.request_meta?.scenario || null,
      packKind: packRuntime?.packKind || null,
      packFamily: packRuntime?.packFamily || null
    }
  };
}

function hasConflictRisk(riskFlags) {
  return ensureArray(riskFlags).some((flag) => CONFLICT_RISK_FLAGS.has(flag) || String(flag).endsWith("_conflict"));
}

function evaluateSemanticAssistForPoint({
  point,
  text,
  handoff,
  semanticAssistProfile,
  semanticAssistRunner
}) {
  const requiredPointId = point?.pointId || null;
  const config = getPointConfig(semanticAssistProfile, requiredPointId);

  if (!config) {
    return {
      requiredPointId,
      invoked: false,
      skipReason: "not_whitelisted",
      semanticOutcome: "semantic_no_match"
    };
  }

  if (config.assistEnabled === false) {
    return {
      requiredPointId,
      invoked: false,
      skipReason: "assist_disabled",
      semanticOutcome: "semantic_no_match"
    };
  }

  if (typeof semanticAssistRunner !== "function") {
    return {
      requiredPointId,
      invoked: false,
      skipReason: "runner_unavailable",
      semanticOutcome: "semantic_no_match",
      confidenceThreshold: config.confidenceThreshold,
      semanticAtoms: ensureArray(config.semanticAtoms)
    };
  }

  const assistRequest = buildRequest({ point, text, handoff, config });
  const rawCandidate = semanticAssistRunner(assistRequest);
  const candidate = normalizeCandidate(rawCandidate, requiredPointId);
  const semanticAtoms = ensureArray(config.semanticAtoms);
  const matchedAtoms = new Set(candidate.matchedAtoms);
  const missingAtoms = semanticAtoms.filter((atom) => !matchedAtoms.has(atom));
  const confidenceThreshold = Number.isFinite(config.confidenceThreshold)
    ? config.confidenceThreshold
    : 0.85;
  const candidateMatchesPoint = candidate.candidatePointId === requiredPointId;
  const decisionMatches = candidate.semanticDecision === "match";
  const conflictRisk = hasConflictRisk(candidate.riskFlags);
  const hasAnySemanticEvidence = candidate.matchedAtoms.length > 0 || candidate.evidenceSpan.length > 0;

  const baseDecision = {
    ...candidate,
    invoked: true,
    skipReason: null,
    confidenceThreshold,
    semanticAtoms,
    missingAtoms,
    assistRequest: {
      requiredPointId: assistRequest.requiredPointId,
      semanticAtoms: assistRequest.semanticAtoms,
      confidenceThreshold: assistRequest.confidenceThreshold,
      context: assistRequest.context
    }
  };

  if (
    candidateMatchesPoint
    && decisionMatches
    && candidate.confidence >= confidenceThreshold
    && missingAtoms.length === 0
    && !conflictRisk
  ) {
    return {
      ...baseDecision,
      semanticOutcome: "semantic_assisted_pass"
    };
  }

  if (candidateMatchesPoint && decisionMatches && hasAnySemanticEvidence && !conflictRisk) {
    return {
      ...baseDecision,
      semanticOutcome: "semantic_uncertain_repair_hint",
      repairHint: buildRepairHint({ point, config, missingAtoms })
    };
  }

  return {
    ...baseDecision,
    semanticOutcome: "semantic_no_match",
    repairHint: conflictRisk ? buildRepairHint({ point, config, missingAtoms }) : null
  };
}

module.exports = {
  evaluateSemanticAssistForPoint,
  normalizeProfile
};
