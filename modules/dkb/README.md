# DKB 模块

全称：`Domain Knowledge Base`

职责：

- 承载知识原料与候选资产
- 为上游决策和 Pack 资产提供原始输入

当前已承接：

- `activity-demand-signals-v1.json`
- `DKB-ingestion-architecture-notes.md`
- `DKB-obsidian-rag-generic-integration-v1.md`

后续主要继续承接：

- 候选事实
- 候选规则
- 候选模板
- 候选流程、接口、界面和文件交付资产
- 证据与编译说明原料

## DKB v1 MVP（Kepler）

`Kepler` 是当前 DKB v1 的后端 agent，职责限定在建包期知识链：

- Obsidian / Markdown 资料导入
- frontmatter 解析
- 文档切片
- embedding 接入
- 向量索引与检索
- Pack PRD 草案生成

当前目录结构：

- `agents/kepler-agent.js`：Kepler 总入口
- `connectors/connector-registry.js`：外部连接器插槽注册与分发
- `connectors/obsidian-markdown-connector.js`：Obsidian Markdown 导入
- `connectors/docx-connector.js`：docx -> vault markdown 导入
- `connectors/webpage-connector.js`：静态网页 -> vault markdown 导入
- `normalization/`：frontmatter 解析与切片
- `embedding/ark-embedding-client.js`：`doubao-embedding-vision` 接口接线
- `indexes/vector-index.js`：关键词与向量索引
- `retrieval/rag-retriever.js`：RAG 检索
- `product/pack-prd-drafter.js`：Pack PRD 草案生成
- `product/pde-input-drafter.js`：PDE 输入契约与工作台视图生成
- `schemas/dkb-v1.interface.schema.json`：最小接口契约
- `schemas/dkb-external-connector-v1.schema.json`：外部连接器插槽契约
- `schemas/pde-input-contract-v1.schema.json`：PDE 输入契约
- `storage/README.md`：建包期产物说明

统一边界：

- 只服务 `DKB -> PDE -> DPF -> DPA` 这条前置建包链
- 不改 `modules/pma/*`
- 不改 `modules/tr/*`
- 不把业务语义写回主链
- 不把 RAG 结果直接塞进请求期 prompt

当前公开面补充：

- `modules/dkb/index.js` 只公开 DKB 自身与治理知识层能力
- `PDE / DPF / DPA` 的正式公开入口分别在 `modules/pde`、`modules/dpf`、`modules/dpa`
- `Kepler` 只保留 `DKB / 治理知识层` 方法；`PDE / DPF / DPA / review` 的对外编排统一交给 `api/frontchain-buildtime-agent.js`

DKB v1.1 当前新增：

- `pde_input_contract`：Kepler 输出给 PDE 的正式机器契约
- `theme_view`
- `rule_candidate_view`
- `failure_case_view`
- `evidence_trace_view`

这些都是建包期工作台视图，不是请求期运行时输入。

DKB v1.2 当前新增：

- 外部 `connector slot v1`
- `docx -> vault markdown` 正式导入链
- `webpage -> vault markdown` 正式导入链
- 导入结果继续进入 `source_document -> knowledge_chunk -> retrieval_result -> pde_input_contract`

统一原则：

- connector 结果只进入 DKB 建包期
- connector 输出必须是中性知识对象
- 外部来源不能绕过 Pack Contract

DKB v1.3 当前新增：

- `Source Registry v1`
- `Evidence Registry v1`
- 重复导入识别与版本键
- 在 `retrieval_result / pde_input_contract` 中保留 registry 引用

这些能力只服务建包期来源治理，不进入请求期主链。

DKB v1.4 当前新增：

- `Source Registry / Evidence Registry` 文件化持久化
- 支持从历史 registry JSON 加载并合并本次批次
- 支持查看 `latestByOriginRef`
- 支持查看 `versionChains`
- 支持查看 `importBatches`

持久化规则：

