# TADOS llm-handoff-builder 关键路径残留职责与退场裁决 v1

任务号：task_146X  
负责人：Verdo  
日期：2026-05-01  
任务性质：架构审计与退场裁决，不改运行时代码

## 0. 一句话裁决

`modules/tr/llm-handoff-builder.js` 现在仍然“部分是”关键路径必经点。

它不再应该被视为长期 TR 核心模块，也不应继续新增职责；但在当前正式运行链里，它仍承担 handoff 主对象组装、旧 compiled artifact 暴露、node card 装载快照、runtimeExecutionPlan、contractRuntimeSnapshot、pack_authoring_prompt 与旧 TR 节点输入兼容等职责。直接移除会让 `draft-checker`、`repair-instruction-builder`、`production-finisher`、`llm-node-router` 与 `orchestrator` 的多个读取点断开。

正式口径：

> `llm-handoff-builder` 的退场不能从删除文件开始，必须先把 `contractRuntimeSnapshot`、`compiledGenerationTaskPlan`、`runtimeExecutionPlan`、`context_brief`、`pack_authoring_prompt` 的消费者迁到 RNC / TR-v2 / contract snapshot；之后该模块只能保留 compatibility snapshot 生成，最后退出正式执行路径。

本轮不做：

- 不改运行时代码。
- 不切正式流量。
- 不改 TR / checker / repair / finisher 正式行为。
- 不新增 School 特判。
- 不以“兼容需要”为理由，把旧 handoff 模块定为长期主链能力。

## 1. 当前调用事实

### 1.1 正式入口

`modules/tr/orchestrator.js` 仍直接导入并调用：

- `modules/tr/orchestrator.js:11` 导入 `buildLlmHandoff`
- `modules/tr/orchestrator.js:3182` 调用 `buildLlmHandoff(...)`
- 调用后保存到 session store，并作为后续 first draft、draft check、repair、finisher 的共享上下文。

因此在当前正式 TR 链中，它仍是 handoff 主对象的生产者。

### 1.2 直接导出

`modules/tr/llm-handoff-builder.js` 只导出：

- `buildLlmHandoff`

这说明它不是一个细分工具库，而是一个“大对象构造器”。退场时不能只迁一个函数，要拆解它构造的对象图。

### 1.3 关键消费者

当前关键消费者包括：

- `modules/tr/orchestrator.js`
  - 读取 `contractRuntimeSnapshot.compiledPackContractBundle`
  - 读取 `context_brief`
  - 读取 `pack_authoring_prompt`
  - 读取 `runtimeExecutionPlan.nodeExecutionPlans`
  - 读取 `repairCard / finisherCard / firstDraftCard`
- `modules/tr/draft-checker.js`
  - 读取 `contractRuntimeSnapshot.draftCheckCard / repairCard`
  - 读取 `context_brief.compiledGenerationTaskPlan`
  - 读取 `runtimeExecutionPlan.compiledGenerationTaskPlan`
  - 读取 `contractRuntimeSnapshot.compiledGenerationTaskPlan`
  - 读取 `context_brief.audience / sceneBundle / topic`
- `modules/tr/repair-instruction-builder.js`
  - 读取 `context_brief.compiledGenerationTaskPlan`
  - 读取 `contractRuntimeSnapshot.repairCard`
  - 读取 `pack_authoring_prompt.repairStrategies`
  - 读取 `themeScopedSharedRepairContracts`
  - 读取 `context_brief / pack_authoring_prompt` 用于 payload 估算与修补材料。
- `modules/tr/production-finisher.js`
  - 读取 `contractRuntimeSnapshot`
  - 读取 `context_brief.compiledGenerationTaskPlan`
  - 读取 `pack_authoring_prompt.businessPromptAsset`
- `modules/tr/llm-node-router.js`
  - 读取 `context_brief`
  - 读取 `pack_authoring_prompt`
  - 读取 `runtimeExecutionPlan`
  - 读取 `contractRuntimeSnapshot`
  - 读取 `compiled_generation_task / contract_task` prompt payload。

## 2. 当前仍承担的职责清单

