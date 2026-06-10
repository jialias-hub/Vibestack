# TADOS 运行期新主链业务侵入全盘审查裁决 v1

任务号：task_143X  
负责人：Verdo  
日期：2026-05-01  
任务性质：架构审计与裁决，不改运行时代码

## 0. 一句话裁决

v2 新链不能称为“完全通用主链”。当前应定性为：

> 结构已通用，但仍有明显业务形状残留。

核心原因不是 PMA-v2 / AC-v2 / RNC-v2 / TR-v2 大量写入了 School 具体规则，而是新主链把部分 School 的字段形状、合同命名和上下文结构当成了主链字段继续传递。明确业务侵入主要集中在 `modules/runtime-node-card-compiler/*` 旧桥接层；v2 核心的问题主要是“业务形状残留”和“兼容读取未退出”。

正式执行口径：

> 新主链下一步应先做去业务形状化，再继续扩大字段切换；不得把 `themeId / audienceMode / schoolContext / dismissalStudentOralExpressionBoundaryContract / studentAudienceBoundaryContract` 这类 Pack 投影形状当成长期主链真相源。

本轮不做：

- 不改运行时代码。
- 不切正式流量。
- 不改 TR / checker / repair / finisher 正式行为。
- 不修 School 文案。
- 不新增 School 业务规则。
- 不把旧链兼容读取误判成 v2 核心已经完全通用。

## 1. 判定标准

### 1.1 通用抽象

定义：字段或对象可以被不同 Pack 复用，不预设某个业务世界观。

典型对象：

- `generationObligations`
- `validationObligations`
- `runtimePolicySummary`
- `deliveryDecision`
- `promptMaterialPlan`
- `repairPolicy`
- `failurePolicy`
- `generationTaskPlanSkeleton` 的骨架能力

裁决：可以留在主链，但内部字段仍需逐项审查。

### 1.2 业务形状残留

定义：主链没有直接写业务规则，但把某个 Pack 的字段形状、合同命名、上下文结构当成主链通用字段。

典型对象：

- `themeId`
- `audienceMode`
- `schoolContext`
- `generationPlan.primaryTheme`
- `sceneBundle.themeId`
- `weatherAdmissionContract`
- `compiledWeatherFact`

裁决：这是当前 v2 新链的主要问题。它不等同于直接写 School 文案，但会把 School 的业务坐标系扩散成未来 Pack 的接口约束。

### 1.3 明确业务侵入

定义：主链或桥接层直接知道具体业务场景、具体 PackKind、具体受众、具体 School 合同或具体业务字段语义。

典型对象：

- `dismissal_1m`
- `studentAudienceBoundaryContract`
- `dismissalStudentOralExpressionBoundaryContract`
- `parentResponsibilityTransferAllowed`
- `studentIsPrimaryActor`
- `packKind === "dismissal_1m"` / `packKind !== "dismissal_1m"` gate

裁决：在 v2 核心中应禁止继续扩散；在旧桥接层中可短期保留，但必须被诊断为 compatibility path，不得作为新主链通用能力。

## 2. 新主链总体判断

| 问题 | 裁决 |
|---|---|
| v2 新链是否已经完全通用 | 否。结构已通用，但仍有明显业务形状残留。 |
| 最主要问题 | 主链承接了业务字段形状。 |
| 次要问题 | 兼容读取未退出，尤其是 RNC 旧 card builder 和 handoff 仍会读 legacy artifact。 |
| 明确业务侵入集中点 | `modules/runtime-node-card-compiler/*` 旧桥接层。 |
| v2 核心是否大量写 School 规则 | 未发现大量直接规则侵入；主要是字段形状与合同命名侵入。 |
| 下一步优先级 | 先做去业务形状化，再继续扩大字段切换。 |

## 3. 字段与合同级审查表

