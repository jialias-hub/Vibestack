"use strict";

const expressionContract = require("../profiles/school-safety-1530-expression-contract-v1.json");
const scenarioRegistry = require("../profiles/school-safety-scenario-registry-v1.json");
const { getSchoolPackKindSharedConfig, getSchoolPackKindSharedConfigMap } = require("./packkind-shared-config");
const { readSchoolPackKindThemeStylePolicyDetails } = require("./lightweight-structure-policy");

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function normalizeText(value) {
  return String(value || "").trim();
}

const PACKKIND_SHARED_CONFIG_MAP = getSchoolPackKindSharedConfigMap();
const SCENARIOS = Array.isArray(scenarioRegistry?.scenarios) ? scenarioRegistry.scenarios : [];

function listScenarioIdsByPackKind(packKind) {
  return SCENARIOS
    .filter((item) => Array.isArray(item?.supportedPackKinds) && item.supportedPackKinds.includes(packKind))
    .map((item) => item.scenarioId)
    .filter(Boolean);
}

function buildPackKindDeliveryShape(packKind) {
  if (packKind === "holiday_30m") {
    return {
      mode: "module_sections",
      paragraphSeparator: "double_newline",
      preserveNaturalParagraphs: true,
      allowHardNumbering: false,
      allowSubtitles: true
    };
  }
  return {
    mode: "natural_paragraphs",
    paragraphSeparator: "double_newline",
    preserveNaturalParagraphs: true,
    allowHardNumbering: false,
    allowSubtitles: false
  };
}

function buildGenericScenarioFinisherPolicy({ packKind, scenarioId }) {
  const contract = expressionContract?.contracts?.[packKind] || {};
  const sharedConfig = PACKKIND_SHARED_CONFIG_MAP?.[packKind] || {};
  const lengthPolicy = contract.lengthPolicy || {};
  const paragraphRange = Array.isArray(sharedConfig?.structureContractDetails?.paragraphPolicy?.preferredRange)
    ? sharedConfig.structureContractDetails.paragraphPolicy.preferredRange.slice()
    : (packKind === "holiday_30m" ? [4, 6] : [2, 3]);

  return {
    handledIssueTypes: [
      "title_format_invalid",
      "opening_missing",
      "action_points_underdeveloped",
      "safety_closure_missing",
      "grade_expression_weak",
      "parent_group_tone_weak",
      "action_point_limit_exceeded"
    ],
    paragraphizationPolicy: {
      enabled: true,
      preferNaturalParagraphs: true,
      paragraphSeparator: "double_newline",
      targetParagraphCountRange: paragraphRange,
      preserveExistingParagraphs: true,
      allowHardNumbering: false,
      allowSubtitles: packKind === "holiday_30m"
    },
    leadPolicy: {
      required: true,
      preferIndependentParagraph: true,
      allowReuseExistingParagraph: true
    },
    bodyParagraphPolicy: {
      preserveExistingCoreParagraph: true,
      preferSingleThemeParagraph: packKind === "dismissal_1m",
      allowAppendMissingActionSentencesOnly: true
    },
    closingPolicy: {
      required: true,
      preferIndependentParagraph: packKind !== "dismissal_1m",
      allowReuseExistingParagraph: true
    },
    transitionPolicy: {
      requireNaturalTransition: true,
      allowHardNumbering: false
    },
    paragraphMergePolicy: {
      preserveExistingParagraphs: true,
      keepSingleBlock: false,
      paragraphSeparator: "double_newline"
    },
    finisherPatchPolicy: {
      patchScope: "issue_only",
      preserveUnflaggedParagraphs: true,
      lockedParagraphBoundaries: true,
      allowFullRewrite: false
    },
    titlePolicy: {
      mode: "brace_wrapped_dynamic_title",
      maxInnerLength: packKind === "holiday_30m" ? 18 : 14
    },
    contentDensityPolicy: {
      targetRange: Array.isArray(lengthPolicy.targetRange) ? lengthPolicy.targetRange.slice() : [120, 220],
      preferredBodyLength: Number.isFinite(sharedConfig?.targetWordCount) ? sharedConfig.targetWordCount : 160,
      preserveSinglePrimaryScene: packKind === "dismissal_1m"
    },
    metadata: {
      packKind,
      scenarioId,
      source: "generic_packkind_finisher_policy"
    }
  };
}

