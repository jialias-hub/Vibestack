const fs = require("node:fs");
const path = require("node:path");

const { compileTracewatchReviewBatch } = require("./tracewatch-review-batch-builder");
const { compileTracewatchDecisionTemplateBundle } = require("./tracewatch-decision-template-builder");
const { compileTracewatchFillWorkset } = require("./tracewatch-fill-workset-builder");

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

function countBy(items, getter) {
  const counts = {};
  for (const item of ensureArray(items)) {
    const key = getter(item);
    if (!key) {
      continue;
    }
    counts[key] = (counts[key] || 0) + 1;
  }
  return Object.entries(counts)
    .map(([key, count]) => ({ key, count }))
    .sort((left, right) => right.count - left.count || left.key.localeCompare(right.key, "zh-CN"));
}

function compileBaselineFreezeHandoff(rollup, contract) {
  const policy = (contract && contract.baselineFreezePolicy) || {};
  const requiredWritebackStatus = policy.requiredWritebackStatus || "ready_for_baseline_freeze";
  const requiredRecommendedNextAction =
    policy.requiredRecommendedNextAction || "ready_for_tracewatch_baseline_freeze";
  const nextAction = policy.nextAction || "tracewatch_baseline_freeze_review";
  const candidates = ensureArray(
    rollup &&
      rollup.baselineFreezePrepBundle &&
      rollup.baselineFreezePrepBundle.baselineFreezeCandidates
  ).map((item, index) => ({
    handoffOrder: index + 1,
    candidateId: item.candidateId,
    bundleId: item.bundleId || null,
    layer: item.layer || null,
    displayName: item.displayName || null,
    regionIdentity: clone(item.regionIdentity || {}),
    baselineId: item.baselineId || null,
    reviewTaskId: item.reviewTaskId || null,
    decisionAt: item.decisionAt || null,
    notes: item.notes || null,
    writebackStatus: item.writebackStatus || null,
    recommendedNextAction: item.recommendedNextAction || null,
    verifiedLocked: policy.verifiedLocked !== false,
    baselineFreezeReady:
      item.writebackStatus === requiredWritebackStatus &&
      item.recommendedNextAction === requiredRecommendedNextAction,
    nextAction,
    demandScore: item.demandScore || 0,
    rerankScore: item.rerankScore || 0
  }));

  return {
    schemaVersion: "school_safety_tracewatch_baseline_freeze_handoff_v1",
    generatedAt: new Date().toISOString(),
    summary: {
      count: candidates.length,
      readyCount: candidates.filter((item) => item.baselineFreezeReady).length,
      provinceCount: candidates.filter((item) => item.layer === "province").length,
      cityCount: candidates.filter((item) => item.layer === "city").length,
      districtCount: candidates.filter((item) => item.layer === "district").length
    },
    handoffBoundary: {
      verifiedLocked: policy.verifiedLocked !== false,
      requiredWritebackStatus,
      requiredRecommendedNextAction,
      nextAction
    },
    baselineFreezeCandidates: candidates
  };
}

function compileTailClearancePlan(rollup, contract) {
  const policy = (contract && contract.tailClearancePolicy) || {};
  const actionOrder = ensureArray(policy.actionOrder);
  const candidates = ensureArray(
    rollup && rollup.tailClearanceWorkset && rollup.tailClearanceWorkset.tailCandidates
  );
  const actionBuckets = countBy(candidates, (item) => item.recommendedTailAction).sort((left, right) => {
    const leftIndex = actionOrder.indexOf(left.key);
    const rightIndex = actionOrder.indexOf(right.key);
    if (leftIndex !== -1 || rightIndex !== -1) {
      return (leftIndex === -1 ? 999 : leftIndex) - (rightIndex === -1 ? 999 : rightIndex);
    }
    return right.count - left.count || left.key.localeCompare(right.key, "zh-CN");
  });
  const blockerBuckets = countBy(candidates.flatMap((item) => ensureArray(item.blockers)), (item) => item);
  const focusBuckets = countBy(candidates.flatMap((item) => ensureArray(item.manualBackfillFocus)), (item) => item);

  return {
    schemaVersion: "school_safety_tracewatch_tail_clearance_plan_v1",
    generatedAt: new Date().toISOString(),
    summary: {
      count: candidates.length,
      awaitTracewatchDecisionCount: candidates.filter((item) => item.priorityLane === "await_tracewatch_decision").length,
      continueFreezeBackfillCount: candidates.filter((item) => item.priorityLane === "continue_freeze_backfill").length
    },
    actionBuckets,
    blockerBuckets,
    focusBuckets,
    tailCandidates: clone(candidates)
  };
}

