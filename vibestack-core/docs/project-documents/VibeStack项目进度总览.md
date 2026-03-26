# VibeStack 项目进度总览

更新时间：2026-03-26

## 一、项目当前阶段

当前处于 **第一阶段收口 + 第二阶段启动：语义填充驱动的推荐工作流升级**。

目标分为两条主线：

1. **产品可用性主线**
   - 前后端统一到一套主后端
   - 搜索、推荐、Prompt 生成可正常使用
   - 结果页、详情页、回退逻辑和信息架构逐步产品化

2. **算法与中台主线**
   - 提升自然语言需求解析能力
   - 建立知识库体系与项目特征层
   - 打通用户反馈 → 权重调整 → 推荐优化闭环
   - 将 `semanticFill` 从展示层推进到追问、排序、组合解释三层

---

## 二、已完成事项

### 1. 前后端统一

- 已将主后端统一到 `3000`
- 已将 WebUI / 静态前端统一接到主后端能力
- 已把旧的 LLM 推荐能力桥接到主后端中

当前主接口包括：

- `POST /api/recommend`
- `POST /api/refine-query`
- `POST /api/prompt`
- `POST /api/repo`
- `POST /api/v1/tool-exec`
- `GET /api/llm-config`

---

### 2. 搜索能力增强

- 已补自然语言需求扩展
- 已对“数据抓取 / 网页抓取 / 数据采集 / 爬虫”等需求做同义召回增强
- 已加入 GitHub REST 回退机制
- 已加入 README 轻量读取参与匹配
- 已补充更贴近创业需求的查询优化能力

当前效果：

- “我想要一个数据抓取” 这类输入已能召回更合理的项目
- 搜索不再只依赖标题和简介，开始使用 README 辅助判断
- 查询扩展开始具备一定的场景理解能力

---

### 3. LLM 能力整合

- 已保留并接入原有 LLM 调教与角色定义
- 已保留 LLM 在以下环节中的辅助作用：
  - 需求结构化拆解
  - 查询优化
  - Prompt 生成
  - 合规辅助判断
  - 推荐说明自然语言润色

当前原则：

- **自建算法为主**
- **LLM 作为增强辅助**

当前实际运行状态：

- 当前默认运行配置已恢复为：
  - `VIBESTACK_LLM_PROVIDER=qwen`
  - `VIBESTACK_LLM_MODEL=qwen3-max`
- 已保留 OpenAI 配置作为实验入口，但**当前主产品链路不以其为默认模型**
- 已恢复并保留完整 Vibestack 辅助大模型角色提示词

---

### 4. 服务稳定性修复

- 已定位并修复前端点击搜索后 `failed to fetch`
- 根因是主后端缺少浏览器跨域预检支持
- 已在主后端补齐 CORS 与 `OPTIONS` 处理
- 已将搜索链路优先切到稳定模式，避免首屏被同步 LLM 阻塞

当前可用入口：

- 主后端：`http://127.0.0.1:3000`
- WebUI：`http://127.0.0.1:3010`

---

### 5. 推荐链路与评分稳定性修复

- 已修复结果列表分数与详情页分数不一致问题
- 已将列表展示改为“先 enrich，再稳定展示”
- 已避免点开详情后因补评分或补详情导致结果重排
- 已补充详情分析区的自然语言说明，替代部分算法表达

当前效果：

- 用户第一次看到的排序更稳定
- 详情页不再因为补评分而导致顺序跳动
- 推荐依据开始转为创业用户更容易理解的话术

---

### 6. 搜索体验与加载态优化

- 已为搜索过程补充阶段化加载反馈
- 已增加搜索中骨架态与进度文案
- 已将搜索解析与推荐说明从“算法语言”改为更偏产品顾问的话术
- 已支持前端需求输入辅助与后端推荐说明的轻量 LLM 润色

当前原则：

- 不向用户暴露“回退策略、置信度、协同加分、策略命中”等内部算法概念
- 用户侧看到的是“需求理解 / 推荐重点 / 使用建议 / 风险提醒”等自然语言表达

