# TADOS TR 旧链剩余职责最终删除裁决 v1

任务号：task_161X  
负责人：Verdo  
日期：2026-05-01  
任务性质：架构审计与最终删除裁决，不改运行时代码

## 0. 一句话裁决

TR-v2 当前还不能称为“唯一正式 TR 主题”，但已经具备继续让旧 TR 从正式关键路径退出一层的条件。

本轮最终裁决：

> `modules/tr-v2/runtime-diagnostics.js`、`modules/tr-v2/build-contract-runtime-snapshot.js`、`modules/tr-v2/build-runtime-execution-plan-policy-bridge.js` 和 `modules/tr/llm-handoff-builder.js` 中，凡是让旧 TR、legacy artifact、Pack 私有 compiled artifact、旧 runtimeExecutionPlan 或 packKind 业务分支继续拥有正式解释权的字段与职责，必须进入删除队列。短暂保留只能放在显式 `legacyShadow` 或 `diagnostics.compatibility` 观测区，不能留在正式快照主体、正式诊断主体、执行 payload 或 policy 主路径。

本轮不做实现，但给出可直接转成实施单的删除顺序。

## 1. 当前关键事实

| 文件 | 关键事实 | 结论 |
|---|---|---|
| `modules/tr/orchestrator.js:1239`、`1267` | `buildRuntimeDiagnostics()` 同时接收 `runtimeExecutionBundleV2` 与旧 `runtimeExecutionBundle` | runtime diagnostics 仍有旧链对照入口 |
| `modules/tr/orchestrator.js:3362` | 正式流程仍调用 `buildLlmHandoff()` | `llm-handoff-builder` 仍在正式关键路径 |
| `modules/tr/llm-handoff-builder.js:3171` | 由旧 handoff 构造 `trV2FirstDraftInput` | TR-v2 首稿输入仍部分由旧链合成 |
| `modules/tr/llm-handoff-builder.js:3186` | 由旧 handoff 调用 `buildContractRuntimeSnapshot()` | contract snapshot 仍由旧链聚合 |
| `modules/tr/llm-handoff-builder.js:3147` | 由旧 handoff 构造 `runtimeExecutionPlan` | runtime 执行计划仍有旧链解释权 |
| `modules/tr-v2/index.js` | TR-v2 直接导出 snapshot、policy bridge、diagnostics builder | 这些模块可保留执行能力，但必须净化职责 |

## 2. 最终状态定义

TR-v2 成为唯一正式 TR 主题，需要满足以下条件：

1. 正式诊断只解释 `runtimeExecutionBundleV2`、TR-v2 node results 与 TR-v2 runtime status。
2. 旧 `runtimeExecutionBundle` 只能进入显式 `legacyShadow`，不得影响正式摘要、正式状态、正式来源判断。
3. `contractRuntimeSnapshot` 主体只保留 TR-v2 执行所需对象，不再携带 `compiledGenerationTaskPlan`、`compiledPackContractBundle`、`compiledNodeExecutionProfileBundle` 等旧容器。
4. `runtimeExecutionPlan` 不再通过 bridge 生成旧 stage shape，而由 nodeRuntimePolicy / executionPolicy / repairPolicy 直接供执行器消费。
5. `llm-handoff-builder` 不再合成 TR-v2 首稿输入，不再聚合 TR-v2 snapshot，不再生成 TR-v2 runtimeExecutionPlan。
6. 主路径中不得出现 packKind 业务分支、School pointId 指导、旧 prompt asset 作为 model-facing 主材料。

## 3. 模块一：`modules/tr-v2/runtime-diagnostics.js`

### 3.1 必须删除项

