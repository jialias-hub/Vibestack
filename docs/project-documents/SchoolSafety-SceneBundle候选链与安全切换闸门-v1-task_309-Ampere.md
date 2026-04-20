# task_309 / Ampere：School Scene Bundle 编译候选链与安全切换闸门 v1

## 1. 本轮目标

在 `task_307` 接收层和 `task_308` 三层资产基础上，把 `scene-bundle-core`、`scene-bundle-locality-overlay`、`scene-bundle-evidence-map` 推进到可编译、可模拟选择、可对照、可安全切换的准备态。

本轮默认不改变请求期生成行为：

- `PMA` 不调用新候选 selector。
- `TR` 不消费新候选层。
- `requestTimeSelectionEnabled` 固定为 `false`。
- `candidateSelectionMode` 固定为 `disabled`。
- `task_306` 的 `compiledSceneBundlePolicy` 仍是请求期执行路径。

## 2. 新增编译工件

`DPF` 新增 `compiledSceneBundleCandidateLayers`，来源只包括：

- `scene-bundle-core`
- `scene-bundle-locality-overlay`
- `scene-bundle-evidence-map`
- `school-runtime-theme-map`
- `school-rule-pack-reception-layer`

该工件包含：

- `requestTimeSelectionEnabled: false`
- `candidateSelectionMode: "disabled"`
- `candidateRuntimeGate`
- `candidateBundles`
- `pendingBundles`
- `localityOverlayIndex`
- `evidenceIndex`
- `guardrails`
- `compileWarnings`

`T06 / T07 / T08 / T09` 仍然只进入 `pendingBundles`，不得进入 `candidateBundles`。

## 3. 模拟 selector

新增 Pack 内部纯函数：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/scene-bundle-candidate-selector.js`

该 selector 只接受结构化输入和 `compiledSceneBundleCandidateLayers`，仅用于测试和内部模拟。

匹配条件包括：

- `themeCode`
- `runtimeThemeId`
- `packKind`
- `deliveryMode`
- `gradeBand`
- `dateRole`
- `weatherRole`
- `localityRoles`

天气、日期、属地只能过滤或增强当前主题候选，不能切换前端显式主题；pending 主题不会降级到其他主题。

## 4. 安全切换闸门

Pack 侧新增 `candidateRuntimeGate`：

- 默认模式：`disabled`
- 允许模式：`disabled`、`simulation_only`
- 禁止模式：`runtime_replace`、`runtime_merge`

正式启用前必须满足：

- ready 主题已复核
- pending 主题已解决或明确排除
- 属地词泄漏检查通过
- 证据进入正文检查通过
- 与 `task_306` 策略差异已复核

本轮不接环境变量，避免误开。

## 5. 对照报告

新增脚本：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-309-scene-bundle-candidate-report.js`

输出：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-309-scene-bundle-candidate-report.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-309-scene-bundle-candidate-report.md`

当前报告结论：

- ready bundle：6
- pending bundle：4
- `requestTimeSelectionEnabled = false`
- `candidateSelectionMode = disabled`
- 固定属地词泄漏：false
- 证据进入正文候选：false
- pending 主题被错误选中：false
- 旧 `compiledSceneBundlePolicy` 仍存在：true

## 6. 边界结论

- School 业务规则仍留在 `packs/school-safety`。
- `DPF` 只编译 Pack 侧资产，不新增 School 业务判断。
- `PMA / TR / 前端合同` 未改。
- 新候选链默认关闭，只能在测试或模拟报告中读取。
- 这轮只是把三层资产推进到安全切换前的准备态，不参与真实请求期生成。
