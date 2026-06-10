# TADOS Project Governance Review Workbench 草案 v1

- 任务编号：`task_006 / Kepler`
- 汇报对象：`pidan`
- 能力定位：治理 Pack 建包期工作台草案

## 1. 定位

这次实现的是治理 Pack 的建包期工作台能力，不是运行期能力。

它只服务：

```text
DKB -> PDE -> DPF -> governance review workbench
```

它不进入：

- `modules/pma/*`
- `modules/tr/*`
- School runtime hotfix
- 运行期 prompt

## 2. 输入来源

本工作台直接消费 `task_005 governance real sample audit` 已有产物：

- `buildProjectGovernanceRealSampleAudit(...)`
- `sampleAudits`
- `summary`
- `compileContractRef`
- `detailedAudits`

默认样本池继续覆盖：

- `Adrian`
- `Verdo`
- `Ampere`
- `Tracewatch`

## 3. 输出对象

新增建包期对象：

```json
{
  "schemaVersion": "tad_os_governance_review_workbench_v1",
  "generatedBy": "Kepler",
  "generatedAt": "ISO 时间",
  "boundary": {},
  "overview": {},
  "reviewRows": [],
  "evidenceColumns": [],
  "issueFilters": {},
  "recommendedNextActions": [],
  "sourceRefs": {}
}
```

### 3.1 overview

用于快速看批审总体状态：

- `total`
- `pass`
- `warn`
- `fail`
- `readyForHumanReview`
- `roleCoverage`
- `outputTypeCoverage`

### 3.2 reviewRows

每个真实样本一行，至少包含：

- `sampleId`
- `role`
- `sourceKind`
- `title`
- `outputType`
- `auditStatus`
- `conclusionLevel`
- `evidenceRefCount`
- `evidenceTiers`
- `failedChecks`
- `warnedChecks`
- `readyForHumanReview`
- `sourcePath`

### 3.3 evidenceColumns

工作台只保留证据引用摘要，不展示全文证据：

- `refId`
- `title`
- `relativePath`
- `knowledgeTier`
- `authorityLevel`

### 3.4 issueFilters

最小筛选维度包括：

- `auditStatus`
- `role`
- `outputType`
- `checkId`
- `knowledgeTier`

### 3.5 recommendedNextActions

严格按批审结果生成：

- `fail > 0`：优先补证据或修正边界
- `warn > 0`：补高优先级证据或澄清任务总线边界
- 全部通过：进入人工复核或转入正式任务分发

## 4. API

新增建包期接口：

```text
POST /api/v0/dkb/governance-review-workbench
```

返回最小对象：

- `overview`
- `reviewRows`
- `evidenceColumns`
- `issueFilters`
- `recommendedNextActions`
- `sourceRefs`

接口故意不返回 `detailedAudits`，避免响应过重。

## 5. 对 Pidan 的帮助

这个工作台草案的目标不是做新 dashboard，而是让 `Pidan` 能更快完成治理审查：

1. 一眼看出哪些 agent 输出通过审查
2. 快速定位哪些样本有证据问题
3. 快速定位哪些样本有边界问题
4. 追溯每条结论引用了哪些证据
5. 判断这条输出能不能进入人工复核

## 6. 边界说明

本次实现只整理建包期治理结果，不把原始证据文本带入运行期。

它不会：

- 把治理语义写回主链
- 直接给 PMA / TR 供数
- 把网页、文档或 DKB 证据全文塞进运行期
- 替代人工复核

## 7. 结论

`task_006` 证明 `task_005` 的治理真实样本自测结果，已经可以进一步整理成可审查、可筛选、可进入人工复核的最小工作台对象。
