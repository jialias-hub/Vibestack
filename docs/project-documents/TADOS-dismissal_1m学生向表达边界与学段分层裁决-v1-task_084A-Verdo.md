# TADOS-dismissal_1m学生向表达边界与学段分层裁决 v1

- 任务编号：`task_084A`
- 角色：`Verdo`
- 时间：`2026-04-25`
- 任务线：School API 交付保障线
- 任务性质：业务 / 合同裁决
- 是否直接改代码：否
- 是否允许把 School 话术写进主链：否

## A. 前因后果

## 1. 为什么现在必须先裁决，而不是让开发自行理解

当前 `dismissal_1m` 真实入口已经基本走上新主路径，但真实文本又稳定暴露出 4 类问题：

1. `student_oral` 混入家长责任
   - 例如真实样本和历史链路里反复出现：
     - “也请家长们配合”
     - “回家后也请家长多监督”
     - “家长按约定地点接送”
     - “按约定地点等候”被写成家长执行位
2. 动作点串列感过重
   - 文本更像规则压缩句或动作点堆叠，不像老师当场提醒
3. 学段差异不够清楚
   - `primary_low` 与 `junior_high` 的句长、口气、解释深度边界还没有真正拉开
4. `food_safety` 存在 repair / final 空稿风险
   - 这不是“文案写得好不好”的问题，而是 repair 边界和空稿保护没有被正式编译成合同

这里最重要的一点是：

> 这些边界不能交给 Ampere 自己判断。Ampere 是开发实现，不是业务裁决。如果直接让他“优化低段 / 初中表达”，结果一定会滑向主观实现，后续还会继续乱。

所以这轮必须先把：

- 什么是学生向边界
- 什么是小学低段边界
- 什么是初中边界
- 什么叫动作点串列感过重
- 什么情况下 repair 禁止清空整稿

全部转成结构化合同。

## 2. 这轮已经确认的真实证据

### 2.1 学生向混家长责任已是真实问题

现有链路里已经有明确证据：

- `modules/tr/draft-checker.js` 已有 `studentOralImplicitParentFacingDetected`
- `modules/tr/orchestrator.js` 仍残留：
  - “回家后也请家长再提醒一次……”
- `test-results/task-049-static-unreachability-rerun-real-validation.md` 中的 `T49_HOME_STUDENT`、`T49_FOOD_STUDENT`
  - 首稿仍出现：
    - “先找家长”
    - “回家后也请家里继续提醒”
- `docs/project-documents/TADOS-SchoolAPI交付保障真实复验-v1-task_053-Tracewatch.md` 中的 `S53_A / S53_B / S53_F`
  - 仍出现：
    - “让家里继续提醒交通安全边界”
    - “回家后也请家里继续提醒”

这说明：

> `student_oral` 的受众边界还没有被正式编译成 Pack 合同，当前更多还是靠后置检查和临时兜底。

### 2.2 动作点串列感过重已是真实问题

当前 `draft-checker` 已经有：

- `mechanicalCanonicalCopyDetected`
- `ruleCompressionSentenceDetected`
- `stiffChecklistToneDetected`
- `sceneSpeechAbsentDetected`

而 `task_053` 的 `S53_A / S53_B / S53_F` 也都出现：

- `mechanicalCanonicalCopyDetected`
- `duplicatedActionSemanticsDetected`
- `opening_missing`
- `safety_closure_missing`

这说明：

> 现在的问题不是“模型偶尔写得不自然”，而是 `dismissal_1m + student_oral` 缺少一份正式的“场景化融合表达合同”，导致动作点容易直接以规则短句堆出来。

### 2.3 学段差异未被真正拉开

当前 `packs/school-safety/request-compiler.js` 已经有 `gradeOralStylePlan`，但仍存在两个问题：

1. 它是通用学段计划，不是 `dismissal_1m + student_oral` 的窄合同
2. 目前还没把“小学低段”和“初中”的差异编译到可直接路由 repair 的粒度

所以这轮不是推翻 `task_066 / task_067 / task_068 / task_069`，而是：