| 对象 / 字段 | 位置 | 当前问题 | 删除裁决 |
|---|---|---|---|
| `readPackRuntimePolicyDiagnostics(runtimeExecutionBundle || runtimeExecutionBundleV2)` | `runtime-diagnostics.js:23-27` | 正式诊断读取顺序仍允许旧 bundle 优先 | 改为正式诊断只读 `runtimeExecutionBundleV2`；旧 bundle 诊断只在 `legacyShadow` 内单独读取 |
| `legacyFirstDraftCard` 参与 `oldPromptPayloadSummary` | `runtime-diagnostics.js:40-42` | 旧 firstDraftCard 摘要仍被纳入顶层比较材料 | 从正式比较主体删除，只能放入 `legacyShadow.compareSummary` |
| `shadowComparable` 顶层字段 | `runtime-diagnostics.js:170-173` | 顶层状态仍以旧 bundle 是否存在定义可比性 | 移到 `legacyShadow.compareStatus`，不得作为正式诊断主状态 |
| 顶层 `compareSummary.formalMainline / legacyShadow / comparison` 混合结构 | `runtime-diagnostics.js:199-203` | 正式摘要与旧链对照在同一主体里并列，旧链仍有解释位 | 正式主体只保留 `formalMainline`；旧链对照移入 `legacyShadow.comparison` |
| 顶层 `legacyPrimaryReadsUsed` | `runtime-diagnostics.js:204` | 顶层暴露 legacy read 状态，容易被误用为执行信号 | 移入 `legacyShadow.legacyPrimaryReadsUsed` 或 `diagnostics.compatibility` |
| `formalCompareSummary.selectedPackTheme.packKind/themeId` | `runtime-diagnostics.js:50-55` | 正式诊断仍暴露旧业务字段 | 改为 `selectedTargetRefs`，只保留 `packVariantRef / intentTargetRef / audienceTargetRef` |

### 3.2 允许保留项

| 对象 / 字段 | 保留条件 |
|---|---|
| `schemaVersion` | 可保留，版本需表达 TR-v2 runtime diagnostics。 |
| `bundlePresent`、`cardPresence`、`nodeStatuses`、`serializedSize` | 可保留，必须只来自 `runtimeExecutionBundleV2`。 |
| `formalMainline` | 可保留，必须只表达 TR-v2 主链状态。 |
| `legacyShadow` | 可短暂保留，必须是显式兼容观测区，不能反向影响正式状态。 |
| `businessSemanticLeakDetected` | 可保留，但不能由 School 特判生成，应由通用污染检测或上游诊断提供。 |

### 3.3 禁止新增项

- 禁止新增 `runtimeExecutionBundle || runtimeExecutionBundleV2` 这类旧链优先或双读口子。
- 禁止新增旧 card 字段到正式摘要。
- 禁止新增 packKind / themeId / audienceMode 到正式诊断主结构。
- 禁止让 `legacyShadow` 的任何字段参与正式 pass / fail / ready 判断。

## 4. 模块二：`modules/tr-v2/build-contract-runtime-snapshot.js`

### 4.1 必须删除项

| 对象 / 字段 | 位置 | 当前问题 | 删除裁决 |
|---|---|---|---|
| `compiledGenerationTaskPlan` 参数与主体字段 | `build-contract-runtime-snapshot.js:58`、`152`、`236-239` | 旧 generation task plan 仍在正式 snapshot 主体展示 | 从主体删除；如需短暂保留，只能进入 `compatibility.legacyArtifacts.compiledGenerationTaskPlanPresent` 这类存在性诊断 |
| `compiledPackContractBundle` 参数与主体字段 | `build-contract-runtime-snapshot.js:59`、`144`、`240` | Pack 私有 compiled bundle 仍有正式解释位 | 从主体删除；不得暴露完整对象 |
| `compiledNodeExecutionProfileBundle` 参数与主体字段 | `build-contract-runtime-snapshot.js:60`、`153`、`241` | 旧 execution profile bundle 仍在主体上 | 从主体删除；短期只允许存在性与来源路径诊断 |
| `packRuntimePolicy`、`packRuntimePolicyDiagnostics` 从 `compiledPackContractBundle` 派生 | `build-contract-runtime-snapshot.js:225-226` | 运行策略仍从 legacy bundle 暴露 | 改为由 activeContext / node card policy 来源；当前主体字段必须删除 |
| `legacyPackKindBusinessHintsUsed` 与四类 `legacy*HintsUsed` | `build-contract-runtime-snapshot.js:227-232` | 旧 packKind 业务提示仍在正式 snapshot 主体上 | 移入 `compatibility.legacyBusinessHints`，不得在主体出现 |
| `compatibilityProjection`、`fieldModelTrace` 主体字段 | `build-contract-runtime-snapshot.js:209-210` | 兼容投影仍在正式 snapshot 主体 | 移到 `diagnostics.compatibility`；主体只能保留中性 refs |
| `residualDependencyPaths` 与 `contractRuntimeSnapshotResidualDependencyPaths` 主体字段 | `build-contract-runtime-snapshot.js:187`、`190` | residual path 在主体上强化旧链存在感 | 移入兼容诊断区 |
| `activePackRuntimeContext` 主体完整对象 | `build-contract-runtime-snapshot.js:223` | 将 Pack runtime 上下文完整塞入 snapshot，边界过宽 | 主体只保留必要 source ref；完整对象不得留在正式 snapshot |
| `runtimeExecutionPlanSourceTrace.temporaryBridgeExitCondition` | `build-contract-runtime-snapshot.js:245-253` | 临时 bridge 被 snapshot 主体转载 | 删除或移入 bridge 退场诊断 |

