# SchoolSafety-1530指导纲要机器规则化与 PackKind 位形合同 v1

任务：`task_297 / Verdo`

更新时间：2026-04-16

## 0. 任务边界

### 0.1 为什么现在做

- 当前 `manual-rules -> PDE-light -> DPF` 已经有了基础，但 `1530` 指导纲要还停留在人工理解层，没有变成 Pack 可稳定消费的机器规则。
- 如果现在不把 `dismissal_1m / weekly_5m / holiday_30m` 的位形语义固定下来，后面 `PMA`、生成 Prompt、`draft-check` 很容易各自解释一套。
- 本轮的任务就是把指导纲要变成 **School Pack 专属规则资产**，而不是继续把学校业务语义写回通用内核。

### 0.2 本轮不做什么

- 不改请求期代码。
- 不改 `TR`。
- 不改 `TAD OS` 通用 contract。
- 不把学校安全位形语义写成主链默认值。
- 不把执行台账、家访、考核问责全部塞进正文生成。

### 0.3 本轮完成口径

本轮只能写：

> **1530 指导纲要已经被转成 School Pack 可消费的机器规则、Schema 和实施映射，可作为后续 `PMA / DPF / draft-check` 的共同依据。**

不能写：

> **1530 运行时已经完成改造。**

---

## 1. 输入来源

本轮只基于以下输入做机器规则定义：

- `/Users/rick/Desktop/1530安全教育规则包（Rule Pack）指导纲要.md`
- `/Users/rick/Desktop/IMG_7447.PNG`
- `/Users/rick/Desktop/IMG_7448.PNG`
- `/Users/rick/Desktop/IMG_7449.PNG`
- `/Users/rick/Desktop/IMG_7450.PNG`
- `/Users/rick/Desktop/IMG_7451.PNG`
- `/Users/rick/Desktop/IMG_7452.PNG`
- `/Users/rick/Desktop/IMG_7453.PNG`
- `/Users/rick/Desktop/IMG_7454.PNG`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/rule-inventory.v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pde/pack-build-strategy.schema.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-PDE-light建包策略合同定义-v1-task_285-Verdo.md`

---

## 2. 本轮新增产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/1530-packkind-policy.schema.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/1530-packkind-policy.v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-1530指导纲要机器规则化与PackKind位形合同-v1-task_297-Verdo.md`

---

## 3. 为什么要拆成这 8 组机器规则

`1530-packkind-policy.v1.json` 顶层固定为 8 组对象：

1. `packKindPolicies`
2. `tagCountInterpretation`
3. `themeActionBoundaryCatalog`
4. `gradeAdaptationPolicy`
5. `localityExpressionPolicy`
6. `weatherRolePolicy`
7. `audienceModePolicy`
8. `draftCheckPolicyMatrix`

这样拆的原因是：

- `packKindPolicies` 负责回答三个位形各自是什么，不是什么。
- `tagCountInterpretation` 负责固定 `tagCount` 的真正语义，避免一个字段在三个位形里被解释成三套口径。
- `themeActionBoundaryCatalog` 负责把“交通、消防、食品、防溺水、网络、校园、自然灾害、心理健康”变成可复用的主题动作边界目录。
- `gradeAdaptationPolicy` 负责把分龄要求从散文说明变成结构化规则。
- `localityExpressionPolicy` 负责限制属地怎样写，避免属地包再次变成默认主主题裁决器。
- `weatherRolePolicy` 负责固定 P0/P1/P2/P3 天气与动态风险的正文角色。
- `audienceModePolicy` 负责把“学生宣讲 / 家长群同步 / 学生动作 + 家长承接混合稿”分开。
- `draftCheckPolicyMatrix` 负责让后续校验与生成使用同一套位形合同。

这 8 组对象都属于 **School Pack 资产层**，不属于 `TAD OS` 通用内核。

---

## 4. 三个位形合同

### 4.1 `dismissal_1m`

**是什么**

- 每日放学前最后一分钟的单主风险即时提醒。
- 目标是“每日一警示”，只让学生记住一个主风险场景和最多三个动作要求。

**不是什么**

- 不是多主题周度小结。
- 不是专题课。
- 不是家长群任务通知。

**固定规则**

- 只允许 `1` 个主风险场景。
- 最多 `3` 个核心动作要求。
- 正文不超过 `200` 字。
- 即使 `tagCount = 3/4`，也不能展开成 `3/4` 个并列主题。

### 4.2 `weekly_5m`

**是什么**

