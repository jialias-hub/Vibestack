# School Safety 1530 位形合同接入后真实链路价值复验 v1

# 1530 位形合同接入后真实链路价值复验

## 项目级结论
- 本轮验证的是：task_298 后，School Pack 主链是否已经真正按 1530 位形合同运行，而不是继续使用旧的多主题短文逻辑。
- 服务重启：started_fresh_for_validation；健康检查：ok
- 项目结论：1530 位形合同已进入真实主链，dismissal_1m 位形纠偏成立，但 weekly_5m / holiday_30m 仍需继续验证交付稳定性。
- dismissal_1m 单主场景编译：2/2
- dismissal_1m tagCount 解释为动作点：2/2
- dismissal_1m 正文未见多主题拼盘：2/2
- weekly_5m 三段位形可见：是
- holiday_30m 四大模块可见：否
- 新位形问题类型：`["audience_mode_mismatch","home_school_reminder_missing","weekly_recap_missing","holiday_required_module_missing"]`
- 分桶：可直接交付 0 / 受控交付 2 / 暂不可交付 5

## 1530 核心规则摘录
- `dismissal_1m`：单主风险场景；`tagCount` 解释为动作点数量；最多 3 个核心动作点；不能扩成并列多主题。
- `weekly_5m`：必须体现本周复盘、周末预警、家校提醒三段结构。
- `holiday_30m`：必须体现风险警示、行为规范、应急处置、家校责任四大模块。
- 动态因素：P0/P1 可覆盖默认主场景；P2 默认背景增强；属地只增强行为边界，不直接抢主场景。

## 样本明细
### T291_A
- 描述：dismissal_1m / 杭州 / 二年级 / tagCount=3
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- riskPriority：`null`
- defaultPrimarySceneCandidates：`["traffic_safety","home_safety","fire_emergency_safety","food_safety"]`
- requestedActionPointCount：`3`
- requestedThemeCount：`1`
- requestedThemeModuleCount：`1`
- compiledStructureModules：`["当日主风险提示","学生可立即执行的动作边界","放学离校或家校承接收束"]`
- deliveryMode：`full_validation`
- finalStatus：`passed`
- finalSource：`first_draft`
- finalDeliveryBucket：`受控交付`
- repairStopReason：`passed`
- firstDraftCheckStatus：`pass`
- finalIssueTypes：`[]`
- shapeAssessment：`{"textLength":75,"visibleThemes":["traffic_safety"],"visibleThemeCount":1,"estimatedActionPointCount":4,"localitySignals":["校门口","放学路上"],"dismissal":{"singlePrimarySceneCompiled":true,"tagCountAsActionPoints":true,"requestedThemeCountIsOne":true,"requestedActionPointCount":3,"actionPointWithinLimit":true,"multiThemePileupVisible":false,"oldMultiThemeIssueStillPresent":false,"actionLimitIssuePresent":false},"weekly":null,"holiday":null,"locality":{"visible":true,"signals":["校门口","放学路上"],"overclaimIssuePresent":false},"weather":{"weatherSource":"api_primary","weatherRoleIssuePresent":false,"defaultPrimarySceneCandidates":["traffic_safety","home_safety","fire_emergency_safety","food_safety"]}}`
```text
交通安全提醒
各位家长，放学路上车多，请孩子过马路走斑马线，不抢行不横穿；按约定接送点和路线走。家长按时到点接，别在校门口扎堆停留，确保孩子平安回家。
```

### T291_B
- 描述：dismissal_1m / 杭州 / 二年级 / tagCount=4
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- riskPriority：`null`
- defaultPrimarySceneCandidates：`["traffic_safety","home_safety","fire_emergency_safety","food_safety"]`
- requestedActionPointCount：`3`
- requestedThemeCount：`1`
- requestedThemeModuleCount：`1`
- compiledStructureModules：`["当日主风险提示","学生可立即执行的动作边界","放学离校或家校承接收束"]`
- deliveryMode：`full_validation`
- finalStatus：`passed`
- finalSource：`first_draft`
- finalDeliveryBucket：`受控交付`
- repairStopReason：`passed`
- firstDraftCheckStatus：`pass`
- finalIssueTypes：`[]`
- shapeAssessment：`{"textLength":75,"visibleThemes":["traffic_safety"],"visibleThemeCount":1,"estimatedActionPointCount":4,"localitySignals":["校门口","放学路上"],"dismissal":{"singlePrimarySceneCompiled":true,"tagCountAsActionPoints":true,"requestedThemeCountIsOne":true,"requestedActionPointCount":3,"actionPointWithinLimit":true,"multiThemePileupVisible":false,"oldMultiThemeIssueStillPresent":false,"actionLimitIssuePresent":false},"weekly":null,"holiday":null,"locality":{"visible":true,"signals":["校门口","放学路上"],"overclaimIssuePresent":false},"weather":{"weatherSource":"api_primary","weatherRoleIssuePresent":false,"defaultPrimarySceneCandidates":["traffic_safety","home_safety","fire_emergency_safety","food_safety"]}}`
```text
交通安全提醒
各位家长，放学路上车多，请孩子过马路走斑马线，不抢行不横穿；按约定接送点和路线走。家长按时到点等候，别在校门口扎堆拥挤。平安回家最重要！
```

