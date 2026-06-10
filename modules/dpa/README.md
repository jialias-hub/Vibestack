# DPA 模块

全称：`Domain Pack Assembler`

职责：

- 承载 `DPF patch candidate` 之后的通用交付装配链
- 把候选变更继续整理成 Blueprint、Asset Graph、Asset Bundle
- 产出运行期可读取的 formal descriptor 与 registry index
- 为 agent harness、CLI、skill、external API、knowledge connector 等外部能力保留绑定合同

当前定位：

- 只服务建包期和交付装配期
- 不进入请求期运行链决策
- 可以产出运行期读取合同，但不直接执行运行期
- 不直接修改任何正式 Pack 文件

通用装配链：

- `directive candidate -> blueprint -> asset graph -> asset bundle -> formal descriptor -> registry index`
- 这条链只产出候选态或合同态工件，默认 `canAffectPack=false`
- 这条链不做自动发布，不做自动执行，不替代运行期主链

当前核心能力：

- `directives/build-blueprint-directives-candidate.js`
  - 从资料信号与候选变更中提取蓝图指令候选
- `compiler/build-pack-blueprint-candidate.js`
  - 从 `patch candidate + directives` 生成可审查的 Blueprint 候选
- `compiler/build-pack-asset-graph-candidate.js`
  - 从 Blueprint 候选生成资产关系图
- `compiler/build-pack-asset-bundle-candidate.js`
  - 从 Blueprint 候选和资产图生成可审查的交付 Bundle
- `compiler/build-formal-pack-descriptor-bundle.js`
  - 从 Bundle 或 formal descriptor 输入生成运行期可读取的 descriptor bundle
- `compiler/build-formal-pack-registry-index.js`
  - 从 descriptor bundle 列表生成运行期可读取的 registry index
- `contracts/binding-registry.js`
  - 提供通用绑定位合同与绑定注册表
- `validation/contract-validator.js`
  - 提供 Blueprint、Asset Graph、Bundle、formal descriptor 合同校验

当前合同补充：

- 如果上游 `patch candidate` 带有策略上下文追溯字段
- `DPA blueprint` 会把它们保留到：
  - `sourcePatchCandidateRef.policyContextSummary`
  - `candidateCollections.candidateChangeRefs[*].policyContextRefs`
  - `governanceGates[*].policyContextSummary`
- `asset bundle` 会继续保留 `reviewChecklist.governanceGates[*].policyContextSummary`
- `formal descriptor / registry index` 会继续保留 `sourcePolicyContextSummary / policyContextSummary`
- 这些字段只用于建包期治理追溯，不触发执行，不改变审批边界

设计原则：

- 不绑定文本生成
- 不绑定某个行业
- 不把评审职责带回 DPF
- 不把运行期执行职责提前到装配层
- 所有结果默认 `canAffectPack=false`
- 所有结果默认 `requiresHumanApproval=true`

明确边界：

- `DPA` 只消费 `DPF patch candidate`，不反向定义 `DKB / PDE / DPF`
- `DPA` 不读取 `modules/pma-v2/*`
- `DPA` 不读取 `modules/active-context-v2/*`
- `DPA` 不读取 `modules/rnc-v2/*`
- `DPA` 不读取 `modules/tr-v2/*`
- `DPA` 不参与请求期执行

本轮非目标：

- 不做自动发布
- 不做自动批准
- 不做企业软件真实接线执行
- 不做运行期外部系统调用，只保留绑定合同和交付合同
