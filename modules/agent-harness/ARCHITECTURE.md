# Agent Harness Architecture

## 定位

这里明确分成两层，而且后续必须一直保持这个边界：

- `TAD Core Agent Kernel`
  - 属于 `TAD OS` 自研核心 harness
  - 负责任务合同、上下文编译、模型治理、结果校验、治理反馈、自循环编排
  - 决定 `做什么、能做多远、什么不能越界`
- `Execution Harness`
  - 属于外部或可替换执行 harness
  - 当前已支持两类正式实现：`Hermes sidecar` 与 `tad_native executor`
  - 负责真正把 prompt 发给模型、调工具、拿回结果
  - 只负责 `怎么执行`

一句话说清：

- `Core Kernel` 负责可信控制
- `Execution Harness` 负责执行能力

## 当前配合模式

当前代码采用 `kernel + adapter registry + executor harness` 三段式：

1. `core-kernel/*`
   - 把资料、阶段结果、治理反馈编译成标准任务执行对象
   - 生成严格输出合同
   - 生成模型治理策略
2. `adapter-registry.js`
   - 只负责选择执行 harness
   - 当前默认是 `hermes`
   - 已支持 `hermes` 与 `tad_native`
   - 后续可接自研 executor、企业自有多 agent harness、CLI harness
3. `hermes-adapter.js`
   - 把通用执行对象翻译成 Hermes sidecar 请求
   - 不拥有业务规则，不拥有可信裁决权
4. `tad-native-adapter.js`
   - 把通用执行对象翻译成 TAD 自研原生执行请求
   - 不拥有业务规则，不拥有可信裁决权

## 职责边界

### 自研核心 Agent Harness

只做这些：

- 任务类型定义
- 输入输出合同
- 业务上下文压缩
- 治理反馈链
- 多阶段编排
- 输出校验
- 越权阻断

绝对不做这些：

- 不依赖某个具体 executor 的 prompt 格式
- 不把 Hermes profile 当核心领域模型
- 不把某个供应商的模型接口写进主逻辑判断

### Hermes Harness

只做这些：

- 执行单次 agent 任务
- 使用 Hermes 自己的 profile/toolset/runtime
- 返回模型原始结果

绝对不做这些：

- 不决定 Pack 是否可信
- 不决定是否可发布
- 不决定是否能影响正式 Pack
- 不接管前置链编排逻辑

### TAD Native Harness

只做这些：

- 执行单次原生 agent 任务
- 接收 `core-kernel` 标准执行对象
- 通过 `runTask(adapterRequest)` 返回标准结果

绝对不做这些：

- 不偷偷回退到 Hermes
- 不跳过核心输出合同校验
- 不在 adapter 内自行做可信裁决

## 扩展规则

如果以后接新的 harness，必须满足同一套最小合同：

- 输入：接受 `core-kernel` 生成的标准 `taskExecution`
- 输出：返回 `finalResponseText + finalResponseJson + adapterResponse`
- 不允许 executor 自己修改核心治理判断
- 不允许 executor 跳过输出合同校验

这意味着以后无论接：

- 自研 TAD executor
- 企业已有多 agent harness
- CLI agent runner
- 其他 sidecar

都只需要新增一个 adapter，不需要改 `core-kernel` 的可信控制逻辑。

## 为什么这样设计

这样做的目的只有四个：

- `轻`：核心只保留可信控制，不把执行器逻辑揉进去
- `快`：切 executor 不需要重写编排和治理
- `稳`：模型输出先过核心合同，不让 executor 直接把脏结果推进主流程
- `可扩展`：后面接 Hermes 之外的 harness，只新增 adapter
