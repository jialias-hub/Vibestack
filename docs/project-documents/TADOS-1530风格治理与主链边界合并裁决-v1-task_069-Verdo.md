# TADOS-1530风格治理与主链边界合并裁决 v1

- 任务编号：task_069
- 角色：Verdo
- 时间：2026-04-24
- 任务线：School API 交付保障线，同时服务平台主线治理
- 问题类型：合并裁决任务
- 层级归属：
  - `Pack style contract`
  - `TR draft-checker` 通用执行层
  - `TR repair routing` 通用路由层
- 是否直接改代码：否
- 是否允许把 School 话术写进主链：否

## 1. 先写死的两条原则

### 1.1 不能把内容写死、写僵硬

不允许：

- 把推荐句、固定话术、样句黑名单写回主链
- 把“自然表达”做成模板复读
- 把风格治理做成删词器
- 把“更自然”理解成“补更多自然话术示例”

只允许写：

- 结构边界
- 风格边界
- 检查边界
- 修复边界
- 密度阈值
- 禁区规则
- 风格特征窗口

### 1.2 必须把 School 和 TAD OS 主链区分开

`School Pack` 负责：

- 学段风格合同
- 教师口语边界
- 1530 场景约束
- 受众与年段差异

`TAD OS 主链` 负责：

- 通用风格检查执行
- 通用 issue 路由
- 通用 repair 分流

主链不得理解或持有 School 具体话术。

## 2. 本轮为什么做

`task_066`、`task_067`、`task_068` 已分别把三层东西裁清：

1. 1530 学段口语风格与专业边界
2. `gradeOralStylePlan` 字段升级清单
3. `draft-checker` 通用风格检查矩阵

但实现方下一步真正需要的不是三份分散文档，而是一份总口径，能一次回答：

- 风格合同归谁定义
- 主链检查到什么为止
- 风格 issue 到 repair 路由怎么走
- 学段命名怎么兼容、怎么退场
- 怎样避免“去掉轻浮口气”之后又修成通知腔、模板腔

## 3. 本轮不做什么

- 不改 `modules/tr/*`
- 不改 `packs/school-safety/*`
- 不写任何推荐句库
- 不给出样句黑名单方案
- 不把风格问题改写成内容问题

## 4. 四问结论

### 4.1 这是什么问题

这是风格合同、通用检查、repair 路由、学段命名和主链边界的合并治理问题。

### 4.2 属于哪一层

- 风格合同与学段命名归一：`Pack`
- 风格检查执行：`TR draft-checker`
- 风格 issue 路由：`TR repair routing`

### 4.3 是否触及 pack-neutral

会。只要主链继续理解或持有 School 具体话术，就破坏 `pack-neutral`。

### 4.4 是否能防止以后复现

能。这套口径不仅适用于 School Pack，也适用于未来任何学生向口头内容 Pack。

## 5. 一句总裁决

> 1530 风格治理必须由 `School Pack` 提供结构化风格合同，由 `TR` 执行通用检查和通用 repair 路由；主链只处理边界、密度、禁区和路由，不得持有 School 具体话术、推荐句、替换句或黑名单句。

## 6. School Pack 与主链职责边界

### 6.1 `School Pack` 必须负责的内容

`School Pack` 必须提供：

- `gradeOralStylePlan`
- 学段句长范围
- 动作粒度
- 风险解释深度
- 专业边界
- 教师角色边界
- 助词容忍度
- 助词禁区位置
- 修辞禁区
- 轻浮口语化禁区
- 学段命名标准值

这些都属于业务 Pack 内容合同，不能由主链默认推断。

### 6.2 `TR` 只能负责的内容

`TR` 只能负责：

- 消费结构化风格合同
- 做通用检测
- 做通用 repair 路由
- 输出 issue 分类与处理状态

`TR` 不能负责：

- 解释“小学低段应该怎么说”
- 维护 School 推荐句
- 维护 School 黑名单句
- 替换具体 School 业务表达

### 6.3 绝对禁止项

绝对禁止：

- 把“放学前了啊 / 记好呀 / 别乱跑哈”这类 School 样句写入 `modules/tr/*`
- 把 School 具体推荐句、黑名单句、替换句塞回主链
- 把风格治理做成删词替换器
- 把 issue 路由写成“再试一次模型”

