# TW-SV2-REAL-001：School Safety v2 Pack 请求期真实链路复验

生成时间：2026-05-05T11:02:17.636Z

## 一、总结果

- prepare 成功 8/8
- run-main-chain 成功 8/8
- provider 真实调用 8/8
- finalDraft 非空 8/8
- finalGuardrailDecision.allowed=true 8/8

| 样本 | theme | packKind | audience | grade | prepare | chain | allowed | finalDraft | 归因 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sv2_real_01 | traffic_safety | dismissal_1m | student_oral | upper_primary | ready | completed | true | true | 通过 |
| sv2_real_02 | traffic_safety | weekly_5m | parent_group | upper_primary | ready | completed | true | true | 通过 |
| sv2_real_03 | anti_drowning | dismissal_1m | parent_group | lower_primary | ready | completed | true | true | 通过 |
| sv2_real_04 | anti_drowning | holiday_30m | parent_group | upper_primary | ready | completed | true | true | 通过 |
| sv2_real_05 | network_safety | dismissal_1m | student_oral | middle_school | ready | completed | true | true | 通过 |
| sv2_real_06 | national_security | dismissal_1m | student_oral | middle_school | ready | completed | true | true | 通过 |
| sv2_real_07 | mental_health | dismissal_1m | student_oral | middle_school | ready | completed | true | true | 通过 |
| sv2_real_08 | food_safety | dismissal_1m | student_oral | lower_primary | ready | completed | true | true | 通过 |

## 二、v2 主链通路

- PMA-v2 routeStatus=resolved：8/8
- packCompilationStatus=ready：8/8
- Active Context-v2 formalInputStatus=ready：8/8
- RNC-v2 bundlePresent=true：8/8
- TR-v2 chain formalStatus=completed：8/8

## 三、School v2 Pack 合同验证

- 交通主题 required/validation/blocking 合同：通过
- DKB C 级候选主题只进入 candidate、不进入 blocking required：通过
- weekly_5m targetLengthRange=[450,550]：通过
- holiday_30m targetLengthRange=[900,1100]：通过

- sv2_real_01 traffic_safety/dismissal_1m/student_oral/upper_primary：required=3，candidate=0，validation.required=3，validation.candidate=0，blocking=["missing_required_point","missing_opening","missing_closure","audience_drift"]，targetLengthRange=[200,200]
- sv2_real_02 traffic_safety/weekly_5m/parent_group/upper_primary：required=3，candidate=0，validation.required=3，validation.candidate=0，blocking=["missing_required_point","missing_opening","missing_closure","audience_drift"]，targetLengthRange=[450,550]
- sv2_real_03 anti_drowning/dismissal_1m/parent_group/lower_primary：required=3，candidate=0，validation.required=3，validation.candidate=0，blocking=["missing_required_point","missing_opening","missing_closure","audience_drift"]，targetLengthRange=[200,200]
- sv2_real_04 anti_drowning/holiday_30m/parent_group/upper_primary：required=3，candidate=0，validation.required=3，validation.candidate=0，blocking=["missing_required_point","missing_opening","missing_closure","audience_drift"]，targetLengthRange=[900,1100]
- sv2_real_05 network_safety/dismissal_1m/student_oral/middle_school：required=0，candidate=3，validation.required=0，validation.candidate=3，blocking=["missing_opening","missing_closure","audience_drift"]，targetLengthRange=[200,200]
- sv2_real_06 national_security/dismissal_1m/student_oral/middle_school：required=0，candidate=3，validation.required=0，validation.candidate=3，blocking=["missing_opening","missing_closure","audience_drift"]，targetLengthRange=[200,200]
- sv2_real_07 mental_health/dismissal_1m/student_oral/middle_school：required=0，candidate=3，validation.required=0，validation.candidate=3，blocking=["missing_opening","missing_closure","audience_drift"]，targetLengthRange=[200,200]
- sv2_real_08 food_safety/dismissal_1m/student_oral/lower_primary：required=3，candidate=0，validation.required=3，validation.candidate=0，blocking=["missing_required_point","missing_opening","missing_closure","audience_drift"]，targetLengthRange=[200,200]

## 四、内容质量问题

- 非交通主题混入交通动作：0/8
- dismissal_1m 周稿化/假期化/居家化：0/8
- draftCheck issue 统计：{}

- sv2_real_01：正文长度=246，trafficDrift=[]，dismissalExpansion=[]，audience={"studentAddress":true,"parentAddress":false}，closureSignal=true
- sv2_real_02：正文长度=453，trafficDrift=[]，dismissalExpansion=[]，audience={"studentAddress":false,"parentAddress":true}，closureSignal=true
- sv2_real_03：正文长度=224，trafficDrift=[]，dismissalExpansion=[]，audience={"studentAddress":false,"parentAddress":true}，closureSignal=true
- sv2_real_04：正文长度=864，trafficDrift=[]，dismissalExpansion=[]，audience={"studentAddress":false,"parentAddress":true}，closureSignal=true
- sv2_real_05：正文长度=249，trafficDrift=[]，dismissalExpansion=[]，audience={"studentAddress":true,"parentAddress":true}，closureSignal=true
- sv2_real_06：正文长度=238，trafficDrift=[]，dismissalExpansion=[]，audience={"studentAddress":true,"parentAddress":true}，closureSignal=true
- sv2_real_07：正文长度=216，trafficDrift=[]，dismissalExpansion=[]，audience={"studentAddress":true,"parentAddress":true}，closureSignal=true
- sv2_real_08：正文长度=236，trafficDrift=[]，dismissalExpansion=[]，audience={"studentAddress":true,"parentAddress":true}，closureSignal=true

## 五、失败归因

- 归因统计：{"通过":8}
- provider failure 统计：{"none":24,"repair_not_triggered":8}

## 六、禁止项确认

- 未调用旧 PMA：是，未探测到加载
- 未调用旧 TR：是，未探测到加载
- 未调用旧 School request compiler：是，未探测到加载
- 未调用旧 School request adapter：是，未探测到加载
- 未使用 fake provider 作为正式结论：是

## 结论

school-safety-v2 作为 Pack 已能被清洁的 v2 请求期主链消费，未探测到旧 PMA、旧 TR、旧 School request compiler/adapter 进入本轮运行。

本轮只证明请求期主链与 Pack 合同消费情况，不把模型内容质量写成已经完成。
