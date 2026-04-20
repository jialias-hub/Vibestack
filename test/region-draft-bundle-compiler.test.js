const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { compileRegionAssetDrafts } = require("../modules/dpf/factory/region-asset-draft-generator");
const { compileRegionFactDraftBundle } = require("../modules/dpf/factory/region-fact-draft-generator");
const { compileRegionAcceptanceAssist } = require("../modules/dpf/factory/region-acceptance-assist-generator");
const {
  compileRegionDraftBundles,
  writeRegionDraftBundlesFromFiles
} = require("../modules/dpf/factory/region-draft-bundle-compiler");

const projectRoot = path.join(__dirname, "..");
const candidateQueue = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "dkb-candidate-queue-v1.json"),
    "utf8"
  )
);
const assetTemplates = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-asset-draft-templates-v1.json"), "utf8")
);
const automationContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "dkb-automation-contract-v1.json"), "utf8")
);
const factContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-fact-draft-contract-v1.json"), "utf8")
);
const acceptanceContract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "region-acceptance-assist-contract-v1.json"),
    "utf8"
  )
);
const bundleContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-draft-bundle-contract-v1.json"), "utf8")
);

test("Region Draft Bundle 编译器应汇总三类草案并产出统一候选交接包", () => {
  const assetDraftOutput = compileRegionAssetDrafts({
    candidateQueue,
    templates: assetTemplates
  });
  const factDraftOutput = compileRegionFactDraftBundle({
    candidateQueue,
    automationContract,
    draftContract: factContract
  });
  const acceptanceAssistOutput = compileRegionAcceptanceAssist({
    candidateQueue,
    contract: acceptanceContract
  });

  const compiled = compileRegionDraftBundles({
    assetDraftOutput,
    factDraftOutput,
    acceptanceAssistOutput,
    contract: bundleContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_region_draft_bundle_output_v1");
  assert.equal(compiled.summary.regionBundleCount, 40);
  assert.equal(compiled.summary.provinceBundleCount, 8);
  assert.equal(compiled.summary.cityBundleCount, 18);
  assert.equal(compiled.summary.districtBundleCount, 14);
  assert.equal(compiled.summary.readyForHandoffCount, 35);
  assert.equal(compiled.summary.needsFollowupCount, 5);
  assert.equal(compiled.summary.postBundlePromotedCount, 19);
  assert.equal(compiled.summary.missingSectionBundleCount, 0);

  const zhoukouDistrict = compiled.regionDraftBundles.find(
    (item) => item.candidateId === "district:411602:primary"
  );
  assert.ok(zhoukouDistrict);
  assert.equal(zhoukouDistrict.layer, "district");
  assert.equal(zhoukouDistrict.regionIdentity.regionId, "henan_zhoukou_chuanhui_primary");
  assert.equal(zhoukouDistrict.sectionStatuses.assetDraft, "draft_ready");
  assert.equal(zhoukouDistrict.sectionStatuses.factDraft, "draft_ready_for_collection");
  assert.equal(zhoukouDistrict.sectionStatuses.acceptanceAssist, "suggest_continue_freeze");
  assert.equal(zhoukouDistrict.handoffStatus, "candidate_bundle_ready_for_handoff");
  assert.equal(zhoukouDistrict.tracewatchReadiness.status, "ready_for_tracewatch_candidate_review");
  assert.equal(zhoukouDistrict.tracewatchReadiness.mode, "post_bundle_promoted");
  assert.equal(zhoukouDistrict.boundary.verifiedLocked, true);

  const readySample = compiled.regionDraftBundles.find(
    (item) => item.handoffStatus === "candidate_bundle_ready_for_handoff"
  );
  assert.ok(readySample);
  assert.equal(readySample.nextAction, "handoff_to_tracewatch_candidate_bundle");

  const manualCity = compiled.regionDraftBundles.find(
    (item) => item.candidateId === "city_name:重庆市::重庆市"
  );
  assert.ok(manualCity);
  assert.equal(manualCity.sectionStatuses.assetDraft, "pending_manual_review");
  assert.equal(manualCity.sectionStatuses.factDraft, "draft_needs_manual_review");
  assert.equal(manualCity.sectionStatuses.acceptanceAssist, "suggest_continue_freeze");
  assert.equal(manualCity.handoffStatus, "candidate_bundle_needs_followup");
  assert.equal(manualCity.tracewatchReadiness.mode, "identity_binding_backfill");
});

test("Region Draft Bundle 编译器应支持写出统一交接包产物", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-region-draft-bundle-"));
  const outputPath = path.join(outputDir, "region-draft-bundle-output-v1.json");

  const assetDraftOutput = compileRegionAssetDrafts({
    candidateQueue,
    templates: assetTemplates
  });
  const factDraftOutput = compileRegionFactDraftBundle({
    candidateQueue,
    automationContract,
    draftContract: factContract
  });
  const acceptanceAssistOutput = compileRegionAcceptanceAssist({
    candidateQueue,
    contract: acceptanceContract
  });
  const assetPath = path.join(outputDir, "asset.json");
  const factPath = path.join(outputDir, "fact.json");
  const assistPath = path.join(outputDir, "assist.json");

  fs.writeFileSync(assetPath, `${JSON.stringify(assetDraftOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(factPath, `${JSON.stringify(factDraftOutput, null, 2)}\n`, "utf8");
  fs.writeFileSync(assistPath, `${JSON.stringify(acceptanceAssistOutput, null, 2)}\n`, "utf8");

  const compiled = writeRegionDraftBundlesFromFiles({
    assetDraftPath: assetPath,
    factDraftPath: factPath,
    acceptanceAssistPath: assistPath,
    contractPath: path.join(projectRoot, "modules/dpf/factory", "region-draft-bundle-contract-v1.json"),
    outputPath
  });

  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));
  assert.equal(written.schemaVersion, "school_safety_region_draft_bundle_output_v1");
  assert.equal(written.summary.regionBundleCount, compiled.summary.regionBundleCount);
  assert.equal(written.summary.readyForHandoffCount, compiled.summary.readyForHandoffCount);
  assert.equal(
    written.regionDraftBundles.find((item) => item.candidateId === "district:411602:primary").boundary.trRuntimeTouched,
    false
  );
});
