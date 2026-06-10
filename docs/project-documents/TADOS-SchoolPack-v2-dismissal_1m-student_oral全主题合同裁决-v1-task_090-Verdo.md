# TADOS-School Pack v2 dismissal_1m + student_oral 全主题合同裁决 v1

- 任务编号：`task_090`
- 角色：`Verdo`
- 时间：`2026-04-26`
- 任务线：School API 交付保障 + 平台主线治理
- 任务性质：Pack v2 最小重构裁决
- 覆盖范围：`packKind = dismissal_1m`、`audienceMode = student_oral`
- 城市 / 属地范围：本轮不做深属地，只定义属地不得串题
- 主题范围：10 个 canonical theme
- 是否直接改代码：否
- 是否输出运行期 prompt 文案：否

## 1. 为什么现在必须做 Pack v2 子合同

当前 `node_card_primary` 已接入，但旧 School Pack 资产仍混合了：

- 家长群规则
- 交通默认骨架
- 属地增强线索
- 周提醒结构
- 假前专题结构
- 旧正例与旧 fallback

这导致 `dismissal_1m + student_oral` 在部分主题上处于半新路径：

- 有 `firstDraftCard / draftCheckCard / repairCard`
- 但没有当前主题的 `restrictedPartialRepairContract`
- TR 仍可能被迫根据旧 issue、旧词表或旧点位推断业务修补边界

正式结论是：

> 不能再继续按单个主题补洞。`dismissal_1m + student_oral` 必须从混合 School 资产中单独定义 Pack v2 子合同，让 10 个主题都有清晰准入、动作语义、禁止跨域、受众责任、标题开头结尾和 repair 缺合同时的运行策略。

## 2. 本轮不做什么

- 不修改 TR 代码
- 不把规则写成 prompt 文案
- 不只修 `food_safety / traffic_safety`
- 不展开深属地规则
- 不把天气事实扩写成天气专题
- 不把家长群规则混进 `student_oral`
- 不把旧 `positiveExamples / fallbackInstructions` 作为生成链材料

## 3. 四问归因

| 问题 | 裁决 |
| --- | --- |
| 主链机制还是 Pack 内容 | 主要是 Pack 内容合同问题，同时暴露主链执行边界问题 |
| 属于哪一层 | Pack 定义合同，RNC 投影节点卡，TR 只读执行 |
| 是否违反 pack-neutral | 如果 TR/router 内置 School 主题词、家长责任词、交通锚点，就是违反；如果由 Pack 编译合同、RNC 投影、TR 只读，则不违反 |
| 是否防止他线复现 | 能；其他 Pack 也会遇到“有节点卡但缺主题 repair 合同”的问题 |

## 4. 一句总裁决

> `dismissal_1m + student_oral` 必须新增 `school_safety_dismissal_1m_student_oral_theme_contract_v2`，覆盖 10 个 canonical theme；任一主题在 `node_card_primary` 下没有 `restrictedPartialRepairContract`，不得进入 LLM repair，只能保留可用首稿并显式标记合同缺失，或在无可用首稿时显式失败。

## 5. 正式对象

正式对象名：

```text
school_safety_dismissal_1m_student_oral_theme_contract_v2
```

机器可读草案：

```text
docs/project-documents/school-safety-dismissal-1m-student-oral-theme-contract.v2.json
```

是什么：

- `dismissal_1m + student_oral` 的 Pack v2 子合同
- 覆盖 10 个主题的准入、动作点、场景锚点、受众责任、repair patch、标题、开头、结尾和缺合同运行策略

不是什么：

- 运行期 prompt
- 推荐句库
- 黑名单句库
- TR 业务词表
- 家长群合同
- `weekly_5m / holiday_30m` 合同

谁负责产生：

- School Pack 合同资产
- `packs/school-safety/request-compiler.js` 编译当前请求可用子合同

谁负责消费：

- `compiledGenerationTaskPlan`
- `compiledNodeExecutionProfileBundle.repairProfile`
- RNC `repairCard`
- TR 通用执行层

谁不能写：

- `modules/tr/*` 不能写 School 主题动作、家长责任转移、交通锚点或主题 fallback
- RNC 不能发明业务语义，只能投影 Pack 合同
- 模型不能自行判断主题边界

