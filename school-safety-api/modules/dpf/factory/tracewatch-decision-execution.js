const fs = require("node:fs");
const path = require("node:path");

const { compileTracewatchFreezeWriteback } = require("./tracewatch-freeze-writeback");
const { compileNextBatchPriorityReranked } = require("./next-batch-priority-reranker");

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

function isParsableDateString(value) {
  return Boolean(normalizeString(value)) && !Number.isNaN(Date.parse(value));
}

function buildDecisionOptionMap(writebackContract) {
  const map = new Map();
  for (const option of ensureArray(writebackContract && writebackContract.decisionPolicy && writebackContract.decisionPolicy.supportedDecisions)) {
    if (!option || !option.decision) {
      continue;
    }
    map.set(option.decision, option);
  }
  return map;
}

function buildRerankDecisionMap(executionContract) {
  const map = new Map();
  for (const mapping of ensureArray(executionContract && executionContract.rerankPolicy && executionContract.rerankPolicy.decisionMappings)) {
    if (!mapping || !mapping.decision) {
      continue;
    }
    map.set(mapping.decision, mapping);
  }
  return map;
}

function normalizeDecisionStatus(rawStatus, executionContract, writebackContract) {
  const pendingValues = new Set(
    ensureArray(executionContract && executionContract.validationPolicy && executionContract.validationPolicy.pendingDecisionStatusValues)
      .map((item) => (item === null ? null : String(item)))
  );
  const normalized = normalizeString(rawStatus);

  if (!normalized || pendingValues.has(normalized)) {
    return (
      writebackContract &&
      writebackContract.decisionPolicy &&
      writebackContract.decisionPolicy.defaultDecisionStatus
    ) || "tracewatch_decision_recorded";
  }

  return normalized;
}

function classifyDecisionTemplateItem(item, decisionOptionMap, executionContract, writebackContract) {
  const candidateId = normalizeString(item && item.candidateId);
  const decision = normalizeString(item && item.decision);
  const reviewTaskId = normalizeString(item && item.reviewTaskId);
  const decisionAt = normalizeString(item && item.decisionAt);
  const notes = normalizeString(item && item.notes);
  const baselineId = normalizeString(item && item.baselineId);
  const reasons = [];

  if (!candidateId) {
    reasons.push("missing_candidate_id");
  }

  if (!decision) {
    return {
      kind: "pending",
      candidateId,
      templateId: normalizeString(item && item.templateId),
      batchId: normalizeString(item && item.batchId),
      batchLabel: normalizeString(item && item.batchLabel),
      sourceType: normalizeString(item && item.sourceType),
      layer: normalizeString(item && item.layer),
      regionIdentity: clone((item && item.regionIdentity) || {}),
      suggestedDecision: normalizeString(item && item.suggestedDecision),
      suggestedReason: normalizeString(item && item.suggestedReason)
    };
  }

  const option = decisionOptionMap.get(decision);
  if (!option) {
    reasons.push("unsupported_decision");
  }

  if (!reviewTaskId) {
    reasons.push("missing_review_task_id");
  }

  if (!decisionAt) {
    reasons.push("missing_decision_at");
  } else if (
    executionContract &&
    executionContract.validationPolicy &&
    executionContract.validationPolicy.decisionAtMustBeParsableIsoLike &&
    !isParsableDateString(decisionAt)
  ) {
    reasons.push("invalid_decision_at");
  }

  if (option && option.baselineIdRequired && !baselineId) {
    reasons.push("missing_baseline_id");
  }

  if (reasons.length > 0) {
    return {
      kind: "invalid",
      candidateId,
      templateId: normalizeString(item && item.templateId),
      decision,
      reviewTaskId,
      baselineId,
      decisionAt,
      reasons,
      raw: clone(item || null)
    };
  }

  return {
    kind: "valid",
    candidateId,
    templateId: normalizeString(item && item.templateId),
    decision,
    decisionStatus: normalizeDecisionStatus(item && item.decisionStatus, executionContract, writebackContract),
    reviewTaskId,
    baselineId: option && option.baselineIdRequired ? baselineId : null,
    notes,
    decisionAt,
    batchId: normalizeString(item && item.batchId),
    batchLabel: normalizeString(item && item.batchLabel),
    sourceType: normalizeString(item && item.sourceType),
    layer: normalizeString(item && item.layer),
    regionIdentity: clone((item && item.regionIdentity) || {}),
    suggestedDecision: normalizeString(item && item.suggestedDecision),
    suggestedReason: normalizeString(item && item.suggestedReason),
    freezeBoundary: clone((item && item.freezeBoundary) || {})
  };
}

