# School Pack 生成计划全链路真实复验

## 结论先行
- 项目级结论：Pack 规则、DPF 编译和 PMA 透传基本成立，但 TR 执行与后续质检仍未完全跟上计划。
- 样本分桶：{"暂不可交付":5}
- 天气来源：{"unavailable":5}
- 真实 LLM：否（openai-compatible / qwen3-max）

## 五个问题
- Pack 规则有没有生效：是，Pack 规则已把主题数和字数预算转成可执行计划
- DPF 有没有正确编译：是，DPF 已正确编译 generationPlan 与 themeRecommendationPlan
- PMA 有没有只消费编译结果：是，PMA 当前读取的是编译结果，没有自行改写 generationPlan
- TR 有没有按计划执行：部分成立，0/5 组样本能看出对计划的执行，剩余样本执行不足
- 当前主要失败层：当前主要失败层在 LLM 成稿

## 样本明细
### T269_A_3_200_1m
- 描述：3/200 -> 1m
- 推荐主题：anti_bullying
- packKind / 预期：dismissal_1m / dismissal_1m
- 计划主题数 / 预期：3 / 3
- 计划长度 / 预期下限：200 / 200
- handoff 体量：27036 (large)
- PMA 是否与编译结果一致：是
- TR 是否按计划执行：否
- first_draft 路由状态：not_configured
- first_draft 请求体：7393 (small) / retry=no
- repair 路由状态：not_configured
- repair 请求体：4653 (small) / retry=no
- 最早失败层：LLM 成稿
- 归因：TR 已收到计划，但模型没有产出可审计正文，失败先发生在 LLM 成稿层
- 最终分桶：暂不可交付

#### 检查点
```json
{
  "compiledRequestArtifactsGenerationPlanPolicy": {
    "defaultThemeCountByPackKind": {
      "dismissal_1m": 3,
      "weekly_5m": 5,
      "holiday_30m": 7
    },
    "defaultContentLengthByPackKind": {
      "dismissal_1m": 200,
      "weekly_5m": 500,
      "holiday_30m": 1000
    },
    "contentLengthStepPerExtraTheme": 100,
    "displayModeByPackKind": {
      "dismissal_1m": "compact_sequence",
      "weekly_5m": "ordered_blocks",
      "holiday_30m": "module_sections"
    },
    "perThemeSentenceRangeByPackKind": {
      "dismissal_1m": [
        1,
        1
      ],
      "weekly_5m": [
        1,
        2
      ],
      "holiday_30m": [
        2,
        4
      ]
    },
    "endingSummarySentenceCountByPackKind": {
      "dismissal_1m": 1,
      "weekly_5m": 1,
      "holiday_30m": 1
    }
  },
  "compiledRequestContextGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "dismissal_1m",
    "requestedThemeCount": 3,
    "defaultThemeCount": 3,
    "extraThemeCount": 0,
    "defaultContentLength": 200,
    "providedContentLength": 200,
    "derivedMinimumContentLength": 200,
    "effectiveContentLength": 200,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 52,
    "displayMode": "compact_sequence",
    "minSentencesPerTheme": 1,
    "maxSentencesPerTheme": 1,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:dismissal_1m",
      "requested_theme_count:3",
      "effective_content_length:200"
    ]
  },
  "compiledRequestContextThemeRecommendationPlan": {
    "desiredThemeCount": 3,
    "themes": []
  },
  "themeRecommendationPlan": {
    "desiredThemeCount": 3,
    "themes": [
      "anti_bullying",
      "traffic_safety",
      "fire_emergency_safety"
    ]
  },
  "managedRequestGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "dismissal_1m",
    "requestedThemeCount": 3,
    "defaultThemeCount": 3,
    "extraThemeCount": 0,
    "defaultContentLength": 200,
    "providedContentLength": 200,
    "derivedMinimumContentLength": 200,
    "effectiveContentLength": 200,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 52,
    "displayMode": "compact_sequence",
    "minSentencesPerTheme": 1,
    "maxSentencesPerTheme": 1,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:dismissal_1m",
      "requested_theme_count:3",
      "effective_content_length:200"
    ]
  },
  "llmHandoffThemeExecutionRule": "正文必须显式覆盖3个独立主题，采用短句顺序提醒，每个主题约1句，每个主题约52字；不得只展开主主题或把其他主题压成一句泛化提醒",
  "packAuthoringPromptBusinessPromptAsset": {
    "assetId": "school_safety_business_prompt_dismissal_1m_v1",
    "assetPath": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json",
    "packKind": "dismissal_1m",
    "sourceOfTruth": "task_267",
    "sourceDocument": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-业务原Prompt融合生产版-v3-task_267-Codex.md",
    "dynamicFields": [
      "[datetime]",
      "[prv]",
      "[city]",
      "[grade]",
      "[scene]",
      "[appellation]",
      "[tagCount]",
      "[contentLength]"
    ],
    "slotValues": {
      "datetime": "2026-04-14，当前时点",
      "prv": "",
      "city": "",
      "grade": "二年级",
      "scene": "默认安全提醒",
      "appellation": "各位家长",
      "tagCount": 3,
      "contentLength": 200
    },
    "promptText": "你是一位学校班主任，请给二年级学生生成一条可直接口头宣讲的1分钟重点安全提醒。\n\n今日是2026-04-14，当前时点，提醒地区为，适用场景严格限定为默认安全提醒。\n正文全程统一使用“各位家长”作为称呼。\n\n生成硬要求：\n1. 第一行必须用{}包住主题，主题不超过15个字，贴合当日放学或离校场景。\n2. 第二行开始写正文，正文总字数严格控制在200字以内。\n3. 正文必须自然覆盖3个左右的独立安全主题，不得合并成单主题长句；1分钟版本最多不超过3个主题。\n4. 每个主题都要落到学生当下就能执行的具体动作，或绝对不能触碰的明确行为边界，不得讲空泛道理。\n5. 内容只能适用于二年级学生，不得混入其他年龄段内容。\n6. 语言必须像班主任放学前的口头提醒，短、直接、自然，不用通知、公文、口号或播报稿口吻。\n7. 结尾必须用1句话做整体安全收束，贴合离校回家场景。\n\n严格禁止：\n1. 不得出现具体新闻、具体事故、具体案例细节。\n2. 不得出现字数统计、备注、解释或额外说明。\n3. 不得堆砌地名，属地风险要自然融入内容。\n4. 不得出现不适合学生的违规内容。",
    "promptLines": [
      "你是一位学校班主任，请给二年级学生生成一条可直接口头宣讲的1分钟重点安全提醒。",
      "",
      "今日是2026-04-14，当前时点，提醒地区为，适用场景严格限定为默认安全提醒。",
      "正文全程统一使用“各位家长”作为称呼。",
      "",
      "生成硬要求：",
      "1. 第一行必须用{}包住主题，主题不超过15个字，贴合当日放学或离校场景。",
      "2. 第二行开始写正文，正文总字数严格控制在200字以内。",
      "3. 正文必须自然覆盖3个左右的独立安全主题，不得合并成单主题长句；1分钟版本最多不超过3个主题。",
      "4. 每个主题都要落到学生当下就能执行的具体动作，或绝对不能触碰的明确行为边界，不得讲空泛道理。",
      "5. 内容只能适用于二年级学生，不得混入其他年龄段内容。",
      "6. 语言必须像班主任放学前的口头提醒，短、直接、自然，不用通知、公文、口号或播报稿口吻。",
      "7. 结尾必须用1句话做整体安全收束，贴合离校回家场景。",
      "",
      "严格禁止：",
      "1. 不得出现具体新闻、具体事故、具体案例细节。",
      "2. 不得出现字数统计、备注、解释或额外说明。",
      "3. 不得堆砌地名，属地风险要自然融入内容。",
      "4. 不得出现不适合学生的违规内容。"
    ]
  }
}
```

