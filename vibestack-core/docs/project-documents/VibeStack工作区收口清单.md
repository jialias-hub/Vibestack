# VibeStack 工作区收口清单

更新时间：2026-03-26

## 一、文档目的

当前工作区并不是“干净单分支开发态”，而是：

- 历史脏文件存在
- 多轮线程改动混在一起
- 后端、前端、WebUI、文档都在同时变化

这份清单的目标不是立刻清空所有脏文件，而是先统一 3 件事：

1. 哪些目录是当前主战场
2. 哪些文件是本阶段核心改动面
3. 哪些区域当前不要顺手乱动

---

## 二、当前阶段主战场

### 1. 后端 workflow 主战场

- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/providers/`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/server.js`

### 2. provider / 语义能力层

- `/Users/rick/Desktop/VibeStack/vibestack-backend/bridges/legacy-llm.js`
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/nlp_plugin/`

### 3. WebUI 接入层

- `/Users/rick/Desktop/VibeStack/vibestack-backend/web-ui/`

### 4. 文档与收口说明

- `/Users/rick/Desktop/VibeStack/vibestack-core/docs/project-documents/`
- `/Users/rick/Desktop/VibeStack/scripts/`

---

## 三、当前阶段核心文件清单

### 后端主链路

- `/Users/rick/Desktop/VibeStack/vibestack-backend/server.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/entrepreneur-stack-workflow.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/input-semantic-module.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/semantic-fill-engine.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/clarification-engine.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/filter-ranking-module.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/scoring-evaluator-module.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/stack-composer-module.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/feedback-rag-module.js`

### 算法调用边界

- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/providers/vibestack-algorithm-provider.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/bridges/legacy-llm.js`

### provider 能力实现

- `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/llm-service.js`
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/nlp-service.js`
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/recommend-service.js`
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/mcp-server/lib/refine-service.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/nlp_plugin/app.py`

### WebUI 接口适配

- `/Users/rick/Desktop/VibeStack/vibestack-backend/web-ui/app/api/vibestack/route.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/web-ui/app/page.js`

---

## 四、当前阶段非核心但容易混淆的区域

这些区域当前可能是脏的，但不是本轮算法收口的首要改动面：

- `/Users/rick/Desktop/VibeStack/vibestack-frontend/index.css`
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/index.html`
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/js/ui.js`
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/js/vibestack-app.js`
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/js/vibestack-styles.css`
- `/Users/rick/Desktop/VibeStack/vibestack-frontend/assets/`

原则：

- 不是明确要改 UI 细节时，不要顺手进入这些区域
- 不是明确要改静态前端时，不要把这些文件误算进“算法主线”

---

## 五、当前阶段工作区执行原则

### 1. 主链路改动优先只落在 4 个区域

- backend workflow
- backend provider 门面
- provider 能力实现
- WebUI 代理适配

### 2. 非核心脏文件不自动视为“本轮必须处理”

当前工作区是脏的，不代表所有脏文件都属于本轮任务。

必须避免：

- 因为 `git status` 很长，就顺手去修无关文件
- 把历史样式改动、页面调整和算法改动混成一轮

### 3. 每次联调前只看核心清单

联调、回归、问题归因时，优先只围绕：

- workflow
- provider 门面
- plugin
- WebUI 代理

### 4. 后续若要真正清工作区，必须单独开一轮

工作区彻底清理属于单独任务，不应和当前算法收口混做。

---

## 六、一句话结论

当前工作区不是要“马上全部清干净”，而是要先做到：

> **核心改动面明确、非核心区域冻结、联调与归因只围绕主链路文件展开。**
