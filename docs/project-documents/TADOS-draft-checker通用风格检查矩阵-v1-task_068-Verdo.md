# TADOS-draft-checker 通用风格检查矩阵 v1

- 任务编号：task_068
- 角色：Verdo
- 时间：2026-04-24
- 任务线：School API 交付保障线
- 问题类型：TR 通用检查治理
- 层级归属：`TR draft-checker` + `Pack gradeOralStylePlan`
- 是否直接改代码：否
- 是否允许把 School 话术写进主链：否

## 1. 本轮为什么做

`task_066` 已经固定了 1530 学生向内容的专业边界，`task_067` 又把 `gradeOralStylePlan` 需要的结构字段拆清楚了。

下一步必须解决的问题是：

- `draft-checker` 到底检查哪些风格问题
- 每类问题严重到什么程度
- 哪些只是提醒
- 哪些会阻断直接通过
- 哪些允许走 `light_repair`

如果这一步不说清楚，后续实现就会在两个极端之间来回摆：

1. 风格问题一律不管，廉价口语化继续漏过
2. 风格问题一律拦死，正常自然表达也会被误杀

## 2. 本轮不做什么

- 不改 `draft-checker` 代码
- 不新增 School 主题话术
- 不把具体样句做成主链模板
- 不讨论业务动作点是否覆盖

本轮只定义“通用风格检查矩阵”。

## 3. 与主线的关系

- `Pack` 负责提供 `gradeOralStylePlan`
- `TR draft-checker` 只执行通用风格规则
- 风格问题必须和主题问题分开

主链要保持 `pack-neutral`，意味着：

1. `draft-checker` 可以检查句尾助词密度、角色边界、轻浮口气、重复命令、过密清单腔
2. `draft-checker` 不能检查“交通安全是不是该说斑马线”“食品安全是不是该说三无”
3. `draft-checker` 不能把 School 业务句硬编码回 `modules/tr/*`

## 4. 对象定义

### 4.1 通用风格 issue

是什么：

- 面向表达方式、语气边界、角色边界、节奏边界的检查项

不是什么：

- 主题语义检查
- 事实准入检查
- 动作点覆盖检查

谁负责产生：

- `draft-checker`

谁负责提供判断依据：

- `gradeOralStylePlan`

谁负责路由：

- `TR` 根据 issue 类型决定：
  - 只告警
  - 阻断直接通过
  - 允许 `light_repair`
  - 必要时升级到 `restricted_partial_repair`

### 4.2 阻断

本轮“阻断”的含义固定为：

> 阻断直接交付通过，不等于阻断首稿存在，也不等于一律重跑 heavy repair。

### 4.3 误杀边界

“误杀边界”是指：

- 哪些情况下不能因为局部现象就判问题
- 哪些情况只能降级成告警
- 哪些情况需要等更多合同字段到位后再启用

## 5. 一句总裁决

> draft-checker 的通用风格检查，只能消费 `gradeOralStylePlan` 的结构字段和语言层通用特征，不得消费 School 主题语义、业务样句、旧模板正文或人工推荐话术。

## 6. 检查矩阵 v1

### 6.1 现有 issue type：保留并归位

| issueType | 定义 | 触发条件 | 严重级别 | 误杀边界 | 处理方式 | 可用字段 | pack-neutral 说明 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `tooManyNegativeCommandsDetected` | 连续否定命令过密，文本更像训诫条款 | 任一句中否定命令数量 `>` `negativeCommandPolicy.maxConsecutiveNegativeCommands` | `P2`，若连续命中 2 句及以上可升 `P1` | 短文本、动作本身确需双重禁止、immutable 片段不计入 | 默认只告警；不阻断首稿；允许 `light_repair` | `negativeCommandPolicy` | 只看否定命令密度，不看业务主题 |
| `duplicatedActionSemanticsDetected` | 同一动作语义重复过多，听感变重 | 同一语义家族重复次数超 `repetitionPolicy` 上限 | `P2` | 不因两次合理重申触发；结尾总结不额外算重复 | 默认只告警；不阻断；允许 `light_repair` | `repetitionPolicy` | 只看重复模式，不判断具体主题 |
| `stiffChecklistToneDetected` | 文本像短条款堆叠，缺连续口头节奏 | 短句清单化比例超过阈值，且缺自然承接 | `P1` | 段落本身极短、位形要求极短时只告警；不因 2 句短句直接触发 | 阻断直接通过；允许 `light_repair` | `allowedSentenceLengthRange`、`sentenceRhythm`、`allowedWarmthLevel` | 只看结构和节奏，不看 School 内容 |
| `ageInappropriateToneDetected` | 学段明显不匹配，如高学段过幼、低学段过制度化 | 命中与当前 `gradeBand` 冲突的明显表达装置 | `P1` | 必须依赖 `gradeBand + professionalBoundary`，不能靠少量主观词感 | 阻断直接通过；允许 `light_repair` | `gradeBand`、`professionalBoundary`、`teacherRoleBoundary`、`forbiddenToneDevices` | 不允许写入 School 特定句库，只能用装置类别 |
| `gradeOralStyleMismatchDetected` | 文本和已编译学段风格窗口不一致 | 命中 `discouragedExpressionDevices` 且与 `oralTone / sentenceRhythm` 方向冲突 | `P1` | 只因单个词不触发；需要“装置 + 节奏或角色偏移”共同成立 | 阻断直接通过；允许 `light_repair` | `oralTone`、`sentenceRhythm`、`discouragedExpressionDevices`、`teacherRoleBoundary` | 只能基于通用风格装置，不可写主题话术 |

