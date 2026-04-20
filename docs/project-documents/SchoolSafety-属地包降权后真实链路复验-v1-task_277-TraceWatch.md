# School Safety 属地包降权后真实链路复验 v1

## 1. 本轮目标
- 用真实 LLM + 真实链路复跑关键结构化样本。
- 验证 task_276 后：
  - 弱泛 dismissal_1m 是否不再默认主落 anti_bullying
  - tagCount=3/4 的多主题计划是否开始真实显化
  - 属地内容是否开始在正文中真实出现
  - weekly_5m / holiday_30m 是否仍主要卡在 TR timeout

## 2. 真实执行环境
- 真实 LLM：是
- 真实联网 / 动态事实核验：是
- provider：`openai-compatible`
- model：`ep-20260415000632-9vwdr`

## 3. 样本范围
- T277_A：1m / 3主题 / 杭州 / 小学二年级 / 家长群弱泛请求
- T277_B：1m / 4主题 / 杭州 / 小学二年级 / 家长群扩主题请求
- T277_C：5m / 5主题 / 杭州 / 小学二年级 / 周提醒
- T277_D：30m / 7主题 / 杭州 / 小学二年级 / 假前提醒
- T277_E：显式消防保护样本
- T277_F：显式天气/假期样本

## 4. 真实结果

### 4.1 推荐层是否仍被 anti_bullying 吸走
- 不是。
- T277_A 与 T277_B 的 recommendedTheme 都变成了 `traffic_safety`。
- 说明 task_276 对“属地包默认把弱泛请求拍成 anti_bullying”的修正，已经在真实链路里生效。

### 4.2 多主题计划是否真实显化
- 还没有明显成立。
- T277_A 的计划主题为 `traffic_safety + fire_emergency_safety + home_safety`，但正文只看得到 1 个主题。
- T277_B 的计划主题为 4 个，但正文仍只看得到 `traffic_safety`。
- 因此当前问题已不主要是推荐层，而是 TR 成稿没有把多主题计划展开到正文。

### 4.3 属地内容是否进入正文
- 已开始成立，但只在 1m 样本上可见。
- T277_A、T277_B 的正文已出现 `放学路上`、`接送` 等属地 guidance 可见词。
- 这说明属地 guidance 已经不只停留在计划层。
- 但 weekly_5m / holiday_30m 因为没拿到正文，当前还看不到同类效果。

### 4.4 weekly_5m / holiday_30m 当前卡点
- 仍主要卡在 TR timeout。
- T277_C、T277_D、T277_F 的 `first_draft` 与 `repair` 都仍以 timeout 为主。
- 显式消防保护样本 T277_E 也仍是 timeout，因此保护方向是对的，但真实成稿没有稳定出来。

### 4.5 双版本串接问题
- 仍然存在。
- T277_B 已拿到受控交付，但正文里仍出现了上下两个提醒串接。
- 这个问题不在推荐层，更接近 TR 成稿组织问题。

## 5. 成功标准对照
- 1m 弱泛请求不再稳定主落 anti_bullying：已成立
- 1m 的多主题要求开始真实显现：未成立
- 属地内容开始从隐形变成正文可见：部分成立
- 若继续归因：
  - 推荐层仍偏：不是当前主问题
  - TR 成稿串接问题：是，T277_B 明显存在
  - 质检规则问题：有，但排在 TR 成稿之后；当前更先看到的是 timeout 与单主题成稿不足

## 6. 正式结论
- task_276 之后，推荐方向已真实扭正一部分：1m 两个弱泛样本都不再主落 anti_bullying，而是转到 traffic_safety。属地内容已开始进入正文：1m 两个样本都出现了“放学路上”“接送”等属地 guidance 可见词。但 tagCount=3/4 的多主题计划还没有真实显化成多主题正文，当前可见主题数都只有 1。weekly_5m / holiday_30m 仍主要卡在 TR timeout。此外，1m 的 4 主题样本虽然达到受控交付，但仍出现了上下两个提醒串接。

## 7. 本轮产物
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-277-locality-baseline-real-validation.json
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/test-results/task-277-locality-baseline-real-validation.md
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/project-documents/SchoolSafety-属地包降权后真实链路复验-v1-task_277-TraceWatch.md
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/docs/roles/00-项目总记忆/memory.md
- /Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/.school-safety-agent-bus.json

