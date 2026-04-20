# School Pack 属地主题差异资产重构基线 v1

任务：`task_275 / Verdo`

更新时间：2026-04-15

## 0. 任务边界

### 0.1 为什么现在做

- 当前 School Pack 里的属地能力，仍有明显“把属地底板当成弱泛请求默认主主题裁决器”的历史痕迹。
- 这会让属地差异提前在推荐前段把请求压成单一 `priorityTheme`，而不是在多主题计划形成后，对不同主题做属地增强。
- 如果不先把属地包的本体职责、资产结构和接入位置重新定义清楚，后续 Ampere 即使重构代码，也很容易继续在 `PDE / PMA` 里保留过强的属地主拍板逻辑。

### 0.2 本轮不做什么

- 不改运行时代码。
- 不改测试逻辑。
- 不抢 Ampere 当前 `task_273` 后续执行层任务。
- 不把属地差异写回 `TAD OS` 主链默认常量。

### 0.3 本轮完成口径

本轮只能写：

> **School Pack 属地包应从“默认主主题裁决器”重构为“region x theme x time-window 的差异资产层”。**

不能写：

> **属地重构已经完成实现。**

也不能写：

> **属地主题推荐已经改好。**

## 1. 核心结论

### 1.1 属地包的正确定位

属地包不是默认主题包。

属地包不是泛请求主主题拍板器。

属地包的正确定位是：

> **`region x theme x time-window` 的差异资产层。**

它回答的问题应当是：

- 在这个地区、这个主题、这个时间窗口下，有哪些稳定差异需要补进去。
- 这些差异如何影响规则要点、表达方式、天气节点、教育治理重点和交付偏向。

它不回答的问题是：

- 弱泛请求默认应该选哪个主主题。
- 没有更强信号时，单靠属地就把请求压成哪个主题。
- 先于多主题计划直接决定 `1m / 5m / 30m` 的主主题。

### 1.2 属地包的正确作用位置

属地包不应在链路最前面抢主主题。

它应主要作用在：

1. `packKind` 已确定后
2. 多主题计划已形成后
3. 对每个 `theme` 做属地增强时

也就是说，属地包应更多作用在：

- `DPF` 编译资产
- `TR` 执行前的 handoff 增强
- `draft-check / quality` 的属地可见性约束

而不是：

- 最前面的单主题裁决
- 弱泛请求下的主主题兜底拍板

## 2. 属地包应该包含什么

本轮建议至少拆成五类资产。

### 2.1 `theme_rule_delta`

定义：

- 某属地对不同 `theme` 的差异化要求。
- 它回答“同一个主题在某地区要多说什么、少说什么、哪些点必须显化”。

适合承载：

- `anti_bullying` 在某地的报告链路强调
- `traffic_safety` 在某地的接送秩序强调
- `anti_drowning` 在某地的季节性水域暴露强调
- `holiday_travel_safety` 在某地的节假日客流秩序强调

不应承载：

- “这个地区默认主主题就是 `anti_drowning`” 这类主裁决语义

### 2.2 `regional_expression`

定义：

- 某属地更适合的表达、提醒口吻、家校协同说法。

适合承载：

- 本地更自然的家长群提醒措辞
- 本地更常见的学校协同说法
- 本地正文里适合出现的提醒关键词
- 本地不宜使用的表达方式

不应承载：

- 直接决定主题
- 直接决定 `packKind`

### 2.3 `weather_special_window`

定义：

- 某属地在特殊天气、季节、地理条件下的额外窗口差异。

适合承载：

- 城区易积水窗口
- 临水活动季节窗口
- 雷雨、高温、台风、祭扫、出游等地方性高频节点

不应承载：

- 未核验预警
- 直接替代动态事实层
- 单靠属地就永久指定主主题

### 2.4 `policy_focus`

定义：

- 某属地特有的教育提醒重点、治理重点、制度关注点。

适合承载：

- 本地教育治理重点
- 本地多部门协同重点
- 本地官方持续强调的风险方向
- 本地学校安全工作中稳定存在的关注重点

不应承载：

- 学校停课、统一行动、临时处置等未核验即时结论
- 当前事件状态判断

### 2.5 `delivery_bias`

定义：

- 某属地在不同位形下的呈现偏向，但只能是增强，不能是强拍板。

适合承载：

- `dismissal_1m` 更适合突出什么动作
- `weekly_5m` 更适合显化什么提醒结构
- `holiday_30m` 更适合补什么背景说明

不应承载：

- 直接决定主主题
- 绕过多主题计划直接指定最终正文只写哪个主题

## 3. 属地包不应该包含什么

### 3.1 禁止项总表

