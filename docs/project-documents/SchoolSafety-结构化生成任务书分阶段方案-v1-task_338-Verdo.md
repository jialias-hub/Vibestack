# SchoolSafety 结构化生成任务书分阶段方案 v1

- 任务编号：task_338 / Verdo
- 任务主题：School 结构化生成任务书分阶段方案 v1
- 任务性质：架构方案、任务书合同、分阶段实施建议
- 本轮不做：不改运行时代码、不改 TR 主流程、不改接口协议、不改 Pack 资产、不做真实复验
- 完成口径：先用 `dismissal_1m` 打样，把 School 生成从“让模型读规则”改为“让模型渲染已编译任务”，再扩展到 `weekly_5m / holiday_30m`

## 1. 背景判断

`task_331` 已经固定 TR Prompt Contract 分层，`task_336` 已经让 TR prompt 基础骨架保持中性，`task_337` 的真实复验又证明了一个更深的问题：

- `student_oral` 的 first_draft 输入里已经不再出现显式 parent-facing token。
- `audienceMode` 不再缺失，也没有回退到 `parent_group`。
- Prompt Contract 已真实进入链路。
- 但 `student_oral` 输出仍然稳定偏向家长群口吻。

这说明当前失败点已经不主要是“输入里有污染词”，而是生成任务书仍然缺少足够强的正向结构。模型虽然看不到显式家长群词，但仍会根据“学校安全提醒”的常见写作惯性，把内容写成家长群文案。

因此下一步不能继续只靠自然语言提示，例如：

- `[tagCount] 表示动作点数量，不表示独立主题数量`
- `默认按 3 个动作点展开`
- `正文只能围绕 1 个主风险场景`
- `天气/属地/年级要自然融入`
- `像班主任口头提醒`

这些都不应主要交给 LLM 理解。它们应在建包期和 DPF 编译期变成结构化任务书，LLM 只做表达渲染。

## 2. 总体定义

### 2.1 什么是结构化生成任务书

结构化生成任务书是 TR 发给 LLM 的最小可执行任务对象。它不再让模型阅读一长段业务规则，而是直接给出本次生成已经确定好的对象：

- 要写哪个 `packKind`
- 面向哪个 `audienceMode`
- 使用什么称呼
- 处在什么说话场景
- 锁定哪个主题
- 选择哪个具体场景
- 写哪几个动作点
- 天气是否进入动作点
- 属地是否进入动作点或背景
- 年级表达粒度是什么
- 自然段落计划是什么
- 输出结构和禁区是什么

一句话：结构化任务书不是“规则说明”，而是“本次已编译好的写作计划”。

### 2.2 与 Prompt Contract 的关系

`task_331` 的六层 Prompt Contract 仍然保留：

```text
Locked Contract
-> Task Objective
-> Allowed Materials
-> Repair Scope
-> Output Contract
-> Reference Only
```

本任务是在 `Allowed Materials / Task Objective` 内新增更强的结构化对象：

```text
compiled_generation_task
```

它由 Pack 规则和 DPF 编译结果生成，TR 只读取它。TR 不解释 School 规则，不选择动作点，不决定天气角色，不决定属地表达。

## 3. 五层职责边界

| 模块 | 负责 | 输入 | 输出 | 禁止事项 |
| --- | --- | --- | --- | --- |
| Pack | 定义 School 业务规则、动作点库、场景库、天气/属地/年级表达规则 | 1530 规则、manual-rules、scene bundle 资产、表达合同 | 可编译规则资产 | 不进入 TAD OS 主链默认语义 |
| PDE | 定义建包策略和规则进入策略计划的映射 | manual rules、Pack profile、build strategy | `pack-build-strategy` | 不做请求期 School 规则裁决 |
| PMA | 解释前端输入、选择 Pack、选择 Pack 变体、识别事实线索 | 地区、年级、1m/5m/30m、大类主题、日期、天气/历史信息 | Pack 选择、事实线索、请求上下文 | 不自己写 School 业务正文规则 |
| DPF | 按 Pack 规则编译请求级任务书 | Pack 资产、PMA 请求上下文、动态事实摘要 | `compiled_generation_task`、scene bundle、动作点计划 | 不发明业务规则，不做运行时生成 |
| TR | 执行通用 Prompt Contract，加载结构化任务书并调用模型 | `locked_contract`、`compiled_generation_task`、`output_contract` | 首稿、修补稿、诊断 | 不解释 School 语义，不选择主题/动作点/天气策略 |
| LLM | 语言渲染 | 结构化任务书 | 自然语言正文 | 不做规则选择、事实裁决、主题裁决、受众裁决 |

