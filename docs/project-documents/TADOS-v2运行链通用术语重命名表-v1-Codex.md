# TADOS v2 运行链通用术语重命名表 v1

作者：Codex  
日期：2026-05-03

## 1. 目标

本表用于统一 `pma-v2 / active-context-v2 / rnc-v2 / tr-v2 / runtime-v2` 的正式术语。

裁决原则：

1. 主链术语必须描述平台机制，不描述某个业务的默认解释。
2. 主链术语不得保留 School、提醒公告、天气触发等历史语义暗示。
3. 重命名时不允许保留 alias、fallback、legacy、compatibility bridge、双写字段。
4. 只有“正式导出名、正式合同名、正式测试名”统一后，才算完成重命名。

## 2. 术语分级

### 2.1 必须改

| 旧名 | 新名 | 模块范围 | 原因 |
| --- | --- | --- | --- |
| `themeId` | `scenarioRef` | `pma-v2` 起点及下游引用 | `theme` 仍明显带业务主题路由含义 |
| `audienceMode` | `recipientProfileRef` | `pma-v2` 起点及下游引用 | `audience` 偏内容分发解释 |
| `channelMode` | `transportProfileRef` | `pma-v2` 起点及下游引用 | `channel` 容易回到短信/群发业务解释 |
| `deliveryMode` | `deliveryProfileRef` | `pma-v2` 起点及下游引用 | `mode` 过宽，且偏旧内容投递口径 |
| `packSelection` | `executionRoute` | `pma-v2 / active-context-v2 / tr-v2 / diagnostics` | 其本质是执行路由决议，不是推荐式选择结果 |
| `selectionStatus` | `routeStatus` | 同上 | 与 `executionRoute` 保持一致 |
| `selectionContext` | `routeContext` | 同上 | 其本质是路由上下文 |
| `neutralSelectionRefs` | `routeRefs` | `pma-v2 / tr-v2` | `neutral` 属于迁移期说法，不适合作正式名 |
| `locality` | `applicabilityScope` | `runtime-v2` 为主，向上游扩散 | `locality` 太像地理本地化，不像通用适用范围 |
| `timing` | `temporalContext` | `runtime-v2` 为主，向上游扩散 | `timing` 太口语，也容易被理解成提醒时间 |
| `regional_or_temporal_overlays` | `conditional_overlays` | `runtime-v2 rule layer` | 应表达条件叠加机制，而非地区/时间补丁 |
| `time_triggers` | `contextual_triggers` | `runtime-v2 rule layer` | 应表达上下文触发机制，而不是时间专项触发 |
| `regionSelector` | `scopeSelector` | `runtime-v2 rule/fact layer` | 不应默认是行政区选择器 |
| `audienceScope` | `recipientScope` | `runtime-v2 rule layer` | 与上游 `recipientProfileRef` 对齐 |
| `warningTags` | `signalTags` | `runtime-v2` | `warning` 仍偏告警类业务 |
| `timeFact` / `timeFacts` / `timeFactSource` | `dynamicFact` / `dynamicFacts` / `dynamicFactSource` | `runtime-v2` | 当前已不应再把动态事实解释窄成时间事实 |
| `timeFactNetworkVerifier` | `dynamicFactVerificationExecutor` | `runtime-v2` | 其职责是动态事实核验执行，不应带时间事实口径 |
| `weatherResolve*` 专名链 | 全部删除或并入 `dynamicFactTrigger*` / `dynamicFactDiagnostics` | `runtime-v2` | 属于单一事实类型专名链，不可保留在主链 |
| `firstDraftCard` | `draftGenerationCard` | `rnc-v2` | 更准确表达生成阶段 |
| `draftCheckCard` | `draftValidationCard` | `rnc-v2` | `check` 太弱，实际是验证合同 |
| `repairCard` | `draftRevisionCard` | `rnc-v2` | `repair` 偏旧链补丁语义 |
| `finisherCard` | `finalizationCard` | `rnc-v2` | `finisher` 偏实现名 |
| `firstDraft` | `initialDraft` | `tr-v2` | 更中性 |
| `draftCheck` | `draftValidation` | `tr-v2` | 更准确 |
| `repair` / `repairedDraft` | `revision` / `revisedDraft` | `tr-v2` | 更通用 |
| `finisher` | `finalization` | `tr-v2` | 更通用 |

### 2.2 建议改

