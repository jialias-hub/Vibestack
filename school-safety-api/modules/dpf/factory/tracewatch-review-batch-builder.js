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

function indexByCandidateId(list) {
  return new Map(
    ensureArray(list)
      .filter((item) => item && item.candidateId)
      .map((item) => [item.candidateId, item])
  );
}

function pickPendingEntries(rerankedOutput, contract) {
  const pendingLane = (contract && contract.pendingPolicy && contract.pendingPolicy.pendingLane) || "await_tracewatch_decision";
  const laneMap = {
    await_tracewatch_decision: ensureArray(rerankedOutput && rerankedOutput.lanes && rerankedOutput.lanes.awaitTracewatchDecision)
  };

  return laneMap[pendingLane] || [];
}

function buildReviewItem(entry, intakeItem, worksetItem, contract) {
  const promotedModes = ensureArray(
    contract && contract.pendingPolicy && contract.pendingPolicy.promotedReadinessModes
  );
  const readinessMode =
    (worksetItem && worksetItem.readinessMode) ||
    (entry && entry.tracewatchReadiness && entry.tracewatchReadiness.mode) ||
    null;
  const readinessStatus =
    (worksetItem && worksetItem.readinessStatus) ||
    (entry && entry.tracewatchReadiness && entry.tracewatchReadiness.status) ||
    null;
  const sourceType = promotedModes.includes(readinessMode) ? "post_bundle_promoted" : "native_ready";
  const batchPolicy = (contract && contract.batchPolicy) || {};
  const batchId =
    sourceType === "post_bundle_promoted"
      ? batchPolicy.promotedBatchId || "tracewatch_review_wave_promoted_v1"
      : batchPolicy.nativeBatchId || "tracewatch_review_wave_native_ready_v1";
  const batchLabel =
    sourceType === "post_bundle_promoted"
      ? batchPolicy.promotedBatchLabel || "后置提升批次"
      : batchPolicy.nativeBatchLabel || "原生 ready 批次";

  return {
    candidateId: entry.candidateId,
    layer: entry.layer,
    batchId,
    batchLabel,
    sourceType,
    rerankedOrder: entry.rerankedOrder || null,
    rerankScore: toNumber(entry.rerankScore),
    demandScore: toNumber(entry.demandScore),
    regionIdentity: clone(entry.regionIdentity || {}),
    sectionStatuses: clone(entry.sectionStatuses || {}),
    readinessStatus,
    readinessMode,
    blockers: clone((worksetItem && worksetItem.blockers) || entry.blockers || []),
    warnings: clone((worksetItem && worksetItem.warnings) || entry.warnings || []),
    focus: clone((worksetItem && worksetItem.focus) || entry.manualBackfillFocus || []),
    checklist: clone((intakeItem && intakeItem.checklist) || []),
    evidenceSnapshot: clone((intakeItem && intakeItem.evidenceSnapshot) || {}),
    freezeBoundary: clone((intakeItem && intakeItem.freezeBoundary) || (contract && contract.boundary) || {}),
    decisionOptions: clone((contract && contract.pendingPolicy && contract.pendingPolicy.decisionOptions) || [])
  };
}

function sortByRerank(left, right) {
  const rankDiff = toNumber(left.rerankedOrder) - toNumber(right.rerankedOrder);
  if (rankDiff !== 0) {
    return rankDiff;
  }

  const scoreDiff = toNumber(right.rerankScore) - toNumber(left.rerankScore);
  if (scoreDiff !== 0) {
    return scoreDiff;
  }

  return String(left.candidateId).localeCompare(String(right.candidateId), "zh-CN");
}

