# School Safety TR 实时链路压缩后真实前端时延与多主题显化复验 v1

# TR 实时链路压缩后的真实前端时延与多主题显化复验

## 结论
- 项目级结论：dismissal_1m 已不再出现双版本串接，tagCount=3/4 的多主题显化仍然不足，属地内容可见性仍不稳定，weekly_5m / holiday_30m 的前端总耗时尚未形成稳定下降，当前主要阻断仍以 TR timeout 为主。
- 当前主要问题：实时性能
- 最终分桶：{"暂不可交付":6}
- 真实 LLM：是（openai-compatible / ep-20260415000632-9vwdr）
- 同进程最小探针：providerInvoked=true，httpStatus=200，mappedFailureClass=null，contentLength=40
- 与 task_277 对比说明：task_277 未直接记录前端总耗时，本轮使用其 first_draft.elapsedMs + repair.elapsedMs 作为推定基线。

## 样本结果
### T279_A_1m_3themes_hz_g2_generic
- 描述：1m / 3主题 / 杭州 / 小学二年级 / 家长群弱泛请求
- recommendedTheme：traffic_safety
- themeRecommendationPlan.themes：["traffic_safety","fire_emergency_safety","home_safety"]
- generationPlan：{"schemaVersion":"school_safety_generation_plan_v1","packKind":"dismissal_1m","requestedThemeCount":3,"defaultThemeCount":3,"extraThemeCount":0,"defaultContentLength":200,"providedContentLength":200,"derivedMinimumContentLength":200,"effectiveContentLength":200,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":52,"displayMode":"compact_sequence","minSentencesPerTheme":1,"maxSentencesPerTheme":1,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:dismissal_1m","requested_theme_count:3","effective_content_length:200"]}
- first_draft.providerInvoked：true
- first_draft.httpStatus：null
- first_draft.rawFailureClass：timeout
- first_draft.mappedFailureClass：timeout
- first_draft.error：AbortError / This operation was aborted
- first_draft.responseStructureSummary：null
- first_draft.nonEmptyContent：否
- repair.providerInvoked：true
- repair.httpStatus：null
- repair.rawFailureClass：timeout
- repair.mappedFailureClass：timeout
- repair.error：AbortError / This operation was aborted
- repair.responseStructureSummary：null
- repair.nonEmptyContent：否
- frontendElapsedMs：40030
- stageCount：{"first_draft":1,"repair":1}
- stagedExecutionUsed：{"first_draft":false,"repair":false}
- degradedToScaffold：{"first_draft":false,"repair":false}
- 正文可见主题数：0
- 正文可见主题：无
- 正文可见属地内容：否
- 是否仍出现双版本串接：否
- draft-check：fail / missing_required_point、immutable_segment_changed、traffic_action_missing
- 最终分桶：暂不可交付
- 当前最早问题判断：实时性能
- 相比 task_277 推定前端总耗时：增加 16248 ms
- stageSummaries：{"first_draft":[{"stageId":"compose_direct","mode":"short_direct","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":9003,"timeoutMs":9000,"maxTokens":650,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":12004,"timeoutMs":12000,"maxTokens":900,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":8003,"timeoutMs":8000,"maxTokens":720,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":11004,"timeoutMs":11000,"maxTokens":720,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null}]}

#### finalText
```text

```

### T279_B_1m_4themes_hz_g2_expand
- 描述：1m / 4主题 / 杭州 / 小学二年级 / 家长群扩主题请求
- recommendedTheme：traffic_safety
- themeRecommendationPlan.themes：["traffic_safety","fire_emergency_safety","home_safety","activity_sports_safety"]
- generationPlan：{"schemaVersion":"school_safety_generation_plan_v1","packKind":"dismissal_1m","requestedThemeCount":4,"defaultThemeCount":3,"extraThemeCount":1,"defaultContentLength":200,"providedContentLength":200,"derivedMinimumContentLength":300,"effectiveContentLength":300,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":64,"displayMode":"compact_sequence","minSentencesPerTheme":1,"maxSentencesPerTheme":1,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:dismissal_1m","requested_theme_count:4","effective_content_length:300","extra_theme_count:1"]}
- first_draft.providerInvoked：true
- first_draft.httpStatus：null
- first_draft.rawFailureClass：timeout
- first_draft.mappedFailureClass：timeout
- first_draft.error：AbortError / This operation was aborted
- first_draft.responseStructureSummary：null
- first_draft.nonEmptyContent：否
- repair.providerInvoked：true
- repair.httpStatus：null
- repair.rawFailureClass：timeout
- repair.mappedFailureClass：timeout
- repair.error：AbortError / This operation was aborted
- repair.responseStructureSummary：null
- repair.nonEmptyContent：否
- frontendElapsedMs：40023
- stageCount：{"first_draft":1,"repair":1}
- stagedExecutionUsed：{"first_draft":false,"repair":false}
- degradedToScaffold：{"first_draft":false,"repair":false}
- 正文可见主题数：0
- 正文可见主题：无
- 正文可见属地内容：否
- 是否仍出现双版本串接：否
- draft-check：fail / missing_required_point、immutable_segment_changed、traffic_action_missing
- 最终分桶：暂不可交付
- 当前最早问题判断：实时性能
- 相比 task_277 推定前端总耗时：增加 25346 ms
- stageSummaries：{"first_draft":[{"stageId":"compose_direct","mode":"short_direct","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":9002,"timeoutMs":9000,"maxTokens":650,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":12004,"timeoutMs":12000,"maxTokens":900,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":8004,"timeoutMs":8000,"maxTokens":720,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":11004,"timeoutMs":11000,"maxTokens":720,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null}]}

#### finalText
```text

```

### T279_C_5m_5themes_hz_g2_weekly
- 描述：5m / 5主题 / 杭州 / 小学二年级 / 周提醒
- recommendedTheme：home_safety
- themeRecommendationPlan.themes：["home_safety","holiday_travel_safety","traffic_safety","fire_emergency_safety","anti_bullying"]
- generationPlan：{"schemaVersion":"school_safety_generation_plan_v1","packKind":"weekly_5m","requestedThemeCount":5,"defaultThemeCount":5,"extraThemeCount":0,"defaultContentLength":500,"providedContentLength":500,"derivedMinimumContentLength":500,"effectiveContentLength":500,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":91,"displayMode":"ordered_blocks","minSentencesPerTheme":1,"maxSentencesPerTheme":2,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:weekly_5m","requested_theme_count:5","effective_content_length:500"]}
- first_draft.providerInvoked：true
- first_draft.httpStatus：null
- first_draft.rawFailureClass：timeout
- first_draft.mappedFailureClass：timeout
- first_draft.error：AbortError / This operation was aborted
- first_draft.responseStructureSummary：null
- first_draft.nonEmptyContent：否
- repair.providerInvoked：true
- repair.httpStatus：null
- repair.rawFailureClass：timeout
- repair.mappedFailureClass：timeout
- repair.error：AbortError / This operation was aborted
- repair.responseStructureSummary：null
- repair.nonEmptyContent：否
- frontendElapsedMs：52019
- stageCount：{"first_draft":2,"repair":1}
- stagedExecutionUsed：{"first_draft":true,"repair":false}
- degradedToScaffold：{"first_draft":false,"repair":false}
- 正文可见主题数：0
- 正文可见主题：无
- 正文可见属地内容：否
- 是否仍出现双版本串接：否
- draft-check：fail / missing_required_point、immutable_segment_changed、pack_structure_missing、home_guard_boundary_missing、home_followup_missing
- 最终分桶：暂不可交付
- 当前最早问题判断：实时性能
- 相比 task_277 推定前端总耗时：增加 32015 ms
- stageSummaries：{"first_draft":[{"stageId":"outline_scaffold","mode":"medium_outline","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":8001,"timeoutMs":8000,"maxTokens":560,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":13002,"timeoutMs":13000,"maxTokens":900,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":8002,"timeoutMs":8000,"maxTokens":720,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":11001,"timeoutMs":11000,"maxTokens":720,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null}]}

#### finalText
```text

```

### T279_D_30m_7themes_hz_g2_holiday
- 描述：30m / 7主题 / 杭州 / 小学二年级 / 假前提醒
- recommendedTheme：holiday_travel_safety
- themeRecommendationPlan.themes：["holiday_travel_safety","traffic_safety","extreme_weather_general_safety","anti_drowning","fire_emergency_safety","home_safety","food_safety"]
- generationPlan：{"schemaVersion":"school_safety_generation_plan_v1","packKind":"holiday_30m","requestedThemeCount":7,"defaultThemeCount":7,"extraThemeCount":0,"defaultContentLength":1000,"providedContentLength":1000,"derivedMinimumContentLength":1000,"effectiveContentLength":1000,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":136,"displayMode":"module_sections","minSentencesPerTheme":2,"maxSentencesPerTheme":4,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:holiday_30m","requested_theme_count:7","effective_content_length:1000"]}
- first_draft.providerInvoked：true
- first_draft.httpStatus：null
- first_draft.rawFailureClass：timeout
- first_draft.mappedFailureClass：timeout
- first_draft.error：AbortError / This operation was aborted
- first_draft.responseStructureSummary：null
- first_draft.nonEmptyContent：否
- repair.providerInvoked：true
- repair.httpStatus：null
- repair.rawFailureClass：timeout
- repair.mappedFailureClass：timeout
- repair.error：AbortError / This operation was aborted
- repair.responseStructureSummary：null
- repair.nonEmptyContent：否
- frontendElapsedMs：54517
- stageCount：{"first_draft":2,"repair":1}
- stagedExecutionUsed：{"first_draft":true,"repair":false}
- degradedToScaffold：{"first_draft":false,"repair":false}
- 正文可见主题数：0
- 正文可见主题：无
- 正文可见属地内容：否
- 是否仍出现双版本串接：否
- draft-check：fail / missing_required_point、fact_drift、immutable_segment_changed、pack_structure_missing
- 最终分桶：暂不可交付
- 当前最早问题判断：实时性能
- 相比 task_277 推定前端总耗时：增加 33507 ms
- stageSummaries：{"first_draft":[{"stageId":"outline_scaffold","mode":"long_outline","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":7502,"timeoutMs":7500,"maxTokens":620,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":14002,"timeoutMs":14000,"maxTokens":900,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch_long","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":9001,"timeoutMs":9000,"maxTokens":680,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":12002,"timeoutMs":12000,"maxTokens":700,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null}]}

#### finalText
```text

```

### T279_E_fire_protection
- 描述：显式消防保护样本
- recommendedTheme：fire_emergency_safety
- themeRecommendationPlan.themes：["fire_emergency_safety","traffic_safety","home_safety"]
- generationPlan：{"schemaVersion":"school_safety_generation_plan_v1","packKind":"dismissal_1m","requestedThemeCount":3,"defaultThemeCount":3,"extraThemeCount":0,"defaultContentLength":200,"providedContentLength":200,"derivedMinimumContentLength":200,"effectiveContentLength":200,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":52,"displayMode":"compact_sequence","minSentencesPerTheme":1,"maxSentencesPerTheme":1,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:dismissal_1m","requested_theme_count:3","effective_content_length:200"]}
- first_draft.providerInvoked：true
- first_draft.httpStatus：null
- first_draft.rawFailureClass：timeout
- first_draft.mappedFailureClass：timeout
- first_draft.error：AbortError / This operation was aborted
- first_draft.responseStructureSummary：null
- first_draft.nonEmptyContent：否
- repair.providerInvoked：true
- repair.httpStatus：null
- repair.rawFailureClass：timeout
- repair.mappedFailureClass：timeout
- repair.error：AbortError / This operation was aborted
- repair.responseStructureSummary：null
- repair.nonEmptyContent：否
- frontendElapsedMs：52017
- stageCount：{"first_draft":1,"repair":1}
- stagedExecutionUsed：{"first_draft":false,"repair":false}
- degradedToScaffold：{"first_draft":false,"repair":false}
- 正文可见主题数：0
- 正文可见主题：无
- 正文可见属地内容：否
- 是否仍出现双版本串接：否
- draft-check：fail / missing_required_point、immutable_segment_changed、fire_action_missing
- 最终分桶：暂不可交付
- 当前最早问题判断：实时性能
- 相比 task_277 推定前端总耗时：增加 30013 ms
- stageSummaries：{"first_draft":[{"stageId":"compose_direct","mode":"short_direct","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":9001,"timeoutMs":9000,"maxTokens":650,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":12003,"timeoutMs":12000,"maxTokens":900,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":8001,"timeoutMs":8000,"maxTokens":720,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":11002,"timeoutMs":11000,"maxTokens":720,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null}]}

#### finalText
```text

```

### T279_F_weather_holiday_explicit
- 描述：显式天气/假期样本
- recommendedTheme：holiday_travel_safety
- themeRecommendationPlan.themes：["holiday_travel_safety","extreme_weather_general_safety","traffic_safety","home_safety","fire_emergency_safety","anti_drowning","food_safety"]
- generationPlan：{"schemaVersion":"school_safety_generation_plan_v1","packKind":"holiday_30m","requestedThemeCount":7,"defaultThemeCount":7,"extraThemeCount":0,"defaultContentLength":1000,"providedContentLength":1000,"derivedMinimumContentLength":1000,"effectiveContentLength":1000,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":136,"displayMode":"module_sections","minSentencesPerTheme":2,"maxSentencesPerTheme":4,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:holiday_30m","requested_theme_count:7","effective_content_length:1000"]}
- first_draft.providerInvoked：true
- first_draft.httpStatus：null
- first_draft.rawFailureClass：timeout
- first_draft.mappedFailureClass：timeout
- first_draft.error：AbortError / This operation was aborted
- first_draft.responseStructureSummary：null
- first_draft.nonEmptyContent：否
- repair.providerInvoked：true
- repair.httpStatus：null
- repair.rawFailureClass：timeout
- repair.mappedFailureClass：timeout
- repair.error：AbortError / This operation was aborted
- repair.responseStructureSummary：null
- repair.nonEmptyContent：否
- frontendElapsedMs：54515
- stageCount：{"first_draft":2,"repair":1}
- stagedExecutionUsed：{"first_draft":true,"repair":false}
- degradedToScaffold：{"first_draft":false,"repair":false}
- 正文可见主题数：0
- 正文可见主题：无
- 正文可见属地内容：否
- 是否仍出现双版本串接：否
- draft-check：fail / missing_required_point、fact_drift、immutable_segment_changed、pack_structure_missing
- 最终分桶：暂不可交付
- 当前最早问题判断：实时性能
- 相比 task_277 推定前端总耗时：增加 33512 ms
- stageSummaries：{"first_draft":[{"stageId":"outline_scaffold","mode":"long_outline","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":7501,"timeoutMs":7500,"maxTokens":620,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":14002,"timeoutMs":14000,"maxTokens":900,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch_long","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":9003,"timeoutMs":9000,"maxTokens":680,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":12002,"timeoutMs":12000,"maxTokens":700,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null}]}

#### finalText
```text

```