- 每周五放学前的周度复盘与周末风险提醒。
- 必须同时包含：
  - 本周复盘
  - 周末预警
  - 家校提醒

**不是什么**

- 不是单主题短提醒。
- 不是专题大课。
- 不是工作总结材料。

**固定规则**

- 主题数 `3-5`。
- 正文约 `500` 字，允许上下浮动 `10%`。
- 每个主题都要有风险边界和正确做法。

### 4.3 `holiday_30m`

**是什么**

- 假前 30 分钟的系统性专题安全教育。
- 必须同时包含：
  - 风险警示
  - 行为规范
  - 应急处置
  - 家校责任

**不是什么**

- 不是制度文件转发。
- 不是只做主题罗列。
- 不是把所有台账动作直接写进正文。

**固定规则**

- 模块数 `5-7`。
- 正文约 `1000` 字，允许上下浮动 `10%`。
- 可分段、可模块化，但要保持老师对学生和家长的提醒语气。

---

## 5. `tagCount` 的固定解释

| packKind | 固定语义 | 绝不能解释成什么 |
| --- | --- | --- |
| `dismissal_1m` | `action_point_count` | 独立主题数 |
| `weekly_5m` | `theme_count` | 句子数、动作点数 |
| `holiday_30m` | `theme_module_count` | 段落数、无结构主题数 |

这里必须固定的原因是：

- `dismissal_1m` 的核心是单主风险场景，不是多主题压缩版。
- `weekly_5m` 的核心是周末主题数量和周度结构。
- `holiday_30m` 的核心是专题模块数量和系统性结构。

如果这一层不固定，后面会出现：

- `1m` 被误写成多主题正文；
- `5m` 被误写成几个动作点拼接；
- `30m` 被误写成松散长文。

---

## 6. 主题动作边界目录

本轮固定的主题目录是：

- 交通安全
- 消防安全
- 食品安全
- 防溺水安全
- 网络安全
- 校园安全
- 自然灾害安全
- 心理健康

这些主题都不是“任意主题名称”，而是 **动作边界目录**。

每个主题都固定四件事：

- 核心风险重点
- 允许表达的动作语义
- 不允许越界的语义
- 最小表达形状

例如：

| 主题 | 必须至少说到什么 | 不该说什么 |
| --- | --- | --- |
| 交通安全 | 路口/接送/骑乘中的禁止动作与正确做法 | 让学生指挥交通 |
| 消防安全 | 不玩火、远离烟火、求助和撤离 | 让学生扑灭超范围火灾 |
| 防溺水 | 远离危险水域、先呼救、找大人 | 让学生下水救人 |
| 自然灾害 | 基于天气信号说避险动作 | 没有天气信号时强写天气主线 |
| 心理健康 | 情绪表达、求助路径、支持性语言 | 诊断、贴标签、极端案例渲染 |

这意味着后续：

- `PMA` 不能把主题只当成名字；
- `DPF` 需要把主题动作边界编译成可消费骨架；
- `draft-check` 需要检查“有没有动作边界”，而不只是主题词有没有出现。

---

## 7. 分龄适配规则

本轮固定 5 档学段：

- `kindergarten`
- `primary_low`
- `primary_high`
- `junior_secondary`
- `senior_secondary`

每档都固定：

- 风险重点
- 语言要求
- 必须做什么
- 必须避免什么
- 在 `1m / 5m / 30m` 下的主题数与动作点上限

### 7.1 最重要的差异

- 幼儿园：
  - `dismissal_1m` 只允许 `1` 个动作要求。
  - 只说身边场景，不讲复杂原理。
- 小学低段：
  - 重点是“能做什么 / 不能做什么”。
  - 不使用复杂术语。
- 小学高段：
  - 可以加入基础责任意识与简单应急处置。
- 初中：
  - 可以加入法治常识、社交边界、网络与诈骗风险。
- 高中：
  - 可以加入风险预判、法律责任、社会实践场景，但仍不能写成行政训话。

---

## 8. 属地、天气、受众三类边界

### 8.1 属地表达边界

**允许写**

- 临水、山区、城区、农村这类属地类型。
- 与主题直接相关的环境差异。
- 对学生动作边界有实际影响的属地提醒。

**不允许写**

- 编造具体地名、校名、事故地点。
- 把属地画像当成弱泛请求下的默认主主题拍板器。
- 机械堆地名而没有动作差异。

### 8.2 天气角色边界