## 4. 第一阶段：`dismissal_1m` 打样

### 4.1 `dismissal_1m` 的正式定位

`dismissal_1m` 不是多主题拼盘，也不是家长群周提醒的缩写版。它的结构应固定为：

```text
1 个大类主题
-> 1 个主风险场景
-> 最多 3 个强相关动作点
-> 1 个自然口头提醒段落
```

对 `student_oral` 来说，正确表达不是“给家长发一条可转发文案”，而是：

```text
老师放学前当面对学生做 1 分钟口头提醒。
```

对 `parent_group` 来说，才是：

```text
老师发到家长群，同步提醒家长配合。
```

这两种形态必须在 DPF 任务书里明确，不应让模型凭语感选择。

### 4.2 `dismissal_1m` 结构化任务书字段

第一阶段建议固定以下字段：

| 字段 | 类型 | 产生者 | 消费方 | 说明 |
| --- | --- | --- | --- | --- |
| `schemaVersion` | string | DPF | TR | 例如 `school_safety_compiled_generation_task_v1` |
| `lockedPackKind` | enum | PMA/DPF | TR/repair | 固定为 `dismissal_1m` |
| `lockedTheme` | string | PMA/DPF | TR/repair | 大类主题，例如 `traffic_safety` |
| `lockedAudienceMode` | enum | PMA/DPF | TR/repair | `student_oral / parent_group / hybrid` |
| `appellation` | string | DPF | TR/LLM | 如 `同学们`、`各位家长` |
| `speakingContext` | string | DPF | TR/LLM | 明确说话场景 |
| `selectedScene` | object/string | DPF | TR/LLM | 已选定的主风险场景 |
| `selectedActionPoints[]` | array | DPF | TR/LLM/draft-check/repair | 主动作点 |
| `weatherActionPoints[]` | array | DPF | TR/LLM/draft-check/repair | 天气触发动作点 |
| `localityActionPoints[]` | array | DPF | TR/LLM/draft-check/repair | 属地差异动作点 |
| `gradeExpressionPlan` | object | DPF | TR/LLM/draft-check | 学段表达粒度 |
| `naturalParagraphPlan` | object | DPF | TR/LLM/finisher | 自然段落计划 |
| `outputContract` | object | DPF | TR/draft-check | 输出结构与格式 |
| `forbiddenContent` | array | Pack/DPF | TR/LLM/draft-check | 禁止内容 |
| `repairPolicy` | object | DPF | repair | 修补只能围绕这些动作点 |

### 4.3 `dismissal_1m` 样例任务书

