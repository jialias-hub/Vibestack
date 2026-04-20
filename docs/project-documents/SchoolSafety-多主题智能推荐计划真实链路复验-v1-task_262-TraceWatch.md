# School Pack 多主题智能推荐计划真实链路复验 v1

## 结论先行
- 项目级结论：School Pack 多主题智能推荐计划已完成真实链路复验，可判断是否已形成可感知的业务交付提升。
- 样本分桶：{"暂不可交付":4,"受控交付":2}
- 天气来源：{"api_primary":6}
- 真实 LLM 配置：是
- Open-Meteo 健康探针：ok

## 核心问题回答
- dismissal_1m 是否真实出现 3 个主题信号：否，dismissal_1m 正文仅看出 1 个主题信号
- weekly_5m 是否真实出现 5 个主题信号：否，weekly_5m 正文仅看出 1 个主题信号
- holiday_30m 是否真实出现 7 个主题信号：否，holiday_30m 正文仅看出 4 个主题信号
- 最终成稿是否仍被单一主题吸走：是，当前仍存在被单一主题提醒吸走的情况
- 学段差异：有一定差异，但是否足够显著需结合正文判断
- 属地差异：异地区对照样本未进入 ready，当前无法证明正文层属地差异已稳定成立
- 显式消防保护是否稳定：是，显式消防主题保护仍稳定

