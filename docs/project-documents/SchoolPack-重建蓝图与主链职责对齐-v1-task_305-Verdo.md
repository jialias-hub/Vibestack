# School Pack 重建蓝图与主链职责对齐 v1

任务：`task_305 / Verdo`

更新时间：2026-04-16

## 1. 总体定义

### 1.1 为什么现在做

- 当前 `school-safety-api` 已经形成 `PDE-light -> DPF -> PMA -> TR` 的部分雏形，也已经有 `packs/school-safety/*` 这条业务资产线。
- 但学校业务的时间位形、年级差异、属地差异、天气介入、Prompt 主干、质检要求，仍分散在 `PMA / DPF / TR / Pack` 多处。
- 如果不先明确“什么属于主链通用机制、什么属于 School Pack 业务资产”，后续无论是继续做 `1530`、还是未来迁到新 `TAD OS` 工作区，都会继续出现职责混杂。

### 1.2 本轮不做什么

- 不改 `TR` 主流程。
- 不改当前接口协议。
- 不改目录名。
- 不做物理迁移。
- 不新增业务功能实现。
- 不做顺手修补。

### 1.3 本轮完成口径

本轮只能写：

> **School Pack 重建蓝图与主链职责对齐版已固定。**

不能写：

> **School Pack 已完成迁移。**

也不能写：

> **主链已经完成去业务污染实现。**

### 1.4 什么是平台主链

本蓝图中的平台主链，指的是一条**不承载 School 专属语义**的通用机制链：

- `PDE`
- `DPF`
- `PMA`
- `TR`

它们负责：

- 定义合同
- 编译工件
- 解释中性请求
- 加载 Pack
- 执行与校验

它们不负责：

- 1530 位形语义
- 学校安全主题本体
- 学段映射细则
- 属地天气与节点差异
- 家长群表达口吻

### 1.5 什么是业务 Pack

业务 Pack 是某一个业务域的**资产集合 + 编译入口 + 运行时辅助**。

对 `School Pack` 来说，它至少包括：

- 业务输入封套
- source materials
- manual rules
- prompts
- profiles
- knowledge
- signals
- enrichment
- providers
- runtime extensions

业务 Pack 不是平台主链默认值，也不是请求期通用语义。

### 1.6 什么是 Pack 运行时工件

Pack 运行时工件，是由 `DPF` 根据：

- `PDE` 定义的 build strategy 合同
- Pack 自己的资产

编译出来的稳定结果，供 `PMA` 和 `TR` 消费。

运行时工件不是原始资产树，也不是请求期临时拼接字符串。

---

## 2. 五层职责矩阵

### 2.1 总结论

- `PDE`：只定义建包策略与合同，不做请求期解释。
- `DPF`：负责编译 Pack manifest、registry、request artifacts，不做运行时生成。
- `PMA`：负责解释前端输入、选 Pack、选变体、触发编译，不自己承载 School 业务规则正文。
- `TR`：只加载已选 Pack 与已编译工件并执行，不负责主题业务裁决。
- `packs/school-safety`：承载 1530、年段、天气、属地、日期、表达、校验等业务资产。

### 2.2 职责矩阵表

| 模块 | 负责 | 输入 | 输出 | 禁止事项 |
| --- | --- | --- | --- | --- |
| `PDE` | 定义建包策略合同、计划对象、策略命名、输入输出边界 | 通用 contract 需求、Pack build strategy 面 | build strategy contract、策略槽位定义 | 不做请求期解释；不写 School 主题、位形、学段词表 |
| `DPF` | 读取 Pack 资产与 PDE 合同，编译 Pack manifest、registry、request artifacts、runtime artifacts | Pack 资产、PDE build strategy、Pack manifest 声明 | 编译后的 Pack 工件、registry、request artifacts | 不发明 School 业务常量；不做在线请求裁决 |
| `PMA` | 解释前端输入、选择 Pack/Pack 变体、触发 DPF 编译、组装 managed request | 前端字段、`packInput`、DPF 编译结果 | managed request、pack selection、scene bundle compile request | 不自己写 School 正文规则；不直接解释原始 Pack 资产树 |
| `TR` | 加载已选 Pack 和编译工件，做事实绑定、guardrail、handoff、draft-check、repair、delivery | managed request、Pack runtime artifacts、事实绑定结果 | session、handoff、draft-check result、delivery candidate、trace | 不负责主题选择；不负责 School 业务裁决；不解释 Pack 原始规则 |
| `packs/school-safety` | 提供业务资产、业务输入适配、Prompt、signals、enrichment、providers、runtime 辅助 | School 业务资料、manual rules、1530 合同、地区与天气资产 | 供 DPF 编译的原始资产，供 PMA/PTR 按编译结果消费 | 不反向改写主链默认语义；不成为通用内核默认值 |

