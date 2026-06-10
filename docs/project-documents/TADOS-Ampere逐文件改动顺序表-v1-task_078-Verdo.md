# TADOS-Ampere逐文件改动顺序表 v1

- 任务编号：`task_078`
- 角色：`Verdo`
- 时间：`2026-04-25`
- 任务线：平台主线治理 + School API 交付保障
- 任务性质：实施排序单
- 是否直接改代码：否
- 是否新增原则：否，本轮只把 `task_077` 落成 Ampere 可执行顺序

## 1. 本轮为什么做

`task_077` 已经把两件事写死：

1. `effectiveRequiredPointObligationContract` 是 required point 唯一主判链
2. admitted fact 必须走 `provider admission -> compiled admission -> task plan usage` 的唯一正式通桥

现在缺的不是新原则，而是一张 **Ampere 可以直接照着改文件** 的顺序表。  
本轮目标就是把：

- 先改谁
- 为什么先改
- 每个文件只保留哪一个真相
- 哪些旧入口先降级
- 哪些旧入口下一轮再删

全部写清。

## 2. 本轮不做什么

- 不新增任何抽象口径
- 不改运行时代码
- 不补 prompt
- 不补 repair 话术
- 不新增 weather 专项捷径
- 不新增模板兜底
- 不把 `weekly_5m / holiday_30m` 混回当前交付线

## 3. 这轮改动归属

这轮**实际修改的是 `TAD OS` 主链仓库里的文档、记忆和总线**。  
后续给 `Ampere` 的实施顺序，覆盖两层：

- `TAD OS` 主链：`modules/tr/*`
- `School Pack` 编译层：`packs/school-safety/request-compiler.js`

也就是说：

- **本轮文档写在主链仓库**
- **后续实现同时涉及主链和 Pack**
- **本轮没有改任何 runtime 代码**

## 4. 一句话执行口径

> 先把 `request-compiler -> llm-handoff-builder -> draft-checker` 连成唯一主判链与唯一通桥，再做 provider admission 字段联动，最后清掉 `short-channel-policy` 的旧字符串主判；`fact-resolver` 本轮不动，不允许把 compiled admission 或 task plan usage 推回 provider 层。

## 5. 逐文件顺序总表

| 先改 | 联动改 | 后清理 | 本轮不动 |
| --- | --- | --- | --- |
| `packs/school-safety/request-compiler.js` | `modules/tr/time-fact-network-verifier.js` | `modules/tr/short-channel-policy.js` | `modules/tr/fact-resolver.js` |
| `modules/tr/llm-handoff-builder.js` |  |  |  |
| `modules/tr/draft-checker.js` |  |  |  |

## 6. 逐文件实施顺序

### 6.1 `packs/school-safety/request-compiler.js`（先改）

- 为什么先改：
  - `obligation` 的基础主合同在这里生成
  - `runtime extensions` 在这里生成
  - `compiled admission` 与 `task plan usage` 也在这里正式落地
  - 如果这层不先定，后面的 `handoff-builder` 和 `draft-checker` 都没有统一输入
- 目标函数：
  - `buildRequiredPointObligationContract(...)`
  - `selectDraftCheckContract(...)`
  - `buildWeatherFactAdmissionContract(...)`
  - `buildCompiledGenerationTaskPlan(...)`
  - `buildCompiledGenerationTaskPlanBridge(...)`
- 要保留的单一真相：
  - `effectiveRequiredPointObligationContract = merge(requiredPointObligationContract, requiredPointObligationContractExtensions)`
  - `compiled admission`
  - `task plan usage`
- 要降级的旧入口：
  - `exactRequired`
  - `semanticRequired`
  - 以 `weatherAdmissionContract / weatherFactUsedInTaskPlan / compiledWeatherFact` 代表整条 admitted fact 通桥真相的旧用法