function compileTracewatchReviewBatch(input) {
  const rerankedOutput = input.nextBatchPriorityReranked || {};
  const intakeOutput = input.humanFreezeIntake || {};
  const worksetOutput = input.continueFreezeBackfillWorkset || {};
  const contract = input.contract || {};

  const pendingEntries = pickPendingEntries(rerankedOutput, contract);
  const intakeIndex = indexByCandidateId(intakeOutput.freezeIntakeItems);
  const worksetIndex = indexByCandidateId(worksetOutput.continueFreezeBackfillWorkset);
  const items = pendingEntries
    .map((entry) => buildReviewItem(entry, intakeIndex.get(entry.candidateId), worksetIndex.get(entry.candidateId), contract))
    .sort(sortByRerank);

  const promoted = items.filter((item) => item.sourceType === "post_bundle_promoted");
  const nativeReady = items.filter((item) => item.sourceType === "native_ready");

  return {
    schemaVersion: "school_safety_tracewatch_review_batch_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      rerankedSchemaVersion: rerankedOutput.schemaVersion || null,
      intakeSchemaVersion: intakeOutput.schemaVersion || null,
      worksetSchemaVersion: worksetOutput.schemaVersion || null,
      contractSchemaVersion: contract.schemaVersion || null
    },
    hardRules: [
      ...new Set([
        ...ensureArray(rerankedOutput.hardRules),
        ...ensureArray(intakeOutput.hardRules),
        ...ensureArray(worksetOutput.hardRules),
        ...ensureArray(contract.hardRules)
      ])
    ],
    summary: {
      totalPendingReviewCount: items.length,
      postBundlePromotedPendingCount: promoted.length,
      nativeReadyPendingCount: nativeReady.length,
      cityCount: items.filter((item) => item.layer === "city").length,
      districtCount: items.filter((item) => item.layer === "district").length,
      provinceCount: items.filter((item) => item.layer === "province").length
    },
    batches: [
      {
        batchId:
          (contract && contract.batchPolicy && contract.batchPolicy.promotedBatchId) ||
          "tracewatch_review_wave_promoted_v1",
        label:
          (contract && contract.batchPolicy && contract.batchPolicy.promotedBatchLabel) || "后置提升批次",
        candidateCount: promoted.length,
        candidates: promoted.map((item, index) => ({ ...item, batchOrder: index + 1 }))
      },
      {
        batchId:
          (contract && contract.batchPolicy && contract.batchPolicy.nativeBatchId) ||
          "tracewatch_review_wave_native_ready_v1",
        label:
          (contract && contract.batchPolicy && contract.batchPolicy.nativeBatchLabel) || "原生 ready 批次",
        candidateCount: nativeReady.length,
        candidates: nativeReady.map((item, index) => ({ ...item, batchOrder: index + 1 }))
      }
    ],
    topCandidates: {
      promoted: promoted.slice(0, 10),
      nativeReady: nativeReady.slice(0, 10),
      overall: items.slice(0, 15)
    },
    reviewBatchItems: items
  };
}

function writeTracewatchReviewBatch(outputPath, input) {
  const compiled = compileTracewatchReviewBatch(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeTracewatchReviewBatchFromFiles(options) {
  return writeTracewatchReviewBatch(options.outputPath, {
    nextBatchPriorityReranked: readJson(options.rerankedPath),
    humanFreezeIntake: readJson(options.intakePath),
    continueFreezeBackfillWorkset: readJson(options.worksetPath),
    contract: readJson(options.contractPath)
  });
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, "..");
  const outputPath = path.join(
    projectRoot,
    "modules/dpf/factory",
    "generated-region-packs-v1",
    "tracewatch-review-batch-v1.json"
  );
  const compiled = writeTracewatchReviewBatchFromFiles({
    rerankedPath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "next-batch-priority-reranked-v1.json"),
    intakePath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "human-freeze-intake-v1.json"),
    worksetPath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "continue-freeze-backfill-workset-v1.json"),
    contractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-review-batch-contract-v1.json"),
    outputPath
  });

  console.log(
    JSON.stringify(
      {
        schemaVersion: compiled.schemaVersion,
        summary: compiled.summary,
        topPromoted: compiled.topCandidates.promoted[0] || null,
        topNativeReady: compiled.topCandidates.nativeReady[0] || null,
        outputPath
      },
      null,
      2
    )
  );
}

module.exports = {
  compileTracewatchReviewBatch,
  writeTracewatchReviewBatch,
  writeTracewatchReviewBatchFromFiles
};