---

### 7. 详情页产品化改版

- 已完成详情页信息顺序重构：
  - `先看结论`
  - `采用建议`
  - `为什么推荐它`
  - `技术细节（折叠）`
- 已将原“评分详情”弱化为默认折叠的技术细节区
- 已将详情页头部改为吸顶，提升滚动查看时的上下文连续性
- 已将“采用建议”重构为统一决策卡，而不是零散分析块
- 已将“决策摘要”与“当前建议 / 商用判断 / 风险状态”拆分成上下两层

当前效果：

- 详情页结构比之前更有层次
- 用户先看到结论，再看建议，再看原因，最后才看技术指标
- 技术信息仍保留，但不再抢主视觉

---

### 8. 语言偏好与匹配逻辑优化

- 已修复用户明确要求 `JavaScript` 时仍大量返回 `TypeScript` 项目的问题
- 当前策略改为：
  - 明确语言偏好时优先保留同语言结果
  - 同生态语言仅作补位
  - 非同语言家族结果压低权重或过滤

---

### 9. 创业适配方向已明确

- 已确认当前“仅依赖需求输入 + 创业阶段”的匹配方式不够
- 已形成后续演进方向：
  - 引入创业者画像
  - 增加创业痛点维度
  - 增加团队适配维度
  - 增加项目落地性维度
- 已明确项目特征层需要补充：
  - `cost_level`
  - `deploy_complexity`
  - `learning_cost`
  - `community_activity`
  - `team_fit`

---

### 10. 第二阶段已完成：语义填充中间层落地

本轮已正式进入 **“Transformer / LLM / 规则兜底 + semanticFill 中间层 + 模块化创业工作流”** 的第二阶段。

本阶段核心目标不是继续堆 parser，而是让系统形成一条更清晰的链路：

- 用户自然语言需求
- 结构化语义补全（`semanticFill`）
- 自然追问
- 项目排序与组合建议

当前已经落地的关键能力：

- 已新增语义填充引擎：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/semantic-fill-engine.js`
- 已将语义填充接入输入模块：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/input-semantic-module.js`
- 已将 `semanticFill` 注入工作流结果：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/entrepreneur-stack-workflow.js`
- 已将 `semanticFill` 展示到前端分析区：
  - `/Users/rick/Desktop/VibeStack/vibestack-frontend/js/app.js`
- 已让 `nlp-plugin` 支持 `semantic_fill` 任务：
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/nlp_plugin/app.py`

`semanticFill` 当前至少包含：

- `explicitSlots`
- `inferredSlots`
- `missingQuestionIds`
- `overallIntent`
- `architecture`
- `summary`

当前意义：

- 系统不再只是“改写 query + 搜索仓库”
- 开始具备“显式信息 / 推断信息 / 缺失信息”三层语义状态
- 为后续追问、排序和组合建议提供统一中间对象
- 当前后端主链路与职责边界说明已补充：
  - `/Users/rick/Desktop/VibeStack/vibestack-core/docs/project-documents/VibeStack后端调用链与职责边界说明.md`

---

### 11. 第二阶段已完成：排序层开始消费 `semanticFill`

这轮最重要的算法升级是：

- `semanticFill` 已不再只是前端展示信息
- 已开始真实影响推荐结果排序

关键改动位置：

- `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/recommend-service.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/filter-ranking-module.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/scoring-evaluator-module.js`

已落地的语义加权方向包括：

- `embedded_analytics`
  - 更偏图表组件、可嵌入分析能力、SDK、widget、embed
- `knowledge_base_platform`
  - 更偏知识库平台、帮助中心、搜索、权限、文档管理
- `support_workspace`
  - 更偏客服台、chatbot、helpdesk、ticket、客服/工单组合能力
- `existing_product`
  - 更偏 API / SDK / plugin / widget / headless / integration
- `non_technical / ready_made_or_low_code`
  - 更偏托管、低运维、starter/template、低学习成本方案
  - 对 infra-heavy 项目做轻量惩罚