---

## 3. Pack 标准形态

### 3.1 Pack 以什么形式存在

`School Pack` 应以 **“业务资产目录 + 编译入口 + 运行时辅助”** 的形式存在。

具体来说：

- 原始资产留在 `packs/school-safety/*`
- 编译策略留在 `modules/pde/*` 与 `packs/school-safety/build-strategies/*`
- 编译执行留在 `modules/dpf/*`
- 请求期消费通过 `packs/school-safety/request-adapter.js` 与 `packs/school-safety/request-compiler.js`
- 运行时消费通过 `modules/tr/*` 加载编译工件和 Pack 扩展

### 3.2 Pack 存储在什么位置

当前标准位置应定义为：

`/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/`

这是未来迁移到新 `TAD OS` 工作区时，最适合整体迁出的边界。

### 3.3 Pack 标准目录结构

建议以当前实际目录为基础，固定为下列标准形态：

```text
packs/school-safety/
  README.md
  request-adapter.js
  request-compiler.js
  build-strategies/
  manual-rules/
  source-materials/
  knowledge/
  signals/
  enrichment/
  prompts/
  profiles/
  providers/
  runtime/
  tests/
```

### 3.4 Pack 资产表

| 资产类型 | 目录 | 是否业务专属 | 谁消费 |
| --- | --- | --- | --- |
| manifest 引用源 | `packs/school-safety/build-strategies/` | 是 | `DPF` |
| source materials | `packs/school-safety/source-materials/` | 是 | 人工整理、`DKB/DPF` |
| manual rules | `packs/school-safety/manual-rules/` | 是 | `DPF`、Prompt 编译、`draft-check` |
| knowledge / fact-source | `packs/school-safety/knowledge/fact-source/` | 是 | `DPF`、`TR fact-resolver` |
| knowledge / rule-library | `packs/school-safety/knowledge/rule-library/` | 是 | `DPF`、`TR quality checker` |
| prompts | `packs/school-safety/prompts/` | 是 | `DPF`、`TR llm-handoff-builder`、`llm-node-router` |
| profiles | `packs/school-safety/profiles/` | 是 | `DPF`、`PMA`、`TR` |
| signals | `packs/school-safety/signals/` | 是 | `PMA`、`DPF` |
| enrichment | `packs/school-safety/enrichment/` | 是 | `DPF`、`PMA` |
| providers | `packs/school-safety/providers/` | 是 | `DPF`、`TR` |
| runtime extensions | `packs/school-safety/runtime/` | 是 | `TR` |
| request adapter / compiler | `packs/school-safety/request-adapter.js`、`packs/school-safety/request-compiler.js` | 是 | `PMA`、`DPF` |
| compiled artifacts | 不属于 Pack 原始资产目录，可由 `DPF` 生成并注入请求上下文 | 否，属于运行时编译结果 | `PMA`、`TR` |

### 3.5 manifest

`manifest` 不应被理解成一个孤立 JSON 文件，而应被理解为：

- Pack 身份
- capability 声明
- 可用 provider
- 可用 runtime extension
- 可编译资产入口

它的长期归属应在 `DPF` 的 manifest / registry 管理面，但它引用的内容来自 `packs/school-safety/*`。

### 3.6 capability registry

capability registry 的职责是说明：

- 当前 Pack 可以提供哪些能力
- 哪些能力需要 provider
- 哪些能力需要 runtime extension
- 哪些能力只是 request 期可用

它不应写业务正文规则，只应写能力声明。

### 3.7 source materials

source materials 的作用是：

- 保留指导纲要、人工积累、图片、政策依据等上游资料
- 作为 manual rules 和 Pack 资产的可追溯来源

它属于业务资产来源，不属于主链执行工件。

### 3.8 manual rules

manual rules 是 Pack 的人工规则基线。

它们负责定义：

- 1530 位形合同
- 主题动作边界
- 学段规则
- 属地表达规则
- 天气角色规则
- `draft-check` 检查矩阵

它们不是 `PMA` 和 `TR` 自己内置的常量。

### 3.9 prompts

prompts 应定义为：

- 按 `packKind`
- 按 audience mode
- 按位形结构

组织的业务表达资产。

它们由 `DPF` 编译引用，最终由 `TR` 消费。

### 3.10 profiles

profiles 是 Pack 的结构化配置层，用于表达：

