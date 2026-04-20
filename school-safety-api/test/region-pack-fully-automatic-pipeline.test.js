const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileFullyAutomaticRegionPipeline,
  writeFullyAutomaticRegionPipelineFromFiles
} = require("../modules/dpf/factory/region-pack-fully-automatic-pipeline");

const projectRoot = path.join(__dirname, "..");
const candidateQueue = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "dkb-candidate-queue-v1.json"),
    "utf8"
  )
);
const assetDraftTemplates = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-asset-draft-templates-v1.json"), "utf8")
);
const dkbAutomationContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "dkb-automation-contract-v1.json"), "utf8")
);
const factDraftContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-fact-draft-contract-v1.json"), "utf8")
);
const acceptanceAssistContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "region-acceptance-assist-contract-v1.json"),
    "utf8"
  )
);

test("全自动前半链路应串通 candidate -> asset -> fact -> acceptance 并保持一致", () => {
  const compiled = compileFullyAutomaticRegionPipeline({
    candidateQueue,
    assetDraftTemplates,
    dkbAutomationContract,
    factDraftContract,
    acceptanceAssistContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_region_fully_automatic_pipeline_output_v1");
  assert.equal(compiled.pipelineStatus, "ready_for_manual_review_and_tracewatch");
  assert.equal(compiled.stageSummary.candidateQueue.candidateCount, 40);
  assert.equal(compiled.stageSummary.assetDraft.candidateCount, 40);
  assert.equal(compiled.stageSummary.factDraft.candidateCount, 40);
  assert.equal(compiled.stageSummary.acceptanceAssist.candidateCount, 40);
  assert.equal(compiled.stageSummary.consistency.allStagesAligned, true);
  assert.deepEqual(compiled.stageSummary.gaps.missingInAssetDraft, []);
  assert.deepEqual(compiled.stageSummary.gaps.missingInFactDraft, []);
  assert.deepEqual(compiled.stageSummary.gaps.missingInAcceptanceAssist, []);

  assert.equal(compiled.stages.assetDraftBundle.summary.totalDraftReady, 36);
  assert.equal(compiled.stages.factDraftBundle.summary.readyDraftCount, 36);
  assert.equal(
    compiled.stages.acceptanceAssistBundle.summary.suggestReadyForTracewatchCount,
    16
  );
});

test("全自动前半链路应支持写出统一编排产物文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-full-pipeline-"));
  const outputPath = path.join(outputDir, "fully-automatic-region-drafts-v1.json");
  const compiled = writeFullyAutomaticRegionPipelineFromFiles({
    candidateQueuePath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "dkb-candidate-queue-v1.json"
    ),
    assetDraftTemplatesPath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "region-asset-draft-templates-v1.json"
    ),
    dkbAutomationContractPath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "dkb-automation-contract-v1.json"
    ),
    factDraftContractPath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "region-fact-draft-contract-v1.json"
    ),
    acceptanceAssistContractPath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "region-acceptance-assist-contract-v1.json"
    ),
    outputPath
  });

  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));
  assert.equal(written.schemaVersion, "school_safety_region_fully_automatic_pipeline_output_v1");
  assert.equal(written.pipelineStatus, compiled.pipelineStatus);
  assert.equal(
    written.stageSummary.consistency.allStagesAligned,
    compiled.stageSummary.consistency.allStagesAligned
  );
  assert.equal(written.stageSummary.candidateQueue.candidateCount, 40);
});
