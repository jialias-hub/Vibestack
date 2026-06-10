# TADOS-运行期后端分层重写准备启动清单-v1-task_085-Adrian

## 1. 任务定位

本轮不是继续在旧 `PMA / TR` 上叠补丁，而是正式进入运行期后端分层重写准备阶段。

本轮遵循以下前提：

- 架构基线不变
- 产品目标不变
- `School` 当前交付不断链
- 新链先并行、先灰度，不直接翻旧链

本轮只做四类正式交付物：

1. 旧链职责迁移清单
2. 新目录结构与对象设计
3. `dismissal_1m` 最小新链接线方案
4. shadow 对比验证方案

---

## 2. 硬边界

运行期新链必须满足：

- `modules/pma-v2/*` 不接 `School` 业务语义
- `modules/runtime-node-card-compiler/*` 不接 `School` 业务语义
- `modules/tr-v2/*` 不接 `School` 业务语义

也就是说：

- 主题
- 年段
- 天气动作边界
- 属地规则
- repair 业务边界

都只能来自 `Pack` 编译结果，不能在这三层里自行理解、补写、猜测。

---

## 3. 旧链职责迁移清单

### 3.1 `modules/pma/*`

**保留到 `pma-v2`**

- 输入规范化
- caller / channel / request meta 整理
- pack 选择
- 主题选择
- audienceMode 选择
- 中性策略对象组装
- 中性事实准入快照组装
- managed request 组装

**不得继续保留在 `pma-v2` 的职责**

- `School` 主题语义解释
- `School` 学段表达规则
- `School` 文案提示
- `School` repair 业务边界自由判断

**备注**

旧 `managed-request-builder.js` 当前仍带有 `Pack` 相关业务上下文，但新链要求它最终只产出中性：

- `strategyEnvelope`
- `factAdmissionSnapshot`
- `managedRequestV2`

### 3.2 `modules/runtime-node-card-compiler/*`

**保留为运行期编译层**

- 把 `Pack` 编译结果投影为节点最小输入卡
- 卡片裁剪
- 卡片字段归并
- 卡片级兼容诊断

**不得承担的职责**

- 主题业务解释
- 学段业务解释
- 天气业务解释
- 文案提示生成

**正式对象**

- `firstDraftCard`
- `draftCheckCard`
- `repairCard`
- `finisherCard`
- `runtimeExecutionBundle`

### 3.3 `modules/tr/*`

**保留到 `tr-v2`**

- 运行会话准备
- 执行包加载
- first draft 节点执行
- draft check 节点执行
- repair 节点执行
- finisher 节点执行
- 运行诊断

**必须迁出的职责**

- `School` 主题业务提示
- `School` 学段表达提示
- `School` 天气写作提示
- `School` 结构语义解释
- `School` repair 业务语义

---

## 4. 现阶段已确认的 `TR` 侵入点

### 4.1 必须迁出到运行期节点卡编译层

- `llm-handoff-builder` 中按 `packKind + scenario` 拼接的业务提示
- `llm-node-router` 中按 `packKind` 注入的业务 prompt 材料
- `repair-instruction-builder` 中按 `packKind` 注入的业务修补说明

### 4.2 允许暂留但只作为兼容层

- `weekly_5m / holiday_30m` 的 legacy structure hints
- `weekly_5m / holiday_30m` 的 legacy theme hints
- `weekly_5m / holiday_30m` 的 legacy repair hints

### 4.3 允许保留为中性运行能力

- 节点执行顺序
- 通用运行诊断
- 通用 provider 调用状态
- 通用失败类别
- 通用执行包消费逻辑

---

## 5. 新目录结构与对象设计

### 5.1 目录结构

```text
modules/pma-v2/
  index.js
  normalize-request.js
  resolve-pack-selection.js
  build-strategy-envelope.js
  build-fact-admission-snapshot.js
  build-managed-request-v2.js

modules/runtime-node-card-compiler/
  index.js
  build-first-draft-card.js
  build-draft-check-card.js
  build-repair-card.js
  build-finisher-card.js
  build-runtime-execution-bundle.js

modules/tr-v2/
  index.js
  prepare-runtime-session.js
  load-runtime-execution-bundle.js
  run-first-draft-node.js
  run-draft-check-node.js
  run-repair-node.js
  run-finisher-node.js
  runtime-diagnostics.js
```