## 7. 防僵硬原则

### 7.1 只能写成结构边界的内容

以下策略只能写成：

- 上下界
- 密度阈值
- 结构约束
- 禁区规则
- 风格特征窗口

例如：

- 每百字助词上限
- 连续助词句上限
- 标题 / 开头 / 结尾禁区
- 允许的句长范围
- 允许的温和程度
- 禁止的风格装置类别

### 7.2 不能写成固定内容的东西

以下策略不能写成：

- 固定表达
- 必说句
- 样句回填
- 助词替换表
- 推荐句库

### 7.3 怎样让系统“更自然但更专业”

正确方向是：

1. 用更短的句子
2. 用更清楚的动作顺序
3. 用更贴近场景的风险解释
4. 用更稳定的教师口气
5. 用更少但更准的修辞装置

不是：

1. 多加“啊呀哦呢”
2. 多补几句“看起来更自然”的示例句
3. 把过于口语的句子删成通知腔

### 7.4 怎样防止治理后重新滑向模板腔或通知腔

必须同时遵守两条：

1. 不允许廉价口语化
2. 也不允许为了去廉价口语化，把文本修成“请大家做到 / 现将有关事项提醒如下”这种通知腔

因此，repair 只能做：

- 节奏收紧
- 局部句式收紧
- 装置移除
- 禁区回收

不能做：

- 整段重写成制度通知
- 用统一模板句替换原文
- 把自然口语全部抹平

## 8. 学段命名归一与遗留映射

### 8.1 新合同唯一正式值

新合同统一只认：

- `kindergarten`
- `primary_low`
- `primary_high`
- `junior_high`
- `senior_high`

### 8.2 旧值的地位

以下旧值只允许作为内部兼容映射：

- `primary_mid`
- `junior`
- `senior`
- `primary_lower`
- `primary_middle`
- `junior_secondary`
- `senior_secondary`

它们不是新合同的正式外露值。

### 8.3 各层兼容策略

#### `profile`

- 活跃合同层：只允许新值外露
- 历史资产层、离线规则层、旧 source materials：允许保留旧值，但必须标记为迁移来源，不得直接进入运行期输出

#### `request-compiler`

- 允许读取旧值
- 必须在编译期归一化为新值
- `compiledGenerationTaskPlan`、`gradeOralStylePlan`、`teacherSpeechContracts1530` 的正式输出只允许新值

#### `draft-checker`

- 允许在读取历史上下文时做旧值兼容映射
- 内部判断必须统一在新值空间执行
- 新 issue 输出、trace 输出、日志归档应优先使用新值

#### `API 出参`

- 对外正式返回只允许新值
- 如需过渡兼容，可短期保留：
  - `gradeBand`
  - `legacyGradeBand`
- 但 `legacyGradeBand` 必须显式标注为兼容字段，不得长期保留为默认输出

### 8.4 何时停止外露旧命名

正式口径：

1. 从 `task_069` 起，新增合同、新增 trace、新增 API 设计一律只用新值
2. 旧值只存在于：
   - 旧规则资产
   - 兼容映射层
   - 迁移期间的内部读取层
3. 一旦 `request-compiler`、`draft-checker`、API 出参都完成归一化，旧值应从运行时可见面彻底退场

## 9. style issue -> repair route 路由表

### 9.1 路由定义

- `warn_only`
  - 只记录 issue，不阻断直接通过
- `light_repair`
  - 允许局部、轻量、低风险的风格修补
- `restricted_partial_repair`
  - 首稿可用，但当前不应继续自动重修
- `block_direct_pass`
  - 不允许直接作为最终交付通过

### 9.2 核心路由原则

1. 风格 issue 不得自动升级成内容缺失 issue
2. 轻微口头感不能误杀可用首稿
3. repair 不允许为了去助词，把稿子修成僵硬通知腔
4. 只要风格问题已超出安全轻修边界，就应保留首稿并走 `restricted_partial_repair`，而不是盲目继续修
5. 风格类 issue 原则上不走 heavy repair

### 9.3 路由总表

