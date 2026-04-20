# School Safety 工作区模块拓扑与渐进归位规则 v1

任务：`task_241 / Verdo`

更新时间：2026-04-13

## 0. 任务边界

### 0.1 为什么现在做

- `task_233-239` 已经把主链抽象、代码边界、算法图谱、业务 Prompt 基线固定清楚了。
- 当前核心架构口径已经明确为：`DKB -> PDE -> DPF -> TR`。
- 但工作区目录仍然保留大量历史实现形态，模块边界没有在目录结构上体现出来。
- 如果不先把“目标拓扑 + 渐进整理规则”固定清楚，后续任务即使按 `DKB / PDE / DPF / TR` 分工，代码仍会继续散在历史目录里。

### 0.2 本轮不做什么

- 不改任何运行时代码行为。
- 不迁移文件。
- 不重命名目录。
- 不改测试逻辑。
- 不调整 `task_240` 正在处理的实现文件。

### 0.3 本轮完成口径

本轮只能写：

> **工作区模块拓扑与渐进归位规则已冻结。**

不能写：

> **工作区已完成模块化改造。**

也不能写：

> **业务 Pack 已因此直接提升。**

## 1. 结论先行

### 1.1 核心结论

- 目标工作区必须按 `DKB / PDE / DPF / TR / packs/<pack-id>` 组织。
- `api / docs / scripts / test` 是外围支撑面，不应继续承载核心模块语义。
- `Open-Meteo` 这类天气能力属于 `Pack provider / Pack skill`，不属于 `PDE` 本体，也不属于 `TAD OS` 主链四层本体。

### 1.2 当前判断

- 当前工作区已经具备模块雏形，但仍处于“历史目录 + 新模块口径并存”的过渡状态。
- 这轮不做搬家，只固定目标结构和以后如何逐步整理。

## 2. 目标模块拓扑

建议目标拓扑如下：

```text
school-safety-api/
  dkb/
  pde/
  dpf/
  tr/
  packs/
    school-safety/
      knowledge/
      signals/
      prompts/
      enrichment/
      providers/
      runtime/
      tests/
  api/
  docs/
  scripts/
  test/
```

## 3. 各层职责边界

### 3.1 DKB

负责：

- 知识原料
- 候选事实
- 候选规则
- 候选模板
- 候选场景信号
- 证据和草稿原料

不负责：

- 在线裁决
- 在线生成
- 最终放行

### 3.2 PDE

负责：

- 请求理解
- 信号抽取
- 评分与排序
- 主题 / `packKind` / 渠道的上游裁决
- 请求编译与上游桥接

不负责：

- Pack 业务资产本体
- 最终事实真值
- 最终草稿放行

### 3.3 DPF

负责：

- Pack manifest
- capability registry
- Pack 资产编排
- Pack 工厂脚本
- Pack 发布与编译产物

不负责：

- 在线请求裁决
- 在线执行

### 3.4 TR

负责：

- 会话
- 规则执行
- 事实绑定
- handoff
- draft-check
- repair
- delivery candidate
- trusted guardrail
- trace / audit / event

不负责：

- School 主题池本体
- School Prompt 业务资产本体
- Open-Meteo 这类 Pack 外部 provider 本体

### 3.5 packs/<pack-id>

负责：

- 某个领域 Pack 的知识、信号、Prompt、enrichment、provider、Pack runtime 适配、Pack 测试

不负责：

- 主链默认语义
- 全局内核契约

## 4. 当前目录到目标模块的映射表