### 6.2 新增 issue type：必须进入 v1

| issueType | 定义 | 触发条件 | 严重级别 | 误杀边界 | 处理方式 | 可用字段 | pack-neutral 说明 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `oralParticleOverdensityDetected` | 句尾助词密度过高，口语感主要靠拖尾形成 | 每百字句尾助词数 `>` `maxParticlesPer100Chars` | `P1`，若仅超 1 次且全文很短可降 `P2` | 长度 `< 60` 字只告警；引用、immutable 片段不计；不统计标题内固定格式符号 | 阻断直接通过；允许 `light_repair` | `particleTolerance`、`maxParticlesPer100Chars` | 助词属于语言层通用特征，不是 School 语义 |
| `consecutiveParticleSentenceDetected` | 连续多个句子依赖句尾助词制造口语感 | 连续带句尾助词句数 `>` `maxConsecutiveParticleSentences` | `P1` | 单次偶发不触发；问句中的 `呢` 需按真实提问句单独排除 | 阻断直接通过；允许 `light_repair` | `particleTolerance`、`maxConsecutiveParticleSentences` | 只看句法拖尾，不看业务内容 |
| `particleForbiddenZoneBreachDetected` | 句尾助词出现在禁止区域 | `title / opening / closing / risk_boundary_sentence / prohibition_sentence` 命中句尾助词 | `P1`，若标题或总结句命中可升 `P0` | 只有真正句尾装置才计；不因为正文中部普通语气词误判 | 阻断直接通过；允许 `light_repair`；标题/总结句命中时不建议继续自动修 | `particleForbiddenZones`、`teacherRoleBoundary` | 只看结构区位，不看 School 主题 |
| `infantilizedTeacherToneDetected` | 教师对学生的正式提醒被写成幼态、卖萌、哄劝口吻 | 命中 `forbiddenToneDevices` 或 `forbiddenCasualizers` 中的幼态/哄劝类别 | `P1`，若全段持续幼态可升 `P0` | 小学低段和幼儿园也不能因“温和”被误判；必须命中明确装置类别 | 阻断直接通过；局部句子允许 `light_repair`；全段角色滑移时不建议仅 light | `forbiddenToneDevices`、`forbiddenCasualizers`、`allowedWarmthLevel`、`gradeBand` | 只能检查“装置类别”，不能写“小脚步/记好呀”这类 School 句库 |
| `teacherSpeechProfessionalBoundaryBreach` | 文本已偏离“老师在学校对学生讲”的专业边界 | 与 `teacherRoleBoundary / professionalBoundary` 冲突，如明显聊天腔、家长哄娃腔、短视频口播腔 | 基线 `P1`，若 opening + closing 同时越界或全段持续越界则 `P0` | 不能因单句温和提醒直接触发；需要角色边界显著偏移 | 阻断直接通过；局部偏移可 `light_repair`；整段越界建议 `restricted_partial_repair` | `professionalBoundary`、`teacherRoleBoundary`、`allowedWarmthLevel` | 角色边界是通用机制，不是 School 主题 |
| `gradeOralProfessionalMismatchDetected` | 学段风格和专业边界同时错位 | `gradeBand` 与 `professionalBoundary`、`allowedSentenceLengthRange`、`forbiddenToneDevices` 的组合条件同时冲突 | `P1` | 仅一项轻微超界不触发；需要“句长/语气/角色”至少两项共同偏离 | 阻断直接通过；允许 `light_repair` | `gradeBand`、`allowedSentenceLengthRange`、`professionalBoundary`、`forbiddenToneDevices` | 只消费结构字段，不消费主题动作语义 |

## 7. 处理规则总表

### 7.1 只告警，不阻断

默认只告警的 issue：

- `tooManyNegativeCommandsDetected`
- `duplicatedActionSemanticsDetected`

原因：

- 它们影响听感和自然度，但不一定破坏教师角色边界
- 首稿在 School API 交付标准下仍可能可用

### 7.2 阻断直接通过，但允许 light_repair

默认阻断直接通过，并允许 `light_repair` 的 issue：

