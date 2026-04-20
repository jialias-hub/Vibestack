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

test("task258 DPF 编译模块不再内联 School 请求策略常量", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../modules/dpf/school-pack-request-artifacts.js"),
    "utf8"
  );

  assert.doesNotMatch(source, /AUDIENCE_APPELLATION_RULES/);
  assert.doesNotMatch(source, /AUDIENCE_CHANNEL_FALLBACK_MAP/);
  assert.doesNotMatch(source, /TIME_PLAN/);
  assert.match(source, /loadSchoolRequestStrategySources/);
});

test("task258 DPF 应按外部策略来源编译 audience\/time\/prepare\/business 主干结果", () => {
  const compiledArtifacts = compileSchoolPackRequestArtifacts({
    packProfile: clone(packProfile),
    requestStrategySources: {
      audience: {
        explicitTargetAudiencePaths: ["packInput.school.targetAudience"],
        appellationRules: [
          {
            includesAny: ["监护人"],
            targetAudience: "parent"
          }
        ],
        channelFallbackMap: {
          campus_broadcast: "teacher"
        }
      },
      time: {
        modeDurationMap: {
          dismissal_1m: 2
        },
        modeCurrentTimeTagMap: {
          dismissal_1m: "离校前"
        },
        modeLengthPreferenceMap: {
          dismissal_1m: "brief"
        }
      },
      prepareAdmission: {
        hardRequiredFields: ["intent.scenario", "region.cityCode"],
        derivableFields: {
          "region.cityCode": ["city", "regionBindingIndex"]
        },
        frontendMustProvideOneOf: ["city"],
        optionalFields: ["region.districtCode"]
      },
      businessPromptBackbone: {
        minimumScore: 3,
        templates: {
          dismissal_1m: {
            intentTerms: ["一句"],
            currentTimeTags: ["离校前"],
            lengthPreferences: ["brief"],
            priority: 9,
            selectionReason: "来自外部策略来源的 dismissal 主干。",
            businessPromptBackboneSummary: "外部策略主干。"
          }
        }
      }
    }
  });

  assert.deepEqual(
    compiledArtifacts.audiencePlan.explicitTargetAudiencePaths,
    ["packInput.school.targetAudience"]
  );
  assert.deepEqual(
    compiledArtifacts.audiencePlan.appellationRules[0].includesAny,
    ["监护人"]
  );
  assert.equal(compiledArtifacts.audiencePlan.channelFallbackMap.campus_broadcast, "teacher");
  assert.equal(compiledArtifacts.timePlan.modeDurationMap.dismissal_1m, 2);
  assert.equal(compiledArtifacts.timePlan.modeCurrentTimeTagMap.dismissal_1m, "离校前");
  assert.equal(compiledArtifacts.timePlan.modeLengthPreferenceMap.dismissal_1m, "brief");
  assert.deepEqual(
    compiledArtifacts.prepareAdmissionPlan.hardRequiredFields,
    ["intent.scenario", "region.cityCode"]
  );
  assert.equal(compiledArtifacts.businessPromptBackbonePlan.minimumScore, 3);
  assert.equal(
    compiledArtifacts.businessPromptBackbonePlan.templatesByPackKind.dismissal_1m.selectionReason,
    "来自外部策略来源的 dismissal 主干。"
  );
});

test("task258 request-compiler 继续可消费 DPF 编译产物", () => {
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
          weekly_5m: 5
        },
        modeCurrentTimeTagMap: {
          weekly_5m: "school_day"
        },
        modeLengthPreferenceMap: {
          weekly_5m: "medium"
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
          weekly_5m: {
            intentTerms: ["周提醒"],
            currentTimeTags: ["school_day"],
            lengthPreferences: ["medium"],
            priority: 6,
            selectionReason: "来自外部策略来源的 weekly 主干。",
            businessPromptBackboneSummary: "weekly 外部主干。"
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
    requestId: "task258_request_001",
    naturalRequest: "给余杭区小学一年级家长群发一条周提醒。",
    packInput: {
      school: {
        datetime: "2026年04月14日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene: "余杭区周提醒",
        appellation: "家长们",
        tagCount: 5,
        contentLenth: 500,
        compiledRequestArtifacts: compiledArtifacts
      }
    }
  };

  const rawProfileWithoutStrategies = clone(packProfile);
  rawProfileWithoutStrategies.requestCompilationPolicy = {};
  rawProfileWithoutStrategies.weatherFactProvider.regionBindings = {};

  const requestContext = compileSchoolRequestContext(input, {
    packProfile: rawProfileWithoutStrategies
  });

  assert.equal(requestContext.prepareAdmission.resolvedRegion.cityCode, "330100");
  assert.equal(requestContext.prepareAdmission.resolvedRegion.districtCode, "330110");
  assert.deepEqual(
    requestContext.prepareAdmission.policy.hardRequiredFields,
    ["intent.scenario", "region.cityCode"]
  );
  assert.equal(
    requestContext.businessPromptTemplateSelection.requestedPackKind,
    "weekly_5m"
  );
  assert.equal(
    requestContext.businessPromptTemplateSelection.selectionReason,
    "来自外部策略来源的 weekly 主干。"
  );
});