| 职责类别 | 职责名称 | 具体做什么 | 谁在读 | 不经过它会断什么 | 是否已有 v2 替代 |
|---|---|---|---|---|---|
| 正式执行前必需职责 | handoff 主对象组装 | 构造 `context_brief`、`locked_core`、`dynamic_checked_facts`、`expression_preferences`、`pack_authoring_prompt` | orchestrator、router、checker、repair、finisher | sessionStore 中没有统一 handoff；旧 TR 节点失去共享上下文 | 部分有，TR-v2 还未接正式流量 |
| 正式执行前必需职责 | `locked_core` 组装 | 输出 requiredPoints、fixedFacts、prohibitedClaims、renderFrame、immutableSegments | draft-checker、repair、orchestrator | checker / repair 的旧锁定材料读取断开 | 可迁到 RNC / contract snapshot，但尚未替代正式路径 |
| 正式执行前必需职责 | node card 装载 | 调用 `buildRuntimeNodeCards()`，把 firstDraft/draftCheck/repair/finisher card 放入 snapshot 与 context | orchestrator、checker、repair、router | 当前 node card primary 读取断开 | RNC-v2 有更合适归属，但旧链仍由 handoff 注入 |
| 正式执行前必需职责 | `compiledGenerationTaskPlan` 解析与重建桥 | 从 request / compiledRequestContext / contextBrief 取旧 plan；必要时调用 requestCompiler `buildCompiledGenerationTaskPlanBridge()` | checker、repair、finisher、router | 旧 required point、事实准入、输出合同、repair 边界读取断开 | PMA-v2 skeleton / summaries 已有摘要；完整 payload 仍未完全替代 |
| 正式执行前必需职责 | `compiledPackContractBundle` 暴露 | 从 requestContext 或 requestCompiler 生成 bundle，并放入 snapshot | orchestrator、RNC 旧编译器、draft-check/repair card | RNC 旧 card builder 与 orchestrator contract bundle 读取断开 | RNC-v2 / active context 正在替代，但正式链未完全切换 |
| 正式执行前必需职责 | `runtimeExecutionPlan` 构建 | 基于 packKind、targetWordLimit、generationPlan 生成 executionTier、firstDraft/repair stage、timeout、maxTokens | orchestrator、llm-node-router、repair payload | repair budget、first draft execution stage 读取断开 | TR-v2 有 runtime session / bundle，但旧运行策略还没全部迁走 |
| 正式执行前必需职责 | `pack_authoring_prompt` 构建 | 汇总业务提示资产、模板、repairStrategies、allowed materials | llm-node-router、repair、production-finisher | 旧 first draft / heavy repair / finisher 材料读取断开 | TR-v2 prompt contract 可替代首稿部分；repair/finisher 未完全替代 |
| 可见性/诊断职责 | `contractRuntimeSnapshot` 聚合 | 把 draftCheckContract、cards、activePackRuntimeContext、legacy diagnostics、compiled artifacts、policy 放在一个 snapshot | checker、repair、finisher、orchestrator、router | 多处诊断与兼容读取断开 | 应迁为独立 contract snapshot builder |
| 可见性/诊断职责 | main chain summary diagnostics | 汇总 PMA summaries、card read modes、legacy artifact dependency | orchestrator、Tracewatch、runtime diagnostics | 切换过程可见性下降 | 可迁给 RNC / TR-v2 diagnostics |
| 可见性/诊断职责 | node card load summary | 汇总 card status 与 profile mode | context_brief、snapshot、router | node card 主路径观测变弱 | 可迁给 RNC bundle summary |
| 兼容桥职责 | activePackRuntimeContext 注入 | 从 request 读取 active context，并放入 snapshot | checker、repair、orchestrator、runtime-node-card-compiler | 旧节点无法读到新主链 summary | RNC / TR-v2 已有更直接入口 |
| 兼容桥职责 | legacy packKind business hint diagnostics | 判断 legacy hint 是否使用，记录 weekly/holiday/dismissal 兼容提示 | router、diagnostics | 旧提示影响是否可追踪 | 应退为 compatibility snapshot only |
| 历史残留但已非关键职责 | packKind 压缩模式映射 | `dismissal_1m -> extreme`、`weekly_5m -> tight` | expression_preferences | 可被 Pack policy 替代 | 已有 Pack runtime policy 方向 |
| 历史残留但已非关键职责 | point-specific drafting guidance | 对具体 pointId / theme 输出旧提示 | draftingChecklist / router | 旧 first draft 提示减少，但新 node card 应承接 | 应尽快退场 |
| 历史残留但已非关键职责 | context brief 业务字段压缩 | 构造 audience、timeWindow、topic、voice 等旧字段 | router、checker、repair、finisher | 旧字段读取减少会受影响 | PMA-v2 / AC-v2 已有中性 context 方向 |

