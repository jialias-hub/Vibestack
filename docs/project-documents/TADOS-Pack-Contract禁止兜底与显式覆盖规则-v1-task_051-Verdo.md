# TAD OS Pack Contract 禁止兜底与显式覆盖规则 v1

- 任务编号：`task_051 / Verdo`
- 时间：2026-04-22
- 任务线：平台主线治理 + School API 交付保障
- 问题类型：`Pack Contract` 治理问题
- 层级归属：`Pack / DPF / PMA / TR`
- 本轮性质：正式裁决，不做实现，不改文案

## 1. 为什么做

当前主线已经逐步去掉默认业务骨架，但 Pack 合同层仍缺一个统一制度：

- 新合同如何覆盖旧合同
- 旧合同是否还能被 fallback 命中
- 主链到底能读哪些合同
- 缺合同时到底报什么失败码

如果这层不先说死，后面即使把 `TR` 清干净，系统仍可能通过：

- `legacy contract fallback`
- `default contract fallback`
- `first available contract`
- `default theme / audience / fact / shared repair contract`

把旧业务语义重新带回主链。

所以这轮不是讨论某一条文案，而是固定：

> **合同升级必须是显式覆盖，不允许隐式 fallback。**

## 2. 本轮新增业务输入

除现有主链宪法、Pack Contract 和既有裁决外，本轮额外结合业务文档：

- `/Users/rick/Desktop/校园安全教育内容生成规范文档.docx`

并纳入一条新的业务方增补口径：

> **`dismissal_1m` 也必须做天气核验，并在天气与当前主题相关、且会改变即时动作要求时进入生成合同；不能再把 1m 视为“默认不看天气”的位形。**

## 3. 四问结论

### 3.1 这是哪类问题

这是 `Pack Contract` 治理问题，但它会直接决定主链是否会重新吃到旧 fallback。

### 3.2 属于哪一层

- 合同定义与覆盖责任：`Pack`
- 编译与激活责任：`DPF`
- 请求期只读 active contract 的选择责任：`PMA`
- 执行期只读 compiled contract 的消费责任：`TR`

### 3.3 是否违反 pack-neutral

只要主链还能读取旧合同、默认合同、first available 合同或未显式激活的合同，就违反 `pack-neutral`。

### 3.4 是否能防止他线复现

能。

这不是 School 专项，而是所有 Pack 的合同升级规则。

## 4. 一句话硬口径

**Pack Contract 升级只能通过“显式覆盖 + 显式激活 + 显式编译”生效；旧合同一旦被新合同 supersede，就只能返回 `contract_superseded`，不得进入任何 fallback 选择链。主链只能消费 active contract 与 compiled contract，不得使用 legacy、default、first available 或最接近合同。**

## 5. Pack Contract 通用规则

## 5.1 所有可运行合同必须声明的字段

从本裁决开始，任何希望进入请求期或执行期的 Pack Contract，都必须声明以下字段：

- `contractVersion`
- `contractSource`
- `supersedes`
- `isFallback`
- `admissionState`

### 字段定义

#### `contractVersion`

- 是什么：当前合同自己的正式版本标识
- 不是什么：文件版本注释、作者备注、发布时间说明
- 谁负责写：`Pack`
- 谁负责读：`DPF / PMA / TR`
- 谁不能写：`PMA / TR`

正式要求：

- 必须可用于排序与覆盖判定
- 不允许运行期根据文件名猜版本

#### `contractSource`

- 是什么：合同来源类型
- 不是什么：模型推断值
- 谁负责写：`Pack / DPF`
- 谁负责读：`DPF / PMA / TR`
- 谁不能写：`TR`

建议枚举：

- `pack_authoring_contract`
- `compiled_pack_contract`
- `compiled_fact_admission_contract`
- `compiled_locality_rule_chain_contract`
- `compiled_1530_teacher_speech_contract`

正式要求：

- 运行期可执行合同必须是 `compiled_*`
- 原始 authoring contract 不能被 `TR` 直接消费

#### `supersedes`

- 是什么：本合同显式替代的旧合同列表
- 不是什么：模糊说明“更新了旧版”
- 谁负责写：`Pack`
- 谁负责读：`DPF / PMA / TR`
- 谁不能写：`TR`

正式要求：

- 允许空数组
- 一旦声明 supersedes，旧合同在运行期状态必须变成不可选

#### `isFallback`

- 是什么：合同是否为 fallback 合同
- 不是什么：运行期兜底许可
- 谁负责写：`Pack`
- 谁负责读：`DPF / PMA / TR`
- 谁不能写：`TR`

