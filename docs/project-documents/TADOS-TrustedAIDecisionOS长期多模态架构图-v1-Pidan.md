# TAD OS / Trusted AI Decision OS 长期多模态架构图 v1

## 一、这份文档要回答什么

这份文档回答一个根问题：

`TAD OS` 如果全名是 `Trusted AI Decision OS`，那么它最终应该是什么产品，而不应该只是什么产品。

正式结论如下：

- `TAD OS` 不能只停留在“可信文本生成链”
- `TAD OS` 的长期目标应该是：
  **一个面向多模态 AI 输出与执行的可信决策操作系统**
- 文本只是第一条验证链，不是平台边界

---

## 二、产品本质定义

`Trusted AI Decision OS` 的核心，不是“AI 能写一段更好的话”。

它真正要解决的是：

- 请求如何被正确理解
- 事实如何被准入
- 策略如何被选择
- 业务边界如何被编译
- 不同节点如何被约束执行
- 输出如何被验证、审计、追溯

所以它的真正核心是：

**可信决策 + 受控执行 + 可验证输出**

这个能力天然不只适用于文本，也适用于图片、音频、视频、表格、页面和 Agent 动作。

---

## 三、长期产品分层

```mermaid
flowchart TD
    A["用户请求 / API / 前端操作"] --> B["身份与工作空间\nTenant / Workspace / Project"]
    B --> C["DKB / Domain Knowledge Base\n知识、来源、证据、版本"]
    C --> D["PMA / Preferred Module Adaptor\n解析、策略判断、事实准入"]
    D --> E["Pack Compiler\n业务合同编译层"]
    E --> F["RNC / Runtime Node Compiler\n运行期节点卡编译器"]
    F --> G["TR / Trusted Runtime\n加载与执行"]
    G --> H["结果、诊断、审计、发布"]

    G --> G1["Text Runtime"]
    G --> G2["Image Runtime"]
    G --> G3["Audio Runtime"]
    G --> G4["Video Runtime"]
    G --> G5["UI Runtime"]
    G --> G6["Agent Runtime"]
```

---

## 四、每一层到底负责什么

### 1. DKB：知识与证据层

负责：

- 导入业务材料
- 切片、索引、embedding、检索
- 建立 source registry / evidence registry
- 管理版本、重复导入、来源追踪

它不负责：

- 请求期业务判断
- 节点执行
- 最终模态输出

它的价值是：

**给后续所有决策层提供可追溯知识底座。**

---

### 2. PMA：解析与策略判断层

负责：

- 解析用户请求
- 解析地区、受众、年段、时段
- 触发动态事实查询
- 做事实准入判断
- 选择 pack / packKind / theme / audienceMode
- 形成运行期策略包

建议它固定输出：

- `factAdmissionSnapshot`
- `runtimeStrategyEnvelope`
- `packSelectionDecision`
- `themeDecision`
- `audienceDecision`

它不负责：

- 写 prompt
- 写业务规则
- 直接给模型最终长输入

它的价值是：

**决定“做什么”。**

---

### 3. Pack Compiler：业务合同层

负责：

- 基于 PMA 的策略判断结果，编译业务合同
- 形成主题、年段、事实、repair、finisher、失败策略等正式合同

建议它固定输出：

- `compiledPackContractBundle`
- `compiledGenerationTaskPlan`
- `draftCheckContract`
- `productionFinisherPolicy`
- `productionReadinessPolicy`

它不负责：

- 运行节点
- 现场补业务判断

它的价值是：

**决定“业务上必须遵守什么”。**

---

### 4. RNC：运行期节点卡编译器

这是长期最关键的新层。

负责：

- 消费 PMA 的策略包和 Pack 合同
- 把大而全的合同压成各节点最小输入卡
- 做投影、裁剪、归并、继承展开

建议它固定输出：

- `firstDraftCard`
- `draftCheckCard`
- `repairCard`
- `finisherCard`
- `deliveryCard`
- `runtimeExecutionBundle`

它不能做：

- 新增业务判断
- 重新决定 theme / weather / grade / audience
- 写死某个业务的具体句子

它的价值是：

**决定“每个节点该看到什么”。**

---

### 5. TR：加载与执行层

负责：

- 加载 Pack 产物
- 加载节点卡
- 按顺序运行节点
- 维护执行状态
- 产出通用诊断、通用日志、通用审计

TR 的本质不是业务决策器，而是：

**一个可信的运行容器。**

它可以做：

- 加载 prompt
- 加载 guardrail
- 加载注意事项
- 执行 first_draft / check / repair / finisher

但它不能做：

- 重新判断 weather 是否重要
- 重新判断某个年段该怎么表达
- 重新判断 School 某个主题该怎么写
- 因为上游没给够，就在 TR 里现场拼业务判断

它的价值是：

**把节点跑起来。**

---

## 五、为什么这套架构天然支持多模态

因为对 `TAD OS` 来说，多模态的差异，主要不在上游决策层，而在执行节点层。