function compileTracewatchNextWaveLaunch(input) {
  const executionOutput = input.executionOutput || {};
  const rollup = input.postExecutionRollup || {};
  const humanFreezeIntake = input.humanFreezeIntake || {};
  const continueFreezeBackfillWorkset = input.continueFreezeBackfillWorkset || {};
  const reviewBatchContract = input.reviewBatchContract || {};
  const templateContract = input.templateContract || {};
  const fillWorksetContract = input.fillWorksetContract || {};
  const writebackContract = input.writebackContract || {};
  const launchContract = input.launchContract || {};

  const rerankedNextBatch =
    (executionOutput.executionOutput && executionOutput.executionOutput.rerankedNextBatch) || {};
  const baselineFreezeHandoff = compileBaselineFreezeHandoff(rollup, launchContract);
  const tailClearancePlan = compileTailClearancePlan(rollup, launchContract);
  const nextWaveReviewBatch = compileTracewatchReviewBatch({
    nextBatchPriorityReranked: rerankedNextBatch,
    humanFreezeIntake,
    continueFreezeBackfillWorkset,
    contract: reviewBatchContract
  });
  const nextWaveDecisionTemplateBundle = compileTracewatchDecisionTemplateBundle({
    reviewBatch: nextWaveReviewBatch,
    templateContract,
    writebackContract
  });
  const nextWaveFillWorkset = compileTracewatchFillWorkset({
    templateBundle: nextWaveDecisionTemplateBundle,
    contract: fillWorksetContract
  });

  return {
    schemaVersion: "school_safety_tracewatch_next_wave_launch_bundle_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      executionOutputSchemaVersion: executionOutput.schemaVersion || null,
      postExecutionRollupSchemaVersion: rollup.schemaVersion || null,
      humanFreezeIntakeSchemaVersion: humanFreezeIntake.schemaVersion || null,
      continueFreezeBackfillWorksetSchemaVersion: continueFreezeBackfillWorkset.schemaVersion || null,
      reviewBatchContractSchemaVersion: reviewBatchContract.schemaVersion || null,
      templateContractSchemaVersion: templateContract.schemaVersion || null,
      fillWorksetContractSchemaVersion: fillWorksetContract.schemaVersion || null,
      writebackContractSchemaVersion: writebackContract.schemaVersion || null,
      launchContractSchemaVersion: launchContract.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(executionOutput.hardRules),
      ...ensureArray(rollup.hardRules),
      ...ensureArray(reviewBatchContract.hardRules),
      ...ensureArray(templateContract.hardRules),
      ...ensureArray(fillWorksetContract.hardRules),
      ...ensureArray(writebackContract.hardRules),
      ...ensureArray(launchContract.hardRules)
    ]),
    summary: {
      baselineFreezePrepCount: baselineFreezeHandoff.summary.count,
      baselineFreezeReadyCount: baselineFreezeHandoff.summary.readyCount,
      tailClearanceCount: tailClearancePlan.summary.count,
      nextWavePendingReviewCount: nextWaveReviewBatch.summary.totalPendingReviewCount,
      nextWaveTemplateCount: nextWaveDecisionTemplateBundle.summary.totalTemplateCount,
      nextWaveFillRowCount: nextWaveFillWorkset.summary.totalRowCount
    },
    rerankedNextBatchSnapshot: clone(rerankedNextBatch),
    baselineFreezeHandoff,
    tailClearancePlan,
    nextWaveReviewBatch,
    nextWaveDecisionTemplateBundle,
    nextWaveFillWorkset
  };
}

