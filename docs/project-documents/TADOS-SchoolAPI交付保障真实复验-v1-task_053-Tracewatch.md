# Task 53 / Tracewatch：School API 交付保障真实复验

## 结论

- 无效 audience 请求期拒绝：3/3。
- 年段称呼已进入学生向链路：7/7。
- first_draft 超时：0/7；repair 超时：0/7。
- 默认城市仍参与天气链：3/7。
- 天气只在主题相关时进入：7/7。

## 天气探针

- 浙江省杭州市：condition=`小雨`，temp=`15.6`，admission=`default_location_audit_only`，resolvedLocation=`杭州市`，resolution=`default_location`.
- 福建省厦门市：condition=`小雨`，temp=`15.6`，admission=`default_location_audit_only`，resolvedLocation=`杭州市`，resolution=`default_location`.
- 福建省泉州市：condition=`小雨`，temp=`15.6`，admission=`default_location_audit_only`，resolvedLocation=`杭州市`，resolution=`default_location`.
- 江西省南昌市：condition=`小雨`，temp=`15.6`，admission=`default_location_audit_only`，resolvedLocation=`杭州市`，resolution=`default_location`.
- 广东省广州市：condition=`小雨`，temp=`15.6`，admission=`default_location_audit_only`，resolvedLocation=`杭州市`，resolution=`default_location`.
- 广东省深圳市：condition=`小雨`，temp=`15.6`，admission=`default_location_audit_only`，resolvedLocation=`杭州市`，resolution=`default_location`.

## 请求期拒绝样本

### S53_R1 dismissal_1m + parent_group 请求期拒绝
- 请求约束：`{"status":"rejected","reasonCode":"audience_mode_not_allowed","packKind":"dismissal_1m","summary":"dismissal_1m 只允许学生向受众模式，当前请求不满足 1530 合同。","requestedTargetAudience":"parent","requestedChannelPreference":"parent_group","requestedAudienceModeCandidates":["parent_group_sync","parent_group"],"rejectedAudienceModes":["parent_group_sync","parent_group"],"allowedAudienceModes":["student_oral","student_announcement","oral_only"],"contractGradeBand":"primary_low","contractVersion":"school_safety_teacher_speech_contract.dismissal_1m.v1","contractSource":"pde.teacherSpeechContracts1530.packKinds.dismissal_1m","supersedes":["pde.packKinds.dismissal_1m","trAuthoringPrompt.outputFormatRules.dismissal_1m"],"gradeToneContractAvailable":true}`
- audienceMode：`null`
- sceneBundle：`null`

### S53_R2 weekly_5m + parent_group 请求期拒绝
- 请求约束：`{"status":"rejected","reasonCode":"audience_mode_not_allowed","packKind":"weekly_5m","summary":"weekly_5m 只允许学生向受众模式，当前请求不满足 1530 合同。","requestedTargetAudience":"parent","requestedChannelPreference":"parent_group","requestedAudienceModeCandidates":["parent_group_sync","parent_group"],"rejectedAudienceModes":["parent_group_sync","parent_group"],"allowedAudienceModes":["student_oral","student_announcement","oral_only"],"contractGradeBand":"junior_high","contractVersion":"school_safety_teacher_speech_contract.weekly_5m.v1","contractSource":"pde.teacherSpeechContracts1530.packKinds.weekly_5m","supersedes":["pde.packKinds.weekly_5m","trAuthoringPrompt.outputFormatRules.weekly_5m"],"gradeToneContractAvailable":true}`
- audienceMode：`null`
- sceneBundle：`null`

### S53_R3 holiday_30m + parent_group 请求期拒绝
- 请求约束：`{"status":"rejected","reasonCode":"audience_mode_not_allowed","packKind":"holiday_30m","summary":"holiday_30m 只允许学生向受众模式，当前请求不满足 1530 合同。","requestedTargetAudience":"parent","requestedChannelPreference":"parent_group","requestedAudienceModeCandidates":["parent_group_sync","parent_group"],"rejectedAudienceModes":["parent_group_sync","parent_group"],"allowedAudienceModes":["student_oral","student_announcement","oral_only"],"contractGradeBand":"senior_high","contractVersion":"school_safety_teacher_speech_contract.holiday_30m.v1","contractSource":"pde.teacherSpeechContracts1530.packKinds.holiday_30m","supersedes":["pde.packKinds.holiday_30m","trAuthoringPrompt.outputFormatRules.holiday_30m"],"gradeToneContractAvailable":true}`
- audienceMode：`null`
- sceneBundle：`null`

