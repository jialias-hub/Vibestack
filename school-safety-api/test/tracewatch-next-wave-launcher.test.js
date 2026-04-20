const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileTracewatchNextWaveLaunch,
  writeTracewatchNextWaveOutputsFromFiles
} = require("../modules/dpf/factory/tracewatch-next-wave-launcher");

const projectRoot = path.join(__dirname, "..");
const executionOutput = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-fill-workset-execution-v1.json"),
    "utf8"
  )
);
const postExecutionRollup = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-post-execution-rollup-v1.json"),
    "utf8"
  )
);
const humanFreezeIntake = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "human-freeze-intake-v1.json"),
    "utf8"
  )
);
const continueFreezeBackfillWorkset = JSON.parse(
  fs.readFileSync(
    path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "continue-freeze-backfill-workset-v1.json"
    ),
    "utf8"
  )
);
const reviewBatchContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "tracewatch-review-batch-contract-v1.json"), "utf8")
);
const templateContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "tracewatch-decision-template-contract-v1.json"),
    "utf8"
  )
);
const fillWorksetContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "tracewatch-fill-workset-contract-v1.json"), "utf8")
);
const writebackContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "tracewatch-freeze-writeback-contract-v1.json"), "utf8")
);
const launchContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "tracewatch-next-wave-launch-contract-v1.json"), "utf8")
);

test("next wave launcher 应一次产出基线承接、尾项清零与第二轮评审批次", () => {
  const compiled = compileTracewatchNextWaveLaunch({
    executionOutput,
    postExecutionRollup,
    humanFreezeIntake,
    continueFreezeBackfillWorkset,
    reviewBatchContract,
    templateContract,
    fillWorksetContract,
    writebackContract,
    launchContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_tracewatch_next_wave_launch_bundle_v1");
  assert.equal(compiled.summary.baselineFreezePrepCount, 34);
  assert.equal(compiled.summary.baselineFreezeReadyCount, 34);
  assert.equal(compiled.summary.tailClearanceCount, 6);
  assert.equal(compiled.summary.nextWavePendingReviewCount, 1);
  assert.equal(compiled.summary.nextWaveTemplateCount, 1);
  assert.equal(compiled.summary.nextWaveFillRowCount, 1);

  assert.equal(compiled.tailClearancePlan.actionBuckets[0].key, "re_enter_tracewatch_review");
  assert.equal(compiled.tailClearancePlan.actionBuckets[0].count, 1);
  const continueLikeCount = compiled.tailClearancePlan.actionBuckets
    .filter((item) => item.key !== "re_enter_tracewatch_review")
    .reduce((sum, item) => sum + item.count, 0);
  assert.equal(continueLikeCount, 5);

  assert.equal(compiled.nextWaveReviewBatch.summary.totalPendingReviewCount, 1);
  assert.equal(compiled.nextWaveDecisionTemplateBundle.summary.totalTemplateCount, 1);
  assert.equal(compiled.nextWaveFillWorkset.summary.totalRowCount, 1);

  const onlyCandidate = compiled.nextWaveReviewBatch.reviewBatchItems[0];
  assert.equal(onlyCandidate.candidateId, "city:140400");
});

test("next wave launcher 应支持写出正式产物文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-tracewatch-next-wave-"));
  const executionOutputPath = path.join(outputDir, "execution.json");
  const rollupPath = path.join(outputDir, "rollup.json");
  const intakePath = path.join(outputDir, "intake.json");
  const worksetPath = path.join(outputDir, "workset.json");
  const reviewBatchContractPath = path.join(outputDir, "review-contract.json");
  const templateContractPath = path.join(outputDir, "template-contract.json");
  const fillContractPath = path.join(outputDir, "fill-contract.json");
  const writebackContractPath = path.join(outputDir, "writeback-contract.json");
  const launchContractPath = path.join(outputDir, "launch-contract.json");

  fs.writeFileSync(executionOutputPath, `${JSON.stringify(executionOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(rollupPath, `${JSON.stringify(postExecutionRollup, null, 2)}\n`, "utf8");
  fs.writeFileSync(intakePath, `${JSON.stringify(humanFreezeIntake, null, 2)}\n`, "utf8");
  fs.writeFileSync(worksetPath, `${JSON.stringify(continueFreezeBackfillWorkset, null, 2)}\n`, "utf8");
  fs.writeFileSync(reviewBatchContractPath, `${JSON.stringify(reviewBatchContract, null, 2)}\n`, "utf8");
  fs.writeFileSync(templateContractPath, `${JSON.stringify(templateContract, null, 2)}\n`, "utf8");
  fs.writeFileSync(fillContractPath, `${JSON.stringify(fillWorksetContract, null, 2)}\n`, "utf8");
  fs.writeFileSync(writebackContractPath, `${JSON.stringify(writebackContract, null, 2)}\n`, "utf8");
  fs.writeFileSync(launchContractPath, `${JSON.stringify(launchContract, null, 2)}\n`, "utf8");

  const result = writeTracewatchNextWaveOutputsFromFiles({
    executionOutputPath,
    postExecutionRollupPath: rollupPath,
    humanFreezeIntakePath: intakePath,
    continueFreezeBackfillWorksetPath: worksetPath,
    reviewBatchContractPath,
    templateContractPath,
    fillWorksetContractPath: fillContractPath,
    writebackContractPath,
    launchContractPath,
    outputDir
  });

  const launchBundle = JSON.parse(fs.readFileSync(result.outputPaths.launchBundlePath, "utf8"));
  const fillWorkset = JSON.parse(fs.readFileSync(result.outputPaths.fillWorksetPath, "utf8"));

  assert.equal(launchBundle.schemaVersion, "school_safety_tracewatch_next_wave_launch_bundle_v1");
  assert.equal(launchBundle.summary.nextWavePendingReviewCount, 1);
  assert.equal(fillWorkset.schemaVersion, "school_safety_tracewatch_fill_workset_v1");
  assert.equal(fillWorkset.summary.totalRowCount, 1);
});
