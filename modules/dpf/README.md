# DPF 模块

全称：`Domain Pack Factory`

职责：

- 承载通用 DPF patch candidate 编译

当前定位：

- 只服务建包期
- 不进入请求期运行链
- 不直接修改任何正式 Pack 文件

当前核心能力：

- `compiler/build-pack-patch-candidate.js`
  - 从 `pde_build_strategy_draft_v1` 编译 `dpf_pack_patch_candidate_v1`

当前合同补充：

- 如果上游 `pde_build_strategy_draft_v1` 带有 `policyContextSummary / decision.policyContextRefs`
- `DPF patch candidate` 会把这两部分正式保留到：
  - `sourceBuildStrategyRef.policyContextSummary`
  - `candidateChanges[*].policyContextRefs`
- 如果上游 `candidateDecision` 带有 `knowledgeObjectRefs / semanticAdvisory`
- `DPF patch candidate` 也会继续保留到：
  - `sourceBuildStrategyRef.semanticAdvisoryCount`
  - `patchCandidateSummary.semanticAdvisoryChangeCount`
  - `patchCandidateSummary.knowledgeObjectLinkedChangeCount`
  - `candidateChanges[*].knowledgeObjectRefs`
  - `candidateChanges[*].semanticAdvisory`
- 这些字段只服务前置链约束追溯，不改变 `reviewLane / dpfEligibility / approvalStatus`
- `DPF patch candidate` 现在正式消费 `PDE compilationStrategy.candidateCompilationQueue`
  - 不再自己重复推断谁能进入 `candidateChanges`
  - 会把 intake 校验结果写入 `candidateCompilationIntake`
  - 会把每条候选变更对应的 queue 来源写入 `candidateChanges[*].sourceCompilationQueueRef`
  - 如果 PDE queue 与 decision 集合不一致，DPF 会显式失败，而不是静默继续

设计原则：

- 不绑定文本生成
- 不绑定某个行业
- 不承载 `DPF` 之后的交付装配与运行合同
- 所有结果默认 `canAffectPack=false`
- 所有结果默认 `requiresHumanApproval=true`

当前边界补充：

- `dpf` 只负责候选编译核心，不负责 Blueprint、Asset Graph、Asset Bundle、formal descriptor、registry index
- `dpa` 负责 `DPF` 之后的交付装配与运行合同层
- `runtime-v2` 只消费 formal descriptor 与 registry index，不反向定义 DPF 结构

明确边界：

- 不读取 `modules/pma-v2/*`
- 不读取 `modules/active-context-v2/*`
- 不读取 `modules/rnc-v2/*`
- 不读取 `modules/tr-v2/*`
- 不读取 `modules/runtime-v2/*`
- 不引用 `packs/school-safety-v2/*`

本轮非目标：

- 不做自动发布
- 不做自动批准
- 不做企业软件真实接线执行
