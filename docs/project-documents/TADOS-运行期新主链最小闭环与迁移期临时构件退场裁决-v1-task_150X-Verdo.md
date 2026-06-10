# TADOS 运行期新主链最小闭环与迁移期临时构件退场裁决 v1

任务号：task_150X  
负责人：Verdo  
日期：2026-05-01  
任务性质：架构审计与裁决，不改运行时代码

## 0. 一句话裁决

当前运行期新主链的状态应判为：

> 能力已齐，但外围临时构件过多。

它已经具备最小可独立闭环的主要能力：PMA-v2 有中性字段模型，AC-v2 能组装 runtimePlan，RNC-v2 能投影节点卡，TR-v2 已拥有首稿 prompt contract、executable payload、model-facing message contract，`contractRuntimeSnapshot` 也已经独立成 `modules/tr-v2/build-contract-runtime-snapshot.js`。

但它还没有达到“足够短、足够清楚”的目标状态。当前仍有大量迁移期结构围绕主路径存在，包括 `generationTaskPlanSkeleton`、各类 summary、`compatibilityProjection`、`fieldModelTrace`、`readMode / mismatchDiagnostics`、`runtimeExecutionPlan policy bridge`、`residualDependencyPaths`、旧 `compiledGenerationTaskPlan / compiledPackContractBundle` 兼容暴露。这些对象有些需要长期保留为观测，有些必须退场；如果不裁清，它们会把新链变成另一套庞大的治理结构。

正式口径：

> 新链可以进入架构整理阶段，但不能把迁移期 summary、bridge、compatibilityProjection、readMode 和 snapshot 残留都固化为长期接口。下一阶段应“继续拆旧链残留”和“合并/删除迁移期辅助结构”并行，但顺序必须是先保证执行 payload 主路径完整，再降低辅助结构层级。

本轮不做：

- 不改运行时代码。
- 不切正式流量。
- 不改 TR / checker / repair / finisher 正式行为。
- 不新增 School 特判。
- 不删除现有兼容字段。

## 1. 最小闭环定义

### 1.1 什么是最小可独立闭环

运行期新主链的最小可独立闭环定义为：

```text
PMA-v2
  生成中性请求模型、Pack 选择、事实准入、policy / obligation / context 投影
    ↓
AC-v2
  组装 activeContextV2.runtimePlan
    ↓
RNC-v2
  投影 firstDraft / draftCheck / repair / finisher cards
    ↓
TR-v2
  生成 prompt contract、executable payload、model-facing message，并执行节点
    ↓
TR-v2 diagnostics
  输出运行诊断，不反向参与执行决策
```

这个闭环成立的前提：

- 主路径不需要 `request-compiler` 私有编译器。
- 主路径不需要 `compiledGenerationTaskPlan` 作为执行真相源。
- 主路径不需要 `llm-handoff-builder` 拼接 `context_brief + pack_authoring_prompt + legacy plan`。
- 主路径能用中性字段表达 selection / audience / domain / fact / obligation / policy。
- 诊断对象可以存在，但不能决定执行语义。

### 1.2 闭环真正必须的对象

长期主路径真正需要的是：

- `packVariantRef`
- `intentTargetRef`
- `audienceTargetRef`
- `deliveryTargetRef`
- `domainContext`
- `audienceContext`
- `generationObligations`
- `validationObligations`
- `promptMaterialPlan`
- `factRequirements`
- `admittedFacts`
- `validationPolicy`
- `repairPolicy`
- `failurePolicy`
- `latencyProfile`
- `syncRepairPolicy`
- `deliveryDecision`
- RNC-v2 的四张节点卡
- TR-v2 的 `promptContract`
- TR-v2 的 `executablePromptPayload`
- TR-v2 的 `modelMessageContract`

### 1.3 只是迁移期辅助结构的对象

这些对象可以帮助迁移，但不应成为长期主路径：