当前新增的可解释字段包括：

- `semanticBoost`
- `semanticReasons`
- `semanticIntent`
- `semanticBoostAverage`
- `semanticFillIntent`

这意味着当前系统已具备：

- 语义驱动的轻量 rerank
- 可解释的语义加权痕迹
- 后端工作流层可观测的语义排序结果

---

### 12. 第二阶段已完成：客服场景专属追问题库

当前系统已不再只用知识库问题去追问客服场景。

关键改动位置：

- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/clarification-engine.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/semantic-fill-engine.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/feedback-rag-module.js`

已新增客服专属追问：

- `customer_service_entry`
- `customer_service_handoff`
- `customer_service_knowledge_source`
- `customer_service_ticket_mode`

当前已支持的客服语义信号包括：

- 会话入口
  - 网页聊天窗 / 站内消息 / 工单中心 / 多渠道接入
- 人工协同
  - 仅机器人 / 机器人 + 人工坐席 / 必须转工单
- 知识接入
  - FAQ / 帮助中心 / 内部文档 RAG / 混合知识
- 工单联动
  - 无工单 / 简单工单 / 完整 Helpdesk

当前效果：

- “智能客服后台 + 知识库 + 工单” 这类混合场景下
- 主场景已从“默认知识库”修正为更合理的客服场景
- 追问优先级也会优先给客服问题，而不是直接落到知识库问题

---

### 13. 第二阶段已完成：组合层开始读取语义形态

当前 `stack-composer` 已开始读取 `semanticFill.overallIntent`，用于增强组合解释和下一步缺口建议。

关键改动位置：

- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/stack-composer-module.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/entrepreneur-stack-workflow.js`

当前新增：

- `compositionIntent`
  - `solutionShape`
  - `integrationMode`
  - `customerServiceEntry`
  - `customerServiceHandoff`
  - `customerServiceTicketMode`

`nextGaps` 已支持按场景输出差异化建议：

- `embedded_analytics`
  - 嵌入式 UI / SDK / 宿主集成 / 权限映射 / 指标存储
- `knowledge_base_platform`
  - 文档管理 / 索引存储 / 检索与 RAG / API 透传
- `support_workspace`
  - 客服台 / 知识接入 / 转人工 / 转工单 / 会话入口

注意：

- 当前组合层的升级属于 **解释增强**
- 还不是完全重写 `composeStack` 主选型逻辑
- 也就是说，当前已经做到“组合建议懂场景”，但还没做到“组合选型完全由场景驱动”

---

### 14. 当前调试与监测重点

后续如果会话丢失，下一轮优先不要再从 parser 开始，而应直接围绕以下验证项做调试与监测：

#### 2026-03-26 `tracewatch` 第一轮回归结论

本轮已按 6 条真实自然语言样本完成一轮联调回归，结论需要分成“旧进程污染”与“真实代码状态”两部分看：

- 旧进程污染已确认存在
  - `3000` 端口曾一度跑着旧 Node 进程
  - `compositionIntent = null`、`nextGaps` 旧文案等现象，部分来自旧进程未重启
- 真实代码状态已确认：
  - 组合层已经接通
  - 语义填充层已经接通
  - 真正没闭环的是“排序层消费 `semanticFill`”

6 条样本联调后的核心判断：

- `ea_1`
  - `primaryScenario = data_dashboard`
  - `solutionShape = embedded_analytics`
  - 追问与组合层表现基本正确
  - 但 `semanticBoostAverage` 仍接近 `0`
- `ea_2`
  - 原先误判为 `saas`
  - 本质应优先落到 `data_dashboard + embedded_analytics`
- `kb_1`
  - 原先误判为 `ai-customer-service + support_workspace`
  - 本质应优先落到 `knowledge_base + knowledge_base_platform`
- `kb_2`
  - `knowledge_base + knowledge_base_platform` 基本正确
- `sw_1 / sw_2`
  - 客服场景主分类、追问和组合层已大体正确
  - 但排序层仍未真正拿到后端 `semanticFill`