| 禁止项 | 原因 |
| --- | --- |
| 弱泛请求下直接输出强 `priorityTheme` | 会把属地包变成默认主主题裁决器 |
| 把属地画像直接等同于单一 `theme` | 会把地区差异误写成固定主题偏见 |
| 绕过多主题计划直接决定 `1m / 5m / 30m` 主主题 | 会让上游规划失效 |
| 把属地差异写成 `TAD OS` 主链默认常量 | 会污染 `DKB / PDE / DPF / PMA / TR` 边界 |
| 用属地包直接推出未核验政策、通知、学校动作 | 会越过事实层与护栏边界 |
| 把属地包写成“本地区永远优先某主题”的长期规则 | 会阻断主题扩面与真实链路显化 |

### 3.2 一句话原则

属地包只做差异增强，不做主主题拍板。

## 4. 属地包在链路中的正确作用时机

### 4.1 正确时机

属地包应当在以下阶段生效：

1. 主题候选或多主题计划已经形成
2. `packKind` 已确定
3. 进入 `requestContext / handoff / quality profile` 的细化增强阶段

### 4.2 建议接入位置

| 模块 | 正确职责 | 属地包可做什么 | 属地包不可做什么 |
| --- | --- | --- | --- |
| `DKB` | 存原始属地事实、制度、规则原料 | 提供地区治理、规则、事实原料 | 不直接做在线主主题裁决 |
| `DPF` | 编译 Pack 资产 | 把属地差异编译为 `region x theme x time-window` 结构化资产 | 不生成默认 `priorityTheme` |
| `PDE` | 形成主题候选、主题计划、强弱信号排序 | 最多把属地差异当辅助证据或 watchlist 候选 | 不让属地包直接拍板主主题 |
| `PMA` | 组装 managed request | 只透传已编译属地差异引用 | 不再解释属地业务本体 |
| `TR` | 执行、handoff、校验、repair | 对每个主题显化属地差异、做正文 guidance、做质量检查 | 不反过来用属地差异重选主主题 |

### 4.3 最关键的时序约束

属地差异应更多用于：

- `theme_rule_delta` 注入
- `regional_expression` 注入
- `weather_special_window` 补强
- `policy_focus` 注入
- `delivery_bias` 增强

而不是用于：

- `P2` 直接产出单一 `priorityTheme`
- 在弱泛请求里抢占主推荐

## 5. 当前代码的主要偏差点

### 5.1 `localityRiskBaseline` 过强

当前 `modules/pma/recommendation-kernel.js` 的 `P2` 仍会基于 `primaryBaseline.priorityTheme` 直接形成主推荐。

这意味着：

- 属地底板仍可能在无更强信号时把请求压成单一主题。
- 属地包仍带有“默认主主题裁决器”的历史语义。

### 5.2 当前属地资产结构不透明

当前属地相关信息分散在：

- `localityPortraits`
- `localityBaselines`
- `regionalProfiles`
- `regional_or_temporal_overlays`
- `regional_governance_basis`
- `localityGuidanceSummary`

但外部很难直接回答：

> 这个地区到底对哪些主题、在哪些时间窗口、有哪类差异。

### 5.3 由此造成的实际问题

- `1m` 的多主题要求容易被上游单一主主题吸走。
- 属地内容更像推荐前段的隐形拍板，而不是正文里的真实显化。
- 属地差异对后链可见性不足，导致正文很难稳定体现本地特点。

## 6. 当前属地资产 -> 目标属地主题差异资产映射表

