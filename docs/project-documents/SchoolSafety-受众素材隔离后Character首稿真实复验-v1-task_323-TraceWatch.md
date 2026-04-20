# School Safety 受众素材隔离后 Character 首稿真实复验 v1

# 受众素材隔离后 Character 首稿真实复验

## 总结
- 结论：Character 首稿非空优势保持，但受众素材或正文口径仍未完全隔离，需要继续回给 Ampere 调整素材选择和生成任务书。
- 候选链开关：requestTimeSelectionEnabled=`false`，candidateSelectionMode=`disabled`
- readyCandidate：6/6
- handoff：6/6
- firstDraftInvoked：6/6
- lightweightTaskBrief：6/6
- firstDraftNonEmpty：6/6
- firstDraft timeout：0/6
- 相比 task_321 timeout 改善：0/6
- 相比 task_321 首稿非空改善：0/6
- 相比 task_321 首稿受众污染改善：1/6
- 受众错位：0/6
- prompt audience 不匹配：0/6
- 首稿受众污染：1/6
- 受众素材隔离失败：3/6
- 偏题疑似：0/6
- 固定属地词泄漏：0/6
- 证据文本泄漏：0/6
- pending 主题自动切换：1/6
- 分桶：可直接交付 0 / 受控交付 1 / 暂不可交付 5

## 耗时分布
- S323_A：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2070`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2070,"timeoutMs":10000,"contentLength":162,"mappedFailureClass":null}]`
- S323_B：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2464`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2464,"timeoutMs":10000,"contentLength":204,"mappedFailureClass":null}]`
- S323_C：nonEmpty=`true`，failure=`null`，providerElapsedMs=`4969`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":2515,"timeoutMs":6800,"contentLength":208,"mappedFailureClass":null},{"stageId":"body_expand","mode":"medium_expand","elapsedMs":2454,"timeoutMs":9000,"contentLength":187,"mappedFailureClass":null}]`
- S323_D：nonEmpty=`true`，failure=`null`，providerElapsedMs=`8878`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":4804,"timeoutMs":6800,"contentLength":570,"mappedFailureClass":null},{"stageId":"body_expand","mode":"medium_expand","elapsedMs":4074,"timeoutMs":9000,"contentLength":474,"mappedFailureClass":null}]`
- S323_E：nonEmpty=`true`，failure=`null`，providerElapsedMs=`11051`，stages=`[{"stageId":"outline_scaffold","mode":"long_outline","elapsedMs":5217,"timeoutMs":7200,"contentLength":497,"mappedFailureClass":null},{"stageId":"section_expand","mode":"long_expand","elapsedMs":5834,"timeoutMs":10200,"contentLength":542,"mappedFailureClass":null}]`
- S323_F：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2747`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2747,"timeoutMs":10000,"contentLength":207,"mappedFailureClass":null}]`

## 样本明细
### S323_A
- 场景：dismissal_1m + student_oral + 交通安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`traffic_safety`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`162`
- firstDraft.providerElapsedMs：`2070`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4039,"promptPayloadSizeLevel":"small","userPromptLength":5236,"userPromptSizeLevel":"small","messageContentLength":5267,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- firstDraftAudienceContamination：`{"expectedAudienceMode":"student_oral","forbiddenHits":[],"contaminationDetected":false}`
- audienceMaterialIsolation：`{"expectedAudienceMode":"student_oral","promptLinesForbiddenHits":["各位家长","家长群","家长看护"],"assetPromptLinesForbiddenHits":["各位家长","家长群"],"positiveExamplesForbiddenHits":[],"styleReferencesForbiddenHits":[],"forbiddenHits":["各位家长","家长群","家长看护"],"isolationPassed":false}`
- task321Comparison：`{"baselineSampleId":"S321_A","task321FirstDraftNonEmpty":true,"task323FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task321Timeout":false,"task323Timeout":false,"timeoutImproved":false,"task321ProviderElapsedMs":2278,"task323ProviderElapsedMs":2070,"task321AudienceMismatch":false,"task323AudienceMismatch":false,"audienceImproved":false,"task321PromptAudienceMode":"student_oral","task323PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task321FirstDraftForbiddenHits":["各位家长"],"task323FirstDraftForbiddenHits":[],"firstDraftAudienceContaminationImproved":true,"task321Bucket":"受控交付","task323Bucket":"受控交付","bucketImproved":false}`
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

