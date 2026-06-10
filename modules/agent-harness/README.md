# Agent Harness MVP

这个模块现在分成两层：

- `TAD Core Agent Kernel`
  - 负责任务定义、任务合同、工作台上下文编译、执行请求生成
- `Execution Adapter`
  - 负责把通用执行请求映射成具体执行 harness 可执行请求

其中 `Hermes Agent` MVP sidecar 继续作为第一个执行器，用来验证两件事：

- `TAD OS` 工作区里能否自部署一个现成的 agent harness
- 这个 harness 能否先服务于 `pack` 建立、评审、优化这类建包期自动化任务

当前定位很克制：

- 不接管 `runtime-v2`
- 不改 `v2` 主链
- 不改现有 `pack`
- 只作为一个独立服务放进工作区，后续再决定是否接到工作台

## 核心分工

这套架构现在明确分成两层：

- `TAD Core Agent Kernel`
  - 这是自研核心 harness
  - 负责任务合同、上下文编译、模型治理、结果校验、治理反馈、自循环编排
- `Hermes Harness`
  - 这是当前第一个执行 harness
  - 负责执行单次 agent 任务、调模型、调工具、返回原始结果
- `TAD Native Harness`
  - 这是当前第二个正式执行 harness
  - 负责执行单次原生 agent 任务，接收标准 `runTask` 请求并返回标准结果

边界非常明确：

- `Core Kernel` 决定可信控制和能否继续推进
- `Hermes` 只负责执行，不负责可信裁决

详细说明见：

- [ARCHITECTURE.md](./ARCHITECTURE.md)

## 目录

- `core-kernel/`：任务定义、任务合同、上下文编译、执行请求骨架、多阶段编排阶段注册与任务载荷拼装、模型治理与结果校验
- `adapter-registry.js`：执行 harness 选择层，当前默认选择 `hermes`，也支持 `tad_native`
- `hermes-adapter.js`：Hermes 执行适配器
- `tad-native-adapter.js`：TAD 原生执行适配器
- `tad-native-client.js`：TAD 原生执行客户端
- `hermes_profiles.py`：预置的任务 profile
- `hermes_mvp_service.py`：本地 HTTP sidecar
- `requirements-hermes-mvp.txt`：MVP 依赖
- `.env.hermes-mvp.example`：最小环境变量样例
- `.env.tad-native.example`：原生执行最小环境变量样例

## 当前接口

- `GET /health`
  - 返回服务状态、默认模型、profile 列表、密钥是否已配置
- `GET /profiles`
  - 返回可用 profile 列表
- `POST /run`
  - 执行一次 Hermes 任务

## 当前工作区桥接接口

- `POST /api/v0/agent-harness/hermes/run-workbench-task`
  - 发起单次建包期任务，例如 `pack_bootstrap / pack_review / pack_optimize`
- `POST /api/v0/agent-harness/hermes/run-pack-orchestration`
  - 发起多角色建包编排，当前顺序为：
    - `evidence_collect`
    - `evidence_resolve`
    - `conflict_review`
    - `pack_synthesize`
    - `cross_review`

说明：

- 这不是 Hermes 原生多 agent 集群，而是当前工作区在 Hermes sidecar 之上做的多角色编排层
- 多角色编排的任务合同、上下文压缩和请求生成已经先抽到 `TAD Core Agent Kernel`
- 执行器选择已经通过 `adapter-registry` 脱耦，当前默认执行器是 `Hermes`
- 如果显式选择 `tad_native`，系统只会走 `tad_native`，缺少客户端会直接报错，不会回退
- 模型输出会先经过 `TAD Core Agent Kernel` 的合同校验与治理判断，不符合字段合同的结果不会继续进入后续链路
- 系统生成的治理反馈会继续回灌给下一轮 agent 判断，让 agent 在受控上下文里做自循环，而不是盲目重试
- 当前多角色编排仍然只服务建包期，不进入 `v2` 运行链
- `evidence_collect` 和 `evidence_resolve` 默认都会请求 `browser` 工具集，用于补证据和联网核查
- `GET /api/v0/agent-harness/tad-native/state`
  - 返回原生执行内核健康信息、默认模型绑定和客户端超时配置