| issueType | route | 是否阻断直接通过 | 是否允许 `light_repair` | 说明 |
| --- | --- | --- | --- | --- |
| `tooManyNegativeCommandsDetected` | `warn_only` | 否 | 是 | 多数是听感问题，不应把可用首稿修坏 |
| `duplicatedActionSemanticsDetected` | `warn_only` | 否 | 是 | 轻度重复不值得重修；如首稿可用可直接保留 |
| `stiffChecklistToneDetected` | `light_repair` | 是 | 是 | 目标是去清单腔，不是改主题 |
| `ageInappropriateToneDetected` | `light_repair` | 是 | 是 | 只收紧学段口气，不改内容核心 |
| `gradeOralStyleMismatchDetected` | `light_repair` | 是 | 是 | 属于学段风格窗口偏移，适合局部收紧 |
| `oralParticleOverdensityDetected` | `light_repair` | 是 | 是 | 重点是降密度，不能改成通知腔 |
| `consecutiveParticleSentenceDetected` | `light_repair` | 是 | 是 | 去连续拖尾，保留自然口语骨架 |
| `particleForbiddenZoneBreachDetected` | `light_repair` | 是 | 是，标题/结尾双命中时否 | 局部修即可；若标题和总结句都越界，转 `restricted_partial_repair` |
| `infantilizedTeacherToneDetected` | 默认 `light_repair`；整段性时 `restricted_partial_repair` | 是 | 仅局部时允许 | 若幼态化是全段口气，自动修很容易修坏 |
| `teacherSpeechProfessionalBoundaryBreach` | `restricted_partial_repair` | 是 | 仅局部时允许 | 角色边界大幅越界时，不应默认自动重修 |
| `gradeOralProfessionalMismatchDetected` | `light_repair` | 是 | 是 | 仅在局部风格偏移下可修；若伴随角色边界越界则并入 restricted |

### 9.4 什么问题只告警，不值得修

以下问题默认只告警：

- `tooManyNegativeCommandsDetected`
- `duplicatedActionSemanticsDetected`

原因：

- 它们对交付质量有影响，但通常不至于破坏教师口头提醒的基本成立
- 如果为了修这类问题去大改文本，反而容易把节奏修坏

### 9.5 什么问题适合 `light_repair`

适合 `light_repair` 的前提是：

1. 首稿总体可用
2. 风格问题是局部的
3. Pack 已给出足够风格合同
4. 不需要重写整段

适用范围：

- 清单腔过重
- 学段偏移
- 助词过密
- 局部禁区越界
- 局部幼态化

### 9.6 什么问题只能受限交付或阻断

以下情况优先 `restricted_partial_repair`：

- `teacherSpeechProfessionalBoundaryBreach`
  - opening 与 closing 同时越界
  - 或整段滑向家长哄娃、聊天口播、过度轻浮
- `infantilizedTeacherToneDetected`
  - 不是个别句，而是整段幼态化
- `particleForbiddenZoneBreachDetected`
  - 标题与总结句同时越界
- Pack 风格合同缺失，无法安全执行 `light_repair`

### 9.7 哪些问题 repair 很容易把稿子修坏

最容易修坏的情况：

- 角色边界整体滑移
- 低年段文本本来就较短，强行去所有口头感
- 把局部助词问题误当成整段文本必须重写
- 把风格 issue 修成通知腔

这些情况下，优先保留首稿并 `restricted_partial_repair`，不要硬修。

## 10. 风格治理不能变成内容治理

必须明确：

- 风格问题不是“缺动作点”
- 风格问题不是“缺主题句”
- 风格问题不是“缺 School 标准说法”

因此禁止：

- 因为助词过密，就回填主题句
- 因为幼态化，就补一条业务提醒
- 因为学段错配，就把文本重写成新模板

风格修补只能处理：

- 句式
- 节奏
- 装置
- 禁区
- 角色边界

## 11. 样例类型说明

以下样例只用于说明边界，不是主链模板。

### 11.1 小学低段：自然、温和、短句，但不过度堆语气词

合格方向：

- 句子短
- 动作顺序清楚
- 有温和感，但不靠“啊呀哦哈”

### 11.2 小学低段：卖萌腔、哄劝腔，不合格

不合格方向：

- 句尾助词连续出现
- 撒娇式、哄说式软化
- 主要靠拖尾制造亲切感

### 11.3 小学高段相较低段明显收紧

应体现：

