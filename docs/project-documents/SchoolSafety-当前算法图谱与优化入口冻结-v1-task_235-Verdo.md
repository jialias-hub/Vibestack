# School Pack 当前算法图谱与优化入口冻结 v1

任务：`task_235 / Verdo`

更新时间：2026-04-13

## 0. 任务边界

### 0.1 为什么现在做

- `task_233` 已明确：`TAD OS` 主链只能解释为决策编译链，`School Pack` 才承载业务投影。
- `task_234` 已明确：`weatherSignals / localityRiskBaseline / generalSceneSignals / explicitThemeIntent / grade* / packKind / School-specific writing cue` 都应被视为 `Pack` 输入契约或 `Pack` 资产消费结果。
- 现在还不能直接进入算法优化，因为我们还缺一张“当前真实算法现状图”。不先把现在实际在跑的链路写清楚，后面很容易从一个方向修到另一个方向。

### 0.2 本轮不做什么

- 不改代码。
- 不改文件命名。
- 不新增字段。
- 不改推荐算法。
- 不改 `prompt / TR / delivery`。
- 不直接吸收专家方案变成实现。
- 不产出新的理想化主题体系。

### 0.3 本轮完成口径

本轮只能写：

> **School Pack 当前算法图谱与下一阶段优化入口已冻结。**

不能写：

> **School Pack 算法优化已开始落地。**

也不能写：

> **主链已完成去污染改造。**

## 1. 结论先行

### 1.1 当前真实定位

- 当前 `recommendation-engine -> recommendation-kernel -> managed-request-builder` 在 `School Pack` 里，确实承担了“智能推荐实现”。
- 但对 `TAD OS` 主体来说，它依然只能理解为“决策编译链在 School 领域上的业务投影”，不能反过来变成主链默认语义。

### 1.2 当前主要问题

当前主要问题不是主链结构错，而是四个更具体的业务问题：

1. `P1` 天气层当前偏强，容易直接把天气类别推成主主题。
2. `P2` 属地底板已经存在，但在推荐说明和生成桥接里可见性不够。
3. 学段信息已经进入输入与写作层，但对推荐主裁决影响偏弱。
4. 推荐到生成之间已有桥接，但“推荐意图如何更稳地进入 `TR`”仍有断层。

### 1.3 下一阶段允许改哪里

后续优化只允许优先落在这些入口：

- `School Pack signal schema`
- `School Pack enrichment schema`
- `School Pack prompt / TR bridge`
- `PDE` 对 `Pack schema` 的必要消费入口

不允许把 `School` 语义继续推回 `TAD OS` 主链抽象。

## 2. 当前算法总图

```text
输入层
-> School Pack 信号层
-> P0 / P1 / P2 / P3 / P4 裁决层
-> packKind 决策层
-> managed_request_candidate / delivery bucket
-> prepareSession
-> llm_handoff.context_brief
-> llm_handoff.pack_authoring_prompt
-> TR 首稿 / 修补 / 交付候选
```

## 3. 输入层

### 3.1 当前输入对象

| 输入对象 | 当前来源 | 当前正确 | 当前可疑 | 当前待处理 |
| --- | --- | --- | --- | --- |
| `naturalRequest` | 用户自然语言请求 | 仍是当前主题、时段、渠道、口吻推断的主入口 | 仍然过度依赖文本关键词 | 需要逐步降低它对主题主裁决的单点支配 |
| `schoolContext` | 上游请求中的学校侧上下文 | `schoolStage / gradeDetail / campusLocale / exposure` 已进入推荐输入 | 学段主要服务表达层，对推荐影响偏轻 | 需要把学段变成轻量 bias，而不是只留在表达层 |
| `regionContext` | 上游请求中的地区对象 | `provinceCode / cityCode / districtCode / campusCode` 已进入推荐输入 | 当前主要被 `P2` 底板消费，生成层可见性仍偏弱 | 需要让属地 guidance 在生成桥接里更可见 |
| `timeContext` | 上游请求中的请求时间和当前时段 | 已生成 `season / memorialDay / timeSlot / durationMinutes` | `timeSlot` 既影响主题也影响 `packKind`，当前解释仍偏经验型 | 需要让 `Pack` 资产更明确声明时段到主题和位形的关系 |
| `verifiedDynamicFactDigest` | 已核验动态事实摘要 | 已用于 `P0 / P1`，并且只消费 `verified_current` | 未核验天气文本仍会触发弱天气分支，容易形成“像天气但不够硬”的情况 | 需要在 `Pack signal schema` 里把天气强中弱层级写清楚 |
| `operatorPreferences` | 上游渠道/口吻/长度偏好 | 已影响 `channelType / tone / lengthBudget` | 当前更像表达偏好，不是决策信号 | 保持表达层定位，不要把它抬成主题主裁决 |

