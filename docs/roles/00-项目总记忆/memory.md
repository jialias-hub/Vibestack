# TAD OS 项目记忆

更新时间：2026-04-25

## 一、项目主旨

- TAD OS 是可信内容生成主链，不是学校安全专项项目。
- School Safety 是当前最完整的验证 Pack，不是系统主语。
- 主链目标是让 AI 生成内容更专业、更准确、更可信。

## 二、当前硬边界

- `modules/*` 只放主链能力，不放 School 主题语义。
- `packs/*` 承载业务规则、业务语义、业务提示资产。
- 主链不得直接依赖 `packs/school-safety/*` 的实现路径。
- Pack 也不得把接近最终答案的固定句型直接塞进模型主提示。

## 三、当前治理重点

- 当前治理方式从“坏例追踪”切换到“架构守门”。
- 先定义主链不可违反原则，再定义 Pack 合同。
- 先做层级归因，再允许进入实现。
- 先清主链默认回退与倾向性语义，再看业务坏句。
- `School Safety` 继续作为试点 Pack，但不再作为系统主语。

## 四、任务总线规则

- 当前启用新总线：`/Users/rick/.codex/worktrees/tad-os-runtime/.tad-os-agent-bus.json`
- 新任务编号从 `1` 开始。
- 旧 `archive/legacy-school/.school-safety-agent-bus.json` 仅作历史归档参考，不再继续记新任务。
- 每次只给一个 agent 发一个任务，避免上下文混线。
- 后续所有任务在开工前必须先回答 4 个问题：
  - 这是主链机制问题，还是 Pack 内容问题？
  - 属于 `DKB / PDE / DPF / PMA / TR / Pack` 哪一层？
  - 是否违反 `pack-neutral`？
  - 这个改动能否阻止其他业务复现同类问题？

## 五、历史归档

