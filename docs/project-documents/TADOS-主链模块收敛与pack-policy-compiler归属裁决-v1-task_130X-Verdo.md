# TADOS 主链模块收敛与 pack-policy-compiler 归属裁决 v1

任务号：task_130X  
负责人：Verdo  
日期：2026-04-30  
任务性质：主链模块职责裁决，不改运行时代码

## 0. 一句话裁决

`modules/pack-policy-compiler/` 不应长期作为独立顶层主链模块存在。它是从 School Pack 私有 `request-compiler.js` 迁出核心编译能力时的过渡承接层，终局应并回 `modules/pma-v2/`，成为 PMA 请求期 Pack policy 编译能力的一组内部文件。

正式口径：

> 主链能力应收敛在 PMA / AC / RNC / TR 四个主模块内；Pack policy compile 属于 PMA-v2 的请求期内部编译能力，AC 只消费 PMA 编译出的请求期 policy envelope 并组装 active context，RNC 只投影 node card，TR 只执行。

本轮不做：

- 不改代码。
- 不切正式流量。
- 不动 TR / checker / repair / finisher。
- 不做 School 文案修复。
- 不继续往 `packs/school-safety/request-compiler.js` 塞新能力。
- 不直接做 generation obligation summary compile 迁移实现。

## 1. 前置事实

### 1.1 已完成的前置裁决

task_127A 已固定：

- `packs/school-safety/request-compiler.js` 是 `legacy bridge`。
- Pack 不得再提供私有核心编译器。
- 主链必须接管 request adaptation 后的通用编译能力。
- `compiledGenerationTaskPlan / compiledPackContractBundle / node execution profile` 不应继续由 Pack 私有 JS 编译器产出。

### 1.2 当前新增模块状态

当前新增：

- `modules/pack-policy-compiler/index.js`

它注册的职责包括：

- `policy_authority_load`
- `pack_kind_core_summary_compile`
- `runtime_policy_summary_compile`
- `generation_obligation_summary_compile`
- `fact_admission_summary_compile`
- `compiler_diagnostics_and_authority_trace`

当前实际已经主链接管的是：

- `runtime_policy_summary_compile`

其余职责仍处在 pending 状态。

### 1.3 当前接线状态

已确认：

- `modules/pma-v2/index.js` 现在从 `../pack-policy-compiler` 导入并转出 `compileRuntimePolicySummary / compilePackPolicySkeleton / getPackPolicyCompilerSkeletonSummary`。
- `modules/pack-runtime-policy.js` 直接调用 `compileRuntimePolicySummary()`，把 runtime policy summary 写入 diagnostics。
- `packs/school-safety/request-compiler.js` 也读取 `getPackPolicyCompilerSkeletonSummary()`，用于 legacy bridge diagnostics。

这说明 `pack-policy-compiler` 当前已经承担“迁移期主链接管标识”的作用，但还没有成为独立业务阶段。

## 2. 当前模块拓扑

当前运行期模块关系可简化为：

```text
Pack declarative assets
  -> legacy bridge: packs/school-safety/request-compiler.js
  -> compiledPackContractBundle / packRuntimePolicy / diagnostics
  -> modules/pack-policy-compiler/index.js 生成部分 summary
  -> PMA-v2 转出 compiler API
  -> AC-v2 读取 compiledPackContractBundle / packRuntimePolicy
  -> RNC-v2 投影 node cards
  -> TR-v2 执行
```

这个拓扑的问题不是 `pack-policy-compiler` 目前做错了，而是它如果被默认保留为长期顶层模块，会让主链从四个主模块变成：

```text
PMA / pack-policy-compiler / AC / RNC / TR
```

这会制造一个不清楚的中间层：它既不像 PMA，因为没有完整请求输入所有权；也不像 AC，因为不产出 active context；更不像 RNC / TR，因为不投影也不执行。

## 3. 当前散模块风险

### 3.1 架构命名会误导后续实现

`pack-policy-compiler` 这个名字听起来像一个长期主链阶段。若继续往其中增加：

