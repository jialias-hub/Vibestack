# Project Documents / DKB 试验田说明

这一区域现在不只是文档目录，而是 `DKB` 的第一块试验田。

它的作用不是替代正式知识库，而是先用项目内现有高质量文档，验证三件事：

- 文档分类和知识分层是否合理
- 检索时能不能优先命中真正的现役基线
- 历史过程文档会不会错误干扰当前判断

## 一、当前建议的入库策略

### 1. 高权重入库

直接作为高权重知识的内容：

- `tier_1_foundation`
- `tier_2_decision`
- `tier_2_validation`

也就是：

- 总基线
- 宪法与合同
- 裁决文档
- 真实复验文档

### 2. 低权重入库

仅作历史追溯，不参与主判：

- `tier_3_history`

也就是：

- `archive/school-safety/`
- `archive/tados-validations/`

### 3. 默认不入主库

- `tier_4_temp`

也就是：

- `archive/tmp/`

这些文件只适合作为临时排查材料，不适合进入正式知识判断。

## 二、推荐建立的 4 个知识视图

### 视图 A：平台总基线视图

用途：

- 回答平台是什么
- 当前阶段在哪
- 主链边界是什么

建议来源：

- `tier_1_foundation`
- `modulePrimary in [platform, product, pack]`

### 视图 B：运行期治理视图

用途：

- 回答运行期问题落在哪一层
- obligation / admitted fact / repair / weather 这些问题应该去哪里看

建议来源：

- `modulePrimary = runtime`
- `modulePrimary = pma`
- `modulePrimary = pack`
- `docType in [裁决 / 任务, 复验 / 审计, 治理基线]`

### 视图 C：建包期知识链视图

用途：

- 回答 DKB / PDE / Pack Compiler 是怎么串起来的
- 回答知识如何进入 Pack

建议来源：

- `modulePrimary in [dkb, pde, pack]`
- `docType in [建包期设计, 治理基线, 总基线]`

### 视图 D：School 历史追溯视图

用途：

- 查以前试点里某条问题是怎么出现的
- 做历史对照和复盘

建议来源：

- `status in [archive-school, archive-validation]`

注意：

这个视图不能参与当前主链主判。

## 三、最适合先做的 DKB 实验

### 实验 1：基线优先检索

问题示例：

- `TAD OS 的主链边界是什么？`
- `TR 的职责是什么？`
- `PMA 和 TR 的分工是什么？`

预期：

- 应优先命中 `tier_1_foundation`
- 不应优先命中 `archive/school-safety/`

### 实验 2：裁决优先检索

问题示例：

- `天气义务为什么一直绕圈子？`
- `obligation 单一化的正式口径是什么？`
- `repair 边界怎么定？`

预期：

- 应优先命中 `tier_2_decision`
- 再命中 `tier_2_validation`

### 实验 3：历史抑制

问题示例：

- `School 的旧 prompt 方案是什么？`
- `以前 dismissal_1m 是怎么接结构化任务书的？`

预期：

- 可以命中历史归档
- 但回答时必须明确它是历史过程，不是现役基线

## 四、推荐的最小元数据字段

如果后面正式接入 DKB，建议至少使用这些字段：

- `title`
- `relativePath`
- `knowledgeTier`
- `docType`
- `modulePrimary`
- `authorRole`
- `status`
- `keywords`
- `useCases`

这些字段已经包含在：

- `project-documents-corpus-v1.json`
- `../internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json`

## 五、当前入口文件

- 总导航：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/README.md`
- 机器清单：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/dkb-seed/project-documents-corpus-v1.json`
- 人工清单：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/dkb-seed/project-documents-corpus-v1.md`
- 内部知识区：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/internal-knowledge-zone/README.md`

## 六、一句话使用方法

如果你现在就要把这一区域当作 DKB 试验田，可以直接按下面顺序用：

1. 先读 `README.md` 理解分区
2. 再用 `project-documents-corpus-v1.json` 做结构化入库
3. 检索时优先给 `tier_1_foundation / tier_2_decision / tier_2_validation`
4. 把 `archive/*` 作为低权重追溯层
5. 开发 `TAD OS` 本身时，再把内部知识区一起纳入治理种子