- `stiffChecklistToneDetected`
- `ageInappropriateToneDetected`
- `gradeOralStyleMismatchDetected`
- `oralParticleOverdensityDetected`
- `consecutiveParticleSentenceDetected`
- `particleForbiddenZoneBreachDetected`
- `infantilizedTeacherToneDetected`
- `gradeOralProfessionalMismatchDetected`

原因：

- 这些问题已经会直接影响“自然但专业”的交付质量
- 但多数仍属于局部风格修补，不必直接上 heavy repair

### 7.3 阻断直接通过，且不应默认 light_repair

以下情况应优先考虑 `restricted_partial_repair` 或显式失败，而不是默认 `light_repair`：

- `teacherSpeechProfessionalBoundaryBreach`
  - 当 opening 与 closing 同时越界
  - 或整段都滑向家长哄娃 / 聊天口播 / 轻浮拖尾
- `infantilizedTeacherToneDetected`
  - 当幼态化不是局部词，而是整段口气
- `particleForbiddenZoneBreachDetected`
  - 当标题和总结句同时命中禁区

原因：

- 这类问题说明不是改一两句能收回来的局部瑕疵

## 8. 误杀边界总规则

所有通用风格检查都必须遵守以下误杀边界：

1. 不得因单个词、单个助词、单个短句就直接判整段失败
2. 不得把 Pack 未提供的风格合同字段用主链默认值补齐
3. 不得把主题词、动作点词、旧模板话术当作风格证据
4. 对于长度明显不足的文本，密度类问题只能先降级为告警
5. immutable 片段、标题结构符、受锁定合同约束的不可改写片段，不得计入自由风格违规统计
6. 如果 `gradeOralStylePlan` 缺少必要字段，对应检查项不得假定默认通过，也不得假定默认失败；应显式诊断为合同不足

## 9. 哪些字段来自 gradeOralStylePlan

### 9.1 核心输入字段

以下字段是风格矩阵 v1 的直接输入：

- `gradeBand`
- `oralTone`
- `professionalBoundary`
- `teacherRoleBoundary`
- `allowedSentenceLengthRange`
- `sentenceRhythm`
- `allowedWarmthLevel`
- `forbiddenToneDevices`
- `discouragedExpressionDevices`
- `forbiddenCasualizers`
- `particleTolerance`
- `maxParticlesPer100Chars`
- `maxConsecutiveParticleSentences`
- `particleForbiddenZones`
- `negativeCommandPolicy`
- `repetitionPolicy`
- `source`

### 9.2 非直接输入，但可后续接入

- `openingStyleBoundary`
- `closingStyleBoundary`
- `sceneSpecificToneOverrides`
- `repairTighteningPolicy`
- `audienceSecondaryConstraints`

## 10. 哪些必须保持 pack-neutral

以下内容必须保持 `pack-neutral`：

### 10.1 必须在主链保留为通用机制

- issue 类型本身
- 严重级别和升级规则
- 统计逻辑：
  - 句尾助词密度
  - 连续助词句
  - 句长窗口
  - 禁区位置
  - 否定命令密度
  - 重复动作语义密度
- “只告警 / 阻断 / light_repair / restricted_partial_repair” 的路由规则

### 10.2 必须由 Pack 提供，不能回写主链

- 什么算幼态化装置
- 什么算哄劝腔
- 什么算不鼓励的装置
- 各学段允许的亲切程度
- 各学段允许的句长和解释深度

### 10.3 绝对不能进主链的内容

- School 主题句
- School 模板正文
- “记好呀 / 别乱跑哈 / 放学前了啊” 这类业务样句黑名单
- 交通、食品、居家、消防等主题专属表达提示

## 11. 给 Ampere 的最小实施清单

1. 先保留现有：
   - `tooManyNegativeCommandsDetected`
   - `duplicatedActionSemanticsDetected`
   - `stiffChecklistToneDetected`
   - `ageInappropriateToneDetected`
   - `gradeOralStyleMismatchDetected`
2. 再新增：
   - `oralParticleOverdensityDetected`
   - `consecutiveParticleSentenceDetected`
   - `particleForbiddenZoneBreachDetected`
   - `infantilizedTeacherToneDetected`
   - `teacherSpeechProfessionalBoundaryBreach`
   - `gradeOralProfessionalMismatchDetected`
3. 所有新 issue 的实现都只能读 `gradeOralStylePlan` 结构字段和语言层通用特征
4. 不要把任何 School 业务句、主题词、示例句带进 `modules/tr/*`
5. 第一期先把“严重级别 + 阻断规则 + light_repair 准入”落实，第二期再补更细的分场景边界

## 12. 最终裁决

1. `draft-checker` 的通用风格检查，必须只消费结构字段和语言层通用特征，不能消费 School 业务话术。
2. 风格问题要分层：有些只告警，有些阻断直接通过，但并非都要 heavy repair。
3. 只要 `gradeOralStylePlan` 缺字段，主链就不能自作主张补默认风格；应显式暴露为合同不足，而不是偷偷退回旧口气。
