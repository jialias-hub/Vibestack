# School Safety v2 Pack

这个目录是 School 业务面向请求期 v2 主链的独立 Pack 入口。

它只面向请求期 v2 主链，不调用上一代请求编译入口。当前实现只做三件事：

- 提供 `selectionIndex`，让 `pma-v2` 可以验证 Pack、场景、受众、传输和交付 profile 的组合。
- 提供 `packResolver`，把已验证 route 解析成 Pack 资产引用。
- 提供 `packCompiler`，把 School Pack 资产编译成 v2 正式运行输入。

## 资产来源

当前编译器直接读取本目录下这些 School Pack 资产：

- `profiles/school-safety-scenario-registry-v1.json`
- `profiles/school-safety-pack-profile-v1.json`
- `profiles/school-safety-dismissal-1m-pack-schema-instance-v1.json`
- `manual-rules/school-safety-1530-core-rule-pack.v2.json`
- `source-materials/1530/extracted/1530-all-theme-grade-action-candidate-pool.v1.json`

这些资产已经跟上一代 School 目录断开，`school-safety-v2` 正式路径不再从旧目录取运行期资产。

编译结果进入运行期时，只表现为通用 v2 合同：

- `generationObligations`
- `validationObligations`
- `packRuntimePolicy`
- `packRuntimePolicyDiagnostics`
- `expressionBoundaryContract`
- `repairRestrictionContract`
- `executionProfile`

## 使用方式

```js
const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest
} = require("./packs/school-safety-v2");

const support = createSchoolSafetyV2RuntimeSupport();
const request = buildSchoolSafetyV2FormalRequest({
  scenarioId: "traffic_safety",
  packKind: "dismissal_1m",
  recipientMode: "student_oral",
  grade: "四年级",
  city: "杭州市",
  district: "余杭区"
});
```

把 `support` 注入 `runtime-v2` 的 API 或调用 `prepareExecutionRequestV2(request, support)` 即可。

如果前端已经能直接给正式学段，也可以继续传 `gradeBand`。如果前端只给自然年级和地区，当前 helper 会整理成：

- `inputRefs.educationStageRef`
- `inputSlots.audienceContext`
- `inputSlots.regionContext`

其中当前正式学段映射为：

- `1-3年级 -> lower_primary`
- `4-6年级 -> upper_primary`
- `7-9年级 -> middle_school`
- `10-12年级 -> high_school`

## 范围

- 运行期不认识 School 主题、学段、提醒结构或时长要求。
- School 业务语义只存在于 Pack 资产与 Pack 编译器里。
- Pack profile 中已有的正式变体点会进入 `requiredCorePoints`，可参与阻断验收。
- DKB C 级候选材料只进入 `candidateCorePoints`，可指导生成，但不会进入 `missing_required_point` 阻断验收。
- DKB 候选材料会标记来源、人工复核状态和 `canAffectPack=false`，不会伪装成无来源强规则。

## 1m 实例骨架

- `profiles/school-safety-dismissal-1m-pack-schema-instance-v1.json` 是 `dismissal_1m` 的实例骨架。
- 它不是运行期主链合同，也不让主链理解 School 业务语义。
- 它只用于把当前 `1m` 交付所需的内容单元、结构规则、校验强弱、修复方式和事实范围收敛到一处。
- 后续调整 `1m` 时，优先先改这份实例骨架，再回写到 prompt、checker 和 repair 具体实现，避免规则继续散落。
