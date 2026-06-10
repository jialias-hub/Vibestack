# TADOS-旧PMA与TR逐文件职责迁移清单-v1-task_086-Adrian

## 1. 文档目的

本清单用于把当前旧 `modules/pma/*` 与 `modules/tr/*` 的职责逐文件拆清，并固定后续迁移原则。

本轮只回答四件事：

1. 哪些职责保留到 `pma-v2`
2. 哪些职责下沉到 `runtime-node-card-compiler`
3. 哪些职责保留到 `tr-v2`
4. 哪些位置仍在自行理解 `School` 业务，必须停止扩写并进入迁移序列

---

## 2. 迁移总原则

### 2.1 轻量化

- `pma-v2` 只输出中性策略对象，不再携带重型 `School` 业务包
- `runtime-node-card-compiler` 只做投影，不做业务裁决
- `tr-v2` 只加载执行包与节点卡，不做业务解释

### 2.2 链路清晰

正式新链固定为：

```text
pma-v2 -> runtime-node-card-compiler -> tr-v2
```

### 2.3 通用化

- 新链中所有通用对象必须可被其他业务复用
- 业务语义只能来自 Pack 编译结果，不能写死在运行期三层

### 2.4 职责清晰化

- `pma-v2`：前置解析、策略判断、中性输出
- `runtime-node-card-compiler`：节点最小输入卡投影
- `tr-v2`：加载与执行

---

## 3. 迁移分类说明

每个文件按以下分类之一处理：

- `保留到 pma-v2`
- `保留到 tr-v2`
- `下沉到 runtime-node-card-compiler`
- `旧链暂留兼容`
- `仅保留基础设施`
- `明确 School 语义侵入点`

---

## 4. `modules/pma/*` 逐文件迁移清单

### 4.1 直接保留到 `pma-v2`

- `modules/pma/frontend-prompt-adapter.js`
  - 迁移归属：`pma-v2/normalize-request.js`
  - 保留职责：前端结构化输入适配
  - 迁移要求：只保留字段整形，不再混入 `School` 业务推断

- `modules/pma/pack-router.js`
  - 迁移归属：`pma-v2/resolve-pack-selection.js`
  - 保留职责：Pack 路由入口
  - 迁移要求：只做 pack 选择，不做业务 prompt 拼装

- `modules/pma/pack-policy-resolver.js`
  - 迁移归属：`pma-v2/resolve-pack-selection.js`
  - 保留职责：Pack policy 读取与解析
  - 迁移要求：仅输出中性 pack 选择结果

- `modules/pma/signal-scoring.js`
  - 迁移归属：`pma-v2/build-strategy-envelope.js`
  - 保留职责：信号打分与排序
  - 迁移要求：结果进入 `strategyEnvelope`，不直接形成业务文案

- `modules/pma/managed-request-builder.js`
  - 迁移归属：`pma-v2/build-managed-request-v2.js`
  - 保留职责：中性请求对象组装
  - 迁移要求：后续拆成：
    - `build-strategy-envelope.js`
    - `build-fact-admission-snapshot.js`
    - `build-managed-request-v2.js`
  - 当前状态：已部分前移 `runtimeStrategyEnvelope / factAdmissionSnapshot`

### 4.2 保留到 `pma-v2`，但必须降业务语义

- `modules/pma/llm-intent-normalizer.js`
  - 保留职责：意图规范化
  - 风险：易混入 `School` 场景语义判断
  - 迁移要求：只输出中性意图标签，不输出业务文案导向

- `modules/pma/llm-theme-arbiter.js`
  - 保留职责：主题裁决
  - 风险：易带入 `School` 主题解释
  - 迁移要求：主题选择结果必须停留在中性主题 ID 与理由码，不得输出业务描述性提示

- `modules/pma/llm-expression-planner.js`
  - 保留职责：表达策略规划
  - 风险：易侵入学段语气与业务表达边界
  - 迁移要求：只允许输出中性表达策略元信息；具体业务表达边界必须来自 Pack 编译合同

- `modules/pma/recommendation-kernel.js`
  - 保留职责：推荐核心流程
  - 风险：当前可能串接过多 Pack 特定信息
  - 迁移要求：新链里只保留策略判断核心，不直接装配运行期业务对象

- `modules/pma/recommendation-engine.js`
  - 保留职责：推荐编排
  - 风险：可能继续形成重型 recommendation bundle
  - 迁移要求：收缩输出，避免继续扩大 `packRuntime` 业务上下文

### 4.3 仅保留基础设施

