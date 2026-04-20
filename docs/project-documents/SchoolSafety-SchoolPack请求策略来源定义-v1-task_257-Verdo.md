# School Pack 请求策略来源定义 v1

任务：`task_257 / Verdo`

更新时间：2026-04-14

## 0. 任务边界

### 0.1 为什么现在做

- `task_256` 已经打通了 `DPF -> request-compiler` 的编译结果通道。
- 但 `modules/dpf/school-pack-request-artifacts.js` 里仍然内置了 `AUDIENCE_APPELLATION_RULES`、`AUDIENCE_CHANNEL_FALLBACK_MAP`、`TIME_PLAN` 这类 School 业务常量。
- 这些内容本质上不是 `DPF` 自己的知识，而是 `PDE` 请求解释策略或 `School Pack` 资产。
- 如果继续把它们写在 `modules/dpf/*`，就会再次混淆：谁定义业务策略、谁负责编译、谁负责消费。

### 0.2 这次不做什么

- 不改 `TR`。
- 不做真实复验。
- 不改多主题推荐。
- 不让 `DPF` 承担业务策略设计。

### 0.3 本轮完成口径

本轮只能写：

> **School Pack 请求策略来源 v1 已固定。**

不能写：

> **DPF 已经完成业务策略解耦实现。**

也不能写：

> **请求解释链已经全部改完。**

## 1. 核心结论

### 1.1 三层职责必须分开

School Pack 请求期相关策略，必须分成三层：

1. **策略定义层**：由 `PDE` 定义“要有哪些策略面”和“这些策略输出什么结构”。
2. **资产提供层**：由 `packs/school-safety/*` 提供当前 Pack 的具体值、映射和业务偏好。
3. **编译层**：由 `modules/dpf/*` 读取前两层，编译成 `request-compiler` 与 `PMA` 可直接消费的结构化结果。

### 1.2 DPF 只能编译，不能发明 School 业务常量

`DPF` 可以做：

- 读取策略资产
- 做结构校验
- 生成编译结果
- 输出稳定 contract

`DPF` 不可以做：

- 新增 School 的称呼判断规则
- 新增 School 的位形时间规则
- 新增 School 的业务主干选择规则
- 新增 School 的准入推导规则

### 1.3 四类策略必须各有来源

本轮固定：以下四类策略都必须有明确来源，不再允许写成 `modules/dpf/*` 内联常量：

- `audience` 策略
- `time / 位形` 策略
- `business prompt 主干` 策略
- `prepare admission` 策略

## 2. 总体归属模型

| 策略层 | 归属模块 | 负责什么 | 不负责什么 |
| --- | --- | --- | --- |
| 请求策略 contract | `modules/pde` | 定义策略名称、输入面、输出结构、优先级 | 提供 School 具体词表和映射值 |
| Pack 策略资产 | `packs/school-safety/*` | 提供 School 专属规则、枚举、映射、默认值 | 定义 TAD OS 通用请求 contract |
| 编译与发布 | `modules/dpf` | 读取策略 contract 与 Pack 资产，输出编译物 | 现场新增业务规则 |
| 消费执行 | `packs/school-safety/request-compiler.js`、`modules/pma/*` | 消费编译物，组装请求上下文 | 回头解释原始 Pack 资产树 |

## 3. 四类策略来源定义

### 3.1 audience 策略

#### 3.1.1 策略职责

用于回答以下问题：

- 当前请求的目标对象是谁
- `appellation` 可以映射成什么 `targetAudience`
- 渠道缺省时允许怎样回退
- 哪些是请求解释层的判断，哪些只是表达层标签

#### 3.1.2 正确来源

| 子项 | 来源归属 | 建议存放层 |
| --- | --- | --- |
| `explicitTargetAudiencePaths` | `PDE` 请求策略 contract | `modules/pde` 定义 contract |
| `appellationRules` | School Pack 业务输入解释资产 | `packs/school-safety/signals` |
| `channelFallbackMap` | School Pack 渠道偏好资产 | `packs/school-safety/signals` |
| `audienceMappings`（如“家长群/学生群/老师群”） | School Pack 表达资产 | `packs/school-safety/prompts` |
| 学段-对象联动偏置 | School Pack 补充约束 | `packs/school-safety/enrichment` |

#### 3.1.3 DPF 只应编译出的结果

`DPF` 只应编译：

- `audiencePlan.explicitTargetAudiencePaths`
- `audiencePlan.appellationRules`
- `audiencePlan.channelFallbackMap`
- `audiencePlan.expressionRefs`

