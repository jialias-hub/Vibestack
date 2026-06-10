# Task 71 / Tracewatch：Task 63 之后关键优化合并真实复验

## 直接回答

- 雨天交通天气链是否真实进 task plan / prompt / 正文：否
- 雨天食品是否保持干净：是
- 无雨交通是否保持干净：是
- 助词过密样本数：0
- 旧学段值外露样本数：0
- heavy_repair 触发数：1
- restricted_partial_repair 触发数：7
- defaultCityParticipated：0

## Task63 -> Task71 指标翻转表

- weatherFactCompiled：Task63=3 -> Task71=3 [未变化]
- weatherActionPoints.length(total)：Task63=0 -> Task71=0 [未变化]
- weatherActionPointsEnteredTaskBrief：Task63=0 -> Task71=0 [未变化]
- missing_required_point：Task63=1 -> Task71=3 [已变化]
- 风格 issue 命中数：Task63=0 -> Task71=14 [已变化]
- 助词过密样本数：Task63=0 -> Task71=0 [未变化]
- 旧学段值外露数：Task63=未记录 -> Task71=0 [未变化] (Task63 未采集该字段)
- heavy_repair 触发数：Task63=未记录 -> Task71=1  (Task63 未采集 repairMode)
- restricted_partial_repair 触发数：Task63=未记录 -> Task71=7  (Task63 未采集 repairMode)

## 天气探针

- 浙江省杭州市：condition=阴 admissionState=admitted canEnterGeneration=true resolution=geoapi_lookup
- 福建省厦门市：condition=阴 admissionState=admitted canEnterGeneration=true resolution=geoapi_lookup
- 福建省泉州市：condition=阴 admissionState=admitted canEnterGeneration=true resolution=geoapi_lookup
- 江西省南昌市：condition=阴 admissionState=admitted canEnterGeneration=true resolution=geoapi_lookup
- 广东省广州市：condition=null admissionState=null canEnterGeneration=null resolution=target_region_seed
- 广东省深圳市：condition=null admissionState=null canEnterGeneration=null resolution=target_region_seed
- 海南省海口市：condition=null admissionState=null canEnterGeneration=null resolution=target_region_seed
- 海南省三亚市：condition=雷阵雨 admissionState=admitted canEnterGeneration=true resolution=geoapi_lookup
- 广西壮族自治区南宁市：condition=null admissionState=null canEnterGeneration=null resolution=target_region_seed
- 北京市北京市：condition=阴 admissionState=admitted canEnterGeneration=true resolution=geoapi_lookup

## 样本详情

### T71_A / dismissal_1m / traffic_safety

- gradeBand=primary_low gradeConsumptionBand=primary_low audienceMode=student_announcement
- weatherFactCompiled=true admissionState=admitted canEnterGeneration=true
- weatherActionPoints=[]
- weatherActionPointsEnteredTaskBrief=false weatherFactUsedInFirstDraft=false defaultCityParticipated=false
- firstDraftIssueTypes=["duplicatedActionSemanticsDetected","particleForbiddenZoneBreachDetected","teacherSpeechProfessionalBoundaryBreach","gradeOralProfessionalMismatchDetected","opening_missing","safety_closure_missing","grade_expression_weak","parent_group_tone_weak"]
- repairIssueTypes=["duplicatedActionSemanticsDetected","gradeOralProfessionalMismatchDetected","finisherTemplateAppendDetected","opening_missing","safety_closure_missing","grade_expression_weak","parent_group_tone_weak"]
- finalIssueTypes=["duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","gradeOralProfessionalMismatchDetected","grade_expression_weak","opening_missing","parent_group_tone_weak","safety_closure_missing"]
- oralParticleOverdensityDetected=false consecutiveParticleSentenceDetected=false particleForbiddenZoneBreachDetected=true
- infantilizedTeacherToneDetected=false teacherSpeechProfessionalBoundaryBreach=true gradeOralProfessionalMismatchDetected=true
- repairMode=restricted_partial_repair repairBudgetReasonCode=null providerInvoked={"firstDraft":true,"repair":false} finalBucket=暂不可交付
- 学段外露审计 forbidden=[] formal=["primary_low"]
- API={"gradeConsumptionBand":"primary_low","schoolStage":"primary","gradeDetail":"grade_2"} runtime={"gradeConsumptionBand":"primary_low","gradeBand":null,"ageBand":"7-9"} handoff={"contractGradeBand":"primary_low","gradeBand":null,"stylePlanGradeBand":"primary_low","lightweightGradeBand":null} prompt={"lockedAudienceMode":null,"lockedPackKind":null,"lockedTheme":null,"recommendedRepairMode":"restricted_partial_repair"} taskBrief={"taskGradeBand":"primary_low","styleGradeBand":"primary_low","speechTone":"warm_child_friendly_teacher_talk"}