> 在它们的基础上，给 `dismissal_1m + student_oral` 再下一个更窄、更能直接接实现的合同。

### 2.4 空稿保护必须独立裁死

`task_053` 的 `S53_D` 已经出现：

- `holiday_30m + food_safety`
- `first draft` 非空
- `repair = <空>`
- `final = <空>`

虽然这轮范围不覆盖 `holiday_30m`，但这已经充分说明：

> “repair/final 可以把首稿清成空稿” 这件事本身就是系统边界问题，必须在 `dismissal_1m + food_safety` 上提前裁死，不能等开发自己猜。

## 3. 四问先答

### 3.1 这是什么问题

这是 **Pack 内容合同问题 + TR 通用执行边界问题**，不是单句文案润色问题。

### 3.2 属于哪一层

- `Pack`：学生向边界、学段分层、动作融合、空稿保护合同
- `TR`：只执行通用 issue 检查、通用 repair 路由、通用空稿保护

### 3.3 是否违反 pack-neutral

如果这些规则继续被写进 `modules/tr/*` 的 School 样句、主题句或替换句里，就违反。  
如果这些边界作为 **Pack 编译合同** 提供，再由 `TR` 通用消费，则不违反。

### 3.4 是否能防止以后复现

能。因为这轮裁的是：

- 受众泄漏
- 学段差异
- 动作串列感
- 空稿保护

这些都不是 `food_safety` 单点问题，而是所有 `dismissal_1m + student_oral` 主题都会遇到的共性治理点。

## 4. 本轮范围

只覆盖：

- `packKind = dismissal_1m`
- `audienceMode = student_oral`
- 重点主题：
  - `traffic_safety`
  - `food_safety`

本轮不覆盖：

- `weekly_5m`
- `holiday_30m`
- `parent_group`
- 其他 Pack
- School rule 全量细化

---

## B. 正式裁决

## 5. 一句总裁决

> `dismissal_1m + student_oral` 必须由 Pack 编译出一份窄化的“学生向表达边界合同”，同时固定受众边界、学段边界、动作融合边界和空稿保护边界；`TR` 只负责消费这些结构字段做通用检查和通用 repair 路由，不得自行发明 School 话术或替换句。

## 6. 正式对象：`dismissalStudentOralExpressionBoundaryContract`

是什么：

- 专门服务 `dismissal_1m + student_oral` 的表达边界合同

不是什么：

- 推荐句库
- 样句黑名单库
- 文案模板库

谁负责产生：

- `packs/school-safety/request-compiler.js`

谁负责消费：

- `compiledGenerationTaskPlan`
- `compiledNodeExecutionProfileBundle`
- `firstDraftCard`
- `repairCard`
- `draft-checker`
- `repair-instruction-builder`

谁不能写：

- `modules/tr/*` 不能自行硬编码 School 业务句
- 模型不能自己推断缺失的学段或受众边界

建议结构：

```json
{
  "schemaVersion": "school_safety_dismissal_student_oral_expression_boundary_contract_v1",
  "packKind": "dismissal_1m",
  "audienceMode": "student_oral",
  "themeScope": ["traffic_safety", "food_safety"],
  "studentAudienceBoundaryContract": {},
  "gradeBoundaryProfiles": {},
  "actionFusionStyleContract": {},
  "emptyOutputProtectionPolicy": {},
  "issueRouteMatrix": {},
  "source": {}
}
```

## 7. 学生向受众边界正式裁决

### 7.1 对象：`studentAudienceBoundaryContract`

建议结构：

```json
{
  "schemaVersion": "school_safety_student_audience_boundary_contract_v1",
  "audienceMode": "student_oral",
  "forbiddenParentRoleExpressions": [],
  "forbiddenResponsibilityTransfers": [],
  "upstreamConstraintOnlySignals": [],
  "studentTransformableSignals": [],
  "audienceLeakIssueType": "studentOralImplicitParentFacingDetected",
  "audienceLeakSeverity": "P1",
  "audienceLeakEscalation": {},
  "repairRouteWhenAudienceLeak": {}
}
```