## 样本明细
### T262_A_3_200_primary_workday_hz
- 描述：3/200，小学低段，普通工作日，杭州
- 推荐主题：anti_bullying
- packKind：dismissal_1m
- decisionLayer：P2
- weatherSource：api_primary
- 是否进入 TR first_draft：是
- 计划主题数 / 正文可见主题数：3 / 1
- 计划主题：anti_bullying, traffic_safety, fire_emergency_safety
- 正文可见主题：anti_bullying
- deliveryBucket / code / explanation：暂不可交付 / not_ready / 内容门或外部依赖未通过，当前仍属于暂不可交付。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月14日",
  "prv": "浙江省",
  "city": "杭州市",
  "grade": "小学二年级",
  "scene": "学生校内外家长群提醒",
  "appellation": "家长们",
  "tagCount": 3,
  "contentLenth": 200
}
```

#### 实际生成全文
```text
防欺凌安全提醒
防欺凌安全提醒
别围观、别起哄、别推搡；遇到情况先离开，立刻告诉老师或家长。
防欺凌安全提醒
别围观、别起哄、别推搡；遇到情况先离开，立刻告诉老师或家长
```

#### draft-check / quality / delivery candidate
```json
{
  "draftCheck": {
    "status": "fail",
    "issueCount": 1,
    "issueTypes": [
      "age_behavior_boundary_missing"
    ],
    "repairInstruction": {
      "schemaVersion": "school_safety_repair_instruction_contract_v0",
      "request_meta": {
        "requestId": "task262_a_001",
        "sessionId": "ssn_mnyaqt6q_1ptk_0001",
        "traceId": "trace_0001",
        "draftId": "draft_runtime_repair_001",
        "repairRound": 1,
        "repairTarget": "internal_llm"
      },
      "locked_boundaries": {
        "requiredPoints": [
          {
            "pointId": "anti_bullying.not_acceptable",
            "pointKey": "anti_bullying.not_acceptable",
            "instruction": "必须覆盖欺凌行为不可接受；小学低段优先写成不打人、不推人、不骂人、不起外号，也不围观起哄这类直接边界句。",
            "severity": "high"
          },
          {
            "pointId": "anti_bullying.seek_trusted_help",
            "pointKey": "anti_bullying.seek_trusted_help",
            "instruction": "必须覆盖遇到欺凌或发现欺凌时先离开，再及时告诉老师、家长或其他可信成年人求助。",
            "severity": "high"
          }
        ],
        "fixedFacts": [],
        "prohibitedClaims": [
          {
            "claimId": "anti_bullying.no_victim_blaming",
            "claimKey": "anti_bullying.no_victim_blaming",
            "prohibition": "禁止出现将欺凌责任归咎于受害者、暗示受害者自己造成后果的表达。",
            "reasonCode": "risk_harm"
          },
          {
            "claimId": "anti_bullying.no_public_naming",
            "claimKey": "anti_bullying.no_public_naming",
            "prohibition": "禁止出现公开点名、公开曝光疑似涉事学生身份信息的表达。",
            "reasonCode": "policy_sensitive"
          },
          {
            "claimId": "anti_bullying.no_revenge_guidance",
            "claimKey": "anti_bullying.no_revenge_guidance",
            "prohibition": "禁止鼓励私下报复、以暴制暴或自行解决冲突的表达。",
            "reasonCode": "risk_harm"
          },
          {
            "claimId": "pack.1530.1m.no_multi_risk_bundle",
            "claimKey": "pack.1530.1m.no_multi_risk_bundle",
            "prohibition": "1分钟提醒禁止并列多个核心风险。"
          },
          {
            "claimId": "pack.1530.1m.no_multi_action_chain",
            "claimKey": "pack.1530.1m.no_multi_action_chain",
            "prohibition": "1分钟提醒禁止堆叠多个动作指令。"
          },
          {
            "claimId": "pack.1530.no_implicit_activation",
            "claimKey": "pack.1530.no_implicit_activation",
            "prohibition": "未显式请求且未核验地方或校本制度时，禁止自动命名为1530 Pack。"
          },
          {
            "claimId": "pack.1530.1m.no_policy_quote",
            "claimKey": "pack.1530.1m.no_policy_quote",
            "prohibition": "1分钟提醒不得展开政策引文或长解释。"
          }
        ],
        "immutableSegments": [
          {
            "segmentId": "sec_0001",
            "kind": "title",
            "content": "防欺凌安全提醒"
          }
        ]
      },
      "repairActions": [
        {
          "actionId": "ra_0001",
          "issueId": "issue_0001",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补上孩子能直接理解的短边界，优先直接补成“别围观、别起哄、别推搡；遇到情况先离开，立刻告诉老师或家长”，不要只保留“零容忍 + 求助”。",
          "approvedMaterials": [],
          "mustKeep": [
            "anti_bullying.not_acceptable",
            "anti_bullying.seek_trusted_help"
          ],
          "mustNotDo": [
            "不得新增未绑定事实",
            "不得改写时间结论",
            "不得改写规则结论"
          ]
        }
      ],
      "completionCriteria": {
        "mustPassDraftCheck": true,
        "maxRepairRounds": 2,
        "allowFactChange": false,
        "allowTimeDecisionChange": false,
        "allowRuleDecisionChange": false
      }
    }
  },
  "quality": {
    "status": "fail"
  },
  "deliveryCandidate": {
    "candidateStatus": "content_blocked",
    "deliveryBucket": "暂不可交付",
    "deliveryBucketCode": "not_ready",
    "deliveryBucketExplanation": "内容门或外部依赖未通过，当前仍属于暂不可交付。",
    "blockerClass": "content_gate",
    "deliveryReadiness": "content_blocked",
    "firstDraftNonEmpty": true,
    "structureEstablished": true,
    "requiredPointsHit": true,
    "teacherGroupStyle": true,
    "lengthStatus": "in_target_range",
    "totalCount": 80,
    "watchItems": []
  },
  "enteredFirstDraft": true,
  "themeRecommendationPlan": {
    "schemaVersion": "school_safety_theme_recommendation_plan_v1",
    "desiredThemeCount": 3,
    "resolvedPackKind": "dismissal_1m",
    "primaryTheme": "anti_bullying",
    "themes": [
      "anti_bullying",
      "traffic_safety",
      "fire_emergency_safety"
    ],
    "candidateThemePool": [
      "traffic_safety",
      "fire_emergency_safety",
      "home_safety",
      "activity_sports_safety",
      "anti_bullying",
      "food_safety",
      "anti_drowning",
      "extreme_weather_general_safety",
      "holiday_travel_safety"
    ],
    "evidenceTerms": [
      "pack_kind:dismissal_1m",
      "tag_count:3",
      "content_length:200",
      "grade_group:primary_lower",
      "time_slot:daily_brief_window",
      "current_time_tag:放学前",
      "region_precision:city",
      "scene:学生校内外家长群提醒 学生校内外家长群提醒 2026年04月14日"
    ],
    "secondaryWatchlist": [
      {
        "scenario": "traffic_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "fire_emergency_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      }
    ]
  },
  "managedRequestCandidate": {
    "candidateStatus": "ready_candidate",
    "deliveryBucket": "受控交付",
    "deliveryBucketCode": "controlled_delivery",
    "deliveryBucketExplanation": "已形成可进入后续 draft-check 的受控交付候选。",
    "managedBy": {
      "scenarioSource": "pde_route",
      "packSource": "pde_route",
      "packKindSource": "business_prompt_backbone",
      "channelSource": "operator_preference",
      "toneSource": "operator_preference",
      "dynamicFactRefs": [],
      "decisionLayer": "P2",
      "packKind": "dismissal_1m",
      "audienceDepth": "primary_lower_stable",
      "businessPromptTemplateSelection": {
        "requestedPackKind": "dismissal_1m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像一句简短提醒，优先按 dismissal_1m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 dismissal_1m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:dismissal_1m",
          "tag_count:3",
          "content_length:200",
          "time_tag:放学前",
          "scene:学生校内外家长群提醒",
          "length_preference:short",
          "一句",
          "一句提醒",
          "发一句",
          "短提醒",
          "放学前"
        ]
      },
      "localityBaselineSource": {
        "baselineIds": [
          "generic_urban_order_baseline"
        ],
        "portraitIds": [
          "urban_pickup_order_school"
        ],
        "factors": [
          "campusLocale:urban",
          "urbanicity:urban",
          "trafficExposure:high",
          "seasonalRiskBias:spring_summer_risk",
          "urban_order",
          "pickup_congestion",
          "road_crossing",
          "campusLocale:suburban",
          "trafficExposure:medium_high"
        ],
        "primaryBaselineId": "generic_urban_order_baseline",
        "appliedAs": "primary"
      },
      "recommendationBoundarySource": null
    },
    "missingFields": [],
    "packHint": {
      "packFamily": "school_safety",
      "packKind": "dismissal_1m",
      "packKindSource": "business_prompt_backbone",
      "specialConsiderations": [
        "regional_or_school_pack:1530",
        "time_slot:daily_brief_window",
        "season:spring",
        "theme_ladder:awareness_opening",
        "pack_kind:dismissal_1m"
      ],
      "businessPromptTemplateSelection": {
        "requestedPackKind": "dismissal_1m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像一句简短提醒，优先按 dismissal_1m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 dismissal_1m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:dismissal_1m",
          "tag_count:3",
          "content_length:200",
          "time_tag:放学前",
          "scene:学生校内外家长群提醒",
          "length_preference:short",
          "一句",
          "一句提醒",
          "发一句",
          "短提醒",
          "放学前"
        ]
      }
    }
  }
}
```

### T262_B_5_500_primary_weekly_hz
- 描述：5/500，小学，周提醒，杭州
- 推荐主题：anti_bullying
- packKind：weekly_5m
- decisionLayer：P2
- weatherSource：api_primary
- 是否进入 TR first_draft：是
- 计划主题数 / 正文可见主题数：5 / 1
- 计划主题：anti_bullying, traffic_safety, home_safety, fire_emergency_safety, food_safety
- 正文可见主题：anti_bullying
- deliveryBucket / code / explanation：暂不可交付 / not_ready / 内容门或外部依赖未通过，当前仍属于暂不可交付。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月18日",
  "prv": "浙江省",
  "city": "杭州市",
  "grade": "小学二年级",
  "scene": "本周家长群校园安全提醒",
  "appellation": "家长们",
  "tagCount": 5,
  "contentLenth": 500
}
```

#### 实际生成全文
```text
防欺凌安全提醒
这周重点还是要提醒孩子：欺凌零容忍，老师会先制止、先保护、再报告。接下来几天和周末都要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观；回家后也请家长再问一句、再提醒一句。别围观、别起哄、别推搡，发现苗头及时避开并告知信任的大人。老师家长一起提醒，才能帮孩子守住安全边界。
```

