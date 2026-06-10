# TADOS-SchoolPack restricted_partial_repair 规则 DKB 裁决 v1

- 任务编号：`task_089`
- 角色：`Verdo`
- 时间：`2026-04-26`
- 任务线：平台主线治理 + School API 交付保障
- 任务性质：业务 / 合同裁决
- 覆盖范围：`packKind = dismissal_1m`、`audienceMode = student_oral`
- 验证主题：`food_safety`、`traffic_safety`
- 是否直接改代码：否
- 是否输出运行期 prompt 文案：否

## 1. 本轮定位

这轮不是让 `Ampere` 继续在 `TR/router` 里补 School 词表，也不是只修 `food_safety` 的坏样本。

本轮按 TAD OS 正式流程处理：

```text
DKB -> PDE / Pack 合同 -> RNC 投影 -> TR 执行
```

正式问题是：

> `restricted_partial_llm_repair` 在 `dismissal_1m + student_oral` 下到底能改什么、不能改什么，必须先由 School Pack 编译成合同，再由 RNC 投影成节点卡，最后由 TR 只读执行。

## 2. 本轮 DKB 运行证据

本轮实际跑了本地 DKB，不联网、不调用 embedding，外部资料没有直接进入运行链。

### 2.1 DKB 检索一：受众边界与 repair 合同

运行输入：

```text
sourceRoot = /Users/rick/.codex/worktrees/tad-os-runtime
query = restricted partial repair dismissal_1m student_oral 家长责任转移 Pack 合同 RNC TR
packId = school-safety
outputDir = /tmp/tad-os-dkb-task089
```

运行结果：

```json
{
  "documentCount": 311,
  "chunkCount": 12149,
  "indexModes": {
    "keyword": true,
    "vector": false
  },
  "retrievalCount": 6
}
```

关键证据：

| evidenceId | 来源 | 证据用途 |
| --- | --- | --- |
| `ev_300d6d8ac38e5114c8d5` | `docs/roles/00-项目总记忆/memory.md` | 证明 `student_oral` 家长责任泄漏、动作融合、空稿保护已被裁为 Pack 合同问题 |
| `ev_48cb85615f91e2978972` | `docs/project-documents/TADOS-dismissal_1m学生向表达边界与学段分层裁决-v1-task_084A-Verdo.md` | 证明 Ampere 不能自行判断受众边界、学段边界、串列感和空稿清空 |
| `ev_324365da5492bb453c66` | `docs/project-documents/TADOS-Pack-Contract禁止兜底与显式覆盖规则-v1-task_051-Verdo.md` | 证明主链只能读 active / compiled contract，禁止 legacy / default fallback |
| `ev_73babe555b86e3b1f3f6` | `docs/project-documents/archive/school-safety/SchoolSafety-1530指导纲要机器规则化与PackKind位形合同-v1-task_297-Verdo.md` | 证明学生现场稿必须以学生动作边界为主，家长协同不能吞掉学生动作 |

### 2.2 DKB 检索二：`food_safety / traffic_safety` 主题复验证据

运行输入：

```text
sourceRoot = /Users/rick/.codex/worktrees/tad-os-runtime
query = food_safety traffic_safety dismissal_1m student_oral required point core action semantics restricted repair
packId = school-safety
outputDir = /tmp/tad-os-dkb-task089-theme
```

运行结果：

```json
{
  "documentCount": 311,
  "chunkCount": 12149,
  "retrievalCount": 6
}
```

关键证据：

| chunkId | 来源 | 证据用途 |
| --- | --- | --- |
| `chk_6e62bcbc0e8ee71ceb97` | `docs/project-documents/TADOS-SchoolAPI交付保障真实复验-v1-task_053-Tracewatch.md` | `food_safety` 主要暴露 `mechanicalCanonicalCopyDetected / action_point_limit_exceeded / opening_missing / safety_closure_missing`，属于表达和结构治理 |
| `chk_57ac1c05255b91db3c4c` | `docs/project-documents/TADOS-SchoolAPI交付保障真实复验-v1-task_053-Tracewatch.md` | `traffic_safety` 主要暴露 `duplicatedActionSemanticsDetected / finisherTemplateAppendDetected`，不是主题合同缺失 |

