# TR 提速重构后的真实方舟复验

## 结论

- 已在带真实 `SCHOOL_SAFETY_LLM_*` 配置的环境中复跑 `task_269` 的 5 组样本。
- 本轮已不再是统一 `empty_content`：`first_draft` 有 2 组拿到非空正文，且都由 `retry_compact` 恢复。
- 当前主要问题仍是 `TR timeout`，不是单一的 `draft-check` 内容质量，也不能只归因于 `repair` 过重。
- 细分来看：
  - `dismissal_1m` 已开始转入 `draft-check` 内容质量问题。
  - `weekly_5m / holiday_30m` 仍主要卡在超时。
  - `repair` 对短样本已有恢复，但对较长样本仍偏重。

## 环境

- 真实 LLM：是
- 真实联网 / 动态事实核验：是
- provider：`openai-compatible`
- model：`ep-20260415000632-9vwdr`

## 汇总

- 样本数：`5`
- `first_draft` 非空：`2/5`
- `first_draft` 由重试恢复：`2/5`
- `repair` 非空：`1/5`
- `repair` 由重试恢复：`1/5`
- `first_draft timeout`：`3/5`
- `repair timeout`：`4/5`
- 最终分桶：`{"暂不可交付":5}`

## 逐样本指标

| 样本 | packKind | firstDraft.httpStatus | firstDraft.elapsedMs | firstDraft.nonEmptyContent | firstDraft.retryUsed | firstDraft.recoveredByRetry | firstDraft.promptPayloadLength | firstDraft.requestBodyLength | repair.httpStatus | repair.elapsedMs | repair.nonEmptyContent | repair.retryUsed | repair.recoveredByRetry | 是否进入 draft-check | 最终分桶 |
| --- | --- | ---: | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- | --- | --- | --- |
| `T269_A_3_200_1m` | `dismissal_1m` | `200` | `15583` | `true` | `true` | `true` | `4014` | `5914` | `null` | `15003` | `null` | `true` | `false` | 是 | `暂不可交付` |
| `T269_B_5_500_5m` | `weekly_5m` | `null` | `15002` | `null` | `true` | `false` | `6179` | `8515` | `null` | `15002` | `null` | `true` | `false` | 是 | `暂不可交付` |
| `T269_C_7_1000_30m` | `holiday_30m` | `null` | `15002` | `null` | `true` | `false` | `6067` | `8483` | `null` | `15001` | `null` | `true` | `false` | 是 | `暂不可交付` |
| `T269_D_4_200_expand_4themes` | `dismissal_1m` | `200` | `15023` | `true` | `true` | `true` | `4017` | `5917` | `200` | `13598` | `true` | `true` | `true` | 是 | `暂不可交付` |
| `T269_E_6_500_expand_6themes` | `weekly_5m` | `null` | `15001` | `null` | `true` | `false` | `6287` | `8635` | `null` | `15001` | `null` | `true` | `false` | 是 | `暂不可交付` |

## 逐样本观察

### T269_A_3_200_1m
- 样本说明：3/200 -> dismissal_1m
- `firstDraft.failureClass`：`null`
- `repair.failureClass`：`timeout`
- `draftCheck.status`：`fail`
- `draftIssueTypes`：`missing_required_point`、`immutable_segment_changed`、`age_behavior_boundary_missing`、`help_channel_missing`、`audience_language_too_abstract`、`theme_ladder_missing`
- 最终分桶：`暂不可交付`

### T269_B_5_500_5m
- 样本说明：5/500 -> weekly_5m
- `firstDraft.failureClass`：`timeout`
- `repair.failureClass`：`timeout`
- `draftCheck.status`：`fail`
- `draftIssueTypes`：`missing_required_point`、`immutable_segment_changed`、`pack_structure_missing`、`age_behavior_boundary_missing`、`help_channel_missing`、`audience_language_too_abstract`、`home_school_coordination_missing`、`theme_ladder_missing`
- 最终分桶：`暂不可交付`

### T269_C_7_1000_30m
- 样本说明：7/1000 -> holiday_30m
- `firstDraft.failureClass`：`timeout`
- `repair.failureClass`：`timeout`
- `draftCheck.status`：`fail`
- `draftIssueTypes`：`missing_required_point`、`fact_drift`、`immutable_segment_changed`、`pack_structure_missing`
- 最终分桶：`暂不可交付`

### T269_D_4_200_expand_4themes
- 样本说明：4/200 -> dismissal_1m 扩到 4 主题 / 至少 300 字
- `firstDraft.failureClass`：`null`
- `repair.failureClass`：`null`
- `draftCheck.status`：`fail`
- `draftIssueTypes`：`age_behavior_boundary_missing`
- 最终分桶：`暂不可交付`

### T269_E_6_500_expand_6themes
- 样本说明：6/500 -> weekly_5m 扩到 6 主题 / 至少 600 字
- `firstDraft.failureClass`：`timeout`
- `repair.failureClass`：`timeout`
- `draftCheck.status`：`fail`
- `draftIssueTypes`：`missing_required_point`、`immutable_segment_changed`、`pack_structure_missing`、`age_behavior_boundary_missing`、`help_channel_missing`、`audience_language_too_abstract`、`home_school_coordination_missing`、`theme_ladder_missing`
- 最终分桶：`暂不可交付`


## 判断

- 当前主要问题：TR timeout 仍是当前主问题；dismissal_1m 已开始转入 draft-check 内容质量问题；repair 对短样本已有恢复，但 weekly_5m / holiday_30m 仍明显偏重。
- 明确判断：以整体样本分布看，当前主要问题仍是 TR timeout，不是单纯的 draft-check 内容质量，也不能只归因于 repair 过重。

