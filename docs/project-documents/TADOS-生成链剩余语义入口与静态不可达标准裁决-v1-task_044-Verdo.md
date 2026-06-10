# TAD OS 生成链剩余语义入口与静态不可达标准裁决 v1

- 任务编号：`task_044 / Verdo`
- 任务主题：生成链剩余语义入口与静态不可达标准裁决
- 任务性质：边界裁决，不做实现
- 时间：2026-04-21
- 本轮不做：不改运行时代码、不改 prompt 文案、不新增黑名单、不调整模型槽、不讨论单句自然度

## 1. 四问结论

### 1.1 这是主链机制问题还是 Pack 内容问题

这是 `TR / Pack` 的边界问题。

- `TR` 问题：只要主链仍允许 Pack 原始语义资产、默认样例、fallback 文案、旧 variants 通过任何侧路进入模型可见输入或自动补文路径，就是主链机制问题。
- `Pack` 问题：Pack 可以持有业务资产，但必须把可执行生成材料编译成主题化、受众化、带准入条件的合同；不能把原始业务资产交给主链兜底。

### 1.2 属于哪一层

- 主责任层：`TR`
- 合同供给层：`Pack`
- 具体边界：`TR` 只能读取已编译合同；`Pack` 可以保留离线资产，但不得让离线资产直接回流生成链。

### 1.3 是否违反 pack-neutral

只要带业务语义倾向的资产还能进入 `first_draft / repair / finisher / templateProvider / light_repair / restricted_partial_repair` 的模型输入或自动补文路径，就违反 `pack-neutral`。

### 1.4 能否防止以后重复踩坑

能。

本轮裁决不是 School 专项句子修补，而是通用治理规则：任何 Pack 的样例、fallback、旧 variants、作者提示、模板默认正文，都必须证明对生成链静态不可达；否则主链通用化不成立。

## 2. 对象定义

### 2.1 生成链

生成链是指会影响最终生成文本的运行期路径，包括：

- `tr.first_draft`
- `tr.repair`
- `finisher`
- `templateResolver -> templateProvider -> buildPackSections`
- `llm-node-router` 组装的 prompt payload
- `llm-handoff-builder` 组装的 handoff / checklist / allowed materials
- `light_repair`
- `restricted_partial_repair` 的任何模型可见输入或自动补文分支

生成链不是只指 LLM 节点。只要某条路径能把资产变成模型可见材料、模板正文、修补指令或最终文本，它就属于生成链。

### 2.2 离线资产

离线资产是指可供作者、审计、迁移、评估、人工比对使用，但不得在运行期被生成链读取的资产。

离线资产可以存在于仓库中，但必须与运行期 loader、prompt builder、template provider、repair router 静态隔离。

### 2.3 自动补文路径

自动补文路径是指不经过 Pack 当前主题合同、当前受众合同、当前 action domain 准入，就把文本片段写入 prompt、模板正文、repair 指令或最终稿的路径。

自动补文路径包括但不限于：

- fallback 正文
- 默认样例
- 默认 shared 句
- 默认主题骨架
- 默认天气 / 时间 / 家校承接句
- 通过 `reference_only` 让模型可见的业务样例

### 2.4 静态不可达

静态不可达不是“当前样例没触发”，而是代码与合同层面证明某资产不能进入生成链。

一句话定义：

> 资产可以存在，不等于可以被运行期读取；静态不可达要求从 import、loader、字段选择、prompt payload、trace source 到测试断言都证明它不会成为生成材料。

## 3. 入口逐项裁决

