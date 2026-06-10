# TAD OS Repair 默认兜底与 Shared 修补边界裁决 v1

- 任务编号：`task_018 / Verdo`
- 任务主题：定位 `dismissal_1m + lockedTheme != traffic_safety + audienceMode = student_oral` 下，repair 为什么仍会借 `shared.*` 缺口把交通口头骨架补回来，并给出禁止 / 允许 / 失败处理边界
- 任务性质：边界裁决、根因定位、最小实施建议
- 本轮不做：不改实现代码、不做 prompt 细修、不做黑名单删词、不做交通主题特殊处理、不把 degraded 解释成合理语义 fallback
- 完成口径：明确当前根因层、明确哪些 fallback 必须彻底删除、明确 shared 点材料不足时只能怎么处理

## 1. 这轮确认了什么

### 1.1 为什么做

当前链路里：

- `home_safety + student_oral` 的主题锁定已经成立
- audience guard 误杀也已经压住
- repair 仍会在补 `shared.holiday_pre_leave_education / shared.school_family_coordination` 时，把：
  - `路口先停一停`
  - `校门口不追跑`
  - 接送 / 路线类口头骨架
  带回最终稿

这说明问题已经不是“交通主题串入”，而是：

> **repair 仍允许带倾向性的默认骨架进入模型输入；一旦 shared 点缺少当前主题专属修补材料，系统就会回退到最强旧骨架。**

### 1.2 这次不做什么

- 不讨论文案自然不自然
- 不讨论交通主题自身是否合理
- 不做实现 patch
- 不给“保守默认骨架”留后门
- 不把 fallback / degraded 包装成合理运行机制

### 1.3 与主线的关系

这轮不是 School 业务调味问题，而是主链通用化是否成立的硬标准：

> **只要 repair 还允许默认主题兜底，主链通用化就不成立。**

### 1.4 通过标准

本轮通过标准只有三个：

1. 说清当前根因在哪一层
2. 说清哪些 fallback 必须彻底删除
3. 说清 shared 点材料不足时只能失败或受限修补，绝不能回退到默认安全骨架

---

## 2. 一句话硬口径

**repair 不允许使用默认主题兜底。任何 `shared` 点、结构点、受众点的修补，都必须绑定当前 `lockedTheme / allowedPointIds / allowedActionDomains`；如果当前缺口没有足够的主题化修补材料，则保持 fail 或返回受限修补结果，不得回退到默认安全骨架。**

---

## 3. 根因链路图

```text
输入 = dismissal_1m + home_safety/food_safety + student_oral
-> request-compiler 已锁定当前主题，repair_instruction.allowedPointIds 也已收紧
-> 但 shared 点没有被编译成当前主题专属 repair contract，只剩 generic summary
-> llm-node-router 在 repair prompt 中仍注入 dismissal_1m 的 pack 级 positiveExample
-> 该 positiveExample 恰好是 traffic 默认样例
-> 模型在补 generic shared 点时，回退到最强旧骨架
-> final 把交通口头骨架重新补回
```

本轮主责任层明确为：

- **主责任层**：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js`
- **根因入口**：repair prompt 仍允许 pack 级默认交通正例进入
- **使问题暴露的 Pack 缺口**：`shared.*` 当前没有被编译成主题化 repair contract

这不是“多层共同作用”的空结论。本轮应先钉死的根因就是：

> **repair prompt 组装层仍允许 pack 级默认主题骨架进入。**

---

## 4. 现在链路里有哪些默认兜底

## 4.1 当前已确认的默认主题骨架

### A. `llm-node-router` 在 repair 上下文里仍注入 pack 级正例

当前代码会把 `packExpressionContract.positiveExamples[0]` 写进 prompt 行：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:2949`

而 `dismissal_1m` 的 expression contract 现在只有一条 pack 级正例，且它就是交通样例：

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json:55`

这条正例同时带了：

- `路口先停一停、看清再过街`
- `校门口不追跑、不抢行`
- `家长按约定地点接送`

结论：

> **这是当前真实链路里最强的默认主题骨架，也是本轮主根因。**

### B. `repair-instruction-builder` 里仍有 School 语义硬编码补句

当前主链模块里仍存在按 `packKind + scenario + pointId` 直接给模型发“优先直接补成……”的硬编码句：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:561`
- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:569`

这属于：

- 主链越界
- Pack 语义进了 TR 主链
- 也是默认补法的一种

虽然这次 home / food 的直接污染主根因不是这里，但它说明：

> **主链里仍残留“如果缺口长这样，就给一个现成补句”的旧思路，这条线必须停止。**

## 4.2 当前已确认的 generic shared 材料

`shared.holiday_pre_leave_education` 与 `shared.school_family_coordination` 现在在 Pack 里只有 generic 变体：

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json:106`