- scenario registry
- pack profile
- policy profile
- llm routing profile
- tracewatch eval profile

它们可以被 `DPF / PMA / TR` 消费，但仍属于 Pack 业务资产。

### 3.11 runtime extensions

runtime extensions 是 Pack 对 `TR` 的辅助接入层，例如：

- template provider
- 1530 runtime extension

它们的职责是适配，而不是重新解释业务规则。

### 3.12 compiled artifacts

compiled artifacts 不是原始业务资产，而是 `DPF` 根据 build strategy 编译出的稳定工件。

它们至少应包含：

- `packManifest`
- `capabilityRegistry`
- `compiledRequestArtifacts`
- `compiledPromptRefs`
- `compiledQualityRefs`
- `compiledSceneBundlePolicy`

---

## 4. 请求期主链串联图

### 4.1 总体串联

```mermaid
flowchart LR
  A["API 输入"] --> B["PMA 请求解释"]
  B --> C["DPF 工件准备/读取"]
  C --> D["TR 加载 Pack 与工件"]
  D --> E["delivery candidate / delivery"]
```

### 4.2 更精确的串联定义

```text
API
  -> PMA 读取前端字段与 packInput.school
  -> PMA 选择 School Pack 与 Pack 变体
  -> DPF 读取 build strategy 与 Pack 资产，提供 request artifacts / runtime artifacts
  -> PMA 组装 managed request
  -> TR 加载 Pack prompt、quality、fact、runtime extension
  -> TR 执行 handoff、draft-check、repair、delivery
```

### 4.3 请求工件表

| 工件名 | 产生者 | 消费方 | 生命周期 |
| --- | --- | --- | --- |
| `packInput.school` | `School Pack request-adapter` / 前端归一化入口 | `PMA` | 单次请求 |
| `packSelection` | `PMA` | `DPF`、`TR` | 单次请求 |
| `compiledRequestArtifacts` | `DPF` | `PMA request-compiler` | 单次请求或短期缓存 |
| `compiledRequestContext` | `School Pack request-compiler` | `PMA`、`TR` | 单次请求 |
| `sceneBundle` | `DPF` 或 `School Pack request-compiler` 基于规则编译 | `TR`、Prompt 编译、`draft-check` | 单次请求 |
| `compiledPromptRefs` | `DPF` | `TR llm-handoff-builder` | 版本级 / 请求级 |
| `compiledQualityRefs` | `DPF` | `TR draft-checker` | 版本级 / 请求级 |
| `managedRequest` | `PMA` | `TR` | 单次请求 |

---

## 5. 非智能推荐模式下的请求解释合同

### 5.1 这不是智能推荐

当前产品口径必须明确写成：

- **大类主题定向生成**
- **系统内部 scene bundle 编译**

而不是：

- 智能推荐
- 自由主题发现
- 无约束主题裁决

### 5.2 前端给什么

前端已知提供：

- 地区
- 年级
- `1m / 5m / 30m`
- 大类主题
- 日期
- 可选天气 / 历史信息

前端不提供：

- 具体场景

### 5.3 PMA 解释什么

在非智能推荐模式下，`PMA` 只负责解释：

- 这次请求属于哪个 `Pack`
- 哪个 `packKind`
- 哪个大类主题
- 需要哪种 audience mode / delivery mode
- 是否需要请求级 scene bundle 编译

`PMA` 不负责：

- 自己推导 School 正文规则
- 自己定义 theme action boundary
- 自己定义 1530 位形含义

### 5.4 DPF 编什么

`DPF` 应基于 build strategy 和 Pack 资产编译出：

- `compiledPackKindPolicy`
- `compiledThemeActionBoundaryCatalog`
- `compiledAudienceModePolicy`
- `compiledLocalityExpressionPolicy`
- `compiledWeatherRolePolicy`
- `compiledSceneBundlePolicy`
- `compiledPromptRefs`
- `compiledQualityRefs`

### 5.5 TR 用什么

`TR` 在非智能推荐模式下只使用：

- 已选大类主题
- 已编译 `packKind` 合同
- 已编译 `scene bundle`
- 已编译 prompt / quality / fact refs

`TR` 不使用未编译的业务原始资产树来重新解释语义。

### 5.6 输入变量作用表

