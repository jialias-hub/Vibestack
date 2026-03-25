# VibeStack Web UI

基于 Next.js + Vercel 的极简 Web 界面，用于展示 VibeStack 核心功能。

## 功能模块
1. **需求输入框** - 输入自然语言描述（如 "TikTok 数据分析工具"）
2. **项目推荐面板** - 展示 3 个 GitHub 优质项目（含评分/风险提示）
3. **技术栈组合** - 自动生成可执行的技术方案
4. **Vibe Coding 提示** - 可直接复制到 AI 开发工具的指令

## 技术栈
- 前端：Next.js 14 (App Router)
- UI 库：Tailwind CSS + ShadCN/ui
- 部署：Vercel（已注册）
- API：调用本地 OpenClaw 服务（开发阶段）→ 后续迁移到云函数