### 2.3 DKB 证据进入运行时的硬边界

DKB 证据只允许用于：

- 形成 `rule_candidate_view`
- 形成 `failure_case_view`
- 形成 `pdeTasks.ruleStrategyInput`
- 供 PDE / Pack 人工确认后生成 Pack 合同

DKB 证据禁止用于：

- 直接进入 `first_draft` prompt
- 直接进入 `repair` prompt
- 作为 `TR/router` 默认业务词表
- 作为 `restricted_partial_llm_repair` 的运行期补写材料

## 3. 四问归因

### 3.1 这是主链机制问题还是 Pack 内容问题

这是 **Pack 内容合同问题 + 主链执行边界问题**。

- Pack 内容合同问题：`student_oral` 受众边界、家长责任转移、主题动作语义、保留策略必须由 School Pack 定义。
- 主链执行边界问题：`RNC / TR` 只能消费合同字段，不得在执行期补 School 词表或主题判断。

### 3.2 属于哪一层

| 层 | 本轮职责 |
| --- | --- |
| `DKB` | 产生可追溯证据和候选规则，不进入请求期 |
| `PDE` | 把候选规则归类为 Pack build strategy，不直接写运行时规则 |
| `Pack` | 定义并编译 `restrictedPartialRepairContract` |
| `RNC` | 把 Pack 合同投影成最小 `repairCard` |
| `TR` | 只读 `repairCard`，执行通用修补路由、失败和保留策略 |

### 3.3 是否违反 pack-neutral

如果 `TR/router` 继续内置 School 主题词、家长责任词、食品或交通动作词，就违反 `pack-neutral`。

如果这些边界由 School Pack 编译成 `restrictedPartialRepairContract`，再由 RNC 投影给 TR，只要 TR 不理解字段背后的 School 语义，就不违反。

### 3.4 是否能防止他线复现

能。

`restricted_partial_llm_repair` 的治理不是 School 独有。其他 Pack 也会遇到：

- 首稿可用但 repair 风险较高
- 受众责任转移
- 局部修补不应改写核心动作
- 合同不足时不能让主链猜

因此本轮合同字段要做成 Pack 可复用结构，而不是 School 专用主链逻辑。

## 4. 一句总裁决

> `dismissal_1m + student_oral` 的 `restricted_partial_llm_repair` 只能在 School Pack 编译出的 `restrictedPartialRepairContract` 内做局部、可审计、保留主体的修补；它必须保留 `title / lockedTheme / lockedAudience / requiredPointIds / coreActionSemantics`，禁止引入家长责任转移、跨主题动作、默认样例、默认补法和整稿重写。

## 5. `student_oral` 受众边界

### 5.1 是什么

`student_oral` 是老师在校内、面向学生的现场安全提醒。

正文主执行主体必须是学生当下可理解、可执行的动作边界。

### 5.2 不是什么

`student_oral` 不是：

- 家长群通知
- 家校协同任务单
- 亲子对话
- 家长监督清单
- 把学校安全责任转给家庭的说明

### 5.3 正式结构字段

```json
{
  "audienceBoundary": {
    "audienceMode": "student_oral",
    "speakerRole": "teacher_on_campus",
    "primaryAddressee": "students",
    "primaryActionOwner": "student",
    "forbiddenSecondaryAddressee": ["parent", "guardian", "family"],
    "parentSideSignalsPolicy": "upstream_constraint_only",
    "bodyExpressionPolicy": "student_action_boundary_only"
  }
}
```

### 5.4 谁负责产生、消费、不能写

| 对象 | 责任 |
| --- | --- |
| 产生 | School Pack 的 Pack 合同资产，经 `request-compiler` 编译 |
| 消费 | `compiledGenerationTaskPlan`、`compiledNodeExecutionProfileBundle.repairProfile`、RNC `repairCard`、TR 通用执行 |
| 不能写 | `modules/tr/*` 不得写 School 受众词表或家长责任词表 |

## 6. 家长责任转移定义