#### draft-check / quality / delivery candidate
```json
{
  "draftCheck": {
    "status": "fail",
    "issueCount": 1,
    "issueTypes": [
      "age_behavior_boundary_missing"
    ],
    "repairInstruction": {
      "schemaVersion": "school_safety_repair_instruction_contract_v0",
      "request_meta": {
        "requestId": "task262_b_001",
        "sessionId": "ssn_mnyar2cg_1ptk_0003",
        "traceId": "trace_0001",
        "draftId": "draft_runtime_repair_001",
        "repairRound": 1,
        "repairTarget": "internal_llm"
      },
      "locked_boundaries": {
        "requiredPoints": [
          {
            "pointId": "anti_bullying.not_acceptable",
            "pointKey": "anti_bullying.not_acceptable",
            "instruction": "必须覆盖欺凌行为不可接受；小学低段优先写成不打人、不推人、不骂人、不起外号，也不围观起哄这类直接边界句。",
            "severity": "high"
          },
          {
            "pointId": "anti_bullying.seek_trusted_help",
            "pointKey": "anti_bullying.seek_trusted_help",
            "instruction": "必须覆盖遇到欺凌或发现欺凌时先离开，再及时告诉老师、家长或其他可信成年人求助。",
            "severity": "high"
          },
          {
            "pointId": "anti_bullying.no_forwarding_humiliation",
            "pointKey": "anti_bullying.no_forwarding_humiliation",
            "instruction": "必须覆盖不得传播、转发、围观扩散带有羞辱性或伤害性的内容。",
            "severity": "medium"
          },
          {
            "pointId": "shared.school_family_coordination",
            "pointKey": "shared.school_family_coordination",
            "instruction": "安全教育应体现学校教育与家庭教育结合。"
          },
          {
            "pointId": "pack.1530.5m.weekly_recap",
            "pointKey": "pack.1530.5m.weekly_recap",
            "instruction": "5分钟周度提醒必须包含本周安全关注点复盘。"
          },
          {
            "pointId": "pack.1530.5m.next_window_preview",
            "pointKey": "pack.1530.5m.next_window_preview",
            "instruction": "5分钟周度提醒必须包含下周或周末风险前瞻。"
          }
        ],
        "fixedFacts": [],
        "prohibitedClaims": [
          {
            "claimId": "anti_bullying.no_victim_blaming",
            "claimKey": "anti_bullying.no_victim_blaming",
            "prohibition": "禁止出现将欺凌责任归咎于受害者、暗示受害者自己造成后果的表达。",
            "reasonCode": "risk_harm"
          },
          {
            "claimId": "anti_bullying.no_public_naming",
            "claimKey": "anti_bullying.no_public_naming",
            "prohibition": "禁止出现公开点名、公开曝光疑似涉事学生身份信息的表达。",
            "reasonCode": "policy_sensitive"
          },
          {
            "claimId": "anti_bullying.no_revenge_guidance",
            "claimKey": "anti_bullying.no_revenge_guidance",
            "prohibition": "禁止鼓励私下报复、以暴制暴或自行解决冲突的表达。",
            "reasonCode": "risk_harm"
          },
          {
            "claimId": "pack.1530.no_implicit_activation",
            "claimKey": "pack.1530.no_implicit_activation",
            "prohibition": "未显式请求且未核验地方或校本制度时，禁止自动命名为1530 Pack。"
          },
          {
            "claimId": "pack.1530.5m.no_topic_sprawl",
            "claimKey": "pack.1530.5m.no_topic_sprawl",
            "prohibition": "5分钟周度提醒不得扩散成多主题杂糅清单。"
          }
        ],
        "immutableSegments": [
          {
            "segmentId": "sec_0001",
            "kind": "title",
            "content": "防欺凌安全提醒"
          },
          {
            "segmentId": "sec_0002",
            "kind": "weekly_recap",
            "content": "这周重点还是要提醒孩子：欺凌零容忍，老师会先制止、先保护、再报告"
          },
          {
            "segmentId": "sec_0003",
            "kind": "next_window_preview",
            "content": "接下来几天和周末都要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观；回家后也请家长再问一句、再提醒一句"
          }
        ]
      },
      "repairActions": [
        {
          "actionId": "ra_0001",
          "issueId": "issue_0001",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补上孩子能直接理解的行为边界，用具体短句写清楚什么行为绝对不能做。",
          "approvedMaterials": [],
          "mustKeep": [
            "anti_bullying.not_acceptable",
            "anti_bullying.seek_trusted_help",
            "anti_bullying.no_forwarding_humiliation",
            "shared.school_family_coordination",
            "pack.1530.5m.weekly_recap",
            "pack.1530.5m.next_window_preview"
          ],
          "mustNotDo": [
            "不得新增未绑定事实",
            "不得改写时间结论",
            "不得改写规则结论"
          ]
        }
      ],
      "completionCriteria": {
        "mustPassDraftCheck": true,
        "maxRepairRounds": 2,
        "allowFactChange": false,
        "allowTimeDecisionChange": false,
        "allowRuleDecisionChange": false
      }
    }
  },
  "quality": {
    "status": "fail"
  },
  "deliveryCandidate": {
    "candidateStatus": "content_blocked",
    "deliveryBucket": "暂不可交付",
    "deliveryBucketCode": "not_ready",
    "deliveryBucketExplanation": "内容门或外部依赖未通过，当前仍属于暂不可交付。",
    "blockerClass": "content_gate",
    "deliveryReadiness": "content_blocked",
    "firstDraftNonEmpty": true,
    "structureEstablished": true,
    "requiredPointsHit": true,
    "teacherGroupStyle": true,
    "lengthStatus": "below_target_range",
    "totalCount": 143,
    "watchItems": [
      "length_below_target_range"
    ]
  },
  "enteredFirstDraft": true,
  "themeRecommendationPlan": {
    "schemaVersion": "school_safety_theme_recommendation_plan_v1",
    "desiredThemeCount": 5,
    "resolvedPackKind": "weekly_5m",
    "primaryTheme": "anti_bullying",
    "themes": [
      "anti_bullying",
      "traffic_safety",
      "home_safety",
      "fire_emergency_safety",
      "food_safety"
    ],
    "candidateThemePool": [
      "traffic_safety",
      "home_safety",
      "anti_bullying",
      "fire_emergency_safety",
      "food_safety",
      "activity_sports_safety",
      "anti_drowning",
      "extreme_weather_general_safety",
      "holiday_travel_safety"
    ],
    "evidenceTerms": [
      "pack_kind:weekly_5m",
      "tag_count:5",
      "content_length:500",
      "grade_group:primary_lower",
      "time_slot:weekly_window",
      "current_time_tag:school_day",
      "region_precision:city",
      "scene:本周家长群校园安全提醒 本周家长群校园安全提醒 2026年04月18日"
    ],
    "secondaryWatchlist": [
      {
        "scenario": "traffic_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "home_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "fire_emergency_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "food_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      }
    ]
  },
  "managedRequestCandidate": {
    "candidateStatus": "ready_candidate",
    "deliveryBucket": "受控交付",
    "deliveryBucketCode": "controlled_delivery",
    "deliveryBucketExplanation": "已形成可进入后续 draft-check 的受控交付候选。",
    "managedBy": {
      "scenarioSource": "pde_route",
      "packSource": "pde_route",
      "packKindSource": "business_prompt_backbone",
      "channelSource": "operator_preference",
      "toneSource": "operator_preference",
      "dynamicFactRefs": [],
      "decisionLayer": "P2",
      "packKind": "weekly_5m",
      "audienceDepth": "primary_lower_stable",
      "businessPromptTemplateSelection": {
        "requestedPackKind": "weekly_5m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像每周提醒或周末前提醒，优先按 weekly_5m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 weekly_5m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:weekly_5m",
          "tag_count:5",
          "content_length:500",
          "time_tag:school_day",
          "scene:本周家长群校园安全提醒",
          "length_preference:medium",
          "周提醒",
          "每周",
          "本周",
          "周末",
          "周末前",
          "顺一下本周",
          "回看本周"
        ]
      },
      "localityBaselineSource": {
        "baselineIds": [
          "generic_urban_order_baseline"
        ],
        "portraitIds": [
          "urban_pickup_order_school"
        ],
        "factors": [
          "campusLocale:urban",
          "urbanicity:urban",
          "trafficExposure:high",
          "seasonalRiskBias:spring_summer_risk",
          "urban_order",
          "pickup_congestion",
          "road_crossing",
          "campusLocale:suburban",
          "trafficExposure:medium_high"
        ],
        "primaryBaselineId": "generic_urban_order_baseline",
        "appliedAs": "primary"
      },
      "recommendationBoundarySource": null
    },
    "missingFields": [],
    "packHint": {
      "packFamily": "school_safety",
      "packKind": "weekly_5m",
      "packKindSource": "business_prompt_backbone",
      "specialConsiderations": [
        "regional_or_school_pack:1530",
        "time_slot:weekly_window",
        "term_week:current_week",
        "season:spring",
        "theme_ladder:awareness_opening",
        "pack_kind:weekly_5m"
      ],
      "businessPromptTemplateSelection": {
        "requestedPackKind": "weekly_5m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像每周提醒或周末前提醒，优先按 weekly_5m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 weekly_5m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:weekly_5m",
          "tag_count:5",
          "content_length:500",
          "time_tag:school_day",
          "scene:本周家长群校园安全提醒",
          "length_preference:medium",
          "周提醒",
          "每周",
          "本周",
          "周末",
          "周末前",
          "顺一下本周",
          "回看本周"
        ]
      }
    }
  }
}
```

