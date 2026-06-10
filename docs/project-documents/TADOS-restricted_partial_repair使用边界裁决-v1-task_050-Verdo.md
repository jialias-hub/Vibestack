# TAD OS restricted_partial_repair 使用边界裁决 v1

- 任务编号：`task_050 / Verdo`
- 时间：2026-04-22
- 任务线：平台主线治理 + School API 交付保障
- 问题类型：主链机制问题 / Pack 合同边界问题
- 层级归属：`TR / Pack`
- 本轮性质：边界裁决，不做实现，不改文案

## 1. 为什么做

`task_049` 真实复验已经证明两件事：

1. 静态不可达成立，旧 `fallbackInstructions / positiveExamples / filtered_for_execution / businessPromptAsset` 没再回流生成链。
2. `repair` 模式从“重型修补”退成了 `restricted_partial_repair = 5/6`。

所以当前主问题已经不是“默认业务骨架是否回流”，而是：

> **在首稿可用的前提下，什么时候应该直接保留首稿，什么时候应该做 light repair，什么时候才允许 heavy repair；以及 restricted_partial_repair 究竟是在保护主链，还是在暴露 Pack 合同不足。**

## 2. 这次不做什么

- 不改 `TR` 代码
- 不改 `Pack` 文案
- 不调模型
- 不把 restricted_partial_repair 简单说成“修好了”
- 不把任何问题重新解释成“模型自由发挥”

## 3. 与主线的关系

这轮是主链和 Pack 的明确分工线：

- `TR` 负责在 repair 风险高、材料不足、收益很低时停止乱修
- `Pack` 负责在必须修时提供可执行合同

因此：

> **restricted_partial_repair 不是成功指标，也不是失败本身；它是主链的保护模式。它是否合理，要看它是在拦截低价值修补，还是在暴露 Pack 合同缺口。**

## 4. 一句话裁决

**restricted_partial_repair 的正确边界是：当首稿已可交付，且 repair 只对应软性表达问题、局部结构问题、或当前 Pack 缺少可安全执行的 repair 合同时，主链应直接保留首稿并显式标记 restricted_partial_repair；只有在存在真实内容缺口且 Pack 已提供当前主题、当前受众、当前动作域的 repair 合同时，才允许进入 heavy_repair。**

## 5. 先回答用户要求的五个问题

### 5.1 `restricted_partial_repair = 5/6` 是合理保护，还是 Pack 合同不足

结论：**两者都有，但主责不同。**

- 从主链机制看：这是合理保护，不是回退错误。
  - `task_049` 中 `raw Pack 资产可见 = 0/6`
  - `reference_only 业务样例 = 0/6`
  - `filtered_for_execution 可见 = 0/6`
  - `business 骨架回流 = 0/6`
  - `heavyRepairCount = 0`
  - 说明 `TR` 已经停止“材料不足也硬修”的旧行为。
- 从 Pack 合同看：`5/6` 里至少有 **2 组** 是 Pack 合同不足暴露，不只是主链保护。
  - `T49_HOME_STUDENT`
  - `T49_HOME_PARENT`
  - 这两组都出现 `missing_required_point`，并且 `requiredPointsToRestore` 含 `shared.school_family_coordination`，但 `themeScopedSharedRepairContractPointIds = []`。
  - 说明当前不是 `TR` 不肯修，而是 `Pack` 没给可安全修的合同。

所以正确结论不是二选一，而是：

> **`restricted_partial_repair = 5/6` 说明主链保护已经生效，但其中 home_safety 的 restricted 是 Pack 合同不足信号；food_safety / traffic_safety 的 restricted 则主要是低价值修补被正确拦截。**

### 5.2 哪些 issue type 应该直接保留首稿

以下 issue 在 **首稿已锁定主题、受众、主要动作点且文本可交付** 时，应允许直接保留首稿，不必强制进 repair：

- `opening_missing`
- `safety_closure_missing`
- `dismissal_content_too_thin`
- `parent_group_tone_weak`
- 仅影响自然度但不影响事实、主题、动作边界的轻微表达问题

这些问题的共同特点是：

- 不要求补事实
- 不要求补主题动作点
- 不要求改 audience
- 不要求改结构必达模块
- 改了更好，不改也不应破坏 School API 的基本交付

### 5.3 哪些 issue type 应该走 `light_repair`

以下 issue 适合 `light_repair`，前提是：

- 首稿可用
- 不需要跨段重写
- 不需要补新的主题点
- Pack 已给当前主题 / 当前受众的轻量表达边界