### 6.1 正式定义

家长责任转移是指：在 `student_oral` 正文中，把学生当前应该执行或理解的动作边界，改写成家长、家庭或监护人的执行、监督、提醒、接送、看护或配合责任。

### 6.2 正式分类

```json
{
  "parentResponsibilityTransferRules": [
    {
      "category": "direct_parent_address",
      "meaning": "正文直接转向家长说话",
      "issueType": "studentOralImplicitParentFacingDetected",
      "severity": "P1"
    },
    {
      "category": "parent_execution_request",
      "meaning": "把学生动作改为家长执行动作",
      "issueType": "studentOralImplicitParentFacingDetected",
      "severity": "P1"
    },
    {
      "category": "family_followup_transfer",
      "meaning": "把当前提醒改为回家后由家庭继续监督",
      "issueType": "studentOralImplicitParentFacingDetected",
      "severity": "P1"
    },
    {
      "category": "pickup_guardianship_assignment",
      "meaning": "把放学即时秩序改成家长接送或等候责任",
      "issueType": "studentOralImplicitParentFacingDetected",
      "severity": "P1"
    },
    {
      "category": "school_family_coordination_as_main_body",
      "meaning": "把家校协同点写成学生向正文主表达",
      "issueType": "teacherSpeechProfessionalBoundaryBreach",
      "severity": "P1"
    }
  ]
}
```

### 6.3 允许的上游存在方式

家长、监护、接送、家庭协同可以作为：

- 上游事实
- 场景约束
- Pack 选择信号
- `parent_group` 或其他受众模式的合同材料

但在 `student_oral` 正文中，不能作为主执行位出现。

## 7. `restricted_partial_llm_repair` 允许改什么

### 7.1 正式定义

`restricted_partial_llm_repair` 是一种受限局部修补模式，不是重写模式。

它的作用是：

- 在首稿可保留时局部修正低风险问题
- 在材料不足时保护可用首稿
- 暴露 Pack 合同缺口
- 防止主链用默认业务骨架修补

### 7.2 允许操作

```json
{
  "allowedPatchOperations": [
    "title_format_patch_without_semantic_change",
    "sentence_level_trim",
    "duplicate_clause_removal",
    "local_audience_leak_phrase_patch",
    "local_style_tightening",
    "ending_line_rewrite_with_same_theme_and_audience",
    "issue_scoped_required_point_phrase_patch_when_point_contract_ready"
  ]
}
```

### 7.3 允许进入条件

```json
{
  "admissionGate": {
    "requiresUsableDraft": true,
    "requiresLockedTheme": true,
    "requiresLockedAudience": true,
    "requiresAllowedPointIds": true,
    "requiresCoreActionSemanticLocks": true,
    "requiresNoMissingPackContractForPatchTarget": true
  }
}
```

## 8. `restricted_partial_llm_repair` 禁止改什么

### 8.1 禁止操作

```json
{
  "forbiddenPatchOperations": [
    "full_body_rewrite",
    "blank_then_regenerate",
    "change_title_theme",
    "change_lockedTheme",
    "change_lockedAudienceMode",
    "add_new_required_point",
    "drop_existing_required_point_identity",
    "replace_core_action_semantics",
    "cross_theme_action_injection",
    "parent_responsibility_transfer_injection",
    "read_raw_pack_prompt",
    "read_positive_examples",
    "use_default_theme_fallback",
    "use_default_audience_fallback",
    "use_generic_shared_repair_fallback"
  ]
}
```

### 8.2 禁止原因

这些操作一旦允许，`restricted_partial_llm_repair` 就会退化成小型重写，重新把 School 业务语义推给模型或 TR 判断。

正式边界是：

> `restricted_partial_llm_repair` 只能修当前 issue 对应的局部缺陷，不能改变本次编译任务的主题、受众、点位身份和核心动作语义。

## 9. 保留策略

### 9.1 `title`

允许：

- 修复标题格式
- 恢复必须的 `{}` 包裹
- 恢复标题单独第一行

禁止：

- 改标题主题
- 新增标题风险主题
- 把 `food_safety` 改成 `traffic_safety`
- 把学生向标题改成家长群通知标题

