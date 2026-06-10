# TAD OS Repair 跨主题补交通动作边界裁决 v1

- 任务编号：`task_009 / Verdo`
- 任务主题：定位 `dismissal_1m` 下 `home_safety / food_safety` repair 跨主题补交通动作的根因，并给出边界裁决
- 任务性质：根因定位、边界裁决、最小实施建议
- 本轮不做：不改实现代码、不讨论文案自然度、不改 draft-checker / repair prompt 话术细节、不靠黑名单句子兜底、不关闭 repair
- 完成口径：明确谁在判定缺口、缺口来自哪里、交通动作为什么被误补、应改哪一层最稳

## 1. 这轮确认了什么

### 1.1 为什么做

最新真实链路已经说明问题不再是“路径级默认走 School”，而是：

- `dismissal_1m`
- `home_safety / food_safety`
- 首稿基本正确
- repair 之后重新追加：
  - `路口先停一停`
  - `校门口不追跑`
  - `家长按约定地点接送`

这说明污染已经进入 **repair 语义边界**，而不是首稿主题识别。

### 1.2 这次不做什么

- 不改 `first_draft`
- 不改 `draft-check` 评分阈值
- 不把问题解释成“模型自由发挥”
- 不用删交通词当主方案
- 不把 repair 整体关掉

### 1.3 与主线的关系

这不是 School 文案问题，而是 TAD OS 主链必须守住的通用边界：

> repair 只能修当前锁定主题的缺口，不能借默认模板或默认合同跨主题补动作。

### 1.4 通过标准

本轮通过的标准只有一个：

> 能把“首稿正确、repair 错、final 跟着错”定位到明确层，并给出一句可直接指导实现的裁决口径。

---

## 2. 一句话裁决

**repair 只能补当前锁定主题 action domain 内、且已进入本次编译产物的缺口，不得跨 domain 注入默认交通动作；`parent_group` 的接送提醒只有在当前锁定主题或当前已编译 shared coordination points 明确要求时才允许出现。**

---

## 3. 根因链路图

```text
输入主题 = home_safety / food_safety
-> request-compiler 先按 packKind= dismissal_1m 选 draftCheckContract
-> 未带 scenario/theme，默认落到 dismissal_1m 的首个场景 traffic_safety
-> compiledRequestContext.sceneBundle.draftCheckTargets.scenario = traffic_safety
-> llm-handoff-builder / repair 输入继续携带 traffic_safety contract 与 traffic 示例快照
-> draft-check 对“当前主题缺口”判 fail，触发 repair
-> repair-instruction-builder 正确生成当前主题 requiredPointsToRestore
-> 但 repair allowed materials 同时含 traffic filtered template snapshot / positive example
-> repair 生成时把 traffic 句子当作 dismissal_1m 通用补句追加
-> final 出现跨主题交通污染
```

结论：

- **缺口触发层**：`draft-checker`
- **根因层**：`request-compiler`
- **污染发生点**：`repair` 模型输入的 `filteredTemplateSnapshot`
- **主责任模块**：`packs/school-safety/request-compiler.js`
- **放大但非根因模块**：`modules/tr/llm-handoff-builder.js`、`modules/tr/llm-node-router.js`

---

## 4. 现在是谁在判定“当前稿还缺动作点”

### 4.1 当前判定者

当前真正判定“还缺动作点”的模块是：

- `modules/tr/draft-checker.js`

具体逻辑是：

1. 遍历 `handoff.locked_core.requiredPoints`
2. 再结合 `draftCheckContract.exactRequired / semanticRequired`
3. 对正文做命中判断
4. 未覆盖时产生 `missing_required_point`

关键点：

- `draft-checker` 的 `missing_required_point` 不是从模板猜的
- 它首先是按 `locked_core.requiredPoints` 判
- contract 只是加强覆盖口径

### 4.2 这些缺口动作点来自哪里

当前链路里，“缺口动作点”的来源优先级是：

1. `handoff.locked_core.requiredPoints`
2. `draftCheckContract.exactRequired`
3. `draftCheckContract.semanticRequired`
4. `draftCheckContract.actionBoundaryRequired` 进入矩阵检查

不是来自：

- `template-resolver` 的模板正文
- `short-channel-policy` 的压缩策略
- repair 临时自由推断

### 4.3 本轮关键发现

`home_safety / food_safety` 这轮样例里，`draft-checker` 判缺的其实仍是当前主题点，例如：

