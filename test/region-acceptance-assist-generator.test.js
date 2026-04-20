const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileRegionAcceptanceAssist,
  writeRegionAcceptanceAssistFromFiles
} = require("../modules/dpf/factory/region-acceptance-assist-generator");

const projectRoot = path.join(__dirname, "..");
const candidateQueue = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "dkb-candidate-queue-v1.json"),
    "utf8"
  )
);
const contract = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "modules/dpf/factory", "region-acceptance-assist-contract-v1.json"),
    "utf8"
  )
);

test("自动验收辅助应基于候选队列产出检查项、回归草案和建议结论", () => {
  const compiled = compileRegionAcceptanceAssist({
    candidateQueue,
    contract
  });

  assert.equal(compiled.schemaVersion, "school_safety_region_acceptance_assist_v1");
  assert.equal(compiled.summary.candidateCount, 40);
  assert.equal(compiled.summary.provinceCount, 8);
  assert.equal(compiled.summary.cityCount, 18);
  assert.equal(compiled.summary.districtCount, 14);

  const first = compiled.candidateAssessments[0];
  assert.equal(first.regressionDrafts.length, 3);
  assert.ok(first.checklistByPackKind.dismissal_1m.some((item) => item.key === "single_risk_single_action"));
  assert.ok(first.checklistByPackKind.weekly_5m.some((item) => item.key === "weekly_recap_and_preview"));
  assert.ok(first.checklistByPackKind.holiday_30m.some((item) => item.key === "holiday_30m_structure"));
  assert.equal(first.recommendation.note, "仅为自动验收辅助建议，必须由 TraceWatch 完成正式冻结。");

  const chongqingCity = compiled.candidateAssessments.find(
    (item) => item.candidateId === "city_name:重庆市::重庆市"
  );
  assert.ok(chongqingCity);
  assert.equal(chongqingCity.recommendation.suggestion, "suggest_continue_freeze");
  assert.ok(chongqingCity.recommendation.blockers.includes("candidate_status_not_ready"));

  const district = compiled.candidateAssessments.find(
    (item) => item.regionId === "henan_zhoukou_chuanhui_primary"
  );
  assert.ok(district);
  assert.ok(["suggest_ready_for_tracewatch", "suggest_continue_freeze"].includes(district.recommendation.suggestion));
  assert.equal(district.regressionDrafts.length, 3);
  assert.ok(compiled.summary.suggestReadyForTracewatchCount > 0);
  assert.ok(compiled.summary.suggestContinueFreezeCount > 0);
});

test("自动验收辅助应支持写出正式草案文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-acceptance-assist-"));
  const outputPath = path.join(outputDir, "region-acceptance-assist-v1.json");
  const compiled = writeRegionAcceptanceAssistFromFiles({
    candidateQueuePath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "dkb-candidate-queue-v1.json"
    ),
    contractPath: path.join(projectRoot, "modules/dpf/factory", "region-acceptance-assist-contract-v1.json"),
    outputPath
  });

  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_region_acceptance_assist_v1");
  assert.equal(written.summary.candidateCount, compiled.summary.candidateCount);
  assert.equal(
    written.summary.suggestReadyForTracewatchCount,
    compiled.summary.suggestReadyForTracewatchCount
  );
  assert.equal(
    written.summary.suggestContinueFreezeCount,
    compiled.summary.suggestContinueFreezeCount
  );
});
