# DKB 接入说明：Obsidian + RAG + PRD 视角

## 目的

这份说明用于统一 DKB 的设计口径，避免后续把 `source-materials`、`manual-rules`、`knowledge/rule-library`、PRD 文档和运行时 Pack 合同混成一层。

当前 School 业务里的 `packs/school-safety-v2/source-materials/1530/` 已经具备了 DKB 的原始输入源属性，但它更准确的定位是 **DKB 的 source layer**，不是完整 DKB。

## DKB 的推荐分层

结合既定方向，DKB 建议拆成四层：

### 1. Source Layer：原始输入源层

职责：

- 存放原始资料
- 保留来源与权威等级
- 支持追溯、复核、重新抽取

当前对应：

- `packs/school-safety-v2/source-materials/1530/raw/docs/`
- `packs/school-safety-v2/source-materials/1530/raw/images/`
- `packs/school-safety-v2/source-materials/1530/manifests/source-manifest.v1.json`
- `packs/school-safety-v2/source-materials/1530/notes/source-authority-policy.md`

这一层最接近你原来设想中的 **Obsidian 原始资料仓**。

### 2. Knowledge Layer：归一化知识层

职责：

- 将原始资料拆成结构化知识项
- 建立主题、时段、学段、属地、季节、优先级等索引
- 支持 RAG 检索和规则提炼

建议承载内容：

- `pack_kind_rule`
- `grade_rule`
- `theme_rule`
- `weather_rule`
- `locality_rule`
- `audience_mode_rule`
- `compliance_redline`
- `activity_window_rule`

建议落点：

- `packs/school-safety-v2/knowledge/rule-library/`

这一层对应你设想中的 **RAG 可检索知识层**。

### 3. Product Layer：PRD / 业务合同层

职责：

- 说明这批知识如何转化为产品能力
- 明确哪些规则进入 PMA / DPF / TR / draft-check
- 明确哪些规则暂不进入正文生成，只保留为治理规则

建议承载内容：

- 1530 PackKind 位形定义
- `tagCount` 在不同 `packKind` 下的解释
- 学生宣讲 / 家长群同步 / 混合稿的产品模式
- 属地、天气、专项活动如何进入推荐与验收

建议落点：

- `docs/project-documents/`
- `packs/school-safety-v2/manual-rules/`
- `modules/pde/`

这一层对应你设想中的 **PRD + 规则编译合同层**。

### 4. Runtime Layer：运行时消费层

职责：

- 消费已确认规则
- 驱动推荐、编译、生成、验收

当前会消费这里的模块：

- `PMA`
- `DPF`
- `TR`
- `draft-check`

建议落点：

- `packs/school-safety-v2/profiles/`
- `packs/school-safety-v2/prompts/`
- `packs/school-safety-v2/build-strategies/`

## Obsidian + RAG + PRD 在 TAD OS 里的对应关系

### Obsidian

更适合承载：

- 原始政策文档
- 专家分析
- 标杆案例
- 业务调研记录
- 人工整理笔记

在 TAD OS 里的对应位置，是 DKB 的 **Source Layer** 与一部分 **Product Layer** 的前置材料池。

也就是说：

- Obsidian 不是运行时规则本体
- Obsidian 是 DKB 的上游知识组织工具

### RAG

更适合承载：

- 对 Obsidian / 原始材料做切片、索引、召回
- 为 Verdo / PDE / DPF 提供规则检索、证据检索、候选知识项

在 TAD OS 里的对应位置，是 DKB 的 **Knowledge Layer**。

也就是说：

- RAG 不直接决定运行时主题
- RAG 负责把“可用知识”召回给规则整理与建包环节

### PRD

更适合承载：

- 产品边界
- 业务目标
- 交付口径
- 哪些知识进入运行时，哪些只作背景

在 TAD OS 里的对应位置，是 **Product Layer**。

也就是说：

- PRD 决定“知识怎样变成产品规则”
- PRD 不是知识源本身，也不是运行时正文模板

## 对 School 业务当前阶段的直接建议

### 当前这批 1530 材料应如何使用

1. `source-materials/1530/` 作为 DKB 原始输入源保留
2. Verdo 基于这批材料提炼结构化规则
3. 提炼后的机器规则进入 `manual-rules/` 或 `knowledge/rule-library/`
4. PDE / DPF 再把这些规则编成 Pack 策略和运行时合同

### 当前不要做的事

1. 不要把原始 1530 纲要直接塞进 Prompt
2. 不要让 RAG 直接参与请求期主题裁决
3. 不要把 Obsidian 笔记直接当成强校验规则
4. 不要让 DKB 直接替代 PMA / DPF / TR 的职责

## 一个简化的链路图

`Obsidian/原始资料 -> DKB Source Layer -> RAG/结构化提炼 -> DKB Knowledge Layer -> PRD/PDE/DPF 编译 -> Pack Runtime Contract -> PMA/TR/draft-check`

## 一句话口径

当前 `source-materials/1530/` 可以视为 **DKB 的第一批 School 业务输入源**；
但完整 DKB 仍应由：

- 原始资料组织层（Obsidian / source layer）
- 结构化知识检索层（RAG / knowledge layer）
- 产品规则定义层（PRD / product layer）

三者共同组成。
