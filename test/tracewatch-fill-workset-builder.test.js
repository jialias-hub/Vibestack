const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileTracewatchFillWorkset,
  writeTracewatchFillWorksetFromFiles
} = require("../modules/dpf/factory/tracewatch-fill-workset-builder");

const projectRoot = path.join(__dirname, "..");
const templateBundle = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-decision-template-bundle-v1.json"),
    "utf8"
  )
);
const contract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "tracewatch-fill-workset-contract-v1.json"),
    "utf8"
  )
);

test("TraceWatch 填写工作包应把模板压缩成可批量填写的行视图", () => {
  const compiled = compileTracewatchFillWorkset({
    templateBundle,
    contract
  });

  assert.equal(compiled.schemaVersion, "school_safety_tracewatch_fill_workset_v1");
  assert.equal(compiled.summary.totalRowCount, 34);
  assert.equal(compiled.summary.batchCount, 2);
  assert.equal(compiled.summary.postBundlePromotedRowCount, 19);
  assert.equal(compiled.summary.nativeReadyRowCount, 15);
  assert.equal(compiled.fillRows.length, 34);

  const firstRow = compiled.fillRows.find((item) => item.candidateId === "province:620000");
  assert.ok(firstRow);
  assert.equal(firstRow.editable.decision, null);
  assert.equal(firstRow.suggestedDecision, "freeze_baseline_ready");
  assert.equal(firstRow.decisionOptions.find((item) => item.decision === "freeze_baseline_ready").baselineIdRequired, true);
});

test("TraceWatch 填写工作包应支持从文件读取并写出正式产物", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-tracewatch-fill-workset-"));
  const templateBundlePath = path.join(outputDir, "template-bundle.json");
  const contractPath = path.join(outputDir, "contract.json");
  const outputPath = path.join(outputDir, "tracewatch-fill-workset-v1.json");

  fs.writeFileSync(templateBundlePath, `${JSON.stringify(templateBundle, null, 2)}\n`, "utf8");
  fs.writeFileSync(contractPath, `${JSON.stringify(contract, null, 2)}\n`, "utf8");

  const compiled = writeTracewatchFillWorksetFromFiles({
    templateBundlePath,
    contractPath,
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_tracewatch_fill_workset_v1");
  assert.equal(written.summary.totalRowCount, compiled.summary.totalRowCount);
  assert.equal(written.fillRows.length, 34);
});
