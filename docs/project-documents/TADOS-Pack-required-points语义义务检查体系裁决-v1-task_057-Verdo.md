# TAD OS Pack required points 语义义务检查体系裁决 v1

- 任务编号：`task_057 / Verdo`
- 时间：2026-04-22
- 任务线：平台主线治理 + School API 交付保障
- 层级归属：`Pack required point contract + TR draft-checker 通用执行层`
- 任务性质：Pack 合同与检查体系共性问题裁决
- 本轮性质：只做裁决和实施清单，不做实现

## 1. 为什么做

`S53_F` 暴露的是一个具体样例，但根因不是 `food_safety` 本身。

当前很多 `required point` 仍然按下面这套旧逻辑在工作：

- 优先命中固定短语
- 再命中 variants
- 再命中 keyword groups
- 再用少量主题硬编码特判
- 最后再让受限 semantic assist 兜一下

这会把“必须覆盖的语义义务”误做成“必须复读某句标准话术”，结果就是：

- 自然表达被误杀成 `missing_required_point`
- repair 被逼着补模板句
- 模型越来越像在复读 Pack 示例
- 所有主题都会被同一个机制误伤

所以本轮不是修 `food_safety`，而是正式裁定：

> **`required point` 代表必须覆盖的语义义务，不代表必须复述固定短语。**

## 2. 当前根因定位

当前误杀的根因已经很明确，主要集中在两层：

### 2.1 `TR` 当前仍以固定短语和关键词组为主判据