- `generationTaskPlanSkeleton`
- `compatibilityProjection`
- `fieldModelTrace`
- `readMode`
- `mismatchDiagnostics`
- `residualDependencyPaths`
- `runtimeExecutionPlan policy bridge`
- `legacyTaskPlanComparisonSummary`
- `compiledGenerationTaskPlanCompatibilitySource`
- `contractRuntimeSnapshot` 中的 legacy artifact 容器部分

## 2. 四类对象裁决表

| 对象 | 所在文件 | 当前生成者 | 当前消费者 | 分类 | 为什么这样定性 | 后续是否必须退场 |
|---|---|---|---|---|---|---|
| `packVariantRef` | `modules/pma-v2/build-neutral-context-projection.js`、`build-managed-request-v2.js` | PMA-v2 | RNC、TR-v2、snapshot | 主路径必需对象 | 中性 Pack variant 引用，替代 `packKind` 主路径 | 不退场 |
| `intentTargetRef` | `modules/pma-v2/build-neutral-context-projection.js`、`build-strategy-envelope.js` | PMA-v2 | RNC、TR-v2、snapshot | 主路径必需对象 | 中性意图目标，替代 `themeId` 主路径 | 不退场 |
| `audienceTargetRef` | `modules/pma-v2/build-neutral-context-projection.js`、`build-request-adaptation.js` | PMA-v2 | RNC、TR-v2、snapshot | 主路径必需对象 | 中性受众目标，替代 `audienceMode` 主路径 | 不退场 |
| `domainContext` | `modules/pma-v2/build-neutral-context-projection.js` | PMA-v2 | AC/RNC/TR-v2 | 主路径必需对象 | 承接业务域上下文，不让 `schoolContext` 进入主路径 | 不退场 |
| `audienceContext` | `modules/pma-v2/build-neutral-context-projection.js` | PMA-v2 | AC/RNC/TR-v2 | 主路径必需对象 | 承接受众上下文，但当前仍可由 `schoolContext` 投影 | 不退场；但 `compatibility_school_context_projection` 必须退 |
| `generationObligations` | `modules/active-context-v2/index.js`、`modules/rnc-v2/index.js` | AC-v2 / runtime-contracts | RNC-v2、TR-v2 | 主路径必需对象 | 这是生成义务 payload，不是摘要 | 不退场 |
| `validationObligations` | `modules/active-context-v2/index.js`、`modules/rnc-v2/index.js` | AC-v2 / runtime-contracts | RNC-v2、draftCheckCard | 主路径必需对象 | checker 需要的通用执行合同 | 不退场 |
| `runtimePolicySummary` | `modules/pma-v2/compile-runtime-policy-summary.js` | PMA-v2 | skeleton、handoff diagnostics、runtime plan bridge | 长期观测对象 | 适合做 policy 来源证明和诊断，不应替代 policy payload | 不退场，但不能作为执行 payload |
| `generationObligationSummary` | `modules/pma-v2/compile-generation-obligation-summary.js` | PMA-v2 | skeleton、managed request、diagnostics | 长期观测对象 | 能证明 generation obligation 来源与覆盖，但不是最小执行对象 | 不退场；降为观测 |
| `validationObligationSummary` | `modules/pma-v2/compile-validation-obligation-summary.js` | PMA-v2 | skeleton、diagnostics | 长期观测对象 | 用于来源一致性与覆盖诊断 | 不退场；降为观测 |
| `factAdmissionBridgeSummary` | `modules/pma-v2/compile-fact-admission-bridge-summary.js` | PMA-v2 | skeleton、diagnostics | 长期观测对象 | 证明 provider / compiled / task usage 的事实链状态 | 不退场；不得替代 admittedFacts |
| `expressionBoundarySummary` | `modules/pma-v2/compile-expression-boundary-summary.js` | PMA-v2 | skeleton、RNC 旧 builder | 迁移期临时构件 | 当前摘要仍承接 School 表达边界形状；执行应由通用 policy payload 承接 | 必须退为观测或改为通用 expressionBoundaryPolicy |
| `repairRestrictionSummary` | `modules/pma-v2/compile-repair-restriction-summary.js` | PMA-v2 | skeleton、repair card | 迁移期临时构件 | 当前含 repair 限制摘要和兼容字段；执行应由 repairPolicy / repairCard payload 承接 | 必须退为观测 |
| `executionProfileSummary` | `modules/pma-v2/compile-execution-profile-summary.js` | PMA-v2 | skeleton、RNC 旧 builder | 迁移期临时构件 | 用于替代旧 execution profile 的摘要；终局应由 nodeRuntimePolicy / card payload 表达 | 必须退为观测 |
| `generationTaskPlanSkeleton` | `modules/pma-v2/compile-generation-task-plan-skeleton.js` | PMA-v2 | managed request、RNC old builders、handoff | 迁移期临时构件 | 它是从 legacy task plan 到主链 payload 的过渡索引，不应长期作为执行对象 | 必须退场或改为轻量 diagnostics |
| `contractRuntimeSnapshot` | `modules/tr-v2/build-contract-runtime-snapshot.js` | TR-v2 snapshot builder，经 handoff 调用 | checker、repair、finisher、orchestrator | 迁移期临时构件 | 独立化是进步，但当前仍夹带 cards、legacy artifacts、policy、active context、compiled plan | 必须拆分；长期只留 contract snapshot 的观测层 |
| `runtimeExecutionPlan policy bridge` | `modules/tr-v2/build-runtime-execution-plan-policy-bridge.js` | TR-v2 bridge | handoff、orchestrator、router | 迁移期临时构件 | 以 policy 为主，但仍保留旧 execution plan 形状与 stage shape projection | 必须退场，由 nodeRuntimePolicy / executionPolicy 直接消费 |
| `compatibilityProjection` | `modules/pma-v2/build-neutral-context-projection.js`、`runtime-node-card-compiler/neutral-field-model.js` | PMA-v2 / RNC bridge | RNC、TR-v2、snapshot | 兼容残留对象 | 将 `packKind/themeId/audienceMode/schoolContext` 映射给旧消费者 | 必须退到只读诊断层，不能长期参与选择 |
| `fieldModelTrace` | `modules/pma-v2/build-neutral-context-projection.js`、`runtime-node-card-compiler/neutral-field-model.js` | PMA-v2 / RNC bridge | RNC、snapshot、diagnostics | 长期观测对象 | 可用于证明字段从主链还是兼容投影来 | 可保留，但必须小型化 |
| `residualDependencyPaths` | `modules/tr-v2/build-contract-runtime-snapshot.js`、`build-runtime-execution-plan-policy-bridge.js` | TR-v2 bridge / snapshot | diagnostics | 迁移期临时构件 | 只用于迁移期识别旧依赖 | 必须随着旧依赖清零而删除 |
| `readMode` | `modules/runtime-node-card-compiler/neutral-field-model.js`、各 card builder | RNC 旧 builder | diagnostics / card | 迁移期临时构件 | 用于主链优先与 legacy fallback 双读阶段 | 必须退到测试/诊断，不进长期 card schema |
| `mismatchDiagnostics` | `modules/runtime-node-card-compiler/build-*.js` | RNC 旧 builder | diagnostics / card | 迁移期临时构件 | 只用于双读比对 | 迁移完成后删除或仅在 debug 模式存在 |
| `legacyTaskPlanComparisonSummary` | `modules/pma-v2/compile-generation-task-plan-skeleton.js` | PMA-v2 | managed request diagnostics | 迁移期临时构件 | 用于证明旧 plan 与 skeleton 的关系 | 必须退场 |
| `compiledGenerationTaskPlan` | `modules/tr/llm-handoff-builder.js`、`modules/pma/managed-request-builder.js` | legacy request compiler | checker、repair、finisher、router | 兼容残留对象 | 旧执行真相源仍被读取 | 必须退出主路径 |
| `compiledPackContractBundle` | `modules/runtime-node-card-compiler/*`、handoff snapshot | legacy bridge / requestContext | RNC 旧 builder、orchestrator | 兼容残留对象 | 旧合同包仍是 RNC old builder 输入 | 必须退出主路径 |
| `mainChainSummaryDiagnostics` | `modules/tr/llm-handoff-builder.js` | handoff builder | snapshot / diagnostics | 迁移期临时构件 | 位置不对，应由 RNC / TR-v2 diagnostics 直接生成 | 必须迁走 |
| `activePackRuntimeContext` | `modules/active-pack-runtime-context`、handoff snapshot | PMA/bridge | RNC old builder、snapshot | 迁移期临时构件 | 当前像过渡总线；终局应由 AC-v2 runtimePlan 取代主路径作用 | 必须降为兼容读源 |

