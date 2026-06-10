# TADOS School Pack 1530 PackPolicy 定义源审计与归一化方案 v1

任务号：task_124P  
负责人：Verdo  
日期：2026-04-30  
范围：`packs/school-safety/**` 内 1530 Pack policy 定义源审计；不改 runtime 主链、不改 checker、不改 repair、不切正式流量。

## A. 裁决摘要

本轮确认的问题不是单点 prompt 漂移，而是 `1m / 5m / 30m` 的业务定义被分散写在手工规则、profile、expression contract、business prompt 和策略默认值里，并且已经出现权威级别互相冲突。

本轮只回答四件事：

1. 当前每个定义源承担了什么职责。
2. 哪些内容是业务真实语义，哪些是历史样例习惯，哪些只是下游派生表达。
3. 哪些定义发生冲突，特别是 `duration / scene-window / delivery-style / structure / length / audience`。
4. 后续应如何把 Pack policy 拆层并归一，避免 runtime 再补业务语义。

本轮不做：

- 不改 `modules/tr/*`、`modules/runtime-node-card-compiler/*`、`modules/pma/*`。
- 不调整正式输出。
- 不修某个生成样本。
- 不把测试夹具当作业务定义源。
- 不新增 School 特判补丁。

与主线关系：

- 这轮承接 `task_093` 的结论：TAD OS runtime 不仅不能持有 School 业务词，也不能持有 School 运行节奏。
- 本轮进一步确认：School Pack 自身也必须先把 policy 定义源归一，否则 runtime 即使改成执行器，也会消费到互相冲突的 Pack 资产。

通过标准：

- 能明确指出每个定义源的权威级别。
- 能解释 `dismissal_1m` 为什么当前同时像时长档位、放学场景和家长群模板。
- 能给出 Pack 侧唯一权威定义层与派生层的关系。
- 能说明如果业务方确认“1 分钟提醒不完全等于放学前提醒”，哪些现有定义立即失效。

## B. 正式对象定义

### 1. `1530PackKindCorePolicy`

是什么：School Pack 内关于 `dismissal_1m / weekly_5m / holiday_30m` 的唯一核心定义源，描述三类 1530 档位的业务定位、时长、主题数量、动作点数量、结构模块、长度预算、受众准入和 tagCount 语义。

不是什么：不是 prompt 文案，不是模板示例，不是 TR 检查规则，不是测试夹具。

谁产生：School Pack 建包期，由 DKB/PDE 证据审查后写入 Pack policy。

谁消费：`packs/school-safety/request-compiler.js`、RNC 投影层、后续 TR 执行卡。

谁不能写：PMA、RNC、TR、checker、repair、finisher 不能在请求期补写或改写。

### 2. `durationTierContract`

是什么：只定义 1/5/30 分钟档位的时长、目标密度、允许的结构容量。

不是什么：不直接等于放学前、周五、假前，也不直接等于家长群或学生口头稿。

谁产生：Pack core policy。

谁消费：request compiler 与 RNC，用于编译长度、主题容量和执行预算。

谁不能写：business prompt 与 runtime 不能用自己的字数目标覆盖。

### 3. `sceneWindowContract`

是什么：定义某个档位允许或默认关联的时间/场景窗口，例如 `dismissal_window`、`weekly_window`、`holiday_anchor_window`。

不是什么：不是 packKind 本体。`dismissal_1m` 可以默认关联放学前，但不能把“1 分钟”永远等同于“放学前”。

谁产生：Pack scene/window policy。

谁消费：PMA 推荐、request compiler、RNC。

谁不能写：TR 不得凭关键词把 1m 改回放学场景。

### 4. `deliveryStyleContract`

是什么：定义表达交付形态，如 `student_oral`、`parent_group_sync`、`teacher_speech`、`long_form_lesson`。

不是什么：不是主题规则，也不是长度权威。

谁产生：Pack expression policy。

谁消费：request compiler、RNC、draft-check 风格执行器。

谁不能写：business prompt 正例不能成为 delivery style 的唯一验收标准。

### 5. `structureContract`