## 3. 残留职责矩阵

| 职责名称 | 当前来源 | 当前消费者 | 是否关键路径 | 是否已有 v2 替代 | 退场优先级 | 建议去向 |
|---|---|---|---|---|---|---|
| handoff 主对象组装 | `buildLlmHandoff()` | `orchestrator`、sessionStore | 是 | 部分 | P1 | TR-v2 runtime session + RNC bundle |
| `locked_core` | extension / renderPayload / packRuntime | checker、repair、orchestrator | 是 | 部分 | P1 | RNC contract snapshot |
| `context_brief` | `buildTrContextBrief()` | router、checker、repair、finisher | 是 | 部分 | P0 | AC-v2 context + compatibility snapshot |
| `pack_authoring_prompt` | `buildPackAuthoringPrompt()` | router、repair、finisher | 是，主要旧链 | 部分 | P0 | TR-v2 prompt contract / RNC prompt material projection |
| `compiledGenerationTaskPlan` 暴露 | requestCompiler bridge / requestContext | checker、repair、finisher、router | 是 | 摘要已有，payload 未全替代 | P0 | PMA-v2 payload projection + contract snapshot |
| `compiledPackContractBundle` 暴露 | requestContext / requestCompiler | orchestrator、RNC 旧编译器 | 是 | RNC-v2 部分替代 | P0 | RNC input envelope；最终 compatibility snapshot only |
| `compiledNodeExecutionProfileBundle` 暴露 | compiledPackContractBundle | RNC 旧 card builder、diagnostics | 是，旧 RNC | 部分 | P1 | RNC-v2 execution profile projection |
| node card 装载 | `buildRuntimeNodeCards()` | snapshot、contextBrief、orchestrator | 是 | RNC-v2 有替代方向 | P0 | RNC / runtime execution bundle |
| `contractRuntimeSnapshot` | handoff builder 聚合 | checker、repair、finisher、orchestrator | 是 | 尚无独立 builder | P0 | 新 contract snapshot builder |
| `runtimeExecutionPlan` | handoff builder 内部计算 | orchestrator、router、repair payload | 是 | TR-v2 session/bundle 部分替代 | P0 | TR-v2 nodeRuntimePolicy / executionPolicy |
| main chain summary diagnostics | handoff builder 聚合 | diagnostics / Tracewatch | 否，诊断关键 | 是 | P1 | TR-v2 runtime diagnostics / RNC bundle summary |
| legacy hint diagnostics | handoff builder | router / diagnostics | 否 | 是 | P2 | compatibility snapshot only |
| point-specific drafting guidance | handoff builder | pack_authoring_prompt / router | 否，且有污染风险 | 可由 Pack contract 替代 | P0 | direct removal 或 Pack 离线合同 |
| `mapPackCompressionMode` | handoff builder | expression_preferences | 否 | Pack runtime policy | P1 | Pack policy / nodeRuntimePolicy |
| dynamic checked facts 压缩 | timeFacts / dynamicFactPack | handoff consumers | 是，旧链 | fact admission snapshot 部分替代 | P1 | PMA-v2 fact projection + AC-v2 admittedFacts |

## 4. “关键路径命门”裁决

### 4.1 必须保留到下一阶段

这些职责现在去掉会直接影响正式运行：

- handoff 主对象组装。
- `locked_core` 输出。
- `contractRuntimeSnapshot` 中的 `draftCheckCard / repairCard / finisherCard`。
- `compiledGenerationTaskPlan` 兼容暴露。
- `compiledPackContractBundle` 兼容暴露。
- `runtimeExecutionPlan` 的 first draft / repair stage 预算。
- `pack_authoring_prompt` 对旧 heavy repair / first draft / finisher 的材料供应。

