const path = require("node:path");

const {
  writeTracewatchNextWaveOutputsFromFiles
} = require("../modules/dpf/factory/tracewatch-next-wave-launcher");

const projectRoot = path.resolve(__dirname, "..");
const outputDir = path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1");

const result = writeTracewatchNextWaveOutputsFromFiles({
  executionOutputPath: path.join(outputDir, "tracewatch-fill-workset-execution-v1.json"),
  postExecutionRollupPath: path.join(outputDir, "tracewatch-post-execution-rollup-v1.json"),
  humanFreezeIntakePath: path.join(outputDir, "human-freeze-intake-v1.json"),
  continueFreezeBackfillWorksetPath: path.join(outputDir, "continue-freeze-backfill-workset-v1.json"),
  reviewBatchContractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-review-batch-contract-v1.json"),
  templateContractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-decision-template-contract-v1.json"),
  fillWorksetContractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-fill-workset-contract-v1.json"),
  writebackContractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-freeze-writeback-contract-v1.json"),
  launchContractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-next-wave-launch-contract-v1.json"),
  outputDir
});

console.log(
  JSON.stringify(
    {
      schemaVersion: result.compiled.schemaVersion,
      summary: result.compiled.summary,
      outputPaths: result.outputPaths
    },
    null,
    2
  )
);