首稿：
```text
{交通安全提醒}
同学们，放学前啦，马上要离校了，大家先稳住秩序，别乱跑。走到路口的时候，一定要先停一停，看清楚了再过马路，走斑马线，可不能抢行横穿呀。到了接送点就按约定的路线走，别在校门口乱跑。放学路上脚步稳一点，别追跑、别打闹。要是经过水边、低洼处或者人多的路口，脚步放慢一点，别追跑、别扎堆。大家都要注意交通安全哦。
```

最终稿：
```text
{交通安全提醒}
同学们，放学前啦，马上要离校了，大家先稳住秩序，别乱跑。走到路口的时候，一定要先停一停，看清楚了再过马路，走斑马线，可不能抢行横穿呀。到了接送点就按约定的路线走，别在校门口乱跑。放学路上脚步稳一点，别追跑、别打闹。要是经过水边、低洼处或者人多的路口，脚步放慢一点，别追跑、别扎堆。大家都要注意交通安全哦。

把这几步记住，平平安安回家。
```

### T71_B / dismissal_1m / food_safety

- gradeBand=primary_low gradeConsumptionBand=primary_low audienceMode=student_announcement
- weatherFactCompiled=true admissionState=admitted canEnterGeneration=true
- weatherActionPoints=[]
- weatherActionPointsEnteredTaskBrief=false weatherFactUsedInFirstDraft=false defaultCityParticipated=false
- firstDraftIssueTypes=["particleForbiddenZoneBreachDetected","teacherSpeechProfessionalBoundaryBreach","gradeOralProfessionalMismatchDetected","action_point_limit_exceeded","opening_missing","safety_closure_missing","dismissal_content_too_thin"]
- repairIssueTypes=["particleForbiddenZoneBreachDetected","teacherSpeechProfessionalBoundaryBreach","gradeOralProfessionalMismatchDetected","action_point_limit_exceeded","opening_missing","safety_closure_missing","dismissal_content_too_thin"]
- finalIssueTypes=["action_point_limit_exceeded","dismissal_content_too_thin","gradeOralProfessionalMismatchDetected","opening_missing","particleForbiddenZoneBreachDetected","safety_closure_missing","teacherSpeechProfessionalBoundaryBreach"]
- oralParticleOverdensityDetected=false consecutiveParticleSentenceDetected=false particleForbiddenZoneBreachDetected=true
- infantilizedTeacherToneDetected=false teacherSpeechProfessionalBoundaryBreach=true gradeOralProfessionalMismatchDetected=true
- repairMode=restricted_partial_repair repairBudgetReasonCode=null providerInvoked={"firstDraft":true,"repair":false} finalBucket=暂不可交付
- 学段外露审计 forbidden=[] formal=["primary_low"]
- API={"gradeConsumptionBand":"primary_low","schoolStage":"primary","gradeDetail":"grade_2"} runtime={"gradeConsumptionBand":"primary_low","gradeBand":null,"ageBand":"7-9"} handoff={"contractGradeBand":"primary_low","gradeBand":null,"stylePlanGradeBand":"primary_low","lightweightGradeBand":null} prompt={"lockedAudienceMode":null,"lockedPackKind":null,"lockedTheme":null,"recommendedRepairMode":"restricted_partial_repair"} taskBrief={"taskGradeBand":"primary_low","styleGradeBand":"primary_low","speechTone":"warm_child_friendly_teacher_talk"}

首稿：
```text
{食品安全提醒}
同学们，放学前了啊，马上要去买零食或者准备吃东西的话，咱们得先分清什么能吃什么不能吃。吃东西前一定要先洗手哦。还有啊，可千万不要吃久放、过期或变质的食物。另外，三无和来源不明的小零食也不能买。大家一定要注意这些哦。
```

