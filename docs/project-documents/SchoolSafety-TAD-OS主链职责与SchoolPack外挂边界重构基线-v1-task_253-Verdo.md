# TAD OS 主链职责与 School Pack 外挂边界重构基线 v1

任务：`task_253 / Verdo`

更新时间：2026-04-14

## 0. 任务边界

### 0.1 为什么现在做

- 当前最大问题不是某个主题推荐偏了，而是 `School Pack` 的业务字段和业务语义已经进入 `TAD OS` 请求期模块，尤其是 `modules/pma/*`。
- 如果继续直接修改推荐逻辑、生成约束或局部 Prompt，只会让 `Pack` 与 `TAD OS` 的职责继续混在一起。
- 本轮先固定主链职责、Pack 外挂边界、目标目录结构和文件归属规则，后续代码任务才有稳定基线。

### 0.2 这次不做什么

- 不改任何运行时代码。
- 不改推荐算法。
- 不改 `TR` 行为。
- 不改测试断言。
- 不做真实复验。

### 0.3 本轮完成口径

本轮只能写：

> **TAD OS 主链职责与 School Pack 外挂边界重构基线 v1 已固定。**

不能写：

> **主链已完成去业务污染改造。**

也不能写：

> **School Pack 算法优化已开始。**

## 1. 核心结论

### 1.1 主链只保留通用机制

`TAD OS` 主链只负责六段通用机制：

1. 业务拆解
2. 规则分析与总结
3. Pack / Skill 组装
4. 执行选择
5. `TR`
6. 规则回传与优化

这里的“通用机制”指的是：请求理解、编译、组装、执行、校验、追踪、反馈。

这里不包括：

- School 主题池
- 学段映射
- 属地语义
- 1530 位形语义
- 家长群表达语气
- 学校天气 provider 绑定规则

### 1.2 School Pack 只能作为外挂业务投影接入

`School Pack` 可以提供：

- 输入封套定义
- 主题池
- 场景信号
- Prompt 资产
- enrichment 规则
- provider / skill
- School 专属质量要求

但这些都必须通过 `Pack 契约 + Pack 资产 + DPF 编译结果` 接入主链，不能直接写成 `TAD OS` 默认语义。

### 1.3 PMA 不是 School 业务解释器

`modules/pma/*` 的长期职责应是：

- 接受中性请求
- 接受 Pack 输入封套
- 消费已编译的 Pack 选择结果
- 产出托管请求

`PMA` 不应长期承担：

- 解释 `School` 字段含义
- 推导 `School` 学段与年级语义
- 读取 School provider 原始绑定表
- 根据 School 业务 Prompt 资产直接裁决业务主干

## 2. TAD OS 主链职责模型（六段）

| 阶段 | 责任模块 | 主要职责 | 输入 | 输出 | 明确不负责 |
| --- | --- | --- | --- | --- | --- |
| 业务拆解 | `modules/pde` | 识别请求意图、拆出中性请求结构、保留 Pack 输入封套 | `naturalRequest`、通用时间/地区上下文、Pack 原始输入封套 | 中性请求对象、待分析信号入口 | 解释 School 业务字段细义 |
| 规则分析与总结 | `modules/dkb` + `modules/dpf` | 管理规则原料、整理 Pack 可消费资产、形成可编译规则面 | DKB 原料、Pack 规则、Pack 资产 | 可编译规则集、manifest 引用、能力声明 | 在线执行与在线生成 |
| Pack / Skill 组装 | `modules/dpf` | 把 Pack 资产、provider、skill、质量要求编译为可消费注册结果 | Pack manifest、Pack profile、provider / skill 声明 | Pack 编译结果、能力注册、选择策略引用 | 直接理解具体业务请求 |
| 执行选择 | `modules/pma` | 基于中性请求 + Pack 编译结果，组装托管请求并确定执行入口 | 中性请求对象、Pack 输入封套、DPF 编译结果 | managed request、执行候选、Pack 入口选择 | 解释 School 字段并生成 School 派生语义 |
| TR | `modules/tr` | 会话、事实绑定、护栏、handoff、draft-check、repair、trace | managed request、已声明规则、已声明事实、已声明 LLM handoff | session、draft candidate、audit、delivery candidate | 主题推荐、School 业务判断 |
| 规则回传与优化 | `modules/dkb` + `modules/dpf` | 根据 trace 与结果更新 Pack 资产与规则原料 | trace、失败类型、业务反馈 | 后续可维护的资产更新建议 | 在线替换主链默认语义 |

## 3. School Pack 在六段中的归属

