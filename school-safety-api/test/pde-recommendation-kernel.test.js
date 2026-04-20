const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { adaptFrontendPromptInput } = require("../modules/pma/frontend-prompt-adapter");
const { runRecommendationKernel } = require("../modules/pma/recommendation-kernel");
const { loadPackManifest, loadPackProfile } = require("../modules/tr/loaders");

const projectRoot = path.resolve(__dirname, "..");
const schoolProfile = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "packs/school-safety/knowledge/rule-library", "school-safety-recommendation-profile-v1.json"), "utf8")
);
const schoolPackManifest = loadPackManifest(projectRoot);
const schoolPackProfile = loadPackProfile(projectRoot);

test("frontend prompt adapter 应把业务字段转成 PDE 内核输入", () => {
  const adapted = adaptFrontendPromptInput({
    requestId: "front_001",
    datetime: "2026年04月07日",
    prv: "浙江省",
    city: "杭州市",
    grade: "小学一年级",
    scene: "学生校内外",
    appellation: "同学们",
    durationMinutes: 5,
    contentLength: 500
  });

  assert.equal(adapted.schemaVersion, "pde_recommendation_kernel_input_v1");
  assert.equal(adapted.audienceContext.schoolStage, "primary");
  assert.equal(adapted.audienceContext.gradeDetail, "grade_1");
  assert.equal(adapted.timeContext.durationMinutes, 5);
});

test("无主题泛化输入应返回 needs_clarification，而不是乱猜主题", async () => {
  const adapted = adaptFrontendPromptInput({
    requestId: "front_002",
    datetime: "2026年04月07日",
    prv: "浙江省",
    city: "杭州市",
    grade: "小学一年级",
    scene: "学生校内外",
    durationMinutes: 5,
    naturalRequest: "给杭州余杭小学一年级班主任准备一份每周5分钟安全提醒提纲，先复盘这周校园里要注意的情况，再提醒下周和周末要盯的点，口播就行。"
  });

  const result = await runRecommendationKernel(adapted, { profile: schoolProfile });

  assert.equal(result.decisionStatus, "needs_clarification");
  assert.equal(result.recommendedTheme, null);
  assert.equal(result.recommendedPackKind, "weekly_5m");
  assert.equal(result.needClarification, true);
});

test("带防欺凌信号的 5 分钟输入应推荐 anti_bullying + weekly_5m", async () => {
  const adapted = adaptFrontendPromptInput({
    requestId: "front_003",
    datetime: "2026年04月07日",
    prv: "浙江省",
    city: "杭州市",
    grade: "小学一年级",
    scene: "学生校内外",
    durationMinutes: 5,
    naturalRequest: "给杭州余杭小学一年级班主任准备一份每周5分钟安全提醒提纲，复盘本周起哄排挤情况，再做下周前瞻。"
  });

  const result = await runRecommendationKernel(adapted, { profile: schoolProfile });

  assert.equal(result.decisionStatus, "recommended");
  assert.equal(result.recommendedTheme, "anti_bullying");
  assert.equal(result.recommendedPackKind, "weekly_5m");
  assert.equal(result.recommendedChannelType, "broadcast");
  assert.equal(result.expressionPlan.audiencePosture, "primary_lower");
  assert.equal(result.expressionPlan.audienceDepth, "primary_lower_entry");
});

test("带防溺水信号的 30 分钟输入应推荐 anti_drowning + holiday_30m", async () => {
  const adapted = adaptFrontendPromptInput({
    requestId: "front_004",
    datetime: "2026年04月07日",
    prv: "浙江省",
    city: "杭州市",
    grade: "小学四年级",
    scene: "学生校内外",
    durationMinutes: 30,
    channelPreference: "broadcast",
    naturalRequest: "给杭州余杭小学四年级准备一节30分钟假前安全专题课，重点提醒假期不要去河道池塘玩水，发现落水要先呼救。"
  });

  const result = await runRecommendationKernel(adapted, { profile: schoolProfile });

  assert.equal(result.decisionStatus, "recommended");
  assert.equal(result.recommendedTheme, "anti_drowning");
  assert.equal(result.recommendedPackKind, "holiday_30m");
  assert.equal(result.route.packKind, "holiday_30m");
});