### T291_C
- 描述：weekly_5m / 杭州 / 二年级 / tagCount=5
- recommendedTheme：`home_safety`
- packKind：`weekly_5m`
- riskPriority：`null`
- defaultPrimarySceneCandidates：`["home_safety","traffic_safety","food_safety","anti_drowning"]`
- requestedActionPointCount：`5`
- requestedThemeCount：`5`
- requestedThemeModuleCount：`5`
- compiledStructureModules：`["本周复盘","周末预警","家校提醒"]`
- deliveryMode：`full_validation`
- finalStatus：`provider_failure_limit_reached`
- finalSource：`repair_round_2`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`provider_failure_limit_reached`
- firstDraftCheckStatus：`fail`
- finalIssueTypes：`["audience_mode_mismatch","dismissal_body_empty","home_followup_missing","home_guard_boundary_missing","home_school_reminder_missing","missing_required_point","pack_structure_missing","weekly_recap_missing"]`
- shapeAssessment：`{"textLength":129,"visibleThemes":[],"visibleThemeCount":0,"estimatedActionPointCount":5,"localitySignals":[],"dismissal":null,"weekly":{"modules":{"本周复盘":true,"周末预警":true,"家校提醒":true},"allRequiredModulesVisible":true,"missingModules":[],"recapIssuePresent":true,"homeSchoolIssuePresent":true},"holiday":null,"locality":{"visible":false,"signals":[],"overclaimIssuePresent":false},"weather":{"weatherSource":"api_primary","weatherRoleIssuePresent":false,"defaultPrimarySceneCandidates":["home_safety","traffic_safety","food_safety","anti_drowning"]}}`
```text
居家安全周提醒
各位家长，这周我们重点提醒孩子注意居家安全：不靠阳台窗边玩耍，不攀爬高处；刀具、药品、清洁剂不乱碰不乱尝。接下来几天和周末，请继续提醒孩子独自在家不给陌生人开门，电器不会用先找家长，不乱按不乱拆。老师家长一起提醒，才能帮孩子守住这些安全边界。
```

### T291_D
- 描述：holiday_30m / 杭州 / 二年级 / 假前 / tagCount=7
- recommendedTheme：`holiday_travel_safety`
- packKind：`holiday_30m`
- riskPriority：`null`
- defaultPrimarySceneCandidates：`["traffic_safety","anti_drowning","holiday_travel_safety","home_safety"]`
- requestedActionPointCount：`7`
- requestedThemeCount：`7`
- requestedThemeModuleCount：`7`
- compiledStructureModules：`["风险警示","行为规范","应急处置","家校责任"]`
- deliveryMode：`full_validation`
- finalStatus：`provider_failure_limit_reached`
- finalSource：`repair_round_1`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`provider_failure_limit_reached`
- firstDraftCheckStatus：`fail`
- finalIssueTypes：`["audience_mode_mismatch","dismissal_body_empty","fact_drift","holiday_required_module_missing","missing_required_point","pack_structure_missing"]`
- shapeAssessment：`{"textLength":0,"visibleThemes":[],"visibleThemeCount":0,"estimatedActionPointCount":0,"localitySignals":[],"dismissal":null,"weekly":null,"holiday":{"modules":{"风险警示":false,"行为规范":false,"应急处置":false,"家校责任":false},"allRequiredModulesVisible":false,"missingModules":["风险警示","行为规范","应急处置","家校责任"],"requiredModuleIssuePresent":true},"locality":{"visible":false,"signals":[],"overclaimIssuePresent":false},"weather":{"weatherSource":"api_primary","weatherRoleIssuePresent":false,"defaultPrimarySceneCandidates":["traffic_safety","anti_drowning","holiday_travel_safety","home_safety"]}}`
```text

```