### 3.2 本层判断

- 当前正确：
  - 输入入口已经能承接 School 业务所需的最小上下文。
  - `verifiedDynamicFactDigest` 与 `schoolContext / regionContext / timeContext` 已进入真实链路，而不只是文档字段。
- 当前可疑：
  - `naturalRequest` 仍然是最高密度的信息来源，导致文本关键词对主题影响过重。
  - 学段和属地虽然进入了输入，但对主推荐的影响不对称。
- 当前待处理：
  - 下一阶段应优先把“哪些输入只属于 Pack 信号 schema，哪些只属于 Pack enrichment schema”分得更细。

## 4. 信号层

### 4.1 当前真实信号对象与来源

| 信号对象 | 当前来源 | 作用 |
| --- | --- | --- |
| `strongSignals` | `verifiedDynamicFactDigest` 中的 `temporary_notice / warning_status / holiday_window / special_campaign_window` | `P0` 主导强信号推荐 |
| `weatherSignals` | 已核验 `weather_now`，或文本里的天气词退化提示 | `P1` 动态天气推荐 |
| `localityRiskBaseline` | `pdeProfile.routingConfig.localityPortraits + localityBaselines` | `P2` 属地底板推荐 |
| `generalSceneSignals` | `timeSlot + naturalRequest` 中的场景词 | `P3` 一般场景兜底 |
| `explicitThemeIntent` | `naturalRequest + explicitThemeIntentPolicies` | 显式主题保护与边界审计 |

### 4.2 本层判断

#### 当前正确

- `strongSignals / weatherSignals / localityRiskBaseline / generalSceneSignals / explicitThemeIntent` 已形成结构化对象，不再是零散分支判断。
- `explicitThemeIntent` 已经不是硬编码，而是 `Pack` 资产驱动。
- `localityRiskBaseline` 已不只是单条规则，而是画像 + 底板的组合对象。

#### 当前可疑

- `weatherSignals` 仍混合了“已核验天气事实”和“纯文本天气提示”，强度层级不够清楚。
- `generalSceneSignals` 里既有时段，也有主题词，还混入了 `school_day_generic_parent_group -> anti_bullying / weekly_5m` 这类 School 当前特定经验规则，后续容易继续长大。
- `localityRiskBaseline` 当前能稳定给出主推荐，但“为什么是这个属地方向”对后链显化不足。

#### 当前待处理

- 下一阶段应把 `weatherSignals` 拆成更清楚的强 / 中 / 弱层级。
- `localityRiskBaseline` 需要从“底层存在”推进到“后链可见”。
- 学段相关信号当前几乎没有成为独立推荐 bias，需要补一个轻量层，不直接碰主链框架。

## 5. 裁决层

### 5.1 当前层级总览

| 层级 | 当前输入 | 当前输出 | 优先级与覆盖关系 |
| --- | --- | --- | --- |
| `P0` | `strongSignals` | 强主题、强 `packKind`、高紧迫度 | 覆盖 `P1 / P2 / P3 / P4` |
| `P1` | `weatherSignals` | 天气驱动主题、紧迫度、watchlist | 仅在无 `P0` 时生效，覆盖 `P2 / P3 / P4` |
| `P2` | `localityRiskBaseline` + 文本得分对照 | 属地底板默认主题与 `packKind` | 仅在无 `P0 / P1` 时生效，覆盖 `P3 / P4` |
| `P3` | `generalSceneSignals` + 文本/位形得分 | 一般场景兜底主推荐 | 仅在无更强层时生效 |
| `P4` | 澄清条件、弱泛请求、候选接近 | `needs_clarification` 或自然语言收束 | 不替代前面四层 |

### 5.2 `P0`

#### 当前正确

- 已核验强事实优先，这一点方向是对的。
- `holiday_window -> holiday_30m`、`warning_status -> extreme_weather_general_safety / dismissal_1m` 这类强信号优先关系是清楚的。

#### 当前可疑

- `temporary_notice` 进入 `P0` 后，当前更多只是“主题推动器”，但与 School 具体表达边界的连接还不够强。

#### 当前待处理

- 保持 `P0` 只消费已核验强事实，不要把更多 School 业务解释写回主链默认语义。

### 5.3 `P1`

#### 当前正确

- 已核验天气事实优先于 `P2 / P3`，符合动态事实优先原则。
- `P1` 不再依赖 `LLM` 做前置主裁决，边界是对的。

#### 当前可疑

- 当前 `P1` 偏强：
  - 已核验天气类别会较快直推主题。
  - `high_temperature` 这类类别容易直接把天气变成主导风险。
  - 天气类别与主题之间仍偏“单跳映射”。