正式要求：

- 所有进入运行期的合同都必须是 `isFallback = false`
- `isFallback = true` 的对象只能是离线作者材料、历史兼容材料或测试夹具

#### `admissionState`

- 是什么：合同当前是否可进入运行链
- 不是什么：人工理解上的“差不多能用”
- 谁负责写：`Pack / DPF`
- 谁负责读：`PMA / TR`
- 谁不能写：`TR`

建议枚举：

- `active`
- `superseded`
- `retired`
- `inactive`
- `draft`
- `compile_failed`

正式要求：

- 只有 `active` 才能进入请求期和执行期
- 其余状态不得进入主链读取路径

## 5.2 老合同不可用时的失败码裁决

用户要求的三个失败码，本轮正式裁定如下：

### `contract_superseded`

使用条件：

- 合同对象存在
- 且被新合同通过 `supersedes` 显式覆盖
- 或 `admissionState = superseded`

正式语义：

- 旧合同不是“找不到”
- 而是“明确存在，但已被禁止继续使用”

### `contract_not_available`

使用条件：

- 当前请求所需合同不存在 active 版本
- 也不存在对应 compiled 产物
- 且不是“已被 superseded 后仍误读”

正式语义：

- 当前位形 / 主题 / 受众 / 地区 / 事实链所需合同根本没有可用运行版

### `contract_missing_required_field`

使用条件：

- 合同对象存在
- 合同也被命中为当前 candidate
- 但缺少强制字段

例如缺：

- `contractVersion`
- `admissionState`
- `lockedTheme`
- `allowedPointIds`
- `weatherAdmission`
- `ruleChainRegionPath`

正式语义：

- 这是不完整合同，不允许进入运行期

## 5.3 主链消费规则

正式裁决：

> **主链只能消费 `active contract` 与 `compiled contract`。**

具体展开：

- `Pack` 可维护 authoring contract、legacy contract、retired contract、reference contract
- `DPF` 负责把可执行部分编译成 `compiled contract`
- `PMA` 请求期只能基于 active / compiled contract 做选择
- `TR` 只能消费已锁定的 compiled contract

以下对象主链一律不能读：

- `legacy contract`
- `default contract`
- `first available contract`
- `latest by filename`
- `old teacher speech contract`
- `retired locality manifest` 之外的历史 delta 资产

## 6. 明确禁止项

从本裁决开始，以下机制一律禁止：

- `legacy contract fallback`
- `default contract fallback`
- `first available contract`
- `default theme contract`
- `default audience contract`
- `default fact contract`
- `default shared repair contract`

正式口径：

> **只要合同需要“先随便拿一个能跑的”，该合同就不具备运行资格。**

## 7. 1530 Teacher Speech Contract 的覆盖裁决

## 7.1 三个新合同必须覆盖旧合同

以下三个 1530 合同必须做显式覆盖：

- `dismissal_1m`
- `weekly_5m`
- `holiday_30m`

覆盖规则：

- 新合同必须写 `supersedes`
- 旧合同必须变成 `admissionState = superseded`
- 旧合同不得再被 `PMA / TR` 读取
- 不允许“新合同没命中就退回旧合同”

如果当前新合同未编译完成，系统行为只能是：

- `contract_not_available`
- 或 `contract_missing_required_field`

绝不能回旧合同。

## 7.2 三者都只面向学生

结合业务文档，本轮正式裁决：

- `dismissal_1m`
- `weekly_5m`
- `holiday_30m`

在 `1530 Teacher Speech Contract` 口径下，全部只面向学生。

正式要求：

- `audienceMode` 仅允许学生面向的 teacher speech 模式
- `parent_group`
- `parent_group_sync`

**不进入 1530 Teacher Speech Contract。**

这意味着：

- `1530 Teacher Speech Contract` 不再承载家长群正文合同
- 家长群若仍存在，应属于独立 Pack 输出合同，不得与 1530 teacher speech 共用旧合同

### 哪些层可以读

- `Pack`：可以定义
- `DPF`：可以编译
- `PMA`：可以依据 active contract 锁定 teacher speech 位形
- `TR`：可以消费 compiled 结果

### 哪些层不能读

- `TR` 不能自行从旧 `positiveExamplesByAudienceMode.parent_group` 反推 teacher speech
- `PMA` 不能把 parent_group 直接塞回 1530

### 旧合同如何处理

- 含 `parent_group / parent_group_sync` 的旧 1530 contract 一律标记 `contract_superseded`

### 失败码建议

- 请求命中 1530 但 audience 是 `parent_group / parent_group_sync`：`contract_superseded`

