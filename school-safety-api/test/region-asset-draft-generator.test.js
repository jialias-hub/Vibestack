const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileRegionAssetDrafts,
  writeRegionAssetDraftsFromFiles
} = require("../modules/dpf/factory/region-asset-draft-generator");

const projectRoot = path.join(__dirname, "..");
const candidateQueue = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "dkb-candidate-queue-v1.json"),
    "utf8"
  )
);
const templates = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "region-asset-draft-templates-v1.json"),
    "utf8"
  )
);

test("区域候选资产草案工厂应输出省市区三级草案，并保持 Pack/TR 边界", () => {
  const compiled = compileRegionAssetDrafts({
    candidateQueue,
    templates
  });

  assert.equal(compiled.summary.provinceDraftCount, 8);
  assert.equal(compiled.summary.cityDraftCount, 18);
  assert.equal(compiled.summary.districtDraftCount, 14);
  assert.equal(compiled.summary.totalDraftReady, 36);
  assert.equal(compiled.summary.totalPendingManualReview, 4);

  const gansu = compiled.provinceDrafts.find((item) => item.regionId === "gansu_province");
  assert.ok(gansu);
  assert.equal(gansu.draftStatus, "draft_ready");
  assert.ok(gansu.ruleDraft.metaRuleDelta[0].includes("甘肃省"));
  assert.equal(gansu.boundary.packOnly, true);
  assert.equal(gansu.boundary.trRuntimeTouched, false);

  const chongqing = compiled.cityDrafts.find(
    (item) => item.candidateId === "city_name:重庆市::重庆市"
  );
  assert.ok(chongqing);
  assert.equal(chongqing.draftStatus, "pending_manual_review");
  assert.equal(chongqing.ruleDraft, null);
  assert.equal(chongqing.templateDraft, null);
  assert.ok(chongqing.pendingReason.includes("candidate_ready"));

  const district = compiled.districtDrafts.find(
    (item) => item.regionId === "henan_zhoukou_chuanhui_primary"
  );
  assert.ok(district);
  assert.equal(district.draftStatus, "draft_ready");
  assert.ok(district.templateDraft.sampleOpening.includes("川汇区"));
});

test("区域候选资产草案工厂应写出正式产物文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-region-asset-draft-"));
  const outputPath = path.join(outputDir, "region-asset-draft-output-v1.json");
  const compiled = writeRegionAssetDraftsFromFiles({
    candidateQueuePath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "dkb-candidate-queue-v1.json"
    ),
    templatesPath: path.join(projectRoot, "modules/dpf/factory", "region-asset-draft-templates-v1.json"),
    outputPath
  });

  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));
  assert.equal(written.schemaVersion, "school_safety_region_asset_draft_output_v1");
  assert.equal(written.summary.totalDraftReady, compiled.summary.totalDraftReady);
  assert.equal(written.summary.totalPendingManualReview, compiled.summary.totalPendingManualReview);
  assert.equal(written.provinceDrafts[0].boundary.packOnly, true);
});
