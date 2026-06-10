# TAD OS PMA 请求期 Pack-neutral 接口边界裁决 v1

- 任务编号：`task_003 / Verdo`
- 任务主题：PMA 请求期 `request adapter / request compiler` Pack-neutral 接口边界
- 任务性质：短裁决、接口草案、实施边界
- 本轮不做：不改实现代码、不处理 `draft-checker / repair` 话术、不扩写 School Pack prompt、不做大重构
- 完成口径：给 `Ampere / Task 4` 一份可直接实施的 PMA 请求期解耦边界

## 1. 裁决结论

PMA 请求期主链不能再默认理解 School 结构，也不能直接 `require("../../packs/school-safety/*")`。PMA 只允许通过当前激活 Pack 暴露的通用接口工作：

```text
activePack.requestAdapter
activePack.requestCompiler
activePack.packPolicyProfile
```

其中：

- `requestAdapter` 负责把前端输入归一化为 TAD OS 中性请求。
- `requestCompiler` 负责把归一化请求编译成 Pack 运行期工件。
- `packPolicyProfile` 只提供主链可消费的中性路由画像，不让 PMA 读取 Pack 原始业务树。

School 字段可以继续兼容，但只能在 `packs/school-safety/request-adapter.js` 与 `packs/school-safety/request-compiler.js` 内解释。PMA 不再写 `packInput.school`、`schoolContext`、`compileSchoolRequestContext` 这类 School 专属路径。

## 2. PMA 请求期通用接口草案

### 2.1 `requestAdapter` 接口

```js
{
  packId: "school-safety",
  schemaVersion: "tad_os_pack_request_adapter_v1",
  canAdapt(input, context) {},
  normalizeInput(input, context) {},
  buildPackInputEnvelope(normalizedInput, context) {},
  inferPackKindHint(normalizedInput, context) {},
  normalizeContentLengthHint(normalizedInput, context) {}
}
```

职责边界：

| 能力 | 留在 PMA 主链 | 退回 Pack |
| --- | --- | --- |
| 判断请求体是否为对象、是否有 `requestId` | 是 | 否 |
| 判断是否存在自然语言请求或可适配结构化输入 | 是，但通过 `adapter.canAdapt` | 具体字段识别退回 Pack |
| 归一化为 `rawRequest / regionContext / audienceContext / timeContext / operatorPreferences` | 是，消费归一化结果 | 产生归一化结果 |
| 解释 School 的 `mode / intent / schoolContext / grade / 1m / 5m / 30m` | 否 | 是 |
| 构造 `packInput` | 只保存通用 envelope | Pack 决定 envelope 内容 |

`normalizeInput` 的输出必须是中性结构：

```js
{
  rawRequest,
  naturalRequest,
  regionContext,
  audienceContext,
  timeContext,
  operatorPreferences,
  verifiedDynamicFactDigest,
  frontendPromptFields,
  packInput: {
    activePackId,
    active: {},
    byPackId: {}
  },
  compatibility: []
}
```

### 2.2 `requestCompiler` 接口

```js
{
  packId: "school-safety",
  schemaVersion: "tad_os_pack_request_compiler_v1",
  compileRequestContext(normalizedInput, context) {},
  getCompiledRequestArtifacts(normalizedInput, context) {},
  selectDraftCheckContract(compiledArtifacts, context) {},
  attachCompiledRequestContext(normalizedInput, compiledContext, context) {}
}
```

职责边界：

| 能力 | 留在 PMA 主链 | 退回 Pack |
| --- | --- | --- |
| 调用当前激活 Pack compiler | 是 | 否 |
| 决定 `selectedPack / packKind / sceneBundle / generationPlan` 的业务含义 | 否 | 是 |
| 存储编译结果到通用位置 | 是 | 产生结果 |
| 选择 School 的 `draftCheckContract / productionFinisherPolicy` | 否 | 是 |
| 校验编译结果是否存在必要主链字段 | 是 | Pack 提供字段语义 |

编译结果进入 PMA 后只能放在通用位置：

```js
{
  packRuntime: {
    activePackId,
    packKind,
    compiledRequestContext,
    compiledRequestArtifacts,
    compileTrace,
    compatibility
  }
}
```

禁止 PMA 再读取：

```js
packInput.school
compiledSchoolRequestContext
compiledSchoolRequestArtifacts
```

## 3. 五个 PMA 文件的边界切法

### 3.1 `modules/pma/contracts.js`

保留：

- 通用 schema 常量，例如 `tad_os_recommendation_input_v1`。
- `requestId`、请求体类型、动态事实数组等主链校验。
- `adapter.canAdapt(input)` 作为结构化输入是否可接受的判断入口。

移出：

- `canAdaptSchoolFrontendInput` 直接依赖。
- `school_safety_recommendation_input_v0` 作为唯一主 schema。
- 对 `mode / intent` 等 School 字段的直接校验。

### 3.2 `modules/pma/frontend-prompt-adapter.js`

保留：

- 作为 PMA 的通用适配分发器。
- 从 active pack 取 `requestAdapter`。
- 输出中性 `normalizedInput` 与 `packInput` envelope。

移出：

- `adaptSchoolFrontendInput`、`buildSchoolPackInputEnvelope`、`normalizeSchoolRecommendationInput` 的直接再导出。
- `inferStructuredPackKind` 的 School 专属命名。

新边界：

```text
frontend-prompt-adapter
-> getActiveRequestAdapter()
-> adapter.canAdapt / normalizeInput / buildPackInputEnvelope
```

### 3.3 `modules/pma/recommendation-engine.js`

保留：

