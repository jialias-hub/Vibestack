# TADOS Governance Workbench 信息架构重构方案 v1

更新时间：2026-04-26  
任务编号：`task_010 / Rowen`  
汇报对象：`pidan`  
协作对象：`Kepler`  
能力定位：治理工作台产品信息架构与前端展示合同

## 一、目标

当前治理工作台已经能实时消费 Kepler 的审查结果，但页面仍偏“内部对象展示”。本方案的目标是把工作台改成“用户决策界面”：

- Pidan 不需要理解内部审查术语，也能判断当前系统是否可信。
- 首页 10 秒内回答：现在能不能继续看、哪里有风险、下一步谁处理。
- 每条输出都有一句人能理解的判断原因。
- 证据可以追溯，但不淹没首页。
- 技术字段保留给开发者，但默认折叠。
- Kepler 后端可以据此提供稳定的前端 view model。

本方案不改变业务规则，不裁决业务结论，只定义审查结果如何表达。

## 二、设计原则

1. 先给判断，再给依据：用户先看到“可用/需处理/不可用”，再决定是否展开证据和诊断。
2. 先按动作分组，再按来源筛选：首页不以 agent、输出类型、检查项为主轴，而以“下一步怎么处理”为主轴。
3. 证据轻展示、强追溯：首页只显示证据数量、证据健康和最关键引用，详情页再展开完整引用链。
4. 技术信息保留但降噪：内部字段不消失，但进入“技术诊断”折叠区。
5. 文案面向决策者：避免把内部模块名、检查项 ID、队列键名直接作为界面语言。
6. 实时更新不打断判断：快照刷新只更新状态和时间，不让用户正在看的详情突然跳走。

## 三、首页应该只展示哪些信息

首页只保留 6 类信息。

### 1. 顶部可信状态

回答“当前系统是否可信”。

字段：

- `headlineStatusLabel`：例如“当前可进入人工复核”“需要先补证据”“存在不可用输出”
- `headlineStatusTone`：`ready / needs_attention / blocked`
- `headlineReason`：一句话解释，例如“4 条输出全部通过审查，可进入 Pidan 人工复核。”
- `lastUpdatedText`：最近更新时间
- `sampleSourceLabel`：样本来源，例如“自动样本池”“默认样本池”“手动提交样本”

### 2. 下一步动作条

回答“下一步做什么、谁处理”。

固定展示四个动作分组：

- 可复核
- 补证据
- 澄清边界
- 退回修正

每组只展示数量、责任方、最高优先级和入口按钮。

### 3. 风险焦点

回答“哪里有风险”。

只展示最多 3 条最高优先级风险，每条包含：

- 风险对象标题
- 风险类型：证据不足 / 边界不清 / 必须修正
- 人话原因
- 下一步动作

没有风险时，展示一句“当前没有阻断项，建议进入人工复核。”

### 4. 输出列表

回答“哪些输出可以继续看”。

列表默认按动作分组排序：

1. 退回修正
2. 澄清边界
3. 补证据
4. 可复核

每条只展示：

- 标题
- 来源角色
- 输出类型的人话标签
- 审查分组
- 一句判断原因
- 证据摘要
- 下一步动作

### 5. 证据健康摘要

回答“证据在哪里，但不把证据铺满首页”。

只展示：

- 有证据的输出数
- 缺关键证据的输出数
- 证据层级是否满足当前输出类型
- “查看证据索引”入口

首页不展示证据正文，不展示原始文档全文。

### 6. 技术状态入口

回答“开发者怎么查问题”。

首页底部保留一个默认折叠入口：

- 快照版本
- 事件流/轮询状态
- schema 版本
- 内部边界检查摘要
- 原始字段查看入口

## 四、用户第一眼应该看到什么判断

首页第一屏只允许一个主判断。

### 状态 A：可进入人工复核

显示：

> 当前可进入人工复核  
> 所有输出都有可追溯证据，且没有发现阻断项。

主按钮：

- 查看可复核输出

次按钮：

- 查看证据摘要

### 状态 B：需要先处理风险

显示：

> 需要先处理风险  
> 有输出缺少关键证据或边界说明，处理后再复核。

主按钮：

- 处理风险项

次按钮：

- 查看可复核输出

### 状态 C：存在不可用输出

显示：

> 存在不可用输出  
> 有输出必须退回修正，当前不能进入正式分发。

主按钮：

- 查看退回项

次按钮：

- 查看技术诊断

这三个状态由 Kepler 的 `aggregateDecision` 和四类动作分组共同计算，但前端不直接展示 `open_human_review`、`request_clarification_before_dispatch`、`return_failed_samples` 这类内部值。

## 五、审查结果如何分成四类

四类分组是工作台的核心语言。

