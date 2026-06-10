# Pack Contract v1

作者：Adrian  
时间：2026-04-21

## 1. 文档目标

这份文档只解决两件事：

- Pack 必须向主链提供什么
- 主链只能怎么读取 Pack

它的目的不是定义某个 Pack 的业务内容，而是固定 Pack 与主链之间的合同边界。

## 2. 基本原则

### 2.1 Pack 负责业务，主链负责机制

业务主题、业务事实、业务表达、业务修补、业务模板，全部属于 Pack。  
主链只消费 Pack 已声明、已编译、已归一的合同与产物。

### 2.2 主链只读合同，不读猜测

主链不能根据业务现象反推 Pack 意图。  
Pack 没提供的合同，主链不能自己猜。

### 2.3 缺合同时显式失败

如果 Pack 没提供当前主题、当前受众、当前位形所需的 repair 合同、事实合同或失败策略：

- 主链可以显式失败
- 主链可以受限返回
- 主链不可以默认补成最接近的业务骨架

## 3. Pack 必须提供的合同

### 3.1 身份合同

Pack 必须声明：

- `packId`
- `schemaVersion`
- `manifest`
- `capability registry`
- `active runtime hooks`

主链只能通过这些声明识别 Pack，不得写死路径推断。

### 3.2 请求适配合同

Pack 必须提供：

- `requestAdapter`
- `requestCompiler`
- `packPolicyProfile`

主链只能通过 active pack 的这三类入口适配请求，不能直接读私有业务字段。

### 3.3 编译上下文合同

Pack 必须编译并交付中性运行时上下文，例如：

- `compiledRequestContext`
- `sceneBundle`
- `draftCheckContract`
- `compiledGenerationTaskPlan`
- `productionFinisherPolicy`
- `productionReadinessPolicy`

主链只能读取这些已编译字段，不能回退到 Pack 原始 prompt、原始模板、原始词表。

### 3.4 主题合同

Pack 必须明确给出：

- `lockedTheme`
- `themeId`
- `theme-scoped required points`
- `theme-scoped action domains`
- `theme-scoped scene contract`

如果主题没锁定，主链不能默认回退到其他主题。

### 3.5 受众合同

Pack 必须明确给出：

- `audienceMode`
- `audience boundary`
- `audience forbidden phrases`
- `audience tone goal`
- `audience-scoped expression contract`

如果受众没锁定，主链不能默认补成学生口头稿或家长群稿。

### 3.6 repair 合同

Pack 必须为 repair 提供：

- `allowedPointIds`
- `allowedActionDomains`
- `requiredPointsToRestore`
- `themeScopedSharedRepairContracts`
- `filteredTemplateSnapshot`
- `repair material policy`
- `failure policy`

主链 repair 只能在这些边界内工作。

### 3.7 shared 点合同

凡是 shared 点，Pack 必须说明：

- 触发条件
- 当前主题表达
- 当前受众表达
- 是否允许进入必补点
- 是否允许进入模板正文
- 合同缺失时的失败策略

尤其是以下 shared 点，必须主题化：

- `shared.holiday_pre_leave_education`
- `shared.school_family_coordination`

### 3.8 事实合同

Pack 必须明确哪些事实可以进入当前主题：

- 时间事实
- 天气事实
- 属地事实
- 日期角色事实

并且要明确：

- 触发条件
- 可见材料来源
- 允许进入哪些主题
- 不成立时如何失败或跳过

### 3.9 表达合同

Pack 必须提供：

- `expression contract`
- `compiled action point expressions`
- `speech skeleton`
- `teacher speech mode`
- `scene action flow`
- `natural paragraph plan`

主链可以按合同组织提示，但不能把业务表达自己拼出来。

### 3.10 模型槽合同

Pack 必须在正式 LLM 路由配置中声明：

- `tr.first_draft`
- `tr.repair`
- 如有需要的其他节点模型

正式模型方案必须写入正式槽位，不允许长期依赖测试脚本环境变量覆盖。

### 3.11 失败合同

Pack 必须声明：

- 哪些情况允许 `restricted_partial_repair`
- 哪些情况必须显式失败
- 哪些失败码可视为中性失败暴露

主链只能消费这些失败策略，不能自己发明业务兜底。

## 4. 主链只能怎么读 Pack

### 4.1 只能读编译产物

主链只允许读取：

- `manifest`
- `registry`
- `compiledRequestContext`
- `compiledGenerationTaskPlan`
- `draftCheckContract`
- `filteredTemplateSnapshot`
- `themeScopedSharedRepairContracts`
- `production*Policy`
- `runtime trace`

### 4.2 不能读原始业务资产做默认逻辑

主链不得把以下内容作为默认生成入口：

- 原始 `positiveExamples`
- 原始 `fallbackInstructions`
- 原始 `filtered_for_execution`
- 原始 shared 词表
- 原始模板句
- 原始业务 checklist

### 4.3 不能跨级读取

`TR` 不能越过 `DPF` 直接读取 Pack 原始业务资产并形成默认逻辑。  
`PMA` 不能越过 adapter/compiler 直接解释 Pack 私有字段。  
`repair` 不能绕过主题合同直接补 shared 句。

## 5. 主链禁止向 Pack 反要的东西

主链不能要求 Pack：

- 提供最接近默认主题的兜底答案
- 提供默认业务样例供主链直接套用
- 提供 generic fallback 句让主链自动补文
- 在合同缺失时默认猜一个能跑的结果

Pack 可以不给，主链必须接受失败显式暴露。

## 6. Contract 缺失时的系统行为

### 6.1 可用首稿存在

若首稿可用但 repair 合同不足：

- 允许 `restricted_partial_repair`
- 允许保留首稿
- 不允许回退到默认业务骨架

### 6.2 首稿不可用

若首稿不可用且当前合同不足：

- 必须显式失败
- 必须给出可审计 failure class
- 不允许伪造看似完整的业务稿

## 7. Pack-neutral 检查表

任何主链改动在进入实现前，必须先回答：

1. 这个改动是否读取了 Pack 原始业务资产？
2. 这个改动是否把某个 Pack 的默认语义写进主链？
3. 这个改动是否允许主链在合同缺失时继续猜？
4. 这个改动是否能迁移到其他 Pack，而不需要改业务语义？

任一答案不合格，该改动不得进入主链。

## 8. 当前针对 School 线的直接要求

在 `School Safety` 试点下，Pack 必须继续补齐：

- 非交通主题下的 shared repair 合同
- 食品主题的天气事实准入合同
- 时间敏感点准入合同
- finisher 可用范围合同

主链不能再代替 `School Safety` 猜这些东西。

## 9. 生效口径

自本文件起：

- Pack 不再只是“资产目录”，而是主链唯一合法的业务合同提供者
- 主链不再接受“先默认跑起来，后面再修”这类做法
- 凡是业务合同缺失，一律按合同问题治理，不按坏句问题治理

后续所有 Pack 接入与治理，均以本合同为边界。
