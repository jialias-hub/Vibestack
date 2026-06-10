# TAD OS 主链语义偏置残留正式裁决 v1

- 任务编号：`task_032 / Verdo`
- 问题类型：主链机制问题
- 层级归属：`TR / Pack`
- 是否违反 `pack-neutral`：是
- 是否能防止他线复现：能
- 上位依据：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-主链宪法-v1-Adrian.md`
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Pack-Contract-v1-Adrian.md`
- 本轮不做：不改实现、不改 prompt、不做黑名单删词、不讨论文案自然度。

## 1. 总裁决

主链 `TR` 不得携带任何业务主题表达、业务点位补句、业务样例、业务 fallback 句。

`Pack` 可以保留业务内容，但必须通过已编译合同进入主链；凡是时间、天气、shared、受众相关内容，必须绑定当前 `lockedTheme / audienceMode / allowedPointIds / allowedActionDomains / factAdmissionContract`。合同不足时，主链只能显式失败或受限返回，不得选择默认业务骨架。

一句可执行口径：

> `positiveExamples` 不得进入 `first_draft`；`fallbackInstructions` 不得留在生成链；`shared.school_family_coordination` 在 `dismissal_1m + home_safety` 下缺的是 Pack 侧主题化 shared repair 合同与受众表达合同，不是 TR 可补句缺口。

## 2. 对象定义

### 2.1 主链语义注入

主链语义注入是指 `modules/tr` 这类主链文件中直接出现业务主题句、业务点位句、业务示例、业务 fallback 或业务补法。

- 是什么：业务内容越过 Pack 合同，直接进入主链机制。
- 不是什么：主链读取 Pack 已编译出的中性合同字段。
- 谁产生：当前残留多由 `llm-handoff-builder.js` 与 `template-resolver.js` 产生。
- 谁消费：`first_draft / repair / finisher` 的提示组装与模板解析链。
- 谁不能写：`TR` 不能写业务句，不能写 School 专属主题表达。

### 2.2 Pack 条件合同

Pack 条件合同是 Pack 对主题、事实、受众、shared 点进入生成链的显式准入说明。

- 是什么：`lockedTheme`、`audienceMode`、`allowedPointIds`、`allowedActionDomains`、事实触发条件、当前主题表达、当前受众表达、失败策略。
- 不是什么：原始模板句、原始正例、原始 fallback 文案。
- 谁产生：`Pack request-compiler / DPF 编译产物`。
- 谁消费：主链 `TR` 只能读取编译后的合同。
- 谁不能写：主链不能反向猜 Pack 合同。

### 2.3 静态不可达 fallback

静态不可达 fallback 是指配置里可以作为作者说明或兼容遗留存在，但不得进入运行期模型输入、模板正文、repair 指令、finisher 补文。

- 是什么：仅供离线治理、审计、迁移参考的配置项。
- 不是什么：运行期“材料不足时继续补一句”的来源。
- 谁产生：Pack 配置或历史资料。
- 谁消费：离线审计或迁移工具。
- 谁不能写：`first_draft / repair / finisher` 不能读取。

## 3. 命中点裁决表

