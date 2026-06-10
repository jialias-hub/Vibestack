# TADOS Runtime PackPolicy 化架构审计 v1

- 任务编号：`task_093`
- 角色：`Verdo`
- 时间：`2026-04-27`
- 任务线：平台主线治理 + School API 后续交付边界
- 任务性质：架构审计与合同裁决，不做运行时代码实现
- 审计范围：`modules/pma/*`、`modules/runtime-node-card-compiler/*`、`modules/tr/*`、`packs/school-safety/*`

## 1. 一句总裁决

当前 `TAD OS runtime` 还没有达到真正通用 Pack 执行器标准。

它已经开始把 School 主题语义迁回 Pack，但仍在主链中保留了较多 School 运行策略和节奏判断，例如：

- `dismissal_1m` 才能进入 `node_card_primary`
- `light_repair` 固定 `4500ms / 420 tokens`
- retry timeout / maxTokens 按 `dismissal_1m / weekly_5m / holiday_30m` 写死
- `repair` 默认按主链判断 heavy / light / restricted partial
- `draft-checker` 仍内置 School required point、开头、结尾、学段风格、家长责任等判断
- `production-finisher` 仍内置 School 受众短语、标题兜底、1 分钟动作点数量和旧模板补法

正式裁决是：

> Pack 不只声明业务语义，也必须声明运行策略。PMA / RNC / TR / Checker / Repair / Finisher 可以保留执行器，但不能拥有运行策略规则。目标状态是：Pack 提供 `PackRuntimePolicy v1`，RNC 投影节点卡，TR 只按节点卡执行。

## 2. 本轮不做什么

- 不修 School 文案
- 不补 School 词表
- 不改 `TR/router` 逻辑
- 不新增 prompt 提示
- 不把 `dismissal_1m`、`restricted_partial_repair`、低延迟策略继续写成主链默认行为
- 不把“语义中性”误判成“运行策略中性”

## 3. 四问归因

| 问题 | 裁决 |
| --- | --- |
| 主链机制问题还是 Pack 内容问题 | 两者边界问题：主链需要通用策略执行能力，Pack 需要声明运行策略 |
| 属于哪一层 | Pack 定义 policy；PMA / RNC / TR / Checker / Repair / Finisher 只消费 policy |
| 是否违反 pack-neutral | 只要主链仍按 School 节奏决定模型预算、repair 模式、checker 严格度或 finisher 补法，就违反 pack-neutral |
| 是否能防止他线复现 | 能；新 Pack 接入时不再因为主链默认 1 分钟短稿、强 checker、mini repair 而被 School 节奏限制 |

## 4. 三类对象边界

### 4.1 通用执行能力，可以留在主链

是什么：

- Pack 加载
- Pack 合同结构校验
- `runtimeExecutionBundle` 加载
- 节点卡编译框架
- provider 调用
- checker 节点执行
- repair 节点执行
- finisher 节点执行
- routeMeta / diagnostics / trace 记录
- 显式失败和受限返回的通用状态传递

不是什么：

- 不决定主题
- 不决定业务动作点
- 不决定模型预算
- 不决定 repair 模式
- 不决定 checker 严格度
- 不决定 finisher 能否补内容

谁负责产生：

- 主链基础设施产生执行事件、执行结果和诊断

谁负责消费：

- 调用方、Tracewatch、dashboard、审计链

谁不能写：

- Pack 不能要求主链在合同缺失时猜默认策略
- TR 不能在执行器里新增 Pack 私有规则

### 4.2 Pack policy，必须由 Pack 决定

是什么：

- 推荐策略
- 主题锁定策略
- fallback 是否允许
- node card 编译准入
- prompt 体量与可见材料策略
- 模型、timeout、thinking、maxTokens
- repair 是否进入 LLM
- repair 最大轮次
- heavy / light / restricted partial 的路由
- 保稿、重试、降级、中止策略
- checker 严格度
- blocking issue / warn issue
- finisher 是否可补内容
- 内容长度预算
- 风格边界

