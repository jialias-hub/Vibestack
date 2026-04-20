# School Safety TR 快路径真实方舟首稿恢复复验 v1

# TR 快路径真实方舟首稿恢复复验

## 项目级结论
- task_286 已用真实方舟验证 TR plain text fast path 对首稿非空率、前端时延与可审正文恢复的实际效果。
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
    "promptPayloadLength": 4919,
    "requestBodyLength": 7140,
    "elapsedMs": 18756
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 2904,
    "requestBodyLength": 4728,
    "elapsedMs": 8003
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
        "elapsedMs": 5253,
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
        "elapsedMs": 4501,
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
    "totalChainEstimate": 26773
  },
  "providerElapsedMs": {
    "firstDraft": 18756,
    "repair": 8003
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
    "promptPayloadLength": 5040,
    "requestBodyLength": 7273,
    "elapsedMs": 18757
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 2907,
    "requestBodyLength": 4731,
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
        "elapsedMs": 5251,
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
        "elapsedMs": 3503,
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
    "firstDraft": 18758,
    "repair": 8005,
    "totalChainEstimate": 26766
  },
  "providerElapsedMs": {
    "firstDraft": 18757,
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
    "promptPayloadLength": 5033,
    "requestBodyLength": 7512,
    "elapsedMs": 15882
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 3386,
    "requestBodyLength": 5367,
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
        "elapsedMs": 6502,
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
        "elapsedMs": 4503,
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
        "elapsedMs": 4877,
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
        "elapsedMs": 4502,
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
        "elapsedMs": 3503,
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
    "firstDraft": 15886,
    "repair": 8005,
    "totalChainEstimate": 35903
  },
  "providerElapsedMs": {
    "firstDraft": 15882,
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
    "promptPayloadLength": 5344,
    "requestBodyLength": 7939,
    "elapsedMs": 17132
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
        "elapsedMs": 5503,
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
    "firstDraft": 17134,
    "repair": 9631,
    "totalChainEstimate": 38771
  },
  "providerElapsedMs": {
    "firstDraft": 17132,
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
    "promptPayloadLength": 4972,
    "requestBodyLength": 7188,
    "elapsedMs": 18755
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 2955,
    "requestBodyLength": 4705,
    "elapsedMs": 8003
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
        "elapsedMs": 3501,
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
    "firstDraft": 18757,
    "repair": 8006,
    "totalChainEstimate": 38772
  },
  "providerElapsedMs": {
    "firstDraft": 18755,
    "repair": 8003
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
    "promptPayloadLength": 5347,
    "requestBodyLength": 7942,
    "elapsedMs": 17132
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 3723,
    "requestBodyLength": 5912,
    "elapsedMs": 9631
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
        "elapsedMs": 5001,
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
        "elapsedMs": 5503,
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
    "firstDraft": 17134,
    "repair": 9631,
    "totalChainEstimate": 38769
  },
  "providerElapsedMs": {
    "firstDraft": 17132,
    "repair": 9631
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