| 对象 | 所在文件 | 当前读取/使用位置 | 上游来源 | 定性 | 是否阻塞完全通用化 | 裁决 |
|---|---|---|---|---|---|---|
| `generationObligations` | `modules/active-context-v2/index.js`、`modules/rnc-v2/index.js`、`modules/tr-v2/build-first-draft-prompt-payload.js` | AC 组装，RNC 投影，TR 生成 payload | PMA / runtime contracts | 通用抽象 | 否 | 可保留；要求 payload 来源可追溯。 |
| `validationObligations` | `modules/active-context-v2/index.js`、`modules/rnc-v2/index.js` | AC 组装，RNC 投影 draft check card | PMA / runtime contracts | 通用抽象 | 否 | 可保留；不得写 School pointId 特判。 |
| `runtimePolicySummary` | `modules/pma-v2/compile-runtime-policy-summary.js`、`modules/active-context-v2/index.js` | PMA 编译，AC 消费 | Pack policy / legacy bridge | 通用抽象 | 否 | 可保留；只表达策略摘要，不承载业务话术。 |
| `factAdmissionSnapshot` | `modules/pma-v2/build-fact-admission-source-snapshot.js` | PMA 构建事实准入快照 | provider admission / compiled plan | 抽象本身通用 | 否 | 可保留，但 weather 专项字段需迁为通用 fact projection。 |
| `generationTaskPlanSkeleton` | `modules/pma-v2/compile-generation-task-plan-skeleton.js` | PMA 输出主链骨架 | PMA summaries / compatibility artifact | 骨架通用，内部有残留 | 是，P1 | 保留骨架；重命名和改造内部 `audience_theme_pack_kind` 字段组。 |
| `mainChainInputRefs` | `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js` | RNC 旧编译器记录主链输入引用 | active context / PMA summaries | 通用诊断结构 | 否 | 可保留，用于切换诊断，不应驱动业务规则。 |
| `packKind` | `modules/pma-v2/resolve-pack-selection.js`、`modules/pma-v2/build-strategy-envelope.js`、`modules/tr-v2/prepare-runtime-session.js` | Pack 选择、runtime envelope、TR session | requestContext / rawInput | 业务形状残留 | 是，P1 | 作为 Pack variant 兼容字段可暂留；终局应进入 `packVariantRef` 或 `selectionRef`。 |
| `themeId` | `modules/pma-v2/*`、`modules/tr-v2/*`、`modules/runtime-node-card-compiler/*` | 选择、意图、prompt locked contract、RNC 读取 | requestContext / packSelection / taskPlan | 伪通用字段 | 是，P0 | 不应作为主链真相源；改为通用 `intentTargetRef` / `domainTargetRef`，`themeId` 只做 Pack 投影值。 |
| `audienceMode` | `modules/pma-v2/*`、`modules/tr-v2/*`、`modules/runtime-node-card-compiler/*` | channel、audience、prompt locked contract | requestContext / packSelection / expression boundary | 伪通用字段 | 是，P0 | 不应作为主链受众模型；改为通用 `audienceTargetRef` / `deliveryAudienceRef`。 |
| `schoolContext` | `modules/pma-v2/normalize-request.js`、`modules/pma-v2/build-request-adaptation.js`、`modules/pma-v2/build-managed-request-v2.js` | audience fallback、hasAudience、grade fallback | raw input | 业务形状残留 | 是，P0 | 必须从 PMA-v2 主路径移出；由 Pack adapter 转成通用 `audienceContext` / `domainContext` 后再入主链。 |
| `generationPlan.primaryTheme` | `modules/pma/managed-request-builder.js` | 旧 managed request 组装 theme | legacy compiled request context | 业务形状残留 | 是，P1 | 仅作为兼容读取；不要进入 v2 终局字段。 |
| `sceneBundle.themeId` | `modules/pma/managed-request-builder.js` | 旧链 scene/theme 读取 | legacy compiled request context | 业务形状残留 | 是，P1 | 仅保留为 compatibility artifact source，不作为主链场景模型。 |
| `runtimeStrategyEnvelope` | `modules/pma-v2/build-strategy-envelope.js` | 输出 `packKind/themeId/audienceMode/gradeBand` | packSelection / requestContext / rawInput | 名称通用，字段有业务形状 | 是，P0/P1 | 保留 envelope 概念；字段改为通用 selection target、audience target、delivery profile。 |
| `dismissalStudentOralExpressionBoundaryContract` | `modules/pma-v2/compile-expression-boundary-summary.js`、`modules/runtime-node-card-compiler/*` | PMA summary 读取，RNC 旧 card 读取完整合同 | compiledGenerationTaskPlan / compiledPackContractBundle | 明确业务侵入 | 是，P0 | 迁出主链命名；改为 Pack-defined `expressionBoundaryContract`，School 子字段只在 Pack payload 内存在。 |
| `studentAudienceBoundaryContract` | `modules/pma-v2/compile-expression-boundary-summary.js`、`modules/runtime-node-card-compiler/*` | PMA 摘要受众边界，RNC checker/repair card | expression boundary contract | 明确业务侵入 | 是，P0 | 改为通用 `audienceBoundaryPolicy`，student/parent 细节留在 Pack contract。 |
| `restrictedPartialRepairContract` | `modules/pma-v2/compile-repair-restriction-summary.js`、`modules/runtime-node-card-compiler/*` | PMA 摘要，RNC repair card | compiledGenerationTaskPlan / compiledPackContractBundle | 抽象可通用，字段有 School 形状 | 是，P0/P1 | 升级为通用 `repairRestrictionPolicy`；School 的学生/家长责任字段下沉到 Pack policy payload。 |
| `parentResponsibilityTransferAllowed` | `modules/pma-v2/compile-repair-restriction-summary.js` | 受众责任摘要 | restricted partial repair contract | 明确业务侵入 | 是，P0 | 不应作为 PMA-v2 通用 summary 字段；改为 Pack-specific constraint item。 |
| `studentIsPrimaryActor` | `modules/pma-v2/compile-repair-restriction-summary.js` | 受众责任摘要 | restricted partial repair contract | 明确业务侵入 | 是，P0 | 不应作为主链通用字段；改为 `primaryActorPolicy` 的 Pack-defined value。 |
| `weatherAdmissionContract` | `modules/pma-v2/compile-fact-admission-bridge-summary.js`、`modules/pma-v2/build-fact-admission-source-snapshot.js`、`modules/pma/managed-request-builder.js` | fact bridge / snapshot 兼容读取 | compiled plan | 业务形状残留 | 是，P1 | 改为通用 admitted fact contract；weather 只能作为 fact type 样本。 |
| `compiledWeatherFact` | `modules/pma-v2/build-fact-admission-source-snapshot.js`、`modules/pma/managed-request-builder.js` | fact snapshot 兼容读取 | compiled plan | 业务形状残留 | 是，P1 | 改为 `compiledAdmittedFact` 或 fact projection 列表。 |
| `weather_now` default | `modules/pma-v2/build-fact-admission-source-snapshot.js` | compatibility fact 默认 factType | compiledWeatherFact fallback | 明确专项桥残留 | 是，P0/P1 | 禁止作为通用 fact admission 默认值；只能以兼容诊断暴露。 |
| `packKind === "dismissal_1m"` gate | `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js` | 选择 `node_card_primary` profile | packKind | 明确业务侵入 | 是，P0 | 改为 policy admission / profile mode gate；旧桥接层短期可诊断保留。 |
| `packKind !== "dismissal_1m"` gate | `modules/runtime-node-card-compiler/build-first-draft-card.js`、`build-draft-check-card.js`、`build-repair-card.js`、`build-finisher-card.js` | 旧 card builder 只支持 dismissal_1m | packKind | 明确业务侵入 | 是，P0 | 不得迁入 RNC-v2；旧桥接层需标记 unsupported reason 与 legacy path。 |
| `runtimeStrategyEnvelope.gradeBand` | `modules/pma-v2/build-strategy-envelope.js` | 从 `audience.gradeConsumptionBand` 或 `schoolContext.gradeDetail` 取值 | raw input | 业务形状残留 | 是，P1 | 改为通用 `audienceCapabilityBand` 或 Pack-projected audience attribute。 |
| `packKindAuthoritySummary` | `modules/pack-runtime-policy.js` | policy diagnostics | source authority contract | 命名残留 | 否，P2 | 改名为 `selectionAuthoritySummary` / `packVariantAuthoritySummary`。 |