| 变量 | 来源 | 由谁解释 | 影响哪一层 |
| --- | --- | --- | --- |
| 地区 | 前端 | `PMA` 解释为市级地域输入；具体属地差异由 `DPF/Pack` 编译 | `PMA`、`DPF`、`TR` |
| 年级 | 前端 | `School Pack request-adapter` 与 `DPF` 编译策略 | `PMA`、Prompt、`draft-check` |
| `1m / 5m / 30m` | 前端 | `PMA` 解释为显式 `packKind` 或 mode hint | `PMA`、`DPF`、`TR` |
| 大类主题 | 前端 | `PMA` 解释为显式主题选择 | `PMA`、`DPF`、`TR` |
| 日期 | 前端 | `PMA` 解释节点窗口；`DPF` 编译时间角色 | `PMA`、scene bundle、Prompt |
| 可选天气 | 前端或事实链 | `PMA` 仅接收信号输入，角色由 `DPF/Pack` 策略决定 | scene bundle、Prompt、`draft-check` |
| 历史信息 | 前端可选 | `PMA` 作为补充上下文，不可替代主题与位形 | Prompt、`draft-check` 辅助 |

---

## 6. scene bundle 编译合同

### 6.1 scene bundle 是什么

在本蓝图中，`scene bundle` 不是前端字段，也不是 `TR` 临时猜测结果。

它是：

- 在**显式大类主题**已确定之后
- 由系统内部根据规则编译出的
- 一组**高相关子场景 + 动作点 + 表达限制**

### 6.2 scene bundle 由什么组成

建议固定至少包含：

- `themeId`
- `packKind`
- `sceneFocus`
- `actionPoints`
- `weatherRole`
- `dateRole`
- `localityRole`
- `gradeAdaptation`
- `expressionHints`
- `draftCheckTargets`

### 6.3 大类主题如何细化为场景/动作点

以非智能推荐模式为前提，流程应为：

1. 前端明确给出大类主题，例如 `traffic_safety`
2. `PMA` 只确认大类主题与 `packKind`
3. `DPF` 根据 Pack 规则，将该主题编译为对应位形下的 `scene bundle`
4. `TR` 使用 `scene bundle` 组织正文和校验

### 6.4 `1m` 的正式合同

`1m` 不能理解为“随意多主题拼盘”。

本蓝图正式定义：

- `1m` 是 **1 个大类主题下的 1 个主风险场景**
- 在这个主风险场景内，允许展开为 **若干高相关动作点**
- 这些动作点必须围绕同一风险场景，不能拆成多个独立主题

因此：

- 正确形式：`1` 个大类主题 + `1` 个主风险场景 + `1-3` 个动作点
- 错误形式：`1m` 下并列 `3-4` 个主题各写一句

### 6.5 `5m` 的正式合同

`5m` 不是长一点的 `1m`，而是：

- 一个显式大类主题主导
- 允许在其下带出周末相关子场景
- 必须带有：
  - 本周复盘
  - 周末预警
  - 家校提醒

因此 `scene bundle` 应包含：

- 周内观察点
- 周末高发子场景
- 家长协同提醒点

### 6.6 `30m` 的正式合同

`30m` 不是主题堆砌长文，而是：

- 一个显式大类主题主导
- 结合假前 / 节点 / 天气 / 属地差异展开多个专题模块
- 必须覆盖：
  - 风险警示
  - 行为规范
  - 应急处置
  - 家校责任

因此 `scene bundle` 应包含：

- 主题主线模块
- 节点叠加模块
- 天气或属地增强模块
- 家校责任模块

### 6.7 日期、天气、属地如何介入

#### 日期

日期的角色是：

- 判断是否是普通日、周五、周末前、节前、假前窗口
- 为 `scene bundle` 提供节点角色，而不是直接替代主题

#### 天气

天气的角色是：

- 普通天气：提供背景或轻量场景偏置
- 预警天气：在满足规则时提升为主线或核心增强

天气不应：

- 在无天气信号时被强行写入正文
- 直接替代显式大类主题

#### 属地

初期属地边界固定为：

- 至少市级
- 不到区县村

属地的作用是：

- 提供城市级差异化环境偏置
- 为 `scene bundle` 增加高相关场景

属地不应：

- 在这一阶段成为更细颗粒的区县裁决器
- 直接在请求期变成默认主主题选择器

---

## 7. audienceMode / deliveryMode 合同

### 7.1 audienceMode 合同

建议在 `School Pack` 中固定三种 audience mode：

- `student_oral`
- `parent_group`
- `hybrid`

### 7.2 `student_oral`

定义：

- 面向学生现场口头提醒

适用：

- `dismissal_1m`
- `weekly_5m`
- `holiday_30m`

要求：

- 以学生动作边界为主
- 句子更短
- 行为指令明确

### 7.3 `parent_group`

定义：

- 面向家长群同步的书面提醒