是什么：定义必须模块、可选模块、自然段或模块结构、标题/开头/结尾规则。

不是什么：不是样句模板，不要求固定句子。

谁产生：Pack core policy 与 expression policy 分工产生，核心模块来自 core policy，表达位形来自 expression policy。

谁消费：request compiler、RNC、checker 执行器。

谁不能写：finisher 不得自行补 School 模块。

### 6. `lengthBudgetContract`

是什么：定义目标字数、软上限、硬上限、容忍度和字段来源。

不是什么：不是 prompt 内一句“控制在多少字左右”。

谁产生：Pack core policy。

谁消费：request compiler、RNC、TR nodeRuntimePolicy。

谁不能写：`trAuthoringPrompt`、business prompt、旧 strategy 默认值不能覆盖核心长度。

### 7. `audienceModeContract`

是什么：定义每个档位允许的受众模式、主执行主体、家校同步边界。

不是什么：不是一个默认称呼，也不是家长群样例。

谁产生：Pack audience policy。

谁消费：PMA、request compiler、RNC、checker 执行器。

谁不能写：TR 不得根据称呼或句子自行判定 School 受众责任。

### 8. `tagCountSemanticsContract`

是什么：定义 `tagCount` 在每个 packKind 下的含义：1m 是动作点数量，5m 是主题数量，30m 是专题模块数量。

不是什么：不是统一的“主题数”字段。

谁产生：Pack core policy。

谁消费：PMA、request compiler、RNC、checker 执行器。

谁不能写：generation strategy 不能把 `dismissal_1m` 的 `tagCount` 解释为并列主题数。

### 9. `sourceAuthorityContract`

是什么：定义每个 policy 字段来自哪份证据、属于业务权威、Pack 手工规约、表达投影、历史样例还是下游派生。

不是什么：不是说明文字，必须可被审计。

谁产生：DKB/PDE 建包期。

谁消费：Pack review、request compiler 诊断、Tracewatch 复验。

谁不能写：runtime 不能在缺少权威来源时静默补默认。

## C. 定义源审计表

