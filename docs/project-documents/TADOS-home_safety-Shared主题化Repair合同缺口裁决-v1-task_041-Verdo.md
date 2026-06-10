# TAD OS home_safety Shared 主题化 Repair 合同缺口裁决 v1

- 用户任务口径：`Task 40 / Verdo`
- 总线登记：`task_041 / Verdo`
- 说明：当前总线已有 Kepler 的 `task_040`，为避免覆盖既有任务，本轮按 `task_041` 登记，但内容对应用户指定的 `Task 40 / Verdo`
- 问题类型：Pack 内容合同问题
- 层级归属：`Pack`
- 是否违反 `pack-neutral`：当前不违反；这说明主链已停止用默认骨架乱补，问题已收敛到 Pack 合同不足
- 是否能防止他线复现：能；shared repair 合同是通用治理点
- 本轮不做：不动 `TR`、不加黑名单、不改模型槽、不细化预算阈值、不写实现补丁

## 1. 总裁决

`dismissal_1m + home_safety` 下，剩余主问题不是模型问题，也不是 TR 预算问题，而是 Pack 没有把 shared 点编译成足够完整的主题化 repair 合同。

一句可执行口径：

> `shared.school_family_coordination` 在 `dismissal_1m + home_safety` 下缺的是完整的 `themeScopedSharedRepairContracts` 合同层，其中最薄弱的是 `audience scoped expression contract`；`allowedPointIds / allowedActionDomains` 是必要准入字段，但不是唯一缺口。`shared.holiday_pre_leave_education` 只有在假前时间信号成立时才算合同缺口；无假前信号时它不应进入必补点，也不应进入 repair。

## 2. 对象定义

### 2.1 `themeScopedSharedRepairContracts`

- 是什么：Pack 为 shared 点编译出的当前主题、当前受众、当前位形 repair 合同。
- 不是什么：原始 shared 词表、默认 shared 句、TR 临时补句。
- 谁产生：`packs/school-safety/request-compiler.js`。
- 谁消费：`TR repair` 只能读取该合同。
- 谁不能写：`TR` 不能在合同缺失时自己补 shared 句。

### 2.2 `audience scoped expression contract`

- 是什么：同一个 shared 点在 `student_oral` 与 `parent_group` 下分别应该如何表达、谁是说话对象、允许几句、不能出现哪些受众错位。
- 不是什么：把同一句 generic shared 文案给所有受众共用。
- 谁产生：School Pack。
- 谁消费：`first_draft / repair / template-provider`。
- 谁不能写：主链不能根据受众模式猜表达。

### 2.3 `allowedPointIds / allowedActionDomains`

- 是什么：shared 点是否允许进入当前 repair 的准入边界。
- 不是什么：表达合同本身。
- 谁产生：School Pack 编译层。
- 谁消费：TR repair gate 与 prompt contract。
- 谁不能写：TR 不能把 shared 点自行加入当前主题动作域。

## 3. 两个 shared 点分别缺什么

## 3.1 `shared.school_family_coordination`

### 裁决

在 `dismissal_1m + home_safety` 下，它缺的是完整的 Pack 侧 shared repair 合同，不是 TR 句子。

具体分层：

| 合同层 | 当前判断 | 裁决 |
| --- | --- | --- |
| `themeScopedSharedRepairContracts` | 需要成为主合同载体；当前若只有 `summary / repairInstruction` 字符串，不足以支撑稳定 repair | 必须补齐 |
| `audience scoped expression contract` | 当前最薄弱；`student_oral` 与 `parent_group` 不能共用 generic 家校句 | 必须补齐 |
| `allowedPointIds / allowedActionDomains` | 必须显式包含 `shared.school_family_coordination` 与当前 home_safety 允许动作域 | 必须保留并更严格 |

### 最小合同字段

`shared.school_family_coordination` 在 `dismissal_1m + home_safety` 下至少应编译为：

```json
{
  "pointId": "shared.school_family_coordination",
  "packKind": "dismissal_1m",
  "lockedTheme": "home_safety",
  "audienceMode": "<student_oral | parent_group>",
  "triggerCondition": {
    "requiredWhen": ["home_school_coordination_missing", "home_school_reminder_missing", "explicit_required_point"],
    "notDefaultRequired": true
  },
  "allowedPointIds": [
    "shared.school_family_coordination",
    "<selected home_safety point ids>"
  ],
  "allowedActionDomains": ["shared", "home_safety"],
  "audienceScopedExpressionContract": {},
  "templateBodyAdmission": {
    "allowed": true,
    "requiresThisContract": true
  },
  "repairAdmission": {
    "allowed": true,
    "requiresThisContract": true
  },
  "failurePolicy": {
    "withUsableDraft": "restricted_partial_repair",
    "withoutUsableDraft": "theme_scoped_shared_repair_contract_missing"
  }
}
```

