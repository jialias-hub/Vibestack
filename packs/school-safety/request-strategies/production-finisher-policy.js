"use strict";

const expressionContract = require("../profiles/school-safety-1530-expression-contract-v1.json");

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function buildDismissalTrafficFinisherPolicy() {
  const dismissalContract = expressionContract?.contracts?.dismissal_1m || {};
  const lengthPolicy = dismissalContract.lengthPolicy || {};

  return {
    packKind: "dismissal_1m",
    deliveryShape: {
      mode: "natural_paragraphs",
      paragraphSeparator: "double_newline",
      preserveNaturalParagraphs: true,
      allowHardNumbering: false,
      allowSubtitles: false
    },
    scenarios: {
      traffic_safety: {
        handledIssueTypes: [
          "title_format_invalid",
          "dismissal_content_too_thin",
          "opening_missing",
          "scenario_background_missing",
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
          targetParagraphCountRange: [3, 3],
          preserveExistingParagraphs: true,
          allowHardNumbering: false,
          allowSubtitles: false,
          separateLeadParagraph: true,
          separateActionParagraph: true,
          separateClosingParagraph: true
        },
        leadPolicy: {
          required: true,
          preferIndependentParagraph: true,
          allowReuseExistingParagraph: true
        },
        bodyParagraphPolicy: {
          preserveExistingCoreParagraph: true,
          preferSingleThemeParagraph: true,
          allowAppendMissingActionSentencesOnly: true
        },
        closingPolicy: {
          required: true,
          preferIndependentParagraph: true,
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
          allowFullRewrite: false,
          allowedRewriteTargets: [
            "title",
            "leadParagraph",
            "bodyParagraphs[0]",
            "closingParagraph",
            "transition"
          ]
        },
        titlePolicy: {
          mode: "brace_wrapped_dynamic_title",
          fallbackTitle: "交通安全提醒",
          maxInnerLength: 14
        },
        contentDensityPolicy: {
          targetRange: Array.isArray(lengthPolicy.targetRange) ? lengthPolicy.targetRange.slice() : [120, 220],
          preferredBodyLength: 160,
          preserveSinglePrimaryScene: true
        },
        gradeToneAdjustmentPolicy: {
          primary_low: {
            preferredKeywords: ["提醒孩子", "跟紧大人", "不追跑", "看清再过街", "按约定地点接送"],
            openingStyle: "short_direct",
            actionStyle: "concrete_child_safe"
          },
          primary_high: {
            preferredKeywords: ["提醒孩子", "守住规则", "看清再过街", "不抢行"],
            openingStyle: "steady_direct",
            actionStyle: "rule_awareness"
          },
          junior_secondary: {
            preferredKeywords: ["守住规则", "看清车流", "按约定路线通行"],
            openingStyle: "steady_direct",
            actionStyle: "self_management"
          }
        },
        audienceToneAdjustmentPolicy: {
          student_oral: {
            preferredKeywords: ["同学们", "放学路上", "先停一停", "不追跑", "跟着老师和家长的提醒做"],
            forbiddenPhrases: [
              "各位家长",
              "家长们",
              "家长群",
              "请家长",
              "家长要",
              "家长请",
              "家长监护",
              "家长看护",
              "家长配合",
              "家长承接",
              "家长马上能做",
              "家长按约定地点接送"
            ]
          },
          parent_group_sync: {
            preferredKeywords: ["各位家长", "回家后", "再提醒一句", "一起把平安到家守住"],
            forbiddenPhrases: ["现通知如下", "请各位家长认真学习并严格执行", "根据学校工作安排"]
          }
        },
        localFinisherTemplates: {
          opening: {
            default: "{{salutation}}，"
          },
          scenarioBackground: {
            default: "今天放学前校门口车多人多，也正是孩子最容易着急、最容易顾不上看车的时候，"
          },
          actionPointGroups: [
            {
              actionId: "traffic_stop_observe",
              displayText: "路口先停一停、看清再过街",
              keywordGroups: [["路口", "过街", "斑马线"], ["停一停", "看清", "先看车"]],
              variantsByGradeBand: {
                primary_low: "过路口先停一停、看清车再过街"
              }
            },
            {
              actionId: "traffic_no_chase",
              displayText: "校门口不追跑、不抢行",
              keywordGroups: [["校门口", "车边", "人多"], ["不追跑", "不抢行", "慢一点"]],
              variantsByGradeBand: {
                primary_low: "校门口不追跑、不往车边挤"
              }
            },
            {
              actionId: "traffic_pickup_follow",
              displayText: "家长按约定地点接送，提醒孩子跟紧大人不乱穿",
              forbiddenAudienceModes: ["student_oral", "student_announcement", "oral_only"],
              keywordGroups: [["接送", "约定地点", "大人"], ["跟紧", "不乱穿", "不乱跑"]],
              variantsByGradeBand: {
                primary_low: "家长按约定地点接送，提醒孩子跟紧大人不乱穿"
              }
            }
          ],
          parentCooperation: {
            default: "回家后也请再问一句、再提醒一句，看看孩子今天路上有没有把这些动作做到位，",
            byAudienceMode: {
              student_oral: "",
              student_announcement: "",
              oral_only: ""
            }
          },
          safetyClosure: {
            default: "一起把平安到家守住。",
            byAudienceMode: {
              student_oral: "把这几步记住，平平安安回家。",
              student_announcement: "把这几步记住，平平安安回家。",
              oral_only: "把这几步记住，平平安安回家。"
            }
          }
        }
      }
    }
  };
}