- `home_safety.dangerous_items_boundary`
- `home_safety.stranger_door_boundary`
- `home_safety.appliance_boundary`
- `food_safety.no_unknown_food`
- `food_safety.heat_spoilage_alert`

也就是说：

> **draft-check 并没有直接判“还缺交通动作”。**

交通动作是在 repair 阶段被错误带回来的。

---

## 5. 交通动作为什么会被误当成 repair 可补内容

## 5.1 根因不在 `draft-checker`

`draft-checker` 负责把当前主题缺口判出来，但它没有要求：

- `home_safety` 必补过街
- `food_safety` 必补校门口秩序
- `food_safety` 必补家长接送

它只是在当前主题缺口未补齐时触发 repair。

## 5.2 根因卡在 `request-compiler`

主责任层是：

- `packs/school-safety/request-compiler.js`

当前错误是两处同类问题：

### 错误 A：`draftCheckContract` 只按 `packKind` 选

当前代码在构建 `compiledRequestContext` 时：

```text
generationPlan.packKind -> selectDraftCheckContract(compiledArtifacts, packKind)
```

这里没有带 `scenario / themeId`。

对 `dismissal_1m` 来说，这会默认命中该位形下的首个场景合同；当前真实结果已证明它落到了：

- `traffic_safety`

所以：

- `home_safety` 请求
- `food_safety` 请求
- 在编译期拿到的却是 `dismissal_1m / traffic_safety` 的 draft-check 合同

### 错误 B：`sceneBundle.draftCheckTargets` 也只按 `packKind` 取

`buildSceneBundle()` 里当前也是：

```text
draftCheckTargetsByPackKind[packKind]
```

没有按 `themeId` 收敛。

所以最终会出现这种错配：

- `sceneBundle.themeId = home_safety`
- `sceneBundle.draftCheckTargets.scenario = traffic_safety`

这已经不是命名遗留，而是正式运行时错配。

## 5.3 为什么 repair 会真的把交通句补出来

因为 downstream 不是只看 `repairInstruction`，还会看：

- `pack_authoring_prompt.filtered_for_execution`
- `filteredTemplateSnapshot`

而当前这份 repair 可用材料里，已经混入了 `traffic_safety` 的示例和模板快照，例如：

- `{交通安全提醒}`
- `路口先停一停、看清再过街`
- `校门口不追跑、不抢行`
- `家长按约定地点接送`

于是 repair 的输入变成：

- 锁定主题：`home_safety / food_safety`
- repair 指令：补当前主题缺口
- 但允许材料快照：却带了 traffic 的 dismissal 模板

模型就会把这类交通句误读成：

- `dismissal_1m` 的默认安全收束
- 或 `parent_group` 的默认承接句

这就是为什么：

- 首稿正确
- repair 错
- final 跟着错

---

## 6. 这些交通动作到底是什么

这几类动作：

- 路口动作
- 校门口动作
- 家长接送动作

在本轮口径里必须区分三种身份。

### 6.1 当前主题必补项

只有当以下条件成立时，才是当前主题必补项：

- 当前锁定主题就是 `traffic_safety`
- 或这些点以 `shared.*` / 当前主题点形式正式进入本次 `locked_core.requiredPoints`
- 或进入本次 `requiredPointsToRestore`

### 6.2 场景通用项

`dismissal_1m` 下允许存在“放学场景背景”，例如：

- 放学前
- 放学路上
- 校门口
- 路口

但它们只能是：

- `scene opening`
- `background scene`
- `locality background`

**不是默认可补动作点。**

### 6.3 被错误继承的交通默认项

本轮出现的：

- `路口先停一停`
- `校门口不追跑`
- `家长按约定地点接送`

在 `home_safety / food_safety` repair 中的身份，明确是：

> **被错误继承的 traffic 默认项。**

它们不是：

- `home_safety` 当前主题必补项
- `food_safety` 当前主题必补项
- 也不是 dismissal_1m 的通用必补项

---

## 7. repair 的正确边界

## 7.1 允许补什么

repair 允许补：

1. **当前主题缺口**
   - 仅限 `lockedTheme` 对应 domain 内的 point
   - 以及本次显式编译进入的 `shared.*`
2. **受众缺口**
   - 例如 `parent_group` 口吻不足
   - 例如 `student_oral` 出现隐性家长口吻
3. **结构缺口**
   - 标题格式
   - 开场
   - 收束
   - 当前位形必须出现的结构槽位

## 7.2 禁止补什么

repair 必须禁止：

1. **跨主题补动作**
   - `home_safety` 不得默认补 `traffic_safety.*`
   - `food_safety` 不得默认补 `traffic_safety.*`
