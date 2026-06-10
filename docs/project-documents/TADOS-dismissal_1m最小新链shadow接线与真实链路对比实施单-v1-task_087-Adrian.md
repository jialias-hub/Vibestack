# TADOS-dismissal_1m最小新链shadow接线与真实链路对比实施单-v1-task_087-Adrian

- 任务编号：`task_087`
- 角色：`Adrian`
- 时间：`2026-04-25`
- 任务线：运行期后端分层重写准备
- 任务性质：实施单
- 是否直接改代码：否
- 是否新增原则：否，本轮只把 `task_085 / task_086` 落成可执行接线单

## 1. 本轮为什么做

`task_085` 已经把新链骨架和对象写清楚，`task_086` 已经把旧 `PMA / TR` 的职责迁移位置拆清楚。

现在缺的不是继续讲原则，而是一张 **Ampere 可以直接照着接 dismissal_1m 新链 shadow 的实施单**。

本轮目标只有两个：

1. 让 `dismissal_1m` 在**不影响旧正式主链**的前提下，挂上一条并行 `shadow` 新链
2. 让 `Tracewatch` 后续能通过**真实入口**看到这条 shadow 链的结构诊断，而不是自己另写脚本重拼

---

## 2. 本轮不做什么

- 不切换正式交付主链
- 不让 `tr-v2` 直接替换旧 `tr`
- 不扩到 `weekly_5m / holiday_30m`
- 不处理天气 provider 未真正调起的问题
- 不改 `School` 文案口吻
- 不新增 `School` 业务语义到 `pma-v2 / runtime-node-card-compiler / tr-v2`
- 不让 `Tracewatch` 另写测试脚本重拼内部链路

---

## 3. 一句话执行口径

> 旧正式链继续原样运行；仅对 `dismissal_1m` 增挂一条 `pma-v2 -> runtime-node-card-compiler -> tr-v2` 的 shadow 结构链，并把 shadow 结果作为真实接口诊断返回，不改写正式正文、正式检查结论和正式修补结论。

---

## 4. 适用范围

### 4.1 本轮只接这条线

- `packKind = dismissal_1m`

### 4.2 本轮优先覆盖的真实样本面

- `traffic_safety + student_oral + primary_low`
- `traffic_safety + student_oral + junior_high`
- `food_safety + student_oral + primary_low`
- `food_safety + student_oral + junior_high`

### 4.3 本轮明确不进新链主路径

- `weekly_5m`
- `holiday_30m`
- weather 真实链路打通

---

## 5. 旧链与新链的关系

### 5.1 正式链

继续走当前正式入口：

```text
recommend-and-prepare -> 旧 PMA -> 旧 TR prepare -> run-main-chain -> 旧 TR first_draft / draft-check / repair / finisher
```

### 5.2 shadow 链

仅在正式链旁路追加：

```text
pma-v2 -> runtime-node-card-compiler -> tr-v2
```

### 5.3 本轮必须保证

- 正式 `prepare_response` 不因 shadow 失败变成失败
- 正式 `run-main-chain` 结果不因 shadow 失败变成失败
- shadow 只输出结构诊断，不写回正式正文
- shadow 不触发第二次真实模型生成

---

## 6. 逐文件实施顺序总表

| 先改 | 再改 | 联动改 | 本轮不动 |
| --- | --- | --- | --- |
| `modules/pma/recommendation-adapter.js` | `modules/tr/orchestrator.js` | `modules/pma-v2/build-managed-request-v2.js` | `modules/tr/llm-node-router.js` |
| `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js` | `modules/tr-v2/prepare-runtime-session.js` | `modules/pma-v2/index.js` | `modules/tr/draft-checker.js` |
|  | `modules/tr-v2/load-runtime-execution-bundle.js` | `modules/tr-v2/index.js` | `modules/tr/repair-instruction-builder.js` |
|  | `modules/tr-v2/run-first-draft-node.js` |  | `modules/tr/llm-handoff-builder.js` |
|  | `modules/tr-v2/run-draft-check-node.js` |  | `packs/school-safety/request-compiler.js` |
|  | `modules/tr-v2/run-repair-node.js` |  | `modules/tr/time-fact-network-verifier.js` |
|  | `modules/tr-v2/run-finisher-node.js` |  |  |
|  | `modules/tr-v2/runtime-diagnostics.js` |  |  |

