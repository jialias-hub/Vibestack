# TAD OS 全链路静态审计 v1（Task 24 / Tracewatch）

## 一、任务目标

本轮只做静态审计，不改实现。目标是把 `modules/tr`、`modules/pma`、`packs/school-safety` 中所有与默认回退、shared 修补点、主题倾向模板、repair 可见材料相关的命中点逐条拉出来，判断它们会不会继续导致：

- shared 假前点误入正文；
- traffic 默认主题回流；
- repair 或 finisher 在材料不足时继续补错主题；
- audience fallback 把受众材料带偏。

## 二、审计结果总览

- 扫描命中总数：`1160`
- 主链命中：`487`
- Pack 命中：`673`
- repair 直接可见命中：`636`
- 建议加触发条件：`590`
- 建议下沉到 pack 合同：`50`

## 三、核心判断

### 1）“放假前”不是日期识别问题，而是 shared 修补链过宽

静态链路已经足够完整：

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:67` 把 `shared.holiday_pre_leave_education` 和 `shared.school_family_coordination` 放进 dismissal_1m 的 shared repair policy。
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/pack-1530-extension.js:150` 在 allowlist 收敛失败时保留原始 `requiredPoints`。
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/template-resolver.js:503` 与 `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:476` 会把 shared 点直接写成“放假前讲安全”“回家后也请家长再提醒一次”。

也就是说，只要 shared 点误入上游，模板层就会把它放大成真实句子。

### 2）交通污染并不只在 repair，一共有三层入口

- **编译入口**：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:1312` 仍保留 `traffic_safety` 默认回退。
- **repair 可见材料入口**：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:2454` 与 `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:17` 仍保留 `filtered_for_execution`、`positiveExamples`、audience fallback 等补位入口。
- **后链入口**：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:139` 仍保留交通专用尾链模板。

### 3）当前更像“边界问题”，不是“单个文案问题”

本轮 1160 个命中里，真正危险的大多不是某一句固定文本，而是：

- 默认主题回退仍存在；
- shared 修补点没有完全绑定当前 lockedTheme / allowedPointIds；
- repair 可见材料在材料不足时偏向继续补，不偏向失败；
- 模板层与 finisher 层会把上游误入点直接写成自然语言。

## 四、代表性命中点清单

| 文件与行号 | 层级 | repair可见 | 主题倾向 | 触发条件 | 材料不足时 | 建议 | 说明 |
|---|---|---|---|---|---|---|---|
| /Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:67 | pack | 是 | shared | 按 packKind 命中 dismissal_1m 即可启用 | 继续补 | 下沉到 pack 合同 | dismissal_1m 的 THEME_SCOPED_SHARED_REPAIR_POLICY 直接挂入 shared.holiday_pre_leave_education 与 shared.school_family_coordination。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:1312 | pack | 是 | traffic | defaultPrimarySceneCandidates 未命中时默认回退 | 继续补 | 加触发条件 | resolveDefaultPrimaryScene 最终直接 return "traffic_safety"，会给非交通主题留下默认回退口。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/pack-1530-extension.js:150 | pack | 是 | shared | dismissal_1m allowlist 过滤为空时触发 | 继续补 | 加触发条件 | allowed.length > 0 ? allowed : requiredPoints 会把未被 allowlist 收敛的原始 requiredPoints 原样放行。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/template-resolver.js:503 | 主链 | 是 | shared | requiredPoints 中含 shared 点即触发 | 继续补 | 加触发条件 | shared.holiday_pre_leave_education / shared.school_family_coordination 一旦进入 requiredPoints，就会被直接转成正文跟进句。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:476 | pack | 是 | shared | requiredPoints 中含 shared 点即触发 | 继续补 | 加触发条件 | 模板层会直接产出“放假前讲安全”“回家后也请家长再提醒一次”。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:165 | 主链 | 是 | traffic | lockedTheme=traffic_safety 或 allowedActionDomains 含 traffic_safety 或 sharedRepairContract 允许时触发 | 继续补 | 加触发条件 | allowTrafficActionAppend 仍是 repair 继续补交通动作的总开关。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:203 | 主链 | 是 | shared | issueType 命中 home_school_coordination_missing 或 home_school_reminder_missing | 继续补 | 加触发条件 | resolveRequestedSharedPointIds 会主动塞入 shared.school_family_coordination。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:2454 | 主链 | 是 | default | repair allowed materials 构建时触发 | 继续补 | 加触发条件 | pack_authoring_prompt.filtered_for_execution 仍可进入 repair 可见材料。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:2611 | 主链 | 是 | default | packExpressionContract 带 positiveExamples 时触发 | 继续补 | 加触发条件 | packExpressionContract.positiveExamples 仍可进入 reference_only 参考层。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:17 | 主链 | 是 | default | audienceMode 解析不到时触发 fallbackResolveAudienceMaterialMode | 继续补 | 加触发条件 | audience 材料存在 fallback 取值，容易把非目标受众材料带入 handoff。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:139 | pack | 间接 | traffic | traffic finisher 模板被选中时触发 | 继续补 | 加触发条件 | 默认句“今天放学前校门口车多人多”与“家长按约定地点接送”明显属于交通主题专用尾链模板。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/audience-material-policy.js:37 | pack | 间接 | default | allowCrossAudienceFallback=true 时触发 | 继续补 | 加触发条件 | audience 侧默认值与 fallbackMode 共存，若边界不严会形成跨受众材料补位。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-llm-routing-profile-v1.json:172 | pack | 是 | shared | requiredPoints 含 shared.school_family_coordination 时触发 | 继续补 | 加触发条件 | routing profile 明确要求 shared.school_family_coordination 在 repair 后必须写成老师/学校与家长/家庭共同提醒。 |
| /Users/rick/.codex/worktrees/tad-os-runtime/modules/pma/recommendation-kernel.js:213 | 主链 | 否 | default | fallbackTheme 有值且 profile 含该主题时触发 | 继续补 | 保留 | PMA 内的 fallbackTheme 属于推荐期主链兜底，不直接进入 repair，但要继续观察它是否把默认主题带到后续编译。 |

## 五、建议

### 建议优先处理的类别

- **默认主题回退**：凡是 dismissal_1m 仍可默认回退到 `traffic_safety` 的点，都应补足显式触发条件。
- **shared 点修补**：凡是 `shared.holiday_pre_leave_education`、`shared.school_family_coordination` 会直接进入 repair 或模板层的点，都必须绑定当前主题和点位边界。
- **repair 可见材料**：`pack_authoring_prompt.filtered_for_execution`、`positiveExamples`、audience fallback 需要继续收窄，不然上游即使已经修边界，repair 仍可能自己补回来。
- **finisher 尾链模板**：交通专用 finisher 模板必须只在交通主题下可见，不能靠默认策略落入其他主题。

### 建议保留的类别

- `return_null`、`disabled` 这一类“失败或关闭型 fallback”当前静态上是安全的。
- PMA 推荐期里不直接进入 repair 的通用 fallback 可以先保留，但要继续观察它是否影响后续编译输入。

## 六、产物

- 审计 JSON：`/Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-24-static-chain-audit.json`
- 审计 MD：`/Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-24-static-chain-audit.md`
- 正式文档：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-全链路静态审计-v1-task_024-Tracewatch.md`

## 七、结论

静态上可以明确判断：当前主风险不是“模型随机跑偏”，而是 `request-compiler -> repair 可见材料 -> template/finisher` 这条链上仍存在默认回退和 shared/traffic 放大入口。只要这些入口没有继续收紧，真实链路里就仍然可能出现“放假前”“交通动作回流”“受众材料补偏”这类问题。