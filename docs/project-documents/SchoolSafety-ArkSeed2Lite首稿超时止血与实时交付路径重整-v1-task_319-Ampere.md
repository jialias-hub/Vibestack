# task_319 / Ampere：Ark Seed2 Lite 首稿超时止血与实时交付路径重整 v1

## 1. 本轮目标

先把 `Ark Seed2 Lite` 在 `tr.first_draft` 的全面超时问题压下来，让实时链路恢复可用。

本轮只处理：

- `TR first_draft` 的受众锁定
- `TR first_draft` 的分位形阶段预算
- 超时后的首稿止血预算

本轮不处理：

- `PMA / DPF / 前端入参 / TAD OS`
- 新 scene bundle 候选链
- 旧属地包执行权恢复
- 业务规则改写
- provider 路由改写
- `tr.repair` 主逻辑改写

## 2. 问题归因

### 2.1 轻量任务书已经真实生效

`task_318` 已确认：

- `firstDraftInvoked = 6/6`
- `firstDraftLightweightTaskBrief = 6/6`

说明当前问题不是任务书没接上。

### 2.2 当前主阻断是首稿预算与模型不匹配

真实结果显示：

- `dismissal_1m` 统一卡在 `7000ms`
- `weekly_5m` 首阶段统一卡在 `4500ms`
- `holiday_30m` 首阶段统一卡在 `5000ms`

这说明旧的短阶段预算对当前 `Ark Chat Seed2 Lite` 已不再适配。

### 2.3 audience 归并仍有结构化漂移风险

真实样本里出现了：

- 运行态 `student_action_parent_followup`
- 但 `promptStats.audienceMode` 最终落成 `student_oral`

根因是 `TR` 首稿受众归并仍以宽松关键词匹配为主，先匹配到 `student` 就会把混合 audience mode 判错。

## 3. 本轮实现

### 3.1 在 first_draft 前锁定受众来源

文件：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`

本轮把 first_draft audience 解析改成：

1. 先读结构化来源：
   - `scene_bundle.audienceMode`
   - `generation_plan.audienceMode`
   - `context_brief.audience.audienceMode`
   - `context_brief.voice.audienceMode`
   - `pack_expression_contract.audienceMode`
2. 再读文字来源：
   - `pack_expression_contract.targetAudience`
   - `context_brief.voice.audienceFacingLabel`
   - `context_brief.audience.audienceLabel`
   - `slots.audienceLabel`
3. 对结构化值做稳定归并：
   - `parent_group_sync -> parent_group`
   - `student_action_parent_followup -> parent_group`
   - `student_announcement -> student_oral`

并新增可观测字段：

- `promptStats.audienceSource`
- `stageSummaries[].audienceSource`
- `attempts[].audienceSource`

这样 TraceWatch 下一轮可以直接看到首稿最终吃到的 audience 以及它来自哪一层。

### 3.2 分位形重整 first_draft 阶段预算

文件：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`

本轮不再沿用旧的统一预算，而是按执行层级拆开：

#### dismissal_1m

- `compose_direct.timeoutMs`
  - `7000 -> 10000`

目标：

- 先优先恢复短时间内的非空首稿机会
- 保持 `single_pass + compose_direct`，不改变 1m 主路径形态

#### weekly_5m

- `outline_scaffold.timeoutMs`
  - `4500 -> 6800`
- `body_expand.timeoutMs`
  - `6500 -> 9000`
- `timeout_retry.timeoutMs`
  - 按 medium 止血预算单独计算，落到 `7560`

目标：

- 不再让 5m 继续以 `4500ms` 原地贴线超时
- 先恢复“可跑通的可审骨架或首稿”

#### holiday_30m

- `outline_scaffold.timeoutMs`
  - `5000 -> 7200`
- `section_expand.timeoutMs`
  - `7500 -> 10200`
- `timeout_retry.timeoutMs`
  - 按 long 止血预算单独计算，落到 `8364`

目标：

- 先恢复可跑通策略
- 不再沿用旧的 `5000/5625` 级别超紧预算

### 3.3 retry 不再机械沿用旧 0.75 缩放

旧逻辑的 retry 预算基本是：

- `timeout * 0.75`

这在 `Seed2 Lite` 当前实时场景下过于保守。

本轮改成：

- `short first_draft`：更靠近首稿预算，优先兜住 1m
- `medium first_draft`：以 5m 的扩写阶段为基准做止血预算
- `long first_draft`：以 30m 的扩写阶段为基准做止血预算

注意：

这仍然只是临时止血，并不是最终实时方案。

## 4. 当前止血口径

### 4.1 本轮已经恢复的内容

- `parent_group` 不再被 `student_action_parent_followup` 误归并成 `student_oral`
- `dismissal_1m` 首稿主路径仍是 `compose_direct`，但预算已放宽
- `weekly_5m / holiday_30m` 的首稿与 retry 预算已改成分位形止血策略
- 新 scene bundle 候选链仍关闭
- 主链职责未被污染

### 4.2 当前 timeout 放宽范围

- `dismissal_1m`
  - `7000 -> 10000`
- `weekly_5m`
  - `4500/6500 -> 6800/9000`
- `holiday_30m`
  - `5000/7500 -> 7200/10200`

## 5. 后续实时性能口径

本轮必须明确：

**这次允许适度放宽 timeout，只是为了先把链路救活，不是最终交付形态。**

后续仍然要继续推进：

### 5.1 dismissal_1m

目标仍是：

- 前端短时间内稳定拿到非空首稿
- 再推进到最终完稿

后续方向：

- 继续强化 `minimal_draft / plain_text fast path`
- 进一步压缩 1m 首稿任务
- 尽量把实际交付时延重新压回更低区间

### 5.2 weekly_5m

目标仍是：

- 先恢复可交付首稿
- 再把结构补齐、修补与最终交付时延压回前端可接受范围

后续方向：

- 继续压缩阶段任务
- 优先本地补齐确定性结构
- 减少对 LLM repair 的依赖

### 5.3 holiday_30m

当前口径可以先是：

- 可跑通
- 可产生可审正文或骨架

但长期目标依然是：

- 前端在短时间内拿到最终完稿

后续方向：

- 更强的分阶段生成
- 更明确的 scaffold 与扩写边界
- 更激进的阶段压缩或交付路径重设

## 6. 边界确认

本轮保持不变：

- `PMA / DPF / 前端入参 / TAD OS`
- 旧属地包运行时权威
- 新 scene bundle 候选链
- `TR` provider 路由
- Pack 业务规则

继续保持：

- `compiledSceneBundleCandidateLayers.requestTimeSelectionEnabled = false`
- `compiledSceneBundleCandidateLayers.candidateSelectionMode = disabled`

## 7. 验证

### 7.1 定向测试

```bash
node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-317-first-draft-task-brief.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-319-ark-first-draft-timeout-fast-fix.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-278-tr-realtime-compression.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-281-tr-timeout-tiered-degradation.test.js
```

结果：

- `18/18 pass`

### 7.2 覆盖点

新增测试覆盖：

- `parent_group` 不再被 `student_action_parent_followup` 误判
- `dismissal_1m` 仍走 `compose_direct`，但预算更宽
- `weekly_5m` 不再沿用旧 `4500/4875`
- `holiday_30m` 不再沿用旧 `5000/5625`
- scene bundle 候选链仍关闭

## 8. 产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-319-ark-first-draft-timeout-fast-fix.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-ArkSeed2Lite首稿超时止血与实时交付路径重整-v1-task_319-Ampere.md`
