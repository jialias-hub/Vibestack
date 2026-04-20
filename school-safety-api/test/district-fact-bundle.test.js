"use strict";

const test = require("node:test");

const {
  loadDistrictDelta,
  loadDistrictFactBundle
} = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const {
  projectRoot,
  createBaseDependencies,
  readExample,
  assertRetiredLocalityRuntime
} = require("./helpers/retired-locality-runtime");

test("旧区县 fact bundle 注入后不再作为成稿运行时权威", async () => {
  const result = await prepareSession(
    readExample("api/examples/regression-linping/prepare-linping-dismissal-1m.json"),
    createBaseDependencies({
      districtDelta: loadDistrictDelta(projectRoot),
      districtFactBundle: loadDistrictFactBundle(projectRoot)
    })
  );

  assertRetiredLocalityRuntime(result, [
    "放学加点",
    "临平侧重",
    "城区交通秩序提醒",
    "临平更偏"
  ]);
});
