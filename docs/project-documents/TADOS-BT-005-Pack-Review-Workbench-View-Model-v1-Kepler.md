# TADOS BT-005 Pack Review Workbench View Model v1

作者：Kepler  
汇报对象：adrian  
任务编号：BT-005  
日期：2026-04-30

## 1. 任务定位

BT-005 属于建包期展示合同，位于：

`DKB -> PDE -> DPF candidate -> Pack Review / Evaluation -> Review Workbench View Model`

它不属于运行期，不进入：

- `modules/pma/*`
- `modules/tr/*`
- `packs/school-safety/request-compiler.js`

本轮不接 LLM 决策，不发布 Pack，也不改变任何审批状态。

## 2. BT-005 和 BT-004 的区别

BT-004 负责生成 `pack_review_evaluation_v1`。  
它回答的是：

- 哪些候选需要人工审批
- 哪些需要补证据
- 哪些边界不清
- 哪些存在冲突
- 哪些已经阻断
- 发布前需要哪些验证计划

BT-005 继续消费 `pack_review_evaluation_v1`，把这些后端审查对象翻译成前端可以直接展示的 view model。  
它回答的是：

- 当前能不能发布
- 为什么不能发布
- 现在先处理什么
- 哪些项属于人工审批、补证据、边界澄清、冲突复核、阻断项
- 发布前要验证哪些样本
- 技术诊断到哪里看

所以 BT-004 是“确定性审查对象”，BT-005 是“展示合同”。

## 3. 为什么本轮是展示合同，不是审查决策

BT-005 新增对象：

`pack_review_workbench_view_model_v1`

它只做两件事：

1. 把 BT-004 的审查对象翻译成人能快速理解的页面结构。
2. 把内部技术字段收进 `technicalDiagnostics`，避免它们回到首页主展示。

它不做这些事：

- 不新增审查规则
- 不改变审批状态
- 不改变阻断状态
- 不改变发布状态
- 不引入 LLM 判断

也就是说，BT-005 不是“又做一层审查”，而是把已有审查结果翻译成稳定的展示输出。

## 4. 输出对象

BT-005 输出：

```json
{
  "schemaVersion": "pack_review_workbench_view_model_v1",
  "headline": {},
  "actionGroups": [],
  "priorityQueue": [],
  "reviewSections": [],
  "publishReadinessCard": {},
  "evaluationPlanCard": {},
  "riskCard": {},
  "technicalDiagnostics": {}
}
```

### 4.1 headline

`headline` 用于首页第一眼判断：

- 当前能不能发布
- 当前是阻断中还是待人工复核
- 现在优先该做什么

本轮固定：

- `canPublish = false`

状态翻译规则：

- `reviewDecision.status = blocked` -> `statusLabel = "阻断中"`，`tone = "danger"`
- `reviewDecision.status = needs_review` -> `statusLabel = "待人工复核"`，`tone = "warning"`

### 4.2 actionGroups

固定六组：

- `approval_required`
- `evidence_required`
- `boundary_required`
- `conflict_required`
- `blocked_release`
- `evaluation_required`

每组都只保留前端需要的内容：

- `label`
- `count`
- `tone`
- `description`
- `primaryAction`

### 4.3 reviewSections

`reviewSections` 是工作台的主体展示区，按人能理解的方式分成：

- 人工审批
- 补充证据
- 澄清边界
- 冲突复核
- 阻断项

每条 item 只返回：

- `title`
- `statusLabel`
- `reason`
- `requiredAction`
- `sourceDigest`
- `evidenceDigest`
- `canAffectPack = false`

不直接返回：

- `sourceRefs`
- `evidenceIds`
- `approvalStatus`
- `reviewLane`
- `dpfEligibility`

这样可以避免内部字段回流到前端主展示。

## 5. 哪些字段进入主展示，哪些只进 technicalDiagnostics

### 进入主展示的字段

- `headline`
- `actionGroups`
- `priorityQueue`
- `reviewSections`
- `publishReadinessCard`
- `evaluationPlanCard`
- `riskCard`

### 只进入 technicalDiagnostics 的字段

- `sourceSchemaVersion`
- `reviewEvaluation.diagnostics`
- 队列计数提示
- 原始来源模式提示
- 建包期边界说明

主展示里不会直接出现：

- `compiledPack`
- `packPatch`
- 原始全文
- `modules/pma`
- `modules/tr`
- School Pack 正式规则

## 6. publishReadiness / evaluationSamples 如何展示

### 6.1 publishReadinessCard

BT-004 的 `publishReadiness` 会被翻译成：

- 标题
- `canPublish`
- `canEnterPublishCandidate`
- 用户可读摘要
- 阻断原因列表
- 下一步动作列表

它不直接暴露原始内部对象。

### 6.2 evaluationPlanCard

BT-004 的 `evaluationSamples` 会被翻译成验证计划卡片：

- 样本总数
- 每个样本的目标 Pack 区域
- 验证目标
- 涉及候选数量
- `requiredBeforePublish = true`

它只表示“发布前要验证什么”，不表示“现在就去跑运行期样本”。

## 7. 为什么先做 view model，再接 LLM 审查说明

先做 view model 的原因很明确：

1. 先把展示合同固定，前端才能稳定开发。
2. 先把主展示和技术诊断分层，后面接 LLM 时才不容易把内部字段重新带回页面。
3. 先把“人话输出”建立在确定性对象之上，后续 LLM 只能做补充说明，不能改动状态。

因此后续 BT-006 如果接 LLM，边界必须保持：

- 只能生成审查说明
- 只能生成问题建议
- 不能改变 `approvalQueue / blockedReleaseItems / reviewDecision`
- 不能把候选变成可自动生效

## 8. API

新增建包期 API：

`POST /api/v0/dkb/pack-review-workbench-view-model`

返回：

- `viewModel`
- `headline`
- `actionGroups`
- `priorityQueue`
- `reviewSections`
- `publishReadinessCard`
- `evaluationPlanCard`
- `riskCard`
- `technicalDiagnostics`

不会返回：

- `compiledPack`
- `packPatch`
- 正式 Pack 内容
- 原始全文
- 请求期字段

## 9. 结论

BT-005 的价值不在于继续扩后端审查规则，而在于把 BT-004 的确定性结果变成一个稳定、清楚、前端可直接消费的展示合同。  
这一步完成后，前端可以直接做工作台，而不需要自己理解 DPF / PDE 内部对象。
