# School Safety TR 同代标题合同与 full_validation 真实复验 v1

# TR 同代标题合同与 full_validation 真实复验

## 项目级结论
- 本轮验证的是：真实运行时是否已经使用同代标题合同，以及 full_validation 是否能在真实链路里把样本修到可交付或给出明确失败原因。
- 服务重启：started_fresh_for_validation；健康检查：ok
- T291_A/T291_B 不再被标题强锁定拦截：是
- T291_A/T291_B 受控交付数量：0/2
- 项目结论：T291_A/T291_B 不再被 title immutable 拦截：是；T291_A/T291_B 进入受控交付：0/2；full_validation 完整闭环可见样本：6/7。

## 样本明细
### T291_A
- 描述：dismissal_1m / 杭州 / 二年级 / 3主题
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- deliveryMode：`full_validation`
- finalStatus：`repair_loop_detected`
- finalSource：`repair_round_2`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`repair_loop_detected`
- strictImmutableKinds：`[]`
- titlePolicy：`{"mode":"dynamic_validation","allowRewrite":true,"summary":"dismissal_1m 的交通提醒标题按动态标题规则校验，不按旧标题原文锁定。","issueType":"dismissal_title_format_missing"}`
- dynamicTitleSpec：`{"keywordsAny":["提醒","安全"],"maxLength":14,"summary":"标题要短、清楚，能看出安全提醒属性。","examples":["交通安全提醒","放学路上安全提醒","放学前安全提醒"]}`
- finalIssueTypes：`["dismissal_action_boundary_missing","dismissal_body_empty","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_theme_count_missing","dismissal_title_format_missing","missing_required_point","traffic_action_missing"]`
```json
{
  "runtimeContractSnapshot": {
    "draftCheckContract": {
      "packKind": "dismissal_1m",
      "scenario": "traffic_safety",
      "contractSource": {
        "profilePath": "packs/school-safety/profiles/school-safety-pack-profile-v1.json",
        "contractPath": "trAuthoringPrompt.draftCheckContracts.dismissal_1m.scenarios.traffic_safety"
      },
      "strictImmutableKinds": [],
      "exactRequired": [],
      "semanticRequired": [
        {
          "pointId": "traffic_safety.road_crossing_boundary",
          "summary": "要让家长和孩子直接感知到过街或路口边界，不要求逐字复现旧短语。",
          "keywordGroups": [
            [
              "斑马线",
              "过马路",
              "过街",
              "路口",
              "校门口"
            ],
            [
              "不横穿",
              "不抢行",
              "先看清",
              "先停一停",
              "慢一点",
              "让一让"
            ]
          ]
        },
        {
          "pointId": "traffic_safety.pickup_route_order",
          "summary": "要让家长接送或放学路线秩序可被感知，不要求逐字复现旧短语。",
          "keywordGroups": [
            [
              "家长",
              "接送",
              "接应"
            ],
            [
              "约定地点",
              "约定路线",
              "按约定",
              "校门口",
              "慢一点",
              "让一让",
              "跟紧"
            ]
          ]
        }
      ],
      "actionBoundaryRequired": [
        {
          "issueType": "traffic_action_missing",
          "summary": "交通 1 分钟提醒要把过街或接送动作写成可执行边界。",
          "keywordGroups": [
            [
              "斑马线",
              "过马路",
              "过街",
              "路口",
              "校门口",
              "接送",
              "约定地点",
              "约定路线"
            ],
            [
              "不横穿",
              "不抢行",
              "先看清",
              "先停一停",
              "慢一点",
              "让一让",
              "按约定",
              "跟紧"
            ]
          ]
        }
      ],
      "forbidden": [
        "不要把普通业务提醒写成必须逐字复现旧短语。",
        "不要为了补点把一条自然短提醒改写成整段制度通知。"
      ],
      "optional": [
        "可补一句轻量时间锚点，但不能盖过过街或接送动作。",
        "可补一句家长承接，但不要把正文拖成长通知。"
      ],
      "validationMatrix": {
        "titleFormat": {
          "issueType": "dismissal_title_format_missing",
          "severity": "P2",
          "summary": "1分钟提醒标题应短、清楚，并能看出安全提醒属性。",
          "keywordsAny": [
            "提醒",
            "安全"
          ]
        },
        "themeCount": {
          "issueType": "dismissal_theme_count_missing",
          "severity": "P2",
          "summary": "1分钟多主题计划需要在正文中显化足够主题，不能只剩单一主题。",
          "minVisibleThemesFromPlan": true,
          "themeKeywords": {
            "traffic_safety": [
              "交通",
              "过街",
              "过马路",
              "路口",
              "接送",
              "校门口"
            ],
            "anti_bullying": [
              "欺凌",
              "围观",
              "起哄",
              "推搡",
              "骂人",
              "告诉老师"
            ],
            "anti_drowning": [
              "涉水",
              "水边",
              "河塘",
              "水坑",
              "下水",
              "呼救"
            ],
            "fire_emergency_safety": [
              "消防",
              "火",
              "烟味",
              "疏散",
              "楼梯",
              "不折返"
            ],
            "extreme_weather_general_safety": [
              "天气",
              "预警",
              "雷雨",
              "暴雨",
              "大风",
              "积水"
            ],
            "food_safety": [
              "食品",
              "饮食",
              "变质",
              "入口",
              "陌生食物"
            ],
            "home_safety": [
              "在家",
              "家里",
              "阳台",
              "窗边",
              "插座",
              "陌生人"
            ]
          }
        },
        "localityVisibility": {
          "issueType": "dismissal_locality_visibility_missing",
          "severity": "P3",
          "summary": "有属地 guidance 时，1分钟提醒应有可感知的地区场景表达。",
          "requiredWhenContextPath": "context_brief.region.localityGuidanceSummary",
          "keywordsAny": [
            "校门口",
            "路口",
            "放学路上",
            "接送",
            "临水",
            "人多处",
            "水边"
          ]
        },
        "weatherRole": {
          "issueType": "dismissal_weather_role_missing",
          "severity": "P3",
          "summary": "天气作为正文角色时，应按已编译天气角色表达，不得无提示改写成其他主题。",
          "requiredWhenContextPath": "context_brief.dynamicFacts.weatherRoleSummary",
          "keywordsAny": [
            "天气",
            "预警",
            "雷雨",
            "暴雨",
            "大风",
            "高温",
            "积水",
            "接送"
          ]
        },
        "parentGroupTone": {
          "issueType": "dismissal_parent_group_tone_missing",
          "severity": "P2",
          "summary": "1分钟提醒要像老师发家长群，不应写成正式通知。",
          "keywordsAny": [
            "家长",
            "请",
            "提醒",
            "接送",
            "回家后"
          ],
          "forbiddenPhrases": [
            "现通知如下",
            "请严格执行",
            "落实到位",
            "台账",
            "专项整治"
          ]
        },
        "gradeFit": {
          "issueType": "dismissal_grade_fit_missing",
          "severity": "P2",
          "summary": "低年级 1分钟提醒要使用短句和具体动作，不能只写抽象原则。",
          "keywordsAny": [
            "先",
            "不",
            "别",
            "慢一点",
            "看清",
            "告诉",
            "家长"
          ]
        },
        "actionBoundary": {
          "issueType": "dismissal_action_boundary_missing",
          "severity": "P1",
          "summary": "1分钟提醒必须写出至少一个可执行动作边界。",
          "keywordGroups": [
            [
              "不",
              "别",
              "先",
              "慢一点",
              "看清",
              "告诉",
              "按约定"
            ]
          ]
        },
        "lengthBudget": {
          "issueType": "dismissal_length_budget_exceeded",
          "severity": "P2",
          "summary": "1分钟提醒不能超出当前短提醒长度预算。",
          "useLengthPolicy": true
        },
        "forbidden": {
          "issueType": "dismissal_forbidden_pattern_detected",
          "severity": "P1",
          "summary": "1分钟提醒出现禁止表达。",
          "forbiddenPhrases": [
            "版本一",
            "版本二",
            "方案一",
            "方案二",
            "以下是",
            "作为AI"
          ]
        },
        "strictImmutable": {
          "issueType": "dismissal_strict_immutable_changed",
          "severity": "P1",
          "summary": "真正强合规片段不得被改写；标题不属于强合规 immutable。"
        }
      },
      "titlePolicy": {
        "mode": "dynamic_validation",
        "allowRewrite": true,
        "summary": "dismissal_1m 的交通提醒标题按动态标题规则校验，不按旧标题原文锁定。",
        "issueType": "dismissal_title_format_missing"
      },
      "dynamicTitleSpec": {
        "keywordsAny": [
          "提醒",
          "安全"
        ],
        "maxLength": 14,
        "summary": "标题要短、清楚，能看出安全提醒属性。",
        "examples": [
          "交通安全提醒",
          "放学路上安全提醒",
          "放学前安全提醒"
        ]
      }
    },
    "strictImmutableKinds": [],
    "immutableSegments": [],
    "titlePolicy": {
      "mode": "dynamic_validation",
      "allowRewrite": true,
      "summary": "dismissal_1m 的交通提醒标题按动态标题规则校验，不按旧标题原文锁定。",
      "issueType": "dismissal_title_format_missing"
    },
    "dynamicTitleSpec": {
      "keywordsAny": [
        "提醒",
        "安全"
      ],
      "maxLength": 14,
      "summary": "标题要短、清楚，能看出安全提醒属性。",
      "examples": [
        "交通安全提醒",
        "放学路上安全提醒",
        "放学前安全提醒"
      ]
    }
  },
  "repairChecks": [
    {
      "round": 1,
      "status": "fail",
      "issueTypes": [
        "dismissal_action_boundary_missing",
        "dismissal_body_empty",
        "dismissal_grade_fit_missing",
        "dismissal_locality_visibility_missing",
        "dismissal_parent_group_tone_missing",
        "dismissal_theme_count_missing",
        "dismissal_title_format_missing",
        "missing_required_point",
        "traffic_action_missing"
      ],
      "issueCount": 10,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": false,
        "deltaLength": 115,
        "previousSignatureLength": 151,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "status": "fail",
      "issueTypes": [
        "dismissal_action_boundary_missing",
        "dismissal_body_empty",
        "dismissal_grade_fit_missing",
        "dismissal_locality_visibility_missing",
        "dismissal_parent_group_tone_missing",
        "dismissal_theme_count_missing",
        "dismissal_title_format_missing",
        "missing_required_point",
        "traffic_action_missing"
      ],
      "issueCount": 10,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "issueEvolution": [
    {
      "round": 0,
      "source": "first_draft",
      "status": "fail",
      "issueTypes": [
        "dismissal_theme_count_missing"
      ],
      "issueCount": 1
    },
    {
      "round": 1,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "dismissal_action_boundary_missing",
        "dismissal_body_empty",
        "dismissal_grade_fit_missing",
        "dismissal_locality_visibility_missing",
        "dismissal_parent_group_tone_missing",
        "dismissal_theme_count_missing",
        "dismissal_title_format_missing",
        "missing_required_point",
        "traffic_action_missing"
      ],
      "issueCount": 10,
      "draftDelta": {
        "sameSignature": false,
        "deltaLength": 115,
        "previousSignatureLength": 151,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "dismissal_action_boundary_missing",
        "dismissal_body_empty",
        "dismissal_grade_fit_missing",
        "dismissal_locality_visibility_missing",
        "dismissal_parent_group_tone_missing",
        "dismissal_theme_count_missing",
        "dismissal_title_format_missing",
        "missing_required_point",
        "traffic_action_missing"
      ],
      "issueCount": 10,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "firstDraft": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": null,
    "providerErrorCategory": null,
    "providerErrorCode": null,
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "httpStatus": 200,
    "contentLength": 124,
    "nonEmptyContent": true,
    "frontendTotalElapsedMs": 3521,
    "providerElapsedMs": 3520,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 6500,
      "maxTokens": 220,
      "responseFormat": "text",
      "modelRoutingRole": "tr_realtime_model",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model",
    "stageSummaries": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": true,
        "failureClass": null,
        "mappedFailureClass": null,
        "rawFailureClass": null,
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 3520,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 124,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "choices",
            "created",
            "id",
            "model",
            "object",
            "usage"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 1,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "string",
          "responseStatus": null,
          "incompleteReason": null,
          "rawStatus": null,
          "rawMsg": null,
          "rawBodyKeys": [],
          "providerErrorCode": null,
          "providerErrorCategory": null,
          "responsePattern": "chat_completions"
        },
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": "full_draft"
      }
    ]
  },
  "repair": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": "provider_request_error",
    "providerErrorCategory": null,
    "providerErrorCode": null,
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "httpStatus": 401,
    "contentLength": 0,
    "nonEmptyContent": false,
    "frontendTotalElapsedMs": 89,
    "providerElapsedMs": 88,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 4500,
      "maxTokens": 520,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null,
    "stageSummaries": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 88,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": true,
        "failureClass": null,
        "mappedFailureClass": null,
        "rawFailureClass": null,
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 3520,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 124,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "choices",
            "created",
            "id",
            "model",
            "object",
            "usage"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 1,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "string",
          "responseStatus": null,
          "incompleteReason": null,
          "rawStatus": null,
          "rawMsg": null,
          "rawBodyKeys": [],
          "providerErrorCode": null,
          "providerErrorCategory": null,
          "responsePattern": "chat_completions"
        },
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": "full_draft"
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 88,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repairRounds": [
      {
        "round": 1,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 46,
          "providerElapsedMs": 44,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 4500,
            "maxTokens": 520,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 44,
              "timeoutMs": 4500,
              "maxTokens": 520,
              "promptPayloadSizeLevel": "tiny",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      },
      {
        "round": 2,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 89,
          "providerElapsedMs": 88,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 4500,
            "maxTokens": 520,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 88,
              "timeoutMs": 4500,
              "maxTokens": 520,
              "promptPayloadSizeLevel": "tiny",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      }
    ]
  }
}
```
```text

```

