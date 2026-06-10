# TADOS Project Governance Agent Bus Sample Pool 自动样本池 v1

更新时间：2026-04-26  
任务编号：`task_009 / Codex`  
汇报对象：`pidan`

## 一、开工前先回答 4 个问题

1. 这次输出是在补知识视图、补建包期能力，还是补运行期能力？  
   这次是在补治理 Pack 的建包期自动样本池能力，不是运行期能力。

2. 这条结论的主要证据来自现役基线、裁决、复验，还是历史归档？  
   自动样本池优先消费现役主总线与治理总线里的已完成任务记录，并保留任务产物引用；历史内容只通过总线记录间接进入，不替代现役任务证据。

3. 这个改动是在验证 DKB / PDE / DPF，还是已经越界进入 TR 业务判断？  
   当前只验证 `DKB -> PDE -> DPF` 的治理审查链，不进入 `PMA / TR`，不写运行期 prompt。

4. 这个产出能否直接支撑架构判断、任务分发或验收结论？  
   可以。它让真实 agent 输出自动进入治理工作台，支撑 Pidan 查看架构判断、任务分发和验收结论的证据完整性与边界状态。

## 二、本轮目标

`task_008` 已经让治理工作台具备实时快照、事件流和轮询兜底，但样本仍主要来自固定默认样本。

本轮把样本来源升级为自动样本池：

```text
main bus / governance bus
-> done task records
-> agent output samples
-> real sample audit
-> review action contract
-> live workbench snapshot
```

这样工作台不再只是静态演示，而是能随着真实任务总线更新而自动反映新的 agent 输出。

## 三、核心产物

新增自动样本池：

```text
modules/dkb/governance/project-governance-sample-pool.js
```

它读取：

- `.tad-os-agent-bus.json`
- `.tad-os-governance-agent-bus.json`

并从 `status = done` 的任务中生成审查样本，每条样本包含：

- `sampleId`
- `role`
- `sourceKind`
- `expectedUse`
- `sourceMeta`
- `artifact.outputType`
- `artifact.content`
- `artifact.evidenceRefs`

## 四、样本选择策略

样本池当前采用轻量代表性选择：

- 优先覆盖 `Adrian / Verdo / Ampere / Tracewatch / Kepler / Codex`
- 同角色优先选择较新的任务
- 每条样本最多带 4 条证据引用
- 默认最多生成 12 条样本，可通过 `maxSamples` 调整

输出类型采用最小规则推断：

- `Tracewatch` 或标题包含复验、验收、测试：`acceptance_conclusion`
- `Verdo` 或标题包含裁决、规则、架构判断、边界判断：`architecture_judgment`
- `Ampere / Kepler / Codex` 或标题包含任务单、实施、接线、分发、工作台：`task_dispatch`

这不是最终治理排序器，只是让真实任务先稳定进入审查链。

## 五、API

新增轻量样本目录 API：

```text
POST /api/v0/dkb/governance-sample-pool
```

它返回样本目录，不返回完整正文，避免响应过重。

实时工作台默认样本来源也调整为：

```json
{
  "sampleSource": "agent_bus"
}
```

也就是说：

- 不传 `sampleSource` 时，实时工作台默认读取 agent bus 自动样本池
- 如果需要保留固定样本基线，可以显式传入默认样本来源

## 六、边界

本轮没有做：

- `modules/pma/*` 修改
- `modules/tr/*` 修改
- School Pack 运行期规则接线
- 客户账号体系
- 多租户权限
- DKB 原文全文下发
- 运行期 prompt 生成

一句话：

`task_009` 是让内部治理工作台自动读取真实 agent 输出，不是把治理逻辑推进运行期。

## 七、对工作台的影响

工作台现在可以做到：

- 总线新增已完成任务后，样本池可自动生成新审查样本
- 批审入口可消费 `sampleSource: "agent_bus"`
- live snapshot 标明当前样本来源
- 页面继续通过事件流或轮询自动更新

这让“让 TAD OS 审 TAD OS”进入更真实的循环：不是只看预设样本，而是看项目本身正在产生的 agent 输出。

## 八、测试

定向测试：

```bash
node --test test/task-009-governance-agent-bus-sample-pool.test.js
```

覆盖结果：

- 自动样本池能从主总线与治理总线生成样本
- `agent_bus` 样本能进入真实样本批审
- 实时工作台 API 默认消费 `agent_bus`
- 样本池 API 返回轻量目录，不返回正文

当前结果：`4/4` 通过。

治理线回归：

```bash
node --test test/task-001-kepler-governance-pack-seed.test.js test/task-002-kepler-governance-decision-draft.test.js test/task-003-kepler-governance-compile-contract.test.js test/task-004-kepler-governance-self-audit.test.js test/task-005-kepler-governance-real-sample-audit.test.js test/task-006-kepler-governance-review-workbench.test.js test/task-007-kepler-governance-review-action-contract.test.js test/task-008-governance-live-review-workbench.test.js test/task-009-governance-agent-bus-sample-pool.test.js test/api-server.test.js
```

当前结果：`35/35` 通过。

## 九、下一步建议

下一步建议做 `task_010`：把自动样本池从“规则推断样本”升级为“治理增量索引”。

核心方向：

- 给 agent bus 任务增加稳定版本指纹
- 记录每次审查的样本版本
- 只对新增或变化的任务重新审查
- 为高并发和客户化工作台提前准备缓存与权限边界
