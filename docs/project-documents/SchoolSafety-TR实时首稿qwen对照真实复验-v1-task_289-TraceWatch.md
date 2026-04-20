# School Safety TR 实时首稿 qwen 对照真实复验 v1

# TR 实时首稿 qwen 对照真实复验

## 项目级结论
- task_289 已完成 TR 实时首稿切回 qwen 后的真实方舟对照复验，并给出与 task_286 的明确对比结论。
- 快路径开关：`plain_text`
- qwen 路由确认：6/7
- 首稿是否恢复非空：否
- plain_text_fast_path 是否真实被使用：6/7
- 相比 task_286 明显改善：0/7
- 相比 task_286 无改善：1/7
- 当前主要问题：TR timeout
- 项目结论：首稿非空样本 0/7；first_draft 触发 plain_text fast path 的样本 6/7；仍出现 timeout 的样本 6/7；相较 task_286 从 0 字恢复首稿的样本 0/7；相较 task_286 timeout 下降的样本 0/7；相较 task_286 明显改善 0/7；相较 task_286 无改善 1/7。
- qwen 首稿主要返回形态：qwen 首稿 6/7 样本返回 HTTP 200 但 body.status=434 且无正文

## 控制说明
- 本轮未额外重跑旧路径，对照基线采用 `task_286` 的同类真实样本诊断摘要。

## 样本明细
### T289_A_1m_3themes_hz_g2_generic
- 描述：dismissal_1m / tagCount=3 / contentLenth=200 / 杭州 / 小学二年级 / 家长群
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- weatherSource：`unavailable`
- qwenRouteConfirmed：`true`
- 初判：仍为 timeout
- 对照分桶：有改善但仍不可交付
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
    "firstDraft": "empty_content",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": null,
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": 200,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 4919,
    "requestBodyLength": 7167,
    "elapsedMs": 213,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 7000,
      "maxTokens": 520,
      "modelRoutingRole": "tr_realtime_model"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model"
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 2904,
    "requestBodyLength": 4728,
    "elapsedMs": 8004,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 4500,
      "maxTokens": 520,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 165,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "ok": false,
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 48,
        "timeoutMs": 7000,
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
    "firstDraft": 216,
    "repair": 8007,
    "totalChainEstimate": 8227
  },
  "providerElapsedMs": {
    "firstDraft": 213,
    "repair": 8004
  },
  "retryUsed": {
    "firstDraft": false,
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
    "firstDraft": {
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
      "responseStatus": "434",
      "incompleteReason": null
    },
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T289_B_1m_4themes_hz_g2_expand
- 描述：dismissal_1m / tagCount=4 / contentLenth=200 / 杭州 / 小学二年级 / 家长群
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- weatherSource：`unavailable`
- qwenRouteConfirmed：`true`
- 初判：仍为 timeout
- 对照分桶：有改善但仍不可交付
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
    "firstDraft": "empty_content",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": null,
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": 200,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 5040,
    "requestBodyLength": 7300,
    "elapsedMs": 216,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 7000,
      "maxTokens": 520,
      "modelRoutingRole": "tr_realtime_model"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model"
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 2907,
    "requestBodyLength": 4731,
    "elapsedMs": 8004,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 4500,
      "maxTokens": 520,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 161,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "ok": false,
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 55,
        "timeoutMs": 7000,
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
    "firstDraft": 216,
    "repair": 8006,
    "totalChainEstimate": 8224
  },
  "providerElapsedMs": {
    "firstDraft": 216,
    "repair": 8004
  },
  "retryUsed": {
    "firstDraft": false,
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
    "firstDraft": {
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
      "responseStatus": "434",
      "incompleteReason": null
    },
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T289_C_5m_5themes_hz_g2_weekly
- 描述：weekly_5m / tagCount=5 / contentLenth=500 / 杭州 / 小学二年级 / 家长群
- recommendedTheme：`home_safety`
- packKind：`weekly_5m`
- weatherSource：`unavailable`
- qwenRouteConfirmed：`true`
- 初判：仍为 timeout
- 对照分桶：有改善但仍不可交付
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
    "firstDraft": "empty_content",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": null,
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": 200,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 5033,
    "requestBodyLength": 7539,
    "elapsedMs": 183,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 4500,
      "maxTokens": 420,
      "modelRoutingRole": "tr_realtime_model"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model"
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 3386,
    "requestBodyLength": 5367,
    "elapsedMs": 8006,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 4500,
      "maxTokens": 520,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 141,
        "timeoutMs": 6500,
        "maxTokens": 300,
        "promptPayloadSizeLevel": "tiny",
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 42,
        "timeoutMs": 4500,
        "maxTokens": 420,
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
    "firstDraft": 184,
    "repair": 8008,
    "totalChainEstimate": 20202
  },
  "providerElapsedMs": {
    "firstDraft": 183,
    "repair": 8006
  },
  "retryUsed": {
    "firstDraft": false,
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
    "firstDraft": {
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
      "responseStatus": "434",
      "incompleteReason": null
    },
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T289_D_30m_7themes_hz_g2_holiday
- 描述：holiday_30m / tagCount=7 / contentLenth=1000 / 杭州 / 小学二年级 / 假前家长群
- recommendedTheme：`holiday_travel_safety`
- packKind：`holiday_30m`
- weatherSource：`unavailable`
- qwenRouteConfirmed：`true`
- 初判：仍为 timeout
- 对照分桶：有改善但仍不可交付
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
    "firstDraft": "empty_content",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": null,
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": 200,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 5344,
    "requestBodyLength": 7966,
    "elapsedMs": 187,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 5000,
      "maxTokens": 520,
      "modelRoutingRole": "tr_realtime_model"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model"
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 3721,
    "requestBodyLength": 5910,
    "elapsedMs": 9630,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 5500,
      "maxTokens": 600,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 146,
        "timeoutMs": 6500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "tiny",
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 41,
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
    "firstDraft": 189,
    "repair": 9631,
    "totalChainEstimate": 21828
  },
  "providerElapsedMs": {
    "firstDraft": 187,
    "repair": 9630
  },
  "retryUsed": {
    "firstDraft": false,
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
    "firstDraft": {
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
      "responseStatus": "434",
      "incompleteReason": null
    },
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T289_E_fire_protection
- 描述：消防保护样本
- recommendedTheme：`fire_emergency_safety`
- packKind：`dismissal_1m`
- weatherSource：`unavailable`
- qwenRouteConfirmed：`true`
- 初判：仍为 timeout
- 对照分桶：有改善但仍不可交付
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
    "firstDraft": "empty_content",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": null,
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": 200,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 4972,
    "requestBodyLength": 7215,
    "elapsedMs": 166,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 7000,
      "maxTokens": 520,
      "modelRoutingRole": "tr_realtime_model"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model"
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 2955,
    "requestBodyLength": 4705,
    "elapsedMs": 8003,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 4500,
      "maxTokens": 520,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 124,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "ok": false,
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 42,
        "timeoutMs": 7000,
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
        "elapsedMs": 3500,
        "timeoutMs": 3500,
        "maxTokens": 416,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 0,
        "responseStructureSummary": null,
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
    "firstDraft": 166,
    "repair": 8004,
    "totalChainEstimate": 20179
  },
  "providerElapsedMs": {
    "firstDraft": 166,
    "repair": 8003
  },
  "retryUsed": {
    "firstDraft": false,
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
    "firstDraft": {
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
      "responseStatus": "434",
      "incompleteReason": null
    },
    "repair": null
  }
}
```

#### 实际正文
```text

