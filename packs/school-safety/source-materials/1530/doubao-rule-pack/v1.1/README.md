# 豆包规则草稿输入说明

本目录存放豆包基于 School 1530 业务整理的规则资产草稿，供后续 `DPF / PMA / TR` 接入前的规则接收、字段归一化、Schema 校验和覆盖矩阵盘点使用。

## 当前文件

- `School 1530 Rule Pack v1_ Comprehensive Guide.md`
- `School Pack Taxonomy Version 1.1.md`
- `学校草稿检查与运行主题映射.md`

## 使用定位

- 这些文件是 **业务规则源材料**，不是运行时正式规则。
- 这些文件可以作为后续结构化资产的输入：
  - `manual-rules`
  - `request-strategies`
  - `expression-contract`
  - `draft-check issue taxonomy`
  - `scene bundle coverage matrix`
- 这些文件当前 **不能直接作为运行时唯一权威**，必须先经过：
  - 主题 ID 归一化
  - 字段 Schema 校验
  - 覆盖矩阵检查
  - 单一权威检查
  - 与现有 Pack 规则兼容性核对

## 读取顺序建议

1. `School 1530 Rule Pack v1_ Comprehensive Guide.md`
2. `School Pack Taxonomy Version 1.1.md`
3. `学校草稿检查与运行主题映射.md`

## 当前已知边界

- 豆包规则当前仍有部分主题、位形、交付模式组合缺失，不能视为全量场景库。
- 主题运行时 ID 与当前工程现有主题命名未完全对齐，接入前必须做映射归一化。
- 证据来源字段虽已补强，但仍需人工复核，不能直接视为全部已核验。