## 请求示例

```json
{
  "profile": "pack_bootstrap",
  "message": "请基于当前工作区，给出一个企业业务 pack 的初版结构建议。",
  "model": "openai/gpt-4.1-mini",
  "disabled_toolsets": ["browser"]
}
```

## MVP 用法

1. 复制 `modules/agent-harness/.env.hermes-mvp.example` 为工作区根目录的 `.env.hermes-mvp`
2. 填入 Hermes 自己的 provider 入口、模型密钥、默认模型和 thinking 开关
3. 运行 `npm run hermes:mvp:setup`
4. 运行 `npm run hermes:mvp:start`
5. 用 `curl http://127.0.0.1:8787/health` 检查

推荐字段：

- `TAD_OS_HERMES_PROVIDER_KIND=openai-compatible`
- `TAD_OS_HERMES_PROVIDER_BASE_URL=https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions`
- `TAD_OS_HERMES_PROVIDER_API_KEY=...`
- `TAD_OS_HERMES_MODEL=doubao-seed-2.0-pro`
- `TAD_OS_HERMES_THINKING_TYPE=enabled`
- `TAD_OS_HERMES_CLIENT_TIMEOUT_MS=120000`

说明：如果你填的是带 `/chat/completions` 的完整地址，Hermes 会在调用 Python SDK 前自动去掉这段，避免重复拼接。

## TAD Native 用法

1. 复制 `modules/agent-harness/.env.tad-native.example` 为工作区根目录的 `.env.tad-native`
2. 填入原生执行需要的 provider、模型和密钥环境变量名
3. 调用现有工作台接口时，把 `executionHarnessKind` 设为 `tad_native`
4. 用 `GET /api/v0/agent-harness/tad-native/state` 检查默认绑定是否已就绪

推荐字段：

- `TAD_OS_NATIVE_PROVIDER_KIND=openai-compatible`
- `TAD_OS_NATIVE_PROVIDER_BASE_URL=https://ark.cn-beijing.volces.com/api/v3`
- `TAD_OS_NATIVE_PROVIDER_API_KEY_ENV_NAME=ARK_API_KEY`
- `TAD_OS_NATIVE_MODEL=doubao-seed-2.0-pro`
- `TAD_OS_NATIVE_THINKING_TYPE=enabled`
- `TAD_OS_NATIVE_CLIENT_TIMEOUT_MS=120000`

说明：

- `tad_native` 会自动把 `providerBaseUrl` 规范成 `/chat/completions` 入口
- `tad_native` 支持按任务角色读取 scoped 环境配置，例如 `TAD_OS_NATIVE_PACK_BOOTSTRAP_MODEL`、`TAD_OS_NATIVE_CROSS_REVIEW_MODEL`
- 显式传入的 `llmBinding` 会覆盖默认环境配置
- 执行结果里会附带 `bindingDiagnostics`，可看到本次生效绑定、来源层级和实际请求地址
- 如果没有可用模型绑定、密钥环境变量或 provider 地址，会直接报错，不会回退到 Hermes

## 边界

- 这是工作区内自部署 MVP，不是多租户正式平台
- 当前更适合内部验证和建包期自动化，不直接作为企业正式主运行时
- 后续如果要接企业工作台，建议让 `TAD OS` 继续负责治理、审计、审批，执行器只负责执行
- Hermes 只读自己的 `.env.hermes-mvp`，不直接读取 school 运行绑定文件
- `tad_native` 通过显式注入客户端接入，不依赖 Hermes sidecar
- 后续如果要接自研 executor、企业已有 harness、CLI harness，原则上只新增 adapter，不改 `core-kernel`