### 7.2 `forbiddenParentRoleExpressions`

这类表达在 `student_oral` 正文中禁止直接进入：

```json
[
  {
    "category": "direct_parent_address",
    "markersAny": ["各位家长", "家长们", "请家长"],
    "issueType": "studentOralImplicitParentFacingDetected"
  },
  {
    "category": "parent_execution_request",
    "markersAny": ["家长接送", "家长看护", "家长配合", "家长监督", "家长陪同"],
    "issueType": "studentOralImplicitParentFacingDetected"
  },
  {
    "category": "family_followup_transfer",
    "markersAny": ["回家后也请家长", "让家里继续提醒", "也请家长们配合", "请家里继续监督"],
    "issueType": "studentOralImplicitParentFacingDetected"
  }
]
```

正式口径：

- 这类词组不是“建议少用”，而是 **`student_oral` 正文禁止直接出现**
- 只要显式把执行主体换成家长 / 家庭，就视为受众泄漏

### 7.3 `forbiddenResponsibilityTransfers`

以下责任转移在 `student_oral` 下必须禁止：

```json
[
  {
    "transferType": "parent_monitoring_assignment",
    "summary": "把学生当前立即动作改写成家长监督动作"
  },
  {
    "transferType": "pickup_guardianship_assignment",
    "summary": "把放学即时边界改写成家长接送或家长等候执行位"
  },
  {
    "transferType": "family_supervision_assignment",
    "summary": "把食品/交通提醒改写成回家后由家里负责继续落实"
  },
  {
    "transferType": "school_family_coordination_main_body_injection",
    "summary": "把家校协同承接写成学生向正文主表达"
  }
]
```

正式口径：

- `接送 / 看护 / 监督 / 配合` 这类内容可以作为 **上游编译约束** 存在
- 但不能直接进入 `student_oral` 的主表达正文

### 7.4 `upstreamConstraintOnlySignals`

这些信号可以存在于编译层，但只能作为上游约束，不得直接落到学生向正文：

```json
[
  "parent_pickup_execution",
  "parent_supervision_followup",
  "family_monitoring_extension",
  "school_family_coordination_parent_side",
  "guardian_watch_requirement"
]
```

### 7.5 `studentTransformableSignals`

下列信号允许保留，但必须转成**学生自己当下可执行**的表达，而不是家长执行表达：

```json
[
  {
    "sourceSignal": "pickup_order_boundary",
    "allowedStudentForm": "student_self_waiting_boundary",
    "forbidParentActor": true
  },
  {
    "sourceSignal": "route_following_boundary",
    "allowedStudentForm": "student_self_route_order",
    "forbidParentActor": true
  }
]
```

正式口径：

- `按约定地点等候` 只有在 **学生自己按约定地点等候、不乱跑** 的情况下允许
- 一旦语义主体滑成“家长按约定地点接送 / 等候 / 安排”，就属于 `audience_leak`

### 7.6 `audienceLeakEscalation`

建议结构：

```json
{
  "baseIssueType": "studentOralImplicitParentFacingDetected",
  "baseSeverity": "P1",
  "escalateToIssueType": "teacherSpeechProfessionalBoundaryBreach",
  "escalationConditions": [
    "opening_sentence_parent_facing",
    "closing_sentence_parent_facing",
    "two_or_more_parent_role_categories_hit",
    "whole_paragraph_responsibility_transfer"
  ]
}
```

正式口径：

- 局部一句 parent-facing：记 `studentOralImplicitParentFacingDetected`
- 开头 / 结尾显式 parent-facing，或整段把责任主体转给家长：升级为 `teacherSpeechProfessionalBoundaryBreach`

### 7.7 `repairRouteWhenAudienceLeak`

建议结构：

```json
{
  "local_phrase_only": {
    "recommendedRoute": "light_repair",
    "heavyRepairAllowed": false
  },
  "whole_paragraph_or_opening_closing_breach": {
    "recommendedRoute": "restricted_partial_repair",
    "heavyRepairAllowed": false
  }
}
```