#### tr.first_draft 实际正文
```text

```

#### draft-check / delivery
```json
{
  "draftCheck": {
    "status": "fail",
    "issueCount": 7,
    "issueTypes": [
      "missing_required_point",
      "immutable_segment_changed",
      "age_behavior_boundary_missing",
      "help_channel_missing",
      "audience_language_too_abstract",
      "theme_ladder_missing"
    ],
    "repairInstruction": {
      "schemaVersion": "school_safety_repair_instruction_contract_v0",
      "request_meta": {
        "requestId": "task269_a_001",
        "sessionId": "ssn_mnyy7hku_1zr9_0001",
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
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.not_acceptable",
              "pointKey": "anti_bullying.not_acceptable",
              "instruction": "必须覆盖欺凌行为不可接受；小学低段优先写成不打人、不推人、不骂人、不起外号，也不围观起哄这类直接边界句。",
              "severity": "high"
            }
          ],
          "mustKeep": [
            "anti_bullying.not_acceptable",
            "anti_bullying.seek_trusted_help"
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
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.seek_trusted_help",
              "pointKey": "anti_bullying.seek_trusted_help",
              "instruction": "必须覆盖遇到欺凌或发现欺凌时先离开，再及时告诉老师、家长或其他可信成年人求助。",
              "severity": "high"
            }
          ],
          "mustKeep": [
            "anti_bullying.not_acceptable",
            "anti_bullying.seek_trusted_help"
          ],
          "mustNotDo": [
            "不得新增未绑定事实",
            "不得改写时间结论",
            "不得改写规则结论"
          ]
        },
        {
          "actionId": "ra_0003",
          "issueId": "issue_0003",
          "operation": "restore_immutable_segment",
          "targetPath": "submitted_draft.body",
          "instruction": "恢复被篡改的锁定片段原文。",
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
        },
        {
          "actionId": "ra_0004",
          "issueId": "issue_0004",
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
        },
        {
          "actionId": "ra_0005",
          "issueId": "issue_0005",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补上明确求助渠道，优先写清第一求助人和至少一个家庭侧求助对象。",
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
        },
        {
          "actionId": "ra_0006",
          "issueId": "issue_0006",
          "operation": "rewrite_for_age_fit",
          "targetPath": "submitted_draft.body",
          "instruction": "把过于抽象、书面化的句子改成更短、更直接、更适合当前学段理解的口令式表达。",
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
        },
        {
          "actionId": "ra_0007",
          "issueId": "issue_0007",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补出当前主题应有的表达递进，先写主风险，再写边界动作，最后落到求助或协同动作。",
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
    "firstDraftNonEmpty": false,
    "structureEstablished": true,
    "requiredPointsHit": false,
    "teacherGroupStyle": true,
    "lengthStatus": "below_target_range",
    "totalCount": 0,
    "watchItems": [
      "length_below_target_range"
    ]
  }
}
```

### T269_B_5_500_5m
- 描述：5/500 -> 5m
- 推荐主题：anti_bullying
- packKind / 预期：weekly_5m / weekly_5m
- 计划主题数 / 预期：5 / 5
- 计划长度 / 预期下限：500 / 500
- handoff 体量：30190 (large)
- PMA 是否与编译结果一致：是
- TR 是否按计划执行：否
- first_draft 路由状态：not_configured
- first_draft 请求体：7962 (small) / retry=no
- repair 路由状态：not_configured
- repair 请求体：5533 (small) / retry=no
- 最早失败层：LLM 成稿
- 归因：TR 已收到计划，但模型没有产出可审计正文，失败先发生在 LLM 成稿层
- 最终分桶：暂不可交付