### T291_B
- 描述：dismissal_1m / 杭州 / 二年级 / 4主题
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- deliveryMode：`full_validation`
- finalStatus：`repair_loop_detected`
- finalSource：`repair_round_2`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`repair_loop_detected`
- strictImmutableKinds：`[]`
- titlePolicy：`{"mode":"dynamic_validation","allowRewrite":true,"summary":"dismissal_1m 的交通提醒标题按动态标题规则校验，不按旧标题原文锁定。","issueType":"dismissal_title_format_missing"}`
- dynamicTitleSpec：`{"keywordsAny":["提醒","安全"],"maxLength":14,"summary":"标题要短、清楚，能看出安全提醒属性。","examples":["交通安全提醒","放学路上安全提醒","放学前安全提醒"]}`
- finalIssueTypes：`["dismissal_action_boundary_missing","dismissal_body_empty","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_theme_count_missing","dismissal_title_format_missing","missing_required_point","traffic_action_missing"]`
```json
{
  "runtimeContractSnapshot": {
    "draftCheckContract": {
      "packKind": "dismissal_1m",
      "scenario": "traffic_safety",
      "contractSource": {
        "profilePath": "packs/school-safety/profiles/school-safety-pack-profile-v1.json",
        "contractPath": "trAuthoringPrompt.draftCheckContracts.dismissal_1m.scenarios.traffic_safety"
      },
      "strictImmutableKinds": [],
      "exactRequired": [],
      "semanticRequired": [
        {
          "pointId": "traffic_safety.road_crossing_boundary",
          "summary": "要让家长和孩子直接感知到过街或路口边界，不要求逐字复现旧短语。",
          "keywordGroups": [
            [
              "斑马线",
              "过马路",
              "过街",
              "路口",
              "校门口"
            ],
            [
              "不横穿",
              "不抢行",
              "先看清",
              "先停一停",
              "慢一点",
              "让一让"
            ]
          ]
        },
        {
          "pointId": "traffic_safety.pickup_route_order",
          "summary": "要让家长接送或放学路线秩序可被感知，不要求逐字复现旧短语。",
          "keywordGroups": [
            [
              "家长",
              "接送",
              "接应"
            ],
            [
              "约定地点",
              "约定路线",
              "按约定",
              "校门口",
              "慢一点",
              "让一让",
              "跟紧"
            ]
          ]
        }
      ],
      "actionBoundaryRequired": [
        {
          "issueType": "traffic_action_missing",
          "summary": "交通 1 分钟提醒要把过街或接送动作写成可执行边界。",
          "keywordGroups": [
            [
              "斑马线",
              "过马路",
              "过街",
              "路口",
              "校门口",
              "接送",
              "约定地点",
              "约定路线"
            ],
            [
              "不横穿",
              "不抢行",
              "先看清",
              "先停一停",
              "慢一点",
              "让一让",
              "按约定",
              "跟紧"
            ]
          ]
        }
      ],
      "forbidden": [
        "不要把普通业务提醒写成必须逐字复现旧短语。",
        "不要为了补点把一条自然短提醒改写成整段制度通知。"
      ],
      "optional": [
        "可补一句轻量时间锚点，但不能盖过过街或接送动作。",
        "可补一句家长承接，但不要把正文拖成长通知。"
      ],
      "validationMatrix": {
        "titleFormat": {
          "issueType": "dismissal_title_format_missing",
          "severity": "P2",
          "summary": "1分钟提醒标题应短、清楚，并能看出安全提醒属性。",
          "keywordsAny": [
            "提醒",
            "安全"
          ]
        },
        "themeCount": {
          "issueType": "dismissal_theme_count_missing",
          "severity": "P2",
          "summary": "1分钟多主题计划需要在正文中显化足够主题，不能只剩单一主题。",
          "minVisibleThemesFromPlan": true,
          "themeKeywords": {
            "traffic_safety": [
              "交通",
              "过街",
              "过马路",
              "路口",
              "接送",
              "校门口"
            ],
            "anti_bullying": [
              "欺凌",
              "围观",
              "起哄",
              "推搡",
              "骂人",
              "告诉老师"
            ],
            "anti_drowning": [
              "涉水",
              "水边",
              "河塘",
              "水坑",
              "下水",
              "呼救"
            ],
            "fire_emergency_safety": [
              "消防",
              "火",
              "烟味",
              "疏散",
              "楼梯",
              "不折返"
            ],
            "extreme_weather_general_safety": [
              "天气",
              "预警",
              "雷雨",
              "暴雨",
              "大风",
              "积水"
            ],
            "food_safety": [
              "食品",
              "饮食",
              "变质",
              "入口",
              "陌生食物"
            ],
            "home_safety": [
              "在家",
              "家里",
              "阳台",
              "窗边",
              "插座",
              "陌生人"
            ]
          }
        },
        "localityVisibility": {
          "issueType": "dismissal_locality_visibility_missing",
          "severity": "P3",
          "summary": "有属地 guidance 时，1分钟提醒应有可感知的地区场景表达。",
          "requiredWhenContextPath": "context_brief.region.localityGuidanceSummary",
          "keywordsAny": [
            "校门口",
            "路口",
            "放学路上",
            "接送",
            "临水",
            "人多处",
            "水边"
          ]
        },
        "weatherRole": {
          "issueType": "dismissal_weather_role_missing",
          "severity": "P3",
          "summary": "天气作为正文角色时，应按已编译天气角色表达，不得无提示改写成其他主题。",
          "requiredWhenContextPath": "context_brief.dynamicFacts.weatherRoleSummary",
          "keywordsAny": [
            "天气",
            "预警",
            "雷雨",
            "暴雨",
            "大风",
            "高温",
            "积水",
            "接送"
          ]
        },
        "parentGroupTone": {
          "issueType": "dismissal_parent_group_tone_missing",
          "severity": "P2",
          "summary": "1分钟提醒要像老师发家长群，不应写成正式通知。",
          "keywordsAny": [
            "家长",
            "请",
            "提醒",
            "接送",
            "回家后"
          ],
          "forbiddenPhrases": [
            "现通知如下",
            "请严格执行",
            "落实到位",
            "台账",
            "专项整治"
          ]
        },
        "gradeFit": {
          "issueType": "dismissal_grade_fit_missing",
          "severity": "P2",
          "summary": "低年级 1分钟提醒要使用短句和具体动作，不能只写抽象原则。",
          "keywordsAny": [
            "先",
            "不",
            "别",
            "慢一点",
            "看清",
            "告诉",
            "家长"
          ]
        },
        "actionBoundary": {
          "issueType": "dismissal_action_boundary_missing",
          "severity": "P1",
          "summary": "1分钟提醒必须写出至少一个可执行动作边界。",
          "keywordGroups": [
            [
              "不",
              "别",
              "先",
              "慢一点",
              "看清",
              "告诉",
              "按约定"
            ]
          ]
        },
        "lengthBudget": {
          "issueType": "dismissal_length_budget_exceeded",
          "severity": "P2",
          "summary": "1分钟提醒不能超出当前短提醒长度预算。",
          "useLengthPolicy": true
        },
        "forbidden": {
          "issueType": "dismissal_forbidden_pattern_detected",
          "severity": "P1",
          "summary": "1分钟提醒出现禁止表达。",
          "forbiddenPhrases": [
            "版本一",
            "版本二",
            "方案一",
            "方案二",
            "以下是",
            "作为AI"
          ]
        },
        "strictImmutable": {
          "issueType": "dismissal_strict_immutable_changed",
          "severity": "P1",
          "summary": "真正强合规片段不得被改写；标题不属于强合规 immutable。"
        }
      },
      "titlePolicy": {
        "mode": "dynamic_validation",
        "allowRewrite": true,
        "summary": "dismissal_1m 的交通提醒标题按动态标题规则校验，不按旧标题原文锁定。",
        "issueType": "dismissal_title_format_missing"
      },
      "dynamicTitleSpec": {
        "keywordsAny": [
          "提醒",
          "安全"
        ],
        "maxLength": 14,
        "summary": "标题要短、清楚，能看出安全提醒属性。",
        "examples": [
          "交通安全提醒",
          "放学路上安全提醒",
          "放学前安全提醒"
        ]
      }
    },
    "strictImmutableKinds": [],
    "immutableSegments": [],
    "titlePolicy": {
      "mode": "dynamic_validation",
      "allowRewrite": true,
      "summary": "dismissal_1m 的交通提醒标题按动态标题规则校验，不按旧标题原文锁定。",
      "issueType": "dismissal_title_format_missing"
    },
    "dynamicTitleSpec": {
      "keywordsAny": [
        "提醒",
        "安全"
      ],
      "maxLength": 14,
      "summary": "标题要短、清楚，能看出安全提醒属性。",
      "examples": [
        "交通安全提醒",
        "放学路上安全提醒",
        "放学前安全提醒"
      ]
    }
  },
  "repairChecks": [
    {
      "round": 1,
      "status": "fail",
      "issueTypes": [
        "dismissal_action_boundary_missing",
        "dismissal_body_empty",
        "dismissal_grade_fit_missing",
        "dismissal_locality_visibility_missing",
        "dismissal_parent_group_tone_missing",
        "dismissal_theme_count_missing",
        "dismissal_title_format_missing",
        "missing_required_point",
        "traffic_action_missing"
      ],
      "issueCount": 10,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": false,
        "deltaLength": 132,
        "previousSignatureLength": 168,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "status": "fail",
      "issueTypes": [
        "dismissal_action_boundary_missing",
        "dismissal_body_empty",
        "dismissal_grade_fit_missing",
        "dismissal_locality_visibility_missing",
        "dismissal_parent_group_tone_missing",
        "dismissal_theme_count_missing",
        "dismissal_title_format_missing",
        "missing_required_point",
        "traffic_action_missing"
      ],
      "issueCount": 10,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "issueEvolution": [
    {
      "round": 0,
      "source": "first_draft",
      "status": "fail",
      "issueTypes": [
        "dismissal_theme_count_missing"
      ],
      "issueCount": 1
    },
    {
      "round": 1,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "dismissal_action_boundary_missing",
        "dismissal_body_empty",
        "dismissal_grade_fit_missing",
        "dismissal_locality_visibility_missing",
        "dismissal_parent_group_tone_missing",
        "dismissal_theme_count_missing",
        "dismissal_title_format_missing",
        "missing_required_point",
        "traffic_action_missing"
      ],
      "issueCount": 10,
      "draftDelta": {
        "sameSignature": false,
        "deltaLength": 132,
        "previousSignatureLength": 168,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "dismissal_action_boundary_missing",
        "dismissal_body_empty",
        "dismissal_grade_fit_missing",
        "dismissal_locality_visibility_missing",
        "dismissal_parent_group_tone_missing",
        "dismissal_theme_count_missing",
        "dismissal_title_format_missing",
        "missing_required_point",
        "traffic_action_missing"
      ],
      "issueCount": 10,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "firstDraft": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": null,
    "providerErrorCategory": null,
    "providerErrorCode": null,
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "httpStatus": 200,
    "contentLength": 141,
    "nonEmptyContent": true,
    "frontendTotalElapsedMs": 4831,
    "providerElapsedMs": 4831,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 6500,
      "maxTokens": 220,
      "responseFormat": "text",
      "modelRoutingRole": "tr_realtime_model",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model",
    "stageSummaries": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": true,
        "failureClass": null,
        "mappedFailureClass": null,
        "rawFailureClass": null,
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 4831,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 141,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "id",
            "object",
            "created",
            "model",
            "usage",
            "extend_fields",
            "choices"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 1,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "string",
          "responseStatus": null,
          "incompleteReason": null,
          "rawStatus": null,
          "rawMsg": null,
          "rawBodyKeys": [],
          "providerErrorCode": null,
          "providerErrorCategory": null,
          "responsePattern": "chat_completions"
        },
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": "full_draft"
      }
    ]
  },
  "repair": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": "provider_request_error",
    "providerErrorCategory": null,
    "providerErrorCode": null,
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "httpStatus": 401,
    "contentLength": 0,
    "nonEmptyContent": false,
    "frontendTotalElapsedMs": 94,
    "providerElapsedMs": 94,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 4500,
      "maxTokens": 520,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null,
    "stageSummaries": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 94,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": true,
        "failureClass": null,
        "mappedFailureClass": null,
        "rawFailureClass": null,
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 4831,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 141,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "id",
            "object",
            "created",
            "model",
            "usage",
            "extend_fields",
            "choices"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 1,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "string",
          "responseStatus": null,
          "incompleteReason": null,
          "rawStatus": null,
          "rawMsg": null,
          "rawBodyKeys": [],
          "providerErrorCode": null,
          "providerErrorCategory": null,
          "responsePattern": "chat_completions"
        },
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": "full_draft"
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 94,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repairRounds": [
      {
        "round": 1,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 87,
          "providerElapsedMs": 85,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 4500,
            "maxTokens": 520,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 85,
              "timeoutMs": 4500,
              "maxTokens": 520,
              "promptPayloadSizeLevel": "small",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      },
      {
        "round": 2,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 94,
          "providerElapsedMs": 94,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 4500,
            "maxTokens": 520,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 94,
              "timeoutMs": 4500,
              "maxTokens": 520,
              "promptPayloadSizeLevel": "tiny",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      }
    ]
  }
}
```
```text

```