- 少幼态
- 少拖尾
- 句子更直接
- 原因说明略多一点

### 11.4 初中 / 高中几乎不使用句尾助词

应体现：

- 尊重
- 简洁
- 克制
- 判断边界更清楚

### 11.5 同一主题下，不同学段靠表达策略变化，而不是靠固定话术切换

例如同一主题下，变化应来自：

- 句长不同
- 解释深度不同
- 动作粒度不同
- 判断责任不同

不是：

- 低段加助词
- 高段换一套固定模板句

### 11.6 风格问题进入 `light_repair` 后，如何避免修成模板腔

必须遵守：

1. 只改局部句子
2. 不改主题和动作核心
3. 不补新内容
4. 不改成通知式列表
5. 不引入统一模板开头、统一模板结尾

## 12. 给 Ampere 的合并实施清单

### 12.1 `Pack` 要补哪些字段

先补：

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

后补：

- `sceneSpecificToneOverrides`
- `openingStyleBoundary`
- `closingStyleBoundary`
- `repairTighteningPolicy`
- `audienceSecondaryConstraints`
- `transitionPreference`

### 12.2 `gradeOralStylePlan` 哪些字段先做，哪些后做

先做：

- 专业边界
- 角色边界
- 助词治理
- 禁区位置
- 轻浮装置禁区
- 句长范围
- 来源追踪

后做：

- 分场景风格收紧
- 分 audience 次级差异
- repair 专项收紧策略

### 12.3 `draft-checker` 要接哪些通用 style issue

先保留：

- `tooManyNegativeCommandsDetected`
- `duplicatedActionSemanticsDetected`
- `stiffChecklistToneDetected`
- `ageInappropriateToneDetected`
- `gradeOralStyleMismatchDetected`

再新增：

- `oralParticleOverdensityDetected`
- `consecutiveParticleSentenceDetected`
- `particleForbiddenZoneBreachDetected`
- `infantilizedTeacherToneDetected`
- `teacherSpeechProfessionalBoundaryBreach`
- `gradeOralProfessionalMismatchDetected`

### 12.4 `style issue -> repair route` 怎么接

- `warn_only`
  - 仅记录 issue，不阻断通过
- `light_repair`
  - 局部句式修补
- `restricted_partial_repair`
  - 首稿可用，但当前自动修补风险高

明确口径：

- 风格类 issue 原则上不走 heavy repair
- 只有局部风格问题才走 `light_repair`
- 只要出现整段角色边界滑移，就转 `restricted_partial_repair`

### 12.5 遗留学段命名在哪些层保留兼容，哪些地方禁止外露

允许保留兼容映射：

- `request-compiler` 读取层
- `draft-checker` 读取历史上下文层
- 离线 source materials
- 历史规则资产

禁止继续外露旧值：

- 活跃 profile 合同输出
- `compiledGenerationTaskPlan`
- `gradeOralStylePlan`
- `TR` 新 issue 输出
- API 正式出参

### 12.6 哪些高频样本优先验收

优先跑：

- 小学低段 `food_safety`
- 小学低段 `traffic_safety`
- 小学低段 `home_safety`
- 小学高段 `traffic_safety`
- 初中 `fire_safety`
- 初中 `traffic_safety`
- 高中 `extreme_weather`
- 高中 `network_safety`

每类至少两组：

- 自然合格样本
- 轻浮不合格样本

### 12.7 哪些历史测试需要按新口径更新

优先更新：

- 依赖旧 `gradeBand` 命名的测试
- 依赖 `primary_mid / junior / senior` 外露值的断言
- 把风格问题当内容缺失的 repair 断言
- 把“去助词”直接等同于“修好”的测试
- 把 `light_repair` 误当成整段重写的测试

## 13. 最终裁决

1. 风格治理不能靠固定话术，必须靠结构边界、风格边界、检查边界和修复边界。
2. `School Pack` 负责定义风格合同，`TR` 只负责执行通用检查与通用 repair 路由。
3. `style issue -> repair route` 必须可执行，且原则上不把风格问题送进 heavy repair。
4. 学段命名必须统一为新值；旧值只允许在兼容读取层保留，不得继续外露。
5. 主链绝不能回写 School 内容；一旦治理需要靠推荐句、黑名单句、替换句才能成立，就说明边界已经错了。
