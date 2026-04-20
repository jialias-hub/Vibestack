"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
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

function buildInput(overrides = {}) {
  return {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task260_compiled_only_001",
    inputSource: "school_console",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句校园安全提醒，语气自然一点，自动推荐合适主题。",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_1",
      targetAudience: "parent",
      campusLocale: "urban"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "short",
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
        contentLenth: 200
      }
    },
    ...overrides
  };
}

test("task260 managed-request-builder 不再直接读取原始 School 请求策略树", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../modules/pma/managed-request-builder.js"),
    "utf8"
  );

  assert.doesNotMatch(source, /requestCompilationPolicy/);
  assert.doesNotMatch(source, /structuredFrontendPrepareAdmission/);
  assert.doesNotMatch(source, /getRequestCompilationPolicy/);
  assert.doesNotMatch(source, /getPrepareAdmissionPolicy/);
});

test("task260 缺少编译好的 prepare policy 与业务主干时应返回明确缺口，而不是回退原始策略树", async () => {
  const dependencies = buildDependencies();
  const input = buildInput({
    requestId: "task260_missing_compiled_context_001",
    naturalRequest: "今天给杭州市余杭区小学一年级家长群发一句消防安全提醒，语气自然一点。",
    packInput: {
      school: {
        datetime: "2026年04月14日",
        prv: "浙江省",
        city: "杭州市",
        grade: "小学一年级",
        scene: "消防安全提醒",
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
            scene: "消防安全提醒",
            datetime: "2026年04月14日",
            packKindHint: "dismissal_1m",
            lengthPreference: "short"
          },
          prepareAdmission: {
            resolvedRegion: {
              countryCode: "CN",
              provinceCode: "330000",
              cityCode: "330100",
              districtCode: "330110",
              streetCode: null,
              campusCode: null,
              regionPrecision: "district",
              provinceName: "浙江省",
              cityName: "杭州市"
            },
            resolvedAudience: "parent"
          }
        },
        compiledRequestArtifacts: {
          audiencePlan: {
            targetAudience: "parent"
          },
          timePlan: {
            durationToPackKind: {}
          },
          prepareAdmissionPlan: null,
          businessPromptBackbonePlan: null,
          regionBindingIndex: {}
        }
      }
    }
  });
  const recommendationBundle = await buildRecommendationResult(input, dependencies);
  const tamperedBundle = JSON.parse(JSON.stringify(recommendationBundle));

  const candidate = buildManagedRequestCandidate(input, tamperedBundle, dependencies);

  assert.equal(candidate.candidateStatus, "partial_candidate");
  assert.equal(candidate.deliveryBucketCode, "not_ready");
  assert.deepEqual(candidate.managedRequest.requestContext.prepareAdmission.policy, {});
  assert.equal(candidate.managedRequest.requestContext.businessPromptTemplateSelection, null);
  assert.equal(candidate.managedRequest.requestContext.sceneBundle, null);
  assert.equal(candidate.managedRequest.requestContext.deliveryMode, null);
  assert.deepEqual(
    candidate.missingFields
      .filter((item) => item.reasonCode.startsWith("missing_compiled_"))
      .map((item) => item.fieldKey)
      .sort(),
    [
      "requestContext.businessPromptTemplateSelection",
      "requestContext.deliveryMode",
      "requestContext.sceneBundle"
    ]
  );
});
