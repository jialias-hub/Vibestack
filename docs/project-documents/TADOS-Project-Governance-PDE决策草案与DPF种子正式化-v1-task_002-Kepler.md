# TADOS Project Governance PDE 决策草案与 DPF 种子正式化 v1

更新时间：2026-04-25  
任务编号：`task_002 / Kepler`  
汇报对象：`pidan`

## 一、开工前先回答 4 个问题

1. 这次输出是在补知识视图、补建包期能力，还是补运行期能力？  
   这次是在把现有治理知识视图继续推进成 `PDE` 决策草案与 `DPF` 种子，仍然只属于建包期能力。

2. 这条结论的主要证据来自现役基线、裁决、复验，还是历史归档？  
   主证据仍然优先来自现役基线、现役裁决、现役复验；历史归档只作低权重追溯。

3. 这个改动是在验证 DKB / PDE / DPF，还是已经越界进入 TR 业务判断？  
   当前是在验证 `PDE / DPF` 的建包期正式化，不进入 `TR` 业务判断。

4. 这个产出能否直接支撑架构判断、任务分发或验收结论？  
   可以。现在不仅能支撑，还能把这三类输出提炼为可编译的规则候选。

## 二、本次新增产物

在 `task_001` 的基础上，本轮继续新增：

- 治理 Pack 的 `rule_candidate_view`
- `decision_rubric`
- `compiled_governance_pack_seed`
- 更正式的 `DPF` 输入草案

## 三、rule_candidate_view 如何从治理知识里提炼

当前提炼链是：

1. 先从治理知识视图取 4 类输入：
   - `architecture_baseline_view`
   - `task_decision_view`
   - `validation_evidence_view`
   - `governance_buildtime_view`
2. 再结合 4 组治理检索：
   - `architecture`
   - `decision`
   - `validation`
   - `buildtime`
3. 最后把证据按用途提炼成 3 类规则候选：
   - `architecture_judgment`
   - `task_dispatch`
   - `acceptance_conclusion`

每条候选规则都保留：

- 证据来源
- 来源 registry 引用
- 提炼来源视图
- 适用输出类型
- 结论等级和冲突处理原则

## 四、decision rubric

### 1. 证据优先级

基础权重：

- `tier_1_foundation`：定义主链硬边界
- `tier_2_decision`：定义现役裁决和执行口径
- `tier_2_validation`：定义真实复验与验收证据
- `tier_3_history`：只作追溯
- `tier_4_temp`：不进正式判断

分场景优先级：

- 架构判断：`foundation > decision > validation > history`
- 任务分发：`decision > foundation > validation > history`
- 验收结论：`validation > decision > foundation > history`

### 2. 历史降权规则

历史归档不能：

- 覆盖现役基线
- 替代当前裁决
- 单独形成当前验收结论

历史归档只能：

- 补背景
- 做追溯
- 做复盘

### 3. 结论等级

当前最小等级：

- `confirmed`
- `strongly_supported`
- `provisionally_supported`
- `historical_reference_only`
- `insufficient_evidence`

### 4. 冲突处理原则

- 现役优先于归档
- 基线定义硬边界
- 裁决细化执行口径
- 复验确认当前效果
- 冲突无法化解时只能上提，不得硬写空结论

## 五、DPF 输入草案

本轮给出的 `compiled_governance_pack_seed` 仍不是运行期 Pack，而是更正式的 `DPF` 输入草案。

它包含：

- `decisionRubric`
- `compiledRuleCandidates`
- `dpfInputSeed.ruleInventory`
- `packCompileStrategyDraft`

这意味着 `task_002` 已经证明：

治理知识视图不只是能展示，也能进一步变成可编译的规则候选和 Pack 草案。

## 六、边界

本轮仍然没有做：

- `modules/pma/*`
- `modules/tr/*`
- 运行期 prompt
- `packs/*` 正式运行期实现
- 完整运行期治理 Pack

一句话：

`task_001` 证明知识视图成立，  
`task_002` 证明知识视图已经可以推进成 PDE 决策草案和 DPF 种子。
