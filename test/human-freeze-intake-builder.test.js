const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { compileRegionAssetDrafts } = require("../modules/dpf/factory/region-asset-draft-generator");
const { compileRegionFactDraftBundle } = require("../modules/dpf/factory/region-fact-draft-generator");
const { compileRegionAcceptanceAssist } = require("../modules/dpf/factory/region-acceptance-assist-generator");
const { compileRegionDraftBundles } = require("../modules/dpf/factory/region-draft-bundle-compiler");
const {
  compileHumanFreezeIntake,
  writeHumanFreezeIntakeFromFiles
} = require("../modules/dpf/factory/human-freeze-intake-builder");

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
const draftBundleContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-draft-bundle-contract-v1.json"), "utf8")
);
const intakeContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "human-freeze-intake-contract-v1.json"), "utf8")
);

function compileDraftBundlesForTest() {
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

  return compileRegionDraftBundles({
    assetDraftOutput,
    factDraftOutput,
    acceptanceAssistOutput,
    contract: draftBundleContract
  });
}

test("human freeze intake 应把 draft bundle 转成结构化人工冻结输入包", () => {
  const draftBundleOutput = compileDraftBundlesForTest();
  const compiled = compileHumanFreezeIntake({
    draftBundleOutput,
    contract: intakeContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_human_freeze_intake_output_v1");
  assert.equal(compiled.summary.intakeCount, 40);
  assert.equal(compiled.summary.readyLaneCount, 35);
  assert.equal(compiled.summary.followupLaneCount, 5);
  assert.equal(compiled.summary.missingSectionIntakeCount, 0);
  assert.equal(compiled.summary.manualReviewFlagCount, 4);

  const readySample = compiled.freezeIntakeItems.find(
    (item) => item.intakeStatus === "ready_for_tracewatch_freeze_review"
  );
  assert.ok(readySample);
  assert.equal(readySample.lane, "tracewatch_candidate_review");
  assert.equal(readySample.nextAction, "open_tracewatch_freeze_review");
  assert.equal(readySample.freezeBoundary.verifiedLocked, true);
  assert.equal(readySample.freezeBoundary.trRuntimeTouched, false);

  const promotedDistrict = compiled.freezeIntakeItems.find(
    (item) => item.candidateId === "district:411602:primary"
  );
  assert.ok(promotedDistrict);
  assert.equal(promotedDistrict.lane, "tracewatch_candidate_review");
  assert.equal(promotedDistrict.tracewatchReadiness.mode, "post_bundle_promoted");

  const manualCity = compiled.freezeIntakeItems.find(
    (item) => item.candidateId === "city_name:重庆市::重庆市"
  );
  assert.ok(manualCity);
  assert.equal(manualCity.lane, "manual_followup_review");
  assert.ok(manualCity.riskFlags.includes("asset_manual_review_needed"));
  assert.ok(manualCity.riskFlags.includes("fact_manual_review_needed"));
  assert.ok(manualCity.riskFlags.includes("acceptance_not_ready"));
});

test("human freeze intake 应支持写出正式输入包文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-human-freeze-intake-"));
  const draftBundleOutput = compileDraftBundlesForTest();
  const draftBundlePath = path.join(outputDir, "draft-bundle.json");
  const outputPath = path.join(outputDir, "human-freeze-intake-v1.json");

  fs.writeFileSync(draftBundlePath, `${JSON.stringify(draftBundleOutput, null, 2)}\n`, "utf8");

  const compiled = writeHumanFreezeIntakeFromFiles({
    draftBundlePath,
    contractPath: path.join(projectRoot, "modules/dpf/factory", "human-freeze-intake-contract-v1.json"),
    outputPath
  });

  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));
  assert.equal(written.schemaVersion, "school_safety_human_freeze_intake_output_v1");
  assert.equal(written.summary.intakeCount, compiled.summary.intakeCount);
  assert.equal(written.summary.readyLaneCount, compiled.summary.readyLaneCount);
  assert.equal(
    written.freezeIntakeItems.find((item) => item.candidateId === "city_name:重庆市::重庆市").nextAction,
    "continue_freeze_and_backfill"
  );
});
