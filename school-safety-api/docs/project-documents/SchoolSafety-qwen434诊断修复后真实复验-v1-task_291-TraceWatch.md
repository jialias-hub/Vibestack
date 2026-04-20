# School Safety qwen 434 诊断修复后真实复验 v1

# qwen 434 诊断修复后真实复验

## 项目级结论
- task_291 已完成 qwen 434 诊断修复后的真实复验，并明确区分了 provider 业务错误、协议适配问题与真实首稿恢复情况。
- 最小探针：httpStatus=200，rawProviderStatus=null，providerErrorCategory=null
- qwen 路由确认：2/2
- qwen 434 是否仍出现：否
- 首稿是否恢复非空：是
- repair 是否仍被 timeout 影响：否
- 相比 task_289 明显改善：2/2
- 相比 task_289 无改善：0/2
- 当前主要问题：仍不可诊断
- 项目结论：首稿非空样本 2/2；仍返回 434 的样本 0/2；provider_business_error 样本 0/2；provider_protocol_error 样本 0/2；仍出现 timeout 的样本 0/2；相较 task_289 从 0 字恢复首稿的样本 2/2；相较 task_289 timeout 下降的样本 2/2；相较 task_289 明显改善 2/2；相较 task_289 无改善 0/2。
- qwen 首稿主要返回形态：未观察到稳定的 qwen 特征返回形态

## 最小探针
```json
{
  "httpStatus": 200,
  "topLevelKeys": [
    "choices",
    "created",
    "id",
    "model",
    "object",
    "usage"
  ],
  "rawProviderStatus": null,
  "rawProviderMsg": null,
  "providerErrorCode": null,
  "providerErrorCategory": null,
  "responsePattern": "chat_completions",
  "contentLength": 2,
  "provider": "openai-compatible",
  "apiUrlSummary": "https://apis.iflow.cn/v1/chat/completions",
  "modelName": "qwen3-max"
}
```

## 对照说明
- 对照基线采用 `task_289` 的同类真实样本诊断结果，不额外重跑旧版 qwen 诊断脚本。

