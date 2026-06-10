"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const pmaV2 = require("../modules/pma-v2");

test("task_767 pma-v2 入口不再代出旧编译器，也不暴露业务投影构造器", () => {
  assert.equal("compilePackPolicySkeleton" in pmaV2, false);
  assert.equal("getPackPolicyCompilerSkeletonSummary" in pmaV2, false);
  assert.equal("buildAudienceContext" in pmaV2, false);
  assert.equal("buildDomainContext" in pmaV2, false);
});