根因归纳：

- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/entrepreneur-stack-workflow.js`
  - 之前在 `scoringEvaluator` 之后才把 `semanticFill` 合并回 `rawRecommendation.parsed`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/filter-ranking-module.js`
  - 之前调用 `recommendStack()` 时没有把后端 `semanticFill` 传给前端推荐服务
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/recommend-service.js`
  - 已有 rerank 逻辑，但必须拿到 `parsed.semanticFill` 才会生效

#### 2026-03-26 本轮已落地修复

针对上述联调结论，本轮已完成以下修复：

- 已修排序语义注入闭环
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/filter-ranking-module.js`
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/entrepreneur-stack-workflow.js`
  - `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/recommend-service.js`
  - 当前链路已改为：后端 `semanticFill` 在进入 `recommendStack()` 前注入，并在评分汇总前完成合并
- 已修主场景优先级误判规则
  - `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/nlp-service.js`
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/semantic-fill-engine.js`
  - `/Users/rick/Desktop/VibeStack/vibestack-backend/nlp_plugin/app.py`
  - 新增“场景优先级排序”规则：
    - `SaaS + 商家/客户登录后报表` 优先判为 `data_dashboard`
    - `帮助中心 + 搜文档 + 找不到再提工单` 优先判为 `knowledge_base`
- 已补 `integrationMode` 的推断逻辑
  - 对“商家登录后看报表 / 客户登录后看报表”这类表达，不再必须依赖“接入/嵌入”字样
  - 现在可推断为 `existing_product`
  - 从而让 `ea_2` 进一步落到 `embedded_analytics`
- 已补 provider 兼容收敛
  - `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/llm-service.js`
  - 已把客服场景问题 ID 补进允许白名单，避免 provider 回传后被静默丢弃

#### 2026-03-26 `tracewatch` 第二轮回归结论

本轮回归是在 **WebUI 代理链路** 上完成的，使用入口：

- `POST http://127.0.0.1:3010/api/vibestack`

本轮运行态确认：

- `3000` backend：存活，本轮未重启
- `3010` WebUI：存活，本轮未重启
- `8787` NLP plugin：本轮已重启，旧 PID `74625` → 新 PID `45323`

这一轮的关键意义在于：

- 已确认 WebUI 当前真实走的是 `v2` 工作流，而不是旧的 `/api/recommend`
- 已确认 `8787` 插件吃到最新代码后，先前两个高价值误判都已修正
- 已确认排序层 `semanticBoost` 不再是 `0`，链路已经从“未闭环”进入“已生效、可继续调权重”阶段

本轮最关键结论：

- `ea_2` 已修正
  - `primaryScenario = data_dashboard`
  - `solutionShape = embedded_analytics`
  - `integrationMode = existing_product`
- `kb_1` 已修正
  - `primaryScenario = knowledge_base`
  - `solutionShape = knowledge_base_platform`
- 6 条固定样本的 `semanticBoostAverage` 全部稳定非 `0`
  - `ea_1 = 0.68`
  - `ea_2 = 0.62`
  - `kb_1 = 0.65`
  - `kb_2 = 0.65`
  - `sw_1 = 0.65`
  - `sw_2 = 0.65`

这意味着当前系统状态已经从：

- “语义层有了，但排序层没吃到”

进入到：

- “语义层、排序层、WebUI 展示链路都已接通，可以开始做更细的残余优化”

第二轮验证后的固定认识：

- `8787` 是否已重启到最新代码，会直接影响语义回归结果
- 之前 `kb_1` 持续误判，极大概率确实受旧 plugin 进程影响
- 后续任何算法结论，都必须绑定运行态确认一起看，不能只看代码 diff

当前仍值得继续盯的残余点：

- `sw_1` 中提到“后面还想接公众号”，但当前：
  - `compositionIntent.customerServiceEntry` 仍为空
  - 还没有进一步推成 `omnichannel`
- `clarification.questions` 当前更像“前 4 个高优先问题”
  - 而 `missingQuestionIds` 可能还有更多未问项
  - 这更像当前追问展示策略问题，未必是算法 bug，但需要后续明确

