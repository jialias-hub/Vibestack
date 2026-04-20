const fs = require("node:fs");
const path = require("node:path");
const {
  compileRegionAssetDrafts
} = require("./region-asset-draft-generator");
const {
  compileRegionFactDraftBundle
} = require("./region-fact-draft-generator");
const {
  compileRegionAcceptanceAssist
} = require("./region-acceptance-assist-generator");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function dedupe(values) {
  return [...new Set(values.filter(Boolean))];
}

function collectCandidateIds(queue) {
  return dedupe([
    ...ensureArray(queue.provinceCandidates).map((item) => item.candidateId),
    ...ensureArray(queue.cityCandidates).map((item) => item.candidateId),
    ...ensureArray(queue.districtBootstrapCandidates).map((item) => item.candidateId)
  ]);
}

function collectDraftCandidateIds(assetDraftBundle) {
  return dedupe([
    ...ensureArray(assetDraftBundle.provinceDrafts).map((item) => item.candidateId),
    ...ensureArray(assetDraftBundle.cityDrafts).map((item) => item.candidateId),
    ...ensureArray(assetDraftBundle.districtDrafts).map((item) => item.candidateId)
  ]);
}

function collectFactCandidateIds(factDraftBundle) {
  return dedupe([
    ...ensureArray(factDraftBundle.provinceFactDrafts).map((item) => item.candidateId),
    ...ensureArray(factDraftBundle.cityFactDrafts).map((item) => item.candidateId),
    ...ensureArray(factDraftBundle.districtFactDrafts).map((item) => item.candidateId)
  ]);
}

function collectAssistCandidateIds(acceptanceAssistBundle) {
  return dedupe(
    ensureArray(acceptanceAssistBundle.candidateAssessments).map((item) => item.candidateId)
  );
}

function diff(source, target) {
  const targetSet = new Set(target);
  return source.filter((item) => !targetSet.has(item));
}

function buildStageSummary(candidateQueue, assetDraftBundle, factDraftBundle, acceptanceAssistBundle) {
  const candidateIds = collectCandidateIds(candidateQueue);
  const assetIds = collectDraftCandidateIds(assetDraftBundle);
  const factIds = collectFactCandidateIds(factDraftBundle);
  const assistIds = collectAssistCandidateIds(acceptanceAssistBundle);
  const candidateCount = candidateIds.length;
  const consistency = {
    candidateToAsset: candidateCount === assetIds.length,
    assetToFact: assetIds.length === factIds.length,
    factToAcceptanceAssist: factIds.length === assistIds.length,
    allStagesAligned:
      candidateCount === assetIds.length &&
      assetIds.length === factIds.length &&
      factIds.length === assistIds.length
  };

  return {
    candidateQueue: {
      candidateCount,
      summary: candidateQueue.summary || {}
    },
    assetDraft: {
      candidateCount: assetIds.length,
      summary: assetDraftBundle.summary || {}
    },
    factDraft: {
      candidateCount: factIds.length,
      summary: factDraftBundle.summary || {}
    },
    acceptanceAssist: {
      candidateCount: assistIds.length,
      summary: acceptanceAssistBundle.summary || {}
    },
    consistency,
    gaps: {
      missingInAssetDraft: diff(candidateIds, assetIds),
      missingInFactDraft: diff(assetIds, factIds),
      missingInAcceptanceAssist: diff(factIds, assistIds)
    }
  };
}

function compileFullyAutomaticRegionPipeline(input) {
  const candidateQueue = input.candidateQueue || {};
  const assetDraftTemplates = input.assetDraftTemplates || {};
  const dkbAutomationContract = input.dkbAutomationContract || {};
  const factDraftContract = input.factDraftContract || {};
  const acceptanceAssistContract = input.acceptanceAssistContract || {};

  const assetDraftBundle = compileRegionAssetDrafts({
    candidateQueue,
    templates: assetDraftTemplates
  });
  const factDraftBundle = compileRegionFactDraftBundle({
    candidateQueue,
    automationContract: dkbAutomationContract,
    draftContract: factDraftContract
  });
  const acceptanceAssistBundle = compileRegionAcceptanceAssist({
    candidateQueue,
    contract: acceptanceAssistContract
  });
  const stageSummary = buildStageSummary(
    candidateQueue,
    assetDraftBundle,
    factDraftBundle,
    acceptanceAssistBundle
  );

  return {
    schemaVersion: "school_safety_region_fully_automatic_pipeline_output_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      candidateQueueSchemaVersion: candidateQueue.schemaVersion || null,
      assetDraftTemplateSchemaVersion: assetDraftTemplates.schemaVersion || null,
      dkbAutomationContractSchemaVersion: dkbAutomationContract.schemaVersion || null,
      factDraftContractSchemaVersion: factDraftContract.schemaVersion || null,
      acceptanceAssistContractSchemaVersion: acceptanceAssistContract.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(candidateQueue.hardRules),
      ...ensureArray(assetDraftTemplates.hardRules),
      ...ensureArray(factDraftContract.hardRules),
      ...ensureArray(acceptanceAssistContract.hardRules),
      "全自动前半链路只输出候选草案，不得直接写入 verified。"
    ]),
    pipelineStatus: stageSummary.consistency.allStagesAligned
      ? "ready_for_manual_review_and_tracewatch"
      : "pipeline_inconsistent_needs_debug",
    stageSummary,
    stages: {
      candidateQueue,
      assetDraftBundle,
      factDraftBundle,
      acceptanceAssistBundle
    }
  };
}

function writeFullyAutomaticRegionPipeline(outputPath, input) {
  const compiled = compileFullyAutomaticRegionPipeline(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeFullyAutomaticRegionPipelineFromFiles(options) {
  return writeFullyAutomaticRegionPipeline(options.outputPath, {
    candidateQueue: readJson(options.candidateQueuePath),
    assetDraftTemplates: readJson(options.assetDraftTemplatesPath),
    dkbAutomationContract: readJson(options.dkbAutomationContractPath),
    factDraftContract: readJson(options.factDraftContractPath),
    acceptanceAssistContract: readJson(options.acceptanceAssistContractPath)
  });
}

module.exports = {
  compileFullyAutomaticRegionPipeline,
  writeFullyAutomaticRegionPipeline,
  writeFullyAutomaticRegionPipelineFromFiles
};
