const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileTracewatchFillWorksetExecution,
  mergeTracewatchFillWorksetIntoTemplate,
  writeTracewatchFillWorksetExecutionFromFiles
} = require("../modules/dpf/factory/tracewatch-fill-workset-executor");
const { compileTracewatchFillWorkset } = require("../modules/dpf/factory/tracewatch-fill-workset-builder");

const projectRoot = path.join(__dirname, "..");
const draftBundleOutput = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "region-draft-bundle-output-v1.json"),
    "utf8"
  )
);
const nextBatchOutput = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "next-batch-draft-bundles-v1.json"),
    "utf8"
  )
);
const templateBundle = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-decision-template-bundle-v1.json"),
    "utf8"
  )
);
const fillContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "tracewatch-fill-workset-contract-v1.json"),
    "utf8"
  )
);
const executionContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "tracewatch-decision-execution-contract-v1.json"),
    "utf8"
  )
);
const writebackContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "tracewatch-freeze-writeback-contract-v1.json"),
    "utf8"
  )
);

function buildFilledWorkset() {
  const workset = compileTracewatchFillWorkset({
    templateBundle,
    contract: fillContract
  });

  const province = workset.fillRows.find((item) => item.candidateId === "province:620000");
  const city = workset.fillRows.find((item) => item.candidateId === "city:411400");

  province.editable.decision = "freeze_baseline_ready";
  province.editable.reviewTaskId = "task_117_tracewatch_review_p1";
  province.editable.baselineId = "baseline_gansu_province_v1";
  province.editable.decisionAt = "2026-04-07T10:00:00.000Z";
  province.editable.notes = "省级对象通过。";

  city.editable.decision = "continue_freeze";
  city.editable.reviewTaskId = "task_117_tracewatch_review_c1";
  city.editable.decisionAt = "2026-04-07T10:05:00.000Z";
  city.editable.notes = "继续补齐城市层说明。";

  return workset;
}

test("填写工作包执行器应先合并回模板，再进入 execution bridge", () => {
  const filledWorkset = buildFilledWorkset();
  const merged = mergeTracewatchFillWorksetIntoTemplate({
    templateBundle,
    fillWorkset: filledWorkset
  });

  assert.equal(merged.schemaVersion, "school_safety_tracewatch_decision_bundle_v1");
  assert.equal(merged.summary.touchedTemplateCount, 2);
  assert.equal(
    merged.tracewatchDecisions.find((item) => item.candidateId === "province:620000").baselineId,
    "baseline_gansu_province_v1"
  );

  const compiled = compileTracewatchFillWorksetExecution({
    draftBundleOutput,
    nextBatchOutput,
    templateBundle,
    fillWorkset: filledWorkset,
    executionContract,
    writebackContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_tracewatch_fill_workset_execution_output_v1");
  assert.equal(compiled.summary.mergedTouchedTemplateCount, 2);
  assert.equal(compiled.summary.executionStatus, "partial_writeback_ready");
  assert.equal(compiled.summary.validFilledDecisionCount, 2);
  assert.equal(compiled.executionOutput.writebackOutput.summary.matchedDecisionCount, 2);
});

test("填写工作包执行器应支持从文件读取并写出正式产物", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-tracewatch-fill-execution-"));
  const draftPath = path.join(outputDir, "draft.json");
  const nextBatchPath = path.join(outputDir, "next-batch.json");
  const templatePath = path.join(outputDir, "template.json");
  const fillWorksetPath = path.join(outputDir, "fill-workset.json");
  const executionContractPath = path.join(outputDir, "execution-contract.json");
  const writebackContractPath = path.join(outputDir, "writeback-contract.json");
  const outputPath = path.join(outputDir, "tracewatch-fill-workset-execution-v1.json");

  const filledWorkset = buildFilledWorkset();
  fs.writeFileSync(draftPath, `${JSON.stringify(draftBundleOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(nextBatchPath, `${JSON.stringify(nextBatchOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(templatePath, `${JSON.stringify(templateBundle, null, 2)}\n`, "utf8");
  fs.writeFileSync(fillWorksetPath, `${JSON.stringify(filledWorkset, null, 2)}\n`, "utf8");
  fs.writeFileSync(executionContractPath, `${JSON.stringify(executionContract, null, 2)}\n`, "utf8");
  fs.writeFileSync(writebackContractPath, `${JSON.stringify(writebackContract, null, 2)}\n`, "utf8");

  const compiled = writeTracewatchFillWorksetExecutionFromFiles({
    draftBundlePath: draftPath,
    nextBatchPath,
    templateBundlePath: templatePath,
    fillWorksetPath,
    executionContractPath,
    writebackContractPath,
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_tracewatch_fill_workset_execution_output_v1");
  assert.equal(written.summary.executionStatus, compiled.summary.executionStatus);
  assert.equal(written.executionOutput.summary.executedDecisionCount, 2);
});