| 入口 | 当前性质 | 裁决分类 | 处理结论 |
| --- | --- | --- | --- |
| `packs/school-safety/profiles/school-safety-pack-profile-v1.json:1446` 的 `fallbackInstructions` | Pack 作者提示 / 旧修补建议 | 必须迁出当前层 | 不应继续作为运行期 profile 可读字段。可迁到离线作者说明；若短期仍在 profile，必须被 runtime schema 和 loader 排除，且生成链静态不可达。 |
| `packs/school-safety/profiles/school-safety-pack-profile-v1.json:107` 的 `shared.*` 旧 variants | shared 旧表达变体 / 识别候选 | 允许保留但必须生成链静态不可达 | 可作为离线迁移参考或非生成识别别名存在；不得作为模板正文、repair 材料、`summary`、`repairInstruction`、fallback shared 句进入生成链。 |
| `positiveExamples` | Pack 正例资产 | 允许保留且可离线存在 | 可用于离线评估、作者参考、迁移比对；不得进入 `first_draft`、`repair`、`reference_only`、handoff、template snapshot 或任何模型可见 payload。 |
| `packs/school-safety/runtime/template-provider.js:151` 的 `resolveDismissalSharedPointText` | Pack runtime 生成入口 | 必须迁出当前层 | `templateProvider` 可保留为 Pack runtime 入口，但不得读取原始 `pointEntry.instruction` 或旧 variants 作为正文来源；只能消费已编译的 `themeScopedSharedRepairContracts` 与经过准入的 required point contract。 |
| `modules/tr/llm-node-router.js:876` 的 `themeScopedSharedRepairContracts` 压缩入口 | TR 读取 Pack 编译合同 | 可保留 | 这是合法合同入口，但只能承载已编译合同字段；不得把 raw variants、fallbackInstructions、positiveExamples 包装成 `summary / repairInstruction / semanticIntent` 后送入 repair。 |
| `modules/tr/llm-handoff-builder.js:2005` 的表达合同压缩 | TR handoff 合同组装 | 可保留 | 当前保留 `bannedPatterns` 可作为负向合同；`positiveExamples` 不得重新进入该入口。负向约束不能扩展成正向样例或默认写法。 |
| `modules/tr/template-resolver.js:897` 的 `buildPackSections` 调用 | TR 调 Pack runtime 边界 | 可保留 | active `templateProvider` 调用本身合法，但它是生成链入口，必须只接收编译产物；不得成为 `fallbackInstructions / old variants / generic shared` 回流正文的侧路。 |
| `reference_only` | 模型可见参考区 | 允许保留但必须生成链静态不可达 | `reference_only` 不是豁免区。任何业务样例、fallback、旧 variants、默认骨架只要放进 `reference_only`，仍算进入生成链，必须禁止。 |
| `light_repair` | 轻量 repair 路径 | 可保留 | 只能读取小型合同、目标片段、当前 issue；不得读取完整 Pack 作者提示、默认样例、fallbackInstructions 或旧 variants。 |
| `restricted_partial_repair` | 受限返回 / 失败暴露路径 | 可保留 | 它应是“保留可用首稿 + 暴露失败原因”的终止策略；不得再调用模型补文，也不得把材料不足转成默认 shared 或默认主题骨架。 |
| `filtered_for_execution` | 旧 Pack 作者材料压缩入口 | 必须迁出当前层 | 只要它仍可能携带 selectedTemplate、repairStrategies、prompt 骨架或业务表达，就不得作为 repair / first_draft 允许材料；必须由编译合同替代。 |

## 4. 四类正式归档

### 4.1 允许保留且可离线存在

这些资产可以保留在 Pack 仓库内，但只能服务作者、评估、迁移、人工审计，不得被运行期生成链读取。

- `positiveExamples`
- 历史样例稿
- Pack 作者说明
- 旧表达迁移参考
- 离线测试基准文本

允许条件：

- 不被 runtime loader 读取为生成材料
- 不进入 prompt payload
- 不进入 template snapshot
- 不进入 `reference_only`
- 不进入 repair 指令
- 不进入 finisher 语义模板

### 4.2 允许保留但必须生成链静态不可达

这些资产短期可以保留在原位置或相邻文件中，但必须证明对生成链不可达。

- `shared.holiday_pre_leave_education` 旧 variants
- `shared.school_family_coordination` 旧 variants
- `fallbackInstructions` 的迁移期副本
- `reference_only` 里可能被误放入的业务参考
- `templateProvider` 旁路能访问到的旧 raw instruction

硬口径：

> 保留不是运行许可。只要模型可见、模板可见、repair 可见、finisher 可见，就不是静态不可达。

### 4.3 必须迁出当前层

这些内容不应继续停留在当前运行期层级。

- `fallbackInstructions` 不应继续作为运行期 profile 字段存在，应迁到 Pack 作者文档或离线迁移资产。
- `shared.*` 旧 variants 如需服务生成，必须迁成 `themeScopedSharedRepairContracts`，并带当前主题、当前受众、触发条件、准入点、失败策略。
- `templateProvider` 中读取 raw `pointEntry.instruction` 作为 shared 正文来源的行为，必须迁为读取编译合同。
- `filtered_for_execution` 中任何业务 prompt 骨架，必须迁为结构化 `compiledGenerationTaskPlan / filteredTemplateSnapshot / themeScopedSharedRepairContracts`。

### 4.4 必须删除

这些内容不能保留任何运行期入口。

- 主链默认主题骨架
- 主链默认样例
- 主链默认补法
- 主链默认交通 / 假前 / 天气 / 家校承接句
- 把 `positiveExamples` 放回 `first_draft / repair / reference_only` 的入口
- 把 `fallbackInstructions` 放入 repair allowed materials 的入口
- `restricted_partial_repair` 中继续触发 LLM 自动补文的入口
- 合同缺失时“找最接近默认场景补掉”的入口

## 5. 必须裁清的问题

### 5.1 `fallbackInstructions` 是否可以继续留在 profile 中

不应继续作为运行期 profile 可读字段存在。

允许的唯一形态：

- 迁到 Pack 离线作者说明；或
- 短期保留为 `authoringOnly` / `migrationOnly` 类字段，并由 runtime schema、loader、prompt builder 明确排除。

禁止的形态：

- 作为 `repair` fallback
- 作为 `light_repair` 材料
- 作为 `reference_only`
- 作为 `templateProvider` 默认补句
- 作为 `restricted_partial_repair` 的补文依据

### 5.2 `shared.*` 旧 variants 是否可以继续留在 Pack 中

可以留在 Pack 仓库，但不能作为生成表达来源。

