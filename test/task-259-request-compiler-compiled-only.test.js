"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const packProfile = require("../packs/school-safety/profiles/school-safety-pack-profile-v1.json");
const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");
const {
  compileSchoolRequestContext
} = require("../packs/school-safety/request-compiler");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test("task259 request-compiler 不再直接读取原始 requestCompilationPolicy", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../packs/school-safety/request-compiler.js"),
    "utf8"
  );

  assert.doesNotMatch(source, /requestCompilationPolicy/);
  assert.doesNotMatch(source, /getRequestCompilationPolicy/);
  assert.doesNotMatch(source, /getPrepareAdmissionPolicy/);
});

test("task259 request-compiler 在缺少原始策略树时仍只靠编译产物完成主路径", () => {
  const compiledArtifacts = compileSchoolPackRequestArtifacts({
    packProfile: clone(packProfile),
    requestStrategySources: {
      audience: {
        explicitTargetAudiencePaths: ["schoolContext.targetAudience"],
        appellationRules: [],
        channelFallbackMap: {
          parent_group: "parent"
        }
      },
      time: {
        modeDurationMap: {
          dismissal_1m: 1
        },
        modeCurrentTimeTagMap: {
          dismissal_1m: "放学前"
        },
        modeLengthPreferenceMap: {
          dismissal_1m: "short"
        }
      },
      prepareAdmission: {
        hardRequiredFields: ["intent.scenario", "region.cityCode"],
        derivableFields: {},
        frontendMustProvideOneOf: ["city"],
        optionalFields: ["region.districtCode"]
      },
      businessPromptBackbone: {
        minimumScore: 1,
        templates: {
          dismissal_1m: {
            intentTerms: ["一句"],
            currentTimeTags: ["放学前"],
            lengthPreferences: ["short"],
            priority: 3,
            selectionReason: "编译产物提供的一句提醒主干。",
            businessPromptBackboneSummary: "按 dismissal_1m 主干组织。"
          }
        }
      }
    }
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

  const input = {
    requestId: "task259_request_001",
    naturalRequest: "今天给余杭区小学一年级家长群发一句提醒。",
    packInput: {
      school: {
        datetime: "2026年04月14日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene: "余杭区放学前家长群提醒",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200,
        compiledRequestArtifacts: compiledArtifacts
      }
    }
  };

  const rawProfileWithoutPolicyTree = clone(packProfile);
  delete rawProfileWithoutPolicyTree.requestCompilationPolicy;
  rawProfileWithoutPolicyTree.weatherFactProvider.regionBindings = {};

  const requestContext = compileSchoolRequestContext(input, {
    packProfile: rawProfileWithoutPolicyTree
  });

  assert.equal(requestContext.prepareAdmission.resolvedRegion.cityCode, "330100");
  assert.equal(requestContext.prepareAdmission.resolvedRegion.districtCode, "330110");
  assert.deepEqual(
    requestContext.prepareAdmission.policy.hardRequiredFields,
    ["intent.scenario", "region.cityCode"]
  );
  assert.equal(
    requestContext.businessPromptTemplateSelection.requestedPackKind,
    "dismissal_1m"
  );
  assert.equal(
    requestContext.businessPromptTemplateSelection.selectionReason,
    "编译产物提供的一句提醒主干。"
  );
});
