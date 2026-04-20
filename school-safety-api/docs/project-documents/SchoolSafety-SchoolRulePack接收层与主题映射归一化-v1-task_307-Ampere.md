# task_307 / Ampere：School Rule Pack 接收层与主题映射归一化 v1

## 1. 任务背景

`task_305` 已固定 School Pack 与主链职责边界，`task_306` 已把 `scene bundle` 接入请求期编译链路：`DPF` 编译，`PMA` 读取，`TR` 执行。

当前新增一批豆包规则材料，其中包含 `taxonomy`、`draft-check`、运行主题映射、`scene bundle catalog` 等内容。它们已经被整理成规范化接收版，但仍只能作为规则接收层输入，不能直接作为运行时正式规则。

本轮目标是建立 School Rule Pack 的接收层与主题映射归一化能力，为后续把规则材料转成正式 Pack 资产做准备。

## 2. 最高优先级约束

1. 业务规则不得侵入 `TAD OS` 主链。
2. 不得把 School 业务枚举、主题语义、1530 规则、城市属地规则写进通用 `PDE / DPF / PMA / TR` 内核。
3. 本轮不得让原始豆包材料成为运行时权威来源。
4. 本轮不得出现两套并行执行规则。
5. `example`、`referenceExample`、`teacherLeadPoints`、`expressionFocus`、`draftCheckHints`、`sourceEvidenceRefs` 只能作为参考方向，不得被当成固定生成文案或固定业务字段。
6. 杭州、浙江、钱塘江等原始显型属地内容已经被替换为可插拔占位；后续不得再把具体城市当成固定字段写回运行时。

## 3. 必看参考材料

Ampere 必须优先读取以下规范化材料，不要直接以桌面附件或原始归档为准：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.1-normalized/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.1-normalized/School 1530 Rule Pack v1_ Comprehensive Guide.normalized.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.1-normalized/School Pack Taxonomy Version 1.1.normalized.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.1-normalized/学校草稿检查与运行主题映射.normalized.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.2-normalized/README.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.2-normalized/School Scene Bundle Catalog v1.2.normalized.md`

仅用于追溯，不作为实现输入：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.1/`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/doubao-rule-pack/v1.2-raw/`

必须对齐的工程基线：

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolPack-重建蓝图与主链职责对齐-v1-task_305-Verdo.md`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-strategies/scene-bundle-policy.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/dpf/school-pack-request-artifacts.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/manual-rules/rule-inventory.v1.json`

## 4. 本轮实施范围

本轮只做 School Pack 内部的规则接收层与主题映射归一化，不改请求期生成行为。

允许修改：

- `packs/school-safety/**`
- `test/task-307-*.test.js`
- 必要的文档与台账

原则上不修改：

- `modules/tr/**`
- `modules/pma/**`
- 通用 `TAD OS` 主链内核

如确实需要改 `modules/dpf/school-pack-request-artifacts.js`，只能用于读取 Pack 侧已归一化资产，不得写入 School 业务判断。

## 5. 输入清单与归一化要求

### 5.1 规则材料接收层

建立一个 School Pack 内部接收层，用来表达：

- `sourceMaterialVersion`
- `normalizedMaterialVersion`
- `sourcePaths`
- `trustedForRuntime: false`
- `referenceOnlyFields`
- `citySpecificPlaceholders`
- `forbiddenRuntimeAssumptions`

接收层必须明确：

- 规范化材料是源资料，不是最终执行规则。
- 原始材料不能被请求期直接读取。
- 后续正式 Pack 只能由编译后的资产提供给 `DPF`。

### 5.2 主题映射归一化

建立一张 `T01-T10 -> runtimeThemeId` 的归一化映射表。

映射原则：

- 工程当前已有 ID 优先，豆包建议 ID 不能覆盖工程现有 ID。
- 同一主题只能有一个最终 `runtimeThemeId`。
- 有冲突或工程未确认的主题，必须标记为 `pending`，不得强行接入运行时。

当前必须特别检查：

- 豆包将消防写为 `fire_safety`，工程已有基线更接近 `fire_emergency_safety`。
- 豆包将防溺水写为 `drowning_prevention`，工程已有基线是 `anti_drowning`。
- 豆包将防欺凌写为 `bullying_prevention`，工程已有基线是 `anti_bullying`。
- 豆包将网络安全写为 `cyber_safety`，工程内存在 `network_security` 与 `network_safety` 两种历史迹象，必须给出兼容判断，不能擅自选一个。
- 豆包将防灾减灾写为 `disaster_prevention`，工程当前更常见的是 `extreme_weather_general_safety`，二者语义不完全等价，必须标记差异。
- `T08 国家安全教育` 当前不能默认写进 TR 或通用主链；如果工程没有正式 runtime ID，应保持待确认。

### 5.3 字段语义归一化

对豆包材料中的字段做接收层语义标注：

- `packKinds`：规则适用规格，不等于前端可被系统自动改写。
- `deliveryModes`：交付模式候选，不等于请求期可自由切换。
- `gradeBands`：年段适配标签，不得覆盖前端 `grade` 映射结果。
- `applicableDateRoles`：日期角色匹配条件，不得自动改写前端 `packKind` 或 `themeCategory`。
- `applicableWeatherRoles`：天气匹配条件，只能在当前主题内增强，不得切换主题。
- `applicableLocalityRoles`：属地画像标签，不得写死城市。
- `actionPoints` / `parentResponsibilityPoints` / `teacherLeadPoints`：内容候选与参考方向，不是固定文案。
- `sourceEvidenceRefs`：证据线索，不是运行时生成内容。

## 6. 交付物

建议交付以下资产：

1. School Pack 接收层策略或索引文件，放在 `packs/school-safety` 内部。
2. 主题映射归一化资产，能清楚表达 `T01-T10`、豆包建议 ID、工程 runtime ID、状态、冲突说明。
3. 对 `referenceExample` 与其他参考字段的保护逻辑或校验说明，防止被误编译为固定文案。
4. 专项测试，至少覆盖：
   - 不读取原始材料作为运行时规则。
   - 杭州、浙江、钱塘江等显型内容不会进入归一化资产。
   - `example` 不再作为固定字段存在。
   - 冲突主题 ID 不会被自动覆盖。
   - School 规则不写入 `TR / PMA / TAD OS` 通用主链。
5. 更新项目记忆与任务总线。

## 7. 明确不做

本轮不做以下事情：

- 不把 80 条 `scene bundle` 直接接入请求期。
- 不扩写 `TR` 提示词。
- 不新增 School 业务特判。
- 不修改前端入参合同。
- 不把杭州样例作为默认城市。
- 不把豆包的 `referenceExample` 当最终模板。
- 不实现智能推荐。

## 8. 验收标准

本轮完成后应满足：

- 其他 agent 能从规范化材料路径找到唯一参考入口。
- 工程内有明确的规则接收层，能说明哪些字段是参考、哪些字段可编译、哪些字段禁止进入运行时。
- `T01-T10` 到工程 runtime theme 的映射冲突被显式标出。
- `School` 业务仍留在 `packs/school-safety`，没有进入 `TAD OS` 通用主链。
- 运行时仍然保持 `task_306` 的单一编译工件消费路径。

## 9. 一句话目标

把豆包规则材料先变成可控、可审计、不会污染主链的 School Pack 接收层，再为后续正式编译 `scene bundle core / locality overlay / evidence map` 做准备。
