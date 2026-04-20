const path = require("node:path");
const {
  writeFullyAutomaticRegionPipelineFromFiles
} = require("../modules/dpf/factory/region-pack-fully-automatic-pipeline");

const projectRoot = path.resolve(__dirname, "..");
const outputPath = path.join(
  projectRoot,
  "modules/dpf/factory",
  "generated-region-packs-v1",
  "fully-automatic-region-drafts-v1.json"
);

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

console.log(
  JSON.stringify(
    {
      schemaVersion: compiled.schemaVersion,
      pipelineStatus: compiled.pipelineStatus,
      summary: {
        candidateCount: compiled.stageSummary.candidateQueue.candidateCount,
        assetDraftCount: compiled.stageSummary.assetDraft.candidateCount,
        factDraftCount: compiled.stageSummary.factDraft.candidateCount,
        acceptanceAssistCount: compiled.stageSummary.acceptanceAssist.candidateCount,
        allStagesAligned: compiled.stageSummary.consistency.allStagesAligned
      },
      outputPath
    },
    null,
    2
  )
);
