# VibeStack Backend Monitor UI

这是一个独立的后端监测页面，用于检查 `vibestack-backend` 的关键接口状态。

## 特点

- 不改动现有后端代码
- 静态页面，零构建步骤
- 支持健康检查、关键接口探测、手动请求测试
- 支持自动轮询（默认每 10 秒）

## 使用方式

1. 先启动后端（示例）：

```bash
cd /Users/rick/Desktop/VibeStack/vibestack-backend
node server.js
```

2. 单独启动 Monitor UI（任选其一）：

```bash
cd /Users/rick/Desktop/VibeStack/vibestack-backend/monitor-ui
python3 -m http.server 5179
```

或

```bash
cd /Users/rick/Desktop/VibeStack/vibestack-backend/monitor-ui
npx serve -l 5179
```

3. 浏览器打开：

`http://127.0.0.1:5179`

4. 在页面里确认 Backend Base URL（默认 `http://127.0.0.1:3000`）。

## 当前默认监测接口

- `GET /health`
- `POST /api/v1/tool-exec`（`tool=github_search`）
- `POST /api/v1/vibestack`
- `POST /api/recommend`

你也可以用“手动接口测试”执行任意路径。