这里的 `expressionRefs` 指向表达层资产引用，而不是把表达资产再写成新的内联常量。

#### 3.1.4 明确禁止

- 不允许在 `modules/dpf/*` 内新增 `家长 -> parent`、`老师 -> teacher` 这类 School 词表。
- 不允许在 `modules/dpf/*` 内新增 `parent_group -> parent` 这类渠道回退表。
- 不允许把 `audienceMappings` 当成 `DPF` 的默认知识。

### 3.2 time / 位形策略

#### 3.2.1 策略职责

用于回答以下问题：

- 什么时间线索会触发哪种时间槽
- 时间槽如何影响 `packKind`
- 不同位形对应什么时长、长度倾向和结构倾向
- 哪些是请求理解信号，哪些是表达层结果

#### 3.2.2 正确来源

| 子项 | 来源归属 | 建议存放层 |
| --- | --- | --- |
| 时间槽枚举与 contract 名称 | `PDE` 请求策略 contract | `modules/pde` |
| `scene / datetime / requestTime` 到时间槽的解释规则 | School Pack 时间信号资产 | `packs/school-safety/signals` |
| `timeSlot -> packKind` 映射 | School Pack 位形策略资产 | `packs/school-safety/signals` |
| `packKind -> duration / lengthPreference` | School Pack 位形表达资产 | `packs/school-safety/prompts` |
| 强时间锚点优先级 | `PDE` 决策顺序 contract | `modules/pde` |

#### 3.2.3 DPF 只应编译出的结果

`DPF` 只应编译：

- `timePlan.timeSlotRules`
- `timePlan.packKindByTimeSlot`
- `timePlan.modeDurationMap`
- `timePlan.modeLengthPreferenceMap`
- `timePlan.priorityRules`

#### 3.2.4 明确禁止

- 不允许在 `modules/dpf/*` 内直接写 `dismissal_1m -> 1`、`holiday_30m -> 30` 这类 School 位形常量。
- 不允许在 `modules/dpf/*` 内直接写 `weekly_5m -> school_day` 或 `holiday_30m -> 假前` 这类时间槽映射。
- 不允许让 `DPF` 自己决定“School 默认位形是什么”。

### 3.3 business prompt 主干策略

#### 3.3.1 策略职责

用于回答以下问题：

- 请求更接近哪种业务主干
- 哪些词、时间槽、长度偏好可以作为主干选择线索
- 选中主干后要给 `request-compiler` 什么说明

#### 3.3.2 正确来源

| 子项 | 来源归属 | 建议存放层 |
| --- | --- | --- |
| 主干选择输出 contract | `PDE` 请求策略 contract | `modules/pde` |
| `packKind` 级主干模板选择规则 | School Pack Prompt 资产 | `packs/school-safety/prompts` |
| `intentTerms / selectionReason / backboneSummary` | School Pack Prompt 资产 | `packs/school-safety/prompts` |
| 与学段、属地联动的轻量补充偏好 | School Pack 补充约束 | `packs/school-safety/enrichment` |

#### 3.3.3 DPF 只应编译出的结果

`DPF` 只应编译：

- `businessPromptBackbonePlan.minimumScore`
- `businessPromptBackbonePlan.templatesByPackKind`
- `businessPromptBackbonePlan.supportingRefs`

#### 3.3.4 明确禁止

- 不允许在 `modules/dpf/*` 内新增“短提醒/长文/假前/放学前”这类 School 意图词集合。
- 不允许让 `DPF` 自己写 `selectionReason` 或 `businessPromptBackboneSummary` 的 School 文案。
- 不允许把 `business prompt 主干` 误写成 `TAD OS` 通用 contract 默认值。

### 3.4 prepare admission 策略

#### 3.4.1 策略职责

用于回答以下问题：

- 请求在进入托管编译前，至少需要哪些字段
- 哪些字段可以从已有 School 输入推导
- 哪些字段必须由前端至少提供其一
- 哪些地区绑定索引可参与推导

#### 3.4.2 正确来源

| 子项 | 来源归属 | 建议存放层 |
| --- | --- | --- |
| `hardRequiredFields / optionalFields` 结构 contract | `PDE` 请求准入 contract | `modules/pde` |
| `derivableFields` 的 School 来源声明 | School Pack 请求解释资产 | `packs/school-safety/enrichment` |
| `frontendMustProvideOneOf` | School Pack 接入约束资产 | `packs/school-safety/enrichment` |
| `weather.defaultLocation / regionBindings` | School Pack provider 资产 | `packs/school-safety/providers` |
| 地区标签到行政区代码的编译索引 | `DPF` 编译结果 | `modules/dpf` 输出 |