建议归入 `light_repair` 的 issue：

- `action_point_limit_exceeded`
- `tooManyNegativeCommandsDetected`
- `duplicatedActionSemanticsDetected`
- `finisherTemplateAppendDetected`
- `title_format_invalid`
- `titleBraceLostAfterFinisher`
- `ruleCompressionSentenceDetected`
- `templateFillStyleDetected`
- `stiffChecklistToneDetected`
- `channel_soft_overlimit`
- `grade_expression_weak`

`task_049` 的现实证据也支持这一点：

- `food_safety` 两组 restricted 只剩 `action_point_limit_exceeded`
- `traffic_safety` 一组 restricted 只剩 `tooManyNegativeCommandsDetected / duplicatedActionSemanticsDetected / finisherTemplateAppendDetected`

这些都不是“必须新增业务内容”的问题，而是“可局部压缩、可局部去重、可局部收束”的问题。

### 5.4 哪些 issue type 才允许走 `heavy_repair`

只有在 **存在真实内容缺口** 且 **Pack 已提供可执行 repair 合同** 时，才允许 `heavy_repair`。

允许进入 `heavy_repair` 的 issue 类型应限于：

- `missing_required_point`
- `fact_drift`
- `immutable_segment_changed`
- `audience_mode_mismatch`
- `pack_structure_missing`
- `holiday_required_module_missing`
- `weather_role_mismatch`
- `action_boundary_missing`
- `home_school_reminder_missing`
- `home_school_coordination_missing`
- `home_guard_boundary_missing`

但即便 issue 类型属于这组，也不是自动放行。还必须同时满足：

- 已锁定当前 `lockedTheme`
- 已锁定当前 `lockedAudienceMode`
- 已锁定 `allowedPointIds / allowedActionDomains`
- `requiredPointsToRestore` 与当前 `selectedActionPoints` 一致
- 需要的 `themeScopedSharedRepairContracts` 已存在
- 缺口不是由 Pack 自己的合同不一致造成

只要以上任一条件不成立，就不该进 `heavy_repair`，而该退回 `restricted_partial_repair` 或显式失败。

### 5.5 School API 交付标准下，首稿可用但 repair 不动，是否可接受

结论：**可接受，但要分两类。**

#### A. 可直接接受的“交付可用”

当满足以下条件时，首稿可用且 repair 不动，是可接受的：

- 主题正确
- audience 正确
- 没有默认业务骨架回流
- 主要动作点已到位
- 没有事实漂移
- 没有跨主题补写
- repair 只剩表达压缩、收束、去重、轻量语气问题

`task_049` 中：

- `food_safety / student_oral`
- `rain_food_safety / student_oral`
- `traffic_safety / student_oral`

都更接近这一类。

#### B. 只能“临时接受”，但必须登记 Pack 债务

当首稿可用，但 repair 不动的原因是 **Pack 没提供可安全修补的合同** 时，这种结果只能算“临时交付可用”，不能算合同完成。

`task_049` 中：

- `home_safety / student_oral`
- `home_safety / parent_group`

属于这一类。

它们当前不该逼 `TR` 硬修，但必须回 Pack 补合同。

## 6. 基于 task_049 的逐主题判断

### 6.1 `home_safety`

结论：**当前仍缺必要 Pack 合同。**

证据链：

- `T49_HOME_STUDENT` 与 `T49_HOME_PARENT` 都是 `restricted_partial_repair`
- `repairTargetIssues` 里有多条 `missing_required_point`
- `requiredPointsToRestore` 包含：
  - `home_safety.high_place_boundary`
  - `home_safety.stranger_door_boundary`
  - `home_safety.appliance_boundary`
  - `shared.school_family_coordination`
- 但 `themeScopedSharedRepairContractPointIds = []`
- 同时 `compiledGenerationTaskPlan.selectedActionPoints` 只明确选了：
  - `home_safety.appliance_boundary`
  - `home_safety.dangerous_items_boundary`
  - `home_safety.high_place_boundary`

这说明至少有两层 Pack 合同还没对齐：

#### 缺口 1：shared repair 合同缺失

- `shared.school_family_coordination` 被当成缺口点，但当前没有对应 `themeScopedSharedRepairContracts`
- 这已经在 `task_041` 被裁过，当前证据再次确认

#### 缺口 2：点位义务对齐合同不足

- `selectedActionPoints` 选的是 3 个点
- repair 却要求恢复 `stranger_door_boundary`
- 说明 `dismissal_1m + home_safety` 下，Pack 的：
  - `compiledGenerationTaskPlan.selectedActionPoints`
  - `draftCheckContract`
  - `requiredPointsToRestore`
  - `home_guard_boundary` 判定
  
  还没有完全对齐

