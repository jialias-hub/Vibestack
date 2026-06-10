# TAD OS DKB v1 Kepler 建包期知识链 MVP

更新时间：2026-04-21  
任务编号：`task_034 / Kepler`

## 1. 任务定位

Kepler 只负责 `DKB -> PDE -> DPF` 这条建包期知识链。

明确不做：

- 不进入 `PMA / TR` 请求期主链；
- 不继续追 School 文案自然度；
- 不把业务规则重新写回 `modules/*` 主链；
- 不绕过 Pack Contract。

## 2. 实现前的 4 个问题

### 2.1 这是建包期能力，还是请求期能力？

这是建包期能力。  
它的产物是知识索引、检索结果、PRD 草案，不是请求期首稿输入。

### 2.2 它属于 DKB / PDE / DPF 哪一层？

当前 MVP 主归属是 `DKB`：

- `DKB`：导入、切片、embedding、检索、草案；
- `PDE`：后续消费草案与证据，形成 build strategy；
- `DPF`：后续消费经过确认的策略和工件，编译 Pack。

### 2.3 它是否会把业务语义重新带回主链？

不会。  
Kepler 只输出通用结构：

- `source_document`
- `knowledge_chunk`
- `retrieval_result`
- `pack_prd_draft`

不直接写 School 业务字段，不触碰 `modules/pma/*`、`modules/tr/*`。

### 2.4 它能否服务未来其他 Pack，而不只服务 School？

可以。  
接口按知识源、切片、索引、证据、草案建模，只要求输入是 Markdown / Obsidian，不要求业务必须是 School。

## 3. DKB v1 目录结构

```text
modules/dkb/
  agents/
    kepler-agent.js
  connectors/
    obsidian-markdown-connector.js
  normalization/
    markdown-frontmatter.js
    knowledge-chunker.js
  embedding/
    ark-embedding-client.js
  indexes/
    vector-index.js
  retrieval/
    rag-retriever.js
  product/
    pack-prd-drafter.js
  schemas/
    dkb-v1.interface.schema.json
  storage/
    README.md
  index.js
```

## 4. DKB v1 数据流

`Obsidian Markdown -> source_document -> knowledge_chunk -> keyword/vector index -> retrieval_result -> pack_prd_draft -> PDE / DPF 标准输入`

分层说明：

1. `Connector Layer`：读取 Obsidian Markdown。
2. `Normalization Layer`：解析 frontmatter、抽取标题、做切片。
3. `Index Layer`：建立关键词索引与向量索引。
4. `Retrieval Layer`：根据 query 与过滤条件检索证据。
5. `Product Bridge Layer`：把证据整理成 Pack PRD 草案。

## 5. 最小接口

### 5.1 模块接口

```js
createKeplerDkbAgent()
```

```js
agent.runBuildTimeKnowledgeChain({
  sourceRoot,
  sourceOptions,
  chunkStrategy,
  embedding,
  query,
  filters,
  topK,
  packCandidate,
  outputDir
})
```

### 5.2 API 接口

- `POST /api/v0/dkb/ingest`
- `POST /api/v0/dkb/retrieve`
- `POST /api/v0/dkb/pack-prd-draft`

这些接口只用于建包期知识处理，不允许接入请求期正文生成。

### 5.3 CLI

```bash
node scripts/run-kepler-dkb-v1.js \
  --source-root ./your-obsidian-export \
  --query "需要构建的 Pack 目标问题" \
  --pack-id demo-pack \
  --pack-name "Demo Pack" \
  --output-dir ./tmp/kepler-output
```

如需真实调用 embedding，再追加：

```bash
--use-embedding
```

并配置：

- `DKB_EMBEDDING_API_KEY`
- `DKB_EMBEDDING_BASE_URL`
- `DKB_EMBEDDING_MODEL`

## 6. Embedding 接入说明

当前默认接入：

- 模型：`doubao-embedding-vision`
- Base URL：`https://ark.cn-beijing.volces.com/api/coding/v3`

实现口径：

- 客户端做成可替换；
- 默认按 OpenAI 兼容风格调用 `/embeddings`；
- 不把 provider 细节散到其他层。

> 这里的 `/embeddings` 路径是基于方舟兼容式接入推断出来的默认值，若后续官方控制台给出专用路径，可直接通过 `DKB_EMBEDDING_API_URL` 或 `DKB_EMBEDDING_ENDPOINT_PATH` 覆盖。

## 7. 当前边界结论

Kepler 当前交付的是一个 **可扩展、边界清楚、离线优先** 的 DKB v1 MVP：

- 已有 Obsidian 导入；
- 已有 frontmatter 解析；
- 已有切片；
- 已有 embedding 接线；
- 已有向量检索；
- 已有 Pack PRD 草案输出；
- 但还没有把任何业务语义回写到 TAD OS 请求期主链。
