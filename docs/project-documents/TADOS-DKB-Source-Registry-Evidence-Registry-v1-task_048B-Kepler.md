# TAD OS DKB Source Registry / Evidence Registry v1

更新时间：2026-04-22  
任务编号：`task_048B / Kepler`  
汇报对象：`adrian`

## 1. 任务定位

这次只做 `DKB` 建包期来源治理。

目标不是扩更多 connector，而是先把已经进入 DKB 的多来源资料统一登记，避免知识库变乱。

本轮只影响：

- `source_document`
- `retrieval_result`
- `pde_input_contract`

不进入：

- `modules/pma/*`
- `modules/tr/*`
- 请求期主链

## 2. Source Registry v1

`Source Registry` 用来登记每个 `source_document` 的来源身份与版本状态。

核心字段：

- `sourceType`
- `originPath`
- `originRef`
- `checksum`
- `importedAt`
- `fetchedAt`
- `connectorType`
- `versionKey`
- `versionStatus`
- `versionOrdinal`

判定规则：

- `originRef + checksum` 相同：`same_version`
- `originRef` 相同但 `checksum` 不同：`new_version`
- 某 `originRef` 首次出现：`first_version`

## 3. Evidence Registry v1

`Evidence Registry` 用来登记一次检索里真正被引用的证据。

核心字段：

- `evidenceId`
- `chunkId`
- `sourceId`
- `score`
- `matchedBy`
- `sourceRegistryRef`
- `sourceRef`

作用：

- 给 `retrieval_result` 提供稳定证据索引
- 给 `pde_input_contract` 提供可追溯引用
- 让 PDE / DPF 知道某条证据来自哪个来源版本

## 4. 如何服务 PDE / DPF

### 4.1 服务 PDE

PDE 可以基于 `sourceRegistry` 判断：

- 当前证据来自哪类来源
- 是首次版本、重复版本，还是新版本
- 哪些策略需要优先评审高权威来源

### 4.2 服务 DPF

DPF 不直接消费原始网页、docx 或 markdown。

DPF 只应在后续消费经过 PDE / 人工确认后的结构化策略；  
但 `sourceRegistry / evidenceRegistry` 能帮助 DPF 侧保留编包期来源追溯链。

## 5. 边界

这两类 registry 只属于建包期治理层：

- 不进入请求期 prompt
- 不作为主链默认知识兜底
- 不绕过 Pack Contract

一句话总结：

`Source Registry / Evidence Registry` 的职责是 **把知识来源和证据关系登记清楚**，不是 **把外部知识直接送进运行时**。
