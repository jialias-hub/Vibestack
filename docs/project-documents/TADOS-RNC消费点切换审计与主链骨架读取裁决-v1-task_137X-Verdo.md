# TADOS RNC 消费点切换审计与主链骨架读取裁决 v1

任务号：task_137X  
负责人：Verdo  
日期：2026-04-30  
任务性质：架构审计与切换裁决，不改运行时代码

## 0. 一句话裁决

RNC 第一阶段切换可以开始，但只能先做“主链骨架优先读取 + legacy artifact 可见 fallback + 字段级双读诊断”，不能一次性把 `compiledGenerationTaskPlan / compiledNodeExecutionProfileBundle / compiledPackContractBundle` 全部从执行输入中移除。

正式口径：

> RNC 可以先把 packKind、theme、audience、outputContract、opening/closure、runtime policy summary、fact admission trace 等已在 `generationTaskPlanSkeleton` 或 PMA summaries 中有等价字段的输入改为主链优先；凡是 card 执行仍需要完整合同 payload 的字段，必须先双读，不得用 summary 计数替代执行合同。

本轮不做：

- 不改运行时代码。
- 不切正式流量。
- 不改 TR / checker / repair / finisher 行为。
- 不修 School 文案。
- 不新增 Pack 业务特判。
- 不让 RNC 自己编译 Pack 合同。

## 1. 前置事实

### 1.1 PMA-v2 已具备主链版 skeleton 与 summaries

`modules/pma/managed-request-builder.js:521-720` 已把以下主链产物写入 `managedRequest.requestContext`：

- `generationObligationSummary`
- `validationObligationSummary`
- `runtimePolicySummary`
- `factAdmissionBridgeSummary`
- `factAdmissionSourceSnapshot`
- `expressionBoundarySummary`
- `repairRestrictionSummary`
- `executionProfileSummary`
- `generationTaskPlanSkeleton`
- `legacyCompiledGenerationTaskPlanCompatibilityArtifact`
- `legacyExecutionProfileCompatibilityArtifact`
- `legacyTaskPlanComparisonSummary`
- `legacyOnlyFieldsRemaining`
- `legacyOnlyFieldPaths`

`modules/pma-v2/compile-generation-task-plan-skeleton.js:287-407` 已明确：

- `generationTaskPlanSkeleton.summarySource = "pma_v2"`
- `mainChainGenerationTaskPlanSkeletonPresent = true`
- `mainChainOwnedFields` 可列出主链已拥有字段组
- `derivedCompatibilityFields` 可标识仍由兼容投影派生的字段组
- `legacyOnlyFieldsRemaining` 可标识 PMA 视角下的旧链独占字段组

### 1.2 但 RNC 仍以 legacy artifact 为主输入

当前 `modules/runtime-node-card-compiler/*` 的 card builder 统一接收：

```js
{ runtimeStrategyEnvelope, compiledPackContractBundle, activePackRuntimeContext }
```

并在内部读取：

- `compiledPackContractBundle.compiledGenerationTaskPlan`
- `compiledPackContractBundle.compiledNodeExecutionProfileBundle`
- `compiledPackContractBundle.effectiveRequiredPointObligationContract`
- `compiledPackContractBundle.productionFinisherPolicy`
- `compiledPackContractBundle.productionReadinessPolicy`
- `compiledPackContractBundle.packRuntimePolicy`

因此，当前真实状态不是“RNC 已消费主链骨架”，而是：

```text
PMA-v2 已提供主链 summaries / skeleton
  但
RNC card builder 仍直接读取 compiledPackContractBundle 内的兼容工件
```

### 1.3 summary 不等于执行 payload

本轮最重要的边界：

- summary 可以作为 source trace、覆盖状态、数量、模式、策略摘要和低风险字段来源。
- 执行 payload 是 card 真正要交给 TR / checker / repair / finisher 的完整合同。
- 如果 summary 只提供 count / present / sourceRef，不能替代完整 payload。

因此，`legacyOnlyFieldsRemaining = []` 只能说明 PMA 编译职责的字段组已被主链识别；不能自动说明 RNC card 所需的全部执行 payload 已经可以脱离 legacy artifact。

## 2. 判定分类