- `modules/pma/contracts.js`
- `modules/pma/kernel-contracts.js`
- `modules/pma/recommendation-adapter.js`
- `modules/pma/recommend-and-prepare.js`
- `modules/pma/assistant-llm-client.js`

处理原则：

- 保留为基础设施或薄包装层
- 不承担 `School` 业务裁决

### 4.4 `PMA` 当前已知侵入风险

当前最需要持续警惕的是：

- `managed-request-builder.js` 继续把重型 `compiledRequestContext` 整包往后带
- `llm-expression-planner.js` 继续输出业务表达倾向
- `llm-theme-arbiter.js` 继续携带业务主题解释文本

这些都不应进入 `pma-v2` 主路径。

---

## 5. `modules/tr/*` 逐文件迁移清单

### 5.1 保留到 `tr-v2` 的中性运行能力

- `modules/tr/orchestrator.js`
  - 迁移归属：
    - `tr-v2/prepare-runtime-session.js`
    - `tr-v2/run-first-draft-node.js`
    - `tr-v2/run-draft-check-node.js`
    - `tr-v2/run-repair-node.js`
    - `tr-v2/run-finisher-node.js`
  - 保留职责：节点执行编排
  - 迁移要求：拆成节点级执行器，不再承接业务解释

- `modules/tr/session-store.js`
  - 迁移归属：`tr-v2` 保留
  - 保留职责：handoff / 运行时状态存取

- `modules/tr/ids.js`
  - 迁移归属：`tr-v2` 保留
  - 保留职责：ID 生成

- `modules/tr/contracts.js`
  - 迁移归属：`tr-v2` 保留
  - 保留职责：运行期协议常量

- `modules/tr/loaders.js`
  - 迁移归属：`tr-v2/load-runtime-execution-bundle.js`
  - 保留职责：资源加载

- `modules/tr/capability-registry.js`
- `modules/tr/pack-registry.js`
- `modules/tr/pack-execution-context.js`
- `modules/tr/pack-execution-extensions.js`
- `modules/tr/skill-runtime.js`
  - 迁移归属：`tr-v2` 保留
  - 保留职责：Pack 与能力加载
  - 迁移要求：只保留加载，不继续承接业务提示

- `modules/tr/runtime-diagnostics.js`（新）
  - 对应旧链职责来源：
    - `dashboard-data.js`
    - `delivery-candidate-checker.js`
    - `content-quality-checker.js`
  - 迁移要求：逐步抽取中性运行诊断

### 5.2 应下沉到 `runtime-node-card-compiler`

- `modules/tr/llm-handoff-builder.js`
  - 下沉职责：
    - 业务 prompt 材料裁剪
    - 节点可见材料投影
    - 旧 `packKind` 业务 hints 的替代逻辑
  - `tr-v2` 仅保留：
    - 执行包加载
    - 节点卡装配结果读取
  - 当前状态：仍是最大 `School` 语义侵入点之一

- `modules/tr/llm-node-router.js`
  - 下沉职责：
    - 首稿 / repair 的业务输入整形
    - 业务 prompt 可见材料缩减
  - `tr-v2` 仅保留：
    - 模型路由
    - 节点执行
    - 通用统计
  - 当前状态：仍含 `School` 业务提示拼接残留

- `modules/tr/repair-instruction-builder.js`
  - 下沉职责：
    - 业务 repair 说明投影
  - `tr-v2` 仅保留：
    - 通用 repair route 执行
  - 当前状态：已部分改为优先消费 `repairCard`，但仍有 legacy 路径

- `modules/tr/draft-checker.js`
  - 下沉职责：
    - 业务 obligation 与业务 style 合同投影
  - `tr-v2` 仅保留：
    - 通用 checker 执行框架
  - 当前状态：虽已开始转合同消费，但 legacy helper 仍在

### 5.3 保留到 `tr-v2`，但必须只剩中性能力

- `modules/tr/session-builder.js`
  - 保留职责：运行会话壳对象建立
  - 要求：只保留中性上下文组装，不继续带入业务语义推断

- `modules/tr/rule-resolver.js`
  - 保留职责：通用规则执行容器
  - 要求：规则内容必须来自 Pack，不得内置 `School` 业务解释

- `modules/tr/fact-resolver.js`
  - 保留职责：通用事实装配、运行诊断
  - 要求：优先消费前置 `factAdmissionSnapshot`
  - 当前状态：已开始中性化，但 weather/School 历史兼容仍存在

- `modules/tr/time-fact-network-verifier.js`
  - 保留职责：通用时间事实 provider 核验
  - 要求：只保留中性 provider 结果归一
  - 当前状态：中性化已明显推进