- 优先使用 `registryRoot`
- 若未传 `registryRoot` 但传了 `outputDir`，则默认写入 `outputDir`
- 若两者都未传，则继续使用内存模式

当前持久化工件：

- `source-registry.json`
- `evidence-registry.json`

这些工件只服务 `PDE / DPF` 的来源追溯与版本治理，不进入请求期主链。

DKB v1.5 当前新增：

- `project-documents + memory + agent bus` 治理种子入库
- `architecture_baseline_view`
- `task_decision_view`
- `validation_evidence_view`
- `governance_buildtime_view`
- `internal_governance_knowledge_zone_view`
- `tados-project-governance` 的 `pack_prd_draft / pde_input_contract` 种子
- `policyContextInput`：把内部知识区正式送进 PDE，而不是只停留在旁路展示

这些产物只用于内部治理 Pack 的建包期验证，不进入请求期主链。

DKB v1.6 当前新增：

- 治理 Pack 的 `rule_candidate_view`
- 治理决策 `decision_rubric`
- `compiled_governance_pack_seed`
- 面向 `DPF` 的正式种子草案
- `governanceResolutionZone`
  - 承载 Hermes `evidence_resolve / conflict_review / cross_review` 的结构化回写结果
  - 保持 `candidateResolutionIndex`、最终建议和人工裁决要求
  - 只作为后续 PDE 二次审查输入，不直接影响正式 Pack

这部分能力继续停留在建包期，只负责把治理知识视图推进成可编译的规则候选，不进入运行期。

DKB v1.7 当前新增：

- `governance compile contract`
- `candidate -> contract` 映射
- `review bundle`
- `formal pack draft bundle`

这部分能力用于把治理规则候选整理成可审核、可冻结、可进入正式 Pack 草案评审的合同层，仍不进入运行期。

DKB v1.8 当前新增：

- `governance self audit`
- `artifact -> outputType` 最小推断
- 结构化证据与证据层级检查
- 建包期边界与治理总线隔离检查
- `POST /api/v0/dkb/governance-self-audit`

这部分能力用于让 TAD OS 用治理 Pack 合同审查自身 agent 输出，例如架构判断、任务分发和验收结论。它只验证 `DKB -> PDE -> DPF` 的建包期治理链，不进入请求期运行时。

DKB v1.9 当前新增：

- `governance real sample audit`
- 默认真实样本池：`Adrian / Verdo / Ampere / Tracewatch`
- 批量 `sampleAudits`
- 真实样本审查摘要 `summary`
- `POST /api/v0/dkb/governance-real-sample-audit`

这部分能力用于把真实 agent 输出送入治理自测合同，验证内部治理 Pack 是否能批量审查架构判断、规则裁决、任务分发和验收结论。

DKB v1.10 当前新增：

- `governance review workbench`
- 消费 `task_005 governance real sample audit` 的 `sampleAudits / summary / detailedAudits`
- 最小工作台对象：`overview / reviewRows / evidenceColumns / issueFilters / recommendedNextActions / sourceRefs`
- `POST /api/v0/dkb/governance-review-workbench`

这部分能力用于把治理真实样本自测结果整理成可审查、可筛选、可进入人工复核的建包期工作台对象，帮助 `Pidan` 快速查看哪些 agent 输出通过、哪些需要补证据、哪些存在边界问题。它仍然只服务 `DKB -> PDE -> DPF`，不进入运行期。

DKB v1.11 当前新增：

- `governance review action contract`
- `pass / warn / fail` 到复核动作的正式映射
- `rowActionDecisions`
- `actionQueues`
- `pidanDecisionChecklist`
- `POST /api/v0/dkb/governance-review-action-contract`

这部分能力用于把治理工作台结果转成明确动作：`pass` 进入人工复核，`warn` 退回补证据或澄清边界，`fail` 退回修正且不得进入正式任务分发。它仍然只服务建包期治理审查，不进入请求期运行时。