不是什么：

- 不是运行期 prompt 文案
- 不是主链默认配置
- 不是测试脚本注入

谁负责产生：

- Pack profile / Pack compiler
- 后续可由 DKB / PDE 产出候选，再由 Pack 编译成 active policy

谁负责消费：

- PMA：`recommendationPolicy`
- RNC：`nodeCardCompilePolicy`、`promptAssemblyPolicy`
- TR：`nodeRuntimePolicy`、`executionPolicy`
- Checker：`validationPolicy`
- Repair：`repairPolicy`
- Finisher：`finisherPolicy`

谁不能写：

- `modules/pma/*` 不写 School 推荐偏置
- `modules/runtime-node-card-compiler/*` 不写 School packKind 准入
- `modules/tr/*` 不写 School checker / repair / finisher 规则

### 4.3 legacy 兼容路径，可以暂留但必须显式诊断

是什么：

- 历史 School 旧链兼容
- `weekly_5m / holiday_30m` 尚未进入新节点卡前的兼容运行
- 旧 `positiveExamples / fallbackInstructions / filtered_for_execution` 只读兼容

不是什么：

- 不能静默进入 `node_card_primary`
- 不能影响新 Pack policy 路径
- 不能作为新业务默认策略

必须诊断：

- `legacyCompatibilityPath=true`
- `usedLegacyFallback=true`
- `policySource=legacy_compatibility`
- `policyMissing=false | true`
- `blockedByPolicyMissing=true | false`
- `legacyReasonCode`

## 5. 主链策略污染清单

