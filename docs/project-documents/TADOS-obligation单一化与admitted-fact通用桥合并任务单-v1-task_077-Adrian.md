# TADOS obligation 单一化与 admitted fact 通用桥合并任务单 v1

- 任务编号：`task_077`
- 角色：`Adrian`
- 时间：`2026-04-25`
- 任务性质：合并派单
- 是否直接改代码：否
- 本轮目标：把原计划分开的两张任务单合并成一张详细任务单，作为后续 `Verdo -> Ampere -> Tracewatch` 的统一执行依据

## 1. 任务背景

`Pidan` 已正式拍板，项目进入 **清理 + 修护模式**，并明确：

- `dismissal_1m` 是当前唯一交付线
- `weekly_5m` 是受控验证线
- `holiday_30m` 是实验线
- 后续修复必须先明确是在修：
  - 合同
  - 桥接
  - 主链污染
  - 模板写死
  - 旧链未退

同时，`Adrian` 的全盘审计已经确认：

- required point 仍是多套机制并存：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:340`、`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:1740`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/short-channel-policy.js:244`、`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:2300`
- 运行期事实桥仍是 weather 特判，不是通用 admitted fact 桥：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:204`

所以这两张原本分开的任务单，本质上属于 **同一条治理线的上下两段**：

1. 先收敛“义务合同只保留一条主判链”
2. 再收敛“事实准入只保留一条通用桥”

如果继续分成两张孤立任务单，实施时仍然容易变成：

- 先在 required point 层单独补
- 再在 weather 或某个运行事实层单独补
- 最后又回到多套并行机制

因此，本轮正式改为一张合并任务单。

## 2. 一句话任务定义

> 由 `Verdo` 输出一份合并裁决，统一定义 **required point obligation 的单一真相** 与 **admitted fact 进入 compiled task plan 的单一真相**，明确旧链退场顺序、主链边界、Pack 边界、实施顺序与专项复验口径；后续 `Ampere` 只能按该合并裁决实现，`Tracewatch` 只能按该合并裁决复验。

## 3. 四问先答

### 3.1 这是什么问题

这是一个 **合同单一化 + 通用桥单一化** 的合并治理问题，不是天气单点问题，也不是 required point 单点问题。

### 3.2 属于哪一层

- `Pack / request-compiler`：定义 obligation 合同与 admitted fact 编译边界
- `TR / llm-handoff-builder`：定义运行期事实重编 gate 与桥接触发
- `TR / draft-checker`：消费 obligation，不得再保留旧 required point 主判链

### 3.3 是否触及 pack-neutral

是。只要主链还保留：

- School 主题语义专判
- weather 特判桥
- 多套 required point 判定真相

就仍然违反 `pack-neutral`。

### 3.4 能否防止以后复现

能。因为这单治理的不是“某个样本为什么坏”，而是：

- obligation 到底谁说了算
- admitted fact 到底谁说了算
- 旧链何时彻底退出

## 4. 本单要解决的根问题

本单必须一次回答清楚下面五件事。

### 4.1 required point 的唯一主判链是什么

必须明确：

- `requiredPointObligationContract`
- `requiredPointObligationContractExtensions`
- `exactRequired`
- `semanticRequired`
- `actionBoundaryRequired`
- `validationMatrix`
- `isRequiredPointCovered()`
- `isSpecialPointCovered()`

它们之间的正式主次关系是什么。

硬要求：

- obligation 必须成为唯一主判链
- 旧链只能保留为迁移期兼容层
- 兼容层必须定义明确退场条件

### 4.2 admitted fact 进入生成链的唯一桥是什么

必须明确：

- provider admitted
- compiled admitted
- task plan used

这三层分别归谁定义，在哪一层转换，谁能触发重编，谁不能。

硬要求：

- 不允许继续保留 weather 专项桥作为长期主路径
- 必须定义一个通用 admitted fact -> compiled task plan bridge
- weather 只能作为第一批样本，不再拥有长期特殊地位

### 4.3 Pack 与 TR 的职责边界怎么重新写死

必须明确：

- Pack 负责什么
- request-compiler 负责什么
- llm-handoff-builder 负责什么
- draft-checker 负责什么
- llm-node-router 不能再做什么

### 4.4 旧链怎么退，不允许一边新增一边保留

必须明确：

- 哪些旧 helper 立刻降级
- 哪些旧 helper 暂时只读
- 哪些旧 helper 可以保留到兼容层
- 哪些旧 helper 必须在后续任务里删除

### 4.5 验收口径如何分层

必须明确区分：

1. provider admission
2. compiled admission
3. task plan usage
4. obligation generated
5. draft-check obligation missing
6. repair route chosen

后续任何复验，不允许再把这些层混成一个字段看。

## 5. 任务边界

## 5.1 本单允许做的事

- 做正式裁决
- 做层级归属
- 做迁移顺序
- 做退场清单
- 做实现切片
- 做专项复验口径

## 5.2 本单不允许做的事

- 不直接实现代码
- 不直接改 weather / food / traffic / home 的业务句
- 不新增主链特判
- 不写任何 School 推荐句
- 不写任何模板句替代方案
- 不把 `holiday_30m` 混进当前交付线验收

## 6. 必须引用并处理的现有断点

`Verdo` 在裁决时必须正面处理以下代码现实，不能跳过：

### 6.1 required point 并行链

- obligation 合同生成：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:340`
- contract 选择与 fallback：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:1740`
- 旧字符串命中：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/short-channel-policy.js:244`
- `draft-checker` 主流程：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/draft-checker.js:2300`

### 6.2 admitted fact / weather 运行桥

- handoff 重编 gate：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-handoff-builder.js:204`
- compiled task plan 构建：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:3389`
- bridge 构建：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:3573`
- 当前天气 admission 合同：`/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js:2575`