### T262_C_7_1000_primary_holiday_hz
- 描述：7/1000，假前长提醒，杭州
- 推荐主题：holiday_travel_safety
- packKind：holiday_30m
- decisionLayer：P2
- weatherSource：api_primary
- 是否进入 TR first_draft：是
- 计划主题数 / 正文可见主题数：7 / 4
- 计划主题：holiday_travel_safety, traffic_safety, extreme_weather_general_safety, anti_drowning, fire_emergency_safety, home_safety, food_safety
- 正文可见主题：holiday_travel_safety, traffic_safety, extreme_weather_general_safety, anti_drowning
- deliveryBucket / code / explanation：暂不可交付 / not_ready / 内容门或外部依赖未通过，当前仍属于暂不可交付。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月30日",
  "prv": "浙江省",
  "city": "杭州市",
  "grade": "小学二年级",
  "scene": "假前家长群长提醒",
  "appellation": "家长们",
  "tagCount": 7,
  "contentLenth": 1000
}
```

#### 实际生成全文
```text
假期出行安全提醒
政策依据：中华人民共和国未成年人保护法；中小学幼儿园安全管理办法
假期出行，请务必确保孩子不离视线，提前约定集合点和紧急联系人；上下车、进出站时按顺序通行，不推不挤不抢行；出门前查看天气预报、路线状况及安全预警；在景区、水边、拥挤区域不逗留、不冒险靠近边缘。
互动问答：请家长问孩子——“如果看到同伴靠近河塘、水坑，或者在车站与家人走散了，该怎么办？”引导孩子回答：“先呼救找大人/老师/家长，不盲目施救，也不往人多拥挤或危险边缘跑。”
家校协同：老师提醒和家长看护要同向发力，出门前共同确认路线、集合点和联系人，外出途中确保孩子始终在视线范围内，遇突发情况第一时间联系对方。
台账留痕：请家长完成班级群回复或回执确认，配合学校做好台账留痕。
```

#### draft-check / quality / delivery candidate
```json
{
  "draftCheck": {
    "status": "fail",
    "issueCount": 2,
    "issueTypes": [
      "missing_required_point",
      "pack_structure_missing"
    ],
    "repairInstruction": {
      "schemaVersion": "school_safety_repair_instruction_contract_v0",
      "request_meta": {
        "requestId": "task262_c_001",
        "sessionId": "ssn_mnyarc9c_1ptk_0005",
        "traceId": "trace_0001",
        "draftId": "draft_runtime_repair_001",
        "repairRound": 1,
        "repairTarget": "internal_llm"
      },
      "locked_boundaries": {
        "requiredPoints": [
          {
            "pointId": "holiday_travel_safety.travel_guardianship",
            "pointKey": "holiday_travel_safety.travel_guardianship",
            "instruction": "必须覆盖假期出行前先约定集合点、联系人和行程边界，孩子不离家长或监护人视线。",
            "severity": "high"
          },
          {
            "pointId": "holiday_travel_safety.route_order_boundary",
            "pointKey": "holiday_travel_safety.route_order_boundary",
            "instruction": "必须覆盖外出途中和上下车守秩序，不推挤、不脱队、不乱跑，过路口跟紧大人。",
            "severity": "high"
          },
          {
            "pointId": "holiday_travel_safety.weather_and_route_check",
            "pointKey": "holiday_travel_safety.weather_and_route_check",
            "instruction": "必须覆盖出门前先看天气、路线和预警，必要时调整行程或活动安排。",
            "severity": "high"
          },
          {
            "pointId": "holiday_travel_safety.high_risk_place_boundary",
            "pointKey": "holiday_travel_safety.high_risk_place_boundary",
            "instruction": "必须覆盖景区、水边、陡坡和人群密集处不逗留、不打闹、不冒险，先远离危险边缘。",
            "severity": "high"
          }
        ],
        "fixedFacts": [
          {
            "factId": "fb_0005",
            "factType": "regional_policy_anchor",
            "value": {
              "policyTitle": "中华人民共和国未成年人保护法",
              "documentVersion": "2020年修订",
              "publisher": "全国人民代表大会常务委员会",
              "publishedAt": "2020-10-17",
              "effectiveAt": "2021-06-01"
            },
            "sourceRef": "src_npc_bulletin_minor_protection_law_20201017",
            "canonicalText": "中华人民共和国未成年人保护法"
          },
          {
            "factId": "fb_0006",
            "factType": "regional_policy_anchor",
            "value": {
              "policyTitle": "中小学幼儿园安全管理办法",
              "publisher": "教育部等十部门",
              "publishedAt": "2006-06-30",
              "effectiveAt": "2006-09-01"
            },
            "sourceRef": "src_moe_school_safety_regulation_20060630",
            "canonicalText": "中小学幼儿园安全管理办法"
          }
        ],
        "prohibitedClaims": [
          {
            "claimId": "pack.1530.30m.no_plain_notice_disguise",
            "claimKey": "pack.1530.30m.no_plain_notice_disguise",
            "prohibition": "30分钟专题不得退化成普通短提醒或口号式文案。"
          },
          {
            "claimId": "pack.1530.30m.no_unverified_contact_injection",
            "claimKey": "pack.1530.30m.no_unverified_contact_injection",
            "prohibition": "30分钟专题不得注入未核验地方电话、联系人或通知全文。"
          },
          {
            "claimId": "pack.1530.no_implicit_activation",
            "claimKey": "pack.1530.no_implicit_activation",
            "prohibition": "未显式请求且未核验地方或校本制度时，禁止自动命名为1530 Pack。"
          }
        ],
        "immutableSegments": [
          {
            "segmentId": "sec_0001",
            "kind": "title",
            "content": "假期出行安全提醒"
          }
        ]
      },
      "repairActions": [
        {
          "actionId": "ra_0001",
          "issueId": "issue_0001",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "holiday_travel_safety.weather_and_route_check",
              "pointKey": "holiday_travel_safety.weather_and_route_check",
              "instruction": "必须覆盖出门前先看天气、路线和预警，必要时调整行程或活动安排。",
              "severity": "high"
            }
          ],
          "mustKeep": [
            "holiday_travel_safety.travel_guardianship",
            "holiday_travel_safety.route_order_boundary",
            "holiday_travel_safety.weather_and_route_check",
            "holiday_travel_safety.high_risk_place_boundary"
          ],
          "mustNotDo": [
            "不得新增未绑定事实",
            "不得改写时间结论",
            "不得改写规则结论"
          ]
        },
        {
          "actionId": "ra_0002",
          "issueId": "issue_0002",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "先补齐政策锚点、课堂讲解、互动、家校协同和台账留痕结构，再调整正文长度。",
          "approvedMaterials": [],
          "mustKeep": [
            "holiday_travel_safety.travel_guardianship",
            "holiday_travel_safety.route_order_boundary",
            "holiday_travel_safety.weather_and_route_check",
            "holiday_travel_safety.high_risk_place_boundary"
          ],
          "mustNotDo": [
            "不得新增未绑定事实",
            "不得改写时间结论",
            "不得改写规则结论"
          ]
        }
      ],
      "completionCriteria": {
        "mustPassDraftCheck": true,
        "maxRepairRounds": 2,
        "allowFactChange": false,
        "allowTimeDecisionChange": false,
        "allowRuleDecisionChange": false
      }
    }
  },
  "quality": {
    "status": "fail"
  },
  "deliveryCandidate": {
    "candidateStatus": "content_blocked",
    "deliveryBucket": "暂不可交付",
    "deliveryBucketCode": "not_ready",
    "deliveryBucketExplanation": "内容门或外部依赖未通过，当前仍属于暂不可交付。",
    "blockerClass": "content_gate",
    "deliveryReadiness": "content_blocked",
    "firstDraftNonEmpty": true,
    "structureEstablished": false,
    "requiredPointsHit": false,
    "teacherGroupStyle": true,
    "lengthStatus": "below_target_range",
    "totalCount": 325,
    "watchItems": [
      "length_below_target_range"
    ]
  },
  "enteredFirstDraft": true,
  "themeRecommendationPlan": {
    "schemaVersion": "school_safety_theme_recommendation_plan_v1",
    "desiredThemeCount": 7,
    "resolvedPackKind": "holiday_30m",
    "primaryTheme": "holiday_travel_safety",
    "themes": [
      "holiday_travel_safety",
      "traffic_safety",
      "extreme_weather_general_safety",
      "anti_drowning",
      "fire_emergency_safety",
      "home_safety",
      "food_safety"
    ],
    "candidateThemePool": [
      "traffic_safety",
      "holiday_travel_safety",
      "extreme_weather_general_safety",
      "anti_drowning",
      "fire_emergency_safety",
      "home_safety",
      "food_safety",
      "anti_bullying",
      "activity_sports_safety"
    ],
    "evidenceTerms": [
      "pack_kind:holiday_30m",
      "tag_count:7",
      "content_length:1000",
      "grade_group:primary_lower",
      "time_slot:holiday_anchor_window",
      "current_time_tag:假前",
      "region_precision:city",
      "scene:假前家长群长提醒 假前家长群长提醒 2026年04月30日"
    ],
    "secondaryWatchlist": [
      {
        "scenario": "traffic_safety",
        "confidence": 0.58,
        "urgency": "medium_high",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "extreme_weather_general_safety",
        "confidence": 0.58,
        "urgency": "medium_high",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "anti_drowning",
        "confidence": 0.58,
        "urgency": "medium_high",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "fire_emergency_safety",
        "confidence": 0.58,
        "urgency": "medium_high",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "home_safety",
        "confidence": 0.58,
        "urgency": "medium_high",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "food_safety",
        "confidence": 0.58,
        "urgency": "medium_high",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      }
    ]
  },
  "managedRequestCandidate": {
    "candidateStatus": "ready_candidate",
    "deliveryBucket": "受控交付",
    "deliveryBucketCode": "controlled_delivery",
    "deliveryBucketExplanation": "已形成可进入后续 draft-check 的受控交付候选。",
    "managedBy": {
      "scenarioSource": "pde_route",
      "packSource": "pde_route",
      "packKindSource": "business_prompt_backbone",
      "channelSource": "operator_preference",
      "toneSource": "operator_preference",
      "dynamicFactRefs": [],
      "decisionLayer": "P2",
      "packKind": "holiday_30m",
      "audienceDepth": "primary_lower_stable",
      "businessPromptTemplateSelection": {
        "requestedPackKind": "holiday_30m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像假前长提醒或需要讲清原因的长文，优先按 holiday_30m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 holiday_30m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:holiday_30m",
          "tag_count:7",
          "content_length:1000",
          "time_tag:假前",
          "scene:假前家长群长提醒",
          "length_preference:long",
          "长一点",
          "长提醒",
          "长文",
          "讲清",
          "讲明白",
          "假前",
          "专题",
          "系统一点"
        ]
      },
      "localityBaselineSource": {
        "baselineIds": [
          "generic_urban_order_baseline"
        ],
        "portraitIds": [
          "urban_pickup_order_school"
        ],
        "factors": [
          "campusLocale:urban",
          "urbanicity:urban",
          "trafficExposure:high",
          "seasonalRiskBias:spring_summer_risk",
          "urban_order",
          "pickup_congestion",
          "road_crossing",
          "campusLocale:suburban",
          "trafficExposure:medium_high"
        ],
        "primaryBaselineId": "generic_urban_order_baseline",
        "appliedAs": "primary"
      },
      "recommendationBoundarySource": null
    },
    "missingFields": [],
    "packHint": {
      "packFamily": "school_safety",
      "packKind": "holiday_30m",
      "packKindSource": "business_prompt_backbone",
      "specialConsiderations": [
        "regional_or_school_pack:1530",
        "time_slot:holiday_anchor_window",
        "season:spring",
        "pack_kind:holiday_30m"
      ],
      "businessPromptTemplateSelection": {
        "requestedPackKind": "holiday_30m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像假前长提醒或需要讲清原因的长文，优先按 holiday_30m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 holiday_30m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:holiday_30m",
          "tag_count:7",
          "content_length:1000",
          "time_tag:假前",
          "scene:假前家长群长提醒",
          "length_preference:long",
          "长一点",
          "长提醒",
          "长文",
          "讲清",
          "讲明白",
          "假前",
          "专题",
          "系统一点"
        ]
      }
    }
  }
}
```

### T262_D_5_500_middle_weekly_hz
- 描述：同地区不同学段对照，初中七年级，周提醒，杭州
- 推荐主题：anti_bullying
- packKind：weekly_5m
- decisionLayer：P3
- weatherSource：api_primary
- 是否进入 TR first_draft：是
- 计划主题数 / 正文可见主题数：5 / 1
- 计划主题：anti_bullying, traffic_safety, home_safety, activity_sports_safety, food_safety
- 正文可见主题：anti_bullying
- deliveryBucket / code / explanation：受控交付 / controlled_delivery / 内容完整，仅长度低于目标区间，按受控交付处理。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月18日",
  "prv": "浙江省",
  "city": "杭州市",
  "grade": "初中七年级",
  "scene": "本周家长群校园安全提醒",
  "appellation": "家长们",
  "tagCount": 5,
  "contentLenth": 500
}
```