#### 检查点
```json
{
  "compiledRequestArtifactsGenerationPlanPolicy": {
    "defaultThemeCountByPackKind": {
      "dismissal_1m": 3,
      "weekly_5m": 5,
      "holiday_30m": 7
    },
    "defaultContentLengthByPackKind": {
      "dismissal_1m": 200,
      "weekly_5m": 500,
      "holiday_30m": 1000
    },
    "contentLengthStepPerExtraTheme": 100,
    "displayModeByPackKind": {
      "dismissal_1m": "compact_sequence",
      "weekly_5m": "ordered_blocks",
      "holiday_30m": "module_sections"
    },
    "perThemeSentenceRangeByPackKind": {
      "dismissal_1m": [
        1,
        1
      ],
      "weekly_5m": [
        1,
        2
      ],
      "holiday_30m": [
        2,
        4
      ]
    },
    "endingSummarySentenceCountByPackKind": {
      "dismissal_1m": 1,
      "weekly_5m": 1,
      "holiday_30m": 1
    }
  },
  "compiledRequestContextGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "weekly_5m",
    "requestedThemeCount": 5,
    "defaultThemeCount": 5,
    "extraThemeCount": 0,
    "defaultContentLength": 500,
    "providedContentLength": 500,
    "derivedMinimumContentLength": 500,
    "effectiveContentLength": 500,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 91,
    "displayMode": "ordered_blocks",
    "minSentencesPerTheme": 1,
    "maxSentencesPerTheme": 2,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:weekly_5m",
      "requested_theme_count:5",
      "effective_content_length:500"
    ]
  },
  "compiledRequestContextThemeRecommendationPlan": {
    "desiredThemeCount": 5,
    "themes": []
  },
  "themeRecommendationPlan": {
    "desiredThemeCount": 5,
    "themes": [
      "anti_bullying",
      "home_safety",
      "holiday_travel_safety",
      "traffic_safety",
      "fire_emergency_safety"
    ]
  },
  "managedRequestGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "weekly_5m",
    "requestedThemeCount": 5,
    "defaultThemeCount": 5,
    "extraThemeCount": 0,
    "defaultContentLength": 500,
    "providedContentLength": 500,
    "derivedMinimumContentLength": 500,
    "effectiveContentLength": 500,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 91,
    "displayMode": "ordered_blocks",
    "minSentencesPerTheme": 1,
    "maxSentencesPerTheme": 2,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:weekly_5m",
      "requested_theme_count:5",
      "effective_content_length:500"
    ]
  },
  "llmHandoffThemeExecutionRule": "正文必须显式覆盖5个独立主题，采用按主题顺序展开，每个主题约1-2句，每个主题约91字；不得只展开主主题或把其他主题压成一句泛化提醒",
  "packAuthoringPromptBusinessPromptAsset": {
    "assetId": "school_safety_business_prompt_weekly_5m_v1",
    "assetPath": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json",
    "packKind": "weekly_5m",
    "sourceOfTruth": "task_267",
    "sourceDocument": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-业务原Prompt融合生产版-v3-task_267-Codex.md",
    "dynamicFields": [
      "[datetime]",
      "[prv]",
      "[city]",
      "[grade]",
      "[scene]",
      "[appellation]",
      "[tagCount]",
      "[contentLength]"
    ],
    "slotValues": {
      "datetime": "2026-04-14，每周重点 / 周末前",
      "prv": "",
      "city": "",
      "grade": "二年级",
      "scene": "周度重点提醒",
      "appellation": "各位家长",
      "tagCount": 5,
      "contentLength": 500
    },
    "promptText": "你是一位学校班主任，请给二年级学生生成一条可直接在班会课口头宣讲的5分钟每周重点安全提醒。\n\n今日是2026-04-14，每周重点 / 周末前，提醒地区为，适用场景严格限定为周度重点提醒。\n正文全程统一使用“各位家长”作为称呼。\n\n生成硬要求：\n1. 第一行必须用{}包住主题，主题不超过15个字，贴合周度或周末前场景。\n2. 第二行开始写正文，正文总字数严格控制在500字左右，上下浮动不超过10%。\n3. 正文必须自然覆盖5个左右的独立安全主题，不得只围绕单一主题反复展开；5分钟版本最多不超过5个主题。\n4. 每个主题都要明确写出“风险边界 + 正确做法”，让学生知道风险在哪、应该怎么做。\n5. 内容必须体现“本周在校要注意什么、接下来几天或周末要注意什么、学生具体该怎么做”的结构逻辑。\n6. 内容只能适用于二年级学生，不得混入其他年龄段内容。\n7. 语言必须像班主任做一段自然、完整的重点提醒，不用周报、栏目稿、正式通知或公文口吻。\n8. 结尾必须用1句话做整体安全收束，允许带出家校承接提醒。\n\n严格禁止：\n1. 不得出现具体新闻、具体事故、具体案例细节。\n2. 不得出现字数统计、备注、解释或额外说明。\n3. 不得堆砌地名，属地风险要自然融入内容。\n4. 不得出现不适合学生的违规内容。",
    "promptLines": [
      "你是一位学校班主任，请给二年级学生生成一条可直接在班会课口头宣讲的5分钟每周重点安全提醒。",
      "",
      "今日是2026-04-14，每周重点 / 周末前，提醒地区为，适用场景严格限定为周度重点提醒。",
      "正文全程统一使用“各位家长”作为称呼。",
      "",
      "生成硬要求：",
      "1. 第一行必须用{}包住主题，主题不超过15个字，贴合周度或周末前场景。",
      "2. 第二行开始写正文，正文总字数严格控制在500字左右，上下浮动不超过10%。",
      "3. 正文必须自然覆盖5个左右的独立安全主题，不得只围绕单一主题反复展开；5分钟版本最多不超过5个主题。",
      "4. 每个主题都要明确写出“风险边界 + 正确做法”，让学生知道风险在哪、应该怎么做。",
      "5. 内容必须体现“本周在校要注意什么、接下来几天或周末要注意什么、学生具体该怎么做”的结构逻辑。",
      "6. 内容只能适用于二年级学生，不得混入其他年龄段内容。",
      "7. 语言必须像班主任做一段自然、完整的重点提醒，不用周报、栏目稿、正式通知或公文口吻。",
      "8. 结尾必须用1句话做整体安全收束，允许带出家校承接提醒。",
      "",
      "严格禁止：",
      "1. 不得出现具体新闻、具体事故、具体案例细节。",
      "2. 不得出现字数统计、备注、解释或额外说明。",
      "3. 不得堆砌地名，属地风险要自然融入内容。",
      "4. 不得出现不适合学生的违规内容。"
    ]
  }
}
```

#### tr.first_draft 实际正文
```text

```

#### draft-check / delivery
```json
{
  "draftCheck": {
    "status": "fail",
    "issueCount": 15,
    "issueTypes": [
      "missing_required_point",
      "immutable_segment_changed",
      "pack_structure_missing",
      "age_behavior_boundary_missing",
      "help_channel_missing",
      "audience_language_too_abstract",
      "home_school_coordination_missing",
      "theme_ladder_missing"
    ],
    "repairInstruction": {
      "schemaVersion": "school_safety_repair_instruction_contract_v0",
      "request_meta": {
        "requestId": "task269_b_001",
        "sessionId": "ssn_mnyy7hlb_1zr9_0003",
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
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.not_acceptable",
              "pointKey": "anti_bullying.not_acceptable",
              "instruction": "必须覆盖欺凌行为不可接受；小学低段优先写成不打人、不推人、不骂人、不起外号，也不围观起哄这类直接边界句。",
              "severity": "high"
            }
          ],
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
        },
        {
          "actionId": "ra_0002",
          "issueId": "issue_0002",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.seek_trusted_help",
              "pointKey": "anti_bullying.seek_trusted_help",
              "instruction": "必须覆盖遇到欺凌或发现欺凌时先离开，再及时告诉老师、家长或其他可信成年人求助。",
              "severity": "high"
            }
          ],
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
        },
        {
          "actionId": "ra_0003",
          "issueId": "issue_0003",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.no_forwarding_humiliation",
              "pointKey": "anti_bullying.no_forwarding_humiliation",
              "instruction": "必须覆盖不得传播、转发、围观扩散带有羞辱性或伤害性的内容。",
              "severity": "medium"
            }
          ],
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
        },
        {
          "actionId": "ra_0004",
          "issueId": "issue_0004",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "shared.school_family_coordination",
              "pointKey": "shared.school_family_coordination",
              "instruction": "安全教育应体现学校教育与家庭教育结合。"
            }
          ],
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
        },
        {
          "actionId": "ra_0005",
          "issueId": "issue_0005",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "pack.1530.5m.weekly_recap",
              "pointKey": "pack.1530.5m.weekly_recap",
              "instruction": "5分钟周度提醒必须包含本周安全关注点复盘。"
            }
          ],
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
        },
        {
          "actionId": "ra_0006",
          "issueId": "issue_0006",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "pack.1530.5m.next_window_preview",
              "pointKey": "pack.1530.5m.next_window_preview",
              "instruction": "5分钟周度提醒必须包含下周或周末风险前瞻。"
            }
          ],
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
        },
        {
          "actionId": "ra_0007",
          "issueId": "issue_0007",
          "operation": "restore_immutable_segment",
          "targetPath": "submitted_draft.body",
          "instruction": "恢复被篡改的锁定片段原文。",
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
        },
        {
          "actionId": "ra_0008",
          "issueId": "issue_0008",
          "operation": "restore_immutable_segment",
          "targetPath": "submitted_draft.body",
          "instruction": "恢复被篡改的锁定片段原文。",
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
        },
        {
          "actionId": "ra_0009",
          "issueId": "issue_0009",
          "operation": "restore_immutable_segment",
          "targetPath": "submitted_draft.body",
          "instruction": "恢复被篡改的锁定片段原文。",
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
        },
        {
          "actionId": "ra_0010",
          "issueId": "issue_0010",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "先补齐本周回看与接下来几天提醒，再压缩非锁定内容，保证 5 分钟结构同时成立。",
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
        },
        {
          "actionId": "ra_0011",
          "issueId": "issue_0011",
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
        },
        {
          "actionId": "ra_0012",
          "issueId": "issue_0012",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补上明确求助渠道，优先写清第一求助人和至少一个家庭侧求助对象。",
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
        },
        {
          "actionId": "ra_0013",
          "issueId": "issue_0013",
          "operation": "rewrite_for_age_fit",
          "targetPath": "submitted_draft.body",
          "instruction": "把过于抽象、书面化的句子改成更短、更直接、更适合当前学段理解的口令式表达。",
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
        },
        {
          "actionId": "ra_0014",
          "issueId": "issue_0014",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补上家校协同闭环，明确需要孩子转告家长或家长共同提醒、配合看护。",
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
        },
        {
          "actionId": "ra_0015",
          "issueId": "issue_0015",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补出当前主题应有的表达递进，先写主风险，再写边界动作，最后落到求助或协同动作。",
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
    "firstDraftNonEmpty": false,
    "structureEstablished": false,
    "requiredPointsHit": false,
    "teacherGroupStyle": true,
    "lengthStatus": "below_target_range",
    "totalCount": 0,
    "watchItems": [
      "length_below_target_range"
    ]
  }
}
```