正式口径：

- `student_oral` 的 audience leak 不是内容缺口，不允许走 `heavy_repair`
- 局部 phrase 级越界可 `light_repair`
- 一旦整段角色滑移，优先 `restricted_partial_repair`

## 8. 小学低段 vs 初中表达边界正式裁决

### 8.1 对象：`gradeBoundaryProfiles`

建议结构：

```json
{
  "primary_low": {},
  "junior_high": {}
}
```

### 8.2 `primary_low`

建议合同：

```json
{
  "gradeBand": "primary_low",
  "allowedSentenceLengthRange": [10, 20],
  "actionGranularity": "single_concrete_action_or_action_plus_light_reason",
  "riskExplanationDepth": "minimal_visible_consequence",
  "allowedOralNaturalness": "warm_gentle_restrained",
  "allowedWarmthLevel": "warm_gentle",
  "forbiddenToneDevices": [
    "coaxing_teacher_tone",
    "cute_trailing_particle_overuse",
    "notice_tone",
    "chanting_rhyme"
  ],
  "forbiddenCasualizers": [
    "sentence_final_particle_chain",
    "soft_coaxing_suffix",
    "over_cute_reduplication",
    "baby_talk_reference"
  ],
  "gradeInappropriateExpressionCategories": [
    "institutional_notice_tone",
    "abstract_rule_terms",
    "adult_responsibility_transfer",
    "too_many_multi_step_reasons"
  ]
}
```

正式口径：

- `primary_low` 要求：
  - 短句优先
  - 1 句承载 1 个动作，最多 1 个动作 + 1 个轻理由
  - 风险解释只到“孩子眼前能看见、能立刻理解”的深度
- `primary_low` 不允许：
  - 幼态卖萌
  - 哄劝拖尾
  - 通知腔
  - 长因果链

### 8.3 `junior_high`

建议合同：

```json
{
  "gradeBand": "junior_high",
  "allowedSentenceLengthRange": [14, 28],
  "actionGranularity": "concrete_action_plus_boundary_reason_or_self_check",
  "riskExplanationDepth": "brief_boundary_reason_and_self_judgment",
  "allowedOralNaturalness": "restrained_respectful",
  "allowedWarmthLevel": "restrained_professional",
  "forbiddenToneDevices": [
    "cute_trailing_particle",
    "childish_catchphrase",
    "coaxing_teacher_tone",
    "chanting_rhyme"
  ],
  "forbiddenCasualizers": [
    "sentence_final_particle_any",
    "baby_talk_reference",
    "soft_coaxing_marker",
    "over_childish_softener"
  ],
  "gradeInappropriateExpressionCategories": [
    "too_childish_oralization",
    "over_warm_low_primary_tone",
    "over_explained_to_child",
    "cute_memory_phrase"
  ]
}
```

正式口径：

- `junior_high` 可以：
  - 比小学低段多一层边界理由
  - 允许简短的自我判断提示
- `junior_high` 不允许：
  - 幼态称呼
  - 哄劝腔
  - 句尾助词制造亲切感
  - 把初中提醒写成低段陪同式口吻

### 8.4 两者差异的正式判定口径

`primary_low` 与 `junior_high` 的差异，不是“哪组词更可爱”，而是：

- 句长上限不同
- 动作粒度不同
- 风险解释深度不同
- 温和度窗口不同
- 禁止装置不同

正式裁决：

> 学段切换必须主要体现在结构边界与表达粒度，不得通过固定话术切换，不得靠“多一点啊呀哦”或“多一点制度词”来伪造学段差异。

## 9. 动作点串列感判定标准

### 9.1 对象：`actionFusionStyleContract`

建议结构：