也就是说：

- `DKB / PMA / Pack Compiler / RNC / Audit` 这些层，大部分可以共用
- 真正按模态分化的，是 `TR` 下挂的 runtime node executor

例如：

### 文本链
- `text_first_draft`
- `text_check`
- `text_repair`
- `text_finisher`

### 图片链
- `image_plan`
- `image_generate`
- `image_check`
- `image_repair`

### 音频链
- `speech_script`
- `tts_render`
- `speech_check`

### 视频链
- `storyboard_plan`
- `shot_script`
- `video_render`
- `video_check`

### UI 链
- `ui_plan`
- `component_generate`
- `ui_audit`
- `ui_fix`

### Agent 链
- `action_plan`
- `tool_execution`
- `result_check`
- `rollback_or_repair`

这就是为什么平台名里有 `AI Decision OS` 时，产品边界就天然不该只停留在文本。

---

## 六、长期对象模型

为了支持多模态，建议长期固定这些中性对象：

### 上游共用对象
- `factAdmissionSnapshot`
- `runtimeStrategyEnvelope`
- `compiledPackContractBundle`
- `runtimeExecutionBundle`
- `evidenceRegistry`
- `validationRun`
- `deliveryCandidate`

### 节点级对象
- `firstDraftCard`
- `draftCheckCard`
- `repairCard`
- `finisherCard`
- `deliveryCard`

### 模态级对象
- `textOutputContract`
- `imageOutputContract`
- `audioOutputContract`
- `videoOutputContract`
- `uiOutputContract`
- `agentActionContract`

关键原则：

**对象名尽量中性，业务语义留在 Pack，模态差异留在节点执行器。**

---

## 七、产品演进路线

### 阶段 1：可信文本链

当前阶段。

目标：

- 把文本主链彻底理顺
- 完成 PMA / Pack Compiler / RNC / TR 的清晰分工
- 先让 `dismissal_1m` 成为第一条标准链样板

产出：

- 文本标准链
- 节点卡模型
- 单一 obligation 主链
- 单一 admitted fact 主链

### 阶段 2：多模态运行时扩展

目标：

- 在不改变上游决策架构的前提下，新增 image / audio / UI 等 runtime
- 让一个 Pack 不只定义文本规则，也能定义多模态输出规则

产出：

- 多模态 Pack 合同
- 多模态节点卡
- 多模态 runtime executor

### 阶段 3：可信 Agent 执行

目标：

- AI 不只生成内容，还能执行动作
- 动作也要服从同样的事实、策略、边界和审计

产出：

- `agentActionContract`
- `toolExecutionCard`
- 执行回滚与审计机制

### 阶段 4：平台化控制台

目标：

- 支持租户、账号、工作空间、项目
- 支持多业务、多 Pack、多模态、多团队协作

产出：

- TAD OS Console
- TAD OS Studio
- Runtime Playground
- Admin Center

---

## 八、和当前项目状态的关系

当前项目离这个长期架构还有距离，但方向已经能看清。

### 已经开始形成的层
- `DKB`：已经最接近长期产品形态
- `PMA`：已经有入口，但还不够完整
- `Pack Compiler`：已经存在，但业务边界和单一真相源还没完全锁死
- `TR`：能力很强，但历史上承载了太多业务语义

### 当前最大缺口
- 缺正式 `RNC / 运行期节点卡编译器`
- 缺运行期统一对象边界
- 缺从文本标准链到多模态标准链的抽象过渡

也就是说：

**当前最重要的，不是立刻做多模态，而是先把文本标准链跑成平台样板。**

---

## 九、平台长期判断

如果 `TAD OS` 未来要名副其实，它至少要满足下面这 4 条：

- 不依赖某一个具体业务
- 不依赖某一种具体模态
- 不依赖某一个具体模型
- 核心价值在可信决策与受控执行，而不是单次生成结果

所以我对产品的正式定义是：

**TAD OS = 一个面向多模态 AI 输出与执行的可信决策操作系统。**

当前的 `School Safety` 只是第一条验证 Pack；
当前的文本链只是第一条验证 runtime。

它们很重要，但都不是平台边界本身。

---

## 十、当前最该做的事

在真正扩多模态之前，当前阶段最该做的是：

1. 把文本主链标准化
2. 把 PMA、Pack Compiler、RNC、TR 四层边界彻底立住
3. 让 `dismissal_1m` 成为第一条可复制的标准样板链
4. 再从这个样板往 `weekly_5m / holiday_30m` 扩
5. 最后才接 image / audio / UI / agent runtime

也就是说，长期边界要看得远，但近期动作仍然要很克制。

不能因为看到了多模态未来，就在当前文本主链还没稳定时过早摊大。

---

## 十一、一句话总结

`Trusted AI Decision OS` 最终不该只是一个更会写文案的系统，
而应该是一个让 AI 在文本、图片、音频、视频、界面和动作执行中，都能先做可信决策、再做受控执行、最后给出可验证结果的多模态操作系统。