### 4.2 允许保留项

| 对象 / 字段 | 保留条件 |
|---|---|
| `schemaVersion`、`source` | 可保留。 |
| `packVariantRef`、`intentTargetRef`、`audienceTargetRef` | 可保留，必须来自中性 refs。 |
| `domainContext`、`audienceContext`、`selectionContext` | 可保留，不能携带 `schoolContext` 形状。 |
| `draftCheckContract` | 可短暂保留，下一阶段应由 draftCheckCard / validationPolicy 替代主体展示。 |
| `firstDraftCard / draftCheckCard / repairCard / finisherCard` | 可保留，但只作为 TR-v2 card view，不能含 legacy readMode / mismatchDiagnostics 主字段。 |
| `trV2FirstDraftInput` view | 可保留，必须只含 prompt contract / payload meta / model message meta。 |
| `sourceTrace` | 可保留为小型来源证明，兼容来源必须分区。 |

### 4.3 禁止新增项

- 禁止新增完整 legacy artifact 对象到 snapshot 主体。
- 禁止把 legacy 字段换名后继续放在主体。
- 禁止把 `compatibilityProjection` 做成正式 snapshot 的常驻字段。
- 禁止把 runtime policy 从 `compiledPackContractBundle` 继续转载为正式字段。

## 5. 模块三：`modules/tr-v2/build-runtime-execution-plan-policy-bridge.js`

### 5.1 必须删除项

| 对象 / 字段 | 位置 | 当前问题 | 删除裁决 |
|---|---|---|---|
| `buildFirstDraftStageShape({ executionTier, packKind })` | `build-runtime-execution-plan-policy-bridge.js:14-72` | 以 executionTier + packKind 生成旧 stage shape，仍有业务节奏解释权 | 删除为执行来源；执行器应直接消费 nodeRuntimePolicy / executionPolicy |
| `buildRepairStageShape({ executionTier, packKind })` | `build-runtime-execution-plan-policy-bridge.js:74-92` | repair stage shape 仍按 packKind 调整 | 删除为执行来源 |
| `fallbackMode: "retry_compact"` | `build-runtime-execution-plan-policy-bridge.js:19`、`35`、`56`、`80`、`116` | fallback 模式被 bridge 固化 | 删除；失败策略必须来自 failurePolicy / repairPolicy |
| `legacyTargetTimeoutMs`、`legacyTargetMaxTokens` | `build-runtime-execution-plan-policy-bridge.js:24-25` 等 | legacy 参数仍参与 `Math.min()` 计算 | 删除；timeout / maxTokens 只来自 policy |
| `packKind === "holiday_30m"` 分支 | `build-runtime-execution-plan-policy-bridge.js:62`、`75` | TR-v2 仍保留 Pack 业务分支 | 立即删除 |
| `legacyRuntimeExecutionPlan` 入参 | `build-runtime-execution-plan-policy-bridge.js:164` | 允许旧 runtime plan 进入 policy bridge | 删除执行作用；短期只允许 diagnostics 存在性 |
| `temporaryBridge` 对象 | `build-runtime-execution-plan-policy-bridge.js:178-187`、`239`、`275` | 临时 bridge 被包装成结构化长期对象 | 删除 |
| `runtimeExecutionPlanResidualDependencyPaths` | `build-runtime-execution-plan-policy-bridge.js:238`、`255` | residual path 进入 plan 主体 | 移出执行 plan |

### 5.2 允许保留项

| 对象 / 字段 | 保留条件 |
|---|---|
| policy 来源诊断函数 | 可短暂保留为 diagnostics helper，不能生成执行 plan。 |
| `timeoutPolicySource`、`maxTokensPolicySource`、`repairStagePolicySource` | 可保留为来源说明，值必须来自 policy。 |
| `runtimePolicySummaryRef` | 可保留为诊断引用，不能成为执行参数来源。 |

