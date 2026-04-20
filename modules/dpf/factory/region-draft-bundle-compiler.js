const fs = require("node:fs");
const path = require("node:path");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeLayer(layer) {
  return layer || "unknown";
}

function toBundleId(candidateId) {
  return `draft_bundle_${String(candidateId || "unknown")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase()}`;
}

function collectAssetDraftMap(assetDraftOutput) {
  const entries = [
    ...ensureArray(assetDraftOutput && assetDraftOutput.provinceDrafts),
    ...ensureArray(assetDraftOutput && assetDraftOutput.cityDrafts),
    ...ensureArray(assetDraftOutput && assetDraftOutput.districtDrafts)
  ];
  return new Map(entries.map((entry) => [entry.candidateId, entry]));
}

function collectFactDraftMap(factDraftOutput) {
  const entries = [
    ...ensureArray(factDraftOutput && factDraftOutput.provinceFactDrafts),
    ...ensureArray(factDraftOutput && factDraftOutput.cityFactDrafts),
    ...ensureArray(factDraftOutput && factDraftOutput.districtFactDrafts)
  ];
  return new Map(entries.map((entry) => [entry.candidateId, entry]));
}

function collectAcceptanceMap(acceptanceAssistOutput) {
  return new Map(
    ensureArray(acceptanceAssistOutput && acceptanceAssistOutput.candidateAssessments).map((entry) => [
      entry.candidateId,
      entry
    ])
  );
}

function collectCandidateIds(assetMap, factMap, acceptanceMap) {
  return [...new Set([...assetMap.keys(), ...factMap.keys(), ...acceptanceMap.keys()])];
}

function buildRegionIdentity(assetDraft, factDraft, acceptanceAssist) {
  const factScope = factDraft && factDraft.factBundleDraft ? factDraft.factBundleDraft.scope || {} : {};
  return {
    canonicalRegionKey:
      (acceptanceAssist && acceptanceAssist.canonicalRegionKey) ||
      (assetDraft && assetDraft.canonicalRegionKey) ||
      factScope.canonicalRegionKey ||
      null,
    regionId:
      (acceptanceAssist && acceptanceAssist.regionId) ||
      (assetDraft && assetDraft.regionId) ||
      factScope.regionId ||
      null,
    displaySlug: (acceptanceAssist && acceptanceAssist.displaySlug) || null,
    packId: (acceptanceAssist && acceptanceAssist.packId) || (assetDraft && assetDraft.packId) || null,
    parentRef: (acceptanceAssist && acceptanceAssist.parentRef) || (assetDraft && assetDraft.parentRef) || null,
    provinceName: factScope.provinceName || null,
    cityName: factScope.cityName || null,
    districtName: factScope.districtName || null
  };
}

function resolveSectionStatuses(assetDraft, factDraft, acceptanceAssist) {
  return {
    assetDraft: assetDraft ? assetDraft.draftStatus || "unknown" : "missing",
    factDraft:
      factDraft && factDraft.factBundleDraft
        ? factDraft.factBundleDraft.draftStatus || "unknown"
        : "missing",
    acceptanceAssist:
      acceptanceAssist && acceptanceAssist.recommendation
        ? acceptanceAssist.recommendation.suggestion || "unknown"
        : "missing"
  };
}

function ensureRecommendation(acceptanceAssist) {
  return acceptanceAssist && acceptanceAssist.recommendation ? acceptanceAssist.recommendation : {};
}

function buildManualBackfillFocus(sectionStatuses, recommendation) {
  const blockers = ensureArray(recommendation && recommendation.blockers);
  const warnings = ensureArray(recommendation && recommendation.warnings);
  const focus = [];

  if (blockers.includes("missing_region_identity_binding")) {
    focus.push("bind_canonical_region_identity");
  }
  if (blockers.includes("missing_parent_ref")) {
    focus.push("backfill_parent_ref");
  }
  if (warnings.includes("missing_first_district_hint")) {
    focus.push("backfill_first_district_hint");
  }
  if (sectionStatuses.assetDraft === "pending_manual_review") {
    focus.push("finish_asset_manual_review");
  }
  if (sectionStatuses.factDraft === "draft_needs_manual_review") {
    focus.push("finish_fact_manual_review");
  }

  return [...new Set(focus)];
}

