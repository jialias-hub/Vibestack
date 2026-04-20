# School Safety TR 提速重构后真实方舟复验 v1

## 1. 本轮目标

- 在带真实 `SCHOOL_SAFETY_LLM_*` 配置的环境里复跑 `task_269` 的 5 组样本。
- 验证 `task_273` 后：
  - `first_draft` 是否非空
  - `repair` 是否仍超时
  - `retry_compact` 是否实际触发
  - 非空正文后进入 `draft-check` 的真实问题是什么

## 2. 真实执行环境

- 真实 LLM：是
- 真实联网 / 动态事实核验：是
- provider：`openai-compatible`
- model：`ep-20260415000632-9vwdr`
- API URL：已配置
- API Key：仅通过环境变量注入，文档与结果中保持脱敏

## 3. 样本范围

- `T269_A_3_200_1m`
- `T269_B_5_500_5m`
- `T269_C_7_1000_30m`
- `T269_D_4_200_expand_4themes`
- `T269_E_6_500_expand_6themes`

## 4. 结果总览

- `first_draft` 不再统一为空：5 组中有 2 组拿到非空正文。
- `retry_compact` 已实际触发：5 组样本的 `first_draft` 与 `repair` 都显示 `retryUsed = true`。
- `retry_compact` 已真实恢复部分样本：
  - `T269_A_3_200_1m`
  - `T269_D_4_200_expand_4themes`
- 最终分桶仍为：`{"暂不可交付":5}`

## 5. 指标表

| 样本 | firstDraft.httpStatus | firstDraft.elapsedMs | firstDraft.nonEmptyContent | firstDraft.retryUsed | firstDraft.recoveredByRetry | firstDraft.promptPayloadLength | firstDraft.requestBodyLength | repair.httpStatus | repair.elapsedMs | repair.nonEmptyContent | repair.retryUsed | repair.recoveredByRetry | 是否进入 draft-check | 最终分桶 |
| --- | ---: | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- | --- | --- | --- |
| `T269_A_3_200_1m` | `200` | `15583` | `true` | `true` | `true` | `4014` | `5914` | `null` | `15003` | `null` | `true` | `false` | 是 | `暂不可交付` |
| `T269_B_5_500_5m` | `null` | `15002` | `null` | `true` | `false` | `6179` | `8515` | `null` | `15002` | `null` | `true` | `false` | 是 | `暂不可交付` |
| `T269_C_7_1000_30m` | `null` | `15002` | `null` | `true` | `false` | `6067` | `8483` | `null` | `15001` | `null` | `true` | `false` | 是 | `暂不可交付` |
| `T269_D_4_200_expand_4themes` | `200` | `15023` | `true` | `true` | `true` | `4017` | `5917` | `200` | `13598` | `true` | `true` | `true` | 是 | `暂不可交付` |
| `T269_E_6_500_expand_6themes` | `null` | `15001` | `null` | `true` | `false` | `6287` | `8635` | `null` | `15001` | `null` | `true` | `false` | 是 | `暂不可交付` |

## 6. 逐样本结论

### T269_A_3_200_1m
- packKind：`dismissal_1m`
- `first_draft`：`ok`，耗时 `15583ms`，非空正文 `true`
- `repair`：`timeout`，耗时 `15003ms`，非空正文 `null`
- `draft-check`：`fail`
- 主要问题：`missing_required_point`、`immutable_segment_changed`、`age_behavior_boundary_missing`、`help_channel_missing`、`audience_language_too_abstract`、`theme_ladder_missing`
- 最终分桶：`暂不可交付`

### T269_B_5_500_5m
- packKind：`weekly_5m`
- `first_draft`：`timeout`，耗时 `15002ms`，非空正文 `null`
- `repair`：`timeout`，耗时 `15002ms`，非空正文 `null`
- `draft-check`：`fail`
- 主要问题：`missing_required_point`、`immutable_segment_changed`、`pack_structure_missing`、`age_behavior_boundary_missing`、`help_channel_missing`、`audience_language_too_abstract`、`home_school_coordination_missing`、`theme_ladder_missing`
- 最终分桶：`暂不可交付`

### T269_C_7_1000_30m
- packKind：`holiday_30m`
- `first_draft`：`timeout`，耗时 `15002ms`，非空正文 `null`
- `repair`：`timeout`，耗时 `15001ms`，非空正文 `null`
- `draft-check`：`fail`
- 主要问题：`missing_required_point`、`fact_drift`、`immutable_segment_changed`、`pack_structure_missing`
- 最终分桶：`暂不可交付`

### T269_D_4_200_expand_4themes
- packKind：`dismissal_1m`
- `first_draft`：`ok`，耗时 `15023ms`，非空正文 `true`
- `repair`：`ok`，耗时 `13598ms`，非空正文 `true`
- `draft-check`：`fail`
- 主要问题：`age_behavior_boundary_missing`
- 最终分桶：`暂不可交付`

### T269_E_6_500_expand_6themes
- packKind：`weekly_5m`
- `first_draft`：`timeout`，耗时 `15001ms`，非空正文 `null`
- `repair`：`timeout`，耗时 `15001ms`，非空正文 `null`
- `draft-check`：`fail`
- 主要问题：`missing_required_point`、`immutable_segment_changed`、`pack_structure_missing`、`age_behavior_boundary_missing`、`help_channel_missing`、`audience_language_too_abstract`、`home_school_coordination_missing`、`theme_ladder_missing`
- 最终分桶：`暂不可交付`


## 7. 真实问题判断

### 7.1 现在主要问题是什么

- 当前主要问题仍是 `TR timeout`。
- 理由：
  - 5 组里有 3 组 `first_draft` 仍直接超时。
  - 这 3 组分别是 `weekly_5m`、`holiday_30m` 和扩 6 主题的 `weekly_5m`。
  - 同时这 3 组的 `repair` 也继续超时，说明中长样本仍主要受执行时长限制。

### 7.2 draft-check 内容质量是否已成为主问题

- 对整体 5 组样本来说，还不能这样下结论。
- 但对 `dismissal_1m` 相关短样本来说，内容质量问题已经真实出现：
  - `T269_A_3_200_1m` 已进入 `draft-check`，失败点主要是 `missing_required_point`、`age_behavior_boundary_missing`、`help_channel_missing` 等。
  - `T269_D_4_200_expand_4themes` 的 `first_draft` 和 `repair` 都恢复成功，最终只剩 `age_behavior_boundary_missing`。

### 7.3 repair 阶段是否仍然过重

- 是，但不是唯一主问题。
- 理由：
  - `T269_A` 的 `repair` 仍超时，说明 repair 负载还偏重。
  - 但 `T269_D` 的 `repair` 已经成功恢复，说明 repair 并非全量必挂。

## 8. 正式结论

- 当前主要问题仍是 `TR timeout`；其中 `dismissal_1m` 已开始进入 `draft-check` 内容质量阶段，`repair` 对短样本已有恢复，但 `weekly_5m / holiday_30m` 仍主要受 timeout 影响。

## 9. 本轮产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-274-tr-ark-speed-rerun-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-274-tr-ark-speed-rerun-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-TR提速重构后真实方舟复验-v1-task_274-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/.school-safety-agent-bus.json`

