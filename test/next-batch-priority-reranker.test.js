const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileNextBatchPriorityReranked,
  writeNextBatchPriorityRerankedFromFiles
} = require("../modules/dpf/factory/next-batch-priority-reranker");
const {
  compileNextBatchDraftBundles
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
const nextBatch = compileNextBatchDraftBundles({
  pipelineOutput,
  bundleContract
});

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

test("冻结后重排应把 A 推进、B 留在继续冻结，并保持总量一致", () => {
  const compiled = compileNextBatchPriorityReranked({
    nextBatchDraftBundles: nextBatch,
    tracewatchFreezeResults
  });

  assert.equal(compiled.schemaVersion, "school_safety_next_batch_priority_reranked_v1");
  assert.equal(compiled.summary.totalCandidates, 40);
  assert.equal(compiled.summary.advanceNextWaveCount, 1);
  assert.equal(compiled.summary.awaitTracewatchDecisionCount, 34);
  assert.equal(compiled.summary.continueFreezeBackfillCount, 5);

  const cityA = compiled.nextBatchPriorityReranked.find((item) => item.candidateId === "city:140400");
  const cityB = compiled.nextBatchPriorityReranked.find(
    (item) => item.candidateId === "city_name:重庆市::重庆市"
  );
  assert.ok(cityA);
  assert.ok(cityB);
  assert.equal(cityA.priorityStatus, "advance_next_wave");
  assert.equal(cityA.priorityLane, "advance_next_wave");
  assert.equal(cityB.priorityStatus, "continue_freeze_backfill");
  assert.equal(cityB.priorityLane, "continue_freeze_backfill");

  assert.equal(compiled.lanes.advanceNextWave[0].candidateId, "city:140400");
  assert.ok(
    compiled.lanes.continueFreezeBackfill.some(
      (item) => item.candidateId === "city_name:重庆市::重庆市"
    )
  );
});

test("冻结后重排应支持写出正式产物文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-priority-rerank-"));
  const outputPath = path.join(outputDir, "next-batch-priority-reranked-v1.json");
  const nextBatchPath = path.join(outputDir, "next-batch.json");
  const tracewatchPath = path.join(outputDir, "tracewatch.json");

  fs.writeFileSync(nextBatchPath, `${JSON.stringify(nextBatch, null, 2)}\n`, "utf8");
  fs.writeFileSync(tracewatchPath, `${JSON.stringify(tracewatchFreezeResults, null, 2)}\n`, "utf8");

  const compiled = writeNextBatchPriorityRerankedFromFiles({
    nextBatchDraftBundlesPath: nextBatchPath,
    tracewatchFreezeResultsPath: tracewatchPath,
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_next_batch_priority_reranked_v1");
  assert.equal(written.summary.totalCandidates, compiled.summary.totalCandidates);
  assert.equal(written.summary.advanceNextWaveCount, compiled.summary.advanceNextWaveCount);
  assert.equal(
    written.nextBatchPriorityReranked.find((item) => item.candidateId === "city:140400").priorityStatus,
    "advance_next_wave"
  );
});
