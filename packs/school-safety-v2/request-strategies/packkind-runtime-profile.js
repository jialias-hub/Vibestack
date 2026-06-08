"use strict";

const { getDismissalOpeningPolicy } = require("./dismissal-1m-schema-policy");
const { getSchoolPackKindSharedConfigMap } = require("./packkind-shared-config");

const PACKKIND_SHARED_CONFIG_MAP = getSchoolPackKindSharedConfigMap();
const DISMISSAL_OPENING_POLICY = getDismissalOpeningPolicy();

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function buildRuntimeStrategy(packKind, overrides = {}) {
  return {
    strategyWeight: "standard",
    latencyProfile: "standard",
    firstDraftMode: "structured_generation",
    draftCheckMode: "structured_validation",
    repairMode: "targeted_revision",
    finisherMode: "deterministic_finalize",
    targetP95Ms: 120000,
    firstDraftBudgetMs: 60000,
    draftCheckBudgetMs: 30000,
    validationBudgetMs: 30000,
    repairBudgetMs: 60000,
    syncRepairBudgetMs: 60000,
    finisherBudgetMs: 60000,
    maxTotalRuntimeMs: 220000,
    maxRepairRounds: 1,
    firstDraftMaxTokens: 1200,
    draftCheckMaxTokens: 360,
    repairMaxTokens: 1200,
    finisherMaxTokens: 900,
    firstDraftOutputMode: "json_schema",
    firstDraftStructuredOutputMode: "json_schema",
    postFinisherCheckMode: "always",
    semanticCheck: null,
    ...overrides
  };
}

const GENERAL_LONGFORM_OPENING_POLICY = Object.freeze({
  factTransitionRequired: true,
  educationEventBeforeUserThemeWhenAdmitted: true,
  topicLeadRequired: true,
  topicEntrySentenceLimit: 2,
  factualLeadSentenceLimit: 1,
  disallowedEmptyBridgePhrases: [
    "趁着这个节点",
    "借这个机会",
    "借这个时间",
    "借这个日子",
    "借这次机会",
    "趁这个日子"
  ],
  disallowedSelfReferentialLeadPhrases: [
    "今天我们来讲",
    "今天我们讲一讲",
    "今天我们说的，就是",
    "今天提醒大家的，就是",
    "今天讲的",
    "今天要说的",
    "今天我们的",
    "我们今天的",
    "今天我们一起",
    "今天我们一起牢记",
    "今天我们一起来",
    "我们今天一起",
    "我们一起来理清",
    "今天我们专门",
    "我们今天专门",
    "我们今天就来",
    "今天我们就来",
    "今天我们先",
    "今天先把",
    "今天先从",
    "今天先来",
    "今天就先",
    "今天的安全提醒",
    "今天专门",
    "今天专门梳理",
    "接下来就给大家讲一讲",
    "我们今天专门梳理",
    "我们先来",
    "今天我们重点讲",
    "今天我们明确",
    "今天我们集中讲一讲",
    "今天我们专门针对",
    "今天专门讲",
    "今天专门来讲",
    "今天专门说",
    "今天专门提醒",
    "今天专门提醒大家",
    "今天专门强调",
    "我们先把"
  ]
});

const GENERAL_LONGFORM_PROMPT_SKELETON = Object.freeze({
  opening: {
    topicLeadRequired: true,
    avoidFormulaicIntro: true
  },
  segmentation: {
    moduleBlockPreferred: true,
    oneThemePerParagraph: true,
    bracketLineStandalone: true
  },
  closure: {
    requireActionableClosing: true
  }
});

const GENERAL_LONGFORM_PROMPT_STRATEGY = Object.freeze({
  singleThemeRequiredPointMax: 4,
  validationBlockingRequiredPointMax: 0,
  validationEvidenceSlotMax: 4,
  multiThemeRequiredPointMode: "one_point_per_theme",
  includeCandidateReference: false,
  includeOptionalReference: true,
  compactRepairPrompt: true
});

const GENERAL_LONGFORM_OPTIONAL_SUPPORT_POINT_POLICY = Object.freeze({
  maxPoints: 2,
  maxTextLength: null
});

