# TADOS DPF Pack Patch Candidate v1

任务编号：`task_111 / Kepler`

## 1. 任务定位

这是建包期候选编译能力，位于：

```text
DKB -> PDE -> DPF candidate
```

不是：

```text
正式 DPF 编译
正式 Pack patch
compiledPack
Pack 发布
PMA
TR
checker
repair
finisher
```

这轮只生成可审查的 DPF patch candidate，不让任何变更直接生效。

## 2. DPF patch candidate 和正式 Pack patch 的区别

`DPF patch candidate` 的作用是：

- 把 PDE 分级后的候选整理成候选变更对象
- 给出建议影响区域
- 输出风险提示
- 输出审批要求
- 输出后续评估计划

它不做：

- 不修改任何正式 Pack 文件
- 不生成 `compiledPack`
- 不生成正式 `packPatch`
- 不让候选进入运行期

所以：

- `DPF patch candidate` 是评审材料
- `正式 Pack patch` 才是后续经过审批和 Evaluation 后可能形成的正式变更

## 3. 为什么这轮不生成 `compiledPack`

当前链路到 `task_111` 为止，仍然存在以下不确定性：

1. 候选可能证据不足
2. 候选可能边界不清
3. 候选可能存在冲突
4. `C / D` 来源仍需人工审批
5. `action obligation` 还不能直接当成 blocking required point

在这些条件没有处理完之前，生成 `compiledPack` 会把“待审候选”误当成“正式可执行规则”。

因此本轮只输出候选编译对象，不输出正式编译结果。

## 4. 新增对象

新增对象：

```json
{
  "schemaVersion": "dpf_pack_patch_candidate_v1"
}
```

核心结构：

```js
{
  schemaVersion,
  sourceSemanticGradingRef,
  patchCandidateSummary,
  candidateChanges,
  targetPackAreaSuggestions,
  riskAssessment,
  approvalRequirements,
  evaluationPlan,
  blockedItems,
  deferredItems,
  safetyBoundary,
  diagnostics
}
```

## 5. `candidateChanges` 为什么不可执行

本轮所有 `candidateChanges` 都必须保持：

```js
{
  canAffectPack: false,
  isExecutablePatch: false
}
```

原因：

1. 当前对象只代表“建议变更”，不代表“已批准变更”
2. 候选仍然需要人工审批
3. 还需要后续 Evaluation 验证
4. 部分候选还处在边界、证据或冲突待处理状态

所以 `candidateChanges` 的含义是：

- 进入评审列表
- 进入审批流程
- 进入评估计划

而不是：

- 自动改 Pack
- 自动进入运行期

## 6. C / D 来源如何处理

`C / D` 来源的处理继续保持保守：

- 不能自动进入 Pack
- `approvalStatus` 至少是 `requires_human_approval`
- `riskLevel` 至少不低于 `medium`
- `isExecutablePatch=false`
- `canAffectPack=false`

这意味着：

- 它们可以成为候选
- 但不能成为自动可执行变更

## 7. action obligation 为什么不能直接变 required point

`action obligation` 描述的是动作、义务或流程要求，不等于正式 blocking required point。

如果直接把它变成 required point，会带来两个风险：

1. 把流程义务误当成硬性上线规则
2. 把局部操作要求扩散成通用 Pack 约束

因此当前处理是：

- `targetPackArea=actionObligations`
- `approvalStatus=requires_human_approval`
- `isExecutablePatch=false`

也就是：

它只能作为候选义务变更，不能直接变成 blocking required point。

## 8. 冲突项为什么只进入 `deferredItems`

冲突项当前只做延期处理，不做自动裁决。

原因：

1. `task_111` 的职责是候选编译，不是冲突裁决
2. 冲突往往需要更高优先级证据或人工判断
3. 自动裁决会把“候选编译器”误变成“规则决策器”

所以冲突项只能：

- 进入 `deferredItems`
- 或进入带 `requires_conflict_review` 的审批状态

不能：

- 自动保留其中一条
- 自动删除另一条
- 自动生成正式 patch

## 9. blockedItems 与 deferredItems 的区别

### `blockedItems`

用于明确拒绝进入 DPF candidate 的候选，例如：

- `pdeClass=reject_for_pack`
- `reviewLane=reject_from_pack`
- `dpfEligibility=rejected`

这类候选不能进入可用变更列表。

### `deferredItems`

用于暂缓处理的候选，例如：

- `needs_evidence`
- `needs_boundary`
- `conflict_review`
- `not_eligible`

这类候选可以保留记录，但必须等待后续处理完成。

## 10. API

新增建包期 API：

```text
POST /api/v0/dkb/dpf-pack-patch-candidate
```

支持两种输入：

### 10.1 直接输入 semantic grading

```json
{
  "semanticGrading": {
    "schemaVersion": "pde_semantic_grading_v1"
  }
}
```

### 10.2 输入 sourceRoot，内部走完整候选链路

```json
{
  "sourceRoot": "...",
  "sourceOptions": {
    "authorityLevel": "C",
    "projectId": "school_pack_buildtime",
    "intakePurpose": "pack_candidate_discovery"
  }
}
```

返回轻量对象：

- `patchCandidate`
- `patchCandidateSummary`
- `candidateChanges`
- `targetPackAreaSuggestions`
- `riskAssessment`
- `approvalRequirements`
- `evaluationPlan`
- `blockedItems`
- `deferredItems`
- `diagnostics`

不返回：

- `compiledPack`
- `packPatch`
- 正式 Pack 内容
- 原始全文
- 运行期字段

## 11. task_112 Pack Review / Evaluation 建议消费字段

后续 `task_112` 若进入 Pack Review / Evaluation，建议优先消费：

- `candidateChanges`
- `targetPackAreaSuggestions`
- `riskAssessment`
- `approvalRequirements`
- `evaluationPlan`
- `blockedItems`
- `deferredItems`
- `sourceSemanticGradingRef`

这些字段已经足够支持：

- 审批排序
- 风险评估
- 待补证据清单
- 冲突待审清单
- 候选变更范围审查

## 12. 结论

`task_111` 的作用，不是正式编译 Pack，而是把 PDE 分级结果进一步整理成可审查、可审批、可评估的 DPF patch candidate。

当前边界继续成立：

- 不进入 PMA
- 不进入 TR
- 不修改正式 Pack
- 不生成 `compiledPack`
- 不生成正式 `packPatch`
- 所有候选仍然不可执行
