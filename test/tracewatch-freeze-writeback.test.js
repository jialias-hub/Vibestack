const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { compileRegionDraftBundles } = require("../modules/dpf/factory/region-draft-bundle-compiler");
const {
  compileTracewatchFreezeWriteback,
  writeTracewatchFreezeWritebackFromFiles
} = require("../modules/dpf/factory/tracewatch-freeze-writeback");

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
const draftBundleContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-draft-bundle-contract-v1.json"), "utf8")
);
const nextBatchOutput = JSON.parse(
  fs.readFileSync(
    path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "next-batch-draft-bundles-v1.json"
    ),
    "utf8"
  )
);
const writebackContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "tracewatch-freeze-writeback-contract-v1.json"),
    "utf8"
  )
);
const draftBundleOutput = compileRegionDraftBundles({
  assetDraftOutput: pipelineOutput.stages.assetDraftBundle,
  factDraftOutput: pipelineOutput.stages.factDraftBundle,
  acceptanceAssistOutput: pipelineOutput.stages.acceptanceAssistBundle,
  contract: draftBundleContract
});

const tracewatchDecisionBundle = {
  schemaVersion: "school_safety_tracewatch_decision_bundle_v1",
  reviewedAt: "2026-04-07T08:00:00.000Z",
  tracewatchDecisions: [
    {
      candidateId: "city:140400",
      decision: "freeze_baseline_ready",
      decisionStatus: "approved",
      reviewTaskId: "task_110_tracewatch_review_a1",
      baselineId: "baseline_shanxi_changzhi_city_v1",
      notes: "ready lane check pass",
      decisionAt: "2026-04-07T08:10:00.000Z"
    },
    {
      candidateId: "city_name:重庆市::重庆市",
      decision: "continue_freeze",
      decisionStatus: "needs_followup",
      reviewTaskId: "task_110_tracewatch_review_b1",
      notes: "缺 canonicalRegionKey，继续补齐",
      decisionAt: "2026-04-07T08:15:00.000Z"
    },
    {
      candidateId: "city:999999",
      decision: "freeze_baseline_ready",
      decisionStatus: "approved",
      reviewTaskId: "task_110_tracewatch_review_c1",
      baselineId: "baseline_missing_city_v1",
      decisionAt: "2026-04-07T08:20:00.000Z"
    },
    {
      candidateId: "city:140500",
      decision: "hold_for_manual_review",
      decisionStatus: "blocked",
      reviewTaskId: "task_110_tracewatch_review_d1",
      decisionAt: "2026-04-07T08:25:00.000Z"
    }
  ]
};