### T291_C
- 描述：weekly_5m / 杭州 / 二年级 / 5主题
- recommendedTheme：`home_safety`
- packKind：`weekly_5m`
- deliveryMode：`full_validation`
- finalStatus：`passed`
- finalSource：`first_draft`
- finalDeliveryBucket：`受控交付`
- repairStopReason：`passed`
- strictImmutableKinds：`[]`
- titlePolicy：`null`
- dynamicTitleSpec：`null`
- finalIssueTypes：`[]`
```json
{
  "runtimeContractSnapshot": {
    "draftCheckContract": null,
    "strictImmutableKinds": [],
    "immutableSegments": [
      {
        "segmentId": "sec_0001",
        "kind": "title",
        "content": "学校安全提醒"
      }
    ],
    "titlePolicy": null,
    "dynamicTitleSpec": null
  },
  "repairChecks": [],
  "issueEvolution": [
    {
      "round": 0,
      "source": "first_draft",
      "status": "pass",
      "issueTypes": [],
      "issueCount": 0
    }
  ],
  "firstDraft": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": null,
    "providerErrorCategory": null,
    "providerErrorCode": null,
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "httpStatus": 200,
    "contentLength": 197,
    "nonEmptyContent": true,
    "frontendTotalElapsedMs": 15648,
    "providerElapsedMs": 15640,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 4875,
      "maxTokens": 508,
      "modelRoutingRole": "tr_realtime_model",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model",
    "stageSummaries": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 6505,
        "timeoutMs": 6500,
        "maxTokens": 300,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "outline_scaffold",
        "mode": "medium_outline",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 4503,
        "timeoutMs": 4500,
        "maxTokens": 420,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": true,
        "failureClass": null,
        "mappedFailureClass": null,
        "rawFailureClass": null,
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 4632,
        "timeoutMs": 4875,
        "maxTokens": 508,
        "promptPayloadSizeLevel": "small",
        "contentLength": 197,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "id",
            "object",
            "created",
            "model",
            "usage",
            "extend_fields",
            "choices"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 1,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "string",
          "responseStatus": null,
          "incompleteReason": null,
          "rawStatus": null,
          "rawMsg": null,
          "rawBodyKeys": [],
          "providerErrorCode": null,
          "providerErrorCategory": null,
          "responsePattern": "chat_completions"
        },
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": "full_draft"
      }
    ]
  },
  "repair": {
    "providerInvoked": false,
    "mappedFailureClass": "missing_execution",
    "providerErrorCategory": null,
    "httpStatus": null,
    "contentLength": 0,
    "frontendTotalElapsedMs": null,
    "providerElapsedMs": null,
    "stageSummaries": []
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 6505,
        "timeoutMs": 6500,
        "maxTokens": 300,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "outline_scaffold",
        "mode": "medium_outline",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 4503,
        "timeoutMs": 4500,
        "maxTokens": 420,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": true,
        "failureClass": null,
        "mappedFailureClass": null,
        "rawFailureClass": null,
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 4632,
        "timeoutMs": 4875,
        "maxTokens": 508,
        "promptPayloadSizeLevel": "small",
        "contentLength": 197,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "id",
            "object",
            "created",
            "model",
            "usage",
            "extend_fields",
            "choices"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 1,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "string",
          "responseStatus": null,
          "incompleteReason": null,
          "rawStatus": null,
          "rawMsg": null,
          "rawBodyKeys": [],
          "providerErrorCode": null,
          "providerErrorCategory": null,
          "responsePattern": "chat_completions"
        },
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": "full_draft"
      }
    ],
    "repair": [],
    "repairRounds": []
  }
}
```
```text
学校安全提醒
这周在家里还是重点提醒这两件事：不靠阳台窗边玩耍，不攀爬高处，刀具、药品、清洁剂不乱碰不乱尝。接下来几天和周末继续提醒孩子：独自在家不给陌生人开门；电器不会用先找家长，不乱按不乱拆；回家后也请家长再提醒一次、一起看看家里的高处和危险物品。老师家长一起提醒，才能帮孩子守住这些安全边界。
```

