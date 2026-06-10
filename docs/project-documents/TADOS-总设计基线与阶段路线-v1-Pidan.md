# TAD OS 总设计基线与阶段路线 v1

作者：Pidan  
时间：2026-04-21

## 1. 文档目的

这份文档用于固定 `TAD OS` 的产品定义、架构原则、分层职责、阶段路线与验收基线。

它是后续判断“什么该做、什么不该做、什么应该先做”的上位设计文档。

## 2. 产品定义

`TAD OS` 的目标不是做某一个行业的规则项目，而是做一条**可信内容生成主链**，让 AI 输出更专业、更准确、更可信。

它解决的问题不是：

- 只为 School 业务写更多规则；
- 只靠提示词补丁追坏例；
- 只靠人工维护一堆固定模板。

它真正要形成的是：

- 领域知识进入系统；
- 系统抽取规则、风险、场景、受众和表达约束；
- 系统生成可运行 Pack；
- 请求期自动匹配 Pack；
- 运行期在可信边界内执行、检查、修补、交付；
- 失败样本再回到系统形成下一轮能力。

## 3. 核心对象定义

### 3.1 DKB

`DKB` 是领域知识原料层，负责：

- 领域资料；
- 专家经验；
- 历史案例；
- 失败样本；
- 证据和来源管理。

它不是运行时答案库。

### 3.2 PDE

`PDE` 是决策层，负责：

- 主题识别；
- 风险抽取；
- 受众边界抽取；
- 规则候选抽取；
- repair / failure / eval 合同草案生成。

它不是人工写死默认行业逻辑的地方。

### 3.3 DPF

`DPF` 是工厂层，负责：

- 把决策草案编译成 Pack；
- 生成 manifest、requestAdapter、requestCompiler；
- 生成 policy profile、repair contract、eval cases；
- 输出主链可读的编译产物。

### 3.4 PMA

`PMA` 是请求期匹配与适配层，负责：

- 接收请求；
- 选择 active pack；
- 调用 adapter / compiler；
- 生成主链可消费的 `packRuntime`。

它不负责解释具体业务语义。

### 3.5 TR

`TR` 是可信运行层，负责：

- 组装执行请求；
- 调用模型；
- 校验草稿；
- 修补缺口；
- 显式失败或受限返回；
- 输出审计轨迹。

它不负责猜业务主题，不负责补默认业务句。

### 3.6 Pack

`Pack` 是业务能力容器，负责：

- 业务主题；
- 业务事实；
- 业务表达；
- 业务修补合同；
- 业务失败条件；
- 业务评测样例。

`School Safety` 只是当前一个 Pack。

## 4. 设计总原则

### 4.1 主链机制化

主链只负责：

- 通用机制；
- 合同消费；
- 可信执行；
- 审计和评测。

主链不负责：

- 默认行业主题；
- 默认业务样例；
- 默认补句；
- 默认修补骨架。

### 4.2 Pack-neutral

`modules/*` 必须保持 `pack-neutral`。

任何业务主题、shared 点语义、具体表达句式，都不得写回主链。

### 4.3 合同先于猜测

主链只能读取 Pack 已声明、已编译、已归一的合同。

如果合同不足：

- 可以显式失败；
- 可以受限返回；
- 不可以猜一个“最像默认业务”的结果继续跑。

### 4.4 建包期与请求期分离

建包期能力：

- `DKB`
- `PDE`
- `DPF`
- `DKB Workbench`
- `Embedding / RAG`

请求期能力：

- `PMA`
- `TR`
- `Pack Runtime`

`Embedding / RAG` 不得直接成为请求期默认兜底。

### 4.5 试点不等于系统

`School Safety` 是试点，不是系统定义者。

任何为了 School 临时加的默认逻辑，如果会污染主链，都应该被拒绝。

## 5. 当前系统必须稳定的五条边界

### 5.1 主链边界

- 不读 `packs/school-safety/*` 原始实现路径；
- 不读原始业务 prompt 资产做默认逻辑；
- 不在 `repair` 中使用默认业务样例与默认补句。

### 5.2 Pack 合同边界

Pack 必须提供：

- 主题合同；
- 受众合同；
- 事实合同；
- repair 合同；
- failure 合同；
- 模型槽声明；
- eval 合同。

### 5.3 模型槽边界

正式模型必须进入正式槽位，例如：