- 要删除的重复入口：
  - 任何把 `requiredPointObligationContractExtensions` 当成“第二条主判链”的写法
  - 任何让 weather 专项字段继续承担“唯一通桥真相”的写法
- 本文件实施顺序：
  1. 先把 obligation 基础合同与 runtime extension 合并口径写实
  2. 再把 `compiled admission` 与 `task plan usage` 放进同一桥接对象
  3. 最后保留 `exactRequired / semanticRequired` 仅作兼容镜像，不再给下游主判
- 本轮不要顺手动：
  - `weekly_5m`
  - `holiday_30m`
  - prompt 文案
  - repair 文案

### 6.2 `modules/tr/llm-handoff-builder.js`（先改）

- 为什么第二个改：
  - 这层是 admitted fact 进入生成链前的主链 gate
  - 它必须在 `request-compiler` 定好桥后，才能改成消费统一桥，而不是继续看 weather 特判
- 目标函数：
  - `hasVerifiedWeatherFact(...)`
  - `resolveCompiledGenerationTaskPlanForHandoff(...)`
- 要保留的单一真相：
  - `llm-handoff-builder` 只负责**通用重编 gate**
  - 是否需要重编，必须看统一 admitted fact bridge 的变化，不看 weather 专项事实名
- 要降级的旧入口：
  - `hasVerifiedWeatherFact(...)`
  - “已有 plan 且没有 verified weather 就直接复用旧 plan”的专项判断
- 要删除的重复入口：
  - 任何按 `weather_now` 单点决定是否重编的 gate
- 本文件实施顺序：
  1. 先改 `resolveCompiledGenerationTaskPlanForHandoff(...)` 的触发条件
  2. 再让它统一走 `request-compiler.buildCompiledGenerationTaskPlanBridge(...)`
  3. 最后把 `hasVerifiedWeatherFact(...)` 降为兼容壳或直接改成中性 helper
- 本轮明确不动：
  - 这个文件里的其他文案拼装逻辑
  - 任何与本单无关的 prompt 句子

### 6.3 `modules/tr/draft-checker.js`（先改）

- 为什么第三个改：
  - 只有当前两层先把 obligation 与 admitted fact bridge 统一好，`draft-checker` 才能安全切到单一主判链
  - 否则会继续一边读新合同，一边偷偷走旧 fallback
- 目标函数：
  - `getDraftCheckObligationContract(...)`
  - required point 主循环（`checkRequiredPoints` 分支）
  - `isPointCoveredByRule(...)`
  - `isContractPointCovered(...)`
  - `isCompiledTaskPointCoveredByCoreMeaning(...)`
- 要保留的单一真相：
  - required point 是否覆盖，只看 `effectiveRequiredPointObligationContract`
  - `actionBoundaryRequired / validationMatrix` 只保留结构、格式、边界检查角色
- 要降级的旧入口：
  - `isPointCoveredByRule(...)`
  - `isContractPointCovered(semanticRequired)`
  - `isContractPointCovered(exactRequired)`
  - `isCompiledTaskPointCoveredByCoreMeaning(...)`
- 要删除的重复入口：
  - required point 主流程里的 fallback pass 分支
  - 任何“obligation 没命中，就改看旧字符串或旧 pointId 特判”的通过逻辑
- 本文件实施顺序：
  1. 先让 required point 主流程只认 obligation
  2. 再把旧链改成审计输出，不改写 verdict
  3. 最后保留 `validationMatrix / actionBoundaryRequired` 的次级检查
- 本轮不要顺手动：
  - repair 话术
  - 风格 issue 矩阵
  - 其他与 obligation 主判无关的检查器

### 6.4 `modules/tr/time-fact-network-verifier.js`（联动改）

- 为什么是联动改，不是先改：
  - provider 层不能先定义 compiled admission 或 task plan usage
  - 必须先等 `request-compiler` 和 `handoff-builder` 把正式真相定好，再回头把 provider admission 的字段形态对齐