DKB v1.12 当前新增：

- `governance live review workbench`
- 轻量实时快照 `live snapshot`
- 事件流更新：`GET /api/v0/dkb/governance-live-review-workbench/events`
- 轮询兜底：`POST /api/v0/dkb/governance-live-review-workbench`
- 最小实时页面：`GET /governance-workbench`

这部分能力用于让治理工作台自动更新，不依赖人工刷新。当前定位是内部治理工作台，用来审查 TAD OS 自身 agent 输出；后续可以包装成客户 Pack 的可信输出审查台，但需要先补账号隔离、Pack 隔离、证据权限和审计日志。

DKB v1.13 当前新增：

- `governance agent bus sample pool`
- 从 `.tad-os-agent-bus.json` 与 `.tad-os-governance-agent-bus.json` 自动生成治理审查样本
- `sampleSource: "agent_bus"` 的真实样本批审入口
- 实时工作台默认消费自动样本池
- 轻量样本目录 API：`POST /api/v0/dkb/governance-sample-pool`

这部分能力用于把真实 agent 输出自动送入治理审查链，避免工作台长期依赖固定默认样本。它仍然只服务建包期治理审查：样本来自 agent bus 和产物引用，输出进入 `DKB -> PDE -> DPF` 的审查视图，不进入请求期运行时，也不写入 `PMA / TR` 业务判断。

DKB v1.14 当前新增：

- `governanceWorkbenchViewModelV1`
- 消费 `governance live review snapshot`
- 消费 `review action contract`
- 消费 `sample audit summary` 与证据引用
- 展示合同字段：`headline / actionGroups / riskFocus / outputs / evidenceSummary / evidenceIndex / technicalDiagnostics`
- 建包期展示 API：`POST /api/v0/dkb/governance-workbench-view-model`

这部分能力用于把治理工作台从“内部对象展示”改成“用户决策界面”：前端不再直接消费 `decisionGate / checkId / knowledgeTier` 这类内部字段，而是只拿展示专用 view model。技术诊断仍然保留，但默认折叠，不进入首页主展示。它仍然只服务 `DKB -> PDE -> DPF`，不进入运行期，也不触碰 `PMA / TR`。

DKB v1.15 当前新增：

- `governanceWorkbenchDetailViewModelV1`
- 消费 `governanceWorkbenchViewModelV1`
- 消费 `governance live review snapshot`
- 消费 `review workbench / review action contract / real sample audit / evidence refs`
- 详情合同字段：`header / judgment / reasonBlocks / evidenceTrail / actionChecklist / technicalDiagnostics`
- 建包期详情 API：`POST /api/v0/dkb/governance-workbench-detail-view-model`

这部分能力用于把单条输出详情页也从内部审查对象隔离出来。详情页不再直接读取 `detailedAudits / rowActionDecisions / failedChecks / warnedChecks / evidenceRefs` 的原始结构，而是只消费展示合同。技术诊断仍然保留，但默认折叠，不进入详情主展示。它同样只服务 `DKB -> PDE -> DPF`，不进入运行期，也不触碰 `PMA / TR`。

DKB v1.16 当前新增：

- `business knowledge base`
- `tenant / project / domain / collection / sourceSet` 隔离模型
- `obsidian layer / rag layer / prd bridge`
- `knowledge collections`：`facts / rules / actionObligations / constraints / validationHints / promptHints`
- `POST /api/v0/dkb/business-knowledge-base`

这部分能力用于把候选知识进一步整理成通用业务知识库视图，明确资料属于谁、属于哪个项目、属于哪个业务域、应该进入哪一层。它仍然只停留在建包期，不直接变成运行期规则，也不直接改正式 Pack。

DKB v1.16 当前新增：

