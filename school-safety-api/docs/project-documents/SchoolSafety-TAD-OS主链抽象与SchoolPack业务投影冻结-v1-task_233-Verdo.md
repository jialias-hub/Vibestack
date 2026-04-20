# TAD OS 主链抽象 vs School Pack 业务投影冻结 v1

任务：`task_233 / Verdo`

更新时间：2026-04-13

## 0. 任务边界

### 0.1 为什么现在做

- 当前 `recommendation-engine -> recommendation-kernel -> managed-request-builder` 在 School Pack 里被实际使用成“智能推荐链”。
- 但对 `TAD OS` 主体来说，这条链本质上应解释为**决策编译链**，不是 School 专属推荐链。
- 最近几轮已经证明：如果不先把“主链机制”和“School 业务语义”拆开，后续天气、属地、学段、时间槽相关优化很容易继续污染主链。

### 0.2 本轮不做什么

- 不改代码。
- 不改文件命名。
- 不新增字段。
- 不优化推荐算法。
- 不调整 `prompt / TR / delivery`。
- 不处理天气、属地、学段的效果问题。

### 0.3 本轮完成口径

本轮只能写：

> **TAD OS 主链抽象与 School Pack 业务投影边界已冻结。**

不能写：

> **主链已完成去污染改造。**

也不能写：

> **School Pack 算法优化已开始。**

## 1. 结论先行

### 1.1 核心结论

- `TAD OS` 主链只保留**通用机制**。
- `School Pack` 只负责自己的**业务投影**。
- `recommendation-*` 是**历史命名**，不等于主链语义。

### 1.2 本轮冻结后的解释方式

从本轮开始，当前这条链的正式解释应为：

```text
请求理解
-> 信号抽取
-> 策略裁决
-> 请求编译
-> 交付治理
```

而不应继续默认解释为：

```text
School 推荐器
-> School 主题判断器
-> School 托管请求拼装器
```

## 2. TAD OS 主链抽象

### 2.1 主链总定义

`TAD OS` 主链是一个**决策编译链**。

它的职责是：

- 把用户请求转成结构化决策对象
- 把多源信号转成可审计裁决
- 把裁决结果编译成可交给下游运行时消费的请求对象
- 把后续交付留在受控治理链中

它**不是**某个业务领域的主题库或推荐器本体。

### 2.2 请求理解

#### 是什么

- 对原始请求做结构化归一：
  - 请求来源
  - 受众
  - 地区
  - 时间
  - 渠道
  - 输入中的显式目标

#### 不是什么

- 不是业务主题裁决。
- 不是事实核验。
- 不是 Pack 语义注入。

#### 主链允许保留的机制

- 输入归一
- 基础上下文提取
- 缺口识别
- 基础歧义标记

### 2.3 信号抽取

#### 是什么

- 将请求中的可消费线索统一抽象为信号：
  - 显式意图信号
  - 动态事实信号
  - 属地基线信号
  - 一般场景信号
  - 受众细化信号

#### 不是什么

- 不是 School 专属的“天气/属地/学段字典”。
- 不是固定的场景白名单。
- 不是 Pack 资产本体。

#### 主链允许保留的机制

- 信号容器
- 信号优先级框架
- 信号冲突识别
- 信号来源审计

### 2.4 策略裁决

#### 是什么

- 在统一优先级框架下决定：
  - 是否可以自动给出主结果
  - 是否需要澄清
  - 是否需要保留次级 watchlist

#### 不是什么

- 不是 School 场景全集。
- 不是 School 主题评分表。
- 不是 School 的时间槽、天气、年级默认值集合。

#### 主链允许保留的机制

- 优先级层级
- 主结果与次结果框架
- 保守澄清机制
- 冲突降级与审计机制

### 2.5 请求编译

#### 是什么

- 把策略裁决结果编译成标准请求对象，供下游 `prepare / TR / handoff` 使用。

#### 不是什么

- 不是 Pack 内容生成器。
- 不是模板拼装器。
- 不是业务字段定义层。

#### 主链允许保留的机制

- 统一 contract 映射
- 请求对象标准化
- 审计元信息透传
- 受控缺口回写

### 2.6 交付治理

#### 是什么

- 确保决策编译后的请求继续进入受控下游：
  - `prepare`
  - `handoff`
  - `draft-check`
  - `repair`
  - `delivery candidate`

#### 不是什么

- 不是正文写作逻辑。
- 不是 Pack 文风本体。
- 不是具体主题的表达合同。

#### 主链允许保留的机制

- 交付状态机
- 审计/追踪
- 受控阻断
- 统一降级与澄清分流

## 3. School Pack 业务投影

### 3.1 定义

`School Pack` 业务投影，是 School 领域把自己的语义资产投到主链机制上的那一层。

它回答的是：

- 这个领域有哪些主题
- 这些主题如何分档表达
- 天气/属地/学段/时间槽在本领域里如何解释
- 如何写成老师发家长群提醒

### 3.2 主题池

以下属于 `School Pack` 业务投影，不属于主链固有语义：

- `anti_drowning`
- `anti_bullying`
- `traffic_safety`
- `extreme_weather_general_safety`
- `fire_emergency_safety`
- `food_safety`
- `home_safety`
- `holiday_travel_safety`
- `activity_sports_safety`

### 3.3 packKind

以下属于 `School Pack` 业务投影：

- `dismissal_1m`
- `weekly_5m`
- `holiday_30m`

主链只允许知道：

- “存在分档治理单元”
- “某个 Pack 会声明它自己的治理单元”

主链不应内建知道：