### 5.2 四个核心对象

#### `strategyEnvelope`

只允许中性字段，例如：

- `schemaVersion`
- `requestId`
- `packId`
- `packKind`
- `themeId`
- `audienceMode`
- `gradeBand`
- `regionDecision`
- `deliveryMode`
- `strategySource`

#### `factAdmissionSnapshot`

只允许中性字段，例如：

- `schemaVersion`
- `requestId`
- `admittedFacts`
- `blockedFacts`
- `factSources`
- `preferredFactSource`
- `decisionSource`

#### `runtimeExecutionBundle`

执行包统一入口：

- `schemaVersion`
- `strategyEnvelope`
- `factAdmissionSnapshot`
- `firstDraftCard`
- `draftCheckCard`
- `repairCard`
- `finisherCard`
- `sourceRefs`

#### 节点卡

节点卡只保留对应节点所需的最小字段，不允许直接透传重型业务包。

---

## 6. `dismissal_1m` 最小新链接线方案

### 6.1 目标

第一阶段只做一条最小新链：

```text
pma-v2 -> runtime-node-card-compiler -> tr-v2
```

仅覆盖：

- `packKind = dismissal_1m`

不碰：

- `weekly_5m`
- `holiday_30m`

### 6.2 接线顺序

1. `pma-v2` 输出：
   - `strategyEnvelope`
   - `factAdmissionSnapshot`
   - `managedRequestV2`
2. `Pack` 继续输出：
   - `compiledPackContractBundle`
3. `runtime-node-card-compiler` 输出：
   - `firstDraftCard`
   - `draftCheckCard`
   - `repairCard`
   - `finisherCard`
   - `runtimeExecutionBundle`
4. `tr-v2` 只消费：
   - `runtimeExecutionBundle`

### 6.3 与旧链的关系

- 旧链继续保留
- 新链先走 shadow 模式
- `dismissal_1m` 先做新旧并跑
- 不直接替换旧 `tr` 入口

---

## 7. shadow 对比验证方案

### 7.1 对比目标

不是先比文案自然度，而是先比结构是否成立：

- `pma-v2` 是否只输出中性策略对象
- 节点卡编译层是否只做投影
- `tr-v2` 是否只加载与执行
- 首稿输入体量是否明显变轻
- `School` 当前交付是否保持可跑

### 7.2 对比方式

对同一样本同时跑：

- 旧链
- 新链 shadow

对比内容：

- 输入对象大小
- 节点输入字段数
- 是否仍包含 `School` 业务语义
- 节点执行结果
- 运行诊断

### 7.3 第一批样本

只选 `dismissal_1m`：

- `traffic_safety + primary_low`
- `traffic_safety + junior_high`
- `food_safety + primary_low`
- `food_safety + junior_high`

### 7.4 当前验收标准

- 新链可跑
- 新链不引入额外 `School` 业务语义
- 新链节点输入显著轻于旧链
- 旧链不被破坏

---

## 8. 迁移顺序

### 第一阶段

- 固定旧链职责
- 建立 `pma-v2 / tr-v2` 骨架
- 补齐 `runtimeExecutionBundle`
- 只灰度 `dismissal_1m`

### 第二阶段

- 让 `dismissal_1m` 跑通 shadow 对比
- 收缩旧链在 `dismissal_1m` 上的主路径职责

### 第三阶段

- 再进入 `weekly_5m / holiday_30m`

---

## 9. 本轮非目标

- 不直接切换旧主链
- 不扩写 `weekly_5m / holiday_30m`
- 不继续往旧 `TR` 新增 `School` 业务语义
- 不以“修坏样本”为本轮主任务

---

## 10. 一句话结论

现在开始，运行期后端不再沿旧 `PMA / TR` 继续叠补丁。  
后续工作改为：在现有架构边界不变前提下，建立 `pma-v2 / runtime-node-card-compiler / tr-v2` 并行新链，先以 `dismissal_1m` 做 shadow 灰度，再逐步替换旧运行期实现。