| 主链阶段 | 属于 TAD OS 的通用机制 | 属于 School Pack 的业务投影 | 正确接入方式 | 禁止写回主链的内容 |
| --- | --- | --- | --- | --- |
| 业务拆解 | 请求归一化、保留中性时间戳、保留原始输入封套 | `grade`、`scene`、`appellation`、`tagCount` 等 School 原始字段 | 作为 `packInput.school` 透传，不解释语义 | 直接在 PDE / PMA 内推导 `schoolStage`、`packKind` |
| 规则分析与总结 | 管理规则原料与版本 | School 主题池、required points、质量要求、表达合同 | 存在 `packs/school-safety/*` 与 `modules/dpf` 编译引用中 | 把 School 主题写成主链默认主题 |
| Pack / Skill 组装 | manifest、registry、能力声明 | School provider、School prompt、School enrichment | `modules/dpf` 编译，`packs/school-safety/*` 提供资产 | 让 provider 成为 TAD OS 默认依赖 |
| 执行选择 | 选择 Pack 入口、组装 managed request | School 业务主干、属地差异、学段差异、1530 位形差异 | 只消费已编译结果，不读取原始资产树 | 直接在 PMA 里读取 `packProfile.weatherFactProvider.regionBindings` |
| TR | 通用执行、护栏、草稿检查、修补、审计 | School handoff 内容与 quality profile 由 Pack 提供 | 通过 Pack contract 与 Pack prompt 进入 | 在 TR 内新增 School 业务裁决 |
| 规则回传与优化 | trace 结构、反馈归档 | School 规则、模板、quality profile 的后续调整 | 回到 `packs/school-safety/*` 与 `modules/dpf` | 反向改写 TAD OS 通用 contract |

## 4. 主链职责图

```text
外部请求
  -> modules/pde 业务拆解
  -> modules/dkb + modules/dpf 规则分析与总结
  -> modules/dpf Pack / Skill 组装
  -> modules/pma 执行选择与托管请求编译
  -> modules/tr 执行、护栏、草稿检查、修补、审计
  -> modules/dkb + modules/dpf 规则回传与优化
```

这个图里，主链只长“机制”。

业务语义不应直接长在箭头中间。

## 5. Pack 接入图

```text
School 前端字段 / 自然请求
  -> School Pack 输入封套
  -> packs/school-safety/signals
  -> packs/school-safety/enrichment
  -> packs/school-safety/prompts
  -> packs/school-safety/providers
  -> modules/dpf 编译为 manifest / registry / neutral selectors
  -> modules/pma 只消费编译结果
  -> modules/tr 执行
```

这里要特别明确：

- `Open-Meteo` 这类能力属于 `packs/school-safety/providers/*`。
- 它不是 `PDE` 本体能力。
- 它也不是 `TAD OS` 主链默认依赖。

## 6. 代码级污染点表

### 6.1 文件级污染点

| 文件 | 当前问题 | 风险 | 目标归属 |
| --- | --- | --- | --- |
| `modules/pma/frontend-prompt-adapter.js` | 直接从 School 字段推导 `packKind`、`schoolStage`、`gradeDetail`、`currentTimeTag`、`durationMinutes` | PMA 变成 School 字段解释器 | 中性适配逻辑留在 `modules/pma`；School 派生规则迁到 `packs/school-safety/signals` 与 `packs/school-safety/prompts` |
| `modules/pma/recommendation-engine.js` | 把 `prv / city / grade / scene / appellation / tagCount / contentLength` 直接整理成 School 语义上下文 | 请求期模块直接生产 School 业务对象 | 原始封套保留在请求对象；School 信号抽取规则迁到 `packs/school-safety/signals`，编译引用由 `modules/dpf` 提供 |
| `modules/pma/managed-request-builder.js` | 直接读取 `packProfile.weatherFactProvider.regionBindings`、`businessPromptTemplateSelection`，并推导 `targetAudience / gradeConsumptionBand / audienceDepth / ageBand / resolvedRegion` | PMA 直接消费 School 原始资产树并承担业务主干选择 | School provider 绑定、地区映射、表达主干选择都应归 `packs/school-safety/*`，由 `modules/dpf` 编译后供 PMA 消费 |
| `modules/pma/contracts.js` | 把 School 前端字段写成 PMA 的一等默认语义输入 | 合同边界把 Pack 输入误写成主链默认输入 | 通用请求合同留在 `modules/pde` / `modules/pma`；School 扩展字段改为 `packInput.school` |
| `modules/pma/recommendation-kernel.js` | 当前仍保留 `dismissal_1m / weekly_5m / holiday_30m`、`weather_now` 等 School 业务投影常量 | 历史命名会继续诱导把 School 语义当主链语义 | 短期允许作为兼容实现存在；长期应改为消费 Pack 主题与 PackKind 声明，不再写死默认值 |

### 6.2 字段级污染点