```json
{
  "schemaVersion": "school_safety_action_fusion_style_contract_v1",
  "actionExpressionMode": "scene_fused_teacher_oral",
  "maxSequentialActionClauses": {
    "primary_low": 2,
    "junior_high": 3
  },
  "maxRepeatedImperativeDensity": {
    "maxImperativeClausesPer100Chars": 4,
    "maxConsecutiveImperativeSentences": 2
  },
  "semanticRepetitionTolerance": {
    "maxRepeatedSemanticFamilies": 1
  },
  "sceneFusionRequirement": {}
}
```

### 9.2 什么叫“场景化融合表达”

建议结构：

```json
{
  "requireCompiledSceneAnchor": true,
  "minimumSceneAnchoredSentences": 1,
  "requireActionToBindCurrentMoment": true,
  "allowActionSequenceWithoutSceneAnchor": false,
  "forbidPureChecklistParagraph": true
}
```

正式定义：

- 至少有 1 句明确绑定当前编译场景
  - 例如放学前、路口、买零食前、吃东西前这类 **当前时刻 / 当前位置 / 当前动作前** 的场景锚点
- 动作点不能只是平铺，必须回到“老师正在提醒眼前这件事”
- 允许多动作，但不允许整段都写成纯命令堆叠

### 9.3 什么叫“动作点机械串列”

满足以下任一条件，即可判为动作点机械串列：

```json
{
  "mechanicalSequenceConditions": [
    "sequential_action_clauses_exceeds_grade_limit",
    "imperative_density_exceeds_limit",
    "semantic_family_repeated_more_than_once",
    "all_or_most_sentences_are_rule_like_without_scene_anchor",
    "canonical_action_phrases_copied_in_cluster"
  ]
}
```

更具体的正式口径：

- 单句连续动作分句数量超过学段上限
- 命令式动作句密度过高
- 同一语义家族重复 2 次以上
- 大多数句子都像“先……再……不要……不要……”
- 多个动作点标准表达直接并排搬运

### 9.4 这类问题属于什么性质

正式裁决：

> 动作点串列感过重属于**风格问题**，不是内容缺失问题；但在 `dismissal_1m + student_oral` 下，它会破坏“老师现场提醒”的交付形态，因此达到阈值后应阻断直接通过。

### 9.5 这类问题进入什么 repair

正式裁决：

- 默认进入：`light_repair`
- 允许进入：`restricted_partial_repair`
- 禁止进入：`heavy_repair`

进一步细分：

| issueType | 严重级别 | 是否阻断直接通过 | 默认路由 | 说明 |
| --- | --- | --- | --- | --- |
| `mechanicalCanonicalCopyDetected` | `P2` | 否 | `light_repair` | 单独出现时是局部表达问题 |
| `ruleCompressionSentenceDetected` | `P1` | 是 | `light_repair` | 说明单句已压成规则句 |
| `stiffChecklistToneDetected` | `P1` | 是 | `light_repair` | 整段更像清单堆叠 |
| `sceneSpeechAbsentDetected` | `P1` | 是 | `light_repair` | 缺少老师当场提醒感 |

升级口径：

- 如果首稿主体可保留，但再修很容易导致整稿失真或空稿，则转 `restricted_partial_repair`
- 这类问题一律禁止 `heavy_repair`

## 10. `dismissal_1m + food_safety` 空稿保护边界

### 10.1 对象：`emptyOutputProtectionPolicy`

建议结构：

```json
{
  "schemaVersion": "school_safety_empty_output_protection_policy_v1",
  "packKind": "dismissal_1m",
  "audienceMode": "student_oral",
  "themeScope": ["food_safety", "traffic_safety"],
  "minimumRetainableBodyThreshold": {},
  "allowPartialRetention": {},
  "forbidFullBlankOnRepair": true,
  "blankOutputEscalationRule": {}
}
```

### 10.2 什么叫“可保留主体”

正式定义：

> 可保留主体，是指首稿正文已经具备当前主题、当前受众、当前位形下的最小可交付性，虽然仍可能有风格问题或局部结构问题，但已经不应被 repair 清成空稿。

建议阈值：

