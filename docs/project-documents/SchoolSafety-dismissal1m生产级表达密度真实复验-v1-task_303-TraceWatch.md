# School Safety dismissal_1m 生产级表达密度真实复验 v1

# dismissal_1m 生产级表达密度真实复验

## 项目级结论
- 本轮验证的是：dismissal_1m 是否已经从“位形正确的受控稿”升级为“家长群可正式发布的生产级 1 分钟提醒”。
- 项目结论：dismissal_1m 仍主要停留在 controlled_delivery，但生产级阻断项已可解释，且单主风险场景保持稳定。
- deliveryMode：`full_validation`；maxRepairRounds：`3`
- qwen 探针：httpStatus=`200`，responsePattern=`chat_completions`，contentLength=`2`
- 首稿非空：4/4；repair 后最终为空：3/4
- 首稿主要问题：`["title_format_invalid","dismissal_content_too_thin","action_point_limit_exceeded"]`
- production_ready：0/4；T291_A/T291_B：0/2
- T291_A/T291_B 未见多主题拼盘：2/2
- T291_A/T291_B tagCount 解释为动作点：2/2
- T291_A/T291_B 长度在 120-220 字：0/2
- 仍存在的生产级诊断项：`["dismissal_content_too_thin","title_format_invalid","action_points_underdeveloped","audience_mode_mismatch","dismissal_title_format_missing","missing_required_point","opening_missing","safety_closure_missing","scenario_background_missing","traffic_action_missing"]`

## 样本明细
### T291_A
- 描述：dismissal_1m / 杭州 / 二年级 / tagCount=3
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- requestedActionPointCount：`3`
- defaultPrimarySceneCandidates：`["traffic_safety","home_safety","fire_emergency_safety","food_safety"]`
- deliveryBucket：`受控交付`
- deliveryTier：`controlled_delivery`
- productionReady：`false`
- finalSource：`first_draft`
- firstDraft.contentLength：`124`
- finalContentLength：`93`
- firstDraftCheckStatus：`pass`
- firstDraft.issueTypes：`["title_format_invalid","dismissal_content_too_thin"]`
- repairRoundCount：`0`
- repair.mappedFailureClass：`missing_execution`
- localPatchApplied：`false`
- finalIssueTypes：`["dismissal_content_too_thin","title_format_invalid"]`
- productionReadinessIssues：`["dismissal_content_too_thin","title_format_invalid"]`
- 表达检查：`{"titleMatchesDynamicPolicy":false,"hasOpening":true,"hasScenarioBackground":true,"actionPointSignals":2,"requestedActionPointCount":3,"actionPointCountOk":true,"hasParentCooperation":true,"hasSafetyClosure":true,"contentLength":93,"contentLengthInTarget":false,"visibleThemeIds":["traffic_safety"],"hasSinglePrimaryScene":true,"tagCountAsActionPoints":true,"productionReadyByDeliveryCandidate":false}`

```text
交通安全提醒
各位家长，今天放学路上请提醒孩子：过马路走斑马线，不抢行不横穿；校门口不追跑、不扎堆；按约定接送点和路线走。家长也请按时在指定地点等候，牵好孩子的手。平安回家，我们共同守护。
```

### T291_B
- 描述：dismissal_1m / 杭州 / 二年级 / tagCount=4
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- requestedActionPointCount：`3`
- defaultPrimarySceneCandidates：`["traffic_safety","home_safety","fire_emergency_safety","food_safety"]`
- deliveryBucket：`暂不可交付`
- deliveryTier：`not_ready`
- productionReady：`false`
- finalSource：`repair`
- firstDraft.contentLength：`117`
- finalContentLength：`0`
- firstDraftCheckStatus：`fail`
- firstDraft.issueTypes：`["title_format_invalid","action_point_limit_exceeded","dismissal_content_too_thin"]`
- repairRoundCount：`2`
- repair.mappedFailureClass：`provider_request_error`
- localPatchApplied：`false`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","missing_required_point","opening_missing","safety_closure_missing","scenario_background_missing","title_format_invalid","traffic_action_missing"]`
- productionReadinessIssues：`["action_points_underdeveloped","audience_mode_mismatch","dismissal_content_too_thin","dismissal_title_format_missing","missing_required_point","opening_missing","safety_closure_missing","scenario_background_missing","title_format_invalid","traffic_action_missing"]`
- 表达检查：`{"titleMatchesDynamicPolicy":false,"hasOpening":false,"hasScenarioBackground":false,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointCountOk":false,"hasParentCooperation":false,"hasSafetyClosure":false,"contentLength":0,"contentLengthInTarget":false,"visibleThemeIds":[],"hasSinglePrimaryScene":true,"tagCountAsActionPoints":true,"productionReadyByDeliveryCandidate":false}`

