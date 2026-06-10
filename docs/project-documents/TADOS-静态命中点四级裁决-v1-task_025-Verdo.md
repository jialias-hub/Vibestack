# TAD OS 静态命中点四级裁决 v1

- 任务编号：`task_025 / Verdo`
- 任务主题：基于 `task_024` 静态审计，对默认主题、默认样例、shared 修补链、repair 可见材料、finisher 语义模板做四级正式裁决
- 任务性质：制度口径裁决，不做实现
- 本轮不做：不改代码、不补 prompt、不做黑名单删词、不讨论文案自然度
- 完成口径：把命中点分成 `P0 必删 / P1 加条件 / P2 下沉 Pack 合同 / 可保留` 四类，并把 shared、repair 材料不足、positiveExamples、filtered_for_execution、audience fallback、finisher 模板的边界说死

## 1. 为什么做

`task_024` 已把静态链路暴露清楚：

- 默认主题回退还在
- shared 修补点还会进入正文链
- repair 可见材料还留有默认样例、默认补法入口
- finisher 仍保留交通 / 假前语义骨架

所以本轮不再讨论“哪句像交通”，而是直接定规矩：

> **凡是带主题倾向、带默认样例、带默认补法、带默认交通/假前骨架的链路，都不能继续留在主链自动运行路径。**

## 2. 这轮不做什么

- 不给 Ampere 写 patch
- 不做实现优先级拆单
- 不把现有风险包装成“合理 degraded”
- 不给“默认兜底再保守一点”留后门

## 3. 与主线的关系

这轮是主链通用化是否成立的硬标准。

如果主链里还允许：

- 默认主题
- 默认样例
- 默认补法
- 默认交通 / 假前骨架

继续进入 repair 或 finisher，

> **那主链通用化就不成立。**

## 4. 一句话裁决

**主链不得再携带任何默认主题、默认样例、默认补法、默认交通 / 假前骨架；时间敏感点、天气点、shared 点只有在 Pack 编译出的显式条件成立时才可进入；主题表达、受众表达、shared 修补合同一律下沉 Pack；材料不足时只允许 `restricted_partial_repair` 或显式失败。**

---

## 5. 四级裁决

## 5.1 P0 必删

这些项必须从自动主链、repair 模型输入、finisher 自动补文路径里移除。

### A. 主链默认主题

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:1312`
  - `return "traffic_safety";`
  - 裁决：**P0 必删**
  - 原因：这是最典型的默认主题回退。

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:1087`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:1155`
  - `baseScenario / basePolicy` 仍以 `default -> traffic_safety -> first scenario` 兜底
  - 裁决：**P0 必删**
  - 原因：这不是中性 fallback，而是显式带主题倾向的默认补位。

### B. 默认样例

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:1991`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:2528`
  - `positiveExamples` 仍通过 `fallbackMode: "default"` 进入 handoff / checklist
  - 裁决：**P0 必删**
  - 原因：默认样例一旦仍在模型可见路径，就是默认语义注入。

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json:55`
  - `dismissal_1m` 当前 pack 级样例仍是交通样例
  - 裁决：**P0 必删出自动主链路径**
  - 说明：这类样例可以作为 Pack 离线资产存在，但不得进入主链默认模型输入。

### C. 默认补法

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:659`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:667`
  - 按 `packKind + scenario + pointId` 直接返回现成补句
  - 裁决：**P0 必删**
  - 原因：这已经不是合同，而是主链直接代替 Pack 生成主题语义。

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json:1446`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json:1578`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json:1686`
  - `fallbackInstructions`
  - 裁决：**P0 必删出主链模型输入**
  - 说明：可以保留为 Pack 内部设计说明，但不得再进入 repair 自动补法。

### D. 默认交通 / 假前骨架

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:473`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:482`
  - 直接把 `shared.holiday_pre_leave_education / shared.school_family_coordination` 展开成正文句
  - 裁决：**P0 必删出默认正文展开链**
  - 原因：shared 点一旦误入上游，这里就把 generic shared 直接放大成正文骨架。

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:2454`
  - `pack_authoring_prompt.filtered_for_execution`
  - 裁决：**P0 必删出 repair 允许材料**
  - 原因：它在当前形态下仍可夹带 `selectedTemplate / repairStrategies / prompt骨架`，不是中性结构对象。

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:86`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:139`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:144`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:152`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js:160`
  - `fallbackTitle`、`scenarioBackground.default`、`actionPointGroups`、`parentCooperation.default`
  - 裁决：**P0 必删出自动 finisher 语义补文路径**
  - 原因：这些不是格式修补，而是完整交通主题骨架。

### E. 默认受众 fallback

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:17`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:22`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:39`
  - `fallbackResolveAudienceMaterialMode / fallbackSelectAudienceScopedValue / fallbackSelectAudienceScopedArray`
  - 裁决：**P0 必删出语义选择链**
  - 原因：受众缺失时不能再自动拿 `default` 当语义材料。