2. **把放学场景背景升级成动作域**
   - “校门口”“路口”“放学路上”可以作为场景词
   - 但不能默认升级成过街、接送、秩序动作
3. **把 parent_group 默认理解成接送提醒**
   - `parent_group` 不是“接送交通提醒”的同义词

## 7.3 `parent_group` 的接送提醒边界

只有以下情况允许出现：

1. 锁定主题是 `traffic_safety`
2. 当前 `requiredPointsToRestore` 中明确包含：
   - `traffic_safety.pickup_route_order`
   - 或其它当前主题下显式定义的家长接送协同点
3. 当前主题是天气/出行类，并且已编译出：
   - `extreme_weather_general_safety.commute_adjustment`
   - 或同等 Pack 明确点位

以下情况绝不能默认补入：

1. 主题是 `home_safety`
2. 主题是 `food_safety`
3. 只是因为 `packKind = dismissal_1m`
4. 只是因为 `audienceMode = parent_group`
5. 只是因为正文提到“放学前”“回家后”

---

## 8. 主责任层、传递层、非阻断命名遗留

## 8.1 主责任层

主责任层明确是：

- `packs/school-safety/request-compiler.js`

原因：

- 它把 `draftCheckContract` 和 `sceneBundle.draftCheckTargets` 错按 `packKind` 默认到 `traffic_safety`
- downstream 看到的 repair 合同与 repair 可用材料，从入口就已经错位

## 8.2 只是传递，不是根因

以下模块当前是传递或放大层，不是首要根因：

- `modules/tr/draft-checker.js`
  - 它触发 repair，但缺口判定仍是当前主题点
- `modules/tr/repair-instruction-builder.js`
  - 它产出的 `requiredPointsToRestore` 仍是当前主题点
- `modules/tr/session-builder.js`
  - 负责装配 session，不决定 dismissal 场景合同
- `modules/tr/template-resolver.js`
  - 不是 repair 缺口判定来源
- `modules/tr/short-channel-policy.js`
  - 只做短渠道压缩，不决定 theme domain

## 8.3 命名遗留，但不要误判成主阻断

以下是命名遗留或桥接遗留，不应误判成这次污染主因：

- `student_announcement / student_oral`
- `parent_group_sync / parent_group`
- `sceneFit: ["dismissal_route"]`
- `packInput.school` 在 bridge helper 中的历史兼容壳

这些名字可能需要后续整理，但它们**不是本轮 repair 跨主题补交通动作的决定性根因**。

---

## 9. 最小改动建议

## 9.1 建议改哪 1 到 2 层

### 第一优先层：`packs/school-safety/request-compiler.js`

必须改：

1. `draftCheckContract` 选择必须按：

```text
packKind + lockedTheme(themeId/scenario)
```

而不是只按 `packKind`

2. `sceneBundle.draftCheckTargets` 必须按：

```text
packKind + themeId
```

收敛，不能再用 `draftCheckTargetsByPackKind`

这层最稳，因为它是**根因入口层**，修这里可以把：

- draft-check 合同
- repair 合同
- repair 可用材料的 scenario

一起收回到当前主题。

### 第二优先层：`modules/tr/repair-instruction-builder.js`

增加 repair 的硬边界对象：

```text
allowedActionDomains
allowedPointIds
forbiddenCrossThemeActionAppend = true
```

理由：

- 即使上游以后再有错配
- repair 也不能把非当前主题动作补进去

这是最小且稳的第二道护栏。

## 9.2 哪些层先不要动

先不要动：

- `modules/tr/draft-checker.js`
- `modules/tr/template-resolver.js`
- `modules/tr/short-channel-policy.js`
- `modules/tr/session-builder.js`
- 文案级黑名单
- LLM 模型路由

原因：

- 这些层现在不是根因
- 在这里修，容易把真正的 scenario 错配掩盖掉

---

## 10. 给 Ampere 的可执行裁决口径

给 `Ampere / 下一单` 的执行口径应固定为：

> **dismissal_1m 的 draftCheckContract、draftCheckTargets 和 repair 允许补点域，必须按 `packKind + lockedTheme` 编译；repair 只能补当前主题 action domain 内、且已进入本次编译产物的缺口，不得跨 domain 注入默认交通动作。**

如果需要再细一层，可补一句：

> **`parent_group` 不等于接送提醒；只有当前锁定主题或当前 shared coordination points 明确要求时，才允许补入家长接送动作。**

