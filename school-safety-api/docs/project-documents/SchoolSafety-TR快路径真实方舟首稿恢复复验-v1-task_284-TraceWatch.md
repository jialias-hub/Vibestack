# School Safety TR 快路径真实方舟首稿恢复复验 v1

# TR 快路径真实方舟首稿恢复复验

## 项目级结论
- task_284 已用真实方舟验证 TR plain text fast path 对首稿非空率、前端时延与可审正文恢复的实际效果。
- 快路径开关：`plain_text`
- 首稿是否恢复非空：否
- plain_text_fast_path 是否真实被使用：6/7
- 当前主要问题：TR timeout
- 项目结论：首稿非空样本 0/7；first_draft 触发 plain_text fast path 的样本 6/7；仍出现 timeout 的样本 6/7；相较 task_282 从 0 字恢复首稿的样本 0/7；相较 task_282 timeout 下降的样本 6/7。

## 控制说明
- 本轮未额外重跑旧路径，对照基线采用 `task_282` 的同类真实样本诊断摘要。

## 样本明细
### T284_A_1m_3themes_hz_g2_generic
- 描述：dismissal_1m / tagCount=3 / contentLenth=200 / 杭州 / 小学二年级 / 家长群
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- weatherSource：`api_primary`
- 初判：仍为 timeout
- 最终分桶：`暂不可交付`
- draft-check：`fail`
- quality 初判：`{"firstLineIsBracketedTopic":false,"reflectsTagCount":false,"visibleThemeCount":0,"plannedThemeCount":3,"reflectsContentLength":true,"actualLength":0,"targetLength":200,"reflectsLocality":false,"localityHits":[],"reflectsGrade":false,"reflectsParentGroupScene":false,"looksLikeDirectPrompt":true,"canEnterNextRuleReinforcement":false}`