| 字段 | 当前在 PMA 的错误用法 | 原始值归属 | 语义解释归属 | PMA 只允许做什么 | PMA 不允许做什么 |
| --- | --- | --- | --- | --- | --- |
| `tagCount` | 被直接用于业务主干选择 | `packs/school-safety` 输入封套 | `packs/school-safety/prompts` + `modules/dpf` 编译策略 | 透传 | 解释成默认 `packKind` |
| `contentLenth` / `contentLength` | 被直接用于业务长度与位形推断 | `packs/school-safety` 输入封套 | `packs/school-safety/prompts` + `modules/dpf` 编译策略 | 透传 | 在 PMA 中写成主链默认长度语义 |
| `scene` | 被直接解释为放学 / 周提醒 / 假前语义 | `packs/school-safety` 输入封套 | `packs/school-safety/signals` | 透传 | 直接推出 School 时间槽或主题 |
| `appellation` | 被直接解释为 `targetAudience` | `packs/school-safety` 输入封套 | `packs/school-safety/prompts` | 透传 | 直接决定 School 受众对象 |
| `grade` | 被直接推出 `schoolStage`、`gradeDetail`、`audienceDepth` | `packs/school-safety` 输入封套 | `packs/school-safety/signals` + `packs/school-safety/enrichment` | 透传 | 在 PMA 内定义 School 学段规则 |
| `prv` / `city` | 被直接用于 provider 绑定与地区补全 | `packs/school-safety` 输入封套 | `packs/school-safety/providers` + `packs/school-safety/enrichment` | 透传 | 读取原始 `regionBindings` 并做地区判定 |
| `datetime` | 被直接解释为 School 的 1530 时间槽 | `modules/pde` 通用请求时间字段 | School 时间槽解释在 `packs/school-safety/signals` | 保留中性时间戳 | 直接推出 `dismissal_1m / weekly_5m / holiday_30m` |
| `schoolStage` | 在 PMA 内由 School 字段直接派生 | 不应由 PMA 生产 | `packs/school-safety/enrichment` | 消费已编译结果 | 本地推导 |
| `gradeDetail` | 在 PMA 内由 School 字段直接派生 | 不应由 PMA 生产 | `packs/school-safety/enrichment` | 消费已编译结果 | 本地推导 |
| `currentTimeTag` | 在 PMA 内由 `scene / datetime` 直接派生 | 不应由 PMA 生产 | `packs/school-safety/signals` | 消费已编译结果 | 本地推导 |
| `durationMinutes` | 在 PMA 内由前端字段直接换算 | 不应由 PMA 生产 | `packs/school-safety/prompts` | 消费已编译结果 | 本地推导 |
| `targetAudience` | 在 PMA 内由 `appellation` 与 School 语境直接推断 | 不应由 PMA 生产 | `packs/school-safety/prompts` + `packs/school-safety/enrichment` | 消费已编译结果 | 本地推断 |
| `resolvedRegion` | 在 PMA 内由地区字段 + provider 绑定直接推断 | 不应由 PMA 直接读取原始资产 | `packs/school-safety/providers` + `modules/dpf` 编译产物 | 消费中性选择器结果 | 直接读取 School provider 绑定树 |
| `businessPromptTemplateSelection` | 在 PMA 内由 School 业务规则直接生成 | 不应由 PMA 自行拼装原始业务资产 | `packs/school-safety/prompts` + `modules/dpf` 编译产物 | 消费编译后的选择结果 | 直接读取 Pack profile 原始策略树 |

## 7. 工作区目标结构与迁移矩阵

### 7.1 目标结构

```text
school-safety-api/
  modules/
    dkb/
    pde/
    dpf/
    pma/
    tr/
  packs/
    school-safety/
      knowledge/
      signals/
      prompts/
      enrichment/
      providers/
      tests/
  api/
  docs/
  scripts/
  test/
```

### 7.2 当前目录 -> 目标模块映射表

