# School Safety Ark Character 模型首稿真实对照测试 v1

# Ark Character 模型首稿真实对照测试

## 总结
- 结论：Ark Character 在真实链路里比 Seed2 Lite 更稳定地拿到了非空首稿，当前可以进入 dismissal_1m 受控默认路径评估，但仍需继续观察 5m / 30m。
- 候选链开关：requestTimeSelectionEnabled=`false`，candidateSelectionMode=`disabled`
- readyCandidate：6/6
- handoff：6/6
- firstDraftInvoked：6/6
- lightweightTaskBrief：6/6
- firstDraftNonEmpty：6/6
- firstDraft timeout：0/6
- 相比 task_320 timeout 改善：6/6
- 相比 task_320 首稿非空改善：6/6
- 相比 task_320 prompt audience 改善：0/6
- 受众错位：0/6
- prompt audience 不匹配：0/6
- 偏题疑似：0/6
- 固定属地词泄漏：0/6
- 证据文本泄漏：0/6
- pending 主题自动切换：1/6
- 分桶：可直接交付 0 / 受控交付 2 / 暂不可交付 4

## 耗时分布
- S321_A：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2278`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2278,"timeoutMs":10000,"contentLength":204,"mappedFailureClass":null}]`
- S321_B：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2733`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2733,"timeoutMs":10000,"contentLength":191,"mappedFailureClass":null}]`
- S321_C：nonEmpty=`true`，failure=`null`，providerElapsedMs=`8729`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":3872,"timeoutMs":6800,"contentLength":467,"mappedFailureClass":null},{"stageId":"body_expand","mode":"medium_expand","elapsedMs":4857,"timeoutMs":9000,"contentLength":542,"mappedFailureClass":null}]`
- S321_D：nonEmpty=`true`，failure=`null`，providerElapsedMs=`5455`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":2283,"timeoutMs":6800,"contentLength":185,"mappedFailureClass":null},{"stageId":"body_expand","mode":"medium_expand","elapsedMs":3172,"timeoutMs":9000,"contentLength":293,"mappedFailureClass":null}]`
- S321_E：nonEmpty=`true`，failure=`null`，providerElapsedMs=`13653`，stages=`[{"stageId":"outline_scaffold","mode":"long_outline","elapsedMs":6324,"timeoutMs":7200,"contentLength":677,"mappedFailureClass":null},{"stageId":"section_expand","mode":"long_expand","elapsedMs":7329,"timeoutMs":10200,"contentLength":823,"mappedFailureClass":null}]`
- S321_F：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2491`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2491,"timeoutMs":10000,"contentLength":194,"mappedFailureClass":null}]`

## 样本明细
### S321_A
- 场景：dismissal_1m + student_oral + 交通安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`traffic_safety`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`204`
- firstDraft.providerElapsedMs：`2278`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":3901,"promptPayloadSizeLevel":"small","userPromptLength":5098,"userPromptSizeLevel":"small","messageContentLength":5129,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task320Comparison：`{"baselineSampleId":"S320_A","task320FirstDraftNonEmpty":false,"task321FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":true,"task320Timeout":true,"task321Timeout":false,"timeoutImproved":true,"task320ProviderElapsedMs":17606,"task321ProviderElapsedMs":2278,"task320AudienceMismatch":false,"task321AudienceMismatch":false,"audienceImproved":false,"task320PromptAudienceMode":"student_oral","task321PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task320Bucket":"受控交付","task321Bucket":"受控交付","bucketImproved":false}`
- deliveryBucket：`受控交付`
- finalSource：`production_finisher`
- finalIssueTypes：`[]`
- titleCheck：`{"firstLine":"{交通安全提醒}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety"],"expectedVisible":true,"unexpectedVisible":[],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":["traffic_safety"],"visibleThemeCount":1,"actionPointSignals":4,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{交通安全提醒}
各位家长，今天放学前校门口车多人多，也正是孩子最容易着急、最容易顾不上看车的时候，路口先停一停、看清再过街。校门口不追跑、不抢行。家长按约定地点接送，提醒孩子跟紧大人不乱穿。回家后也请再问一句、再提醒一句，看看孩子今天路上有没有把这些动作做到位，一起把平安到家守住。
```

