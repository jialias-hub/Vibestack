"use strict";

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function list(value) {
  if (Array.isArray(value)) {
    return value.filter(Boolean);
  }
  return value ? [value] : [];
}

function supports(values = [], expected) {
  if (!expected) {
    return true;
  }
  const candidates = list(values);
  return candidates.includes("all") || candidates.includes(expected);
}

function overlaps(values = [], expectedValues = []) {
  const candidates = list(values);
  const expected = list(expectedValues);
  if (candidates.includes("all") || expected.length === 0) {
    return true;
  }
  return expected.some((item) => candidates.includes(item));
}

function buildRejection(bundle, reason) {
  return {
    bundleId: bundle.bundleId || null,
    themeCode: bundle.themeCode || null,
    runtimeThemeId: bundle.runtimeThemeId || null,
    reason
  };
}

function resolveLocalitySupportValues(bundle = {}, compiledLayers = {}) {
  const overlays = compiledLayers.localityOverlayIndex?.byBundleId?.[bundle.bundleId] || [];
  return list(bundle.localityRoleRefs).concat(
    overlays.flatMap((overlay) => list(overlay.localityRoles))
  );
}

function selectSceneBundleCandidate(input = {}, compiledLayers = {}, options = {}) {
  const simulationMode = options.simulationMode === true || options.mode === "simulation_only";
  const candidateSelectionMode = compiledLayers.candidateSelectionMode || "disabled";
  const gate = compiledLayers.candidateRuntimeGate || {};
  const base = {
    enabled: false,
    simulationOnly: true,
    selectedBundle: null,
    matchedCandidates: [],
    rejectedCandidates: [],
    pendingReason: null,
    guardrailHits: [],
    evidenceRefs: []
  };

  if (!simulationMode) {
    return {
      ...base,
      pendingReason: "candidate_selector_disabled",
      guardrailHits: ["simulation_mode_required"]
    };
  }

  if (gate.requestTimeSelectionEnabled !== false || candidateSelectionMode !== "disabled") {
    return {
      ...base,
      pendingReason: "candidate_runtime_gate_not_locked",
      guardrailHits: ["request_time_selection_must_remain_disabled"]
    };
  }

  const pendingThemeCodes = new Set(compiledLayers.pendingThemeCodes || []);
  if (pendingThemeCodes.has(input.themeCode)) {
    return {
      ...base,
      pendingReason: `theme_${input.themeCode}_pending`,
      guardrailHits: ["pending_theme_not_selectable"]
    };
  }

  const candidates = list(compiledLayers.candidateBundles);
  const rejectedCandidates = [];
  const matchedCandidates = [];

  for (const bundle of candidates) {
    if (bundle.themeCode !== input.themeCode) {
      rejectedCandidates.push(buildRejection(bundle, "theme_code_mismatch"));
      continue;
    }
    if (bundle.runtimeThemeId !== input.runtimeThemeId) {
      rejectedCandidates.push(buildRejection(bundle, "runtime_theme_id_mismatch"));
      continue;
    }
    if (!supports(bundle.packKinds, input.packKind)) {
      rejectedCandidates.push(buildRejection(bundle, "pack_kind_mismatch"));
      continue;
    }
    if (!supports(bundle.deliveryModes, input.deliveryMode)) {
      rejectedCandidates.push(buildRejection(bundle, "delivery_mode_mismatch"));
      continue;
    }
    if (!supports(bundle.gradeBands, input.gradeBand)) {
      rejectedCandidates.push(buildRejection(bundle, "grade_band_mismatch"));
      continue;
    }
    if (!supports(bundle.dateRoles, input.dateRole)) {
      rejectedCandidates.push(buildRejection(bundle, "date_role_mismatch"));
      continue;
    }
    if (!supports(bundle.weatherRoles, input.weatherRole)) {
      rejectedCandidates.push(buildRejection(bundle, "weather_role_mismatch"));
      continue;
    }
    if (!overlaps(resolveLocalitySupportValues(bundle, compiledLayers), input.localityRoles)) {
      rejectedCandidates.push(buildRejection(bundle, "locality_role_mismatch"));
      continue;
    }
    matchedCandidates.push(clone(bundle));
  }

  matchedCandidates.sort((left, right) => Number(right.priority || 0) - Number(left.priority || 0));
  const selectedBundle = matchedCandidates[0] || null;
  const evidenceRefs = selectedBundle
    ? list(compiledLayers.evidenceIndex?.byBundleId?.[selectedBundle.bundleId]).map((entry) => entry.evidenceId)
    : [];

  return {
    ...base,
    selectedBundle,
    matchedCandidates,
    rejectedCandidates,
    pendingReason: selectedBundle ? null : "no_candidate_matched",
    guardrailHits: selectedBundle ? ["simulation_only_no_runtime_effect"] : ["no_runtime_fallback_allowed"],
    evidenceRefs
  };
}

module.exports = {
  selectSceneBundleCandidate
};