### T269_C_7_1000_30m
- 描述：7/1000 -> 30m
- 推荐主题：holiday_travel_safety
- packKind / 预期：holiday_30m / holiday_30m
- 计划主题数 / 预期：7 / 7
- 计划长度 / 预期下限：1000 / 1000
- handoff 体量：31465 (large)
- PMA 是否与编译结果一致：是
- TR 是否按计划执行：否
- first_draft 路由状态：not_configured
- first_draft 请求体：7737 (small) / retry=no
- repair 路由状态：not_configured
- repair 请求体：5898 (small) / retry=no
- 最早失败层：LLM 成稿
- 归因：TR 已收到计划，但模型没有产出可审计正文，失败先发生在 LLM 成稿层
- 最终分桶：暂不可交付

#### 检查点
```json
{
  "compiledRequestArtifactsGenerationPlanPolicy": {
    "defaultThemeCountByPackKind": {
      "dismissal_1m": 3,
      "weekly_5m": 5,
      "holiday_30m": 7
    },
    "defaultContentLengthByPackKind": {
      "dismissal_1m": 200,
      "weekly_5m": 500,
      "holiday_30m": 1000
    },
    "contentLengthStepPerExtraTheme": 100,
    "displayModeByPackKind": {
      "dismissal_1m": "compact_sequence",
      "weekly_5m": "ordered_blocks",
      "holiday_30m": "module_sections"
    },
    "perThemeSentenceRangeByPackKind": {
      "dismissal_1m": [
        1,
        1
      ],
      "weekly_5m": [
        1,
        2
      ],
      "holiday_30m": [
        2,
        4
      ]
    },
    "endingSummarySentenceCountByPackKind": {
      "dismissal_1m": 1,
      "weekly_5m": 1,
      "holiday_30m": 1
    }
  },
  "compiledRequestContextGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "holiday_30m",
    "requestedThemeCount": 7,
    "defaultThemeCount": 7,
    "extraThemeCount": 0,
    "defaultContentLength": 1000,
    "providedContentLength": 1000,
    "derivedMinimumContentLength": 1000,
    "effectiveContentLength": 1000,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 136,
    "displayMode": "module_sections",
    "minSentencesPerTheme": 2,
    "maxSentencesPerTheme": 4,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:holiday_30m",
      "requested_theme_count:7",
      "effective_content_length:1000"
    ]
  },
  "compiledRequestContextThemeRecommendationPlan": {
    "desiredThemeCount": 7,
    "themes": []
  },
  "themeRecommendationPlan": {
    "desiredThemeCount": 7,
    "themes": [
      "holiday_travel_safety",
      "traffic_safety",
      "extreme_weather_general_safety",
      "anti_drowning",
      "fire_emergency_safety",
      "home_safety",
      "food_safety"
    ]
  },
  "managedRequestGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "holiday_30m",
    "requestedThemeCount": 7,
    "defaultThemeCount": 7,
    "extraThemeCount": 0,
    "defaultContentLength": 1000,
    "providedContentLength": 1000,
    "derivedMinimumContentLength": 1000,
    "effectiveContentLength": 1000,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 136,
    "displayMode": "module_sections",
    "minSentencesPerTheme": 2,
    "maxSentencesPerTheme": 4,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:holiday_30m",
      "requested_theme_count:7",
      "effective_content_length:1000"
    ]
  },
  "llmHandoffThemeExecutionRule": "正文必须显式覆盖7个独立主题，采用按主题模块展开，每个主题约2-4句，每个主题约136字；不得只展开主主题或把其他主题压成一句泛化提醒",
  "packAuthoringPromptBusinessPromptAsset": {
    "assetId": "school_safety_business_prompt_holiday_30m_v1",
    "assetPath": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json",
    "packKind": "holiday_30m",
    "sourceOfTruth": "task_267",
    "sourceDocument": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-业务原Prompt融合生产版-v3-task_267-Codex.md",
    "dynamicFields": [
      "[datetime]",
      "[prv]",
      "[city]",
      "[grade]",
      "[scene]",
      "[appellation]",
      "[tagCount]",
      "[contentLength]"
    ],
    "slotValues": {
      "datetime": "2026-04-14，假前 / 节假日前",
      "prv": "",
      "city": "",
      "grade": "二年级",
      "scene": "假前专题提醒",
      "appellation": "各位家长",
      "tagCount": 7,
      "contentLength": 1000
    },
    "promptText": "你是一位学校班主任，请给二年级学生生成一篇可直接在假前班会课口头宣讲的30分钟专题安全教育提醒。\n\n今日是2026-04-14，假前 / 节假日前，提醒地区为，适用场景严格限定为假前专题提醒。\n正文全程统一使用“各位家长”作为称呼。\n\n生成硬要求：\n1. 第一行必须用{}包住主题，主题不超过15个字，贴合假期专题场景。\n2. 第二行开始写正文，正文总字数严格控制在1000字左右，上下浮动不超过10%。\n3. 正文必须自然覆盖7个左右的独立安全主题模块，不得写成单一主题长文；30分钟版本最多不超过7个主题。\n4. 每个主题模块都要尽量写出“高风险情境 + 行为边界 + 正确做法”；只有在确有必要时再补一句简短应急处置，不要求每个主题都展开长篇处置说明。\n5. 内容结构必须自然体现：为什么现在重点提醒、接下来高发风险有哪些、学生分别该怎么做，逻辑清晰，符合专题班会的宣讲节奏。\n6. 内容只能适用于二年级学生，不得混入其他年龄段内容。\n7. 语言必须像班主任专题班会的完整宣讲，庄重、自然、有说服力，不用制度文件、工作部署、公文或上级通知转发口吻。\n8. 结尾必须用1句话做整体安全收束，允许轻量带出假期家校监护责任交接。\n\n严格禁止：\n1. 不得出现具体新闻、具体事故、具体案例细节。\n2. 不得出现字数统计、备注、解释或额外说明。\n3. 不得堆砌地名，属地风险要自然融入内容。\n4. 不得出现不适合学生的违规内容。",
    "promptLines": [
      "你是一位学校班主任，请给二年级学生生成一篇可直接在假前班会课口头宣讲的30分钟专题安全教育提醒。",
      "",
      "今日是2026-04-14，假前 / 节假日前，提醒地区为，适用场景严格限定为假前专题提醒。",
      "正文全程统一使用“各位家长”作为称呼。",
      "",
      "生成硬要求：",
      "1. 第一行必须用{}包住主题，主题不超过15个字，贴合假期专题场景。",
      "2. 第二行开始写正文，正文总字数严格控制在1000字左右，上下浮动不超过10%。",
      "3. 正文必须自然覆盖7个左右的独立安全主题模块，不得写成单一主题长文；30分钟版本最多不超过7个主题。",
      "4. 每个主题模块都要尽量写出“高风险情境 + 行为边界 + 正确做法”；只有在确有必要时再补一句简短应急处置，不要求每个主题都展开长篇处置说明。",
      "5. 内容结构必须自然体现：为什么现在重点提醒、接下来高发风险有哪些、学生分别该怎么做，逻辑清晰，符合专题班会的宣讲节奏。",
      "6. 内容只能适用于二年级学生，不得混入其他年龄段内容。",
      "7. 语言必须像班主任专题班会的完整宣讲，庄重、自然、有说服力，不用制度文件、工作部署、公文或上级通知转发口吻。",
      "8. 结尾必须用1句话做整体安全收束，允许轻量带出假期家校监护责任交接。",
      "",
      "严格禁止：",
      "1. 不得出现具体新闻、具体事故、具体案例细节。",
      "2. 不得出现字数统计、备注、解释或额外说明。",
      "3. 不得堆砌地名，属地风险要自然融入内容。",
      "4. 不得出现不适合学生的违规内容。"
    ]
  }
}
```