| 分类 | 定义 | 允许行为 | 禁止行为 |
|---|---|---|---|
| `summary_sufficient` | 主链 skeleton / summary 已含 card 所需字段或等价 payload | RNC 可改为主链优先读取，legacy 仅作兼容 fallback | 继续把 legacy artifact 当唯一真相源 |
| `dual_read_needed` | 主链 summary 已能表达来源、覆盖状态或摘要，但执行 payload 仍需 legacy 合同对照 | 第一阶段双读，输出字段级 readMode / mismatch diagnostics | 用 summary 计数直接替换完整合同 |
| `legacy_only_remaining` | 当前没有主链等价输入，或主链只暴露诊断而未暴露执行 payload | 暂时保留 legacy artifact，并登记阻塞项 | 静默切换、用空对象补齐、在 RNC 内临时编译 |

## 3. 字段组总矩阵

| 字段组 | 当前 legacy 读取路径 | 主链可替代路径 | 判定 | 依据 | 切换风险 |
|---|---|---|---|---|---|
| packKind / theme / audience | `compiledGenerationTaskPlan.lockedPackKind / lockedTheme / lockedAudienceMode` | `runtimeStrategyEnvelope.packKind/themeId/audienceMode`，`generationTaskPlanSkeleton.packKind/themeId/audienceMode` | `summary_sufficient` | RNC 已优先读 `runtimeStrategyEnvelope`，仅 fallback 到 taskPlan | 低：只读替换 |
| outputContract | `compiledGenerationTaskPlan.outputContract` | `generationTaskPlanSkeleton.outputContract` | `summary_sufficient` | skeleton 保留完整 `outputContract` | 低：只读替换 |
| openingRequirement / closureRequirement | `compiledGenerationTaskPlan.openingRequirement / closureRequirement` | `generationTaskPlanSkeleton.openingRequirement / closureRequirement` | `summary_sufficient` | skeleton 保留字段 payload | 低：只读替换 |
| generation obligation 形状 | `requiredCorePoints / optionalSupportPoints / mergeablePointGroups / maxActionClusters` | `generationTaskPlanSkeleton.generationObligationSummary` | `dual_read_needed` | summary 有 count 与 source，但不含完整点位 payload | 中：需双读校验 |
| required action semantics | `selectedActionPoints / weatherActionPoints / localityActionPoints` | 暂无完整主链 payload；仅有 fact / obligation summary | `legacy_only_remaining` | firstDraft 需要具体 `pointId / semanticIntent / expressionHint` | 高：影响首稿动作语义 |
| validation obligation 形状 | `effectiveRequiredPointObligationContract` | `validationObligationSummary` | `dual_read_needed` | summary 有数量、来源、shape，但不含完整 `requiredPointKinds` payload | 中：需双读校验 |
| forbidden / format rules | `draftCheckContract.forbidden`，`effectiveRequiredPointObligationContract.formatRequirements` | `validationObligationSummary.shapeSummary` | `legacy_only_remaining` | summary 只给计数，不给规则数组 | 高：影响 checker 执行 |
| runtime policy 摘要 | `packRuntimePolicy` 派生 diagnostics | `runtimePolicySummary` | `summary_sufficient` | summary 有 prompt、latency、syncRepair、validation、repair、failure、finisher 摘要 | 低：诊断与路由读法可切 |
| runtime policy 完整对象 | `compiledPackContractBundle.packRuntimePolicy` | `requestContext.packRuntimePolicy` 可作为主链请求期对象，但 RNC 当前未直接接收 | `dual_read_needed` | card 仍输出完整 `promptAssemblyPolicy / validationPolicy / repairPolicy / failurePolicy` | 中：需先改 RNC 入参 |
| fact admission trace | `compiledGenerationTaskPlan.admittedFactBridgeSummary / weatherAdmissionContract / compiledWeatherFact` | `factAdmissionBridgeSummary`，`factAdmissionSourceSnapshot` | `summary_sufficient` | 主链已表达 provider / compiled / task plan usage 计数与 trace | 低：诊断读法可切 |
| fact role contract | `compiledGenerationTaskPlan.selectedScene.weatherRole/localityRole` | 当前无完整角色合同 payload | `legacy_only_remaining` | draftCheck/repair card 需要 `contextFactRoleContract` | 中：需 PMA 或 AC 输出 payload |
| expression boundary 摘要 | `dismissalStudentOralExpressionBoundaryContract` | `expressionBoundarySummary` | `summary_sufficient` | summary 有受众、学段、动作表达边界摘要与 source trace | 低：诊断读法可切 |
| expression boundary 完整合同 | `dismissalStudentOralExpressionBoundaryContract` | 当前 summary 不含完整 `studentAudienceBoundaryContract / gradeBoundaryProfiles / issueRouteMatrix` | `dual_read_needed` | card 需完整合同给 checker / repair | 中：需 payload 投影 |
| repair restriction 摘要 | `restrictedPartialRepairContract` | `repairRestrictionSummary` | `summary_sufficient` | summary 有 preserve flags、patchScope、coverage、policy 摘要 | 低：覆盖状态与诊断可切 |
| repair theme patch payload | `restrictedPartialRepairContract.themePatchProfile(s)` | summary 只有 count / activeTheme / flags | `dual_read_needed` | repair card 需 `coreActionSemanticLocks / allowedPointIds / operations` | 高：影响 repair 边界 |
| shared repair contracts | `themeScopedSharedRepairContracts` | 暂无主链等价 payload | `legacy_only_remaining` | handoff / repair 仍可能读取 shared 合同 | 高：影响 shared 修补边界 |
| execution profile 摘要 | `compiledNodeExecutionProfileBundle` | `executionProfileSummary` | `summary_sufficient` | summary 有 firstDraft/draftCheck/repair/finisher profile 摘要 | 低：诊断读法可切 |
| execution profile 完整对象 | `firstDraftProfile / draftCheckProfile / repairProfile / finisherProfile` | 当前 summary 不含完整 profile payload | `dual_read_needed` | card 仍需要具体 policy、issueRoute、emptyOutputProtection 等 | 中：需 payload 投影 |
| finisher/readiness policy 摘要 | `productionFinisherPolicy / productionReadinessPolicy` | `runtimePolicySummary.finisherPolicySummary`，`executionProfileSummary.finisherProfileSummary` | `dual_read_needed` | summary 有存在性和计数，但 finisher card 仍需完整 policy | 中：需 payload 投影 |
| prompt assembly 相关输入 | `packRuntimePolicy.promptAssemblyPolicy` | `runtimePolicySummary.promptAssemblyPolicySummary` | `dual_read_needed` | summary 可诊断，不够完整组 prompt | 中：需主链 policy object 入参 |

