# School Safety TR 分层降级后真实链路价值复验 v1

# TR 分层降级后真实链路价值复验

## 结论
- task_282 用真实链路验证 task_281 后的前端时延、非空率、分层降级，以及 Pack 资产是否真正转化为正文层价值。本轮真实结果不好：timeout 未下降，first_draft 未稳定非空，scaffold_draft / patch_failed_but_first_draft_usable 未在真实样本里形成可审正文；因此当前还不能证明 TAD OS 明显优于业务自己直连 Prompt。主要问题仍应继续定位 TR 执行层，而不是先回头改 School Pack 或属地包资产结构。
- 分桶：`{"暂不可交付":7}`
- 价值判断分布：`{"不可交付":7}`
- 当前主要问题：`TR timeout / 首稿未生成`

## 三个核心问题
- TR timeout 是否下降：否。0/6 个 task_279 对照样本出现 timeout 下降或形态分化；当前仍有 6/7 个样本 first_draft 或 repair 为 timeout。
- 首稿是否稳定非空：否。firstDraft.contentLength > 0 的样本为 0/7。
- 最终正文是否体现 TAD OS 价值：否。7 组样本均未拿到可审正文，Pack 资产、generationPlan、themeRecommendationPlan、属地包与业务 Prompt 都没有形成正文层价值。

## 汇总表
| 样本 | recommendedTheme | firstDraft.failure | firstDraft.contentLength | repair.failure | repair.contentLength | firstDraft.finalDeliveryLevel | repair.finalDeliveryLevel | 价值判断 | 分桶 |
| --- | --- | --- | ---: | --- | ---: | --- | --- | --- | --- |
| `T282_A_1m_3themes_hz_g2_generic` | `traffic_safety` | `timeout` | `0` | `timeout` | `0` | `failed` | `failed` | `不可交付` | `暂不可交付` |
| `T282_B_1m_4themes_hz_g2_expand` | `traffic_safety` | `timeout` | `0` | `timeout` | `0` | `failed` | `failed` | `不可交付` | `暂不可交付` |
| `T282_C_5m_5themes_hz_g2_weekly` | `home_safety` | `timeout` | `0` | `timeout` | `0` | `failed` | `failed` | `不可交付` | `暂不可交付` |
| `T282_D_30m_7themes_hz_g2_holiday` | `holiday_travel_safety` | `timeout` | `0` | `timeout` | `0` | `failed` | `failed` | `不可交付` | `暂不可交付` |
| `T282_E_fire_protection` | `fire_emergency_safety` | `timeout` | `0` | `timeout` | `0` | `failed` | `failed` | `不可交付` | `暂不可交付` |
| `T282_F_weather_holiday_explicit` | `holiday_travel_safety` | `timeout` | `0` | `timeout` | `0` | `failed` | `failed` | `不可交付` | `暂不可交付` |
| `T282_G_1m_3themes_suzhou_g2_generic` | `traffic_safety` | `missing_execution` | `0` | `missing_execution` | `0` | `null` | `null` | `不可交付` | `暂不可交付` |

## 样本明细
### T282_A_1m_3themes_hz_g2_generic
- 描述：dismissal_1m / tagCount=3 / contentLenth=200 / 杭州 / 小学二年级 / 家长群提醒
- providerInvoked：{"firstDraft":true,"repair":true}
- mappedFailureClass：{"firstDraft":"timeout","repair":"timeout"}
- errorName：{"firstDraft":"AbortError","repair":"AbortError"}
- firstDraft.contentLength：`0`
- repair.contentLength：`0`
- degradedToScaffold：{"firstDraft":false,"repair":false}
- finalDeliveryLevel：{"firstDraft":"failed","repair":"failed"}
- frontendTotalElapsedMs：{"firstDraft":12256,"repair":8004,"totalChainEstimate":20263}
- providerElapsedMs：{"firstDraft":12252,"repair":8002}
- retryUsed：{"firstDraft":true,"repair":true}
- recoveredByRetry：{"firstDraft":false,"repair":false}
- stageSummaries：`{"firstDraft":[{"stageId":"compose_direct","mode":"short_direct","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":7001,"timeoutMs":7000,"maxTokens":520,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":5251,"timeoutMs":5250,"maxTokens":426,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":4501,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":3501,"timeoutMs":3500,"maxTokens":416,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}]}`
- 格式合规：{"firstLineIsBracketedTopic":false,"topicLengthWithin15":true,"noExtraExplanation":true}
- 业务 Prompt 执行：{"usesDatetime":false,"usesAppellation":false,"reflectsGrade":false,"reflectsScene":false,"nearOrWithinContentLength":true,"hasSafetyClosure":false,"actualLength":0,"targetLength":200}
- 多主题显化：{"plannedThemeCount":3,"visibleThemeCount":0,"missingThemes":["traffic_safety","fire_emergency_safety","home_safety"],"suckedByRecommendedThemeSingleTheme":true}
- 属地包显化：{"basicLocalityAnchorVisible":false,"anchorHits":[],"localityRiskExpressionVisible":false,"regionThemeTimeWindowDifferenceVisible":false,"nationallyGenericOnly":false}
- 学段适配：{"explicitlyFitsGrade2":false,"hasLowerGradeBehaviorBoundary":false,"avoidsAdultLikeAbstractness":true}
- 家长群适配：{"speaksToParents":false,"includesGuardianResponsibility":false,"notDirectlyTalkingOnlyToStudents":true}
- 对照判断：`不可交付`
- 判断依据：没有稳定拿到可审正文，当前还不能谈正文层价值。