function compileValidatedTracewatchDecisionBundle(input) {
  const templateBundle = input.templateBundle || {};
  const executionContract = input.executionContract || {};
  const writebackContract = input.writebackContract || {};
  const decisionOptionMap = buildDecisionOptionMap(writebackContract);
  const items = ensureArray(templateBundle.tracewatchDecisions);

  const valid = [];
  const invalid = [];
  const pending = [];

  for (const item of items) {
    const classified = classifyDecisionTemplateItem(item, decisionOptionMap, executionContract, writebackContract);
    if (classified.kind === "valid") {
      valid.push(classified);
      continue;
    }
    if (classified.kind === "invalid") {
      invalid.push(classified);
      continue;
    }
    pending.push(classified);
  }

  const readyCount = valid.filter((item) => item.decision === "freeze_baseline_ready").length;
  const continueCount = valid.filter((item) => item.decision === "continue_freeze").length;
  const executionStatus =
    invalid.length > 0
      ? "blocked_by_invalid_filled_decisions"
      : valid.length === 0
        ? "waiting_for_tracewatch_fill"
        : pending.length > 0
          ? "partial_writeback_ready"
          : "all_filled_writeback_ready";

  return {
    schemaVersion: "school_safety_tracewatch_decision_bundle_v1",
    generatedAt: new Date().toISOString(),
    templateMode: false,
    sourceRefs: {
      templateBundleSchemaVersion: templateBundle.schemaVersion || null,
      executionContractSchemaVersion: executionContract.schemaVersion || null,
      writebackContractSchemaVersion: writebackContract.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(templateBundle.hardRules),
      ...ensureArray(executionContract.hardRules),
      ...ensureArray(writebackContract.hardRules)
    ]),
    summary: {
      totalTemplateCount: items.length,
      validFilledDecisionCount: valid.length,
      invalidFilledDecisionCount: invalid.length,
      pendingDecisionCount: pending.length,
      readyDecisionCount: readyCount,
      continueDecisionCount: continueCount,
      executionStatus
    },
    tracewatchDecisions: valid,
    invalidTracewatchDecisions: invalid,
    pendingTracewatchDecisions: pending
  };
}

function buildTracewatchFreezeResults(validatedBundle, executionContract) {
  const rerankDecisionMap = buildRerankDecisionMap(executionContract);
  const decisions = ensureArray(validatedBundle.tracewatchDecisions)
    .map((item) => {
      const mapping = rerankDecisionMap.get(item.decision);
      if (!mapping) {
        return null;
      }

      return {
        candidateId: item.candidateId,
        decision: mapping.rerankDecision,
        reviewStatus: mapping.reviewStatus || null,
        confidence: Number.isFinite(mapping.confidence) ? mapping.confidence : 1,
        notes: item.notes || null,
        baselineId: item.baselineId || null,
        decisionAt: item.decisionAt,
        reviewTaskId: item.reviewTaskId
      };
    })
    .filter(Boolean);

  return {
    schemaVersion: "school_safety_tracewatch_freeze_results_v1",
    reviewedAt: new Date().toISOString(),
    source: "tracewatch_decision_execution_bridge",
    decisions
  };
}