这些表达只有：

- `放假前讲安全`
- `老师家长一起提醒`
- `回家后也请家长再提醒一次`

它们是：

- 识别词
- 通用 summary

不是：

- 当前主题可直接落笔的 repair contract
- 当前主题 student_oral 可直接补回的一句话

与此同时，repair 侧当前只把缺口收敛成 `requiredPointsToRestore.summary`：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/repair-instruction-builder.js:241`

这意味着：

- shared 点进入 repair 时只有 generic summary
- 没有当前主题动作语义
- 没有当前主题场景语义
- 没有当前主题 student_oral 表达合同

结论：

> **shared 点当前不是“可修补动作合同”，而只是“缺口标签 + 泛词 summary”。**

## 4.3 当前已确认的 Pack 侧兼容兜底

Pack profile 里仍配置了 `fallbackInstructions`：

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json:1446`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json:1578`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json:1686`

`llm-node-router` 也保留了把这类 `fallbackInstructions` 塞进 repair prompt 的旧入口：

- `/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js:3343`

这轮有 scoped snapshot 时它不一定总被触发，但它仍属于危险遗留，因为它意味着：

> **一旦 repair 又回到无 scoped snapshot 的链路，系统仍会尝试让模型“照着默认补法补”。**

## 4.4 当前已确认的默认 shared 落地表达

`template-provider` 对 `home_safety / activity_sports_safety` 的 shared 追加仍是 generic 尾句：

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:473`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/runtime/template-provider.js:482`

这类表达本身不是这轮主根因，但它们也不是 repair 可直接复用的主题化材料。

结论：

> **generic shared 句可以作为模板渲染时的已有资产，但不能再被 repair 当成“材料不足时的默认落地表达”。**

---

## 5. 这些 fallback 分别属于什么问题

## 5.1 主链越界，必须彻底删除

以下项必须从 repair 主链语义路径中彻底删除：

1. repair prompt 内注入 pack 级 `positiveExamples`
2. repair prompt 内注入 `fallbackInstructions`
3. repair 根据“最接近场景”自动选默认主题骨架
4. repair 根据 pack 旧样例自动补“标准安全收束”
5. `repair-instruction-builder` 里按 School 具体主题 / 具体点位硬编码补句

这些都不是“辅助”，而是：

- 默认主题兜底
- 默认语义兜底
- 主链替 Pack 做业务表达决定

## 5.2 Pack 越界，必须清掉 repair 用途

以下项可以保留为 Pack 静态资产，但必须禁止作为 repair 兜底来源：

1. `dismissal_1m` pack 级单一交通正例
2. generic `shared.holiday_pre_leave_education` 词表
3. generic `shared.school_family_coordination` 词表
4. generic locality / 接送 / 路口提示句

也就是说：

- 它们可以继续存在于 Pack 识别层、模板层、历史兼容层
- **但不能再作为 repair 的默认生成材料**

## 5.3 兼容遗留，但仍危险

以下项属于兼容遗留，不是本轮主根因，但仍危险：

1. `fallbackInstructions`
2. Pack 级单一 `positiveExamples`
3. 主链里残留的按主题硬编码补句

它们的正确去向不是“继续保留备用”，而是：

- 要么下沉成 Pack 编译产物合同
- 要么退出模型输入
- 要么只作为失败显式暴露

---

## 6. shared 点在非交通主题下该怎么修

## 6.1 当前组合

本轮固定讨论：

- `packKind = dismissal_1m`
- `lockedTheme != traffic_safety`
- `audienceMode = student_oral`

## 6.2 `shared.holiday_pre_leave_education` 的正确行为

允许的唯一正确行为是：

1. **如果 Pack 已编译出当前主题化 repair contract**
   - 只补一条当前主题承接句
   - 只能服务当前 `lockedTheme`
   - 不能引入路口、校门口、接送、过街

2. **如果 Pack 没有编译出当前主题化 repair contract**
   - 不自动补
   - 保持 fail
   - 或返回受限修补结果，显式说明 shared 材料不足

禁止行为：

- 找最接近的 dismissal 默认场景补掉
- 用交通样例改写成“放学路上 / 路口 / 校门口”骨架
- 把“假前提醒”扩成交通总提醒

## 6.3 `shared.school_family_coordination` 的正确行为

允许的唯一正确行为是：

1. **如果 Pack 已编译出当前主题化 repair contract**
   - 只补一条当前主题家校承接句
   - 例如只是“回家后继续把当前主题边界提醒一次”
   - 不得把家校协同升级成接送 / 路口 / 校门口动作

2. **如果 Pack 没有编译出当前主题化 repair contract**
   - 不自动补
   - 保持 fail
   - 或返回受限修补结果

绝不能出现：