| 分组 | 用户含义 | 来源规则 | 首页文案 | 默认责任方 |
| --- | --- | --- | --- | --- |
| 可复核 | 可以继续看，进入 Pidan 人工复核 | `auditStatus=pass` 且无阻断检查 | “证据和边界满足要求，可以复核。” | `Pidan` |
| 补证据 | 当前判断可能对，但证据不足或层级不够 | `requiresEvidencePatch=true` 或证据检查 warn/fail | “需要补关键证据，再重新审查。” | 输出作者或材料负责人 |
| 澄清边界 | 输出可能越过当前治理范围，需说明适用边界 | `requiresBoundaryClarification=true` 或边界检查 warn/fail | “需要说明这条结论适用于哪里，不适用于哪里。” | 输出作者和治理负责人 |
| 退回修正 | 不能作为可信输出继续使用 | `auditStatus=fail` 或存在阻断分发项 | “这条输出不能继续使用，必须修正后重审。” | 输出作者 |

如果一条输出同时命中“补证据”和“澄清边界”，首页归入更高风险的一类，详情页显示两个待处理项。优先级建议：

1. 退回修正
2. 澄清边界
3. 补证据
4. 可复核

## 六、单条详情页如何解释“为什么这样判断”

详情页不是原始 JSON 查看器，而是一个判断说明页。

### 详情页信息层级

1. 结论区
   - 审查分组
   - 一句判断原因
   - 下一步动作
   - 责任方

2. 输出摘要区
   - 输出标题
   - 来源角色
   - 输出类型的人话标签
   - 原始输出摘要，限制 280 字以内

3. 为什么这样判断
   - 通过项：显示“满足了哪些必要条件”
   - 风险项：显示“哪里不够、为什么影响可信度”
   - 每条原因必须是一句人话，不只显示检查项 ID

4. 证据追溯区
   - 默认显示关键证据 1 到 3 条
   - 展开后显示完整证据列表
   - 支持跳到来源文件或证据索引

5. 待处理清单
   - 只展示当前状态需要做的动作
   - 每个动作有完成条件
   - 示例：“补充一条现役裁决或复验证据，并重新运行治理审查。”

6. 技术诊断
   - 默认折叠
   - 展示内部字段、检查项、schema、sourcePath、revision 等

### 判断原因文案模板

可复核：

> 这条输出引用了当前要求的关键证据，且没有发现边界问题，可以进入人工复核。

补证据：

> 这条输出的结论方向可以继续评估，但缺少关键证据或证据层级不够，需要补齐后重审。

澄清边界：

> 这条输出没有说清适用范围，可能被误用于不该使用的场景，需要先澄清边界。

退回修正：

> 这条输出缺少必要依据或存在阻断问题，当前不能作为可信结论使用。

## 七、证据引用如何展示才不压迫用户

证据展示采用“三层渐进”。

### 首页：证据健康

只展示摘要，不展示引用明细：

- “4/4 条输出有证据”
- “0 条缺关键证据”
- “8 条证据引用”

### 列表行：证据提示

每条输出最多展示：

- 证据数量
- 关键证据是否满足
- 一个最关键证据标题

示例：

> 2 条证据，关键证据已满足：TADOS 核心架构图谱与数据流基线

### 详情页：证据卡片

默认显示关键证据卡片，不展开全文：

- 证据标题
- 来源类型
- 权威等级
- 路径
- 支撑了哪一句判断

完整证据列表放在“查看全部证据”里。原始正文只通过链接或抽屉查看，避免把详情页变成文档仓库。

## 八、技术诊断信息如何保留但默认折叠

技术诊断区保留给 Kepler、开发者和排障场景，默认折叠。

建议分为 4 组：

1. 快照与刷新
   - `schemaVersion`
   - `generatedAt`
   - `revision`
   - `refreshPolicy`
   - `sampleSource`

2. 原始审查字段
   - `auditStatus`
   - `conclusionLevel`
   - `checkSummary`
   - `failedChecks`
   - `warnedChecks`

3. 内部动作字段
   - `actionId`
   - `decisionGate`
   - `allowedNextStates`
   - `blockedNextStates`
   - `readyForHumanReview`
   - `readyForTaskDispatch`

4. 来源和边界
   - `sourcePath`
   - `sourceRefs`
   - `boundary`
   - `outputType`
   - `role`

折叠入口文案：

> 技术诊断  
> 给开发者查看原始检查项、快照版本和来源路径。

展开后才显示字段名。普通用户路径上不出现 `checkId`、`decisionGate`、`knowledgeTier` 这类内部名称。

## 九、Kepler 需要提供的前端 view model

建议新增 `governanceWorkbenchViewModelV1`，由 Kepler 在现有 action contract 与 live snapshot 之上生成。前端只消费 view model，不再自行翻译内部枚举。