test("TraceWatch 冻结回写应支持 ready/continue 写入 draft bundle 与 next-batch", () => {
  const compiled = compileTracewatchFreezeWriteback({
    draftBundleOutput,
    nextBatchOutput,
    tracewatchDecisionBundle,
    contract: writebackContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_tracewatch_freeze_writeback_output_v1");
  assert.equal(compiled.summary.totalDecisionCount, 4);
  assert.equal(compiled.summary.supportedDecisionCount, 3);
  assert.equal(compiled.summary.unsupportedDecisionCount, 1);
  assert.equal(compiled.summary.matchedDecisionCount, 2);
  assert.equal(compiled.summary.unmatchedDecisionCount, 1);
  assert.equal(compiled.summary.readyDecisionCount, 2);
  assert.equal(compiled.summary.continueDecisionCount, 1);
  assert.equal(compiled.summary.draftBundleWritebackCount, 2);
  assert.equal(compiled.summary.nextBatchWritebackCount, 2);

  const draftReady = compiled.draftBundleWriteback.regionDraftBundles.find(
    (item) => item.candidateId === "city:140400"
  );
  assert.ok(draftReady);
  assert.ok(draftReady.tracewatchWriteback);
  assert.equal(draftReady.tracewatchWriteback.writebackStatus, "ready_for_baseline_freeze");
  assert.equal(draftReady.tracewatchWriteback.recommendedNextAction, "ready_for_tracewatch_baseline_freeze");
  assert.equal(draftReady.tracewatchWriteback.baselineId, "baseline_shanxi_changzhi_city_v1");
  assert.equal(draftReady.tracewatchWriteback.verifiedWritePerformed, false);
  assert.equal(draftReady.tracewatchWriteback.verifiedLocked, true);
  assert.equal(draftReady.tracewatchWriteback.trRuntimeTouched, false);

  const draftContinue = compiled.draftBundleWriteback.regionDraftBundles.find(
    (item) => item.candidateId === "city_name:重庆市::重庆市"
  );
  assert.ok(draftContinue);
  assert.ok(draftContinue.tracewatchWriteback);
  assert.equal(draftContinue.tracewatchWriteback.writebackStatus, "continue_freeze_and_backfill");
  assert.equal(draftContinue.tracewatchWriteback.recommendedNextAction, "continue_freeze_and_backfill");
  assert.equal(draftContinue.tracewatchWriteback.baselineId, null);

  const nextReady = compiled.nextBatchWriteback.nextBatchDraftBundles.find(
    (item) => item.candidateId === "city:140400"
  );
  assert.ok(nextReady);
  assert.ok(nextReady.tracewatchWriteback);
  assert.equal(nextReady.tracewatchWriteback.writebackLane, "tracewatch_candidate_review");

  const laneReady = compiled.nextBatchWriteback.lanes.readyForTracewatch.find(
    (item) => item.candidateId === "city:140400"
  );
  assert.ok(laneReady);
  assert.ok(laneReady.tracewatchWriteback);

  assert.equal(compiled.unmatchedDecisions.length, 1);
  assert.equal(compiled.unmatchedDecisions[0].candidateId, "city:999999");
  assert.equal(compiled.unmatchedDecisions[0].reason, "candidate_not_found_in_targets");

  assert.equal(compiled.unsupportedDecisions.length, 1);
  assert.equal(compiled.unsupportedDecisions[0].candidateId, "city:140500");
  assert.equal(compiled.unsupportedDecisions[0].reason, "unsupported_decision");
});

test("TraceWatch 冻结回写应支持从文件读取并写出正式产物", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-tracewatch-writeback-"));
  const draftPath = path.join(outputDir, "draft-bundle.json");
  const nextBatchPath = path.join(outputDir, "next-batch.json");
  const decisionPath = path.join(outputDir, "tracewatch-decisions.json");
  const contractPath = path.join(outputDir, "writeback-contract.json");
  const outputPath = path.join(outputDir, "tracewatch-writeback-output.json");

  fs.writeFileSync(draftPath, `${JSON.stringify(draftBundleOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(nextBatchPath, `${JSON.stringify(nextBatchOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(decisionPath, `${JSON.stringify(tracewatchDecisionBundle, null, 2)}\n`, "utf8");
  fs.writeFileSync(contractPath, `${JSON.stringify(writebackContract, null, 2)}\n`, "utf8");

  const compiled = writeTracewatchFreezeWritebackFromFiles({
    draftBundlePath: draftPath,
    nextBatchPath,
    decisionBundlePath: decisionPath,
    contractPath,
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_tracewatch_freeze_writeback_output_v1");
  assert.equal(written.summary.totalDecisionCount, compiled.summary.totalDecisionCount);
  assert.equal(written.summary.matchedDecisionCount, compiled.summary.matchedDecisionCount);
  assert.equal(written.summary.nextBatchWritebackCount, 2);

  const ready = written.nextBatchWriteback.nextBatchDraftBundles.find(
    (item) => item.candidateId === "city:140400"
  );
  assert.ok(ready);
  assert.ok(ready.tracewatchWriteback);
  assert.equal(ready.tracewatchWriteback.writebackStatus, "ready_for_baseline_freeze");
  assert.equal(ready.tracewatchWriteback.verifiedWritePerformed, false);
});