### `student_oral` 最小合同

`student_oral` 下必须提供：

- `speakerContext`：老师放学前当面对学生口头提醒。
- `audienceTarget`：学生为主，家庭承接只能作为轻承接，不得变成家长群任务。
- `expressionPurpose`：让学生把居家安全边界带回家继续保持。
- `homeSafetyBinding`：必须绑定当前 home_safety 动作点，例如高处、危险物品、陌生人敲门、电器使用中的已选点。
- `sentenceBudget`：最多 1 个短承接句。
- `forbiddenAudienceShift`：不得出现面向家长发布任务单的口吻。
- `allowedPointIds`：必须包含 `shared.school_family_coordination` 与当前选中的 home_safety 点。
- `allowedActionDomains`：只能是 `shared` 与 `home_safety`。

### `parent_group` 最小合同

`parent_group` 下必须提供：

- `speakerContext`：班主任发给家长群的短提醒。
- `audienceTarget`：家长为主。
- `expressionPurpose`：请家庭在回家后继续提醒与查看居家安全边界。
- `homeSafetyBinding`：必须绑定当前 home_safety 动作点，不得泛化成“注意安全”。
- `sentenceBudget`：1 个承接句或短段，不允许扩成完整家长任务清单。
- `forbiddenThemeExpansion`：不得补交通、校门口、接送、路口动作。
- `allowedPointIds`：必须包含 `shared.school_family_coordination` 与当前选中的 home_safety 点。
- `allowedActionDomains`：只能是 `shared` 与 `home_safety`。

## 3.2 `shared.holiday_pre_leave_education`

### 裁决

在 `dismissal_1m + home_safety` 下，它不是默认缺口。

只有当假前时间信号成立时，它才需要 Pack 编译主题化 repair 合同；无假前时间信号时，它应被视为 `not_applicable`，不得进入 `allowedPointIds`，不得进入必补点，也不得进入 repair。

具体分层：

| 合同层 | 当前判断 | 裁决 |
| --- | --- | --- |
| `themeScopedSharedRepairContracts` | 只有假前信号成立时才需要存在 | 条件性必需 |
| `audience scoped expression contract` | 假前信号成立后必须区分 `student_oral / parent_group` | 条件性必需 |
| `allowedPointIds / allowedActionDomains` | 无假前信号时不得包含该点；有假前信号时必须显式包含该 shared 点与 home_safety 域 | 条件性准入 |

### 最小合同字段

假前信号成立时，`shared.holiday_pre_leave_education` 至少应编译为：

```json
{
  "pointId": "shared.holiday_pre_leave_education",
  "packKind": "dismissal_1m",
  "lockedTheme": "home_safety",
  "audienceMode": "<student_oral | parent_group>",
  "triggerCondition": {
    "requiresHolidayPreLeaveSignal": true,
    "source": "dateRole | currentTimeTag | verified frontend time context"
  },
  "allowedPointIds": [
    "shared.holiday_pre_leave_education",
    "<selected home_safety point ids>"
  ],
  "allowedActionDomains": ["shared", "home_safety"],
  "audienceScopedExpressionContract": {},
  "templateBodyAdmission": {
    "allowed": true,
    "requiresHolidayPreLeaveSignal": true
  },
  "repairAdmission": {
    "allowed": true,
    "requiresHolidayPreLeaveSignal": true
  },
  "failurePolicy": {
    "withUsableDraft": "restricted_partial_repair",
    "withoutUsableDraft": "theme_scoped_shared_repair_contract_missing"
  }
}
```

### `student_oral` 最小合同

假前信号成立时，`student_oral` 下必须提供：

- `speakerContext`：老师在放学前、假前节点对学生做口头提醒。
- `audienceTarget`：学生为主。
- `expressionPurpose`：把假前提醒压到当前 home_safety 边界，不扩成多主题假期安全。
- `homeSafetyBinding`：必须绑定当前 home_safety 动作点。
- `sentenceBudget`：最多 1 个短承接句。
- `forbiddenThemeExpansion`：不得补交通、出游、防溺水、天气、综合假期安全骨架，除非这些是当前 lockedTheme。
- `allowedPointIds`：必须包含该 shared 点与当前选中的 home_safety 点。
- `allowedActionDomains`：只能是 `shared` 与 `home_safety`。

