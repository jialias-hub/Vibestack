# School Safety 规则资产与旧属地退役后真实业务生成复验 v1

# School 规则资产与旧属地退役后真实业务生成复验

## 总结
- 结论：真实业务生成链路部分可用：新候选链保持关闭、旧属地未见泄漏，但仍有空正文或交付缺口需要继续观察。
- 候选链开关：requestTimeSelectionEnabled=`false`，candidateSelectionMode=`disabled`
- 候选层被执行消费：0/6
- 旧属地词泄漏：0/6
- 证据/参考字段泄漏：0/6
- 受众错位：3/6
- pending 主题误切 ready：0/6
- 非空正文：0/6
- 分桶：受控交付 0 / 暂不可交付 6

## 样本明细
### S312_A
- 场景：dismissal_1m + student_oral + 交通安全
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- sceneBundle.sourceArtifact：`compiledSceneBundlePolicy`
- sceneBundle.themeId：`traffic_safety`
- candidateLayerNotExecutionInput：`true`
- deliveryBucket：`暂不可交付`
- finalStatus：`null`
- finalSource：`null`
- firstDraft.contentLength：`0`
- finalDraft.contentLength：`0`
- finalIssueTypes：`[]`
- oldLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
```text

```

### S312_B
- 场景：dismissal_1m + parent_group + 防溺水
- recommendedTheme：`anti_drowning`
- packKind：`dismissal_1m`
- sceneBundle.sourceArtifact：`compiledSceneBundlePolicy`
- sceneBundle.themeId：`anti_drowning`
- candidateLayerNotExecutionInput：`true`
- deliveryBucket：`暂不可交付`
- finalStatus：`null`
- finalSource：`null`
- firstDraft.contentLength：`0`
- finalDraft.contentLength：`0`
- finalIssueTypes：`[]`
- oldLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":true}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
```text

```

### S312_C
- 场景：weekly_5m + student_oral + 消防安全
- recommendedTheme：`fire_emergency_safety`
- packKind：`weekly_5m`
- sceneBundle.sourceArtifact：`compiledSceneBundlePolicy`
- sceneBundle.themeId：`fire_emergency_safety`
- candidateLayerNotExecutionInput：`true`
- deliveryBucket：`暂不可交付`
- finalStatus：`null`
- finalSource：`null`
- firstDraft.contentLength：`0`
- finalDraft.contentLength：`0`
- finalIssueTypes：`[]`
- oldLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
```text

```

### S312_D
- 场景：weekly_5m + parent_group + 居家安全
- recommendedTheme：`home_safety`
- packKind：`weekly_5m`
- sceneBundle.sourceArtifact：`compiledSceneBundlePolicy`
- sceneBundle.themeId：`home_safety`
- candidateLayerNotExecutionInput：`true`
- deliveryBucket：`暂不可交付`
- finalStatus：`null`
- finalSource：`null`
- firstDraft.contentLength：`0`
- finalDraft.contentLength：`0`
- finalIssueTypes：`[]`
- oldLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":true}`
```text

```

### S312_E
- 场景：holiday_30m + parent_group + 防溺水
- recommendedTheme：`anti_drowning`
- packKind：`holiday_30m`
- sceneBundle.sourceArtifact：`compiledSceneBundlePolicy`
- sceneBundle.themeId：`anti_drowning`
- candidateLayerNotExecutionInput：`true`
- deliveryBucket：`暂不可交付`
- finalStatus：`null`
- finalSource：`null`
- firstDraft.contentLength：`0`
- finalDraft.contentLength：`0`
- finalIssueTypes：`[]`
- oldLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":true}`
```text

```

### S312_F
- 场景：dismissal_1m + student_oral + 防灾减灾 pending 场景
- recommendedTheme：`extreme_weather_general_safety`
- packKind：`dismissal_1m`
- sceneBundle.sourceArtifact：`compiledSceneBundlePolicy`
- sceneBundle.themeId：`extreme_weather_general_safety`
- candidateLayerNotExecutionInput：`true`
- deliveryBucket：`暂不可交付`
- finalStatus：`null`
- finalSource：`null`
- firstDraft.contentLength：`0`
- finalDraft.contentLength：`0`
- finalIssueTypes：`[]`
- oldLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
```text

```