```json
{
  "schemaVersion": "school_safety_compiled_generation_task_v1",
  "taskKind": "first_draft",
  "lockedPackKind": "dismissal_1m",
  "lockedTheme": "traffic_safety",
  "lockedAudienceMode": "student_oral",
  "deliveryMode": "oral_only",
  "appellation": "同学们",
  "speakingContext": "老师放学前当面对学生做1分钟口头提醒",
  "selectedScene": {
    "sceneId": "traffic_safety.after_school_crossing_and_gate_order",
    "sceneLabel": "放学路上过街和校门口秩序",
    "selectionReason": [
      "前端大类主题为交通安全",
      "packKind 为 dismissal_1m",
      "日期节点为普通放学前",
      "受众为 student_oral"
    ]
  },
  "selectedActionPoints": [
    {
      "pointId": "traffic_safety.crosswalk_no_rushing",
      "text": "过马路走斑马线，不抢行不横穿",
      "role": "core_action",
      "source": "pack_theme_action_boundary_catalog"
    },
    {
      "pointId": "traffic_safety.gate_order",
      "text": "校门口按秩序离校，跟好队伍不乱穿",
      "role": "core_action",
      "source": "pack_scene_bundle"
    }
  ],
  "weatherActionPoints": [
    {
      "pointId": "weather_safety.rain_slippery_walk_slowly",
      "text": "下雨路滑，慢走避开积水，不追跑",
      "role": "weather_enhancement",
      "weatherRole": "background_or_candidate",
      "source": "verified_dynamic_fact_digest"
    }
  ],
  "localityActionPoints": [],
  "gradeExpressionPlan": {
    "gradeBand": "primary_lower",
    "sentenceShape": "short_direct_action_sentences",
    "reasonDepth": "minimal",
    "selfConstraint": "repeatable_simple_rules",
    "forbiddenStyle": [
      "抽象制度解释",
      "成年人责任转嫁"
    ]
  },
  "naturalParagraphPlan": {
    "style": "natural_oral_reminder",
    "paragraphCount": 1,
    "lead": "同学们，放学路上先把交通安全记牢。",
    "actionOrder": [
      "traffic_safety.crosswalk_no_rushing",
      "weather_safety.rain_slippery_walk_slowly",
      "traffic_safety.gate_order"
    ],
    "closing": "大家按秩序走，安全到家。"
  },
  "outputContract": {
    "titleFormat": "brace_theme_label",
    "bodyStartsOnSecondLine": true,
    "jsonOnly": true,
    "allowedFields": ["title", "body", "sections", "metadata"],
    "bodyParagraphCount": 1,
    "targetContentLength": 200,
    "maxActionPointCount": 3
  },
  "forbiddenContent": [
    "不得写成家长群通知",
    "不得出现各位家长、家长群、请家长",
    "不得扩展成多个独立主题",
    "不得编造具体事故或具体地名",
    "不得加入未编译动作点"
  ],
  "repairPolicy": {
    "repairScope": "compiled_action_points_only",
    "themeSwitchAllowed": false,
    "audienceSwitchAllowed": false,
    "allowedRepairTargets": [
      "selectedActionPoints",
      "weatherActionPoints",
      "localityActionPoints",
      "gradeExpressionPlan",
      "naturalParagraphPlan.closing"
    ]
  }
}
```

### 4.4 给 LLM 的任务应进一步变短

TR 最终给 LLM 的文字任务不应再复述完整业务规则，可改成中性的短任务：

```text
你是语言渲染节点。
请只根据 compiled_generation_task 生成一版正文。
不得新增动作点，不得改变受众、主题、位形、场景。
如果 compiled_generation_task 已给 lead / actionOrder / closing，请按顺序自然串成正文。
只输出 JSON：title、body、sections、metadata。
```

这样模型不再负责理解“tagCount 到底是什么”“天气是否应当出现”“属地要不要主线化”“学生口头还是家长群”，只负责把已给出的材料说顺。

## 5. 关键问题回答

### 5.1 下雨时动作点由谁选

由 DPF 按 Pack 的天气角色规则选择，不由 LLM 选择。

流程应是：

```text
verifiedDynamicFactDigest
-> Pack weatherRolePolicy
-> DPF 判断 P0/P1/P2/P3 角色
-> 选择 weatherActionPoints
-> 写入 compiled_generation_task
-> TR 只透传
-> LLM 只渲染
```

具体规则：

- P0/P1 天气风险可以成为主线或核心动作点。
- P2 天气风险只能作为背景或补充动作点，除非没有更高优先级信号。
- P3 或无天气信号时，不强行写天气。
- `dismissal_1m` 中天气最多占 1 个动作点，除非 P0/P1 明确要求天气主线。

### 5.2 属地增强由谁选

由 DPF 基于 School Pack 属地差异资产选择，不由 LLM 选择。

属地资产的正确作用方式是：

```text
region x theme x time-window
-> localityActionPoints / localitySceneBackground
```

`dismissal_1m` 第一阶段建议：

- 属地只到市级或已确认的安全地区层级。
- 未确认具体地区特征时，不编造区县、河道、道路、学校周边点名。
- 属地可增强 `selectedScene` 或补 1 个 `localityActionPoint`。
- 属地不得抢走 `lockedTheme`。

### 5.3 年级表达粒度由谁选

由 DPF 根据 Pack 的 `gradeAdaptationPolicy` 选择，LLM 只按计划改写句子难度。

示例：