## 4. 文件级审计

### 4.1 `build-first-draft-card.js`

当前读取点：

- `compiledNodeExecutionProfileBundle.firstDraftProfile`：`build-first-draft-card.js:177-178`
- `compiledGenerationTaskPlan`：`build-first-draft-card.js:179`
- `packRuntimePolicy`：`build-first-draft-card.js:180-181`
- `packKind/theme/audience` fallback 到 taskPlan：`build-first-draft-card.js:182`、`build-first-draft-card.js:220-230`
- `selectedActionPoints / weatherActionPoints / localityActionPoints`：`build-first-draft-card.js:233-243`
- `requiredCorePoints / optionalSupportPoints / mergeablePointGroups / outputContract`：`build-first-draft-card.js:245-256`

裁决：

| 字段组 | 判定 | 主链替代路径 | 处理 |
|---|---|---|---|
| packKind / theme / audience | `summary_sufficient` | `runtimeStrategyEnvelope`，`generationTaskPlanSkeleton` | 第一阶段可主链优先 |
| outputContract / opening / closure / length | `summary_sufficient` | `generationTaskPlanSkeleton.outputContract/openingRequirement/closureRequirement` | 第一阶段可主链优先 |
| requiredCorePoints / optionalSupportPoints / mergeablePointGroups | `dual_read_needed` | `generationObligationSummary` | 先双读，summary 只能校验数量与来源 |
| requiredActionSemantics | `legacy_only_remaining` | 暂无完整 payload | 暂保留 legacy，要求 PMA 后续输出 action semantics payload |
| expressionBoundary | `dual_read_needed` | `expressionBoundarySummary` | summary 可诊断，完整合同仍需 fallback |
| firstDraftProfile | `dual_read_needed` | `executionProfileSummary` | summary 可诊断，完整 profile 仍需 fallback |

第一阶段建议：

- 先改为主链优先读取 packKind/theme/audience、outputContract、opening/closure。
- `requiredActionSemantics` 不切，直到 PMA 提供 payload 级 `generationActionSemanticsProjection`。