保留条件：

- 只能作为迁移期关键路径。
- 不允许继续新增业务规则或 School 特判。
- 每个读取点必须逐步迁到 RNC / TR-v2 / contract snapshot。

### 4.2 已可迁移

这些职责已有等价承接点，可以开始拆出：

- node card 装载：迁给 RNC / runtime execution bundle。
- main chain summary diagnostics：迁给 RNC bundle summary 与 TR-v2 runtime diagnostics。
- activePackRuntimeContext 注入：迁给 RNC / TR-v2 入参，不再通过 handoff 间接读。
- first draft prompt contract：迁给 TR-v2 `buildFirstDraftPromptContract`、`buildExecutableFirstDraftPromptPayload`、model-facing message contract。
- selection / audience / fact / policy summary：迁给 PMA-v2 / AC-v2 中性字段。

### 4.3 只剩兼容显示意义

这些职责可以降为 diagnostics 或 compatibility snapshot：

- `legacyPackKindHintDiagnostics`
- `nodeCardLoadSummary`
- `mainChainSummaryDiagnostics`
- `legacyArtifactDependencyDiagnostics`
- `compiledGenerationTaskPlanCompatibilitySource`
- `compiledPackContractBundle` 在对外诊断中的存在性标识

### 4.4 应尽快退场

继续保留会放大旧链影响：

- `buildPointSpecificDraftingGuidance()` 中按具体 School pointId / theme 生成提示。
- `mapPackCompressionMode()` 中按 `dismissal_1m / weekly_5m` 给压缩模式。
- `deriveRuntimeExecutionTier()` 中按 `dismissal_1m / weekly_5m / holiday_30m` 推导执行层级。
- `buildFirstDraftNodeExecutionPlan()` / `buildRepairNodeExecutionPlan()` 中写死 timeout / maxTokens / repair patch 策略。
- `pack_authoring_prompt` 作为 model-facing 材料主来源。

## 5. 重点对象审计

### 5.1 `compiledGenerationTaskPlan`

当前位置：

- `resolveCompiledGenerationTaskPlanForHandoff()` 先读 existing plan，再调用 requestCompiler bridge 比较 `admittedFactBridgeSummary`。
- `buildLlmHandoff()` 把它写入：
  - `context_brief.compiledGenerationTaskPlan`
  - `expression_preferences.runtimeExecutionPlan.compiledGenerationTaskPlan`
  - `expression_preferences.contractRuntimeSnapshot.compiledGenerationTaskPlan`

当前消费者：

- `draft-checker` 的 obligation / issue / theme / fact dependency 判断。
- `repair-instruction-builder` 的 required point、shared repair、theme boundary、repair material。
- `production-finisher` 的 current generation plan 与 finisher policy。
- `llm-node-router` 的 first draft prompt payload 与 diagnostics。

裁决：

这是最难退的职责之一。PMA-v2 已有 summaries 和 skeleton，但 draft-check / repair / finisher 仍需要 payload 级合同。下一阶段必须补齐 payload projection，而不是继续让 handoff builder 携带完整 legacy plan。

### 5.2 `compiledNodeExecutionProfileBundle`

当前位置：

- 从 `compiledPackContractBundle` 读取。
- 用于 node card builder、legacy hint diagnostics、drafting checklist。

当前消费者：

- RNC 旧 card builder。
- handoff diagnostics。
- legacy business hint 判断。

裁决：

可迁给 RNC-v2 execution profile projection。它比 `compiledGenerationTaskPlan` 更容易退，但前提是 runtimeExecutionBundle 的 card builder 不再依赖 legacy bundle。

### 5.3 `contractRuntimeSnapshot`

当前内容：

- `draftCheckContract`
- `firstDraftCard / draftCheckCard / repairCard / finisherCard`
- `nodeCardLoadSummary`
- `mainChainSummaryDiagnostics`
- `legacyArtifactDependencyDiagnostics`
- `activePackRuntimeContext`
- `packRuntimePolicy`
- `compiledGenerationTaskPlan`
- `compiledPackContractBundle`
- `compiledNodeExecutionProfileBundle`
- production policies

当前消费者：