### 5.3 禁止新增项

- 禁止新增任何 packKind 分支。
- 禁止新增任何 executionTier 到 stage shape 的默认映射。
- 禁止新增 fallbackMode、retry_compact 等执行策略常量。
- 禁止继续把 bridge 包装成“长期 policy adapter”。

## 6. 模块四：`modules/tr/llm-handoff-builder.js`

### 6.1 必须删除项

| 对象 / 职责 | 位置 | 当前问题 | 删除裁决 |
|---|---|---|---|
| `resolveCompiledGenerationTaskPlanForHandoff()` | `llm-handoff-builder.js:254-285` | 旧 handoff 仍解析 / 重建 compiledGenerationTaskPlan | 从 TR-v2 主路径删除；旧链短期内部用不得外溢到 TR-v2 snapshot 主体 |
| `resolveCompiledPackContractBundleForHandoff()` | `llm-handoff-builder.js:287-320` | 旧 handoff 仍构造 compiledPackContractBundle | 删除 TR-v2 主路径作用 |
| `mapPackCompressionMode()` | `llm-handoff-builder.js:144-152` | 按 `dismissal_1m / weekly_5m` 写死压缩策略 | 删除，策略由 Pack policy / nodeRuntimePolicy 提供 |
| `deriveRuntimeExecutionTier()` | `llm-handoff-builder.js:2042-2063` | 按 `dismissal_1m / weekly_5m / holiday_30m` 推导执行层级 | 删除，执行层级由 policy 或 RNC card 决定 |
| `buildFirstDraftNodeExecutionPlan()` / `buildRepairNodeExecutionPlan()` | `llm-handoff-builder.js:2087-2174` | 写死 timeout / maxTokens / fallbackMode / repair stage | 删除执行作用 |
| `buildPointSpecificDraftingGuidance()` 及其 School pointId 指导 | `llm-handoff-builder.js:2620-2862` | School 主题语义仍写在 TR 旧链 | 从未来主链方案中删除；不得迁入 TR-v2 |
| `buildDraftingChecklist()` 中 legacy packKind business hints | `llm-handoff-builder.js:2881-2995` | packKind 和 pointId 指导仍可能进入模型材料 | 删除或只保留 Pack contract 结构化引用，不保留 School 句子 |
| `buildFirstDraftPromptContractBridge()` 调用职责 | `llm-handoff-builder.js:3171-3176` | TR-v2 首稿输入由旧 handoff 合成 | 第一批退出 |
| `buildFirstDraftInputSourceTrace()` 中 `legacyHandoffInputUsed: true` | `llm-handoff-builder.js:1951-1982` | 明确宣告旧 handoff 参与首稿输入 | 第一批退出后必须变为 false 或移除 |
| `buildContractRuntimeSnapshot()` 调用职责 | `llm-handoff-builder.js:3186-3221` | snapshot 由旧 handoff 聚合 | 第二批退出 |
| 返回对象中的 `context_brief`、`pack_authoring_prompt`、`contractRuntimeSnapshot` 作为正式材料 | `llm-handoff-builder.js:3228-3358` | 旧对象仍能被 router / checker / repair / finisher 解读 | 分阶段移出正式主路径 |

### 6.2 允许保留项

| 对象 / 职责 | 保留条件 |
|---|---|
| `buildLlmHandoff()` | 可短暂保留为旧链 handoff 生成器，但不得继续承接 TR-v2 新职责。 |
| `context_brief` | 仅可作为旧链兼容对象，不能作为 TR-v2 首稿、repair、finisher 的主输入。 |
| `pack_authoring_prompt` | 仅可作为旧链兼容对象，不得作为 model-facing 主材料继续进入新链。 |
| `contractRuntimeSnapshotSourceTrace` | 可短暂保留在 request_meta 诊断中，但不能让 snapshot 主体携带 legacy artifacts。 |
| `runtimeExecutionPlanSourceTrace` | 可短暂保留在 diagnostics 中，不能继续作为执行参数来源。 |

### 6.3 禁止新增项

- 禁止向 `llm-handoff-builder.js` 新增任何 TR-v2 能力。
- 禁止新增 School 主题、pointId、packKind、audienceMode 特判。
- 禁止新增 compiled artifact bridge。
- 禁止新增 runtime policy bridge 或 fallback repair stage。
- 禁止以兼容名义新增 prompt 材料拼接逻辑。