### 4.2 `build-draft-check-card.js`

当前读取点：

- `compiledNodeExecutionProfileBundle.draftCheckProfile`：`build-draft-check-card.js:37-38`
- expression boundary fallback：`build-draft-check-card.js:39-42`
- `compiledGenerationTaskPlan.lockedPackKind / lockedTheme`：`build-draft-check-card.js:43-75`
- `obligationContract / forbiddenRules / formatRequirements`：`build-draft-check-card.js:86-98`
- opening / closure / actionFlow / style / audience contracts：`build-draft-check-card.js:100-118`
- required points 与长度：`build-draft-check-card.js:119-127`
- validation / prompt / failure policy：`build-draft-check-card.js:128-135`
- issue routing hints：`build-draft-check-card.js:139-146`

裁决：

| 字段组 | 判定 | 主链替代路径 | 处理 |
|---|---|---|---|
| packKind / theme | `summary_sufficient` | `runtimeStrategyEnvelope`，`generationTaskPlanSkeleton` | 可主链优先 |
| validation summary / source trace | `summary_sufficient` | `validationObligationSummary` | 可主链优先用于诊断 |
| obligationContract 完整对象 | `dual_read_needed` | `validationObligationSummary` | summary 不足以执行 checker |
| forbiddenRules / formatRequirements | `legacy_only_remaining` | 暂无完整规则数组 | 暂保留 legacy |
| expression boundary 完整合同 | `dual_read_needed` | `expressionBoundarySummary` | summary 可校验，不替代 payload |
| validationPolicy 完整对象 | `dual_read_needed` | `runtimePolicySummary.validationPolicySummary` | 先双读，后续需主链 policy object 入参 |

第一阶段建议：

- `draftCheckCard` 可以进入双读，但不应第一个改执行字段。
- 先补字段级诊断：`validationReadMode`、`obligationPayloadSource`、`legacyForbiddenRulesFallbackUsed`。

### 4.3 `build-repair-card.js`

当前读取点：

- `compiledNodeExecutionProfileBundle.repairProfile`：`build-repair-card.js:104-105`
- `compiledGenerationTaskPlan`：`build-repair-card.js:106`
- `restrictedPartialRepairContract` 多路径 fallback：`build-repair-card.js:111-114`
- theme patch readiness：`build-repair-card.js:119-152`
- shared / opening / closure / responsibility / fact role：`build-repair-card.js:155-177`
- allowed point ids 从 obligation contract 派生：`build-repair-card.js:206-229`
- repair policy / runtime policy：`build-repair-card.js:230-244`
- empty output / audience leak / patch operations：`build-repair-card.js:258-270`

裁决：

| 字段组 | 判定 | 主链替代路径 | 处理 |
|---|---|---|---|
| repair restriction coverage | `summary_sufficient` | `repairRestrictionSummary.repairContractCoverageStatus` | 可主链优先 |
| preserve flags / patchScope | `summary_sufficient` | `repairRestrictionSummary` | 可主链优先用于诊断和路由 |
| themePatchProfile / semantic locks | `dual_read_needed` | `repairRestrictionSummary.themePatchSummary` | summary 只有计数，不能替代 locks |
| sharedRepairContracts | `legacy_only_remaining` | 暂无主链等价 payload | 暂保留 legacy，登记阻塞 |
| repairProfile 完整对象 | `dual_read_needed` | `executionProfileSummary.repairProfileSummary` | summary 可诊断，payload 需 fallback |
| allowedPointIds | `dual_read_needed` | `validationObligationSummary` | 需要完整 pointId 列表，summary 不够 |
| repairPolicy / latency / syncRepair | `dual_read_needed` | `runtimePolicySummary` 或 `requestContext.packRuntimePolicy` | summary 可诊断，完整 policy 需主链对象入参 |

第一阶段建议：

- `repairCard` 先只切 coverage 与诊断读取。
- 不切 `restrictedPartialRepairContract.themePatchProfile`、`coreActionSemanticLocks`、`themeScopedSharedRepairContracts`。
- 这是最容易影响最终稿语义的 card，应晚于 firstDraft / finisher。

### 4.4 `build-finisher-card.js`

当前读取点：

