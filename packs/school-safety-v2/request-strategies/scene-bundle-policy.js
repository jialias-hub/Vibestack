"use strict";

function getSchoolSceneBundlePolicy() {
  return {
    schemaVersion: "school_safety_scene_bundle_policy_v1",
    authority: {
      runtimeAuthority: "compiledSceneBundlePolicy",
      ruleMappingMode: "source_material_or_theme_mapping",
      summary: "同一业务问题在请求期只以 DPF 编译后的 scene bundle 作为执行规则。"
    },
    fieldAuthorities: {
      packKind: "compiledPackKindPolicy",
      sceneFocus: "compiledSceneBundlePolicy",
      actionPoints: "compiledActionBoundaryCatalog",
      weatherRole: "compiledSceneBundlePolicy.weatherRolePolicy",
      dateRole: "compiledSceneBundlePolicy.dateRolePolicy",
      localityRole: "compiledSceneBundlePolicy.localityRolePolicy",
      gradeAdaptation: "compiledGradeAdaptationPolicy",
      audienceMode: "compiledAudienceModePolicy",
      deliveryMode: "compiledSceneBundlePolicy.deliveryModePolicy",
      draftCheckTargets: "compiledDraftCheckPolicyMatrix"
    },
    deliveryModePolicy: {
      byAudienceMode: {
        student_announcement: "oral_only",
        parent_group_sync: "group_sync",
        student_action_parent_followup: "oral_plus_group_sync"
      },
      defaultMode: "group_sync"
    },
    dateRolePolicy: {
      byPackKind: {
        dismissal_1m: {
          role: "daily_dismissal_node",
          summary: "放学前即时提醒节点，只提供当日离校场景，不扩成周提醒或假前专题。"
        },
        weekly_5m: {
          role: "weekly_transition_node",
          summary: "周五或周末前提醒节点，默认展开5条重点；若正式主题超过5个，则按实际主题数逐条展开。"
        },
        holiday_30m: {
          role: "holiday_anchor_node",
          summary: "假前专题节点，要提供四大核心模块和假期承接说明。"
        }
      },
      byCurrentTimeTag: {
        holiday_window: "holiday_anchor_node",
        school_day: "school_day_node",
        weekend_before: "weekly_transition_node"
      },
      defaultRole: "school_day_node"
    },
    weatherRolePolicy: {
      priorityRoleMap: {
        P0: "primary_line",
        P1: "primary_or_core_enhancement",
        P2: "background_or_candidate",
        P3: "background_only"
      },
      noSignalRole: "none",
      signalKeywordRules: [
        {
          priority: "P1",
          role: "primary_or_core_enhancement",
          includesAny: ["红色预警", "橙色预警", "黄色预警", "暴雨", "雷雨", "大风", "台风", "强对流", "冰雹"]
        },
        {
          priority: "P2",
          role: "background_or_candidate",
          includesAny: ["蓝色预警", "高温", "闷热", "积水", "降温", "天气变化", "下雨"]
        }
      ]
    },
    localityRolePolicy: {
      defaultRole: "background_context",
      cityVisibleWhenKnown: true,
      primaryLineOnlyWhenPolicyAllows: true
    },
    expressionHintPolicy: {
      maxHintsPerBundle: 8,
      includeGradeLanguageRequirements: true,
      includePackKindToneContract: true,
      includeActionBoundaryShape: true
    },
    singleRuntimeAuthorityChecks: [
      {
        id: "no_pma_tr_parallel_decision",
        summary: "不允许 PMA 与 TR 对同一字段各自独立裁决。"
      },
      {
        id: "no_prompt_draftcheck_parallel_1m_definition",
        summary: "不允许 Prompt 与 draft-check 分别维护两套 1m 定义。"
      },
      {
        id: "no_legacy_profile_final_judgement",
        summary: "旧 profile 规则若保留，只能作为源材料或兼容映射，不能与 compiled contract 同时作为最终判断依据。"
      },
      {
        id: "tr_no_school_special_case",
        summary: "TR 不新增 School 业务特判，只消费编译工件。"
      }
    ]
  };
}

module.exports = {
  getSchoolSceneBundlePolicy
};