const GENERAL_LONGFORM_RUNTIME_STRATEGY_OVERRIDES = Object.freeze({
  draftCheckMode: "hybrid_check",
  repairMode: "targeted_revision",
  postFinisherCheckMode: "always"
});

const WEEKLY_5M_FAST_RUNTIME_STRATEGY_OVERRIDES = Object.freeze({
  strategyWeight: "lightweight",
  latencyProfile: "fast",
  draftCheckMode: "hybrid_check",
  repairMode: "micro_repair",
  targetP95Ms: 60000,
  firstDraftBudgetMs: 20000,
  draftCheckBudgetMs: 14000,
  validationBudgetMs: 20000,
  repairBudgetMs: 16000,
  syncRepairBudgetMs: 16000,
  finisherBudgetMs: 12000,
  maxTotalRuntimeMs: 90000,
  firstDraftMaxTokens: 1100,
  draftCheckMaxTokens: 220,
  repairMaxTokens: 1100,
  finisherMaxTokens: 180,
  firstDraftOutputMode: "json_schema",
  firstDraftStructuredOutputMode: "json_schema",
  postFinisherCheckMode: "reuse_pre_finisher_pass_when_deterministic",
  maxRepairRounds: 2
});

const HOLIDAY_30M_FAST_RUNTIME_STRATEGY_OVERRIDES = Object.freeze({
  strategyWeight: "standard",
  latencyProfile: "fast",
  draftCheckMode: "hybrid_check",
  repairMode: "micro_repair",
  targetP95Ms: 120000,
  firstDraftBudgetMs: 45000,
  draftCheckBudgetMs: 18000,
  validationBudgetMs: 24000,
  repairBudgetMs: 24000,
  syncRepairBudgetMs: 24000,
  finisherBudgetMs: 15000,
  maxTotalRuntimeMs: 150000,
  firstDraftMaxTokens: 1800,
  draftCheckMaxTokens: 180,
  repairMaxTokens: 1800,
  finisherMaxTokens: 260,
  firstDraftOutputMode: "json_schema",
  firstDraftStructuredOutputMode: "json_schema",
  postFinisherCheckMode: "reuse_pre_finisher_pass_when_deterministic",
  maxRepairRounds: 2
});

const WEEKLY_5M_STUDENT_AUDIENCE_PROFILES = Object.freeze({
  lower_primary: {
    toneRequirement: "warm_simple_child_facing",
    directAddressSignals: ["小朋友们"],
    openingSignals: ["小朋友们"],
    toneGuidance: "语气要温和、顺口、具体，先把这周要记住的重点带出来，再一条一条讲眼前能做到的动作；不要转成家长提醒，也不要堆制度词。",
    closureAcceptedSignals: [
      "把这几条记清楚，这周碰到这些地方就知道怎么做了。",
      "先把这些要点做对，很多危险就能早一点避开。",
      "把刚才这几条记住，接下来几天都照着做。"
    ]
  },
  upper_primary: {
    toneRequirement: "clear_primary_actionable",
    directAddressSignals: ["同学们"],
    openingSignals: ["同学们"],
    toneGuidance: "语气清楚、直接、有提醒感；按重点分段展开，每条先点风险，再讲正确做法，可补一句简短原因，但不要写成群公告。",
    closureAcceptedSignals: [
      "这几条不是听完就过，接下来几天都要照着做。",
      "把重点记住，很多风险其实都能提前避开。",
      "先把这些动作做对，接下来几天会更稳当。"
    ]
  },
  middle_school: {
    toneRequirement: "respectful_reasoned_actionable",
    directAddressSignals: ["同学们"],
    openingSignals: ["同学们"],
    toneGuidance: "语气要尊重、克制、讲清要点；每条重点先点风险，再讲动作和求助动作，可补一句必要原因，不要写成学校工作说明。",
    closureAcceptedSignals: [
      "把这些提醒记住，很多风险都能提前避开。",
      "先把这些重点落到行动里，比口头记住更重要。",
      "拿不准的时候先停一步，再按刚才说的原则判断。"
    ]
  },
  high_school: {
    toneRequirement: "concise_autonomy_responsibility",
    directAddressSignals: ["同学们"],
    openingSignals: ["同学们"],
    toneGuidance: "语气成熟、简洁、有判断感；每条重点讲清风险、分寸和自我约束，不要幼化，也不要说教式堆口号。",
    closureAcceptedSignals: [
      "把这些提醒放到行动里，比口头记住更重要。",
      "重点不是听过，而是接下来几天真正照着做。",
      "遇到复杂情况时，先按刚才说的原则做判断。"
    ]
  }
});

