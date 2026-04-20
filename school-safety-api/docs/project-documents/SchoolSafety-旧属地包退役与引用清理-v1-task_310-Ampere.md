# task_310 / Ampere：School 旧属地包退役与引用清理 v1

## 1. 本轮目标

在 `task_309` 完成后，清理旧属地包的运行时权威，避免旧城市包、旧区县 delta、旧 bounded district fact bundle 与新的 `scene-bundle-locality-overlay.v1.json` 形成双轨执行。

本轮仍不改变请求期生成行为：

- 不改 `TR / PMA / 前端入参 / TAD OS`。
- 不开启新候选链。
- `requestTimeSelectionEnabled = false`。
- `candidateSelectionMode = disabled`。
- 不替换 `compiledSceneBundlePolicy`。

## 2. 扫描结论

新增扫描脚本：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-310-retired-locality-reference-scan.js`

输出：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-310-retired-locality-reference-scan.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-310-retired-locality-reference-scan.md`

扫描结果：

- 扫描文件数：420
- 命中行数：13449
- 运行时仍有旧属地引用文件数：3
- 保留旧属地资料文件数：34
- 删除判断：`do_not_delete_legacy_locality_pack_files_in_task_310`
- 退役判断：`retain_with_trustedForRuntime_false_and_supersededBy_scene_bundle_locality_overlay`

当前仍有旧属地运行时引用的文件：

- `modules/tr/dashboard-data.js`
- `modules/tr/district-runtime.js`
- `modules/tr/fact-resolver.js`

因此本轮不直接删除旧属地资料。删除必须等到运行时引用、测试依赖、工厂依赖全部清理并通过测试后再做。

## 3. 退役方式

新增退役清单：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/retired-locality-pack-manifest.v1.json`

该清单明确：

- `trustedForRuntime = false`
- `supersededBy = scene-bundle-locality-overlay.v1.json`
- 旧 `cityPriorityProfile / districtPriorityProfile` 不再作为请求期主裁决权威
- 旧 `cityTemplateDelta / districtTemplateDelta` 不再作为运行时正文模板
- 旧 `bounded_district_fact_bundle` 不再直接下发为运行时事实结论

新增 Pack 侧策略入口：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/retired-locality-pack-policy.js`

`DPF` 新增非运行时状态工件：

- `compiledRetiredLocalityPackStatus`

该工件只用于说明旧属地包已退出运行时权威，不参与请求期生成。

## 4. 新属地增强方向

当前唯一新的属地增强方向是：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json`

旧属地资料只允许作为：

- 历史资料
- 工厂夹具
- 测试夹具

不得作为：

- 运行时权威
- 请求期主题切换来源
- 固定城市规则来源
- 直接生成事实来源

## 5. 测试

新增专项测试：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-310-retired-locality-pack.test.js`

覆盖：

- 旧属地包不再被 `DPF` 编译为运行时权威。
- 新属地增强唯一方向来自 `scene-bundle-locality-overlay.v1.json`。
- 保留旧资料必须标记为非运行时权威。
- `compiledSceneBundleCandidateLayers` 继续默认关闭。
- `T06 / T07 / T08 / T09` 继续 pending。
- `TR / PMA` 没有新增旧属地退役策略消费路径。
- 固定属地词不进入 ready candidate。
- 证据不进入正文候选。
- `.school-safety-agent-bus.json` 保持合法 JSON。

已通过：

- `node scripts/run-task-310-retired-locality-reference-scan.js`
- `node --test test/task-307-school-rule-pack-reception-layer.test.js test/task-308-scene-bundle-asset-layer.test.js test/task-309-scene-bundle-candidate-chain.test.js test/task-310-retired-locality-pack.test.js`
- `jq empty .school-safety-agent-bus.json`
- `jq empty test-results/task-310-retired-locality-reference-scan.json`

## 6. 本轮结论

旧属地包已退出 `DPF` 请求期运行时权威；新属地增强唯一方向指向 `scene-bundle-locality-overlay.v1.json`。

由于扫描仍发现旧 TR 文件、测试和工厂依赖，本轮不做物理删除。后续如要删除或归档，必须先清理这些引用并重新通过专项测试与全量测试。
