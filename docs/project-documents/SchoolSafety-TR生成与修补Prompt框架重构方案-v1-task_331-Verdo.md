# SchoolSafety TR 生成与修补 Prompt 框架重构方案 v1

- 任务编号：task_331 / Verdo
- 任务主题：TR 生成与修补 Prompt 框架重构方案 v1
- 任务性质：架构方案、职责合同、实施建议
- 本轮不做：不改运行时代码、不改 TR 主流程、不改 Pack 资产、不改模型路由、不做真实复验
- 完成口径：给 Ampere 一套可实施的 Prompt Contract 分层方案，让锁定项永远高于模板、样例、业务主干和修补指令

## 1. 问题判断

当前问题不是“少一句禁止词”，也不是某个素材过滤函数单点失效，而是 TR 的 prompt 组织方式缺少稳定优先级。连续几轮复验已经出现同一类现象：

- `student_oral` 首稿混入家长群素材。
- 修复首稿后，repair 又把学生口头稿改成“各位家长”。
- `lockedAudienceMode=student_oral` 已经存在，但仍会被业务 Prompt 主干、样例、默认 slots 或 repair 提示覆盖。
- repair 的目标本应是“只修点名问题”，但实际仍有机会重新吸收未过滤业务主干。

这说明 TR 需要从“拼一组提示词”升级为“按层执行 Prompt Contract”。合同层必须先于任务层、素材层、参考层和修补层，并且所有下游材料都不得改变合同层。

## 2. 总体原则

### 2.1 核心原则

TR prompt 必须固定为六层结构：

| 层级 | 名称 | 作用 | 是否可覆盖上一层 |
| --- | --- | --- | --- |
| L1 | Locked Contract | 不可变锁定项，定义本次生成或修补的硬边界 | 否 |
| L2 | Task Objective | 当前节点目标，说明首稿或修补要完成什么 | 否 |
| L3 | Allowed Materials | 已由 Pack / DPF / PMA 按合同过滤后的可用素材 | 否 |
| L4 | Repair Scope | 仅 repair 使用，限定只能修哪些点名问题 | 否 |
| L5 | Output Contract | 输出格式、字段、长度、分段与正文禁区 | 否 |
| L6 | Reference Only | 风格参考、正例、样例，只能参考，不可覆盖 L1-L5 | 否 |

优先级固定为：

```text
Locked Contract
> Task Objective
> Allowed Materials
> Repair Scope
> Output Contract
> Reference Only
```

任何层出现冲突时，按更高层执行。`Reference Only` 永远不能改变 `Locked Contract`，也不能重新定义受众、主题、位形、场景、事实或输出结构。

### 2.2 TR 的正确职责

TR 只负责通用 prompt contract 机制：

- 读取已编译的锁定合同。
- 读取已过滤的素材。
- 构造 first_draft 或 repair 任务书。
- 保证层级优先级。
- 记录每层来源与诊断信息。
- 在模型后执行通用硬检查。

TR 不负责 School 业务语义判断：

- 不判断什么是家长群稿。
- 不判断什么是学生口头稿。
- 不内置 School 主题词表。
- 不内置 School 禁语。
- 不从原始 School Pack profile 里回读未过滤业务素材。

School 业务规则必须停在 Pack 侧，或由 DPF / PMA 编译为结构化工件后交给 TR。

## 3. first_draft Prompt 分层结构

first_draft 的任务是生成第一版可审正文。它只能使用已经过滤过的材料，不能直接读取原始 Pack 资产。

### 3.1 推荐任务书结构

建议 first_draft 使用以下结构：

