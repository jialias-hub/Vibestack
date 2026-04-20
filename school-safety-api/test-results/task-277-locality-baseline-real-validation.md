# 属地包降权后的真实链路复验

## 结论
- 项目级结论：task_276 之后，推荐方向已真实扭正一部分：1m 两个弱泛样本都不再主落 anti_bullying，而是转到 traffic_safety。属地内容已开始进入正文：1m 两个样本都出现了“放学路上”“接送”等属地 guidance 可见词。但 tagCount=3/4 的多主题计划还没有真实显化成多主题正文，当前可见主题数都只有 1。weekly_5m / holiday_30m 仍主要卡在 TR timeout。此外，1m 的 4 主题样本虽然达到受控交付，但仍出现了上下两个提醒串接。
- 分桶：`{"暂不可交付":5,"受控交付":1}`
- 真实 LLM：是（`openai-compatible` / `ep-20260415000632-9vwdr`）

## 核心判断
- 1m 弱泛请求是否不再默认主落 anti_bullying：是
- tagCount=3/4 的多主题计划是否开始真实显化：否
- 属地内容是否开始在正文中真实出现：是
- weekly_5m / holiday_30m 是否仍主要卡在 TR timeout：是

## 样本明细
### T277_A_1m_3themes_hz_g2_generic
- 描述：1m / 3主题 / 杭州 / 小学二年级 / 家长群弱泛请求
- recommendedTheme：`traffic_safety`
- themeRecommendationPlan.themes：`["traffic_safety","fire_emergency_safety","home_safety"]`
- generationPlan：`{"schemaVersion":"school_safety_generation_plan_v1","packKind":"dismissal_1m","requestedThemeCount":3,"defaultThemeCount":3,"extraThemeCount":0,"defaultContentLength":200,"providedContentLength":200,"derivedMinimumContentLength":200,"effectiveContentLength":200,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":52,"displayMode":"compact_sequence","minSentencesPerTheme":1,"maxSentencesPerTheme":1,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:dismissal_1m","requested_theme_count:3","effective_content_length:200"]}`
- first_draft 是否非空：否
- 正文里可见主题数：`1`
- 正文里可见属地内容：是（接送、放学路上）
- 是否仍出现上下两个提醒/双版本串接：否
- 最终 draft-check 问题类型：`missing_required_point`
- 最终分桶：`暂不可交付`

#### 实际生成内容
```text
交通安全提醒
各位家长好~今天放学路上车流量大，提醒娃过马路走斑马线，不抢行不横穿，路上和同学相处别推搡打闹，家长记得按约定地点接送哦，辛苦大家配合啦~
```

### T277_B_1m_4themes_hz_g2_expand
- 描述：1m / 4主题 / 杭州 / 小学二年级 / 家长群扩主题请求
- recommendedTheme：`traffic_safety`
- themeRecommendationPlan.themes：`["traffic_safety","fire_emergency_safety","home_safety","activity_sports_safety"]`
- generationPlan：`{"schemaVersion":"school_safety_generation_plan_v1","packKind":"dismissal_1m","requestedThemeCount":4,"defaultThemeCount":3,"extraThemeCount":1,"defaultContentLength":200,"providedContentLength":200,"derivedMinimumContentLength":300,"effectiveContentLength":300,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":64,"displayMode":"compact_sequence","minSentencesPerTheme":1,"maxSentencesPerTheme":1,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:dismissal_1m","requested_theme_count:4","effective_content_length:300","extra_theme_count:1"]}`
- first_draft 是否非空：是
- 正文里可见主题数：`1`
- 正文里可见属地内容：是（接送、放学路上）
- 是否仍出现上下两个提醒/双版本串接：是
- 最终 draft-check 问题类型：无
- 最终分桶：`受控交付`

#### 实际生成内容
```text
交通安全提醒
各位家长好~今天放学路上车流较多，提醒孩子们过马路走斑马线，不抢行不横穿；请大家按约定接送点和路线等候，看好自家孩子，避免走散，平安往返哦。
交通安全提醒
过马路走斑马线，不抢行不横穿；按约定接送点和路线走
```

