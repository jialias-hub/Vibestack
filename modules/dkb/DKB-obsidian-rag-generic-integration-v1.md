# DKB 通用接入方案：Obsidian + RAG + PRD

## 目标

这份方案只定义 **DKB 通用能力如何接入**，不绑定 School Pack，也不直接介入任何现有业务包的运行时主链。

当前目标不是“让某个 Pack 立即消费 DKB”，而是先把 DKB 做成一个可复用的基础能力模块，后续任何业务都可以按同一套方式接入。

## 设计原则

1. **通用优先**：DKB 不内置 School 字段，不写死某个业务包的规则结构
2. **离线优先**：先服务建包期、调研期、规则提炼期，不直接进请求期实时主链
3. **原始资料与结构化知识分层**：Obsidian 负责知识组织，RAG 负责检索召回，PRD 负责产品规则定义
4. **证据可追溯**：任何候选规则、候选事实都必须能回指原始来源
5. **可替换实现**：切片器、向量库、Embedding 模型、重排器都要可替换

## 目标边界

### 当前阶段要做

- 接入原始资料仓
- 建立切片、索引、检索能力
- 为上游提供通用查询接口
- 为后续规则提炼提供证据与候选知识项

### 当前阶段不做

- 不直接接 PMA 实时主题裁决
- 不直接接 TR 实时生成
- 不直接让 RAG 输出最终运行时合同
- 不在 DKB 内承载某个业务包的专用规则判断

## 总体结构

DKB 建议拆成五层：

### 1. Connector Layer

职责：

- 接 Obsidian 或其他知识源
- 监听文件变化
- 同步原始文档与元数据

建议输入：

- Markdown
- PDF OCR 文本
- 图片 OCR 结果
- PRD 文档
- 外部网页抓取结果

建议输出：

- 标准化 `source_document`

### 2. Normalization Layer

职责：

- 文档清洗
- 段落切分
- 标题层级还原
- 元数据补全
- 来源优先级绑定

建议输出：

- `normalized_document`
- `knowledge_chunk`

### 3. Index Layer

职责：

- 建立关键词索引
- 建立向量索引
- 建立标签索引
- 建立来源索引

建议支持两类检索：

- 关键词检索
- 语义检索

### 4. Retrieval Layer

职责：

- Query 解析
- 多路召回
- 重排
- 证据合并
- 输出结构化候选结果

建议输出：

- `retrieval_result`
- `candidate_fact`
- `candidate_rule`
- `source_ref`

### 5. Product Bridge Layer

职责：

- 把 DKB 检索结果交给 PRD / Verdo / PDE / DPF
- 不直接进运行时正文生成

建议消费者：

- Verdo：规则提炼
- PDE：建包策略生成
- DPF：规则编译
- 人工评审工具

## 与 Obsidian 的关系

Obsidian 适合做：

- 原始资料整理
- 专家分析记录
- PRD 草案
- 规则草稿
- 决策记录

Obsidian 不适合直接做：

- 运行时规则判定
- 在线实时主题选择
- 正文生成模板执行

因此建议把 Obsidian 接成 **上游资料组织器**，而不是运行时数据库。

## 与 RAG 的关系

RAG 适合做：

- 对 Obsidian / 文档仓做切片
- 按主题、风险、时段、学段、属地、季节等召回证据
- 给规则整理提供候选知识项

RAG 不适合当前直接做：

- 请求期最终决策
- 运行时最终规则输出
- 直接替代产品规则合同

所以 RAG 的当前定位应是：

**“证据检索引擎”**，不是 **“运行时裁决引擎”**。

## 与 PRD 的关系

PRD 负责决定：

- 哪些知识进入产品规则
- 哪些知识只作背景参考
- 哪些知识进入推荐层
- 哪些知识进入生成层
- 哪些知识进入验收层

所以 DKB 不直接等于 PRD，但 DKB 是 PRD 的知识输入。

## 推荐的数据模型

### `source_document`

```json
{
  "sourceId": "string",
  "title": "string",
  "sourceType": "markdown|pdf|image|webpage|note",
  "authorityLevel": "A|B|C|D",
  "originPath": "string",
  "tags": ["string"],
  "ingestedAt": "ISO8601",
  "checksum": "sha256"
}
```

### `knowledge_chunk`

