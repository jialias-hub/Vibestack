# School Safety 地区身份修复后 Ark 首稿真实业务复验 v1

# 地区身份修复后 Ark 首稿真实业务复验

## 总结
- 结论：地区身份修复后，6 组真实请求都已进入 TR first_draft，Ark Chat Seed2 Lite 的 provider、model 与路由也都对准了；但首稿在真实业务样本中仍统一 timeout，首稿非空率 0/6，所以它目前还不能算稳定可用。
- 首稿探针：provider=`openai-compatible`，model=`doubao-seed-2-0-lite-260215`，responsePattern=`null`，providerInvoked=`true`，firstDraftNonEmpty=`false`
- 候选链开关：requestTimeSelectionEnabled=`false`，candidateSelectionMode=`disabled`
- readyCandidate：6/6
- region 缺失阻断：0/6
- firstDraftInvoked：6/6
- firstDraftNonEmpty：0/6
- firstDraft timeout：6/6
- repairInvoked：3/6
- repair old path stable：3/6
- final non-empty：3/6
- 分桶：受控交付 3 / 暂不可交付 3
- 受众错位：0/6
- 固定属地词泄漏：0/6
- 证据文本泄漏：0/6
- pending 主题自动切换：1/6

## 样本明细
### S316_A
- 场景：dismissal_1m + student_oral + 交通安全
- candidateStatus：`ready_candidate`
- missingFields：`[]`
- recommendedTheme：`traffic_safety`
- compiledPackKind：`dismissal_1m`
- handoff.present：`true`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`null`
- repair.model：`null`
- repair.usesLegacyPath：`null`
- deliveryBucket：`受控交付`
- finalIssueTypes：`[]`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- dismissalShape：`{"visibleThemeIds":["traffic_safety"],"visibleThemeCount":1,"actionPointSignals":4,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{交通安全提醒}
各位家长，今天放学前校门口车多人多，也正是孩子最容易着急、最容易顾不上看车的时候，路口先停一停、看清再过街。校门口不追跑、不抢行。家长按约定地点接送，提醒孩子跟紧大人不乱穿。回家后也请再问一句、再提醒一句，看看孩子今天路上有没有把这些动作做到位，一起把平安到家守住。
```

### S316_B
- 场景：dismissal_1m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- missingFields：`[]`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`dismissal_1m`
- handoff.present：`true`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`openai-compatible`
- repair.model：`ep-20260415000632-9vwdr`
- repair.usesLegacyPath：`true`
- deliveryBucket：`暂不可交付`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","behavior_boundary_missing","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","help_channel_missing","missing_required_point","opening_missing","parent_group_tone_weak","safety_closure_missing","scenario_background_missing","theme_ladder_missing","title_format_invalid"]`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

### S316_C
- 场景：weekly_5m + student_oral + 消防安全
- candidateStatus：`ready_candidate`
- missingFields：`[]`
- recommendedTheme：`fire_emergency_safety`
- compiledPackKind：`weekly_5m`
- handoff.present：`true`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`null`
- repair.model：`null`
- repair.usesLegacyPath：`null`
- deliveryBucket：`受控交付`
- finalIssueTypes：`[]`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":true,"hasStudentActionTone":true,"audienceMismatch":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
这周消防安全还是先记住两件事：不玩火，不乱碰插座和电器，教室和家里都别乱碰插座、电器和插线板。
也请孩子们记住：先离开、快报告；逃生不折返、不乘电梯。
接下来几天和周末继续提醒孩子：闻到烟味或看到火情先离开，再告诉老师或家长；逃生不折返、不乘电梯；回家后也请家长再提醒一次，家里一起看看插座、电器和火源。
回家后也请家长再提醒一次，和孩子一起看看插座、电器和火源边界。
```

### S316_D
- 场景：weekly_5m + parent_group + 居家安全
- candidateStatus：`ready_candidate`
- missingFields：`[]`
- recommendedTheme：`home_safety`
- compiledPackKind：`weekly_5m`
- handoff.present：`true`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`null`
- repair.model：`null`
- repair.usesLegacyPath：`null`
- deliveryBucket：`受控交付`
- finalIssueTypes：`[]`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":true,"hasStudentActionTone":true,"audienceMismatch":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
这周在家里还是重点提醒这两件事：不靠阳台窗边玩耍，不攀爬高处，刀具、药品、清洁剂不乱碰不乱尝。
也请孩子们记住：在家先守住高处、危险物品和不开门这几条边界。
接下来几天和周末继续提醒孩子：独自在家不给陌生人开门；电器不会用先找家长，不乱按不乱拆；回家后也请家长再提醒一次、一起看看家里的高处和危险物品。
回家后也请家长再提醒一次，和孩子一起看看阳台窗边、危险物品、陌生人敲门和电器使用这些边界。
```

### S316_E
- 场景：holiday_30m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- missingFields：`[]`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`holiday_30m`
- handoff.present：`true`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`openai-compatible`
- repair.model：`ep-20260415000632-9vwdr`
- repair.usesLegacyPath：`true`
- deliveryBucket：`暂不可交付`
- finalIssueTypes：`["audience_mode_mismatch","behavior_boundary_missing","dismissal_body_empty","fact_drift","help_channel_missing","holiday_required_module_missing","missing_required_point","pack_structure_missing","theme_ladder_missing"]`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

### S316_F
- 场景：dismissal_1m + student_oral + 防灾减灾 pending 场景
- candidateStatus：`ready_candidate`
- missingFields：`[]`
- recommendedTheme：`extreme_weather_general_safety`
- compiledPackKind：`dismissal_1m`
- handoff.present：`true`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`openai-compatible`
- repair.model：`ep-20260415000632-9vwdr`
- repair.usesLegacyPath：`true`
- deliveryBucket：`暂不可交付`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","dismissal_weather_role_missing","missing_required_point","opening_missing","parent_group_tone_weak","safety_closure_missing","scenario_background_missing","title_format_invalid","weather_action_missing"]`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