function resolveTracewatchReadiness(sectionStatuses, missingSections, recommendation, policy) {
  const sectionPolicy = (policy && policy.sectionPolicy) || {};
  const assetReady = ensureArray(sectionPolicy.assetReadyStatuses).includes(sectionStatuses.assetDraft);
  const factReady = ensureArray(sectionPolicy.factReadyStatuses).includes(sectionStatuses.factDraft);
  const blockers = ensureArray(recommendation && recommendation.blockers);
  const warnings = ensureArray(recommendation && recommendation.warnings);
  const manualBackfillFocus = buildManualBackfillFocus(sectionStatuses, recommendation);
  const draftsReady = missingSections.length === 0 && assetReady && factReady;
  const acceptanceReady = ensureArray(sectionPolicy.acceptanceReadySuggestions).includes(
    sectionStatuses.acceptanceAssist
  );
  const manualReviewNeeded =
    sectionStatuses.assetDraft === "pending_manual_review" ||
    sectionStatuses.factDraft === "draft_needs_manual_review";

  if (draftsReady && blockers.length === 0 && warnings.length === 0) {
    return {
      status: "ready_for_tracewatch_candidate_review",
      mode: acceptanceReady ? "acceptance_ready" : "post_bundle_promoted",
      blockers,
      warnings,
      manualBackfillFocus,
      recommendedNextAction: "handoff_to_tracewatch_candidate_bundle"
    };
  }

  if (blockers.includes("missing_region_identity_binding")) {
    return {
      status: "continue_freeze_and_backfill",
      mode: "identity_binding_backfill",
      blockers,
      warnings,
      manualBackfillFocus,
      recommendedNextAction: "continue_freeze_and_bind_identity"
    };
  }

  if (manualReviewNeeded) {
    return {
      status: "continue_freeze_and_backfill",
      mode: "manual_draft_review",
      blockers,
      warnings,
      manualBackfillFocus,
      recommendedNextAction: "continue_draft_collection_and_manual_review"
    };
  }

  if (blockers.includes("missing_parent_ref") || warnings.includes("missing_first_district_hint")) {
    return {
      status: "continue_freeze_and_backfill",
      mode: "metadata_structure_backfill",
      blockers,
      warnings,
      manualBackfillFocus,
      recommendedNextAction: "continue_freeze_and_backfill"
    };
  }

  return {
    status: "continue_freeze_and_backfill",
    mode: "general_followup",
    blockers,
    warnings,
    manualBackfillFocus,
    recommendedNextAction: "continue_freeze_and_iterate"
  };
}

function pickNextAction(sectionStatuses, missingSections, policy, tracewatchReadiness) {
  const actionPolicy = (policy && policy.actionPolicy) || {};
  if (tracewatchReadiness && tracewatchReadiness.status === "ready_for_tracewatch_candidate_review") {
    return actionPolicy.readyAction || "handoff_to_tracewatch_candidate_bundle";
  }
  if (missingSections.length > 0) {
    return actionPolicy.missingSectionAction || "backfill_missing_sections";
  }
  if (
    sectionStatuses.assetDraft === "pending_manual_review" ||
    sectionStatuses.factDraft === "draft_needs_manual_review"
  ) {
    return actionPolicy.pendingDraftAction || "continue_draft_collection_and_manual_review";
  }
  if (tracewatchReadiness && tracewatchReadiness.recommendedNextAction) {
    return tracewatchReadiness.recommendedNextAction;
  }
  return actionPolicy.freezeAction || "continue_freeze_and_iterate";
}

function buildBundleEntry(candidateId, assetDraft, factDraft, acceptanceAssist, contract) {
  const sectionPolicy = (contract && contract.sectionPolicy) || {};
  const requiredSections = ensureArray(sectionPolicy.requiredSections);
  const sectionStatuses = resolveSectionStatuses(assetDraft, factDraft, acceptanceAssist);
  const layer = normalizeLayer(
    (acceptanceAssist && acceptanceAssist.layer) ||
      (assetDraft && assetDraft.layer) ||
      (factDraft && factDraft.layer)
  );
  const missingSections = requiredSections.filter((section) => {
    if (section === "assetDraft") {
      return !assetDraft;
    }
    if (section === "factDraft") {
      return !factDraft;
    }
    if (section === "acceptanceAssist") {
      return !acceptanceAssist;
    }
    return true;
  });

  const recommendation = ensureRecommendation(acceptanceAssist);
  const tracewatchReadiness = resolveTracewatchReadiness(
    sectionStatuses,
    missingSections,
    recommendation,
    contract
  );
  const isReadyForHandoff = tracewatchReadiness.status === "ready_for_tracewatch_candidate_review";

  return {
    bundleId: toBundleId(candidateId),
    candidateId,
    layer,
    regionIdentity: buildRegionIdentity(assetDraft, factDraft, acceptanceAssist),
    sectionStatuses,
    missingSections,
    tracewatchReadiness,
    handoffStatus: isReadyForHandoff
      ? "candidate_bundle_ready_for_handoff"
      : "candidate_bundle_needs_followup",
    nextAction: pickNextAction(sectionStatuses, missingSections, contract, tracewatchReadiness),
    boundary: clone(contract.boundary || {}),
    sections: {
      assetDraft: assetDraft
        ? {
            draftStatus: assetDraft.draftStatus,
            ruleDraft: clone(assetDraft.ruleDraft),
            templateDraft: clone(assetDraft.templateDraft),
            pendingReason: assetDraft.pendingReason || null
          }
        : null,
      factDraft: factDraft
        ? {
            draftStatus: factDraft.factBundleDraft ? factDraft.factBundleDraft.draftStatus : null,
            sourceHintsDraft: clone(factDraft.sourceHintsDraft || []),
            factBundleDraft: clone(factDraft.factBundleDraft || null)
          }
        : null,
      acceptanceAssist: acceptanceAssist
        ? {
            recommendation: clone(recommendation || null),
            checklistByPackKind: clone(acceptanceAssist.checklistByPackKind || {}),
            regressionDrafts: clone(acceptanceAssist.regressionDrafts || [])
          }
        : null
    }
  };
}