## 4. 文件级裁决

### 4.1 `modules/pma-v2`

当前状态：

- `build-request-adaptation.js` 读取 `requestContext.themeId`、`requestContext.audienceMode`，并 fallback 到 `rawInput.schoolContext`。
- `build-strategy-envelope.js` 输出 `packKind/themeId/audienceMode/gradeBand`，其中 `gradeBand` 可来自 `rawInput.schoolContext.gradeDetail`。
- `build-managed-request-v2.js` 顶层 `audience` fallback 到 `rawInput.schoolContext`，并把 `packSelection.themeId` 写成 `intent.scenario`。
- `compile-expression-boundary-summary.js` 读取 `dismissalStudentOralExpressionBoundaryContract` 与 `studentAudienceBoundaryContract`。
- `compile-repair-restriction-summary.js` 读取 `restrictedPartialRepairContract`，并摘要 `studentIsPrimaryActor`、`parentResponsibilityTransferAllowed`。
- `compile-fact-admission-bridge-summary.js` 与 `build-fact-admission-source-snapshot.js` 仍处理 `weatherAdmissionContract`、`compiledWeatherFact`。

裁决：

PMA-v2 是主链接管的正确位置，但当前仍把 School 形状当成 request adaptation / policy summary 的字段形状。PMA-v2 下一步优先任务不是继续扩字段，而是把这些字段改成通用 target、audience、fact、boundary、repair policy 投影。