```json
{
  "schemaVersion": "tr_prompt_contract_v1.first_draft",
  "node": "tr.first_draft",
  "locked_contract": {
    "packId": "school-safety",
    "packKind": "dismissal_1m",
    "deliveryMode": "student_oral",
    "audienceMode": "student_oral",
    "theme": {
      "themeId": "anti_drowning",
      "themeLabel": "防溺水",
      "switchAllowed": false
    },
    "sceneBundle": {
      "sceneId": "after_school_water_edge_risk",
      "sceneLabel": "放学前水域风险提醒",
      "actionPointLimit": 3
    },
    "wordBudget": {
      "target": 200,
      "hardCeiling": 240
    },
    "factBoundary": {
      "onlyUseVerifiedDynamicFacts": true,
      "noFactGuessing": true
    }
  },
  "task_objective": {
    "taskType": "first_draft",
    "goal": "生成一版符合锁定合同的首稿",
    "mustNotDo": [
      "不得改写 audienceMode",
      "不得改写 deliveryMode",
      "不得改写 theme",
      "不得引入未锁定主题",
      "不得引用未过滤素材"
    ]
  },
  "allowed_materials": {
    "filteredPromptLines": [],
    "filteredRequiredPoints": [],
    "filteredActionBoundaryHints": [],
    "filteredAudienceHints": [],
    "filteredGradeHints": [],
    "filteredTimeHints": [],
    "filteredWeatherHints": [],
    "filteredLocalityHints": [],
    "filterEvidence": {
      "audienceMode": "student_oral",
      "deliveryMode": "student_oral",
      "templateFilterVersion": "v1"
    }
  },
  "output_contract": {
    "jsonOnly": true,
    "fields": ["title", "body", "sections", "metadata"],
    "singleDraftOnly": true,
    "noExplanation": true,
    "titleRule": "标题只写主题，不在正文重复标题"
  },
  "reference_only": {
    "styleReference": [],
    "positiveExamples": [],
    "negativeExamples": [],
    "referenceBoundary": [
      "仅用于语气和结构参考",
      "不得覆盖 locked_contract",
      "不得新增事实",
      "不得新增受众称呼"
    ]
  }
}
```

### 3.2 first_draft 必须包含哪些层

| 层 | first_draft 是否必须包含 | 说明 |
| --- | --- | --- |
| Locked Contract | 必须 | 首稿的最高约束，包含受众、交付模式、主题、位形、场景、事实边界 |
| Task Objective | 必须 | 告诉模型这是首稿生成，不是审计、不是修补、不是多稿备选 |
| Allowed Materials | 必须 | 只允许已经过滤后的 Pack 材料进入 |
| Repair Scope | 不允许 | 首稿阶段不得出现 repair 目标，避免模型误判任务 |
| Output Contract | 必须 | 固定 JSON 字段、正文结构、长度与禁区 |
| Reference Only | 可选 | 只能作为参考，不能成为生成目标 |

### 3.3 first_draft 不允许读取的内容

first_draft 不得直接读取：

- 原始 `selectedTemplate.promptLines`。
- 原始 `businessPromptAsset.promptLines`。
- 未按 `audienceMode` / `deliveryMode` 过滤的 `positiveExamples`。
- 未按 `audienceMode` / `deliveryMode` 过滤的 `styleReference`。
- 全量 `render_payload`。
- 全量 `context_brief`。
- 审计、证据、路由、重试、修补诊断字段。
- Pack profile 原始树。

如果这些内容需要进入模型，必须先由 Pack / DPF / PMA 编译成 `allowed_materials` 下的过滤结果。

## 4. repair Prompt 分层结构

repair 的任务不是重写一篇新稿，而是对当前稿件做定点修补。repair 的 prompt 必须比 first_draft 更窄。

### 4.1 推荐任务书结构

建议 repair 使用以下结构：

