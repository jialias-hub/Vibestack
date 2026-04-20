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

function buildDisplayName(regionIdentity, layer) {
  if (!regionIdentity) {
    return "未知对象";
  }

  if (layer === "province") {
    return regionIdentity.provinceName || regionIdentity.regionId || "省级对象";
  }
  if (layer === "city") {
    return `${regionIdentity.provinceName || ""}${regionIdentity.cityName || regionIdentity.regionId || "城市对象"}`;
  }
  if (layer === "district") {
    return `${regionIdentity.provinceName || ""}${regionIdentity.cityName || ""}${regionIdentity.districtName || regionIdentity.regionId || "区级对象"}`;
  }

  return (
    regionIdentity.districtName ||
    regionIdentity.cityName ||
    regionIdentity.provinceName ||
    regionIdentity.regionId ||
    "未知对象"
  );
}

function toFillRow(item, index) {
  const regionIdentity = clone(item.regionIdentity || {});
  const decisionOptions = ensureArray(item.decisionOptions).map((option) => ({
    decision: option.decision,
    baselineIdRequired: Boolean(option.baselineIdRequired)
  }));

  return {
    rowId: `tracewatch_fill_row_${String(index + 1).padStart(3, "0")}`,
    candidateId: item.candidateId,
    templateId: item.templateId || null,
    displayName: buildDisplayName(regionIdentity, item.layer),
    layer: item.layer || null,
    sourceType: item.sourceType || null,
    batchId: item.batchId || null,
    batchLabel: item.batchLabel || null,
    suggestedDecision: item.suggestedDecision || null,
    suggestedReason: item.suggestedReason || null,
    decisionOptions,
    regionIdentity,
    evidenceSnapshot: clone(item.evidenceSnapshot || {}),
    editable: {
      decision: item.decision || null,
      reviewTaskId: item.reviewTaskId || null,
      baselineId: item.baselineId || null,
      decisionAt: item.decisionAt || null,
      notes: item.notes || null
    }
  };
}

function compileTracewatchFillWorkset(input) {
  const templateBundle = input.templateBundle || {};
  const contract = input.contract || {};
  const items = ensureArray(templateBundle.tracewatchDecisions);
  const fillRows = items.map((item, index) => toFillRow(item, index));

  const batchMap = new Map();
  for (const row of fillRows) {
    const key = row.batchId || "unknown_batch";
    if (!batchMap.has(key)) {
      batchMap.set(key, {
        batchId: row.batchId,
        batchLabel: row.batchLabel,
        sourceType: row.sourceType,
        rowCount: 0,
        rows: []
      });
    }

    const bucket = batchMap.get(key);
    bucket.rowCount += 1;
    bucket.rows.push(row);
  }

  const batches = [...batchMap.values()];
  const promotedCount = fillRows.filter((item) => item.sourceType === "post_bundle_promoted").length;
  const nativeReadyCount = fillRows.filter((item) => item.sourceType === "native_ready").length;

  return {
    schemaVersion: "school_safety_tracewatch_fill_workset_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      templateBundleSchemaVersion: templateBundle.schemaVersion || null,
      contractSchemaVersion: contract.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(templateBundle.hardRules),
      ...ensureArray(contract.hardRules)
    ]),
    summary: {
      totalRowCount: fillRows.length,
      batchCount: batches.length,
      postBundlePromotedRowCount: promotedCount,
      nativeReadyRowCount: nativeReadyCount
    },
    fillGuide: {
      editableFields: clone((contract.fillPolicy && contract.fillPolicy.editableFields) || []),
      displayFields: clone((contract.fillPolicy && contract.fillPolicy.displayFields) || []),
      executionHint: "填写后可直接进入 merge + execution bridge。"
    },
    batches,
    fillRows
  };
}

function writeTracewatchFillWorkset(outputPath, input) {
  const compiled = compileTracewatchFillWorkset(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeTracewatchFillWorksetFromFiles(options) {
  return writeTracewatchFillWorkset(options.outputPath, {
    templateBundle: readJson(options.templateBundlePath),
    contract: readJson(options.contractPath)
  });
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, "..");
  const outputPath = path.join(
    projectRoot,
    "modules/dpf/factory",
    "generated-region-packs-v1",
    "tracewatch-fill-workset-v1.json"
  );

  const compiled = writeTracewatchFillWorksetFromFiles({
    templateBundlePath: path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "tracewatch-decision-template-bundle-v1.json"),
    contractPath: path.join(projectRoot, "modules/dpf/factory", "tracewatch-fill-workset-contract-v1.json"),
    outputPath
  });

  console.log(
    JSON.stringify(
      {
        schemaVersion: compiled.schemaVersion,
        summary: compiled.summary,
        firstRow: compiled.fillRows[0] || null,
        outputPath
      },
      null,
      2
    )
  );
}

module.exports = {
  compileTracewatchFillWorkset,
  writeTracewatchFillWorkset,
  writeTracewatchFillWorksetFromFiles
};
