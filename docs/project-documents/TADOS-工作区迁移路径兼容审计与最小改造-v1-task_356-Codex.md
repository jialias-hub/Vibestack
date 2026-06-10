# TAD OS 工作区迁移路径兼容审计与最小改造 v1

## 背景

当前代码实际已经形成 TAD OS 主链加 School Safety Pack 的结构，但工作区和项目名仍带有 School Safety 主系统口径。为了后续迁移到 TAD OS 主命名工作区，需要先处理会随目录重命名失效的路径引用。

本轮不直接重命名目录，不改 PMA / DPF / PDE / TR 业务逻辑，不改前端入参，不开启 scene bundle 候选链，也不恢复旧属地包执行权。

## 已完成

1. 将运行时、Pack 资产、脚本和测试中的旧工作区绝对路径改为项目相对路径。
2. 将主系统项目名从 `school-safety-api` 调整为 `tad-os-runtime`。
3. 保留 School Safety Pack 的包名和目录：`packs/school-safety`。
4. 将活动需求导入脚本的个人桌面默认路径改为显式参数或环境变量。
5. 新增迁移保护测试，阻止运行时范围再次出现旧绝对路径或旧主系统名。

## 已处理范围

- `package.json`
- `api/server.js`
- `modules/tr/time-fact-network-verifier.js`
- `packs/school-safety/providers/school-weather-fact-provider.js`
- `packs/school-safety/manual-rules/*.json`
- `packs/school-safety/prompts/*.business-prompt.json`
- `packs/school-safety/build-strategies/*.json`
- `scripts/import-activity-demand-signals.js`
- `test/task-307-school-rule-pack-reception-layer.test.js`
- `test/task-310-retired-locality-pack.test.js`
- `test/fixtures/task-016-natural-samples.json`
- `archive/legacy-school/.school-safety-agent-bus.json`

## 暂不处理范围

历史文档、历史测试结果和历史任务记录中仍可能存在旧绝对路径。这些内容属于历史记录，不参与请求期主链，也不应阻塞 TAD OS 工作区迁移。

如果后续需要统一展示链接，可以单独做文档归档整理任务，不建议和运行时代码迁移混在一起。

## 迁移验收

已新增测试：

```bash
node --test test/task-356-tad-os-path-migration-compat.test.js
```

测试会扫描 `package.json / api / modules / packs / scripts / shared / test`，确保这些迁移敏感范围不依赖旧工作区绝对路径，也不继续使用旧主系统名。

本轮验证：

```bash
node --test test/task-356-tad-os-path-migration-compat.test.js test/task-307-school-rule-pack-reception-layer.test.js test/task-310-retired-locality-pack.test.js
npm test
jq empty archive/legacy-school/.school-safety-agent-bus.json
```

结果：

- 定向测试：`14/14 pass`
- 全量测试：`535/535 pass`
- 任务总线 JSON 校验通过

## 后续迁移建议

真正迁移到 TAD OS 命名工作区时，建议采用新 worktree 或新目录复制方式，先不删除旧工作区。迁移后在新路径执行：

```bash
npm test
node --test test/task-356-tad-os-path-migration-compat.test.js
jq empty archive/legacy-school/.school-safety-agent-bus.json
```

如果三项都通过，再切换 Agent 的工作目录和后续任务入口。
