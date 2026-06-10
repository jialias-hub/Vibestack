# TADOS Governance Workbench View Model 展示合同 v1

- 任务编号：`task_011 / Kepler`
- 汇报对象：`pidan`
- 能力定位：治理工作台建包期展示合同

## 1. 任务定位

这次实现的是治理 Pack 的建包期展示合同，不是运行期能力。

目标不是改变审查规则，而是把现有治理工作台的内部对象翻译成前端可直接展示、用户可直接决策的 view model。

它只服务：

```text
DKB -> PDE -> DPF -> governance workbench
```

它不会：

- 改 `modules/pma/*`
- 改 `modules/tr/*`
- 接 School 业务语义
- 写运行期 prompt
- 让前端自己判断业务规则

## 2. 输入来源

`governanceWorkbenchViewModelV1` 基于现有建包期对象生成：

- `governance live review snapshot`
- `review action contract`
- `sample audit summary`
- `evidence refs`
- `action queues`

在实现中，Kepler 按以下顺序复用已有链路：

1. `real sample audit`
2. `review workbench`
3. `review action contract`
4. `live review snapshot`
5. `governanceWorkbenchViewModelV1`

## 3. 新增输出合同

```json
{
  "schemaVersion": "tad_os_governance_workbench_view_model_v1",
  "generatedBy": "Kepler",
  "generatedAt": "ISO 时间",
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

## 4. 首页保留什么

首页只保留用户决策字段：

- `headline`
- `actionGroups`
- `riskFocus`
- `outputs`
- `evidenceSummary`
- `evidenceIndex`

这些字段都已经翻译成用户语言，不再要求前端理解内部枚举或内部检查项。

## 5. 从首页移走什么

以下字段不再作为首页主展示字段：

- `decisionGate`
- `allowedNextStates`
- `blockedNextStates`
- `checkId`
- `knowledgeTier`
- `aggregateDecision.decision`
- `actionQueues` 内部键名
- `failedChecks / warnedChecks` 原始结构
- `refreshPolicy` 内部路径
- `sourcePath` 原始技术路径

这些内容仍然保留，但被移入默认折叠的 `technicalDiagnostics`。

## 6. 四类动作分组

view model 固定输出四组：

1. `reviewable`
2. `needs_evidence`
3. `needs_boundary`
4. `return_for_correction`

分组规则：

- `actionId === return_for_correction` -> `return_for_correction`
- 其余样本若需要边界澄清 -> `needs_boundary`
- 其余样本若需要补证据 -> `needs_evidence`
- 其余通过样本 -> `reviewable`

这样前端只消费稳定的分组，不需要再自己判断 `pass / warn / fail`、`requiresEvidencePatch` 或 `requiresBoundaryClarification`。

## 7. 一句话 reason 如何生成

每条 `output` 都带一条人能理解的一句话 `reason`：

- 可复核：说明关键证据齐全且没有边界问题
- 补证据：说明已有部分依据，但缺关键证据
- 澄清边界：说明已有依据，但边界还不清楚
- 退回修正：说明存在阻断项，当前不能进入人工复核

`reason` 不直接暴露 `checkId` 或内部枚举。

## 8. 证据如何轻量展示

### 8.1 evidenceSummary

返回：

- 总证据引用数
- 有证据的输出数
- 缺关键证据的输出数
- 证据健康文案

### 8.2 evidenceIndex

每条证据卡只保留：

- `evidenceId`
- `title`
- `sourceLabel`
- `authorityLabel`
- `path`
- `usedBySampleIds`
- `supports`

不返回原始正文全文。

## 9. 技术诊断如何保留

`technicalDiagnostics` 默认折叠：

```json
{
  "collapsedByDefault": true
}
```

其中保留：

- `schemaVersion`
- `revision`
- `sampleSource`
- `refreshPolicy`
- `auditStatus`
- `checkSummary`
- `failedChecks`
- `warnedChecks`
- `sourcePath`
- `rawFieldHints`

这保证开发者仍能追查原始审查依据，但首页不再直接暴露内部实现细节。

## 10. API

新增建包期 API：

```text
POST /api/v0/dkb/governance-workbench-view-model
```

返回整个 `governanceWorkbenchViewModelV1`，不返回：

- `detailedAudits`
- 原始证据正文
- `rowActionDecisions`
- `actionQueues`

## 11. 验证结论

这次实现证明：

1. 现有治理审查规则不需要改动
2. 前端可以不再直接消费 live snapshot 的内部字段
3. 技术诊断可以保留，但应该与首页展示分层
4. `PMA / TR` 不需要被触碰

## 12. 测试

已覆盖：

- schemaVersion
- headline 不暴露内部 decision 值
- actionGroups 固定四组
- outputs 带 `reason / nextAction / evidenceDigest`
- riskFocus 最多 3 条
- `technicalDiagnostics.collapsedByDefault === true`
- 首页字段不包含 `checkId / decisionGate / knowledgeTier`
- API 返回轻量 view model

这次能力是给治理工作台补“展示合同层”，不是改治理规则本身。
