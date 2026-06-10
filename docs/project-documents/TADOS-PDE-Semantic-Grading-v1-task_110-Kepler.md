# TADOS PDE Semantic Grading v1

任务编号：`task_110 / Kepler`

## 1. 任务定位

这是建包期能力，位于：

```text
DKB -> PDE
```

不是：

```text
DPF 正式编译
Pack 发布
PMA
TR
checker
repair
finisher
```

本轮目标不是自动建 Pack，而是把 `task_109` 的候选池分级成 PDE 可审查对象。

## 2. task_109 与 task_110 的区别

`task_109` 完成的是：

```text
原始文档 -> source document -> chunk -> evidence ref -> candidate pool
```

它回答的是：

- 文档里有哪些候选事实
- 文档里有哪些候选规则
- 文档里有哪些候选动作点
- 文档里有哪些候选约束

`task_110` 继续回答的是：

- 哪些只是来源事实
- 哪些可能成为业务规则候选
- 哪些更像动作义务候选
- 哪些只能作为弱提示
- 哪些证据不足
- 哪些适用范围不清
- 哪些有冲突风险
- 哪些可以继续交给后续 DPF 候选编译

所以：

- `DKB candidate pool` 是候选资产整理层
- `PDE semantic grading` 是候选语义审查层

## 3. PDE 分级与 DPF 编译的区别

PDE 分级负责：

- 语义分类
- 规则强度判断
- 证据状态判断
- 适用范围判断
- 冲突标注
- 人工复核队列

DPF 编译负责：

- 消费已经经过 PDE / 人工确认的候选
- 形成后续 patch candidate 或其他编译产物

因此本轮明确不做：

- 不生成 `compiledPack`
- 不生成正式 `packPatch`
- 不让任何候选 `canAffectPack=true`

## 4. 新增对象

新增对象：

```json
{
  "schemaVersion": "pde_semantic_grading_v1"
}
```

核心结构：

```js
{
  schemaVersion,
  sourceCandidatePoolRef,
  gradingSummary,
  gradedCandidates,
  semanticGroups,
  conflictFindings,
  evidenceGaps,
  boundaryQuestions,
  humanReviewQueue,
  dpfReadiness,
  safetyBoundary,
  diagnostics
}
```

## 5. 当前分级结果有哪些

### 5.1 `pdeClass`

当前支持：

- `source_fact`
- `business_rule_candidate`
- `action_obligation_candidate`
- `constraint_candidate`
- `prompt_hint_candidate`
- `validation_candidate`
- `non_pack_material`
- `reject_for_pack`

### 5.2 `reviewLane`

当前支持：

- `ready_for_pde_review`
- `needs_evidence`
- `needs_boundary`
- `conflict_review`
- `reject_from_pack`

### 5.3 `dpfEligibility`

当前支持：

- `not_eligible`
- `eligible_after_pde_review`
- `eligible_after_human_approval`
- `rejected`

## 6. C 级材料为什么不能直接变强规则

这是这轮最重要的审查原则之一。

原因：

1. `C / D` 级来源通常只代表普通材料、单点说明或未经充分裁决的外部资料。
2. 它们可以提供候选方向，但不能直接承担高强度规则责任。
3. 如果让 `C / D` 级材料直接变成强规则，就会把“原始材料意见”误当成“正式 Pack 决策”。

因此本轮策略是：

- `C / D` 级来源最高只能到 `conditional_rule_candidate`
- `dpfEligibility` 只能是 `eligible_after_human_approval` 或 `not_eligible`
- `requiresHumanReview` 必须为 `true`
- `canAffectPack` 必须保持 `false`

## 7. required point 类候选为什么不能直接成为 blocking

动作点、required point、清单项这类表达很容易看起来“像必须项”，但它们和正式 blocking rule 不是一回事。

原因：

1. 它们通常描述的是流程动作，不一定是正式规则。
2. 它们经常依赖上下文，离开具体场景就会过度约束。
3. 它们常常需要和验收逻辑、适用范围、证据层级一起判断。

因此本轮统一处理为：

- `pdeClass=action_obligation_candidate`
- `ruleStrength` 不超过 `conditional_rule_candidate`
- 必须进入 `humanReviewQueue`

## 8. 冲突标注为什么不是冲突裁决

当前层是 PDE 分级层，不是最终决策层。

所以本轮只允许：

- `possible_duplicate`
- `possible_conflict`
- `contradiction_candidate`

不允许：

- 直接宣布哪条候选胜出
- 直接删除另一条候选
- 直接形成上线规则

这样做的原因是要把“发现冲突”和“裁决冲突”分开，避免 PDE 分级层越权。

## 9. 直接写 Pack / 主链的表达如何处理

如果候选出现类似表达：

- 直接写入 Pack
- 直接进入主链
- 直接变成线上规则

则必须标记为：

```text
pdeClass = reject_for_pack
reviewLane = reject_from_pack
dpfEligibility = rejected
```

这是为了避免把建包期候选绕过 PDE / 人工复核，直接推向运行期。

## 10. API

新增建包期 API：

```text
POST /api/v0/dkb/pde-semantic-grading
```

支持两种输入：

### 10.1 直接输入 candidate pool

```json
{
  "candidatePool": {
    "schemaVersion": "dkb_source_candidate_pool_v1"
  }
}
```

### 10.2 输入 sourceRoot，由系统先生成候选池再分级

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

- `semanticGrading`
- `gradingSummary`
- `humanReviewQueue`
- `conflictFindings`
- `evidenceGaps`
- `boundaryQuestions`
- `dpfReadiness`
- `diagnostics`

不返回：

- 原始全文
- `compiledPack`
- `packPatch`
- 运行期字段

## 11. task_111 建议消费哪些字段

后续 `task_111` 若要做 DPF patch candidate，建议优先消费：

- `candidateId`
- `candidateType`
- `pdeClass`
- `ruleStrength`
- `evidenceStatus`
- `scopeStatus`
- `conflictStatus`
- `reviewLane`
- `dpfEligibility`
- `recommendedDecision`
- `reasons`
- `evidenceIds`
- `sourceRefs`
- `sourceCandidatePoolRef`

这些字段已经足够支撑：

- DPF 候选准入
- 人工复核前置条件
- 证据追溯
- 冲突升级处理

## 12. 结论

`task_110` 的价值不是“替用户自动建 Pack”，而是把用户文档进入 DKB 后形成的候选池，继续分级成 PDE 可以审查、可以解释、可以追溯的语义对象。

当前边界仍然清楚：

- 不进入 PMA
- 不进入 TR
- 不生成正式 Pack patch
- 所有候选仍然不能直接影响 Pack