- `compiledNodeExecutionProfileBundle.finisherProfile`：`build-finisher-card.js:16-17`
- packKind fallback 到 `compiledGenerationTaskPlan.lockedPackKind`：`build-finisher-card.js:18-21`
- `packRuntimePolicy.promptAssemblyPolicy / failurePolicy`：`build-finisher-card.js:22-57`
- `productionFinisherPolicy / productionReadinessPolicy`：`build-finisher-card.js:53-54`

裁决：

| 字段组 | 判定 | 主链替代路径 | 处理 |
|---|---|---|---|
| packKind | `summary_sufficient` | `runtimeStrategyEnvelope.packKind`，`generationTaskPlanSkeleton.packKind` | 第一阶段可主链优先 |
| prompt / failure policy 摘要 | `summary_sufficient` | `runtimePolicySummary` | 诊断读取可切 |
| finisher/readiness 完整 policy | `dual_read_needed` | `runtimePolicySummary.finisherPolicySummary`，`executionProfileSummary.finisherProfileSummary` | summary 不含完整 policy payload |
| finisherProfile 完整对象 | `dual_read_needed` | `executionProfileSummary.finisherProfileSummary` | 先双读 |

第一阶段建议：

- `finisherCard` 是最适合先做主链优先读取的 builder。
- 原因：字段较少，主要是 policy source、readiness source、packKind；直接影响生成语义的 payload 少。

### 4.5 `build-runtime-execution-bundle.js`

当前读取点：

- 函数入参直接要求 `compiledPackContractBundle`：`build-runtime-execution-bundle.js:70-74`
- fallback active context 由 `compiledPackContractBundle` 构造：`build-runtime-execution-bundle.js:82-92`
- 所有 card builder 均传入同一个 `compiledPackContractBundle`：`build-runtime-execution-bundle.js:95-99`
- sourceRefs 仍声明 `compiledPackContractBundle`：`build-runtime-execution-bundle.js:112-116`

裁决：

| 字段组 | 判定 | 主链替代路径 | 处理 |
|---|---|---|---|
| bundle orchestration 输入 | `dual_read_needed` | `activePackRuntimeContext` + `generationTaskPlanSkeleton` + summaries | 先扩入参，保留 legacy fallback |
| active context fallback | `dual_read_needed` | `activePackRuntimeContext` | 若 AC 已提供 active context，则 RNC 不应再用 legacy bundle 构造 |
| sourceRefs | `summary_sufficient` | `generationTaskPlanSkeleton.sourceTrace`，各 summary sourceTrace | 第一阶段可改 diagnostics |

第一阶段建议：

- 不直接改成 legacy-free。
- 先把 `pmaRequestContext / generationTaskPlanSkeleton / summaries` 作为可选输入接入，并给每张 card 透传。

### 4.6 `llm-handoff-builder.js`

当前读取点：

- `resolveCompiledGenerationTaskPlanForHandoff()` 仍读取并可能重建 `compiledGenerationTaskPlan`：`llm-handoff-builder.js:239-269`
- `resolveCompiledPackContractBundleForHandoff()` 仍读取并可能调用 active request compiler 生成 bundle：`llm-handoff-builder.js:272-304`
- handoff 主流程仍先 resolve legacy plan / bundle：`llm-handoff-builder.js:2711-2724`
- `buildRuntimeNodeCards()` 仍传入 `compiledPackContractBundle`：`llm-handoff-builder.js:2729-2733`
- `contextBrief.compiledGenerationTaskPlan` 仍被补入：`llm-handoff-builder.js:2751-2753`
- `runtimeExecutionPlan` 仍接收 `compiledGenerationTaskPlan`：`llm-handoff-builder.js:2766-2778`
- drafting checklist 仍读 `themeScopedSharedRepairContracts` 与 `compiledNodeExecutionProfileBundle`：`llm-handoff-builder.js:2866-2881`
- `contractRuntimeSnapshot` 仍暴露 `compiledGenerationTaskPlan / compiledPackContractBundle / compiledNodeExecutionProfileBundle`：`llm-handoff-builder.js:2886-2913`

裁决：