当前阶段判断更新：

- 第一阶段收口中的“运行态统一 + WebUI 接 `v2` + 排序闭环修复”已经基本形成闭环
- 当前接下来最值钱的工作，不再是继续证明“有没有接上”，而是：
  - 调优残余场景细节
  - 固化回归样本
  - 明确追问展示策略
  - 继续减少 provider 旧进程带来的误判风险

#### 核心验证样本

建议固定至少 6 条回归样本：

1. `embedded_analytics` 场景 × 2
2. `knowledge_base_platform` 场景 × 2
3. `support_workspace` 场景 × 2

#### 每条样本建议重点观测

- `parsed.semanticFill.overallIntent`
- `modules.inputSemantic.clarification.questions`
- `repos[*].score.semanticBoost`
- `modules.filterRanking.semanticFillIntent`
- `modules.scoringEvaluator.overview.semanticBoostAverage`
- `modules.stackComposer.compositionIntent`
- `modules.stackComposer.nextGaps`

#### 当前最值得重点盯的风险

- 仪表盘需求再次漂回知识库
- 客服混合场景再次优先问知识库问题
- 非技术用户仍被复杂基础设施项目顶到前面
- 组合建议和排序结果语义不一致
- `8787` 若未重启到最新代码，回归结果会再次出现“代码已修、运行态未生效”的假象
- `sw_1` 这类“多渠道入口”混合需求，当前仍可能没有完全映射到 `customerServiceEntry`

---

### 15. 当前注意事项（防止后续线程误操作）

1. 不要再把“知识库”当作默认产品形态
2. 不要继续只增强 parser，而忽略下游消费
3. 不要贸然重写 `legacy-llm.js`，它仍是主桥接层
4. 不要直接破坏 `/api/v2/entrepreneur-stack` 的响应兼容性
5. `semanticFill` 已经是当前统一语义中间层，后续新增模块应优先读取它
6. 客服场景现在已有专属追问，但仍以规则推断为主，弱表达仍需谨慎验证
7. 组合层目前是“解释增强”，不是“主选型重写”，不要误判完成度
8. 当前工作区仍有其他历史脏文件，开发前要先区分“本轮算法/架构改动”与“其他线程遗留改动”
9. 后续新增场景必须优先遵循：
   - `/Users/rick/Desktop/VibeStack/vibestack-core/docs/project-documents/VibeStack场景扩展规范.md`
10. 后续做后端重构或联调前，优先先看：
   - `/Users/rick/Desktop/VibeStack/vibestack-core/docs/project-documents/VibeStack后端调用链与职责边界说明.md`
11. 联调前先做运行态收口，统一使用：
   - `/Users/rick/Desktop/VibeStack/scripts/vibestack-runtime.sh`
   - `/Users/rick/Desktop/VibeStack/vibestack-core/docs/project-documents/VibeStack运行态收口说明.md`
12. 当前工作区与算法调用边界收口，优先看：
   - `/Users/rick/Desktop/VibeStack/vibestack-core/docs/project-documents/VibeStack工作区收口清单.md`
   - `/Users/rick/Desktop/VibeStack/vibestack-core/docs/project-documents/VibeStack算法调用边界规范.md`

---

## 三、正在推进事项

### 1. 第一阶段中台方案设计

正在基于《VibeStack知识库与自适应学习技术架构》推进第一阶段落地方案，重点是：

- 知识库底座设计
- 反馈回流链路设计
- 权重自适应调整方案
- 与当前推荐主链路的集成方式

---

### 2. 结果页与详情页继续产品化

当前仍在继续优化：

- 结果页信息密度与卡片层级
- 推荐理由的用户可理解性
- 详情页各板块进一步收拢
- 视觉风格统一与移动端适配预留

---

### 3. 推荐解释与创业适配度提升

当前待继续解决：

