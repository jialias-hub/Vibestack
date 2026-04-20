const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileNextBatchDraftBundles
} = require("../scripts/generate-next-batch-draft-bundles");
const {
  compileContinueFreezeBackfillWorkset,
  writeContinueFreezeBackfillWorksetFromFiles
} = require("../modules/dpf/factory/continue-freeze-backfill-workset-builder");

const projectRoot = path.join(__dirname, "..");
const pipelineOutput = JSON.parse(
  fs.readFileSync(
    path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "fully-automatic-region-drafts-v1.json"
    ),
    "utf8"
  )
);
const bundleContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "region-draft-bundle-contract-v1.json"),
    "utf8"
  )
);

test("continue-freeze 自动回补工作集应把可推进与真回补对象分开", () => {
  const nextBatch = compileNextBatchDraftBundles({
    pipelineOutput,
    bundleContract
  });
  const compiled = compileContinueFreezeBackfillWorkset({
    nextBatchDraftBundles: nextBatch
  });

  assert.equal(compiled.schemaVersion, "school_safety_continue_freeze_backfill_workset_v1");
  assert.equal(compiled.summary.totalCandidateCount, 40);
  assert.equal(compiled.summary.alreadyReadyCount, 16);
  assert.equal(compiled.summary.postBundlePromotableCount, 19);
  assert.equal(compiled.summary.identityBindingBackfillCount, 3);
  assert.equal(compiled.summary.manualDraftReviewCount, 1);
  assert.equal(compiled.summary.metadataStructureBackfillCount, 1);
  assert.equal(compiled.summary.generalFollowupCount, 0);

  const promotable = compiled.lanes.postBundlePromotable.find(
    (item) => item.candidateId === "district:411602:primary"
  );
  assert.ok(promotable);
  assert.equal(promotable.recommendedNextAction, "open_tracewatch_freeze_review");

  const identity = compiled.lanes.identityBindingBackfill.find(
    (item) => item.candidateId === "city_name:重庆市::重庆市"
  );
  assert.ok(identity);
  assert.ok(identity.focus.includes("bind_canonical_region_identity"));

  const manual = compiled.lanes.manualDraftReview.find((item) => item.candidateId === "city:442000");
  assert.ok(manual);
  assert.ok(manual.focus.includes("finish_asset_manual_review"));
});

test("continue-freeze 自动回补工作集应支持写出正式产物文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-continue-freeze-workset-"));
  const outputPath = path.join(outputDir, "continue-freeze-backfill-workset-v1.json");
  const nextBatchPath = path.join(outputDir, "next-batch.json");
  const nextBatch = compileNextBatchDraftBundles({
    pipelineOutput,
    bundleContract
  });

  fs.writeFileSync(nextBatchPath, `${JSON.stringify(nextBatch, null, 2)}\n`, "utf8");

  const compiled = writeContinueFreezeBackfillWorksetFromFiles({
    nextBatchDraftBundlesPath: nextBatchPath,
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_continue_freeze_backfill_workset_v1");
  assert.equal(written.summary.postBundlePromotableCount, compiled.summary.postBundlePromotableCount);
  assert.equal(written.summary.identityBindingBackfillCount, compiled.summary.identityBindingBackfillCount);
});