### 9.2 `lockedTheme`

必须保留：

```json
{
  "lockedThemePolicy": {
    "mustPreserve": true,
    "allowThemeChange": false,
    "onThemeMismatch": "restricted_partial_repair_or_explicit_failure"
  }
}
```

### 9.3 `lockedAudience`

必须保留：

```json
{
  "lockedAudiencePolicy": {
    "mustPreserve": true,
    "lockedAudienceMode": "student_oral",
    "allowParentGroupShift": false,
    "onAudienceLeak": "issue_scoped_patch_or_restricted_partial_repair"
  }
}
```

### 9.4 `required point`

必须保留：

- `pointId`
- `pointKind`
- `requiredEvidenceSlots`
- `allowedActionDomains`
- `factAdmissionDependency`
- `audienceModeScope`

禁止：

- 删除已满足点位
- 把一个点位替换成另一个点位
- 用 shared 点替代主题点
- 用默认交通点补食品点

### 9.5 `core action semantics`

必须保留：

```json
{
  "coreActionSemanticLock": {
    "pointId": "string",
    "semanticIntent": "string",
    "requiredEvidenceSlots": [],
    "allowedParaphraseBoundary": "same_semantic_intent_only",
    "forbiddenSubstitutions": [],
    "allowedActionDomains": []
  }
}
```

说明：

- 可以换表达方式
- 不能换动作本体
- 不能把学生动作换成家长动作
- 不能把食品动作换成交通动作

## 10. `food_safety / traffic_safety` 是否共用同一套合同

结论：**可以共用同一个 `restrictedPartialRepairContract` schema 和基础策略，但不能共用同一组主题动作语义。**

### 10.1 共用部分

| 维度 | 共用结论 |
| --- | --- |
| 受众边界 | 共用 `student_oral` 边界 |
| repair 模式 | 共用 `restricted_partial_llm_repair` 定义 |
| 保留策略 | 共用 `title / lockedTheme / lockedAudience / requiredPointIds / coreActionSemantics` 保留策略 |
| 空稿保护 | 共用可保留主体保护 |
| 禁止操作 | 共用禁止整稿重写、跨主题、家长责任转移、默认样例和默认补法 |
| TR 消费方式 | 共用只读 `repairCard` 字段 |

### 10.2 不共用部分

| 维度 | `food_safety` | `traffic_safety` |
| --- | --- | --- |
| `themeId` | `food_safety` | `traffic_safety` |
| `allowedActionDomains` | 食品来源、购买、食用、变质识别、即时拒绝 | 路口观察、行走秩序、校门口秩序、车辆避让 |
| `coreActionSemanticLocks` | 围绕“不买不吃来源不明、过期变质、三无或不洁食品”的动作义务 | 围绕“过路口观察、走规定路线、不追跑、不抢行、校门口有序”的动作义务 |
| 事实准入 | 天气、温度、食品保存风险只有事实准入后才可参与修补 | 天气、能见度、路面湿滑等只有事实准入后才可参与修补 |
| 常见 issue | `action_point_limit_exceeded`、串列感、开头结尾缺失 | `duplicatedActionSemanticsDetected`、否定命令过密、finisher 附加 |

### 10.3 正式口径

`food_safety` 与 `traffic_safety` 共用的是 **修补治理合同**，不共用的是 **主题动作语义合同**。

因此实现时应是：

```json
{
  "restrictedPartialRepairContract": {
    "basePolicy": {},
    "themePatchProfiles": {
      "food_safety": {},
      "traffic_safety": {}
    }
  }
}
```

不能做成：

```json
{
  "restrictedPartialRepairContract": {
    "defaultThemeActionSemantics": []
  }
}
```

## 11. `restrictedPartialRepairContract` 字段建议

### 11.1 正式对象

