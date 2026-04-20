"use strict";

const test = require("node:test");

const {
  loadCityPackAssets,
  loadDistrictPackAssets
} = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const {
  projectRoot,
  createBaseDependencies,
  readExample,
  assertRetiredLocalityRuntime
} = require("./helpers/retired-locality-runtime");

test("盐湖旧城市/区县层资产不再补写成稿正文", async () => {
  const result = await prepareSession(
    readExample("api/examples/regression-yuncheng-yanhu/prepare-yanhu-dismissal-1m.json"),
    createBaseDependencies({
      cityPackAssets: loadCityPackAssets(projectRoot),
      districtPackAssets: loadDistrictPackAssets(projectRoot)
    })
  );

  assertRetiredLocalityRuntime(result, [
    "运城市共用",
    "盐湖区补点",
    "盐湖"
  ]);
});