---

## 7. 逐文件实施单

### 7.1 `modules/pma/recommendation-adapter.js`（先改）

- 为什么先改：
  - 这是正式 `/api/v0/recommend-and-prepare` 的实际接线点
  - shadow 必须从真实入口挂上，而不是另造入口
- 要建立什么：
  - 新增 `buildRuntimeV2ShadowPrepareResult(...)`
- 要修改什么：
  - 在 `recommendAndPrepareWithPde(...)` 里，当 `managedRequestCandidate.managedRequest.packKind === "dismissal_1m"` 时：
    1. 调 `prepareManagedRequestV2(...)`
    2. 产出 `runtimeV2Shadow.prepare`
    3. 把结果挂进返回对象
- 要删除什么：
  - 不删旧正式字段
- 输出字段必须固定为：
  - `shadowEnabled`
  - `shadowEligible`
  - `shadowStatus`
  - `packKind`
  - `strategyEnvelopePresent`
  - `factAdmissionSnapshotPresent`
  - `managedRequestV2Present`
  - `failureStage`
  - `failureReason`
- 本轮不要做：
  - 不要在这里拼任何 `School` 文案提示
  - 不要在这里解释年段、主题、天气
  - 不要把 shadow 失败升级成正式 prepare 失败

### 7.2 `modules/pma-v2/build-managed-request-v2.js`（联动改）

- 为什么联动改：
  - shadow prepare 摘要要稳定读取 `managedRequestV2`
- 要建立什么：
  - 若缺失，补一个中性 `managedRequestV2.requestId`
  - 补一个中性 `sourceRefs`
- 要修改什么：
  - 保证输出里只放中性对象，不透传 `School` 重业务包
- 要删除什么：
  - 不删正式旧链对象
- 本轮不要做：
  - 不增加 `School` prompt 语义

### 7.3 `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js`（先改）

- 为什么第二个先改：
  - shadow prepare 要判断 bundle 是否真正装出来
- 要建立什么：
  - 新增 `buildRuntimeExecutionBundleSummary(...)`
- 要修改什么：
  - `buildRuntimeExecutionBundle(...)` 除现有 bundle 外，再稳定产出：
    - `bundleSummary.bundlePresent`
    - `bundleSummary.cardCount`
    - `bundleSummary.cardNames`
    - `bundleSummary.sourceRefs`
    - `bundleSummary.profileMode`
    - `bundleSummary.serializedSize`
- `profileMode` 本轮只允许：
  - `node_card_primary`
  - `unsupported_pack_kind`
- 要删除什么：
  - 不删现有节点卡对象
- 本轮不要做：
  - 不在这里补 `School` 主题解释
  - 不在这里做 weather 判断

### 7.4 `modules/tr/orchestrator.js`（再改）

- 为什么这一步最关键：
  - 正式 `/api/v0/run-main-chain` 只能从这里把 shadow 诊断带出去
- 要建立什么：
  - 新增 `buildRuntimeV2ShadowContext(...)`
  - 新增 `runRuntimeV2ShadowChain(...)`
- 要修改什么：
  - 在 `prepareSession(...)` 成功拿到 `llmHandoff` 后：
    1. 读取 `request.runtimeV2Shadow.prepare` 或同等 shadow 输入
    2. 调 `buildRuntimeExecutionBundle(...)`
    3. 把 `runtimeV2Shadow.prepare` 挂进 `response`、`debug`、`sessionStore.saveHandoff(...).prepareContext`
  - 在 `runTrustedRuntimeMainChain(...)` 中：
    1. 若 handoffRecord 上有 `runtimeV2Shadow.prepare.bundlePresent=true`
    2. 串行跑 `tr-v2` 的五个 node runner
    3. 产出 `runtimeV2Shadow.chain`
    4. 挂进最终返回结果
