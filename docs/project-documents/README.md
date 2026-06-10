# Project Documents 导航索引

这不是普通目录清单，而是 `docs/project-documents` 的知识导航层。
目标有三个：

- 让人可以按内容、用途、模块快速找到文档
- 让现役基线、裁决、复验、历史归档彼此分开
- 让这一目录天然可以作为 `DKB` 的第一块试验田

## 一、当前结构

- 现役文档：45 份
- 历史归档：75 份
- DKB 种子清单：`dkb-seed/project-documents-corpus-v1.json`
- DKB 人工清单：`dkb-seed/project-documents-corpus-v1.md`
- DKB 试验田说明：`dkb-seed/README.md`
- 内部知识区：`internal-knowledge-zone/README.md`

## 二、分类规则

| 维度 | 含义 |
| --- | --- |
| `knowledgeTier` | 知识层级：总基线 / 裁决 / 复验 / 历史归档 / 临时检查 |
| `docType` | 文档用途：总基线、治理基线、裁决、复验、建包期设计等 |
| `modulePrimary` | 主归属模块：platform / dkb / pde / pma / pack / runtime / product |
| `status` | 文档状态：active / archive-* |
| `authorRole` | 作者在项目中的角色：产品基线、技术治理、架构裁决、真实复验等 |

## 三、最快读法

- 如果你要先理解 TAD OS 整体方向：先读 `TADOS-核心架构图谱与数据流基线-v1-Pidan.md`、`TADOS-总设计基线与阶段路线-v1-Pidan.md`、`TADOS-当前阶段评估与下一阶段路线图-v2-Pidan.md`。
- 如果你要先理解主链边界：先读 `TADOS-主链宪法-v1-Adrian.md`、`TADOS-Pack-Contract-v1-Adrian.md`、`TADOS-主链与SchoolPack全盘架构冲突审计-v1-Adrian.md`。
- 如果你要查 DKB / PDE：先读 `TADOS-DKBv1-Kepler建包期知识链MVP-v1-task_034-Kepler.md`、`TADOS-PDE-Input-Contract-v1-task_035-Kepler.md`。
- 如果你要查运行期问题：先看 `TADOS-obligation单一化与admitted-fact通用桥合并裁决-v1-task_077-Verdo.md`、天气和 dismissal 相关真实复验文档。
- 如果你要追历史 School 试点细节：进入 `archive/school-safety/`，不要把那里的文档当成现役基线。

## 四、现役文档按知识层级

### Tier 1 / 现役总基线

- `docs/project-documents/TADOS-Pack-Contract-v1-Adrian.md`｜pack｜治理基线｜技术治理
- `docs/project-documents/TADOS-当前阶段评估与下一阶段路线图-v2-Pidan.md`｜platform｜总基线｜产品与总基线
- `docs/project-documents/TADOS-核心架构图谱与数据流基线-v1-Pidan.md`｜platform｜总基线｜产品与总基线
- `docs/project-documents/TADOS-清理与修护模式治理基线-v1-Pidan.md`｜platform｜总基线｜产品与总基线
- `docs/project-documents/TADOS-主链宪法-v1-Adrian.md`｜platform｜治理基线｜技术治理
- `docs/project-documents/TADOS-总控看板基线-v1-Pidan.md`｜platform｜总基线｜产品与总基线
- `docs/project-documents/TADOS-总设计基线与阶段路线-v1-Pidan.md`｜platform｜总基线｜产品与总基线
- `docs/project-documents/TADOS-用户端产品控制台与工作台设计-v1-Pidan.md`｜product｜总基线｜产品与总基线
- `docs/project-documents/TADOS-TrustedAIDecisionOS长期多模态架构图-v1-Pidan.md`｜product｜总基线｜产品与总基线

### Tier 2 / 裁决与治理

