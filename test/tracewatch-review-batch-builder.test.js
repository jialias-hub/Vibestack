const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileNextBatchDraftBundles
} = require("../scripts/generate-next-batch-draft-bundles");
const {
  compileNextBatchPriorityReranked
} = require("../modules/dpf/factory/next-batch-priority-reranker");
const {
  compileHumanFreezeIntake
} = require("../modules/dpf/factory/human-freeze-intake-builder");
const {
  compileContinueFreezeBackfillWorkset
} = require("../modules/dpf/factory/continue-freeze-backfill-workset-builder");
const {
  compileTracewatchReviewBatch,
  writeTracewatchReviewBatchFromFiles
} = require("../modules/dpf/factory/tracewatch-review-batch-builder");

const projectRoot = path.join(__dirname, "..");
const pipelineOutput = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "fully-automatic-region-drafts-v1.json"),
    "utf8"
  )
);
const bundleContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-draft-bundle-contract-v1.json"), "utf8")
);
const intakeContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "human-freeze-intake-contract-v1.json"), "utf8")
);
const reviewBatchContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "tracewatch-review-batch-contract-v1.json"), "utf8")
);

const tracewatchFreezeResults = {
  schemaVersion: "school_safety_tracewatch_freeze_results_v1",
  reviewedAt: "2026-04-07",
  decisions: [
    {
      candidateId: "city:140400",
      decision: "advance_next_wave",
      reviewStatus: "candidate_freeze_review_passed",
      confidence: 0.92,
      notes: "A 样例通过。"
    },
    {
      candidateId: "city_name:重庆市::重庆市",
      decision: "hold_continue_freeze",
      reviewStatus: "candidate_freeze_review_hold",
      confidence: 0.96,
      notes: "B 样例继续冻结。"
    }
  ]
};

function buildInputs() {
  const nextBatchDraftBundles = compileNextBatchDraftBundles({
    pipelineOutput,
    bundleContract
  });
  const nextBatchPriorityReranked = compileNextBatchPriorityReranked({
    nextBatchDraftBundles,
    tracewatchFreezeResults
  });
  const humanFreezeIntake = compileHumanFreezeIntake({
    draftBundleOutput: {
      schemaVersion: "school_safety_region_draft_bundle_output_v1",
      hardRules: nextBatchDraftBundles.hardRules,
      regionDraftBundles: nextBatchDraftBundles.nextBatchDraftBundles.map((item) => ({
        candidateId: item.candidateId,
        bundleId: item.bundleId,
        layer: item.layer,
        regionIdentity: item.regionIdentity,
        sectionStatuses: item.sectionStatuses,
        missingSections: [],
        handoffStatus: item.handoffStatus,
        nextAction: item.nextAction,
        boundary: { verifiedLocked: true, trRuntimeTouched: false },
        tracewatchReadiness: item.tracewatchReadiness,
        sections: {
          acceptanceAssist: {
            recommendation: {
              suggestion: item.recommendationSuggestion
            }
          }
        }
      }))
    },
    contract: intakeContract
  });
  const continueFreezeBackfillWorkset = compileContinueFreezeBackfillWorkset({
    nextBatchDraftBundles
  });

  return {
    nextBatchDraftBundles,
    nextBatchPriorityReranked,
    humanFreezeIntake,
    continueFreezeBackfillWorkset
  };
}

test("TraceWatch review batch 应把待评审对象拆成 promoted 与 native 两批", () => {
  const inputs = buildInputs();
  const compiled = compileTracewatchReviewBatch({
    nextBatchPriorityReranked: inputs.nextBatchPriorityReranked,
    humanFreezeIntake: inputs.humanFreezeIntake,
    continueFreezeBackfillWorkset: inputs.continueFreezeBackfillWorkset,
    contract: reviewBatchContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_tracewatch_review_batch_v1");
  assert.equal(compiled.summary.totalPendingReviewCount, 34);
  assert.equal(compiled.summary.postBundlePromotedPendingCount, 19);
  assert.equal(compiled.summary.nativeReadyPendingCount, 15);

  const promotedBatch = compiled.batches.find((item) => item.batchId === "tracewatch_review_wave_promoted_v1");
  const nativeBatch = compiled.batches.find((item) => item.batchId === "tracewatch_review_wave_native_ready_v1");
  assert.ok(promotedBatch);
  assert.ok(nativeBatch);
  assert.equal(promotedBatch.candidateCount, 19);
  assert.equal(nativeBatch.candidateCount, 15);

  const promotedCity = promotedBatch.candidates.find((item) => item.candidateId === "city:411400");
  assert.ok(promotedCity);
  assert.equal(promotedCity.sourceType, "post_bundle_promoted");
  assert.equal(promotedCity.readinessMode, "post_bundle_promoted");

  const originalReady = nativeBatch.candidates.find((item) => item.candidateId === "province:620000");
  assert.ok(originalReady);
  assert.equal(originalReady.sourceType, "native_ready");

  assert.ok(!compiled.reviewBatchItems.some((item) => item.candidateId === "city:140400"));
  assert.ok(!compiled.reviewBatchItems.some((item) => item.candidateId === "city_name:重庆市::重庆市"));
});

test("TraceWatch review batch 应支持从文件读取并写出正式产物", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-tracewatch-review-batch-"));
  const rerankedPath = path.join(outputDir, "reranked.json");
  const intakePath = path.join(outputDir, "intake.json");
  const worksetPath = path.join(outputDir, "workset.json");
  const contractPath = path.join(outputDir, "contract.json");
  const outputPath = path.join(outputDir, "tracewatch-review-batch-v1.json");
  const inputs = buildInputs();

  fs.writeFileSync(rerankedPath, `${JSON.stringify(inputs.nextBatchPriorityReranked, null, 2)}\n`, "utf8");
  fs.writeFileSync(intakePath, `${JSON.stringify(inputs.humanFreezeIntake, null, 2)}\n`, "utf8");
  fs.writeFileSync(worksetPath, `${JSON.stringify(inputs.continueFreezeBackfillWorkset, null, 2)}\n`, "utf8");
  fs.writeFileSync(contractPath, `${JSON.stringify(reviewBatchContract, null, 2)}\n`, "utf8");

  const compiled = writeTracewatchReviewBatchFromFiles({
    rerankedPath,
    intakePath,
    worksetPath,
    contractPath,
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_tracewatch_review_batch_v1");
  assert.equal(written.summary.totalPendingReviewCount, compiled.summary.totalPendingReviewCount);
  assert.equal(written.summary.postBundlePromotedPendingCount, 19);
  assert.equal(written.summary.nativeReadyPendingCount, 15);
});
