# PDE 模块

全称：`Pack Decision Engine`

职责：

- 承载建包期决策能力
- 承载 `DKB -> PDE -> DPF` 之间的语义分级与补证据回写实现
- 承载建包期策略合同定义能力

当前说明：

- 请求期实现已归到 `modules/pma/`
- 本目录当前只承载建包期 PDE，不承载请求期实现
- 本目录不承载 DKB 的正式存储职责
- 本目录不承载 DPF 的正式编译职责
- 请求期仍由 `modules/pma/` 处理
- 后续如需逐步清理旧 `pdeProfile` 命名，应以这里的合同为准，而不是继续在实现里新增 School 业务常量

当前核心文件：

- `pack-build-strategy.schema.json`
  - 定义 PDE build strategy / decision contract draft 合同结构
- `pde-semantic-grading.js`
  - 负责候选池语义分级、冲突标注、人工复核队列整理，以及把审查结果编成供 DPF 消费的 build strategy 草案
- `evidence-writeback.js`
  - 负责把补证据结果整理为建包期候选任务与回写工件

当前输入约定补充：

- PDE 正式输入来自 DKB 的 `pde_input_contract`
- 除 `themeStrategyInput / ruleStrategyInput / riskAndFailureInput` 外，合同还允许带入额外策略参考输入
- `semantic_grading` 现在允许显式接收 `semanticAdvisories`
  - 这是外部 agent / harness 产出的结构化判定建议输入，不是运行期逻辑
  - 每条建议只允许命中一个 `candidateId`
  - 仅允许建议 `suggestedPdeClass / suggestedScopeStatus / suggestedConflictStatus / suggestedEvidenceStatus`
  - 仍然不会绕过 `canAffectPack=false` 和 `requiresHumanReview=true` 的边界
- 当前治理 Pack 已使用 `policyContextInput` 把内部知识区正式接入 PDE，用于架构判断、任务分发和验收口径约束
- 当 `build_strategy_draft` 显式收到 `pde_input_contract` 时，会把 `policyContextInput` 编译成 `policyContextSummary` 和 decision 级 `policyContextRefs`，但不会改变原有 review lane、eligibility 和人工审批边界
- 当 `semantic_grading` 显式收到 `governanceResolutionZone` 时，会把多 agent 的补证据、冲突审查和人工裁决结果转成二次分级输入
  - 可提升 `verified` 候选的证据状态
  - 可清除 `false_conflict`
  - 可把 `boundary_conflict` 压回 `needs_boundary`
  - 仍然不会绕过人工审批，也不会直接变成正式 Pack 结论

当前约束：

- 不在这里新增 School 请求期逻辑
- 不在这里承接 DKB 的正式知识入库或注册表主职责
- 不在这里直接产出 DPF 正式编译结果
- 不在这里承载 PMA 的前端字段解释
- 不在这里直接实现 TR 回检逻辑
- 不在这里引入业务专属 build plan 命名
