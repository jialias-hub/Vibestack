"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const packProfile = require("../packs/school-safety/profiles/school-safety-pack-profile-v1.json");
const {
  SCHOOL_PACK_REQUEST_ARTIFACTS_SCHEMA_VERSION,
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");
const {
  compileSchoolRequestContext,
  getCompiledSchoolRequestArtifacts
} = require("../packs/school-safety/request-compiler");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function buildStructuredSchoolInput(overrides = {}) {
  return {
    requestId: "task256_request_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一条周提醒，顺一下本周要注意的校园安全点。",
    packInput: {
      school: {
        datetime: "2026年04月14日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene: "余杭区家长群本周提醒",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500
      }
    },
    ...overrides
  };
}

test("task256 DPF 应输出 School Pack 请求期最小编译结果", () => {
  const compiledArtifacts = compileSchoolPackRequestArtifacts({
    packProfile: clone(packProfile)
  });

  assert.equal(compiledArtifacts.schemaVersion, SCHOOL_PACK_REQUEST_ARTIFACTS_SCHEMA_VERSION);
  assert.ok(compiledArtifacts.audiencePlan);
  assert.ok(compiledArtifacts.timePlan);
  assert.ok(compiledArtifacts.prepareAdmissionPlan);
  assert.ok(compiledArtifacts.businessPromptBackbonePlan);
  assert.ok(compiledArtifacts.regionBindingIndex);
  assert.ok(compiledArtifacts.compiledPackKindPolicy.dismissal_1m);
  assert.ok(compiledArtifacts.compiledPrimaryScenePolicy.dismissal_1m);
  assert.ok(compiledArtifacts.compiledActionBoundaryCatalog.traffic_safety);
  assert.ok(compiledArtifacts.compiledStructureModules.weekly_5m);
  assert.ok(compiledArtifacts.compiledGradeAdaptationPolicy.primary_low);
  assert.ok(compiledArtifacts.compiledWeatherRolePolicy.priorityLayers.length > 0);
  assert.ok(compiledArtifacts.compiledLocalityExpressionPolicy.allowedMentionForms.length > 0);
  assert.ok(compiledArtifacts.compiledAudienceModePolicy.parent_group_sync);
  assert.ok(compiledArtifacts.compiledDraftCheckPolicyMatrix.contractsByPackKind.holiday_30m);
  assert.ok(compiledArtifacts.regionBindingIndex.provinceCodeByLabel["浙江省"]);
  assert.ok(compiledArtifacts.businessPromptBackbonePlan.templatesByPackKind.weekly_5m);
});

test("task256 request-compiler 应优先消费 DPF 编译物，而不是直接读取原始 Pack profile", () => {
  const compiledArtifacts = compileSchoolPackRequestArtifacts({
    packProfile: clone(packProfile)
  });
  compiledArtifacts.regionBindingIndex = {
    provinceCodeByLabel: {
      浙江省: "330000"
    },
    cityCodeByLabel: {
      杭州市: "330100"
    },
    districtCodeByLabel: {
      余杭区: "330110"
    },
    defaultLocation: null
  };
  compiledArtifacts.businessPromptBackbonePlan.templatesByPackKind.weekly_5m = {
    ...compiledArtifacts.businessPromptBackbonePlan.templatesByPackKind.weekly_5m,
    selectionReason: "来自 DPF 编译产物的 weekly_5m 主干选择。",
    businessPromptBackboneSummary: "由 DPF 预编译的 weekly_5m 业务主干负责请求期选择。"
  };

  const rawProfileWithoutDirectInputs = clone(packProfile);
  rawProfileWithoutDirectInputs.weatherFactProvider.regionBindings = {};
  rawProfileWithoutDirectInputs.requestCompilationPolicy.businessPromptTemplateSelection.templates = {};

  const input = buildStructuredSchoolInput({
    packInput: {
      school: {
        ...buildStructuredSchoolInput().packInput.school,
        compiledRequestArtifacts: compiledArtifacts
      }
    }
  });

  const requestContext = compileSchoolRequestContext(input, {
    packProfile: rawProfileWithoutDirectInputs
  });

  assert.equal(getCompiledSchoolRequestArtifacts(input), compiledArtifacts);
  assert.equal(requestContext.prepareAdmission.resolvedRegion.provinceCode, "330000");
  assert.equal(requestContext.prepareAdmission.resolvedRegion.cityCode, "330100");
  assert.equal(requestContext.prepareAdmission.resolvedRegion.districtCode, "330110");
  assert.equal(
    requestContext.businessPromptTemplateSelection.requestedPackKind,
    "weekly_5m"
  );
  assert.equal(
    requestContext.businessPromptTemplateSelection.selectionReason,
    "来自 DPF 编译产物的 weekly_5m 主干选择。"
  );
  assert.deepEqual(
    requestContext.prepareAdmission.policy.hardRequiredFields,
    compiledArtifacts.prepareAdmissionPlan.hardRequiredFields
  );
});