- 推荐依据仍需要继续减少“算法味”
- 创业适配度评分还需绑定用户画像，而非只看阶段
- 技术栈组合中的“轻量版 / 标准版”差异仍需进一步拉开与解释清楚

---

### 4. 第二阶段剩余任务

当前第二阶段尚未完成的关键点：

- 建立最小回归样本与快照校验
- 为 `support_workspace`、`embedded_analytics`、`knowledge_base_platform` 增加更稳定的监测基线
- 让 `composeStack` 主选型逻辑进一步消费 `solutionShape`
- 建立更明确的“硬约束 / 软推断 / 展示解释”字段消费规范
- 把当前规则型增强逐步沉淀为可评测、可回归的算法演进流程

---

## 四、下一步计划

### P0：第一阶段必须完成

1. 建立项目进度与复盘机制
2. 输出知识库 + 自适应学习第一阶段 MVP 方案
3. 设计数据库 Schema
4. 设计反馈 API
5. 设计权重调整规则

### P1：产品体验继续优化

1. 继续优化首页与结果页产品感
2. 继续梳理侧边栏、历史搜索、快速场景结构
3. 继续优化结果页的信息密度、层次与模块融合感
4. 继续优化详情页“推荐理由 / 采用建议 / 技术细节”的结构表达
5. 将 LLM 增强改为异步，不阻塞首屏搜索

### P2：算法中台建设

1. 建立核心项目知识库
2. 建立用户行为库与反馈标签库
3. 建立项目协同关系表
4. 建立离线更新机制

### P3：第二阶段稳定化（新增）

1. 固定 6 条语义回归样本
2. 为 `semanticFill / clarification / ranking / stackComposer` 建立快照验证
3. 增加语义形态命中率与语义加权观测字段
4. 明确 `semanticFill` 在排序层、评分层、组合层的消费规范
5. 评估是否进入第三阶段：场景驱动的主选型逻辑重构

---

## 五、第一阶段剩余任务清单（可执行版）

### A. 产品主链路收口（最高优先级）

#### 目标

让用户从“输入需求 → 看结果 → 点详情 → 组合方案 / 回退”这一条主链路稳定、顺滑、可理解。

#### 剩余任务

- 继续优化结果页卡片结构，减少信息堆叠
- 统一结果页与详情页的文案风格，彻底去掉算法感
- 完善详情页剩余板块的结构化展示，继续增强产品感
- 继续梳理返回逻辑、对比逻辑和组合技术栈入口位置
- 检查首页、结果页、详情页的视觉统一性
- 规划“单功能找项目”与“单仓库分析”两个入口，避免与主搜索链路混淆

#### 验收标准

- 用户能在 3 步内完成一次完整搜索与查看详情
- 结果页与详情页不再出现明显的后台感或算法术语
- 主要页面之间有清晰回退路径

---

### B. 推荐解释与创业适配升级（最高优先级）

#### 目标

让推荐结果不只是“能搜出来”，而是“用户能理解为什么适合自己”。

#### 剩余任务

- 引入创业者基础画像输入层
- 将适配维度从“需求 + 阶段”升级为：
  - 创业阶段
  - 创业痛点
  - 团队适配
  - 项目落地性
- 重新设计创业适配度评分逻辑
- 让推荐理由显式绑定用户画像与项目特征
- 让“轻量版 / 标准版”技术栈组合真正拉开差异
- 让“全栈创业方案推荐”与“单功能项目匹配”共享一套解释体系，但保留不同的匹配权重

#### 验收标准

- 创业适配度不再普遍偏低
- 推荐理由可以直接回答“为什么适合这个创业团队”
- 轻量版与标准版在项目组成或约束上有明确区别

---

### C. 知识库与项目特征层 MVP（高优先级）

#### 目标

为后续推荐精度、自适应学习和解释能力提供结构化底座。

#### 剩余任务

- 明确知识库第一阶段 Schema
- 定义项目特征字段：
  - `cost_level`
  - `deploy_complexity`
  - `learning_cost`
  - `community_activity`
  - `team_fit`
- 设计 README / GitHub 元数据 → 特征字段的离线标注流程
- 规划项目知识更新机制