function writeTracewatchNextWaveOutputs(outputDir, input) {
  const compiled = compileTracewatchNextWaveLaunch(input);
  fs.mkdirSync(outputDir, { recursive: true });

  const nextWavePolicy = (input.launchContract && input.launchContract.nextWavePolicy) || {};
  const rerankedPath = path.join(
    outputDir,
    nextWavePolicy.rerankedOutputFileName || "next-batch-priority-reranked-post-tracewatch-v1.json"
  );
  const baselineHandoffPath = path.join(outputDir, "tracewatch-baseline-freeze-handoff-v1.json");
  const tailPlanPath = path.join(outputDir, "tracewatch-tail-clearance-plan-v1.json");
  const reviewBatchPath = path.join(
    outputDir,
    nextWavePolicy.reviewBatchFileName || "tracewatch-next-wave-review-batch-v1.json"
  );
  const templatePath = path.join(
    outputDir,
    nextWavePolicy.decisionTemplateFileName || "tracewatch-next-wave-decision-template-bundle-v1.json"
  );
  const fillWorksetPath = path.join(
    outputDir,
    nextWavePolicy.fillWorksetFileName || "tracewatch-next-wave-fill-workset-v1.json"
  );
  const launchBundlePath = path.join(outputDir, "tracewatch-next-wave-launch-bundle-v1.json");

  fs.writeFileSync(rerankedPath, `${JSON.stringify(compiled.rerankedNextBatchSnapshot, null, 2)}\n`, "utf8");
  fs.writeFileSync(baselineHandoffPath, `${JSON.stringify(compiled.baselineFreezeHandoff, null, 2)}\n`, "utf8");
  fs.writeFileSync(tailPlanPath, `${JSON.stringify(compiled.tailClearancePlan, null, 2)}\n`, "utf8");
  fs.writeFileSync(reviewBatchPath, `${JSON.stringify(compiled.nextWaveReviewBatch, null, 2)}\n`, "utf8");
  fs.writeFileSync(templatePath, `${JSON.stringify(compiled.nextWaveDecisionTemplateBundle, null, 2)}\n`, "utf8");
  fs.writeFileSync(fillWorksetPath, `${JSON.stringify(compiled.nextWaveFillWorkset, null, 2)}\n`, "utf8");
  fs.writeFileSync(launchBundlePath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");

  return {
    compiled,
    outputPaths: {
      rerankedPath,
      baselineHandoffPath,
      tailPlanPath,
      reviewBatchPath,
      templatePath,
      fillWorksetPath,
      launchBundlePath
    }
  };
}

function writeTracewatchNextWaveOutputsFromFiles(options) {
  return writeTracewatchNextWaveOutputs(options.outputDir, {
    executionOutput: readJson(options.executionOutputPath),
    postExecutionRollup: readJson(options.postExecutionRollupPath),
    humanFreezeIntake: readJson(options.humanFreezeIntakePath),
    continueFreezeBackfillWorkset: readJson(options.continueFreezeBackfillWorksetPath),
    reviewBatchContract: readJson(options.reviewBatchContractPath),
    templateContract: readJson(options.templateContractPath),
    fillWorksetContract: readJson(options.fillWorksetContractPath),
    writebackContract: readJson(options.writebackContractPath),
    launchContract: readJson(options.launchContractPath)
  });
}

if (require.main === module) {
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
}

module.exports = {
  compileBaselineFreezeHandoff,
  compileTailClearancePlan,
  compileTracewatchNextWaveLaunch,
  writeTracewatchNextWaveOutputs,
  writeTracewatchNextWaveOutputsFromFiles
};