## 5.2 P1 加条件

这些项不是一律删除，但必须增加显式编译条件，不能靠“位形默认”、“模型理解”或“最接近场景”进入。

### A. 时间敏感点

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:67`
  - `THEME_SCOPED_SHARED_REPAIR_POLICY.dismissal_1m.enabledPointIds`
  - 裁决：**P1 加条件**
  - 规则：
    - `shared.holiday_pre_leave_education` 只有在 **Pack 已编译出假前时段 / 假前节点 / 假前规则信号** 时，才允许进入必补点。
    - 仅因为 `packKind = dismissal_1m`、`放学前`、`离校场景`，**不允许**进入必补点。

### B. shared 点

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:199`
  - `resolveRequestedSharedPointIds` 遇到 `home_school_coordination_missing / home_school_reminder_missing` 会主动塞入 `shared.school_family_coordination`
  - 裁决：**P1 加条件**
  - 规则：
    - 只有当当前 `lockedTheme` 已编译出该 shared 点的主题化 repair contract 时，才允许自动加入 repair 目标。
    - 否则不自动加入。

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:72`
  - `buildLocalityGuidanceText`
  - 裁决：**P1 加条件**
  - 规则：
    - 属地、路口、接送、天气引导句，只有在已编译的 locality / weather / dateRole 触发条件成立时才可进入。
    - 不能作为 dismissal 默认背景句使用。

### C. 天气点

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:754`
  - `weather_role_mismatch`
  - 裁决：**P1 加条件**
  - 规则：
    - 天气点只能在 `compiledWeatherFact / weatherRole / weatherActionPoints` 已存在时进入 repair。
    - 不允许凭“天气像是相关”补天气动作。

## 5.3 P2 下沉 Pack 合同

这些项不是主链职责，必须由 Pack 侧正式编译为合同字段。

### A. 主题表达

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:197`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:213`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:228`
  - 当前 `buildDismissalSharedRepairInstruction / Summary / Contracts`
  - 裁决：**P2 下沉 Pack 合同**
  - 说明：这是对的归属方向，主题句、承接句、shared 修补句都应由 Pack 编译，不应由 TR 临时猜。

### B. 受众表达

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:199`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:206`
  - `student_oral / parent_group / oral_only` 的 shared 修补口气
  - 裁决：**P2 下沉 Pack 合同**
  - 说明：受众表达是 Pack 业务语义，不是主链语义。

### C. shared 修补合同

- `shared.holiday_pre_leave_education`
  - 裁决：**P2 下沉 Pack 合同**
  - 规则：
    - 必须主题化
    - 必须时间化
    - 必须受众化
    - 只在 `当前假前信号 + 当前主题 repair contract` 同时成立时可进入必补点

- `shared.school_family_coordination`
  - 裁决：**必须主题化，属于 P2**
  - 规则：
    - 不能再以 generic summary 进入 repair
    - 必须绑定 `lockedTheme`
    - 必须绑定当前 `audienceMode`
    - 必须绑定 `allowedPointIds / allowedActionDomains`

### D. positiveExamples 的唯一允许去处

- `positiveExamples` 如果未来保留，只能是：
  - Pack 离线资产
  - 或 Pack 编译时的非模型执行参考元数据
- 不允许继续作为：
  - 主链默认样例
  - repair 参考样例
  - audience fallback 样例

## 5.4 可保留

这些项没有主题倾向，可以保留。

### A. 中性失败暴露

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:73`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:226`
  - `restricted_partial_repair`
  - `theme_scoped_shared_repair_contract_missing`
  - 裁决：**可保留**
  - 原因：这是失败状态，不是默认语义补文。

### B. 中性结构 / patch 范围限制

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:2528`
  - `objective: 只修补 repair_scope 点名的问题`
  - 裁决：**可保留**

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json:1436`
  - `repairPatchPolicy / finisherPatchPolicy` 的 `patchScope / preserveUnflaggedParagraphs / allowFullRewrite=false`
  - 裁决：**可保留**
  - 前提：只保留中性 patch 范围，不夹带主题补句。

### C. 中性审计字段

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:440`
  - `audienceFallbackUsed`
  - 裁决：**可保留**
  - 前提：它只能是 trace / audit 字段，不能反过来驱动语义 fallback。