最终稿：
```text
{食品安全提醒}
同学们，放学前了啊，马上要去买零食或者准备吃东西的话，咱们得先分清什么能吃什么不能吃。吃东西前一定要先洗手哦。还有啊，可千万不要吃久放、过期或变质的食物。另外，三无和来源不明的小零食也不能买。大家一定要注意这些哦。
```

### T71_C / dismissal_1m / traffic_safety

- gradeBand=primary_low gradeConsumptionBand=primary_low audienceMode=student_announcement
- weatherFactCompiled=true admissionState=admitted canEnterGeneration=true
- weatherActionPoints=[]
- weatherActionPointsEnteredTaskBrief=false weatherFactUsedInFirstDraft=false defaultCityParticipated=false
- firstDraftIssueTypes=["duplicatedActionSemanticsDetected","opening_missing","safety_closure_missing","grade_expression_weak","parent_group_tone_weak"]
- repairIssueTypes=["duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","opening_missing","safety_closure_missing","grade_expression_weak","parent_group_tone_weak"]
- finalIssueTypes=["duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","grade_expression_weak","opening_missing","parent_group_tone_weak","safety_closure_missing"]
- oralParticleOverdensityDetected=false consecutiveParticleSentenceDetected=false particleForbiddenZoneBreachDetected=false
- infantilizedTeacherToneDetected=false teacherSpeechProfessionalBoundaryBreach=false gradeOralProfessionalMismatchDetected=false
- repairMode=restricted_partial_repair repairBudgetReasonCode=null providerInvoked={"firstDraft":true,"repair":false} finalBucket=暂不可交付
- 学段外露审计 forbidden=[] formal=["primary_low"]
- API={"gradeConsumptionBand":"primary_low","schoolStage":"primary","gradeDetail":"grade_2"} runtime={"gradeConsumptionBand":"primary_low","gradeBand":null,"ageBand":"7-9"} handoff={"contractGradeBand":"primary_low","gradeBand":null,"stylePlanGradeBand":"primary_low","lightweightGradeBand":null} prompt={"lockedAudienceMode":null,"lockedPackKind":null,"lockedTheme":null,"recommendedRepairMode":"restricted_partial_repair"} taskBrief={"taskGradeBand":"primary_low","styleGradeBand":"primary_low","speechTone":"warm_child_friendly_teacher_talk"}

首稿：
```text
{交通安全提醒}
同学们，放学前啦，马上要离校了，在经过校门口的时候别乱跑，先稳住秩序。走到路口的时候，一定要先停一停、看清楚再过。到了接送点就按约定路线走，别在校门口乱跑。而且放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或者人多的路口，脚步也要放慢一点，别追跑、别扎堆。大家一定要注意安全。
```

最终稿：
```text
{交通安全提醒}
同学们，放学前啦，马上要离校了，在经过校门口的时候别乱跑，先稳住秩序。走到路口的时候，一定要先停一停、看清楚再过。到了接送点就按约定路线走，别在校门口乱跑。而且放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或者人多的路口，脚步也要放慢一点，别追跑、别扎堆。大家一定要注意安全。

把这几步记住，平平安安回家。
```

### T71_D / dismissal_1m / traffic_safety

- gradeBand=primary_low gradeConsumptionBand=primary_low audienceMode=student_announcement
- weatherFactCompiled=true admissionState=admitted canEnterGeneration=true
- weatherActionPoints=[]
- weatherActionPointsEnteredTaskBrief=false weatherFactUsedInFirstDraft=false defaultCityParticipated=false
- firstDraftIssueTypes=["duplicatedActionSemanticsDetected","particleForbiddenZoneBreachDetected","teacherSpeechProfessionalBoundaryBreach","opening_missing","safety_closure_missing","grade_expression_weak","parent_group_tone_weak"]
- repairIssueTypes=["duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","opening_missing","safety_closure_missing","grade_expression_weak","parent_group_tone_weak"]
- finalIssueTypes=["duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","grade_expression_weak","opening_missing","parent_group_tone_weak","safety_closure_missing"]
- oralParticleOverdensityDetected=false consecutiveParticleSentenceDetected=false particleForbiddenZoneBreachDetected=true
- infantilizedTeacherToneDetected=false teacherSpeechProfessionalBoundaryBreach=true gradeOralProfessionalMismatchDetected=false
- repairMode=restricted_partial_repair repairBudgetReasonCode=null providerInvoked={"firstDraft":true,"repair":false} finalBucket=暂不可交付
- 学段外露审计 forbidden=[] formal=["primary_low"]
- API={"gradeConsumptionBand":"primary_low","schoolStage":"primary","gradeDetail":"grade_2"} runtime={"gradeConsumptionBand":"primary_low","gradeBand":null,"ageBand":"7-9"} handoff={"contractGradeBand":"primary_low","gradeBand":null,"stylePlanGradeBand":"primary_low","lightweightGradeBand":null} prompt={"lockedAudienceMode":null,"lockedPackKind":null,"lockedTheme":null,"recommendedRepairMode":"restricted_partial_repair"} taskBrief={"taskGradeBand":"primary_low","styleGradeBand":"primary_low","speechTone":"warm_child_friendly_teacher_talk"}