```json
{
  "schemaVersion": "school_safety_restricted_partial_repair_contract_v1",
  "contractVersion": "v1",
  "contractSource": "school_pack_compiled_contract",
  "isFallback": false,
  "packId": "school-safety",
  "packKind": "dismissal_1m",
  "audienceMode": "student_oral",
  "themeScope": ["food_safety", "traffic_safety"],
  "admissionState": "active",
  "sourceEvidenceRefs": [],
  "audienceBoundary": {},
  "parentResponsibilityTransferRules": [],
  "preserveLocks": {},
  "allowedPatchOperations": [],
  "forbiddenPatchOperations": [],
  "issueRouteMatrix": {},
  "retainableBodyPolicy": {},
  "themePatchProfiles": {},
  "materialGate": {},
  "failurePolicy": {},
  "rncProjectionPolicy": {},
  "trConsumptionBoundary": {}
}
```

### 11.2 `preserveLocks`

```json
{
  "preserveLocks": {
    "title": {
      "mustPreserveSemanticTitle": true,
      "allowFormatPatchOnly": true
    },
    "lockedTheme": {
      "mustPreserve": true,
      "allowChange": false
    },
    "lockedAudienceMode": {
      "mustPreserve": true,
      "allowChange": false
    },
    "requiredPointIdentity": {
      "mustPreservePointIds": true,
      "allowDropPoint": false,
      "allowAddPoint": false
    },
    "coreActionSemantics": {
      "mustPreserveSemanticIntent": true,
      "allowParaphrase": true,
      "allowSemanticSubstitution": false
    }
  }
}
```

### 11.3 `themePatchProfiles`

```json
{
  "themePatchProfiles": {
    "food_safety": {
      "allowedActionDomains": [],
      "coreActionSemanticLocks": [],
      "factAdmissionDependencies": [],
      "forbiddenCrossThemeDomains": ["traffic_safety"]
    },
    "traffic_safety": {
      "allowedActionDomains": [],
      "coreActionSemanticLocks": [],
      "factAdmissionDependencies": [],
      "forbiddenCrossThemeDomains": ["food_safety"]
    }
  }
}
```

### 11.4 `materialGate`

```json
{
  "materialGate": {
    "requiresCompiledRepairCard": true,
    "requiresThemePatchProfile": true,
    "requiresCurrentAllowedPointIds": true,
    "requiresCoreActionSemanticLocks": true,
    "allowRawPackPrompt": false,
    "allowPositiveExamples": false,
    "allowFallbackInstructions": false,
    "onMaterialInsufficientWithUsableDraft": "restricted_partial_repair_preserve_draft",
    "onMaterialInsufficientWithoutUsableDraft": "explicit_failure"
  }
}
```

### 11.5 `failurePolicy`

```json
{
  "failurePolicy": {
    "contractMissing": "restricted_partial_contract_missing",
    "themePatchProfileMissing": "restricted_partial_theme_profile_missing",
    "coreActionSemanticLockMissing": "restricted_partial_core_action_lock_missing",
    "audienceBoundaryMissing": "restricted_partial_audience_boundary_missing",
    "repairWouldBlankRetainableDraft": "repair_would_drop_retainable_body",
    "repairOutputBlank": "repair_blank_output_detected"
  }
}
```

## 12. 由 School Pack 哪一层生成

### 12.1 正式生成链

```text
DKB evidence
  -> PDE rule candidate / failure candidate
  -> School Pack source contract
  -> School Pack request-compiler
  -> compiledGenerationTaskPlan
  -> compiledNodeExecutionProfileBundle.repairProfile
```

### 12.2 责任分配

| 层 | 职责 |
| --- | --- |
| `DKB` | 只产出证据、来源、候选规则 |
| `PDE` | 把候选规则归入 `restrictedPartialRepairPlan`，等待 Pack 接收 |
| `School Pack profile / expression contract` | 存放正式源合同 |
| `packs/school-safety/request-compiler.js` | 编译当前请求可用的 active contract |
| `compiledGenerationTaskPlan` | 挂载当前请求的 `restrictedPartialRepairContract` |
| `compiledNodeExecutionProfileBundle.repairProfile` | 挂载 repair 节点所需的最小执行字段 |

### 12.3 不建议的生成方式

不建议让以下层生成业务判断：