- 为什么是 `1m / 5m / 30m`
- 这些分档在 School 里分别意味着什么

### 3.4 天气 / 属地 / 学段 / 时间槽

这些都只属于 `School Pack` 当前业务投影，不属于主链默认语义：

- 天气：
  - `weather_now`
  - `warning_status`
  - 极端天气主题映射
- 属地：
  - `district_water_risk_first`
  - `urban_order_risk_baseline`
  - 各区县画像与底板
- 学段：
  - `schoolStage`
  - `gradeDetail`
  - `gradeConsumptionBand`
  - `audienceDepth`
- 时间槽：
  - `dismissal_window`
  - `weekly_window`
  - `holiday_anchor_window`

主链只允许保留：

- “业务 Pack 可以声明自己的信号类型”
- “业务 Pack 可以声明自己的优先级映射”

### 3.5 家长群口吻

以下是 `School Pack` 业务投影：

- 老师发家长群提醒
- 家长可转给孩子听
- 非正式公文腔
- 1530 三档表达合同

这些都不属于主链通用机制。

### 3.6 prompt 资产

以下属于 `School Pack`：

- `trAuthoringPrompt`
- `authoringPromptTemplates`
- `contextSlotSchema`
- `outputFormatRules`
- `repairStrategies`

主链只允许保留：

- “Pack 可提供 prompt 资产”
- “主链可把裁决结果编译给 Pack prompt”

### 3.7 enrichment 资产

以下属于 `School Pack` 业务投影：

- `requiredPointVariants`
- `quality profile`
- `template frames`
- `locality baselines`
- `weather provider bindings`
- `secondary watchlist` 的业务解释

主链不应把这些内容当成通用内置。

## 4. 边界表

### 4.1 主链允许项

| 类别 | 允许保留 |
| --- | --- |
| 请求理解 | 输入归一、缺口识别、基础上下文抽取 |
| 信号抽取 | 信号容器、信号来源、优先级框架、冲突识别 |
| 策略裁决 | 主结果/次结果/澄清框架、保守降级、边界审计 |
| 请求编译 | 标准 contract 映射、标准请求对象、审计透传 |
| 交付治理 | handoff / draft-check / repair / delivery candidate 的状态治理 |

### 4.2 Pack 专属项

| 类别 | 只属于 School Pack |
| --- | --- |
| 主题池 | 各类 School 安全主题 |
| 表达分档 | `dismissal_1m / weekly_5m / holiday_30m` |
| 业务信号解释 | 天气、属地、学段、时间槽的业务含义 |
| 表达口吻 | 老师群提醒、家长群口吻、1530 语气 |
| prompt 资产 | `trAuthoringPrompt` 与其模板/槽位/修补策略 |
| enrichment 资产 | variants、quality、template、baseline、provider |

### 4.3 历史命名污染但当前可接受项

| 当前名称 | 当前可接受解释 | 为什么暂时可接受 |
| --- | --- | --- |
| `recommendation-engine` | 主链外层编排入口 | 是历史文件名，当前不改文件命名 |
| `recommendation-kernel` | 主链策略裁决核心 | 当前承载的是通用裁决机制，而不应被理解为 School 推荐语义本体 |
| `managed-request-builder` | 请求编译器 | 当前名字偏 School 业务，但职责已接近通用请求编译 |
| `recommendation_result` | 决策裁决结果 | 结果对象名历史沿用，可暂接受 |
| `managed_request_candidate` | 编译后的候选请求对象 | 名字历史沿用，可暂接受 |

冻结要求：

- 这些命名当前**可接受，但仅是历史兼容**。
- 不得因为名字还没改，就继续往里面扩写 School 专属语义。

## 5. 直接回答

### 5.1 `recommendation-*` 为什么不等于主链语义

因为当前这些文件名描述的是历史进入路径，不是长期抽象层级。

它们今天真正承担的，是：

- 请求理解
- 信号抽取
- 策略裁决
- 请求编译

而不是“School 推荐系统”本体。

### 5.2 为什么 School Pack 绝不能污染 TAD OS 主链

因为一旦主链直接长出：

- School 主题
- School 时间槽
- School 学段
- School 天气/属地语义
- School 家长群口吻

那么：

- 第二个 Pack 将无法在不改内核的前提下接入
- 当前所谓“主链优化”会一直变成“School 专项补丁”
- `TAD OS` 会退化成 School 项目的包装名

### 5.3 为什么主链只长机制，不长 School 语义

因为主链的可复用性来自：

- 统一机制
- 统一契约
- 统一审计
- 统一降级

而不是来自某个领域当前最常见的业务字段。

## 6. 给后续实现者的冻结要求

### 6.1 允许继续做的事

- 优化主链机制本身
- 优化信号优先级框架
- 优化裁决审计与澄清机制
- 优化请求编译与交付治理机制

### 6.2 不允许借机做的事

- 不允许把 School 的天气/属地/学段语义写回主链默认值
- 不允许把 School 的主题池写成主链硬枚举
- 不允许把 School 的 `1m / 5m / 30m` 写成主链通用档位
- 不允许把 School 的 prompt / enrichment 资产写成主链内置

## 7. 最终冻结口径

- `TAD OS` 主链抽象与 `School Pack` 业务投影边界已冻结。
- `recommendation-engine -> recommendation-kernel -> managed-request-builder` 对 `TAD OS` 来说，正式解释为**决策编译链**，不是 School 专属推荐链。
- `School Pack` 绝不能继续污染 `TAD OS` 主链。
- 主链只长机制，不长 School 语义。