## 3. 当前新链是否接近最小闭环

三选一结论：

> 能力已齐，但外围临时构件过多。

理由：

- PMA-v2 已经能给出中性 selection/context 字段。
- TR-v2 首稿输入已经声明 `firstDraftInputPrimarySource = "tr_v2_prompt_contract_primary"`。
- `contractRuntimeSnapshot` 已经从 `llm-handoff-builder` 私有拼装中拆出独立模块。
- `runtimeExecutionPlan` 已经有 policy bridge，并开始标注 `runtimeExecutionPlanPrimarySource = "policy_main_path"`。
- 但 AC-v2 仍从 `compiledPackContractBundle` 构造 obligations / policies。
- RNC-v2 仍在 `sourceRefs` 中包含 `compiledPackContractBundle`，旧 RNC builder 仍有 `readMode / mismatchDiagnostics / legacy fallback`。
- handoff 仍把 `contractRuntimeSnapshot`、`runtimeExecutionPlan`、`compiledGenerationTaskPlan`、`compiledPackContractBundle` 放回旧 handoff 对象。

因此，新链已经具备“可以独立”的能力基础，但还不是“已经独立”的运行结构。

## 4. 迁移期临时构件优先级

### P0：继续长期保留会让新链变成另一套庞大结构

| 对象 | 处理结论 |
|---|---|
| `generationTaskPlanSkeleton` | 只作为迁移期对照索引；不得长期作为执行 plan。 |
| `contractRuntimeSnapshot` 的 legacy artifact 容器部分 | 拆分；只保留必要 contract snapshot，不再夹带 `compiledGenerationTaskPlan / compiledPackContractBundle`。 |
| `runtimeExecutionPlan policy bridge` | 改为直接 policy 消费；删除 legacy stage shape projection。 |
| `compatibilityProjection` 参与主路径选择 | 降为只读诊断，禁止继续作为 selection fallback 主来源。 |
| `readMode / mismatchDiagnostics` 进入长期 card schema | 退到诊断或测试，不做业务执行输入。 |
| `compiledGenerationTaskPlan / compiledPackContractBundle` | 必须退出主路径。 |