### 4.2 `modules/active-context-v2/index.js`

当前状态：

- 主要消费 `packSelection`、`requestAdaptation`、`runtimePlan`。
- 组装 `generationObligations`、`validationObligations`、`promptMaterialPlan`、`latencyProfile`、`syncRepairPolicy`、`admittedFacts`、`factRequirements`、`deliveryDecision`。
- summary 仍输出 `packKind/themeId/audienceMode`。

裁决：

AC-v2 结构基本通用。主要问题是 selection 字段仍沿用 Pack 业务坐标；这属于业务形状残留，不是 AC 自己写业务语义。AC-v2 后续应消费 PMA 的通用 target object，而不是继续公开 `themeId/audienceMode` 为主链字段。

### 4.3 `modules/rnc-v2/index.js`

当前状态：

- card V2 使用 `generationObligations`、`validationObligations`、`repairPolicy`、`failurePolicy`、`deliveryDecision` 等通用对象。
- 仍有 `compiledPackContractBundle` fallback 与 `sourceRefs` 兼容引用。

裁决：

RNC-v2 是当前最接近通用执行投影的层。其主要问题是兼容读取未退完，不是明显业务侵入。第一阶段可继续做主链优先读取与双读诊断，但前提是 PMA/AC 先把业务形状变成通用投影。

### 4.4 `modules/tr-v2`

当前状态：

- `build-first-draft-prompt-contract.js` 和 `build-first-draft-prompt-payload.js` 输出 `packKind/themeId/audienceMode`。
- `buildAudienceExecutionGuidance()` 消费 `validationPolicy.audienceBoundaryPolicy.allowedHelpTargets / forbiddenTransfers`，本身偏通用。
- 未发现 TR-v2 直接写 `dismissal_1m / parent_group / School 主题动作点` 作为规则。

裁决：

TR-v2 作为执行层基本保持通用，但 selection 字段仍是伪通用。后续应把 `locked_contract.themeId/audienceMode` 改为通用 `lockedTargetRef / lockedAudienceRef`，避免 TR payload 固化 School 的主题/受众命名。