| 定义源 | 当前承担职责 | 权威级别 | 真实语义 / 历史习惯 / 派生表达 | 冲突点 | 裁决 |
| --- | --- | --- | --- | --- | --- |
| `packs/school-safety/source-materials/1530/raw/docs/1530-rule-pack-guideline.v1.source.md` | 原始 1530 业务依据，定义 1/5/30 的执行时间、主体、目标、内容规范、记录要求 | DKB 原始证据，不直接进 runtime | 业务真实语义 | 原文中仍把 1m 与每日中午/下午放学前绑定；如果业务后续扩大 1m 场景，需要以业务 override 记录 | 作为证据源保留，不能被 prompt 或测试覆盖 |
| `packs/school-safety/manual-rules/1530-packkind-policy.v1.json` | 当前最接近机器规则的 PackKind 合同，含主题数、动作点、字数、tagCount、学段、受众模式 | 应升级为 Pack core policy 权威源，但需清理冲突 | 大部分是业务真实语义，少量是历史迁移 | 1m `targetWordCount=220/max=250/maxCoreActionPoints=4` 与源文档“200 字以内 / 不超过 3 个核心动作”不一致；又与后续 teacher speech 合同 `baseActionPointCount=4` 相互放大 | 作为唯一核心定义源候选；先补 `sourceAuthorityContract`，再修正冲突字段 |
| `packs/school-safety/profiles/school-safety-pack-profile-v1.json#requestCompilationPolicy` | 前端准备准入、business prompt 选择、意图词和时段词 | 派生选择层 | 下游派生表达 | `dismissal_1m` 以“一句/短提醒/放学前”强绑定；`weekly_5m` 以周末前强绑定；`holiday_30m` 以假前强绑定 | 降为 `recommendationPolicy` 投影，不得承载 packKind 核心定义 |
| `school-safety-pack-profile-v1.json#trAuthoringPrompt` | prompt slot、promptLines、toneHint、structureHint、output format | 历史 prompt 投影层 | 历史样例习惯 + 下游派生表达 | `dismissal_1m` 仍写“家长群口吻”“1个风险 -> 1个动作 -> 1个家长提醒”；`weekly_5m/holiday_30m` 也带家长群结构 | 只允许作为 legacy render asset；不得作为 first draft / checker 的权威合同 |
| `school-safety-pack-profile-v1.json#outputFormatRules/bodyShape` | 自然段、段数、lead/body/closing、bodyFocus | 表达投影层 | 派生表达 | `dismissal_1m` 目标 3 段、家校协同提醒；和 1 分钟学生口头提醒的短现场表达不总是兼容 | 降为 `structureProjection`，字段必须声明来源 core policy |
| `school-safety-pack-profile-v1.json#repairStrategies` | repair guardrails、audience forbidden phrases、fallbackInstructions | 历史修补策略层 | 历史习惯 + 局部业务合同 | 存在 fallbackInstructions，且含低年级示例句、求助句、家长群口吻等混合策略 | 不能作为核心 policy；后续应拆成 `repairPolicy`，fallback 必须显式不可执行或显式失败 |
| `school-safety-pack-profile-v1.json#draftCheckTargets/validationMatrix` | draft-check 目标、关键词、主题可见性、长度、标题、开头、结尾 | 历史检查投影层 | 下游派生表达 | `themeCount` 仍写 1m 多主题计划可见性；`parentGroupTone` 与 student_oral 混在同一 dismissal 检查层 | 降为 `validationPolicy` 投影，不得直接持有 School 默认主题或默认受众 |
| `school-safety-pack-profile-v1.json#pde.capabilities` | pack capability、duration、allowedAudienceModes、timeSignalBoosts | PDE 能力声明层 | 半权威半派生 | `dismissal_1m` 允许 parent_group / parent_group_sync；`weekly_5m/holiday_30m` 禁止 parent_group；与 expression contract 的 parent_group 支持冲突 | 只保留能力准入；受众模式准入要引用 `audienceModeContract` |
| `school-safety-pack-profile-v1.json#teacherSpeechContracts1530` | 新 1530 教师宣讲合同，含 allowedAudienceModes、动作点、字数、标题、天气、学段称呼 | 新合同候选 | 业务真实语义 + 覆盖旧合同 | 1m `baseActionPointCount=4/maxWords=250` 与源文档“核心动作不超过3、200字以内”仍冲突；1m 仍允许 parent_group | 应作为 `deliveryStyleContract=teacher_speech` 的子合同，不应覆盖全 packKind core |
| `packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json` | 受众、风格、结构、长度、正例 | 表达合同层 | 历史样例习惯 + 表达投影 | 1m 默认 targetAudience 是家长群；5m length `180-260` 与 500 字冲突；30m length `650-900` 与 1000 字冲突；positiveExamples 是交通/家长群骨架 | 降为表达投影层；长度、主题数、受众准入必须引用 core policy，不得自定义 |
| `packs/school-safety/request-strategies/time-policy.js` | packKind 到 duration/currentTimeTag/lengthPreference 的映射 | 请求策略派生层 | 下游派生表达 | `dismissal_1m -> 放学前` 被写成静态映射；如果 1m 不是完全等于放学前，这里会错误 | 降为 `sceneWindowPolicy` 的派生读取；不能做唯一权威 |
| `packs/school-safety/request-strategies/generation-plan-policy.js` | 默认主题数、默认长度、展示模式、句数 | 历史智能提醒默认层 | 历史样例习惯 | `defaultThemeCountByPackKind.dismissal_1m=3` 与 1m 单主题冲突；长度又与多处不一致 | 标记 legacy；后续由 core policy 生成，不得独立定义 |
| `packs/school-safety/prompts/*.business-prompt.json` | 历史业务 prompt 主干 | legacy render asset | 历史样例习惯 | 1m prompt 描述为“放学前家长群 1 分钟正式提醒”；5m/30m prompt 直接规定结构和字数；30m prompt 写“只有必要才补简短应急处置”，与源文档“必须包含应急处置”冲突 | 只允许离线参考或 legacy 兼容，不得进入新主路径作为权威定义 |

