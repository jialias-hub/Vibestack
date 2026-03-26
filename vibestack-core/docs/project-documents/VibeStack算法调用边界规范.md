# VibeStack 算法调用边界规范

更新时间：2026-03-26

## 一、目的

当前算法层调用混乱的根因，不是单个函数太复杂，而是：

- backend workflow 直接跨层调用 bridge
- bridge 再去 import frontend 目录中的 provider 实现
- provider 既像能力层，又像半套业务编排

这份规范的目标是先做 **最小收口**：

1. 明确 backend 内部唯一算法调用门面
2. 明确 workflow 不再直接依赖 `legacy-llm.js`
3. 明确 provider 层不是业务主链路

---

## 二、当前统一规则

### 1. backend 内部唯一算法调用门面

从现在开始，backend 内部统一通过以下文件访问算法能力：

- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/providers/vibestack-algorithm-provider.js`

### 2. workflow 模块禁止再直接依赖 bridge

当前以下模块已收口到 provider 门面：

- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/input-semantic-module.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/filter-ranking-module.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/lib/workflow/semantic-fill-engine.js`
- `/Users/rick/Desktop/VibeStack/vibestack-backend/server.js`

统一原则：

- workflow → provider 门面
- provider 门面 → bridge
- bridge → frontend provider 实现 / plugin

不再推荐：

- workflow → bridge
- server → bridge

---

## 三、当前调用层级

```text
workflow / server
-> vibestack-algorithm-provider.js
-> legacy-llm.js
-> vibestack-frontend/mcp-server/lib/*
-> nlp_plugin/app.py（按 provider 决定是否调用）
```

这意味着：

- `vibestack-algorithm-provider.js` 是 backend 内部唯一门面
- `legacy-llm.js` 退化为桥接适配器
- `frontend/mcp-server/lib/*` 是能力实现，不是 backend 主链路

---

## 四、provider 门面当前职责

`vibestack-algorithm-provider.js` 当前统一暴露：

- `getRuntimeInfo`
- `refineRequirement`
- `recommendProjects`
- `assistSemanticFill`
- `generatePrompt`
- `getRepoBundle`
- `analyzeRepoInput`

这层的职责是：

- 给 backend 提供稳定命名
- 隔离 bridge 细节
- 为后续把 provider 能力迁出 frontend 目录做准备

---

## 五、当前不立即做的事

这轮规范不是为了马上大重构，因此当前不做：

- 不立即删除 `legacy-llm.js`
- 不立即把 `frontend/mcp-server/lib/*` 全量搬家
- 不立即拆成独立微服务

原因：

- 当前处于收口阶段
- 目标是先稳定边界，不是立刻重整所有目录

---

## 六、后续迁移方向

中期建议逐步推进以下迁移：

### 阶段 1

- backend 统一只依赖 `vibestack-algorithm-provider.js`
- bridge 不再被 workflow 直接引用

### 阶段 2

- 将 `frontend/mcp-server/lib/*` 中真正属于后端能力的部分迁到：
  - `vibestack-backend/lib/providers/`
  - 或 `vibestack-backend/lib/semantic/`

### 阶段 3

- `legacy-llm.js` 只保留兼容层职责
- provider 实现与 frontend 目录彻底解耦

---

## 七、一句话结论

当前最重要的不是立刻重构所有算法模块，而是先统一：

> **backend 只通过一个 provider 门面访问算法能力，workflow 不再直接跨层调用 bridge。**