### 4.5 `modules/runtime-node-card-compiler`

当前状态：

- `build-runtime-execution-bundle.js` 存在 `packKind === "dismissal_1m"` gate。
- `build-first-draft-card.js`、`build-draft-check-card.js`、`build-repair-card.js`、`build-finisher-card.js` 均存在 `packKind !== "dismissal_1m"` unsupported gate。
- 多个 card builder 直接读取 `dismissalStudentOralExpressionBoundaryContract`、`studentAudienceBoundaryContract`、`restrictedPartialRepairContract`、`themeScopedSharedRepairContracts`。

裁决：

这是当前明确业务侵入的集中点，但它属于旧 RNC compiler / compatibility path，不应据此否定 RNC-v2 的通用结构。治理方式不是在这些文件继续加 School 条件，而是让它们被 RNC-v2 的通用 card projection 替代；短期必须保留诊断，标明 `legacyCompatibilityPath`、`usedLegacyFallback`、`unsupportedReason`。

### 4.6 `modules/pma/managed-request-builder.js`

当前状态：

- 仍读取 `compiledRequestContext.sceneBundle.themeId`、`generationPlan.primaryTheme`、`compiledRequestContext.audienceMode`。
- 构建 fact admission 时仍读取 `weatherAdmissionContract`、`compiledWeatherFact`。

裁决：

这是旧 PMA 桥接层，不应继续作为通用主链字段来源。可以短期保留兼容，但每个字段都必须有 v2 等价投影或退场计划。

### 4.7 `modules/pack-runtime-policy.js`

当前状态：

- 主要处理 Pack runtime policy 与 authority summary。
- 存在 `packKindAuthoritySummary` 命名。

裁决：

整体偏通用；`packKindAuthoritySummary` 是命名残留，不是明确业务侵入。后续改为 selection / pack variant authority 口径即可。

## 5. 伪通用字段名单

这些字段看起来像主链字段，但本质上是某类 Pack 的业务投影值，不能长期作为主链真相源：

| 字段 | 为什么是伪通用 | 正确方向 |
|---|---|---|
| `themeId` | School 的主题坐标被当成所有业务的 intent target | 改为 `intentTargetRef` / `domainTargetRef`，`themeId` 只做 Pack 内投影。 |
| `audienceMode` | School 的学生/家长受众模式被当成通用 channel | 改为 `audienceTargetRef` / `deliveryAudienceRef`。 |
| `packKind` | 1m/5m/30m 这类 Pack variant 被当成主链 selection 主字段 | 改为 `packVariantRef`，并由 Pack policy 声明含义。 |
| `schoolContext` | 明确 School 输入结构进入 PMA-v2 主路径 | 只能由 School adapter 读取，再投影为通用 `audienceContext` / `domainContext`。 |
| `generationPlan.primaryTheme` | legacy generation plan 里的主题字段被当成主链主题 | 仅可作为 legacy sourceRef。 |
| `sceneBundle.themeId` | School scene 与 theme 绑定形状进入桥接层 | 改为通用 `sceneTargetRef` 或 Pack scene projection。 |
| `weatherAdmissionContract` | 天气事实准入被当成 fact admission 结构 | 改为通用 fact admission contract。 |
| `compiledWeatherFact` | 天气事实被当成 compiled fact 的默认样本 | 改为 admitted fact list / projection。 |

## 6. 优先级裁决

### P0：继续保留会污染主链设计

