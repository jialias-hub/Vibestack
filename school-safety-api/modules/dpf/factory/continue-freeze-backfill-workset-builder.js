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

function toNumber(value) {
  return Number.isFinite(value) ? value : 0;
}

function compareByDemand(left, right) {
  const demandDiff = toNumber(right.demandScore) - toNumber(left.demandScore);
  if (demandDiff !== 0) {
    return demandDiff;
  }

  return String(left.candidateId).localeCompare(String(right.candidateId), "zh-CN");
}

function buildFocus(entry) {
  const blockers = ensureArray(entry.blockers);
  const warnings = ensureArray(entry.warnings);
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

  if (entry.sectionStatuses && entry.sectionStatuses.assetDraft === "pending_manual_review") {
    focus.push("finish_asset_manual_review");
  }

  if (entry.sectionStatuses && entry.sectionStatuses.factDraft === "draft_needs_manual_review") {
    focus.push("finish_fact_manual_review");
  }

  if (focus.length === 0 && entry.tracewatchReadiness && ensureArray(entry.tracewatchReadiness.blockers).length === 0) {
    focus.push("promote_to_tracewatch_candidate_review");
  }

  return [...new Set(focus)];
}

function classifyBackfillEntry(entry) {
  const readiness = entry.tracewatchReadiness || {};
  const blockers = ensureArray(readiness.blockers || entry.blockers);
  const warnings = ensureArray(readiness.warnings || entry.warnings);
  const draftsReady =
    entry.sectionStatuses &&
    entry.sectionStatuses.assetDraft === "draft_ready" &&
    entry.sectionStatuses.factDraft === "draft_ready_for_collection";
  const manualReviewNeeded =
    entry.sectionStatuses &&
    (entry.sectionStatuses.assetDraft === "pending_manual_review" ||
      entry.sectionStatuses.factDraft === "draft_needs_manual_review");

  let category = "general_followup";
  let recommendedNextAction = "continue_freeze_and_backfill";

  if (readiness.status === "ready_for_tracewatch_candidate_review") {
    category = readiness.mode === "post_bundle_promoted" ? "post_bundle_promotable" : "already_ready";
    recommendedNextAction = "open_tracewatch_freeze_review";
  } else if (blockers.includes("missing_region_identity_binding")) {
    category = "identity_binding_backfill";
  } else if (manualReviewNeeded) {
    category = "manual_draft_review";
  } else if (blockers.includes("missing_parent_ref") || warnings.includes("missing_first_district_hint")) {
    category = "metadata_structure_backfill";
  } else if (draftsReady && blockers.length === 0 && warnings.length === 0) {
    category = "post_bundle_promotable";
    recommendedNextAction = "open_tracewatch_freeze_review";
  }

  return {
    candidateId: entry.candidateId,
    layer: entry.layer,
    category,
    demandScore: toNumber(entry.demandScore),
    handoffStatus: entry.handoffStatus || null,
    recommendationSuggestion: entry.recommendationSuggestion || null,
    readinessStatus: readiness.status || null,
    readinessMode: readiness.mode || null,
    blockers,
    warnings,
    focus: buildFocus(entry),
    recommendedNextAction,
    regionIdentity: clone(entry.regionIdentity || {})
  };
}

function compileContinueFreezeBackfillWorkset(input) {
  const nextBatchOutput = input.nextBatchDraftBundles || {};
  const entries = ensureArray(nextBatchOutput.nextBatchDraftBundles);
  const classified = entries
    .map((entry) => classifyBackfillEntry(entry))
    .sort(compareByDemand);

  const promotable = classified.filter((entry) => entry.category === "post_bundle_promotable");
  const alreadyReady = classified.filter((entry) => entry.category === "already_ready");
  const identityBinding = classified.filter((entry) => entry.category === "identity_binding_backfill");
  const manualDraftReview = classified.filter((entry) => entry.category === "manual_draft_review");
  const metadataStructure = classified.filter((entry) => entry.category === "metadata_structure_backfill");
  const generalFollowup = classified.filter((entry) => entry.category === "general_followup");

  return {
    schemaVersion: "school_safety_continue_freeze_backfill_workset_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      nextBatchSchemaVersion: nextBatchOutput.schemaVersion || null
    },
    hardRules: [
      ...new Set([
        ...ensureArray(nextBatchOutput.hardRules),
        "continue-freeze 自动回补工作集只做分流与回补聚焦，不得直接写入 verified。",
        "post_bundle_promotable 仅表示可进入 TraceWatch 候选冻结评审，不等同于最终 verified。"
      ])
    ],
    summary: {
      totalCandidateCount: classified.length,
      alreadyReadyCount: alreadyReady.length,
      postBundlePromotableCount: promotable.length,
      identityBindingBackfillCount: identityBinding.length,
      manualDraftReviewCount: manualDraftReview.length,
      metadataStructureBackfillCount: metadataStructure.length,
      generalFollowupCount: generalFollowup.length
    },
    lanes: {
      alreadyReady: alreadyReady.map((entry, index) => ({ ...entry, laneOrder: index + 1 })),
      postBundlePromotable: promotable.map((entry, index) => ({ ...entry, laneOrder: index + 1 })),
      identityBindingBackfill: identityBinding.map((entry, index) => ({ ...entry, laneOrder: index + 1 })),
      manualDraftReview: manualDraftReview.map((entry, index) => ({ ...entry, laneOrder: index + 1 })),
      metadataStructureBackfill: metadataStructure.map((entry, index) => ({ ...entry, laneOrder: index + 1 })),
      generalFollowup: generalFollowup.map((entry, index) => ({ ...entry, laneOrder: index + 1 }))
    },
    topCandidates: {
      postBundlePromotable: promotable.slice(0, 10),
      identityBindingBackfill: identityBinding.slice(0, 10),
      manualDraftReview: manualDraftReview.slice(0, 10),
      overall: classified.slice(0, 15)
    },
    continueFreezeBackfillWorkset: classified
  };
}

function writeContinueFreezeBackfillWorkset(outputPath, input) {
  const compiled = compileContinueFreezeBackfillWorkset(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeContinueFreezeBackfillWorksetFromFiles(options) {
  return writeContinueFreezeBackfillWorkset(options.outputPath, {
    nextBatchDraftBundles: readJson(options.nextBatchDraftBundlesPath)
  });
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, "..");
  const outputPath = path.join(
    projectRoot,
    "modules/dpf/factory",
    "generated-region-packs-v1",
    "continue-freeze-backfill-workset-v1.json"
  );

  const compiled = writeContinueFreezeBackfillWorksetFromFiles({
    nextBatchDraftBundlesPath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "next-batch-draft-bundles-v1.json"
    ),
    outputPath
  });

  console.log(
    JSON.stringify(
      {
        schemaVersion: compiled.schemaVersion,
        summary: compiled.summary,
        topPromotable: compiled.topCandidates.postBundlePromotable[0] || null,
        topIdentityBinding: compiled.topCandidates.identityBindingBackfill[0] || null,
        outputPath
      },
      null,
      2
    )
  );
}

module.exports = {
  classifyBackfillEntry,
  compileContinueFreezeBackfillWorkset,
  writeContinueFreezeBackfillWorkset,
  writeContinueFreezeBackfillWorksetFromFiles
};