- `modules/tr/repair-instruction-builder.js`
- `modules/tr/llm-node-router.js`
- `modules/tr-v2/run-repair-node.js`
- `modules/runtime-node-card-compiler/*`

这些层最多只能选择、裁剪、投影和执行。

## 13. RNC 应如何投影

### 13.1 RNC 输入

RNC 只读：

- `runtimeStrategyEnvelope`
- `compiledPackContractBundle.compiledGenerationTaskPlan.restrictedPartialRepairContract`
- `compiledPackContractBundle.compiledNodeExecutionProfileBundle.repairProfile`
- `effectiveRequiredPointObligationContract`

### 13.2 `repairCard` 最小投影字段

```json
{
  "schemaVersion": "runtime_repair_card_v1",
  "repairExecutionMode": "restricted_partial_llm_repair",
  "repairScope": {
    "packKind": "dismissal_1m",
    "themeId": "food_safety | traffic_safety",
    "audienceMode": "student_oral",
    "allowedPointIds": [],
    "allowedActionDomains": []
  },
  "restrictedPartialRepairContract": {
    "preserveLocks": {},
    "allowedPatchOperations": [],
    "forbiddenPatchOperations": [],
    "issueRouteMatrix": {},
    "retainableBodyPolicy": {},
    "themePatchProfile": {},
    "materialGate": {},
    "failurePolicy": {}
  },
  "sourceRefs": [
    "compiledPackContractBundle.compiledGenerationTaskPlan.restrictedPartialRepairContract",
    "compiledPackContractBundle.compiledNodeExecutionProfileBundle.repairProfile",
    "compiledPackContractBundle.effectiveRequiredPointObligationContract"
  ]
}
```

### 13.3 RNC 禁止投影

RNC 不得投影：

- DKB 原始 `evidenceText`
- Pack 原始 `positiveExamples`
- Pack 原始 `fallbackInstructions`
- 原始 prompt 行
- 默认主题样例
- generic shared 补句

## 14. TR/router 只能消费什么

### 14.1 允许消费字段

`TR/router` 只能消费：

- `repairCard.repairExecutionMode`
- `repairCard.repairScope`
- `repairCard.restrictedPartialRepairContract.preserveLocks`
- `repairCard.restrictedPartialRepairContract.allowedPatchOperations`
- `repairCard.restrictedPartialRepairContract.forbiddenPatchOperations`
- `repairCard.restrictedPartialRepairContract.issueRouteMatrix`
- `repairCard.restrictedPartialRepairContract.retainableBodyPolicy`
- `repairCard.restrictedPartialRepairContract.materialGate`
- `repairCard.restrictedPartialRepairContract.failurePolicy`
- `repairCard.sourceRefs`

### 14.2 禁止新增的 School 语义

`TR/router` 禁止新增：

- School 家长责任词表
- School 食品安全动作词表
- School 交通安全动作词表
- School 学段口吻词表
- School 默认 required point
- School shared 点补句
- School 主题 fallback
- School positive example fallback
- School prompt line fallback

### 14.3 当前主链暴露的问题

本轮检查发现，当前主链仍暴露以下治理点：

| 文件 | 暴露问题 | 裁决 |
| --- | --- | --- |
| `modules/tr/repair-instruction-builder.js` | `countRetainableActionSemanticHits(...)` 仍用 School 动作词判断可保留动作命中 | 必须改为读取 Pack 编译出的 `coreActionSemanticLocks.requiredEvidenceSlots` 或中性 evidence hit 结构 |
| `modules/tr/repair-instruction-builder.js` | 仍有 shared point 请求推断逻辑 | 只能读取 Pack 已编译的 `requestedSharedPointIds`，不能按 School issue 推断 shared 点 |
| `modules/tr/llm-node-router.js` | 可执行 restricted repair，但必须确认不自行拼 School 修补说明 | 只能读取 `repairCard` 字段和中性执行模式 |
| `modules/runtime-node-card-compiler/build-repair-card.js` | 已有投影基础，但没有独立 `restrictedPartialRepairContract` 字段 | 应新增专用投影，避免散落在 `expressionBoundary / issueRouteMatrix / emptyOutputProtectionPolicy` |