| 对象 | 处理结论 |
|---|---|
| `schoolContext` 进入 PMA-v2 主路径 | 移出主路径；由 Pack adapter 负责转成通用 context。 |
| `themeId / audienceMode` 作为主链真相源 | 降级为 Pack projection；主链改用 target ref。 |
| `dismissalStudentOralExpressionBoundaryContract` | 迁出主链命名，改为通用 expression boundary contract。 |
| `studentAudienceBoundaryContract` | 改为通用 audience boundary policy。 |
| `parentResponsibilityTransferAllowed / studentIsPrimaryActor` | 作为 Pack-specific constraint，不进入 PMA-v2 通用 summary 字段。 |
| `packKind === "dismissal_1m"` / `packKind !== "dismissal_1m"` gate | 改为 policy admission/profile mode gate；旧桥接层仅保留诊断。 |
| `weather_now` 作为默认 factType | 移入兼容诊断，不作为通用 fact admission 默认值。 |

### P1：应尽快抽象，但不阻塞当前迁移

| 对象 | 处理结论 |
|---|---|
| `packKind` | 改为 `packVariantRef` / `selectionRef`。 |
| `runtimeStrategyEnvelope.gradeBand` | 改为 Pack-projected audience attribute。 |
| `generationTaskPlanSkeleton.mainChainOwnedFields = audience_theme_pack_kind` | 改名为中性 selection 字段组。 |
| `weatherAdmissionContract / compiledWeatherFact` | 改为通用 admitted fact projection。 |
| `generationPlan.primaryTheme / sceneBundle.themeId` | 保留 sourceRef，禁止作为主链 target。 |

### P2：兼容路径退出后再改

| 对象 | 处理结论 |
|---|---|
| `compiledPackContractBundle` sourceRefs | 在 payload projection 完整后退场。 |
| `compiledGenerationTaskPlan` compatibility artifact | 在 RNC / handoff 不再执行读取后退场。 |
| `packKindAuthoritySummary` | 改名即可，不阻塞当前迁移。 |

## 7. 兼容读取与业务侵入的边界

| 类型 | 例子 | 裁决 |
|---|---|---|
| 兼容读取未退干净 | `compiledPackContractBundle`、`compiledGenerationTaskPlan`、`compiledNodeExecutionProfileBundle` 作为 fallback | 不算 v2 核心业务侵入，但必须有 diagnostics 和退场计划。 |
| 业务形状残留 | `themeId`、`audienceMode`、`schoolContext`、`weatherAdmissionContract` | 算新主链通用化阻塞项，优先处理。 |
| 明确业务侵入 | `dismissal_1m` gate、`studentAudienceBoundaryContract`、`parentResponsibilityTransferAllowed` | 在 v2 核心禁止；旧桥接层只可短期诊断保留。 |

关键边界：

- 旧 artifact 被读取，不等于 v2 核心写了业务规则。
- v2 核心把 School 字段形状当成 summary 字段，已经足以阻塞“完全通用主链”。
- 只删 School 字眼不能解决问题；必须把字段模型改成业务中性的 target / audience / fact / policy projection。

## 8. 给 Ampere 的最小实施清单

### 8.1 第一组：PMA-v2 去业务形状化

1. 在 PMA-v2 引入通用 selection target 对象：
   - `packVariantRef`
   - `intentTargetRef`
   - `audienceTargetRef`
   - `deliveryTargetRef`
   - `domainContext`
   - `audienceContext`
2. `schoolContext` 只能由 School adapter 或 Pack adapter 读取，PMA-v2 主路径只接收通用 context。
3. `themeId / audienceMode` 在 PMA-v2 中降级为 Pack projection，不再作为主链真相源。

### 8.2 第二组：boundary / repair 合同泛化

1. `dismissalStudentOralExpressionBoundaryContract` 改为 `expressionBoundaryContract`。
2. `studentAudienceBoundaryContract` 改为 `audienceBoundaryPolicy`。
3. `restrictedPartialRepairContract` 改为通用 `repairRestrictionPolicy`。
4. `parentResponsibilityTransferAllowed / studentIsPrimaryActor` 改为 Pack-specific constraint item，不进入主链通用 summary 的顶层字段。

### 8.3 第三组：fact admission 泛化

