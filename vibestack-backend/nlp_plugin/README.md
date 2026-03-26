# VibeStack NLP Plugin

这是一个基于 `FastAPI + Hugging Face Transformers` 的后端 NLP 插件服务，用来给 VibeStack 提供更强的自然语言理解能力。

## 当前能力

- 长文本需求解析
- 场景识别：知识库、RAG、客服、SaaS、后台、权限、数据抓取
- 能力抽取：文档问答、API、SDK、Widget、RBAC、私有化部署
- 查询改写
- 仓库语义重排

## 安装依赖

```bash
cd /Users/rick/Desktop/VibeStack/vibestack-backend/nlp_plugin
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## 启动服务

```bash
cd /Users/rick/Desktop/VibeStack/vibestack-backend
source nlp_plugin/.venv/bin/activate
python3 -m uvicorn nlp_plugin.app:app --host 127.0.0.1 --port 8787 --app-dir .
```

## 推荐模型

默认使用：

- `MoritzLaurer/mDeBERTa-v3-base-mnli-xnli`

它适合做中英文 zero-shot 分类，适合当前“需求理解 / 意图识别 / 能力标签抽取”这类任务。

如果后续你们要做更强的生成式改写，可以再补一层生成模型，但当前这个版本已经能显著提升需求理解质量。

## 环境变量

- `VIBESTACK_NLP_ZERO_SHOT_MODEL`：zero-shot 分类模型
- `VIBESTACK_NLP_DEVICE`：`-1` 表示 CPU，`0` 表示第一块 GPU
- `VIBESTACK_NLP_LOG_LEVEL`：日志级别

## 接入 VibeStack

在 `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/.env` 中配置：

```bash
VIBESTACK_LLM_PROVIDER=nlp-plugin
VIBESTACK_NLP_PLUGIN_URL=http://127.0.0.1:8787/v1/nlp
VIBESTACK_NLP_PLUGIN_API_KEY=
VIBESTACK_NLP_PLUGIN_AUTH_MODE=none
VIBESTACK_NLP_PLUGIN_MODEL=transformer-zero-shot
```

## 健康检查

```bash
curl http://127.0.0.1:8787/health
```

## 说明

这个插件服务已经兼容当前 VibeStack 的 `nlp-plugin` Provider 协议，不需要再改主业务逻辑。
