# TAD OS DKB Registry 持久化 v1

更新时间：2026-04-22  
任务编号：`task_050b / Kepler`  
汇报对象：`adrian`

## 1. 边界判断

这次能力只属于 `DKB` 建包期治理层，不属于请求期。

先回答 4 个边界问题：

1. 这是建包期能力，还是请求期能力？  
   这是 `DKB` 建包期能力，用来让来源登记跨批次可追踪。
2. 它属于 DKB / PDE / DPF 哪一层？  
   主体属于 `DKB`，但服务对象是 `PDE / DPF` 的来源追溯与编包审查。
3. 它是否会把业务语义重新带回主链？  
   不会。它只保存中性的来源登记、版本链和证据引用。
4. 它能否服务未来其他 Pack，而不只服务 School？  
   可以。判定依据是 `originRef / checksum / connectorType / sourceType`，不依赖 School 语义。

## 2. 本轮新增内容

本轮把 `task_048B` 的单次运行内 registry，扩展为跨批次持久化：

- 支持从历史 registry JSON 加载旧状态
- 支持把本次导入结果合并回历史状态
- 保留版本判定规则：
  - 同 `originRef + checksum`：`same_version`
  - 同 `originRef` 不同 `checksum`：`new_version`
- 保留每次导入批次记录
- 保持 `retrieval_result / pde_input_contract` 中的 registry 引用继续正确

## 3. 持久化文件结构

当传入 `registryRoot` 时，DKB 会在该目录下维护：

- `source-registry.json`
- `evidence-registry.json`

其中：

- `source-registry.json` 负责保存来源登记、当前最新版本索引、历史版本链、导入批次记录
- `evidence-registry.json` 负责保存检索证据条目与检索批次记录

如果没有显式传入 `registryRoot`，但提供了 `outputDir`，则 `outputDir` 会作为默认持久化目录。  
如果两者都没有提供，则仍保持现有内存模式，不破坏旧调用方式。

## 4. 关键结构说明

### 4.1 Source Registry

关键结构：

- `entries`：每次导入形成的来源登记明细
- `latestByOriginRef`：按 `originRef` 汇总的当前最新版本视图
- `versionChains`：某个来源的历史版本链
- `importBatches`：每次导入批次新增内容

这样可以直接看到：

- 当前最新版本是谁
- 历史上出现过哪些版本
- 某个批次新增了哪些条目
- 某个批次是重复版本还是新版本

### 4.2 Evidence Registry

关键结构：

- `entries`：真正进入检索结果的证据条目
- `importBatches`：每次检索批次使用了哪些证据

这样 PDE / DPF 在后续审阅编包输入时，可以知道：

- 某条证据来自哪个 `source_document`
- 它对应哪个 `sourceRegistryRef`
- 它背后的来源版本是什么

## 5. 对 PDE / DPF 的价值

这次持久化不是为了请求期兜底，而是为了让建包期治理不断档：

- PDE 可以基于历史版本链判断资料是否有变更
- PDE 可以识别某次导入只是重复抓取，还是确实产生了新版本
- DPF 可以保留编包输入的来源追溯链，但不直接消费外部原文

这套能力不进入：

- `modules/pma/*`
- `modules/tr/*`
- 请求期主链 prompt

## 6. 当前范围外

本轮没有扩：

- 新 connector
- Obsidian API ingestion
- MCP ingestion
- 请求期网页检索
- 请求期外部知识默认兜底

本轮目标只是把已经存在的 DKB 来源治理做成跨批次可追踪。
