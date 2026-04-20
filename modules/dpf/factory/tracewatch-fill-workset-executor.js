const fs = require("node:fs");
const path = require("node:path");

const { compileTracewatchDecisionExecution } = require("./tracewatch-decision-execution");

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

function buildFillRowIndex(fillWorkset) {
  const map = new Map();
  for (const row of ensureArray(fillWorkset && fillWorkset.fillRows)) {
    const candidateId = normalizeString(row && row.candidateId);
    if (!candidateId) {
      continue;
    }
    map.set(candidateId, row);
  }
  return map;
}

function applyFillRowToTemplateItem(item, row) {
  const copied = clone(item);
  if (!row || !row.editable) {
    return copied;
  }

  copied.decision = row.editable.decision ?? copied.decision ?? null;
  copied.reviewTaskId = row.editable.reviewTaskId ?? copied.reviewTaskId ?? null;
  copied.baselineId = row.editable.baselineId ?? copied.baselineId ?? null;
  copied.decisionAt = row.editable.decisionAt ?? copied.decisionAt ?? null;
  copied.notes = row.editable.notes ?? copied.notes ?? null;
  return copied;
}

function mergeTracewatchFillWorksetIntoTemplate(input) {
  const templateBundle = input.templateBundle || {};
  const fillWorkset = input.fillWorkset || {};
  const fillRowIndex = buildFillRowIndex(fillWorkset);

  const mergedItems = ensureArray(templateBundle.tracewatchDecisions).map((item) =>
    applyFillRowToTemplateItem(item, fillRowIndex.get(item.candidateId))
  );

  const touchedCount = mergedItems.filter((item) => {
    return Boolean(
      item.decision ||
      item.reviewTaskId ||
      item.baselineId ||
      item.decisionAt ||
      item.notes
    );
  }).length;

  return {
    schemaVersion: "school_safety_tracewatch_decision_bundle_v1",
    generatedAt: new Date().toISOString(),
    templateMode: false,
    sourceRefs: {
      templateBundleSchemaVersion: templateBundle.schemaVersion || null,
      fillWorksetSchemaVersion: fillWorkset.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(templateBundle.hardRules),
      ...ensureArray(fillWorkset.hardRules)
    ]),
    summary: {
      totalTemplateCount: mergedItems.length,
      touchedTemplateCount: touchedCount
    },
    tracewatchDecisions: mergedItems
  };
}

function compileTracewatchFillWorksetExecution(input) {
  const draftBundleOutput = input.draftBundleOutput || {};
  const nextBatchOutput = input.nextBatchOutput || {};
  const templateBundle = input.templateBundle || {};
  const fillWorkset = input.fillWorkset || {};
  const executionContract = input.executionContract || {};
  const writebackContract = input.writebackContract || {};

  const mergedTemplateBundle = mergeTracewatchFillWorksetIntoTemplate({
    templateBundle,
    fillWorkset
  });
  const executionOutput = compileTracewatchDecisionExecution({
    draftBundleOutput,
    nextBatchOutput,
    templateBundle: mergedTemplateBundle,
    executionContract,
    writebackContract
  });

  return {
    schemaVersion: "school_safety_tracewatch_fill_workset_execution_output_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      draftBundleSchemaVersion: draftBundleOutput.schemaVersion || null,
      nextBatchSchemaVersion: nextBatchOutput.schemaVersion || null,
      templateBundleSchemaVersion: templateBundle.schemaVersion || null,
      fillWorksetSchemaVersion: fillWorkset.schemaVersion || null,
      executionContractSchemaVersion: executionContract.schemaVersion || null,
      writebackContractSchemaVersion: writebackContract.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(templateBundle.hardRules),
      ...ensureArray(fillWorkset.hardRules),
      ...ensureArray(executionOutput.hardRules),
      "批量填写执行入口只消费 fill workset，不接受绕过模板的野生 decision 输入。"
    ]),
    summary: {
      mergedTouchedTemplateCount: mergedTemplateBundle.summary.touchedTemplateCount,
      executionStatus: executionOutput.summary.executionStatus,
      validFilledDecisionCount: executionOutput.summary.validFilledDecisionCount,
      invalidFilledDecisionCount: executionOutput.summary.invalidFilledDecisionCount,
      pendingDecisionCount: executionOutput.summary.pendingDecisionCount,
      executedDecisionCount: executionOutput.summary.executedDecisionCount
    },
    mergedTemplateBundle,
    executionOutput
  };
}

function writeTracewatchFillWorksetExecution(outputPath, input) {
  const compiled = compileTracewatchFillWorksetExecution(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeTracewatchFillWorksetExecutionFromFiles(options) {
  return writeTracewatchFillWorksetExecution(options.outputPath, {
    draftBundleOutput: readJson(options.draftBundlePath),
    nextBatchOutput: readJson(options.nextBatchPath),
    templateBundle: readJson(options.templateBundlePath),
    fillWorkset: readJson(options.fillWorksetPath),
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
    "tracewatch-fill-workset-execution-v1.json"
  );

  const compiled = writeTracewatchFillWorksetExecutionFromFiles({
    draftBundlePath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "region-draft-bundle-output-v1.json"),
    nextBatchPath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "next-batch-draft-bundles-v1.json"),
    templateBundlePath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-decision-template-bundle-v1.json"),
    fillWorksetPath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-fill-workset-v1.json"),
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
  mergeTracewatchFillWorksetIntoTemplate,
  compileTracewatchFillWorksetExecution,
  writeTracewatchFillWorksetExecution,
  writeTracewatchFillWorksetExecutionFromFiles
};