| 年级带 | DPF 选择内容 | LLM 只做 |
| --- | --- | --- |
| 幼儿园 | 动作极短、依赖老师和家长承接 | 生成短句，不讲复杂原因 |
| 小学低段 | 一句一个动作，少原因 | 生成可复述的短动作句 |
| 小学高段 | 动作 + 简短原因 | 生成稍完整的自我约束句 |
| 初中 | 自我管理、同伴边界、规则原因 | 生成更清晰的责任表达 |
| 高中 | 自主判断、风险识别、同伴提醒 | 生成更克制的成熟表达 |

### 5.4 `tagCount` 语义在哪层确定

`tagCount` 语义在 Pack 规则和 DPF 编译层确定，不在 TR 或 LLM 层确定。

固定口径：

| packKind | `tagCount` 语义 | 确定层 |
| --- | --- | --- |
| `dismissal_1m` | `action_point_count` | Pack 1530 规则 + DPF generation task 编译 |
| `weekly_5m` | `theme_count` | Pack 1530 规则 + DPF module plan 编译 |
| `holiday_30m` | `theme_module_count` | Pack 1530 规则 + DPF module plan 编译 |

TR 不应再用自然语言向模型解释 `[tagCount] 表示什么`，而应直接收到：

```json
{
  "tagCountInterpretation": "action_point_count",
  "selectedActionPoints": ["...", "...", "..."],
  "maxActionPointCount": 3
}
```

### 5.5 推荐主题如何锁定到生成和 repair

主题锁定应通过同一个 `lockedTheme` 流转：

```text
PMA 识别或接收前端大类主题
-> DPF 选择 scene bundle
-> compiled_generation_task.lockedTheme
-> TR locked_contract.theme
-> first_draft
-> draft-check
-> repair_instruction.lockedTheme
-> repair
```

repair 不得重新选择主题。缺点修补只能围绕 `compiled_generation_task` 中已有动作点、天气动作点、属地动作点、段落计划进行。

### 5.6 repair 如何只补已编译动作点

repair instruction 应引用 `compiled_generation_task`，而不是重新读取业务 Prompt 主干。

建议 repair 使用：

```json
{
  "repairScope": {
    "mode": "compiled_action_points_only",
    "missingCompiledPointIds": [
      "traffic_safety.crosswalk_no_rushing"
    ],
    "allowedSourcePointIds": [
      "traffic_safety.crosswalk_no_rushing",
      "weather_safety.rain_slippery_walk_slowly",
      "traffic_safety.gate_order"
    ],
    "forbiddenOperations": [
      "add_new_theme",
      "add_uncompiled_action_point",
      "switch_audience",
      "rewrite_full_draft"
    ]
  }
}
```

如果 draft-check 发现缺少动作点，只能生成：

```text
补入 pointId=xxx 对应动作句
```

不能生成：

```text
再补一点交通安全
```

因为后者会让模型自由扩展。

## 6. 当前 business-prompt 中应迁移的自然语言硬要求

以下内容不应长期留在自然语言 Prompt 里让模型理解，应迁移成结构化规则或编译结果。

| 当前自然语言硬要求 | 目标结构字段 | 所属层 | 说明 |
| --- | --- | --- | --- |
| `[tagCount] 表示动作点数量，不表示独立主题数量` | `tagCountInterpretation: action_point_count` | Pack + DPF | LLM 不再解释 tagCount |
| `默认按3个动作点展开，最多不超过3个动作点` | `selectedActionPoints[]` + `maxActionPointCount` | DPF | DPF 直接给动作点 |
| `正文只能围绕1个当日主风险场景展开` | `selectedScene` + `lockedTheme` | DPF | LLM 不选主场景 |
| `称呼问候、场景背景、3个动作点、收束` | `naturalParagraphPlan` | DPF | LLM 只按段落计划表达 |
| `天气要自然融入内容` | `weatherActionPoints[]` + `weatherRole` | DPF | 是否写天气由 DPF 决定 |
| `属地风险要自然融入内容` | `localityActionPoints[]` + `localitySceneBackground` | DPF | 不让模型猜属地 |
| `内容只能适用于某年级学生` | `gradeExpressionPlan` | DPF | 年级粒度提前确定 |
| `像班主任在离校前面对学生提醒` | `speakingContext` + `lockedAudienceMode` | DPF | 用明确说话场景替代风格暗示 |
| `不得写成家长群转发稿` | `forbiddenContent` + post-generation gate | Pack + TR | 禁区仍可保留，但不是主驱动 |
| `不得扩成多个并列主题` | `lockedTheme` + `selectedActionPoints` + draft-check | DPF + draft-check | 用结构防止扩散 |

