const fs = require("node:fs");
const path = require("node:path");
const {
  compileRegionDraftBundles
} = require("../modules/dpf/factory/region-draft-bundle-compiler");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function toNumber(value) {
  return Number.isFinite(value) ? value : 0;
}

function compareByScoreThenDemand(left, right) {
  const scoreDiff = toNumber(right.recommendationScore) - toNumber(left.recommendationScore);
  if (scoreDiff !== 0) {
    return scoreDiff;
  }

  const demandDiff = toNumber(right.demandScore) - toNumber(left.demandScore);
  if (demandDiff !== 0) {
    return demandDiff;
  }

  return left.candidateId.localeCompare(right.candidateId, "zh-CN");
}

function compareByDemandThenScore(left, right) {
  const demandDiff = toNumber(right.demandScore) - toNumber(left.demandScore);
  if (demandDiff !== 0) {
    return demandDiff;
  }

  const scoreDiff = toNumber(right.recommendationScore) - toNumber(left.recommendationScore);
  if (scoreDiff !== 0) {
    return scoreDiff;
  }

  return left.candidateId.localeCompare(right.candidateId, "zh-CN");
}

function buildAcceptanceIndex(assessments) {
  return new Map(
    ensureArray(assessments).map((item) => [item.candidateId, item])
  );
}

function toBatchEntry(bundle, acceptanceItem) {
  const recommendation = bundle.sections &&
    bundle.sections.acceptanceAssist &&
    bundle.sections.acceptanceAssist.recommendation
    ? bundle.sections.acceptanceAssist.recommendation
    : {};
  const readiness = bundle.tracewatchReadiness || {};
  const lane =
    readiness.status === "ready_for_tracewatch_candidate_review" ||
    recommendation.suggestion === "suggest_ready_for_tracewatch"
      ? "ready_for_tracewatch"
      : "review_and_freeze";

  return {
    candidateId: bundle.candidateId,
    bundleId: bundle.bundleId,
    lane,
    layer: bundle.layer,
    regionIdentity: bundle.regionIdentity,
    handoffStatus: bundle.handoffStatus,
    nextAction: bundle.nextAction,
    sectionStatuses: bundle.sectionStatuses,
    recommendationSuggestion: recommendation.suggestion || "suggest_continue_freeze",
    recommendationScore: toNumber(recommendation.score),
    recommendationConfidence: toNumber(recommendation.confidence),
    demandScore: acceptanceItem ? toNumber(acceptanceItem.demandScore) : 0,
    candidateStatus: acceptanceItem ? acceptanceItem.candidateStatus || null : null,
    blockers: acceptanceItem ? ensureArray(acceptanceItem.recommendation && acceptanceItem.recommendation.blockers) : [],
    warnings: acceptanceItem ? ensureArray(acceptanceItem.recommendation && acceptanceItem.recommendation.warnings) : [],
    tracewatchReadiness: readiness,
    manualBackfillFocus: ensureArray(readiness.manualBackfillFocus)
  };
}

function buildTopCandidate(entry) {
  return {
    candidateId: entry.candidateId,
    layer: entry.layer,
    lane: entry.lane,
    recommendationSuggestion: entry.recommendationSuggestion,
    recommendationScore: entry.recommendationScore,
    recommendationConfidence: entry.recommendationConfidence,
    demandScore: entry.demandScore,
    regionId: entry.regionIdentity && entry.regionIdentity.regionId ? entry.regionIdentity.regionId : null,
    canonicalRegionKey:
      entry.regionIdentity && entry.regionIdentity.canonicalRegionKey
        ? entry.regionIdentity.canonicalRegionKey
        : null,
    nextAction: entry.nextAction
  };
}

