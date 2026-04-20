# School Safety weekly_5m 本地结构补齐后真实复验 v1

# weekly_5m 本地结构补齐后真实链路复验

## 项目级结论
- 本轮验证的是：weekly_5m 在 task_300 后，是否已经能通过“本地结构补齐优先 + 必要时局部 repair”的链路，真实进入稳定可交付。
- 服务重启：started_fresh_for_validation；健康检查：ok
- 项目结论：weekly_5m 本地结构补齐在真实链路中的交付价值仍未充分成立。
- T291_C 是否受控交付：否
- T291_C 是否触发本地补齐：否
- T291_C 本地补齐后 draft-check：`null`
- T291_C 是否进入 LLM repair：是
- T291_C 三段位形最终可见：否
- dismissal 对照样本保持通过：是 (2/2)

## 样本明细
### T291_C
- 描述：weekly_5m / 杭州 / 二年级 / tagCount=5
- recommendedTheme：`home_safety`
- packKind：`weekly_5m`
- deliveryMode：`full_validation`
- finalStatus：`provider_failure_limit_reached`
- finalSource：`repair`
- finalDeliveryBucket：`暂不可交付`
- repairRoundCount：`2`
- repairStopReason：`provider_failure_limit_reached`
- firstDraftCheckStatus：`fail`
- localPatchApplied：`false`
- localPatchTypes：`[]`
- postLocalPatchDraftCheckStatus：`null`
- llmRepairInvoked：`true`
- finalIssueTypes：`["audience_mode_mismatch","dismissal_body_empty","home_followup_missing","home_guard_boundary_missing","home_school_reminder_missing","missing_required_point","pack_structure_missing","weekly_recap_missing"]`
- finalWeeklySignals：`{"hasWeeklyRecap":false,"hasWeekendPreview":false,"hasHomeSchoolReminder":false}`
```text
居家安全周提醒
各位家长，这周我们重点提醒孩子注意居家安全：不靠阳台窗边玩耍，不攀爬高处；刀具、药品、清洁剂不乱碰不乱尝。接下来几天和周末，请继续提醒孩子独自在家不给陌生人开门，电器不会用先找家长，不乱按不乱拆。老师家长一起提醒，才能帮孩子守住安全边界。
```

### T291_A
- 描述：dismissal_1m / 杭州 / 二年级 / tagCount=3
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- deliveryMode：`full_validation`
- finalStatus：`passed`
- finalSource：`first_draft`
- finalDeliveryBucket：`受控交付`
- repairRoundCount：`0`
- repairStopReason：`passed`
- firstDraftCheckStatus：`pass`
- localPatchApplied：`false`
- localPatchTypes：`[]`
- postLocalPatchDraftCheckStatus：`null`
- llmRepairInvoked：`false`
- finalIssueTypes：`[]`
```text
交通安全提醒
各位家长，放学路上车多，请孩子过马路走斑马线，不抢行不横穿；按约定接送点和路线走。家长按时到点等候，别在校门口扎堆拥挤。平安回家最重要！
```

### T291_B
- 描述：dismissal_1m / 杭州 / 二年级 / tagCount=4
- recommendedTheme：`traffic_safety`
- packKind：`dismissal_1m`
- deliveryMode：`full_validation`
- finalStatus：`passed`
- finalSource：`first_draft`
- finalDeliveryBucket：`受控交付`
- repairRoundCount：`0`
- repairStopReason：`passed`
- firstDraftCheckStatus：`pass`
- localPatchApplied：`false`
- localPatchTypes：`[]`
- postLocalPatchDraftCheckStatus：`null`
- llmRepairInvoked：`false`
- finalIssueTypes：`[]`
```text
交通安全提醒
各位家长，放学路上车多，请提醒孩子过马路走斑马线，不抢行不横穿；按约定接送点和路线走。家长到点再接，路上不追跑不扎堆，平安回家最重要。
```

### T291_E
- 描述：消防保护样本
- recommendedTheme：`fire_emergency_safety`
- packKind：`dismissal_1m`
- deliveryMode：`full_validation`
- finalStatus：`max_repair_rounds_reached`
- finalSource：`repair`
- finalDeliveryBucket：`暂不可交付`
- repairRoundCount：`3`
- repairStopReason：`max_repair_rounds_reached`
- firstDraftCheckStatus：`fail`
- localPatchApplied：`false`
- localPatchTypes：`[]`
- postLocalPatchDraftCheckStatus：`null`
- llmRepairInvoked：`true`
- finalIssueTypes：`["dismissal_locality_visibility_missing","missing_required_point"]`
```text
{消防安全提醒}
各位家长，放学回家请提醒孩子：不玩火、不碰插座和电器；闻到烟味或看到火情，先离开再告诉大人。家里也请把打火机、插座放在孩子够不到的地方，家校一起守住安全细节。平安到家！
```

### T291_D
- 描述：holiday_30m 记录样本
- recommendedTheme：`holiday_travel_safety`
- packKind：`holiday_30m`
- deliveryMode：`full_validation`
- finalStatus：`provider_failure_limit_reached`
- finalSource：`repair`
- finalDeliveryBucket：`暂不可交付`
- repairRoundCount：`1`
- repairStopReason：`provider_failure_limit_reached`
- firstDraftCheckStatus：`fail`
- localPatchApplied：`false`
- localPatchTypes：`[]`
- postLocalPatchDraftCheckStatus：`null`
- llmRepairInvoked：`true`
- finalIssueTypes：`["audience_mode_mismatch","dismissal_body_empty","fact_drift","holiday_required_module_missing","missing_required_point","pack_structure_missing"]`
```text

```