```json
{
  "minimumRetainableBodyThreshold": {
    "minBodyChars": 60,
    "minNonEmptySentences": 2,
    "minActionSemanticHits": 2,
    "requireLockedThemeStillCorrect": true,
    "requireLockedAudienceStillCorrect": true
  }
}
```

正式口径：

- 只要首稿满足以上阈值，就视为“可保留主体”
- 尤其 `food_safety` 这类主题，只要首稿已经写出：
  - 至少 2 个动作语义
  - 当前主题没跑偏
  - 当前受众没跑偏
  - 正文非空

repair 就 **不得** 把它清成空稿

### 10.3 什么情况下允许局部删改

建议结构：

```json
{
  "allowPartialRetention": {
    "enabled": true,
    "allowedOperations": [
      "sentence_level_trim",
      "duplicate_clause_removal",
      "ending_line_rewrite",
      "issue_scoped_phrase_patch"
    ],
    "forbiddenOperations": [
      "full_body_wipe",
      "blank_rewrite_then_regenerate",
      "drop_below_retainable_threshold",
      "delete_all_body_for_style_only_issue"
    ]
  }
}
```

正式口径：

- 允许删：
  - 重复句
  - 过密命令句
  - 轻微 audience leak phrase
  - 过头的尾句
- 不允许删：
  - 整段主体
  - 主题核心动作
  - 一删就跌破可保留阈值的正文

### 10.4 什么情况下禁止整稿清空

正式裁决：

> 只要首稿已达到 `minimumRetainableBodyThreshold`，repair / final 一律禁止输出整稿空白。

这条禁止覆盖：

- provider 返回空
- repair 模型返回空
- repair 解析为空
- finisher 后为空

### 10.5 什么情况下必须输出最小可交付正文，而不是空稿

建议结构：

```json
{
  "blankOutputEscalationRule": {
    "ifRepairResultBlankAndRetainableBody": "reuse_submitted_draft_and_mark_restricted_partial_repair",
    "ifRepairWouldDropBelowRetainableThreshold": "preserve_last_usable_draft",
    "ifNoRetainableBodyExists": "explicit_failure",
    "ifStyleOnlyIssueSet": "never_blank_body"
  }
}
```

正式口径：

- 首稿可保留 + repair 结果空：
  - 输出首稿
  - 标记 `restricted_partial_repair`
- 首稿可保留 + finisher 后空：
  - 回退到最后一个可保留版本
  - 不允许输出空稿
- 首稿本身不达阈值：
  - 才允许 `explicit_failure`

### 10.6 空稿保护的 issue / failure 分类

建议引入两个运行期保护 issue：

| issueType | 严重级别 | 是否阻断 | 默认路由 | heavy_repair |
| --- | --- | --- | --- | --- |
| `repairBlankOutputDetected` | `P0` | 是 | `restricted_partial_repair` | 禁止 |
| `repairWouldDropRetainableBody` | `P0` | 是 | `restricted_partial_repair` | 禁止 |

正式口径：

- 这两个不是主题问题
- 这是 **运行期保护红线**
- 一旦命中，优先保稿，不许清稿

## 11. issue 与 repair 路由总表

### 11.1 正式矩阵

| issueType | 严重级别 | 是否阻断直接通过 | `light_repair` | `restricted_partial_repair` | `heavy_repair` | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| `studentOralImplicitParentFacingDetected` | `P1` | 是 | 允许 | 允许 | 禁止 | 局部家长责任泄漏 |
| `teacherSpeechProfessionalBoundaryBreach` | `P0/P1` | 是 | 仅局部时允许 | 默认允许 | 禁止 | audience leak 或角色边界整段滑移 |
| `ageInappropriateToneDetected` | `P1` | 是 | 允许 | 允许 | 禁止 | 学段不匹配 |
| `gradeOralStyleMismatchDetected` | `P1` | 是 | 允许 | 允许 | 禁止 | 学段风格窗口偏移 |
| `gradeOralProfessionalMismatchDetected` | `P1` | 是 | 允许 | 允许 | 禁止 | 学段风格 + 专业边界共同偏移 |
| `mechanicalCanonicalCopyDetected` | `P2` | 否 | 允许 | 允许 | 禁止 | 局部机械复制 |
| `ruleCompressionSentenceDetected` | `P1` | 是 | 允许 | 允许 | 禁止 | 规则压缩句 |
| `stiffChecklistToneDetected` | `P1` | 是 | 允许 | 允许 | 禁止 | 清单腔过强 |
| `sceneSpeechAbsentDetected` | `P1` | 是 | 允许 | 允许 | 禁止 | 缺少老师当场开口感 |
| `repairBlankOutputDetected` | `P0` | 是 | 否 | 默认允许 | 禁止 | repair 结果空但已有可保留主体 |
| `repairWouldDropRetainableBody` | `P0` | 是 | 否 | 默认允许 | 禁止 | repair 会把正文删到不可交付 |

