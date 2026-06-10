# TADOS 运行期新主链净化审查与原生闭环前置裁决 v1

任务号：task_152X  
负责人：Verdo  
日期：2026-05-01  
任务性质：架构审计与前置裁决，不改运行时代码

## 0. 一句话裁决

当前不允许直接进入“不借老链能力的原生闭环实现阶段”。

可以进入的阶段只有：

> 原生闭环前置净化实现阶段。

原因不是新链能力不足，而是当前新链正式对象中仍存在 fallback、compatibilityProjection、legacy residual、双读诊断、重复 snapshot / summary / trace、旧业务字段投影，以及 `compiledGenerationTaskPlan / compiledPackContractBundle` 兼容依赖。这些对象如果继续带入原生闭环，会把新链变成“旧链能力的新包装”，而不是轻量、通用、干净的主链。

硬口径：

> 原生闭环实现前，必须先把 P0 删除项从正式主路径移走；新链主路径不得再使用 fallback、兼容回退、双读保底、缺失补猜、业务字段回退和 legacy artifact 作为执行输入。

本轮不做：

- 不改运行时代码。
- 不切正式流量。
- 不改 TR / checker / repair / finisher 正式行为。
- 不新增 School 特判。
- 不把“暂时能跑”当成主链合格。

## 1. 原生闭环准入标准

原生闭环不是“有 v2 模块就算成立”，而是必须满足以下条件：

1. PMA-v2 只输出通用请求对象、Pack 选择、policy / obligation / fact / context payload，不输出旧业务字段回退。
2. AC-v2 只消费 PMA-v2 payload，不从 `compiledPackContractBundle` 构建执行义务。
3. RNC-v2 只消费 `activeContextV2.runtimePlan`，不读 `compiledPackContractBundle`、`compiledGenerationTaskPlan`。
4. TR-v2 首稿只消费 `promptContract / executablePromptPayload / modelMessageContract`，不读 `context_brief / pack_authoring_prompt / compiled_generation_task` 作为主路径。
5. Snapshot 只保留执行所需 contract view；legacy artifacts 只能在显式诊断视图中出现。
6. trace 只证明来源，不参与执行决策。
7. 缺字段时必须显式失败或返回 contract missing，不允许 fallback、猜补、双读保底。

## 2. 当前阻塞结论

| 红线 | 当前命中情况 | 关键文件 / 对象 | 裁决 |
|---|---|---|---|
| 正式主路径不允许 fallback / 兼容回退 | 仍命中 | `modules/active-context-v2/index.js` 的 `fallback = buildGenerationObligations({ compiledPackContractBundle })`、`buildValidationObligationsProjection()`；`modules/rnc-v2/index.js` 的 `compiledPackContractBundle?.compiledGenerationTaskPlan?.outputContract` | P0，必须移出执行路径 |
| 不允许业务字段写死 | 仍命中 | `modules/pma-v2/build-strategy-envelope.js` 输出 `packKind/themeId/audienceMode`，并从 `schoolContext.gradeDetail` 取值；`modules/tr-v2/build-first-draft-prompt-payload.js` 仍构造 `themeId/audienceMode` | P0/P1，必须去业务形状 |
| 不允许业务分支写死 | 仍命中于旧 RNC 交界层 | `modules/runtime-node-card-compiler/build-first-draft-card.js` 等仍有 `packKind !== "dismissal_1m"`、`legacy_fallback`、School 合同读取 | P0，不能进入原生闭环 |
| 不允许迁移期 bridge 固化 | 仍命中 | `modules/tr-v2/build-runtime-execution-plan-policy-bridge.js`、`modules/tr-v2/build-contract-runtime-snapshot.js` | P0，必须明确退场 |
| 不允许重复 trace / snapshot / summary 成为长期接口 | 仍命中 | `generationTaskPlanSkeleton`、`contractRuntimeSnapshot`、`mainChainSummaryDiagnostics`、`legacyArtifactDependencyDiagnostics`、`sourceTrace`、`fieldModelTrace` | P0/P1，必须简化和分层 |
| 不允许缺失补猜 | 仍有风险 | AC-v2 在 summary 不足时调用 compile summary 或 fallback 到 bundle；RNC-v2 输出合同可从 legacy bundle 取 | P0，缺失应显式暴露 |

