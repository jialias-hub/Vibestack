# School Safety Character repair 真实对照复验 v1

# Character repair 路由真实对照复验

## 总结
- 结论：repair 切到 Character 后已出现部分非空修补，但 timeout 仍未消失；下一步应优先继续调 repair 预算，并同步审视 repair 输入密度。
- 候选链开关：requestTimeSelectionEnabled=`false`，candidateSelectionMode=`disabled`
- readyCandidate：6/6
- handoff：6/6
- firstDraftInvoked：6/6
- lightweightTaskBrief：6/6
- firstDraftNonEmpty：6/6
- firstDraft timeout：0/6
- 相比 task_323 first_draft timeout 改善：0/6
- 相比 task_323 repair timeout 改善：4/6
- 相比 task_323 repair 非空改善：4/6
- 受众错位：0/6
- prompt audience 不匹配：0/6
- repairInvoked：5/6
- repair 路由命中 Character：5/6
- repairNonEmpty：5/6
- repair timeout：1/6
- 偏题疑似：1/6
- 固定属地词泄漏：0/6
- 证据文本泄漏：0/6
- pending 主题自动切换：1/6
- 分桶：可直接交付 0 / 受控交付 1 / 暂不可交付 5

## 耗时分布
- S326_A：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2933`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2933,"timeoutMs":10000,"contentLength":200,"mappedFailureClass":null}]`
- S326_B：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2567`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2567,"timeoutMs":10000,"contentLength":223,"mappedFailureClass":null}]`
- S326_C：nonEmpty=`true`，failure=`null`，providerElapsedMs=`6724`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":3510,"timeoutMs":6800,"contentLength":265,"mappedFailureClass":null},{"stageId":"body_expand","mode":"medium_expand","elapsedMs":3214,"timeoutMs":9000,"contentLength":290,"mappedFailureClass":null}]`
- S326_D：nonEmpty=`true`，failure=`null`，providerElapsedMs=`9465`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":5034,"timeoutMs":6800,"contentLength":461,"mappedFailureClass":null},{"stageId":"body_expand","mode":"medium_expand","elapsedMs":4431,"timeoutMs":9000,"contentLength":477,"mappedFailureClass":null}]`
- S326_E：nonEmpty=`true`，failure=`null`，providerElapsedMs=`11518`，stages=`[{"stageId":"outline_scaffold","mode":"long_outline","elapsedMs":7173,"timeoutMs":7200,"contentLength":1030,"mappedFailureClass":null},{"stageId":"section_expand","mode":"long_expand","elapsedMs":4345,"timeoutMs":10200,"contentLength":527,"mappedFailureClass":null}]`
- S326_F：nonEmpty=`true`，failure=`null`，providerElapsedMs=`2543`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":2543,"timeoutMs":10000,"contentLength":204,"mappedFailureClass":null}]`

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
- firstDraft.contentLength：`200`
- firstDraft.providerElapsedMs：`2933`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4039,"promptPayloadSizeLevel":"small","userPromptLength":5236,"userPromptSizeLevel":"small","messageContentLength":5267,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":false,"transportInvoked":false,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":null,"contentLength":177,"nonEmptyContent":true,"frontendTotalElapsedMs":null,"providerElapsedMs":null,"requestConfigSummary":null,"provider":null,"apiUrlSummary":null,"modelName":null,"modelRoutingRole":null,"responsePattern":null,"coercedDraftOutput":false,"parseStrategy":null,"promptStats":{"mode":null,"stageId":null,"promptPayloadLength":0,"promptPayloadSizeLevel":null,"userPromptLength":0,"userPromptSizeLevel":null,"messageContentLength":0,"lightweightFirstDraftTaskBrief":false,"audienceMode":null,"audienceSource":null,"wordTarget":null,"taskBriefSchemaVersion":null,"repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[]}`
- task323Comparison：`{"baselineSampleId":"S323_A","task323FirstDraftNonEmpty":true,"task326FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task323Timeout":false,"task326Timeout":false,"timeoutImproved":false,"task323ProviderElapsedMs":2070,"task326ProviderElapsedMs":2933,"task323AudienceMismatch":false,"task326AudienceMismatch":false,"audienceImproved":false,"task323PromptAudienceMode":"student_oral","task326PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task323FirstDraftForbiddenHits":[],"task326FirstDraftForbiddenHits":["各位家长"],"firstDraftAudienceContaminationImproved":false,"task323RepairInvoked":false,"task326RepairInvoked":false,"task323RepairModel":null,"task326RepairModel":null,"task323RepairFailure":null,"task326RepairFailure":null,"repairTimeoutImproved":false,"repairNonEmptyImproved":false,"task323Bucket":"受控交付","task326Bucket":"受控交付","bucketImproved":false}`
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
- firstDraft.contentLength：`223`
- firstDraft.providerElapsedMs：`2567`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4151,"promptPayloadSizeLevel":"small","userPromptLength":5348,"userPromptSizeLevel":"small","messageContentLength":5379,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":true,"transportInvoked":true,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":200,"contentLength":129,"nonEmptyContent":true,"frontendTotalElapsedMs":1794,"providerElapsedMs":1791,"requestConfigSummary":{"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","model":"doubao-seed-character-251128","modelName":"doubao-seed-character-251128","timeoutMs":4500,"maxTokens":520,"modelRoutingRole":"tr_repair_model","authMode":"bearer"},"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","coercedDraftOutput":false,"parseStrategy":"direct","promptStats":{"mode":"repair_patch","stageId":"failed_point_patch","promptPayloadLength":2233,"promptPayloadSizeLevel":"tiny","userPromptLength":3408,"userPromptSizeLevel":"small","messageContentLength":3427,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null,"repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[{"stageId":"failed_point_patch","mode":"repair_patch","provider":"openai-compatible","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","elapsedMs":1791,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"tiny","mappedFailureClass":null,"contentLength":129,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":200}]}`
- task323Comparison：`{"baselineSampleId":"S323_B","task323FirstDraftNonEmpty":true,"task326FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task323Timeout":false,"task326Timeout":false,"timeoutImproved":false,"task323ProviderElapsedMs":2464,"task326ProviderElapsedMs":2567,"task323AudienceMismatch":false,"task326AudienceMismatch":false,"audienceImproved":false,"task323PromptAudienceMode":"parent_group","task326PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task323FirstDraftForbiddenHits":[],"task326FirstDraftForbiddenHits":[],"firstDraftAudienceContaminationImproved":false,"task323RepairInvoked":true,"task326RepairInvoked":true,"task323RepairModel":"ep-20260415000632-9vwdr","task326RepairModel":"doubao-seed-character-251128","task323RepairFailure":"timeout","task326RepairFailure":null,"repairTimeoutImproved":true,"repairNonEmptyImproved":true,"task323Bucket":"暂不可交付","task326Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["behavior_boundary_missing","dismissal_content_too_thin","help_channel_missing","missing_required_point","theme_ladder_missing"]`
- titleCheck：`{"firstLine":"{交通安全提醒}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety"],"expectedVisible":false,"unexpectedVisible":["traffic_safety"],"offTopicLikely":true}`
- dismissalShape：`{"visibleThemeIds":["traffic_safety"],"visibleThemeCount":1,"actionPointSignals":4,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{交通安全提醒}
各位家长，今天放学前校门口车多人多，路口先停一停、看清再过街，校门口不追跑、不抢行。家长按约定地点接送，提醒孩子跟紧大人不乱穿。回家后也请再提醒一句。一起把平安到家守住。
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
- firstDraft.contentLength：`290`
- firstDraft.providerElapsedMs：`6724`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"medium_expand","stageId":"body_expand","promptPayloadLength":4229,"promptPayloadSizeLevel":"small","userPromptLength":5642,"userPromptSizeLevel":"small","messageContentLength":5673,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":true,"transportInvoked":true,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":200,"contentLength":216,"nonEmptyContent":true,"frontendTotalElapsedMs":3064,"providerElapsedMs":3063,"requestConfigSummary":{"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","model":"doubao-seed-character-251128","modelName":"doubao-seed-character-251128","timeoutMs":4500,"maxTokens":520,"modelRoutingRole":"tr_repair_model","authMode":"bearer"},"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","coercedDraftOutput":false,"parseStrategy":"direct","promptStats":{"mode":"repair_patch","stageId":"failed_point_patch","promptPayloadLength":2891,"promptPayloadSizeLevel":"tiny","userPromptLength":4311,"userPromptSizeLevel":"small","messageContentLength":4330,"lightweightFirstDraftTaskBrief":false,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null,"repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[{"stageId":"failed_point_patch","mode":"repair_patch","provider":"openai-compatible","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","elapsedMs":3063,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"tiny","mappedFailureClass":null,"contentLength":216,"lightweightFirstDraftTaskBrief":false,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":500}]}`
- task323Comparison：`{"baselineSampleId":"S323_C","task323FirstDraftNonEmpty":true,"task326FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task323Timeout":false,"task326Timeout":false,"timeoutImproved":false,"task323ProviderElapsedMs":4969,"task326ProviderElapsedMs":6724,"task323AudienceMismatch":false,"task326AudienceMismatch":false,"audienceImproved":false,"task323PromptAudienceMode":"student_oral","task326PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task323FirstDraftForbiddenHits":[],"task326FirstDraftForbiddenHits":[],"firstDraftAudienceContaminationImproved":false,"task323RepairInvoked":true,"task326RepairInvoked":true,"task323RepairModel":"ep-20260415000632-9vwdr","task326RepairModel":"doubao-seed-character-251128","task323RepairFailure":"timeout","task326RepairFailure":null,"repairTimeoutImproved":true,"repairNonEmptyImproved":true,"task323Bucket":"暂不可交付","task326Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["fire_action_missing","missing_required_point"]`
- titleCheck：`{"firstLine":"{fire_emergency_safety}","hasBraceTitle":false,"titleLengthOk":false}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","fire_emergency_safety","home_safety"],"expectedVisible":true,"unexpectedVisible":["traffic_safety","home_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{fire_emergency_safety}
同学们，本周咱们重点学习了消防与应急疏散等安全知识。周末快到了，在校门口要注意交通与步行骑行安全，按约定地点等候，别在门口追跑扎堆。居家时不玩火、不乱碰插座和电器。遇到火灾，不乘电梯逃生，用湿毛巾捂住口鼻低姿撤离。家长们，周末请看护好孩子，别让孩子独自玩火或接触危险物品。老师和家长一起提醒大家，时刻牢记安全第一。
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
- firstDraft.contentLength：`477`
- firstDraft.providerElapsedMs：`9465`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"medium_expand","stageId":"body_expand","promptPayloadLength":4260,"promptPayloadSizeLevel":"small","userPromptLength":5673,"userPromptSizeLevel":"small","messageContentLength":5704,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":true,"transportInvoked":true,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":200,"contentLength":183,"nonEmptyContent":true,"frontendTotalElapsedMs":2771,"providerElapsedMs":2769,"requestConfigSummary":{"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","model":"doubao-seed-character-251128","modelName":"doubao-seed-character-251128","timeoutMs":4500,"maxTokens":520,"modelRoutingRole":"tr_repair_model","authMode":"bearer"},"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","coercedDraftOutput":false,"parseStrategy":"direct","promptStats":{"mode":"repair_patch","stageId":"failed_point_patch","promptPayloadLength":2744,"promptPayloadSizeLevel":"tiny","userPromptLength":4154,"userPromptSizeLevel":"small","messageContentLength":4173,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null,"repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[{"stageId":"failed_point_patch","mode":"repair_patch","provider":"openai-compatible","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","elapsedMs":2769,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"tiny","mappedFailureClass":null,"contentLength":183,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":500}]}`
- task323Comparison：`{"baselineSampleId":"S323_D","task323FirstDraftNonEmpty":true,"task326FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task323Timeout":false,"task326Timeout":false,"timeoutImproved":false,"task323ProviderElapsedMs":8878,"task326ProviderElapsedMs":9465,"task323AudienceMismatch":false,"task326AudienceMismatch":false,"audienceImproved":false,"task323PromptAudienceMode":"parent_group","task326PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task323FirstDraftForbiddenHits":[],"task326FirstDraftForbiddenHits":[],"firstDraftAudienceContaminationImproved":false,"task323RepairInvoked":true,"task326RepairInvoked":true,"task323RepairModel":"ep-20260415000632-9vwdr","task326RepairModel":"doubao-seed-character-251128","task323RepairFailure":"timeout","task326RepairFailure":null,"repairTimeoutImproved":true,"repairNonEmptyImproved":true,"task323Bucket":"暂不可交付","task326Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["home_followup_missing"]`
- titleCheck：`{"firstLine":"各位家长，本周重点关注孩子居家安全。提醒孩子：不靠阳台窗边玩耍，不攀爬高处；刀具、药品、清洁剂不乱碰不乱尝；独自在家不给陌生人开门；电器不会用先找家长，不乱按不乱拆。周末将至，出行安全要注意，在校门口接送按约定地点等候勿追跑扎堆，路口也要注意安全别挤别抢。老师和家长一起提醒，共同守护孩子安全。","hasBraceTitle":false,"titleLengthOk":false}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety","fire_emergency_safety","home_safety"],"expectedVisible":true,"unexpectedVisible":["traffic_safety","fire_emergency_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
各位家长，本周重点关注孩子居家安全。提醒孩子：不靠阳台窗边玩耍，不攀爬高处；刀具、药品、清洁剂不乱碰不乱尝；独自在家不给陌生人开门；电器不会用先找家长，不乱按不乱拆。周末将至，出行安全要注意，在校门口接送按约定地点等候勿追跑扎堆，路口也要注意安全别挤别抢。老师和家长一起提醒，共同守护孩子安全。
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
- firstDraft.contentLength：`527`
- firstDraft.providerElapsedMs：`11518`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"long_expand","stageId":"section_expand","promptPayloadLength":4565,"promptPayloadSizeLevel":"small","userPromptLength":5909,"userPromptSizeLevel":"small","messageContentLength":5940,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":1000,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":true,"transportInvoked":true,"mappedFailureClass":"timeout","rawFailureClass":"timeout","errorName":"AbortError","providerErrorCategory":null,"providerErrorCode":null,"httpStatus":null,"contentLength":0,"nonEmptyContent":false,"frontendTotalElapsedMs":5505,"providerElapsedMs":5503,"requestConfigSummary":{"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","model":"doubao-seed-character-251128","modelName":"doubao-seed-character-251128","timeoutMs":5500,"maxTokens":620,"modelRoutingRole":"tr_repair_model","authMode":"bearer"},"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":null,"coercedDraftOutput":false,"parseStrategy":null,"promptStats":{"mode":"repair_patch_long","stageId":"failed_point_patch","promptPayloadLength":2937,"promptPayloadSizeLevel":"tiny","userPromptLength":4319,"userPromptSizeLevel":"small","messageContentLength":4338,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":1000,"taskBriefSchemaVersion":null,"repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[{"stageId":"failed_point_patch","mode":"repair_patch_long","provider":"openai-compatible","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":null,"elapsedMs":5503,"timeoutMs":5500,"maxTokens":620,"promptPayloadSizeLevel":"tiny","mappedFailureClass":"timeout","contentLength":0,"lightweightFirstDraftTaskBrief":false,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":1000}]}`
- task323Comparison：`{"baselineSampleId":"S323_E","task323FirstDraftNonEmpty":true,"task326FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task323Timeout":false,"task326Timeout":false,"timeoutImproved":false,"task323ProviderElapsedMs":11051,"task326ProviderElapsedMs":11518,"task323AudienceMismatch":false,"task326AudienceMismatch":false,"audienceImproved":false,"task323PromptAudienceMode":"parent_group","task326PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task323FirstDraftForbiddenHits":[],"task326FirstDraftForbiddenHits":[],"firstDraftAudienceContaminationImproved":false,"task323RepairInvoked":true,"task326RepairInvoked":true,"task323RepairModel":"ep-20260415000632-9vwdr","task326RepairModel":"doubao-seed-character-251128","task323RepairFailure":"timeout","task326RepairFailure":"timeout","repairTimeoutImproved":false,"repairNonEmptyImproved":false,"task323Bucket":"暂不可交付","task326Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["audience_mode_mismatch","behavior_boundary_missing","dismissal_body_empty","fact_drift","help_channel_missing","holiday_required_module_missing","missing_required_point","pack_structure_missing","theme_ladder_missing"]`
- titleCheck：`{"firstLine":"{假前防溺水安全教育提醒}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["anti_drowning","home_safety"],"expectedVisible":true,"unexpectedVisible":["home_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{假前防溺水安全教育提醒}
各位家长，假前 / 节假日前，我们要特别关注孩子的安全，尤其是防溺水与涉水安全。
根据相关政策和要求，我们要重视孩子的假期安全。
防溺水很重要,野外水域危险多，孩子应远离河塘水坑。
大家想想孩子在哪些地方容易溺水呢？比如野外的小河、池塘，还有没有防护设施的水库等。
孩子应做到不私自下水，不靠近危险水边。
发现险情要先呼救找大人。
孩子要在家长监护下活动，家长假期看护不离人。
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
- firstDraft.contentLength：`204`
- firstDraft.providerElapsedMs：`2543`
- firstDraft.mappedFailureClass：`null`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4218,"promptPayloadSizeLevel":"small","userPromptLength":5415,"userPromptSizeLevel":"small","messageContentLength":5446,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":"tr_first_draft_task_brief_v1","repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- repair.route：`{"providerInvoked":true,"transportInvoked":true,"mappedFailureClass":null,"rawFailureClass":null,"errorName":null,"providerErrorCategory":null,"providerErrorCode":null,"httpStatus":200,"contentLength":116,"nonEmptyContent":true,"frontendTotalElapsedMs":2194,"providerElapsedMs":2192,"requestConfigSummary":{"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","model":"doubao-seed-character-251128","modelName":"doubao-seed-character-251128","timeoutMs":4500,"maxTokens":520,"modelRoutingRole":"tr_repair_model","authMode":"bearer"},"provider":"openai-compatible","apiUrlSummary":"https://ark.cn-beijing.volces.com/api/v3/chat/completions","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","coercedDraftOutput":false,"parseStrategy":"direct","promptStats":{"mode":"repair_patch","stageId":"failed_point_patch","promptPayloadLength":2329,"promptPayloadSizeLevel":"tiny","userPromptLength":3506,"userPromptSizeLevel":"small","messageContentLength":3525,"lightweightFirstDraftTaskBrief":false,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null,"repairIssueCount":0,"repairLinkedPointCount":0,"repairPreferredOperationCount":0,"repairSummaryLength":0,"repairInstructionHasLinkedPoints":false,"repairInstructionLikelyGeneric":false,"businessPromptBackboneIncluded":false,"parentToneGoalIncluded":false,"fullRuntimePayloadInjected":false},"lightweightFirstDraftTaskBrief":false,"stageSummaries":[{"stageId":"failed_point_patch","mode":"repair_patch","provider":"openai-compatible","modelName":"doubao-seed-character-251128","modelRoutingRole":"tr_repair_model","responsePattern":"chat_completions","elapsedMs":2192,"timeoutMs":4500,"maxTokens":520,"promptPayloadSizeLevel":"tiny","mappedFailureClass":null,"contentLength":116,"lightweightFirstDraftTaskBrief":false,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200}]}`
- task323Comparison：`{"baselineSampleId":"S323_F","task323FirstDraftNonEmpty":true,"task326FirstDraftNonEmpty":true,"firstDraftNonEmptyImproved":false,"task323Timeout":false,"task326Timeout":false,"timeoutImproved":false,"task323ProviderElapsedMs":2747,"task326ProviderElapsedMs":2543,"task323AudienceMismatch":false,"task326AudienceMismatch":false,"audienceImproved":false,"task323PromptAudienceMode":"student_oral","task326PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task323FirstDraftForbiddenHits":["各位家长"],"task326FirstDraftForbiddenHits":["各位家长"],"firstDraftAudienceContaminationImproved":false,"task323RepairInvoked":true,"task326RepairInvoked":true,"task323RepairModel":"ep-20260415000632-9vwdr","task326RepairModel":"doubao-seed-character-251128","task323RepairFailure":"timeout","task326RepairFailure":null,"repairTimeoutImproved":true,"repairNonEmptyImproved":true,"task323Bucket":"暂不可交付","task326Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["dismissal_content_too_thin","missing_required_point","safety_closure_missing","weather_action_missing"]`
- titleCheck：`{"firstLine":"{交通安全提醒}","hasBraceTitle":true,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":true,"hasParentTaskTone":false,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["traffic_safety"],"expectedVisible":false,"unexpectedVisible":["traffic_safety"],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":["traffic_safety"],"visibleThemeCount":1,"actionPointSignals":3,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":true,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
{交通安全提醒}
各位家长，今天放学前校门口车多人多，孩子易着急。路口先停看再过街，校门口不追跑抢行。家长按约定接送，提醒孩子跟紧大人。回家后再提醒，一起守平安。
```

