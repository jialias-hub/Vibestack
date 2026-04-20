# School Pack 人工规则资产清单与补全基线 v1

任务：`task_283 / Verdo`

更新时间：2026-04-15

## 0. 任务边界

### 0.1 为什么做

- 当前 School Pack 已经有一批可运行的主题、Prompt、质检和属地差异资产，但这些规则分散在多个画像文件、Prompt 资产、规则库样例和设计文档里。
- 如果不先把人工规则清单化，后续 `Ampere / TraceWatch / DPF` 仍会依赖口头理解，而不是依赖可追溯资产。
- 本轮目标不是新增运行时代码，而是把“现有可用规则 + 官方补全基线 + LLM 推导缺口”整理成其他 agent 可直接读取的统一索引。

### 0.2 这次不做什么

- 不改任何运行时代码。
- 不把 School 业务语义写回 `TAD OS / PDE / DPF / PMA / TR` 默认机制。
- 不把联网资料直接当成动态事实实时判定结果。
- 不把 `LLM` 推导内容伪装成官方规则。

### 0.3 本轮完成口径

本轮只能写：

> **School Pack 人工规则资产已完成清单化，缺失规则已通过官方资料优先、LLM 辅助的方式形成可追溯补全基线，可供 DPF 编译使用。**

不能写：

> **全国 School 规则库已经完整。**

也不能写：

> **这些规则已经全部进入运行时执行。**

## 1. 盘点原则

### 1.1 统一粒度

本轮把规则整理成“可独立消费的规则单元”，而不是“每个同义短语”。

例如：

- 一个 `packKind` 的长度和分段约束，记为 1 条规则。
- 一个主题的最小行为边界，记为 1 条规则。
- 一个地区的 `region x theme x time-window` 差异，记为 1 条规则。

### 1.2 统一来源标签

本轮只允许 3 类来源：

- `manual_existing`
  - 当前仓库已有人工资产、设计文档、Prompt 资产、规则样例。
- `official_web`
  - 官方网页资料，用作补全基线。
- `llm_inferred`
  - 推导建议，只能作为待人工复核草案。

### 1.3 统一使用边界

- `manual_existing`
  - 可作为当前 Pack 的人工基线。
- `official_web`
  - 可作为 Pack 资产补充依据，但不越过事实层直接生成实时结论。
- `llm_inferred`
  - 只能提示缺口与建议，不得直接当官方规则。

## 2. 本轮已确认的人工已有规则来源

本轮优先盘点了以下现有资产：

- Pack 主画像
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- 1530 表达合同
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json`
- PDE / Policy 画像
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-policy-profile-v1.json`
- 场景注册表
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-scenario-registry-v1.json`
- 三类业务 Prompt 主干
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json`
- 请求策略源码
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/audience-policy.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/time-policy.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/theme-recommendation-policy.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/generation-plan-policy.js`
- 质量画像
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/knowledge/rule-library/school-safety-content-quality-profile-v1.json`
- 推荐画像与属地画像
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/knowledge/rule-library/school-safety-recommendation-profile-v1.json`
- 属地差异设计基线
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-SchoolPack属地主题差异资产重构基线-v1-task_275-Verdo.md`

## 3. 九大规则类别结论

### 3.1 生成位形规则

当前已有人工规则已经能明确：

- `dismissal_1m`
  - 默认 `tagCount=3`
  - 默认 `contentLength≈200`
  - 单段优先
  - 允许轻量家校承接
  - 不允许变成长模块
- `weekly_5m`
  - 默认 `tagCount=5`
  - 默认 `contentLength≈500`
  - 允许 2 到 3 段
  - 必须有回看 / 前瞻 / 家长承接
- `holiday_30m`
  - 默认 `tagCount=7`
  - 默认 `contentLength≈1000`
  - 允许模块化输出
  - 必须有家校协同与留痕确认

扩主题字数增长规则也已存在：

- 每增加 1 个主题，正文预算约增加 `100` 字。