function buildDismissalTrafficReadinessPolicy() {
  return {
    packKind: "dismissal_1m",
    scenarios: {
      traffic_safety: {
        blockingIssueTypes: [
          "missing_required_point",
          "traffic_action_missing",
          "dismissal_title_format_missing",
          "title_format_invalid",
          "opening_missing",
          "scenario_background_missing",
          "action_points_underdeveloped",
          "safety_closure_missing",
          "dismissal_content_too_thin",
          "dismissal_forbidden_pattern_detected",
          "dismissal_topic_overexpanded",
          "action_point_limit_exceeded",
          "audience_mode_mismatch",
          "tone_fit_missing",
          "grade_expression_weak",
          "parent_group_tone_weak",
          "official_tone_detected",
          "template_label_tone_detected",
          "channel_soft_overlimit",
          "channel_overlimit",
          "prohibited_claim",
          "immutable_segment_changed",
          "dismissal_strict_immutable_changed"
        ],
        actionPointNormalizationPolicy: {
          minimumActionPointLimit: 3,
          groupRules: [
            {
              groupId: "traffic_stop_observe",
              keywordsAny: ["停一停", "看清", "看车", "先停", "先看车", "先看清"]
            },
            {
              groupId: "traffic_no_chase",
              keywordsAny: ["不追跑", "不抢行", "慢一点", "不往车边挤", "不乱跑"]
            },
            {
              groupId: "traffic_pickup_follow",
              keywordsAny: ["按约定地点接送", "跟紧大人", "不乱穿", "接送", "跟紧"]
            }
          ],
          ignoreKeywordGroups: [
            ["平安到家", "守住安全", "到家后", "再提醒一句", "回家后"]
          ]
        },
        productionReadinessChecks: {
          titleFormat: {
            issueType: "title_format_invalid"
          },
          gradeTone: {
            issueType: "grade_expression_weak",
            severity: "P2",
            keywordsAnyByGradeBand: {
              primary_low: ["提醒孩子", "跟紧大人", "不追跑", "看清再过街"]
            },
            summary: "低年级表达颗粒度还不够具体，家长转述给孩子时不够顺。"
          },
          audienceTone: {
            issueType: "parent_group_tone_weak",
            severity: "P2",
            keywordsAny: ["各位家长", "回家后", "再提醒一句", "一起把平安到家守住"],
            forbiddenPhrases: ["现通知如下", "根据学校工作安排", "请各位家长认真学习并严格执行"],
            summary: "家长群语气还不够自然，离可直接发布的老师提醒还有距离。"
          }
        }
      }
    }
  };
}

function getSchoolProductionFinisherPolicy() {
  return clone({
    finisherPoliciesByPackKind: {
      dismissal_1m: buildDismissalTrafficFinisherPolicy()
    },
    readinessPoliciesByPackKind: {
      dismissal_1m: buildDismissalTrafficReadinessPolicy()
    }
  });
}

module.exports = {
  getSchoolProductionFinisherPolicy
};
