# PMA 模块

职责：

- 前端结构化输入适配
- 请求期推荐编译
- 请求期主题与 `packKind` 裁决执行
- 托管请求候选构建
- 请求期合同与兼容桥接

当前已归位：

- `contracts.js`
- `recommendation-engine.js`
- `managed-request-builder.js`
- `frontend-prompt-adapter.js`
- `recommendation-kernel.js`
- `recommendation-adapter.js`
- `recommend-and-prepare.js`
- `assistant-llm-client.js`
- `kernel-contracts.js`
- `llm-intent-normalizer.js`
- `llm-theme-arbiter.js`
- `llm-expression-planner.js`
- `pack-policy-resolver.js`
- `signal-scoring.js`
- `pack-router.js`

当前原则：

- 运行中的请求期推荐与匹配逻辑统一从 `modules/pma/` 消费。