| 模块 | 文件 | 策略类型 | 当前写死内容 | 是否 School 节奏 | 应归属 policy | 迁移优先级 | 建议处理方式 | 风险 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PMA | `modules/pma/recommendation-engine.js` | recommendation | `buildGeneralSceneSignals` 内直接写 `放学/每周/假前/交通/食品/防溺水/家长群` 等关键词到 theme / packKind hint | 是 | `recommendationPolicy.signalExtractors` | P0 | 改为 active Pack 提供 signal extractor 或规则表；PMA 只执行中性打分 | 新 Pack 会被 School 关键词体系误导 |
| PMA | `modules/pma/recommendation-kernel.js` | recommendation | `warning_status -> extreme_weather_general_safety`、`holiday_window -> holiday_travel_safety / holiday_30m` 等 fallback 在主链中硬编码 | 是 | `recommendationPolicy.fallbackMatrix` | P0 | fallback 必须来自 Pack policy；主链只能读取候选和失败策略 | 显式主题仍可能被默认事实改写 |
| PMA | `modules/pma/llm-expression-planner.js` | expression planning | 直接按 `schoolStage` / `gradeBand` 推导表达策略 | 是 | `recommendationPolicy.expressionPlanning` 或 Pack expression policy | P1 | PMA 只输出中性受众标签；学段表达由 Pack 编译 | 其他 Pack 会被 School 学段模型限制 |
| RNC | `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js` | node card admission | 只有 `packKind === dismissal_1m && allCardsReady` 才是 `node_card_primary` | 是 | `nodeCardCompilePolicy.profileAdmission` | P0 | 改为 Pack 声明哪些 packKind / audience / theme 可走节点卡 | `node_card_primary` 变成 School 1 分钟专属 |
| RNC | `build-first-draft-card.js` / `build-draft-check-card.js` / `build-repair-card.js` / `build-finisher-card.js` | node card projection | 非 `dismissal_1m` 直接 `unsupported_pack_kind` | 是 | `nodeCardCompilePolicy.supportMatrix` | P0 | 支持矩阵由 Pack policy 提供；RNC 只按矩阵投影 | weekly / holiday / 新 Pack 无法进入标准新链 |
| RNC | `build-repair-card.js` | repair policy | 默认 `repairBudgetClass=standard_repair`，缺主题 repair 合同按固定 `restricted_partial_repair_contract_missing` | 部分是 | `repairPolicy.materialGate` / `failurePolicy` | P1 | 失败码可标准化，但触发条件和行为由 Pack policy 编译 | 不同业务无法表达不同 repair 失败行为 |
| TR | `modules/tr/orchestrator.js` | repair rounds | `deliveryMode=full_validation` 时最多 3 轮，否则 1 轮，provider failure limit 由 env 决定 | 运行策略污染 | `nodeRuntimePolicy.repairRounds` / `failurePolicy.providerFailureLimit` | P0 | TR 默认只读 policy；env 只能作为调试覆盖并进入诊断 | 法务/医疗/报告类 Pack 可能需要不同轮次 |
| TR | `modules/tr/orchestrator.js` | repair budget | `light_repair` 固定 `4500ms / 420 tokens`；heavy 无卡时自动 `repair_patch` | 是 | `repairPolicy.routeBudget` | P0 | 每个 route 的 timeout / token / stage 必须来自 Pack policy | 主链被 School 低延迟修补节奏限制 |
| TR | `modules/tr/orchestrator.js` | local patch | `tryApplyWeeklyStructuredLocalPatch` 内置 `weekly_5m` 结构补句 | 是 | `repairPolicy.localPatchPolicy` | P0 | 迁到 School Pack policy；主链只保留 generic local patch executor | 主链仍能直接生成 School 内容 |
| TR | `modules/tr/orchestrator.js` | preserve draft | provider failure、empty output、contract missing 时主链自行决定保留当前稿 | 部分是 | `failurePolicy.preserveDraftPolicy` | P1 | 保稿动作可通用，触发条件和最终状态由 Pack policy 声明 | 其他 Pack 可能不允许保留未修复草稿 |
| TR | `modules/tr/llm-node-router.js` | retry budget | retry timeout / maxTokens 按 `dismissal_1m / weekly_5m / holiday_30m` 和 executionTier 硬编码 | 是 | `nodeRuntimePolicy.retryPolicy` | P0 | retry 档位和 compact prompt 阈值由 Pack policy 编译 | 新 Pack 会继承 School 的短稿预算 |
| TR | `modules/tr/llm-node-router.js` | fast path | first draft fast path 使用固定压缩预算和 `responseFormat=text` | 运行策略污染 | `nodeRuntimePolicy.fastPathPolicy` | P1 | fast path 是否启用、何时启用、输出格式由 Pack policy 决定 | 长文或高风险业务可能被压成短稿 |
| TR | `modules/tr/llm-node-router.js` | prompt assembly | `buildSharedBusinessContractLines` 仍有防欺凌、交通、holiday_30m、grade_2 / grade_7 等 School 指令 | 是 | `promptAssemblyPolicy.businessHints` | P0 | 主链删除业务 hint 生成；RNC 从 Pack policy 投影卡片字段 | TR 仍是规则 owner |
| TR | `modules/tr/llm-node-router.js` | repair prompt | `restricted_partial_llm_repair` 文本规则由 router 拼入 prompt | 部分是 | `repairPolicy.promptContractProjection` | P1 | router 只序列化 repairCard，不解释受限修补业务含义 | repair 行为仍被主链话术定义 |
| Checker | `modules/tr/draft-checker.js` | validation | `buildPackStructureSignals` 按 `dismissal_1m / weekly_5m / holiday_30m` 内置结构信号 | 是 | `validationPolicy.structureRules` | P0 | Pack 编译结构规则；checker 执行 evidence contract | checker 对新 Pack 默认不公平 |
| Checker | `modules/tr/draft-checker.js` | required point | `isSpecialPointCovered` 内置大量 School pointId 与关键词组 | 是 | `validationPolicy.obligationEvidenceContract` | P0 | 保留通用 evidence slot 执行器，移除业务 point 特判 | 主链继续理解 School required point |
| Checker | `modules/tr/draft-checker.js` | style | 语气词密度、幼态化、教师专业边界仅绑定 `dismissal_1m + student_oral` | 是 | `validationPolicy.styleBoundaryRules` | P1 | 检查算法可留，启用条件与阈值来自 Pack policy | 风格治理无法服务其他 Pack |
| Checker | `modules/tr/content-quality-checker.js` | quality | 读取 active quality profile 是正确方向，但仍有兼容 gradeBand 映射和通用 issue 混杂 | 轻度 | `validationPolicy.qualityRules` | P2 | 继续改为只读 active Pack quality profile | 误判风险低于 draft-checker |
| Finisher | `modules/tr/production-finisher.js` | finisher content | 内置家长短语、学生称呼兜底、交通模板抑制、`安全提醒` 标题兜底、最大 3 个动作点 | 是 | `finisherPolicy.patchPolicy` / `failurePolicy` | P0 | finisher 只执行 card；不得自带 School 词和数量策略 | finisher 可再次把内容补回 School 模式 |
| Pack | `packs/school-safety/request-compiler.js` | Pack policy source | 已编译 `compiledNodeExecutionProfileBundle`、repairProfile、finisherProfile，但不是统一 `PackRuntimePolicy` | 否，属于 Pack | `PackRuntimePolicy` | P1 | 将现有分散策略归一为正式 schema | 下游仍靠字段名猜策略 |
| Pack | `packs/school-safety/profiles/school-safety-llm-routing-profile-v1.json` | model slots | 已在 Pack 中声明 model / timeout / maxTokens / thinking，是正确方向 | 否 | `nodeRuntimePolicy.modelSlots` | 可保留 | 保留为 Pack policy 输入，并补 `contractVersion / admissionState` | 若 TR 继续改写预算，Pack 声明仍会失效 |