```

### T289_F_suzhou_remote
- 描述：苏州异地样本 / dismissal_1m / tagCount=3 / contentLenth=200 / 小学二年级 / 家长群
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- weatherSource：`unavailable`
- qwenRouteConfirmed：`false`
- 初判：仍不可诊断
- 对照分桶：仍不可诊断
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

### T289_G_weather_holiday_explicit
- 描述：天气/假期显式样本
- recommendedTheme：`holiday_travel_safety`
- packKind：`holiday_30m`
- weatherSource：`unavailable`
- qwenRouteConfirmed：`true`
- 初判：仍为 timeout
- 对照分桶：有改善但仍不可交付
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
    "firstDraft": "empty_content",
    "repair": "timeout"
  },
  "errorName": {
    "firstDraft": null,
    "repair": "AbortError"
  },
  "firstDraft": {
    "httpStatus": 200,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 5347,
    "requestBodyLength": 7969,
    "elapsedMs": 199,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
      "model": "qwen3-max",
      "modelName": "qwen3-max",
      "timeoutMs": 5000,
      "maxTokens": 520,
      "modelRoutingRole": "tr_realtime_model"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
    "modelName": "qwen3-max",
    "modelRoutingRole": "tr_realtime_model"
  },
  "repair": {
    "httpStatus": null,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": true,
    "recoveredByRetry": false,
    "promptPayloadLength": 3723,
    "requestBodyLength": 5912,
    "elapsedMs": 9630,
    "requestConfigSummary": {
      "provider": "openai-compatible",
      "model": "ep-20260415000632-9vwdr",
      "modelName": "ep-20260415000632-9vwdr",
      "timeoutMs": 5500,
      "maxTokens": 600,
      "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions"
    },
    "provider": "openai-compatible",
    "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    "modelName": "ep-20260415000632-9vwdr",
    "modelRoutingRole": null
  },
  "stageSummaries": {
    "firstDraft": [
      {
        "stageId": "plain_text_fast_path",
        "mode": "minimal_draft",
        "ok": false,
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 146,
        "timeoutMs": 6500,
        "maxTokens": 600,
        "promptPayloadSizeLevel": "tiny",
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "failureClass": "empty_content",
        "mappedFailureClass": "empty_content",
        "rawFailureClass": "empty_content",
        "providerInvoked": true,
        "transportInvoked": true,
        "httpStatus": 200,
        "elapsedMs": 53,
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
          "responseStatus": "434",
          "incompleteReason": null
        },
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
        "provider": "openai-compatible",
        "apiUrlSummary": "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
        "modelName": "ep-20260415000632-9vwdr",
        "modelRoutingRole": null,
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
    "firstDraft": 201,
    "repair": 9630,
    "totalChainEstimate": 21839
  },
  "providerElapsedMs": {
    "firstDraft": 199,
    "repair": 9630
  },
  "retryUsed": {
    "firstDraft": false,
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
    "firstDraft": {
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
      "responseStatus": "434",
      "incompleteReason": null
    },
    "repair": null
  }
}
```

#### 实际正文
```text

```