- `runtimeV2Shadow.chain` 必须固定包含：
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
- `officialOutputChanged` 本轮必须恒为 `false`
- 要删除什么：
  - 不删除旧正式主链任何执行逻辑
- 本轮不要做：
  - 不让 shadow 决定正式 pass/fail
  - 不让 shadow 触发第二次模型调用
  - 不在这里新增 `dismissal_1m` 业务提示

### 7.5 `modules/tr-v2/prepare-runtime-session.js`（再改）

- 要建立什么：
  - 细化 `prepareRuntimeSession(...)` 的输入输出
- 要修改什么：
  - 输出至少包含：
    - `requestId`
    - `packKind`
    - `runtimeExecutionBundlePresent`
    - `sourceRefs`
    - `status`
- 本轮不要做：
  - 不解释 `School` 语义

### 7.6 `modules/tr-v2/load-runtime-execution-bundle.js`（再改）

- 要建立什么：
  - 稳定 `loadedBundleSummary`
- 要修改什么：
  - 输出至少包含：
    - `loaded`
    - `bundlePresent`
    - `cardNames`
    - `serializedSize`
    - `profileMode`
- 本轮不要做：
  - 不在这里补兼容业务判断

### 7.7 `modules/tr-v2/run-first-draft-node.js`（再改）

- 要建立什么：
  - 节点级 shadow 诊断输出
- 要修改什么：
  - 输出至少包含：
    - `nodeId`
    - `cardPresent`
    - `inputFieldCount`
    - `contractKeys`
    - `status`
- 本轮不要做：
  - 不调真实模型
  - 不拼 prompt

### 7.8 `modules/tr-v2/run-draft-check-node.js`（再改）

- 输出至少包含：
  - `nodeId`
  - `cardPresent`
  - `obligationContractPresent`
  - `issueRouteMatrixPresent`
  - `status`
- 本轮不要做：
  - 不跑正式 checker verdict

### 7.9 `modules/tr-v2/run-repair-node.js`（再改）

- 输出至少包含：
  - `nodeId`
  - `cardPresent`
  - `allowedPatchOperationsPresent`
  - `emptyOutputProtectionPresent`
  - `status`
- 本轮不要做：
  - 不改正式 repair 结果

### 7.10 `modules/tr-v2/run-finisher-node.js`（再改）

- 输出至少包含：
  - `nodeId`
  - `cardPresent`
  - `policyPresent`
  - `status`
- 本轮不要做：
  - 不跑正式 finisher 输出替换

### 7.11 `modules/tr-v2/runtime-diagnostics.js`（再改）

- 为什么要改：
  - 真实接口最终要看这里的聚合结果
- 要建立什么：
  - 新增 `buildRuntimeShadowDiagnostics(...)`
- 要修改什么：
  - 聚合输出至少包含：
    - `bundlePresent`
    - `cardPresence`
    - `nodeStatuses`
    - `businessSemanticLeakDetected`
    - `serializedSize`
    - `shadowComparable`
- `businessSemanticLeakDetected` 本轮含义固定为：
  - `tr-v2` 输出对象里是否又混入 `School` 文案性提示字段
- 本轮不要做：
  - 不判断具体哪句文案好不好

---