### D. 已经做对的 repair gating

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:2609`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3029`
  - repair 路径当前已不再注入 `positiveExamples`
  - 裁决：**可保留**
  - 说明：这层 gating 应继续保留，不要回滚。

---

## 6. 必须说死的四个问题

## 6.1 `shared.holiday_pre_leave_education` 何时允许进入必补点

只在以下条件同时成立时允许进入：

1. 当前 Pack 已编译出 **假前时间信号**
2. 当前 `lockedTheme` 已编译出该 shared 点的 **主题化 repair contract**
3. 当前 `audienceMode` 已编译出对应受众表达
4. 该点已经进入本次 `allowedPointIds`

除此之外，一律不允许进入必补点。

特别是下面这些情况，**绝对不构成准入条件**：

- 只是 `packKind = dismissal_1m`
- 只是“放学前”
- 只是正文里提到离校或回家
- 只是模型觉得“顺便提醒一下也合理”

## 6.2 `shared.school_family_coordination` 是否必须主题化

**必须。**

不是“建议”，而是强制：

- 不主题化，不得进入 repair
- 不主题化，不得进入模板正文
- 不主题化，不得当 generic family reminder 使用

## 6.3 `positiveExamples / filtered_for_execution / audience fallback / finisher 模板` 哪些必须删

### 必须删

1. 所有进入主链模型输入的默认 `positiveExamples`
2. repair 可见的 `pack_authoring_prompt.filtered_for_execution` 当前整对象
3. `audience fallback` 的 default 语义选材逻辑
4. 自动 finisher 路径里的主题语义模板：
   - `fallbackTitle`
   - `scenarioBackground.default`
   - `actionPointGroups`
   - `parentCooperation.default`
   - `safetyClosure.default`

### 可保留但只能拆成中性字段

1. `filtered_for_execution` 里的纯结构字段
   - `jsonOnly`
   - `allowedFields`
   - `sectionsAllowed`
   - 中性长度限制
2. `audienceFallbackUsed` 这类审计字段

## 6.4 材料不足时是否只能 `restricted_partial_repair` 或显式失败

**是。**

当前制度口径固定为：

1. 有可用首稿：只允许 `restricted_partial_repair`
2. 没有可用首稿：只允许显式失败
3. 不允许第三条路：
   - 不允许默认补成“最像的主题”
   - 不允许默认补成“最像的 shared 句”
   - 不允许默认补成“交通 / 假前骨架”

---

## 7. 最小实施建议

这轮不做实现，但下一单建议给 `Ampere`：

### 第一优先层

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js`

目标：

- 删干净默认样例、默认受众 fallback、repair 可见的默认 prompt 骨架

### 第二优先层

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json`

目标：

- 给 `shared.holiday_pre_leave_education / shared.school_family_coordination` 补齐真正的主题化、受众化、时间化 repair contract
- 删掉 generic shared 直接写正文的默认展开

### 第三优先层

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-strategies/production-finisher-policy.js`

目标：

- 清掉自动 finisher 的交通 / 假前语义骨架

---

## 8. 本轮最终口径

从这一轮开始，主链一律按下面标准判断：

> **默认主题、默认样例、默认补法、默认交通 / 假前骨架，一律不再允许进入自动链路。**

而 shared、时间、天气、受众这几类点位：

> **没有 Pack 编译合同，就只能失败显式暴露，不能让模型自己补。**
