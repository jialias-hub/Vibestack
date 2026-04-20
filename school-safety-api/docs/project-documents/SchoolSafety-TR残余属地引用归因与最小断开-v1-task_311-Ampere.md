# SchoolSafety TR 残余属地引用归因与最小断开 v1

任务：task_311 / Ampere

## 目标

承接 task_310 的扫描结果，对 3 个 TR 残余属地引用文件逐个归因：

- `modules/tr/dashboard-data.js`
- `modules/tr/district-runtime.js`
- `modules/tr/fact-resolver.js`

判断标准：

- 若仍参与生成链路，做最小断开。
- 若只是看板或历史事实展示，标记为非运行时权威，并调整测试口径。

## 归因结果

### dashboard-data.js

结论：不参与成稿执行链。

该文件读取区域复制与队列资料，是看板和历史进度展示入口，不是生成链路入口。本轮已在文件顶部标注：

- 不参与成稿执行链
- 旧属地资料不具备运行时权威
- 新属地增强方向以 `scene-bundle-locality-overlay.v1.json` 为准

### district-runtime.js

结论：原先通过 `orchestrator.js` 参与生成链路，本轮已断开。

task_310 后它仍被 `orchestrator.js` 引用，用于构造旧 `cityContext / districtContext`，随后会进入 `fact-resolver` 和模板补写路径。本轮处理后：

- `orchestrator.js` 不再引用 `district-runtime.js`
- `fact-resolver.js` 不再引用 `district-runtime.js`
- `district-runtime.js` 仅作为历史区域复制测试与兼容资料读取工具保留
- 该模块不再作为成稿权威来源

### fact-resolver.js

结论：仍参与通用事实与时间事实解析，但不再启用旧属地包权威。

本轮移除 `fact-resolver.js` 对旧属地运行时工具的依赖，不再从旧 city/district pack 生成可影响正文的 `preferredSignals`。现在它只返回非权威诊断：

- `active = false`
- `trustedForRuntime = false`
- `participatesInGeneration = false`
- `supersededBy = scene-bundle-locality-overlay.v1.json`

## 最小断开点

### orchestrator

`orchestrator.js` 不再构造旧属地运行时上下文：

- `policyContext.cityContext = null`
- `policyContext.districtContext = null`
- 新增 `legacyLocalityRuntimeStatus` 作为诊断状态

### fact-resolver

`fact-resolver.js` 不再读取旧属地包排序、模板差异和 fact bundle 对齐信息，只返回退役状态的 city/district fact context。

### template-resolver

`template-resolver.js` 增加保护：

- `active !== true` 不补写正文
- `trustedForRuntime === false` 不补写正文
- `participatesInGeneration === false` 不补写正文

## 测试口径调整

旧区域复制测试不再证明旧属地包能够补写正文，改为证明：

- 即使注入旧城市包或区县包，正文也不会被旧属地资料补写。
- `policyContext.cityContext / districtContext` 保持为空。
- `cityFactContext / districtFactContext` 只作为非权威诊断存在。

新增专项测试：

- `test/task-311-tr-locality-reference-disconnect.test.js`

新增归因脚本：

- `scripts/run-task-311-tr-locality-reference-attribution.js`

输出：

- `test-results/task-311-tr-locality-reference-attribution.json`
- `test-results/task-311-tr-locality-reference-attribution.md`

当前归因报告显示：

- `dashboardParticipatesInGeneration = false`
- `districtRuntimeParticipatesInGeneration = false`
- `factResolverOldLocalityAuthorityEnabled = false`
- `trOldLocalityPackCanAffectDraft = false`

## 边界

本轮没有改：

- PMA
- 前端入参合同
- TAD OS 通用主链
- School Pack 新候选链开关

`requestTimeSelectionEnabled` 继续为 `false`，`candidateSelectionMode` 继续为 `disabled`。

## 结论

TR 中 task_310 扫出的 3 个残余属地引用已完成归因：看板入口标记为非权威，旧属地运行时工具与 fact-resolver 的正文影响链路已最小断开。旧属地包不再能补写成稿正文，新属地增强方向继续唯一指向 `scene-bundle-locality-overlay.v1.json`。
