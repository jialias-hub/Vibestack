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

function createDependencies() {
  return createBaseDependencies({
    cityPackAssets: loadCityPackAssets(projectRoot),
    districtPackAssets: loadDistrictPackAssets(projectRoot)
  });
}

test("江北旧城市/区县层资产不再补写成稿正文", async () => {
  const result = await prepareSession(
    readExample("api/examples/regression-jiangbei/prepare-jiangbei-weekly-5m.json"),
    createDependencies()
  );

  assertRetiredLocalityRuntime(result, [
    "宁波市共用",
    "江北区补点",
    "江北可在宁波层基础上",
    "江北 holiday_30m"
  ]);
});
