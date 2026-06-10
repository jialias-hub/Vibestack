# TADOS Project Governance Live Review Workbench 实时工作台 v1

更新时间：2026-04-26  
任务编号：`task_008 / Codex`  
汇报对象：`pidan`

## 一、开工前先回答 4 个问题

1. 这次输出是在补知识视图、补建包期能力，还是补运行期能力？  
   这次是在补治理 Pack 的建包期实时工作台能力，不是运行期能力。

2. 这条结论的主要证据来自现役基线、裁决、复验，还是历史归档？  
   实时工作台消费 `task_007` 的复核动作合同，证据仍来自 `task_005 / task_006 / task_007` 已建立的现役基线、现役裁决和现役复验链。

3. 这个改动是在验证 DKB / PDE / DPF，还是已经越界进入 TR 业务判断？  
   当前只服务 `DKB -> PDE -> DPF` 的治理审查，不进入 `PMA / TR`，不写运行期 prompt。

4. 这个产出能否直接支撑架构判断、任务分发或验收结论？  
   可以。它让 Pidan 能实时看到治理输出审查结果、证据状态、动作队列和下一步处理建议。

## 二、工作台到底是干什么的

这个工作台第一阶段是内部工作台，用来做“让 TAD OS 审 TAD OS”。

它不是普通任务列表，也不是流水账看板。它的核心任务是：

- 审查 agent 输出是否有证据
- 审查结论是否符合治理合同
- 审查是否越过 `DKB / PDE / DPF` 边界
- 判断这条输出下一步该进入人工复核、补证据、澄清边界，还是退回修正

当前默认审查对象包括：

- Adrian 的架构汇报
- Verdo 的规则裁决
- Ampere 的任务边界
- Tracewatch 的复验结论

## 三、对内还是对外

当前是对内。

它先服务 TAD OS 团队自己，帮助我们提高内部 agent 输出可信度，并反向验证 DKB、PDE、DPF、Pack 合同和工作台能力。

但它可以产品化。

对客户包装时，它可以成为：

> 客户 Pack 的可信输出审查台。

客户可以用它审查：

- AI 生成的业务建议是否有证据
- 是否符合客户自己的 Pack 合同
- 是否触犯禁用边界
- 是否能进入人工审批
- 是否需要补材料或退回修正

但对外产品化前必须补：

- 账号体系
- workspace / tenant 隔离
- Pack 隔离
- 证据权限
- 审计日志
- 客户自定义 action contract
- 数据脱敏与导出控制

所以结论是：

> 当前是内部治理工作台；产品形态上，它是未来客户侧可信 AI 输出审查工作台的原型。

## 四、实时更新方案

本轮新增的是轻量实时方案：

```text
review action contract
-> live snapshot
-> SSE event stream
-> browser auto update
-> polling fallback
```

优先使用事件流：

```text
GET /api/v0/dkb/governance-live-review-workbench/events
```

如果浏览器或部署环境不支持事件流，则退回轮询：

```text
POST /api/v0/dkb/governance-live-review-workbench
```

页面入口：

```text
GET /governance-workbench
```

## 五、为什么不是人工刷新

本轮新增的页面会自动订阅事件流。

当后端快照的 `revision` 变化时，前端自动刷新：

- `overview`
- `aggregateDecision`
- `actionQueues`
- `rows`
- `recommendedNextActions`

如果 `revision` 没有变化，后端只发送 heartbeat，避免反复传大对象。

## 六、为什么是轻量快照

实时工作台不返回：

- `detailedAudits`
- DKB 原始证据全文
- 原始文档正文
- 运行期对象

只返回：

- `overview`
- `aggregateDecision`
- `actionQueues`
- `rows`
- `recommendedNextActions`
- `sourceRefs`

这样后续高并发时可以继续优化成缓存、版本号和增量更新。

## 七、边界

本轮没有做：

- `modules/pma/*` 修改
- `modules/tr/*` 修改
- School Pack 合同接线
- 客户账号体系
- 多租户权限

一句话：

`task_007` 让审查结果变成动作，  
`task_008` 让这些动作在工作台里自动更新。

## 八、测试

定向测试：

```bash
node --test test/task-008-governance-live-review-workbench.test.js
```

覆盖结果：

- live snapshot 是轻量快照
- snapshot revision 在数据不变时保持稳定
- API 返回事件流路径和轮询路径
- 页面使用 `EventSource` 自动更新，并提供轮询兜底

当前结果：`3/3` 通过。

## 九、下一步建议

下一步可以进入两个方向之一：

1. 内部继续增强：把真实 agent 输出自动进入样本池，而不是只用默认样本。
2. 产品化准备：设计账号、workspace、Pack 权限和客户证据隔离模型。

我建议先做第 1 项，因为它能继续验证我们自己的核心链路。
