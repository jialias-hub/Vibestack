# VibeStack 开发项目

## 项目目标
为 TikTok 数据分析工具需求，构建基于 OpenClaw 的 MVP 开发方案。

## 测试需求
- 输入：自然语言描述（如“需要分析 TikTok 视频热门标签和用户互动趋势”）
- 输出：
  1. 推荐 GitHub 上适合的开源项目（满足活跃度、协议、Vibe Coding 友好度）
  2. 自动生成技术栈组合方案
  3. 提供合规性检查报告

## 开发阶段
### 第 1 周：环境搭建与数据源接入
- [ ] 配置 OpenClaw 基础环境
- [ ] 实现 GitHub API 调用插件
- [ ] 创建 TikTok 数据分析需求解析模板

### 第 2 周：智能评估系统
- [ ] 开发项目评分逻辑（5 维度）
- [ ] 集成合规性检测模块
- [ ] 生成风险提示与集成建议

### 第 3 周：方案生成与优化
- [ ] 构建技术栈组合引擎
- [ ] 创建 Vibe Coding 专用提示词模板
- [ ] 生成一键部署脚本

### 第 4 周：测试与交付
- [ ] 验证 TikTok 分析工具方案
- [ ] 优化用户体验
- [ ] 准备演示材料

## NLP 插件接入

当前仓库已经支持通过 `Transformers + FastAPI` 的方式接入独立 NLP 服务。

### 插件位置

- `/Users/rick/Desktop/VibeStack/vibestack-backend/nlp_plugin/app.py`

### 启动方式

```bash
cd /Users/rick/Desktop/VibeStack/vibestack-backend
npm run start:api
```

另开一个终端启动 NLP 插件：

```bash
cd /Users/rick/Desktop/VibeStack/vibestack-backend
python3 -m uvicorn nlp_plugin.app:app --host 127.0.0.1 --port 8787 --app-dir .
```

### 主链路配置

在 `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/.env` 中启用：

```bash
VIBESTACK_LLM_PROVIDER=nlp-plugin
VIBESTACK_NLP_PLUGIN_URL=http://127.0.0.1:8787/v1/nlp
VIBESTACK_NLP_PLUGIN_AUTH_MODE=none
VIBESTACK_NLP_PLUGIN_MODEL=transformer-zero-shot
```

这样当前后端 `/api/recommend`、`/api/v1/vibestack`、`tool=vibestack_pipeline` 都会复用这条 NLP 链路。

## 模块化工作流后端（创业组合栈）

现在后端已经新增一条模块化工作流，用来支持“先澄清、再理解、再匹配、再组合”的组合栈推荐链路。

### 模块划分

- 输入与语义处理模块：`/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/input-semantic-module.js`
- LLM 语义填充模块：`/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/semantic-fill-engine.js`
- 筛选与排序模块：`/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/filter-ranking-module.js`
- 评分与评估模块：`/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/scoring-evaluator-module.js`
- 技术栈组合模块：`/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/stack-composer-module.js`
- 反馈与 RAG 模块：`/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/feedback-rag-module.js`
- 工作流编排器：`/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/entrepreneur-stack-workflow.js`

### 当前 LLM 架构

当前链路已经明确拆成 `Transformer / LLM / 规则兜底` 三层：

1. `Transformers + 规则解析`
   - 负责基础场景识别、能力标签召回、部署与约束抽取
   - 入口：`/Users/rick/Desktop/VibeStack/vibestack-backend/nlp_plugin/app.py`

2. `LLM 语义填充`
   - 负责把自然语言补成结构化槽位：显式需求、推断需求、待追问问题
   - 入口：`/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/llm-service.js`
   - 工作流模块：`/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/semantic-fill-engine.js`

3. `模块化后端编排`
   - 先做输入语义处理，再做筛选排序、评分评估、技术栈组合、反馈闭环
   - 接口：`POST /api/v2/entrepreneur-stack`

### 新接口

#### 1）模块化创业组合栈接口

`POST /api/v2/entrepreneur-stack`

请求示例：

```json
{
  "requirement": "我想给我的产品接入一个知识库，我不懂代码",
  "continueWhenClarificationNeeded": false
}
```

如果当前信息不足，接口会优先返回：

- `phase: "clarification"`
- `modules.inputSemantic.clarification.questions`

前端收集答案后，再次请求：

```json
{
  "requirement": "我想给我的产品接入一个知识库，我不懂代码",
  "clarificationAnswers": {
    "knowledge_base_mode": "embedded_rag",
    "knowledge_core_capability": "search_and_qa",
    "deployment_preference": "docker",
    "builder_preference": "ready_made"
  },
  "continueWhenClarificationNeeded": true
}
```

这时接口会返回完整工作流结果：

- `modules.inputSemantic`
- `modules.filterRanking`
- `modules.scoringEvaluator`
- `modules.stackComposer`
- `modules.feedbackRag`

#### 2）MCP 工具入口

`tool=vibestack_workflow`

适合给外部编排器或前端代理直接调用，参数与 `/api/v2/entrepreneur-stack` 基本一致。
