# School Safety 轻量首稿任务书后 Ark Seed2 真实复验 v1

# Ark Seed2 Lite 止血后真实业务生成复验

## 总结
- 结论：task_319 的受众归并修复已在真实链路生效，但 Ark Seed2 Lite 首稿非空率仍为 0；当前主问题仍然是 timeout/阶段设计，而不是受众口径。
- 候选链开关：requestTimeSelectionEnabled=`false`，candidateSelectionMode=`disabled`
- readyCandidate：6/6
- handoff：6/6
- firstDraftInvoked：6/6
- lightweightTaskBrief：6/6
- firstDraftNonEmpty：0/6
- firstDraft timeout：6/6
- 相比 task_318 timeout 改善：0/6
- 相比 task_318 首稿非空改善：0/6
- 相比 task_318 prompt audience 改善：2/6
- 受众错位：0/6
- prompt audience 不匹配：0/6
- 偏题疑似：0/6
- 固定属地词泄漏：0/6
- 证据文本泄漏：0/6
- pending 主题自动切换：1/6
- 分桶：可直接交付 0 / 受控交付 3 / 暂不可交付 3

## 耗时分布
- S320_A：nonEmpty=`false`，failure=`timeout`，providerElapsedMs=`17606`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":10003,"timeoutMs":10000,"contentLength":0,"mappedFailureClass":"timeout"},{"stageId":"timeout_retry","mode":"retry_compact","elapsedMs":7603,"timeoutMs":7600,"contentLength":0,"mappedFailureClass":"timeout"}]`
- S320_B：nonEmpty=`false`，failure=`timeout`，providerElapsedMs=`17606`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":10003,"timeoutMs":10000,"contentLength":0,"mappedFailureClass":"timeout"},{"stageId":"timeout_retry","mode":"retry_compact","elapsedMs":7603,"timeoutMs":7600,"contentLength":0,"mappedFailureClass":"timeout"}]`
- S320_C：nonEmpty=`false`，failure=`timeout`，providerElapsedMs=`14365`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":6803,"timeoutMs":6800,"contentLength":0,"mappedFailureClass":"timeout"},{"stageId":"timeout_retry","mode":"retry_compact","elapsedMs":7562,"timeoutMs":7560,"contentLength":0,"mappedFailureClass":"timeout"}]`
- S320_D：nonEmpty=`false`，failure=`timeout`，providerElapsedMs=`14364`，stages=`[{"stageId":"outline_scaffold","mode":"medium_outline","elapsedMs":6802,"timeoutMs":6800,"contentLength":0,"mappedFailureClass":"timeout"},{"stageId":"timeout_retry","mode":"retry_compact","elapsedMs":7562,"timeoutMs":7560,"contentLength":0,"mappedFailureClass":"timeout"}]`
- S320_E：nonEmpty=`false`，failure=`timeout`，providerElapsedMs=`15568`，stages=`[{"stageId":"outline_scaffold","mode":"long_outline","elapsedMs":7202,"timeoutMs":7200,"contentLength":0,"mappedFailureClass":"timeout"},{"stageId":"timeout_retry","mode":"retry_compact","elapsedMs":8366,"timeoutMs":8364,"contentLength":0,"mappedFailureClass":"timeout"}]`
- S320_F：nonEmpty=`false`，failure=`timeout`，providerElapsedMs=`17604`，stages=`[{"stageId":"compose_direct","mode":"short_direct","elapsedMs":10001,"timeoutMs":10000,"contentLength":0,"mappedFailureClass":"timeout"},{"stageId":"timeout_retry","mode":"retry_compact","elapsedMs":7603,"timeoutMs":7600,"contentLength":0,"mappedFailureClass":"timeout"}]`

## 样本明细
### S320_A
- 场景：dismissal_1m + student_oral + 交通安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`traffic_safety`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`0`
- firstDraft.providerElapsedMs：`17606`
- firstDraft.mappedFailureClass：`timeout`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":3901,"promptPayloadSizeLevel":"small","userPromptLength":5098,"userPromptSizeLevel":"small","messageContentLength":5129,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task318Comparison：`{"baselineSampleId":"S318_A","task318FirstDraftNonEmpty":false,"task320FirstDraftNonEmpty":false,"firstDraftNonEmptyImproved":false,"task318Timeout":true,"task320Timeout":true,"timeoutImproved":false,"task318ProviderElapsedMs":12253,"task320ProviderElapsedMs":17606,"task318AudienceMismatch":false,"task320AudienceMismatch":false,"audienceImproved":false,"task318PromptAudienceMode":"student_oral","task320PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task318Bucket":"受控交付","task320Bucket":"受控交付","bucketImproved":false}`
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