### 3.2 业务 Prompt 主干规则

当前三类业务 Prompt 已经明确：

- 第一行 `{主题}`
- 主题不超过 `15` 字
- 正文从第二行开始
- 不得出现字数统计、备注、解释
- 不得把多主题位形退化成单主题长文
- 不得写成通知、公文、栏目稿

### 3.3 多主题规则

当前已有人工规则已经明确：

- 智能提醒默认主题数：
  - `1m = 3`
  - `5m = 5`
  - `30m = 7`
- 用户标签数超过默认主题数时，按 `tagCount` 扩展计划主题数与正文预算。
- `recommendedTheme` 只是排序锚点，不是替代 `themeRecommendationPlan` 的单主题开关。
- `5m / 30m` 不允许被单一主题吸走。

### 3.4 学段规则

当前正式已有的学段表达主要覆盖：

- `primary_lower`
- `primary_middle`
- `primary_upper`
- `junior_secondary`

结论：

- 小学低段：短句、口令化、动作边界优先。
- 小学中高段：可增加一层原因说明，但仍应保持具体边界。
- 初中：可增加自我约束与同伴责任，但必须保留求助渠道。

缺口：

- `kindergarten`
- `senior_secondary`

本轮已用 `llm_inferred` 形成补全草案，但只能视为待人工复核建议。

### 3.5 场景规则

当前人工资产已清楚覆盖：

- 放学前
- 周度 / 周末前
- 假前
- 家长群提醒
- 校内
- 校外
- 居家
- 上下学路途

缺口：

- “学生口头提醒”仍未形成正式合同，只能保留为补充模式草案，不能反向覆盖当前家长群默认口径。

### 3.6 属地规则

本轮延续 `task_275` 的明确结论：

- 属地包不是默认主题包。
- 属地包不是泛请求主主题拍板器。
- 属地包的正确定位是：
  - `region x theme x time-window` 差异资产层。

当前已有的人工属地资产主要分三类：

- 画像类
  - `urban_pickup_order_school`
  - `waterside_exposure_school`
  - `tourism_crowd_weekend_school`
  - `rural_edge_guardianship_school`
- 历史兼容底板
  - 余杭
  - 临平
- 样例地区差异资产
  - 温州城市层
  - 鹿城区区级层

本轮判断：

- 画像类可继续作为差异增强来源。
- 余杭 / 临平这类 `priorityTheme` 式历史底板只能登记为历史兼容项，后续不应继续扩大。
- 真正应该扩的是主题差异资产，而不是默认主主题底板。

### 3.7 主题规则

当前正式可运行的主题骨架主要包括：

- `traffic_safety`
- `anti_drowning`
- `fire_emergency_safety`
- `anti_bullying`
- `food_safety`
- `home_safety`
- `extreme_weather_general_safety`
- `holiday_travel_safety`

本轮额外补入两类“官方资料已足够提示方向，但仓库尚未正式资产化”的主题：

- `network_safety`
- `mental_health`

这两类目前只能记为：

- `official_gap_baseline`

不能写成：

- 当前 Pack 已正式支持。

### 3.8 输出合同规则

当前人工规则已明确：

- 标题第一行必须用 `{}` 包住
- 主题不超过 `15` 字
- 正文从第二行开始
- 禁止字数统计、备注、解释
- 分段数按位形受限
- 必须保持“老师发家长群提醒”语气

### 3.9 质检规则

当前质检面已经可以整理成以下八类：

- 格式检查
- 多主题检查
- 属地显化检查
- 学段适配检查
- 家长群场景检查
- 安全边界检查
- 禁止项检查
- 是否接近业务直连 Prompt 主干

## 4. 官方联网补全基线

本轮优先使用官方资料作为补全来源，重点包括：

