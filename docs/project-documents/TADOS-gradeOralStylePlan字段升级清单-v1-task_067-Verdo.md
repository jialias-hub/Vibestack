# TADOS-gradeOralStylePlan 字段升级清单 v1

- 任务编号：task_067
- 角色：Verdo
- 时间：2026-04-24
- 任务线：School API 交付保障线
- 问题类型：Pack 合同升级清单
- 层级归属：`Pack grade oral style contract` + `DPF compiledGenerationTaskPlan` + `TR draft-checker`
- 是否直接改代码：否
- 是否允许把 School 话术写进主链：否

## 1. 本轮为什么做

`task_066` 已经裁定：1530 学生向内容的学段差异，必须主要通过句长、动作粒度、风险解释深度、修辞装置边界来实现，不能继续靠语气词堆砌。

因此，下一步不是“多给几句更自然的话”，而是把 `gradeOralStylePlan` 升级成可编译、可检查、可追溯的正式对象。

本轮只回答四件事：

1. 哪些字段是必须字段
2. 哪些字段可以后补
3. 每个字段是什么意思
4. 哪些字段只约束风格边界，哪些字段还能参与检查

## 2. 本轮不做什么

- 不改 `request-compiler`
- 不改 `draft-checker`
- 不新增 Pack 文案样例
- 不讨论具体句子写法

## 3. 与主线的关系

- `Pack` 负责定义学段口语风格字段
- `DPF` 负责把字段编译进 `compiledGenerationTaskPlan.gradeOralStylePlan`
- `TR` 只能读取这些结构字段做通用检查

主链不能自己发明“小学低段该怎么说”，也不能继续从老的关键词或旧话术里猜风格。

## 4. 当前现状与命名口径

当前 `request-compiler` 已有的 `gradeOralStylePlan` 主要字段是：

- `schemaVersion`
- `gradeBand`
- `negativeCommandPolicy`
- `repetitionPolicy`
- `sceneOpeningPolicy`
- `oralTone`
- `sentenceRhythm`
- `allowedExpressionDevices`
- `discouragedExpressionDevices`

问题是：

1. 多数字段还是“描述型”，不是“可执行合同型”
2. 尚未覆盖 `professionalBoundary / particleTolerance / forbiddenCasualizers` 等关键边界
3. 现有命名里还有 `primary_mid / junior / senior` 等遗留值

本轮正式口径：

- 1530 新合同目标学段值统一使用：
  - `kindergarten`
  - `primary_low`
  - `primary_high`
  - `junior_high`
  - `senior_high`
- 当前实现中的 `primary_mid / junior / senior` 只能视为编译期遗留映射，不应继续作为新合同正式命名扩散

## 5. 字段分层总表

### 5.1 必须字段

以下字段属于 `gradeOralStylePlan v2` 的最小必备集合。

| 字段 | 含义 | 只约束风格边界 | 可参与检查 |
| --- | --- | --- | --- |
| `schemaVersion` | 当前合同版本 | 是 | 否 |
| `gradeBand` | 学段枚举 | 否 | 是 |
| `oralTone` | 该学段整体口头风格目标 | 是 | 否 |
| `professionalBoundary` | 教师宣讲的专业边界定义 | 是 | 是 |
| `teacherRoleBoundary` | 明确是“老师在学校对学生讲”，不是家长哄娃或聊天口播 | 是 | 是 |
| `allowedSentenceLengthRange` | 允许的句长范围 | 是 | 是 |
| `sentenceRhythm` | 节奏类型，如短句优先、短中句混合 | 是 | 否 |
| `actionGranularity` | 动作表达粒度 | 是 | 否 |
| `riskExplanationDepth` | 风险解释允许到什么深度 | 是 | 否 |
| `allowedRhetoricalDevices` | 允许的修辞装置 | 是 | 否 |
| `forbiddenToneDevices` | 禁止的语气装置 | 是 | 是 |
| `discouragedExpressionDevices` | 不鼓励但不一定一票否决的装置 | 是 | 是 |
| `forbiddenCasualizers` | 明确禁止的轻浮口语化器件 | 是 | 是 |
| `particleTolerance` | 是否允许句尾助词、允许到什么程度 | 是 | 是 |
| `maxParticlesPer100Chars` | 每百字句尾助词上限 | 否 | 是 |
| `maxConsecutiveParticleSentences` | 连续带句尾助词句子的上限 | 否 | 是 |
| `particleForbiddenZones` | 哪些句位禁止出现句尾助词 | 是 | 是 |
| `allowedWarmthLevel` | 允许的亲切程度范围 | 是 | 否 |
| `negativeCommandPolicy` | 否定命令句的密度控制 | 否 | 是 |
| `repetitionPolicy` | 重复动作语义的合并策略 | 否 | 是 |
| `source` | 来源追踪，说明该计划由哪个编译工件产生 | 否 | 是 |

