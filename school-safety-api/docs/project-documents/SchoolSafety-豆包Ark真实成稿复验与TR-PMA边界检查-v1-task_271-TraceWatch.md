# School Safety 豆包 Ark 真实成稿复验与 TR/PMA 边界检查 v1

## 1. 本轮目标

- 用 `doubao-seed-2-0-pro-260215` 真实复跑 `task_269` 的 5 组样本。
- 验证 `task_270` 后，`first_draft / repair` 是否已能拿到非空正文。
- 同时记录 `assistant-llm-client.js` 的职责边界，但本轮只做复验和判断，不做迁移。

## 2. 复验方式

- 真实执行脚本：
  - `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/scripts/run-task-269-generation-plan-fullchain-real-eval.js`
- 环境变量注入方式：
  - 仅通过 shell 环境变量注入
  - 未将完整 `API Key`、完整 `Authorization` 写入代码、文档、结果 JSON、账本
- 本轮实际运行环境：
  - `provider = ark-responses`
  - `model = doubao-seed-2-0-pro-260215`

## 3. 样本范围

- `3/200 -> 1m`
- `5/500 -> 5m`
- `7/1000 -> 30m`
- `4/200 -> 4主题 / 至少300字`
- `6/500 -> 6主题 / 至少600字`

## 4. 结果总览

- 5 组样本的 `generationPlan` 都正确。
- 5 组样本的 `themeRecommendationPlan` 都正确。
- 5 组样本的 `tr.first_draft.httpStatus` 都是 `200`。
- 但 5 组样本的 `failureClass` 仍全部是 `empty_content`。
- 因此，本轮未达到“`failureClass` 不再统一是 `empty_content`”的成功标准。

## 5. 五组对照表

| 样本 | generationPlan | themeRecommendationPlan | first_draft.httpStatus | responseStructureSummary | 提取正文长度 | failureClass | 是否进入 draft-check | 最终分桶 |
| --- | --- | --- | --- | --- | ---: | --- | --- | --- |
| `T269_A_3_200_1m` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |
| `T269_B_5_500_5m` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |
| `T269_C_7_1000_30m` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |
| `T269_D_4_200_expand_4themes` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |
| `T269_E_6_500_expand_6themes` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |

## 6. 归因判断

- 本轮更接近以下归因：
  - `payload 格式不适配`
  - `Ark 响应结构仍未兼容`
- 不支持当前就归因为“真实内容质量问题”，因为：
  - 当前没有拿到任何可审计正文
  - `draft-check` 之所以运行，是因为空草稿也会进入检查；不是模型先产出了可比对文本再被质量规则拦截
- 也不支持当前归因为 `Pack` 规则或 `PMA` 业务计划，因为：
  - `generationPlan`
  - `themeRecommendationPlan`
  - `managedRequest.requestContext.generationPlan`
  - `llmHandoff.context_brief.topic.themeExecutionRule`
  - 都已经按预期贯通

## 7. TR/PMA 边界检查

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`
  - 当前文件位置仍在 `modules/pma/`
  - 但职责实际属于通用 `LLM` 执行层 / provider client / transport adapter
- 本轮检查结论：
  - 它确实存在模块归属污染风险
  - 但当前真实阻断并不是“它污染了 PMA 业务计划”
  - 当前更核心的问题仍是 `TR` 通过该 client 调豆包 Ark 时，没有把真实返回正文取出来

## 8. 下一步建议

- 如果这轮真实复验通过，才进入：
  - `task_272`：把 `assistant-llm-client` 从 `PMA` 迁出到 `TR / 通用运行层`
- 但这轮没有通过，所以正确顺序应是：
  - 先继续修 `TR provider adapter`
  - 不碰 `School Pack` 规则
  - 不做 `assistant-llm-client` 迁移

## 9. 本轮正式口径

- `豆包 Ark 真实复跑后，failureClass 仍统一为 empty_content；当前阻断不在 Pack 规则、DPF 编译或 PMA 消费，而在 TR provider adapter 对真实返回体的适配仍未打通。`