- `dkbSourceCandidatePoolV1`
- 新建包期 API：`POST /api/v0/dkb/source-candidate-pool`
- 支持 `markdown / docx` 来源进入候选池
- 输出候选类型：
  - `candidateFacts`
  - `candidateRules`
  - `candidateActionPoints`
  - `candidateConstraints`
  - `candidateEvidenceRefs`
  - `reviewRequiredItems`
- 输出给 PDE 的预览对象：`pdeInputPreview`

这部分能力用于回答“用户把自己的文档放进 DKB 后，系统如何把它们变成可审查候选资产”。它只做：

- 原始文档导入
- 来源登记
- 文档切片
- 候选事实 / 候选规则 / 候选动作点 / 候选约束提取
- 待复核候选池生成

这部分能力明确不做：

- 不生成正式 Pack patch
- 不直接改 Pack
- 不进入请求期主链
- 不触碰 `PMA / TR`

候选池统一边界：

- 所有候选默认 `canAffectPack=false`
- 所有候选默认 `requiresHumanReview=true`
- PDE 只能把它们当成候选输入
- DPF 只能消费经过 PDE / 人工确认后的候选，不能直接编译当前候选池

DKB v1.17 当前新增：

- `pdeSemanticGradingV1`
- 建包期 API：`POST /api/v0/dkb/pde-semantic-grading`
- 支持两种输入：
  - 直接消费 `dkb_source_candidate_pool_v1`
  - 从 `sourceRoot` 先生成候选池，再进入 PDE 分级
- 输出字段：
  - `gradedCandidates`
  - `semanticGroups`
  - `conflictFindings`
  - `evidenceGaps`
  - `boundaryQuestions`
  - `humanReviewQueue`
  - `dpfReadiness`

这部分能力用于把 DKB 候选池继续分成 PDE 可审查语义对象，但仍然不进入 DPF 正式编译，也不生成 Pack patch。

这部分能力的几个关键边界：

- PDE 分级不同于 DKB 候选池：
  - DKB 负责把文档整理成候选资产
  - PDE 负责给候选资产做语义分级、证据状态判断和冲突标注
- PDE 分级不同于 DPF 编译：
  - PDE 只判断“是否值得继续审查”
  - DPF 才负责后续候选编译
- `C / D` 级材料不能直接变强规则
- `required point / action point` 只能按义务候选处理，不能直接变成 blocking 规则
- 冲突只能标注，不能在这一层直接裁决

当前 task_111 如需继续进入 DPF patch candidate，建议优先消费：

- `candidateId`
- `pdeClass`
- `ruleStrength`
- `evidenceStatus`
- `scopeStatus`
- `conflictStatus`
- `reviewLane`
- `dpfEligibility`
- `reasons`
- `evidenceIds`
- `sourceRefs`

DKB v1.18 当前新增：

- `dpfPackPatchCandidateV1`
- 建包期 API：`POST /api/v0/dkb/dpf-pack-patch-candidate`
- 支持两种输入：
  - 直接消费 `pde_build_strategy_draft_v1`
  - 从 `sourceRoot` 走 `DKB -> PDE semantic -> PDE build strategy -> DPF patch candidate`
- 输出字段：
  - `sourceBuildStrategyRef`
  - `patchCandidateSummary`
  - `candidateChanges`
  - `targetPackAreaSuggestions`
  - `safetyBoundary`
  - `diagnostics`

这部分能力用于把 PDE 分级结果编译成可审查的 DPF patch candidate，但仍然不是正式 Pack patch，也不会生成 `compiledPack`。

这部分能力的关键边界：

- DPF patch candidate 不等于正式 Pack patch
- `candidateChanges` 只是候选变更记录，不是可执行 patch
- 所有候选保持：
  - `canAffectPack=false`
  - `isExecutablePatch=false`
- `C / D` 来源仍然只能走人工审批
- `action obligation` 只能进入 `actionObligations` 候选区域，不能直接变成 blocking required point
- 证据不足、边界不清、冲突待审和明确拒绝项，都留在 `buildStrategyDraft` 里，不能混进 DPF 编译核心合同