## D. 1m / 5m / 30m 当前定义源与冲突

### 1. `dismissal_1m`

当前定义源：

| 维度 | 定义源现状 | 归类 | 冲突 |
| --- | --- | --- | --- |
| duration | source guide：1 分钟；manual：1m；time-policy：1 | 业务真实语义 | 基本一致 |
| scene/window | source guide：每日中午/下午放学前最后 1 分钟；manual：`daily_dismissal_last_minute`；time-policy：`放学前`；profile：`defaultTimeSlot=dismissal_window`；prompt：贴合放学或离校 | 业务真实语义 + 派生表达混合 | 当前把 packKind 与放学窗口强绑定 |
| delivery/audience | source guide：任课教师/班主任面对学生宣讲，另有家长群同步记录；expression/prompt 默认家长群；profile capability 又允许 student_oral 和 parent_group | 真实语义 + 历史家长群习惯混合 | 正文受众和同步渠道混在一起 |
| structure | source guide：当日风险、具体动作、可选复述、有序放学；manual：单主风险 + 动作边界 + 放学离校或家校承接；profile：3 段、lead/body/closing、家长提醒 | 真实语义 + 表达投影 | 现场口头提醒不必等同家长群三段稿 |
| length | source guide：200 字以内；manual：target 220/max 250；expression：150-250/hard 280；profile：target 120；prompt：120-220；teacherSpeech：max 250 | 冲突 | 当前没有唯一权威 |
| theme/action | source guide：1-2 个安全风险、核心动作不超过 3；manual：themeCount 1、maxCoreActionPoints 4；generation-plan：defaultThemeCount 3；prompt：最多 3 动作 | 冲突 | `maxCoreActionPoints=4` 和 `defaultThemeCount=3` 都会破坏 1m 边界 |

正式裁决：

- `dismissal_1m` 的核心语义应是 `durationTier=1m` + `immediateRiskReminder` + `studentExecutableActionBoundary`。
- `dismissal_window` 应成为默认 sceneWindow，不应继续与 `dismissal_1m` 合并成一个不可拆对象。
- 家长群同步是 delivery/channel 变体，不是 `student_oral` 正文默认结构。
- `generation-plan-policy.js` 的 `dismissal_1m=3 themes` 必须降级为 legacy，不得参与新主路径。

如果业务方确认“1 分钟提醒不完全等于放学前提醒”，以下定义立即失效或必须降级：

- `time-policy.js` 中 `modeCurrentTimeTagMap.dismissal_1m="放学前"`。
- `school-safety-pack-profile-v1.json` 中 `defaultTimeSlot=dismissal_window` 作为硬默认的用法。
- `businessPromptTemplateSelection.templates.dismissal_1m.currentTimeTags=["放学前"]` 作为准入强信号的用法。
- `dismissal_1m.business-prompt.json` 中“贴合当日放学或离校场景”的硬要求。
- draft-check 中要求出现“放学前 / 放学路上 / 校门口 / 接送”等场景词的通用检查。

### 2. `weekly_5m`

当前定义源：

| 维度 | 定义源现状 | 归类 | 冲突 |
| --- | --- | --- | --- |
| duration | source guide：5 分钟；manual：5m；time-policy：5 | 业务真实语义 | 基本一致 |
| scene/window | source guide：每周五下午放学前；manual：`weekly_friday_dismissal_window`；time-policy：`school_day`；profile：`weekly_window`，标签包含周末前 | 业务真实语义 + 派生表达 | `school_day` 过宽，`weekly_window` 更接近真实语义 |
| delivery/audience | source guide：班主任现场宣讲，并同步家长群；manual：家长群同步是刚性；profile capability/teacherSpeech 禁止 parent_group；expression 支持 parent_group | 冲突 | 宣讲正文和家长同步版没有拆开 |
| structure | source guide/manual：本周复盘 + 周末预警 + 家校提醒；prompt 同步该结构 | 业务真实语义 | 基本一致 |
| length | source guide/manual：500 左右 ±10%；teacherSpeech：450-550；expression：180-260/hard 420；profile：target 220 | 冲突 | expression/profile 明显短于业务要求 |
| theme/action | source guide/manual：3-5 主题；generation-plan：5；prompt：3-5 | 业务真实语义 | generation 默认 5 可以是默认值，但不能替代 3-5 区间 |

