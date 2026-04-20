const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileRegionFactDraftBundle,
  writeRegionFactDraftBundleFromFiles
} = require("../modules/dpf/factory/region-fact-draft-generator");

const projectRoot = path.join(__dirname, "..");
const candidateQueue = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "dkb-candidate-queue-v1.json"),
    "utf8"
  )
);
const automationContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "dkb-automation-contract-v1.json"), "utf8")
);
const draftContract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-fact-draft-contract-v1.json"), "utf8")
);

test("Fact Draft Factory 应按省市区候选生成事实草案并保持候选态", () => {
  const compiled = compileRegionFactDraftBundle({
    candidateQueue,
    automationContract,
    draftContract
  });

  assert.equal(compiled.schemaVersion, "school_safety_region_fact_draft_bundle_v1");
  assert.equal(compiled.summary.provinceDraftCount, candidateQueue.summary.provinceCandidateCount);
  assert.equal(compiled.summary.cityDraftCount, candidateQueue.summary.cityCandidateCount);
  assert.equal(compiled.summary.districtDraftCount, candidateQueue.summary.districtBootstrapCandidateCount);
  assert.equal(compiled.summary.totalDraftCount, 40);
  assert.equal(compiled.summary.readyDraftCount, 36);
  assert.equal(compiled.summary.reviewDraftCount, 4);

  const topProvinceDraft = compiled.provinceFactDrafts[0];
  assert.equal(topProvinceDraft.layer, "province");
  assert.equal(topProvinceDraft.candidateStatus, "candidate_ready");
  assert.equal(topProvinceDraft.factBundleDraft.draftStatus, "draft_ready_for_collection");
  assert.equal(topProvinceDraft.factBundleDraft.allowedFactTypes[0], "policy_anchor");
  assert.ok(topProvinceDraft.sourceHintsDraft.length >= 3);

  const manualCityDraft = compiled.cityFactDrafts.find(
    (item) => item.candidateStatus === "needs_manual_city_code"
  );
  assert.ok(manualCityDraft);
  assert.equal(manualCityDraft.factBundleDraft.draftStatus, "draft_needs_manual_review");

  const districtDraft = compiled.districtFactDrafts.find(
    (item) => item.candidateId === "district:411602:primary"
  );
  assert.ok(districtDraft);
  assert.equal(districtDraft.factBundleDraft.layer, "district");
  assert.equal(districtDraft.factBundleDraft.scope.districtName, "川汇区");
});

test("Fact Draft Factory 应写出可复用的草案产物文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-fact-draft-"));
  const outputPath = path.join(outputDir, "region-fact-draft-bundle-v1.json");
  const compiled = writeRegionFactDraftBundleFromFiles({
    candidateQueuePath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "dkb-candidate-queue-v1.json"
    ),
    automationContractPath: path.join(projectRoot, "modules/dpf/factory", "dkb-automation-contract-v1.json"),
    draftContractPath: path.join(projectRoot, "modules/dpf/factory", "region-fact-draft-contract-v1.json"),
    outputPath
  });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_region_fact_draft_bundle_v1");
  assert.equal(written.summary.totalDraftCount, compiled.summary.totalDraftCount);
  assert.equal(written.cityFactDrafts.length, compiled.cityFactDrafts.length);
  assert.equal(written.districtFactDrafts.length, compiled.districtFactDrafts.length);
});