- generation obligation summary compile
- admitted fact bridge summary compile
- packKind core summary compile

后续实现者会自然把它当成 PMA 与 AC 之间的新并列层，而不是 PMA 的内部编译组件。

### 3.2 会重复制造“私有编译器”问题

task_127A 要移除的是 Pack 私有编译内核。如果主链再新增长期独立的松散 compiler 模块，虽然不再是 Pack 私有，但仍可能出现：

- PMA 只做浅适配。
- AC 只做组装。
- 真正编译散落在第三个顶层模块。

这样主链仍难以解释“请求期能力到底归谁”。

### 3.3 diagnostics 会变成模块归属的替代品

当前 `pack-policy-compiler` 对 diagnostics 很有价值，但 diagnostics 不能决定架构所有权。一个模块能输出 trace，不等于它应成为长期阶段。

### 3.4 后续迁移成本会增加

如果 generation obligation summary compile 继续写入 `modules/pack-policy-compiler/`，而最终又裁决并回 PMA，则后续还要做一次结构归并。现在先定归属，可以避免迁移过程中继续长出新主模块。

## 4. 终局模块职责边界

### 4.1 PMA-v2 正式职责

PMA-v2 是请求期入口与 Pack policy 编译入口。它负责把前端请求、active pack、Pack 声明式资产和事实快照编译成主链可消费的请求期 policy envelope。

PMA-v2 应负责：

- `normalizeRequest`
- `resolvePackSelection`
- `buildRequestAdaptationV2`
- `buildStrategyEnvelope`
- `buildFactAdmissionSnapshot`
- `compilePackPolicy`
- `compilePackKindCoreSummary`
- `compileRuntimePolicySummary`
- `compileGenerationObligationSummary`
- `compileValidationObligationSummary`
- `compileFactAdmissionBridgeSummary`
- `buildManagedRequestV2`
- 输出 policy compile diagnostics

PMA-v2 不负责：

- 执行 node。
- 直接构造 TR prompt。
- 判断 checker / repair 的具体执行结果。
- 写 School 主题语义。
- 读取 Pack 私有 JS 编译器作为主判来源。

建议终局结构：

```text
modules/pma-v2/
  index.js
  normalize-request.js
  resolve-pack-selection.js
  build-request-adaptation.js
  build-strategy-envelope.js
  build-fact-admission-snapshot.js
  build-managed-request-v2.js
  compile-pack-policy.js
  compile-pack-kind-core-summary.js
  compile-runtime-policy-summary.js
  compile-generation-obligation-summary.js
  compile-validation-obligation-summary.js
  compile-fact-admission-bridge-summary.js
  build-policy-compile-diagnostics.js
```

文件名可以在实现时调整，但结构原则固定：这类能力归入 `modules/pma-v2/`，不继续新增并列顶层模块。

### 4.2 AC-v2 正式职责

AC-v2 是 active context 组装层。它消费 PMA-v2 的 request policy envelope，生成运行期 active context。

AC-v2 应负责：

- 对 PMA 输出的 packSelection、requestAdaptation、policy summaries 做一致性检查。
- 组装 `runtimePlan`。
- 对齐 generation obligations 与 validation obligations 的来源。
- 整合 admitted facts、fact requirements、delivery decision。
- 暴露 active context diagnostics。

AC-v2 不负责：

- 重新选择 Pack。
- 重新解释前端请求。
- 直接读取 Pack 私有 compiler。
- 把 Pack 资产重新编译成另一套主判结果。
- 生成 node card。

### 4.3 RNC-v2 正式职责

RNC-v2 是 node card 投影层。它消费 active context，投影成 TR 可执行节点卡。

RNC-v2 应负责：

- `firstDraftCard`
- `draftCheckCard`
- `repairCard`
- `finisherCard`
- card sourceRefs 与 diagnostics
- 兼容期少量 legacy projection，但必须可见

RNC-v2 不负责：

- Pack policy compile。
- generation obligation 主判编译。
- admitted fact 事实准入。
- repair 策略决策。
- 业务语义补写。

