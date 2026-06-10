# TADOS-obligation 单一化与 admitted fact 通用桥合并裁决 v1

- 任务编号：`task_077`
- 角色：`Verdo`
- 时间：`2026-04-25`
- 任务线：平台主线治理 + School API 交付保障
- 问题类型：合并裁决
- 层级归属：
  - `Pack obligation contract`
  - `Pack request-compiler`
  - `TR llm-handoff-builder`
  - `TR draft-checker`
- 是否直接改代码：否
- 是否允许把 School 业务句写回主链：否

## 1. 本轮为什么做

当前 required point 与 admitted fact 仍然各自存在多套并行真相：

- required point 侧：
  - `requiredPointObligationContract`
  - `requiredPointObligationContractExtensions`
  - `exactRequired`
  - `semanticRequired`
  - `actionBoundaryRequired`
  - `validationMatrix`
  - `isRequiredPointCovered()`
  - `isSpecialPointCovered()`
- admitted fact 侧：
  - provider admitted
  - compiled admitted
  - task plan used
  - weather 专项重编 gate

如果继续把这两件事拆开修，实施就会继续变成：

1. 在 required point 层加一层兼容
2. 在 weather 层再加一层特判
3. 最终保留两套以上并行主链

因此，这轮必须一次写死：

> **required point obligation 的唯一主判链**，以及 **admitted fact 进入 compiled task plan 的唯一通用桥**。

## 2. 本轮不做什么

- 不修天气样本
- 不修某个具体 `missing_required_point`
- 不补 prompt
- 不补 repair 话术
- 不直接改代码
- 不新增 weather 专项捷径
- 不新增 pointId 专项特判
- 不把 `holiday_30m` 混进当前交付线判断

## 3. 与主线的关系

这轮不是 School 单点修补，而是主链治理问题：

- `Pack` 负责定义 obligation 合同与 fact admission 编译规则
- `TR` 负责消费结构化合同，不再保留业务专判

只要主链还保留：

- School 主题语义专判
- weather 特判桥
- 多套 required point 真相

就仍然违反 `pack-neutral`。

## 4. 通过标准

本轮裁决成立，必须同时满足：

1. 明确 obligation 是 required point 唯一主判链
2. 明确 admitted fact bridge 是唯一正式通桥
3. 明确旧链退场顺序
4. 继续遵守“不兜底、不写死内容、不业务污染主链、不叠补丁”

## 5. 对象定义

### 5.1 `effectiveRequiredPointObligationContract`

是什么：

- 运行时唯一有效的 required point 判定合同
- 由 `requiredPointObligationContract` 与 `requiredPointObligationContractExtensions` 合并得到

不是什么：

- 另一套并行 required point 链
- prompt 提示
- 模型自由理解

谁负责产生：

- `Pack request-compiler`

谁负责消费：

- `TR draft-checker`

谁不能写：

- `llm-handoff-builder`
- `llm-node-router`
- 模型

正式定义：

```text
effectiveRequiredPointObligationContract
  = merge(requiredPointObligationContract, requiredPointObligationContractExtensions)
```

其中：

- `requiredPointObligationContract` 是场景基础合同
- `requiredPointObligationContractExtensions` 是已编入 task plan 的运行期扩展，不是第二条主链

### 5.2 `provider admission`

是什么：

- 事实提供方或 admission provider 对某条事实给出的原始准入结果

不是什么：

- Pack 主题相关性判断
- 是否进入 task plan 的最终决定

谁负责产生：

- provider / network verification / fact provider 层

谁负责消费：

- `Pack request-compiler`
- trace

谁不能写：

- `TR draft-checker`
- `llm-handoff-builder`
- 模型

### 5.3 `compiled admission`

是什么：

- `request-compiler` 基于 Pack 规则对 provider admitted fact 做的正式编译判定

不是什么：

- provider 原始状态
- task plan 已使用状态

谁负责产生：

- `Pack request-compiler`

谁负责消费：

- `compiledGenerationTaskPlan`
- trace
- `llm-handoff-builder` 的通用重编 gate

谁不能写：

- `draft-checker`
- `llm-node-router`
- 模型

### 5.4 `task plan usage`

是什么：

- 某条已 compiled admitted 的事实，是否真正进入 `compiledGenerationTaskPlan` 并影响动作点、边界、摘要或表达合同

不是什么：

- provider admitted
- compiled admitted 本身

谁负责产生：

- `Pack request-compiler.buildCompiledGenerationTaskPlan(...)`
- `Pack request-compiler.buildCompiledGenerationTaskPlanBridge(...)`

谁负责消费：

