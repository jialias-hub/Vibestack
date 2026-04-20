# task_313 / Ampere：Ark Chat Seed 2.0 Lite 首稿 Provider 接入 v1

## 1. 任务目标

在不改 School 规则链、不改 PMA、不改前端入参、不改 TAD OS 主链的前提下，把 `tr.first_draft` 的实时首稿路径从已过期的 iflow qwen 切到 Ark Chat Completions，并优先接入 `seed2.0lite`。

本轮只处理：

- `tr.first_draft` 的 provider 配置
- first draft 独立 API key 支持
- Ark Chat 探针与诊断
- provider 相关单测

本轮不处理：

- `tr.repair`
- PMA / PDE-light / DPF 规则链
- scene bundle 候选链
- prompt 主体
- 智能推荐

## 2. 接入结论

当前 `tr.first_draft` 默认实时模型已切为：

- provider：`openai-compatible`
- apiUrl：`https://ark.cn-beijing.volces.com/api/v3/chat/completions`
- model：`doubao-seed-2-0-lite-260215`
- authMode：`bearer`

同时保留：

- iflow qwen 仍可通过 `TR_FIRST_DRAFT_MODEL_*` 显式覆盖
- `ark-responses` 仍作为备选 provider 能力保留

## 3. 关键实现

### 3.1 首稿默认路由切换

文件：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-llm-routing-profile-v1.json`

`tr.first_draft.default` 已改为 Ark Chat Seed2 Lite。

### 3.2 first_draft 独立 key 支持

文件：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`

`applyNodeRuntimeModelOverride(...)` 已支持：

- `TR_FIRST_DRAFT_MODEL_API_KEY`

覆盖优先级：

1. `TR_FIRST_DRAFT_MODEL_API_KEY`
2. `SCHOOL_SAFETY_LLM_API_KEY`

这样只切 `tr.first_draft` 时，不会影响：

- `tr.repair`
- 其他 TR 节点
- PMA 侧其他 LLM 调用

### 3.3 Ark Chat 请求体保持 chat/completions 语义

Ark Chat 路径继续使用：

- `messages`
- `model`

不会误带：

- `input`
- `instructions`
- Responses 风格 `response_format`

这保证 `openai-compatible + chat/completions` 路径与 Ark Chat 接口对齐。

### 3.4 新增通用探针

文件：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-313-ark-chat-seed2-provider-probe.js`

探针用于确认：

- provider 是否真的被调用
- HTTP 状态
- 当前 provider / model / apiUrl 摘要
- 是否成功提取正文
- 首稿是否非空

探针优先读取：

1. `TR_FIRST_DRAFT_MODEL_API_KEY`
2. `ARK_API_KEY`
3. `SCHOOL_SAFETY_LLM_API_KEY`

## 4. 推荐环境变量

```bash
export TR_FIRST_DRAFT_MODEL_PROVIDER=openai-compatible
export TR_FIRST_DRAFT_MODEL_API_URL=https://ark.cn-beijing.volces.com/api/v3/chat/completions
export TR_FIRST_DRAFT_MODEL_NAME=doubao-seed-2-0-lite-260215
export TR_FIRST_DRAFT_MODEL_API_KEY=$ARK_API_KEY
export TR_FIRST_DRAFT_MODEL_AUTH_MODE=bearer
export TR_FIRST_DRAFT_FAST_PATH=plain_text
```

如果 Ark Chat 使用 endpoint id，则把：

- `TR_FIRST_DRAFT_MODEL_NAME`

替换成控制台提供的 endpoint id。

## 5. 实测结果

本轮已在当前工作区通过 Ark Chat 探针实测到：

- `providerInvoked = true`
- `transportInvoked = true`
- `isConfigured = true`
- `httpStatus = 200`
- `responsePattern = chat_completions`
- `extractedTextSources = ["choices_message_content"]`
- `coercedDraftOutput = true`
- `firstDraftNonEmpty = true`

说明当前首稿路径已经能够：

- 打到 Ark Chat
- 收到正文
- 把非 JSON 文本包装成可审首稿输出

## 6. 验证方式

### 6.1 Provider probe

```bash
source /tmp/school-safety-ark.env
node /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-313-ark-chat-seed2-provider-probe.js
```

### 6.2 定向测试

```bash
node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-287-tr-first-draft-realtime-model-override.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-290-qwen-434-provider-diagnostics.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-313-ark-chat-seed2-provider.test.js
```

### 6.3 全量测试

```bash
npm test
```

## 7. 边界说明

本轮没有：

- 改 School Pack 规则
- 改 scene bundle 候选链
- 改 PMA
- 改前端入参合同
- 改 TAD OS 主链职责
- 全量切所有 LLM 节点

本轮只把 `tr.first_draft` 的实时模型接线切到 Ark Chat Seed2 Lite，并保留后续继续做：

- `tr.repair` 是否独立切模型
- `ark-responses` 是否作为回退
- 真实业务复验由 TraceWatch 继续推进

## 8. 产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-llm-routing-profile-v1.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-290-qwen-provider-probe.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-313-ark-chat-seed2-provider-probe.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-287-tr-first-draft-realtime-model-override.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-313-ark-chat-seed2-provider.test.js`
