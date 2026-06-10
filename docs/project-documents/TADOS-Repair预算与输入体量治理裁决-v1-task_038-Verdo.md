# TAD OS Repair 预算与输入体量治理裁决 v1

- 任务编号：`task_038 / Verdo`
- 任务目标：只裁决 `repair` 的预算与输入体量治理，不碰业务句子
- 重点对象：`mechanicalCanonicalCopyDetected`、`parent_group`、大 prompt repair
- 问题类型：主链机制问题
- 层级归属：`TR`
- 是否违反 `pack-neutral`：当前问题本身不是 School 语义注入，但如果用 School 专属默认句修复就会违反；本裁决要求按通用 repair 路由治理
- 是否能防止他线复现：能
- 本轮不做：不改代码、不调模型、不改业务表达、不关闭 repair

## 1. 总裁决

`repair` 不能再只有“进重型 LLM repair / 不 repair”两档。

正式分三档：

1. `heavy_repair`
   - 用于合同缺失会导致内容不可交付的问题。
   - 只处理主题、事实、必含点、受众边界、结构断裂这类实质缺口。

2. `light_repair`
   - 用于低风险表达修整、parent_group 轻受众修补、标题或局部格式修补。
   - 输入必须是小合同，不得带完整 `context_brief / pack_authoring_prompt / render_payload`。

3. `restricted_partial_repair`
   - 用于首稿可用但 repair 材料不足、预算不足、重型 repair 收益低或风险高的场景。
   - 返回可用首稿和失败诊断，不进入重型模型修补。

一句可执行口径：

> 4.5 秒只适合作为短稿、单点、轻输入 repair 的上限；不能作为大 prompt repair、parent_group 全量 repair、或多 issue repair 的默认预算。`mechanicalCanonicalCopyDetected` 这类表达质感问题不值得走重型 repair；首稿可用且只剩低价值表达问题时，应直接走 `restricted_partial_repair` 或轻量局部修补。

## 2. 对象定义

### 2.1 重型 repair

- 是什么：调用 `tr.repair` 模型，输入完整修补上下文，允许改写目标片段。
- 不是什么：处理所有 issue type 的默认路径。
- 谁产生：`TR repair gate / orchestrator`。
- 谁消费：`llm-node-router`。
- 谁不能写：Pack 不能要求主链把所有表达问题都送重型 repair。

### 2.2 轻型 repair

- 是什么：只传小合同和目标片段的局部修补。
- 不是什么：换一个模型继续吃完整 prompt。
- 谁产生：`TR repair gate` 基于 issue type 与预算判断产生。
- 谁消费：`llm-node-router` 或本地 patch 层。
- 谁不能写：不得读取 Pack 原始业务模板，不得新增业务主题。

### 2.3 受限部分修补

- 是什么：首稿可用但不适合继续模型修补时，保留首稿并返回可审计 failure class。
- 不是什么：失败吞掉或假装通过。
- 谁产生：`TR repair gate`。
- 谁消费：交付判断、Tracewatch、上层调用方。
- 谁不能写：不能用默认业务骨架补齐缺口。

## 3. 4.5 秒预算是否仍合理

结论：**4.5 秒不能作为通用 repair 默认预算；只能作为短稿轻量 repair 的上限。**

当前证据：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:1618`
  - `buildRepairNodeExecutionPlan` 对非长稿 repair 配置 `timeoutMs: 4500`。
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-llm-routing-profile-v1.json:66`
  - 正式 `tr.repair` 槽位模型预算是 `timeoutMs: 15000`。
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3923`
  - retry compact 默认会把 timeout 约束到 `3500-9000ms` 区间。
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/orchestrator.js:1436`
  - 当前 heavy repair payload 仍包含 `submitted_draft / repair_instruction / locked_core / context_brief / pack_authoring_prompt / dynamic_checked_facts / expression_preferences / render_payload`。

裁决：

- `4.5s` 合理的前提：
  - `packKind = dismissal_1m`
  - issue 数量不超过 1 到 2 个
  - 输入只包含小合同
  - 不带完整 `pack_authoring_prompt`
  - 不带完整 `render_payload`
  - 不要求重写正文

