# Tracewatch 真实链路专项复验：节点卡主路径稳定性与 weekly/holiday 实际生成方向

## 复验方式

- 入口：正式服务 `api/server.js`
- 正式接口：`POST /api/v0/recommend-and-prepare` + `POST /api/v0/run-main-chain`
- 执行方式：真实 HTTP 请求；未导入内部模块重拼链路；未新增验证脚本
- 原始证据目录：`/Users/rick/.codex/worktrees/tad-os-runtime/test-results/tracewatch-special-runtime-audit`
- 汇总 JSON：`/Users/rick/.codex/worktrees/tad-os-runtime/test-results/tracewatch-special-runtime-audit/tracewatch-special-runtime-audit.json`

## 总览结论

### 1. dismissal_1m

结论：`dismissal_1m` 在真实入口下已经稳定走新主路径，不再依赖 TR 现场 legacy business hints 维持首稿、checker、repair。

证据：
- `nodeCardLoadSummary.profileMode = node_card_primary`
- `firstDraftCardStatus = ready`
- `draftCheckCardStatus = ready`
- `repairCardStatus = ready`
- `finisherCardStatus = ready`
- `firstDraftCardUsed = true`
- `draftCheckCardPresent = true`
- `repairCardPresent = true`
- `compiledNodeExecutionProfileBundlePresent = true`
- `legacyPackKindBusinessHintsUsed = false`
- `legacyPackKindRepairPolicyUsed = false`

但这不等于文本已经完全干净。真实文本里仍能看到：
- `接送点`
- `也请家长们配合`
- `也希望家长们能配合`

这些痕迹仍会出现在学生向文本里，说明当前问题更像是 pack 编译内容、主题动作点或后链修补残留，而不是 TR 主链继续靠 legacy business prompt 撑着。

### 2. weekly_5m / holiday_30m

结论：`weekly_5m` 和 `holiday_30m` 当前仍然实际运行在 `legacy_compatibility` 模式。

关键证据：
- `nodeCardLoadSummary.profileMode = legacy_compatibility`
- `firstDraftCardStatus = unsupported_pack_kind`
- `draftCheckCardStatus = unsupported_pack_kind`
- `repairCardStatus = unsupported_pack_kind`
- `finisherCardStatus = unsupported_pack_kind`
- `legacyPackKindBusinessHintsUsed = true`
- `legacyPackKindRepairPolicyUsed = true`

需要特别说明：
- `firstDraftCardUsed = true` 这个字段单独看会误导。
- 在 `weekly_5m / holiday_30m` 里，它和 `unsupported_pack_kind` 同时出现。
- 所以对这两类 pack，真正有解释力的是：`profileMode + cardStatus + legacy*Used`，不能只看 `firstDraftCardUsed`。

### 3. 实际生成方向

结论：
- `dismissal_1m` 的文本方向总体已经更接近节点卡主路径驱动。
- `weekly_5m / holiday_30m` 的文本方向仍明显受 legacy compatibility 影响。

拆开看：
- `weekly_5m`：legacy 更明显影响主题展开与 repair 方向。
- `holiday_30m`：legacy 更明显影响结构方向，同时对部分主题也有明显干扰。

## 样本表