正式裁决：

- `weekly_5m` 的核心语义应是 `durationTier=5m` + `weeklyReview` + `weekendRiskPreview` + `schoolFamilySync`。
- `parent_group` 不应被简单禁止或默认允许；必须拆成 `student_oral_primary` 与 `parent_group_sync` 两个 delivery contract。
- expression contract 的 180-260 字只能作为历史短版样例，不能再作为 5m 权威长度。

### 3. `holiday_30m`

当前定义源：

| 维度 | 定义源现状 | 归类 | 冲突 |
| --- | --- | --- | --- |
| duration | source guide：30 分钟；manual：30m；time-policy：30 | 业务真实语义 | 基本一致 |
| scene/window | source guide：法定节假日、双休长假、寒暑假放假前；manual/profile：`holiday_anchor_window`；prompt：假前专题 | 业务真实语义 | 基本一致，但不能只靠“假前”两个字判断 |
| delivery/audience | source guide：班主任主导，学生专题课 + 家长责任交接；manual：学生与家长双向提醒；profile capability/teacherSpeech 禁止 parent_group；expression 支持 parent_group | 冲突 | 专题课正文与家长同步说明没有拆开 |
| structure | source guide/manual：风险警示 + 行为规范 + 应急处置 + 家校责任；prompt 也写四大模块 | 业务真实语义 | prompt 中“只有必要才补简短应急处置”削弱了必含模块 |
| length | source guide/manual：1000 左右 ±10%；teacherSpeech：900-1100；expression：650-900/hard 1500；profile：target 600 | 冲突 | expression/profile 不是权威长度 |
| theme/action | source guide/manual：5-7 主题模块；generation-plan：7；prompt：5-7 | 业务真实语义 | 默认 7 可以是默认值，但不能覆盖区间 |

正式裁决：

- `holiday_30m` 的核心语义应是 `durationTier=30m` + `holidayAnchorWindow` + `longFormModulePlan` + 四大核心模块。
- 应急处置是 core module，不得被 prompt 降级为“必要时才补”。
- 家长责任交接是业务模块，但不等于正文必须是家长群长文。

## E. 冲突清单

### P0：必须先归一的核心冲突

| 冲突类型 | 具体表现 | 风险 | 裁决 |
| --- | --- | --- | --- |
| 长度预算冲突 | 1m 同时存在 200、220、250、280、120、120-220；5m 同时存在 500、450-550、180-260、220；30m 同时存在 1000、900-1100、650-900、600 | runtime 无法知道哪个才是交付标准 | `lengthBudgetContract` 必须归一到 Pack core policy，其他层只能引用 |
| `dismissal_1m` 主题数冲突 | manual/tagCount：单主题动作点；generation-plan：默认 3 主题；draft-check 曾有多主题可见性 | 1m 会被扩成多主题拼盘 | `tagCountSemanticsContract.dismissal_1m=action_point_count` 是唯一主语义 |
| 受众冲突 | 原始业务是学生现场宣讲 + 家长同步；expression/prompt 默认家长群；teacherSpeech 又部分禁止家长群 | student_oral 混入家长责任，parent_group 又被错判 | `audienceModeContract` 拆正文受众与同步渠道 |
| 场景窗口强绑定 | `dismissal_1m` 被多处写成放学前/离校/接送 | 如果 1m 需要泛化到其他 1 分钟提醒，会全链失效 | scene/window 独立成 contract，packKind 不再直接等于场景 |
| 30m 应急处置冲突 | source/manual 要求应急处置；prompt 写“确有必要时再补” | 长提醒缺核心模块仍可能过检 | core module 优先级高于 prompt |
| 正例与 fallback 越权 | expression positiveExamples、profile fallbackInstructions 和 business prompt 仍可能承载默认骨架 | 生成链回到旧交通/家长群样例 | 正例只可离线，fallback 不得进入新主路径 |

