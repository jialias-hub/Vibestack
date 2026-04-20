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

function replaceTokens(value, context) {
  if (typeof value === "string") {
    return value.replace(/\{\{([^}]+)\}\}/g, (_, key) => {
      const token = key.trim();
      return context[token] == null ? "" : String(context[token]);
    });
  }

  if (Array.isArray(value)) {
    return value.map((item) => replaceTokens(item, context));
  }

  if (value && typeof value === "object") {
    const result = {};
    for (const [key, nested] of Object.entries(value)) {
      result[key] = replaceTokens(nested, context);
    }
    return result;
  }

  return value;
}

function buildCandidateContext(layer, candidate) {
  return {
    layer,
    candidateId: candidate.candidateId || "",
    canonicalRegionKey: candidate.canonicalRegionKey || "",
    regionId: candidate.regionId || "",
    packId: candidate.packId || "",
    parentRef: candidate.parentRef || "",
    provinceName: candidate.provinceName || "",
    cityName: candidate.cityName || "",
    districtName: candidate.districtName || "",
    demandScore: candidate.demandScore || 0,
    candidateScore: candidate.candidateScore || 0
  };
}

function buildDraftEntry(layer, candidate, layerTemplates, readyStatuses) {
  const isReady = readyStatuses.has(candidate.candidateStatus);
  const context = buildCandidateContext(layer, candidate);
  const base = {
    candidateId: candidate.candidateId,
    layer,
    candidateStatus: candidate.candidateStatus,
    draftStatus: isReady ? "draft_ready" : "pending_manual_review",
    regionId: candidate.regionId || null,
    canonicalRegionKey: candidate.canonicalRegionKey || null,
    packId: candidate.packId || null,
    parentRef: candidate.parentRef || null,
    demandScore: candidate.demandScore || null,
    candidateScore: candidate.candidateScore || null,
    specialRegionType: candidate.specialRegionType || null,
    recommendedAction: candidate.recommendedAction || null,
    boundary: {
      packOnly: true,
      verifiedLocked: true,
      trRuntimeTouched: false
    }
  };

  if (!isReady) {
    return {
      ...base,
      pendingReason: "候选状态未达到 candidate_ready，需人工补齐绑定后再生成草案。",
      ruleDraft: null,
      templateDraft: null
    };
  }

  return {
    ...base,
    ruleDraft: replaceTokens(layerTemplates.ruleDraft || {}, context),
    templateDraft: replaceTokens(layerTemplates.templateDraft || {}, context)
  };
}

function compileRegionAssetDrafts(input) {
  const candidateQueue = input.candidateQueue;
  const templates = input.templates;
  const readyStatuses = new Set(
    ensureArray(input.options && input.options.readyStatuses).length > 0
      ? input.options.readyStatuses
      : ["candidate_ready"]
  );
  const layerTemplates = templates.layerTemplates || {};
  const provinceDrafts = ensureArray(candidateQueue.provinceCandidates).map((candidate) =>
    buildDraftEntry("province", candidate, layerTemplates.province || {}, readyStatuses)
  );
  const cityDrafts = ensureArray(candidateQueue.cityCandidates).map((candidate) =>
    buildDraftEntry("city", candidate, layerTemplates.city || {}, readyStatuses)
  );
  const districtDrafts = ensureArray(candidateQueue.districtBootstrapCandidates).map((candidate) =>
    buildDraftEntry("district", candidate, layerTemplates.district || {}, readyStatuses)
  );

  const allDrafts = [...provinceDrafts, ...cityDrafts, ...districtDrafts];
  const totalDraftReady = allDrafts.filter((item) => item.draftStatus === "draft_ready").length;
  const totalPendingManualReview = allDrafts.filter(
    (item) => item.draftStatus === "pending_manual_review"
  ).length;

  return {
    schemaVersion: "school_safety_region_asset_draft_output_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      candidateQueueSchemaVersion: candidateQueue.schemaVersion,
      templateSchemaVersion: templates.schemaVersion
    },
    hardRules: clone(templates.hardRules || []),
    summary: {
      provinceDraftCount: provinceDrafts.length,
      cityDraftCount: cityDrafts.length,
      districtDraftCount: districtDrafts.length,
      totalDraftReady,
      totalPendingManualReview
    },
    provinceDrafts,
    cityDrafts,
    districtDrafts
  };
}

function writeRegionAssetDrafts(outputPath, input) {
  const compiled = compileRegionAssetDrafts(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeRegionAssetDraftsFromFiles(options) {
  return writeRegionAssetDrafts(options.outputPath, {
    candidateQueue: readJson(options.candidateQueuePath),
    templates: readJson(options.templatesPath),
    options: options.compileOptions || {}
  });
}

module.exports = {
  compileRegionAssetDrafts,
  writeRegionAssetDrafts,
  writeRegionAssetDraftsFromFiles
};
