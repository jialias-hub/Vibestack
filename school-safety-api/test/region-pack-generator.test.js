const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  compileBatch,
  writeCompiledBatch,
  writeCompiledBatchFromConfig
} = require("../modules/dpf/factory/region-pack-generator");

const inputPath = path.join(__dirname, "..", "modules/dpf/factory", "region-pack-batch-input-v1.json");
const config = JSON.parse(fs.readFileSync(inputPath, "utf8"));

config.acceptanceWriteback = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "..", "modules/dpf/factory", "region-pack-acceptance-writeback-v1.json"),
    "utf8"
  )
);

test("区域 Pack 生成模型应编译出已验证链与已回写的省级 verified 状态", () => {
  const compiled = compileBatch(config);
  const packs = new Map(compiled.packs.map((pack) => [pack.regionId, pack]));

  assert.equal(compiled.packCount, 17);
  assert.ok(packs.has("cn_base"));
  assert.ok(packs.has("zj_province"));
  assert.ok(packs.has("hz_city"));
  assert.ok(packs.has("nb_city"));
  assert.ok(packs.has("nb_jiangbei_primary"));
  assert.ok(packs.has("wz_city"));
  assert.ok(packs.has("wz_lucheng_primary"));
  assert.ok(packs.has("henan_province"));
  assert.ok(packs.has("henan_zhengzhou_city"));
  assert.ok(packs.has("shanxi_province"));
  assert.ok(packs.has("shanxi_yuncheng_city"));
  assert.ok(packs.has("guangdong_province"));
  assert.ok(packs.has("guangdong_maoming_city"));
  assert.ok(packs.has("jiangsu_province"));
  assert.ok(packs.has("jiangsu_suzhou_city"));

  assert.equal(packs.get("shanxi_province").identity.canonicalRegionKey, "province:140000");
  assert.equal(packs.get("shanxi_yuncheng_city").identity.canonicalRegionKey, "city:140800");
  assert.equal(packs.get("jiangsu_suzhou_city").identity.canonicalRegionKey, "city:320500");
  assert.equal(
    packs.get("henan_province").productionTemplates.layerTemplatesRef,
    "modules/dpf/factory/region-pack-layer-templates-v1.json"
  );
  assert.equal(
    packs.get("henan_zhengzhou_city").productionTemplates.bootstrapTemplatesRef,
    "modules/dpf/factory/region-pack-bootstrap-templates-v1.json"
  );
  assert.equal(
    packs.get("henan_zhengzhou_city").productionTemplates.recommendedWorkflow,
    "city_to_first_district_v1"
  );

  const jiangbei = packs.get("nb_jiangbei_primary");
  const ningbo = packs.get("nb_city");

  assert.deepEqual(jiangbei.consumptionOrder, [
    "national_base_pack",
    "province_overlay_pack",
    "city_pack",
    "district_delta_pack"
  ]);
  assert.deepEqual(Object.keys(ningbo.cityAssets).sort(), [
    "cityFactBundleRefs",
    "cityPriorityProfileRefs",
    "cityRegressionBundleRefs",
    "cityTemplateDeltaRefs"
  ]);
  assert.deepEqual(Object.keys(jiangbei.districtAssets).sort(), [
    "districtFactBundleRefs",
    "districtPriorityProfileRefs",
    "districtRegressionBundleRefs",
    "districtTemplateDeltaRefs"
  ]);
  assert.equal(jiangbei.inheritedRefs.cityPack, "school-safety-nb-city-pack-v1");
  assert.equal(jiangbei.inheritedRefs.provinceOverlayPack, "school-safety-zj-province-overlay-v1");
  assert.equal(jiangbei.identity.canonicalRegionKey, "district:330205:primary");
  assert.equal(
    jiangbei.cityAssets.cityFactBundleRefs[0],
    "packs/school-safety/knowledge/fact-source/school-safety-nb-city-fact-bundle-v1-sample.json"
  );
  assert.equal(
    jiangbei.districtAssets.districtFactBundleRefs[0],
    "packs/school-safety/knowledge/fact-source/school-safety-nb-jiangbei-district-fact-bundle-v1-sample.json"
  );
  assert.equal(
    jiangbei.districtAssets.districtPriorityProfileRefs[0],
    "packs/school-safety/knowledge/rule-library/school-safety-nb-jiangbei-district-delta-v1-sample.json#districtPriorityProfile"
  );
  assert.equal(jiangbei.verificationPlan.demandSignals.city.cityName, "宁波市");
  assert.equal(jiangbei.verificationPlan.demandScore, 423267);

  const lucheng = packs.get("wz_lucheng_primary");
  const wenzhou = packs.get("wz_city");

  assert.equal(
    wenzhou.cityAssets.cityFactBundleRefs[0],
    "packs/school-safety/knowledge/fact-source/school-safety-wz-city-fact-bundle-v1-sample.json"
  );
  assert.equal(
    wenzhou.cityAssets.cityPriorityProfileRefs[0],
    "packs/school-safety/knowledge/rule-library/school-safety-wz-city-pack-assets-v1-sample.json#cityPriorityProfile"
  );
  assert.equal(wenzhou.status, "verified");
  assert.equal(wenzhou.verificationPlan.evidenceStatus, "verified");
  assert.equal(lucheng.inheritedRefs.cityPack, "school-safety-wz-city-pack-v1");
  assert.equal(
    lucheng.districtAssets.districtFactBundleRefs[0],
    "packs/school-safety/knowledge/fact-source/school-safety-wz-lucheng-district-fact-bundle-v1-sample.json"
  );
  assert.equal(
    lucheng.districtAssets.districtPriorityProfileRefs[0],
    "packs/school-safety/knowledge/rule-library/school-safety-wz-lucheng-district-delta-v1-sample.json#districtPriorityProfile"
  );
  assert.equal(lucheng.verificationPlan.demandSignals.city.cityName, "温州市");
  assert.equal(lucheng.verificationPlan.demandScore, 257553);
  assert.equal(lucheng.status, "verified");
  assert.equal(lucheng.verificationPlan.evidenceStatus, "verified");

  const henan = packs.get("henan_province");
  const zhengzhou = packs.get("henan_zhengzhou_city");
  const shanxi = packs.get("shanxi_province");
  const yuncheng = packs.get("shanxi_yuncheng_city");
  const guangdong = packs.get("guangdong_province");
  const maoming = packs.get("guangdong_maoming_city");
  const jiangsu = packs.get("jiangsu_province");
  const suzhou = packs.get("jiangsu_suzhou_city");

  assert.equal(henan.status, "verified");
  assert.equal(henan.verificationPlan.evidenceStatus, "verified");
  assert.equal(
    henan.inheritedAssets.metaRuleRefs[2],
    "packs/school-safety/knowledge/rule-library/school-safety-henan-province-pack-assets-v1-sample.json#provinceMetaRuleDelta"
  );
  assert.equal(
    henan.inheritedAssets.dynamicFactWhitelistRefs[2],
    "packs/school-safety/knowledge/fact-source/school-safety-henan-province-fact-bundle-v1-sample.json#provinceDynamicFactWhitelistRefs"
  );
  assert.equal(henan.verificationPlan.demandScore, 3772834);
  assert.equal(zhengzhou.inheritedRefs.provinceOverlayPack, "school-safety-henan-province-overlay-v1");
  assert.equal(zhengzhou.verificationPlan.demandSignals.city.cityName, "郑州市");
  assert.equal(zhengzhou.verificationPlan.demandScore, 624700);
  assert.deepEqual(Object.keys(zhengzhou.cityAssets).sort(), [
    "cityFactBundleRefs",
    "cityPriorityProfileRefs",
    "cityRegressionBundleRefs",
    "cityTemplateDeltaRefs"
  ]);
  assert.equal(
    zhengzhou.cityAssets.cityPriorityProfileRefs[0],
    "packs/school-safety/knowledge/rule-library/school-safety-henan-zhengzhou-city-pack-assets-v1-sample.json#cityPriorityProfile"
  );
  assert.equal(
    zhengzhou.cityAssets.cityFactBundleRefs[0],
    "packs/school-safety/knowledge/fact-source/school-safety-henan-zhengzhou-city-fact-bundle-v1-sample.json"
  );
  assert.equal(zhengzhou.verificationPlan.evidenceStatus, "verified");
  assert.equal(shanxi.verificationPlan.evidenceStatus, "verified");
  assert.equal(shanxi.verificationPlan.demandScore, 3384828);
  assert.equal(yuncheng.verificationPlan.demandSignals.city.cityName, "运城市");
  assert.equal(guangdong.verificationPlan.evidenceStatus, "verified");
  assert.equal(guangdong.verificationPlan.demandScore, 2295349);
  assert.equal(maoming.verificationPlan.demandSignals.city.cityName, "茂名市");
  assert.equal(jiangsu.verificationPlan.evidenceStatus, "verified");
  assert.equal(jiangsu.verificationPlan.demandScore, 2212609);
  assert.equal(suzhou.verificationPlan.demandSignals.city.cityName, "苏州市");
  assert.equal(henan.acceptanceWriteback.taskId, "task_087");
  assert.equal(shanxi.acceptanceWriteback.taskId, "task_090");
  assert.equal(guangdong.acceptanceWriteback.taskId, "task_092");
  assert.equal(jiangsu.acceptanceWriteback.taskId, "task_094");
});