## 7. 四模块删除顺序

### 第一阶段：正式诊断与正式快照先净化

目标：让正式诊断和正式 snapshot 一眼看出只属于 TR-v2。

第一批删除清单：

1. `runtime-diagnostics.js`
   - 删除正式诊断里的 `runtimeExecutionBundle || runtimeExecutionBundleV2` 读取。
   - 删除顶层 `shadowComparable`。
   - 删除顶层混合 `compareSummary.comparison`。
   - 将旧 card 摘要全部退入 `legacyShadow`。
   - 将 `legacyPrimaryReadsUsed` 退入 `legacyShadow`。
2. `build-contract-runtime-snapshot.js`
   - 从主体删除 `compiledGenerationTaskPlan`。
   - 从主体删除 `compiledPackContractBundle`。
   - 从主体删除 `compiledNodeExecutionProfileBundle`。
   - 从主体删除 `packRuntimePolicy`、`packRuntimePolicyDiagnostics`。
   - 从主体删除 `compatibilityProjection`、`fieldModelTrace` 的完整对象。
   - 从主体删除 `legacyPackKindBusinessHintsUsed` 与 `legacyPackKindHintDiagnostics`。

这是 task_161A / Taylor 的第一批实施边界。

### 第二阶段：policy bridge 从执行来源退出

目标：让 runtimeExecutionPlan 不再拥有执行解释权。

删除清单：

1. 删除 `build-runtime-execution-plan-policy-bridge.js` 中的 stage shape 生成职责。
2. 删除 `legacyTargetTimeoutMs / legacyTargetMaxTokens`。
3. 删除 `fallbackMode`。
4. 删除 `packKind === "holiday_30m"` 等业务分支。
5. 删除 `temporaryBridge` 主体对象。
6. 执行器直接消费 nodeRuntimePolicy / executionPolicy / repairPolicy。

### 第三阶段：llm-handoff-builder 退出 TR-v2 输入合成

目标：旧 handoff 不再为 TR-v2 生成首稿输入、snapshot 或 runtimeExecutionPlan。

删除清单：

1. 删除或停用 `buildFirstDraftPromptContractBridge()` 在 handoff 中的调用。
2. 删除 `buildFirstDraftInputSourceTrace()` 中默认 `legacyHandoffInputUsed: true` 的路径。
3. 删除 `buildContractRuntimeSnapshot()` 在 handoff 中的调用职责，改由 TR-v2 / orchestrator 使用净化后的输入调用。
4. 删除 `buildRuntimeExecutionPlan()` 对 TR-v2 的输出职责。
5. `llm-handoff-builder` 只剩旧链 handoff 生成，不再参与新链输入。

### 第四阶段：删除旧 TR 业务语义残留

目标：旧 TR 模块不再保留未来主链方案中的业务规则解释权。

删除清单：

1. 删除 `mapPackCompressionMode()`。
2. 删除 `deriveRuntimeExecutionTier()` 中 packKind 分支。
3. 删除 `buildPointSpecificDraftingGuidance()` 中 School pointId / 主题句子。
4. 删除 `buildDraftingChecklist()` 中 legacy packKind business hints。
5. 删除 `pack_authoring_prompt` 作为新链 model-facing 材料的任何路径。

## 8. 第一批实施清单

给实施人的第一批删除清单只覆盖两个文件，避免一次动穿旧链：

### 8.1 `modules/tr-v2/runtime-diagnostics.js`

必须完成：

- 正式诊断默认只读 `runtimeExecutionBundleV2`。
- `packRuntimePolicyDiagnostics` 不再从 `runtimeExecutionBundle || runtimeExecutionBundleV2` 读取。
- 顶层 `bundlePresent / cardPresence / nodeStatuses / serializedSize / formalMainline` 只来自 TR-v2。
- 旧 `runtimeExecutionBundle` 信息只进入 `legacyShadow`。
- `oldPromptPayloadSummary`、`oldModelFacingPayloadSummary`、旧 card count、旧 prompt material source 只在 `legacyShadow.compareSummary`。
- 顶层不再有 `shadowComparable`。
- 顶层不再有混合 `compareSummary.comparison`。

验收断言：

- 存在旧 bundle 时，正式主摘要不变。
- 不存在旧 bundle 时，正式主摘要仍完整。
- `legacyShadow` 删除后不影响正式 `formalMainline`。

