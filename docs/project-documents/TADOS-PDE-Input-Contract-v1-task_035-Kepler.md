# TAD OS PDE Input Contract v1

更新时间：2026-04-21  
任务执行者：`Kepler`  
汇报对象：`adrian`  
说明：本文件按要求使用 `task_035` 文件名，内容对应本轮 Kepler 的 PDE 输入契约交付。

## 1. 开工前 4 个问题

### 1.1 这是 DKB、PDE 还是 DPF 的边界？

这是 `DKB -> PDE` 的边界。

- `DKB` 负责把知识原料整理成机器可消费输入；
- `PDE` 负责把这些输入变成稳定的建包策略；
- `DPF` 只消费经过确认的策略与编译产物。

所以本轮不是请求期逻辑，也不是 `DPF` 编译逻辑。

### 1.2 这个输出是不是机器可消费的正式契约，而不是普通文档？

是。  
本轮核心交付物是 `pde_input_contract` 结构化对象，文档只负责解释字段。

### 1.3 它会不会把业务语义重新带回主链？

不会。  
契约只保留：

- 来源文档
- 知识切片
- 检索证据
- 主题候选
- 规则候选
- 失败样本
- 证据追溯

不把任何业务默认语义写进 `modules/pma/*` 或 `modules/tr/*`。

### 1.4 它能不能服务未来其他 Pack，而不是只服务 School？

可以。  
字段设计都是通用知识工作台字段，不依赖 School 词表。

---

## 2. 本轮目标

把 Kepler 当前输出正式收敛成 `PDE Input Contract v1`，并补一套最小知识工作台视图模型，使知识能够稳定进入 `PDE`，而不是停留在“只能检索、只能出说明文档”的状态。

---

## 3. 接口/数据结构说明

### 3.1 `source_document`

作用：描述导入后的原始资料单元。

关键字段：

- `sourceId`
- `title`
- `sourceType`
- `authorityLevel`
- `originPath`
- `relativePath`
- `tags`
- `checksum`
- `frontmatter`
- `metadata`

### 3.2 `knowledge_chunk`

作用：描述切片后的知识块。

关键字段：

- `chunkId`
- `sourceId`
- `titlePath`
- `text`
- `summary`
- `tags`
- `chunkType`
- `authorityLevel`
- `sourceRef`
- `metadata`

### 3.3 `retrieval_result`

作用：描述一次查询后的证据召回结果。

关键字段：

- `query`
- `filters`
- `topK`
- `resultCount`
- `results[]`
  - `chunkId`
  - `sourceId`
  - `score`
  - `matchedBy`
  - `evidenceText`
  - `metadata`

### 3.4 `pde_input_contract`

作用：Kepler 输出给 PDE 的正式输入契约。

关键字段：

- `schemaVersion`
- `generatedBy`
- `generatedAt`
- `lifecycle`
- `ownerLayer`
- `targetLayer`
- `downstreamConsumers`
- `packCandidate`
- `sourceDocuments`
- `knowledgeChunks`
- `retrievalResult`
- `workbenchViews`
- `pdeTasks`
- `contractBoundary`

### 3.5 `pack_prd_draft`

作用：对外表达 Pack 设计草案，但现在会同时携带 `pde_input_contract` 或其引用字段，避免 PRD 草案和 PDE 输入脱节。

新增变化：

- `pdeInputContract`
- `pdeInput.contractRef`
- `pdeInput.themeStrategyInput`
- `pdeInput.ruleStrategyInput`
- `pdeInput.riskAndFailureInput`

---

## 4. 最小知识工作台视图模型

### 4.1 `theme_view`

作用：从检索证据中形成主题候选视图，供 PDE 判断主题策略和范围。

关键字段：

- `themeId`
- `label`
- `domain`
- `evidenceRefs`
- `candidateSignals`
- `confidence`
- `status`

### 4.2 `rule_candidate_view`

作用：从检索结果中抽出候选规则，供 PDE 判断哪些进入策略合同。

关键字段：

- `candidateRuleId`
- `ruleDomain`
- `ruleType`
- `statement`
- `status`
- `confidence`
- `appliesTo`
- `evidenceRefs`

### 4.3 `failure_case_view`

作用：承载失败样本或限制样本，避免 PDE 只看正向证据。

关键字段：

- `failureCaseId`
- `label`
- `failureType`
- `observedInput`
- `observedOutput`
- `expectedBehavior`
- `status`
- `evidenceRefs`

### 4.4 `evidence_trace_view`

作用：做证据追溯，保证每个候选主题、规则、失败样本都能回指来源。

关键字段：

- `traceId`
- `sourceId`
- `chunkId`
- `sourceTitle`
- `sourceType`
- `authorityLevel`
- `originPath`
- `relativePath`
- `checksum`
- `titlePath`
- `retrieval`
- `evidenceText`
- `metadata`

---

## 5. 数据流

`Obsidian/Markdown -> source_document -> knowledge_chunk -> retrieval_result -> pde_input_contract -> pack_prd_draft -> PDE`

说明：

1. DKB 仍负责导入、切片、检索。
2. 本轮新增把检索结果稳定映射成 `pde_input_contract`。
3. `pack_prd_draft` 只做设计草案表达，不替代正式契约。
4. 请求期主链不消费这些结果。

---

## 6. API 与实现落点

新增或更新文件：

- `modules/dkb/product/pde-input-drafter.js`
- `modules/dkb/schemas/pde-input-contract-v1.schema.json`
- `modules/dkb/product/pack-prd-drafter.js`
- `modules/dkb/agents/kepler-agent.js`
- `api/server.js`

新增建包期 API：

- `POST /api/v0/dkb/pde-input-contract`

该接口只返回建包期契约与工作台视图，不接请求期主链。

---

## 7. 边界结论

本轮交付满足以下原则：

- `PDE Input Contract v1` 是结构化、稳定、可复用的；
- 它可以服务未来其他 Pack；
- 不把业务默认语义写回 `modules/*` 主链；
- 不把 RAG 变成请求期默认兜底入口；
- 若未来 `PDE` 侧需要更严格的策略审批槽位，那属于 Verdo 的架构裁决范围，不属于本轮 Kepler 越权发明请求期逻辑的范围。