- 目标函数：
  - `normalizeStructuredProviderResult(...)`
  - `tryStructuredWeatherProvider(...)`
  - `verifyTimeFact(...)`
- 要保留的单一真相：
  - 这里只产生 `provider admission`
  - 它只能返回 provider 侧事实、来源、命中、失败类和 admission envelope
- 要降级的旧入口：
  - `weatherFactAdmissionContract` 这类 weather 命名的 provider 合同别名
- 要删除的重复入口：
  - 任何既写 provider admission、又暗含 compiled admission 结论的字段
- 本文件实施顺序：
  1. 先保证 provider 结果只表达 provider 层结论
  2. 再把 weather 专名别名降为兼容读取
  3. 等下游全部改完后，再删除旧别名
- 本轮不要做：
  - 新增 weather 专项逻辑
  - 新增业务主题判断
  - 把 Pack admission policy 上推到 verifier

### 6.5 `modules/tr/short-channel-policy.js`（后清理）

- 为什么后清理：
  - 在 `draft-checker` 真正切到 obligation 主判之前，这个文件还承担旧兼容调用
  - 提前删，容易把迁移过程打断
- 目标函数：
  - `isRequiredPointCovered(...)`
  - `getCompressedRequiredPointText(...)`
- 要保留的单一真相：
  - `getCompressedRequiredPointText(...)` 仍可作为压缩表达或显示辅助
  - 它不是 required point 主判链
- 要降级的旧入口：
  - `isRequiredPointCovered(...)`
  - `draft-checker` 对该 helper 的主流程调用
- 要删除的重复入口：
  - required point 的字符串命中主判 helper
- 本文件实施顺序：
  1. 先在 `draft-checker` 停止主调用
  2. 再把这里降成兼容审计 helper
  3. 下一轮再删 `isRequiredPointCovered(...)`
- 额外提醒：
  - 不要误删 `getCompressedRequiredPointText(...)`
  - 它还被 `template-resolver`、Pack 模板提供器和测试读取

### 6.6 `modules/tr/fact-resolver.js`（本轮不动）

- 为什么本轮不动：
  - 这层负责 provider 事实编排，不负责 compiled admission 和 task plan usage
  - 现在去改它，最容易把三层真相重新混回一层
- 目标函数：
  - `resolveTimeFacts(...)`
  - `buildSyntheticWeatherNowFact(...)`
  - `buildWeatherResolveDiagnostics(...)`
- 要保留的单一真相：
  - provider 层编排只产出 `timeFacts[]`、`networkCheck`、`providerAttempt(s)` 和 trace 诊断
- 要降级的旧入口：
  - `weatherResolveDiagnostics.*` 只能作 trace 样本诊断，不能再被上游当作 admitted fact 通桥 verdict
- 要删除的重复入口：
  - 本轮不删
- 明确禁止：
  - 不要把 `compiled admission`
  - 不要把 `task plan usage`
  - 不要把 Pack 主题相关性判断
  - 写回这个文件

## 7. Tracewatch 对应复验表

| 专项 | 必看层 | 必看文件/对象 | 必输出字段 | 通过标准 |
| --- | --- | --- | --- | --- |
| obligation 主判链专项复验 | Pack 编译 + TR 检查 | `packs/school-safety/request-compiler.js`、`modules/tr/draft-checker.js` | `obligation generated`、`checker issue`、`repair route` | natural paraphrase 命中 obligation 时，不再被旧字符串链误判缺失 |
| admitted fact 通桥专项复验 | provider / compiled / usage 三层 | `modules/tr/time-fact-network-verifier.js`、`packs/school-safety/request-compiler.js`、`modules/tr/llm-handoff-builder.js` | `provider admission`、`compiled admission`、`task plan usage`、`obligation generated`、`checker issue`、`repair route` | provider admitted、compiled admitted、task plan used 三层不再混看，weather 只作为样本，不再作为专项桥 |
| `dismissal_1m` 真实链路专项复验 | 全链 | 上述已改文件联动 | `provider admission`、`compiled admission`、`task plan usage`、`obligation generated`、`checker issue`、`repair route` | required point 主判与 admitted fact 通桥在真实链路上同时成立，不靠旧 helper 放行 |