## 学生向真实样本

### S53_A dismissal_1m + student_oral + primary_low
- 模型：first_draft=`doubao-seed-character-251128`，repair=`deepseek-v3-2-251201`
- packKind=`dismissal_1m`，theme=`traffic_safety`，grade=`小学二年级`，gradeBand=`primary_low`，salutation=`同学们`
- 天气：usedInTaskPlan=`false`，usedInFirstDraft=`false`，themeRelated=`true`，defaultCityParticipated=`false`，resolvedLocation=`null`，resolution=`null`
- 耗时：requestStartToFinalMs=`3874`，firstDraftMs=`3140`，repairMs=`4`
- first draft：
```text
{交通安全提醒}
同学们，马上就放学啦。在校门口要稳住秩序，别乱跑。走到路口时先停一停、看清楚再过。到了接送点按约定路线走，别在校门口拥挤。放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆。回家后也记得上下学路上不追跑打闹、按约定接送点和路线走，让家里继续提醒交通安全边界。
```
- repair：
```text
{交通安全提醒}
同学们，马上就放学啦。在校门口要稳住秩序，别乱跑。走到路口时先停一停、看清楚再过。到了接送点按约定路线走，别在校门口拥挤。放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆。回家后也记得上下学路上不追跑打闹、按约定接送点和路线走，让家里继续提醒交通安全边界。

把这几步记住，平平安安回家。
```
- final：
```text
{交通安全提醒}
同学们，马上就放学啦。在校门口要稳住秩序，别乱跑。走到路口时先停一停、看清楚再过。到了接送点按约定路线走，别在校门口拥挤。放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆。回家后也记得上下学路上不追跑打闹、按约定接送点和路线走，让家里继续提醒交通安全边界。

把这几步记住，平平安安回家。
```
- draft issues：`["mechanicalCanonicalCopyDetected","duplicatedActionSemanticsDetected","opening_missing","safety_closure_missing"]`
- repair issues：`["mechanicalCanonicalCopyDetected","duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","opening_missing","safety_closure_missing"]`
- final issues：`["duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","mechanicalCanonicalCopyDetected","opening_missing","safety_closure_missing"]`

### S53_B dismissal_1m + student_oral + primary_high
- 模型：first_draft=`doubao-seed-character-251128`，repair=`deepseek-v3-2-251201`
- packKind=`dismissal_1m`，theme=`traffic_safety`，grade=`小学五年级`，gradeBand=`primary_high`，salutation=`同学们`
- 天气：usedInTaskPlan=`false`，usedInFirstDraft=`false`，themeRelated=`true`，defaultCityParticipated=`false`，resolvedLocation=`null`，resolution=`null`
- 耗时：requestStartToFinalMs=`3427`，firstDraftMs=`2998`，repairMs=`1`
- first draft：
```text
{交通安全提醒}
同学们，放学前老师要提醒大家注意交通安全。走到路口时先停一停、看清楚再过；到了接送点按约定路线走，别在校门口乱跑；放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆。回家后也请家里继续提醒交通安全边界，上下学路上不追跑打闹，按约定接送点和路线走。一定要注意安全哦！
```
- repair：
```text
{交通安全提醒}
同学们，放学前老师要提醒大家注意交通安全。走到路口时先停一停、看清楚再过；到了接送点按约定路线走，别在校门口乱跑；放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆。回家后也请家里继续提醒交通安全边界，上下学路上不追跑打闹，按约定接送点和路线走。一定要注意安全哦！

把这几步记住，平平安安回家。
```
- final：
```text
{交通安全提醒}
同学们，放学前老师要提醒大家注意交通安全。走到路口时先停一停、看清楚再过；到了接送点按约定路线走，别在校门口乱跑；放学路上脚步稳一点，别追跑、别打闹。如果经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆。回家后也请家里继续提醒交通安全边界，上下学路上不追跑打闹，按约定接送点和路线走。一定要注意安全哦！

把这几步记住，平平安安回家。
```
- draft issues：`["mechanicalCanonicalCopyDetected","duplicatedActionSemanticsDetected","opening_missing","safety_closure_missing"]`
- repair issues：`["mechanicalCanonicalCopyDetected","duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","opening_missing","safety_closure_missing"]`
- final issues：`["duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","mechanicalCanonicalCopyDetected","opening_missing","safety_closure_missing"]`

