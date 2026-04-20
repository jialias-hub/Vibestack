# 1530 输入源优先级说明

## 目的

为 Verdo、Ampere、TraceWatch 后续使用同一批 1530 输入源提供统一依据，避免出现“口头判断”和“正式规则来源”混用的情况。

## 来源优先级

### A 级：正式规则主依据

满足以下任一条件的材料，作为规则重建的主依据：

- 已纳入工作区并被明确指定为 School 业务正式输入源的规则纲要
- 教育部、应急管理部、气象部门、地方教育主管部门的正式文件或正式公开制度文本
- 经项目确认后写入工作区的正式规则包文档

当前对应材料：

- `packs/school-safety/source-materials/1530/raw/docs/1530-rule-pack-guideline.v1.source.md`

### B 级：辅助佐证依据

用于补充解释、交叉核对、还原原始材料形态，但不能单独推翻 A 级规则。

- 用户提供的 1530 制度图片材料
- 地方学校、地方制度、标杆案例图片或整理稿
- OCR 前的截图、照片、扫描件

当前对应材料：

- `packs/school-safety/source-materials/1530/raw/images/1530-doc-page-01.png`
- `packs/school-safety/source-materials/1530/raw/images/1530-doc-page-02.png`
- `packs/school-safety/source-materials/1530/raw/images/1530-doc-page-03.png`
- `packs/school-safety/source-materials/1530/raw/images/1530-doc-page-04.png`
- `packs/school-safety/source-materials/1530/raw/images/1530-doc-page-05.png`
- `packs/school-safety/source-materials/1530/raw/images/1530-doc-page-06.png`
- `packs/school-safety/source-materials/1530/raw/images/1530-doc-page-07.png`
- `packs/school-safety/source-materials/1530/raw/images/1530-doc-page-08.png`

### C 级：分析解释依据

只能用于帮助理解，不得直接作为强规则来源：

- 专家点评
- 我们的分析结论
- 测试阶段的人工归因

### D 级：历史参考依据

只保留作历史对照，不能继续直接主导当前 1530 规则：

- 旧版 School Pack 规则
- 已确认与新 1530 口径冲突的旧合同
- 历史实验性 Prompt 或临时修补规则

## 使用规则

1. A 级优先于 B/C/D 级。
2. B 级只能补充 A 级，不能单独覆盖 A 级。
3. C 级只能形成解释、任务建议或待确认项，不能直接写成强校验规则。
4. D 级只能保留对照价值，不能继续作为当前 Pack 主合同。

## 对 School Pack 的直接约束

- `packKind` 位形规则以 A 级材料为准。
- `dismissal_1m / weekly_5m / holiday_30m` 的主题数量、结构要求、学段要求、家校联动边界，应优先按 A 级规则重建。
- 旧 School Pack 中与 A 级规则冲突的条目，后续应标记为退役或仅参考。