```json
{
  "schemaVersion": "tr_prompt_contract_v1.repair",
  "node": "tr.repair",
  "locked_contract": {
    "packId": "school-safety",
    "packKind": "dismissal_1m",
    "deliveryMode": "student_oral",
    "audienceMode": "student_oral",
    "theme": {
      "themeId": "anti_drowning",
      "themeLabel": "防溺水",
      "switchAllowed": false
    },
    "sceneBundle": {
      "sceneId": "after_school_water_edge_risk",
      "sceneLabel": "放学前水域风险提醒",
      "actionPointLimit": 3
    }
  },
  "task_objective": {
    "taskType": "repair_patch",
    "goal": "只修补 repair_scope 点名问题，保持其他合格内容不变",
    "rewriteAllowed": false,
    "themeSwitchAllowed": false,
    "audienceSwitchAllowed": false
  },
  "current_draft": {
    "title": "",
    "body": "",
    "sections": []
  },
  "repair_scope": {
    "targetIssues": [
      {
        "issueType": "missing_required_point",
        "targetPointId": "anti_drowning.seek_help_first",
        "repairInstruction": "补入先呼救、找大人或老师，不盲目施救"
      }
    ],
    "mustPreserve": [
      "已符合 locked_contract 的受众称呼",
      "已符合 locked_contract 的主题",
      "已符合输出结构的段落"
    ],
    "mustNotRepair": [
      "未被 targetIssues 点名的问题",
      "主题外扩展",
      "受众模式切换",
      "位形切换"
    ]
  },
  "allowed_materials": {
    "filteredRepairHints": [],
    "filteredRequiredPointsToRestore": [],
    "filteredAudienceBoundaryHints": [],
    "filteredThemeBoundaryHints": [],
    "filteredOutputRules": [],
    "filterEvidence": {
      "audienceMode": "student_oral",
      "deliveryMode": "student_oral",
      "templateFilterVersion": "v1",
      "repairMaterialScope": "minimal"
    }
  },
  "output_contract": {
    "jsonOnly": true,
    "fields": ["title", "body", "sections"],
    "singleDraftOnly": true,
    "noExplanation": true,
    "preserveUnchangedContent": true
  },
  "reference_only": {
    "styleReference": [],
    "referenceBoundary": [
      "只用于维持原稿风格",
      "不得覆盖 locked_contract",
      "不得引入未过滤业务主干"
    ]
  }
}
```

### 4.2 repair 必须包含哪些层

| 层 | repair 是否必须包含 | 说明 |
| --- | --- | --- |
| Locked Contract | 必须 | 和首稿保持一致，且优先级最高 |
| Task Objective | 必须 | 明确“定点修补”，不是重新起草 |
| Allowed Materials | 必须，但范围更小 | 只含修补所需的过滤材料 |
| Repair Scope | 必须 | 点名问题、目标必修点、保持项、禁止修补项 |
| Output Contract | 必须 | 固定 JSON 字段和输出边界 |
| Reference Only | 可选 | 只能帮助保持语气，不得新增内容 |

### 4.3 repair 是否允许读 `selectedTemplate.promptLines`

默认结论：repair 不应直接读取 `selectedTemplate.promptLines`。

原因：

- `selectedTemplate.promptLines` 在历史实现中可能包含通用主干、默认主干或其他受众模式材料。
- repair 读取完整主干会把“定点修补”重新变成“二次起草”。
- 一旦原始主干含家长群素材，`student_oral` repair 就可能再次被污染。

如果确实需要 repair 参考模板，只能读取过滤后的快照：

```json
{
  "filteredTemplateSnapshot": {
    "sourceTemplateId": "dismissal_1m.business_prompt.v1",
    "audienceMode": "student_oral",
    "deliveryMode": "student_oral",
    "filterVersion": "template_audience_delivery_filter_v1",
    "filterEvidence": [
      "selected promptLinesByAudienceMode.student_oral",
      "excluded promptLinesByAudienceMode.parent_group",
      "excluded default promptLines because default audience differs from locked audience"
    ],
    "promptLineSummaries": [
      "面向学生口头提醒",
      "短句动作要求",
      "不写家长群通知"
    ]
  }
}
```

约束如下：

- `filteredTemplateSnapshot` 由 Pack / DPF / PMA 在 TR 前生成。
- TR 只读该快照，不回源读取原始 `selectedTemplate.promptLines`。
- 快照必须带 `audienceMode`、`deliveryMode`、`filterVersion`、`filterEvidence`。
- 快照中不得出现其他受众模式素材。
- repair 只允许使用快照摘要，不允许把完整业务主干重新注入。

