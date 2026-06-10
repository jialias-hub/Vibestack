# TADOS Project Governance Review Action Contract 复核动作合同 v1

更新时间：2026-04-26  
任务编号：`task_007 / Codex`  
汇报对象：`pidan`

## 一、开工前先回答 4 个问题

1. 这次输出是在补知识视图、补建包期能力，还是补运行期能力？  
   这次是在补治理 Pack 的建包期复核动作合同，不是运行期能力。

2. 这条结论的主要证据来自现役基线、裁决、复验，还是历史归档？  
   动作合同消费 `task_006` 的工作台结果，间接沿用 `task_005` 的现役基线、现役裁决和现役复验证据。

3. 这个改动是在验证 DKB / PDE / DPF，还是已经越界进入 TR 业务判断？  
   当前只验证 `DKB -> PDE -> DPF` 的治理审查链，不进入 `PMA / TR`，不写运行期 prompt。

4. 这个产出能否直接支撑架构判断、任务分发或验收结论？  
   可以。它把审查结论转成 Pidan 可执行的下一步动作：人工复核、补证据、边界澄清或退回修正。

## 二、本次新增能力

本轮新增 `governance review action contract`。

它消费 `task_006` 的工作台对象：

- `overview`
- `reviewRows`
- `issueFilters`
- `sourceRefs`

并产出：

- `actionRules`
- `rowActionDecisions`
- `actionQueues`
- `actionFilters`
- `aggregateDecision`
- `pidanDecisionChecklist`
- `recommendedNextActions`

## 三、动作规则

动作规则固定为三类：

| auditStatus | 动作 | 说明 |
| --- | --- | --- |
| `pass` | `enter_human_review` | 进入 Pidan 人工复核，复核后可转正式任务分发 |
| `warn` | `request_clarification` | 退回补高优先级证据或澄清任务边界，补齐后重新自测 |
| `fail` | `return_for_correction` | 退回修正，不能进入人工复核或正式任务分发 |

## 四、队列

当前动作合同会生成 4 个队列：

- `humanReviewQueue`
- `evidencePatchQueue`
- `boundaryClarificationQueue`
- `blockedDispatchQueue`

默认真实样本当前全部通过，所以默认结果是：

- `humanReviewQueue = 4`
- `blockedDispatchQueue = 0`

测试里额外构造了 `warn / fail` 样本，确认补证据、退回修正和阻断分发路径都可用。

## 五、API

新增建包期 API：

```text
POST /api/v0/dkb/governance-review-action-contract
```

返回最小复核动作合同：

- `overview`
- `actionRules`
- `rowActionDecisions`
- `actionQueues`
- `actionFilters`
- `aggregateDecision`
- `pidanDecisionChecklist`
- `recommendedNextActions`
- `sourceRefs`

API 不返回 `reviewRows`，避免重复返回工作台视图。

## 六、边界

本轮没有做：

- `modules/pma/*` 修改
- `modules/tr/*` 修改
- School Pack 合同接线
- 运行期 prompt 写入
- 前端 UI

一句话：

`task_006` 让 Pidan 能看到审查结果，  
`task_007` 让 Pidan 能把审查结果转成明确动作。

## 七、测试

定向测试：

```bash
node --test test/task-007-kepler-governance-review-action-contract.test.js
```

覆盖结果：

- 默认全通过样本进入 Pidan 人工复核队列
- `warn / fail` 样本分别进入澄清与退回队列
- 动作合同包含 Pidan 决策清单与动作筛选维度
- 建包期 API 返回最小复核动作合同

当前结果：`4/4` 通过。

## 八、下一步建议

下一步可以做 `task_008`：把 `review action contract` 接到一个最小可读 API 视图或前端工作台，但仍然要坚持轻量化：

- 不返回正文全文
- 不加载运行期对象
- 不把治理工作台做成流水账
- 只展示“结论、证据、问题、下一步动作”