| 样本 | packKind | theme | 动态事实命中 | factAdmissionSnapshotPresent | 节点卡模式 | first/draftCheck/repair 卡状态 | legacyBusiness | legacyTheme | legacyRepairPolicy | 最终结果 | 生成方向判断 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | dismissal_1m | traffic_safety | `weather_now=pending_review/weather_fact_missing` | `null` | `node_card_primary` | `ready/ready/ready` | `false` | `false` | `false` | `暂不可交付` | 新主路径；但学生向仍混入家长协同句 |
| A2 | dismissal_1m | traffic_safety | 未命中动态天气 | `null` | `node_card_primary` | `ready/ready/ready` | `false` | `false` | `false` | `暂不可交付` | 新主路径；文本仍有“接送点/平安回家”学校业务残影 |
| A3 | dismissal_1m | food_safety | `weather_now=pending_review/weather_fact_missing` | `null` | `node_card_primary` | `ready/ready/ready` | `false` | `false` | `false` | `暂不可交付` | 新主路径；repair 后空稿，非 legacy 主导 |
| A4 | dismissal_1m | traffic_safety | 未命中动态天气 | `null` | `node_card_primary` | `ready/ready/ready` | `false` | `false` | `false` | `暂不可交付` | 新主路径；低年段文本仍夹带家长接送句 |
| A5 | dismissal_1m | traffic_safety | 未命中动态天气 | `null` | `node_card_primary` | `ready/ready/ready` | `false` | `false` | `false` | `受控交付` | 新主路径；初中样本能成稿，但成熟度仍一般 |
| B1 | weekly_5m | home_safety | 未命中动态天气 | `null` | `legacy_compatibility` | `unsupported/unsupported/unsupported` | `true` | `true` | `true` | `暂不可交付` | 明显受 legacy 主题方向影响；生成成了泛化家庭安全通知 |
| B2 | weekly_5m | fire_emergency_safety | 未命中动态天气 | `null` | `legacy_compatibility` | `unsupported/unsupported/unsupported` | `true` | `true` | `true` | `暂不可交付` | 明显受 legacy 主题展开影响；周末/下周口吻很强 |
| B3 | weekly_5m | holiday_travel_safety | 未命中动态天气 | `null` | `legacy_compatibility` | `unsupported/unsupported/unsupported` | `true` | `false` | `true` | `暂不可交付` | 明显受 legacy 兼容运行影响；主题展开跑向“放假+家长提醒” |
| C1 | holiday_30m | holiday_travel_safety | 未命中动态天气 | `null` | `legacy_compatibility` | `unsupported/unsupported/unsupported` | `true` | `true` | `true` | `暂不可交付` | 结构与主题都受 legacy 影响；直接漂成交通安全短讲稿 |
| C2 | holiday_30m | extreme_weather_general_safety | 未命中动态天气 | `null` | `legacy_compatibility` | `unsupported/unsupported/unsupported` | `true` | `false` | `true` | `暂不可交付` | 明显受 legacy 结构方向影响；生成成“老师讲义式”长文 |
| C3 | holiday_30m | food_safety | 未命中动态天气 | `null` | `legacy_compatibility` | `unsupported/unsupported/unsupported` | `true` | `false` | `true` | `暂不可交付` | 运行极不稳定；首稿直接空掉 |

## dismissal_1m：真实主路径判断

### 链路判断

这组样本在真实入口下已经满足：
- PMA 前置判断存在
- Pack 编译存在
- 节点卡已加载且状态为 `ready`
- TR 按节点卡运行 first draft / draft check / repair
- legacy business hints 与 legacy repair policy 都没有介入

所以从真实链路角度看，`dismissal_1m` 已经基本脱离旧主链。

### 实际文本方向

#### A2 / 小学低段交通
文本：
- `放学前老师要提醒大家注意交通安全`
- `到了接送点按约定路线走`
- `大家一定要注意安全，平安回家`

判断：
- 是节点卡驱动的短提醒体，不再是 weekly/holiday 那种 legacy 通知结构。
- 但仍保留了明显 School 业务场景痕迹，例如 `接送点`、`平安回家`。
- 这类痕迹更像 pack 侧编译内容或业务动作点残留，不像 TR 现场补进的 legacy hints，因为 `legacyPackKindBusinessHintsUsed=false`。

#### A5 / 初中交通
文本：
- 仍保持 1 分钟短提醒结构
- 仍是学生向开场
- 没有切回 weekly/holiday 的讲义式大段结构

判断：
- 新主路径稳定。
- 但学段表达还不够成熟，初中样本仍偏低幼、偏统一模板。

### dismissal_1m 风险判断

可接受兼容：
- 节点卡主路径已经真实生效。
- checker 与 repair 也跟着节点卡范围走。

必须进入下一轮迁移的问题：
- 学生向文本仍夹带 `家长们配合`、`接送点` 这类业务痕迹。
- food_safety 样本出现 repair 后空稿。
- 雨天请求没有在正式入口命中真实动态天气，A1/A3 只能算“雨天请求”，不能算“真实雨天事实入链”。

## weekly_5m：legacy 影响拆解

### 结构方向

当前影响：中等。
- 并未像 holiday 那样强制拉成标准长文结构。
- 但仍出现“本周学习 + 周末提醒 + 家长协同”的周度旧组织方式。

### 主题方向

当前影响：强。
- `B1 home_safety` 被拉成泛化家庭安全通知，缺少主题动作边界。
- `B2 fire_emergency_safety` 被拉成“这周重点讲消防 + 周末继续注意 + 下周继续强调”的旧周度模板。
- `B3 holiday_travel_safety` 明显漂向“马上放假 + 家长提醒孩子”的旧业务表达。