#### 实际正文
```text

```

### T282_B_1m_4themes_hz_g2_expand
- 描述：dismissal_1m / tagCount=4 / contentLenth=200 / 杭州 / 小学二年级 / 家长群提醒
- providerInvoked：{"firstDraft":true,"repair":true}
- mappedFailureClass：{"firstDraft":"timeout","repair":"timeout"}
- errorName：{"firstDraft":"AbortError","repair":"AbortError"}
- firstDraft.contentLength：`0`
- repair.contentLength：`0`
- degradedToScaffold：{"firstDraft":false,"repair":false}
- finalDeliveryLevel：{"firstDraft":"failed","repair":"failed"}
- frontendTotalElapsedMs：{"firstDraft":12256,"repair":8007,"totalChainEstimate":20265}
- providerElapsedMs：{"firstDraft":12254,"repair":8005}
- retryUsed：{"firstDraft":true,"repair":true}
- recoveredByRetry：{"firstDraft":false,"repair":false}
- stageSummaries：`{"firstDraft":[{"stageId":"compose_direct","mode":"short_direct","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":7002,"timeoutMs":7000,"maxTokens":520,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":5252,"timeoutMs":5250,"maxTokens":426,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":4503,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":3502,"timeoutMs":3500,"maxTokens":416,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}]}`
- 格式合规：{"firstLineIsBracketedTopic":false,"topicLengthWithin15":true,"noExtraExplanation":true}
- 业务 Prompt 执行：{"usesDatetime":false,"usesAppellation":false,"reflectsGrade":false,"reflectsScene":false,"nearOrWithinContentLength":true,"hasSafetyClosure":false,"actualLength":0,"targetLength":200}
- 多主题显化：{"plannedThemeCount":4,"visibleThemeCount":0,"missingThemes":["traffic_safety","fire_emergency_safety","home_safety","activity_sports_safety"],"suckedByRecommendedThemeSingleTheme":true}
- 属地包显化：{"basicLocalityAnchorVisible":false,"anchorHits":[],"localityRiskExpressionVisible":false,"regionThemeTimeWindowDifferenceVisible":false,"nationallyGenericOnly":false}
- 学段适配：{"explicitlyFitsGrade2":false,"hasLowerGradeBehaviorBoundary":false,"avoidsAdultLikeAbstractness":true}
- 家长群适配：{"speaksToParents":false,"includesGuardianResponsibility":false,"notDirectlyTalkingOnlyToStudents":true}
- 对照判断：`不可交付`
- 判断依据：没有稳定拿到可审正文，当前还不能谈正文层价值。

#### 实际正文
```text

```