- TR 首稿链
- TR repair 链
- trace

谁不能写：

- `draft-checker`
- `llm-node-router`
- 模型

### 5.5 `admitted fact 通用桥`

是什么：

- 一条统一的“动态事实 -> 编译判定 -> task plan 使用”的正式桥

不是什么：

- weather 专项 if
- 局部样本修补捷径

谁负责触发：

- `TR llm-handoff-builder` 的通用重编 gate

谁负责落地编译：

- `Pack request-compiler.buildCompiledGenerationTaskPlanBridge(...)`

谁不能再特判：

- `llm-handoff-builder`
- `draft-checker`
- `llm-node-router`
- `short-channel-policy`

## 6. required point 的正式主次关系

### 6.1 一句话裁决

> `effectiveRequiredPointObligationContract` 是 required point 的唯一主判链；`exactRequired / semanticRequired / actionBoundaryRequired / validationMatrix / isRequiredPointCovered() / isSpecialPointCovered()` 全部不得再作为 required point 主判真相。

### 6.2 正式主次表

| 对象 | 正式角色 | 当前阶段定位 | 后续命运 |
| --- | --- | --- | --- |
| `requiredPointObligationContract` | 基础主合同 | 主链组成部分 | 保留 |
| `requiredPointObligationContractExtensions` | 运行期扩展合同 | 主链组成部分 | 保留 |
| `effectiveRequiredPointObligationContract` | 唯一主判链 | 正式真相 | 保留 |
| `exactRequired` | 兼容镜像 | 只读兼容 | 后续删除 |
| `semanticRequired` | 兼容镜像 | 只读兼容 | 后续删除 |
| `actionBoundaryRequired` | 次级结构守卫 | 质量/边界检查 | 可保留但不再主判 required point |
| `validationMatrix` | 次级结构与格式检查 | 结构检查 | 保留，但不得判 required point 覆盖 |
| `isRequiredPointCovered()` | 旧字符串命中 helper | 兼容读取 | 后续删除 |
| `isSpecialPointCovered()` | 旧 pointId 专项 helper | 兼容读取 | 后续删除 |
| `isPointCoveredByRule()` | 旧兼容包装层 | 兼容读取 | 后续删除 |

### 6.3 为什么 obligation 必须成为唯一主判链

原因有四个：

1. **只有 obligation 是结构化语义义务**
   - 有 `semanticIntent`
   - 有 `requiredEvidenceSlots`
   - 有 `acceptableParaphraseGroups`
   - 有 `forbiddenSubstitutions`
   - 有 `factAdmissionDependency`

2. **只有 obligation 能同时覆盖**
   - 语义义务
   - audience scoped 义务
   - fact admitted 义务
   - immutable / format 义务

3. **旧链天然会退回固定短语命中**
   - `isRequiredPointCovered()` 本质是 `variants + fallbackInstruction` 的字符串命中
   - `isSpecialPointCovered()` 本质是 pointId 定制特判

4. **多套真相一定会导致并行漂移**
   - obligation 说缺
   - old rule 说不缺
   - semanticRequired 说半缺
   - 最终 checker 行为不可预测

### 6.4 当前代码里的正式问题定位

#### 主责任层：`draft-checker`

当前 `draft-checker` 在 obligation 没接住时，仍会退回：

- `isPointCoveredByRule(...)`
- `isContractPointCovered(semanticRequired)`
- `isContractPointCovered(exactRequired)`
- `isCompiledTaskPointCoveredByCoreMeaning(...)`

这说明 obligation 还不是唯一主链，而是“第一层主链 + 多层 fallback”。

#### 兼容数据来源层：`short-channel-policy.js`

`isRequiredPointCovered()` 仍直接按字符串命中判覆盖，这属于必须退场的旧主链。

#### Pack 兼容镜像层：`request-compiler.js`

`selectDraftCheckContract(...)` 仍同时产出：

- `exactRequired`
- `semanticRequired`
- `actionBoundaryRequired`
- `validationMatrix`
- `requiredPointObligationContract`

这在迁移期可以存在，但正式口径上必须明确：

> **只有 `requiredPointObligationContract` 可以负责 required point 主判。**

## 7. admitted fact 的正式三层状态

### 7.1 一句话裁决

> provider admitted、compiled admitted、task plan used 是 admitted fact 的三层正式状态；三层必须分开定义、分开追踪、分开复验，不允许再用 weather 专项字段把它们混成一层。

### 7.2 三层归属表