test("1530 时序语义应补出 week / season / memorial-day / time-slot 感知", async () => {
  const adapted = adaptFrontendPromptInput({
    requestId: "front_005",
    datetime: "2026年04月05日",
    prv: "浙江省",
    city: "杭州市",
    grade: "小学三年级",
    scene: "放学前",
    durationMinutes: 5,
    naturalRequest: "给杭州小学三年级做第八周清明假前每周5分钟防溺水提醒，先复盘本周，再提醒周末不要去河道池塘边玩水。"
  });

  const result = await runRecommendationKernel(adapted, { profile: schoolProfile });

  assert.equal(result.expressionPlan.audiencePosture, "primary_middle");
  assert.equal(result.debug.normalizedIntent.timeHints.termWeek, "week_八");
  assert.equal(result.debug.normalizedIntent.timeHints.season, "spring");
  assert.equal(result.debug.normalizedIntent.timeHints.memorialDay, "qingming");
  assert.equal(result.debug.normalizedIntent.timeHints.timeSlot, "weekly_window");
  assert.ok(result.routingSignalTags.includes("memorial_day:qingming"));
});

test("P4 前移后，辅助 LLM 不再参与 P0-P3 前置仲裁，只保留澄清收口入口", async () => {
  const adapted = adaptFrontendPromptInput({
    requestId: "front_006",
    datetime: "2026年04月07日",
    prv: "浙江省",
    city: "杭州市",
    grade: "小学五年级",
    scene: "学生校内外",
    durationMinutes: 5,
    naturalRequest: "给杭州小学五年级准备一份每周5分钟安全提醒，重点是起哄排挤和辱骂，顺带提醒周末别去河道边玩水。"
  });

  const stubAssistant = {
    async runNode({ node }) {
      if (node === "theme_arbiter") {
        return {
          decisionStatus: "recommended",
          recommendedTheme: "anti_bullying",
          recommendedPackKind: "weekly_5m",
          confidence: 0.82,
          reasonCodes: ["assistant_resolved_close_theme_scores"]
        };
      }
      return null;
    }
  };

  const result = await runRecommendationKernel(adapted, {
    profile: schoolProfile,
    assistantLlmClient: stubAssistant
  });

  assert.equal(result.decisionStatus, "needs_clarification");
  assert.equal(result.recommendedTheme, null);
  assert.equal(result.needClarification, true);
  assert.ok(!result.reasonCodes.includes("assistant_resolved_close_theme_scores"));
});

test("manifest 驱动的 packProfile.pde 应能提供 PDE 候选与路由能力", async () => {
  const adapted = adaptFrontendPromptInput({
    requestId: "front_007",
    datetime: "2026年04月07日",
    prv: "浙江省",
    city: "杭州市",
    grade: "小学四年级",
    scene: "放学前",
    durationMinutes: 1,
    naturalRequest: "给杭州小学四年级做一条1分钟放学前防欺凌提醒，强调遇事立刻告诉老师或家长。"
  });

  const result = await runRecommendationKernel(adapted, {
    profile: schoolPackProfile
  });

  assert.equal(schoolPackManifest.packId, schoolPackProfile.packId);
  assert.equal(result.decisionStatus, "recommended");
  assert.equal(result.recommendedTheme, "anti_bullying");
  assert.equal(result.recommendedPackKind, "dismissal_1m");
  assert.equal(result.route.domain, "school_safety");
  assert.equal(result.route.packFamily, "school_safety");
  assert.equal(result.route.managedRequestSeed.packCapabilityId, "pack_capability.school_safety.dismissal_1m");
});

test("PDE 内核应支持由注入 profile 提供自定义主题与 Pack 候选，而不是写死 School Pack 集合", async () => {
  const customProfile = {
    domain: "campus_ops",
    channelTypes: ["broadcast", "notice", "unknown"],
    themes: [
      {
        theme: "discipline_alert",
        packFamily: "campus_ops_pack",
        keywords: ["秩序", "演练", "纪律"]
      }
    ],
    packKinds: [
      {
        capabilityId: "pack_capability.campus_ops.micro_drill",
        packKind: "micro_drill",
        packFamily: "campus_ops_pack",
        domain: "campus_ops",
        durationMinutes: 7,
        requiredKeywords: ["7分钟"],
        supportKeywords: ["演练", "复盘"],
        defaultChannelType: "notice",
        preferredStructure: ["title", "action_list"],
        timeSignalBoosts: [
          {
            field: "termWeek",
            exists: true,
            scoreBoost: 1
          }
        ]
      }
    ],
    expressionPlanner: {
      audiencePostureRules: [
        {
          gradeDetails: ["grade_3", "grade_4"],
          posture: "custom_primary_middle"
        }
      ]
    }
  };
  const adapted = adaptFrontendPromptInput({
    requestId: "front_008",
    datetime: "2026年04月07日",
    prv: "浙江省",
    city: "杭州市",
    grade: "小学三年级",
    scene: "学生校内外",
    durationMinutes: 7,
    naturalRequest: "给小学三年级准备一份7分钟纪律演练复盘提纲，聚焦班级秩序与演练动作。"
  });

  const result = await runRecommendationKernel(adapted, {
    profile: customProfile
  });

  assert.equal(result.decisionStatus, "recommended");
  assert.equal(result.recommendedTheme, "discipline_alert");
  assert.equal(result.recommendedPackKind, "micro_drill");
  assert.equal(result.recommendedChannelType, "notice");
  assert.equal(result.expressionPlan.audiencePosture, "custom_primary_middle");
  assert.equal(result.route.domain, "campus_ops");
  assert.equal(result.route.packFamily, "campus_ops_pack");
  assert.equal(result.route.managedRequestSeed.packCapabilityId, "pack_capability.campus_ops.micro_drill");
});