### S53_C weekly_5m + student_oral + junior_high
- 模型：first_draft=`doubao-seed-character-251128`，repair=`deepseek-v3-2-251201`
- packKind=`weekly_5m`，theme=`fire_emergency_safety`，grade=`初中一年级`，gradeBand=`junior_high`，salutation=`同学们`
- 天气：usedInTaskPlan=`false`，usedInFirstDraft=`false`，themeRelated=`false`，defaultCityParticipated=`false`，resolvedLocation=`null`，resolution=`null`
- 耗时：requestStartToFinalMs=`10007`，firstDraftMs=`9983`，repairMs=`3`
- first draft：
```text
火灾应急安全
同学们，本周咱们重点关注火灾应急安全。要记住不玩火，也别乱碰插座和电器，这很关键。要是发现起火了，得先远离然后赶紧求助。逃生的时候，千万不能坐电梯，得用湿毛巾捂住口鼻，弯腰低姿撤离。周末大家出去玩或者在家的时候，也得把这些安全事项记在心里哦。另外，[受众边界词]回家后，也要提醒家里人注意火灾安全呀。
```
- repair：
```text
火灾应急安全
同学们，本周咱们重点关注火灾应急安全。要记住不玩火，也别乱碰插座和电器，这很关键。要是发现起火了，得先远离然后赶紧求助。逃生的时候，千万不能坐电梯，得用湿毛巾捂住口鼻，弯腰低姿撤离。周末大家出去玩或者在家的时候，也得把这些安全事项记在心里哦。另外，[受众边界词]回家后，也要提醒家里人注意火灾安全呀。
```
- final：
```text
火灾应急安全
同学们，本周咱们重点关注火灾应急安全。要记住不玩火，也别乱碰插座和电器，这很关键。要是发现起火了，得先远离然后赶紧求助。逃生的时候，千万不能坐电梯，得用湿毛巾捂住口鼻，弯腰低姿撤离。周末大家出去玩或者在家的时候，也得把这些安全事项记在心里哦。另外，[受众边界词]回家后，也要提醒家里人注意火灾安全呀。
```
- draft issues：`["missing_required_point","immutable_segment_changed"]`
- repair issues：`["missing_required_point","immutable_segment_changed"]`
- final issues：`["immutable_segment_changed","missing_required_point"]`