- `draft-checker`
- `repair-instruction-builder`
- `production-finisher`
- `orchestrator`
- `llm-node-router`

裁决：

这是当前最重要的“过渡容器”。它不应继续由 `llm-handoff-builder` 私有聚合，应该拆成独立 `contractRuntimeSnapshot` builder，由 RNC / AC / TR-v2 输入统一生成。短期可保留同名字段，长期必须从 handoff 私有结构中剥离。

### 5.4 `taskBrief`

当前状态：

- `llm-handoff-builder` 不直接命名 `taskBrief`，但通过 `context_brief`、`pack_authoring_prompt`、`compiledGenerationTaskPlan` 间接提供旧 task brief 原料。
- `llm-node-router` 构建 `compiled_generation_task` 与 `contract_task`，并在 `buildFirstDraftTaskBriefUserPrompt()` 中把任务书发给模型。

裁决：

taskBrief 的正式归属应是 TR-v2 prompt contract / executable payload，不应继续由 handoff 的 `context_brief + pack_authoring_prompt` 间接拼接。第一阶段先让 first draft 完全读 TR-v2 payload；repair / finisher 后续跟进。

### 5.5 `pack_authoring_prompt`

当前位置：

- `buildPackAuthoringPrompt()` 由 handoff builder 构造。
- first draft payload 中直接传给 router。
- repair 中 heavy repair 才传入。
- production finisher 可读 `businessPromptAsset`。

裁决：

这是 P0 退场对象。它把旧 Pack 业务提示资产继续作为运行期材料主来源，会延缓 prompt contract 化。可短期保留给 heavy repair 和 finisher，但 first draft 应优先从 TR-v2 prompt contract 退出对它的依赖。

### 5.6 `compiled_generation_task`

当前状态：

- 由 `llm-node-router` 从 firstDraftCard 或 compiledGenerationTaskPlan 构造。
- model-facing payload 还会读 `compiled_generation_task` 的 action points、weather fact、speechSkeleton、gradeOralStylePlan 等。

裁决：

它是旧 prompt payload 的核心字段，不能直接删除。下一阶段应由 TR-v2 的 `generationObligations + outputContract + factMaterialPlan + audienceExecutionGuidance` 替代；旧 `compiled_generation_task` 退为 compatibility prompt proxy。

### 5.7 `contract_task`

当前状态：

- `llm-node-router` 已把 node-card-primary 路径部分中性化为 `contract_task`。
- `contract_task` 是比 `compiled_generation_task` 更接近目标形态的过渡字段。

裁决：

`contract_task` 可以作为短期过渡命名，但终局仍应归入 TR-v2 executable payload，不应由旧 router 继续生成。

### 5.8 prompt input shape 选择

当前状态：

- `llm-handoff-builder` 提供旧 prompt 原料。
- `llm-node-router` 决定 firstDraftCard、compiledGenerationTaskPlan、pack_authoring_prompt、context_brief 谁进入 prompt。
- TR-v2 已有 prompt contract、executable payload、model-facing message contract。

裁决：

prompt shape 选择应迁给 TR-v2。`llm-handoff-builder` 只可在迁移期提供 compatibility view，不应再决定 prompt 原料优先级。

### 5.9 card payload 与 legacy payload 拼接

当前状态：

- `llm-handoff-builder` 调用 `buildRuntimeNodeCards()` 后，把 cards 写入 context 与 snapshot。
- `llm-node-router` 再从 cards 和 legacy fields 拼 prompt payload。

裁决：

这层拼接应迁给 RNC / TR-v2：RNC 负责 card，TR-v2 负责 prompt contract。旧 handoff 不应继续做 card + legacy 的混合容器。

### 5.10 runtime diagnostics 聚合

当前状态：

- `buildMainChainSummaryDiagnostics()` 和 `legacyArtifactDependencyDiagnostics` 在 handoff builder 内部聚合。

裁决：

诊断本身有价值，但位置不对。应迁给 RNC bundle summary / TR-v2 runtime diagnostics。`llm-handoff-builder` 可短期转载，不应继续作为诊断 owner。

## 6. 必须回答的问题

### 6.1 `llm-handoff-builder` 现在还是不是关键路径必经点？

答案：部分是。

原因：

