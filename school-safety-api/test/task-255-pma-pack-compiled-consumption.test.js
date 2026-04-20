"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function buildDependencies() {
  const packRegistry = getPackRegistry(projectRoot);
  const packBundle = packRegistry.getActivePack();

  return {
    packRegistry,
    packBundle,
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null,
    dynamicFactDetector: createDynamicFactDetector()
  };
}

function buildCompiledConflictInput(overrides = {}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task255_compiled_conflict_001",
    inputSource: "school_console",
    naturalRequest: "给初中七年级学生发一条30分钟假前长提醒，讲清假期风险。",
    schoolContext: {
      role: "teacher",
      schoolStage: "middle",
      gradeDetail: "grade_7",
      targetAudience: "student",
      campusLocale: "urban"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "long",
      mustAvoid: [],
      preferredThemes: []
    },
    packInput: {
      school: {
        datetime: "2026年04月14日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene: "放学前家长群提醒",
        appellation: "家长们",
        tagCount: 3,
        contentLenth: 200,
        compiledRequestContext: {
          schemaVersion: "school_safety_pack_request_compiled_context_v1",
          audience: {
            schoolStage: "primary",
            gradeDetail: "grade_1",
            targetAudience: "parent"
          },
          time: {
            currentTimeTag: "放学前",
            durationMinutes: 1,
            timeSlot: "dismissal_window",
            scene: "放学前家长群提醒",
            datetime: "2026年04月14日",
            packKindHint: "dismissal_1m",
            lengthPreference: "short"
          },
          prepareAdmission: {
            resolvedRegion: {
              countryCode: "CN",
              provinceCode: "330000",
              cityCode: "330200",
              districtCode: "330203",
              streetCode: null,
              campusCode: null,
              regionPrecision: "district",
              provinceName: "浙江省",
              cityName: "宁波市"
            },
            resolvedAudience: "parent",
            policy: {
              hardRequiredFields: [
                "intent.scenario"
              ]
            }
          },
          businessPromptTemplateSelection: {
            requestedPackKind: "dismissal_1m",
            selectionMode: "business_prompt_backbone",
            selectionSource: "business_prompt_backbone",
            selectionReason: "由 Pack 编译结果指定一句提醒主干。",
            businessPromptBackboneSummary: "先按 dismissal_1m 主干组织请求。",
            evidenceTerms: [
              "pack_kind_hint:dismissal_1m"
            ]
          }
        }
      }
    },
    ...overrides
  };
}

test("task255 recommendation-engine 应优先消费 Pack 编译好的 audience 与 time", async () => {
  const result = await buildRecommendationResult(buildCompiledConflictInput(), buildDependencies());
  const adapted = result.adaptedInput;

  assert.equal(adapted.audienceContext.schoolStage, "primary");
  assert.equal(adapted.audienceContext.gradeDetail, "grade_1");
  assert.equal(adapted.audienceContext.targetAudience, "parent");
  assert.equal(adapted.timeContext.durationMinutes, 1);
  assert.equal(adapted.timeContext.currentTimeTag, "放学前");
  assert.equal(adapted.frontendPromptFields.packKindHint, "dismissal_1m");
  assert.equal(adapted.packInput.school.compiledRequestContext.time.durationMinutes, 1);
});

test("task255 managed-request-builder 应优先消费 Pack 编译好的主干选择与地区结果", async () => {
  const input = buildCompiledConflictInput({
    requestId: "task255_managed_request_001"
  });
  const dependencies = buildDependencies();
  const recommendationBundle = await buildRecommendationResult(input, dependencies);
  const candidate = buildManagedRequestCandidate(input, recommendationBundle, dependencies);

  assert.equal(candidate.managedBy.packKindSource, "business_prompt_backbone");
  assert.equal(
    candidate.managedRequest.requestContext.businessPromptTemplateSelection.requestedPackKind,
    "dismissal_1m"
  );
  assert.equal(
    candidate.managedRequest.requestContext.businessPromptTemplateSelection.selectionReason,
    "由 Pack 编译结果指定一句提醒主干。"
  );
  assert.equal(candidate.managedRequest.region.cityCode, "330200");
  assert.equal(candidate.managedRequest.region.districtCode, "330203");
  assert.equal(candidate.managedRequest.audience.primaryGroup, "parent");
  assert.equal(candidate.managedRequest.audience.schoolStage, "primary");
  assert.equal(candidate.managedRequest.audience.gradeDetail, "grade_1");
});