当前 task_112 如需继续做 Pack Review / Evaluation，建议优先消费：

- `buildStrategyDraft`
- `candidateChanges`
- `targetPackAreaSuggestions`
- `sourceBuildStrategyRef`

补充说明：

- `source-materials` 可作为 DKB 的原始输入源层
- `knowledge/rule-library` 适合作为 DKB 的结构化知识层
- PRD/规则合同负责把知识转成可编译、可运行的 Pack 规则

DKB v1.19 当前新增：

- `packReviewEvaluationV1`
- 建包期 API：`POST /api/v0/dkb/pack-review-evaluation`
- 支持两种输入：
  - 直接消费 `dpf_pack_patch_candidate_v1`
  - 从 `sourceRoot` 继续走 `DKB -> PDE -> DPF candidate -> review/evaluation`
- 输出字段：
  - `reviewSummary`
  - `reviewDecision`
  - `approvalQueue`
  - `evidenceReviewItems`
  - `boundaryReviewItems`
  - `conflictReviewItems`
  - `blockedReleaseItems`
  - `evaluationSamples`
  - `publishReadiness`

这部分能力用于把 BT-003 的 DPF patch candidate 变成可人工审批、可复核、可验证的建包期审查对象，但仍然不是发布能力，也不会生成正式 Pack 结果。

这部分能力的关键边界：

- BT-004 和 BT-003 的区别：
  - BT-003 负责把 PDE 分级结果整理成候选变更对象
  - BT-004 负责把这些候选变更分流到审批、补证据、澄清边界、冲突复核和阻断发布几个审查队列
- 本轮不能发布 Pack：
  - `canPublish=false`
  - `canEnterPublishCandidate=false`
  - 所有候选仍然 `requiresHumanApproval=true`
- 本轮不接 LLM 决策：
  - 只做确定性 Review / Evaluation
  - `BT-005` 后续如果引入 LLM，也只能做审查说明和问题建议，不能改变审批状态
- 队列映射保持确定性：
  - `candidateChanges -> approvalQueue`
  - `buildStrategyDraft.reviewDisposition=needs_evidence_review -> evidenceReviewItems`
  - `buildStrategyDraft.reviewDisposition=needs_boundary_review -> boundaryReviewItems`
  - `buildStrategyDraft.reviewDisposition=needs_conflict_review -> conflictReviewItems`
  - `buildStrategyDraft.reviewDisposition=rejected_from_pack 或 blockedFromPack=true -> blockedReleaseItems`
- `evaluationSamples` 只是验证计划：
  - 只给出发布前需要覆盖的样本建议
  - 不跑运行期真实样本
  - 不触碰 `PMA / TR`

DKB v1.20 当前新增：

- `packReviewWorkbenchViewModelV1`
- 建包期 API：`POST /api/v0/dkb/pack-review-workbench-view-model`
- 支持两种输入：
  - 直接消费 `pack_review_evaluation_v1`
  - 从 `sourceRoot` 继续走 `DKB -> PDE -> DPF candidate -> review/evaluation -> view model`
- 输出字段：
  - `headline`
  - `actionGroups`
  - `priorityQueue`
  - `reviewSections`
  - `publishReadinessCard`
  - `evaluationPlanCard`
  - `riskCard`
  - `technicalDiagnostics`

这部分能力用于把 BT-004 的审查对象翻译成用户可理解、前端可直接展示的工作台合同。它不新增审查决策，只做展示层翻译。

这部分能力的关键边界：

- BT-005 和 BT-004 的区别：
  - BT-004 负责生成确定性的审查与验证对象
  - BT-005 负责把这些对象翻译成首页可展示的人话结构
- 本轮是展示合同，不是审查决策：
  - 不新增审批规则
  - 不修改审批状态
  - 不改变阻断结论