## 7.3 称呼规范

1530 Teacher Speech Contract 必须内建学段称呼合同：

- 幼儿园：`小朋友们`
- 小学 / 初中 / 高中：`同学们`

正式要求：

- 这是编译字段，不是模型自由决定
- `TR` 只能消费编译后的 appellation

缺失时建议失败码：

- `contract_missing_required_field`

## 7.4 1 / 5 / 30 的长度与要点合同

### `dismissal_1m`

- 基础要点：`3`
- 字数上限：`<= 200`
- 标题：第一行，必须完整包在 `{}` 中
- 正文：从第二行开始
- 结尾：必须有完整总结句

### `weekly_5m`

- 基础要点：`5`
- 字数范围：`450-550`
- 标题：第一行，必须完整包在 `{}` 中
- 正文：从第二行开始
- 结尾：必须有完整总结句

### `holiday_30m`

- 基础要点：`7`
- 字数范围：`900-1100`
- 标题：第一行，必须完整包在 `{}` 中
- 正文：从第二行开始
- 结尾：必须有完整总结句

### 哪些层可以读

- `Pack / DPF / PMA / TR`

### 哪些层不能读

- `TR` 不能自己猜长度目标
- `TR` 不能用旧 `lengthPolicy` 做 fallback

### 旧合同如何处理

- 若旧 `school-safety-1530-expression-contract-v1.json` 与上述长度、受众、结构规则冲突，则旧条目必须被新 teacher speech contract 显式 supersede

### 失败码建议

- `contract_missing_required_field`
- `contract_superseded`

## 7.5 天气准入合同

### 总规则

天气不是默认背景，而是事实准入合同。

进入生成链前，必须同时满足：

1. 天气事实已核验
2. 当前主题相关
3. 会改变当前位形下的动作要求

### `dismissal_1m`

结合业务文档和本轮增补要求，正式裁定：

> **`dismissal_1m` 也必须做天气核验，并在“真实天气 + 当前主题相关 + 即时动作改变”同时成立时进入生成合同。**

这意味着：

- 1m 不能再默认忽略天气
- 但也不能把天气当必写背景
- 若天气已核验但与当前主题无关，则 `admissionState = not_admitted`

### `weekly_5m`

- 必须明确结合当日天气
- 但仍需通过主题相关性和动作改变过滤

### `holiday_30m`

- 按假期风险与主题合同进入
- 不能因为“天气存在”就自动加入

### 哪些层可以读

- `Pack`：定义天气准入合同
- `DPF`：编译 weather admission
- `PMA`：只能读 weather admission 结论，不读原始天气源
- `TR`：只能读 compiled weather action / weather role

### 哪些层不能读

- `TR` 不能直读 default weather
- `PMA` 不能根据“今天可能有雨”自行放天气点

### 旧合同如何处理

- 旧 1m “默认不看天气”的合同，一律 `contract_superseded`

### 失败码建议

- 天气合同缺失：`contract_not_available`
- 天气合同字段不全：`contract_missing_required_field`
- 天气已核验但不满足准入：不报合同失败，报 `fact_not_admitted`

## 8. Fact Admission Contract 裁决

## 8.1 正式定义

`Fact Admission Contract` 用来回答：

- 哪类事实可进当前主题
- 事实来源是否可信
- 事实是否属于当前地区
- 事实是否改变当前动作要求

## 8.2 事实不能跨地区兜底

正式裁决：

> **事实不能跨地区兜底。**

禁止情况：

- 杭州没取到，就拿浙江全省默认事实直接写正文
- 城市没取到，就拿全国默认天气写正文
- 区县没取到，就拿别的区县事实补位

### `default location` 的地位

`default location` 只能用于：

- 审计
- trace
- provider 诊断

不能用于：

- 生成链
- 动作点选择
- 主题增强
- 天气写入

### 哪些层可以读

- `Pack / DPF / PMA / TR` 可以读 `default location was used` 的审计标记

### 哪些层不能读

- `TR` 不能把 `default location` 当正文事实
- `PMA` 不能把 `default location` 当主题选择依据

### 旧合同如何处理

- 凡是把 `default location` 视为可直接生成事实的旧合同，一律 `contract_superseded`

### 失败码建议

- 地区未核验导致事实不能入链：`fact_location_unverified`
- 地区已知但事实不准入：`fact_not_admitted`

## 9. Locality Rule Chain Contract 裁决

## 9.1 正式定义

`Locality Rule Chain Contract` 用来固定规则沿地区继承链的装载顺序与终止条件。