- 教育部暑期安全通知
  - [教育部办公厅关于做好 2025 年中小学暑期安全工作的通知](https://www.moe.gov.cn/srcsite/A06/s3321/202507/t20250702_1199347.html)
- 应急管理部假期安全提示
  - [应急管理部发布五一假期安全提示](https://www.mem.gov.cn/xw/yjglbgzdt/202504/t20250429_527484.shtml)
- 中国气象局预警标准
  - [暴雨预警信号](https://www.cma.gov.cn/kppd/kppdqxkp/yjxl/yjxlsy/202505/t20250506_7041745.html)
  - [雷电预警信号](https://www.cma.gov.cn/kppd/kppdqxkp/yjxl/yjxlsy/202505/t20250506_7041742.html)
  - [高温预警如何分级及防御](https://www.cma.gov.cn/2011xzt/2024zt/20240606/2024060603/202406/t20240607_6355686.html)
- 教育部专题材料
  - [消防安全常识二十条](https://www.moe.gov.cn/jyb_xwfb/moe_2082/2023/2023_zl01/mtbd/202308/t20230818_1075543.html)
  - [食品安全要注意事项](https://www.moe.gov.cn/jyb_xwfb/moe_2082/2023/2023_zl01/mtbd/202308/t20230818_1075558.html)
  - [网络安全不放假](https://www.moe.gov.cn/jyb_xwfb/moe_2082/2023/2023_zl01/mtbd/202308/t20230818_1075550.html)
- 教育部治理与支持文件
  - [加强中小学生欺凌综合治理方案](https://www.moe.gov.cn/srcsite/A06/s3325/201712/t20171227_323198.html)
  - [中小学心理健康工作十条措施](https://www.moe.gov.cn/srcsite/A06/s3325/202505/t20250513_1191381.html)

这些官方资料本轮主要用于三件事：

- 给现有主题补来源锚点
- 给缺失主题建立补全方向
- 给属地和动态天气类表达设置边界

## 5. LLM 辅助补全边界

本轮只允许 `LLM` 辅助补这些内容：

- 学段缺口草案
- 学生口头提醒模式草案
- 规则归纳与分层建议

本轮明确不允许 `LLM` 做的事：

- 假装是官方来源
- 伪造地方规定
- 伪造学校制度
- 伪造天气、通知、政策已生效

所以本轮所有 `llm_inferred` 条目都统一满足：

- `needsHumanReview = true`
- 带 `reasoningSummary`
- 置信度显著低于 `manual_existing`

## 6. 对 DPF / TR 的直接意义

### 6.1 对 DPF

当前这份清单已经可以支持后续把规则分发到以下编译面：

- `dpf.generation_plan_policy`
- `dpf.business_prompt_asset`
- `dpf.theme_recommendation_policy`
- `dpf.theme_rule_asset`
- `dpf.locality_delta`

### 6.2 对 TR

当前这份清单已经可以支持后续整理以下执行约束：

- `tr.output_contract`
- `tr.grade_expression_profile`
- `tr.quality_profile`

## 7. 当前缺口判断

本轮优先缺口不是“再新增一个散规则”，而是以下 5 类：

- `kindergarten` 正式学段合同
- `senior_secondary` 正式学段合同
- `network_safety` 正式主题资产
- `mental_health` 正式主题资产
- 全国更多地区的 `region x theme x time-window` 差异资产

## 8. 交付物

### 8.1 机器可读索引

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/rule-inventory.schema.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/rule-inventory.v1.json`

### 8.2 正式说明文档

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-SchoolPack人工规则资产清单与补全基线-v1-task_283-Verdo.md`

## 9. 本轮结论

- 当前 School Pack 的人工已有规则，已经可以按生成位形、Prompt 主干、多主题、学段、场景、属地、主题、输出合同、质检九类整理成统一索引。
- 缺失部分已优先用官方资料建立补全基线，再用 `LLM` 只补最少的推导建议，并显式标记待人工复核。
- 这份基线已经满足“其他 agent 可直接读取”的要求，也满足后续 `DPF` 编译消费的前置条件。
