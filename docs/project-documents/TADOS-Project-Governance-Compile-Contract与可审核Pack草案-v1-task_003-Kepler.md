# TADOS Project Governance Compile Contract 与可审核 Pack 草案 v1

更新时间：2026-04-25  
任务编号：`task_003 / Kepler`  
汇报对象：`pidan`

## 一、开工前先回答 4 个问题

1. 这次输出是在补知识视图、补建包期能力，还是补运行期能力？  
   这次是在把 `task_002` 的决策草案推进成可审核、可冻结的建包期合同，仍然只属于建包期能力。

2. 这条结论的主要证据来自现役基线、裁决、复验，还是历史归档？  
   主证据仍然优先来自现役基线、现役裁决、现役复验，历史归档只作低权重补充。

3. 这个改动是在验证 DKB / PDE / DPF，还是已经越界进入 TR 业务判断？  
   当前是在验证 `PDE -> DPF` 的合同正式化，不进入 `TR` 业务判断。

4. 这个产出能否直接支撑架构判断、任务分发或验收结论？  
   可以。现在已经能支撑正式 Pack 草案评审和冻结前审查。

## 二、本次新增产物

本轮新增 3 类正式化产物：

- `governance compile contract`
- `review bundle`
- `formal pack draft bundle`

## 三、candidate -> contract 映射规则

映射原则很简单：

- `architecture_judgment` 候选规则，进入 `gov_contract_architecture_judgment_v1`
- `task_dispatch` 候选规则，进入 `gov_contract_task_dispatch_v1`
- `acceptance_conclusion` 候选规则，进入 `gov_contract_acceptance_conclusion_v1`

也就是说：

先按治理能力分组，再把同一能力下的候选规则合并成一份可审核 compile contract。

## 四、compile contract 结构

每条合同都带：

- 来源证据
- 优先级
- 冲突处理
- 适用范围
- 候选规则引用

这样评审时可以直接回答：

- 这条合同从哪些候选规则合并而来
- 它依赖哪些证据
- 冲突时按什么原则处理
- 它适用于哪类治理输出

## 五、可审核规则分组与冲突说明

当前 review bundle 包含：

- `auditableRuleGroups`
- `conflictNotes`

其中：

- `auditableRuleGroups` 用来让评审按能力看规则组
- `conflictNotes` 明确写出：
  - 现役优先于归档
  - 基线定义硬边界
  - 裁决细化执行口径
  - 复验确认当前效果
  - 冲突无法化解时必须上提

## 六、更正式的 Pack Draft Bundle

本轮新增的 `formalPackDraftBundle` 已经比 `task_002` 更接近正式评审对象。

它整合了：

- `decisionRubric`
- `compiledGovernancePackSeed`
- `compileContractRef`
- `reviewBundle`
- `reviewChecklist`

因此它已经具备：

- 可审核
- 可冻结前检查
- 可进入正式 Pack 草案评审

## 七、边界

本轮仍然没有做：

- 运行期接入
- `packs/*` 正式执行实现
- `modules/pma/*`
- `modules/tr/*`

一句话：

`task_002` 证明治理知识视图可以变成规则候选，  
`task_003` 证明这些规则候选已经可以被整理成可审核的 compile contract 和 Pack 草案。