- `modules/tr/dynamic-fact-detector.js`
- `modules/tr/dynamic-checked-facts.js`
  - 保留职责：动态事实运行态视图
  - 要求：保持中性命名与中性结构

- `modules/tr/delivery-candidate-checker.js`
- `modules/tr/content-quality-checker.js`
- `modules/tr/dashboard-data.js`
  - 保留职责：通用候选输出与诊断
  - 要求：不得继续扩写 `School` 业务语义

### 5.4 旧链暂留兼容

- `modules/tr/template-resolver.js`
  - 当前状态：已明确往“资源选择层”收缩，但 `weekly_5m / holiday_30m` 旧结构依然有兼容分支
  - 处理方式：暂留兼容，不再扩写

- `modules/tr/production-finisher.js`
  - 当前状态：仍是运行后链的一部分
  - 处理方式：暂留兼容，不作为当前重写第一阶段主面

- `modules/tr/short-channel-policy.js`
  - 当前状态：保留 legacy helper
  - 处理方式：只保留兼容审计用途，不允许重新回主判

- `modules/tr/district-runtime.js`
  - 当前状态：仍存在 packKind / locality 方向的旧适配逻辑
  - 处理方式：作为兼容层观察，不进入新链第一阶段

### 5.5 明确 `School` 语义侵入点

以下文件当前仍属于明确侵入点，后续必须持续减负：

- `modules/tr/llm-handoff-builder.js`
- `modules/tr/llm-node-router.js`
- `modules/tr/draft-checker.js`
- `modules/tr/repair-instruction-builder.js`
- `modules/tr/template-resolver.js`
- `modules/tr/production-finisher.js`
- `modules/tr/district-runtime.js`

---

## 6. 旧链到新链的映射关系

### 6.1 `PMA -> pma-v2`

- `frontend-prompt-adapter.js` -> `normalize-request.js`
- `pack-router.js` + `pack-policy-resolver.js` -> `resolve-pack-selection.js`
- `signal-scoring.js` + `recommendation-kernel.js` -> `build-strategy-envelope.js`
- `managed-request-builder.js` -> `build-fact-admission-snapshot.js` + `build-managed-request-v2.js`

### 6.2 `TR 业务裁剪 -> runtime-node-card-compiler`

- `llm-handoff-builder.js` 的节点可见材料裁剪 -> `build-first-draft-card.js`
- `draft-checker.js` 的业务合同读取 -> `build-draft-check-card.js`
- `repair-instruction-builder.js` 的业务修补范围 -> `build-repair-card.js`
- `production-finisher.js` 的后链执行输入缩减 -> `build-finisher-card.js`
- 新增统一出口 -> `build-runtime-execution-bundle.js`

### 6.3 `TR 执行骨架 -> tr-v2`

- `orchestrator.js` -> `prepare-runtime-session.js` + 各节点 runner
- `session-store.js` / `loaders.js` / `pack-registry.js` -> `load-runtime-execution-bundle.js`
- `dashboard-data.js` / `delivery-candidate-checker.js` -> `runtime-diagnostics.js`

---

## 7. shadow 迁移建议

### 7.1 第一阶段只灰度 `dismissal_1m`

原因：

- 已有节点卡主路径基础
- 已有表达边界合同
- 当前最接近真实交付

### 7.2 先比结构，不先比文案

shadow 对比先看：

- `strategyEnvelope` 是否中性
- `factAdmissionSnapshot` 是否中性
- `runtimeExecutionBundle` 是否比旧链明显变轻
- `tr-v2` 是否只加载与执行

### 7.3 第二阶段再进入 `weekly_5m / holiday_30m`

进入条件：

- `dismissal_1m` shadow 稳定
- `runtimeExecutionBundle` 接口稳定
- 节点卡字段不再大幅波动

---

## 8. 现在立刻冻结的事项

- 不再往旧 `TR` 新增 `School` 业务语义
- 不再在旧 `PMA` 上继续扩大重型 `compiledRequestContext`
- 不再让 `runtime-node-card-compiler` 承担业务解释
- 不再让 `Ampere` 在没有合同的情况下自由定义业务边界

---

## 9. 一句话结论

从现在开始，旧 `PMA / TR` 不再继续做长期主线修复。  
后续工作以本清单为准：把旧职责按“轻量化、链路清晰、通用化、职责清晰化”迁到 `pma-v2 / runtime-node-card-compiler / tr-v2` 并行新链，再以 `dismissal_1m` 做第一批 shadow 灰度。