### 11.2 路由总裁决

正式口径：

1. 本轮四类问题都 **不允许** 进入 `heavy_repair`
2. audience leak、学段错配、动作串列感，默认属于：
   - 阻断直接通过
   - 但优先 `light_repair` 或 `restricted_partial_repair`
3. 一旦出现空稿风险或整段角色滑移：
   - 直接转 `restricted_partial_repair`
   - 保护首稿主体

---

## C. 实现指引

## 12. 给 `request-compiler` 的字段

这轮新增合同应由 `packs/school-safety/request-compiler.js` 编译进入：

### 12.1 放入 `compiledGenerationTaskPlan`

建议新增：

```json
{
  "dismissalStudentOralExpressionBoundaryContract": {
    "studentAudienceBoundaryContract": {},
    "gradeBoundaryProfiles": {},
    "actionFusionStyleContract": {},
    "emptyOutputProtectionPolicy": {},
    "issueRouteMatrix": {}
  }
}
```

建议由 `request-compiler` 负责：

- 基于 `packKind = dismissal_1m`
- 基于 `audienceMode = student_oral`
- 基于 `themeId in [traffic_safety, food_safety]`

生成这份窄合同。

### 12.2 与现有对象的关系

- 不替代：
  - `gradeOralStylePlan`
  - `sceneOpeningPlan`
  - `repairOralPreservationPolicy`
- 而是作为：
  - `dismissal_1m + student_oral` 的窄化补充合同

正式口径：

> `gradeOralStylePlan` 负责通用学段边界；`dismissalStudentOralExpressionBoundaryContract` 负责当前交付线的更窄执行边界。

## 13. 给 `compiledNodeExecutionProfileBundle` 的字段

建议在 `buildCompiledNodeExecutionProfileBundle(...)` 中分别挂到三个 profile。

### 13.1 `firstDraftProfile`

建议新增：

```json
{
  "audienceBoundary": {},
  "gradeSpeechBoundary": {},
  "actionFusionRequirement": {}
}
```

用途：

- 首稿阶段直接看到：
  - 不能写家长责任
  - 当前学段句长和口气边界
  - 动作不能机械串列

### 13.2 `draftCheckProfile`

建议新增：

```json
{
  "issueRouteMatrix": {},
  "audienceBoundary": {},
  "gradeSpeechBoundary": {},
  "actionFusionRequirement": {}
}
```

用途：

- 给 `draft-checker` 一个正式、结构化的 issue 判断来源
- 不需要它再去猜“哪些 parent-facing phrase 算越界”

### 13.3 `repairProfile`

建议新增：

```json
{
  "issueRouteMatrix": {},
  "emptyOutputProtectionPolicy": {},
  "allowedPatchOperations": [],
  "forbiddenPatchOperations": []
}
```

用途：

- 明确哪些 issue 只能 light
- 哪些必须 restricted
- 哪些情况下禁止把正文修成空

## 14. 给 `firstDraftCard` 的字段

建议在 `modules/runtime-node-card-compiler/build-first-draft-card.js` 暴露：

```json
{
  "audienceBoundary": {},
  "gradeSpeechBoundary": {},
  "actionFusionRequirement": {}
}
```

最小接线目标：

