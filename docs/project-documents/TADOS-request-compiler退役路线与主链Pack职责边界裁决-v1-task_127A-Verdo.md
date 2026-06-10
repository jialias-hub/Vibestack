# TADOS request-compiler 退役路线与主链 Pack 职责边界裁决 v1

任务号：task_127A  
负责人：Verdo  
日期：2026-04-30  
任务性质：架构裁决与迁移路线设计，不改运行时代码

## 0. 裁决摘要

当前 TAD OS 运行期还没有达到“主链通用编译器 + Pack 声明式资产”的目标状态。School Pack 已经开始把 1530 定义权威集中到：

- `packs/school-safety/manual-rules/school-safety-1530-core-rule-pack.v2.json`
- `packs/school-safety/manual-rules/school-safety-1530-source-authority-contract.v1.json`

但这只解决了“谁说了算”的一部分问题，没有解决“谁来编译”的问题。

正式裁决如下：

1. `packs/school-safety/request-compiler.js` 当前承担核心请求期编译职责，不能被视为未来 Pack 正式能力。
2. 它应从现在起定性为 `legacy bridge`，只能服务兼容、诊断和过渡，不得继续新增核心编译职责。
3. 主链目标链路必须是 `PMA -> AC -> RNC -> TR`，其中主链负责通用编译、通用投影和通用执行。
4. Pack 只能提供声明式规则资产、来源合同、派生配置和 Pack policy，不得再提供私有核心编译器。
5. 后续实现应优先迁移编译所有权，而不是继续修 School 私有编译器。

一句可执行口径：

> 主链可以读取 Pack 声明式资产并编译运行产物，但不能依赖 Pack 私有 JS 编译器来产出核心 `compiledGenerationTaskPlan / compiledPackContractBundle / node execution profile`。

## 1. 为什么现在必须裁决

task_124P 已确认 1m / 5m / 30m 的定义源分散在手工规则、profile、expression contract、business prompt 与策略默认值中，并提出 `1530PackKindCorePolicy` 作为核心定义源。

本轮进一步确认：即使定义权威开始统一，如果运行期仍由 `packs/school-safety/request-compiler.js` 编译核心运行产物，主链仍只是外壳。

这会带来四个长期问题：

1. 每个新 Pack 都可能被迫实现自己的私有编译器。
2. 主链无法用统一方式治理 request adaptation、fact admission、obligation、runtime policy 和 node card。
3. 业务语义污染会藏在 Pack 私有函数里，静态审计难度变高。
4. Tracewatch 无法用统一字段复验跨 Pack 链路，只能按每个 Pack 的私有产物猜测。

本轮不做：

- 不改 runtime 主链代码。
- 不改 TR / checker / repair / finisher。
- 不切正式流量。
- 不做 School 业务补丁。
- 不继续给 `request-compiler.js` 增加新核心能力。

通过标准：

- 能说明当前架构错在哪里。
- 能说明当前 PMA / AC / RNC / TR 与 `request-compiler` 的真实关系。
- 能定义 Pack 与主链的目标职责边界。
- 能给出 `request-compiler` 的过渡身份和退役路线。
- 能直接拆成后续 Ampere 实施任务。

## 2. 现状诊断

### 2.1 request-compiler 当前实际职责

`packs/school-safety/request-compiler.js` 当前不是普通 Pack 资产读取器，而是 School 运行期核心编译器。

已确认它承担以下职责：

| 职责 | 当前位置 | 说明 |
|---|---|---|
| Pack 规则与 profile 读取 | `request-compiler.js:3-16` | 直接读取 profile、expression contract、core rule pack、source authority、v2 theme contract，并调用 DPF School 专用编译器。 |
| packKind 与业务 prompt 选择 | `compileSchoolRequestContext` 内部 | 产出 `businessPromptTemplateSelection`、`generationPlan`。 |
| 受众、时间、地区准入 | `compileSchoolRequestContext` 内部 | 产出 `audience`、`time`、`prepareAdmission`、`localityRuleChainContract`。 |
| 主题推荐与场景编译 | `compileSchoolRequestContext` 内部 | 产出 `themeRecommendationPlan`、`packSelection`、`sceneBundle`。 |
| draft-check / finisher / readiness 合同选择 | `request-compiler.js:6875-6891` | 基于 `packKind + lockedTheme` 选择 `draftCheckContract / productionFinisherPolicy / productionReadinessPolicy`。 |
| 生成任务书编译 | `request-compiler.js:6892-6906` | 产出 `compiledGenerationTaskPlan`。 |
| Pack runtime policy 编译 | `request-compiler.js:6907-6922` | 产出 `packRuntimePolicy` 与 diagnostics。 |
| Pack contract bundle 编译 | `request-compiler.js:6923-6934` | 产出 `compiledPackContractBundle`。 |
| node execution profile 编译 | `request-compiler.js:5493-5504` | 产出 `compiledNodeExecutionProfileBundle`。 |
| admitted fact / weather bridge | `request-compiler.js:3312-3613` 等 | 当前 weather 作为 admitted fact 首批样本，但编译逻辑仍在 Pack 私有编译器内。 |
| 对外导出核心编译接口 | `request-compiler.js:6992-7010` | 导出 `compileRequestContext`、`buildCompiledPackContractBundle`、`buildCompiledGenerationTaskPlanBridge` 等。 |

