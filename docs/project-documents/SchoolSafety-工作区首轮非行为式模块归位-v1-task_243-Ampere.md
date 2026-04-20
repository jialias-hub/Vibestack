# School Safety 工作区首轮非行为式模块归位 v1

任务：`task_243 / Ampere`

更新时间：`2026-04-13`

## 1. 本轮目标

这轮只做一件事：

- 让工作区开始看得见目标模块结构

这轮明确不做：

- 不迁移现有核心代码文件
- 不改 import
- 不改测试路径
- 不改任何运行时行为

## 2. 本轮新增的骨架目录

### 2.1 模块骨架

```text
modules/
  dkb/
  pde/
  dpf/
  tr/
```

### 2.2 School Pack 骨架

```text
packs/
  school-safety/
    knowledge/
    signals/
    prompts/
    enrichment/
    providers/
    tests/
```

## 3. 每层最小职责说明

### 3.1 `modules/dkb`

- 面向知识原料
- 后续承接候选事实、候选规则、候选模板、证据草料

### 3.2 `modules/pde`

- 面向请求理解、信号抽取、评分排序、主题与 `packKind` 上游裁决、请求编译

### 3.3 `modules/dpf`

- 面向 Pack manifest、registry、工厂脚本与编排产物

### 3.4 `modules/tr`

- 面向执行、校验、审计、handoff、repair 与交付判定

### 3.5 `packs/school-safety/*`

- `knowledge/`：业务知识与静态资产
- `signals/`：信号定义与推荐画像
- `prompts/`：Prompt 与表达资产
- `enrichment/`：属地、学段、桥接等补强资产
- `providers/`：天气等 Pack 外部能力
- `tests/`：Pack 定向测试

## 4. 当前目录到目标模块索引

| 当前目录 | 目标模块 | 后续建议归位方向 |
| --- | --- | --- |
| `dkb/` | `modules/dkb/` | 知识原料主目录后续向模块骨架靠拢 |
| `fact-source/` | `modules/dkb/` + `packs/school-safety/knowledge/` | 原料类进 `DKB`，Pack 专属样例进 Pack `knowledge/` |
| `recommendation-core/` | `modules/pde/` | 后续拆到请求编译与上游裁决子区域 |
| `pde-core/` | `modules/pde/` | 推荐内核、评分、路由优先归 `PDE` |
| `pack-factory/` | `modules/dpf/` | 工厂脚本与生成产物入口后续靠拢 `DPF` |
| `pack-manifests/` | `modules/dpf/` | manifest 与 registry 后续归 `DPF` |
| `skill-manifests/` | `modules/dpf/` | 注册面文件后续归 `DPF` registry 区 |
| `runtime-core/` | `modules/tr/` + `packs/school-safety/providers/` | 执行核心后续归 `TR`，Pack 专属 provider 单独抽离 |
| `pack-profiles/` | `packs/school-safety/signals/`、`prompts/`、`enrichment/` | 按资产类型渐进拆分 |
| `rule-library/` | `packs/school-safety/knowledge/`、`signals/`、`enrichment/` | 规则、画像、质量配置按类型归位 |
| `pack-runtime/` | `packs/school-safety/` | 保持 Pack 侧方向，后续再细分到 runtime 或 providers |
| `template-pack/` | `packs/school-safety/prompts/` | 历史模板壳层后续归入 Prompt 资产 |
| `test/` | `packs/school-safety/tests/` + 其他模块测试分组 | 新测试优先按模块和 Pack 归位 |

## 5. touched file 后续归位规则

### 5.1 本轮之后的新文件

- 新增实现文件优先放进目标模块骨架，不再继续堆进历史混合目录。
- 新增 Pack 资产优先放进 `packs/school-safety/` 对应子目录。

### 5.2 触碰旧文件时

- 先判断它属于 `DKB / PDE / DPF / TR / Pack` 哪一层。
- 如果本轮任务允许且风险可控，就顺手归位或先建立兼容入口。
- 如果会影响行为或测试，先保持原路径，但应在任务说明里记录“目标归位位置”。

### 5.3 提交白名单建议

- 本轮只提交：
  - 新增目录中的说明文件
  - 本轮索引文档
  - `memory.md`
  - `.school-safety-agent-bus.json`
- 不把未归位的历史代码与产物混进本轮提交。

## 6. 本轮结论

- 这轮已经完成“骨架可见、行为不动”的首轮整理。
- 目标模块结构已经在工作区里可见。
- 后续 touched file 可以开始按目标模块自然归位。

正式口径：

> **工作区首轮非行为式模块归位已成立。**