## 3. 长期对象与临时对象边界

### 3.1 长期主链对象

这些对象允许进入原生闭环：

| 对象 | 文件 | 说明 |
|---|---|---|
| `packVariantRef` | `modules/pma-v2/build-neutral-context-projection.js` | 中性 Pack variant 引用，不能再回退到 `packKind`。 |
| `intentTargetRef` | `modules/pma-v2/build-neutral-context-projection.js` | 中性意图目标，不能再回退到 `themeId`。 |
| `audienceTargetRef` | `modules/pma-v2/build-neutral-context-projection.js` | 中性受众目标，不能再回退到 `audienceMode`。 |
| `deliveryTargetRef` | `modules/pma-v2/build-neutral-context-projection.js` | 中性交付目标。 |
| `domainContext` | `modules/pma-v2/build-neutral-context-projection.js` | 通用业务域上下文，不应携带 School 私有字段。 |
| `audienceContext` | `modules/pma-v2/build-neutral-context-projection.js` | 通用受众上下文，不能以 `schoolContext` 为主来源。 |
| `generationObligations` | `modules/active-context-v2/index.js`、`modules/rnc-v2/index.js` | 生成执行 payload。 |
| `validationObligations` | `modules/active-context-v2/index.js`、`modules/rnc-v2/index.js` | 校验执行 payload。 |
| `promptMaterialPlan` | `modules/active-context-v2/index.js` | prompt 材料策略 payload。 |
| `factRequirements / admittedFacts` | `modules/active-context-v2/index.js` | fact admission 执行 payload。 |
| `validationPolicy / repairPolicy / failurePolicy` | `modules/active-context-v2/index.js` | 执行策略 payload。 |
| `latencyProfile / syncRepairPolicy / deliveryDecision` | `modules/active-context-v2/index.js` | 执行策略 payload。 |
| `firstDraftCard / draftCheckCard / repairCard / finisherCard` | `modules/rnc-v2/index.js` | RNC-v2 原生节点卡。 |
| `promptContract` | `modules/tr-v2/build-first-draft-prompt-contract.js` | 首稿输入合同。 |
| `executablePromptPayload` | `modules/tr-v2/build-first-draft-prompt-payload.js` | 模型前执行 payload。 |
| `modelMessageContract` | `modules/tr-v2/build-first-draft-model-message-contract.js` | 模型可见消息合同。 |

### 3.2 迁移期对象

这些对象只能服务迁移，不允许进入长期主路径：

- `generationTaskPlanSkeleton`
- `compatibilityProjection`
- `fieldModelTrace` 的完整兼容投影部分
- `readMode`
- `mismatchDiagnostics`
- `residualDependencyPaths`
- `runtimeExecutionPlan policy bridge`
- `legacyTaskPlanComparisonSummary`
- `mainChainSummaryDiagnostics`
- `legacyArtifactDependencyDiagnostics`
- `contractRuntimeSnapshot` 中的 legacy 容器部分
- `compiledGenerationTaskPlanCompatibilitySource`

### 3.3 兼容残留对象

这些对象必须从原生闭环执行输入中移除：

- `compiledGenerationTaskPlan`
- `compiledPackContractBundle`
- `compiledNodeExecutionProfileBundle`
- `pack_authoring_prompt`
- `context_brief`
- `compiled_generation_task`
- `contract_task` 旧 router 生成形态
- `packKind/themeId/audienceMode` 作为主路径字段
- `schoolContext`
- `student_oral / parent_group` 等 Pack 受众值作为主链条件
- `dismissal_1m / weekly_5m / holiday_30m` 等 PackKind 作为主链分支

## 4. 仍参与正式执行的 fallback / compatibility / residual