### T277_C_5m_5themes_hz_g2_weekly
- 描述：5m / 5主题 / 杭州 / 小学二年级 / 周提醒
- recommendedTheme：`home_safety`
- themeRecommendationPlan.themes：`["home_safety","holiday_travel_safety","traffic_safety","fire_emergency_safety","anti_bullying"]`
- generationPlan：`{"schemaVersion":"school_safety_generation_plan_v1","packKind":"weekly_5m","requestedThemeCount":5,"defaultThemeCount":5,"extraThemeCount":0,"defaultContentLength":500,"providedContentLength":500,"derivedMinimumContentLength":500,"effectiveContentLength":500,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":91,"displayMode":"ordered_blocks","minSentencesPerTheme":1,"maxSentencesPerTheme":2,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:weekly_5m","requested_theme_count:5","effective_content_length:500"]}`
- first_draft 是否非空：否
- 正文里可见主题数：`0`
- 正文里可见属地内容：否
- 是否仍出现上下两个提醒/双版本串接：否
- 最终 draft-check 问题类型：`missing_required_point`、`immutable_segment_changed`、`pack_structure_missing`、`home_guard_boundary_missing`、`home_followup_missing`
- 最终分桶：`暂不可交付`

#### 实际生成内容
```text

```

### T277_D_30m_7themes_hz_g2_holiday
- 描述：30m / 7主题 / 杭州 / 小学二年级 / 假前提醒
- recommendedTheme：`holiday_travel_safety`
- themeRecommendationPlan.themes：`["holiday_travel_safety","traffic_safety","extreme_weather_general_safety","anti_drowning","fire_emergency_safety","home_safety","food_safety"]`
- generationPlan：`{"schemaVersion":"school_safety_generation_plan_v1","packKind":"holiday_30m","requestedThemeCount":7,"defaultThemeCount":7,"extraThemeCount":0,"defaultContentLength":1000,"providedContentLength":1000,"derivedMinimumContentLength":1000,"effectiveContentLength":1000,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":136,"displayMode":"module_sections","minSentencesPerTheme":2,"maxSentencesPerTheme":4,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:holiday_30m","requested_theme_count:7","effective_content_length:1000"]}`
- first_draft 是否非空：否
- 正文里可见主题数：`0`
- 正文里可见属地内容：否
- 是否仍出现上下两个提醒/双版本串接：否
- 最终 draft-check 问题类型：`missing_required_point`、`fact_drift`、`immutable_segment_changed`、`pack_structure_missing`
- 最终分桶：`暂不可交付`

#### 实际生成内容
```text

```

### T277_E_fire_protection
- 描述：显式消防保护样本
- recommendedTheme：`fire_emergency_safety`
- themeRecommendationPlan.themes：`["fire_emergency_safety","traffic_safety","home_safety"]`
- generationPlan：`{"schemaVersion":"school_safety_generation_plan_v1","packKind":"dismissal_1m","requestedThemeCount":3,"defaultThemeCount":3,"extraThemeCount":0,"defaultContentLength":200,"providedContentLength":200,"derivedMinimumContentLength":200,"effectiveContentLength":200,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":52,"displayMode":"compact_sequence","minSentencesPerTheme":1,"maxSentencesPerTheme":1,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:dismissal_1m","requested_theme_count:3","effective_content_length:200"]}`
- first_draft 是否非空：否
- 正文里可见主题数：`0`
- 正文里可见属地内容：否
- 是否仍出现上下两个提醒/双版本串接：否
- 最终 draft-check 问题类型：`missing_required_point`、`immutable_segment_changed`、`fire_action_missing`
- 最终分桶：`暂不可交付`

#### 实际生成内容
```text

```

### T277_F_weather_holiday_explicit
- 描述：显式天气/假期样本
- recommendedTheme：`holiday_travel_safety`
- themeRecommendationPlan.themes：`["holiday_travel_safety","extreme_weather_general_safety","traffic_safety","home_safety","fire_emergency_safety","anti_drowning","food_safety"]`
- generationPlan：`{"schemaVersion":"school_safety_generation_plan_v1","packKind":"holiday_30m","requestedThemeCount":7,"defaultThemeCount":7,"extraThemeCount":0,"defaultContentLength":1000,"providedContentLength":1000,"derivedMinimumContentLength":1000,"effectiveContentLength":1000,"contentLengthStepPerExtraTheme":100,"perThemeContentLength":136,"displayMode":"module_sections","minSentencesPerTheme":2,"maxSentencesPerTheme":4,"endingSummarySentenceCount":1,"evidenceTerms":["pack_kind:holiday_30m","requested_theme_count:7","effective_content_length:1000"]}`
- first_draft 是否非空：否
- 正文里可见主题数：`0`
- 正文里可见属地内容：否
- 是否仍出现上下两个提醒/双版本串接：否
- 最终 draft-check 问题类型：`missing_required_point`、`fact_drift`、`immutable_segment_changed`、`pack_structure_missing`
- 最终分桶：`暂不可交付`

#### 实际生成内容
```text

```


