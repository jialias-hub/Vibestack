const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileTracewatchDecisionExecution,
  compileValidatedTracewatchDecisionBundle,
  writeTracewatchDecisionExecutionFromFiles
} = require("../modules/dpf/factory/tracewatch-decision-execution");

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

function buildFilledTemplateBundle() {
  const copied = JSON.parse(JSON.stringify(templateBundle));
  const province = copied.tracewatchDecisions.find((item) => item.candidateId === "province:620000");
  const city = copied.tracewatchDecisions.find((item) => item.candidateId === "city:411400");

  province.decision = "freeze_baseline_ready";
  province.reviewTaskId = "task_116_tracewatch_review_p1";
  province.baselineId = "baseline_gansu_province_v1";
  province.decisionAt = "2026-04-07T09:15:00.000Z";

  city.decision = "continue_freeze";
  city.reviewTaskId = "task_116_tracewatch_review_c1";
  city.notes = "城市对象继续补齐地市层说明。";
  city.decisionAt = "2026-04-07T09:18:00.000Z";

  return copied;
}

test("已填写的 TraceWatch 模板应可校验并桥接到 writeback 与 rerank", () => {
  const filledTemplateBundle = buildFilledTemplateBundle();
  const compiled = compileTracewatchDecisionExecution({
    draftBundleOutput,
    nextBatchOutput,
    templateBundle: filledTemplateBundle,
    executionContract,
    writebackContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_tracewatch_decision_execution_output_v1");
  assert.equal(compiled.summary.executionStatus, "partial_writeback_ready");
  assert.equal(compiled.summary.validFilledDecisionCount, 2);
  assert.equal(compiled.summary.invalidFilledDecisionCount, 0);
  assert.equal(compiled.summary.pendingDecisionCount, 32);
  assert.equal(compiled.summary.executedDecisionCount, 2);
  assert.ok(compiled.tracewatchFreezeResults);
  assert.equal(compiled.tracewatchFreezeResults.decisions.length, 2);

  const rerankProvince = compiled.tracewatchFreezeResults.decisions.find(
    (item) => item.candidateId === "province:620000"
  );
  const rerankCity = compiled.tracewatchFreezeResults.decisions.find(
    (item) => item.candidateId === "city:411400"
  );
  assert.equal(rerankProvince.decision, "advance_next_wave");
  assert.equal(rerankCity.decision, "hold_continue_freeze");

  assert.ok(compiled.writebackOutput);
  assert.equal(compiled.writebackOutput.summary.supportedDecisionCount, 2);
  assert.equal(compiled.writebackOutput.summary.matchedDecisionCount, 2);

  const provinceWriteback = compiled.writebackOutput.nextBatchWriteback.nextBatchDraftBundles.find(
    (item) => item.candidateId === "province:620000"
  );
  const cityWriteback = compiled.writebackOutput.nextBatchWriteback.nextBatchDraftBundles.find(
    (item) => item.candidateId === "city:411400"
  );
  assert.ok(provinceWriteback.tracewatchWriteback);
  assert.ok(cityWriteback.tracewatchWriteback);
  assert.equal(provinceWriteback.tracewatchWriteback.writebackStatus, "ready_for_baseline_freeze");
  assert.equal(cityWriteback.tracewatchWriteback.writebackStatus, "continue_freeze_and_backfill");

  assert.ok(compiled.rerankedNextBatch);
  const rerankedProvinceEntry = compiled.rerankedNextBatch.nextBatchPriorityReranked.find(
    (item) => item.candidateId === "province:620000"
  );
  const rerankedCityEntry = compiled.rerankedNextBatch.nextBatchPriorityReranked.find(
    (item) => item.candidateId === "city:411400"
  );
  assert.equal(rerankedProvinceEntry.priorityStatus, "advance_next_wave");
  assert.equal(rerankedCityEntry.priorityStatus, "continue_freeze_backfill");
});

test("非法已填模板项应阻断执行，不得产生 writeback", () => {
  const invalidTemplateBundle = buildFilledTemplateBundle();
  const province = invalidTemplateBundle.tracewatchDecisions.find((item) => item.candidateId === "province:620000");
  province.baselineId = null;

  const validated = compileValidatedTracewatchDecisionBundle({
    templateBundle: invalidTemplateBundle,
    executionContract,
    writebackContract
  });
  assert.equal(validated.summary.invalidFilledDecisionCount, 1);
  assert.equal(validated.invalidTracewatchDecisions[0].candidateId, "province:620000");
  assert.ok(validated.invalidTracewatchDecisions[0].reasons.includes("missing_baseline_id"));

  const compiled = compileTracewatchDecisionExecution({
    draftBundleOutput,
    nextBatchOutput,
    templateBundle: invalidTemplateBundle,
    executionContract,
    writebackContract
  });

  assert.equal(compiled.summary.executionStatus, "blocked_by_invalid_filled_decisions");
  assert.equal(compiled.summary.executedDecisionCount, 0);
  assert.equal(compiled.writebackOutput, null);
  assert.equal(compiled.rerankedNextBatch, null);
});

test("当前未填写模板应写出等待 TraceWatch 填写的正式执行状态文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-tracewatch-decision-execution-"));
  const draftPath = path.join(outputDir, "draft-bundle.json");
  const nextBatchPath = path.join(outputDir, "next-batch.json");
  const templatePath = path.join(outputDir, "tracewatch-template.json");
  const executionContractPath = path.join(outputDir, "execution-contract.json");
  const writebackContractPath = path.join(outputDir, "writeback-contract.json");
  const outputPath = path.join(outputDir, "tracewatch-decision-execution-v1.json");

  fs.writeFileSync(draftPath, `${JSON.stringify(draftBundleOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(nextBatchPath, `${JSON.stringify(nextBatchOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(templatePath, `${JSON.stringify(templateBundle, null, 2)}\n`, "utf8");
  fs.writeFileSync(executionContractPath, `${JSON.stringify(executionContract, null, 2)}\n`, "utf8");
  fs.writeFileSync(writebackContractPath, `${JSON.stringify(writebackContract, null, 2)}\n`, "utf8");

  const compiled = writeTracewatchDecisionExecutionFromFiles({
    draftBundlePath: draftPath,
    nextBatchPath,
    templateBundlePath: templatePath,
    executionContractPath,
    writebackContractPath,
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_tracewatch_decision_execution_output_v1");
  assert.equal(written.summary.executionStatus, "waiting_for_tracewatch_fill");
  assert.equal(written.summary.pendingDecisionCount, 34);
  assert.equal(written.summary.executedDecisionCount, 0);
  assert.equal(written.summary.pendingDecisionCount, compiled.summary.pendingDecisionCount);
  assert.equal(written.writebackOutput, null);
});