1. `weatherAdmissionContract / compiledWeatherFact` 改为 admitted fact projection list。
2. `weather_now` 只能作为兼容 source fact type，不得作为默认 factType。
3. `factAdmissionSnapshot` 保持通用结构，增加 `factTypeSource / compatibilitySourceRef / packDefinedFactType`。

### 8.4 第四组：RNC 旧桥接层 gate 改造

1. `packKind === "dismissal_1m"` 改为 policy admission / profile mode gate。
2. `packKind !== "dismissal_1m"` unsupported gate 改成 `nodeCardProfileCoverageStatus`。
3. 旧 bridge 必须输出：
   - `legacyCompatibilityPath`
   - `usedLegacyFallback`
   - `businessShapeCompatibilityFieldUsed`
   - `unsupportedReason`

### 8.5 第五组：TR-v2 payload 命名调整

1. `locked_contract.themeId` 改为 `lockedTargetRef`。
2. `locked_contract.audienceMode` 改为 `lockedAudienceRef`。
3. `task_objective.themeId/audienceMode` 改为通用 target refs。

## 9. 给 Tracewatch 的复验清单

1. PMA-v2 业务形状专项：
   - 检查主路径是否仍读取 `rawInput.schoolContext`。
   - 检查 `themeId/audienceMode` 是否已降级为 Pack projection。
2. expression / repair 合同泛化专项：
   - 检查 PMA summary 是否仍出现 `dismissalStudentOralExpressionBoundaryContract`、`studentAudienceBoundaryContract`、`parentResponsibilityTransferAllowed`、`studentIsPrimaryActor`。
3. fact admission 泛化专项：
   - 检查 `weatherAdmissionContract/compiledWeatherFact/weather_now` 是否只作为兼容诊断出现。
4. RNC 旧桥接 gate 专项:
   - 检查 `dismissal_1m` gate 是否改成 policy admission/profile mode。
5. TR-v2 payload 命名专项：
   - 检查 prompt payload 是否不再把 `themeId/audienceMode` 当 locked contract 主字段。

## 10. 后续治理顺序

建议顺序：

1. 先做 PMA-v2 selection / audience / domain context 去业务形状化。
2. 再做 expression boundary 与 repair restriction 的通用 policy 投影。
3. 再做 fact admission 的通用 projection。
4. 再做 RNC card builder 的主链优先读取扩大。
5. 最后做 TR-v2 payload 字段命名替换。

理由：

- RNC / TR 只能消费上游已经通用化的投影。
- 如果 PMA-v2 继续输出 `themeId/audienceMode/schoolContext` 作为主字段，RNC 切得越快，School 形状越容易被固定成通用接口。
- 兼容 artifact 退场应排在业务形状泛化之后，否则会把旧字段换名后继续传递。

## 11. 非目标

本裁决不处理以下事项：

- 不裁决 School 文案是否自然。
- 不裁决 dismissal_1m 业务合同内容。
- 不修改 checker / repair / finisher 执行逻辑。
- 不替代 task_137X 的 RNC 字段切换审计。
- 不要求一次删除所有 legacy artifact。
- 不把兼容读取全部判为主链业务污染。

## 12. 最终口径

新主链当前比旧链明显更接近通用架构，但还不能称为完全通用主链。最主要的问题不是主链直接写 School 业务语义，而是主链承接了 School 的业务字段形状；其次是兼容读取未退出；明确业务侵入主要集中在旧 `runtime-node-card-compiler` 桥接层。

下一张 Ampere 实现单应优先处理 PMA-v2 的字段与合同去业务形状化，尤其是：

- `schoolContext`
- `themeId`
- `audienceMode`
- `dismissalStudentOralExpressionBoundaryContract`
- `studentAudienceBoundaryContract`
- `restrictedPartialRepairContract` 内的学生/家长责任字段
- `weatherAdmissionContract / compiledWeatherFact`

只有这些字段先变成通用 target、audience、fact、boundary、repair policy 投影，RNC 和 TR 的后续切换才不会把 School 的业务形状继续带进主链。