### 8.2 `modules/tr-v2/build-contract-runtime-snapshot.js`

必须完成：

- 正式 snapshot 主体不再暴露：
  - `compiledGenerationTaskPlan`
  - `compiledPackContractBundle`
  - `compiledNodeExecutionProfileBundle`
  - `packRuntimePolicy`
  - `packRuntimePolicyDiagnostics`
  - `legacyPackKindBusinessHintsUsed`
  - `legacyPackKindHintDiagnostics`
  - `compatibilityProjection`
  - 完整 `fieldModelTrace`
- 如必须暂留 legacy 信息，只能进入显式 `compatibility` 或 `legacy` 区，并且只允许 presence / source path / count，不允许完整对象。
- 正式主体保留：
  - `schemaVersion`
  - `source`
  - `packVariantRef`
  - `intentTargetRef`
  - `audienceTargetRef`
  - `domainContext`
  - `audienceContext`
  - `selectionContext`
  - `firstDraftCard`
  - `draftCheckCard`
  - `repairCard`
  - `finisherCard`
  - `trV2FirstDraftInput`
  - 小型 `sourceTrace`

验收断言：

- snapshot 主体没有上述 legacy 容器字段。
- legacy 信息若存在，只在显式兼容区。
- snapshot 主体不包含 `schoolContext`、`dismissal_1m`、`weekly_5m`、`holiday_30m`、`student_oral` 这类业务命名。

## 9. TR-v2 距离唯一正式 TR 主题还差几步

结论：还差四步。

1. 正式诊断与正式 snapshot 净化：对应 task_161A，优先级最高。
2. runtimeExecutionPlan policy bridge 退出执行来源：删除 stage shape、fallbackMode、legacy timeout / tokens、packKind 分支。
3. llm-handoff-builder 退出 TR-v2 输入合成：TR-v2 首稿输入、snapshot、runtimeExecutionPlan 不再由旧 handoff 生成。
4. 旧 TR 业务语义残留删除：point-specific guidance、packKind compression、School 句子与主题指导不得进入未来主链。

完成第 1 步后，TR-v2 仍不是唯一正式 TR 主题，但旧链在“正式解释位”上会明显退后。完成第 3 步后，`llm-handoff-builder` 才能从正式关键路径继续退出一层。完成第 4 步后，TR-v2 才有资格被判为唯一正式 TR 主题。

## 10. llm-handoff-builder 是否可以继续退出一层

可以。

但退出方式不是直接删除文件，而是删除它对 TR-v2 的三类供给：

1. 首稿输入合成供给：`buildFirstDraftPromptContractBridge()`。
2. snapshot 聚合供给：`buildContractRuntimeSnapshot()` 调用职责。
3. runtimeExecutionPlan 供给：`buildRuntimeExecutionPlan()` / policy bridge 接线。

这三类职责退出后，`llm-handoff-builder` 可降为旧链 compatibility handoff 生成器；它仍可短暂存在，但不能再解释新链。

## 11. 禁止事项

后续实施不得做以下事情：

- 不得恢复 fallback。
- 不得新增 bridge、dual-read、temporary wrapper。
- 不得把 bridge / snapshot / diagnostics 壳包装成长期结构。
- 不得把 legacy 字段换名后继续放在正式主体。
- 不得把 School 业务特判、packKind 特判、pointId 特判留在未来主链方案里。
- 不得让 `legacyShadow` 参与正式状态、正式通过、正式失败、正式路由判断。
- 不得把 `compiledGenerationTaskPlan / compiledPackContractBundle / compiledNodeExecutionProfileBundle` 作为正式 snapshot 主体字段。

## 12. 最终口径

当前旧 TR 剩余职责已经可以继续删除一层。最稳顺序是：

1. 先净化 `runtime-diagnostics` 与 `contractRuntimeSnapshot`，把旧链信息退到显式兼容观测区。
2. 再删除 `runtimeExecutionPlan policy bridge` 的执行来源角色。
3. 再让 `llm-handoff-builder` 退出 TR-v2 首稿输入、snapshot、runtimeExecutionPlan 的生成职责。
4. 最后删除旧 TR 内部的 School 业务语义与 packKind 执行节奏分支。

短暂保留只能是显式兼容观测，不得拥有正式解释权。任何新增 fallback、业务分支、旧 compiled artifact 主体字段，都视为违反本裁决。
