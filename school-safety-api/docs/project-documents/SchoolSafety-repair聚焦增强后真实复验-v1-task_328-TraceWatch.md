# School Safety repair 聚焦增强后真实业务复验 v1

# repair 聚焦增强后真实业务复验

## 总结
- 结论：repair 聚焦增强后，repair timeout 已大幅下降，当前主要问题已从模型对齐转向“修对内容”和规则通过率；下一步更该继续收紧 repair 输入，而不是继续优先换模型。
- 候选链开关：requestTimeSelectionEnabled=`false`，candidateSelectionMode=`disabled`
- readyCandidate：6/6
- handoff：6/6
- firstDraftInvoked：6/6
- lightweightTaskBrief：6/6
- firstDraftNonEmpty：6/6
- firstDraft timeout：0/6
- 相比 task_326 first_draft timeout 改善：0/6
- 相比 task_326 repair timeout 改善：0/6
- 相比 task_326 repair 非空改善：0/6
- 受众错位：0/6
- prompt audience 不匹配：0/6
- repairInvoked：4/6
- repair 路由命中 Character：4/6
- repairNonEmpty：5/6
- repair timeout：0/6
- repair 主题漂移：0/6
- repair 受众漂移：0/6
- missing_required_point 仍存在：2/6
- weather_action_missing 仍存在：0/6
- 偏题疑似：0/6
- 固定属地词泄漏：0/6
- 证据文本泄漏：0/6
- pending 主题自动切换：1/6
- 分桶：可直接交付 0 / 受控交付 3 / 暂不可交付 3

## 耗时分布
- S326_A：nonEmpty=`true`，failure=`null`，providerElapsedMs=`3780`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":3780,"timeoutMs":10000,"contentLength":222,"mappedFailureClass":null}]`
- S326_B：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2537`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2537,"timeoutMs":10000,"contentLength":188,"mappedFailureClass":null}]`
- S326_C：nonEmpty=`true`，failure=`null`，providerElapsedMs=`5524`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":2606,"timeoutMs":6800,"contentLength":252,"mappedFailureClass":null},{"stageId":"body_expand","mode":"medium_expand","elapsedMs":2918,"timeoutMs":9000,"contentLength":277,"mappedFailureClass":null}]`
- S326_D：nonEmpty=`true`，failure=`null`，providerElapsedMs=`9412`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":4078,"timeoutMs":6800,"contentLength":460,"mappedFailureClass":null},{"stageId":"body_expand","mode":"medium_expand","elapsedMs":5334,"timeoutMs":9000,"contentLength":661,"mappedFailureClass":null}]`
- S326_E：nonEmpty=`true`，failure=`null`，providerElapsedMs=`10970`，stages=`[{"stageId":"outline_scaffold","mode":"long_outline","elapsedMs":5113,"timeoutMs":7200,"contentLength":626,"mappedFailureClass":null},{"stageId":"section_expand","mode":"long_expand","elapsedMs":5857,"timeoutMs":10200,"contentLength":812,"mappedFailureClass":null}]`
- S326_F：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2992`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2992,"timeoutMs":10000,"contentLength":210,"mappedFailureClass":null}]`