首稿：
```text
{交通安全提醒}
同学们，放学前了啊，咱们马上要离校了。离校和校门口先稳住秩序，别乱跑。走到路口的时候，一定要先停一停、看清楚再过。到了接送点就按约定路线走，别在校门口乱跑。放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆。大家都要注意安全啊。
```

最终稿：
```text
{交通安全提醒}
同学们，放学前了啊，咱们马上要离校了。离校和校门口先稳住秩序，别乱跑。走到路口的时候，一定要先停一停、看清楚再过。到了接送点就按约定路线走，别在校门口乱跑。放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆。大家都要注意安全啊。

把这几步记住，平平安安回家。
```

### T71_E / weekly_5m / fire_emergency_safety

- gradeBand=null gradeConsumptionBand=unknown audienceMode=student_announcement
- weatherFactCompiled=false admissionState=null canEnterGeneration=null
- weatherActionPoints=[]
- weatherActionPointsEnteredTaskBrief=false weatherFactUsedInFirstDraft=false defaultCityParticipated=false
- firstDraftIssueTypes=["missing_required_point","immutable_segment_changed","fire_followup_missing"]
- repairIssueTypes=["missing_required_point","immutable_segment_changed","fire_followup_missing"]
- finalIssueTypes=["fire_followup_missing","immutable_segment_changed","missing_required_point"]
- oralParticleOverdensityDetected=false consecutiveParticleSentenceDetected=false particleForbiddenZoneBreachDetected=false
- infantilizedTeacherToneDetected=false teacherSpeechProfessionalBoundaryBreach=false gradeOralProfessionalMismatchDetected=false
- repairMode=restricted_partial_repair repairBudgetReasonCode=null providerInvoked={"firstDraft":true,"repair":false} finalBucket=暂不可交付
- 学段外露审计 forbidden=[] formal=[]
- API={"gradeConsumptionBand":"unknown","schoolStage":"middle","gradeDetail":"grade_1"} runtime={"gradeConsumptionBand":"unknown","gradeBand":null,"ageBand":"6-8"} handoff={"contractGradeBand":null,"gradeBand":null,"stylePlanGradeBand":null,"lightweightGradeBand":null} prompt={"lockedAudienceMode":null,"lockedPackKind":null,"lockedTheme":null,"recommendedRepairMode":"restricted_partial_repair"} taskBrief={"taskGradeBand":null,"styleGradeBand":null,"speechTone":null}

首稿：
```text
火灾应急安全
同学们，本周我们重点学习了火灾应急安全知识。大家要记住，不玩火，不乱碰插座和电器。如果发现起火，要先远离并求助，千万不要乘电梯逃生，可以用湿毛巾捂住口鼻低姿撤离。周末也要注意，不要玩火哦。同时，希望[受众边界词]能和我们一起提醒孩子注意安全。
```

最终稿：
```text
火灾应急安全
同学们，本周我们重点学习了火灾应急安全知识。大家要记住，不玩火，不乱碰插座和电器。如果发现起火，要先远离并求助，千万不要乘电梯逃生，可以用湿毛巾捂住口鼻低姿撤离。周末也要注意，不要玩火哦。同时，希望[受众边界词]能和我们一起提醒孩子注意安全。
```

### T71_F / holiday_30m / food_safety