## 6. PackRuntimePolicy v1 schema 草案

正式对象名：

```text
PackRuntimePolicy v1
```

是什么：

- Pack 对运行期推荐、节点卡、prompt 组装、模型执行、检查、修补、收尾、失败和诊断的统一策略声明

不是什么：

- 不是 prompt 文案
- 不是 Pack 原始业务资产
- 不是 TR 默认行为
- 不是测试脚本覆盖

谁负责产生：

- Pack profile / Pack compiler
- 后续可由 DKB / PDE 先生成候选策略，再由 Pack 编译为 active policy

谁负责消费：

- PMA、RNC、TR、Checker、Repair、Finisher

谁不能写：

- `modules/pma/*`、`modules/runtime-node-card-compiler/*`、`modules/tr/*` 不能生成 Pack 私有策略，只能读取、校验、执行

### 6.1 顶层字段

```json
{
  "schemaVersion": "pack_runtime_policy_v1",
  "packId": "string",
  "contractVersion": "string",
  "contractSource": "pack_profile | pack_compiler | dkb_pde_compiled",
  "admissionState": "active | restricted | legacy_compatibility | unavailable",
  "supersedes": [],
  "isFallback": false,
  "recommendationPolicy": {},
  "nodeCardCompilePolicy": {},
  "promptAssemblyPolicy": {},
  "nodeRuntimePolicy": {},
  "repairPolicy": {},
  "validationPolicy": {},
  "finisherPolicy": {},
  "failurePolicy": {},
  "diagnosticPolicy": {}
}
```

通用要求：

- `isFallback` 必须为 `false` 才允许进入正式生成链
- `admissionState=legacy_compatibility` 只能进入兼容路径，必须带诊断
- 主链只能消费 `active` 或已编译的 `restricted` policy
- 缺 policy 时不得默认使用第一份可用 policy

### 6.2 `recommendationPolicy`

职责：

- 声明 PMA 如何从输入信号得到 Pack / theme / packKind / audience 候选
- 声明显式主题是否硬锁
- 声明 fallback 是否允许，以及 fallback 的条件

字段建议：