### T291_D
- 描述：holiday_30m / 杭州 / 二年级 / 假前 / 7主题
- recommendedTheme：`holiday_travel_safety`
- packKind：`holiday_30m`
- deliveryMode：`full_validation`
- finalStatus：`repair_loop_detected`
- finalSource：`repair_round_2`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`repair_loop_detected`
- strictImmutableKinds：`[]`
- titlePolicy：`null`
- dynamicTitleSpec：`null`
- finalIssueTypes：`["fact_drift","immutable_segment_changed","missing_required_point","pack_structure_missing"]`
```json
{
  "runtimeContractSnapshot": {
    "draftCheckContract": null,
    "strictImmutableKinds": [],
    "immutableSegments": [
      {
        "segmentId": "sec_0001",
        "kind": "title",
        "content": "假期出行安全提醒"
      }
    ],
    "titlePolicy": null,
    "dynamicTitleSpec": null
  },
  "repairChecks": [
    {
      "round": 1,
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "issueEvolution": [
    {
      "round": 0,
      "source": "first_draft",
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8
    },
    {
      "round": 1,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "firstDraft": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": "provider_business_error",
    "providerErrorCategory": "provider_business_error",
    "providerErrorCode": "449",
    "rawProviderStatus": "449",
    "rawProviderMsg": "You exceeded your current rate limit",
    "httpStatus": 200,
    "contentLength": 0,
    "nonEmptyContent": false,
    "frontendTotalElapsedMs": 9693,
    "providerElapsedMs": 9691,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 5000,
      "maxTokens": 520,
      "modelRoutingRole": "tr_realtime_model",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model",
    "stageSummaries": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 6501,
        "timeoutMs": 6500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "outline_scaffold",
        "mode": "long_outline",
        "ok": false,
        "failureClass": "provider_business_error",
        "mappedFailureClass": "provider_business_error",
        "rawFailureClass": "provider_business_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 3190,
        "timeoutMs": 5000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "status",
            "msg",
            "body"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 0,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "nullish",
          "responseStatus": "449",
          "incompleteReason": null,
          "rawStatus": "449",
          "rawMsg": "You exceeded your current rate limit",
          "rawBodyKeys": [],
          "providerErrorCode": "449",
          "providerErrorCategory": "provider_business_error",
          "responsePattern": "business_error_envelope"
        },
        "rawProviderStatus": "449",
        "rawProviderMsg": "You exceeded your current rate limit",
        "providerErrorCode": "449",
        "providerErrorCategory": "provider_business_error",
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "repair": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": "provider_request_error",
    "providerErrorCategory": null,
    "providerErrorCode": null,
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "httpStatus": 401,
    "contentLength": 0,
    "nonEmptyContent": false,
    "frontendTotalElapsedMs": 45,
    "providerElapsedMs": 43,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 5500,
      "maxTokens": 600,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null,
    "stageSummaries": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch_long",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 43,
        "timeoutMs": 5500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 6501,
        "timeoutMs": 6500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "outline_scaffold",
        "mode": "long_outline",
        "ok": false,
        "failureClass": "provider_business_error",
        "mappedFailureClass": "provider_business_error",
        "rawFailureClass": "provider_business_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 3190,
        "timeoutMs": 5000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "status",
            "msg",
            "body"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 0,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "nullish",
          "responseStatus": "449",
          "incompleteReason": null,
          "rawStatus": "449",
          "rawMsg": "You exceeded your current rate limit",
          "rawBodyKeys": [],
          "providerErrorCode": "449",
          "providerErrorCategory": "provider_business_error",
          "responsePattern": "business_error_envelope"
        },
        "rawProviderStatus": "449",
        "rawProviderMsg": "You exceeded your current rate limit",
        "providerErrorCode": "449",
        "providerErrorCategory": "provider_business_error",
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch_long",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 43,
        "timeoutMs": 5500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repairRounds": [
      {
        "round": 1,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 89,
          "providerElapsedMs": 88,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 5500,
            "maxTokens": 600,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch_long",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 88,
              "timeoutMs": 5500,
              "maxTokens": 600,
              "promptPayloadSizeLevel": "small",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      },
      {
        "round": 2,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 45,
          "providerElapsedMs": 43,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 5500,
            "maxTokens": 600,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch_long",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 43,
              "timeoutMs": 5500,
              "maxTokens": 600,
              "promptPayloadSizeLevel": "small",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      }
    ]
  }
}
```
```text

```