function buildGenericScenarioReadinessPolicy({ packKind }) {
  const sharedConfig = PACKKIND_SHARED_CONFIG_MAP?.[packKind] || {};
  return {
    blockingIssueTypes: [
      "missing_required_point",
      "title_format_invalid",
      "channel_overlimit",
      "prohibited_claim",
      "immutable_segment_changed"
    ],
    actionPointNormalizationPolicy: packKind === "dismissal_1m"
      ? {
        minimumActionPointLimit: Number.isFinite(sharedConfig.maxCoreActionPoints) ? sharedConfig.maxCoreActionPoints : 3,
        groupRules: [],
        ignoreKeywordGroups: []
      }
      : null,
    productionReadinessChecks: {
      titleWrapperPolicy: {
        issueType: "title_format_invalid"
      }
    }
  };
}

function buildPackKindScenarioMap(packKind, itemBuilder) {
  return Object.fromEntries(
    listScenarioIdsByPackKind(packKind).map((scenarioId) => [scenarioId, itemBuilder({ packKind, scenarioId })])
  );
}

function sanitizeSentence(value) {
  return normalizeText(value).replace(/[。！？.!?]+$/u, "");
}

function buildDismissalActionPointGroups(styleDetails = {}) {
  const examples = Array.isArray(styleDetails?.bracketExamples) ? styleDetails.bracketExamples : [];
  return examples.slice(0, 3).map((item, index) => {
    const text = sanitizeSentence(item);
    return {
      actionId: `dismissal_action_group_${index + 1}`,
      displayText: text,
      keywordGroups: [[text]]
    };
  });
}

function buildDismissalScenarioBackground(styleDetails = {}) {
  const openingHint = sanitizeSentence(styleDetails?.openingHint);
  if (openingHint) {
    return `今天这段提醒，先记住：${openingHint}，`;
  }
  const focusHint = sanitizeSentence(styleDetails?.focusHint);
  if (focusHint) {
    return `今天这段提醒，重点放在：${focusHint}，`;
  }
  return "今天这段提醒，先把最要紧的动作和要点记牢，";
}

function buildDismissalScenarioFinisherPolicy({ scenarioId }) {
  const basePolicy = buildGenericScenarioFinisherPolicy({
    packKind: "dismissal_1m",
    scenarioId
  });
  const styleDetails = readSchoolPackKindThemeStylePolicyDetails({
    scenarioIds: [scenarioId],
    packKind: "dismissal_1m",
    recipientMode: "student_oral"
  }) || {};
  const themeForbiddenPhrases = Array.isArray(styleDetails?.forbiddenPhrases)
    ? styleDetails.forbiddenPhrases
    : [];

  return {
    ...basePolicy,
    handledIssueTypes: Array.from(new Set([
      "dismissal_content_too_thin",
      "scenario_background_missing",
      ...basePolicy.handledIssueTypes
    ])),
    paragraphizationPolicy: {
      ...basePolicy.paragraphizationPolicy,
      separateLeadParagraph: true,
      separateActionParagraph: true,
      separateClosingParagraph: true
    },
    finisherPatchPolicy: {
      ...basePolicy.finisherPatchPolicy,
      allowedRewriteTargets: [
        "title",
        "leadParagraph",
        "bodyParagraphs[0]",
        "closingParagraph",
        "transition"
      ]
    },
    audienceToneAdjustmentPolicy: {
      student_oral: {
        preferredKeywords: ["今天讲", "先记住", "照着做", "别硬来"],
        forbiddenPhrases: Array.from(new Set([
          "现通知如下",
          "根据学校工作安排",
          "请各位家长认真学习并严格执行",
          "刚才说的",
          "刚才这几条",
          "前面讲的",
          "家长监护",
          "家长看护",
          "家长配合"
        ].concat(themeForbiddenPhrases)))
      }
    },
    localFinisherTemplates: {
      opening: {
        default: "{{salutation}}，"
      },
      scenarioBackground: {
        default: buildDismissalScenarioBackground(styleDetails)
      },
      actionPointGroups: buildDismissalActionPointGroups(styleDetails),
      safetyClosure: {
        default: "把今天讲的重点记牢，照着做就好。",
        byAudienceMode: {
          parent_group: "回家后再顺着问一句，看看孩子有没有把今天的重点记住。"
        }
      }
    },
    metadata: {
      ...basePolicy.metadata,
      themeOpeningHint: normalizeText(styleDetails?.openingHint) || null,
      themeFocusHint: normalizeText(styleDetails?.focusHint) || null,
      themeToneBoundaryHint: normalizeText(styleDetails?.toneBoundaryHint) || null
    }
  };
}

