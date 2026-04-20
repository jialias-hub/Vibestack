const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileTracewatchPostExecutionRollup,
  writeTracewatchPostExecutionOutputsFromFiles
} = require("../modules/dpf/factory/tracewatch-post-execution-rollup");

const projectRoot = path.join(__dirname, "..");
const executionOutput = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-fill-workset-execution-v1.json"),
    "utf8"
  )
);
const contract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "tracewatch-post-execution-contract-v1.json"),
    "utf8"
  )
);

test("首轮执行后收口包应拆出 baseline freeze 准备包与尾项清零工作包", () => {
  const compiled = compileTracewatchPostExecutionRollup({
    executionOutput,
    contract
  });

  assert.equal(compiled.schemaVersion, "school_safety_tracewatch_post_execution_rollup_v1");
  assert.equal(compiled.summary.executedDecisionCount, 34);
  assert.equal(compiled.summary.baselineFreezePrepCount, 34);
  assert.equal(compiled.summary.tailClearanceCount, 6);
  assert.equal(compiled.summary.awaitTracewatchDecisionCount, 1);
  assert.equal(compiled.summary.continueFreezeBackfillCount, 5);

  assert.equal(compiled.baselineFreezePrepBundle.summary.count, 34);
  assert.equal(compiled.tailClearanceWorkset.summary.count, 6);

  const baselineFirst = compiled.baselineFreezePrepBundle.baselineFreezeCandidates.find(
    (item) => item.candidateId === "province:620000"
  );
  const awaitItem = compiled.tailClearanceWorkset.tailCandidates.find(
    (item) => item.candidateId === "city:140400"
  );
  const continueItem = compiled.tailClearanceWorkset.tailCandidates.find(
    (item) => item.candidateId === "city:360700"
  );

  assert.ok(baselineFirst);
  assert.equal(baselineFirst.baselineId, "baseline_gansu_province_v1");
  assert.ok(awaitItem);
  assert.equal(awaitItem.priorityLane, "await_tracewatch_decision");
  assert.equal(awaitItem.recommendedTailAction, "re_enter_tracewatch_review");
  assert.ok(continueItem);
  assert.equal(continueItem.priorityLane, "continue_freeze_backfill");
  assert.equal(continueItem.recommendedTailAction, "continue_freeze_and_backfill");
});

test("首轮执行后收口包应支持写出正式产物文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-tracewatch-post-execution-"));
  const executionOutputPath = path.join(outputDir, "execution.json");
  const contractPath = path.join(outputDir, "contract.json");

  fs.writeFileSync(executionOutputPath, `${JSON.stringify(executionOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(contractPath, `${JSON.stringify(contract, null, 2)}\n`, "utf8");

  const result = writeTracewatchPostExecutionOutputsFromFiles({
    executionOutputPath,
    contractPath,
    outputDir
  });

  const rollup = JSON.parse(fs.readFileSync(result.outputPaths.rollupPath, "utf8"));
  const baseline = JSON.parse(fs.readFileSync(result.outputPaths.baselinePath, "utf8"));
  const tail = JSON.parse(fs.readFileSync(result.outputPaths.tailPath, "utf8"));

  assert.equal(rollup.schemaVersion, "school_safety_tracewatch_post_execution_rollup_v1");
  assert.equal(baseline.schemaVersion, "school_safety_tracewatch_baseline_freeze_prep_bundle_v1");
  assert.equal(tail.schemaVersion, "school_safety_tracewatch_tail_clearance_workset_v1");
  assert.equal(rollup.summary.baselineFreezePrepCount, 34);
  assert.equal(tail.summary.count, 6);
});