这些职责已经超过 Pack 声明式资产范围，实际覆盖了主链请求期编译的核心工作。

### 2.2 PMA-v2 当前真实职责

`modules/pma-v2/index.js` 当前执行：

- `normalizeRequest`
- `resolvePackSelection`
- `buildRequestAdaptationV2`
- `buildStrategyEnvelope`
- `buildFactAdmissionSnapshot`
- `buildManagedRequestV2`

这是正确方向，但它仍偏轻。它尚未拥有完整的通用编译能力，尤其没有正式产出：

- scene/window 编译结果
- generation obligation 编译结果
- validation obligation 编译结果
- runtime policy 编译结果
- node card 输入所需的完整 contract bundle

### 2.3 AC-v2 当前真实职责

`modules/active-context-v2/index.js` 当前主要从 `compiledPackContractBundle` 和 `packRuntimePolicy` 派生 active context：

- `buildGenerationObligations({ compiledPackContractBundle })`
- `buildValidationObligations({ compiledPackContractBundle })`
- `buildPromptMaterialPlan({ packRuntimePolicy })`
- `buildFactRequirements({ compiledPackContractBundle })`

这说明 AC-v2 更像“主链 active context 投影器”，不是完整编译器。它的关键输入仍来自 `request-compiler` 已编译好的 bundle。

### 2.4 RNC-v2 当前真实职责

`modules/rnc-v2/index.js` 当前根据 `activeContextV2` 和 `compiledPackContractBundle` 构造：

- `firstDraftCard`
- `draftCheckCard`
- `repairCard`
- `finisherCard`

这是 RNC 应有方向：把 active context 投影成节点卡。  
但它仍依赖上游 bundle，不能独立解决“谁编译 bundle”的问题。

### 2.5 TR-v2 当前真实职责

`modules/tr-v2/*` 当前主要做 shadow 执行、prompt payload 构建、诊断统计和模型消息准备。它不应拥有 Pack 业务编译能力，这个方向是正确的。

但由于上游 bundle 仍来自 School Pack 私有编译器，TR-v2 只是避免了自己编译业务语义，并没有证明主链整体已经通用。

### 2.6 旧主链仍然如何依赖 request-compiler

当前旧主链仍有多个入口直接或间接依赖 active request compiler：

| 文件 | 当前依赖 | 说明 |
|---|---|---|
| `modules/pma/recommendation-engine.js:165-214` | `getPmaRequestCompiler().compileRequestContext()` | PMA 推荐期会调用 Pack 私有编译器补全 `compiledRequestContext`。 |
| `modules/pma/recommendation-engine.js:867-901` | `compileRequestContext / getCompiledRequestArtifacts / attachCompiledRequestContext` | 推荐输入适配阶段直接把 Pack 编译产物挂入 `packRuntime`。 |
| `modules/pma/managed-request-builder.js:154-197` | 检查 `packRuntime.compiledRequestContext` | 管理请求构建仍把编译完整性建立在 Pack 编译产物上。 |
| `modules/tr/llm-handoff-builder.js:208-227` | `buildCompiledGenerationTaskPlanBridge()` | TR handoff 缺桥时会回调 active request compiler。 |
| `modules/tr/orchestrator.js:849-915` | v2 shadow 需要 `compiledPackContractBundle` | v2 shadow 没有 bundle 就失败，bundle 当前来自旧编译链。 |
| `modules/tr/pack-registry.js:114-120` | fallback 到 pack root `request-compiler.js` | 即使 manifest 不声明 `requestCompiler`，主链仍会隐式加载 Pack 根目录私有编译器。 |

