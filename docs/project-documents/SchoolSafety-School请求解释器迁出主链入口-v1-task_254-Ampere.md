# task_254 / Ampere：School 请求解释器迁出主链入口 v1

## 1. 本轮目的

- 将 School 前端字段的业务解释，从 `modules/pma/*` 迁到 `packs/school-safety/*`。
- 让 PMA 只消费中性请求、`packInput.school` 与后续编译结果，不再继续承担 School 业务解释职责。

## 2. 新增入口

- 新增 Pack 自有请求适配器：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/request-adapter.js`

这个入口负责：

- 识别 School 前端结构化字段；
- 将旧字段整理进 `packInput.school`；
- 由 Pack 自己推导 `packKindHint`、`durationMinutes`、`currentTimeTag`、`schoolStage`、`gradeDetail`；
- 输出 PMA 可直接消费的中性化推荐输入。

## 3. PMA 侧变化

### 已改为主链调用 Pack 适配器

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/frontend-prompt-adapter.js`
  - 现仅作为兼容壳，转调 `packs/school-safety/request-adapter.js`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/recommendation-engine.js`
  - 结构化前端输入归一化改为调用 Pack 适配器
  - 推荐输入中新增透传 `packInput`
- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/contracts.js`
  - 结构化输入判定改为调用 Pack 适配器，而不是在 PMA 内部枚举 School 字段

### 当前仍保留的历史兼容路径

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/pde-core/frontend-prompt-adapter.js`
  - 继续桥接到 `modules/pma/frontend-prompt-adapter.js`
- 旧的根级结构化字段输入仍可工作
  - 但现在会先整理进 `packInput.school`，再进入 PMA

## 4. 当前边界判断

- `grade`
- `scene`
- `appellation`
- `tagCount`
- `contentLenth / contentLength`
- `prv`
- `city`
- `datetime`

以上字段的业务解释已不再由 PMA 直接承担，而由 School Pack 适配器解释并封装。

## 5. 本轮不处理

- 不改推荐算法
- 不改多主题策略
- 不改 TR
- 不做真实效果复验