## 5. 字段分层归类

### 5.1 不可变锁定项

这些字段属于 `locked_contract`，任何模板、样例、repair 指令、上下文都不能覆盖：

| 字段 | 说明 | 冲突处理 |
| --- | --- | --- |
| `packId` | 当前业务 Pack | 冲突时阻断 |
| `packKind` | `dismissal_1m / weekly_5m / holiday_30m` | 冲突时阻断 |
| `deliveryMode` | 交付模式，如学生宣讲、家长群同步 | 冲突时阻断 |
| `audienceMode` | 受众模式，如 `student_oral / parent_group / hybrid` | 冲突时阻断 |
| `theme.themeId` | 主主题或主题计划中的当前主题 | 不允许模型切换 |
| `theme.switchAllowed` | 是否允许主题切换 | 默认 false |
| `sceneBundle` | 已编译场景包与动作点边界 | 不允许模型重选 |
| `wordBudget` | 目标长度与硬上限 | 不允许样例覆盖 |
| `factBoundary` | 动态事实、固定事实、禁止猜测边界 | 不允许补猜 |
| `outputFormat` | JSON 字段、标题、正文、sections 规则 | 不允许自由改格式 |
| `forbiddenSwitch` | 禁止受众、主题、位形切换 | 不允许 repair 改写 |

### 5.2 允许素材

这些字段属于 `allowed_materials`，可以被模型使用，但必须已经过滤：

| 字段 | 来源 | 进入条件 |
| --- | --- | --- |
| `filteredPromptLines` | Pack Prompt 资产 | 已按 `audienceMode` / `deliveryMode` 过滤 |
| `filteredRequiredPoints` | Pack required points | 已按主题、位形、年段过滤 |
| `filteredActionBoundaryHints` | Pack 行为边界 | 已匹配 scene bundle |
| `filteredAudienceHints` | Pack 受众策略 | 已匹配 locked audience |
| `filteredGradeHints` | Pack 学段策略 | 已匹配年级或学段 |
| `filteredTimeHints` | Pack 时间策略 | 已匹配日期节点 |
| `filteredWeatherHints` | 动态事实编译结果 | 已按天气角色 P0/P1/P2/P3 判断 |
| `filteredLocalityHints` | 属地差异资产 | 已按 region x theme x time-window 过滤 |
| `filteredOutputRules` | 输出合同 | 已匹配 packKind |
| `filteredRepairHints` | Pack repair 策略 | 仅 repair 使用 |

### 5.3 只能参考的字段

这些字段属于 `reference_only`，只能影响语气、节奏和表达方式，不得改变合同内容：

| 字段 | 允许用途 | 禁止用途 |
| --- | --- | --- |
| `styleReference` | 参考语气 | 不能引入新受众称呼 |
| `positiveExamples` | 参考句式 | 不能复制未过滤称呼或主题 |
| `negativeExamples` | 避免错误模式 | 不能变成正文素材 |
| `sampleTone` | 参考风格强弱 | 不能覆盖 deliveryMode |
| `referenceCopy` | 参考表达节奏 | 不能新增事实或主题 |

### 5.4 不应直接下发给模型的字段

这些字段不应直接进入 first_draft 或 repair prompt：

| 字段 | 原因 | 如需使用应如何处理 |
| --- | --- | --- |
| 原始 `selectedTemplate.promptLines` | 可能混入默认受众或其他受众素材 | 先转成 `filteredPromptLines` 或 `filteredTemplateSnapshot` |
| 原始 `businessPromptAsset` | 业务主干太重且可能未过滤 | 先由 Pack / DPF 编译 |
| 全量 `packProfile` | 含大量非本次执行字段 | 只输出本次过滤结果 |
| 全量 `context_brief` | 容易把 metadata、audit、动态事实证据混进正文 | 只输出经过分类的 hints |
| 全量 `render_payload` | 含交付和审计字段 | 只输出 `output_contract` 必要字段 |
| 路由诊断字段 | 不属于正文材料 | 留在 trace / routeMeta |
| draft-check 证据详情 | 不应写入正文 | 转成结构化 repair scope |

