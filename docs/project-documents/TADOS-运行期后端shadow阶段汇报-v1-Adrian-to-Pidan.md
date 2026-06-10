# TADOS-运行期后端shadow阶段汇报-v1-Adrian-to-Pidan

- 汇报角色：`Adrian`
- 汇报对象：`Pidan`
- 时间：`2026-04-25`
- 关联任务：
  - `task_085`
  - `task_086`
  - `task_087`
  - `task_088`

## 1. 当前进展

运行期后端没有继续沿旧 `PMA / TR` 做局部补丁，而是已经进入**并行新链准备 + dismissal_1m shadow 接线实施**阶段。

目前已经完成四层工作：

1. 已固定重写启动边界
2. 已完成旧 `PMA / TR` 逐文件职责迁移盘点
3. 已完成 `dismissal_1m` 最小新链 shadow 接线方案
4. 已给 `Ampere` 下发具体到文件和函数的实施任务单

---

## 2. 这轮不是在做什么

这轮不是：

- 继续补旧 `TR` 的 School 语义
- 继续按坏样本逐条修
- 把 `weekly_5m / holiday_30m` 提前拉进新链
- 提前处理天气 provider 未真正调起的问题

这轮做的是：

- 先把 `dismissal_1m` 挂上一条真实可观察的 shadow 新链
- 用真实入口暴露 shadow 结构诊断
- 保证正式链不被影子链扰动

---

## 3. 为什么这样排顺序

我这边的判断没有变：

### 3.1 如果直接继续补旧主链

后面做 `weekly_5m / holiday_30m / 其他业务` 时，仍会重复出现：

- 主链持有业务语义
- 旧链兼容分支不断变厚
- 同类问题在不同业务里重复发生

### 3.2 如果先用 `dismissal_1m` 建标准面

后面复用的将不是某个 School 特例，而是：

- `strategyEnvelope`
- `factAdmissionSnapshot`
- `runtimeExecutionBundle`
- `firstDraftCard / draftCheckCard / repairCard / finisherCard`

这样以后变化的应该只是 **Pack 编译合同**，而不是运行期主链逻辑本身。

所以 `dismissal_1m` 在这里不是“优先照顾的业务特例”，而是**新运行期标准面的第一条灰度试点线**。

---

## 4. 当前已经守住的边界

### 4.1 新链边界

- `pma-v2` 不接 `School` 业务语义
- `runtime-node-card-compiler` 不接 `School` 业务语义
- `tr-v2` 不接 `School` 业务语义

### 4.2 业务边界

主题、年段、天气动作边界、repair 业务边界，仍要求来自 `Pack` 编译结果，而不是运行期三层自己解释。

### 4.3 验证边界

`Tracewatch` 后续不再允许自己写脚本重拼链路，只能走：

- `/api/v0/recommend-and-prepare`
- `/api/v0/run-main-chain`

---

## 5. 本轮给 Ampere 的任务口径

我已经把 `task_088` 写成可执行任务单，特点是：

- 不是概念单
- 是文件级、函数级、禁止项明确的执行单
- 明确规定哪些文件本轮能动，哪些文件本轮不能动

本轮 `Ampere` 只改：

- `modules/pma/recommendation-adapter.js`
- `modules/runtime-node-card-compiler/build-runtime-execution-bundle.js`
- `modules/tr/orchestrator.js`
- `modules/tr-v2/*`

本轮明确不动：

- `modules/tr/llm-node-router.js`
- `modules/tr/draft-checker.js`
- `modules/tr/repair-instruction-builder.js`
- `modules/tr/llm-handoff-builder.js`
- `packs/school-safety/request-compiler.js`
- `modules/tr/time-fact-network-verifier.js`

---

## 6. 这轮的验收标准

我给这轮定的验收点不是“文案是否已经足够自然”，而是结构是否成立：

1. 真实 prepare 返回里有 `runtimeV2Shadow.prepare`
2. 真实 main-chain 返回里有 `runtimeV2Shadow.chain`
3. `officialOutputChanged === false`
4. `dismissal_1m` 正式链不失稳
5. `weekly_5m / holiday_30m` 不被误切

也就是说，这轮先验的是**架构接线是否成立**，不是业务表达质量是否已经最终完成。

---

## 7. 当前仍然保留的风险判断

### 7.1 已知未解决

- 天气真实链路仍未接通
- `weekly_5m / holiday_30m` 仍在 legacy 兼容路径
- 旧 `TR` 兼容分支尚未完全退出

### 7.2 为什么这不影响当前顺序

因为这些问题如果现在一起拉进来，会重新把：

- shadow 接线
- 旧链清理
- 天气链路修复
- 其他模式迁移

混成一轮大杂糅，风险反而更高。

所以当前顺序仍然成立：

1. 先把 `dismissal_1m` shadow 标准面挂到真实入口
2. 再继续推进旧链职责迁移
3. 再单独处理天气真实链路
4. 最后把 `weekly_5m / holiday_30m` 迁到同一标准面

---

## 8. 我对后续的把握

我的判断是：

- 只修 `1m`，当然不够
- 但先用 `1m` 建标准运行期新链，是对的
- 只要我们继续守住“新增业务只补 Pack 合同，不改运行期主链”这条边界，后面不会再回到之前那种主链被业务写死的状态

换句话说：

这轮不是在“把 1m 单独做好”，而是在**把后续 5m、30m 和其他业务都要走的标准面先立起来**。

---

## 9. 当前我建议保持不变的治理策略

- 继续禁止往旧 `TR` 增加 `School` 业务语义
- 继续禁止没有合同就让 `Ampere` 自行决定业务边界
- 继续要求 `Tracewatch` 走真实入口验证
- 继续把 `dismissal_1m` 作为唯一 shadow 试点线
- 在天气真实链路未接通前，不宣布天气链已修好

---

## 10. 一句话结论

当前路线没有跑偏。  
我们不是在把 `dismissal_1m` 做成新的特例，而是在用它把运行期新链的标准接线面先立住。`task_088` 已经下发给 `Ampere`，下一步重点就是验证 shadow 结构链是否在真实入口上稳定可见，并且不扰动现有正式交付。