### P1：加条件后可保留的派生定义

| 对象 | 保留条件 |
| --- | --- |
| `time-policy.js` | 只能读取 `sceneWindowContract` 生成映射；不得自己定义 `dismissal_1m -> 放学前`。 |
| `generation-plan-policy.js` | 只能读取 `durationTierContract / tagCountSemanticsContract` 生成 plan；旧 `SMART_REMINDER_BASELINE` 标记 legacy。 |
| `businessPromptTemplateSelection` | 只能作为 PMA 推荐的 Pack 派生策略；命中结果必须带 `decisionSource=pack_policy_projection`。 |
| `teacherSpeechContracts1530` | 只作为 deliveryStyle 子合同；不得覆盖 packKind core 的主题数、字数、受众准入。 |

### P2：下沉或改名的表达资产

| 对象 | 处理 |
| --- | --- |
| `school-safety-1530-expression-contract-v1.json.lengthPolicy` | 下沉为 `deliveryStyleContract.renderLengthHint`，不得叫 core length。 |
| `positiveExamples` | 改为 `offlineExamples` 或 `referenceExamples`，生成链静态不可达。 |
| `trAuthoringPrompt.outputFormatRules` | 改为 `promptProjectionPolicy`，字段必须引用 core policy。 |
| `profile.outputFormatRules.bodyFocus` | 改为 `structureProjection`，不能定义业务模块是否必含。 |

## F. Pack policy 归一化草案

### 1. 权威链

建议 Pack 内定义源改为四层：

```text
DKB evidence source
  -> sourceAuthorityContract
  -> 1530PackKindCorePolicy
  -> Pack projection policies
  -> compiled request / node cards
  -> TR executor
```

各层职责：

| 层 | 职责 | 不能做 |
| --- | --- | --- |
| DKB evidence source | 保存原始业务依据和业务方 override 证据 | 不直接进入 runtime prompt |
| sourceAuthorityContract | 标注字段来源、权威级别、是否 supersede 旧定义 | 不表达生成话术 |
| 1530PackKindCorePolicy | 定义 packKind 核心语义 | 不写 promptLines、不存正例 |
| Pack projection policies | 按 audience、scene、style、runtime 策略投影 | 不覆盖 core policy |
| compiled request / node cards | 请求期编译产物 | 不发明业务语义 |
| TR executor | 执行 provider/checker/repair/finisher | 不持有 School 规则 |

### 2. 最小 schema 草案

