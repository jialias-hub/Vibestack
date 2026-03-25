// VibeStack 项目评估插件
// 用于 OpenClaw 工具调用

function evaluateProject(project) {
  // 5 维度评分（0-10 分）
  const scores = {
    // 创业适配度：Star 数和更新频率
    startupFit: Math.min(10, project.stars / 100),
    
    // Vibe 友好度：是否有文档/示例
    vibeFriendly: project.description.includes('example') || 
                  project.description.includes('demo') ? 8 : 5,
    
    // 活跃度：最近更新时间（30天内满分）
    activity: (() => {
      const daysSinceUpdate = (new Date() - new Date(project.lastUpdated)) / (1000 * 60 * 60 * 24);
      return Math.max(0, 10 - daysSinceUpdate / 3);
    })(),
    
    // 兼容性：主流语言加分
    compatibility: ['JavaScript', 'Python', 'TypeScript'].includes(project.language) ? 9 : 6,
    
    // 部署门槛：是否有 Docker/一键部署
    deploymentEase: project.description.toLowerCase().includes('docker') ? 9 : 6
  };
  
  // 计算总分
  const totalScore = (scores.startupFit + scores.vibeFriendly + 
                     scores.activity + scores.compatibility + scores.deploymentEase) / 5;
  
  // 风险提示
  const risks = [];
  if (project.license !== 'MIT' && project.license !== 'Apache-2.0') {
    risks.push(`协议风险: ${project.license}`);
  }
  if (!project.homepage) {
    risks.push('缺少官方文档');
  }
  
  return {
    ...project,
    scores,
    totalScore: parseFloat(totalScore.toFixed(1)),
    risks: risks.length > 0 ? risks.join(', ') : '无'
  };
}

// 批量评估项目
function evaluateProjects(projects) {
  return projects.map(evaluateProject).sort((a, b) => b.totalScore - a.totalScore);
}

// OpenClaw 工具注册
module.exports = {
  name: 'project_evaluator',
  description: '评估 GitHub 项目的 Vibe Coding 适用性',
  parameters: {
    projects: { type: 'array', description: 'GitHub 项目列表' }
  },
  execute: evaluateProjects
};