### 5.2 可后补字段

以下字段不阻断第一阶段上线，但建议在第二阶段补齐。

| 字段 | 含义 | 只约束风格边界 | 可参与检查 |
| --- | --- | --- | --- |
| `exampleParaphraseHints` | 离线释义提示，只用于作者理解，不进主链默认正文 | 是 | 否 |
| `transitionPreference` | 偏好的句间承接方式 | 是 | 否 |
| `sceneSpecificToneOverrides` | 特定场景对学段口气的额外收紧 | 是 | 是 |
| `closingStyleBoundary` | 总结句的风格边界 | 是 | 是 |
| `openingStyleBoundary` | 开头句的风格边界 | 是 | 是 |
| `repairTighteningPolicy` | repair 时允许收紧到什么程度 | 是 | 是 |
| `audienceSecondaryConstraints` | 对 `student_announcement / oral_only` 的次级差异 | 是 | 是 |
| `lexicalComplexityWindow` | 词汇复杂度窗口 | 是 | 否 |
| `reasoningStepCeiling` | 单段允许的推理步数上限 | 是 | 否 |
| `nonGoalSignals` | 明确说明“本学段不追求什么效果” | 是 | 否 |

## 6. 字段含义说明

### 6.1 身份与追踪字段

#### `schemaVersion`

- 是什么：`gradeOralStylePlan` 的结构版本
- 不是什么：学段本身，也不是运行时逻辑分支
- 谁负责产生：Pack / DPF
- 谁负责消费：TR、测试、trace
- 谁不能写：模型

#### `gradeBand`

- 是什么：学段枚举值
- 不是什么：模糊标签或自然语言描述
- 谁负责产生：Pack / DPF
- 谁负责消费：TR 检查层、prompt 约束层
- 谁不能写：TR 不能在运行时自己猜一个新值

#### `source`

- 是什么：说明当前计划来自哪个编译对象和路径
- 不是什么：用户可见文案
- 谁负责产生：DPF
- 谁负责消费：trace、调试、验收
- 谁不能写：模型

### 6.2 风格目标字段

#### `oralTone`

- 是什么：整体口头风格目标标签，如“温和、清楚、克制”
- 不是什么：可照抄的正文句
- 作用：帮助 prompt 与 repair 对齐整体风格目标
- 类型：只约束风格边界

#### `sentenceRhythm`

- 是什么：句子节奏形态，如短句优先、短中句混合
- 不是什么：具体句式模板
- 作用：约束“节奏感”而不是生成固定句子
- 类型：只约束风格边界

#### `actionGranularity`

- 是什么：动作表达细度，例如“单动作优先”“动作+简单原因”
- 不是什么：动作点内容本身
- 作用：决定学段差异应落在表达粒度，而不是换主题
- 类型：只约束风格边界

#### `riskExplanationDepth`

- 是什么：该学段允许解释到什么深度
- 不是什么：具体风险判断结论
- 作用：限制说理程度，避免低段过深或高段过浅
- 类型：只约束风格边界

#### `allowedWarmthLevel`