适用：

- 1m 的群同步版本
- 5m 的周末同步版本
- 30m 的假前同步版本

要求：

- 明确家长配合点
- 不增加打卡负担
- 不把学校责任完全交给家长

### 7.4 `hybrid`

定义：

- 同时兼顾学生动作提醒和家长承接点的混合模式

适用：

- `weekly_5m`
- `holiday_30m`

要求：

- 先学生动作
- 后家长承接
- 不写成工作通知

### 7.5 deliveryMode 合同

建议将 delivery mode 与 audience mode 分开：

- `deliveryMode` 关注交付形态
- `audienceMode` 关注内容主对象

例如：

- `oral_only`
- `group_sync`
- `oral_plus_group_sync`

这样 `TR` 在执行时只需要看编译工件，不需要理解 School 业务语义。

---

## 8. 未来迁移到 TAD OS 的承接关系

### 8.1 哪些可以原样迁

下列内容未来适合整体迁移：

- `packs/school-safety/manual-rules/*`
- `packs/school-safety/prompts/*`
- `packs/school-safety/profiles/*`
- `packs/school-safety/providers/*`
- `packs/school-safety/runtime/*`
- `packs/school-safety/knowledge/*`
- `packs/school-safety/request-adapter.js`
- `packs/school-safety/request-compiler.js`

这些内容本质上都是 School 业务资产或 School 业务适配层。

### 8.2 哪些必须抽象后再迁

下列内容迁移前必须抽象：

- `modules/pde/*` 中的 build strategy contract
- `modules/dpf/*` 中的 manifest / registry / 编译合同
- `modules/pma/*` 中的 managed request contract
- `modules/tr/*` 中的 Pack 加载接口、runtime extension 接口、quality 接口

它们必须先去掉 School 专属写法，才能成为新 `TAD OS` 工作区的通用层。

### 8.3 哪些必须留在通用层

必须留在通用层的是：

- build strategy contract
- Pack manifest / registry contract
- managed request contract
- `TR` execution contract
- trace / guardrail / handoff / draft-check 的通用协议

这些协议不能继续写成 School 专属字段。

### 8.4 School Pack 中哪些应整体迁移

未来应整体迁移的 School 业务资产包括：

- 1530 位形合同
- 年段规则
- 天气角色规则
- 属地表达规则
- 日期节点规则
- 主题动作边界
- 家长群表达合同
- `draft-check` 业务矩阵

它们不应继续散落在：

- `PMA`
- `DPF`
- `TR`

的业务逻辑文件里。

---

## 9. 新规则放在哪一层：判断准则

### 9.1 放 `PDE`

当一个新规则回答的是：

- 需要哪些策略对象
- 哪个计划对象叫什么
- 输入输出结构是什么

它应放在 `PDE`。

### 9.2 放 `DPF`

当一个新规则回答的是：

- 如何把策略和资产编译成稳定工件
- 如何生成 manifest、registry、compiled artifacts

它应放在 `DPF`。

### 9.3 放 `PMA`

当一个新规则回答的是：

- 如何解释这次前端输入
- 如何选择 Pack / Pack 变体
- 如何触发 scene bundle 编译

它应放在 `PMA`。

但前提是：它只能解释输入和编排，不写业务正文规则。

### 9.4 放 `TR`

当一个新规则回答的是：

- 运行时如何加载工件
- 如何执行 handoff、draft-check、repair、delivery
- 如何记录 trace / audit

它应放在 `TR`。

### 9.5 放 `Pack`

当一个新规则回答的是：

- 1530 怎么定义
- 某年级怎么写
- 某主题该有哪些动作点
- 某天气如何改变场景
- 某属地如何增强表达

它应放在 `packs/school-safety/*`。

---

## 10. 给后续实现者的直接结论

1. `School Pack` 不是主链的一组硬编码字段，而是一整套业务资产。
2. `PDE` 只定义 build strategy 合同，不做请求期解释。
3. `DPF` 只负责编译工件，不发明 School 常量。
4. `PMA` 只解释输入、选 Pack、触发 scene bundle 编译，不写正文业务规则。
5. `TR` 只执行，不负责主题业务裁决。
6. 当前模式不是智能推荐，而是**显式大类主题 + 系统内部 scene bundle 编译**。
7. `1m` 的正式合同已经固定为：**一个大类主题下的一个主风险场景 + 若干高相关动作点**。
8. 未来迁移到新 `TAD OS` 工作区时，应整体迁走 `packs/school-safety/*` 的业务资产，而不是继续把 School 语义散在主链文件里。
