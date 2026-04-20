# School Pack 业务原 Prompt 主干资产参考 v1

更新时间：2026-04-14

## 1. 文档目的

这份文档把 School Pack 当前真正被运行时消费的业务原 Prompt 主干明确写成显式资产说明。

从这一版开始，其他 agent 不需要依赖聊天上下文，也可以直接知道：

- 原 Prompt 放在哪里
- 运行时怎么读取
- 哪些字段是填槽位
- 哪些内容不能改写主干

本文件以 `task_239` 冻结的业务 Prompt 参考基线为主参考，在此基础上补充“资产路径 + 运行时消费路径”。

## 2. 资产路径

当前三套业务原 Prompt 主干资产位于：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json`

Profile 中的引用入口：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- 字段：`trAuthoringPrompt.businessPromptAssets`

## 3. 运行时消费路径

运行时主路径如下：

1. `modules/tr/llm-handoff-builder.js`
2. 调用 `packs/school-safety/runtime/template-provider.js`
3. 根据 `trAuthoringPrompt.businessPromptAssets[packKind]` 读取原始 Prompt 资产
4. 用当前请求与 `context_brief` 填入动态字段
5. 把渲染后的原始主干写入：
   - `pack_authoring_prompt.businessPromptAsset`
   - `pack_authoring_prompt.selectedTemplate.promptLines`

边界要求：

- 运行时必须优先读 Prompt 资产文件
- `businessPromptBackboneSummary` 只能保留为解释字段
- 不允许再用摘要句替代原始主干
- 如果资产缺失，运行时必须明确报错，不能静默退回摘要主干

## 4. 动态字段定义

当前原始 Prompt 资产允许的主要占位符如下：

| 占位符 | 含义 | 当前运行时优先来源 |
| --- | --- | --- |
| `[datetime]` | 当前日期或时间情境 | `packInput.school.datetime`，否则 `context_brief.timeWindow` |
| `[prv]` | 省级自然语言 | `packInput.school.prv` |
| `[city]` | 市级自然语言 | `packInput.school.city` |
| `[grade]` | 年级对象 | `packInput.school.grade`，否则学段相关槽位 |
| `[scene]` | 当前提醒场景 | `packInput.school.scene`，否则时间窗口或提醒原因 |
| `[appellation]` | 称呼 | `packInput.school.appellation`，否则 `salutation` |
| `[tagCount]` | 自然段目标数 | `packInput.school.tagCount`，否则输出段落数量 |
| `[contentLength]` | 目标字数 | `contentLength / contentLenth`，否则目标字数槽位 |

说明：

- 这些字段属于 School Pack Prompt 资产填槽，不是通用内核默认字段
- 字段解释继续只留在 School Pack 侧

## 5. 三套业务原 Prompt 主干全文

### 5.1 dismissal_1m

```text
你是一位学校老师，请给[grade]家长群写一条适合直接发群的安全提醒。

时间是[datetime]，地区是[prv][city]，当前场景是[scene]。
请用[appellation]作为称呼。

要求：
1. 写成老师在家长群里临时提醒一句的话，不要像正式通知。
2. 控制在[contentLength]字左右。
3. 只讲当前最要紧的1个主风险和1到3个可立即执行的动作。
4. 最后补1句家长承接提醒。
5. 不要输出额外说明，不要解释你是谁，不要写成公告。
```

### 5.2 weekly_5m

```text
你是一位学校老师，请给[grade]家长群写一条每周5分钟安全提醒。

时间是[datetime]，地区是[prv][city]，当前场景是[scene]。
请用[appellation]作为称呼。

要求：
1. 写成老师发在家长群里的周提醒，不要像工作总结或正式通知。
2. 控制在[contentLength]字左右。
3. 按[tagCount]个自然段左右组织内容。
4. 内容要自然包含：回看本周重点、提醒接下来几天或周末、给家长一个承接动作。
5. 不要出现机械栏目名，不要输出额外说明。
```

### 5.3 holiday_30m

```text
你是一位学校老师，请给[grade]家长群写一条假前专题安全提醒。

时间是[datetime]，地区是[prv][city]，当前场景是[scene]。
请用[appellation]作为称呼。

要求：
1. 写成老师在家长群里认真说明一次的长提醒，不要写成制度通知、落实方案或上级文件转发。
2. 控制在[contentLength]字左右。
3. 按[tagCount]个自然段左右组织内容。
4. 先讲为什么现在要提醒，再讲孩子怎么做、家长怎么配合、回家后还要继续怎么提醒。
5. 可以保留轻量政策锚点和留痕提示，但不要让政策和留痕压过正文主体。
6. 不要输出额外说明，不要写成公文。
```

## 6. 填槽与增强边界

允许做的事：

- 变量填充
- 推荐结果增强
- 属地 guidance 增强
- 天气增强
- 学段表达增强
- 多主题计划编排

不允许做的事：

- 用摘要句替代原始主干
- 把推荐结果改写成新的主任务
- 为了天气、属地、学段或多主题，改掉业务方原 Prompt 的核心写作任务
- 把系统内部 slot 名称直接当成正文主干

## 7. 给后续任务的直接规则

后续只要涉及以下内容：

- Prompt 资产
- managed request
- `TR`
- handoff
- authoring prompt

都应优先直接查看：

- `task_239` 参考基线文档
- 本文档
- `packs/school-safety/prompts/*.business-prompt.json`

不应再只依赖聊天记录理解业务原 Prompt 主干。