| 命中点 | 主链机制 / Pack 内容 | 层级 | 是否违反 pack-neutral | 处理结论 | 裁决 |
| --- | --- | --- | --- | --- | --- |
| `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:2008` | 主链机制 | `TR` | 是 | 删 | `positiveExamples` 以 `fallbackMode: "default"` 进入模型输入，属于主链读取原始业务样例。不得进入 `first_draft`。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:2196` | 主链机制 | `TR` | 是 | 下沉 | `shared.school_family_coordination` 被主链写成学校、老师、家长共同提醒的一整句，属于 School shared 语义注入。只能由 Pack 编译为当前主题、当前受众的 shared repair contract。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:2329` | 主链机制 | `TR` | 是 | 下沉 + 加条件 | `food_safety.heat_spoilage_alert` 被主链写成“天热或久放食物”边界，属于食品主题表达和天气语义注入。应由 Pack 提供食品主题表达合同与天气事实准入合同。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:2549` | 主链机制 | `TR` | 是 | 删 | 主链把 `positiveExamples[0]` 作为“风格参考”注入提示，等同让原始样例进入执行链。不得进入 `first_draft` 或 repair。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/template-resolver.js:358` | 主链机制 | `TR` | 是 | 删 / 下沉 | 主链内置 `food_safety.heat_spoilage_alert` 默认句“天热别吃久放变质的食物”，导致食品点默认落成“天热”。该表达必须下沉 Pack，并受天气事实准入控制。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/template-resolver.js:513` | 主链机制 | `TR` | 是 | 删 | 主链内置 `shared.holiday_pre_leave_education` 默认句“放假前讲安全”，属于默认假前骨架。不得作为模板 fallback。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/template-resolver.js:522` | 主链机制 | `TR` | 是 | 删 / 下沉 | 主链内置 `shared.school_family_coordination` 默认句“回家后也请家长再提醒一次”，属于 School shared 语义注入。只能由 Pack 主题化合同提供。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:244` | Pack 内容 | `Pack runtime` | 位置本身不违反；无条件进入会违反 Pack Contract | 加条件 | Pack 可保留食品安全表达，但不能无事实地默认写“天热”。需要食品主题天气事实准入合同；无高温或时令信号时，不能生成天气判断句。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:488` | Pack 内容 | `Pack runtime` | 位置本身不违反；默认 fallback 可达会破坏合同 | 加条件 + 静态不可达 fallback | `shared.holiday_pre_leave_education` 只有在假前时间信号、当前主题 shared repair contract、当前受众表达同时成立时才可进入。默认“放假前讲安全”不得作为可达 fallback。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:497` | Pack 内容 | `Pack runtime` | 位置本身不违反；默认 fallback 可达会破坏合同 | 加条件 + 下沉合同 | `shared.school_family_coordination` 必须使用 Pack 编译出的当前主题、当前受众表达。默认“回家后也请家长再提醒一次”不得作为可达 fallback。 |
| `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json:1446` | Pack 内容 / 配置 | `Pack profile` | 留在 Pack 配置不违反；进入生成链则违反 | 静态不可达 | `fallbackInstructions` 可作为离线作者说明或迁移参考，但不得进入 `first_draft / repair / finisher` 的模型输入或自动补文路径。 |

## 4. 分类结论

### 4.1 主链绝对不该有的语义注入

以下内容属于主链绝对不该有：

- `TR` 中的 `positiveExamples` 默认样例注入。
- `TR` 中的“风格参考”样例注入。
- `TR` 中直接写 `food_safety.heat_spoilage_alert` 的表达句。
- `TR` 中直接写 `shared.holiday_pre_leave_education` 的假前句。
- `TR` 中直接写 `shared.school_family_coordination` 的家校承接句。

处理口径：从主链删除；若业务仍需要，必须由 Pack 编译合同提供。

### 4.2 Pack 可保留但必须加条件的合同

以下内容可以作为 School Pack 内容存在，但必须由 Pack 编译成条件合同：

- `food_safety.heat_spoilage_alert`
  - 必须说明它是高温事实触发点，还是一般“久放变质”食品边界。
  - 如果表达包含“天热 / 高温 / 气温高”，必须有天气事实或时令事实准入。
  - 没有事实信号时，只能使用非天气判断的食品变质边界表达，或跳过天气表达。

- `shared.holiday_pre_leave_education`
  - 必须绑定假前时间信号。
  - 必须绑定当前 `lockedTheme`。
  - 必须绑定当前 `audienceMode`。
  - 必须进入 `allowedPointIds` 后才可成为必补点。

- `shared.school_family_coordination`
  - 必须主题化。
  - 必须受众化。
  - 必须绑定 `allowedPointIds / allowedActionDomains`。
  - 不得以 generic 家校句进入模板正文或 repair。

### 4.3 配置层必须静态不可达的 fallback

以下配置不得进入运行期生成链：

- 原始 `positiveExamples`
- 原始 `fallbackInstructions`
- 原始 `filtered_for_execution`
- 原始 shared 词表默认句
- 原始模板 fallback 句

允许保留的唯一形态：

- 离线作者说明
- 迁移参考
- 审计资料
- 不进入模型输入的非执行元数据

## 5. 必须回答的问题

### 5.1 `food_safety.heat_spoilage_alert` 为什么会默认落成“天热”

根因不是模型自由发挥，而是链路中存在三层显式来源：

1. Pack profile 的点位表达把 `food_safety.heat_spoilage_alert` 定义为“天热 / 高温”相关表达。
2. `TR template-resolver` 内置默认句“天热别吃久放变质的食物”。
3. `Pack runtime template-provider` 也内置同样默认句，并在周提醒中写出“接下来几天气温高”。

正式裁决：

> `food_safety.heat_spoilage_alert` 不能在无天气事实、无高温时令事实、无 Pack 准入合同时默认落成“天热”。它要么由 Pack 编译为高温触发点，要么降为非天气判断的“久放 / 变质食品边界”，主链不得自己选择。

### 5.2 `positiveExamples` 是否还能进入 `first_draft`

不能。

`positiveExamples` 是原始业务样例，不是中性合同。它可以作为 Pack 离线资产、作者参考或测试资料存在，但不得进入 `first_draft` 模型输入，也不得作为 repair 的风格参考。

如果确实需要表达风格，只能由 Pack 编译成中性的、受众化的表达合同字段，例如：

- `audienceToneGoal`
- `styleConstraints`
- `sentenceShapePolicy`
- `forbiddenPatterns`
- `compiledExpressionPlan`

不能把样例全文交给主链。

### 5.3 `fallbackInstructions` 是否还能留在生成链

不能。

`fallbackInstructions` 可以留在 Pack 配置中作为离线说明，但必须对运行期静态不可达。它不得进入：

- `first_draft`
- `repair`
- `finisher`
- 模板正文 fallback
- 自动补文路径

合同不足时，正确行为是显式失败或受限返回。

### 5.4 `shared.school_family_coordination` 在 `dismissal_1m + home_safety` 下缺的是哪个合同层

缺的是 Pack 侧 `themeScopedSharedRepairContracts["shared.school_family_coordination"]` 的完整合同层，不是 TR 句子层。

该合同至少应包含：

- 当前 `lockedTheme = home_safety`
- 当前 `audienceMode`
- 当前主题表达
- 当前受众表达
- `allowedPointIds`
- `allowedActionDomains`
- 是否允许进入必补点
- 是否允许进入模板正文
- 合同缺失时的失败策略

如果这些字段不完整，TR 不得补“回家后也请家长再提醒一次”这类 generic shared 句。

## 6. 给 Ampere 的最小实施建议

优先改两层：

1. `modules/tr`
   - 删除 `positiveExamples` 进入 `first_draft / repair` 的入口。
   - 删除 `template-resolver.js` 中 School 业务默认句。
   - `TR` 只读取 Pack 编译后的合同字段。

2. `packs/school-safety`
   - 把食品主题天气表达拆成事实准入合同。
   - 把 `shared.school_family_coordination` 编译成当前主题、当前受众合同。
   - 让 `fallbackInstructions` 对生成链静态不可达。

先不要动：

- `draft-checker`
- 文案黑名单
- 关闭 repair
- 用更保守的默认模板替换旧默认模板

## 7. 通过标准

- 主链不再含业务主题补句、业务样例、业务 fallback。
- `positiveExamples` 不再进入 `first_draft`。
- `fallbackInstructions` 不再进入生成链。
- `food_safety.heat_spoilage_alert` 不再无事实默认写成“天热”。
- `shared.school_family_coordination` 在 `dismissal_1m + home_safety` 下只能由 Pack 主题化合同驱动；合同缺失时显式失败或受限返回。