function buildLongformPackRuntimeProfile(packKind, {
  deliveryScene,
  openingPolicyOverrides = {},
  promptSkeletonOverrides = {},
  promptStrategyOverrides = {},
  optionalSupportPointPolicyOverrides = {},
  runtimeStrategyOverrides = {}
} = {}) {
  return {
    promptVariant: "general",
    openingPolicy: {
      ...clone(GENERAL_LONGFORM_OPENING_POLICY),
      ...clone(openingPolicyOverrides)
    },
    promptSkeleton: {
      opening: {
        ...clone(GENERAL_LONGFORM_PROMPT_SKELETON.opening),
        ...clone(promptSkeletonOverrides.opening)
      },
      segmentation: {
        ...clone(GENERAL_LONGFORM_PROMPT_SKELETON.segmentation),
        ...clone(promptSkeletonOverrides.segmentation)
      },
      closure: {
        ...clone(GENERAL_LONGFORM_PROMPT_SKELETON.closure),
        ...clone(promptSkeletonOverrides.closure)
      }
    },
    deliverySceneByRecipientMode: {
      default: deliveryScene
    },
    promptStrategy: {
      ...clone(GENERAL_LONGFORM_PROMPT_STRATEGY),
      ...clone(promptStrategyOverrides)
    },
    optionalSupportPointPolicy: {
      ...clone(GENERAL_LONGFORM_OPTIONAL_SUPPORT_POINT_POLICY),
      ...clone(optionalSupportPointPolicyOverrides)
    },
    runtimeStrategy: buildRuntimeStrategy(packKind, {
      ...GENERAL_LONGFORM_RUNTIME_STRATEGY_OVERRIDES,
      ...clone(runtimeStrategyOverrides)
    })
  };
}