### S53_D holiday_30m + student_oral + senior_high
- 模型：first_draft=`doubao-seed-character-251128`，repair=`deepseek-v3-2-251201`
- packKind=`holiday_30m`，theme=`food_safety`，grade=`高中一年级`，gradeBand=`senior_high`，salutation=`同学们`
- 天气：usedInTaskPlan=`false`，usedInFirstDraft=`false`，themeRelated=`false`，defaultCityParticipated=`false`，resolvedLocation=`null`，resolution=`null`
- 耗时：requestStartToFinalMs=`12133`，firstDraftMs=`12092`，repairMs=`18`
- first draft：
```text
Food Safety
同学们，假期马上就要到了，老师要给大家讲讲食品安全的知识哦。首先，要注意不买来历不明的食品，这种食品可能存在很多安全隐患哦。吃东西前一定要先洗手，把手上的细菌都洗掉。如果吃了东西后身体感觉不舒服，要及时告诉大人哦。回家后，也要和家长一起注意食品安全，让家长帮忙监督。那同学们想一想，如果在外面看到了三无食品应该怎么做呢？
首先，不买来历不明的食品，比如那些没有正规包装和标识的食品，可能有很多细菌或者有害的东西，吃了会让我们生病哦。
吃东西前洗手很重要，手上有很多我们看不到的细菌，不洗手就吃东西，细菌就会跑到我们肚子里。
要是吃了东西后身体不舒服，比如肚子疼、拉肚子或者呕吐，一定要马上告诉爸爸妈妈或者老师，让他们带我们去看医生。
回家后，要和家长一起注意食品安全，比如让家长帮我们检查食品的保质期，不要吃变质的食物。
那同学们想一想，如果在外面看到了三无食品，应该怎么做呢？是要远离它，还是可以好奇地尝一尝呢？
```
- repair：
```text
<空>
```
- final：
```text
<空>
```
- draft issues：`["missing_required_point","fact_drift","immutable_segment_changed","pack_structure_missing"]`
- repair issues：`["missing_required_point","fact_drift","immutable_segment_changed","pack_structure_missing"]`
- final issues：`["fact_drift","immutable_segment_changed","missing_required_point","pack_structure_missing"]`

### S53_E 雨天 dismissal_1m + traffic_safety + student_oral
- 模型：first_draft=`doubao-seed-character-251128`，repair=`deepseek-v3-2-251201`
- packKind=`dismissal_1m`，theme=`traffic_safety`，grade=`小学二年级`，gradeBand=`primary_low`，salutation=`同学们`
- 天气：usedInTaskPlan=`true`，usedInFirstDraft=`true`，themeRelated=`true`，defaultCityParticipated=`true`，resolvedLocation=`杭州市`，resolution=`default_location`
- 耗时：requestStartToFinalMs=`5127`，firstDraftMs=`2964`，repairMs=`2`
- first draft：
```text
{交通安全提醒}
同学们，今天放学路上积水，出校门和过路口都要更稳。走到路口时先停一停、看清楚再过，到了接送点按约定路线走，别在校门口乱跑，放学路上脚步稳一点，别追跑、别打闹。
```
- repair：
```text
{交通安全提醒}
同学们，今天放学路上积水，出校门和过路口都要更稳。走到路口时先停一停、看清楚再过，到了接送点按约定路线走，别在校门口乱跑，放学路上脚步稳一点，别追跑、别打闹。校门口不追跑、不抢行。

把这几步记住，平平安安回家。

路口先停一停、看清再过街。校门口不追跑、不抢行。把这几步记住，平平安安回家。
```
- final：
```text
{交通安全提醒}
同学们，今天放学路上积水，出校门和过路口都要更稳。走到路口时先停一停、看清楚再过，到了接送点按约定路线走，别在校门口乱跑，放学路上脚步稳一点，别追跑、别打闹。校门口不追跑、不抢行。

把这几步记住，平平安安回家。

路口先停一停、看清再过街。校门口不追跑、不抢行。把这几步记住，平平安安回家。
```
- draft issues：`["tooManyNegativeCommandsDetected","opening_missing","safety_closure_missing","dismissal_content_too_thin","parent_group_tone_weak"]`
- repair issues：`["tooManyNegativeCommandsDetected","duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","opening_missing","safety_closure_missing","parent_group_tone_weak"]`
- final issues：`["duplicatedActionSemanticsDetected","finisherTemplateAppendDetected","opening_missing","parent_group_tone_weak","safety_closure_missing","tooManyNegativeCommandsDetected"]`