### 4.4 TR-v2 正式职责

TR-v2 是执行层。它只消费 RNC-v2 节点卡，并执行：

- first draft
- draft check
- repair
- finisher
- runtime diagnostics

TR-v2 不负责：

- 选择 Pack。
- 编译 Pack policy。
- 解释 School 或其他 Pack 业务语义。
- 自行决定 repair mode、timeout、budget、blocking issue。
- 读取 `compiledPackContractBundle` 作为主判来源。

### 4.5 Pack 正式职责

Pack 是声明式资产层。它负责提供：

- source authority contract
- core rule pack
- theme contracts
- audience contracts
- validationPolicy
- repairPolicy
- runtimePolicy
- promptAssemblyPolicy
- fact admission policy
- alias / mapping / compatibility declarations
- source materials

Pack 不负责：

- 私有 request compiler。
- 私有 compiledGenerationTaskPlan 生成器。
- 私有 compiledPackContractBundle 生成器。
- 私有 node execution profile 生成器。
- 私有 admitted fact bridge。

## 5. pack-policy-compiler 终局归属裁决

正式裁决：

```json
{
  "module": "modules/pack-policy-compiler",
  "currentStatus": "migration_scaffold",
  "longTermTopLevelModule": false,
  "finalOwner": "modules/pma-v2",
  "mergeTarget": "pma_v2_internal_pack_policy_compile",
  "allowedDuringMigration": true,
  "newTopLevelResponsibilitiesAllowed": false
}
```

原因：

1. 它处理的是请求期 Pack policy 编译，不是执行期能力。
2. 它需要依赖 `packSelection / requestAdaptation / factAdmissionSnapshot`，这些对象都由 PMA-v2 负责产生。
3. 它的输出应进入 `managedRequestV2` 或 PMA policy envelope，再交给 AC-v2 组装 active context。
4. 如果长期独立，会让主链多出不必要的第五个主阶段。

因此，`modules/pack-policy-compiler/` 当前可以保留为迁移期承接层，但后续新增编译职责应优先写入 `modules/pma-v2/`。如果短期仍需保持现有 import 路径，应让 `modules/pack-policy-compiler/index.js` 逐步变成兼容 re-export，而不是继续成为真实实现中心。

## 6. 各编译职责最终归属表

| 编译职责 | 当前归属 | 终局归属 | 是否主链正式能力 | 是否允许独立顶层模块 | 迁移优先级 |
|---|---|---|---|---|---|
| policy authority load | `pack-policy-compiler` skeleton / legacy bridge diagnostics | PMA-v2 | 是 | 否 | P0 |
| pack selection | PMA-v2 / 旧 PMA | PMA-v2 | 是 | 否 | P0 |
| request adaptation | PMA-v2 / Pack adapter | PMA-v2 消费 Pack schema | 是 | 否 | P0 |
| packKind core summary compile | `pack-policy-compiler` pending / legacy bridge | PMA-v2 | 是 | 否 | P0 |
| scene/window compile | legacy bridge | PMA-v2 编译摘要，AC-v2 组装 active context | 是 | 否 | P0 |
| runtime policy summary compile | `pack-policy-compiler` active / `pack-runtime-policy.js` 调用 | PMA-v2 | 是 | 否 | P0 |
| generation obligation summary compile | `pack-policy-compiler` pending / AC-v2 从旧 bundle 派生 | PMA-v2 编译摘要，AC-v2 组装正式 obligations | 是 | 否 | P0 |
| validation obligation summary compile | AC-v2 从旧 bundle 派生 | PMA-v2 编译摘要，AC-v2 组装正式 obligations | 是 | 否 | P0 |
| admitted fact bridge summary compile | `pack-policy-compiler` pending / factAdmissionSnapshot | PMA-v2 编译三层状态摘要，AC-v2 组装 admittedFacts | 是 | 否 | P0 |
| compiledGenerationTaskPlan | legacy bridge | 退为兼容投影；终局主判为 AC-v2 `runtimePlan.generationObligations` | 兼容期是，终局否 | 否 | P0 |
| compiledPackContractBundle | legacy bridge / RNC 兼容输入 | 退为兼容投影；终局主判为 PMA policy envelope + AC-v2 activeContext | 兼容期是，终局否 | 否 | P0 |
| compiledNodeExecutionProfileBundle | legacy bridge | RNC-v2 card projection diagnostics | 是 | 否 | P1 |
| node card 输入编译 | RNC-v2 | RNC-v2 | 是 | 否 | P0 |
| prompt payload / model message compile | TR-v2 | TR-v2 | 是 | 否 | P1 |
| checker / repair / finisher 执行 | TR-v2 | TR-v2 | 是 | 否 | P1 |
| Pack rule / policy / contract declaration | Pack | Pack | 不是主链能力 | 不适用 | P0 |