- `draft-checker` 先走 `isRequiredPointCovered(point.pointId, text, point.instruction)`：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:424`
- 该函数实际来自 `short-channel-policy.js`，本质是“variants + fallbackInstruction 的 exact includes”：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/short-channel-policy.js:244`
- `draft-checker` 还保留了大量 `pointId -> 专题硬编码关键词逻辑`：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:251`

结论：

> **现在的主责任层不是模型，而是 draft-checker 的检查语义还停留在“短语命中制”。**

### 2.2 `Pack` 当前编出来的 `semanticRequired` 仍主要是关键词组

- `request-compiler` 会把 point entry 的 `canonicalText / coreMeaning / oralRenderingHint / variants` 抽成 `keywordGroups`：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:168`
- 编译后的 `draftCheckContract.semanticRequired` 目前仍是：
  - `pointId`
  - `summary`
  - `keywordGroups`
 见：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:440`

结论：

> **Pack 还没有把 required points 编成“语义义务合同”，而是主要编成“关键词命中合同”。**

## 3. 一句话硬口径

**required point 必须被定义为“必须覆盖的语义义务”，不是“必须出现的固定短语”。Pack 可以提供示例，但示例不能成为唯一验收标准；TR 只能执行 Pack 编译后的 evidence contract，不得理解或硬编码交通、食品、居家等主题话术。**

## 4. required points 统一分层

从本裁决开始，所有 Pack 的 required points 统一分成至少五类。

## 4.1 `immutable_fact`

- 是什么：必须原样保留的事实、法规名、锁定片段、正式锚点
- 不是什么：可自由改写的动作提示
- 谁负责产生：`Pack / DPF`
- 谁负责消费：`TR draft-checker`
- 谁不能写：`TR`

检查方式：

- 允许 `exact match`
- 不允许语义近似替代
- 不允许 semantic assist 自由改写

适用示例：

- 法规名
- 已锁定的正式事实短语
- 必须原样保留的标题锚点

## 4.2 `format_requirement`

- 是什么：标题、段落、字数、结尾、位形结构等格式义务
- 不是什么：业务主题动作点
- 谁负责产生：`Pack / DPF`
- 谁负责消费：`TR draft-checker`
- 谁不能写：`TR`

检查方式：

- 允许结构检查
- 允许 exact / regex / range check
- 不依赖语义模型

适用示例：

- 标题必须在第一行且包在 `{}`
- `dismissal_1m` 字数上限
- 结尾必须是完整总结句

## 4.3 `semantic_obligation`

- 是什么：必须表达的动作点、风险边界、求助顺序、禁行动作
- 不是什么：固定模板句
- 谁负责产生：`Pack / DPF`
- 谁负责消费：`TR draft-checker`
- 谁不能写：`TR`

检查方式：

- 不能只做 exact match
- 不能只看单一同义词表
- 应按 evidence slots、acceptable paraphrase groups、negative evidence 做组合判定
- 允许受控 semantic assist，但不能无约束让 LLM 拍脑袋

适用示例：

- 过路口先停、看清再过
- 不买不吃来源不清零食
- 不爬高临窗
- 起火先远离、求助、不乘电梯

## 4.4 `fact_admitted_obligation`

- 是什么：依赖天气、属地、节假日、日期角色、实时风险等事实准入后才生效的义务
- 不是什么：默认总要写的附加句
- 谁负责产生：`Pack / DPF`
- 谁负责消费：`TR draft-checker`
- 谁不能写：`TR`

检查方式：

- 必须先检查 `fact admission`
- 未准入时，不得强制检查
- 已准入时，只检查动作边界，不检查固定句式

适用示例：

- 雨天路滑时“慢行、避开积水”
- 高温食品安全时“注意变质、冷链保存”
- 假前时段才检查假前集中教育

## 4.5 `audience_scoped_obligation`

- 是什么：因受众模式、年段、位形不同而表达范围不同的义务
- 不是什么：同一套固定话术分发给所有受众
- 谁负责产生：`Pack / DPF`
- 谁负责消费：`TR draft-checker`
- 谁不能写：`TR`

检查方式：

- 必须结合 `audienceModeScope + gradeBandSensitivity`
- 允许同一语义义务在不同受众下有不同 evidence slots
- 不允许把 parent_group 的表达要求套给 student_oral

适用示例：

- `student_oral` 强调孩子立刻可执行动作
- `parent_group` 强调提醒、看护、协同承接
- 低学段与高学段的解释深度不同

## 5. 每类检查方式裁决

## 5.1 哪些能 `exact match`

仅限：

- `immutable_fact`
- 少数强格式对象
- 被显式锁定不可改写的 canonical text

不适用于：

- 普通动作点
- 风险边界
- audience/grade 变体表达

## 5.2 哪些只能走 `evidence slots / keyword groups`

适用于：

- `semantic_obligation`
- `audience_scoped_obligation`
- `fact_admitted_obligation`

但要注意：

- `keywordGroups` 只能是证据槽的一部分
- 不能再是唯一判定标准

## 5.3 哪些必须依赖 `fact admission`

以下必须先看事实准入，再决定要不要检查：

- 天气增强点
- 属地增强点
- 节假日前置点
- 实时风险增强点

正式口径：

> **未准入事实不得强制要求表达；已准入事实也只提供动作边界，不提供固定句式。**

## 5.4 哪些需要语义辅助，但不能让 LLM 自由拍脑袋

只针对：

- `semantic_obligation`
- `audience_scoped_obligation`
- `fact_admitted_obligation`

语义辅助约束：

- 必须白名单 pointId
- 必须带 `semanticAtoms / evidenceSlots`
- 只能回答：
  - `semantic_assisted_pass`
  - `semantic_uncertain_repair_hint`
  - `semantic_no_match`
- 不能自创主题
- 不能新增 required point
- 不能改事实
- 不能替 Pack 决定“差不多算覆盖”

## 6. `semantic_obligation` 最小合同结构

从本裁决开始，Pack 侧最小合同至少包含：

- `pointId`
- `semanticIntent`
- `requiredEvidenceSlots`
- `acceptableParaphraseGroups`
- `negativeEvidence`
- `forbiddenSubstitutions`
- `factAdmissionDependency`
- `audienceModeScope`
- `gradeBandSensitivity`
- `sceneScope`

### 字段解释

#### `pointId`

- 是什么：义务点唯一标识
- 谁负责写：`Pack`
- 谁负责读：`DPF / TR`

#### `semanticIntent`

- 是什么：这个点必须表达的语义目标
- 不是什么：建议模型照抄的话术

示例：

- `traffic_safety.road_crossing_boundary`
  - `过路口前先停、观察、确认安全后再通过`

#### `requiredEvidenceSlots`

- 是什么：必须命中的语义证据槽
- 不是什么：同义词堆

示例：

- `scene_actor`
- `risk_object`
- `required_action`
- `forbidden_action`
- `help_channel`

#### `acceptableParaphraseGroups`

- 是什么：每个 evidence slot 可接受的表达组
- 不是什么：唯一合法句式

#### `negativeEvidence`

- 是什么：出现后说明语义可能跑偏的反向证据

示例：

- 交通点里如果只提“接送点秩序”，但没提“过路口观察”，不能算覆盖过街义务

#### `forbiddenSubstitutions`

- 是什么：哪些表达不能替代本义务

示例：

- `不打闹` 不能替代 `看清再过`
- `注意安全` 不能替代 `不买不吃来源不清食品`

#### `factAdmissionDependency`

- 是什么：该义务是否依赖天气、属地、节假日、实时风险等事实准入

示例：

- `ordinary_rain`
- `pre_holiday_window`
- `locality_overlay_hit`

#### `audienceModeScope`

- 是什么：该义务适用于哪些受众模式

#### `gradeBandSensitivity`

- 是什么：学段差异如何影响证据槽和表达判据

#### `sceneScope`

- 是什么：该义务只在哪些场景、位形、主题下强制生效

## 7. 旧 `variants / positiveExamples / canonicalExpression` 的地位

正式裁决如下：

### `variants`

- 只能作为：
  - 离线示例
  - 编译时辅助证据来源
  - evidence slot 候选材料
- 不能作为：
  - 唯一验收标准
  - 运行期 fallback 句库
  - repair 必补固定短语

### `positiveExamples`

- 只能作为：
  - 离线评估样本
  - 作者参考
  - 迁移比对
- 不能作为：
  - required point 验收标准
  - 模型必须复述的模板句

### `canonicalExpression`

- 只能作为：
  - 义务语义的规范表达参考
  - 机械复读检测的对照文本
- 不能作为：
  - required point 的唯一命中条件

正式口径：

> **旧 `variants / positiveExamples / canonicalExpression` 全部降级为“辅助证据或离线示例”，不得再成为唯一判定标准。**

## 8. 缺合同时的行为

如果 Pack 未提供语义义务合同：

- 不能退回固定短语兜底
- 不能退回 `variants` 兜底
- 不能退回 `canonicalExpression` 兜底

系统行为按严重度分三档：

### A. 可用首稿存在，且问题不阻断交付

- 允许：`restricted_partial_repair`
- 输出：受限交付 + 结构化诊断

### B. 可用首稿存在，但缺失的是当前主题关键义务合同

- 允许：受限交付
- 必须记录：`required_point_semantic_contract_missing`

### C. 首稿不可用，且关键义务合同缺失

- 必须：显式失败
- 推荐失败码：
  - `required_point_semantic_contract_missing`
  - `required_point_fact_admission_contract_missing`
  - `required_point_audience_scope_contract_missing`

## 9. 主链边界

### `TR` 只执行通用 evidence contract

正式要求：

- `TR` 只认：
  - evidence slots
  - admissibility
  - negative evidence
  - forbidden substitutions
  - audience / grade / scene scope

### `TR` 不能做什么

- 不能写交通、食品、居家、消防等主题话术
- 不能继续在 `modules/tr/*` 里扩更多 `pointId -> 关键词特判`
- 不能让 `isRequiredPointCovered` 继续作为 required point 主判据

### 主题语义必须来自哪里

- 必须来自 `Pack` 编译后的 required point semantic contract

## 10. 样例类型说明

## 10.1 交通安全

目标义务：

- `过路口先停、看清再过`

可接受表达：

- “到路口先停一停，看清楚再走”
- “过马路前先看看左右，再安全通过”
- “路口不要急，先观察再过”

不应误杀原因：

- 三句话都覆盖了“先停/观察/安全通过”的语义义务
- 不需要复述“先停一停、看清再过”这句原话

## 10.2 食品安全

目标义务：

- `三无 / 来源不清 / 不买不吃`

可接受表达：

- “来路不明的小零食不要买也不要吃”
- “看不清来源的食品别碰”
- “不买三无食品，来源不清的也不入口”

不应误杀原因：

- 这些表达都覆盖了“来源不可靠 -> 不购买 / 不食用”

## 10.3 居家安全

目标义务：

- `不乱碰危险物品 / 不爬高临窗`

可接受表达：

- “刀具药品清洁剂别乱碰乱尝”
- “阳台窗边不探身、不攀爬”
- “危险物品放远一点，窗边高处不玩闹”

不应误杀原因：

- 它们覆盖的是危险对象 + 禁行动作，不必一字不差

## 10.4 消防安全

目标义务：

- `起火远离、求助、不乘电梯`

可接受表达：

- “看到烟味或火情先离开，再找大人和老师帮忙，别坐电梯”
- “发生火情先疏散求助，走楼梯不坐电梯”

不应误杀原因：

- 核心是“远离 / 求助 / 楼梯替代电梯”的语义组合

## 10.5 天气增强点

正式判定：

- 只有事实准入后才检查天气动作
- 未准入时，不能因为正文没提“雨天 / 高温”就判缺失

## 10.6 属地增强点

正式判定：

- 只有目标属地规则命中后才检查属地动作
- 未命中时，不得强制要求出现属地增强

## 11. 给 Ampere 的最小实施清单

## 11.1 Pack 合同字段先补什么

优先补以下字段到 `draftCheckContract` 的下一版结构：

- `requiredPointKinds`
- `semanticObligations`
- `factAdmittedObligations`
- `audienceScopedObligations`
- `immutableFacts`
- `formatRequirements`

每个 `semanticObligation` 至少带：

- `pointId`
- `semanticIntent`
- `requiredEvidenceSlots`
- `acceptableParaphraseGroups`
- `negativeEvidence`
- `forbiddenSubstitutions`
- `factAdmissionDependency`
- `audienceModeScope`
- `gradeBandSensitivity`
- `sceneScope`

优先文件：

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json`

## 11.2 `draft-checker` 通用执行层怎么改

第一阶段最小改法：

1. 把 `isRequiredPointCovered` 从 required point 主判据降级为历史兼容辅助
2. 把 `draft-checker` 里大量 `pointId -> 关键词硬编码特例` 迁出主判定链
3. 优先执行：
   - `immutable_fact`
   - `format_requirement`
   - `semantic_obligation`
   - `fact_admitted_obligation`
   - `audience_scoped_obligation`
4. `semantic assist` 只对白名单 pointId 生效，且必须消费 evidence contract，不直接看 point 文案

优先文件：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-check-semantic-assist.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/short-channel-policy.js`

## 11.3 哪些真实样本先验收

第一批先验收：

- `traffic_safety / road_crossing_boundary`
- `food_safety / no_unknown_food`
- `home_safety / dangerous_items_boundary`
- `home_safety / high_place_boundary`
- `fire_emergency_safety / basic_escape_boundary`
- 一个天气增强样本
- 一个属地增强样本

验收点：

- 自然表达不再被固定短语误杀
- repair 不再被逼复读模板句
- 未准入天气 / 属地点不会误报缺失
- `TR` 不新增主题硬编码

## 12. 最终裁决口径

**Pack required point 的本体是“语义义务合同”，不是“固定短语检查项”。旧 `variants / positiveExamples / canonicalExpression` 只能做离线示例或辅助证据，不能做唯一验收标准。`TR` 只执行 Pack 编译后的通用 evidence contract，不写任何交通、食品、居家、消防等主题语义；若 Pack 未提供 required point 语义义务合同，系统不得退回短语兜底，只能走 `restricted_partial_repair`、显式诊断或显式失败。**