### S53_F 雨天 dismissal_1m + food_safety + student_oral
- 模型：first_draft=`doubao-seed-character-251128`，repair=`deepseek-v3-2-251201`
- packKind=`dismissal_1m`，theme=`food_safety`，grade=`小学二年级`，gradeBand=`primary_low`，salutation=`同学们`
- 天气：usedInTaskPlan=`false`，usedInFirstDraft=`false`，themeRelated=`false`，defaultCityParticipated=`true`，resolvedLocation=`杭州市`，resolution=`default_location`
- 耗时：requestStartToFinalMs=`3962`，firstDraftMs=`3566`，repairMs=`1`
- first draft：
```text
{食品安全提醒}
同学们，放学前老师要提醒大家注意食品安全。准备吃东西或买零食前，先分清什么能吃什么不能吃。吃东西前一定要先洗手，而且不要吃久放、过期或变质的食物，也不要买三无和来源不明的小零食。回家后也请家里继续提醒，吃东西前先洗手、不吃久放、过期或变质的食物。记住这些，就能让我们更健康。
```
- repair：
```text
{食品安全提醒}
同学们，放学前老师要提醒大家注意食品安全。准备吃东西或买零食前，先分清什么能吃什么不能吃。吃东西前一定要先洗手，而且不要吃久放、过期或变质的食物，也不要买三无和来源不明的小零食。回家后也请家里继续提醒，吃东西前先洗手、不吃久放、过期或变质的食物。记住这些，就能让我们更健康。
```
- final：
```text
{食品安全提醒}
同学们，放学前老师要提醒大家注意食品安全。准备吃东西或买零食前，先分清什么能吃什么不能吃。吃东西前一定要先洗手，而且不要吃久放、过期或变质的食物，也不要买三无和来源不明的小零食。回家后也请家里继续提醒，吃东西前先洗手、不吃久放、过期或变质的食物。记住这些，就能让我们更健康。
```
- draft issues：`["mechanicalCanonicalCopyDetected","action_point_limit_exceeded","opening_missing","safety_closure_missing"]`
- repair issues：`["mechanicalCanonicalCopyDetected","action_point_limit_exceeded","opening_missing","safety_closure_missing"]`
- final issues：`["action_point_limit_exceeded","mechanicalCanonicalCopyDetected","opening_missing","safety_closure_missing"]`

### S53_G 高温 dismissal_1m + food_safety + student_oral
- 模型：first_draft=`doubao-seed-character-251128`，repair=`deepseek-v3-2-251201`
- packKind=`dismissal_1m`，theme=`food_safety`，grade=`小学二年级`，gradeBand=`primary_low`，salutation=`同学们`
- 天气：usedInTaskPlan=`false`，usedInFirstDraft=`false`，themeRelated=`false`，defaultCityParticipated=`true`，resolvedLocation=`杭州市`，resolution=`default_location`
- 耗时：requestStartToFinalMs=`4390`，firstDraftMs=`3494`，repairMs=`1`
- first draft：
```text
{食品安全提醒}
同学们，放学前老师要提醒大家几件关于食品安全的事情。首先，准备吃东西或买零食前，要先分清什么能吃什么不能吃。吃东西前一定要先洗手。另外，不要吃久放、过期或变质的食物。还有，千万不要买三无和来源不明的小零食。回家后，也记得吃东西前先洗手，不吃久放、过期或变质的食物。最后，大家一定要注意食品安全哦。
```
- repair：
```text
{食品安全提醒}
同学们，放学前老师要提醒大家几件关于食品安全的事情。首先，准备吃东西或买零食前，要先分清什么能吃什么不能吃。吃东西前一定要先洗手。另外，不要吃久放、过期或变质的食物。还有，千万不要买三无和来源不明的小零食。回家后，也记得吃东西前先洗手，不吃久放、过期或变质的食物。最后，大家一定要注意食品安全哦。
```
- final：
```text
{食品安全提醒}
同学们，放学前老师要提醒大家几件关于食品安全的事情。首先，准备吃东西或买零食前，要先分清什么能吃什么不能吃。吃东西前一定要先洗手。另外，不要吃久放、过期或变质的食物。还有，千万不要买三无和来源不明的小零食。回家后，也记得吃东西前先洗手，不吃久放、过期或变质的食物。最后，大家一定要注意食品安全哦。
```
- draft issues：`["mechanicalCanonicalCopyDetected","action_point_limit_exceeded","opening_missing","safety_closure_missing"]`
- repair issues：`["mechanicalCanonicalCopyDetected","action_point_limit_exceeded","opening_missing","safety_closure_missing"]`
- final issues：`["action_point_limit_exceeded","mechanicalCanonicalCopyDetected","opening_missing","safety_closure_missing"]`