## 9.2 规则只能沿目标地区继承链装载

正式规则：

- 市 -> 省 -> 国家

允许：

- 当前目标市先读本市规则
- 若市级无此规则，可向上继承到省
- 省级仍无，可再继承到国家

禁止：

- 跨地区借规则
- A 市没命中，借 B 市
- 浙江没命中，借江苏
- 直接从历史区县包拿旧 delta 当运行时权威

### 哪些层可以读

- `Pack`：定义 rule chain contract
- `DPF`：编译 `compiledLocalityRuleChain`
- `PMA`：可读最终地区链摘要
- `TR`：只能读已编译出的 rule delta 和 locality summary

### 哪些层不能读

- `TR` 不能自己沿地区链查规则
- `PMA` 不能自己拼市、省、国家规则

### 旧合同如何处理

- 旧 `retired-locality-pack-manifest` 及其列出的历史 city / district delta 资产，只允许保留为非运行时材料
- 任何旧 locality pack 一旦已被 `scene-bundle-locality-overlay` 替代，都必须标记 `contract_superseded` 或 `retired`

### 失败码建议

- 地区链断裂：`locality_rule_chain_broken`
- 当前层级规则缺失但允许上继承：不报错，继续按链装载
- 命中了跨地区借规则路径：`locality_rule_cross_region_forbidden`

## 10. 规则分类总表

## 10.1 Pack Contract

包含：

- `contractVersion / contractSource / supersedes / isFallback / admissionState`
- 主题合同
- 受众合同
- repair 合同
- 1530 长度与结构合同

### 可读层

- `Pack / DPF / PMA / TR`

### 不可读层

- `TR` 不可读原始 authoring fallback

### 旧合同处理

- 被 supersede 后返回 `contract_superseded`

### 缺合同时失败码建议

- `contract_not_available`
- `contract_missing_required_field`
- `contract_superseded`

## 10.2 Fact Admission

包含：

- 天气
- 时间
- 日期角色
- 属地事实

### 可读层

- `Pack / DPF / PMA / TR`

### 不可读层

- `TR` 不可读 default location 事实正文

### 旧合同处理

- 旧 default fact 合同一律 supersede

### 缺合同时失败码建议

- `fact_location_unverified`
- `fact_not_admitted`
- `contract_missing_required_field`

## 10.3 Locality Rule Chain

包含：

- 市 -> 省 -> 国家继承链
- locality overlay 编译链

### 可读层

- `Pack / DPF / PMA / TR`

### 不可读层

- `TR` 不可自己走链
- `PMA` 不可自己借规则

### 旧合同处理

- 历史 locality pack / district delta 只保留非运行时用途

### 缺合同时失败码建议

- `locality_rule_chain_broken`
- `locality_rule_cross_region_forbidden`
- `contract_superseded`

## 10.4 1530 Teacher Speech

包含：

- `dismissal_1m`
- `weekly_5m`
- `holiday_30m`
- 学段称呼
- 标题与总结句
- 天气准入

### 可读层

- `Pack / DPF / PMA / TR`

### 不可读层

- `TR` 不可回读旧 expression contract fallback
- `PMA` 不可把 parent_group 重新塞进 1530

### 旧合同处理

- 旧 1530 teacher speech 条目必须显式 supersede，不允许 fallback

### 缺合同时失败码建议

- `contract_superseded`
- `contract_not_available`
- `contract_missing_required_field`

## 11. 对 Ampere 的最小实施建议

本轮不写实现，只给最小方向。

### 应优先治理的文件

- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/profiles/school-safety-1530-expression-contract-v1.json`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/manual-rules/scene-bundle-core.v1.json`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/manual-rules/retired-locality-pack-manifest.v1.json`
- `/Users/rick/.codex/worktrees/tad-os-runtime/packs/school-safety/manual-rules/school-rule-pack-reception-layer.v1.json`

### 先不要动的层

- `modules/tr`
- 黑名单
- prompt 文案表面修补
- 任何“先找个 default contract 跑通”的兼容逻辑

## 12. 最终裁决口径

**Pack Contract 的升级必须是显式覆盖，不允许 fallback。主链只能读取 active / compiled contract。1530 Teacher Speech 的 1/5/30 三类新合同必须显式覆盖旧合同，并全部收敛为学生向合同；`parent_group / parent_group_sync` 不进入 1530。`dismissal_1m` 也必须做天气核验并结合当前主题，但 default location 只能审计，不能进入生成链；属地规则只能沿“市 -> 省 -> 国家”继承链装载，不允许跨地区借规则。**
