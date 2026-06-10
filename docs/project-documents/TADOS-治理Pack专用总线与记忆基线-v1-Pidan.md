# TADOS 治理 Pack 专用总线与记忆基线 v1

## 一、为什么要新开总线

当前项目至少已经分成两条不同性质的线：

- `School` 业务交付与运行期治理线
- 内部治理 Pack 与建包期验证线

这两条线的目标、负责人、验收标准、知识源都不同，继续共用一个 agent bus，会导致：

- 任务编号混线
- 验收口径混线
- `Kepler` 的建包期验证线被 `School` 运行期问题淹没

所以正式决定：

- 旧总线继续服务 `School` 与主链纠偏
- 新总线独立服务 `tados-project-governance`

## 二、新总线位置

- 新总线：`/Users/rick/.codex/worktrees/tad-os-runtime/.tad-os-governance-agent-bus.json`
- 专用记忆：`/Users/rick/.codex/worktrees/tad-os-runtime/docs/roles/01-治理Pack记忆/memory.md`

## 三、新总线负责什么

新总线只负责：

- `project-documents` DKB 试验田
- `tados-project-governance` 内部治理 Pack
- 建包期验证
- 内部 agent 可信输出能力

新总线不负责：

- `School` 业务交付热修
- `modules/tr/*` 日常运行期治理
- `School Pack` 文案自然度问题

## 四、编号规则

新总线从 `task_001` 开始重新编号。

这个编号只属于治理 Pack 线，不承接旧总线的编号，也不回写旧总线的任务序列。

## 五、当前第一任务

### task_001 / Kepler

任务名：

- `TADOS Project Governance DKB 知识视图与 Pack 种子 v1`

目标：

- 让 `project-documents + memory + 旧总线` 形成治理知识视图
- 产出 `tados-project-governance` 的第一版 `pack_prd_draft`
- 产出对应 `pde_input_contract` 种子

## 六、这一决定的意义

这不是为了多开一个文件，而是为了把内部治理能力从 `School` 运行期问题里彻底拆出来。

只有这样，`Kepler` 这条线才能真正验证：

- `DKB` 是否可用
- `PDE / DPF` 是否可用
- 内部治理知识能否被做成一个真实 Pack

## 七、一句话结论

从 `2026-04-25` 起，`TADOS Project Governance` 正式作为一条独立项目线运行，使用独立 agent bus、独立记忆和独立任务编号，不再与 `School` 交付线混用。