## 6. canonical theme 与映射

本轮 canonical theme 固定为：

| canonical themeId | 显示名 | 映射裁决 |
| --- | --- | --- |
| `traffic_safety` | 交通安全 | 直接使用 |
| `food_safety` | 食品安全 | 直接使用 |
| `anti_drowning` | 防溺水安全 | `drowning_prevention` 只能作为旧别名 |
| `fire_emergency_safety` | 消防安全 | `fire_safety` 只能作为旧别名 |
| `anti_bullying` | 防欺凌安全 | `bullying_prevention` 只能作为旧别名 |
| `home_safety` | 居家安全 | 直接使用 |
| `network_safety` | 网络安全 | `network_security / cyber_safety` 只能映射到 `network_safety` |
| `national_security` | 国家安全教育 | 本轮 restricted，不允许自动泛化 |
| `mental_health` | 心理健康 | `psychological_health` 映射到 `mental_health` |
| `extreme_weather_general_safety` | 极端天气安全 | `disaster_prevention` 映射到该主题，但不得静默扩成全灾害专题 |

## 7. 主题准入总表

| themeId | admissionStatus | 裁决 |
| --- | --- | --- |
| `traffic_safety` | `active` | 可进入 1 分钟学生口头提醒；允许交通场景锚点 |
| `food_safety` | `active` | 可进入；禁止回流交通锚点和默认天气句 |
| `anti_drowning` | `active` | 可进入；只讲远离水边、不开私自下水、求助不盲救 |
| `fire_emergency_safety` | `active` | 可进入；只讲不碰火电、先离开、求助、逃生边界 |
| `anti_bullying` | `restricted` | 仅在显式主题选择、校内风险线索或 Pack 已准入时进入，不扩成处置流程课 |
| `home_safety` | `active` | 可进入，但必须定义为“放学前提醒回到家后的立即安全边界”，不能写成长篇家庭监护课 |
| `network_safety` | `restricted` | 命名统一后可进入；需要 Pack 补最小动作合同，不得写成家长手机监管 |
| `national_security` | `restricted` | 不适合低年段自动泛化；只允许极简学生行为边界 |
| `mental_health` | `restricted` | 只允许支持性、求助型、非诊断表达 |
| `extreme_weather_general_safety` | `restricted` | 必须有事实准入或显式主题选择，不得伪造天气事实 |

说明：

- `active` 不等于默认主题，只表示该主题在 Pack 合同完整时可进入 `dismissal_1m + student_oral`。
- `restricted` 表示必须满足额外准入条件，不能被 PMA / TR 当默认主题或默认 repair 目标。
- 本轮不设置 `unsupported` 主题，但 `national_security / mental_health / network_safety / extreme_weather_general_safety` 在缺少对应合同字段时必须按合同缺失处理。

## 8. 每个主题的合同结构

逐主题完整结构见机器可读草案：

```text
docs/project-documents/school-safety-dismissal-1m-student-oral-theme-contract.v2.json
```

每个主题必须至少包含：

```json
{
  "themeId": "",
  "displayTitle": "",
  "admissionStatus": "active | restricted | unsupported",
  "unsupportedReason": "",
  "maxActionPoints": 3,
  "studentExecutableActions": [],
  "forbiddenCrossThemeDomains": [],
  "allowedSceneAnchors": [],
  "forbiddenSceneAnchors": [],
  "audienceResponsibilityPolicy": {},
  "repairPatchProfile": {},
  "titlePolicy": {},
  "openingPolicy": {},
  "closurePolicy": {}
}
```

正式要求：

- `studentExecutableActions.length <= 3`
- 每个 action 必须有 `pointId / semanticFamily / coreMeaning / evidenceSlots / acceptableParaphraseGroups / forbiddenSubstitutions`
- `repairPatchProfile` 必须显式声明保留标题、主题、受众和核心动作语义
- `openingPolicy.requiredScene` 必须为 `放学前`
- `closurePolicy.mustHaveSafetyClosure` 必须为 `true`

## 9. 争议裁决

### 9.1 `student_oral` 下家长表达

裁决：

> 默认禁止“回家后告诉爸爸妈妈 / 请家长提醒 / 家长配合 / 家长监督 / 家长接送”等责任转移表达进入正文主表达。