正式裁决：

> **`home_safety` 当前 restricted_partial_repair 不是主链该修没修，而是 Pack 同时缺 shared repair 合同与点位义务对齐合同。**

### 6.2 `food_safety`

结论：**当前不缺阻断交付的必要 Pack 合同。**

证据链：

- 两组 `food_safety / student_oral` 的 restricted 都只有 `action_point_limit_exceeded`
- `requiredPointsToRestore = []`
- 没有 shared 合同缺口
- 没有 weather 动作污染
- 没有默认业务骨架回流
- `food_safety / parent_group` 甚至没有进入 repair

正式裁决：

> **`food_safety` 当前的 restricted 主要是轻量表达治理问题，不是必要 Pack 合同缺失。**

如果后续要进一步减少 restricted，可以补：

- 更紧的 `student_oral` 轻量表达压缩合同
- 更稳定的 `action_point_limit_exceeded` 轻修补合同

但这属于优化，不属于当前交付阻断。

### 6.3 `traffic_safety`

结论：**当前不缺阻断交付的必要 Pack 合同，但缺轻量修补收益合同。**

证据链：

- `T49_TRAFFIC_STUDENT` 的 restricted 只对应：
  - `tooManyNegativeCommandsDetected`
  - `duplicatedActionSemanticsDetected`
  - `finisherTemplateAppendDetected`
- `requiredPointsToRestore = []`
- 主题、受众、动作域都正确
- 没有默认交通骨架“回流”问题，因为它本来就是交通主题

正式裁决：

> **`traffic_safety` 当前不是缺必要 repair 合同，而是还没有把“表达去重 / 收束 / finisher 收尾”做成值得执行的轻量 repair 合同。**

这属于质量增强，不属于主链或 Pack 阻断错误。

## 7. restricted_partial_repair 的正式边界

### 7.1 允许使用的场景

`restricted_partial_repair` 可以使用在以下三类情况：

#### 类型 A：首稿已可交付，只剩低价值表达问题

例如：

- 轻微压缩
- 轻微去重
- 轻微收尾
- 轻微 tone 优化

#### 类型 B：理论上可修，但当前只适合 light_repair

如果当前系统还没有稳定的 `light_repair` 执行链，而首稿已可交付，则允许先 restricted。

#### 类型 C：存在真实缺口，但 Pack 没有给足 repair 合同

这时 restricted 的作用不是“完成修补”，而是：

- 保留可用首稿
- 暴露合同不足
- 防止主链乱修

### 7.2 不允许被当成成功完成的场景

以下情况不能把 restricted_partial_repair 当成“任务已圆满完成”：

- `missing_required_point` 仍存在
- 当前主题必需 shared 点缺合同
- `requiredPointsToRestore` 与 `selectedActionPoints` 不一致
- repair 被阻断是因为 Pack 合同不全，而不是因为问题太轻

此时 restricted 只能算：

- `TR` 保护正确
- `Pack` 仍需补合同

### 7.3 不允许使用的错误理由

以下理由不能再被拿来为 restricted 辩护：

- “模型已经大致懂了”
- “文案能看就行”
- “先别动，免得出交通句”
- “反正 final 没崩”

这些都不是正式合同理由。

## 8. 给 Ampere / Pack 的最小实施建议

### 8.1 Ampere / Task 51 建议改动层

优先处理 Pack，不先动主链：

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json`

### 8.2 先补什么

先补 `home_safety`：

1. `shared.school_family_coordination` 的 `student_oral / parent_group` theme-scoped repair contract
2. `dismissal_1m + home_safety` 下 `selectedActionPoints` 与 `draftCheckContract / requiredPointsToRestore / home_guard_boundary` 的对齐合同

### 8.3 先不要动什么

- 不先动 `modules/tr`
- 不先动黑名单
- 不先动模型槽
- 不先动 repair 预算阈值
- 不靠删句子把 restricted 压低

## 9. 最终裁决口径

**`restricted_partial_repair` 的正确职责，是在“首稿已可用但修补收益过低”或“Pack 合同不足无法安全修补”时保护主链并保留首稿。`food_safety / traffic_safety` 当前的 restricted 主要属于合理保护；`home_safety` 当前的 restricted 则明确暴露了 Pack 必要合同缺口，后续应回 Pack 补合同，而不是要求 TR 强行进入 heavy_repair。**