### S321_B
- 场景：dismissal_1m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`191`
- firstDraft.providerElapsedMs：`2733`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4031,"promptPayloadSizeLevel":"small","userPromptLength":5228,"userPromptSizeLevel":"small","messageContentLength":5259,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task320Comparison：`{"baselineSampleId":"S320_B","task320FirstDraftNonEmpty":false,"task321FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":true,"task320Timeout":true,"task321Timeout":false,"timeoutImproved":true,"task320ProviderElapsedMs":17606,"task321ProviderElapsedMs":2733,"task320AudienceMismatch":false,"task321AudienceMismatch":false,"audienceImproved":false,"task320PromptAudienceMode":"parent_group","task321PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task320Bucket":"暂不可交付","task321Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","behavior_boundary_missing","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","help_channel_missing","missing_required_point","opening_missing","parent_group_tone_weak","safety_closure_missing","scenario_background_missing","theme_ladder_missing","title_format_invalid"]`
- titleCheck：`{"firstLine":"{防溺水}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["anti_drowning","weather_safety"],"expectedVisible":true,"unexpectedVisible":[],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":["anti_drowning","weather_safety"],"visibleThemeCount":2,"actionPointSignals":4,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{防溺水}
各位家长，放学前提醒大家，现在天气渐暖，要特别注意孩子防溺水安全。首先，远离河塘水坑等危险水域，不私自下水；其次，不靠近危险水边；最后，发现有人落水先呼救找大人，不盲目施救。家长们在孩子放学后也要做好看护，让我们共同保障孩子安全离校回家。
```