function buildDismissalScenarioReadinessPolicy({ scenarioId }) {
  const basePolicy = buildGenericScenarioReadinessPolicy({
    packKind: "dismissal_1m",
    scenarioId
  });
  const dismissalPackKindSharedConfig = getSchoolPackKindSharedConfig("dismissal_1m") || {};

  return {
    ...basePolicy,
    blockingIssueTypes: Array.from(new Set([
      "dismissal_title_format_missing",
      "dismissal_forbidden_pattern_detected",
      "dismissal_topic_overexpanded",
      "audience_mode_mismatch",
      "dismissal_strict_immutable_changed",
      ...basePolicy.blockingIssueTypes
    ])),
    actionPointNormalizationPolicy: {
      minimumActionPointLimit: Number.isFinite(dismissalPackKindSharedConfig.maxCoreActionPoints)
        ? dismissalPackKindSharedConfig.maxCoreActionPoints
        : 3,
      groupRules: [],
      ignoreKeywordGroups: [
        ["记住这几点", "记住今天讲的", "把重点记牢", "照着做就好"]
      ]
    },
    productionReadinessChecks: {
      ...basePolicy.productionReadinessChecks,
      titleWrapperPolicy: {
        issueType: "title_format_invalid"
      }
    },
    metadata: {
      packKind: "dismissal_1m",
      scenarioId,
      source: "dismissal_generic_readiness_policy"
    }
  };
}

function getSchoolProductionFinisherPolicy() {
  const dismissalFinisherScenarios = buildPackKindScenarioMap("dismissal_1m", ({ scenarioId }) =>
    buildDismissalScenarioFinisherPolicy({ scenarioId })
  );
  const weeklyFinisherScenarios = buildPackKindScenarioMap("weekly_5m", buildGenericScenarioFinisherPolicy);
  const holidayFinisherScenarios = buildPackKindScenarioMap("holiday_30m", buildGenericScenarioFinisherPolicy);
  const dismissalReadinessScenarios = buildPackKindScenarioMap("dismissal_1m", ({ scenarioId }) =>
    buildDismissalScenarioReadinessPolicy({ scenarioId })
  );
  const weeklyReadinessScenarios = buildPackKindScenarioMap("weekly_5m", buildGenericScenarioReadinessPolicy);
  const holidayReadinessScenarios = buildPackKindScenarioMap("holiday_30m", buildGenericScenarioReadinessPolicy);

  return clone({
    finisherPoliciesByPackKind: {
      dismissal_1m: {
        packKind: "dismissal_1m",
        deliveryShape: buildPackKindDeliveryShape("dismissal_1m"),
        scenarios: dismissalFinisherScenarios
      },
      weekly_5m: {
        packKind: "weekly_5m",
        deliveryShape: buildPackKindDeliveryShape("weekly_5m"),
        scenarios: weeklyFinisherScenarios
      },
      holiday_30m: {
        packKind: "holiday_30m",
        deliveryShape: buildPackKindDeliveryShape("holiday_30m"),
        scenarios: holidayFinisherScenarios
      }
    },
    readinessPoliciesByPackKind: {
      dismissal_1m: {
        packKind: "dismissal_1m",
        scenarios: dismissalReadinessScenarios
      },
      weekly_5m: {
        packKind: "weekly_5m",
        scenarios: weeklyReadinessScenarios
      },
      holiday_30m: {
        packKind: "holiday_30m",
        scenarios: holidayReadinessScenarios
      }
    }
  });
}

module.exports = {
  getSchoolProductionFinisherPolicy
};