### T291_E
- 描述：消防保护样本
- recommendedTheme：`fire_emergency_safety`
- packKind：`dismissal_1m`
- deliveryMode：`full_validation`
- finalStatus：`repair_loop_detected`
- finalSource：`repair_round_2`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`repair_loop_detected`
- strictImmutableKinds：`[]`
- titlePolicy：`null`
- dynamicTitleSpec：`null`
- finalIssueTypes：`["fire_action_missing","missing_required_point"]`
```json
{
  "runtimeContractSnapshot": {
    "draftCheckContract": null,
    "strictImmutableKinds": [],
    "immutableSegments": [],
    "titlePolicy": null,
    "dynamicTitleSpec": null
  },
  "repairChecks": [
    {
      "round": 1,
      "status": "fail",
      "issueTypes": [
        "fire_action_missing",
        "missing_required_point"
      ],
      "issueCount": 3,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": false,
        "deltaLength": 92,
        "previousSignatureLength": 128,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "status": "fail",
      "issueTypes": [
        "fire_action_missing",
        "missing_required_point"
      ],
      "issueCount": 3,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "issueEvolution": [
    {
      "round": 0,
      "source": "first_draft",
      "status": "fail",
      "issueTypes": [
        "fire_action_missing",
        "missing_required_point"
      ],
      "issueCount": 2
    },
    {
      "round": 1,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "fire_action_missing",
        "missing_required_point"
      ],
      "issueCount": 3,
      "draftDelta": {
        "sameSignature": false,
        "deltaLength": 92,
        "previousSignatureLength": 128,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "fire_action_missing",
        "missing_required_point"
      ],
      "issueCount": 3,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "firstDraft": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": null,
    "providerErrorCategory": null,
    "providerErrorCode": null,
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "httpStatus": 200,
    "contentLength": 141,
    "nonEmptyContent": true,
    "frontendTotalElapsedMs": 9963,
    "providerElapsedMs": 9961,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 7000,
      "maxTokens": 520,
      "modelRoutingRole": "tr_realtime_model",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model",
    "stageSummaries": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 6502,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "compose_direct",
        "mode": "short_direct",
        "ok": true,
        "failureClass": null,
        "mappedFailureClass": null,
        "rawFailureClass": null,
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 3459,
        "timeoutMs": 7000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 141,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "id",
            "object",
            "created",
            "model",
            "usage",
            "extend_fields",
            "choices"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 1,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "string",
          "responseStatus": null,
          "incompleteReason": null,
          "rawStatus": null,
          "rawMsg": null,
          "rawBodyKeys": [],
          "providerErrorCode": null,
          "providerErrorCategory": null,
          "responsePattern": "chat_completions"
        },
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": "full_draft"
      }
    ]
  },
  "repair": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": "provider_request_error",
    "providerErrorCategory": null,
    "providerErrorCode": null,
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "httpStatus": 401,
    "contentLength": 0,
    "nonEmptyContent": false,
    "frontendTotalElapsedMs": 39,
    "providerElapsedMs": 38,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 4500,
      "maxTokens": 520,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null,
    "stageSummaries": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 38,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 6502,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "compose_direct",
        "mode": "short_direct",
        "ok": true,
        "failureClass": null,
        "mappedFailureClass": null,
        "rawFailureClass": null,
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 3459,
        "timeoutMs": 7000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 141,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "id",
            "object",
            "created",
            "model",
            "usage",
            "extend_fields",
            "choices"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 1,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "string",
          "responseStatus": null,
          "incompleteReason": null,
          "rawStatus": null,
          "rawMsg": null,
          "rawBodyKeys": [],
          "providerErrorCode": null,
          "providerErrorCategory": null,
          "responsePattern": "chat_completions"
        },
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": "full_draft"
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 38,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repairRounds": [
      {
        "round": 1,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 74,
          "providerElapsedMs": 73,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 4500,
            "maxTokens": 520,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 73,
              "timeoutMs": 4500,
              "maxTokens": 520,
              "promptPayloadSizeLevel": "small",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      },
      {
        "round": 2,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 39,
          "providerElapsedMs": 38,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 4500,
            "maxTokens": 520,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 38,
              "timeoutMs": 4500,
              "maxTokens": 520,
              "promptPayloadSizeLevel": "tiny",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      }
    ]
  }
}
```
```text

```