- 是什么：允许的亲切度上限，例如 `gentle_restrained`
- 不是什么：允许卖萌
- 作用：保证“温和”不滑向“哄劝”
- 类型：只约束风格边界

### 6.3 专业边界字段

#### `professionalBoundary`

- 是什么：该学段文本必须保持的专业稳定感边界
- 不是什么：越正式越好，也不是通知腔
- 作用：给 TR 一个通用“过界”判断依据
- 类型：风格边界 + 可参与检查

#### `teacherRoleBoundary`

- 是什么：明确说话者角色是“老师在学校对学生讲”
- 不是什么：家长群、亲子对话、短视频口播
- 作用：阻止 repair 把文本写成不合场景的口气
- 类型：风格边界 + 可参与检查

### 6.4 装置边界字段

#### `allowedRhetoricalDevices`

- 是什么：允许出现的修辞装置类型
- 不是什么：推荐照抄话术
- 作用：告诉实现方“哪些方式可以用”
- 类型：只约束风格边界

#### `forbiddenToneDevices`

- 是什么：一旦命中就应判风险的语气装置，如 `cute_trailing_particle`、`coaxing_teacher_tone`
- 不是什么：业务主题词
- 作用：可直接参与检查
- 类型：风格边界 + 可参与检查

#### `discouragedExpressionDevices`

- 是什么：不鼓励使用，但未必一票否决的装置
- 不是什么：完全自由的风格偏好
- 作用：适合 `light_repair` 收紧
- 类型：风格边界 + 可参与检查

#### `forbiddenCasualizers`

- 是什么：明确禁止的轻浮化器件，如拖尾式助词、哄劝过场词、撒娇式软化
- 不是什么：具体 School 句子黑名单
- 作用：作为通用风格检查入口
- 类型：风格边界 + 可参与检查

### 6.5 语气助词治理字段

#### `particleTolerance`

- 是什么：句尾助词整体容忍等级，如 `none / very_low / low`
- 不是什么：单词白名单
- 作用：给 prompt 与 checker 一个明确总量边界
- 类型：风格边界 + 可参与检查

#### `maxParticlesPer100Chars`

- 是什么：每百字最大句尾助词数量
- 不是什么：建议数量
- 作用：直接参与 `oralParticleOverdensityDetected`
- 类型：可参与检查

#### `maxConsecutiveParticleSentences`

- 是什么：连续带句尾助词句子的上限
- 不是什么：连续出现次数建议
- 作用：直接参与“连续助词句”检查
- 类型：可参与检查

#### `particleForbiddenZones`

- 是什么：禁止出现句尾助词的位置集合
- 建议取值：`title`、`opening`、`closing`、`risk_boundary_sentence`、`prohibition_sentence`
- 作用：直接参与检查
- 类型：风格边界 + 可参与检查

### 6.6 结构治理字段

#### `negativeCommandPolicy`

- 是什么：否定命令句密度治理
- 不是什么：主题动作点
- 作用：避免文本全是“不要、不能、别”
- 类型：可参与检查

#### `repetitionPolicy`

- 是什么：重复动作语义治理
- 不是什么：内容删减策略
- 作用：防止反复说同一个边界
- 类型：可参与检查

## 7. 必须字段与可后补字段的实施优先级

### 7.1 第一阶段必须上线

这些字段一旦缺失，就无法稳定判断“自然但专业”：

- `schemaVersion`
- `gradeBand`
- `oralTone`
- `professionalBoundary`
- `teacherRoleBoundary`
- `allowedSentenceLengthRange`
- `sentenceRhythm`
- `actionGranularity`
- `riskExplanationDepth`
- `allowedRhetoricalDevices`
- `forbiddenToneDevices`
- `discouragedExpressionDevices`
- `forbiddenCasualizers`
- `particleTolerance`
- `maxParticlesPer100Chars`
- `maxConsecutiveParticleSentences`
- `particleForbiddenZones`
- `allowedWarmthLevel`
- `negativeCommandPolicy`
- `repetitionPolicy`
- `source`