- 旧记忆已归档到：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/roles/00-项目总记忆/history/memory-school-legacy-2026-04-20.md`

## 六、治理基线 v1

- `TAD OS` 主链是机制平台，不是任何试点业务的默认表达器。
- 主链永远不能有：默认业务主题、默认业务样例、默认补句、默认交通/假前/天气骨架、按业务点位直接给句子。
- Pack 必须提供：主题合同、受众合同、事实合同、repair 合同、失败合同、模型槽声明；主链只能读这些合同和编译产物。
- 材料不足时，允许显式失败或受限返回，不允许回退到“最接近默认骨架”。
- 正式模型方案必须写入正式 LLM 槽，不能长期依赖测试脚本覆盖。
- 基线文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-主链宪法-v1-Adrian.md`
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Pack-Contract-v1-Adrian.md`

## 七、核心架构设计基线

- 已新增总负责人基线图谱：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-核心架构图谱与数据流基线-v1-Pidan.md`
- 已新增总负责人总设计文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-总设计基线与阶段路线-v1-Pidan.md`
- 这两份文档用于固定：
  - 完整模块图
  - 建包期 / 请求期 / 反馈闭环数据流
  - DKB Workbench 结构图与技术分层图
  - 主链职责、Pack 职责、模型槽边界
  - 阶段路线与反跑偏原则
- 后续任何架构讨论、任务裁决、实现准入，均应先对照这两份文档，再进入细化设计或编码。

## task_003 / Verdo：PMA 请求期 Pack-neutral 接口边界裁决 v1

- 时间：2026-04-20
- 任务口径：只做短裁决与接口边界定义，不改实现代码，不处理 `draft-checker / repair` 话术，不扩写 School Pack prompt，不做大重构。
- 结论：PMA 请求期主链必须通过 active pack 的 `requestAdapter / requestCompiler / packPolicyProfile` 工作，不能再默认绑定 `packs/school-safety/*` 实现路径，也不能在 PMA 内直接读 `packInput.school`。
- 核心裁决：
  - `contracts.js` 只保留通用 schema 与请求体校验，结构化输入是否可接受交给 active adapter 的 `canAdapt`。
  - `frontend-prompt-adapter.js` 改成 active adapter 分发器，不再再导出 School adapter 函数。
  - `recommendation-engine.js` 只编排 active adapter / active compiler / active pack profile，不再直接导入 School compiler。
  - `recommendation-kernel.js` 只消费中性 `packRuntime.compiledRequestContext` 与 profile，不再读 `packInput.school`。
  - `managed-request-builder.js` 只组装通用 managed request，School 年级、校区、位形、场景包进入 `packRuntime` 后再被透传。
- 兼容策略：旧 `school_safety_recommendation_input_v0` 可临时接受，但必须由 School adapter 转成 `tad_os_recommendation_input_v1` 与 `packInput.active / packInput.byPackId["school-safety"]`；PMA 文件不得再读旧 School 路径。
- 正式文档：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-PMA请求期PackNeutral接口边界裁决-v1-task_003-Verdo.md`
- 校验：`jq empty /Users/rick/.codex/worktrees/tad-os-runtime/.tad-os-agent-bus.json` 通过。

## task_361 / TraceWatch：全学段自然口头表达策略真实链路复验 v1

- 时间：2026-04-20T08:53:55.180Z
- 任务口径：只做真实复验与报告，不改 PMA / DPF / TR 主逻辑 / 前端入参 / TAD OS，不开启新 scene bundle 候选链，模型沿用当前真实链路配置。
- 结论：task_358 的学段口头表达策略已进入编译结果，但还没有在全部样本里稳定进入 first_draft 任务书。
- 核心结果：gradeOralStylePlanUsed 0/6，sceneOpeningPlanUsed 0/6，actionFusionPlanUsed 6/6，semanticRepetitionPolicyUsed 0/6，repairOralPreservationPolicyUsed 0/6，首稿非空 0/6，首稿超时 0/6，清单感 0/6，否定命令过多 0/6，重复动作语义 0/6，学段口吻错配 0/6，受控交付 0/6，平均 requestStartToFinalMs 29。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-361-grade-aware-oral-style-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-361-grade-aware-oral-style-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/school-safety/SchoolSafety-全学段自然口头表达策略真实复验-v1-task_361-TraceWatch.md

## task_009 / Verdo：Repair 跨主题补交通动作边界裁决 v1

- 时间：2026-04-20
- 任务口径：只定位 `dismissal_1m` 下 `home_safety / food_safety` repair 为什么跨主题补交通动作，不改实现代码，不讨论文案自然度，不用黑名单兜底，不关闭 repair。
- 结论：主责任层不在 `draft-checker`，而在 `packs/school-safety/request-compiler.js`。当前 `draftCheckContract` 与 `sceneBundle.draftCheckTargets` 只按 `packKind=dismissal_1m` 选，未按 `lockedTheme` 收敛，导致 `home_safety / food_safety` 请求在 repair 阶段误带入 `traffic_safety` 合同与交通模板快照，最终把路口、校门口、接送动作误当成可补内容。
- 关键判断：
  - 当前“还缺动作点”的判定者仍是 `modules/tr/draft-checker.js`，来源优先是 `handoff.locked_core.requiredPoints`，再叠加 `draftCheckContract.exactRequired / semanticRequired`。
  - 本轮样例里 `missing_required_point` 判缺仍是当前主题点，例如 `home_safety.*`、`food_safety.*`，不是 `traffic_safety.*`。
  - 交通句真正进入 repair，是因为 repair allowed materials 含 `pack_authoring_prompt.filtered_for_execution`，而该快照在 dismissal_1m 下错误继承了 `traffic_safety` 的 scenario 与正例。
  - `repair-instruction-builder.js` 当前不是首要根因，但需要补第二道硬边界：repair 只能补当前 theme domain 与本次 `requiredPointsToRestore`，不得跨主题追加默认交通动作。
- 执行口径：
  - `draftCheckContract / draftCheckTargets / repair allowed action domain` 必须按 `packKind + lockedTheme` 编译。
  - `parent_group` 不等于接送提醒，只有当前锁定主题或当前 shared coordination points 明确要求时，才允许补入接送动作。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Repair跨主题补交通动作边界裁决-v1-task_009-Verdo.md`
- 校验：
  - `jq empty /Users/rick/.codex/worktrees/tad-os-runtime/.tad-os-agent-bus.json` 通过。

## task_010 / Ampere：TR repair 跨主题补交通动作实现修复

- 时间：2026-04-20
- 任务口径：只压住 `dismissal_1m` 下 `home_safety / food_safety` repair 跨主题补交通动作，不改 `draft-checker / template-resolver / short-channel-policy / session-builder`，不处理文案自然度，不关闭 repair。
- 改动文件：`packs/school-safety/request-compiler.js`、`modules/tr/repair-instruction-builder.js`。
- 实现结果：`draftCheckContract`、`productionFinisherPolicy`、`productionReadinessPolicy`、`sceneBundle.draftCheckTargets` 已按 `packKind + lockedTheme` 收敛；repair 指令新增 `allowedActionDomains`、`allowedPointIds`、`forbiddenCrossThemeActionAppend` 与 `filteredTemplateSnapshot` 主题归属摘要。
- 边界结果：`parent_group` 不再因为受众模式自动获得接送动作权限；只有 `traffic_safety` 或本次编译产物显式 shared coordination points 才允许补接送动作。
- 本地验证：`node --test test/task-362-explicit-theme-priority.test.js test/task-363-non-traffic-theme-boundary-and-title.test.js test/task-351-dismissal-speech-skeleton.test.js test/task-329-repair-boundary-and-required-points.test.js`，12/12 通过；4 组 home/food + student/parent repair 摘要均显示 allowedActionDomains 仅含当前主题且 requiredPointsToRestore 非空。
- 结论口径：repair 跨主题补交通动作已压住；不扩大为 `dismissal_1m` 整体可交付。

## task_018 / Verdo：Repair 默认兜底与 Shared 修补边界裁决 v1

- 时间：2026-04-21
- 任务口径：只定位 `dismissal_1m + lockedTheme != traffic_safety + audienceMode = student_oral` 下，repair 为什么仍会借 `shared.holiday_pre_leave_education / shared.school_family_coordination` 把交通口头骨架补回来；不改实现代码，不做黑名单删词，不给默认骨架留后门。
- 结论：当前主根因已经不再是主题串线，而是 `modules/tr/llm-node-router.js` 的 repair prompt 组装层仍允许 pack 级默认交通正例进入；与此同时，Pack 侧还没有把 `shared.holiday_pre_leave_education / shared.school_family_coordination` 编译成当前主题专属 repair contract，模型在 shared 点材料不足时回退到了最强旧骨架。
- 核心裁决：
  - repair 不允许使用默认主题兜底；任何 `shared` 点、结构点、受众点修补，都必须绑定当前 `lockedTheme / allowedPointIds / allowedActionDomains`。
  - 如果当前缺口没有足够的主题化修补材料，则保持 fail 或返回受限修补结果，不得回退到默认安全骨架。
  - `llm-node-router.js` 中 repair 侧 pack 级 `positiveExamples` 注入属于当前主根因，必须先清掉。
  - `repair-instruction-builder.js` 中按主题 / 点位硬编码“优先直接补成……”的 School 语义补句，属于主链越界，只能下沉到 Pack 编译合同或退出模型输入。
  - `shared.holiday_pre_leave_education` 与 `shared.school_family_coordination` 在 `dismissal_1m` 非交通主题下，必须由 Pack 编译出主题化 repair contract；在没有足够材料时只能显式失败或受限修补，不能让模型自由补。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Repair默认兜底与Shared修补边界裁决-v1-task_018-Verdo.md`


## task_024 / Tracewatch：TAD OS 主链与 School Pack 全链路静态审计

- 时间：2026-04-21
- 任务口径：只做静态审计，不改实现，不跑真实生成，范围限定为 `modules/tr`、`modules/pma`、`packs/school-safety`。
- 结论：当前主风险不是单句模板，而是“默认主题回退 + shared 修补点 + repair 可见材料继续补 + 交通 finisher 尾链”这条组合链。
- 核心发现：
  - `request-compiler.js` 在 `dismissal_1m` 下仍保留 `shared.holiday_pre_leave_education`、`shared.school_family_coordination` 的 shared repair policy，并存在 `traffic_safety` 默认回退。
  - `pack-1530-extension.js` 在 allowlist 过滤为空时会退回原始 `requiredPoints`，可能让 shared 点继续留在后链。
  - `template-resolver.js` 与 `template-provider.js` 会把 shared 点直接展开成“放假前讲安全”“回家后也请家长再提醒一次”等正文句。
  - `llm-node-router.js`、`llm-handoff-builder.js` 仍保留 `filtered_for_execution`、`positiveExamples`、受众 fallback 等 repair 可见材料入口。
  - `production-finisher-policy.js` 保留交通主题专用默认句，若 gating 失效会把交通/接送动作重新带回最终稿。
- 审计统计：总命中 1160 条，其中主链 487 条、Pack 673 条，repair 直接可见 636 条；建议加触发条件 590 条，下沉到 pack 合同 50 条。
- 产物：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-24-static-chain-audit.json`
  - `/Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-24-static-chain-audit.md`
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-全链路静态审计-v1-task_024-Tracewatch.md`
- 校验：`jq empty /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-24-static-chain-audit.json` 与 `jq empty /Users/rick/.codex/worktrees/tad-os-runtime/.tad-os-agent-bus.json` 已通过。

## task_025 / Verdo：静态命中点四级裁决 v1

- 时间：2026-04-21
- 任务口径：基于 `task_024` 静态清单做正式裁决，不做实现；必须把命中点分成 `P0 必删 / P1 加条件 / P2 下沉 Pack 合同 / 可保留` 四类。
- 结论：主链不得再携带任何默认主题、默认样例、默认补法、默认交通 / 假前骨架；时间敏感点、天气点、shared 点只有在 Pack 编译出的显式条件成立时才可进入；主题表达、受众表达、shared 修补合同一律下沉 Pack；材料不足时只允许 `restricted_partial_repair` 或显式失败。
- 核心裁决：
  - `request-compiler.js` 中 `return "traffic_safety"` 以及 `default -> traffic_safety -> first scenario` 的兜底链，属于 `P0 必删`。
  - `llm-node-router.js` 中 repair 可见的 `pack_authoring_prompt.filtered_for_execution` 当前整对象，属于 `P0 必删`；只有拆成中性结构字段后才可保留。
  - `repair-instruction-builder.js` 中按主题 / 点位直接返回现成补句，属于 `P0 必删`；这不是主链职责。
  - `template-provider.js` 中把 `shared.holiday_pre_leave_education / shared.school_family_coordination` 直接展开成正文句，属于 `P0 必删出默认正文展开链`。
  - `school-safety-pack-profile-v1.json` 中 `fallbackInstructions` 只能留在 Pack 设计层，不能再进入主链模型输入；属于 `P0 必删出自动链路`。
  - `shared.holiday_pre_leave_education` 只有在 Pack 已编译出假前时间信号、当前主题 repair contract、当前受众表达、且该点已进入 `allowedPointIds` 时，才允许进入必补点。
  - `shared.school_family_coordination` 必须主题化；不主题化不得进入 repair、模板正文或 generic 家校承接。
  - `positiveExamples`、`filtered_for_execution`、`audience fallback`、finisher 主题语义模板，只要仍进入模型输入或自动补文路径，就按 `P0 必删` 处理。
  - `restricted_partial_repair` 与 `theme_scoped_shared_repair_contract_missing` 可保留，属于中性失败显式暴露。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-静态命中点四级裁决-v1-task_025-Verdo.md`

## task_027 / Tracewatch：P0 删除后真实链路复验

- 时间：2026-04-21T03:31:31.203Z
- 任务口径：只做真实链路复验，不改实现；覆盖 6 组 dismissal_1m 的 home_safety / food_safety / traffic_safety 以及雨天城市样本，检查“放假前”、交通回流、泛天气句、repair 空稿/超时与 restricted_partial_repair / 显式失败。
- 雨天城市探针：杭州市 当前小雨，rainDetected=true。
- 结论：“放假前”在这 6 组里没有继续出现。 跨主题交通/接送句在这轮真实链路里已压住。 非交通主题没有再冒出泛天气句。 repair 没有再出现空稿或超时。 restricted_partial_repair 0 组，显式失败 2 组。
- 统计：放假前残留 0/8，跨主题交通/接送残留 0/8，泛天气句残留 0/8，repair 空稿 0/8，repair 超时 0/8，restricted_partial_repair 0/8，显式失败 2/8。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/scripts/run-task-027-p0-deletion-real-validation.js
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-027-p0-deletion-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-027-p0-deletion-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/tados-validations/TADOS-P0删除后真实链路复验-v1-task_027-Tracewatch.md

## task_027 / Tracewatch：P0 删除后真实链路复验

- 时间：2026-04-21T03:40:05.265Z
- 任务口径：只做真实链路复验，不改实现；覆盖 6 组 dismissal_1m 的 home_safety / food_safety / traffic_safety 以及雨天城市样本，检查“放假前”、交通回流、泛天气句、repair 空稿/超时与 restricted_partial_repair / 显式失败。
- 雨天城市探针：杭州市 当前小雨，rainDetected=true。
- 结论：“放假前”在这 6 组里没有继续出现。 跨主题交通/接送句在这轮真实链路里已压住。 非交通主题仍有 3 组出现泛天气句。 repair 仍有空稿 3 组、超时 3 组。 restricted_partial_repair 0 组，显式失败 2 组。
- 统计：放假前残留 0/8，跨主题交通/接送残留 0/8，泛天气句残留 3/8，repair 空稿 3/8，repair 超时 3/8，restricted_partial_repair 0/8，显式失败 2/8。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/scripts/run-task-027-p0-deletion-real-validation.js
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-027-p0-deletion-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-027-p0-deletion-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/tados-validations/TADOS-P0删除后真实链路复验-v1-task_027-Tracewatch.md

## task_032 / Verdo：主链语义偏置残留正式裁决 v1

- 时间：2026-04-21
- 任务口径：基于 `TADOS-主链宪法-v1-Adrian.md` 与 `TADOS-Pack-Contract-v1-Adrian.md`，对 `TR / Pack` 中的主链语义偏置残留做正式裁决；不改实现、不补 prompt、不做黑名单删词。
- 结论：主链 `TR` 不得携带任何业务主题表达、业务点位补句、业务样例、业务 fallback 句。`Pack` 可以保留业务内容，但必须通过已编译合同进入主链；合同不足时只能显式失败或受限返回。
- 核心裁决：
  - `modules/tr/llm-handoff-builder.js:2008` 与 `modules/tr/llm-handoff-builder.js:2549` 的 `positiveExamples` 进入模型输入 / 风格参考，属于主链业务样例注入，必须删除；`positiveExamples` 不得进入 `first_draft`。
  - `modules/tr/llm-handoff-builder.js:2196` 的 `shared.school_family_coordination` 句式属于 School shared 语义注入，必须下沉到 Pack 的当前主题、当前受众 shared repair contract。
  - `modules/tr/llm-handoff-builder.js:2329`、`modules/tr/template-resolver.js:358`、`packs/school-safety/runtime/template-provider.js:244` 共同解释了 `food_safety.heat_spoilage_alert` 为什么默认落成“天热”：Pack 表达、TR fallback、Pack runtime 模板都含高温表达；正式口径是无天气事实或时令事实准入时不得默认写“天热”。
  - `modules/tr/template-resolver.js:513` 与 `modules/tr/template-resolver.js:522` 的 `shared.holiday_pre_leave_education / shared.school_family_coordination` 默认句属于主链默认假前 / 家校骨架，必须删除。
  - `packs/school-safety/runtime/template-provider.js:488` 与 `packs/school-safety/runtime/template-provider.js:497` 可以作为 Pack runtime 条件链存在，但默认 shared fallback 句必须静态不可达；只能读取 Pack 编译出的主题化 shared 合同表达。
  - `packs/school-safety/profiles/school-safety-pack-profile-v1.json:1446` 的 `fallbackInstructions` 可作为离线作者说明或迁移参考，但不得留在 `first_draft / repair / finisher` 生成链。
  - `dismissal_1m + home_safety` 下的 `shared.school_family_coordination` 缺的是 Pack 侧 `themeScopedSharedRepairContracts["shared.school_family_coordination"]` 完整合同层，不是 TR 可补句缺口。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-主链语义偏置残留正式裁决-v1-task_032-Verdo.md`

## task_033 / Tracewatch：正式模型槽真实链路复验

- 时间：2026-04-21T08:21:34.425Z
- 任务口径：只做真实链路复验，不改实现；覆盖 6 组 dismissal_1m 的 home_safety / food_safety / traffic_safety 以及雨天城市样本，检查“放假前”、交通回流、泛天气句、repair 空稿/超时与 restricted_partial_repair / 显式失败。
- 雨天城市探针：杭州市 当前小雨，rainDetected=true。
- 结论：“放假前”在这 6 组里没有继续出现。 跨主题交通/接送句在这轮真实链路里已压住。 非交通主题仍有 3 组出现泛天气句。 repair 仍有空稿 4 组、超时 4 组。 restricted_partial_repair 0 组，显式失败 2 组。 正式模型槽验证：first_draft 6/6 命中 Character；repair 6/6 命中或未触发 DeepSeek。
- 统计：放假前残留 0/6，跨主题交通/接送残留 0/6，泛天气句残留 3/6，repair 空稿 4/6，repair 超时 4/6，restricted_partial_repair 0/6，显式失败 2/6。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/scripts/run-task-033-formal-model-slot-real-validation.js
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-033-formal-model-slot-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-033-formal-model-slot-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/tados-validations/TADOS-正式模型槽真实链路复验-v1-task_033-Tracewatch.md

## task_033 / Tracewatch：正式模型槽真实链路复验

- 时间：2026-04-21T08:56:11.561Z
- 任务口径：只做真实链路复验，不改实现；覆盖 8 组 dismissal_1m 的 home_safety / food_safety / traffic_safety 以及雨天城市样本，检查“放假前”、交通回流、泛天气句、repair 空稿/超时与 restricted_partial_repair / 显式失败。
- 雨天城市探针：杭州市 当前小雨，rainDetected=true。
- 结论：“放假前”在这 8 组里没有继续出现。 跨主题交通/接送句在这轮真实链路里已压住。 非交通主题没有再冒出泛天气句。 repair 仍有空稿 1 组、超时 1 组。 restricted_partial_repair 0 组，显式失败 2 组。 正式模型槽验证：first_draft 6/6 命中 Character；repair 6/6 命中或未触发 DeepSeek。
- 统计：放假前残留 0/6，跨主题交通/接送残留 0/6，泛天气句残留 0/6，repair 空稿 1/6，repair 超时 1/6，restricted_partial_repair 0/6，显式失败 2/6。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/scripts/run-task-033-formal-model-slot-real-validation.js
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-033-formal-model-slot-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-033-formal-model-slot-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/tados-validations/TADOS-正式模型槽真实链路复验-v1-task_033-Tracewatch.md

## task_038 / Verdo：Repair 预算与输入体量治理裁决 v1

- 时间：2026-04-21
- 任务口径：只裁决 `repair` 的预算与输入体量治理，不碰业务句子；重点对象是 `mechanicalCanonicalCopyDetected`、`parent_group`、大 prompt repair。
- 结论：`repair` 不能再只有“进重型 LLM repair / 不 repair”两档，必须分成 `heavy_repair / light_repair / restricted_partial_repair`。4.5 秒只适合作为短稿、单点、轻输入 repair 的上限，不能作为大 prompt repair、parent_group 全量 repair 或多 issue repair 的默认预算。
- 核心裁决：
  - `mechanicalCanonicalCopyDetected`、`ruleCompressionSentenceDetected`、`templateFillStyleDetected`、`stiffChecklistToneDetected`、`tooManyNegativeCommandsDetected`、`duplicatedActionSemanticsDetected`、`finisherOverNormalizedDetected` 等表达质感类 issue，不值得走重型 repair。
  - `channel_soft_overlimit`、`parent_group_tone_weak`、`grade_expression_weak`、`opening_missing`、`scenario_background_missing`、`action_points_underdeveloped`、`safety_closure_missing`、`title_format_invalid`、`titleBraceLostAfterFinisher` 等软限制类 issue，不应触发重型 repair。
  - 只有 `missing_required_point`、`fact_drift`、`immutable_segment_changed`、`audience_mode_mismatch`、`pack_structure_missing`、`holiday_required_module_missing`、`weather_role_mismatch`、`action_boundary_missing`、`home_school_reminder_missing`、`home_school_coordination_missing` 这类实质缺口，才有资格进入重型 repair，且必须满足 Pack 合同、主题边界、输入体量和预算条件。
  - 首稿可用且 repair 材料不足、只剩低价值表达问题、大 prompt 不服务硬性缺口、或 provider 超时失败后，应直接 `restricted_partial_repair`。
  - `parent_group` 必须有更轻的 prompt 合同，只允许携带 `submitted_draft`、目标 issue、小型受众边界、主题边界、patch policy 和被请求的 shared 合同片段；不得携带完整 `pack_authoring_prompt / render_payload / positiveExamples / fallbackInstructions`。
- 给 Ampere 的最小实施层：
  - `modules/tr/orchestrator.js`：在进入 `tr.repair` 前增加 repair gate，按 issue type、首稿可用性、payload 体量和 audienceMode 分流。
  - `modules/tr/llm-node-router.js`：支持 `light_repair` 小 prompt 模式，并记录输入体量审计。
  - `modules/tr/repair-instruction-builder.js`：为 repairInstruction 增加 `recommendedRepairMode / repairBudgetClass / heavyRepairAllowed / restrictedPartialAllowed / lightRepairAllowed`。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Repair预算与输入体量治理裁决-v1-task_038-Verdo.md`

## task_041 / Verdo：home_safety Shared 主题化 Repair 合同缺口裁决 v1

- 时间：2026-04-21
- 用户任务口径：`Task 40 / Verdo`；因总线已有 Kepler 的 `task_040`，本轮在总线登记为 `task_041`，不覆盖既有任务。
- 问题类型：Pack 内容合同问题；层级归属：Pack；当前不违反 `pack-neutral`，反而说明主链已停止乱兜底。
- 任务口径：只裁决 `dismissal_1m + home_safety` 下 `shared.school_family_coordination` 与 `shared.holiday_pre_leave_education` 到底缺哪层合同；不动 TR、黑名单、模型槽、预算阈值细化。
- 结论：
  - `shared.school_family_coordination` 缺的是 `themeScopedSharedRepairContracts` 完整合同，其中最薄弱的是 `audience scoped expression contract`；`allowedPointIds / allowedActionDomains` 是必要准入字段，但不是唯一缺口。
  - `shared.holiday_pre_leave_education` 只有在假前时间信号成立时才算合同缺口；无假前信号时它应是 `not_applicable`，不得进入必补点、`allowedPointIds` 或 repair。
  - `student_oral` 下 shared 合同必须保持学生为主，家庭承接只能作为轻承接，不得变成家长群任务。
  - `parent_group` 下 shared 合同必须面向家长群，但只能绑定当前 home_safety 动作点，不得扩成综合家长任务清单或交通 / 假前骨架。
  - 有可用首稿但 shared 合同缺失或不完整时，走 `restricted_partial_repair`；无可用首稿且该 shared 点是 Pack 明确必补点时，显式失败，failure class 为 `theme_scoped_shared_repair_contract_missing`。
- 最小实施建议：
  - 只改 `packs/school-safety/request-compiler.js`、`packs/school-safety/runtime/template-provider.js`、`packs/school-safety/profiles/school-safety-pack-profile-v1.json`。
  - 不改 `modules/tr`、黑名单、模型槽、repair 预算阈值。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-home_safety-Shared主题化Repair合同缺口裁决-v1-task_041-Verdo.md`

## task_044 / Verdo：生成链剩余语义入口与静态不可达标准裁决 v1

- 时间：2026-04-21
- 任务口径：只做“生成链剩余语义入口与静态不可达标准”裁决，不做实现；重点不是修某句文案，而是固定哪些资产允许存在但绝不能再进入生成链。
- 四问结论：
  - 这是 `TR / Pack` 的边界问题：`TR` 不得让 Pack 原始语义资产通过侧路进入生成链，`Pack` 必须把可执行生成材料编译成合同。
  - 层级归属：主责任层为 `TR`，合同供给层为 `Pack`。
  - 是否违反 `pack-neutral`：只要 `fallbackInstructions / shared.* old variants / positiveExamples / filtered_for_execution` 还能进入生成链，就违反。
  - 是否能防止复现：能；这是所有 Pack 的通用治理标准。
- 核心裁决：
  - `fallbackInstructions` 不应继续作为运行期 profile 可读字段存在；可迁到 Pack 离线作者说明，或短期保留为 runtime schema 明确排除的 `authoringOnly / migrationOnly` 字段。
  - `shared.holiday_pre_leave_education / shared.school_family_coordination` 旧 variants 可作为离线迁移参考或非生成识别别名存在，但不得作为模板正文、repair 材料、`summary`、`repairInstruction` 或 generic shared fallback 进入生成链。
  - `positiveExamples` 可以作为离线评估、作者参考、迁移比对和人工审计资产存在，但不得进入 `first_draft / repair / reference_only / handoff / template snapshot / style reference`。
  - `reference_only` 不是豁免区；模型可见即属于生成链，不得放业务样例、fallback、旧 variants 或默认骨架。
  - `templateProvider` 是生成链入口，只能读取编译合同；不得读取 raw variants、raw instruction、fallbackInstructions 作为 shared 正文来源。
  - `light_repair` 只能读小型合同、当前 issue 和目标片段；`restricted_partial_repair` 应是受限返回或显式失败，不得再触发模型补业务内容。
- 静态不可达标准 v1：
  - 无运行期 import / require / loader 读取该资产作为生成材料。
  - 不出现在 `locked_contract / task_objective / allowed_materials / repair_scope / output_contract / reference_only / filteredTemplateSnapshot / pack_authoring_prompt.filtered_for_execution`。
  - 不被 templateProvider、template-resolver、llm-handoff-builder、llm-node-router、repair-instruction-builder 作为 fallback、样例、正文、summary、repairInstruction 或 styleReference 读取。
  - trace、prompt stats、route meta 或 allowed material sources 不出现 `positiveExamples / fallbackInstructions / shared.*.variants / raw selectedTemplate.promptLines / generic shared fallback`。
  - 合同缺失时只能 `restricted_partial_repair` 或显式失败，不得回退默认主题骨架。
- 给 Ampere 的最小实施建议：
  - 先检查 `modules/tr/llm-node-router.js`、`modules/tr/llm-handoff-builder.js`、`modules/tr/template-resolver.js`，证明 prompt payload 和 reference_only 不含旧语义资产。
  - 再检查 `packs/school-safety/runtime/template-provider.js`、`packs/school-safety/profiles/school-safety-pack-profile-v1.json`，确保 Pack runtime 只读编译合同，旧 assets 对生成链静态不可达。
  - 先不要动模型槽、预算阈值、黑名单，也不要靠删交通词证明问题解决。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-生成链剩余语义入口与静态不可达标准裁决-v1-task_044-Verdo.md`

## 2026-04-22 / Pidan：当前阶段评估与下一阶段路线图 v2

- 时间：2026-04-22
- 总判断：`TAD OS` 已从 School 单业务修补工程转向可信内容生成主链，但仍处在平台化迁移中段；`DKB` 当前最健康，`PDE` 是最大空档，`TR` 是最大架构债。
- 关键诊断：
  - 当前项目之所以长期表现成“哪里有问题修哪里”，主因不是执行问题，而是 `PDE` 尚未真正承担“知识 -> 规则/主题/repair/failure 合同”的中间转换职责，导致 `TR` 仍在替建包期背锅。
  - `School` 当前业务方已有交付压力，后续不能只讲平台治理，必须同时保障现实交付。
- 路线裁定：
  - 后续采用“双线推进”：
    - 线路 A：平台主线，继续清主链默认业务主题、默认样例、默认补句、默认修补骨架，推进 `PDE -> DPF -> Pack Contract`。
    - 线路 B：School 交付保障线，在不污染主链的前提下，优先补齐 `packs/school-safety/*` 内的主题合同、表达合同、repair 合同、eval case 和运行时 profile。
  - School 紧急需求原则上优先在 Pack 内解决，不再默认通过 `modules/*` 回写主链。
- 后续 30 天优先级：
  1. 先把 School 当前交付从“主链补丁”切换成“Pack 交付”。
  2. 把 `PDE` 从定义位推进到最小可执行位。
  3. 对 `TR` 做一次围绕标题映射、业务动作句和 generic fallback 的结构减重。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-当前阶段评估与下一阶段路线图-v2-Pidan.md`

## 2026-04-22 / Pidan：产品主区与旧 School 文档归档清理

- 时间：2026-04-22
- 动作：
  - 已将 `docs/project-documents/` 根目录下的 `SchoolSafety-*` 文档整体迁入 `docs/project-documents/archive/school-safety/`
  - 已将 4 份 `TADOS` 真实复验文档迁入 `docs/project-documents/archive/tados-validations/`
  - 已将临时 `tmp-*.md` 文档迁入 `docs/project-documents/archive/tmp/`
  - 已将 `test-results/tmp-*` 迁入 `test-results/archive/tmp/`
  - 已将旧 `.school-safety-agent-bus.json` 迁入 `archive/legacy-school/`
- 目的：
  - 让产品主区只保留当前阶段现役基线文档
  - 防止 School 试点过程材料继续与 TAD OS 主设计混在一起
  - 防止临时检查材料继续污染主区认知
- 当前保留口径：
  - `docs/project-documents/` 根目录优先视为现役产品基线
  - `docs/project-documents/archive/` 仅作历史追溯，不再作为当前主区基线

## task_046 / Tracewatch：静态不可达真实链路复验

- 时间：2026-04-22T02:11:07.069Z
- 任务口径：验证 Task 45 的静态不可达是否在真实链路成立，重点抓 handoff 与 route.promptStats 机制证据，而不是只看最终文案。
- 结论：真实全链路有 5/6 组在 repair prompt 构建阶段触发 dynamic_checked_facts=null 崩溃；这属于机制级失败，repair.promptStats 无法完整采集。 正式模型槽命中 6/6。 handoff 中没有再暴露 fallbackInstructions / positiveExamples / raw promptLines / businessPromptAsset。 reference_only 没有带业务样例。 filtered_for_execution 没有再作为真实可见材料来源。 businessPromptAsset / promptLines 没有回流到 prompt 统计。 repair 模式分布：light=0，heavy=1，restricted=0。
- 统计：正式模型槽 6/6 命中；raw Pack 资产可见 0/6；reference_only 含业务样例 0/6；filtered_for_execution 可见 0/6；business 骨架回流 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/scripts/run-task-046-static-unreachability-real-validation.js
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-046-static-unreachability-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-046-static-unreachability-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/tados-validations/TADOS-静态不可达真实链路复验-v1-task_046-Tracewatch.md

## task_049 / Tracewatch：静态不可达与repair构建稳定真实复验

- 时间：2026-04-22T02:32:39.723Z
- 任务口径：按 Task 46 原口径重跑真实链路，验证 repair prompt 构建崩溃是否消失，并复查静态不可达与 heavy repair 超时。
- 结论：正式模型槽命中 6/6。 handoff 中没有再暴露 fallbackInstructions / positiveExamples / raw promptLines / businessPromptAsset。 reference_only 没有带业务样例。 filtered_for_execution 没有再作为真实可见材料来源。 businessPromptAsset / promptLines 没有回流到 prompt 统计。 repair 模式分布：light=0，heavy=0，restricted=5。
- 统计：正式模型槽 6/6 命中；raw Pack 资产可见 0/6；reference_only 含业务样例 0/6；filtered_for_execution 可见 0/6；business 骨架回流 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/scripts/run-task-049-static-unreachability-rerun-real-validation.js
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-049-static-unreachability-rerun-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-049-static-unreachability-rerun-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/tados-validations/TADOS-静态不可达与repair构建稳定真实复验-v1-task_049-Tracewatch.md

## task_049 / Tracewatch：静态不可达与repair构建稳定真实复验

- 时间：2026-04-22T02:37:21.525Z
- 任务口径：按 Task 46 原口径重跑真实链路，验证 repair prompt 构建崩溃是否消失，并复查静态不可达与 heavy repair 超时。
- 结论：正式模型槽命中 6/6。 handoff 中没有再暴露 fallbackInstructions / positiveExamples / raw promptLines / businessPromptAsset。 reference_only 没有带业务样例。 filtered_for_execution 没有再作为真实可见材料来源。 businessPromptAsset / promptLines 没有回流到 prompt 统计。 repair 模式分布：light=0，heavy=0，restricted=5。
- 统计：正式模型槽 6/6 命中；raw Pack 资产可见 0/6；reference_only 含业务样例 0/6；filtered_for_execution 可见 0/6；business 骨架回流 0/6。
- 产物：
  - /Users/rick/.codex/worktrees/tad-os-runtime/scripts/run-task-049-static-unreachability-rerun-real-validation.js
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-049-static-unreachability-rerun-real-validation.json
  - /Users/rick/.codex/worktrees/tad-os-runtime/test-results/task-049-static-unreachability-rerun-real-validation.md
  - /Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/archive/tados-validations/TADOS-静态不可达与repair构建稳定真实复验-v1-task_049-Tracewatch.md

## task_050 / Verdo：restricted_partial_repair 使用边界裁决 v1

- 时间：2026-04-22
- 任务口径：只裁决 `restricted_partial_repair` 的正确使用边界，不做实现、不改文案；重点回答它何时是合理保护，何时是在暴露 Pack 合同不足。
- 四问结论：
  - 这是主链机制问题与 Pack 合同边界问题的交叉治理题。
  - 层级归属是 `TR / Pack`：`TR` 负责停止低收益或高风险 repair，`Pack` 负责给需要修的场景提供主题化、受众化 repair 合同。
  - 当前不直接违反 `pack-neutral`；但如果 restricted 的原因是 Pack 合同不足，就必须回 Pack 补合同，不能让 TR 代修。
  - 这条规则能防止其他 Pack 日后反复遇到“首稿可用但 repair 是否该动”的同类问题。
- 核心裁决：
  - `restricted_partial_repair = 5/6` 不能被简单判成“都合理”或“都异常”；它说明主链保护已生效，但其中 `home_safety` 的 restricted 明确暴露了 Pack 合同不足。
  - `food_safety / traffic_safety` 当前的 restricted 主要对应 `action_point_limit_exceeded`、`tooManyNegativeCommandsDetected`、`duplicatedActionSemanticsDetected`、`finisherTemplateAppendDetected` 等低收益轻量问题，属于合理保护，不是阻断交付的合同缺口。
  - `home_safety / student_oral` 与 `home_safety / parent_group` 当前同时暴露两类 Pack 缺口：一是 `shared.school_family_coordination` 的 theme-scoped repair contract 仍缺；二是 `selectedActionPoints` 与 `draftCheckContract / requiredPointsToRestore / home_guard_boundary` 之间还没完全对齐。
  - 直接保留首稿适用于 `opening_missing`、`safety_closure_missing`、`dismissal_content_too_thin`、`parent_group_tone_weak` 这类不影响主题、受众、主要动作点和事实的软问题。
  - `light_repair` 应处理 `action_point_limit_exceeded`、`tooManyNegativeCommandsDetected`、`duplicatedActionSemanticsDetected`、`finisherTemplateAppendDetected`、`title_format_invalid`、`ruleCompressionSentenceDetected`、`templateFillStyleDetected` 等局部表达治理问题。
  - 只有 `missing_required_point`、`fact_drift`、`immutable_segment_changed`、`audience_mode_mismatch`、`pack_structure_missing`、`weather_role_mismatch`、`home_school_coordination_missing`、`home_guard_boundary_missing` 等真实内容缺口，且 Pack 已给足当前主题 / 当前受众 / 当前动作域 repair 合同时，才允许 `heavy_repair`。
  - School API 交付标准下，首稿可用但 repair 不动是可以接受的；但若 repair 不动的根因是 Pack 合同不足，则只能算“临时交付可用”，不能算 Pack 合同完成。
- 给 Ampere 的最小实施建议：
  - 下一单优先改 `packs/school-safety/request-compiler.js`、`packs/school-safety/runtime/template-provider.js`、`packs/school-safety/profiles/school-safety-pack-profile-v1.json`。
  - 先补 `home_safety` 的 `shared.school_family_coordination` theme-scoped repair contract，以及 `dismissal_1m + home_safety` 下 `selectedActionPoints` 与 `draftCheckContract / requiredPointsToRestore / home_guard_boundary` 的对齐合同。
  - 先不要动 `modules/tr`、黑名单、模型槽、repair 预算阈值。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-restricted_partial_repair使用边界裁决-v1-task_050-Verdo.md`

## task_051 / Verdo：Pack Contract 禁止兜底与显式覆盖规则 v1

- 时间：2026-04-22
- 任务口径：只做 `Pack Contract` 禁止兜底与显式覆盖规则裁决，不做实现、不改文案；重点固定“新合同如何覆盖旧合同，但不能 fallback”。
- 额外输入：结合业务文档 `/Users/rick/Desktop/校园安全教育内容生成规范文档.docx`，并纳入新增口径：`dismissal_1m` 也必须做天气核验，并在天气与当前主题相关且会改变即时动作要求时进入生成合同。
- 四问结论：
  - 这是 `Pack Contract` 治理问题，但会直接决定主链是否重新吃到旧 fallback。
  - 层级归属是 `Pack / DPF / PMA / TR`：`Pack` 定义合同，`DPF` 编译与激活，`PMA` 只读 active contract，`TR` 只读 compiled contract。
  - 只要主链还能使用 `legacy contract fallback / default contract fallback / first available contract / default theme or audience or fact or shared contract`，就违反 `pack-neutral`。
  - 这是一套通用于所有 Pack 的合同升级规则。
- 核心裁决：
  - 所有可运行合同必须声明：`contractVersion`、`contractSource`、`supersedes`、`isFallback=false`、`admissionState`。
  - 老合同不可用时，若已被新合同显式覆盖，失败码用 `contract_superseded`；若当前根本没有 active compiled contract，用 `contract_not_available`；若命中合同但缺强制字段，用 `contract_missing_required_field`。
  - 主链只能消费 `active contract / compiled contract`，不得消费 `legacy / default / first available / latest by filename / most similar` 合同。
  - `dismissal_1m / weekly_5m / holiday_30m` 三个 1530 Teacher Speech 合同必须由新合同显式覆盖旧合同，不允许 fallback。
  - 1530 Teacher Speech 三者全部只面向学生；`parent_group / parent_group_sync` 不进入 1530。
  - 学段称呼固定：幼儿园用“小朋友们”，小学 / 初中 / 高中用“同学们”。
  - 结构与长度固定：`1m = 3 个基础要点，<=200 字`；`5m = 5 个基础要点，450-550 字`；`30m = 7 个基础要点，900-1100 字`；标题必须 `{}` 且单独第一行；结尾必须有完整总结句。
  - 天气准入固定为事实准入合同：`1m` 也必须做天气核验；`5m` 必须明确结合当日天气；`30m` 按假期风险与主题合同进入；三者都必须满足“事实核验 + 主题相关 + 动作改变”才能入链。
  - `Fact Admission Contract` 正式要求：事实不能跨地区兜底，`default location` 只能用于审计，不能进入生成链。
  - `Locality Rule Chain Contract` 正式要求：规则只能沿 `市 -> 省 -> 国家` 继承链装载，不允许跨地区借规则。
- 给 Ampere 的最小实施建议：
  - 优先治理 `packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json`、`packs/school-safety/manual-rules/scene-bundle-core.v1.json`、`packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json`、`packs/school-safety/manual-rules/retired-locality-pack-manifest.v1.json`、`packs/school-safety/manual-rules/school-rule-pack-reception-layer.v1.json`。
  - 先不要动 `modules/tr`、黑名单、prompt 文案表面修补，也不要加任何“先找个 default contract 跑通”的兼容逻辑。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Pack-Contract禁止兜底与显式覆盖规则-v1-task_051-Verdo.md`

## task_052 / Ampere：1530 Teacher Speech Contract 与事实准入合同最小实现

- 时间：2026-04-22
- 任务口径：只在 School Pack 内实现第一版可运行合同，不把规则做成话术；1530 的受众、年段、字数、要点、天气、属地、失败策略均要求无默认回退。
- 实现结论：`dismissal_1m / weekly_5m / holiday_30m` 已新增 `pde.teacherSpeechContracts1530`，三者均显式 `isFallback=false`，只允许学生向受众；`parent_group / parent_group_sync / teacher / unknown` 不再进入正常生成链。
- 年段合同：已新增 `pde.gradeToneContracts1530`，覆盖 `kindergarten / primary_low / primary_high / junior_high / senior_high`；固定称呼仅保留为业务要求，小朋友们/同学们；语气只以边界字段表达，不提供可照抄正文句。
- 请求期保护：`request-compiler` 会在合同缺失、旧合同、字段缺失、受众不允许、年段不可判定时返回结构化诊断；未知年段不再默认到小学低段，未知受众不再默认学生向。
- 天气准入：`weather_now` 必须 verified_current、provider 允许、目标地区与解析地区一致、主题相关且改变即时动作，才能进入 `compiledGenerationTaskPlan`；defaultLocation 只允许审计，不允许进入生成。
- 属地接口：已新增 `localityRuleChainContract`，保留 `targetLocality` 与 `city / province / national` 链路字段；本轮只做接口，不重构完整规则库。
- 验证：`jq empty packs/school-safety/profiles/school-safety-pack-profile-v1.json` 通过；`node --test test/task-369-1530-teacher-speech-contract-and-fact-admission.test.js test/task-368-dismissal-audience-mode-constraint.test.js test/task-360-weather-trigger-policy-and-task-plan.test.js test/task-228-open-meteo-primary-switch.test.js test/task-218-weather-fact-source.test.js test/api-server.test.js test/task-248-structured-prepare-admission.test.js test/recommendation-core.test.js` 结果 54/54 通过。
- 风险：本轮不处理文案自然度；TR 历史文件仍可能有既有 School 语义残留，但本轮未新增 `modules/tr` 业务逻辑。

- 时间：2026-04-22
- 事项：已将旧 School 进度看板重构为 TAD OS 总控看板，主展示改为战略轨道、架构分层、阶段推进、结构风险和关键更新，不再使用区域复制与全国化流水叙事。
- 影响：后续所有 dashboard 修改必须先判断是否改变平台阶段与结构判断，School 试点只作为 Pack 交付保障线出现。
- 文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-总控看板基线-v1-Pidan.md`

## task_053 / Tracewatch：School API 交付保障真实复验

- 时间：2026-04-22T08:20:30.669Z
- 结论：无效 audience 请求期拒绝 3/3 成立；默认城市参与天气链 0/7，该问题仍未解决。
- 现象：student_oral 主链可生成，但天气 provider 对多城市仍回退杭州 default_location，导致天气事实即使被核验，也只能以审计态出现，不能视为目标城市真实天气。
- 影响：Task 52 的 audience 合同在真实链路成立，但天气准入合同尚未完全成立，‘默认城市不参与生成链’当前不能判通过。

## task_053 / Tracewatch：School API 交付保障真实复验

- 时间：2026-04-22T08:24:15.015Z
- 结论：无效 audience 请求期拒绝 3/3 成立；默认城市参与天气链 3/7，该问题仍未解决。
- 现象：student_oral 主链可生成，但天气 provider 对多城市仍回退杭州 default_location，导致天气事实即使被核验，也只能以审计态出现，不能视为目标城市真实天气。
- 影响：Task 52 的 audience 合同在真实链路成立，但天气准入合同尚未完全成立，‘默认城市不参与生成链’当前不能判通过。

- 时间：2026-04-22
- 事项：已新增用户端产品控制台设计基线，确认 TAD OS 后续必须补一层有账号体系的 Console / Studio / Runtime Playground，而不是只保留后端链路与技术看板。
- 产品结论：用户端核心不是内容编辑器，而是知识管理、Pack 管理、测试验证、证据追踪、版本发布与团队协作控制台。
- MVP 建议：先做登录、工作空间、DKB 导入、检索验证、Pack 列表与总览、运行时测试页；后续再补 PDE 工作台、合同页、发布页和权限中心。
- 文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-用户端产品控制台与工作台设计-v1-Pidan.md`

## task_054 / Ampere：School Pack 天气事实链禁止兜底与准入旁路修复

- 时间：2026-04-22
- 任务口径：只修 School Pack provider 与 request-compiler；不改 `modules/tr/*`，不做天气词黑名单，不关闭天气查询。
- 实现结论：`defaultLocation` 不再作为非绑定目标城市的天气查询坐标；未命中 `regionBindings` 时只允许目标地区 `geo lookup`，geo 失败返回 `location_unresolved`，不得用杭州默认天气。
- 编译门禁：`weatherActionPoints` 现在必须受 `weatherAdmissionContract.canEnterGeneration === true` 控制；准入拒绝时 `weatherFactUsedInTaskPlan=false`、`weatherActionPoints=[]`、`compiledWeatherFact/weatherFactSummary` 不进入任务书，食品高温修饰关闭。
- provider 保护：新增 geo 结果与目标地区名称一致性校验；南昌、厦门、泉州、广州、深圳等非绑定城市不会解析成杭州默认天气。
- 验证：`node --test test/task-369-1530-teacher-speech-contract-and-fact-admission.test.js` 7/7 通过；`node --test test/task-360-weather-trigger-policy-and-task-plan.test.js test/task-218-weather-fact-source.test.js test/task-228-open-meteo-primary-switch.test.js` 18/18 通过。

## task_057 / Verdo：Pack required points 语义义务检查体系裁决 v1

- 时间：2026-04-22
- 任务口径：只裁决 Pack required points 的统一语义义务检查体系，不做实现；目标是把 `required point = 必须覆盖的语义义务` 固定下来，避免自然表达被固定短语检查误杀。
- 四问结论：
  - 这是 Pack 合同与检查体系共性问题，不是 food_safety 单点问题。
  - 层级归属是 `Pack required point contract + TR draft-checker 通用执行层`。
  - 若主链继续退回旧 variants、canonicalExpression、固定短语或 pointId 专题硬编码，就会破坏 `pack-neutral`。
  - 这套规则可直接推广到交通、食品、居家、消防、防溺水、防欺凌、网络安全、心理健康及未来其他 Pack。
- 根因定位：
  - `draft-checker` 目前仍把 `isRequiredPointCovered(pointId, text, point.instruction)` 作为 required point 主判据，而该函数本质是 `variants + fallbackInstruction` 的 exact includes：`modules/tr/draft-checker.js` + `modules/tr/short-channel-policy.js`。
  - `draft-checker` 还保留大量 `pointId -> 关键词特判` 逻辑。
  - `request-compiler` 当前编译出的 `draftCheckContract.semanticRequired` 仍主要由 `canonicalText / coreMeaning / oralRenderingHint / variants -> keywordGroups` 构成，不是正式语义义务合同。
- 核心裁决：
  - required points 统一分成五类：`immutable_fact`、`format_requirement`、`semantic_obligation`、`fact_admitted_obligation`、`audience_scoped_obligation`。
  - `immutable_fact` 允许 exact match；`format_requirement` 允许结构和范围检查；`semantic_obligation / fact_admitted_obligation / audience_scoped_obligation` 不得再由固定短语或单一同义词表作为唯一判据。
  - `semantic_obligation` 最小合同结构必须包含：`pointId`、`semanticIntent`、`requiredEvidenceSlots`、`acceptableParaphraseGroups`、`negativeEvidence`、`forbiddenSubstitutions`、`factAdmissionDependency`、`audienceModeScope`、`gradeBandSensitivity`、`sceneScope`。
  - `variants / positiveExamples / canonicalExpression` 只能降级为离线示例或辅助证据，不能继续作为唯一验收标准，也不能逼模型复读模板句。
  - 未准入天气、属地、节假日等事实不得强制要求表达；已准入事实只提供动作边界，不提供固定句式。
  - Pack 若未提供 required point 语义义务合同，系统不得退回固定短语兜底；应按严重度走 `restricted_partial_repair`、显式诊断或显式失败。
  - `TR` 只执行 Pack 编译后的通用 evidence contract，不写交通、食品、居家、消防等主题语义。
- 给 Ampere 的最小实施建议：
  - Pack 侧先补 `requiredPointKinds / semanticObligations / factAdmittedObligations / audienceScopedObligations / immutableFacts / formatRequirements`。
  - `draft-checker` 第一阶段把 `isRequiredPointCovered` 从主判据降为历史兼容辅助，并逐步移除 `pointId -> 关键词硬编码` 主判定链。
  - 第一批真实样本先验收：交通过路口、食品来源不清、居家危险物品 / 临窗高处、消防逃生边界、一个天气增强点、一个属地增强点。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Pack-required-points语义义务检查体系裁决-v1-task_057-Verdo.md`

## task_059 / Tracewatch：语义义务检查与天气入链真实复验

- 时间：2026-04-22T16:38:11.285Z
- 结论：S53_F 类文本 仍有误杀或需继续观察；已准入天气完整进链 0/2；默认城市参与计数 0。
- 现象：未准入天气样本未再因为 fact_admitted_obligation 被强制要求的比例 4/4；parent_group_tone_weak 误报数 3。
- 影响：当前需要继续观察的是 remaining missing_required_point 与 weather/fullchain 命中差异，不是旧固定短语主判据本身。

## task_059 / Tracewatch：语义义务检查与天气入链真实复验

- 时间：2026-04-22T16:40:59.687Z
- 结论：S53_F 类文本 未再被 missing_required_point 误杀；已准入天气完整进链 0/2；默认城市参与计数 0。
- 现象：未准入天气样本未再因为 fact_admitted_obligation 被强制要求的比例 4/4；parent_group_tone_weak 误报数 3。
- 影响：当前需要继续观察的是 remaining missing_required_point 与 weather/fullchain 命中差异，不是旧固定短语主判据本身。

## task_059 / Tracewatch：语义义务检查与天气入链真实复验

- 时间：2026-04-22T16:43:51.448Z
- 结论：S53_F 类文本 未再被 missing_required_point 误杀；已准入天气完整进链 0/2；默认城市参与计数 0；obligation contract 可见样本 6/8。
- 现象：未准入天气样本未再因为 fact_admitted_obligation 被强制要求的比例 4/4；parent_group_tone_weak 误报数 3。
- 影响：当前需要继续观察的是 remaining missing_required_point 与 weather/fullchain 命中差异，不是旧固定短语主判据本身。

## task_061 / Tracewatch：天气 verified chain 真实复验

- 时间：2026-04-23T09:03:23.131Z
- 结论：provider已准入 1/1，compile命中 0/1，handoff命中 0/1，prompt命中 0/1，正文命中 0/1，默认城市参与 0。
- 断点判断：compile_task_plan_bridge。

## task_061 / Tracewatch：天气 verified chain 真实复验

- 时间：2026-04-23T09:06:04.514Z
- 结论：provider已准入 0/1，compile命中 0/1，handoff命中 0/1，prompt命中 0/1，正文命中 0/1，默认城市参与 0。
- 断点判断：provider_before_admission。

## task_063 / Tracewatch：天气 verified chain 真实复验二次确认

- 时间：2026-04-23T10:41:06.380Z
- 结论：T63_A 雨天交通 仍未真正进链；T63_B 雨天食品 保持干净；T63_C 无雨交通 保持干净；默认城市参与 0。

## task_066 / Verdo：1530 学段口语风格与专业边界裁决 v1

- 时间：2026-04-24
- 任务口径：只裁决 1530 学生向内容的学段口语风格与专业边界，不做实现、不改文案；目标是明确“怎样既自然、又专业、又符合学段”，并阻止后续把低年段口语化继续做成语气词堆砌。
- 四问结论：
  - 这是表达策略裁决问题，但会直接影响主链风格验收是否还能保持 `pack-neutral`。
  - 层级归属是 `Pack grade oral style contract + TR 通用风格验收边界`。
  - 如果主链默认接受廉价语气词口语化，或继续把“更口语”理解成“多用啊呀哦哈”，就会形成隐性默认骨架，长期看仍会伤害 `pack-neutral`。
  - 这套边界可直接推广到其他 Pack 的学生向口头提醒，不是 School 单例。
- 根因定位：
  - Pack 里虽然已有 `pde.gradeToneContracts1530`，但目前字段还偏整体语气描述，尚未把 `professionalBoundary / particleTolerance / maxParticlesPer100Chars / forbiddenCasualizers` 等执行字段补齐。
  - `draft-checker` 目前仅能用少量关键词拦“通知腔”和“明显幼态词”，还不能稳定识别“语气词过密、哄劝腔、轻浮不专业口语化、学段不匹配”。
  - Tracewatch 真实样本已反复出现“放学前了啊 / 大家记好呀 / 可别乱跑哈 / 一会儿呀”等表层口语化，这说明问题不是主题错误，而是学段表达治理缺正式合同。
- 核心裁决：
  - 1530 学生向内容的学段差异，必须主要通过句长、动作粒度、风险解释深度、修辞装置边界来实现；不得把“低年段口语化”实现为语气助词堆砌、卖萌腔或哄劝腔。
  - `哈` 在 1530 教师对学生宣讲中一律视为不专业装置；`啊 / 呀 / 哦 / 呢` 也不能成为主要口语化手段。
  - 幼儿园与小学低段允许极低频、从属性的温和助词；小学高段开始应显著收紧；初中与高中原则上不使用句尾助词。
  - 标题、第一句、总结句、风险边界句、纪律边界句、禁止动作句，都不应出现句尾助词。
  - 1530 的“亲切”允许来自短句、动作顺序、场景贴近和温和提醒；不允许来自卖萌、拖尾、聊天腔、哄劝式软化。
  - `TR` 只能执行“助词密度、连续助词句、禁用口语装置、教师专业边界、学段风格窗口”这类通用规则，不能把 School 具体话术写回主链。
  - Pack 合同不足时，不允许回退到廉价口语化默认骨架；只能保留首稿、`light_repair`、`restricted_partial_repair` 或显式失败。
- 给 Ampere 的最小实施建议：
  - `gradeOralStylePlan` 先补 `professionalBoundary / particleTolerance / maxParticlesPer100Chars / maxConsecutiveParticleSentences / particleForbiddenZones / forbiddenToneDevices / forbiddenCasualizers / teacherRoleBoundary / allowedSentenceLengthRange / allowedWarmthLevel`。
  - `draft-checker` 先新增通用 issue type：`oralParticleOverdensityDetected`、`consecutiveParticleSentenceDetected`、`infantilizedTeacherToneDetected`、`teacherSpeechProfessionalBoundaryBreach`、`gradeOralProfessionalMismatchDetected`。
  - 第一批高频验收样本优先覆盖：小学低段 `food_safety / traffic_safety / home_safety`，初中 `traffic_safety / fire_safety`，高中 `extreme_weather / network_safety`；每类都要有“自然合格”与“轻浮不合格”对照样本。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-1530学段口语风格与专业边界裁决-v1-task_066-Verdo.md`

## task_067 / Verdo：gradeOralStylePlan 字段升级清单 v1

- 时间：2026-04-24
- 任务口径：只给出 `gradeOralStylePlan` 的字段升级清单，不做实现；目标是把学段口语风格计划从“描述型对象”升级为“可编译、可检查的正式合同对象”。
- 四问结论：
  - 这是 Pack 合同升级问题，但会直接决定 TR 通用风格检查有没有结构输入。
  - 层级归属是 `Pack grade oral style contract + DPF compiledGenerationTaskPlan + TR draft-checker`。
  - 若主链继续消费模糊描述、旧命名、旧话术或运行时自猜风格，就会重新引入隐性 fallback，伤害 `pack-neutral`。
  - 这套字段分层可直接复用到其他 Pack 的学生向口头内容治理。
- 核心裁决：
  - `gradeOralStylePlan` 必须从当前 `oralTone / sentenceRhythm / allowedExpressionDevices / discouragedExpressionDevices` 的描述型集合，升级为带专业边界、助词治理、角色边界、可检查禁区和来源追踪的正式对象。
  - 第一阶段必须字段包括：`schemaVersion`、`gradeBand`、`oralTone`、`professionalBoundary`、`teacherRoleBoundary`、`allowedSentenceLengthRange`、`sentenceRhythm`、`actionGranularity`、`riskExplanationDepth`、`allowedRhetoricalDevices`、`forbiddenToneDevices`、`discouragedExpressionDevices`、`forbiddenCasualizers`、`particleTolerance`、`maxParticlesPer100Chars`、`maxConsecutiveParticleSentences`、`particleForbiddenZones`、`allowedWarmthLevel`、`negativeCommandPolicy`、`repetitionPolicy`、`source`。
  - 第二阶段可后补字段包括：`exampleParaphraseHints`、`transitionPreference`、`sceneSpecificToneOverrides`、`closingStyleBoundary`、`openingStyleBoundary`、`repairTighteningPolicy`、`audienceSecondaryConstraints`、`lexicalComplexityWindow`、`reasoningStepCeiling`、`nonGoalSignals`。
  - 1530 新合同目标学段值统一为：`kindergarten / primary_low / primary_high / junior_high / senior_high`；当前实现中的 `primary_mid / junior / senior` 只能视为编译期遗留映射，不应继续扩散为正式合同命名。
  - `oralTone / sentenceRhythm / actionGranularity / riskExplanationDepth / allowedRhetoricalDevices / allowedWarmthLevel` 主要用于风格边界；`professionalBoundary / teacherRoleBoundary / allowedSentenceLengthRange / forbiddenToneDevices / forbiddenCasualizers / particleTolerance / maxParticlesPer100Chars / maxConsecutiveParticleSentences / particleForbiddenZones / negativeCommandPolicy / repetitionPolicy / source` 可直接进入 TR 通用检查层。
- 给 Ampere 的最小实施建议：
  - Pack 先把 `gradeOralStylePlan` 升到 `v2`，只先补必须字段，不要先扩二阶段增强项。
  - 编译输出统一切换到 `kindergarten / primary_low / primary_high / junior_high / senior_high`，保留旧值映射层，但不要继续把旧值当正式输出。
  - TR 后续优先接 `particleTolerance / maxParticlesPer100Chars / maxConsecutiveParticleSentences / particleForbiddenZones / forbiddenToneDevices / forbiddenCasualizers / professionalBoundary / teacherRoleBoundary`。
  - 第一批验收样本按五个学段各跑一组最小对照：幼儿园极短句、小学低段短句无“记好呀”、小学高段少幼态、初中零句尾助词、高中成熟克制。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-gradeOralStylePlan字段升级清单-v1-task_067-Verdo.md`

## task_068 / Verdo：draft-checker 通用风格检查矩阵 v1

- 时间：2026-04-24
- 任务口径：只定义 `draft-checker` 的通用风格检查矩阵，不做实现；目标是明确每个风格 issue type 的定义、触发条件、严重级别、误杀边界、是否阻断、是否允许 `light_repair`，并固定哪些输入来自 `gradeOralStylePlan`。
- 四问结论：
  - 这是 `TR draft-checker` 通用检查治理问题，但它的判断依据必须来自 `Pack gradeOralStylePlan`。
  - 层级归属是 `TR draft-checker + Pack gradeOralStylePlan`。
  - 如果主链继续通过 School 业务句、主题词、旧模板正文来判断“风格对不对”，就会破坏 `pack-neutral`。
  - 这套矩阵可复用于其他 Pack 的学生向口头内容，不是 School 专用逻辑。
- 核心裁决：
  - `draft-checker` 的通用风格检查，只能消费结构字段和语言层通用特征，不得消费 School 业务话术。
  - 现有 issue 中，`tooManyNegativeCommandsDetected`、`duplicatedActionSemanticsDetected` 默认只告警，不阻断首稿，允许 `light_repair`。
  - `stiffChecklistToneDetected`、`ageInappropriateToneDetected`、`gradeOralStyleMismatchDetected` 默认阻断直接通过，但允许 `light_repair`。
  - 必须新增的通用风格 issue 包括：`oralParticleOverdensityDetected`、`consecutiveParticleSentenceDetected`、`particleForbiddenZoneBreachDetected`、`infantilizedTeacherToneDetected`、`teacherSpeechProfessionalBoundaryBreach`、`gradeOralProfessionalMismatchDetected`。
  - 其中 `teacherSpeechProfessionalBoundaryBreach` 在 opening 与 closing 同时越界、或整段持续滑向家长哄娃 / 聊天口播时，不应默认 `light_repair`，应优先 `restricted_partial_repair` 或显式失败。
  - 所有通用风格检查都必须遵守误杀边界：不能因单个词或单个助词就判整段失败；合同缺字段时不得主链私自补默认风格，必须显式暴露为合同不足。
- `gradeOralStylePlan` 的直接输入字段：
  - `gradeBand`
  - `oralTone`
  - `professionalBoundary`
  - `teacherRoleBoundary`
  - `allowedSentenceLengthRange`
  - `sentenceRhythm`
  - `allowedWarmthLevel`
  - `forbiddenToneDevices`
  - `discouragedExpressionDevices`
  - `forbiddenCasualizers`
  - `particleTolerance`
  - `maxParticlesPer100Chars`
  - `maxConsecutiveParticleSentences`
  - `particleForbiddenZones`
  - `negativeCommandPolicy`
  - `repetitionPolicy`
  - `source`
- 必须保持 `pack-neutral` 的内容：
  - issue 类型本身
  - 严重级别和升级规则
  - 助词密度、连续助词句、句长窗口、禁区位置、否定命令密度、重复动作语义密度等统计逻辑
  - “只告警 / 阻断 / light_repair / restricted_partial_repair” 路由规则
- 绝对不能进入主链的内容：
  - School 主题句
  - School 模板正文
  - “记好呀 / 别乱跑哈 / 放学前了啊” 这类业务样句黑名单
  - 交通、食品、居家、消防等主题专属表达提示
- 给 Ampere 的最小实施建议：
  - 先保留现有五个风格相关 issue，再增补六个通用 issue。
  - 所有新 issue 的实现都只能读 `gradeOralStylePlan` 和语言层通用特征。
  - 第一期先落实严重级别、阻断规则和 `light_repair` 准入，第二期再补更细的分场景边界。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-draft-checker通用风格检查矩阵-v1-task_068-Verdo.md`

## task_069 / Verdo：1530 风格治理与主链边界合并裁决 v1

- 时间：2026-04-24
- 任务口径：一次合并裁决风格合同、通用检查、repair 路由、学段命名归一和主链边界，不做实现；目标是让 Ampere 下一步可以按一份总口径落地，而不再在多份裁决之间来回拼接。
- 四问结论：
  - 这是风格合同、通用检查、repair 路由、学段命名和主链边界的合并治理问题。
  - 层级归属是 `Pack style contract + TR draft-checker + TR repair routing`。
  - 只要主链继续理解或持有 School 具体话术，就会破坏 `pack-neutral`。
  - 这套口径可推广到其他学生向口头内容 Pack，不是 School 单例。
- 核心裁决：
  - 风格治理不能靠固定话术，必须靠结构边界、风格边界、检查边界和修复边界。
  - `School Pack` 负责 `gradeOralStylePlan`、学段句长 / 动作粒度 / 解释深度 / 专业边界 / 教师角色边界 / 助词容忍度 / 禁区位置 / 修辞禁区等合同字段。
  - `TR` 只负责消费结构化风格合同、执行通用风格检查、执行通用 repair 路由；不得持有 School 推荐句、黑名单句、替换句。
  - `style issue -> repair route` 正式口径：`tooManyNegativeCommandsDetected`、`duplicatedActionSemanticsDetected` 为 `warn_only`；`stiffChecklistToneDetected`、`ageInappropriateToneDetected`、`gradeOralStyleMismatchDetected`、`oralParticleOverdensityDetected`、`consecutiveParticleSentenceDetected`、`particleForbiddenZoneBreachDetected`、`gradeOralProfessionalMismatchDetected` 默认 `light_repair`；`teacherSpeechProfessionalBoundaryBreach` 与整段性 `infantilizedTeacherToneDetected` 优先 `restricted_partial_repair`。
  - 风格类 issue 原则上不走 heavy repair；局部风格问题才走 `light_repair`；只要整段角色边界滑移、标题与总结句同时越界、或当前 Pack 风格合同不足，就转 `restricted_partial_repair`。
  - 学段命名统一只认：`kindergarten / primary_low / primary_high / junior_high / senior_high`；`primary_mid / junior / senior / primary_lower / primary_middle / junior_secondary / senior_secondary` 只允许在兼容读取层保留，不得继续作为正式外露值。
  - `profile` 活跃合同、`compiledGenerationTaskPlan`、`gradeOralStylePlan`、TR 新 issue 输出、API 正式出参都必须停止外露旧值；`request-compiler` 与 `draft-checker` 允许读取旧值并内部归一化。
  - 防僵硬原则固定：只能用阈值、上下界、禁区、密度和风格窗口治理，不允许用推荐句库、样句回填、助词替换表、固定表达。
- 给 Ampere 的合并实施建议：
  - Pack 先补齐 `gradeOralStylePlan` 必须字段，再补二阶段增强字段；TR 先接 style issue 和 route 表，不做重型 repair。
  - 遗留命名只保留在兼容映射层；API 与运行时正式输出统一切换到新值。
  - 第一批高频验收样本优先覆盖：小学低段 `food_safety / traffic_safety / home_safety`，小学高段 `traffic_safety`，初中 `fire_safety / traffic_safety`，高中 `extreme_weather / network_safety`，每类都有“自然合格”和“轻浮不合格”对照。
  - 历史测试优先更新：依赖旧 `gradeBand` 命名的断言、把风格问题当内容缺失的 repair 断言、把去助词直接等同于修好的测试。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-1530风格治理与主链边界合并裁决-v1-task_069-Verdo.md`

## task_071 / Tracewatch：Task63后关键优化合并真实复验

- 时间：2026-04-24T05:35:00.598Z
- 结论：雨天交通天气链 仍未全链打通；雨天食品 保持干净；无雨交通 保持干净；旧学段值外露 0；heavy_repair 1；restricted_partial_repair 7。

## task_073 / Tracewatch：旧固定链路拆除后真实复验

- 时间：2026-04-24T15:11:20.768Z
- 结论：雨天交通天气链仍未打通；学生向固定尾句命中 0；周度/长文受众占位词命中 0；food_safety 的 missing_required_point 命中 3；defaultCityParticipated=0。

## task_073 / Tracewatch：旧固定链路拆除后真实复验

- 时间：2026-04-24T15:13:47.459Z
- 结论：雨天交通天气链仍未打通；学生向固定尾句命中 0；周度/长文受众占位词命中 0；food_safety 的 missing_required_point 命中 3；defaultCityParticipated=0。

## task_076 / Tracewatch：dismissal_1m 天气义务闭环真实复验

- 时间：2026-04-24T16:15:39.351Z
- 结论：雨天交通天气义务闭环未成立；雨天交通 repair light_repair=false；无雨交通保持干净=true；雨天食品保持干净=true。

## task_076 / Tracewatch：dismissal_1m 天气义务闭环真实复验

- 时间：2026-04-24T16:20:01.741Z
- 结论：雨天交通天气义务闭环未成立；雨天交通 repair light_repair=false；无雨交通保持干净=true；雨天食品保持干净=true。

## task_076A / Tracewatch：天气闭环复验脚本口径修正与重验

- 时间：2026-04-24T16:39:02.871Z
- 结论：真实雨天样本=false；provider->compiled 断点=3；compiled->taskPlan 断点=0；taskPlan->正文 断点=0。本轮未命中真实雨天样本，不得对天气义务真实闭环作通过/失败结论。

## task_077 / Adrian：obligation 单一化与 admitted fact 通用桥合并任务单

- 时间：2026-04-25
- 结论：已按 `Pidan` 治理基线，把原计划分开的“obligation 单一化裁决”和“admitted fact 通用桥裁决”合并为一张详细任务单，后续必须按一条治理线推进，不允许再拆成孤立点修。
- 任务定义：由 `Verdo` 一次性裁定 required point obligation 的单一主判链、admitted fact 进入 compiled task plan 的单一通桥、旧链退场顺序、Pack/TR 分层、Ampere 实施边界和 Tracewatch 专项复验口径。
- 硬边界：
  - 不直接改代码
  - 不新增 weather 专项捷径
  - 不新增 School 业务句
  - 不新增模板兜底
  - 不允许再按坏样本派单
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-obligation单一化与admitted-fact通用桥合并任务单-v1-task_077-Adrian.md`

## task_077 / Verdo：obligation 单一化与 admitted fact 通用桥合并裁决 v1

- 时间：2026-04-25
- 任务口径：一次性裁定义务合同唯一主判链与 admitted fact 唯一正式通桥，不做实现；目标是明确旧链退场顺序、Pack/TR 分层、Ampere 实施边界与 Tracewatch 专项复验口径。
- 四问结论：
  - 这是 `obligation 单一真相 + admitted fact 通桥单一真相` 的合并治理问题，不是天气样本问题，也不是某个 `missing_required_point` 的单点修复。
  - 层级归属是 `Pack obligation contract + Pack request-compiler + TR llm-handoff-builder + TR draft-checker`。
  - 只要主链继续保留 School 主题语义专判、weather 特判桥或多套 required point 真相，就仍然违反 `pack-neutral`。
  - 这套裁决能防止以后其他 Pack 再走“义务主判链一套、运行期事实桥一套、兼容 fallback 再一套”的旧路。
- 核心裁决：
  - `effectiveRequiredPointObligationContract = merge(requiredPointObligationContract, requiredPointObligationContractExtensions)` 是 required point 的唯一主判链。
  - `requiredPointObligationContract` 是基础主合同，`requiredPointObligationContractExtensions` 是已进入 task plan 的运行期扩展；两者同属一条主链，不是两条并行链。
  - `exactRequired`、`semanticRequired`、`isRequiredPointCovered()`、`isSpecialPointCovered()`、`isPointCoveredByRule()` 全部不得再作为 required point 主判真相；只允许退为兼容读取、迁移审计，后续删除。
  - `actionBoundaryRequired` 与 `validationMatrix` 可保留，但只能做结构、格式、边界、readiness 次级检查，不得再承担 required point 覆盖主判。
  - admitted fact 正式三层状态固定为：`provider admission`、`compiled admission`、`task plan usage`；三层必须分开定义、分开追踪、分开复验。
  - admitted fact 通桥必须拆成“主链通用触发 + Pack 编译落地”两段：`llm-handoff-builder` 只负责通用重编 gate，`request-compiler.buildCompiledGenerationTaskPlanBridge(...)` 负责正式 bridge 落地。
  - weather 只能作为 admitted fact 通桥的第一批样本，不能再长期保留专项桥；`hasVerifiedWeatherFact(...)` 这种 weather 专项 gate 必须退场。
- 旧链退场顺序：
  - 第一阶段立刻降级：`exactRequired`、`semanticRequired`、`isRequiredPointCovered()`、`isSpecialPointCovered()`、`isPointCoveredByRule()`、weather 专项重编 gate。
  - 第二阶段只留兼容读取：旧 helper 与旧 contract 镜像只能做迁移期审计，不再参与正式 verdict。
  - 第三阶段后续删除：字符串命中 helper、pointId 专项 helper、weather 专项 gate、required point 主流程里对 `exactRequired / semanticRequired` 的 pass 依赖。
- 给 Ampere 的最小实施建议：
  - `packs/school-safety/request-compiler.js`：先明确 `effectiveRequiredPointObligationContract`、把 runtime extensions 定位为主链扩展、把 admitted fact 三层状态编译成统一桥接对象、停止让 weather 字段承担通桥真相。
  - `modules/tr/draft-checker.js`：required point 主流程只以 obligation 主链为准；旧 rule helper 与 `exactRequired / semanticRequired` 只保留兼容读取；`validationMatrix / actionBoundaryRequired` 退为次级质量检查。
  - `modules/tr/llm-handoff-builder.js`：把 `hasVerifiedWeatherFact(...)` 改成通用 admitted fact 重编 gate。
  - `modules/tr/short-channel-policy.js`：`isRequiredPointCovered()` 停止被主判链调用，后续删除。
- 给 Tracewatch 的专项复验清单：
  - 顺序固定：`obligation 主判链专项复验 -> admitted fact 通用桥专项复验 -> dismissal_1m 真实链路专项复验`。
  - 每次必须分层输出：`provider admission / compiled admission / task plan usage / obligation generated / checker issue / repair route`。
  - 在 admitted fact 通用桥完成前，不得下“天气已全链打通”结论；在 obligation 单一化完成前，不得下“missing_required_point 已稳定收敛”结论。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-obligation单一化与admitted-fact通用桥合并裁决-v1-task_077-Verdo.md`

## task_078 / Verdo：Ampere 逐文件改动顺序表 v1

- 时间：2026-04-25
- 任务口径：本轮不是新原则裁决，只把 `task_077` 落成 Ampere 可直接执行的逐文件顺序；不改实现，不补 prompt，不补 repair，不新增 weather 特判。
- 改动归属：
  - 本轮实际修改的是 `TAD OS` 主链仓库里的文档、记忆和总线。
  - 后续实施顺序同时覆盖 `modules/tr/*` 主链文件与 `packs/school-safety/request-compiler.js` Pack 编译层。
  - 本轮没有改 runtime 代码。
- 核心顺序：
  - 先改：`packs/school-safety/request-compiler.js`、`modules/tr/llm-handoff-builder.js`、`modules/tr/draft-checker.js`
  - 联动改：`modules/tr/time-fact-network-verifier.js`
  - 后清理：`modules/tr/short-channel-policy.js`
  - 本轮不动：`modules/tr/fact-resolver.js`
- 核心裁决：
  - `request-compiler` 是 obligation 主链和 admitted fact 通桥的唯一正式编译层，必须最先改。
  - `llm-handoff-builder` 只保留通用重编 gate；`hasVerifiedWeatherFact(...)` 必须先降级。
  - `draft-checker` 只以 `effectiveRequiredPointObligationContract` 为 required point 主判；旧字符串命中和 `exactRequired / semanticRequired` 只留兼容读取。
  - `time-fact-network-verifier` 只做 provider admission 字段形态联动，不得上推 Pack 判断。
  - `short-channel-policy.js:isRequiredPointCovered(...)` 只能后清理；`getCompressedRequiredPointText(...)` 继续保留为压缩辅助，不得误删。
  - `fact-resolver` 本轮不动，只保留 provider 层事实编排和 trace 诊断，不得回收 compiled admission 或 task plan usage。
- 给 Tracewatch 的复验顺序：
  - `obligation 主判链专项复验`
  - `admitted fact 通桥专项复验`
  - `dismissal_1m` 真实链路专项复验
- 旧链退场顺序：
  - 立即降级：`hasVerifiedWeatherFact(...)`、`isPointCoveredByRule(...)`、`isRequiredPointCovered(...)`、`draft-checker` 对 `semanticRequired / exactRequired` 的 pass 分支、`request-compiler` 中旧主判镜像角色
  - 暂留兼容：weather 样本 trace 字段、provider admission 的 weather 命名别名、`weatherResolveDiagnostics.*`
  - 下一轮删除：字符串命中主判 helper、weather 专项 gate、required point 主流程里的旧 fallback pass 依赖
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Ampere逐文件改动顺序表-v1-task_078-Verdo.md`

## task_084A / Verdo：dismissal_1m 学生向表达边界、学段分层与空稿保护裁决 v1

- 时间：2026-04-25
- 任务口径：只裁决 `dismissal_1m + student_oral + traffic_safety / food_safety` 的表达边界、学段分层、动作融合和空稿保护，不改代码，不给推荐句库，不把 School 样句写回主链。
- 四问结论：
  - 这是 Pack 内容合同问题 + TR 通用执行边界问题，不是文案润色问题。
  - 层级归属是 `Pack request-compiler / compiledGenerationTaskPlan / compiledNodeExecutionProfileBundle` 与 `TR draft-checker / repair routing`。
  - 只要这些边界继续以 School 样句或替换句形式留在 `modules/tr/*`，就违反 `pack-neutral`；如果作为 Pack 编译合同进入，则不违反。
  - 这套口径可防止后续所有 `dismissal_1m + student_oral` 主题继续复现家长责任泄漏、动作串列、学段错位和空稿问题。
- 核心裁决：
  - 必须新增 `dismissalStudentOralExpressionBoundaryContract`，至少包含：
    - `studentAudienceBoundaryContract`
    - `gradeBoundaryProfiles`
    - `actionFusionStyleContract`
    - `emptyOutputProtectionPolicy`
    - `issueRouteMatrix`
  - `student_oral` 下显式家长责任表达禁止直接进入正文；家长责任转移、家校协同主表达、家长接送/监督/看护执行位都只能停留在上游约束层，不得直接进入学生向正文。
  - `studentOralImplicitParentFacingDetected` 是学生向 audience leak 的基础 issue；若开头/结尾 parent-facing、命中两类以上家长责任、或整段责任主体转移，则升级为 `teacherSpeechProfessionalBoundaryBreach`。
  - `primary_low` 与 `junior_high` 必须按结构边界正式拉开：
    - `primary_low`：`allowedSentenceLengthRange=[10,20]`，`actionGranularity=single_concrete_action_or_action_plus_light_reason`，`riskExplanationDepth=minimal_visible_consequence`
    - `junior_high`：`allowedSentenceLengthRange=[14,28]`，`actionGranularity=concrete_action_plus_boundary_reason_or_self_check`，`riskExplanationDepth=brief_boundary_reason_and_self_judgment`
  - 动作点串列感过重必须用结构指标判定，不再靠主观语感：
    - `actionExpressionMode=scene_fused_teacher_oral`
    - `maxSequentialActionClauses.primary_low=2`
    - `maxSequentialActionClauses.junior_high=3`
    - `maxRepeatedImperativeDensity.maxImperativeClausesPer100Chars=4`
    - `semanticRepetitionTolerance.maxRepeatedSemanticFamilies=1`
    - `sceneFusionRequirement.requireCompiledSceneAnchor=true`
  - 动作串列感是风格问题，但达到阈值后阻断直接通过；默认 `light_repair`，空稿风险高或整段角色滑移时转 `restricted_partial_repair`，禁止 `heavy_repair`。
  - 空稿保护必须独立成正式合同：
    - `minimumRetainableBodyThreshold.minBodyChars=60`
    - `minimumRetainableBodyThreshold.minNonEmptySentences=2`
    - `minimumRetainableBodyThreshold.minActionSemanticHits=2`
    - `forbidFullBlankOnRepair=true`
    - repair / finisher 只要命中空稿且已有可保留主体，就必须保留首稿并标记 `restricted_partial_repair`
  - 建议新增运行期保护 issue：
    - `repairBlankOutputDetected`
    - `repairWouldDropRetainableBody`
    二者均为 `P0`，默认 `restricted_partial_repair`，禁止 `heavy_repair`。
- 实现接线口径：
  - `request-compiler` 负责把上述窄合同编进 `compiledGenerationTaskPlan`
  - `compiledNodeExecutionProfileBundle.firstDraftProfile` 读取 `audienceBoundary / gradeSpeechBoundary / actionFusionRequirement`
  - `compiledNodeExecutionProfileBundle.repairProfile` 读取 `issueRouteMatrix / emptyOutputProtectionPolicy / allowedPatchOperations / forbiddenPatchOperations`
  - `firstDraftCard` 与 `repairCard` 必须显式暴露这些边界，不能让 runtime 自己猜
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-dismissal_1m学生向表达边界与学段分层裁决-v1-task_084A-Verdo.md`

- 时间：2026-04-25
- 事项：已正式定义 TAD OS 的长期产品边界，不再把它只看成可信文本生成系统，而是多模态 AI 输出与执行的 Trusted AI Decision OS。
- 核心结论：文本只是第一条验证链；长期应形成 DKB -> PMA -> Pack Compiler -> RNC -> TR -> 多模态 Runtime 的统一平台结构。
- 当前策略：先把文本标准链跑通，再扩 image / audio / UI / agent runtime，避免平台过早摊大。
- 文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-TrustedAIDecisionOS长期多模态架构图-v1-Pidan.md`

- 时间：2026-04-25
- 事项：已对 project-documents 建立正式知识导航层，不再把该目录当成普通文档堆；现已具备 README 导航、机器可读 corpus 清单和 DKB 试验田说明。
- 结构结果：按 knowledgeTier / docType / modulePrimary / status / authorRole 五个维度整理现役与归档文档；project-documents 现可直接作为 DKB 第一块试验田。
- 入口：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/README.md`
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/dkb-seed/project-documents-corpus-v1.json`
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/dkb-seed/README.md`

## task_085 / Adrian：运行期后端分层重写准备启动清单 v1

- 时间：2026-04-25
- 事项：按 `Pidan` 的正式启动口径，运行期后端进入分层重写准备阶段，不再继续把局部修点当作主线；现阶段目标是建立并行新链骨架与四类正式交付物。
- 四类交付物：
  - 旧链职责迁移清单
  - 新目录结构与对象设计
  - `dismissal_1m` 最小新链接线方案
  - shadow 对比验证方案
- 新链目录：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/modules/pma-v2/`
  - `/Users/rick/.codex/worktrees/tad-os-runtime/modules/runtime-node-card-compiler/`
  - `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr-v2/`
- 核心对象：
  - `strategyEnvelope`
  - `factAdmissionSnapshot`
  - `runtimeExecutionBundle`
  - `firstDraftCard / draftCheckCard / repairCard / finisherCard`
- 硬边界：
  - `pma-v2` 不接 `School` 业务语义
  - `runtime-node-card-compiler` 不接 `School` 业务语义
  - `tr-v2` 不接 `School` 业务语义
- 当前策略：
  - 旧链继续保留
  - 新链先走 shadow 模式
  - 第一阶段只灰度 `dismissal_1m`
  - 暂不扩到 `weekly_5m / holiday_30m`
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-运行期后端分层重写准备启动清单-v1-task_085-Adrian.md`

## task_086 / Adrian：旧 PMA 与 TR 逐文件职责迁移清单 v1

- 时间：2026-04-25
- 事项：已把旧 `modules/pma/*` 与 `modules/tr/*` 逐文件拆成迁移清单，明确哪些职责保留到 `pma-v2`、哪些下沉到 `runtime-node-card-compiler`、哪些保留到 `tr-v2`，并标出所有已知 `School` 语义侵入点。
- 方法：
  - 先按轻量化、链路清晰、通用化、职责清晰化四条原则固定迁移标准
  - 再按文件归类
  - 最后给出旧链到新链的映射关系与 shadow 顺序
- 关键结论：
  - `managed-request-builder.js` 最终必须拆成中性 `strategyEnvelope / factAdmissionSnapshot / managedRequestV2`
  - `llm-handoff-builder.js / llm-node-router.js / draft-checker.js / repair-instruction-builder.js` 是当前最主要的 `School` 语义侵入点
  - `template-resolver.js / production-finisher.js / short-channel-policy.js / district-runtime.js` 只作为兼容层观察，不进入新链第一阶段
  - `dismissal_1m` 继续作为第一阶段唯一 shadow 灰度对象
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-旧PMA与TR逐文件职责迁移清单-v1-task_086-Adrian.md`

## task_087 / Adrian：dismissal_1m 最小新链 shadow 接线与真实链路对比实施单 v1

- 时间：2026-04-25
- 事项：已把 `dismissal_1m` 的最小新链 shadow 接线方案正式写成可执行实施单，明确 Ampere 该在哪些文件建立什么、修改什么、这轮不动什么，并把真实入口下的 shadow 对比诊断字段固定下来。
- 实施范围：
  - 只接 `dismissal_1m`
  - 只做 `pma-v2 -> runtime-node-card-compiler -> tr-v2` 的 shadow 结构链
  - 不切正式主链
  - 不扩到 `weekly_5m / holiday_30m`
- 关键要求：
  - shadow 必须从正式 `/api/v0/recommend-and-prepare` 与 `/api/v0/run-main-chain` 带出，不能靠 Tracewatch 自写脚本重拼
  - shadow 只输出结构诊断，不改写正式正文、正式 verdict、正式 repair
  - `officialOutputChanged` 本轮必须恒为 `false`
- 关键文件顺序：
  - `modules/pma/recommendation-adapter.js`
  - `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js`
  - `modules/tr/orchestrator.js`
  - `modules/tr-v2/*`
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-dismissal_1m最小新链shadow接线与真实链路对比实施单-v1-task_087-Adrian.md`

## task_088 / Adrian：给 Ampere 的 dismissal_1m shadow 新链接线实施任务单 + 给 Pidan 的阶段汇报

- 时间：2026-04-25
- 事项：已把 `task_087` 进一步拆成 Ampere 可直接执行的具体任务单，同时补了一份给 `Pidan` 的阶段汇报，明确这轮不是继续补旧主链，而是用 `dismissal_1m` 先把运行期新链的标准 shadow 接线面立住。
- 给 Ampere 的任务单特点：
  - 具体到文件和函数
  - 明确建立什么、修改什么、禁止改什么
  - 明确只接 `dismissal_1m`
  - 明确 shadow 不得改写正式输出
- 给 Pidan 的汇报重点：
  - 当前路线仍然是“先建立标准面，再迁其他模式”，不是把 `1m` 做成特例
  - `5m / 30m / 其他业务` 后续都必须复用同一运行期标准面，而不是重新侵入主链
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-dismissal_1m-shadow新链接线实施任务单-v1-task_088-Adrian.md`
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-运行期后端shadow阶段汇报-v1-Adrian-to-Pidan.md`

## task_089 / Verdo：School Pack restricted_partial_repair 规则 DKB 裁决 v1

- 时间：2026-04-26
- 任务口径：按 `DKB -> PDE / Pack 合同 -> RNC 投影 -> TR 执行` 重新拆解 `dismissal_1m + student_oral` 的 `restricted_partial_llm_repair` 业务规则，只做裁决，不改运行时代码，不输出 prompt 文案。
- DKB 运行：
  - 本地 DKB 检索一：`/tmp/tad-os-dkb-task089`
    - `documentCount=311`
    - `chunkCount=12149`
    - `retrievalCount=6`
    - 主要证据覆盖 `task_084A`、`task_051`、项目记忆与旧 1530 位形合同
  - 本地 DKB 检索二：`/tmp/tad-os-dkb-task089-theme`
    - `documentCount=311`
    - `chunkCount=12149`
    - `retrievalCount=6`
    - 主要证据覆盖 `task_053` 中 `food_safety / traffic_safety` 真实复验 issue
- 核心裁决：
  - `student_oral` 是老师在校内面向学生的现场安全提醒，正文主执行主体必须是学生，不是家长、家庭或监护人。
  - 家长责任转移正式分为 `direct_parent_address`、`parent_execution_request`、`family_followup_transfer`、`pickup_guardianship_assignment`、`school_family_coordination_as_main_body` 五类，必须作为 Pack 合同禁止类，不得由 TR 词表判断。
  - `restricted_partial_llm_repair` 是受限局部修补模式，不是重写模式；只能做标题格式修复、句级裁剪、重复去除、局部受众泄漏修正、局部风格收紧，以及在点位合同齐备时做 issue 级 required point 小补。
  - `restricted_partial_llm_repair` 必须保留 `title / lockedTheme / lockedAudienceMode / requiredPointIdentity / coreActionSemantics`，禁止整稿重写、空稿再生成、跨主题注入、家长责任注入、读取原始 prompt、读取正例和使用默认补法。
  - `food_safety` 与 `traffic_safety` 可以共用同一个 `restrictedPartialRepairContract` 的 schema 与基础策略，但不能共用同一组主题动作语义；二者必须分别提供 `themePatchProfiles` 与 `coreActionSemanticLocks`。
  - 合同应由 School Pack 源合同定义，经 `packs/school-safety/request-compiler.js` 编译，挂入 `compiledGenerationTaskPlan` 与 `compiledNodeExecutionProfileBundle.repairProfile`。
  - RNC 只负责把 `restrictedPartialRepairContract` 投影成 `repairCard`，不得投影 DKB 原始 `evidenceText`、Pack 原始 `positiveExamples`、`fallbackInstructions` 或原始 prompt 行。
  - TR/router 只能消费 `repairCard` 的执行字段，不得新增 School 家长责任词表、食品动作词表、交通动作词表、shared 补句或默认主题 fallback。
- 主链暴露问题：
  - DKB 已有 `sourceRegistry / evidenceRegistry / pdeInputContract`，证据可追溯，但 `rule_candidate_view` 还缺 `restricted_partial_repair` 专用分类。
  - PDE 能接 `ruleStrategyInput / riskAndFailureInput`，但 `pack-build-strategy.schema.json` 还缺 `restrictedPartialRepairPlan` 或 `repairContractPlan`。
  - Pack 已有 `dismissalStudentOralExpressionBoundaryContract`、`emptyOutputProtectionPolicy` 与 `issueRouteMatrix`，但缺独立 `restrictedPartialRepairContract`。
  - RNC 已有 `build-repair-card.js` 投影基础，但缺专用 `restrictedPartialRepairContract` 投影对象。
  - TR 旧链仍在 `repair-instruction-builder.js` 中保留 School 动作词判断，后续必须改为读取 Pack 编译出的 `coreActionSemanticLocks` 或中性 evidence hit 结构。
- 给 Ampere 的后续实施单：
  - 第一优先级：School Pack 补 `restrictedPartialRepairContract`。
  - 第二优先级：RNC `build-repair-card.js` 投影专用对象。
  - 第三优先级：TR 消费边界收缩，迁出 School 硬词判断。
  - 第四优先级：PDE / DKB 增加 repair 合同计划槽和候选分类。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-SchoolPack-restricted_partial_repair规则DKB裁决-v1-task_089-Verdo.md`

## task_090 / Verdo：School Pack v2 dismissal_1m + student_oral 全主题合同裁决 v1

- 时间：2026-04-26
- 任务口径：不继续按单个主题补洞，而是为 `packKind=dismissal_1m`、`audienceMode=student_oral` 定义 Pack v2 最小子合同，覆盖 10 个 canonical theme；本轮不改 TR 代码，不输出运行期 prompt 文案，不展开深属地。
- 正式对象：
  - `school_safety_dismissal_1m_student_oral_theme_contract_v2`
- 机器可读草案：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/school-safety-dismissal-1m-student-oral-theme-contract.v2.json`
- 覆盖主题与准入：
  - `traffic_safety`：`active`
  - `food_safety`：`active`
  - `anti_drowning`：`active`
  - `fire_emergency_safety`：`active`
  - `anti_bullying`：`restricted`
  - `home_safety`：`active`
  - `network_safety`：`restricted`
  - `national_security`：`restricted`
  - `mental_health`：`restricted`
  - `extreme_weather_general_safety`：`restricted`
- 命名映射：
  - `psychological_health -> mental_health`
  - `disaster_prevention -> extreme_weather_general_safety`
  - `network_security / cyber_safety -> network_safety`
  - `fire_safety -> fire_emergency_safety`
  - `drowning_prevention -> anti_drowning`
  - `bullying_prevention -> anti_bullying`
- 核心裁决：
  - `student_oral` 正文主执行主体必须是学生；家长、家庭、监护人不能成为正文主执行位。
  - “回家后告诉爸爸妈妈 / 请家长提醒 / 家长配合 / 家长监督 / 家长接送”等默认视为责任转移，禁止进入 `student_oral` 主表达。
  - `找老师 / 家长 / 可信大人` 只允许作为学生遇到危险、不舒服、被威胁、情绪困扰或拿不准时的求助通道。
  - 非 `traffic_safety` 默认禁止 `路口 / 斑马线 / 过马路 / 接送点 / 校门口` 等交通锚点；本轮不做深属地，只允许已编译属地合同在不改变主题时增强。
  - `home_safety` 可进入，但只能是“放学前提醒回到家后的立即安全边界”，不能写成长篇家庭监护课。
  - `national_security` 不适合小学低段自动泛化，设为 `restricted`，只允许极简学生行为边界。
  - `mental_health` 设为 `restricted`，只允许支持性、求助型、非诊断表达，禁止转成家长监督责任。
- 运行策略：
  - 任一主题在 `node_card_primary` 下没有 `restrictedPartialRepairContract`，不得进入 LLM repair。
  - 缺合同时必须输出：
    - `repairContractCoverageStatus=missing`
    - `contractMissingInNodeCardPrimary=true`
    - `repairSkippedReason=restricted_partial_repair_contract_missing`
  - 首稿可用时 `finalStatus=restricted_contract_missing_preserve_draft`
  - 首稿不可用时 `finalStatus=explicit_failure_contract_missing`
  - `legacyCompatibilityPath=false` 不足以代表健康，必须单独诊断合同覆盖。
- 给 Ampere 的实施顺序：
  - Pack 侧接入 v2 子合同并编译当前主题合同。
  - RNC 在 `repairCard / draftCheckCard / firstDraftCard` 中投影当前主题合同。
  - TR 缺合同时跳过 LLM repair，并迁出 School 硬词判断。
  - Tracewatch 复验 10 个主题合同覆盖、非交通主题交通锚点、家长责任转移和合同缺失运行策略。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-SchoolPack-v2-dismissal_1m-student_oral全主题合同裁决-v1-task_090-Verdo.md`

## task_093 / Verdo：TAD OS 运行期策略 Pack 化架构审计 v1

- 时间：2026-04-27
- 任务口径：不再只审计 School 业务词是否进入主链，而是审计 School 运行节奏是否仍写死在 PMA / RNC / TR；本轮只做架构裁决，不改运行时代码。
- 总裁决：当前 `TAD OS runtime` 还没有达到真正通用 Pack 执行器标准。School 主题语义已开始回到 Pack，但主链仍保留 `dismissal_1m` 节点卡准入、低延迟 repair、固定 retry 预算、强 checker、finisher 保稿和 1 分钟口头稿节奏等运行策略。
- 正式边界：
  - Pack 不只声明业务语义，也必须声明运行策略。
  - PMA / RNC / TR / Checker / Repair / Finisher 可以保留执行器，但不能拥有运行策略规则。
  - `checker / repair` 的执行器可以在 `modules/tr`，但 `validationPolicy / repairPolicy` 的规则 owner 必须是 Pack。
- PackRuntimePolicy v1 草案已定义，包含：
  - `recommendationPolicy`
  - `nodeCardCompilePolicy`
  - `promptAssemblyPolicy`
  - `nodeRuntimePolicy`
  - `repairPolicy`
  - `validationPolicy`
  - `finisherPolicy`
  - `failurePolicy`
  - `diagnosticPolicy`
- 主链策略污染重点：
  - `modules/pma/recommendation-engine.js` 仍有 School 场景关键词与 theme / packKind hint。
  - `modules/pma/recommendation-kernel.js` 仍有天气、假期等默认 fallback。
  - `modules/runtime-node-card-compiler/*` 仍把 `node_card_primary` 绑定到 `dismissal_1m`。
  - `modules/tr/orchestrator.js` 仍写死 repair 轮次、light repair 预算、weekly 本地 patch 和保稿策略。
  - `modules/tr/llm-node-router.js` 仍按 `dismissal_1m / weekly_5m / holiday_30m` 调整 retry 预算，并残留 School 业务指令。
  - `modules/tr/draft-checker.js` 仍内置 School required point、结构信号、学段口语和受众边界检查。
  - `modules/tr/production-finisher.js` 仍内置 School 受众短语、标题兜底、动作点数量和旧模板补法。
- 第一批迁移建议：
  - P0：`nodeCardCompilePolicy`、`repairPolicy`、`nodeRuntimePolicy`、`validationPolicy`
  - P1：`promptAssemblyPolicy`、`finisherPolicy`
  - P2：`recommendationPolicy` 深层 School signal extractor 与诊断补齐
- 暂停线：在 policy 化前，不应继续向旧 `TR/router` 叠加 School 词表、主题 pointId 特判、1 分钟专用 prompt 句、finisher 默认补句、repair 预算判断或本地 patch 补 School 内容。
- 给 Ampere 的后续拆分：
  - Task A：PackRuntimePolicy loader 与诊断骨架
  - Task B：RNC 节点卡准入 policy 化
  - Task C：repairPolicy 路由与预算迁移
  - Task D：validationPolicy 执行器化
  - Task E：promptAssemblyPolicy 与 finisherPolicy 迁移
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Runtime-PackPolicy化架构审计-v1-task_093-Verdo.md`

## task_124P / Verdo：School Pack 1530 PackPolicy 定义源审计与归一化方案 v1

- 时间：2026-04-30
- 任务口径：只做 Pack policy 定义源审计与归一化方案设计，不改 runtime 主链、不改 TR / checker / repair / finisher、不切正式流量、不修生成样本。
- 总裁决：当前问题不是单点 prompt 漂移，而是 `duration / scene-window / delivery-style / structure / length / audience` 分散在手工规则、profile、expression contract、business prompt 和策略默认值中，并已发生权威冲突。
- 已审计定义源：
  - `packs/school-safety/manual-rules/1530-packkind-policy.v1.json`
  - `packs/school-safety/profiles/school-safety-pack-profile-v1.json`
  - `packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json`
  - `packs/school-safety/request-strategies/time-policy.js`
  - `packs/school-safety/request-strategies/generation-plan-policy.js`
  - `packs/school-safety/prompts/dismissal_1m.business-prompt.json`
  - `packs/school-safety/prompts/weekly_5m.business-prompt.json`
  - `packs/school-safety/prompts/holiday_30m.business-prompt.json`
  - `packs/school-safety/source-materials/1530/raw/docs/1530-rule-pack-guideline.v1.source.md`
- 关键确认：
  - `1530-rule-pack-guideline.v1.source.md` 是 DKB 原始证据，不直接进入 runtime。
  - `1530-packkind-policy.v1.json` 是当前最接近 Pack core policy 的机器规则源，但仍有 1m 字数、动作点数量等冲突，不能直接无审计升级。
  - `school-safety-pack-profile-v1.json` 同时承载 request compilation、prompt slot、output shape、repair strategy、draft-check、PDE capability 和 teacher speech contract，职责过密。
  - `school-safety-1530-expression-contract-v1.json` 是表达投影层，但目前混有长度、结构和正例权威，必须降级。
  - `time-policy.js` 把 `dismissal_1m -> 放学前` 写成静态映射，应改为读取 `sceneWindowContract`。
  - `generation-plan-policy.js` 中 `defaultThemeCountByPackKind.dismissal_1m=3` 与 1m 单主题 / 动作点语义冲突，应标记 legacy。
  - 三份 business prompt 是历史渲染资产，不得再承载核心业务权威。
- 冲突清单：
  - 1m 长度同时存在 200、220、250、280、120、120-220 等口径。
  - 5m 长度同时存在 500、450-550、180-260、220 等口径。
  - 30m 长度同时存在 1000、900-1100、650-900、600 等口径。
  - `dismissal_1m` 同时被定义为时长档位、放学前场景、家长群短提醒、学生口头提醒和三段结构模板。
  - 30m 应急处置在源规则中为核心模块，但 business prompt 中被弱化为必要时才补。
- 正式对象：
  - `1530PackKindCorePolicy`
  - `durationTierContract`
  - `sceneWindowContract`
  - `deliveryStyleContract`
  - `structureContract`
  - `lengthBudgetContract`
  - `audienceModeContract`
  - `tagCountSemanticsContract`
  - `sourceAuthorityContract`
- 核心裁决：
  - `1530PackKindCorePolicy` 必须成为 1m / 5m / 30m 的唯一核心定义源。
  - `durationTier`、`sceneWindow`、`deliveryStyle`、`structure`、`lengthBudget`、`audienceMode`、`tagCountSemantics` 必须拆成可引用对象。
  - `dismissal_1m` 可以默认关联放学前窗口，但不得继续把“1 分钟”与“放学前提醒”合并成不可拆身份。
  - business prompt、positiveExamples、fallbackInstructions、旧 generation baseline 全部降为派生或 legacy，不得承载业务权威。
  - 在 Pack policy 归一前，不建议继续要求 runtime 通过 checker、repair 或 finisher 修补 1530 定义冲突。
- 给 Ampere 的最小实施顺序：
  - 先新增或升级 `school_safety_1530_pack_policy_v2`，补 `sourceAuthorityContract`。
  - 统一 `lengthBudgetContract`、`tagCountSemanticsContract`、`sceneWindowContract`、`audienceModeContract`。
  - 再把 profile、expression contract、time-policy、generation-plan-policy 和 business prompt 降为引用或 legacy。
  - 最后再让 request compiler / RNC / TR 消费统一编译产物。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-SchoolPack-1530-PackPolicy定义源审计与归一化方案-v1-task_124P-Verdo.md`

## task_127A / Verdo：request-compiler 退役路线与主链 Pack 职责边界裁决

- 时间：2026-04-30
- 任务口径：只做主链 / Pack 职责边界裁决与 `packs/school-safety/request-compiler.js` 退役路线设计；不改 runtime 主链、不改 TR / checker / repair / finisher、不切正式流量、不做 School 业务补丁。
- 核心背景：
  - task_124P 已经把 1530 定义权威方向指向 `school-safety-1530-core-rule-pack.v2.json` 与 `school-safety-1530-source-authority-contract.v1.json`。
  - 但定义权威理顺不等于编译所有权理顺；当前 School Pack 私有 `request-compiler.js` 仍在产出核心运行工件。
- 当前真实状态：
  - `request-compiler.js` 不只是读取 Pack 资产，而是在请求期编译 `generationPlan`、`themeRecommendationPlan`、`sceneBundle`、`draftCheckContract`、`productionFinisherPolicy`、`productionReadinessPolicy`、`compiledGenerationTaskPlan`、`packRuntimePolicy`、`compiledPackContractBundle` 与 `compiledNodeExecutionProfileBundle`。
  - `modules/pma/recommendation-engine.js` 仍调用 active request compiler 的 `compileRequestContext / getCompiledRequestArtifacts / attachCompiledRequestContext`。
  - `modules/tr/llm-handoff-builder.js` 在缺桥时仍可回调 `buildCompiledGenerationTaskPlanBridge()`。
  - `modules/tr/orchestrator.js` 的 v2 shadow 需要 handoff 中已有 `compiledPackContractBundle`，否则无法构建 AC-v2 / RNC-v2。
  - `modules/tr/pack-registry.js` 仍会在 manifest 未声明 requestCompiler 时 fallback 到 pack root 的 `request-compiler.js`。
- 总裁决：
  - 当前链路是“新主链外壳 + Pack 私有编译内核”的混合态，还不能算真正通用主链。
  - `request-compiler.js` 从本轮起正式定性为 `legacy bridge`，不是未来 Pack 正式能力。
  - Pack 可以提供声明式规则资产、来源合同、主题合同、validationPolicy、repairPolicy、runtimePolicy 和派生配置；不得再提供私有核心编译器。
  - 主链必须拥有完整通用编译能力：pack selection、request adaptation、scene/window 编译、generation/validation obligation 编译、admitted fact bridge、runtime policy 编译与 node card 输入编译。
  - “主链消费 Pack 规则资产”和“主链依赖 Pack 私有 JS 编译器”不是一回事；前者是目标，后者必须迁出。
- `request-compiler.js` 过渡边界：
  - 可暂留：旧输入兼容读取、旧 compiled 字段桥接、source authority summary 透传、旧产物诊断、旧测试夹具兼容。
  - 必须冻结：新增 packKind 编译规则、主题 / 受众 / 年段 / 属地 / 天气业务逻辑、required point 主判、repair route / budget、node execution profile、fallback / default 合同选择、prompt assembly 或 finisher 业务补写。
  - 必须迁出：`generationPlan`、`themeRecommendationPlan`、`sceneBundle`、`draftCheckContract` 选择、`compiledGenerationTaskPlan`、`effectiveRequiredPointObligationContract`、`restrictedPartialRepairContract`、`compiledPackContractBundle`、`compiledNodeExecutionProfileBundle`、admitted fact bridge、PackRuntimePolicy 编译。
- 分阶段路线：
  - 冻结阶段：标记 `legacyPackPrivateCompilerUsed=true`、`compilerOwnership=pack_legacy_bridge`、`compiledBundleOwner=pack_legacy_bridge`，并禁止新核心编译能力进入 `request-compiler.js`。
  - 主链接管阶段：新增或完善主链通用 Pack policy / request compiler，由主链读取 Pack 声明式资产并产出标准 `compiledPackContractBundle`。
  - Pack 降级阶段：Pack 只保留 JSON / policy / contract / source assets，`request-compiler.js` 仅作兼容桥。
  - 退役阶段：移除 pack root `request-compiler.js` 的隐式 fallback，manifest 不再允许声明核心 requestCompiler 能力。
- 给 Ampere 的后续拆分：
  - Task A：legacy bridge 诊断与冻结。
  - Task B：主链 Pack policy compiler 骨架。
  - Task C：generation / validation obligation 接管。
  - Task D：admitted fact bridge 通用化。
  - Task E：RNC / TR 停止读取 Pack 私有编译产物。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-request-compiler退役路线与主链Pack职责边界裁决-v1-task_127A-Verdo.md`

## task_130X / Verdo：主链模块收敛与 pack-policy-compiler 归属裁决

- 时间：2026-04-30
- 任务口径：只做主链模块归属裁决；不改实现、不切正式流量、不动 TR / checker / repair / finisher、不做 School 文案修复、不继续迁 generation obligation summary compile。
- 背景：
  - task_127A 已把 `packs/school-safety/request-compiler.js` 定性为 `legacy bridge`。
  - 主链已经开始接管 runtime policy summary compile，并新增 `modules/pack-policy-compiler/index.js`。
  - 新风险是主链模块开始变散，可能在移除 Pack 私有编译器的同时，又把主链自身做成松散顶层 compiler 集合。
- 当前确认：
  - `modules/pack-policy-compiler/index.js` 注册了 `policy_authority_load`、`pack_kind_core_summary_compile`、`runtime_policy_summary_compile`、`generation_obligation_summary_compile`、`fact_admission_summary_compile`、`compiler_diagnostics_and_authority_trace`。
  - 当前实际 active takeover 只有 `runtime_policy_summary_compile`。
  - `modules/pma-v2/index.js` 已从 `../pack-policy-compiler` 导入并转出 compiler API。
  - `modules/pack-runtime-policy.js` 直接调用 `compileRuntimePolicySummary()`。
  - `packs/school-safety/request-compiler.js` 读取 `getPackPolicyCompilerSkeletonSummary()` 用于 legacy bridge diagnostics。
- 总裁决：
  - `modules/pack-policy-compiler/` 不应长期作为独立顶层主链模块存在。
  - 它当前是 `migration_scaffold`，终局应并回 `modules/pma-v2/`，成为 PMA 请求期 Pack policy 编译能力的一组内部文件。
  - 主链能力应收敛在 `PMA-v2 / AC-v2 / RNC-v2 / TR-v2` 四个主模块内。
- 终局职责：
  - `PMA-v2`：请求归一、Pack 选择、request adaptation、fact admission snapshot、Pack policy 编译、packKind core summary、runtime policy summary、generation / validation obligation summary、admitted fact bridge summary、policy compile diagnostics。
  - `AC-v2`：消费 PMA policy envelope，组装 active context、对齐 generation / validation obligations 来源、组合 admittedFacts / factRequirements / deliveryDecision。
  - `RNC-v2`：消费 active context，投影 firstDraft / draftCheck / repair / finisher node cards。
  - `TR-v2`：只执行节点卡，不编译 Pack policy，不解释 School 业务语义。
  - `Pack`：只提供声明式规则资产、来源合同、主题合同、policy 与 source materials，不提供私有核心编译器。
- pack-policy-compiler 处理规则：
  - 短期可保留为迁移期承接层。
  - 后续新增编译职责应优先写入 `modules/pma-v2/`。
  - 迁移后 `modules/pack-policy-compiler/index.js` 只能作为兼容 re-export，最终可删除。
- 建议 PMA-v2 终局结构：
  - `compile-pack-policy.js`
  - `compile-pack-kind-core-summary.js`
  - `compile-runtime-policy-summary.js`
  - `compile-generation-obligation-summary.js`
  - `compile-validation-obligation-summary.js`
  - `compile-fact-admission-bridge-summary.js`
  - `build-policy-compile-diagnostics.js`
- 并回门槛：
  - P0 编译职责均可从 PMA-v2 入口调用。
  - legacy bridge 只剩兼容投影和旧测试读取。
  - diagnostics 可见 compiler owner、authority trace、legacy bridge hit、sourceRefs、missing policy reason。
  - 编译函数无 School 主题、学段、动作点、天气专用分支。
  - AC / RNC / TR 不直接 import `modules/pack-policy-compiler/`。
- 推荐顺序：
  - 先完成本结构裁决，再继续迁 generation obligation summary compile。
  - 后续 130A 应把 generation obligation summary compile 直接写入 `modules/pma-v2/compile-generation-obligation-summary.js`，`modules/pack-policy-compiler` 只做兼容导出。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-主链模块收敛与pack-policy-compiler归属裁决-v1-task_130X-Verdo.md`

## task_137X / Verdo：RNC 消费点切换审计与主链骨架读取裁决

- 时间：2026-04-30
- 任务口径：只做 RNC / handoff 消费点审计与切换裁决；不改运行时代码、不切正式流量、不动 TR / checker / repair / finisher 正式行为。
- 背景：
  - PMA-v2 已在 `managedRequest.requestContext` 中提供 `generationObligationSummary`、`validationObligationSummary`、`runtimePolicySummary`、`factAdmissionBridgeSummary`、`factAdmissionSourceSnapshot`、`expressionBoundarySummary`、`repairRestrictionSummary`、`executionProfileSummary` 与 `generationTaskPlanSkeleton`。
  - `generationTaskPlanSkeleton` 已能标识 `mainChainOwnedFields`、`derivedCompatibilityFields`、`legacyOnlyFieldsRemaining` 与 source trace。
  - 当前关键问题从“PMA-v2 有没有主链骨架”转为“RNC 是否仍直接消费 legacy artifact”。
- 当前确认：
  - `build-first-draft-card.js` 仍读取 `compiledPackContractBundle.compiledNodeExecutionProfileBundle.firstDraftProfile` 与 `compiledPackContractBundle.compiledGenerationTaskPlan`，其中 `packKind/theme/audience`、`outputContract`、`openingRequirement`、`closureRequirement` 可主链优先读取，但 `requiredActionSemantics` 仍缺 payload 级主链投影。
  - `build-draft-check-card.js` 仍读取 `draftCheckProfile`、`effectiveRequiredPointObligationContract`、`draftCheckContract.forbidden`、`formatRequirements` 与 expression boundary 完整合同；validation summary 只能支撑 source trace 和 shape 诊断，不能替代 checker 执行 payload。
  - `build-repair-card.js` 仍读取 `repairProfile`、`restrictedPartialRepairContract`、`themePatchProfile`、`coreActionSemanticLocks`、`themeScopedSharedRepairContracts` 与 production readiness；repairRestrictionSummary 可支撑 coverage 和 preserve flags，但不能替代 repair payload。
  - `build-finisher-card.js` 字段较少，适合第一阶段优先切主链 skeleton / summary 读取；但 finisherPolicy/readinessPolicy 完整对象仍需双读。
  - `build-runtime-execution-bundle.js` 仍以 `compiledPackContractBundle` 为所有 card builder 主输入，并在 active context 缺失时用 legacy bundle 构造 fallback。
  - `llm-handoff-builder.js` 仍会 resolve 或调用 active request compiler 重建 `compiledGenerationTaskPlan / compiledPackContractBundle`，并把 legacy artifacts 放入 `contextBrief`、`runtimeExecutionPlan` 和 `contractRuntimeSnapshot`。
- 总裁决：
  - RNC 第一阶段切换可以开始，但只能先做“主链骨架优先读取 + legacy artifact 可见 fallback + 字段级双读诊断”。
  - `summary_sufficient` 字段包括：packKind/theme/audience、outputContract、opening/closure、runtime policy summary、fact admission trace、expression/repair/execution profile 的诊断摘要。
  - `dual_read_needed` 字段包括：generation obligation payload、validation obligation payload、expression boundary 完整合同、repair restriction 完整合同、execution profile 完整对象、finisher/readiness policy 完整对象、promptAssemblyPolicy 完整对象。
  - `legacy_only_remaining` 字段包括：requiredActionSemantics、forbiddenRules/formatRequirements 完整规则数组、selectedScene fact role、themeScopedSharedRepairContracts 等当前无主链 payload 等价输入的字段。
  - summary 不能替代执行 payload；summary 负责证明来源和覆盖，payload 才能驱动 checker / repair / finisher。
- 第一阶段建议：
  - 优先改 `build-finisher-card.js` 与 `build-first-draft-card.js` 的低风险字段读取。
  - `build-draft-check-card.js` 与 `build-repair-card.js` 先做双读与 mismatch diagnostics，不直接替换执行 payload。
  - `build-runtime-execution-bundle.js` 先透传 PMA skeleton/summaries 给 card builder，保留 `compiledPackContractBundle` 入参。
  - `llm-handoff-builder.js` 应滞后于 card builder；第一阶段只增加 summaries diagnostics，不改变正式 prompt 输入。
- request-compiler 退出关键路径的剩余阻塞：
  - RNC 入参仍以 `compiledPackContractBundle` 为主。
  - action semantics、checker 执行合同、repair theme patch、shared repair、execution profile、finisher policy 仍缺 payload 级主链投影。
  - handoff 仍保留 requestCompiler bridge rebuild 逻辑。
- 给 Ampere 的后续重点：
  - 新增 RNC 可选输入 envelope：`generationTaskPlanSkeleton + summaries + activePackRuntimeContext`。
  - 给每张 card 增加字段级 `rncReadMode / fieldReadDiagnostics / legacyFallbackUsed / mismatchDiagnostics`。
  - 后续由 PMA / AC 补 `generationActionSemanticsProjection`、`validationObligationPayload`、`expressionBoundaryProjection`、`repairRestrictionProjection`、`executionProfileProjection`、`factRoleContractProjection`、`sharedRepairContractProjection`、`finisherPolicyProjection`。
- 给 Tracewatch 的复验重点：
  - RNC 主链骨架读取专项。
  - dual read 专项。
  - handoff 滞后切换专项。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-RNC消费点切换审计与主链骨架读取裁决-v1-task_137X-Verdo.md`

## task_143X / Verdo：运行期新主链业务侵入全盘审查裁决

- 时间：2026-05-01
- 任务口径：只做 PMA-v2 / AC-v2 / RNC-v2 / TR-v2 与桥接层的业务侵入审查和裁决；不改运行时代码、不切正式流量、不动 TR / checker / repair / finisher 正式行为。
- 总裁决：
  - v2 新链不能称为“完全通用主链”。
  - 当前应定性为：结构已通用，但仍有明显业务形状残留。
  - 主要问题不是 v2 核心大量写 School 业务语义，而是主链承接了 School 的字段形状、合同命名和上下文结构。
  - 明确业务侵入主要集中在 `modules/runtime-node-card-compiler/*` 旧桥接层；RNC-v2 / TR-v2 核心更接近通用执行结构。
- 三层判定：
  - 通用抽象：`generationObligations`、`validationObligations`、`runtimePolicySummary`、`deliveryDecision`、`promptMaterialPlan`、`repairPolicy`、`failurePolicy`、`generationTaskPlanSkeleton` 骨架能力。
  - 业务形状残留：`themeId`、`audienceMode`、`schoolContext`、`generationPlan.primaryTheme`、`sceneBundle.themeId`、`weatherAdmissionContract`、`compiledWeatherFact`。
  - 明确业务侵入：`dismissalStudentOralExpressionBoundaryContract`、`studentAudienceBoundaryContract`、`parentResponsibilityTransferAllowed`、`studentIsPrimaryActor`、`packKind === "dismissal_1m"` / `packKind !== "dismissal_1m"` gate。
- 关键确认：
  - `modules/pma-v2/build-request-adaptation.js`、`build-managed-request-v2.js` 仍把 `schoolContext` 作为受众 fallback，属 P0 业务形状残留。
  - `modules/pma-v2/build-strategy-envelope.js` 输出 `packKind/themeId/audienceMode/gradeBand`，其中 `gradeBand` 可来自 `schoolContext.gradeDetail`，属 P0/P1。
  - `modules/pma-v2/compile-expression-boundary-summary.js` 读取 `dismissalStudentOralExpressionBoundaryContract` 与 `studentAudienceBoundaryContract`，属 P0。
  - `modules/pma-v2/compile-repair-restriction-summary.js` 摘要 `studentIsPrimaryActor`、`parentResponsibilityTransferAllowed`，属 P0。
  - `modules/pma-v2/*fact*` 仍处理 `weatherAdmissionContract`、`compiledWeatherFact`、`weather_now`，属 P0/P1 专项 fact 桥残留。
  - `modules/runtime-node-card-compiler/*` 仍存在 `dismissal_1m` gate，并直接读取 School 表达边界与 repair 合同，属旧桥接层明确业务侵入。
  - `modules/rnc-v2/index.js` 与 `modules/tr-v2/*` 基本是通用结构，但 prompt/session payload 仍暴露 `themeId/audienceMode` 伪通用字段。
- P0 治理对象：
  - `schoolContext` 从 PMA-v2 主路径移出，由 Pack adapter 投影为通用 `audienceContext` / `domainContext`。
  - `themeId / audienceMode` 降级为 Pack projection，主链改用 `intentTargetRef / audienceTargetRef` 等中性 target object。
  - `dismissalStudentOralExpressionBoundaryContract` 改为通用 `expressionBoundaryContract`。
  - `studentAudienceBoundaryContract` 改为通用 `audienceBoundaryPolicy`。
  - `restrictedPartialRepairContract` 改为通用 `repairRestrictionPolicy`，学生/家长责任字段只留在 Pack-specific constraints。
  - `dismissal_1m` gate 改成 policy admission / profile mode gate。
  - `weather_now` 不得作为通用 fact admission 默认值。
- P1 / P2 治理对象：
  - P1：`packKind` 改为 `packVariantRef`，`runtimeStrategyEnvelope.gradeBand` 改为 Pack-projected audience attribute，`weatherAdmissionContract / compiledWeatherFact` 改为 admitted fact projection。
  - P2：`compiledPackContractBundle / compiledGenerationTaskPlan` 等 compatibility artifact 在 payload projection 完整后退场，`packKindAuthoritySummary` 后续改名。
- 给 Ampere 的下一步：
  - 先做 PMA-v2 去业务形状化，再扩大 RNC 字段切换。
  - 优先处理 selection target、audience target、domain context、expression boundary、repair restriction、fact admission projection。
  - TR-v2 后续把 `locked_contract.themeId/audienceMode` 改为 `lockedTargetRef / lockedAudienceRef`。
- 给 Tracewatch 的复验重点：
  - PMA-v2 是否仍读取 `rawInput.schoolContext`。
  - PMA summary 是否仍出现 School 合同名与学生/家长责任顶层字段。
  - fact admission 中 weather 专项字段是否只作为兼容诊断。
  - RNC 旧桥接层是否仍由 `dismissal_1m` gate 驱动。
  - TR-v2 prompt payload 是否仍把 `themeId/audienceMode` 当 locked contract 主字段。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-运行期新主链业务侵入全盘审查裁决-v1-task_143X-Verdo.md`

## task_146X / Verdo：llm-handoff-builder 关键路径残留职责与退场裁决

- 时间：2026-05-01
- 任务口径：只审计 `modules/tr/llm-handoff-builder.js` 当前在运行期中的关键路径残留职责；不改运行时代码、不切正式流量、不动 TR / checker / repair / finisher 正式行为、不新增 School 特判。
- 总裁决：
  - `llm-handoff-builder` 当前仍“部分是”关键路径必经点。
  - 它不应被视为长期 TR 核心模块，也不应继续新增职责。
  - 但当前正式 `orchestrator` 仍调用 `buildLlmHandoff()` 生成 sessionStore 中的 handoff，旧 checker / repair / finisher / router 仍读它生成的 `context_brief`、`expression_preferences`、`contractRuntimeSnapshot`、`runtimeExecutionPlan`、`pack_authoring_prompt`。
- 最难退的职责：
  - `contractRuntimeSnapshot + compiledGenerationTaskPlan 兼容暴露 + runtimeExecutionPlan` 这组三合一职责。
  - 原因是 `contractRuntimeSnapshot` 是旧 checker / repair / finisher / orchestrator 的共同读取入口；`compiledGenerationTaskPlan` 仍提供 payload 级动作点、事实准入、输出合同、repair 边界与 shared repair 材料；`runtimeExecutionPlan` 仍影响 first draft / repair 的执行阶段、timeout、maxTokens 与 repair budget。
- 当前仍承担的关键职责：
  - handoff 主对象组装。
  - `locked_core` 组装。
  - node card 装载并放入 snapshot / context。
  - `compiledGenerationTaskPlan` 解析、桥接与暴露。
  - `compiledPackContractBundle` / `compiledNodeExecutionProfileBundle` 暴露。
  - `runtimeExecutionPlan` 构建。
  - `pack_authoring_prompt` 构建。
  - `contractRuntimeSnapshot` 聚合。
  - main chain summary diagnostics 与 legacy artifact dependency diagnostics。
- 已可迁移职责：
  - node card 装载迁给 RNC / runtime execution bundle。
  - main chain summary diagnostics 迁给 RNC bundle summary 与 TR-v2 runtime diagnostics。
  - activePackRuntimeContext 注入迁给 RNC / TR-v2 入参。
  - first draft prompt contract 迁给 TR-v2 prompt contract、executable payload、model-facing message contract。
  - selection / audience / fact / policy summary 迁给 PMA-v2 / AC-v2 中性字段。
- 应尽快退场职责：
  - `buildPointSpecificDraftingGuidance()` 中按具体 School pointId / theme 生成提示。
  - `mapPackCompressionMode()` 中按 `dismissal_1m / weekly_5m` 给压缩模式。
  - `deriveRuntimeExecutionTier()` 中按 `dismissal_1m / weekly_5m / holiday_30m` 推导执行层级。
  - `buildFirstDraftNodeExecutionPlan()` / `buildRepairNodeExecutionPlan()` 中写死 timeout / maxTokens / repair patch 策略。
  - `pack_authoring_prompt` 作为 model-facing 材料主来源。
- 下一阶段路线：
  - 第一阶段：first draft 正式 payload 主读 TR-v2 prompt contract，`context_brief / pack_authoring_prompt / compiled_generation_task` 退为 diagnostics 或 legacy proxy。
  - 第二阶段：把 node cards、contractRuntimeSnapshot、mainChain diagnostics 拆到 RNC / snapshot builder。
  - 第三阶段：把 `runtimeExecutionPlan` 的 timeout / maxTokens / repair stage 改为 nodeRuntimePolicy / executionPolicy 消费。
  - 第四阶段：repair / finisher 从 handoff legacy fields 改到 repairCard / finisherCard / policy projection。
  - 第五阶段：`llm-handoff-builder` 降级为 compatibility snapshot only，最终退出正式关键路径。
- 给 Ampere 的实施拆分：
  - 146A：first draft 输入从 handoff 原料迁到 TR-v2。
  - 146B：contractRuntimeSnapshot 独立化。
  - 146C：runtimeExecutionPlan 策略化。
  - 146D：repair / finisher 消费迁移。
  - 146E：handoff builder 降级。
- 给 Tracewatch 的复验重点：
  - first draft 输入来源专项。
  - contractRuntimeSnapshot 生成来源专项。
  - runtimeExecutionPlan 策略来源专项。
  - repair / finisher 主读 repairCard / finisherCard / policy projection 专项。
  - legacy view 是否只保留 compatibility snapshot 专项。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-llm-handoff-builder关键路径残留职责与退场裁决-v1-task_146X-Verdo.md`

## task_150X / Verdo：运行期新主链最小闭环与迁移期临时构件退场裁决

- 时间：2026-05-01
- 任务口径：只做运行期新主链最小闭环与迁移期构件退场裁决；不改运行时代码、不切正式流量、不改 TR / checker / repair / finisher 正式行为。
- 总裁决：
  - 当前运行期新主链状态应判为：能力已齐，但外围临时构件过多。
  - 新链已经具备最小可独立闭环的主要能力：PMA-v2 有中性字段模型，AC-v2 能组装 runtimePlan，RNC-v2 能投影节点卡，TR-v2 已拥有首稿 prompt contract、executable payload、model-facing message contract，`contractRuntimeSnapshot` 已独立到 `modules/tr-v2/build-contract-runtime-snapshot.js`。
  - 但当前仍不是“足够短、足够清楚”的目标结构，因为 `generationTaskPlanSkeleton`、各类 summary、`compatibilityProjection`、`fieldModelTrace`、`readMode / mismatchDiagnostics`、`runtimeExecutionPlan policy bridge`、`residualDependencyPaths`、旧 `compiledGenerationTaskPlan / compiledPackContractBundle` 兼容暴露仍围绕主路径存在。
- 最小闭环定义：
  - `PMA-v2` 生成中性请求模型、Pack 选择、事实准入、policy / obligation / context 投影。
  - `AC-v2` 组装 `activeContextV2.runtimePlan`。
  - `RNC-v2` 投影 firstDraft / draftCheck / repair / finisher cards。
  - `TR-v2` 生成 prompt contract、executable payload、model-facing message，并执行节点。
  - `TR-v2 diagnostics` 输出运行诊断，不反向参与执行决策。
- 主路径必需对象：
  - `packVariantRef`、`intentTargetRef`、`audienceTargetRef`、`deliveryTargetRef`、`domainContext`、`audienceContext`。
  - `generationObligations`、`validationObligations`、`promptMaterialPlan`、`factRequirements`、`admittedFacts`。
  - `validationPolicy`、`repairPolicy`、`failurePolicy`、`latencyProfile`、`syncRepairPolicy`、`deliveryDecision`。
  - RNC-v2 四张节点卡，TR-v2 的 `promptContract`、`executablePromptPayload`、`modelMessageContract`。
- 长期观测对象：
  - `generationObligationSummary`、`validationObligationSummary`、`runtimePolicySummary`、`factAdmissionBridgeSummary` 可长期保留为来源证明和覆盖诊断，但不得作为执行 payload。
  - `fieldModelTrace` 可保留为小型观测，但必须避免携带完整 compatibilityProjection。
- 迁移期临时构件：
  - `generationTaskPlanSkeleton` 只作为迁移期对照索引，不应长期作为执行 plan。
  - `contractRuntimeSnapshot` 应拆成 `contractExecutionSnapshot` 与 `compatibilityDiagnosticsSnapshot`。
  - `runtimeExecutionPlan policy bridge` 必须由直接 policy 消费替代。
  - `readMode / mismatchDiagnostics / residualDependencyPaths` 只服务迁移期双读和差异诊断。
- 兼容残留对象：
  - `compatibilityProjection` 必须降为只读诊断，不能长期参与主路径选择。
  - `compiledGenerationTaskPlan / compiledPackContractBundle` 必须退出主路径。
- P0 退场对象：
  - `generationTaskPlanSkeleton`
  - `contractRuntimeSnapshot` 的 legacy artifact 容器部分
  - `runtimeExecutionPlan policy bridge`
  - `compatibilityProjection` 参与主路径选择
  - `readMode / mismatchDiagnostics` 进入长期 card schema
  - `compiledGenerationTaskPlan / compiledPackContractBundle`
- 退场顺序：
  - 阶段 1：summary 降级为 source trace / coverage / diagnostics，不作为 payload。
  - 阶段 2：拆分 snapshot，legacy artifacts 只在 compatibility diagnostics view。
  - 阶段 3：`compatibilityProjection` 不再参与主路径 fallback，`readMode / mismatchDiagnostics` 退到 debug / trace。
  - 阶段 4：删除或停用 `generationTaskPlanSkeleton`、`legacyTaskPlanComparisonSummary`、`runtimeExecutionPlan policy bridge`、`activePackRuntimeContext.requestCompilerSummary`、`llm-handoff-builder` 中的 compatibility snapshot 拼接职责。
- 给 Ampere 的最小实施清单：
  - AC-v2 不再以 `compiledPackContractBundle` 为 obligations / policy 主输入，改用 PMA-v2 通用 payload projection。
  - RNC-v2 card schema 只保留执行字段，`readMode / mismatchDiagnostics` 移到 diagnostics。
  - TR-v2 保持 `firstDraftInputPrimarySource = "tr_v2_prompt_contract_primary"`，确认 model-facing message 不读旧 handoff 原料主路径。
  - 拆分 `contractRuntimeSnapshot`。
  - `runtimeExecutionPlan policy bridge` 降级为迁移期兼容层，执行器直接消费 nodeRuntimePolicy / executionPolicy。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-运行期新主链最小闭环与迁移期临时构件退场裁决-v1-task_150X-Verdo.md`

## task_152X / Verdo：运行期新主链净化审查与原生闭环前置裁决

- 时间：2026-05-01
- 任务口径：只做运行期新主链净化审查与原生闭环前置裁决；不改运行时代码、不切正式流量、不改 TR / checker / repair / finisher 正式行为。
- 总裁决：
  - 当前不允许直接进入“不借老链能力的原生闭环实现阶段”。
  - 当前只允许进入“原生闭环前置净化实现阶段”。
  - 阻塞原因不是新链能力不足，而是正式主路径中仍存在 fallback、compatibilityProjection、legacy residual、双读诊断、重复 snapshot / summary / trace、旧业务字段投影，以及 `compiledGenerationTaskPlan / compiledPackContractBundle` 兼容依赖。
- 原生闭环准入标准：
  - AC-v2 不再从 `compiledPackContractBundle` 构造 `generationObligations / validationObligations / factRequirements`。
  - RNC-v2 不再接收或引用 `compiledPackContractBundle`。
  - TR-v2 prompt payload 不再输出 `themeId / audienceMode` 作为主字段。
  - `contractRuntimeSnapshot` 拆成执行快照和兼容诊断快照，legacy artifacts 不进入执行快照。
  - `runtimeExecutionPlan policy bridge` 不再作为执行参数来源。
  - `compatibilityProjection` 不再参与主路径选择。
  - `readMode / mismatchDiagnostics / residualDependencyPaths` 不进入正式 card / payload 主结构。
  - `llm-handoff-builder` 不再为 TR-v2 首稿合成输入。
- P0 必须删除或移出正式主路径：
  - `modules/active-context-v2/index.js` 中对 `compiledPackContractBundle` 的 fallback 构造。
  - `modules/rnc-v2/index.js` 中的 `compiledPackContractBundle` 入参与 `compiledGenerationTaskPlan` 输出合同 fallback。
  - `modules/pma-v2/build-neutral-context-projection.js` 中参与主路径选择的 `compatibilityProjection`。
  - `modules/runtime-node-card-compiler/*` 中的 `legacy_fallback`、`readMode`、`mismatchDiagnostics`、`compiledPackContractBundle` 主输入。
  - `modules/tr-v2/build-contract-runtime-snapshot.js` 中执行快照里的 legacy artifact 容器。
  - `modules/tr-v2/build-runtime-execution-plan-policy-bridge.js` 中的临时 policy bridge。
  - `modules/tr-v2/build-first-draft-prompt-payload.js` 中的 `locked_contract.themeId / audienceMode` 与 `task_objective.themeId / audienceMode` 主字段。
  - `modules/tr/llm-handoff-builder.js` 中为 TR-v2 首稿合成输入的职责。
- 禁止新增：
  - 新的 fallback、兼容回退、双读保底、缺失补猜。
  - 新的业务语义、业务字段、业务分支写入 PMA-v2 / AC-v2 / RNC-v2 / TR-v2。
  - 新的 `compiledGenerationTaskPlan / compiledPackContractBundle / compiledNodeExecutionProfileBundle` 正式主路径读取。
  - 新的 `legacy_* / *_fallback / compatibility_* / residual* / mismatch*` 执行字段。
  - 新的 `schoolContext / student_oral / parent_group / dismissal_1m / weekly_5m / holiday_30m` 主路径命名。
- 给 Ampere 的实施约束：
  - 不能再向 `modules/runtime-node-card-compiler/*`、`modules/tr/llm-handoff-builder.js`、`modules/tr-v2/build-runtime-execution-plan-policy-bridge.js` 增加桥接逻辑。
  - 不能把 `compatibilityProjection`、`readMode`、`mismatchDiagnostics`、`residualDependencyPaths` 留在执行 card / payload 主结构。
  - 不能以“先跑通业务场景”为理由让业务字段形状进入主链。
  - 第一顺序应先清 AC-v2 的 `compiledPackContractBundle` fallback，再清 RNC-v2 的 `compiledPackContractBundle` 入参，再拆 TR-v2 snapshot legacy 容器。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-运行期新主链净化审查与原生闭环前置裁决-v1-task_152X-Verdo.md`

## task_161X / Verdo：TR 旧链剩余职责最终删除裁决

- 时间：2026-05-01
- 任务口径：只做 TR 旧链剩余职责最终删除裁决；不改运行时代码、不切正式流量、不改 TR / checker / repair / finisher 正式行为。
- 总裁决：
  - TR-v2 当前还不能称为“唯一正式 TR 主题”，但已经具备继续让旧 TR 从正式关键路径退出一层的条件。
  - `modules/tr-v2/runtime-diagnostics.js`、`modules/tr-v2/build-contract-runtime-snapshot.js`、`modules/tr-v2/build-runtime-execution-plan-policy-bridge.js`、`modules/tr/llm-handoff-builder.js` 中，凡是让旧 TR、legacy artifact、Pack 私有 compiled artifact、旧 runtimeExecutionPlan 或 packKind 业务分支继续拥有正式解释权的字段与职责，必须进入删除队列。
  - 短暂保留只能放在显式 `legacyShadow` 或 `diagnostics.compatibility` 观测区，不能留在正式快照主体、正式诊断主体、执行 payload 或 policy 主路径。
- 四模块裁决：
  - `runtime-diagnostics.js`：正式诊断必须只解释 `runtimeExecutionBundleV2`；旧 `runtimeExecutionBundle` 只能进入 `legacyShadow`；删除顶层 `shadowComparable`、混合 `compareSummary.comparison`、顶层 `legacyPrimaryReadsUsed` 与旧 card 正式摘要。
  - `build-contract-runtime-snapshot.js`：正式 snapshot 主体不得再暴露 `compiledGenerationTaskPlan`、`compiledPackContractBundle`、`compiledNodeExecutionProfileBundle`、`packRuntimePolicy`、`packRuntimePolicyDiagnostics`、`legacyPackKindBusinessHintsUsed`、`legacyPackKindHintDiagnostics`、完整 `compatibilityProjection` 和完整 `fieldModelTrace`。
  - `build-runtime-execution-plan-policy-bridge.js`：必须删除执行来源角色；不得再用 `executionTier + packKind` 生成 stage shape，不得保留 `fallbackMode`、`legacyTargetTimeoutMs`、`legacyTargetMaxTokens`、`temporaryBridge` 与 `packKind === "holiday_30m"` 等业务分支。
  - `llm-handoff-builder.js`：可以继续退出一层；退出对象是首稿输入合成、snapshot 聚合、runtimeExecutionPlan 供给；不得再新增 TR-v2 能力、compiled artifact bridge、School 主题 / pointId / packKind 特判。
- 第一批删除清单：
  - `modules/tr-v2/runtime-diagnostics.js`
    - 正式诊断默认只读 `runtimeExecutionBundleV2`。
    - 旧 `runtimeExecutionBundle` 信息只进入 `legacyShadow`。
    - `oldPromptPayloadSummary`、`oldModelFacingPayloadSummary`、旧 card count、旧 prompt material source 只在 `legacyShadow.compareSummary`。
    - 顶层不再有 `shadowComparable` 和混合 `compareSummary.comparison`。
  - `modules/tr-v2/build-contract-runtime-snapshot.js`
    - 正式主体不再暴露 legacy 容器字段。
    - legacy 信息如需暂留，只能进入显式 `compatibility` 或 `legacy` 区，并且只允许 presence / source path / count，不允许完整对象。
    - 主体保留 TR-v2 refs、context、cards、first draft input view 与小型 source trace。
- TR-v2 距离唯一正式 TR 主题还差四步：
  - 正式诊断与正式 snapshot 净化。
  - runtimeExecutionPlan policy bridge 退出执行来源。
  - llm-handoff-builder 退出 TR-v2 输入合成。
  - 旧 TR 业务语义残留删除。
- 禁止新增：
  - fallback、bridge、dual-read、temporary wrapper。
  - 把 bridge / snapshot / diagnostics 壳包装成长期结构。
  - 把 legacy 字段换名后继续放在正式主体。
  - 把 School 业务特判、packKind 特判、pointId 特判留在未来主链方案。
  - 让 `legacyShadow` 参与正式状态、正式通过、正式失败、正式路由判断。
- 正式文档：
  - `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-TR旧链剩余职责最终删除裁决-v1-task_161X-Verdo.md`
