# TADOS-dismissal_1m-shadow新链接线实施任务单-v1-task_088-Adrian

- 任务编号：`task_088`
- 发起角色：`Adrian`
- 执行角色：`Ampere`
- 时间：`2026-04-25`
- 任务线：运行期后端分层重写准备
- 任务性质：具体实施任务单
- 是否允许直接改代码：是
- 汇报对象：`adrian`

## 1. 任务目标

本轮不是让你去“继续优化 School 业务文案”，也不是让你去“顺手补 weather / weekly / holiday”。

你本轮只做一件事：

> 把 `dismissal_1m` 的 `shadow` 新链，真实挂到正式入口上，并确保它只输出结构诊断，不改写正式主链的正文、检查和修补结果。

正式目标固定为：

```text
真实 prepare 入口
  -> pma-v2
  -> runtime-node-card-compiler
  -> tr-v2
  -> runtimeV2Shadow.prepare / runtimeV2Shadow.chain
```

---

## 2. 本轮硬边界

### 2.1 只做

- `dismissal_1m`
- `shadow` 结构链
- 真实入口接线
- 结构诊断返回

### 2.2 不做

- 不切正式主链
- 不改 `weekly_5m / holiday_30m`
- 不处理天气 provider 未调起问题
- 不改 `School` 文案口吻
- 不新增 `School` 业务语义到 `pma-v2 / runtime-node-card-compiler / tr-v2`
- 不让 `shadow` 触发第二次真实模型调用
- 不让 `shadow` 改写正式正文、正式 draft-check、正式 repair、正式 finisher

### 2.3 你不能自己判断的内容

你不能自己定义：

- 小学低段表达边界
- 初中表达边界
- 主题业务边界
- 天气动作边界

这些都不在本轮范围，本轮只接结构链，不定义业务合同。

---

## 3. 成功标准

你做完之后，必须同时满足：

1. `/api/v0/recommend-and-prepare` 的真实返回里能看到 `runtimeV2Shadow.prepare`
2. `/api/v0/run-main-chain` 的真实返回里能看到 `runtimeV2Shadow.chain`
3. `runtimeV2Shadow.chain.officialOutputChanged === false`
4. `dismissal_1m` 正式链可继续正常跑
5. `weekly_5m / holiday_30m` 仍走旧兼容路径，不被误切入 shadow

---

## 4. 逐文件改动顺序

| 顺序 | 文件 | 动作 |
| --- | --- | --- |
| 1 | `modules/pma/recommendation-adapter.js` | 建立真实 prepare 入口的 shadow 挂点 |
| 2 | `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js` | 补统一 bundle summary |
| 3 | `modules/tr/orchestrator.js` | 建立真实 main-chain 入口的 shadow 挂点 |
| 4 | `modules/tr-v2/prepare-runtime-session.js` | 细化 prepare 诊断对象 |
| 5 | `modules/tr-v2/load-runtime-execution-bundle.js` | 细化 bundle 加载诊断对象 |
| 6 | `modules/tr-v2/run-first-draft-node.js` | 补 firstDraft 结构诊断 |
| 7 | `modules/tr-v2/run-draft-check-node.js` | 补 draftCheck 结构诊断 |
| 8 | `modules/tr-v2/run-repair-node.js` | 补 repair 结构诊断 |
| 9 | `modules/tr-v2/run-finisher-node.js` | 补 finisher 结构诊断 |
| 10 | `modules/tr-v2/runtime-diagnostics.js` | 聚合 shadow 诊断 |
| 11 | `test/*` | 补定向测试与回归 |

---

## 5. 文件级任务明细

### 5.1 `modules/pma/recommendation-adapter.js`

#### 你要建立

- `buildRuntimeV2ShadowPrepareResult(...)`

#### 你要修改

- 在 `recommendAndPrepareWithPde(...)` 中：
  - 只有当 `managedRequestCandidate.managedRequest.packKind === "dismissal_1m"` 时，才尝试生成 shadow prepare 结果
  - 调 `prepareManagedRequestV2(...)`
  - 将结果挂到返回对象 `runtimeV2Shadow.prepare`

#### `runtimeV2Shadow.prepare` 必须包含

