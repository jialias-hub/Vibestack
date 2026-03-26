# VibeStack 后端调用链与职责边界说明

更新时间：2026-03-26

## 一、文档目的

这份文档不是为了描述“理想架构”，而是为了收口 **当前真实可运行架构**，解决团队协作中的几个高频混乱点：

- 后端 workflow、前端 `mcp-server`、Python NLP 插件之间的边界不清
- 同一份语义结果在多个位置出现，开发时不知道该看哪一个
- 运行态经常出现“代码改了，但服务还在跑旧进程”的误判
- 前端、后端、测试线程对“主链路”的理解不一致

本文件的目标只有 4 个：

1. 明确 **唯一主业务链路**
2. 明确 **provider / bridge / workflow** 三层职责
3. 明确 **语义真相源对象**
4. 给后续收口、重整、回归验证提供统一口径

---

## 二、当前架构的真实分层

当前 VibeStack 不是单体后端，也不是标准前后端二层，而是由 4 个层次共同组成：

### 1. 接入层

负责接收用户请求、转发请求、返回页面结果。

- WebUI 页面：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/web-ui/app/page.js`
- WebUI 代理：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/web-ui/app/api/vibestack/route.js`
- 主后端入口：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/server.js`

### 2. 工作流层

负责把一次需求处理拆成固定阶段，并控制调用顺序。

- 工作流总编排：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/entrepreneur-stack-workflow.js`
- 输入理解：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/input-semantic-module.js`
- 语义填充：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/semantic-fill-engine.js`
- 追问：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/clarification-engine.js`
- 排序：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/filter-ranking-module.js`
- 评分汇总：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/scoring-evaluator-module.js`
- 组合建议：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/stack-composer-module.js`
- 反馈建议：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/feedback-rag-module.js`

### 3. Bridge / Provider 层

负责把 workflow 的语义或推荐诉求，桥接到具体能力提供者。

- backend -> provider 桥：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/bridges/legacy-llm.js`
- provider JS 能力层：
  - `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/llm-service.js`
  - `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/nlp-service.js`
  - `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/recommend-service.js`
  - `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/refine-service.js`

### 4. 独立语义服务层

当前主要是 Python NLP 插件，用于提供 `Transformers + 规则兜底` 的结构化语义能力。

- NLP 插件：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/nlp_plugin/app.py`

---

## 三、唯一主业务链路

从现在开始，团队内部统一按下面这条链路理解主流程：

```mermaid
flowchart TD
    A["WebUI / Frontend"] --> B["POST /api/v2/entrepreneur-stack"]
    B --> C["entrepreneur-stack-workflow.js"]
    C --> D["input-semantic-module.js"]
    D --> E["semantic-fill-engine.js"]
    D --> F["clarification-engine.js"]
    C --> G["filter-ranking-module.js"]
    C --> H["scoring-evaluator-module.js"]
    C --> I["stack-composer-module.js"]
    C --> J["feedback-rag-module.js"]
    E --> K["legacy-llm.js"]
    G --> K
    K --> L["frontend/mcp-server/lib/*.js"]
    L --> M["nlp_plugin/app.py（可选 provider）"]