- `家长按约定地点接送`
- `路口先停一停`
- `校门口不追跑`

因为这些都不是：

- `home_safety` 的 shared 协同句
- `food_safety` 的 shared 协同句
- 也不是 `student_oral` 的当前主题承接句

## 6.4 结构点 / 受众点也是同一规则

这轮裁决不只针对 shared 点，也适用于：

- 结构点
- 受众点
- opening / closing / scene speech 缺口

统一规则是：

> **只要当前缺口没有足够的主题化材料，就只能失败显式暴露或受限修补，不能回退到默认主题骨架。**

---

## 7. 哪些 shared 点必须由 Pack 编译出主题化 repair contract

本轮先钉死两类：

1. `shared.holiday_pre_leave_education`
2. `shared.school_family_coordination`

它们在以下范围内必须由 Pack 编译出主题化 repair contract：

- `dismissal_1m`
- `lockedTheme != traffic_safety`
- 至少覆盖 `student_oral`

编译产物至少要能回答：

1. 当前 shared 点服务哪个 `lockedTheme`
2. 当前 shared 点允许落成哪一类句子
3. 当前 shared 点是否允许出现家长动作
4. 当前 shared 点是否只允许一句轻承接
5. 当前 shared 点缺材料时是否必须保留 fail

如果 Pack 没有给出这些合同：

> **模型无权自由补。**

---

## 8. 禁止 / 允许 / 失败时怎么办

## 8.1 禁止

以下一律禁止：

1. repair 使用默认主题兜底
2. repair 使用 pack 级单一正例兜底
3. repair 使用默认 shared 落地表达兜底
4. repair 使用 fallbackInstructions 做语义补法
5. repair 使用“最接近场景”补 shared 点
6. repair 在材料不足时自动切回交通 / 接送 / 路口骨架

## 8.2 允许

只允许两种处理：

1. **主题化修补**
   - 仅当当前 `lockedTheme / allowedPointIds / allowedActionDomains` 下已有足够材料

2. **受限修补**
   - 只修其他已具备材料的点
   - 对缺主题化材料的 shared 点保留 unresolved

## 8.3 失败时怎么办

失败时的正确行为不是“给个最像的默认稿”，而是：

1. 保持 fail
2. 或返回受限修补结果
3. 显式暴露失败原因，例如：
   - `theme_scoped_shared_repair_contract_missing`
   - `repair_material_insufficient`
   - `restricted_partial_repair`

这类失败暴露可以保留在主链里；

但它们只能是：

- 状态
- 失败分类
- trace / audit 结果

不能是：

- 新的默认修补内容
- 新的默认主题骨架

---

## 9. 哪些 fallback 可以保留为“失败显式暴露”

只允许保留技术层失败显式暴露，不允许保留语义 fallback。

允许保留的只有：

1. 传输失败 / 超时重试
2. `patch_failed_but_first_draft_usable` 这类显式交付状态
3. `restricted_partial_repair` 这类显式部分修补状态

前提是：

- 不新增任何默认文案
- 不追加任何默认骨架
- 不假装 repair 已成功

---

## 10. 最小改动建议

## 10.1 下一单发给谁

发给：`Ampere`

## 10.2 先改哪一层

### 第一优先层：`/Users/rick/.codex/worktrees/tad-os-runtime/modules/tr/llm-node-router.js`

先改这里最稳，因为当前主根因就在 repair prompt 装配层：

1. repair 禁止再注入 pack 级 `positiveExamples`
2. repair 禁止再注入 `fallbackInstructions`
3. repair 的 `reference_only` 只能保留来源说明，不能给模型任何默认主题样例
4. repair 只能消费：
   - 当前主题化 repair contract
   - 当前 `allowedPointIds`
   - 当前 `allowedActionDomains`
   - 当前 `requiredPointsToRestore`

### 第二优先层：Pack 编译层

建议下一单一起补：

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/request-compiler.js`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-pack-profile-v1.json`

目标不是扩 prompt，而是编译出：

- `shared.holiday_pre_leave_education` 的主题化 repair contract
- `shared.school_family_coordination` 的主题化 repair contract

## 10.3 哪些层先别动

这轮先不要动：

- `draft-checker` 主体逻辑
- `template-resolver` 主体逻辑
- `session-builder`
- draft / repair 具体文案调味

原因：

- 当前必须先清掉“默认主题兜底”入口
- 再谈 shared 点的主题化编译完整性

---

## 11. 本轮负责人口径更新

从这一轮开始，这条线统一按下面标准判断：

> **不是看有没有交通句，而是看 repair 链路里还有没有带倾向性的默认兜底。**

只要 repair 还允许：

- pack 级默认样例
- fallbackInstructions
- 默认 shared 落地表达
- 最接近场景补法

进入模型输入，

> **主链通用化就不能算成立。**