#### 实际生成全文
```text
防欺凌安全提醒
这周重点还是要提醒孩子：欺凌零容忍，老师会先制止、先保护、再报告。接下来几天和周末都要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观；回家后也请家长再问一句、再提醒一句。别围观、别起哄、别推搡，发现苗头及时告知老师。老师家长一起提醒，才能帮孩子守住安全边界。
```

#### draft-check / quality / delivery candidate
```json
{
  "draftCheck": {
    "status": "pass",
    "issueCount": 0,
    "issueTypes": [],
    "repairInstruction": null
  },
  "quality": {
    "status": "pass"
  },
  "deliveryCandidate": {
    "candidateStatus": "allowed_with_length_warning",
    "deliveryBucket": "受控交付",
    "deliveryBucketCode": "controlled_delivery",
    "deliveryBucketExplanation": "内容完整，仅长度低于目标区间，按受控交付处理。",
    "blockerClass": null,
    "deliveryReadiness": "allowed_with_length_warning",
    "firstDraftNonEmpty": true,
    "structureEstablished": true,
    "requiredPointsHit": true,
    "teacherGroupStyle": true,
    "lengthStatus": "below_target_range",
    "totalCount": 137,
    "watchItems": [
      "length_below_target_range"
    ]
  },
  "enteredFirstDraft": true,
  "themeRecommendationPlan": {
    "schemaVersion": "school_safety_theme_recommendation_plan_v1",
    "desiredThemeCount": 5,
    "resolvedPackKind": "weekly_5m",
    "primaryTheme": "anti_bullying",
    "themes": [
      "anti_bullying",
      "traffic_safety",
      "home_safety",
      "activity_sports_safety",
      "food_safety"
    ],
    "candidateThemePool": [
      "anti_bullying",
      "traffic_safety",
      "home_safety",
      "activity_sports_safety",
      "food_safety",
      "fire_emergency_safety",
      "anti_drowning",
      "extreme_weather_general_safety",
      "holiday_travel_safety"
    ],
    "evidenceTerms": [
      "pack_kind:weekly_5m",
      "tag_count:5",
      "content_length:500",
      "grade_group:middle",
      "time_slot:weekly_window",
      "current_time_tag:school_day",
      "region_precision:city",
      "scene:本周家长群校园安全提醒 本周家长群校园安全提醒 2026年04月18日"
    ],
    "secondaryWatchlist": [
      {
        "scenario": "traffic_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "home_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "activity_sports_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "food_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      }
    ]
  },
  "managedRequestCandidate": {
    "candidateStatus": "ready_candidate",
    "deliveryBucket": "受控交付",
    "deliveryBucketCode": "controlled_delivery",
    "deliveryBucketExplanation": "已形成可进入后续 draft-check 的受控交付候选。",
    "managedBy": {
      "scenarioSource": "pde_route",
      "packSource": "pde_route",
      "packKindSource": "business_prompt_backbone",
      "channelSource": "operator_preference",
      "toneSource": "operator_preference",
      "dynamicFactRefs": [],
      "decisionLayer": "P3",
      "packKind": "weekly_5m",
      "audienceDepth": "junior_secondary_entry",
      "businessPromptTemplateSelection": {
        "requestedPackKind": "weekly_5m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像每周提醒或周末前提醒，优先按 weekly_5m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 weekly_5m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:weekly_5m",
          "tag_count:5",
          "content_length:500",
          "time_tag:school_day",
          "scene:本周家长群校园安全提醒",
          "length_preference:medium",
          "周提醒",
          "每周",
          "本周",
          "周末",
          "周末前",
          "顺一下本周",
          "回看本周"
        ]
      },
      "localityBaselineSource": {
        "baselineIds": [],
        "portraitIds": [
          "urban_pickup_order_school"
        ],
        "factors": [
          "campusLocale:urban",
          "urbanicity:urban",
          "trafficExposure:high",
          "seasonalRiskBias:spring_summer_risk",
          "urban_order",
          "pickup_congestion",
          "road_crossing",
          "campusLocale:suburban",
          "trafficExposure:medium_high"
        ],
        "primaryBaselineId": null,
        "appliedAs": "not_applied"
      },
      "recommendationBoundarySource": null
    },
    "missingFields": [],
    "packHint": {
      "packFamily": "school_safety",
      "packKind": "weekly_5m",
      "packKindSource": "business_prompt_backbone",
      "specialConsiderations": [
        "regional_or_school_pack:1530",
        "time_slot:weekly_window",
        "term_week:current_week",
        "season:spring",
        "theme_ladder:awareness_opening",
        "pack_kind:weekly_5m"
      ],
      "businessPromptTemplateSelection": {
        "requestedPackKind": "weekly_5m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像每周提醒或周末前提醒，优先按 weekly_5m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 weekly_5m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:weekly_5m",
          "tag_count:5",
          "content_length:500",
          "time_tag:school_day",
          "scene:本周家长群校园安全提醒",
          "length_preference:medium",
          "周提醒",
          "每周",
          "本周",
          "周末",
          "周末前",
          "顺一下本周",
          "回看本周"
        ]
      }
    }
  }
}
```