- `4.5s` 不合理的场景：
  - `parent_group` 全量 repair
  - 多 issue repair
  - `weekly_5m / holiday_30m`
  - prompt payload 已经进入大体量等级
  - 需要同时处理结构、受众、事实、必含点
  - 首稿可用但只是表达质感问题

正式口径：

> 预算治理优先级高于“再试一次模型”。如果 repair 输入超过轻量上限，系统应改走 `light_repair` 或 `restricted_partial_repair`，而不是把 4.5 秒重型 repair 当作默认尝试。

## 4. 哪些 issue type 不值得走重型 repair

### 4.1 不值得走重型 repair 的低收益表达类

以下 issue type 不应触发重型 repair：

- `mechanicalCanonicalCopyDetected`
- `ruleCompressionSentenceDetected`
- `templateFillStyleDetected`
- `stiffChecklistToneDetected`
- `tooManyNegativeCommandsDetected`
- `duplicatedActionSemanticsDetected`
- `finisherOverNormalizedDetected`
- `localityGuidanceOralizationMissing`
- `gradeOralStyleMismatchDetected`
- `ageInappropriateToneDetected`

原因：

- 它们多是表达质感、节奏、自然度、机械感问题。
- 重型 repair 容易引入主题漂移、受众切换、事实扩写。
- 对短稿来说，重写成本高于收益。

处理结论：

- 首选 `light_repair`。
- 如果首稿可用且没有硬性合同缺口，允许 `restricted_partial_repair`。
- 不允许因为这些问题把完整 payload 送入重型 repair。

### 4.2 不应走重型 repair 的软限制类

以下 issue type 不应触发重型 repair：

- `channel_soft_overlimit`
- `parent_group_tone_weak`
- `grade_expression_weak`
- `opening_missing`
- `scenario_background_missing`
- `action_points_underdeveloped`
- `safety_closure_missing`
- `title_format_invalid`
- `titleBraceLostAfterFinisher`

其中部分当前已是非阻断项，口径应保持：

- 可记录
- 可进入审计
- 可进入轻量修补
- 不进入重型 repair

### 4.3 可进入重型 repair 的实质缺口类

以下 issue type 才有资格进入重型 repair：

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

但仍需满足：

- 有对应 Pack 编译合同。
- 当前缺口在 `allowedPointIds / allowedActionDomains` 内。
- repair 输入体量未超过上限。
- 不属于材料不足的 shared contract 缺口。

### 4.4 不可 repair 的红线类

以下 issue type 不应进入模型 repair，应显式失败或阻断：

- `prohibited_claim`
- `time_fact_overreach`
- `dismissal_forbidden_pattern_detected`
- `lightweight_prompt_uncompiled_fact_or_topic_detected`
- 严重受众切换且无可安全局部保留的情况

## 5. 哪些场景应直接走 restricted_partial_repair

以下场景应直接走 `restricted_partial_repair`，前提是首稿可用：

### 5.1 材料不足但首稿可用

- shared repair contract 缺失。
- 当前缺口没有 Pack 编译材料。
- `repairMaterialStatus.status = restricted_partial_repair`。

现有依据：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:209`
  - 已能根据 shared 合同缺失构造 `repairMaterialStatus`。
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:512`
  - 已能在 repair 材料不足时跳过 provider 并返回受限结果。

裁决：这条机制应扩展为通用 repair budget gate，而不是只服务 shared 合同缺失。

### 5.2 低价值表达问题

当 issue 集合只包含以下类别时，直接受限返回或轻量修补：

- 机械搬运
- 规则压缩句
- 模板壳
- 口头节奏弱
- 过度规整
- 软超字数
- 标题轻格式问题

特别说明：

> `mechanicalCanonicalCopyDetected` 不是内容不可交付的硬缺口，不值得走重型 repair。它最多触发轻量表达改写；如果预算不足，应保留首稿并记录受限修补。

### 5.3 大 prompt repair

当 repair payload 需要携带完整：

