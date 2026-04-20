# 1530 输入源目录

本目录用于存放 School Pack 在 1530 安全教育规则重建阶段使用的正式输入源材料，目标是让规则来源可追溯、可复核、可复验。

## 唯一参考入口

其他 agent 在读取豆包规则材料时，应先从本文件进入，再跳转到以下规范化材料：

- `doubao-rule-pack/v1.1-normalized/README.md`
- `doubao-rule-pack/v1.1-normalized/School 1530 Rule Pack v1_ Comprehensive Guide.normalized.md`
- `doubao-rule-pack/v1.1-normalized/School Pack Taxonomy Version 1.1.normalized.md`
- `doubao-rule-pack/v1.1-normalized/学校草稿检查与运行主题映射.normalized.md`
- `doubao-rule-pack/v1.2-normalized/README.md`
- `doubao-rule-pack/v1.2-normalized/School Scene Bundle Catalog v1.2.normalized.md`

原始目录：

- `doubao-rule-pack/v1.1/`
- `doubao-rule-pack/v1.2-raw/`

只允许用于追溯，不允许直接作为实现输入或运行时权威来源。

## 目录结构

- `raw/docs/`：原始文档材料
- `raw/images/`：原始图片材料
- `doubao-rule-pack/`：豆包整理的结构化规则资产草稿
- `manifests/`：来源清单、校验信息、使用边界
- `notes/`：来源优先级、使用说明、人工备注

## 当前纳入的输入源

- `raw/docs/1530-rule-pack-guideline.v1.source.md`
- `raw/images/1530-doc-page-01.png`
- `raw/images/1530-doc-page-02.png`
- `raw/images/1530-doc-page-03.png`
- `raw/images/1530-doc-page-04.png`
- `raw/images/1530-doc-page-05.png`
- `raw/images/1530-doc-page-06.png`
- `raw/images/1530-doc-page-07.png`
- `raw/images/1530-doc-page-08.png`
- `raw/docs/local-examples/淮北2026年春季学期1530安全教育记录.docx`
- `doubao-rule-pack/v1.1/School 1530 Rule Pack v1_ Comprehensive Guide.md`
- `doubao-rule-pack/v1.1/School Pack Taxonomy Version 1.1.md`
- `doubao-rule-pack/v1.1/学校草稿检查与运行主题映射.md`

## 使用边界

- 这些材料是 School 业务规则重建阶段的输入源，不直接等价于运行时 Prompt。
- 规则提炼时应优先抽取：
  - 分时段位形规则
  - 分龄适配规则
  - 属地与天气适配规则
  - 家校联动表达边界
  - 合规红线与自动校验项
- 执行主体、台账、问责、培训等管理规则可先作为治理元数据保存，不直接塞入正文生成。

## 配套文件

- 来源清单：`manifests/source-manifest.v1.json`
- 来源优先级说明：`notes/source-authority-policy.md`
- 豆包规则草稿说明：`doubao-rule-pack/v1.1/README.md`