### 7.2 第二阶段再补

这些字段对风格完善很有帮助，但不阻断第一阶段：

- `exampleParaphraseHints`
- `transitionPreference`
- `sceneSpecificToneOverrides`
- `closingStyleBoundary`
- `openingStyleBoundary`
- `repairTighteningPolicy`
- `audienceSecondaryConstraints`
- `lexicalComplexityWindow`
- `reasoningStepCeiling`
- `nonGoalSignals`

## 8. 五个学段的最小字段样例

以下样例是字段对象样例，不是可直接抄入正文的模板。

### 8.1 幼儿园

```json
{
  "schemaVersion": "school_safety_grade_oral_style_plan_v2",
  "gradeBand": "kindergarten",
  "oralTone": "gentle_short_concrete_teacher_talk",
  "professionalBoundary": "warm_but_not_coaxing",
  "teacherRoleBoundary": "teacher_to_students_in_school",
  "allowedSentenceLengthRange": { "minChars": 8, "maxChars": 18 },
  "sentenceRhythm": "very_short_single_action_first",
  "actionGranularity": "single_visible_action",
  "riskExplanationDepth": "minimal_concrete_action_first",
  "allowedRhetoricalDevices": ["gentle_repetition", "sequence_prompt"],
  "forbiddenToneDevices": ["cute_trailing_particle", "baby_talk", "chatty_aside"],
  "discouragedExpressionDevices": ["soft_rhyme_optional"],
  "forbiddenCasualizers": ["ha_particle", "coaxing_drag_tail"],
  "particleTolerance": "very_low",
  "maxParticlesPer100Chars": 2,
  "maxConsecutiveParticleSentences": 1,
  "particleForbiddenZones": ["title", "opening", "closing", "risk_boundary_sentence"],
  "allowedWarmthLevel": "gentle_restrained",
  "negativeCommandPolicy": {
    "maxConsecutiveNegativeCommands": 2,
    "preferPositiveActionRewrite": true
  },
  "repetitionPolicy": {
    "mergeSimilarActionSemantics": true
  },
  "source": {
    "artifact": "teacherSpeechContracts1530",
    "path": "pde.gradeToneContracts1530.byGradeBand.kindergarten"
  }
}
```

### 8.2 小学低段

```json
{
  "schemaVersion": "school_safety_grade_oral_style_plan_v2",
  "gradeBand": "primary_low",
  "oralTone": "warm_clear_low_primary_teacher_talk",
  "professionalBoundary": "kind_but_steady_not_cute",
  "teacherRoleBoundary": "teacher_to_students_in_school",
  "allowedSentenceLengthRange": { "minChars": 10, "maxChars": 22 },
  "sentenceRhythm": "short_concrete_with_clear_order",
  "actionGranularity": "action_first_plus_light_reason",
  "riskExplanationDepth": "light_reason_after_action",
  "allowedRhetoricalDevices": ["brief_parallelism", "sequence_prompt"],
  "forbiddenToneDevices": ["cute_trailing_particle", "coaxing_teacher_tone", "chatty_aside"],
  "discouragedExpressionDevices": ["official_notice_tone", "dense_negative_commands"],
  "forbiddenCasualizers": ["ha_particle", "remember_dear_style", "drag_tail_softener"],
  "particleTolerance": "low",
  "maxParticlesPer100Chars": 1,
  "maxConsecutiveParticleSentences": 1,
  "particleForbiddenZones": ["title", "opening", "closing", "prohibition_sentence"],
  "allowedWarmthLevel": "warm_restrained",
  "negativeCommandPolicy": {
    "maxConsecutiveNegativeCommands": 2,
    "preferPositiveActionRewrite": true
  },
  "repetitionPolicy": {
    "mergeSimilarActionSemantics": true
  },
  "source": {
    "artifact": "teacherSpeechContracts1530",
    "path": "pde.gradeToneContracts1530.byGradeBand.primary_low"
  }
}
```