function compileRegionDraftBundles(input) {
  const assetDraftOutput = input.assetDraftOutput;
  const factDraftOutput = input.factDraftOutput;
  const acceptanceAssistOutput = input.acceptanceAssistOutput;
  const contract = input.contract;

  const assetMap = collectAssetDraftMap(assetDraftOutput);
  const factMap = collectFactDraftMap(factDraftOutput);
  const acceptanceMap = collectAcceptanceMap(acceptanceAssistOutput);
  const candidateIds = collectCandidateIds(assetMap, factMap, acceptanceMap);
  const regionDraftBundles = candidateIds
    .map((candidateId) =>
      buildBundleEntry(candidateId, assetMap.get(candidateId), factMap.get(candidateId), acceptanceMap.get(candidateId), contract)
    )
    .sort((left, right) => left.candidateId.localeCompare(right.candidateId, "zh-CN"));

  const summary = {
    regionBundleCount: regionDraftBundles.length,
    provinceBundleCount: regionDraftBundles.filter((item) => item.layer === "province").length,
    cityBundleCount: regionDraftBundles.filter((item) => item.layer === "city").length,
    districtBundleCount: regionDraftBundles.filter((item) => item.layer === "district").length,
    readyForHandoffCount: regionDraftBundles.filter(
      (item) => item.handoffStatus === "candidate_bundle_ready_for_handoff"
    ).length,
    needsFollowupCount: regionDraftBundles.filter(
      (item) => item.handoffStatus === "candidate_bundle_needs_followup"
    ).length,
    postBundlePromotedCount: regionDraftBundles.filter(
      (item) => item.tracewatchReadiness && item.tracewatchReadiness.mode === "post_bundle_promoted"
    ).length,
    missingSectionBundleCount: regionDraftBundles.filter((item) => item.missingSections.length > 0).length
  };

  return {
    schemaVersion: "school_safety_region_draft_bundle_output_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      assetDraftSchemaVersion: assetDraftOutput && assetDraftOutput.schemaVersion,
      factDraftSchemaVersion: factDraftOutput && factDraftOutput.schemaVersion,
      acceptanceAssistSchemaVersion: acceptanceAssistOutput && acceptanceAssistOutput.schemaVersion,
      contractSchemaVersion: contract && contract.schemaVersion
    },
    hardRules: [
      ...new Set([
        ...ensureArray(assetDraftOutput && assetDraftOutput.hardRules),
        ...ensureArray(factDraftOutput && factDraftOutput.hardRules),
        ...ensureArray(acceptanceAssistOutput && acceptanceAssistOutput.hardRules),
        ...ensureArray(contract && contract.hardRules)
      ])
    ],
    summary,
    regionDraftBundles
  };
}

function writeRegionDraftBundles(outputPath, input) {
  const compiled = compileRegionDraftBundles(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeRegionDraftBundlesFromFiles(options) {
  return writeRegionDraftBundles(options.outputPath, {
    assetDraftOutput: readJson(options.assetDraftPath),
    factDraftOutput: readJson(options.factDraftPath),
    acceptanceAssistOutput: readJson(options.acceptanceAssistPath),
    contract: readJson(options.contractPath)
  });
}

module.exports = {
  compileRegionDraftBundles,
  writeRegionDraftBundles,
  writeRegionDraftBundlesFromFiles
};