const PACKKIND_RUNTIME_PROFILES = Object.freeze({
  dismissal_1m: {
    promptVariant: "general",
    openingPolicy: clone(DISMISSAL_OPENING_POLICY),
    promptSkeleton: {
      opening: {
        topicLeadRequired: true,
        factualLeadWindow: "first_two_sentences",
        eventLeadBeforeUserTheme: true,
        weatherLeadMustCarryAction: true,
        avoidFormulaicIntro: true,
        forbiddenFormulaicPhrases: [
          "现在开始讲解",
          "现在正式开始",
          "请大家认真学习",
          "下面讲几个要求"
        ]
      },
      segmentation: {
        introStandaloneParagraph: true,
        oneThemePerParagraph: true,
        bracketLineStandalone: true
      },
      closure: {
        requireActionableClosing: true,
        avoidFixedTemplate: true
      }
    },
    promptStrategy: {
      singleThemeRequiredPointMax: 2,
      multiThemeRequiredPointMode: "one_point_per_theme",
      includeCandidateReference: false,
      includeOptionalReference: false,
      compactRepairPrompt: true
    },
    deliverySceneByRecipientMode: {
      parent_group: "家长群提醒",
      default: "老师当场安全提醒"
    },
    optionalSupportPointPolicy: {
      maxPoints: 1,
      maxTextLength: 30
    },
    runtimeStrategy: buildRuntimeStrategy("dismissal_1m", {
      strategyWeight: "lightweight",
      latencyProfile: "fast",
      draftCheckMode: "hybrid_check",
      repairMode: "micro_repair",
      targetP95Ms: 30000,
      firstDraftBudgetMs: 15000,
      draftCheckBudgetMs: 12000,
      validationBudgetMs: 30000,
      repairBudgetMs: 12000,
      syncRepairBudgetMs: 12000,
      finisherBudgetMs: 12000,
      maxTotalRuntimeMs: 60000,
      firstDraftMaxTokens: 240,
      draftCheckMaxTokens: 180,
      repairMaxTokens: 360,
      finisherMaxTokens: 140,
      postFinisherCheckMode: "reuse_pre_finisher_pass_when_deterministic"
    })
  },
  weekly_5m: buildLongformPackRuntimeProfile("weekly_5m", {
    deliveryScene: "周五对学生讲的安全提醒",
    promptStrategyOverrides: {
      singleThemeRequiredPointMax: 3,
      multiThemeRequiredPointMode: "shared_action_budget",
      includeOptionalReference: false
    },
    promptSkeletonOverrides: {
      opening: {
        reviewThenFocus: false,
        pointLeadRequired: true
      },
      segmentation: {
        orderedPointBlocks: true,
        introStandaloneParagraph: true,
        transitionBetweenThemes: true
      },
      closure: {
        allowShortReviewSummary: true,
        allowFamilyCarryLine: false
      }
    },
    optionalSupportPointPolicyOverrides: {
      maxPoints: 2,
      maxTextLength: 40
    },
    runtimeStrategyOverrides: {
      ...WEEKLY_5M_FAST_RUNTIME_STRATEGY_OVERRIDES
    }
  }),
  holiday_30m: buildLongformPackRuntimeProfile("holiday_30m", {
    deliveryScene: "安全专题提醒",
    openingPolicyOverrides: {
      disallowedEmptyBridgePhrases: [
        "趁着这个节点",
        "借这个机会",
        "借这个时间",
        "借这个日子",
        "借这次机会",
        "趁这个日子",
        "借着这个状况",
        "借着这个情况",
        "借着这个天气",
        "趁着这个状况",
        "趁着这个情况",
        "趁着这个天气"
      ]
    },
    promptStrategyOverrides: {
      singleThemeRequiredPointMax: 7,
      validationBlockingRequiredPointMax: 3,
      validationEvidenceSlotMax: 1,
      multiThemeRequiredPointMode: "shared_action_budget",
      includeCandidateReference: false,
      includeOptionalReference: false
    },
    promptSkeletonOverrides: {
      opening: {
        reviewThenFocus: false,
        pointLeadRequired: true,
        riskAnchorRequired: true
      },
      segmentation: {
        orderedPointBlocks: true,
        introStandaloneParagraph: true,
        transitionBetweenThemes: true
      },
      closure: {
        allowShortReviewSummary: true,
        allowFamilyCarryLine: false,
        allowReturnToMainThemeSummary: true
      }
    },
    optionalSupportPointPolicyOverrides: {
      maxPoints: 2,
      maxTextLength: 40
    },
    runtimeStrategyOverrides: {
      ...HOLIDAY_30M_FAST_RUNTIME_STRATEGY_OVERRIDES
    }
  })
});

function getSchoolPackKindRuntimeProfile(packKind) {
  const sharedConfig = PACKKIND_SHARED_CONFIG_MAP?.[packKind];
  const runtimeProfile = PACKKIND_RUNTIME_PROFILES?.[packKind];
  if (!sharedConfig || !runtimeProfile) {
    return null;
  }
  return clone({
    packKind,
    sharedConfig,
    ...runtimeProfile
  });
}

function getSchoolPackKindOpeningPolicy(packKind) {
  const runtimeProfile = getSchoolPackKindRuntimeProfile(packKind);
  const openingPolicy = runtimeProfile?.openingPolicy;
  return openingPolicy ? clone(openingPolicy) : null;
}

function getSchoolPackKindStudentAudienceProfile(packKind, gradeBand) {
  if (packKind !== "weekly_5m") {
    return null;
  }
  const profile = WEEKLY_5M_STUDENT_AUDIENCE_PROFILES?.[gradeBand]
    || WEEKLY_5M_STUDENT_AUDIENCE_PROFILES.upper_primary;
  return profile ? clone(profile) : null;
}

module.exports = {
  getSchoolPackKindRuntimeProfile,
  getSchoolPackKindOpeningPolicy,
  getSchoolPackKindStudentAudienceProfile
};