```json
{
  "schemaVersion": "school_safety_1530_pack_policy_v2",
  "packId": "school-safety",
  "sourceAuthorityContract": {
    "fieldAuthorities": [
      {
        "fieldPath": "packKindCorePolicies.dismissal_1m.lengthBudgetRef",
        "authorityLevel": "pack_core",
        "sourceRefs": [],
        "supersedes": [],
        "conflictResolution": "pack_core_wins",
        "runtimeFallbackAllowed": false
      }
    ]
  },
  "durationTierContracts": {
    "tier_1m": {
      "durationMinutes": 1,
      "contentCapacity": "single_immediate_reminder",
      "defaultLengthBudgetRef": "length.dismissal_1m.core"
    },
    "tier_5m": {
      "durationMinutes": 5,
      "contentCapacity": "weekly_review_and_preview",
      "defaultLengthBudgetRef": "length.weekly_5m.core"
    },
    "tier_30m": {
      "durationMinutes": 30,
      "contentCapacity": "long_form_module_lesson",
      "defaultLengthBudgetRef": "length.holiday_30m.core"
    }
  },
  "sceneWindowContracts": {
    "dismissal_window": {
      "sceneWindowId": "dismissal_window",
      "businessMeaning": "student_before_leaving_school",
      "admissionState": "default_for_dismissal_1m",
      "canBeOverriddenByBusinessRequest": true
    },
    "weekly_window": {
      "sceneWindowId": "weekly_window",
      "businessMeaning": "friday_before_weekend_or_weekly_safety_review"
    },
    "holiday_anchor_window": {
      "sceneWindowId": "holiday_anchor_window",
      "businessMeaning": "before_holiday_or_long_break"
    }
  },
  "packKindCorePolicies": {
    "dismissal_1m": {
      "durationTierRef": "tier_1m",
      "defaultSceneWindowRefs": ["dismissal_window"],
      "sceneWindowIsCoreIdentity": false,
      "themePlan": {
        "minThemes": 1,
        "maxThemes": 1
      },
      "actionPointPlan": {
        "maxCoreActionPoints": 3,
        "sourceDecisionRequiredIfHigher": true
      },
      "tagCountSemanticsRef": "tagCount.dismissal_1m.action_point_count",
      "audienceModePolicyRef": "audience.1530.student_speech_and_sync",
      "structureContractRef": "structure.dismissal_1m.immediate_reminder",
      "lengthBudgetRef": "length.dismissal_1m.core"
    },
    "weekly_5m": {
      "durationTierRef": "tier_5m",
      "defaultSceneWindowRefs": ["weekly_window"],
      "themePlan": {
        "minThemes": 3,
        "maxThemes": 5
      },
      "tagCountSemanticsRef": "tagCount.weekly_5m.theme_count",
      "structureContractRef": "structure.weekly_5m.review_preview_sync",
      "lengthBudgetRef": "length.weekly_5m.core"
    },
    "holiday_30m": {
      "durationTierRef": "tier_30m",
      "defaultSceneWindowRefs": ["holiday_anchor_window"],
      "themePlan": {
        "minThemes": 5,
        "maxThemes": 7
      },
      "tagCountSemanticsRef": "tagCount.holiday_30m.theme_module_count",
      "structureContractRef": "structure.holiday_30m.long_form_modules",
      "lengthBudgetRef": "length.holiday_30m.core"
    }
  }
}
```

### 3. 文件职责归一

| 文件 | 后续职责 | 降级内容 |
| --- | --- | --- |
| `manual-rules/1530-packkind-policy.v1.json` | 升级或迁移为 `1530PackKindCorePolicy` 主源 | 内部冲突字段必须先修正；不再放 prompt 或 fallback |
| `profiles/school-safety-pack-profile-v1.json` | 保留 Pack capability、PDE 投影、runtime policy 引用 | 不再重复定义 length、structure、audience 核心语义 |
| `profiles/school-safety-1530-expression-contract-v1.json` | 只保留 delivery/style/voice/grade 表达投影 | length、themeCount、positiveExamples 降级 |
| `request-strategies/time-policy.js` | 从 sceneWindowContract 生成时间映射 | 不再写死 packKind 到时间标签 |
| `request-strategies/generation-plan-policy.js` | 从 core policy 生成计划默认值 | `SMART_REMINDER_BASELINE` 不再是主路径 |
| `prompts/*.business-prompt.json` | legacy 渲染资产、离线参考 | 不承载业务权威，不承载 checker 权威 |
| `request-compiler.js` | 消费统一 Pack policy，编译结构化 task plan | 不再从多个资产自行挑选事实真相 |

## G. 业务真实语义、历史习惯、派生表达分类

### 业务真实语义

- 1m / 5m / 30m 是 1530 的时长档位。
- 1m 聚焦即时风险与学生可执行动作，不应扩成多主题拼盘。
- 5m 包含本周复盘、周末预警、家校提醒。
- 30m 包含风险警示、行为规范、应急处置、家校责任。
- tagCount 在三个档位含义不同。
- 学段、属地、天气必须经 Pack 规则和事实准入后进入编译。

### 历史样例习惯

- `dismissal_1m` 默认家长群短提醒。
- `dismissal_1m` 默认交通安全正例。
- 1m 固定三段或固定“1个风险 -> 1个动作 -> 1个家长提醒”。
- 5m/30m 直接写成家长群长文。
- expression contract 的短字数区间。
- generation-plan 中 `dismissal_1m=3` 默认主题。

### 下游派生表达

- promptLines。
- toneHint / styleHints。
- positiveExamples。
- currentTimeTag / lengthPreference。
- outputFormatRules 的段落化偏好。
- draft-check keywordGroups。
- repair fallbackInstructions。