| 文件 | 对象 / 字段 | 当前问题 | 裁决 |
|---|---|---|---|
| `modules/active-context-v2/index.js` | `buildGenerationObligationsProjection()` | 调用 `buildGenerationObligations({ compiledPackContractBundle })` 作为 fallback，并把 residual paths 放入 compatibility | P0 删除执行 fallback |
| `modules/active-context-v2/index.js` | `buildValidationObligationsProjection()` | 调用 `buildValidationObligations({ compiledPackContractBundle, packRuntimePolicy })` | P0 删除执行 fallback |
| `modules/active-context-v2/index.js` | `compileGenerationObligationSummary()` 等现场 compile | summary 缺失时在 AC-v2 临时编译，形成第二编译点 | P0 删除，缺失显式失败 |
| `modules/active-context-v2/index.js` | `factRequirements = buildFactRequirements({ compiledPackContractBundle })` | fact requirement 仍从 legacy bundle 构建 | P0 改为 PMA-v2 fact payload |
| `modules/rnc-v2/index.js` | `compiledPackContractBundle?.compiledGenerationTaskPlan?.outputContract` | RNC-v2 firstDraftCard 仍可从 legacy bundle 取 outputContract | P0 删除 |
| `modules/rnc-v2/index.js` | `sourceRefs: ["activeContextV2", "compiledPackContractBundle"]` | v2 bundle 仍把 legacy bundle 作为来源 | P0 删除或降为 diagnostics |
| `modules/runtime-node-card-compiler/*` | `legacy_fallback`、`readMode`、`mismatchDiagnostics` | 旧 RNC bridge 仍提供 fallback 与双读保底 | P0 不得进入原生闭环 |
| `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js` | `buildActivePackRuntimeContext(... activeContextConstructionSource: "rnc_fallback")` | RNC 交界处仍能构建 fallback active context | P0 原生路径禁止 |
| `modules/tr-v2/build-contract-runtime-snapshot.js` | `compiledGenerationTaskPlan`、`compiledPackContractBundle`、`compiledNodeExecutionProfileBundle` | snapshot 仍携带 legacy artifacts | P0 从执行 snapshot 移出 |
| `modules/tr-v2/build-contract-runtime-snapshot.js` | `compatibilityProjectionUsed`、`legacyResidualUsed`、`residualDependencyPaths` | 迁移 trace 仍在 snapshot 主对象中 | P1 迁到 diagnostics-only |
| `modules/tr-v2/build-runtime-execution-plan-policy-bridge.js` | `legacy_runtime_execution_plan_shape_projection_v1` | policy bridge 仍保留旧 stage shape | P0 删除 bridge 依赖 |
| `modules/tr/llm-handoff-builder.js` | `buildFirstDraftPromptContractBridge()` | 从 handoff 中合成 TR-v2 first draft input | P0 原生闭环禁止通过旧 handoff 合成输入 |
| `modules/tr/llm-handoff-builder.js` | `buildFirstDraftInputSourceTrace()` | 标注 `legacyHandoffInputUsed: true`、`contractRuntimeSnapshotUsed: true` | P0 必须变为 false 才准入 |

## 5. “中性字段”中的旧业务字段换名

以下字段当前已经有中性命名，但仍存在旧字段投影或回退：

| 中性字段 | 当前旧形状来源 | 文件 | 裁决 |
|---|---|---|---|
| `packVariantRef` | `packKind` | `modules/pma-v2/build-neutral-context-projection.js`、`build-strategy-envelope.js` | 原生闭环中禁止回退 `packKind` |
| `intentTargetRef` | `themeId`、`operatorPreferences.preferredThemes[0]` | `modules/pma-v2/build-neutral-context-projection.js` | 原生闭环中必须由 Pack selection target 明确提供 |
| `audienceTargetRef` | `audienceMode`、`channelPreference` | `modules/pma-v2/build-neutral-context-projection.js` | 原生闭环中不能用旧受众 mode 兼容推导 |
| `audienceContext` | `schoolContext` | `modules/pma-v2/build-neutral-context-projection.js` | 原生闭环中必须由通用 audience input 或 Pack adapter 输出 |
| `compatibilityProjection.packKind/themeId/audienceMode/schoolContext` | 旧 School / Pack 字段 | `modules/pma-v2/build-neutral-context-projection.js` | 只能 diagnostics-only，不能主路径参与 |
| `locked_contract.themeId/audienceMode` | 旧 prompt 字段 | `modules/tr-v2/build-first-draft-prompt-payload.js` | 改为 `lockedTargetRef / lockedAudienceRef` 后才符合原生闭环 |
| `task_objective.themeId/audienceMode` | 旧 prompt 字段 | `modules/tr-v2/build-first-draft-prompt-payload.js` | 改为 target refs |

## 6. 主链 contract 中的业务语义残留

