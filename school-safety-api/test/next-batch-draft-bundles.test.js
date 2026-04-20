const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileNextBatchDraftBundles,
  writeNextBatchDraftBundlesFromFiles
} = require("../scripts/generate-next-batch-draft-bundles");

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

test("下一批 Draft Bundle 聚合应输出真实统计、ready/review 分层和 top candidates", () => {
  const compiled = compileNextBatchDraftBundles({
    pipelineOutput,
    bundleContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_next_batch_draft_bundles_v1");
  assert.equal(compiled.summary.totalCandidateBundles, 40);
  assert.equal(compiled.summary.provinceBundleCount, 8);
  assert.equal(compiled.summary.cityBundleCount, 18);
  assert.equal(compiled.summary.districtBundleCount, 14);
  assert.equal(compiled.summary.readyForTracewatchCount, 35);
  assert.equal(compiled.summary.reviewAndFreezeCount, 5);
  assert.equal(compiled.summary.postBundlePromotableCount, 19);

  assert.equal(compiled.lanes.readyForTracewatch.length, 35);
  assert.equal(compiled.lanes.reviewAndFreeze.length, 5);
  assert.equal(compiled.nextBatchDraftBundles.length, 40);
  assert.equal(compiled.nextBatchDraftBundles[0].lane, "ready_for_tracewatch");
  assert.equal(compiled.nextBatchDraftBundles[0].batchOrder, 1);
  assert.equal(compiled.nextBatchDraftBundles[39].batchOrder, 40);

  const topReady = compiled.topCandidates.readyForTracewatch[0];
  assert.ok(topReady);
  assert.equal(topReady.candidateId, "province:620000");
  assert.equal(topReady.recommendationSuggestion, "suggest_ready_for_tracewatch");

  const topReview = compiled.topCandidates.reviewAndFreeze[0];
  assert.ok(topReview);
  assert.equal(topReview.candidateId, "city_name:重庆市::重庆市");
  assert.equal(topReview.recommendationSuggestion, "suggest_continue_freeze");

  const hasVerifiedWrite = compiled.hardRules.some((item) => item.includes("verified"));
  assert.equal(hasVerifiedWrite, true);
});

test("下一批 Draft Bundle 聚合应支持写出正式产物文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-next-batch-draft-"));
  const outputPath = path.join(outputDir, "next-batch-draft-bundles-v1.json");
  const pipelinePath = path.join(outputDir, "pipeline.json");
  const contractPath = path.join(outputDir, "contract.json");

  fs.writeFileSync(pipelinePath, `${JSON.stringify(pipelineOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(contractPath, `${JSON.stringify(bundleContract, null, 2)}\n`, "utf8");

  const compiled = writeNextBatchDraftBundlesFromFiles({
    pipelineOutputPath: pipelinePath,
    bundleContractPath: contractPath,
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_next_batch_draft_bundles_v1");
  assert.equal(written.summary.totalCandidateBundles, compiled.summary.totalCandidateBundles);
  assert.equal(written.summary.readyForTracewatchCount, 35);
  assert.equal(written.summary.reviewAndFreezeCount, 5);
  assert.equal(written.nextBatchDraftBundles[0].candidateId, compiled.nextBatchDraftBundles[0].candidateId);
});