test("P0 holiday_window 命中后应直接锁定 holiday_30m，后序一般场景不得覆盖", async () => {
  const result = await runRecommendationKernel({
    schemaVersion: "pde_recommendation_kernel_input_v1",
    requestId: "kernel_task183_p0_001",
    rawRequest: "给家长发一条假前校园安全提醒，简短一点。",
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110",
      regionPrecision: "district"
    },
    audienceContext: {
      schoolStage: "primary",
      gradeDetail: "grade_4",
      targetAudience: "parent"
    },
    timeContext: {
      datetime: "2026-04-03T16:00:00+08:00",
      scene: "school_day",
      durationMinutes: 30,
      season: "spring",
      memorialDay: "qingming",
      timeSlot: "holiday_anchor_window"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "medium"
    },
    frontendPromptFields: {
      durationMinutes: 30
    },
    recommendationSignals: {
      strongSignals: [
        {
          factType: "holiday_window",
          factId: "tf_holiday_window_test_001",
          summaryText: "当前已进入清明假前窗口。",
          themeHints: [],
          packKindHints: ["holiday_30m"]
        }
      ],
      weatherSignals: [],
      localityRiskBaseline: {
        ruleId: "hz_yuhang_water_risk_first",
        priorityTheme: "anti_drowning",
        reasonCode: "district_water_risk_first",
        urgencyFloor: "medium_high",
        watchlist: ["waterside_activity"],
        packKindHint: "weekly_5m"
      },
      generalSceneSignals: [
        {
          signalType: "bullying_keywords",
          themeHint: "anti_bullying",
          reasonCode: "scene_bullying_keywords"
        },
        {
          signalType: "weekly_window",
          packKindHint: "weekly_5m",
          reasonCode: "scene_weekly_window"
        }
      ]
    }
  }, { profile: schoolProfile });

  assert.equal(result.decisionStatus, "recommended");
  assert.equal(result.recommendedTheme, "holiday_travel_safety");
  assert.equal(result.recommendedPackKind, "holiday_30m");
  assert.equal(result.primaryRecommendation.decisionLayer, "P0");
  assert.equal(result.primaryRecommendation.signalType, "holiday_window");
  assert.equal(result.needClarification, false);
});

test("P1 weather_now 应让同一区域高温与雷雨按中强分层得到不同主推荐，而不是一起停在澄清", async () => {
  const baseInput = {
    schemaVersion: "pde_recommendation_kernel_input_v1",
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330113",
      regionPrecision: "district"
    },
    audienceContext: {
      schoolStage: "primary",
      gradeDetail: "grade_4",
      targetAudience: "parent"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "short"
    },
    frontendPromptFields: {},
    recommendationSignals: {
      strongSignals: [],
      localityRiskBaseline: {
        ruleId: "hz_linping_urban_order_baseline",
        priorityTheme: "anti_bullying",
        reasonCode: "urban_order_risk_baseline",
        urgencyFloor: "medium",
        watchlist: ["traffic_order", "activity_order"],
        packKindHint: "weekly_5m"
      },
      generalSceneSignals: []
    }
  };

  const highTemperature = await runRecommendationKernel({
    ...baseInput,
    requestId: "kernel_task183_p1_heat_001",
    rawRequest: "今天临平气温很高，给小学家长发一条简短安全提醒。",
    frontendPromptFields: {
      durationMinutes: 5
    },
    timeContext: {
      datetime: "2026-06-20T16:00:00+08:00",
      scene: "school_day",
      durationMinutes: 5,
      season: "summer",
      memorialDay: null,
      timeSlot: "weekly_window"
    },
    recommendationSignals: {
      ...baseInput.recommendationSignals,
      weatherSignals: [
        {
          factType: "weather_now",
          factId: "tf_weather_heat_test_001",
          summaryText: "今天高温闷热。",
          categories: ["high_temperature"],
          isVerifiedSource: true,
          signalStrength: "background",
          weatherStrengthTier: "medium",
          themeHints: [],
          genericOnly: false
        }
      ]
    }
  }, { profile: schoolProfile });

  const thunderstorm = await runRecommendationKernel({
    ...baseInput,
    requestId: "kernel_task183_p1_storm_001",
    rawRequest: "明天临平放学前雷雨明显，给小学家长发一条简短安全提醒。",
    frontendPromptFields: {
      durationMinutes: 1
    },
    timeContext: {
      datetime: "2026-06-21T16:00:00+08:00",
      scene: "放学前",
      durationMinutes: 1,
      season: "summer",
      memorialDay: null,
      timeSlot: "dismissal_window"
    },
    recommendationSignals: {
      ...baseInput.recommendationSignals,
      weatherSignals: [
        {
          factType: "weather_now",
          factId: "tf_weather_storm_test_001",
          summaryText: "明天有雷雨和短时强降雨。",
          categories: ["thunderstorm", "heavy_rain"],
          isVerifiedSource: true,
          signalStrength: "strong",
          weatherStrengthTier: "strong",
          themeHints: [],
          genericOnly: false
        }
      ]
    }
  }, { profile: schoolProfile });

  assert.equal(highTemperature.decisionStatus, "recommended");
  assert.equal(thunderstorm.decisionStatus, "recommended");
  assert.equal(highTemperature.primaryRecommendation.decisionLayer, "P2");
  assert.equal(thunderstorm.primaryRecommendation.decisionLayer, "P1");
  assert.notEqual(highTemperature.recommendedTheme, thunderstorm.recommendedTheme);
  assert.notEqual(highTemperature.recommendedPackKind, thunderstorm.recommendedPackKind);
  assert.notEqual(highTemperature.primaryRecommendation.urgency, thunderstorm.primaryRecommendation.urgency);
});