因此当前真实链路是：

```text
Pack 私有编译器
  -> compiledRequestContext / compiledPackContractBundle / compiledGenerationTaskPlan
  -> PMA / AC-v2 / RNC-v2 消费
  -> TR / TR-v2 执行
```

而不是目标中的：

```text
PMA -> AC -> RNC -> TR
```

## 3. 错误根因

### 3.1 Pack 私有编译器破坏主链所有权

Pack 的职责是声明：

- 业务规则资产
- 来源合同
- 场景、主题、受众、动作点、事实准入的声明式合同
- validation / repair / runtime policy
- 资产之间的引用关系和权威级别

主链的职责是：

- 加载 active pack
- 解释前端请求
- 选择 Pack 与 policy
- 编译 active context
- 投影 node card
- 执行 TR / checker / repair / finisher
- 记录诊断与 trace

当 Pack 内存在 `request-compiler.js` 并产出核心运行工件时，Pack 不再只是资产提供方，而是在运行时拥有了主链编译权。

### 3.2 “消费 Pack 规则”和“依赖 Pack 私有编译器”不是一回事

正确模式：

```text
Pack 提供 JSON / policy / contract / source authority
主链通用 compiler 读取这些声明式资产
主链产出 compiled active context 与 node cards
```

错误模式：

```text
Pack 提供 JavaScript 编译器
主链调用 Pack 函数获得 task plan / bundle / runtime policy
主链只负责传递和执行
```

当前 School Pack 接近第二种模式。

这会让主链看起来 pack-neutral，但核心判断实际藏在 Pack 私有逻辑里。只要这个依赖存在，新业务接入时就可能复制同样模式：每个 Pack 都写一个自己的 `request-compiler`，主链最终变成多个私有 runtime 的调用壳。

### 3.3 历史结论需要重新定性

历史任务中曾多次把 `request-compiler` 写成 Pack 编译层，这是当时推进 School 链路可运行的过渡选择。task_127A 后，该定性必须调整：

- 过去：`request-compiler` 是 School Pack 编译实现点。
- 现在：`request-compiler` 是 legacy bridge。
- 未来：Pack 不再提供私有核心编译器。

这不是否定旧实现价值，而是明确它不能成为 TAD OS 通用架构的长期形态。

## 4. Pack / 主链职责边界裁决

### 4.1 Pack 可以拥有的对象

Pack 可以提供：

| 对象 | 允许原因 | 形式 |
|---|---|---|
| `sourceAuthorityContract` | 说明规则来源、权威级别和禁止作为 runtime authority 的资产 | JSON |
| `coreRulePack` | 定义 packKind、sceneWindow、duration、structure、audience、length 等核心业务规则 | JSON |
| `themeContract` | 定义主题准入、动作点、受众边界、事实依赖和 repair patch 范围 | JSON |
| `validationPolicy` | 定义检查类型、严重级别、证据槽、阻断规则 | JSON / policy object |
| `repairPolicy` | 定义 repair 准入、模式、预算、失败策略、允许 patch 操作 | JSON / policy object |
| `runtimePolicy` | 定义模型预算、timeout、prompt assembly、finisher、failure policy | JSON / policy object |
| `alias / mapping / locale rule` | 提供 Pack 内部术语和旧值兼容映射 | JSON |
| `source materials` | DKB 证据与离线审计材料 | 文件资产 |

Pack 不可以提供：

| 对象 | 禁止原因 |
|---|---|
| 私有核心 request compiler | 会夺走主链编译所有权 |
| 私有 compiledGenerationTaskPlan 生成器 | 会让 generation obligation 真相源不可通用治理 |
| 私有 compiledPackContractBundle 生成器 | 会让 AC / RNC 依赖 Pack 函数产物 |
| 私有 node execution profile 生成器 | 会把 TR 执行策略绑定到 Pack JS 逻辑 |
| 私有 fact admission bridge 生成器 | 会让天气、属地、节假日等事实桥各自实现 |
| 私有 fallback / default 编译逻辑 | 会重新引入倾向性默认路径 |

### 4.2 主链必须拥有的通用能力

目标主链必须拥有以下通用编译能力：