## 7. 哪些能力应放回 PMA-v2

以下能力本质是 PMA-v2 内部编译能力：

1. Pack policy authority summary compile。
2. packKind core summary compile。
3. runtime policy summary compile。
4. generation obligation summary compile。
5. validation obligation summary compile。
6. admitted fact bridge summary compile。
7. policy compile diagnostics。
8. legacy bridge residual responsibility diagnostics。

这些能力共同特点：

- 都发生在 node card 投影前。
- 都需要请求输入、Pack selection 和 active pack policy。
- 都服务于 active context 组装。
- 都不能由 TR 执行期再推断。

建议并回路径：

```text
modules/pma-v2/compile-pack-policy.js
modules/pma-v2/compile-pack-kind-core-summary.js
modules/pma-v2/compile-runtime-policy-summary.js
modules/pma-v2/compile-generation-obligation-summary.js
modules/pma-v2/compile-validation-obligation-summary.js
modules/pma-v2/compile-fact-admission-bridge-summary.js
modules/pma-v2/build-policy-compile-diagnostics.js
```

短期兼容建议：

```text
modules/pack-policy-compiler/index.js
  -> 只 re-export modules/pma-v2/* 的实现
  -> 标记 migration_scaffold
  -> 不新增真实职责
```

## 8. 哪些能力不应放回 PMA-v2

### 8.1 可以独立存在的全局基础设施

以下可以作为主链基础设施保留，但它们不是运行期阶段模块：

| 基础设施 | 允许独立原因 |
|---|---|
| pack registry / capability registry | 负责发现与加载 Pack 资产，不做请求期业务编译。 |
| `modules/runtime-contracts` | 提供通用 contract shape / projection helper。 |
| `modules/pack-runtime-policy.js` | 可保留为纯 reader / resolver / diagnostics helper，但不应拥有 request-scoped compile 主流程。 |
| provider / fact resolver interface | 负责事实源接入和结构化结果，不决定 Pack 业务语义。 |
| diagnostics / redaction utilities | 跨 PMA / AC / RNC / TR 共用。 |

注意：全局基础设施可以独立，但不能演化成新的业务阶段。

### 8.2 应留给 AC-v2 的能力

AC-v2 应保留：

- active context 组装。
- obligations source alignment。
- fact requirements 与 admittedFacts 组合。
- runtimePlan consistency diagnostics。
- delivery decision 汇总。

AC-v2 不应负责 Pack policy authority load，也不应重新编译 Pack 资产。

### 8.3 应留给 RNC-v2 的能力

RNC-v2 应保留：

- 将 active context 投影为节点卡。
- card-level diagnostics。
- legacy card compatibility projection。

RNC-v2 不应负责请求期 Pack policy 编译。

### 8.4 应留给 TR-v2 的能力

TR-v2 应保留：

- 节点执行。
- prompt payload / model message 构建。
- draft check / repair / finisher executor。
- runtime diagnostics。

TR-v2 不应新增 Pack policy compile 或业务语义判断。

## 9. 并回 PMA-v2 的门槛

`modules/pack-policy-compiler/` 可以并回 PMA-v2，需要满足以下条件：