```

### 这条图的核心解释

- **真正的主链路在 backend workflow**
- `legacy-llm.js` 不是主流程本身，而是桥接层
- `frontend/mcp-server/lib/*` 不是业务工作流，而是能力提供层
- `nlp_plugin/app.py` 不是业务编排器，而是独立 provider

### 团队口径统一

从现在开始，不再说：

- “主链路在 mcp-server”
- “前端 NLP 层是第二套主系统”
- “plugin 是推荐主逻辑”

统一说法应该是：

- **主业务链路在 backend workflow**
- **provider 层只负责提供语义 / rerank / prompt 等能力**
- **plugin 是 provider 的一种实现，不是工作流本身**

---

## 四、职责边界定义

这是当前最重要的收口内容。

### 1. `server.js` 的职责

负责：

- 暴露 HTTP API
- 做路由转发
- 返回统一响应

不负责：

- 语义理解细节
- 场景判定
- 排序权重计算
- 组合建议逻辑

### 2. `entrepreneur-stack-workflow.js` 的职责

负责：

- 串起一次完整需求处理
- 保证模块执行顺序正确
- 合并最终结果
- 返回 `modules` 结构

不负责：

- 直接做 NLP 解析
- 直接做 provider 调用细节
- 直接维护场景规则

### 3. `input-semantic-module.js` 的职责

负责：

- 将原始需求转成“可供 workflow 消费的输入语义状态”
- 调 refine
- 调 semantic fill
- 调 clarification
- 形成统一的 `inputSemantic`

不负责：

- 最终项目排序
- 最终组合建议

### 4. `semantic-fill-engine.js` 的职责

负责：

- 生成统一结构化语义对象
- 合并规则结果与 LLM / provider 结果
- 把澄清答案映射回结构化槽位

不负责：

- 自己决定最终推荐项目
- 自己做最终组合选型

### 5. `clarification-engine.js` 的职责

负责：

- 基于 `semanticFill` 和场景规则决定是否追问
- 生成问题目录和优先级

不负责：

- 直接改排序分数
- 直接改组合结果

### 6. `filter-ranking-module.js` 的职责

负责：

- 调推荐服务做候选召回和初步排序
- 把 `semanticFill` 注入推荐服务
- 对返回结果做 workflow 层标准化包装

不负责：

- 定义语义真相源
- 解释组合缺口

### 7. `scoring-evaluator-module.js` 的职责

负责：

- 汇总候选项目分数
- 输出评分概览
- 暴露调试指标，如 `semanticBoostAverage`

不负责：

- 重新理解用户意图
- 决定下一步追问

### 8. `stack-composer-module.js` 的职责

负责：

- 根据推荐结果与 `semanticFill` 输出组合解释
- 输出 `compositionIntent`
- 输出场景化 `nextGaps`

不负责：

- 做语义识别
- 代替排序层做意图纠偏

### 9. `feedback-rag-module.js` 的职责

负责：

- 给下一轮补问和反馈建议
- 暴露后续改进方向

不负责：

- 真正的在线学习
- 动态调参闭环

### 10. `legacy-llm.js` 的职责

负责：

- 作为 backend 调用 provider 层的桥
- 屏蔽 provider 实现差异

不负责：

- 自己维护业务规则
- 自己变成第二套 workflow

### 11. `frontend/mcp-server/lib/*` 的职责

负责：

- 作为能力层实现：
  - query parsing
  - semantic fill assist
  - repository rerank
  - prompt generation
  - recommendation bridge

不负责：

- 定义 backend 工作流顺序
- 持有业务主编排职责

### 12. `nlp_plugin/app.py` 的职责

负责：

- 提供 provider 形式的结构化语义输出
- 承担 `Transformers + 规则兜底`

不负责：

- 持有全局业务主链路
- 决定最终 API 输出结构

---

## 五、语义真相源统一定义

这是当前最需要统一的地方。

### 1. 唯一语义真相源

从现在开始，workflow 内唯一标准语义对象统一定义为：

- `modules.inputSemantic.semanticFill`

也就是说：

- 排序层应以它为输入来源
- 组合层应以它为输入来源
- 前端展示应优先以它为输入来源
- 回归验证也应优先看它

### 2. 其它相关对象的角色

#### `parsed.semanticFill`

角色：

- 兼容层
- 供已有推荐逻辑、旧代码路径和前端桥接逻辑读取

不是：

- 唯一真相源

#### `semanticFillIntent`

角色：

- 排序层从 `semanticFill` 提炼出的调试摘要
- 方便观察排序实际吃到的意图信号

不是：

- 原始语义对象

#### `compositionIntent`

角色：

- 组合层从 `semanticFill` 提炼出的展示/解释摘要

不是：

- 原始语义对象

### 3. 当前统一原则

一句话总结：

- **`semanticFill` 是源对象**
- **`semanticFillIntent` 是排序调试对象**
- **`compositionIntent` 是组合解释对象**

---

## 六、当前最混乱的 4 个问题

### 1. backend 主流程依赖 frontend 目录

这是当前最容易让人误读的点。

表现为：

- backend workflow 通过 `legacy-llm.js`
- 去 import `vibestack-frontend/mcp-server/lib/*`

问题不在于它不能运行，而在于：

- 阅读成本高
- 职责语义错位
- 调试时很容易改错层

### 2. 同一语义结果在多个位置出现

当前语义相关字段至少出现在：

- `modules.inputSemantic.semanticFill`
- `parsed.semanticFill`
- `rawRecommendation.parsed.semanticFill`
- `modules.filterRanking.semanticFillIntent`
- `modules.stackComposer.compositionIntent`

这会导致：

- 开发者不知道哪个字段才是最终依据
- 看起来“这里生效了”，但另一个模块其实没吃到

### 3. 调用顺序敏感

当前 workflow 对调用顺序非常敏感。

一旦顺序放错，就会出现：

- 上游已理解
- 下游没吃到
- 前端显示又像“部分生效”

这也是为什么当前收口阶段必须优先稳定运行态和回归样本。

### 4. 运行态经常比代码更不可信

最近已经反复出现：

- 3000 旧进程
- 3010 没常驻
- 8787 没重启
- 页面和 API 打到半旧半新的链路

所以现在不能只看代码是否已修改，还必须确认：

- 进程是不是最新
- 端口是不是当前服务
- provider 是否已重启

---

## 七、当前收口建议

这部分不是大重构方案，而是 **收口阶段的最小动作**。

### 1. 先做运行态收口

必须固定：

- backend：`3000`
- NLP plugin：`8787`
- WebUI：统一端口

并且提供统一脚本：

- 启动
- 停止
- 健康检查
- 清理旧进程

### 2. 先做“调用口径收口”，不要急着大搬家

当前最应该先统一的是：

- 主链路定义
- provider 定义
- 语义真相源定义
- 回归字段定义

而不是立刻重构所有目录。

### 3. 先围绕 3 大主场景收口

当前优先只收口：

- `embedded_analytics`
- `knowledge_base_platform`
- `support_workspace`

而不是继续快速扩新场景。

### 4. 先保证单轮结果可信，再考虑复杂多轮交互

当前多轮追问 UI 不是最优先级。

更重要的是：

- 单轮场景是否判对
- 排序是否真正吃到语义
- WebUI 是否真实显示新链路结果

---

## 八、中期重整方向

这部分不是现在立刻执行，而是后续重整方向。

### 方向 1：逐步去前端目录化 provider 能力

中期建议逐步把以下能力迁出 `frontend/mcp-server/lib/`：

- `llm-service.js`
- `nlp-service.js`
- `recommend-service.js`
- `refine-service.js`

迁移到更中性的后端目录，例如：

- `vibestack-backend/lib/providers/`
- `vibestack-backend/lib/semantic/`
- 或独立服务目录

### 方向 2：让 workflow 层只面向标准输入输出

目标是：

- 每个模块只读标准输入对象
- 每个模块只返回标准输出对象
- 减少对中间临时结构的依赖

### 方向 3：让 provider 层只保留能力接口

最终希望 provider 层只负责：

- `assistQueryParsing`
- `assistSemanticFill`
- `assistRepositoryRerank`
- `assistPromptGeneration`

而不是继续承担越来越多业务编排逻辑。

---

## 九、当前团队统一执行口径

后续团队内部默认按以下口径协作：

### 1. 看主链路，先看 backend workflow

优先顺序：

1. `/api/v2/entrepreneur-stack`
2. `entrepreneur-stack-workflow.js`
3. `input-semantic-module.js`
4. `semanticFill`
5. `filterRanking / scoring / stackComposer`

### 2. 看语义结果，先看 `modules.inputSemantic.semanticFill`

不要优先看：

- `parsed.userTags.domain[0]`
- `compositionIntent`
- `semanticFillIntent`

这些都只能作为辅助判断。

### 3. 看运行态，必须同时确认 3000 / 3010 / 8787

任何联调结论，都必须先确认：

- 哪个端口在跑
- 是否重启到最新代码
- provider 是否已更新

### 4. 看回归结果，优先看固定样本

当前至少固定 6 条回归样本：

- `ea_1`
- `ea_2`
- `kb_1`
- `kb_2`
- `sw_1`
- `sw_2`

---

## 十、一句话结论

当前 VibeStack 不是“没有架构”，而是已经进入了：

> **能力已经存在，但调用边界、运行态、语义真相源和验证口径还没有完全统一的收口阶段。**

因此当前最值钱的工作不是继续横向扩功能，而是：

- 收口主链路
- 收口运行态
- 收口语义对象
- 收口回归验证

只有这 4 件事统一之后，后续的算法优化、场景扩展、前端交互升级，才会真正变得可控。
