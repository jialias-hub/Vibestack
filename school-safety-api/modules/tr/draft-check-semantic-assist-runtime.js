"use strict";

const { normalizeProfile } = require("./draft-check-semantic-assist");

function getDraftSectionText(section) {
  if (typeof section === "string") {
    return section;
  }

  if (section && typeof section === "object") {
    return typeof section.content === "string" ? section.content : "";
  }

  return "";
}

function buildDraftText(submittedDraft = {}) {
  return [
    submittedDraft.title || "",
    submittedDraft.body || "",
    ...(submittedDraft.sections || []).map((section) => getDraftSectionText(section))
  ].join("\n");
}

function normalizeCandidate(candidate = {}, fallbackPointId = null) {
  const confidence = Number(candidate.confidence);
  return {
    candidatePointId: candidate.candidatePointId || fallbackPointId || null,
    semanticDecision: candidate.semanticDecision || "no_match",
    confidence: Number.isFinite(confidence) ? confidence : 0,
    matchedAtoms: Array.isArray(candidate.matchedAtoms) ? candidate.matchedAtoms.filter(Boolean) : [],
    evidenceSpan: typeof candidate.evidenceSpan === "string" ? candidate.evidenceSpan : "",
    riskFlags: Array.isArray(candidate.riskFlags) ? candidate.riskFlags.filter(Boolean) : []
  };
}

function normalizeSemanticAssistOutput(modelOutput, pointConfigs = []) {
  const candidates = Array.isArray(modelOutput?.candidates) ? modelOutput.candidates : [];
  const fallbackPointIds = new Set(pointConfigs.map((item) => item.requiredPointId));
  const lookup = {};

  for (const item of candidates) {
    const pointId = item?.candidatePointId || null;
    if (!pointId || !fallbackPointIds.has(pointId)) {
      continue;
    }
    lookup[pointId] = normalizeCandidate(item, pointId);
  }

  return lookup;
}

function createSemanticAssistRunner(lookup = {}) {
  return (assistRequest) => {
    const pointId = assistRequest?.requiredPointId || null;
    return pointId ? lookup[pointId] || null : null;
  };
}

function buildSemanticAssistPayload({ request, handoffRecord, pointConfigs }) {
  const handoff = handoffRecord?.handoff || {};
  const packRuntime = handoff?.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime || {};
  const submittedDraft = request?.submitted_draft || {};

  return {
    request_meta: {
      requestId: handoff?.request_meta?.requestId || request?.request_meta?.requestId || null,
      sessionId: handoff?.request_meta?.sessionId || request?.request_meta?.sessionId || null,
      traceId: handoff?.request_meta?.traceId || request?.request_meta?.traceId || null,
      draftId: request?.request_meta?.draftId || null,
      scenario: handoff?.request_meta?.scenario || null,
      packKind: packRuntime?.packKind || null
    },
    output_contract: {
      candidateFields: [
        "candidatePointId",
        "semanticDecision",
        "confidence",
        "matchedAtoms",
        "evidenceSpan",
        "riskFlags"
      ],
      semanticDecisions: ["match", "uncertain", "no_match"],
      noPassFail: true
    },
    submitted_draft: {
      title: submittedDraft.title || "",
      body: submittedDraft.body || "",
      sections: Array.isArray(submittedDraft.sections)
        ? submittedDraft.sections.map((section) => getDraftSectionText(section)).filter(Boolean).slice(0, 6)
        : []
    },
    draft_text: buildDraftText(submittedDraft),
    point_requests: pointConfigs.map((item) => ({
      requiredPointId: item.requiredPointId,
      semanticAtoms: Array.isArray(item.semanticAtoms) ? item.semanticAtoms : [],
      confidenceThreshold: item.confidenceThreshold,
      pointInstruction: handoff.locked_core?.requiredPoints?.find((point) => point.pointId === item.requiredPointId)?.instruction || ""
    }))
  };
}

async function prefetchSemanticAssistRuntime({
  request,
  handoffRecord,
  llmNodeRouter,
  semanticAssistProfile,
  experimentOverride = null
} = {}) {
  const normalizedProfile = normalizeProfile(semanticAssistProfile);
  const requiredPointIds = new Set(
    (handoffRecord?.handoff?.locked_core?.requiredPoints || []).map((item) => item.pointId).filter(Boolean)
  );
  const pointConfigs = normalizedProfile.pointConfigs.filter((item) => item.assistEnabled !== false && requiredPointIds.has(item.requiredPointId));

  if (pointConfigs.length === 0) {
    return {
      status: "skipped",
      reason: "no_whitelisted_points",
      lookup: {},
      runner: null,
      routeMeta: null,
      modelOutput: null
    };
  }

  if (typeof llmNodeRouter?.runNodeDetailed !== "function") {
    return {
      status: "degraded",
      reason: "router_unavailable",
      lookup: {},
      runner: null,
      routeMeta: null,
      modelOutput: null
    };
  }

  const payload = buildSemanticAssistPayload({ request, handoffRecord, pointConfigs });

  try {
    const routeResult = await llmNodeRouter.runNodeDetailed({
      nodeId: "tr.semantic_assist",
      payload,
      experimentOverride
    });
    const lookup = normalizeSemanticAssistOutput(routeResult?.modelOutput, pointConfigs);

    return {
      status: routeResult?.modelOutput ? "ready" : "degraded",
      reason: routeResult?.modelOutput ? null : "empty_model_output",
      lookup,
      runner: createSemanticAssistRunner(lookup),
      routeMeta: routeResult?.routeMeta || null,
      modelOutput: routeResult?.modelOutput || null
    };
  } catch (error) {
    return {
      status: "degraded",
      reason: "runtime_error",
      lookup: {},
      runner: null,
      routeMeta: null,
      modelOutput: null,
      error: error?.message || String(error)
    };
  }
}

module.exports = {
  buildDraftText,
  createSemanticAssistRunner,
  normalizeSemanticAssistOutput,
  prefetchSemanticAssistRuntime
};
