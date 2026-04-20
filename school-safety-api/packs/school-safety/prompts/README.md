# School Pack / prompts

用于承载 School Pack 的 Prompt 与表达资产。

当前已落入的业务原 Prompt 主干资产：

- `dismissal_1m.business-prompt.json`
- `weekly_5m.business-prompt.json`
- `holiday_30m.business-prompt.json`

当前主参考版本：

- `task_267` 融合生产版 `v3`
- 设计文档：`docs/project-documents/SchoolSafety-业务原Prompt融合生产版-v3-task_267-Codex.md`

运行时消费边界：

- 原始主干由 `modules/tr/llm-handoff-builder.js` 通过 `packs/school-safety/runtime/template-provider.js` 读取
- 推荐结果、属地、天气、学段、多主题计划只允许做填槽和增强
- `businessPromptBackboneSummary` 仅作解释字段，不能替代原始主干