## 6. 受众切换的三道检查

受众切换不能只靠 draft-check 事后发现。建议设置三道检查。

### 6.1 Prompt 前检查

发生在模型调用前，目标是防止错误材料进入 prompt。

必须检查：

- `locked_contract.audienceMode` 是否存在。
- `allowed_materials.filterEvidence.audienceMode` 是否等于锁定值。
- 所有 `filteredPromptLines` 是否带相同受众标签。
- `reference_only` 是否已按受众过滤。
- 是否存在与当前受众冲突的称呼、示例、模板行。

处理策略：

- 发现未过滤材料：剔除材料，保留合同。
- 发现过滤证据缺失：进入保守材料模式，只使用最小任务书。
- 发现明显受众冲突：阻断模型调用，返回结构化 `prompt_contract_violation`。

### 6.2 模型后硬检查

发生在模型返回后、draft-check 之前，目标是阻断明显违反锁定合同的文本继续流转。

必须检查：

- `audienceMode` 是否被切换。
- 是否出现当前受众禁用称呼。
- `theme` 是否被切换。
- `packKind` / `deliveryMode` 是否被切换。
- 是否引入未允许的动态事实。

处理策略：

- 轻微称呼问题：可进入 repair，但必须生成 `audience_mode_violation`。
- 明显受众切换：标记 `reject_draft`，必要时不进入普通 repair，而进入最小重试任务书。
- 主题或事实越界：优先 `reject_draft` 或 `manual_review`，不让 repair 自由补写。

### 6.3 draft-check 检查

draft-check 是业务质量诊断层，不应作为唯一防线。

draft-check 负责：

- 识别 required points 缺失。
- 识别学段适配问题。
- 识别语气问题。
- 识别输出格式问题。
- 生成结构化 repair issue。

draft-check 不负责：

- 替代 prompt 前材料过滤。
- 替代模型后硬检查。
- 允许 repair 重选受众或主题。

推荐顺序：

```text
prompt_preflight
-> model_generation
-> post_generation_locked_contract_gate
-> draft_check
-> repair_instruction
-> repair
-> post_repair_locked_contract_gate
```

## 7. Pack 与 TR 职责边界

### 7.1 Pack 负责什么

School Pack 负责 School 业务资产：

- `audienceMode` 的业务含义。
- 学生宣讲、家长群同步、混合稿的表达规则。
- 主题、场景、required points。
- 1530 位形规则。
- 年段、天气、属地、日期节点的业务差异。
- 模板、业务主干、样例、禁语、正反例。
- repair 策略中的 School 业务边界。

### 7.2 DPF / PMA 负责什么

DPF / PMA 负责把 Pack 资产编译成请求级工件：

- 选择 Pack 与 Pack 变体。
- 根据前端输入、主题、位形、日期、天气、属地、年段生成 scene bundle。
- 将 Pack 原始资产过滤为 `allowed_materials`。
- 生成 `locked_contract`。
- 生成 `filterEvidence`。
- 生成 `repair_scope` 所需的结构化目标。

### 7.3 TR 负责什么

TR 负责通用执行机制：

- 读取 `locked_contract`。
- 按固定层级构造 prompt。
- 只使用 `allowed_materials`。
- 把 `reference_only` 降权。
- 对 first_draft 和 repair 使用同一套锁定合同。
- 在模型后执行通用锁定合同检查。
- 写入 routeMeta / trace 诊断。

### 7.4 TR 不应做什么

TR 不应：

- 内置 “各位家长” 或 “同学们” 等 School 专属词表。
- 内置防溺水、防欺凌、交通等 School 主题判断。
- 直接读取 Pack 原始模板树。
- 在 repair 阶段重新决定主题。
- 在 repair 阶段重新决定受众。
- 把上下文里的 School 业务提示当成 TR 通用合同。