## 8. 本轮明确不要动的文件

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/time-fact-network-verifier.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/fact-resolver.js`

原因只有一个：本轮目标是**把 shadow 结构链接起来**，不是再回旧主链补业务点。

---

## 9. 返回对象新增字段口径

### 9.1 `/api/v0/recommend-and-prepare`

必须允许真实返回里出现：

```json
{
  "runtimeV2Shadow": {
    "prepare": {
      "shadowEnabled": true,
      "shadowEligible": true,
      "shadowStatus": "prepared",
      "packKind": "dismissal_1m",
      "strategyEnvelopePresent": true,
      "factAdmissionSnapshotPresent": true,
      "managedRequestV2Present": true
    }
  }
}
```

### 9.2 `/api/v0/run-main-chain`

必须允许真实返回里出现：

```json
{
  "runtimeV2Shadow": {
    "chain": {
      "shadowStatus": "completed",
      "bundlePresent": true,
      "officialOutputChanged": false,
      "nodeResults": {
        "firstDraft": {},
        "draftCheck": {},
        "repair": {},
        "finisher": {}
      }
    }
  }
}
```

---

## 10. 测试要求

### 10.1 Ampere 必写定向测试

- `test/task-392-dismissal-runtime-v2-shadow-prepare-summary.test.js`
  - 验证 `dismissal_1m` 在真实 prepare 路径上会挂 `runtimeV2Shadow.prepare`
- `test/task-393-dismissal-runtime-v2-shadow-chain-diagnostics.test.js`
  - 验证 `run-main-chain` 会挂 `runtimeV2Shadow.chain`
- `test/task-394-runtime-v2-shadow-does-not-change-official-output.test.js`
  - 验证 shadow 启用前后，正式正文与正式 verdict 不被改写
- `test/task-395-non-dismissal-does-not-enter-runtime-v2-shadow.test.js`
  - 验证 `weekly_5m / holiday_30m` 本轮不会误进新链 shadow

### 10.2 必跑回归

- `node --test test/task-380-runtime-node-card-compiler-skeleton.test.js`
- `node --test test/task-381-tr-loads-node-cards-instead-of-heavy-school-bundle.test.js`
- `node --test test/task-384-packkind-is-load-key-not-school-business-key.test.js`
- `node --test test/task-385-weekly-holiday-legacy-path-still-runnable.test.js`
- `node --test test/tr-main-chain.test.js`

---

## 11. 给 Tracewatch 的非任务复验指令

这部分**不单独记 task**，只作为 `task_087` 配套复验动作。

### 11.1 复验方式

- 只允许走真实入口：
  - `POST /api/v0/recommend-and-prepare`
  - `POST /api/v0/run-main-chain`
- 不允许自己写脚本重拼内部链路
- 不允许自己绕过正式入口直接调内部模块

### 11.2 复验样本

- `dismissal_1m + traffic_safety + student_oral + 小学低段`
- `dismissal_1m + traffic_safety + student_oral + 初中`
- `dismissal_1m + food_safety + student_oral + 小学低段`

### 11.3 必看字段

- `runtimeV2Shadow.prepare.shadowStatus`
- `runtimeV2Shadow.prepare.shadowEligible`
- `runtimeV2Shadow.prepare.managedRequestV2Present`
- `runtimeV2Shadow.chain.shadowStatus`
- `runtimeV2Shadow.chain.bundlePresent`
- `runtimeV2Shadow.chain.officialOutputChanged`
- `runtimeV2Shadow.chain.nodeResults.firstDraft.cardPresent`
- `runtimeV2Shadow.chain.nodeResults.draftCheck.cardPresent`
- `runtimeV2Shadow.chain.nodeResults.repair.cardPresent`

### 11.4 本轮通过标准

- `dismissal_1m` 真实入口能看到 shadow prepare 结果
- `dismissal_1m` 真实入口能看到 shadow chain 结果
- 正式正文与正式 verdict 没被 shadow 改写
- `weekly_5m / holiday_30m` 仍照旧正式可跑，没有被误切

---

## 12. 给 Ampere 的最小实施顺序

1. 先改 `modules/pma/recommendation-adapter.js`
   - 把 shadow prepare 从真实 prepare 入口挂进去
2. 再改 `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js`
   - 稳定输出 bundle summary
3. 再改 `modules/tr/orchestrator.js`
   - 把 shadow prepare / chain 从真实主链带出去
4. 再补 `modules/tr-v2/*`
   - 让每个节点只吐结构诊断，不跑真实模型
5. 最后补测试
   - 先定向，再回归

---

## 13. 一句话结论

`task_087` 的目标不是替换正式主链，而是把 `dismissal_1m` 的新链 shadow 真实挂到正式入口上，并把结构结果稳定暴露出来。这样我们后面继续重写时，既不会把 School 当前交付打坏，也不会再靠猜来判断新链有没有真正接上。
