const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileTracewatchDecisionTemplateBundle,
  writeTracewatchDecisionTemplateBundleFromFiles
} = require("../modules/dpf/factory/tracewatch-decision-template-builder");

const projectRoot = path.join(__dirname, "..");
const reviewBatch = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-review-batch-v1.json"),
    "utf8"
  )
);
const templateContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "tracewatch-decision-template-contract-v1.json"),
    "utf8"
  )
);
const writebackContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "tracewatch-freeze-writeback-contract-v1.json"),
    "utf8"
  )
);

test("TraceWatch 决策模板应输出与 writeback 兼容的待填写 decision bundle", () => {
  const compiled = compileTracewatchDecisionTemplateBundle({
    reviewBatch,
    templateContract,
    writebackContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_tracewatch_decision_bundle_v1");
  assert.equal(compiled.templateMode, true);
  assert.equal(compiled.summary.totalTemplateCount, 34);
  assert.equal(compiled.summary.postBundlePromotedTemplateCount, 19);
  assert.equal(compiled.summary.nativeReadyTemplateCount, 15);

  const promoted = compiled.tracewatchDecisions.find((item) => item.candidateId === "city:411400");
  assert.ok(promoted);
  assert.equal(promoted.decision, null);
  assert.equal(promoted.suggestedDecision, "freeze_baseline_ready");
  assert.equal(promoted.suggestedReason, "post_bundle_promoted_ready");
  assert.equal(promoted.decisionOptions.find((item) => item.decision === "freeze_baseline_ready").baselineIdRequired, true);

  const nativeReady = compiled.tracewatchDecisions.find((item) => item.candidateId === "province:620000");
  assert.ok(nativeReady);
  assert.equal(nativeReady.suggestedReason, "native_ready_candidate");
  assert.equal(nativeReady.decisionStatus, "pending_tracewatch_review_fill");
});

test("TraceWatch 决策模板应支持从文件读取并写出正式产物", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-tracewatch-decision-template-"));
  const outputPath = path.join(outputDir, "tracewatch-decision-template-bundle-v1.json");
  const reviewBatchPath = path.join(outputDir, "review-batch.json");
  const templateContractPath = path.join(outputDir, "template-contract.json");
  const writebackContractPath = path.join(outputDir, "writeback-contract.json");

  fs.writeFileSync(reviewBatchPath, `${JSON.stringify(reviewBatch, null, 2)}\n`, "utf8");
  fs.writeFileSync(templateContractPath, `${JSON.stringify(templateContract, null, 2)}\n`, "utf8");
  fs.writeFileSync(writebackContractPath, `${JSON.stringify(writebackContract, null, 2)}\n`, "utf8");

  const compiled = writeTracewatchDecisionTemplateBundleFromFiles({
    reviewBatchPath,
    templateContractPath,
    writebackContractPath,
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_tracewatch_decision_bundle_v1");
  assert.equal(written.templateMode, true);
  assert.equal(written.summary.totalTemplateCount, compiled.summary.totalTemplateCount);
  assert.equal(written.tracewatchDecisions.length, 34);
});