- 文本天气词在无核验时会变成弱提示，再触发澄清，这个分支虽然保守，但强中弱层级还不够清楚。

#### 当前待处理

- 下一阶段第一优先入口应是：`P1` 天气信号强中弱分层。

### 5.4 `P2`

#### 当前正确

- 属地画像与底板已经真实进入推荐，不是文档空转。
- `P2` 已能给出 `primaryBaseline / matchedPortraitIds / matchedBaselineIds / appliedFactors`。

#### 当前可疑

- `P2` 当前可见性不足：
  - 推荐阶段能命中，但后链更多只看到 `baselineId / factors`。
  - 生成时缺少“这次属地提醒应该显化成什么自然 guidance”的稳定桥接。
- `P2` 仍更像“底部默认方向”，还不像“可消费的 School guidance 资产”。

#### 当前待处理

- 下一阶段第二优先入口应是：`P2` 属地 guidance 可见化。

### 5.5 `P3`

#### 当前正确

- 放学前、周末前、假前等一般场景，已经能兜底给出主推荐。
- `recommended` 结果缺 `packKind` 时会回裁到 `needs_clarification`，这一点方向正确。

#### 当前可疑

- `P3` 的主题候选仍较依赖文本词面和 `generalSceneSignals` 的经验配置。
- `school_day_generic_parent_group -> anti_bullying / weekly_5m` 说明当前仍保留了 School 当前的业务经验捷径。

#### 当前待处理

- `P3` 先不应大改结构，后续只应通过 `Pack signal schema` 和 `Pack assets` 调整其候选质量。

### 5.6 `P4`

#### 当前正确

- `LLM` 不参与 `P0-P3` 主裁决，只做澄清和收束，这一点已经守住。
- 弱泛请求和未核验天气请求会进入澄清，方向正确。

#### 当前可疑

- `P4` 当前不是主要问题，但它会放大前面各层的不清楚之处。

#### 当前待处理

- 继续保持 `P4` 只做澄清与收束，不要让它回到事实裁决和主题主裁决。

## 6. packKind 决策层

### 6.1 当前真实做法

- `packScoreMap` 来自：
  - 文本里的 `supportKeywords / requiredKeywords`
  - `durationMinutes`
  - `packKinds.timeSignalBoosts`
- 最终 `packKind` 来自：
  - 上层决策直接给的 `packKindHint`
  - `theme.defaultPackKind`
  - `timeSlot` 默认位形
  - `packScoreMap` 的候选排序

### 6.2 本层判断

#### 当前正确

- `recommended` 但 `packKind = null` 已被回裁。
- `packKind` 已经从文本长度标签转成治理单元，这是对的。

#### 当前可疑

- `packKind` 既受 `timeSlot` 影响，也受主题默认值影响，解释链条对实现者来说仍偏散。
- `weekly_5m` 在弱泛请求中仍容易成为默认落点，说明默认位形对推荐的吸引力偏强。

#### 当前待处理

- 下一阶段保持“`packKind` 属于 Pack 资产声明”，只改 `Pack` 侧位形策略，不回改主链定义。

## 7. managed-request / delivery bucket 层

### 7.1 当前真实做法

- `managed-request-builder` 将推荐结果编译成 `request_contract_v1` 风格对象。
- 主要写入：
  - `intent.scenario / urgency`
  - `audience.schoolStage / gradeDetail / gradeConsumptionBand / audienceDepth`
  - `region.*`
  - `channel.type / lengthBudget / tone`
  - `timeContext.requestTime / timeMode / warningTags`
  - `requestContext.secondaryWatchlist / primaryRecommendation / localityBaseline / recommendationBoundaryAudit`
- `delivery bucket` 当前分为：
  - `受控交付`
  - `暂不可交付`

### 7.2 本层判断

#### 当前正确

- 推荐结果已经能稳定编译成下游可消费请求，而不是停在推荐层。
- `missingFields` 对 `schoolStage / audience / cityCode / districtCode` 有最小门控。

#### 当前可疑

- `delivery bucket` 主要围绕“字段是否缺失”，而不是“推荐意图是否已被后链充分消费”。
- `localityBaseline`、`secondaryWatchlist`、`recommendationBoundaryAudit` 虽然进了 `requestContext`，但对后续写作的可见性不完全对等。

#### 当前待处理

- 下一阶段不要在这里新增主链机制，而应增强 `Pack` enrichment 与 `TR bridge` 对这些对象的消费能力。

## 8. TR bridge 层

### 8.1 当前桥接关系

当前已经存在如下桥接链：

```text
recommendation_result
-> managed_request_candidate
-> prepareSession
-> llm_handoff.context_brief
-> llm_handoff.pack_authoring_prompt
-> tr.first_draft / tr.repair
```

### 8.2 `context_brief` 当前承接的内容

