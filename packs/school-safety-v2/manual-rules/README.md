# School Pack 人工规则索引说明

更新时间：2026-04-15

## 1. 目录用途

本目录用于保存 `School Pack` 的人工规则清单与可追溯补全基线，目标是：

- 让其他 agent 不依赖聊天上下文就能读取当前可用规则。
- 明确哪些规则来自现有人工资产，哪些来自官方联网资料，哪些只是 `LLM` 推导建议。
- 为后续 `DPF` 编译、`TR` 质检、Pack 资产补充提供统一索引。

## 2. 文件说明

- `rule-inventory.schema.json`
  - 机器可读索引的结构定义。
- `rule-inventory.v1.json`
  - 当前版本的规则清单。

## 3. 索引粒度

本索引的最小单位不是“每个同义短语”，而是“一个可独立消费的规则单元”。

例如：

- `dismissal_1m` 的长度预算算 1 条规则单元。
- `anti_drowning` 的核心行为要求算 1 条规则单元。
- `余杭区临水暴露差异` 算 1 条规则单元。

同义表达、变体短语、模板片段仍保留在原始 Pack 资产中，不在这里逐条展开。

## 4. sourceType 约定

- `manual_existing`
  - 来自当前仓库已有人工资产、设计文档、Prompt 资产、质量画像、规则库样例。
- `official_web`
  - 来自官方公开网页资料，必须带来源名称、链接与摘要。
- `llm_inferred`
  - 只代表推导建议，不代表官方规则，必须：
    - `needsHumanReview = true`
    - 提供 `reasoningSummary`
    - 显式标明置信度

## 5. 使用范围

- `manual_existing` 可作为当前 Pack 的人工基线读取。
- `official_web` 可作为补全基线与人工整理依据读取，不能绕过现有事实校验链直接当运行时动态事实。
- `llm_inferred` 只能用于：
  - 缺口提示
  - 规则归纳草案
  - 学段或表达建议

不能直接伪装成：

- 官方政策
- 地方通知
- 已核验事实

## 6. 对 DPF 的消费建议

- `dpf.generation_plan_policy`
  - 读取生成位形、多主题和长度预算类规则。
- `dpf.business_prompt_asset`
  - 读取业务 Prompt 主干、输出硬约束。
- `dpf.theme_rule_asset`
  - 读取主题骨架、场景骨架、属地差异骨架。
- `dpf.locality_delta`
  - 读取 `region x theme x time-window` 差异资产。
- `tr.output_contract`
  - 读取标题、分段、家长群语气等输出约束。
- `tr.quality_profile`
  - 读取格式检查、多主题检查、学段适配检查、属地显化检查等质量要求。

## 7. 当前限制

- 本目录当前形成的是“可追溯补全基线”，不是全国完整规则库。
- `kindergarten`、`senior_secondary`、`network_safety`、`mental_health` 等方向目前仍以缺口提示和补全建议为主，需要后续人工复核与 Pack 资产化。

## 8. 本轮新增接收层

- `school-rule-pack-reception-layer.v1.json`
  - 仅用于接收与归一化，不作为运行时权威。
  - 明确 `referenceExample`、`teacherLeadPoints`、`expressionFocus`、`draftCheckHints`、`sourceEvidenceRefs` 等参考字段不能被编译为固定文案。
  - 同时标注 `packKinds`、`deliveryModes`、`gradeBands`、`applicableDateRoles`、`applicableWeatherRoles`、`applicableLocalityRoles` 的接收层语义，避免它们在请求期被误当成可直接改写的运行时字段。
- `school-runtime-theme-map.v1.json`
  - 用于把 `T01-T10` 归一化到运行时主题 ID。
  - `T06`、`T07`、`T08`、`T09` 仍保持 `pending`，不允许自动写入主链。
  - `T02`、`T03`、`T04` 采用工程现有 runtime ID 作为唯一权威，豆包建议 ID 只保留为兼容别名说明。
- `scene-bundle-core.v1.json`
  - 只保存可继续编译的全国通用场景核心骨架。
  - `T06`、`T07`、`T08`、`T09` 仅保留在 `pendingBundles`，不进入 ready 执行资产。
- `scene-bundle-locality-overlay.v1.json`
  - 只保存属地增强层，不能绑定固定城市名，也不能改写主题、`packKind`、`deliveryMode`。
- `scene-bundle-evidence-map.v1.json`
  - 只保存来源与证据关系，不进入正文候选。
- `retired-locality-pack-manifest.v1.json`
  - 旧城市包、区县 delta、bounded district fact bundle 与区域工厂输出的退役清单。
  - 这些材料可作为历史资料、工厂夹具或测试夹具保留，但 `trustedForRuntime=false`。
  - 当前属地增强的唯一新方向是 `scene-bundle-locality-overlay.v1.json`。