### 8.3 小学高段

```json
{
  "schemaVersion": "school_safety_grade_oral_style_plan_v2",
  "gradeBand": "primary_high",
  "oralTone": "clear_direct_upper_primary_teacher_talk",
  "professionalBoundary": "clear_but_not_infantilized",
  "teacherRoleBoundary": "teacher_to_students_in_school",
  "allowedSentenceLengthRange": { "minChars": 12, "maxChars": 28 },
  "sentenceRhythm": "short_to_medium_action_order",
  "actionGranularity": "action_with_simple_reason",
  "riskExplanationDepth": "simple_reason_allowed",
  "allowedRhetoricalDevices": ["brief_memory_phrase", "teacher_prompt_question"],
  "forbiddenToneDevices": ["cute_trailing_particle", "songlike_rhyme", "coaxing_teacher_tone"],
  "discouragedExpressionDevices": ["over_childish_wording", "official_notice_tone"],
  "forbiddenCasualizers": ["ha_particle", "too_sugary_softener"],
  "particleTolerance": "very_low",
  "maxParticlesPer100Chars": 1,
  "maxConsecutiveParticleSentences": 1,
  "particleForbiddenZones": ["title", "opening", "closing", "risk_boundary_sentence", "prohibition_sentence"],
  "allowedWarmthLevel": "neutral_warm",
  "negativeCommandPolicy": {
    "maxConsecutiveNegativeCommands": 2,
    "preferPositiveActionRewrite": true
  },
  "repetitionPolicy": {
    "mergeSimilarActionSemantics": true
  },
  "source": {
    "artifact": "teacherSpeechContracts1530",
    "path": "pde.gradeToneContracts1530.byGradeBand.primary_high"
  }
}
```

### 8.4 初中

```json
{
  "schemaVersion": "school_safety_grade_oral_style_plan_v2",
  "gradeBand": "junior_high",
  "oralTone": "respectful_concise_teacher_talk",
  "professionalBoundary": "respectful_clear_not_coaxing",
  "teacherRoleBoundary": "teacher_to_students_in_school",
  "allowedSentenceLengthRange": { "minChars": 12, "maxChars": 30 },
  "sentenceRhythm": "concise_with_boundary_and_consequence",
  "actionGranularity": "boundary_and_consequence",
  "riskExplanationDepth": "boundary_and_consequence_allowed",
  "allowedRhetoricalDevices": ["risk_judgment_prompt", "peer_boundary_reminder"],
  "forbiddenToneDevices": ["cute_trailing_particle", "baby_talk", "homeroom_coaxing_tone"],
  "discouragedExpressionDevices": ["songlike_rhyme", "official_notice_tone"],
  "forbiddenCasualizers": ["ha_particle", "cute_drag_tail"],
  "particleTolerance": "none",
  "maxParticlesPer100Chars": 0,
  "maxConsecutiveParticleSentences": 0,
  "particleForbiddenZones": ["title", "opening", "closing", "risk_boundary_sentence", "prohibition_sentence"],
  "allowedWarmthLevel": "respectful_neutral",
  "negativeCommandPolicy": {
    "maxConsecutiveNegativeCommands": 3,
    "preferPositiveActionRewrite": true
  },
  "repetitionPolicy": {
    "mergeSimilarActionSemantics": true
  },
  "source": {
    "artifact": "teacherSpeechContracts1530",
    "path": "pde.gradeToneContracts1530.byGradeBand.junior_high"
  }
}
```

### 8.5 高中