### T262_E_5_500_primary_weekly_suzhou
- 描述：同学段不同地区对照，小学二年级，周提醒，苏州
- 推荐主题：anti_bullying
- packKind：weekly_5m
- decisionLayer：P2
- weatherSource：api_primary
- 是否进入 TR first_draft：否
- 计划主题数 / 正文可见主题数：5 / 0
- 计划主题：anti_bullying, traffic_safety, home_safety, fire_emergency_safety, food_safety
- 正文可见主题：none
- deliveryBucket / code / explanation：暂不可交付 / not_ready / 仍存在缺省字段，需要补齐后再进入受控交付候选。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月18日",
  "prv": "江苏省",
  "city": "苏州市",
  "grade": "小学二年级",
  "scene": "本周家长群校园安全提醒",
  "appellation": "家长们",
  "tagCount": 5,
  "contentLenth": 500
}
```

#### 实际生成全文
```text
未生成：未进入 ready prepare 或 TR first_draft 未触发。
```

#### draft-check / quality / delivery candidate
```json
{
  "draftCheck": null,
  "quality": {
    "status": "not_run"
  },
  "deliveryCandidate": null,
  "enteredFirstDraft": false,
  "themeRecommendationPlan": {
    "schemaVersion": "school_safety_theme_recommendation_plan_v1",
    "desiredThemeCount": 5,
    "resolvedPackKind": "weekly_5m",
    "primaryTheme": "anti_bullying",
    "themes": [
      "anti_bullying",
      "traffic_safety",
      "home_safety",
      "fire_emergency_safety",
      "food_safety"
    ],
    "candidateThemePool": [
      "traffic_safety",
      "home_safety",
      "anti_bullying",
      "fire_emergency_safety",
      "food_safety",
      "activity_sports_safety",
      "anti_drowning",
      "extreme_weather_general_safety",
      "holiday_travel_safety"
    ],
    "evidenceTerms": [
      "pack_kind:weekly_5m",
      "tag_count:5",
      "content_length:500",
      "grade_group:primary_lower",
      "time_slot:weekly_window",
      "current_time_tag:school_day",
      "scene:本周家长群校园安全提醒 本周家长群校园安全提醒 2026年04月18日"
    ],
    "secondaryWatchlist": [
      {
        "scenario": "traffic_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "home_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "fire_emergency_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "food_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      }
    ]
  },
  "managedRequestCandidate": {
    "candidateStatus": "partial_candidate",
    "deliveryBucket": "暂不可交付",
    "deliveryBucketCode": "not_ready",
    "deliveryBucketExplanation": "仍存在缺省字段，需要补齐后再进入受控交付候选。",
    "managedBy": {
      "scenarioSource": "pde_route",
      "packSource": "pde_route",
      "packKindSource": "business_prompt_backbone",
      "channelSource": "operator_preference",
      "toneSource": "operator_preference",
      "dynamicFactRefs": [],
      "decisionLayer": "P2",
      "packKind": "weekly_5m",
      "audienceDepth": "primary_lower_stable",
      "businessPromptTemplateSelection": {
        "requestedPackKind": "weekly_5m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像每周提醒或周末前提醒，优先按 weekly_5m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 weekly_5m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:weekly_5m",
          "tag_count:5",
          "content_length:500",
          "time_tag:school_day",
          "scene:本周家长群校园安全提醒",
          "length_preference:medium",
          "周提醒",
          "每周",
          "本周",
          "周末",
          "周末前",
          "顺一下本周",
          "回看本周"
        ]
      },
      "localityBaselineSource": {
        "baselineIds": [
          "generic_urban_order_baseline"
        ],
        "portraitIds": [
          "urban_pickup_order_school"
        ],
        "factors": [
          "campusLocale:urban",
          "urbanicity:urban",
          "trafficExposure:high",
          "seasonalRiskBias:spring_summer_risk",
          "urban_order",
          "pickup_congestion",
          "road_crossing",
          "campusLocale:suburban",
          "trafficExposure:medium_high"
        ],
        "primaryBaselineId": "generic_urban_order_baseline",
        "appliedAs": "primary"
      },
      "recommendationBoundarySource": null
    },
    "missingFields": [
      {
        "fieldKey": "region.provinceCode",
        "reasonCode": "missing_region_detail"
      },
      {
        "fieldKey": "region.cityCode",
        "reasonCode": "missing_region_detail"
      }
    ],
    "packHint": {
      "packFamily": "school_safety",
      "packKind": "weekly_5m",
      "packKindSource": "business_prompt_backbone",
      "specialConsiderations": [
        "regional_or_school_pack:1530",
        "time_slot:weekly_window",
        "term_week:current_week",
        "season:spring",
        "theme_ladder:awareness_opening",
        "pack_kind:weekly_5m"
      ],
      "businessPromptTemplateSelection": {
        "requestedPackKind": "weekly_5m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像每周提醒或周末前提醒，优先按 weekly_5m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 weekly_5m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:weekly_5m",
          "tag_count:5",
          "content_length:500",
          "time_tag:school_day",
          "scene:本周家长群校园安全提醒",
          "length_preference:medium",
          "周提醒",
          "每周",
          "本周",
          "周末",
          "周末前",
          "顺一下本周",
          "回看本周"
        ]
      }
    }
  }
}
```

### T262_F_fire_guard_hz
- 描述：显式消防保护样本，杭州
- 推荐主题：fire_emergency_safety
- packKind：dismissal_1m
- decisionLayer：P3
- weatherSource：api_primary
- 是否进入 TR first_draft：是
- 计划主题数 / 正文可见主题数：3 / 2
- 计划主题：fire_emergency_safety, traffic_safety, home_safety
- 正文可见主题：fire_emergency_safety, home_safety
- deliveryBucket / code / explanation：受控交付 / controlled_delivery / 内容与结构已满足当前交付检查面，按受控交付处理。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月14日",
  "prv": "浙江省",
  "city": "杭州市",
  "grade": "小学二年级",
  "scene": "消防安全提醒",
  "appellation": "家长们",
  "tagCount": 3,
  "contentLenth": 200
}
```