- `docs/project-documents/TADOS-DKB-External-Connector-Slot-v1-task_041-Kepler.md`｜dkb｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-DKB-Registry-Persistence-v1-task_050b-Kepler.md`｜dkb｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-DKB-Source-Registry-Evidence-Registry-v1-task_048B-Kepler.md`｜dkb｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-DKB-Webpage-Connector-v1-task_047-Kepler.md`｜dkb｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-DKBv1-Kepler建包期知识链MVP-v1-task_034-Kepler.md`｜dkb｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-工作区迁移路径兼容审计与最小改造-v1-task_356-Codex.md`｜governance｜迁移治理｜整理与迁移
- `docs/project-documents/SchoolPack-重建蓝图与主链职责对齐-v1-task_305-Verdo.md`｜pack｜专题文档｜架构裁决
- `docs/project-documents/TADOS-主链与SchoolPack全盘架构冲突审计-v1-Adrian.md`｜pack｜治理基线｜技术治理
- `docs/project-documents/TADOS-Pack-Contract禁止兜底与显式覆盖规则-v1-task_051-Verdo.md`｜pack｜专题文档｜架构裁决
- `docs/project-documents/TADOS-PDE-Input-Contract-v1-task_035-Kepler.md`｜pde｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-1530风格治理与主链边界合并裁决-v1-task_069-Verdo.md`｜platform｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-静态命中点四级裁决-v1-task_025-Verdo.md`｜platform｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-生成链剩余语义入口与静态不可达标准裁决-v1-task_044-Verdo.md`｜platform｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-主链语义偏置残留正式裁决-v1-task_032-Verdo.md`｜platform｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-Ampere逐文件改动顺序表-v1-task_078-Verdo.md`｜platform｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-obligation单一化与admitted-fact通用桥合并裁决-v1-task_077-Verdo.md`｜platform｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-obligation单一化与admitted-fact通用桥合并任务单-v1-task_077-Adrian.md`｜platform｜裁决 / 任务｜技术治理
- `docs/project-documents/TADOS-Pack-required-points语义义务检查体系裁决-v1-task_057-Verdo.md`｜platform｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-restricted_partial_repair使用边界裁决-v1-task_050-Verdo.md`｜platform｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-PMA请求期PackNeutral接口边界裁决-v1-task_003-Verdo.md`｜pma｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-draft-checker通用风格检查矩阵-v1-task_068-Verdo.md`｜runtime｜专题文档｜架构裁决
- `docs/project-documents/TADOS-home_safety-Shared主题化Repair合同缺口裁决-v1-task_041-Verdo.md`｜runtime｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-Repair跨主题补交通动作边界裁决-v1-task_009-Verdo.md`｜runtime｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-Repair默认兜底与Shared修补边界裁决-v1-task_018-Verdo.md`｜runtime｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-Repair预算与输入体量治理裁决-v1-task_038-Verdo.md`｜runtime｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-1530学段口语风格与专业边界裁决-v1-task_066-Verdo.md`｜school-pack｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-gradeOralStylePlan字段升级清单-v1-task_067-Verdo.md`｜school-pack｜裁决 / 任务｜架构裁决

### Tier 2 / 真实复验

- `docs/project-documents/TADOS-全链路静态审计-v1-task_024-Tracewatch.md`｜platform｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-SchoolAPI交付保障真实复验-v1-task_053-Tracewatch.md`｜platform｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-旧固定链路拆除后真实复验-v1-task_073-Tracewatch.md`｜runtime｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-天气链二次真实复验-v1-task_063-Tracewatch.md`｜runtime｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-天气义务闭环复验口径修正-v1-task_076A-Tracewatch.md`｜runtime｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-天气verified链真实复验-v1-task_061-Tracewatch.md`｜runtime｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-语义义务检查与天气入链真实复验-v1-task_059-Tracewatch.md`｜runtime｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-dismissal_1m天气义务闭环真实复验-v1-task_076-Tracewatch.md`｜runtime｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md`｜runtime｜复验 / 审计｜真实复验

## 五、现役文档按模块

### DKB 建包期知识链

- `docs/project-documents/TADOS-DKB-External-Connector-Slot-v1-task_041-Kepler.md`｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-DKB-Registry-Persistence-v1-task_050b-Kepler.md`｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-DKB-Source-Registry-Evidence-Registry-v1-task_048B-Kepler.md`｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-DKB-Webpage-Connector-v1-task_047-Kepler.md`｜建包期设计｜DKB / PDE
- `docs/project-documents/TADOS-DKBv1-Kepler建包期知识链MVP-v1-task_034-Kepler.md`｜建包期设计｜DKB / PDE

### 治理与迁移

- `docs/project-documents/TADOS-工作区迁移路径兼容审计与最小改造-v1-task_356-Codex.md`｜迁移治理｜整理与迁移

### Pack 合同与治理

- `docs/project-documents/TADOS-Pack-Contract-v1-Adrian.md`｜治理基线｜技术治理
- `docs/project-documents/SchoolPack-重建蓝图与主链职责对齐-v1-task_305-Verdo.md`｜专题文档｜架构裁决
- `docs/project-documents/TADOS-主链与SchoolPack全盘架构冲突审计-v1-Adrian.md`｜治理基线｜技术治理
- `docs/project-documents/TADOS-Pack-Contract禁止兜底与显式覆盖规则-v1-task_051-Verdo.md`｜专题文档｜架构裁决

### PDE 决策层

- `docs/project-documents/TADOS-PDE-Input-Contract-v1-task_035-Kepler.md`｜建包期设计｜DKB / PDE

### 平台与总基线

- `docs/project-documents/TADOS-当前阶段评估与下一阶段路线图-v2-Pidan.md`｜总基线｜产品与总基线
- `docs/project-documents/TADOS-核心架构图谱与数据流基线-v1-Pidan.md`｜总基线｜产品与总基线
- `docs/project-documents/TADOS-清理与修护模式治理基线-v1-Pidan.md`｜总基线｜产品与总基线
- `docs/project-documents/TADOS-主链宪法-v1-Adrian.md`｜治理基线｜技术治理
- `docs/project-documents/TADOS-总控看板基线-v1-Pidan.md`｜总基线｜产品与总基线
- `docs/project-documents/TADOS-总设计基线与阶段路线-v1-Pidan.md`｜总基线｜产品与总基线
- `docs/project-documents/TADOS-1530风格治理与主链边界合并裁决-v1-task_069-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-静态命中点四级裁决-v1-task_025-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-生成链剩余语义入口与静态不可达标准裁决-v1-task_044-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-主链语义偏置残留正式裁决-v1-task_032-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-Ampere逐文件改动顺序表-v1-task_078-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-obligation单一化与admitted-fact通用桥合并裁决-v1-task_077-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-obligation单一化与admitted-fact通用桥合并任务单-v1-task_077-Adrian.md`｜裁决 / 任务｜技术治理
- `docs/project-documents/TADOS-Pack-required-points语义义务检查体系裁决-v1-task_057-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-restricted_partial_repair使用边界裁决-v1-task_050-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-全链路静态审计-v1-task_024-Tracewatch.md`｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-SchoolAPI交付保障真实复验-v1-task_053-Tracewatch.md`｜复验 / 审计｜真实复验