### T291_F
- 描述：苏州异地样本
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- deliveryMode：`null`
- finalStatus：`null`
- finalSource：`null`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`null`
- strictImmutableKinds：`[]`
- titlePolicy：`null`
- dynamicTitleSpec：`null`
- finalIssueTypes：`[]`
```json
{
  "runtimeContractSnapshot": null,
  "repairChecks": [],
  "issueEvolution": [],
  "firstDraft": {
    "providerInvoked": false,
    "mappedFailureClass": "missing_execution",
    "providerErrorCategory": null,
    "httpStatus": null,
    "contentLength": 0,
    "frontendTotalElapsedMs": null,
    "providerElapsedMs": null,
    "stageSummaries": []
  },
  "repair": {
    "providerInvoked": false,
    "mappedFailureClass": "missing_execution",
    "providerErrorCategory": null,
    "httpStatus": null,
    "contentLength": 0,
    "frontendTotalElapsedMs": null,
    "providerElapsedMs": null,
    "stageSummaries": []
  },
  "stageSummaries": {
    "firstDraft": [],
    "repair": [],
    "repairRounds": []
  }
}
```
```text

```

### T291_G
- 描述：天气假前显式样本
- recommendedTheme：`holiday_travel_safety`
- packKind：`holiday_30m`
- deliveryMode：`full_validation`
- finalStatus：`repair_loop_detected`
- finalSource：`repair_round_2`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`repair_loop_detected`
- strictImmutableKinds：`[]`
- titlePolicy：`null`
- dynamicTitleSpec：`null`
- finalIssueTypes：`["fact_drift","immutable_segment_changed","missing_required_point","pack_structure_missing"]`
```json
{
  "runtimeContractSnapshot": {
    "draftCheckContract": null,
    "strictImmutableKinds": [],
    "immutableSegments": [
      {
        "segmentId": "sec_0001",
        "kind": "title",
        "content": "假期出行安全提醒"
      }
    ],
    "titlePolicy": null,
    "dynamicTitleSpec": null
  },
  "repairChecks": [
    {
      "round": 1,
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8,
      "repairTriggered": true,
      "providerFailure": false,
      "mappedFailureClass": "provider_request_error",
      "httpStatus": 401,
      "contentLength": 0,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "issueEvolution": [
    {
      "round": 0,
      "source": "first_draft",
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8
    },
    {
      "round": 1,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    },
    {
      "round": 2,
      "source": "repair",
      "status": "fail",
      "issueTypes": [
        "fact_drift",
        "immutable_segment_changed",
        "missing_required_point",
        "pack_structure_missing"
      ],
      "issueCount": 8,
      "draftDelta": {
        "sameSignature": true,
        "deltaLength": 0,
        "previousSignatureLength": 36,
        "nextSignatureLength": 36
      }
    }
  ],
  "firstDraft": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": "provider_business_error",
    "providerErrorCategory": "provider_business_error",
    "providerErrorCode": "449",
    "rawProviderStatus": "449",
    "rawProviderMsg": "You exceeded your current rate limit",
    "httpStatus": 200,
    "contentLength": 0,
    "nonEmptyContent": false,
    "frontendTotalElapsedMs": 9655,
    "providerElapsedMs": 9653,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 5000,
      "maxTokens": 520,
      "modelRoutingRole": "tr_realtime_model",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model",
    "stageSummaries": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 6502,
        "timeoutMs": 6500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "outline_scaffold",
        "mode": "long_outline",
        "ok": false,
        "failureClass": "provider_business_error",
        "mappedFailureClass": "provider_business_error",
        "rawFailureClass": "provider_business_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 3151,
        "timeoutMs": 5000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "status",
            "msg",
            "body"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 0,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "nullish",
          "responseStatus": "449",
          "incompleteReason": null,
          "rawStatus": "449",
          "rawMsg": "You exceeded your current rate limit",
          "rawBodyKeys": [],
          "providerErrorCode": "449",
          "providerErrorCategory": "provider_business_error",
          "responsePattern": "business_error_envelope"
        },
        "rawProviderStatus": "449",
        "rawProviderMsg": "You exceeded your current rate limit",
        "providerErrorCode": "449",
        "providerErrorCategory": "provider_business_error",
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "repair": {
    "providerInvoked": true,
    "transportInvoked": true,
    "mappedFailureClass": "provider_request_error",
    "providerErrorCategory": null,
    "providerErrorCode": null,
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "httpStatus": 401,
    "contentLength": 0,
    "nonEmptyContent": false,
    "frontendTotalElapsedMs": 52,
    "providerElapsedMs": 52,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 5500,
      "maxTokens": 600,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
      "authMode": "bearer"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null,
    "stageSummaries": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch_long",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 52,
        "timeoutMs": 5500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 6502,
        "timeoutMs": 6500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "outline_scaffold",
        "mode": "long_outline",
        "ok": false,
        "failureClass": "provider_business_error",
        "mappedFailureClass": "provider_business_error",
        "rawFailureClass": "provider_business_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 3151,
        "timeoutMs": 5000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": {
          "provider": "openai-compatible",
          "topLevelKeys": [
            "status",
            "msg",
            "body"
          ],
          "outputCount": 0,
          "outputTypes": [],
          "outputContentTypes": [],
          "choicesCount": 0,
          "hasOutputText": false,
          "messageContentKind": "nullish",
          "choiceMessageContentKind": "nullish",
          "responseStatus": "449",
          "incompleteReason": null,
          "rawStatus": "449",
          "rawMsg": "You exceeded your current rate limit",
          "rawBodyKeys": [],
          "providerErrorCode": "449",
          "providerErrorCategory": "provider_business_error",
          "responsePattern": "business_error_envelope"
        },
        "rawProviderStatus": "449",
        "rawProviderMsg": "You exceeded your current rate limit",
        "providerErrorCode": "449",
        "providerErrorCategory": "provider_business_error",
        "provider": "openai-compatible",
        "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
        "modelName": "qwen3-max",
        "modelRoutingRole": "tr_realtime_model",
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch_long",
        "ok": false,
        "failureClass": "provider_request_error",
        "mappedFailureClass": "provider_request_error",
        "rawFailureClass": "provider_request_error",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 401,
        "elapsedMs": 52,
        "timeoutMs": 5500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "rawProviderStatus": null,
        "rawProviderMsg": null,
        "providerErrorCode": null,
        "providerErrorCategory": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repairRounds": [
      {
        "round": 1,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 65,
          "providerElapsedMs": 65,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 5500,
            "maxTokens": 600,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch_long",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 65,
              "timeoutMs": 5500,
              "maxTokens": 600,
              "promptPayloadSizeLevel": "small",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      },
      {
        "round": 2,
        "routeConfig": {
          "provider": "ark-responses",
          "model": "doubao-seed-2-0-pro-260215",
          "temperature": 0.05,
          "maxTokens": 1400,
          "timeoutMs": 15000,
          "fallback": "return_null",
          "promptFragmentRef": "prompt.tr.repair.school_safety"
        },
        "routeMeta": {
          "providerInvoked": true,
          "transportInvoked": true,
          "mappedFailureClass": "provider_request_error",
          "providerErrorCategory": null,
          "providerErrorCode": null,
          "rawProviderStatus": null,
          "rawProviderMsg": null,
          "httpStatus": 401,
          "contentLength": 0,
          "nonEmptyContent": false,
          "frontendTotalElapsedMs": 52,
          "providerElapsedMs": 52,
          "requestConfigSummary": {
            "provider": "openai-compatible",
            "model": "ep-20260415000632-9vwdr",
            "modelName": "ep-20260415000632-9vwdr",
            "timeoutMs": 5500,
            "maxTokens": 600,
            "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            "authMode": "bearer"
          },
          "provider": "openai-compatible",
          "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
          "modelName": "ep-20260415000632-9vwdr",
          "modelRoutingRole": null,
          "stageSummaries": [
            {
              "stageId": "failed_point_patch",
              "mode": "repair_patch_long",
              "ok": false,
              "failureClass": "provider_request_error",
              "mappedFailureClass": "provider_request_error",
              "rawFailureClass": "provider_request_error",
              "providerInvoked": true,
              "transportInvoked": true,
              "httpStatus": 401,
              "elapsedMs": 52,
              "timeoutMs": 5500,
              "maxTokens": 600,
              "promptPayloadSizeLevel": "small",
              "contentLength": 0,
              "responseStructureSummary": null,
              "rawProviderStatus": null,
              "rawProviderMsg": null,
              "providerErrorCode": null,
              "providerErrorCategory": null,
              "provider": "openai-compatible",
              "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
              "modelName": "ep-20260415000632-9vwdr",
              "modelRoutingRole": null,
              "degradedToScaffold": false,
              "finalDeliveryLevel": null
            }
          ]
        }
      }
    ]
  }
}
```
```text

```

