# TADOS Governance Workbench Detail View Model 单条详情展示合同 v1

- 任务编号：`task_013 / Kepler`
- 汇报对象：`pidan`
- 能力定位：治理工作台单条详情页建包期展示合同

## 1. 任务定位

这次实现的是治理工作台单条详情页的展示合同，不是运行期能力。

目标是让详情页也只消费展示层字段，不重新读取内部审查对象。

它只服务：

```text
DKB -> PDE -> DPF -> governance workbench detail
```

它不会：

- 改 `modules/pma/*`
- 改 `modules/tr/*`
- 接 School Pack 业务语义
- 写运行期 prompt
- 改现有审查规则

## 2. 数据来源

`governanceWorkbenchDetailViewModelV1` 只复用现有建包期对象：

- `governanceWorkbenchViewModelV1`
- `governance live review snapshot`
- `review workbench`
- `review action contract`
- `real sample audit`
- `evidence refs`

没有新增新的审查逻辑。

## 3. 为什么详情页不能直接消费 detailedAudits

如果详情页直接读：

- `detailedAudits`
- `rowActionDecisions`
- `failedChecks / warnedChecks`
- `evidenceRefs`
- `sourcePath`

那前端就会重新承接内部字段翻译工作，之前在首页清掉的：

- `checkId`
- `decisionGate`
- `knowledgeTier`
- 原始技术路径

就会重新暴露回页面。

所以这次把详情页也放到展示合同层里处理。

## 4. 输出结构

```json
{
  "schemaVersion": "tad_os_governance_workbench_detail_view_model_v1",
  "generatedBy": "Kepler",
  "generatedAt": "ISO 时间",
  "sampleId": "sample_id",
  "header": {},
  "judgment": {},
  "reasonBlocks": [],
  "evidenceTrail": {},
  "actionChecklist": [],
  "technicalDiagnostics": {}
}
```

## 5. 如何与首页 view model 对齐

`header` 直接沿用首页同一条 `output` 的展示语义：

- `title`
- `sourceLabel`
- `sourceKindLabel`
- `outputTypeLabel`
- `reviewGroup`
- `statusLabel`
- `statusTone`
- `reason`
- `nextAction`

这样首页和详情页不会出现两套口径。

## 6. judgment 如何表达

`judgment` 只保留用户能理解的判断字段：

- `summary`
- `canProceed`
- `blockingLevel`
- `humanReviewReady`
- `taskDispatchReady`

这里不直接暴露：

- `decisionGate`
- `allowedNextStates`
- `blockedNextStates`

## 7. reasonBlocks 如何生成人话解释

`reasonBlocks` 把内部检查项翻译成三类可读原因：

1. 证据满足 / 证据待补
2. 边界满足 / 边界待澄清
3. 仍需处理

每条都输出：

- `label`
- `tone`
- `explanation`
- `sourceCheckLabel`
- `evidenceIds`

`explanation` 是一句人话，不直接返回 `checkId`。

## 8. evidenceTrail 如何分层

详情页证据按三层组织：

- `primaryEvidence`：最多 3 条关键证据
- `supportingEvidence`：辅助证据
- `missingEvidence`：还缺什么

并补充：

- `allEvidenceCount`
- `evidenceHealthLabel`

每条证据卡只保留摘要：

- `evidenceId`
- `title`
- `sourceLabel`
- `authorityLabel`
- `path`
- `supports`
- `whyRelevant`

不返回原始证据正文全文。

## 9. actionChecklist 如何指导下一步

详情页不只解释状态，还必须告诉用户下一步怎么做。

`actionChecklist` 固定输出结构化动作项：

- `label`
- `ownerLabel`
- `completionCriteria`
- `isRequired`

例如：

- 确认当前判断
- 补充现役裁决或复验证据
- 澄清适用边界
- 修正后重新提交审查

## 10. technicalDiagnostics 如何默认折叠

`technicalDiagnostics` 默认折叠：

```json
{
  "collapsedByDefault": true
}
```

但仍保留：

- `schemaVersion`
- `sampleSource`
- `revision`
- `auditStatus`
- `failedChecks`
- `warnedChecks`
- `sourcePath`
- `rawFieldHints`

这保证开发者仍能追查内部依据，但详情页主展示不会重新暴露内部结构。

## 11. API

新增建包期 API：

```text
POST /api/v0/dkb/governance-workbench-detail-view-model
```

请求体示例：

```json
{
  "sampleId": "main_bus_task_088",
  "sampleSource": "agent_bus",
  "embedding": {
    "enabled": false
  }
}
```

如果 `sampleId` 不存在，返回明确错误：

- `error: "governance_workbench_sample_not_found"`

## 12. 验证结论

这次实现证明：

1. 详情页也可以完全走展示合同
2. 首页和详情页可以共用同一套展示语义
3. 详情页不需要重新暴露 `detailedAudits`
4. `PMA / TR` 不需要参与这层展示构建

这次能力的本质，是把单条详情页也从内部审查对象里解耦出来。