- 正式 `orchestrator` 仍调用 `buildLlmHandoff()` 生成 sessionStore 中的 handoff。
- 旧 TR 的 checker、repair、finisher、router 仍读取它生成的 `context_brief`、`expression_preferences`、`contractRuntimeSnapshot`、`runtimeExecutionPlan`、`pack_authoring_prompt`。
- TR-v2 已具备 first draft 的 prompt contract 与 executable payload，但还没有正式替代旧 handoff 在全链中的共享上下文作用。

### 6.2 它最难退的职责是什么？

最难退的是：

> `contractRuntimeSnapshot + compiledGenerationTaskPlan 兼容暴露 + runtimeExecutionPlan` 这组三合一职责。

原因：

- `contractRuntimeSnapshot` 是旧 checker / repair / finisher / orchestrator 的共同读取入口。
- `compiledGenerationTaskPlan` 仍提供 payload 级动作点、事实准入、输出合同、repair 边界和 shared repair 材料。
- `runtimeExecutionPlan` 仍影响 first draft / repair 的执行阶段、timeout、maxTokens 与 repair budget。

只迁 summaries 不足以替代这组职责，必须补 payload 级 projection 和独立 snapshot builder。

### 6.3 现在最适合先退出哪一批职责？

建议顺序：

1. 退出 first draft 对 `pack_authoring_prompt / context_brief` 的主依赖，改由 TR-v2 prompt contract 与 model-facing message contract 承接。
2. 把 node card 装载与 `nodeCardLoadSummary` 从 handoff builder 迁给 RNC / runtime execution bundle。
3. 把 main chain summary diagnostics 与 legacy dependency diagnostics 迁给 TR-v2 runtime diagnostics。
4. 把 `runtimeExecutionPlan` 的 timeout / maxTokens / repair stage 改为 nodeRuntimePolicy / executionPolicy 消费。
5. 最后迁 `compiledGenerationTaskPlan` 的 payload 级消费者，尤其是 draft-checker / repair / finisher。

### 6.4 下一阶段应该怎么做？

裁决：开始拆掉它的部分职责，不应继续只做兼容观测，也不应直接替换整个模块。

推荐策略：

- 第一阶段：保持 `buildLlmHandoff()` 输出形状不变，但把 first draft prompt 输入改由 TR-v2 正式 payload 承接。
- 第二阶段：把 node cards、contractRuntimeSnapshot、mainChain diagnostics 拆到 RNC / snapshot builder。
- 第三阶段：把 repair / finisher 消费从 handoff legacy fields 改到 repairCard / finisherCard / policy projection。
- 第四阶段：`llm-handoff-builder` 降级为 compatibility snapshot only。
- 第五阶段：当 orchestrator 不再需要它生成正式执行输入时，移出关键路径。

## 7. 退场阻塞项

| 阻塞项 | 为什么阻塞 | 解除条件 |
|---|---|---|
| draft-checker 仍读 `compiledGenerationTaskPlan` | checker 需要 payload 级 obligation / fact dependency / scene scope | validation obligation payload 与 fact dependency projection 完整 |
| repair 仍读 `themeScopedSharedRepairContracts` 与 repairStrategies | repair 材料和边界仍分散在 legacy plan 与 pack_authoring_prompt | repairCard / repairPolicy 覆盖 shared repair 与 material policy |
| finisher 仍读 `productionFinisherPolicy` 与旧 plan | finisher delivery / blank protection / readiness 仍从 snapshot / plan 读 | finisherCard / failurePolicy / deliveryDecision 完整 |
| router 仍构造 `compiled_generation_task` | model-facing prompt 仍有旧任务书路径 | TR-v2 executable payload 与 model message 正式接入 |
| `runtimeExecutionPlan` 仍由 handoff builder 计算 | timeout / tokens / repair stage 仍在旧模块中 | nodeRuntimePolicy / executionPolicy 由 Pack policy 编译并由 TR-v2 消费 |
| `contractRuntimeSnapshot` 没有独立 owner | 多个旧节点通过它拿 card、policy、legacy artifact | 新建独立 snapshot builder，并由 RNC / TR-v2 生成 |

## 8. 给 Ampere 的实施拆分建议

### 8.1 146A：first draft 输入从 handoff 原料迁到 TR-v2