| 字段组 | 判定 | 主链替代路径 | 处理 |
|---|---|---|---|
| handoff 中的 legacy plan/bundle resolve | `legacy_only_remaining` | 后续应由 RNC card / active context 提供 | 第一阶段不同步切 |
| contextBrief 中的 compiledGenerationTaskPlan | `dual_read_needed` | `generationTaskPlanSkeleton` | 先双读并标记 compatibility source |
| runtimeNodeCards 输入 | `dual_read_needed` | RNC 新入参 | 等 card builder 先完成双读 |
| contractRuntimeSnapshot | `dual_read_needed` | summaries + cards + diagnostics | 可先增加 summary snapshot，不移除 legacy |
| draftingChecklist legacy hints | `legacy_only_remaining` | 后续应由 card payload 或 promptAssemblyPolicy 提供 | 不在本轮改 |

总判断：

`llm-handoff-builder` 不应与 RNC card builder 同步完全切换。它处在 TR prompt/handoff 交界处，既有 legacy bridge 重建逻辑，也有 prompt-facing snapshot。第一阶段只允许它读取并暴露 PMA summaries 作为诊断，不应改变正式 prompt 组装行为。

## 5. 第一阶段切换建议

### 阶段 1：RNC 读源诊断与低风险字段主链优先

目标：

- 不改变 card 行为。
- 给 card builder 增加主链输入 envelope。
- 对低风险字段改为主链优先，legacy fallback。

建议先改：

1. `build-finisher-card.js`
2. `build-first-draft-card.js`

可切字段：

- `packKind`
- `themeId`
- `audienceMode`
- `outputContract`
- `openingRequirement`
- `closureRequirement`
- `targetLengthRange`
- `runtimePolicySummary`
- `factAdmissionBridgeSummary`
- `expressionBoundarySummary` 仅作为 diagnostics
- `repairRestrictionSummary` 仅作为 diagnostics
- `executionProfileSummary` 仅作为 diagnostics

必须保留 fallback：

- `firstDraftProfile`
- `requiredActionSemantics`
- `expressionBoundaryContract`
- `finisherPolicy`
- `readinessPolicy`

### 阶段 2：draftCheck / repair 双读

目标：

- 让 draftCheck / repair card 读主链 summary 做 source trace。
- 完整执行 payload 仍从 legacy artifact 读取。
- 对每个关键 payload 输出 mismatch diagnostics。

建议改：

1. `build-draft-check-card.js`
2. `build-repair-card.js`

必须双读：

- `effectiveRequiredPointObligationContract`
- `draftCheckContract.forbidden`
- `formatRequirements`
- `restrictedPartialRepairContract`
- `themePatchProfile`
- `coreActionSemanticLocks`
- `issueRouteMatrix`
- `emptyOutputProtectionPolicy`
- `repairProfile`

暂不切：

- `themeScopedSharedRepairContracts`
- `selectedScene.weatherRole/localityRole`
- `requiredActionSemantics`

### 阶段 3：PMA / AC 输出 payload 级 projection

目标：

让 RNC 不再需要从 `compiledGenerationTaskPlan` 拆执行 payload。

PMA / AC 后续需要补的主链 payload：

- `generationActionSemanticsProjection`
- `generationObligationPayload`
- `validationObligationPayload`
- `expressionBoundaryProjection`
- `repairRestrictionProjection`
- `executionProfileProjection`
- `factRoleContractProjection`
- `sharedRepairContractProjection`
- `finisherPolicyProjection`

这些对象必须由 PMA / AC 从 Pack 声明式资产和 policy 编译 / 组装，不得由 RNC 临时拼装。

### 阶段 4：handoff 滞后切换

目标：

- 在 card builder 已经主链优先且 payload projection 成熟后，再改 handoff。
- 停止在 handoff 内重建 `compiledGenerationTaskPlan`。
- `compiledGenerationTaskPlan / compiledPackContractBundle / compiledNodeExecutionProfileBundle` 只保留在 diagnostics，不进入 prompt-facing 主输入。

第一阶段 handoff 只做：

- 读取 `generationTaskPlanSkeleton` 与 summaries 进入 `contractRuntimeSnapshot` 的 diagnostics 区。
- 标记 `compiledGenerationTaskPlanCompatibilitySource = "legacy_compiled_generation_task_plan"`。
- 不改正式 prompt payload。

## 6. 对核心问题的回答

### 6.1 RNC 第一阶段切换是否已经可以开始

可以开始。

但第一阶段不是“一次性去掉 legacy artifact”，而是：

