# TADOS Project Governance DKB 知识视图与 Pack 种子 v1

更新时间：2026-04-25  
任务编号：`task_001 / Kepler`  
汇报对象：`pidan`

## 一、开工前先回答 4 个问题

1. 这次输出是在补知识视图、补建包期能力，还是补运行期能力？  
   这次是在补 `DKB` 知识视图和建包期能力，不是补运行期能力。

2. 这条结论的主要证据来自现役基线、裁决、复验，还是历史归档？  
   主证据优先来自现役基线、现役裁决、现役复验；历史归档只做低权重追溯。

3. 这个改动是在验证 DKB / PDE / DPF，还是已经越界进入 TR 业务判断？  
   这次只验证 `DKB -> PDE -> DPF` 的建包期治理链，不进入 `TR` 业务判断。

4. 这个产出能否直接支撑架构判断、任务分发或验收结论？  
   可以。它直接服务架构判断、任务分发和验收结论，但不会生成运行期 prompt。

## 二、本次交付

本轮新增一条治理建包期链：

- 读取 `project-documents` 机器清单
- 回读现役文档正文
- 合并治理专用记忆、项目总记忆、主总线、治理总线
- 形成治理专用 `source_document`
- 继续进入 `knowledge_chunk -> retrieval -> source registry`
- 产出 4 个治理知识视图
- 产出 `tados-project-governance` 的 `pack_prd_draft`
- 产出对应 `pde_input_contract` 种子

## 三、知识视图

### 1. architecture_baseline_view

只选：

- `tier_1_foundation`
- `active`
- `platform / product / pack / governance`

作用：

- 回答主链边界
- 回答平台总基线
- 回答 Pack-neutral 的基本约束

### 2. task_decision_view

只选：

- 现役 `tier_2_decision`
- 治理任务总线

作用：

- 回答当前治理任务怎么分发
- 回答裁决口径来自哪里
- 回答某个任务当前归属哪个 agent

### 3. validation_evidence_view

只选：

- `tier_2_validation`
- `active`

作用：

- 给验收和复验判断提供证据来源
- 让裁决与复验能被同时引用

### 4. governance_buildtime_view

只选：

- `dkb / pde / pack / governance`
- `active`

作用：

- 回答知识如何进入治理 Pack
- 回答 `DKB -> PDE -> DPF` 的建包期视角

## 四、排序原则

治理检索不是简单相似度排序，而是加了治理优先级：

- 主链边界类问题：优先 `tier_1_foundation`
- obligation / weather / repair 类问题：优先 `tier_2_decision`，再看 `tier_2_validation`
- `tier_3_history` 只做追溯，不允许压过现役基线
- `tier_4_temp` 默认不进入主判断

## 五、边界

本轮没有做：

- `modules/pma/*` 改动
- `modules/tr/*` 改动
- 运行期 prompt
- School 热修
- 把治理语义写回平台主链

## 六、验证结论

这次任务证明了一件事：

`project-documents + memory + agent bus` 已经可以被 DKB 组织成治理知识视图，且能继续生成 `pack_prd_draft` 和 `pde_input_contract` 种子。

也就是说，内部治理 Pack 这条线已经具备最小建包期闭环。
