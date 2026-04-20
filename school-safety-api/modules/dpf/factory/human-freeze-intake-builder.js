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

function toIntakeId(candidateId) {
  return `freeze_intake_${String(candidateId || "unknown")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase()}`;
}

function normalizeSectionStatuses(bundle) {
  return {
    assetDraft: bundle && bundle.sectionStatuses ? bundle.sectionStatuses.assetDraft || "unknown" : "unknown",
    factDraft: bundle && bundle.sectionStatuses ? bundle.sectionStatuses.factDraft || "unknown" : "unknown",
    acceptanceAssist:
      bundle && bundle.sectionStatuses ? bundle.sectionStatuses.acceptanceAssist || "unknown" : "unknown"
  };
}

function pickLane(bundle, contract) {
  const lanePolicy = (contract && contract.lanePolicy) || {};
  const statuses = normalizeSectionStatuses(bundle);
  const tracewatchReadiness = bundle && bundle.tracewatchReadiness ? bundle.tracewatchReadiness : null;
  if (tracewatchReadiness && tracewatchReadiness.status === "ready_for_tracewatch_candidate_review") {
    return lanePolicy.readyLane || "tracewatch_candidate_review";
  }
  const isReadyStatus = ensureArray(lanePolicy.readyHandoffStatuses).includes(bundle.handoffStatus);
  const isReadySuggestion = ensureArray(lanePolicy.readyAcceptanceSuggestions).includes(
    statuses.acceptanceAssist
  );
  return isReadyStatus && isReadySuggestion
    ? lanePolicy.readyLane || "tracewatch_candidate_review"
    : lanePolicy.followupLane || "manual_followup_review";
}

function buildRiskFlags(bundle, contract) {
  const riskPolicy = (contract && contract.riskPolicy) || {};
  const statuses = normalizeSectionStatuses(bundle);
  const tracewatchReadiness = bundle && bundle.tracewatchReadiness ? bundle.tracewatchReadiness : null;
  const flags = [];

  if (ensureArray(bundle.missingSections).length > 0) {
    flags.push("missing_sections");
  }

  if (ensureArray(riskPolicy.manualReviewAssetStatuses).includes(statuses.assetDraft)) {
    flags.push("asset_manual_review_needed");
  }

  if (ensureArray(riskPolicy.manualReviewFactStatuses).includes(statuses.factDraft)) {
    flags.push("fact_manual_review_needed");
  }

  if (
    (!tracewatchReadiness || tracewatchReadiness.status !== "ready_for_tracewatch_candidate_review") &&
    statuses.acceptanceAssist !== "suggest_ready_for_tracewatch"
  ) {
    flags.push("acceptance_not_ready");
  }

  return dedupe(flags);
}

function buildChecklist(lane, contract) {
  const templates = (contract && contract.checklistTemplates) || {};
  const common = ensureArray(templates.common);
  const laneSpecific =
    lane === ((contract && contract.lanePolicy && contract.lanePolicy.readyLane) || "tracewatch_candidate_review")
      ? ensureArray(templates.readyLane)
      : ensureArray(templates.followupLane);
  return dedupe([...common, ...laneSpecific]);
}

function buildIntakeItem(bundle, contract) {
  const lane = pickLane(bundle, contract);
  const riskFlags = buildRiskFlags(bundle, contract);
  const isReadyLane =
    lane === ((contract && contract.lanePolicy && contract.lanePolicy.readyLane) || "tracewatch_candidate_review");
  const statuses = normalizeSectionStatuses(bundle);
  const acceptanceRecommendation =
    bundle &&
    bundle.sections &&
    bundle.sections.acceptanceAssist &&
    bundle.sections.acceptanceAssist.recommendation
      ? clone(bundle.sections.acceptanceAssist.recommendation)
      : null;
  const tracewatchReadiness = bundle && bundle.tracewatchReadiness ? clone(bundle.tracewatchReadiness) : null;

  return {
    intakeId: toIntakeId(bundle.candidateId),
    candidateId: bundle.candidateId,
    bundleId: bundle.bundleId || null,
    lane,
    layer: bundle.layer || "unknown",
    intakeStatus: isReadyLane
      ? "ready_for_tracewatch_freeze_review"
      : "needs_followup_before_freeze_review",
    nextAction: isReadyLane
      ? (contract && contract.actionPolicy && contract.actionPolicy.readyAction) ||
        "open_tracewatch_freeze_review"
      : (contract && contract.actionPolicy && contract.actionPolicy.followupAction) ||
        "continue_freeze_and_backfill",
    regionIdentity: clone(bundle.regionIdentity || {}),
    sectionStatuses: statuses,
    acceptanceRecommendation,
    riskFlags,
    missingSections: ensureArray(bundle.missingSections),
    checklist: buildChecklist(lane, contract),
    freezeBoundary: clone(contract.boundary || {}),
    tracewatchReadiness,
    evidenceSnapshot: {
      handoffStatus: bundle.handoffStatus || "unknown",
      assetDraftStatus: statuses.assetDraft,
      factDraftStatus: statuses.factDraft,
      acceptanceSuggestion: statuses.acceptanceAssist,
      postBundleReadiness: tracewatchReadiness ? tracewatchReadiness.status : null
    }
  };
}