#### tr.first_draft 实际正文
```text

```

#### draft-check / delivery
```json
{
  "draftCheck": {
    "status": "fail",
    "issueCount": 8,
    "issueTypes": [
      "missing_required_point",
      "fact_drift",
      "immutable_segment_changed",
      "pack_structure_missing"
    ],
    "repairInstruction": {
      "schemaVersion": "school_safety_repair_instruction_contract_v0",
      "request_meta": {
        "requestId": "task269_c_001",
        "sessionId": "ssn_mnyy7hlj_1zr9_0005",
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
              "pointId": "holiday_travel_safety.travel_guardianship",
              "pointKey": "holiday_travel_safety.travel_guardianship",
              "instruction": "必须覆盖假期出行前先约定集合点、联系人和行程边界，孩子不离家长或监护人视线。",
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
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "holiday_travel_safety.route_order_boundary",
              "pointKey": "holiday_travel_safety.route_order_boundary",
              "instruction": "必须覆盖外出途中和上下车守秩序，不推挤、不脱队、不乱跑，过路口跟紧大人。",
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
          "actionId": "ra_0003",
          "issueId": "issue_0003",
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
          "actionId": "ra_0004",
          "issueId": "issue_0004",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "holiday_travel_safety.high_risk_place_boundary",
              "pointKey": "holiday_travel_safety.high_risk_place_boundary",
              "instruction": "必须覆盖景区、水边、陡坡和人群密集处不逗留、不打闹、不冒险，先远离危险边缘。",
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
          "actionId": "ra_0005",
          "issueId": "issue_0005",
          "operation": "replace_fact_phrase",
          "targetPath": "submitted_draft.body",
          "instruction": "把草稿中的事实表达替换成已锁定的事实短语，不得新增事实。",
          "approvedMaterials": [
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
          "actionId": "ra_0006",
          "issueId": "issue_0006",
          "operation": "replace_fact_phrase",
          "targetPath": "submitted_draft.body",
          "instruction": "把草稿中的事实表达替换成已锁定的事实短语，不得新增事实。",
          "approvedMaterials": [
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
          "actionId": "ra_0007",
          "issueId": "issue_0007",
          "operation": "restore_immutable_segment",
          "targetPath": "submitted_draft.body",
          "instruction": "恢复被篡改的锁定片段原文。",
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
        },
        {
          "actionId": "ra_0008",
          "issueId": "issue_0008",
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
    "firstDraftNonEmpty": false,
    "structureEstablished": false,
    "requiredPointsHit": false,
    "teacherGroupStyle": true,
    "lengthStatus": "below_target_range",
    "totalCount": 0,
    "watchItems": [
      "length_below_target_range"
    ]
  }
}
```

### T269_D_4_200_expand_4themes
- 描述：4/200 -> 应增加到 4 主题 / 至少 300 字
- 推荐主题：anti_bullying
- packKind / 预期：dismissal_1m / dismissal_1m
- 计划主题数 / 预期：4 / 4
- 计划长度 / 预期下限：300 / 300
- handoff 体量：27471 (large)
- PMA 是否与编译结果一致：是
- TR 是否按计划执行：否
- first_draft 路由状态：not_configured
- first_draft 请求体：6657 (small) / retry=no
- repair 路由状态：not_configured
- repair 请求体：4735 (small) / retry=no
- 最早失败层：LLM 成稿
- 归因：TR 已收到计划，但模型没有产出可审计正文，失败先发生在 LLM 成稿层
- 最终分桶：暂不可交付