- 主展示字段只保留用户能理解的内容：
  - `headline`
  - `actionGroups`
  - `reviewSections`
  - `publishReadinessCard`
  - `evaluationPlanCard`
  - `riskCard`
- 只进入 `technicalDiagnostics` 的字段：
  - `sourceSchemaVersion`
  - 原始 `diagnostics`
  - 队列计数提示
  - 边界说明与原始字段提示
- 本轮不接 LLM 决策：
  - 先把展示合同稳定下来
  - `BT-006` 如果接 LLM，也只能补“审查说明”和“问题建议”，不能改变审批状态

DKB v1.21 当前新增：

- `dkbMaturityBaselineV1`
- 建包期 API：`POST /api/v0/dkb/maturity-baseline`
- 统一收拢：
  - `sourceLayer`
  - `knowledgeLayer`
  - `retrievalLayer`
  - `productBridge`
  - `governanceLayer`
  - `memoryAndStorage`
  - `capabilityStatus`
  - `maturityGaps`
  - `nextBuildPhases`
  - `safetyBoundary`

这部分能力用于把前面已经存在的 DKB 骨架收成一个真正能验收的成熟基线对象。它不是运行期能力，只负责回答“当前 DKB 到底成熟到什么程度、还缺什么、下一步该补什么”。它仍然只服务 `DKB -> PDE -> DPF`，不进入运行期，也不触碰 `PMA / TR`。

DKB v1.22 当前新增：

- `dpaBlueprintDirectivesCandidateV1`
- `dpaPackBlueprintCandidateV1`
- `dpaPackAssetGraphCandidateV1`
- `dpaPackAssetBundleCandidateV1`
- `dpaFormalPackDescriptorBundleV1`
- `dpaFormalPackRegistryIndexV1`
- 建包期 API：
  - `POST /api/v0/dkb/dpa-blueprint-directives-candidate`
  - `POST /api/v0/dkb/dpa-pack-blueprint-candidate`
  - `POST /api/v0/dkb/dpa-pack-asset-graph-candidate`
  - `POST /api/v0/dkb/dpa-pack-asset-bundle-candidate`
  - `POST /api/v0/dkb/dpa-formal-pack-descriptor-bundle`
  - `POST /api/v0/dkb/dpa-formal-pack-registry-index`

这部分能力用于承接 `DPF patch candidate` 之后的通用交付装配层，把候选变更继续整理成 Blueprint、资产图、交付 Bundle 和运行期可读取合同。它不属于 `DPF` 核心编译本体，也不属于请求期运行链。

这部分能力的关键边界：

- `DPF` 只负责候选编译核心
- `DPA` 负责交付装配与运行合同产物
- `DPA` 默认只产出候选态或合同态工件：
  - `canAffectPack=false`
  - `requiresHumanApproval=true`
- `DPA` 不自动接线外部系统，不自动执行 agent harness、CLI、skill、external API
- `runtime-v2` 只读取 `DPA formal descriptor + registry index`，不反向定义 `DPA`

DKB v1.23 当前新增：

- `internal governance knowledge zone`
- 结构化知识分类：
  - `架构方案`
  - `边界规则`
  - `评审标准`
  - `模块职责`
  - `测试经验`
  - `失败案例`
- 机器清单：
  - `docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json`
- 治理种子新增输出：
  - `internal_governance_knowledge_zone_view`
- 治理种子新增检索画像：
  - `retrievalProfiles.internalKnowledge`

这部分能力用于把我们自己在开发 `TAD OS` 过程中形成的架构方案、红线、评审标准、测试经验和失败复盘沉淀成内部 DKB 知识区，让内部治理 Pack 和 agent dogfood 链可以直接消费。

这部分能力仍然只服务前置链和内部治理：

- 用于 `DKB / PDE / DPF / DPA`
- 用于治理 Pack 的种子、审查、自测和复盘
- 不直接进入请求期运行链
- 不直接修改正式 Pack
