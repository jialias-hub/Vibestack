const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileDkbRegionCandidateQueue,
  writeDkbRegionCandidateQueueFromFiles
} = require("../modules/dpf/factory/dkb-region-candidate-generator");

const projectRoot = path.join(__dirname, "..");
const demandSignals = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dkb", "activity-demand-signals-v1.json"), "utf8")
);
const batchConfig = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "region-pack-batch-input-v1.json"), "utf8")
);
const contract = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "modules/dpf/factory", "dkb-automation-contract-v1.json"), "utf8")
);

test("DKB 自动候选队列应产出省市区三级候选并排除已验证对象", () => {
  const compiled = compileDkbRegionCandidateQueue({
    demandSignals,
    batchConfig,
    contract
  });

  assert.equal(compiled.summary.provinceCandidateCount, 8);
  assert.equal(compiled.summary.cityCandidateCount, 18);
  assert.equal(compiled.summary.districtBootstrapCandidateCount, 14);

  const topProvince = compiled.provinceCandidates[0];
  const topCity = compiled.cityCandidates[0];

  assert.equal(topProvince.provinceName, "甘肃省");
  assert.equal(topProvince.candidateStatus, "candidate_ready");
  assert.equal(topProvince.canonicalRegionKey, "province:620000");
  assert.equal(topProvince.topCityCandidate.cityName, "平凉市");

  assert.equal(topCity.provinceName, "重庆市");
  assert.equal(topCity.cityName, "重庆市");
  assert.equal(topCity.candidateStatus, "needs_manual_city_code");

  assert.ok(!compiled.provinceCandidates.some((item) => item.provinceName === "河南省"));
  assert.ok(!compiled.cityCandidates.some((item) => item.cityName === "郑州市"));

  const nantong = compiled.cityCandidates.find((item) => item.cityName === "南通市");
  assert.ok(nantong);
  assert.equal(nantong.parentRef, "jiangsu_province");
  assert.equal(nantong.firstDistrictHint.districtName, "崇川区");

  const district = compiled.districtBootstrapCandidates.find(
    (item) => item.regionId === "henan_zhoukou_chuanhui_primary"
  );
  assert.ok(district);
  assert.equal(district.canonicalRegionKey, "district:411602:primary");
});

test("DKB 自动候选队列应写出正式产物文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-dkb-candidates-"));
  const outputPath = path.join(outputDir, "dkb-candidate-queue-v1.json");
  const compiled = writeDkbRegionCandidateQueueFromFiles({
    demandSignalsPath: path.join(projectRoot, "modules/dkb", "activity-demand-signals-v1.json"),
    batchConfigPath: path.join(projectRoot, "modules/dpf/factory", "region-pack-batch-input-v1.json"),
    contractPath: path.join(projectRoot, "modules/dpf/factory", "dkb-automation-contract-v1.json"),
    outputPath
  });

  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.schemaVersion, "school_safety_dkb_region_candidate_queue_v1");
  assert.equal(written.summary.provinceCandidateCount, compiled.summary.provinceCandidateCount);
  assert.equal(written.summary.cityCandidateCount, compiled.summary.cityCandidateCount);
  assert.equal(written.cityCandidates[0].cityName, compiled.cityCandidates[0].cityName);
});
