---
name: vibestack
description: AI 创业者的开源技术栈智能猎手 — 搜索、评分、组合 GitHub 开源项目
---

# VibeStack Skill

VibeStack 是 AI 创业者的开源技术栈智能猎手。它通过 GitHub API 搜索项目，自动进行多维度评分、技术栈组合和风险识别，生成完整的开发方案和 Vibe Coding 提示词。

## 能力

1. **智能推荐** — 输入创业想法，返回最佳开源项目推荐
2. **技术栈组合** — 自动生成完整的技术栈搭配方案
3. **深度分析** — 对项目进行创业场景优化的多维度分析
4. **Vibe Coding** — 生成专用的 AI 编码提示词模板
5. **项目对比** — 对比多个项目的各项指标和组合兼容性

## 使用方式

### 方式一：MCP Server（推荐）

本技能提供 MCP Server，暴露以下 Tools：

| Tool | 功能 | 参数 |
|------|------|------|
| `search_github_repos` | 搜索并评分项目 | `query` (字符串), `limit` (数字, 默认5) |
| `analyze_repo` | 深度分析项目 | `repo` (如 "langchain-ai/langchain") |
| `compare_repos` | 对比项目 | `repos` (数组, 如 ["a/b", "c/d"]) |

#### Claude Desktop 配置

在 `~/Library/Application Support/Claude/claude_desktop_config.json` 添加：

```json
{
  "mcpServers": {
    "github-insight": {
      "command": "node",
      "args": ["/Users/mac/Documents/ai-dev/demo1/mcp-server/index.js"],
      "env": {
        "GITHUB_TOKEN": "你的_GitHub_Token"
      }
    }
  }
}
```

#### Cline / Cursor 配置

在 MCP 设置中添加相同配置。

### 方式二：Web UI

直接在浏览器中打开 `index.html` 使用图形界面。

## 评分维度

| 维度 | 权重 | 说明 |
|------|------|------|
| ⭐ Stars | 15% | 项目热度 |
| 🔄 更新频率 | 20% | 最近更新时间 |
| 💬 Issue 活跃度 | 15% | Issue 回复率 |
| 📜 许可证 | 15% | 商用友好度 |
| 📖 文档质量 | 10% | README 完整度 |
| 👥 维护者 | 5% | 贡献者数量 |
| 🚀 Release 频率 | 10% | 发布节奏 |
| 🛡️ 安全性 | 10% | 安全特征 |

## 风险识别

自动检测以下风险：
- GPL/AGPL 许可证（不可商用）
- 超过一年未更新（停更）
- Issue 无人回复（社区弱）
- 仅一人维护（Bus Factor 为 1）
- 项目已归档

## 环境变量

| 变量 | 说明 | 必须 |
|-----|------|------|
| `GITHUB_TOKEN` | GitHub Personal Access Token | 可选（配置后 API 限额从 60 提升到 5000 次/小时）|

生成 Token：https://github.com/settings/tokens（只需 `public_repo` 权限）
