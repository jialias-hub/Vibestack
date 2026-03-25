# VibeStack + Cursor 集成方案

## 集成原理
通过 Cursor 的 **Custom Model** 功能，将 VibeStack 的 GitHub 项目推荐能力注入开发环境。

## 配置步骤
1. 在 Cursor 设置中启用 Custom Model
2. 配置 API 端点指向本地 OpenClaw 服务
3. 使用预设 Prompt 模板触发 VibeStack 功能

## 测试用例
- 输入：`/vibestack 分析 TikTok 视频热门标签`
- 预期输出：
  - 推荐 3 个合规 GitHub 项目
  - 生成技术栈组合方案
  - 提供 Vibe Coding 提示词