test("区县层只允许生成差异补丁四类资产，不得长成第二套主包", () => {
  const compiled = compileBatch(config);
  const linping = compiled.packs.find((pack) => pack.regionId === "hz_linping_primary");

  assert.ok(linping);
  assert.deepEqual(Object.keys(linping.districtAssets).sort(), [
    "districtFactBundleRefs",
    "districtPriorityProfileRefs",
    "districtRegressionBundleRefs",
    "districtTemplateDeltaRefs"
  ]);
});

test("批量脚本应写出 index 与各区域 Pack 产物", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "school-safety-region-pack-"));

  writeCompiledBatchFromConfig(config, outputDir);

  const index = JSON.parse(fs.readFileSync(path.join(outputDir, "index.json"), "utf8"));
  const queue = JSON.parse(fs.readFileSync(path.join(outputDir, "upgrade-queue.json"), "utf8"));
  const files = fs.readdirSync(outputDir).sort();

  assert.equal(index.packCount, 17);
  assert.equal(queue.queueCount, 0);
  assert.deepEqual(queue.items, []);
  assert.ok(files.includes("cn_base.json"));
  assert.ok(files.includes("nb_city.json"));
  assert.ok(files.includes("nb_jiangbei_primary.json"));
  assert.ok(files.includes("wz_city.json"));
  assert.ok(files.includes("wz_lucheng_primary.json"));
  assert.ok(files.includes("henan_province.json"));
  assert.ok(files.includes("henan_zhengzhou_city.json"));
  assert.ok(files.includes("shanxi_province.json"));
  assert.ok(files.includes("shanxi_yuncheng_city.json"));
  assert.ok(files.includes("guangdong_province.json"));
  assert.ok(files.includes("guangdong_maoming_city.json"));
  assert.ok(files.includes("jiangsu_province.json"));
  assert.ok(files.includes("jiangsu_suzhou_city.json"));
  assert.ok(files.includes("upgrade-queue.json"));
  assert.ok(files.includes("zj_province.json"));

  const shanxiPack = JSON.parse(fs.readFileSync(path.join(outputDir, "shanxi_province.json"), "utf8"));
  assert.equal(shanxiPack.identity.canonicalRegionKey, "province:140000");
  assert.equal(shanxiPack.status, "verified");
  assert.equal(shanxiPack.acceptanceWriteback.taskId, "task_090");
  assert.equal(index.packs.find((pack) => pack.regionId === "shanxi_province").canonicalRegionKey, "province:140000");
  assert.equal(index.packs.find((pack) => pack.regionId === "shanxi_province").status, "verified");
});
