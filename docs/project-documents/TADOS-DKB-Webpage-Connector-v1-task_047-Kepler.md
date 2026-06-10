# TAD OS DKB webpage connector v1

更新时间：2026-04-21  
任务编号：`task_047 / Kepler`  
汇报对象：`adrian`

## 1. 开工前 4 个问题

### 1.1 这是 DKB 建包期能力，还是请求期能力？

这是 `DKB` 建包期能力。  
网页资料先进入 DKB，不进入请求期主链。

### 1.2 这个 connector 输出是不是中性知识对象，而不是业务答案？

是。  
输出仍然是：

- vault markdown
- `source_document`
- `knowledge_chunk`
- `retrieval_result`
- `pde_input_contract`

而不是业务答案。

### 1.3 它会不会绕过 Pack Contract 把外部网页语义带回主链？

不会。  
网页内容只能进入 `DKB -> PDE -> DPF`，不能直接进入 `PMA / TR`。

### 1.4 它能否复用现有 connector slot v1，而不是单独发明一套新入口？

能。  
本轮是对 `connector slot v1` 的第二个正式实现，证明它不只支持 docx。

---

## 2. 本轮目标

新增 `webpage connector v1`，让一个或多个网页 URL 可以正式进入 DKB，并继续走现有建包期知识链。

---

## 3. 实现范围

新增文件：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/dkb/connectors/webpage-connector.js`

更新文件：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/dkb/connectors/connector-registry.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/dkb/schemas/dkb-external-connector-v1.schema.json`
- `/Users/rick/.codex/worktrees/tad-os-runtime/api/server.js`

---

## 4. webpage connector v1 能力

当前支持：

- 输入一个 URL
- 输入多个 URL
- 抓取静态网页 HTML
- 抽取标题
- 抽取正文文本
- 生成 vault markdown
- 自动生成 frontmatter

当前不做：

- 登录态页面
- 动态渲染页面
- 浏览器自动化
- 通用爬虫系统

---

## 5. 保留字段

webpage 导入后保留：

- `sourceUrl`
- `originPath`
- `originRef`
- `fetchedAt`
- `checksum`
- `sourceType: webpage`
- `connectorType: webpage_v1`

这些字段会继续出现在：

- `source_document`
- `knowledge_chunk`
- `retrieval_result`
- `pde_input_contract`

---

## 6. 数据流

`webpage URL -> fetch static html -> vault markdown -> source_document -> knowledge_chunk -> embedding / vector index -> retrieval_result -> pde_input_contract`

边界说明：

- 数据只进入 DKB 建包期；
- 不进入 `modules/pma/*`；
- 不进入 `modules/tr/*`；
- 不成为主链默认知识兜底。

---

## 7. API

本轮沿用现有建包期接口，只补 URL 兼容：

- `POST /api/v0/dkb/import-external`
- `POST /api/v0/dkb/ingest`
- `POST /api/v0/dkb/retrieve`
- `POST /api/v0/dkb/pack-prd-draft`
- `POST /api/v0/dkb/pde-input-contract`

这些接口现在可以在 `connectorType=webpage` 时接收 URL。

---

## 8. 对后续扩展的预留

本轮已验证 `connector slot v1` 可同时支持：

- `docx`
- `webpage`

后续可继续接：

- `Obsidian API`
- `MCP ingestion`
- `web source`
- `external skill for ingestion`

但仍应保持统一原则：  
**外部知识先进 DKB，不直接进入请求期主链。**