| 当前资产 | 当前位置 | 当前问题 | 目标资产类型 | 目标位置 |
| --- | --- | --- | --- | --- |
| `localityPortraits` | `packs/school-safety/knowledge/rule-library/school-safety-recommendation-profile-v1.json` | 更像地区画像输入，但容易被上游直接拿去做主题偏置 | `regional_profile_input`（画像输入，不直接裁决） | `packs/school-safety/enrichment/locality/` |
| `localityBaselines.priorityTheme` | 同上 | 把属地差异直接写成主主题裁决字段 | 拆除为 `theme_rule_delta` + `policy_focus` + `weather_special_window`，不再保留默认主主题字段 | `packs/school-safety/enrichment/locality/` |
| `localityBaselines.watchlist` | 同上 | 语义模糊，难区分是主题差异还是提示词 | `theme_rule_delta` 或 `policy_focus` | `packs/school-safety/enrichment/locality/` |
| `localityBaselines.packKindByTimeSlot` | 同上 | 容易变成属地直接拍板位形 | `delivery_bias`（增强，不是强裁决） | `packs/school-safety/prompts/locality/` |
| `localityProfileOverlay` | 同上 | 把地区长期差异和主题裁决混在一起 | `regional_profile_input` 或 `weather_special_window` | `packs/school-safety/enrichment/locality/` |
| `regionalProfiles.enforcedScenarios` | `packs/school-safety/knowledge/rule-library/school-safety-content-quality-profile-v1.json` | 只在质量层可见，前后链不统一 | `theme_rule_delta` + `regional_expression` 的质量可见性约束 | `packs/school-safety/knowledge/rule-library/` + `packs/school-safety/enrichment/locality/` |
| `regional_or_temporal_overlays` | `packs/school-safety/knowledge/rule-library/*` | 当前更偏规则叠加，主题粒度不够统一 | `theme_rule_delta`、`weather_special_window` | `packs/school-safety/knowledge/rule-library/locality/` |
| `regional_governance_basis` 中的 `alignment / consumptionBoundary` | `packs/school-safety/knowledge/fact-source/*` | 事实、差异、表达边界混在一起 | `policy_focus` + `regional_expression` + `delivery_bias` 的来源原料 | `DKB` 原料保留，`DPF` 编译出 locality delta |
| `localityGuidanceSummary / localityGuidanceGuardrail` | `modules/tr/llm-handoff-builder.js` 运行时视图 | 当前是后链摘要，不是源资产 | 继续保留为运行时视图，但来源改成已编译的 locality delta | `TR` 运行时视图 |
| `localityBaseline` 写入 `requestContext` | `modules/pma/managed-request-builder.js` | 当前仍带“baseline”主裁决味道 | 改为 `localityThemeDeltaRefs / localityEnhancementPlan` | `PMA` 只透传引用 |

## 7. 重构后的目标资产结构建议

```text
packs/school-safety/
  enrichment/
    locality/
      regional-profile-inputs.json
      theme-rule-delta.json
      weather-special-window.json
      policy-focus.json
  prompts/
    locality/
      regional-expression.json
      delivery-bias.json
  knowledge/
    rule-library/
      locality-theme-overlays.json
    fact-source/
      <region>-fact-bundles.json
```

### 7.1 各文件职责

- `regional-profile-inputs.json`
  - 只描述地区画像输入，不输出主主题。
- `theme-rule-delta.json`
  - 描述地区对不同主题的差异化 required points / watchpoints / forbidden downscope。
- `weather-special-window.json`
  - 描述地区与天气、季节、地理相关的特殊时间窗口。
- `policy-focus.json`
  - 描述地方教育/治理重点。
- `regional-expression.json`
  - 描述地方表达、家校协同说法、正文偏好。
- `delivery-bias.json`
  - 描述不同位形下的呈现偏向，但不能拍板主题。

## 8. 后续实现必须遵守的禁止项

- 不得再把 `localityRiskBaseline.priorityTheme` 作为弱泛请求默认主主题来源。
- 不得在 `PDE / PMA` 中继续新增新的属地单主题拍板字段。
- 不得把属地差异直接写回 `TAD OS` 主链默认常量。
- 不得让属地包绕过多主题计划直接决定正文只写一个主题。
- 不得让 `TR` 通过属地包反向重选主主题。
- 不得把未核验地方动作、学校动作、即时通知写成属地差异资产。

## 9. 给 Ampere 的最小实施顺序建议

### 9.1 第一阶段：先降权 `priorityTheme`

- 先把 `localityRiskBaseline` 从“主主题候选”降为“辅助差异证据 / watchlist 证据”。
- 先停止弱泛请求下由属地包直接输出强 `priorityTheme` 的路径。

### 9.2 第二阶段：重建属地主题差异资产结构

- 把 `localityPortraits / localityBaselines / regionalProfiles / regional_governance_basis` 重编成：
  - `theme_rule_delta`
  - `regional_expression`
  - `weather_special_window`
  - `policy_focus`
  - `delivery_bias`
- 明确每条资产都带：
  - `regionScope`
  - `theme`
  - `timeWindow`
  - `effectType`
  - `sourceRefs`
  - `consumptionBoundary`

### 9.3 第三阶段：再接回多主题执行链

- 在多主题计划形成后，再把属地差异按 `theme` 逐条注入。
- 让 `TR handoff` 与质量检查消费这些差异资产，真正显化到正文与检查面。

## 10. 与主链边界的关系

本轮固定：

- `DKB / PDE / DPF / PMA / TR` 都不应被属地业务语义污染。
- 属地差异属于 `School Pack` 资产层。
- `TAD OS` 主链只保留通用机制，不保留 School 地区业务默认值。

## 11. 最终固定口径

- 属地包不是默认主题包。
- 属地包不是泛请求主主题拍板器。
- 属地包是 `region x theme x time-window` 的差异资产层。
- 后续实现必须先降权 `priorityTheme`，再重建属地主题差异资产结构，最后再接回多主题执行链。

本轮唯一正式口径是：

> **School Pack 属地包应从“默认主主题裁决器”重构为“region x theme x time-window 的差异资产层”。**
