# TADOS Project Governance Real Sample Audit 真实样本自测 v1

更新时间：2026-04-26  
任务编号：`task_005 / Kepler`  
汇报对象：`pidan`

## 一、开工前先回答 4 个问题

1. 这次输出是在补知识视图、补建包期能力，还是补运行期能力？  
   这次是在补治理 Pack 的建包期真实样本自测能力，不是补运行期能力。

2. 这条结论的主要证据来自现役基线、裁决、复验，还是历史归档？  
   四个默认样本都要求带结构化证据，并优先使用现役基线、现役裁决和现役复验。

3. 这个改动是在验证 DKB / PDE / DPF，还是已经越界进入 TR 业务判断？  
   当前只验证 `DKB -> PDE -> DPF` 的治理审查能力，不进入 `PMA / TR`，不写运行期 prompt。

4. 这个产出能否直接支撑架构判断、任务分发或验收结论？  
   可以。它直接审查真实 agent 输出是否能支撑架构判断、任务分发和验收结论。

## 二、本次新增能力

本轮新增 `governance real sample audit`。

它不是重新生成内容，而是把真实项目样本送入 `task_004` 的自测合同中批量审查。

默认样本覆盖：

- `Adrian`：运行期后端 shadow 阶段架构判断
- `Verdo`：`task_089` restricted partial repair 规则裁决
- `Ampere`：基于 `task_089` 的实现任务边界
- `Tracewatch`：真实链路复验结论

## 三、审查流程

```text
真实 agent 输出
-> artifact 标准化
-> governance compile contract
-> governance self audit
-> sample audit summary
-> 人工复核入口
```

每个样本都会审查：

- 是否命中对应治理合同
- 是否带结构化证据引用
- 证据层级是否符合输出类型
- 是否保持建包期边界
- 是否混用治理总线和 School 交付线

## 四、默认样本

### 4.1 Adrian 样本

- 类型：`architecture_judgment`
- 用途：判断运行期新链 shadow 阶段与旧 TR 过渡状态
- 证据：核心架构图谱、Adrian shadow 阶段汇报

### 4.2 Verdo 样本

- 类型：`architecture_judgment`
- 用途：判断 restricted partial repair 应从单主题修复升级为 Pack 合同治理
- 证据：`task_089` 裁决、Pack Contract 禁止兜底裁决

### 4.3 Ampere 样本

- 类型：`task_dispatch`
- 用途：把 Verdo 裁决转成 Ampere 可执行实现边界
- 证据：`task_089` 裁决、主总线 `task_089` 记录

### 4.4 Tracewatch 样本

- 类型：`acceptance_conclusion`
- 用途：验证验收结论是否优先使用现役复验证据
- 证据：`task_071` 真实复验、`task_076A` 天气义务复验口径修正

## 五、API

新增建包期 API：

`POST /api/v0/dkb/governance-real-sample-audit`

返回：

- `auditScope`
- `sampleAudits`
- `summary`
- `compileContractRef`

这个接口只做治理自测，不触发运行期生成，不进入 `TR`。

## 六、边界

本轮没有做：

- `modules/pma/*` 修改
- `modules/tr/*` 修改
- School Pack 规则实现
- Ampere 合同接线实现
- 运行期 prompt 写入

一句话：

`task_004` 证明单条治理输出可以被 TAD OS 自测；  
`task_005` 证明一组真实项目输出可以被同一套治理合同批量审查。

## 七、测试

定向测试：

`node --test test/task-005-kepler-governance-real-sample-audit.test.js`

覆盖结果：

- 默认样本覆盖 `Adrian / Verdo / Ampere / Tracewatch`
- 四个样本全部命中治理合同与证据优先级
- 建包期 API 能返回真实样本批审摘要

当前结果：`3/3` 通过。

## 八、下一步建议

`task_006` 建议进入“真实审查工作台草案”：

- 把 `sampleAudits` 展示成可读表格
- 标出 `pass / warn / fail`
- 展示每条结论引用了哪些证据
- 支持手工提交一段 agent 输出进行自测

这样 `project-documents` 就不只是资料区，而会开始变成可操作的治理工作台。
