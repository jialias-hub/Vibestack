# TADOS DKB Source Candidate Pool v1

任务编号：`task_109 / Kepler`

## 1. 任务定位

这是建包期后端能力，不是运行期能力。

当前链路定位：

```text
DKB source intake
-> source registry
-> knowledge chunk
-> candidate pool
-> PDE preview
-> DPF 后续消费
```

明确不进入：

```text
PMA
TR
checker
repair
finisher
runtime provider
正式 Pack patch
```

## 2. 为什么用户文档不能直接变 Pack 规则

用户文档进入 DKB 时，本质上还是原始材料，不是经过裁决的正式规则。

直接把文档内容写成 Pack 规则会带来三个问题：

1. 来源等级不一致：同一批材料里可能混有高权威、普通说明、草稿和临时笔记。
2. 证据充分性不足：文档里经常同时包含事实、建议、动作、限制和个人表达，不能默认都能生效。
3. 冲突未裁决：不同文档、不同版本、不同 chunk 之间可能出现相互矛盾的说法。

因此，DKB 本轮只做“候选资产池”，不做“正式规则”。

## 3. 新增对象

新增建包期对象：

```json
{
  "schemaVersion": "dkb_source_candidate_pool_v1"
}
```

核心结构：

```js
{
  schemaVersion,
  generatedBy,
  generatedAt,
  sourceSummary,
  sourceDocuments,
  chunks,
  candidateFacts,
  candidateRules,
  candidateActionPoints,
  candidateConstraints,
  candidateEvidenceRefs,
  reviewRequiredItems,
  conflictHints,
  pdeInputPreview,
  safetyBoundary,
  diagnostics
}
```

## 4. 当前支持的 source type

本轮已支持：

- `markdown`
- `docx`

接入方式复用现有 DKB connector / intake：

- `obsidian-markdown-connector`
- `docx-connector`
- `source-registry`
- `knowledge-chunker`

## 5. 候选池如何保留追溯关系

每条候选至少保留：

- `candidateId`
- `candidateType`
- `sourceId`
- `chunkId`
- `sourceRefs`
- `authorityLevel`
- `evidenceIds`
- `status`
- `recommendedDestination`

其中：

- `sourceDocuments` 保留标准化文档元信息
- `chunks` 保留 chunk 摘要与 `sourceRef`
- `candidateEvidenceRefs` 保留证据索引与摘要
- `sourceRegistryRef` 继续连接到既有来源登记与版本链

这保证 PDE / DPF 后续消费时，仍然能回到：

```text
候选 -> evidence -> chunk -> source document -> source registry
```

## 6. 识别出的候选类型

本轮最小识别范围：

1. `candidateFacts`
2. `candidateRules`
3. `candidateActionPoints`
4. `candidateConstraints`

注意：

- 这只是建包期候选识别，不等于最终规则定稿。
- `conflictHints` 只提示疑似冲突，不做最终裁决。

## 7. authority level 如何影响候选状态

当前采用保守策略：

- `A` 级来源：
  - `fact` 优先记为 `source_observed`
  - 其他类型优先记为 `candidate_only`
- `B` 级来源：
  - `fact` 优先记为 `candidate_only`
  - 规则、动作点、约束优先记为 `review_required`
- `C` 级来源：
  - 默认更保守，通常记为 `review_required`

此外：

- 证据过短或表达不完整：`insufficient_evidence`
- 与其他候选有潜在冲突：`conflict_possible`
- 明显试图绕过建包期边界：`rejected_for_pack`

## 8. 为什么 `canAffectPack` 默认是 `false`

这是本轮最关键的安全边界。

原因很简单：

1. 当前对象只表达候选，不表达上线规则。
2. PDE 还没有完成正式分级与裁决。
3. DPF 也还没有拿到“已确认”的规则输入。

因此本轮所有候选统一要求：

```js
{
  canAffectPack: false,
  requiresHumanReview: true
}
```

对应的 `safetyBoundary` 也明确声明：

- 不能直接生成正式 Pack patch
- 不能直接把候选写进 Pack
- 不能进入请求期主链

## 9. candidate pool 与 PDE 的边界

`candidate pool` 输出给 PDE 的是：

- 候选摘要
- 候选状态
- 推荐去向
- 来源追溯
- 复核队列

PDE 可以做：

- 候选分级
- 证据强弱判断
- 冲突裁决
- 适用范围判断

PDE 不可以做：

- 把当前候选池直接当成正式 Pack 规则
- 跳过人工复核

## 10. candidate pool 与 DPF 的边界

DPF 当前不直接消费整池原料，而是后续消费经过 PDE / 人工确认后的正式候选。

因此：

- 当前对象不是 DPF 的正式编译输入
- 当前对象不产生 `packPatch`
- 当前对象不产生 `compiledPack`

它更像是 DPF 前的一层可审查原料池。

## 11. task_110 PDE 分级建议消费字段

后续 `task_110` 若进入 PDE 分级，建议优先消费这些字段：

- `candidateId`
- `candidateType`
- `statement`
- `trustLevel`
- `status`
- `recommendedDestination`
- `authorityLevel`
- `sourceId`
- `chunkId`
- `evidenceIds`
- `sourceRefs`
- `reviewReason`
- `conflictHints`
- `pdeInputPreview.reviewQueue`

原因是这些字段已经足够支持：

- 候选分级
- 证据回溯
- 冲突二次裁决
- 人工复核编排

## 12. API

新增建包期 API：

```text
POST /api/v0/dkb/source-candidate-pool
```

返回轻量结果：

- `candidatePool`
- `sourceSummary`
- `candidateSummary`
- `reviewRequiredCount`
- `pdeInputPreview`
- `diagnostics`

不返回：

- 原始 docx 全文
- 大段 markdown 正文
- 正式 Pack patch
- 运行期字段

## 13. 结论

`task_109` 完成的是：

```text
原始文档 -> 来源登记 -> 文档分段 -> 候选事实 / 规则 / 动作点 / 约束 -> 待复核候选池
```

它证明了：

- 用户文档可以正式进入 DKB
- 候选资产可以保持追溯
- PDE 已经有可消费的预览输入
- 当前边界仍然守在建包期，没有进入请求期主链