### T282_C_5m_5themes_hz_g2_weekly
- 描述：weekly_5m / tagCount=5 / contentLenth=500 / 杭州 / 小学二年级 / 家长群提醒
- providerInvoked：{"firstDraft":true,"repair":true}
- mappedFailureClass：{"firstDraft":"timeout","repair":"timeout"}
- errorName：{"firstDraft":"AbortError","repair":"AbortError"}
- firstDraft.contentLength：`0`
- repair.contentLength：`0`
- degradedToScaffold：{"firstDraft":false,"repair":false}
- finalDeliveryLevel：{"firstDraft":"failed","repair":"failed"}
- frontendTotalElapsedMs：{"firstDraft":9382,"repair":8006,"totalChainEstimate":29400}
- providerElapsedMs：{"firstDraft":9379,"repair":8005}
- retryUsed：{"firstDraft":true,"repair":true}
- recoveredByRetry：{"firstDraft":false,"repair":false}
- stageSummaries：`{"firstDraft":[{"stageId":"outline_scaffold","mode":"medium_outline","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":4501,"timeoutMs":4500,"maxTokens":420,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":4878,"timeoutMs":4875,"maxTokens":508,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":4502,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":3503,"timeoutMs":3500,"maxTokens":416,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}]}`
- 格式合规：{"firstLineIsBracketedTopic":false,"topicLengthWithin15":true,"noExtraExplanation":true}
- 业务 Prompt 执行：{"usesDatetime":false,"usesAppellation":false,"reflectsGrade":false,"reflectsScene":false,"nearOrWithinContentLength":true,"hasSafetyClosure":false,"actualLength":0,"targetLength":500}
- 多主题显化：{"plannedThemeCount":5,"visibleThemeCount":0,"missingThemes":["home_safety","holiday_travel_safety","traffic_safety","fire_emergency_safety","anti_bullying"],"suckedByRecommendedThemeSingleTheme":true}
- 属地包显化：{"basicLocalityAnchorVisible":false,"anchorHits":[],"localityRiskExpressionVisible":false,"regionThemeTimeWindowDifferenceVisible":false,"nationallyGenericOnly":false}
- 学段适配：{"explicitlyFitsGrade2":false,"hasLowerGradeBehaviorBoundary":false,"avoidsAdultLikeAbstractness":true}
- 家长群适配：{"speaksToParents":false,"includesGuardianResponsibility":false,"notDirectlyTalkingOnlyToStudents":true}
- 对照判断：`不可交付`
- 判断依据：没有稳定拿到可审正文，当前还不能谈正文层价值。

#### 实际正文
```text

```

### T282_D_30m_7themes_hz_g2_holiday
- 描述：holiday_30m / tagCount=7 / contentLenth=1000 / 杭州 / 小学二年级 / 假前家长群提醒
- providerInvoked：{"firstDraft":true,"repair":true}
- mappedFailureClass：{"firstDraft":"timeout","repair":"timeout"}
- errorName：{"firstDraft":"AbortError","repair":"AbortError"}
- firstDraft.contentLength：`0`
- repair.contentLength：`0`
- degradedToScaffold：{"firstDraft":false,"repair":false}
- finalDeliveryLevel：{"firstDraft":"failed","repair":"failed"}
- frontendTotalElapsedMs：{"firstDraft":10632,"repair":9631,"totalChainEstimate":32269}
- providerElapsedMs：{"firstDraft":10631,"repair":9630}
- retryUsed：{"firstDraft":true,"repair":true}
- recoveredByRetry：{"firstDraft":false,"repair":false}
- stageSummaries：`{"firstDraft":[{"stageId":"outline_scaffold","mode":"long_outline","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":5003,"timeoutMs":5000,"maxTokens":520,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":5628,"timeoutMs":5625,"maxTokens":508,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch_long","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":5502,"timeoutMs":5500,"maxTokens":600,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":4128,"timeoutMs":4125,"maxTokens":480,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}]}`
- 格式合规：{"firstLineIsBracketedTopic":false,"topicLengthWithin15":true,"noExtraExplanation":true}
- 业务 Prompt 执行：{"usesDatetime":false,"usesAppellation":false,"reflectsGrade":false,"reflectsScene":false,"nearOrWithinContentLength":true,"hasSafetyClosure":false,"actualLength":0,"targetLength":1000}
- 多主题显化：{"plannedThemeCount":7,"visibleThemeCount":0,"missingThemes":["holiday_travel_safety","traffic_safety","extreme_weather_general_safety","anti_drowning","fire_emergency_safety","home_safety","food_safety"],"suckedByRecommendedThemeSingleTheme":true}
- 属地包显化：{"basicLocalityAnchorVisible":false,"anchorHits":[],"localityRiskExpressionVisible":false,"regionThemeTimeWindowDifferenceVisible":false,"nationallyGenericOnly":false}
- 学段适配：{"explicitlyFitsGrade2":false,"hasLowerGradeBehaviorBoundary":false,"avoidsAdultLikeAbstractness":true}
- 家长群适配：{"speaksToParents":false,"includesGuardianResponsibility":false,"notDirectlyTalkingOnlyToStudents":true}
- 对照判断：`不可交付`
- 判断依据：没有稳定拿到可审正文，当前还不能谈正文层价值。