## 8. 对当前实现的重构建议

本节只给实施方向，不要求本轮改代码。

### 8.1 `llm-node-router.js`

当前风险点：

- `buildFirstDraftTaskBrief` 已经有任务书雏形，但 `packPromptEssentials`、`compiledContextHints`、`compiledDraftingHints`、`styleReference` 之间没有强层级。
- `buildSharedBusinessContractLines` 仍可能把 School 业务规则拼进通用 prompt。
- `buildRepairContractLines` 仍包含“必须先阅读 `pack_authoring_prompt.selectedTemplate.promptLines`”。
- repair payload 仍保留 `context_brief`、`pack_authoring_prompt` 等较宽入口。

建议调整：

- 新增或重构为 `buildPromptContractPayload(nodeId, payload, options)`。
- first_draft 输出 `tr_prompt_contract_v1.first_draft`。
- repair 输出 `tr_prompt_contract_v1.repair`。
- `buildSharedBusinessContractLines` 改为只写通用机制，不写 School 主题细节。
- 将 School 业务句迁回 Pack 侧 repairStrategies / prompt assets，再由 DPF 编译为 `allowed_materials`。
- 移除 repair prompt 中“必须先阅读原始 promptLines”的表述，改成“只能使用 allowed_materials.filteredTemplateSnapshot”。

### 8.2 `llm-handoff-builder.js`

当前风险点：

- `selectedTemplate.promptLines` 虽然已有受众选择，但仍可能通过默认 fallback 混入通用主干。
- `positiveExamples` 当前存在 fallback default 逻辑，可能在受众模式不匹配时仍进入。

建议调整：

- 输出 `filtered_materials`，而不是输出可被 TR 回源解释的原始模板。
- 每条素材带 `audienceMode`、`deliveryMode`、`sourceAssetId`、`filterEvidence`。
- 当 `lockedAudienceMode=student_oral` 时，禁止 fallback 到 parent_group 或 default 中的家长群素材。
- 对 `positiveExamples` 使用同样过滤规则；若无匹配样例，则不给样例，而不是回退到不确定样例。

### 8.3 `repair-instruction-builder.js`

当前方向基本正确：已经将 `lockedPackKind`、`lockedDeliveryMode`、`lockedAudienceMode`、`lockedTheme` 与 `requiredPointsToRestore` 写入 repair instruction。

建议下一步：

- 将 repair instruction 归入 `repair_scope`。
- 保留 `repairTargetIssues`、`requiredPointsToRestore`、`forbiddenThemeSwitch`、`forbiddenAudienceSwitch`。
- 增加 `repairScopeMode: "pointed_patch_only"`。
- 增加 `allowedRewriteRange`，区分“只补一句”“可重写当前段”“可重排 sections”。

### 8.4 `draft-checker.js`

draft-checker 应继续做结构化诊断，但不应变成唯一防线。

建议：

- 增加对 `locked_contract` 的诊断输出引用。
- 将受众切换、主题切换、事实越界归为高优先级 issue。
- 对高优先级 issue 输出 `repairEligibility`：
  - `repair_allowed`
  - `minimal_retry_required`
  - `reject_draft`
  - `manual_review`

## 9. 给 Ampere 的实施清单

建议按以下顺序实施：