#### 3.4.3 DPF 只应编译出的结果

`DPF` 只应编译：

- `prepareAdmissionPlan.hardRequiredFields`
- `prepareAdmissionPlan.derivableFields`
- `prepareAdmissionPlan.frontendMustProvideOneOf`
- `prepareAdmissionPlan.optionalFields`
- `regionBindingIndex`

#### 3.4.4 明确禁止

- 不允许 `DPF` 自己新增 `hardRequiredFields`。
- 不允许 `DPF` 自己新增 `derivableFields` 的 School 解释链。
- 不允许 `DPF` 把 `weather.regionBindings` 当作自己的内建知识。

## 4. DPF 编译边界 v1

### 4.1 DPF 输入面

`DPF` 的正确输入面应是：

- `PDE` 已定义的请求策略 contract
- `School Pack` 已提供的 signals / prompts / enrichment / providers 资产
- 必要的 Pack profile 引用关系

### 4.2 DPF 输出面

`DPF` 的正确输出面应是：

- `audiencePlan`
- `timePlan`
- `prepareAdmissionPlan`
- `businessPromptBackbonePlan`
- `regionBindingIndex`

### 4.3 DPF 不应持有的内容

`modules/dpf/*` 内不应继续持有：

- School 专属词表
- School 专属渠道回退
- School 专属时间位形映射
- School 专属业务主干意图词
- School 专属前端准入来源说明

也就是说，`DPF` 保存的是**编译结果**，不是**业务知识原文**。

## 5. 请求策略来源的读取顺序

本轮固定以下读取顺序：

1. **先读 PDE contract**：确定本次需要哪些策略面，以及输出 contract 长什么样。
2. **再读 School Pack 资产**：补当前 Pack 的具体值、映射和说明。
3. **再由 DPF 编译**：生成稳定的请求期编译结果。
4. **最后由 request-compiler / PMA 消费**：只消费编译结果，不再主路径读取原始资产树。

## 6. 对 `modules/dpf/school-pack-request-artifacts.js` 的明确判断

当前文件里的以下内容，不应继续作为 DPF 自定义常量长期存在：

- `AUDIENCE_APPELLATION_RULES`
- `AUDIENCE_CHANNEL_FALLBACK_MAP`
- `TIME_PLAN`

原因分别是：

- 前两者属于 `School Pack` 的 audience 请求解释资产。
- `TIME_PLAN` 里的时间槽与位形映射，属于 `School Pack` 的 time / 位形策略资产。
- 这些内容都可以被 `DPF` 编译，但不应由 `DPF` 自己书写成业务规则源头。

## 7. 给 Ampere 的最小实施顺序

1. 先把 `audience` 请求解释策略从 `modules/dpf/school-pack-request-artifacts.js` 迁成可引用的 Pack 策略资产。
2. 再把 `TIME_PLAN` 拆成：
   - 时间槽解释规则
   - `timeSlot -> packKind` 映射
   - `packKind -> duration / lengthPreference` 表达映射
3. 再把 `businessPromptTemplateSelection` 的 School 业务主干规则固定为 Prompt 资产来源，由 `DPF` 只编译引用结果。
4. 最后把 `prepareAdmission` 的来源说明拆成：
   - `PDE` contract
   - School Pack derivation 资产
   - provider 编译索引

在这四步完成前：

- 不要继续往 `modules/dpf/*` 增加新的 School 业务常量。
- 不要让 `request-compiler` 回到直接读取原始 `packProfile` 的旧路径。

## 8. 与 task_253 / task_256 的关系

- `task_253` 解决的是：`TAD OS` 主链职责与 `School Pack` 外挂边界。
- `task_256` 解决的是：`DPF -> request-compiler` 编译结果通道已经建立。
- `task_257` 解决的是：这个通道里究竟哪些是策略源、哪些是 Pack 资产、哪些只是 DPF 编译结果。

因此，本轮不是新增能力，而是把“策略来源”说明白，避免 `DPF` 再次被误写成业务策略层。

## 9. 最终固定结论

- `PDE` 负责定义请求策略 contract。
- `packs/school-safety/*` 负责提供 School Pack 的具体策略资产。
- `DPF` 只读取并编译这些策略，不再作为 School 业务常量的定义者。
- `request-compiler` 与 `PMA` 只消费编译结果，不再主路径回读原始业务资产树。

本轮固定结论只有一句：

> **School Pack 请求策略来源 v1 已固定。**
