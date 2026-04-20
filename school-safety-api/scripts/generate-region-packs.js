const path = require("node:path");
const fs = require("node:fs");
const {
  writeCompiledBatchFromConfig
} = require("../modules/dpf/factory/region-pack-generator");
const {
  writeDkbRegionCandidateQueue
} = require("../modules/dpf/factory/dkb-region-candidate-generator");

const projectRoot = path.resolve(__dirname, "..");
const inputPath = path.join(projectRoot, "modules/dpf/factory", "region-pack-batch-input-v1.json");
const outputDir = path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1");
const dkbDemandSignalsPath = path.join(projectRoot, "modules/dkb", "activity-demand-signals-v1.json");
const acceptanceWritebackPath = path.join(
  projectRoot,
  "modules/dpf/factory",
  "region-pack-acceptance-writeback-v1.json"
);
const dkbAutomationContractPath = path.join(
  projectRoot,
  "modules/dpf/factory",
  "dkb-automation-contract-v1.json"
);

const config = JSON.parse(fs.readFileSync(inputPath, "utf8"));

if (fs.existsSync(dkbDemandSignalsPath)) {
  const dkbSignals = JSON.parse(fs.readFileSync(dkbDemandSignalsPath, "utf8"));

  config.demandSignals = {
    sourceFileName: dkbSignals.sourceFileName,
    combinedProvinceRank: dkbSignals.combinedProvinceRank || [],
    combinedCityRank: dkbSignals.combinedCityRank || []
  };
}

if (fs.existsSync(acceptanceWritebackPath)) {
  config.acceptanceWriteback = JSON.parse(fs.readFileSync(acceptanceWritebackPath, "utf8"));
}

const compiled = writeCompiledBatchFromConfig(config, outputDir);
let candidateQueue = null;

if (fs.existsSync(dkbDemandSignalsPath) && fs.existsSync(dkbAutomationContractPath)) {
  candidateQueue = writeDkbRegionCandidateQueue(
    path.join(outputDir, "dkb-candidate-queue-v1.json"),
    {
      demandSignals: JSON.parse(fs.readFileSync(dkbDemandSignalsPath, "utf8")),
      batchConfig: config,
      contract: JSON.parse(fs.readFileSync(dkbAutomationContractPath, "utf8"))
    }
  );
}

console.log(
  JSON.stringify(
    {
      schemaVersion: compiled.schemaVersion,
      generatedAt: compiled.generatedAt,
      packCount: compiled.packCount,
      upgradeQueueCount: compiled.upgradeQueue.length,
      demandSignalsSource: fs.existsSync(dkbDemandSignalsPath)
        ? path.relative(projectRoot, dkbDemandSignalsPath)
        : path.relative(projectRoot, inputPath),
      dkbCandidateQueue: candidateQueue
        ? {
            provinceCandidateCount: candidateQueue.summary.provinceCandidateCount,
            cityCandidateCount: candidateQueue.summary.cityCandidateCount,
            districtBootstrapCandidateCount: candidateQueue.summary.districtBootstrapCandidateCount,
            readyCount: candidateQueue.summary.readyCount,
            outputPath: path.join(outputDir, "dkb-candidate-queue-v1.json")
          }
        : null,
      acceptanceWritebackSource: fs.existsSync(acceptanceWritebackPath)
        ? path.relative(projectRoot, acceptanceWritebackPath)
        : null,
      outputDir
    },
    null,
    2
  )
);