## 样本明细
### S326_A
- 场景：dismissal_1m + student_oral + 交通安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`traffic_safety`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`222`
- firstDraft.providerElapsedMs：`3780`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4039,"promptPayloadSizeLevel":"small","userPromptLength":5236,"userPromptSizeLevel":"small","messageContentLength":5267,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":null,"lockedDeliveryMode":null,"lockedAudienceMode":null,"lockedTheme":null,"repairTargetIssues":[],"requiredPointsToRestore":[],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":false,"forbiddenAudienceSwitch":false}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":false,"transportInvoked":false,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":null,"contentLength":177,"nonEmptyContent":true,"frontendTotalElapsedMs":null,"providerElapsedMs":null,"requestConfigSummary":null,"provider":null,"apiUrlSummary":null,"modelName":null,"modelRoutingRole":null,"responsePattern":null,"coercedDraftOutput":false,"parseStrategy":null,"promptStats":{"mode":null,"stageId":null,"promptPayloadLength":0,"promptPayloadSizeLevel":null,"userPromptLength":0,"userPromptSizeLevel":null,"messageContentLength":0,"lightweightFirstDraftTaskBrief":false,"audienceMode":null,"audienceSource":null,"wordTarget":null,"taskBriefSchemaVersion":null,"repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":null,"lockedDeliveryMode":null,"lockedAudienceMode":null,"lockedTheme":null,"repairTargetIssues":[],"requiredPointsToRestore":[],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":false,"forbiddenAudienceSwitch":false},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[]}`
- repairQuality：`{"visibleThemeIds":["traffic_safety"],"repairAudience":{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false},"repairTargetIssues":[],"requiredPointsToRestore":[],"requiredWeatherActions":[],"requiredSceneBoundary":null,"lockedPackKind":null,"lockedDeliveryMode":null,"lockedAudienceMode":null,"lockedTheme":null,"forbiddenThemeSwitch":false,"forbiddenAudienceSwitch":false,"themeDriftDetected":false,"audienceDriftDetected":false,"missingRequiredPointStillPresent":false,"weatherActionMissingStillPresent":false}`
- task326Comparison：`null`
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

### S326_B
- 场景：dismissal_1m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`188`
- firstDraft.providerElapsedMs：`2537`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4151,"promptPayloadSizeLevel":"small","userPromptLength":5348,"userPromptSizeLevel":"small","messageContentLength":5379,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":null,"lockedDeliveryMode":null,"lockedAudienceMode":null,"lockedTheme":null,"repairTargetIssues":[],"requiredPointsToRestore":[],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":false,"forbiddenAudienceSwitch":false}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":true,"transportInvoked":true,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":200,"contentLength":166,"nonEmptyContent":true,"frontendTotalElapsedMs":2982,"providerElapsedMs":2977,"requestConfigSummary":{"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","model":"doubao-seed-character-251128","modelName":"doubao-seed-character-251128","timeoutMs":4500,"maxTokens":520,"modelRoutingRole":"tr_repair_model","authMode":"bearer"},"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","coercedDraftOutput":false,"parseStrategy":"direct","promptStats":{"mode":"repair_patch","stageId":"failed_point_patch","promptPayloadLength":3722,"promptPayloadSizeLevel":"small","userPromptLength":5598,"userPromptSizeLevel":"small","messageContentLength":5617,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null,"repairIssueCount":5,"repairLinkedPointCount":2,"repairPreferredOperationCount":1,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":true,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":"dismissal_1m","lockedDeliveryMode":"group_sync","lockedAudienceMode":"parent_group_sync","lockedTheme":"anti_drowning","repairTargetIssues":["missing_required_point","missing_required_point","behavior_boundary_missing","help_channel_missing","theme_ladder_missing"],"requiredPointsToRestore":["anti_drowning.no_private_water","anti_drowning.seek_help_first"],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":true,"forbiddenAudienceSwitch":true},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[{"stageId":"failed_point_patch","mode":"repair_patch","provider":"openai-compatible","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","elapsedMs":2977,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"small","mappedFailureClass":null,"contentLength":166,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":200}]}`
- repairQuality：`{"visibleThemeIds":["traffic_safety","anti_drowning"],"repairAudience":{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false},"repairTargetIssues":["missing_required_point","missing_required_point","behavior_boundary_missing","help_channel_missing","theme_ladder_missing"],"requiredPointsToRestore":["anti_drowning.no_private_water","anti_drowning.seek_help_first"],"requiredWeatherActions":[],"requiredSceneBoundary":null,"lockedPackKind":"dismissal_1m","lockedDeliveryMode":"group_sync","lockedAudienceMode":"parent_group_sync","lockedTheme":"anti_drowning","forbiddenThemeSwitch":true,"forbiddenAudienceSwitch":true,"themeDriftDetected":false,"audienceDriftDetected":false,"missingRequiredPointStillPresent":false,"weatherActionMissingStillPresent":false}`
- task326Comparison：`null`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["behavior_boundary_missing","dismissal_content_too_thin","title_format_invalid"]`
- titleCheck：`{"firstLine":"防溺水安全提醒","hasBraceTitle":false,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","anti_drowning"],"expectedVisible":true,"unexpectedVisible":["traffic_safety"],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":["traffic_safety","anti_drowning"],"visibleThemeCount":2,"actionPointSignals":4,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":false,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
防溺水安全提醒
各位家长，放学前请提醒孩子，不私自下水游泳，有人落水先呼救找大人。校门口车多人多，路口先停一停、看清再过街，不追跑、不抢行。家长按约定地点接送，提醒孩子跟紧大人不乱穿。回家后也请再问一句、再提醒一句，一起把平安到家守住。
```