```text
交通安全提醒
各位家长，今天放学路上请提醒孩子：过马路走斑马线，不抢行不横穿；校门口不追跑、不扎堆；按约定接送点和路线走。回家后也请再问一句、再提醒一句，一起把平安到家守住。
```

### LOW_URBAN_NO_P0P1
- 描述：dismissal_1m / 小学低段 / 城区 / 无 P0P1 / tagCount=3
- recommendedTheme：`extreme_weather_general_safety`
- packKind：`dismissal_1m`
- requestedActionPointCount：`3`
- defaultPrimarySceneCandidates：`["extreme_weather_general_safety","traffic_safety","home_safety","fire_emergency_safety"]`
- deliveryBucket：`暂不可交付`
- deliveryTier：`not_ready`
- productionReady：`false`
- finalSource：`repair`
- firstDraft.contentLength：`143`
- finalContentLength：`0`
- firstDraftCheckStatus：`fail`
- firstDraft.issueTypes：`["title_format_invalid","action_point_limit_exceeded","dismissal_content_too_thin"]`
- repairRoundCount：`2`
- repair.mappedFailureClass：`provider_request_error`
- localPatchApplied：`false`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","dismissal_weather_role_missing","missing_required_point","opening_missing","safety_closure_missing","scenario_background_missing","title_format_invalid","weather_action_missing"]`
- productionReadinessIssues：`["action_points_underdeveloped","audience_mode_mismatch","dismissal_content_too_thin","dismissal_title_format_missing","missing_required_point","opening_missing","safety_closure_missing","scenario_background_missing","title_format_invalid"]`
- 表达检查：`{"titleMatchesDynamicPolicy":false,"hasOpening":false,"hasScenarioBackground":false,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointCountOk":false,"hasParentCooperation":false,"hasSafetyClosure":false,"contentLength":0,"contentLengthInTarget":false,"visibleThemeIds":[],"hasSinglePrimaryScene":true,"tagCountAsActionPoints":true,"productionReadyByDeliveryCandidate":false}`

```text
天气安全提醒
各位家长，今天放学前请注意极端天气变化：出门前先看天气和预警；上下学路上慢一点，避开积水和低洼处；校门口和路口都慢一点，接送时别挤别抢。回家后也请家长再提醒一句，天气一变先调整接送和到家安排，一起把平安到家守住。
```

### HIGH_URBAN_NO_P0P1
- 描述：dismissal_1m / 小学高段 / 城区 / 无 P0P1 / tagCount=3
- recommendedTheme：`extreme_weather_general_safety`
- packKind：`dismissal_1m`
- requestedActionPointCount：`3`
- defaultPrimarySceneCandidates：`["extreme_weather_general_safety","traffic_safety","activity_sports_safety","anti_bullying"]`
- deliveryBucket：`暂不可交付`
- deliveryTier：`not_ready`
- productionReady：`false`
- finalSource：`repair`
- firstDraft.contentLength：`143`
- finalContentLength：`0`
- firstDraftCheckStatus：`fail`
- firstDraft.issueTypes：`["title_format_invalid","action_point_limit_exceeded","dismissal_content_too_thin"]`
- repairRoundCount：`2`
- repair.mappedFailureClass：`provider_request_error`
- localPatchApplied：`false`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","dismissal_weather_role_missing","missing_required_point","opening_missing","safety_closure_missing","scenario_background_missing","title_format_invalid","weather_action_missing"]`
- productionReadinessIssues：`["action_points_underdeveloped","audience_mode_mismatch","dismissal_content_too_thin","dismissal_title_format_missing","missing_required_point","opening_missing","safety_closure_missing","scenario_background_missing","title_format_invalid"]`
- 表达检查：`{"titleMatchesDynamicPolicy":false,"hasOpening":false,"hasScenarioBackground":false,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointCountOk":false,"hasParentCooperation":false,"hasSafetyClosure":false,"contentLength":0,"contentLengthInTarget":false,"visibleThemeIds":[],"hasSinglePrimaryScene":true,"tagCountAsActionPoints":true,"productionReadyByDeliveryCandidate":false}`

```text
天气安全提醒
各位家长，今天放学前请注意极端天气影响：出门前先看天气和预警；上下学路上慢一点，避开积水和低洼处；校门口和路口都慢一点，接送时别挤别抢。回家后也请家长再提醒一句，天气一变先调整接送和到家安排，一起把平安到家守住。
```