test("P2 结构化属地底板在无 P0/P1 时应可直接主导默认推荐方向", async () => {
  const result = await runRecommendationKernel({
    schemaVersion: "pde_recommendation_kernel_input_v1",
    requestId: "kernel_task186_p2_structured_001",
    rawRequest: "给小学家长做一条放学前常规安全提醒，简短一些。",
    regionContext: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: null,
      regionPrecision: "city"
    },
    audienceContext: {
      schoolStage: "primary",
      gradeDetail: "grade_4",
      targetAudience: "parent"
    },
    timeContext: {
      datetime: "2026-06-12T16:00:00+08:00",
      scene: "放学前",
      durationMinutes: 1,
      season: "summer",
      memorialDay: null,
      timeSlot: "dismissal_window"
    },
    operatorPreferences: {
      channelPreference: "parent_group",
      tonePreference: "warm",
      lengthPreference: "short"
    },
    frontendPromptFields: {
      durationMinutes: 1
    },
    recommendationSignals: {
      strongSignals: [],
      weatherSignals: [],
      localityRiskBaseline: {
        context: {
          campusLocale: "urban",
          urbanicity: "urban",
          trafficExposure: "high"
        },
        matchedPortraitIds: ["urban_pickup_order_school"],
        matchedBaselineIds: ["generic_urban_order_baseline"],
        appliedFactors: [
          "campusLocale:urban",
          "trafficExposure:high",
          "urban_order",
          "pickup_congestion"
        ],
        primaryBaseline: {
          baselineId: "generic_urban_order_baseline",
          priorityTheme: "anti_bullying",
          reasonCode: "portrait_urban_order_default",
          urgencyFloor: "medium",
          packKindHint: "dismissal_1m",
          portraitRefs: ["urban_pickup_order_school"]
        },
        secondaryEntries: [
          {
            signalType: "traffic_order",
            reasonCode: "portrait_urban_order_default",
            summary: "traffic_order",
            decisionLayer: "P2",
            urgency: "medium",
            baselineId: "generic_urban_order_baseline",
            portraitIds: ["urban_pickup_order_school"],
            factors: ["trafficExposure:high", "urban_order"],
            effectMode: "primary_candidate"
          }
        ]
      },
      generalSceneSignals: [
        {
          signalType: "dismissal_window",
          packKindHint: "dismissal_1m",
          reasonCode: "scene_dismissal_window"
        }
      ]
    }
  }, { profile: schoolProfile });

  assert.equal(result.decisionStatus, "recommended");
  assert.equal(result.recommendedTheme, "anti_bullying");
  assert.equal(result.recommendedPackKind, "dismissal_1m");
  assert.equal(result.primaryRecommendation.decisionLayer, "P2");
  assert.equal(result.primaryRecommendation.sourceMeta.baselineId, "generic_urban_order_baseline");
  assert.deepEqual(result.primaryRecommendation.sourceMeta.portraitIds, ["urban_pickup_order_school"]);
});