### P1：应尽快缩小，但可等 P0 主路径稳定后处理

| 对象 | 处理结论 |
|---|---|
| `expressionBoundarySummary` | 改为通用 boundary policy 观测，不承接 Pack-specific 字段形状。 |
| `repairRestrictionSummary` | 降为 repairPolicy 观测，不替代 repairCard payload。 |
| `executionProfileSummary` | 降为 nodeRuntimePolicy 观测。 |
| `fieldModelTrace` | 保留为小型观测，不携带完整 compatibilityProjection。 |
| `residualDependencyPaths` | 随旧依赖清零后删除。 |
| `mainChainSummaryDiagnostics` | 迁给 TR-v2 runtime diagnostics，避免 handoff 继续聚合。 |

### P2：最后清理

| 对象 | 处理结论 |
|---|---|
| `generationObligationSummary` | 可长期保留为来源证明，但不应在执行层重复传递。 |
| `validationObligationSummary` | 可长期保留为来源证明。 |
| `runtimePolicySummary` | 可长期保留为 policy 证明。 |
| `factAdmissionBridgeSummary` | 可长期保留为 fact admission 证明。 |
| `legacyTaskPlanComparisonSummary` | 兼容期结束后删除。 |
| `compatibilityProjectionFieldPaths` | 兼容期结束后删除或仅 debug 输出。 |