### 顶层结构

```json
{
  "schemaVersion": "tad_os_governance_workbench_view_model_v1",
  "generatedBy": "Kepler",
  "generatedAt": "2026-04-26T00:00:00.000Z",
  "revision": "stable revision",
  "refresh": {},
  "headline": {},
  "actionGroups": [],
  "riskFocus": [],
  "outputs": [],
  "evidenceSummary": {},
  "evidenceIndex": [],
  "technicalDiagnostics": {}
}
```

### `headline`

```json
{
  "status": "ready|needs_attention|blocked",
  "label": "当前可进入人工复核",
  "reason": "所有输出都有可追溯证据，且没有发现阻断项。",
  "primaryAction": {
    "label": "查看可复核输出",
    "targetGroup": "reviewable"
  },
  "secondaryAction": {
    "label": "查看证据摘要",
    "targetPanel": "evidence"
  }
}
```

### `actionGroups`

```json
[
  {
    "group": "reviewable",
    "label": "可复核",
    "tone": "ready",
    "count": 4,
    "ownerLabel": "Pidan",
    "summary": "这些输出可以进入人工复核。",
    "sampleIds": []
  }
]
```

固定 group 值：

- `reviewable`
- `needs_evidence`
- `needs_boundary`
- `return_for_correction`

### `outputs`

```json
[
  {
    "sampleId": "adrian_runtime_shadow_stage_report",
    "title": "Adrian 运行期后端 shadow 阶段汇报",
    "sourceLabel": "Adrian",
    "sourceKindLabel": "架构汇报",
    "outputTypeLabel": "架构判断",
    "reviewGroup": "reviewable",
    "statusLabel": "可复核",
    "statusTone": "ready",
    "reason": "这条输出引用了当前要求的关键证据，且没有发现边界问题，可以进入人工复核。",
    "nextAction": {
      "label": "进入人工复核",
      "ownerLabel": "Pidan",
      "completionCriteria": "确认输出类型、证据引用、适用边界和下一步动作。"
    },
    "evidenceDigest": {
      "count": 2,
      "healthLabel": "关键证据已满足",
      "primaryEvidenceTitle": "TADOS 核心架构图谱与数据流基线"
    },
    "detailHref": "#/outputs/adrian_runtime_shadow_stage_report",
    "technicalRef": {
      "auditStatus": "pass",
      "actionId": "enter_human_review",
      "sourcePath": "docs/project-documents/..."
    }
  }
]
```

### `riskFocus`

```json
[
  {
    "sampleId": "sample_id",
    "severity": "high|medium",
    "label": "缺少关键证据",
    "reason": "这条输出缺少能支撑结论的关键证据。",
    "nextActionLabel": "补证据后重审",
    "ownerLabel": "输出作者"
  }
]
```

只返回最高优先级 3 条。完整风险在列表和详情页查看。

### `evidenceSummary`

```json
{
  "totalRefs": 8,
  "outputsWithEvidence": 4,
  "outputsMissingKeyEvidence": 0,
  "healthLabel": "证据链完整",
  "summaryText": "4 条输出均有结构化证据引用。"
}
```

### `evidenceIndex`

```json
[
  {
    "evidenceId": "foundation_architecture_dataflow",
    "title": "TADOS 核心架构图谱与数据流基线",
    "sourceLabel": "项目文档",
    "authorityLabel": "高",
    "path": "docs/project-documents/...",
    "usedBySampleIds": [],
    "supports": "架构判断"
  }
]
```

### `technicalDiagnostics`

```json
{
  "collapsedByDefault": true,
  "snapshot": {
    "schemaVersion": "tad_os_governance_live_review_workbench_snapshot_v1",
    "revision": "stable revision",
    "sampleSource": "agent_bus"
  },
  "rawFieldHints": {
    "internalFieldsHiddenFromHome": [
      "decisionGate",
      "allowedNextStates",
      "blockedNextStates",
      "checkId",
      "knowledgeTier"
    ]
  }
}
```

## 十、哪些当前字段应该从首页移走

从首页移走，但保留到详情页或技术诊断区：