| 状态层 | 正式定义者 | 触发者 | 消费者 | 不能写的层 |
| --- | --- | --- | --- | --- |
| `provider admission` | provider / fact provider | provider 网络校验 | request-compiler、trace | TR、模型 |
| `compiled admission` | `Pack request-compiler` | request compile / recompile | task plan builder、trace、TR gate | draft-checker、模型 |
| `task plan usage` | `Pack request-compiler.buildCompiledGenerationTaskPlan*` | compiled admission 成立后 | TR 首稿 / repair / trace | draft-checker、模型 |

### 7.3 为什么 weather 不能长期保留专项桥

因为 weather 只是 admitted fact 的第一批样本，而不是长期特殊机制。继续保留 weather 专项桥会产生三个坏结果：

1. 主链继续把 admitted fact 写成 weather 专题逻辑
2. 新事实类型进入时会继续复制一条新特判
3. `pack-neutral` 会再次被专题逻辑侵蚀

weather 之所以只能做第一批样本，是因为它已经具备：

- provider admission 证据
- compiled admission 证据
- task plan usage 证据

所以它适合拿来打样三层口径，但不该永久拥有单独桥。

## 8. admitted fact 通用桥的正式放置层

### 8.1 一句话裁决

> admitted fact 通用桥必须拆成“主链通用触发 + Pack 编译落地”两段：`llm-handoff-builder` 只负责通用重编 gate，`request-compiler.buildCompiledGenerationTaskPlanBridge(...)` 负责正式 bridge 落地。

### 8.2 正式层级

#### 主链通用部分

放在：

- `modules/tr/llm-handoff-builder.js`

职责：

- 判断是否需要因 admitted fact 变化重编
- 不理解 weather、traffic、food、home 等业务语义
- 不直接决定某事实是否进入 task plan

#### Pack 编译部分

放在：

- `packs/school-safety/request-compiler.js`

职责：

- 根据 Pack admission policy 做 compiled admission
- 决定 task plan usage
- 产出 obligation runtime extensions

### 8.3 谁触发重编

正式口径：

- `TR llm-handoff-builder` 触发重编
- 触发条件必须改成通用 admitted fact gate
- 不能再使用 `hasVerifiedWeatherFact(...)` 这种 weather 专项条件

### 8.4 谁不能再特判

以下层都不能再保留 weather 专项桥：

- `llm-handoff-builder`
- `draft-checker`
- `llm-node-router`
- `short-channel-policy`

Pack 侧也不能再新增“如果是 weather 就走捷径”的第二条桥。

## 9. 旧链退场顺序

### 9.1 第一阶段：立即降级为兼容读取

以下对象立刻降级，不得再扩写新规则：

- `exactRequired`
- `semanticRequired`
- `isRequiredPointCovered()`
- `isSpecialPointCovered()`
- `isPointCoveredByRule()`
- weather 专项重编 gate

正式要求：

- 不再新增任何 pointId 特判
- 不再新增任何 variants 命中规则
- 不再新增任何 weather 专项 gate

### 9.2 第二阶段：只保留兼容读取，不再参与正式判定

以下对象可暂时保留，但只能做迁移期兼容读取或审计对照：

- `exactRequired`
- `semanticRequired`
- `isRequiredPointCovered()`
- `isSpecialPointCovered()`
- `isPointCoveredByRule()`

此阶段要求：

- obligation 已能独立给出 required point verdict
- 旧链只能产出审计信息，不能改写最终主判

### 9.3 第三阶段：后续删除

在 Tracewatch 完成 obligation 主判链专项复验后，后续任务必须删除：

- `isRequiredPointCovered()`
- `isSpecialPointCovered()`
- `isPointCoveredByRule()`
- 运行时 required point 主判中的 `exactRequired / semanticRequired` 依赖
- weather 专项重编 helper

### 9.4 可保留但必须改角色

以下对象可以保留，但角色必须收窄：

- `actionBoundaryRequired`
  - 只做结构/边界质量检查
  - 不再判 required point 是否覆盖
- `validationMatrix`
  - 只做格式、结构、场景、audience、readiness 检查
  - 不再承担 required point 主判

## 10. 给 Ampere 的最小实施清单

### 10.1 先改

#### `packs/school-safety/request-compiler.js`

先改：

1. 明确 `effectiveRequiredPointObligationContract` 的编译口径
2. 把 `requiredPointObligationContractExtensions` 定位为主链扩展，而不是第二条并行链
3. 把 admitted fact 三层状态编译成统一桥接对象
4. 停止让 weather 字段承担通桥真相

#### `modules/tr/draft-checker.js`

先改：