### repair 方向

当前影响：强。
- `legacyPackKindRepairPolicyUsed=true`
- repair 没有把文本拉回节点卡约束，而是维持原有兼容文本。
- final issue 持续停留在 `missing_required_point`、`immutable_segment_changed`、`home_school_coordination_missing / fire_followup_missing`。

### finisher 方向

当前影响：弱到中等。
- 这轮没有看到 `legacyFinisherHintsUsed=true`。
- 但 final 文本整体没有真正改善，说明 finisher 虽未显式加 legacy hints，也没有把兼容路径文本修回稳定交付。

## holiday_30m：legacy 影响拆解

### 结构方向

当前影响：很强。
- `legacyStructureHintsUsed=true`
- `holiday_30m` 三个样本都带明显讲义式、专题课式、长文模板式结构。
- `C2 extreme_weather_general_safety` 最典型：标题 + 总论 + 分段讲解 + 提问结尾，完全是旧结构风格。

### 主题方向

当前影响：中到强。
- `C1 holiday_travel_safety` 直接漂成 `Traffic Safety`，主题被压缩到交通安全子集。
- `C3 food_safety` 直接空稿，说明当前 theme 驱动和结构驱动并不稳定。
- `C2` 虽然主题仍围绕极端天气，但展开方式更像旧讲稿，而不是新的编译主线。

### repair 方向

当前影响：强。
- `legacyPackKindRepairPolicyUsed=true`
- `C1/C2/C3` repair 没能把结构和主题拉回稳定交付。
- holiday 类的 final issue 一致指向：
  - `missing_required_point`
  - `fact_drift`
  - `immutable_segment_changed`
  - `pack_structure_missing`

### finisher 方向

当前影响：弱到中等。
- 显式 `legacyFinisherHintsUsed` 没有亮起。
- 但 final 没能收住，说明问题主因仍在 legacy business / structure / repair 兼容层，而不是 finisher 单独带偏。

## 重点回答

### 1. dismissal_1m 是否真的脱离旧主链

结论：从真实入口执行结果看，**基本是**。

理由：
- 节点卡状态是 `ready`
- `profileMode=node_card_primary`
- `legacyPackKindBusinessHintsUsed=false`
- `legacyPackKindRepairPolicyUsed=false`
- 文本没有回到 weekly/holiday 那种 legacy 讲义结构

保留意见：
- 文本里仍有 School 业务痕迹，例如 `接送点`、`家长们配合`
- 这些问题需要继续查 pack 编译内容、受众约束和后链修补，不宜再简单归因给 TR legacy business hints

### 2. weekly_5m / holiday_30m 的 legacy 到底影响了什么

结论：
- `weekly_5m`：主要影响 **主题展开** 和 **repair 方向**
- `holiday_30m`：主要影响 **结构方向**，并对部分主题造成明显偏移，同时 repair 也仍停在兼容逻辑里

更具体地说：
- `weekly_5m`
  - 结构：中等影响
  - 主题：强影响
  - repair：强影响
  - finisher：次要影响
- `holiday_30m`
  - 结构：强影响
  - 主题：中到强影响
  - repair：强影响
  - finisher：次要影响

## 风险判断

### 兼容可接受
- `dismissal_1m` 真实运行已切到节点卡主路径。
- `weekly_5m / holiday_30m` 继续以 `legacy_compatibility` 运行，至少链路没有断。

### 必须进入下一轮迁移的问题
- `weekly_5m` 的主题展开仍明显被 legacy 提示主导。
- `holiday_30m` 的结构生成仍明显被 legacy 结构提示主导。
- `holiday_30m` 的稳定性最差，已经出现标题漂移、主题漂移和空稿。
- 不能再只说“还在兼容”，必须按：结构 / 主题 / repair 三层分拆迁移。

## 最终判断

- `dismissal_1m`：真实链路已经基本脱离旧主链，但文本内容层还存在业务痕迹和受众污染残留。
- `weekly_5m`：当前仍主要依赖 legacy compatibility，重点问题在主题展开与 repair。
- `holiday_30m`：当前仍主要依赖 legacy compatibility，重点问题在结构方向，同时 repair 也没有脱离旧兼容策略。