- 推荐流程编排。
- 调用 active adapter 归一化输入。
- 调用 active compiler 编译请求上下文。
- 基于 `packPolicyProfile` 构建中性 kernel input。
- 生成 `recommendation_result`。

移出：

- `compileSchoolRequestContext` 与 `attachCompiledSchoolRequestContext` 直接导入。
- `schoolContext` 直接解释。
- `packInput.school` 路径访问。
- School 专属兜底信号，例如 `school_day_generic_parent_group`。
- School 主题关键词硬编码应转成 Pack profile 或 Pack signal compiler。

### 3.4 `modules/pma/recommendation-kernel.js`

保留：

- 通用打分、仲裁、路由、候选排序。
- 只消费 `profile.themes / profile.packKinds / routingConfig`。
- 对 `themeScoreMap / packScoreMap / normalizedIntent / signals` 做中性计算。

移出：

- `input.packInput.school.compiledRequestContext`。
- `school_safety_theme_recommendation_plan_v1` 默认值。
- 任何写死的 School 位形名作为通用默认，例如直接假设 `holiday_30m`、`dismissal_window` 的业务意义。

新边界：

```text
kernel 只看 input.packRuntime.compiledRequestContext
kernel 不知道这个 Pack 是 School
```

### 3.5 `modules/pma/managed-request-builder.js`

保留：

- 把 `recommendation_result` 组装成 TR 可消费的 managed request。
- `caller / intent / region / channel / timeContext / preferences` 等通用结构。
- 通用缺字段检查框架。

移出：

- `compileSchoolRequestContext`、`getCompiledSchoolRequestArtifacts`、`selectDraftCheckContract` 直接依赖。
- `GRADE_AGE_BAND`、`schoolStage` 年龄段推导等 School 领域推导。
- `packInput.school`、`selectedPack || "school-safety"` 默认值。
- `campusLocale` 等 School 字段作为主链固定字段。

新边界：

```text
managed-request-builder
-> recommendationBundle.packRuntime
-> managedRequest.requestContext.packRuntime
```

School 的年级、校区、学段、位形、场景包，只能作为 active Pack 编译结果的一部分进入 `packRuntime`。

## 4. Ampere / Task 4 最小实施清单

Task 4 应该改这些文件：

1. `modules/tr/pack-execution-context.js`
   - 增加 `requestAdapter` 的 active pack getter。
   - 保留已有 `requestCompiler`，但明确给 PMA 使用。
2. `modules/pma/contracts.js`
   - 改通用 schema 命名。
   - 用 active adapter 的 `canAdapt` 取代 School adapter 直接调用。
3. `modules/pma/frontend-prompt-adapter.js`
   - 改成 active adapter 分发器。
   - 不再再导出 School 函数名。
4. `modules/pma/recommendation-engine.js`
   - 用 active adapter / active compiler 取代 School compiler 直连。
   - 把 `packInput.school` 改到 `packRuntime`。
5. `modules/pma/recommendation-kernel.js`
   - 读取 `input.packRuntime.compiledRequestContext`。
   - 去掉 School schema 默认值与 School 位形硬默认。
6. `modules/pma/managed-request-builder.js`
   - 用 `recommendationBundle.packRuntime` 构造 managed request。
   - 去掉 School 默认 Pack 与 School 年龄段推导。
7. `packs/school-safety/request-adapter.js`
   - 保持 School 兼容逻辑，但实现 `tad_os_pack_request_adapter_v1`。
8. `packs/school-safety/request-compiler.js`
   - 保持 School 编译逻辑，但实现 `tad_os_pack_request_compiler_v1`。

不建议 Task 4 同时改：

- `draft-checker`
- `repair`
- School Prompt 资产
- LLM 话术策略
- 大规模目录迁移

## 5. 旧 School 输入的最小兼容策略

兼容目标：旧输入还能跑，但主链不再知道它是 School。

最小策略：

1. `contracts.js` 临时接受旧 `school_safety_recommendation_input_v0`，但把它标记为兼容输入。
2. `frontend-prompt-adapter.js` 把旧输入交给 active School adapter。
3. School adapter 把旧结构转成：

```js
{
  schemaVersion: "tad_os_recommendation_input_v1",
  packId: "school-safety",
  packInput: {
    activePackId: "school-safety",
    active: { ... },
    byPackId: {
      "school-safety": { ... }
    }
  },
  compatibility: [
    "legacy_school_safety_recommendation_input_v0"
  ]
}
```

4. PMA 后续只读 `packInput.active`、`packInput.byPackId[activePackId]` 或 `packRuntime`。
5. `packInput.school` 只允许在 School adapter / compiler 内读取，Task 4 后 PMA 文件不得再出现该路径。
6. 如果 active pack 不是 `school-safety`，旧 School 输入应返回 `needs_clarification` 或 `unsupported_pack_input`，不能静默套用 School 逻辑。

## 6. 通过标准

Task 4 完成后，应满足：

- `modules/pma/*` 不再直接 `require("../../packs/school-safety/*")`。
- PMA 文件中不再出现 `compileSchoolRequestContext`、`attachCompiledSchoolRequestContext`、`packInput.school`。
- PMA 主链 schema 改为 TAD OS 中性命名，并兼容旧 School schema。
- School 业务字段只在 `packs/school-safety/request-adapter.js` 与 `packs/school-safety/request-compiler.js` 内解释。
- 推荐内核只消费 active pack profile 和中性 `packRuntime`，不感知 School。
- 新增最小回归：使用一个假 Pack adapter/compiler，证明 PMA 可以不加载 School 也完成校验、归一化和 managed request 骨架构造。