| 层级 | 可以影响什么 | 不可以做什么 |
| --- | --- | --- |
| `P0` | 可直接覆盖默认主题，锁定主主题与位形方向 | 不得交给 `LLM` 重新判断真假 |
| `P1` | 可上升为核心主题 | 不得写成未核验的政策结论 |
| `P2` | 默认只作背景或补充 | 有 `P0/P1` 时不得抢主主题 |
| `P3` | 只作兜底主题 | 不得压过已验证动态风险 |

同时固定：

- 无天气信号时，不强行写天气。
- 天气现象可以写，官方预警结论只能来自已验证事实。

### 8.3 受众模式边界

固定三种模式：

- `student_announcement`
- `parent_group_sync`
- `student_action_parent_followup`

其中：

- 学生现场稿必须以学生动作边界为主。
- 家长群同步稿必须有家长协同点，但不能变成打卡清单。
- 混合稿必须先学生动作、后家长承接，不能只剩家长责任。

---

## 9. 这些规则分别进入哪里

### 9.1 进入生成 Prompt

应进入生成 Prompt 的有：

- `packKindPolicies`
- `tagCountInterpretation`
- `themeActionBoundaryCatalog`
- `gradeAdaptationPolicy`
- `audienceModePolicy`
- `weatherRolePolicy` 中已经被事实层验证后的角色约束
- `localityExpressionPolicy` 中允许主线/背景表达的边界

原因：

- 这些内容直接决定“正文该怎么写、写多少、写成什么语气、哪些不能写”。

### 9.2 进入 PMA 推荐

应进入 `PMA` 推荐解释的有：

- 三个位形的时间定位与主题数量上限
- `tagCount` 的三种固定语义
- `weatherRolePolicy` 的 P0-P3 优先级
- `localityExpressionPolicy` 的主线条件和背景条件

不应进入 `PMA` 的有：

- 告知书回执
- 家访覆盖率
- 影像留存
- 教师培训与考核

原因：

- `PMA` 负责请求解释与推荐，不负责执行管理。

### 9.3 进入 DPF 编译

应进入 `DPF` 编译的有：

- 三个位形合同
- 主题动作边界目录
- 学段适配策略
- 属地表达策略
- 天气角色策略
- 受众模式策略
- `draft-check` 检查矩阵

原因：

- 这些都是静态规则资产，适合在编译期整理成稳定产物。

### 9.4 进入 `draft-check`

应进入 `draft-check` 的有：

- `draftCheckPolicyMatrix`
- `tagCountInterpretation`
- 天气角色边界
- 属地可见与越界判断
- 家校责任与家长负担禁区

原因：

- 校验层要检查的是“位形合同是否被遵守”，而不是只查关键词。

### 9.5 暂时不进入正文生成，只进入未来执行管理模块

这类规则包括：

- 班级安全日志
- 班会记录
- 家长群截图留存
- 告知书回执 100% 回收
- 特殊群体电话家访
- 影像资料与备案
- 教师培训、绩效考核、问责

原因：

- 这些是执行治理规则，不是正文生成规则。
- 可以在未来台账模块、执行管理模块或合规审计模块中消费。

---

## 10. 为什么这样定义不会污染内核

本轮的规则全都放在：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/`

这意味着它们属于：

- `School Pack` 资产

而不属于：

- `DKB`
- `PDE` 通用机制
- `DPF` 通用机制
- `TR` 通用机制

换句话说：

- `TAD OS` 通用层只负责读这些规则。
- 学校业务语义仍然留在 `School Pack` 自己的资产里。

---

## 11. 给 Ampere 的最小实施建议

建议顺序如下：

1. 先让 `DPF` 能读取 `1530-packkind-policy.v1.json`。
2. 再把三个位形合同编译进 `generationPlan / outputContract / draftCheckContract`。
3. 再把 `tagCountInterpretation` 接入 `PMA` 的位形解释。
4. 再把 `themeActionBoundaryCatalog + gradeAdaptationPolicy + audienceModePolicy` 接入 Prompt 编译。
5. 最后把 `draftCheckPolicyMatrix` 接入 `draft-check` 的正式检查项。

本轮不建议先做的事：

- 不先改 `TR`。
- 不先碰执行台账模块。
- 不先把属地治理要求做成实时主题拍板逻辑。

---

## 12. 一句话结论

本轮已经把 `1530` 指导纲要变成了 **School Pack 可消费的机器规则和位形合同**。后续实现应按这份资产读取、编译和校验，而不是再让不同模块各自解释 `1m / 5m / 30m` 的业务语义。