- `shadowEnabled`
- `shadowEligible`
- `shadowStatus`
- `packKind`
- `strategyEnvelopePresent`
- `factAdmissionSnapshotPresent`
- `managedRequestV2Present`
- `failureStage`
- `failureReason`

#### 你不要做

- 不改 `recommendation_result`
- 不改 `managed_request_candidate`
- 不改 `prepare_response`
- 不在这里拼任何 `School` 文案或业务提示

---

### 5.2 `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js`

#### 你要建立

- `buildRuntimeExecutionBundleSummary(...)`

#### 你要修改

- 在 `buildRuntimeExecutionBundle(...)` 返回对象中，新增稳定 summary：
  - `bundleSummary.bundlePresent`
  - `bundleSummary.cardCount`
  - `bundleSummary.cardNames`
  - `bundleSummary.sourceRefs`
  - `bundleSummary.profileMode`
  - `bundleSummary.serializedSize`

#### `profileMode` 本轮只允许

- `node_card_primary`
- `unsupported_pack_kind`

#### 你不要做

- 不在这里新增业务判断
- 不在这里解释 `packKind`
- 不在这里判断天气、年段、主题

---

### 5.3 `modules/tr/orchestrator.js`

#### 你要建立

- `buildRuntimeV2ShadowContext(...)`
- `runRuntimeV2ShadowChain(...)`

#### 你要修改一：`prepareSession(...)`

- 在正式 prepare 成功后，如果当前请求属于 `dismissal_1m` 且 shadow prepare 可用：
  - 调 `buildRuntimeExecutionBundle(...)`
  - 生成 `runtimeV2Shadow.prepare`
  - 将其挂到：
    - `response.runtimeV2Shadow.prepare`
    - `debug.runtimeV2Shadow.prepare`
    - `sessionStore.saveHandoff(...).prepareContext.runtimeV2ShadowPrepare`

#### 你要修改二：`runTrustedRuntimeMainChain(...)`

- 如果 handoffRecord 上已有 `runtimeV2ShadowPrepare.bundlePresent === true`
  - 串行调用：
    - `prepareRuntimeSession(...)`
    - `loadRuntimeExecutionBundle(...)`
    - `runFirstDraftNode(...)`
    - `runDraftCheckNode(...)`
    - `runRepairNode(...)`
    - `runFinisherNode(...)`
    - `buildRuntimeDiagnostics(...)`
  - 结果挂到最终返回对象 `runtimeV2Shadow.chain`

#### `runtimeV2Shadow.chain` 必须包含

- `shadowStatus`
- `bundlePresent`
- `firstDraftCardPresent`
- `draftCheckCardPresent`
- `repairCardPresent`
- `finisherCardPresent`
- `officialOutputChanged`
- `failureStage`
- `failureReason`
- `nodeResults`
- `diagnostics`

#### 硬要求

- `officialOutputChanged` 必须恒为 `false`
- shadow 失败不能让正式主链失败
- shadow 不允许二次调用真实模型

#### 你不要做

- 不动正式 `firstDraft`
- 不动正式 `draftCheck`
- 不动正式 `repair`
- 不动正式 `productionFinisher`

---

### 5.4 `modules/tr-v2/prepare-runtime-session.js`

#### 你要修改

- 把当前最简对象扩成稳定结构，至少包含：
  - `requestId`
  - `packKind`
  - `runtimeExecutionBundlePresent`
  - `sourceRefs`
  - `status`

#### 你不要做

- 不做业务解释

---

### 5.5 `modules/tr-v2/load-runtime-execution-bundle.js`

#### 你要修改

- 输出至少包含：
  - `loaded`
  - `bundlePresent`
  - `cardNames`
  - `serializedSize`
  - `profileMode`

#### 你不要做

- 不做业务兼容判断

---

### 5.6 `modules/tr-v2/run-first-draft-node.js`

#### 你要修改

- 输出至少包含：
  - `nodeId`
  - `cardPresent`
  - `inputFieldCount`
  - `contractKeys`
  - `status`

#### 你不要做

- 不调模型
- 不拼 prompt

---

### 5.7 `modules/tr-v2/run-draft-check-node.js`

#### 你要修改

- 输出至少包含：
  - `nodeId`
  - `cardPresent`
  - `obligationContractPresent`
  - `issueRouteMatrixPresent`
  - `status`

