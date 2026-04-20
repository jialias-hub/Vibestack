const fs = require("node:fs");
const path = require("node:path");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function dedupe(values) {
  return [...new Set(ensureArray(values).filter(Boolean))];
}

function normalizeString(value) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function buildDisplayName(identity, layer) {
  if (!identity) {
    return "未知对象";
  }
  if (layer === "province") {
    return identity.provinceName || identity.regionId || "省级对象";
  }
  if (layer === "city") {
    return `${identity.provinceName || ""}${identity.cityName || identity.regionId || "城市对象"}`;
  }
  if (layer === "district") {
    return `${identity.provinceName || ""}${identity.cityName || ""}${identity.districtName || identity.regionId || "区级对象"}`;
  }
  return identity.districtName || identity.cityName || identity.provinceName || identity.regionId || "未知对象";
}

function indexByCandidateId(entries) {
  const map = new Map();
  for (const entry of ensureArray(entries)) {
    if (entry && entry.candidateId) {
      map.set(entry.candidateId, entry);
    }
  }
  return map;
}

function toBaselineFreezeItem(entry, writebackEntry, index) {
  const identity = clone(entry.regionIdentity || {});
  const writeback = clone((writebackEntry && writebackEntry.tracewatchWriteback) || entry.tracewatchWriteback || {});

  return {
    freezeOrder: index + 1,
    candidateId: entry.candidateId,
    bundleId: entry.bundleId || null,
    layer: entry.layer || null,
    displayName: buildDisplayName(identity, entry.layer),
    regionIdentity: identity,
    baselineId: writeback.baselineId || null,
    reviewTaskId: writeback.reviewTaskId || null,
    decisionAt: writeback.decisionAt || null,
    notes: writeback.notes || null,
    writebackStatus: writeback.writebackStatus || null,
    recommendedNextAction: writeback.recommendedNextAction || null,
    demandScore: entry.demandScore || 0,
    rerankScore: entry.rerankScore || 0,
    tracewatchDecision: clone(entry.tracewatchDecision || null)
  };
}

function resolveTailAction(entry) {
  if (entry.priorityLane === "await_tracewatch_decision") {
    return "re_enter_tracewatch_review";
  }
  if (entry.priorityLane === "continue_freeze_backfill") {
    return (entry.tracewatchReadiness && entry.tracewatchReadiness.recommendedNextAction) || entry.nextAction || "continue_freeze_and_iterate";
  }
  return "manual_followup";
}

function collectTailFocus(entry) {
  return dedupe([
    ...ensureArray(entry.manualBackfillFocus),
    ...ensureArray(entry.tracewatchReadiness && entry.tracewatchReadiness.manualBackfillFocus)
  ]);
}

function toTailItem(entry, index) {
  const identity = clone(entry.regionIdentity || {});
  return {
    tailOrder: index + 1,
    candidateId: entry.candidateId,
    bundleId: entry.bundleId || null,
    layer: entry.layer || null,
    priorityLane: entry.priorityLane || null,
    priorityStatus: entry.priorityStatus || null,
    displayName: buildDisplayName(identity, entry.layer),
    regionIdentity: identity,
    handoffStatus: entry.handoffStatus || null,
    nextAction: entry.nextAction || null,
    recommendedTailAction: resolveTailAction(entry),
    blockers: clone(entry.blockers || []),
    warnings: clone(entry.warnings || []),
    manualBackfillFocus: collectTailFocus(entry),
    recommendationSuggestion: entry.recommendationSuggestion || null,
    tracewatchReadiness: clone(entry.tracewatchReadiness || null),
    demandScore: entry.demandScore || 0,
    rerankScore: entry.rerankScore || 0
  };
}