#### 检查点
```json
{
  "compiledRequestArtifactsGenerationPlanPolicy": {
    "defaultThemeCountByPackKind": {
      "dismissal_1m": 3,
      "weekly_5m": 5,
      "holiday_30m": 7
    },
    "defaultContentLengthByPackKind": {
      "dismissal_1m": 200,
      "weekly_5m": 500,
      "holiday_30m": 1000
    },
    "contentLengthStepPerExtraTheme": 100,
    "displayModeByPackKind": {
      "dismissal_1m": "compact_sequence",
      "weekly_5m": "ordered_blocks",
      "holiday_30m": "module_sections"
    },
    "perThemeSentenceRangeByPackKind": {
      "dismissal_1m": [
        1,
        1
      ],
      "weekly_5m": [
        1,
        2
      ],
      "holiday_30m": [
        2,
        4
      ]
    },
    "endingSummarySentenceCountByPackKind": {
      "dismissal_1m": 1,
      "weekly_5m": 1,
      "holiday_30m": 1
    }
  },
  "compiledRequestContextGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "dismissal_1m",
    "requestedThemeCount": 4,
    "defaultThemeCount": 3,
    "extraThemeCount": 1,
    "defaultContentLength": 200,
    "providedContentLength": 200,
    "derivedMinimumContentLength": 300,
    "effectiveContentLength": 300,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 64,
    "displayMode": "compact_sequence",
    "minSentencesPerTheme": 1,
    "maxSentencesPerTheme": 1,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:dismissal_1m",
      "requested_theme_count:4",
      "effective_content_length:300",
      "extra_theme_count:1"
    ]
  },
  "compiledRequestContextThemeRecommendationPlan": {
    "desiredThemeCount": 4,
    "themes": []
  },
  "themeRecommendationPlan": {
    "desiredThemeCount": 4,
    "themes": [
      "anti_bullying",
      "traffic_safety",
      "fire_emergency_safety",
      "home_safety"
    ]
  },
  "managedRequestGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "dismissal_1m",
    "requestedThemeCount": 4,
    "defaultThemeCount": 3,
    "extraThemeCount": 1,
    "defaultContentLength": 200,
    "providedContentLength": 200,
    "derivedMinimumContentLength": 300,
    "effectiveContentLength": 300,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 64,
    "displayMode": "compact_sequence",
    "minSentencesPerTheme": 1,
    "maxSentencesPerTheme": 1,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:dismissal_1m",
      "requested_theme_count:4",
      "effective_content_length:300",
      "extra_theme_count:1"
    ]
  },
  "llmHandoffThemeExecutionRule": "正文必须显式覆盖4个独立主题，采用短句顺序提醒，每个主题约1句，每个主题约64字；不得只展开主主题或把其他主题压成一句泛化提醒",
  "packAuthoringPromptBusinessPromptAsset": {
    "assetId": "school_safety_business_prompt_dismissal_1m_v1",
    "assetPath": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json",
    "packKind": "dismissal_1m",
    "sourceOfTruth": "task_267",
    "sourceDocument": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-业务原Prompt融合生产版-v3-task_267-Codex.md",
    "dynamicFields": [
      "[datetime]",
      "[prv]",
      "[city]",
      "[grade]",
      "[scene]",
      "[appellation]",
      "[tagCount]",
      "[contentLength]"
    ],
    "slotValues": {
      "datetime": "2026-04-14，当前时点",
      "prv": "",
      "city": "",
      "grade": "二年级",
      "scene": "默认安全提醒",
      "appellation": "各位家长",
      "tagCount": 4,
      "contentLength": 300
    },
    "promptText": "你是一位学校班主任，请给二年级学生生成一条可直接口头宣讲的1分钟重点安全提醒。\n\n今日是2026-04-14，当前时点，提醒地区为，适用场景严格限定为默认安全提醒。\n正文全程统一使用“各位家长”作为称呼。\n\n生成硬要求：\n1. 第一行必须用{}包住主题，主题不超过15个字，贴合当日放学或离校场景。\n2. 第二行开始写正文，正文总字数严格控制在300字以内。\n3. 正文必须自然覆盖4个左右的独立安全主题，不得合并成单主题长句；1分钟版本最多不超过3个主题。\n4. 每个主题都要落到学生当下就能执行的具体动作，或绝对不能触碰的明确行为边界，不得讲空泛道理。\n5. 内容只能适用于二年级学生，不得混入其他年龄段内容。\n6. 语言必须像班主任放学前的口头提醒，短、直接、自然，不用通知、公文、口号或播报稿口吻。\n7. 结尾必须用1句话做整体安全收束，贴合离校回家场景。\n\n严格禁止：\n1. 不得出现具体新闻、具体事故、具体案例细节。\n2. 不得出现字数统计、备注、解释或额外说明。\n3. 不得堆砌地名，属地风险要自然融入内容。\n4. 不得出现不适合学生的违规内容。",
    "promptLines": [
      "你是一位学校班主任，请给二年级学生生成一条可直接口头宣讲的1分钟重点安全提醒。",
      "",
      "今日是2026-04-14，当前时点，提醒地区为，适用场景严格限定为默认安全提醒。",
      "正文全程统一使用“各位家长”作为称呼。",
      "",
      "生成硬要求：",
      "1. 第一行必须用{}包住主题，主题不超过15个字，贴合当日放学或离校场景。",
      "2. 第二行开始写正文，正文总字数严格控制在300字以内。",
      "3. 正文必须自然覆盖4个左右的独立安全主题，不得合并成单主题长句；1分钟版本最多不超过3个主题。",
      "4. 每个主题都要落到学生当下就能执行的具体动作，或绝对不能触碰的明确行为边界，不得讲空泛道理。",
      "5. 内容只能适用于二年级学生，不得混入其他年龄段内容。",
      "6. 语言必须像班主任放学前的口头提醒，短、直接、自然，不用通知、公文、口号或播报稿口吻。",
      "7. 结尾必须用1句话做整体安全收束，贴合离校回家场景。",
      "",
      "严格禁止：",
      "1. 不得出现具体新闻、具体事故、具体案例细节。",
      "2. 不得出现字数统计、备注、解释或额外说明。",
      "3. 不得堆砌地名，属地风险要自然融入内容。",
      "4. 不得出现不适合学生的违规内容。"
    ]
  }
}
```

#### tr.first_draft 实际正文
```text

```

#### draft-check / delivery
```json
{
  "draftCheck": {
    "status": "fail",
    "issueCount": 7,
    "issueTypes": [
      "missing_required_point",
      "immutable_segment_changed",
      "age_behavior_boundary_missing",
      "help_channel_missing",
      "audience_language_too_abstract",
      "theme_ladder_missing"
    ],
    "repairInstruction": {
      "schemaVersion": "school_safety_repair_instruction_contract_v0",
      "request_meta": {
        "requestId": "task269_d_001",
        "sessionId": "ssn_mnyy7hlp_1zr9_0007",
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
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.not_acceptable",
              "pointKey": "anti_bullying.not_acceptable",
              "instruction": "必须覆盖欺凌行为不可接受；小学低段优先写成不打人、不推人、不骂人、不起外号，也不围观起哄这类直接边界句。",
              "severity": "high"
            }
          ],
          "mustKeep": [
            "anti_bullying.not_acceptable",
            "anti_bullying.seek_trusted_help"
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
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.seek_trusted_help",
              "pointKey": "anti_bullying.seek_trusted_help",
              "instruction": "必须覆盖遇到欺凌或发现欺凌时先离开，再及时告诉老师、家长或其他可信成年人求助。",
              "severity": "high"
            }
          ],
          "mustKeep": [
            "anti_bullying.not_acceptable",
            "anti_bullying.seek_trusted_help"
          ],
          "mustNotDo": [
            "不得新增未绑定事实",
            "不得改写时间结论",
            "不得改写规则结论"
          ]
        },
        {
          "actionId": "ra_0003",
          "issueId": "issue_0003",
          "operation": "restore_immutable_segment",
          "targetPath": "submitted_draft.body",
          "instruction": "恢复被篡改的锁定片段原文。",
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
        },
        {
          "actionId": "ra_0004",
          "issueId": "issue_0004",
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
        },
        {
          "actionId": "ra_0005",
          "issueId": "issue_0005",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补上明确求助渠道，优先写清第一求助人和至少一个家庭侧求助对象。",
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
        },
        {
          "actionId": "ra_0006",
          "issueId": "issue_0006",
          "operation": "rewrite_for_age_fit",
          "targetPath": "submitted_draft.body",
          "instruction": "把过于抽象、书面化的句子改成更短、更直接、更适合当前学段理解的口令式表达。",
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
        },
        {
          "actionId": "ra_0007",
          "issueId": "issue_0007",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补出当前主题应有的表达递进，先写主风险，再写边界动作，最后落到求助或协同动作。",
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
    "firstDraftNonEmpty": false,
    "structureEstablished": true,
    "requiredPointsHit": false,
    "teacherGroupStyle": true,
    "lengthStatus": "below_target_range",
    "totalCount": 0,
    "watchItems": [
      "length_below_target_range"
    ]
  }
}
```