### `parent_group` 最小合同

假前信号成立时，`parent_group` 下必须提供：

- `speakerContext`：班主任在假前节点发给家长群。
- `audienceTarget`：家长为主。
- `expressionPurpose`：请家庭在假前和回家后继续承接当前 home_safety 边界。
- `homeSafetyBinding`：必须绑定当前 home_safety 动作点。
- `sentenceBudget`：1 个承接句或短段。
- `forbiddenThemeExpansion`：不得把 home_safety 扩成综合假前安全清单。
- `allowedPointIds`：必须包含该 shared 点与当前选中的 home_safety 点。
- `allowedActionDomains`：只能是 `shared` 与 `home_safety`。

## 4. 三层缺口关系裁决

用户问题中的三层关系固定如下：

| 层 | 对 `shared.school_family_coordination` | 对 `shared.holiday_pre_leave_education` |
| --- | --- | --- |
| `themeScopedSharedRepairContracts` | 主缺口。必须补完整合同对象。 | 条件性缺口；只有假前信号成立才需要。 |
| `audience scoped expression contract` | 主缺口中的核心薄弱层。必须区分 `student_oral / parent_group`。 | 条件性核心薄弱层；假前信号成立后必须区分受众。 |
| `allowedPointIds / allowedActionDomains` | 必要准入层。必须包含 shared 点与 home_safety 域，但它不是表达合同。 | 条件性准入层。无假前信号时不得包含；有信号时必须包含。 |

最终裁决：

- `shared.school_family_coordination`：缺的是 `themeScopedSharedRepairContracts` 完整合同，其中必须补 `audience scoped expression contract`；`allowedPointIds / allowedActionDomains` 是必要准入字段。
- `shared.holiday_pre_leave_education`：先看假前时间信号。无信号时不是缺口，是不适用；有信号时缺的是与 `school_family_coordination` 同级的主题化、受众化 shared repair 合同。

## 5. 材料不足时的失败策略

### 5.1 有可用首稿

如果首稿可用，但所需 shared 合同缺失或不完整：

- 返回 `restricted_partial_repair`
- 保留首稿
- 明确 failure class：`theme_scoped_shared_repair_contract_missing`
- 记录缺失点：
  - `shared.school_family_coordination`
  - 或 `shared.holiday_pre_leave_education`
- 不进入模型自由修补
- 不使用 generic shared 句

### 5.2 无可用首稿

如果首稿不可用，且 shared 点是当前 Pack 明确要求的必补点，但合同缺失：

- 显式失败
- failure class：`theme_scoped_shared_repair_contract_missing`
- 不生成假完整稿

### 5.3 假前信号不成立

如果 `shared.holiday_pre_leave_education` 没有假前时间信号：

- 不进入必补点
- 不进入 `allowedPointIds`
- 不进入 repair
- 不算合同缺失
- 如果因上游残留被请求，应按 `not_applicable_shared_point` 暴露诊断；首稿可用时可受限返回

## 6. 给实施方的最小建议

只改 Pack 层，不改 TR：

1. `packs/school-safety/request-compiler.js`
   - 将 `themeScopedSharedRepairContracts` 从字符串型 summary / instruction 升级为结构化合同。
   - 为 `home_safety + shared.school_family_coordination` 补 `student_oral / parent_group` 两套受众表达合同。
   - 为 `home_safety + shared.holiday_pre_leave_education` 增加假前时间信号准入后的两套受众表达合同。

2. `packs/school-safety/runtime/template-provider.js`
   - 只读取结构化 shared 合同。
   - 不读取 generic shared 词表作为正文 fallback。

3. `packs/school-safety/profiles/school-safety-pack-profile-v1.json`
   - 原始 shared 词表只作为离线资产或候选表达来源。
   - 不得作为运行期自动 fallback。

先不要动：

- `modules/tr`
- 黑名单
- 模型槽
- repair 预算阈值
- 文案表面替换

## 7. 通过标准

- `dismissal_1m + home_safety + shared.school_family_coordination` 有完整主题化、受众化 shared repair 合同。
- `student_oral` 不被修成家长群任务。
- `parent_group` 不被修成学生口头稿。
- `shared.holiday_pre_leave_education` 无假前信号时不可达。
- shared 点材料不足时，有首稿走 `restricted_partial_repair`，无首稿显式失败。
- TR 不需要猜 shared 句，也不需要恢复默认骨架。