```json
{
  "signalExtractors": [],
  "explicitIntentPolicy": {
    "themeLockMode": "hard_lock | conditional_override | advisory",
    "overrideAllowedWhen": []
  },
  "themeFallbackMatrix": [],
  "packKindFallbackMatrix": [],
  "aliasPolicy": {
    "source": "pack",
    "legacyAliasesAllowed": true,
    "externalExposureAllowed": false
  },
  "clarificationPolicy": {},
  "defaultBehaviorWhenNoCandidate": "needs_clarification | explicit_failure | no_recommendation"
}
```

不应该包含：

- 业务正文句
- prompt 示例
- 主链写死的 School 关键词

### 6.3 `nodeCardCompilePolicy`

职责：

- 声明哪些请求组合允许进入 `node_card_primary`
- 声明每类节点卡的必需字段和缺失策略

字段建议：

```json
{
  "profileAdmission": [
    {
      "packKind": "string",
      "audienceMode": "string",
      "themeScope": "all | listed",
      "themeIds": [],
      "profileMode": "node_card_primary",
      "requiredCards": ["firstDraftCard", "draftCheckCard", "repairCard", "finisherCard"],
      "onCardMissing": "restricted_return | explicit_failure | legacy_compatibility"
    }
  ],
  "cardProjectionRules": {
    "forbidRawPositiveExamples": true,
    "forbidFallbackInstructions": true,
    "forbidRawPromptLines": true,
    "projectCompiledContractsOnly": true
  }
}
```

不应该包含：

- RNC 自己发明的主题动作
- RNC 自己判断 `dismissal_1m` 是否特殊

### 6.4 `promptAssemblyPolicy`

职责：

- 声明节点 prompt 可见哪些材料、最大体量、是否启用轻量任务书
- 声明 reference only 和 allowed materials 的边界

字段建议：

```json
{
  "nodePromptModes": {
    "tr.first_draft": "node_card_task_brief | structured_task_plan | full_contract",
    "tr.repair": "repair_card_task_brief | restricted_patch_card"
  },
  "allowedMaterialSources": [],
  "referenceOnlySources": [],
  "forbiddenMaterialSources": ["raw_positive_examples", "fallback_instructions", "raw_prompt_lines"],
  "payloadBudget": {
    "maxPromptPayloadChars": 0,
    "maxUserPromptChars": 0,
    "onBudgetExceeded": "compact_by_policy | restricted_return | explicit_failure"
  }
}
```

不应该包含：

- TR 现场写的业务提示
- “最接近默认场景”的补文指令

### 6.5 `nodeRuntimePolicy`

职责：

- 声明模型槽、timeout、maxTokens、thinking、retry、fast path、provider failure limit

字段建议：

```json
{
  "modelSlots": {
    "tr.first_draft": {
      "modelRoutingRole": "string",
      "provider": "string",
      "model": "string",
      "thinking": {},
      "timeoutMs": 0,
      "maxTokens": 0,
      "temperature": 0
    }
  },
  "retryPolicy": {
    "enabled": true,
    "maxRetries": 0,
    "retryBudgetByNode": {},
    "compactPromptOnTimeout": true
  },
  "fastPathPolicy": {
    "enabled": false,
    "trigger": "none | timeout | primary",
    "responseFormat": "json | text"
  },
  "executionTierPolicy": {
    "tierSource": "pack_policy",
    "tiers": []
  }
}
```

不应该包含：

- 主链按 `dismissal_1m / weekly_5m / holiday_30m` 计算预算
- 长短稿业务假设

### 6.6 `repairPolicy`

职责：

- 声明 repair 是否进入 LLM、可修 issue、repair route、轮次、patch 范围、材料门槛和保稿规则

字段建议：

