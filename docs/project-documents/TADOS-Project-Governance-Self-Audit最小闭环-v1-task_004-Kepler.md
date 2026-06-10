# TADOS Project Governance Self Audit 最小闭环 v1

更新时间：2026-04-26  
任务编号：`task_004 / Kepler`  
汇报对象：`pidan`

## 一、开工前先回答 4 个问题

1. 这次输出是在补知识视图、补建包期能力，还是补运行期能力？  
   这次是在补治理 Pack 的建包期自测能力，让 TAD OS 可以用自己的治理合同审查内部 agent 输出。

2. 这条结论的主要证据来自现役基线、裁决、复验，还是历史归档？  
   自测优先检查现役基线、现役裁决和现役复验证据；历史归档只作为低权重追溯。

3. 这个改动是在验证 DKB / PDE / DPF，还是已经越界进入 TR 业务判断？  
   当前只验证 `DKB -> PDE -> DPF` 的建包期治理链，不进入 `PMA / TR`，也不写运行期 prompt。

4. 这个产出能否直接支撑架构判断、任务分发或验收结论？  
   可以。它可以审查架构判断、任务分发和验收结论是否有证据、是否符合合同、是否越过边界。

## 二、本次新增能力

本轮新增 `governance self audit` 最小自测入口。

它接收一段内部治理输出，例如：

- Adrian 的架构汇报
- Verdo 的裁决结论
- Ampere 的任务单
- Tracewatch 的验收结论

然后基于 `task_003` 的 `governance compile contract` 做可信度审查。

## 三、输入对象

核心输入是 `artifact`：

- `targetId`：被审查对象编号
- `title`：被审查对象标题
- `outputType`：`architecture_judgment`、`task_dispatch` 或 `acceptance_conclusion`
- `content`：被审查正文
- `evidenceRefs`：结构化证据引用

如果没有显式传 `outputType`，系统会根据标题和正文做最小类型推断。

## 四、审查项

当前自测会检查 5 类问题：

- 是否找到对应治理合同
- 是否有结构化证据引用
- 证据层级是否符合当前输出类型的优先级
- 是否保持建包期边界
- 是否混用治理总线和 School 交付线

这些检查的目标不是替代人工判断，而是先把明显不可信、无证据、边界不清的输出拦出来。

## 五、输出对象

自测输出包含：

- `auditTarget`
- `selectedContract`
- `inputEvidenceRefs`
- `auditChecks`
- `issues`
- `conclusion`
- `selfTestDiagnostics`
- `compileContractRef`

其中 `conclusion.auditStatus` 有 3 种：

- `pass`：证据和边界都通过，可进入人工复核
- `warn`：有部分依据，但需要补证据或澄清边界
- `fail`：证据不足或边界错误，不能作为可信治理结论

## 六、API

新增建包期 API：

`POST /api/v0/dkb/governance-self-audit`

这个接口只返回治理自测结果，不触发运行期生成，不进入 `TR`。

## 七、边界

本轮没有做：

- `modules/pma/*` 修改
- `modules/tr/*` 修改
- School 业务规则补写
- 运行期 prompt 写入
- 正式运行期 Pack 接管

一句话：

`task_001` 证明治理资料可以进入 DKB，  
`task_002` 证明治理知识可以变成规则候选，  
`task_003` 证明规则候选可以变成可审核合同，  
`task_004` 证明 TAD OS 可以用这些合同反向审查自己的 agent 输出。

## 八、测试

定向测试：

`node --test test/task-004-kepler-governance-self-audit.test.js`

覆盖结果：

- 带现役证据的架构判断可以通过自测
- 缺证据的任务分发会被判为不可直接采用
- 建包期 API 能返回验收结论自测结果

## 九、下一步建议

`task_005` 建议开始接真实治理样本：

- 用自测入口审查 Adrian 的运行期重构汇报
- 用自测入口审查 Verdo 的 School Pack 规则裁决
- 用自测入口审查 Ampere 的任务单边界
- 用自测入口审查 Tracewatch 的复验结论

这样可以同时验证治理 Pack 的可信度，也能反向暴露 DKB 证据整理、合同表达和审查规则的缺口。
