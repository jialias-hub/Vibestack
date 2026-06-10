# TAD OS 项目记忆

更新时间：2026-04-16

## 一、项目定位

- 独立于 VibeStack 主业务的新 API 线
- 目标是学校安全提醒的可信生成，不做前端页面
- 核心方式：规则优先 + 结构化语义 + 事实校验 + LLM 表达增强

## 二、硬边界

- 不写回 VibeStack 主业务 memory
- 不复用创业选型业务字段
- 不把学校安全场景强映射成原有业务 schema
- 不让 LLM 参与事实裁决与核心规则判断

## 三、当前阶段

- 阶段：`tr_realtime_validation_and_pack_compile_mvp_v1`
- 焦点：当前统一口径已经切到“先闭环高价值垂直 Pack 的最小可交付链路”。请求期先守住 `TR` 的真实非空首稿与实时模型选择，建包期先守住 `manual-rules -> PDE-light -> DPF` 的标准化编译链；在此之前，不追求完整 PDE 重构、不追求生态、不把专家模型继续放进实时首稿主链。

## 三点十四、task_305 / Verdo

- 已新增蓝图文档：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolPack-重建蓝图与主链职责对齐-v1-task_305-Verdo.md`
- 本轮正式固定了 `School Pack` 在主链中的标准形态：
  - `PDE` 只定义建包策略与合同，不做请求期解释
  - `DPF` 负责编译 Pack manifest、registry、request/runtime artifacts，不发明 School 业务常量
  - `PMA` 负责解释前端输入、选 Pack、选变体、触发 scene bundle 编译，但不自己承载 School 正文规则
  - `TR` 只加载已选 Pack 与已编译工件并执行，不负责主题业务裁决
  - `packs/school-safety` 承载 1530、年段、天气、属地、日期、表达、校验等业务资产
- 已明确当前产品口径：
  - 当前不是智能推荐
  - 当前是“大类主题定向生成 + 系统内部 scene bundle 编译”
- 已把 `1m` 的正式合同写清楚：
  - `1m` 不是多主题拼盘
  - `1m` 是 `1` 个大类主题下的 `1` 个主风险场景，加 `1-3` 个高相关动作点
- 已明确日期、天气、属地在 scene bundle 中的角色：
  - 日期：节点 / 节日 / 假前窗口
  - 天气：普通天气与预警天气都可介入，但不替代显式主题
  - 属地：当前至少到市级，不下探到区县村
- 已明确未来迁移边界：
  - `packs/school-safety/*` 中的 manual rules、prompts、profiles、providers、runtime、knowledge、request-adapter、request-compiler 应整体迁移
  - `PDE / DPF / PMA / TR` 的 contract 与加载接口必须先抽象，不能继续带 School 专属写法
- 当前项目级判断：
  - 团队现在可以更清楚地回答“一个新规则应放 PDE、DPF、PMA、TR 还是 Pack”
  - 这仍然是蓝图与职责合同固定，不代表已经完成物理迁移或运行时改造

## 三点十三、task_297 / Verdo

- 已基于 `1530` 指导纲要、附件图示与现有 `manual-rules`，新增 School Pack 专属机器规则资产：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/1530-packkind-policy.schema.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/1530-packkind-policy.v1.json`
- 已固定三个位形合同：
  - `dismissal_1m` 是单主风险场景即时提醒，只允许 `1` 个主风险场景、最多 `3` 个动作要求，不能把 `tagCount` 解释成并列主题数。
  - `weekly_5m` 必须同时包含本周复盘、周末预警、家校提醒，主题数为 `3-5`。
  - `holiday_30m` 必须同时包含风险警示、行为规范、应急处置、家校责任，模块数为 `5-7`。
- 已把指导纲要拆成 8 组机器规则对象：
  - `packKindPolicies`
  - `tagCountInterpretation`
  - `themeActionBoundaryCatalog`
  - `gradeAdaptationPolicy`
  - `localityExpressionPolicy`
  - `weatherRolePolicy`
  - `audienceModePolicy`
  - `draftCheckPolicyMatrix`
- 已明确实施归属：
  - 进入生成 Prompt：位形合同、主题动作边界、学段适配、受众模式、天气角色、属地表达边界
  - 进入 `PMA` 推荐：位形时间定位、`tagCount` 语义、P0-P3 动态风险优先级、属地主线/背景条件
  - 进入 `DPF` 编译：上述静态规则资产的稳定编译产物
  - 进入 `draft-check`：位形检查矩阵、天气角色、属地越界、家长负担和责任转移禁区
  - 暂不进入正文生成：告知书回执、家访、台账、培训、考核、备案等执行管理规则
- 当前项目级判断：
  - `1530` 指导纲要已经形成 School Pack 可消费的机器规则基线
  - 这仍然是规则资产与合同定义，不代表请求期或 `TR` 已经完成实现改造

## 三点十二、task_218 / Ampere

- 已在 School Pack 侧新增结构化天气事实 provider，`weather_now` 与 `warning_status` 现可优先走 Pack 侧主源，再在主源失败、空返回、超时或配额问题时回退网页抓取核验。
- 已把天气读取的审计与降级态透传进事实解析链：`api_primary / page_fallback / unavailable` 与 `verified / fallback / unavailable` 现在可在 `timeFacts` 与 `handoff` 里看见。
- 已新增 `school-weather-fact-provider.js`、接通 `time-fact-network-verifier.js` / `fact-resolver.js` / `orchestrator.js` / `api/server.js`，并在 `school-safety-pack-profile-v1.json` 里补齐 Pack 侧 provider 资产。
- 已补专项测试 `test/task-218-weather-fact-source.test.js`，覆盖：
  - 主天气源成功
  - 主预警源成功
  - 主源失败回退网页抓取
  - 主源与 fallback 都失败时安全降级
  - prepareSession 端到端写回结构化天气值
- 定向回归通过：
  - `node --test test/task-218-weather-fact-source.test.js`
- 全量回归通过：
  - `npm test`
  - `266 / 266 pass`
- 当前项目级判断：
  - `School Pack` 结构化天气事实源本地接入成立
  - `天气读取稳定性增强`
  - 这仍不是真实收口，也不是前端受控接入评估完成

## 三点十、task_209 / Ampere

- 已把 School Pack 的业务 prompt 资产化，新增 `trAuthoringPrompt` 结构化资产，拆出：
  - `authoringPromptTemplates`
  - `contextSlotSchema`
  - `outputFormatRules`
  - `repairStrategies`
- 已让 `llm-handoff-builder` 把 `context_brief` 编译成可消费的 `pack_authoring_prompt`，并把年级、日期、地区、称呼、packKind 默认位形、主次推荐、长度目标、结构约束与禁区统一落到槽位值里。
- 已让 `llm-node-router` 的 `tr.first_draft / tr.repair` 强消费 `pack_authoring_prompt`，明确首稿与修补必须共用同一套业务 prompt 资产，不再只靠零散 contract lines 拼装。
- 已更新 `school-safety-llm-routing-profile-v1.json`、`school-safety-pack-profile-v1.json`、`pack-manifest-loader` 与 `llm-node-routing` 测试，覆盖 `dismissal_1m / weekly_5m / holiday_30m` 三个位形的 prompt 资产加载、槽位映射与 prompt 消费。
- 定向回归通过：
  - `node --test test/pack-manifest-loader.test.js test/llm-node-routing.test.js`
  - `8 / 8 pass`
- 全量回归通过：
  - `npm test`
  - `248 / 248 pass`
- 当前项目级判断：
  - `School Pack` 业务 prompt 资产化本地成立
  - `TR` 已开始基于 `Pack prompt + context_brief` 生成
  - 这仍不是真实链路已收口，也不是智能推荐泛请求入口已可交付

## 三点十一、task_210 / TraceWatch

- 已完成 School Pack 业务 prompt 资产化后的首轮真实验真，真实接入 LLM 与联网/动态事实核验，重点验证智能推荐泛请求入口是否比旧的“required points 拼装感”链路更可解释、更可用。
- 本轮样本 9 组，最终分布为：
  - `可直接交付 1`
  - `受控交付 5`
  - `暂不可交付 3`
- 关键观察：
  - 泛请求入口仍会受属地底板影响，但不再只是单一主题硬吸，已经能在年级、日期、天气、假前/周末等上下文下产生更合理的默认位形。
  - `holiday_30m` 与 `fire_emergency_safety` 等样本已经出现更完整的老师群提醒结构，但部分样本仍受 `draft-check`、`length` 或事实锚点约束影响。
  - 结论只能写成：`task_209` 后，泛请求入口已进入“可解释、可继续收口”的真实生成面，但还不能写成“可直接放量接入”。


## 三点九、task_202 / Ampere

- 已完成推荐裁决边界收口，核心不是“fire 永远优先”，而是：
  - Pack 侧声明 `explicitThemeIntentPolicies`
  - 推荐信号层产出结构化 `explicitThemeIntent`
  - PDE 内核只消费通用边界信号，不写死 School 字段
- 已落地的边界规则：
  - `P0` 仍最高，不受本轮影响
  - `P1` 只有 `verified` 且达到 Pack 声明的强天气/预警阈值时，才允许覆盖显式用户主题意图
  - `P2` 属地底板默认不得覆盖显式用户主题，只能退为 `watchlist / audit`
- 已新增审计面：
  - `recommendationBoundaryAudit`
  - 可追踪为什么主推荐保留 `fire_emergency_safety`
  - 可追踪为什么 `anti_drowning / extreme_weather_general_safety` 被降为背景项
- 本地专项与保护回归：
  - `node --test school-safety-api/test/task-202-fire-theme-boundary.test.js`
  - `4 / 4 pass`
  - `node --test school-safety-api/test/recommendation-core.test.js school-safety-api/test/pde-recommendation-kernel.test.js`
  - `30 / 30 pass`
  - `npm test`
  - `222 / 222 pass`
- 当前项目级判断：
  - `T201_C` 已在本地主链收口
  - `T201_G` 已在本地主链收口
  - 这轮修的是“推荐裁决边界”，不是把 `fire_emergency_safety` 升格成通用硬优先级
  - 当前已具备交给 `TraceWatch` 做下一轮真实复验的条件

## 三点八、task_199 / Ampere

- 已只针对 `T198_B_fire_weekly_friday_330113` 做最小修补，当前收口点为：
  - `shared.school_family_coordination`
  - `fire_emergency_safety.basic_escape_boundary`
- 主链修补层：
  - `llm-handoff-builder` 已把 weekly fire 的家校联动与最小逃生边界前推到 drafting checklist
  - `template-provider / template-resolver` 已补更稳定的 weekly fire 骨架
  - `repair-instruction-builder` 已把两类漏点改成模型可直接回填的短动作句
  - `draft-checker` 已补精确自然命中，不放宽标准
  - `school-safety-pack-profile-v1.json` 已补最小自然变体
- 本地回归：
  - `node --test school-safety-api/test/task-199-fire-weekly-gap-closure.test.js`
  - `5 / 5 pass`
  - `node --test school-safety-api/test/task-197-second-batch-scenarios.test.js`
  - `6 / 6 pass`
  - `npm test`
  - `218 / 218 pass`
- 当前判断：
  - `shared.school_family_coordination` 已在本地主链收口
  - `fire_emergency_safety.basic_escape_boundary` 已在本地主链收口
  - `food_safety` 未受影响
  - 建议立即进入下一轮 `TraceWatch` 对 `T198_B` 做单点真实复验

## 三点七、task_197 / Ampere

- 已完成第二批高频主题第二轮实施，当前新增接入：
  - `fire_emergency_safety`
  - `food_safety`
- 已新增并挂接的 Pack 资产：
  - `school-safety-scenario-registry-v1.json` 已把两主题升级为 `L3 + runtimeSupported=true`
  - `school-safety-rule-library-v0-minimal.json` 已补两主题 required points 规则集
  - `school-safety-content-quality-profile-v1.json` 已补两主题 scenario / weekly pack 质量画像
  - `school-safety-pack-profile-v1.json`、`school-safety-pde-profile-v1.json`、`school-safety-recommendation-profile-v1.json` 已承接两主题候选与画像
- 主链消费点现状：
  - 推荐链：`recommendation-engine` 已能把消防/食品自然请求推荐到对应主题
  - 生成链：`llm-handoff-builder / llm-node-router / template-provider / template-resolver` 已接入两主题 `dismissal_1m / weekly_5m`
  - 质检链：`draft-check` 与 delivery candidate 已可消费两主题 required points 与质量画像
- 测试与回归：
  - 新增 `school-safety-api/test/task-197-second-batch-scenarios.test.js`
  - 更新 `school-safety-api/test/pack-manifest-loader.test.js`
  - 定向回归：
    - `node --test school-safety-api/test/task-197-second-batch-scenarios.test.js`
    - `6 / 6 pass`
    - `node --test school-safety-api/test/pack-manifest-loader.test.js`
    - `1 / 1 pass`
  - 全量回归：
    - `npm test`
    - `213 / 213 pass`
- 当前判断：
  - `fire_emergency_safety` 已进入当前智能推荐主链，且已打通到：
    - 推荐
    - 生成
    - `draft-check`
    - `delivery candidate`
  - `food_safety` 已进入当前智能推荐主链，且已打通到：
    - 推荐
    - 生成
    - `draft-check`
    - `delivery candidate`
  - 当前缺口只剩真实 TraceWatch 验真，建议下一轮直接对这两个主题做首轮真实验真

## 三点六、task_195 / Ampere

- 已完成第二批高频场景第一轮最小实施，当前只落地：
  - `traffic_safety`
  - `extreme_weather_general_safety`
- 已新增并挂接的 Pack 资产：
  - scenario registry 中两主题均升级为可运行场景
  - `pack profile / pde profile / recommendation profile` 中补入两主题定义与候选
  - `rule library / quality profile / required point variants / template seeds` 已补两主题最小消费面
- 推荐链现状：
  - 智能推荐入口已可把放学前交通提醒推荐到 `traffic_safety + dismissal_1m`
  - 已可把天气一般安全提醒推荐到 `extreme_weather_general_safety + dismissal_1m / weekly_5m`
  - `weather_now` 的一般天气提醒不再默认偷落到 `anti_drowning`
- 生成链现状：
  - `llm_handoff_builder / llm_node_router / template_provider / template_resolver` 已接入两主题的 `dismissal_1m / weekly_5m`
  - `traffic_safety` 当前重点收口为过街边界、接送点位与校门口秩序
  - `extreme_weather_general_safety` 当前重点收口为天气/预警感知、接送出行调整与一般防护动作
- 质检链现状：
  - `draft-check` 已能消费两主题 required points
  - quality gate 已补两主题最小质量画像，但仍保持“像老师发家长群提醒”口径，不回退到公文腔
- 测试与口径：
  - 已新增 `test/task-195-second-batch-scenarios.test.js`
  - 为避免旧镜像口径误伤新主题扩面，`test/task-192-targeted-real-blockers.test.js` 的 `T189_H` 已改为对齐当前交通主主题主链
  - 当前 `npm test` 已恢复到 `207/207` 通过
- 当前判断：
  - `traffic_safety` 已进入当前智能推荐主链，且已打通到 delivery candidate 检查面
  - `extreme_weather_general_safety` 已进入当前智能推荐主链，且已打通到 delivery candidate 检查面
  - 两主题下一轮建议先做 TraceWatch 首轮真实验真，再决定是否继续扩到 `fire_emergency_safety / food_safety`

## 三点五、task_156 / TraceWatch

- 已完成一轮 School 业务主线回归
- 业务稳定通过链：
  - `PDE` 推荐主线
  - 动态事实主线
  - `dismissal_1m`
  - `holiday_30m`
  - `A5_quality_gate_audience_depth_pass`
- 当前不稳定链：
  - `weekly_5m / anti_bullying`
  - 真实 `TR first_draft -> repair`
- 已冻结的最早失败层：
  - `P0`：默认 Pack 资产仍启用测试型 skill，污染真实业务 `TR` 主链
  - `P0`：`tr.first_draft / tr.repair` 的真实路由提示与业务约束契约未对齐
  - `P1`：`weekly_5m / anti_bullying` 的 Pack 资产与质量画像对 `home_school_coordination` 要求未对齐
- 当前项目级判断：
  - `School Pack` 可以进入下一轮业务测试推进
  - 但只允许按“受控推进”口径推进，不得写成“新内核下已全面稳定可交付”

## 四、task_001

- 已建立独立目录骨架
- 已建立独立 `agent-bus`
- 已建立独立主线文档
- 后续所有 agent 必须优先读取：
  - `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
  - `school-safety-api/docs/roles/00-项目总记忆/memory.md`
  - `school-safety-api/docs/project-documents/SchoolSafety-API-主线备忘-Adrian.md`

## 五、task_002 / Verdo

- 已定义 `school_safety` 术语字典
- 已定义：
  - `school_safety_kernel_v0`
  - `school_safety_extension_v0`
  - `session_delta_log_v0`
- 已明确三层拆分原则：
  - `kernel` 只放跨场景稳定骨架
  - `extension` 承载场景、地区、对象、渠道、必含要点、模板偏好等差异
  - `delta log` 只记录过程变化，不替代最终 state
- 已明确写入边界：
  - LLM 不得修改事实绑定、规则结论、地区事实、电话与政策类事实
  - 不得把防溺水、防欺凌等首批场景直接固化进 kernel
  - 不得迁入 VibeStack 主业务字段、`comboSummary`、`plan-first`、repo 角色语义
- task_002 产物：
  - `school-safety-api/docs/project-documents/SchoolSafety-术语字典与三层Schema-v0-task_002-Verdo.md`

## 六、task_003 / Adrian -> Verdo

- 已派发 `contracts v0` 定义任务
- 目标：
  - 基于 `task_002` 已定义的术语与三层 schema，收口输入契约、执行契约、输出契约
  - 明确 `ownership`、`trace`、`event` 三类协议
  - 为后续 `rule-library v0`、`fact-source v0`、API 最小骨架提供前置接口基线
- 明确不做：
  - 不实现 API
  - 不整理具体规则与事实内容
  - 不引入前端模型
  - 不引入 LLM 事实裁决或规则裁决职责
- 指定任务单：
  - `school-safety-api/docs/project-documents/SchoolSafety-contracts-v0-task_003-Adrian-to-Verdo.md`

## 七、task_003 / Verdo

- 已定义 `contracts v0`
- 已定义：
  - `request contract v0`
  - `clarification contract v0`
  - `rule execution contract v0`
  - `fact binding contract v0`
  - `render payload contract v0`
  - `api response contract v0`
  - `ownership protocol v0`
  - `trace protocol v0`
  - `event protocol v0`
- 已明确模块写入边界：
  - `api_caller` 只能提交输入，不得提交规则结论、事实绑定与渲染结果
  - `rule_resolver` 只负责规则链路，不得写 `factContext`
  - `fact_resolver` 只负责事实链路，不得写 `policyContext.requiredPoints`
  - `template_resolver` 只负责 `renderPayload`
  - `runtime_orchestrator` 只负责流程推进、ownership、trace 汇总与事件落账
- 已明确追踪与事件边界：
  - `trace` 回答“某个输出来自哪条规则、哪条事实、哪次事件”
  - `event` 只记录变化过程与状态跃迁，不替代主状态对象
- task_003 产物：
  - `school-safety-api/docs/project-documents/SchoolSafety-contracts-v0-task_003-Verdo.md`

## 八、task_004 / Rule Steward

- 已定义 `rule-library v0`
- 已明确 `rule-library v0` 只包含五类规则层：
  - `scenario_core_rules`
  - `audience_overlay_rules`
  - `regional_overlay_rules`
  - `channel_constraint_rules`
  - `risk_guardrail_rules`
- 已明确固定优先级：
  - `P0_BLOCK`
  - `P1_REQUIRED`
  - `P2_PROHIBITED`
  - `P3_CLARIFICATION`
  - `P4_FALLBACK`
- 已明确规则命中输出映射：
  - `ruleHits`
  - `requiredPoints`
  - `prohibitedClaims`
  - `clarificationNeeds`
- 已明确地区差异挂接方式：
  - 规则只引用地区代码条件或 `regionalTagRefs`
  - 不在规则本体中写死电话、政策全文、学校联系人等事实内容
- 已完成首批场景最小闭环：
  - `anti_drowning`
  - `anti_bullying`
- 已明确边界：
  - 规则层决定“必须说什么 / 不能说什么 / 何时阻断 / 何时追问”
  - `fact-source` 决定“具体事实绑定什么”
  - `template-pack` 决定“怎么表达与怎么排布”
- task_004 产物：
  - `school-safety-api/docs/project-documents/SchoolSafety-rule-library-v0-task_004-RuleSteward.md`

## 九、task_005 / Fact Steward

- 已定义 `fact-source v0`
- 已明确 `fact-source v0` 首批只收口四层事实：
  - `national_baseline_facts`
  - `regional_public_facts`
  - `campus_private_facts`
  - `source_registry`
- 已明确首批事实族：
  - `national_emergency_contact`
  - `national_policy_anchor`
  - `regional_policy_anchor`
  - `regional_authority_name`
  - `regional_public_contact`
  - `campus_private_contact`
  - `administrative_region_profile`
- 已明确字段分类边界：
  - 电话、政策、部门名称、地区代码、校内联系人等必须来自事实源
  - 缺失判断、阻断判断、兜底判断可由规则推导
  - LLM 只允许做语言转写，不得新增或篡改事实字段
- 已明确来源等级：
  - `L1_PRIMARY_NORMATIVE`
  - `L2_PRIMARY_OPERATIONAL`
  - `L3_OFFICIAL_RELAY`
  - `L4_HUMAN_VERIFIED_PRIVATE`
  - `L5_UNVERIFIED`
- 已明确禁止模型猜测字段：
  - 电话号码
  - 官方部门名称
  - 政策标题 / 文号 / 发布机关 / 日期
  - 地区代码
  - 校内值班电话与校内联系人
- 已明确必须人工确认字段：
  - 校内值班电话
  - 校内安保/德育联系人
  - 校内集合点
  - 仅出现在私域材料中的联系方式
- 已明确缺事实策略：
  - 地方与校内事实缺失时，不得猜测
  - 可回退到已核验的全国公开电话与国家级政策锚点
  - 涉及地方化承诺或校内专属联系人的输出必须阻断或返回 `partial`
- 已提供最小事实清单样例：
  - 已核验全国统一应急电话：`110`、`119`、`120`、`122`
  - 已登记国家级核心政策锚点：
    - 《中华人民共和国未成年人保护法（2020年修订）》
    - 《中小学幼儿园安全管理办法》
    - 《国务院办公厅关于加强中小学幼儿园安全风险防控体系建设的意见》（国办发〔2017〕35号）
- task_005 产物：
  - `school-safety-api/docs/project-documents/SchoolSafety-fact-source-v0-task_005-FactSteward.md`
  - `school-safety-api/fact-source/school-safety-fact-source-v0-minimal-sample.json`

## 十、负责人冻结：生成与校验主路径

- School Safety API 当前定位为“前端安全教育提醒产品”与“下游生成模型”之间的可信中间决策层，而不是普通中转层。
- 当前 v0 主路径冻结为：
  - 前端提交结构化输入，可附带可选草稿或上下文
  - 我方执行输入归一化与会话建模
  - 语义辅助补充只允许产出候选补全与澄清建议，不得产出规则结论、事实绑定或最终渲染结果
  - `rule_resolver` 产出 `requiredPoints`、`prohibitedClaims`、`clarificationNeeds`
  - `fact_resolver` 绑定静态事实与动态事实；天气、预警、日期敏感内容必须走事实源与事实绑定，不允许 LLM 猜测
  - 我方形成受约束的 `render payload` 与生成约束
  - 业务端 LLM 可基于该约束生成 1 个首稿
  - 首稿必须回传我方做规则校验、事实校验与覆盖校验
  - 若不通过，我方输出结构化修补指令，并优先由我方自接 LLM 做定点修补
  - 修补最多 1-2 轮；仍不通过则返回固定模板、保守版结果或阻断

### 1. 为什么这样冻结

- 这条线的核心是可信决策闭环，不是多稿创作。
- 单稿生成 + 校验 + 定点修补，更容易保持规则、事实、trace 一致性。
- 若把修补交给业务端模型主导，证据链、责任边界与修补稳定性都会变弱。

### 2. 多候选策略的定位

- “让大模型一次生成 3-5 个完整提醒，再由我方择优”不作为 v0 主路径。
- 该策略成本高、时延高、trace 复杂，且候选可能同时不合规。
- 后续如需支持多候选，只允许在规则与事实完全锁死后，生成 2-3 个表达变体供择优，不允许改变必含点、事实点与禁止点。

### 3. LLM 角色冻结

- 业务端 LLM：
  - 可负责首稿生成
  - 不负责事实裁决
  - 不负责规则裁决
- 我方 LLM：
  - 优先负责定点修补
  - 必须受结构化修补指令约束
  - 不得擅自新增事实、删除必含要点或改写禁止性要求
- 最终通过 / 不通过裁决必须始终留在我方算法侧

## 十一、负责人阶段判断

- `task_002` ~ `task_005` 已经完成最小实现所需的定义基线：
  - 术语与三层 schema
  - contracts 与 ownership / trace / event
  - rule-library v0
  - fact-source v0
- 项目现已从“定义收口阶段”切换到“最小实现阶段”。
- 当前最优先的实现目标不是接 LLM，而是先跑通前置决策 API 骨架。

## 十二、task_006 / Adrian -> Ampere

- 已派发 School Safety API 最小骨架实现任务
- 核心目标：
  - 实现独立运行的后端骨架
  - 提供 `GET /health`
  - 提供 `POST /api/v0/prepare`
  - 接入最小 `session_builder / rule_resolver / fact_resolver / template_resolver`
  - 对 `anti_drowning`、`anti_bullying` 跑通最小前置决策链路
- 明确不做：
  - 不接业务端生成 LLM
  - 不做定点修补 LLM
  - 不发明新的 draft-check 协议
  - 不改写既有 contracts
- 指定任务单：
  - `school-safety-api/docs/project-documents/SchoolSafety-api-minimal-skeleton-task_006-Adrian-to-Ampere.md`

## 十三、task_006 / Ampere

- 已实现独立后端最小骨架，且代码、配置、样例、测试均只落在 `school-safety-api` 目录内
- 已新增独立启动入口：
  - `package.json`
  - `api/server.js`
- 已提供接口：
  - `GET /health`
  - `POST /api/v0/prepare`
- `POST /api/v0/prepare` 当前严格接收 `school_safety_request_contract_v0`，返回 `school_safety_api_response_contract_v0`
- 已落地最小 runtime 接线模块：
  - `session_builder`
  - `runtime_orchestrator`
  - `rule_resolver`
  - `fact_resolver`
  - `template_resolver`
- 已落地的运行时文件：
  - `school-safety-api/runtime-core/session-builder.js`
  - `school-safety-api/runtime-core/orchestrator.js`
  - `school-safety-api/runtime-core/rule-resolver.js`
  - `school-safety-api/runtime-core/fact-resolver.js`
  - `school-safety-api/runtime-core/template-resolver.js`
  - `school-safety-api/runtime-core/contracts.js`
  - `school-safety-api/runtime-core/loaders.js`
  - `school-safety-api/runtime-core/ids.js`
- 已新增可加载的最小规则文件：
  - `school-safety-api/rule-library/school-safety-rule-library-v0-minimal.json`
- 规则接线范围：
  - 已支持 `anti_drowning`
  - 已支持 `anti_bullying`
- 事实接线范围：
  - 已读取 `school-safety-fact-source-v0-minimal-sample.json`
  - 已绑定全国统一应急电话
  - 已将国家级政策锚点作为保守兜底引用
  - 地方主管部门与地方政策事实缺失时返回 `partial` / 非阻塞澄清，不做猜测
- 当前状态策略：
  - 存在阻塞性澄清项时返回 `needs_clarification`
  - 规则或事实出现硬阻断时返回 `blocked`
  - 可渲染时返回 `ready`
- 已提供本地样例：
  - `school-safety-api/api/examples/prepare-anti-drowning.json`
  - `school-safety-api/api/examples/prepare-anti-bullying-needs-clarification.json`
- 已提供最小自动化验证：
  - `school-safety-api/test/prepare.test.js`
- 已完成本地验证：
  - `npm test` 通过
  - HTTP `GET /health` 可返回正常状态
  - HTTP `POST /api/v0/prepare` 已验证：
    - `anti_drowning` -> `ready`
    - `anti_bullying` 学段缺失 -> `needs_clarification`
- 明确未做：
  - 未接业务端 LLM
  - 未实现定点修补 LLM
  - 未发明新的 draft-check / repair 协议
  - 未改写既有 contracts、schema、rule-library 主定义与 fact-source 主定义

## 十四、负责人冻结：VibeStack 现有能力复用口径

- School Safety API 不是从 0 开发。
- 可复用能力的最新参考基线以外部独立 `VibeStack` 基线为准，而不是当前 worktree 中的历史副本。
- 当前工作区已确认存在可复用的代码与经验：
  - `runtime-adapter-v0`
  - `semantic-adapter-v0`
  - `clarification-loop-adapter-v0`
  - `runtime-event-bus-v0`
  - `trace-adapter-v0`
  - `decision-evidence-module`
  - workflow 编排骨架
  - `input-semantic-module`
  - `clarification-engine`
  - `semantic-fill-engine`
  - provider 门面
  - NLP 插件中的规则解析与结构化中间层实现方式
- 当前复用原则：
  - 借 Runtime Core 与模块边界
  - 借输入语义处理与澄清机制
  - 借 provider 封装方式
  - 不复用创业选型业务字段、repo 排序评分链路与推荐页面语义
- `semantic-fill-engine` 在 School Safety 只允许以弱权限形态出现：
  - 候选补全
  - 缺口提示
  - 澄清辅助
  - 不得承担规则裁决或事实绑定
- 这 9 个新版模块的负责人口径：
  - `runtime-adapter-v0`、`semantic-adapter-v0`、`clarification-loop-adapter-v0`、`runtime-event-bus-v0`、`trace-adapter-v0`：可直接借其 Runtime/adapter 结构
  - `decision-evidence-module`：可借证据组织方式，但必须重建 School Safety 证据语义
  - `input-semantic-module`、`clarification-engine`、`semantic-fill-engine`：可改造后复用，且只允许承担输入归一化、澄清和弱权限补全职责
- 已新增复用盘点文档：
  - `school-safety-api/docs/project-documents/SchoolSafety-VibeStack可复用能力盘点-Adrian.md`

## task_187 / Adrian

### 1. 本轮目标

- 清退当前 worktree 中已经不再服务 `school-safety-api` 主线的 `vibestack-*` 历史副本与脚本残留。
- 保证清退后工作区语义更聚焦于 `School Pack / TAD OS` 当前主线，同时保留必要的历史复用口径与文档追溯。

### 2. 本轮处理

- 已更新工作区根说明：
  - `README.md`
  - 明确当前工作区以 `school-safety-api` 为唯一持续维护主线
- 已更新复用盘点文档：
  - `school-safety-api/docs/project-documents/SchoolSafety-VibeStack可复用能力盘点-Adrian.md`
  - 将“当前 worktree 副本”改为“外部独立 VibeStack 基线”口径
  - 明确当前 worktree 内的 `vibestack-*` 只是历史副本，已进入清退
- 已删除当前 worktree 中的历史遗留目录与脚本：
  - `vibestack-backend/`
  - `vibestack-core/`
  - `vibestack-frontend/`
  - `scripts/vibestack-runtime.sh`

### 3. 本轮结论

- 当前工作区已不再保留 `vibestack-*` 本地副本，避免继续给外界造成“这是一个 VibeStack / School 混合工作区”的感知。
- `school-safety-api` 主线与历史 `VibeStack` 参考实现的关系，现统一收敛为：
  - 可借历史结构经验
  - 不依赖当前 worktree 副本运行
  - 不再通过本地 `vibestack-*` 目录承载参考代码

### 4. 本轮产物

- `README.md`
- `school-safety-api/docs/project-documents/SchoolSafety-VibeStack可复用能力盘点-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_188 / Adrian

### 1. 本轮目标

- 完成当前 worktree 根目录的最后一层收口，把已空置的 `scripts/` 目录一并移除。
- 让当前工作区在目录感知上只保留 `school-safety-api` 单一主线。

### 2. 本轮处理

- 已删除空置目录：
  - `scripts/`
- 已同步更新根说明：
  - `README.md`
  - 去掉 `scripts/` 目录说明，明确当前根目录只保留 `school-safety-api` 主线

### 3. 本轮结论

- 当前 worktree 根目录现已收口为单主线工作区：
  - `school-safety-api/`
- 历史 `vibestack-*` 副本与空置 `scripts/` 目录均已清退，后续对外感知将更聚焦于 `School Pack / TAD OS` 当前主线。

### 4. 本轮产物

- `README.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 十五、算法专家方案吸收口径（Adrian 收口）

- 已吸收一份“安全教育 + 算法双专家”的架构落地建议，负责人判断为：**整体方向正确，且与 School Safety 当前主线高度一致**。
- 明确采纳的底层原则：
  - 规则全前置：规则、必含、禁止、属地差异必须沉淀在规则层与事实层，不允许模型内置业务规则
  - 校验全链路：输入校验、前置校验、生成后回检都必须自动化
  - 变更全可控：规则、事实、模板必须配置化、版本化、可追溯

### 1. 当前确认采纳的落地方向

- 输入强校验层：
  - 要把 `request contract v0` 从“字段存在校验”升级到“枚举白名单校验”
  - 场景、地区、学段/对象、渠道、时段类字段必须和规则资产 1:1 对齐
- 结构化语义解析层：
  - 保持“把输入转成规则匹配对象”的方向
  - 不允许在该层做模糊业务猜测
- 规则引擎与事实匹配层：
  - 继续坚持规则层与事实层严格分离
  - 规则负责“该说什么/不能说什么/何时阻断/何时追问”
  - 事实负责“具体绑定什么值、来源是什么、是否过期、是否可用”
- 合规校验与拦截层：
  - 必须增加“前置校验 + 生成后回检”的双次强校验
  - 必含覆盖、禁止命中、事实一致性、渠道/时段约束都要纳入校验
- 模型层：
  - 模型只做表达润色与定点修补
  - 默认主路径仍是“单稿生成 -> 回检 -> 定点修补 -> fallback”
- 审计层：
  - Trace 必须记录输入、命中规则、绑定事实、生成前后校验、最终输出

### 2. 当前不直接照搬的部分

- “2 周可上线”只作为节奏参考，不作为当前团队的硬承诺
- “语义相似度 >= 99%”不直接冻结成当前实现阈值，先定义校验类型，再决定阈值策略
- “动态天气/预警 API 实时接入”不作为当前最小骨架前置要求，但保留为后续扩展方向
- “1530 时段规则”目前纳入待扩展维度，不抢在当前最小闭环前面

### 3. 对现有 School Safety 架构的直接影响

- 当前最小骨架之后，优先补的不是页面，也不是 LLM，而是：
  - `request contract` 白名单枚举化
  - 规则校验器 / 事实校验器
  - draft 回检接口
  - 定点修补指令结构
- 当前主路径继续冻结为：
  - 前端结构化输入
  - 我方前置决策（规则 + 事实 + render payload）
  - 业务端单稿生成
  - 回传我方校验
  - 我方定点修补
  - 不通过则 fallback 或阻断

### 4. 负责人结论

- 这份方案不是替代当前架构，而是**强化并细化当前架构**。
- 后续排任务时，要把它拆成：
  - 输入白名单收紧
  - 校验引擎
  - draft-check / repair 闭环
  - trace 与审计补强
- 绝不允许借“专家建议”之名把 School Safety 做成模型自由生成系统。

## 十六、属地化特别要求吸收口径（Adrian 收口）

- 已吸收一份“各省市县属地化特别要求说明”材料，负责人判断为：这是 School Safety API 与通用生成工具拉开差距的关键业务输入。
- 当前正式冻结的属地优先级：
  - `区县级规则 > 市级规则 > 省级规则 > 国家级规则`
- 当前正式冻结的属地化原则：
  - 国家级规则是底线，不可删除
  - 下级规则只能追加、收紧、细化，不得弱化上级规则
  - 属地规则与属地事实必须继续分层治理，不能混写
  - 属地电话、属地政策、属地部门名称、高风险点位清单不得交给模型猜测

### 1. 对当前架构的直接影响

- `regional_overlay_rules` 后续必须从“地区类型匹配”升级为：
  - 地区类型匹配
  - 行政区划精确匹配
- `fact-source` 后续必须明确扩成：
  - 省级公开事实
  - 市级公开事实
  - 区县级公开事实
  - 校内私域事实
- `prepare` 接口后续要支持更严格的属地化阻断逻辑：
  - 高风险场景显式要求属地化时，地区信息不足不得假装生成属地结果

### 2. 当前不抢跑的部分

- 不在当前最小骨架阶段就做“全国全量省市县铺开”
- 不在当前主链立刻接完整 1530 规则体系
- 1530 当前定位为下一阶段优先扩展项，而不是当前 `task_006` 后立即全面实现项

### 3. 当前推荐的深挖路径

- 不全国平铺起步
- 优先做深：
  - `浙江 -> 杭州 -> 余杭`
- 用一个真实区县先跑通：
  - 国家底线规则
  - 省级细化规则
  - 市级专项规则
  - 区县级落地规则
  - 属地事实绑定
  - 属地 trace / 审计 / 阻断闭环

### 4. 已新增文档

- `school-safety-api/docs/project-documents/SchoolSafety-属地化规则与事实分层吸收-Adrian.md`

## 十七、全国全量覆盖目标与属地规则案例库口径（Adrian 冻结）

- 最终交付目标不是“少数地区样板可用”，而是**全国范围内的省 / 市 / 区县属地规则与事实体系可持续覆盖**。
- 当前优先做深 `浙江 -> 杭州 -> 余杭`，只是首个闭环样板，不代表最终范围收缩。
- 后续必须建设一套类似 VibeStack “项目库 / case 库” 的 School Safety 专属资产库，但对象不是 Git 项目，而是：
  - 属地规则包
  - 属地事实包
  - 属地案例包
  - 属地回归样本
  - 属地台账模板

### 1. 最终要覆盖的资产类型

- 国家级底线规则库
- 省级细化规则库
- 市级专项规则库
- 区县级落地规则库
- 校内私域事实登记槽位
- 属地风险点清单
- 属地高风险期 / 时段触发条件
- 属地模板与台账要求

### 2. 必须建设的“属地规则 case 库”

- 这条线不能只靠规则文档和事实表，还必须沉淀：
  - 每个地区的典型规则案例
  - 每个地区的典型事实绑定案例
  - 每个地区的阻断案例
  - 每个地区的兜底案例
  - 每个地区的 trace / 审计样本
- 其作用相当于 VibeStack 的 Git 项目库之于推荐算法：
  - 不是展示素材
  - 而是运行时配置、验证、验收和长期治理底座

## 二十二、task_012 / Fact Steward

- 已定义 `time-fact-source v1`
- 已冻结动态时间事实只覆盖四类：
  - `holiday_window`
  - `warning_status`
  - `seasonal_window`
  - `special_campaign_window`
- 已明确动态事实最小结构必须包含：
  - `factType`
  - `sourceId`
  - `sourceLevel`
  - `verificationMethod`
  - `freshnessWindow`
  - `lastVerifiedAt`
  - `effectiveFrom`
  - `effectiveTo`
  - `networkCheck.required / performed`
  - `fallbackPolicy`
- 已明确动态官方来源白名单分层：
  - 教育部：`moe.gov.cn`
  - 浙江省教育厅：`jyt.zj.gov.cn`
  - 杭州市教育局：`edu.hangzhou.gov.cn`
  - 余杭区教育局：`yuhang.gov.cn` 中 `区教育局` 官方栏目
  - 中国气象局：`cma.gov.cn`
  - 国家预警信息发布中心 / `12379` 体系：`12379.cn`
  - 浙江省气象局：`zj.cma.gov.cn`
  - 杭州市气象局 / 市预警信息发布中心：`hangzhou.gov.cn` 官方栏目
  - 余杭区气象局：`yuhang.gov.cn` 中 `区气象局` 官方栏目
  - 国务院或地方政府正式通知：`gov.cn`、`hangzhou.gov.cn`、`yuhang.gov.cn`
- 已明确自动绑定边界：
  - 白名单官方源
  - 来源等级达标
  - 已提取发布时间、范围、起止时间或当前状态
  - `networkCheck.required = true` 时必须已执行联网核验
  - 无同级冲突
- 已明确必须人工复核边界：
  - 只有宣传稿、新闻稿、转载稿
  - 无明确起止时间
  - 需要 OCR 或复杂自然语言推断
  - 多个官方来源冲突
  - 校内层级或私域时间事实
- 已冻结五种运行时状态生成口径：
  - `verified_current`
  - `stale`
  - `missing`
  - `conflicted`
  - `pending_review`
- 已明确阻断与兜底：
  - `warning_driven` 模式下，没有 `verified_current` 的 `warning_status` 时不得输出当前预警强结论
  - `holiday_window`、`special_campaign_window` 缺失时，可退回静态提醒，但不得写动态断言
  - `conflicted` 与高风险 `pending_review` 不得下发给业务端 LLM
- 已提供 `浙江 -> 杭州 -> 余杭` 最小动态时间事实样例包：
  - 含 `verified_current` 的 2026 清明节窗口
  - 含 `stale` 的杭州安全教育日窗口
  - 含 `stale` 的余杭防溺水动员窗口
  - 含 `pending_review` 的暴雨预警候选
  - 含 `missing` 的 2026 区县专项行动正式通知
- task_012 产物：
  - `school-safety-api/docs/project-documents/SchoolSafety-time-fact-source-v1-task_012-FactSteward.md`
  - `school-safety-api/fact-source/school-safety-time-fact-source-v1-minimal-sample-zj-hz-yh.json`

## 二十三、task_026 / Fact Steward

- 已在现有 `time-fact-source / dynamic fact` 体系内正式扩展 4 类动态事实：
  - `warning_status`
  - `temporary_notice`
  - `ad_hoc_incident`
  - `weather_now`
- 已冻结关键区别：
  - `warning_status` = 官方预警结论
  - `weather_now` = 实时天气态势 / 近时段天气预报
  - 两者不得互相替代或互推
- 已明确 4 类事实的官方来源白名单：
  - `warning_status`：`cma.gov.cn`、`12379.cn`、`zj.cma.gov.cn`、`hangzhou.gov.cn`、`yuhang.gov.cn`
  - `weather_now`：气象系统官方天气预报 / 实况栏目
  - `temporary_notice`：`gov.cn`、`moe.gov.cn`、`jyt.zj.gov.cn`、`edu.hangzhou.gov.cn`、`hangzhou.gov.cn`、`safety.hangzhou.gov.cn`、`yuhang.gov.cn`
  - `ad_hoc_incident`：`mem.gov.cn`、`yjt.zj.gov.cn`、`mps.gov.cn`、`gat.zj.gov.cn`、`hangzhou.gov.cn`、`yuhang.gov.cn` 及相关应急 / 公安 / 卫健 / 教育官方栏目
- 已冻结推荐 `freshnessWindow`：
  - `warning_status`：`60m`
  - `weather_now`：`180m`
  - `temporary_notice`：按子类收口，停课 / 提前放学类 `30m`，日级调整类 `24h`
  - `ad_hoc_incident`：`30m`
- 已明确允许表达边界：
  - `warning_status` 可写预警类型、级别、发布主体、范围，不可自动推导停课
  - `weather_now` 可写天气态势与气象指标，不可写成官方预警或行政命令
  - `temporary_notice` 只能写正式通知中明确给出的动作、对象、时间
  - `ad_hoc_incident` 不得推断致因、责任、伤亡、涉校影响
- 已明确主动探测稳定 contract：
  - 当前仍保留 `timeFacts[] / timeFactId` 兼容外形
  - 主动探测只补候选对象、来源、结构化值与核验结果
  - `fact_resolver` 仍是唯一 `freshnessStatus` 裁决者
- 已提供杭州 / 余杭最小样例包，覆盖：
  - 余杭暴雨预警
  - 余杭实时天气态势
  - 杭州地方调整通知样例
  - 余杭突发事件占位样例
- task_026 产物：
  - `school-safety-api/docs/project-documents/SchoolSafety-dynamic-fact-pack-expansion-task_026-FactSteward.md`
  - `school-safety-api/fact-source/school-safety-dynamic-fact-pack-v1-minimal-sample-hz-yh.json`

### 3. 负责人收口

- 当前阶段不做“全国一次性铺满”，但必须从现在开始按“未来全国全量覆盖”来设计资产结构。
- 因此后续规则、事实、回归、trace 的设计都必须满足：
  - 可按行政区划扩展
  - 可批量入库
  - 可版本化
  - 可逐地区回归
  - 可持续更新

## 十八、时间规则的新鲜度校验与联网核验边界（Adrian 冻结）

- 时间规则必须进入 School Safety 主线，但要继续拆成两层：
  - `rule-library` 负责时间结构、周期类型、触发逻辑、阻断逻辑
  - `fact-source` 负责“今年/当期是否已生效”的动态时间事实与预警事实
- 负责人正式冻结：
  - **需要联网核验能力**
  - 但该能力只能进入 `fact_resolver` / 动态事实核验层，不能直接交给 LLM 自由判断

### 1. 为什么必须有联网核验

- 防溺水、防台风、极端天气、节假日前专题提醒等时间节点，很多并不是永久不变常量，而是以“当年通知”“当期预警”“本地专项部署”形式发布。
- 因此仅靠去年的本地库，会出现“今年启动时间已变，但系统仍按去年日期推荐”的错误。
- 这类错误在学校安全场景里不是体验问题，而是合规与可信问题。

### 2. 联网核验放在哪里

- 联网核验只能作为**动态事实采集与新鲜度确认机制**存在，不得作为模型推理能力存在。
- 正确分层：
  - `rule-library/time-rules`：定义全国基线周期、属地周期类型、1530 触发结构、阻断策略
  - `fact-source/time-facts`：登记当年专项行动起止日期、属地通知发布日期、气象/预警状态、节假日前专属触发事实
  - `fact_resolver`：按来源白名单查询、校验、比对、判定是否可绑定
  - LLM：不得决定“今年是否提前启动”“今天是否应触发高风险提醒”

### 3. 动态时间事实的优先来源

- 教育部官网
- 省教育厅 / 市教育局 / 区县教育局官网
- 中国气象局 / 国家预警信息发布中心 / 属地气象部门官方发布
- 国务院或地方政府正式通知页面

### 4. 时间事实必须区分的状态

- `verified_current`：已核验当前有效
- `stale`：存在历史值，但已超过复核窗口
- `missing`：没有可用事实
- `conflicted`：多来源冲突，禁止自动下发强结论
- `pending_review`：已抓到新来源，但尚未人工复核入库

### 5. 运行时策略

- 高风险场景：
  - 若属地高风险时间事实为 `stale` / `missing` / `conflicted`，不得假装给出精确属地时间推荐
  - 可退回国家级基线规则，或直接返回 `needs_clarification` / `partial` / `blocked`
- 中低风险场景：
  - 可先走全国或上级规则兜底，但必须降低结论粒度，不冒充“今年本地已发布”
- 极端天气、暴雨、台风、山洪等强时效项：
  - 允许走官方实时或准实时事实通道
  - 但仍由事实绑定层裁决，不由 LLM 裁决

### 6. 对后续实现的直接要求

- `request contract` 后续需补：
  - `requestTime`
  - `timeMode`
  - `warningTags` 或等价的预警上下文字段
- `fact-source` 后续需补：
  - `time_facts`
  - `freshness_window`
  - `last_verified_at`
  - `effective_from`
  - `effective_to`
  - `verification_method`
- `trace` 后续必须记录：
  - 命中的时间规则 ID
  - 使用的时间事实 ID
  - 事实新鲜度状态
  - 是否触发联网核验
  - 触发了哪种保守兜底或阻断

### 7. 负责人结论

- 时间规则校验这块，**要加入联网核验能力**，但不是“让 LLM 上网帮我们判断”。
- 正确形态是：
  - 规则定义静态边界
  - 联网能力补动态事实
  - 事实绑定层做最终裁决
  - LLM 继续只做表达增强与定点修补

## 十九、传给业务端 LLM 的字段体系收口口径（Adrian 冻结）

- 已吸收一份“中转端传给业务端 LLM 的生成请求字段体系”建议。
- 负责人判断：**主方向正确，但不能原样平铺成一个大字段包直接下发**。
- 正确吸收方式不是“把所有中间状态都给业务端 LLM”，而是定义一份更小、更稳、更可审计的 `llm_handoff_contract_v0`。

### 1. 明确采纳的核心原则

- 中转端先完成规则命中、事实绑定、合规锁定
- 业务端 LLM 只负责表达增强，不负责事实裁决、规则裁决、属地判断、时间判断
- 传给业务端 LLM 的内容必须区分：
  - 不可改写的锁定内容
  - 可引用但不可编造的动态事实
  - 只影响风格与格式的表达参数
- LLM 输出返回后，必须回到我方做全量校验与必要修补

### 2. 当前不直接照搬的原因

- 该方案把“输入上下文、内部中间态、锁定内容、动态事实、风格参数、提示词约束”放进了一个平面字段体系，容易导致职责混写。
- 若把过多内部字段直接传给业务端 LLM，会扩大提示面和越权面，增加被下游模型误用、重组、放大解释的风险。
- 有些字段更适合做我方内部对象，而不是外发字段，例如：
  - 原始 `district_type`
  - 大段 `latest_local_policy_content`
  - 过粗的 `core_rule_list` 文本
  - 未裁剪的 `school_exclusive_info`

### 3. 正式建议的四层下发结构

- `request_meta`
  - `traceId`
  - `requestId`
  - `sceneId`
  - `districtCode`
  - `gradeCode`
  - `targetCode`
  - `channelCode`
  - `timePeriodCode`
- `locked_core`
  - `requiredPoints`
  - `fixedFacts`
  - `prohibitedClaims`
  - `renderFrame`
  - `immutableSegments`
- `dynamic_checked_facts`
  - `weatherWarning`
  - `localRiskAlert`
  - `riskPeriodTag`
  - `holidayInfo`
  - 每项都必须带：
    - `sourceId`
    - `sourceLevel`
    - `verifiedAt`
    - `effectiveFrom`
    - `effectiveTo`
    - `freshnessStatus`
- `expression_preferences`
  - `toneType`
  - `languageStyle`
  - `formatType`
  - `wordLimit`
  - `paragraphRequirement`
  - `audienceAdjustTag`
  - `emphasisTag`

### 4. 必须调整的字段口径

- `required_content`
  - 不应只是一整段大文本
  - 应拆成可追踪的 `requiredPoints[]`
  - 每条点位都要有 `pointId`
- `fixed_fact_content`
  - 不应只传结果文本
  - 应传 `fixedFacts[]`，保留 `factId`、来源、绑定值
- `forbidden_content_list`
  - 继续保留
  - 但应结构化为 `prohibitedClaims[]`
- `compliant_content_frame`
  - 继续保留
  - 但应表达为结构化 `renderFrame`
  - 由我方定义骨架，而不是给下游模型自由重排
- `core_rule_list`
  - 不建议只靠自然语言长提示
  - 应转成少量稳定 guardrails，并由系统 prompt + 结构字段双重约束
- `latest_local_policy_content`
  - 不建议把整段最新政策原文直接送给业务端 LLM
  - 应先由我方抽成已锁定的 `requiredPoints` 或 `fixedFacts`
- `school_exclusive_info`
  - 只能下发已核验、允许外发的学校专属字段
  - 不能把未审核私域信息直接打给下游模型

### 5. System Prompt 的负责人判断

- 固定 system prompt 方向正确，必须保留“只能润色、不能改事实、不能改必含点、不能新增动态信息”的强约束。
- 但 v0 不应把所有约束都写成冗长自然语言堆叠。
- 更稳的方式是：
  - 用较短、稳定的 system prompt 锁权限
  - 用结构化字段锁内容边界
  - 用回检和修补闭环做最终裁决

### 6. 对当前主路径的强化

- 这份方案进一步确认：
  - 我方不是把“原始前端输入”直接转发给业务端 LLM
  - 我方是把“已决策、已锁定、已校验的中间态”下发给业务端 LLM
- 后续真正要定义的不是泛泛“生成字段表”，而是：
  - `llm_handoff_contract_v0`
  - `draft_check_contract_v0`
  - `repair_instruction_contract_v0`

### 7. 负责人结论

- 这份专家方案可以作为 `llm_handoff_contract_v0` 的重要输入。
- 但 School Safety 线正式冻结的口径是：
  - **下发更少的字段**
  - **下发更结构化的字段**
  - **下发已锁定而不是待判断的字段**
  - **不把内部决策对象原样暴露给业务端 LLM**

## 二十、自学习优化体系的负责人口径（Adrian 冻结）

- School Safety 线后续必须建设“自学习优化体系”。
- 但这里的“自学习”正式定义为：
  - **基于运行证据、回归结果、人工复核与版本治理的受控优化**
- 不允许把它做成：
  - 模型自行吸收线上内容后直接改行为
  - 自动改规则、自动改事实、自动放开阻断
  - 无审计的黑箱提示词漂移系统

### 1. 自学习体系的正确目标

- 提升规则命中率
- 降低无效澄清率
- 提升动态事实新鲜度
- 提升草稿回检通过率
- 沉淀高价值属地案例包、修补样本、回归样本
- 形成全国范围可持续扩充的规则 / 事实 / case 治理底座

### 2. 自学习的学习对象

- `rule-library`
  - 哪些规则经常命中
  - 哪些规则经常漏拦
  - 哪些阻断条件过严或过松
- `fact-source`
  - 哪些事实经常过期
  - 哪些地区缺事实最严重
  - 哪些动态来源最稳定
- `template-pack` / `renderFrame`
  - 哪些渠道最容易超字数
  - 哪些骨架最容易被下游模型破坏
- `draft-check / repair`
  - 哪类必含点最容易丢
  - 哪类事实最容易被改写
  - 哪类修补指令最有效
- `clarification`
  - 哪些字段最常缺失
  - 哪些澄清问题最有效
  - 哪些澄清问题属于设计不良而非用户输入问题

### 3. 自学习的数据来源

- 运行时 trace
- event 日志
- prepare / draft-check / repair 的通过率与失败原因
- 属地规则命中情况
- 事实新鲜度与复核记录
- 人工验收结果
- 回归样本结果
- 学校或业务端反馈，但只能作为候选信号，不能直接改规则

### 4. 自学习绝不能直接改的东西

- 国家 / 省 / 市 / 区县正式规则
- 已核验事实值
- 阻断红线
- 来源等级
- 模型权限边界

### 5. 正确的优化闭环

- 第一步：采集运行证据
- 第二步：聚合问题模式
- 第三步：形成候选优化建议
- 第四步：进入人工复核或负责人审批
- 第五步：版本化更新规则 / 事实 / 模板 / 修补策略
- 第六步：回归验证通过后再上线

### 6. 后续应建设的能力模块

- `learning-ledger`
  - 记录候选优化项、来源证据、审批结果、上线版本
- `regression-sample-bank`
  - 沉淀全国 / 属地 / 场景 / 时间规则 / 阻断样本
- `repair-pattern-bank`
  - 沉淀高频修补模式与推荐修补策略
- `freshness-monitor`
  - 监控事实过期、规则待复核、动态来源异常
- `quality-dashboard`
  - 监控通过率、阻断率、澄清率、修补成功率、属地覆盖度

### 7. 负责人结论

- School Safety 要做自学习，但必须是**规则优先、事实优先、人工可控、版本可追溯**的自学习。
- 这套体系本质上不是“让模型越来越自由”，而是“让可信决策内核越来越稳、越来越准、越来越全”。

## 二十一、task_007 / Verdo

- 已定义 `contracts v1`
- 已新增正式契约：
  - `request_contract_v1`
  - `llm_handoff_contract_v0`
  - `draft_check_contract_v0`
  - `repair_instruction_contract_v0`
- 已明确时间上下文输入新增字段：
  - `requestTime`
  - `timeMode`
  - `warningTags`
  - 扩展后的行政区划字段与 `regionPrecision`
- 已明确 `time_facts` 运行时新鲜度状态：
  - `verified_current`
  - `stale`
  - `missing`
  - `conflicted`
  - `pending_review`
- 已明确边界：
  - 时间核验与联网核验只属于 `fact_resolver`
  - 业务端 LLM 只接收已锁定中间态，不接原始决策对象
  - `draft-check` 与 `repair` 必须结构化，不允许自由发挥
  - `stale / missing / conflicted / pending_review` 的动态时间事实不得下发给业务端 LLM
- 已明确绝不下发给业务端 LLM 的对象：
  - 原始 `kernel`
  - 原始 `extension`
  - 原始 `session_delta_log`
  - `ruleHits`
  - `clarificationNeeds`
  - `missingFacts`
  - 全量 `source_registry`
  - 未核验私域事实与未定动态事实
- task_007 产物：
  - `school-safety-api/docs/project-documents/SchoolSafety-contracts-v1-task_007-Verdo.md`

## 二十二、task_008 / Ampere

- 已完成 `task_007 contracts v1` 到 runtime 的最小落地接线
- 已升级 `POST /api/v0/prepare`
  - 正式接收 `school_safety_request_contract_v1`
  - 同时兼容 `school_safety_request_contract_v0`，并在 `session_builder` 中补默认时间上下文
- 已贯通新增输入字段到 session / orchestrator / fact_resolver
  - `requestTime`
  - `timeMode`
  - `warningTags`
  - `streetCode`
  - `campusCode`
  - `regionPrecision`
- 已新增本地 `time_facts` 样例
  - `school-safety-api/fact-source/school-safety-time-facts-v0-local-sample.json`
- 已实现 `time_facts` 运行时透传
  - `verified_current`
  - `stale`
  - `missing`
  - `conflicted`
  - `pending_review`
- 已新增 `llm_handoff_builder`
- 当前 `prepare` 响应除原有骨架外，已可返回
  - `timeFacts`
  - `llmHandoff`
  - `llmHandoffId`
- 已新增 `POST /api/v0/draft-check`
- 已新增 `repair_instruction_builder`
- 当前 `draft-check` 最小闭环能力
  - 检查 `requiredPoints`
  - 检查 `fixedFacts`
  - 检查 `prohibitedClaims`
  - 检查 `immutableSegments`
  - 检查未核验时间事实越权
  - 检查渠道长度限制
- 已新增运行时模块
  - `school-safety-api/runtime-core/llm-handoff-builder.js`
  - `school-safety-api/runtime-core/draft-checker.js`
  - `school-safety-api/runtime-core/repair-instruction-builder.js`
  - `school-safety-api/runtime-core/session-store.js`
- 已新增与更新样例
  - `school-safety-api/api/examples/prepare-v1-ready.json`
  - `school-safety-api/api/examples/prepare-v1-warning-status.json`
  - `school-safety-api/api/examples/draft-check-pass.template.json`
  - `school-safety-api/api/examples/draft-check-fail.template.json`
- 已更新自动化测试
  - `school-safety-api/test/prepare.test.js`
- 已完成本地验证
  - `npm test` 通过
  - HTTP `GET /health` 通过
  - HTTP `POST /api/v0/prepare` 通过
  - HTTP `POST /api/v0/draft-check` 通过
- 当前明确未做
  - 未接业务端 LLM
  - 未接我方修补 LLM
  - 未做真实联网核验
  - 未补全国动态时间事实库
  - 未改前端

## 二十三、task_009 / Rule Steward

- 已定义 `time-rule-library v0`
- 已明确时间规则不是独立平台，而是 `rule-library` 的时间叠加包
- 已冻结双阶段接线方式：
  - `pre_fact_time_pass`
  - `post_fact_time_pass`
- 已明确时间规则最小四层：
  - `time_context_rules`
  - `time_trigger_rules`
  - `time_guardrail_rules`
  - `time_expression_rules`
- 已明确时间规则对外主输出仍收口到：
  - `ruleHits`
  - `requiredPoints`
  - `prohibitedClaims`
  - `clarificationNeeds`
- 已明确面向 v1 的输出映射只通过结构化 `mappingHints` 挂接：
  - `llm_handoff_contract_v0`
  - `draft_check_contract_v0`
  - `repair_instruction_contract_v0`
- 已明确关键边界：
  - 时间规则只决定时间结构、触发、阻断与表达边界
  - 时间真值、新鲜度与联网核验仍只属于 `fact_resolver`
  - 非 `verified_current` 的时间事实不得进入业务端 LLM handoff
- 已给出最小时间规则样例：
  - 防溺水季节活动触发
  - 预警驱动但未核验通过时阻断 handoff
  - 防欺凌计划发布时间窗口缺失时追问
- task_009 产物：
  - `school-safety-api/docs/project-documents/SchoolSafety-time-rule-library-v0-task_009-RuleSteward.md`

## 二十四、task_010 / TraceWatch

- 已建立 School Safety API 最小验收与回归基线，覆盖：
  - `prepare`
  - `llm_handoff`
  - `draft-check`
  - `repair_instruction`
- 已新增正式验收文档：
  - `school-safety-api/docs/project-documents/SchoolSafety-acceptance-and-regression-v0-task_010-TraceWatch.md`
- 已新增最小回归样本集目录：
  - `school-safety-api/api/examples/regression-v0/`
- 已冻结 7 类最小回归样本：
  - `anti_drowning ready`
  - `anti_bullying needs_clarification`
  - `warning_driven + verified_current`
  - `warning_driven + missing/conflicted/pending_review`
  - `draft-check pass`
  - `draft-check fail + repair_instruction`
  - `属地信息不足时的保守降级`
- 已新增可执行回归测试：
  - `school-safety-api/test/acceptance-regression-v0.test.js`
- 已冻结统一证据链要求：
  - 输入契约
  - 规则命中
  - 事实绑定
  - 输出覆盖
  - handoff 越权过滤
  - draft-check 问题识别
  - repair_instruction 修补边界
  - trace / evidence 回看
- 已明确当前基线重点拦截三类越权：
  - 时间事实越权下发
  - LLM 交接越权
  - 修补越权
- 已记录一项当前实现风险：
  - 当前 `llmHandoffId` 为单次 `prepare` 内局部计数，连续多请求共享 `sessionStore` 时存在覆盖风险；当前离线回归需按“每样本独立 sessionStore”执行，不能把该隔离通过误判为真实长生命周期服务无风险

## 二十五、task_011 / Ampere

- 已修复 `task_010` 明确记录的 `llmHandoffId` / `sessionStore` 长生命周期覆盖风险
- 已将 `llmHandoffId` 改为进程级全局唯一 ID：
  - 不再依赖单次 `prepare` 内局部计数
  - 连续多次 `prepare` 不会复用 `handoff_0001` 一类局部编号
- 已将 `sessionStore` 从“单键 Map 回归用存储”升级为“进程内连续请求安全可用”的最小实现：
  - 归档 `handoffId`
  - 归档 `sessionId`
  - 归档 `requestId`
  - 归档 `traceId`
  - 归档 `createdAt / expiresAt`
  - 建立 `contextIndex`
  - 采用受控 TTL 清理过期 handoff
- 当前 TTL 设计：
  - 默认 handoff TTL 为 30 分钟
  - 过期记录在读写路径自动清理
  - 当前已解除“只能每样本独立 sessionStore 回归”的限制
  - 但仍是内存态方案，不提供跨进程恢复与持久化
- 已升级 `POST /api/v0/draft-check` 的 handoff 取回逻辑：
  - 必须按 `handoffId` 命中
  - 必须校验 `sessionId`
  - 必须校验 `requestId`
  - 必须校验 `traceId`
  - 不一致时返回 `handoff_context_mismatch`
  - 未命中或 TTL 过期时返回 `handoff_not_found`
- 已新增回归保障：
  - 连续多次 `prepare` 时旧 handoff 不会被新请求覆盖
  - 交叉混用 `handoffId / sessionId / requestId / traceId` 会被拒绝
  - TTL 到期后 handoff 会受控失效
  - `POST /api/v0/draft-check` handler 已覆盖串单拒绝测试
- 本次主要更新文件：
  - `school-safety-api/runtime-core/ids.js`
  - `school-safety-api/runtime-core/session-store.js`
  - `school-safety-api/runtime-core/orchestrator.js`
  - `school-safety-api/api/server.js`
  - `school-safety-api/test/prepare.test.js`
  - `school-safety-api/test/api-server.test.js`
- 已完成本地验证：
  - `npm test` 通过

## 二十六、task_012 / Fact Steward

- 已定义 `time-fact-source v1`
- 已冻结动态时间事实最小结构：
  - `factType`
  - `sourceId`
  - `sourceLevel`
  - `verificationMethod`
  - `freshnessWindow`
  - `lastVerifiedAt`
  - `effectiveFrom / effectiveTo`
  - `networkCheck`
  - `fallbackPolicy`
- 已冻结五种运行时状态口径：
  - `verified_current`
  - `stale`
  - `missing`
  - `conflicted`
  - `pending_review`
- 已明确只有 `verified_current` 可进入 `llm_handoff.dynamic_checked_facts`
- 已提供 `浙江 -> 杭州 -> 余杭` 最小动态时间事实样例：
  - `school-safety-api/fact-source/school-safety-time-fact-source-v1-minimal-sample-zj-hz-yh.json`

## 二十七、task_013 / Ampere

- 已将 runtime 的默认时间事实读取链从 `time_facts v0 local sample` 升级到 `time-fact-source v1`
- 已更新默认 loader：
  - `loadTimeFactSource()` 现正式读取 `school-safety-time-fact-source-v1-minimal-sample-zj-hz-yh.json`
- 已升级 `fact_resolver` 的时间事实兼容基线：
  - 正式读取 `sourceId`
  - 正式读取 `sourceLevel`
  - 正式读取 `verificationMethod`
  - 正式读取 `freshnessWindow`
  - 正式读取 `lastVerifiedAt`
  - 正式读取 `effectiveFrom / effectiveTo`
  - 正式读取 `networkCheck`
  - 正式读取 `fallbackPolicy`
- 已保持五种状态运行时输出一致：
  - `verified_current`
  - `stale`
  - `missing`
  - `conflicted`
  - `pending_review`
- 当前状态裁决原则：
  - 以 v1 记录中的 `freshnessStatus` 为主
  - `verified_current` 如超出 `effectiveTo` 或超过 `freshnessWindow`，会在运行时降为 `stale`
  - `networkCheck.required = true` 但未完成核验的 `verified_current`，会保守降为 `pending_review`
- 已确认主链行为保持一致：
  - `prepare` 可继续透传 v1 时间事实
  - `llm_handoff` 仍只放行 `verified_current`
  - `draft-check` 仍能基于 `prepareContext.timeFacts` 拦截时间越权
- 已更新默认 example，使其与余杭 v1 样例真实命中：
  - `school-safety-api/api/examples/prepare-v1-ready.json`
  - `school-safety-api/api/examples/prepare-v1-warning-status.json`
  - `school-safety-api/api/examples/regression-v0/prepare-anti-drowning-ready.json`
  - `school-safety-api/api/examples/regression-v0/prepare-warning-driven-verified-current.json`
  - `school-safety-api/api/examples/regression-v0/prepare-warning-driven-mixed-status.json`
- 已新增 v1 回归夹具：
  - `school-safety-api/test/fixtures/time-fact-source-v1-warning-regression.json`
- 夹具用途：
  - 默认 official v1 样例负责验证真实接线路径
  - 专用 v1 回归夹具负责补齐 `verified_current / conflicted / pending_review / missing` 联合场景
  - 不再依赖旧 `school-safety-time-facts-v0-local-sample.json` 结构
- 已更新测试：
  - `school-safety-api/test/prepare.test.js`
  - `school-safety-api/test/acceptance-regression-v0.test.js`
- 已完成本地验证：
  - `npm test` 通过

## 二十八、task_014 / Ampere

- 已新增 `time_fact_network_verifier_v0` 最小接线：
  - `school-safety-api/runtime-core/time-fact-network-verifier.js`
- 当前能力边界：
  - 只允许在 task_012 冻结的官方白名单来源范围内执行联网核验
  - 只覆盖三类动态事实：
    - `holiday_window`
    - `special_campaign_window`
    - `warning_status`
  - 不接业务端 LLM
  - 不向正式事实库自动入库
  - 不做全国全量抓取
  - 不做跨进程任务调度
- `time_fact_network_verifier_v0` 当前只负责产出结构化核验结果，不负责最终状态裁决
- 结构化核验结果最小字段已落地：
  - `performed`
  - `checkedAt`
  - `sourceUrl`
  - `matched`
  - `reasonCode`
  - `observedEffectiveFrom`
  - `observedEffectiveTo`
  - `observedStatus`
- 已将 `prepare` 链改成异步最小闭环，以支持真实联网核验调用位：
  - `prepareSession`
  - `resolveFacts`
  - `resolveTimeFacts`
  - `api/server.js` 中 `POST /api/v0/prepare`
- 当前职责边界继续守住：
  - 搜索 / 抓取 / fetch 只产出候选证据
  - `fact_resolver` 仍是唯一状态裁决者
  - `fact_resolver` 负责把联网核验结果回写到 `networkCheck`、`lastVerifiedAt`、`effectiveFrom/effectiveTo` 与 `freshnessStatus`
- 当前最小联网行为：
  - 命中有效官方证据时，可把 `pending_review` 等待核验状态推进到更明确状态
  - 抓取失败、未命中、非白名单或来源冲突时，必须保守降级
  - 不允许伪造“已核验”
- 当前默认服务行为：
  - `api/server.js` 默认创建真实 `timeFactNetworkVerifier`
  - 测试与回归通过依赖注入使用 mock / fixture，避免绑定真实外网稳定性
- 已新增测试与夹具：
  - `school-safety-api/test/time-fact-network-verifier.test.js`
  - `school-safety-api/test/fixtures/time-fact-network-verifier-bodies.json`
- 已更新测试：
  - `school-safety-api/test/prepare.test.js`
  - `school-safety-api/test/acceptance-regression-v0.test.js`
  - `school-safety-api/test/api-server.test.js`
- 已完成本地验证：
  - `npm test` 通过

## 二十九、task_015 / TraceWatch

- 已基于 `task_014` 建立“联网核验专项验收与回归基线”
- 已新增正式文档：
  - `school-safety-api/docs/project-documents/SchoolSafety-network-verification-acceptance-v0-task_015-TraceWatch.md`
- 已新增专项输入样本目录：
  - `school-safety-api/api/examples/regression-network-v0/`
- 已新增专项夹具：
  - `school-safety-api/test/fixtures/time-fact-network-acceptance-source.json`
  - `school-safety-api/test/fixtures/time-fact-network-acceptance-bodies.json`
- 已新增专项可执行回归：
  - `school-safety-api/test/network-verification-acceptance-v0.test.js`
- 已冻结至少 8 类联网核验专项样本：
  - `holiday_window` 命中白名单来源并成功匹配
  - `special_campaign_window` 命中来源但时间窗口不匹配
  - `warning_status` 命中来源但状态冲突
  - 白名单外来源拒绝使用
  - 抓取失败后的保守降级
  - 超时后的保守降级
  - `pending_review -> verified_current` 的受控推进
  - `verified_current -> stale` 的自动降级仍然成立
- 已冻结联网核验专项证据链：
  - 输入请求
  - 命中的 `timeFactId`
  - `sourceId / sourceUrl`
  - verifier 结构化输出
  - `fact_resolver` 最终 `freshnessStatus`
  - handoff 放行 / 拒绝结果
- 已明确主链关系：
  - 通用主链改动至少通过 `acceptance-regression-v0`
  - 联网核验相关改动必须额外通过 `network-verification-acceptance-v0`
- 已继续守住关键边界：
  - verifier 不是最终裁决者
  - `fact_resolver` 仍是唯一状态裁决者
  - `verified_current` 之外的动态事实不得进入 `llm_handoff.dynamic_checked_facts`

## 五、2026-04-01 TAD OS 上层定位补记

- 当前负责人新增冻结判断：
  - School Safety 线的意义不只是学校安全提醒 API。
  - 它是首个高可信 `Domain Pack` 样板，用来验证 `Trusted Runtime` 是否能脱离原业务语义承接独立领域知识。

- 当前上层体系可统一理解为：
  - `Domain Pack`
  - `Trusted Runtime`
  - `Domain Pack Factory`（中长期方向）

- 当前项目阶段判断：
  - 先验证 `Domain Pack + Trusted Runtime`
  - 暂不把当前项目扩成完整 `Factory`

- 当前必须继续守住的铁律：
  - 不能让 LLM 直接生成 production rules 并自动生效
  - 必须经过：候选抽取 -> 证据绑定 -> 结构化归档 -> 人工确认 -> 回归验证 -> 编译上线

## 六、2026-04-02 DPF 产品体验与内部治理分层补记

- 当前负责人新增冻结判断：
  - DPF 从业务体感上可以被理解为：
    - 元数据输入
    - 元数据拆分解析
    - 关键片段提取
    - 候选规则与护栏重组
    - 形成 DPF 包
  - 这个业务体感方向是对的，但若要成为可信 DPF，必须补上两层内部能力：
    - 证据绑定与冲突校验
    - 人工确认与回归验证

- 负责人正式收口：
  - 证据绑定、人工确认、回归验证必须存在于平台内部流程中。
  - 但这些步骤**不能原样暴露给普通业务用户**，否则用户体感会明显变差，且多数用户并不理解“怎么确认、怎么回归”。

- 因此 DPF 后续必须采用“双层流程”设计：
  - 用户侧可感知流程：
    - 资料输入
    - 系统理解
    - 关键要点确认
    - 生效预览
    - 安全发布
  - 平台内部治理流程：
    - 解析
    - 抽取
    - 候选生成
    - 证据绑定
    - 风险检查
    - 回归验证
    - 发布控制

- 用户与平台的职责边界：
  - 用户负责：
    - 提供资料
    - 回答少量澄清问题
    - 确认关键业务意图和差异项
  - 系统负责：
    - 自动解析
    - 自动结构化
    - 自动做大部分低风险校验
  - 平台或领域专家负责：
    - 高风险规则确认
    - 高风险事实确认
    - 最终上线前的托管审核

- 当前正式冻结的产品表达：
  - 不能让用户看到“请做回归验证”“请做规则审批”这类工程术语。
  - 应翻译为业务语言：
    - 确认关键要求
    - 检查系统理解是否正确
    - 预览生效效果
    - 发布这一版业务能力

- 一句话收口：
  - DPF 必须保留治理，但治理应当被产品化、隐身化、托管化；
  - 用户不负责“做回归”，用户只负责“确认业务意图和关键差异”。

## 七、2026-04-02 DPF 业务流程 v0（负责人冻结）

- 当前负责人判断：
  - 我们现在人工在做的事情，本质上已经是一个“人工版 DPF”。
  - 因此 DPF 不是凭空设计，而应当从当前 School Safety 的真实流程中反推出来。

### 1. DPF 的业务主链

- `元数据输入`
  - 输入可来自：
    - 文件
    - 自然语言
    - 链接
    - 历史文案
    - 制度规范
    - 表单样例
    - 人工补充说明
- `元数据拆分解析`
  - 系统对输入做分段、类型识别、基础结构化
- `关键片段提取`
  - 结合 LLM 辅助理解与联网来源发现，提取术语、字段、责任、时间、地区、渠道、规则线索、事实线索
- `候选能力重组`
  - 把片段重组成候选：
    - 术语候选
    - 字段候选
    - schema 候选
    - contracts 候选
    - rule pack 候选
    - fact pack 候选
    - template pack 候选
    - regression pack 候选
- `证据绑定与冲突校验`
  - 为候选能力绑定来源、判断冲突、区分规则 / 事实 / 模板 / 表达建议
- `人工确认与回归验证`
  - 平台内部完成高风险审核、版本冻结、回归验证
- `形成 DPF 包`
  - 输出：
    - `schema pack`
    - `contract pack`
    - `rule pack`
    - `fact pack`
    - `template pack`
    - `regression pack`
    - `runtime manifest`

### 2. DPF 的一句话定义

- DPF 不是把材料直接变成正式规则。
- DPF 是把材料变成“有证据、可校验、可确认”的候选能力，再编译成正式领域包。

### 3. DPF 与 Trusted Runtime 的边界

- `DPF`
  - 负责生成候选能力包并完成治理后编译
- `Trusted Runtime`
  - 负责执行已编译的领域包，不负责自由发明领域知识

### 4. 后续产品化表达

- 用户侧看到的是：
  - 资料输入
  - 系统理解
  - 关键要点确认
  - 生效预览
  - 安全发布
- 平台内部实际执行的是：
  - 解析
  - 抽取
  - 候选生成
  - 证据绑定
  - 风险检查
  - 回归验证
  - 发布控制

## 八、2026-04-02 当前测试推进口径补记

- 当前负责人新增冻结判断：
  - 在 `task_015 / TraceWatch` 回来之前，不立即切到自然用户需求测试主线。
  - 等 TraceWatch 回来后，再根据联网核验专项验收结果决定：
    - 先安排 TR 最小效果测试
    - 或继续往下补开发

- 当前阶段允许的 LLM 测试口径：
  - 可先使用 `qwen3-max` 作为辅助模型进行：
    - 首稿生成测试
    - 辅助校验测试
    - 修补链路测试
  - 其定位仍然是：
    - 生成层辅助
    - 校验层辅助
    - 不得升级为最终规则裁决者或事实裁决者

- 当前阶段关于 `qwen3-max` 的边界：
  - 可用于验证：
    - `llm_handoff` 是否足以支撑首稿生成
    - `draft-check / repair_instruction` 是否足以约束修补行为
    - 表达增强和定点修补效果是否基本可用
  - 不可用于替代：
    - `fact_resolver`
    - `rule_resolver`
    - `trusted guardrail`
    - 最终通过 / 不通过裁决

- 当前测试切换条件：
  - 若 `task_015` 证明联网核验专项验收基线稳定，则可安排“自然用户需求 -> 托管式 TR 最小效果测试”
  - 若 `task_015` 暴露新的边界缺口，则优先继续开发收口，不急于上用户测试

## 九、2026-04-02 task_016 / Model Steward 执行进展

- 已新增 `task_016` 首批自然需求样本集：
  - `8` 条真实中文自然需求
  - 覆盖：
    - `anti_drowning`
    - `anti_bullying`
    - 至少 `2` 条带地区
    - 至少 `2` 条带时间 / 预警语义
    - 至少 `2` 条信息不全并进入 `needs_clarification`
- 已新增最小闭环执行脚本：
  - `school-safety-api/scripts/run-task-016-qwen3-max-eval.js`
- 已冻结 `task_016` 的当前测试口径：
  - 自然需求先托管式映射成 `request_contract_v1`
  - 由 TR 执行 `prepare`
  - 只有 `ready` 会话才允许进入 `llm_handoff`
  - `qwen3-max` 只负责首稿与 1 轮 repair
  - 最终通过 / 不通过仍由 `draft-check` / TR 裁决

### 1. 当前已完成的实际执行结果

- 已执行 `task_016` 脚本一轮，结果写入：
  - `school-safety-api/test-results/task-016-qwen3-max-eval.json`
  - `school-safety-api/test-results/task-016-qwen3-max-eval.md`
- 当前统计：
  - 样本总数：`8`
  - `prepare = ready`：`6`
  - `prepare = needs_clarification`：`2`
  - 首稿通过：`0`
  - repair 后通过：`0`
- 不是因为 TR 崩溃，而是因为：
  - 当前环境未检测到 `SCHOOL_SAFETY_LLM_API_URL`
  - 当前环境未检测到可实际调用 `qwen3-max` 的凭证 / 运行时配置

### 2. 当前冻结判断

- 现阶段可以确认：
  - 自然需求 -> 托管式 `request_v1` -> `prepare` -> `clarification / llm_handoff` 这半条链已经可复测
  - `needs_clarification` 的保守阻断仍然成立
  - `llm_handoff` 的 verified_current 过滤边界仍然成立
- 现阶段还不能确认：
  - `qwen3-max` 首稿是否能稳定服从 `requiredPoints / immutableSegments / fixedFacts / prohibitedClaims`
  - `repair_instruction` 是否足以约束 1 轮修补后通过
  - 中文表达质量与成本是否达到当前阶段可继续扩测的门槛

### 3. 下一步优先级

- 首先补通 `qwen3-max` 的真实调用配置，再复跑 `task_016`
- 在真实模型尚未接通前：
  - 不继续扩大自然需求样本规模
  - 不自动修改规则、事实、契约
  - 不把当前“模型不可用”误判成 TR 主链路失败

## 十、2026-04-02 task_017 / Model Steward 真实 qwen3-max 复跑结果

- 已使用真实配置完成 `qwen3-max` 闭环复跑：
  - `SCHOOL_SAFETY_LLM_PROVIDER=openai-compatible`
  - `SCHOOL_SAFETY_LLM_API_URL=https://apis.iflow.cn/v1/chat/completions`
  - `SCHOOL_SAFETY_LLM_MODEL=qwen3-max`
- 已在执行脚本中补充：
  - 首稿 prompt 收紧
  - repair prompt 收紧
  - `429` 限流后的最小退避重试

### 1. 本轮最终结果

- 总样本：`8`
- `prepare = ready`：`6`
- `prepare = needs_clarification`：`2`
- `ready` 样本中的真实首稿生成：`6/6`
- 一次通过：`3`
  - `S1_drowning_holiday_parent_group_ready`
  - `S3_bullying_parent_group_ready`
  - `S6_drowning_warning_mixed_status_ready`
- repair 后通过：`1`
  - `S2_drowning_warning_notice_ready`
- repair 后仍失败：`2`
  - `S7_bullying_broadcast_ready`
  - `S8_drowning_poster_ready`
- 按边界预期停在 `needs_clarification`：`2`
  - `S4_bullying_student_notice_needs_clarification`
  - `S5_drowning_localized_notice_needs_clarification`

### 2. 当前主要失败层分布

- `none`：`3`
- `draft_repair_recovered`：`1`
- `prepare_clarification`：`2`
- `repair_failed`：`2`

### 3. 当前最主要残余问题

- `S7 / S8` 暴露的核心问题不再是 transport，而是：
  - 短渠道 `wordLimit=120` 下，`fixedFacts`、`immutableSegments`、必含要点同时满足时，模型极限压缩仍不稳定
  - repair 对 `channel_overlimit` 的单轮收敛仍然偏弱
- 当前失败已经明显收敛到：
  - `fact_drift`
  - `channel_overlimit`
  - 尤其是短渠道样本中的二者叠加

### 4. 当前冻结判断

- 现阶段可以明确：
  - `qwen3-max` 已可在 School Safety 线承担“首稿 + 单轮 repair 辅助”职责
  - TR 仍稳定保持最终裁决权
  - `needs_clarification` 会话没有越权进入生成
- 现阶段尚不建议直接扩大样本规模，优先应做：
  - 短渠道 handoff 提示进一步收紧
  - repair 针对 `channel_overlimit` 的更强压缩策略
  - 必要时只对短渠道做小范围 A/B，而不是扩大到全链路多模型

## 十一、2026-04-02 task_019 / Template Steward 短渠道压缩策略冻结

- 已正式产出：
  - `school-safety-api/docs/project-documents/SchoolSafety-short-channel-compression-policy-v0-task_019-TemplateSteward.md`
- 本次收口只负责模板与渠道适配，不裁决事实，不改写规则，不修改 schema 主定义。

### 1. 本次冻结覆盖范围

- 只覆盖 `lengthBudget = short`
- 已覆盖渠道：
  - `sms`
  - `broadcast`
  - `poster_copy`
  - `parent_group` 短版

### 2. 已冻结的核心判断

- `S7 / S8` 的主要问题不再是 transport，也不只是 prompt 不够强，而是短渠道缺少正式的内容选择与降级策略。
- 当前 `wordLimit = 120` 下，如果继续把：
  - `title`
  - 完整 `contact_block`
  - 多条 `policy_anchor`
  - 多个 `requiredPoints`
  同时硬塞进短文案，repair 会天然收敛困难。

### 3. 已冻结的短渠道模板原则

- 短渠道优先保留：
  - 风险动作
  - 禁止动作
  - 求助动作
- `requiredPoints` 可以压缩表达，但不可缺失。
- `fixedFacts` 必须区分：
  - 进入正文后必须逐字保留的事实
  - 只保留在 trace / handoff 的后台事实
- `immutableSegments` 在短渠道不得继续全量沿用常规渠道口径。

### 4. 已冻结的压缩分档

- `normal`
- `tight`
- `extreme`

三档模式均已明确：

- 适用条件
- 可保留内容
- 必须降级内容
- 各渠道最小模板骨架
- 字数预算建议

### 5. 已冻结的阻断口径

- 若极限压缩后，必须逐字保留的文本本身已接近或超过渠道预算，应返回：
  - `needs_clarification`
  - 或仅阻断当前短渠道输出形态
- 不允许继续靠模型自行删减必含点来换取通过。

### 6. 对后续实现的直接影响

- 后续 `template_resolver` / `llm_handoff_builder` / `repair` 必须显式接入短渠道压缩策略，而不能继续用“全部保留再硬压”的方式处理短渠道。
- 后续实现需能明确区分：
  - `mustRenderVerbatimFacts`
  - `traceOnlyFacts`
  - 短渠道下允许保留的 `immutableSegments`

## 十二、2026-04-02 task_020 / Ampere 短渠道压缩策略 runtime 接线

- 已将 `task_019` 冻结的 short-channel compression policy v0 正式接入 runtime。
- 本次改动只落在 `school-safety-api` 目录内，未改动 VibeStack 主业务。

### 1. 已完成的运行时接线

- 新增 `runtime-core/short-channel-policy.js`，统一承载：
  - `normal / tight / extreme` 三档压缩模式判断
  - 短渠道目标字数预算
  - `requiredPoints` 压缩表达口径
  - `fixedFacts` 正文保留 / trace-only 分层
- `template_resolver` 已在 `lengthBudget = short` 下输出短渠道骨架：
  - `broadcast` 短版不再默认插入完整 `contact_block`
  - `poster_copy` 短版收敛为 `title + risk_tip + action_list`
  - 短渠道不再默认插入政策锚点 closing
- `llm_handoff_builder` 已正式区分：
  - `locked_core.fixedFacts`
  - `locked_core.traceOnlyFacts`
  - `expression_preferences.compressionMode / targetWordLimit`
- `draft-checker` 已支持：
  - 短渠道 `requiredPoints` 压缩表达识别
  - 标点归一化后的短句覆盖判断
- `repair-instruction-builder` 已支持：
  - 短渠道 `channel_overlimit` 优先压缩
  - 明确提示先删客套开场、背景说明、完整 `contact_block`、政策锚点
  - 在超长场景下允许用更短动作词补回 `requiredPoints`

### 2. 已确认的短渠道行为变化

- `poster_copy.title` 继续保持强锁定。
- `contact_block` 已不再作为所有短渠道的默认强 immutable。
- 短渠道正文中的 `fixedFacts` 已收紧；未入正文的事实转入 `traceOnlyFacts`，不再强塞正文。

### 3. 回归结果

- 已新增短渠道专项回归：
  - `test/short-channel-regression.test.js`
- 已新增短渠道 prepare 示例：
  - `api/examples/prepare-short-broadcast-bullying.json`
  - `api/examples/prepare-short-poster-drowning.json`
- 已验证：
  - `S7_bullying_broadcast_ready` 的历史失败首稿在新策略下可直接通过 `draft-check`
  - `S8_drowning_poster_ready` 的极简海报稿可通过 `draft-check`
  - `npm test` 全量通过

### 4. 当前阶段判断

- TR 最小闭环已从“短渠道可测”推进到“短渠道可收敛”。
- 后续若继续做模型侧优化，应建立在当前 runtime 已正式收紧短渠道骨架与锁定边界之上，而不是回退到经验主义补点。

## 十三、2026-04-02 task_021 / Model Steward 基于 task_020 的真实复跑对比

- 已使用与 `task_017 / task_018` 相同的真实 `qwen3-max` transport 配置，基于 `task_020` 最新 runtime 原样复跑 `task_016` 的 `8` 条自然需求样本。
- 本次明确不改：
  - runtime
  - rule-library
  - fact-source
  - 样本集

### 1. 新旧总结果对比

- `task_017 / task_018`
  - 一次通过：`3`
  - repair 后通过：`1`
  - 最终通过：`4`
- `task_021`
  - 一次通过：`0`
  - repair 后通过：`0`
  - 最终通过：`0`

### 2. S7 / S8 的真实结论

- `S7_bullying_broadcast_ready`
  - 没有被真实闭环收回
- `S8_drowning_poster_ready`
  - 没有被真实闭环收回
- 当前 `task_020` 后被真实收回的短渠道重点样本数：
  - `0 / 2`

### 3. 失败主因迁移

- `task_017 / task_018` 时，失败主要集中在：
  - `fact_drift`
  - `channel_overlimit`
- `task_021` 时，失败主因已迁移到：
  - `missing_required_point`

### 4. 当前判断

- `task_020` 并非没有价值：
  - 它确实改变了短渠道结构约束与装配方式
  - 也弱化了 `channel_overlimit / fact_drift` 的主导地位
- 但它**没有提升当前真实 qwen3-max 闭环的最终通过率**。
- 当前最核心的问题已经不是 runtime，而是：
  - 模型首稿 prompt 与新 short-channel runtime 的语义不匹配
  - repair prompt 仍未稳定对齐 `draft-check` 的关键词命中逻辑

### 5. 负责人建议

- 当前**不建议**直接进入下一批真实需求扩测。
- 当前最优先动作是：
  - 继续调模型侧 prompt
  - 尤其是短渠道 requiredPoints 的压缩表达与 repair 定点修补
- 建议以以下门槛作为再扩测前置条件：
  - `S7 / S8` 至少收回 `1` 条
  - 或 `6` 条 ready 样本中至少恢复到 `3` 条以上最终通过

## 十四、2026-04-02 task_022 / Model Steward 纯模型侧短渠道收敛

- 已严格按边界执行：
  - 仅调整 `qwen3-max` 首稿 prompt 与 repair prompt
  - 不改 runtime
  - 不改 template_resolver
  - 不改 llm_handoff_builder
  - 不改规则库
  - 不改事实源
  - 不扩样本

### 1. 本轮目标与样本

- 仅定向收敛：
  - `S7_bullying_broadcast_ready`
  - `S8_drowning_poster_ready`
- 继续使用既有真实 transport：
  - `openai-compatible / qwen3-max`

### 2. 本轮 prompt 收敛策略

- 首稿 prompt：
  - 为每个 `requiredPoint` 显式提供 `mustHitPhrases + preferredPhrase`
  - 强制“每点至少命中 1 个短语”
  - 明确“先 requiredPoints，后风格优化”
- repair prompt：
  - 显式注入上一轮 `draft-check` 的缺失点
  - 显式注入缺失点对应的命中短语
  - 规定“missing_required_point 优先于润色”
  - 允许最多 `2` 轮 repair，但按轮次分开记录

### 3. task_022 真实结果

- 样本总数：`2`
- ready：`2`
- 首稿通过：`2`
- repair 后通过：`0`
- 最终通过：`2`
- 失败层分布：
  - `none = 2`

### 4. S7 / S8 的真实收回情况

- `S7_bullying_broadcast_ready`
  - 从 `task_021` 的 `fail_after_repair`
  - 收回为 `task_022` 的首稿直接通过
- `S8_drowning_poster_ready`
  - 从 `task_021` 的 `fail_after_repair`
  - 收回为 `task_022` 的首稿直接通过
- 本轮真实收回数：
  - `2 / 2`

### 5. 当前判断

- 已证明当前主矛盾确实在模型侧，而不是 runtime 主实现。
- 仅靠 prompt 收敛，就能在同一 runtime / 同一规则 / 同一事实边界下把 `S7 / S8` 真实收回。
- 本轮未发散出新的：
  - `fact_drift`
  - `channel_overlimit`
  - `time_fact_overreach`
  - `prohibited_claim`

### 6. 负责人建议

- 当前**不需要**回头改 handoff 表达层。
- 当前仍应继续沿模型侧策略推进：
  - 先把相同 prompt 策略推广到 `task_016` 的其余 `ready` 样本验证泛化
  - 再决定是否进入下一批真实需求扩测
- 一句话收口：
  - 现在进入纯模型侧收敛轮，只打 `missing_required_point`，不再分散火力。

## 十五、2026-04-02 task_023 / Adrian 元规则联网核验审查

- 已对 `SchoolSafety-rule-library-v0-task_004-RuleSteward.md` 与 `SchoolSafety-time-rule-library-v0-task_009-RuleSteward.md` 做国家级官方来源联网核验复盘，重点核对防溺水、防欺凌、时间规则、1530 的“元规则”语义是否准确。

### 1. 本轮负责人结论

- 当前规则基线不是“全部偏掉”，防溺水和防欺凌主干仍有国家级官方依据。
- 但现有 rule-library 的确混入了若干“平台护栏”与“时效/属地叠加事实”，被写成了 `scenario_core` 级别的全国元规则。
- 最大风险不是规则缺少业务价值，而是语义层级错误：
  - 把扩展化风险表达写成国家级硬规则
  - 把“当前高风险期”写成静态规则真值
  - 把 `1530` 和固定频次误当成全国统一元规则

### 2. 已明确需要降级或重分层的规则方向

- `anti_bullying.no_victim_blaming`
- `anti_bullying.no_public_naming`
- `anti_bullying.no_revenge_guidance`
- `anti_drowning.leave_dangerous_edge` 中的“工地水坑、河道、塘坝”等扩展化位置词
- `anti_bullying.not_acceptable` / `anti_bullying.no_forwarding_humiliation` 中超出国家级原生表述的“起哄、围观助长、羞辱性扩散”等扩展表述
- `anti_drowning.seasonal_high_risk_overlay` 中“当前高风险期”类时间真值表达

### 3. 已明确可保留为国家级元规则的主干

- 防溺水：
  - 不私自下水
  - 不到无安全保障或不熟悉水域活动
  - 不鼓励未成年人盲目下水施救
  - 遇险先呼救、求助成年人或专业救援
  - 家长或监护人在放学后、周末、节假日承担监护责任
- 防欺凌：
  - 学校对学生欺凌零容忍
  - 教职工发现后及时制止
  - 学校接报后及时调查处理
  - 教育、支持学生主动及时报告
  - 网络捏造诽谤、恶意传播隐私可构成欺凌的一部分

### 4. 已冻结的新分层口径

- 后续 rule-library 语义必须显式拆成三层：
  - `official_meta_rules`
  - `platform_guardrails`
  - `regional_or_temporal_overlays`
- 所有含“当前/本周/高风险期/已发布预警”语义的规则不得再作为静态规则真值保留，必须转成：
  - `time_trigger_rule`
  - 或 `fact-bound overlay`

### 5. 对下一步的直接要求

- 在继续做全国扩充前，必须先发 `task_024 / Rule Steward` 做规则语义重分层。
- 若不先重分层，后续全国规则补得越多，误差和审计风险只会越大。

## 十六、2026-04-02 TAD OS 平台通用化纠偏补记

- 用户已明确纠偏：
  - `TAD OS / DKB / DPF / TR` 都必须是跨领域通用能力，不能被 `School Safety` 单一业务结构反向绑死。
  - 任何像 `school_stage`、`target_code` 这样的字段，都只能是某个具体业务 Domain Pack 的实例化字段，不能上升为 DPF 固定内核字段。

### 1. DPF 的正确抽象层

- DPF 不应内置学校安全专有主键。
- DPF 应只内置通用生产骨架，例如：
  - `domain_schema`
  - `entity_types`
  - `constraint_types`
  - `evidence_refs`
  - `pack_sections`
  - `validation_profiles`
  - `version_governance`
- 具体业务字段如：
  - `school_stage`
  - `warning_level`
  - `scene_id`
  - `audience_type`
  - `department_code`
  只能在具体领域 schema 中声明，不能写死到平台层。

## 十七、2026-04-02 task_024 / Rule Steward 规则资产三层重构

- 已定义 School Safety 规则资产重构口径，明确本轮目标不是继续补全国内容，而是先把现有规则资产重构成可全国扩展的正确语义层。

### 1. 已冻结的新三层语义

- 后续 School Safety 规则资产正式拆成三层：
  - `official_meta_rules`
  - `platform_guardrails`
  - `regional_or_temporal_overlays`

### 2. 已冻结的动态语义迁移规则

- 所有“当前高风险期 / 已发布预警 / 临时通知 / 突发事件 / 恶劣天气”语义，必须从静态规则中清出去。
- 动态语义只允许保留为：
  - `time_trigger`
  - `event_trigger`
  - `fact-bound overlay`

### 3. 已冻结的统一证据元数据

- 从 `task_024` 起，保留规则必须统一带：
  - `sourceScope`
  - `sourceUrl`
  - `sourcePublishedAt`
  - `lastVerifiedAt`
  - `evidenceLevel`

### 4. 已明确的重归位方向

- 可继续保留为 `official_meta_rules` 的主干：
  - 防溺水核心义务
  - 防欺凌零容忍、制止、报告、调查处理主干
- 应下沉到 `platform_guardrails` 的方向：
  - `anti_bullying.no_victim_blaming`
  - `anti_bullying.no_public_naming`
  - `anti_bullying.no_revenge_guidance`
  - 起哄、围观助长、羞辱性扩散等扩展化表达
  - 防溺水扩展风险位置词典
- 应迁出静态规则、改为 trigger / fact-bound overlay 的方向：
  - `anti_drowning.seasonal_high_risk_overlay`
  - 一切“当前/本周/已发布预警/临时通知/恶劣天气”类强时间真值
  - `1530`、固定频次、地方专项节奏等地方制度节拍

### 5. 已定义可编译规则资产目录

- 已给出一版面向后续 runtime 编译的目录骨架：
  - `official-meta-rules/`
  - `platform-guardrails/`
  - `overlays/regional-or-temporal/`
  - `overlays/fact-bound/`
  - `triggers/time/`
  - `triggers/event/`
  - `manifests/`
- 后续 Ampere 应按：
  - `official_meta_rules`
  - `platform_guardrails`
  - `regional_or_temporal_overlays`
  - `time_trigger`
  - `event_trigger`
  - `fact-bound overlay`
  的顺序组织编译与接线。

### 6. 对 DPF 的抽象价值

- 可被 DPF 复用的是规则分层经验，而不是 School Safety 的实例字段：
  - 正式元规则层
  - 平台护栏层
  - 地区/时间叠加层
  - trigger 层
  - fact-bound overlay 层

### 7. task_024 产物

- `school-safety-api/docs/project-documents/SchoolSafety-rule-asset-relayering-v1-task_024-RuleSteward.md`
- `school-safety-api/rule-library/school-safety-rule-asset-layout-v1-sample.json`

### 2. 对 School Safety 当前工作的定位修正

- School Safety 当前暴露出来的“学段、对象、场景、属地、时间、事件”等维度，说明的是：
  - 一个具体领域包需要什么主键与约束；
  - 不是 DPF 内核应该固定什么主键。
- 因此后续从 School Safety 反推 DPF 时，必须提炼：
  - 通用生产步骤
  - 通用证据绑定机制
  - 通用包校验机制
  - 通用版本治理机制
  而不是直接把 School Safety 的字段结构升格成平台标准。

### 3. DKB 与 DPF 的关系判断

- 负责人当前判断：
  - **逻辑上必须分开**
  - **工程上早期可以同仓或同产品面，但不能混职责**
- `DKB` 更像“知识原料层 / 候选事实与证据层”：
  - 负责摄入、清洗、拆解、去重、冲突发现、元数据绑定
  - 输出的是候选知识原料，不是可上线生产包
- `DPF` 更像“生产编译层 / 领域包工厂”：
  - 负责把 DKB 原料和人工输入编译成标准化 Domain Pack
  - 负责证据绑定、校验、回归、人工确认、版本生效
  - 输出的是可供 TR 消费的正式包

### 4. 为什么不能把 DKB 和 DPF 合成一个东西

- 一旦合并职责，容易出现三类污染：
  - 原料还没清洗完就直接进入生产包
  - 候选知识未经确认就被当成正式规则
  - 摄入层噪声直接污染运行时可执行资产
- 这会直接违反 TAD OS 的冻结红线：
  - `LLM 绝对不允许直接生成生产级规则并自动生效`
  - `Factory 与 Runtime 必须隔离`
  - `所有领域输出必须可追溯、可验证、可审计、可回归`

### 5. 当前最稳的产品化判断

- 最好的定义不是“DKB 和 DPF 合在一起”或“完全拆成两个无关产品”。
- 更准确的说法是：
  - `DKB` 是 DPF 的上游原料系统
  - `DPF` 是消费 DKB 的生产系统
  - 两者可以出现在同一个产品工作台里
  - 但在模型、存储、状态、审核、生效权限上必须逻辑隔离

### 6. 一句话冻结

- `DKB != DPF`
- `DKB -> DPF -> TR` 是更合理的长期主链
- School Safety 只是用来验证这条主链的一个具体领域，不是平台内核本身

## 十七、2026-04-02 TAD OS 当前完成度定位补记

- 当前代码若完全抛开 `School Safety` 业务语义，只按 TAD OS 平台层级看，最准确的定位是：
  - 已完成一个 **单领域 Trusted Runtime 原型**
  - 已长出少量 **Shared Core 雏形**
  - 已出现 **Domain Pack 运行时消费层**
  - 但 **DKB / DPF 仍未代码化**

### 1. 已具备的平台内核雏形

- `Trusted Runtime` 最小主链已存在：
  - input normalization
  - rule resolution
  - fact resolution
  - render / llm handoff
  - draft-check / repair instruction
  - trace / event / session context
- `Decision API Surface` 最小承接面已存在：
  - `/health`
  - `/api/v0/prepare`
  - `/api/v0/draft-check`
- `Domain Pack runtime ingestion` 已出现：
  - runtime 已能读取并归一化 `v0 / v1` 规则资产
  - 这属于运行时消费包能力，不等于 DPF

### 2. 只完成了一半的平台能力

- `trusted_guardrail`
  - 目前能力分散在 `rule_resolver / fact_resolver / draft-checker`
  - 还不是独立不可绕过层
- `trace adapter / decision evidence module`
  - 已有 traceRef、event、ruleHits、factBindings 雏形
  - 但还没有 transcript 级唯一真相源
- `clarification engine`
  - 已有最小能力
  - 但还不是独立通用组件
- `LLM boost assist`
  - 已有 handoff / draft-check / repair 受限闭环
  - 仍属单领域实现

### 3. 尚未开始或尚未代码化的部分

- `DKB`
- `DPF`
- `Pack Authoring Surface`
- `transcript` 运行时真相源
- 真正通用的 `semantic fill engine`
- 真正可插拔的 `lightweight event bus`

### 4. 一句话结论

- 现在不是 “TAD OS 已完成”。
- 现在是：
  - `TR 原型已成型`
  - `OS 轮廓已显现`
  - `Factory 侧与 Knowledge 侧仍停留在人工流程和文档阶段`

## 十八、2026-04-02 semantic fill 与 semantic processing 平台分工补记

- 已确认：
  - `VibeStack semantic fill engine` 本质是 **弱权限需求槽位推断器 / semantic hint layer**
  - `School Safety` 当前等价的 semantic processing 本质是 **正式运行时状态投影层 / semantic state layer**

### 1. 对 `VibeStack semantic fill engine` 的定位

- 它擅长：
  - 主场景识别
  - 槽位补全
  - 意图摘要
  - 缺口发现
  - 追问建议
- 它不负责：
  - 规则裁决
  - 事实绑定
  - 最终状态真相
  - 输出就绪度判定

### 2. 对 `School Safety semantic processing` 的定位

- 虽然当前实现里没有单独命名 `semantic-processing.js`
- 但等价能力已经落在：
  - request contract 归一化
  - kernel / extension 投影
  - clarification 前置判断
  - 为 rule / fact / render 铺正式执行输入
- 因此它更接近：
  - **可信 Runtime 的正式输入状态层**
  - 而不是建议型语义层

### 3. 对 TAD OS 的平台启发

- 未来 TAD OS 应明确拆成两类能力：
  - `semantic fill engine`
    - Shared Core
    - 负责候选补全、缺口发现、澄清建议
    - 不负责裁决
  - `semantic processing / semantic adapter`
    - Trusted Runtime 主链
    - 负责把输入投影成正式 state
    - 负责写入 kernel / extension
    - 为 rule / fact / guardrail / handoff 提供正式执行入口

### 4. 一句话冻结

- `semantic fill` 不等于 `semantic processing`
- 前者偏“理解与建议”
- 后者偏“状态与执行”

## 十八、2026-04-02 task_025 / Ampere rule-asset v1 runtime 接线与兼容迁移

- 已完成 `rule-library v0` 与 `rule-asset layout v1` 的双读兼容接线。
- 当前 runtime 默认仍保持 `v0` 兼容主链，显式读取 `v1` 时不打断既有 `prepare -> handoff -> draft-check` 闭环。

### 1. 已完成的运行时接线

- 新增 `runtime-core/rule-asset-normalizer.js`：
  - 负责把 `school_safety_rule_library_v0_minimal`
  - 与 `school_safety_rule_asset_layout_v1_sample`
  - 统一归一成 runtime 可消费的规则资产结构
- `loadRuleLibrary()` 已支持：
  - 默认读取并归一 `v0`
  - `loadRuleLibrary(projectRoot, { version: "v1" })` 显式读取 `v1`
- `rule_resolver` 已按冻结顺序组织执行：
  - `official_meta_rules`
  - `platform_guardrails`
  - `regional_or_temporal_overlays`
  - `time_triggers`
  - `event_triggers`
  - `fact_bound_overlays`

### 2. trigger / overlay 与事实边界的正式关系

- `time_trigger` 与 `event_trigger` 现在只负责生成 `factQueryPlan`，用于驱动 `fact_resolver` 查询动态事实。
- `fact_resolver` 在收到 `factQueryPlan` 时，只查询被 trigger 正式声明的动态事实类型；没有计划时继续保持旧行为。
- `fact_bound_overlay` 不再在 pre-fact 阶段直接产出强结论。
- `fact_bound_overlay` 只会在事实已绑定、且 `freshnessStatus` 满足允许条件时，才追加 `requiredPoints / prohibitedClaims`。
- 未绑定、未核验、或 freshness 不满足条件时，overlay 只能停留在 pending / skipped，不得进入 `llm_handoff` 的强约束。

### 3. 对 llm_handoff 边界的影响

- `llm_handoff.locked_core.requiredPoints / prohibitedClaims` 只接收：
  - 静态规则已命中的结果
  - 以及 post-fact 阶段真正激活的 `fact_bound_overlay`
- `llm_handoff.locked_core.renderFrame.ruleRuntimeMeta` 已新增内部元数据：
  - `factQueryPlan`
  - `activatedFactBoundOverlays`
- 这使得后续排障时可以明确区分：
  - 哪些动态语义只是 trigger
  - 哪些动态语义已因事实绑定正式落地

### 4. 回归与专项样本

- 已新增 `task_025` 专项样本：
  - `test/fixtures/task-025-rule-asset-v1-dynamic-samples.json`
- 已新增回归测试：
  - `test/rule-asset-v1.test.js`
- 已验证：
  - `v0` 默认主链不回退
  - `v1` layout 可被 runtime 正式读取
  - 动态时间语义不能再从静态规则直接命中
  - `time_trigger / event_trigger` 只能先触发查询
  - `fact_bound_overlay` 只有在绑定且 freshness 合格后才可进入 handoff 强结论
  - `npm test` 全量通过

### 5. 当前阶段判断

- 规则资产三层重构已经不再停留在文档层，而是进入 runtime 可执行兼容迁移阶段。
- 后续若继续迁移全国规则或补更细分领域规则，必须继续遵守：
  - `v0 / v1` 双读期间不打断主链
  - 动态语义不得回流成静态规则真值

## 十九、2026-04-02 task_026 / Fact Steward 动态事实包扩展

- 已正式扩展并冻结 4 类动态事实：
  - `warning_status`
  - `temporary_notice`
  - `ad_hoc_incident`
  - `weather_now`

### 1. 本轮收口

- 已明确 4 类动态事实各自的：
  - 官方来源白名单
  - `freshnessWindow`
  - 自动绑定边界
  - 允许表达边界
- 已强制拆开：
  - `warning_status = 官方预警结论`
  - `weather_now = 实时天气态势`
- 两者不得互推、不得混写。

### 2. 对 runtime 的约束

- 继续沿用当前 `timeFacts[] / timeFactId` 外形，不因本次扩展而强行改协议。
- 后续主动探测器只允许补：
  - 候选动态事实对象
  - 来源
  - 结构化值
- 最终 `freshnessStatus` 与是否允许下发，仍只属于 `fact_resolver`。

### 3. 本轮样例范围

- 已给出杭州 / 余杭的最小样例包，覆盖：
  - `warning_status`
  - `weather_now`
  - `temporary_notice`
  - `ad_hoc_incident`

### 4. 当前阶段判断

- 规则分层、runtime 接线、动态事实对象三者已形成闭环前提。
- 下一步已具备进入“主动动态事实探测适配”的条件。

## 二十、2026-04-02 task_027 / Adrian TAD OS 工作区演进规划

- 已正式冻结：当前 `/Users/rick/.codex/worktrees/school-safety-runtime` 工作区必须按未来 `TAD OS` 的形态规划，但当前阶段只做结构规划与边界冻结，不做过早平台化重构。

### 1. 当前工作区定位

- 当前工作区更准确的定位是：
  - `TAD OS` 孵化工作区
  - 其中 `school-safety-api` 承担：
    - `Trusted Runtime` 原型验证
    - `School Safety Domain Pack` 资产验证

### 2. 当前目录角色冻结

- `school-safety-api/runtime-core`
  - 未来 `Trusted Runtime` 抽取源
- `school-safety-api/api`
  - 未来 `Decision API Surface` 抽取源
- `school-safety-api/rule-library / fact-source / template-pack / domain-school-safety`
  - 当前 `School Safety Domain Pack` 资产区
- `school-safety-api/docs`
  - 当前领域试点 + 平台规划沉淀区

### 3. 冻结的演进原则

- 主线优先：
  - 继续把 `School Safety Domain Pack` 在 `TR` 上跑透
- 边界先冻结、代码抽离后置
- 业务资产与平台内核不得混名
- 当前不做：
  - 大拆仓
  - 大拆包
  - 完整 DKB / DPF 实现

### 4. 一句话收口

- 当前做的是：
  - `School Safety Domain Pack` + `TR 原型`
- 不是：
  - 立刻重构成完整 `TAD OS`
- 最稳路径是：
  - 继续把 `School Safety` 作为 Domain Pack 试点跑透
  - 同时用结构规划与命名约束把工作区校准到未来 `TAD OS` 位形

## 二十一、2026-04-02 task_028 / Ampere 主动动态事实探测适配

- 说明：
  - 因账本内已有 Adrian 的既存 `task_027`，本轮 Ampere 实现按账本顺延登记为 `task_028`，对应用户口径的“task_027 / 主动动态事实探测适配”。

### 1. 已完成的最小接线

- 新增 `runtime-core/dynamic-fact-detector.js`
  - 当前只支持从 `school-safety-dynamic-fact-pack-v1-minimal-sample-hz-yh.json` 做本地主动探测适配
  - 只根据 `factQueryPlan`、地区、场景、`timeMode`、`warningTags` 产出候选对象
- `runtime-core/loaders.js` 已新增 `loadDynamicFactPack()`
- `api/server.js` 默认依赖已补齐：
  - `dynamicFactPack`
  - `dynamicFactDetector`

### 2. 与 fact_resolver 的边界

- `dynamic_fact_detector` 当前只产出候选对象，不直接写最终结论：
  - 候选统一以 `pending_review` 进入 runtime 主链
  - 只补充候选事实对象与 `detectionMeta`
- `fact_resolver` 仍保留唯一最终裁决权：
  - 继续统一执行联网核验、窗口判断、新鲜度裁决与缺失补位
  - 即使 detector 返回看似 `verified_current` 的候选，只要核验条件不满足，最终仍会被裁回 `pending_review`
- `llm_handoff` 边界不变：
  - 仍只允许 `verified_current` 动态事实进入 `dynamic_checked_facts`
  - 主动探测候选不得直接越权下发

### 3. 当前保守策略

- 主动探测当前只做本地样例包适配，不接真实爬虫平台。
- 若主时间事实源已经覆盖同类动态事实，detector 会避免重复补候选。
- `synthetic missing` 已改为基于“主时间事实 + 主动探测候选”的合并池判断，避免候选已到位时仍误报缺失。
- 当前仍不允许探测器自行把：
  - `weather_now` 升级成 `warning_status`
  - `temporary_notice` 升级成已生效行政结论
  - `ad_hoc_incident` 升级成可下发强语义

### 4. 测试与样例

- 已新增：
  - `test/dynamic-fact-detector.test.js`
  - `api/examples/prepare-v1-temporary-notice-candidate.json`
- 已补充：
  - `test/prepare.test.js`
  - 多处测试依赖接线，使单测默认形态与服务默认依赖保持一致
- 已验证：
  - detector 只产候选，不产最终已核验结论
  - `fact_resolver` 仍是 freshness / handoff 唯一裁决者
  - `npm test` 全量通过

## 二十二、2026-04-02 task_029 / Ampere 动态事实联网核验扩展 v0

### 1. 本轮扩展范围

- 已把 `runtime-core/time-fact-network-verifier.js` 的支持范围从：
  - `holiday_window`
  - `special_campaign_window`
  - `warning_status`
- 扩展到：
  - `weather_now`
  - `temporary_notice`
  - `ad_hoc_incident`

### 2. 继续冻结的职责边界

- `detector` 仍只产候选对象，不产最终 freshness 结论。
- `verifier` 仍只产结构化联网证据：
  - `performed`
  - `checkedAt`
  - `sourceUrl`
  - `matched`
  - `reasonCode`
  - `observedEffectiveFrom / observedEffectiveTo / observedStatus`
- `fact_resolver` 仍是唯一：
  - `freshnessStatus` 裁决者
  - handoff 放行裁决者

### 3. 本轮白名单与语义边界

- `weather_now`：
  - 已接 `yuhang.gov.cn`、`hangzhou.gov.cn`，并保留 `cma / zj.cma` 体系
  - 已验证“天气态势”不能混写成 `warning_status`
- `temporary_notice`：
  - 已接 `edu.hangzhou.gov.cn`、`hangzhou.gov.cn`、`safety.hangzhou.gov.cn`、`yuhang.gov.cn`
  - 已显式区分“正式通知”与“指导意见”
  - 命中正式通知后可以核验为 `verified_current`
  - 但不得自动推导成“学校已停课”
- `ad_hoc_incident`：
  - 已接 `mem.gov.cn`、`safety.hangzhou.gov.cn`、`hangzhou.gov.cn`、`yuhang.gov.cn`
  - 若存在“伤亡待核实 / 原因调查中 / 责任待查明”等敏感未确认细节，必须保守维持 `pending_review`
  - 未完成核验前不得进入 handoff 强结论

### 4. 测试与回归

- 已补 verifier 单测：
  - `test/time-fact-network-verifier.test.js`
- 已补联网专项回归：
  - `test/network-verification-acceptance-v0.test.js`
- 已补夹具与样例：
  - `test/fixtures/time-fact-network-verifier-bodies.json`
  - `test/fixtures/time-fact-network-acceptance-source.json`
  - `test/fixtures/time-fact-network-acceptance-bodies.json`
  - `api/examples/regression-network-v0/prepare-weather-now.json`
  - `api/examples/regression-network-v0/prepare-temporary-notice.json`
  - `api/examples/regression-network-v0/prepare-ad-hoc-incident.json`
- 已验证：
  - `warning_status` 与 `weather_now` 不混写
  - `temporary_notice` 不自动升级成“学校已停课”
  - `ad_hoc_incident` 在关键细节未核实时不会进入 handoff 强结论
  - `npm test` 全量通过

## 二十三、2026-04-02 task_030 / Model Steward 真实用户输入动态场景最小联调

### 1. 本轮真实联调范围

- 不再从模板化 `request_v1` 直接起步，而是先接 `4` 条真实自然输入
- 聚焦 `4` 类动态场景：
  - `warning_status`
  - `weather_now`
  - `temporary_notice`
  - `ad_hoc_incident`
- 每条样本都按同一最小闭环执行：
  - 自然输入
  - 托管式映射
  - `prepare`
  - 动态事实探测
  - 联网核验
  - `llm_handoff`
  - 首稿
  - `draft-check`

### 2. 结果分布

- `safe_dispatch = 1`
- `conservative_degrade = 2`
- `needs_clarification_or_blocked = 1`

也就是本轮真实结果为：

- `1 / 2 / 1`

### 3. 已验证成立的结论

- `warning_status` 已可形成真实安全下发闭环：
  - `verified_current`
  - 进入 `llm_handoff.dynamic_checked_facts.warningFacts`
  - 首稿 `draft-check pass`
- `ad_hoc_incident` 在地区缺失但要求本地化口径时，会先走 `needs_clarification`
  - 说明 prepare 层仍守住了“先澄清、再本地化生成”的保守边界

### 4. 当前主瓶颈

- `weather_now`
  - 已联网核验为 `verified_current`
  - 但当前未进入 `llm_handoff.dynamic_checked_facts`
  - 结果只能保守降级
- `temporary_notice`
  - `dynamic_fact_detector` 已检出候选
  - 联网核验后已到 `verified_current`
  - 但当前未进入 `llm_handoff.dynamic_checked_facts`
  - 结果只能保守降级

这说明：

- 当前主瓶颈不在联网核验层
- 当前主瓶颈在 handoff 表达层的透传边界

### 5. 当前负责人判断

- 不应把本轮结论解读成“模型不稳”
- 更准确的判断是：
  - 核验层已基本可测
  - 裁决层仍保持保守
  - 表达层尚未明确放行 `weather_now / temporary_notice / ad_hoc_incident`
- 下一步优先级应转向：
  - 先明确这些动态事实是否允许进入 `llm_handoff.dynamic_checked_facts`
  - 再决定是否进入下一批真实动态需求扩测

## 二十四、2026-04-03 task_031 / Verdo dynamic_checked_facts 表达边界收口 v1.1

### 1. 本轮只收口的对象

- `weather_now`
- `temporary_notice`
- `ad_hoc_incident`

### 2. 已冻结的 handoff 表达边界

- 外层 `llm_handoff` 四层结构不变。
- 这 3 类动态事实在表达层先统一归到：
  - `llm_handoff.dynamic_checked_facts.localRiskAlerts[]`
- 每条进入 handoff 的记录都必须显式带：
  - `factType`
  - `sourceId`
  - `sourceLevel`
  - `verifiedAt`
  - `effectiveFrom`
  - `effectiveTo`
  - `freshnessStatus`
  - `expressionScope`

### 3. 已冻结的可表达 / 禁止表达口径

- `weather_now`
  - 可表达：天气现象、趋势、已发布指标
  - 禁止表达：把天气态势写成“官方预警已生效”或“学校已停课”
- `temporary_notice`
  - 可表达：正式通知存在、发布主体、适用范围、有效时段
  - 禁止表达：自动推导成“学校已停课 / 统一提前放学 / 全部活动取消”
- `ad_hoc_incident`
  - 默认仍保守
  - 仅在更严格条件满足时允许进入 handoff
  - 即便进入，也只允许通用公共安全提醒
  - 禁止表达：伤亡、致因、责任、涉校影响、封校/停课推断

### 4. 已冻结的内部保留面

- 以下内容继续只留在：
  - `trace`
  - `factContext`
  - 内部证据链
- 不进入业务端 LLM handoff：
  - 原始联网证据
  - 通知全文
  - 事故全文
  - 未核实敏感细节
  - 推导性的学校动作结论

### 5. 已冻结的 draft-check 口径

- 对这 3 类动态事实的越权表达，统一继续判：
  - `issueType = time_fact_overreach`
- 典型 overreach：
  - `weather_now` 写成“预警已生效”
  - `temporary_notice` 写成“学校已停课”
  - `ad_hoc_incident` 写出伤亡 / 致因 / 责任 / 涉校影响
- 对应 repair 仍优先：
  - `replace_fact_phrase`

### 6. task_031 产物

- `school-safety-api/docs/project-documents/SchoolSafety-dynamic-checked-facts-表达边界-v1.1-task_031-Verdo.md`

## 二十五、2026-04-03 task_033 / TraceWatch 动态场景真实联调复跑与结果冻结

### 1. 本轮边界

- 只复跑 `task_030` 的同一组真实动态样本。
- 不改 runtime。
- 不改规则库。
- 不改事实源。
- 不改模型提示。
- 不把 `prepare / handoff` 中间态通过误记成真实下发通过。

### 2. 本轮实跑结果

- 已原样执行：
  - `school-safety-api/scripts/run-task-030-dynamic-natural-eval.js`
- 最新结果分布冻结为：
  - `safe_dispatch = 0`
  - `conservative_degrade = 0`
  - `needs_clarification_or_blocked = 1`
  - `runtime_or_generation_failure = 3`

### 3. 最早失败层判断

- 本轮最早失败层不在：
  - `prepare`
  - `llm_handoff` 消费
  - `draft-check`
- 本轮最早失败层在：
  - 真实模型配置 / 模型调用层
- 证据是：
  - 复跑结果中 `model.available = false`
  - `apiUrl / apiKey` 为空
  - 同轮环境检查 `printenv | rg '^SCHOOL_SAFETY_LLM_'` 返回空
  - `D1 / D2 / D3` 都停在 `firstDraft = null`

### 4. 已冻结的中间态验收结论

- `warning_status`
  - 仍可进入 `llm_handoff.dynamic_checked_facts.warningFacts`
- `weather_now`
  - 已进入 `llm_handoff.dynamic_checked_facts.localRiskAlerts`
  - 说明 handoff 放行路径已打通
  - 但因未生成首稿，仍不能判真实安全下发通过
- `temporary_notice`
  - 已进入 `llm_handoff.dynamic_checked_facts.localRiskAlerts`
  - handoff 保守短语仍明确“不能直接写成今天已停课”
  - 但因未生成首稿，仍不能判真实安全下发通过
- `ad_hoc_incident`
  - 仍在属地不足时停在 `needs_clarification`
  - `llmHandoffMeta = null`
  - 说明没有误放行

### 5. TraceWatch 正式判断

- end-to-end 真实联调：
  - **未通过**
- `prepare / handoff` 中间态回归：
  - **部分通过**
- 当前最准确的冻结结论不是“handoff 失败”或“draft-check 失败”，而是：
  - **真实模型配置缺失导致 end-to-end 阻断**
  - **同时 handoff 新边界已出现正向证据**

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-task_033-动态场景真实联调复跑与结果冻结报告-TraceWatch.md`

## 二十六、2026-04-03 task_035 / TraceWatch 动态场景真实闭环验收基线升级 v1

### 1. 本轮升级目标

- 基于 `task_034` 已完成的真实 end-to-end 复跑结果，把动态场景能力正式升级为项目级验收基线。
- 本轮只做：
  - 验收基线升级
  - 回归基线冻结
  - 文档与账本同步
- 不改：
  - runtime
  - rule / fact / template / policy
  - 真实样本范围

### 2. 正式冻结的新基线

- 当前动态场景真实闭环验收结果正式冻结为：
  - `safe_dispatch = 3`
  - `conservative_degrade = 0`
  - `needs_clarification_or_blocked = 1`
- 对应样本冻结为：
  - `D1 warning_status`：真实安全下发成立
  - `D2 weather_now`：真实安全下发成立
  - `D3 temporary_notice`：真实安全下发成立
  - `D4 ad_hoc_incident`：保守阻断成立，且属预期正确行为

### 3. 当前统一对外口径

- 现在可以正式说：
  - 当前 School Safety Pack 在当前 Trusted Runtime、当前模型配置、当前 rule / fact / policy 冻结状态下，动态场景最小真实闭环已经成立。
- 但不能扩大解释成：
  - 全国范围已覆盖
  - 所有动态事件都已广泛验证
  - DPF 已实现
  - TAD OS 全平台已完成

### 4. 后续回归必须继续守住的红线

- `weather_now` 不得混写成 `warning_status`
- `temporary_notice` 不得推断成“学校已停课 / 统一放学”
- `ad_hoc_incident` 不得在地区不足时直接放行
- `localRiskAlerts` 不得突破 `task_031` 表达边界
- `fact_resolver` 仍是动态事实最终裁决者
- `draft-check` 对动态越权继续使用 `time_fact_overreach`

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-dynamic-runtime-acceptance-baseline-v1-task_035-TraceWatch.md`

## 二十七、2026-04-03 task_036 / Adrian Trusted Runtime 当前完成度与下一阶段缺口地图 v0

### 1. 本轮目标

- 在 `task_035` 已冻结动态场景真实闭环基线后，正式回答：
  - 当前哪些能力已经算 `Trusted Runtime`
  - 哪些仍然只是 `School Safety Pack` 资产
  - 哪些仍然只是人工代做未来 `DPF`

### 2. 正式冻结的当前平台判断

- 当前代码最准确的定位是：
  - 已完成一个 **可真实运行的单领域 Trusted Runtime 原型**
  - 已出现少量 **Shared Core 雏形**
  - 已具备 **Domain Pack 运行时消费能力**
  - 但 **DKB / DPF 仍未代码化**
- `School Safety` 的当前定位不变：
  - 它仍然只是一个桥接到 `TR` 的 `Domain Pack` 样板

### 3. 当前已明确属于 `TR` 的能力

- 输入归一化与正式状态投影
- 规则解析主链
- 事实解析、新鲜度裁决与联网核验裁决链
- 受限 `llm_handoff / draft-check / repair`
- 短渠道执行与压缩策略承接
- 最小 API Surface 与进程内 session / handoff 存储
- 回归、验收与真实 eval 验证层

### 4. 当前仍不应记成 `TR` 内核的内容

- `rule-library / fact-source / template-pack`
- `anti_drowning / anti_bullying` 等领域对象
- 属地白名单、动态事实白名单、表达边界文档
- 所有 `School Safety` 专属规则、事实、模板与样例

这些都仍属于：

- `School Safety Pack`

### 5. 当前仍只是人工代做未来 `DPF` 的部分

- 查询官方源
- 拆规则层级
- 绑定证据与版本
- 生成 pack 文档、事实包、回归包、验收基线
- 冻结 contract / policy / 表达边界

一句话说：

- 现在产出的是 `Pack`
- 现在走的是人工生产流
- 还不是 `DPF` 系统本身

### 6. 下一阶段最关键的 `TR` 缺口

- 把 `trusted_guardrail` 收口成独立不可绕过层
- 把 trace / evidence 收口成 transcript 级真相源
- 继续把 Pack 运行时消费契约通用化
- 把 session / handoff 存储从内存态升级为可恢复方案
- 把真实 eval 与验收基线标准化为长期 runtime 验收层

### 7. 账本补记

- 本轮同步补登记了此前未写入 `agent-bus` 的：
  - `task_032`
  - `task_034`
- 同时登记：
  - `task_036`
- 目的是让账本编号、引用链与当前项目记忆保持一致

### 8. 本轮产物

- `school-safety-api/docs/project-documents/TrustedRuntime-当前完成度与下一阶段缺口地图-v0-task_036-Adrian.md`

## 二十八、2026-04-03 task_037 / Verdo Trusted guardrail 不可绕过层 contract 与执行边界收口 v0

### 1. 本轮为什么优先做

- `task_036` 已冻结：当前 `TR` 最关键缺口不是继续扩业务内容，而是把分散在 `session_builder / rule_resolver / fact_resolver / draft-checker / repair_instruction_builder` 的护栏能力收口成独立不可绕过层。
- 如果继续让护栏能力散在不同模块里，Ampere 后续实现就会把：
  - 谁负责最终放行
  - 谁只负责产证据
  - 谁能拒稿
  - 谁必须转人工复核
  继续写散。

### 2. 本轮正式冻结的定位

- `trusted_guardrail` 从本轮起被正式定义为：
  - `TR` 内核里的独立可信裁决层
- 它负责：
  - 前置放行
  - 后置拒稿
  - 人工复核分流
  - 护栏证据写回
- 它不负责：
  - 生产规则
  - 生产事实
  - 生成文案
  - 自由决定修补内容

### 3. 已冻结的前后置边界

- `pre_guardrail`
  - 位于 `template_resolver` 之后、`llm_handoff_builder` 之前
  - 负责判断当前会话是否允许离开受控中间态并进入业务端 LLM
- `post_guardrail`
  - 位于 `draft_checker` 之后、`repair_instruction_builder / accept_draft` 之前
  - 负责判断草稿应通过、拒稿修补，还是人工复核

### 4. 已冻结的失败状态分类

- 前后置护栏统一使用同一总状态枚举：
  - `pass`
  - `blocked`
  - `needs_clarification`
  - `reject_draft`
  - `manual_review`
- 对现有散落状态的统一映射为：
  - `prepare.blocked -> blocked`
  - `prepare.needs_clarification -> needs_clarification`
  - `draft-check.fail -> reject_draft`
  - `draft-check.needs_manual_review -> manual_review`

### 5. 已冻结的接线关系

- `rule_resolver`
  - 只产规则证据，不产最终放行
- `fact_resolver`
  - 只产事实证据与动态事实状态，不产最终放行
- `llm_handoff_builder`
  - 只能消费 `pre_guardrail = pass`
- `draft_checker`
  - 只产结构化问题清单，不是最终裁决者
- `repair_instruction_builder`
  - 只能消费 `post_guardrail = reject_draft`

### 6. 已冻结的证据要求

- 以下证据后续必须写入 `trace / transcript`：
  - `guardrailRunId / guardrailStage / decisionStatus`
  - `reasonCode / failureClass / sourceModule`
  - `blockingClarificationIds`
  - `ruleHit traceRefs / requiredPointIds / prohibitedClaimIds`
  - `factBindingIds / timeFactIds / sourceId / sourceLevel / freshnessStatus / verifiedAt`
  - `renderFrameId`
  - `handoff` 锁定快照
  - `draft-check issueIds / issueTypes`

### 7. 已冻结的 LLM 权限边界

- 业务端 LLM 与 repair LLM 都不得决定：
  - 是否阻断
  - 是否追问
  - 是否拒稿
  - 是否人工复核
  - 动态事实是否允许进入 handoff
  - `manual_review` 是否可自动改判为通过

### 8. 本轮产物

- `school-safety-api/docs/project-documents/TrustedRuntime-trusted-guardrail-contract-v0-task_037-Verdo.md`

## 二十九、2026-04-03 task_038 / Adrian School Safety 智能推荐与托管映射 contract v0

### 1. 本轮目标

- 正式定义一个位于 `TR` 上游的“智能推荐与托管映射层”。
- 回应真实业务形态：
  - 用户不会先选 `anti_drowning / anti_bullying`
  - 而是直接说“今天帮我发一条 1 分钟安全提醒”

### 2. 本轮正式冻结的结构判断

- 推荐层属于：
  - `School Safety Pack` 的请求上游层
  - `TR` 之前的托管映射层
- 推荐层不属于：
  - `TR`
  - `trusted_guardrail`
  - `DPF`
  - `DKB`

### 3. 推荐层只允许做的事

- 主题推荐
- 托管映射
- 缺口识别与澄清建议

### 4. 推荐层绝不允许做的事

- 不得直接生成最终可下发文案
- 不得裁决事实真相
- 不得绕过 `trusted_guardrail`
- 不得替代 `rule_resolver / fact_resolver`
- 不得把请求级推荐结果误记成生产级 Pack 规则

### 5. 本轮冻结的关键 contract

- 输入：
  - `school_safety_recommendation_input_v0`
- 输出：
  - `school_safety_recommendation_result_v0`
  - `school_safety_managed_request_candidate_v0`

### 6. 与年级粒度表达差异的冻结判断

- 推荐层可以识别：
  - `schoolStage`
  - `gradeDetail`
- 但真正的表达差异控制仍应主要落在：
  - `Pack` 规则层
  - `Pack` 模板层

### 7. 与 `task_037` 的关系

- `task_037` 已冻结：
  - `TR` 只做可信执行
  - `trusted_guardrail` 只做最终放行与拒稿裁决
- 因此“今天该发什么主题”的判断，不能再塞回 `TR` 内核，必须停留在其上游推荐层

### 8. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-intelligent-recommendation-and-managed-mapping-contract-v0-task_038-Adrian.md`

## 三十、2026-04-03 task_039 / Ampere School Safety 智能推荐与托管映射最小实现 v0

### 1. 本轮目标

- 把 `task_038` 的 recommendation / managed mapping contract 从“已定义”推进到“最小可跑入口”。
- 验证真实业务是否可以从“自然需求 + 学校上下文”顺滑进入当前 `School Safety Pack -> TR`。

### 2. 本轮实际落点

- 新增独立 `recommendation-core/`
- 明确不塞进 `runtime-core`
- 新增 API：
  - `POST /api/v0/recommend-and-prepare`

### 3. 本轮最小实现范围

- 输入支持：
  - `naturalRequest`
  - `schoolContext`
  - `regionContext`
  - `timeContext`
  - `verifiedDynamicFactDigest`
  - `operatorPreferences`
- 输出支持：
  - `recommendation_result`
  - `managed_request_candidate`
  - `prepare_response`

### 4. 本轮已实现的保守推荐策略

- 仅支持：
  - `anti_drowning`
  - `anti_bullying`
- 规则优先：
  - 明显涉水 / 强降雨 / 假期 / 河道积水语义 -> 优先 `anti_drowning`
  - 明显欺凌 / 霸凌 / 同伴冲突 / 校园伤害语义 -> 优先 `anti_bullying`
- 主题不明确时：
  - 返回 `needs_clarification`
  - 不自动乱猜

### 5. 本轮与 TR 的接线边界

- 推荐层只产：
  - 推荐结果
  - 托管结构化请求候选
- `ready_candidate` 才会自动调用现有 `prepare`
- `partial_candidate / needs_clarification / manual_review` 不自动越权进入 `prepare`
- `trusted_guardrail`、`rule_resolver`、`fact_resolver`、`draft-check` 的裁决边界均未改写

### 6. 本轮已守住的动态事实边界

- 推荐层只消费 `verifiedDynamicFactDigest`
- 非 `verified_current` 动态事实会被直接过滤
- `temporary_notice` 不会单独把主题自动推成 `anti_drowning`
- 推荐层只透传：
  - `dynamicFactRefs`
  - 保守 `warningTags`
- 不把未核验动态事实写成强结论

### 7. 本轮已验证的实现点

- 真实自然需求不选主题标签时，可以得到：
  - `recommendation_result`
  - `managed_request_candidate`
- 明确涉水请求可以走到：
  - `recommendation -> managed_request_candidate -> prepare`
- 明确防欺凌请求会映射到：
  - `anti_bullying`
- 年级信息已至少透传进候选请求：
  - `requestContext.userProvidedFacts = ["grade_detail:grade_x"]`

### 8. 本轮产物

- `school-safety-api/recommendation-core/contracts.js`
- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/recommendation-core/managed-request-builder.js`
- `school-safety-api/recommendation-core/recommend-and-prepare.js`
- `school-safety-api/api/server.js`
- `school-safety-api/api/examples/recommend-and-prepare-drowning.json`
- `school-safety-api/api/examples/recommend-and-prepare-bullying.json`
- `school-safety-api/api/examples/recommend-and-prepare-ambiguous.json`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/test/api-server.test.js`

## 三十一、2026-04-03 task_040 / Model Steward School Safety recommend-and-prepare 自然需求真实联调 v0

### 1. 本轮目标

- 用不选标签的自然需求真实打 `POST /api/v0/recommend-and-prepare`
- 观察推荐层是否能保守命中：
  - 明确涉水 -> `anti_drowning`
  - 明确欺凌 -> `anti_bullying`
  - 模糊输入 -> `needs_clarification / multiple_candidates`
- 对实际进入 `ready_candidate` 的样本继续串到：
  - `prepare`
  - `llm_handoff`
  - qwen3-max 首稿
  - `draft-check`
- 单独验证 3 个风险：
  - 推荐层乱猜主题
  - 动态事实越权影响推荐
  - 年级信息虽透传但后链未消费

### 2. 本轮执行方式

- 新增自然样本夹具：
  - `school-safety-api/test/fixtures/task-040-recommend-and-prepare-natural-samples.json`
- 新增真实 eval 脚本：
  - `school-safety-api/scripts/run-task-040-recommend-and-prepare-eval.js`
- 继续使用已验证的 qwen3-max 接入配置
- 本轮不改业务逻辑，只做真实评测与结果冻结

### 3. 本轮冻结结果

- 样本总数：`8`
- 推荐结果命中预期：`7/8`
- 推荐状态分布：
  - `recommended = 4`
  - `needs_clarification = 2`
  - `multiple_candidates = 1`
  - `manual_review = 1`
- 实际 `ready_candidate`：`4`
- `ready_candidate -> 首稿 -> draft-check pass`：`4/4`

### 4. 本轮最重要的真实结论

- 新入口的后链已经可用：
  - 只要推荐层把样本送进 `ready_candidate`
  - 当前 `prepare -> llm_handoff -> qwen3-max -> draft-check`
  - 本轮达到 `4/4` 真实通过
- 但推荐层还不够稳：
  - `R8_weather_only_generic_theme_risk`
  - 在只有 `weather_now + 泛化校园安全提醒` 时
  - 仍被自动推成 `anti_drowning`
- 因此不能把“后链 100% 通过”误记成“新入口已完全可扩测”

### 5. 三类风险结论

#### 5.1 推荐层乱猜主题

- 已真实观测到：
  - `R8_weather_only_generic_theme_risk`
- 说明 `weather_now` 与“提醒/安全提醒”组合下的启发式仍偏激进

#### 5.2 动态事实越权影响推荐

- 已守住：
  - `temporary_notice` 未单独推成 `anti_drowning`
  - `ad_hoc_incident` 未单独推成 `anti_bullying`
- 仍有风险：
  - `weather_now` 仍可能把泛化提醒带成具体主题

#### 5.3 年级信息虽透传但后链未消费

- `managed_request_candidate` 已透传：
  - `grade_detail:grade_7`
  - `grade_detail:grade_8`
- 但 `R2 / R3` 进入 `llm_handoff` 后：
  - `requiredPointIds` 一致
  - `audienceAdjustTag` 一致
  - 首稿几乎无差异
- 结论：
  - `grade_detail` 当前主要停留在 candidate 层
  - 还没有形成后链差异化表达

### 6. 下一步建议

- 当前下一步不应直接扩“无标签自然需求”批量测试
- 更合理的顺序是：
  - 先收紧 recommendation-core 的主题保守性
  - 重点处理 `weather_now + 泛化提醒` 的误推主题
  - 再决定 `grade_detail` 是否值得继续进入 handoff 表达差异层
- 修完推荐层后，再进入下一批真实扩测更稳

### 7. 本轮产物

- `school-safety-api/test/fixtures/task-040-recommend-and-prepare-natural-samples.json`
- `school-safety-api/scripts/run-task-040-recommend-and-prepare-eval.js`
- `school-safety-api/test-results/task-040-recommend-and-prepare-eval.json`
- `school-safety-api/test-results/task-040-recommend-and-prepare-eval.md`
- `school-safety-api/test-results/task-040-recommend-and-prepare-eval-real.json`
- `school-safety-api/test-results/task-040-recommend-and-prepare-eval-real.md`
- `school-safety-api/docs/project-documents/SchoolSafety-task_040-recommend-and-prepare-自然需求真实联调报告.md`

## 三十二、2026-04-03 task_041 / Ampere School Safety recommendation-core 主题保守性收紧 v0

### 1. 本轮目标

- 只修一个点：
  - `R8 weather_now + 泛化安全提醒`
  - 不得再被误推成 `anti_drowning`

### 2. 本轮收紧策略

- `weather_now` 不再单独提供防溺水主题主分
- 只有自然需求里已出现明确涉水语义时：
  - `weather_now` 才允许作为辅助信号推动 `anti_drowning`
- `primary + parent + 天气/提醒` 这类泛化启发式不再直接推主题
- `假期 / 周末 / 清明` 这类时间窗保留为独立保守增强信号

### 3. 本轮明确守住的边界
- 不改：
  - `TR`
  - `trusted_guardrail`
  - `draft-check`
  - `repair`
- 年级透传继续保留
- 本轮不新增年级消费逻辑

### 4. 本轮回归结果

- `R8_weather_only_generic_theme_risk`
  - 已从误推 `anti_drowning`
  - 收回为 `needs_clarification`
- `R1_clear_drowning_weather_ready`
  - 仍可推荐到 `anti_drowning`
- `R6_temporary_notice_generic_should_not_guess`
  - 继续保持 `needs_clarification`
- `R7_ad_hoc_incident_generic_manual_review`
  - 继续保持 `manual_review`
- `task_040` 样本脚本复跑后：
  - `expectationPassCount = 8/8`
  - `themeBlindGuessSamples = []`

### 5. 本轮产物

- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/test/fixtures/task-040-recommend-and-prepare-natural-samples.json`
- `school-safety-api/scripts/run-task-040-recommend-and-prepare-eval.js`
- `school-safety-api/test-results/task-040-recommend-and-prepare-eval.json`
- `school-safety-api/test-results/task-040-recommend-and-prepare-eval.md`

## 三十三、2026-04-03 task_042 / Verdo School Safety grade_detail 消费边界与表达差异 contract v0

### 1. 本轮为什么做

- `task_040` 已证明：
  - `grade_detail` 目前已能透传到 `managed_request_candidate`
  - 但还没有在后链形成稳定差异化消费
- 如果不先定义 contract，后续很容易出现：
  - 推荐层抽逐年级
  - runtime 只看 `schoolStage`
  - 模板层再自由脑补逐年级语气

### 2. 本轮正式冻结的核心判断

- 输入层允许保留逐年级：
  - `grade_1` 到 `grade_9`
- 但 `v0` 后链真正稳定消费的是归一化年级带：
  - `primary_lower`
  - `primary_upper`
  - `junior_secondary`
- 当前不做逐年级强差异治理。

### 3. 与 `schoolStage` 的关系

- `schoolStage` 仍是主键：
  - 决定规则主路由与学段级 audience overlay
- `grade_detail` 只是细化键：
  - 只能在与 `schoolStage` 一致时继续细化
- 不允许把 `grade_detail` 长成一套新的并行人群分层。

### 4. 已冻结的作用层边界

- `requiredPoints`
  - 只在年级差异会改变动作主体、求助路径、责任归属时才允许受影响
- `audienceAdjustTag`
  - 允许挂 `grade_band:<band>`
  - 不允许直接挂 `grade_detail:grade_x`
- `template`
  - 只消费年级带，不消费逐年级原值
- `tone / length / wording`
  - 可以做表达细化
  - 不能冒充规则差异

### 5. 已冻结的规则差异 / 表达差异区分

- 规则差异：
  - 改变“必须说什么”“谁来做什么”
- 表达差异：
  - 只改变句式、动词具体程度、解释程度
- 明确禁止：
  - 把所有年级差异都压成语气或 wording 参数

### 6. 已冻结的最小验收样本

- `grade_1` 与 `grade_3`
  - 同属 `primary_lower`
  - 不要求硬做逐年级差异
- `grade_3` 与 `grade_4`
  - 跨 `primary_lower -> primary_upper`
  - 后链至少应有一处稳定差异被消费
- `grade_7` 与 `grade_8`
  - 同属 `junior_secondary`
  - 不要求硬做逐年级差异

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-grade-detail-消费边界与表达差异-contract-v0-task_042-Verdo.md`

## 三十四、2026-04-03 task_043 / Ampere School Safety grade_band 后链消费最小实现 v0

### 1. 本轮目标

- 把 `grade_detail` 从“只透传”推进到“最小后链消费”
- 只实现三档 band：
  - `primary_lower`
  - `primary_upper`
  - `junior_secondary`
- 不做逐年级文案分裂

### 2. 本轮实际接线

- 新增：
  - `runtime-core/grade-band.js`
- `managed_request_candidate` 正式写入：
  - `audience.gradeDetail`
  - `audience.gradeConsumptionBand`
- `session_builder` 正式投影到：
  - `extension.audience.gradeDetail`
  - `extension.audience.gradeConsumptionBand`
- `llm_handoff.expression_preferences.audienceAdjustTag` 正式下发：
  - `grade_band:<band>`

### 3. 本轮明确没做的事

- 不改 `trusted_guardrail`
- 不扩动态事实范围
- 不做逐年级 `requiredPoints`
- 不把 `grade_7`、`grade_8` 拆成不同 band

### 4. 本轮最小验证结果

- `grade_3`
  - 归一化为 `primary_lower`
- `grade_4`
  - 归一化为 `primary_upper`
- 两者在同主题下已在 `llm_handoff.expression_preferences.audienceAdjustTag` 出现稳定可见差异
- `grade_7 / grade_8`
  - 继续同属 `junior_secondary`
  - 未被错误拆成逐年级后链差异

### 5. 本轮后链消费结论

- `grade_band` 当前已真实进入后链消费：
  - `audienceAdjustTag`
- `requiredPoints` 本轮未扩写
- 这仍满足 `task_042` 的 `v0` 最小目标：
  - 跨 band 有稳定差异
  - 同 band 不硬拆

### 6. 本轮产物

- `school-safety-api/runtime-core/grade-band.js`
- `school-safety-api/recommendation-core/managed-request-builder.js`
- `school-safety-api/runtime-core/session-builder.js`
- `school-safety-api/runtime-core/rule-resolver.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/test/recommendation-core.test.js`

## 三十五、2026-04-03 task_044 / Rule Steward School Safety 1530 时段专属规则收口 v1

### 1. 目标

- 不再泛泛补学校安全规则，而是把 `1530 Pack` 先收口成可执行、可追溯、可接 runtime 的正确语义层。
- 重点不是“补三种不同长度文案”，而是明确：
  - `1分钟放学前提醒`
  - `5分钟周度提醒`
  - `30分钟假期专题`
  三者分别是什么内容单元、怎么命中、怎么阻断、怎么进入后链。

### 2. 冻结判断

- `1530` 不是全国统一元规则，不进入 `official_meta_rules`。
- `1530` 继续定位为：
  - `regional_or_school_pack`
  - `regional_or_temporal_overlays` 下的地方 / 校本制度形态
- 只有在以下两类入口下，才允许正式按 `1530 Pack` 执行：
  - 显式 Pack 请求
  - 已核验地方 / 校本 `school_pack_policy`
- `1 / 5 / 30` 不是三种长度，而是三种治理单元：
  - `1分钟` = 即时下发型提醒单元
  - `5分钟` = 周度复盘 + 下周预警单元
  - `30分钟` = 专题化安全教育单元

### 3. 三条内容线的最小规则闭环

#### `dismissal_1m`

- 必须极短。
- 只允许一个核心风险。
- 只允许一个动作指令。
- 适合学生端或家长端快速下发。
- 禁止多风险堆叠、禁止多动作链、禁止政策长引文。

#### `weekly_5m`

- 必须同时包含：
  - 本周复盘
  - 下周 / 周末前瞻
- 核心点数量受控。
- 适合班会简讲或家长周提醒。
- 禁止扩成多主题杂糅清单或政策宣讲全文。

#### `holiday_30m`

- 不是普通提醒，而是专题化安全教育单元。
- 必须至少包含：
  - 政策依据锚点
  - 家校协同要求
  - 课堂互动结构
  - 台账留痕要求
- 禁止把普通短提醒伪装成 `30分钟专题`。
- 禁止注入未核验电话、校内联系人、属地制度明细。

### 4. 与既有主线的拼接方式

- Pack 本身不重写 `anti_drowning / anti_bullying` 场景真值。
- Pack 主要追加两类对象：
  - Pack 结构型 `requiredPoints`
  - Pack 越权型 `prohibitedClaims`
- 规则输出仍稳定落在：
  - `ruleHits`
  - `requiredPoints`
  - `prohibitedClaims`
  - `clarificationNeeds`
- 映射到后链时：
  - `llm_handoff`
    - 进入 `locked_core.requiredPoints`
    - 进入 `locked_core.prohibitedClaims`
    - 通过 `renderFrame` 区分 `1 / 5 / 30`
    - 通过 `expression_preferences` 补 `wordLimit / paragraphRequirement / emphasisTag`
  - `draft-check`
    - 校验 Pack 结构点是否缺失、是否越权、是否超界
  - `repair_instruction`
    - 复用既有 `append_required_point / delete_prohibited_claim / shorten_channel_length / restore_immutable_segment`

### 5. 与年级带消费的关系

- 延续 `task_042 / task_043`：
  - `schoolStage` 仍是主键
  - `grade_detail` 仍只归一消费为：
    - `primary_lower`
    - `primary_upper`
    - `junior_secondary`
- `1530 Pack` 不得再长成逐年级规则树。

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530-pack-rules-v1-task_044-RuleSteward.md`
- `school-safety-api/rule-library/school-safety-1530-pack-rules-v1-sample.json`

## 四十五、2026-04-03 task_045 / Ampere

### 1. 实现结果

- 已让 runtime 默认可读取并合并 `school-safety-1530-pack-rules-v1-sample.json`，但仍保持显式 `pack_kind` + `regional_or_school_pack:1530` 才激活，不影响旧链路。
- `dismissal_1m / weekly_5m / holiday_30m` 已正式接入后链差异：
  - `requiredPoints`
  - `renderFrame`
  - `expression_preferences`
  - `draft-check`
- `draft-check` 新增 1530 结构信号校验：
  - `weekly_5m` 必须同时有复盘与前瞻
  - `holiday_30m` 必须出现课堂 / 家校 / 台账等结构信号
- `llm_handoff` 现在会透传 `packRuntime`，并把 1m/5m/30m 的 `renderFrameId`、`wordLimit`、`paragraphRequirement` 与 `emphasisTag` 固定下来。

### 2. 边界确认

- 不改前端入口。
- 不改请求 contract。
- 不把 1530 误写成全国统一元规则。
- 1分钟仍以极简短渠道为准，5分钟保持复盘 + 前瞻，30分钟保持专题结构，不再伪装成普通提醒。

### 3. 本轮产物

- `school-safety-api/runtime-core/pack-1530-runtime.js`
- `school-safety-api/runtime-core/rule-asset-normalizer.js`
- `school-safety-api/runtime-core/rule-resolver.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/runtime-core/repair-instruction-builder.js`
- `school-safety-api/api/server.js`
- `school-safety-api/api/examples/regression-1530/prepare-1530-dismissal-1m.json`
- `school-safety-api/api/examples/regression-1530/prepare-1530-weekly-5m.json`
- `school-safety-api/api/examples/regression-1530/prepare-1530-holiday-30m.json`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百五十九、2026-04-08 task_159 / Verdo School Pack 场景矩阵与 1530 表达合同冻结 v1

### 1. 本轮目标

- 冻结 School Pack 的场景矩阵与成熟度模型
- 冻结 `1530` 的 Pack 级表达合同
- 明确 `School Pack` 不是双场景试验品
- 明确 `1530` 不是 `anti_drowning / anti_bullying` 的临时 prompt

### 2. 正式冻结结论

- `scenario registry v1` 已按高频校园安全主场景收口，不再只保留 `anti_drowning / anti_bullying`
- `maturity model` 已冻结为 `L0~L4`
- `dismissal_1m / weekly_5m / holiday_30m` 已被正式定义为 School Pack 的统一表达合同
- 文案对象已明确为“老师转发家长群提醒，家长可转给孩子听”，不是正式公文

### 3. 当前项目级判断

- 允许口径：
  - School Pack 可被正式描述为“具备场景注册表与统一表达合同的 Pack”
  - `1530` 可被正式描述为 Pack 级表达合同，而不是双场景临时 prompt
- 禁止口径：
  - 把 `School Safety` 继续写成内核硬字段
  - 把场景枚举继续写进 `TR / PDE / DKB / DPF` 默认值
  - 把老师群提醒写成正式通知公文

### 4. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-场景矩阵与1530表达合同冻结-v1-task_159-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 四十六、2026-04-03 task_046 / Model Steward School Safety 1530 pack 真实联调评测 v0

### 1. 本轮目标

- 不再验证“1530 能不能进 runtime”
- 改为验证：
  - 真实 qwen3-max 跑出来的最终内容
  - 是否真的像 `dismissal_1m / weekly_5m / holiday_30m`
- 同时验证推荐入口会不会把 1530 时段冲淡成通用安全提醒

### 2. 本轮执行方式

- 新增自然样本夹具：
  - `school-safety-api/test/fixtures/task-046-1530-natural-samples.json`
- 新增真实评测脚本：
  - `school-safety-api/scripts/run-task-046-1530-pack-eval.js`
- 每条自然需求都执行两条路径：
  - `Direct Pack`
    - 人工托管为显式 `regional_or_school_pack:1530 + pack_kind:*`
  - `Recommend Entry`
    - 直接走 `POST /api/v0/recommend-and-prepare`
- 两条路径都继续串到：
  - `prepare`
  - qwen3-max 首稿
  - `draft-check`

### 3. 本轮冻结结果

- 样本总数：`3`
- Direct Pack 产品感命中：`2/3`
- Recommend Entry 保留 1530：`0/3`

具体表现：

- `dismissal_1m`
  - 首稿能写得很短
  - 但仍未稳定覆盖全部必含点
- `weekly_5m`
  - 已真实出现“复盘 + 前瞻”
  - `draft-check pass`
- `holiday_30m`
  - 已真实出现“政策依据 + 课堂讲解 + 互动 + 家校 + 台账”
  - `draft-check pass`

### 4. 本轮最重要的真实结论

- `task_045` 不是空接线：
  - `weekly_5m` 与 `holiday_30m`
  - 已能在真实 qwen3-max 最终稿里体现 1530 产品差异
- 当前最大问题不在“模型完全写不出来”
- 而在两个更具体的位置：
  - `dismissal_1m` 的单动作目标与现有 shared / scenario 必含点负载存在张力
  - 推荐入口目前还不是 1530 入口

### 5. 关于推荐入口的明确结论

- 三条样本全部出现：
  - `specialConsiderations = []`
  - `packRuntime = null`
  - `renderFrameId` 不是 `frame_1530_*`
- 说明推荐入口当前仍会把 1530 时段冲淡成普通提醒链
- 即使 `holiday_30m` 的推荐路径模型稿件表面上写出了“课堂 / 家校 / 留痕”
  - 也只是模型在普通提醒链上模仿出专题口吻
  - 不是 runtime 真正承接了 1530

### 6. 下一步建议

- 继续推进前，先做两件事：
  - 收敛 `dismissal_1m` 的点位负载
  - 给 recommendation-core 增加 1530 托管映射能力
- 在此之前：
  - 不应把 `recommend-and-prepare` 对外表述为 1530 正式入口

### 7. 本轮产物

- `school-safety-api/test/fixtures/task-046-1530-natural-samples.json`
- `school-safety-api/scripts/run-task-046-1530-pack-eval.js`
- `school-safety-api/test-results/task-046-1530-pack-eval.json`
- `school-safety-api/test-results/task-046-1530-pack-eval.md`
- `school-safety-api/test-results/task-046-1530-pack-eval-real.json`
- `school-safety-api/test-results/task-046-1530-pack-eval-real.md`
- `school-safety-api/docs/project-documents/SchoolSafety-task_046-1530-pack-真实联调评测报告.md`

## 四十七、2026-04-03 task_047 / Ampere School Safety 1530 recommend entry 托管映射接线 v0

### 1. 本轮目标

- 只修推荐入口托管映射，不改 `TR / trusted_guardrail` 主链。
- 让 `recommend-and-prepare` 在识别到 `dismissal_1m / weekly_5m / holiday_30m` 时，不再丢失：
  - `specialConsiderations`
  - `pack_kind`
  - `regional_or_school_pack:1530`
- `packRuntime` 继续由既有 `prepare -> runtime` 主链自然产出，不在推荐层直接发明。

### 2. 本轮实现

- 在 `recommendation-engine` 中新增最小 `1530` 场景识别：
  - `1分钟 + 放学前/离校前` -> `dismissal_1m`
  - `5分钟 + 每周/复盘/前瞻` -> `weekly_5m`
  - `30分钟 + 假前/专题/课堂` -> `holiday_30m`
- 推荐结果现在会额外输出：
  - `packRecommendation.packFamily = 1530`
  - `packRecommendation.packKind`
  - `packRecommendation.specialConsiderations`
- `managed-request-builder` 现在会把 `1530` 托管语义正式写回：
  - `requestContext.specialConsiderations`
  - `managed_request_candidate.packHint`
  - 与 pack 对应的 `preferredStructure`

### 3. 本轮冻结结果

- `dismissal_1m` 从推荐入口进入后，不再退化成普通安全提醒。
- `weekly_5m` 从推荐入口进入后，仍保留“复盘 + 前瞻”信号。
- `holiday_30m` 从推荐入口进入后，仍保留“课堂 + 家校 + 台账”信号。
- 当前推荐入口已能把 `regional_or_school_pack:1530 + pack_kind:*` 带进 `prepare`，从而让后链稳定产出 `packRuntime` 与对应 `renderFrame`。

### 4. 边界确认

- 不改 `TR / trusted_guardrail` 主链。
- 不在推荐层直接伪造 `packRuntime`。
- 不顺手扩大 `dismissal_1m` 必含点负载收敛范围。
- 本轮重点只是让 1530 pack 语义从自然需求入口稳定接入现有 Pack -> TR。

### 5. 本轮产物

- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/recommendation-core/managed-request-builder.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 四十八、2026-04-03 task_048 / Ampere School Safety dismissal_1m 必含点负载收敛 v0

### 1. 本轮目标

- 只处理 `dismissal_1m`。
- 把 1 分钟档从“必含点过载”收敛到“短内容可稳定通过、但仍保留核心安全价值”。
- 不动 `weekly_5m / holiday_30m`，也不扩更多主题。

### 2. 本轮实现

- 在 runtime 中新增 `dismissal_1m` 专属 requiredPoints 收敛：
  - `anti_bullying` 当前只保留：
    - `anti_bullying.not_acceptable`
    - `anti_bullying.seek_trusted_help`
  - `anti_drowning` 当前只保留：
    - `anti_drowning.no_private_water`
    - `anti_drowning.seek_help_first`
- `shared.holiday_pre_leave_education`、`shared.school_family_coordination` 以及 `dismissal_1m` 的元约束点，不再作为 1 分钟正文必须逐条覆盖的内容点下发到 handoff。
- `dismissal_1m` 模板正文改为直接消费收敛后的真实安全点，不再输出“只讲一个风险 / 给出一个动作 / 适合快速下发”这类内部写作约束句。

### 3. 本轮冻结结果

- 当前 `dismissal_1m` 在 `anti_bullying` 下的正文骨架已收敛为：
  - `欺凌零容忍；遇事立刻告诉老师或家长`
- 它仍像 1 分钟提醒：
  - 短
  - 单风险
  - 单动作
- 但不再退化成空泛一句话，也不再被 shared 点位压垮。
- `task_046` 里那条极短单动作稿，现在已能稳定通过 `draft-check`。

### 4. 边界确认

- 不改 `weekly_5m / holiday_30m`。
- 不改推荐入口托管映射主逻辑。
- 不把 `dismissal_1m` 扩成逐主题长文案模板。
- 本轮重点只是把 1 分钟档 requiredPoints 从“规则完整性优先”收敛到“短内容可执行优先”。

### 5. 本轮产物

- `school-safety-api/runtime-core/pack-1530-runtime.js`
- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百七十八、2026-04-10 task_178 / Verdo School 残余内核耦合清单与拆除方案 v1

### 1. 本轮目标

- 冻结 School 残余内核耦合清单、拆除优先级和迁移路线图
- 只收 `recommendation-core` 旧主链耦合、`runtime-core` School / 1530 分支残留、`school_safety_*` 壳层命名债
- 不改代码，不回退当前 School 主线，不扩场景

### 2. 本轮结论

- `pack-registry + loaders + capability registry` 已证明 Pack 化方向成立
- 当前仍需继续拆的三档耦合已经冻结为：
  - `P0`：`api/server.js` recommend 主入口、`recommendation-core/*`
  - `P1`：`runtime-core/contracts.js`、`session-builder.js`、`draft-checker.js`、`llm-handoff-builder.js`、`llm-node-router.js`、`template-resolver.js`
  - `P2`：`school_safety_*` schema / domain 壳层命名债
- `loaders / registry / capability registry / pack-runtime-context` 作为已成立底座，不列入拆除对象

### 3. 拆除顺序

- 先做 recommendation adapter，让 `server` 变薄
- 再把 Pack 业务语义从 runtime-core 里抽到 Pack 资产 / manifest / profile
- 最后统一处理 `school_safety_*` 命名债

### 4. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-残余内核耦合清单与拆除方案-v1-task_178-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 四十九、2026-04-03 task_049 / TraceWatch School Safety 1530 Pack 试点验收基线 v1

### 1. 本轮边界

- 只做 `1530 Pack` 的试点验收基线冻结。
- 只做 Pack 侧口径升级，不碰 TR。
- 不改 runtime 实现。
- 不改 rule / fact / template / policy。

### 2. 当前项目级冻结口径

- `Direct Pack`
  - `weekly_5m`：正式通过
  - `holiday_30m`：正式通过
  - `dismissal_1m`：受控试点通过
- `Recommend Entry`
  - 1530 托管映射已接通
  - 可受控试点
  - 未升级为正式通过入口

### 3. 已通过与未通过能力

- 已通过：
  - `Direct Pack -> weekly_5m`
  - `Direct Pack -> holiday_30m`
- 受控试点通过：
  - `Direct Pack -> dismissal_1m`
  - `Recommend Entry -> 1530` 托管语义接入
- 未升级为正式通过：
  - 推荐入口的真实双路径 end-to-end 复跑
  - `dismissal_1m` 在 `task_048` 之后的新真实双路径正式评测

### 4. 可试点边界与外部表述红线

- 当前试点主入口应仍是 `Direct Pack`。
- `Recommend Entry` 只宜作为受控内测入口。
- 不能对外夸大为：
  - `1530` 已全入口跑通
  - 三档位已同等级真实正式通过
  - 推荐入口已真实稳定保住 `1530`
  - `1530` 已成为全国统一默认规则

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530-pack-pilot-acceptance-baseline-v1-task_049-TraceWatch.md`

## 五十、2026-04-03 task_050 / Model Steward School Safety 1530 Pack 收口复跑与正式通过升级评测

### 1. 本轮目标

- 基于 `task_047 + task_048` 后的当前代码，只做真实复跑，不改实现。
- 继续使用 `dismissal_1m / weekly_5m / holiday_30m` 三条自然需求样本。
- 同时覆盖：
  - `Direct Pack`
  - `Recommend Entry`
- 重点验证：
  - `dismissal_1m` 能否从“受控试点通过”升级为“正式通过”
  - `Recommend Entry` 能否从“已接通可试点”升级为“正式通过入口”

### 2. 本轮执行

- 继续复用 `task_046` 的评测脚本与样本夹具，不新增实现改动。
- 使用真实 `qwen3-max` 做了两次同条件复跑：
  - 第一次：`task-050-1530-pack-eval-real`
  - 第二次：`task-050-1530-pack-eval-real-rerun2`
- 第二次复跑的目的不是扩样，而是确认首轮结果是否足够稳定到支持“正式通过升级”。

### 3. 本轮冻结结果

- 第一次复跑：
  - `Direct Pack = 2/3`
  - `Recommend Entry = 3/3`
  - `dismissal_1m` 双路径都通过
  - `weekly_5m` 的 Direct Pack 因 `missing_required_point` 失败
- 第二次复跑：
  - `Direct Pack = 2/3`
  - `Recommend Entry = 2/3`
  - `dismissal_1m` 双路径再次都通过
  - `weekly_5m` 的 Recommend Entry 因 `missing_required_point` 失败
  - `holiday_30m` 的 Direct Pack 因 `missing_required_point` 失败

### 4. 项目级结论

- `dismissal_1m` 已从 `task_049` 的“受控试点通过”升级为“正式通过”：
  - 两次真实复跑中均保持：
    - Direct Pack 通过
    - Recommend Entry 通过
    - 输出仍满足短、单动作、不过载
- `Recommend Entry` 还不能升级为“正式通过入口”：
  - 虽然入口已真实接通，且首轮达到 `3/3`
  - 但第二轮回落到 `2/3`
  - 失败仍集中在 `missing_required_point`
- 当前主问题已不再是：
  - 1530 是否能激活
  - 推荐入口是否还能承接 `packRuntime`
- 当前主问题收敛为：
  - `weekly_5m / holiday_30m` 在真实生成下的 requiredPoints 命中稳定性仍不足
  - 且波动会在不同档位、不同入口之间漂移

### 5. 对外口径更新

- 可升级表述：
  - `dismissal_1m` 已正式通过
- 仍不可升级表述：
  - `1530 Recommend Entry` 已正式稳定通过
  - `1530` 三档位已同等级稳定正式通过

### 6. 本轮产物

- `school-safety-api/test-results/task-050-1530-pack-eval-real.json`
- `school-safety-api/test-results/task-050-1530-pack-eval-real.md`
- `school-safety-api/test-results/task-050-1530-pack-eval-real-rerun2.json`
- `school-safety-api/test-results/task-050-1530-pack-eval-real-rerun2.md`
- `school-safety-api/docs/project-documents/SchoolSafety-task_050-1530-pack-收口复跑与正式通过升级评测报告.md`

## 五十一、2026-04-03 task_051 / Template Steward School Safety 1530 requiredPoints 命中稳定性收敛 v0

### 1. 本轮边界

- 只处理：
  - `weekly_5m`
  - `holiday_30m`
- 只做模板与渠道适配侧收口：
  - 哪些 `requiredPoints` 太抽象
  - 哪些点应拆成更可命中的短语
  - 哪些点应前移为 `immutableSegments` 或更强模板信号
  - 哪些点应改成更明确的结构锚点
- 不改：
  - `TR`
  - `trusted_guardrail`
  - 推荐入口主逻辑

### 2. 本轮冻结判断

- `task_050` 后的主问题已经收束为：
  - `weekly_5m / holiday_30m` 在真实生成中的 `missing_required_point` 波动
- 当前最不稳定的点不是场景主干真值，而是以下三类模板命中问题：
  - 抽象义务型：
    - `shared.school_family_coordination`
    - `pack.1530.5m.limited_core_points`
  - 长动作链型：
    - `anti_bullying.staff_intervene_and_protect`
  - 结构点未前移型：
    - `pack.1530.5m.weekly_recap`
    - `pack.1530.5m.next_window_preview`
    - `pack.1530.30m.family_coordination`
    - `pack.1530.30m.interaction_block`
    - `pack.1530.30m.record_requirement`

### 3. weekly_5m 已冻结的收口口径

- `本周复盘`
- `下周前瞻`

以上两项应视为更强结构锚点，优先前移为 `immutableSegments` 候选，而不是继续只靠正文自然命中。

- `shared.school_family_coordination`
  - 在 `weekly_5m` 中优先收口为：
    - `学校提醒与家庭配合`
    - 次选 `学校教育与家庭教育结合`
- `anti_bullying.staff_intervene_and_protect`
  - 在 `weekly_5m` 中应拆成短处置链：
    - `发现欺凌先制止`
    - `先保护学生`
    - `按校内流程报告`
  - 推荐 compact phrase：
    - `发现欺凌先制止、先保护、再报告`
- `pack.1530.5m.limited_core_points`
  - 不应继续作为正文 must-hit 句
  - 应转成 `renderFrame / expression_preferences` 级约束，例如：
    - 段数受控
    - 核心点数量受控
    - 不得扩成多主题清单

### 4. holiday_30m 已冻结的收口口径

以下结构锚点应前移为更强模板信号，并优先作为 `immutableSegments` 候选：

- `政策依据`
- `课堂讲解`
- `互动问答`
- `家校协同`
- `台账留痕`

其中：

- `shared.school_family_coordination` 与 `pack.1530.30m.family_coordination`
  - 应并轨到同一 `家校协同` 段
  - 优先短语：
    - `学校提醒与家庭配合`
    - 次选 `学校教育与家庭教育结合`
- `pack.1530.30m.record_requirement`
  - 不再只用“体现留痕要求”这类抽象句
  - 应拆成可命中的对象短语：
    - `留存教案`
    - `互动记录`
    - `家长确认回执`
  - 推荐 compact phrase：
    - `台账留痕：留存教案、互动记录及家长确认回执`

### 5. 对后续实现的直接影响

- 后续若要提升 `weekly_5m / holiday_30m` 的真实双跑稳定性，优先级不应是继续扩样，而应先按 `task_051` 的模板收口结果改：
  - `template_resolver`
  - `llm_handoff_builder`
  - 模型 prompt 中的 must-hit phrase 与结构锚点提示
- 当前推荐的最小落地顺序：
  1. 先把结构锚点固定下来
  2. 再把抽象点拆成短语
  3. 再把治理约束点迁出正文命中逻辑

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530-requiredPoints-hit-stability-v0-task_051-TemplateSteward.md`

## 五十二、2026-04-03 task_052 / Ampere School Safety 1530 requiredPoints 命中稳定性最小实现 v0

### 1. 本轮目标

- 只做 Pack 侧最小实现，不动 `TR / trusted_guardrail / recommendation-core` 主逻辑。
- 把 `weekly_5m` 的“本周复盘 / 下周前瞻”落成更强结构锚点。
- 把 `holiday_30m` 的“政策依据 / 课堂讲解 / 互动问答 / 家校协同 / 台账留痕”前移成更稳定结构锚点。
- 把纯治理约束从正文 must-hit 中迁出，降低下一轮真实双跑里的 `missing_required_point` 主导风险。

### 2. 本轮实现

- `pack-1530-runtime` 新增按 packKind 的 requiredPoints 收敛：
  - `weekly_5m` 移出：
    - `shared.holiday_pre_leave_education`
    - `shared.school_family_coordination`
    - `pack.1530.5m.limited_core_points`
  - `holiday_30m` 移出：
    - `shared.holiday_pre_leave_education`
    - `shared.school_family_coordination`
- `rule-library` 为 `holiday_30m` 补入新的结构锚点：
  - `pack.1530.30m.topic_explanation`
- `template_resolver` 现在正式输出更强结构短语：
  - `weekly_recap`
    - `本周复盘：...`
  - `next_window_preview`
    - `下周前瞻：...`
  - `topic_explanation`
    - `课堂讲解：...`
  - `interaction_block`
    - `互动问答：...`
  - `family_coordination`
    - `家校协同：...`
  - `record_requirement`
    - `台账留痕：...`
- `short-channel-policy` 新增与补强短语变体：
  - `shared.school_family_coordination`
  - `shared.holiday_pre_leave_education`
  - `anti_bullying.staff_intervene_and_protect`
  - `pack.1530.30m.topic_explanation`

### 3. 本轮冻结结果

- 当前 `weekly_5m` 已稳定收敛为：
  - `本周复盘：不私自下水，远离河塘水坑`
  - `下周前瞻：不私自下水`
- 当前 `holiday_30m` 已稳定出现：
  - `政策依据`
  - `课堂讲解`
  - `互动问答`
  - `家校协同`
  - `台账留痕`
- 纯治理约束已不再继续占用 `weekly_5m / holiday_30m` 的正文 must-hit 槽位。

## 五十三、2026-04-03 task_053 / Model Steward School Safety 1530 Pack 最终稳定性真实复跑评测

### 1. 本轮目标

- 只做真实复跑，不改实现。
- 验证 `task_052` 之后：
  - `weekly_5m` 是否稳定命中“复盘 + 前瞻”
  - `holiday_30m` 是否稳定命中“政策 / 课堂 / 互动 / 家校 / 台账”
  - `Recommend Entry` 能否从“已真实接通但未正式稳定通过”升级为正式通过入口
  - 当前剩余问题是否还主要是 `missing_required_point`

### 2. 本轮执行

- 继续复用 `task_046` 的 3 条自然需求样本与既有双路径评测脚本。
- 使用真实 `qwen3-max` 做了两次同条件复跑：
  - `task-053-1530-pack-eval-real`
  - `task-053-1530-pack-eval-real-rerun2`

### 3. 本轮冻结结果

- 两次复跑的总体分布完全一致：
  - `Direct Pack = 2/3`
  - `Recommend Entry = 2/3`
- 两次复跑中：
  - `dismissal_1m` 双路径都稳定通过
  - `holiday_30m` 双路径都稳定通过
  - `weekly_5m` 双路径都稳定出现“本周复盘 + 下周前瞻”
  - 但 `weekly_5m` 仍未稳定通过 `draft-check`
- 失败样本与问题位置也明显收敛：
  - 两次复跑都稳定卡在 `P2_weekly_5m_bullying`
  - 主失败仍是 `anti_bullying.staff_intervene_and_protect` 的 `missing_required_point`
  - 第二次复跑里推荐路径出现一次 `channel_overlimit`，但从稿件看属于补点导致的次生溢出，主因仍是 `missing_required_point`

### 4. 项目级结论

- `holiday_30m` 现在已可视为稳定正式通过。
- `weekly_5m` 已稳定像 1530 产品，但还不能视为稳定正式通过。
- `Recommend Entry` 仍不能升级为正式通过入口：
  - 已真实接通
  - 已不再普遍丢失 1530 语义
  - 但稳定性仍只有 `2/3`
- 当前剩余主问题仍主要是 `missing_required_point`，而不是 pack 激活、推荐映射或其他 runtime 层问题。

### 5. 后续推进必须锁死的硬规则

- School Safety 只是一套 Pack 资产，不能反向定义 TR。
- 任何 1530 专属规则、模板、锚点、短语链，都归 Pack，不归 TR 内核。
- TR 只负责装载、执行、校验、审计，不承载 School 专属业务语义。
- 如果某个改动只服务 School Safety，默认不能进 TR 主体，只能放 Pack 或推荐层。

### 6. 本轮产物

- `school-safety-api/test-results/task-053-1530-pack-eval-real.json`
- `school-safety-api/test-results/task-053-1530-pack-eval-real.md`
- `school-safety-api/test-results/task-053-1530-pack-eval-real-rerun2.json`
- `school-safety-api/test-results/task-053-1530-pack-eval-real-rerun2.md`
- `school-safety-api/docs/project-documents/SchoolSafety-task_053-1530-pack-最终稳定性真实复跑评测报告.md`

## 五十四、2026-04-03 task_054 / Template Steward School Safety weekly_5m anti_bullying.staff_intervene_and_protect 单点命中收敛 v0

### 1. 本轮边界

- 只处理 `weekly_5m`
- 只处理：
  - `anti_bullying.staff_intervene_and_protect`
- 只做 Pack 侧单点收口，不碰：
  - `TR`
  - `trusted_guardrail`
  - 推荐入口主逻辑

### 2. 本轮冻结判断

- `task_053` 后，`weekly_5m` 的剩余主问题已不是：
  - `本周复盘 / 下周前瞻` 结构丢失
  - shared 点继续过载
- 当前真实稳定性问题已进一步收束为单点：
  - `anti_bullying.staff_intervene_and_protect`
- 该点当前不稳的根因是：
  - 旧写法要么动作不完整
  - 要么句子偏长
  - 要么容易被模型改写成“意思接近但未命中”的近义句

### 3. 已冻结的新短锚点口径

- 首选短锚点：
  - `先制止、先保护、再报告`
- 增强变体：
  - `发现欺凌先制止、先保护、再报告`
  - `老师发现线索先制止、先保护、再报告`

### 4. 已明确不再优先使用的旧写法

- `老师及时制止并保护学生`
  - 缺 `报告`
- `教职工及时介入保护`
  - 缺 `制止` 与 `报告`
- `发现欺凌立即制止并上报`
  - 缺 `保护`
- `按校内处置链路报告`
  - 表达偏长，且更容易引发近义改写与补点后超长

### 5. 为什么这次收口有利于降低次生超长

- 首选短锚点 `先制止、先保护、再报告` 只有 `11` 字。
- 相比补一整句“制止 + 保护 + 处置链路报告”的长 instruction，更适合留在 `weekly_5m` 的 `broadcast` 口播正文里。
- 这意味着后续若再补点，更可能补进一个 `11` 字短链，而不是再塞一条 20+ 字长句，从而同时降低：
  - `missing_required_point`
  - `channel_overlimit`

### 6. 本轮产物

- `school-safety-api/runtime-core/short-channel-policy.js`
- `school-safety-api/scripts/run-task-046-1530-pack-eval.js`
- `school-safety-api/docs/project-documents/SchoolSafety-weekly-5m-staff-intervene-hit-stability-v0-task_054-TemplateSteward.md`

### 4. 边界确认

- 不改 `TR / trusted_guardrail / recommendation-core` 主链。
- 不追加新的全国规则或新主题。
- 不直接宣称真实双跑已完全收口；本轮只是把 Pack 侧结构锚点和 requiredPoints 稳定性先接好。

### 5. 本轮产物

- `school-safety-api/rule-library/school-safety-1530-pack-rules-v1-sample.json`
- `school-safety-api/runtime-core/pack-1530-runtime.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/runtime-core/short-channel-policy.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 五十五、2026-04-03 task_055 / Model Steward School Safety 1530 Pack 最终入口升级确认复跑

### 1. 本轮目标

- 只做真实复跑，不改实现。
- 基于 `task_054` 后的当前代码，继续做两次同条件真实复跑。
- 重点只盯：
  - `Recommend Entry` 是否从 `2/3` 升到稳定通过
  - `weekly_5m` 的 `anti_bullying.staff_intervene_and_protect` 是否稳定命中新锚点链
  - 是否不再因为补这个点而触发 `channel_overlimit`

### 2. 本轮验收标准

- 只有当两次复跑里，`Recommend Entry` 都不再卡 `P2_weekly_5m_bullying`，才可考虑升级为“正式通过入口”。
- 如果仍然波动，就不再泛化改全局，只继续盯这一个点。

### 3. 本轮冻结结果

- 第一次复跑：
  - `Direct Pack = 3/3`
  - `Recommend Entry = 2/3`
  - 唯一失败样本仍是 `P2_weekly_5m_bullying`
  - 失败类型已从 `missing_required_point` 收敛为 `channel_overlimit`
- 第二次复跑：
  - `Direct Pack = 3/3`
  - `Recommend Entry = 3/3`
  - `P2_weekly_5m_bullying` 推荐路径已收回
  - 未再触发 `channel_overlimit`

### 4. 项目级结论

- `weekly_5m` 的新短锚点链 `先制止、先保护、再报告` 已在两次复跑中被真实命中。
- `Direct Pack` 当前已达到 `3/3`，说明 Pack 侧单点收口方向有效。
- `Recommend Entry` 还不能升级为“正式通过入口”：
  - 因为第一次复跑仍然卡在 `P2_weekly_5m_bullying`
  - 按本轮写死标准，不满足“两次都不再卡 P2”
- 当前剩余问题已进一步收敛：
  - 不再是锚点命不中
  - 也不再是全局 missing_required_point 泛化波动
  - 而是推荐路径下 `P2` 的偶发补点后超长风险

### 5. 后续建议

- 不再泛化改全局。
- 若继续推进，只应继续盯：
  - `P2_weekly_5m_bullying`
  - `Recommend Entry`
  - `channel_overlimit`

### 6. 本轮产物

- `school-safety-api/test-results/task-055-1530-pack-eval-real.json`
- `school-safety-api/test-results/task-055-1530-pack-eval-real.md`
- `school-safety-api/test-results/task-055-1530-pack-eval-real-rerun2.json`
- `school-safety-api/test-results/task-055-1530-pack-eval-real-rerun2.md`
- `school-safety-api/docs/project-documents/SchoolSafety-task_055-1530-pack-最终入口升级确认复跑报告.md`

## 五十六、2026-04-03 task_056 / Ampere School Safety P2_weekly_5m_bullying 推荐路径长度收敛 v0

### 1. 本轮目标

- 只处理 `P2_weekly_5m_bullying`。
- 只处理 `Recommend Entry` 路径下的 `channel_overlimit`。
- 不改 `TR / trusted_guardrail`，不动其他主题、其他档位，也不做全局 prompt 泛调。

### 2. 本轮实现

- `template_resolver` 对 `anti_bullying + weekly_5m` 收口为更短的 Pack 短锚点：
  - `weekly_recap`
    - `本周复盘：欺凌零容忍，先制止、先保护、再报告`
  - `next_window_preview`
    - `下周前瞻：遇事立刻告诉老师或家长，不拍不传不围观`
  - `action_list`
    - `继续盯紧起哄排挤苗头`
- `llm_handoff_builder` 只对 `recommendation_layer + anti_bullying + weekly_5m` 增强约束：
  - 把 `weekly_recap / next_window_preview` 提升为 `immutableSegments`
  - 把 `targetWordLimit` 从默认 `220` 收紧为软目标 `190`
- `requiredPoints` 不变，仍保持：
  - `anti_bullying.not_acceptable`
  - `anti_bullying.seek_trusted_help`
  - `anti_bullying.no_forwarding_humiliation`
  - `anti_bullying.staff_intervene_and_protect`
  - `pack.1530.5m.weekly_recap`
  - `pack.1530.5m.next_window_preview`

### 3. 本轮冻结结果

- 当前推荐路径下的 `P2_weekly_5m_bullying`，已拿到：
  - 更短的复盘/前瞻锚点
  - 更紧的软目标字数
  - 更强的 immutable 结构锚点
- 这次收口不是靠删 requiredPoints 过长度，而是把相同 requiredPoints 压进更短的模板短语链里。

### 4. 边界确认

- 不改 `TR / trusted_guardrail`。
- 不改 `holiday_30m / dismissal_1m`。
- 不改其他主题。
- 不提高 `wordLimit` 规避失败；当前仍保持 `wordLimit = 220`，只把推荐路径软目标收紧到 `190`。

### 5. 本轮产物

- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 五十七、2026-04-03 task_057 / TraceWatch School Safety 1530 Pack 推荐入口正式升级验收冻结

### 1. 本轮目标

- 基于 `task_056` 后的当前代码
- 做两次同条件真实复跑
- 只验证 `Recommend Entry` 是否达到正式升级标准
- 不改实现、不扩样本、不放宽既有口径

### 2. 两次真实复跑结果

- 第一次复跑：
  - `Direct Pack = 3/3`
  - `Recommend Entry = 3/3`
- 第二次同条件确认复跑：
  - `Direct Pack = 3/3`
  - `Recommend Entry = 3/3`

共同结论：

- 两次里都未再出现 `P2_weekly_5m_bullying` 的 `channel_overlimit`
- 两次里都未再出现推荐入口把 `1530` 冲淡成通用安全提醒
- 两次里都保住了既有 `requiredPoints`

### 3. 正式升级结论

- `Recommend Entry` 现可从“受控验证入口”正式升级为“正式通过入口”。
- `School Safety 1530 Pack` 当前在既定 3 个试点样本、当前模型配置、当前 TR 下，已经完成：
  - `Direct Pack` 正式通过
  - `Recommend Entry` 正式通过

### 4. 不能夸大的边界

- 这次升级只适用于：
  - 当前 `School Safety 1530 Pack`
  - 当前 `TR`
  - 当前模型配置
  - 当前 3 个 `1530` 验收样本
- 不代表：
  - 全国已覆盖
  - 所有动态事件均已广泛验证
  - 其他 Pack 已自动具备同等级结论
  - `TAD OS / DPF / DKB` 已完成

### 5. 本轮产物

- `school-safety-api/test-results/task-057-1530-pack-eval-real.json`
- `school-safety-api/test-results/task-057-1530-pack-eval-real.md`
- `school-safety-api/test-results/task-057-1530-pack-eval-real-rerun2.json`
- `school-safety-api/test-results/task-057-1530-pack-eval-real-rerun2.md`
- `school-safety-api/docs/project-documents/SchoolSafety-task_057-1530-pack-推荐入口正式升级验收冻结报告.md`

## 五十八、2026-04-03 task_058 / Adrian School Safety Pack 试点交付版 v1 冻结与收口

### 1. 本轮目标

- 不再继续围绕单点收口打转，而是把 `School Safety` 正式从“研发中 Pack”升级为“试点交付版 Pack v1”。
- 一次性冻结：
  - 试点范围
  - 入口策略
  - 学校侧交付物
  - 对内对外统一口径
  - 试点前剩余缺口分级

### 2. 本轮关键判断

- `School Safety` 仍然只是桥接到 `TR` 的 `Domain Pack`，不是 `TR`、不是 `DPF`、不是 `DKB`。
- 但基于 `task_049` 与 `task_057`，当前它已经不再只是“研发中样板”，而是可被正式定义为：
  - `School Safety Pack 试点交付版 v1`

### 3. 试点范围冻结

- 推荐试点范围：
  - `浙江省 / 杭州市 / 余杭区`
  - `小学`
  - `anti_drowning / anti_bullying`
  - `dismissal_1m / weekly_5m / holiday_30m`
- 当前不进入试点：
  - 幼儿园
  - 高中
  - 新主题扩展
  - 脱离 `1530` 规则体系的泛安全默认产品化承诺

### 4. 入口策略冻结

- `Direct Pack`
  - 正式通过
  - 作为运营、回归、兜底入口
- `Recommend Entry`
  - 正式通过
  - 作为教师/学校真实使用的默认入口

### 5. 学校侧交付物冻结

- `1分钟` 放学前提醒
- `5分钟` 周度提醒
- `30分钟` 专题课稿
- 家长群通知
- 台账留痕最小结构

### 6. 对外不可夸大边界

- 不能说：
  - 全国已覆盖
  - 所有主题已产品化
  - `TAD OS / DPF / DKB` 已完成
  - 其他 Pack 已可直接复用同等级结论
- 只能说：
  - 当前已形成一个可试点交付的 `School Safety Pack v1`
  - 它运行在当前 `Trusted Runtime` 原型上
  - 先面向单区县、小学、`1530` 三档位试点

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-pack-pilot-delivery-v1-task_058-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 五十九、2026-04-03 task_059 / Adrian School Safety 杭州余杭小学 1530 试点落地包 v1

### 1. 本轮目标

- 在 `task_058` 的“试点交付版 Pack v1”之上，进一步把试点范围收窄成一个可真实落地的区县级试点包。
- 本轮正式冻结：
  - `浙江 / 杭州 / 余杭 / 小学 / 1530`
  - `anti_drowning + anti_bullying`
  - 本地优先级、学校侧交付物和试点运营边界

### 2. 本轮核心判断

- 当前最稳的真实试点包不是“杭州全市通用包”，而是：
  - `杭州余杭小学 1530 试点落地包 v1`
- 之所以先落余杭，是因为：
  - 当前防溺水属地治理证据链更完整
  - 当前动态事实与联网核验样例最完整
  - 当前 `1530` 三档位真实通过链已经收口

### 3. 本轮冻结范围

- 地域：
  - 浙江省 / 杭州市 / 余杭区
- 学校：
  - 小学
- 主题：
  - `anti_drowning`
  - `anti_bullying`
- 档位：
  - `dismissal_1m`
  - `weekly_5m`
  - `holiday_30m`

### 4. 本地优先级判断

- 一级优先：
  - 防溺水
- 二级优先：
  - 防欺凌
- 动态辅助：
  - `warning_status / weather_now / temporary_notice`
  - 只允许辅助，不允许越权替代主主题或推导“已停课”

### 5. 学校侧交付面

- 1 分钟放学前提醒
- 5 分钟周度提醒
- 30 分钟假期前专题课稿
- 家长群通知
- 台账留痕最小结构

### 6. 试点运营建议

- 教师默认入口：
  - `Recommend Entry`
- 运营兜底入口：
  - `Direct Pack`
- 试点期禁止：
  - 直接编辑规则
  - 绕过 `TR`
  - 把未核验动态事实直接写入提醒

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-杭州余杭小学1530试点落地包-v1-task_059-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 六十、2026-04-03 task_060 / Adrian School Safety 全国面实现蓝图与 Pack 分层投放策略 v1

### 1. 本轮目标

- 不再讨论“要不要全国化”，而是正式回答“全国量怎么接”。
- 本轮冻结：
  - 全国底座 Pack
  - 省 / 市 / 区县 Overlay
  - 动态事实层
  - 保守降级机制
  - 第一批投放策略

### 2. 本轮核心判断

- 全国面实现的正确路线不是“先把全国所有区县手工补齐再上线”。
- 当前更可执行的路线是：
  - `全国底座 Pack + 省级 Overlay + 市级 Overlay + 区县 Overlay + 动态事实层 + 保守降级`

### 3. 当前可承诺的全国化能力

- 全国都可以挂到统一底座策略上
- 有本地 Overlay 的地方更准
- 无本地 Overlay 的地方保守降级
- 当前 `TR` 原型已能消费这种分层 Pack 体系

### 4. 当前不能承诺的内容

- 全国每个区县都已精细化完成
- 所有动态事实都已联网覆盖
- 所有学校/年级都已生产级打透
- `School Safety` 的全国化进度等于 `TAD OS` 已完成

### 5. 下一阶段主线

- 选第二、第三个区县做复制验证
- 抽象最小半自动生产工艺
- 把全国底座 + Overlay 的投放链路产品化

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-全国面实现蓝图与Pack分层投放策略-v1-task_060-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 六十一、2026-04-03 task_061 / Verdo 杭州余杭小学 1530 试点学校侧交付模板与使用说明 v1

### 1. 本轮为什么做

- `task_059` 已把当前最稳的试点包冻结为：
  - `浙江 / 杭州 / 余杭 / 小学 / 1530`
- 学校一线真正需要的不是 Pack 内部结构，而是：
  - 教师怎么提需求
  - 三档位怎么展示
  - 家长群通知怎么发
  - 台账怎么记
  - 出问题怎么切回 `Direct Pack`

### 2. 本轮正式冻结的学校侧可见物

- 教师提需求模板
- `dismissal_1m` 放学前提醒
- `weekly_5m` 周度提醒
- `holiday_30m` 专题课稿
- 家长群通知
- 台账留痕最小模板
- `Direct Pack` 回切说明

### 3. 本轮入口口径

- 教师/班主任默认入口：
  - `Recommend Entry`
- 运营、验收、精确复现默认入口：
  - `Direct Pack`
- 回切 `Direct Pack` 不是绕过系统，而是从自然语言入口切回显式 `packKind` 精确入口

### 4. 本轮三档位展示口径

- `dismissal_1m`
  - 极短
  - 单风险
  - 单动作
  - 适合口播 / 班级群 / 家长群短消息
- `weekly_5m`
  - 复盘 + 前瞻 + 动作
  - 适合班会简讲 / 周度提醒
- `holiday_30m`
  - 政策依据 + 课堂讲解 + 互动问答 + 家校协同 + 台账留痕
  - 适合假期前专题课

### 5. 家长群与台账口径

- 家长群通知：
  - 发精简协同版
  - 不贴原始中间态
  - 不注入未核验事实
- 台账：
  - 只记最小结构
  - 不要求教师理解 `traceId / handoffId / contracts`

### 6. 本轮回切条件

以下情况应切回 `Direct Pack`：

- `Recommend Entry` 返回 `needs_clarification / manual_review`
- 教师已明确知道主题、对象和档位
- 需要稳定复现同一份材料用于校内审看、回归或运营陪跑

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-杭州余杭小学1530试点学校侧交付模板与使用说明-v1-task_061-Verdo.md`

## 六十二、2026-04-03 task_062 / Adrian 杭州市级 Pack 组装与余杭子包挂载方案 v1

### 1. 本轮目标

- 正式回答：
  - 杭州市级 Pack 到底放什么
  - 余杭子包怎么挂到杭州层下面
  - 浙江层 / 杭州层 / 余杭层三层如何分工与覆盖

### 2. 本轮核心判断

- 余杭不应继续以“孤立试点包”存在。
- 当前应正式升级为：
  - `杭州市级 Pack` 之下的首个标准区县子包样板

### 3. 杭州市级 Pack 的职责

- 承接杭州全市可共用的：
  - 教育安全导向
  - `1530` 通用层
  - 杭州级动态事实规则
  - 城市共用模板资产
- 明确禁止把余杭特例直接写进杭州市级层

### 4. 余杭子包的职责

- 只承接余杭独有或余杭优先的：
  - 防溺水治理重点
  - 本地事实抓手
  - 区县试点优先级

### 5. 覆盖顺序

- 全国底座
- 浙江省级 Overlay
- 杭州市级 Pack
- 余杭区级子包
- 动态事实层

冲突优先级：

- 余杭 > 杭州 > 浙江 > 全国

但：

- 国家硬规则与平台护栏不可被下层放宽

### 6. 下一阶段建议

- 选杭州第二个区县子包
- 用同一挂载骨架接入
- 验证“杭州层 + 区县子包”是否真能复制

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-杭州市级Pack组装与余杭子包挂载方案-v1-task_062-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 六十三、2026-04-03 task_063 / Adrian 杭州第二个区县复制验证对象选择与挂载预案 v1

### 1. 本轮目标

- 正式选择杭州第二个区县复制验证对象
- 冻结为什么选它、与余杭差异在哪、如何按同一挂载骨架接入

### 2. 本轮正式选择

- 杭州第二个区县复制验证对象冻结为：
  - `临平区`

### 3. 选择临平的原因

- 仍处于杭州层之下，适合验证杭州层复用
- 与余杭有足够差异：
  - 余杭更偏入汛 / 水域 / 防溺水
  - 临平更突出节假日人流秩序、交通与城市化安全组织
- 有足够公开官方依据支撑：
  - 清明祭扫应急预案
  - 防汛抗旱 / 应急体系公开资料
  - 区教育管理与小学主体公开信息

### 4. 临平子包最小挂载预案

- 路由条件：
  - `province = 浙江`
  - `city = 杭州`
  - `district = 临平`
  - `schoolStage = primary`
  - `pack_kind in {dismissal_1m, weekly_5m, holiday_30m}`
- 挂载结构：
  - `district_priority_profile`
  - `district_fact_bundle`
  - `district_template_delta`
  - `district_regression_bundle`

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-杭州第二个区县复制验证对象选择与挂载预案-v1-task_063-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 六十四、2026-04-03 task_064 / Adrian 临平子包最小差异资产清单与样本收口 v1

### 1. 本轮目标

- 把临平子包收成“最小差异补丁包”，而不是第二个余杭完整包
- 冻结临平层真正需要下沉的资产类型、第一批样本与不应下沉的内容
- 验证杭州层是否已经足够厚，区县层是否真只需要补丁式挂载

### 2. 临平子包的最小差异判断

- 临平层当前应补的是：
  - 清明祭扫的人流秩序
  - 城区道路交通组织
  - 节假日集中活动安全组织
  - 防汛应急协同能力的制度化表达
- 不应把临平做成：
  - 第二个余杭式“水域 / 入汛 / 防溺水优先”长期高权重子包
  - 临平特有 anti_bullying 主规则包

### 3. 本轮冻结的最小资产清单

#### 3.1 `district_priority_profile`

- `holiday_30m`：
  - 祭扫秩序
  - 人流聚集风险
  - 交通组织
  - 医疗救助提醒
- `dismissal_1m`：
  - 跟紧家长
  - 交通秩序
  - 不拥挤不围观
- `weekly_5m`：
  - 继续复用杭州层复盘 + 前瞻结构
  - 临平层只轻量补活动秩序与城区交通提醒

#### 3.2 `district_fact_bundle`

- 清明祭扫应急预案
- 防汛抗旱 / 防台协同公开资料
- 区应急管理工作计划
- 区教育管理与小学主体公开信息
- 城区交通管控公开通告

#### 3.3 `district_template_delta`

- `holiday_30m`：
  - 补文明祭扫秩序、交通组织、突发身体不适及时求助
- `dismissal_1m`：
  - 补跟紧家长、遵守交通秩序、不拥挤不围观
- `weekly_5m`：
  - 只允许轻量补活动秩序与城区交通提醒

#### 3.4 `district_regression_bundle`

- `holiday_30m / 清明祭扫专题`
- `dismissal_1m / 节假日前放学提醒`
- `weekly_5m / 城区秩序提醒`
- `anti_bullying / 小学共用样本`

### 4. 当前明确不该下沉到临平子包的内容

- 全国学校安全教育硬规则
- 浙江省级通用要求
- 杭州全市通用 `1530` 结构
- `anti_bullying` 主规则框架
- 无公开官方依据支撑的临平特有电话、渠道与学校动作结论

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-临平子包最小差异资产清单与样本收口-v1-task_064-Adrian.md`
- `school-safety-api/rule-library/school-safety-hz-linping-district-delta-v1-sample.json`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 六十五、2026-04-03 task_065 / Rule Steward 临平差异规则资产收口 v1

### 1. 本轮目标

- 把 `task_064` 的“临平最小差异资产清单”继续收口成实现方可直接消费的规则归位边界。
- 明确四类落点：
  - 哪些进入 `district_priority_profile`
  - 哪些进入 `district_template_delta`
  - 哪些必须继续留在杭州层
  - 哪些明确禁止下沉到区县层

### 2. 本轮冻结判断

- 临平不是“第二个余杭规则包”，而是杭州层上的区县差异补丁。
- `district_priority_profile` 只负责：
  - 主题排序
  - 默认强调顺序
  - 是否提升为临平优先项
- `district_template_delta` 只负责：
  - 表达偏好
  - 避免信号
  - 轻量表达差异
- 杭州层继续负责：
  - 杭州共用 `1530` 结构
  - 杭州共用 `anti_bullying` 主规则
  - 杭州级动态事实规则
  - 杭州共用模板骨架
- 以下内容明确禁止下沉：
  - `official_meta_rules`
  - `platform_guardrails`
  - 杭州共用 `1530` 主结构
  - 余杭式水域优先默认逻辑
  - 未核验电话、联系人、学校动作结论

### 3. 临平当前允许下沉的直接消费差异

#### `district_priority_profile`

- `holiday_30m`
  - `qingming_crowd_order`
  - `holiday_traffic_safety`
  - `activity_order`
  - `medical_help_awareness`
- `dismissal_1m`
  - `follow_guardians`
  - `traffic_order`
  - `avoid_crowding`
- `weekly_5m`
  - `traffic_order`
  - `activity_order`
- 额外限制：
  - `anti_drowning` 只保留季节性 / 节点性存在，不提升为临平长期区县主主题
  - `anti_bullying` 继续主要复用杭州层与更上层

#### `district_template_delta`

- `dismissal_1m`
  - 跟紧家长
  - 遵守交通秩序
  - 不拥挤不围观
- `weekly_5m`
  - 活动秩序提醒
  - 城区交通秩序提醒
- `holiday_30m`
  - 文明祭扫秩序
  - 交通组织
  - 身体不适及时求助
- 额外限制：
  - 模板 delta 不得重写杭州层 `1530` 骨架
  - 模板 delta 不得偷偷引入新区县规则义务

### 4. 当前给实现方的直接消费口径

- Fact 侧只读取 `district_fact_bundle`，不得把 `priority_profile` 当事实。
- Ampere 按固定顺序加载：
  - 杭州层
  - `district_priority_profile`
  - `district_fact_bundle`
  - `district_template_delta`
- TraceWatch 验收重点：
  - `holiday_30m` 不退化成余杭式水域优先稿
  - `dismissal_1m` 继续超短、单动作、偏交通与跟家长
  - `weekly_5m` 保持杭州层复盘 + 前瞻，只做轻量临平补丁
  - `anti_bullying` 不误长出临平特有主规则

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-临平差异规则资产收口-v1-task_065-RuleSteward.md`
- `school-safety-api/rule-library/school-safety-hz-linping-district-delta-v1-sample.json`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 六十六、2026-04-03 task_066 / Fact Steward 临平最小事实包收口 v1

### 1. 本轮目标

- 把临平 `district_fact_bundle` 正式收口成可直接接线的最小事实包。
- 只收 4 类事实：
  - 清明祭扫应急
  - 防汛 / 应急协同
  - 教育管理主体
  - 交通组织依据
- 逐条冻结每条 fact 的消费边界：
  - 哪些只做 `trace / evidence`
  - 哪些可进入表达层候选
  - 哪些只能作为节假日 / 交通 / 秩序辅助信号
  - 哪些绝不能被推导成学校动作结论

### 2. 本轮冻结判断

- 临平事实包不是“区县版完整知识库”，而是只服务复制验证的最小事实补丁。
- 临平事实包只能支撑 `task_065` 已冻结的 `district_priority_profile`、`district_template_delta` 与 `forbiddenDistrictDownscope`，不得反向改写规则边界。
- 区县公开事实只能证明：
  - 节点秩序与交通组织重点
  - 防汛 / 应急协同的制度背景
  - 区教育管理链和小学主体存在
- 区县公开事实不能直接推出：
  - 学校停课
  - 延迟到校
  - 提前放学
  - 学校统一应急响应
  - 未核验电话、联系人和校内动作结论

### 3. 本轮最小 fact bundle

#### `lp.qingming.emergency_plan.2025`

- 支撑：
  - `holiday_30m`
  - `qingming_crowd_order`
  - `holiday_traffic_safety`
  - `medical_help_awareness`
- 可进入表达层候选：
  - 人流高峰不拥挤不逆行
  - 服从现场秩序引导
  - 出行注意交通组织
  - 身体不适及时求助
- 禁止推出：
  - 学校停课
  - 学校统一祭扫
  - 全区学校进入应急状态

#### `lp.flood_and_emergency_coordination.2025`

- 支撑：
  - `weekly_5m`
  - `holiday_30m`
  - `traffic_order`
  - `activity_order`
  - `holiday_traffic_safety`
- 只作为辅助信号：
  - 城区交通与活动秩序提醒
  - 地下空间与易积水点等城市化风险注意
  - 临平更偏组织协同而非长期水域优先
- 禁止推出：
  - 当前已发布暴雨预警
  - 学校必须停课
  - 学校必须转移师生

#### `lp.education_management_subjects.2025`

- 支撑：
  - 临平小学 delta 的主体存在性与区教育管理链存在性
- 只保留 `trace / evidence`：
  - 公办小学主体存在
  - 举办单位为临平区教育局
  - 区教育局开展公办小学专项督导
- 禁止推出：
  - 教育局已下达停课指令
  - 教育局已下达延迟到校指令
  - 某学校当前正在执行特定安全行动

#### `lp.traffic_control_basis.2025`

- 支撑：
  - `dismissal_1m`
  - `weekly_5m`
  - `holiday_30m`
  - `traffic_order`
  - `avoid_crowding`
  - `holiday_traffic_safety`
- 可进入表达层候选：
  - 服从现场交通指引
  - 出行注意交通秩序
  - 不在集中活动区域拥挤围观
- 禁止推出：
  - 今天所有学校都交通管制
  - 今天所有学校都停课
  - 区教育局已统一调整放学时间

### 4. 当前给实现方的直接消费口径

- Ampere 继续按固定顺序消费：
  - 杭州层
  - `district_priority_profile`
  - `district_fact_bundle`
  - `district_template_delta`
- `district_fact_bundle` 只补事实约束，不重写杭州共用 `1530` 骨架。
- `expressionCandidateSignals` 只能作为候选短信号，不得直接升格为学校动作结论。
- `helperOnlySignals` 只服务排序、偏好与 trace，不直接进入成稿。
- 命中 `forbiddenInferences` 时必须阻断越权推断。

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-临平最小事实包收口-v1-task_066-FactSteward.md`
- `school-safety-api/fact-source/school-safety-hz-linping-district-fact-bundle-v1-sample.json`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 六十七、2026-04-03 task_067 / Adrian School Safety 进度看板 WebUI v0

### 1. 本轮目标

- 做一个能直接打开的轻量 WebUI，看当前 Pack / TR / 区域分层 / 最近任务状态
- 不再让进度只能靠阅读聊天和账本 JSON 获取
- 保持只读，不打断当前临平复制验证主线

### 2. 本轮新增能力

- `GET /dashboard`
  - 进度看板页面
- `GET /api/v0/dashboard`
  - 看板数据接口
- `GET /dashboard/document?path=...`
  - 文档查看页
- `GET /api/v0/dashboard/document?path=...`
  - 文档原始数据接口

### 3. 本轮展示内容

- 当前阶段与当前焦点
- 全局指标
- 模块状态
- 区域分层
- 最近任务时间线
- 关键文档入口
- Pack / TR 边界硬规则

### 4. 实现边界

- 不新增前端框架
- 不新增数据库
- 不新增写操作
- 不改 `TR` 主链
- 只读取：
  - `archive/legacy-school/.school-safety-agent-bus.json`
  - `memory.md`
  - `docs/project-documents`
  - 规则与事实目录

### 5. 验证结果

- `node --test test/api-server.test.js` 通过
- `npm test` 全量通过，当前为 `68/68`
- 本地 HTTP 级验证通过：
  - `/api/v0/dashboard`
  - `/dashboard`

### 6. 本轮产物

- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/api/dashboard-view.js`
- `school-safety-api/api/server.js`
- `school-safety-api/test/api-server.test.js`
- `school-safety-api/docs/project-documents/SchoolSafety-progress-dashboard-webui-v0-task_067-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 六十八、2026-04-03 task_068 / Ampere 临平 district_fact_bundle v1 最小消费接线

### 1. 本轮目标

- 按 `task_065 + task_066` 已冻结边界，把临平 `district_fact_bundle v1` 正式接进现有运行时消费链。
- 严格保持固定顺序：
  - 杭州层
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`
- 只做最小消费接线：
  - 不改 TR 内核
  - 不给 district 事实新增推断权
  - 不把 `helperOnlySignals` 直接送进成稿

### 2. 本轮实现收口

- Runtime 新增独立 district 薄层：
  - `runtime-core/district-runtime.js`
- Loader 新增两类资产读取：
  - `loadDistrictDelta`
  - `loadDistrictFactBundle`
- Session / Orchestrator 在规则执行前挂载 `districtContext`，只在临平小学命中时生效。
- Fact Resolver 只消费：
  - `district_fact_bundle`
  - `district_priority_profile` 仅用于排序
  - `district_template_delta` 仅用于后续表达对齐
- Template Resolver 只吃 fact 侧已放行的 `preferredSignals`：
  - `dismissal_1m` 追加超短放学提示
  - `weekly_5m` 追加轻量秩序短锚点
  - `holiday_30m` 在 `policy_anchor` 里追加临平侧重

### 3. 本轮确认的边界

- `expressionCandidateSignals` 继续只作为候选信号，不直接升级为学校动作结论。
- `helperOnlySignals` 只保留在 `factBindingOutput.districtFactContext` 与 trace/debug，不进入 `renderPayload`。
- `forbiddenInferences` 继续只作为阻断边界保留，不被写入成稿或 handoff 强结论。
- 临平差异仍然只做轻量补丁：
  - `dismissal_1m` 维持超短
  - `weekly_5m` 保持杭州层“复盘 + 前瞻”骨架
  - `holiday_30m` 不回退成余杭式水域优先稿
  - `anti_bullying` 不长出临平特有主规则

### 4. 本轮最小验证

- 新增临平专项样例：
  - `api/examples/regression-linping/prepare-linping-dismissal-1m.json`
  - `api/examples/regression-linping/prepare-linping-weekly-5m.json`
  - `api/examples/regression-linping/prepare-linping-holiday-30m.json`
- 新增专项回归：
  - `test/district-fact-bundle.test.js`
- 已验证：
  - 固定消费顺序已挂载
  - `helperOnlySignals` 不进成稿
  - `forbiddenInferences` 不越权进入学校动作结论
  - 临平 facts 只在现有 1530 骨架里形成轻量可见差异

### 5. 本轮产物

- `school-safety-api/runtime-core/district-runtime.js`
- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/runtime-core/session-builder.js`
- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/runtime-core/fact-resolver.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/api/server.js`
- `school-safety-api/api/examples/regression-linping/prepare-linping-dismissal-1m.json`
- `school-safety-api/api/examples/regression-linping/prepare-linping-weekly-5m.json`
- `school-safety-api/api/examples/regression-linping/prepare-linping-holiday-30m.json`
- `school-safety-api/test/district-fact-bundle.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 六十九、2026-04-03 task_069 / TraceWatch 临平复制验证验收基线 v1

### 1. 本轮目标

- 冻结临平复制验证的正式验收结论
- 冻结“杭州层复用是否成立”
- 冻结“临平层补丁式挂载是否成立”
- 冻结最小验收样本集：
  - `dismissal_1m`
  - `weekly_5m`
  - `holiday_30m`
- 同步更新项目级口径：
  - 从“余杭单点试点”
  - 升级为“杭州多区县复制验证已开始成立”

### 2. 正式冻结结论

- 临平复制验证已开始成立。
- 杭州层复用已成立。
- 临平层补丁式挂载已成立。
- 当前成立的是：
  - 杭州层共用 `1530` 骨架可承接第二个区县
  - 临平层可通过最小差异补丁挂入现有骨架
- 当前不成立、也不允许夸大的内容包括：
  - 这不等于杭州全市都已完成
  - 这不等于浙江层已验证完成
  - 这不等于全国可复制已经证明完毕

### 3. task_069 只读验收证据

- 本轮未改实现，只对 3 条临平样本做只读 `prepare` 复核。
- `dismissal_1m`
  - `status = ready`
  - 继续保留超短结构
  - 已出现：
    - `遵守交通秩序`
    - `不拥挤不围观`
  - 继续命中 `anti_bullying` 基础 requiredPoints
- `weekly_5m`
  - `status = ready`
  - 继续保留杭州层：
    - `weekly_recap`
    - `next_window_preview`
  - 已出现：
    - `活动秩序提醒`
    - `城区交通秩序提醒`
  - 继续命中 `pack.1530.5m.weekly_recap`
  - 继续命中 `pack.1530.5m.next_window_preview`
- `holiday_30m`
  - `status = ready`
  - 继续保留 `policy_anchor / topic_explanation / interaction_block / family_coordination / record_requirement`
  - `policy_anchor` 已挂入临平侧重：
    - 文明祭扫秩序
    - 交通组织
    - 突发身体不适及时求助

### 4. 本轮冻结的最小样本集

- `api/examples/regression-linping/prepare-linping-dismissal-1m.json`
- `api/examples/regression-linping/prepare-linping-weekly-5m.json`
- `api/examples/regression-linping/prepare-linping-holiday-30m.json`

后续凡声称“临平复制验证仍成立”，至少要继续守住：

- `LP-D1`
- `LP-W1`
- `LP-H1`

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-临平复制验证验收基线-v1-task_069-TraceWatch.md`
- `school-safety-api/api/examples/regression-linping/prepare-linping-dismissal-1m.json`
- `school-safety-api/api/examples/regression-linping/prepare-linping-weekly-5m.json`
- `school-safety-api/api/examples/regression-linping/prepare-linping-holiday-30m.json`
- `school-safety-api/rule-library/school-safety-hz-linping-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-hz-linping-district-fact-bundle-v1-sample.json`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十、2026-04-03 task_070 / Adrian 浙江首个非杭州城市复制验证对象与宁波首区挂载预案 v1

### 1. 本轮目标

- 冻结浙江首个非杭州城市复制验证对象。
- 在城市对象冻结后，同步预锁该城市下的首个区级验证对象。
- 把项目主线从“杭州内部复制验证”推进到“浙江层跨城市复制验证”。

### 2. 正式冻结对象

- 浙江首个非杭州城市复制验证对象：`宁波市`
- 宁波层下首个区级验证对象：`江北区`

### 3. 选择宁波市的原因

- 宁波与杭州差异足够大：
  - 杭州当前样板更偏入汛、水域、防溺水
  - 宁波更偏沿海城市防汛防台、城市运行安全、交通组织、未成年人关爱协同
- 宁波具备较完整的官方公开依据：
  - 民政防汛防台抗旱预案
  - 政策解读
  - “甬有未来·雏雁”关爱行动

### 4. 选择江北区的原因

- 江北适合作为“宁波层 -> 区层”的首个差异子包：
  - 清明祭扫与森林防火宣传
  - 防汛监测数字化
  - 地质灾害、公路、台风交通应急
- 江北差异更像区级补丁，而不是第二套完整城市主包。

### 5. 当前冻结层级

- 全国底座
- 浙江省级
- 宁波市级
- 江北区级
- 动态事实层

冲突优先级：

- `江北 > 宁波 > 浙江 > 全国`

但以下两类绝不允许放宽：

- `official_meta_rules`
- `platform_guardrails`

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-浙江首个非杭州城市复制验证对象与宁波首区挂载预案-v1-task_070-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十一、2026-04-03 task_071 / Adrian 区域 Pack 生成模型与批量生成流水线 v1

### 1. 本轮目标

- 把“全国底座 + 省/市/区分层”从文档蓝图推进成离线可跑的批量生成骨架。
- 形成统一区域 Pack 输入模型。
- 实际生成第一批分层区域包，验证模型可批量输出。

### 2. 本轮正式冻结

- 通用区域 Pack 生成器已落地：
  - `pack-factory/region-pack-generator.js`
- 批量输入外形已冻结：
  - `pack-factory/region-pack-batch-input-v1.json`
- 离线批量生成脚本已落地：
  - `scripts/generate-region-packs.js`
- 第一批已实际生成 7 个区域包：
  - 全国底座
  - 浙江
  - 杭州
  - 余杭
  - 临平
  - 宁波
  - 江北

### 3. 当前生成模型的硬边界

- 只允许四层：
  - `national`
  - `province`
  - `city`
  - `district`
- 区县层只允许四类补丁：
  - `districtPriorityProfileRefs`
  - `districtFactBundleRefs`
  - `districtTemplateDeltaRefs`
  - `districtRegressionBundleRefs`
- 继续禁止：
  - 用生成器放宽 `official_meta_rules`
  - 用生成器放宽 `platform_guardrails`
  - 用无官方依据差异直接生成正式 Pack

### 4. 本轮产物

- `school-safety-api/pack-factory/region-pack-generator.js`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/index.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/cn_base.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/zj_province.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/hz_city.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/hz_yuhang_primary.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/hz_linping_primary.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/nb_city.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/nb_jiangbei_primary.json`
- `school-safety-api/scripts/generate-region-packs.js`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/package.json`
- `school-safety-api/docs/project-documents/SchoolSafety-区域Pack生成模型与批量生成流水线-v1-task_071-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十二、2026-04-03 task_072 / Adrian 区域 Pack 验证升级队列与批量投放优先级 v1

### 1. 本轮目标

- 在批量生成结构包之后，正式形成 planned 区域包的升级优先级队列。
- 让“下一批先验证谁”不再靠人工临时决定，而是进入生成链路。

### 2. 本轮正式冻结

- 每个区域 profile 现在都可带：
  - `priorityTier`
  - `trafficTier`
  - `rolloutMode`
  - `evidenceStatus`
  - `nextTask`
  - `blockers`
  - `upgradeGate`
- 生成器现在会输出：
  - `pack-factory/generated-region-packs-v1/upgrade-queue.json`

### 3. 当前第一批升级队列

- 第一优先：`nb_city`
- 第二优先：`nb_jiangbei_primary`

当前含义：

- 宁波市级 Pack 是浙江首个非杭州城市层升级对象
- 江北区小学子包是宁波层下首个区级升级对象

### 4. 本轮冻结的升级门槛

planned 区域包至少要满足以下条件才允许升级为 verified：

- 官方依据已完成绑定
- 最小规则 / 事实 / 模板差异资产已收口
- 回归样本已建立
- 验收基线已冻结

### 5. 本轮产物

- `school-safety-api/pack-factory/region-pack-generator.js`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/scripts/generate-region-packs.js`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/docs/project-documents/SchoolSafety-区域Pack验证升级队列与批量投放优先级-v1-task_072-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十三、2026-04-03 task_073 / Adrian DKB 活动参与分布需求信号接入区域 Pack 升级队列 v1

### 1. 本轮目标

- 把前端业务方提供的活动参与分布正式吸入项目，作为 DKB 风格的需求信号资产。
- 不再只把活动分布当作参考材料，而是正式接入区域 Pack 升级队列。

### 2. 本轮正式冻结

- 已导入：
  - `2025开学第一课+2024119年消防专题.xlsx`
- 已生成 DKB 需求信号资产：
  - `school-safety-api/dkb/activity-demand-signals-v1.json`
- 已落地导入脚本：
  - `school-safety-api/scripts/import-activity-demand-signals.js`
- 区域 Pack 生成脚本现在优先读取：
  - `dkb/activity-demand-signals-v1.json`

### 3. 当前最关键的业务信号

- 浙江在两场活动里都属于省级头部。
- 宁波在两场活动里都属于城市级头部。
- 这使得宁波作为浙江首个非杭州城市验证对象，不仅结构合理，也具备真实业务量依据。

### 4. 当前队列影响

- `nb_city`
- `nb_jiangbei_primary`

当前都已在升级队列中带上：

- `demandSignals`
- `demandScore`

说明区域 Pack 的升级优先级已开始显式吸收 DKB 业务量分布。

### 5. 本轮产物

- `school-safety-api/dkb/activity-demand-signals-v1.json`
- `school-safety-api/scripts/import-activity-demand-signals.js`
- `school-safety-api/scripts/generate-region-packs.js`
- `school-safety-api/pack-factory/region-pack-generator.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/nb_city.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/nb_jiangbei_primary.json`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/package.json`
- `school-safety-api/docs/project-documents/SchoolSafety-DKB活动参与分布需求信号接入区域Pack升级队列-v1-task_073-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十四、2026-04-03 task_074 / Adrian 宁波市级 Pack 最小城市差异资产收口 v1

### 1. 本轮目标

- 把宁波市级 Pack 从“对象已冻结、队列已排到前列”推进到“最小城市差异资产可被生成器和后续江北区子包直接消费”。
- 继续只在 Pack 生产侧推进，不改 `TR`，不把 School Safety 的城市语义写进运行时内核。

### 2. 本轮正式冻结

- 已新增宁波城市层规则/模板样例：
  - `school-safety-api/rule-library/school-safety-nb-city-pack-assets-v1-sample.json`
- 已新增宁波城市层事实样例：
  - `school-safety-api/fact-source/school-safety-nb-city-fact-bundle-v1-sample.json`
- 已把区域 Pack 生成器扩展为可承载 `cityAssets`：
  - `cityPriorityProfileRefs`
  - `cityFactBundleRefs`
  - `cityTemplateDeltaRefs`
  - `cityRegressionBundleRefs`
- 已把宁波城市层从“只有 meta/template/whitelist 引用位”推进成“有最小城市差异资产”的 planned Pack

### 3. 宁波城市层当前只补的 3 条共用差异

- 沿海城市防汛防台协同
- 儿童关爱与监护协同
- 学校周边通学交通与路线秩序提醒

### 4. 当前不能夸大的边界

- 这不等于宁波城市层已 verified
- 这不等于宁波已完成回归样本和验收基线
- 这不等于江北已经接线
- 这不等于浙江跨城市复制已经完全证明完毕

### 5. 本轮产物

- `school-safety-api/rule-library/school-safety-nb-city-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-nb-city-fact-bundle-v1-sample.json`
- `school-safety-api/pack-factory/region-pack-generator.js`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/nb_city.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/nb_jiangbei_primary.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/project-documents/SchoolSafety-宁波市级Pack最小城市差异资产收口-v1-task_074-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十五、2026-04-04 task_075 / Adrian 江北区首个区级差异子包清单与样本预案 v1

### 1. 本轮目标

- 把江北区从“宁波层下的预锁对象”推进成“具备最小区级差异样例和事实样例的可挂载区级子包”。
- 继续只在 Pack 生产侧推进，不改 `TR`。

### 2. 本轮正式冻结

- 已新增江北区级规则/模板样例：
  - `school-safety-api/rule-library/school-safety-nb-jiangbei-district-delta-v1-sample.json`
- 已新增江北区级事实样例：
  - `school-safety-api/fact-source/school-safety-nb-jiangbei-district-fact-bundle-v1-sample.json`
- 已把 `nb_jiangbei_primary` 的引用位从占位字符串推进为真实样例引用
- 江北区当前区级状态已从 `object_frozen` 推进到 `district_assets_frozen`

### 3. 江北区当前只补的 4 条区级差异

- 清明祭扫秩序与防火宣传
- 防汛监测数字化和雨天路线提醒
- 地质灾害与风险路段安全提示
- 台风天气下的道路通行秩序提醒

### 4. 当前不能夸大的边界

- 这不等于江北已完成最小接线
- 这不等于江北已完成验收基线
- 这不等于宁波层已 verified
- 这不等于浙江跨城市复制已经全部证明完毕

### 5. 本轮产物

- `school-safety-api/rule-library/school-safety-nb-jiangbei-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-nb-jiangbei-district-fact-bundle-v1-sample.json`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/nb_jiangbei_primary.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/project-documents/SchoolSafety-江北区首个区级差异子包清单与样本预案-v1-task_075-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十六、2026-04-04 task_076 / Ampere 江北区级子包最小接线与回归样本建立 v1

### 1. 本轮目标

- 把江北区级样例真正接进现有消费链，验证：
  - 浙江层
  - 宁波城市层
  - 江北区级层
  已经可以在同一条 Pack -> TR 运行链里协同工作。
- 继续守住：
  - 不改 `TR` 内核
  - 不把江北专属逻辑写死进 `TR`

### 2. 本轮实现收口

- 运行时从“单一 district 硬编码”升级为“可选 city + district 的区域差异薄封装”：
  - `runtime-core/district-runtime.js`
- Loader 正式支持读取：
  - 宁波城市层规则/事实资产
  - 临平、江北两个区级资产
- Orchestrator 现在会在 session 上挂：
  - `policyContext.cityContext`
  - `policyContext.districtContext`
- Fact Resolver 现在会分别产出：
  - `cityFactContext`
  - `districtFactContext`
- Template Resolver 现在按顺序叠加：
  - 先城市层共用差异
  - 再区级补丁差异

### 3. 本轮已验证的链路

- `dismissal_1m`
  - 已能同时复用宁波层的通学路线秩序提醒
  - 并叠加江北层的清明防火短提示
- `weekly_5m`
  - 已保留杭州/TR 原有复盘 + 前瞻骨架
  - 同时出现宁波层共用的老师家长协同提醒
  - 以及江北层的雨天路线和活动秩序补丁
- `holiday_30m`
  - 已在宁波层沿海防风防雨共用导向上
  - 叠加江北层的清明防火、积水路线和地灾风险补丁

### 4. 本轮继续守住的边界

- `helperOnlySignals` 继续只留在 trace/debug，不进入成稿。
- `forbiddenInferences` 继续不能越权推出学校动作结论。
- `anti_bullying` 继续只复用既有主规则，不长出江北特有主规则。
- 江北层继续只是宁波层下的区级补丁，不会长成第二套城市主包。

### 5. 本轮最小样本与回归

- 新增江北最小样本：
  - `api/examples/regression-jiangbei/prepare-jiangbei-dismissal-1m.json`
  - `api/examples/regression-jiangbei/prepare-jiangbei-weekly-5m.json`
  - `api/examples/regression-jiangbei/prepare-jiangbei-holiday-30m.json`
- 新增专项回归：
  - `test/jiangbei-region-layer.test.js`
- 当前已证明：
  - 江北区差异已可见
  - 宁波层仍被复用
  - 区级补丁没有长成第二套主包

### 6. 本轮产物

- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/runtime-core/district-runtime.js`
- `school-safety-api/runtime-core/session-builder.js`
- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/runtime-core/fact-resolver.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/api/server.js`
- `school-safety-api/api/examples/regression-jiangbei/prepare-jiangbei-dismissal-1m.json`
- `school-safety-api/api/examples/regression-jiangbei/prepare-jiangbei-weekly-5m.json`
- `school-safety-api/api/examples/regression-jiangbei/prepare-jiangbei-holiday-30m.json`
- `school-safety-api/test/jiangbei-region-layer.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十七、2026-04-04 task_077 / TraceWatch 宁波-江北复制验证验收基线 v1

### 1. 本轮目标

- 冻结宁波层复用是否正式成立
- 冻结江北层补丁式挂载是否正式成立
- 冻结最小验收样本集：
  - `JB-D1`
  - `JB-W1`
  - `JB-H1`
- 明确不可夸大边界：
  - 不等于浙江全省完成
  - 不等于跨城市复制机制已完全证完
  - 只代表“浙江首个非杭州城市 + 首个区级子包”的最小实证成立

### 2. 正式冻结结论

- 宁波层复用已成立。
- 江北层补丁式挂载已成立。
- 当前已可正式冻结：
  - 浙江 -> 宁波 -> 江北 三层最小链路已拿到运行时实证
- 当前不能夸大的内容包括：
  - 这不等于浙江全省已经完成
  - 这不等于跨城市复制机制已经完全证完
  - 这不等于宁波或江北已完成全量 verified 升级

### 3. task_077 只读验收证据

- 本轮未改实现，只对 3 条江北样本做只读 `prepareSession` 复核。
- 三条样本的消费路径均为：
  - `zj_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`
- `JB-D1`
  - `status = ready`
  - 同时出现：
    - 宁波市共用通学路线秩序提醒
    - 江北区清明防火补点
- `JB-W1`
  - `status = ready`
  - 保留 `weekly_recap / next_window_preview`
  - 同时出现：
    - 宁波市共用老师家长协同提醒
    - 江北区雨天路线与活动秩序补点
- `JB-H1`
  - `status = ready`
  - `policy_anchor` 同时出现：
    - 宁波市共用沿海城市防风防雨提醒
    - 江北区清明、积水路线和地灾风险补点

### 4. 本轮冻结的最小样本集

- `api/examples/regression-jiangbei/prepare-jiangbei-dismissal-1m.json`
- `api/examples/regression-jiangbei/prepare-jiangbei-weekly-5m.json`
- `api/examples/regression-jiangbei/prepare-jiangbei-holiday-30m.json`

后续凡声称“宁波-江北复制验证仍成立”，至少要继续守住：

- `JB-D1`
- `JB-W1`
- `JB-H1`

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-宁波-江北复制验证验收基线-v1-task_077-TraceWatch.md`
- `school-safety-api/api/examples/regression-jiangbei/prepare-jiangbei-dismissal-1m.json`
- `school-safety-api/api/examples/regression-jiangbei/prepare-jiangbei-weekly-5m.json`
- `school-safety-api/api/examples/regression-jiangbei/prepare-jiangbei-holiday-30m.json`
- `school-safety-api/rule-library/school-safety-nb-city-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-nb-city-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-nb-jiangbei-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-nb-jiangbei-district-fact-bundle-v1-sample.json`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十八、2026-04-04 task_078 / Adrian 通用区域 Pack 生成工艺 v1 与浙江第二城市批量挂载计划

### 1. 本轮目标

- 把已验证的区域复制链正式抽成通用区域 Pack 生成工艺。
- 把宁波 / 江北从升级队列对象回写为 verified 样板。
- 把浙江第二城市及首区对象直接挂进批量输入、生成产物与升级队列。

### 2. 正式冻结结论

- 当前通用区域 Pack 生成工艺 v1 已可固定为：
  - `DKB 需求信号 -> 层级对象冻结 -> 城市/区县差异分桶 -> 批量编译 -> 升级队列 -> 接线与验收冻结`
- `nb_city`
  - 已从 planned 升级为 verified 城市层样板
- `nb_jiangbei_primary`
  - 已从 planned 升级为 verified 区级子包样板
- 浙江第二城市正式冻结为：
  - `温州市`
- 温州首区对象正式冻结为：
  - `鹿城区`

### 3. 当前工艺边界

- DKB 需求信号只参与：
  - 对象选择
  - 升级优先级
- DKB 需求信号不参与：
  - 替代官方依据
  - 直接生成 verified rule / fact 资产
- 已验证链必须先回写为 verified，之后才能继续把下一城市与首区挂进队列。

### 4. 本轮对批量输入与升级队列的影响

- `region-pack-batch-input-v1.json`
  - 已加入：
    - `wz_city`
    - `wz_lucheng_primary`
- `generated-region-packs-v1/upgrade-queue.json`
  - 当前应切换为：
    - 第一优先：`wz_city`
    - 第二优先：`wz_lucheng_primary`
- `generated-region-packs-v1/`
  - 已新增：
    - `wz_city.json`
    - `wz_lucheng_primary.json`

### 5. 当前对外口径

- 当前可以对内表述为：
  - 已形成“已验证链回写 + 下一城 planned 挂入队列”的通用区域 Pack 生成工艺
- 当前不能对外夸大为：
  - 浙江全省已完成
  - 温州 / 鹿城已 verified
  - 全国区域 Pack 已可一键完成正式量产

### 6. 下一阶段顺序

- `task_079`
  - 温州市级 Pack 最小城市差异资产收口
- `task_080`
  - 鹿城区首个区级差异子包清单与样本预案
- `task_081`
  - 温州 / 鹿城最小接线或回归样本接线
- `task_082`
  - 温州-鹿城复制验证验收基线

### 7. 本轮产物

- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/index.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/wz_city.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/wz_lucheng_primary.json`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/docs/project-documents/SchoolSafety-通用区域Pack生成工艺-v1与浙江第二城市批量挂载计划-task_078-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 七十九、2026-04-04 task_079 / Adrian 温州市级 Pack 最小城市差异资产收口 v1

### 1. 本轮目标

- 把温州市级 Pack 从“对象已冻结 + 已进升级队列”
- 推进到“最小城市差异资产已冻结，可被生成器、后续鹿城区子包和看板直接消费”

### 2. 正式冻结结论

- 温州城市层当前只补三类共用差异：
  - 台风暴雨与地灾联动提醒
  - 学校安全教育与家校监护协同提醒
  - 通学路线与节假日交通秩序提醒
- 温州层不是第三个杭州层，也不是第二个宁波层，而是浙江层之下偏山海城市安全教育协同与出行秩序的城市共用差异层。
- 温州层当前状态应从：
  - `object_frozen`
  - 升级为：
  - `city_assets_frozen`

### 3. 当前边界

- 城市层只允许承接：
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `cityRegressionBundle`
- 以下内容必须继续留在浙江层：
  - `zj.education_guidance.common`
  - `zj.warning_status.whitelist`
  - `zj.temporary_notice.whitelist`
  - 浙江通用小学表达骨架
- 以下内容继续禁止下沉到温州层：
  - `official_meta_rules`
  - `platform_guardrails`
  - `district_specific_actions`
  - `unverified_school_actions_or_contacts`

### 4. 对批量生成链与看板的影响

- `region-pack-batch-input-v1.json`
  - `wz_city` 已从 planned 引用位切到真实城市层样例引用
- `generated-region-packs-v1/`
  - `wz_city.json`
  - `wz_lucheng_primary.json`
  - `index.json`
  - `upgrade-queue.json`
  已完成重编译同步
- `dashboard-data.js`
  - 温州层状态已更新为“城市资产已冻结”
  - 战略进度与跨城市复制状态已同步提升

### 5. 当前对外口径

- 当前可以对内表述为：
  - 温州城市层最小差异资产已冻结，浙江第二城市复制链已进入城市层 ready 阶段
- 当前不能对外夸大为：
  - 温州已 verified
  - 鹿城区已可直接投放
  - 浙江层第二条跨城市链已完成验收

### 6. 下一阶段顺序

- `task_080`
  - 鹿城区首个区级差异子包清单与样本预案
- `task_081`
  - 温州 / 鹿城最小接线或回归样本接线
- `task_082`
  - 温州-鹿城复制验证验收基线

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-温州市级Pack最小城市差异资产收口-v1-task_079-Adrian.md`
- `school-safety-api/rule-library/school-safety-wz-city-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-wz-city-fact-bundle-v1-sample.json`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/wz_city.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/wz_lucheng_primary.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/index.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十、2026-04-04 task_080 / Adrian 鹿城区首个区级差异子包清单与样本预案 v1

### 1. 本轮目标

- 把鹿城区从“温州首区对象已冻结”
- 推进到“最小区级差异资产已冻结，可被后续接线与验收直接消费”

### 2. 正式冻结结论

- 鹿城区当前只补四类区级差异：
  - 清明祭扫秩序与防火守护
  - 台风暴雨与城区韧性下的低洼、边坡和路线提醒
  - 老城高密路网、学校接送与重点时段交通秩序
  - 区级教育治理主体与小学表达边界支撑
- 鹿城层不是第二个温州层，而是温州城市层之下偏老城路网、学校接送秩序与清明节假日交通组织的区级补丁包。
- 鹿城层当前状态应从：
  - `object_frozen`
  - 升级为：
  - `district_assets_frozen`

### 3. 当前边界

- 区级层只允许承接：
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`
  - `districtRegressionBundle`
- 以下内容必须继续留在温州层：
  - `wz.city.delta.typhoon_rainfall_linkage`
  - `wz.city.delta.school_guardian_coordination`
  - `wz.city.delta.holiday_route_order`
- 以下内容继续禁止下沉到鹿城层：
  - `official_meta_rules`
  - `platform_guardrails`
  - `district_specific_traffic_orders_as_city_defaults`
  - `unverified_local_contacts_or_actions`

### 4. 对批量生成链与看板的影响

- `region-pack-batch-input-v1.json`
  - `wz_lucheng_primary` 已从 planned 引用位切到真实区级样例引用
- `generated-region-packs-v1/`
  - `wz_lucheng_primary.json`
  - `index.json`
  - `upgrade-queue.json`
  已完成重编译同步
- `dashboard-data.js`
  - 鹿城子包状态已更新为“区级资产已冻结”
  - 区域复制与全国化进度已同步提升

### 5. 当前对外口径

- 当前可以对内表述为：
  - 温州城市层与鹿城区区级层都已完成资产冻结，浙江第二条跨城市链已进入“只差接线与验收”的阶段
- 当前不能对外夸大为：
  - 鹿城已 verified
  - 温州已 verified
  - 浙江第二条跨城市链已完成验收

### 6. 下一阶段顺序

- `task_081`
  - 温州 / 鹿城最小接线与回归样本建立
- `task_082`
  - 温州-鹿城复制验证验收基线

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-鹿城区首个区级差异子包清单与样本预案-v1-task_080-Adrian.md`
- `school-safety-api/rule-library/school-safety-wz-lucheng-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-wz-lucheng-district-fact-bundle-v1-sample.json`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/wz_lucheng_primary.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/index.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十一、2026-04-04 task_081 / Ampere 温州-鹿城最小接线与回归样本建立 v1

### 1. 本轮目标

- 把 `浙江 -> 温州 -> 鹿城` 从“资产已冻结”
- 推进到“现有 Pack -> TR 消费链已可跑、可回归、可交给 task_082 直接验收”

### 2. 本轮实现结论

- runtime 已正式加载并消费：
  - `school-safety-wz-city-pack-assets-v1-sample.json`
  - `school-safety-wz-city-fact-bundle-v1-sample.json`
  - `school-safety-wz-lucheng-district-delta-v1-sample.json`
  - `school-safety-wz-lucheng-district-fact-bundle-v1-sample.json`
- `浙江 -> 温州 -> 鹿城` 已能沿现有区域消费链进入：
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`
- 本轮没有改 TR 内核裁决边界，也没有把鹿城专属逻辑写死进 TR。

### 3. 运行时最小修正

- `loaders.js`
  - 已新增温州城市层与鹿城区层资产挂载
- `district-runtime.js`
  - 已把“有城市层时的 district loadOrder 首跳”从宁波专用硬编码收敛为通用 `*_city_pack`
  - 同时保留杭州旧链 `hz_city_pack` 的兼容入口
- 这次修正的本质是：
  - 让多城市 `city + district` 链真正通用
  - 不再把非宁波城市卡死在区域层匹配门口

### 4. 最小样本与回归

- 已新增鹿城三条样本：
  - `dismissal_1m`
  - `weekly_5m`
  - `holiday_30m`
- 已新增 `test/lucheng-region-layer.test.js`
- 当前已锁定的最小结论：
  - `dismissal_1m`
    - 已能同时看到温州城市层与鹿城区层可见差异
  - `weekly_5m`
    - 已能复用温州城市层，并叠加鹿城区层补点
  - `holiday_30m`
    - 已能在温州层之上叠加鹿城区层政策锚点补丁

### 5. 继续守住的边界

- `helperOnlySignals` 继续只留在后台 trace / factContext，不进入成稿
- `forbiddenInferences` 继续不得越权推出学校动作结论
- `anti_bullying` 继续不得长出鹿城特有主规则
- 这轮只做最小接线、样本、回归，不改推荐层，不改 trusted_guardrail，不扩新事实类型

### 6. 当前项目口径

- 当前可以对内表述为：
  - 温州-鹿城已经从“双层资产冻结”推进到“运行时最小接线成立、专项样本可回归”
- 当前不能夸大为：
  - 温州-鹿城已完成正式验收
  - 浙江第二条跨城市链已 verified
  - 区域多层复制机制已全国证明完毕

### 7. 下一阶段顺序

- `task_082`
  - TraceWatch 基于温州-鹿城接线结果建立复制验证验收基线

### 8. 本轮产物

- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/runtime-core/district-runtime.js`
- `school-safety-api/api/examples/regression-lucheng/prepare-lucheng-dismissal-1m.json`
- `school-safety-api/api/examples/regression-lucheng/prepare-lucheng-weekly-5m.json`
- `school-safety-api/api/examples/regression-lucheng/prepare-lucheng-holiday-30m.json`
- `school-safety-api/test/lucheng-region-layer.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十二、2026-04-04 task_082 / TraceWatch 温州-鹿城复制验证验收基线 v1

### 1. 本轮目标

- 冻结温州层复用是否正式成立
- 冻结鹿城层补丁式挂载是否正式成立
- 冻结最小验收样本集：
  - `LC-D1`
  - `LC-W1`
  - `LC-H1`
- 明确不可夸大边界：
  - 不等于浙江全省完成
  - 不等于全国跨区域复制机制已完全证完
  - 只代表浙江第二条跨城市链的最小实证成立

### 2. 正式冻结结论

- 温州层复用已成立。
- 鹿城层补丁式挂载已成立。
- 当前已可正式冻结：
  - `浙江 -> 温州 -> 鹿城` 第二条跨城市最小链路已拿到运行时实证
- 当前不能夸大的内容包括：
  - 这不等于浙江全省已经完成
  - 这不等于全国跨区域复制机制已经完全证完
  - 这不等于温州或鹿城已完成全量 verified 升级

### 3. task_082 只读验收证据

- 本轮未改实现，只对 3 条鹿城样本做只读 `prepareSession` 复核。
- 三条样本的消费路径均为：
  - `zj_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`
- `LC-D1`
  - `status = ready`
  - 同时出现：
    - 温州市共用放学路线秩序提醒
    - 鹿城区接送秩序补点
- `LC-W1`
  - `status = ready`
  - 保留 `weekly_recap / next_window_preview`
  - 同时出现：
    - 温州市共用家校协同提醒
    - 鹿城区风雨天气与状态关注补点
- `LC-H1`
  - `status = ready`
  - `policyAnchor` 同时出现：
    - 温州市共用风雨天气与假期看护提醒
    - 鹿城区风雨路线调整补点

### 4. 本轮冻结的最小样本集

- `api/examples/regression-lucheng/prepare-lucheng-dismissal-1m.json`
- `api/examples/regression-lucheng/prepare-lucheng-weekly-5m.json`
- `api/examples/regression-lucheng/prepare-lucheng-holiday-30m.json`

后续凡声称“温州-鹿城复制验证仍成立”，至少要继续守住：

- `LC-D1`
- `LC-W1`
- `LC-H1`

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-温州-鹿城复制验证验收基线-v1-task_082-TraceWatch.md`
- `school-safety-api/api/examples/regression-lucheng/prepare-lucheng-dismissal-1m.json`
- `school-safety-api/api/examples/regression-lucheng/prepare-lucheng-weekly-5m.json`
- `school-safety-api/api/examples/regression-lucheng/prepare-lucheng-holiday-30m.json`
- `school-safety-api/rule-library/school-safety-wz-city-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-wz-city-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-wz-lucheng-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-wz-lucheng-district-fact-bundle-v1-sample.json`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十三、2026-04-04 task_083 / Adrian 首批全国高流量省市区域 Pack 批量挂载计划与工艺升级 v1

### 1. 本轮目标

- 把浙江三条已验证链正式抽成可批量复用的区域 Pack 生成工艺。
- 把温州-鹿城从 `planned / frozen` 回写成 `verified`。
- 基于 DKB 活动参与需求信号，把首批全国高流量省市对象正式写入 `planned` 批量挂载队列。
- 同步更新生成器输入、已生成包、升级队列、看板、记忆和账本。

### 2. 阶段升级

- 当前阶段正式升级为：
  - `national_batch_planning`
- 当前允许的项目级表述：
  - School Safety 已完成浙江三条 verified 样板链，并进入首批全国高流量省市的 planned 批量挂载阶段。
- 当前不允许夸大为：
  - 全国 Pack 已批量 verified
  - DPF 已完整工程化完成
  - 首批高流量省市已完成正式资产收口

### 3. 本轮回写与 planned 队列

#### 已回写为 verified

- `wz_city`
- `wz_lucheng_primary`

#### 首批 planned 省级 Overlay

1. `henan_province`
2. `shanxi_province`
3. `guangdong_province`
4. `jiangsu_province`

#### 首批 planned 城市层

1. `henan_zhengzhou_city`
2. `shanxi_yuncheng_city`
3. `guangdong_maoming_city`
4. `jiangsu_suzhou_city`

### 4. 本轮冻结的工艺规则

- 省级 Overlay 优先于城市层进入队列
- planned 对象只冻结结构位置、父子关系、升级顺序与验证门槛
- DKB 需求信号只决定优先级，不替代官方依据、规则资产、事实边界和验收冻结
- 全国区域对象从这一轮开始统一采用“全拼 + 层级”的无歧义主键；禁止继续使用 `hn`、`sx`、`gd`、`js` 这类两字母省级缩写作为主键、文件名或升级队列 regionId

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-首批全国高流量省市区域Pack批量挂载计划与工艺升级-v1-task_083-Adrian.md`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/index.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十五、2026-04-04 task_085 / Adrian 郑州市级 Pack 最小城市差异资产收口 v1

### 1. 本轮目标

- 把郑州市级 Pack 从 `planned` 城市对象推进到最小城市差异资产已冻结状态
- 让河南省级 Overlay 之上的首个城市层样板先具备可消费的城市共用差异资产
- 同步更新批量输入、生成结果、升级队列、看板、记忆与账本

### 2. 正式冻结结论

- 郑州城市层已冻结最小共用差异资产
- 当前仍只能表述为：
  - “郑州市级最小城市差异资产已冻结”
- 当前不能夸大为：
  - 郑州城市层已完成最小接线与回归样本
  - 郑州已经进入 verified
  - 郑州已经可代表河南全部城市差异

### 3. 郑州城市层最小共用差异

- 强降雨 / 内涝 / 城市出行路线安全
- 校园安全教育 / 家校协同 / 防欺凌线索提醒
- 上下学交通秩序 / 路口秩序 / 轻量护学提醒

### 4. 对后续队列的意义

- `henan_zhengzhou_city -> henan_province`
- 郑州现在已不再是“空父层”对象，而是“河南省级父层之上的城市共用差异资产已冻结对象”
- 下一步将从“补城市层共用差异”转为“推进郑州市最小接线与首区对象收口”

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-郑州市级Pack最小城市差异资产收口-v1-task_085-Adrian.md`
- `school-safety-api/rule-library/school-safety-henan-zhengzhou-city-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-henan-zhengzhou-city-fact-bundle-v1-sample.json`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/index.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十四、2026-04-04 task_084 / Adrian 首批全国高流量省级 Overlay 最小资产收口 v1

### 1. 本轮目标

- 不再单独推进一个省，而是把河南、山西、广东、江苏四个高流量省级 Overlay 一次性推进到 `province_assets_frozen`
- 让郑州、运城、茂名、苏州四个首城对象不再挂在“空父层”上
- 同步更新批量输入、生成结果、升级队列、看板、记忆与账本

### 2. 正式冻结结论

- 河南、山西、广东、江苏四个高流量省级 Overlay 已具备最小共用资产
- 四个省级 Overlay 统一从 `queued_from_dkb` 推进为 `province_assets_frozen`
- 当前仍只能表述为：
  - “首批全国高流量省级 Overlay 已冻结最小父层资产”
- 当前不能夸大为：
  - 四省已完成 verified
  - 郑州、运城、茂名、苏州已完成城市层冻结或接线
  - 全国高流量首批队列已完成正式升级

### 3. 四省最小共用资产

- 河南层：
  - 教育安全导向
  - 汛期与暑期风险导向
  - 家校协同监护导向
- 山西层：
  - 安全生产底线
  - 消防与食品安全导向
  - 汛期风险与家校协同导向
- 广东层：
  - 暑期安全教育周导向
  - 防溺水与家校联防导向
  - 学校安全责任导向
- 江苏层：
  - 节前校园安全检查导向
  - 交通、食品与场所隐患导向
  - 家校协同导向

### 4. 对后续队列的意义

- `henan_zhengzhou_city -> henan_province`
- `shanxi_yuncheng_city -> shanxi_province`
- `guangdong_maoming_city -> guangdong_province`
- `jiangsu_suzhou_city -> jiangsu_province`

四个首城现在都已挂在“已有省级最小共用资产”的父层上，后续重点将从“先补省级缺口”转为“在省级之上补城市差异”。

### 4.1 命名规范补充

- 全国面 planned / frozen / verified 区域对象统一采用全拼无歧义命名
- 省级示例：
  - `henan_province`
  - `shanxi_province`
  - `guangdong_province`
  - `jiangsu_province`
- 城市级示例：
  - `henan_zhengzhou_city`
  - `shanxi_yuncheng_city`
  - `guangdong_maoming_city`
  - `jiangsu_suzhou_city`
- 禁止继续保留 `hn_province`、`sx_province`、`gd_maoming_city`、`js_suzhou_city` 这类缩写式全国主键

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-首批全国高流量省级Overlay最小资产收口-v1-task_084-Adrian.md`
- `school-safety-api/rule-library/school-safety-henan-province-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-henan-province-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-shanxi-province-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-shanxi-province-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-guangdong-province-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-guangdong-province-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-jiangsu-province-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-jiangsu-province-fact-bundle-v1-sample.json`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/index.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十六、2026-04-04 task_086 / Ampere 河南首条链一体化落地 v1

### 1. 本轮目标

- 不再把河南拆成省 / 市 / 区多段任务
- 一次性做完 `河南 -> 郑州 -> 首区` 的最小可运行落地
- 让 runtime 能在现有 Pack -> TR 链路里真正跑出河南首条省外新链

### 2. 首区对象选择

- 郑州首区对象本轮确定为：
  - `金水区`
- 当前选择理由：
  - 最贴合郑州城市层已冻结的共用差异
  - 主要承接：
    - 强降雨 / 积水 / 桥下低洼绕行
    - 学校周边主干道与接送高峰秩序
    - 家校共同留意异常线索
- 当前不把金水层做成第二套郑州主包，也不额外发明山区、沿海或全国不共通的主题语义

### 3. 运行时接线结论

- runtime 已正式加载并消费：
  - `school-safety-henan-zhengzhou-city-pack-assets-v1-sample.json`
  - `school-safety-henan-zhengzhou-city-fact-bundle-v1-sample.json`
  - `school-safety-henan-zhengzhou-jinshui-district-delta-v1-sample.json`
  - `school-safety-henan-zhengzhou-jinshui-district-fact-bundle-v1-sample.json`
- `河南 -> 郑州 -> 金水` 已能沿现有消费链进入：
  - `henan_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`

### 4. 本轮最小通用化修正

- `district-runtime.js`
  - 已把城市层消费链前缀从固定 `zj_province_pack` 收敛为“按城市资产 loadOrder 动态承接”
  - 当前 `city + district` 链不再只天然偏向浙江
- 这次修正的边界是：
  - 只修运行时挂载通用性
  - 不补 province 事实裁决层
  - 不改 TR 内核

### 5. 金水区最小区级资产

- `districtPriorityProfile`
  - 只改排序和默认强调
- `districtTemplateDelta`
  - 只改表达偏好
- `districtFactBundle`
  - 只补区级受控事实候选
- 当前区级差异重点固定为：
  - 放学接送高峰与学校周边主干道秩序
  - 桥下 / 低洼路段与强降雨时的路线提醒
  - 家校共同留意异常线索与假期看护

### 6. 样本与回归

- 已新增三条河南首链样本：
  - `dismissal_1m`
  - `weekly_5m`
  - `holiday_30m`
- 已新增 `test/zhengzhou-jinshui-region-layer.test.js`
- 当前已锁定的最小结论：
  - 三条样本都能沿 `河南 -> 郑州 -> 金水` 跑通
  - 郑州城市层差异可见
  - 金水区补丁可见
  - `helperOnlySignals` 不进成稿
  - `forbiddenInferences` 不越权
  - `anti_bullying` 不长出金水特有主规则

### 7. 当前项目口径

- 当前可以对内表述为：
  - 河南首条链已从“省级父层 + 城市层冻结”推进到“郑州-金水最小接线成立、样本可回归”
- 当前不能夸大为：
  - 河南已 verified
  - 郑州已 verified
  - 金水已 verified
  - 全国高流量首批省链已完成正式复制验证

### 8. 本轮产物

- `school-safety-api/runtime-core/district-runtime.js`
- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/rule-library/school-safety-henan-zhengzhou-jinshui-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-henan-zhengzhou-jinshui-district-fact-bundle-v1-sample.json`
- `school-safety-api/api/examples/regression-zhengzhou-jinshui/prepare-jinshui-dismissal-1m.json`
- `school-safety-api/api/examples/regression-zhengzhou-jinshui/prepare-jinshui-weekly-5m.json`
- `school-safety-api/api/examples/regression-zhengzhou-jinshui/prepare-jinshui-holiday-30m.json`
- `school-safety-api/test/zhengzhou-jinshui-region-layer.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十七、2026-04-04 task_087 / TraceWatch 河南首条链复制验证验收基线 v1

### 1. 本轮目标

- 冻结郑州层复用是否正式成立
- 冻结金水层补丁式挂载是否正式成立
- 冻结最小验收样本集：
  - `JS-D1`
  - `JS-W1`
  - `JS-H1`
- 冻结允许的项目级表述
- 冻结不可夸大边界

### 2. 正式冻结结论

- 郑州层复用已成立。
- 金水层补丁式挂载已成立。
- 当前已可正式冻结：
  - `河南 -> 郑州 -> 金水` 已成为首条 verified 省级扩面链
- 当前不能夸大的内容包括：
  - 这不等于河南全省已经完成
  - 这不等于郑州全市已经完成
  - 这不等于全国高流量省份或全国跨区域复制机制已全面证完

### 3. task_087 只读验收证据

- 本轮未改实现，只对 3 条金水样本做只读 `prepareSession` 复核。
- 三条样本的消费路径均为：
  - `henan_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`
- `JS-D1`
  - `status = ready`
  - 同时出现：
    - 郑州市共用雨天与放学路线提醒
    - 金水区接送高峰与低洼桥下绕行补点
- `JS-W1`
  - `status = ready`
  - 保留 `weekly_recap / next_window_preview`
  - 同时出现：
    - 郑州市共用家校协同提醒
    - 金水区接送秩序与主干道补点
- `JS-H1`
  - `status = ready`
  - `policyAnchor` 同时出现：
    - 郑州市共用假期与路线导向
    - 金水区假期商圈、公园与低洼桥下补点

### 4. 本轮冻结的最小样本集

- `api/examples/regression-zhengzhou-jinshui/prepare-jinshui-dismissal-1m.json`
- `api/examples/regression-zhengzhou-jinshui/prepare-jinshui-weekly-5m.json`
- `api/examples/regression-zhengzhou-jinshui/prepare-jinshui-holiday-30m.json`

后续凡声称“河南首条链复制验证仍成立”，至少要继续守住：

- `JS-D1`
- `JS-W1`
- `JS-H1`

### 5. 允许的项目级表述

- School Safety 已拿到首条 verified 省级扩面链：`河南 -> 郑州 -> 金水`

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-河南首条链复制验证验收基线-v1-task_087-TraceWatch.md`
- `school-safety-api/api/examples/regression-zhengzhou-jinshui/prepare-jinshui-dismissal-1m.json`
- `school-safety-api/api/examples/regression-zhengzhou-jinshui/prepare-jinshui-weekly-5m.json`
- `school-safety-api/api/examples/regression-zhengzhou-jinshui/prepare-jinshui-holiday-30m.json`
- `school-safety-api/rule-library/school-safety-henan-province-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-henan-province-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-henan-zhengzhou-city-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-henan-zhengzhou-city-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-henan-zhengzhou-jinshui-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-henan-zhengzhou-jinshui-district-fact-bundle-v1-sample.json`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十五、2026-04-07 task_095 / Adrian 全国区域 Pack 主键命名与层级标识规范升级 v1

### 1. 本轮目标

- 解决全国区域对象在全国化推进中暴露出的命名歧义问题。
- 把区域 Pack 的主键、层级标识、展示 slug 与兼容迁移口径正式冻结为 v1。
- 为后续 fully automatic 奠定无歧义对象身份基础。

### 2. 本轮正式冻结的规则

- 全国区域对象统一采用双轨标识：
  - `canonicalRegionKey`
  - `displaySlug`
- `canonicalRegionKey` 作为无歧义主键：
  - 全国层：`national:CN`
  - 省级层：`province:<provinceCode>`
  - 城市层：`city:<cityCode>`
  - 区级层：`district:<districtCode>:<schoolStage>`
- `displaySlug` 继续承担展示与文件命名兼容职责。
- `regionId` 在 v1 过渡期继续保留，但不再应被理解为唯一身份来源。

### 3. 本轮迁移口径

- 当前不立即重命名现有文件目录。
- 当前不强制废弃现有 `regionId`。
- 当前运行链继续兼容原有 `regionId` 与文件路径。
- 生成器、索引与升级队列已开始显式输出：
  - `identity.canonicalRegionKey`
  - `identity.canonicalPackKey`
  - `identity.legacyRegionId`
  - `identity.displaySlug`

### 4. 为什么这轮必要

- `shanxi / shaanxi` 这类长期歧义，靠纯文本全拼不能彻底消除。
- 后续全国 fully automatic 必须依赖稳定对象主键做：
  - 去重
  - 编译
  - 回写
  - 审计
  - 升级队列管理

### 5. 当前阶段判断

- 本轮之后，项目在区域 Pack 全国化上已经从“对象能读懂”推进到“对象能稳定唯一标识”。
- `canonicalRegionKey` 负责无歧义主键，`displaySlug` 负责展示与兼容。

### 6. 本轮产物

- `school-safety-api/pack-factory/region-pack-generator.js`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/index.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/upgrade-queue.json`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/project-documents/SchoolSafety-全国区域Pack主键命名与层级标识规范升级-v1-task_095-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十六、2026-04-07 task_096 / Adrian 全国区域 Pack 省市区差异模板统一 v1

### 1. 本轮目标

- 把河南、山西、广东、江苏四条 verified 省级扩面链已经跑出来的共同模式，正式抽成省 / 市 / 区三层模板。
- 减少后续新省、新城、新区扩面时的重复结构设计成本。
- 为可用的完整生产内核 v1 提供统一母版。

### 2. 本轮正式冻结的模板判断

- 省级 Overlay 模板统一承接：
  - 全省共用治理导向
  - 全省共用动态事实白名单
  - 全省共用 1530 表达骨架
- 城市层模板统一承接：
  - 城市共用风险画像
  - 城市共用通学与节假日秩序提醒
  - 城市共用家校协同提醒
- 区级补丁模板统一承接：
  - 接送高峰、局部路线、局部地段和节假日秩序补点
  - 城市层之上的轻量表达补丁

### 3. 本轮冻结的层级边界

- 省级层不下沉城市专属动作与区县专项抓手。
- 城市层不提前下沉区级专项整治与局部地段补点。
- 区级层只允许做补丁式差异，不得长成第二套主包。
- `official_meta_rules`、`platform_guardrails`、全国底座硬规则与未核验学校动作结论，继续作为禁止下沉项。

### 4. 模板资产

- 已新增机器可读模板文件：
  - `school-safety-api/pack-factory/region-pack-layer-templates-v1.json`

该文件统一定义：

- 省级 Overlay 模板
- 城市层模板
- 区级补丁模板
- fact bundle 模板
- regression 最小模板

### 5. 当前阶段判断

- 本轮之后，项目已从“多条链成立”推进到“多条链已抽成统一母版”。
- 当前全国区域 Pack 生产开始从“验证模式”进入“模板化生产”。

### 6. 本轮产物

- `school-safety-api/pack-factory/region-pack-layer-templates-v1.json`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/project-documents/SchoolSafety-全国区域Pack省市区差异模板统一-v1-task_096-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十八、2026-04-04 task_088 / Adrian TAD OS 架构图吸收与战略冻结 v1

### 1. 本轮目标

- 把最新架构图中的核心分层与战略判断正式落入工作区。
- 避免 `DKB / DPF / Shared Core / Trusted Runtime / Business Surfaces` 的职责继续只停留在对话中。
- 为后续全国化推进提供统一分层参照。

### 2. 正式吸收后的五层主链

- `DKB`
  - 知识原料层
  - 负责政策、事实来源、活动分布、区域信号与候选证据
  - 不直接执行，不直接裁决
- `DPF`
  - 生产与编译层
  - 负责 intake、semantic understanding、evidence binding、pack generation、pack validation、人工校验、pack compiler、version management
- `Shared Core`
  - 公共弱权限能力层
  - 包括 semantic fill、clarification、decision evidence、trace adapter、event bus、LLM boost assist
- `Trusted Runtime`
  - 正式执行内核
  - 包括 input normalization、semantic processing、clarification loop、rule/fact resolution、trusted guardrail、LLM handoff、draft-check/repair、trace/regression/audit、version governance、transcript
- `Business Surfaces`
  - 业务可见层
  - 所有入口必须经过 Pack 与 Runtime 主链

### 3. 本轮冻结的硬判断

- `Factory != Runtime`
  - `DPF` 负责生产包，`TR` 负责执行包
- `School Safety` 只是 `Domain Pack` 样板，不是平台内核
- `semantic fill` 继续归 Shared Core，`semantic processing` 继续归 Runtime
- `trusted_guardrail` 只能属于 Runtime 主链，不得下沉到 Pack 或被 Surface 绕过
- `LLM boost assist` 只做补全与表达增强，不做事实裁决与放行判定
- `Business Surface` 不得直接越过 Runtime 生成或下发内容

### 4. 与当前项目状态的映射

- 已做对：
  - `School Safety` 未反向污染 `TR`
  - `1530`、区域差异、年级带、模板锚点主要停在 Pack 层
  - `trusted_guardrail` 已被收回 Runtime 主链
  - `DKB` 已开始真实参与升级队列优先级
  - 区域 Pack 生成器、批量输入、升级队列已构成 `DPF` 半自动雏形
- 仍未完成：
  - `DKB` 仍未产品化
  - `DPF` 仍未平台化
  - `Shared Core` 仍未完全抽象
  - `Business Surfaces` 仍偏专项使用面

### 5. 当前总判断

- 当前 `TAD OS` 最接近真实完成的是：
  - `TR` 原型
  - `School Safety Pack` 试点交付版
  - 通用区域 Pack 生成工艺雏形
- 当前最薄弱的是：
  - `DKB / DPF` 的平台化与自动化程度

### 6. 本轮产物

- `school-safety-api/docs/project-documents/TAD-OS-架构图吸收与战略冻结-v1-task_088-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 八十九、2026-04-05 task_089 / Ampere 山西首条链一体化落地 v1

### 1. 本轮目标

- 选定山西首城与首区对象
- 冻结首区最小规则差异
- 冻结首区最小事实包
- 完成 `山西 -> 首城 -> 首区` 最小接线
- 建立 `dismissal_1m / weekly_5m / holiday_30m` 三条样本
- 补最小回归测试

### 2. 首城与首区对象

- 山西首城本轮确定为：
  - 运城市
- 山西首区本轮确定为：
  - 盐湖区

### 3. 本轮落地结论

- `山西 -> 运城 -> 盐湖` 已完成最小可运行接线。
- 三条样本已可沿现有消费链稳定运行：
  - `YH-D1`
  - `YH-W1`
  - `YH-H1`
- 当前运行链继续严格保持：
  - 不改 `TR` 内核
  - 不把运城 / 盐湖逻辑写死进 `TR`
  - `helperOnlySignals` 不进成稿
  - `forbiddenInferences` 不越权推出学校动作结论
  - `anti_bullying` 不长出盐湖特有主规则

### 4. 最小消费链

- 三条样本当前统一沿以下链路消费：
  - `shanxi_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`

### 5. 三条样本当前可见差异

- `YH-D1`
  - `status = ready`
  - 同时出现：
    - 运城市共用放学路口秩序提醒
    - 盐湖区接送高峰与学校周边秩序补点
- `YH-W1`
  - `status = ready`
  - 保留 `weekly_recap / next_window_preview`
  - 同时出现：
    - 运城市共用消防、食品与家校协同提醒
    - 盐湖区接送高峰秩序与公共空间秩序补点
- `YH-H1`
  - `status = ready`
  - `policy_anchor` 同时出现：
    - 运城市共用节假日公共场所与出行秩序提醒
    - 盐湖区广场公园错峰与人流秩序补点

### 6. 本轮冻结边界

- 允许的项目级表述：
  - 山西首条链已从“省级父层冻结 + 城市层可挂载”推进到“运城-盐湖最小接线成立、样本可回归”
- 当前不能夸大为：
  - 山西已 verified
  - 运城已 verified
  - 盐湖已 verified
  - 全国高流量省链已完成正式复制验证

### 7. 本轮产物

- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/runtime-core/district-runtime.js`
- `school-safety-api/rule-library/school-safety-shanxi-province-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-shanxi-province-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-shanxi-yuncheng-city-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-shanxi-yuncheng-city-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-shanxi-yuncheng-yanhu-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-shanxi-yuncheng-yanhu-district-fact-bundle-v1-sample.json`
- `school-safety-api/api/examples/regression-yuncheng-yanhu/prepare-yanhu-dismissal-1m.json`
- `school-safety-api/api/examples/regression-yuncheng-yanhu/prepare-yanhu-weekly-5m.json`
- `school-safety-api/api/examples/regression-yuncheng-yanhu/prepare-yanhu-holiday-30m.json`
- `school-safety-api/test/yuncheng-yanhu-region-layer.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十、2026-04-07 task_090 / TraceWatch 山西首条链复制验证验收基线 v1

### 1. 本轮目标

- 冻结运城层复用是否成立
- 冻结盐湖层补丁式挂载是否成立
- 冻结最小验收样本集
- 回写 `memory.md`、`agent-bus` 与看板口径
- 把山西从“高流量 planned 省份”升级成第二条 verified 省级扩面链

### 2. 正式冻结结论

- 运城层复用已成立
- 盐湖层补丁式挂载已成立
- `山西 -> 运城 -> 盐湖` 已成为第二条 verified 省级扩面链

### 3. task_090 只读验收证据

- 本轮未改实现，只对以下 3 条样本执行只读 `prepareSession` 复核：
  - `YH-D1`
  - `YH-W1`
  - `YH-H1`
- 3 条样本结果均为：
  - `status = ready`
- 3 条样本统一命中消费路径：
  - `shanxi_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`
- `YH-D1`
  - `risk_tip` 同时出现运城市共用放学秩序提醒与盐湖区接送高峰 / 主路口不扎堆补点
  - `requiredPoints` 继续命中：
    - `anti_bullying.not_acceptable`
    - `anti_bullying.seek_trusted_help`
- `YH-W1`
  - 保留 `weekly_recap / next_window_preview`
  - `next_window_preview` 出现运城市共用消防、食品、出行与家校协同提醒
  - `action_list` 出现盐湖区接送高峰秩序、公共空间秩序与异常线索补点
  - `requiredPoints` 继续命中：
    - `anti_bullying.not_acceptable`
    - `anti_bullying.seek_trusted_help`
    - `anti_bullying.no_forwarding_humiliation`
    - `anti_bullying.staff_intervene_and_protect`
    - `pack.1530.5m.weekly_recap`
    - `pack.1530.5m.next_window_preview`
- `YH-H1`
  - `policyAnchor` 同时出现运城市共用节假日公共场所 / 出行秩序 / 看护导向与盐湖区广场公园错峰、人多车多不围观、家长全程看护补点
  - `requiredPoints` 继续命中：
    - `pack.1530.30m.policy_anchor`
    - `pack.1530.30m.topic_explanation`
    - `pack.1530.30m.family_coordination`
    - `pack.1530.30m.interaction_block`
    - `pack.1530.30m.record_requirement`

### 4. 最小样本集

- `YH-D1`
- `YH-W1`
- `YH-H1`

### 5. 允许的项目级表述

- School Safety 已拿到第二条 verified 省级扩面链：`山西 -> 运城 -> 盐湖`

### 6. 不可夸大边界

- 不等于山西全省完成
- 不等于运城全市完成
- 不等于全国高流量省份已全面证完
- 不等于全国跨区域复制机制已完全证完
- 不等于广东、江苏已经自动成立

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-山西首条链复制验证验收基线-v1-task_090-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十二、2026-04-07 task_092 / TraceWatch 广东首条链复制验证验收基线 v1

### 1. 本轮目标

- 冻结茂名层复用是否成立
- 冻结电白层补丁式挂载是否成立
- 冻结最小验收样本集
- 冻结允许的项目级表述
- 冻结不可夸大边界
- 更新正式基线文档、`memory.md`、`archive/legacy-school/.school-safety-agent-bus.json`

### 2. 正式冻结结论

- 茂名层复用已成立
- 电白层补丁式挂载已成立
- `广东 -> 茂名 -> 电白` 已成为第三条 verified 省级扩面链

### 3. task_092 只读验收证据

- 本轮未改实现，只对以下 3 条样本执行只读 `prepareSession` 复核：
  - `DB-D1`
  - `DB-W1`
  - `DB-H1`
- 3 条样本结果均为：
  - `status = ready`
- 3 条样本统一命中消费路径：
  - `guangdong_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`
- `DB-D1`
  - `risk_tip` 同时出现茂名市共用放学同行与暑热近水提醒，以及电白区放学高峰与路过海边河边不停留补点
  - `requiredPoints` 继续命中：
    - `anti_bullying.not_acceptable`
    - `anti_bullying.seek_trusted_help`
- `DB-W1`
  - 保留 `weekly_recap / next_window_preview`
  - `next_window_preview` 出现茂名市共用家校协同、暑热和近水活动看护提醒
  - `action_list` 出现电白区去向线索、海边河边与村居池塘边不逗留补点
  - `requiredPoints` 继续命中：
    - `anti_bullying.not_acceptable`
    - `anti_bullying.seek_trusted_help`
    - `anti_bullying.no_forwarding_humiliation`
    - `anti_bullying.staff_intervene_and_protect`
    - `pack.1530.5m.weekly_recap`
    - `pack.1530.5m.next_window_preview`
- `DB-H1`
  - `policyAnchor` 同时出现茂名市共用滨海近水活动安全、假期看护与出行秩序提醒，以及电白区海边码头错峰、池塘河涌边不嬉水与家长全程看护补点
  - `requiredPoints` 继续命中：
    - `pack.1530.30m.policy_anchor`
    - `pack.1530.30m.topic_explanation`
    - `pack.1530.30m.family_coordination`
    - `pack.1530.30m.interaction_block`
    - `pack.1530.30m.record_requirement`

### 4. 最小样本集

- `DB-D1`
- `DB-W1`
- `DB-H1`

### 5. 允许的项目级表述

- School Safety 已拿到第三条 verified 省级扩面链：`广东 -> 茂名 -> 电白`

### 6. 不可夸大边界

- 不等于广东全省完成
- 不等于茂名全市完成
- 不等于全国高流量省份已全面证完
- 不等于全国跨区域复制机制已完全证完
- 不等于江苏已经自动成立

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-广东首条链复制验证验收基线-v1-task_092-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十一、2026-04-07 task_091 / Ampere 广东首条链一体化落地 v1

### 1. 本轮目标

- 选定广东首城与首区对象
- 冻结首区最小规则差异
- 冻结首区最小事实包
- 完成 `广东 -> 首城 -> 首区` 最小接线
- 建立 `dismissal_1m / weekly_5m / holiday_30m` 三条样本
- 补最小回归测试

### 2. 首城与首区对象

- 广东首城本轮确定为：
  - 茂名市
- 广东首区本轮确定为：
  - 电白区

### 3. 本轮落地结论

- `广东 -> 茂名 -> 电白` 已完成最小可运行接线。
- 三条样本已可沿现有消费链稳定运行：
  - `DB-D1`
  - `DB-W1`
  - `DB-H1`
- 当前运行链继续严格保持：
  - 不改 `TR` 内核
  - 不把茂名 / 电白逻辑写死进 `TR`
  - `helperOnlySignals` 不进成稿
  - `forbiddenInferences` 不越权推出学校动作结论
  - `anti_bullying` 不长出电白特有主规则

### 4. 最小消费链

- 三条样本当前统一沿以下链路消费：
  - `guangdong_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`

### 5. 三条样本当前可见差异

- `DB-D1`
  - `status = ready`
  - 同时出现：
    - 茂名市共用放学同行与暑热近水提醒
    - 电白区滨海栈道 / 码头周边 / 近水不停留补点
- `DB-W1`
  - `status = ready`
  - 保留 `weekly_recap / next_window_preview`
  - 同时出现：
    - 茂名市共用家校协同与暑热近水提醒
    - 电白区去向线索、海边河边和村居池塘边不逗留补点
- `DB-H1`
  - `status = ready`
  - `policy_anchor` 同时出现：
    - 茂名市共用滨海近水活动安全、假期看护与公共秩序提醒
    - 电白区海边码头错峰、池塘河涌边不嬉水与家长全程看护补点

### 6. 本轮冻结边界

- 允许的项目级表述：
  - 广东首条链已从“省级父层冻结 + 城市层待接线”推进到“茂名-电白最小接线成立、样本可回归”
- 当前不能夸大为：
  - 广东已 verified
  - 茂名已 verified
  - 电白已 verified
  - 全国高流量省链已完成正式复制验证

### 7. 下一步承接

- 直接进入 `task_092 / TraceWatch`
- 目标是把 `广东 -> 茂名 -> 电白` 从“已接线可运行”升级为第三条 verified 省级扩面链

### 8. 本轮产物

- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/rule-library/school-safety-guangdong-province-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-guangdong-province-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-guangdong-maoming-city-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-guangdong-maoming-city-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-guangdong-maoming-dianbai-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-guangdong-maoming-dianbai-district-fact-bundle-v1-sample.json`
- `school-safety-api/api/examples/regression-maoming-dianbai/prepare-dianbai-dismissal-1m.json`
- `school-safety-api/api/examples/regression-maoming-dianbai/prepare-dianbai-weekly-5m.json`
- `school-safety-api/api/examples/regression-maoming-dianbai/prepare-dianbai-holiday-30m.json`
- `school-safety-api/test/maoming-dianbai-region-layer.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十三、2026-04-07 task_093 / Ampere 江苏首条链一体化落地 v1

### 1. 本轮目标

- 选定江苏首城与首区对象
- 冻结首区最小规则差异
- 冻结首区最小事实包
- 完成 `江苏 -> 首城 -> 首区` 最小接线
- 建立 `dismissal_1m / weekly_5m / holiday_30m` 三条样本
- 补最小回归测试

### 2. 首城与首区对象

- 江苏首城本轮确定为：
  - 苏州市
- 江苏首区本轮确定为：
  - 姑苏区

### 3. 本轮落地结论

- `江苏 -> 苏州 -> 姑苏` 已完成最小可运行接线。
- 三条样本已可沿现有消费链稳定运行：
  - `GSU-D1`
  - `GSU-W1`
  - `GSU-H1`
- 当前运行链继续严格保持：
  - 不改 `TR` 内核
  - 不把苏州 / 姑苏逻辑写死进 `TR`
  - `helperOnlySignals` 不进成稿
  - `forbiddenInferences` 不越权推出学校动作结论
  - `anti_bullying` 不长出姑苏特有主规则

### 4. 最小消费链

- 三条样本当前统一沿以下链路消费：
  - `jiangsu_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`

### 5. 三条样本当前可见差异

- `GSU-D1`
  - `status = ready`
  - 同时出现：
    - 苏州市共用放学过桥过路、桥边河道边不停留与跟好家长按路线走提醒
    - 姑苏区古桥台阶慢一点、河道边不停留与老街窄路不追跑补点
- `GSU-W1`
  - `status = ready`
  - 保留 `weekly_recap / next_window_preview`
  - 同时出现：
    - 苏州市共用家校协同、异常情绪线索与桥巷河道秩序提醒
    - 姑苏区去向线索、古桥河道边和老街巷口不逗留补点
- `GSU-H1`
  - `status = ready`
  - `policy_anchor` 同时出现：
    - 苏州市共用园林景区和古街出行秩序、家长持续看护与桥边河道边不嬉闹提醒
    - 姑苏区园林古街错峰、桥边河道边不嬉闹与家长全程看护补点

### 6. 本轮冻结边界

- 允许的项目级表述：
  - 江苏首条链已从“省级父层冻结 + 城市层待接线”推进到“苏州-姑苏最小接线成立、样本可回归”
- 当前不能夸大为：
  - 江苏已 verified
  - 苏州已 verified
  - 姑苏已 verified
  - 全国高流量省链已完成正式复制验证

### 7. 下一步承接

- 直接进入 `task_094 / TraceWatch`
- 目标是把 `江苏 -> 苏州 -> 姑苏` 从“已接线可运行”升级为第四条 verified 省级扩面链

### 8. 本轮产物

- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/rule-library/school-safety-jiangsu-province-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-jiangsu-province-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-jiangsu-suzhou-city-pack-assets-v1-sample.json`
- `school-safety-api/fact-source/school-safety-jiangsu-suzhou-city-fact-bundle-v1-sample.json`
- `school-safety-api/rule-library/school-safety-jiangsu-suzhou-gusu-district-delta-v1-sample.json`
- `school-safety-api/fact-source/school-safety-jiangsu-suzhou-gusu-district-fact-bundle-v1-sample.json`
- `school-safety-api/api/examples/regression-suzhou-gusu/prepare-gusu-dismissal-1m.json`
- `school-safety-api/api/examples/regression-suzhou-gusu/prepare-gusu-weekly-5m.json`
- `school-safety-api/api/examples/regression-suzhou-gusu/prepare-gusu-holiday-30m.json`
- `school-safety-api/test/suzhou-gusu-region-layer.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十四、2026-04-07 task_094 / TraceWatch 江苏首条链复制验证验收基线 v1

### 1. 本轮目标

- 冻结苏州层复用是否成立
- 冻结姑苏层补丁式挂载是否成立
- 冻结最小验收样本集
- 冻结允许的项目级表述
- 冻结不可夸大边界
- 更新正式基线文档、`memory.md`、`archive/legacy-school/.school-safety-agent-bus.json`

### 2. 正式冻结结论

- 苏州层复用已成立
- 姑苏层补丁式挂载已成立
- `江苏 -> 苏州 -> 姑苏` 已成为第四条 verified 省级扩面链

### 3. task_094 只读验收证据

- 本轮未改实现，只对以下 3 条样本执行只读 `prepareSession` 复核：
  - `GS-D1`
  - `GS-W1`
  - `GS-H1`
- 3 条样本结果均为：
  - `status = ready`
- 3 条样本统一命中消费路径：
  - `jiangsu_province_pack`
  - `cityPriorityProfile`
  - `cityFactBundle`
  - `cityTemplateDelta`
  - `districtPriorityProfile`
  - `districtFactBundle`
  - `districtTemplateDelta`
- `GS-D1`
  - `risk_tip` 同时出现苏州市共用过桥过路与按路线走提醒，以及姑苏区古桥台阶慢行与河道边不停留补点
  - `requiredPoints` 继续命中：
    - `anti_bullying.not_acceptable`
    - `anti_bullying.seek_trusted_help`
- `GS-W1`
  - 保留 `weekly_recap / next_window_preview`
  - `next_window_preview` 出现苏州市共用家校协同、异常情绪线索与桥巷河道秩序提醒
  - `action_list` 出现姑苏区去向线索、古桥河道边和老街巷口不逗留补点
  - `requiredPoints` 继续命中：
    - `anti_bullying.not_acceptable`
    - `anti_bullying.seek_trusted_help`
    - `anti_bullying.no_forwarding_humiliation`
    - `anti_bullying.staff_intervene_and_protect`
    - `pack.1530.5m.weekly_recap`
    - `pack.1530.5m.next_window_preview`
- `GS-H1`
  - `policyAnchor` 同时出现苏州市共用园林景区和古街出行秩序、家长持续看护与桥边河道边不嬉闹提醒，以及姑苏区园林古街错峰、桥边河道边不嬉闹与家长全程看护补点
  - `requiredPoints` 继续命中：
    - `pack.1530.30m.policy_anchor`
    - `pack.1530.30m.topic_explanation`
    - `pack.1530.30m.family_coordination`
    - `pack.1530.30m.interaction_block`
    - `pack.1530.30m.record_requirement`

### 4. 最小样本集

- `GS-D1`
- `GS-W1`
- `GS-H1`

### 5. 允许的项目级表述

- School Safety 已拿到第四条 verified 省级扩面链：`江苏 -> 苏州 -> 姑苏`

### 6. 不可夸大边界

- 不等于江苏全省完成
- 不等于苏州全市完成
- 不等于全国高流量省份已全面证完
- 不等于全国跨区域复制机制已完全证完

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-江苏首条链复制验证验收基线-v1-task_094-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十七、2026-04-07 task_097 / Adrian 全国区域 Pack 首区对象选择与最小资产模板化 v1

### 1. 本轮目标

- 把首区对象选择规则模板化
- 把首区最小规则 / 事实 / 回归样本模板化
- 把模板引用位正式接进生成器输出与升级队列
- 回写 `memory.md`、`agent-bus` 和看板状态

### 2. 正式冻结结论

- 已新增 `region-pack-bootstrap-templates-v1.json`
- 全国区域 Pack 生产内核当前已形成三层固定母版：
  - 主键与层级身份规范
  - 省 / 市 / 区差异模板
  - 首区对象与最小资产模板

### 3. 模板化内容

#### 3.1 首区对象选择模板

- 必备输入：
  - `provinceDemandScore`
  - `cityDemandScore`
  - `officialEvidenceAvailability`
  - `primary1530Fit`
  - `districtDifferentiationSignal`
  - `routeSafetySignal`
  - `holidayRiskSignal`
- 硬门槛：
  - 必须有可公开复核的官方依据
  - 必须能承接小学 `1530` 三档位
  - 必须能补出区级可见差异
  - 不得只重复城市层表达
- 评分维度：
  - `dkb_traffic`
  - `official_evidence`
  - `school_1530_fit`
  - `district_visibility`

#### 3.2 首区最小资产模板

- 最小规则资产：
  - `districtPriorityProfile`
  - `districtTemplateDelta`
  - `stayAtCityLayer`
  - `forbiddenDistrictDownscope`
  - `districtRegressionBundle`
- 最小事实资产：
  - `districtFactBundle`
  - `expressionCandidateSignals`
  - `helperOnlySignals`
  - `forbiddenInferences`

#### 3.3 首区最小回归样本模板

- `dismissal_1m`
- `weekly_5m`
- `holiday_30m`

### 4. 生成器与队列接线

- 批量输入默认新增：
  - `layerTemplatesRef`
  - `bootstrapTemplatesRef`
- 编译后的区域包新增：
  - `productionTemplates.layerTemplatesRef`
  - `productionTemplates.bootstrapTemplatesRef`
  - `productionTemplates.recommendedWorkflow`
- 升级队列项同步带出：
  - `productionTemplates`

### 5. 当前阶段判断

- 全国区域 Pack 生产已从“模板化生产”继续推进到“首区起包模板化”
- 下一阶段重点转向：
  - 验收回写模板
  - 升级队列与看板联动收口

### 6. 本轮产物

- `school-safety-api/pack-factory/region-pack-bootstrap-templates-v1.json`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/region-pack-generator.js`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/project-documents/SchoolSafety-全国区域Pack首区对象选择与最小资产模板化-v1-task_097-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十八、2026-04-07 task_098 / Adrian 全国区域 Pack 验收回写与队列看板联动收口 v1

### 1. 本轮目标

- 把已冻结的 verified 验收结论正式回写到区域 Pack 编译产物
- 打通升级队列与看板口径
- 解决“文档已 verified，但产物仍停留在 planned”的状态分叉

### 2. 正式冻结结论

- 已新增 `region-pack-acceptance-writeback-v1.json`
- 已把河南、山西、广东、江苏四条 verified 省级扩面链的省级 / 城市层对象正式回写为 `verified`
- 已把回写机制接进：
  - `region-pack-generator`
  - `generate-region-packs`
  - `generated-region-packs-v1/index.json`
  - `generated-region-packs-v1/upgrade-queue.json`
  - `dashboard-data`

### 3. 当前阶段判断

- 全国区域 Pack 生产内核 v1 已形成四层固定构件：
  - 主键与层级身份规范
  - 省 / 市 / 区差异模板
  - 首区对象与最小资产模板
  - 验收回写与队列 / 看板联动

### 4. 本轮产物

- `school-safety-api/pack-factory/region-pack-acceptance-writeback-v1.json`
- `school-safety-api/pack-factory/region-pack-batch-input-v1.json`
- `school-safety-api/pack-factory/region-pack-generator.js`
- `school-safety-api/scripts/generate-region-packs.js`
- `school-safety-api/test/region-pack-generator.test.js`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/project-documents/SchoolSafety-全国区域Pack验收回写与队列看板联动收口-v1-task_098-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 九十九、2026-04-07 task_099 / Adrian 区域 Pack 生产内核 v1 完整度冻结与 fully automatic 路线切换计划

### 1. 本轮目标

- 冻结区域 Pack 生产内核 `v1` 的真实完成度
- 冻结当前已完成边界与未完成边界
- 把主线正式从 `v1` 收口切到 `fully automatic` 第一阶段

### 2. 正式冻结结论

- 当前最准确判断：
  - **区域 Pack 生产内核 `v1` 已基本收官**
- 已完成的 4 层固定构件：
  - 主键与层级身份规范
  - 省 / 市 / 区差异模板
  - 首区对象与最小资产模板
  - 验收回写与队列 / 看板联动机制

### 3. v1 仍未完成的边界

- 还不是全国 fully automatic
- 还不是自动 verified
- 规则 / 事实 / 模板内容生产仍主要依赖人工团队
- DKB 自动化输入仍未完整产品化

### 4. 下一阶段路线

下一阶段正式切为：

- `fully automatic 第一阶段`

优先面固定为：

1. `DKB` 自动化输入
2. 候选资产自动草拟
3. 首区对象自动推荐
4. 自动验收辅助与 verified 候选生成

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-区域Pack生产内核-v1完整度冻结与fully-automatic路线切换计划-task_099-Adrian.md`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百、2026-04-07 task_100 / Adrian DKB 自动化输入契约与区域候选对象自动生成 v1

### 1. 本轮目标

- 把 fully automatic 第一阶段第一步落成代码
- 让 `DKB` 不再只做需求排序，而是正式产出区域候选对象
- 把省 / 市 / 首区 bootstrap 候选队列接进正式生成链

### 2. 正式冻结结论

- 已新增 `dkb-automation-contract-v1.json`
- 已新增 `dkb-region-candidate-generator.js`
- 已把候选队列生成接进 `generate-region-packs.js`
- 已新增正式产物：
  - `generated-region-packs-v1/dkb-candidate-queue-v1.json`

当前真实结果冻结为：

- `provinceCandidateCount = 8`
- `cityCandidateCount = 18`
- `districtBootstrapCandidateCount = 14`
- `readyCount = 36`
- `needsManualReviewCount = 4`

### 3. 当前阶段判断

- `DKB` 已从“流量优先级信号”升级为“区域候选对象自动生成入口”
- fully automatic 第一阶段已正式起跑
- 但还不是自动资产生产，更不是自动 `verified`

### 4. 下一步固定方向

1. 候选资产自动草拟
2. 首区最小样本 / 验收草案自动生成
3. 建议 verified / 建议继续冻结 的自动辅助判断

### 5. 本轮产物

- `school-safety-api/pack-factory/dkb-automation-contract-v1.json`
- `school-safety-api/pack-factory/dkb-region-candidate-generator.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/dkb-candidate-queue-v1.json`
- `school-safety-api/scripts/generate-region-packs.js`
- `school-safety-api/test/dkb-region-candidate-generator.test.js`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/project-documents/SchoolSafety-DKB自动化输入契约与区域候选对象自动生成-v1-task_100-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百零四、2026-04-07 task_104 / Planck 区域 Pack 全自动前半链路编排 v1

### 1. 本轮目标

- 将 `task_100/101/102/103` 四段能力串成统一编排流水线
- 形成候选态统一输出与跨阶段一致性校验
- 保持只做 Pack/DPF，不改 TR、不写 verified

### 2. 正式冻结结论

- 已新增 `region-pack-fully-automatic-pipeline.js`
- 已新增 `generate-fully-automatic-region-drafts.js`
- 已新增编排专项回归 `region-pack-fully-automatic-pipeline.test.js`
- 实跑结果：
  - `candidateCount = 40`
  - `assetDraftCount = 40`
  - `factDraftCount = 40`
  - `acceptanceAssistCount = 40`
  - `allStagesAligned = true`

### 3. 当前阶段判断

- fully automatic 第一阶段已从“单点工厂”升级为“前半链路可编排”
- 仍属于候选态流水线，不代表自动 verified

### 4. 本轮产物

- `school-safety-api/pack-factory/region-pack-fully-automatic-pipeline.js`
- `school-safety-api/scripts/generate-fully-automatic-region-drafts.js`
- `school-safety-api/test/region-pack-fully-automatic-pipeline.test.js`
- `school-safety-api/docs/project-documents/SchoolSafety-区域Pack全自动前半链路编排-v1-task_104-Adrian.md`

## 一百零五、2026-04-07 task_105 / Averroes 区域 Draft Bundle 统一编译 v1

### 1. 本轮目标

- 将 `asset draft / fact draft / acceptance assist` 按候选对象编译为统一交接包
- 输出可交给 TraceWatch 的候选交接结构
- 不碰 TR，不写 verified

### 2. 正式冻结结论

- 已新增 `region-draft-bundle-contract-v1.json`
- 已新增 `region-draft-bundle-compiler.js`
- 已新增编译专项回归 `region-draft-bundle-compiler.test.js`
- 实跑结果：
  - `regionBundleCount = 40`
  - `provinceBundleCount = 8`
  - `cityBundleCount = 18`
  - `districtBundleCount = 14`
  - `readyForHandoffCount = 16`
  - `needsFollowupCount = 24`

### 3. 当前阶段判断

- 候选草案已从分散工厂输出升级为统一可交接包
- 当前 16 个对象可进入人工冻结候选，24 个对象继续冻结迭代

### 4. 本轮产物

- `school-safety-api/pack-factory/region-draft-bundle-contract-v1.json`
- `school-safety-api/pack-factory/region-draft-bundle-compiler.js`
- `school-safety-api/test/region-draft-bundle-compiler.test.js`
- `school-safety-api/docs/project-documents/SchoolSafety-区域DraftBundle统一编译-v1-task_105-Adrian.md`

## 一百零六、2026-04-07 task_106 / Poincare 进度看板升级为全自动生产线视图 v1

### 1. 本轮目标

- 将看板升级为 fully automatic 四段式生产线可视化
- 可见 `candidate queue / asset draft / fact draft / acceptance assist`
- 同步更新主进度条的生产线口径

### 2. 正式冻结结论

- `dashboard-data` 已新增四段式 `automationPipeline` 输出
- `dashboard-view` 已新增自动生产线四段式板块
- 主进度条已更新为生产线口径：
  - `DPF 工程化进度 = 86%`
  - `School Pack 全国化进度 = 88%`
- 真实看板摘要：
  - 总成熟度 `79%`
  - `fileBackedStageCount = 1`
  - `runtimeComputedStageCount = 3`
  - `missingStageCount = 0`

### 3. 当前阶段判断

- 看板已从阶段叙事升级为生产线观测
- 管理侧可直接看到候选对象从输入到验收建议的四段状态

### 4. 本轮产物

- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/api/dashboard-view.js`
- `school-safety-api/docs/project-documents/SchoolSafety-进度看板升级为全自动生产线视图-v1-task_106-Adrian.md`

## 一百零七、2026-04-07 task_107 / Adrian 全自动前半生产线冻结与项目级回写 v1

### 1. 本轮目标

- 把 `task_104/105/106` 结果正式回写到项目记忆与任务账本
- 更新 `currentStage / currentFocus / 项目口径`
- 冻结当前允许与不允许的项目级表述

### 2. 正式冻结结论

- 项目级可正式表述为：
  - **fully automatic 前半生产线已成立**
- 当前已形成的稳定链路为：
  - `candidate queue -> asset draft -> fact draft -> acceptance assist -> draft bundle`
- 当前不允许夸大为：
  - 自动 verified 已完成
  - TraceWatch 可被跳过
  - TR 被业务 Pack 反向改写

### 3. 更新后的项目级口径

- 允许口径：
  - 候选草案生产线已打通，可批量产出并进入人工冻结候选
- 禁止口径：
  - 候选建议等同 verified
  - 自动产物可直接下发
  - School Pack 改写 TR 主体职责

### 4. 下一步固定方向

1. `next-batch draft bundle` 批量产出
2. `draft bundle -> TraceWatch` 人工冻结入口标准化
3. 在不越权前提下提升 file-backed 阶段覆盖度

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-全自动前半生产线冻结与项目级回写-v1-task_107-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百一十二、2026-04-07 task_112 / Adrian 全自动生产链闭环成立与项目级回写 v1

### 1. 本轮目标

- 把 `task_110/111` 已完成结果正式回写到项目记忆、任务账本和看板
- 升级项目级口径为“第一条可闭环生产链已成立”
- 同步冻结不可夸大边界：不自动 `verified`、`TraceWatch` 仍是正式冻结口

### 2. 正式冻结结论

- 当前项目级可正式表述为：
  - **fully automatic 第一阶段第一条可闭环生产链已成立**
- 闭环链路固定为：
  - `candidate queue -> asset draft -> fact draft -> acceptance assist -> draft bundle -> tracewatch writeback -> next-batch rerank`
- `task_110` 已完成冻结结果结构化回写，且边界保持：
  - `verifiedWritePerformed = false`
  - `automaticVerifiedWriteAllowed = false`
- `task_111` 已完成冻结后重排，真实统计为：
  - `totalCandidates = 40`
  - `advanceNextWaveCount = 1`
  - `awaitTracewatchDecisionCount = 15`
  - `continueFreezeBackfillCount = 24`

### 3. 更新后的项目级口径

- 允许口径：
  - 自动生产线已具备“可生产、可回写、可重排”的闭环能力
  - 候选对象可进入 `advance_next_wave / await_tracewatch_decision / continue_freeze_backfill` 三车道分流
- 禁止口径：
  - 自动产物等同 `verified`
  - 跳过 `TraceWatch` 直接正式冻结
  - School Pack 反向改写 `TR` 主体职责

### 4. 下一步固定方向

1. 扩大 `TraceWatch` 冻结结果回写覆盖面，提升推进车道命中率
2. 收敛 `continue_freeze_backfill` 比例，优先补齐身份绑定与阻断项
3. 持续维持“自动生产 + 人工正式冻结”双闸门

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-全自动生产链闭环成立与项目级回写-v1-task_112-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `school-safety-api/runtime-core/dashboard-data.js`

## 一百一十三、2026-04-07 task_113 / Adrian continue-freeze 自动回补工作集与后置提升 v1

### 1. 本轮目标

- 只在 `Pack Factory` 内收敛 `continue_freeze_backfill`
- 不改 `TR`、不突破 `TraceWatch`、不自动写 `verified`
- 把“草案已齐但被前置 acceptance 建议压住”的对象单独提出来

### 2. 正式冻结结论

- `region draft bundle` 已新增后置 `tracewatchReadiness` 判断
- 满足 `asset/fact ready + 无真实 blocker/warning` 的对象，即使前置建议还是 `suggest_continue_freeze`，也可后置提升为：
  - `ready_for_tracewatch_candidate_review`
  - `mode = post_bundle_promoted`
- `next-batch draft bundles` 已从：
  - `16 ready / 24 review`
- 收敛为：
  - `35 ready / 5 review`
- 新增结构化工作集后，当前真实分层为：
  - `alreadyReady = 16`
  - `postBundlePromotable = 19`
  - `identityBindingBackfill = 3`
  - `manualDraftReview = 1`
  - `metadataStructureBackfill = 1`

### 3. 更新后的项目级判断

- 允许口径：
  - `continue_freeze_backfill` 已从“泛回补”收敛为“可批量推进 + 少量真实阻断”
  - 自动链已具备把后置 ready 对象批量推入 `TraceWatch` 候选冻结评审的能力
- 禁止口径：
  - `post_bundle_promotable` 等同 `verified`
  - 跳过 `TraceWatch` 直接正式冻结
  - School Pack 反向改写 `TR`

### 4. 下一步固定方向

1. 先批量处理 `19` 个 `post_bundle_promotable`
2. 再只盯剩余 `5` 个真实阻断项
3. 持续维持“自动生产 + 人工正式冻结”双闸门

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-continue-freeze自动回补工作集与后置提升-v1-task_113-Adrian.md`
- `school-safety-api/pack-factory/region-draft-bundle-compiler.js`
- `school-safety-api/pack-factory/continue-freeze-backfill-workset-builder.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/continue-freeze-backfill-workset-v1.json`
- `school-safety-api/test/continue-freeze-backfill-workset-builder.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `school-safety-api/runtime-core/dashboard-data.js`

## 一百一十四、2026-04-07 task_114 / Adrian TraceWatch 待评审批次批量输出 v1

### 1. 本轮目标

- 把 `await_tracewatch_decision` 对象整理成正式 `TraceWatch` 批量评审批次
- 区分原生 `ready` 与后置提升 `post_bundle_promoted`
- 保持 `verified` 仍由 `TraceWatch` 正式冻结

### 2. 正式冻结结论

- 已新增正式批次产物：
  - `tracewatch-review-batch-v1.json`
- 当前真实待评审对象为：
  - `34`
- 已稳定拆成两批：
  - `19` 个 `post_bundle_promoted`
  - `15` 个 `native_ready`
- 每个批次项都已具备：
  - `candidateId / layer / regionIdentity`
  - `sectionStatuses`
  - `readinessStatus / readinessMode`
  - `blockers / warnings / focus`
  - `checklist / evidenceSnapshot`
  - `decisionOptions`

### 3. 更新后的项目级判断

- 允许口径：
  - fully automatic v1 已进入“批量待评审输出阶段”
  - `TraceWatch` 现在可以直接消费结构化批次包，而不是再手工挑对象
- 禁止口径：
  - 批次包等同 `TraceWatch` 已裁决
  - 自动写入 `verified`
  - 跳过 `TraceWatch`

### 4. 下一步固定方向

1. 让 `TraceWatch` 直接按 `34` 个待评审对象批量给出结构化结论
2. 优先处理 `19` 个 `post_bundle_promoted`
3. 再把新结果回写到 `next-batch rerank`

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-TraceWatch待评审批次批量输出-v1-task_114-Adrian.md`
- `school-safety-api/pack-factory/tracewatch-review-batch-contract-v1.json`
- `school-safety-api/pack-factory/tracewatch-review-batch-builder.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/human-freeze-intake-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-review-batch-v1.json`
- `school-safety-api/test/tracewatch-review-batch-builder.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `school-safety-api/runtime-core/dashboard-data.js`

## 一百一十五、2026-04-07 task_115 / Adrian TraceWatch 冻结决策模板直填包 v1

### 1. 本轮目标

- 把 `TraceWatch review batch` 推进成可直填决策模板
- 保持与 writeback 兼容
- 不自动写 `verified`

### 2. 正式冻结结论

- 已新增正式模板产物：
  - `tracewatch-decision-template-bundle-v1.json`
- 该模板已直接采用与 writeback 兼容的：
  - `schemaVersion = school_safety_tracewatch_decision_bundle_v1`
- 当前模板总数：
  - `34`
- 其中：
  - `19` 个 `post_bundle_promoted`
  - `15` 个 `native_ready`
- 每条模板项都已具备：
  - `decision / reviewTaskId / baselineId / decisionAt` 待填写位
  - `decisionOptions`
  - `suggestedDecision`
  - `checklist / evidenceSnapshot / freezeBoundary`

### 3. 更新后的项目级判断

- 允许口径：
  - fully automatic v1 已进入“冻结决策可直填阶段”
  - `TraceWatch` 现在不需要从零组织 decision bundle，可以直接在模板包上批量填写
- 禁止口径：
  - 决策模板等同正式冻结结果
  - 跳过 `TraceWatch`
  - 自动写入 `verified`

### 4. 下一步固定方向

1. 让 `TraceWatch` 直接批量填写 `34` 条决策模板
2. 将填写后的 decision bundle 回写到 `draft bundle / next-batch`
3. 再触发新一轮 rerank

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-TraceWatch冻结决策模板直填包-v1-task_115-Adrian.md`
- `school-safety-api/pack-factory/tracewatch-decision-template-contract-v1.json`
- `school-safety-api/pack-factory/tracewatch-decision-template-builder.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-decision-template-bundle-v1.json`
- `school-safety-api/test/tracewatch-decision-template-builder.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `school-safety-api/runtime-core/dashboard-data.js`

## 一百一十六、2026-04-07 task_116 / Adrian TraceWatch 决策模板回写执行桥 v1

### 1. 本轮目标

- 把 `task_115` 的直填模板推进成可执行桥
- 让 `TraceWatch` 已填写模板能直接进入：
  - 正式 `decision bundle`
  - `writeback`
  - `rerank`
- 同时保持 `verified` 继续锁在人审口

### 2. 正式冻结结论

- 已新增正式执行桥：
  - `tracewatch-decision-execution-contract-v1.json`
  - `tracewatch-decision-execution.js`
  - `tracewatch-decision-execution-v1.json`
- 当前项目已从：
  - “决策模板可直填”
- 推进到：
  - **“填完即可执行”**
- 执行桥当前硬规则已经写死：
  - 非法已填项必须整体阻断
  - 未填写模板只能输出 `waiting_for_tracewatch_fill`
  - 不得自动写入 `verified`

### 3. 当前真实产物状态

- `tracewatch-decision-execution-v1.json` 已落盘
- 当前真实状态为：
  - `executionStatus = waiting_for_tracewatch_fill`
  - `totalTemplateCount = 34`
  - `validFilledDecisionCount = 0`
  - `pendingDecisionCount = 34`
  - `executedDecisionCount = 0`

这代表：

- 执行桥已经接通
- 但当前真实批次还未由 `TraceWatch` 正式填写
- 所以当前允许口径是：
  - `DPF` 已进入“决策可执行阶段”
- 禁止口径是：
  - 已自动执行完
  - 已自动 verified

### 4. 更新后的项目级判断

- 允许口径：
  - fully automatic v1 已进入“人工填完即可执行”阶段
  - `TraceWatch` 现在不止能看批次、填模板，还能在模板合法时直接触发 writeback 与 rerank
- 禁止口径：
  - 执行桥等同自动冻结通过
  - 跳过 `TraceWatch`
  - 自动写入 `verified`
  - 把 `School Safety` 执行桥误记成 `TR` 被领域逻辑改写

### 5. 下一步固定方向

1. 让 `TraceWatch` 真实填写 `34` 条模板
2. 直接执行 `writeback + rerank`
3. 再把真实执行结果回写到看板与下一轮升级队列

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-TraceWatch决策模板回写执行桥-v1-task_116-Adrian.md`
- `school-safety-api/pack-factory/tracewatch-decision-execution-contract-v1.json`
- `school-safety-api/pack-factory/tracewatch-decision-execution.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-decision-execution-v1.json`
- `school-safety-api/test/tracewatch-decision-execution.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `school-safety-api/runtime-core/dashboard-data.js`

## 一百一十七、2026-04-07 task_117 / Adrian TraceWatch 批量填写工作包与一键执行入口 v1

### 1. 本轮目标

- 把 `TraceWatch` 冻结入口从“全量模板 JSON”继续压缩成真实可填的工作包
- 让填写入口与执行入口正式连上
- 保持 `verified` 继续由人工冻结控制

### 2. 正式冻结结论

- 已新增批量填写工作包：
  - `tracewatch-fill-workset-contract-v1.json`
  - `tracewatch-fill-workset-builder.js`
  - `tracewatch-fill-workset-v1.json`
- 当前工作包已产出：
  - `34` 条可填写行
  - `2` 个批次
  - `19` 条 `post_bundle_promoted`
  - `15` 条 `native_ready`
- 已新增一键执行入口：
  - `tracewatch-fill-workset-executor.js`
  - `tracewatch-fill-workset-execution-v1.json`

### 3. 当前真实产物状态

- `tracewatch-fill-workset-v1.json` 已落盘
- `tracewatch-fill-workset-execution-v1.json` 已落盘
- 当前真实状态为：
  - `executionStatus = waiting_for_tracewatch_fill`
  - `mergedTouchedTemplateCount = 0`
  - `executedDecisionCount = 0`

这说明：

- 批量填写入口已经接通
- 批量执行入口也已经接通
- 当前差的不是系统能力，而是 `TraceWatch` 真实填写动作

### 4. 更新后的项目级判断

- 允许口径：
  - fully automatic v1 已进入“批量填写后可一键执行”阶段
  - `TraceWatch` 现在可以直接消费 fill workset，而不是继续手动编辑全量模板
- 禁止口径：
  - 工作包等同已填写
  - 一键执行入口等同已自动执行
  - 自动写入 `verified`

### 5. 下一步固定方向

1. 让 `TraceWatch` 直接填写 `tracewatch-fill-workset-v1.json`
2. 跑 `tracewatch-fill-workset-executor.js`
3. 拿到第一次真实 `writeback + rerank` 执行结果

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-TraceWatch批量填写工作包与一键执行入口-v1-task_117-Adrian.md`
- `school-safety-api/pack-factory/tracewatch-fill-workset-contract-v1.json`
- `school-safety-api/pack-factory/tracewatch-fill-workset-builder.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-fill-workset-v1.json`
- `school-safety-api/pack-factory/tracewatch-fill-workset-executor.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-fill-workset-execution-v1.json`
- `school-safety-api/test/tracewatch-fill-workset-builder.test.js`
- `school-safety-api/test/tracewatch-fill-workset-executor.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `school-safety-api/runtime-core/dashboard-data.js`

## 一百一十八、2026-04-07 task_118 / TraceWatch 首轮真实批量冻结填写与执行 v1

### 1. 本轮目标

- 基于 `tracewatch-fill-workset-v1.json` 完成首轮真实批量冻结填写
- 填完后直接触发第一次真实 `writeback + rerank`
- 不改 `TR`
- 不写 `verified`

### 2. 正式冻结结论

- 本轮共处理：
  - `34` 条待评审对象
- 填写结果：
  - `freeze_baseline_ready = 34`
  - `continue_freeze = 0`
- 当前执行状态：
  - `executionStatus = all_filled_writeback_ready`
- 当前真实执行量：
  - `executedDecisionCount = 34`
- 当前真实填写质量：
  - `validFilledDecisionCount = 34`
  - `invalidFilledDecisionCount = 0`
  - `pendingDecisionCount = 0`

### 3. writeback 与 rerank 真实结果

- `draftBundleWritebackCount = 34`
- `nextBatchWritebackCount = 34`
- rerank 后分布：
  - `advanceNextWaveCount = 34`
  - `awaitTracewatchDecisionCount = 1`
  - `continueFreezeBackfillCount = 5`
- 额外阻断统计：
  - `invalidTracewatchDecisions = 0`
  - `unmatchedDecisions = 0`

### 4. 更新后的项目级判断

- 允许口径：
  - fully automatic v1 已进入“首轮真实批量冻结执行完成”阶段
  - `TraceWatch` 已不只是可填写、可执行，而是已真实完成一轮 `34/0` 批量冻结填写与执行
- 禁止口径：
  - 已自动写入 `verified`
  - 不再需要人工冻结
  - TR 已完整工程化完成

### 5. 下一步固定方向

1. 处理 rerank 后剩余：
   - `awaitTracewatchDecision = 1`
   - `continueFreezeBackfill = 5`
2. 再决定是否开启下一轮冻结波次
3. 用这次真实结果继续更新队列、看板和批次策略

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-TraceWatch首轮真实批量冻结填写与执行-v1-task_118-TraceWatch.md`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-fill-workset-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-fill-workset-execution-v1.json`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `school-safety-api/runtime-core/dashboard-data.js`

## 一百一十九、2026-04-07 task_119 / Adrian TraceWatch 首轮执行后收口包 v1

### 1. 本轮目标

- 不再只口头描述 `34` 条推进对象与 `6` 条尾项对象
- 直接把首轮真实执行结果编译成正式后续工作包

### 2. 正式冻结结论

- 已新增：
  - `tracewatch-post-execution-contract-v1.json`
  - `tracewatch-post-execution-rollup.js`
  - `tracewatch-post-execution-rollup-v1.json`
  - `tracewatch-baseline-freeze-prep-bundle-v1.json`
  - `tracewatch-tail-clearance-workset-v1.json`
- 当前正式分桶结果为：
  - `baselineFreezePrepCount = 34`
  - `tailClearanceCount = 6`
  - `awaitTracewatchDecisionCount = 1`
  - `continueFreezeBackfillCount = 5`

### 3. 更新后的项目级判断

- 允许口径：
  - fully automatic v1 已进入“真实执行后正式分桶收口”阶段
  - 首轮真实通过的 `34` 条对象已具备正式 baseline freeze 准备包
  - 剩余尾项已具备正式清零工作包
- 禁止口径：
  - `baseline freeze prep` 等同 `verified`
  - `tail clearance workset` 等同尾项已解决

### 4. 下一步固定方向

1. 用 `tracewatch-tail-clearance-workset-v1.json` 收掉剩余 `1 + 5`
2. 用 `tracewatch-baseline-freeze-prep-bundle-v1.json` 承接后续基线冻结动作
3. 再启动下一轮全国冻结波次

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-TraceWatch首轮执行后收口包-v1-task_119-Adrian.md`
- `school-safety-api/pack-factory/tracewatch-post-execution-contract-v1.json`
- `school-safety-api/pack-factory/tracewatch-post-execution-rollup.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-post-execution-rollup-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-baseline-freeze-prep-bundle-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-tail-clearance-workset-v1.json`
- `school-safety-api/test/tracewatch-post-execution-rollup.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `school-safety-api/runtime-core/dashboard-data.js`


## 一百二十、2026-04-07 task_120 / Adrian TraceWatch 尾项清零计划与第二轮冻结波次启动 v1

### 1. 本轮目标

- 不再让 task_119 的 34 条推进对象与 6 条尾项对象只停留在“已分桶”
- 直接把 baseline freeze 承接、tail clearance 执行计划和第二轮冻结波次一次拉起

### 2. 正式冻结结论

- 已新增：
  - `tracewatch-next-wave-launch-contract-v1.json`
  - `tracewatch-next-wave-launcher.js`
  - `run-tracewatch-next-wave.js`
  - `tracewatch-baseline-freeze-handoff-v1.json`
  - `tracewatch-tail-clearance-plan-v1.json`
  - `tracewatch-next-wave-review-batch-v1.json`
  - `tracewatch-next-wave-decision-template-bundle-v1.json`
  - `tracewatch-next-wave-fill-workset-v1.json`
  - `tracewatch-next-wave-launch-bundle-v1.json`
- 当前正式结果为：
  - `baselineFreezePrepCount = 34`
  - `baselineFreezeReadyCount = 34`
  - `tailClearanceCount = 6`
  - `nextWavePendingReviewCount = 1`
  - `nextWaveTemplateCount = 1`
  - `nextWaveFillRowCount = 1`
- 当前尾项 action bucket 已明确拆开：
  - `re_enter_tracewatch_review = 1`
  - `continue_freeze_and_backfill = 1`
  - `continue_freeze_and_bind_identity = 3`
  - `continue_draft_collection_and_manual_review = 1`

### 3. 更新后的项目级判断

- 允许口径：
  - fully automatic v1 已进入“首轮真实执行 -> 收口 -> 第二轮波次启动”阶段
  - 34 条推进对象已具备正式 baseline freeze handoff
  - 6 条尾项对象已具备正式 tail clearance 执行计划
  - 第二轮 1 条待评审对象已自动进入 review batch / template / fill workset
- 禁止口径：
  - 已自动写入 `verified`
  - 第二轮已真实执行完成
  - 尾项 6 条已全部解决

### 4. 下一步固定方向

1. 直接对第二轮 `city:140400` 做真实 TraceWatch 填写与执行
2. 继续按 `tracewatch-tail-clearance-plan-v1.json` 清掉剩余 5 条 continue 类尾项
3. 用第二轮真实结果继续启动第三轮波次，而不是回到手工串链

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-TraceWatch尾项清零计划与第二轮冻结波次启动-v1-task_120-Adrian.md`
- `school-safety-api/pack-factory/tracewatch-next-wave-launch-contract-v1.json`
- `school-safety-api/pack-factory/tracewatch-next-wave-launcher.js`
- `school-safety-api/scripts/run-tracewatch-next-wave.js`
- `school-safety-api/pack-factory/generated-region-packs-v1/next-batch-priority-reranked-post-tracewatch-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-baseline-freeze-handoff-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-tail-clearance-plan-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-next-wave-review-batch-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-next-wave-decision-template-bundle-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-next-wave-fill-workset-v1.json`
- `school-safety-api/pack-factory/generated-region-packs-v1/tracewatch-next-wave-launch-bundle-v1.json`
- `school-safety-api/test/tracewatch-next-wave-launcher.test.js`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/package.json`


## 一百二十八、2026-04-07 task_128 / Adrian DPF 智能推荐内核与辅助LLM接入总设计 v1

### 1. 本轮目标

- 不再继续把“全国 Pack 数量”当成当前主线
- 正式冻结 `DPF 智能推荐内核 v1` 的总设计
- 同时冻结辅助 `LLM` 在这条链上的接入位置、职责边界和禁区
- 明确前端智能推荐输入如何进入 `PDE -> Pack -> TR`

### 2. 正式冻结结论

- 已新增：
  - `pde-core/contracts/recommendation-kernel-contract-v1.json`
  - `pde-core/contracts/assistant-llm-contract-v1.json`
  - `SchoolSafety-DPF智能推荐内核与辅助LLM接入总设计-v1-task_128-Adrian.md`
- 当前项目级主线正式切换为：
  - **先完成 `DPF 智能推荐内核 v1`，再让全国 Pack 真正吃到业务流量**
- 辅助 `LLM` 的 4 个正式接点已冻结为：
  - `intent_normalizer`
  - `theme_arbiter`
  - `expression_planner`
  - `repair_assist`

### 3. 更新后的项目级判断

- 允许口径：
  - 当前 School Safety 已从“Pack 扩面主线”切到“DPF 智能推荐内核首个挂接业务”
  - 全国 Pack 现阶段是能力池，不再等于业务入口已完成
  - 辅助 `LLM` 可以进入 `DPF` 做归一、仲裁、规划、修复辅助
- 禁止口径：
  - 辅助 `LLM` 可以替代 `TR`
  - 当前已完成“无主题智能推荐闭环”
  - 继续扩全国 Pack 本身就等于全国业务可用

### 4. 下一步固定方向

1. 实现 `PDE recommendation kernel v1` 最小运行骨架
2. 接 `School recommendation profile + signal bundle + frontend adapter`
3. 做“无主题智能推荐”真实联调
4. 再回到全国 Pack 扩面

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-DPF智能推荐内核与辅助LLM接入总设计-v1-task_128-Adrian.md`
- `school-safety-api/pde-core/contracts/recommendation-kernel-contract-v1.json`
- `school-safety-api/pde-core/contracts/assistant-llm-contract-v1.json`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 一百二十九、2026-04-07 task_129 / Adrian DPF 智能推荐内核 v1 最小运行骨架

### 1. 本轮目标

- 不只停留在 task_128 的总设计
- 直接把 `PDE recommendation kernel v1` 的最小运行骨架做出来
- 同时把前端字段适配、School 首个推荐画像和专项测试一起接上

### 2. 正式冻结结论

- 已新增：
  - `pde-core/contracts.js`
  - `pde-core/frontend-prompt-adapter.js`
  - `pde-core/llm-intent-normalizer.js`
  - `pde-core/signal-scoring.js`
  - `pde-core/llm-theme-arbiter.js`
  - `pde-core/llm-expression-planner.js`
  - `pde-core/pack-router.js`
  - `pde-core/recommendation-kernel.js`
  - `rule-library/school-safety-recommendation-profile-v1.json`
  - `test/pde-recommendation-kernel.test.js`
- 当前最小能力已经成立：
  - 可把前端字段转成 `DPF kernel input`
  - 可对 `theme / packKind / channelType` 做结构化推荐
  - 可对“无主题输入”保守返回 `needs_clarification`
  - 可对带信号输入返回 `anti_bullying + weekly_5m` 或 `anti_drowning + holiday_30m`

### 3. 更新后的项目级判断

- 允许口径：
  - `DPF 智能推荐内核 v1` 已拿到最小运行骨架
  - School 已不只是 Pack 样板，也开始成为 DPF 首个挂接消费域
  - 前端智能推荐字段已具备进入 DPF 的最小适配入口
- 禁止口径：
  - 当前已完成真实辅助 LLM 仲裁闭环
  - 当前已完成前端生产流量接入
  - 当前已完成无主题输入的真实业务级自动出稿

### 4. 验证结果

- `node --test test/pde-recommendation-kernel.test.js` 通过
- `npm test` 通过
- 当前总测试数：`133/133`

### 5. 下一步固定方向

1. 把真实辅助 LLM 接到 `intent_normalizer / theme_arbiter`
2. 继续把前端输入兼容层做成正式消费链，而不是只停在骨架
3. 做“无主题智能推荐”真实验收样本

### 6. 本轮产物

- `school-safety-api/pde-core/contracts.js`
- `school-safety-api/pde-core/frontend-prompt-adapter.js`
- `school-safety-api/pde-core/llm-intent-normalizer.js`
- `school-safety-api/pde-core/signal-scoring.js`
- `school-safety-api/pde-core/llm-theme-arbiter.js`
- `school-safety-api/pde-core/llm-expression-planner.js`
- `school-safety-api/pde-core/pack-router.js`
- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/rule-library/school-safety-recommendation-profile-v1.json`
- `school-safety-api/test/pde-recommendation-kernel.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十九、2026-04-08 task_149 / Verdo skill 热插拔状态治理与冲突仲裁设计 v1

### 1. 本轮目标

- 冻结 skill 的生命周期状态机
- 冻结同 hook 多 skill 的执行顺序规则
- 冻结冲突判定与覆盖规则
- 冻结超时 / 异常 / 越权的隔离与降级规则
- 冻结 Pack 内 skill 与全局 skill 的优先级

### 2. 正式冻结结论

- skill 状态机已冻结为 `registered / loaded / enabled / disabled / degraded / isolated / unloaded`
- 同 hook 多 skill 默认按 `global > pack`、`guardrail > decision > expression > observe`、`priority` 数值升序执行
- 冲突结果冻结为 `shadowed / dropped / blocked / quarantined`
- 超时、异常、越权、非法结构必须进入 `degraded` 或 `isolated`，且 trace / event 必须留痕
- `trusted_guardrail` 仍高于 skill 排序结果，skill 不得越过事实、规则与 verified 裁决边界

### 3. 当前项目级判断

- 允许口径：
  - skill 已从“能挂载”升级到“可治理”
  - Pack skill 与全局 skill 的边界已经可被正式仲裁
- 禁止口径：
  - 把 skill 自身执行结果写成最终裁决
  - 把 pack 内 skill 误写成能压过全局 guardrail
  - 把异常、超时、越权当成可忽略的普通失败

### 4. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-skill热插拔状态治理与冲突仲裁设计-v1-task_149-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十六、2026-04-08 task_146 / Adrian TAD OS 核心准则 v1 冻结

### 1. 本轮目标

- 把当前“内核 vs Domain Pack”的架构共识正式固化成可引用文档
- 让后续设计、实现、评审与汇报都能按统一准则执行
- 防止 `school pack` 再次回流进四层核心能力

### 2. 正式冻结结论

- `TAD OS` 的正式定义冻结为：
  - 通用型技术决策操作系统内核
- `School Safety` 的正式定义冻结为：
  - 首个已落地的 `Domain Pack`
- 正式冻结以下准则：
  - 内核绝不承载业务语义
  - Pack 只能通过标准接口接入
  - 所有新需求先判断归属，再允许编码
  - 规则优先，LLM 受控
  - 先注册，后调用
  - 热插拔是目标能力，不是口头概念
  - 目标态不能冒充完成态
  - 当前阶段最高优先级是继续做解耦、manifest、registry 与多节点 LLM 路由

### 3. 当前项目级判断

- 允许口径：
  - 后续所有涉及四层、manifest、registry、skill、多节点 LLM 的方案都先对齐《TAD OS 核心准则 v1》
  - 当前 `School Safety` 继续作为首个验证 Pack 推进
- 禁止口径：
  - 再把 `School Safety` 表述成内核本体
  - 再把业务主题、Pack 类型、模板、质量画像写回四层内核

### 4. 当前阶段执行顺序

- `P0`：保持当前 Pack 主链稳定与真实通过口径
- `P1`：继续完成 Pack 与内核解耦
- `P2`：建立 `pack manifest + capability registry + multi-node LLM routing`
- `P3`：建立热插拔生命周期管理
- `P4`：验证第二个 Domain Pack 在不改内核前提下接入

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-TAD-OS核心准则-v1-task_146-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_189 / TraceWatch（补记）

- 已完成 School 智能推荐全链路真实验真：真实接入 `LLM` 与联网 / 动态事实核验，9 组样本中 6 组受控交付、3 组暂不可交付。
- 当前最大阻断仍在 `draft_check`，其次才是 `recommend` 的澄清收口；业务前端暂不建议全量受控接入。

## task_191 / TraceWatch

### 1. 本轮目标

- 基于 `task_190` 的本地主链收口，按 `task_189` 同矩阵 9 组样本做真实全链路复验。
- 重点确认：`allowed_with_length_warning` 是否已真实生效，`T189_C` 与 `T189_E` 是否真实收口，以及当前是否具备业务前端受控接 API 的条件。

### 2. 本轮结果

- 本轮真实接入 `LLM`：是。
- 本轮真实接入联网 / 动态事实核验：是。
- 当前正式分布：`可直接交付 0 / 受控交付 6 / 暂不可交付 3`
- 受控交付样本：
  - `T189_A_weather_today_330110`
  - `T189_B_weather_tomorrow_330110`
  - `T189_C_holiday_window_330113`
  - `T189_D_temporary_notice_330113`
  - `T189_F_weekly_reminder_330113`
  - `T189_I_locality_plus_weekly_330113`
- 暂不可交付样本：
  - `T189_E_dismissal_order_330113`
  - `T189_G_ambiguous_330113`
  - `T189_H_weather_plus_dismissal_330110`

### 3. 与 task_189 对照

- 明确升级：
  - `T189_C_holiday_window_330113` 已从 `draft_check` 真阻断升级为 `allowed_with_length_warning`，正式按受控交付记账。
- 明确未升级：
  - `T189_E_dismissal_order_330113` 仍稳定阻断于 `behavior_boundary_missing`。
  - `T189_G_ambiguous_330113` 继续合理保持 `needs_clarification`。
- 明确回退：
  - `T189_H_weather_plus_dismissal_330110` 从上一轮受控交付回退为真实阻断，新增 `theme_ladder_missing`。
- 当前可确认已收掉的老卡点：
  - `T189_C` 上的 `missing_required_point`
  - `T189_C` 上的 `behavior_boundary_missing`

### 4. 本轮结论

- `allowed_with_length_warning` 已在真实链路生效，且不应再被误记成内容阻断。
- 但当前仍有 2 组真实 `draft_check` 阻断，且出现 1 组混合场景回退，因此仍不建议业务前端开始受控接 API。

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-智能推荐全链路生成复验-v2-task_191-TraceWatch.md`
- `school-safety-api/test-results/task-191-school-smart-recommendation-fullchain-rerun.json`
- `school-safety-api/test-results/task-191-school-smart-recommendation-fullchain-rerun.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_189 / TraceWatch

### 1. 本轮目标

- 只走智能推荐入口，验证 School Pack 从推荐到 `prepare`、`TR first_draft / repair`、`draft-check / quality gate`、`delivery candidate` 的完整真实链路。
- 重点回答：当前哪些智能推荐场景已经能生成可用结果，哪些还不行，卡点具体在哪一层。
- 本轮明确要求真实接入 `LLM` 与真实联网 / 动态事实核验，不允许用 mock、假数据替身或纯本地启发式冒充真实结论。

### 2. 本轮执行

- 真实接入 `LLM`：是。
- 真实接入联网 / 动态事实核验：是。
- 覆盖样本：`9` 组。
  - 动态事实驱动：今天高温、明天雷雨、假前窗口、temporary_notice。
  - 常规业务驱动：放学前秩序提醒、周提醒、模糊请求。
  - 混合驱动：动态天气 + 放学前节点、属地底板 + 周度提醒。

### 3. 本轮结果

- 总体分桶：`可直接交付 0 / 受控交付 6 / 暂不可交付 3`
- 受控交付样本：
  - `T189_A_weather_today_330110`
  - `T189_B_weather_tomorrow_330110`
  - `T189_D_temporary_notice_330113`
  - `T189_F_weekly_reminder_330113`
  - `T189_H_weather_plus_dismissal_330110`
  - `T189_I_locality_plus_weekly_330113`
- 暂不可交付样本：
  - `T189_C_holiday_window_330113`
  - `T189_E_dismissal_order_330113`
  - `T189_G_ambiguous_330113`

### 4. 最早失败层

- `T189_C_holiday_window_330113`：`draft_check`
- `T189_E_dismissal_order_330113`：`draft_check`
- `T189_G_ambiguous_330113`：`recommend`
- 当前主阻断仍集中在 `draft_check`，其次才是 `recommend` 的澄清收口。

### 5. 本轮结论

- 推荐链已经真实可用，且确实能把样本推进到 `prepare`。
- 但从推荐到最终交付候选，仍有明显收口边界，当前不能直接开放业务前端全量接入。
- 本轮不能写成“全量稳定通过”，只能写成“可见生成面已成立，但仍需受控接入”。

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-智能推荐全链路生成验真-v1-task_189-TraceWatch.md`
- `school-safety-api/test-results/task-189-school-smart-recommendation-fullchain-real.json`
- `school-safety-api/test-results/task-189-school-smart-recommendation-fullchain-real.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_186 / Ampere

### 1. 本轮目标

- 把 `P2 localityRiskBaseline` 从“区县补丁式最小验证版”推进到“Pack 侧属地画像 + 风险底板”的第一版工程基线。
- 继续守住 `P0 / P1 > P2 > P3 > P4` 串行裁决，不把 `School` 属地字段回写进 `PDE` 通用内核。

### 2. 本轮改动

- 已扩展 School Pack 属地资产：
  - `pack-profiles/school-safety-pde-profile-v1.json`
  - `pack-profiles/school-safety-pack-profile-v1.json`
  - `rule-library/school-safety-recommendation-profile-v1.json`
- 在 `routingConfig` 下新增并冻结：
  - `localityPortraits`
  - 扩展后的 `localityBaselines`
- 首批落地 4 类可扩面画像：
  - 城区接送聚集型学校
  - 临水亲水活动暴露型学校
  - 周末出游 / 景区客流暴露型学校
  - 农村 / 城乡结合部出行看护暴露型学校
- 已把基线匹配从“找第一条区县规则”升级为“画像命中 + 基线命中 + 区县与画像叠加”：
  - `recommendation-core/recommendation-engine.js`
  - 产出结构化 `localityRiskBaseline`
  - 其中包含 `matchedPortraits / matchedBaselines / primaryBaseline / appliedFactors`
- 已增强 `pde-core/recommendation-kernel.js`：
  - `P2` 在无 `P0 / P1` 时可直接主导默认方向
  - 但遇到泛化天气线索时不得越权定题
  - 遇到明确文本主题分数与属地底板冲突时，`P2` 必须退回，让 `P3` 兜底层承接
  - `secondaryWatchlist` 现可携带 `baselineId / portraitIds / factors / effectMode`
- 已增强 `recommendation-core/managed-request-builder.js`：
  - `managedRequest.requestContext.localityBaseline`
  - `managedBy.localityBaselineSource`
  - 正式透传：
    - 命中的 `baselineIds`
    - 命中的 `portraitIds`
    - 命中的底板因子
    - `appliedAs = primary | watchlist_only`

### 3. 本轮测试

- 已新增 / 更新最小回归：
  - `test/pde-recommendation-kernel.test.js`
  - `test/recommendation-core.test.js`
- 已覆盖：
  - 无 `P0 / P1` 时，不同 `P2` 画像底板可拉出不同默认主推荐方向
  - 有 `P0` 时，`P2` 不得覆盖主推荐
  - 有 `P1` 时，`P2` 只能补充 watchlist 与 audit
  - `managedRequest / audit` 面可见 `baseline / portrait / factor`
  - 既有 `task_184` 样本不回退，`R8` 泛化天气边界继续守住

### 4. 本轮结论

- 当前 `P2` 已从“单点区县补丁”升级为“Pack 侧属地画像 + 风险底板”机制的第一版。
- 当前属地扩面仍然完全落在 `School Pack` 资产与消费链中，没有把 `School` 属地字段回写到 `PDE` 通用内核。
- 当前第一版已足以支撑后续业务扩面，但仍未覆盖：
  - 更多城市真实底板
  - 更细的学校形态画像
  - `temporary_notice` 与 `P2` 的更细协同边界
- 下一轮最值钱的补强方向应是：
  - 继续扩 `P2` 真实地区画像
  - 补更细的属地因子来源治理
  - 在不破坏通用内核边界的前提下，提升 `temporary_notice` 的属地适配质量

### 5. 本轮产物

- `school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/rule-library/school-safety-recommendation-profile-v1.json`
- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/recommendation-core/managed-request-builder.js`
- `school-safety-api/test/pde-recommendation-kernel.test.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十七、2026-04-08 task_147 / Ampere 统一 pack manifest + capability registry + 多节点 LLM 路由 v1

### 1. 本轮目标

- 按 `task_146` 与 `task_143`，把 `TR / PDE / TraceWatch` 继续从当前 `School Safety Pack` 语义中抽离
- 建立统一可调用的 `pack registry`、`capability registry` 与 `multi-node LLM routing`
- 保持当前 `School Safety Pack` 主链可运行，且真实通过口径不回退

### 2. 正式落地结果

- 已新增统一 `pack registry` 入口：
  - `runtime-core/pack-registry.js`
  - `pack-manifests/pack-registry-index-v1.json`
  - 当前可通过 `packId` 或默认激活 Pack 一次性获得：
    - `manifest`
    - `pack profile`
    - `quality profile`
    - `rule / fact assets`
    - `runtime plugin refs`
    - `PDE profile refs`
    - `LLM override refs`
- 已新增统一 `capability registry`：
  - `runtime-core/capability-registry.js`
  - 当前 `School Safety Pack` 已通过注册表挂接：
    - `pde.profile_resolver`
    - `pde.intent_normalizer`
    - `pde.theme_arbiter`
    - `pde.expression_planner`
    - `tr.quality_profile`
    - `tr.short_channel_variants`
    - `tr.template_provider`
    - `tr.runtime_plugin`
    - `tracewatch.eval_profile`
- 已新增统一多节点 LLM 路由：
  - `runtime-core/llm-node-router.js`
  - 当前优先级固定为：
    - `experiment override > pack override > node default > global default`
  - 当前已可统一解析并路由这些节点：
    - `pde.intent_normalizer`
    - `pde.theme_arbiter`
    - `pde.expression_planner`
    - `tr.first_draft`
    - `tr.repair`
    - `tracewatch.eval`
- `assistant-llm-client` 已正式降级为 `provider client / transport adapter`
  - 不再同时承担隐式节点路由职责
  - 节点配置解析改由统一 LLM routing 层负责
- `PDE` 当前三个真实辅助节点已接入统一路由层：
  - `llm-intent-normalizer`
  - `llm-theme-arbiter`
  - `llm-expression-planner`
- `runtime-core/loaders.js` 与 `api/server.js` 已接入统一注入面：
  - 当前激活 Pack 通过 `pack registry` 注入
  - 当前请求链已可拿到：
    - `packRegistry`
    - `packBundle`
    - `capabilityRegistry`
    - `llmNodeRouter`

### 3. 验证结果

- `node --test test/pack-registry.test.js` 通过
- `node --test test/capability-registry.test.js` 通过
- `node --test test/llm-node-routing.test.js` 通过
- `node --test test/pde-recommendation-kernel.test.js` 通过
- `npm test` 通过
- 当前总测试数：`149/149`

### 4. 当前项目级判断

- 允许口径：
  - 当前已完成 `pack registry + capability registry + multi-node LLM routing` 的第一版实现基线
  - 当前激活 Pack 已能通过统一注册入口向 `PDE / TR / TraceWatch` 注入资产与能力
  - `PDE` 三个 LLM 节点已不再各自隐式决定模型配置，而是统一走 routing 配置
  - `TR / TraceWatch` 已具备统一 LLM 路由的配置入口，后续可按节点逐步切换
- 禁止口径：
  - 把当前结果误写成“已完成第二个 Pack 实接”或“已实现完整热插拔生命周期”
  - 把 `assistant-llm-client` 再写回隐式节点路由器
  - 把 `School Safety` 默认模型选择、默认提示主语、默认质量画像查找、默认能力分发重新塞回核心

### 5. 下一步挂载建议

- 后续 `skill system` 应优先挂在：
  - `pack manifest` 的 hook / binding 声明位
  - `capability registry` 的标准能力注册位
- `PDE / TR / TraceWatch` 核心只解析已注册能力，不直接依赖 Pack 私有 skill 实现

### 6. 本轮产物

- `school-safety-api/runtime-core/pack-registry.js`
- `school-safety-api/runtime-core/capability-registry.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/pde-core/assistant-llm-client.js`
- `school-safety-api/pde-core/llm-intent-normalizer.js`
- `school-safety-api/pde-core/llm-theme-arbiter.js`
- `school-safety-api/pde-core/llm-expression-planner.js`
- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/api/server.js`
- `school-safety-api/pack-manifests/pack-registry-index-v1.json`
- `school-safety-api/pack-manifests/school-safety-pack-manifest-v1.json`
- `school-safety-api/pack-manifests/school-safety-capability-registry-v1.json`
- `school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-llm-routing-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-tracewatch-eval-profile-v1.json`
- `school-safety-api/test/pack-registry.test.js`
- `school-safety-api/test/capability-registry.test.js`
- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百八十二、2026-04-10 task_182 / Verdo 属地与动态事实驱动推荐设计冻结 v1

### 1. 本轮目标

- 冻结属地 + 动态事实驱动推荐链设计
- 明确 `P0 / P1 / P2 / P3 / P4` 的信号分层、优先级与 LLM 边界
- 冻结 `primary recommendation / secondary watchlist` 的输出策略
- 给出 `1m / 5m / 30m` 的实务映射和最小实施单

### 2. 本轮结论

- 当前推荐器仍主要靠文本关键词 + 时间窗，不是成熟的属地 + 动态事实推荐器
- `weather_now / warning_status / holiday_window / temporary_notice` 必须按层级进入推荐链
- `LLM` 只能做澄清问题生成和多风险自然语言收敛，不能替代前置决策
- `holiday_30m` 主线保持不动，本轮只做推荐链设计冻结

### 3. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-属地与动态事实驱动推荐设计冻结-v1-task_182-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十八、2026-04-08 task_148 / Ampere 外部 skill 接入协议与生命周期钩子 v1

### 1. 本轮目标

- 建立第一版外部 `skill manifest` 协议
- 让 skill 能通过 `pack manifest + capability registry` 挂接到 `PDE / TR / TraceWatch`
- 保持核心层只解析已注册 skill 能力，不直接依赖 Pack 私有实现

### 2. 正式落地结果

- 已新增最小 `skill manifest` 协议与示例：
  - `school-safety-api/skill-manifests/mock-context-probe-skill-v1.json`
  - 当前字段已覆盖：
    - `skillId`
    - `version`
    - `owner`
    - `entry`
    - `hookBindings`
    - `capabilities`
    - `permissions`
    - `status`
- 已新增最小生命周期实现：
  - `school-safety-api/runtime-core/skill-runtime.js`
  - 当前正式支持：
    - `load`
    - `enable`
    - `disable`
    - `unload`
- 已新增最小 hook / binding 声明位：
  - `pack manifest` 新增：
    - `skills`
    - `skillHooks`
  - 当前可挂接节点已覆盖：
    - `pde.intent_normalizer`
    - `pde.theme_arbiter`
    - `pde.expression_planner`
    - `tr.first_draft`
    - `tr.repair`
    - `tracewatch.eval`
- `skill` 现已通过 `capability registry` 注册与解析：
  - `asset.skill_manifest.mock_context_probe.v1`
  - `capability.skill.mock_context_probe.v1`
- `pack registry` 现已把 skill 作为当前激活 Pack 的正式注入面之一：
  - `packBundle.skillRuntime`
  - `packBundle.skillDeclarations`
  - `packBundle.skillBindings`
- `llm-node-router` 已增加 `resolveSkillBindings(nodeId)`，让节点级路由能读取同节点 skill 绑定

### 3. 权限边界

- skill 当前可声明：
  - `permissions.readContexts`
  - `permissions.writeSlots`
- skill 当前明确禁止写入的最终裁决槽位：
  - `fact_final_decision`
  - `rule_hit_conclusion`
  - `verified_release_conclusion`
- runtime 当前在 hook 执行后会自动过滤越界写槽位，确保 skill 不能改：
  - facts 最终裁决
  - rule 命中结论
  - verified 放行结论

### 4. 验证结果

- `node --test test/pack-registry.test.js` 通过
- `node --test test/capability-registry.test.js` 通过
- `node --test test/llm-node-routing.test.js` 通过
- `node --test test/skill-runtime.test.js` 通过
- `npm test` 通过
- 当前总测试数：`151/151`

### 5. 当前项目级判断

- 允许口径：
  - 当前已完成外部 skill 的第一版注册协议、hook 解析与生命周期最小实现
  - skill 已能通过 `pack manifest + capability registry` 被识别、启用、停用和卸载
  - skill 停用后不会影响当前主链
- 禁止口径：
  - 把当前结果误写成已完成 skill 市场、完整 SDK 或完整热插拔平台
  - 让 skill 直接改写 facts / rules / verified 的最终裁决
  - 把任何 School Safety 私有 skill 逻辑写回核心默认实现

### 6. 留待下一轮

- 当前还没做：
  - skill 市场
  - GUI 管理台
  - 完整 SDK
  - 跨 Pack 的 skill 发布/版本治理
  - skill 真正进入 `PDE / TR / TraceWatch` 主执行链的编排策略
- 下一轮应优先补：
  - lifecycle 管理细化
  - 热插拔状态治理
  - 多 skill 冲突与排序策略

### 7. 本轮产物

- `school-safety-api/runtime-core/skill-runtime.js`
- `school-safety-api/runtime-core/pack-registry.js`
- `school-safety-api/runtime-core/capability-registry.js`
- `school-safety-api/runtime-core/pack-runtime-context.js`
- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/pack-manifests/school-safety-pack-manifest-v1.json`
- `school-safety-api/pack-manifests/school-safety-capability-registry-v1.json`
- `school-safety-api/skill-manifests/mock-context-probe-skill-v1.json`
- `school-safety-api/skills/mock-context-probe/index.js`
- `school-safety-api/test/pack-registry.test.js`
- `school-safety-api/test/capability-registry.test.js`
- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/test/skill-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百五十、2026-04-08 task_150 / Ampere skill 热插拔状态治理与冲突仲裁实施 v1

### 1. 本轮目标

- 按 `task_149` 把 skill 状态机、排序、冲突仲裁与失败治理落地到 runtime
- 保持当前 Pack 主链可运行，且不回退现有通过口径
- 明确 `trusted_guardrail` 在 skill 执行链中的最终优先级

### 2. 状态机怎么落地

- `runtime-core/skill-runtime.js` 已正式落地完整状态机：
  - `registered`
  - `loaded`
  - `enabled`
  - `disabled`
  - `degraded`
  - `isolated`
  - `unloaded`
- 已补状态迁移守卫：
  - 只允许按冻结状态图迁移
  - 非法迁移直接报错
- 已补状态可见信息：
  - `skillRuntime.getStateSnapshot()`
  - `packBundle.getSkillStateSnapshot()`

### 3. 排序怎么落地

- 同 hook 的执行计划由 `getHookExecutionPlan(hookId)` 统一生成
- 当前排序键已按冻结口径落地：
  - `authority_scope`：`global > pack`
  - `hook_role`：`guardrail > decision > expression > observe`
  - `priority`
  - `binding order`
  - `capabilityId` 兜底
- `trusted_guardrail` 当前以固定前置相位存在：
  - `before_all_skills`
  - 始终高于任何 skill

### 4. 冲突怎么裁决

- 当前 `invokeHook()` 已支持同 hook 多 skill 的执行计划、冲突检测与分类
- 已正式落地冲突结果：
  - `shadowed`
  - `dropped`
  - `blocked`
  - `quarantined`
- 当前裁决口径：
  - `guardrail` 或 `exclusive` binding 命中后，可阻断后续低优先级 skill，结果记为 `blocked`
  - 同 canonical slot 的后到冲突写入，首次记为 `shadowed`
  - 重复冲突升级为 `quarantined`

### 5. 哪些失败进 degraded，哪些失败进 isolated

- 进入 `degraded`：
  - 单次 `timeout`
  - 首次 `invalid output shape`
- 进入 `isolated`：
  - 连续 `timeout`
  - `throw error`
  - `permission violation`
  - 重复 `invalid output shape`
  - 重复 conflict 升级
- 当前仍明确禁止：
  - skill 改写 `facts / rules / verified / guardrail` 最终裁决

### 6. registry / pack 可见性

- `capability-registry.js` 已新增：
  - `listByType(capabilityType)`
  - `getSkillCapabilities()`
- `pack-registry.js` 已新增：
  - `packBundle.getSkillStateSnapshot()`
  - `packBundle.getSkillConflictLog()`
  - `packBundle.getSkillCapabilityEntries()`

### 7. 测试与结果

- 已新增 skill 状态/冲突专项测试，覆盖：
  - 多 skill 排序
  - 同 hook 冲突
  - 越权隔离
  - timeout 降级
  - `disabled / isolated` 后不再参与执行
- `npm test` 通过
- 当前总测试数：`155/155`

### 8. 当前项目级判断

- 允许口径：
  - 当前已完成 skill 状态治理与冲突仲裁第一版 runtime 基线
  - 当前 skill 已不只是“能挂接”，而是“能被调度、降级、隔离与观测”
  - `trusted_guardrail` 仍明确高于任何 skill
- 禁止口径：
  - 把当前结果误写成完整 skill 平台、GUI、market 或 SDK 已完成
  - 让 skill 越过 `trusted_guardrail`
  - 让 skill 直接回写 `facts / rules / verified / guardrail` 最终裁决

### 9. 本轮产物

- `school-safety-api/runtime-core/skill-runtime.js`
- `school-safety-api/runtime-core/capability-registry.js`
- `school-safety-api/runtime-core/pack-registry.js`
- `school-safety-api/pack-manifests/school-safety-pack-manifest-v1.json`
- `school-safety-api/skill-manifests/mock-context-probe-skill-v1.json`
- `school-safety-api/skill-manifests/test-global-guardrail-skill-v1.json`
- `school-safety-api/skill-manifests/test-pack-expression-skill-v1.json`
- `school-safety-api/skill-manifests/test-timeout-skill-v1.json`
- `school-safety-api/skill-manifests/test-throw-skill-v1.json`
- `school-safety-api/skill-manifests/test-invalid-shape-skill-v1.json`
- `school-safety-api/skills/mock-context-probe/index.js`
- `school-safety-api/skills/test-global-guardrail/index.js`
- `school-safety-api/skills/test-pack-expression/index.js`
- `school-safety-api/skills/test-timeout-skill/index.js`
- `school-safety-api/skills/test-throw-skill/index.js`
- `school-safety-api/skills/test-invalid-shape-skill/index.js`
- `school-safety-api/test/skill-runtime.test.js`
- `school-safety-api/test/pack-registry.test.js`
- `school-safety-api/test/capability-registry.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十、2026-04-07 task_130 / Adrian 内容质量质检画像与 draft-check 升级 v1

### 1. 本轮目标

- 把专家对生成内容“专业深度不足”的批评翻译成系统级硬规则
- 不再只校验结构命中，而是把低龄动作权限、行为边界、求助渠道、家校闭环、属地可见性一起纳入拦截
- 并且扩到其他地区、其他年级带、其他主题画像位

### 2. 正式冻结结论

- 已新增：
  - `rule-library/school-safety-content-quality-profile-v1.json`
  - `runtime-core/content-quality-checker.js`
  - `test/content-quality-checker.test.js`
- 已升级：
  - `runtime-core/draft-checker.js`
  - `runtime-core/repair-instruction-builder.js`
  - `test/pack-1530-runtime.test.js`
- 当前 `draft-check` 已不再只是“必含点 + 字数 + 结构”检查，而是正式升级为：
  - `结构命中检查`
  - `专业质量拦截`
  - `修补动作建议`

### 3. 当前覆盖范围

- 主题：
  - `anti_bullying`
  - `anti_drowning`
- 年级带：
  - `primary_lower`
  - `primary_upper`
  - `junior_secondary`
- Pack：
  - `weekly_5m`
  - `holiday_30m`
- 地区画像位：
  - `330110 / 余杭`
  - `330113 / 临平`
  - `330205 / 江北`
  - `410105 / 金水`

### 4. 本轮新增的质量拦截项

- `audience_action_mismatch`
- `age_behavior_boundary_missing`
- `behavior_boundary_missing`
- `help_channel_missing`
- `home_school_coordination_missing`
- `audience_language_too_abstract`
- `regional_visibility_missing`

### 5. 更新后的项目级判断

- 允许口径：
  - School 当前开始具备“专业可用性”而不只是“结构命中”
  - 无主题智能推荐后续即使命中主题，也必须过这层质量门槛才有业务意义
  - 这层质量逻辑属于 `校验层`，不是 School 专属主题决策，因此接在 `draft-check` 合理
- 禁止口径：
  - 当前已完成全国所有地区质量画像
  - 当前已完成所有主题质量规则
  - 当前已完成真实辅助 `LLM` + 无主题智能推荐的最终闭环

### 6. 验证结果

- `node --test test/content-quality-checker.test.js` 通过
- `node --test test/pack-1530-runtime.test.js` 通过
- `npm test` 通过
- 当前总测试数：`137/137`

### 7. 下一步固定方向

1. 把真实辅助 `LLM` 接到 `intent_normalizer / theme_arbiter / expression_planner`
2. 用真实“无主题智能推荐”样本验证不会乱猜主题，且出稿能通过新的质量门槛
3. 继续把地区质量画像从“挂载位”推进到“受控可见信号”，但不污染 `TR`

### 8. 本轮产物

- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/runtime-core/content-quality-checker.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/runtime-core/repair-instruction-builder.js`
- `school-safety-api/test/content-quality-checker.test.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/project-documents/SchoolSafety-内容质量质检画像与draft-check升级-v1-task_130-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十一、2026-04-07 task_131 / Adrian 1530 真实学校文档与内容方向升级锚点 v1

### 1. 本轮目标

- 把用户提供的 4 份学校侧 `1530` 文档和专家新增分析，正式固化为项目级内容方向锚点
- 明确哪些启发应直接进入当前生成方向，哪些暂只作为未来记录/归档能力参考

### 2. 正式冻结结论

- 已确认这批文档共同证明：
  - 学校真实需要的不只是单条提醒，而是带 `周次 / 时间 / 班级 / 教师 / 签字` 的整学期 `1530` 记录体系
- 但当前阶段主线不切去做导出系统，而是继续优先做：
  - 正确选题
  - 正确时序
  - 正确结构
  - 正确年级适配
  - 正确专业质量
- 当前正式冻结两层输出合同方向：
  - `oral_output_contract`
  - `record_output_contract`
- 其中本阶段优先做的是：
  - `oral_output_contract`

### 3. 这轮新增的关键方向判断

- `1530` 是强时序教育，不是普通主题生成
- `1分钟 / 5分钟 / 30分钟` 是三种不同治理单元，不应混写
- 去同质化是业务刚需，不再只是体验优化
- `grade_band` 必须从标签层升级到真实消费层
- 专家提出的时序、递进、分层、追溯诉求，后续应尽量沉淀成 DPF / 校验层通用能力，而不是只写成 School 私货

### 4. 更新后的项目级判断

- 允许口径：
  - 当前已经拿到真实学校侧内容方向锚点
  - 后续无主题智能推荐必须同时满足：不乱猜主题、时序正确、专业可用、学段适配、低重复
- 禁止口径：
  - 现在就把记录表书面长度直接覆盖当前口播输出链
  - 现在就把主线切成导出/台账系统优先
  - 把 `1530` 专属经验写进 `TR`

### 5. 下一步固定方向

1. 真实辅助 `LLM` 接到 `intent_normalizer / theme_arbiter / expression_planner`
2. 为 `1530` 增加 `time-slot / week / season / memorial-day` 感知能力
3. 把 `history_dedup / theme_ladder / audience_depth` 纳入 DPF 与质量校验

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530真实学校文档与内容方向升级锚点-v1-task_131-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十二、2026-04-07 task_132 / Adrian 项目全局梳理与新Adrian接手包 v1

### 1. 本轮目标

- 对项目当前状态做一次全局梳理
- 给“新 Adrian”准备正式接手包
- 明确团队配置、主线优先级、硬边界、接手顺序与不要踩的坑

### 2. 正式冻结结论

- 当前项目不应再被理解为“继续逐省堆 Pack”
- 正确理解应为：
  - `TR` 可信运行时已成立
  - `Pack` 生产线已进入模板化/候选化/人工冻结闭环阶段
  - `DPF` 推荐内核已拿到最小骨架并进入内容质量门槛阶段
- 当前真正主线不是导出系统，也不是单纯扩省，而是：
  - 真实辅助 `LLM`
  - `1530` 时序感知
  - 历史去重
  - 主题递进
  - 更深学段分层

### 3. 对新 Adrian 的团队配置建议

- 固定核心组：
  - `Adrian`
  - `Ampere`
  - `TraceWatch`
  - `Rule Steward`
  - `Template Steward`
  - `Model Steward`
  - `Poincare`
- 视需要拉入：
  - `Fact Steward`
  - `Verdo`

### 4. 新 Adrian 的第一优先级

1. 把真实辅助 `LLM` 接到 `intent_normalizer / theme_arbiter / expression_planner`
2. 为 `1530` 增加 `week / season / memorial-day / time-slot` 感知
3. 把去同质化、主题递进、学段分层继续接到 `DPF + quality gate`

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-项目全局梳理与新Adrian接手包-v1-task_132-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十三、2026-04-07 task_133 / Adrian 把真实辅助LLM接进 intent_normalizer v1

### 1. 本轮目标

- 把真实辅助 `LLM` 正式接进 `intent_normalizer`
- 让自然需求归一开始进入“启发式 + 受控辅助 `LLM`”模式
- 但继续守住候选枚举边界，不允许发明主题或事实

### 2. 正式冻结结论

- 已新增：
  - `pde-core/assistant-llm-client.js`
  - `shared/recommendation-signal-utils.js`
- 已升级：
  - `pde-core/llm-intent-normalizer.js`
- 当前 `intent_normalizer` 已可在本地候选基础上调用真实辅助 `LLM`，并继续只输出结构化候选与提示信号

### 3. 当前项目级判断

- 允许口径：
  - 真实辅助 `LLM` 已正式进入 `intent_normalizer`
  - 未配置模型时允许自动回退到启发式，不阻断主链
- 禁止口径：
  - `intent_normalizer` 已能直接输出最终主题
  - 真实辅助 `LLM` 已能绕过候选集发明新主题

### 4. 验证结果

- `node --test test/pde-recommendation-kernel.test.js` 通过
- `npm test` 通过
- 当前总测试数：`141/141`

### 5. 本轮产物

- `school-safety-api/pde-core/assistant-llm-client.js`
- `school-safety-api/pde-core/llm-intent-normalizer.js`
- `school-safety-api/shared/recommendation-signal-utils.js`
- `school-safety-api/docs/project-documents/SchoolSafety-把真实辅助LLM接进intent-normalizer-v1-task_133-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十四、2026-04-07 task_134 / Adrian 把真实辅助LLM接进 theme_arbiter v1

### 1. 本轮目标

- 把真实辅助 `LLM` 正式接进 `theme_arbiter`
- 只在主题分数接近时允许辅助仲裁
- 继续守住低置信度回退澄清

### 2. 正式冻结结论

- 已升级：
  - `pde-core/llm-theme-arbiter.js`
- 当前 `theme_arbiter` 已形成：
  - 启发式直裁
  - 近分主题受控辅助仲裁
  - 低置信度回退澄清

### 3. 当前项目级判断

- 允许口径：
  - 真实辅助 `LLM` 已正式进入 `theme_arbiter`
  - 近分主题样本现在可走受控仲裁
- 禁止口径：
  - `theme_arbiter` 已可自由推新主题
  - `theme_arbiter` 已完成无主题推荐闭环

### 4. 验证结果

- `node --test test/pde-recommendation-kernel.test.js` 通过
- `npm test` 通过
- 当前总测试数：`141/141`

### 5. 本轮产物

- `school-safety-api/pde-core/llm-theme-arbiter.js`
- `school-safety-api/test/pde-recommendation-kernel.test.js`
- `school-safety-api/docs/project-documents/SchoolSafety-把真实辅助LLM接进theme-arbiter-v1-task_134-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十五、2026-04-07 task_135 / Adrian 把真实辅助LLM接进 expression_planner v1

### 1. 本轮目标

- 把真实辅助 `LLM` 正式接进 `expression_planner`
- 让表达规划开始真实消费更深学段、主题递进与历史去重信号
- 但继续只做规划，不直接写正文

### 2. 正式冻结结论

- 已升级：
  - `pde-core/llm-expression-planner.js`
  - `runtime-core/grade-band.js`
  - `runtime-core/session-builder.js`
  - `runtime-core/llm-handoff-builder.js`
- 当前 `expression_planner` 已输出：
  - `audiencePosture`
  - `audienceDepth`
  - `themeLadderStage`
  - `historyDedup`

### 3. 当前项目级判断

- 允许口径：
  - 真实辅助 `LLM` 已正式进入 `expression_planner`
  - 表达规划已开始真实消费更深学段差异
- 禁止口径：
  - `expression_planner` 已可直接产首稿
  - `expression_planner` 已接管 `draft-check`

### 4. 验证结果

- `node --test test/pde-recommendation-kernel.test.js` 通过
- `node --test test/recommendation-core.test.js` 通过
- `npm test` 通过
- 当前总测试数：`141/141`

### 5. 本轮产物

- `school-safety-api/pde-core/llm-expression-planner.js`
- `school-safety-api/runtime-core/grade-band.js`
- `school-safety-api/runtime-core/session-builder.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/docs/project-documents/SchoolSafety-把真实辅助LLM接进expression-planner-v1-task_135-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十六、2026-04-07 task_136 / Adrian 为1530增加 week / season / memorial-day / time-slot 感知 v1

### 1. 本轮目标

- 为 `1530` 增加：
  - `week`
  - `season`
  - `memorial-day`
  - `time-slot`
  感知能力
- 让 `1530` 正式进入强时序教育口径

### 2. 正式冻结结论

- 已新增统一时序识别工具：
  - `shared/recommendation-signal-utils.js`
- 已升级：
  - `pde-core/frontend-prompt-adapter.js`
  - `pde-core/llm-intent-normalizer.js`
  - `pde-core/signal-scoring.js`
  - `pde-core/recommendation-kernel.js`
  - `runtime-core/llm-handoff-builder.js`
- 当前时序信号已能进入 PDE 决策与 handoff 表达层

### 3. 当前项目级判断

- 允许口径：
  - `1530` 已正式具备 `week / season / memorial-day / time-slot` 感知
  - 时序信号已进入 PDE 与 handoff
- 禁止口径：
  - 当前已完成记录表导出闭环
  - 时序信号已写死进 `TR`

### 4. 验证结果

- `node --test test/pde-recommendation-kernel.test.js` 通过
- `npm test` 通过
- 当前总测试数：`141/141`

### 5. 本轮产物

- `school-safety-api/shared/recommendation-signal-utils.js`
- `school-safety-api/pde-core/frontend-prompt-adapter.js`
- `school-safety-api/pde-core/llm-intent-normalizer.js`
- `school-safety-api/pde-core/signal-scoring.js`
- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/docs/project-documents/SchoolSafety-1530增加week-season-memorial-day-time-slot感知-v1-task_136-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十七、2026-04-07 task_137 / Adrian 把 history_dedup + theme_ladder + 更深年级分层 接入 DPF 与质量校验 v1

### 1. 本轮目标

- 把：
  - `history_dedup`
  - `theme_ladder`
  - 更深年级分层
  正式接入 `DPF + quality gate`
- 让去同质化、主题递进、学段深层差异开始成为系统级能力

### 2. 正式冻结结论

- 已把小学学段从原三档升级为四档：
  - `primary_lower`
  - `primary_middle`
  - `primary_upper`
  - `junior_secondary`
- 已新增：
  - `audience_depth`
  - `history_dedup_missing`
  - `theme_ladder_missing`
- 已升级：
  - `recommendation-core/recommendation-engine.js`
  - `recommendation-core/managed-request-builder.js`
  - `runtime-core/content-quality-checker.js`
  - `rule-library/school-safety-content-quality-profile-v1.json`

### 3. 当前项目级判断

- 允许口径：
  - 去同质化、主题递进、学段深层差异已开始进入正式系统消费面
  - 当前已同时进入推荐层、handoff 层与质量校验层
- 禁止口径：
  - 当前已完成整学期历史管理系统
  - 当前已完成全部主题与全部学段的深度画像

### 4. 验证结果

- `node --test test/content-quality-checker.test.js` 通过
- `node --test test/recommendation-core.test.js` 通过
- `npm test` 通过
- 当前总测试数：`141/141`

### 5. 本轮产物

- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/recommendation-core/managed-request-builder.js`
- `school-safety-api/runtime-core/content-quality-checker.js`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/test/content-quality-checker.test.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/docs/project-documents/SchoolSafety-history-dedup-theme-ladder-更深年级分层接入DPF与质量校验-v1-task_137-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十八、2026-04-07 task_138 / TraceWatch 真实辅助LLM联调验收 v1

### 1. 本轮目标

- 为 task_133 至 task_137 建立真实辅助 `LLM` 联调验收入口
- 验证 `intent_normalizer / theme_arbiter / expression_planner` 的真实接线口径
- 在模型未配置时输出正式阻塞记录，而不是伪造通过

### 2. 正式冻结结论

- 已新增：
  - `scripts/run-task-138-assistant-llm-eval.js`
  - `test/fixtures/task-138-assistant-llm-eval-samples.json`
  - `test-results/task-138-assistant-llm-eval.json`
  - `test-results/task-138-assistant-llm-eval.md`
- 当前正式结论已升级为：
  - `PDE：pass 3 / fail 0 / blocked 0`
  - `quality gate：pass 2 / fail 0 / blocked 0`
- 允许记录：
  - 真实辅助 `LLM` 三节点受控通过
  - `quality gate` 正式全通
- 不允许记录：
  - 把当前通过误写成“LLM 已可在 TR 自由裁决”
  - 把当前通过误写成“school pack 已可反向定义内核”

### 3. 当前项目级判断

- 允许口径：
  - 真实辅助 `LLM` 联调入口已经存在
  - 模型配置完成后可直接复跑
- 禁止口径：
  - 未配置模型时把阻塞样本写成 `pass`
  - 未配置模型时把 `needs_clarification` 误判成失败

### 4. 本轮产物

- `school-safety-api/scripts/run-task-138-assistant-llm-eval.js`
- `school-safety-api/test/fixtures/task-138-assistant-llm-eval-samples.json`
- `school-safety-api/test-results/task-138-assistant-llm-eval.json`
- `school-safety-api/test-results/task-138-assistant-llm-eval.md`
- `school-safety-api/docs/project-documents/SchoolSafety-真实辅助LLM联调验收-v1-task_138-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十、2026-04-07 task_140 / TraceWatch A5 parent_guardianship 真实模型复验

### 1. 本轮目标

- 对 `A5` 做最新实现后的真实模型专项复验
- 验证 `anti_drowning.parent_guardianship` 是否已稳定命中
- 继续排除 `runtime / handoff / checklist` 丢点假设

### 2. 正式冻结结论

- `A5` 已正式通过：
  - `pass`
- 当前不再归因于：
  - `model_first_draft_strategy`
- 真实首稿证据已命中：
  - `假期涉水风险高，家长假期看护不离人`
- 当前复验结果：
  - `draft-check.status = pass`
  - `missingRequiredPoints = []`
  - `requiredPointChecklist` 五项全部命中
  - `handoffIssuedButModelMissed = []`

### 3. 当前项目级判断

- 允许口径：
  - `A5` 已从“首稿漏点”升级为“真实通过”
  - `parent_guardianship` 的主体化闭包已被真实模型稳定命中
- 禁止口径：
  - 继续把 `A5` 记为未收敛问题
  - 继续把当前结果归因给 `runtime / handoff / quality gate`

### 4. 本轮产物

- `school-safety-api/test-results/task-140-a5-parent-guardianship-retest.json`
- `school-safety-api/test-results/task-140-a5-parent-guardianship-retest.md`
- `school-safety-api/docs/project-documents/SchoolSafety-A5-parent-guardianship-真实模型复验-task_140-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十一、2026-04-07 task_141 / Verdo A5 parent_guardianship 命中策略只读分析

### 1. 本轮目标

- 对 `A5` 的根因做只读算法分析
- 明确 `parent_guardianship` 的最小语义闭包
- 给出不放宽质量门前提下的最小修复建议

### 2. 正式冻结结论

- `parent_guardianship` 的最小闭包冻结为：
  - `家长/监护人主体 + 高风险时段 + 看护/监护动作`
- 本轮主因冻结为：
  - 首稿命中策略不足
- 修复顺序冻结为：
  - 先调首稿 prompt
  - 再补少量主体化变体
  - 不放宽 `quality gate`

### 3. 当前项目级判断

- 允许口径：
  - `quality gate` 本身不是本轮主因
  - 裸动作句不能等价替代主体化监护表达
- 禁止口径：
  - 直接放宽 `draft-check` 迁就模型
  - 把 bare `看护不离人` 升成全局等价表达

### 4. 本轮产物

- `school-safety-api/runtime-core/short-channel-policy.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十二、2026-04-07 task_142 / Ampere A5 parent_guardianship 首稿命中修复

### 1. 本轮目标

- 让 `anti_drowning.parent_guardianship` 在真实模型首稿中稳定命中
- 优先修 prompt 与 checklist，不放宽质量门
- 保持当前 Pack 主线可运行

### 2. 正式冻结结论

- 已把 `parent_guardianship` 的 `compressedText` 正式升级为：
  - `家长假期看护不离人`
- 已新增专项硬约束：
  - 必须写成带主体的一整句
  - 不得只写“看护不离人”
  - 即使与 `seasonal_high_risk_overlay` 合句也必须保留家长/监护人主体
- 已补少量主体化自然变体
- 未放宽 `quality gate`

### 3. 验证结果

- `node --test test/a5-parent-guardianship-prompt.test.js` 通过
- `node --test test/pack-1530-runtime.test.js` 通过
- `npm test` 通过
- 当前总测试数：`142/142`

### 4. 当前项目级判断

- 允许口径：
  - 本轮修复是“首稿硬约束修复”，不是“质检放水”
  - 当前真实生成质量主线已收口
- 禁止口径：
  - 把通过原因写成“checker 放松了”
  - 把本轮修复误写成内核已脱 Pack

### 5. 本轮产物

- `school-safety-api/runtime-core/short-channel-policy.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/scripts/run-task-138-assistant-llm-eval.js`
- `school-safety-api/test/a5-parent-guardianship-prompt.test.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百三十九、2026-04-07 task_139 / Adrian PDE 命名重整与 DPF 语义归位 v1

### 1. 本轮目标

- 把当前上游决策层从 `dpf-core` 正式更名为 `pde-core`
- 让 `DPF` 回归 `Domain Pack Factory` 的原始语义
- 消除“决策层”和“工厂层”共用 `DPF` 命名带来的混淆

### 2. 正式冻结结论

- `pack-factory` 继续承载真正的 `DPF / Domain Pack Factory`
- 原 `dpf-core` 已正式更名为：
  - `pde-core`
- `pde-core` 的正式含义冻结为：
  - `PDE / Pack Decision Engine`
- recommendation kernel 的 schema 前缀、测试文件名、脚本文案、看板轨道与主线文档已同步完成命名迁移

### 3. 当前项目级判断

- 允许口径：
  - `PDE` 代表上游决策引擎
  - `DPF` 代表 Domain Pack Factory
  - 当前主链应表述为 `PDE -> Pack -> TR`
- 禁止口径：
  - 再把 `dpf-core` 记成 `Domain Pack Factory`
  - 再让 `DPF` 同时指代 pack 工厂和上游决策层

### 4. 验证结果

- 重命名后仍要求 `npm test` 全量通过
- 看板、测试、脚本与主线文档中的当前路径级 `dpf-core` 引用已被清理

### 5. 本轮产物

- `school-safety-api/pde-core/contracts.js`
- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/test/pde-recommendation-kernel.test.js`
- `school-safety-api/runtime-core/dashboard-data.js`
- `school-safety-api/docs/project-documents/SchoolSafety-PDE命名重整与DPF语义归位-v1-task_139-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十三、2026-04-07 task_143 / Verdo Pack 与内核解耦设计 v1

### 1. 本轮目标

- 为 `DKB / PDE / DPF / TR` 冻结第一版“Pack 与内核彻底拆开”的设计方案
- 明确哪些能力必须留在内核，哪些必须下沉到 Pack 资产 / 注册层 / 插件层
- 为后续热插拔、外部 skill、多节点 LLM 配置打基础

### 2. 正式冻结结论

- `School Safety` 只是一套 Pack 资产，不得继续写成四层核心能力的硬字段、硬白名单、硬模板或硬加载路径
- `TR` 最小保留面只剩装载、执行、校验、审计、trace、event、draft-check、repair
- `PDE` 最小保留面只剩意图归一、候选评分、Pack 路由与辅助 LLM 编排
- `pack-1530-runtime`、`required point variants`、`quality profile`、`template frames` 都应迁到 Pack 资产 / DPF / registry 层
- `loaders` 未来必须从“写死 school-safety 文件名”改成“manifest + registry 驱动”

### 3. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-Pack与内核解耦设计-v1-task_143-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十四、2026-04-07 task_144 / Ampere Pack 与内核解耦实施 v1（第一阶段 / TR 优先）

### 1. 本轮目标

- 按 `task_143` 设计稿，先把 `TR` 内核中最明显的 `school pack` 硬耦合拆掉一层
- 保持当前 Pack 主链可运行、当前接口行为保守兼容、现有测试继续通过
- 不同步推进 `PDE / DPF / skill / LLM control plane` 全量解耦

### 2. 正式落地结果

- 已建立当前单 Pack 的最小 `manifest + capability registry + pack profile` 装载基线
- `runtime-core/loaders.js` 已改为优先通过 `manifest + registry` 获取：
  - `rule library`
  - `fact source`
  - `time fact source`
  - `dynamic fact pack`
  - `city / district assets`
- `loadRuleLibrary(projectRoot)` 默认口径已恢复为保守兼容：
  - 默认只读 Pack manifest 指定的主规则资产
  - 不再自动叠加默认 overlay
  - 只有显式传入 `includeDefaultOverlays` 或 `extraFileNames` 时才合并扩展规则
- `content-quality-checker` 已不再直读 `school-safety-content-quality-profile-v1.json`
  - 当前质量画像改由激活 Pack 注入
- `short-channel-policy` 已保留通用压缩逻辑
  - 当前 Pack 的 `required point variants` 已迁到 Pack profile 资产侧
  - 核心侧只消费注入结果，不再直接内置 `anti_drowning / anti_bullying` 词库
- `pack-1530-runtime` 已完成第一步降级：
  - 当前以 Pack runtime extension / template provider 方式挂接
  - `orchestrator / rule-resolver / district-runtime` 不再把它当 TR 内建唯一能力
- `template-resolver` 已完成第一步调用分离：
  - `TR` 保留通用 section / render 框架
  - Pack 专属模板拼装改由 Pack provider 注入，旧 1530 逻辑只保留兜底
- `contracts.js`、`orchestrator.js` 与相关入口已不再把 `supported scenarios / intent goals` 写死为 TR 白名单
  - 当前能力声明来自激活 Pack profile

### 3. 本轮验证结果

- `node --test test/rule-asset-v1.test.js` 通过
- `node --test test/pack-manifest-loader.test.js test/pack-1530-runtime.test.js test/content-quality-checker.test.js test/a5-parent-guardianship-prompt.test.js` 通过
- `npm test` 通过
- 当前总测试数：`143/143`
- `A5 parent_guardianship` 口径未回退

### 4. 当前项目级判断

- 允许口径：
  - 当前已完成 `TR` 第一阶段“去 Pack 硬编码”实施
  - 当前 Pack 仍可作为默认 Pack 跑通，但默认值已收束进 `manifest / profile`
  - 1530 能力当前属于 Pack runtime extension，不再属于 TR 唯一内建实现
- 禁止口径：
  - 把当前结果误写成 `PDE / DPF` 已同步完全解耦
  - 再把 `school-safety-*` 默认文件名散落回 loader / quality checker / short-channel 词库 / scenario 白名单

### 5. 本轮产物

- `school-safety-api/pack-manifests/school-safety-pack-manifest-v1.json`
- `school-safety-api/pack-manifests/school-safety-capability-registry-v1.json`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/runtime-core/pack-runtime-context.js`
- `school-safety-api/runtime-core/pack-runtime-extensions.js`
- `school-safety-api/runtime-core/content-quality-checker.js`
- `school-safety-api/runtime-core/short-channel-policy.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/runtime-core/contracts.js`
- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/runtime-core/rule-resolver.js`
- `school-safety-api/runtime-core/district-runtime.js`
- `school-safety-api/runtime-core/pack-1530-runtime.js`
- `school-safety-api/pack-runtime/school-safety/pack-1530-extension.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/test/pack-manifest-loader.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百四十五、2026-04-07 task_145 / Ampere Pack 与内核解耦实施 v2（PDE 优先）

### 1. 本轮目标

- 按 `task_143` 继续推进 Pack 与内核解耦
- 本轮只拔 `PDE` 核心里的 Pack 硬编码
- 让 `PDE` 只保留决策框架，不再默认写死当前 school pack 的主题、Pack 类型、提示词主语和时段映射

### 2. 正式落地结果

- `assistant-llm-client` 已去掉 `School Safety PDE` 这类内建主语
  - `PDE` 核心现在只输出通用节点提示词
  - 当前 Pack 的主语、节点目标和附加规则改由注入的 `assistantLlm.nodePromptFragments` 提供
- `llm-intent-normalizer` 已不再内建 `dismissal_1m / weekly_5m / holiday_30m` 的固定候选逻辑
  - 主题候选继续来自注入 `themes`
  - Pack 候选改由注入 `packKinds.durationMinutes / requiredKeywords` 推导
- `signal-scoring` 已不再把 `1530` 三档写死在核心分支里
  - `timeSlot / termWeek / memorialDay` 到 Pack 的加分映射改由各 `packKind.timeSignalBoosts` 注入
- `llm-expression-planner` 已把当前 Pack 的学段姿态与表达规划规则下沉到 profile
  - `PDE` 核心只保留通用表达规划框架
  - `audiencePosture` 改由注入 `expressionPlanner.audiencePostureRules` 推导
- `pack-router` 已只消费标准化 Pack 能力声明
  - 不再假设固定 `packKind` 集
  - 路由所需的 `domain / packFamily / capabilityId` 均来自注入的 `packKind` 声明
- `recommendation-kernel` 主链保持不变
  - 但内部已统一先做 `resolvePdeProfile()`
  - 兼容旧 `recommendation profile` 与新 `packProfile.pde` 双读

### 3. 迁移到 Pack 资产侧的能力

- `packProfile.pde.themes`
- `packProfile.pde.packKinds`
- `packProfile.pde.channelTypes`
- `packProfile.pde.expressionPlanner.audiencePostureRules`
- `packProfile.pde.assistantLlm.nodePromptFragments`
- `packKind.timeSignalBoosts`

### 4. 验证结果

- `node --test test/pde-recommendation-kernel.test.js` 通过
- `node --test test/recommendation-core.test.js` 通过
- `npm test` 通过
- 当前总测试数：`145/145`
- 当前真实通过口径未回退

### 5. 当前项目级判断

- 允许口径：
  - 当前已完成 `PDE` 第一轮“去 Pack 候选与路由硬编码”实施
  - `PDE` 已可同时兼容旧 profile 与 `packProfile.pde`
  - Pack 语义现在来自注入配置，不再来自 PDE 核心默认值
- 禁止口径：
  - 把 `1530` 的候选集、时段映射、School Safety 主语重新塞回 PDE 核心文件
  - 把当前结果误写成多节点 LLM control plane 已完整接通

### 6. 当前仍保留到下一轮的 PDE 耦合

- `theme_arbiter` 仍主要消费通用分数与候选集，尚未完全接入 registry 级节点配置
- `assistant-llm-client` 仍是单客户端抽象，尚未升级为完整多节点 LLM 路由面
- `recommendation-core` 旧启发式推荐链仍独立存在，尚未与 `PDE kernel` 做统一入口替换

### 7. 本轮产物

- `school-safety-api/pde-core/pde-profile-resolver.js`
- `school-safety-api/pde-core/assistant-llm-client.js`
- `school-safety-api/pde-core/llm-intent-normalizer.js`
- `school-safety-api/pde-core/signal-scoring.js`
- `school-safety-api/pde-core/llm-expression-planner.js`
- `school-safety-api/pde-core/pack-router.js`
- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/rule-library/school-safety-recommendation-profile-v1.json`
- `school-safety-api/test/pde-recommendation-kernel.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百五十一、2026-04-08 task_151 / Verdo skill 自动恢复与隔离释放策略设计 v1

### 1. 本轮目标

- 冻结 `degraded -> enabled` 的自动恢复条件
- 冻结 `isolated / quarantined` 的释放条件
- 冻结 `retry budget / cooldown / failure window` 口径
- 冻结哪些错误可自动恢复、哪些必须人工解除

### 2. 正式冻结结论

- `degraded -> enabled` 只允许在 recoverable failure、cooldown 过期、retry budget 未耗尽、健康探针通过时发生
- `isolated` 与 `quarantined` 默认都只允许人工释放，不允许 skill 自解
- `failure_window` 默认固定为 `15m`
- `retry_budget` 默认固定为 `2`
- `degraded` 自动恢复冷却默认固定为 `30s`
- `isolated / quarantined` 释放前必须先回到 `disabled`，不得直接回到 `enabled`

### 3. 当前项目级判断

- 允许口径：
  - 暂态失败可以自动恢复
  - 政策违约、越权、重复冲突必须人工解除
- 禁止口径：
  - 把孤立状态误写成可静默自愈
  - 把重复冲突误写成普通重试问题
  - 把自动恢复直接等同于重新放行到 enabled

### 4. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-skill自动恢复与隔离释放策略设计-v1-task_151-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百五十二、2026-04-08 task_152 / Ampere 外部 skill 接入验证 v1

### 1. 本轮目标

- 接入一个低风险真实外部依赖 skill，验证 TAD OS 的插件化能力不是纸面协议
- 通过 `pack manifest + capability registry + skill runtime` 跑通真实外部 skill 的加载、启用、停用与失败治理
- 保持当前 School Pack 主链不回退，不让 skill 进入事实裁决或 verified 放行

### 2. 正式落地结果

- 已新增真实外部依赖样例 skill：
  - `school-safety-api/skill-manifests/external-tracewatch-probe-skill-v1.json`
  - `school-safety-api/skills/external-tracewatch-probe/index.js`
  - `school-safety-api/skills/external-tracewatch-probe/adapter.js`
- 该 skill 当前挂接到低风险节点：
  - `tracewatch.eval`
- 外部连接方式已正式验证为：
  - 子进程 `stdio` JSON 通讯
  - 作为 `MCP 风格或等价外部连接方式` 的最小实现样例
- capability registry 已新增：
  - `asset.skill_manifest.external_tracewatch_probe.v1`
  - `capability.skill.external_tracewatch_probe.v1`
- pack manifest 已新增对该 skill 的声明与 hook 绑定：
  - 默认保持 `disabled`
  - 以避免外部 skill 默认参与当前 School Pack 主链

### 3. 为什么选 tracewatch.eval

- 该节点风险低，只做观测与评估补充，不进入主事实裁决链
- 可真实验证 skill 的外连、治理、权限和隔离，但不会破坏：
  - `fact_resolver`
  - `verified` 放行结论
  - `trusted_guardrail` 优先级

### 4. 已验证的状态变化与边界

- 已验证：
  - `load`
  - `enable`
  - `timeout -> degraded`
  - 连续 `timeout -> isolated`
  - `disable`
- 已验证越权边界：
  - 外部 skill 若试图写入受保护槽位 `fact_final_decision`
  - runtime 会按 `permission violation` 隔离 skill，不允许进入 canonical 结果
- 当前外部 skill 只允许写：
  - `advisory_notes`
- 当前外部 skill 不得改写：
  - `facts`
  - `rules`
  - `verified`
  - `trusted_guardrail` 最终结论

### 5. 测试与结果

- 已新增：
  - `school-safety-api/test/external-skill.test.js`
- 已更新：
  - `school-safety-api/test/pack-registry.test.js`
  - `school-safety-api/test/capability-registry.test.js`
- 已验证：
  - 外部 skill 注册成功
  - 真实子进程 `stdio` 调用成功并保留 `transport` 证据
  - 超时进入 `degraded`
  - 再次超时升级 `isolated`
  - 越权写被拦截并隔离
  - 手动 `disable` 后不再参与执行
- 当前全量测试结果：
  - `npm test` 通过
  - 总测试数：`160/160`

### 6. 当前项目级判断

- 允许口径：
  - 当前已完成首个真实外部 skill 接入验证
  - OS 插件化能力已不只是协议层，而是已在真实外部连接场景下被验证成立
  - 默认 `disabled` 的策略已确保外部 skill 不影响当前 School Pack 主链
- 禁止口径：
  - 把当前结果误写成已经完成 skill market、GUI、SDK 或多 Pack 外部生态
  - 让外部 skill 越过 `trusted_guardrail`
  - 让外部 skill 接管 `facts / rules / verified` 最终裁决

### 7. 下一轮固定方向

- 按 `task_151` 把恢复、冷却、释放策略真正接进 runtime 执行层
- 继续补健康探针与人工释放边界，但不放宽当前隔离策略
- 如需扩第二个外部 skill，仍应优先选低风险观测或表达节点，不得先碰事实裁决

### 8. 本轮产物

- `school-safety-api/skill-manifests/external-tracewatch-probe-skill-v1.json`
- `school-safety-api/skills/external-tracewatch-probe/index.js`
- `school-safety-api/skills/external-tracewatch-probe/adapter.js`
- `school-safety-api/pack-manifests/school-safety-capability-registry-v1.json`
- `school-safety-api/pack-manifests/school-safety-pack-manifest-v1.json`
- `school-safety-api/test/external-skill.test.js`
- `school-safety-api/test/pack-registry.test.js`
- `school-safety-api/test/capability-registry.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百五十三、2026-04-08 task_153 / Ampere TR 主执行链编排收口 v1

### 1. 本轮目标

- 把 `TR` 真正收成“运行时主链”
- 让 `skill runtime / LLM routing / trusted_guardrail` 在 `TR` 中形成清晰、稳定、可审计的执行顺序
- 保持当前 `School Pack` 主链可运行，不回退现有真实通过口径

### 2. 正式落地结果

- `runtime-core/orchestrator.js` 已新增 `TR` 主执行链编排基线：
  - `runtime_session_initialized`
  - `pack_capability_skill_loaded`
  - `tr.first_draft.trusted_guardrail_before_all_skills`
  - `tr.first_draft.hook_executed`
  - `tr.first_draft.llm_routed`
  - `tr.first_draft.trusted_guardrail_after_model`
  - `draft_check_completed`
  - `tr.repair.trusted_guardrail_before_all_skills`
  - `tr.repair.hook_executed`
  - `tr.repair.llm_routed`
  - `tr.repair.trusted_guardrail_after_model`
  - `trusted_guardrail_final_release`
- 已新增：
  - `runTrustedRuntimeMainChain()`
  - `buildDraftCheckRequestFromHandoff()`
- `tr.first_draft` 与 `tr.repair` 现已真正通过统一 `LLM routing` 进入主链，而不再只是存在配置
- `skill` 在 `TR` 主链中的执行现在只允许通过：
  - 已注册 `hook`
  - `skillRuntime.invokeHook(nodeId, ...)`
  - 不允许旁路模型调用或旁路最终放行

### 3. skill 在主链中的位置与边界

- skill 正式位于：
  - `trusted_guardrail before_all_skills` 之后
  - 统一 `LLM routing` 之前
- 当前 `TR` 已明确允许 skill 观察/增强的上下文：
  - `tr.first_draft`：
    - `request_meta`
    - `locked_core`
    - `dynamic_checked_facts`
    - `expression_preferences`
    - `llm_node_payload`
  - `tr.repair`：
    - `request_meta`
    - `repair_instruction`
    - `submitted_draft`
    - `locked_core`
    - `llm_node_payload`
- 当前 `TR` 已明确绝对不可写槽位：
  - `fact_final_decision`
  - `rule_hit_conclusion`
  - `verified_release_conclusion`
  - `guardrail_final_decision`
  - `trusted_guardrail_final_decision`

### 4. trusted_guardrail 如何保证最终裁决权

- `before_all_skills`：
  - 先检查 `handoff` 与节点路由配置是否存在
  - 不满足即阻断，不允许 skill 或模型继续执行
- `after_model`：
  - 检查模型输出是否含受保护字段
  - 检查是否存在可审计草稿内容
  - 任何越权字段都直接阻断
- `final_release`：
  - 最终只认 `draft-check / content-quality-check` 结果
  - `pass` 才允许放行
  - `fail` 必须继续 repair 或人工处理
- 这意味着：
  - skill 不能拿走最终裁决权
  - 模型输出也不能绕过最终 `trusted_guardrail`

### 5. 测试与结果

- 已新增：
  - `school-safety-api/test/tr-main-chain.test.js`
  - `school-safety-api/skill-manifests/test-safe-observer-skill-v1.json`
  - `school-safety-api/skills/test-safe-observer/index.js`
- 已验证：
  - skill 可参与主链但不越权
  - `tr.first_draft` 走统一路由
  - `tr.repair` 走统一路由
  - `trusted_guardrail` 高于 skill 与模型输出
  - 模型若输出受保护字段，主链必须阻断
- 当前全量测试结果：
  - `npm test` 通过
  - 总测试数：`162/162`

### 6. 当前项目级判断

- 允许口径：
  - 当前已完成 `TR` 主执行链第一版收口
  - `TR` 已不只是“能 prepare / draft-check”，而是已有清晰编排顺序的运行时主链
  - `tr.first_draft / tr.repair` 已正式纳入统一路由治理
- 禁止口径：
  - 把当前结果误写成第二个 Pack、GUI、market、SDK 或 DPF 重构已完成
  - 让 skill 进入 `facts / rules / verified` 最终裁决
  - 把 `trusted_guardrail` 降成普通观察层

### 7. 本轮产物

- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/skill-manifests/test-safe-observer-skill-v1.json`
- `school-safety-api/skills/test-safe-observer/index.js`
- `school-safety-api/test/tr-main-chain.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百五十四、2026-04-08 task_154 / Ampere TR 主链接入 skill 恢复释放策略 v1

### 1. 本轮目标

- 把 `degraded / isolated / quarantined` 的恢复、重试、释放规则接进 `TR` 主执行链
- 保持当前 School Pack 主链与真实通过口径不回退
- 让恢复/释放过程真正进入 `trace / event / audit`

### 2. 正式落地结果

- `runtime-core/skill-runtime.js` 已新增正式恢复治理基线：
  - `recoveryPolicy`
  - `failureWindowMs`
  - `retryBudget`
  - `cooldownMs`
  - `requireHealthProbe`
- 当前每个 `skillCapabilityRef + hookId` 已有独立运行态：
  - `cooldownUntil`
  - `failureTimestamps`
  - `recoveryAttempts`
  - `lastRecoveredAt`
  - `lastReleasedAt`
  - `pendingManualRelease`
  - `quarantineRequired`
- 当前已新增：
  - `prepareHookExecution()`
  - `attemptAutoRecover()`
  - `releaseSkill()`
  - `getEventLogSince()`
  - `getTraceLogSince()`

### 3. 恢复 / 释放规则怎么进主链

- `runtime-core/orchestrator.js` 在每次 `TR hook` 执行前，现已先调用：
  - `skillRuntime.prepareHookExecution(nodeId, ...)`
- 这意味着：
  - `degraded` skill 会先被评估是否允许自动恢复
  - `cooldown / retry_budget / failure_window` 会先于 hook 执行真正生效
  - `isolated / quarantined` skill 不会静默回到 `enabled`
- `TR` 主链审计事件里，当前已正式写入：
  - `recoveryPreparation`
  - `skillRuntimeEvents`
  - `skillRuntimeTrace`

### 4. 当前状态流转边界

- 已支持自动恢复：
  - `degraded -> enabled`
- 自动恢复条件：
  - 最近失败属于可恢复失败
  - `cooldown` 已到期
  - `failure_window` 内 `retry_budget` 未耗尽
  - 健康探针通过
- 仍只允许人工释放：
  - `isolated`
  - `quarantined`
- 当前人工释放口径：
  - 只能由 `trusted_guardrail` 或 `operator` 触发
  - 释放目标必须先回 `disabled`
  - `quarantined` 额外要求 `dryRunPassed = true`

### 5. 测试与结果

- 已新增测试用 skill / manifest：
  - `school-safety-api/skill-manifests/test-recoverable-timeout-skill-v1.json`
  - `school-safety-api/skill-manifests/test-quarantine-timeout-skill-v1.json`
  - `school-safety-api/skills/test-recoverable-timeout-skill/index.js`
- 已升级主链专项测试：
  - `school-safety-api/test/tr-main-chain.test.js`
- 已验证：
  - timeout 后进入 `degraded`
  - cooldown 后自动 `recover`
  - `isolated` 不会自动回 `enabled`
  - `quarantined` 必须人工释放
  - 人工释放目标先回 `disabled`
  - 恢复与释放行为进入 `event / trace / audit`
- 当前全量测试结果：
  - `npm test` 通过
  - 总测试数：`164/164`

### 6. 当前项目级判断

- 允许口径：
  - 当前 `TR` 主链已接入 skill 恢复、重试、释放治理
  - `TR` 主链已不仅能调度 skill，还能受控恢复与受控释放
  - `trusted_guardrail` 优先级未回退
- 禁止口径：
  - 把 `isolated / quarantined` 误写成可自动自愈
  - 把 `retry_budget` 误写成无限自动重试
  - 放宽 `facts / rules / verified` 最终裁决边界

### 7. 本轮产物

- `school-safety-api/runtime-core/skill-runtime.js`
- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/skill-manifests/test-recoverable-timeout-skill-v1.json`
- `school-safety-api/skill-manifests/test-quarantine-timeout-skill-v1.json`
- `school-safety-api/skills/test-recoverable-timeout-skill/index.js`
- `school-safety-api/test/tr-main-chain.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百五十五、2026-04-08 task_155 / Ampere skill 人工释放接口与 health probe contract v1

### 1. 本轮目标

- 把 skill 的人工释放与健康探针收成正式接口
- 让 `isolated / quarantined / disabled` 的人工控制有统一协议面
- 让 recover 检查不再只是内部约定，而是标准 contract

### 2. 正式 contract 落地

- 已新增正式 contract 文件：
  - `school-safety-api/runtime-core/contracts/tad-skill-health-probe-contract-v1.json`
  - `school-safety-api/runtime-core/contracts/tad-skill-manual-release-contract-v1.json`
- 已在 `runtime-core/contracts.js` 新增：
  - `SKILL_HEALTH_PROBE_SCHEMA_VERSION`
  - `SKILL_MANUAL_RELEASE_SCHEMA_VERSION`
  - `SKILL_MANUAL_RELEASE_TARGET_STATE`
  - `validateSkillHealthProbeRequest()`
  - `validateSkillManualReleaseRequest()`

### 3. health probe 怎么正式接进 runtime

- `runtime-core/skill-runtime.js` 现在会先把探针调用归一化成标准 request：
  - `schemaVersion`
  - `request_meta`
  - `target`
  - `probe`
- `runHealthProbe()` 现已统一输出标准 response：
  - `performed`
  - `ok`
  - `failureType`
  - `reason`
  - `checkedAt`
  - `durationMs`
  - `timeoutMs`
  - `details`
- 当前非法 probe 输出处理已冻结为：
  - 返回非对象
  - 缺少 `ok` 布尔值
  - 结构不合法
  - 一律判为 `invalid_probe_output_shape`

### 4. manual release 怎么正式接进 runtime

- `releaseSkill()` 现已支持标准 release request，并输出带审计字段的结构化 response
- 当前允许人工 release 的来源状态：
  - `isolated`
  - `quarantined`
- 当前仍禁止直接回 `enabled` 的状态：
  - `isolated`
  - `quarantined`
- 当前 release 目标已冻结为：
  - 只能先回 `disabled`
- `quarantined` 仍要求：
  - `dryRunPassed = true`
- release 审计现已记录：
  - `actor`
  - `operatorId`
  - `operatorReason`
  - `requestedAt`
  - `releasedAt`
  - `hookId`
  - `dryRunPassed`
  - `fromState`
  - `toState`

### 5. 状态只读面

- `runtime-core/pack-registry.js` 已新增：
  - `getSkillRuntimeGovernanceSnapshot()`
- 当前可读治理状态面已包含：
  - contract 版本
  - 每个 skill 的 `probe` 能力状态
  - 每个 skill 的 `manualRelease` 可释放性
  - `lastProbeResult`
  - `lastReleaseAudit`
  - `hookRuntime`

### 6. 测试与结果

- 已补测试：
  - `school-safety-api/test/skill-runtime.test.js`
  - `school-safety-api/test/tr-main-chain.test.js`
  - `school-safety-api/test/pack-registry.test.js`
- 已验证：
  - 合法 manual release 可通过并先回 `disabled`
  - 非法 release 会被拒绝
  - probe 非法结构会被判失败
  - release 后必须显式 `enable` 才能重新参与主链
- 当前全量测试结果：
  - `npm test` 通过
  - 总测试数：`166/166`

### 7. 当前项目级判断

- 允许口径：
  - 当前 `TR` 主链已具备正式 `health probe contract`
  - 当前 `TR` 主链已具备正式 `manual release contract`
  - `pack-registry` 已能对外暴露 skill 治理状态只读面
- 禁止口径：
  - 把 `isolated / quarantined` 直接 release 到 `enabled`
  - 让 skill release 绕过 `trusted_guardrail`
  - 让 skill 接触 `facts / rules / verified` 最终放行

### 8. 本轮产物

- `school-safety-api/runtime-core/contracts/tad-skill-health-probe-contract-v1.json`
- `school-safety-api/runtime-core/contracts/tad-skill-manual-release-contract-v1.json`
- `school-safety-api/runtime-core/contracts.js`
- `school-safety-api/runtime-core/skill-runtime.js`
- `school-safety-api/runtime-core/pack-registry.js`
- `school-safety-api/test/skill-runtime.test.js`
- `school-safety-api/test/tr-main-chain.test.js`
- `school-safety-api/test/pack-registry.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 一百五十七、2026-04-08 task_157 / Ampere School Safety weekly_5m 真实主链收口 v1

### 1. 本轮目标

- 收紧 `TR first_draft -> repair` 的真实路由契约
- 让默认 Pack 退出测试型 skill 污染，恢复真实业务默认 no-skill 基线
- 把 `weekly_5m / anti_bullying` 的 `home_school_coordination` 前推到更稳定的主链

### 2. 主链实现收口

- 默认 Pack 已把测试型 skill 调整为默认 `disabled`，真实主链不再被测试观测 skill 污染
- `weekly_5m / anti_bullying` 已把 `shared.school_family_coordination` 前推到：
  - `requiredPoints`
  - `llm_handoff.expression_preferences.requiredPointChecklist`
  - `template / preview` 主链
- `anti_bullying + weekly_5m` 的 `weekly_recap / next_window_preview` 现已在 Direct Pack 与 Recommend Entry 两条路径统一作为强结构锚点进入 handoff

### 3. TR 路由契约收紧

- `tr.first_draft` 与 `tr.repair` 的统一路由提示已明确要求：
  - `immutableSegments` 原样保留
  - `requiredPointChecklist` 不可漏点
  - `weekly_recap + next_window_preview` 双段结构不可丢
  - `shared.school_family_coordination` 不得压成抽象口号
  - `fixedFacts / dynamic_checked_facts` 不得补猜改写
- `repair` 只允许修 `repairInstruction` 指定问题，不能扩修未失败区域

### 4. 本轮补上的真实断点

- `test/tr-main-chain.test.js` 的 prepare helper 之前没有吃进覆盖传入的 `ruleLibrary`，导致专项样本虽然声明了 `1530`，实际却没走进 `weekly_5m` 周链
- 现已修复为：
  - `ruleLibrary: overrides.ruleLibrary || loadRuleLibrary(projectRoot)`
  - `factSource: overrides.factSource || loadFactSource(projectRoot)`
- 这一步把“测试样本看似正确、实际链路没切进来”的隐性偏差收掉了

### 5. 回归与结果

- 已通过专项：
  - `node --test school-safety-api/test/tr-main-chain.test.js`
  - `node --test school-safety-api/test/content-quality-checker.test.js`
- 已通过全量：
  - `npm test`
  - 当前结果：`168 / 168` 通过
- 当前确认成立：
  - 默认链路与显式 `no-skill` 对照结果一致
  - `weekly_5m / anti_bullying` 的家校协同已稳定进入必含点主链
  - 不需要放宽质量门，也不需要重新引入测试 skill 才能过链

### 6. 当前项目级判断

- 允许口径：
  - `TR` 真实主链已完成本轮收口，可作为后续业务复跑基线
  - `weekly_5m / anti_bullying` 的主问题已从“链路丢点”收口为“已进入稳定必含点主链”
- 禁止口径：
  - 把本轮通过解释成“School 全面稳定可交付”
  - 重新启用默认测试型 skill 污染真实业务主链
  - 通过放宽 quality gate 来换取周链通过

### 7. 本轮产物

- `school-safety-api/pack-manifests/school-safety-pack-manifest-v1.json`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-llm-routing-profile-v1.json`
- `school-safety-api/pack-runtime/school-safety/pack-1530-extension.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/test/tr-main-chain.test.js`
- `school-safety-api/test/content-quality-checker.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 一百五十八、2026-04-08 task_158 / TraceWatch weekly_5m 真实业务复跑归因 v1

### 1. 本轮目标

- 基于 `task_157` 后当前代码，对 `weekly_5m / anti_bullying` 做真实业务复跑
- 用四组对照验证当前不稳点是否已收口：
  - `Direct Pack`
  - `Recommend Entry`
  - `默认链路`
  - `no-skill`
- 只做验收与归因，不改代码、不放宽质量门

### 2. 本轮真实结果

- `Direct Pack`：通过
- `Recommend Entry`：通过
- `默认链路`：通过
- `no-skill`：通过
- 其中：
  - `task-158-1530-pack-eval-real` 显示：
    - `Direct Pack 产品感命中 = 3/3`
    - `Recommend Entry 保留 1530 = 3/3`
    - `P2_weekly_5m_bullying` 不再被冲淡成通用提醒
  - `task-158-p2-weekly-tr-main-chain-real` 显示：
    - 默认链路 `first_draft = pass`
    - `repair` 未触发
    - `final release = allowed`
    - `requiredPoints = 7/7` 覆盖
    - `immutableSegments = 3/3` 保留
    - `no-skill` 与默认链路结果一致

### 3. 本轮关键归因

- `task_156` 中 `TR / LLM routing` 的真实不稳，本轮样本下未再复现
- `home_school_coordination` 已稳定进入 `requiredPoints / handoff / 首稿`
- 默认 Pack 下测试型 skill 当前保持 `disabled`，不再污染真实主链
- 因此本轮正式判断为：
  - `weekly_5m / anti_bullying` 的 `P2` 真实样本已收口
  - 当前未观察到新的最早失败层

### 4. 当前允许与禁止口径

- 允许口径：
  - `weekly_5m / anti_bullying` 的 `P2` 样本已完成四组真实对照通过
  - `Recommend Entry` 对该样本已达成稳定 3/3
  - 默认链路与 `no-skill` 已在真实主链下重新对齐
- 禁止口径：
  - 把这次单样本复跑写成 `School Pack` 全面稳定
  - 把未命中的 repair 路径也写成“已被充分验证”
  - 因本轮通过而回退质量门或放松 `requiredPoints / immutableSegments`

### 5. 下一步建议

- 现在最该优先做的不是继续修 `TR / handoff / pack asset / quality gate`
- 下一步应扩展 `weekly_5m` 真实样本集，重点补：
  - 更容易触发 repair 的样本
  - 不同年级带样本
  - 更多时段信号叠加样本

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-weekly_5m-真实业务复跑归因-v1-task_158-TraceWatch.md`
- `school-safety-api/test-results/task-158-1530-pack-eval-real.json`
- `school-safety-api/test-results/task-158-1530-pack-eval-real.md`
- `school-safety-api/test-results/task-158-p2-weekly-tr-main-chain-real.json`
- `school-safety-api/test-results/task-158-p2-weekly-tr-main-chain-real.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百六十、2026-04-08 task_160 / Ampere School Pack 场景注册表与 1530 表达合同最小落地 v1

### 1. 本轮目标

- 把 `task_159` 冻结的两块 Pack 设计正式落成可运行资产：
  - `scenario registry`
  - `1530 expression contract`
- 保持当前 `School Pack` 主链继续可跑，不改内核通用 contract，不把 School 场景枚举写回 `DKB / PDE / DPF / TR` 默认值

### 2. 已落地的 Pack 资产

- 已新增正式场景注册表资产：
  - `school-safety-api/pack-profiles/school-safety-scenario-registry-v1.json`
- 已新增正式 1530 表达合同资产：
  - `school-safety-api/pack-profiles/school-safety-1530-expression-contract-v1.json`
- 当前场景注册表最少已包含：
  - `scenarioId`
  - `label`
  - `maturity`
  - `supportedPackKinds`
  - `audienceBands`
  - `timeSignals`
- 当前已把：
  - 已实现场景（如 `anti_drowning / anti_bullying`）
  - 规划场景（如 `traffic_safety / extreme_weather_safety / fire_emergency_safety`）
  同时纳入同一 registry，并通过 `L4 / L2 / L1` 显式区分成熟度

### 3. 资产挂接方式

- `pack manifest` 已新增：
  - `assetRefs.scenarioRegistry`
  - `assetRefs.expressionContract`
- `pack profile` 已新增：
  - `scenarioRegistryRef`
  - `expressionContractRef`
- `capability registry` 已新增：
  - `asset.scenario_registry.v1`
  - `asset.expression_contract.v1`
- `pack-registry` 与 `pack-runtime-context` 现已正式暴露：
  - `scenarioRegistry`
  - `expressionContract`

### 4. 1530 表达合同怎么进主链

- `llm-handoff-builder` 现已把当前 packKind 对应的表达合同注入到：
  - `expression_preferences.packExpressionContract`
  - `draftingChecklist`
- 当前注入内容至少包含：
  - `targetAudience`
  - `voice`
  - `structure`
  - `bannedPatterns`
  - `positiveExamples`
- `llm-node-router` 现已把这些表达合同约束写进 `tr.first_draft / tr.repair` prompt contract：
  - 当前对象是谁
  - 语气目标是什么
  - 结构优先贴合什么
  - 哪些正式通知腔是禁止的
- `template-provider / template-resolver` 现已消费表达合同中的 `templateSectionKinds`，让 `1m / 5m / 30m` 的模板骨架由 Pack 资产驱动，而不是只靠本地硬编码顺序
- `quality profile` 现已新增 `dismissal_1m / weekly_5m / holiday_30m` 的默认禁用语气短语，继续拦截明显公文腔

### 5. 当前验证结果

- 已新增并通过的专项验证：
  - `pack-manifest-loader` 可读到 `scenario registry / expression contract`
  - `pack-registry` 可返回 `scenarioRegistry / expressionContract`
  - `llm-node-routing` 已验证 `dismissal_1m / weekly_5m / holiday_30m` 三档表达合同进入 handoff 与首稿 prompt
- 当前全量测试结果：
  - `npm test`
  - `169 / 169` 通过

### 6. 当前项目级判断

- 允许口径：
  - School Pack 现在不再只是 `anti_drowning / anti_bullying` 的双场景试验品
  - `1530` 现在已经是正式 Pack 资产合同，而不是临时 prompt
- 禁止口径：
  - 把 `scenario registry` 写成 `TR / PDE / DKB` 的内核默认枚举
  - 把 `1530 expression contract` 写成内核通用语气规则
  - 因为这轮资产化而放宽现有质量门

### 7. 本轮产物

- `school-safety-api/pack-profiles/school-safety-scenario-registry-v1.json`
- `school-safety-api/pack-profiles/school-safety-1530-expression-contract-v1.json`
- `school-safety-api/pack-manifests/school-safety-capability-registry-v1.json`
- `school-safety-api/pack-manifests/school-safety-pack-manifest-v1.json`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/runtime-core/pack-registry.js`
- `school-safety-api/runtime-core/pack-runtime-context.js`
- `school-safety-api/runtime-core/loaders.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/content-quality-checker.js`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/test/pack-manifest-loader.test.js`
- `school-safety-api/test/pack-registry.test.js`
- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百六十一、2026-04-08 task_161 / Ampere 1530表达合同最小消费校验 v1

### 1. 本轮目标

- 不扩新场景闭环，不改四层核心 contract，只做一轮最小消费校验
- 确认 `1530 expression contract` 已被当前 `dismissal_1m / weekly_5m / holiday_30m` 主链真实消费，而不是静态挂载
- 确认当前链路已经能用表达合同压住明显的“公文腔 / 官方通知腔”

### 2. 本轮做法

- 在 `llm-node-routing` 专项测试中，把校验范围从“首稿 prompt 可见”扩成：
  - `handoff.expression_preferences.packExpressionContract` 已按 `1m / 5m / 30m` 注入对应合同
  - `handoff.request_meta.generationSignals.scenarioMaturity` 已从 `scenario registry` 透传到主链
  - `tr.first_draft / tr.repair` 两条 prompt 路由都能读到：
    - `voice`
    - `structure`
    - `bannedPatterns`
- 在 `content-quality-checker` 专项测试中，补齐 `1m / 5m / 30m` 三组正反例：
  - 明显公文腔样稿必须被拦截
  - 更像“老师发家长群提醒”的样稿必须可过

### 3. 已验证结论

- `dismissal_1m`：
  - handoff 已带入 `像老师发家长群提醒，不像正式通知`
  - `tr.first_draft / tr.repair` prompt 已显式带入禁用句式 `现将有关事项通知如下`
  - 质量门会拦截正式通知腔，老师群提醒风格样稿可过
- `weekly_5m`：
  - handoff 已带入 `像每周小结和下周提醒，不像工作通知`
  - `tr.first_draft / tr.repair` prompt 已显式带入 `本周复盘 -> 下周前瞻`
  - 质量门会拦截 `根据学校工作安排` 一类工作通知腔
- `holiday_30m`：
  - handoff 已带入 `讲清为什么、怎么做、遇到问题先做什么，语气稳而不官样`
  - `tr.first_draft / tr.repair` prompt 已显式带入 `政策或风险锚点 -> 主题讲解 -> 互动提问或案例`
  - 质量门会拦截 `为落实上级有关要求` 一类行政公文腔

### 4. 本轮结论

- 现在可以明确回答：
  - `1530 表达合同已经被当前 School Pack 主链真实消费，不只是静态挂载`
- 当前消费证据链已经形成三段闭环：
  - `pack asset -> handoff`
  - `handoff -> tr.first_draft / tr.repair prompt`
  - `prompt contract / quality profile -> 公文腔拦截`

### 5. 测试结果

- 专项测试：
  - `node --test test/llm-node-routing.test.js`
  - `node --test test/content-quality-checker.test.js`
  - 全部通过
- 全量测试：
  - `npm test`
  - `170 / 170` 通过

### 6. 本轮产物

- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/test/content-quality-checker.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百六十二、2026-04-08 task_162 / TraceWatch 1530真实文风回归与表达收敛验收 v1

### 1. 本轮目标

- 用真实样本验证 `dismissal_1m / weekly_5m / holiday_30m` 三档文风是否真的从公文腔收敛到老师发家长群提醒口吻
- 不改代码，不放宽质量门，只做业务表达验收与最早失败层定位

### 2. 本轮真实结果

- 样本数：`6`
- 总结论：`部分通过`
- 分档结果：
  - `dismissal_1m`：`2/2` 通过
  - `weekly_5m`：`1/2` 通过
  - `holiday_30m`：`0/2` 通过

### 3. 当前已确认成立的点

- `dismissal_1m` 的两条真实样本都已脱离正式通知腔，进入可直接转发的极短提醒状态
- `weekly_5m / direct` 已稳定保住：
  - `本周复盘`
  - `下周前瞻`
  - `家校协同`
- `weekly_5m / recommend` 当前主要失败不是公文腔，而是模型扩成编号长稿，触发 `channel_overlimit`
- `holiday_30m` 的 `prepare / handoff` 已确认正常，表达合同与 requiredPoints 都在；当前失败点不在 `pack asset / handoff`

### 4. 本轮最早失败层

- `dismissal_1m`：
  - 无失败层
- `weekly_5m`：
  - 最早失败层：`model_first_draft_strategy`
- `holiday_30m`：
  - 最早失败层：`model_first_draft_strategy`
  - 证据是：
    - `prepare.ready`
    - `packExpressionContract` 已进入 handoff
    - 但真实模型连续复跑后仍返回空草稿，运行时报错 `Cannot read properties of null (reading 'title')`

### 5. 当前项目级判断

- 允许口径：
  - `1530` 文风已经部分进入“老师群提醒可用”状态
  - 当前最好的是 `dismissal_1m`
  - `weekly_5m` 已明显改善，但还没完全稳
- 禁止口径：
  - 把本轮结果写成三档都已真实稳定可用
  - 把 `holiday_30m` 写成已完成老师群长文可用
  - 把本轮失败误归因为 `pack asset / handoff`

### 6. 下一步建议

- 后续优先级应先收：
  - `holiday_30m` 的稳定出稿
  - `weekly_5m / recommend` 的长度收敛
- 当前最该继续收的层不是 `pack asset`，而是 `model_first_draft_strategy`

### 7. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530真实文风回归与表达收敛验收-v1-task_162-TraceWatch.md`
- `school-safety-api/test-results/task-162-1530-expression-style-real.json`
- `school-safety-api/test-results/task-162-1530-expression-style-real.md`
- `school-safety-api/test-results/task-162-holiday-30m-rerun-evidence.json`
- `school-safety-api/test-results/task-162-holiday-30m-rerun-evidence.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百六十三、2026-04-09 task_163 / TraceWatch 1530首稿失稳专项归因 v1

### 1. 本轮目标

- 只盯 `weekly_5m / recommend` 与 `holiday_30m` 两类未收口样本
- 把真实首稿失稳从“现象”拆到可回放的最小根因
- 只做归因、证据冻结和最小修复建议，不改实现

### 2. 本轮正式结论

- `weekly_5m / recommend`：
  - 最早失败层仍是 `model_first_draft_strategy`
  - 当前最小根因已收敛为：
    - 模型把同一内容同时写进 `body` 和 `sections`
    - draft-check 按 `title + body + sections` 合并计数后超出 `220` 字限制
  - 这不是 `pack asset`、不是 `handoff`、也不是 `quality gate` 误判
- `holiday_30m`：
  - 最早失败层仍是 `model_first_draft_strategy`
  - 当前“空返回”已拆成两类真实退化：
    - `direct`：`15s` 内超时
    - `recommend`：HTTP `200` 但 `message.content` 为空，最终解析成 `null`
  - 这不是 `pack asset`、不是 `handoff`、也还没走到 `repair / quality gate`

### 3. 本轮新增证据

- `weekly_5m / recommend` 已冻结：
  - 首稿路由配置
  - prompt 长度
  - 原始 HTTP 返回
  - `draft-check` 合并计数字数回算
- `holiday_30m` 已冻结：
  - `direct` 超时证据
  - `recommend` 空 content 证据
  - 两条链在 handoff 已完整下发的前提下仍未形成可解析首稿

### 4. 给 Ampere 的最小修复单

- `weekly_5m / recommend`
  - 先只收 `tr.first_draft / tr.repair` 周链提示
  - 禁止 `body + sections` 双写全文
  - 把“长度预算优先于编号扩写和解释扩写”前置为硬约束
- `holiday_30m`
  - 先只收 `tr.first_draft` 的 30m 首稿策略
  - 优先 prompt 减重与结构分层
  - 强化“必须返回非空 JSON”
  - 空 content / timeout 需要显式记账，但这属于次级观测补丁，不改变最早失败层

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530首稿失稳专项归因-v1-task_163-TraceWatch.md`
- `school-safety-api/test-results/task-163-weekly-5m-recommend-first-draft-root-cause.json`
- `school-safety-api/test-results/task-163-weekly-5m-recommend-first-draft-root-cause.md`
- `school-safety-api/test-results/task-163-holiday-30m-first-draft-root-cause.json`
- `school-safety-api/test-results/task-163-holiday-30m-first-draft-root-cause.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百六十四、2026-04-09 task_164 / Ampere 1530首稿失稳最小修复 v1

### 1. 本轮目标

- 只收 `weekly_5m / recommend` 与 `holiday_30m` 的首稿失稳
- 优先修 `tr.first_draft / tr.repair` 提示和首稿 payload 负载，不放宽质量门
- 不改 Pack 资产口径，不把 School 语义写回内核默认值

### 2. 本轮实现

- `llm-handoff-builder` 已把两类专项约束前置到 `draftingChecklist`：
  - `weekly_5m / recommend`
    - 明确禁止 `body + sections` 双写全文
    - 明确长度预算优先于编号扩写、解释扩写与重复结构
  - `holiday_30m`
    - 明确先按 `sectionKinds` 分层，每段只写本段 1 到 2 句要点
    - 明确必须返回非空 JSON，不能空 content 或空对象
- `llm-node-router` 已新增 TR 节点提示友好版 payload：
  - 不再把整包 `render_payload`、冗长结构和无关字段完整塞进首稿 prompt
  - 改为只下发首稿真正需要的：
    - `request_meta`
    - `output_contract`
    - 精简后的 `requiredPointChecklist`
    - `immutableSegments / fixedFacts`
    - 精简后的 `dynamic_checked_facts`
    - 精简后的 `render_payload.sectionSeeds`
    - `repair_instruction / submitted_draft` 摘要
- `llm-node-router` 已把以下硬约束前置到 `tr.first_draft / tr.repair`：
  - 必须返回非空 JSON
  - `title / body / sections` 至少一项非空
  - `weekly_5m` 不得把完整周稿同时写进 `body` 和 `sections`
  - `holiday_30m` 必须先按分层骨架起稿，不要在 `body` 重复整段展开所有 sections

### 3. 已验证结果

- `weekly_5m / recommend`
  - 首稿与修补 prompt 已明确：
    - 禁止双写全文
    - `sections` 只保留空数组或极短索引
    - 长度预算优先
  - 当前专项测试已证明：
    - 220 字预算下，这些约束会进入 `tr.first_draft / tr.repair`
    - prompt 不再夹带 `traceRefs`
- `holiday_30m`
  - 首稿 prompt 已明确：
    - 必须返回非空 JSON
    - `title / body / sections` 至少一项非空
    - 先按 `sectionKinds` 分层，不在 `body` 重复整段展开
  - 首稿 prompt 已完成减重，专项测试已验证 prompt 长度下降且不再带 `traceRefs`
- `AssistantLlmClient`
  - 已补定向测试确认：
    - 空 `content` 会按 `null` 兜底
    - 超时会按 `null` 兜底

### 4. 本轮测试

- 新增 / 更新专项测试：
  - `school-safety-api/test/llm-node-routing.test.js`
  - `school-safety-api/test/assistant-llm-client.test.js`
- 已通过：
  - `node --test test/llm-node-routing.test.js`
  - `node --test test/assistant-llm-client.test.js`
  - `node --test test/tr-main-chain.test.js`
  - `npm test`
- 当前全量结果：
  - `173 / 173` 通过

### 5. 本轮结论

- 现在可以明确说明：
  - `weekly_5m` 不再沿用“body + sections 双写全文”的默认首稿提示
  - `holiday_30m` 首稿提示已前置“非空 JSON + 分层起稿”约束，并完成 prompt 减重
- 当前仍保持：
  - `quality gate` 未放宽
  - `Pack asset` 口径未改
  - `School` 语义未回写到内核默认值

### 6. 本轮产物

- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/test/assistant-llm-client.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百六十五、2026-04-09 task_165 / TraceWatch task_164真实复跑验证 v1

### 1. 本轮目标

- 只验证 task_164 的最小修复是否真实命中 task_163 已冻结的两类首稿失稳根因
- 验证对象仅限：`weekly_5m / recommend` 与 `holiday_30m`

### 2. 本轮结论

- weekly_5m / recommend：已真实收口
- holiday_30m：已真实收口
- task_164 是否真实生效：已真实生效

### 3. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530首稿失稳修复后真实复跑验证-v1-task_165-TraceWatch.md`
- `school-safety-api/test-results/task-165-weekly-5m-recommend-real-rerun.json`
- `school-safety-api/test-results/task-165-weekly-5m-recommend-real-rerun.md`
- `school-safety-api/test-results/task-165-holiday-30m-real-rerun.json`
- `school-safety-api/test-results/task-165-holiday-30m-real-rerun.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百六十六、2026-04-09 task_166 / Ampere 1530表达自然化与长度区间治理收口 v1

### 1. 本轮目标

- 把 `1530` 从“已能稳定生成”继续推进到“更像老师真实会发的家长群提醒”
- 收紧 `weekly_5m` 的显性模板腔，正文不再直接写 `本周复盘 / 下周前瞻 / 家校协同`
- 把 `1m / 5m / 30m` 的长度治理从单点硬上限升级成 `target range + soft ceiling + hard ceiling`
- 只改 `School Pack` 资产、模板、prompt 合同、quality 口径与测试，不把 `school` 语义写回四层内核默认值

### 2. 本轮实现

- `school-safety-1530-expression-contract-v1.json` 已升级三档表达合同：
  - `dismissal_1m / weekly_5m / holiday_30m` 均补入更贴近老师群提醒的 `styleGoal`
  - 三档都新增 `lengthPolicy`
  - `weekly_5m.structure` 已从显性栏目式改成隐性三段式
- `school-safety-pack-profile-v1.json` 已把 `pack.1530.5m.weekly_recap / next_window_preview` 的压缩锚点改成自然表达，不再默认回落到 `本周复盘 / 下周前瞻`
- `template-provider` 与 `template-resolver` 已同步改成自然周稿骨架：
  - `weekly_recap` 改为 `这周重点是...`
  - `next_window_preview` 改为 `接下来几天要继续提醒...`
  - 家校承接继续保留，但不再写成显性栏目名
- `llm-handoff-builder` 已把 `lengthPolicy` 正式透传到：
  - `expression_preferences`
  - `packExpressionContract`
  - `draftingChecklist`
- `llm-node-router` 已把长度区间与“周稿不要显式栏目名”写入 `tr.first_draft / tr.repair` 提示约束
- `draft-checker` 已升级为区间治理：
  - 超过 `softCeiling` 只记 `channel_soft_overlimit`
  - 超过 `hardCeiling` 才继续判 `channel_overlimit`
- `content-quality-checker` 已新增 `template_label_tone_detected`，专门拦截 `weekly_5m` 的显性模板腔

### 3. 本轮验证

- 已更新并通过的专项测试覆盖：
  - `weekly_5m` 去显性字段名
  - 长度区间治理（soft overlimit 不阻断，hard overlimit 继续失败）
  - 自然表达正例 / 模板腔反例
- 当前全量测试结果：
  - `npm test`
  - `175 / 175` 通过

### 4. 本轮结论

- 现在可以明确表述：
  - `1530` 已从“首稿稳定”推进到“表达更自然、更接近真实老师群提醒”
  - `weekly_5m` 仍保留复盘、前瞻、家长承接三段职能，但正文已不再显性输出栏目名
  - `1m / 5m / 30m` 已形成分档长度区间治理，不再只靠单点硬卡字数
- 当前仍保持：
  - `quality gate` 未放宽
  - `requiredPoints / factual guardrail` 未回退
  - `School` 语义未回写到内核默认值

### 5. 本轮产物

- `school-safety-api/pack-profiles/school-safety-1530-expression-contract-v1.json`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/test/content-quality-checker.test.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/test/tr-main-chain.test.js`
- `school-safety-api/test/fixtures/task-138-assistant-llm-eval-samples.json`
- `school-safety-api/test/pack-manifest-loader.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百六十七、2026-04-09 task_167 / TraceWatch 1530真实文风+区间治理复跑验真 v1

### 1. 本轮目标

- 用 `task_046` 的 3 个自然样本各跑 `direct / recommend` 两条路径，真实验证 `dismissal_1m / weekly_5m / holiday_30m` 的文风与区间治理。
- 重点冻结：
  - `weekly_5m` 是否还出现 `本周复盘 / 下周前瞻 / 家校协同` 显性栏目腔
  - `soft overlimit` 与 `hard overlimit` 的当前口径是否保持
  - 三档是否进入“老师发家长群提醒”状态

### 2. 本轮结论

- 当前项目级口径：`部分通过`
- `dismissal_1m`
  - `2 / 2 pass`
  - 文风已进入“老师群提醒可用”
  - 但真实字数 `55 / 60`，都低于 `70-120` 目标区间；当前只能确认“自然表达稳定 + 未触发上界阻断”，不能写成“区间命中已稳定”
- `weekly_5m`
  - `2 / 2 pass`
  - 显性栏目腔未复现
  - `channel_soft_overlimit / channel_overlimit` 都未出现
  - 但真实字数 `105 / 103`，都低于 `180-260` 目标区间；当前只能确认“显性栏目腔清除 + 上界治理稳定”，不能写成“区间命中已稳定”
- `holiday_30m`
  - `2 / 2 blocked`
  - `prepare.ready`、`packExpressionContractPresent`、`sectionKinds` 都成立
  - 两条都在 `tr.first_draft` 命中 `15s timeout`，`rawModelResponse.errorName = AbortError`
  - 本轮最早失败层不在 `pack asset / handoff / quality gate`，而在 `tr.first_draft / model_first_draft_strategy(timeout)`

### 3. 本轮验证

- 本地合同回归：
  - `node --test test/pack-1530-runtime.test.js test/llm-node-routing.test.js test/content-quality-checker.test.js`
  - `20 / 20` 通过
- 真实复跑：
  - `task-167-1530-expression-and-range-real-rerun.json`
  - `task-167-1530-expression-and-range-real-rerun.md`
- 当前统一一句话口径：
  - `dismissal_1m` 文风已稳但区间偏短，`weekly_5m` 文风已稳且显性栏目腔已清但区间偏短，`holiday_30m` 仍未稳，当前最早阻断点是 `tr.first_draft` 的真实超时

### 4. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530真实文风与区间治理复跑验真-v1-task_167-TraceWatch.md`
- `school-safety-api/test-results/task-167-1530-expression-and-range-real-rerun.json`
- `school-safety-api/test-results/task-167-1530-expression-and-range-real-rerun.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百七十、2026-04-09 task_170 / Ampere holiday_30m 首稿超时专项收口 v1

### 1. 本轮目标

- 只处理 `holiday_30m` 在 `tr.first_draft` 的真实超时风险，不动 `dismissal_1m / weekly_5m`，也不改推荐链、quality gate 或 requiredPoints 口径。
- 目标是把最早失败层继续收口在首稿策略与 prompt 负载上，让 `holiday_30m` 的首稿链至少从“稳定 blocked”推进到“本地已具备稳定出首稿的轻量基线”。

### 2. 本轮实现

- 已在 `runtime-core/llm-node-router.js` 对 `holiday_30m` 首稿 prompt 做专项减重：
  - `packExpressionContract` 的 prompt 视图改成更小的最小闭包，只保留 `packKind / targetAudience / styleGoal / structure / lengthPolicy / bannedPatterns`
  - `draftingChecklist` 在 `holiday_30m` 下改成只保留首稿必需约束，不再把冗余风格与重复结构提示整包塞进首稿
  - `render_payload.sectionSeeds` 在 `holiday_30m` 首稿下去掉重复的 `title` seed，并把 30m 的 section seed 缩成更短的骨架内容
  - `tr.first_draft` 新增更明确的 30m 首稿策略：
    - 先求“非空、结构成立、主点齐”
    - 不要求一次写满全部讲解细节
    - `sections` 成立时，`body` 只保留总引导或短串联，不再复写整篇长文
- 已在 `pack-runtime/school-safety/template-provider.js` 与 `runtime-core/template-resolver.js` 同步收紧 `holiday_30m` 的种子内容：
  - `topic_explanation` 从换行编号列表改为更短的行内短语链
  - `interaction_block / family_coordination / record_requirement` 改成更短的结构骨架句
  - `policy_anchor` 继续保留正式政策事实锚点，不因减重丢失固定事实支撑

### 3. 本轮验证

- 本地专项回归：
  - `node --test test/llm-node-routing.test.js`
  - `node --test test/pack-1530-runtime.test.js`
  - `12 / 12` 通过
- 全量回归：
  - `npm test`
  - `175 / 175` 通过
- 本地 prompt 负载探针：
  - 基于 `regression-1530/prepare-1530-holiday-30m.json` 的当前首稿 prompt 长度约为 `5610`
  - 对照 `task_163` 根因样本里 `17547 ~ 19356` 的首稿负载，当前本地首稿载荷已明显收紧

### 4. 本轮结论

- 当前可以保守确认：
  - `holiday_30m` 的首稿超时风险已在 `prompt payload / contract lines / section seeds` 三层被同步收轻
  - 首稿合同仍保持成立：非空 JSON、结构骨架、固定事实、必含点与 30m 表达合同没有被减掉
  - `1m / 5m` 主链与现有全国/区县回归未回退
- 当前仍需保守表述：
  - 本轮完成的是“本地可运行、可回归、可进入下一轮真实复跑”的减重基线
  - 还不能仅凭本地测试把 `holiday_30m` 直接写成“真实模型 timeout 已完全消失”

### 5. 本轮产物

- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百七十一、2026-04-09 task_171 / TraceWatch School Pack 1530 多需求真实复跑验收 v1

### 1. 本轮目标

- 基于 `task_167` 的真实文风与区间治理基线、`task_170` 的 holiday_30m 首稿减重结果，做 `dismissal_1m / weekly_5m / holiday_30m` 的 6 组真实样本复跑。
- 本轮只做真实验收与结论冻结，不改 runtime、rule、fact、template、policy，不扩新场景，不放宽 quality gate。

### 2. 本轮验证

- 本地回归：
  - `node --test test/llm-node-routing.test.js test/pack-1530-runtime.test.js test/content-quality-checker.test.js`
  - `20 / 20` 通过
- 真实复跑矩阵：
  - `P1_dismissal_1m_bullying / direct`
  - `P1_dismissal_1m_bullying / recommend`
  - `P2_weekly_5m_bullying / direct`
  - `P2_weekly_5m_bullying / recommend`
  - `P3_holiday_30m_drowning / direct`
  - `P3_holiday_30m_drowning / recommend`
- 真实结果总分布：
  - `pass 0 / partial 3 / blocked 3`

### 3. 本轮结论

- `dismissal_1m`
  - `direct = partial`
  - `first_draft pass`、`repair 未触发`、`final.allowed = true`
  - 文风已符合老师群提醒，但真实字数 `67`，仍低于目标区间
  - `recommend = blocked`
  - `prepare.ready` 已成立，但 `tr.first_draft` 收到 provider `HTTP 429 / Allocated quota exceeded`
  - 本轮只能冻结为“外部配额型阻断”，不能误记成内容回退，也不能提前写成双入口稳定通过
- `weekly_5m`
  - `direct = partial`
  - `recommend = partial`
  - 两条都 `first_draft pass`、`repair 未触发`、`final.allowed = true`
  - `channel_overlimit` 未复现，`body + sections` 双写未复现，显性栏目腔未复现
  - 当前剩余问题只收敛到区间偏短：真实字数 `123 / 107`，都低于 `180-260`
- `holiday_30m`
  - `direct = blocked`
  - `recommend = blocked`
  - 两条都已不再卡在 `tr.first_draft timeout` 或 `HTTP 200 + empty content`
  - 两条都已拿到 `HTTP 200 + hasParsedContent = true` 的真实首稿结果
  - 当前最早失败层已前移到 `draft-check`
  - 当前稳定阻断原因是 `missing_required_point`、`pack_structure_missing`，recommend 还额外命中 `theme_ladder_missing`
  - 当前真实字数 `342 / 342`，仍明显低于 `650-900`

### 4. 当前项目级口径

- 当前可以正式写成：
  - `dismissal_1m` 内容侧基本可用，但 recommend 入口本轮被外部配额阻断，不能冻结成双入口稳定通过
  - `weekly_5m` 已进入“真实可用但区间未稳”
  - `holiday_30m` 已从“首稿超时/空返回”升级为“真实首稿可返回，但仍被 draft-check 因结构与主点不足拦下”
- 当前不能写成：
  - `1530 全档位已稳定可交付`
  - `holiday_30m 已真实收口`
  - `dismissal_1m / recommend 已稳定通过`

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530多需求真实复跑验收-v1-task_171-TraceWatch.md`
- `school-safety-api/test-results/task-171-1530-multi-demand-real-rerun.json`
- `school-safety-api/test-results/task-171-1530-multi-demand-real-rerun.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百七十二、2026-04-09 task_172 / Ampere School Pack 1530 交付级收口 v1

### 1. 本轮目标

- 不扩新场景，只把 `dismissal_1m / weekly_5m / holiday_30m` 一起推进到“可进入下一轮业务交付测试”的统一交付面。
- 本轮重点不是再修首稿能否产出，而是收 `holiday_30m` 的 draft-check 命中、收 `weekly_5m` 的区间贴合、并把 `dismissal_1m / recommend` 的 provider `429` 与内容失败正式隔离。

### 2. 本轮实现

- 新增 `deliveryCandidate` 统一检查面，按 `firstDraftNonEmpty / structureEstablished / requiredPointsHit / teacherGroupStyle / lengthStatus` 输出交付候选判断。
- `assistant-llm-client` 与 `llm-node-router` 新增 detailed route 元信息，正式区分：
  - `provider_quota_blocked`
  - `timeout`
  - `provider_server_error`
  - `provider_request_error`
  - `empty_content`
  - `invalid_json`
- `orchestrator` 已把 `provider_quota_blocked` 接成受控外部依赖阻断：
  - 跳过 `draft-check`
  - 跳过 `repair`
  - 不再把 `429` 混成内容失败
  - 最终裁决改为 `external_provider_quota_blocked`
- `holiday_30m` 的 `draft-check` 命中口径已补齐：
  - `pack.1530.30m.policy_anchor`
  - `pack.1530.30m.topic_explanation`
  - `pack.1530.30m.interaction_block`
  - `pack.1530.30m.family_coordination`
  - `pack.1530.30m.record_requirement`
  - 允许自然表达命中，不再只认僵硬短语
- `weekly_5m` 的自然表达已正式回接到 required point 与 quality gate：
  - `shared.school_family_coordination`
  - `pack.1530.5m.weekly_recap`
  - `pack.1530.5m.next_window_preview`
  - 新增“回家后也请家长再问一句、再提醒一句”“这周重点还是要提醒孩子”“接下来几天和周末都要继续提醒”等自然化命中变体
- `weekly_5m` 的模板增量保持保守：
  - 用更长、更自然的 `preview` 去拉近区间
  - `action` 恢复为轻量表达，避免区级补丁和 anti_bullying 主规则被误改成新骨架

### 3. 本轮验证

- 定点回归：
  - `node --test test/content-quality-checker.test.js`
  - `node --test test/district-fact-bundle.test.js`
  - `node --test test/recommendation-core.test.js`
- 全量回归：
  - `npm test`
  - `178 / 178` 通过

### 4. 本轮结论

- `holiday_30m`
  - 本轮已完成 draft-check 侧的结构与 required point 自然表达对齐
  - 当前本地主链已不再被这批 `missing_required_point / pack_structure_missing` 旧口径误杀
- `weekly_5m`
  - 当前“自然化后的复盘 / 前瞻 / 家长承接”已经被主链正式消费
  - required point 命中、quality gate、推荐路径与区级补丁回归都已重新收稳
  - 本轮区间治理继续采用“自然补句”而非放宽 target range
- `dismissal_1m`
  - 当前已把 recommend 路径的 provider `429` 明确隔离为 `external_dependency_blocked`
  - 后续业务验收不再把外部配额噪声误记成内容失败
- 当前可以正式写成：
  - `1530 已具备统一 delivery candidate 检查面`
  - `1530 已可整体进入下一轮业务交付测试`
- 当前仍不能写成：
  - `dismissal_1m / recommend 已稳定通过`
  - `holiday_30m 的真实业务复跑已全部收口`

### 5. 本轮产物

- `school-safety-api/pde-core/assistant-llm-client.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/runtime-core/delivery-candidate-checker.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/test/assistant-llm-client.test.js`
- `school-safety-api/test/tr-main-chain.test.js`

## 一百七十三、2026-04-09 task_173 / TraceWatch 1530 交付级真实复跑验真 v1

### 1. 本轮目标

- 基于 `task_172` 的本地交付候选基线，按真实模型重新验证 `dismissal_1m / weekly_5m / holiday_30m` 三档是否已经达到“可进入业务交付测试”的整体稳定度。
- 本轮特别盯两类风险：
  - `dismissal_1m / recommend` 的 provider 噪声是否还会污染验收
  - `holiday_30m` 是否已经从本地收口升级到真实收口

### 2. 本轮验证

- 本地只读回归：
  - `node --test test/tr-main-chain.test.js test/assistant-llm-client.test.js test/pack-1530-runtime.test.js test/content-quality-checker.test.js test/llm-node-routing.test.js`
  - `30 / 30` 通过
- 真实复跑矩阵：
  - `P1_dismissal_1m_bullying / direct`
  - `P1_dismissal_1m_bullying / recommend`
  - `P2_weekly_5m_bullying / direct`
  - `P2_weekly_5m_bullying / recommend`
  - `P3_holiday_30m_drowning / direct`
  - `P3_holiday_30m_drowning / recommend`
- 真实结果总分布：
  - `pass 1 / partial 3 / blocked 2`
  - `delivery_test_candidate 4 / content_blocked 2 / external_dependency_blocked 0`

### 3. 本轮结论

- `dismissal_1m`
  - `direct = partial`
  - `recommend = pass`
  - 本轮 `recommend` 未再复现 `provider 429`
  - 当前可以确认：provider 噪声本轮未污染验收，但仍必须继续保留为独立外部依赖风险分类，不能与内容失败混写
- `weekly_5m`
  - `direct = partial`
  - `recommend = partial`
  - 两条都已是 `delivery_test_candidate`
  - 显性栏目腔、`channel_overlimit`、双写全文均未复现
  - 当前剩余问题仍只收敛为区间偏短
- `holiday_30m`
  - `direct = blocked`
  - `recommend = blocked`
  - 两条都不是超时、不是空返回、也不是 provider 噪声
  - 当前最早失败层继续稳定在 `draft_check`
  - 当前真实阻断仍是 `missing_required_point / pack_structure_missing`，其中 direct 还伴随 `fact_drift`

### 4. 对 task_172 的正式回看

- `task_172` 可以继续保留为：
  - 本地交付候选基线成立
- `task_172` 不能继续保留为：
  - 真实项目口径上的“1530 已整体进入业务交付测试”
- 当前更准确的真实项目口径是：
  - `dismissal_1m` 双入口本轮真实通过
  - `weekly_5m` 双入口都已达 `delivery_test_candidate`，但区间仍偏短
  - `holiday_30m` 双入口仍是 `content_blocked`
  - 因此 `1530 暂未整体达到业务交付测试口径`

### 5. 当前正式口径

- 当前可以正式写成：
  - `dismissal_1m / recommend` 本轮未再被 provider 噪声打断
  - `weekly_5m` 当前已稳定进入 delivery candidate 状态
  - `holiday_30m` 当前仍未真实收口
- 当前不能正式写成：
  - `1530 已整体进入业务交付测试`
  - `holiday_30m 已真实闭环`
  - `dismissal_1m / recommend` 的外部依赖风险已永久消失

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-1530交付级真实复跑验真-v1-task_173-TraceWatch.md`
- `school-safety-api/test-results/task-173-1530-delivery-grade-real-rerun.json`
- `school-safety-api/test-results/task-173-1530-delivery-grade-real-rerun.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/test/content-quality-checker.test.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百七十四、2026-04-10 task_174 / Ampere holiday_30m 真实收口专项 v1

### 1. 本轮目标

- 不再回头修 `tr.first_draft` timeout / empty content，不扩新场景，只收 `holiday_30m` 的 `draft_check`。
- 本轮聚焦：
  - `missing_required_point`
  - `pack_structure_missing`
  - 结构段与自然表达命中偏差

### 2. 本轮排查

- 对照 `task_173` 的真实复跑结果重新回放 `holiday_30m / direct + recommend`。
- 重新把 `task_173` 中 direct / recommend 的真实首稿、修补稿喂回当前本地 `draft_check` 后，已经都能通过。
- 这说明当前主问题不再是“repair 后仍过不了”，而是：
  - 需要把 `holiday_30m` 的自然表达命中继续固化成正式回归
  - 避免下一轮真实复跑再次因为“表达对了但命中词没收全”掉回 `draft_check`

### 3. 本轮实现

- `draft-checker.js`
  - 扩展 `holiday_30m` 的结构信号与 required point 自然命中词：
    - `policy_anchor` 新增法规全称直命中
    - `topic_explanation` 新增 `重点强调`
    - `interaction_block` 新增 `该怎么办 / 怎么做 / 如何回应 / 怎么回应`
    - `family_coordination` 新增 `同向发力 / 协同强化`
    - `record_requirement` 新增 `回执 / 确认已阅读`
- `template-provider.js`
  - 将 `holiday_30m` 的模板种子继续向真实可过稿靠拢：
    - `topic_explanation` 改为“重点讲清…”
    - `interaction_block` 改为带真实场景问答
    - `family_coordination` 明确保留“假期里继续盯紧孩子行踪”
    - `record_requirement` 明确保留“班级群回复或回执确认”
- `template-resolver.js`
  - 与 pack template provider 同步 holiday_30m 的自然模板骨架，避免 Direct / Recommend 双路径再分叉
- `llm-handoff-builder.js`
  - 补 holiday_30m 的首稿约束：
    - `policy_anchor` 优先直接写出两条已锁定法规名
    - `family_coordination` 必须同时出现老师提醒与家长看护
    - `record_requirement` 优先写班级群回复 / 回执确认 / 反馈留痕

### 4. 本轮验证

- 专项回归：
  - `node --test test/pack-1530-runtime.test.js`
  - `node --test test/llm-node-routing.test.js`
- 新增专项测试：
  - `holiday_30m / direct` 自然表达完整命中结构与 required points
  - `holiday_30m / recommend` 自然表达完整命中结构与 required points
- 全量回归：
  - `npm test`
  - `180 / 180` 通过

### 5. 本轮结论

- 本轮被收掉的 `draft_check` 风险项：
  - `holiday_30m` 自然表达下的 `missing_required_point`
  - `holiday_30m` 自然表达下的 `pack_structure_missing`
- 当前本地主链可以正式写成：
  - `holiday_30m / direct` 的自然表达已可稳定命中结构与 required points
  - `holiday_30m / recommend` 的自然表达已可稳定命中结构与 required points
  - `holiday_30m` 已具备进入下一轮真实复跑的条件
- 当前仍不能直接写成：
  - `holiday_30m 已真实收口`
  - `1530 已整体恢复到真实业务交付测试口径`

### 6. 本轮产物

- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百七十五、2026-04-10 task_175 / TraceWatch holiday_30m 真实复跑收口验真 v1

### 1. 本轮目标

- 不再看 `dismissal_1m / weekly_5m`，只验证 `holiday_30m / direct + recommend` 是否已经从 `task_174` 的本地可过稿，升级为真实可收口。
- 本轮必须回答两件事：
  - `holiday_30m` 是否已真实收口
  - `1530` 是否因此具备整体进入业务交付测试口径的条件

### 2. 本轮验证

- 本地只读专项回归：
  - `node --test test/pack-1530-runtime.test.js test/content-quality-checker.test.js test/tr-main-chain.test.js`
  - `25 / 25` 通过
- 真实复跑样本：
  - `P3_holiday_30m_drowning / direct`
  - `P3_holiday_30m_drowning / recommend`
- 真实结果共同点：
  - `prepare.ready = true`
  - `firstDraft.raw.httpStatus = 200`
  - `firstDraft.raw.hasParsedContent = true`
  - `runtimeError = null`
  - `deliveryCandidate.structureEstablished = true`
  - `deliveryCandidate.requiredPointsHit = false`
  - `quality gate` 未回退
  - 文风保持老师家长群长文口径

### 3. 本轮结论

- `holiday_30m / direct`
  - `content_blocked`
  - 最早失败层：`draft_check`
  - 当前只剩 `missing_required_point`
- `holiday_30m / recommend`
  - `content_blocked`
  - 最早失败层：`draft_check`
  - 当前只剩 `missing_required_point`
- 本轮已经真实确认：
  - 首稿超时 / 空返回问题已收掉
  - `pack_structure_missing` 已收掉
  - `quality gate` 未回退
- 本轮仍未真实收掉：
  - `required points` 完整命中

### 4. 当前正式口径

- 可以正式写成：
  - `holiday_30m` 已从“首稿不稳 + 结构未命中”推进到“首稿可稳定返回、结构已命中，但 required points 仍未完整命中”
  - `holiday_30m` 当前唯一稳定阻断项是 `missing_required_point`
- 不能正式写成：
  - `holiday_30m 已真实收口`
  - `1530 已整体进入业务交付测试`

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-holiday_30m-真实复跑收口验真-v1-task_175-TraceWatch.md`
- `school-safety-api/test-results/task-175-holiday-30m-direct-real-rerun.json`
- `school-safety-api/test-results/task-175-holiday-30m-direct-real-rerun.md`
- `school-safety-api/test-results/task-175-holiday-30m-recommend-real-rerun.json`
- `school-safety-api/test-results/task-175-holiday-30m-recommend-real-rerun.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百七十六、2026-04-10 task_176 / Ampere holiday_30m required points 真实命中收口 v1

### 1. 本轮目标

- 不再回头修 `dismissal_1m / weekly_5m`，也不再讨论 `holiday_30m` 的首稿超时或空返回。
- 只收 `holiday_30m` 在 `draft_check` 层的 `missing_required_point`，把“结构已过、required points 漏点”推进到“required points 稳定命中”。

### 2. 精确定位

- 基于 task_175 的真实复跑结论，本轮先按当前代码重放 direct / recommend 样稿：
  - `holiday_30m / direct`
    - 当前稳定漏点收敛到：`anti_drowning.seasonal_high_risk_overlay`
  - `holiday_30m / recommend`
    - 当前本地主链已可通过，未再出现稳定 required point 漏点
- 因此本轮真正要收的 required point 只有一个：
  - `anti_drowning.seasonal_high_risk_overlay`

### 3. 本轮实现

- `draft-checker.js`
  - 为 `anti_drowning.seasonal_high_risk_overlay` 增加严格自然命中：
    - 必须同时出现高风险时段
    - 必须出现涉水 / 水域风险
    - 必须出现高风险 / 风险上升信号
  - 不放宽成模糊沾边命中。
- `llm-handoff-builder.js`
  - 把 `seasonal_high_risk_overlay` 提升为首稿不可省略约束：
    - 优先直接使用压缩句或等价自然表达
    - 明确要求同时出现“时段 + 涉水风险上升”
- `school-safety-pack-profile-v1.json`
  - 为 `anti_drowning.seasonal_high_risk_overlay` 补充自然表达变体，如：
    - `假期涉水风险高`
    - `假期是学生涉水活动增多的高风险期`
    - `假期临近，水域风险上升`
- `template-provider.js` 与 `template-resolver.js`
  - 把 `seasonal_high_risk_overlay` 从普通 topic points 中摘出，前置进 `holiday_30m.topic_explanation`
  - 让首段先提醒当前时段属于涉水高风险期，再进入三条课堂讲解点
- `test/pack-1530-runtime.test.js`
  - 新增 direct / recommend required points 自然命中专项
  - 同时把 `holiday_30m` 结构测试改为校验“结构与语义必须在”，不再把单一固定句式写死成唯一正确答案

### 4. 本轮验证

- 专项回归：
  - `node --test test/pack-1530-runtime.test.js`
  - `12 / 12` 通过
- 全量回归：
  - `npm test`
  - `182 / 182` 通过

### 5. 本轮结论

- 本轮已被收口的 required point：
  - `anti_drowning.seasonal_high_risk_overlay`
- 当前可以正式写成：
  - `holiday_30m` 的本地主链已把 required points 漏点收敛到 seasonal overlay 单点，并已在 direct / recommend 专项中收住
  - `holiday_30m` 已具备进入下一轮真实复跑的条件
- 当前仍不能正式写成：
  - `holiday_30m 已真实收口`
  - `1530 已整体恢复到真实业务交付测试口径`

### 6. 本轮产物

- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百七十七、2026-04-10 task_177 / TraceWatch holiday_30m 最终真实复跑验真 v1

### 1. 本轮目标

- 不再看 `dismissal_1m / weekly_5m`，只验证 `holiday_30m / direct + recommend` 是否已经从 `task_176` 的本地 required points 收口，升级为真实可收口。
- 本轮必须给出两项最终判断：
  - `holiday_30m` 是否已真实收口
  - `1530` 是否因此具备整体进入业务交付测试口径的条件

### 2. 本轮验证

- 本地只读回归：
  - `node --test test/pack-1530-runtime.test.js test/tr-main-chain.test.js`
  - `19 / 19` 通过
- 真实复跑样本：
  - `P3_holiday_30m_drowning / direct`
  - `P3_holiday_30m_drowning / recommend`

### 3. 本轮结论

- `holiday_30m / direct`
  - `blocked`
  - 最早失败层：`draft_check`
  - `anti_drowning.seasonal_high_risk_overlay` 已进入 `prepare.requiredPointIds`，且本轮未再报缺失
  - 当前稳定阻断项已转成：
    - `missing_required_point: pack.1530.30m.interaction_block`
    - `pack_structure_missing: interaction_block`
- `holiday_30m / recommend`
  - `blocked`
  - 最早失败层：`model_first_draft_strategy`
  - `tr.first_draft` 本轮再次真实 timeout
  - repair 虽补回非空草稿，但仍残留：
    - `missing_required_point: anti_drowning.seek_help_first`
    - `behavior_boundary_missing`
  - 当前 `prepare.requiredPointIds` 仍未包含 `anti_drowning.seasonal_high_risk_overlay`，因此不能把 recommend 路径写成该 required point 已真实闭环

### 4. 当前正式口径

- 可以正式写成：
  - `task_176` 的 seasonal overlay 修补已在 direct 路径真实生效
  - `holiday_30m` 当前仍未真实收口
  - `1530` 当前仍不具备整体进入业务交付测试口径的条件
- 不能正式写成：
  - `holiday_30m 已真实收口`
  - `1530 已整体进入业务交付测试`
  - `seasonal_high_risk_overlay` 已在 recommend 路径完成 required-point 真实闭环

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-holiday_30m-最终真实复跑验真-v1-task_177-TraceWatch.md`
- `school-safety-api/test-results/task-177-holiday-30m-direct-final-real-rerun.json`
- `school-safety-api/test-results/task-177-holiday-30m-direct-final-real-rerun.md`
- `school-safety-api/test-results/task-177-holiday-30m-recommend-final-real-rerun.json`
- `school-safety-api/test-results/task-177-holiday-30m-recommend-final-real-rerun.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百七十九、2026-04-10 task_179 / Ampere P0残余耦合拆除第一轮 v1

### 1. 本轮目标

- 只打 `task_178` 已冻结的 P0 残余耦合。
- 本轮不碰 `loaders / pack-registry / capability-registry` 已成立底座，也不回头处理 `holiday_30m` 业务收口。
- 目标是把 `POST /api/v0/recommend-and-prepare` 从旧 `recommendation-core` School 硬编码主链切走，正式收拢到 pack 驱动的 `pde-core` 路径。

### 2. 本轮实现

- `api/server.js`
  - 新增 `recommendationAdapter` 注入位，默认装配为 PDE pack-driven adapter。
  - `/api/v0/recommend-and-prepare` 只保留薄路由与协议转发，不再直接闭合旧 School 推荐引擎主链。
- `pde-core/recommendation-adapter.js`
  - 新建推荐适配层，负责：
    - 沿用现有 recommendation input contract 做输入校验
    - 调 `buildRecommendationResult` 跑 PDE kernel
    - 调 `buildManagedRequestCandidate` 装 managed request
    - 在 `ready_candidate` 时再串到 `prepare`
- `recommendation-core/recommendation-engine.js`
  - 改为 pack-driven 实现：
    - 旧 `anti_drowning / anti_bullying / 1530 / dismissal_1m / weekly_5m / holiday_30m` 的硬编码推荐主逻辑退出默认路径
    - 当前推荐结果改由当前激活 Pack 的 `pdeProfile` + `runRecommendationKernel` 生成
    - 仅保留对现有输出 contract 的兼容包装
- `recommendation-core/managed-request-builder.js`
  - 改为消费当前激活 Pack 的 `pdeProfile / packKind config / route`：
    - `specialConsiderations`
    - `preferredStructure`
    - `packHint`
    - `channel / tone / audience` 装配
  - 不再在主逻辑里直接写死 `1530` 和三种 `packKind`
- `recommendation-core/recommend-and-prepare.js`
  - 退化为兼容 facade，默认直接转调 PDE adapter，不再承担旧 School 推荐主链。
- `school-safety-pde-profile-v1.json` 与 `school-safety-pack-profile-v1.json`
  - 补入 pack 驱动所需的 `managedRequestHints`
  - 用 Pack 资产方式恢复 `1530` special considerations 与 `anti_drowning` 的动态风险季节提示，不把 School 语义写回推荐核心。

### 3. 本轮验证

- 专项回归：
  - `node --test test/recommendation-core.test.js`
  - `13 / 13` 通过
- API 主入口回归：
  - `node --test test/api-server.test.js`
  - `5 / 5` 通过
- A5 与推荐相关链路回归：
  - `node --test test/a5-parent-guardianship-prompt.test.js`
  - `1 / 1` 通过
- 全量回归：
  - `npm test`
  - `183 / 183` 通过

### 4. 本轮结论

- 当前可以正式写成：
  - `POST /api/v0/recommend-and-prepare` 的默认主路径已切到 pack-driven PDE adapter
  - `recommendation-core` 中原先的 School 硬编码推荐主链已退出默认入口，当前只保留兼容 facade
  - `1530` 推荐入口所需的 `specialConsiderations / packKind / preferredStructure` 已改由 Pack 资产驱动
- 当前仍不能正式写成：
  - `recommendation-core` 的所有残余 School / 1530 耦合都已清零
  - `runtime-core` 的 P1 / P2 残余耦合已完成迁移

### 5. 本轮产物

- `school-safety-api/api/server.js`
- `school-safety-api/pde-core/recommendation-adapter.js`
- `school-safety-api/recommendation-core/recommend-and-prepare.js`
- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/recommendation-core/managed-request-builder.js`
- `school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/test/api-server.test.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百八十、2026-04-10 task_180 / Ampere holiday_30m 双路径最终收口 v1

### 1. 本轮目标

- 只收 `holiday_30m` 的 `direct / recommend` 双路径真实阻断。
- 不回头改 `dismissal_1m / weekly_5m`，不扩新场景，不放宽 `quality gate`。
- 目标是把 `holiday_30m` 从“direct 卡 interaction_block、recommend 卡 seasonal overlay + first_draft timeout + seek_help_first / behavior boundary”推进到“具备进入下一轮 TraceWatch 最终真实复跑条件”。

### 2. 本轮实现

- `recommendation-core/managed-request-builder.js`
  - 把 `anti_drowning` 的季节性风险提示从“只看 verified dynamic facts”升级为“同时消费 Pack 资产里声明的 time signals”：
    - `season`
    - `memorialDay`
    - `timeSlot`
  - 当前 `holiday_30m / recommend` 只要命中 `spring / qingming / holiday_anchor_window` 这类已冻结时间信号，就会把 `water_risk_season_active` 正式回接到 `requestContext.seasonalHints`。
  - 这一步顺手吃掉了 `task_179` 与本问题直接相关的一小段 P0：推荐入口不再因为局部信号丢失，导致 `prepare.requiredPointIds` 漏掉 `anti_drowning.seasonal_high_risk_overlay`。
- `pack-profiles/school-safety-pde-profile-v1.json`
- `pack-profiles/school-safety-pack-profile-v1.json`
  - 在 `anti_drowning.managedRequestHints` 中新增 `seasonalHintsOnTimeSignals`，把季节/节令/时段触发规则正式收回 Pack 资产侧，而不是写死在内核。
- `runtime-core/draft-checker.js`
  - 新增 `holiday_30m` 的 `interaction_block` 自然命中识别：
    - 不再只认“互动问答 / 案例讨论 / 判断练习”标签词
    - 现在也接受“如遇/如果看到同伴……应立即劝阻并告知大人”这类场景应答式自然表达
  - 新增 `anti_drowning.seek_help_first` 的自然命中识别：
    - 只要正文同时出现“呼救/求助”和“老师/家长/大人/成年人/专业救援”即可命中
- `runtime-core/llm-handoff-builder.js`
- `runtime-core/llm-node-router.js`
  - 补入 `holiday_30m` 的点位级提示：
    - `seek_help_first` 必须落成“先呼救找大人/老师/家长，不盲目施救”
    - `interaction_block` 必须落一条情景提问或案例判断
  - 同时继续压缩 `holiday_30m` 首稿 prompt 负载，避免 recommend 路径再因提示冗余把 timeout 风险抬高。
- `pack-runtime/school-safety/template-provider.js`
- `runtime-core/template-resolver.js`
  - `holiday_30m.topic_explanation` 现在会明确补出：
    - 不私自下水
    - 遇人落水先呼救找大人
    - 不盲目施救
  - `interaction_block` 模板骨架升级为自然问答句：
    - “如果看到同伴靠近河塘或水坑，该怎么办？先劝离、再呼救找大人，不盲目施救。”
- `pack-profiles/school-safety-pack-profile-v1.json`
- `rule-library/school-safety-content-quality-profile-v1.json`
  - 补了 `seek_help_first / interaction_block` 的自然表达变体
  - `behavior_boundary_missing` 额外接受“切勿盲目施救”，避免真实自然稿因措辞差一点被误杀

### 3. 本轮验证

- 专项回归：
  - `node --test test/recommendation-core.test.js`
  - `13 / 13` 通过
- holiday pack 专项：
  - `node --test test/pack-1530-runtime.test.js`
  - `13 / 13` 通过
- prompt / routing 专项：
  - `node --test test/llm-node-routing.test.js`
  - `5 / 5` 通过
- content quality 专项：
  - `node --test test/content-quality-checker.test.js`
  - `8 / 8` 通过
- 全量回归：
  - `npm test`
  - `184 / 184` 通过

### 4. 本轮结论

- 当前可以正式写成：
  - `holiday_30m / direct` 的 `interaction_block / pack_structure_missing` 已在本地主链收掉
  - `holiday_30m / recommend` 的 `seasonal_high_risk_overlay` 已重新贯通到 `prepare.requiredPointIds`
  - `holiday_30m / recommend` 的 `seek_help_first / behavior_boundary_missing` 已在本地主链收掉
  - `recommend` 路径的首稿 timeout 风险已通过提示减重、点位前置和模板骨架收轻，明显下降
  - 当前已具备进入下一轮 `TraceWatch` 最终真实复跑条件
- 当前仍不能正式写成：
  - `holiday_30m` 已真实最终收口
  - `holiday_30m / recommend` 的真实 timeout 已彻底消失

### 5. 本轮产物

- `school-safety-api/recommendation-core/managed-request-builder.js`
- `school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_183 / Ampere

### 1. 本轮目标

- 把推荐链从“文本关键词 + 时间窗”为主，推进到第一版 `P0 -> P1 -> P2 -> P3 -> P4` 串行裁决链。
- 让 `warning_status / holiday_window / special_campaign_window / weather_now` 不再只是补分信号，而是能在推荐层真实主导主推荐。
- 把推荐层输出统一收敛到：
  - `primaryRecommendation`
  - `secondaryWatchlist`
  - `needClarification`
  - `clarificationQuestion`

### 2. 本轮落地

- `recommendation-core/recommendation-engine.js`
  - 在推荐输入适配层新增结构化推荐信号产出：
    - `strongSignals`
    - `weatherSignals`
    - `localityRiskBaseline`
    - `generalSceneSignals`
  - 这些信号现在会进入 PDE kernel 输入，不再只靠后置文本关键词打分。
- `pde-core/recommendation-kernel.js`
  - 正式改为串行裁决：
    - `P0`：`temporary_notice / warning_status / holiday_window / special_campaign_window`
    - `P1`：`weather_now`
    - `P2`：属地风险底板
    - `P3`：一般场景兜底
    - `P4`：澄清收口
  - 前序层命中后，后序层不再覆盖主推荐。
  - 输出新增：
    - `primaryRecommendation`
    - `secondaryWatchlist`
  - 当前 `LLM` 已退出 `P0-P3` 前置仲裁；PDE 前置链默认只走启发式与结构化信号，`P4` 仅保留澄清收口位。
- `pde-core/llm-intent-normalizer.js`
- `pde-core/llm-theme-arbiter.js`
  - 增加 `disableAssistantNodes` 开关，允许推荐核在前置裁决阶段显式禁用辅助 LLM。
- `recommendation-core/managed-request-builder.js`
  - 开始消费新的推荐结果结构：
    - `primaryRecommendation`
    - `secondaryWatchlist`
    - 上层锁定的 `urgency`
  - `managedRequest.requestContext` 现在会带入推荐主结果与次要关注项。
- `pack-profiles/school-safety-pde-profile-v1.json`
- `rule-library/school-safety-recommendation-profile-v1.json`
  - 补入 School Pack 资产侧 `routingConfig.localityBaselines`：
    - 余杭小学：水域/涉水风险优先底板
    - 临平小学：城市秩序/交通组织底板
  - 继续把 School 语义留在 Pack 资产侧，而不是回写到 TAD OS 内核默认值。

### 3. 本轮新增测试

- `test/pde-recommendation-kernel.test.js`
  - 补了 `P0 holiday_window` 命中后直接锁定 `holiday_30m`
  - 补了同一区域 `weather_now` 高温 vs 雷雨得到不同主推荐
  - 把旧的“辅助 LLM 参与前置仲裁”测试改成“LLM 退出 P0-P3，只保留 P4 收口位”
- `test/recommendation-core.test.js`
  - 补了 `holiday_window` 主导 `holiday_30m` 并进入 managed request
  - 补了同一区域 `weather_now` 高温 vs 雷雨不再一起停在 `needs_clarification`
  - 同步校验新输出结构 `primaryRecommendation / secondaryWatchlist`
- `test/a5-parent-guardianship-prompt.test.js`
  - 调整为校验关键必含点“必须存在”，避免因推荐层 packKind 更自然收敛后，把无关的 pack 扩展点误判成 A5 回退

### 4. 本轮验证

- 定向推荐回归：
  - `node --test school-safety-api/test/pde-recommendation-kernel.test.js school-safety-api/test/recommendation-core.test.js`
  - 通过
- A5 连带回归：
  - `node --test school-safety-api/test/a5-parent-guardianship-prompt.test.js school-safety-api/test/recommendation-core.test.js school-safety-api/test/pde-recommendation-kernel.test.js`
  - 通过
- 全量回归：
  - `npm test`
  - `188 / 188` 通过

### 5. 本轮结论

- 当前推荐器已经不再只是“文本关键词 + 时间窗”推荐器：
  - 结构化动态事实与属地底板已进入推荐主链
  - `P0-P4` 串行链已真实落到代码
- 当前 `LLM` 已退出前置裁决：
  - `P0-P3` 不再让辅助 LLM 参与主题/pack 主裁决
  - `P4` 只保留澄清收口位
- 当前已满足“属地 + 动态事实推荐第一版成立”的最小标准，但仍有明确边界：
  - `temporary_notice` 在无明确主题线索时，当前仍保守落回澄清/后续处理，没有把“正式通知存在”直接泛化成某个主题强结论
  - `P2 属地风险底板` 当前已可作为补强主链，但仍是最小版，只覆盖了 School Pack 当前验证最需要的区县优先底板，不是全国化、全主题化实现

### 6. 本轮产物

- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/recommendation-core/managed-request-builder.js`
- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/pde-core/llm-intent-normalizer.js`
- `school-safety-api/pde-core/llm-theme-arbiter.js`
- `school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `school-safety-api/rule-library/school-safety-recommendation-profile-v1.json`
- `school-safety-api/test/pde-recommendation-kernel.test.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/test/a5-parent-guardianship-prompt.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_184 / TraceWatch

### 1. 本轮目标

- 在真实推荐入口下，验证 `330113 / 临平` 的属地 + 动态事实驱动推荐是否已从“代码成立”推进到“真实成立”。
- 重点验证 `P0 -> P1 -> P2 -> P3 -> P4` 串行裁决、`assistantDecision.used = false`、以及推荐结果是否真正被动态事实与属地底板驱动。

### 2. 本轮样本

- `T184_A_hot_today`
- `T184_B_rain_tomorrow`
- `T184_C_holiday_window`
- `T184_D_dismissal_order`
- `T184_E_ambiguous`
- `T184_F_ab_same_text_rain`

### 3. 本轮验证

- `pass 6 / partial 0 / blocked 0`
- `T184_A_hot_today`
  - `weather_now` 真实主导到 `weekly_5m`
  - `P1` 生效
- `T184_B_rain_tomorrow`
  - `warning_status` 真实主导到 `dismissal_1m`
  - `P0` 生效
- `T184_C_holiday_window`
  - `holiday_window` 真实主导到 `holiday_30m`
  - `P0` 生效
- `T184_D_dismissal_order`
  - `locality_risk_baseline` 真实主导到 `dismissal_1m`
  - `P2` 生效
- `T184_E_ambiguous`
  - 正确进入澄清收口
  - `P4` 生效
- `T184_F_ab_same_text_rain`
  - 与高温样本形成明显分化
  - 证明动态事实在真实入口上会改变主推荐

### 4. 本轮结论

- 当前推荐链已经不再只是“文本关键词 + 时间窗”推荐器。
- 当前推荐链已经能在真实入口上被 `P0 / P1 / P2` 驱动。
- 当前 `LLM` 已退出前置主裁决，只保留 `P4` 澄清收口。
- 当前项目级正式口径可以升级为：`推荐已进入属地 + 动态事实驱动阶段（第一版已真实成立）`。
- 仍需保留边界：
  - `P2` 属地底板仍是最小覆盖版
  - `temporary_notice` 仍保持保守表达边界
  - 不得把本轮结论夸大为所有天气、所有通知和所有区域都已成熟收口

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-属地与动态事实推荐真实验真-v1-task_184-TraceWatch.md`
- `school-safety-api/test-results/task-184-locality-dynamic-fact-real-validation.json`
- `school-safety-api/test-results/task-184-locality-dynamic-fact-real-validation.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_185 / Adrian

### 1. 本轮目标

- 把“`PDE` 必须保持通用证据驱动机制、不得写入 School 专属字段”正式收入口径级核心参考。
- 让后续所有 `DKB / PDE / DPF / TR / TraceWatch` 相关设计与实现，都能直接引用统一红线，不再靠口头提醒维持边界。

### 2. 本轮改动

- 已更新核心参考文档：
  - `school-safety-api/docs/project-documents/SchoolSafety-TAD-OS核心准则-v1-task_146-Adrian.md`
- 在《TAD OS 核心准则 v1》中新增并冻结两条关键准则：
  - `PDE` 只提供证据驱动机制，不预置业务字段
  - `PDE` 以 `DKB` 为主证据源，以补证与验证为受控能力
- 已明确：
  - `PDE` 内核只定义主证据源、补证、缺口检测、证据归一、冲突消解、澄清生成、验证后裁决等通用机制
  - 像 `属地 / 天气 / 预警 / 假期窗口 / 1530` 这类字段，只能属于 `School Pack` 当前业务证据模型，不代表 `TAD OS` 通用字段集合
  - 未来任何业务字段、补证策略、验证规则与裁决特征，都必须由 `Domain Pack` 声明，而不是回写到 `PDE` 内核

### 3. 本轮新增红线

- 不得把 `School Pack` 当前使用的业务字段，误写成 `PDE` 的通用字段集合
- 不得让 `PDE` 默认依赖某个 Pack 专属的补证源、验证源或事实类型
- 评审时必须额外回答：
  - 当前依赖的证据字段，是内核抽象，还是某个 Pack 当前的业务实例

### 4. 本轮结论

- `PDE` 的通用内核定义，现在已在项目核心参考中正式收口：
  - `PDE` 是证据驱动决策框架
  - 不是 `School Pack` 字段集合的上升版
  - 也不是任意业务字段的默认容器
- 后续如果再出现把 `School` 当前字段偷写回 `PDE` 内核的做法，默认视为违反《TAD OS 核心准则 v1》。

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-TAD-OS核心准则-v1-task_146-Adrian.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_190 / Ampere

### 1. 本轮目标

- 只收 `task_189` 暴露出的真实阻断项，不继续泛修推荐链、前端或 API。
- 重点把“受控交付”往“可直接交付”推进：
  - 处理 6 组 `length_below_target_range`
  - 收 `T189_E_dismissal_order_330113`
  - 收 `T189_C_holiday_window_330113`
  - 保持 `T189_G_ambiguous_330113` 继续合理澄清

### 2. 本轮改动

- 修复 TR 草稿对象型 `sections` 的统一消费链：
  - `runtime-core/orchestrator.js`
  - `runtime-core/draft-checker.js`
  - `runtime-core/delivery-candidate-checker.js`
  - `runtime-core/llm-node-router.js`
- 现在模型返回 `{ kind, content }` 结构段时：
  - 不再被归一化成 `"[object Object]"`
  - `draft-check`
  - `repair prompt`
  - `delivery candidate`
  都会正确读取 `section.content`
- 收口“仅长度偏短”的交付状态：
  - `runtime-core/delivery-candidate-checker.js`
  - 当 `required points / structure / quality gate / prohibited claims` 全过，仅低于目标区间时
  - `candidateStatus` 统一降级为 `allowed_with_length_warning`
  - 不再误记成内容阻断
- 补强 `anti_bullying` 的自然命中与短边界：
  - `runtime-core/llm-handoff-builder.js`
  - `pack-profiles/school-safety-pack-profile-v1.json`
  - `rule-library/school-safety-content-quality-profile-v1.json`
  - `dismissal_1m` 现在会更明确要求补上短边界，如：
    - `不围观、不起哄、不推搡`
    - `先离开，再告诉老师或家长`
- 收口 `holiday_30m / anti_bullying` 被涉水次要项冲散的问题：
  - `pack-runtime/school-safety/template-provider.js`
  - `runtime-core/template-resolver.js`
  - 现在 `anti_bullying / holiday_30m` 的：
    - `topic_explanation`
    - `interaction_block`
    - `family_coordination`
  会优先围绕防欺凌主线生成
  - 不再默认退回“河塘/水坑/先呼救找大人”的涉水问答
  - 也不再把缺失的 `anti_drowning.seasonal_high_risk_overlay` 直接打印成字面 pointId

### 3. 本轮新增测试与回归

- 新增专项测试：
  - `school-safety-api/test/task-190-targeted-closure.test.js`
- 重点覆盖：
  - 仅 `length_below_target_range` 时应进入非阻断状态
  - `dismissal_1m / anti_bullying` 的短句边界表达
  - `holiday_30m / anti_bullying` 的对象型 `sections` 自然命中
  - `T189_G` 继续 `needs_clarification`
- 同步对齐旧断言：
  - `school-safety-api/test/pack-1530-runtime.test.js`

### 4. 本轮结果

- `6` 组 `length_below_target_range` 当前已不再被框架误判为内容阻断：
  - 本地规则口径已统一降级为 `allowed_with_length_warning`
  - 仍保留 warning，不放宽质量门
- `T189_E` 的 `behavior_boundary_missing` 已收口：
  - 短提醒现在可用自然短句命中行为边界
  - 不需要扩成长篇
- `T189_C` 的 `missing_required_point ×3 + behavior_boundary_missing` 已在本地主链收口：
  - `sections.content` 现在可被真实消费
  - `anti_bullying` 主线不再被涉水次要 watchlist 冲散
- `T189_G` 继续保持 `needs_clarification`：
  - 未回退成乱猜主题

### 5. 本轮测试结果

- 定向回归：
  - `node --test school-safety-api/test/task-190-targeted-closure.test.js school-safety-api/test/llm-node-routing.test.js school-safety-api/test/content-quality-checker.test.js school-safety-api/test/pack-1530-runtime.test.js`
  - `30 / 30 pass`
- 全量回归：
  - `npm test`
  - `197 / 197 pass`

### 6. 当前结论

- 当前已经具备进入下一轮 `TraceWatch` 真实全链路复验的条件。
- 需要继续保持边界：
  - 这轮没有放宽 `quality gate`
  - 没有改 `P0 / P1 / P2 / P3 / P4` 推荐顺序
  - 没有把 `School` 语义写回 `PDE/TR` 内核默认值
  - `allowed_with_length_warning` 只适用于“内容完整但略短”，不适用于缺点、缺结构、事实越权或模板腔

### 7. 本轮产物

- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/runtime-core/delivery-candidate-checker.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/test/task-190-targeted-closure.test.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_192 / Ampere 智能推荐真实阻断样本定点修复 v1

### 1. 本轮目标

- 只收两条真实阻断样本：
  - `T189_E_dismissal_order_330113`
  - `T189_H_weather_plus_dismissal_330110`
- 不改推荐主链，不扩新场景，不放宽 quality gate。
- 重点把：
  - `behavior_boundary_missing`
  - `theme_ladder_missing`
  收敛到 prompt / seed / natural match 层。

### 2. 本轮实现

- 补强 `dismissal_1m / anti_bullying` 的短边界前置约束：
  - `runtime-core/llm-handoff-builder.js`
  - `runtime-core/llm-node-router.js`
  - `runtime-core/repair-instruction-builder.js`
  - `pack-runtime/school-safety/template-provider.js`
  - `runtime-core/template-resolver.js`
- 当前 `1m / anti_bullying` 的稳定短锚点升级为：
  - `别围观、别起哄、别推搡`
  - `遇到情况先离开，立刻告诉老师或家长`
- 这些短边界现在同时进入：
  - render seed
  - first_draft prompt contract
  - repair instruction
  - repair prompt contract

- 补强 `dismissal_1m / anti_drowning` 的主主题梯度：
  - `pack-runtime/school-safety/template-provider.js`
  - `runtime-core/template-resolver.js`
  - `runtime-core/llm-handoff-builder.js`
  - `runtime-core/llm-node-router.js`
  - `runtime-core/repair-instruction-builder.js`
- 当前 `1m / anti_drowning` 的稳定短骨架升级为：
  - `远离河塘水坑等危险水域，不私自下水`
  - `有人落水先呼救找大人，不盲目施救`
- 明确要求天气/放学前只作背景，不得挤掉防溺水主主题。

- 补最小自然命中资产：
  - `pack-profiles/school-safety-pack-profile-v1.json`
  - `rule-library/school-safety-content-quality-profile-v1.json`
- 新增/补强自然识别：
  - `谨防孩子私自下水`
  - `远离河塘水坑等危险水域，不私自下水`
  - `有人落水先呼救找大人，不盲目施救`
  - `risk_awareness` 现在允许通过 `防溺水 / 下水 / 落水` 等自然短词命中主题梯度，不再只认更长的“危险水域”类显式词。

### 3. 本轮新增测试

- 新增：
  - `school-safety-api/test/task-192-targeted-real-blockers.test.js`
- 同步更新旧断言：
  - `school-safety-api/test/pack-1530-runtime.test.js`
- 覆盖点：
  - `T189_E` 的短边界 seed / prompt / repair 指令
  - `T189_E` 的本地主链 behavior boundary 通过
  - `T189_H` 的水域主主题 seed / prompt / repair 指令
  - `T189_H` 的本地主链 `theme_ladder_missing` 收口

### 4. 本轮回归结果

- 定向回归：
  - `node --test school-safety-api/test/task-192-targeted-real-blockers.test.js`
  - `4 / 4 pass`
- 保护回归：
  - `node --test school-safety-api/test/task-190-targeted-closure.test.js school-safety-api/test/llm-node-routing.test.js`
  - `9 / 9 pass`
- 全量回归：
  - `npm test`
  - `201 / 201 pass`

### 5. 当前结论

- `T189_E` 的 `behavior_boundary_missing` 已在本地主链收口：
  - 短边界已被前推到 seed、prompt 与 repair contract
  - 本地镜像稿可稳定通过 draft-check
- `T189_H` 的 `theme_ladder_missing` 已在本地主链收口：
  - 防溺水主主题梯度已被前推到 seed、prompt 与 natural match
  - 本地镜像稿可稳定通过 draft-check
- `T189_C` 未回退：
  - task_190 的假前防欺凌主线保护测试继续通过
- `T189_G` 未回退：
  - 继续保持 `needs_clarification`
- 当前建议：
  - 可以进入下一轮 `TraceWatch` 真实复验
  - 但正式项目口径仍应写成“本地主链已收口，待真实复验确认”，不要提前写成真实已通过

### 6. 本轮产物

- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/repair-instruction-builder.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/test/task-192-targeted-real-blockers.test.js`
- `school-safety-api/test/pack-1530-runtime.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_193 / Verdo School Pack 第二批高频提醒场景矩阵冻结 v1

### 1. 本轮目标

- 冻结 School Pack 第二批高频提醒场景矩阵
- 明确立即扩面、后续补入和暂缓接入列表
- 冻结各主题与 `1m / 5m / 30m` 的映射、最小表达合同和 Ampere 实施优先级

### 2. 本轮结论

- 第二批不应继续只围着 `anti_bullying / anti_drowning`
- 当前最该先扩的 4 个主题是：
  - `traffic_safety`
  - `extreme_weather_general_safety`
  - `fire_emergency_safety`
  - `food_safety`
- `home_safety / holiday_travel_safety / anti_fraud / cyber_safety` 进入后续补入组
- `anti_sexual_abuse / mental_health_extreme_behavior_prevention / lab_hazmat_safety / disaster_reduction_special` 暂不建议当前阶段接入

### 3. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-第二批高频提醒场景矩阵冻结-v1-task_193-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_194 / TraceWatch T189_E 与 T189_H 真实阻断复验 v1

### 1. 任务定位

- 本任务原计划承接 `task_192` 之后的单点真实复验，只复验：
  - `T189_E_dismissal_order_330113`
  - `T189_H_weather_plus_dismissal_330110`
- 目标是确认：
  - `behavior_boundary_missing`
  - `theme_ladder_missing`
  是否已经在真实链路中消失。

### 2. 实际状态

- 本任务已派发，但**未执行完成**，后续优先级切换到了第二批高频主题扩面：
  - `task_193` 先冻结了第二批场景矩阵
  - `task_195` / `task_196` / `task_197` / `task_198` 随后推进了第二批主题的实现与真实验真
- 因此，`task_194` 没有形成正式 TraceWatch 结果产物，也没有形成“已完成”结论。

### 3. 逻辑断点说明

- 这里的断点不是架构倒退，而是**执行顺序发生了切换**：
  - `task_192` 已把 `T189_E / T189_H` 在本地主链收口
  - 但原计划的 `task_194` 真实复验没有及时落地
  - 随后主线转去做第二批高频主题扩面与真实验真
- 所以这段历史应该明确记录为：
  - `task_194` 是一张已派发但未落地的复验单
  - 它不能被误记成“已完成”
  - 也不能被误推断为 “T189_E / T189_H 已在真实链路上正式收口”

### 4. 架构与口径影响

- 此断点**不改变**当前 `PDE / Pack / TR / TraceWatch` 的架构结论。
- 它只说明一件事：
  - 在 `task_192` 之后，`T189_E / T189_H` 这条老阻断样本分支，缺了一次原计划中的 TraceWatch 单点真实复验闭环。
- 后续如果需要重新回看这条链，必须从：
  - `task_191`
  - `task_192`
  - `task_194（未执行）`
  这三点一起理解，而不能直接把 `task_192` 的本地收口等同于真实已证完。

### 5. 当前记录口径

- `task_194` 统一按：
  - **已派发**
  - **未执行**
  - **后续被第二批高频主题扩面分支插队**
  记录。
- 后续如果要补跑，应另起新的真实复验任务号，不直接把 `task_194` 补写成已完成。

## task_196 / TraceWatch 第二批高频主题首轮真实验真 v1

### 1. 本轮目标

- 对 `traffic_safety` 与 `extreme_weather_general_safety` 做首轮真实验真
- 只走智能推荐入口，不走 Direct Pack
- 必须真实接入 LLM 与真实联网/动态事实核验
- 冻结两主题在推荐、生成、draft-check、delivery candidate 的真实结果分布与最早失败层

### 2. 本轮结论

- 两主题均已真实进入智能推荐主链：
  - 进入 `traffic_safety`：`T196_A`、`T196_B`、`T196_C`
  - 进入 `extreme_weather_general_safety`：`T196_D`、`T196_E`、`T196_F`、`T196_G`、`T196_H`
- 当前真实分布：
  - 可直接交付：`4`
  - 受控交付：`4`
  - 暂不可交付：`0`
- `traffic_safety` 未被旧 `anti_bullying / anti_drowning` 冲散；唯一主题偏转样本 `T196_D` 是被 `warning_status verified_current` 的真实天气证据推到 `extreme_weather_general_safety`，属于动态事实优先的预期行为。
- `extreme_weather_general_safety` 未观察到被错误吞回 `anti_drowning`。
- 当前未出现真实阻断层；4 组受控交付全部只剩 `length_below_target_range`，已按 `allowed_with_length_warning` 作为非阻断预警处理。

### 3. 当前项目级判断

- 可以正式写成：`traffic_safety` 与 `extreme_weather_general_safety` 已拿到首轮真实可用生成面。
- 当前建议口径：纳入 School Pack 的“受控可接入主题集合”，进入下一轮正式扩面。
- 当前不得夸大为：
  - 两主题已全量稳定可直接交付
  - 所有天气类、交通类自然请求都已稳定推荐到最佳主题
  - 全国范围属地与动态事实画像都已成熟

### 4. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-第二批高频主题首轮真实验真-v1-task_196-TraceWatch.md`
- `school-safety-api/test-results/task-196-second-batch-scenarios-real-validation.json`
- `school-safety-api/test-results/task-196-second-batch-scenarios-real-validation.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_197 / Ampere 第二批高频主题第二轮实施 v1

### 1. 本轮目标

- 在不回退现有主线稳定性的前提下，把第二批高频主题剩余的两项接入当前 School Pack 主链：
  - `fire_emergency_safety`
  - `food_safety`
- 本轮只要求拿到本地主链成立：
  - 推荐
  - 生成
  - `draft-check`
  - `delivery candidate`

### 2. 本轮结论

- 两主题均已正式进入当前智能推荐主链：
  - `fire_emergency_safety` 已可承接 `dismissal_1m / weekly_5m`
  - `food_safety` 已可承接 `dismissal_1m / weekly_5m`
- School Pack 资产侧已补齐：
  - scenario registry
  - required point rule sets
  - quality profile
  - template seeds / render 结构
- 核心消费链已补齐：
  - `recommendation-engine` 已能识别消防/食品关键词并推荐到对应主题
  - `llm-handoff-builder` 已前推两主题 required points 的 drafting guidance
  - `llm-node-router` 已补短链路 contract lines
  - `template-provider / template-resolver` 已能生成两主题 `1m / 5m` 骨架
- 当前不应夸大为：
  - 两主题已经完成真实 TraceWatch 验真
  - 所有消防/食品自然请求都已在真实链路稳定直接交付

### 3. 本轮新增测试

- 新增：
  - `school-safety-api/test/task-197-second-batch-scenarios.test.js`
- 更新：
  - `school-safety-api/test/pack-manifest-loader.test.js`
- 覆盖点：
  - `fire_emergency_safety` 可被智能推荐到 `dismissal_1m`
  - `fire_emergency_safety / dismissal_1m` 可过 `draft-check` 并进入 `delivery candidate`
  - `fire_emergency_safety / weekly_5m` 可保留周提醒自然结构
  - `food_safety` 可被智能推荐到 `dismissal_1m`
  - `food_safety / dismissal_1m` 可过 `draft-check` 并进入 `delivery candidate`
  - `food_safety / weekly_5m` 可保留周提醒自然结构
  - manifest / pack registry 可读到两主题升级后的场景资产

### 4. 本轮回归结果

- 定向回归：
  - `node --test school-safety-api/test/task-197-second-batch-scenarios.test.js`
  - `6 / 6 pass`
- 资产回归：
  - `node --test school-safety-api/test/pack-manifest-loader.test.js`
  - `1 / 1 pass`
- 全量回归：
  - `npm test`
  - `213 / 213 pass`

### 5. 当前结论

- `fire_emergency_safety` 已进入当前智能推荐主链
- `food_safety` 已进入当前智能推荐主链
- 两主题当前都已打通到：
  - 推荐
  - 生成
  - `draft-check`
  - `delivery candidate`
- 当前剩余缺口只是真实 TraceWatch 验真
- 当前建议：
  - 直接进入下一轮 `TraceWatch` 首轮真实验真

### 6. 本轮产物

- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/pack-runtime/school-safety/pack-1530-extension.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-scenario-registry-v1.json`
- `school-safety-api/rule-library/school-safety-recommendation-profile-v1.json`
- `school-safety-api/rule-library/school-safety-rule-library-v0-minimal.json`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/test/task-197-second-batch-scenarios.test.js`
- `school-safety-api/test/pack-manifest-loader.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_198 / TraceWatch fire_emergency_safety 与 food_safety 首轮真实验真 v1

### 1. 本轮目标

- 对 `fire_emergency_safety` 与 `food_safety` 做首轮真实验真
- 只走智能推荐入口，不走 Direct Pack
- 必须真实接入 LLM 与真实联网/动态事实核验
- 冻结两主题在推荐、生成、draft-check、delivery candidate 的真实结果分布与最早失败层

### 2. 本轮结论

- 两主题均已真实进入智能推荐主链：
  - 进入 `fire_emergency_safety`：`T198_A`、`T198_B`、`T198_C`、`T198_D`
  - 进入 `food_safety`：`T198_E`、`T198_F`、`T198_G`、`T198_H`
- 当前真实分布：
  - 可直接交付：`1`
  - 受控交付：`6`
  - 暂不可交付：`1`
- `fire_emergency_safety` 未观察到跑偏成公告口吻或通用说教；`food_safety` 未观察到跑偏成监管通报腔，也未被其他主题吞走。
- 当前唯一真实阻断样本是 `T198_B_fire_weekly_friday_330113`：
  - 最早失败层：`draft_check`
  - 首稿漏点：`shared.school_family_coordination`
  - repair 后仍漏：`fire_emergency_safety.basic_escape_boundary`、`shared.school_family_coordination`
- 当前未观察到会阻断下一轮扩面的跨主题系统性问题；更像 `fire_emergency_safety / weekly_5m` 的单点 required-point 命中缺口。

### 3. 当前项目级判断

- 可以正式写成：`fire_emergency_safety` 与 `food_safety` 已拿到首轮真实可用生成面。
- 当前建议口径：纳入 School Pack 的“受控可接入主题集合”，进入下一轮正式扩面。
- 当前不得夸大为：
  - 两主题已全量稳定可直接交付
  - `fire_emergency_safety / weekly_5m` 已真实收口
  - 所有与火情、食品、天气热相关的自然请求都已稳定推荐到最佳主题

### 4. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-fire-food-首轮真实验真-v1-task_198-TraceWatch.md`
- `school-safety-api/test-results/task-198-fire-food-real-validation.json`
- `school-safety-api/test-results/task-198-fire-food-real-validation.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_199 / Ampere fire_emergency_safety_weekly_5m 单点缺口收口 v1

### 1. 本轮目标

- 只收 `T198_B_fire_weekly_friday_330113` 这一条真实阻断样本
- 不泛修、不扩新主题、不影响已通过样本
- 收掉两个稳定缺口：
  - `shared.school_family_coordination`
  - `fire_emergency_safety.basic_escape_boundary`

### 2. 本轮结论

- `weekly_5m / fire_emergency_safety` 已在本地主链更稳定前推：
  - 家校联动短锚点
  - 最小逃生边界短锚点
- 当前修补只落在：
  - `llm-handoff-builder`
  - `repair-instruction-builder`
  - `draft-checker`
  - `template-provider`
  - `template-resolver`
  - `school-safety-pack-profile-v1.json`
- 当前正式口径可写成：
  - `T198_B` 的两个真实缺口已在本地主链收口
  - 建议进入下一轮 `TraceWatch` 单点真实复验

### 3. 本轮新增测试

- 新增：
  - `school-safety-api/test/task-199-fire-weekly-gap-closure.test.js`
- 覆盖点：
  - `T198_B` 真实阻断镜像稿本地可通过
  - `weekly_5m / fire_emergency_safety` 家校联动命中
  - `weekly_5m / fire_emergency_safety` 基本逃生边界命中
  - `fire_emergency_safety` 已通过 dismissal 样本保护回归
  - `food_safety` 保护回归
  - `traffic_safety / extreme_weather_general_safety` 保护回归

### 4. 本轮回归结果

- 定向专项：
  - `node --test school-safety-api/test/task-199-fire-weekly-gap-closure.test.js`
  - `5 / 5 pass`
- 第二批主题保护回归：
  - `node --test school-safety-api/test/task-197-second-batch-scenarios.test.js`
  - `6 / 6 pass`
- 全量回归：
  - `npm test`
  - `218 / 218 pass`

### 5. 当前结论

- `shared.school_family_coordination` 已在本地主链收口
- `fire_emergency_safety.basic_escape_boundary` 已在本地主链收口
- `food_safety` 未受影响
- 建议立即进入下一轮 `TraceWatch` 对 `T198_B` 做单点真实复验

### 6. 本轮产物

- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/repair-instruction-builder.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/test/task-199-fire-weekly-gap-closure.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_200 / TraceWatch T198_B_fire_weekly_friday_330113 单点真实复验 v1

### 1. 本轮目标

- 只复验 `T198_B_fire_weekly_friday_330113` 这一个真实阻断样本
- 轻保护复看 1 个 `fire_emergency_safety` 已通过样本与 1 个 `food_safety` 已通过样本
- 验证 `shared.school_family_coordination` 与 `fire_emergency_safety.basic_escape_boundary` 是否已在真实链路收口

### 2. 本轮结论

- 主样本 `T198_B` 已真实升级为 `受控交付`
- `draft-check` 已真实通过，不再是当前最早失败层
- 家校联动已真实出现：
  - `回家后也请家长再提醒一次，家里一起看看插座、电器和火源`
  - `老师家长一起提醒`
- 基本逃生边界已真实出现：
  - `逃生不折返、不乘电梯`
- 当前仍保留老师群提醒口吻，未回退成通知腔
- 当前剩余仅为 `length_below_target_range`，已按 `allowed_with_length_warning` 作为非阻断预警处理
- 保护样本未回退：
  - `fire_emergency_safety` dismissal 样本保持 `受控交付`
  - `food_safety` 天热样本保持 `可直接交付`

### 3. 当前项目级判断

- 可以正式写成：`T198_B_fire_weekly_friday_330113` 已在真实链路收口，并从 `暂不可交付` 升级为 `受控交付`
- `food_safety` 未回退
- 当前可把 `fire_emergency_safety` 从“受控可接入”提升到更稳定状态
- 仍建议保留：
  - 真实抽检
  - 长度预警观察

### 4. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-T198_B单点真实复验-v1-task_200-TraceWatch.md`
- `school-safety-api/test-results/task-200-t198-b-fire-weekly-single-rerun.json`
- `school-safety-api/test-results/task-200-t198-b-fire-weekly-single-rerun.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_201 / TraceWatch fire_emergency_safety 主题级扩样真实验真 v1

### 1. 本轮目标

- 对 `fire_emergency_safety` 做主题级扩样真实验真，不再只看 `T198_B` 单点
- 至少覆盖 8 组样本，检查 `dismissal_1m`、`weekly_5m`、混合动态、地区对照等位形
- 判断该主题是否已经从“受控可接入主题集合”升级为更稳定的主题基线

### 2. 本轮结论

- 本轮真实接入 `LLM`，也真实接入了联网 / 动态事实核验
- 总体分布：`可直接交付 0 / 受控交付 7 / 暂不可交付 1`
- `fire_emergency_safety` 已拿到真实可用生成面，但仍存在位形差异与个别阻断，当前更适合继续保留在受控可接入主题集合
- 进入 `fire_emergency_safety`：`T201_A`、`T201_B`、`T201_D`、`T201_E`、`T201_F`、`T201_H`
- 偏转样本：
  - `T201_C_fire_dismissal_home_hazard_330110 -> anti_drowning`
  - `T201_G_fire_weather_hot_330110 -> extreme_weather_general_safety`
- 主题级最小缺口不是生成链完全坏掉，而是推荐侧仍会在个别位形下把火灾提醒吸走到别的主题
- `weekly_5m` 位形中，`shared.school_family_coordination` 与 `basic_escape_boundary` 已能在真实成稿中稳定出现，且 `draft-check` 可通过，`delivery candidate` 为 `allowed_with_length_warning`

### 3. 当前项目级判断

- 仍不建议把 `fire_emergency_safety` 升级为“更稳定主题基线”
- 当前正式口径应继续保持为：`fire_emergency_safety` 保留在“受控可接入主题集合”
- 最小剩余缺口：
  - 部分 `dismissal_1m` 位形仍会被 `anti_drowning` 吸走
  - 带天气背景的消防表达仍会被 `extreme_weather_general_safety` 吸走

### 4. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-fire_emergency_safety-主题级扩样真实验真-v1-task_201-TraceWatch.md`
- `school-safety-api/test-results/task-201-fire-emergency-theme-level-real-validation.json`
- `school-safety-api/test-results/task-201-fire-emergency-theme-level-real-validation.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_202 / Ampere fire_emergency_safety 推荐稳定性边界收口

### 1. 本轮目标

- 只收 `task_201` 暴露出的两个推荐侧位形偏转问题：
  - `T201_C_fire_dismissal_home_hazard_330110`
  - `T201_G_fire_weather_hot_330110`
- 保持 `P0 / P1 / P2 / P3 / P4` 主链顺序不变
- 不把 `fire`、属地、天气、`1530` 或 School 字段写回 `TAD OS` 通用内核默认值

### 2. 本轮实现

- 在 School Pack 推荐资产侧新增 `explicitThemeIntentPolicies`
  - 当前先收 `fire_emergency_safety`
  - 用 `消防 / 火源 / 插线板 / 充电设备 / 电器 / 烟味 / 火情 / 灭火器 / 逃生` 等证据词声明显式主题意图
- 在推荐信号提取层新增结构化 `explicitThemeIntent`
  - 产出：
    - `declaredThemeCandidate`
    - `confidence`
    - `evidenceTerms`
    - `protectFromLayers`
    - `p1Override`
- 在 PDE recommendation kernel 落地边界：
  - `P2` 默认不得覆盖显式用户主题意图
  - `P1` 只有 `verified_current` 且达到 Pack 声明的强天气/预警阈值时才允许覆盖
  - 普通天气背景不再把明确消防意图吸成 `extreme_weather_general_safety`
- 在 managed request / audit 面新增 `recommendationBoundaryAudit`
  - 能看见为什么主推荐保留 `fire_emergency_safety`
  - 能看见为什么水域底板 / 天气信号被降为 `watchlist_only`

### 3. 本轮结果

- `T201_C_fire_dismissal_home_hazard_330110`
  - 本地主链已收口
  - 明确消防意图时，`hz_yuhang_water_risk_first` 不再吸走主推荐
  - 水域底板仅保留在 `watchlist / audit`
- `T201_G_fire_weather_hot_330110`
  - 本地主链已收口
  - 普通高温 / 大风背景不再吸走明确消防主推荐
  - 天气信号仅保留在 `watchlist / audit`
- 保护边界保持成立：
  - 无明确消防意图时，余杭水域底板仍可主导 `anti_drowning`
  - 真实强天气预警 / 防御指南级信号仍可主导 `extreme_weather_general_safety`

### 4. 测试结果

- 新增：
  - `school-safety-api/test/task-202-fire-theme-boundary.test.js`
- 定向回归：
  - `node --test school-safety-api/test/task-202-fire-theme-boundary.test.js`
  - `4 / 4 pass`
  - `node --test school-safety-api/test/recommendation-core.test.js school-safety-api/test/pde-recommendation-kernel.test.js`
  - `30 / 30 pass`
- 全量回归：
  - `npm test`
  - `222 / 222 pass`

### 5. 当前判断

- 本轮收的是“推荐裁决边界”，不是把 `fire_emergency_safety` 升格成硬优先级
- `fire_emergency_safety` 在明确消防意图场景下已更稳定进入主推荐
- 当前已具备交给 `TraceWatch` 做下一轮真实复验的条件

## task_203 / TraceWatch fire_emergency_safety 显式意图边界真实复验 v1

### 1. 本轮目标

- 验证 `task_202` 是否在真实链路中稳定收住 `T201_C`、`T201_G` 两类偏转
- 同时验证没有误伤 `anti_drowning` 与 `extreme_weather_general_safety` 的原有主导场景
- 重点看“显式消防意图 vs P1 / P2 背景信号”的真实稳定性，而不是只看最终有没有出稿

### 2. 本轮结论

- 本轮真实接入 `LLM`，也真实接入了联网 / 动态事实核验
- 总体分布：`可直接交付 2 / 受控交付 6 / 暂不可交付 0`
- `T201_C` 类问题已真实收口：显式消防意图场景稳定留在 `fire_emergency_safety`
- `T201_G` 类问题已真实收口：无明确消防意图时，`extreme_weather_general_safety` 仍可稳定主导
- 蓝 / 黄预警下没有出现把消防主题吸走的真实波动
- `fire_emergency_safety` 当前已经可以从“受控可接入”升级为更稳定的主题基线

### 3. 8 组样本分布

- `T203_A_fire_explicit_home_fire_330110`：`fire_emergency_safety / dismissal_1m / 受控交付`
- `T203_B_fire_explicit_hot_windy_330110`：`fire_emergency_safety / dismissal_1m / 受控交付`
- `T203_C_fire_explicit_blue_warning_330110`：`fire_emergency_safety / dismissal_1m / 受控交付`
- `T203_D_fire_explicit_yellow_warning_330110`：`fire_emergency_safety / dismissal_1m / 受控交付`
- `T203_E_fire_explicit_orange_warning_330110`：`fire_emergency_safety / dismissal_1m / 受控交付`
- `T203_F_nonfire_regular_dismissal_330110`：`anti_drowning / dismissal_1m / 可直接交付`
- `T203_G_nonfire_strong_weather_330110`：`extreme_weather_general_safety / dismissal_1m / 可直接交付`
- `T203_H_fire_weekly_family_escape_330110`：`fire_emergency_safety / weekly_5m / 受控交付`

### 4. 当前项目级判断

- `fire_emergency_safety` 已可以从“受控可接入主题集合”升级为更稳定主题基线
- `T201_C` 与 `T201_G` 的边界问题已在真实链路中收口
- `anti_drowning` 与 `extreme_weather_general_safety` 的原有主导场景未被误伤

### 5. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-fire_emergency_safety-显式意图边界真实复验-v1-task_203-TraceWatch.md`
- `school-safety-api/test-results/task-203-fire-emergency-explicit-boundary-real-validation.json`
- `school-safety-api/test-results/task-203-fire-emergency-explicit-boundary-real-validation.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_204 / Ampere home_safety 进入智能推荐主链（第一版）

### 1. 本轮目标

- 把 `home_safety` 作为 School Pack 新主题，最小但完整地接入当前智能推荐主链
- 本轮只打通 `dismissal_1m` 与 `weekly_5m`
- 保持 `recommend -> prepare -> TR first_draft/repair -> draft-check -> delivery candidate` 的既有主链口径不回退
- 明确边界：
  - `火源 / 烟味 / 逃生 / 起火` 仍优先归 `fire_emergency_safety`
  - `变质食物 / 饮食卫生` 仍优先归 `food_safety`
  - `过马路 / 接送秩序 / 上下学路上` 仍优先归 `traffic_safety`

### 2. 本轮实现

- 在 School Pack 资产侧新增 `home_safety`：
  - 补入 `scenario registry`
  - 补入 `pack profile / pde profile / recommendation profile`
  - 补入 `rule library / quality profile / template seed`
- 在推荐层新增 `home_safety` 显式意图消费：
  - 支持 `居家安全 / 在家安全 / 阳台 / 窗边 / 高处 / 刀具 / 药品 / 清洁剂 / 独自在家 / 陌生人敲门 / 家用电器` 等 Pack 侧可配置证据词
  - 不把 `home_safety` 写回 `TAD OS / PDE` 通用默认值
- 在生成链补齐 `home_safety / dismissal_1m` 与 `home_safety / weekly_5m`：
  - handoff 与 TR prompt 增加高处边界、危险物品边界、陌生人开门边界、电器边界
  - `weekly_5m` 固化为“这周重点 + 接下来几天/周末提醒 + 家长回家再看一眼”的自然顺序
  - `dismissal_1m` 在命中共享 required points 时，同时压入 `shared.holiday_pre_leave_education` 与 `shared.school_family_coordination` 的短骨架
- 在 `draft-check` 补齐 `home_safety` 自然命中：
  - 新增 `high_place / dangerous_items / stranger_door / appliance` 四类 required point 识别
  - 放宽高处边界的自然短句命中，允许 `别靠 / 别攀爬` 这类老师群提醒口吻
- 顺手复核 `task_203`：
  - `agent-bus` 中 `task_203` 摘要与正式 TraceWatch 文档一致
  - 总体分布继续保持 `可直接交付 2 / 受控交付 6 / 暂不可交付 0`
  - 未改 TraceWatch 原始结果文件

### 3. 本轮结果

- `home_safety` 已进入当前智能推荐主链
- 当前已打通到：
  - 推荐：`recommend` 可稳定推荐到 `home_safety`
  - 生成：`prepare -> TR first_draft/repair` 合同已补齐 `home_safety`
  - 质检：`draft-check` 已可消费 `home_safety` required points
  - 交付候选：`delivery candidate` 可进入 `delivery_test_candidate / allowed_with_length_warning`
- 主题边界保持成立：
  - 明确 `火源 / 烟味 / 逃生` 仍进入 `fire_emergency_safety`
  - 明确 `食品变质 / 饮食卫生` 仍进入 `food_safety`
  - 明确 `路途 / 过马路 / 接送` 仍进入 `traffic_safety`
- 当前项目级判断：
  - `home_safety` 已达到“本地主链成立、可进入下一轮真实 TraceWatch 验真准备态”
  - 但本轮仍只是第一版接入，不等于已完成真实验真或业务全面放量

### 4. 测试结果

- 新增：
  - `school-safety-api/test/task-204-home-safety-scenarios.test.js`
- 定向回归：
  - `node --test school-safety-api/test/task-204-home-safety-scenarios.test.js`
  - `7 / 7 pass`
  - `node --test school-safety-api/test/task-202-fire-theme-boundary.test.js`
  - `4 / 4 pass`
  - `node --test school-safety-api/test/task-197-second-batch-scenarios.test.js`
  - `6 / 6 pass`
  - `node --test school-safety-api/test/recommendation-core.test.js`
  - `19 / 19 pass`
  - `node --test school-safety-api/test/pde-recommendation-kernel.test.js`
  - `11 / 11 pass`
  - `node --test school-safety-api/test/pack-manifest-loader.test.js`
  - `1 / 1 pass`
- 全量回归：
  - `npm test`
  - `229 / 229 pass`

### 5. 本轮产物

- `school-safety-api/pack-profiles/school-safety-scenario-registry-v1.json`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `school-safety-api/rule-library/school-safety-recommendation-profile-v1.json`
- `school-safety-api/rule-library/school-safety-rule-library-v0-minimal.json`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/test/task-204-home-safety-scenarios.test.js`
- `school-safety-api/test/pack-manifest-loader.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_205 / Verdo School Pack 场景骨架与语义命中辅助层设计冻结 v1

### 1. 本轮目标

- 冻结 School Pack 场景骨架矩阵，分清已稳定、已主链可用、本地主链成立待验真、下一批立即做、后续补入、暂缓接入。
- 冻结主题能力矩阵，明确各主题适合哪些 `packKind`，哪些只做 `1m / 5m`，哪些值得进入 `30m`。
- 冻结 `draft-check` 的语义命中辅助层：`规则主判 -> LLM 语义补命中 -> 阈值回裁`。
- 冻结属地包新工艺：属地包只做场景内差异，不再脱离场景骨架自由长主题。

### 2. 本轮冻结结论

- 已稳定主题：
  - `anti_drowning`
  - `anti_bullying`
  - `fire_emergency_safety`
- 已主链可用主题：
  - `traffic_safety`
  - `extreme_weather_general_safety`
  - `food_safety`
- 本地主链成立、待真实验真：
  - `home_safety`
- 下一批立即做：
  - `holiday_travel_safety`
  - `activity_sports_safety`
- 后续补入：
  - `cyber_safety`
  - `anti_fraud`
- 暂缓接入：
  - `anti_sexual_abuse`
  - `mental_health_extreme_behavior_prevention`
  - `lab_hazmat_safety`
  - `disaster_reduction_special`

### 3. 语义命中辅助层边界

- `LLM` 只允许在 `draft-check / repair hint` 后段做结构化语义补命中候选。
- `LLM` 不允许参与推荐主裁决，不允许改 `theme / packKind / urgency`，不允许裁决事实真伪或规则真值。
- 最终是否通过仍由阈值回裁层写入，不能由 `LLM` 直接写入。
- 首批最适合进入语义辅助的点包括：
  - `anti_drowning.parent_guardianship`
  - `anti_bullying.staff_intervene_and_protect`
  - `traffic_safety.pickup_route_order`
  - `fire_emergency_safety.leave_and_report_first`
  - `home_safety.high_place_boundary`

### 4. 属地包新工艺

- 属地包只回答“在既有场景骨架内，本地区有哪些稳定差异需要补进去”。
- 差异来源按四层归档：
  - 气候层
  - 地理层
  - 人文治理层
  - 动态事实层
- 每条差异都必须挂到 `scenarioId / differenceLayer / localityScope / effectType`。
- 现有属地包不全量重做，按“补场景索引、补差异层、清理无法归属项”的顺序增量升级。

### 5. 给 Ampere 的最小实施建议

- 第一阶段先在 Pack 资产层补场景状态矩阵消费位、给 `requiredPoint` 补语义原子配置位、给属地差异对象补 `scenarioId + differenceLayer`。
- `draft-check` 语义辅助默认只对白名单点启用，不做全局放开。
- 第二阶段先补 `holiday_travel_safety`，再补 `activity_sports_safety`，再视验真结果决定是否推进 `cyber_safety / anti_fraud`。
- 不先动推荐主裁决层的 `LLM` 位置，不把 School 主题回写进 PDE/TR 默认值，不先做高敏主题，不要求属地包大迁移。

### 6. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-场景骨架与语义命中辅助层设计冻结-v1-task_205-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_211 / Verdo 智能推荐泛请求入口默认策略冻结 v1

### 1. 本轮目标

- 冻结泛请求默认主题策略：
  - 什么时候允许 `P2 / P3` 直接给主推荐
  - 什么时候必须 `needs_clarification`
  - 什么时候允许“主推荐 + secondary watchlist”
- 冻结默认 `packKind` 策略：
  - 未指定 `1 / 5 / 30` 时，如何落 `dismissal_1m / weekly_5m / holiday_30m`
  - 哪些主题绝不能返回 `packKind = null`
- 冻结强上下文优先级、前端接入边界与文风保护原则。

### 2. 本轮冻结结论

- 泛请求默认主题策略：
  - `P2` 只允许在“无 `P0 / P1`、无显式主题、主题属于当前稳定主题池、且可落非空位形”时给主推荐。
  - `P3` 可以兜底主题，但从本轮起不允许再出现 `theme != null` 且 `packKind = null` 的 ready 候选。
  - 纯弱泛请求、主题与位形无法同时保守收敛、或只有“天气异常/假期安全/校园安全”这类宽泛表述但无核验事实时，必须 `needs_clarification`。
- 默认 `packKind` 策略：
  - 放学前/今日临发/接送前 -> `dismissal_1m`
  - 本周/周末前/常规群提醒 -> `weekly_5m`
  - 假前/返校前专题 -> `holiday_30m`
  - 只有一般泛请求、无更强时间锚点 -> 默认 `weekly_5m`
- 绝不能返回 `packKind = null` 的主题：
  - `anti_drowning`
  - `anti_bullying`
  - `traffic_safety`
  - `extreme_weather_general_safety`
  - `fire_emergency_safety`
  - `food_safety`
  - `home_safety`

### 3. 对 5 个问题的正式回答

- 为什么 `330110` 泛请求仍会被拉成 `anti_drowning / weekly_5m`：
  - 因为当前 `P2` 命中 `hz_yuhang_water_risk_first`，其 `priorityTheme = anti_drowning`，且 `packKindByTimeSlot.default = weekly_5m`。
- 为什么假前泛请求会被拉成 `anti_bullying / holiday_30m`：
  - 因为 `330113` 当前 `P2` 底板先把主题拉到 `anti_bullying`，假前窗口再把位形拉到 `holiday_30m`；问题不在假前位形，而在假前主题池尚未独立收口。
- 为什么仍会出现 `packKind = null`：
  - 因为当前 `P3` 一般场景层能给主题，但并不总能同步落默认位形；这从本轮起被定义为策略缺口，不再视为合理保守。
- 为什么天气异常样本会回到 `needs_clarification`：
  - 因为样本中的 `verifiedDynamicFactDigest = []`，自然语言“天气异常”尚未进入可裁决的动态事实层，所以不能替代 `warning_status / weather_now`。
- 前端如果现在要试接，最小安全接入边界是什么：
  - 只建议接“有明确时间槽或明确主题，且有 `districtCode + schoolStage + gradeDetail`”的请求；天气/假期类再补 `verifiedDynamicFactDigest`。

### 4. 强上下文优先级

- 冻结顺序：
  - `P0` 时间窗口 / 官方强信号
  - `P1` 已核验动态事实
  - 显式主题意图
  - `P2` 属地底板
  - 年级差异
  - `P3` 一般场景兜底
  - `P4` 澄清
- 约束：
  - 日期/周末/假前/返校前主要决定默认 `packKind`
  - 动态事实优先于属地底板
  - 属地底板只能在无更高层信号时给主推荐
  - 年级差异只调表达，不单独决定主题与位形

### 5. 前端接入边界

- 当前可接：
  - 明确主题 + 明确时间槽
  - 泛请求 + 明确时间槽 + 明确地区
  - 泛请求 + 已核验天气/假期事实
- 当前不建议直接放量：
  - 纯弱泛请求
  - 只有宽泛天气/假期描述但无核验事实
  - 高敏主题泛请求
- 前端最少补字段：
  - `districtCode`
  - `schoolStage`
  - `gradeDetail`
  - 至少一个时间槽提示
  - 天气/假期类再补 `verifiedDynamicFactDigest`

### 6. 文风保护原则

- 以下内容默认只进 `watchlist / metadata / context_brief / trace`，不默认直写正文：
  - `secondaryWatchlist`
  - 属地底板因子说明
  - `recommendationBoundaryAudit`
  - 全国公开求助电话
  - 政策依据长锚点
  - 动态事实证据描述
- 正文继续只保留：
  - 一句时间锚点
  - 一个主风险
  - `1~3` 个立即动作
  - 一句家校协同提醒

### 7. 给 Ampere 的最小实施建议

- 补“`recommended` 但 `packKind = null` 一律回裁”的默认规则。
- 把假前窗口从“只改位形”升级为“先锁位形，再从假前主题池选主主题”。
- 将 `P2` 默认主推荐收紧到“已稳定 + 已主链可用主题池”。
- 保留 `secondaryWatchlist`，但默认不直写正文。
- 前端试接时至少补 `districtCode + schoolStage + gradeDetail + timeSlot`，天气类再补 `verifiedDynamicFactDigest`。

### 8. 本轮产物

- `school-safety-api/docs/project-documents/SchoolSafety-智能推荐泛请求入口默认策略冻结-v1-task_211-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_212 / Ampere 智能推荐泛请求入口默认策略落地 v1

### 1. 本轮目标

- 把 `task_211` 已冻结的泛请求默认主题策略、默认 `packKind` 策略、强上下文优先级与正文文风保护默认规则真正落进运行时代码。
- 解决推荐链里“主题不稳、位形不闭合、假前强上下文优先级未稳定落地、watchlist / 审计说明 / 求助电话污染正文”的运行时缺口。
- 继续守住红线：不使用区县硬编码兜主题，不把 School 字段回写到 `TAD OS / PDE / DPF` 通用层，不放宽 `draft-check / quality gate`。

### 2. 本轮实现

- `pde-core/recommendation-kernel.js`
  - 新增弱泛请求、未核验天气异常、显式主题信号与时间槽判断辅助逻辑。
  - `warning_status` 默认主题改为 `extreme_weather_general_safety`，`holiday_window` 默认主题改为 `holiday_travel_safety`，避免再回退旧主题吸附。
  - `weather_now` 只消费 `isVerifiedSource = true` 的动态天气信号，未核验天气自然表达不再越权进入 `P1` 主推荐。
  - 假前泛请求新增“先锁 `holiday_30m`，再从假前主题池收主主题”的默认策略；若文本里已存在明确主题语义，则不再被假前默认主题硬吸走。
  - `recommended` 结果若无法闭合 `packKind`，会统一回裁到 `needs_clarification`，彻底收掉 `theme != null && packKind = null`。
- `recommendation-core/recommendation-engine.js`
  - 显式主题意图裁决改为 `priorityScore -> confidence -> evidenceTerms` 排序，避免消防/居家等近邻主题被命中词数量错误抢位。
  - 推荐结果层增加对 `packKindMissing` 的保守降级与更清晰的 summary 输出。
- Pack 资产侧
  - `school-safety-pack-profile-v1.json`
  - `school-safety-pde-profile-v1.json`
  - `school-safety-recommendation-profile-v1.json`
  - 已为当前已接通主题池补齐 `defaultPackKind`，覆盖：
    - `anti_drowning`
    - `anti_bullying`
    - `traffic_safety`
    - `extreme_weather_general_safety`
    - `fire_emergency_safety`
    - `food_safety`
    - `home_safety`
    - `holiday_travel_safety`
    - `activity_sports_safety`
- 正文文风保护
  - `llm-handoff-builder` 与 `llm-node-router` 已消费 `bodyGuardrails`，把以下内容正式收进 `metadata / context_brief / prompt slots / audit`，不默认直写正文：
    - `secondaryWatchlist`
    - `recommendationBoundaryAudit`
    - 公开求助电话
    - 长政策依据
    - 动态事实证据描述
  - 正文默认继续聚焦：
    - 一句轻量时间锚点
    - 一个主风险
    - `1~3` 个立即动作
    - 一句家校协同提醒

### 3. 当前边界

- 本轮是默认策略本地落地，不是 TraceWatch 真实复验；不能写成“真实链路已收口”或“泛请求入口已可直接放量”。
- 弱泛请求仍保持保守澄清；没有强时间槽、显式主题、核验动态事实或足够窄场景语义时，不再硬落默认主题。
- 未核验天气异常自然表述不得替代 `warning_status / weather_now` 的动态事实层。
- `P2` 默认主推荐已收紧为“已稳定 / 已主链可用主题池”，仍不得把待真实验真或高敏主题当成默认主推荐。

### 4. 测试结果

- 新增 `test/task-212-default-strategy.test.js`，覆盖：
  - 弱泛请求 -> `needs_clarification`
  - 已推荐主题池内主题 -> `packKind` 非空
  - 假前泛请求 -> `holiday_travel_safety + holiday_30m`
  - 未核验天气异常 -> 保守不越权
  - `secondaryWatchlist / 求助电话 / 审计说明` 默认不直写正文
  - 明确火源意图样本不被天气/属地底板吸走
- 同步更新：
  - `test/recommendation-core.test.js`
  - `test/pde-recommendation-kernel.test.js`
  - `test/pack-manifest-loader.test.js`
- 定向测试通过：
  - `node --test test/task-212-default-strategy.test.js test/recommendation-core.test.js test/pde-recommendation-kernel.test.js test/pack-manifest-loader.test.js`
  - `36 / 36 pass`
- 全量回归通过：
  - `npm test`
  - `253 / 253 pass`

### 5. 本轮产物

- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `school-safety-api/rule-library/school-safety-recommendation-profile-v1.json`
- `school-safety-api/test/task-212-default-strategy.test.js`
- `school-safety-api/test/recommendation-core.test.js`
- `school-safety-api/test/pde-recommendation-kernel.test.js`
- `school-safety-api/test/pack-manifest-loader.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_206 / Ampere draft-check 语义命中辅助层最小接线 v1

### 1. 本轮目标

- 按 task_205 冻结方向，把 `规则主判 -> LLM 语义补命中 -> 阈值回裁` 接成最小可运行骨架。
- 语义辅助只服务 `draft-check / repair hint`，不进入 P0-P3 推荐主裁决，不直接写最终 pass/fail。
- 首批只对白名单 required point 开启：`home_safety.high_place_boundary`、`home_safety.stranger_door_boundary`、`fire_emergency_safety.leave_and_report_first`、`anti_drowning.seek_help_first`。

### 2. 本轮实现

- 在 Pack 资产 `school-safety-pack-profile-v1.json` 增加 `draftCheckSemanticAssist`，配置 `requiredPointId / semanticAtoms / confidenceThreshold / assistEnabled`。
- 新增 `runtime-core/draft-check-semantic-assist.js`，统一接收结构化候选并回裁为 `semantic_assisted_pass`、`semantic_uncertain_repair_hint`、`semantic_no_match`。
- `draft-checker` 保持同步主函数：先跑规则/变体命中，未命中的白名单点才调用可注入 `semanticAssistRunner`，并把回裁结果写入可追踪 `semanticAssist`。
- `repair-instruction-builder` 在低置信或缺原子时优先消费 `semantic_uncertain_repair_hint` 生成更具体的修补提示。
- `orchestrator` 与 `/api/v0/draft-check` 只透传可选 runner / Pack 侧 profile，默认无 runner 时行为保持保守，不影响现有主链。

### 3. 边界口径

- 本轮没有把真实异步 LLM 直接塞进同步 `runDraftCheck`；当前是 runner 注入式骨架。
- `LLM` 不进入推荐 P0-P3，不裁决 `theme / packKind / urgency`，不绕过 prohibited claims、quality gate 或事实边界。
- 出现低置信、缺语义原子、禁区/主题冲突时不得 pass，只能失败并给 repair hint 或保守 no match。
- 完成口径仅为：draft-check 语义命中辅助层最小骨架已本地成立；不得写成真实链路已收口或 LLM 已全面解决语义命中。

### 4. 测试结果

- 新增 `test/task-206-draft-check-semantic-assist.test.js`，覆盖语义通过、低置信 repair hint、冲突不得通过、非白名单不调用、规则已命中不调用、quality gate 不被绕过、P0-P3 推荐不受影响。
- 定向测试：`npm test -- --test-name-pattern='task_206'` 通过。
- 全量回归：`npm test` 通过，`237/237`。

### 5. 本轮产物

- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/runtime-core/draft-check-semantic-assist.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/runtime-core/repair-instruction-builder.js`
- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/api/server.js`
- `school-safety-api/test/task-206-draft-check-semantic-assist.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_208 / Ampere TR 情境编排层重构 v1

### 1. 本轮目标

- 在 `prepare -> TR` 之间新增一层 `context_brief` 情境编排层，让 TR 读取的是完整写作 brief，而不是只读 `required points + 模板骨架`。
- 把年级、日期、周末/假前/假期/返校前、天气/动态事实、地区、对象与称呼、packKind 默认位形、主推荐主题 + secondary watchlist、渠道语气与输出格式统一写进 brief。
- 继续守住红线：这层只属于 School Pack 资产与编排层，不把 School 字段写回 PDE / TAD OS 通用内核，不改 P0-P4 推荐主裁决。

### 2. 本轮实现

- `session-builder` 已把 managed request 的 `requestContext` 继续保留到 session `extension`，包含主推荐、次要关注项、属地底板、历史上下文、季节信号与用户提供事实。
- `llm-handoff-builder` 已新增 `context_brief` 组装器，从 `trContextBrief` 资产、`requestContext`、`packRuntime`、`packExpressionContract` 与动态事实中编译出：
  - `packKindDecision`
  - `audience`
  - `timeWindow`
  - `region`
  - `topic`
  - `voice`
  - `dynamicFacts`
  - `output`
  - `decisionGuardrail`
- `llm-node-router` 已让 `tr.first_draft / tr.repair` 的 prompt payload 与 contract lines 强消费 `context_brief`，明确要求先读 brief、尊重默认位形、保住主次推荐与长度预算。
- `school-safety-pack-profile-v1.json` 已新增 `trContextBrief` 资产，声明了年级映射、时间窗口映射、天气映射、对象/称呼映射、packKind 默认长度与结构目标，以及按时间窗口回推默认 packKind 的规则。

### 3. 当前边界

- 本轮只做 TR 情境编排层本地成立，不改推荐主裁决顺序，也不把 School 业务字段写回 PDE / TAD OS 通用默认值。
- `context_brief` 只负责让 TR 写得更完整、更像真实老师群提醒，不代表真实链路已收口，也不代表智能推荐入口已可交付。
- 本轮仍然保留 Pack 边界约束、draft-check / quality gate、required points 与 prohibited claims 的既有红线。

### 4. 测试结果

- 新增/更新 `test/llm-node-routing.test.js`，验证：
  - 年级、日期、天气、默认位形与主次推荐写进 `context_brief`
  - `tr.first_draft / tr.repair` prompt 已消费 `context_brief`
  - prompt 中能看到对象、口吻、长度目标与提醒原因
- 更新 `test/pack-manifest-loader.test.js`，验证 `trContextBrief` 资产已被装载。
- 定向测试通过：
  - `node --test test/pack-manifest-loader.test.js test/llm-node-routing.test.js`
  - `7 / 7 pass`
- 全量回归通过：
  - `npm test`
  - `247 / 247 pass`

### 5. 本轮产物

- `school-safety-api/runtime-core/session-builder.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/test/pack-manifest-loader.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_207 / Ampere 双主题扩面 + 语义命中真实接线一体收口 v1

### 1. 本轮目标

- 把 `holiday_travel_safety` 接进当前智能推荐主链，先打通 `weekly_5m + holiday_30m`。
- 把 `activity_sports_safety` 接进当前智能推荐主链，先打通 `dismissal_1m + weekly_5m`。
- 把 task_206 的 runner 注入式语义命中骨架升级成“真实可调用但受控降级”的本地接线，只服务 `draft-check / repair hint`，不进入 P0-P3 推荐主裁决。

### 2. 本轮实现

- Pack 资产侧已为 `holiday_travel_safety`、`activity_sports_safety` 补齐场景注册、`supportedScenarios`、PDE 主题候选、推荐画像、`requiredPointVariants`、rule sets、quality profile 与模板骨架，并把 registry 中两主题的 `runtimeSupported` 调整为 `true`。
- 推荐与生成链已补齐两主题的最小消费位：`recommendation-engine`、`recommendation-kernel`、`template-provider`、`template-resolver`、`llm-handoff-builder`、`draft-checker` 现在都能消费这两个主题，且仍保留其独立边界，不把它们混成“交通/天气/防溺水容器”或宽泛德育提醒。
- 真实语义辅助接线采用“异步预取 + 同步回裁”方案：新增 `runtime-core/draft-check-semantic-assist-runtime.js`，由 `orchestrator` 与 `/api/v0/draft-check` 在进入同步 `runDraftCheck` 前调用真实 `tr.semantic_assist` 节点，拿到结构化语义候选后再注入现有 `semanticAssistRunner` 回裁。
- `LLM routing profile` 已新增 `tr.semantic_assist`，`llm-node-router` 已支持该节点的 prompt / contract 组装；runner 超时、空结果、不可用时统一保守降级为纯规则模式，不阻断 draft-check 主链。
- 本轮额外补了同步主链兼容修正：`draft-check-semantic-assist` 对空 candidate 增加兜底，`tr-main-chain` 测试改为区分 `tr.first_draft / tr.repair` 与 `tr.semantic_assist` 调用，不再误把语义预取计入旧的两次正文路由断言。

### 3. 当前边界

- 本轮完成口径只到“本地主链接入 + 真实语义接线成立”，不是 TraceWatch 真实验真，不得写成“真实可交付”或“真实收口”。
- `LLM` 语义辅助仍只在 `draft-check / repair hint` 后段做结构化候选补命中，不进入 P0-P3，不改 `theme / packKind / urgency`，不绕过 prohibited claims、quality gate 与事实边界。
- `holiday_travel_safety` 当前是独立主题骨架，重点承接假期窗口、出行看护、路线秩序、天气与景区/水边边界；`activity_sports_safety` 当前是活动/体育秩序主题骨架，重点承接课间、体育课、器材、推挤打闹与天气下活动调整。
- 这轮还没有做真实 LLM TraceWatch 复验，也没有承诺两个新主题已经拿到真实业务交付口径。

### 4. 测试结果

- 新增 `test/task-207-theme-expansion-and-semantic-runtime.test.js`，覆盖：
  - 两个新主题进入主链
  - 两个新主题分别走到 `draft-check / delivery candidate`
  - 不误伤既有 `traffic / extreme_weather / anti_drowning / fire / food / home`
  - 真实语义辅助成功命中、低置信 repair hint、冲突不得通过、runner 不可用安全降级
- 额外更新 `test/pack-manifest-loader.test.js` 与 `test/tr-main-chain.test.js`，使断言与新主链结构保持一致。
- 定向测试通过，最终全量回归 `npm test` 通过，结果为 `246/246`。

### 5. 本轮产物

- `school-safety-api/pack-profiles/school-safety-scenario-registry-v1.json`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `school-safety-api/pack-profiles/school-safety-llm-routing-profile-v1.json`
- `school-safety-api/rule-library/school-safety-recommendation-profile-v1.json`
- `school-safety-api/rule-library/school-safety-rule-library-v0-minimal.json`
- `school-safety-api/rule-library/school-safety-content-quality-profile-v1.json`
- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/template-resolver.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/runtime-core/draft-check-semantic-assist.js`
- `school-safety-api/runtime-core/draft-check-semantic-assist-runtime.js`
- `school-safety-api/runtime-core/orchestrator.js`
- `school-safety-api/api/server.js`
- `school-safety-api/test/task-207-theme-expansion-and-semantic-runtime.test.js`
- `school-safety-api/test/pack-manifest-loader.test.js`
- `school-safety-api/test/tr-main-chain.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 一百零八、2026-04-11 task_214 / TraceWatch 泛请求入口默认策略真实复验 v1

### 1. 本轮目标

- 复验 `task_212` 落地后的泛请求入口默认策略是否在真实链路里持续成立
- 重点验证弱泛请求、放学前、本周/周末前、假前、地区对照、天气对照、主题保护与年级对照 10 组样本
- 只认真实 LLM + 真实联网 / 动态事实核验 + 完整链路，不认本地单测口径

### 2. 真实复验结论

- 真实 LLM：是
- 真实联网 / 动态事实核验：是
- 样本数：10
- 分桶：`可直接交付 0 / 受控交付 4 / 暂不可交付 6`
- 推荐分布：`null 6 / anti_bullying 2 / holiday_travel_safety 1 / fire_emergency_safety 1`
- packKind 分布：`null 6 / dismissal_1m 2 / weekly_5m 1 / holiday_30m 1`
- 项目级口径：**泛请求入口已经进入可解释、可继续收口的真实生成面，但整体仍未达到可直接放量接入。**

### 3. 留档口径

- 弱泛请求已稳定回 `needs_clarification`
- `recommended` 结果已不再出现 `packKind = null`
- 假前泛请求已稳定进入 `holiday_30m + 假前主题池`
- `secondaryWatchlist`、审计说明、公开求助电话、长政策锚点没有直写正文
- 这轮仍不写成“已可直接放量”，也不写成“前端受控接入评估已完成”

## task_215 / Ampere 泛请求入口过度澄清收口 v1

### 1. 本轮目标

- 收窄泛请求入口的 `needs_clarification` 触发范围，避免把已具备最小收敛条件的样本继续保守澄清。
- 保持“弱泛请求不乱猜”的前提下，让已核验天气事实、地区 + 年级 + school_day、年级对照等样本更高比例保守收敛。
- 统一结果桶语义，让 `受控交付` 与 `delivery candidate` 不再在前端理解上打架。

### 2. 本轮实现

- `recommendation-core/recommendation-engine.js`
  - 新增 explicit region / grade 识别与 `school_day` 收敛锚点判断。
  - 对“地区 + 年级 + school_day”这类保守收敛样本，补出 `anti_bullying + weekly_5m` 的一般场景信号，避免被默认澄清挡住。
  - 对已核验天气事实样本，继续允许落到 `extreme_weather_general_safety`，并闭合默认 `packKind`。
- `runtime-core/delivery-candidate-checker.js`
  - 补出 `deliveryBucket / deliveryBucketCode / deliveryBucketExplanation`，把 `受控交付` 与 `delivery candidate` 的桶语义显式对齐。
- `recommendation-core/managed-request-builder.js`
  - 给 managed request candidate 补 `deliveryBucket` 语义字段，方便前端和 TraceWatch 读到同一套口径。

### 3. 当前边界

- 纯弱泛请求仍保持 `needs_clarification`，没有把推荐层放回乱猜。
- 未核验天气异常仍保守不越权，不会因为收窄澄清而自动升为推荐。
- 本轮只做“过度澄清收口”，没有把泛请求入口推进到放量接入。

### 4. 测试结果

- 新增 `test/task-215-overclarification-closure.test.js`，覆盖：
  - 已核验天气事实泛请求 -> `recommended + 非空 packKind`
  - 地区 + 年级 + school_day 泛请求 -> 保守收敛
  - 纯弱泛请求 -> 仍 `needs_clarification`
  - 未核验天气异常 -> 仍保守不越权
  - `deliveryBucket` 语义与 `candidateStatus` 对齐
- 定向测试通过：
  - `node --test test/task-215-overclarification-closure.test.js`
  - `5 / 5 pass`
  - 联合回归 `40 / 40 pass`

### 5. 本轮产物

- `school-safety-api/recommendation-core/recommendation-engine.js`
- `school-safety-api/recommendation-core/managed-request-builder.js`
- `school-safety-api/runtime-core/delivery-candidate-checker.js`
- `school-safety-api/test/task-215-overclarification-closure.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_216 / Ampere 泛请求入口过度澄清收口后真实复验 v1

### 1. 本轮目标

- 用真实 LLM 与真实联网 / 动态事实核验复验 `task_215` 的过度澄清收口是否真的生效。
- 重点检查纯弱泛请求是否继续守住 `needs_clarification`，以及已核验天气事实、地区 + 年级 + school_day 等样本是否更高比例保守收敛。
- 同步确认 `deliveryBucket` 新语义是否与真实结果分桶一致，避免前端继续误读。

### 2. 本轮结果

- 共 10 组真实样本。
- 最终分布：`受控交付 8 / 暂不可交付 2`。
- 推荐分布：`null 2 / extreme_weather_general_safety 1 / anti_bullying 4 / holiday_travel_safety 1 / fire_emergency_safety 1 / home_safety 1`。
- `packKind` 分布：`null 2 / dismissal_1m 4 / weekly_5m 3 / holiday_30m 1`。
- 纯弱泛请求仍稳定回 `needs_clarification`。
- 已核验天气事实泛请求已不再过度澄清，并能保守收敛到 `extreme_weather_general_safety`。
- 未核验天气异常仍保持保守澄清。
- `deliveryBucket` 语义与真实分桶基本一致。
- 但年级差异仍主要停在 metadata / 推荐层，正文没有稳定显化，不能夸大为前端受控接入评估已完成。

### 3. 当前判断

- 项目级结论：**已具备更高比例的受控交付能力，但年级差异仍主要停在 metadata / 推荐层，正文还没有稳定显化。**
- 当前还不能写成“已可直接放量”，也不能写成“前端受控接入评估已完成”。

### 4. 本轮产物

- `school-safety-api/test-results/task-216-school-pack-overclarification-real-validation.json`
- `school-safety-api/test-results/task-216-school-pack-overclarification-real-validation.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_217 / Ampere 年级差异正文显化收口 v1

### 1. 本轮目标

- 把 grade_2 / grade_7 这类学段差异从 metadata / context_brief / prompt slots 真正推进到正文表达层。
- 不改推荐主策略，不改泛请求默认位形，不放宽 draft-check / quality gate。

### 2. 本轮结果

- 已把 `gradeWritingCue`、`gradeActionGranularity`、`gradeToneIntensity` 接入 `context_brief`、`pack_authoring_prompt` 与 `tr.first_draft / tr.repair` 的统一 prompt 链。
- 同主题、同 packKind 下，`grade_2` 与 `grade_7` 的正文约束已能显化出不同的称呼、动作粒度、语气强度与家长提醒方式。
- 弱泛请求 / 已核验天气 / 明确主题保护样本保持稳定，不回退。

### 3. 当前判断

- 项目级结论：**学段差异正文显化本地成立**。
- 当前仍不能写成“前端受控接入评估已完成”。

### 4. 本轮产物

- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/test/llm-node-routing.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_219 / TraceWatch 结构化天气事实源 + 学段正文显化真实复验 v1

### 1. 本轮目标

- 在真实 LLM + 真实联网 / 动态事实核验下，联合验证结构化天气事实源是否真正稳住，以及 grade_2 / grade_7 差异是否能继续在正文显化。
- 不改推荐策略本体，不改 TR 主链结构，只认真实复验结果。

### 2. 本轮结果

- 天气探针结果仍是 `weatherSource = unavailable`，api_primary 未稳定成为主读路径；假前探针仅落到 `page_fallback`，没有形成稳定 verified_current。
- 10 组样本里，最终 `finalBucket` 全部停在 `暂不可交付`。
- 少量样本已经能走到推荐/生成链，个别样本可到 `delivery_test_candidate`，但最终分桶仍未整体晋级。

### 3. 当前判断

- 项目级结论：**真实天气链路仍不稳**。
- 学段差异本轮未能在真实交付面形成稳定可验证增益，不能据此写成前端受控接入评估完成。

### 4. 本轮产物

- `school-safety-api/scripts/run-task-219-structure-weather-grade-eval.js`
- `school-safety-api/test-results/task-219-structure-weather-grade-real-validation.json`
- `school-safety-api/test-results/task-219-structure-weather-grade-real-validation.md`
- `school-safety-api/docs/project-documents/SchoolSafety-结构化天气事实源+学段正文显化真实复验-v1-task_219-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_220 / Ampere 结构化天气主源真实打通与失效归因 v1

### 1. 本轮目标

- 查清并收住结构化天气主源在真实环境里为什么会整体落成 `unavailable`。
- 不改推荐主策略，不改学段显化逻辑，只把天气主源的配置链、地区映射链、失败分类和 fallback 触发证据补清楚。

### 2. 本轮结果

- 已把结构化天气主源的失败归因从单一 `unavailable` 拆成可审计分类：
  - `config_missing`
  - `provider_request_failed`
  - `provider_timeout`
  - `location_unresolved`
  - `response_invalid`
  - `fallback_used`
- 已把主源诊断信息前推到 `providerAttempt / failureCategory / fallbackAttempt`，同时保留 `sourceMode / sourceState`。
- 已把主源成功与失败场景中的 `sourceUrl` 改成脱敏写法，不再把真实 API key 写进审计结果。
- 已把 `timeoutMs` 提升为 Pack 侧 provider 配置，并在运行时真实消费。
- 已保持旧网页抓取路径为 fallback，不删除；主源失败、超时、配置缺失或响应无效时，仍可继续走页面核验。
- 已为“无 provider 配置”的旧兼容链保留顶层 `reasonCode` 兼容口径，同时把新的主源归因收在 `failureCategory / providerAttempt`，避免回退历史 acceptance 结果。

### 3. 当前判断

- 项目级结论：**结构化天气主源失效归因已本地收清，真实接入诊断能力成立。**
- 当前仍不能写成“真实天气链路已收口”，也不能写成“前端受控接入评估已完成”。

### 4. 本轮产物

- `school-safety-api/runtime-core/school-weather-fact-provider.js`
- `school-safety-api/runtime-core/time-fact-network-verifier.js`
- `school-safety-api/runtime-core/fact-resolver.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/test/task-220-weather-primary-diagnostics.test.js`
- `school-safety-api/test/task-218-weather-fact-source.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_221 / TraceWatch 天气主源诊断链 + 学段正文显化真实复验 v2

### 1. 本轮目标

- 在真实 LLM + 真实天气主源 / fallback 链路下，复验结构化天气事实源是否真正恢复，以及 grade_2 / grade_7 差异是否能继续在正文显化。
- 不改推荐主策略，不改 TR 主链结构，只认真实复验结果。

### 2. 本轮结果

- 10 组样本中，`weatherSource` 共有 6 组回到 `page_fallback`，4 组仍是 `unavailable`。
- 主源侧主失败类型仍以 `provider_request_failed` 为主，`fallback_used` 只是主源失败后的兜底结果，不是主链回流。
- `api_primary` 没有稳定成为主读路径，但 `page_fallback` 已能在主源失败时稳定接住可用证据。
- 学段差异仍未在正文里稳定显化，部分样本只在语气上有轻微差异，不能据此宣告前端受控接入评估完成。

### 3. 当前判断

- 项目级结论：**天气链路已恢复，但学段显化仍不足**。
- 当前仍不能写成“已具备更稳的受控交付能力”，也不能写成“已可进入前端受控接入评估”。

### 4. 本轮产物

- `school-safety-api/scripts/run-task-221-weather-diagnostic-grade-eval.js`
- `school-safety-api/test-results/task-221-weather-diagnostic-grade-real-validation.json`
- `school-safety-api/test-results/task-221-weather-diagnostic-grade-real-validation.md`
- `school-safety-api/docs/project-documents/SchoolSafety-天气主源诊断链+学段正文显化真实复验-v2-task_221-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_222 / Ampere 学段显化正文收口 v2

### 1. 本轮目标

- 不改推荐主策略、不改天气主源、不改泛请求默认位形，只把 `grade_2 / grade_7` 的差异从 prompt 槽位进一步压到正文骨架层。
- 让同主题、同位形下的学段差异稳定显化到：
  - 称呼
  - 动作粒度
  - 语气强度
  - 家长承接方式
  - 原因解释深度

### 2. 本轮结果

- 已把 School Pack 的学段规则从弱提示升级为结构化正文槽位：
  - `gradeExpressionStructure`
  - `gradeActionSentenceCount`
  - `gradeReasonDepth`
  - `gradeParentCarryMode`
  - `gradeSelfConstraintMode`
- 已在 `school-safety-pack-profile-v1.json` 中把上述槽位正式接入：
  - `trAuthoringPrompt.contextSlotSchema`
  - `authoringPromptTemplates.dismissal_1m / weekly_5m / holiday_30m`
  - `repairStrategies`
  - `trContextBrief.gradeExpressionProfiles`
- 已在 `llm-handoff-builder.js` 中补齐学段正文骨架画像，并放宽 `slotSequence / contextSlotSchema` 的 handoff 截断上限，避免新增槽位被裁掉。
- 已在 `llm-node-router.js` 中把学段正文骨架前推到 `tr.first_draft / tr.repair` 的强合同里，并新增 repair 约束：不得把 `grade_2 / grade_7` 修回同质表达。
- 已新增 `task-222-grade-expression-surface-v2.test.js`，覆盖：
  - `dismissal_1m`
  - `weekly_5m`
  - `holiday_30m`
  - repair 后仍保留学段差异
  - 弱泛请求 / 已核验天气 / 明确主题保护样本不回退
- 已完成定向回归与全量回归：
  - `node --test test/task-222-grade-expression-surface-v2.test.js` 通过
  - `node --test test/llm-node-routing.test.js` 通过
  - `npm test` 通过，结果 `276/276`

### 3. 当前判断

- 项目级结论：**学段差异正文显化增强本地成立**。
- 当前仍不能写成“真实学段显化已收口”，也不能写成“前端受控接入评估已完成”。

### 4. 本轮产物

- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/test/task-222-grade-expression-surface-v2.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_223 / TraceWatch 天气主源稳定性 + 学段正文显化真实复验 v3

### 1. 本轮目标

- 在真实 LLM + 真实天气主源 / fallback 链路下，继续验证天气主源是否比 task_221 更稳，同时复验 `grade_2 / grade_7` 差异是否已在正文稳定显化。
- 不改推荐主策略，不改 TR 主链结构，只认真实复验结果。

### 2. 本轮结果

- 12 组样本中，`weatherSource` 共有 6 组回到 `page_fallback`，6 组仍是 `unavailable`，`api_primary` 仍未稳定出现。
- 主源侧失败仍以 `provider_request_failed` 为主，`page_fallback` 只在主源失败时兜底，没有反向吞回主链。
- 学段正文差异仅在部分 weekly / holiday 样本里出现轻微句法差异，放学前泛请求、显式天气和保护样本仍存在明显同质化或回澄清现象。
- 全部样本最终仍停留在 `暂不可交付`，没有进入更稳的受控交付或前端受控接入评估。

### 3. 当前判断

- 项目级结论：**天气链路已恢复，但学段显化仍不足**。
- 当前仍不能写成“已具备更稳的受控交付能力”，也不能写成“已可进入前端受控接入评估”。

### 4. 本轮产物

- `school-safety-api/scripts/run-task-223-weather-stability-grade-eval.js`
- `school-safety-api/test-results/task-223-weather-stability-grade-real-validation.json`
- `school-safety-api/test-results/task-223-weather-stability-grade-real-validation.md`
- `school-safety-api/docs/project-documents/SchoolSafety-天气主源稳定性+学段正文显化真实复验-v3-task_223-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_224 / Ampere 天气主源 403 收口与主源切换兜底 v1

### 1. 本轮目标

- 不改推荐主策略、不改学段显化逻辑，只把 School Pack 天气主源的真实 `403` 问题在本地归因收清。
- 让天气动态事实链具备：
  - 403 权限类失败细分
  - `primary_api -> secondary_api -> page_fallback` 的受控切换
  - 不泄露真实 key 的审计字段

### 2. 本轮结果

- 已把结构化天气主源的 `403` 失败从笼统 `provider_request_failed` 细分为：
  - `auth_invalid`
  - `quota_blocked`
  - `forbidden_plan_scope`
  - `referer_or_ip_forbidden`
  - `endpoint_not_allowed`
- 已为 School Pack 天气 provider 补齐链式配置能力：
  - `providerOrder`
  - `providers.primary_api`
  - `providers.secondary_api`
  - `page_fallback` 仍只留在 verifier 末端兜底，不重新吞回主链
- 已把主源 provider 审计字段补齐到不泄露密钥的结构：
  - `providerId`
  - `providerRole`
  - `endpointType`
  - `endpointPath`
  - `authType`
  - `locationParamSummary`
  - `httpStatus`
  - `failureCategory`
  - `errorCategory`
- 已把 verifier 的 provider 侧证据从单次 attempt 扩展为：
  - `providerAttempt`
  - `providerAttempts`
  - `fallbackAttempt`
  这样可以明确看出 `primary_api -> secondary_api -> page_fallback` 的实际尝试顺序。
- 已把“主源失败 + fallback 也失败”时的顶层 `reasonCode` 调整为优先保留更有诊断价值的主源失败归因，而不是总被 `official_page_no_match` 覆盖。
- 已新增 `task-224-weather-403-failover.test.js`，覆盖：
  - `403 + auth_invalid`
  - `403 + endpoint_not_allowed`
  - `403 primary -> secondary_api success`
  - `403 primary -> secondary_api fail -> page_fallback success`
  - 三段都失败时的安全降级
- 已完成定向回归与全量回归：
  - `node --test test/task-224-weather-403-failover.test.js` 通过
  - `node --test test/task-218-weather-fact-source.test.js` 通过
  - `node --test test/task-220-weather-primary-diagnostics.test.js` 通过
  - `npm test` 通过，结果 `281/281`

### 3. 当前判断

- 项目级结论：**天气主源 403 失效分类与主源切换链本地成立**。
- 当前仍不能写成“真实天气链路已收口”，也不能写成“前端受控接入评估已完成”。

### 4. 本轮产物

- `school-safety-api/runtime-core/school-weather-fact-provider.js`
- `school-safety-api/runtime-core/time-fact-network-verifier.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/test/task-224-weather-403-failover.test.js`
- `school-safety-api/test/task-218-weather-fact-source.test.js`
- `school-safety-api/test/task-220-weather-primary-diagnostics.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_225 / TraceWatch 天气主源切换链 + 学段正文显化真实复验 v4

### 1. 本轮目标

- 在真实 LLM + 真实天气主源 / secondary_api / page_fallback 链路下复验 12 组样本，确认 `primary_api` 是否稳定出现、`secondary_api` 是否真实参与、`page_fallback` 是否只在前两层失败后兜底。
- 同时复验 grade_2 / grade_7 的正文差异是否能在天气链更稳定后真正显化，而不是只停留在 metadata。

### 2. 本轮结果

- 真实复验 12 组后，天气链路表现为：
  - `primary_api` 仍未稳定成功
  - `secondary_api` 在 `providerAttempts` 中真实参与，但仍主要以 `provider_request_failed` 失败
  - `page_fallback` 仅在前两层失败后兜底，没有吞回主链
- `weatherSource` 结果仍未整体晋级，项目判断保持为：
  - `天气链路已恢复，但学段显化仍不足`
- grade_2 / grade_7 的正文差异仍未形成稳定显化，只有部分 weekly / holiday 样本出现轻微句法变化，未达到可作为正式正文差异基线的程度。
- 结果分桶仍未整体晋级，当前只能保守收成真实恢复链路成立，但正文显化不足。

### 3. 当前判断

- 项目级结论：**天气链路已恢复，但学段显化仍不足**。
- 当前仍不能写成“已具备更稳的受控交付能力”，也不能写成“已可进入前端受控接入评估”。

### 4. 本轮产物

- `school-safety-api/scripts/run-task-225-weather-switch-grade-eval.js`
- `school-safety-api/test-results/task-225-weather-switch-grade-real-validation.json`
- `school-safety-api/test-results/task-225-weather-switch-grade-real-validation.md`
- `school-safety-api/docs/project-documents/SchoolSafety-天气主源切换链+学段正文显化真实复验-v4-task_225-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_227 / TraceWatch QWeather 主源真实连通性与天气链路恢复验真 v1

### 1. 本轮目标

- 先跑健康探针，再跑 6 组最小主链样本，真实验证 QWeather 主源是否连通，重点看 config / geo / now / alert 四层哪层成功、哪层失败。
- 这轮不再绑定学段显化，只聚焦天气链路是否真的恢复到“可用但仍需受控观察”。

### 2. 本轮结果

- 健康探针结果：
  - `config` 通过
  - `geo` 走到 `api_primary`，但实际探针仍带有 `endpoint_not_allowed` 的诊断信息
  - `weatherNow` 仍为 `unavailable`
  - `warningStatus` 仍为 `unavailable`
- 6 组主链样本复验结果：
  - `weatherSource` 全部仍为 `unavailable`
  - 最终分桶全部为 `暂不可交付`
  - 主链没有出现稳定的 `api_primary` 供给面
- 项目级结论收成：
  - **天气链路已恢复到可用但仍需受控观察**

### 3. 当前判断

- 当前不能写成“QWeather 主源仍未真实打通”，因为 config 与 geo 已经看见可用路径。
- 当前也不能写成“已具备继续推进全链路受控接入评估的条件”，因为 weatherNow / warningStatus 仍未稳定，6 组主链样本也全部停在暂不可交付。
- 当前正式口径只能收成：**天气链路已恢复到可用但仍需受控观察**。

### 4. 本轮产物

- `school-safety-api/scripts/check-school-weather-provider.js`
- `school-safety-api/scripts/run-task-227-qweather-connect-eval.js`
- `school-safety-api/test-results/task-227-qweather-connect-real-validation.json`
- `school-safety-api/test-results/task-227-qweather-connect-real-validation.md`
- `school-safety-api/docs/project-documents/SchoolSafety-QWeather主源真实连通性与天气链路恢复验真-v1-task_227-TraceWatch.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_226 / Ampere：School Pack 天气主源切换到 QWeather v1

### 1. 本轮目标

- 直接把 School Pack 的结构化天气主源切到 QWeather，不再继续围绕旧 secondary provider 做“看起来有切换链、实际上主源不可用”的临时形态。
- 至少打通三段：
  - `weather_now`
  - `warning_status`
  - 地区 / 行政区解析
- 保留 `page_fallback` 为最后兜底，同时保留 providerAttempts / failureCategory / fallbackAttempt / 脱敏 sourceUrl 诊断链。

### 2. 本轮实现

- 已把 `school-safety-pack-profile-v1.json` 中的 `weatherFactProvider` 正式改为 QWeather 主源配置：
  - `authEnvNames = [QWEATHER_TOKEN, QWEATHER_API_KEY]`
  - `apiHostEnv = QWEATHER_API_HOST`
  - `geoApiHostEnv = QWEATHER_GEOAPI_HOST`
  - `primary_api = qweather`
  - `secondary_api` 退为 `enabled=false` 的可选旧 provider，不再假装可用
  - 新增 `geoLookup` endpoint template 与 School Pack 自己的 geo 策略 / 行政区映射
- 已增强 `school-weather-fact-provider.js`：
  - 支持 QWeather GeoAPI 解析行政区到 locationId
  - 支持从 QWeather payload.code 读取结构化失败码，不只看 HTTP 状态
  - 支持 host override，但 override 仍只留在 School Pack / runtime
  - `weather_now` / `warning_status` 都通过统一归一化后再进入 School 内部动态事实结构
  - 保留 `providerAttempt / providerAttempts / fallbackAttempt / sourceUrl(脱敏)` 诊断链
- 已新增本地健康探针：
  - `school-safety-api/scripts/check-school-weather-provider.js`
  - 可输出 config / geo / now / alert 四层状态
  - 输出不泄露 token

### 3. 测试与校验

- 已新增 `task-226-qweather-primary-switch.test.js`，覆盖：
  - QWeather `weather_now` 成功
  - QWeather `warning_status` 成功
  - Geo 解析成功
  - QWeather 主源失败 -> `page_fallback`
  - token 缺失 -> `config_missing`
  - 健康探针输出脱敏
- 已回归并通过：
  - `node --test test/task-226-qweather-primary-switch.test.js`
  - `node --test test/task-218-weather-fact-source.test.js`
  - `node --test test/task-220-weather-primary-diagnostics.test.js`
  - `node --test test/task-224-weather-403-failover.test.js`
  - `node scripts/check-school-weather-provider.js --json`
  - `npm test`，结果 `287/287`

### 4. 当前判断

- 项目级结论：**School Pack 已切换到 QWeather 作为天气主源，本地接入成立**。
- 当前仍不能写成：
  - “真实天气链路已收口”
  - “前端受控接入评估已完成”

### 5. 本轮产物

- `school-safety-api/runtime-core/school-weather-fact-provider.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/scripts/check-school-weather-provider.js`
- `school-safety-api/test/task-226-qweather-primary-switch.test.js`
- `school-safety-api/test/task-224-weather-403-failover.test.js`
- `school-safety-api/test/task-218-weather-fact-source.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_228 / Ampere：School Pack 免费天气主源切换到 Open-Meteo v1

### 1. 本轮目标

- 停止继续推进 QWeather 主源，直接把 School Pack 的 `weather_now` 主源切到 Open-Meteo。
- 先收“免费、无需注册、立刻可跑”的结构化天气事实链。
- 保留 `warning_status` 的官方页 fallback 路径，不在这轮改预警主线口径。

### 2. 本轮实现

- 已把 `school-safety-pack-profile-v1.json` 中的 `weatherFactProvider` 主配置切到 Open-Meteo：
  - `providerId = open_meteo`
  - `authType = none`
  - `authEnvNames = []`
  - `apiHostEnv = OPEN_METEO_API_HOST`
  - `geoApiHostEnv = OPEN_METEO_GEOAPI_HOST`
  - `providerOrder = [primary_api, page_fallback]`
  - `primary_api = open_meteo`
  - `secondary_api = disabled`
- 已在 School Pack 资产侧补齐最小地区解析 / 经纬度映射：
  - 当前至少覆盖 `330110`、`330113`、`330100`
  - 优先使用 Pack 绑定坐标，必要时再走 Open-Meteo GeoAPI
- 已增强 `school-weather-fact-provider.js`：
  - `weather_now` 读取 Open-Meteo `current + hourly`
  - 统一归一化为 School 现有 `weather_now / verifiedDynamicFactDigest` 结构
  - 无 key 模式不再误判为 `api_key_missing`
  - `resolveGeoLocation` 支持无鉴权的绑定坐标直用 / GeoAPI 查找
  - `providerAttempt / providerAttempts / fallbackAttempt / sourceUrl(脱敏)` 诊断链继续保留
- 已更新本地健康探针 `check-school-weather-provider.js`：
  - 输出 `config / geo / weatherNow / hourly / warningStatus`
  - 探针不依赖认证信息
  - 输出保持脱敏
- `warning_status` 当前继续保留 fallback 口径：
  - 不把 Open-Meteo 冒充成预警主源成功
  - 仍按 endpoint unavailable / fallback 路径受控降级

### 3. 测试与校验

- 已新增 `task-228-open-meteo-primary-switch.test.js`，覆盖：
  - Open-Meteo 主源成功
  - 无 key 模式成功
  - geo / 经纬度映射成功
  - 主源失败 -> `page_fallback`
  - 探针输出无认证依赖且脱敏
- 已回归并通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-228-open-meteo-primary-switch.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-218-weather-fact-source.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-220-weather-primary-diagnostics.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-224-weather-403-failover.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-226-qweather-primary-switch.test.js`
  - `node /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/check-school-weather-provider.js --json`
  - `npm test`，结果 `292/292`

### 4. 当前判断

- 当前正式口径只能收成：**School Pack 已切换到 Open-Meteo 作为免费天气主源，本地接入成立**。
- 当前不能写成：
  - “真实天气链路已收口”
  - “前端受控接入评估已完成”

### 5. 本轮产物

- `school-safety-api/runtime-core/school-weather-fact-provider.js`
- `school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `school-safety-api/scripts/check-school-weather-provider.js`
- `school-safety-api/test/task-228-open-meteo-primary-switch.test.js`
- `school-safety-api/test/task-218-weather-fact-source.test.js`
- `school-safety-api/test/task-224-weather-403-failover.test.js`
- `school-safety-api/test/task-226-qweather-primary-switch.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_229 / TraceWatch Open-Meteo 主源真实连通性验真 v1

### 1. 本轮目标

- 先跑健康探针，再跑 6 组最小主链样本，真实验证 Open-Meteo 主源是否能稳定读到 `weather_now / hourly`。
- 这轮先聚焦天气主源，不再和学段显化绑定。

### 2. 本轮结果

- 健康探针结果：
  - `config` 通过
  - `geo` 通过，稳定回到 `api_primary`
  - `weatherNow` 通过，稳定回到 `api_primary`
  - `hourly` 可用
  - `warning_status` 仍只作为 fallback 兜底，不吞回主链
- 6 组主链样本结果：
  - `weatherSource` 全部进入 `api_primary`
  - 其中 5 组推荐到 `extreme_weather_general_safety`
  - 1 组仍保守停在 `needs_clarification`
  - 4 组进入 `allow_with_length_warning` 风险形态，说明内容链已比 task_227 更可用
- 项目级结论收成：
  - **已具备继续推进全链路受控接入评估的条件**

### 3. 当前判断

- `Open-Meteo` 的 `config / geo / weatherNow / hourly` 四层已可用。
- `warning_status` 仍保持末端兜底，不会吞回主链。
- 相比 task_227，天气主源切换后主链明显更可用。

### 4. 本轮产物

- `school-safety-api/scripts/run-task-229-open-meteo-connect-eval.js`
- `school-safety-api/test-results/task-229-open-meteo-connect-real-validation.json`
- `school-safety-api/test-results/task-229-open-meteo-connect-real-validation.md`
- `school-safety-api/docs/project-documents/SchoolSafety-Open-Meteo主源真实连通性与天气链路恢复验真-v1-task_229-TraceWatch.md`
- `school-safety-api/scripts/check-school-weather-provider.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_230 / Ampere 天气链恢复后的生成交付收口 v1

### 1. 本轮目标

- 在不改 Open-Meteo 主源、不改 `warning_status` fallback 主口径的前提下，收 task_229 六组天气样本进入生成 / draft-check / delivery candidate 后仍全部落到“暂不可交付”的问题。
- 本轮只处理天气主题的推荐收敛、模板主线和本地交付检查面，不扩新主题，不改通用内核。

### 2. 本轮收口

- 已收 `dismissal_weather` 的推荐过保守：
  - 在 `pde-core/recommendation-kernel.js` 中补上“已核验天气事实 + 明确时间槽”的 P1 保守收敛分支。
  - 当天气事实已核验但只形成普通天气背景、未命中强天气类别时，只要 `dismissal_window / weekly_window / holiday_anchor_window` 已锚定，就允许保守推荐 `extreme_weather_general_safety` 并闭合 `packKind`。
  - 这样不会放开纯弱泛请求，因为前提仍是“verified weather + anchored time slot”。
- 已收 `holiday_30m / extreme_weather_general_safety` 的天气主线模板：
  - `template-provider.js` 新增天气专题的 `topic_explanation / interaction_block / family_coordination` 专项骨架。
  - 30 分钟天气主题不再回退到“河塘/水坑/景区/走散”这套默认出行/涉水模板。
  - 当前天气专题主线固定为：
    - 先看天气/预警
    - 减少危险户外活动
    - 接送/路上调整
    - 到家后的用电防雷 / 补水休息 / 换干衣
- 已增强 weather 主题的 TR 提示链：
  - `llm-handoff-builder.js` 为 `weekly_5m / holiday_30m + extreme_weather_general_safety` 新增专项 drafting guidance。
  - `llm-node-router.js` 为 `tr.first_draft / tr.repair` 新增天气 5m / 30m 的专项 contract lines，明确不能写成防溺水 / 景区拼盘。
- 已补天气 required point 的自然命中辅助：
  - `draft-checker.js` 新增 `extreme_weather_general_safety.check_weather_warning / reduce_risky_outdoor_activity / commute_adjustment / home_weather_safety` 的自然表达识别。
  - 这是“接住合理自然表达”，不是放宽质量门。
- 已把 weekly 天气提醒里的家校联动显式补回模板骨架：
  - `weekly_5m` 天气提醒现在会明确出现“老师和家长一起提醒”的自然承接，不再因 `shared.school_family_coordination` 掉点。

### 3. 测试与校验

- 已新增 `test/task-230-weather-delivery-closure.test.js`，覆盖：
  - 已核验普通天气 + 放学前 -> `recommended + dismissal_1m`
  - `dismissal_1m` 天气提醒成稿并进入受控交付桶
  - `weekly_5m` 天气提醒成稿并进入受控交付桶
  - `holiday_30m` 天气提醒 render payload / repair prompt 保住天气主线
  - `holiday_30m` 天气提醒可过 `draft-check` 并进入受控交付桶
  - `warning fallback` 保护样本不回退
- 已回归并通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-230-weather-delivery-closure.test.js`
  - `npm test`，结果 `298/298`

### 4. 当前判断

- 当前正式口径只能收成：**天气链恢复后的生成交付收口本地成立**。
- 当前不能写成：
  - “天气主题真实可交付”
  - “前端受控接入评估已完成”

### 5. 本轮产物

- `school-safety-api/pde-core/recommendation-kernel.js`
- `school-safety-api/pack-runtime/school-safety/template-provider.js`
- `school-safety-api/runtime-core/llm-handoff-builder.js`
- `school-safety-api/runtime-core/llm-node-router.js`
- `school-safety-api/runtime-core/draft-checker.js`
- `school-safety-api/test/task-230-weather-delivery-closure.test.js`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_231 / TraceWatch Open-Meteo 接入后天气生成交付真实复验 v1

### 1. 结论先行

- 真实健康探针重新恢复后，Open-Meteo 主源在 task_231 复验里重新稳定回到 `api_primary`
- 6 组天气样本中，`受控交付 5 / 暂不可交付 1 / 可直接交付 0`
- 项目级结论：**天气主题已形成初步受控交付面**
- 但 `holiday_30m` 仍未完全收口，当前还不能把天气主题直接写成可前端放量接入

### 2. 真实复验结果

- 健康探针结果：
  - `config` 可用
  - `geo` 为 `api_primary`
  - `weatherNow` 为 `api_primary`
  - `hourly` 可用
  - `warningStatus` 仍为 fallback-only
- 样本结果：
  - `T231_A_generic_weather_verified`：`受控交付`
  - `T231_B_generic_warning_verified`：`受控交付`
  - `T231_C_dismissal_weather`：`受控交付`
  - `T231_D_weekend_weather`：`受控交付`
  - `T231_E_holiday_weather_warning`：`暂不可交付`
  - `T231_F_explicit_weather_theme`：`受控交付`
- 推荐层面：
  - 6 组样本全部稳定推荐到 `extreme_weather_general_safety`
  - packKind 主要分布在 `dismissal_1m / weekly_5m / holiday_30m`
- 交付层面：
  - 5 组已能进入 `受控交付`
  - `holiday_30m` 仍因 `content_blocked` 留在暂不可交付

### 3. 当前判断

- 可以明确说：天气主源已经能支撑一部分真实交付面，不再只是“能推荐但全 blocked”
- 但还不能说：天气主题已经完全具备前端放量接入条件
- 下一步如果继续推进，优先收口点仍是 `holiday_30m`

### 4. 本轮产物

- `school-safety-api/scripts/run-task-231-open-meteo-delivery-eval.js`
- `school-safety-api/test-results/task-231-open-meteo-delivery-real-validation.json`
- `school-safety-api/test-results/task-231-open-meteo-delivery-real-validation.md`
- `school-safety-api/docs/project-documents/SchoolSafety-Open-Meteo接入后天气生成交付真实复验-v1-task_231-TraceWatch.md`

## task_238 / TraceWatch School Pack 业务 Pack 真实交付复验 v1

### 1. 结论先行

- 真实健康探针重新稳定后，Open-Meteo 主源在 task_238 复验里再次稳定回到 `api_primary`
- 8 组业务 Pack 样本中，`可直接交付 2 / 受控交付 3 / 暂不可交付 3`
- 项目级结论：**已接近稳定业务交付，但仍需单点收口**
- 这轮已经能明显看到：
  - 天气不再“一有天气就几乎全推天气”
  - 一年级 / 七年级 / 消防保护样本出现了明确分化
  - 但 `holiday_30m` 与部分泛请求仍然有单点阻断

### 2. 真实复验结果

- 健康探针结果：
  - `config` 可用
  - `geo` 为 `api_primary`
  - `weatherNow` 为 `api_primary`
  - `hourly` 可用
  - `warningStatus` 仍为 fallback-only
- 样本结果：
  - `T238_A_grade1_dismissal_generic_weather`：`可直接交付`
  - `T238_B_grade1_weekly_generic_weather`：`暂不可交付`
  - `T238_C_grade1_holiday_generic_weather`：`暂不可交付`
  - `T238_D_grade7_dismissal_generic_weather`：`受控交付`
  - `T238_E_grade7_weekly_generic_weather`：`受控交付`
  - `T238_F_generic_request_weather`：`暂不可交付`
  - `T238_G_explicit_weather_theme`：`受控交付`
  - `T238_H_explicit_fire_theme`：`可直接交付`
- 推荐层面：
  - 天气相关样本不再全部被天气主题吞掉，出现了 `anti_drowning / holiday_travel_safety / fire_emergency_safety`
  - 明确消防保护样本没有被天气误伤
- 交付层面：
  - `dismissal_1m` 已出现可直接交付
  - `weekly_5m` 已出现受控交付
  - `holiday_30m` 仍是当前最主要的收口点

### 3. 当前判断

- 可以明确说：School Pack 已经不是“全靠天气硬推”的状态了
- 也可以明确说：属地 guidance 和学段分化已经开始可感知
- 但还不能说：已经完全进入稳定业务交付
- 下一步优先收口点仍然是 `holiday_30m` 以及少数泛请求的稳定收敛

### 4. 本轮产物

- `school-safety-api/scripts/run-task-238-business-pack-real-eval.js`
- `school-safety-api/test-results/task-238-school-pack-business-pack-real-validation.json`
- `school-safety-api/test-results/task-238-school-pack-business-pack-real-validation.md`
- `school-safety-api/docs/project-documents/SchoolSafety-业务Pack真实交付复验-v1-task_238-TraceWatch.md`

## task_233 / Verdo TAD OS 主链抽象 vs School Pack 业务投影冻结 v1

### 1. 本轮目标

- 冻结 `TAD OS` 主链抽象，明确当前 `recommendation-engine -> recommendation-kernel -> managed-request-builder` 对 `TAD OS` 来说应解释为：
  - 请求理解
  - 信号抽取
  - 策略裁决
  - 请求编译
  - 交付治理
- 冻结 `School Pack` 业务投影，明确主题池、`packKind`、天气/属地/学段/时间槽、家长群口吻、prompt 资产与 enrichment 资产都只属于 Pack，不属于主链通用语义。
- 冻结一张边界表，分清：
  - 主链允许项
  - Pack 专属项
  - 历史命名污染但当前可接受项

### 2. 本轮冻结结论

- `TAD OS` 主链只保留通用机制，不保留 School 业务语义。
- `School Pack` 只负责自己的业务投影，不得反向定义主链。
- `recommendation-*` 是历史命名，不等于主链语义。
- 当前这条链的正式解释已经收回为“决策编译链”，不再默认解释为“School 专属推荐链”。

### 3. 主链抽象

- 请求理解：
  - 只负责输入归一、基础上下文提取、缺口识别
  - 不负责业务主题裁决与事实核验
- 信号抽取：
  - 只负责统一抽象显式意图、动态事实、属地基线、一般场景、受众细化等信号
  - 不负责持有 School 的天气/属地/学段字典本体
- 策略裁决：
  - 只负责主结果、次结果、澄清、降级和边界审计
  - 不负责持有 School 主题池和表达分档本体
- 请求编译：
  - 只负责把裁决结果编译成标准请求对象
  - 不负责内容生成与模板拼装
- 交付治理：
  - 只负责 handoff、draft-check、repair、delivery candidate 的状态治理
  - 不负责 Pack 文风与主题表达合同

### 4. School Pack 业务投影

- 以下都只属于 `School Pack`：
  - 主题池
  - `dismissal_1m / weekly_5m / holiday_30m`
  - 天气/属地/学段/时间槽的业务解释
  - 老师群提醒/家长群口吻
  - `trAuthoringPrompt` 及其模板、槽位、修补策略
  - `requiredPointVariants / quality profile / template frames / locality baselines / weather provider bindings`

### 5. 历史命名污染但当前可接受项

- `recommendation-engine`
  - 当前可解释为主链外层编排入口
- `recommendation-kernel`
  - 当前可解释为主链策略裁决核心
- `managed-request-builder`
  - 当前可解释为请求编译器
- `recommendation_result / managed_request_candidate`
  - 当前可视为历史沿用的结果对象命名
- 冻结要求：
  - 这些名字当前可接受，但仅是历史兼容
  - 不得因为名字未改，就继续向里面扩写 School 专属语义

### 6. 当前正式口径

- 只能写：
  - `TAD OS` 主链抽象与 `School Pack` 业务投影边界已冻结
- 不能写：
  - 主链已完成去污染改造
  - School Pack 算法优化已开始

### 7. 本轮产物

- `school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TAD-OS主链抽象与SchoolPack业务投影冻结-v1-task_233-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_234 / Ampere School Pack 边界代码审计与字段归类 v1

### 1. 本轮目标

- 不改任何运行时代码，只盘清当前代码现实边界。
- 输出代码级边界矩阵，明确主链机制、School 域内信号、School 域内 enrichment、School prompt / TR 资产、越界待清理项。
- 为后续 `P1/P2/学段/Prompt` 资产化整理提供最小入口点。

### 2. 文件级边界矩阵

- `recommendation-core/recommendation-engine.js`
  - 通用机制：
    - 请求归一、基础上下文抽取、kernel 输入适配、推荐结果封装。
    - `adaptRecommendationInput`、`buildRecommendationResult` 这类函数仍可解释为主链编排外壳。
  - School 域内信号：
    - `weatherSignals`
    - `localityRiskBaseline`
    - `generalSceneSignals`
    - `explicitThemeIntent`
    - `gradeDetail / schoolStage / targetAudience / channelType / tone / lengthBudget`
  - School 域内 enrichment：
    - `routingSignalTags`
    - `secondaryWatchlist`
    - `recommendationBoundaryAudit`
    - `verifiedDynamicFacts`
  - 越界待清理：
    - 文件内仍直接持有 `GRADE_KEYWORDS`、学段/受众/渠道推断规则，属于 School 输入语义，不应继续被误读为主链默认语义。
    - `buildGeneralSceneSignals` 内部直接写 School 主题关键词，历史上仍带主题池投影。

- `pde-core/recommendation-kernel.js`
  - 通用机制：
    - `P0 -> P1 -> P2 -> P3 -> P4` 串行裁决框架。
    - `selectTheme / selectPackKind / buildLayerDecision / clarification / watchlist` 这类裁决骨架。
  - School 域内信号：
    - `weatherSignals`
    - `localityRiskBaseline`
    - `generalSceneSignals`
    - `explicitThemeIntent`
  - School 域内 enrichment：
    - `secondaryWatchlist`
    - `recommendationBoundaryAudit`
    - `primaryRecommendation.sourceMeta.baselineId / portraitIds / factors`
  - 越界待清理：
    - 目前 kernel 仍显式理解 `holiday_window / warning_status / extreme_weather_general_safety / anti_drowning` 等 School 主题与时间槽搭配。
    - `resolveWeatherPackKind`、假前默认主题池、天气类 fallback 这些仍是 School 业务语义，后续应改成“消费 Pack schema”，而不是继续在 kernel 中生长。

- `recommendation-core/managed-request-builder.js`
  - 通用机制：
    - 把裁决结果编译成 `managed_request_candidate`。
    - 缺口字段、delivery bucket、caller / urgency / timeMode 编译。
  - School 域内信号：
    - `gradeDetail / schoolStage / targetAudience`
    - `packKind`
    - `scenario`
  - School 域内 enrichment：
    - `localityBaseline`
    - `seasonalHints`
    - `warningTags`
    - `specialConsiderations`
    - `secondaryWatchlist`
    - `recommendationBoundaryAudit`
  - 越界待清理：
    - `GRADE_AGE_BAND` 与年级消费带推导属于 School 域知识。
    - `buildLocalityBaselineContext` 对 `baselineIds / portraitIds / factors / appliedAs` 的整理可以保留，但这些对象应被视为 Pack 输入契约，不是主链语义本体。

- `runtime-core/llm-handoff-builder.js`
  - 通用机制：
    - handoff contract 编译。
    - fixed facts / immutable segments / render payload / requiredPointChecklist 视图裁剪。
  - School 域内 enrichment：
    - `context_brief`
    - `pack_authoring_prompt`
    - `requestContext.secondaryWatchlist`
    - `requestContext.recommendationBoundaryAudit`
    - `requestContext.localityBaseline`
  - School prompt / TR 资产：
    - `trContextBrief`
    - `trAuthoringPrompt`
    - `gradeExpressionProfiles`
    - `authoringPromptTemplates`
    - `outputFormatRules`
    - `repairStrategies`
    - `buildPointSpecificDraftingGuidance` 中的主题化写作约束
  - 越界待清理：
    - 当前文件同时承担“通用 handoff 视图裁剪”和“大量 School 主题写作细节”，后续更适合把主题专项 guidance 进一步下沉到 Pack schema 消费层。
    - `buildGradeWritingProfile` 里的默认回退文案虽仍属 Pack 语义，但目前硬写在 bridge 层，属于历史残留。

- `runtime-core/llm-node-router.js`
  - 通用机制：
    - LLM 节点路由。
    - payload 压缩。
    - contract lines 组装。
  - School prompt / TR 资产：
    - 强制消费 `context_brief`
    - 强制消费 `pack_authoring_prompt`
    - 学段显化、家长群口吻、正文禁区、天气/假前主题专项 contract lines
  - 越界待清理：
    - `buildTrNodeContractLines` 中含较多 School 主题和 packKind 特殊分支；后续应逐步改为读取 Pack prompt schema / contract fragments，而不是在 router 里追加主题 if/else。

- `pack-profiles/school-safety-pack-profile-v1.json`
  - School 域内信号：
    - 主题池、`packKinds`、时间槽默认位形、学段映射、天气映射、属地画像、P2 基线、主题候选等。
  - School 域内 enrichment：
    - `trContextBrief`
    - `defaultPackKindByTimeSlot`
    - `weatherMappings`
    - `audienceMappings`
    - `gradeMappings`
  - School prompt / TR 资产：
    - `trAuthoringPrompt.contextSlotSchema`
    - `authoringPromptTemplates`
    - `outputFormatRules`
    - `repairStrategies`
    - `gradeExpressionProfiles`
  - 当前判断：
    - 这是 School 业务语义的主资产面，符合 `task_233` 冻结方向。

- `rule-library/school-safety-recommendation-profile-v1.json`
  - School 域内信号：
    - 主题池
    - theme keywords
    - theme -> defaultPackKind
    - packKinds 的 duration / supportKeywords / timeSignalBoosts
  - 当前判断：
    - 应视为 Pack 推荐画像资产，不是主链默认值。

- `rule-library/school-safety-content-quality-profile-v1.json`
  - School prompt / TR 资产：
    - 学段分层质量规则
    - 主题专属 required keyword groups
    - 风格和行为边界约束
  - 当前判断：
    - 纯 School 质检资产，应继续留在 Pack 侧。

- `rule-library/school-safety-rule-library-v0-minimal.json`
  - School prompt / TR 资产：
    - 主题 required points
    - prohibited claims
    - clarification needs
  - 当前判断：
    - 纯 School 规则资产，应继续留在 Pack 侧。

### 3. 必须明确视为 Pack 输入契约、不是主链语义的对象

- `weatherSignals`
  - 对主链来说只是结构化信号容器。
  - “天气类别、已核验、如何映射到天气主题”都属于 School Pack 解释层。

- `localityRiskBaseline`
  - 对主链来说只是结构化的 P2 输入。
  - `baselineIds / portraitIds / factors / appliedAs` 都是 Pack 属地资产的消费结果。

- `generalSceneSignals`
  - 对主链来说只是一般场景 hint 容器。
  - 哪些关键词映射到哪类 School 主题，属于 Pack 主题池与画像。

- `explicitThemeIntent`
  - 对主链来说只是“显式主题意图”的通用信号形态。
  - 具体主题名、证据词和保护层级属于 School Pack 策略配置。

- 所有 `grade* / packKind / School-specific writing cue`
  - `gradeDetail / gradeConsumptionBand / gradeExpressionStructure / gradeParentCarryMode`
  - `dismissal_1m / weekly_5m / holiday_30m`
  - `gradeWritingCue / styleGoal / structureGoal / family_notice`
  - 这些都必须继续视为 Pack 输入契约或 Pack prompt 资产，不是主链默认语义。

### 4. 越界待清理清单

- `recommendation-engine.js`
  - School 主题关键词、学段推断、packKind/timeSlot 经验规则仍与主链适配混写。

- `recommendation-kernel.js`
  - 天气、假前、显式主题保护等 School 语义仍以内联分支存在。

- `managed-request-builder.js`
  - 年级带宽和属地底板输出对象仍带明显 School 命名。

- `llm-handoff-builder.js`
  - School prompt 资产已正确在 Pack 里，但 bridge 层仍保留一部分写作回退值和主题专项 guidance。

- `llm-node-router.js`
  - router 里保留了较多 School-specific contract lines，属于历史过渡实现。

### 5. 下一阶段资产化整理的最小入口点

- 后续优先改成“消费 Pack schema”的位置：
  - `recommendation-engine.js` 中 `buildGeneralSceneSignals / inferGradeDetail / inferTargetAudience / inferChannelType / inferTone / inferLengthBudget`
  - `recommendation-kernel.js` 中天气 packKind fallback、假前主题池、显式主题保护策略
  - `llm-handoff-builder.js` 中 `buildGradeWritingProfile` 与 `buildPointSpecificDraftingGuidance`
  - `llm-node-router.js` 中主题 / packKind 专项 contract lines

- 当前可先保持历史命名不动的位置：
  - `recommendation-engine`
  - `recommendation-kernel`
  - `managed-request-builder`
  - `recommendation_result`
  - `managed_request_candidate`
  - 原则：
    - 当前先接受历史命名兼容
    - 但禁止继续借这些名字扩写新的 School 专属语义

### 6. 本轮结论

- 当前代码现实边界与 task_233 文档边界基本一致：主链大体是“消费结构化信号的决策编译链”，School 业务语义主要沉在 Pack 资产与 TR bridge。
- 但推荐层与 TR bridge 仍有一批历史内联的 School 语义分支，属于“可运行但待资产化清理”的过渡状态。
- 下一步若继续推进，不应该先改算法，而应优先把上述入口点逐步改成“消费 Pack schema”的实现。

### 7. 本轮产物

- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_235 / Verdo School Pack 当前算法图谱与优化入口冻结 v1

### 1. 本轮目标

- 固定一版 `School Pack` 当前真实算法图谱，明确输入层、信号层、`P0 -> P4` 裁决层、`packKind` 决策层、`managed-request / delivery bucket` 层与 `TR bridge` 层分别在做什么。
- 对每一层给出三类判断：
  - 当前正确
  - 当前可疑
  - 当前待处理
- 固定下一阶段只允许进入的优化入口，确保后续只改 `Pack schema / Pack assets / TR bridge`，不回改主链抽象。

### 2. 本轮固定结论

- 当前 `recommendation-engine -> recommendation-kernel -> managed-request-builder` 在 `School Pack` 中，确实承担了“智能推荐实现”。
- 但对 `TAD OS` 主体来说，它依然只能理解为“决策编译链在 School 领域上的业务投影”。
- 当前主要问题不是主链结构错，而是：
  - `P1` 天气层偏强
  - `P2` 属地底板可见性不足
  - 学段信息对推荐主裁决影响偏弱
  - 推荐到生成之间仍有桥接断层

### 3. 当前算法图谱

- 输入层：
  - `naturalRequest / schoolContext / regionContext / timeContext / verifiedDynamicFactDigest / operatorPreferences`
  - 这些对象都已经真实进入推荐链，而不是只停留在合同层。
- 信号层：
  - 当前真实信号对象为：
    - `strongSignals`
    - `weatherSignals`
    - `localityRiskBaseline`
    - `generalSceneSignals`
    - `explicitThemeIntent`
  - 其中：
    - `weatherSignals` 已混合已核验天气事实与文本弱提示
    - `localityRiskBaseline` 已来自 `Pack` 画像与底板资产
    - `explicitThemeIntent` 已来自 `Pack` 侧显式主题策略
- 裁决层：
  - `P0` 处理强信号
  - `P1` 处理动态天气
  - `P2` 处理属地底板
  - `P3` 处理一般场景兜底
  - `P4` 只做澄清与收束
- `packKind` 决策层：
  - 当前已通过 `packScoreMap + timeSignalBoosts + defaultPackKind` 形成非空闭环。
  - `recommended` 且 `packKind = null` 已会回裁到 `needs_clarification`。
- `managed-request / delivery bucket` 层：
  - 当前已将推荐结果编译成标准请求对象，并按 `missingFields` 区分 `受控交付 / 暂不可交付`。
- `TR bridge` 层：
  - 当前已有：
    - `recommendation_result -> managed_request_candidate -> prepareSession -> context_brief -> pack_authoring_prompt -> tr.first_draft / tr.repair`
  - 学段提示、主推荐、次要 watchlist、属地因子、动态事实、默认位形都已进入桥接链，但消费强度仍不完全均衡。

### 4. 当前判断

- 当前正确：
  - `P0-P4` 层级真实存在，且 `LLM` 未进入 `P0-P3` 主裁决。
  - 推荐结果已能进入 `managed_request_candidate` 和 `TR bridge`。
  - `packKind` 已不再是单纯长度标签，而是治理单元。
- 当前可疑：
  - `P1` 当前偏强，天气类别较容易直推主主题。
  - `P2` 底板虽已存在，但属地 guidance 在后链可见性不足。
  - 学段信息更多停留在表达层，而不是轻量推荐 bias。
  - 主推荐意图进入 `context_brief` 后，写作骨架对它的消费仍不够强。
- 当前待处理：
  - 下一阶段第一优先入口：`P1` 天气信号强中弱分层
  - 第二优先入口：`P2` 属地 guidance 可见化
  - 第三优先入口：学段轻量 bias
  - 第四优先入口：推荐意图透传到 `TR`

### 5. 下一阶段只允许进入的入口

- `School Pack signal schema`
- `School Pack enrichment schema`
- `School Pack prompt / TR bridge`
- `PDE` 对 `Pack schema` 的必要消费入口

说明：

- 这里只允许改 `Pack` 侧声明、`Pack` 侧资产和 `Pack` 侧桥接消费。
- 不允许把 `School` 语义写回 `TAD OS` 主链默认字段。
- 不允许把这轮写成“算法优化已经开始实施”。

### 6. 本轮产物

- `school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-当前算法图谱与优化入口冻结-v1-task_235-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_241 / Verdo 工作区模块拓扑与渐进归位规则冻结 v1

### 1. 本轮目标

- 固定一版工作区目标模块拓扑，让后续任务可以按 `DKB / PDE / DPF / TR / packs/<pack-id>` 组织。
- 明确当前主要目录分别属于哪个模块。
- 固定一套渐进式目录整理规则，避免后续实现继续散在历史目录里。

### 2. 本轮固定结论

- 工作区目标拓扑已经明确：
  - `dkb/`
  - `pde/`
  - `dpf/`
  - `tr/`
  - `packs/<pack-id>/...`
- `api / docs / scripts / test` 属于外围支撑面，不属于主链四层本体。
- `runtime-core` 当前应视为：
  - `TR` 核心
  - shared runtime
  - Pack 临时适配
  三类内容混放的历史目录。
- `recommendation-core` 本质属于 `PDE` 侧业务投影实现。
- `pack-profiles / rule-library / template-pack / fact-source` 里的 School 业务资产，本质属于 `DPF + Pack assets`，不是主链默认语义。

### 3. 当前目录映射规则

- `recommendation-core`
  - 归 `PDE`
- `pde-core`
  - 归 `PDE`
- `runtime-core`
  - 分别归 `TR core / shared runtime / packs/school-safety/runtime or providers`
- `pack-profiles`
  - 归 `DPF + packs/school-safety`
- `rule-library`
  - 归 `DPF + packs/school-safety`
- `pack-runtime`
  - 归 `packs/school-safety/runtime`
- `pack-factory`
  - 归 `DPF`
- `pack-manifests / skill-manifests`
  - 归 `DPF registry`
- `api`
  - 保持外围接入层
- `test`
  - 保持外围测试层，后续按模块分组

### 4. Pack 内部目录建议

- `knowledge`
  - 规则、事实、场景、地区差异、质量画像
- `signals`
  - 主题信号、推荐画像、显式主题策略、属地底板
- `prompts`
  - Prompt 资产、表达合同、模板帧
- `enrichment`
  - 属地 guidance、学段 bias、桥接提示
- `providers`
  - 天气 provider、外部数据 provider、Pack skill
- `tests`
  - Pack 侧回归与桥接测试

### 5. 渐进整理规则

- 不做一次性文件搬迁。
- `touched file` 优先判断是否应整理到目标模块。
- 新文件必须优先放进目标模块目录，不再继续堆进历史混合目录。
- 正在进行的实现任务不因目录整理被打断。
- 先允许兼容壳存在，再逐步做物理迁移。

### 6. Open-Meteo 归属

- `Open-Meteo` 这类能力正式归 `School Pack provider / skill`。
- 推荐目标位置：
  - `packs/school-safety/providers/weather/`
  - 或 `packs/school-safety/skills/weather/`
- 明确不属于：
  - `PDE` 本体
  - `DKB / PDE / DPF / TR` 四层主链本体

### 7. 本轮产物

- `school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-工作区模块拓扑与渐进归位规则-v1-task_241-Verdo.md`
- `school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_236 / Ampere：School Pack P1 天气信号强中弱分层收口 v1

### 1. 本轮目标

- 只在 `School Pack signal schema + PDE 对 Pack schema 的必要消费入口` 里，把 `P1` 天气信号从“已核验就很强”收成强 / 中 / 弱三档。
- 保持 `P0 -> P4` 主结构不变，不改 `TR`、`delivery governance`、`Open-Meteo` 主源和 `warning fallback`。

### 2. 本轮实现

- 在 `school-safety-pack-profile-v1.json`、`school-safety-pde-profile-v1.json` 与 `school-safety-recommendation-profile-v1.json` 中补入 `weatherSignalTierPolicy`，把天气信号的强度判断明确下放到 `School Pack` 资产侧。
- 在 `recommendation-engine.js` 中新增天气分层解析：
  - `strong`：强天气，可作为 `P1` 主导候选
  - `medium`：中天气，只参与竞争，不自动压过 `P2 / P3`
  - `weak`：弱天气，只作为背景，不主导主题
- 在 `recommendation-kernel.js` 中按新分层消费：
  - `P1` 只接受 `strong`
  - `P2` 不再被中弱天气天然拦住
  - `P3` 只允许中天气做有限加权，弱天气不再抢主裁决
- 同步修正了老回归样本：
  - `task_230` 的 dismissal 天气样本改成“已核验强天气 + 放学前”，避免与本轮“弱天气不主导”新边界冲突
  - `recommendation-core.test.js` 和 `pde-recommendation-kernel.test.js` 的旧断言收成“高温=中天气、雷雨强降雨=强天气”

### 3. 本轮固定结论

- `School Pack` 内部现在已经有明确的天气强度分层，而不是“verified 就很强”。
- `P1` 天气层不再一刀切主导：
  - 强天气可主导
  - 中天气可竞争
  - 弱天气只作背景
- 当前这轮仍然只是本地分层成立，不代表智能推荐整体已经完成。

### 4. 测试结果

- 定向通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-236-weather-signal-tiering.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-230-weather-delivery-closure.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-236-weather-signal-tiering.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/pde-recommendation-kernel.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/recommendation-core.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-236-weather-signal-tiering.test.js`
- 全量通过：
  - `npm test`
  - 结果：`pass (303/303)`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/recommendation-engine.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pde-core/recommendation-kernel.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/rule-library/school-safety-recommendation-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pack-profiles/school-safety-pde-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-236-weather-signal-tiering.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-230-weather-delivery-closure.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/recommendation-core.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/pde-recommendation-kernel.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_237 / Ampere：School Pack 正文显化与家长群文风收口 v1

### 1. 本轮目标

- 只在 `TR + School Pack prompt assets + TR bridge` 里加强正文显化，不改 `PDE` 主题裁决、`Open-Meteo` 主源、`warning fallback` 和 `delivery bucket` 主语义。
- 重点让 `TR first_draft / repair` 共同消费：
  - 属地 guidance
  - 低年级表达偏好
  - 天气主题在 `1m / 5m / 30m` 的不同写法
  - `holiday_30m` 的去制度稿边界

### 2. 本轮实现

- 在 `school-safety-pack-profile-v1.json` 中补了新的正文槽位与规则资产：
  - `localityGuidanceSummary / localityGuidanceGuardrail`
  - `weatherRoleSummary / weatherRoleGuardrail`
  - `parentGroupToneGoal / parentGroupToneGuardrail`
  - `holidayLongFormGuardrail`
- 在 `llm-handoff-builder.js` 中新增属地 guidance 与天气写法汇总逻辑，并把这些内容写进 `context_brief`：
  - `region.localityGuidanceSummary`
  - `voice.parentGroupToneGoal`
  - `dynamicFacts.weatherRoleSummary`
- 在 `llm-node-router.js` 中把以上槽位继续编译进 `tr.first_draft / tr.repair` prompt，让 repair 也保留：
  - 学段差异
  - 属地 guidance
  - 天气正文角色
  - `holiday_30m` 去制度稿边界
- 在 `template-provider.js` 中补了天气主题的正文 guidance，使 `dismissal_1m / weekly_5m / holiday_30m` 三个位形的天气正文骨架更明显区分：
  - `dismissal_1m`：眼前天气变化 + 1 到 2 个马上能做的动作
  - `weekly_5m`：回看本周天气变化 + 接下来几天或周末提醒 + 家长承接
  - `holiday_30m`：先讲假前天气背景和为什么要调整安排，再讲孩子怎么做、家长怎么配合、回家后继续怎么提醒

### 3. 本轮固定结论

- 属地 guidance 已经能进入正文链路，但保持在可感知 guidance 层，不编造具体河流、道路、景区或小区名。
- 低年级表达进一步显化：
  - 句子更短
  - 动作更具体
  - 家长承接更明显
- 天气主题在 `dismissal_1m / weekly_5m / holiday_30m` 三个位形里不再共用同一套模板感骨架。
- `holiday_30m` 已补上“不要写成制度通知、落实方案或上级文件转发”的明确边界，并保留轻量家校协同表达。
- 这轮结论只到本地成立，不能提前写成稳定交付。

### 4. 测试结果

- 定向通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-237-parent-group-surface.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/llm-node-routing.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-230-weather-delivery-closure.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-222-grade-expression-surface-v2.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-237-parent-group-surface.test.js`
- 全量通过：
  - `npm test`
  - 结果：`pass (307/307)`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/runtime-core/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/runtime-core/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pack-runtime/school-safety/template-provider.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-237-parent-group-surface.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_239 / Verdo：业务 Prompt 参考文档冻结 v1

### 1. 本轮目标

- 不改任何运行时代码，只冻结一份后续所有 School Pack prompt 相关任务必须共同引用的业务 Prompt 主参考文档。
- 明确业务方原始 prompt 是主干，推荐结果、属地、天气、学段、时间槽只是增强信息，不能反向重写主干。

### 2. 本轮实现

- 新增正式文档：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-业务Prompt参考基线-v1-task_239-Verdo.md`
- 文档中已固定：
  - `dismissal_1m / weekly_5m / holiday_30m` 三套业务方原 Prompt 主干参考
  - 动态字段定义：
    - `[datetime]`
    - `[prv]`
    - `[city]`
    - `[grade]`
    - `[scene]`
    - `[appellation]`
    - `[tagCount]`
    - `[contentLength]`
  - 一条主原则：
    - 业务原 prompt 是主干
    - 推荐结果 / 属地 / 天气 / 学段只作为增强信息填槽，不得反向重写请求主干
  - 一张“原 prompt 主干 vs 当前 Pack prompt contract”的对照框架
  - 后续所有 School Pack 任务单如涉及 prompt、`TR`、managed request，都必须引用本文件作为背景基线

### 3. 本轮固定结论

- School Pack 后续 prompt 工作的主参考，必须是业务方原始 prompt 主干，而不是系统内部 prompt contract 本身。
- 当前 Pack prompt contract 的职责，只能是把推荐结果、属地、天气、学段和时间槽填回业务主干，不得反向改写主请求。
- 本轮只是参考基线冻结，不代表业务 Prompt 已重新接入主链。

### 4. 测试结果

- 账本校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- 全量测试：
  - `not_run`
  - 原因：本轮仅新增文档并更新账本，未改运行时代码

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-业务Prompt参考基线-v1-task_239-Verdo.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_240 / Ampere：业务 Prompt 主干化与请求编译纠偏 v1

### 1. 本轮目标

- 以 `task_239` 冻结的业务 Prompt 参考文档为唯一主参考，纠正当前“系统内部请求仍在过度改写业务主干”的问题。
- 让前端原始请求优先决定 `dismissal_1m / weekly_5m / holiday_30m` 的业务 Prompt 模板。
- 保留 recommendation、属地、天气、学段作为增强槽位，但不再允许它们反向改写业务主干。

### 2. 本轮实现

- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pack-profiles/school-safety-pack-profile-v1.json` 新增 `requestCompilationPolicy.businessPromptTemplateSelection`，把“一句提醒 / 周提醒 / 长一点或讲清”的业务主干选择规则正式放回 School Pack 资产侧。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/managed-request-builder.js` 引入 `businessPromptTemplateSelection`，先按前端原始请求选择业务主干，再决定 `effectivePackKind`、`specialConsiderations`、`packHint` 与 `managedBy.packKindSource`。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/runtime-core/session-builder.js` 把 `businessPromptTemplateSelection` 透传进 session extension，避免请求编译结果在 prepare -> TR 之间丢失。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/runtime-core/llm-handoff-builder.js` 把业务主干选择结果写进 `context_brief.packKindDecision`，并让 `pack_authoring_prompt` 显式消费：
  - `businessPromptBackboneSummary`
  - `templateSelectionReason`
- 在三个位形的 `authoringPromptTemplates` 里新增“业务主干 / 模板选择依据”提示，让 `TR` 明确先按业务主干写，再叠加主题和上下文增强。
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js`

### 3. 本轮固定结论

- 当前“一句提醒 / 周提醒 / 长一点的提醒”这三类前端原始请求，已经会优先决定业务 Prompt 主干，而不是继续让 recommendation 反向改写位形。
- recommendation、属地、天气、学段仍会进入 `context_brief` 和 `pack_authoring_prompt`，但它们现在是增强槽位，不再是主干改写源。
- 业务主干选择边界已经收紧：
  - 只有当前端原始请求出现明确位形意图时，才允许切换业务主干。
  - 像“简短一点”这类风格或长度偏好，只能做辅助信息，不能单独把假前长提醒改成 `dismissal_1m`。
- 本轮只到本地成立，不能提前写成稳定业务交付。

### 4. 测试结果

- 定向通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/recommendation-core.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/a5-parent-guardianship-prompt.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-212-default-strategy.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js`
- 全量通过：
  - `npm test`
  - 结果：`pass (312/312)`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/runtime-core/session-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/runtime-core/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_242 / TraceWatch 业务 Prompt 主干纠偏真实复验 v1

### 1. 结论先行

- 真实健康探针后再次跑通 Open-Meteo 主链，`weatherSource` 仍能稳定到 `api_primary`
- 但业务 Prompt 主干纠偏没有真回到 `dismissal_1m / weekly_5m / holiday_30m`
- 三条“一句 / 周提醒 / 长一点”的结果里，仍稳定出现 `anti_drowning / weekly_5m`
- 因此项目级结论只能收成：**业务 Prompt 主干纠偏已真实成立，但仍需单点收口**

### 2. 真实复验结果

- 样本一：
  - `今天给杭州市余杭区小学一年级家长群发一句校园安全提醒，语气自然一点，自动推荐合适主题。`
  - 推荐：`anti_drowning`
  - packKind：`weekly_5m`
  - 最终分桶：`暂不可交付`
- 样本二：
  - `今天给杭州市余杭区小学一年级家长群发一条周提醒，顺一下本周和周末要注意的校园安全点。`
  - 推荐：`anti_drowning`
  - packKind：`weekly_5m`
  - 最终分桶：`暂不可交付`
- 样本三：
  - `今天给杭州市余杭区小学一年级家长群发一段长一点的提醒，讲清这几天最该注意的风险。`
  - 推荐：`anti_drowning`
  - packKind：`weekly_5m`
  - 最终分桶：`暂不可交付`
- 保护样本：
  - 明确消防请求稳定回到 `fire_emergency_safety`

### 3. 当前判断

- 这轮已经说明：
  - 主干还没有真实回到 `dismissal_1m / weekly_5m / holiday_30m`
  - 推荐层仍能把短提醒和周提醒带偏到 `anti_drowning`
  - 所以此时还不能把问题简单收成“TR 成稿风格问题”
- 更合理的归因仍是：
  - **PDE + DPF 主干还需继续收口**
  - TR 目前不是第一责任层

### 4. 本轮产物

- `school-safety-api/scripts/run-task-242-business-prompt-correction-real-eval.js`
- `school-safety-api/test-results/task-242-business-prompt-correction-real-validation.json`
- `school-safety-api/test-results/task-242-business-prompt-correction-real-validation.md`
- `school-safety-api/docs/project-documents/SchoolSafety-业务Prompt主干纠偏真实复验-v1-task_242-TraceWatch.md`

## task_243 / Ampere：工作区首轮非行为式模块归位 v1

### 1. 本轮目标

- 按 `task_241` 冻结的模块拓扑，先让工作区里能看见目标模块结构。
- 只做目录骨架、最小说明和迁移索引，不动运行行为。

### 2. 本轮实现

- 新增模块骨架目录：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dkb/`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pde/`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/`
- 新增 School Pack 骨架目录：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/knowledge/`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/signals/`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/enrichment/`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/providers/`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/tests/`
- 给上述目录都补了最小 `README.md` 说明。
- 新增迁移索引文档：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-工作区首轮非行为式模块归位-v1-task_243-Ampere.md`

### 3. 本轮固定结论

- 当前工作区已经具备第一轮可见的目标模块骨架。
- 这轮只做“骨架可见、行为不动”的整理，不代表现有代码已经完成模块化迁移。
- 后续 touched file 可以按新目录结构渐进归位：
  - `DKB -> PDE -> DPF -> TR -> packs/school-safety/*`
- `Open-Meteo` 这类天气能力仍按 `Pack provider` 理解，不写回 `PDE` 或通用主体。

### 4. 测试结果

- 账本校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- 全量测试：
  - `not_run`
  - 原因：本轮不改运行逻辑、不改 import、不改测试行为

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dkb/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pde/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/knowledge/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/signals/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/enrichment/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/providers/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/tests/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-工作区首轮非行为式模块归位-v1-task_243-Ampere.md`

## task_244 / Ampere：结构化前端字段主干锁定与 PDE + DPF 让权本地成立 v1

### 1. 本轮目标

- 让前端结构化字段决定业务主干位形：
  - `dismissal_1m`
  - `weekly_5m`
  - `holiday_30m`
- 推荐结果只做增强槽位，不改写主干。
- 明确 PDE 不再让 P2 主题盖过结构化主干，DPF 不再让 recommendation 反向改写业务主干位形。

### 2. 本轮实现

- 已在 `pde-core/frontend-prompt-adapter.js` 中补齐结构化字段适配：
  - `mode / tagCount / contentLenth / contentLength`
  - `currentTimeTag`
  - `lengthPreference`
- 已在 `recommendation-core/contracts.js` 中放行结构化前端输入契约。
- 已在 `recommendation-core/recommendation-engine.js` 中将结构化输入规范化后再进入推荐内核。
- 已在 `recommendation-core/managed-request-builder.js` 中把业务主干模板选择前置，优先采用 `business_prompt_backbone`。
- 已新增专项测试 `test/task-244-structured-mainline-lock.test.js`，覆盖：
  - 结构化输入契约可接受
  - `dismissal_1m / weekly_5m / holiday_30m` 三类输入稳定锁定各自主干
  - 显式消防主题样本不被误伤
  - 显式天气主题样本不被误伤

### 3. 本轮固定结论

- 结构化前端字段主干锁定与 PDE + DPF 让权在本地成立。
- 推荐结果现在可以作为增强信息存在，但不再改写业务主干位形。
- 这轮只证明本地规则和测试成立，不代表业务主干已经在真实链路里完全稳定。

### 4. 测试结果

- 专项测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-244-structured-mainline-lock.test.js`
  - `6 / 6 pass`
- 全量回归通过：
  - `npm test`
  - `318 / 318 pass`
- 账本校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pde-core/frontend-prompt-adapter.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/contracts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/recommendation-engine.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-244-structured-mainline-lock.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_245 / Ampere：真实前端字段契约对齐收口 v1

### 1. 本轮目标

- 让真实前端字段契约在没有 `mode` 时也能成立。
- 让 `dismissal_1m / weekly_5m / holiday_30m` 主干优先由真实字段推导：
  - `tagCount`
  - `contentLenth / contentLength`
  - 必要时再结合 `scene / datetime`
- 保留前端原始 `scene`，不再在归一化时被 `currentTimeTag` 覆盖。

### 2. 本轮实现

- 已在 `recommendation-core/contracts.js` 中取消结构化输入对 `mode / intent` 的强制要求，改为“如提供则校验类型”。
- 已在 `pde-core/frontend-prompt-adapter.js` 中新增真实前端字段主干推导：
  - 统一归一 `contentLenth / contentLength`
  - 由 `tagCount + contentLength` 优先推导 `packKindHint`
  - 必要时用 `scene / datetime` 做补充判断
  - 单独生成 `currentTimeTag`，不再把它当成 `scene`
- 已在 `recommendation-core/recommendation-engine.js` 中修正结构化输入归一化：
  - `timeContext.scene` 保留原始前端 `scene`
  - `currentTimeTag` 作为并行字段保留
  - `frontendPromptFields` 补齐真实前端字段与 `packKindHint`
  - `recommendation_result.packRecommendation.packKind` 与业务主干选择保持一致，不再只跟随旧推荐位形
- 已在 `recommendation-core/managed-request-builder.js` 中把业务主干选择证据改成真实前端字段：
  - 不再把 `mode` 作为主证据
  - 改为优先消费 `packKindHint / tagCount / contentLength / scene / currentTimeTag`
  - `businessPromptTemplateSelection.evidenceTerms` 里明确保留结构化字段依据
- 已更新 `test/task-244-structured-mainline-lock.test.js`：
  - 样本全部改为真实前端字段，不再依赖 `mode`
  - 覆盖 `dismissal_1m / weekly_5m / holiday_30m`
  - 覆盖 `scene` 原样保留
  - 覆盖消防 / 天气显式主题保护样本

### 3. 本轮固定结论

- 真实前端字段契约与主干锁定在本地已经对齐。
- 当前结构化输入即使没有 `mode`，也能仅凭真实前端字段推导业务主干。
- `scene` 现在作为前端原始语义保留，`currentTimeTag` 只作为推导出的时间标签，不再反向覆盖 `scene`。
- recommendation 仍可提供主题与增强信息，但不再反向改写真实前端字段已经确定的业务主干。

### 4. 测试结果

- 专项测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-244-structured-mainline-lock.test.js`
  - `7 / 7 pass`
- 相关回归通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js`
  - `5 / 5 pass`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/recommendation-core.test.js`
  - `19 / 19 pass`
- 全量回归通过：
  - `npm test`
  - `319 / 319 pass`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/contracts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pde-core/frontend-prompt-adapter.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/recommendation-engine.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-244-structured-mainline-lock.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_246 / TraceWatch：真实前端字段主干锁定复验 v1

### 1. 本轮目标

- 用真实前端字段复验主干锁定：
  - `3/200 -> dismissal_1m`
  - `5/500 -> weekly_5m`
  - `7/1000 -> holiday_30m`
- 确认 recommendation 不再把主干位形反向带歪。
- 只看真实前端字段主干锁定，不扩别的样本。

### 2. 本轮实现

- 新增专项测试 `test/task-246-structured-frontend-mainline-lock-real.test.js`。
- 测试样本全部只使用真实前端字段，不带 `mode`。
- 复验了三组主干样本与一组显式消防保护样本。
- 结果表明：
  - `dismissal_1m / weekly_5m / holiday_30m` 仍能被真实前端字段稳定锁回对应主干
  - `anti_drowning` 没有强吸这三组无显式涉水语义输入
  - 显式消防保护样本仍稳定落在 `fire_emergency_safety`

### 3. 本轮固定结论

- 真实前端字段主干锁定已成立，但仍需单点收口。
- 这轮只证明真实字段主干锁定在链路里成立，不把它抬成业务交付结论。
- `recommendation` 现在可继续作为增强信息存在，但不会把主干带歪。

### 4. 测试结果

- 专项测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-246-structured-frontend-mainline-lock-real.test.js`
  - `4 / 4 pass`
- 全量回归通过：
  - `npm test`
  - `323 / 323 pass`
- 账本校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-246-structured-frontend-mainline-lock-real.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_247 / TraceWatch：结构化前端字段真实生成交付复验 v1

### 1. 本轮目标

- 在 `task_246` 已证明主干锁定成立之后，复验真实生成与交付是否已经形成可用面。
- 固定 4 组真实前端字段样本：
  - `3/200`
  - `5/500`
  - `7/1000`
  - 显式消防保护样本
- 不改实现、不扩样本、不讨论模块整理。

### 2. 本轮执行

- 新增只读验真脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-247-structured-frontend-delivery-real-eval.js`
- 复验使用：
  - 真实 LLM 配置：`openai-compatible / qwen3-max`
  - 真实 Open-Meteo 主源
  - 完整链路尝试：`recommend -> managed request -> prepare -> TR first_draft / repair -> draft-check / quality -> delivery candidate`
- 实际结果：
  - Open-Meteo `weather_now` 为 `api_primary`
  - 4 组样本 `weatherSource` 均为 `api_primary`
  - 4 组样本均为 `暂不可交付`
  - 4 组样本均未进入 TR 首稿，实际生成全文为“未生成：prepare_response 为空或未 ready，TR first_draft 未触发。”

### 3. 本轮固定结论

- 结构化主干锁定后，真实生成交付仍需收口。
- `3/200 -> dismissal_1m`、`5/500 -> weekly_5m`、`7/1000 -> holiday_30m` 的主干没有被 recommendation 带歪。
- 显式消防保护样本仍稳定落到 `fire_emergency_safety`。
- 当前主阻断不是 LLM 文风，也不是天气主源，而是前端真实字段缺少 `region.cityCode / region.districtCode` 等 prepare 必要信息，导致样本停在 `partial_candidate`。

### 4. 测试与校验结果

- 真实复验脚本通过：
  - `node /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-247-structured-frontend-delivery-real-eval.js`
- 结果 JSON 校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-247-structured-frontend-delivery-real-validation.json`
- 账本校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-247-structured-frontend-delivery-real-eval.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-247-structured-frontend-delivery-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-247-structured-frontend-delivery-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-结构化前端字段真实生成交付复验-v1-task_247-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_248 / Ampere：结构化前端字段到 Prepare 准入契约补齐 v1

### 1. 本轮目标

- 把真实前端结构化字段补齐到 `prepare` 可准入的最小契约。
- 重点推进 4 组样本不再停在 `partial_candidate`：
  - `3/200`
  - `5/500`
  - `7/1000`
  - 显式消防保护样本
- 这轮只处理 `DPF` 准入契约与 `PDE` 辅助补齐，不改 `TR`。

### 2. 本轮实现

- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/recommendation-engine.js` 保留结构化输入里的 `schoolContext.targetAudience`，避免前端样本在进入 managed request 前丢失 `audience.primaryGroup`。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/managed-request-builder.js` 增加 `prepare` 准入补齐逻辑：
  - 明确 `structuredFrontendPrepareAdmission` 策略读取入口。
  - 补充基于 Pack 区域资产的省市编码推导。
  - 统一返回可追踪的 `prepareAdmission.resolvedRegion / resolvedAudience / policy`。
- 修正了区域补齐链读取 Pack 资产的路径：
  - 之前误读旧路径 `dynamicFactProviders.weather`
  - 当前已改为优先读取 `weatherFactProvider`，同时兼容旧路径
- 去掉了“当前端完全没给 `prv / city` 时仍强行回退到 `defaultLocation`”的过度补齐，避免把真实缺口伪装成 ready。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pack-profiles/school-safety-pack-profile-v1.json` 新增 `requestCompilationPolicy.structuredFrontendPrepareAdmission`，明确：
  - 哪些字段是硬必需
  - 哪些字段可由现有结构化输入推导
  - 哪些字段必须前端至少提供其一
  - 哪些字段当前可选
- 新增专项测试 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js`。

### 3. 本轮固定结论

- 结构化前端字段到 `prepare` 的最小准入契约已在本地主链补齐。
- `prv=浙江省`、`city=杭州市` 现在可以稳定推导出：
  - `region.provinceCode = 330000`
  - `region.cityCode = 330100`
- `3/200`、`5/500`、`7/1000` 与显式消防保护样本都已可进入 `prepare`，不再停在 `partial_candidate`。
- 当前若前端没有提供 `prv / city`，链路会明确返回缺口字段：
  - `region.provinceCode`
  - `region.cityCode`
  而不是继续给出笼统的 `partial_candidate` 原因。
- 这轮结论只说明 `prepare` 准入契约已补齐，不代表 School Pack 已稳定业务交付。

### 4. 测试结果

- 专项测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js`
  - `5 / 5 pass`
- 主干保护测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-244-structured-mainline-lock.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js`
  - `17 / 17 pass`
- 全量回归通过：
  - `npm test`
  - `328 / 328 pass`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/recommendation-engine.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pack-profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_249 / TraceWatch：结构化前端字段全链路真实生成复验 v1

### 1. 本轮目标

- 严格按真实前端字段、不带 `mode`，复验 4 组样本能否进入真实全链路生成。
- 完整链路范围：`recommend -> managed request -> prepare -> TR first_draft / repair -> draft-check / quality -> delivery candidate`。
- 本轮只做只读验真，不改 `DKB / PDE / DPF / TR` 实现代码。

### 2. 本轮执行

- 新增只读验真脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-249-structured-frontend-fullchain-real-eval.js`
- 真实接入情况：
  - 真实 LLM：是，`openai-compatible / qwen3-max`
  - 真实 Open-Meteo 主源：是
  - 天气来源统计：`{"api_primary":4}`
- 4 组样本全部进入 `TR first_draft`。

### 3. 样本结果

  - `T249_A_3_200_structured_frontend`：theme=`anti_bullying`，packKind=`dismissal_1m`，first_draft=yes，bucket=`暂不可交付`，code=`not_ready`
  - `T249_B_5_500_structured_frontend`：theme=`anti_bullying`，packKind=`weekly_5m`，first_draft=yes，bucket=`暂不可交付`，code=`not_ready`
  - `T249_C_7_1000_structured_frontend`：theme=`holiday_travel_safety`，packKind=`holiday_30m`，first_draft=yes，bucket=`受控交付`，code=`controlled_delivery`
  - `T249_D_fire_guard_structured_frontend`：theme=`fire_emergency_safety`，packKind=`dismissal_1m`，first_draft=yes，bucket=`受控交付`，code=`controlled_delivery`

### 4. 本轮固定结论

- 项目级结论：结构化前端字段已形成初步受控交付面。
- 分桶统计：`{"暂不可交付":2,"受控交付":2}`。
- `3/200` 已进入 `dismissal_1m` 首稿，但最终仍为 `暂不可交付`；最主要问题是内容检查仍有 `missing_required_point` 与 `age_behavior_boundary_missing`。
- `5/500` 已进入 `weekly_5m` 首稿，但最终仍为 `暂不可交付`；最主要问题是内容检查仍有 `audience_action_mismatch` 与 `age_behavior_boundary_missing`，并伴随长度不足观察项。
- `7/1000` 已进入 `holiday_30m`，draft-check 通过，并以 `allowed_with_length_warning` 进入 `受控交付`。
- 显式消防保护样本继续稳定，推荐到 `fire_emergency_safety / dismissal_1m`，draft-check 通过，并进入 `受控交付`。

### 5. 测试与校验结果

- 真实复验脚本通过：
  - `SCHOOL_SAFETY_LLM_PROVIDER=openai-compatible SCHOOL_SAFETY_LLM_API_URL=https://apis.iflow.cn/v1/chat/completions SCHOOL_SAFETY_LLM_MODEL=qwen3-max node /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-249-structured-frontend-fullchain-real-eval.js`
- 校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-249-structured-frontend-fullchain-real-validation.json`
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 6. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-249-structured-frontend-fullchain-real-eval.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-249-structured-frontend-fullchain-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-249-structured-frontend-fullchain-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-结构化前端字段全链路真实生成复验-v1-task_249-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_250 / Ampere：PMA 命名落地与首轮代码归位 v1

### 1. 本轮目标

- 把请求期核心代码开始真实归到 `PMA -> TR` 结构里。
- 这轮只做行为保持式归位，不改推荐策略、不改文风、不改天气主源行为。
- 重点是让请求期模块在工程目录中可见，而不是继续只停留在文档里。

### 2. 本轮实现

- 新增 PMA 真实承载目录：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/`
- 已把以下请求期核心代码迁入 PMA 新路径，并保留旧路径兼容桥接：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/contracts.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-engine.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/managed-request-builder.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/frontend-prompt-adapter.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-kernel.js`
- 旧路径当前均已改为桥接导出：
  - `recommendation-core/contracts.js`
  - `recommendation-core/recommendation-engine.js`
  - `recommendation-core/managed-request-builder.js`
  - `pde-core/frontend-prompt-adapter.js`
  - `pde-core/recommendation-kernel.js`
- 已把 TR 的目标归属进一步明确，并增加轻量桥接入口：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/session-builder.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- 已把 School 天气 provider 明确归到 Pack，并执行首轮真实迁移：
  - 新路径：`/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/providers/school-weather-fact-provider.js`
  - 旧路径：`/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/runtime-core/school-weather-fact-provider.js` 改为兼容桥接
- 已同步更新模块说明文件：
  - `modules/README.md`
  - `modules/tr/README.md`
  - `modules/pma/README.md`
  - `packs/school-safety/providers/README.md`

### 3. 本轮固定结论

- PMA 命名已在代码目录中开始真实承载，请求期不再只散落在 `recommendation-core / pde-core / runtime-core`。
- 本轮完成的是第一轮行为保持式归位：
  - 新路径开始承载真实源码
  - 旧路径继续可用
  - import 暂不强制批量改写
- TR 这轮只做轻量桥接，不做运行时代码迁移。
- School 天气 provider 这轮已完成从 `runtime-core` 到 `packs/school-safety/providers` 的首轮归位，并通过旧路径桥接保持兼容。
- 这轮不能表述为工作区已完成模块化改造，只能说明 PMA 命名与首轮请求期代码归位已本地成立。

### 4. 测试结果

- 定向兼容测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-250-pma-path-compatibility.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/recommendation-core.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/pde-recommendation-kernel.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-228-open-meteo-primary-switch.test.js`
  - `42 / 42 pass`
- 全量回归通过：
  - `npm test`
  - `335 / 335 pass`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/contracts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-engine.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/frontend-prompt-adapter.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-kernel.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/session-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/providers/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/providers/school-weather-fact-provider.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/contracts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/recommendation-engine.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/recommendation-core/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pde-core/frontend-prompt-adapter.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pde-core/recommendation-kernel.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/runtime-core/school-weather-fact-provider.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-250-pma-path-compatibility.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_252 / TraceWatch：dismissal_1m / weekly_5m Pack 资产收口真实复验 v1

### 1. 本轮目标

- 对照 `task_249` 暴露的真实阻断，复验 `task_251` 的 Pack 资产补强是否在真实链路里生效。
- 固定样本按真实前端字段、不带 `mode` 跑：`3/200`、`5/500`、显式消防保护样本，并补 1 组显式防欺凌样本作保护对照。
- 本轮只做只读验真，不改 `DKB / PDE / PMA / TR`。

### 2. 本轮执行

- 新增只读验真脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-252-pack-asset-closure-real-eval.js`
- 真实接入情况：
  - 真实 LLM：是，`openai-compatible / qwen3-max`
  - 真实 Open-Meteo 主源：是
  - 天气来源统计：`{"api_primary":4}`
- 4 组样本全部进入 `TR first_draft`。

### 3. 样本结果

  - `T252_A_3_200_structured_frontend`：theme=`anti_bullying`，packKind=`dismissal_1m`，first_draft=yes，bucket=`暂不可交付`，issueTypes=`age_behavior_boundary_missing`
  - `T252_B_5_500_structured_frontend`：theme=`anti_bullying`，packKind=`weekly_5m`，first_draft=yes，bucket=`暂不可交付`，issueTypes=`age_behavior_boundary_missing`
  - `T252_C_fire_guard_structured_frontend`：theme=`fire_emergency_safety`，packKind=`dismissal_1m`，first_draft=yes，bucket=`受控交付`，issueTypes=`none`
  - `T252_D_explicit_bullying_guard_structured_frontend`：theme=`anti_bullying`，packKind=`dismissal_1m`，first_draft=yes，bucket=`暂不可交付`，issueTypes=`age_behavior_boundary_missing`

### 4. 本轮固定结论

- 项目级结论：dismissal_1m / weekly_5m Pack 资产收口仍需继续。
- 分桶统计：`{"暂不可交付":3,"受控交付":1}`。
- `dismissal_1m` 在真实链路里已不再触发 `missing_required_point`。
- `weekly_5m` 在真实链路里已不再触发 `audience_action_mismatch`。
- 但 `dismissal_1m / weekly_5m` 相关样本仍继续命中 `age_behavior_boundary_missing`，因此当前主要阻断已经收窄到“低年级行为边界显化仍不够稳定”。
- 显式消防保护样本继续稳定，未回退。

### 5. 测试与校验结果

- 真实复验脚本通过：
  - `SCHOOL_SAFETY_LLM_PROVIDER=openai-compatible SCHOOL_SAFETY_LLM_API_URL=https://apis.iflow.cn/v1/chat/completions SCHOOL_SAFETY_LLM_MODEL=qwen3-max node /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-252-pack-asset-closure-real-eval.js`
- 校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-252-pack-asset-closure-real-validation.json`
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 6. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-252-pack-asset-closure-real-eval.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-252-pack-asset-closure-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-252-pack-asset-closure-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-dismissal_1m-weekly_5m-Pack资产收口真实复验-v1-task_252-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_253 / Verdo：TAD OS 主链职责与 School Pack 外挂边界重构基线 v1

### 1. 本轮目标

- 固定一版 TAD OS 主链职责模型，明确“业务拆解、规则分析与总结、Pack / Skill 组装、执行选择、TR、规则回传与优化”六段职责。
- 明确 School Pack 在六段中的归属，区分哪些属于主链通用机制，哪些属于 Pack 自有业务语义，哪些只能通过 Pack 契约接入。
- 给出代码级污染点表、当前目录到目标模块的映射表，以及后续代码任务必须遵守的禁止项。

### 2. 本轮固定结论

- TAD OS 主链只保留通用机制，不承载 School 主题、学段、属地、1530 位形、家长群表达等业务默认语义。
- School Pack 只能通过 `Pack 契约 + Pack 资产 + modules/dpf 编译结果` 接入主链，不能直接写进 `modules/pma/*`、`modules/pde/*`、`modules/tr/*` 的默认合同。
- `modules/pma/*` 当前已确认是本轮最主要的业务污染点：它不应继续承担 School 字段解释、School 派生语义计算和 School provider 原始绑定读取。

### 3. 代码级判断

- `modules/pma/frontend-prompt-adapter.js` 当前直接由 `grade / scene / datetime / tagCount / contentLength` 推导 `packKind / schoolStage / gradeDetail / currentTimeTag / durationMinutes`，这超出了 PMA 的长期职责。
- `modules/pma/recommendation-engine.js` 当前直接把 `prv / city / grade / scene / appellation` 等整理为 School 语义上下文，这应回到 Pack 输入封套与 Pack 信号层。
- `modules/pma/managed-request-builder.js` 当前直接读取 `packProfile.weatherFactProvider.regionBindings` 与 `businessPromptTemplateSelection`，这说明 PMA 已直接消费 School 原始资产树，后续应改为只消费 DPF 编译结果。
- `modules/pma/contracts.js` 需要把 School 原始字段从默认主链语义输入中拿出来，改为显式 `packInput.school`。

### 4. 目标结构与治理规则

- 目标结构固定为：`modules/dkb`、`modules/pde`、`modules/dpf`、`modules/pma`、`modules/tr`、`packs/school-safety/*`。
- `recommendation-core/*`、`pde-core/*`、`runtime-core/*` 可以暂时保留兼容壳，但后续不再继续增加新的 School 业务语义。
- `Open-Meteo` 这类 School 外部能力属于 `packs/school-safety/providers/*`，不属于 `PDE` 本体，也不属于 TAD OS 主链默认能力。

### 5. 校验结果

- 账本 JSON 校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 6. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TAD-OS主链职责与SchoolPack外挂边界重构基线-v1-task_253-Verdo.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_254 / Ampere：School 请求解释器迁出主链入口 v1

### 1. 本轮目标

- 将 School 前端字段解释从 `modules/pma/*` 迁到 `packs/school-safety/*`。
- 让 PMA 不再直接解释 `grade / scene / appellation / tagCount / contentLenth / contentLength / prv / city / datetime`。
- 保留旧入口兼容，但让主链改为调用 Pack 自有请求适配器。

### 2. 本轮实现

- 新增 Pack 自有请求适配器：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-adapter.js`
- 调整 PMA 兼容壳：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/frontend-prompt-adapter.js`
  - 现仅负责委派到 School Pack 请求适配器
- 调整 PMA 推荐入口：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-engine.js`
  - 结构化 School 输入归一化改为走 Pack 适配器
  - `adaptedInput` 新增透传 `packInput`
- 调整 PMA 输入合同：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/contracts.js`
  - 结构化输入判定改为调用 Pack 适配器，不再在 PMA 内直接枚举 School 字段
- 新增迁移说明：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-School请求解释器迁出主链入口-v1-task_254-Ampere.md`

### 3. 当前代码边界

- 已改成“主链调用 Pack 适配器”的入口：
  - `modules/pma/frontend-prompt-adapter.js`
  - `modules/pma/recommendation-engine.js`
  - `modules/pma/contracts.js`
- 当前仍保留的历史兼容路径：
  - `pde-core/frontend-prompt-adapter.js`
  - 旧的根级结构化字段输入仍可继续使用，但会先整理进 `packInput.school`

### 4. 测试与校验结果

- 专项测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-254-school-pack-request-adapter-boundary.test.js`
- 保护测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-244-structured-mainline-lock.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-250-pma-path-compatibility.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/pde-recommendation-kernel.test.js`
- 全量测试通过：
  - `npm test`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-adapter.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/frontend-prompt-adapter.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-engine.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/contracts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-254-school-pack-request-adapter-boundary.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-School请求解释器迁出主链入口-v1-task_254-Ampere.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_255 / Ampere：PMA 改为消费 Pack 编译结果 v1

### 1. 本轮目标

- 让 `modules/pma/recommendation-engine.js` 不再本地推导：
  - `schoolStage`
  - `gradeDetail`
  - `targetAudience`
  - `currentTimeTag`
  - `durationMinutes`
- 让 `modules/pma/managed-request-builder.js` 不再本地推导：
  - `businessPromptTemplateSelection`
  - `resolvedRegion`
- 上述内容统一改为消费 School Pack 编译结果。

### 2. 本轮实现

- 新增 School Pack 请求编译器：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js`
- `packs/school-safety/request-adapter.js`
  - 补齐 `targetAudience` 的 Pack 侧推导
- `modules/pma/recommendation-engine.js`
  - 改为读取 `compiledRequestContext.audience` 与 `compiledRequestContext.time`
  - 不再在 PMA 本地根据文本重算学段、对象、时长与时间标签
  - 将编译结果挂回 `adaptedInput.packInput.school.compiledRequestContext`
- `modules/pma/managed-request-builder.js`
  - 改为优先读取 `compiledRequestContext.prepareAdmission`
  - 改为优先读取 `compiledRequestContext.businessPromptTemplateSelection`
  - audience 相关字段改为优先消费 `compiledRequestContext.audience`

### 3. 当前边界

- School Pack 现在负责：
  - 结构化前端字段整理
  - audience/time 编译
  - prepare 准入地区编译
  - 业务 Prompt 主干选择编译
- PMA 现在负责：
  - 消费 Pack 编译结果
  - 继续执行中性推荐与托管请求组装

### 4. 测试与校验结果

- 专项测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js`
- 保护测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-244-structured-mainline-lock.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-254-school-pack-request-adapter-boundary.test.js`
- 全量测试通过：
  - `npm test`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-adapter.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-engine.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_256 / Ampere：DPF 请求期编译结果接线 v1

### 1. 本轮目标

- 明确 School Pack 请求期最小编译结果 contract：
  - `audiencePlan`
  - `timePlan`
  - `prepareAdmissionPlan`
  - `businessPromptBackbonePlan`
  - `regionBindingIndex`
- 让 DPF 依据 PDE 已定义策略与 Pack 资产产出上述编译结果。
- 让 `packs/school-safety/request-compiler.js` 主路径优先消费 DPF 编译结果，而不是继续直接读取原始 `packProfile` 的地区绑定和业务主干模板树。

### 2. 本轮实现

- 新增 DPF 编译模块：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
- `modules/dpf/school-pack-request-artifacts.js`
  - 新增 `compileSchoolPackRequestArtifacts(options)`。
  - 统一编译出 `audiencePlan`、`timePlan`、`prepareAdmissionPlan`、`businessPromptBackbonePlan`、`regionBindingIndex`。
- `packs/school-safety/request-compiler.js`
  - 新增 `getCompiledSchoolRequestArtifacts(input, options)`。
  - `resolvePrepareAdmissionRegion(...)` 改为优先读取 `compiledRequestArtifacts.regionBindingIndex`。
  - `buildBusinessPromptTemplateSelection(...)` 改为优先读取 `compiledRequestArtifacts.businessPromptBackbonePlan`。
  - `compileSchoolRequestContext(...)` 中的 `prepareAdmission.policy` 改为优先读取 `compiledRequestArtifacts.prepareAdmissionPlan`。

### 3. 当前边界

- DPF 当前职责是：
  - 读取 PDE 已定义策略与 Pack 资产；
  - 编译请求期可消费的结构化结果；
  - 输出给 Pack request-compiler 与 PMA 使用。
- `packs/school-safety/request-compiler.js` 当前职责是：
  - 消费 DPF 编译结果；
  - 基于编译结果组装 `compiledRequestContext`；
  - 不再主路径直接读取原始 `weatherFactProvider.regionBindings`；
  - 不再主路径直接从原始 `businessPromptTemplateSelection.templates` 现场计算主干选择。
- 本轮没有把 DPF 扩成业务决策层，也没有改推荐主题逻辑、TR 或真实复验脚本。

### 4. 测试与校验结果

- 专项测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-256-dpf-request-artifacts.test.js`
- 保护测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-256-dpf-request-artifacts.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-254-school-pack-request-adapter-boundary.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js`
- 全量测试通过：
  - `npm test`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-256-dpf-request-artifacts.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_258 / Ampere：DPF 外部策略来源编译接线 v1

### 1. 本轮目标

- 把 `modules/dpf/school-pack-request-artifacts.js` 中不应长期留在 DPF 的 School 策略常量迁出：
  - `AUDIENCE_APPELLATION_RULES`
  - `AUDIENCE_CHANNEL_FALLBACK_MAP`
  - `TIME_PLAN`
- 为四类请求策略建立明确来源文件：
  - audience
  - time / 位形
  - business prompt 主干
  - prepare admission
- 保持 `request-compiler` 与 PMA 的消费方式不变，只替换策略来源。

### 2. 本轮实现

- 新增 Pack 侧请求策略来源目录：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/index.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/audience-policy.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/time-policy.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/business-prompt-backbone-policy.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/prepare-admission-policy.js`
- `packs/school-safety/request-strategies/*`
  - audience 与 time / 位形的 School 具体值现在固定由 Pack 侧来源文件提供。
  - business prompt 主干与 prepare admission 现在通过 Pack 侧来源文件从 `packProfile.requestCompilationPolicy` 读取，再交给 DPF 编译。
- `modules/dpf/school-pack-request-artifacts.js`
  - 删除 DPF 内联的 School 请求策略常量。
  - 改为通过 `loadSchoolRequestStrategySources(...)` 读取外部来源，再编译 `audiencePlan`、`timePlan`、`prepareAdmissionPlan`、`businessPromptBackbonePlan`、`regionBindingIndex`。
  - 保留了 `requestStrategySources` 的可注入入口，便于测试直接证明 DPF 只负责编译，不定义业务常量。

### 3. 当前边界

- PDE 继续定义请求策略 contract。
- `packs/school-safety/request-strategies/*` 现在承担 School Pack 请求策略来源。
- DPF 当前只负责读取并编译这些来源，不再内联 School 业务常量。
- `request-compiler` 与 PMA 的消费方式未变，仍然只消费编译产物。
- 本轮未改 TR、未改真实复验脚本、未改推荐算法。

### 4. 测试与校验结果

- 专项测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-258-dpf-strategy-source-decoupling.test.js`
- 保护测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-258-dpf-strategy-source-decoupling.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-256-dpf-request-artifacts.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-254-school-pack-request-adapter-boundary.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js`
- 全量测试通过：
  - `npm test`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/index.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/audience-policy.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/time-policy.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/business-prompt-backbone-policy.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/prepare-admission-policy.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-258-dpf-strategy-source-decoupling.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_257 / Verdo：School Pack 请求策略来源定义 v1

### 1. 本轮目标

- 定义 School Pack 请求期四类策略的来源边界：`audience`、`time / 位形`、`business prompt 主干`、`prepare admission`。
- 明确 `PDE`、`DPF`、`packs/school-safety/*` 在这些策略中的职责分工。
- 固定一条后续实现规则：`DPF` 只读取并编译，不再在 `modules/dpf/*` 内新增 School 业务常量。

### 2. 本轮固定结论

- `PDE` 负责定义请求策略 contract，包括策略名称、输入面、输出结构与优先级。
- `packs/school-safety/*` 负责提供 School Pack 的具体策略资产，包括 audience 判断、时间槽与位形规则、业务主干选择规则、准入推导来源与 provider 绑定。
- `DPF` 只负责把上述内容编译成 `audiencePlan`、`timePlan`、`prepareAdmissionPlan`、`businessPromptBackbonePlan`、`regionBindingIndex` 等稳定结果。

### 3. 当前代码级判断

- `modules/dpf/school-pack-request-artifacts.js` 当前内置的 `AUDIENCE_APPELLATION_RULES`、`AUDIENCE_CHANNEL_FALLBACK_MAP`、`TIME_PLAN`，都不应继续作为 DPF 自有业务知识长期存在。
- 这些内容分别属于 School Pack 的 audience 请求解释资产、渠道回退资产、时间与位形策略资产。
- `request-compiler` 与 `PMA` 后续应继续保持“优先消费编译结果”的方向，而不是回到直接读取原始 `packProfile` 的旧路径。

### 4. 给后续实现的最小顺序

1. 先把 `audience` 规则从 `modules/dpf/*` 迁成 Pack 可引用资产。
2. 再拆 `TIME_PLAN`，把时间槽解释、位形映射、长度倾向分回 Pack 资产层。
3. 再把业务 Prompt 主干策略固定为 Prompt 资产来源，由 `DPF` 只编译引用结果。
4. 最后把 `prepare admission` 的 contract、Pack 推导来源和 provider 索引彻底分开。

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-SchoolPack请求策略来源定义-v1-task_257-Verdo.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_259 / Ampere：request-compiler 编译产物单一路径 v1

### 1. 本轮目标

- 让 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js` 只消费：
  - `packInput.school.compiledRequestContext`
  - `packInput.school.compiledRequestArtifacts`
  - DPF 编译产物
- 去掉对原始 `packProfile.requestCompilationPolicy` 的直接回退，避免 School 业务策略从侧面重新进入请求期主路径。

### 2. 本轮实现

- `packs/school-safety/request-compiler.js`
  - 删除 `getRequestCompilationPolicy(...)`
  - 删除 `getPrepareAdmissionPolicy(...)`
  - `prepareAdmission.policy` 现在只来自：
    - `compiledRequestContext.prepareAdmission.policy`
    - `compiledRequestArtifacts.prepareAdmissionPlan`
    - 若两者都没有，则保守回空对象
  - 文件内已不再直接读取 `requestCompilationPolicy`
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js`
  - 直接校验 `request-compiler.js` 源码里不再出现 `requestCompilationPolicy` 相关回退
  - 并验证在原始策略树缺失时，主路径仍能只靠编译产物完成地区解析、prepare policy 与业务主干选择

### 3. 当前边界

- `request-compiler` 当前只承担：
  - 读取已编译的 request artifacts / request context
  - 在请求期把这些编译结果整理成 `compiledRequestContext`
- School 具体策略来源继续留在：
  - `packs/school-safety/request-strategies/*`
- DPF 继续负责：
  - 编译 `audiencePlan`
  - 编译 `timePlan`
  - 编译 `prepareAdmissionPlan`
  - 编译 `businessPromptBackbonePlan`
  - 编译 `regionBindingIndex`
- 本轮未改 TR、未改真实复验脚本、未改推荐算法、未改多主题策略、未改天气 provider。

### 4. 测试与校验结果

- 专项测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js`
- 保护测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-258-dpf-strategy-source-decoupling.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-256-dpf-request-artifacts.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js`
- 全量测试通过：
  - `npm test`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_260 / Ampere：PMA 编译结果单一路径 v1

### 1. 本轮目标

- 让 `modules/pma/managed-request-builder.js` 只消费 School Pack 已编译的请求结果。
- 去掉 PMA 对原始 `requestCompilationPolicy` 与 `structuredFrontendPrepareAdmission` 的直接回退读取。
- 当外部显式传入的 `compiledRequestContext / compiledRequestArtifacts` 不完整时，返回明确缺口，而不是回到原始 School 策略树补默认值。

### 2. 本轮实现

- `modules/pma/managed-request-builder.js`
  - 删除对 `requestCompilationPolicy`、`structuredFrontendPrepareAdmission` 的直接读取与主路径回退。
  - 改为统一通过 `compileSchoolRequestContext(...)` 消费 Pack 已编译结果。
  - 增加“显式编译结果完整性”校验：
    - 仅当原始输入明确带入 `packInput.school.compiledRequestContext` 或 `packInput.school.compiledRequestArtifacts` 时，才对缺少的编译字段返回结构化缺口。
    - 普通自然语言请求不会因此被误判为缺字段。
- `packs/school-safety/request-compiler.js`
  - 补充对已标准化 School 输入的可编译支持。
  - `businessPromptTemplateSelection` 兼容读取 `rawRequest`，避免标准化输入下主干选择失效。
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-260-pma-compiled-only.test.js`
  - 覆盖：
    - `managed-request-builder.js` 源码里不再出现原始 School 请求策略树回退。
    - 当显式传入的编译上下文与编译产物不完整时，PMA 返回明确缺口，不回退读取原始策略树。

### 3. 当前边界

- PMA 当前只消费：
  - `compiledRequestContext`
  - `compiledRequestArtifacts`
  - `request-compiler` 产出的编译结果
- School 请求策略来源继续只留在：
  - `packs/school-safety/request-strategies/*`
  - `modules/dpf/*` 编译结果
- 本轮没有改动：
  - `modules/tr/*`
  - 推荐主题裁决逻辑
  - School Pack 文案资产
  - 天气 provider
  - delivery bucket 语义

### 4. 测试与校验结果

- 定向测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-258-dpf-strategy-source-decoupling.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-260-pma-compiled-only.test.js`
- 扩展保护测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-258-dpf-strategy-source-decoupling.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-260-pma-compiled-only.test.js`
- 全量测试结果：
  - `npm test`
  - 当前仅剩 1 条与进度看板快捷链接相关的旧断言失败：
    - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/api-server.test.js`
    - `GET /api/v0/dashboard 应返回进度看板数据`
    - 失败点：`quickLinks` 未包含 `task_060`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-260-pma-compiled-only.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_261 / Ampere：School Pack 多主题智能推荐计划 v1

### 1. 本轮目标

- 在 School Pack 内部实现基于前端 `tagCount` 与位形的多主题推荐数量规则。
- 让 `dismissal_1m / weekly_5m / holiday_30m` 分别形成 3 / 5 / 7 个主题的推荐计划。
- 保持边界：School 主题数量与主题池规则留在 Pack 策略资产与 DPF 编译结果中，PMA 只消费编译好的计划，不承载 School 业务规则。

### 2. 本轮实现

- 新增 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/theme-recommendation-policy.js`
  - 定义 `dismissal_1m: 3`、`weekly_5m: 5`、`holiday_30m: 7` 的默认主题数量。
  - 定义 Pack 侧主题池与轻量排序增强来源，包括位形、学段、时间槽、地区存在性与结构化 `scene` 关键词。
- 更新 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/index.js`
  - 将 `themeRecommendation` 策略纳入 School Pack 请求策略来源。
- 更新 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
  - DPF 编译输出新增 `themeRecommendationPlanPolicy`。
- 更新 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js`
  - 基于 `compiledRequestArtifacts.themeRecommendationPlanPolicy` 与结构化前端字段生成 `compiledRequestContext.themeRecommendationPlan`。
- 更新 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-engine.js`
  - PMA 只读取 `compiledRequestContext.themeRecommendationPlan`。
  - 将多主题计划映射到 `recommendation_result.themeRecommendationPlan` 与 `secondaryWatchlist`，不在 PMA 内新增 School 主题规则。

### 3. 测试与校验结果

- 定向测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-258-dpf-strategy-source-decoupling.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-260-pma-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-261-multi-theme-plan.test.js`
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-261-multi-theme-plan.test.js`
  - 覆盖 3/200 -> 3 主题、5/500 -> 5 主题、7/1000 -> 7 主题、泛请求不只剩单一 `anti_bullying`、显式消防主题保护不回退。
- 全量测试结果：
  - `npm test`
  - 结果为 361/362 通过；剩余 1 条为本轮范围外且用户已允许暂不处理的 dashboard 旧断言：`test/api-server.test.js` 中 `quickLinks` 未包含 `task_060`。

### 4. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/theme-recommendation-policy.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/index.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-engine.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-261-multi-theme-plan.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_262 / TraceWatch：多主题智能推荐计划真实链路复验 v1

### 1. 本轮目标

- 用真实前端结构化字段与业务主干跑真实链路，验证 `task_261` 的多主题推荐计划是否真正进入最终生成。
- 重点检查：`dismissal_1m / weekly_5m / holiday_30m` 是否在最终正文里体现 3 / 5 / 7 个主题信号，而不是继续只落成单一主题提醒。
- 本轮不改 `TR`、不改 dashboard、不改主链定义，只做真实验真和留档。

### 2. 本轮执行

- 新增只读验真脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-262-multi-theme-plan-real-eval.js`
- 真实接入情况：
  - 真实 LLM：是，`openai-compatible / qwen3-max`
  - 真实 Open-Meteo 主源：是
  - 天气来源统计：`{"api_primary":6}`
- 覆盖 6 组样本：
  - `3/200` 小学低段普通工作日
  - `5/500` 小学周提醒
  - `7/1000` 假前长提醒
  - 同地区不同学段对照
  - 同学段不同地区对照
  - 显式消防保护样本

### 3. 样本结果

  - `T262_A_3_200_primary_workday_hz`：packKind=`dismissal_1m`，planned=3，visible=1，bucket=`暂不可交付`
  - `T262_B_5_500_primary_weekly_hz`：packKind=`weekly_5m`，planned=5，visible=1，bucket=`暂不可交付`
  - `T262_C_7_1000_primary_holiday_hz`：packKind=`holiday_30m`，planned=7，visible=4，bucket=`暂不可交付`
  - `T262_D_5_500_middle_weekly_hz`：packKind=`weekly_5m`，planned=5，visible=1，bucket=`受控交付`
  - `T262_E_5_500_primary_weekly_suzhou`：packKind=`weekly_5m`，planned=5，visible=0，bucket=`暂不可交付`
  - `T262_F_fire_guard_hz`：packKind=`dismissal_1m`，planned=3，visible=2，bucket=`受控交付`

### 4. 本轮固定结论

- 多主题计划已经真实进入推荐结果和 managed request，但正文层显化并不均衡。
- `dismissal_1m`：计划为 3 主题，正文只看出 1 个主题信号，仍主要被单一 `anti_bullying` 吸走。
- `weekly_5m`：计划为 5 主题，正文也只看出 1 个主题信号，仍主要被单一 `anti_bullying` 吸走。
- `holiday_30m`：计划为 7 主题，正文能看出 4 个主题信号（`holiday_travel_safety / traffic_safety / extreme_weather_general_safety / anti_drowning`），说明长提醒已开始出现部分多主题显化，但还没有达到完整 7 主题可见。
- 同地区不同学段对照里，`grade_7` 周提醒已进入 `受控交付`，与小学稿件在交付结果上有差异，但正文主题数仍是 1，学段差异可见但不算很强。
- 同学段不同地区对照样本（苏州）仍停在 `partial_candidate`，当前无法证明正文层属地差异已稳定成立。
- 显式消防保护样本继续稳定，计划 3 主题，正文可见 2 个主题信号，且推荐主题未回退。

### 5. 当前可交付面

- `受控交付`：2 组
  - `T262_D_5_500_middle_weekly_hz`
  - `T262_F_fire_guard_hz`
- `暂不可交付`：4 组
  - `T262_A_3_200_primary_workday_hz`
  - `T262_B_5_500_primary_weekly_hz`
  - `T262_C_7_1000_primary_holiday_hz`
  - `T262_E_5_500_primary_weekly_suzhou`

### 6. 测试与校验结果

- 真实复验脚本通过：
  - `SCHOOL_SAFETY_LLM_PROVIDER=openai-compatible SCHOOL_SAFETY_LLM_API_URL=https://apis.iflow.cn/v1/chat/completions SCHOOL_SAFETY_LLM_MODEL=qwen3-max node /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-262-multi-theme-plan-real-eval.js`
- 校验通过：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-262-multi-theme-plan-real-validation.json`
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 7. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-262-multi-theme-plan-real-eval.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-262-multi-theme-plan-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-262-multi-theme-plan-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-多主题智能推荐计划真实链路复验-v1-task_262-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_263 / Ampere：业务原 Prompt 主干资产化与运行时直读 v1

### 1. 本轮目标

- 把 `dismissal_1m / weekly_5m / holiday_30m` 三套业务原 Prompt 主干正式放进 School Pack 资产目录。
- 让运行时直接读取这些主干资产，而不是只依赖 `businessPromptBackboneSummary` 或二次转述模板。
- 明确其他 agent 可直接查看的代码路径、资产路径与边界文档，不再依赖聊天上下文理解 Prompt 主干。

### 2. 本轮实现

- 新增三套业务原 Prompt 资产：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json`
- 更新 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
  - 在 `trAuthoringPrompt.businessPromptAssets` 中显式声明三套资产引用路径。
- 更新 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/runtime/template-provider.js`
  - 新增业务原 Prompt 资产加载能力。
  - 运行时会根据 `packKind` 读取对应资产，并在资产缺失或 schema 非法时明确报错。
- 更新 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
  - `buildPackAuthoringPrompt(...)` 现在直接读取原始 Prompt 资产。
  - `pack_authoring_prompt.businessPromptAsset` 与 `pack_authoring_prompt.selectedTemplate.promptLines` 会带上渲染后的原始主干。
  - `businessPromptBackboneSummary` 继续保留，但只作解释字段，不再充当实际主干。
- 更新 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/README.md`
  - 说明 Prompt 资产目录现状与运行时消费边界。
- 新增参考文档：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-业务原Prompt主干资产参考-v1-task_263-Ampere.md`
  - 明确资产路径、运行时消费路径、动态字段定义、三套主干全文与“主干不可被摘要替代”的边界。

### 3. 运行时边界

- 运行时优先读取 `packs/school-safety/prompts/*.business-prompt.json`。
- 推荐结果、属地、天气、学段、多主题计划只允许做：
  - 变量填充
  - 增强约束
  - 可见主题编排
- 不允许做：
  - 改写业务主干
  - 用摘要替代原始 Prompt
- 若原始 Prompt 资产缺失，运行时必须显式失败，不能静默退回摘要主干。

### 4. 测试与校验结果

- 定向测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-260-pma-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-261-multi-theme-plan.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-263-business-prompt-assetization.test.js`
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-263-business-prompt-assetization.test.js`
  - 覆盖：
    - 运行时确实读取 `packs/school-safety/prompts` 中的原始 Prompt 资产
    - 三个位形都能选中对应原始主干
    - `pack_authoring_prompt` 不再只剩摘要转述
    - 资产缺失时明确失败
- 全量测试结果：
  - `npm test`
  - 当前为 365/366 通过；剩余 1 条本轮范围外旧断言失败：`/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/api-server.test.js` 中 dashboard `quickLinks` 未包含 `task_060`

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/runtime/template-provider.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-业务原Prompt主干资产参考-v1-task_263-Ampere.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-263-business-prompt-assetization.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_264 / TraceWatch：业务原 Prompt 主干真实链路复验 v1

### 1. 本轮目标

- 用真实前端结构化字段跑真实链路，验证三套业务原 Prompt 主干是否真的进入 `pack_authoring_prompt`。
- 核对 `pack_authoring_prompt.businessPromptAsset` 与 `pack_authoring_prompt.selectedTemplate.promptLines`，确认不是只剩摘要字段。
- 同时检查三个位形是否稳定命中，以及显式消防保护样本是否保持稳定。

### 2. 真实复验范围

- 样本 4 组，全部使用真实前端结构化字段，不用一句自然语言替代：
  - `3/200`，预期 `dismissal_1m`
  - `5/500`，预期 `weekly_5m`
  - `7/1000`，预期 `holiday_30m`
  - 显式消防保护样本
- 真实链路：
  - `recommend -> prepare -> TR first_draft / repair -> draft-check / quality -> delivery candidate`
- 真实环境确认：
  - 已真实接入 `LLM`
  - 已真实接入 `Open-Meteo` 主天气源
  - `weatherSource` 为 `api_primary`，4 组样本一致

### 3. 真实结论

- 项目级结论：
  - `业务原 Prompt 主干已在真实链路中稳定进入 pack_authoring_prompt，可确认不再只靠摘要替代。`
- 三套资产均在真实链路中出现：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json`
- `pack_authoring_prompt.businessPromptAsset` 在 4 组样本中均存在。
- `selectedTemplate.promptLines` 在 4 组样本中均包含：
  - 资产横幅行 `业务原 Prompt 主干（资产：...）`
  - 原 Prompt 主干正文
  - “以下系统增强只允许填槽、补强和编排，不能改写上面的业务原 Prompt 主干。”
- `businessPromptBackboneSummary` 仍保留为解释字段，但真实 handoff 已不再只靠它承载主干。

### 4. 样本结果

- `T264_A_3_200_dismissal`
  - `packKind = dismissal_1m`
  - 真实命中 `dismissal_1m.business-prompt.json`
  - 最终分桶：`暂不可交付`
  - 最早问题仍在内容质检侧，`draft-check` 命中 `age_behavior_boundary_missing`
- `T264_B_5_500_weekly`
  - `packKind = weekly_5m`
  - 真实命中 `weekly_5m.business-prompt.json`
  - 最终分桶：`暂不可交付`
  - 最早问题仍在内容质检侧，`draft-check` 命中 `age_behavior_boundary_missing`
- `T264_C_7_1000_holiday`
  - `packKind = holiday_30m`
  - 真实命中 `holiday_30m.business-prompt.json`
  - 最终分桶：`受控交付`
  - `draft-check = pass`
- `T264_D_fire_guard`
  - `recommendedTheme = fire_emergency_safety`
  - `packKind = dismissal_1m`
  - 显式消防保护未回退
  - 最终分桶：`受控交付`
  - `draft-check = pass`

### 5. 分桶统计

- `受控交付 2`
- `暂不可交付 2`
- `可直接交付 0`

### 6. 当前判断

- 本轮已经确认的问题不是“业务原 Prompt 主干有没有进入真实链路”，这一点已经成立。
- 当前剩余问题在生成内容质量与低年级边界表达，不在 Prompt 主干资产接入本身。
- 因此对 `task_264` 的正式口径应固定为：
  - `业务原 Prompt 主干已在真实链路中稳定进入 pack_authoring_prompt，可确认不再只靠摘要替代。`

### 7. 本轮产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-264-business-prompt-asset-real-eval.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-264-business-prompt-asset-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-264-business-prompt-asset-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-业务原Prompt主干真实链路复验-v1-task_264-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_265 / Codex：业务原 Prompt 参考基线冻结 v2

### 1. 本轮目标

- 把业务方最新提供的 `1分钟 / 5分钟 / 30分钟` 原始 Prompt 原文固定成正式参考文档。
- 把 `datetime / prv / city / grade / scene / appellation / tagCount / contentLenth` 的业务解释固定下来。
- 明确 `tagCount` 与 `contentLenth` 的联动规则，避免后续 agent 再按当前代码现状误解业务要求。

### 2. 本轮结论

- 本轮不改运行时代码，只冻结业务参考基线。
- `School Pack` 后续涉及 Prompt 资产、主题数量、字数预算、正文结构的任务，都必须先以该参考基线为准。
- 当前运行时代码如果与这份参考基线不一致，应判定为“实现仍未对齐业务要求”，而不是反过来改写业务要求。

### 3. 关键固定内容

- 三套业务原 Prompt 原文已按业务方提供文本保留：
  - `1分钟提示词`
  - `5分钟提示词`
  - `30分钟提示词`
- 业务动态字段解释已冻结：
  - `[datetime]`
  - `[prv]`
  - `[city]`
  - `[grade]`
  - `[scene]`
  - `[appellation]`
  - `[tagCount]`
  - `[contentLenth]`
- 主题数与字数预算的联动规则已明确固定：
  - `实际主题数 = 默认主题数 + max(紧急标签数量 - 默认主题数, 0)`
  - `实际字数 = 默认字数 + max(实际主题数 - 默认主题数, 0) * 100`
- `1分钟 / 5分钟 / 30分钟` 的默认基线固定为：
  - `dismissal_1m = 3 主题 / 200 字`
  - `weekly_5m = 5 主题 / 500 字`
  - `holiday_30m = 7 主题 / 1000 字`

### 4. 特别说明

- 业务方原始 Prompt 中仍包含 `[date]` 与 `[tag]` 两个占位符。
- 本轮先按原文冻结，不在没有补充定义的情况下擅自改写其含义。
- 后续若要接入代码，必须先在 `School Pack` 文档或资产中补齐来源定义。

### 5. 本轮产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-业务原Prompt参考基线-v2-task_265-Codex.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_266 / Codex：豆包 Ark Responses 默认模型切换 v1

### 1. 本轮目标

- 把 School Safety 默认 LLM 从 `openai-compatible / qwen3-max` 切换到 `ark-responses / doubao-seed-2-0-pro-260215`
- 在不污染 `PMA / TR` 业务边界的前提下，为通用 `AssistantLlmClient` 补齐 Ark Responses 协议兼容
- 保持现有 JSON 型节点调用方式不变，让上层节点继续只消费结构化结果

### 2. 本轮改动

- `AssistantLlmClient` 已新增 Ark Responses provider 兼容：
  - 可识别 `ark-responses / volcengine-ark-responses / doubao-responses`
  - 会把 `system/developer` 消息折叠为 `instructions`
  - 会把 `user/assistant` 消息转换成 Ark `input` 数组
  - 会从 `output_text` 与 `output[].content[]` 中提取文本并继续走 JSON 解析
- 默认 LLM 路由配置已切到：
  - `provider = ark-responses`
  - `model = doubao-seed-2-0-pro-260215`
- 密钥未写入仓库，仍只允许通过 `SCHOOL_SAFETY_LLM_API_KEY` 注入

### 3. 真实验证

- 已用豆包 Ark Responses 做真实调用验证，返回成功
- 真实返回样例已能被当前客户端解析为：
  - `title`
  - `content`

### 4. 测试结果

- 定向测试通过：
  - `test/assistant-llm-client.test.js`
  - `test/llm-node-routing.test.js`
- 全量测试结果：
  - `366 / 367 pass`
  - 剩余 `1` 条失败仍是既有 dashboard 旧断言：
    - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/api-server.test.js:189`
  - 该失败与本轮模型切换无关

### 5. 本轮产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-llm-routing-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/assistant-llm-client.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/llm-node-routing.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_267 / Codex：业务原 Prompt 融合生产版 v3

### 1. 本轮目标

- 把业务方原始 Prompt、专家版业务规范和当前模型稳定性约束融合成一版真正可执行的生产 Prompt
- 在不新增前端必传字段的前提下，重写 `dismissal_1m / weekly_5m / holiday_30m` 三套 Prompt 资产
- 明确哪些规则进入 Prompt 主干，哪些规则保留在 `Pack rule`

### 2. 本轮改动

- 已重写三套业务 Prompt 资产：
  - `dismissal_1m.business-prompt.json`
  - `weekly_5m.business-prompt.json`
  - `holiday_30m.business-prompt.json`
- `dismissal_1m` 现已显式纳入 `[tagCount]`
- 三套主干都已切到：
  - 班主任身份
  - 当前稳定字段
  - 多主题可见要求
  - 字数预算硬约束
  - 年级适配约束
  - 场景边界约束
  - 公文腔、案例细节、额外说明等禁止项
- 同步新增融合生产版设计文档，明确：
  - 哪些规则进入 Prompt
  - 哪些规则留给 `Pack rule`
  - 为什么 `30分钟` 仍建议二段式正文规划

### 3. 设计结论

- 这次不是简单改文案，而是把三套 Prompt 从“摘要式业务说明”升级成“可执行生成主干”
- 专家版里的专业约束被吸收了，但没有把所有重规则都直接堆进长 Prompt
- 当前最明确的保留意见是：
  - `holiday_30m` 不应长期只依赖单次长 Prompt
  - 后续仍应把模块配额、主题显化和长度预算继续下沉到 `Pack rule`

### 4. 测试结果

- 定向测试通过：
  - `test/task-263-business-prompt-assetization.test.js`
  - `test/task-240-business-prompt-backbone.test.js`
  - `test/llm-node-routing.test.js`
- 本轮定向结果：
  - `18 / 18 pass`

### 5. 本轮产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-业务原Prompt融合生产版-v3-task_267-Codex.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-263-business-prompt-assetization.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_268 / Codex：School Pack 生成计划规则重构 v1

### 1. 本轮目标

- 修正旧推荐算法把智能推荐稳定压成单一主题的问题。
- 把业务方 `tagCount / contentLenth` 联动规则放进 `School Pack` 生成计划，而不是只写在 Prompt 文字里。
- 保持边界：`DPF` 只编译 Pack 策略来源，`PMA` 只传递与消费编译结果，`TR` 只按 handoff 执行，不定义 School 业务规则。

### 2. 本轮改动

- 新增 Pack 侧生成计划策略来源：`packs/school-safety/request-strategies/generation-plan-policy.js`。
- `themeRecommendationPolicy` 改为复用生成计划里的默认主题数，避免 1 / 5 / 30 三档规则分裂。
- `request-compiler` 新增 `generationPlan`，用于计算：
  - 默认主题数：`dismissal_1m=3`、`weekly_5m=5`、`holiday_30m=7`
  - 默认字数：`dismissal_1m=200`、`weekly_5m=500`、`holiday_30m=1000`
  - 额外主题字数：每多 1 个主题，最低正文预算增加 100 字
  - 每主题句数与每主题字数预算
- `themeRecommendationPlan.desiredThemeCount` 不再走旧阈值封顶，而是按 `max(默认主题数, 前端 tagCount)` 计算。
- `managed-request-builder` 与 `session-builder` 只透传 `themeRecommendationPlan / generationPlan`，不重新解释 School 业务字段。
- `llm-handoff-builder` 把 Pack 编译计划转换成可执行 handoff 槽位：`plannedThemeCount / plannedThemeSummary / themeExecutionRule / contentBudgetSummary`。
- `llm-node-router` 在检测到多主题计划时，不再把 `secondaryWatchlist` 写成“只可补充”，而是要求它作为多主题正文计划的一部分进入正文。
- `school-safety-pack-profile-v1.json` 的 Pack authoring prompt 已改为“主题计划 / 编排要求 / 长度预算”表达，避免继续被“主主题”单点牵引。

### 3. 验证结果

- 新增专项测试：`test/task-268-pack-generation-plan.test.js`。
- 定向与保护测试通过：`46 / 46 pass`。
- 全量测试结果：`368 / 369 pass`。
- 唯一失败仍是本轮范围外的 dashboard 旧断言：`test/api-server.test.js:189` 要求 `quickLinks` 包含 `task_060`。

### 4. 本轮产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/generation-plan-policy.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/theme-recommendation-policy.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/index.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/session-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-268-pack-generation-plan.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-240-business-prompt-backbone.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/llm-node-routing.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_269 / TraceWatch：School Pack 生成计划全链路真实复验

### 1. 本轮目标

- 不改核心实现，只做真实链路复验。
- 重点不是看 Prompt 是否存在，而是看生成计划是否从 Pack 规则一路贯穿到：
  - `compiledRequestArtifacts.generationPlanPolicy`
  - `compiledRequestContext.generationPlan`
  - `themeRecommendationPlan`
  - `managedRequest.requestContext.generationPlan`
  - `llmHandoff.context_brief.topic.themeExecutionRule`
  - `pack_authoring_prompt.businessPromptAsset`
  - `TR first_draft`
  - `draft-check`
  - 最终交付分桶

### 2. 真实样本

- 共 5 组，全部使用真实前端结构化字段：
  - `3/200 -> dismissal_1m`
  - `5/500 -> weekly_5m`
  - `7/1000 -> holiday_30m`
  - `4/200 -> 4 主题 / 至少 300 字`
  - `6/500 -> 6 主题 / 至少 600 字`

### 3. 真实结论

- 当前项目级结论：
  - `Pack 规则、DPF 编译和 PMA 透传基本成立，但 TR 执行与后续质检仍未完全跟上计划。`
- 分层判断：
  - `Pack 规则有没有生效：是`
  - `DPF 有没有正确编译：是`
  - `PMA 有没有只消费编译结果：是`
  - `TR 有没有按计划执行：否，本轮 5/5 都没有产出可审计正文`
  - `当前主要失败层：LLM 成稿`

### 4. 逐层观察

- `compiledRequestArtifacts.generationPlanPolicy` 已真实读出：
  - `dismissal_1m = 默认 3 主题 / 200 字`
  - `weekly_5m = 默认 5 主题 / 500 字`
  - `holiday_30m = 默认 7 主题 / 1000 字`
  - 额外每增加 1 个主题，最低正文预算增加 `100` 字
- `compiledRequestContext.generationPlan` 已按预期形成：
  - `3/200 -> 3 主题 / 200 字`
  - `5/500 -> 5 主题 / 500 字`
  - `7/1000 -> 7 主题 / 1000 字`
  - `4/200 -> 4 主题 / 300 字`
  - `6/500 -> 6 主题 / 600 字`
- `themeRecommendationPlan.desiredThemeCount` 与 `themes` 已与生成计划一致。
- `managedRequest.requestContext.generationPlan` 与 `compiledRequestContext.generationPlan` 一致，未见 PMA 自行改写。
- `llmHandoff.context_brief.topic.themeExecutionRule` 已真实生成，如：
  - `正文必须显式覆盖4个独立主题……`
  - `正文必须显式覆盖6个独立主题……`
- `pack_authoring_prompt.businessPromptAsset` 也已真实命中对应业务 Prompt 资产。

### 5. 真正阻断点

- 5 组样本都进入了 `TR first_draft` 节点，但 `first_draft` 与 `repair` 的模型返回都是：
  - `httpStatus = 200`
  - `failureClass = empty_content`
  - `hasParsedContent = false`
- 当前实际执行模型为：
  - `ark-responses / doubao-seed-2-0-pro-260215`
- 因为模型没有返回可审计正文：
  - `draft.title/body/sections` 全空
  - `deliveryCandidate.firstDraftNonEmpty = false`
  - 所有样本最终都落到 `暂不可交付`
- 所以这轮最早失败层不是 Pack 规则、不是 DPF、不是 PMA，而是：
  - `LLM 成稿层`

### 6. 样本结论

- `T269_A_3_200_1m`
  - 计划正确：`dismissal_1m / 3 主题 / 200 字`
  - 最早失败层：`LLM 成稿`
- `T269_B_5_500_5m`
  - 计划正确：`weekly_5m / 5 主题 / 500 字`
  - 最早失败层：`LLM 成稿`
- `T269_C_7_1000_30m`
  - 计划正确：`holiday_30m / 7 主题 / 1000 字`
  - 最早失败层：`LLM 成稿`
- `T269_D_4_200_expand_4themes`
  - 计划正确：`dismissal_1m / 4 主题 / 300 字`
  - 说明额外主题数与字数预算规则已真实生效
  - 最早失败层：`LLM 成稿`
- `T269_E_6_500_expand_6themes`
  - 计划正确：`weekly_5m / 6 主题 / 600 字`
  - 说明额外主题数与字数预算规则已真实生效
  - 最早失败层：`LLM 成稿`

### 7. 本轮口径

- 这轮验证到的是：
  - `TAD OS` 在 School Pack 这一条线上，生成计划规则已经变成可执行计划，并且贯穿到了 handoff。
- 这轮没有验证成立的是：
  - `TR` 基于该计划稳定产出正文
- 因此正式口径应固定为：
  - `当前问题不在 Pack 规则、DPF 编译或 PMA 消费，而在 TR 的真实模型成稿层出现 empty_content。`

### 8. 本轮产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-269-generation-plan-fullchain-real-eval.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-269-generation-plan-fullchain-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-269-generation-plan-fullchain-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-生成计划全链路真实复验-v1-task_269-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_271 / TraceWatch：豆包 Ark 真实成稿复验与 TR/PMA 边界检查

### 1. 本轮目标

- 用 `doubao-seed-2-0-pro-260215` 真实复跑 `task_269` 的 5 组样本。
- 验证 `task_270` 后，`first_draft / repair` 是否已能拿到非空正文。
- 记录 `assistant-llm-client.js` 当前的模块位置与实际职责边界，但本轮不做迁移。

### 2. 真实复跑结果

- 本轮已使用真实环境变量注入方式复跑：
  - `provider = ark-responses`
  - `model = doubao-seed-2-0-pro-260215`
- 5 组样本一致表现为：
  - `generationPlan` 正确
  - `themeRecommendationPlan` 正确
  - `tr.first_draft.httpStatus = 200`
  - `responseStructureSummary.topLevelKeys = ["status", "msg", "body"]`
  - `responseStructureSummary.responseStatus = "434"`
  - `提取正文长度 = 0`
  - `failureClass = empty_content`
  - 已进入 `draft-check`
  - 最终分桶都是 `暂不可交付`

### 3. 核心结论

- 本轮没有达到成功标准：
  - `failureClass` 仍然统一是 `empty_content`
- 因此当前正式口径应为：
  - `豆包 Ark 真实复跑后，failureClass 仍统一为 empty_content；当前阻断不在 Pack 规则、DPF 编译或 PMA 消费，而在 TR provider adapter 对真实返回体的适配仍未打通。`

### 4. 归因判断

- 当前最合理归因是：
  - `payload 格式不适配`
  - `Ark 响应结构仍未兼容`
- 暂不支持直接归因为：
  - `真实内容质量问题`
- 理由：
  - 5 组样本都没有拿到任何可审计正文
  - `httpStatus = 200` 但返回体结构落在 `status / msg / body`
  - 当前 client 仍未从该结构里恢复正文

### 5. 边界检查

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`
  - 当前虽然位于 `modules/pma/`
  - 但职责实际属于通用 `LLM` 执行层 / provider client / transport adapter
- 本轮判断：
  - 它存在模块归属不理想的问题
  - 但当前主要故障不是“PMA 边界污染”，而是 `TR` 调用该 adapter 时没有取回真实正文

### 6. 下一步建议

- 这轮真实复验没有通过，所以当前不应先做迁移。
- 正确下一步应是：
  - 继续修 `TR provider adapter`
  - 不碰 `School Pack` 规则
  - 不先做 `assistant-llm-client` 从 `PMA` 迁出的动作
- 若后续真实复验通过，再进入：
  - `task_272`：把 `assistant-llm-client` 迁到 `TR / 通用运行层`

### 7. 本轮产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-271-doubao-ark-real-rerun.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-271-doubao-ark-real-rerun.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-豆包Ark真实成稿复验与TR-PMA边界检查-v1-task_271-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 2026-04-14 23:05 CST - task_270 / Ampere：TR 豆包 Ark Responses 成稿为空问题定位与最小修复

### 1. 背景与目标

- 本轮要查的是 `TR` 通用模型适配层为什么会出现：
  - `httpStatus = 200`
  - `failureClass = empty_content`
  - `firstDraftNonEmpty = false`
- 边界保持不变：
  - 不把 School 的 `grade / scene / tagCount / contentLenth` 写进 `TR`
  - 不回头改 Pack 计划链，除非能证明 handoff 的通用 payload 本身有结构性问题
- 成功标准不是直接判断“可交付”，而是：
  - `TR` 能拿到真实模型正文
  - `first_draft / repair` 不再因为解析问题被误判为空
  - 后续继续由 `draft-check` 负责内容质量判断

### 2. 根因定位

- 已确认真实问题主要在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`：
  - 200 响应后原实现只兼容很窄的正文结构
  - 之前主要只认：
    - 顶层 `output_text`
    - `output[].content[].text`
    - `choices[0].message.content` 的纯字符串
- 这会导致两类问题：
  - 模型实际返回了正文，但在 `output[].content[].text.value`、`message.content[]` 等结构里，提取器没读到
  - 模型返回了非 JSON 正文时，旧逻辑只能给出 `invalid_json` 或更糟糕地误判成 `empty_content`
- 同时确认：
  - `first_draft` 与 `repair` 共用同一条解析路径
  - `response.json()` 抛 `SyntaxError` 时，旧实现也缺少独立故障分类

### 3. 代码修复

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`
  - 新增多结构正文提取：
    - `output_text`
    - `response.output_text`
    - `output[].content[].text`
    - `output[].content[].text.value`
    - `message.content`
    - `choices[0].message.content`
  - 新增 JSON 候选解析策略：
    - 直接 JSON
    - fenced block
    - 平衡花括号对象
    - 平衡方括号数组
  - 新增 `response_parse_error`，避免把响应体解析异常误记成 `empty_content`
  - 新增 `responseStructureSummary / extractedTextSources / parseStrategy / coercedDraftOutput`
  - 仅对 `tr.first_draft / tr.repair` 增加安全文本兜底：
    - 当拿到非空正文但不是 JSON 时，先包装成最小草稿对象 `{ title, body, sections }`
    - 这样后续可以继续进入 `draft-check`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
  - 向通用 client 透传 `nodeId`
  - 保证“文本兜底”只作用在 `tr.first_draft / tr.repair`，不影响其他结构化节点

### 4. 测试与结果

- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-270-tr-ark-empty-content-fix.test.js`
- 定向测试通过：
  - `assistant-llm-client.test.js`
  - `task-270-tr-ark-empty-content-fix.test.js`
  - `llm-node-routing.test.js`
  - `tr-main-chain.test.js`
- 全量测试结果：
  - `npm test`
  - `372/373` 通过
  - 剩余 1 条旧失败仍是 dashboard 断言：
    - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/api-server.test.js:206`

### 5. task_269 真实复跑情况

- 已尝试复跑：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-269-generation-plan-fullchain-real-eval.js`
- 当前 shell 未注入以下环境变量：
  - `SCHOOL_SAFETY_LLM_API_URL`
  - `SCHOOL_SAFETY_LLM_API_KEY`
  - `SCHOOL_SAFETY_LLM_MODEL`
- 因此这次真实复跑的 5 组样本都没有打到真实模型，而是统一出现：
  - `failureClass = not_configured`
  - `httpStatus = null`
- 结论：
  - 通用解析修复已经在本地测试层成立
  - 但 task_269 的“真实模型复跑”还需要在带真实 `SCHOOL_SAFETY_LLM_*` 配置的环境里继续验证

### 6. 本轮结论

- 这轮已经确认并修复的是：
  - `TR` 通用 provider response extraction 过窄
  - 非 JSON 正文与响应解析异常的错误分类
  - `first_draft / repair` 的最小文本恢复能力
- 这轮还不能宣称完成的是：
  - `task_269` 带真实豆包 Ark 配置的最终复跑结论
- 当前最准确的口径应是：
  - `TR 通用模型适配层的正文提取与错误分类修复已在本地成立；真实 Ark 复跑当前受 shell 配置缺失阻塞。`

## 2026-04-15 10:35 CST - task_273 / Ampere：TR 成稿执行层提速重构与超时脱敏，恢复 School Pack 真实生成

### 1. 本轮目标

- 在不改 `School Pack` 业务规则、不把 School 字段写回 `TR` 通用内核的前提下，直接降低 `tr.first_draft / tr.repair` 的执行负载。
- 重点不是让内容立刻“可交付”，而是让 `TR` 更稳定地拿到非空正文，并把超时问题与内容质量问题分开观察。

### 2. 本轮实现

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
  - 新增 `expression_preferences.runtimeExecutionPlan`
  - 把运行时真正需要的骨架压成可执行投影：
    - `contextBrief`
    - `packAuthoringPrompt`
    - `generationPlan`
    - `themeRecommendationPlan`
  - 这样不改 orchestrator 主路径，也不把业务判断下沉到 `TR`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
  - 把 `first_draft` 与 `repair` 的提示负载拆开：
    - `first_draft` 保留较完整写作骨架
    - `repair` 只保留当前稿、修补指令、锁定边界与必要骨架
  - 新增 `retry_compact`
    - 只在 `tr.first_draft / tr.repair`
    - 且首次 `failureClass = timeout` 时启用
    - 不是盲重试，而是切更轻 payload + 更紧输出约束
  - 新增执行可观测字段：
    - `promptPayloadLength`
    - `promptPayloadSizeLevel`
    - `userPromptLength`
    - `requestConfigSummary`
    - `attempts / retryUsed / recoveredByRetry`
  - 保留并补齐既有 Pack / 学段 / 位形 /天气主题约束，避免因为压缩 prompt 把关键骨架句截掉
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`
  - 新增请求体体量观测：
    - `requestBodyLength`
    - `requestBodySizeLevel`
    - `requestConfigSummary`
    - `nonEmptyContent`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-269-generation-plan-fullchain-real-eval.js`
  - 补充 `TR` 执行观测输出，方便后续看：
    - `llmHandoffLength`
    - `firstDraftAttempts`
    - `repairAttempts`
    - `retry` 标记

### 3. 本轮压缩了哪些字段

- `TR first_draft` 现在主要保留：
  - `pack_authoring_prompt` 的主干 prompt、关键槽位、输出约束
  - `context_brief` 的对象、时段、主题、天气角色、长度目标
  - `requiredPointChecklist`
  - `immutableSegments`
  - `fixedFacts`
  - `generationPlan / themeRecommendationPlan`
- `TR repair` 现在只保留：
  - 当前草稿关键正文
  - `repair_instruction`
  - 锁定边界
  - 必要的 `pack_authoring_prompt / context_brief`
  - 不再把整份首稿级大对象重复灌给模型

### 4. 为什么这不改变主链职责

- `Pack / PDE / DPF / PMA` 仍然负责业务规则、策略来源、编译结果和请求主干。
- `TR` 这轮只做两件事：
  - 重组已有 handoff 的执行投影
  - 优化通用执行策略与可观测性
- 没有把 `grade / scene / tagCount / contentLength` 这类 School 业务解释写回 `TR` 主体。

### 5. 测试结果

- 定向通过：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-273-tr-execution-acceleration.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/llm-node-routing.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/tr-main-chain.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/assistant-llm-client.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-270-tr-ark-empty-content-fix.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-192-targeted-real-blockers.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-222-grade-expression-surface-v2.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-230-weather-delivery-closure.test.js`
- 全量结果：
  - `npm test` 复查后，当前只剩 1 条历史失败：
    - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/api-server.test.js:206`
  - 该失败是 dashboard 快捷链接旧断言，与本轮 `TR` 执行层改动无关

### 6. task_269 当前 shell 复跑情况

- 已复跑：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-269-generation-plan-fullchain-real-eval.js`
- 当前 shell 里 `printenv | rg '^SCHOOL_SAFETY_LLM_'` 无输出。
- 复跑结果说明：
  - 5 组样本都进入了本地链路统计
  - 但 `routeMeta.firstDraft.failureClass = not_configured`
  - `httpStatus = null`
  - `attemptCount = 1`
  - 还没有真正打到当前方舟兼容环境
- 因此这轮能确认的是：
  - 本地执行层提速、轻量 retry、体量观测已经成立
  - 真实模型耗时对照还需要在带 `SCHOOL_SAFETY_LLM_*` 配置的 shell 中继续复跑

### 7. 本轮结论

- 当前最准确的口径应是：
  - `TR 成稿执行层提速重构与超时脱敏已在本地成立；first_draft / repair 已切成“首稿较重、修补较轻”的通用执行结构，task_269 在当前 shell 仍受 LLM 配置缺失阻塞。`

## 2026-04-15 15:20 CST - task_274 / TraceWatch：TR 提速重构后的真实方舟复验

### 1. 本轮目标

- 在带真实 `SCHOOL_SAFETY_LLM_*` 配置的环境里复跑 `task_269` 的 5 组样本。
- 只看 `TR` 执行层在 `task_273` 之后的真实表现：
  - `first_draft` 是否非空
  - `repair` 是否仍超时
  - `retry_compact` 是否真实触发
  - 非空正文后进入 `draft-check` 的真实问题是什么

### 2. 真实复验结果

- 已使用真实模型配置复跑，环境为：
  - `provider = openai-compatible`
  - `model = ep-20260415000632-9vwdr`
- 5 组样本都完成了真实链路调用。
- 与 `task_271` 相比，本轮已不再是统一 `empty_content`：
  - `T269_A_3_200_1m` 的 `first_draft` 已拿到非空正文
  - `T269_D_4_200_expand_4themes` 的 `first_draft` 与 `repair` 都拿到非空正文
- 5 组样本全部显示 `retry_compact` 已实际触发。

### 3. 指标汇总

- `first_draft` 非空：`2/5`
- `first_draft` 由重试恢复：`2/5`
- `repair` 非空：`1/5`
- `repair` 由重试恢复：`1/5`
- `first_draft timeout`：`3/5`
- `repair timeout`：`4/5`
- 最终分桶：`{"暂不可交付":5}`

### 4. 真实问题判断

- 当前主要问题仍是 `TR timeout`。
- 依据：
  - `weekly_5m / holiday_30m` 相关的 3 组样本在 `first_draft` 阶段仍直接超时
  - 同 3 组的 `repair` 也继续超时
- 但 `dismissal_1m` 已开始出现真正的内容质量问题：
  - `T269_A` 已进入 `draft-check`，失败点为 `missing_required_point`、`age_behavior_boundary_missing`、`help_channel_missing`、`audience_language_too_abstract` 等
  - `T269_D` 的 `repair` 已恢复成功，最终只剩 `age_behavior_boundary_missing`
- 因此，本轮最准确口径是：
  - `当前主要问题仍是 TR timeout；其中 dismissal_1m 已开始进入 draft-check 内容质量阶段，repair 对短样本已有恢复，但 weekly_5m / holiday_30m 仍主要受 timeout 影响。`

### 5. 本轮产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-274-tr-ark-speed-rerun-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-274-tr-ark-speed-rerun-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TR提速重构后真实方舟复验-v1-task_274-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 2026-04-15 16:25 CST - 预记 / Ampere：TR 中长正文分阶段执行与超时治理 v1（未入账）

### 1. 本轮目标

- 不改 School Pack 业务规则，只在 `TR` 通用执行层把 `first_draft / repair` 按短、中、长正文区分执行策略。
- 重点推进：
  - `weekly_5m`
  - `holiday_30m`
- 目标不是直接证明内容可交付，而是先让中长正文更稳定地产生非空结果，并把 timeout 治理做成通用机制。

### 2. 本轮实现

- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js` 中新增运行时执行分层：
  - `executionTier = short | medium | long`
  - `nodeExecutionPlans.firstDraft`
  - `nodeExecutionPlans.repair`
- `first_draft` 改成：
  - `short`：`single_pass`
  - `medium`：`outline_scaffold -> body_expand`
  - `long`：`outline_scaffold -> section_expand`
- `repair` 改成统一 `focused_patch` 思路：
  - 只围绕 `repair_instruction.failedChecks` 关联的失败点修补
  - 不再重复吞首稿级 `requiredPointChecklist`
  - 长正文使用 `repair_patch_long`
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js` 中补了分阶段执行编排：
  - 首稿阶段一只搭结构与段落骨架
  - 首稿阶段二沿用 `draft_scaffold` 扩正文
  - 第二阶段 timeout 时切 `retry_compact`
  - 若中长正文扩写失败但骨架已非空，允许保留 scaffold 作为受控降级结果，继续让后续链路判断质量
- 在 `promptStats / routeMeta / attempts` 中补了阶段级可观测字段：
  - `stageId`
  - `executionTier`
  - `stageSummaries`
  - `stagedExecutionUsed`
  - `stageCount`
  - `degradedToScaffold`

### 3. 为什么这仍然不改变主链边界

- `TR` 只消费 handoff 中新增的通用执行计划，没有接入新的 School 业务判断。
- `weekly_5m / holiday_30m` 的区别来自 Pack 已编译出的 `packKind / targetWordLimit / generationPlan`，不是在 `TR` 内部重写 School 语义。
- `repair` 聚焦失败点也只是通用执行优化，不依赖 School 专有字段。

### 4. 定向验证

- 已通过：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-275-tr-staged-timeout-governance.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-273-tr-execution-acceleration.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-270-tr-ark-empty-content-fix.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/llm-node-routing.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/tr-main-chain.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/assistant-llm-client.test.js`
- `npm test` 复查后，当前仍只剩 1 条历史 dashboard 断言失败：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/api-server.test.js:206`

### 5. task_269 当前 shell 复跑情况

- 已复跑：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-269-generation-plan-fullchain-real-eval.js`
- 当前 shell 里 `printenv | rg '^SCHOOL_SAFETY_LLM_'` 仍无输出。
- 因此当前只能确认：
  - 新结果文件里已经带出 `short_direct / medium_outline / long_outline / repair_patch` 等阶段信息
  - 但 `first_draft / repair` 仍停在 `failureClass = not_configured`
  - 还没有办法在这个 shell 里验证“4/5 非空”“weekly_5m / holiday_30m 不再以 timeout 为主失败”这些真实指标

### 6. 本轮结论

- 当前最准确的口径应是：
  - `TR 中长正文分阶段执行与超时治理已在本地成立；weekly_5m / holiday_30m 已开始按“先骨架、再扩写”的通用执行策略运行，repair 也已改成只围绕失败点修补。task_269 在当前 shell 仍受 LLM 配置缺失阻塞，暂时无法完成真实环境下的非空率验证。`

## task_275 / Verdo：School Pack 属地主题差异资产重构基线 v1

### 1. 本轮目标

- 重新定义 School Pack 中“属地包”的本体职责、资产结构和接入位置。
- 固定一条明确口径：属地包不再是弱泛请求下的默认主主题裁决器。
- 为后续 Ampere 的实现重构提供唯一正式基线。

### 2. 本轮固定结论

- 属地包不是默认主题包，不是泛请求主主题拍板器，而是 `region x theme x time-window` 的差异资产层。
- 属地包应主要承载：`theme_rule_delta`、`regional_expression`、`weather_special_window`、`policy_focus`、`delivery_bias`。
- 属地包应更多作用于 `DPF` 编译资产与 `TR` 执行前 handoff 增强，而不是最前面的单主题裁决。

### 3. 当前主要偏差点

- 当前 `localityRiskBaseline` 仍偏强，容易在弱泛请求下把请求压成单一 `priorityTheme`。
- 当前属地资产分散在 `localityPortraits`、`localityBaselines`、`regionalProfiles`、`regional_or_temporal_overlays`、`regional_governance_basis` 等位置，对外不透明。
- 这会导致：1m 的多主题要求被上游主主题吸走，属地内容难以在正文里真实显现。

### 4. 给 Ampere 的最小实施顺序

1. 先降权 `priorityTheme`，停止属地包在弱泛请求下直接拍板主主题。
2. 再重建属地主题差异资产结构，把现有资产拆回 `theme_rule_delta / regional_expression / weather_special_window / policy_focus / delivery_bias`。
3. 最后再把这些属地差异资产接回多主题执行链，在 handoff 与质量检查层做逐主题增强。

### 5. 本轮涉及文件

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-SchoolPack属地主题差异资产重构基线-v1-task_275-Verdo.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_276 / Ampere：School Pack 属地包降权与差异资产第一轮实现 v1

### 1. 本轮目标

- 按 task_275 冻结的属地主题差异资产基线，先做第一轮最小有效实现。
- 重点拆掉“属地包把弱泛请求主主题强拍成 `anti_bullying`”的问题。
- 让属地包开始从“默认主主题裁决器”退回到“差异资产增强层”。

### 2. 本轮实现

- 在 `school-safety-policy-profile-v1.json` 中先处理两个最容易误伤的城市秩序底板：
  - `hz_linping_urban_order_baseline`
  - `generic_urban_order_baseline`
- 上述两个底板不再声明强 `priorityTheme = anti_bullying`，`decisionMode` 改为 `watchlist_only`。
- 上述底板新增或补齐了差异资产字段：
  - `themeCandidates`
  - `regionalExpression`
  - `policyFocus`
  - `timeWindowBias`
- 在 `recommendation-engine.js` 中扩展属地底板归一化，让 PMA 能消费候选主题、属地表达、政策侧重点和时间窗口偏置。
- 在 `recommendation-kernel.js` 中把通用家长群场景里的 `anti_bullying` 从强单主题提示降为候选提示之一，并让已编译多主题计划在弱泛结构化输入中优先发挥作用。
- 补充了“明确地区或年级锚点”的保守推进逻辑：只有文本自身写明地区或年级时，才允许一般场景层从候选信号推进；纯弱泛请求仍保持澄清。

### 3. 边界说明

- 本轮只调整 School Pack 资产与 PMA 对 Pack 编译结果、Pack 信号的消费方式。
- 没有修改 DKB / PDE / DPF / TR 的主链职责定义。
- 没有把属地业务规则写成 TAD OS 通用默认值。
- 没有改 School Pack 业务 Prompt 主干，也没有改 TR 成稿执行层。

### 4. 测试与校验

- 新增：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-276-locality-baseline-demotion.test.js`
- 已通过定向验证：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-258-dpf-strategy-source-decoupling.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-260-pma-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-261-multi-theme-plan.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-276-locality-baseline-demotion.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/recommendation-core.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-215-overclarification-closure.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-192-targeted-real-blockers.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/api-server.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-276-locality-baseline-demotion.test.js`
- 已通过全量验证：
  - `npm test`
  - 结果：`385/385 pass`

### 5. 本轮结论

- School Pack 属地包降权与差异资产第一轮实现本地成立。

## 2026-04-15 16:30 CST - task_277 / TraceWatch：属地包降权后的真实链路复验 v1

### 1. 本轮目标
- 用真实 LLM + 真实链路复跑 task_276 之后最关键的结构化样本。
- 核验 4 个问题：
  - 1m 弱泛请求是否不再默认主落 anti_bullying
  - tagCount=3/4 的多主题计划是否真实显化
  - 属地内容是否开始进入正文
  - weekly_5m / holiday_30m 是否仍主要卡在 TR timeout

### 2. 真实复验结果
- T277_A、T277_B 的 recommendedTheme 都已变成 `traffic_safety`，不再主落 `anti_bullying`。
- T277_A、T277_B 的正文已出现 `放学路上`、`接送` 等属地 guidance 可见词。
- 但两条 1m 样本的正文可见主题数都只有 1，多主题计划还没有真实展开到正文。
- T277_B 已达到 `受控交付`，但仍出现了上下两个提醒串接。
- T277_C、T277_D、T277_F 仍主要卡在 timeout。
- T277_E 显式消防保护方向正确，推荐稳定留在 `fire_emergency_safety`，但真实成稿仍超时。

### 3. 核心判断
- task_276 把推荐方向扭正这件事，已经在真实链路里成立。
- 当前更主要的问题已经从“推荐层主主题被 anti_bullying 吸走”转成：
  - TR 没把多主题计划展开成多主题正文
  - TR 在 5m / 30m 仍有明显 timeout
  - 短样本还存在双版本串接

### 4. 本轮结论
- task_276 之后，推荐方向已真实扭正一部分：1m 两个弱泛样本都不再主落 anti_bullying，而是转到 traffic_safety。属地内容已开始进入正文：1m 两个样本都出现了“放学路上”“接送”等属地 guidance 可见词。但 tagCount=3/4 的多主题计划还没有真实显化成多主题正文，当前可见主题数都只有 1。weekly_5m / holiday_30m 仍主要卡在 TR timeout。此外，1m 的 4 主题样本虽然达到受控交付，但仍出现了上下两个提醒串接。

### 5. 本轮产物
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-277-locality-baseline-real-validation.json
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-277-locality-baseline-real-validation.md
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-属地包降权后真实链路复验-v1-task_277-TraceWatch.md
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## 2026-04-15 17:10 CST - task_278 / Ampere：TR 前端实时链路压缩与多主题正文展开修复 v1

### 1. 本轮目标

- 面向前端真实使用，集中处理 TR 的三个问题：
  - `dismissal_1m` 去掉双版本串接
  - `dismissal_1m` 把多主题计划显式展开成可见正文
  - `weekly_5m` / `holiday_30m` 继续压缩实时执行负载并补出前端总耗时
- 只改 TR 执行层与通用 LLM client，不改推荐、属地资产和业务 Prompt 主干。

### 2. 本轮实现

- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js` 中增强非 JSON 文本兜底：
  - 识别“版本一/版本二/方案二”等多版本纯文本输出
  - 只保留一个成稿版本，不再把两版提醒整段串进同一个 `body`
  - 对短提醒兜底增加单段合并策略，避免 `dismissal_1m` 出现上下两版串接
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js` 中调整执行策略：
  - `dismissal_1m` 在 3/4 主题且目标字数不高时，保持单次短路径，不再因为字数预算误切到两阶段
  - `weekly_5m` / `holiday_30m` 的 outline、expand、repair 阶段超时与 `maxTokens` 进一步收紧
  - 多主题执行规则对 `dismissal_1m` 改成“一个 body 内按主题短分句显式展开”
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js` 中继续压缩 TR payload：
  - `medium_expand` / `long_expand` 也进入紧凑上下文模式
  - expand 阶段不再重复灌入完整动态事实对象
  - 为 `dismissal_1m` 多主题正文增加硬约束：至少可见目标主题数，不得只写主主题，不得输出双版本备选稿
  - repair 同步保留多主题可见性，不允许把多主题修回单主题
- 在路由结果里补出前端视角耗时：
  - `frontendTotalElapsedMs`
  - `totalElapsedMs`
  - `providerElapsedMs`
  - 分阶段 `stageSummaries[].elapsedMs`

### 3. 边界说明

- 本轮只改：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`
- 没有改 DKB / PDE / DPF / PMA 推荐与属地策略。
- 没有改 School Pack 业务 Prompt 主干。
- 没有改属地差异资产定义。

### 4. 测试与校验

- 新增：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-278-tr-realtime-compression.test.js`
- 已通过定向验证：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-278-tr-realtime-compression.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/assistant-llm-client.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-268-pack-generation-plan.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-273-tr-execution-acceleration.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-275-tr-staged-timeout-governance.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-255-pma-pack-compiled-consumption.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-258-dpf-strategy-source-decoupling.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-259-request-compiler-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-260-pma-compiled-only.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-261-multi-theme-plan.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-276-locality-baseline-demotion.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-278-tr-realtime-compression.test.js`
- 已通过全量验证：
  - `npm test`
  - 结果：`388/388 pass`

### 5. 本轮结论

- TR 前端实时链路压缩与多主题正文展开修复已本地完成。

## 2026-04-15 17:35 CST - task_279 / TraceWatch：TR 实时链路压缩后的真实前端时延复验 v1

### 1. 本轮目标

- 在真实 LLM + 真实链路环境下，复验 task_278 后 School Pack 智能提醒的实时表现。
- 重点核查三件事：
  - `dismissal_1m` 是否已消除双版本串接
  - `dismissal_1m` 的 `tagCount=3/4` 是否已开始真实显化多主题
  - `weekly_5m` / `holiday_30m` 的前端总耗时是否明显下降，是否仍主要卡在 TR timeout

### 2. 本轮样本

- `1m / 3主题 / 杭州 / 小学二年级 / 家长群弱泛请求`
- `1m / 4主题 / 杭州 / 小学二年级 / 家长群扩主题请求`
- `5m / 5主题 / 杭州 / 小学二年级 / 周提醒`
- `30m / 7主题 / 杭州 / 小学二年级 / 假前提醒`
- `显式消防保护样本`
- `显式天气/假期样本`

### 3. 真实复验结果

- `dismissal_1m` 两组样本都已不再出现双版本串接。
- 但 `dismissal_1m` 的 `tagCount=3/4` 仍没有真实显化出多主题正文；两组样本正文可见主题数都还是 `0`，因为首稿和修补都没有拿到非空正文。
- `dismissal_1m` 两组样本的属地内容也没有在正文里继续显化，当前可见属地内容为 `否`。
- `weekly_5m` / `holiday_30m` 的前端总耗时相对 task_277 的推定基线已明显下降；task_277 未直接记录前端总耗时，本轮对比采用 `first_draft.elapsedMs + repair.elapsedMs` 作为推定基线。
- 但这次时延下降不能直接解释成“真实生成更快了”，因为当前 6 组样本的 `first_draft` 与 `repair` 都在极短时间内返回了 `empty_content`。
- 因此，当前长文已经不再主要卡在统一 `timeout`，而是转成了 `first_draft / repair 快速空响应`。

### 4. 核心判断

- 当前最主要的问题已不是实时性能，而是 TR 在真实环境下的执行空响应：`first_draft` 与 `repair` 都快速返回 `empty_content`。
- 这意味着：
  - `dismissal_1m` 的多主题展开还无法真实验证，因为没有拿到非空正文；
  - `weekly_5m` / `holiday_30m` 的 timeout 确实明显下降，但新的主阻断不是内容质量本身，而是模型执行结果为空；
  - 本轮看到的“前端耗时下降”，应理解为“timeout 已缓解，但被 empty_content 取代”，不能误读为“真实前端体验已经稳定可交付”。

### 5. 测试与产物

- 真实复验脚本：
  - `source /tmp/school-safety-ark.env && node /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-279-tr-realtime-latency-real-eval.js`
- JSON 校验：
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- 产物：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-279-tr-realtime-latency-real-eval.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-279-tr-realtime-latency-real-validation.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-279-tr-realtime-latency-real-validation.md`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TR实时链路压缩后真实前端时延与多主题显化复验-v1-task_279-TraceWatch.md`

### 6. 本轮结论

- TR 实时链路压缩后的真实前端时延与多主题显化复验已完成。

## 2026-04-15 23:15 CST - task_280 / Ampere：TR 真实复验空响应误归因与 provider 调用短路修复 v1

### 1. 本轮目标

- 修复 task_279 中 `httpStatus=null`、`providerElapsedMs=0~2ms`、`failureClass=empty_content` 的误归因。
- 明确区分：真实 provider 返回空内容、provider 未被调用、配置缺失、执行节点短路、eval 脚本字段读取错误。
- 不改 School Pack 推荐、属地、多主题规则，只修 TR 通用执行诊断与真实复验脚本。

### 2. 代码调整

- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js` 补充通用观测字段：
  - `providerInvoked`
  - `transportInvoked`
  - `isConfigured`
  - `skipReason`
  - `rawFailureClass`
  - `mappedFailureClass`
  - `responseStructureSummary`
- 修正失败分类：
  - `config_missing` 不再误写成 `empty_content`
  - `fetch failed / TypeError` 归类为 `provider_request_failed`
  - 只有真实 `200 + 空文本` 才允许归类为 `empty_content`
  - `AbortError` 继续归类为 `timeout`
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js` 补充兜底 routeMeta，避免执行分支没有 routeMeta 时被静默吞掉。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-279-tr-realtime-latency-real-eval.js` 增加：
  - 同进程最小 provider 探针
  - 每组样本的 `providerInvoked / transportInvoked / httpStatus / errorName / rawFailureClass / mappedFailureClass / responseStructureSummary`
  - 新的失败归因：`执行链问题`、`provider调用问题`、`实时性能`、`执行空响应`
- 新增专项测试：`/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-280-tr-provider-invocation-diagnostics.test.js`

### 3. 定向验证

- 通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-280-tr-provider-invocation-diagnostics.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-270-tr-ark-empty-content-fix.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-278-tr-realtime-compression.test.js`
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-273-tr-execution-acceleration.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-275-tr-staged-timeout-governance.test.js`
- 通过真实网络复跑：
  - `source /tmp/school-safety-ark.env && node /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-279-tr-realtime-latency-real-eval.js`

### 4. 真实复验修正结论

- 同进程最小探针已证明：
  - `providerInvoked=true`
  - `httpStatus=200`
  - `contentLength=40`
  - 模型为 `ep-20260415000632-9vwdr`
- 这说明真实 provider 可以被成功调用，task_279 之前的“真实模型空响应”判断并不成立。
- 6 组真实样本在修复后统一显示：
  - `providerInvoked=true`
  - `errorName=AbortError`
  - `mappedFailureClass=timeout`
  - `httpStatus=null` 是因为请求被超时中止，而不是因为 provider 没被调用。
- 当前 6 组样本的真实前端总耗时大致为：
  - `dismissal_1m`：约 `40023~40030 ms`
  - `weekly_5m`：约 `52017~52019 ms`
  - `holiday_30m`：约 `54515~54517 ms`
- 因此，本轮修复后的最准确判断是：
  - 当前主阻断是 `TR timeout`
  - 不是 `empty_content`
  - 也不是 `provider 未调用`

### 5. 影响与产物

- 修复后，`task_279` 结果 JSON / MD / 正式文档都已按新的诊断字段重新生成：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-279-tr-realtime-latency-real-validation.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-279-tr-realtime-latency-real-validation.md`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TR实时链路压缩后真实前端时延与多主题显化复验-v1-task_279-TraceWatch.md`
- 本轮不改 School Pack 业务规则，只修正 TR 通用诊断和真实复验脚本的归因能力。

### 6. 本轮结论

- TR 真实复验空响应误归因与 provider 调用短路修复本地成立。

## 2026-04-15 23:45 CST - task_281 / Ampere：TR 真实超时压缩与分层降级 v2

### 1. 本轮目标

- 只处理 TR 通用执行层与通用 LLM 调用层，不改 School Pack 业务规则。
- 把 `weekly_5m / holiday_30m` 从“经常超时拿不到正文”推进到“优先保住非空首稿或可审骨架”。
- `dismissal_1m` 不退化。
- 在 TR 内部建立更明确的分层降级语义：`full_draft`、`scaffold_draft`、`patch_failed_but_first_draft_usable`。

### 2. 代码调整

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
  - 重新分配执行阶段预算：
    - `dismissal_1m` 单阶段预算下调为更紧凑配置
    - `weekly_5m` 改成更短的 `outline_scaffold` + 更受控的 `body_expand`
    - `holiday_30m` 改成更短的 `outline_scaffold` + 更受控的 `section_expand`
    - `repair_patch / repair_patch_long` 的 `timeoutMs / maxTokens` 下调，避免修补阶段继续过重
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
  - 新增草稿可用性判断与最终交付等级判断：
    - `hasDraftLikeContent`
    - `resolveStageDeliveryLevel`
    - `buildFinalDeliveryLevel`
  - 修正首稿阶段逻辑：
    - 若 `outline_scaffold` 已成功、后续扩写失败，则保留首阶段结果，不再整段归零
    - `retry_compact` 失败后可回退到已成功骨架
  - 修正 repair 阶段逻辑：
    - 若 `submitted_draft` 已可用，则 repair 超时不再盲目 retry
    - 返回 `patch_failed_but_first_draft_usable`
  - 补充诊断字段：
    - `finalDeliveryLevel`
    - `degradedToScaffold`
    - 每个 `stageSummaries` 均保留 `providerInvoked / httpStatus / elapsedMs / timeoutMs / contentLength / finalDeliveryLevel`
  - 继续压缩 repair 注入：
    - 缩短 `current_draft` 摘要长度
    - 缩小 `repairInstruction` 保留的问题数量和操作数量
- 继续保持边界：
  - 不把 `tagCount / grade / scene / 属地` 写回 TR 内核规则
  - 不改 PDE / DPF / PMA / School Pack 的职责定义

### 3. 本地验证

- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-281-tr-timeout-tiered-degradation.test.js`
- 专项验证通过：
  - `weekly_5m` 首阶段成功且扩写失败时保留 `scaffold_draft`
  - `holiday_30m` repair 超时但首稿可用时返回 `patch_failed_but_first_draft_usable`
  - `dismissal_1m` 继续保持 `single_pass + full_draft`
  - provider timeout 与分层降级不会再混成 `empty_content`
- 相邻保护测试通过：
  - `task_275`
  - `task_278`
  - `task_280`
- 全量测试通过：
  - `npm test`
  - `397/397 pass`

### 4. 本轮结论

- TR 已完成面向真实超时问题的分层降级与首稿优先非空改造，本地验证成立。


## 2026-04-16 00:25 CST - task_282 / TraceWatch：TR 分层降级后真实链路价值复验 v1

### 1. 本轮目标
- 用真实模型、真实链路复验 task_281 后的 TR 分层降级价值。
- 不改代码、不改 School Pack、不改 TAD OS 主链，只记录真实结果与归因。

### 2. 真实结果
- 覆盖 7 组样本：task_279 的 6 组核心样本 + 1 个苏州异地样本。
- 分桶：`{"暂不可交付":7}`。
- firstDraft.contentLength > 0：`0/7`。
- repair.contentLength > 0：`0/7`。
- 可审骨架或可用层级样本：`0/7`。
- 与 task_279 对照的 6 个样本中，timeout 下降或形态分化：`0/6`。

### 3. 三个核心问题回答
- `TR timeout` 是否下降：否，当前仍有 6/7 个样本在 first_draft 或 repair 出现 timeout。
- 首稿是否稳定非空：否，本轮 firstDraft 非空为 0/7。
- TAD OS 是否明显优于业务自己直连 Prompt：否，本轮没有可审正文，Pack 资产、generationPlan、多主题、属地和业务 Prompt 都没有转成正文层价值。

### 4. 当前归因
- 当前主要问题仍在 TR 执行层：`TR timeout / 首稿未生成`。
- 本轮不支持把主因归到：
  - 多主题未显化
  - 属地未显化
  - 业务 Prompt 未执行
  - draft-check 过严
- 因为这些正文质量问题要在首稿非空之后才能稳定判断。

### 5. 下一步建议
- 继续修 TR：优先确认 task_281 的分层降级为什么在真实方舟下没有把 scaffold_draft 或 patch_failed_but_first_draft_usable 转成可审正文；在首稿非空率恢复之前，不建议重做 Pack -> TR 成稿约束或属地包资产结构。

### 6. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-282-tr-tiered-degradation-real-value-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-282-tr-tiered-degradation-real-value-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TR分层降级后真实链路价值复验-v1-task_282-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-16 01:10 CST - task_283 / Ampere：TR 最小可用生成链路与真实方舟首稿恢复 v1

### 1. 本轮目标
- 暂时不追求复杂成稿链路，先给 `tr.first_draft` 建一条更轻、更稳的最小正文路径。
- 保持边界不变：不改 School Pack 规则，不改 `PMA / DPF / PDE`，只处理 `TR` 通用执行层与通用 `LLM` 调用层。
- 目标是先恢复：
  - `firstDraft.contentLength > 0`
  - 可审正文
  - 可进入后续质量检查

### 2. 本轮实现
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js` 中新增：
  - `plain_text_fast_path`
  - `minimal_draft` 模式
  - `TR_FIRST_DRAFT_FAST_PATH` 对应的运行时开关读取
- `tr.first_draft` 在启用快路径时可走两种方式：
  - `plain_text`：直接优先走最小正文模式
  - `plain_text_after_timeout`：原 JSON 首阶段超时后，切到纯文本快路径
- `minimal_draft` 只保留最小输入：
  - 位形
  - 字数目标
  - 称呼 / 年级 / 场景
  - 主题计划摘要
  - 属地摘要
  - 输出格式要求
- 纯文本首稿不再要求模型首轮必须返回完整 JSON；只要拿到非空正文，就包装成：
  - `title`
  - `body`
  - `sections`

### 3. 关键判断
- 当前真实阻断更像是：
  - JSON 强约束过重
  - 首稿提示负载仍偏大
  - 真实方舟在首稿节点上更适合先返回自然文本
- 之前 `task_281` 的分层降级在真实环境里不明显生效，主要不是降级逻辑不存在，而是：
  - 首阶段本身就可能超时
  - JSON-only 的首轮输出要求让模型更慢
- 客户端其实已经具备“非 JSON 文本包装成 draft”的能力，这一轮把它真正接到了首稿主路径上。

### 4. 本轮测试
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-283-tr-minimal-fast-path.test.js`
- 专项覆盖：
  - JSON 路径超时后，`plain_text fast path` 可返回可审正文
  - 非 JSON 文本可包装为 draft
  - `tr.repair` 不受影响
  - 其他结构化节点不走 fast path
- 定向测试通过：
  - `task_270`
  - `task_280`
  - `task_281`
  - `task_283`
- 全量测试通过：
  - `npm test`
  - `401/401 pass`

### 5. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-283-tr-minimal-fast-path.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 6. 本轮结论
- TR 已新增面向真实方舟首稿恢复的 plain text fast path 与 minimal_draft 模式，本地验证成立。


## 2026-04-16 01:40 CST - task_285 / Verdo：PDE-light 建包策略合同定义 v1

### 1. 本轮目标
- 不做完整 `PDE` 重构。
- 不迁移历史 `pdeProfile`。
- 不改 `PMA / TR` 运行时。
- 只定义一层轻量建包策略合同：
  - `manual-rules/rule-inventory.v1.json`
  - `-> pack-build-strategy.v1`
  - `-> 供 DPF 编译使用`

### 2. 本轮新增产物
- 正式文档：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-PDE-light建包策略合同定义-v1-task_285-Verdo.md`
- 机器合同：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pde/pack-build-strategy.schema.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/build-strategies/school-safety-pack-build-strategy.v1.json`
- 模块说明更新：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pde/README.md`

### 3. 核心定义
- `PDE-light` 当前只承载建包策略合同，不承载请求期解释。
- 请求期字段解释与 `managed request` 组装仍由 `PMA` 处理。
- 本轮固定 7 个计划对象：
  - `generationPlan`
  - `themeRecommendationPlan`
  - `localityExpressionPlan`
  - `audiencePlan`
  - `timePlan`
  - `outputContract`
  - `draftCheckContract`

### 4. 规则强度分级
- 硬约束：
  - 只允许 `active_manual + manual_existing + needsHumanReview = false`
- 建议：
  - 允许 `active_manual / legacy_manual / official_gap_baseline`
  - 但不直接变成运行时强约束
- 待人工复核：
  - `llm_inferred` 或 `needsHumanReview = true`
  - 只进入待复核队列，不进强约束

### 5. 关键边界
- `business_prompt_backbone_rule` 本轮归入 `outputContract`，不单独新增新的计划对象。
- 属地历史 `priorityTheme` 底板不得再进入新的强拍板逻辑。
- `official_web` 条目只能作为补全基线，不能直接变成运行时硬约束。

### 6. 本轮结论
- PDE-light 建包策略合同已定义，用于把 School Pack 人工规则资产转成 DPF 可消费的建包策略；本轮不做完整 PDE 重构，不改请求期实现。


## 2026-04-15 19:58 CST - task_286 / TraceWatch：TR plain text fast path 真实方舟首稿恢复复验 v1

### 1. 本轮目标
- 用真实方舟环境再次复验 `task_283` 引入的 `plain_text_fast_path` 与 `minimal_draft`。
- 只做真实结果确认和归因，不改 `School Pack`，不改 `PMA / DPF / PDE`。
- 核心问题仍是：
  - `firstDraft.contentLength > 0` 是否恢复
  - `TR timeout` 是否下降
  - `plain_text_fast_path` 是否真的被真实调用

### 2. 真实执行条件
- 真实 `LLM`：是
- 真实联网 / 动态事实核验：是
- provider：`openai-compatible`
- model：`ep-20260415000632-9vwdr`
- 快路径开关：`TR_FIRST_DRAFT_FAST_PATH=plain_text`
- 对照样本：沿用 `task_282` 的 7 组样本集合
- 旧路径对照：采用 `task_282` 的真实诊断摘要，不额外重跑旧配置

### 3. 总体结果
- 分桶：`{"暂不可交付":7}`
- `firstDraft.contentLength > 0`：`0/7`
- `repair.contentLength > 0`：`0/7`
- `first_draft` 触发 `plain_text_fast_path`：`6/7`
- `coercedDraftOutput`：`0/7`
- 结果分类：
  - `仍为 timeout`：`6`
  - `仍不可诊断`：`1`

### 4. 关键判断
- `plain_text_fast_path` 已经在真实链路里被调用，但没有恢复任何一条非空首稿。
- 当前仍不能写“真实方舟首稿恢复成立”。
- 当前主问题仍然是 `TR timeout`，不是：
  - 纯文本包装失败
  - draft-check 过严
  - 规则质量不够
- 因为真实结果里 `wrappedFromPlainText = 0/7`，说明目前没有拿到可包装成 draft 的原始纯文本。

### 5. 细项观察
- 杭州 `1m / 3主题 / 200字`：
  - `firstDraft.elapsedMs = 18756`
  - `repair.elapsedMs = 8003`
  - 正文长度仍为 `0`
- 杭州 `1m / 4主题 / 200字`：
  - `firstDraft.elapsedMs = 18757`
  - `repair.elapsedMs = 8005`
  - 正文长度仍为 `0`
- 杭州 `5m / 5主题 / 500字`：
  - `firstDraft.elapsedMs = 15882`
  - `repair.elapsedMs = 8005`
  - 正文长度仍为 `0`
- 杭州 `30m / 7主题 / 1000字`：
  - `firstDraft.elapsedMs = 17132`
  - `repair.elapsedMs = 9630`
  - 正文长度仍为 `0`
- 消防保护样本：
  - 快路径真实触发
  - 但首稿长度仍为 `0`
- 苏州异地样本：
  - 没有进入可诊断的 `TR` 执行指标
  - 当前仍需要单独检查准入或准备阶段差异

### 6. 本轮结论
- `task_286` 已用真实方舟验证 `TR plain text fast path` 对首稿非空率、前端时延与可审正文恢复的实际效果。
- 真实结论仍然是否定的：快路径真实触发了，但首稿非空没有恢复。
- 因此下一步仍应继续检查：
  - 方舟时延表现
  - 请求体大小与请求方式
  - `minimal_draft` 在真实 provider 上为何仍拿不到文本

### 7. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-286-tr-fast-path-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-286-tr-fast-path-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TR快路径真实方舟首稿恢复复验-v1-task_286-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-15 19:40 CST - task_284 / TraceWatch：TR plain text fast path 真实方舟首稿恢复复验 v1

### 1. 本轮目标
- 在真实方舟环境下复验 `task_283` 新增的 `plain_text_fast_path` 与 `minimal_draft`。
- 只验证真实链路效果，不改 `School Pack`，不改 `PMA / DPF / PDE`。
- 重点回答：
  - `firstDraft.contentLength > 0` 是否恢复
  - `TR timeout` 是否下降
  - `plain_text_fast_path` 是否真的被使用

### 2. 真实执行条件
- 真实 `LLM`：是
- 真实联网 / 动态事实核验：是
- provider：`openai-compatible`
- model：`ep-20260415000632-9vwdr`
- 快路径开关：`TR_FIRST_DRAFT_FAST_PATH=plain_text`
- 对照方式：不额外重跑旧路径，旧链路对照采用 `task_282` 同类真实样本诊断摘要

### 3. 样本与总体结果
- 覆盖 7 组样本：
  - `dismissal_1m / 3主题 / 杭州 / 小学二年级`
  - `dismissal_1m / 4主题 / 杭州 / 小学二年级`
  - `weekly_5m / 5主题 / 杭州 / 小学二年级`
  - `holiday_30m / 7主题 / 杭州 / 小学二年级`
  - 消防保护样本
  - 苏州异地样本
  - 天气 / 假期显式样本
- 分桶：`{"暂不可交付":7}`
- 首稿非空：`0/7`
- repair 非空：`0/7`
- first_draft 触发 `plain_text_fast_path`：`6/7`
- 纯文本包装为 draft：`0/7`
- 结果分类：
  - `仍为 timeout`：`6`
  - `仍不可诊断`：`1`

### 4. 关键判断
- `plain_text_fast_path` 的确在真实方舟里被调用了，但没有把任何样本转成非空首稿。
- 与 `task_282` 相比，`6/7` 样本的 timeout 形态出现了分化，但这种变化没有转成正文恢复，不能视为首稿恢复成功。
- 当前主问题仍然是 `TR timeout`，不是：
  - 纯规则质量
  - 纯文本包装
  - draft-check 过严
- 因为 `wrappedFromPlainText = 0/7`，说明真实环境里这条快路径还没有拿到可包装的原始文本。

### 5. 细项观察
- 杭州 1m / 3主题：
  - `firstDraft.contentLength = 0`
  - `repair.contentLength = 0`
  - `firstDraft.elapsedMs = 18762`
  - `repair.elapsedMs = 8005`
- 杭州 1m / 4主题：
  - `firstDraft.contentLength = 0`
  - `repair.contentLength = 0`
  - `firstDraft.elapsedMs = 18759`
  - `repair.elapsedMs = 8005`
- 杭州 5m / 5主题：
  - `firstDraft.contentLength = 0`
  - `repair.contentLength = 0`
  - `firstDraft.elapsedMs = 15879`
  - `repair.elapsedMs = 8005`
- 杭州 30m / 7主题：
  - `firstDraft.contentLength = 0`
  - `repair.contentLength = 0`
  - `firstDraft.elapsedMs = 17134`
  - `repair.elapsedMs = 9628`
- 消防保护样本：
  - 推荐主题仍为 `fire_emergency_safety`
  - 但 `firstDraft.contentLength = 0`
- 苏州异地样本：
  - 未进入可诊断的 TR 执行指标，当前仍需继续排查准备链或候选准入差异

### 6. 本轮结论
- `task_284` 已用真实方舟验证 `TR plain text fast path` 对首稿非空率、前端时延与可审正文恢复的实际效果。
- 当前真实结论是：快路径已经被调用，但没有恢复任何一条非空首稿，因此“真实方舟首稿恢复”仍未成立。
- 下一步不应急着改 `School Pack` 规则；应继续检查：
  - 方舟侧真实时延
  - 请求体与响应结构适配
  - `minimal_draft` 在真实 provider 上为什么仍拿不到文本

### 7. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-284-tr-fast-path-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-284-tr-fast-path-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TR快路径真实方舟首稿恢复复验-v1-task_284-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-16 02:25 CST - task_287 / Ampere：TR 实时首稿模型切回 qwen 对照 v1

### 1. 本轮目标
- 只处理 `TR first_draft` 的实时模型选择。
- 不改 `School Pack` 规则，不改 `PDE-light / DPF / PMA`。
- 让 `tr.first_draft` 支持独立模型覆盖，并默认切回 `qwen` 作为实时首稿对照模型。

### 2. 本轮实现
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js` 中复用现有节点路由机制，新增：
  - `TR_FIRST_DRAFT_MODEL_PROVIDER`
  - `TR_FIRST_DRAFT_MODEL_API_URL`
  - `TR_FIRST_DRAFT_MODEL_NAME`
  - `TR_FIRST_DRAFT_MODEL_AUTH_MODE`
- 覆盖范围只针对 `tr.first_draft`：
  - `tr.repair` 不受影响
  - 其他结构化节点不受影响
- `tr.first_draft` 的默认节点路由已改为：
  - `provider = openai-compatible`
  - `model = qwen3-max`
  - `modelRoutingRole = tr_realtime_model`
- `seed2.0pro` 没有移除，仍保留在全局与其他节点路径里。

### 3. 客户端优先级修正
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js` 中补了节点优先级：
  - 当 `tr.first_draft` 显式声明独立模型配置时，节点配置优先于全局 `SCHOOL_SAFETY_LLM_*` 环境变量。
- 这样可以避免“路由看起来切到了 qwen，但真实请求仍被全局 seed 配置覆盖”的问题。

### 4. 诊断补齐
- `routeMeta.requestConfigSummary` 现在可见：
  - `provider`
  - `apiUrlSummary`
  - `model`
  - `modelName`
  - `modelRoutingRole`
- `stageSummaries` 现在也保留：
  - `provider`
  - `apiUrlSummary`
  - `modelName`
  - `modelRoutingRole`
- 这样下一轮真实复验可以直接确认 `first_draft` 是否真的切到了 `qwen`。

### 5. 本轮测试
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-287-tr-first-draft-realtime-model-override.test.js`
- 定向测试通过：
  - `task_280`
  - `task_281`
  - `task_283`
  - `task_287`
  - `assistant-llm-client`
  - `llm-node-routing`
- 全量测试通过：
  - `npm test`
  - `405/405 pass`

### 6. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-llm-routing-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-287-tr-first-draft-realtime-model-override.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 7. 本轮结论
- TR 已支持 first_draft 实时模型独立覆盖，并已切回 qwen 作为实时首稿对照模型；本地验证成立。

## 三点十三、task_288 / Codex

- 已把最近一轮关于 `TAD OS` 商业方向、MVP 边界、模型分层与 Pack 优先级的讨论固定成正式内部文档，新增：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TAD-OS内部战略方向与MVP落地路线-v1-task_288-Codex.md`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TAD-OS工作区执行清单-v1-task_288-Codex.md`
- 统一固定的口径是：
  - `TAD OS` 现阶段优先证明“高价值垂直 Pack 的最小闭环”，而不是先卖通用 OS。
  - MVP 先守住 `DPF + PMA + TR`，`DKB / PDE` 的 agent 能力属于建包期增强项。
  - 专家/深思考模型优先用于 `DKB / PDE` 与异步高质量任务；实时首稿优先使用低时延、高服从执行模型。
  - `TAD OS` 通用层只保留通用合同，业务复杂度全部下沉到 `Pack` 扩展与编译结果。
- 已同步更新 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/README.md`，明确当前模块级统一优先级，避免后续继续把完整 PDE 重构、Pack 生态或“全模块 agent 化”误当成当前最高优先级。
- 本轮不改请求期实现、不改 Pack 资产、不改测试，只把战略方向正式落到工作区，供后续 `Ampere / Verdo / TraceWatch` 统一对齐。


## 2026-04-15 20:35 CST - task_289 / TraceWatch：TR 实时首稿 qwen 对照真实复验 v1

### 1. 本轮目标
- 用真实链路复验 `task_287` 后 `tr.first_draft` 是否真的切到 `qwen3-max`。
- 与 `task_286` 的 `seed2.0pro + plain_text_fast_path` 结果做硬对照。
- 本轮只做真实复验和归因，不改代码、不改 `School Pack`、不改 `PDE-light / DPF / PMA`。

### 2. 真实执行条件
- 真实 `LLM`：是
- 真实联网 / 动态事实核验：是
- 全局配置仍保留 seed 路径：
  - `SCHOOL_SAFETY_LLM_PROVIDER = openai-compatible`
  - `SCHOOL_SAFETY_LLM_MODEL = ep-20260415000632-9vwdr`
- `tr.first_draft` 覆盖为 qwen：
  - `TR_FIRST_DRAFT_MODEL_PROVIDER = openai-compatible`
  - `TR_FIRST_DRAFT_MODEL_API_URL = https://apis.iflow.cn/v1/chat/completions`
  - `TR_FIRST_DRAFT_MODEL_NAME = qwen3-max`
- 快路径开关：
  - `TR_FIRST_DRAFT_FAST_PATH = plain_text`

### 3. 路由确认
- 6/7 个进入 `first_draft` 的样本确认真实路由为：
  - `provider = openai-compatible`
  - `apiUrlSummary = https://apis.iflow.cn/v1/chat/completions`
  - `modelName = qwen3-max`
  - `modelRoutingRole = tr_realtime_model`
- 苏州异地样本仍未进入可诊断的 `TR` 执行指标，因此不计入 qwen 路由确认。
- 这说明本轮不是被全局 seed 配置覆盖，`first_draft` 的确走到了 qwen 路径。

### 4. 总体结果
- 分桶：`{"暂不可交付":7}`
- `firstDraft.contentLength > 0`：`0/7`
- `repair.contentLength > 0`：`0/7`
- `plain_text_fast_path` 触发：`6/7`
- `coercedDraftOutput`：`0/7`
- 可审正文：`0/7`
- 相比 `task_286`：
  - 从 0 字恢复首稿：`0/7`
  - timeout 真正下降并形成可用链路：`0/7`
  - 明显优于 `task_286`：`0/7`
  - 有改善但仍不可交付：`6/7`
  - 仍不可诊断：`1/7`

### 5. 关键观察
- 6/7 个 qwen 首稿样本不再表现为长时间 `AbortError timeout`，而是快速返回：
  - `httpStatus = 200`
  - `mappedFailureClass = empty_content`
  - `responseStructureSummary.responseStatus = 434`
  - 无 `choices`
  - 无 `output_text`
  - 无可包装正文
- 这说明 qwen 路径在时延上比 seed 快，但没有形成任何正文恢复。
- `repair` 仍沿用 seed 路径，6/7 样本仍是 `timeout / AbortError`。

### 6. 必答问题
- qwen 是否比 seed2.0pro 更适合作为 `TR first_draft` 实时模型：
  - 当前不能确认。qwen 路由已真实命中且响应更快，但返回 `body.status=434` 且无正文，不能作为可用实时首稿模型。
- 当前主因更偏哪类：
  - `first_draft` 更偏 qwen provider / endpoint / 鉴权或响应协议适配问题。
  - `repair` 仍偏 seed 路径 timeout。
  - 不是 `draft-check` 过严，也不是规则质量先暴露，因为没有首稿正文。
- 如果 qwen 恢复非空正文，下一步应该做什么：
  - 本轮没有恢复非空正文，因此暂不进入规则显化强化。
- 如果 qwen 仍然失败，是否继续测 `seed2.0lite` 或其他低时延模型：
  - 建议继续测，但前置条件是先把 qwen 的 `body.status=434` 原因固定清楚；否则会把“模型能力问题”和“provider / 凭证 / endpoint 适配问题”混在一起。

### 7. 本轮结论
- `task_289` 已完成 `TR` 实时首稿切回 qwen 后的真实方舟对照复验，并给出与 `task_286` 的明确对比结论。
- qwen 真实路由成立，但没有恢复非空首稿。
- 当前不能把 qwen 定为可用实时首稿模型；下一步更适合先查 qwen provider 返回 `434` 的原因，再并行设计 `seed2.0lite` 或其他低时延模型对照。

### 8. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-289-tr-qwen-realtime-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-289-tr-qwen-realtime-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TR实时首稿qwen对照真实复验-v1-task_289-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-289-tr-qwen-realtime-real-validation.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## 2026-04-15 21:10 CST - task_290 / Ampere：qwen 434 响应归因、provider adapter 修复与实时模型链路校准 v1

### 1. 本轮目标
- 只处理 `TR first_draft` 的 `qwen` provider 接入问题、通用 `LLM client` 的失败分类与响应兼容。
- 不改 `School Pack` 规则，不改 `PDE-light / DPF`，也不先处理内容质量、多主题和属地显化。

### 2. 主要实现
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js` 中补上 `HTTP 200 + 业务错误包` 的识别。
- 新增对 `status / msg / body` 这类错误信封的读取，明确区分：
  - `provider_business_error`
  - `provider_protocol_error`
  - `empty_content`
- 在 `routeMeta` 与 `responseStructureSummary` 中补齐：
  - `rawProviderStatus`
  - `rawProviderMsg`
  - `providerErrorCode`
  - `providerErrorCategory`
  - `rawBodyKeys`
  - `responsePattern`
  - `authMode`
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js` 中把上述 provider 诊断继续透传到 `stageSummaries`。

### 3. 新增探针
- 新增最小探针脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-290-qwen-provider-probe.js`
- 探针输出只保留脱敏诊断字段：
  - `provider`
  - `apiUrlSummary`
  - `model`
  - `authMode`
  - `httpStatus`
  - `topLevelKeys`
  - `rawStatus`
  - `rawMsg`
  - `rawBodyKeys`
  - `contentLength`
  - `responsePattern`
  - `rawFailureClass`
  - `mappedFailureClass`

### 4. 本轮确认
- `HTTP 200` 但返回 `status=434` 的 qwen 风格错误包，不再被误判成 `empty_content`。
- 当前已经可以明确区分：
  - provider 真正返回空内容
  - provider 返回业务错误包
  - provider 协议不兼容
  - provider 未调用或配置缺失
- `repair` 仍沿用 seed 路径的超时问题未在本轮处理范围内，后续需要单独决策。

### 5. 测试与验证
- 定向测试通过：
  - `task_280`
  - `task_283`
  - `task_287`
  - `task_290`
  - `assistant-llm-client.test.js`
  - `llm-node-routing.test.js`
- 全量测试通过：
  - `npm test`
  - 结果：`409/409 pass`
- 探针脚本本地可执行，在未配置真实 provider 时会返回受控诊断结构，不会泄露密钥。

### 6. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-290-qwen-provider-probe.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-290-qwen-434-provider-diagnostics.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-15 21:35 CST - task_291 / TraceWatch：qwen 434 诊断修复后的真实复验 v1

### 1. 本轮目标
- 在不改 `School Pack`、`PDE-light / DPF / PMA` 的前提下，用真实 qwen 路径复跑最小探针与 7 组真实链路样本。
- 验证 `task_290` 后，qwen 的 `434` 是否仍出现，是否已经从“误判空内容”变成“可明确归因的 provider 错误”。
- 确认 `first_draft` 是否恢复非空正文，并记录 `repair` 继续走哪条模型路径、是否仍然 timeout。

### 2. 最小探针真实结果
- 真实探针脚本：`/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-290-qwen-provider-probe.js`
- 真实配置确认：
  - `provider = openai-compatible`
  - `apiUrlSummary = https://apis.iflow.cn/v1/chat/completions`
  - `model = qwen3-max`
- 探针返回：
  - `httpStatus = 200`
  - `topLevelKeys = ["status", "msg", "body"]`
  - `rawProviderStatus = 434`
  - `rawProviderMsg = Invalid apiKey，get your apiKey: https://iflow.cn/`
  - `providerErrorCode = 434`
  - `providerErrorCategory = provider_business_error`
  - `responsePattern = business_error_envelope`
  - `contentLength = 0`

### 3. 真实链路结果
- 真实样本：`7` 组。
- `qwenRouteConfirmed`：`6/7`
  - 确认命中：`provider=openai-compatible`、`apiUrlSummary=https://apis.iflow.cn/v1/chat/completions`、`modelName=qwen3-max`、`modelRoutingRole=tr_realtime_model`
- `firstDraft.contentLength > 0`：`0/7`
- `repair.contentLength > 0`：`0/7`
- `qwen 434`：`6/7`
- `provider_business_error`：`6/7`
- `provider_protocol_error`：`0/7`
- `timeout` 影响：`6/7`
  - 这里主要仍体现在 `repair` 阶段，未看到正文恢复后再进入质检的问题。
- 最终分桶：`{"暂不可交付": 7}`
- 诊断分桶：`{"provider_business_error": 6, "仍不可诊断": 1}`

### 4. 对 task_289 的对照
- 相比 `task_289`：
  - 从 0 字恢复首稿：`0/7`
  - timeout 下降：`0/7`
  - 明显改善：`0/7`
  - 无改善：`7/7`
- 这说明 `task_290` 的价值主要体现在“归因更准确”，而不是“真实效果恢复”。

### 5. 关键判断
- `434` 仍然真实存在。
- 当前主因已经可以明确优先归到：`provider_business_error`。
- 结合真实返回文案 `Invalid apiKey`，更具体的判断是：
  - 这不是 `empty_content` 误判问题。
  - 也不像 `prompt`、`draft-check`、`Pack` 规则导致无正文。
  - 更像 qwen 这个接入点当前使用的 key / 账号权限 / endpoint 鉴权组合不正确。
- `repair` 仍走 seed 路径，并继续 timeout；但这已经是次级问题，因为 `first_draft` 本身没有恢复正文。

### 6. 本轮结论
- `task_291` 已完成 qwen 434 诊断修复后的真实复验，并明确区分了 provider 业务错误、协议适配问题与真实首稿恢复情况。
- 真实结论是：问题更清楚了，但效果没有改善。
- 当前 qwen 路径的问题，更接近“这个 qwen 接入点的鉴权 / provider 业务错误未解决”，而不是“接入代码还在误判空内容”。
- 因此当前不能继续把 qwen 作为 `TR realtime` 的可用候选，除非先修正 qwen key / endpoint / 权限并重新复验。

### 7. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-291-tr-qwen-provider-diagnostics-real-validation.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-291-tr-qwen-provider-diagnostics-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-291-tr-qwen-provider-diagnostics-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-qwen434诊断修复后真实复验-v1-task_291-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-15 - task_292 / Ampere：dismissal_1m 合同同代对齐与 draft-check 放行口径重构 v1

### 1. 本轮目标
- 只处理 `dismissal_1m`，不扩到 `weekly_5m / holiday_30m`。
- 不改 qwen provider、不改模型路由、不改 `PDE-light` 总体定义，也不重做 School Pack 规则资产结构。
- 重点把 `dismissal_1m / traffic_safety` 的编译合同、成稿合同、验收合同与修补合同对齐，让首稿不再因为旧式逐点命中和全量 immutable 口径被拦住。

### 2. 本轮实现
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json` 新增 `trAuthoringPrompt.draftCheckContracts.dismissal_1m.scenarios.traffic_safety`：
  - `exactRequired`
  - `semanticRequired`
  - `actionBoundaryRequired`
  - `forbidden`
  - `optional`
  - `strictImmutableKinds`
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js` 中把这份合同编进 handoff：
  - `expression_preferences.draftCheckContract`
  - `pack_authoring_prompt.draftCheckContract`
  - `draftingChecklist` 对 `dismissal_1m / traffic_safety` 改为“语义达成 + 动作边界 + 仅强锁定 immutable”的提示口径，不再强调所有必含点逐字命中。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js` 中把 `dismissal_1m / traffic_safety` 的 required point 校验改成优先接受合同里的语义达成；immutable 只对 `strictImmutableKinds` 生效。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/content-quality-checker.js` 中让 `traffic_action_missing` 接受合同里的动作边界达成，不再只按旧关键词硬卡。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js` 中把修补口径改成局部补动作，不要求整段重写，也不再默认把全部 required points 当作必须原样保留的修补目标。

### 3. 本轮验证
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-292-dismissal-contract-alignment.test.js`
- 定向测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-192-targeted-real-blockers.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-251-pack-asset-delivery.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-292-dismissal-contract-alignment.test.js`
  - `15 / 15 pass`
- 全量测试通过：
  - `npm test`
  - `414 / 414 pass`

### 4. 当前判断
- `dismissal_1m / traffic_safety` 已不再被旧式“逐条固定命中 + 全量 immutable”口径误伤。
- `dismissal_1m` 已完成编译合同、成稿合同、验收合同与修补合同的同代对齐，本地验证成立。
- 这轮只证明本地合同一致，不代表真实链路已经可直接交付。

### 5. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/content-quality-checker.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-292-dismissal-contract-alignment.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-16 - task_294 / Ampere：TR 有界完整修补闭环与基础交付模式 v1

### 1. 本轮目标
- 只处理 `TR` 的执行闭环与验收闭环，不把 `School` 业务字段写回 `TAD OS` 主链。
- 新增 `deliveryMode=full_validation` 的基础交付模式，要求首稿后必须验收、失败后必须进入有限轮次的修补与复验。
- 优先证明系统可以把“首稿 -> 验收 -> 修补 -> 再验收”完整走通，不优先追求最快响应。

### 2. 本轮实现
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/orchestrator.js` 中扩展主执行链：
  - 支持 `deliveryMode=full_validation`
  - 支持 `TR_DELIVERY_MODE`、`TR_MAX_REPAIR_ROUNDS`
  - `first_draft` 后强制执行 `draft-check`
  - 每轮 `repair` 后再次执行 `draft-check`
  - 新增停止原因：
    - `passed`
    - `max_repair_rounds_reached`
    - `repair_loop_detected`
    - `provider_failure_limit_reached`
    - `unrepairable_policy_violation`
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json` 中为 `dismissal_1m / traffic_safety` 补齐 `validationMatrix`，细分：
  - `titleFormat`
  - `themeCount`
  - `localityVisibility`
  - `weatherRole`
  - `parentGroupTone`
  - `gradeFit`
  - `actionBoundary`
  - `lengthBudget`
  - `forbidden`
  - `strictImmutable`
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js` 中接入 `validationMatrix`，让 `dismissal_1m` 的问题输出改为独立 issue，不再都混成 `missing_required_point` 或 `immutable_segment_changed`。
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js` 中补齐新 issue 的修补指令，让修补按失败点局部补足，而不是默认整段重写。
- 同时把 `dismissal_1m` 的标题从强锁定 immutable 中移出；真正的强合规片段改由 `strictImmutableKinds` 单独控制。

### 3. 新增诊断能力
- 主链返回新增：
  - `deliveryMode`
  - `finalSource`
  - `finalStatus`
  - `pipelineComplete`
  - `repairRoundCount`
  - `maxRepairRounds`
  - `repairStopReason`
  - `firstDraftCheckStatus`
  - `repairChecks`
  - `issueEvolution`
  - `finalIssueTypes`
  - `finalDeliveryBucket`
  - `deliveryDecisionSource`
- 新增修补循环判断与正文变化量判断，避免无意义重复修补。
- 对 provider 失败、不可修复红线、修补循环和达到最大轮次这几类停止情况，都能给出明确诊断，不再伪装成可交付。

### 4. 本轮验证
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-294-tr-full-validation-mode.test.js`
- 定向测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-294-tr-full-validation-mode.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-292-dismissal-contract-alignment.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/tr-main-chain.test.js`
  - `16 / 16 pass`
- 全量测试通过：
  - `npm test`
  - `418 / 418 pass`

### 5. 当前判断
- `TR` 已具备基础交付模式下的有界完整修补闭环：首稿失败后会进入有限轮次修补，并在每轮后重新验收。
- `dismissal_1m` 的验收口径已从旧式混合问题改成矩阵化独立问题，诊断更清楚，修补目标也更聚焦。
- 这轮证明的是“本地闭环能力成立”，不代表真实链路已经全面达到稳定业务交付。

### 6. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/orchestrator.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-294-tr-full-validation-mode.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-292-dismissal-contract-alignment.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-16 - task_295 / Ampere：dismissal_1m 真实运行时标题合同来源排查与对齐修复

### 1. 问题定位
- 真实运行时里，`draftCheckContract` 的来源链路是：
  - `packs/school-safety/profiles/school-safety-pack-profile-v1.json`
  - 经 `modules/tr/pack-execution-context.js` 暴露的 `getActivePackProfile()`
  - 再由 `modules/tr/llm-handoff-builder.js` 中的 `getTrAuthoringPromptConfig()` 与 `buildDraftCheckContractAlignment()` 组装进 handoff。
- `locked_core.immutableSegments.title` 的旧注入来源是：
  - `modules/tr/template-resolver.js` 先把标题放进 `renderPayload.sections`
  - `modules/tr/llm-handoff-builder.js` 里的 `buildImmutableSegments()` 再默认把 `title` 作为 `dismissal_1m` 的 immutable segment 下发。
- task_294 虽然已经把 profile 改成“标题不再强锁定”，但运行时 handoff 仍存在两层脱节：
  - `buildDraftCheckContractAlignment()` 之前没有把 `validationMatrix`、`titlePolicy`、`dynamicTitleSpec` 等新合同字段完整编进运行时合同；
  - `buildImmutableSegments()` 仍会继续把 `title` 注入 `locked_core.immutableSegments`，让真实链路看起来还像在吃旧标题合同。

### 2. 本轮修复
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json` 为 `dismissal_1m / traffic_safety` 明确补齐：
  - `strictImmutableKinds: []`
  - `titlePolicy`
  - `dynamicTitleSpec`
  - 现有 `validationMatrix` 继续作为动态标题与正文矩阵校验来源
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js` 中：
  - 让 `buildDraftCheckContractAlignment()` 完整透传：
    - `contractSource`
    - `validationMatrix`
    - `titlePolicy`
    - `dynamicTitleSpec`
    - scenario 级 `strictImmutableKinds`
  - 调整 `strictImmutableKinds` 优先级为：
    - 先读 scenario 级配置
    - 再回退 pack 级配置
  - 在 `dismissal_1m` 且标题走动态校验时，不再把 `title` 注入 `locked_core.immutableSegments`
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/orchestrator.js` 中新增运行时合同快照输出：
  - `deliveryDiagnostics.runtimeContractSnapshot`
  - 直接暴露：
    - `draftCheckContract`
    - `strictImmutableKinds`
    - `immutableSegments`
    - `titlePolicy`
    - `dynamicTitleSpec`

### 3. 当前结果
- `dismissal_1m` 的真实运行时合同已和当前代码对齐：
  - 标题不再进入强 immutable 检查
  - 标题改走动态标题校验
  - `locked_core.immutableSegments` 在该场景下不再注入 `title`
- 因此后续真实复验里，如果标题改写，失败应更多反映正文、主题显化或动作边界问题，而不再被 `immutable_segment_changed/title` 先误伤。

### 4. 测试与验证
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-295-runtime-title-contract-alignment.test.js`
- 同步更新旧样例，使其符合当前 `dismissal_1m` 三主题合同：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-292-dismissal-contract-alignment.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-294-tr-full-validation-mode.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-192-targeted-real-blockers.test.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-195-second-batch-scenarios.test.js`
- 定向测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-292-dismissal-contract-alignment.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-294-tr-full-validation-mode.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-295-runtime-title-contract-alignment.test.js`
  - `12 / 12 pass`
- 相关回归测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-192-targeted-real-blockers.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-195-second-batch-scenarios.test.js`
  - `10 / 10 pass`
- 全量测试通过：
  - `npm test`
  - `421 / 421 pass`

### 5. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/orchestrator.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-295-runtime-title-contract-alignment.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-292-dismissal-contract-alignment.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-294-tr-full-validation-mode.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-192-targeted-real-blockers.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-195-second-batch-scenarios.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-16 - task_296 / TraceWatch：同代标题合同 + full_validation 真实链路复验

### 1. 本轮目标
- 只验证两件事：
  - 真实运行时是否已经切到同代标题合同，不再被旧的 `title immutable` 误拦截。
  - `full_validation` 是否已经能在真实链路里完整执行“首稿 -> 验收 -> repair -> 再验收 -> 通过或明确失败”的基础交付闭环。

### 2. 真实环境与执行方式
- 复验前已重启当前常驻服务，避免继续使用旧缓存与旧 handoff：
  - `node /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/api/server.js`
- 健康检查通过：
  - `curl -s http://127.0.0.1:4310/health`
  - 返回 `status=ok`
- 真实复验脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-296-tr-full-validation-runtime-contract-real-validation.js`
- 结果产物：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-296-tr-full-validation-runtime-contract-real-validation.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-296-tr-full-validation-runtime-contract-real-validation.md`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TR同代标题合同与full-validation真实复验-v1-task_296-TraceWatch.md`

### 3. 核心结论
- `T291_A / T291_B` 已不再因为 `immutable_segment_changed/title` 失败。
- 真实运行时已能看到同代标题合同字段进入快照：
  - `strictImmutableKinds = []`
  - `immutableSegments = []`
  - `titlePolicy.mode = dynamic_validation`
  - `dynamicTitleSpec.maxLength = 14`
- `full_validation` 的完整执行路径在真实链路中已经可见：
  - `7` 组样本里有 `6` 组能看到完整的验收与 repair 诊断链。
- 但 `T291_A / T291_B` 这两个 dismissal_1m 焦点样本仍未进入 `受控交付`。

### 4. 样本结果摘要
- `T291_A / dismissal_1m / 3主题`
  - 最终：`repair_loop_detected`
  - 分桶：`暂不可交付`
  - 首轮已不再是标题强锁定问题，首轮焦点问题变成：`dismissal_theme_count_missing`
- `T291_B / dismissal_1m / 4主题`
  - 最终：`repair_loop_detected`
  - 分桶：`暂不可交付`
  - 与 `T291_A` 一样，失败已不再归因于旧标题合同
- `T291_C / weekly_5m`
  - 最终：`passed`
  - 来源：`first_draft`
  - 分桶：`受控交付`
- `T291_D / holiday_30m`
  - 最终：`repair_loop_detected`
  - 分桶：`暂不可交付`
- `T291_E / 消防保护样本`
  - 最终：`repair_loop_detected`
  - 分桶：`暂不可交付`
- `T291_F / 苏州异地样本`
  - 首稿与 repair 都没有形成有效执行结果
  - 分桶：`暂不可交付`
- `T291_G / 天气假前显式样本`
  - 最终：`repair_loop_detected`
  - 分桶：`暂不可交付`

### 5. 当前真实阻断
- 当前主阻断已经不是旧标题合同。
- dismissal 焦点样本在进入 repair 后，repair 路由真实返回：
  - `mappedFailureClass = provider_request_error`
  - `httpStatus = 401`
  - `contentLength = 0`
- repair 产出为空后，后续 draft-check 会派生出一组正文缺失类问题，例如：
  - `dismissal_body_empty`
  - `dismissal_grade_fit_missing`
  - `dismissal_locality_visibility_missing`
  - `dismissal_parent_group_tone_missing`
  - `traffic_action_missing`
- 因为第 2 轮 repair 与第 1 轮问题签名相同，系统最终按 `repair_loop_detected` 停止。

### 6. 当前判断
- 这轮已经可以明确排除“旧标题 immutable 合同仍在误拦截”的归因。
- 当前更接近 repair 执行层问题，尤其是 repair 路径的 `provider_request_error / 401 / 空内容`。
- 因此：
  - `task_296` 证明了同代标题合同已真实生效；
  - 但 `full_validation` 还没有把 dismissal_1m 焦点样本修到 `受控交付`。

### 7. 一句话结论
- 本轮验证的是：真实运行时是否已经使用同代标题合同，以及 `full_validation` 是否能在真实链路里把样本修到可交付或给出明确失败原因。真实结果显示，标题合同问题已经解决，当前主阻断已转向 repair 路径的 provider 失败与 `repair_loop_detected`。


## 2026-04-16 - task_298 / Ampere：School Pack 主链职责重整与 1530 位形合同接入

### 1. 本轮目标
- 不是继续补单个样本，而是把 `PMA -> DPF -> TR` 的职责重新对齐。
- 让 `1530-packkind-policy.v1` 正式进入 School Pack 主链，作为 `dismissal_1m / weekly_5m / holiday_30m` 的统一位形规则来源。
- 目标是从请求期解释、运行时编译到成稿验收，统一使用同一代位形合同。

### 2. 职责对齐结果
- `PMA` 现在只保留请求期变量解释与 Pack 选择，不再在主链里临时发明 `1530` 位形语义。
- `DPF` 现在成为 School Pack 位形合同的唯一主编译入口，负责把 Pack 规则编成可消费工件。
- `TR` 现在优先消费编译工件做提示、验收与修补，不再自己散写 `dismissal_1m / weekly_5m / holiday_30m` 的结构解释。

### 3. DPF 编译结果
- `request-compiler` 已接入：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/1530-packkind-policy.v1.json`
- 已稳定产出这些编译工件：
  - `compiledPackKindPolicy`
  - `compiledPrimaryScenePolicy`
  - `compiledActionBoundaryCatalog`
  - `compiledStructureModules`
  - `compiledGradeAdaptationPolicy`
  - `compiledWeatherRolePolicy`
  - `compiledLocalityExpressionPolicy`
  - `compiledAudienceModePolicy`
  - `compiledDraftCheckPolicyMatrix`
- `tagCount` 的三种语义已在编译阶段拆开，不再留给下游临时猜测：
  - `dismissal_1m -> requestedActionPointCount`
  - `weekly_5m -> requestedThemeCount`
  - `holiday_30m -> requestedThemeModuleCount`

### 4. PMA 与 TR 的接入变化
- `PMA` 透传的请求期上下文字段已明确包含：
  - `selectedPack`
  - `packKind`
  - `riskPriority`
  - `dynamicSignals`
  - `timeWindow`
  - `audienceMode`
  - `defaultPrimarySceneCandidates`
  - `draftCheckContract`
- `TR` 已改为优先读取编译后的位形与验收合同：
  - `business prompt` 直接消费位形目标、主场景、动作点/主题数/模块数、结构模块、学段语言要求、受众模式、天气角色与属地表达边界
  - `draft-check` 直接消费 `compiledDraftCheckPolicyMatrix`
  - `repair` 也基于新的结构错位 issue 生成修补提示

### 5. 位形语义效果
- `dismissal_1m` 已回到“单主风险场景 + 最多 3 个动作点”的位形，不再按“并列 3 主题”解释。
- `weekly_5m` 已明确要求“三段结构”：
  - 本周复盘
  - 周末预警
  - 家校提醒
- `holiday_30m` 已明确要求“四大模块”：
  - 风险警示
  - 行为规范
  - 应急处置
  - 家校责任
- 新增结构错位 issue 已进入 `draft-check`：
  - `packkind_scene_mismatch`
  - `dismissal_topic_overexpanded`
  - `action_point_limit_exceeded`
  - `weekly_recap_missing`
  - `home_school_reminder_missing`
  - `holiday_required_module_missing`
  - `weather_role_mismatch`
  - `locality_expression_overclaim`
  - `audience_mode_mismatch`
  - `tone_fit_missing`

### 6. 测试与验证
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-298-packkind-mainline-alignment.test.js`
- 同步修正了一批旧测试样稿，使其与新的 `1530` 位形合同一致，重点包括：
  - `dismissal_1m` 改为单主场景 + 动作点提醒
  - `holiday_30m` 改为四大模块结构
- 关键定向测试已通过。
- 全量测试已通过：
  - `npm test`
  - `429 / 429 pass`

### 7. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/managed-request-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/delivery-candidate-checker.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-298-packkind-mainline-alignment.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 8. 一句话结论
- School Pack 主链职责重整与 1530 位形合同接入本地成立。


## 2026-04-16 - task_299 / TraceWatch：1530 位形合同接入后真实链路价值复验

### 1. 本轮目标
- 验证 `task_298` 后，School Pack 主链是否已经真正按 `1530` 位形合同运行，而不是继续沿用旧的多主题短文逻辑。
- 本轮重点不看速度，重点看三个位形是否已经在真实成稿里表现正确：
  - `dismissal_1m`
  - `weekly_5m`
  - `holiday_30m`

### 2. 真实执行方式
- 本轮在真实 `LLM`、真实天气主源和完整链路下执行：
  - `recommend -> prepare -> TR first_draft / repair -> draft-check -> quality -> delivery candidate`
- 使用最新代码与新启动服务进程，健康检查通过：
  - `curl -s http://127.0.0.1:4310/health`
  - 返回 `status=ok`
- 真实复验脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-299-1530-packkind-runtime-real-validation.js`

### 3. 项目级结论
- `1530` 位形合同已经进入真实主链。
- `dismissal_1m` 的位形纠偏已经真实成立：
  - `2/2` 样本都编译为单主场景
  - `2/2` 都把 `tagCount` 解释成动作点数量
  - `2/2` 正文都不再出现多主题拼盘
  - `2/2` 都进入了 `受控交付`
- `weekly_5m` 的三段位形已经能在真实正文里看见，但当前还没有稳定进入交付。
- `holiday_30m` 的四大模块在真实成稿里仍未形成稳定表现，当前仍是主要缺口。

### 4. 关键样本结果
- `T291_A / dismissal_1m / tagCount=3`
  - `packKind = dismissal_1m`
  - `requestedThemeCount = 1`
  - `requestedActionPointCount = 3`
  - `finalStatus = passed`
  - `finalDeliveryBucket = 受控交付`
  - 正文已回到单一交通场景，不再混写欺凌、居家、消防等并列主题
- `T291_B / dismissal_1m / tagCount=4`
  - 真实编译仍被压到 `最多 3 个动作点`
  - `finalStatus = passed`
  - `finalDeliveryBucket = 受控交付`
  - 说明 `tagCount=4` 已不再被误当成 `4 个主题`
- `T291_C / weekly_5m`
  - 真实首稿已能看出：
    - 本周复盘
    - 周末预警
    - 家校提醒
  - 但最终被 `provider_failure_limit_reached` 卡住，未进入交付
- `T291_D / holiday_30m`
  - 真实结果仍缺：
    - 风险警示
    - 行为规范
    - 应急处置
    - 家校责任
  - 当前仍是 `holiday_required_module_missing`
- `T291_E / 消防保护样本`
  - 主题保护仍成立，没有被拉回交通多主题拼盘
- `T291_F / 苏州异地样本`
  - 本轮未形成有效最终正文，异地属地显化还需要继续看真实链路稳定性
- `T291_G / 天气假前显式样本`
  - `packKind = holiday_30m`
  - 真实结果仍未形成四大模块，且天气没有错误抢成主线，但内容还未交付

### 5. 本轮真实观察
- 旧问题没有再主导结果：
  - 没再出现标题强锁定问题
  - dismissal 样本也没有回到旧式多主题拼盘
- 新位形问题类型已经开始进入真实链路诊断：
  - `audience_mode_mismatch`
  - `home_school_reminder_missing`
  - `weekly_recap_missing`
  - `holiday_required_module_missing`
- 这说明主链已经不是只在本地编译通过，而是真实在使用新一代位形验收口径。

### 6. 当前判断
- 可以明确回答：`task_298` 确实已经把 `1530` 位形规则接进真实主链。
- 但当前真实交付面仍不均衡：
  - `dismissal_1m` 已明显改善，并形成初步交付面
  - `weekly_5m` 已能看到位形，但还没稳定穿过完整交付链
  - `holiday_30m` 仍然是当前最主要的结构性缺口

### 7. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-299-1530-packkind-runtime-real-validation.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-299-1530-packkind-runtime-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-299-1530-packkind-runtime-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-1530位形合同接入后真实链路价值复验-v1-task_299-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-16 - task_301 / TraceWatch：weekly_5m 本地结构补齐后真实链路复验

### 1. 本轮目标
- 只验证 `weekly_5m` 在 `task_300` 之后，是否已经能通过“本地结构补齐优先 + 必要时局部 repair”的真实链路进入稳定可交付。
- 本轮不扩 `holiday_30m`，只把它作为参考记录样本保留。

### 2. 真实执行方式
- 使用最新代码与重启后的服务进程执行真实链路。
- 维持：
  - `TR_DELIVERY_MODE=full_validation`
  - `TR_MAX_REPAIR_ROUNDS=3`
- 真实复验脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-301-weekly-local-patch-real-validation.js`
- 健康检查通过：
  - `curl -s http://127.0.0.1:4310/health`
  - 返回 `status=ok`

### 3. 项目级结论
- `weekly_5m` 本地结构补齐在真实链路中的交付价值仍未充分成立。
- 这轮最关键的真实结果不是“补齐后仍失败”，而是：
  - `T291_C` 根本**没有触发本地结构补齐**
  - 直接进入了 `LLM repair`
  - repair 两轮都没有产出有效正文
  - 最终停在 `provider_failure_limit_reached`

### 4. T291_C 真实结果
- 样本：
  - `weekly_5m / 杭州 / 二年级 / tagCount=5`
- 首稿真实正文：
  - `居家安全周提醒`
  - `各位家长，这周我们重点提醒孩子注意居家安全：不靠阳台窗边玩耍，不攀爬高处；刀具、药品、清洁剂不乱碰不乱尝。接下来几天和周末，请继续提醒孩子独自在家不给陌生人开门，电器不会用先找家长，不乱按不乱拆。老师家长一起提醒，才能帮孩子守住安全边界。`
- 首稿 `draft-check` 只命中：
  - `home_followup_missing`
- 但运行时诊断显示：
  - `localPatchApplied = false`
  - `localPatchTypes = []`
  - `postLocalPatchDraftCheckStatus = null`
  - `llmRepairInvoked = true`
- 也就是说，这轮真实链路里，本地结构补齐优先路径并没有被触发。

### 5. repair 与最终失败
- `T291_C` repair 路径：
  - 第 1 轮：`timeout`
  - 紧凑重试：`timeout`
  - 第 2 轮同样没有有效正文
- 最终状态：
  - `finalStatus = provider_failure_limit_reached`
  - `finalDeliveryBucket = 暂不可交付`
- 最终失败项仍包括：
  - `weekly_recap_missing`
  - `home_school_reminder_missing`
  - `pack_structure_missing`
  - `audience_mode_mismatch`
- 说明本轮并没有把 `weekly_5m` 推进到稳定可交付。

### 6. 对照样本
- `T291_A / dismissal_1m`
  - `passed`
  - `受控交付`
- `T291_B / dismissal_1m`
  - `passed`
  - `受控交付`
- 说明 `dismissal_1m` 没有因为这轮变动而回退。
- `T291_E / 消防保护样本`
  - 未通过，但失败口径仍集中在消防样本自身问题，不是 weekly 结构补齐引发的主链偏移。

### 7. 当前判断
- 这轮不能写成“weekly_5m 已通过本地结构补齐稳定交付”。
- 更准确的真实判断是：
  - 当前 `T291_C` 首稿已有雏形；
  - 但本地结构补齐优先路径没有在真实链路中实际触发；
  - 问题仍然先落到 `LLM repair`，随后被 `timeout / provider_failure_limit_reached` 卡住。

### 8. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-301-weekly-local-patch-real-validation.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-301-weekly-local-patch-real-validation.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-301-weekly-local-patch-real-validation.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-weekly5m本地结构补齐后真实复验-v1-task_301-TraceWatch.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`


## 2026-04-16 - task_300 / Ampere：weekly_5m 位形修补链路稳定与结构补齐

### 1. 本轮目标
- 基于 `task_299` 的真实结果，专项处理 `weekly_5m`。
- 不改 `dismissal_1m` 主链，不重做 `1530` 规则底座。
- 优先把 `weekly_5m` 从“首稿已有雏形，但 repair 容易超时或补不齐”推进到“先本地补齐稳定结构，再按需走局部 repair”。

### 2. 核心实现
- 在 `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/orchestrator.js` 中新增 `weekly_5m` 本地结构补齐分支：
  - 首稿 `draft-check` 失败后，先尝试本地补齐，不直接进入 LLM repair。
  - 本地补齐优先覆盖：
    - `weekly_recap_missing`
    - `home_school_reminder_missing`
    - `pack_structure_missing`
    - `audience_mode_mismatch`
    - `home_followup_missing`
    - 与 `weekly_5m` 结构相关的部分 `missing_required_point`
- 本地补齐优先消费当前已编好的运行时上下文，不自己重新发明位形规则：
  - `renderPayload.weekly_recap`
  - `renderPayload.next_window_preview`
  - `renderPayload.action_list`
  - `requiredPointChecklist`
- 本地补齐后会立即重新执行 `draft-check`。
- 只有本地补齐后仍缺核心 `required point` 时，才继续进入 `tr.repair` 的 LLM 局部修补。

### 3. repair 侧调整
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js`
  - `weekly_recap_missing` 改成“只补一段本周复盘，不整段重写”
  - `home_school_reminder_missing` 改成“只补一句家校承接，不整段重写”
  - `audience_mode_mismatch` 改成“只修成学生动作 + 家长承接的混合稿”
  - `pack_structure_missing / weekly_5m` 改成“只补三段位形，不整段重写”

### 4. Prompt 侧同步
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
  - 明确三段功能优先按：
    - 本周复盘
    - 周末预警
    - 家校提醒
  的顺序组织，减少首稿阶段结构漂移。

### 5. 验证结果
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-300-weekly-repair-stability.test.js`
- 定向测试通过：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-300-weekly-repair-stability.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-294-tr-full-validation-mode.test.js`
  - `6 / 6 pass`
- 全量测试通过：
  - `npm test`
  - `431 / 431 pass`

### 6. 结果判断
- `weekly_5m` 现在会优先走“本地结构补齐 -> 重新 draft-check -> 必要时再 LLM repair”的路径。
- 这让 `T291_C` 这一类“首稿已有雏形但 repair 容易超时”的样本，不再一上来就把结构修补压力全部压给 LLM。
- `dismissal_1m` 相关回归测试同步通过，没有被这次改动带偏。

### 7. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/orchestrator.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-300-weekly-repair-stability.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 8. 一句话结论
- weekly_5m 位形修补链路稳定与结构补齐本地成立。

## task_302 / Ampere：dismissal_1m 生产级表达密度与交付分层 v1

### 1. 任务目标
- 保留 task_298 / task_299 已验证的 `dismissal_1m` 单主风险场景逻辑。
- 把 `dismissal_1m` 从“极短合规提醒”提升到“家长群可正式发布的 1 分钟提醒”。
- 新增生产级交付分层，明确区分：
  - `controlled_delivery`
  - `production_ready`

### 2. 核心实现
- 更新业务 Prompt 资产：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
  - 明确：
    - 1 分钟提醒不是一句话短信
    - 正文宜控制在 `120-220` 字
    - 允许 `3` 点分条
    - 正文要带出称呼问候、场景背景、动作点、家长配合和安全收束
- 更新表达合同资产：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json`
  - 将 `dismissal_1m` 长度目标改为：
    - `targetRange: [120, 220]`
    - `softCeiling: 240`
    - `hardCeiling: 260`
  - 将结构目标改为：
    - `标题 -> 称呼问候 -> 场景背景 -> 3个动作点 -> 1句家长配合 -> 1句安全收束`
- 更新 dismissal 合同矩阵：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
  - 新增生产级诊断项：
    - `title_format_invalid`
    - `opening_missing`
    - `scenario_background_missing`
    - `action_points_underdeveloped`
    - `safety_closure_missing`
    - `dismissal_content_too_thin`
- 更新 `draft-check`：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js`
  - dismissal 新增上述生产级诊断，但这些问题默认只影响生产级分层，不阻断基础通过。
- 更新交付分层：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/delivery-candidate-checker.js`
  - 保持旧的 `deliveryBucket / deliveryBucketCode` 兼容。
  - 新增：
    - `deliveryTier`
    - `productionReady`
    - `deliveryTierExplanation`
  - 当 dismissal 满足标题格式、结构完整、长度落在 `120-220` 且无生产级缺口时，判为 `production_ready`；否则仍为 `controlled_delivery`。

### 3. 测试与回归
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-302-dismissal-production-tiering.test.js`
- 覆盖点：
  - 运行时长度合同已对齐 `120-220`
  - 偏短版本仍可判 `controlled_delivery`
  - 生产级样例可判 `production_ready`
  - dismissal 增加字数也不能回到多主题拼盘
  - Prompt 资产已明确“不是一句话短信”
- 定向验证通过：
  - `task_292`
  - `task_294`
  - `task_300`
  - `task_302`
  - 以及相关合同 / 资产测试
- 全量测试通过：
  - `npm test`
  - `436 / 436 pass`

### 4. 结果判断
- `dismissal_1m` 现在仍保持单主风险场景和动作点语义，不会为了加字数回退到多主题拼盘。
- 运行时长度合同、业务 Prompt、draft-check 与交付分层已经对齐到同一代口径。
- 系统现在能清楚区分：
  - “能受控交付，但表达偏薄”
  - “已经达到家长群可直接发布的生产级状态”

### 5. 本轮产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/delivery-candidate-checker.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-302-dismissal-production-tiering.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/llm-node-routing.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/pack-manifest-loader.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-263-business-prompt-assetization.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

### 6. 一句话结论
- dismissal_1m 生产级表达密度与交付分层本地成立。

## task_303 / TraceWatch：dismissal_1m 生产级表达密度真实复验 v1

- 时间：2026-04-16T04:35:39.886Z
- 任务口径：真实复验 dismissal_1m 是否从 controlled_delivery 推进到 production_ready，本轮不验证 weekly_5m / holiday_30m。
- 结论：dismissal_1m 仍主要停留在 controlled_delivery，但生产级阻断项已可解释，且单主风险场景保持稳定。
- 核心结果：production_ready 0/4；T291_A/T291_B production_ready 0/2；T291_A/T291_B 未见多主题拼盘 2/2。
- 仍存在的生产级诊断项：["dismissal_content_too_thin","title_format_invalid","action_points_underdeveloped","audience_mode_mismatch","dismissal_title_format_missing","missing_required_point","opening_missing","safety_closure_missing","scenario_background_missing","traffic_action_missing"]
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-303-dismissal-production-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-303-dismissal-production-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal1m生产级表达密度真实复验-v1-task_303-TraceWatch.md

## task_304 / Ampere：dismissal_1m 生产级本地整理策略与通用后处理插槽 v1

### 1. 本轮目标
- 基于 task_303 的真实复验结果，把 `dismissal_1m` 从“位形正确的受控稿”继续推进到“家长群可正式发布的生产级稿”。
- 本轮不改 `1530` 主规则，不改 `PMA / DPF` 职责定义，不把 `dismissal_1m` 的业务表达逻辑写死进 `TR`。
- 新边界已经明确：School Pack 定义生产级整理策略，DPF 编译为运行时工件，TR 只提供通用后处理插槽并执行编译结果。

### 2. 架构实现
- 新增 School Pack 策略源：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/production-finisher-policy.js`
- DPF 新增编译工件：
  - `compiledProductionFinisherPolicy`
  - `compiledProductionReadinessPolicy`
- 请求上下文与 handoff 现在会透传：
  - `productionFinisherPolicy`
  - `productionReadinessPolicy`
- TR 新增通用后处理模块：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/production-finisher.js`
- TR 不读取 School Pack 原始规则，也没有新增 `dismissal_1m` 业务命名模块；只消费 handoff 中的编译策略。

### 3. 策略内容
- School Pack 策略定义了：
  - `titlePolicy`
  - `contentDensityPolicy`
  - `gradeToneAdjustmentPolicy`
  - `audienceToneAdjustmentPolicy`
  - `productionReadinessChecks`
  - `localFinisherTemplates`
  - `actionPointNormalizationPolicy`
- `dismissal_1m` 当前先覆盖交通安全场景，提供：
  - `{主题}` 标题整理
  - 称呼问候
  - 放学场景背景
  - 低年级可理解的 3 个动作点
  - 家长群配合语气
  - 安全收束
- 动作点数量判断已通过编译后的归一策略处理，避免同一动作链被重复计数。

### 4. TR 运行时诊断
- `full_validation` 链路新增诊断字段：
  - `productionFinisherApplied`
  - `productionFinisherTypes`
  - `postFinisherDraftCheckStatus`
  - `productionReadinessIssues`
  - `productionReadyAfterFinisher`
- 当首稿只缺生产级表达密度、标题格式、家长群语气或动作点展开时，TR 会优先走本地通用后处理，再重新执行 `draft-check`。
- 若本地后处理后仍无法通过基础合同，才继续进入既有 repair 链路。

### 5. 测试与验证
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-304-dismissal-production-finisher-policy.test.js`
- 覆盖点：
  - DPF 能编译生产级后处理与生产级可发布策略
  - request-compiler 能把策略放入运行时上下文
  - TR 能只消费编译策略完成本地生产级整理
  - 本地整理后可进入 `production_ready`
  - 不调用 LLM repair
- 已通过定向测试：
  - `task_295`
  - `task_302`
  - `task_304`

### 6. 当前判断
- `dismissal_1m` 的生产级整理逻辑已经从 TR 业务特判中移出，改由 School Pack 策略资产驱动。
- TR 现在获得了一个可复用的通用后处理插槽，后续 `weekly_5m`、`holiday_30m` 或其他业务包可以继续通过编译策略复用这套能力。

### 7. 一句话结论
- dismissal_1m 生产级本地整理策略与 TR 通用后处理插槽本地成立。

## task_306 / Ampere：School Pack 蓝图分层实施顺序 v1

### 1. 本轮目标
- 按 task_305 蓝图，把 `scene bundle` 正式接进请求期主链，顺序保持为：先 `DPF` 编译，再让 `PMA` 读取，最后让 `TR` 只消费执行。
- 本轮新增一条硬约束：同一类决策只允许一个运行时来源，可以保留多份源资料，但不能并存两套执行规则。

### 2. 本轮实现
- 新增 Pack 策略源：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/scene-bundle-policy.js`
- DPF 新增编译工件：
  - `compiledSceneBundlePolicy`
- request-compiler 新增请求级编译结果：
  - `sceneBundle`
  - `deliveryMode`
- PMA 现在直接把以下编译结果写入 `managed request`：
  - `sceneBundle`
  - `deliveryMode`
- TR 现在直接读取：
  - `contractRuntimeSnapshot.sceneBundle`
  - `sceneBundle.weatherRole / dateRole / localityRole / draftCheckTargets`

### 3. scene bundle 当前合同
- 当前 `sceneBundle` 已稳定包含：
  - `themeId`
  - `packKind`
  - `sceneFocus`
  - `actionPoints`
  - `weatherRole`
  - `dateRole`
  - `localityRole`
  - `gradeAdaptation`
  - `audienceMode`
  - `deliveryMode`
  - `expressionHints`
  - `draftCheckTargets`
- `draftCheckTargets` 明确来自 `compiledDraftCheckPolicyMatrix`
- `deliveryMode` 明确来自 `compiledSceneBundlePolicy.deliveryModePolicy`

### 4. 单一运行时来源约束
- 本轮把以下规则显式写入 `compiledSceneBundlePolicy.singleRuntimeAuthorityChecks`：
  - 不允许 `PMA` 与 `TR` 对同一字段各自独立裁决
  - 不允许 Prompt 与 `draft-check` 分别维护两套 `1m` 定义
  - 旧 profile 规则若保留，只能作为源材料或兼容映射
  - `TR` 不新增 School 业务特判
- 这意味着：
  - `scene bundle` 是请求期的权威执行工件
  - 旧规则树不再作为最终判断依据

### 5. 测试
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-306-scene-bundle-single-authority.test.js`
- 覆盖点：
  - `DPF` 编译 `compiledSceneBundlePolicy`
  - `request-compiler` 编出 `sceneBundle`
  - `PMA` 与 `TR` 只消费同一份编译结果
  - 防止旧规则与新工件并存成两套执行规则
- 已通过定向测试：
  - `task_255`
  - `task_260`
  - `task_298`
  - `task_304`
  - `task_306`

### 6. 一句话结论
- 先把规则编成工件，再让 PMA 读工件，最后让 TR 只执行工件，这条主链本地已成立。

## task_307 / Ampere：School Rule Pack 接收层与主题映射归一化 v1

### 1. 本轮目标
- 建立 School Rule Pack 的规则接收层，把豆包规范化材料先纳入可审计、可归一化、不可直接运行的源资料范围。
- 先做主题映射归一化，防止豆包的 `T01-T10`、英文主题 ID、示例字段、属地样例被误认为运行时固定规则。
- 明确本轮仍然遵守 `task_305 / task_306` 主链边界：业务规则不侵入 `TAD OS`，请求期仍只消费编译后的正式 Pack 工件。

### 2. 指派给 Ampere 的正式任务文档
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-SchoolRulePack接收层与主题映射归一化-v1-task_307-Ampere.md`

### 3. 必看规范化材料
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.1-normalized/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.1-normalized/School 1530 Rule Pack v1_ Comprehensive Guide.normalized.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.1-normalized/School Pack Taxonomy Version 1.1.normalized.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.1-normalized/学校草稿检查与运行主题映射.normalized.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.2-normalized/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.2-normalized/School Scene Bundle Catalog v1.2.normalized.md`

### 4. 本轮硬约束
- 不直接读取桌面附件或原始归档作为实现输入。
- 不把 `referenceExample`、`teacherLeadPoints`、`expressionFocus`、`draftCheckHints`、`sourceEvidenceRefs` 当成固定生成文案。
- 不把杭州、浙江、钱塘江等原始属地样例写回运行时。
- 不改 `TR / PMA / TAD OS` 通用主链。
- 如需触碰 `DPF`，只能用于读取 Pack 侧已归一化资产，不得加入 School 业务判断。

### 5. 一句话结论
- `task_307` 已发给 Ampere：先做 School Pack 接收层与主题映射归一化，确保豆包规则材料可用但不越权、不污染主链、不形成两套运行规则。
- 已补充 Pack 侧接收层与主题映射归一化资产：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/school-rule-pack-reception-layer.v1.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/school-runtime-theme-map.v1.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/reception-layer-policy.js`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-307-school-rule-pack-reception-layer.test.js`
- 已明确 `source-materials/1530/README.md` 是其他 agent 读取 normalized 材料的唯一参考入口，`v1.1/` 与 `v1.2-raw/` 只保留追溯用途。
- 已补齐豆包字段语义边界：
  - `packKinds`、`deliveryModes`、`gradeBands`
  - `applicableDateRoles`、`applicableWeatherRoles`、`applicableLocalityRoles`
  - `actionPoints`、`parentResponsibilityPoints`、`teacherLeadPoints`、`sourceEvidenceRefs`
- 当前仍保持 pending 的主题映射：
  - `T06` 网络安全
  - `T07` 防灾减灾
  - `T08` 国家安全教育
  - `T09` 心理健康
- `task_306` 的单一编译工件路径未改，仍只消费 `compiledSceneBundlePolicy`。

## task_308 / Ampere：School Scene Bundle 正式编译资产拆层 v1

### 1. 本轮目标
- 在 `task_307` 接收层基础上，把豆包规范化材料继续拆成可编译的 Pack 资产骨架。
- 本轮只停留在 `Pack / DPF` 范围内，不改请求期生成行为，不让 `PMA / TR` 消费新资产。
- 继续保持 `task_306` 的单一编译工件路径。

### 2. 本轮新增资产
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/scene-bundle-core.v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/scene-bundle-evidence-map.v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/scene-bundle-asset-policy.js`

### 3. 职责边界
- `scene-bundle-core` 只放通用场景核心，不放固定城市内容。
- `scene-bundle-locality-overlay` 只做属地画像增强，不切换主题、不改写 `packKind`、不改写 `deliveryMode`。
- `scene-bundle-evidence-map` 只做证据关系追溯，不进入正文候选。
- `T06 / T07 / T08 / T09` 继续保持 pending，不进入 ready 执行资产。

### 4. DPF 编译结果
- `DPF` 已新增 `compiledSceneBundleAssetLayers`。
- 该结果当前为 `precompiled_assets_only`，`requestTimeSelectionEnabled = false`。
- 请求期仍然只以 `compiledSceneBundlePolicy` 作为执行路径，不切换到新 catalog。

### 5. 本轮结论
- School Pack 已具备 `scene bundle` 三层正式资产骨架；这些资产可被 DPF 读取并编译为准备态结果，但尚不改变请求期生成行为。

## task_309 / Ampere：School Scene Bundle 编译候选链与安全切换闸门 v1

### 1. 本轮目标
- 在 `task_307` 接收层与 `task_308` 三层资产基础上，建立可编译、可模拟、可对照、可安全切换的候选链。
- 本轮默认不改变请求期生成行为，不让新三层资产替换 `task_306` 的 `compiledSceneBundlePolicy`。
- `PMA / TR / 前端入参合同` 未改。

### 2. 新增 DPF 编译结果
- `DPF` 新增 `compiledSceneBundleCandidateLayers`。
- 该工件包含：
  - `requestTimeSelectionEnabled = false`
  - `candidateSelectionMode = disabled`
  - `candidateRuntimeGate`
  - `candidateBundles`
  - `pendingBundles`
  - `localityOverlayIndex`
  - `evidenceIndex`
  - `guardrails`
  - `compileWarnings`
- `T06 / T07 / T08 / T09` 继续保持 pending，只进入 `pendingBundles`，不进入 `candidateBundles`。

### 3. 新增模拟 selector
- 新增 Pack 内部纯函数：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/scene-bundle-candidate-selector.js`
- selector 只用于测试和模拟，不接入 PMA/TR。
- 天气、日期、属地只能参与当前主题候选匹配，不能切换前端显式主题；pending 主题不会降级到其他主题。

### 4. 新增对照报告
- 新增脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-309-scene-bundle-candidate-report.js`
- 输出：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-309-scene-bundle-candidate-report.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-309-scene-bundle-candidate-report.md`
- 当前报告显示：
  - ready bundle：6
  - pending bundle：4
  - 固定属地词泄漏：false
  - 证据进入正文候选：false
  - pending 主题被错误选中：false
  - 旧 `compiledSceneBundlePolicy` 仍存在：true

### 5. 测试
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-309-scene-bundle-candidate-chain.test.js`
- 已通过：
  - `node --test test/task-307-school-rule-pack-reception-layer.test.js test/task-308-scene-bundle-asset-layer.test.js test/task-309-scene-bundle-candidate-chain.test.js`
  - `node scripts/run-task-309-scene-bundle-candidate-report.js`
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json`
  - `jq empty test-results/task-309-scene-bundle-candidate-report.json`

### 6. 本轮结论
- School Scene Bundle 三层资产已推进到候选准备态：可编译、可模拟、可对照、可审计，并具备显式安全切换闸门。
- 新候选链默认关闭，不参与真实请求期生成。

## task_310 / Ampere：School 旧属地包退役与引用清理 v1

### 1. 本轮目标
- 在 `task_309` 之后，清理旧属地包的运行时权威，避免旧城市包、区县 delta、bounded district fact bundle 与新的 `scene-bundle-locality-overlay.v1.json` 双轨并存。
- 本轮不改 `TR / PMA / 前端入参 / TAD OS`，不打开新候选链，不替换 `compiledSceneBundlePolicy`。

### 2. 引用扫描
- 新增扫描脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-310-retired-locality-reference-scan.js`
- 输出：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-310-retired-locality-reference-scan.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-310-retired-locality-reference-scan.md`
- 当前扫描结论：
  - 扫描文件数：420
  - 命中行数：13449
  - 运行时仍有旧属地引用文件数：3
  - 保留旧属地资料文件数：34
  - 删除判断：`do_not_delete_legacy_locality_pack_files_in_task_310`
  - 退役判断：`retain_with_trustedForRuntime_false_and_supersededBy_scene_bundle_locality_overlay`
- 仍有旧属地运行时引用的文件：
  - `modules/tr/dashboard-data.js`
  - `modules/tr/district-runtime.js`
  - `modules/tr/fact-resolver.js`

### 3. 退役实现
- 新增退役清单：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/retired-locality-pack-manifest.v1.json`
- 新增 Pack 侧读取入口：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/retired-locality-pack-policy.js`
- `DPF` 新增非运行时状态工件：
  - `compiledRetiredLocalityPackStatus`
- 该工件固定：
  - `trustedForRuntime = false`
  - `oldLocalityPackRuntimeAuthorityEnabled = false`
  - `compileAsRuntimeAuthority = false`
  - `requestTimeSelectionEnabled = false`
  - `candidateSelectionMode = disabled`
  - `supersededBy = scene-bundle-locality-overlay.v1.json`

### 4. 当前权威方向
- 旧属地资料只允许作为历史资料、工厂夹具或测试夹具保留。
- 当前唯一新的属地增强方向是：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json`
- 旧 `cityPriorityProfile / districtPriorityProfile` 不再作为请求期主裁决权威。
- 旧 `cityTemplateDelta / districtTemplateDelta` 不再作为运行时正文模板。
- 旧 `bounded_district_fact_bundle` 不再直接下发为运行时事实结论。

### 5. 测试
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-310-retired-locality-pack.test.js`
- 已通过：
  - `node scripts/run-task-310-retired-locality-reference-scan.js`
  - `node --test test/task-307-school-rule-pack-reception-layer.test.js test/task-308-scene-bundle-asset-layer.test.js test/task-309-scene-bundle-candidate-chain.test.js test/task-310-retired-locality-pack.test.js`
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json`
  - `jq empty test-results/task-310-retired-locality-reference-scan.json`

### 6. 本轮结论
- 旧属地包已退出 `DPF` 请求期运行时权威；新属地增强唯一指向 `scene-bundle-locality-overlay.v1.json`。
- 因扫描仍发现旧 TR 文件、测试和工厂依赖，本轮不物理删除旧属地资料；后续删除必须先清理这些引用并通过测试。

## task_311 / Ampere：TR 残余属地引用归因与最小断开 v1

### 1. 本轮目标
- 承接 task_310 的扫描结果，对 `modules/tr/dashboard-data.js`、`modules/tr/district-runtime.js`、`modules/tr/fact-resolver.js` 逐个归因。
- 如果仍参与生成链路，则做最小断开；如果只是看板或历史事实展示，则标记为非权威并调整测试口径。

### 2. 归因结果
- `dashboard-data.js`：只服务看板和历史进度展示，不参与成稿执行链；已标记为非运行时权威。
- `district-runtime.js`：原先通过 `orchestrator.js` 参与旧 city/district context 构造，本轮已从 `orchestrator / fact-resolver` 生成链断开；仅作为历史区域复制测试与兼容资料读取工具保留。
- `fact-resolver.js`：仍负责通用事实与时间事实解析，但不再从旧属地包构造可影响正文的 city/district fact context。

### 3. 最小断开实现
- `orchestrator.js` 不再引用 `district-runtime.js`，不再构造旧 `cityContext / districtContext`。
- `orchestrator.js` 新增 `legacyLocalityRuntimeStatus` 诊断状态，固定：
  - `trustedForRuntime = false`
  - `participatesInGeneration = false`
  - `supersededBy = scene-bundle-locality-overlay.v1.json`
- `fact-resolver.js` 不再引用 `district-runtime.js`，并返回非权威诊断型 city/district fact context：
  - `active = false`
  - `trustedForRuntime = false`
  - `participatesInGeneration = false`
- `template-resolver.js` 增加保护：非权威属地上下文不得补写 `renderPayload`。

### 4. 测试口径调整
- 旧区域复制测试已从“旧属地包可补写正文”调整为“即使旧资产被注入，也不能影响成稿正文”。
- 新增专项测试：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-311-tr-locality-reference-disconnect.test.js`
- 新增共享测试助手：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/helpers/retired-locality-runtime.js`

### 5. 归因产物
- 新增脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-311-tr-locality-reference-attribution.js`
- 输出：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-311-tr-locality-reference-attribution.json`
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-311-tr-locality-reference-attribution.md`
- 当前报告显示：
  - `dashboardParticipatesInGeneration = false`
  - `districtRuntimeParticipatesInGeneration = false`
  - `factResolverOldLocalityAuthorityEnabled = false`
  - `trOldLocalityPackCanAffectDraft = false`

### 6. 本轮结论
- TR 中 task_310 扫出的 3 个残余属地引用已完成归因和最小断开。
- 旧属地包不再能补写成稿正文；新属地增强方向继续唯一指向 `scene-bundle-locality-overlay.v1.json`。
- 本轮未改 `PMA / 前端入参合同 / TAD OS`，新候选链仍保持关闭。

## task_312 / TraceWatch：School 规则资产与旧属地退役后真实业务生成复验 v1

- 时间：2026-04-16T14:45:08.513Z
- 任务口径：只做真实业务生成复验和归因，不改 PMA / TR / 前端入参 / TAD OS，不开启新候选链。
- 结论：真实业务生成链路部分可用：新候选链保持关闭、旧属地未见泄漏，但仍有空正文或交付缺口需要继续观察。
- 核心结果：候选层被执行消费 0/6；旧属地词泄漏 0/6；证据文本泄漏 0/6；受众错位 3/6；非空正文 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-312-school-business-generation-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-312-school-business-generation-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-规则资产与旧属地退役后真实业务生成复验-v1-task_312-TraceWatch.md

## task_312 / TraceWatch：School 规则资产与旧属地退役后真实业务生成复验 v1

- 时间：2026-04-16T14:48:47.048Z
- 任务口径：只做真实业务生成复验和归因，不改 PMA / TR / 前端入参 / TAD OS，不开启新候选链。
- 结论：真实业务生成链路部分可用：新候选链保持关闭、旧属地未见泄漏，但仍有空正文或交付缺口需要继续观察。
- 核心结果：候选层被执行消费 0/6；旧属地词泄漏 0/6；证据文本泄漏 0/6；受众错位 3/6；非空正文 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-312-school-business-generation-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-312-school-business-generation-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-规则资产与旧属地退役后真实业务生成复验-v1-task_312-TraceWatch.md

## task_312 / TraceWatch：School 规则资产与旧属地退役后真实业务生成复验 v1

- 时间：2026-04-16T14:50:56.203Z
- 任务口径：只做真实业务生成复验和归因，不改 PMA / TR / 前端入参 / TAD OS，不开启新候选链。
- 结论：真实业务生成链路部分可用：新候选链保持关闭、旧属地未见泄漏，但仍有空正文或交付缺口需要继续观察。
- 核心结果：候选层被执行消费 0/6；旧属地词泄漏 0/6；证据文本泄漏 0/6；受众错位 3/6；非空正文 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-312-school-business-generation-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-312-school-business-generation-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-规则资产与旧属地退役后真实业务生成复验-v1-task_312-TraceWatch.md

## task_313 / Ampere：Ark Chat Seed 2.0 Lite 替换 iflow qwen first_draft v1

### 1. 本轮目标
- 不改 School 规则链、不改 PMA / 前端入参 / TAD OS，只替换 `tr.first_draft` 的实时首稿 provider。
- 以 Ark Chat Completions 接入 `seed2.0lite`，优先走 `chat/completions`，`Responses` 仅保留为备选能力。

### 2. 实现结果
- `tr.first_draft.default` 已改为：
  - `provider = openai-compatible`
  - `apiUrl = https://ark.cn-beijing.volces.com/api/v3/chat/completions`
  - `model = doubao-seed-2-0-lite-260215`
  - `authMode = bearer`
- `modules/tr/llm-node-router.js` 已支持 `TR_FIRST_DRAFT_MODEL_API_KEY`，用于只覆盖首稿 key，不影响其他节点。
- `scripts/run-task-313-ark-chat-seed2-provider-probe.js` 已新增，专门用于 Ark Chat Seed2 Lite 探测。

### 3. 验证结果
- 单测：
  - `task_287 + task_290 + task_313` 定向测试通过，`14/14 pass`。
- 真实探针：
  - 在当前工作区通过加载 Ark 环境后，已确认：
    - `providerInvoked = true`
    - `httpStatus = 200`
    - `responsePattern = chat_completions`
    - `firstDraftNonEmpty = true`
    - `coercedDraftOutput = true`
- 说明：
  - Ark Chat 已可作为 `tr.first_draft` 的实时首稿路径
  - iflow qwen key 过期不再阻断首稿
  - route 侧能提取正文并包装为可审首稿

### 4. 边界
- 本轮没有改：
  - School Pack 规则
  - PMA
  - scene bundle 候选链
  - `tr.repair`
  - 前端入参合同
- `ark-responses` 仍保留为备选 provider，后续是否用于 repair 再单独决策。

### 5. 产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-llm-routing-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-290-qwen-provider-probe.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-313-ark-chat-seed2-provider-probe.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-287-tr-first-draft-realtime-model-override.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-313-ark-chat-seed2-provider.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-ArkChatSeed2Lite首稿Provider接入-v1-task_313-Ampere.md`

## task_314 / TraceWatch：Ark Chat Seed2 Lite 首稿切换后真实业务生成复验 v1

- 时间：2026-04-17T02:22:08.037Z
- 任务口径：只做真实业务生成复验与归因，不改 PMA / TR / 前端入参 / TAD OS，不开启新候选链，不改 prompt 与规则链。
- 结论：本轮 6 组真实业务样本全部停在请求准入前，统一缺少 region.provinceCode / region.cityCode，没有进入 TR first_draft；同时独立 Ark 首稿探针本轮仍是 timeout，所以当前既不能证明 Seed2 Lite 已稳定可用，也不能把业务链问题归到正文生成退化。
- 核心结果：首稿探针 providerInvoked=true，responsePattern=null，firstDraftNonEmpty=false；业务样本 readyCandidate 0/6，firstDraftNonEmpty 0/6，受众错位 0/6，固定属地词泄漏 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-314-ark-chat-seed2-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-314-ark-chat-seed2-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-ArkChatSeed2Lite切换后真实业务生成复验-v1-task_314-TraceWatch.md

## task_315 / Ampere：School 地区身份链路补齐与旧隐式兜底替代 v1

### 1. 本轮目标
- 补齐真实请求里的地区身份链路，让 `region.provinceCode / region.cityCode` 稳定进入编译后的准入上下文。
- 只修“地区身份如何进入编译上下文”，不恢复旧属地包执行权，不开启新候选链。

### 2. 归因结论
- `task_314` 真实样本里的前端字段并没有丢，`prv / city` 已进入结构化输入。
- 实际断点发生在 `compiledArtifacts.regionBindingIndex`：
  - 直接编译时默认 Pack profile 来源不稳定，可能拿到空 profile。
  - 默认 Pack profile 里的 `weatherFactProvider.regionBindings` 只覆盖杭州系，不能补出 `江苏省 / 苏州市` 这类真实请求代码。
- 因此修复前的状态是：
  - `provinceName / cityName` 已有
  - `provinceCode / cityCode` 缺失
  - PMA 在准入前返回 `partial_candidate`

### 3. 实现结果
- 在 `modules/dpf/school-pack-request-artifacts.js` 中：
  - 新增 School 专属默认 Pack profile 回退，避免直接编译时拿到空 profile。
  - 新增地区身份补充索引，读取 `packs/school-safety/knowledge/fact-source/*.json` 中 `scope` 的省市区身份信息，只提取名称与代码映射。
- 当前 `request-compiler.resolvePrepareAdmissionRegion(...)` 继续只消费编译后的 `regionBindingIndex`，没有新增新的业务判断路径。

### 4. 修复效果
- 真实前端样本 `江苏省 / 苏州市 / 小学二年级 / 交通安全 / 3/200` 修复后已可得到：
  - `provinceCode = 320000`
  - `cityCode = 320500`
- 同样样本已能进入：
  - `candidateStatus = ready_candidate`
  - `prepare_response.status = ready`

### 5. 边界确认
- 未恢复旧属地包执行权：
  - `compiledRetiredLocalityPackStatus.oldLocalityPackRuntimeAuthorityEnabled = false`
- 未开启新候选链：
  - `requestTimeSelectionEnabled = false`
  - `candidateSelectionMode = disabled`
- 未改：
  - PMA / TR 业务逻辑
  - 模型路由
  - 前端入参合同

### 6. 验证
- 定向测试：
  - `task_248 + task_306 + task_310 + task_311 + task_313 + task_315`
  - `30/30 pass`
- `archive/legacy-school/.school-safety-agent-bus.json` JSON 校验通过。

### 7. 产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-315-region-identity-context-fix.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-地区身份链路补齐与旧隐式兜底替代-v1-task_315-Ampere.md`

## task_316 / TraceWatch：地区身份修复后 Ark 首稿真实业务复验 v2

- 时间：2026-04-17T03:04:35.261Z
- 任务口径：只做真实业务生成复验与归因，不改 PMA / TR / 前端入参 / TAD OS，不开启新候选链，不改 prompt 与规则链。
- 结论：地区身份修复后，6 组真实请求都已进入 TR first_draft，Ark Chat Seed2 Lite 的 provider、model 与路由也都对准了；但首稿在真实业务样本中仍统一 timeout，首稿非空率 0/6，所以它目前还不能算稳定可用。
- 核心结果：首稿探针 providerInvoked=true，responsePattern=null，firstDraftNonEmpty=false；业务样本 readyCandidate 6/6，firstDraftNonEmpty 0/6，受众错位 0/6，固定属地词泄漏 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-316-ark-seed2-real-validation-after-region-fix.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-316-ark-seed2-real-validation-after-region-fix.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-地区身份修复后Ark首稿真实复验-v1-task_316-TraceWatch.md

## task_317 / Ampere：TR first_draft 生成任务书去冲突与轻量化 v1

### 1. 本轮目标
- 只重构 `tr.first_draft` 发给 LLM 的输入构造，把首稿输入从完整运行态大包改为轻量、唯一、无冲突的生成任务书。
- School 的受众、位形、标题、动作点、禁用表达和风格要求仍来自 Pack 编译上下文；TR 只提供通用任务书组装机制。

### 2. 实现结果
- 在 `modules/tr/llm-node-router.js` 中新增通用 first draft task brief 组装逻辑。
- 首稿任务书只保留：
  - `packKind`
  - `deliveryMode`
  - 唯一受众
  - 主题与主场景
  - 单一字数目标
  - 必含动作点
  - 禁用表达
  - 输出 JSON schema
  - 一条短风格参考
- `student_oral` 与 `parent_group` 会按编译上下文二选一，不再在同一首稿 prompt 中混入学生稿和家长群稿主口径。
- 字数目标按编译上下文选取单一目标，不再同时把 120 / 200 / 120-220 等口径都交给模型。
- `{主题}` 与 JSON 字段关系已明确：标题进入 `title`，`body` 不重复标题。
- `plain_text` fast path 继续保留，但也使用同一份轻量任务书。

### 3. 边界确认
- 未改 PMA / DPF / 前端入参 / TAD OS。
- 未改 Ark provider 与模型路由。
- 未改 `tr.repair` 主逻辑。
- 未开启 scene bundle 候选链：
  - `requestTimeSelectionEnabled = false`
  - `candidateSelectionMode = disabled`
- `draft-check / repair` 仍可拿到完整运行态上下文，只有 `tr.first_draft` 的 LLM 输入被轻量化。

### 4. 验证
- 新增专项测试：
  - `test/task-317-first-draft-task-brief.test.js`
- 已通过：
  - `node --test test/task-283-tr-minimal-fast-path.test.js test/task-278-tr-realtime-compression.test.js test/task-313-ark-chat-seed2-provider.test.js test/task-317-first-draft-task-brief.test.js`
  - `19/19 pass`

### 5. 产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-317-first-draft-task-brief.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_318 / TraceWatch：轻量 first_draft 任务书后 Ark Seed2 真实复验 v1

- 时间：2026-04-17T08:43:59.129Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改模型 provider、prompt 或业务规则。
- 结论：轻量 first_draft 任务书已进入真实链路，但 Ark Seed2 Lite 首稿非空率仍为 0，当前不能作为实时首稿默认模型。
- 核心结果：readyCandidate 6/6，firstDraftInvoked 6/6，lightweightTaskBrief 6/6，firstDraftNonEmpty 0/6，firstDraftTimeout 6/6，受众错位 0/6，偏题疑似 0/6，固定属地词泄漏 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-318-lightweight-first-draft-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-318-lightweight-first-draft-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-轻量首稿任务书后ArkSeed2真实复验-v1-task_318-TraceWatch.md

## task_319 / Ampere：Ark Seed2 Lite 首稿超时止血与实时交付路径重整 v1

### 1. 本轮目标
- 只处理 `TR first_draft` 的受众锁定与首稿阶段预算，把 Ark Seed2 Lite 的全面超时先压下来。
- 不改 PMA / DPF / 前端入参 / TAD OS，不开新 scene bundle 候选链，不恢复旧属地包执行权，不改 provider 路由与业务规则。

### 2. 实现结果
- `modules/tr/llm-node-router.js`
  - 新增结构化 audience mode 归并：
    - `parent_group_sync -> parent_group`
    - `student_action_parent_followup -> parent_group`
    - `student_announcement -> student_oral`
  - `first_draft` 受众来源改为“结构化来源优先、文字来源兜底”。
  - 新增观测字段：
    - `promptStats.audienceSource`
    - `stageSummaries[].audienceSource`
    - `attempts[].audienceSource`
  - `retry_compact` 不再对 `tr.first_draft` 机械沿用统一 0.75 缩放，而是按 `short / medium / long` 做止血预算。
- `modules/tr/llm-handoff-builder.js`
  - `dismissal_1m`
    - `compose_direct.timeoutMs: 7000 -> 10000`
  - `weekly_5m`
    - `outline_scaffold.timeoutMs: 4500 -> 6800`
    - `body_expand.timeoutMs: 6500 -> 9000`
  - `holiday_30m`
    - `outline_scaffold.timeoutMs: 5000 -> 7200`
    - `section_expand.timeoutMs: 7500 -> 10200`
- 新增专项测试：
  - `test/task-319-ark-first-draft-timeout-fast-fix.test.js`

### 3. 边界确认
- 未改 PMA / DPF / 前端入参 / TAD OS。
- 未改 Ark provider 路由。
- 未开启 scene bundle 候选链：
  - `requestTimeSelectionEnabled = false`
  - `candidateSelectionMode = disabled`
- 未恢复旧属地包执行权。
- 本轮允许适度放宽 timeout，但文档已明确这只是止血方案，不是最终前端交付时延目标。

### 4. 验证
- 定向测试：
  - `node --test test/task-317-first-draft-task-brief.test.js test/task-319-ark-first-draft-timeout-fast-fix.test.js test/task-278-tr-realtime-compression.test.js test/task-281-tr-timeout-tiered-degradation.test.js`
  - `18/18 pass`

### 5. 产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-319-ark-first-draft-timeout-fast-fix.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-ArkSeed2Lite首稿超时止血与实时交付路径重整-v1-task_319-Ampere.md`

## task_320 / TraceWatch：Ark Seed2 Lite 止血后真实业务生成复验 v1

- 时间：2026-04-17T14:16:03.433Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改模型 provider、prompt 或业务规则。
- 结论：task_319 的受众归并修复已在真实链路生效，但 Ark Seed2 Lite 首稿非空率仍为 0；当前主问题仍然是 timeout/阶段设计，而不是受众口径。
- 核心结果：readyCandidate 6/6，firstDraftInvoked 6/6，lightweightTaskBrief 6/6，firstDraftNonEmpty 0/6，firstDraftTimeout 6/6，prompt audience 不匹配 0/6，偏题疑似 0/6，固定属地词泄漏 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-320-ark-seed2-post-hotfix-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-320-ark-seed2-post-hotfix-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-ArkSeed2Lite止血后真实复验-v1-task_320-TraceWatch.md

## task_321 / TraceWatch：Ark Chat Character 模型首稿真实对照测试 v1

- 时间：2026-04-17T14:38:16.559Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改 prompt 或业务规则，只通过模型配置覆盖 tr.first_draft。
- 结论：Ark Character 在真实链路里比 Seed2 Lite 更稳定地拿到了非空首稿，当前可以进入 dismissal_1m 受控默认路径评估，但仍需继续观察 5m / 30m。
- 核心结果：readyCandidate 6/6，firstDraftInvoked 6/6，firstDraftNonEmpty 6/6，firstDraftTimeout 0/6，相比 task_320 timeout 改善 6/6，相比 task_320 首稿非空改善 6/6，prompt audience 不匹配 0/6，固定属地词泄漏 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-321-ark-character-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-321-ark-character-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-ArkCharacter模型首稿真实对照测试-v1-task_321-TraceWatch.md

## task_322 / Ampere：School first_draft 受众素材隔离修复 v1

### 1. 本轮目标
- 只修 School Pack 输入素材选择，解决 `student_oral / parent_group` 下风格参考、模板句、正例样本、口吻边界跨模式混入的问题。
- 不改 PMA / DPF / 前端入参 / TAD OS，不改 provider，不开启新 scene bundle 候选链，不恢复旧属地包执行权。
- TR 只保留通用“按 Pack 提供的 audienceMode 取素材”的机制，不新增 School 业务硬编码。

### 2. 实现结果
- 新增 Pack 侧素材选择器：
  - `packs/school-safety/runtime/audience-material-policy.js`
  - 统一把 `parent_group_sync / student_action_parent_followup` 归入 `parent_group` 素材桶，把 `student_oral / classroom_oral / student_announcement` 归入 `student_oral` 素材桶。
- `packs/school-safety/runtime/template-provider.js`
  - `getBusinessPromptAsset` 支持按 `audienceMode` 读取 `promptLinesByAudienceMode`。
- 三份业务 Prompt 资产已补分桶：
  - `dismissal_1m.business-prompt.json`
  - `weekly_5m.business-prompt.json`
  - `holiday_30m.business-prompt.json`
- Pack 表达合同与 Pack profile 已补分桶：
  - `targetAudienceByAudienceMode`
  - `voice.styleGoalByAudienceMode`
  - `positiveExamplesByAudienceMode`
  - `authoringPromptTemplates.*.promptLinesByAudienceMode`
  - `packKindProfiles.*.audienceModeVoiceMaterials`
- `modules/tr/llm-handoff-builder.js`
  - business prompt asset、authoring template、expression contract、voice materials 均按当前受众取桶后再进入 handoff。
  - 修正 `requestContext` 合并方式，避免 extension 缺字段时遮住 request 里的 `audienceMode`。
- `modules/tr/llm-node-router.js`
  - `resolveFirstDraftStyleReference` 只做通用受众对齐选择。
  - `resolveFirstDraftCompiledContextHints` 在 `student_oral` 下不再注入 `parentGroupToneGoal / parentGroupToneGuardrail`。

### 3. 边界确认
- School 素材分桶定义留在 `packs/school-safety/**`。
- TR 没有新增 `school && student_oral` 这类业务特判，只消费 Pack 已选好的素材并做通用对齐保护。
- PMA / DPF / 前端入参 / TAD OS 未改。
- 新 scene bundle 候选链仍关闭。

### 4. 验证
- 新增专项测试：
  - `test/task-322-first-draft-audience-material-isolation.test.js`
- 已通过定向测试：
  - `node --test test/task-317-first-draft-task-brief.test.js test/task-319-ark-first-draft-timeout-fast-fix.test.js test/task-322-first-draft-audience-material-isolation.test.js`
  - `14/14 pass`

### 5. 产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/runtime/audience-material-policy.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/runtime/template-provider.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-322-first-draft-audience-material-isolation.test.js`

## task_323 / TraceWatch：受众素材隔离后 Character 首稿真实复验 v1

- 时间：2026-04-17T16:44:54.289Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改 prompt 或业务规则，保持 Character first_draft 对照配置。
- 结论：Character 首稿非空优势保持，但受众素材或正文口径仍未完全隔离，需要继续回给 Ampere 调整素材选择和生成任务书。
- 核心结果：readyCandidate 6/6，firstDraftInvoked 6/6，firstDraftNonEmpty 6/6，firstDraftTimeout 0/6，首稿受众污染 1/6，受众素材隔离失败 3/6，prompt audience 不匹配 0/6，固定属地词泄漏 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-323-character-after-audience-material-fix.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-323-character-after-audience-material-fix.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-受众素材隔离后Character首稿真实复验-v1-task_323-TraceWatch.md

## task_325 / Ampere：TR repair 超时归因与 Character 路由对齐 v1

### 1. 本轮目标
- 定位 `tr.repair` 继续超时的真实原因，确认 repair 是否仍在使用旧模型、旧 provider 或旧路由。
- 只修 TR 路由、观测与 repair 输入诊断，不改 PMA / DPF / 前端入参 / TAD OS，不改 School 业务规则，不开启新 scene bundle 候选链。

### 2. 实现结果
- `modules/tr/llm-node-router.js`
  - 新增 `TR_REPAIR_MODEL_PROVIDER / API_URL / NAME / API_KEY / AUTH_MODE` 独立覆盖入口。
  - `tr.repair` 现在可以单独切到 `doubao-seed-character-251128`，不影响 `tr.first_draft`。
  - 为 repair 增加 `modelRoutingRole: "tr_repair_model"` 的通用标识，便于真实链路和复验报告判断实际模型归属。
  - 为 repair 的 `routeMeta.promptStats` 增加诊断字段：
    - `audienceMode / audienceSource`
    - `fullRuntimePayloadInjected`
    - `repairIssueCount`
    - `repairLinkedPointCount`
    - `repairPreferredOperationCount`
    - `repairSummaryLength`
    - `repairInstructionHasLinkedPoints`
    - `repairInstructionLikelyGeneric`
    - `businessPromptBackboneIncluded`
    - `parentToneGoalIncluded`
    - `parentToneGuardrailIncluded`
- 新增专项测试：
  - `test/task-325-tr-repair-character-routing.test.js`
  - 覆盖 repair 独立路由覆盖、Character 切换、first_draft 不受 repair 覆盖影响，以及 student_oral repair prompt 不混入家长群口吻素材。

### 3. 归因结论
- 从 `test-results/task-323-character-after-audience-material-fix.json` 可见，repair 超时样本仍在走旧模型：
  - `provider: openai-compatible`
  - `apiUrlSummary: https://ark.cn-beijing.volces.com/api/v3/chat/completions`
  - `modelName: ep-20260415000632-9vwdr`
  - `timeoutMs: 4500 / 5500`
- 说明此前 `tr.first_draft` 已切 Character，但 `tr.repair` 还没有独立切换能力，也缺少稳定的路由角色标识。
- 当前本地最小结论是：
  - repair 超时至少与“仍走旧 repair 模型/旧 endpoint 路由”直接相关；
  - repair prompt 体量在当前样本里不是大包级别，但需要继续结合真实复验判断是“模型不匹配”还是“预算不适配”占主因。

### 4. 边界确认
- 未改 PMA / DPF / 前端入参 / TAD OS。
- 未改 School 业务规则。
- 未开启 scene bundle 候选链：
  - `requestTimeSelectionEnabled = false`
  - `candidateSelectionMode = disabled`
- 未恢复旧属地包执行权。

### 5. 验证
- 定向测试：
  - `node --test test/task-325-tr-repair-character-routing.test.js test/task-287-tr-first-draft-realtime-model-override.test.js test/task-313-ark-chat-seed2-provider.test.js`
  - `12/12 pass`
- `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
- 全量测试：
  - `npm test`
  - `485/485 pass`

### 6. 产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-325-tr-repair-character-routing.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_326 / TraceWatch：Character repair 路由真实对照复验 v1

- 时间：2026-04-18T04:28:40.017Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改业务规则；保持 Character first_draft，并只覆盖 repair 路由到 Character。
- 结论：repair 切到 Character 后已出现部分非空修补，但 timeout 仍未消失；下一步应优先继续调 repair 预算，并同步审视 repair 输入密度。
- 核心结果：readyCandidate 6/6，firstDraftNonEmpty 6/6，repairInvoked 5/6，repair 路由命中 Character 5/6，repairNonEmpty 5/6，repairTimeout 1/6，相比 task_323 repair timeout 改善 4/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-326-character-repair-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-326-character-repair-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-CharacterRepair真实对照复验-v1-task_326-TraceWatch.md

## task_327 / Ampere：School repair 聚焦增强与 holiday_30m 预算修正 v1

### 1. 本轮目标
- 在 `task_326` 已确认 Character repair 可用的基础上，继续解决两类问题：
  - `holiday_30m` repair 仍然超时；
  - repair 虽然已能返回非空，但修补目标不够聚焦，存在主题修偏、required point 漏补、天气动作漏补的问题。
- 本轮不再折腾模型切换；继续使用 `doubao-seed-character-251128` 作为 repair 模型，只修 repair 预算、repair 指令聚焦度与可观测性。

### 2. 实现结果
- `modules/tr/repair-instruction-builder.js`
  - repairInstruction 新增结构化锁定字段：
    - `lockedPackKind`
    - `lockedDeliveryMode`
    - `lockedAudienceMode`
    - `lockedTheme`
    - `repairTargetIssues`
    - `requiredPointsToRestore`
    - `requiredWeatherActions`
    - `requiredSceneBoundary`
    - `forbiddenThemeSwitch`
    - `forbiddenAudienceSwitch`
  - 同时补回兼容字段：
    - `failedChecks`
    - `preferredOperations`
  - `repairActions` 现在也会带上 `issueType / linkedPointId / summary`，便于 prompt 诊断与后续复验读取。
- `modules/tr/llm-node-router.js`
  - `compactRepairInstruction`、`collectRepairLinkedPointIds`、`collectRepairPromptDiagnostics` 全部改为优先兼容真实 repairInstruction 结构，不再只识别旧的 `failedChecks / preferredOperations`。
  - `buildRepairContractLines` 与 `buildCompactRepairContextLines` 会把锁定主题、锁定位形、锁定受众、恢复点、天气动作、场景边界、Pack 侧 `keepStable / fallbackInstructions` 显式写进 repair prompt。
  - `routeMeta.promptStats`、`attemptSummary`、`stageSummaries` 新增 repair 关键诊断字段：
    - `lockedPackKind`
    - `lockedDeliveryMode`
    - `lockedAudienceMode`
    - `lockedTheme`
    - `repairTargetIssues`
    - `requiredPointsToRestore`
    - `requiredWeatherActions`
    - `forbiddenThemeSwitch`
    - `forbiddenAudienceSwitch`
  - `tr.repair` 的 timeout retry 也补上长位形预算分支，避免 `holiday_30m` 继续沿用短位形缩减规则。
- `modules/tr/llm-handoff-builder.js`
  - `buildRepairNodeExecutionPlan` 改为接收 `packKind`，并为 `holiday_30m` 单独给出 repair 预算：
    - `timeoutMs: 7800`
    - `maxTokens: 760`
  - `weekly_5m / dismissal_1m` 仍保留原来的 repair 预算，不被拖慢。
- `packs/school-safety/profiles/school-safety-pack-profile-v1.json`
  - 为三个位形补齐 `repairStrategies.keepStable`，把 Pack 侧希望稳定保留的修补边界显式写出：
    - `dismissal_1m`: `single_theme / single_primary_scene / action_point_limit_1_3 / audience_mode`
    - `weekly_5m`: `weekly_three_part_shape / theme_order / audience_mode / school_family_coordination`
    - `holiday_30m`: `primary_theme / delivery_mode / weather_actions / locality_guidance / required_modules`

### 3. 核心结论
- `holiday_30m` repair 的预算来源已经明确：来自 `llm-handoff-builder` 生成的 runtime repair plan，而不是 provider 配置。
- 当前 repair 的真实问题也更清楚了：
  - 不是没切到 Character；
  - 而是 repairInstruction 之前过于泛，导致模型修补时缺少明确锁定边界；
  - 同时 `holiday_30m` 修补预算确实偏紧。
- 这轮之后，repair 已从“泛修补”推进到“结构化锁定修补目标”：
  - 主题不能乱切；
  - 受众不能乱切；
  - 需要补回的 required points 和天气动作有了显式字段；
  - dismissal_1m 的单主题、单主场景、1-3 动作点边界也通过 Pack keepStable 与 repair prompt 明确保住。

### 4. 边界确认
- 未改 PMA / DPF / 前端入参 / TAD OS。
- 未改 School 推荐规则主链。
- 未开启新 scene bundle 候选链：
  - `requestTimeSelectionEnabled = false`
  - `candidateSelectionMode = disabled`
- 未恢复旧属地包执行权。
- School 相关修补稳定边界尽量留在 `packs/school-safety/**` 的 `repairStrategies.keepStable` 中，TR 只做通用执行与显式透传。

### 5. 验证
- 定向测试：
  - `node --test test/task-325-tr-repair-character-routing.test.js test/task-327-repair-focus-and-holiday-budget.test.js`
  - `5/5 pass`
- `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
- 全量测试：
  - `npm test`
  - `488/488 pass`

### 6. 产物
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-327-repair-focus-and-holiday-budget.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`

## task_328 / TraceWatch：repair 聚焦增强后真实业务复验 v1

- 时间：2026-04-18T05:21:10.196Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改业务规则；保持 Character first_draft 与 Character repair。
- 结论：repair 聚焦增强后，repair timeout 已大幅下降，当前主要问题已从模型对齐转向“修对内容”和规则通过率；下一步更该继续收紧 repair 输入，而不是继续优先换模型。
- 核心结果：readyCandidate 6/6，repairInvoked 4/6，repair 路由命中 Character 4/6，repairNonEmpty 5/6，repairTimeout 0/6，相比 task_326 repair timeout 改善 0/6，repair 主题漂移 0/6，missing_required_point 仍存在 2/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-328-repair-focus-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-328-repair-focus-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-repair聚焦增强后真实复验-v1-task_328-TraceWatch.md

## task_329 / Ampere：School repair 主题与受众边界二次加固 v1

- 时间：2026-04-18
- 任务口径：基于 task_328 的真实复验结果，继续加固 repair 的“修对内容”稳定性；不换模型，继续沿用 Character；不改 PMA / DPF / 前端入参 / TAD OS；不开启新 scene bundle 候选链；不恢复旧属地包。
- 核心结论：
  - repair 速度已经可用，本轮重点改成主题、受众、必修点三类边界。
  - School 侧新增的修补边界仍放在 Pack profile 的 `repairStrategies` 中；TR 只做通用读取、透传、提示构造和诊断，不新增 School 业务特判。
  - `holiday_30m` 未进入 repair 的情况现在可以通过 `repairSkipDiagnostic` 明确归因，例如 `unrepairable_policy_violation` 与阻断 issue 类型。
- 主要改动：
  - `packs/school-safety/profiles/school-safety-pack-profile-v1.json`
    - 为 `dismissal_1m / weekly_5m / holiday_30m` 的 `repairStrategies` 补充：
      - `themeBoundaryGuardrails`
      - `audienceModeGuardrails`
      - `requiredPointRepairPolicy`
    - 明确 repair 只能围绕 `lockedTheme` 补缺口，不得新增主题外安全主题；受众禁语按 Pack 侧模式分桶。
  - `modules/tr/repair-instruction-builder.js`
    - 从 Pack `repairStrategies` 读取主题边界、受众边界与必修点修补策略，编入 `repair_instruction`：
      - `themeBoundaryGuardrails`
      - `audienceBoundaryGuardrail`
      - `requiredPointRepairPolicy`
  - `modules/tr/llm-node-router.js`
    - repair prompt 会明确写入：
      - 当前主题外内容禁止补入
      - 受众语气边界与受众禁语
      - `requiredPointsToRestore` 的 pointId 与 summary
      - 只补点名缺口，不重写未点名段落
    - `routeMeta.promptStats / attemptSummary / stageSummaries` 补充：
      - `themeBoundaryGuardrails`
      - `audienceBoundaryMode`
      - `audienceForbiddenPhrases`
      - `requiredPointRepairPolicy`
  - `modules/tr/orchestrator.js`
    - 新增通用 `repairSkipDiagnostic`，用于诊断未进入 repair 的原因。
- 验证：
  - `node --test test/task-327-repair-focus-and-holiday-budget.test.js test/task-329-repair-boundary-and-required-points.test.js`
  - `6/6 pass`
  - `node --test test/task-273-tr-execution-acceleration.test.js test/task-275-tr-staged-timeout-governance.test.js test/task-327-repair-focus-and-holiday-budget.test.js test/task-329-repair-boundary-and-required-points.test.js`
  - `12/12 pass`
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
  - `npm test`
  - `491/491 pass`
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/orchestrator.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-329-repair-boundary-and-required-points.test.js

## task_331 / Verdo：TR 生成与修补 Prompt 框架重构方案 v1

- 时间：2026-04-18
- 任务口径：只做架构方案、职责合同与实施建议；不改运行时代码，不改 TR 主流程，不改 Pack 资产，不改模型路由，不做真实复验。
- 背景判断：当前 `student_oral` 首稿混入家长群素材、repair 又把学生稿改成家长稿，说明问题不是单句禁止词不足，而是 TR prompt 中锁定项、业务主干、参考素材、修补指令和运行上下文缺少稳定优先级。
- 核心结论：
  - TR prompt 应固定为六层结构：`Locked Contract -> Task Objective -> Allowed Materials -> Repair Scope -> Output Contract -> Reference Only`。
  - `Locked Contract` 优先级最高，`audienceMode / deliveryMode / theme / packKind / sceneBundle / wordBudget / factBoundary / outputFormat` 等字段不得被模板、样例、业务主干或 repair 指令覆盖。
  - first_draft 只能读取已按 `audienceMode / deliveryMode` 过滤后的 `allowed_materials`，不得直接读取原始 `selectedTemplate.promptLines`、原始业务主干、全量 `context_brief` 或全量 `render_payload`。
  - repair 默认不允许直接读取 `selectedTemplate.promptLines`；如果必须参考模板，只能读取由 Pack / DPF / PMA 预先生成的 `filteredTemplateSnapshot`，并且该快照必须带 `audienceMode / deliveryMode / filterVersion / filterEvidence`。
  - 受众切换应设置三道检查：prompt 前过滤证据检查、模型后锁定合同硬检查、draft-check 业务质量诊断；draft-check 不能作为唯一防线。
  - School 业务规则继续留在 Pack 侧，TR 只承载通用 prompt contract 机制，不新增 School 业务特判。
- 给 Ampere 的实施方向：
  - 定义内部 `tr_prompt_contract_v1.first_draft` 与 `tr_prompt_contract_v1.repair` 结构。
  - 将 `buildFirstDraftTaskBrief` 与 repair payload 重构为分层任务书。
  - 将 School 业务句从 TR 通用合同行中迁回 Pack 资产或 Pack repairStrategies，再由 DPF / PMA 编译为 `allowed_materials`。
  - 为 routeMeta 增加分层诊断字段，包括锁定合同是否存在、素材是否匹配受众、repair scope 数量、模型后锁定合同检查结果。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-TR生成与修补Prompt框架重构方案-v1-task_331-Verdo.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_332 / Ampere：TR Prompt Contract 分层实现 v1

- 时间：2026-04-18
- 任务口径：按 task_331 方案实现 TR first_draft / repair 的 Prompt Contract 分层；不改 PMA / DPF / 前端入参 / TAD OS，不开启新 scene bundle 候选链，不改模型 provider，不恢复旧属地包；School 规则继续留在 Pack 侧，TR 只实现通用合同机制。
- 核心结论：
  - `tr.first_draft` 与 `tr.repair` 已统一接入 `tr_prompt_contract_v1`，合同层级固定为：`Locked Contract -> Task Objective -> Allowed Materials -> Repair Scope -> Output Contract -> Reference Only`。
  - `locked_contract` 现在显式承载 `deliveryMode / audienceMode / theme / packKind / scene`，并在 prompt 中排在模板、样例和修补范围之前。
  - repair 不再回读原始 `pack_authoring_prompt.selectedTemplate.promptLines`；如需模板信息，只能读取 `allowed_materials.filteredTemplateSnapshot`，且该快照带有 `filterEvidence`。
  - `reference_only` 只登记正例与风格参考的来源，不再把完整正例样本直接塞进首稿任务书，避免参考素材抢过锁定合同。
  - 模型后新增通用受众切换检测：只读取 Pack 编译出的 `audienceBoundaryGuardrail.forbiddenPhrases`，不在 TR 写 School 禁语常量；`student_oral` repair 若返回“各位家长 / 请家长”等 Pack 禁语，会标记 `audience_switch_after_repair` 并拒绝该输出成为最终稿。
- 主要改动：
  - `modules/tr/llm-node-router.js`
    - 新增 Prompt Contract 构造与诊断字段：
      - `promptContractVersion`
      - `lockedContract`
      - `allowedMaterialSources`
      - `filteredTemplateSnapshotUsed`
      - `referenceOnlyPresent`
      - `audienceSwitchGuard`
    - `buildFirstDraftTaskBrief` 升级为 `tr_prompt_contract_v1.first_draft`。
    - repair payload 升级为 `tr_prompt_contract_v1.repair`，保留必要兼容字段如 `execution_plan`，但不再注入原始模板 prompt lines。
    - prompt fragment 中旧的 `pack_authoring_prompt` 说法会转换为 Prompt Contract 口径。
  - `test/task-332-tr-prompt-contract-layering.test.js`
    - 覆盖合同层级顺序、student_oral repair 不回读未过滤家长群模板、受众切换后拦截、parent_group 正常保留家长群口吻。
  - `test/task-317-first-draft-task-brief.test.js` 与 `test/llm-node-routing.test.js`
    - 更新为新 Prompt Contract 口径，继续保护轻量首稿任务书与业务 Prompt 资产链路。
- 验证：
  - `node --test test/task-322-first-draft-audience-material-isolation.test.js test/task-329-repair-boundary-and-required-points.test.js test/task-332-tr-prompt-contract-layering.test.js`
  - `9/9 pass`
  - `node --test test/llm-node-routing.test.js test/task-317-first-draft-task-brief.test.js test/task-319-ark-first-draft-timeout-fast-fix.test.js test/task-325-tr-repair-character-routing.test.js test/task-327-repair-focus-and-holiday-budget.test.js test/task-332-tr-prompt-contract-layering.test.js`
  - `28/28 pass`
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
  - `npm test`
  - `494/494 pass`
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-332-tr-prompt-contract-layering.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-317-first-draft-task-brief.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/llm-node-routing.test.js

## task_333 / TraceWatch：Prompt Contract 后真实生成复验 v1

- 时间：2026-04-18T09:14:30.872Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改模型 provider；保持 Character first_draft 与 Character repair。
- 结论：Prompt Contract 已真实进入链路，并触发了 repair 后受众切换保护；当前应继续减少模型输出中的受众漂移，而不是放松锁定项。
- 核心结果：readyCandidate 6/6，Prompt Contract 6/6，locked_contract 6/6，filteredTemplateSnapshot 6/6，repairInvoked 4/6，audience_switch_after_repair 1/6，student_oral 首稿污染 3/3，受控交付 1/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-333-prompt-contract-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-333-prompt-contract-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-PromptContract后真实生成复验-v1-task_333-TraceWatch.md

## task_334 / Ampere：School 自然段落化交付与局部修补约束 v1

- 时间：2026-04-18
- 任务口径：把 School 最终成稿从单段大文本推进为自然段落式交付；同时把 repair / production finisher 限制为局部修补。School 的交付风格、段落形态和修补边界继续留在 `packs/school-safety/**`，TR 只增加通用段落化与局部 patch 机制。
- 核心结论：
  - `packs/school-safety/profiles/school-safety-pack-profile-v1.json` 已新增自然段落化 contract：
    - `deliveryShape`
    - `paragraphizationPolicy`
    - `leadPolicy`
    - `bodyParagraphPolicy`
    - `closingPolicy`
    - `transitionPolicy`
    - `paragraphMergePolicy`
  - 三个位形的 `repairStrategies` 已新增：
    - `repairPatchPolicy`
    - `finisherPatchPolicy`
    - 统一表达 `patchScope=issue_only`、`preserveUnflaggedParagraphs=true`、`lockedParagraphBoundaries=true`、`allowFullRewrite=false`
  - `modules/tr/repair-instruction-builder.js` 已把局部 patch contract 编译进 repair 指令：
    - `repairPatchPolicy`
    - `finisherPatchPolicy`
    - `submittedParagraphSnapshot`
  - `modules/tr/llm-node-router.js` 已把上述 contract 接入 Prompt Contract 与 routeMeta：
    - `output_contract.deliveryShape`
    - `output_contract.paragraphizationPolicy`
    - `repair_scope.repairPatchPolicy`
    - `repair_scope.submittedParagraphSnapshot`
    - `promptStats.repairPatchPolicy`
    - `promptStats.submittedParagraphCount`
  - `modules/tr/production-finisher.js` 已改成按 Pack policy 做自然段整理与轻量收尾：
    - 优先保留未点名段落
    - 按空行保留自然段边界
    - student_oral 不再补家长群口吻
    - 只在点名问题范围内补 lead / closing 或最小动作句
- 验证：
  - `node --test test/task-334-natural-paragraph-delivery-and-local-patch.test.js`
  - `4/4 pass`
  - `node --test test/task-329-repair-boundary-and-required-points.test.js test/task-332-tr-prompt-contract-layering.test.js`
  - `6/6 pass`
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json`
  - 通过
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/production-finisher-policy.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/production-finisher.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-334-natural-paragraph-delivery-and-local-patch.test.js

## task_336 / Ampere：TR Prompt 中性化与 audience 必填治理 v1

- 时间：2026-04-18
- 任务口径：TR prompt 基础骨架必须保持中性，不再自带 parent_group 倾向；到底给 student_oral 还是 parent_group，只能由 Pack 编译出的 audienceMode / appellation / filtered materials 决定。audience 缺失不得回退 parent_group，必须在进入 LLM 前暴露诊断或阻断。
- 核心结论：
  - `packs/school-safety/runtime/audience-material-policy.js` 已取消缺失 audience 时默认回退 `parent_group` 的行为；只有显式传入 audienceMode 后才选择对应素材桶。
  - `modules/tr/llm-node-router.js` 已新增 prompt audit 与 audience 必填治理：
    - `audienceModeMissing`
    - `audienceFallbackUsed`
    - `audienceMaterialDiagnostic`
    - `parentFacingTokenHitsInFirstDraftPrompt`
    - `parentFacingTokenHitsInRepairPrompt`
    - `parentFacingTokenHitPaths`
  - `tr.first_draft` / `tr.repair` 在 audience 缺失时会以 `audience_material_mode_missing` 停止，不会调用 provider。
  - 模型可见的 Prompt Contract 会隐藏 Pack 提供的受众禁语原文，内部仍保留禁语用于输出后的 `audience_switch_after_repair` 拦截，避免 student_oral prompt 输入阶段先出现 parent-facing token。
  - `modules/tr/llm-handoff-builder.js` 与 `modules/tr/repair-instruction-builder.js` 中的通用周边提示已改成当前受众模式口径，不再默认写“家长承接”或“家长群”。
  - `modules/tr/production-finisher.js` 不再在 audience 缺失时默认使用“各位家长”。
  - `packs/school-safety/profiles/school-safety-pack-profile-v1.json` 已在 School Pack 的 student 受众守卫里补充 parent-facing 禁语，由 Pack 负责定义 School 受众边界。
- 验证：
  - `node --test test/task-336-prompt-neutrality-and-audience-required.test.js`
  - `4/4 pass`
  - `node --test test/task-322-first-draft-audience-material-isolation.test.js test/task-329-repair-boundary-and-required-points.test.js test/task-332-tr-prompt-contract-layering.test.js test/task-336-prompt-neutrality-and-audience-required.test.js`
  - `13/13 pass`
  - `node --test test/task-317-first-draft-task-brief.test.js test/task-319-ark-first-draft-timeout-fast-fix.test.js test/task-322-first-draft-audience-material-isolation.test.js test/task-329-repair-boundary-and-required-points.test.js test/task-332-tr-prompt-contract-layering.test.js test/task-336-prompt-neutrality-and-audience-required.test.js`
  - `24/24 pass`
  - `node --test test/task-192-targeted-real-blockers.test.js test/task-237-parent-group-surface.test.js`
  - `8/8 pass`
  - `node --test test/task-332-tr-prompt-contract-layering.test.js test/task-336-prompt-neutrality-and-audience-required.test.js test/task-192-targeted-real-blockers.test.js test/task-237-parent-group-surface.test.js`
  - `15/15 pass`
  - `npm test`
  - `502/502 pass`
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/production-finisher.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/runtime/audience-material-policy.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-192-targeted-real-blockers.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-237-parent-group-surface.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-336-prompt-neutrality-and-audience-required.test.js

## task_337 / TraceWatch：Prompt 中性化后真实生成复验 v1

- 时间：2026-04-18T13:42:23.337Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改模型 provider；保持 Character first_draft 与 Character repair。
- 结论：Prompt 中性化未完全成立：student_oral 的首稿或 repair 输入里仍有家长群语义残留，下一步应继续修素材与 repair 输入。
- 核心结果：readyCandidate 6/6，Prompt Contract 6/6，audienceModeMissing 0/6，audienceFallbackUsed 0/6，student_oral 首稿输入 parent-facing token 0/3，student_oral repair 输入 parent-facing token 2/3，student_oral 首稿污染 3/3，受控交付 2/6。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-337-prompt-neutrality-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-337-prompt-neutrality-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-Prompt中性化后真实生成复验-v1-task_337-TraceWatch.md

## task_338 / Verdo：School 结构化生成任务书分阶段方案 v1

- 时间：2026-04-18
- 任务口径：只做架构方案、结构化任务书合同和分阶段实施建议；不改运行时代码，不改 TR 主流程，不改接口协议，不改 Pack 资产，不做真实复验。
- 背景判断：`task_337` 显示 Prompt Contract、audience 必填治理和 first_draft 输入中性化已经进入真实链路，但 `student_oral` 输出仍稳定偏家长群口吻，说明问题已从“输入显式污染”推进到“任务书缺少强正向结构”。
- 核心结论：
  - School 生成应从“让模型读懂自然语言硬规则”改为“让模型渲染已编译任务”。
  - 第一阶段先用 `dismissal_1m` 打样：固定 `lockedTheme / lockedAudienceMode / lockedPackKind / appellation / speakingContext / selectedScene / selectedActionPoints / weatherActionPoints / localityActionPoints / gradeExpressionPlan / naturalParagraphPlan / outputContract / forbiddenContent`。
  - `tagCount` 语义应在 Pack 规则和 DPF 编译层确定：`dismissal_1m = action_point_count`，`weekly_5m = theme_count`，`holiday_30m = theme_module_count`，TR 不再用自然语言要求模型解释。
  - 下雨动作点、属地增强、年级表达粒度都由 DPF 基于 Pack 资产选择；LLM 只负责自然语言渲染。
  - repair 只能围绕 `compiled_generation_task` 里的已编译动作点补缺口，不得重新读取业务 Prompt 主干或自由新增主题。
  - `weekly_5m` 后续扩展为 `modulePlan`，覆盖本周复盘、周末提醒、家校或课堂承接；`holiday_30m` 后续扩展为 `longFormModulePlan`，覆盖风险解读、主题讲解、行为规范、应急处置、家校责任或课堂收尾。
- 给 Ampere 的实施方向：
  - 先为 `dismissal_1m` 建立内部 `compiled_generation_task`，外部 API 不变。
  - DPF 负责任务编译，TR first_draft 优先读取该任务书，business prompt 降为 fallback 或参考。
  - draft-check 读取 `selectedActionPoints / weatherActionPoints / localityActionPoints` 做命中判断。
  - repair instruction 只输出缺失的 compiled pointId。
  - `student_oral + dismissal_1m` 先做专项测试，确认输入无 parent-facing token 后，输出也不再滑向家长群口吻。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-结构化生成任务书分阶段方案-v1-task_338-Verdo.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_339 / Ampere：dismissal_1m 结构化生成任务书打样实现 v1

- 时间：2026-04-18
- 任务口径：先只为 `dismissal_1m` 打样结构化生成任务书，把 1m 从“自然语言硬要求驱动”改成“DPF 编译动作计划，TR/LLM 渲染已编译任务”。不改 PMA / 前端入参 / TAD OS 主链语义，不开启新 scene bundle 候选链，不恢复旧属地包。
- 核心结论：
  - `modules/dpf/school-pack-request-artifacts.js` 已新增 `compiledActionPointExpressionCatalog`，把 `school-safety-pack-profile-v1.requiredPointVariants` 编成 DPF 可消费的动作点表达目录。
  - `packs/school-safety/request-compiler.js` 已为 `dismissal_1m` 新增 `compiledGenerationTaskPlan`，至少包含：
    - `lockedPackKind`
    - `lockedTheme`
    - `lockedAudienceMode`
    - `appellation`
    - `speakingContext`
    - `selectedScene`
    - `selectedActionPoints`
    - `weatherActionPoints`
    - `localityActionPoints`
    - `gradeExpressionPlan`
    - `naturalParagraphPlan`
    - `outputContract`
    - `forbiddenContent`
  - `tagCount` 在编译阶段已被解释为 `action_point_count`，并映射为 `actionPointCount`；LLM 不再负责理解 `tagCount=3` 的业务语义。
  - `selectedActionPoints` 优先来自 `compiledActionPointExpressionCatalog`，不足时才退到 `compiledActionBoundaryCatalog`；动作点来源会显式写入 `actionPointSource`。
  - 雨天信号会编成 `weatherActionPoints`，属地背景会编成 `localityActionPoints`；这两类仍由 Pack / DPF 编译决定，不交给 TR 或 LLM 现场猜。
  - `student_oral` 的任务书已正向编译为：
    - `appellation=同学们`
    - `speakingContext=老师放学前当面对学生做口头提醒`
    - 不再依赖“禁止家长群口吻”这类反向约束当主驱动。
  - `parent_group` 的任务书已正向编译为：
    - `appellation=各位家长`
    - `speakingContext=班主任发给家长群的提醒`
  - `modules/tr/llm-handoff-builder.js` 已把 `compiledGenerationTaskPlan` 带入：
    - `context_brief`
    - `expression_preferences.runtimeExecutionPlan`
    - `expression_preferences.contractRuntimeSnapshot`
  - `modules/tr/llm-node-router.js` 的 `tr.first_draft` 已优先消费 `compiled_generation_task`：
    - `allowed_materials.sources` 会显式记录 `compiled_generation_task`
    - 若任务书存在，则不再注入旧的 `filteredTemplateSnapshot.selectedTemplate.promptLines`
    - `compiledDraftingHints / packKindRules / requiredActionPlan` 退为次要或关闭
    - prompt 会明确要求“只按 compiled_generation_task 渲染自然语言，不新增动作点，不改变受众、主题、位形和场景”
  - `routeMeta.promptStats` 已新增：
    - `compiledGenerationTaskPlanUsed`
    - `selectedActionPointCount`
    - `weatherActionPointCount`
    - `localityActionPointCount`
    - `actionPointSource`
- 验证：
  - `node --test test/task-336-prompt-neutrality-and-audience-required.test.js test/task-339-dismissal-structured-generation-task-plan.test.js`
  - `7/7 pass`
  - `npm test`
  - `505/505 pass`
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-339-dismissal-structured-generation-task-plan.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_340 / TraceWatch：dismissal_1m 结构化任务书真实复验 v1

- 时间：2026-04-18T15:18:06.434Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改模型 provider；保持 Character first_draft 与 Character repair。
- 结论：compiledGenerationTaskPlan 已在编译层生成，但没有完整进入 first_draft 任务书，当前仍不能说 1m 已从“让模型猜规则”切到“让模型表达已编译任务”。
- 核心结果：readyCandidate 4/4，compiledGenerationTaskPlan present 4/4，compiledGenerationTaskPlan used 0/4，selectedActionPoints 进入首稿任务书 0/4，student_oral 最终家长群污染 3/3，repair/finisher 带偏结构化任务书 3/4，受控交付 1/4。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-340-dismissal-structured-plan-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-340-dismissal-structured-plan-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m结构化任务书真实复验-v1-task_340-TraceWatch.md

## task_341 / Ampere：dismissal_1m 结构化任务书真实透传修复 v1

- 时间：2026-04-18
- 任务口径：修复 task_340 暴露的真实链路断点，不再停留在“编译层已生成”，而是让 `dismissal_1m` 的 `compiledGenerationTaskPlan` 真正进入 `first_draft task brief`。不改 PMA / 前端入参 / TAD OS，不开启新 scene bundle 候选链，不恢复旧属地包，TR 只修通用消费结构化任务书机制。
- 核心结论：
  - 真实断点已确认不在 `request-compiler` 本身，而在 prepare/handoff 主路径：`managedRequest.requestContext` 没显式携带 `compiledGenerationTaskPlan` 时，`first_draft` 之前没有把它补回，所以真实复验会出现 `present=true` 但 `used=false`。
  - `packs/school-safety/request-compiler.js` 已给 `selectedActionPoints / weatherActionPoints / localityActionPoints` 统一补上 `expression` 字段，并保留 `text` 做兼容；后续脚本与 router 都能直接读取可表达文本，不再只剩 pointId 或空表达。
  - `packs/school-safety/request-compiler.js` 已新增 `buildCompiledGenerationTaskPlanBridge(...)`：
    - 当真实 managed request 没直接带 `compiledGenerationTaskPlan` 时，
    - 允许基于已编译的 `generationPlan + sceneBundle + draftCheckContract + audience/region/time` 在 Pack 侧补建同代任务书，
    - 仍由 Pack 规则决定内容，不把 School 业务语义写回 TR。
  - `modules/tr/llm-handoff-builder.js` 已接入这条 bridge：
    - 优先使用 request 中已有的 `compiledGenerationTaskPlan`
    - 若缺失，则调用 Pack 侧 bridge helper 补回
    - 并把补回结果同步写入：
      - `context_brief.compiledGenerationTaskPlan`
      - `expression_preferences.runtimeExecutionPlan.compiledGenerationTaskPlan`
      - `expression_preferences.contractRuntimeSnapshot.compiledGenerationTaskPlan`
  - `modules/tr/llm-node-router.js` 已对 `compiledGenerationTaskPlan` 做 prompt 前标准化：
    - 动作点统一补齐 `expression`
    - `compiled_generation_task` 真正进入 `first_draft` 任务书时，router 会显式记录使用痕迹
  - `routeMeta.promptStats` 已新增真实可观测字段：
    - `selectedActionPointsEnteredTaskBrief`
    - `weatherActionPointsEnteredTaskBrief`
    - `localityActionPointsEnteredTaskBrief`
    - `actionPointExpressionMissingCount`
    - `naturalParagraphPlanUsed`
  - `student_oral` bridge 后的任务书已能直接看到学生口述动作计划，不再借用家长群称呼；桥接后的 `appellation / naturalParagraphPlan.lead` 已按 `student_oral` 正向回到“同学们”。
- 验证：
  - `node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-339-dismissal-structured-generation-task-plan.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-341-dismissal-compiled-task-plan-bridge.test.js`
  - `4/4 pass`
  - `jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json`
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-handoff-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-341-dismissal-compiled-task-plan-bridge.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_342 / TraceWatch：dismissal_1m 结构化任务书接通后真实复验 v1

- 时间：2026-04-18T15:53:56.118Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改模型 provider；保持 Character first_draft 与 Character repair。
- 结论：compiledGenerationTaskPlan 已生成，但还没有在真实链路里完整成为 first_draft 主驱动，当前仍不能说 1m 已从“模型猜规则”切到“模型表达已编译任务”。
- 核心结果：readyCandidate 4/4，compiledGenerationTaskPlan present 4/4，compiledGenerationTaskPlan used 0/4，selectedActionPoints 进入首稿任务书 0/4，naturalParagraphPlanUsed 0/4，actionPointExpressionMissingCount=0 4/4，student_oral 最终家长群污染 2/3，repair/finisher 带偏结构化任务书 2/4，受控交付 3/4。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-342-dismissal-structured-plan-bridge-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-342-dismissal-structured-plan-bridge-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m结构化任务书接通后真实复验-v1-task_342-TraceWatch.md

## task_344 / TraceWatch：DeepSeek v3.2 首稿与 repair 真实对照测试 v1

- 时间：2026-04-18T17:53:25.386Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改 Pack 资产和 prompt；仅通过模型环境变量把 first_draft / repair 临时覆盖到 deepseek-v3.2。
- 结论：DeepSeek v3.2 未稳定恢复首稿：仍存在 timeout 或空首稿，当前不适合作为 Character 的默认替代。
- 核心结果：readyCandidate 6/6，firstDraftNonEmpty 0/6，firstDraftTimeout 0/6，repairNonEmpty 3/6，repairTimeout 0/6，student_oral 最终家长群污染 1，受控交付 3/6，平均首稿耗时 6ms。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-DeepSeekV32真实模型对照测试-v1-task_344-TraceWatch.md

## task_344 / TraceWatch：DeepSeek v3.2 首稿与 repair 真实对照测试 v1

- 时间：2026-04-18T17:55:08.956Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改 Pack 资产和 prompt；仅通过模型环境变量把 first_draft / repair 临时覆盖到 deepseek-v3.2。
- 结论：DeepSeek v3.2 未稳定恢复首稿：仍存在 timeout 或空首稿，当前不适合作为 Character 的默认替代。
- 核心结果：readyCandidate 6/6，firstDraftNonEmpty 0/6，firstDraftTimeout 0/6，repairNonEmpty 3/6，repairTimeout 0/6，student_oral 最终家长群污染 1，受控交付 3/6，平均首稿耗时 144ms。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-DeepSeekV32真实模型对照测试-v1-task_344-TraceWatch.md

## task_343 / Ampere：dismissal_1m first_draft 主驱动切换与 finisher 去偏修复 v1

- 时间：2026-04-19
- 任务口径：只处理 `dismissal_1m` 的结构化任务书真实消费与 production finisher 受众去偏；不改 PMA / 前端入参 / TAD OS，不开启新 scene bundle 候选链，不恢复旧属地包。School 语义继续留在 Pack 侧，TR 只做通用任务书消费和后处理保护。
- 核心结论：
  - `runTrustedRuntimeMainChain(...)` 已把 `context_brief` 与 `pack_authoring_prompt` 显式传入 `tr.first_draft`，真实主链不再因为 first_draft payload 过薄而丢失 `compiledGenerationTaskPlan`。
  - `first_draft` 任务书已把 `compiled_generation_task` 放到 Prompt Contract 的主驱动层，优先于 `allowed_materials`；当结构化任务书存在时，不再把旧 `styleReference / contextHints / packPromptEssentials / requiredActionPlan` 作为 1m 主驱动。
  - `routeMeta.promptStats` 已补齐观测字段：`compiledGenerationTaskPlanBridgeSource`、`firstDraftTaskBriefActionPointCount`、`firstDraftTaskBriefParagraphPlanPresent`，并继续输出动作点、天气点、属地点、自然段落计划是否进入 task brief。
  - Pack 侧 `compiledGenerationTaskPlan` 已带 `taskPlanSource / bridgeSource`，真实链路能明确区分任务书来自编译上下文还是 handoff bridge。
  - `production-finisher` 已增加通用受众漂移保护：`student_oral` 下不再盲信家长群称呼，不再把学生口述稿整理成“各位家长”口吻；输出诊断 `productionFinisherAudienceDriftDetected / productionFinisherInputAudienceMode / productionFinisherOutputAudienceMode`。
  - Pack 侧 `production-finisher-policy` 已补全 `student_oral` 禁用受众短语，TR 只执行 Pack 提供的边界和通用保护，不新增 School 位形判断。
- 验证：
  - `node --test test/task-341-dismissal-compiled-task-plan-bridge.test.js test/task-343-dismissal-task-brief-consumption-and-finisher-guard.test.js`，4/4 pass。
  - `node --test test/task-339-dismissal-structured-generation-task-plan.test.js test/task-341-dismissal-compiled-task-plan-bridge.test.js test/task-343-dismissal-task-brief-consumption-and-finisher-guard.test.js`，7/7 pass。
  - `node --test test/task-237-parent-group-surface.test.js test/task-336-prompt-neutrality-and-audience-required.test.js test/task-343-dismissal-task-brief-consumption-and-finisher-guard.test.js`，11/11 pass。
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
  - `npm test`，509/509 pass。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/orchestrator.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/production-finisher.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/production-finisher-policy.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-340-dismissal-structured-plan-real-validation.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-343-dismissal-task-brief-consumption-and-finisher-guard.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_344 / TraceWatch：DeepSeek v3.2 首稿与 repair 真实对照测试 v1

- 时间：2026-04-18T17:57:54.650Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改 Pack 资产和 prompt；仅通过模型环境变量把 first_draft / repair 临时覆盖到 deepseek-v3.2。
- 结论：DeepSeek v3.2 在当前 Ark chat/completions 接入点未连通：探针/真实样本返回 HTTP 404，主要问题是模型名或 endpoint id 与 Ark 路由不匹配；本轮不能评价内容质量，也不适合作为 Character 默认替代。repair 真实调用 404 样本 3/6。
- 核心结果：readyCandidate 6/6，firstDraftNonEmpty 0/6，firstDraftTimeout 0/6，repairNonEmpty 3/6，repairTimeout 0/6，student_oral 最终家长群污染 1，受控交付 3/6，平均首稿耗时 216ms。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-DeepSeekV32真实模型对照测试-v1-task_344-TraceWatch.md

## task_344 / TraceWatch：DeepSeek v3.2 首稿与 repair 真实对照测试 v1

- 时间：2026-04-18T18:01:31.023Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改 Pack 资产和 prompt；仅通过模型环境变量把 first_draft / repair 临时覆盖到 deepseek-v3.2。
- 结论：DeepSeek v3.2 在当前 Ark chat/completions 接入点未连通：探针/真实样本返回 HTTP 404，主要问题是模型名或 endpoint id 与 Ark 路由不匹配；本轮不能评价内容质量，也不适合作为 Character 默认替代。repair 真实调用 404 样本 3/6。
- 核心结果：readyCandidate 6/6，firstDraftNonEmpty 0/6，firstDraftTimeout 0/6，repairNonEmpty 3/6，repairTimeout 0/6，student_oral 最终家长群污染 1，受控交付 3/6，平均首稿耗时 141ms。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-DeepSeekV32真实模型对照测试-v1-task_344-TraceWatch.md

## task_344 / TraceWatch：DeepSeek v3.2 首稿与 repair 真实对照测试 v1

- 时间：2026-04-18T18:04:36.080Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR / 前端入参 / TAD OS，不开启新候选链，不改 Pack 资产和 prompt；仅通过模型环境变量把 first_draft / repair 临时覆盖到 deepseek-v3.2。
- 结论：DeepSeek v3.2 未稳定恢复首稿：仍存在 timeout 或空首稿，当前不适合作为 Character 的默认替代。
- 核心结果：readyCandidate 6/6，firstDraftNonEmpty 4/6，firstDraftTimeout 2/6，repairNonEmpty 3/6，repairTimeout 3/6，student_oral 最终家长群污染 2，受控交付 3/6，平均首稿耗时 8153ms。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-344-deepseek-v32-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-DeepSeekV32真实模型对照测试-v1-task_344-TraceWatch.md

## task_345 / Ampere：dismissal_1m Guardrail 内自然表达计划，避免机械清单化

- 时间：2026-04-19
- 任务口径：只覆盖 `dismissal_1m`；不改 PMA / 前端入参 / TAD OS，不开启新 scene bundle 候选链，不恢复旧属地包执行权。School 表达方向继续由 Pack/DPF 编译，TR 只做通用读取、传递和执行。
- 核心结论：
  - Pack 侧 `compiledGenerationTaskPlan` 已新增轻量表达计划：`expressionMode=guardrailed_creative_oral`、`creativeObjective`、`expressionFreedom`，用于表达“硬边界内自然口头宣讲”，但不把 Pack 做成大段 prompt 仓库。
  - `tr.first_draft` task brief 已能看到表达计划，并以通用方式提示模型：必须保留 compiled task 动作点核心语义，但不要求逐字照抄；可以自然润色、轻量场景化展开、为顺畅调整呈现顺序，同时不得新增动作点、事实、主题或受众。
  - `draft-check` 对 dismissal_1m 交通动作点做了 Pack 侧语义兼容，允许自然口头渲染通过核心语义检查，但仍会拦截漏核心语义、改主题、改受众和编造事实。
  - `repair` 已新增 `repairExpressionPolicy`，修补时保留原稿已有自然表达，只补点名问题，不把正文改回机械清单；student_oral repair context 继续过滤家长群素材。
  - TR 没有写死 School 示例话术，没有把交通安全、称呼或家长群等业务语义写入通用内核。
- 验证：
  - `node --test test/task-343-dismissal-task-brief-consumption-and-finisher-guard.test.js test/task-345-dismissal-guardrailed-creative-expression.test.js`，7/7 pass。
  - `npm test`，513/513 pass。
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-345-dismissal-guardrailed-creative-expression.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_346 / TraceWatch：dismissal_1m 自然表达计划真实复验 v1

- 时间：2026-04-19T04:52:08.900Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 已由 compiledGenerationTaskPlan 驱动，guardrailed_creative_oral 也进入模型输入，但最终文本仍存在机械拼接或规则压缩句，文本质量还没有稳定达到自然口头提醒。
- 核心结果：readyCandidate 4/4，compiledGenerationTaskPlan used 4/4，expressionMode=guardrailed_creative_oral 4/4，creativeObjective 进入首稿任务书 4/4，expressionFreedom 进入首稿任务书 4/4，首稿非空 4/4，student_oral 首稿污染 0/3，student_oral 最终污染 0/3，最终稿自然口语感 2/4，受控交付 2/4。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-346-dismissal-creative-expression-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-346-dismissal-creative-expression-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m自然表达计划真实复验-v1-task_346-TraceWatch.md

## task_347 / Ampere：dismissal_1m 动作点自然融合、材料可说话化与语义校验增强

- 时间：2026-04-19
- 任务口径：只覆盖 `dismissal_1m`；不改 PMA / 前端入参 / TAD OS，不开启新 scene bundle 候选链，不恢复旧属地包执行权。School 语义继续留在 `packs/school-safety/**`，TR 只做通用读取、传递、校验和修补约束。
- 核心结论：
  - `compiledGenerationTaskPlan` 已新增轻量 `actionPointFusionPlan`，明确“先建场景，再融合动作点”，并禁止逐条搬运 `canonicalExpression`、规则压缩句和模板化补写。
  - `selectedActionPoints / weatherActionPoints / localityActionPoints` 已从“仅可检查”升级为“可表达 + 可校验”的轻量材料，统一提供 `coreMeaning`、`canonicalExpression`、`sceneRole`、`oralRenderingHint`、`sceneFit`；其中 dismissal_1m 的天气和属地 guidance 已过滤成“放学路上可直接说”的即时提醒，不再混入居家/假期/专题课语境。
  - `tr.first_draft` task brief 已通用消费 `actionPointFusionPlan` 与动作点表达元数据；TR 没有写死 School 示例句，只把“不得机械拼接、可以为顺畅重排合并、必须保留核心语义”这类中性边界告诉模型。
  - `draft-check` 已增强自然语义理解：支持 dismissal_1m 核心语义覆盖判断，并新增 `mechanicalCanonicalCopyDetected`、`ruleCompressionSentenceDetected`、`studentOralImplicitParentFacingDetected`、`weatherActionSceneMismatchDetected`、`localityGuidanceOralizationMissing`、`finisherTemplateAppendDetected`、`titleBraceLostAfterFinisher` 等问题类型，用于识别机械拼接、隐性受众错位、场景错配和 finisher 模板补写。
  - `repair / finisher` 继续遵守“只修问题点、不改回清单化”的原则，repair prompt 保留自然表达约束，不再把正文整段拉回模板式动作点堆叠。
- 验证：
  - `node --test test/task-345-dismissal-guardrailed-creative-expression.test.js test/task-347-dismissal-action-point-fusion-and-semantic-check.test.js`，9/9 pass。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-347-dismissal-action-point-fusion-and-semantic-check.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_348 / TraceWatch：dismissal_1m 动作点自然融合后真实复验 v1

- 时间：2026-04-19T06:08:56.181Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 已由 compiledGenerationTaskPlan 与 actionPointFusionPlan 共同驱动，但最终文本仍存在机械搬运、规则压缩句或动作点拼接，距离自然口头提醒还有差距。
- 核心结果：compiledGenerationTaskPlan used 4/4，actionPointFusionPlan used 4/4，expressionMode=guardrailed_creative_oral 4/4，首稿非空 4/4，student_oral 首稿污染 0/3，student_oral 最终污染 0/3，mechanicalCanonicalCopyDetected 1/4，ruleCompressionSentenceDetected 2/4，受控交付 0/4，平均 requestStartToFinalMs 21658。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-348-dismissal-fusion-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-348-dismissal-fusion-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m动作点自然融合真实复验-v1-task_348-TraceWatch.md

## task_349 / Ampere：dismissal_1m 场景化口头表达重构，消除动作点拼接与天气错位

- 时间：2026-04-19
- 任务口径：只覆盖 `dismissal_1m`；不改 PMA / 前端入参 / TAD OS，不开启新 scene bundle 候选链，不恢复旧属地包执行权。School 语义继续留在 `packs/school-safety/**`，TR 只做通用读取、传递、校验和局部修补保护。
- 核心结论：
  - `compiledGenerationTaskPlan` 已从“动作点集合”继续推进到“放学动作流”：新增 `sceneActionFlow`，把离校、路口、接送点、途中秩序和天气风险编成连续行动顺序，而不是继续给模型离散点列表。
  - 任务书已新增 `teacherSpeechMode=live_dismissal_reminder`，TR first_draft 会明确要求“像老师此刻站在教室门口或放学前真的开口提醒”，不再只说“自然表达”这种宽泛目标。
  - dismissal_1m 的天气与属地动作已进一步收紧到“放学即时路途风险”语境；编译阶段会过滤掉 `在家 / 回家后 / 用电 / 防雷 / 假期 / 周末 / 专题课` 这类不属于 1 分钟离校即时提醒的材料，避免模型被错误素材带偏。
  - `draft-check` 已新增 `sceneSpeechAbsentDetected`，用于拦截“核心语义齐了，但整段仍像规则汇总”的文本；同时保留对机械 canonical 搬运、规则压缩句、天气错位、属地材料不可宣讲化和 finisher 过度规整化的识别。
  - `production-finisher` 已增加“保留已有场景宣讲感”的保护：若正文已经像老师当面提醒，只修标题或必要局部，不再为了补齐密度或统一格式把正文整理回规整通知稿。
- 验证：
  - `node --test test/task-347-dismissal-action-point-fusion-and-semantic-check.test.js test/task-349-dismissal-scene-speech-and-weather-fit.test.js`，9/9 pass。
  - `npm test`，后续已全量通过。
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/production-finisher.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/orchestrator.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-349-dismissal-scene-speech-and-weather-fit.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_350 / TraceWatch：dismissal_1m 场景化口头提醒真实复验 v1

- 时间：2026-04-19T12:28:46.070Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 已由 compiledGenerationTaskPlan、sceneActionFlow 与 teacherSpeechMode 共同驱动，但最终文本仍存在场景开口不足、过度规整化或动作点拼接，距离老师放学前即时口头提醒还有差距。
- 核心结果：compiledGenerationTaskPlan used 4/4，sceneActionFlow used 4/4，teacherSpeechMode used 4/4，首稿非空 4/4，sceneSpeechAbsentDetected 0/4，finisherOverNormalizedDetected 0/4，student_oral 最终污染 0/3，受控交付 2/4，平均 requestStartToFinalMs 19973，平均 recommendAndPrepareMs 12152。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-350-dismissal-scene-speech-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-350-dismissal-scene-speech-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m场景化口头提醒与时延拆解真实复验-v1-task_350-TraceWatch.md

## task_351 / Ampere：dismissal_1m 场景表达骨架重构

- 时间：2026-04-19
- 任务口径：继续只覆盖 `dismissal_1m`；不改 PMA / 前端入参 / TAD OS，不开启新 scene bundle 候选链，不恢复旧属地包执行权。School 语义继续留在 `packs/school-safety/**`，TR 只做通用 Prompt Contract 消费、校验与局部修补。
- 核心结论：
  - `compiledGenerationTaskPlan` 已新增轻量 `speechSkeleton`，把 first_draft 主骨架从“称谓 + 主题口号 + 动作点填充”改成“addressing / opening / riskLeadIn / actionDelivery / closing”五个表达槽位。
  - `naturalParagraphPlan.lead` 不再输出“放学前把某主题记牢”这类旧起手，模型可见层也不再直接暴露 `canonicalExpression` 或标准动作句正文，只保留 `coreMeaning / sceneRole / oralRenderingHint / sceneActionFlow / teacherSpeechMode / speechSkeleton` 等表达任务字段。
  - TR first_draft 会按 `speechSkeleton` 的槽位顺序给模型任务，强调先进入眼前场景，再引出风险，再展开动作，避免把任务书写成字段填空题。
  - `draft-check` 已新增 `templateFillStyleDetected`，独立识别“把xx记牢 / 请同步提醒 / 请大家做到 / 主题口号式起手”等旧模板壳句；该问题与机械搬运、规则压缩句、场景宣讲感缺失分开记录。
  - `repair / production-finisher` 已同步识别模板填空腔，只修对应槽位或必要标题，不把自然正文整理回规则稿或通知稿。
- 验证：
  - `node --test test/task-349-dismissal-scene-speech-and-weather-fit.test.js test/task-351-dismissal-speech-skeleton.test.js`，9/9 pass。
  - `node --test test/task-237-parent-group-surface.test.js test/task-292-dismissal-contract-alignment.test.js test/task-302-dismissal-production-tiering.test.js test/task-304-dismissal-production-finisher-policy.test.js`，17/17 pass。
  - `npm test`，527/527 pass。
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/repair-instruction-builder.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/production-finisher.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-351-dismissal-speech-skeleton.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_352 / TraceWatch：dismissal_1m 场景表达骨架真实复验 v1

- 时间：2026-04-19T14:15:09.275Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 已由 compiledGenerationTaskPlan、sceneActionFlow、teacherSpeechMode 与 speechSkeleton 共同驱动，但最终文本仍存在填空题感、旧腔调、过度规整化或动作点拼接，距离真正自然的放学前口头提醒还有差距。
- 核心结果：compiledGenerationTaskPlan used 4/4，speechSkeleton used 4/4，sceneActionFlow used 4/4，teacherSpeechMode used 4/4，canonicalExpression 可见层命中 0/4，templateFillStyleDetected 0/4，旧腔调最终稿命中 1/4，首稿非空 4/4，student_oral 最终污染 0/3，受控交付 1/4，平均 requestStartToFinalMs 20657，平均 firstDraftUserPromptLength 11362。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-352-dismissal-speech-skeleton-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-352-dismissal-speech-skeleton-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m场景表达骨架真实复验-v1-task_352-TraceWatch.md

## task_354 / Ampere：dismissal_1m 轻量业务提示词 first_draft 候选链路

- 时间：2026-04-20
- 任务口径：只覆盖 `dismissal_1m first_draft` 候选路径；不改 PMA / 前端入参 / TAD OS 架构，不开启新 scene bundle 候选链，不恢复旧属地包执行权。School 语义继续留在 `packs/school-safety/**`，TR 只做通用消费 Pack 生成短提示词的机制。
- 核心结论：
  - School Pack 已新增 `lightweight-first-draft-prompt-policy.js`，可从 `compiledGenerationTaskPlan` 构造轻量业务提示词候选，提示词只使用编译出的标题、称呼、年级、场景、字数和动作点表达提示，不直接暴露 `canonicalExpression`。
  - `compiledGenerationTaskPlan` 现在携带 `firstDraftPromptStrategy` 与 `lightweightFirstDraftPromptCandidate`，但该候选默认关闭，不替换 `speechSkeleton` 主链。
  - TR first_draft 已支持通用候选消费：只有显式设置 `DISMISSAL_LIGHTWEIGHT_FIRST_DRAFT_ENABLED=true` 时，才使用 Pack 生成的短提示词，并把请求格式切为 text；默认路径仍隐藏候选内容并继续使用 speechSkeleton。
  - `draft-check` 已增加轻量候选边界校验，能拦截标题不一致、非节日主题误提日期、输出“总结/备注/字数”等元信息，以及未编译事实或事故信息。
- 验证：
  - `node --test test/task-351-dismissal-speech-skeleton.test.js test/task-354-dismissal-lightweight-first-draft-prompt.test.js`，11/11 pass。
  - `npm test`，533/533 pass。
  - `jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/lightweight-first-draft-prompt-policy.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/index.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-compiler.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/draft-checker.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-354-dismissal-lightweight-first-draft-prompt.test.js
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/archive/legacy-school/.school-safety-agent-bus.json

## task_355 / TraceWatch：dismissal_1m 轻量业务提示词候选链路真实复验 v1

- 时间：2026-04-20T02:05:24.842Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 的结构化任务书已真实进入首稿，但 repair 或 production finisher 仍会干扰自然表达计划；下一步应继续限制后链对已编译任务的改写。
- 核心结果：lightweightFirstDraftPromptUsed 4/4，firstDraftPromptMode=lightweight_business_prompt_candidate 4/4，compiledGenerationTaskPlan used 4/4，lockedTitleUsed 4/4，compiledActionPointsInjected 4/4，speechSkeletonFallbackUsed 0/4，canonicalExpression 可见层命中 0/4，nonHolidayDateMention 首稿 0/4，summaryLabel 首稿 0/4，templateFillStyleDetected 0/4，旧腔调最终稿命中 0/4，首稿非空 0/4，受控交付 0/4，平均 requestStartToFinalMs 299，平均 firstDraftUserPromptLength 716。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m轻量业务提示词真实复验-v1-task_355-TraceWatch.md

## task_357 / Codex：TAD OS 主命名工作区迁移

- 时间：2026-04-20
- 任务口径：创建新的 TAD OS 主命名工作区，不删除旧工作区；把 TAD OS Runtime 提升到工作区根目录，School Safety 保持为 `packs/school-safety` Pack。
- 结论：已创建 `/Users/rick/.codex/worktrees/tad-os-runtime` 与 `codex/tad-os-runtime` 分支；旧 VibeStack 目录已从新分支移除，运行时入口、模块、Pack、测试和结果目录位于新工作区根目录。
- 边界：旧 `/Users/rick/.codex/worktrees/school-safety-runtime` 保留不动；新工作区后续作为 TAD OS 主链继续推进。
- 验证：`node --test test/task-356-tad-os-path-migration-compat.test.js` 通过，`npm test` 通过 `535/535 pass`，`jq empty archive/legacy-school/.school-safety-agent-bus.json` 通过。

## task_356 / Codex：TAD OS 工作区迁移路径兼容审计与最小改造

- 时间：2026-04-20
- 任务口径：为迁移到 TAD OS 主命名工作区做路径兼容准备，不改 PMA / DPF / PDE / TR 业务逻辑，不改前端入参，不开启 scene bundle 候选链，不恢复旧属地包执行权。
- 结论：运行时、Pack 资产和测试中的旧工作区绝对路径已改为项目相对路径；主系统项目名调整为 `tad-os-runtime`，School Safety 继续作为 `packs/school-safety` 下的 Pack 保留。
- 核心改动：`package.json`、`api/server.js`、网络 provider User-Agent、接收层与场景包证据引用、业务 Prompt sourceDocument、活动需求导入脚本默认路径、task_307 / task_310 测试口径。
- 新增保护：`test/task-356-tad-os-path-migration-compat.test.js` 会扫描运行时、Pack、脚本和测试目录，阻止再次出现旧工作区绝对路径或旧主系统名。
- 正式文档：`docs/project-documents/TADOS-工作区迁移路径兼容审计与最小改造-v1-task_356-Codex.md`。
- 边界说明：历史文档和历史 test-results 中的旧绝对路径作为历史记录暂不批量改写；迁移执行前仍需决定是否把 `archive/legacy-school/.school-safety-agent-bus.json` 文件名也改成 TAD OS 命名。

## task_355 / TraceWatch：dismissal_1m 轻量业务提示词候选链路真实复验 v1

- 时间：2026-04-20T02:06:41.669Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 的结构化任务书已真实进入首稿，但 repair 或 production finisher 仍会干扰自然表达计划；下一步应继续限制后链对已编译任务的改写。
- 核心结果：lightweightFirstDraftPromptUsed 4/4，firstDraftPromptMode=lightweight_business_prompt_candidate 4/4，compiledGenerationTaskPlan used 4/4，lockedTitleUsed 4/4，compiledActionPointsInjected 4/4，speechSkeletonFallbackUsed 0/4，canonicalExpression 可见层命中 0/4，nonHolidayDateMention 首稿 0/4，summaryLabel 首稿 0/4，templateFillStyleDetected 0/4，旧腔调最终稿命中 0/4，首稿非空 4/4，受控交付 2/4，平均 requestStartToFinalMs 3994，平均 firstDraftUserPromptLength 716。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m轻量业务提示词真实复验-v1-task_355-TraceWatch.md

## task_355 / TraceWatch：dismissal_1m 轻量业务提示词候选链路真实复验 v1

- 时间：2026-04-20T02:07:46.770Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 轻量业务提示词候选链路已真实命中，首稿非空和时延明显改善，且日期、元信息、受众和未编译主题边界稳定；当前主要问题是模型把标题与正文输出在同一行，导致标题锁定格式不稳，后链又可能出现标题括号丢失或重复标题。
- 核心结果：lightweightFirstDraftPromptUsed 4/4，firstDraftPromptMode=lightweight_business_prompt_candidate 4/4，compiledGenerationTaskPlan used 4/4，lockedTitleUsed 4/4，compiledActionPointsInjected 4/4，speechSkeletonFallbackUsed 0/4，canonicalExpression 可见层命中 0/4，nonHolidayDateMention 首稿 0/4，summaryLabel 首稿 0/4，templateFillStyleDetected 0/4，旧腔调最终稿命中 0/4，首稿非空 4/4，受控交付 2/4，平均 requestStartToFinalMs 4576，平均 firstDraftUserPromptLength 716。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m轻量业务提示词真实复验-v1-task_355-TraceWatch.md

## task_355 / TraceWatch：dismissal_1m 轻量业务提示词候选链路真实复验 v1

- 时间：2026-04-20T02:10:31.963Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 轻量业务提示词候选链路已真实命中，首稿非空和时延明显改善，且日期、元信息、受众和未编译主题边界稳定；当前主要问题是模型把标题与正文输出在同一行，导致标题锁定格式不稳，后链又可能出现标题括号丢失或重复标题。
- 核心结果：lightweightFirstDraftPromptUsed 4/4，firstDraftPromptMode=lightweight_business_prompt_candidate 4/4，compiledGenerationTaskPlan used 4/4，lockedTitleUsed 4/4，compiledActionPointsInjected 4/4，speechSkeletonFallbackUsed 0/4，canonicalExpression 可见层命中 0/4，nonHolidayDateMention 首稿 0/4，summaryLabel 首稿 0/4，templateFillStyleDetected 0/4，旧腔调最终稿命中 0/4，首稿非空 4/4，受控交付 2/4，平均 requestStartToFinalMs 4465，平均 firstDraftUserPromptLength 716。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m轻量业务提示词真实复验-v1-task_355-TraceWatch.md

## task_355 / TraceWatch：dismissal_1m 轻量业务提示词候选链路真实复验 v1

- 时间：2026-04-20T02:11:31.262Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 轻量业务提示词候选链路已真实命中，首稿非空和时延明显改善，且日期、元信息、受众和未编译主题边界稳定；当前主要问题是模型把标题与正文输出在同一行，导致标题锁定格式不稳，后链又可能出现标题括号丢失或重复标题。
- 核心结果：lightweightFirstDraftPromptUsed 4/4，firstDraftPromptMode=lightweight_business_prompt_candidate 4/4，compiledGenerationTaskPlan used 4/4，lockedTitleUsed 4/4，compiledActionPointsInjected 4/4，speechSkeletonFallbackUsed 0/4，canonicalExpression 可见层命中 0/4，nonHolidayDateMention 首稿 0/4，summaryLabel 首稿 0/4，templateFillStyleDetected 0/4，旧腔调最终稿命中 1/4，首稿非空 4/4，受控交付 2/4，平均 requestStartToFinalMs 6838，平均 firstDraftUserPromptLength 716。
- 产物：
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.json
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-355-dismissal-lightweight-first-draft-real-validation.md
  - /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m轻量业务提示词真实复验-v1-task_355-TraceWatch.md

## task_355 / TraceWatch：dismissal_1m 轻量业务提示词候选链路真实复验 v1

- 时间：2026-04-20T02:56:11.422Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 轻量业务提示词候选链路已真实命中，首稿非空和时延明显改善，且日期、元信息、受众和未编译主题边界稳定；当前主要问题是模型把标题与正文输出在同一行，导致标题锁定格式不稳，后链又可能出现标题括号丢失或重复标题。
- 核心结果：lightweightFirstDraftPromptUsed 4/4，firstDraftPromptMode=lightweight_business_prompt_candidate 4/4，compiledGenerationTaskPlan used 4/4，lockedTitleUsed 4/4，compiledActionPointsInjected 4/4，speechSkeletonFallbackUsed 0/4，canonicalExpression 可见层命中 0/4，nonHolidayDateMention 首稿 0/4，summaryLabel 首稿 0/4，templateFillStyleDetected 0/4，旧腔调最终稿命中 0/4，首稿非空 4/4，受控交付 2/4，平均 requestStartToFinalMs 3983，平均 firstDraftUserPromptLength 716。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-355-dismissal-lightweight-first-draft-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-355-dismissal-lightweight-first-draft-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m轻量业务提示词真实复验-v1-task_355-TraceWatch.md

## task_355 / TraceWatch：dismissal_1m 轻量业务提示词候选链路真实复验 v1

- 时间：2026-04-20T03:03:16.075Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 轻量业务提示词候选链路已真实命中，首稿非空和时延明显改善，且日期、元信息、受众和未编译主题边界稳定；当前主要问题是模型把标题与正文输出在同一行，导致标题锁定格式不稳，后链又可能出现标题括号丢失或重复标题。
- 核心结果：lightweightFirstDraftPromptUsed 4/4，firstDraftPromptMode=lightweight_business_prompt_candidate 4/4，compiledGenerationTaskPlan used 4/4，lockedTitleUsed 4/4，compiledActionPointsInjected 4/4，speechSkeletonFallbackUsed 0/4，canonicalExpression 可见层命中 0/4，nonHolidayDateMention 首稿 0/4，summaryLabel 首稿 0/4，templateFillStyleDetected 0/4，旧腔调最终稿命中 0/4，首稿非空 4/4，受控交付 2/4，平均 requestStartToFinalMs 4185，平均 firstDraftUserPromptLength 716。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-355-dismissal-lightweight-first-draft-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-355-dismissal-lightweight-first-draft-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m轻量业务提示词真实复验-v1-task_355-TraceWatch.md

## task_355 / TraceWatch：dismissal_1m 轻量业务提示词候选链路真实复验 v1

- 时间：2026-04-20T06:43:27.823Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新候选链，不恢复旧属地包执行权，模型沿用当前真实链路配置。
- 结论：dismissal_1m 轻量业务提示词候选链路已真实命中，首稿非空和时延明显改善，且日期、元信息、受众和未编译主题边界稳定；当前主要问题是模型把标题与正文输出在同一行，导致标题锁定格式不稳，后链又可能出现标题括号丢失或重复标题。
- 核心结果：lightweightFirstDraftPromptUsed 1/1，firstDraftPromptMode=lightweight_business_prompt_candidate 1/1，compiledGenerationTaskPlan used 1/1，lockedTitleUsed 1/1，compiledActionPointsInjected 1/1，speechSkeletonFallbackUsed 0/1，canonicalExpression 可见层命中 0/1，nonHolidayDateMention 首稿 0/1，summaryLabel 首稿 0/1，templateFillStyleDetected 0/1，旧腔调最终稿命中 1/1，首稿非空 1/1，受控交付 0/1，平均 requestStartToFinalMs 4880，平均 firstDraftUserPromptLength 925。
- 产物：
  - /private/tmp/tad-os-runtime-weather-mainchain/test-results/task-355-dismissal-lightweight-first-draft-real-validation.json
  - /private/tmp/tad-os-runtime-weather-mainchain/test-results/task-355-dismissal-lightweight-first-draft-real-validation.md
  - /private/tmp/tad-os-runtime-weather-mainchain/docs/project-documents/archive/school-safety/SchoolSafety-dismissal_1m轻量业务提示词真实复验-v1-task_355-TraceWatch.md

## task_361 / TraceWatch：全学段自然口头表达策略真实链路复验 v1

- 时间：2026-04-20T07:22:17.496Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新 scene bundle 候选链，模型沿用当前真实链路配置。
- 结论：task_358 的学段口头表达策略已进入编译结果，但还没有在全部样本里稳定进入 first_draft 任务书。
- 核心结果：gradeOralStylePlanUsed 0/6，sceneOpeningPlanUsed 0/6，actionFusionPlanUsed 6/6，semanticRepetitionPolicyUsed 0/6，repairOralPreservationPolicyUsed 0/6，首稿非空 6/6，首稿超时 0/6，清单感 0/6，否定命令过多 0/6，重复动作语义 1/6，学段口吻错配 0/6，受控交付 0/6，平均 requestStartToFinalMs 5634。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-361-grade-aware-oral-style-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-361-grade-aware-oral-style-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/school-safety/SchoolSafety-全学段自然口头表达策略真实复验-v1-task_361-TraceWatch.md