| 当前目录 | 当前现实职责 | 目标模块 | 目标去向建议 | 说明 |
| --- | --- | --- | --- | --- |
| `recommendation-core` | School Pack 智能推荐实现、请求编译桥接 | `PDE` | `pde/recommendation/` 与 `pde/request-compiler/` | 当前是历史目录名，本质属于 `PDE` 侧业务投影 |
| `pde-core` | 推荐内核、评分、路由、辅助 LLM 节点 | `PDE` | `pde/core/` | 属于 `PDE` 主体 |
| `runtime-core` | `TR` 执行能力、shared runtime、少量 Pack 临时适配混放 | `TR + shared runtime + Pack 临时适配` | `tr/core/`、`tr/shared/`、`packs/school-safety/runtime/`、`packs/school-safety/providers/` | 当前是最典型的混放目录 |
| `pack-profiles` | School Pack 的主题、Prompt、表达、TraceWatch、PDE profile | `DPF + Pack assets` | `packs/school-safety/prompts/`、`packs/school-safety/signals/`、`packs/school-safety/enrichment/`，同时由 `dpf/manifests/` 引用 | 是 Pack 资产，不是内核默认值 |
| `rule-library` | School 规则、质量画像、属地差异资产、推荐画像 | `DPF + Pack assets` | `packs/school-safety/knowledge/`、`packs/school-safety/enrichment/`，同时由 `dpf/manifests/` 引用 | 规则和质量画像都属于 Pack 资产 |
| `pack-runtime` | 已开始下沉的 Pack 运行时适配 | `packs/<pack-id>` | `packs/school-safety/runtime/` | 这是正确方向，应继续保持 |
| `api` | HTTP 接口与外部接入面 | 外围接入层 | `api/` 保持顶层 | 不属于四层之一，但应保持薄路由 |
| `test` | 各模块测试混放 | 测试支撑层 | `test/pde/`、`test/tr/`、`test/dpf/`、`test/packs/school-safety/`、`test/api/` | 这轮不迁移，只固定以后怎么分 |
| `dkb` | 知识原料与候选信号 | `DKB` | `dkb/` | 已基本对齐 |
| `fact-source` | 事实样例、地区事实包、时间事实包 | `DKB + Pack knowledge` | `dkb/facts/` 与 `packs/school-safety/knowledge/facts/` | 当前同时承载原料与 Pack 样例 |
| `template-pack` | 历史模板资产壳层 | `Pack assets` | `packs/school-safety/prompts/` 或 `packs/school-safety/runtime/templates/` | 不应长期独立在核心外 |
| `pack-factory` | Pack 工厂脚本、地区包生成、批处理合同 | `DPF` | `dpf/factory/` | 本质就是 `DPF` |
| `pack-manifests` | Pack manifest 与 capability registry | `DPF` | `dpf/manifests/` 与 `dpf/registry/` | 不应继续视为 Pack 本体目录 |
| `skills` | 技能实现 | 全局 skill 或 Pack skill | 全局保留 `skills/`；Pack 专属的迁到 `packs/<pack-id>/providers/` 或 `packs/<pack-id>/skills/` | 取决于是否领域绑定 |
| `skill-manifests` | 技能清单 | `DPF / registry` | `dpf/registry/skills/` | 属于注册面，不是运行时核心 |
| `shared` | 通用工具 | shared runtime | `tr/shared/` 或 `shared/` | 只保留中性工具，不承载 School 语义 |
| `domain-school-safety` | 旧的领域壳层目录 | `packs/school-safety` 兼容壳 | 保留兼容，后续不再扩写 | 可作为过渡壳，不再继续扩大 |

## 5. runtime-core 的目标拆分规则

`runtime-core` 当前不是单一模块，应视为三个部分混放：

### 5.1 归 TR 核心的文件

例如：

- `orchestrator.js`
- `session-builder.js`
- `rule-resolver.js`
- `fact-resolver.js`
- `draft-checker.js`
- `repair-instruction-builder.js`
- `llm-handoff-builder.js`
- `delivery-candidate-checker.js`
- `content-quality-checker.js`
- `time-fact-network-verifier.js`

这些属于：

- `tr/core/`

### 5.2 归 shared runtime 的文件

例如：

- `ids.js`
- `loaders.js`
- `pack-registry.js`
- `capability-registry.js`
- `pack-runtime-context.js`
- `skill-runtime.js`

这些属于：

- `tr/shared/` 或独立的 shared runtime 层

### 5.3 不应继续留在 runtime-core 的 Pack 专属文件

例如：

- `pack-1530-runtime.js`
- `school-weather-fact-provider.js`
- 以及未来新增的 School 专属 provider / template adapter / Pack-specific helper

这些应归到：

- `packs/school-safety/runtime/`
- `packs/school-safety/providers/`

## 6. Pack 内部目录建议

以 `packs/school-safety/` 为例，建议结构如下：

| 目录 | 职责 | 典型内容 |
| --- | --- | --- |
| `knowledge` | Pack 业务知识与静态资产 | 规则、事实包、场景登记、地区差异、质量画像 |
| `signals` | Pack 信号定义与推荐画像 | 主题词、显式主题策略、属地底板、天气信号映射 |
| `prompts` | Pack Prompt 与表达资产 | `trAuthoringPrompt`、表达合同、模板帧、Prompt 参考基线 |
| `enrichment` | Pack 补强资产 | 属地 guidance、学段 bias、watchlist 显化、桥接提示 |
| `providers` | Pack 外部 provider / skill | 天气 provider、外部数据读取器、Pack 专属 skill |
| `tests` | Pack 定向测试 | Pack 回归、桥接测试、provider 测试 |

