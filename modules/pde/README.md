# PDE 模块

职责：

- 承载建包期策略合同定义能力
- 作为 `DKB -> PDE -> DPF` 之间的轻量策略定义保留位

当前说明：

- 请求期实现已归到 `modules/pma/`
- 本目录当前不是完整 PDE
- 本目录当前只承载建包策略合同
- 请求期仍由 `modules/pma/` 处理
- 后续如需逐步清理旧 `pdeProfile` 命名，应以这里的合同为准，而不是继续在实现里新增 School 业务常量

当前核心文件：

- `pack-build-strategy.schema.json`
  - 定义 PDE-light 建包策略合同结构

当前约束：

- 不在这里新增 School 请求期逻辑
- 不在这里承载 PMA 的前端字段解释
- 不在这里直接实现 TR 回检逻辑