| 当前字段 | 首页处理 | 去向 |
| --- | --- | --- |
| `schemaVersion` | 不展示 | 技术诊断 |
| `generatedBy` | 不展示 | 技术诊断 |
| `revision` | 只显示短版本或“已更新” | 技术诊断 |
| `refreshPolicy` | 不展示 | 技术诊断 |
| `boundary` | 不展示内部结构 | 技术诊断，详情页可显示人话边界说明 |
| `aggregateDecision.decision` | 翻译成人话状态 | 顶部可信状态 |
| `recommendedNextActions.actionId` | 翻译成人话动作 | 下一步动作条 |
| `actionQueues` 的内部键名 | 不展示键名 | 翻译成四类动作分组 |
| `role` | 可展示，但改成来源标签 | 输出列表 |
| `sourceKind` | 翻译成人话 | 输出列表或详情 |
| `outputType` | 翻译成人话 | 输出列表或详情 |
| `auditStatus` | 不直接展示英文值 | 翻译成四类分组 |
| `conclusionLevel` | 首页不展示 | 详情页或技术诊断 |
| `decisionGate` | 不展示 | 技术诊断 |
| `allowedNextStates` | 不展示 | 技术诊断 |
| `blockedNextStates` | 不展示 | 技术诊断 |
| `readyForTaskDispatch` | 首页不直接展示 | 由状态和动作表达 |
| `blockingCheckCount` | 首页不展示数字 | 风险焦点或详情原因 |
| `failedChecks` / `warnedChecks` | 首页不展示原始列表 | 详情页“为什么这样判断” |
| `checkId` | 不展示 | 技术诊断 |
| `evidenceTiers` / `knowledgeTier` | 首页不展示内部层级名 | 证据健康摘要，技术诊断保留 |
| `sourcePath` | 首页不展示路径 | 详情页证据区，技术诊断 |

首页保留的字段应该是翻译后的展示字段，而不是原始合同字段。

## 十一、页面结构建议

### 首页桌面布局

```text
可信状态
下一步动作条

左侧：风险焦点 / 输出列表
右侧：证据健康 / 可复核队列 / 最近更新

底部：技术诊断折叠区
```

### 首页移动布局

移动端按任务优先级垂直排列：

1. 可信状态
2. 下一步动作条
3. 风险焦点
4. 输出列表
5. 证据健康
6. 技术诊断

移动端不隐藏核心功能，只减少同时可见的信息量。

## 十二、交互与视觉表达建议

### 色彩

只使用语义色：

- 可复核：沉稳绿色
- 补证据：琥珀色
- 澄清边界：蓝色
- 退回修正：红色
- 普通信息：带轻微色相的中性色

颜色不能作为唯一提示，必须配合文字标签。

### 动效

只用于帮助理解状态变化：

- 新快照到达时，更新时间轻微高亮。
- 行状态变化时，用 150 到 250ms 的透明度和位移过渡。
- 展开证据和技术诊断时使用平滑展开。
- 尊重 `prefers-reduced-motion`。

不做装饰性动效，不影响审查节奏。

### 文案

界面统一使用以下词表：

- “可复核”而不是 `pass`
- “补证据”而不是 `evidence_patch`
- “澄清边界”而不是 `boundary_clarification`
- “退回修正”而不是 `fail`
- “证据引用”而不是 `evidenceRefs`
- “技术诊断”而不是 “debug”

## 十三、Kepler 与 Rowen 的分工

Kepler 负责：

- 继续保留现有 action contract 和 live snapshot。
- 新增 view model 翻译层。
- 为每条输出提供 `reason`、`reviewGroup`、`nextAction`、`evidenceDigest`。
- 提供证据索引，不返回证据正文全文。
- 保留技术诊断字段。

Rowen 负责：

- 按 view model 设计首页、详情页、证据区和技术诊断区。
- 不在前端重新判断业务规则。
- 不把内部枚举直接显示给 Pidan。
- 保证桌面和移动端都能完成关键判断。

## 十四、验收映射

| 验收标准 | 方案对应 |
| --- | --- |
| 不理解内部术语也能看懂状态 | 顶部可信状态、四类动作分组、人话原因 |
| 首页 10 秒内回答可信度、风险、下一步 | 第一屏主判断、下一步动作条、风险焦点 |
| 每条输出都有一句判断原因 | `outputs[].reason` |
| 证据可追溯但不淹没首页 | 证据健康摘要、列表证据提示、详情证据卡片 |
| 技术字段保留但不干扰普通用户 | 技术诊断默认折叠 |
| 可指导 Kepler 做展示合同 | `governanceWorkbenchViewModelV1` 字段定义 |

## 十五、v1 实施顺序

1. Kepler 新增 view model 构建函数，先基于现有 live snapshot 翻译字段。
2. Rowen 用 view model 重构首页展示，不改变 API 的底层审查规则。
3. 增加单条详情页结构，先支持从列表进入详情。
4. 增加证据索引区和技术诊断折叠区。
5. 用默认样本池和 agent bus 样本各跑一轮，确认四类动作都能被页面表达。

一句话结论：

治理工作台 v1 不应该再问用户“你看懂这些字段了吗”，而应该直接告诉用户“这批输出现在能不能用、为什么、下一步谁处理、证据在哪里”。