- `packKindDecision`
- `audience`：
  - `schoolStage`
  - `gradeDetail`
  - `gradeWritingCue`
  - `gradeExpressionStructure`
- `timeWindow`
- `region`：
  - `districtCode`
  - `localityBaselineId`
  - `localityFactors`
- `topic`：
  - `primaryTheme`
  - `primarySignalType`
  - `primaryUrgency`
  - `secondaryWatchlist`
  - `recommendationBoundaryAudit`
- `voice`
- `dynamicFacts`

### 8.3 `pack_authoring_prompt` 当前承接的内容

- `selectedTemplate`
- `outputFormatRules`
- `repairStrategies`
- 通过槽位消费：
  - 默认位形
  - 结构目标
  - 正文禁区
  - 学段表达差异

### 8.4 本层判断

#### 当前正确

- 推荐结果已经不只是“选完主题就结束”，而是进入了 `TR` 首稿与修补链。
- `pack_authoring_prompt` 已成为正式业务写作骨架，不再只是零散提示语。
- 学段表达差异已在 `context_brief` 中有实际入口。

#### 当前可疑

- 推荐到生成仍有断层：
  - 主推荐意图进入了 `context_brief`，但不一定足够强地体现在首稿写作骨架里。
  - `P2` 属地底板更多停在 `baselineId / factors`，还不是老师能自然转发的 guidance。
  - `secondaryWatchlist` 进入了元信息，但正文如何吸收它仍偏弱。

#### 当前待处理

- 下一阶段第四优先入口应是：推荐意图透传到 `TR`。
- 这里的改动应优先做在 `School Pack prompt / TR bridge`，而不是回改主链抽象。

## 9. 分层判断总表

| 层 | 当前正确 | 当前可疑 | 当前待处理 |
| --- | --- | --- | --- |
| 输入层 | School 所需核心输入已进入真实链路 | 文本仍过强，学段和属地影响不对称 | 细化 Pack signal / enrichment 边界 |
| 信号层 | 已有结构化信号对象 | 天气强弱混杂，属地 guidance 不够显化 | 先做天气分层，再做属地 guidance |
| 裁决层 | `P0-P4` 顺序真实存在，`LLM` 未越权 | `P1` 偏强，`P2` 偏隐，`P3` 仍有经验捷径 | 只从 Pack 资产和消费入口改 |
| packKind 层 | 已形成非空闭环 | 默认位形解释仍偏散 | 只调 Pack 位形资产，不回改主链 |
| managed-request 层 | 推荐能编译成标准请求对象 | 交付分桶更像字段门控，不完全反映推荐意图消费质量 | 强化 Pack enrichment 消费 |
| TR bridge 层 | 推荐已进入 `context_brief + pack_authoring_prompt` | 主推荐、属地 guidance、watchlist 透传仍不够强 | 优先补强桥接，不碰主链 |

## 10. 下一阶段优化入口

### 10.1 只允许进入的四类入口

1. `School Pack signal schema`
   - 天气强中弱层级
   - 学段轻量 bias
   - 一般场景与显式主题保护的 Pack 侧声明
2. `School Pack enrichment schema`
   - 属地 guidance
   - 动态事实到提醒重点的可消费提示
3. `School Pack prompt / TR bridge`
   - 主推荐意图
   - 次要 watchlist 的受控吸收
   - 学段与属地提示的自然写作入口
4. `PDE` 对 `Pack schema` 的必要消费入口
   - 允许 `PDE` 读取 Pack 声明
   - 不允许把 School 语义写成 PDE 默认常量

### 10.2 第二阶段优化顺序

只冻结顺序，不写实现：

1. `P1` 天气信号强中弱分层
2. `P2` 属地 guidance 可见化
3. 学段轻量 bias
4. 推荐意图透传到 `TR`

## 11. 当前明确不做

- 不改 `TAD OS` 主链抽象。
- 不改 `DKB / DPF / PDE / TR` 的运行时行为逻辑。
- 不把 School 主题、天气、属地、学段语义回写成主链默认字段。
- 不把 `LLM` 放回推荐主裁决。
- 不在这轮引入新的大主题体系或理想化算法框架。

## 12. 最终冻结口径

- 当前 `recommendation-*` 链在 `School Pack` 里是“智能推荐实现”，但在 `TAD OS` 主体里只能理解为“决策编译链的业务投影”。
- 当前主要问题不是主链结构错，而是：
  - `P1` 过强
  - `P2` 可见性不足
  - 学段影响推荐不足
  - 推荐到生成存在断层
- 后续优化必须以 `Pack schema / Pack assets / TR bridge` 为主，不得把 `School` 语义继续推回主链。
- 本轮正式口径只能写：

> **School Pack 当前算法图谱与下一阶段优化入口已冻结。**