## 5. 哪些对象会把新链变成另一套巨型治理架构

必须点名：

1. `generationTaskPlanSkeleton`
   - 如果长期保留，它会变成 `compiledGenerationTaskPlan` 的新名字，而不是新主链对象。
2. `contractRuntimeSnapshot`
   - 如果继续夹带所有 cards、legacy artifacts、active context、policy、旧 plan，它会变成新的“大 handoff”。
3. `runtimeExecutionPlan policy bridge`
   - 如果长期保留 bridge 和 stage shape projection，policy 主路径会被桥层包住，执行器仍不知道真正 policy 来源。
4. `compatibilityProjection`
   - 如果长期参与 selection / audience / target fallback，中性字段会退化成旧字段换名。
5. `readMode / mismatchDiagnostics`
   - 如果进入长期 card schema，会让运行对象永远带着双读迁移痕迹。
6. `activePackRuntimeContext` 作为过渡总线
   - 如果继续承接所有 summaries、legacy artifacts、diagnostics，会变成新一层巨型中间态。
7. 各类 `Summary` 被执行层当 payload 读取
   - summary 适合证明，不适合执行；否则会出现“摘要驱动执行”的新复杂度。

## 6. 下一阶段策略

裁决：两者并行，但顺序要受控。

不是只继续拆旧链残留，也不是立刻大规模删除辅助结构，而是：

1. 对执行必需 payload，先保证主路径完整。
2. 对已经只剩观测价值的对象，马上降低层级。
3. 对双读诊断对象，设定退出条件。
4. 对 bridge 和 snapshot，先拆职责，再删字段。

推荐优先级：

- 第一优先：让 AC-v2 / RNC-v2 / TR-v2 直接消费 payload，而不是 summary / skeleton。
- 第二优先：把 `contractRuntimeSnapshot` 拆成“执行 contract view”和“compatibility diagnostics view”。
- 第三优先：把 `compatibilityProjection`、`readMode`、`mismatchDiagnostics` 从 card 主结构移到 diagnostics。
- 第四优先：旧 `compiledGenerationTaskPlan / compiledPackContractBundle` 从主路径移出。

## 7. 退场顺序建议

### 阶段 1：降低观测对象层级

目标：

- summary 只保留 source trace / coverage / diagnostics。
- 执行层不再把 summary 当 payload。

先处理：

- `generationObligationSummary`
- `validationObligationSummary`
- `runtimePolicySummary`
- `factAdmissionBridgeSummary`
- `expressionBoundarySummary`
- `repairRestrictionSummary`
- `executionProfileSummary`

验收：

- TR-v2 / RNC-v2 使用 `generationObligations / validationObligations / policies / admittedFacts` 执行。
- summary 只在 diagnostics 中出现。

### 阶段 2：拆分 snapshot

目标：

- `contractRuntimeSnapshot` 拆成：
  - `contractExecutionSnapshot`
  - `compatibilityDiagnosticsSnapshot`

先处理：

- `compiledGenerationTaskPlan`
- `compiledPackContractBundle`
- `compiledNodeExecutionProfileBundle`
- `legacyPackKindHintDiagnostics`
- `runtimeExecutionPlanSourceTrace`

验收：

- checker / repair / finisher 主读 card / policy / active context。
- legacy artifacts 只在 compatibility diagnostics 中出现。

### 阶段 3：清理 compatibilityProjection 与双读诊断

目标：

- `compatibilityProjection` 不再参与主路径 fallback。
- `readMode / mismatchDiagnostics` 只在 debug / trace 中存在。

先处理：

- `compatibilityProjection`
- `fieldModelTrace`
- `readMode`
- `mismatchDiagnostics`
- `residualDependencyPaths`