| 旧名 | 新名 | 模块范围 | 原因 |
| --- | --- | --- | --- |
| `normalizedRequest` | `normalizedInput` | `pma-v2` | 主链处理的是输入投影，不一定总是 request 语义 |
| `requestAdaptation` | `inputProjection` | `pma-v2 / tr-v2` | 更贴近确定性投影本质 |
| `strategyEnvelope` | `executionStrategyContext` | `pma-v2 / active-context-v2` | `envelope` 太抽象 |
| `managedRequestV2` | `preparedRequestV2` | `pma-v2 / active-context-v2` | `managed` 是历史口径 |
| `factAdmissionSnapshot` | `admittedFactSnapshot` | `pma-v2 / active-context-v2 / runtime-v2` | 更直接 |
| `factAdmissionSourceSnapshot` | `factAdmissionSourceSummary` | `pma-v2` | `snapshot` 太重 |
| `factAdmissionBridgeSummary` | `factAvailabilitySummary` | `pma-v2 / active-context-v2` | `bridge` 是迁移期词汇 |
| `repairRestrictionSummary` | `revisionConstraintSummary` | `pma-v2` | 与 revision 体系对齐 |
| `executionProfileSummary` | `executionBudgetSummary` | `pma-v2` | 更接近预算语义 |
| `generationTaskPlanSkeleton` | `generationPlanSkeleton` | `pma-v2` | 降低业务任务感 |
| `runtimeStrategyEnvelope` | `executionStrategyContext` | `active-context-v2 / runtime-v2` | 与上游统一 |
| `promptMaterialPlan` | `promptInputPlan` | `active-context-v2 / rnc-v2` | `material` 更像实现词 |
| `latencyProfile` | `executionBudgetProfile` | `active-context-v2 / rnc-v2 / tr-v2` | 更准确表达预算性质 |
| `deliveryDecision` | `outputDeliveryDecision` | `active-context-v2 / rnc-v2 / tr-v2` | 减少歧义 |
| `runtimeExecutionBundleV2` | `executionCardBundleV2` | `rnc-v2 / runtime-v2 / tr-v2` | 更准确表达其是卡片束 |
| `factQueryPlan` | `dynamicFactRequestPlan` | `runtime-v2 / active-context-v2` | 当前主要承载动态事实请求 |
| `networkCheck` | `verificationProbe` | `runtime-v2` | 更中性 |
| `freshnessStatus` | `verificationFreshnessStatus` | `runtime-v2` | 更明确 |
| `sourceMode` / `sourceState` | `verificationSourceMode` / `verificationSourceState` | `runtime-v2 verifier` | 减少泛化歧义 |
| `shortChannelPolicy` | `compactDeliveryPolicy` | `runtime-v2 template layer` | `short channel` 偏业务投递口径 |
| `timeFactId` | `dynamicFactId` | `runtime-v2` | 与动态事实体系一致 |

### 2.3 可以保留

| 当前名 | 模块范围 | 保留原因 |
| --- | --- | --- |
| `intent` | 全链 | 足够中性 |
| `scenario` | 全链 | 已经比 `theme` 中性很多 |
| `inputSlots` | 全链 | 抽象层级正确 |
| `subject` | 全链 | 可表示通用主体 |
| `delivery` | 上游输入 | 只要不再绑定固定业务含义即可保留 |
| `packRuntimePolicy` | 全链 | 含义清楚 |
| `validationPolicy` | 全链 | 中性 |
| `failurePolicy` | 全链 | 中性 |
| `generationObligations` | 全链 | 中性且准确 |
| `validationObligations` | 全链 | 中性且准确 |
| `outputContract` | 全链 | 中性 |
| `diagnostics` | 全链 | 中性 |
| `formalInputPresent` / `formalInputStatus` | 全链 | 合同语义清楚 |

## 3. 文件级优先迁移清单

### 3.1 第一批：立即执行

1. `modules/runtime-v2/**`
2. `modules/pma-v2/**`
3. 对应严格测试

目标：

- 清掉最明显的业务化/迁移期术语
- 先把最底层的正式合同名改成中性机制名
- 不保任何旧名

### 3.2 第二批：依赖第一批结果

1. `modules/active-context-v2/**`
2. `modules/rnc-v2/**`
3. 其对应测试

目标：

- 让上游正式输入名与下游卡片名完全对齐
- 清理 `packSelection / promptMaterialPlan / latencyProfile` 等桥接词

### 3.3 第三批：最后收束

1. `modules/tr-v2/**`
2. 其对应测试
3. 导出面与诊断面

目标：

- 把执行阶段词汇改成统一的 `generation / validation / revision / finalization`
- 清理所有对旧卡片名和旧路由名的残留引用

## 4. 迁移纪律

1. 禁止保留旧名 alias。
2. 禁止兼容读旧名再写新名。
3. 禁止使用桥接测试保护旧输出。
4. 每一批必须同步改：
   - 模块内部符号
   - 模块导出面
   - 严格测试名与断言
   - 交叉模块调用点

## 5. 当前阶段裁决

当前最优顺序：

1. 先完成 `runtime-v2 / pma-v2`
2. 再完成 `active-context-v2 / rnc-v2`
3. 最后完成 `tr-v2`

原因：

- `runtime-v2` 与 `pma-v2` 是全链术语源头
- `active-context-v2 / rnc-v2` 是合同投影层
- `tr-v2` 是执行层，放最后改最稳