```json
{
  "repairEnabled": true,
  "routeMatrix": {
    "issueType": {
      "route": "warn_only | light_repair | restricted_partial_repair | heavy_repair | explicit_failure",
      "blocking": false,
      "heavyRepairAllowed": false
    }
  },
  "roundPolicy": {
    "maxRepairRounds": 0,
    "providerFailureLimit": 0
  },
  "materialGate": {
    "requiresRepairCard": true,
    "requiresThemeScopedContract": true,
    "requiresAllowedPointIds": true,
    "requiresCoreActionSemanticLocks": true,
    "onMissingWithUsableDraft": "preserve_draft_restricted_return",
    "onMissingWithoutUsableDraft": "explicit_failure"
  },
  "patchScope": {
    "forbidWholeRewrite": true,
    "allowedPatchOperations": [],
    "forbiddenPatchOperations": []
  },
  "llmInvocationPolicy": {
    "invokeProviderWhen": "policy_ready_only",
    "skipProviderWhen": []
  }
}
```

不应该包含：

- TR 写死的 School 家长词、交通词、食品词
- 默认 heavy repair
- 默认 restricted partial

### 6.7 `validationPolicy`

职责：

- 声明 checker 要执行哪些中性检测器，以及每个检测器读取哪些 Pack 编译合同
- 声明 issue 严重级别、阻断级别、误伤保护边界

字段建议：

```json
{
  "checkerProfile": "strict | standard | advisory | custom",
  "enabledDetectors": [],
  "obligationEvidenceContract": {},
  "formatRequirementContract": {},
  "styleBoundaryRules": {},
  "issueSeverityMatrix": {},
  "blockingIssueTypes": [],
  "warnOnlyIssueTypes": [],
  "semanticAssistPolicy": {
    "enabled": false,
    "allowedForIssueTypes": [],
    "mustUsePackEvidenceSlots": true
  }
}
```

不应该包含：

- Checker 直接理解 School pointId
- Checker 自己决定 1 分钟稿必须有什么开头或结尾

### 6.8 `finisherPolicy`

职责：

- 声明 finisher 是否允许补内容、只修格式还是可补段落、是否保留现有段落

字段建议：

```json
{
  "finisherEnabled": true,
  "allowedIssueTypes": [],
  "patchPolicy": {
    "mode": "format_only | contract_preservation | issue_scoped_patch",
    "allowContentAppend": false,
    "preserveUnflaggedParagraphs": true,
    "forbidBusinessContentSynthesis": true
  },
  "titlePolicy": {},
  "closurePolicy": {},
  "contentDensityPolicy": {},
  "onPolicyMissing": "skip_finisher | explicit_failure | legacy_compatibility"
}
```

不应该包含：

- 主链默认标题
- 主链默认结尾
- 主链默认动作点数量

### 6.9 `failurePolicy`

职责：

- 声明合同缺失、provider 失败、validation 失败、路由失败、repair 被阻断时的结果状态

字段建议：

```json
{
  "policyMissing": {},
  "providerFailure": {},
  "validationFailure": {},
  "routeRecommendationFailure": {},
  "repairPolicyBlocked": {},
  "preserveDraftPolicy": {
    "enabled": false,
    "allowedWhen": [],
    "finalStatus": "string"
  }
}
```

不应该包含：

- 隐式 fallback
- 默认生成一个看似完整的业务稿

### 6.10 `diagnosticPolicy`

职责：

- 声明必须输出哪些诊断字段，保证 Tracewatch 可按层复验

字段建议：

```json
{
  "requiredDiagnostics": [
    "packRuntimePolicyVersion",
    "policySource",
    "policyAdmissionState",
    "packPolicyMissing",
    "legacyCompatibilityPath",
    "usedLegacyFallback",
    "nodeCardProfileMode",
    "repairPolicyRoute",
    "validationPolicyProfile",
    "failureClass"
  ],
  "traceLayers": [
    "pma_recommendation",
    "rnc_projection",
    "tr_node_runtime",
    "checker_validation",
    "repair_routing",
    "finisher_policy",
    "final_status"
  ]
}
```

## 7. checker / repair 硬边界

正式裁决：

> checker / repair 的执行器可以留在 `modules/tr`；checker / repair 的规则和策略不能属于 `modules/tr`。

