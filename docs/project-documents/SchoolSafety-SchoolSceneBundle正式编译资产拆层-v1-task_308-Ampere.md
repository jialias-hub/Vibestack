# task_308 / Ampere：School Scene Bundle 正式编译资产拆层 v1

## 1. 本轮目标

在 `task_307` 的接收层基础上，把豆包规范化材料继续整理成可编译的 Pack 资产骨架，但不切换请求期执行。

本轮只建立三层资产：

- `scene-bundle-core`
- `scene-bundle-locality-overlay`
- `scene-bundle-evidence-map`

这些资产当前只供 `Pack / DPF` 编译准备，不直接交给 `PMA / TR` 作为新规则路径。

## 2. 三层资产边界

### scene-bundle-core

- 存放全国通用或业务通用的核心场景。
- `T01 / T02 / T03 / T04 / T05 / T10` 使用工程现有 runtime ID。
- `T06 / T07 / T08 / T09` 进入 `pendingBundles`，不得作为 ready 执行资产。
- `teacherLeadPoints` 只作为参考候选，不是固定生成文案。
- `sourceEvidenceRefs` 不进入正文候选。

### scene-bundle-locality-overlay

- 只表达属地画像如何增强核心场景。
- 只使用占位概念，不绑定固定城市。
- 不能切换主题、不能改写 `packKind`、不能改写 `deliveryMode`。

### scene-bundle-evidence-map

- 只表达来源与证据关系。
- 证据文本不得进入生成正文。
- 属地证据只作为 overlay 追溯线索，不作为全国通用证据。

## 3. 本轮接线方式

- 新增 Pack 侧读取入口：`packs/school-safety/request-strategies/scene-bundle-asset-policy.js`
- `request-strategies/index.js` 暴露 `sceneBundleAssets`
- `modules/dpf/school-pack-request-artifacts.js` 编译出 `compiledSceneBundleAssetLayers`

`compiledSceneBundleAssetLayers` 当前标记为：

- `runtimeStatus = precompiled_assets_only`
- `requestTimeSelectionEnabled = false`
- `compileBoundary = pack_and_dpf_only`

因此它不会替换 `task_306` 的 `compiledSceneBundlePolicy`。

## 4. 验证结论

- 三层资产已建立。
- 固定属地词不会进入 core / overlay 资产正文。
- `sourceEvidenceRefs` 不进入正文候选。
- `T06 / T07 / T08 / T09` 不会被编译为 ready 可执行 bundle。
- `T02 / T03 / T04` 继续采用工程 runtime ID，不被豆包建议 ID 覆盖。
- `TR / PMA` 未改。
- 请求期仍保持 `compiledSceneBundlePolicy` 单一执行路径。
