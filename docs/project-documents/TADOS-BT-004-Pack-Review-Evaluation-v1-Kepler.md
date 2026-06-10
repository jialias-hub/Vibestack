# TADOS BT-004 Pack Review / Evaluation v1

作者：Kepler  
汇报对象：adrian  
任务编号：BT-004  
日期：2026-04-30

## 1. 任务定位

BT-004 属于建包期能力，位于：

`DKB -> PDE -> DPF patch candidate -> Pack Review / Evaluation`

它不属于请求期能力，也不进入：

- `modules/pma/*`
- `modules/tr/*`
- `packs/school-safety/request-compiler.js`

本轮只做确定性 Review / Evaluation 框架，不接 LLM 决策。

## 2. BT-004 和 BT-003 的区别

BT-003 负责把 `pde_semantic_grading_v1` 编译成 `dpf_pack_patch_candidate_v1`。  
它回答的是：哪些 PDE 候选可以整理成“待审查的 Pack 变更候选”。

BT-004 继续消费 `dpf_pack_patch_candidate_v1`，把候选变更分成几类人工处理入口。  
它回答的是：

- 哪些候选需要人工审批
- 哪些候选缺证据
- 哪些候选边界不清
- 哪些候选存在冲突
- 哪些候选已经被阻断
- 发布前需要准备哪些验证样本

所以 BT-003 是“候选编译”，BT-004 是“候选审查与验证计划”。

## 3. 为什么本轮不能发布 Pack

本轮新增对象是：

`pack_review_evaluation_v1`

它的职责是把 DPF patch candidate 整理成可人工审批、可复核、可验证的对象，而不是发布对象。

因此本轮保持以下固定边界：

- `reviewDecision.canPublish = false`
- `reviewDecision.canEnterPublishCandidate = false`
- `publishReadiness.canPublish = false`
- `publishReadiness.canEnterPublishCandidate = false`
- 所有候选仍然 `requiresHumanApproval = true`
- 所有候选仍然 `canAffectPack = false`

这保证了 BT-004 只是建包期审查层，不会把候选内容直接变成正式 Pack。

## 4. 为什么本轮不接 LLM 决策

这轮先做确定性框架，原因有三点：

1. 需要先把审批、补证据、边界复核、冲突复核、阻断发布这些基础队列稳定下来。
2. 当前最重要的是边界可靠，而不是更“聪明”的自动判断。
3. 如果过早引入 LLM，容易把审批状态和问题解释混在一起，影响可追溯性。

因此本轮明确：

- `diagnostics.usesLlmDecision = false`
- `safetyBoundary.llmDecisionEnabled = false`

后续 BT-005 如果引入 LLM，也只能用于：

- 审查说明
- 问题建议
- 人工复核辅助提示

不能直接改变审批状态、阻断状态或发布状态。

## 5. 输出对象

BT-004 新增：

```json
{
  "schemaVersion": "pack_review_evaluation_v1",
  "sourcePatchCandidateRef": {},
  "reviewSummary": {},
  "reviewDecision": {},
  "approvalQueue": [],
  "evidenceReviewItems": [],
  "boundaryReviewItems": [],
  "conflictReviewItems": [],
  "blockedReleaseItems": [],
  "evaluationSamples": [],
  "publishReadiness": {},
  "riskAssessment": {},
  "safetyBoundary": {},
  "diagnostics": {}
}
```

### 5.1 reviewDecision

核心输出：

- `status`
- `canPublish`
- `canEnterPublishCandidate`
- `requiresHumanApproval`
- `recommendedNextState`
- `reasons`

判定规则：

- 有 `blockedItems`：`status = "blocked"`
- 有 `deferredItems`：`status = "needs_review"`
- 只有 `candidateChanges`：仍然 `status = "needs_review"`

本轮不产出真正的可发布状态。

### 5.2 审查队列映射

队列映射保持确定性：

- `candidateChanges -> approvalQueue`
- `deferredItems[requires_evidence_review] -> evidenceReviewItems`
- `deferredItems[requires_boundary_review] -> boundaryReviewItems`
- `deferredItems[requires_conflict_review] -> conflictReviewItems`
- `blockedItems -> blockedReleaseItems`

每条队列项都保留：

- `candidateId`
- `changeId` 或 `blockedItemId / deferredItemId`
- `sourceRefs`
- `evidenceIds`
- `reason`
- `requiredAction`
- `canAffectPack = false`

### 5.3 evaluationSamples

`evaluationSamples` 只生成“验证计划”，不执行运行期样本。

每条记录包含：

- `sampleId`
- `targetPackArea`
- `candidateIds`
- `validationGoal`
- `requiredBeforePublish = true`

它的作用是告诉后续评审：如果未来要进入发布候选阶段，至少要准备哪些验证样本。

## 6. 审查对象如何服务 PDE / DPF

BT-004 仍然只服务建包期链路：

- PDE 可以回看哪些候选长期停留在 `needs_evidence`、`needs_boundary`、`conflict_review`
- DPF 可以回看哪些候选虽然形成了 `candidateChanges`，但仍未通过人工审批
- 后续 Pack Review / Evaluation 层可以直接消费 `approvalQueue`、`blockedReleaseItems` 与 `evaluationSamples`

它不会进入请求期主链，也不会成为运行期兜底。

## 7. API

新增建包期 API：

`POST /api/v0/dkb/pack-review-evaluation`

返回轻量结果：

- `reviewEvaluation`
- `reviewSummary`
- `reviewDecision`
- `approvalQueue`
- `evidenceReviewItems`
- `boundaryReviewItems`
- `conflictReviewItems`
- `blockedReleaseItems`
- `evaluationSamples`
- `publishReadiness`
- `diagnostics`

不会返回：

- `compiledPack`
- `packPatch`
- 正式 Pack 内容
- 原始全文
- 请求期字段

## 8. 结论

BT-004 证明了：`dpf_pack_patch_candidate_v1` 已经可以继续被整理成稳定的 Review / Evaluation 对象。  
但它仍然只是一层建包期人工审查框架，不是发布能力，也不是运行期能力。