### 6.3 真实复验证据

- Task 71 合并真实复验：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md:1`
- Task 76A 三层口径修正：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-天气义务闭环复验口径修正-v1-task_076A-Tracewatch.md:1`
- 总体审计基线：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-主链与SchoolPack全盘架构冲突审计-v1-Adrian.md:1`
- 清理与修护治理基线：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/TADOS-清理与修护模式治理基线-v1-Pidan.md:1`

## 7. `Verdo` 必须交付的产物

本单只接受一份合并裁决，不接受拆回两张文档。

必须交付：

1. **一份正式裁决文档**
   - obligation 单一化
   - admitted fact 通用桥
   - 旧链退场顺序
   - 主链与 Pack 分层

2. **一份最小实施清单**
   - 给 `Ampere`
   - 必须按文件层列出
   - 必须区分：
     - 先改
     - 后改
     - 暂不改

3. **一份专项复验清单**
   - 给 `Tracewatch`
   - 只允许按专项复验
   - 不再做混合大复验

4. **一份退场清单**
   - 哪些 helper 退为兼容层
   - 哪些 helper 后续删除
   - 哪些字段从正式输出中彻底停止外露

## 8. 给 `Ampere` 的预置实施边界

本单先把实施边界写死，避免后面再自由补点。

### 8.1 允许的实现方向

- 收敛真相源
- 消除并行判定
- 通用化 admitted fact bridge
- 主链删业务句
- 旧 helper 降级或归并

### 8.2 不允许的实现方向

- 再补一个 weather 专项 if
- 再补一个 pointId 专项 if
- 再给 `llm-node-router` 塞业务提示句
- 再给 `draft-checker` 塞 School 主题短语
- 再给 finisher 增加新的模板兜底

## 9. 给 `Tracewatch` 的复验边界

### 9.1 只允许做专项复验

顺序只能是：

1. obligation 主判链专项复验
2. admitted fact 通用桥专项复验
3. `dismissal_1m` 真实链路专项复验

### 9.2 复验结论必须分层输出

每次都必须分开写：

- provider admission
- compiled admission
- task plan usage
- obligation generated
- checker issue
- repair route

### 9.3 当前阶段不得得出的结论

- 在 admitted fact 通用桥完成前，不得下“天气已全链打通”结论
- 在 obligation 单一化完成前，不得下“missing_required_point 已稳定收敛”结论

## 10. 验收标准

这张任务单是否成立，只看下面几条：

### 10.1 文档层

- 是否把两张原始任务目标合成了一张单一治理线任务
- 是否明确单一真相、退场顺序、层级归属、实施边界、复验边界

### 10.2 架构层

- 是否明确 obligation 是 required point 唯一主判链
- 是否明确 admitted fact bridge 是唯一运行期事实进入编译计划的正式桥
- 是否明确 weather 只是 admitted fact 的一个样本，而不是永久特殊机制

### 10.3 治理层

- 是否继续遵守“不要兜底、不要写死内容、不要业务污染主链、不要叠重复代码”

## 11. 下游任务关系

本单完成后，后续顺序固定为：

1. `Verdo` 完成本合并裁决
2. `Ampere` 按合并裁决实施
3. `Tracewatch` 按专项口径复验

在这三步之间，不允许再插入“先补一个样本看看”的临时活。

## 12. 一句派单口径

> 这不是再做一轮天气修补，也不是再做一轮 required point 修补；这是把 **义务合同单一化** 和 **运行期事实桥单一化** 合并成同一条治理线，一次把主判链、通用桥、退场顺序和复验口径写死。