function compileHumanFreezeIntake(input) {
  const draftBundleOutput = input.draftBundleOutput || {};
  const contract = input.contract || {};
  const items = ensureArray(draftBundleOutput.regionDraftBundles)
    .map((bundle) => buildIntakeItem(bundle, contract))
    .sort((left, right) => left.candidateId.localeCompare(right.candidateId, "zh-CN"));

  const readyLane = (contract && contract.lanePolicy && contract.lanePolicy.readyLane) || "tracewatch_candidate_review";
  const followupLane =
    (contract && contract.lanePolicy && contract.lanePolicy.followupLane) || "manual_followup_review";

  return {
    schemaVersion: "school_safety_human_freeze_intake_output_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      draftBundleSchemaVersion: draftBundleOutput.schemaVersion || null,
      contractSchemaVersion: contract.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(draftBundleOutput.hardRules),
      ...ensureArray(contract.hardRules)
    ]),
    summary: {
      intakeCount: items.length,
      readyLaneCount: items.filter((item) => item.lane === readyLane).length,
      followupLaneCount: items.filter((item) => item.lane === followupLane).length,
      missingSectionIntakeCount: items.filter((item) => item.missingSections.length > 0).length,
      manualReviewFlagCount: items.filter((item) =>
        item.riskFlags.some(
          (flag) => flag === "asset_manual_review_needed" || flag === "fact_manual_review_needed"
        )
      ).length
    },
    freezeIntakeItems: items
  };
}

function writeHumanFreezeIntake(outputPath, input) {
  const compiled = compileHumanFreezeIntake(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeHumanFreezeIntakeFromFiles(options) {
  return writeHumanFreezeIntake(options.outputPath, {
    draftBundleOutput: readJson(options.draftBundlePath),
    contract: readJson(options.contractPath)
  });
}

module.exports = {
  compileHumanFreezeIntake,
  writeHumanFreezeIntake,
  writeHumanFreezeIntakeFromFiles
};

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, "..");
  const outputPath = path.join(
    projectRoot,
    "modules/dpf/factory",
    "generated-region-packs-v1",
    "human-freeze-intake-v1.json"
  );
  const { compileRegionDraftBundles } = require(path.join(projectRoot, "modules/dpf/factory", "region-draft-bundle-compiler"));
  const pipelineOutput = readJson(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "fully-automatic-region-drafts-v1.json")
  );
  const draftBundleContract = readJson(
    path.join(projectRoot, "modules/dpf/factory", "region-draft-bundle-contract-v1.json")
  );
  const draftBundleOutput = compileRegionDraftBundles({
    assetDraftOutput: pipelineOutput.stages.assetDraftBundle || {},
    factDraftOutput: pipelineOutput.stages.factDraftBundle || {},
    acceptanceAssistOutput: pipelineOutput.stages.acceptanceAssistBundle || {},
    contract: draftBundleContract
  });
  const draftBundlePath = path.join(
    projectRoot,
    "modules/dpf/factory",
    "generated-region-packs-v1",
    "region-draft-bundle-output-v1.json"
  );
  fs.mkdirSync(path.dirname(draftBundlePath), { recursive: true });
  fs.writeFileSync(draftBundlePath, `${JSON.stringify(draftBundleOutput, null, 2)}\n`, "utf8");

  const compiled = writeHumanFreezeIntakeFromFiles({
    draftBundlePath,
    contractPath: path.join(projectRoot, "modules/dpf/factory", "human-freeze-intake-contract-v1.json"),
    outputPath
  });

  console.log(
    JSON.stringify(
      {
        schemaVersion: compiled.schemaVersion,
        summary: compiled.summary,
        firstReady: compiled.freezeIntakeItems.find((item) => item.lane === "tracewatch_candidate_review") || null,
        outputPath
      },
      null,
      2
    )
  );
}
