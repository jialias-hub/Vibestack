# 模块说明

当前工作区已按目标主模块组织：

- `modules/dkb/`：知识原料与候选资产
- `modules/pde/`：建包期策略设计保留位
- `modules/dpf/`：Pack manifest、registry、工厂脚本与编译产物
- `modules/pma/`：请求期匹配、推荐执行、托管请求编译
- `modules/tr/`：会话、规则执行、事实绑定、handoff、校验与交付判定

当前统一优先级：

- 请求期先守住 `DPF -> PMA -> TR` 的真实闭环，先让 `TR first_draft` 稳定返回可审正文。
- 建包期通过 `manual-rules -> PDE-light -> DPF` 逐步形成标准化编译链，不先做完整 `PDE` 重构。
- `DKB / PDE` 可以逐步引入专家模型与 agent 能力，但运行时主链仍以确定性代码与 Pack 合同为主。
- 专家/深思考模型优先用于建包期与异步高质量任务；前端实时首稿优先使用低时延、高服从执行模型。