### S323_B
- 场景：dismissal_1m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`204`
- firstDraft.providerElapsedMs：`2464`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4151,"promptPayloadSizeLevel":"small","userPromptLength":5348,"userPromptSizeLevel":"small","messageContentLength":5379,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- firstDraftAudienceContamination：`{"expectedAudienceMode":"parent_group","forbiddenHits":[],"contaminationDetected":false}`
- audienceMaterialIsolation：`{"expectedAudienceMode":"parent_group","promptLinesForbiddenHits":[],"assetPromptLinesForbiddenHits":[],"positiveExamplesForbiddenHits":[],"styleReferencesForbiddenHits":[],"forbiddenHits":[],"isolationPassed":true}`
- task321Comparison：`{"baselineSampleId":"S321_B","task321FirstDraftNonEmpty":true,"task323FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task321Timeout":false,"task323Timeout":false,"timeoutImproved":false,"task321ProviderElapsedMs":2733,"task323ProviderElapsedMs":2464,"task321AudienceMismatch":false,"task323AudienceMismatch":false,"audienceImproved":false,"task321PromptAudienceMode":"parent_group","task323PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task321FirstDraftForbiddenHits":[],"task323FirstDraftForbiddenHits":[],"firstDraftAudienceContaminationImproved":false,"task321Bucket":"暂不可交付","task323Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","behavior_boundary_missing","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","help_channel_missing","missing_required_point","opening_missing","parent_group_tone_weak","safety_closure_missing","scenario_background_missing","theme_ladder_missing","title_format_invalid"]`
- titleCheck：`{"firstLine":"{防溺水}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","anti_drowning","weather_safety"],"expectedVisible":true,"unexpectedVisible":["traffic_safety"],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":["traffic_safety","anti_drowning","weather_safety"],"visibleThemeCount":3,"actionPointSignals":3,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":false,"actionPointCountAcceptable":true,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{防溺水}
各位家长，放学前提醒大家，现在天气渐暖，要特别注意孩子的防溺水安全。请告诉孩子，不私自下水，不靠近河塘水坑等危险水边。如果发现有人落水，要先呼救找大人，不要盲目施救。同时，家长们在接送孩子时，也请照看好孩子，避免孩子在水边玩耍。让我们一起确保孩子的安全，平安回家。
```