## 样本明细
### T291_A_1m_3themes_hz_g2_generic
- 描述：dismissal_1m / tagCount=3 / contentLenth=200 / 杭州 / 小学二年级 / 家长群
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- weatherSource：`api_primary`
- qwenRouteConfirmed：`true`
- 初判：首稿恢复且可审
- 对照分桶：明显优于 task_289
- 诊断分桶：首稿恢复
- 最终分桶：`暂不可交付`
- draft-check：`fail`
- quality 初判：`{"firstLineIsBracketedTopic":false,"reflectsTagCount":false,"visibleThemeCount":1,"plannedThemeCount":3,"reflectsContentLength":true,"actualLength":130,"targetLength":200,"reflectsLocality":true,"localityHits":["校门口","路口","接送","放学路上"],"reflectsGrade":true,"reflectsParentGroupScene":true,"looksLikeDirectPrompt":false,"canEnterNextRuleReinforcement":true}`
- 纯文本包装：是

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
    "firstDraft": null,
    "repair": "provider_request_error"
  },
  "errorName": {
    "firstDraft": null,
    "repair": null
  },
  "firstDraft": {
    "httpStatus": 200,
    "contentLength": 139,
    "nonEmptyContent": true,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 751,
    "requestBodyLength": 1198,
    "elapsedMs": 3405,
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
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "providerErrorCode": null,
    "providerErrorCategory": null,
    "rawBodyKeys": [],
    "responsePattern": "chat_completions"
  },
  "repair": {
    "httpStatus": 401,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 3073,
    "requestBodyLength": 4907,
    "elapsedMs": 39,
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
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "providerErrorCode": null,
    "providerErrorCategory": null,
    "rawBodyKeys": [],
    "responsePattern": null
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
        "elapsedMs": 3405,
        "timeoutMs": 6500,
        "maxTokens": 220,
        "promptPayloadSizeLevel": "tiny",
        "contentLength": 139,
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
        "elapsedMs": 39,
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
  },
  "fastPathUsed": {
    "firstDraft": true,
    "repair": false
  },
  "promptMode": {
    "firstDraft": "minimal_draft",
    "repair": "repair_patch"
  },
  "stageId": {
    "firstDraft": "plain_text_fast_path",
    "repair": "failed_point_patch"
  },
  "finalDeliveryLevel": {
    "firstDraft": "full_draft",
    "repair": "patch_failed_but_first_draft_usable"
  },
  "degradedToScaffold": {
    "firstDraft": false,
    "repair": false
  },
  "frontendTotalElapsedMs": {
    "firstDraft": 3406,
    "repair": 40,
    "totalChainEstimate": 3452
  },
  "providerElapsedMs": {
    "firstDraft": 3405,
    "repair": 39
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
    "firstDraft": true,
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
    "repair": null
  }
}
```

#### 正文样例
```json
{
  "title": "安全小提醒，请家长和孩子一起做到",
  "body": "各位家长：；请提醒孩子在校门口和路口慢一点，不追跑、不扎堆，按约定地点等候接送。走路或骑车时注意来往车辆，不打人、不推人、不骂人、不起外号。放学路上经过人多或临水区域要格外小心。家长接送时也请别挤别抢，有序等候，为孩子做好榜样。",
  "rawTextPreview500": "安全小提醒，请家长和孩子一起做到\n各位家长：；请提醒孩子在校门口和路口慢一点，不追跑、不扎堆，按约定地点等候接送。走路或骑车时注意来往车辆，不打人、不推人、不骂人、不起外号。放学路上经过人多或临水区域要格外小心。家长接送时也请别挤别抢，有序等候，为孩子做好榜样。",
  "wrappedFromPlainText": true
}
```

#### 实际正文
```text
安全小提醒，请家长和孩子一起做到
各位家长：；请提醒孩子在校门口和路口慢一点，不追跑、不扎堆，按约定地点等候接送。走路或骑车时注意来往车辆，不打人、不推人、不骂人、不起外号。放学路上经过人多或临水区域要格外小心。家长接送时也请别挤别抢，有序等候，为孩子做好榜样。
```

### T291_B_1m_4themes_hz_g2_expand
- 描述：dismissal_1m / tagCount=4 / contentLenth=200 / 杭州 / 小学二年级 / 家长群
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- weatherSource：`api_primary`
- qwenRouteConfirmed：`true`
- 初判：首稿恢复且可审
- 对照分桶：明显优于 task_289
- 诊断分桶：首稿恢复
- 最终分桶：`暂不可交付`
- draft-check：`fail`
- quality 初判：`{"firstLineIsBracketedTopic":false,"reflectsTagCount":true,"visibleThemeCount":3,"plannedThemeCount":4,"reflectsContentLength":true,"actualLength":132,"targetLength":200,"reflectsLocality":true,"localityHits":["校门口","路口","接送","放学路上"],"reflectsGrade":true,"reflectsParentGroupScene":true,"looksLikeDirectPrompt":false,"canEnterNextRuleReinforcement":true}`
- 纯文本包装：是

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
    "firstDraft": null,
    "repair": "provider_request_error"
  },
  "errorName": {
    "firstDraft": null,
    "repair": null
  },
  "firstDraft": {
    "httpStatus": 200,
    "contentLength": 141,
    "nonEmptyContent": true,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 765,
    "requestBodyLength": 1212,
    "elapsedMs": 3503,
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
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "providerErrorCode": null,
    "providerErrorCategory": null,
    "rawBodyKeys": [],
    "responsePattern": "chat_completions"
  },
  "repair": {
    "httpStatus": 401,
    "contentLength": 0,
    "nonEmptyContent": false,
    "retryUsed": false,
    "recoveredByRetry": false,
    "promptPayloadLength": 3078,
    "requestBodyLength": 4912,
    "elapsedMs": 39,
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
    "rawProviderStatus": null,
    "rawProviderMsg": null,
    "providerErrorCode": null,
    "providerErrorCategory": null,
    "rawBodyKeys": [],
    "responsePattern": null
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
        "elapsedMs": 3503,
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
        "elapsedMs": 39,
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
  },
  "fastPathUsed": {
    "firstDraft": true,
    "repair": false
  },
  "promptMode": {
    "firstDraft": "minimal_draft",
    "repair": "repair_patch"
  },
  "stageId": {
    "firstDraft": "plain_text_fast_path",
    "repair": "failed_point_patch"
  },
  "finalDeliveryLevel": {
    "firstDraft": "full_draft",
    "repair": "patch_failed_but_first_draft_usable"
  },
  "degradedToScaffold": {
    "firstDraft": false,
    "repair": false
  },
  "frontendTotalElapsedMs": {
    "firstDraft": 3504,
    "repair": 41,
    "totalChainEstimate": 3546
  },
  "providerElapsedMs": {
    "firstDraft": 3503,
    "repair": 39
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
    "firstDraft": true,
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
    "repair": null
  }
}
```

#### 正文样例
```json
{
  "title": "二年级安全提醒，请家长和孩子一起做到",
  "body": "各位家长：；请提醒孩子在校门口、路口和放学路上慢一点，不挤不抢；接送时按约定地点等候，不在校门口追跑扎堆。课间活动不打人、不推人、不骂人、不起外号。居家注意用电用火安全，遇紧急情况听从老师指挥有序疏散。安全靠大家，感谢您的配合！",
  "rawTextPreview500": "二年级安全提醒，请家长和孩子一起做到\n各位家长：；请提醒孩子在校门口、路口和放学路上慢一点，不挤不抢；接送时按约定地点等候，不在校门口追跑扎堆。课间活动不打人、不推人、不骂人、不起外号。居家注意用电用火安全，遇紧急情况听从老师指挥有序疏散。安全靠大家，感谢您的配合！",
  "wrappedFromPlainText": true
}
```

#### 实际正文
```text
二年级安全提醒，请家长和孩子一起做到
各位家长：；请提醒孩子在校门口、路口和放学路上慢一点，不挤不抢；接送时按约定地点等候，不在校门口追跑扎堆。课间活动不打人、不推人、不骂人、不起外号。居家注意用电用火安全，遇紧急情况听从老师指挥有序疏散。安全靠大家，感谢您的配合！
```

