# SchoolSafety PDE-light 建包策略合同定义 v1

任务：`task_285 / Verdo`

更新时间：2026-04-16

## 0. 任务边界

### 0.1 为什么现在做

- 现在的 `PDE` 还不是成熟模块，继续让实现侧在代码里猜“哪些规则进哪个计划”，会让边界再次混乱。
- `task_283` 已经把 `manual-rules` 盘清楚，当前最合适的下一步，是把“这些规则怎样进入建包策略”定义成一个轻量合同。
- 本轮只定义：
  - `rule-inventory.v1.json`
  - `pack-build-strategy.v1`
  - `DPF` 可消费的计划映射关系

### 0.2 这次不做什么

- 不做完整 `PDE` 重构。
- 不迁移历史 `pdeProfile`。
- 不改 `PMA / TR` 运行时。
- 不把请求期解释职责从 `PMA` 挪走。

### 0.3 本轮完成口径

本轮只能写：

> **PDE-light 建包策略合同已定义，用于把 School Pack 人工规则资产转成 DPF 可消费的建包策略；本轮不做完整 PDE 重构，不改请求期实现。**

不能写：

> **PDE 已经完成模块化实现。**

## 1. PDE-light 的定位

### 1.1 是什么

本轮的 `PDE-light` 只是一层 **建包策略合同层**。

它只回答三个问题：

- 哪些规则可以进入 `DPF` 的正式编译面。
- 这些规则进入哪个计划对象。
- 这些规则属于硬约束、建议还是待人工复核。

### 1.2 不是什么

它不是：

- 请求期解释模块。
- 实时推荐模块。
- `PMA` 的替代层。
- `TR` 的回检实现层。

### 1.3 与当前模块的关系

当前边界明确如下：

| 模块 | 当前职责 |
| --- | --- |
| `manual-rules/rule-inventory.v1.json` | 规则资产清单 |
| `modules/pde/pack-build-strategy.schema.json` | PDE-light 合同定义 |
| `packs/school-safety/build-strategies/*.json` | 当前 Pack 的具体建包策略 |
| `modules/dpf/*` | 读取建包策略并编译成稳定产物 |
| `modules/pma/*` | 请求期解释与 managed request 组装 |
| `modules/tr/*` | 成稿、回检、修补执行 |

## 2. 统一输入输出

### 2.1 输入