function compileTracewatchDecisionExecution(input) {
  const draftBundleOutput = input.draftBundleOutput || {};
  const nextBatchOutput = input.nextBatchOutput || {};
  const templateBundle = input.templateBundle || {};
  const executionContract = input.executionContract || {};
  const writebackContract = input.writebackContract || {};

  const validatedDecisionBundle = compileValidatedTracewatchDecisionBundle({
    templateBundle,
    executionContract,
    writebackContract
  });
  const executionStatus = validatedDecisionBundle.summary.executionStatus;
  const executable = executionStatus === "partial_writeback_ready" || executionStatus === "all_filled_writeback_ready";

  const tracewatchFreezeResults = executable
    ? buildTracewatchFreezeResults(validatedDecisionBundle, executionContract)
    : null;
  const writebackOutput = executable
    ? compileTracewatchFreezeWriteback({
        draftBundleOutput,
        nextBatchOutput,
        tracewatchDecisionBundle: validatedDecisionBundle,
        contract: writebackContract
      })
    : null;
  const rerankedNextBatch = executable
    ? compileNextBatchPriorityReranked({
        nextBatchDraftBundles: nextBatchOutput,
        tracewatchFreezeResults
      })
    : null;

  return {
    schemaVersion: "school_safety_tracewatch_decision_execution_output_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      draftBundleSchemaVersion: draftBundleOutput.schemaVersion || null,
      nextBatchSchemaVersion: nextBatchOutput.schemaVersion || null,
      templateBundleSchemaVersion: templateBundle.schemaVersion || null,
      executionContractSchemaVersion: executionContract.schemaVersion || null,
      writebackContractSchemaVersion: writebackContract.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(draftBundleOutput.hardRules),
      ...ensureArray(nextBatchOutput.hardRules),
      ...ensureArray(templateBundle.hardRules),
      ...ensureArray(executionContract.hardRules),
      ...ensureArray(writebackContract.hardRules),
      "决策执行桥只把已填模板转换成正式回写产物，不得自动写入 verified。"
    ]),
    summary: {
      executionStatus,
      totalTemplateCount: validatedDecisionBundle.summary.totalTemplateCount,
      validFilledDecisionCount: validatedDecisionBundle.summary.validFilledDecisionCount,
      invalidFilledDecisionCount: validatedDecisionBundle.summary.invalidFilledDecisionCount,
      pendingDecisionCount: validatedDecisionBundle.summary.pendingDecisionCount,
      executedDecisionCount: executable ? validatedDecisionBundle.summary.validFilledDecisionCount : 0,
      readyDecisionCount: validatedDecisionBundle.summary.readyDecisionCount,
      continueDecisionCount: validatedDecisionBundle.summary.continueDecisionCount
    },
    executionBoundary: clone(executionContract.boundary || writebackContract.boundary || {}),
    validatedDecisionBundle,
    tracewatchFreezeResults,
    writebackOutput,
    rerankedNextBatch
  };
}

function writeTracewatchDecisionExecution(outputPath, input) {
  const compiled = compileTracewatchDecisionExecution(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeTracewatchDecisionExecutionFromFiles(options) {
  return writeTracewatchDecisionExecution(options.outputPath, {
    draftBundleOutput: readJson(options.draftBundlePath),
    nextBatchOutput: readJson(options.nextBatchPath),
    templateBundle: readJson(options.templateBundlePath),
    executionContract: readJson(options.executionContractPath),
    writebackContract: readJson(options.writebackContractPath)
  });
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, "..");
  const outputPath = path.join(
    projectRoot,
    "modules/dpf/factory",
    "generated-region-packs-v1",
    "tracewatch-decision-execution-v1.json"
  );

  const compiled = writeTracewatchDecisionExecutionFromFiles({
    draftBundlePath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "region-draft-bundle-output-v1.json"),
    nextBatchPath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "next-batch-draft-bundles-v1.json"),
    templateBundlePath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-decision-template-bundle-v1.json"),
    executionContractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-decision-execution-contract-v1.json"),
    writebackContractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-freeze-writeback-contract-v1.json"),
    outputPath
  });

  console.log(
    JSON.stringify(
      {
        schemaVersion: compiled.schemaVersion,
        summary: compiled.summary,
        outputPath
      },
      null,
      2
    )
  );
}

module.exports = {
  compileValidatedTracewatchDecisionBundle,
  buildTracewatchFreezeResults,
  compileTracewatchDecisionExecution,
  writeTracewatchDecisionExecution,
  writeTracewatchDecisionExecutionFromFiles
};