允许用途：

- 离线迁移参考
- 非生成识别别名
- 人工审计比对

禁止用途：

- 直接写入 `summary`
- 直接写入 `repairInstruction`
- 直接作为模板正文
- 直接作为 repair 缺口补句
- 合同缺失时作为 generic shared 默认句

如果 `shared.*` 要进入生成链，必须先变成当前主题、当前受众、当前 packKind、当前触发条件下的 `themeScopedSharedRepairContracts`。

### 5.3 `positiveExamples` 是否还能作为离线资产存在

可以。

但它们不能进入任何模型可见路径：

- 不能进入 `first_draft`
- 不能进入 `repair`
- 不能进入 `reference_only`
- 不能进入 handoff checklist
- 不能进入 template snapshot
- 不能作为 audience fallback 或 style reference

正例的唯一合规用途是离线评估、作者参考、迁移比对和人工审计。

### 5.4 `reference_only / templateProvider / light_repair / restricted_partial_repair` 是否仍有资产回流生成链的可能

有，因此必须按以下边界治理：

- `reference_only`：模型可见即属于生成链；不得放业务样例、fallback、旧 variants、默认骨架。
- `templateProvider`：是生成链入口；只能读编译合同，不能读原始 variants、raw instruction、fallbackInstructions。
- `light_repair`：只是输入更小，不是权限更大；只能读当前 issue、当前片段、当前合同。
- `restricted_partial_repair`：应是受限返回或显式失败，不应再生成新业务内容；一旦调用模型补文，就不再是受限返回。

## 6. 静态不可达判定标准 v1

一项资产要被判定为“生成链静态不可达”，必须同时满足以下证据。

### 6.1 代码依赖证据

- 没有运行期 `import / require / loader` 把该资产读入生成链模块。
- `templateProvider`、`template-resolver`、`llm-handoff-builder`、`llm-node-router`、`repair-instruction-builder` 不读取该资产作为 fallback、样例、正文、summary、repairInstruction 或 styleReference。
- 若文件仍被加载，必须有字段级白名单，明确排除该资产字段。

### 6.2 Prompt payload 证据

该资产不得出现在：

- `locked_contract`
- `task_objective`
- `allowed_materials`
- `repair_scope`
- `output_contract`
- `reference_only`
- `current_draft` 之外的新增补文材料
- `filteredTemplateSnapshot`
- `pack_authoring_prompt.filtered_for_execution`

### 6.3 自动补文证据

该资产不得被用于：

- 默认标题
- 默认段落
- 默认 shared 句
- 默认天气 / 时间 / 属地句
- 默认家校承接句
- repair 缺口补写
- finisher 语义补写

### 6.4 Trace 与审计证据

运行期 trace、prompt stats、route meta 或 allowed material sources 中不得出现以下 source：

- `positiveExamples`
- `fallbackInstructions`
- `shared.*.variants`
- `pack_authoring_prompt.filtered_for_execution`
- `raw selectedTemplate.promptLines`
- `generic shared fallback`
- `default traffic / holiday / weather skeleton`

若需要保留来源记录，只能标为离线或迁移来源，不得标为 allowed material source。

### 6.5 测试证据

至少应有静态审计或单元断言证明：

- `first_draft` prompt payload 不含 `positiveExamples / fallbackInstructions / old variants`
- `repair` prompt payload 不含 `positiveExamples / fallbackInstructions / old variants`
- `reference_only` 不含业务样例或 fallback
- `templateProvider` 在 shared 合同缺失时返回 `null` 或跳过，不回退旧 variants
- `restricted_partial_repair` 不调用模型生成新增业务内容
- 合同缺失时结果为 `restricted_partial_repair` 或显式失败

## 7. 给 Ampere 的最小实施建议

本轮只给边界，不写补丁。后续最小实现建议如下：

### 7.1 第一优先级：证明静态不可达

建议检查并加断言：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/template-resolver.js`

目标：

- prompt payload 不含 `positiveExamples / fallbackInstructions / old variants`
- `reference_only` 不再成为业务参考侧路
- `filtered_for_execution` 不再进入 repair 允许材料

### 7.2 第二优先级：收紧 Pack runtime 入口

建议检查：

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json`

目标：

- `templateProvider` 只读编译合同，不读 raw variants 或 raw instruction 作为 shared 正文
- `fallbackInstructions` 迁出运行期 profile 可读层，或被 runtime loader 明确排除
- `shared.*` 旧 variants 只能作为离线 / 非生成识别资产

### 7.3 先不要动的层

- 不动模型槽
- 不改预算阈值
- 不改黑名单
- 不靠删交通词证明修好
- 不把 Pack 业务句写进 TR

## 8. 一句话硬口径

**任何 Pack 语义资产允许存在，不等于允许进入生成链；`fallbackInstructions / shared.* old variants / positiveExamples / filtered_for_execution` 必须对 `first_draft / repair / finisher / templateProvider / light_repair / restricted_partial_repair / reference_only` 静态不可达。若当前主题合同不足，只能 `restricted_partial_repair` 或显式失败，不得回退默认主题骨架。**