### T291_E
- 描述：消防保护样本
- recommendedTheme：`fire_emergency_safety`
- packKind：`dismissal_1m`
- riskPriority：`null`
- defaultPrimarySceneCandidates：`["traffic_safety","fire_emergency_safety","home_safety","food_safety"]`
- requestedActionPointCount：`3`
- requestedThemeCount：`1`
- requestedThemeModuleCount：`1`
- compiledStructureModules：`["当日主风险提示","学生可立即执行的动作边界","放学离校或家校承接收束"]`
- deliveryMode：`full_validation`
- finalStatus：`repair_loop_detected`
- finalSource：`repair_round_2`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`repair_loop_detected`
- firstDraftCheckStatus：`fail`
- finalIssueTypes：`["dismissal_locality_visibility_missing","missing_required_point"]`
- shapeAssessment：`{"textLength":91,"visibleThemes":["fire_emergency_safety"],"visibleThemeCount":1,"estimatedActionPointCount":3,"localitySignals":[],"dismissal":{"singlePrimarySceneCompiled":true,"tagCountAsActionPoints":true,"requestedThemeCountIsOne":true,"requestedActionPointCount":3,"actionPointWithinLimit":true,"multiThemePileupVisible":false,"oldMultiThemeIssueStillPresent":false,"actionLimitIssuePresent":false},"weekly":null,"holiday":null,"locality":{"visible":false,"signals":[],"overclaimIssuePresent":false},"weather":{"weatherSource":"api_primary","weatherRoleIssuePresent":false,"defaultPrimarySceneCandidates":["traffic_safety","fire_emergency_safety","home_safety","food_safety"]}}`
```text
{消防安全提醒}
各位家长，放学回家后，请提醒孩子不玩火、不乱碰插座和电器。闻到烟味或看到火情，先离开现场，再告诉老师或家长。请和孩子一起确认家中逃生路线，确保他们知道怎么安全撤离。
```

### T291_F
- 描述：苏州异地样本
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- riskPriority：`null`
- defaultPrimarySceneCandidates：`["traffic_safety","home_safety","fire_emergency_safety","food_safety"]`
- requestedActionPointCount：`3`
- requestedThemeCount：`1`
- requestedThemeModuleCount：`1`
- compiledStructureModules：`["当日主风险提示","学生可立即执行的动作边界","放学离校或家校承接收束"]`
- deliveryMode：`null`
- finalStatus：`null`
- finalSource：`null`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`null`
- firstDraftCheckStatus：`null`
- finalIssueTypes：`[]`
- shapeAssessment：`{"textLength":0,"visibleThemes":[],"visibleThemeCount":0,"estimatedActionPointCount":0,"localitySignals":[],"dismissal":{"singlePrimarySceneCompiled":true,"tagCountAsActionPoints":true,"requestedThemeCountIsOne":true,"requestedActionPointCount":3,"actionPointWithinLimit":true,"multiThemePileupVisible":false,"oldMultiThemeIssueStillPresent":false,"actionLimitIssuePresent":false},"weekly":null,"holiday":null,"locality":{"visible":false,"signals":[],"overclaimIssuePresent":false},"weather":{"weatherSource":"api_primary","weatherRoleIssuePresent":false,"defaultPrimarySceneCandidates":["traffic_safety","home_safety","fire_emergency_safety","food_safety"]}}`
```text

```

### T291_G
- 描述：天气假前显式样本
- recommendedTheme：`traffic_safety`
- packKind：`holiday_30m`
- riskPriority：`null`
- defaultPrimarySceneCandidates：`["traffic_safety","holiday_travel_safety","home_safety","extreme_weather_general_safety"]`
- requestedActionPointCount：`7`
- requestedThemeCount：`7`
- requestedThemeModuleCount：`7`
- compiledStructureModules：`["风险警示","行为规范","应急处置","家校责任"]`
- deliveryMode：`full_validation`
- finalStatus：`provider_failure_limit_reached`
- finalSource：`repair_round_1`
- finalDeliveryBucket：`暂不可交付`
- repairStopReason：`provider_failure_limit_reached`
- firstDraftCheckStatus：`fail`
- finalIssueTypes：`["audience_mode_mismatch","dismissal_body_empty","fact_drift","holiday_required_module_missing","missing_required_point","pack_structure_missing","traffic_action_missing"]`
- shapeAssessment：`{"textLength":0,"visibleThemes":[],"visibleThemeCount":0,"estimatedActionPointCount":0,"localitySignals":[],"dismissal":null,"weekly":null,"holiday":{"modules":{"风险警示":false,"行为规范":false,"应急处置":false,"家校责任":false},"allRequiredModulesVisible":false,"missingModules":["风险警示","行为规范","应急处置","家校责任"],"requiredModuleIssuePresent":true},"locality":{"visible":false,"signals":[],"overclaimIssuePresent":false},"weather":{"weatherSource":"api_primary","weatherRoleIssuePresent":false,"defaultPrimarySceneCandidates":["traffic_safety","holiday_travel_safety","home_safety","extreme_weather_general_safety"]}}`
```text

```

