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

function toTemplateId(candidateId) {
  return `tracewatch_decision_${String(candidateId || "unknown")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase()}`;
}

function buildDecisionOptions(writebackContract) {
  return ensureArray(
    writebackContract &&
      writebackContract.decisionPolicy &&
      writebackContract.decisionPolicy.supportedDecisions
  ).map((item) => ({
    decision: item.decision,
    baselineIdRequired: Boolean(item.baselineIdRequired),
    writebackStatus: item.writebackStatus || null,
    draftBundleAction: item.draftBundleAction || null,
    nextBatchLane: item.nextBatchLane || null
  }));
}

function buildSuggestedReason(item) {
  if (item.sourceType === "post_bundle_promoted") {
    return "post_bundle_promoted_ready";
  }
  if (item.sourceType === "native_ready") {
    return "native_ready_candidate";
  }
  return "tracewatch_candidate_review";
}

function buildDecisionTemplateItem(item, decisionOptions, templateContract) {
  const templatePolicy = (templateContract && templateContract.templatePolicy) || {};
  const defaultSuggestedDecision = templatePolicy.defaultSuggestedDecision || "freeze_baseline_ready";

  return {
    templateId: toTemplateId(item.candidateId),
    candidateId: item.candidateId,
    decision: null,
    decisionStatus: templatePolicy.defaultDecisionStatus || "pending_tracewatch_review_fill",
    reviewTaskId: null,
    baselineId: null,
    notes: null,
    decisionAt: null,
    batchId: item.batchId || null,
    batchLabel: item.batchLabel || null,
    sourceType: item.sourceType || null,
    layer: item.layer || null,
    regionIdentity: clone(item.regionIdentity || {}),
    suggestedDecision: defaultSuggestedDecision,
    suggestedReason: buildSuggestedReason(item),
    decisionOptions: clone(decisionOptions),
    checklist: clone(item.checklist || []),
    evidenceSnapshot: clone(item.evidenceSnapshot || {}),
    freezeBoundary: clone(item.freezeBoundary || templateContract.boundary || {})
  };
}

function compileTracewatchDecisionTemplateBundle(input) {
  const reviewBatch = input.reviewBatch || {};
  const templateContract = input.templateContract || {};
  const writebackContract = input.writebackContract || {};
  const decisionOptions = buildDecisionOptions(writebackContract);
  const items = ensureArray(reviewBatch.reviewBatchItems).map((item) =>
    buildDecisionTemplateItem(item, decisionOptions, templateContract)
  );
  const promoted = items.filter((item) => item.sourceType === "post_bundle_promoted");
  const nativeReady = items.filter((item) => item.sourceType === "native_ready");

  return {
    schemaVersion: "school_safety_tracewatch_decision_bundle_v1",
    generatedAt: new Date().toISOString(),
    templateMode: true,
    sourceRefs: {
      reviewBatchSchemaVersion: reviewBatch.schemaVersion || null,
      templateContractSchemaVersion: templateContract.schemaVersion || null,
      writebackContractSchemaVersion: writebackContract.schemaVersion || null
    },
    hardRules: [
      ...new Set([
        ...ensureArray(reviewBatch.hardRules),
        ...ensureArray(templateContract.hardRules),
        ...ensureArray(writebackContract.hardRules)
      ])
    ],
    summary: {
      totalTemplateCount: items.length,
      postBundlePromotedTemplateCount: promoted.length,
      nativeReadyTemplateCount: nativeReady.length
    },
    fillGuide: {
      requiredFields: clone(
        (templateContract && templateContract.templatePolicy && templateContract.templatePolicy.requiredFields) || []
      ),
      suggestedDecisionIsAdvisoryOnly: true,
      writebackCompatible: true
    },
    tracewatchDecisions: items
  };
}

function writeTracewatchDecisionTemplateBundle(outputPath, input) {
  const compiled = compileTracewatchDecisionTemplateBundle(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeTracewatchDecisionTemplateBundleFromFiles(options) {
  return writeTracewatchDecisionTemplateBundle(options.outputPath, {
    reviewBatch: readJson(options.reviewBatchPath),
    templateContract: readJson(options.templateContractPath),
    writebackContract: readJson(options.writebackContractPath)
  });
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, "..");
  const outputPath = path.join(
    projectRoot,
    "modules/dpf/factory",
    "generated-region-packs-v1",
    "tracewatch-decision-template-bundle-v1.json"
  );
  const compiled = writeTracewatchDecisionTemplateBundleFromFiles({
    reviewBatchPath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-review-batch-v1.json"),
    templateContractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-decision-template-contract-v1.json"),
    writebackContractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-freeze-writeback-contract-v1.json"),
    outputPath
  });

  console.log(
    JSON.stringify(
      {
        schemaVersion: compiled.schemaVersion,
        templateMode: compiled.templateMode,
        summary: compiled.summary,
        firstDecisionTemplate: compiled.tracewatchDecisions[0] || null,
        outputPath
      },
      null,
      2
    )
  );
}

module.exports = {
  compileTracewatchDecisionTemplateBundle,
  writeTracewatchDecisionTemplateBundle,
  writeTracewatchDecisionTemplateBundleFromFiles
};