1. required point 主流程只以 `effectiveRequiredPointObligationContract` 为主判
2. 旧 `isPointCoveredByRule / semanticRequired / exactRequired` 只保留兼容读取
3. `actionBoundaryRequired / validationMatrix` 退为次级质量检查

#### `modules/tr/llm-handoff-builder.js`

先改：

1. 把 `hasVerifiedWeatherFact(...)` 改成通用 admitted fact 重编 gate
2. 不再按 weather 专项决定是否重编

### 10.2 后改

#### `modules/tr/short-channel-policy.js`

后改：

1. `isRequiredPointCovered()` 停止被主判链调用
2. 后续任务中删除或迁入兼容审计层

#### `modules/tr/llm-node-router.js`

后改：

1. 消费新的 admitted fact 通桥 trace 信息
2. 不新增任何 weather 专项 repair 路由

### 10.3 暂不改

- `holiday_30m`
- prompt 文案
- repair 话术
- finisher 文案
- 任何业务句

## 11. 给 Tracewatch 的专项复验清单

### 11.1 顺序固定

只能按以下顺序复验：

1. obligation 主判链专项复验
2. admitted fact 通用桥专项复验
3. `dismissal_1m` 真实链路专项复验

### 11.2 obligation 主判链专项复验

目标：

- 证明 obligation 已是唯一主判链

必须分层输出：

- `obligation generated`
- `checker issue`
- `repair route`

专项样本建议：

- `food_safety.no_unknown_food` 自然改写样本
- `traffic_safety.road_crossing_boundary` 自然改写样本
- `home_safety.high_place_boundary` 自然改写样本
- 一个 fact admitted obligation 命中样本

需要确认：

- obligation 覆盖成功时，不再因旧字符串链误报
- obligation 缺失时，显式报合同不足，不再偷偷退回旧链

### 11.3 admitted fact 通用桥专项复验

目标：

- 证明 provider admission、compiled admission、task plan usage 已彻底拆开

每个样本都必须输出：

- `provider admission`
- `compiled admission`
- `task plan usage`
- `obligation generated`
- `checker issue`
- `repair route`

专项样本建议：

- admitted weather 样本
- provider admitted 但 compiled not admitted 样本
- compiled admitted 但 task plan not used 不应成立样本
- non admitted weather 样本

### 11.4 `dismissal_1m` 真实链路专项复验

目标：

- 证明 obligation 主判链 + admitted fact 通桥 在交付线一起成立

必须继续分层输出六层，不允许只给一个总结字段。

## 12. 旧链退场清单

### 12.1 立刻降级

- `modules/tr/short-channel-policy.js:isRequiredPointCovered`
- `modules/tr/draft-checker.js:isSpecialPointCovered`
- `modules/tr/draft-checker.js:isPointCoveredByRule`
- `modules/tr/llm-handoff-builder.js:hasVerifiedWeatherFact`

### 12.2 只留兼容读取

- `exactRequired`
- `semanticRequired`
- `draft-checker` 中的旧 fallback pass 分支
- weather 专项 usage 字段作为迁移期样本 trace

### 12.3 后续删除

- 主判链里的字符串命中 helper
- 主判链里的 pointId 专项 helper
- 主判链里的 weather 专项 gate
- required point 主流程里对 `exactRequired / semanticRequired` 的 pass 依赖

### 12.4 从正式输出停止外露

- 以 weather 字段代表 admitted fact bridge 真相的设计
- 任何把旧 required point 字符串链包装成“正式判定”的输出

## 13. 为什么这轮之后不能再拆回两个孤立任务

因为 required point 主判链和 admitted fact 通桥本质上是同一条治理线：

- admitted fact 最终会生成 obligation runtime extensions
- checker 会基于 obligation 给出 issue
- repair route 会基于 issue 决定是否进入 repair

如果把它们拆开：

- obligation 侧会继续保留兼容 fallback
- fact 侧会继续保留 weather 特判
- 最终仍然是双真相

## 14. 最终裁决

1. `effectiveRequiredPointObligationContract` 是 required point 的唯一主判链。
2. admitted fact 必须走 provider admission -> compiled admission -> task plan usage 的唯一正式通桥。
3. weather 只能作为 admitted fact 通桥的第一批样本，不能再长期保留专项桥。
4. `exactRequired / semanticRequired / isRequiredPointCovered() / isSpecialPointCovered()` 全部退为兼容读取，不得继续承担主判。
5. `Pack` 负责定义合同与编译 admitted fact，`TR` 只负责消费合同、触发通用重编、执行通用检查与路由。
6. 后续实现和复验都必须沿这条单一治理线推进，不允许再插入孤立点修任务。