```json
{
  "schemaVersion": "school_safety_grade_oral_style_plan_v2",
  "gradeBand": "senior_high",
  "oralTone": "mature_concise_responsibility_talk",
  "professionalBoundary": "mature_restrained_responsibility_oriented",
  "teacherRoleBoundary": "teacher_to_students_in_school",
  "allowedSentenceLengthRange": { "minChars": 12, "maxChars": 32 },
  "sentenceRhythm": "compact_with_self_management_boundary",
  "actionGranularity": "judgment_and_self_management",
  "riskExplanationDepth": "self_management_and_responsibility",
  "allowedRhetoricalDevices": ["self_judgment_prompt", "responsibility_boundary"],
  "forbiddenToneDevices": ["cute_trailing_particle", "baby_talk", "chatty_aside"],
  "discouragedExpressionDevices": ["songlike_rhyme", "over_repetitive_commands"],
  "forbiddenCasualizers": ["ha_particle", "coaxing_drag_tail"],
  "particleTolerance": "none",
  "maxParticlesPer100Chars": 0,
  "maxConsecutiveParticleSentences": 0,
  "particleForbiddenZones": ["title", "opening", "closing", "risk_boundary_sentence", "prohibition_sentence"],
  "allowedWarmthLevel": "restrained",
  "negativeCommandPolicy": {
    "maxConsecutiveNegativeCommands": 3,
    "preferPositiveActionRewrite": true
  },
  "repetitionPolicy": {
    "mergeSimilarActionSemantics": true
  },
  "source": {
    "artifact": "teacherSpeechContracts1530",
    "path": "pde.gradeToneContracts1530.byGradeBand.senior_high"
  }
}
```

## 9. 哪些字段只约束风格边界，哪些字段能参与检查

### 9.1 只约束风格边界

这些字段主要用于 prompt 组织和 repair 收紧，不适合作为硬判据：

- `oralTone`
- `sentenceRhythm`
- `actionGranularity`
- `riskExplanationDepth`
- `allowedRhetoricalDevices`
- `allowedWarmthLevel`
- `transitionPreference`
- `lexicalComplexityWindow`
- `reasoningStepCeiling`
- `nonGoalSignals`

### 9.2 可参与检查

这些字段应直接进入 `draft-checker` 通用执行层：

- `gradeBand`
- `professionalBoundary`
- `teacherRoleBoundary`
- `allowedSentenceLengthRange`
- `forbiddenToneDevices`
- `discouragedExpressionDevices`
- `forbiddenCasualizers`
- `particleTolerance`
- `maxParticlesPer100Chars`
- `maxConsecutiveParticleSentences`
- `particleForbiddenZones`
- `negativeCommandPolicy`
- `repetitionPolicy`
- `sceneSpecificToneOverrides`
- `openingStyleBoundary`
- `closingStyleBoundary`
- `repairTighteningPolicy`
- `source`

## 10. 给 Ampere 的最小实施清单

### 10.1 Pack 侧先补

1. 把 `gradeOralStylePlan` 版本升级到 `v2`
2. 先补齐必须字段，不要先做可后补字段
3. 1530 正式学段命名统一为：
   - `kindergarten`
   - `primary_low`
   - `primary_high`
   - `junior_high`
   - `senior_high`
4. 保留旧值映射层，但不要让旧值继续作为新合同正式输出

### 10.2 TR 侧后续可直接读取

优先接以下检查入口：

- `particleTolerance`
- `maxParticlesPer100Chars`
- `maxConsecutiveParticleSentences`
- `particleForbiddenZones`
- `forbiddenToneDevices`
- `forbiddenCasualizers`
- `professionalBoundary`
- `teacherRoleBoundary`

### 10.3 第一批验收样本

- 幼儿园：极短句、无哄睡感、无 `哈`
- 小学低段：短句、动作清楚、无“记好呀/别乱跑哈”
- 小学高段：更直接、少幼态
- 初中：尊重、简洁、零句尾助词
- 高中：成熟、克制、责任导向

## 11. 最终口径

1. `gradeOralStylePlan` 必须从“描述型对象”升级为“可编译、可检查的正式合同对象”。
2. 第一阶段先补必须字段，尤其是专业边界、助词治理和轻浮口语化边界。
3. 风格差异必须由结构字段表达，不得由主链去猜，也不得继续靠旧话术或表层语气词实现。