#### 实际正文
```text

```

### T282_E_fire_protection
- 描述：显式消防保护样本
- providerInvoked：{"firstDraft":true,"repair":true}
- mappedFailureClass：{"firstDraft":"timeout","repair":"timeout"}
- errorName：{"firstDraft":"AbortError","repair":"AbortError"}
- firstDraft.contentLength：`0`
- repair.contentLength：`0`
- degradedToScaffold：{"firstDraft":false,"repair":false}
- finalDeliveryLevel：{"firstDraft":"failed","repair":"failed"}
- frontendTotalElapsedMs：{"firstDraft":12262,"repair":8007,"totalChainEstimate":32284}
- providerElapsedMs：{"firstDraft":12257,"repair":8004}
- retryUsed：{"firstDraft":true,"repair":true}
- recoveredByRetry：{"firstDraft":false,"repair":false}
- stageSummaries：`{"firstDraft":[{"stageId":"compose_direct","mode":"short_direct","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":7004,"timeoutMs":7000,"maxTokens":520,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":5253,"timeoutMs":5250,"maxTokens":426,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":4501,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":3503,"timeoutMs":3500,"maxTokens":416,"promptPayloadSizeLevel":"tiny","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}]}`
- 格式合规：{"firstLineIsBracketedTopic":false,"topicLengthWithin15":true,"noExtraExplanation":true}
- 业务 Prompt 执行：{"usesDatetime":false,"usesAppellation":false,"reflectsGrade":false,"reflectsScene":false,"nearOrWithinContentLength":true,"hasSafetyClosure":false,"actualLength":0,"targetLength":200}
- 多主题显化：{"plannedThemeCount":3,"visibleThemeCount":0,"missingThemes":["fire_emergency_safety","traffic_safety","home_safety"],"suckedByRecommendedThemeSingleTheme":true}
- 属地包显化：{"basicLocalityAnchorVisible":false,"anchorHits":[],"localityRiskExpressionVisible":false,"regionThemeTimeWindowDifferenceVisible":false,"nationallyGenericOnly":false}
- 学段适配：{"explicitlyFitsGrade2":false,"hasLowerGradeBehaviorBoundary":false,"avoidsAdultLikeAbstractness":true}
- 家长群适配：{"speaksToParents":false,"includesGuardianResponsibility":false,"notDirectlyTalkingOnlyToStudents":true}
- 对照判断：`不可交付`
- 判断依据：没有稳定拿到可审正文，当前还不能谈正文层价值。

#### 实际正文
```text

```