## 15. DKB -> PDE / Pack -> RNC -> TR 链路问题清单

### 15.1 DKB 层

已具备：

- `sourceRegistry`
- `evidenceRegistry`
- `retrievalResult`
- `pdeInputContract`
- `rule_candidate_view`
- `failure_case_view`

暴露问题：

- 当前检索是关键词模式，证据分数偏低，只适合作为候选证据，不适合作为自动 Pack 合同。
- `rule_candidate_view` 还没有 `restricted_partial_repair` 专用规则分类。
- `failure_case_view` 能承接坏例，但还不能表达 `retainable_body / audience_leak / core_action_semantic_lock` 这类结构化失败类型。

### 15.2 PDE 层

已具备：

- `pdeTasks.ruleStrategyInput`
- `pdeTasks.riskAndFailureInput`

暴露问题：

- `modules/pde/pack-build-strategy.schema.json` 的 `planBuildOrder` 目前没有 `repairContractPlan` 或 `restrictedPartialRepairPlan`。
- PDE 现在能接候选规则，但缺少把候选规则送到 Pack repair 合同的正式计划槽。

裁决：

> PDE 应新增 `restrictedPartialRepairPlan`，专门承接 DKB 的受限修补候选规则、坏例和证据引用。

### 15.3 Pack 层

已具备：

- `dismissalStudentOralExpressionBoundaryContract`
- `emptyOutputProtectionPolicy`
- `issueRouteMatrix`
- `compiledNodeExecutionProfileBundle.repairProfile`

暴露问题：

- 当前还没有独立的 `restrictedPartialRepairContract` 正式对象。
- 受众边界、空稿保护、issue 路由已经有，但与核心动作语义保留、主题 patch profile、material gate 还没有合成一份专门 repair 合同。

裁决：

> School Pack 应新增 `restrictedPartialRepairContract`，在 `dismissal_1m + student_oral` 下先覆盖 `food_safety / traffic_safety`。

### 15.4 RNC 层

已具备：

- `build-repair-card.js`
- `repairScope`
- `issueRouteMatrix`
- `emptyOutputProtectionPolicy`
- `allowedPatchOperations`
- `forbiddenPatchOperations`
- `sourceRefs`

暴露问题：

- 当前 `repairCard` 可以承接字段，但字段分散。
- 缺少 `restrictedPartialRepairContract` 的专用投影对象。
- 缺少 `themePatchProfile` 与 `coreActionSemanticLocks` 的节点卡投影。

### 15.5 TR 层

已具备：

- `restricted_partial_repair`
- `restricted_partial_llm_repair`
- 空稿后保留首稿的保护逻辑

暴露问题：

- 旧 `TR` 仍有 School 语义词判断。
- `TR` 仍可能在 repair 指令中根据 issue 推断 School shared 点。

裁决：

> TR 必须从“业务理解者”退回“合同执行者”。所有 School 语义判断都必须从 `repairCard` 或 `draftCheckCard` 进入。

## 16. 给 Ampere 的后续实现单

### 16.1 第一优先级：Pack 合同

文件：

- `packs/school-safety/request-compiler.js`
- `packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json`
- 或 `packs/school-safety/profiles/school-safety-pack-profile-v1.json`

任务：

1. 新增 `restrictedPartialRepairContract` 源合同或编译函数。
2. 先覆盖 `dismissal_1m + student_oral + food_safety / traffic_safety`。
3. 合并引用现有 `dismissalStudentOralExpressionBoundaryContract` 的：
   - `studentAudienceBoundaryContract`
   - `emptyOutputProtectionPolicy`
   - `issueRouteMatrix`
4. 新增：
   - `preserveLocks`
   - `themePatchProfiles`
   - `coreActionSemanticLocks`
   - `materialGate`
   - `failurePolicy`

### 16.2 第二优先级：RNC 投影

文件：

- `modules/runtime-node-card-compiler/build-repair-card.js`

任务：