| 文件 | 对象 | 问题 | 裁决 |
|---|---|---|---|
| `modules/pma-v2/build-strategy-envelope.js` | `gradeBand` | 从 `schoolContext.gradeDetail` 推导，带 School 学段形状 | P0 移出主链，改为 Pack adapter audience attribute |
| `modules/pma-v2/compile-expression-boundary-summary.js` | expression boundary summary | 此前承接 School 表达边界合同形状；不应长期作为主链合同 | P1 改为通用 `expressionBoundaryPolicy` 或 diagnostics |
| `modules/pma-v2/compile-repair-restriction-summary.js` | repair restriction summary | 此前承接学生/家长责任字段；不应长期成为主链字段 | P1 下沉 Pack-specific constraints |
| `modules/runtime-node-card-compiler/build-first-draft-card.js` | `packKind !== "dismissal_1m"` | 明确业务分支 | P0 原生闭环不得出现 |
| `modules/tr-v2/build-first-draft-prompt-payload.js` | `themeId/audienceMode` | 旧业务字段进入 prompt contract | P0 改为 target refs |
| `modules/tr-v2/build-contract-runtime-snapshot.js` | `legacyPackKindHintDiagnostics` | 旧 PackKind 业务提示诊断仍在 snapshot | P1 diagnostics-only，原生闭环不携带 |

## 7. 可先删或先移出主路径的 bridge / snapshot / trace

| 对象 | 当前文件 | 处理结论 |
|---|---|---|
| `legacyTaskPlanComparisonSummary` | `modules/pma-v2/compile-generation-task-plan-skeleton.js` | 原生闭环前删除或仅 debug。 |
| `generationTaskPlanSkeleton.compatibilityProjection` | `modules/pma-v2/compile-generation-task-plan-skeleton.js` | 从执行输入移出。 |
| `activeContextV2.primarySourceTrace.activeContextCompatibilityUsed` 等 | `modules/active-context-v2/index.js` | 可保留为 diagnostics，不得影响执行。 |
| `contractRuntimeSnapshot` 中 legacy artifacts | `modules/tr-v2/build-contract-runtime-snapshot.js` | 拆到 `compatibilityDiagnosticsSnapshot`。 |
| `runtimeExecutionPlan.parameterPolicyTrace.temporaryBridge` | `modules/tr-v2/build-runtime-execution-plan-policy-bridge.js` | 原生闭环前必须删除 bridge 角色。 |
| `readMode / mismatchDiagnostics` | `modules/runtime-node-card-compiler/*` | 移到 diagnostics-only，原生 card schema 不保留。 |
| `fieldModelTrace.compatibilityProjection` | `modules/pma-v2/build-neutral-context-projection.js`、`runtime-node-card-compiler/neutral-field-model.js` | 只保留 source tier 计数，不携带旧字段值。 |
| `mainChainSummaryDiagnostics / legacyArtifactDependencyDiagnostics` | `modules/tr/llm-handoff-builder.js` | 迁到 TR-v2 diagnostics，不由 handoff 生成。 |

## 8. 三张清单

### 8.1 允许保留

允许保留并进入原生闭环的对象：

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
- RNC-v2 的 `firstDraftCard / draftCheckCard / repairCard / finisherCard`
- TR-v2 的 `promptContract / executablePromptPayload / modelMessageContract`
- 最小 diagnostics：
  - `sourceRef`
  - `sourceSetId`
  - `policySource`
  - `missingReason`
  - `contractVersion`
  - `traceId`

允许保留但只能 diagnostics-only：

- `generationObligationSummary`
- `validationObligationSummary`
- `runtimePolicySummary`
- `factAdmissionBridgeSummary`
- 小型 `fieldModelTrace`
- 小型 source trace

### 8.2 必须删除或移出正式主路径

P0 必须先处理：

- `modules/active-context-v2/index.js`
  - `buildGenerationObligations({ compiledPackContractBundle })` 执行 fallback
  - `buildValidationObligations({ compiledPackContractBundle })` 执行 fallback
  - `buildFactRequirements({ compiledPackContractBundle })`
  - summary 缺失时现场 `compile*Summary()`
- `modules/rnc-v2/index.js`
  - `compiledPackContractBundle` 入参
  - `compiledPackContractBundle?.compiledGenerationTaskPlan?.outputContract`
  - `sourceRefs` 中的 `compiledPackContractBundle`
