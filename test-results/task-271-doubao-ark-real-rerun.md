# 豆包 Ark 真实成稿复验与 TR/PMA 边界检查

## 结论

- 已用 `ark-responses / doubao-seed-2-0-pro-260215` 真实复跑 `task_269` 的 5 组样本。
- 本轮没有达到“`failureClass` 不再统一是 `empty_content`”的成功标准。
- 5 组样本共同表现为：
  - `generationPlan` 正确
  - `themeRecommendationPlan` 正确
  - `tr.first_draft.httpStatus = 200`
  - `responseStructureSummary.topLevelKeys = ["status","msg","body"]`
  - `responseStructureSummary.responseStatus = "434"`
  - `extractedBodyLength = 0`
  - `failureClass = empty_content`
  - 已进入 `draft-check`
  - 最终分桶都是 `暂不可交付`

## 对照表

| 样本 | generationPlan | themeRecommendationPlan | first_draft.httpStatus | responseStructureSummary | 正文长度 | failureClass | 进入 draft-check | 最终分桶 |
| --- | --- | --- | --- | --- | ---: | --- | --- | --- |
| `T269_A_3_200_1m` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |
| `T269_B_5_500_5m` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |
| `T269_C_7_1000_30m` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |
| `T269_D_4_200_expand_4themes` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |
| `T269_E_6_500_expand_6themes` | 正确 | 正确 | `200` | `topLevelKeys=status,msg,body; responseStatus=434` | `0` | `empty_content` | 是 | `暂不可交付` |

## 判断

- `Pack` 规则已生效。
- `DPF` 已正确编译。
- `PMA` 当前仍只是在透传编译结果，没有改写业务计划。
- 真正阻断点仍在 `TR` 调用模型并取回正文的执行层。

## 归因

- 当前最合理归因是：`payload 格式不适配或 Ark 响应结构仍未兼容`。
- 依据：
  - 请求进入了真实模型调用，`httpStatus = 200`
  - 但返回结构不是当前 client 已覆盖的 `output_text / output / choices / message.content` 形态
  - 实际只拿到 `status / msg / body`，且 `responseStatus = "434"`
  - 因而当前更像 provider adapter 没有识别真实返回体，而不是内容质量问题

## 边界检查

- `/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/modules/pma/assistant-llm-client.js`
  - 现在虽然放在 `modules/pma/`
  - 但职责实际属于通用 `LLM` 执行层 / provider client / transport adapter
- 本轮不建议先做迁移。
- 正确下一步应是：
  - 先继续修 `TR provider adapter`
  - 不碰 `School Pack` 规则
  - 待真实复验通过，再发 `task_272` 做 `assistant-llm-client` 从 `PMA` 迁出到 `TR/通用运行层`
