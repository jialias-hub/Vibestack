# TAD OS DKB External Connector Slot v1

更新时间：2026-04-21  
任务执行者：`Kepler`  
任务编号：`task_043 / Kepler`  
汇报对象：`adrian`

## 1. 开工前 4 个问题

### 1.1 这是 DKB 建包期能力，还是请求期能力？

这是 `DKB` 建包期能力。  
外部连接器只负责把外部资料整理成 DKB 可消费对象，不进入请求期。

### 1.2 这个 connector 输出是不是中性知识对象，而不是业务答案？

是。  
connector 输出的是：

- `vault markdown`
- `source_document`
- `knowledge_chunk`
- `retrieval_result`
- `pde_input_contract`

它不直接产出业务答案。

### 1.3 它会不会把外部语义绕过 Pack Contract 带回主链？

不会。  
外部 connector 只进入 DKB，后续仍需经过 `PDE -> DPF`，不能直接进入 `PMA / TR`。

### 1.4 它能否服务未来 docx / markdown / webpage / mcp skill 多种来源，而不只服务这次文件？

可以。  
本轮定义的是统一 `connector slot v1`，`docx` 只是第一个正式实现。

---

## 2. 本轮目标

把 DKB 的外部知识接入正式化：

1. 定义统一 `External Connector Slot v1`
2. 落地 `docx -> vault markdown` 正式导入链
3. 让导入结果继续进入现有 DKB 知识链

---

## 3. External Connector Slot v1

Schema：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/dkb/schemas/dkb-external-connector-v1.schema.json`

统一输出结构：

- `schemaVersion`
- `connectorId`
- `connectorType`
- `connectorOutputType`
- `lifecycle`
- `generatedAt`
- `input`
- `output`
- `neutralKnowledgeObjects`

当前统一约定：

- `connectorOutputType` 固定为 `vault_markdown`
- connector 输出必须是建包期中性对象
- 后续任何连接器都要优先对齐这个插槽

---

## 4. docx connector 正式导入链

实现文件：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/dkb/connectors/docx-connector.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/dkb/connectors/connector-registry.js`

当前链路：

`docx -> 解析正文 -> 生成 markdown + frontmatter -> 导入 vault 目录 -> source_document -> knowledge_chunk -> embedding -> retrieval_result -> pde_input_contract`

### 4.1 docx 导入时保留的信息

自动生成 frontmatter 并保留：

- `sourceType: docx`
- `connectorType`
- `originPath`
- `originalSourcePath`
- `originChecksum`
- `originalSourceChecksum`
- `importedAt`
- `vaultPath`

### 4.2 为什么先转 vault markdown

因为当前 DKB 主链已经稳定消费 Markdown / Obsidian Vault。  
把 docx 正式转成 vault markdown，可以：

- 复用现有 `source_document` 解析链
- 复用现有切片、embedding、检索、PDE 契约链
- 保持 Pack-neutral

---

## 5. API / CLI

### 5.1 新增建包期 API

- `POST /api/v0/dkb/import-external`

用途：

- 执行外部 connector 导入
- 返回 connector 产物摘要
- 不进入请求期

### 5.2 现有 DKB API 已支持 connector 参数

- `POST /api/v0/dkb/ingest`
- `POST /api/v0/dkb/retrieve`
- `POST /api/v0/dkb/pack-prd-draft`
- `POST /api/v0/dkb/pde-input-contract`

这些接口现在都可以接 `connector` 配置，或直接传 `.docx` 路径自动识别。

### 5.3 CLI

```bash
node scripts/run-kepler-dkb-v1.js \
  --source-root ./sample.docx \
  --connector docx \
  --query "合规规则和失败样本" \
  --pack-id demo-pack
```

---

## 6. Embedding 批大小修正

已将默认 `batchSize` 从较大的默认值收敛到 `8`。

目的：

- 避免真实 embedding 服务单次输入过多失败
- 保持更稳的建包期调用节奏

实现位置：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/dkb/embedding/ark-embedding-client.js`

---

## 7. 当前边界结论

本轮交付满足：

- `docx` 已能正式进入 DKB
- 外部连接器不再依赖临时脚本
- 结果只进入建包期
- 为未来接 `Obsidian API / webpage / MCP connector / external skill` 预留了统一入口
- 不破坏 `pack-neutral`
