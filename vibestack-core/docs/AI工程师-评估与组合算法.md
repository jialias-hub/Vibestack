# Vibestack AI工程师工作文档

## 5维度评分系统
1. **创业适配度** (0-10): Star数/100，反映项目受欢迎程度
2. **Vibe友好度** (0-10): 是否包含example/demo，影响快速上手
3. **活跃度** (0-10): 最近更新时间，30天内满分
4. **兼容性** (0-10): 主流语言(Javascript/Python/TypeScript)加分
5. **部署门槛** (0-10): 是否支持Docker/一键部署

## 评估算法逻辑
```javascript
// project_evaluator.js 核心逻辑
const scores = {
  startupFit: Math.min(10, project.stars / 100),
  vibeFriendly: project.description.includes('example') ? 8 : 5,
  activity: Math.max(0, 10 - daysSinceUpdate / 3),
  compatibility: ['JavaScript', 'Python', 'TypeScript'].includes(project.language) ? 9 : 6,
  deploymentEase: project.description.toLowerCase().includes('docker') ? 9 : 6
};
```

## 组合方案生成
- **技术栈提取**: 从Top3项目中提取技术关键词
- **Vibe提示词生成**: 自动生成可直接使用的开发指令
- **部署步骤**: 标准化4步部署流程

## 风险检测
- 协议风险检测 (非MIT/Apache-2.0)
- 文档完整性检查 (缺少homepage)
- 自动风险提示生成

## 第2-3周重点任务
- [ ] 优化评分算法准确性
- [ ] 增强技术栈组合逻辑
- [ ] 完善风险检测覆盖范围