| 能力 | 归属 | 输入 | 输出 |
|---|---|---|---|
| pack selection | PMA | 前端请求、Pack registry、recommendationPolicy | `packSelection` |
| request adaptation | PMA | 前端请求、active pack adapter schema | `requestAdaptation` |
| scene/window 编译 | AC 或主链 compiler helper | Pack `sceneWindowContract`、请求时间/场景 | active scene/window contract |
| generation obligation 编译 | AC 或主链 compiler helper | Pack theme/action contracts、audience、fact admission | `generationObligations` |
| validation obligation 编译 | AC 或主链 compiler helper | Pack validationPolicy、required point contract | `validationObligations` |
| admitted fact bridge | AC 或主链 compiler helper | provider admission、compiled admission、task usage | `admittedFacts` |
| runtime policy 编译 | AC 或主链 compiler helper | PackRuntimePolicy 声明 | normalized runtime policy |
| node card 输入编译 | RNC | activeContext、policy、obligations | firstDraft / draftCheck / repair / finisher cards |
| TR 执行 | TR | node cards | draft / check / repair / final |

主链可以有 Pack-specific adapter schema，但不能要求 Pack 提供 Pack-specific compiler。

### 4.3 正确目标链路

目标链路应为：

```text
前端请求
  -> PMA: normalize / pack selection / request adaptation / fact admission snapshot
  -> AC: load pack declarative assets / compile active context / obligations / policies / admitted facts
  -> RNC: project firstDraftCard / draftCheckCard / repairCard / finisherCard
  -> TR: execute cards without owning business rules
```

其中：

- Pack 只提供声明式资产。
- 主链 compiler 只解释 schema，不写 School 具体内容。
- RNC 只投影，不补业务语义。
- TR 只执行，不判断 School 主题、受众、动作点或 repair 策略。

## 5. request-compiler 过渡定性

### 5.1 正式身份

`packs/school-safety/request-compiler.js` 从 task_127A 起定性为：

```json
{
  "component": "packs/school-safety/request-compiler.js",
  "status": "legacy_bridge",
  "futureCapability": false,
  "newCoreCompileAllowed": false,
  "targetRetirement": "after_mainline_compiler_owns_compiled_pack_contract_bundle"
}
```

### 5.2 暂时允许保留的职责

在迁移完成前，它可以暂时保留：

| 允许保留 | 条件 |
|---|---|
| 旧输入兼容读取 | 必须标记 legacy compatibility，不得成为新路径权威 |
| 旧 compiled 字段桥接 | 只为旧 PMA / TR 链路持续运行服务 |
| source authority summary 透传 | 仅在主链尚未接管前保留 |
| 旧产物诊断 | 必须显式输出 `legacy bridge used` 类诊断 |
| 对旧测试夹具的兼容 | 不得扩展为新业务能力 |

### 5.3 必须冻结的职责

以下职责必须冻结，不得继续新增：

- 新 packKind 编译规则。
- 新 theme / audience / grade / locality / weather 业务逻辑。
- 新 required point 或 obligation 主判逻辑。
- 新 repair mode / repair route / budget 策略。
- 新 node execution profile 生成逻辑。
- 新 fallback / default / first available 合同选择。
- 新 prompt assembly 或 finisher 业务补写逻辑。

### 5.4 必须迁出的职责

| 必迁职责 | 正确归属 |
|---|---|
| `businessPromptTemplateSelection` | Pack 声明式 prompt asset policy + 主链 promptAssemblyPolicy 编译 |
| `generationPlan` | 主链 active context 编译 |
| `themeRecommendationPlan` | PMA recommendationPolicy 执行与诊断 |
| `sceneBundle` | AC scene/window compiler |
| `draftCheckContract` 选择 | AC validationPolicy / obligation compiler |
| `productionFinisherPolicy` 选择 | AC / RNC finisherPolicy 投影 |
| `compiledGenerationTaskPlan` | AC generation obligation compiler |
| `effectiveRequiredPointObligationContract` | AC obligation compiler |
| `restrictedPartialRepairContract` | Pack repairPolicy 声明 + AC 编译 + RNC repairCard 投影 |
| `compiledPackContractBundle` | 主链 contract bundle compiler |
| `compiledNodeExecutionProfileBundle` | RNC node card projection |
| `buildCompiledGenerationTaskPlanBridge` | 主链 admitted fact bridge |
| `buildSchoolPackRuntimePolicyView` | 主链 PackRuntimePolicy compiler |

## 6. 职责迁移对照表