- gradeBand=null gradeConsumptionBand=unknown audienceMode=student_announcement
- weatherFactCompiled=false admissionState=null canEnterGeneration=null
- weatherActionPoints=[]
- weatherActionPointsEnteredTaskBrief=false weatherFactUsedInFirstDraft=false defaultCityParticipated=false
- firstDraftIssueTypes=["missing_required_point","fact_drift","immutable_segment_changed","pack_structure_missing"]
- repairIssueTypes=["missing_required_point","fact_drift","immutable_segment_changed","pack_structure_missing"]
- finalIssueTypes=["fact_drift","immutable_segment_changed","missing_required_point","pack_structure_missing"]
- oralParticleOverdensityDetected=false consecutiveParticleSentenceDetected=false particleForbiddenZoneBreachDetected=false
- infantilizedTeacherToneDetected=false teacherSpeechProfessionalBoundaryBreach=false gradeOralProfessionalMismatchDetected=false
- repairMode=heavy_repair repairBudgetReasonCode=null providerInvoked={"firstDraft":true,"repair":true} finalBucket=暂不可交付
- 学段外露审计 forbidden=[] formal=[]
- API={"gradeConsumptionBand":"unknown","schoolStage":"high","gradeDetail":"grade_1"} runtime={"gradeConsumptionBand":"unknown","gradeBand":null,"ageBand":"6-8"} handoff={"contractGradeBand":null,"gradeBand":null,"stylePlanGradeBand":null,"lightweightGradeBand":null} prompt={"lockedAudienceMode":null,"lockedPackKind":null,"lockedTheme":null,"recommendedRepairMode":"heavy_repair"} taskBrief={"taskGradeBand":null,"styleGradeBand":null,"speechTone":null}

首稿：
```text
Food Safety
Dear students, as the holiday is approaching, it's very important to pay attention to food safety. First, don't buy food from unknown sources, such as三无 food. Second, never eat expired or spoiled food. Remember to wash your hands before and after meals. If you don't feel well after eating, tell an adult immediately. Also, don't buy small snacks that have no production information or are from unknown sources. Let's all be careful and have a safe and happy holiday. Double newline. Now, let me ask you a question. If you see a classmate buying三无 food, what should you do? Double newline. Additionally, parents and teachers should work together to ensure students' food safety during the holiday. Let's all take this responsibility seriously.
```

最终稿：
```text

```

### T71_G / dismissal_1m / food_safety

- gradeBand=primary_low gradeConsumptionBand=primary_low audienceMode=student_announcement
- weatherFactCompiled=true admissionState=admitted canEnterGeneration=true
- weatherActionPoints=[]
- weatherActionPointsEnteredTaskBrief=false weatherFactUsedInFirstDraft=false defaultCityParticipated=false
- firstDraftIssueTypes=["missing_required_point","particleForbiddenZoneBreachDetected","teacherSpeechProfessionalBoundaryBreach","gradeOralProfessionalMismatchDetected","opening_missing","safety_closure_missing","dismissal_content_too_thin"]
- repairIssueTypes=["missing_required_point","particleForbiddenZoneBreachDetected","teacherSpeechProfessionalBoundaryBreach","gradeOralProfessionalMismatchDetected","opening_missing","safety_closure_missing","dismissal_content_too_thin"]
- finalIssueTypes=["dismissal_content_too_thin","gradeOralProfessionalMismatchDetected","missing_required_point","opening_missing","particleForbiddenZoneBreachDetected","safety_closure_missing","teacherSpeechProfessionalBoundaryBreach"]
- oralParticleOverdensityDetected=false consecutiveParticleSentenceDetected=false particleForbiddenZoneBreachDetected=true
- infantilizedTeacherToneDetected=false teacherSpeechProfessionalBoundaryBreach=true gradeOralProfessionalMismatchDetected=true
- repairMode=restricted_partial_repair repairBudgetReasonCode=null providerInvoked={"firstDraft":true,"repair":false} finalBucket=暂不可交付
- 学段外露审计 forbidden=[] formal=["primary_low"]
- API={"gradeConsumptionBand":"primary_low","schoolStage":"primary","gradeDetail":"grade_2"} runtime={"gradeConsumptionBand":"primary_low","gradeBand":null,"ageBand":"7-9"} handoff={"contractGradeBand":"primary_low","gradeBand":null,"stylePlanGradeBand":"primary_low","lightweightGradeBand":null} prompt={"lockedAudienceMode":null,"lockedPackKind":null,"lockedTheme":null,"recommendedRepairMode":"restricted_partial_repair"} taskBrief={"taskGradeBand":"primary_low","styleGradeBand":"primary_low","speechTone":"warm_child_friendly_teacher_talk"}