#### 你不要做

- 不跑正式 verdict

---

### 5.8 `modules/tr-v2/run-repair-node.js`

#### 你要修改

- 输出至少包含：
  - `nodeId`
  - `cardPresent`
  - `allowedPatchOperationsPresent`
  - `emptyOutputProtectionPresent`
  - `status`

#### 你不要做

- 不修改正式 repair 输出

---

### 5.9 `modules/tr-v2/run-finisher-node.js`

#### 你要修改

- 输出至少包含：
  - `nodeId`
  - `cardPresent`
  - `policyPresent`
  - `status`

#### 你不要做

- 不替换正式 finisher 输出

---

### 5.10 `modules/tr-v2/runtime-diagnostics.js`

#### 你要建立

- `buildRuntimeShadowDiagnostics(...)`

#### 你要修改

- 聚合输出至少包含：
  - `bundlePresent`
  - `cardPresence`
  - `nodeStatuses`
  - `serializedSize`
  - `shadowComparable`
  - `businessSemanticLeakDetected`

#### `businessSemanticLeakDetected` 本轮定义

- 仅判断 `tr-v2` shadow 输出对象里是否又混入了 `School` 文案性字段
- 不做文案质量判断

---

## 6. 本轮禁止改动文件

- `modules/tr/llm-node-router.js`
- `modules/tr/draft-checker.js`
- `modules/tr/repair-instruction-builder.js`
- `modules/tr/llm-handoff-builder.js`
- `packs/school-safety/request-compiler.js`
- `modules/tr/time-fact-network-verifier.js`
- `modules/tr/fact-resolver.js`

理由：

- 这些文件不是本轮 shadow 接线面
- 本轮先把真实入口挂通，再继续推进下一层
- 不允许在这轮把问题带回旧主链

---

## 7. 你要新增的测试

### 7.1 必新增

- `test/task-392-dismissal-runtime-v2-shadow-prepare-summary.test.js`
- `test/task-393-dismissal-runtime-v2-shadow-chain-diagnostics.test.js`
- `test/task-394-runtime-v2-shadow-does-not-change-official-output.test.js`
- `test/task-395-non-dismissal-does-not-enter-runtime-v2-shadow.test.js`

### 7.2 每个测试要测什么

- `392`
  - `dismissal_1m` 走真实 prepare 路径后，返回里有 `runtimeV2Shadow.prepare`
- `393`
  - `dismissal_1m` 走 main-chain 后，返回里有 `runtimeV2Shadow.chain`
- `394`
  - shadow 启用前后，正式正文和正式 verdict 不变
- `395`
  - `weekly_5m / holiday_30m` 本轮不会进入 shadow

### 7.3 必跑回归

- `node --test test/task-380-runtime-node-card-compiler-skeleton.test.js`
- `node --test test/task-381-tr-loads-node-cards-instead-of-heavy-school-bundle.test.js`
- `node --test test/task-384-packkind-is-load-key-not-school-business-key.test.js`
- `node --test test/task-385-weekly-holiday-legacy-path-still-runnable.test.js`
- `node --test test/tr-main-chain.test.js`

---

## 8. 交付时你必须回报的内容

你回报时必须按下面格式说清楚：

### 8.1 改了哪些文件

逐文件列出：

- 文件路径
- 新建了什么函数
- 修改了什么函数

### 8.2 shadow prepare 是否接通

必须明确说明：

- `runtimeV2Shadow.prepare` 是否已进入真实 prepare 返回
- 哪些字段稳定可见

### 8.3 shadow chain 是否接通

必须明确说明：

- `runtimeV2Shadow.chain` 是否已进入真实 main-chain 返回
- `officialOutputChanged` 是否恒为 `false`

### 8.4 非目标是否保持不变

必须明确说明：

- `weekly_5m / holiday_30m` 是否仍走旧路径
- 是否未动被禁止文件

### 8.5 测试结果

逐条列出执行的测试命令和通过情况。

---

## 9. 一句话结论

你这轮不是在“修 School 文案”，而是在给 `dismissal_1m` 接一条不会破坏正式链的新运行期 shadow 结构链。  
只要这轮接得干净，后面 `5m / 30m / 其他业务` 才有统一标准面可接，而不会重新把业务语义塞回主链。