- 主链 skeleton / summary 优先读取低风险字段。
- legacy artifact 保留为 fallback。
- 对所有仍需 legacy payload 的字段标记 readMode。

### 6.2 第一阶段最适合切哪些 card builder

优先顺序：

1. `build-finisher-card.js`：字段少、风险低，适合先切 packKind、policy source、diagnostics。
2. `build-first-draft-card.js`：可先切 packKind/theme/audience、outputContract、opening/closure。
3. `build-draft-check-card.js`：先双读 validation source 与 obligation source，不先改 checker payload。
4. `build-repair-card.js`：最后切，先只切 coverage diagnostics 与 policy summaries。

### 6.3 `llm-handoff-builder` 是否应同步切

不应同步完全切。

它应该滞后于 card builder，原因：

- 它仍会调用 active request compiler 构建 legacy plan / bundle。
- 它仍把 `compiledGenerationTaskPlan` 放进 `contextBrief` 和 `runtimeExecutionPlan`。
- 它仍把 legacy bundle 放进 `contractRuntimeSnapshot`。
- 它还承担 prompt-facing 组装，一旦同步切换，风险直接进入生成输入。

建议：handoff 第一阶段只增加主链 summaries 的诊断展示，不改变正式 prompt 行为。

### 6.4 request-compiler 从关键路径退出的第一阶段阻塞项

阻塞项如下：

| 阻塞项 | 当前表现 | 解除条件 |
|---|---|---|
| RNC 入参仍以 `compiledPackContractBundle` 为主 | 所有 card builder 函数签名都依赖 bundle | RNC 支持 `generationTaskPlanSkeleton + summaries + activeContext` 主输入 |
| action semantics 没有主链 payload | firstDraft 仍读 `selectedActionPoints / weatherActionPoints / localityActionPoints` | PMA / AC 输出 `generationActionSemanticsProjection` |
| checker 执行合同没有主链 payload | draftCheck 仍读 obligationContract / forbiddenRules / formatRequirements | PMA / AC 输出 `validationObligationPayload` |
| repair 主题 patch 没有主链 payload | repair 仍读 `themePatchProfile / coreActionSemanticLocks` | PMA / AC 输出 `repairRestrictionProjection` |
| shared repair 没有主链 payload | repair/handoff 仍读 `themeScopedSharedRepairContracts` | PMA / AC 输出 `sharedRepairContractProjection` |
| execution profile 仍只是 summary | RNC 仍需 firstDraft/draftCheck/repair/finisher profile 完整对象 | PMA / AC 输出 `executionProfileProjection` |
| handoff 仍可重建 legacy bridge | `resolveCompiledGenerationTaskPlanForHandoff()` 可调用 requestCompiler | RNC 切换完成后，handoff 停止重建 legacy plan |

## 7. 给 Ampere 的最小实施清单

### 7.1 RNC 输入 envelope

新增可选输入，不改变现有调用行为：

```js
{
  runtimeStrategyEnvelope,
  activePackRuntimeContext,
  generationTaskPlanSkeleton,
  generationObligationSummary,
  validationObligationSummary,
  runtimePolicySummary,
  factAdmissionBridgeSummary,
  factAdmissionSourceSnapshot,
  expressionBoundarySummary,
  repairRestrictionSummary,
  executionProfileSummary,
  legacyCompiledGenerationTaskPlan,
  legacyExecutionProfile
}
```

注意：第一阶段可继续传 `compiledPackContractBundle`，但不得把新增字段再塞回 legacy bundle。

### 7.2 字段级 read diagnostics

每张 card 增加字段级诊断：

```json
{
  "rncReadMode": "main_chain_summary_first | dual_read | legacy_payload",
  "fieldReadDiagnostics": [
    {
      "fieldGroup": "output_contract",
      "mainChainPath": "requestContext.generationTaskPlanSkeleton.outputContract",
      "legacyPath": "compiledPackContractBundle.compiledGenerationTaskPlan.outputContract",
      "selectedSource": "main_chain_skeleton",
      "legacyFallbackUsed": false,
      "riskClass": "low_read_only"
    }
  ]
}
```

### 7.3 第一批改动文件