## 7. `weekly_5m` 扩展路线

`weekly_5m` 不应照搬 `dismissal_1m` 的单段动作点结构。它应扩展为多模块或多主题结构。

### 7.1 目标结构

```text
weekly_5m
-> 本周复盘模块
-> 周末提醒模块
-> 家校或课堂承接模块
```

### 7.2 结构化任务书字段

建议新增：

```json
{
  "lockedPackKind": "weekly_5m",
  "lockedAudienceMode": "student_oral",
  "modulePlan": [
    {
      "moduleId": "weekly_recap",
      "moduleGoal": "简短回顾本周校内安全提醒重点",
      "selectedThemes": ["fire_emergency_safety"],
      "selectedActionPoints": []
    },
    {
      "moduleId": "weekend_warning",
      "moduleGoal": "提示周末高频风险",
      "selectedThemes": ["traffic_safety", "home_safety"],
      "selectedActionPoints": []
    },
    {
      "moduleId": "school_family_or_classroom_followup",
      "moduleGoal": "按 audienceMode 选择课堂承接或家校同步",
      "selectedActionPoints": []
    }
  ],
  "naturalParagraphPlan": {
    "paragraphCount": 2,
    "moduleOrder": [
      "weekly_recap",
      "weekend_warning",
      "school_family_or_classroom_followup"
    ],
    "avoidExplicitColumnTitles": true
  }
}
```

### 7.3 关键边界

- `weekly_5m` 的 `tagCount` 表示主题数，不表示动作点数量。
- 每个主题的动作点仍由 DPF 编译。
- `student_oral` 下可以是老师对学生的周提醒，不应自然滑回家长群通知。
- `parent_group` 下才出现家长同步语气。
- `本周复盘 / 周末提醒 / 家校或课堂承接` 是模块职责，不一定要显式写成栏目标题。

## 8. `holiday_30m` 扩展路线

`holiday_30m` 是长结构专题，不应让模型一次读一堆要求后自由发挥。

### 8.1 目标结构

```text
holiday_30m
-> 风险解读
-> 主题讲解
-> 行为规范
-> 应急处置
-> 家校责任或课堂收尾
```

### 8.2 结构化任务书字段

建议新增：

```json
{
  "lockedPackKind": "holiday_30m",
  "lockedThemeModules": [
    "anti_drowning",
    "traffic_safety",
    "food_safety",
    "fire_emergency_safety",
    "network_safety"
  ],
  "longFormModulePlan": [
    {
      "moduleId": "risk_interpretation",
      "goal": "说明假期高风险情境",
      "themes": ["anti_drowning", "traffic_safety"]
    },
    {
      "moduleId": "behavior_norms",
      "goal": "列出学生能执行的行为边界",
      "compiledActionPoints": []
    },
    {
      "moduleId": "emergency_response",
      "goal": "说明遇险时先找成人、报警或联系老师",
      "compiledActionPoints": []
    },
    {
      "moduleId": "family_responsibility_or_classroom_closing",
      "goal": "按 audienceMode 选择家校承接或课堂收尾",
      "compiledActionPoints": []
    }
  ],
  "naturalParagraphPlan": {
    "paragraphCount": 4,
    "sectionMode": "module_sections",
    "allowLongForm": true
  }
}
```

### 8.3 关键边界

- `holiday_30m` 的 `tagCount` 表示主题模块数。
- DPF 必须先决定模块和每个模块的内容目标。
- LLM 不决定哪些主题进入假前专题。
- 家长责任、回执、台账等执行管理项不应全部进入正文；应由 DPF 标记哪些进入正文，哪些只留给未来执行管理模块。

## 9. 分阶段迁移建议

### 阶段 A：只做 `dismissal_1m` 打样

目标：

- 新增内部 `compiled_generation_task`。
- 只对 `dismissal_1m` 生成结构化动作点与自然段落计划。
- 保持外部 API 不变。
- 保留旧 business prompt 作为 fallback，但主路径优先结构化任务书。

建议验收：