验收：

- `packVariantRef / intentTargetRef / audienceTargetRef` 缺失时显式失败或返回 policy missing，不回退旧字段。
- 双读诊断默认不进入 card payload。

### 阶段 4：删除 bridge

目标：

- 删除或停用迁移期 bridge。

最后处理：

- `generationTaskPlanSkeleton`
- `legacyTaskPlanComparisonSummary`
- `runtimeExecutionPlan policy bridge`
- `activePackRuntimeContext.requestCompilerSummary`
- `llm-handoff-builder` 中的 compatibility snapshot 拼接职责

验收：

- 新运行期主链可按 `PMA-v2 -> AC-v2 -> RNC-v2 -> TR-v2` 独立运行。
- 旧链只作为显式 legacy mode，不参与新链默认执行。

## 8. 给 Ampere 的最小实施清单

1. AC-v2 payload 主路径：
   - `buildActiveContextV2()` 不再以 `compiledPackContractBundle` 为 obligations / policy 的主输入。
   - 使用 PMA-v2 输出的通用 payload projection。
2. RNC-v2 card 主路径：
   - card schema 只保留执行字段。
   - `readMode / mismatchDiagnostics` 移到 diagnostics。
3. TR-v2 first draft：
   - 保持 `firstDraftInputPrimarySource = "tr_v2_prompt_contract_primary"`。
   - 确认 model-facing message 不读 `context_brief / pack_authoring_prompt / compiled_generation_task` 主路径。
4. Snapshot 拆分：
   - 新增或重构为 `contractExecutionSnapshot` 与 `compatibilityDiagnosticsSnapshot`。
5. Runtime plan policy：
   - `buildRuntimeExecutionPlanPolicyBridge()` 降级为迁移期兼容层。
   - TR router / repair executor 直接消费 nodeRuntimePolicy / executionPolicy。

## 9. 给 Tracewatch 的复验清单

1. 最小闭环专项：
   - 检查 PMA-v2、AC-v2、RNC-v2、TR-v2 是否能形成不依赖 legacy artifact 的 first draft 主路径。
2. Summary 降级专项：
   - 检查 summary 是否只出现在 diagnostics，不作为执行 payload。
3. Snapshot 拆分专项：
   - 检查 legacy artifacts 是否只在 compatibility diagnostics view。
4. CompatibilityProjection 专项：
   - 检查 `compatibilityProjection` 是否不再参与主路径选择。
5. Runtime policy bridge 专项：
   - 检查 timeout / maxTokens / repair stage 是否由 policy 直接消费。
6. Residual dependency 专项：
   - 检查 `residualDependencyPaths` 是否逐步清零，并有明确剩余路径列表。

## 10. 非目标

- 不删除任何当前字段。
- 不改变正式输出。
- 不讨论 School 文案。
- 不裁决 Pack 业务内容。
- 不把 summary 直接当成 payload。
- 不把所有 trace 都删除；只裁定哪些 trace 可以长期保留，哪些必须退场。

## 11. 最终口径

新链现在已经具备最小闭环能力，但外围临时构件过多。可以开始进入架构整理阶段，不过必须防止迁移期对象固化为长期接口。

长期主路径应只保留：中性 selection/context、activeContext runtimePlan、RNC-v2 cards、TR-v2 prompt contract / executable payload / model-facing message、必要 policy 与 diagnostics。

必须退场或降级的对象是：`generationTaskPlanSkeleton`、`contractRuntimeSnapshot` 的 legacy 容器部分、`runtimeExecutionPlan policy bridge`、`compatibilityProjection` 的主路径 fallback、`readMode / mismatchDiagnostics` 的 card 主结构、`residualDependencyPaths`、旧 `compiledGenerationTaskPlan / compiledPackContractBundle`。

下一阶段应并行推进两件事：继续拆旧链残留，同时合并和删除迁移期辅助结构；但顺序必须先保证 payload 主路径完整，再删除桥和诊断。