| 当前目录 / 文件群 | 当前现实职责 | 目标归属 | 处理原则 |
| --- | --- | --- | --- |
| `modules/dkb/*` | 知识原料、规则原料 | `modules/dkb/*` | 保持不变 |
| `modules/pde/*` | 请求理解、通用信号处理 | `modules/pde/*` | 只保留通用机制 |
| `modules/dpf/*` | manifest、registry、编译逻辑 | `modules/dpf/*` | 负责编译 Pack 资产，不持有 School 业务默认值 |
| `modules/pma/*` | 请求期托管请求编译与执行选择 | `modules/pma/*` | 变薄，只消费中性请求与编译结果 |
| `modules/tr/*` | Trusted Runtime 执行与校验 | `modules/tr/*` | 不加入 School 业务判断 |
| `recommendation-core/*` | 历史请求期实现壳层 | `modules/pma/*` 兼容壳 | 后续只保留桥接，不继续增加新逻辑 |
| `pde-core/*` | 历史 PDE / 请求期混合壳层 | `modules/pde/*` 或 `modules/pma/*` 兼容壳 | 按真实职责拆，不再扩大历史目录 |
| `runtime-core/*` | TR、共享工具、少量 Pack 兼容导出混放 | `modules/tr/*` + `packs/school-safety/providers/*` | School 专属文件逐步移出 |
| `pack-profiles/*` | School profile、Prompt 资产、provider 声明、质量要求 | `packs/school-safety/prompts/*`、`packs/school-safety/signals/*`、`packs/school-safety/enrichment/*`，并由 `modules/dpf/*` 编译引用 | 原始资产属于 Pack，不属于主链默认值 |
| `rule-library/*` | School 规则资产 | `packs/school-safety/knowledge/*`，并由 `modules/dpf/*` 编译引用 | 保留 Pack 归属 |
| `packs/school-safety/knowledge/*` | Pack 知识资产 | `packs/school-safety/knowledge/*` | 正确归属 |
| `packs/school-safety/signals/*` | Pack 信号定义 | `packs/school-safety/signals/*` | 正确归属 |
| `packs/school-safety/prompts/*` | Pack Prompt 资产 | `packs/school-safety/prompts/*` | 正确归属 |
| `packs/school-safety/enrichment/*` | Pack 差异补全与映射规则 | `packs/school-safety/enrichment/*` | 正确归属 |
| `packs/school-safety/providers/*` | Pack provider / 外部能力 | `packs/school-safety/providers/*` | 正确归属 |
| `api/*` | HTTP 接入层 | `api/*` | 保持薄接口 |
| `test/*` | 混合测试 | `test/*`，后续按模块与 Pack 再细分 | 本轮不搬动 |

## 8. 后续代码任务必须遵守的禁止项

### 8.1 主链禁止项

- `PMA` 不得解释 `School` 业务字段语义。
- `PMA` 不得直接读取 `School Pack` 原始 profile 树来决定业务主干。
- `TR` 不得承载 `School` 主题选择、学段裁决、属地业务判断。
- `PDE` 不得把 `School` 主题、学段、1530 位形写成通用默认值。

### 8.2 Pack 侧禁止项

- `Pack provider / skill` 不得被写成 `TAD OS` 主链默认依赖。
- `School Pack prompt` 主干不得反向改写 `TAD OS` 通用 contract。
- `School` 新字段不得直接进入 `modules/pma/*` 默认合同，必须先定义在 `Pack` 输入封套里。
- `School` 业务规则不得为了“方便复用”进入 `modules/tr/*`。

### 8.3 目录治理禁止项

- 不得继续把新的 `School` 语义写进 `recommendation-core/*`、`pde-core/*`、`runtime-core/*` 这类历史壳层。
- 新增 `School` 资产必须进入 `packs/school-safety/*`。
- 新增编译、manifest、registry 逻辑必须进入 `modules/dpf/*`。
- 新增中性请求或执行选择逻辑必须进入 `modules/pde/*` 或 `modules/pma/*`，且不能携带 `School` 业务解释。

## 9. 后续代码任务的最小执行顺序

1. 先把 `School Pack` 输入封套从 `modules/pma/contracts.js` 的默认语义中拆出来，改成显式 `packInput.school`。
2. 再把 `grade / scene / appellation / tagCount / contentLength / prv / city` 的解释规则迁到 `packs/school-safety/signals`、`prompts`、`enrichment`。
3. 再由 `modules/dpf` 把这些 Pack 资产编译成 `PMA` 可消费的中性选择器与策略结果。
4. 最后让 `modules/pma/*` 只消费编译结果，不再读取原始 School profile 和 provider 绑定。

这四步之前：

- 不应继续改 `TR` 去承担 School 业务判断。
- 不应继续通过补丁方式把更多 School 字段塞进请求期模块。

## 10. 最终固定口径

- `TAD OS` 主链只保留通用机制，不承载 `School Pack` 业务默认语义。
- `School Pack` 只通过 `Pack 契约 + Pack 资产 + DPF 编译结果` 接入主链。
- `modules/pma/*` 当前已确认存在明显 `School` 语义污染，后续代码任务必须按本文定义的边界逐步调整。
- `Open-Meteo` 等 School 外部能力属于 `packs/school-safety/providers/*`，不属于 `PDE` 本体，也不属于 `TAD OS` 主链默认能力。

本轮固定结论只有一句：

> **TAD OS 主链职责与 School Pack 外挂边界重构基线 v1 已固定。**
