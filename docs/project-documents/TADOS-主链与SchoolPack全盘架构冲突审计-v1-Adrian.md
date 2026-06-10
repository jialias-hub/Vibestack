# TADOS 主链与 School Pack 全盘架构冲突审计 v1

## 审计范围

- 主链：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/*`
- Pack：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/*`
- 交叉核对：现有真实复验与机制复验脚本、测试、项目文档

## 审计方法

- 静态扫描主链与 Pack 的热路径、兼容层、桥接层、修补层
- 重点排查六类问题：
  - 架构冗余
  - 代码冗余
  - 新老链冲突未退出
  - 接口未接通或桥接失真
  - 语义写死
  - Pack 业务污染主链
- 再用既有真实复验结论校对静态发现，避免只看代码不看运行结果

## 总判断

当前不是“还有几个坏例子没修”，而是系统里同时存在 **多源真相、旧链残留、桥接失真、主链业务污染、模板性写死** 五类架构级问题。

这些问题不是集中在天气一个点，而是分布在：

- `compiledGenerationTaskPlan` 的编译与重编路径
- `draft-checker` 的 required point / structure / style 三套并存判定
- `llm-node-router` 的 prompt 规则注入
- `production-finisher` 的固定模板补写
- `repair-instruction-builder` 的主题化修补语句
- 学段值、天气 admission、required point 的多份兼容映射

这解释了为什么前面多轮会出现“局部测试通过，但真实复验继续失败”：修到的是下游环节，但真正控制行为的上游旧链或并行链还在。

## 一、最核心的架构问题

### 1.1 `dismissal_1m`、`weekly_5m`、`holiday_30m` 并不在同一成熟度线上

证据：

- `buildCompiledGenerationTaskPlan()` 只为 `dismissal_1m` 返回任务书，其他位形直接返回 `null`：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:3389`
- `draft-checker` 对 `weekly_5m`、`holiday_30m` 仍保留独立结构硬判：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:522`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:535`
- `llm-node-router` 对 `weekly_5m`、`holiday_30m` 仍直接注入固定 Prompt 句：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3155`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3159`

结论：

- `dismissal_1m` 已有“编译任务书 -> 检查 -> repair -> finisher”新链雏形
- `weekly_5m` 仍是“旧结构合同 + 旧检查硬判 + 部分新风格合同混入”
- `holiday_30m` 仍是“旧长文结构骨架 + 固定提示语句 + 低稳定性执行”

所以它们不能再按一个统一“School Pack 是否稳定”口径验收。

### 1.2 系统里存在多套并行真相，不是单一合同驱动

最明显的三组：

#### A. required point

同时存在：

- `exactRequired`
- `semanticRequired`
- `actionBoundaryRequired`
- `requiredPointObligationContract`
- `requiredPointObligationContractExtensions`
- `isRequiredPointCovered()` 旧字符串命中
- `isSpecialPointCovered()` 旧 pointId 专门规则

证据：

- 合同生成：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:587`、`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:1740`
- obligation 合同：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:340`
- 旧字符串命中：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/short-channel-policy.js:244`
- 旧 special point 规则：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:556`
- 主流程同时消费多种合同：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:2300`

结论：

- required point 不是“旧链已退，新链接管”，而是“多链并存，优先级复杂”
- 这正是 `missing_required_point` 时好时坏、不同样本行为不一致的根因

#### B. 天气 admission / task plan usage

同时存在三层状态：

- provider 层 admission
- compiled plan 层 admission
- task plan usage 层

这一点在诊断口径上已经被纠正，但业务实现仍是分层割裂。

证据：

- 真实复验明确指出 provider 与 compiled 不是一回事：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-天气义务闭环复验口径修正-v1-task_076A-Tracewatch.md:8`
- 无雨样本里 provider 已 admitted，但 compiled 仍拒绝：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-天气义务闭环复验口径修正-v1-task_076A-Tracewatch.md:122`
- compiled plan 重建 gate 仍只看 verified weather：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:204`

结论：

- 口径已拆开，但真实热路径还是 weather 专项桥接，不是通用 admitted fact 桥接
- 这不只是天气 bug，而是“运行期事实如何重新进入编译计划”这一层设计还没有通用化

#### C. 学段值

同时存在：

- 正式学段值：`primary_low / primary_high / junior_high / senior_high / kindergarten`
- 旧兼容学段值：`primary_lower / primary_middle / primary_upper / junior_secondary / senior_secondary`
- 更细粒度消费值：`primary_lower_entry`、`junior_secondary_core` 等

证据：

- `request-compiler` 仍保留旧值推断：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:961`、`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:1041`
- `draft-checker` 有双向兼容映射：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:214`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:2195`
- `content-quality-checker` 仍把正式值压回旧值：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/content-quality-checker.js:20`
- `llm-handoff-builder` 仍在旧 profile 键和新键之间切换：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:938`

结论：

- “正式输出已统一”不等于“系统内部只剩一套学段口径”
- 现在实际是“外层新值 + 中层兼容映射 + 下层旧资产键”的三段并存

## 二、主链业务污染仍然很重

静态扫描结果：

- `modules/tr` 中主题硬编码命中约 `265` 处
- `modules/tr` 中 packKind 硬编码命中约 `113` 处
- `weekly_5m / holiday_30m` 结构和 Prompt 规则相关命中约 `74` 处

### 2.1 `draft-checker` 仍然承载大量 School 主题语义

证据：

- pointId 专门规则：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:577` 到 `:788`
- 放学场景专门规则：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:799` 到 `:1477`
- `weekly_5m / holiday_30m` Pack 结构信号：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:509`
- `validationMatrix` 继续做结构、口气、场景、标题、动作密度硬判：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:1858`

结论：

- `draft-checker` 现在不是“通用检查器 + Pack 合同消费器”
- 它仍然是“通用检查器 + dismissal 专项检查器 + weekly/holiday 结构裁判 + 旧 required point 兼容器”的混合体

### 2.2 `llm-node-router` 仍直接注入 School 业务句

证据：

- 交通 1 分钟固定提示重复出现两次：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3031`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3126`
- `holiday_30m` 天气主线提示重复出现两次：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3173`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3663`
- `holiday_30m` 固定首稿要求：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3159`

结论：

- 这些规则并不来自 Pack 结构化合同，而是直接写在主链路由里
- 这正是“业务污染主链”的典型表现

### 2.3 `repair-instruction-builder` 仍是业务化修补脚本集合

证据：

- 不同 theme / point / packKind 的定制修补句：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:913` 到 `:1105`
- 多个 issueType 的固定中文修补语句：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:940` 以后

结论：

- repair 还没有被真正收敛成“结构化缺口 -> 通用修补策略”
- 仍然大量依赖主题化中文句子

### 2.4 `template-resolver` 仍在主链内部直接持有 Pack 内容知识

证据：

- 主题标题写死：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/template-resolver.js:13`
- 各主题默认 required point 文本与场景句：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/template-resolver.js:273` 到 `:386`
- 按 packKind 拼区域增强句：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/template-resolver.js:179`

结论：

- `template-resolver` 实际已经承担了相当一部分 School Pack 模板资产职责
- 这部分应该继续往 Pack 资产层收，不应长期留在 TR

## 三、固定内容和模板性补写仍然存在

### 3.1 `production-finisher` 仍在消费固定模板块

证据：

- `fallbackTitle`：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:86`
- 固定 `scenarioBackground`：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:139`
- 固定 `parentCooperation`：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:169`
- 固定 `safetyClosure`：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:177`
- 主链实际补写逻辑：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/production-finisher.js:458`

结论：

- 学生向固定收尾虽然清空了，但 finisher 整体机制仍然是“模板片段 + 条件补写”
- 这与“不要写死内容、不要做兜底”的原则仍有冲突

### 3.2 天气动作点仍是主题分支下的固定句子

证据：

- `traffic / food / home / extreme_weather_general_safety` 分支里仍直接生成完整句：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:2370`

结论：

- 现在虽然天气主判据不再只靠 `sceneBundle.weatherRole`
- 但动作文本仍是编译器里按主题硬写的句子，不是纯结构化动作合同

### 3.3 周度和长文仍靠固定结构提示语句维持

证据：

- `weekly_5m` 固定提示：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3155`
- `holiday_30m` 固定 5 段结构提示：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3159`
- `draft-checker` 对应结构硬判：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:522`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:535`

结论：

- `weekly_5m / holiday_30m` 目前本质上仍在依赖“提示句 + 关键词命中”维持结构
- 还没有真正走到稳定的结构化合同执行

## 四、接口未接通与桥接失真问题

### 4.1 运行期重编 gate 仍是 weather 专项 gate，不是通用 admitted fact gate

证据：

- 只有 `hasVerifiedWeatherFact(dynamicCheckedFacts)` 命中时才触发 handoff 重编：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:196`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:204`

结论：

- 现在这条桥不是“运行期事实更新 -> 重编任务书”
- 而是“运行期 verified weather -> 特判重编 dismissal_1m 任务书”
- 架构上仍是专题补接，不是通用接口

### 4.2 `buildCompiledGenerationTaskPlanBridge()` 本身就是有损桥接

证据：

- 它重新拼 `bridgedInput / bridgedAdaptedInput`，不是复用完整已编译上下文：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:3573`

结论：

- 任何一次 bridge 都有“字段被压缩、名称丢失、上下文弱化”的风险
- 前面天气地区名丢失就是这一类设计副作用

### 4.3 `compiledGenerationTaskPlan` 只覆盖 dismissal 主链

证据：

- `buildCompiledGenerationTaskPlan()` 开头直接限制 `dismissal_1m`：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:3389`

结论：

- 这意味着后面围绕任务书做的天气义务、运行期义务、scene opening、grade oral style 等新机制，本来就不可能完整覆盖 `weekly_5m / holiday_30m`
- 所以前面多轮“1m 局部变好，5m/30m 还是旧问题”不是偶发，而是设计上本就分叉

## 五、新老链冲突没有真正退出

### 5.1 old required point 链仍然带电

证据：

- 旧字符串命中函数仍在：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/short-channel-policy.js:244`
- 旧 special point 规则仍覆盖多个主题：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:556`
- `validationMatrix` 仍在做 required-like 硬判：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:1858`

结论：

- 现在不是“旧 required point 链已经退场”
- 而是“旧链被降级但仍大量参与裁决”

### 5.2 周度和长文旧结构链还在主路径

证据：

- `buildPackStructureSignals()` 直接写死 weekly/holiday 结构信号：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:509`
- `holiday_30m` 的 `policy_anchor / interaction_block / family_coordination / record_requirement` 仍是关键词组判定：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:535`

结论：

- `weekly_5m / holiday_30m` 的老结构链并没有退出
- 这也是它们现在不能和 `dismissal_1m` 共用同一验收线的原因

## 六、代码重复与维护风险

### 6.1 重复实现已经不是零星现象

量化结果：

- 天气 admission 相关函数命中约 `17` 处
- required point 路径相关命中约 `61` 处
- finisher 固定模板相关命中约 `22` 处
- 旧学段 token 全仓命中约 `567` 处

### 6.2 明确可见的重复实现

证据：

- `mapWeatherAdmissionBlockedReason()` 在两处重复：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/fact-resolver.js:204`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/time-fact-network-verifier.js:91`
- 同一条交通 1 分钟提示在 `llm-node-router` 两处重复：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3031`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3126`
- 同一条 `holiday_30m` 天气主线提示在 `llm-node-router` 两处重复：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3173`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3663`
- 学段兼容映射至少散落在 `request-compiler`、`draft-checker`、`content-quality-checker`、`llm-handoff-builder`、`grade-band` 五处：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:961`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:214`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/content-quality-checker.js:20`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:938`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/grade-band.js:17`

结论：

- 当前已经不是“局部补修导致略有重复”
- 而是一些核心概念已经出现了**系统级重复定义**

## 七、与真实复验的对照

### 7.1 天气链问题和代码扫描是对得上的

真实复验：

- `weatherFactCompiled` 有了，但 `weatherActionPoints` 仍是空：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md:16`
- `T71_A` 中 `weatherActionPoints=[]` 且最终稿仍出现固定收尾：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md:45`

静态解释：

- compiled plan 只在 dismissal 侧存在
- handoff 重编只在 verified weather 特判下触发
- weather 动作点和 obligation 仍依赖 dismissal 专项桥接

所以这里不是单点代码失误，而是桥接设计本来就过窄。

### 7.2 风格治理“检出变多”也和代码扫描对得上

真实复验：

- 风格 issue 命中增多，但正文没有稳定变好：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md:19`

静态解释：

- 风格检查已进 `draft-checker`
- 但 finisher 仍在补模板
- llm-node-router 仍在加固定 Prompt 句
- repair 仍大量使用主题化固定修补句

所以现在是“新风格检查叠在旧生成与旧修补链上”，不是真正风格生产链统一。

## 八、正式结论：问题分级

### P0：必须先处理

1. **多源真相问题**
   - required point
   - weather admission / task plan usage
   - grade band

2. **主链业务污染问题**
   - `draft-checker`
   - `llm-node-router`
   - `repair-instruction-builder`
   - `template-resolver`

3. **dismissal 新链与 weekly/holiday 旧链并存问题**
   - 不能继续按统一验收口径混评

### P1：紧随其后

1. finisher 固定模板补写
2. weather / locality 动作点固定句生成
3. bridge 有损重建设计
4. 学段兼容映射散落多处

### P2：中期清理

1. 重复函数合并
2. 历史 profile / rule-inventory 旧值资产清退
3. `validationMatrix` 与 obligation contract 职责再划分

## 九、治理建议

### 9.1 不再按“坏样本”派单，改按治理线派单

建议拆成五条线：

1. **合同单一化线**
   - required point 只保留 obligation 主判链
   - 学段只保留一套正式值 + 一处兼容翻译层
   - weather admission 只保留一套 compiled 语义

2. **主链去业务化线**
   - 把 School 主题语义从 `modules/tr/*` 持续搬回 Pack
   - TR 只保留通用结构、通用限制、通用路由

3. **运行期事实通用桥接线**
   - 把“runtime admitted fact -> task plan recompile”做成通用机制
   - 不再只给 weather 开特例

4. **位形分线治理**
   - `dismissal_1m` 继续走交付线
   - `weekly_5m` 单独做结构合同化
   - `holiday_30m` 单独做长文稳定性线

5. **重复代码收敛线**
   - 先收概念函数
   - 再收提示语句
   - 最后收历史兼容层

### 9.2 明确禁止的修法

- 不再往 `modules/tr/*` 追加新的 School 中文样句
- 不再用“多补一个 if”修真实热路径问题
- 不再把 builder、checker、repair、finisher 同时补一句，制造四处重复
- 不再把 `weekly_5m / holiday_30m` 问题伪装成 `dismissal_1m` 同类问题

## 十、Adrian 的最终判断

这次全盘扫描后的结论是：

**仓库里确实还系统性存在你说的这整类问题，而且不止天气。**

不是几个坏例子，也不是某一个 agent 单点失误，而是：

- 主链里仍残留大量 Pack 业务逻辑
- 新旧链没有真正完成职责切换
- 同一概念存在多份定义
- 部分桥接层是有损重建
- `dismissal_1m / weekly_5m / holiday_30m` 成熟度完全不同，却长期被放在同一验收口径里

所以后面必须从“清理 + 修护”的方式做，而不能继续在旧链上叠修补。