#### 验收标准

- 至少形成一版可落库的项目特征结构
- 新特征字段可被推荐逻辑直接消费
- 后续可接入反馈更新，不需要推倒重来

---

### D. 反馈闭环与自适应学习预埋（高优先级）

#### 目标

把用户行为逐步沉淀成可用于后续调权和推荐优化的数据。

#### 剩余任务

- 设计反馈 API
- 设计用户反馈标签：
  - 成本太高
  - 部署太复杂
  - 技术栈不匹配
  - 不够活跃
  - 场景不贴合
- 设计在线调权的保守规则
- 设计离线统计与权重校正方案
- 设计“加入候选 / 采纳 / 移出候选 / 查看详情”四类行为埋点
- 设计候选池数据结构，作为用户偏好与真实案例沉淀入口

#### 验收标准

- 反馈数据结构可接入现有主后端
- 调权规则具备明确边界，避免过拟合
- 后续可以做“用户拒绝原因 → 推荐优化”的闭环
- 候选池数据可直接沉淀到知识库中的用户案例层

---

### G. 新功能扩展：单功能匹配 / 单仓库分析 / 候选池（高优先级）

#### 目标

把 VibeStack 从“创业全栈推荐器”扩展为“项目发现 + 项目分析 + 候选沉淀”的完整工作流。

#### 功能 1：单项功能匹配 Git 项目

适用场景：

- 用户不是要一整套技术栈，只是想找某一个能力模块
- 例如：
  - 找一个 `RAG` 组件
  - 找一个 `邮件发送服务`
  - 找一个 `工作流引擎`
  - 找一个 `数据抓取框架`

建议做法：

- 在首页或搜索入口增加模式切换：
  - `创业方案推荐`
  - `单功能找项目`
- 单功能模式下，降低“全栈协同”权重，提升：
  - 功能相关性
  - 上手成本
  - 活跃维护
  - 商用可行性
- 输出结果不强调“组合方案”，而强调：
  - 这个项目适合解决什么问题
  - 接入成本如何
  - 更适合什么团队

#### 功能 2：单 Git 项目分析

适用场景：

- 用户已经找到一个项目，想直接判断是否值得采用
- 用户给出 GitHub 链接，希望快速做一轮产品化分析

建议做法：

- 增加单独入口：
  - `分析 GitHub 项目`
- 输入支持：
  - GitHub 仓库链接
  - `owner/repo`
- 分析输出沿用当前详情页能力，但补足：
  - 一句话判断
  - 风险提醒
  - 商用判断
  - 团队适配建议
  - 创业适配建议

#### 功能 3：候选板块

适用场景：

- 用户在结果页或详情页看到项目后，想先放进候选池对比
- 用户希望逐步沉淀自己的偏好与真实采用轨迹

建议做法：

- 在结果页卡片和详情页增加：
  - `加入候选`
  - `已加入候选`
  - `采纳`
- 新增 `候选` 页面或侧边栏入口，支持：
  - 查看候选项目
  - 删除候选
  - 标记采纳
  - 后续进入对比或组合

候选池的额外价值：

- 可收集用户真实倾向
- 可沉淀“用户案例”
- 可为知识库提供真实偏好数据
- 可为后续自适应学习提供反馈样本

#### 验收标准

- 用户可以明确区分“全栈推荐”和“单功能找项目”
- 用户输入仓库链接后，可直接得到结构化分析结果
- 结果页与详情页都能把项目加入候选池
- 候选池数据可沉淀为用户偏好与真实案例样本

---

### E. LLM 异步化与成本控制（中高优先级）

#### 目标

保证首屏速度稳定，同时继续保留 LLM 的增强价值。

#### 剩余任务

- 将非必要的 LLM 说明生成改成异步补充
- 梳理搜索链路中哪些环节必须规则优先
- 增加调用审计与成本追踪能力
- 为实验模型与正式模型做更清晰的隔离

#### 验收标准