目标状态：

```text
Pack 定义 validationPolicy / repairPolicy
  -> RNC 投影 draftCheckCard / repairCard
  -> TR 执行 runDraftCheck(card, draft)
  -> TR 执行 runRepair(card, draft, issues)
```

TR 不再自己判断：

- School 1 分钟稿该不该有 closure
- student_oral 能不能写家长
- 食品安全 required point 是什么
- 交通主题能不能写路口
- repair 要不要 restricted partial
- parent_group 是否默认 light repair
- 大 prompt 是否一定要转受限修补

TR 可以判断：

- card 是否存在
- card schema 是否有效
- provider 是否成功
- 输出是否为空
- 执行是否超时
- routeMeta 如何记录
- failureClass 如何透传

## 8. 第一批迁移建议

### P0：先迁运行策略准入和 repair 路由

1. `nodeCardCompilePolicy`
   - 改掉 RNC 中 `packKind === dismissal_1m` 的主路径准入。
   - Pack 声明支持矩阵，RNC 按矩阵生成 `node_card_primary / legacy_compatibility / unsupported`。

2. `repairPolicy`
   - 把 `light_repair=4500ms/420 tokens`、`heavy_repair`、`restricted_partial_repair` 路由迁到 Pack policy。
   - `repair-instruction-builder` 只读 `repairCard.routeMatrix` 和 `repairPolicy.roundPolicy`。

3. `nodeRuntimePolicy`
   - 把 `llm-node-router` 中按 `dismissal_1m / weekly_5m / holiday_30m` 调整 retry timeout 和 token 的逻辑迁到 Pack policy。
   - env override 只能作为实验诊断，不成为正式策略来源。

4. `validationPolicy`
   - `draft-checker` 中 School pointId 特判和 packKind 结构信号迁到 Pack 编译的 evidence contract。
   - checker 只保留通用 evidence slots / keyword groups / semantic assist 执行器。

### P1：再迁 promptAssembly 和 finisher

1. `promptAssemblyPolicy`
   - `llm-node-router` 不再现场生成 anti_bullying / traffic / holiday / grade_2 / grade_7 指令。
   - RNC 从 Pack policy 投影 `firstDraftCard / repairCard` 的业务边界。

2. `finisherPolicy`
   - `production-finisher` 删除 School 短语、标题兜底、动作点数量、交通模板抑制等主链策略入口。
   - finisher 执行器只按 `finisherCard` 做格式保留或 issue scoped patch。

### P2：最后处理 PMA 深层推荐策略

1. `recommendationPolicy`
   - `recommendation-engine` 的 School 关键词和场景信号迁到 Pack policy。
   - `recommendation-kernel` 的强事实 fallback 由 Pack 声明，PMA 只执行候选排序和显式主题保护。

2. `diagnosticPolicy`
   - 所有 legacy 命中、policy 缺失、fallback 使用都必须结构化输出。

## 9. 给 Ampere 的实施任务拆分建议

### Ampere Task A：PackRuntimePolicy loader 与诊断骨架

改动层：

- `packs/school-safety/*`
- `modules/pma/*`
- `modules/runtime-node-card-compiler/*`
- `modules/tr/*`

目标：

- 增加 `PackRuntimePolicy v1` 读取入口
- 输出 `packRuntimePolicyVersion / policySource / policyAdmissionState`
- 不改变正式输出

验收：

- 缺 policy 时有 `packPolicyMissing=true`
- legacy 命中时有 `legacyCompatibilityPath=true`

### Ampere Task B：RNC 节点卡准入 policy 化

改动层：

- `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js`
- `build-first-draft-card.js`
- `build-draft-check-card.js`
- `build-repair-card.js`
- `build-finisher-card.js`

目标：

- 移除主链中的 `packKind === dismissal_1m` 准入判断
- 改为读取 `nodeCardCompilePolicy.profileAdmission`

验收：