function compileNextBatchDraftBundles(input) {
  const pipelineOutput = input.pipelineOutput || {};
  const bundleContract = input.bundleContract || {};
  const stageData = pipelineOutput.stages || {};
  const draftBundleOutput = compileRegionDraftBundles({
    assetDraftOutput: stageData.assetDraftBundle || {},
    factDraftOutput: stageData.factDraftBundle || {},
    acceptanceAssistOutput: stageData.acceptanceAssistBundle || {},
    contract: bundleContract
  });
  const acceptanceIndex = buildAcceptanceIndex(
    stageData.acceptanceAssistBundle && stageData.acceptanceAssistBundle.candidateAssessments
  );
  const batchEntries = ensureArray(draftBundleOutput.regionDraftBundles)
    .map((bundle) => toBatchEntry(bundle, acceptanceIndex.get(bundle.candidateId)));
  const readyEntries = batchEntries
    .filter((item) => item.lane === "ready_for_tracewatch")
    .sort(compareByScoreThenDemand);
  const reviewEntries = batchEntries
    .filter((item) => item.lane === "review_and_freeze")
    .sort(compareByDemandThenScore);
  const ordered = [...readyEntries, ...reviewEntries].map((item, index) => ({
    ...item,
    batchOrder: index + 1
  }));
  const topReady = readyEntries.slice(0, 10).map(buildTopCandidate);
  const topReview = reviewEntries.slice(0, 10).map(buildTopCandidate);
  const topOverall = [...readyEntries]
    .sort(compareByScoreThenDemand)
    .slice(0, 15)
    .map(buildTopCandidate);

  return {
    schemaVersion: "school_safety_next_batch_draft_bundles_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      pipelineOutputSchemaVersion: pipelineOutput.schemaVersion || null,
      regionDraftBundleSchemaVersion: draftBundleOutput.schemaVersion || null,
      bundleContractSchemaVersion: bundleContract.schemaVersion || null
    },
    hardRules: [
      ...new Set([
        ...ensureArray(pipelineOutput.hardRules),
        ...ensureArray(draftBundleOutput.hardRules),
        "下一批 Draft Bundle 只用于候选批量交接，不得直接写入 verified。",
        "ready/review 分层只作为 TraceWatch 人工冻结前的排程视图，不替代最终裁决。"
      ])
    ],
    summary: {
      totalCandidateBundles: ordered.length,
      provinceBundleCount: ordered.filter((item) => item.layer === "province").length,
      cityBundleCount: ordered.filter((item) => item.layer === "city").length,
      districtBundleCount: ordered.filter((item) => item.layer === "district").length,
      readyForTracewatchCount: readyEntries.length,
      reviewAndFreezeCount: reviewEntries.length,
      postBundlePromotableCount: ordered.filter(
        (item) => item.tracewatchReadiness && item.tracewatchReadiness.mode === "post_bundle_promoted"
      ).length
    },
    lanes: {
      readyForTracewatch: readyEntries.map((item, index) => ({ ...item, laneOrder: index + 1 })),
      reviewAndFreeze: reviewEntries.map((item, index) => ({ ...item, laneOrder: index + 1 }))
    },
    topCandidates: {
      readyForTracewatch: topReady,
      reviewAndFreeze: topReview,
      overall: topOverall
    },
    nextBatchDraftBundles: ordered
  };
}

function writeNextBatchDraftBundles(outputPath, input) {
  const compiled = compileNextBatchDraftBundles(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeNextBatchDraftBundlesFromFiles(options) {
  return writeNextBatchDraftBundles(options.outputPath, {
    pipelineOutput: readJson(options.pipelineOutputPath),
    bundleContract: readJson(options.bundleContractPath)
  });
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, "..");
  const outputPath = path.join(
    projectRoot,
    "modules/dpf/factory",
    "generated-region-packs-v1",
    "next-batch-draft-bundles-v1.json"
  );

  const compiled = writeNextBatchDraftBundlesFromFiles({
    pipelineOutputPath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "fully-automatic-region-drafts-v1.json"
    ),
    bundleContractPath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "region-draft-bundle-contract-v1.json"
    ),
    outputPath
  });

  console.log(
    JSON.stringify(
      {
        schemaVersion: compiled.schemaVersion,
        summary: compiled.summary,
        topReadyCandidate: compiled.topCandidates.readyForTracewatch[0] || null,
        topReviewCandidate: compiled.topCandidates.reviewAndFreeze[0] || null,
        outputPath
      },
      null,
      2
    )
  );
}

module.exports = {
  compileNextBatchDraftBundles,
  writeNextBatchDraftBundles,
  writeNextBatchDraftBundlesFromFiles
};
