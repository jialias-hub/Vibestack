# VibeStack 运行态收口说明

更新时间：2026-03-26

## 一、目的

这份文档用于解决当前联调阶段最容易反复误判的问题：

- 3000 跑的是不是旧后端进程
- 3010 的 WebUI 是否常驻
- 8787 的 NLP 插件是否已经重启到最新代码
- 测试结论到底是不是来自同一套真实运行态

从现在开始，联调前默认先做运行态收口，不再靠口头确认。

---

## 二、统一端口约定

第一阶段收口后，默认统一使用以下端口：

- backend：`3000`
- WebUI：`3010`
- NLP plugin：`8787`

健康检查地址：

- backend：`http://127.0.0.1:3000/health`
- WebUI：`http://127.0.0.1:3010`
- NLP plugin：`http://127.0.0.1:8787/health`

---

## 三、统一脚本

已新增统一运行态脚本：

- `/Users/rick/Desktop/VibeStack/scripts/vibestack-runtime.sh`

该脚本负责：

- 启动
- 停止
- 重启
- 一键 reset
- 查看状态
- 健康检查
- 查看日志

---

## 四、常用命令

### 1. 查看当前状态

```bash
./scripts/vibestack-runtime.sh status
```

### 2. 健康检查

```bash
./scripts/vibestack-runtime.sh health
```

### 3. 启动全部服务

```bash
./scripts/vibestack-runtime.sh start all
```

### 4. 停止全部服务

```bash
./scripts/vibestack-runtime.sh stop all
```

### 5. 重启全部服务

```bash
./scripts/vibestack-runtime.sh restart all
```

### 6. 联调前一键 reset

```bash
./scripts/vibestack-runtime.sh reset
```

### 7. 查看日志

```bash
./scripts/vibestack-runtime.sh logs backend
./scripts/vibestack-runtime.sh logs webui
./scripts/vibestack-runtime.sh logs plugin
```

---

## 五、建议的联调流程

### 标准流程

1. 执行：

```bash
./scripts/vibestack-runtime.sh reset
```

2. 再执行：

```bash
./scripts/vibestack-runtime.sh health
```

3. 只有当三项都正常时，才开始联调：

- backend 正常
- WebUI 可访问
- NLP plugin 正常

4. 联调完成后，如果需要排查问题，再看对应日志

---

## 六、当前阶段的边界说明

这份脚本解决的是 **运行态可信度问题**，不是算法问题本身。

也就是说：

- 如果 `kb_1`、`ea_2` 仍误判
- 如果 `semanticBoostAverage` 异常
- 如果排序结果仍不对

先确认是不是运行态没更新；
如果运行态已经确认一致，再进入算法排查。

---

## 七、当前阶段执行原则

第一阶段收口的目标不是继续堆功能，而是：

1. 统一服务启动方式
2. 统一端口口径
3. 统一健康检查方式
4. 降低“旧进程污染”带来的误判

这一步完成后，后续第二轮回归、排序闭环验证、WebUI 验证，才会真正可信。