### T269_E_6_500_expand_6themes
- 描述：6/500 -> 应增加到 6 主题 / 至少 600 字
- 推荐主题：anti_bullying
- packKind / 预期：weekly_5m / weekly_5m
- 计划主题数 / 预期：6 / 6
- 计划长度 / 预期下限：600 / 600
- handoff 体量：30486 (large)
- PMA 是否与编译结果一致：是
- TR 是否按计划执行：否
- first_draft 路由状态：not_configured
- first_draft 请求体：7963 (small) / retry=no
- repair 路由状态：not_configured
- repair 请求体：5534 (small) / retry=no
- 最早失败层：LLM 成稿
- 归因：TR 已收到计划，但模型没有产出可审计正文，失败先发生在 LLM 成稿层
- 最终分桶：暂不可交付

#### 检查点
```json
{
  "compiledRequestArtifactsGenerationPlanPolicy": {
    "defaultThemeCountByPackKind": {
      "dismissal_1m": 3,
      "weekly_5m": 5,
      "holiday_30m": 7
    },
    "defaultContentLengthByPackKind": {
      "dismissal_1m": 200,
      "weekly_5m": 500,
      "holiday_30m": 1000
    },
    "contentLengthStepPerExtraTheme": 100,
    "displayModeByPackKind": {
      "dismissal_1m": "compact_sequence",
      "weekly_5m": "ordered_blocks",
      "holiday_30m": "module_sections"
    },
    "perThemeSentenceRangeByPackKind": {
      "dismissal_1m": [
        1,
        1
      ],
      "weekly_5m": [
        1,
        2
      ],
      "holiday_30m": [
        2,
        4
      ]
    },
    "endingSummarySentenceCountByPackKind": {
      "dismissal_1m": 1,
      "weekly_5m": 1,
      "holiday_30m": 1
    }
  },
  "compiledRequestContextGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "weekly_5m",
    "requestedThemeCount": 6,
    "defaultThemeCount": 5,
    "extraThemeCount": 1,
    "defaultContentLength": 500,
    "providedContentLength": 500,
    "derivedMinimumContentLength": 600,
    "effectiveContentLength": 600,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 92,
    "displayMode": "ordered_blocks",
    "minSentencesPerTheme": 1,
    "maxSentencesPerTheme": 2,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:weekly_5m",
      "requested_theme_count:6",
      "effective_content_length:600",
      "extra_theme_count:1"
    ]
  },
  "compiledRequestContextThemeRecommendationPlan": {
    "desiredThemeCount": 6,
    "themes": []
  },
  "themeRecommendationPlan": {
    "desiredThemeCount": 6,
    "themes": [
      "anti_bullying",
      "home_safety",
      "holiday_travel_safety",
      "traffic_safety",
      "fire_emergency_safety",
      "food_safety"
    ]
  },
  "managedRequestGenerationPlan": {
    "schemaVersion": "school_safety_generation_plan_v1",
    "packKind": "weekly_5m",
    "requestedThemeCount": 6,
    "defaultThemeCount": 5,
    "extraThemeCount": 1,
    "defaultContentLength": 500,
    "providedContentLength": 500,
    "derivedMinimumContentLength": 600,
    "effectiveContentLength": 600,
    "contentLengthStepPerExtraTheme": 100,
    "perThemeContentLength": 92,
    "displayMode": "ordered_blocks",
    "minSentencesPerTheme": 1,
    "maxSentencesPerTheme": 2,
    "endingSummarySentenceCount": 1,
    "evidenceTerms": [
      "pack_kind:weekly_5m",
      "requested_theme_count:6",
      "effective_content_length:600",
      "extra_theme_count:1"
    ]
  },
  "llmHandoffThemeExecutionRule": "正文必须显式覆盖6个独立主题，采用按主题顺序展开，每个主题约1-2句，每个主题约92字；不得只展开主主题或把其他主题压成一句泛化提醒",
  "packAuthoringPromptBusinessPromptAsset": {
    "assetId": "school_safety_business_prompt_weekly_5m_v1",
    "assetPath": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json",
    "packKind": "weekly_5m",
    "sourceOfTruth": "task_267",
    "sourceDocument": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-业务原Prompt融合生产版-v3-task_267-Codex.md",
    "dynamicFields": [
      "[datetime]",
      "[prv]",
      "[city]",
      "[grade]",
      "[scene]",
      "[appellation]",
      "[tagCount]",
      "[contentLength]"
    ],
    "slotValues": {
      "datetime": "2026-04-14，每周重点 / 周末前",
      "prv": "",
      "city": "",
      "grade": "二年级",
      "scene": "周度重点提醒",
      "appellation": "各位家长",
      "tagCount": 6,
      "contentLength": 600
    },
    "promptText": "你是一位学校班主任，请给二年级学生生成一条可直接在班会课口头宣讲的5分钟每周重点安全提醒。\n\n今日是2026-04-14，每周重点 / 周末前，提醒地区为，适用场景严格限定为周度重点提醒。\n正文全程统一使用“各位家长”作为称呼。\n\n生成硬要求：\n1. 第一行必须用{}包住主题，主题不超过15个字，贴合周度或周末前场景。\n2. 第二行开始写正文，正文总字数严格控制在600字左右，上下浮动不超过10%。\n3. 正文必须自然覆盖6个左右的独立安全主题，不得只围绕单一主题反复展开；5分钟版本最多不超过5个主题。\n4. 每个主题都要明确写出“风险边界 + 正确做法”，让学生知道风险在哪、应该怎么做。\n5. 内容必须体现“本周在校要注意什么、接下来几天或周末要注意什么、学生具体该怎么做”的结构逻辑。\n6. 内容只能适用于二年级学生，不得混入其他年龄段内容。\n7. 语言必须像班主任做一段自然、完整的重点提醒，不用周报、栏目稿、正式通知或公文口吻。\n8. 结尾必须用1句话做整体安全收束，允许带出家校承接提醒。\n\n严格禁止：\n1. 不得出现具体新闻、具体事故、具体案例细节。\n2. 不得出现字数统计、备注、解释或额外说明。\n3. 不得堆砌地名，属地风险要自然融入内容。\n4. 不得出现不适合学生的违规内容。",
    "promptLines": [
      "你是一位学校班主任，请给二年级学生生成一条可直接在班会课口头宣讲的5分钟每周重点安全提醒。",
      "",
      "今日是2026-04-14，每周重点 / 周末前，提醒地区为，适用场景严格限定为周度重点提醒。",
      "正文全程统一使用“各位家长”作为称呼。",
      "",
      "生成硬要求：",
      "1. 第一行必须用{}包住主题，主题不超过15个字，贴合周度或周末前场景。",
      "2. 第二行开始写正文，正文总字数严格控制在600字左右，上下浮动不超过10%。",
      "3. 正文必须自然覆盖6个左右的独立安全主题，不得只围绕单一主题反复展开；5分钟版本最多不超过5个主题。",
      "4. 每个主题都要明确写出“风险边界 + 正确做法”，让学生知道风险在哪、应该怎么做。",
      "5. 内容必须体现“本周在校要注意什么、接下来几天或周末要注意什么、学生具体该怎么做”的结构逻辑。",
      "6. 内容只能适用于二年级学生，不得混入其他年龄段内容。",
      "7. 语言必须像班主任做一段自然、完整的重点提醒，不用周报、栏目稿、正式通知或公文口吻。",
      "8. 结尾必须用1句话做整体安全收束，允许带出家校承接提醒。",
      "",
      "严格禁止：",
      "1. 不得出现具体新闻、具体事故、具体案例细节。",
      "2. 不得出现字数统计、备注、解释或额外说明。",
      "3. 不得堆砌地名，属地风险要自然融入内容。",
      "4. 不得出现不适合学生的违规内容。"
    ]
  }
}
```