| 文件 | 第一阶段改什么 | 不改什么 |
|---|---|---|
| `modules/runtime-node-card-compiler/build-finisher-card.js` | packKind 与 policy diagnostics 主链优先 | 不移除 finisherPolicy/readinessPolicy fallback |
| `modules/runtime-node-card-compiler/build-first-draft-card.js` | packKind/theme/audience、outputContract、opening/closure 主链优先 | 不改 requiredActionSemantics payload |
| `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js` | 透传 PMA skeleton/summaries 到 card builder | 不取消 compiledPackContractBundle 入参 |
| `modules/runtime-node-card-compiler/index.js` | `buildRuntimeNodeCards()` 允许接收主链 envelope | 不改外部正式行为 |
| `modules/tr/llm-handoff-builder.js` | 只增加 summaries diagnostics，不改正式 prompt 输入 | 不停止 legacy plan/bundle resolve |

### 7.4 第二批改动文件

| 文件 | 第二阶段改什么 | 前提 |
|---|---|---|
| `build-draft-check-card.js` | validation / obligation 双读与 mismatch diagnostics | 第一阶段 diagnostics 稳定 |
| `build-repair-card.js` | repair restriction coverage 主链优先，themePatch 双读 | PMA summary 与 legacy coverage 对齐 |
| `llm-handoff-builder.js` | 读取 RNC card 的 read diagnostics | card builder 已输出字段级 readMode |

### 7.5 PMA / AC 后续 payload 补充

Ampere 不应在 RNC 内补业务合同。缺 payload 时应回 PMA / AC：

- `generationActionSemanticsProjection`
- `validationObligationPayload`
- `expressionBoundaryProjection`
- `repairRestrictionProjection`
- `executionProfileProjection`
- `factRoleContractProjection`
- `sharedRepairContractProjection`
- `finisherPolicyProjection`

## 8. 给 Tracewatch 的专项复验清单

### 8.1 RNC 主链骨架读取专项

每组样本输出：

- `generationTaskPlanSkeleton.mainChainOwnedFields`
- `legacyOnlyFieldsRemaining`
- 每张 card 的 `rncReadMode`
- 每个字段组的 `selectedSource`
- `legacyFallbackUsed`
- `mismatchDiagnostics`

验收重点：

- `outputContract / openingRequirement / closureRequirement` 已主链优先。
- `packKind/theme/audience` 不再依赖 taskPlan fallback。
- legacy fallback 必须可见，不能静默发生。

### 8.2 dual read 专项

重点字段：

- `obligationContract`
- `forbiddenRules`
- `formatRequirements`
- `expressionBoundaryContract`
- `restrictedPartialRepairContract`
- `themePatchProfile`
- `executionProfileBundle`

验收重点：

- summary 与 legacy payload 的 sourceRef / sourceSetId 能对齐。
- 不一致时继续用 legacy payload，并输出 mismatch。
- 不允许用 count 替代完整合同。

### 8.3 handoff 滞后切换专项

检查：

- handoff 是否只增加 summaries diagnostics。
- `compiledGenerationTaskPlanCompatibilitySource` 是否仍可见。
- 正式 prompt payload 是否未变化。
- 是否仍有 requestCompiler bridge rebuild hit。

验收重点：

- card builder 未完成双读前，handoff 不抢先改生成输入。

## 9. 非目标

本裁决不处理：

- School 文案自然度。
- checker / repair / finisher 执行逻辑。
- draft-check issue 规则。
- repair prompt。
- traffic / food / home 等主题细节。
- weekly_5m / holiday_30m 专项合同。
- request-compiler 退役实现。

## 10. 最终结论

当前关键问题已经不是 PMA-v2 缺不缺主链 skeleton，而是 RNC 是否继续直接消费 legacy artifact。

结论：

- PMA-v2 已足以支持 RNC 第一阶段切换。
- 第一阶段应从 `finisherCard` 与 `firstDraftCard` 的低风险字段开始。
- `draftCheckCard` 与 `repairCard` 必须先做双读，不可直接去 legacy payload。
- `llm-handoff-builder` 应滞后于 card builder。
- `request-compiler` 从关键路径退出的剩余阻塞，主要是 RNC 所需的 payload 级 projection 尚未全部由 PMA / AC 提供。

一句给实现者的执行口径：

> RNC 可以先改“读谁”为主链优先，但不能在没有 payload 级主链投影前改“执行什么”；summary 负责证明来源和覆盖，payload 才能驱动 checker / repair / finisher。