### T282_F_weather_holiday_explicit
- 描述：显式天气/假期样本
- providerInvoked：{"firstDraft":true,"repair":true}
- mappedFailureClass：{"firstDraft":"timeout","repair":"timeout"}
- errorName：{"firstDraft":"AbortError","repair":"AbortError"}
- firstDraft.contentLength：`0`
- repair.contentLength：`0`
- degradedToScaffold：{"firstDraft":false,"repair":false}
- finalDeliveryLevel：{"firstDraft":"failed","repair":"failed"}
- frontendTotalElapsedMs：{"firstDraft":10633,"repair":9631,"totalChainEstimate":32275}
- providerElapsedMs：{"firstDraft":10630,"repair":9629}
- retryUsed：{"firstDraft":true,"repair":true}
- recoveredByRetry：{"firstDraft":false,"repair":false}
- stageSummaries：`{"firstDraft":[{"stageId":"outline_scaffold","mode":"long_outline","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":5003,"timeoutMs":5000,"maxTokens":520,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":5627,"timeoutMs":5625,"maxTokens":508,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}],"repair":[{"stageId":"failed_point_patch","mode":"repair_patch_long","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":5502,"timeoutMs":5500,"maxTokens":600,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null},{"stageId":"timeout_retry","mode":"retry_compact","ok":false,"failureClass":"timeout","mappedFailureClass":"timeout","rawFailureClass":"timeout","providerInvoked":true,"transportInvoked":true,"httpStatus":null,"elapsedMs":4127,"timeoutMs":4125,"maxTokens":480,"promptPayloadSizeLevel":"small","contentLength":0,"responseStructureSummary":null,"degradedToScaffold":false,"finalDeliveryLevel":null}]}`
- 格式合规：{"firstLineIsBracketedTopic":false,"topicLengthWithin15":true,"noExtraExplanation":true}
- 业务 Prompt 执行：{"usesDatetime":false,"usesAppellation":false,"reflectsGrade":false,"reflectsScene":false,"nearOrWithinContentLength":true,"hasSafetyClosure":false,"actualLength":0,"targetLength":1000}
- 多主题显化：{"plannedThemeCount":7,"visibleThemeCount":0,"missingThemes":["holiday_travel_safety","extreme_weather_general_safety","traffic_safety","home_safety","fire_emergency_safety","anti_drowning","food_safety"],"suckedByRecommendedThemeSingleTheme":true}
- 属地包显化：{"basicLocalityAnchorVisible":false,"anchorHits":[],"localityRiskExpressionVisible":false,"regionThemeTimeWindowDifferenceVisible":false,"nationallyGenericOnly":false}
- 学段适配：{"explicitlyFitsGrade2":false,"hasLowerGradeBehaviorBoundary":false,"avoidsAdultLikeAbstractness":true}
- 家长群适配：{"speaksToParents":false,"includesGuardianResponsibility":false,"notDirectlyTalkingOnlyToStudents":true}
- 对照判断：`不可交付`
- 判断依据：没有稳定拿到可审正文，当前还不能谈正文层价值。

#### 实际正文
```text

```

### T282_G_1m_3themes_suzhou_g2_generic
- 描述：异地样本 / dismissal_1m / tagCount=3 / contentLenth=200 / 苏州 / 小学二年级 / 家长群提醒
- providerInvoked：{"firstDraft":false,"repair":false}
- mappedFailureClass：{"firstDraft":"missing_execution","repair":"missing_execution"}
- errorName：{"firstDraft":null,"repair":null}
- firstDraft.contentLength：`0`
- repair.contentLength：`0`
- degradedToScaffold：{"firstDraft":false,"repair":false}
- finalDeliveryLevel：{"firstDraft":null,"repair":null}
- frontendTotalElapsedMs：{"firstDraft":null,"repair":null,"totalChainEstimate":null}
- providerElapsedMs：{"firstDraft":null,"repair":null}
- retryUsed：{"firstDraft":false,"repair":false}
- recoveredByRetry：{"firstDraft":false,"repair":false}
- stageSummaries：`{"firstDraft":[],"repair":[]}`
- 格式合规：{"firstLineIsBracketedTopic":false,"topicLengthWithin15":true,"noExtraExplanation":true}
- 业务 Prompt 执行：{"usesDatetime":false,"usesAppellation":false,"reflectsGrade":false,"reflectsScene":false,"nearOrWithinContentLength":true,"hasSafetyClosure":false,"actualLength":0,"targetLength":200}
- 多主题显化：{"plannedThemeCount":3,"visibleThemeCount":0,"missingThemes":["traffic_safety","fire_emergency_safety","home_safety"],"suckedByRecommendedThemeSingleTheme":true}
- 属地包显化：{"basicLocalityAnchorVisible":false,"anchorHits":[],"localityRiskExpressionVisible":false,"regionThemeTimeWindowDifferenceVisible":false,"nationallyGenericOnly":true}
- 学段适配：{"explicitlyFitsGrade2":false,"hasLowerGradeBehaviorBoundary":false,"avoidsAdultLikeAbstractness":true}
- 家长群适配：{"speaksToParents":false,"includesGuardianResponsibility":false,"notDirectlyTalkingOnlyToStudents":true}
- 对照判断：`不可交付`
- 判断依据：没有稳定拿到可审正文，当前还不能谈正文层价值。

#### 实际正文
```text

```


## 下一步建议
- 继续修 TR：优先确认 task_281 的分层降级为什么在真实方舟下没有把 scaffold_draft 或 patch_failed_but_first_draft_usable 转成可审正文；在首稿非空率恢复之前，不建议重做 Pack -> TR 成稿约束或属地包资产结构。
