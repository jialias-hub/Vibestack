# task_315 / Ampere：School 地区身份链路补齐与旧隐式兜底替代 v1

## 1. 任务目标

补齐真实请求里的地区身份链路，让 `region.provinceCode / region.cityCode` 能稳定进入编译后的准入上下文，恢复真实请求进入 `TR first_draft` 前的准入能力。

本轮只修：

- 地区身份信息如何进入编译上下文

本轮不做：

- 地区包执行
- 旧属地包运行时权威恢复
- PMA / TR 业务逻辑调整
- 模型路由调整
- 新 scene bundle 候选链启用

## 2. 问题归因

### 2.1 真实前端字段并没有丢

从 `task_314` 真实样本可确认，前端原始字段里已有：

- `prv`
- `city`

例如真实样本中已有：

- `prv = 江苏省`
- `city = 苏州市`

所以问题不是“前端没传”。

### 2.2 丢失点发生在地区身份代码推导阶段

`request-compiler.resolvePrepareAdmissionRegion(...)` 的主路径本来就支持：

- 先读前端省市名称
- 再用 `compiledArtifacts.regionBindingIndex` 做名称到代码的映射

但当前实际编译出的 `regionBindingIndex` 有两个问题：

1. 直接独立调用编译时，Pack profile 默认来源不稳定，可能拿到空 profile。
2. 即使拿到默认 Pack profile，`weatherFactProvider.regionBindings` 当前只覆盖杭州系，无法补出 `江苏省 / 苏州市` 这类真实样本代码。

因此真实链路出现：

- `provinceName / cityName` 已进编译上下文
- 但 `provinceCode / cityCode` 仍为空
- PMA 准入阶段把请求判成 `partial_candidate`

### 2.3 旧链路曾经隐式补出的，不应整体接回

这轮没有恢复旧属地包执行路径，也没有恢复旧 district runtime 权威。

提取出来并补回主链的，只是：

- “地区身份映射”这一个能力

而不是：

- 地区规则执行
- 地区模板执行
- 旧属地优先级裁决

## 3. 实现方式

### 3.1 DPF 默认 Pack profile 来源补稳

文件：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`

新增 School 专属默认 Pack profile 回退：

- 优先使用 `options.packProfile`
- 再用 `options.packBundle.packProfile`
- 再用 `getActivePackProfile()`
- 若以上都为空，则回退到
  - `packs/school-safety/profiles/school-safety-pack-profile-v1.json`

这样可避免直接编译时拿到空 profile，导致编译物变成空壳。

### 3.2 新增“身份索引补充层”，只做名称到代码映射

仍在同一文件中，补充读取：

- `packs/school-safety/knowledge/fact-source/*.json`

只提取其中 `scope` 里的：

- `provinceName -> provinceCode`
- `cityName -> cityCode`
- `districtName -> districtCode`

作为 `regionBindingIndex` 的补充身份索引。

这一步的职责是：

- 补地区身份代码

不是：

- 恢复地区包执行权
- 恢复旧属地运行时权威

### 3.3 request-compiler 主路径保持不变

`request-compiler.resolvePrepareAdmissionRegion(...)` 没有改成新规则链，只继续消费：

- `compiledArtifacts.regionBindingIndex`

因此本轮仍然符合既有边界：

- DPF 编译身份索引
- request-compiler 消费编译结果
- PMA 只看编译后的准入上下文

## 4. 修复前后对照

### 4.1 修复前

真实前端字段中已有：

- `prv = 江苏省`
- `city = 苏州市`

编译前有：

- `provinceName = 江苏省`
- `cityName = 苏州市`

编译后缺：

- `region.provinceCode`
- `region.cityCode`

结果：

- `candidateStatus = partial_candidate`
- 无法进入 `prepare`
- 无法进入 `TR first_draft`

### 4.2 修复后

同样输入下，编译后的 `prepareAdmission.resolvedRegion` 已能得到：

- `provinceCode = 320000`
- `cityCode = 320500`

结果：

- `candidateStatus = ready_candidate`
- `prepare_response.status = ready`
- 真实请求不再因为缺地区身份代码卡在准入前

## 5. 边界确认

本轮明确保持不变：

- `compiledRetiredLocalityPackStatus.oldLocalityPackRuntimeAuthorityEnabled = false`
- `compiledSceneBundleCandidateLayers.requestTimeSelectionEnabled = false`
- `compiledSceneBundleCandidateLayers.candidateSelectionMode = disabled`

也就是说：

- 旧属地包没有重新获得执行权
- 新 scene bundle 候选链没有被开启
- 主链职责没有被污染

## 6. 验证

### 6.1 定向测试

```bash
node --test /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-315-region-identity-context-fix.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-248-structured-prepare-admission.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-306-scene-bundle-single-authority.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-310-retired-locality-pack.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-311-tr-locality-reference-disconnect.test.js /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-313-ark-chat-seed2-provider.test.js
```

结果：

- `30/30 pass`

### 6.2 JSON 校验

```bash
jq empty /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/.school-safety-agent-bus.json
```

结果：

- 通过

### 6.3 本地探针结论

以真实前端样本：

- `江苏省 / 苏州市 / 小学二年级 / 交通安全 / 3/200`

验证后，已得到：

- `candidateStatus = ready_candidate`
- `prepareStatus = ready`
- `provinceCode = 320000`
- `cityCode = 320500`

## 7. 产物

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test/task-315-region-identity-context-fix.test.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-地区身份链路补齐与旧隐式兜底替代-v1-task_315-Ampere.md`