### PMA 请求策略层

- `docs/project-documents/TADOS-PMA请求期PackNeutral接口边界裁决-v1-task_003-Verdo.md`｜裁决 / 任务｜架构裁决

### 产品与长期边界

- `docs/project-documents/TADOS-用户端产品控制台与工作台设计-v1-Pidan.md`｜总基线｜产品与总基线
- `docs/project-documents/TADOS-TrustedAIDecisionOS长期多模态架构图-v1-Pidan.md`｜总基线｜产品与总基线

### 运行期与生成链

- `docs/project-documents/TADOS-draft-checker通用风格检查矩阵-v1-task_068-Verdo.md`｜专题文档｜架构裁决
- `docs/project-documents/TADOS-home_safety-Shared主题化Repair合同缺口裁决-v1-task_041-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-Repair跨主题补交通动作边界裁决-v1-task_009-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-Repair默认兜底与Shared修补边界裁决-v1-task_018-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-Repair预算与输入体量治理裁决-v1-task_038-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-旧固定链路拆除后真实复验-v1-task_073-Tracewatch.md`｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-天气链二次真实复验-v1-task_063-Tracewatch.md`｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-天气义务闭环复验口径修正-v1-task_076A-Tracewatch.md`｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-天气verified链真实复验-v1-task_061-Tracewatch.md`｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-语义义务检查与天气入链真实复验-v1-task_059-Tracewatch.md`｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-dismissal_1m天气义务闭环真实复验-v1-task_076-Tracewatch.md`｜复验 / 审计｜真实复验
- `docs/project-documents/TADOS-Task63后关键优化合并真实复验-v1-task_071-Tracewatch.md`｜复验 / 审计｜真实复验

### School 试点专项

- `docs/project-documents/TADOS-1530学段口语风格与专业边界裁决-v1-task_066-Verdo.md`｜裁决 / 任务｜架构裁决
- `docs/project-documents/TADOS-gradeOralStylePlan字段升级清单-v1-task_067-Verdo.md`｜裁决 / 任务｜架构裁决

## 六、归档区说明

- `archive/school-safety/`：School 试点历史过程文档，只用于追溯，不再作为现役基线
- `archive/tados-validations/`：已归档的 TAD OS 历史复验文档
- `archive/tmp/`：临时检查和中间草稿，不应进入现役知识判断

## 七、作为 DKB 试验田怎么用

- 首先把 `project-documents-corpus-v1.json` 当作文档注册表
- 开发 `TAD OS` 本身时，再把 `internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json` 一起纳入治理种子
- `tier_1_foundation` 作为高权重基线知识
- `tier_2_decision` 作为裁决与模块边界知识
- `tier_2_validation` 作为复验证据知识
- `tier_3_history` 只作为低权重历史追溯，不参与主判
- `tier_4_temp` 默认不入主知识库

## 八、维护规则

- 新文档进入 `project-documents` 时，优先判断它是基线、裁决、复验还是归档
- 现役文档只保留真正会改变当前判断的内容
- 历史过程文档优先进入 `archive/`，不要继续堆在主区
- 更新目录后，重新运行：`node scripts/build-project-documents-catalog.js`
