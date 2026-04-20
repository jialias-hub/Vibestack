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

test("姑苏旧城市/区县层资产不再补写成稿正文", async () => {
  const result = await prepareSession(
    readExample("api/examples/regression-suzhou-gusu/prepare-gusu-holiday-30m.json"),
    createBaseDependencies({
      cityPackAssets: loadCityPackAssets(projectRoot),
      districtPackAssets: loadDistrictPackAssets(projectRoot)
    })
  );

  assertRetiredLocalityRuntime(result, [
    "苏州市共用",
    "姑苏区补点",
    "姑苏"
  ]);
});
