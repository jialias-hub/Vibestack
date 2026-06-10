# TADOS Governance Pack 记忆

更新时间：2026-04-25

## 一、这条线是什么

- 这是一条独立于 `School` 交付线的新总线。
- 目标不是修 `School` 业务，而是提升内部 agent 输出可信度，并反向验证 `DKB / PDE / DPF` 能否支撑一个真实内部业务 Pack。
- 这条线的内部业务名暂定为：`tados-project-governance`。

## 二、为什么要单开

- 旧总线承载的是：`School` 交付保障 + 主链去业务化 + 运行期治理。
- 新总线承载的是：内部治理知识、建包期验证、内部治理 Pack 种子。
- 两条线的目标、负责人、验收口径、知识源都不同，不能混用一个 agent bus。

## 三、当前核心目标

- 先把 `project-documents` 变成真正可用的治理知识区。
- 先用这块知识区验证 `DKB` 是否能支撑内部业务。
- 先产出 `tados-project-governance` 的：
  - `pack_prd_draft`
  - `pde_input_contract` 种子
- 先服务 3 类输出：
  - 架构判断
  - 任务分发
  - 验收结论

## 四、当前知识源

- `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/README.md`
- `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/dkb-seed/project-documents-corpus-v1.json`
- `/Users/rick/.codex/worktrees/tad-os-runtime/docs/project-documents/dkb-seed/README.md`
- `/Users/rick/.codex/worktrees/tad-os-runtime/docs/roles/00-项目总记忆/memory.md`
- `/Users/rick/.codex/worktrees/tad-os-runtime/.tad-os-agent-bus.json`

## 五、边界

- 不处理 `School` 运行期热修。
- 不处理 `modules/tr/*` 的日常问题。
- 不直接做完整运行期治理 Pack。
- 不把治理语义写回平台主链。
- 重点只放在：知识视图、建包期产物、内部治理 Pack 种子。

## 六、当前负责人分工

- `pidan`：总负责人，负责拍板方向与验收口径。
- `Kepler`：治理 Pack 技术负责人，负责 `DKB / PDE / DPF` 这条新线。
- `Adrian`：继续负责 `School` 业务线和主链运行期治理，不再承担这条新线主责。

## 七、任务起点

### task_001 / Kepler

- 任务：`TADOS Project Governance DKB 知识视图与 Pack 种子 v1`
- 目标：
  - 产出治理知识视图
  - 产出 `pack_prd_draft`
  - 产出 `pde_input_contract` 种子
- 验收重点：
  - 现役基线优先
  - 历史归档降权
  - 输出必须带证据来源

## 八、后续推进顺序

1. 治理知识视图
2. 治理 Pack 种子
3. PDE 决策草案
4. 最小运行样板

## 九、一句话原则

这条线先验证：`内部治理知识 -> 建包期产物 -> 内部治理 Pack` 是否成立；
在这之前，不扩运行期，不碰 School 热修，不做大而全的内部顾问系统。