允许的唯一方向：

- 遇到危险
- 身体不舒服
- 被威胁
- 情绪困扰
- 拿不准是否能做

在这些情况下，可以把 `找老师 / 家长 / 可信大人` 作为 **学生求助动作**。

禁止的方向：

- 把动作主体改成家长
- 把结尾改成请家长继续监督
- 把家校协同写成学生口头稿主段落
- 把接送、看护、检查、管理、陪同写成家长责任要求

### 9.2 非交通主题的交通锚点

裁决：

> 非 `traffic_safety` 默认禁止出现 `路口 / 斑马线 / 过马路 / 接送点 / 校门口` 这类交通场景锚点。

例外条件：

- 当前主题就是 `traffic_safety`
- 或 Pack 已编译天气 / 属地合同，明确允许路线类场景作为背景，且不改变当前主题动作语义

本轮因为不做深属地，所以除 `traffic_safety` 外，所有主题都先把这些锚点列入 `forbiddenSceneAnchors`。

### 9.3 `home_safety`

裁决：

> `home_safety` 可以进入 `dismissal_1m + student_oral`，但必须是“放学前提醒回到家后的立即安全边界”，不能写成长篇家庭监护课。

允许动作：

- 阳台、窗边、高处不探身不攀爬
- 刀具、药品、清洁剂等危险物不乱碰
- 独自在家不给陌生人开门，不会用的电器先问可信大人

禁止：

- 家长全程看护
- 家长检查家中危险物
- 家庭监护责任清单
- 交通回家路上安全替代居家安全

### 9.4 `national_security`

裁决：

> `national_security` 不适合小学低段自动泛化为 1 分钟口头提醒；本轮设为 `restricted`。只有在显式主题选择、年段适配合同存在、且表达压到学生可执行边界时才可进入。

允许的极简边界：

- 不乱拍、不乱发可能敏感的内容
- 不转发来源不明或可疑信息
- 拿不准能不能拍、发、转时先问老师或可信大人

禁止：

- 政策概念课
- 总体国家安全观术语堆叠
- 要求学生识别、调查、处置国家安全事件

### 9.5 `mental_health`

裁决：

> `mental_health` 可以保留为 `restricted` 主题，允许“找老师、家长或可信大人求助”作为学生求助通道，但禁止把责任转给家长监督。

允许：

- 说出难过、紧张、害怕、压力大的感受
- 不硬扛
- 找老师、家长或可信大人说
- 情绪上来时先停一停

禁止：

- 医学化诊断
- 危机渲染
- 纪律训话
- “请家长多观察 / 家长负责疏导”等责任转移

## 10. 运行策略裁决

### 10.1 缺 `restrictedPartialRepairContract` 时是否允许 LLM repair

裁决：

> 不允许。

在 `node_card_primary` 下，某主题没有 `restrictedPartialRepairContract` 时：

- 不得进入 `restricted_partial_llm_repair`
- 不得进入 `heavy_repair`
- 不得使用旧 Pack 正例或 fallback
- 不得由 TR/router 临时补 School 词表

### 10.2 必须新增诊断字段

建议新增：

```json
{
  "repairContractCoverageStatus": "missing",
  "contractMissingInNodeCardPrimary": true,
  "repairSkippedReason": "restricted_partial_repair_contract_missing"
}
```

### 10.3 finalStatus

首稿可用时：

```json
{
  "finalStatus": "restricted_contract_missing_preserve_draft"
}
```

首稿不可用时：

```json
{
  "finalStatus": "explicit_failure_contract_missing"
}
```

### 10.4 `legacyCompatibilityPath=false` 是否足以代表健康

裁决：

> 不够。

`legacyCompatibilityPath=false` 只能说明没有走旧兼容路径，不能说明当前主题合同齐备。

健康状态必须同时满足：

- `node_card_primary=true`
- `repairContractCoverageStatus=covered`
- `contractMissingInNodeCardPrimary=false`
- `themePatchProfilePresent=true`
- `coreActionSemanticLocksPresent=true`
- `repairCard` 只投影当前主题合同

## 11. RNC 投影裁决

RNC 必须从 Pack 编译产物投影：

