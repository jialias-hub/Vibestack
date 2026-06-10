# TAD OS Runtime 工作区说明

这个工作区按 “TAD OS 主链” 和 “业务 Pack” 两大块整理。School Safety 现在只是验证 Pack，不再作为主系统命名。

- `api`：接口入口、最小样例、回归请求示例
- `docs`：项目文档、角色记忆、阶段说明
- `modules/dkb`：`Domain Knowledge Base`，知识底板、证据切片与业务知识库前置层
- `modules/pde`：`Pack Decision Engine`，建包期语义分级、冲突审查与编译决策层
- `modules/dpf`：`Domain Pack Factory`，通用 Pack 候选编译核心
- `modules/dpa`：`Domain Pack Assembler`，候选之后的装配合同与交付描述层
- `modules/runtime-v2`：请求期运行链与运行期 formal Pack descriptor 读取层
- `modules/pma`：`Pack Manifest Assembler`，请求期匹配、托管请求编译、请求调用编排
- `modules/tr`：执行、生成治理、质量检查
- `packs/school-safety-v2`：School Pack 自身的资产、提示词、提供器、运行扩展
- `scripts`：专项诊断与验证脚本
- `shared`：跨模块共享工具
- `skills`：技能能力实现
- `test`：自动化测试
- `test-results`：测试结果与复验结果

当前边界约定：

- 建包期：`DKB -> PDE -> DPF -> DPA`
  其中 `DPF` 只负责候选态编译，`DPA` 负责 Blueprint、资产图、资产包、formal descriptor 与 registry index
- 请求期：`runtime-v2 -> PMA -> TR`
- `School Pack` 的业务解释、资产、天气提供器都只在 `packs/school-safety-v2`
- `TR` 只负责执行，不承载 School 业务判断
- 不再新增旧式顶层目录，例如 `recommendation-core`、`runtime-core`、`pack-runtime`

如果后续继续改代码：

- 通用能力优先放 `modules/*`
- School 业务资产优先放 `packs/school-safety/*`
- 新文件先按模块归属放对位置，再开始写实现