| 当前职责 | 当前归属 | 正确归属 | 是否迁移 | 优先级 |
|---|---|---|---|---|
| Pack 资产读取 | `request-compiler` + pack registry | Pack registry / asset loader | 部分迁移 | P1 |
| 前端 School 输入归一 | `request-adapter` + `request-compiler` | PMA adapter layer | 是 | P0 |
| packKind 推断 | `request-compiler` | PMA recommendationPolicy + AC 编译 | 是 | P0 |
| scene/window 绑定 | `request-compiler` | AC sceneWindow compiler | 是 | P0 |
| 主题选择计划 | `request-compiler` | PMA recommendationPolicy | 是 | P0 |
| generation task plan | `request-compiler` | AC generation obligation compiler | 是 | P0 |
| required point obligation | `request-compiler` | AC obligation compiler | 是 | P0 |
| admitted fact bridge | `request-compiler` | 主链 fact admission bridge | 是 | P0 |
| validation policy bundle | `request-compiler` | AC validationPolicy compiler + RNC draftCheckCard | 是 | P0 |
| repair policy bundle | `request-compiler` | AC repairPolicy compiler + RNC repairCard | 是 | P0 |
| runtime policy | `request-compiler` | 主链 PackRuntimePolicy compiler | 是 | P1 |
| node execution profile | `request-compiler` | RNC card projection | 是 | P1 |
| 旧字段 attach | `request-compiler` | legacy bridge | 暂留 | P2 |
| 旧测试兼容 | `request-compiler` | legacy bridge | 暂留 | P2 |
| Pack 私有 compiler capability | `pack-registry` fallback | 不应存在 | 删除 | P0 |

## 7. 分阶段迁移路线

### 7.1 第一阶段：冻结阶段

目标：阻止 `request-compiler` 继续长成新主链。

必须做：

1. 将 `request-compiler.js` 标记为 `legacy_bridge`。
2. 禁止新增核心编译能力。
3. 在 diagnostics 中显式标记：
   - `legacyPackPrivateCompilerUsed=true`
   - `compilerOwnership=pack_legacy_bridge`
   - `compiledBundleOwner=pack_legacy_bridge`
4. `pack-registry` 对 pack root `request-compiler.js` 的隐式 fallback 标为 legacy。
5. 新任务不得再要求 Ampere 往 `request-compiler.js` 增加业务编译能力。

风险：

- 旧链路仍会继续依赖它。
- 诊断会暴露当前混合态，但不会立即改变输出。

验收：

- 无正式输出变化。
- 每次命中 Pack 私有编译器都有诊断。
- 新增核心逻辑的 PR 必须被拒绝或改到主链 compiler 任务。

### 7.2 第二阶段：主链接管阶段

目标：由主链产出标准 `compiledPackContractBundle`。

必须做：

1. 新增主链通用 Pack policy / request compiler，归属 `modules/*`，不放在 `packs/*`。
2. 主链读取 Pack 声明式资产：
   - `coreRulePack`
   - `sourceAuthorityContract`
   - theme contracts
   - validationPolicy
   - repairPolicy
   - runtimePolicy
   - promptAssemblyPolicy
3. 主链统一编译：
   - scene/window
   - generation obligations
   - validation obligations
   - admitted facts
   - failure / repair / runtime policy
4. AC-v2 改为消费主链编译产物，不再要求 School `request-compiler` 先产出 bundle。
5. RNC-v2 继续只做 card projection。

风险：

- 需要明确旧 bundle 字段与新 active context 字段的一一映射。
- 需要避免为了兼容旧字段，把旧字段重新变成主判来源。

验收：

- `compiledPackContractBundle.ownerLayer=mainline_compiler`。
- AC-v2 无需 Pack 私有 compiler 也能构建 active context。
- RNC-v2 cards 的 sourceRefs 不再指向 `packs/school-safety/request-compiler.js`。
- Tracewatch 能分层看到 `pack asset -> mainline compile -> active context -> node card`。

### 7.3 第三阶段：Pack 降级阶段

目标：Pack 退回声明式资产层。

必须做：

1. `request-compiler.js` 不再是新链路主输入。
2. 它只保留旧输入 adapter、旧字段转换、旧测试兼容。
3. School Pack 的新规则全部放在 JSON / policy / contract / source material 中。
4. PMA / AC / RNC / TR 的新路径不得调用 `compileRequestContext()`。
5. 若旧链路仍调用，必须输出 legacy diagnostic。

风险：

- 部分历史测试仍绑定旧产物字段。
- 如果迁移不完整，可能出现新旧字段并行主判。

验收：