- 当前主题合同
- 当前主题 `themePatchProfile`
- 当前主题 `coreActionSemanticLocks`
- 当前主题 `forbiddenCrossThemeDomains`
- `audienceResponsibilityPolicy`
- `repairPatchProfile`
- `titlePolicy`
- `openingPolicy`
- `closurePolicy`
- `repairContractCoverageStatus`

RNC 禁止投影：

- DKB 原始证据正文
- 原始 prompt 行
- 旧 `positiveExamples`
- 旧 `fallbackInstructions`
- 非当前主题的动作点
- 非当前受众的家长群合同

## 12. TR/router 消费裁决

TR/router 只能消费：

- `repairCard.repairContractCoverageStatus`
- `repairCard.restrictedPartialRepairContract`
- `repairCard.themePatchProfile`
- `repairCard.coreActionSemanticLocks`
- `repairCard.repairPatchProfile`
- `repairCard.titlePolicy`
- `repairCard.openingPolicy`
- `repairCard.closurePolicy`
- `repairCard.failurePolicy`

TR/router 不能新增：

- School 主题动作词表
- 家长责任转移词表
- 交通场景锚点
- 食品 / 防溺水 / 消防 / 心理等主题规则
- 默认 shared 补句
- 默认天气句
- 默认标题修复语义

## 13. 给 Ampere 的实施清单

### 13.1 Pack 合同

建议文件：

- `packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json`
- `packs/school-safety/profiles/school-safety-pack-profile-v1.json`
- `packs/school-safety/request-compiler.js`

任务：

1. 接收 `school-safety-dismissal-1m-student-oral-theme-contract.v2.json` 作为 Pack v2 子合同草案。
2. 编译 `schoolSafetyDismissal1mStudentOralThemeContractV2`。
3. 按 `packKind + audienceMode + themeId` 选出当前主题合同。
4. 为全部 10 个主题生成 `restrictedPartialRepairContract`。
5. 输出 `repairContractCoverageStatus`。

### 13.2 RNC

建议文件：

- `modules/runtime-node-card-compiler/build-repair-card.js`
- `modules/runtime-node-card-compiler/build-draft-check-card.js`
- `modules/runtime-node-card-compiler/build-first-draft-card.js`

任务：

1. `repairCard` 投影当前主题 `restrictedPartialRepairContract`。
2. `draftCheckCard` 投影当前主题 required point 证据槽和禁止跨域。
3. `firstDraftCard` 只投影当前主题允许的动作与场景锚点。
4. 在所有卡片中保留 `sourceRefs`。

### 13.3 TR / router

建议文件：

- `modules/tr/repair-instruction-builder.js`
- `modules/tr/llm-node-router.js`
- `modules/tr-v2/run-repair-node.js`

任务：

1. 缺 `restrictedPartialRepairContract` 时跳过 LLM repair。
2. 输出 `repairSkippedReason=restricted_partial_repair_contract_missing`。
3. 把旧 School 硬词判断改为读取 `coreActionSemanticLocks`。
4. 禁止 TR 根据 themeId 自行补动作或场景。

### 13.4 Tracewatch

优先复验：

1. 10 个主题 `repairContractCoverageStatus`
2. 非交通主题是否仍出现交通锚点
3. `student_oral` 是否仍出现家长责任转移
4. 缺合同时是否跳过 LLM repair
5. `legacyCompatibilityPath=false` 与合同覆盖状态是否分开诊断

## 14. 最终裁决

1. `dismissal_1m + student_oral` 必须有独立 Pack v2 子合同，覆盖 10 个主题。
2. `student_oral` 下家长责任转移默认禁止；成人只可作为学生求助通道出现。
3. 非交通主题默认禁止交通锚点；本轮不做深属地，只允许已编译属地合同在不改主题时增强。
4. `home_safety` 可进入，但只能是回家后的立即安全边界。
5. `national_security` 设为 `restricted`，只允许极简学生可执行边界。
6. `mental_health` 设为 `restricted`，只允许支持性求助表达，不允许家长监督责任。
7. 任一主题缺 `restrictedPartialRepairContract`，不得进入 LLM repair。
8. `legacyCompatibilityPath=false` 不代表健康，必须单独诊断合同覆盖。
9. JSON 草案是本轮机器可读裁决产物，不是 active runtime Pack 资产；Ampere 需按合同接入，而不是继续猜业务规则。