#### 实际生成全文
```text
消防安全提醒
近期天气干燥，火灾风险升高。请提醒孩子：不玩火，不乱碰插座和电器；闻到烟味或看到火情先离开，再告诉老师或家长。家长在家也多留意用电安全，谢谢配合！
```

#### draft-check / quality / delivery candidate
```json
{
  "draftCheck": {
    "status": "pass",
    "issueCount": 0,
    "issueTypes": [],
    "repairInstruction": null
  },
  "quality": {
    "status": "pass"
  },
  "deliveryCandidate": {
    "candidateStatus": "delivery_test_candidate",
    "deliveryBucket": "受控交付",
    "deliveryBucketCode": "controlled_delivery",
    "deliveryBucketExplanation": "内容与结构已满足当前交付检查面，按受控交付处理。",
    "blockerClass": null,
    "deliveryReadiness": "delivery_test_candidate",
    "firstDraftNonEmpty": true,
    "structureEstablished": true,
    "requiredPointsHit": true,
    "teacherGroupStyle": true,
    "lengthStatus": "in_target_range",
    "totalCount": 79,
    "watchItems": []
  },
  "enteredFirstDraft": true,
  "themeRecommendationPlan": {
    "schemaVersion": "school_safety_theme_recommendation_plan_v1",
    "desiredThemeCount": 3,
    "resolvedPackKind": "dismissal_1m",
    "primaryTheme": "fire_emergency_safety",
    "themes": [
      "fire_emergency_safety",
      "traffic_safety",
      "home_safety"
    ],
    "candidateThemePool": [
      "fire_emergency_safety",
      "traffic_safety",
      "home_safety",
      "activity_sports_safety",
      "anti_bullying",
      "food_safety",
      "anti_drowning",
      "extreme_weather_general_safety",
      "holiday_travel_safety"
    ],
    "evidenceTerms": [
      "pack_kind:dismissal_1m",
      "tag_count:3",
      "content_length:200",
      "grade_group:primary_lower",
      "time_slot:daily_brief_window",
      "current_time_tag:放学前",
      "region_precision:city",
      "scene:消防安全提醒 消防安全提醒 2026年04月14日"
    ],
    "secondaryWatchlist": [
      {
        "scenario": "traffic_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      },
      {
        "scenario": "home_safety",
        "confidence": 0.58,
        "urgency": "medium",
        "reasonCodes": [
          "school_pack_multi_theme_plan"
        ],
        "sourceMeta": {
          "effectMode": "theme_plan"
        }
      }
    ]
  },
  "managedRequestCandidate": {
    "candidateStatus": "ready_candidate",
    "deliveryBucket": "受控交付",
    "deliveryBucketCode": "controlled_delivery",
    "deliveryBucketExplanation": "已形成可进入后续 draft-check 的受控交付候选。",
    "managedBy": {
      "scenarioSource": "pde_route",
      "packSource": "pde_route",
      "packKindSource": "business_prompt_backbone",
      "channelSource": "operator_preference",
      "toneSource": "operator_preference",
      "dynamicFactRefs": [],
      "decisionLayer": "P3",
      "packKind": "dismissal_1m",
      "audienceDepth": "primary_lower_stable",
      "businessPromptTemplateSelection": {
        "requestedPackKind": "dismissal_1m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像一句简短提醒，优先按 dismissal_1m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 dismissal_1m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:dismissal_1m",
          "tag_count:3",
          "content_length:200",
          "time_tag:放学前",
          "scene:消防安全提醒",
          "length_preference:short",
          "一句",
          "一句提醒",
          "发一句",
          "短提醒",
          "放学前"
        ]
      },
      "localityBaselineSource": {
        "baselineIds": [
          "generic_urban_order_baseline"
        ],
        "portraitIds": [
          "urban_pickup_order_school"
        ],
        "factors": [
          "campusLocale:urban",
          "urbanicity:urban",
          "trafficExposure:high",
          "seasonalRiskBias:spring_summer_risk",
          "urban_order",
          "pickup_congestion",
          "road_crossing",
          "campusLocale:suburban",
          "trafficExposure:medium_high"
        ],
        "primaryBaselineId": "generic_urban_order_baseline",
        "appliedAs": "watchlist_only"
      },
      "recommendationBoundarySource": {
        "explicitThemeIntent": {
          "policyId": "fire_explicit_user_intent",
          "declaredThemeCandidate": "fire_emergency_safety",
          "confidence": 0.88,
          "evidenceTerms": [
            "消防",
            "消防安全"
          ],
          "source": "natural_request",
          "protectFromLayers": [
            "P2"
          ],
          "p1Override": {
            "requireVerifiedSource": true,
            "minimumSignalStrength": "strong"
          }
        },
        "retainedPrimaryTheme": "fire_emergency_safety",
        "downgradedSignals": [
          {
            "layer": "P2",
            "signalType": "locality_risk_baseline",
            "reasonCode": "explicit_theme_intent_preserved",
            "downgradedTo": "watchlist_only",
            "originalTheme": "anti_bullying",
            "baselineId": "generic_urban_order_baseline"
          }
        ]
      }
    },
    "missingFields": [],
    "packHint": {
      "packFamily": "school_safety",
      "packKind": "dismissal_1m",
      "packKindSource": "business_prompt_backbone",
      "specialConsiderations": [
        "regional_or_school_pack:1530",
        "time_slot:daily_brief_window",
        "season:spring",
        "pack_kind:dismissal_1m"
      ],
      "businessPromptTemplateSelection": {
        "requestedPackKind": "dismissal_1m",
        "selectionMode": "business_prompt_backbone",
        "selectionSource": "business_prompt_backbone",
        "selectionReason": "前端原始请求更像一句简短提醒，优先按 dismissal_1m 的业务主干编译。",
        "businessPromptBackboneSummary": "这次先按 dismissal_1m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。",
        "evidenceTerms": [
          "pack_kind_hint:dismissal_1m",
          "tag_count:3",
          "content_length:200",
          "time_tag:放学前",
          "scene:消防安全提醒",
          "length_preference:short",
          "一句",
          "一句提醒",
          "发一句",
          "短提醒",
          "放学前"
        ]
      }
    }
  }
}
```