- 首屏搜索不被 LLM 明显阻塞
- 能清楚知道每次模型调用的触发来源
- 模型切换不会影响主产品稳定性

---

### F. 第一阶段交付物清单

第一阶段结束前，至少应形成以下交付物：

1. 一套稳定可演示的搜索与详情主链路
2. 一版创业者画像输入方案
3. 一版项目特征层 Schema
4. 一版反馈 API 设计
5. 一版权重调整规则草案
6. 一版知识库与自适应学习 MVP 方案文档
7. 一版“单功能找项目 / 单仓库分析 / 候选池”扩展方案

---

## 六、当前关键判断

### 已验证正确的方向

- 前后端统一成一套主后端是正确的
- 推荐系统应坚持“算法主导，LLM 增强”
- 知识库是下一阶段的核心壁垒
- 用户反馈闭环是推荐效果持续提升的关键
- 结果页和详情页必须进一步产品化，不能继续像算法后台

### 当前仍需注意的风险

- LLM 若直接进入主搜索链路，容易拖慢首屏
- 当前推荐虽已可用，但知识沉淀能力还不够
- 反馈数据还没有正式进入权重更新链路
- 页面视觉和信息架构仍需要继续收敛
- 创业适配度尚未真正绑定创业者画像
- 详情页虽然已重构，但还需要继续去“后台感”

---

## 七、复盘记录规范

后续每次推进建议按以下格式补充：

### 日期

#### 本次完成
- 

#### 遇到的问题
- 

#### 解决方式
- 

#### 下一步
- 

---

## 八、2026-03-24 复盘记录

#### 本次完成
- 统一主后端到 `3000`
- 桥接旧 LLM 推荐链路到主后端
- 修复 WebUI 搜索链路
- 修复跨域导致的 `failed to fetch`
- 形成知识库 + 自适应学习架构分析结论
- 新建并持续维护本进度总览文件
- 修复结果页与详情页评分不一致问题
- 将推荐列表改为稳定排序后再展示
- 增加阶段化加载反馈与骨架态
- 将推荐依据改写为更自然语言的创业用户表达
- 将详情页改为“先结论、再建议、再理由、最后技术细节”的结构
- 将“采用建议”重构为统一决策卡，并拆分为决策摘要与三个关键信号卡
- 收紧 JavaScript / TypeScript 的语言偏好匹配逻辑
- 新增三种搜索 / 分析工作流入口：
  - 创业方案推荐
  - 单功能找项目
  - 分析 GitHub 项目
- 新增候选池能力，支持在结果页与详情页加入候选 / 标记采纳
- 新增候选池本地持久化接口，用于沉淀用户偏好与候选事件

#### 遇到的问题
- WebUI 未完全切到统一推荐接口
- 主后端缺少 CORS 预检支持
- LLM 同步参与搜索时会拉长响应时间
- 推荐依据容易暴露算法语言，用户难理解
- 创业适配度过度依赖阶段维度，解释力不足

#### 解决方式
- 将 WebUI 搜索切到统一 `/api/recommend`
- 在主后端补充跨域头与 `OPTIONS` 支持
- 将首页搜索先切到稳定模式
- 将推荐说明改写为面向创业用户的自然语言表达
- 重构详情页结构，弱化技术指标主视觉
- 明确后续引入创业者画像与多维特征层

#### 下一步
- 输出第一阶段数据库设计
- 输出反馈 API 设计
- 输出权重自适应规则草案
- 继续优化结果页与详情页的产品感
- 推进创业画像接入与项目特征字段补全
- 继续完善候选池与单仓库分析的产品细节
- 让“单功能找项目”进一步优化排序与解释逻辑

#### 2026-03-24 模型配置补充
- 已进行 `gpt-5.4-mini` 与 `qwen3-max` 的实验性对比测试
- 当前默认配置已明确回切到 `qwen3-max`
- OpenAI 相关配置目前仅作为实验入口保留，不作为默认运行链路
- 已恢复完整 Vibestack 辅助提示词，用于需求拆解、查询优化、Prompt 生成与推荐说明润色