- `dismissal_1m` 可继续走 `node_card_primary`
- 非声明组合进入 `unsupported_by_policy`，不是默认 legacy

### Ampere Task C：repairPolicy 路由与预算迁移

改动层：

- `modules/tr/repair-instruction-builder.js`
- `modules/tr/orchestrator.js`
- `modules/tr/llm-node-router.js`

目标：

- `light / heavy / restricted_partial`、轮次、provider failure limit、保稿策略都来自 `repairPolicy`
- TR 不再根据 issue type 自行升级或降级 repair

验收：

- `repairBudgetClass` 标明来源为 `pack_policy`
- 缺 `repairPolicy` 时不进入 LLM repair

### Ampere Task D：validationPolicy 执行器化

改动层：

- `modules/tr/draft-checker.js`
- `modules/tr/content-quality-checker.js`
- RNC `build-draft-check-card.js`

目标：

- Checker 执行 `draftCheckCard.validationPolicy`
- School pointId 特判迁出主链

验收：

- `isSpecialPointCovered()` 不再作为 School 主判链
- required point 只按 Pack evidence contract 判定

### Ampere Task E：promptAssemblyPolicy 与 finisherPolicy 迁移

改动层：

- `modules/tr/llm-node-router.js`
- `modules/tr/production-finisher.js`
- RNC `build-first-draft-card.js` / `build-finisher-card.js`

目标：

- prompt 中的业务边界只来自节点卡
- finisher 不再自带 School 模板补法

验收：

- `buildSharedBusinessContractLines()` 不再出现 School 业务指令
- finisher 缺 policy 时跳过或显式失败，不补默认安全稿

## 10. School 修复暂停线

在 policy 化前，以下 School 修复不应继续向旧 TR/router 叠加：

- 新增 School 词表来修 parent tone
- 新增交通 / 食品 / 居家 pointId 特判
- 新增 `dismissal_1m` 专用 prompt 句
- 新增更多 finisher 默认补句
- 新增 repair 大小模型预算判断
- 新增本地 patch 补 School 内容

允许继续做：

- Pack 内补合同
- RNC 投影已编译合同
- Tracewatch 增加分层诊断
- 不改变输出的 policy 读取和诊断

## 11. 新业务接入标准

新 Pack 接入时，必须满足：

1. 不改 `modules/pma/*` 即可完成推荐策略接入。
2. 不改 `modules/runtime-node-card-compiler/*` 即可完成节点卡投影，只需新增 Pack policy。
3. 不改 `modules/tr/*` 即可改变模型预算、repair 路由、checker 严格度、finisher 行为。
4. 主链发现合同缺失时显式失败或受限返回，不使用默认业务骨架。
5. Tracewatch 能按以下层级复验：
   - PMA recommendationPolicy
   - RNC nodeCardCompilePolicy
   - TR nodeRuntimePolicy
   - Checker validationPolicy
   - Repair repairPolicy
   - Finisher finisherPolicy
   - final failurePolicy

## 12. 最终判断

当前系统状态：

- `School 语义污染`：已经有明显治理进展，但 `draft-checker / llm-node-router / production-finisher` 仍有残留。
- `School 运行策略污染`：仍然显著存在，是当前主链未达到通用执行器标准的主要原因。
- `PackRuntimePolicy`：已有分散雏形，但缺统一 schema、准入状态、策略来源和消费边界。
- `checker / repair executor`：放在 TR 目录是合理的，但必须把规则 owner 改为 Pack policy。

第一阶段必须迁移：

1. `nodeCardCompilePolicy`
2. `repairPolicy`
3. `nodeRuntimePolicy`
4. `validationPolicy`

第二阶段再迁移：

1. `promptAssemblyPolicy`
2. `finisherPolicy`
3. `recommendationPolicy` 深层 School signal extractor

最终目标：

> TAD OS 主链成为 Pack 策略执行器；School Pack 继续修，但只在 Pack policy 与 Pack 合同中修，不再把 School 的业务语义或运行节奏写进通用 runtime。