- `modules/runtime-node-card-compiler/*`
  - `legacy_fallback`
  - `readMode`
  - `mismatchDiagnostics`
  - `packKind !== "dismissal_1m"` 分支
  - `compiledPackContractBundle` 主输入
- `modules/tr-v2/build-contract-runtime-snapshot.js`
  - `compiledGenerationTaskPlan`
  - `compiledPackContractBundle`
  - `compiledNodeExecutionProfileBundle`
  - `legacyPackKindHintDiagnostics`
  - `legacyResidualUsed`
  - `residualDependencyPaths` 在执行 snapshot 中出现
- `modules/tr-v2/build-runtime-execution-plan-policy-bridge.js`
  - `legacy_runtime_execution_plan_shape_projection_v1`
  - `temporaryBridge`
  - 旧 shape projection
- `modules/tr-v2/build-first-draft-prompt-payload.js`
  - `locked_contract.themeId`
  - `locked_contract.audienceMode`
  - `task_objective.themeId`
  - `task_objective.audienceMode`
- `modules/pma-v2/build-neutral-context-projection.js`
  - `compatibilityProjection.schoolContext`
  - `compatibilityProjection` 参与主路径 fallback
- `modules/tr/llm-handoff-builder.js`
  - `buildFirstDraftPromptContractBridge()` 作为原生输入来源
  - `buildFirstDraftInputSourceTrace()` 标注 `legacyHandoffInputUsed: true`
  - `context_brief / pack_authoring_prompt` 对新链首稿的主路径影响

### 8.3 禁止新增

禁止在以下文件继续新增桥、fallback 或业务形状：

- `modules/pma-v2/*`
  - 禁止新增 `schoolContext` 主路径读取。
  - 禁止新增 `themeId/audienceMode/packKind` 作为主链真相源。
  - 禁止 summary 缺失时现场补编译。
- `modules/active-context-v2/index.js`
  - 禁止新增任何 `compiledPackContractBundle` fallback。
  - 禁止新增 `compiledGenerationTaskPlan` 投影。
  - 禁止把 summary 当执行 payload。
- `modules/rnc-v2/index.js`
  - 禁止新增 `compiledPackContractBundle` 入参消费。
  - 禁止新增 `legacyPrimaryReadsUsed=false` 但实际读 legacy 的结构。
- `modules/tr-v2/*`
  - 禁止新增 `contractRuntimeSnapshot` 作为执行输入主来源。
  - 禁止新增 `themeId/audienceMode` 到 model-facing payload 主字段。
  - 禁止新增 `runtimeExecutionPlan` bridge。
- `modules/runtime-node-card-compiler/*`
  - 禁止新增业务 PackKind 分支。
  - 禁止新增 `legacy_fallback`、双读、mismatch 逻辑。
- `modules/tr/llm-handoff-builder.js`
  - 禁止新增任何新链能力。
  - 禁止继续把它改造成 v2 原生闭环入口。

禁止新增字段 / 命名：

- `schoolContext`
- `themeId` 作为主链 target
- `audienceMode` 作为主链 audience
- `packKind` 作为主链 variant
- `dismissal_1m / weekly_5m / holiday_30m` 主链分支
- `student_oral / parent_group` 主链分支
- `compatibilityProjection` 主路径字段
- `legacyFallbackUsed`
- `legacyPrimaryReadsUsed`
- `readMode`
- `mismatchDiagnostics`
- `residualDependencyPaths`
- `compiledGenerationTaskPlan`
- `compiledPackContractBundle`
- `contractRuntimeSnapshot` 执行主输入
- `runtimeExecutionPlan` bridge

## 9. 原生闭环准入裁决

结论：

> 当前不允许直接进入原生闭环实现阶段。

允许进入的只有：

> 原生闭环前置净化实现阶段。

准入条件：

1. AC-v2 不再从 `compiledPackContractBundle` 构造 `generationObligations / validationObligations / factRequirements`。
2. RNC-v2 不再接收或引用 `compiledPackContractBundle`。
3. TR-v2 prompt payload 不再输出 `themeId/audienceMode` 主字段。
4. `contractRuntimeSnapshot` 拆成执行快照和兼容诊断快照，legacy artifacts 不在执行快照里。
5. `runtimeExecutionPlan policy bridge` 不再作为执行参数来源。
6. `compatibilityProjection` 不再参与主路径选择。
7. `readMode / mismatchDiagnostics / residualDependencyPaths` 不进入正式 card / payload 主结构。
8. `llm-handoff-builder` 不再为 TR-v2 首稿合成输入。