1. 在 `repairCard` 中新增 `restrictedPartialRepairContract`。
2. 只投影当前 `themeId` 的 `themePatchProfile`。
3. 投影 `preserveLocks / allowedPatchOperations / forbiddenPatchOperations / materialGate / failurePolicy`。
4. 不投影 DKB 原始证据正文、positive examples 或 fallback instructions。

### 16.3 第三优先级：TR 消费边界

文件：

- `modules/tr/repair-instruction-builder.js`
- `modules/tr/llm-node-router.js`
- `modules/tr-v2/run-repair-node.js`

任务：

1. 把 `countRetainableActionSemanticHits(...)` 的 School 硬词判断迁出，改为读 `repairCard.restrictedPartialRepairContract.themePatchProfile.coreActionSemanticLocks`。
2. shared 点请求不得由 TR 根据 School issue 推断，只能读 Pack 编译结果。
3. `restricted_partial_llm_repair` 的 prompt 组装只允许读取 `repairCard` 的中性字段和 Pack 已编译合同字段。
4. 保留空稿保护，但保护阈值来自合同。

### 16.4 第四优先级：PDE schema 补槽

文件：

- `modules/pde/pack-build-strategy.schema.json`
- `modules/dkb/product/pde-input-drafter.js`

任务：

1. 增加 `restrictedPartialRepairPlan` 或 `repairContractPlan`。
2. `rule_candidate_view` 增加可选分类：
   - `audience_boundary`
   - `responsibility_transfer`
   - `restricted_patch_boundary`
   - `retainable_body_policy`
   - `core_action_semantic_lock`
3. `failure_case_view` 增加可选失败类别：
   - `audience_leak`
   - `parent_responsibility_transfer`
   - `blank_repair_output`
   - `cross_theme_patch`
   - `core_action_semantic_replaced`

### 16.5 本轮先不要动

- 不改 `weekly_5m`
- 不改 `holiday_30m`
- 不给 TR 加 School 词表
- 不改模型槽
- 不把 DKB evidenceText 送进 runtime prompt
- 不用黑名单句替代合同字段

## 17. Tracewatch 后续复验建议

复验顺序固定：

1. `DKB evidence trace` 专项复验
   - 检查 `sourceRegistryRef / evidenceRegistry / pdeTasks.ruleStrategyInput`
2. `Pack restrictedPartialRepairContract` 编译复验
   - 检查 `compiledGenerationTaskPlan.restrictedPartialRepairContract`
   - 检查 `compiledNodeExecutionProfileBundle.repairProfile.restrictedPartialRepairContract`
3. `RNC repairCard` 投影复验
   - 检查 `repairCard.restrictedPartialRepairContract`
   - 检查只投影当前主题 profile
4. `TR consume-only` 复验
   - 检查 TR 没有新增 School 业务词表
   - 检查 `restricted_partial_llm_repair` 不跨主题、不换受众、不清空首稿
5. 真实入口复验
   - `dismissal_1m + student_oral + food_safety`
   - `dismissal_1m + student_oral + traffic_safety`

## 18. 最终裁决

1. `student_oral` 的受众边界是学生现场动作边界，不是家长责任承接。
2. 家长责任转移必须作为 Pack 合同中的正式禁止类，不得由 TR 词表判断。
3. `restricted_partial_llm_repair` 只能局部修补，必须保留标题、锁定主题、锁定受众、required point 身份和核心动作语义。
4. `food_safety / traffic_safety` 可以共用同一个 `restrictedPartialRepairContract` 的基础策略和 schema，但必须分别提供主题动作语义 profile。
5. 合同应由 School Pack 源合同定义，经 `request-compiler` 编译，挂入 `compiledGenerationTaskPlan` 与 `compiledNodeExecutionProfileBundle.repairProfile`。
6. RNC 只负责把合同裁剪成 `repairCard`，不得投影原始 DKB 证据、默认样例或 fallback。
7. TR/router 只能消费 `repairCard` 字段，不得新增 School 业务语义。
8. 当前主链暴露的主要问题是：DKB 与 PDE 有候选链但缺 repair 专用计划槽；Pack 有表达边界合同但缺独立 restricted partial repair 合同；RNC 有投影基础但缺专用对象；TR 仍残留 School 动作词判断。