#### 执行指标
```json
{
  "providerInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "transportInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "mappedFailureClass": {
    "firstDraft": "timeout",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": "AbortError",
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 4917,
    "requestBodyLength": 7138,
    "elapsedMs": 18762
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 2902,
    "requestBodyLength": 4726,
    "elapsedMs": 8005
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
        "elapsedMs": 6503,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "compose_direct",
        "mode": "short_direct",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 7003,
        "timeoutMs": 7000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 5256,
        "timeoutMs": 5250,
        "maxTokens": 426,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 4503,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 3502,
        "timeoutMs": 3500,
        "maxTokens": 416,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "fastPathUsed": {
    "firstDraft": true,
    "repair": false
  },
  "promptMode": {
    "firstDraft": "short_direct",
    "repair": "repair_patch"
  },
  "stageId": {
    "firstDraft": "compose_direct",
    "repair": "failed_point_patch"
  },
  "finalDeliveryLevel": {
    "firstDraft": "failed",
    "repair": "failed"
  },
  "degradedToScaffold": {
    "firstDraft": false,
    "repair": false
  },
  "frontendTotalElapsedMs": {
    "firstDraft": 18765,
    "repair": 8009,
    "totalChainEstimate": 26784
  },
  "providerElapsedMs": {
    "firstDraft": 18762,
    "repair": 8005
  },
  "retryUsed": {
    "firstDraft": true,
    "repair": true
  },
  "recoveredByRetry": {
    "firstDraft": false,
    "repair": false
  },
  "coercedDraftOutput": {
    "firstDraft": false,
    "repair": false
  },
  "parseStrategy": {
    "firstDraft": null,
    "repair": null
  },
  "responseStructureSummary": {
    "firstDraft": null,
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T284_B_1m_4themes_hz_g2_expand
- 描述：dismissal_1m / tagCount=4 / contentLenth=200 / 杭州 / 小学二年级 / 家长群
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- weatherSource：`api_primary`
- 初判：仍为 timeout
- 最终分桶：`暂不可交付`
- draft-check：`fail`
- quality 初判：`{"firstLineIsBracketedTopic":false,"reflectsTagCount":false,"visibleThemeCount":0,"plannedThemeCount":4,"reflectsContentLength":true,"actualLength":0,"targetLength":200,"reflectsLocality":false,"localityHits":[],"reflectsGrade":false,"reflectsParentGroupScene":false,"looksLikeDirectPrompt":true,"canEnterNextRuleReinforcement":false}`

#### 执行指标
```json
{
  "providerInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "transportInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "mappedFailureClass": {
    "firstDraft": "timeout",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": "AbortError",
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 5038,
    "requestBodyLength": 7271,
    "elapsedMs": 18759
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 2905,
    "requestBodyLength": 4729,
    "elapsedMs": 8005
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
        "elapsedMs": 6503,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "compose_direct",
        "mode": "short_direct",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 7002,
        "timeoutMs": 7000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 5254,
        "timeoutMs": 5250,
        "maxTokens": 426,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 4503,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 3502,
        "timeoutMs": 3500,
        "maxTokens": 416,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "fastPathUsed": {
    "firstDraft": true,
    "repair": false
  },
  "promptMode": {
    "firstDraft": "short_direct",
    "repair": "repair_patch"
  },
  "stageId": {
    "firstDraft": "compose_direct",
    "repair": "failed_point_patch"
  },
  "finalDeliveryLevel": {
    "firstDraft": "failed",
    "repair": "failed"
  },
  "degradedToScaffold": {
    "firstDraft": false,
    "repair": false
  },
  "frontendTotalElapsedMs": {
    "firstDraft": 18760,
    "repair": 8006,
    "totalChainEstimate": 26768
  },
  "providerElapsedMs": {
    "firstDraft": 18759,
    "repair": 8005
  },
  "retryUsed": {
    "firstDraft": true,
    "repair": true
  },
  "recoveredByRetry": {
    "firstDraft": false,
    "repair": false
  },
  "coercedDraftOutput": {
    "firstDraft": false,
    "repair": false
  },
  "parseStrategy": {
    "firstDraft": null,
    "repair": null
  },
  "responseStructureSummary": {
    "firstDraft": null,
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T284_C_5m_5themes_hz_g2_weekly
- 描述：weekly_5m / tagCount=5 / contentLenth=500 / 杭州 / 小学二年级 / 家长群
- recommendedTheme：`home_safety`
- packKind：`weekly_5m`
- weatherSource：`api_primary`
- 初判：仍为 timeout
- 最终分桶：`暂不可交付`
- draft-check：`fail`
- quality 初判：`{"firstLineIsBracketedTopic":false,"reflectsTagCount":false,"visibleThemeCount":0,"plannedThemeCount":5,"reflectsContentLength":true,"actualLength":0,"targetLength":500,"reflectsLocality":false,"localityHits":[],"reflectsGrade":false,"reflectsParentGroupScene":false,"looksLikeDirectPrompt":true,"canEnterNextRuleReinforcement":false}`

#### 执行指标
```json
{
  "providerInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "transportInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "mappedFailureClass": {
    "firstDraft": "timeout",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": "AbortError",
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 5031,
    "requestBodyLength": 7510,
    "elapsedMs": 15879
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 3384,
    "requestBodyLength": 5365,
    "elapsedMs": 8005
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
        "maxTokens": 300,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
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
        "elapsedMs": 4502,
        "timeoutMs": 4500,
        "maxTokens": 420,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 4876,
        "timeoutMs": 4875,
        "maxTokens": 508,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 4503,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 3502,
        "timeoutMs": 3500,
        "maxTokens": 416,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "fastPathUsed": {
    "firstDraft": true,
    "repair": false
  },
  "promptMode": {
    "firstDraft": "medium_outline",
    "repair": "repair_patch"
  },
  "stageId": {
    "firstDraft": "outline_scaffold",
    "repair": "failed_point_patch"
  },
  "finalDeliveryLevel": {
    "firstDraft": "failed",
    "repair": "failed"
  },
  "degradedToScaffold": {
    "firstDraft": false,
    "repair": false
  },
  "frontendTotalElapsedMs": {
    "firstDraft": 15881,
    "repair": 8006,
    "totalChainEstimate": 35899
  },
  "providerElapsedMs": {
    "firstDraft": 15879,
    "repair": 8005
  },
  "retryUsed": {
    "firstDraft": true,
    "repair": true
  },
  "recoveredByRetry": {
    "firstDraft": false,
    "repair": false
  },
  "coercedDraftOutput": {
    "firstDraft": false,
    "repair": false
  },
  "parseStrategy": {
    "firstDraft": null,
    "repair": null
  },
  "responseStructureSummary": {
    "firstDraft": null,
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T284_D_30m_7themes_hz_g2_holiday
- 描述：holiday_30m / tagCount=7 / contentLenth=1000 / 杭州 / 小学二年级 / 假前家长群
- recommendedTheme：`holiday_travel_safety`
- packKind：`holiday_30m`
- weatherSource：`api_primary`
- 初判：仍为 timeout
- 最终分桶：`暂不可交付`
- draft-check：`fail`
- quality 初判：`{"firstLineIsBracketedTopic":false,"reflectsTagCount":false,"visibleThemeCount":0,"plannedThemeCount":7,"reflectsContentLength":true,"actualLength":0,"targetLength":1000,"reflectsLocality":false,"localityHits":[],"reflectsGrade":false,"reflectsParentGroupScene":false,"looksLikeDirectPrompt":true,"canEnterNextRuleReinforcement":false}`

#### 执行指标
```json
{
  "providerInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "transportInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "mappedFailureClass": {
    "firstDraft": "timeout",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": "AbortError",
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 5342,
    "requestBodyLength": 7937,
    "elapsedMs": 17134
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 3719,
    "requestBodyLength": 5908,
    "elapsedMs": 9628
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
        "elapsedMs": 6503,
        "timeoutMs": 6500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "outline_scaffold",
        "mode": "long_outline",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 5003,
        "timeoutMs": 5000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 5628,
        "timeoutMs": 5625,
        "maxTokens": 508,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch_long",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 5501,
        "timeoutMs": 5500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 4127,
        "timeoutMs": 4125,
        "maxTokens": 480,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "fastPathUsed": {
    "firstDraft": true,
    "repair": false
  },
  "promptMode": {
    "firstDraft": "long_outline",
    "repair": "repair_patch_long"
  },
  "stageId": {
    "firstDraft": "outline_scaffold",
    "repair": "failed_point_patch"
  },
  "finalDeliveryLevel": {
    "firstDraft": "failed",
    "repair": "failed"
  },
  "degradedToScaffold": {
    "firstDraft": false,
    "repair": false
  },
  "frontendTotalElapsedMs": {
    "firstDraft": 17138,
    "repair": 9629,
    "totalChainEstimate": 38775
  },
  "providerElapsedMs": {
    "firstDraft": 17134,
    "repair": 9628
  },
  "retryUsed": {
    "firstDraft": true,
    "repair": true
  },
  "recoveredByRetry": {
    "firstDraft": false,
    "repair": false
  },
  "coercedDraftOutput": {
    "firstDraft": false,
    "repair": false
  },
  "parseStrategy": {
    "firstDraft": null,
    "repair": null
  },
  "responseStructureSummary": {
    "firstDraft": null,
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T284_E_fire_protection
- 描述：消防保护样本
- recommendedTheme：`fire_emergency_safety`
- packKind：`dismissal_1m`
- weatherSource：`api_primary`
- 初判：仍为 timeout
- 最终分桶：`暂不可交付`
- draft-check：`fail`
- quality 初判：`{"firstLineIsBracketedTopic":false,"reflectsTagCount":false,"visibleThemeCount":0,"plannedThemeCount":3,"reflectsContentLength":true,"actualLength":0,"targetLength":200,"reflectsLocality":false,"localityHits":[],"reflectsGrade":false,"reflectsParentGroupScene":false,"looksLikeDirectPrompt":true,"canEnterNextRuleReinforcement":false}`

#### 执行指标
```json
{
  "providerInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "transportInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "mappedFailureClass": {
    "firstDraft": "timeout",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": "AbortError",
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 4970,
    "requestBodyLength": 7186,
    "elapsedMs": 18754
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 2953,
    "requestBodyLength": 4703,
    "elapsedMs": 8004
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
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "compose_direct",
        "mode": "short_direct",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 7001,
        "timeoutMs": 7000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 5252,
        "timeoutMs": 5250,
        "maxTokens": 426,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 4502,
        "timeoutMs": 4500,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 3502,
        "timeoutMs": 3500,
        "maxTokens": 416,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "fastPathUsed": {
    "firstDraft": true,
    "repair": false
  },
  "promptMode": {
    "firstDraft": "short_direct",
    "repair": "repair_patch"
  },
  "stageId": {
    "firstDraft": "compose_direct",
    "repair": "failed_point_patch"
  },
  "finalDeliveryLevel": {
    "firstDraft": "failed",
    "repair": "failed"
  },
  "degradedToScaffold": {
    "firstDraft": false,
    "repair": false
  },
  "frontendTotalElapsedMs": {
    "firstDraft": 18756,
    "repair": 8006,
    "totalChainEstimate": 38769
  },
  "providerElapsedMs": {
    "firstDraft": 18754,
    "repair": 8004
  },
  "retryUsed": {
    "firstDraft": true,
    "repair": true
  },
  "recoveredByRetry": {
    "firstDraft": false,
    "repair": false
  },
  "coercedDraftOutput": {
    "firstDraft": false,
    "repair": false
  },
  "parseStrategy": {
    "firstDraft": null,
    "repair": null
  },
  "responseStructureSummary": {
    "firstDraft": null,
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T284_F_suzhou_remote
- 描述：苏州异地样本 / dismissal_1m / tagCount=3 / contentLenth=200 / 小学二年级 / 家长群
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- weatherSource：`api_primary`
- 初判：仍不可诊断
- 最终分桶：`暂不可交付`
- draft-check：`not_run`
- quality 初判：`{"firstLineIsBracketedTopic":false,"reflectsTagCount":false,"visibleThemeCount":0,"plannedThemeCount":3,"reflectsContentLength":true,"actualLength":0,"targetLength":200,"reflectsLocality":false,"localityHits":[],"reflectsGrade":false,"reflectsParentGroupScene":false,"looksLikeDirectPrompt":true,"canEnterNextRuleReinforcement":false}`

#### 执行指标
```json
{
  "providerInvoked": {
    "firstDraft": false,
    "repair": false
  },
  "transportInvoked": {
    "firstDraft": false,
    "repair": false
  },
  "mappedFailureClass": {
    "firstDraft": "missing_execution",
    "repair": "missing_execution"
  },
  "errorName": {
    "firstDraft": null,
    "repair": null
  },
  "firstDraft": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 0,
    "requestBodyLength": 0,
    "elapsedMs": null
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 0,
    "requestBodyLength": 0,
    "elapsedMs": null
  },
  "stageSummaries": {
    "firstDraft": [],
    "repair": []
  },
  "fastPathUsed": {
    "firstDraft": false,
    "repair": false
  },
  "promptMode": {
    "firstDraft": null,
    "repair": null
  },
  "stageId": {
    "firstDraft": null,
    "repair": null
  },
  "finalDeliveryLevel": {
    "firstDraft": null,
    "repair": null
  },
  "degradedToScaffold": {
    "firstDraft": false,
    "repair": false
  },
  "frontendTotalElapsedMs": {
    "firstDraft": null,
    "repair": null,
    "totalChainEstimate": null
  },
  "providerElapsedMs": {
    "firstDraft": null,
    "repair": null
  },
  "retryUsed": {
    "firstDraft": false,
    "repair": false
  },
  "recoveredByRetry": {
    "firstDraft": false,
    "repair": false
  },
  "coercedDraftOutput": {
    "firstDraft": false,
    "repair": false
  },
  "parseStrategy": {
    "firstDraft": null,
    "repair": null
  },
  "responseStructureSummary": {
    "firstDraft": null,
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T284_G_weather_holiday_explicit
- 描述：天气/假期显式样本
- recommendedTheme：`holiday_travel_safety`
- packKind：`holiday_30m`
- weatherSource：`api_primary`
- 初判：仍为 timeout
- 最终分桶：`暂不可交付`
- draft-check：`fail`
- quality 初判：`{"firstLineIsBracketedTopic":false,"reflectsTagCount":false,"visibleThemeCount":0,"plannedThemeCount":7,"reflectsContentLength":true,"actualLength":0,"targetLength":1000,"reflectsLocality":false,"localityHits":[],"reflectsGrade":false,"reflectsParentGroupScene":false,"looksLikeDirectPrompt":true,"canEnterNextRuleReinforcement":false}`

#### 执行指标
```json
{
  "providerInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "transportInvoked": {
    "firstDraft": true,
    "repair": true
  },
  "mappedFailureClass": {
    "firstDraft": "timeout",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": "AbortError",
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 5345,
    "requestBodyLength": 7940,
    "elapsedMs": 17131
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 3721,
    "requestBodyLength": 5910,
    "elapsedMs": 9630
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
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "outline_scaffold",
        "mode": "long_outline",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 5002,
        "timeoutMs": 5000,
        "maxTokens": 520,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 5627,
        "timeoutMs": 5625,
        "maxTokens": 508,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ],
    "repair": [
      {
        "stageId": "failed_point_patch",
        "mode": "repair_patch_long",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 5502,
        "timeoutMs": 5500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      },
      {
        "stageId": "timeout_retry",
        "mode": "retry_compact",
        "ok": false,
        "failureClass": "timeout",
        "mappedFailureClass": "timeout",
        "rawFailureClass": "timeout",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": null,
        "elapsedMs": 4128,
        "timeoutMs": 4125,
        "maxTokens": 480,
        "promptPayloadSizeLevel": "small",
        "contentLength": 0,
        "responseStructureSummary": null,
        "degradedToScaffold": false,
        "finalDeliveryLevel": null
      }
    ]
  },
  "fastPathUsed": {
    "firstDraft": true,
    "repair": false
  },
  "promptMode": {
    "firstDraft": "long_outline",
    "repair": "repair_patch_long"
  },
  "stageId": {
    "firstDraft": "outline_scaffold",
    "repair": "failed_point_patch"
  },
  "finalDeliveryLevel": {
    "firstDraft": "failed",
    "repair": "failed"
  },
  "degradedToScaffold": {
    "firstDraft": false,
    "repair": false
  },
  "frontendTotalElapsedMs": {
    "firstDraft": 17132,
    "repair": 9631,
    "totalChainEstimate": 38770
  },
  "providerElapsedMs": {
    "firstDraft": 17131,
    "repair": 9630
  },
  "retryUsed": {
    "firstDraft": true,
    "repair": true
  },
  "recoveredByRetry": {
    "firstDraft": false,
    "repair": false
  },
  "coercedDraftOutput": {
    "firstDraft": false,
    "repair": false
  },
  "parseStrategy": {
    "firstDraft": null,
    "repair": null
  },
  "responseStructureSummary": {
    "firstDraft": null,
    "repair": null
  }
}
```

#### 实际正文
```text

```