- `tr.first_draft`
- `tr.repair`

不能长期依赖测试覆盖。

### 5.4 知识工作台边界

`Obsidian + Embedding + RAG + PRD` 只服务建包期。

它的输出应该是：

- `PDE Input Contract`
- `Pack PRD Draft`
- `Eval Case Draft`

不应该是请求期 prompt 片段。

### 5.5 验收边界

后续验收不优先看“哪一句好了”，而优先看：

- 错误为什么能发生；
- 错误来自哪一层；
- 主链是否还允许默认回退；
- 合同缺失时系统是否还在猜答案；
- 这次改动是否能防止其他业务重演。

## 6. 当前缺口判断

### 6.1 已有实质进展

- `PMA / TR` 主链去 School 路径依赖已有进展；
- 主链宪法和 Pack 合同已建立；
- DKB v1 最小闭环已建立；
- School 试点问题已从“坏句”推进到“默认回退机制治理”。

### 6.2 还缺的核心能力

- `PDE Input Contract` 正式化；
- `PDE` 抽取逻辑正式化；
- `DPF` 编译桥接标准化；
- Pack Evaluation 自动化；
- 失败样本回流机制；
- 第二个非 School Pack 验证。

## 7. 阶段路线

### 阶段 A：主链去业务化

目标：

- 清主链默认业务主题；
- 清默认样例；
- 清默认补句；
- 固化正式模型槽。

### 阶段 B：Pack 合同硬化

目标：

- 主题、受众、事实、repair、failure、eval 合同齐备；
- 主链只读合同和编译产物。

### 阶段 C：DKB / PDE / DPF MVP

目标：

- 用 `Obsidian + Embedding + RAG + PRD` 跑通 `DKB v1`；
- 定义 `PDE Input Contract`；
- 让 `DPF` 接收结构化输入生成 Pack 草案。

### 阶段 D：School 单场景打穿

目标：

- 只选一个高频、可验收、风险可控场景；
- 用真实样例跑通最小交付；
- 不以扩大 School 规则仓库为目标。

### 阶段 E：第二个非 School Pack 验证

目标：

- 用另一个领域验证主链是否真的中性；
- 如果换领域还要改主链，说明架构没过。

## 8. TAD DKB Workbench v1 定位

它不是通用笔记产品。

它应该是一个面向建包期的知识工作台，服务：

- 知识导入；
- 规则候选整理；
- 失败样本聚类；
- 证据追溯；
- `PDE Input Contract` 生成；
- `Pack PRD Draft` 生成。

短期兼容 `Obsidian Vault`，长期可以逐步形成自己的知识工作台。

## 9. 工作方式基线

从现在开始，所有任务都必须先回答：

1. 这是主链机制问题，还是 Pack 内容问题？
2. 它属于 `DKB / PDE / DPF / PMA / TR / Pack` 哪一层？
3. 它是否违反 `pack-neutral`？
4. 它能否防止其他业务以后重复踩同类问题？

答不清楚，不进入实现。

## 10. 当前不应该做的事

- 不继续围着坏句追补丁；
- 不继续把 School 当系统主语；
- 不让 `Embedding / RAG` 直接进入请求期生成链；
- 不急着做完整 Obsidian 替代品；
- 不把知识工作台做成泛用笔记软件；
- 不在主链里继续增加业务兜底。

## 11. 当前应该做的事

- 用架构边界压住实现；
- 用 Pack 合同约束运行时；
- 用 DKB / PDE / DPF 路线替代人工一条条补规则；
- 用单场景试点验证交付能力；
- 用第二个业务域验证系统中性。

## 12. 文档关系

这份文档是总设计基线。

配套上位图谱文档：

- `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-核心架构图谱与数据流基线-v1-Pidan.md`

配套治理与合同文档：

- `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-主链宪法-v1-Adrian.md`
- `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Pack-Contract-v1-Adrian.md`

配套 DKB 文档：

- `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-DKBv1-Kepler建包期知识链MVP-v1-task_034-Kepler.md`

## 13. 生效口径

自本文件起，`TAD OS` 的判断口径明确如下：

- `TAD OS` 是可信内容生成主链；
- School 是试点 Pack，不是系统定义；
- 主链按机制平台治理；
- Pack 按业务容器治理；
- 知识工作台按建包期能力治理；
- 任何实现都不得偏离上述路线。