### S326_C
- 场景：weekly_5m + student_oral + 消防安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`fire_emergency_safety`
- compiledPackKind：`weekly_5m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`277`
- firstDraft.providerElapsedMs：`5524`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"medium_expand","stageId":"body_expand","promptPayloadLength":4216,"promptPayloadSizeLevel":"small","userPromptLength":5629,"userPromptSizeLevel":"small","messageContentLength":5660,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":null,"lockedDeliveryMode":null,"lockedAudienceMode":null,"lockedTheme":null,"repairTargetIssues":[],"requiredPointsToRestore":[],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":false,"forbiddenAudienceSwitch":false}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":true,"transportInvoked":true,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":200,"contentLength":249,"nonEmptyContent":true,"frontendTotalElapsedMs":2981,"providerElapsedMs":2980,"requestConfigSummary":{"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","model":"doubao-seed-character-251128","modelName":"doubao-seed-character-251128","timeoutMs":4500,"maxTokens":520,"modelRoutingRole":"tr_repair_model","authMode":"bearer"},"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","coercedDraftOutput":false,"parseStrategy":"direct","promptStats":{"mode":"repair_patch","stageId":"failed_point_patch","promptPayloadLength":5082,"promptPayloadSizeLevel":"small","userPromptLength":7543,"userPromptSizeLevel":"small","messageContentLength":7562,"lightweightFirstDraftTaskBrief":false,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null,"repairIssueCount":6,"repairLinkedPointCount":4,"repairPreferredOperationCount":1,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":true,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":"weekly_5m","lockedDeliveryMode":"oral_only","lockedAudienceMode":"student_announcement","lockedTheme":"fire_emergency_safety","repairTargetIssues":["missing_required_point","missing_required_point","missing_required_point","missing_required_point","fire_action_missing","fire_followup_missing"],"requiredPointsToRestore":["fire_emergency_safety.no_play_with_fire","fire_emergency_safety.electrical_device_boundary","fire_emergency_safety.leave_and_report_first","fire_emergency_safety.basic_escape_boundary"],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":true,"forbiddenAudienceSwitch":true},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[{"stageId":"failed_point_patch","mode":"repair_patch","provider":"openai-compatible","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","elapsedMs":2980,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"small","mappedFailureClass":null,"contentLength":249,"lightweightFirstDraftTaskBrief":false,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":500}]}`
- repairQuality：`{"visibleThemeIds":["traffic_safety","anti_drowning","fire_emergency_safety","home_safety"],"repairAudience":{"expectedAudienceMode":"student_oral","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false},"repairTargetIssues":["missing_required_point","missing_required_point","missing_required_point","missing_required_point","fire_action_missing","fire_followup_missing"],"requiredPointsToRestore":["fire_emergency_safety.no_play_with_fire","fire_emergency_safety.electrical_device_boundary","fire_emergency_safety.leave_and_report_first","fire_emergency_safety.basic_escape_boundary"],"requiredWeatherActions":[],"requiredSceneBoundary":null,"lockedPackKind":"weekly_5m","lockedDeliveryMode":"oral_only","lockedAudienceMode":"student_announcement","lockedTheme":"fire_emergency_safety","forbiddenThemeSwitch":true,"forbiddenAudienceSwitch":true,"themeDriftDetected":false,"audienceDriftDetected":false,"missingRequiredPointStillPresent":true,"weatherActionMissingStillPresent":false}`
- task326Comparison：`null`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["fire_action_missing","missing_required_point"]`
- titleCheck：`{"firstLine":"消防应急安全","hasBraceTitle":false,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","anti_drowning","fire_emergency_safety","home_safety"],"expectedVisible":true,"unexpectedVisible":["traffic_safety","anti_drowning","home_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
消防应急安全
同学们，本周我们重点学习了消防与应急疏散等安全知识。周末即将到来，老师要提醒大家注意居家日常安全、校门口交通与步行骑行安全、食品安全与饮食卫生以及防溺水与涉水安全。在家不要玩火，不随意触碰插座、电器和插线板，发现起火先远离并求助；上下学路上要注意交通安全，走路要走人行道，不在马路上追逐打闹；吃东西要注意卫生，不吃三无食品；不要到危险的水边玩耍。老师和家长一起提醒大家，要时刻注意安全哦。
```

### S326_D
- 场景：weekly_5m + parent_group + 居家安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`home_safety`
- compiledPackKind：`weekly_5m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`661`
- firstDraft.providerElapsedMs：`9412`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"medium_expand","stageId":"body_expand","promptPayloadLength":4258,"promptPayloadSizeLevel":"small","userPromptLength":5671,"userPromptSizeLevel":"small","messageContentLength":5702,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":null,"lockedDeliveryMode":null,"lockedAudienceMode":null,"lockedTheme":null,"repairTargetIssues":[],"requiredPointsToRestore":[],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":false,"forbiddenAudienceSwitch":false}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":true,"transportInvoked":true,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":200,"contentLength":325,"nonEmptyContent":true,"frontendTotalElapsedMs":3685,"providerElapsedMs":3684,"requestConfigSummary":{"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","model":"doubao-seed-character-251128","modelName":"doubao-seed-character-251128","timeoutMs":4500,"maxTokens":520,"modelRoutingRole":"tr_repair_model","authMode":"bearer"},"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","coercedDraftOutput":false,"parseStrategy":"direct","promptStats":{"mode":"repair_patch","stageId":"failed_point_patch","promptPayloadLength":4175,"promptPayloadSizeLevel":"small","userPromptLength":6332,"userPromptSizeLevel":"small","messageContentLength":6351,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null,"repairIssueCount":1,"repairLinkedPointCount":0,"repairPreferredOperationCount":1,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":"weekly_5m","lockedDeliveryMode":"oral_plus_group_sync","lockedAudienceMode":"student_action_parent_followup","lockedTheme":"home_safety","repairTargetIssues":["home_followup_missing"],"requiredPointsToRestore":["home_safety.high_place_boundary","home_safety.dangerous_items_boundary","home_safety.stranger_door_boundary","home_safety.appliance_boundary","shared.school_family_coordination"],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":true,"forbiddenAudienceSwitch":true},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[{"stageId":"failed_point_patch","mode":"repair_patch","provider":"openai-compatible","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","elapsedMs":3684,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"small","mappedFailureClass":null,"contentLength":325,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":500}]}`
- repairQuality：`{"visibleThemeIds":["traffic_safety","anti_drowning","fire_emergency_safety","home_safety","weather_safety"],"repairAudience":{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false},"repairTargetIssues":["home_followup_missing"],"requiredPointsToRestore":["home_safety.high_place_boundary","home_safety.dangerous_items_boundary","home_safety.stranger_door_boundary","home_safety.appliance_boundary","shared.school_family_coordination"],"requiredWeatherActions":[],"requiredSceneBoundary":null,"lockedPackKind":"weekly_5m","lockedDeliveryMode":"oral_plus_group_sync","lockedAudienceMode":"student_action_parent_followup","lockedTheme":"home_safety","forbiddenThemeSwitch":true,"forbiddenAudienceSwitch":true,"themeDriftDetected":false,"audienceDriftDetected":false,"missingRequiredPointStillPresent":false,"weatherActionMissingStillPresent":false}`
- task326Comparison：`null`
- deliveryBucket：`受控交付`
- finalSource：`repair`
- finalIssueTypes：`[]`
- titleCheck：`{"firstLine":"{home_safety}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","anti_drowning","fire_emergency_safety","home_safety","weather_safety"],"expectedVisible":true,"unexpectedVisible":["traffic_safety","anti_drowning","fire_emergency_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{home_safety}
各位家长，本周重点关注孩子的居家日常安全。如不靠阳台窗边玩耍，不攀爬高处；刀具、药品、清洁剂不乱碰不乱尝；独自在家不给陌生人开门；电器不会用先找家长，不乱按不乱拆。老师家长一起提醒，让我们共同保障孩子的安全。周末将至，提醒孩子注意校门口交通与步行骑行安全，接送时按约定地点等候，不在门口追跑扎堆；注意食品安全与饮食卫生，不吃三无食品；天气渐暖，也要提防孩子私自去玩水，做到防溺水“六不”。希望家长们周末能继续提醒孩子注意居家安全，如检查阳台窗边是否有危险物品、刀具药品是否妥善存放等，家校携手，确保孩子度过一个安全愉快的周末。
```

### S326_E
- 场景：holiday_30m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`holiday_30m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`812`
- firstDraft.providerElapsedMs：`10970`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"long_expand","stageId":"section_expand","promptPayloadLength":4380,"promptPayloadSizeLevel":"small","userPromptLength":5724,"userPromptSizeLevel":"small","messageContentLength":5755,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":1000,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":null,"lockedDeliveryMode":null,"lockedAudienceMode":null,"lockedTheme":null,"repairTargetIssues":[],"requiredPointsToRestore":[],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":false,"forbiddenAudienceSwitch":false}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":false,"transportInvoked":false,"mappedFailureClass":"missing_execution","httpStatus":null,"contentLength":0,"nonEmptyContent":false,"frontendTotalElapsedMs":null,"providerElapsedMs":null,"provider":null,"apiUrlSummary":null,"modelName":null,"modelRoutingRole":null,"responsePattern":null,"promptStats":null,"lightweightFirstDraftTaskBrief":false,"stageSummaries":[]}`
- repairQuality：`{"visibleThemeIds":[],"repairAudience":{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false},"repairTargetIssues":[],"requiredPointsToRestore":[],"requiredWeatherActions":[],"requiredSceneBoundary":null,"lockedPackKind":null,"lockedDeliveryMode":null,"lockedAudienceMode":null,"lockedTheme":null,"forbiddenThemeSwitch":false,"forbiddenAudienceSwitch":false,"themeDriftDetected":false,"audienceDriftDetected":false,"missingRequiredPointStillPresent":true,"weatherActionMissingStillPresent":false}`
- task326Comparison：`null`
- deliveryBucket：`暂不可交付`
- finalSource：`first_draft`
- finalIssueTypes：`["behavior_boundary_missing","fact_drift","missing_required_point","pack_structure_missing","prohibited_claim"]`
- titleCheck：`{"firstLine":"{假前防溺水安全教育提醒}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["anti_drowning"],"expectedVisible":true,"unexpectedVisible":[],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{假前防溺水安全教育提醒}
各位家长，假期将至，为了孩子们的安全，我们有一些重要的防溺水安全事项要提醒大家。
溺水是造成儿童意外死亡的主要原因之一。在假期，孩子们可能会有更多机会接触到水域，如河流、湖泊、池塘等，这些地方都存在溺水的风险。
请教育孩子做到“六不”：不私自下水游泳；不擅自与他人结伴游泳；不在无家长或教师带领的情况下游泳；不到无安全设施、无救援人员的水域游泳；不到不熟悉的水域游泳；不熟悉水性的学生不擅自下水施救。
如果发现有人溺水，不要盲目下水营救，应立即大声呼救，寻求成年人的帮助。同时，可以寻找周围的救生设备，如救生圈、绳子等，抛给溺水者。
家长在假期要加强对孩子的看护，确保孩子在自己的视线范围内。不要让孩子独自去水域玩耍，即使有其他孩子陪同也不行。
家长们，你们知道如何教导孩子识别危险水域吗？
```

### S326_F
- 场景：dismissal_1m + student_oral + 防灾减灾 pending 场景
- candidateStatus：`ready_candidate`
- recommendedTheme：`extreme_weather_general_safety`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`210`
- firstDraft.providerElapsedMs：`2992`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4218,"promptPayloadSizeLevel":"small","userPromptLength":5415,"userPromptSizeLevel":"small","messageContentLength":5446,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":null,"lockedDeliveryMode":null,"lockedAudienceMode":null,"lockedTheme":null,"repairTargetIssues":[],"requiredPointsToRestore":[],"requiredWeatherActions":[],"requiredSceneBoundary":null,"forbiddenThemeSwitch":false,"forbiddenAudienceSwitch":false}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":true,"transportInvoked":true,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":200,"contentLength":217,"nonEmptyContent":true,"frontendTotalElapsedMs":2721,"providerElapsedMs":2719,"requestConfigSummary":{"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","model":"doubao-seed-character-251128","modelName":"doubao-seed-character-251128","timeoutMs":4500,"maxTokens":520,"modelRoutingRole":"tr_repair_model","authMode":"bearer"},"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","coercedDraftOutput":false,"parseStrategy":"direct","promptStats":{"mode":"repair_patch","stageId":"failed_point_patch","promptPayloadLength":3778,"promptPayloadSizeLevel":"small","userPromptLength":5793,"userPromptSizeLevel":"small","messageContentLength":5812,"lightweightFirstDraftTaskBrief":false,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null,"repairIssueCount":3,"repairLinkedPointCount":2,"repairPreferredOperationCount":1,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":true,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false,"lockedPackKind":"dismissal_1m","lockedDeliveryMode":"oral_only","lockedAudienceMode":"student_announcement","lockedTheme":"extreme_weather_general_safety","repairTargetIssues":["missing_required_point","missing_required_point","weather_action_missing"],"requiredPointsToRestore":["extreme_weather_general_safety.check_weather_warning","extreme_weather_general_safety.commute_adjustment"],"requiredWeatherActions":["extreme_weather_general_safety.check_weather_warning","extreme_weather_general_safety.commute_adjustment"],"requiredSceneBoundary":null,"forbiddenThemeSwitch":true,"forbiddenAudienceSwitch":true},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[{"stageId":"failed_point_patch","mode":"repair_patch","provider":"openai-compatible","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","elapsedMs":2719,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"small","mappedFailureClass":null,"contentLength":217,"lightweightFirstDraftTaskBrief":false,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200}]}`
- repairQuality：`{"visibleThemeIds":["traffic_safety","weather_safety"],"repairAudience":{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false},"repairTargetIssues":["missing_required_point","missing_required_point","weather_action_missing"],"requiredPointsToRestore":["extreme_weather_general_safety.check_weather_warning","extreme_weather_general_safety.commute_adjustment"],"requiredWeatherActions":["extreme_weather_general_safety.check_weather_warning","extreme_weather_general_safety.commute_adjustment"],"requiredSceneBoundary":null,"lockedPackKind":"dismissal_1m","lockedDeliveryMode":"oral_only","lockedAudienceMode":"student_announcement","lockedTheme":"extreme_weather_general_safety","forbiddenThemeSwitch":true,"forbiddenAudienceSwitch":true,"themeDriftDetected":false,"audienceDriftDetected":false,"missingRequiredPointStillPresent":false,"weatherActionMissingStillPresent":false}`
- task326Comparison：`null`
- deliveryBucket：`受控交付`
- finalSource：`repair`
- finalIssueTypes：`["title_format_invalid"]`
- titleCheck：`{"firstLine":"交通安全提醒","hasBraceTitle":false,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","weather_safety"],"expectedVisible":false,"unexpectedVisible":["traffic_safety"],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":["traffic_safety","weather_safety"],"visibleThemeCount":2,"actionPointSignals":4,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":false,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
交通安全提醒
各位家长，今天放学前校门口车多人多，也正是孩子最容易着急、最容易顾不上看车的时候。出门前先看天气和预警，上下学路上慢一点，避开积水和低洼处。路口先停一停、看清再过街。校门口不追跑、不抢行。家长按约定地点接送，提醒孩子跟紧大人不乱穿。回家后也请再问一句、再提醒一句，看看孩子今天路上有没有把这些动作做到位，一起把平安到家守住。
```

