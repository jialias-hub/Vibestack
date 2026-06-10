# DKB v1 本地存储说明

本目录只声明 DKB v1 的文件化存储形态，默认不提交生成结果。

建议生成文件：

- `source-documents.json`：Obsidian / Markdown 导入后的标准文档。
- `knowledge-chunks.json`：切片后的知识块。
- `knowledge-index.json`：关键词索引与向量索引元数据。
- `retrieval-result.json`：一次检索的证据结果。
- `pack-prd-draft.json`：面向 PDE / DPF 的 Pack PRD 草案。
- `dkb-business-knowledge-base.json`：带 tenant / project / domain / sourceSet 边界的业务知识库候选。

边界：

- 这些文件属于建包期产物。
- 不应被 `modules/pma/*` 或 `modules/tr/*` 直接读取。
- 业务语义应继续停留在具体 Pack 资料或建包期产物中。