补充建议：

- 如确有需要，可增加 `runtime/` 目录，专门存放 Pack 运行时适配器。
- 新的 Pack 专属运行时辅助，不应再直接写进 `runtime-core/`。

## 7. 渐进整理规则

### 7.1 不一次性搬家

- 本轮之后不做整仓库一次性目录搬迁。
- 所有整理都采用“渐进式整理”。

### 7.2 touched file 优先整理

- 某个文件一旦因为真实任务被修改，就优先判断它是否仍在错误目录。
- 如果它明显属于目标模块，应在该任务允许范围内顺手整理到目标模块，或至少先通过兼容壳准备好迁移入口。

### 7.3 新文件必须按目标模块放置

- 从 `task_241` 开始，新文件不应再继续随手放进历史混合目录。
- 新增文件必须优先放进目标模块对应位置：
  - `PDE` 的新文件放 `pde/...`
  - `TR` 的新文件放 `tr/...` 或当前兼容壳对应位置
  - Pack 资产新文件放 `packs/<pack-id>/...`
  - provider / skill 新文件放 `packs/<pack-id>/providers/` 或 `packs/<pack-id>/skills/`

### 7.4 运行中任务不因目录整理中断

- 目录整理不能打断正在进行的业务主线任务。
- 若某轮任务以行为修正、验真、回归为主，而目录搬动会放大风险，则先保留兼容壳，下一轮再整理。

### 7.5 兼容壳优先于硬切换

- 在真正迁移文件前，可以先建立兼容壳、注册入口、导出转发层。
- 先让模块归属清楚，再做物理路径迁移。

### 7.6 测试跟着模块走，但不是现在立刻搬

- 现有 `test/` 先保持不动。
- 后续新增测试要开始按模块归类命名。
- 只有在触碰老测试时，才顺手整理到目标分组。

## 8. Open-Meteo 的归属规则

### 8.1 正式归属

`Open-Meteo` 这类天气能力正式归属为：

- `packs/school-safety/providers/weather/`

或在 skill 化后归为：

- `packs/school-safety/skills/weather/`

### 8.2 明确不属于什么

它不属于：

- `PDE` 本体
- `TR` 本体
- `DKB / PDE / DPF / TR` 四层主链默认能力

### 8.3 理由

- 它服务的是 `School Pack` 的天气事实读取。
- 它应由 Pack profile / Pack manifest 绑定并消费。
- 主链只应该消费“已绑定的 Pack provider 结果”，不直接拥有具体天气厂商实现。

## 9. 给后续实现者的规则

### 9.1 目录判断优先级

以后新增或修改文件时，按下面顺序判断目录归属：

1. 这是 `DKB` 原料吗？
2. 这是 `PDE` 的请求理解 / 评分 / 路由吗？
3. 这是 `DPF` 的 manifest / registry / 工厂脚本吗？
4. 这是 `TR` 的执行 / 校验 / 审计吗？
5. 这是某个 Pack 的知识、信号、Prompt、enrichment、provider 或测试吗？

### 9.2 禁止继续扩大的历史目录

以下目录当前可以兼容保留，但不应继续扩大其语义杂糅程度：

- `recommendation-core`
- `runtime-core`
- `rule-library`
- `pack-profiles`
- `template-pack`

### 9.3 允许短期保留的兼容壳

- `domain-school-safety`
- `pack-runtime`
- `pack-manifests`

这些目录可以暂时保留，但后续新增内容应优先进入目标模块结构，而不是继续把旧壳层做大。

## 10. 最终固定口径

- 目标工作区必须按 `DKB / PDE / DPF / TR / packs/<pack-id>` 组织。
- 当前目录到目标模块的映射关系已明确。
- `runtime-core` 当前是 `TR + shared runtime + Pack 临时适配` 的混合目录，后续必须渐进拆分。
- `Open-Meteo` 这类能力属于 `Pack provider / Pack skill`，不属于 `PDE` 本体，也不属于 `TAD OS` 主链四层本体。
- 本轮正式口径只能写：

> **工作区模块拓扑与渐进归位规则已冻结。**