- 新正式路径不读取 Pack 私有 compiler。
- 旧路径读取只作为 compatibility path。
- `legacyCompatibilityPath=false` 不能再被用来替代合同覆盖诊断。

### 7.4 第四阶段：退役阶段

目标：移除 Pack 私有核心编译器能力。

必须做：

1. 删除或停用 `pack-registry` 对 pack root `request-compiler.js` 的隐式 fallback。
2. manifest 不再允许声明 `requestCompiler` 作为 TR / PMA 核心能力。
3. `request-compiler.js` 若保留，只能是离线迁移工具或测试 fixture helper，不得进入正式运行链。
4. 删除旧 `compileRequestContext / buildCompiledGenerationTaskPlanBridge / buildCompiledPackContractBundle` 正式入口。

风险：

- 必须先完成旧 API / 测试夹具迁移，否则会造成大量断链。

验收：

- 全链路 grep / runtime trace 无正式路径命中 `packs/*/request-compiler.js`。
- 新 Pack 接入只需要声明 assets / policy / contracts，不需要写私有 compiler。
- Tracewatch 可按统一字段复验任意 Pack。

## 8. 后续任务拆分建议

### Ampere Task A：legacy bridge 诊断与冻结

改动目标：

- `modules/tr/pack-registry.js`
- `modules/pma/recommendation-engine.js`
- `packs/school-safety/request-compiler.js`

实施内容：

- 标记 `request-compiler` 使用诊断。
- 禁止静默 fallback。
- 不改变正式输出。

### Ampere Task B：主链 Pack policy compiler 骨架

改动目标：

- 新增 `modules/pack-policy-compiler/*` 或并入 AC-v2 旁路 helper。
- 接入 `coreRulePack` 与 `sourceAuthorityContract`。

实施内容：

- 先只编译 packKind / sceneWindow / length / audience / source authority summary。
- 输出主链 owned compile trace。

### Ampere Task C：generation / validation obligation 接管

改动目标：

- `modules/active-context-v2/*`
- `modules/runtime-contracts/*`
- `modules/rnc-v2/*`

实施内容：

- 从 Pack 声明式合同编译 generation obligations。
- 从同一来源编译 validation obligations。
- 保证 firstDraft 与 draftCheck 义务来源一致。

### Ampere Task D：admitted fact bridge 通用化

改动目标：

- PMA fact admission snapshot
- AC admitted fact bridge
- RNC fact material projection

实施内容：

- provider admitted、compiled admitted、task plan used 三层状态统一进入主链桥。
- weather 只作为首批样本，不保留专项捷径。

### Ampere Task E：RNC / TR 停止读取 Pack 私有编译产物

改动目标：

- `modules/rnc-v2/*`
- `modules/tr-v2/*`
- 旧 TR handoff 兼容读取点

实施内容：

- 新路径只消费 active context 与 node cards。
- 旧 bundle 只作为 legacy fallback 并带诊断。

### Tracewatch 专项复验

固定复验顺序：

1. `request-compiler` 命中诊断专项复验。
2. 主链 compiled bundle owner 专项复验。
3. AC-v2 无 Pack 私有 compiler 复验。
4. RNC-v2 sourceRefs 复验。
5. TR-v2 payload 无 legacy business hint 主判复验。
6. 新 Pack 接入 smoke：不提供 `request-compiler.js` 也能跑到 node card。

## 9. 非目标

本裁决不处理：

- School 具体文本自然度。
- food / traffic / home 等主题动作点细化。
- repair 话术、checker 规则、finisher 行为。
- weekly_5m / holiday_30m 的具体交付质量。
- 正式流量切换。

这些任务必须等主链编译所有权明确后，再按 Pack 合同或执行器任务处理。

## 10. 最终裁决

当前 TAD OS runtime 还不是完整的通用 Pack 执行器。最大缺口不是是否仍有 School 词，而是核心编译所有权仍在 School Pack 私有 `request-compiler.js` 中。

从 task_127A 起：

- `request-compiler.js` 定性为 `legacy bridge`。
- Pack 不再被允许承载私有核心编译器职责。
- 主链必须接管 request adaptation 后的通用编译能力。
- AC / RNC / TR 的 v2 链路必须摆脱对 Pack 私有 bundle 产物的硬依赖。
- 后续 School 修复不得再以增强 `request-compiler.js` 为主路径。

真正的目标不是让 School 私有编译器更强，而是让任何 Pack 只提供声明式合同后，都能被同一条 TAD OS 主链编译、投影和执行。