- `student_oral + dismissal_1m + traffic_safety` 输出不再写成家长群。
- `tagCount=3/4` 不再触发多主题。
- 天气动作点只在 DPF 编译后出现。
- repair 只能补 `compiled_generation_task` 中已有动作点。

### 阶段 B：接入 draft-check 与 repair

目标：

- draft-check 从 `compiled_generation_task.selectedActionPoints` 读取检查目标。
- repair instruction 使用 pointId 修补。
- 禁止 repair 回读业务 Prompt 主干。

建议验收：

- 缺动作点时，repair 指令包含 `missingCompiledPointIds`。
- repair 不新增未编译主题。
- repair 不改变 `lockedAudienceMode`。

### 阶段 C：扩展到 `weekly_5m`

目标：

- 建立 `modulePlan`。
- 将本周复盘、周末提醒、家校或课堂承接编译成模块目标。
- 每个模块的动作点由 DPF 编译。

建议验收：

- `student_oral + weekly_5m` 可以生成面向学生的周提醒。
- `parent_group + weekly_5m` 保持家长群同步。
- 不再靠显性栏目腔完成结构。

### 阶段 D：扩展到 `holiday_30m`

目标：

- 建立 `longFormModulePlan`。
- 将风险解读、主题讲解、行为规范、应急处置、家校责任或课堂收尾拆成模块目标。
- 分阶段生成时，每个阶段只渲染当前模块。

建议验收：

- 30 分钟长稿不再靠一段自然语言提示驱动。
- 模块缺失能被 draft-check 精准定位。
- repair 只补缺失模块或缺失动作点。

## 10. 避免影响当前可用链路的兼容策略

| 风险 | 兼容策略 |
| --- | --- |
| 结构化任务书初期不完整 | 只在 `dismissal_1m` 开启，其他位形继续旧路径 |
| DPF 动作点选择不稳定 | 保留旧 required points 作为只读候选源，但生成主路径用已选动作点 |
| draft-check 与旧检查并存 | 先增加 `compiledTaskCheck`，不立即删除旧检查 |
| repair 仍依赖旧 promptLines | 第一阶段只禁止 `dismissal_1m` repair 回读原始 promptLines |
| 真实链路回归 | 使用 feature flag，例如 `compiledGenerationTaskEnabled.dismissal_1m=true` |
| Pack 资产不足 | 先覆盖交通、防溺水、消防、食品、欺凌等已稳定主题，再逐步扩 |

## 11. 对 Ampere 的最小实施清单

1. 在 School Pack 侧定义 `compiled_generation_task` 内部结构，不改外部 API。
2. 在 DPF 中为 `dismissal_1m` 编译：
   - `lockedTheme`
   - `lockedAudienceMode`
   - `appellation`
   - `speakingContext`
   - `selectedScene`
   - `selectedActionPoints`
   - `weatherActionPoints`
   - `localityActionPoints`
   - `gradeExpressionPlan`
   - `naturalParagraphPlan`
   - `outputContract`
   - `forbiddenContent`
3. 让 TR first_draft 优先消费 `compiled_generation_task`，并把自然语言业务主干降为 fallback 或参考。
4. 让 draft-check 读取 `selectedActionPoints / weatherActionPoints / localityActionPoints` 做命中判断。
5. 让 repair instruction 只输出缺失的 compiled pointId，不再给泛化修补建议。
6. 给 `student_oral + dismissal_1m` 增加专项测试：
   - 输入无 parent-facing token。
   - 输出必须使用学生口头称呼。
   - 输出不得出现家长群语气。
   - 动作点必须来自任务书。
7. 通过 `dismissal_1m` 后，再按同一模式扩展 `weekly_5m` 的 `modulePlan`。
8. 最后扩展 `holiday_30m` 的 `longFormModulePlan`。

## 12. 结论

School 生成不能继续主要依赖“让模型读懂自然语言硬规则”。下一阶段应先用 `dismissal_1m` 打样：由 Pack 定义规则，由 DPF 编译主题、场景、动作点、天气、属地、年级和段落计划；TR 只执行通用 Prompt Contract；LLM 只把已编译任务渲染成自然语言。这样才能真正把 School 业务语义留在 `packs/school-safety/**`，同时避免继续污染 TAD OS 主链。