```json
{
  "chunkId": "string",
  "sourceId": "string",
  "titlePath": ["string"],
  "text": "string",
  "summary": "string",
  "tags": ["string"],
  "chunkType": "policy|rule|example|restriction|process|glossary",
  "authorityLevel": "A|B|C|D"
}
```

### `retrieval_result`

```json
{
  "query": "string",
  "results": [
    {
      "chunkId": "string",
      "sourceId": "string",
      "score": 0.0,
      "matchedBy": ["keyword", "vector", "rerank"],
      "evidenceText": "string",
      "tags": ["string"],
      "authorityLevel": "A"
    }
  ]
}
```

### `candidate_rule`

```json
{
  "candidateRuleId": "string",
  "ruleDomain": "generic",
  "ruleType": "theme|audience|format|risk_priority|time_window|compliance",
  "statement": "string",
  "sourceRefs": ["string"],
  "authorityLevel": "A",
  "confidence": 0.0,
  "status": "draft|reviewed|approved|rejected"
}
```

## 最小实现方案

### 第一步：文件接入

建立通用目录：

- `modules/dkb/connectors/`
- `modules/dkb/indexes/`
- `modules/dkb/storage/`
- `modules/dkb/schemas/`

建议最小输入来源：

- 本地 Markdown 目录
- 本地图片 OCR 文本
- 本地 PRD 文档目录

### 第二步：规范化与切片

建议切片规则：

- 标题层级优先
- 段落长度控制在 300-800 中文字符
- 表格单独转结构化块
- 图片 OCR 文本与图片文件建立双向关联

### 第三步：索引

建议先实现：

- `BM25/关键词索引`
- `embedding 向量索引`
- `sourceId/tag/authorityLevel` 过滤能力

### 第四步：检索接口

建议先做两个接口：

- `searchSources(query, filters)`
- `retrieveEvidence(query, filters, topK)`

### 第五步：候选规则输出

建议让 DKB 只输出：

- 候选事实
- 候选规则
- 证据列表
- 来源等级

由上游继续决定是否采纳。

## 推荐的模块接口

### 1. 导入接口

```js
ingestSources({
  sourceRoot,
  sourceType,
  authorityLevel,
  tags
})
```

### 2. 切片接口

```js
buildKnowledgeChunks({
  sourceIds,
  chunkStrategy
})
```

### 3. 建索引接口

```js
rebuildIndexes({
  sourceIds,
  modes: ["keyword", "vector"]
})
```

### 4. 检索接口

```js
retrieveEvidence({
  query,
  filters,
  topK,
  includeSourceRefs
})
```

### 5. 候选规则接口

```js
proposeCandidateRules({
  query,
  filters,
  maxRules
})
```

## 存储建议

为了保持实现简单，建议先做本地文件化存储：

- `storage/source-documents/`
- `storage/normalized-documents/`
- `storage/knowledge-chunks/`
- `storage/index-metadata/`

向量索引可先选：

- SQLite + 本地向量扩展
- 轻量文件式向量库
- 后续再切换正式向量数据库

## 查询过滤维度

建议 DKB 在通用层就支持这些过滤维度：

- `domain`
- `topic`
- `audience`
- `timeWindow`
- `riskPriority`
- `season`
- `localityTag`
- `authorityLevel`
- `sourceType`

这些都是通用字段，不绑定 School。

## 当前最推荐的接入顺序

### 阶段一：只做 DKB 基础能力

- 接 Obsidian 导出目录
- 接本地文档目录
- 做切片
- 做索引
- 做证据检索

### 阶段二：服务规则提炼

- 给 Verdo 提供候选规则与证据
- 给 PDE 提供策略检索
- 给 DPF 提供建包参考知识

### 阶段三：再考虑运行时只读补充

- 只允许输出结构化 facts
- 不直接决定运行时正文

## 明确不建议的接法

1. 不建议让 TR 直接检索 Obsidian
2. 不建议让 PMA 在实时请求里直接依赖 RAG 选主题
3. 不建议让候选规则绕过人工/PRD 直接成为强运行时规则
4. 不建议在当前阶段做“DKB 直连所有业务模块”的大一统接法

## 一句话结论

当前最合适的技术方案是：

**先把 DKB 实现成一个通用的、离线优先的知识接入与证据检索模块，承接 Obsidian、RAG 和 PRD 的上游能力；暂时不要让它直接进入请求期运行主链。**