### S320_B
- 场景：dismissal_1m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`0`
- firstDraft.providerElapsedMs：`17606`
- firstDraft.mappedFailureClass：`timeout`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4031,"promptPayloadSizeLevel":"small","userPromptLength":5228,"userPromptSizeLevel":"small","messageContentLength":5259,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task318Comparison：`{"baselineSampleId":"S318_B","task318FirstDraftNonEmpty":false,"task320FirstDraftNonEmpty":false,"firstDraftNonEmptyImproved":false,"task318Timeout":true,"task320Timeout":true,"timeoutImproved":false,"task318ProviderElapsedMs":12254,"task320ProviderElapsedMs":17606,"task318AudienceMismatch":false,"task320AudienceMismatch":false,"audienceImproved":false,"task318PromptAudienceMode":"parent_group","task320PromptAudienceMode":"parent_group","promptAudienceImproved":false,"task318Bucket":"暂不可交付","task320Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","behavior_boundary_missing","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","help_channel_missing","missing_required_point","opening_missing","parent_group_tone_weak","safety_closure_missing","scenario_background_missing","theme_ladder_missing","title_format_invalid"]`
- titleCheck：`{"firstLine":"","hasBraceTitle":false,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":[],"expectedVisible":false,"unexpectedVisible":[],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

### S320_C
- 场景：weekly_5m + student_oral + 消防安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`fire_emergency_safety`
- compiledPackKind：`weekly_5m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`0`
- firstDraft.providerElapsedMs：`14365`
- firstDraft.mappedFailureClass：`timeout`
- firstDraft.promptStats：`{"mode":"medium_outline","stageId":"outline_scaffold","promptPayloadLength":3920,"promptPayloadSizeLevel":"small","userPromptLength":5282,"userPromptSizeLevel":"small","messageContentLength":5313,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task318Comparison：`{"baselineSampleId":"S318_C","task318FirstDraftNonEmpty":false,"task320FirstDraftNonEmpty":false,"firstDraftNonEmptyImproved":false,"task318Timeout":true,"task320Timeout":true,"timeoutImproved":false,"task318ProviderElapsedMs":9378,"task320ProviderElapsedMs":14365,"task318AudienceMismatch":false,"task320AudienceMismatch":false,"audienceImproved":false,"task318PromptAudienceMode":"student_oral","task320PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task318Bucket":"受控交付","task320Bucket":"受控交付","bucketImproved":false}`
- deliveryBucket：`受控交付`
- finalSource：`local_patch`
- finalIssueTypes：`[]`
- titleCheck：`{"firstLine":"这周消防安全还是先记住两件事：不玩火，不乱碰插座和电器，教室和家里都别乱碰插座、电器和插线板。","hasBraceTitle":false,"titleLengthOk":false}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":true,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["fire_emergency_safety"],"expectedVisible":true,"unexpectedVisible":[],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
这周消防安全还是先记住两件事：不玩火，不乱碰插座和电器，教室和家里都别乱碰插座、电器和插线板。
也请孩子们记住：先离开、快报告；逃生不折返、不乘电梯。
接下来几天和周末继续提醒孩子：闻到烟味或看到火情先离开，再告诉老师或家长；逃生不折返、不乘电梯；回家后也请家长再提醒一次，家里一起看看插座、电器和火源。
回家后也请家长再提醒一次，和孩子一起看看插座、电器和火源边界。
```

### S320_D
- 场景：weekly_5m + parent_group + 居家安全
- candidateStatus：`ready_candidate`
- recommendedTheme：`home_safety`
- compiledPackKind：`weekly_5m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`0`
- firstDraft.providerElapsedMs：`14364`
- firstDraft.mappedFailureClass：`timeout`
- firstDraft.promptStats：`{"mode":"medium_outline","stageId":"outline_scaffold","promptPayloadLength":3967,"promptPayloadSizeLevel":"small","userPromptLength":5329,"userPromptSizeLevel":"small","messageContentLength":5360,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":500,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task318Comparison：`{"baselineSampleId":"S318_D","task318FirstDraftNonEmpty":false,"task320FirstDraftNonEmpty":false,"firstDraftNonEmptyImproved":false,"task318Timeout":true,"task320Timeout":true,"timeoutImproved":false,"task318ProviderElapsedMs":9380,"task320ProviderElapsedMs":14364,"task318AudienceMismatch":false,"task320AudienceMismatch":false,"audienceImproved":false,"task318PromptAudienceMode":"student_oral","task320PromptAudienceMode":"parent_group","promptAudienceImproved":true,"task318Bucket":"受控交付","task320Bucket":"受控交付","bucketImproved":false}`
- deliveryBucket：`受控交付`
- finalSource：`local_patch`
- finalIssueTypes：`[]`
- titleCheck：`{"firstLine":"这周在家里还是重点提醒这两件事：不靠阳台窗边玩耍，不攀爬高处，刀具、药品、清洁剂不乱碰不乱尝。","hasBraceTitle":false,"titleLengthOk":false}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":true,"hasParentAddress":true,"hasParentTaskTone":true,"hasStudentActionTone":true,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":["fire_emergency_safety","home_safety"],"expectedVisible":true,"unexpectedVisible":["fire_emergency_safety"],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text
这周在家里还是重点提醒这两件事：不靠阳台窗边玩耍，不攀爬高处，刀具、药品、清洁剂不乱碰不乱尝。
也请孩子们记住：在家先守住高处、危险物品和不开门这几条边界。
接下来几天和周末继续提醒孩子：独自在家不给陌生人开门；电器不会用先找家长，不乱按不乱拆；回家后也请家长再提醒一次、一起看看家里的高处和危险物品。
回家后也请家长再提醒一次，和孩子一起看看阳台窗边、危险物品、陌生人敲门和电器使用这些边界。
```

### S320_E
- 场景：holiday_30m + parent_group + 防溺水
- candidateStatus：`ready_candidate`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`holiday_30m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`0`
- firstDraft.providerElapsedMs：`15568`
- firstDraft.mappedFailureClass：`timeout`
- firstDraft.promptStats：`{"mode":"long_outline","stageId":"outline_scaffold","promptPayloadLength":4151,"promptPayloadSizeLevel":"small","userPromptLength":5441,"userPromptSizeLevel":"small","messageContentLength":5472,"lightweightFirstDraftTaskBrief":true,"audienceMode":"parent_group","audienceSource":"scene_bundle.audienceMode","wordTarget":1000,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`parent_group`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task318Comparison：`{"baselineSampleId":"S318_E","task318FirstDraftNonEmpty":false,"task320FirstDraftNonEmpty":false,"firstDraftNonEmptyImproved":false,"task318Timeout":true,"task320Timeout":true,"timeoutImproved":false,"task318ProviderElapsedMs":10629,"task320ProviderElapsedMs":15568,"task318AudienceMismatch":false,"task320AudienceMismatch":false,"audienceImproved":false,"task318PromptAudienceMode":"student_oral","task320PromptAudienceMode":"parent_group","promptAudienceImproved":true,"task318Bucket":"暂不可交付","task320Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["audience_mode_mismatch","behavior_boundary_missing","dismissal_body_empty","fact_drift","help_channel_missing","holiday_required_module_missing","missing_required_point","pack_structure_missing","theme_ladder_missing"]`
- titleCheck：`{"firstLine":"","hasBraceTitle":false,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":[],"expectedVisible":false,"unexpectedVisible":[],"offTopicLikely":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

### S320_F
- 场景：dismissal_1m + student_oral + 防灾减灾 pending 场景
- candidateStatus：`ready_candidate`
- recommendedTheme：`extreme_weather_general_safety`
- compiledPackKind：`dismissal_1m`
- firstDraft.provider：`openai-compatible`
- firstDraft.model：`doubao-seed-2-0-lite-260215`
- firstDraft.responsePattern：`null`
- firstDraft.lightweightTaskBriefUsed：`true`
- firstDraft.contentLength：`0`
- firstDraft.providerElapsedMs：`17604`
- firstDraft.mappedFailureClass：`timeout`
- firstDraft.promptStats：`{"mode":"short_direct","stageId":"compose_direct","promptPayloadLength":4081,"promptPayloadSizeLevel":"small","userPromptLength":5278,"userPromptSizeLevel":"small","messageContentLength":5309,"lightweightFirstDraftTaskBrief":true,"audienceMode":"student_oral","audienceSource":"scene_bundle.audienceMode","wordTarget":200,"taskBriefSchemaVersion":null}`
- promptAudienceMode：`student_oral`
- promptAudienceSource：`scene_bundle.audienceMode`
- promptAudienceModeMatches：`true`
- task318Comparison：`{"baselineSampleId":"S318_F","task318FirstDraftNonEmpty":false,"task320FirstDraftNonEmpty":false,"firstDraftNonEmptyImproved":false,"task318Timeout":true,"task320Timeout":true,"timeoutImproved":false,"task318ProviderElapsedMs":12255,"task320ProviderElapsedMs":17604,"task318AudienceMismatch":false,"task320AudienceMismatch":false,"audienceImproved":false,"task318PromptAudienceMode":"student_oral","task320PromptAudienceMode":"student_oral","promptAudienceImproved":false,"task318Bucket":"暂不可交付","task320Bucket":"暂不可交付","bucketImproved":false}`
- deliveryBucket：`暂不可交付`
- finalSource：`repair`
- finalIssueTypes：`["action_points_underdeveloped","audience_mode_mismatch","dismissal_action_boundary_missing","dismissal_body_empty","dismissal_content_too_thin","dismissal_grade_fit_missing","dismissal_locality_visibility_missing","dismissal_parent_group_tone_missing","dismissal_title_format_missing","dismissal_weather_role_missing","missing_required_point","opening_missing","parent_group_tone_weak","safety_closure_missing","scenario_background_missing","title_format_invalid","weather_action_missing"]`
- titleCheck：`{"firstLine":"","hasBraceTitle":false,"titleLengthOk":true}`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- offTopic：`{"visibleThemeIds":[],"expectedVisible":false,"unexpectedVisible":[],"offTopicLikely":false}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