目标：

- first draft 正式 payload 主读 TR-v2 prompt contract。
- `context_brief / pack_authoring_prompt / compiled_generation_task` 退为 diagnostics 或 legacy proxy。

涉及：

- `modules/tr-v2/build-first-draft-prompt-contract.js`
- `modules/tr-v2/build-first-draft-prompt-payload.js`
- `modules/tr-v2/build-first-draft-model-message-contract.js`
- `modules/tr/llm-node-router.js`

### 8.2 146B：contractRuntimeSnapshot 独立化

目标：

- 新增独立 snapshot builder。
- 由 RNC bundle / active context / cards / policy projections 生成 snapshot。
- `llm-handoff-builder` 只转载 snapshot，不再私有聚合。

涉及：

- `modules/runtime-node-card-compiler`
- `modules/tr-v2/runtime-diagnostics.js`
- 新 snapshot builder 模块

### 8.3 146C：runtimeExecutionPlan 策略化

目标：

- `deriveRuntimeExecutionTier()`、`buildFirstDraftNodeExecutionPlan()`、`buildRepairNodeExecutionPlan()` 退出 handoff builder。
- timeout / maxTokens / repair stage 来自 nodeRuntimePolicy / executionPolicy。

涉及：

- PMA-v2 runtime policy summary / projection
- RNC execution bundle
- TR-v2 runtime session

### 8.4 146D：repair / finisher 消费迁移

目标：

- repair 不再读 `pack_authoring_prompt.repairStrategies` 和 legacy `compiledGenerationTaskPlan` 作为主材料。
- finisher 不再读 handoff legacy plan 作为主策略来源。

涉及：

- `modules/tr/repair-instruction-builder.js`
- `modules/tr/production-finisher.js`
- repairCard / finisherCard / failurePolicy / deliveryDecision

### 8.5 146E：handoff builder 降级

目标：

- `llm-handoff-builder` 只生成 compatibility snapshot。
- 正式执行输入由 PMA-v2 / AC-v2 / RNC / TR-v2 提供。
- 最终 orchestrator 不再依赖 `buildLlmHandoff()` 生成正式节点输入。

## 9. 给 Tracewatch 的复验清单

1. first draft 输入来源专项：
   - 检查模型可见 payload 是否仍主读 `context_brief / pack_authoring_prompt / compiled_generation_task`。
   - 检查 TR-v2 prompt contract 是否成为主来源。
2. contractRuntimeSnapshot 专项：
   - 检查 snapshot 是否由独立 builder 或 RNC / TR-v2 生成。
   - 检查 handoff builder 是否只转载，不私有拼装。
3. runtimeExecutionPlan 专项：
   - 检查 timeout / maxTokens / repair stage 是否来自 policy，而非 handoff 内写死。
4. repair / finisher 专项：
   - 检查 repair 是否主读 repairCard / repairPolicy。
   - 检查 finisher 是否主读 finisherCard / deliveryDecision / failurePolicy。
5. legacy view 专项：
   - 检查 `compiledGenerationTaskPlan`、`compiledPackContractBundle` 是否只以 compatibility snapshot 暴露。

## 10. 非目标

- 不讨论 School 文案质量。
- 不继续给 `llm-handoff-builder` 增加新策略。
- 不把 legacy handoff 改造成新主链正式模块。
- 不直接删除旧字段。
- 不把兼容读取全部判为错误；本轮只裁定退场顺序与归属。

## 11. 最终口径

`llm-handoff-builder` 当前仍“部分是”关键路径必经点。它最难退的不是文件体积，而是它同时承担了旧 TR 共享上下文、contractRuntimeSnapshot、compiledGenerationTaskPlan 兼容暴露、runtimeExecutionPlan 和 pack_authoring_prompt 材料供应。

下一阶段不应继续在它上面做兼容观测，也不应直接替换整个模块。正确路线是开始拆掉它的部分职责：先迁 first draft prompt 输入，再迁 snapshot 与 node card 装载，再迁 runtimeExecutionPlan，最后迁 repair / finisher 的 legacy plan 消费。完成这些之后，`llm-handoff-builder` 才能从正式关键路径退为 compatibility snapshot only。