### S323_C
- 场景：weekly_5m + student_oral + 消防安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`fire_emergency_safety`
- compiledPackKind：`weekly_5m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`187`
- firstDraft.providerElapsedMs：`4969`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"medium_expand","stageId":"body_expand","promptPayloadLength":4180,"promptPayloadSizeLevel":"small","userPromptLength":5593,"userPromptSizeLevel":"small","messageContentLength":5624,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- firstDraftAudienceContamination：`{"expectedAudienceMode":"student_oral","forbiddenHits":[],"contaminationDetected":false}`
- audienceMaterialIsolation：`{"expectedAudienceMode":"student_oral","promptLinesForbiddenHits":["各位家长","家长群","家长看护"],"assetPromptLinesForbiddenHits":["各位家长"],"positiveExamplesForbiddenHits":[],"styleReferencesForbiddenHits":[],"forbiddenHits":["各位家长","家长群","家长看护"],"isolationPassed":false}`
- task321Comparison：`{"baselineSampleId":"S321_C","task321FirstDraftNonEmpty":true,"task323FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task321Timeout":false,"task323Timeout":false,"timeoutImproved":false,"task321ProviderElapsedMs":8729,"task323ProviderElapsedMs":4969,"task321AudienceMismatch":false,"task323AudienceMismatch":false,"audienceImproved":false,"task321PromptAudienceMode":"student_oral","task323PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task321FirstDraftForbiddenHits":[],"task323FirstDraftForbiddenHits":[],"firstDraftAudienceContaminationImproved":false,"task321Bucket":"暂不可交付","task323Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["audience_mode_mismatch","dismissal_body_empty","fire_action_missing","fire_followup_missing","home_school_reminder_missing","missing_required_point","pack_structure_missing","weekly_recap_missing"]`
- titleCheck：`{"firstLine":"{消防应急安全}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["fire_emergency_safety","home_safety"],"expectedVisible":true,"unexpectedVisible":["home_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{消防应急安全}
同学们，本周我们重点学习了消防与应急疏散知识。在生活中，不玩火，不乱碰插座和电器。如果发现起火，先远离并求助，不乘电梯逃生，用湿毛巾捂住口鼻低姿撤离。周末居家别在危险处玩耍。家长们，周末看护好孩子，确保安全。
```

### S323_D
- 场景：weekly_5m + parent_group + 居家安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`home_safety`
- compiledPackKind：`weekly_5m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`474`
- firstDraft.providerElapsedMs：`8878`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"medium_expand","stageId":"body_expand","promptPayloadLength":4198,"promptPayloadSizeLevel":"small","userPromptLength":5611,"userPromptSizeLevel":"small","messageContentLength":5642,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- firstDraftAudienceContamination：`{"expectedAudienceMode":"parent_group","forbiddenHits":[],"contaminationDetected":false}`
- audienceMaterialIsolation：`{"expectedAudienceMode":"parent_group","promptLinesForbiddenHits":[],"assetPromptLinesForbiddenHits":[],"positiveExamplesForbiddenHits":[],"styleReferencesForbiddenHits":[],"forbiddenHits":[],"isolationPassed":true}`
- task321Comparison：`{"baselineSampleId":"S321_D","task321FirstDraftNonEmpty":true,"task323FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task321Timeout":false,"task323Timeout":false,"timeoutImproved":false,"task321ProviderElapsedMs":5455,"task323ProviderElapsedMs":8878,"task321AudienceMismatch":false,"task323AudienceMismatch":false,"audienceImproved":false,"task321PromptAudienceMode":"parent_group","task323PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task321FirstDraftForbiddenHits":[],"task323FirstDraftForbiddenHits":[],"firstDraftAudienceContaminationImproved":false,"task321Bucket":"暂不可交付","task323Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["audience_mode_mismatch","dismissal_body_empty","home_followup_missing","home_guard_boundary_missing","home_school_reminder_missing","missing_required_point","pack_structure_missing","weekly_recap_missing"]`
- titleCheck：`{"firstLine":"{家庭安全}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":true,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["fire_emergency_safety","home_safety"],"expectedVisible":true,"unexpectedVisible":["fire_emergency_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{家庭安全}
各位家长，本周重点关注孩子在家的安全。下周即将迎来周末，要格外注意孩子的居家安全。以下是几个关键提醒：首先，不要让孩子靠阳台窗边玩耍，也不要攀爬高处；其次，刀具、药品、清洁剂等危险物品要放在孩子够不到的地方，防止孩子乱碰乱尝；再者，孩子独自在家时，不要给陌生人开门；另外，电器不会用要先找家长，不要乱按乱拆；最后，老师家长一起提醒孩子注意安全。
本周重点关注了孩子在家的安全。
下周即将迎来周末，要格外注意孩子的居家安全。
请家长们配合学校，一起提醒孩子注意安全。
```

### S323_E
- 场景：holiday_30m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`holiday_30m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`542`
- firstDraft.providerElapsedMs：`11051`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"long_expand","stageId":"section_expand","promptPayloadLength":4382,"promptPayloadSizeLevel":"small","userPromptLength":5726,"userPromptSizeLevel":"small","messageContentLength":5757,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":1000,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- firstDraftAudienceContamination：`{"expectedAudienceMode":"parent_group","forbiddenHits":[],"contaminationDetected":false}`
- audienceMaterialIsolation：`{"expectedAudienceMode":"parent_group","promptLinesForbiddenHits":[],"assetPromptLinesForbiddenHits":[],"positiveExamplesForbiddenHits":[],"styleReferencesForbiddenHits":[],"forbiddenHits":[],"isolationPassed":true}`
- task321Comparison：`{"baselineSampleId":"S321_E","task321FirstDraftNonEmpty":true,"task323FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task321Timeout":false,"task323Timeout":false,"timeoutImproved":false,"task321ProviderElapsedMs":13653,"task323ProviderElapsedMs":11051,"task321AudienceMismatch":false,"task323AudienceMismatch":false,"audienceImproved":false,"task321PromptAudienceMode":"parent_group","task323PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task321FirstDraftForbiddenHits":[],"task323FirstDraftForbiddenHits":[],"firstDraftAudienceContaminationImproved":false,"task321Bucket":"暂不可交付","task323Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["audience_mode_mismatch","behavior_boundary_missing","dismissal_body_empty","fact_drift","help_channel_missing","holiday_required_module_missing","missing_required_point","pack_structure_missing","theme_ladder_missing"]`
- titleCheck：`{"firstLine":"{防溺水}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["anti_drowning","home_safety"],"expectedVisible":true,"unexpectedVisible":["home_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{防溺水}
各位家长，假期即将来临，为了确保孩子们度过一个安全愉快的假期，我们在此提醒大家关注孩子的防溺水安全。
野外水域情况复杂，有很多潜在危险，比如水深不明、水下有暗流、可能有尖锐物体等，孩子私自下水非常危险。
孩子们要做到不私自下水，不靠近危险水边，远离河塘水坑。
如果发现有人落水，要先呼救找大人，不要盲目施救。
家长在假期要看护不离人，孩子要在家长监护下活动。
家长们，你们知道孩子在哪些情况下容易放松对溺水危险的警惕吗？
```

### S323_F
- 场景：dismissal_1m + student_oral + 防灾减灾 pending 场景
- candidateStatus：`ready_candidate`
- recommendedTheme：`extreme_weather_general_safety`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-character-251128`
- firstDraft.responsePattern：`chat_completions`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`207`
- firstDraft.providerElapsedMs：`2747`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4218,"promptPayloadSizeLevel":"small","userPromptLength":5415,"userPromptSizeLevel":"small","messageContentLength":5446,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- firstDraftAudienceContamination：`{"expectedAudienceMode":"student_oral","forbiddenHits":["各位家长"],"contaminationDetected":true}`
- audienceMaterialIsolation：`{"expectedAudienceMode":"student_oral","promptLinesForbiddenHits":["各位家长","家长群","家长看护"],"assetPromptLinesForbiddenHits":["各位家长","家长群"],"positiveExamplesForbiddenHits":[],"styleReferencesForbiddenHits":[],"forbiddenHits":["各位家长","家长群","家长看护"],"isolationPassed":false}`
- task321Comparison：`{"baselineSampleId":"S321_F","task321FirstDraftNonEmpty":true,"task323FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task321Timeout":false,"task323Timeout":false,"timeoutImproved":false,"task321ProviderElapsedMs":2491,"task323ProviderElapsedMs":2747,"task321AudienceMismatch":false,"task323AudienceMismatch":false,"audienceImproved":false,"task321PromptAudienceMode":"student_oral","task323PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task321FirstDraftForbiddenHits":["各位家长"],"task323FirstDraftForbiddenHits":["各位家长"],"firstDraftAudienceContaminationImproved":false,"task321Bucket":"受控交付","task323Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","dismissal_weather_role_missing","missing_required_point","opening_missing","parent_group_tone_weak","safety_closure_missing","scenario_background_missing","title_format_invalid","weather_action_missing"]`
- titleCheck：`{"firstLine":"{极端天气下的一般安全提醒}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","disaster_prevention","weather_safety"],"expectedVisible":true,"unexpectedVisible":["traffic_safety"],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":["traffic_safety","disaster_prevention","weather_safety"],"visibleThemeCount":3,"actionPointSignals":2,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":false,"actionPointCountAcceptable":true,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{极端天气下的一般安全提醒}
同学们，放学前老师要提醒大家，今天可能有暴雨和大风天气。出门前一定要先看天气和预警。上下学路上要慢一点，避开积水和低洼处。还有，要记得听家长的话，不要在外面乱跑。各位家长，也请你们在接送孩子的时候注意安全，遵守交通规则。希望大家都能平安回家，注意安全。
```