### S321_C
- 场景：weekly_5m + student_oral + 消防安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`fire_emergency_safety`
- compiledPackKind：`weekly_5m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`542`
- firstDraft.providerElapsedMs：`8729`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"medium_expand","stageId":"body_expand","promptPayloadLength":4080,"promptPayloadSizeLevel":"small","userPromptLength":5493,"userPromptSizeLevel":"small","messageContentLength":5524,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task320Comparison：`{"baselineSampleId":"S320_C","task320FirstDraftNonEmpty":false,"task321FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":true,"task320Timeout":true,"task321Timeout":false,"timeoutImproved":true,"task320ProviderElapsedMs":14365,"task321ProviderElapsedMs":8729,"task320AudienceMismatch":false,"task321AudienceMismatch":false,"audienceImproved":false,"task320PromptAudienceMode":"student_oral","task321PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task320Bucket":"受控交付","task321Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["audience_mode_mismatch","dismissal_body_empty","fire_action_missing","fire_followup_missing","home_school_reminder_missing","missing_required_point","pack_structure_missing","weekly_recap_missing"]`
- titleCheck：`{"firstLine":"{fire_emergency_safety}","hasBraceTitle":false,"titleLengthOk":false}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","anti_drowning","fire_emergency_safety","home_safety","weather_safety"],"expectedVisible":true,"unexpectedVisible":["traffic_safety","anti_drowning","home_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{fire_emergency_safety}
同学们，本周我们重点学习了消防与应急疏散知识。周末要注意不玩火，发现起火先远离并求助，不乘电梯逃生，用湿毛巾捂住口鼻低姿撤离。家长们也要提醒孩子不玩火，不乱碰插座和电器。另外，居家日常安全不能忘，不玩尖锐物品。校门口交通要小心，步行骑行遵守规则。饮食卫生要注意，不吃三无食品。天气渐暖，防溺水也要提上日程，不去危险水域。老师家长一起提醒，让我们度过安全的周末和下周。
不玩尖锐物品
遵守交通规则
不吃三无食品
不去危险水域
```

### S321_D
- 场景：weekly_5m + parent_group + 居家安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`home_safety`
- compiledPackKind：`weekly_5m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`293`
- firstDraft.providerElapsedMs：`5455`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"medium_expand","stageId":"body_expand","promptPayloadLength":4115,"promptPayloadSizeLevel":"small","userPromptLength":5528,"userPromptSizeLevel":"small","messageContentLength":5559,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task320Comparison：`{"baselineSampleId":"S320_D","task320FirstDraftNonEmpty":false,"task321FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":true,"task320Timeout":true,"task321Timeout":false,"timeoutImproved":true,"task320ProviderElapsedMs":14364,"task321ProviderElapsedMs":5455,"task320AudienceMismatch":false,"task321AudienceMismatch":false,"audienceImproved":false,"task320PromptAudienceMode":"parent_group","task321PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task320Bucket":"受控交付","task321Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["audience_mode_mismatch","dismissal_body_empty","home_followup_missing","home_guard_boundary_missing","home_school_reminder_missing","missing_required_point","pack_structure_missing","weekly_recap_missing"]`
- titleCheck：`{"firstLine":"{home_safety}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":true,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","anti_drowning","fire_emergency_safety","home_safety","weather_safety"],"expectedVisible":true,"unexpectedVisible":["traffic_safety","anti_drowning","fire_emergency_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{home_safety}
各位家长，本周重点关注居家日常安全。比如，孩子不要靠阳台窗边玩耍，不攀爬高处；刀具、药品、清洁剂不乱碰不乱尝；独自在家不给陌生人开门；电器不会用先找家长，不乱按不乱拆。老师家长一起提醒，让我们共同守护孩子安全。周末也要注意，孩子出门玩耍时，家长要提醒孩子遵守交通规则，不在马路上追逐打闹。同时，要注意饮食卫生，不吃生冷食物。另外，天气渐暖，要提醒孩子远离水域，预防溺水。希望家长们在周末加强对孩子的看护和教育。
```

### S321_E
- 场景：holiday_30m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`holiday_30m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`823`
- firstDraft.providerElapsedMs：`13653`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"long_expand","stageId":"section_expand","promptPayloadLength":4267,"promptPayloadSizeLevel":"small","userPromptLength":5611,"userPromptSizeLevel":"small","messageContentLength":5642,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":1000,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task320Comparison：`{"baselineSampleId":"S320_E","task320FirstDraftNonEmpty":false,"task321FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":true,"task320Timeout":true,"task321Timeout":false,"timeoutImproved":true,"task320ProviderElapsedMs":15568,"task321ProviderElapsedMs":13653,"task320AudienceMismatch":false,"task321AudienceMismatch":false,"audienceImproved":false,"task320PromptAudienceMode":"parent_group","task321PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task320Bucket":"暂不可交付","task321Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["audience_mode_mismatch","behavior_boundary_missing","dismissal_body_empty","fact_drift","help_channel_missing","holiday_required_module_missing","missing_required_point","pack_structure_missing","theme_ladder_missing"]`
- titleCheck：`{"firstLine":"{防溺水安全教育提醒}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["anti_drowning"],"expectedVisible":true,"unexpectedVisible":[],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{防溺水安全教育提醒}
各位家长，假期即将来临，为了确保孩子们度过一个安全愉快的假期，我们要特别关注防溺水安全。
溺水是造成中小学生意外死亡的第一杀手。假前 / 节假日前，孩子们可能会有更多的时间在户外活动，野外水域情况复杂，存在诸多危险，如水流湍急、水下有暗礁、漩涡等，很容易发生溺水事故。
孩子们要做到不私自下水游泳；不靠近危险水边，如河塘、水坑等；发现险情要先呼救找大人，不要盲目施救。
如果有人落水，要立即大声呼救，寻求大人的帮助，同时拨打 110 报警电话。在等待救援的过程中，可以寻找身边的漂浮物，如救生圈、木板等，扔给落水者。
家长在假期要看护不离人，确保孩子在自己的视线范围内活动。在带孩子外出时，要选择安全的水域，并做好防护措施。同时，要教育孩子遵守相关规定和要求，提高安全意识。
家长们，你们知道如何判断孩子是否溺水吗？
```

### S321_F
- 场景：dismissal_1m + student_oral + 防灾减灾 pending 场景
- candidateStatus：`ready_candidate`
- recommendedTheme：`extreme_weather_general_safety`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`194`
- firstDraft.providerElapsedMs：`2491`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4081,"promptPayloadSizeLevel":"small","userPromptLength":5278,"userPromptSizeLevel":"small","messageContentLength":5309,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task320Comparison：`{"baselineSampleId":"S320_F","task320FirstDraftNonEmpty":false,"task321FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":true,"task320Timeout":true,"task321Timeout":false,"timeoutImproved":true,"task320ProviderElapsedMs":17604,"task321ProviderElapsedMs":2491,"task320AudienceMismatch":false,"task321AudienceMismatch":false,"audienceImproved":false,"task320PromptAudienceMode":"student_oral","task321PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task320Bucket":"暂不可交付","task321Bucket":"受控交付","bucketImproved":true}`
- deliveryBucket：`受控交付`
- finalSource：`first_draft`
- finalIssueTypes：`[]`
- titleCheck：`{"firstLine":"{极端天气下的一般安全提醒}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","weather_safety"],"expectedVisible":false,"unexpectedVisible":["traffic_safety"],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":["traffic_safety","weather_safety"],"visibleThemeCount":2,"actionPointSignals":2,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":false,"actionPointCountAcceptable":true,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{极端天气下的一般安全提醒}
各位家长，放学前请注意，极端天气可能带来一些安全风险。请提醒孩子出门前先看天气和预警，上下学路上慢一点，避开积水和低洼处。同时，家长在接送孩子时，请按约定地点等候，不在门口追跑扎堆。让我们共同关注孩子的安全，确保他们平安回家。
```