## 8. 旧链退场顺序表

| 立即降级 | 暂留兼容 | 下一轮删除 |
| --- | --- | --- |
| `packs/school-safety/request-compiler.js` 中把 `exactRequired / semanticRequired` 当主判镜像的用法 | `packs/school-safety/request-compiler.js` 输出的 `exactRequired / semanticRequired` 镜像字段 | `draft-checker` 主流程里对 `exactRequired / semanticRequired` 的 pass 依赖 |
| `modules/tr/llm-handoff-builder.js:hasVerifiedWeatherFact(...)` | `request-compiler` 中的 `weatherAdmissionContract / weatherFactUsedInTaskPlan / compiledWeatherFact` 作为 weather 样本 trace | `modules/tr/llm-handoff-builder.js:hasVerifiedWeatherFact(...)` |
| `modules/tr/draft-checker.js:isPointCoveredByRule(...)` | `modules/tr/time-fact-network-verifier.js` 中 weather 命名的 provider admission 别名 | `modules/tr/draft-checker.js:isPointCoveredByRule(...)` |
| `modules/tr/draft-checker.js` 中 `isContractPointCovered(semanticRequired / exactRequired)` pass 分支 | `modules/tr/fact-resolver.js:weatherResolveDiagnostics.*` 仅保留 trace 诊断值 | `modules/tr/draft-checker.js` 中 `isContractPointCovered(...)` 的 required point pass 用法 |
| `modules/tr/short-channel-policy.js:isRequiredPointCovered(...)` | `modules/tr/short-channel-policy.js:isRequiredPointCovered(...)` 过渡期只留兼容审计 | `modules/tr/short-channel-policy.js:isRequiredPointCovered(...)` |

## 9. 给 Ampere 的最小实施顺序

1. 先改 `packs/school-safety/request-compiler.js`
   - 先把 obligation 主链和 admitted fact bridge 真相定在 Pack 编译层
2. 再改 `modules/tr/llm-handoff-builder.js`
   - 让主链只消费统一 bridge，不再看 weather 特判
3. 再改 `modules/tr/draft-checker.js`
   - 让 required point 主流程只认 obligation
4. 然后联动 `modules/tr/time-fact-network-verifier.js`
   - 只做 provider admission 字段形态对齐，不改业务判断
5. 最后清理 `modules/tr/short-channel-policy.js`
   - 停止主判调用，保留压缩辅助，删除旧字符串 verdict helper
6. `modules/tr/fact-resolver.js` 本轮不动
   - 只观察，不承担本轮 bridge 真相迁移

## 10. 这一轮明确不要动的文件

以下文件不在本轮实施排序内，先不要一起搅进来：

- `modules/tr/template-resolver.js`
- `modules/tr/repair-instruction-builder.js`
- `modules/tr/llm-node-router.js`
- `packs/school-safety/runtime/template-provider.js`
- `weekly_5m` 分支
- `holiday_30m` 分支
- 任何 prompt 文案、repair 文案、业务句

## 11. 最终裁决

1. `task_078` 不是新原则裁决，而是 `task_077` 的实施排序单。
2. 真正的先后顺序固定为：
   - `request-compiler`
   - `llm-handoff-builder`
   - `draft-checker`
   - `time-fact-network-verifier`
   - `short-channel-policy`
3. `fact-resolver` 本轮不动，避免把 provider admission、compiled admission、task plan usage 重新混层。
4. `Ampere` 必须按这个顺序实现，`Tracewatch` 必须按三类专项和六层字段复验，不再混看。