PDE-light 当前只消费一个统一输入：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/rule-inventory.v1.json`

### 2.2 输出

PDE-light 当前只定义 7 个建包计划对象：

- `generationPlan`
- `themeRecommendationPlan`
- `localityExpressionPlan`
- `audiencePlan`
- `timePlan`
- `outputContract`
- `draftCheckContract`

这 7 个对象都服务于：

- `DPF` 编译期

不直接服务于：

- `PMA` 请求期解释
- `TR` 运行时执行

## 3. 三类规则强度

### 3.1 硬约束

进入硬约束必须同时满足：

- `status = active_manual`
- `sourceType = manual_existing`
- `needsHumanReview = false`
- 优先级通常在 `P0 / P1`

这类规则可以直接进入：

- `DPF` 正式编译面

### 3.2 建议

建议类规则允许来自：

- `active_manual`
- `legacy_manual`
- `official_gap_baseline`

但它们只作为：

- 排序提示
- 表达偏向
- 兼容读取
- 扩面候选

不能直接变成运行时硬阻断。

### 3.3 待人工复核

待人工复核类规则统一满足：

- `sourceType = llm_inferred`
  或
- `needsHumanReview = true`

这类规则只能进入：

- `pendingReviewSelectors`

不能进入：

- 运行时强约束

## 4. 七个计划对象的映射口径

## 4.1 `generationPlan`

### 进入内容

- `generation_pack_kind_rule`
- 部分 `multi_theme_rule`
  - `multi.default_theme_count`
  - `multi.tag_count_expansion`

### 不进入内容

- 主题拍板逻辑
- 属地主主题底板
- 学段表达细节

### 当前定义

`generationPlan` 只回答：

- 位形默认主题数
- 默认字数
- 扩主题字数增长
- 分段模式
- 每主题展开预算

### 强度

- 位形默认值：硬约束
- 多主题不替代正文计划：建议说明

## 4.2 `themeRecommendationPlan`

### 进入内容

- `multi_theme_rule`
  - 默认主题数
  - `tagCount` 扩展
  - 主主题不能替代多主题计划
- `theme_rule`
  - 只作为主题池与主题说明来源
- `locality_rule`
  - 只限正式差异资产，且只作提示

### 不进入内容

- `legacy_manual` 的属地 `priorityTheme` 底板强拍板
- `official_gap_baseline` 的缺失主题直接变成现阶段运行时主题

### 当前定义

`themeRecommendationPlan` 只回答：

- 推荐计划里可用的主题池
- 默认主题数量
- 候选排序和 watchlist 来源
- 多主题不能被单主题吸走

### 强度

- 多主题数量规则：硬约束
- 主题骨架与属地提示：建议
- 缺失主题补全：待后续人工整理

## 4.3 `localityExpressionPlan`

### 进入内容

- `locality.region_theme_time_window_boundary`
- 正式 `locality_rule`
  - `locality.portrait.*`
  - `locality.wenzhou.*`
  - `locality.lucheng.*`

### 不进入内容

- 历史 `priorityTheme` 式底板作为新默认强约束

### 当前定义

`localityExpressionPlan` 只回答：

- 地区差异如何增强主题表达
- 哪些地区差异只能作为 watchlist 或表达补充
- 哪些推断必须禁止

### 强度

- “属地只做差异增强、不做主主题拍板”：硬约束
- 历史底板：兼容建议

## 4.4 `audiencePlan`

### 进入内容

- `grade_band_rule`
- `scene.parent_group_delivery`

### 暂不进入强约束的内容

- `grade.kindergarten.gap_baseline`
- `grade.senior_secondary.gap_baseline`
- `scene.student_oral_delivery.gap_baseline`

### 当前定义

`audiencePlan` 在 PDE-light 中只回答：

- 默认受众是谁
- 学段表达差异如何分层
- 家长群口吻是不是默认交付对象

### 不负责

- 从前端字段实时解释受众是谁

这个仍由：

- `PMA`

负责。

## 4.5 `timePlan`

### 进入内容

- `scene.dismissal_window`
- `scene.weekly_window`
- `scene.holiday_anchor_window`

### 当前定义

`timePlan` 只回答：

- 哪些时间窗口对应哪类位形
- 场景时间槽对应的结构目标

### 不负责

- 解析当前请求是不是周末
- 解析当前是不是假前
- 解析 `requestTime`

这些仍属于：

- `PMA` 请求期解释

## 4.6 `outputContract`

### 进入内容

- `output_contract_rule`
- `business_prompt_backbone_rule`
- `scene.parent_group_delivery`
- `multi.anti_absorption_guardrail`

### 为什么 `business_prompt_backbone_rule` 放这里

这轮用户要求只定义 7 个计划对象，没有单独新增 `businessPromptBackbonePlan`。

因此本轮明确：

- `business_prompt_backbone_rule`
  - 进入 `outputContract.authoringBackboneRules`

也就是：

- 它仍然保留写作主干意义
- 但在 PDE-light 合同里，不单独再开一个计划对象

### 当前定义

`outputContract` 只回答：

- 标题怎么写
- 正文从哪里开始
- 分段上限
- 家长群口吻边界
- 多主题正文不能被单主题吸附
- 业务主干写作要求

## 4.7 `draftCheckContract`

### 进入内容

- `quality_rule`
- `output_contract_rule`
- `grade_band_rule`
- `theme_rule`
- `locality.region_theme_time_window_boundary`
- `multi.anti_absorption_guardrail`

### 作为建议进入的内容

- 正式 `locality_rule`
  - 用于属地显化和越权检查
- `official_gap_baseline`
  - 只作为未来主题扩面的参考，不进入现阶段强校验

### 当前定义

`draftCheckContract` 只回答：

- 该检查什么
- 这些检查属于哪类来源
- 哪些是强检查
- 哪些只是辅助提示

它不定义：

- `TR` 具体怎么写检查代码

## 5. 规则类别到计划对象的总表

| 规则类别 | 主要进入 | 次要进入 | 当前强度 |
| --- | --- | --- | --- |
| `generation_pack_kind_rule` | `generationPlan` | `timePlan` 说明层 | 硬约束 |
| `business_prompt_backbone_rule` | `outputContract` | `draftCheckContract` | 硬约束 |
| `multi_theme_rule` | `generationPlan`、`themeRecommendationPlan` | `outputContract`、`draftCheckContract` | 混合，主规则硬、边界有建议 |
| `grade_band_rule` | `audiencePlan` | `draftCheckContract`、`outputContract` | 正式学段为硬，缺失学段待复核 |
| `scene_rule` | `timePlan`、`audiencePlan` | `outputContract` | 按场景拆分，家长群为硬，学生口头为待复核 |
| `locality_rule` | `localityExpressionPlan` | `themeRecommendationPlan`、`draftCheckContract` | 差异边界为硬，历史底板为建议 |
| `theme_rule` | `themeRecommendationPlan` | `draftCheckContract` | 主题骨架强，缺失主题只作参考 |
| `output_contract_rule` | `outputContract` | `draftCheckContract` | 硬约束 |
| `quality_rule` | `draftCheckContract` | 无 | 硬约束 |

## 6. 哪些规则暂不进运行时强约束

本轮明确以下三类不进入运行时强约束：

### 6.1 `official_web`

原因：

- 这些条目当前主要是补全基线，不是已经整理好的 Pack 正式资产。

处理方式：

- 只能进入 guidance
- 后续如需强约束，必须先人工整理回 `manual_existing`

### 6.2 `llm_inferred`

原因：

- 只是推导建议，不能假装成正式规则。

处理方式：

- 只进入 `pendingReviewSelectors`

### 6.3 `legacy_manual`

原因：

- 这类条目往往带有历史兼容痕迹，尤其是属地主题底板。

处理方式：

- 只保留兼容提示
- 不得继续扩大成新的默认强约束

## 7. 与旧 `pdeProfile` 的关系

### 7.1 本轮不迁移旧画像

本轮明确：

- 不迁移历史 `pdeProfile`
- 不清理现有命名
- 不回头重写已有消费代码

### 7.2 本轮只新增一层可替换合同

目标是先固定：

- `rule-inventory.v1.json`
  ->
- `pack-build-strategy.v1`
  ->
- `DPF` 编译消费

这样后续如果要逐步清理旧 `pdeProfile`，实现侧就不需要重新猜映射规则。

## 8. 产物

- 正式文档：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-PDE-light建包策略合同定义-v1-task_285-Verdo.md`
- 机器合同：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pde/pack-build-strategy.schema.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/build-strategies/school-safety-pack-build-strategy.v1.json`
- 模块说明：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pde/README.md`

## 9. 本轮结论

- `PDE-light` 当前已经被定义为“建包策略合同层”，不再被误认为请求期实现模块。
- `manual-rules` 到 `pack-build-strategy.v1` 的映射口径已经明确：
  - 哪些规则进哪个计划
  - 哪些是硬约束
  - 哪些只是建议
  - 哪些必须人工复核
- 这轮定义完成后，`Ampere` 下一步可以直接按策略合同去做 `DPF` 编译消费，而不需要继续在代码里猜边界。