| 门槛 | 判定标准 |
|---|---|
| 职责范围成熟 | `policy_authority_load`、`pack_kind_core_summary_compile`、`runtime_policy_summary_compile`、`generation_obligation_summary_compile`、`fact_admission_summary_compile` 均可从 PMA-v2 入口调用。 |
| bridge 残留可控 | legacy bridge 只剩兼容投影和旧测试读取，不再承担 P0 编译职责；`pendingMigrationResponsibilities` 不能再包含 P0 主判职责。 |
| diagnostics 可见 | PMA 输出中可见 compiler owner、authority trace、legacy bridge hit、sourceRefs、missing policy reason。 |
| 脱离 School 私有语义 | 编译函数无 School 主题、学段、动作点、天气专用分支；School 语义只来自 Pack 声明式资产。 |
| 稳定主链入口 | `prepareManagedRequestV2()` 或明确的 PMA-v2 compile API 能稳定返回 policy envelope。 |
| 调用方向正确 | AC / RNC / TR 不直接 import `modules/pack-policy-compiler/`；若旧路径存在，只通过兼容 re-export。 |
| 测试覆盖 | 有专项测试证明 PMA-v2 可加载并输出 policy summaries，且无 Pack 私有 compiler 主判依赖。 |

并回后的健康形态：

```text
modules/pma-v2/* 是真实实现
modules/pack-policy-compiler/index.js 仅短期 re-export
后续删除 re-export，不再保留该顶层目录
```

## 10. 推荐实施顺序

本轮推荐先完成结构裁决，再继续迁 generation obligation summary compile。

原因：

1. generation obligation summary 是 P0 编译职责，一旦写进独立顶层模块，后续迁移成本会增加。
2. 当前 `pack-policy-compiler` 已经出现长期模块化倾向，应先明确它只是迁移期承接。
3. PMA-v2 是请求期入口，后续编译职责应从一开始就进入 PMA-v2 命名空间。

建议后续任务顺序：

1. Ampere 任务 130A：把 generation obligation summary compile 写入 `modules/pma-v2/compile-generation-obligation-summary.js`，`modules/pack-policy-compiler` 只做兼容导出。
2. Ampere 任务 130B：把 runtime policy summary compile 从 `modules/pack-policy-compiler` 迁到 `modules/pma-v2/compile-runtime-policy-summary.js`，调整 `pack-runtime-policy.js` 的调用方向或改为接收 PMA 产物。
3. Ampere 任务 130C：把 admitted fact bridge summary compile 写入 PMA-v2，并让 AC-v2 消费摘要组装 admittedFacts。
4. Ampere 任务 130D：AC-v2 改为消费 PMA policy envelope，不再以 `compiledPackContractBundle` 为主输入。
5. Ampere 任务 130E：RNC-v2 去掉对 `compiledPackContractBundle` 的主输入依赖，只保留兼容字段。
6. Tracewatch：按 PMA policy envelope、AC active context、RNC node card、TR payload 四层复验 sourceRefs。

## 11. 后续禁止项

从本裁决起，后续任务不得：

- 把 `modules/pack-policy-compiler/` 当成长期主链阶段继续扩展。
- 新增并列顶层 `*-compiler` 模块承接请求期能力。
- 让 AC-v2 重新读取 Pack 私有 compiler。
- 让 RNC-v2 或 TR-v2 编译 Pack policy。
- 让 `request-compiler.js` 新增任何核心编译职责。
- 用 diagnostics 字段存在来证明模块归属合理。

## 12. 最终结论

当前 `modules/pack-policy-compiler/` 的存在是合理的迁移过渡，但它不应成为长期模块。TAD OS 主链的长期稳定结构应是：

```text
PMA-v2：请求期归一、Pack 选择、Pack policy 编译、policy envelope
AC-v2：active context 组装与一致性诊断
RNC-v2：node card 投影
TR-v2：节点执行
Pack：声明式业务资产与 policy
```

下一步可以继续迁 generation obligation summary compile，但应直接进入 PMA-v2 归属结构，而不是继续加重 `modules/pack-policy-compiler/` 的长期存在感。
