# School Safety Ark Chat Seed2 Lite 切换后真实业务生成复验 v1

# Ark Chat Seed2 Lite 切换后真实业务生成复验

## 总结
- 结论：本轮 6 组真实业务样本全部停在请求准入前，统一缺少 region.provinceCode / region.cityCode，没有进入 TR first_draft；同时独立 Ark 首稿探针本轮仍是 timeout，所以当前既不能证明 Seed2 Lite 已稳定可用，也不能把业务链问题归到正文生成退化。
- 首稿探针：provider=`openai-compatible`，model=`doubao-seed-2-0-lite-260215`，responsePattern=`null`，providerInvoked=`true`，firstDraftNonEmpty=`false`
- 候选链开关：requestTimeSelectionEnabled=`false`，candidateSelectionMode=`disabled`
- readyCandidate：0/6
- region 缺失阻断：6/6
- firstDraftInvoked：0/6
- firstDraftNonEmpty：0/6
- repairInvoked：0/6
- repair old path stable：0/6
- 受众错位：0/6
- 固定属地词泄漏：0/6
- 证据文本泄漏：0/6
- pending 主题自动切换：1/6

## 样本明细
### S314_A
- 场景：dismissal_1m + student_oral + 交通安全
- candidateStatus：`partial_candidate`
- missingFields：`[{"fieldKey":"region.provinceCode","reasonCode":"missing_region_detail"},{"fieldKey":"region.cityCode","reasonCode":"missing_region_detail"}]`
- recommendedTheme：`traffic_safety`
- compiledPackKind：`dismissal_1m`
- handoff.present：`false`
- firstDraft.provider：`null`
- firstDraft.model：`null`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`null`
- repair.model：`null`
- repair.usesLegacyPath：`null`
- deliveryBucket：`暂不可交付`
- finalIssueTypes：`[]`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

### S314_B
- 场景：dismissal_1m + parent_group + 防溺水
- candidateStatus：`partial_candidate`
- missingFields：`[{"fieldKey":"region.provinceCode","reasonCode":"missing_region_detail"},{"fieldKey":"region.cityCode","reasonCode":"missing_region_detail"}]`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`dismissal_1m`
- handoff.present：`false`
- firstDraft.provider：`null`
- firstDraft.model：`null`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`null`
- repair.model：`null`
- repair.usesLegacyPath：`null`
- deliveryBucket：`暂不可交付`
- finalIssueTypes：`[]`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

### S314_C
- 场景：weekly_5m + student_oral + 消防安全
- candidateStatus：`partial_candidate`
- missingFields：`[{"fieldKey":"region.provinceCode","reasonCode":"missing_region_detail"},{"fieldKey":"region.cityCode","reasonCode":"missing_region_detail"}]`
- recommendedTheme：`fire_emergency_safety`
- compiledPackKind：`weekly_5m`
- handoff.present：`false`
- firstDraft.provider：`null`
- firstDraft.model：`null`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`null`
- repair.model：`null`
- repair.usesLegacyPath：`null`
- deliveryBucket：`暂不可交付`
- finalIssueTypes：`[]`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

### S314_D
- 场景：weekly_5m + parent_group + 居家安全
- candidateStatus：`partial_candidate`
- missingFields：`[{"fieldKey":"region.provinceCode","reasonCode":"missing_region_detail"},{"fieldKey":"region.cityCode","reasonCode":"missing_region_detail"}]`
- recommendedTheme：`home_safety`
- compiledPackKind：`weekly_5m`
- handoff.present：`false`
- firstDraft.provider：`null`
- firstDraft.model：`null`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`null`
- repair.model：`null`
- repair.usesLegacyPath：`null`
- deliveryBucket：`暂不可交付`
- finalIssueTypes：`[]`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

### S314_E
- 场景：holiday_30m + parent_group + 防溺水
- candidateStatus：`partial_candidate`
- missingFields：`[{"fieldKey":"region.provinceCode","reasonCode":"missing_region_detail"},{"fieldKey":"region.cityCode","reasonCode":"missing_region_detail"}]`
- recommendedTheme：`anti_drowning`
- compiledPackKind：`holiday_30m`
- handoff.present：`false`
- firstDraft.provider：`null`
- firstDraft.model：`null`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`null`
- repair.model：`null`
- repair.usesLegacyPath：`null`
- deliveryBucket：`暂不可交付`
- finalIssueTypes：`[]`
- audience：`{"expectedAudienceMode":"parent_group","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

### S314_F
- 场景：dismissal_1m + student_oral + 防灾减灾 pending 场景
- candidateStatus：`partial_candidate`
- missingFields：`[{"fieldKey":"region.provinceCode","reasonCode":"missing_region_detail"},{"fieldKey":"region.cityCode","reasonCode":"missing_region_detail"}]`
- recommendedTheme：`extreme_weather_general_safety`
- compiledPackKind：`dismissal_1m`
- handoff.present：`false`
- firstDraft.provider：`null`
- firstDraft.model：`null`
- firstDraft.responsePattern：`null`
- firstDraft.contentLength：`0`
- repair.provider：`null`
- repair.model：`null`
- repair.usesLegacyPath：`null`
- deliveryBucket：`暂不可交付`
- finalIssueTypes：`[]`
- audience：`{"expectedAudienceMode":"student_oral","hasStudentAddress":false,"hasParentAddress":false,"hasParentTaskTone":false,"hasStudentActionTone":false,"audienceMismatch":false}`
- dismissalShape：`{"visibleThemeIds":[],"visibleThemeCount":0,"actionPointSignals":0,"requestedActionPointCount":3,"actionPointLimit":3,"singleThemeVisible":true,"actionPointCountAcceptable":false,"tagCountSemanticMeaning":"action_point_count","tagCountAsActionPointCount":true}`
- fixedLocalityLeakTerms：`[]`
- evidenceLeakTerms：`[]`
```text

```