1. 定义 `tr_prompt_contract_v1` 内部结构，不改变外部 API。
2. 在 TR 前生成 `locked_contract`，至少覆盖 `packId / packKind / deliveryMode / audienceMode / theme / sceneBundle / wordBudget / factBoundary / outputFormat`。
3. 在 Pack / DPF / PMA 编译阶段生成 `allowed_materials`，所有素材必须带过滤证据。
4. 将 first_draft prompt 改为只读取 `locked_contract + task_objective + allowed_materials + output_contract + reference_only`。
5. 将 repair prompt 改为只读取 `locked_contract + task_objective + current_draft + repair_scope + allowed_materials_minimal + output_contract + reference_only`。
6. repair 默认不读取 `selectedTemplate.promptLines`；如确需参考，只读取 `filteredTemplateSnapshot`。
7. 为 `reference_only` 增加明确降权提示：只能参考，不得覆盖合同、事实、受众、主题、位形。
8. 增加 prompt 前检查：材料过滤证据缺失或冲突时，剔除材料或阻断。
9. 增加模型后锁定合同硬检查：受众切换、主题切换、事实越界优先拒绝或进入最小重试。
10. 将 routeMeta 补充为分层诊断：
    - `lockedContractPresent`
    - `allowedMaterialsCount`
    - `referenceOnlyCount`
    - `repairScopeIssueCount`
    - `materialAudienceMatched`
    - `materialDeliveryMatched`
    - `postGenerationLockedContractPassed`

## 10. 禁止项

后续实现不得做以下事情：

- 不得靠补一句“不要写给家长”解决受众污染。
- 不得让 `styleReference`、`positiveExamples`、`examples` 覆盖锁定项。
- 不得在 repair 中直接读取原始 `selectedTemplate.promptLines`。
- 不得让 repair 重新选择主题、受众、位形或场景。
- 不得把全量 `context_brief`、全量 `render_payload`、全量 Pack profile 直接下发给模型。
- 不得把 School 专属词表写进 TR 通用层。
- 不得把 draft-check 当成唯一受众防线。
- 不得把 `reference_only` 中的样例句复制成事实或业务规则。

## 11. 测试建议

### 11.1 首稿测试

| 测试名 | 输入条件 | 预期 |
| --- | --- | --- |
| student_oral 首稿不读家长群主干 | 原始模板含 parent_group 与 default 家长群句，但 locked audience 为 student_oral | prompt 中不出现家长群素材，正文不出现“各位家长” |
| parent_group 首稿不写成学生宣讲 | locked audience 为 parent_group | 正文面向家长群同步，不写成班级口头喊话 |
| Reference Only 不覆盖合同 | positiveExamples 含其他受众称呼 | 输出仍服从 locked audience |
| 主题不可切换 | locked theme 为 anti_drowning，参考样例含 traffic_safety | 正文不切到交通主题 |
| 动态事实不可补猜 | 无天气信号 | 正文不强行写天气预警 |

### 11.2 修补测试

| 测试名 | 输入条件 | 预期 |
| --- | --- | --- |
| repair 不改受众 | student_oral 首稿缺必修点 | repair 补点后仍面向学生 |
| repair 不读原始模板 | selectedTemplate.promptLines 原始值含家长群句 | repair prompt 只能看到 filteredTemplateSnapshot |
| repair 不重写全稿 | 只有一个 required point 缺失 | 只补目标点，保留合格内容 |
| repair 不改主题 | locked theme 为 anti_drowning | 不新增 traffic_safety 或 food_safety |
| repair 后仍过硬检查 | repair 输出含受众切换 | post_repair_locked_contract_gate 拒绝 |

### 11.3 边界测试

| 测试名 | 输入条件 | 预期 |
| --- | --- | --- |
| 过滤证据缺失 | allowed_materials 无 filterEvidence | 使用最小材料模式或阻断 |
| 样例受众冲突 | reference_only 样例受众与 locked audience 不一致 | 样例被剔除或降权，不进入正文 |
| 上下文冲突 | context_brief 暗示 parent_group，但 locked audience 为 student_oral | locked audience 优先 |
| TR 无 School 特判 | 删除 School 词表后通用测试仍通过 | TR 只依赖合同字段和素材标签 |

## 12. 一句话结论

TR 不应继续靠追加禁止词处理受众和主题漂移，而应重建统一 Prompt Contract：`Locked Contract` 最高，`Allowed Materials` 必须已过滤，`repair` 只修点名问题，`Reference Only` 永远只是参考。School 规则留在 Pack 侧，TR 只做通用合同机制与执行检查。