function compileTracewatchPostExecutionRollup(input) {
  const executionOutput = input.executionOutput || {};
  const contract = input.contract || {};
  const reranked = (executionOutput.executionOutput && executionOutput.executionOutput.rerankedNextBatch) || {};
  const writeback = (executionOutput.executionOutput && executionOutput.executionOutput.writebackOutput) || {};
  const lanes = reranked.lanes || {};
  const nextBatchWritebackIndex = indexByCandidateId(
    writeback.nextBatchWriteback && writeback.nextBatchWriteback.nextBatchDraftBundles
  );

  const baselineEntries = ensureArray(lanes.advanceNextWave).map((entry, index) =>
    toBaselineFreezeItem(entry, nextBatchWritebackIndex.get(entry.candidateId), index)
  );
  const awaitEntries = ensureArray(lanes.awaitTracewatchDecision).map((entry, index) =>
    toTailItem(entry, index)
  );
  const continueEntries = ensureArray(lanes.continueFreezeBackfill).map((entry, index) =>
    toTailItem(entry, awaitEntries.length + index)
  );
  const tailEntries = [...awaitEntries, ...continueEntries];

  return {
    schemaVersion: "school_safety_tracewatch_post_execution_rollup_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      executionOutputSchemaVersion: executionOutput.schemaVersion || null,
      rerankSchemaVersion: reranked.schemaVersion || null,
      writebackSchemaVersion: writeback.schemaVersion || null,
      contractSchemaVersion: contract.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(executionOutput.hardRules),
      ...ensureArray(contract.hardRules)
    ]),
    summary: {
      executedDecisionCount: executionOutput.summary ? executionOutput.summary.executedDecisionCount || 0 : 0,
      baselineFreezePrepCount: baselineEntries.length,
      tailClearanceCount: tailEntries.length,
      awaitTracewatchDecisionCount: awaitEntries.length,
      continueFreezeBackfillCount: continueEntries.length
    },
    baselineFreezePrepBundle: {
      schemaVersion: "school_safety_tracewatch_baseline_freeze_prep_bundle_v1",
      generatedAt: new Date().toISOString(),
      summary: {
        count: baselineEntries.length,
        provinceCount: baselineEntries.filter((item) => item.layer === "province").length,
        cityCount: baselineEntries.filter((item) => item.layer === "city").length,
        districtCount: baselineEntries.filter((item) => item.layer === "district").length
      },
      baselineFreezeCandidates: baselineEntries
    },
    tailClearanceWorkset: {
      schemaVersion: "school_safety_tracewatch_tail_clearance_workset_v1",
      generatedAt: new Date().toISOString(),
      summary: {
        count: tailEntries.length,
        awaitTracewatchDecisionCount: awaitEntries.length,
        continueFreezeBackfillCount: continueEntries.length
      },
      tailCandidates: tailEntries
    }
  };
}

function writeTracewatchPostExecutionOutputs(outputDir, input) {
  const compiled = compileTracewatchPostExecutionRollup(input);
  fs.mkdirSync(outputDir, { recursive: true });

  const rollupPath = path.join(outputDir, "tracewatch-post-execution-rollup-v1.json");
  const baselinePath = path.join(outputDir, "tracewatch-baseline-freeze-prep-bundle-v1.json");
  const tailPath = path.join(outputDir, "tracewatch-tail-clearance-workset-v1.json");

  fs.writeFileSync(rollupPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  fs.writeFileSync(baselinePath, `${JSON.stringify(compiled.baselineFreezePrepBundle, null, 2)}\n`, "utf8");
  fs.writeFileSync(tailPath, `${JSON.stringify(compiled.tailClearanceWorkset, null, 2)}\n`, "utf8");

  return {
    compiled,
    outputPaths: {
      rollupPath,
      baselinePath,
      tailPath
    }
  };
}

function writeTracewatchPostExecutionOutputsFromFiles(options) {
  return writeTracewatchPostExecutionOutputs(options.outputDir, {
    executionOutput: readJson(options.executionOutputPath),
    contract: readJson(options.contractPath)
  });
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, "..");
  const outputDir = path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1");
  const result = writeTracewatchPostExecutionOutputsFromFiles({
    executionOutputPath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-fill-workset-execution-v1.json"),
    contractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-post-execution-contract-v1.json"),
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
}

module.exports = {
  compileTracewatchPostExecutionRollup,
  writeTracewatchPostExecutionOutputs,
  writeTracewatchPostExecutionOutputsFromFiles
};