完成程度要求：

- P0 删除项必须从正式主路径移走。
- P1 可以保留为 diagnostics-only。
- P2 可以保留为 debug / 测试辅助。
- 任何缺失输入必须显式失败，不允许 fallback。

## 10. 先删什么，再做什么

### 第一阶段：删除执行 fallback

先处理：

- AC-v2 的 `compiledPackContractBundle` fallback。
- RNC-v2 的 `compiledPackContractBundle` 入参和 outputContract 回退。
- TR-v2 snapshot 中的 legacy artifact 执行携带。

验收：

- 新链 first draft 主路径不需要 `compiledGenerationTaskPlan / compiledPackContractBundle`。

### 第二阶段：删除业务字段回退

先处理：

- `themeId/audienceMode/packKind` 主字段。
- `schoolContext` 投影。
- `locked_contract.themeId/audienceMode`。

验收：

- 主路径只使用 `packVariantRef / intentTargetRef / audienceTargetRef / domainContext / audienceContext`。

### 第三阶段：删除迁移桥

先处理：

- `runtimeExecutionPlan policy bridge`。
- `generationTaskPlanSkeleton`。
- `compatibilityProjection` 主路径 fallback。
- `readMode / mismatchDiagnostics`。

验收：

- 运行对象不携带双读和迁移桥字段。

### 第四阶段：删除旧 handoff 影响

先处理：

- `llm-handoff-builder` 对 TR-v2 首稿输入的桥接。
- `context_brief / pack_authoring_prompt / compiled_generation_task` 对新链首稿的主路径影响。

验收：

- TR-v2 只从原生 prompt contract / executable payload / model message 获取首稿输入。

## 11. 对 Ampere 的实施约束

### 11.1 不能再加桥的文件

- `modules/pma-v2/*`
- `modules/active-context-v2/index.js`
- `modules/rnc-v2/index.js`
- `modules/tr-v2/*`
- `modules/runtime-node-card-compiler/*`
- `modules/tr/llm-handoff-builder.js`

这些文件只能做删除、迁移、显式失败、diagnostics 降级，不允许再加兼容桥。

### 11.2 不能再保留为主路径的字段

- `compiledGenerationTaskPlan`
- `compiledPackContractBundle`
- `compiledNodeExecutionProfileBundle`
- `compatibilityProjection`
- `generationTaskPlanSkeleton`
- `contractRuntimeSnapshot` legacy 容器
- `runtimeExecutionPlan` bridge
- `readMode`
- `mismatchDiagnostics`
- `residualDependencyPaths`
- `legacyFallbackUsed`
- `legacyPrimaryReadsUsed`
- `schoolContext`
- `themeId/audienceMode/packKind` 主字段

### 11.3 不能再出现的命名

在原生闭环正式主路径中，以下命名不能再出现：

- `legacy_*`
- `*_fallback`
- `compatibility_*`
- `residual*`
- `mismatch*`
- `compiled_generation_task`
- `compiledGenerationTaskPlan`
- `compiledPackContractBundle`
- `schoolContext`
- `student_oral`
- `parent_group`
- `dismissal_1m`
- `weekly_5m`
- `holiday_30m`

诊断层可以保留极少数 `compatibility` 命名，但必须位于 `diagnostics.compatibility` 或显式 debug 对象中，不能在执行 payload / card / prompt contract 主结构里出现。

## 12. 最终口径

当前新主链已经有原生闭环能力，但还不干净，不能直接进入原生闭环实现阶段。下一步必须先做净化实现，把 P0 fallback、compatibility、legacy residual、业务字段回退和重复 snapshot / bridge 从正式主路径移走。

只有当 AC-v2、RNC-v2、TR-v2 的执行输入不再依赖 `compiledGenerationTaskPlan / compiledPackContractBundle / compatibilityProjection / runtimeExecutionPlan bridge / llm-handoff-builder` 后，才允许进入“不借老链能力”的原生闭环实现。
