# 模块说明

当前工作区已按目标主模块组织：

- `modules/dkb/`：`Domain Knowledge Base`，知识原料、证据切片、检索与业务知识库前置层
- `modules/pde/`：`Pack Decision Engine`，建包期语义分级、冲突审查、补证据与编译决策层
- `modules/dpf/`：`Domain Pack Factory`，通用建包候选编译核心
- `modules/dpa/`：`Domain Pack Assembler`，`DPF` 之后的交付装配与运行合同层
- `modules/agent-harness/`：工作区内自部署 agent harness MVP 与适配层
- `modules/runtime-v2/`：请求期运行链与 formal Pack descriptor 读取层
- `modules/pma/`：`Pack Manifest Assembler`，请求期匹配、推荐执行、托管请求编译
- `modules/tr/`：会话、规则执行、事实绑定、handoff、校验与交付判定

当前统一优先级：

- 请求期先守住 `runtime-v2 -> PMA -> TR` 的真实闭环，先让 `TR first_draft` 稳定返回可审正文。
- 建包期通过 `DKB -> PDE -> DPF -> DPA` 逐步形成标准化编译链，并把正式 descriptor 编译成 runtime-v2 可直接读取的统一对象。
- `DKB / PDE` 可以逐步引入专家模型与 agent 能力，但运行时主链仍以确定性代码与 Pack 合同为主。
- 专家/深思考模型优先用于建包期与异步高质量任务；前端实时首稿优先使用低时延、高服从执行模型。