- `context_brief`
- `pack_authoring_prompt`
- `expression_preferences`
- `render_payload`
- `dynamic_checked_facts`

且不是硬性合同缺口时，应直接 `restricted_partial_repair`。

正式规则：

> 大 prompt 只能服务硬性缺口，不服务表达质感问题。

### 5.4 provider 超时或失败后仍有可用首稿

如果 repair provider 出现：

- timeout
- provider_failure
- provider_protocol_error
- provider_quota_blocked
- external_dependency_failed

且首稿可用，应返回 `restricted_partial_repair`，不得继续多轮重试。

当前依据：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/orchestrator.js:315`
  - 已有 provider failure 分类。
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/orchestrator.js:1524`
  - 已有 provider failure limit，但仍偏“尝试后停止”，缺少前置预算分流。

裁决：重试不是默认权利，必须由 issue type 和预算共同批准。

## 6. parent_group repair 是否需要更轻 prompt 合同

结论：**需要。**

`parent_group` 不应和 `student_oral` 共用同等重量的 repair prompt。

原因：

- `parent_group` 的主要缺口通常是受众承接、家校配合、标题或段落结构，不需要完整业务上下文。
- 当前 heavy repair payload 体量过大，容易造成超时、空稿或过度重写。
- `parent_group` repair 一旦吃完整 prompt，容易把局部修补扩大成整稿改写。

### 6.1 parent_group 轻 repair 合同应包含

只允许包含：

- `submitted_draft`
- `repairTargetIssues`
- `lockedAudienceMode = parent_group`
- `lockedTheme`
- `lockedPackKind`
- `allowedPointIds`
- `allowedActionDomains`
- `audienceBoundaryGuardrail`
- `repairPatchPolicy`
- `themeScopedSharedRepairContracts` 中被请求的最小片段
- `outputContract` 的必要格式字段

### 6.2 parent_group 轻 repair 合同不得包含

不得包含：

- 完整 `pack_authoring_prompt`
- 完整 `render_payload`
- 原始模板
- 原始 positive examples
- 原始 fallback instructions
- 非当前 issue 相关的动态事实
- 非当前主题 action points 全量表

### 6.3 parent_group repair 的默认行为

- 标题问题：本地或轻量修补。
- 家长口吻轻弱：非阻断或轻量修补。
- 仅缺承接句：必须有 Pack shared 合同；无合同则 `restricted_partial_repair`。
- 受众错配严重：若可局部删除或替换，轻量修补；否则显式失败或受限返回。
- 不允许为 parent_group 自动放大成整稿重写。

## 7. 最小实施建议

给 Ampere 的最小改动层：

1. `modules/tr/orchestrator.js`
   - 增加 repair gate：按 issue type、首稿可用性、payload 体量、audienceMode 决定 `heavy_repair / light_repair / restricted_partial_repair`。
   - 在进入 `executeTrustedRuntimeNode("tr.repair")` 前完成分流。

2. `modules/tr/llm-node-router.js`
   - 支持 `light_repair` 的小 prompt 模式。
   - 对大 prompt repair 增加输入体量上限和审计字段。

3. `modules/tr/repair-instruction-builder.js`
   - 给 repairInstruction 增加预算建议字段：
     - `recommendedRepairMode`
     - `repairBudgetClass`
     - `heavyRepairAllowed`
     - `restrictedPartialAllowed`
     - `lightRepairAllowed`

先不要动：

- 业务句子
- Pack 主题表达
- draft-check 规则本身
- 模型供应商配置
- 关闭 repair

## 8. 通过标准

- `mechanicalCanonicalCopyDetected` 不再触发重型 repair。
- `parent_group` 默认走轻 repair 合同或受限返回，不默认走完整大 prompt repair。
- 首稿可用且只剩低价值表达问题时，返回 `restricted_partial_repair` 或轻量修补。
- 4.5 秒只用于短稿轻量修补，不再作为大 prompt repair 的默认预算。
- 所有受限返回都必须带 failure class、issue type、预算分流原因和是否保留首稿。