- `firstDraftCard.audienceBoundary`
- `firstDraftCard.gradeSpeechBoundary`
- `firstDraftCard.actionFusionRequirement`

这样首稿节点就能直接消费：

- 学生向禁止家长责任
- 当前学段边界
- 场景化融合表达边界

## 15. 给 `repairCard` 的字段

建议在 `modules/runtime-node-card-compiler/build-repair-card.js` 暴露：

```json
{
  "issueRouteMatrix": {},
  "emptyOutputProtectionPolicy": {},
  "retainableBodyThreshold": {},
  "allowedPatchOperations": [],
  "forbiddenPatchOperations": []
}
```

最小接线目标：

- `repairCard.issueRouteMatrix`
- `repairCard.emptyOutputProtectionPolicy`
- `repairCard.retainableBodyThreshold`

正式口径：

> `repairCard` 必须显式知道“什么时候只许保稿，不许清稿”，不能再把这件事留给 runtime 自己猜。

## 16. 给 Ampere 的最小实施顺序

1. 先在 `request-compiler` 编出 `dismissalStudentOralExpressionBoundaryContract`
2. 再把它挂进 `compiledGenerationTaskPlan`
3. 再把其中首稿 / 检查 / repair 需要的子集分别挂到：
   - `compiledNodeExecutionProfileBundle.firstDraftProfile`
   - `compiledNodeExecutionProfileBundle.draftCheckProfile`
   - `compiledNodeExecutionProfileBundle.repairProfile`
4. 最后由：
   - `firstDraftCard`
   - `repairCard`
   - `draft-checker`
   - `repair-instruction-builder`

按合同接线

固定顺序：

> Verdo 出裁决 -> Adrian 转执行单 -> Ampere 按合同实现 -> Tracewatch 按真实入口复验

---

## D. 非目标

## 17. 本轮明确不做什么

- 不输出推荐句库
- 不输出替换句清单
- 不把 School 样句写回 `TR`
- 不要求 Ampere 根据语感自由发挥
- 不把 `weekly_5m / holiday_30m` 混进本轮裁决
- 不扩到 `parent_group`
- 不扩到其他 Pack
- 不做 School 全量规则细化

## 18. 明确禁止

### 18.1 禁止把这轮写成文案优化单

本轮不是：

- “把文案写自然一点”
- “给几句更好听的话”
- “把低段写得更可爱”

本轮是：

- 把边界裁成合同

### 18.2 禁止把 School 句子写回主链

不得：

- 把 School 推荐句塞回 `modules/tr/*`
- 把 School 替换句塞回 `modules/tr/*`
- 把 School 负样句黑名单塞回 `modules/tr/*`

### 18.3 禁止让开发自由补业务判断

Ampere 不能：

- 自己决定哪些家长责任该禁
- 自己决定低段和初中差多少
- 自己决定哪些串列感过重
- 自己决定空稿什么时候能清

这些都必须读本合同。

## 19. 最终裁决

1. `dismissal_1m + student_oral` 必须新增一份正式的 `dismissalStudentOralExpressionBoundaryContract`。
2. 该合同至少要覆盖四部分：
   - `studentAudienceBoundaryContract`
   - `gradeBoundaryProfiles`
   - `actionFusionStyleContract`
   - `emptyOutputProtectionPolicy`
3. `student_oral` 下显式家长责任表达禁止直接进入正文；局部越界可 `light_repair`，整段角色滑移转 `restricted_partial_repair`，一律禁止 `heavy_repair`。
4. `primary_low` 与 `junior_high` 的差异必须主要靠句长、动作粒度、解释深度和禁止装置来实现，不得靠固定话术切换。
5. 动作点串列感过重属于风格问题，但达到阈值后阻断直接通过；默认 `light_repair`，空稿风险高时转 `restricted_partial_repair`，禁止 `heavy_repair`。
6. 只要首稿达到最小可保留阈值，`dismissal_1m + student_oral` 的 repair / final 一律禁止整稿清空；空稿时必须优先保稿并标记 `restricted_partial_repair`。