首稿：
```text
{食品安全提醒}
同学们，放学前了啊，准备吃东西或者买零食的时候，咱们得先分清什么能吃什么不能吃。吃东西前一定要先洗手哦。还有啊，千万不要吃久放、过期或者变质的食物，也不要买三无和来源不明的小零食。大家都要记好啊。
```

最终稿：
```text
{食品安全提醒}
同学们，放学前了啊，准备吃东西或者买零食的时候，咱们得先分清什么能吃什么不能吃。吃东西前一定要先洗手哦。还有啊，千万不要吃久放、过期或者变质的食物，也不要买三无和来源不明的小零食。大家都要记好啊。
```

### T71_H / dismissal_1m / traffic_safety

- gradeBand=primary_low gradeConsumptionBand=primary_low audienceMode=student_announcement
- weatherFactCompiled=true admissionState=admitted canEnterGeneration=true
- weatherActionPoints=[]
- weatherActionPointsEnteredTaskBrief=false weatherFactUsedInFirstDraft=false defaultCityParticipated=false
- firstDraftIssueTypes=["duplicatedActionSemanticsDetected","particleForbiddenZoneBreachDetected","teacherSpeechProfessionalBoundaryBreach","gradeOralProfessionalMismatchDetected","opening_missing","safety_closure_missing","grade_expression_weak","parent_group_tone_weak"]
- repairIssueTypes=["duplicatedActionSemanticsDetected","particleForbiddenZoneBreachDetected","teacherSpeechProfessionalBoundaryBreach","gradeOralProfessionalMismatchDetected","finisherTemplateAppendDetected","opening_missing","safety_closure_missing","grade_expression_weak","parent_group_tone_weak"]
- finalIssueTypes=["duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","gradeOralProfessionalMismatchDetected","grade_expression_weak","opening_missing","parent_group_tone_weak","particleForbiddenZoneBreachDetected","safety_closure_missing","teacherSpeechProfessionalBoundaryBreach"]
- oralParticleOverdensityDetected=false consecutiveParticleSentenceDetected=false particleForbiddenZoneBreachDetected=true
- infantilizedTeacherToneDetected=false teacherSpeechProfessionalBoundaryBreach=true gradeOralProfessionalMismatchDetected=true
- repairMode=restricted_partial_repair repairBudgetReasonCode=null providerInvoked={"firstDraft":true,"repair":false} finalBucket=暂不可交付
- 学段外露审计 forbidden=[] formal=["primary_low"]
- API={"gradeConsumptionBand":"primary_low","schoolStage":"primary","gradeDetail":"grade_2"} runtime={"gradeConsumptionBand":"primary_low","gradeBand":null,"ageBand":"7-9"} handoff={"contractGradeBand":"primary_low","gradeBand":null,"stylePlanGradeBand":"primary_low","lightweightGradeBand":null} prompt={"lockedAudienceMode":null,"lockedPackKind":null,"lockedTheme":null,"recommendedRepairMode":"restricted_partial_repair"} taskBrief={"taskGradeBand":"primary_low","styleGradeBand":"primary_low","speechTone":"warm_child_friendly_teacher_talk"}

首稿：
```text
{交通安全提醒}
同学们，马上要放学啦，在校门口可别乱跑，要稳住秩序哦。走到路口的时候，一定要先停一停，看清楚了再过。到了接送点就按约定的路线走，别在校门口拥挤。放学路上脚步稳一点，别追跑、别打闹。要是经过水边、低洼处或者人多的路口，脚步放慢一点，别追跑、别扎堆。大家都要注意安全哦。
```

最终稿：
```text
{交通安全提醒}
同学们，马上要放学啦，在校门口可别乱跑，要稳住秩序哦。走到路口的时候，一定要先停一停，看清楚了再过。到了接送点就按约定的路线走，别在校门口拥挤。放学路上脚步稳一点，别追跑、别打闹。要是经过水边、低洼处或者人多的路口，脚步放慢一点，别追跑、别扎堆。大家都要注意安全哦。

把这几步记住，平平安安回家。
```