## H. 对 Ampere 的最小实施顺序建议

第一步，先做 Pack 定义层，不动 runtime：

- 新增或升级 `school_safety_1530_pack_policy_v2`。
- 给每个核心字段补 `sourceAuthorityContract`。
- 统一 `lengthBudgetContract`，优先解决 1m/5m/30m 字数冲突。
- 统一 `tagCountSemanticsContract`，显式废弃 `dismissal_1m=3 themes`。
- 拆出 `sceneWindowContract`，让 `dismissal_window` 成为默认窗口而不是 packKind 身份。
- 拆出 `audienceModeContract`，区分学生现场正文与家长群同步版。

第二步，再改 Pack 派生层：

- `school-safety-pack-profile-v1.json` 中所有 length/structure/audience/scene 默认改为引用 core policy。
- `school-safety-1530-expression-contract-v1.json` 删除或降级权威 length，positiveExamples 标记离线。
- `time-policy.js` 和 `generation-plan-policy.js` 改为从 core policy 生成，不保留独立默认。
- `business-prompt.json` 只保留 legacy 标识，不进入新主路径权威判断。

第三步，最后才轮到 runtime 消费层：

- request compiler 消费统一 Pack policy。
- RNC 只投影已编译 policy。
- TR/checker/repair/finisher 只执行 card，不补 School 语义。

## I. 诊断与失败码建议

为避免 runtime 静默补业务语义，建议后续增加以下诊断：

| 诊断码 | 触发条件 | 正确行为 |
| --- | --- | --- |
| `pack_policy_authority_missing` | 核心字段没有 sourceAuthority | 中止编译或进入显式受限状态 |
| `pack_policy_conflict_unresolved` | 同一字段存在多个 active 权威值 | 不进入正式生成链 |
| `scene_window_not_admitted` | 请求 scene/window 未被当前 packKind 准入 | 不由 runtime 改写场景 |
| `legacy_definition_read` | 读取 business prompt / expression positiveExamples 作为权威 | 只记录诊断，不能作为执行输入 |
| `duration_scene_identity_mixed` | packKind 被同时用作时长和场景身份 | 返回 Pack policy 修正需求 |
| `audience_delivery_mixed` | 正文受众与同步渠道混用 | 返回 Pack policy 修正需求 |

## J. Tracewatch 复验建议

后续复验不要直接看生成文本是否顺眼，应先按定义源分层复验：

1. `corePolicyAuthority`：1m/5m/30m 的 length、themeCount、tagCount、audience、scene 是否来自唯一 core policy。
2. `projectionNoOverride`：profile、expression、time-policy、generation-plan 是否只引用 core policy，不再自定义权威字段。
3. `legacyStaticUnreachable`：business prompt、positiveExamples、fallbackInstructions 是否不能进入新主路径。
4. `sceneWindowSeparation`：`dismissal_1m` 是否可以表达为 duration tier，而 `dismissal_window` 是否只是准入窗口。
5. `runtimeNoSemanticBackfill`：TR/checker/repair 是否没有在缺 policy 时自行补 School 业务语义。

## K. 最终裁决

当前 School Pack 的 1530 定义层尚未归一。`dismissal_1m / weekly_5m / holiday_30m` 当前同时承担时长档位、场景窗口、交付风格、结构模板、受众模式和长度预算，导致 Pack 内部定义互相覆盖。

正式裁决如下：

1. `1530PackKindCorePolicy` 必须成为 1m / 5m / 30m 的唯一核心定义源。
2. `durationTier`、`sceneWindow`、`deliveryStyle`、`structure`、`lengthBudget`、`audienceMode`、`tagCountSemantics` 必须拆成可引用对象。
3. business prompt、positiveExamples、fallbackInstructions、旧 generation baseline 全部降为派生或 legacy，不得承载业务权威。
4. `dismissal_1m` 可以默认关联放学前窗口，但不得继续把“1 分钟”与“放学前提醒”合并成不可拆身份。
5. 在 Pack policy 归一前，不建议继续要求 runtime 通过 checker、repair 或 finisher 修补 1530 业务定义冲突。