#### tr.first_draft 实际正文
```text

```

#### draft-check / delivery
```json
{
  "draftCheck": {
    "status": "fail",
    "issueCount": 15,
    "issueTypes": [
      "missing_required_point",
      "immutable_segment_changed",
      "pack_structure_missing",
      "age_behavior_boundary_missing",
      "help_channel_missing",
      "audience_language_too_abstract",
      "home_school_coordination_missing",
      "theme_ladder_missing"
    ],
    "repairInstruction": {
      "schemaVersion": "school_safety_repair_instruction_contract_v0",
      "request_meta": {
        "requestId": "task269_e_001",
        "sessionId": "ssn_mnyy7hlv_1zr9_0009",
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
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.not_acceptable",
              "pointKey": "anti_bullying.not_acceptable",
              "instruction": "必须覆盖欺凌行为不可接受；小学低段优先写成不打人、不推人、不骂人、不起外号，也不围观起哄这类直接边界句。",
              "severity": "high"
            }
          ],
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
        },
        {
          "actionId": "ra_0002",
          "issueId": "issue_0002",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.seek_trusted_help",
              "pointKey": "anti_bullying.seek_trusted_help",
              "instruction": "必须覆盖遇到欺凌或发现欺凌时先离开，再及时告诉老师、家长或其他可信成年人求助。",
              "severity": "high"
            }
          ],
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
        },
        {
          "actionId": "ra_0003",
          "issueId": "issue_0003",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "anti_bullying.no_forwarding_humiliation",
              "pointKey": "anti_bullying.no_forwarding_humiliation",
              "instruction": "必须覆盖不得传播、转发、围观扩散带有羞辱性或伤害性的内容。",
              "severity": "medium"
            }
          ],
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
        },
        {
          "actionId": "ra_0004",
          "issueId": "issue_0004",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "shared.school_family_coordination",
              "pointKey": "shared.school_family_coordination",
              "instruction": "安全教育应体现学校教育与家庭教育结合。"
            }
          ],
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
        },
        {
          "actionId": "ra_0005",
          "issueId": "issue_0005",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "pack.1530.5m.weekly_recap",
              "pointKey": "pack.1530.5m.weekly_recap",
              "instruction": "5分钟周度提醒必须包含本周安全关注点复盘。"
            }
          ],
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
        },
        {
          "actionId": "ra_0006",
          "issueId": "issue_0006",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "把缺失的必含要点补回草稿，并保持其他锁定边界不变。",
          "approvedMaterials": [
            {
              "pointId": "pack.1530.5m.next_window_preview",
              "pointKey": "pack.1530.5m.next_window_preview",
              "instruction": "5分钟周度提醒必须包含下周或周末风险前瞻。"
            }
          ],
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
        },
        {
          "actionId": "ra_0007",
          "issueId": "issue_0007",
          "operation": "restore_immutable_segment",
          "targetPath": "submitted_draft.body",
          "instruction": "恢复被篡改的锁定片段原文。",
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
        },
        {
          "actionId": "ra_0008",
          "issueId": "issue_0008",
          "operation": "restore_immutable_segment",
          "targetPath": "submitted_draft.body",
          "instruction": "恢复被篡改的锁定片段原文。",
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
        },
        {
          "actionId": "ra_0009",
          "issueId": "issue_0009",
          "operation": "restore_immutable_segment",
          "targetPath": "submitted_draft.body",
          "instruction": "恢复被篡改的锁定片段原文。",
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
        },
        {
          "actionId": "ra_0010",
          "issueId": "issue_0010",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "先补齐本周回看与接下来几天提醒，再压缩非锁定内容，保证 5 分钟结构同时成立。",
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
        },
        {
          "actionId": "ra_0011",
          "issueId": "issue_0011",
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
        },
        {
          "actionId": "ra_0012",
          "issueId": "issue_0012",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补上明确求助渠道，优先写清第一求助人和至少一个家庭侧求助对象。",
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
        },
        {
          "actionId": "ra_0013",
          "issueId": "issue_0013",
          "operation": "rewrite_for_age_fit",
          "targetPath": "submitted_draft.body",
          "instruction": "把过于抽象、书面化的句子改成更短、更直接、更适合当前学段理解的口令式表达。",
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
        },
        {
          "actionId": "ra_0014",
          "issueId": "issue_0014",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补上家校协同闭环，明确需要孩子转告家长或家长共同提醒、配合看护。",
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
        },
        {
          "actionId": "ra_0015",
          "issueId": "issue_0015",
          "operation": "append_required_point",
          "targetPath": "submitted_draft.body",
          "instruction": "补出当前主题应有的表达递进，先写主风险，再写边界动作，最后落到求助或协同动作。",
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
    "firstDraftNonEmpty": false,
    "structureEstablished": false,
    "requiredPointsHit": false,
    "teacherGroupStyle": true,
    "lengthStatus": "below_target_range",
    "totalCount": 0,
    "watchItems": [
      "length_below_target_range"
    ]
  }
}
```

