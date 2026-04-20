"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { buildRecommendationResult } = require("../modules/pma/recommendation-engine");
const { buildManagedRequestCandidate } = require("../modules/pma/managed-request-builder");
const { buildDeliveryCandidateCheck } = require("../modules/tr/delivery-candidate-checker");
const { createSessionStore } = require("../modules/tr/session-store");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, relativePath), "utf8"));
}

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

test("task215 已核验天气事实泛请求应推荐到 extreme_weather_general_safety 且闭合 packKind", async () => {
  const input = {
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task215_verified_weather_001",
    inputSource: "teacher_console",
    naturalRequest: "今天临平天气变化较大，给家长发一条校园安全提醒，尽量结合实时天气提示。",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_2",
      targetAudience: "parent",
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330113",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-04-11T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-11T00:00:00+08:00",
        endAt: "2026-04-11T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "task215_weather_now_001",
        freshnessStatus: "verified_current",
        summaryText: "今天临平有雷雨和短时强降雨。",
        allowedExpressionScope: "weather_now"
      }
    ],
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };

  const recommendationBundle = await buildRecommendationResult(input, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "recommended");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, "extreme_weather_general_safety");
  assert.ok(recommendationBundle.recommendation_result.packRecommendation.packKind);
  assert.equal(recommendationBundle.recommendation_result.primaryRecommendation.decisionLayer, "P1");
});

test("task215 地区 + 年级 + school_day 泛请求应保守收敛，不再轻易澄清", async () => {
  const base = {
    schemaVersion: "school_safety_recommendation_input_v0",
    inputSource: "teacher_console",
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330113",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-04-11T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-11T00:00:00+08:00",
        endAt: "2026-04-11T23:59:59+08:00"
      }
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  };

  const grade2 = await buildRecommendationResult({
    ...base,
    requestId: "task215_grade2_001",
    naturalRequest: "请根据浙江省杭州市临平区二年级家长群的场景，智能推荐一条适合发群的学校安全提醒，并直接生成可发内容。",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_2",
      targetAudience: "parent",
      campusLocale: "urban"
    },
    verifiedDynamicFactDigest: []
  }, buildDependencies());

  const grade7 = await buildRecommendationResult({
    ...base,
    requestId: "task215_grade7_001",
    naturalRequest: "请根据浙江省杭州市临平区七年级家长群的场景，智能推荐一条适合发群的学校安全提醒，并直接生成可发内容。",
    schoolContext: {
      role: "teacher",
      schoolStage: "middle",
      gradeDetail: "grade_7",
      targetAudience: "parent",
      campusLocale: "urban"
    },
    verifiedDynamicFactDigest: []
  }, buildDependencies());

  assert.equal(grade2.recommendation_result.decisionStatus, "recommended");
  assert.equal(grade7.recommendation_result.decisionStatus, "recommended");
  assert.equal(grade2.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.equal(grade7.recommendation_result.packRecommendation.packKind, "weekly_5m");
  assert.equal(grade2.recommendation_result.recommendedTheme.scenario, grade7.recommendation_result.recommendedTheme.scenario);
  assert.notEqual(grade2.inferred.audienceDepth, grade7.inferred.audienceDepth);
});

test("task215 纯弱泛请求仍应保持 needs_clarification", async () => {
  const recommendationBundle = await buildRecommendationResult({
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task215_weak_generic_001",
    inputSource: "teacher_console",
    naturalRequest: "给家长发一条校园安全提醒",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_2",
      targetAudience: "parent",
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330113",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-04-11T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-11T00:00:00+08:00",
        endAt: "2026-04-11T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [],
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  }, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "needs_clarification");
});

test("task215 未核验天气异常仍应保守不越权", async () => {
  const recommendationBundle = await buildRecommendationResult({
    schemaVersion: "school_safety_recommendation_input_v0",
    requestId: "task215_weather_unverified_001",
    inputSource: "teacher_console",
    naturalRequest: "今天临平天气有点异常，给家长发一条校园安全提醒，先别太具体。",
    schoolContext: {
      role: "teacher",
      schoolStage: "primary",
      gradeDetail: "grade_2",
      targetAudience: "parent",
      campusLocale: "urban"
    },
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330113",
      regionPrecision: "district"
    },
    timeContext: {
      requestTime: "2026-04-11T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      currentTimeTag: "school_day",
      eventWindow: {
        startAt: "2026-04-11T00:00:00+08:00",
        endAt: "2026-04-11T23:59:59+08:00"
      }
    },
    verifiedDynamicFactDigest: [
      {
        factType: "weather_now",
        factId: "task215_weather_unverified_fact_001",
        freshnessStatus: "pending_review",
        summaryText: "天气变化较大。",
        allowedExpressionScope: "weather_now"
      }
    ],
    operatorPreferences: {
      channelPreference: "parent_group",
      lengthPreference: "short",
      tonePreference: "warm",
      mustAvoid: [],
      preferredThemes: []
    }
  }, buildDependencies());

  assert.equal(recommendationBundle.recommendation_result.decisionStatus, "needs_clarification");
  assert.equal(recommendationBundle.recommendation_result.recommendedTheme.scenario, null);
});

test("task215 delivery candidate 的结果桶语义应与可交付检查面保持一致", () => {
  const controlled = buildDeliveryCandidateCheck({
    handoff: {
      expression_preferences: {
        lengthPolicy: {
          targetRange: [130, 220],
          softCeiling: 260,
          hardCeiling: 320
        }
      }
    },
    firstDraftExecution: {
      routeMeta: {
        ok: true
      }
    },
    firstDraft: {
      title: "安全提醒",
      body: "各位家长好，本周重点提醒孩子上下学路上遵守秩序、注意过街安全，也请家长接送时别在校门口扎堆。",
      sections: []
    },
    firstDraftCheck: {
      issues: []
    },
    repairExecution: null,
    repairedDraft: null,
    repairDraftCheck: null,
    finalGuardrailDecision: {
      allowed: true
    }
  });

  const blocked = buildDeliveryCandidateCheck({
    handoff: {
      expression_preferences: {
        lengthPolicy: {
          targetRange: [130, 220],
          softCeiling: 260,
          hardCeiling: 320
        }
      }
    },
    firstDraftExecution: {
      routeMeta: {
        ok: true
      }
    },
    firstDraft: {
      title: "",
      body: "",
      sections: []
    },
    firstDraftCheck: {
      issues: [
        {
          issueType: "pack_structure_missing"
        }
      ]
    },
    repairExecution: null,
    repairedDraft: null,
    repairDraftCheck: null,
    finalGuardrailDecision: {
      allowed: false
    }
  });

  assert.equal(controlled.deliveryBucket, "受控交付");
  assert.equal(controlled.deliveryBucketCode, "controlled_delivery");
  assert.ok(["delivery_test_candidate", "allowed_with_length_warning"].includes(controlled.candidateStatus));
  assert.equal(blocked.deliveryBucket, "暂不可交付");
  assert.equal(blocked.deliveryBucketCode, "not_ready");
  assert.equal(blocked.candidateStatus, "content_blocked");
});
